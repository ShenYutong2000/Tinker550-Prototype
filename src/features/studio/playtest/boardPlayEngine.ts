import {
  getEventSpec,
  getSimulatedEventKey,
  normalizeEventId,
  type EdgeConditionClause,
  type EdgeConditionGroup,
  type EventConditionClause,
  type PropertyConditionClause,
} from '../design-board/arrowConditionModel';
import {
  NODE_CATALOG,
  actionKindToMechanic,
  createDefaultChallengeSpawning,
  extractSpeakerFromText,
  formatActionControlKey,
  getNodeAssetIds,
  inferCardFieldsFromText,
  isActionOwnerKind,
  parseActionExecutionKind,
  parseOutcomeDeltasFromText,
  resolveActionBehavior,
  resolveChallengeBehaviors,
  resolveEdgeType,
  type ActionCategoryMode,
  type ActionControlConfig,
  type ActionDialogueChoiceConfig,
  type ActionExecutionKind,
  type ActionMechanic,
  type ActionObjectInteractionConfig,
  type BoardEdge,
  type BoardNode,
  type CardParameterItem,
  type ChallengeBehaviorConfig,
  type ChallengePattern,
  type ChallengeSpawningConfig,
  type ChallengeSpeed,
  type ChallengeVisual,
  type OutcomeVisualKind,
  type PlaybackSettings,
  type SceneTheme,
  type SubtitlePosition,
} from '../design-board/studioModel';
import {
  evaluateNumberFormula,
  type NumericFormulaSymbol,
  type ScopedStateVariable,
} from '../properties/stateModel';

export interface PlayStats {
  hp: number;
  score: number;
}

export const INITIAL_PLAY_STATS: PlayStats = {
  hp: 3,
  score: 0,
};

export interface PlaySpatialSnapshot {
  heroX: number;
  heroY: number;
  groundY: number;
  heroVx: number;
  heroVy: number;
  onGround: boolean;
  shieldTimer: number;
  dodgeTimer: number;
  hasHazard: boolean;
  hazardX: number;
  hazardY: number;
  hazardVx: number;
  hazardVy: number;
  hazardKind?: ChallengePattern;
  hazardResolved?: boolean;
}

export interface RuntimeEventRecord {
  subjectInstanceId?: string;
  targetInstanceId?: string;
  subjectRuleAssetIds?: string[];
  targetRuleAssetIds?: string[];
  eventId: string;
  subjectAssetId?: string;
  subjectRole?: 'hero' | 'hazard' | 'projectile' | 'timer' | 'ui';
  targetAssetId?: string;
  targetRole?: 'hero' | 'hazard' | 'projectile' | 'timer' | 'ui';
}

export interface PlayRuntimeContext {
  /** Automatic gameplay/physics events triggered during the active step */
  runtimeEvents?: Set<string>;
  /** Entity-scoped runtime event records triggered during the active step */
  eventRecords?: RuntimeEventRecord[];
  /** Bound Asset ID of the current player/hero sprite on stage */
  heroAssetId?: string;
  /** Bound Asset ID of the current challenge hazard/collectible on stage */
  hazardAssetId?: string;
  /** Simulated custom event toggles flipped by the player in Play sidebar */
  simulatedEvents?: Record<string, boolean>;
  /** Current 2D spatial/physics snapshot for continuous spatial events */
  spatial?: PlaySpatialSnapshot;
  /** Numeric card parameters available for formula evaluation */
  numericParameters?: NumericFormulaSymbol[];
}

export interface ConditionEvaluation {
  hasCondition: boolean;
  raw: string;
  kind: 'none' | 'numeric' | 'variable' | 'flag' | 'structured';
  passed: boolean;
  metric?: 'hp' | 'score';
  matchedVariableId?: string;
}

export interface EvaluatedEdge {
  edge: BoardEdge;
  target: BoardNode;
  evaluation: ConditionEvaluation;
  isLoop: boolean;
}

const ZH_DIGIT_MAP: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

function parseLooseNumber(token: string): number | null {
  const trimmed = token.trim();
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed in ZH_DIGIT_MAP ? ZH_DIGIT_MAP[trimmed] : null;
}

function stripQuotes(s: string): string {
  const trimmed = s.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('“') && trimmed.endsWith('”'))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function parseLooseBool(token: string): boolean | null {
  const low = stripQuotes(token).toLowerCase();
  if (['true', '1', 'yes', 'on', '是', '真', '开启', '打开'].includes(low)) return true;
  if (['false', '0', 'no', 'off', '否', '假', '关闭', '未打开'].includes(low)) return false;
  return null;
}

function matchScopedVariable(
  normalized: string,
  scopedVariables: ScopedStateVariable[],
): { entry: ScopedStateVariable; rest: string; negatedPrefix: boolean } | null {
  if (scopedVariables.length === 0) return null;

  const cleaned = normalized
    .replace(/^(?:当|如果|若|if|when)\s*/i, '')
    .trim();

  const negatedPrefix = /^(?:!|not\s+|非|没有|未)/i.test(cleaned);
  const body = negatedPrefix
    ? cleaned.replace(/^(?:!|not\s+|非|没有|未)\s*/i, '').trim()
    : cleaned;

  // Prefer longest key match first (so "Cat.HP" beats "HP")
  const candidates: { key: string; entry: ScopedStateVariable }[] = [];
  for (const entry of scopedVariables) {
    if (entry.fullKey.trim()) {
      candidates.push({ key: entry.fullKey.trim(), entry });
    }
    if (entry.variable.name.trim() && entry.variable.name.trim() !== entry.fullKey.trim()) {
      candidates.push({ key: entry.variable.name.trim(), entry });
    }
  }
  candidates.sort((a, b) => b.key.length - a.key.length);

  const bodyLower = body.toLowerCase();
  for (const { key, entry } of candidates) {
    const keyLower = key.toLowerCase();
    if (!bodyLower.startsWith(keyLower)) continue;
    const after = body.slice(key.length);
    // Ensure boundary so "HP" doesn't accidentally eat "HPMax"
    if (after.length > 0 && /^[a-zA-Z0-9_]/.test(after) && /^[a-zA-Z0-9_]+$/.test(key)) {
      continue;
    }
    return { entry, rest: after.trim(), negatedPrefix };
  }
  return null;
}

function evaluatePropertyClause(
  clause: PropertyConditionClause,
  scopedVariables: ScopedStateVariable[],
  numericParameters: NumericFormulaSymbol[],
): boolean {
  const entry = scopedVariables.find((v) => v.variable.id === clause.propertyId);
  if (!entry) return false;
  const { variable, playValue } = entry;

  if (variable.type === 'number' || variable.type === 'timer') {
    const actual = Number(playValue);
    let threshold: number | null = null;
    if (clause.valueMode === 'property' && clause.comparePropertyId) {
      const rhsEntry = scopedVariables.find((v) => v.variable.id === clause.comparePropertyId);
      if (rhsEntry && (rhsEntry.variable.type === 'number' || rhsEntry.variable.type === 'timer')) {
        threshold = Number(rhsEntry.playValue);
      }
    } else if (clause.valueMode === 'formula') {
      const res = evaluateNumberFormula(
        clause.formulaExpression ?? '',
        scopedVariables,
        numericParameters,
      );
      if (res.ok) threshold = res.value;
    } else {
      const rawNum = Number(clause.literalValue);
      if ((clause.literalValue ?? '').trim() !== '' && Number.isFinite(rawNum)) {
        threshold = rawNum;
      }
    }
    if (threshold === null || !Number.isFinite(actual)) return false;
    switch (clause.comparator) {
      case '=':
        return actual === threshold;
      case '!=':
        return actual !== threshold;
      case '>':
        return actual > threshold;
      case '<':
        return actual < threshold;
      case '>=':
        return actual >= threshold;
      case '<=':
        return actual <= threshold;
      default:
        return false;
    }
  }

  if (variable.type === 'boolean') {
    const actual = Boolean(playValue);
    if (clause.comparator === 'is_yes') return actual === true;
    if (clause.comparator === 'is_no') return actual === false;
    return false;
  }

  if (variable.type === 'choice') {
    const actual = String(playValue ?? '').trim().toLowerCase();
    let expected = String(clause.literalValue ?? '').trim().toLowerCase();
    if (clause.valueMode === 'property' && clause.comparePropertyId) {
      const rhsEntry = scopedVariables.find((v) => v.variable.id === clause.comparePropertyId);
      expected = String(rhsEntry?.playValue ?? '').trim().toLowerCase();
    }
    if (clause.comparator === '!=') return actual !== expected;
    return actual === expected;
  }

  // Text variable
  const actualRaw = String(playValue ?? '');
  const actual = actualRaw.trim().toLowerCase();
  if (clause.comparator === 'is_empty') {
    return actual.length === 0;
  }
  let expected = String(clause.literalValue ?? '').trim().toLowerCase();
  if (clause.valueMode === 'property' && clause.comparePropertyId) {
    const rhsEntry = scopedVariables.find((v) => v.variable.id === clause.comparePropertyId);
    expected = String(rhsEntry?.playValue ?? '').trim().toLowerCase();
  }
  switch (clause.comparator) {
    case 'equals':
    case '=':
      return actual === expected;
    case 'not_equals':
    case '!=':
      return actual !== expected;
    case 'contains':
      return expected.length > 0 && actual.includes(expected);
    default:
      return false;
  }
}

function matchesConditionEntity(
  expectedId: string | undefined,
  expectedKind: string | undefined,
  actualAssetId: string | undefined,
  actualRole: RuntimeEventRecord['subjectRole'] | undefined,
  ruleAssetIds?: string[],
): boolean {
  if (!expectedId) return true;
  if (expectedKind === 'scene' && expectedId === 'timer') {
    return actualRole === 'timer';
  }
  return actualAssetId === expectedId || Boolean(ruleAssetIds?.includes(expectedId));
}

function evaluateEventClause(
  clause: EventConditionClause,
  runtimeCtx?: PlayRuntimeContext,
): boolean {
  const simMap = runtimeCtx?.simulatedEvents ?? {};
  const normalizedId = clause.eventId === 'custom' ? 'custom' : normalizeEventId(clause.eventId);
  const spec = normalizedId === 'custom' ? undefined : getEventSpec(normalizedId);
  const simKey = getSimulatedEventKey(clause);

  // Explicit manual toggle override in Play sidebar
  if (simMap[simKey]) return true;

  if (normalizedId === 'custom') {
    return Boolean(simMap[simKey]);
  }

  const records = runtimeCtx?.eventRecords ?? [];
  const events = runtimeCtx?.runtimeEvents;
  const spatial = runtimeCtx?.spatial;
  const heroAssetId = runtimeCtx?.heroAssetId;
  const hazardAssetId = runtimeCtx?.hazardAssetId;

  const subjectSpecified = Boolean(
    clause.subjectAssetId &&
      (clause.subjectKind === 'asset' || clause.subjectKind === 'scene'),
  );
  const targetSpecified = Boolean(
    spec &&
      spec.targetMode !== 'none' &&
      clause.targetId &&
      clause.targetKind === 'asset',
  );

  // Check recorded entity-scoped events first
  for (const rec of records) {
    if (normalizeEventId(rec.eventId) !== normalizedId) continue;
    const directSubjOk =
      !subjectSpecified ||
      matchesConditionEntity(
        clause.subjectAssetId,
        clause.subjectKind,
        rec.subjectAssetId,
        rec.subjectRole,
        rec.subjectRuleAssetIds,
      );
    const directTgtOk =
      !targetSpecified ||
      matchesConditionEntity(
        clause.targetId,
        clause.targetKind,
        rec.targetAssetId,
        rec.targetRole,
        rec.targetRuleAssetIds,
      );
    if (directSubjOk && directTgtOk) return true;

    // 'touches' is physically symmetric (A touches B <=> B touches A)
    if (normalizedId === 'touches' && subjectSpecified && targetSpecified) {
      const swappedSubjOk = matchesConditionEntity(
        clause.subjectAssetId,
        clause.subjectKind,
        rec.targetAssetId,
        rec.targetRole,
        rec.targetRuleAssetIds,
      );
      const swappedTgtOk = matchesConditionEntity(
        clause.targetId,
        clause.targetKind,
        rec.subjectAssetId,
        rec.subjectRole,
        rec.subjectRuleAssetIds,
      );
      if (swappedSubjOk && swappedTgtOk) return true;
    }
  }

  // Fallback for legacy/unscoped tests if no scoped records matched and neither entity is specified
  if (!subjectSpecified && !targetSpecified && events?.has(normalizedId)) {
    return true;
  }

  // All discrete gameplay events (touches, hits, blocks, avoids, lands, is_clicked, is_hovered)
  // are emitted as single-shot records at the exact frame they occur — never use continuous
  // spatial polling here, or property-updating Outcomes would re-trigger in a React effect loop!
  return false;
}

export function evaluateEdgeConditionGroup(
  group: EdgeConditionGroup,
  scopedVariables: ScopedStateVariable[],
  runtimeCtx?: PlayRuntimeContext,
  fallbackRaw = '',
): ConditionEvaluation {
  if (!group || group.clauses.length === 0) {
    return { hasCondition: false, raw: '', kind: 'none', passed: true };
  }

  const numericParams = runtimeCtx?.numericParameters ?? [];
  const results = group.clauses.map((clause: EdgeConditionClause) =>
    clause.kind === 'event'
      ? evaluateEventClause(clause, runtimeCtx)
      : evaluatePropertyClause(clause, scopedVariables, numericParams),
  );

  const passed =
    group.combinator === 'OR' ? results.some(Boolean) : results.every(Boolean);

  return {
    hasCondition: true,
    raw: fallbackRaw,
    kind: 'structured',
    passed,
  };
}

export function evaluateEdgeCondition(
  condition: string | undefined,
  stats: PlayStats,
  customFlags: Record<string, boolean>,
  scopedVariables: ScopedStateVariable[] = [],
  conditionGroup?: EdgeConditionGroup,
  runtimeCtx?: PlayRuntimeContext,
): ConditionEvaluation {
  const raw = (condition ?? '').trim();
  if (conditionGroup && conditionGroup.clauses.length > 0) {
    return evaluateEdgeConditionGroup(conditionGroup, scopedVariables, runtimeCtx, raw);
  }
  if (!raw) {
    return { hasCondition: false, raw: '', kind: 'none', passed: true };
  }

  const normalized = raw
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/＝/g, '=')
    .replace(/＞/g, '>')
    .replace(/＜/g, '<')
    .replace(/大于等于|不少于|至少/g, '>=')
    .replace(/小于等于|不超过|最多/g, '<=')
    .replace(/不等于|不是|不为/g, '!=')
    .replace(/大于|超过|高于/g, '>')
    .replace(/小于|低于|不足/g, '<')
    .replace(/等于|达到|满|为|是/g, '==');

  // 1. Evaluate against defined Global & Asset StateVariables first
  const varMatch = matchScopedVariable(normalized, scopedVariables);
  if (varMatch) {
    const { entry, rest, negatedPrefix } = varMatch;
    const { variable, playValue } = entry;

    if (variable.type === 'number' || variable.type === 'timer') {
      const opMatch = rest.match(
        /^(>=|<=|!=|==|=|>|<)\s*(-?\d+(?:\.\d+)?|[零一二两三四五六七八九十])/,
      );
      if (opMatch) {
        const op = opMatch[1];
        const threshold = parseLooseNumber(opMatch[2]);
        if (threshold !== null) {
          const actual = Number(playValue);
          let passed = false;
          switch (op) {
            case '>':
              passed = actual > threshold;
              break;
            case '>=':
              passed = actual >= threshold;
              break;
            case '<':
              passed = actual < threshold;
              break;
            case '<=':
              passed = actual <= threshold;
              break;
            case '!=':
              passed = actual !== threshold;
              break;
            case '=':
            case '==':
              passed = actual === threshold;
              break;
          }
          return {
            hasCondition: true,
            raw,
            kind: 'variable',
            passed,
            matchedVariableId: variable.id,
          };
        }
      }
    }

    if (variable.type === 'boolean') {
      const actual = Boolean(playValue);
      const opMatch = rest.match(/^(==|!=|=)\s*(.+)$/);
      if (opMatch) {
        const op = opMatch[1];
        const expected = parseLooseBool(opMatch[2]);
        if (expected !== null) {
          const passed = op === '!=' ? actual !== expected : actual === expected;
          return {
            hasCondition: true,
            raw,
            kind: 'variable',
            passed,
            matchedVariableId: variable.id,
          };
        }
      }
      // Bare variable name (e.g. "Door.isOpen" or "!Door.isOpen")
      return {
        hasCondition: true,
        raw,
        kind: 'variable',
        passed: negatedPrefix ? !actual : actual,
        matchedVariableId: variable.id,
      };
    }

    if (variable.type === 'text' || variable.type === 'choice') {
      const actual = String(playValue ?? '').trim().toLowerCase();
      const opMatch = rest.match(/^(==|!=|=)\s*(.+)$/);
      if (opMatch) {
        const op = opMatch[1];
        const expected = stripQuotes(opMatch[2]).toLowerCase();
        const passed = op === '!=' ? actual !== expected : actual === expected;
        return {
          hasCondition: true,
          raw,
          kind: 'variable',
          passed,
          matchedVariableId: variable.id,
        };
      }
      if (!rest) {
        const nonEmpty = actual.length > 0;
        return {
          hasCondition: true,
          raw,
          kind: 'variable',
          passed: negatedPrefix ? !nonEmpty : nonEmpty,
          matchedVariableId: variable.id,
        };
      }
    }
  }

  // 2. Legacy HP / Score natural-language expression fallback
  const isHp = /血量|血|生命|体力|\bhp\b|health|life/i.test(normalized);
  const isScore = /分数|得分|积分|星星|金币|\bscore\b|point|\bpts\b|star|coin/i.test(normalized);

  if (isHp || isScore) {
    const opMatch = normalized.match(
      /(>=|<=|!=|==|=|>|<)\s*(-?\d+(?:\.\d+)?|[零一二两三四五六七八九十])/,
    );
    if (opMatch) {
      const op = opMatch[1];
      const threshold = parseLooseNumber(opMatch[2]);
      if (threshold !== null) {
        const metric: 'hp' | 'score' = isHp ? 'hp' : 'score';
        const actual = metric === 'hp' ? stats.hp : stats.score;
        let passed = false;
        switch (op) {
          case '>':
            passed = actual > threshold;
            break;
          case '>=':
            passed = actual >= threshold;
            break;
          case '<':
            passed = actual < threshold;
            break;
          case '<=':
            passed = actual <= threshold;
            break;
          case '!=':
            passed = actual !== threshold;
            break;
          case '=':
          case '==':
            passed = actual === threshold;
            break;
        }
        return {
          hasCondition: true,
          raw,
          kind: 'numeric',
          passed,
          metric,
        };
      }
    }
  }

  return {
    hasCondition: true,
    raw,
    kind: 'flag',
    passed: Boolean(customFlags[raw]),
  };
}

export function extractCustomFlagConditions(
  nodes: BoardNode[],
  edges: BoardEdge[],
  scopedVariables: ScopedStateVariable[] = [],
): string[] {
  const playableIds = new Set(getPlayableNodes(nodes).map((n) => n.id));
  const seen = new Set<string>();
  const dummyStats: PlayStats = { hp: 3, score: 0 };

  for (const edge of edges) {
    if (!playableIds.has(edge.toId)) continue;
    if (edge.fromId !== null && !playableIds.has(edge.fromId)) continue;
    if (edge.conditionGroup && edge.conditionGroup.clauses.length > 0) continue;
    const raw = (edge.condition ?? '').trim();
    if (!raw || seen.has(raw)) continue;
    const check = evaluateEdgeCondition(raw, dummyStats, {}, scopedVariables);
    if (check.kind === 'flag') seen.add(raw);
  }
  for (const node of nodes) {
    if (node.kind !== 'group' || !playableIds.has(node.id)) continue;
    if (node.availableWhenGroup && node.availableWhenGroup.clauses.length > 0) continue;
    const raw = (node.availableWhen ?? '').trim();
    if (!raw || seen.has(raw)) continue;
    const check = evaluateEdgeCondition(raw, dummyStats, {}, scopedVariables);
    if (check.kind === 'flag') seen.add(raw);
  }
  return Array.from(seen);
}

/**
 * Checks whether a playable card actually has student-authored content or configured fields/asset.
 */
export function hasCardContent(node: BoardNode): boolean {
  if (!NODE_CATALOG[node.kind].isPlayable) return false;
  if (node.kind === 'flow-control') return true;
  if (node.kind === 'group') {
    return Boolean(
      node.title.trim() ||
        node.note.trim() ||
        node.availableWhen?.trim() ||
        node.availableWhenGroup?.clauses.length,
    );
  }
  if (node.note.trim().length > 0) return true;
  if (node.title.trim().length > 0) return true;
  if (node.manualFields.length > 0) return true;
  if (getNodeAssetIds(node).length > 0) return true;
  if ((node.fields.relatedProperties?.length ?? 0) > 0) return true;
  if (
    node.kind === 'outcome' &&
    (node.fields.outcomeBehaviorChange ||
      node.fields.outcomeSpawningChange ||
      node.fields.outcomeChangingAssetId)
  ) {
    return true;
  }
  if (node.kind === 'action' && (node.fields.actionControl || node.fields.actionMechanic)) {
    return true;
  }
  if (node.promptInput) {
    const p = node.promptInput;
    if (
      p.obstacle?.trim() ||
      p.obstacleAction?.trim() ||
      p.playerAction?.trim() ||
      p.actorAssetId ||
      p.actorName?.trim() ||
      p.outcomeTargetLabel?.trim() ||
      p.outcomeChange?.trim() ||
      p.outcomeNewBehaviorText?.trim() ||
      p.outcomeBehaviorChangeText?.trim() ||
      p.outcomeSpawningChangeText?.trim() ||
      p.outcomeChangingTargetAssetId
    ) {
      return true;
    }
  }
  return false;
}

export function getPlayableNodes(nodes: BoardNode[]): BoardNode[] {
  const directPlayable = new Set(nodes.filter((n) => hasCardContent(n)).map((n) => n.id));
  // Also mark any Group as playable if it contains at least one playable descendant
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of nodes) {
      if (n.parentId && directPlayable.has(n.id) && !directPlayable.has(n.parentId)) {
        const parent = nodes.find((p) => p.id === n.parentId);
        if (parent && parent.kind === 'group') {
          directPlayable.add(parent.id);
          changed = true;
        }
      }
    }
  }
  return nodes.filter((n) => directPlayable.has(n.id));
}

export function evaluateGroupAvailability(
  groupNode: BoardNode,
  nodes: BoardNode[],
  stats: PlayStats,
  customFlags: Record<string, boolean>,
  scopedVariables: ScopedStateVariable[] = [],
  runtimeCtx?: PlayRuntimeContext,
): ConditionEvaluation {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const chain: BoardNode[] = [];
  let curr: BoardNode | undefined = groupNode;
  const seen = new Set<string>();
  while (curr && curr.kind === 'group' && !seen.has(curr.id)) {
    seen.add(curr.id);
    chain.unshift(curr);
    curr = curr.parentId ? nodeMap.get(curr.parentId) : undefined;
  }

  let firstCondEval: ConditionEvaluation | null = null;
  for (const grp of chain) {
    const ev = evaluateEdgeCondition(
      grp.availableWhen,
      stats,
      customFlags,
      scopedVariables,
      grp.availableWhenGroup,
      runtimeCtx,
    );
    if (ev.hasCondition) {
      if (!firstCondEval) firstCondEval = ev;
      if (!ev.passed) {
        return ev;
      }
    }
  }

  return (
    firstCondEval ?? {
      hasCondition: false,
      raw: '',
      kind: 'none',
      passed: true,
    }
  );
}

export function getGroupLocalRoots(
  groupId: string,
  nodes: BoardNode[],
  edges: BoardEdge[],
): BoardNode[] {
  const playable = getPlayableNodes(nodes);
  const directChildren = playable.filter(
    (n) => n.parentId === groupId && n.kind !== 'flow-control',
  );
  if (directChildren.length === 0) return [];

  const allNodeMap = new Map(nodes.map((n) => [n.id, n]));
  const childIds = new Set(directChildren.map((n) => n.id));
  const incomingCounts = new Map<string, number>();
  const guardedByEntryTrigger = new Set<string>();
  const associatedActionIds = new Set<string>();
  directChildren.forEach((n) => incomingCounts.set(n.id, 0));

  for (const edge of edges) {
    if (edge.fromId === null && childIds.has(edge.toId)) {
      guardedByEntryTrigger.add(edge.toId);
      continue;
    }
    if (
      edge.fromId &&
      childIds.has(edge.fromId) &&
      childIds.has(edge.toId) &&
      edge.fromId !== edge.toId
    ) {
      const from = directChildren.find((n) => n.id === edge.fromId);
      const to = directChildren.find((n) => n.id === edge.toId);
      if (!from || !to) continue;
      if (resolveEdgeType(edge, allNodeMap) === 'association') {
        if (isActionOwnerKind(from.kind) && to.kind === 'action') {
          associatedActionIds.add(to.id);
        } else if (from.kind === 'action' && isActionOwnerKind(to.kind)) {
          associatedActionIds.add(from.id);
        }
        continue;
      }
      // Ignore backward loop edges when identifying entry roots
      if (to.x + 120 < from.x) continue;
      incomingCounts.set(edge.toId, (incomingCounts.get(edge.toId) ?? 0) + 1);
    }
  }

  const roots = directChildren.filter(
    (n) =>
      (incomingCounts.get(n.id) ?? 0) === 0 &&
      !guardedByEntryTrigger.has(n.id) &&
      !associatedActionIds.has(n.id),
  );
  const fallbackRoots = directChildren.filter(
    (n) => (incomingCounts.get(n.id) ?? 0) === 0 && !guardedByEntryTrigger.has(n.id),
  );
  const candidates =
    roots.length > 0
      ? roots
      : fallbackRoots.length > 0
        ? fallbackRoots
        : guardedByEntryTrigger.size > 0
          ? []
          : [directChildren[0]];

  return [...candidates].sort((a, b) => {
    if (Math.abs(a.y - b.y) > 40) return a.y - b.y;
    return a.x - b.x;
  });
}

/**
 * Collects all numeric Related Parameters across cards so Outcome Number Formulas
 * can reference parameters across objects/cards.
 */
export function collectNumericBoardParameters(nodes: BoardNode[]): NumericFormulaSymbol[] {
  const symbols: NumericFormulaSymbol[] = [];
  const seen = new Set<string>();
  const pushParam = (param: CardParameterItem) => {
    const name = param.name.trim();
    if (!name) return;
    const lower = name.toLowerCase();
    if (seen.has(lower)) return;
    seen.add(lower);
    symbols.push({
      key: name,
      value: Number.isFinite(param.value) ? param.value : 0,
      source: 'parameter',
    });
  };
  for (const node of nodes) {
    for (const param of node.fields.relatedParameters ?? []) {
      pushParam(param);
    }
    for (const param of node.fields.actionBehavior?.parameters ?? []) {
      pushParam(param);
    }
    for (const beh of node.fields.relatedBehaviors ?? []) {
      for (const param of beh.parameters ?? []) {
        pushParam(param);
      }
    }
  }
  return symbols;
}

/**
 * Collects numeric Parameters scoped to a specific sticker:
 * - all stickers inside the same Group (if any), AND
 * - all stickers directly or indirectly connected via any board edge (flow or association, including via Group edges).
 */
export function collectScopedNumericParameters(
  targetNodeId: string,
  nodes: BoardNode[],
  edges: BoardEdge[],
): NumericFormulaSymbol[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  if (!nodeMap.has(targetNodeId)) return [];

  const adj = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (a === b || !nodeMap.has(a) || !nodeMap.has(b)) return;
    let sa = adj.get(a);
    if (!sa) {
      sa = new Set<string>();
      adj.set(a, sa);
    }
    sa.add(b);
    let sb = adj.get(b);
    if (!sb) {
      sb = new Set<string>();
      adj.set(b, sb);
    }
    sb.add(a);
  };

  for (const edge of edges) {
    if (edge.fromId && edge.toId) {
      link(edge.fromId, edge.toId);
    }
  }
  for (const n of nodes) {
    if (n.parentId) {
      link(n.id, n.parentId);
    }
  }

  const visited = new Set<string>([targetNodeId]);
  const queue: string[] = [targetNodeId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const next of adj.get(curr) ?? []) {
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }

  const reachableNodes = nodes.filter((n) => visited.has(n.id));
  return collectNumericBoardParameters(reachableNodes);
}

export function resolveParameterNumericValue(
  param: CardParameterItem,
  scopedVariables: ScopedStateVariable[],
  numericParameters: NumericFormulaSymbol[],
): number {
  if (param.valueMode === 'formula' && param.formula?.trim()) {
    const res = evaluateNumberFormula(
      param.formula,
      scopedVariables,
      numericParameters,
    );
    if (res.ok && typeof res.value === 'number' && Number.isFinite(res.value)) {
      return res.value;
    }
  }
  return Number.isFinite(param.value) ? param.value : 0;
}

/**
 * Resolves any `fx` formula parameters on a Challenge or Action card against
 * the current live Properties & board Parameters so physics/gameplay react dynamically!
 */
export function resolveNodeParametersWithFormulas(
  node: BoardNode,
  scopedVariables: ScopedStateVariable[],
  numericParameters: NumericFormulaSymbol[],
): BoardNode {
  const resolveList = (list?: CardParameterItem[]): CardParameterItem[] | undefined => {
    if (!list) return undefined;
    let changed = false;
    const next = list.map((p) => {
      if (p.valueMode === 'formula' && p.formula?.trim()) {
        const val = resolveParameterNumericValue(p, scopedVariables, numericParameters);
        if (val !== p.value) changed = true;
        return { ...p, value: val };
      }
      return p;
    });
    return changed ? next : list;
  };

  let fieldsChanged = false;
  let nextFields = node.fields;

  if (node.fields.relatedParameters) {
    const resolved = resolveList(node.fields.relatedParameters);
    if (resolved !== node.fields.relatedParameters) {
      nextFields = { ...nextFields, relatedParameters: resolved };
      fieldsChanged = true;
    }
  }

  if (node.fields.actionBehavior?.parameters) {
    const resolved = resolveList(node.fields.actionBehavior.parameters);
    if (resolved !== node.fields.actionBehavior.parameters) {
      nextFields = {
        ...nextFields,
        actionBehavior: { ...node.fields.actionBehavior, parameters: resolved },
        relatedParameters: resolved,
      };
      fieldsChanged = true;
    }
  }

  if (node.fields.relatedBehaviors) {
    let behChanged = false;
    const nextBehs = node.fields.relatedBehaviors.map((beh) => {
      if (!beh.parameters) return beh;
      const resolved = resolveList(beh.parameters);
      if (resolved !== beh.parameters) {
        behChanged = true;
        return { ...beh, parameters: resolved };
      }
      return beh;
    });
    if (behChanged) {
      nextFields = {
        ...nextFields,
        relatedBehaviors: nextBehs,
        relatedBehavior: nextBehs.find((b) => b.enabled !== false) ?? nextBehs[0] ?? null,
      };
      fieldsChanged = true;
    }
  } else if (node.fields.relatedBehavior?.parameters) {
    const resolved = resolveList(node.fields.relatedBehavior.parameters);
    if (resolved !== node.fields.relatedBehavior.parameters) {
      nextFields = {
        ...nextFields,
        relatedBehavior: { ...node.fields.relatedBehavior, parameters: resolved },
      };
      fieldsChanged = true;
    }
  }

  return fieldsChanged ? { ...node, fields: nextFields } : node;
}

/**
 * Dynamically detects whether the student's design actually uses HP and/or Score.
 * Blank boards have usesHp = false and usesScore = false so NO pre-baked HUD appears!
 */
export function detectUsedStats(
  nodes: BoardNode[],
  edges: BoardEdge[],
): { usesHp: boolean; usesScore: boolean } {
  let usesHp = false;
  let usesScore = false;

  for (const node of nodes) {
    if (!NODE_CATALOG[node.kind].isPlayable) continue;
    if (node.kind === 'outcome') {
      const cfg = resolveOutcomeConfig(node);
      const parsed = parseOutcomeDeltasFromText(node.note);
      if (
        cfg.hpDelta !== 0 ||
        parsed.mentionsHp ||
        (node.fields.hpDelta !== undefined && node.fields.hpDelta !== 0)
      ) {
        usesHp = true;
      }
      if (
        cfg.scoreDelta !== 0 ||
        parsed.mentionsScore ||
        (node.fields.scoreDelta !== undefined && node.fields.scoreDelta !== 0)
      ) {
        usesScore = true;
      }
    }
  }

  for (const edge of edges) {
    const cond = (edge.condition ?? '').trim();
    if (cond) {
      if (/血量|血|生命|体力|\bhp\b|health|life/i.test(cond)) usesHp = true;
      if (/分数|得分|积分|星星|金币|\bscore\b|point|\bpts\b|star|coin/i.test(cond))
        usesScore = true;
    }
  }

  return { usesHp, usesScore };
}

export function resolvePlaybackSettings(node: BoardNode): PlaybackSettings {
  const inferred = inferCardFieldsFromText(node.kind, node.note).playbackSettings;
  const raw = node.fields.playbackSettings ?? inferred;
  return {
    mode: raw?.mode ?? 'click',
    key: raw?.key?.trim() || 'Space',
    durationSec:
      typeof raw?.durationSec === 'number' && Number.isFinite(raw.durationSec) && raw.durationSec > 0
        ? raw.durationSec
        : 3,
  };
}

export function resolveSubtitlePosition(node: BoardNode): SubtitlePosition {
  return (
    node.fields.subtitlePosition ??
    inferCardFieldsFromText('narration', node.note).subtitlePosition ??
    'bottom'
  );
}

export function resolveSceneTheme(node: BoardNode): SceneTheme {
  return (
    node.fields.sceneTheme ??
    inferCardFieldsFromText('narration', node.note).sceneTheme ??
    'neutral'
  );
}

export function resolveDialogueContent(node: BoardNode): {
  speaker: string;
  body: string;
} {
  const parsed = extractSpeakerFromText(node.note);
  return {
    speaker: node.title.trim() || parsed.speaker,
    body: parsed.body || node.note.trim(),
  };
}

export type ChallengeDirection = 'left' | 'right' | 'down' | 'up' | 'patrol' | 'static';

export function resolveChallengeConfig(node: BoardNode): {
  pattern: ChallengePattern;
  direction: ChallengeDirection;
  speed: ChallengeSpeed;
  speedMultiplier: number;
  visual: ChallengeVisual;
  bounces: boolean;
  rotates: boolean;
  fires: boolean;
  fireDirection: ChallengeDirection;
  projectileSpeed: number;
  fireIntervalSec: number;
  bounceHeight: number;
  flyHeight: number;
  gravityMultiplier: number;
  spawning: ChallengeSpawningConfig;
  isSceneOnly: boolean;
} {
  const inferred = inferCardFieldsFromText('challenge', node.note, 'en', {
    promptInput: node.promptInput,
  });
  const basePattern =
    node.fields.challengePattern ?? inferred.challengePattern ?? 'ground-hazard';
  const speed = node.fields.challengeSpeed ?? inferred.challengeSpeed ?? 'normal';
  const visual = node.fields.challengeVisual ?? inferred.challengeVisual ?? 'spark';

  // Resolve all configured behaviors (multi-behavior list or legacy single behavior)
  // and filter strictly to behaviors whose Enabled Status is ON.
  const allBehaviors = resolveChallengeBehaviors(node, 'en', inferred);
  const enabledBehaviors = allBehaviors.filter((beh) => beh.enabled !== false);

  const isFiringBehavior = (beh: ChallengeBehaviorConfig): boolean => {
    const txt =
      beh.mode === 'custom'
        ? (beh.customText ?? '').trim().toLowerCase()
        : `${beh.action ?? ''} ${beh.customText ?? ''}`.trim().toLowerCase();
    return /射|发射|开火|吐|喷|火球|激光|炮|攻击|shoot|fire|spit|launch|blast|laser/.test(
      txt,
    );
  };

  const parseBehaviorDirection = (
    beh: ChallengeBehaviorConfig,
  ): ChallengeDirection | null => {
    const dirField =
      beh.mode !== 'custom' ? (beh.direction ?? '').trim().toLowerCase() : '';
    const text =
      beh.mode === 'custom'
        ? (beh.customText ?? '').trim().toLowerCase()
        : `${beh.direction ?? ''} ${beh.action ?? ''}`.trim().toLowerCase();
    if (dirField === 'right' || dirField === 'left' || dirField === 'up' || dirField === 'down' || dirField === 'patrol' || dirField === 'static') return dirField;
    if (!text) return null;
    if (/来回|左右|往返|巡逻|摆动|摇摆|back\s*and\s*forth|patrol|oscillat|swing/.test(text)) {
      return 'patrol';
    }
    if (
      dirField === '右' ||
      dirField === 'r' ||
      /从左[往向到至]右|向右|往右|朝右|右移|右边|右侧|右方|\bright(?:ward|wards)?\b/.test(text)
    ) {
      return 'right';
    }
    if (
      dirField === '上' ||
      dirField === 'u' ||
      /从下[往向到至]上|向上|往上|朝上|上移|上方|上边|升起|上升|飞起|冒出|\bup(?:ward|wards)?\b|\bris(?:e|ing)\b|ascend/.test(
        text,
      )
    ) {
      return 'up';
    }
    if (
      dirField === '下' ||
      dirField === 'd' ||
      /从上[往向到至]下|向下|往下|朝下|下移|下方|下边|掉落|落下|掉下|下落|坠落|砸下|从天|天降|\bdown(?:ward|wards)?\b|\bfall(?:ing)?\b|\bdrop(?:ping)?\b|descend/.test(
        text,
      )
    ) {
      return 'down';
    }
    if (
      dirField === '左' ||
      dirField === 'l' ||
      /从右[往向到至]左|向左|往左|朝左|左移|左边|左侧|左方|\bleft(?:ward|wards)?\b|靠近|接近|追|逼近|toward|approach|chase/.test(
        text,
      )
    ) {
      return 'left';
    }
    if (/静止|不动|固定|原地|隐藏|存在|stationary|still|static|fixed|hidden|in\s+place/.test(text)) {
      return 'static';
    }
    return null;
  };

  let direction: ChallengeDirection;
  let combinedEnabledText = '';
  let activeParams: CardParameterItem[] = [];
  let fires = false;
  let fireDirection: ChallengeDirection = 'left';

  if (enabledBehaviors.length === 0) {
    // All behaviors are Off (or removed): keep obstacle stationary/inactive while preserving saved data
    direction = 'static';
  } else {
    combinedEnabledText = enabledBehaviors
      .map((beh) =>
        beh.mode === 'custom'
          ? (beh.customText ?? '').trim()
          : `${beh.direction ?? ''} ${beh.action ?? ''}`.trim(),
      )
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const firingBehaviors = enabledBehaviors.filter(isFiringBehavior);
    const movementBehaviors = enabledBehaviors.filter((beh) => !isFiringBehavior(beh));
    fires = firingBehaviors.length > 0;
    if (fires) {
      const latestFireBeh = firingBehaviors[firingBehaviors.length - 1];
      const parsedFireDir = parseBehaviorDirection(latestFireBeh);
      fireDirection =
        parsedFireDir && parsedFireDir !== 'static' ? parsedFireDir : 'left';
    }

    // Prefer the most recently added non-static movement behavior (so Outcome -> New Behavior overrides cleanly!)
    const parsedMoveDirs = [...movementBehaviors]
      .reverse()
      .map((beh) => parseBehaviorDirection(beh))
      .filter((d): d is ChallengeDirection => d !== null);
    const primaryMovingDir = parsedMoveDirs.find((d) => d !== 'static');

    if (primaryMovingDir) {
      direction = primaryMovingDir;
    } else if (parsedMoveDirs.includes('static')) {
      direction = 'static';
    } else if (fires && movementBehaviors.length === 0) {
      // Pure firing object (e.g. cannon / turret firing) stays positioned on stage while shooting projectiles!
      direction = 'static';
    } else if (basePattern === 'falling-hazard') {
      direction = 'down';
    } else {
      direction = 'left';
    }

    // Merge parameters across all enabled behaviors (newest first so newly added behavior params take precedence)
    for (const beh of [...enabledBehaviors].reverse()) {
      if (beh.parameters && beh.parameters.length > 0) {
        activeParams.push(...beh.parameters);
      }
    }
    if (activeParams.length === 0 && node.fields.relatedBehaviors === undefined) {
      activeParams =
        node.fields.relatedParameters !== undefined
          ? node.fields.relatedParameters
          : inferred.relatedParameters ?? [];
    }
  }

  const pattern: ChallengePattern =
    basePattern === 'collectible'
      ? 'collectible'
      : direction === 'down'
        ? 'falling-hazard'
        : 'ground-hazard';

  // Sync speedMultiplier with active behavior Speed parameter if edited (exclude projectile speed)
  const moveParam = activeParams.find(
    (p) =>
      p.id === 'auto-move-speed' ||
      (/speed|速度/i.test(p.name) &&
        p.id !== 'auto-projectile-speed' &&
        !/弹幕|发射|projectile|bullet/i.test(p.name)),
  );
  const speedMultiplier =
    enabledBehaviors.length === 0
      ? 1.0
      : moveParam && Number.isFinite(moveParam.value) && moveParam.value > 0
        ? Math.max(0.35, Math.min(2.6, moveParam.value / 3))
        : speed === 'fast'
          ? 1.42
          : speed === 'slow'
            ? 0.68
            : 1.0;

  const projSpeedParam = activeParams.find(
    (p) =>
      p.id === 'auto-projectile-speed' ||
      /弹幕速度|发射速度|projectile\s*speed|bullet\s*speed/i.test(p.name),
  );
  const projectileSpeed =
    projSpeedParam && Number.isFinite(projSpeedParam.value) && projSpeedParam.value > 0
      ? Math.max(1, Math.min(20, projSpeedParam.value))
      : 5;

  const fireIntervalParam = activeParams.find(
    (p) =>
      p.id === 'auto-fire-interval' ||
      /发射间隔|开火间隔|fire\s*interval|cooldown/i.test(p.name),
  );
  const fireIntervalSec =
    fireIntervalParam && Number.isFinite(fireIntervalParam.value) && fireIntervalParam.value >= 0.25
      ? Math.max(0.25, Math.min(10, fireIntervalParam.value))
      : 1.8;

  const bounceParam = activeParams.find(
    (p) => p.id === 'auto-bounce-height' || /弹跳高度|bounce\s*height/i.test(p.name),
  );
  const bounceHeight =
    bounceParam && Number.isFinite(bounceParam.value)
      ? Math.max(10, Math.min(130, bounceParam.value))
      : 42;

  const flyParam = activeParams.find(
    (p) => p.id === 'auto-fly-height' || /飞行高度|fly\s*height/i.test(p.name),
  );
  const flyHeight =
    enabledBehaviors.length === 0
      ? 0
      : flyParam && Number.isFinite(flyParam.value)
        ? Math.max(0, Math.min(130, flyParam.value))
        : 0;

  const gravityParam = activeParams.find(
    (p) => p.id === 'auto-gravity' || /重力|gravity/i.test(p.name),
  );
  const gravityMultiplier =
    enabledBehaviors.length === 0
      ? 1
      : gravityParam && Number.isFinite(gravityParam.value) && gravityParam.value > 0
        ? Math.max(0.2, Math.min(3, gravityParam.value))
        : 1;

  const rawSpawning =
    node.fields.challengeSpawning ??
    inferred.challengeSpawning ??
    createDefaultChallengeSpawning();
  const freq = rawSpawning.frequency === 'once' ? 'once' : 'interval';
  const spawning: ChallengeSpawningConfig = {
    frequency: freq,
    intervalSec:
      typeof rawSpawning.intervalSec === 'number' &&
      Number.isFinite(rawSpawning.intervalSec) &&
      rawSpawning.intervalSec >= 0.3
        ? rawSpawning.intervalSec
        : 2,
    spawnCount:
      typeof rawSpawning.spawnCount === 'number' &&
      Number.isFinite(rawSpawning.spawnCount) &&
      rawSpawning.spawnCount >= 1
        ? Math.round(rawSpawning.spawnCount)
        : 1,
    maxAlive:
      typeof rawSpawning.maxAlive === 'number' &&
      Number.isFinite(rawSpawning.maxAlive) &&
      rawSpawning.maxAlive >= 1
        ? Math.round(rawSpawning.maxAlive)
        : freq === 'once'
          ? 1
          : 3,
  };

  const bounces =
    enabledBehaviors.length > 0 && /弹|跳|跃|bounce|hop|jump/i.test(combinedEnabledText);
  const rotates =
    enabledBehaviors.length > 0 && /滚|转|旋|roll|spin|rotate/i.test(combinedEnabledText);
  const isSceneOnly = false;

  return {
    pattern,
    direction,
    speed,
    speedMultiplier,
    visual,
    bounces,
    rotates,
    fires,
    fireDirection,
    projectileSpeed,
    fireIntervalSec,
    bounceHeight,
    flyHeight,
    gravityMultiplier,
    spawning,
    isSceneOnly,
  };
}

export function resolveChallengeTimeLimitSec(
  node: BoardNode,
  edges: BoardEdge[],
): number | null {
  const inferred = inferCardFieldsFromText('challenge', node.note, 'en', {
    promptInput: node.promptInput,
  });
  const params =
    node.fields.relatedParameters !== undefined
      ? node.fields.relatedParameters
      : inferred.relatedParameters ?? [];
  const timeParam = params.find(
    (p) =>
      p.id === 'auto-time-limit' ||
      /time\s*limit|countdown|timer|时长|限时|倒计时/i.test(p.name),
  );
  if (timeParam && Number.isFinite(timeParam.value) && timeParam.value > 0) {
    return timeParam.value;
  }

  // Also activate a default countdown if an outgoing edge from this Challenge (or its associated Actions) waits on time_up
  const connectedActionIds = new Set(
    edges
      .filter((e) => e.fromId === node.id || e.toId === node.id)
      .map((e) => (e.fromId === node.id ? e.toId : e.fromId))
      .filter((id): id is string => Boolean(id)),
  );
  const checksTimeUp = edges.some((e) => {
    const isRelevant =
      e.fromId === node.id ||
      (e.fromId !== null && connectedActionIds.has(e.fromId)) ||
      (e.fromId === null && e.toId === node.id);
    if (!isRelevant) return false;
    return Boolean(
      e.conditionGroup?.clauses.some(
        (c) => c.kind === 'event' && normalizeEventId(c.eventId) === 'time_up',
      ),
    );
  });
  return checksTimeUp ? 10 : null;
}

export type ActionDirection =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'patrol'
  | 'toward-target'
  | 'static';

export function parseActionDirection(rawDirection?: string): ActionDirection {
  const s = (rawDirection ?? '').trim().toLowerCase();
  if (!s) return 'right';
  if (/来回|左右|往返|摆动|back\s*and\s*forth|patrol|oscillat/.test(s)) return 'patrol';
  if (/朝向目标|朝向敌人|瞄准|toward\s*(?:target|enemy)|aim/.test(s)) return 'toward-target';
  if (/原地|静止|不动|in\s+place|stationary|static|fixed/.test(s)) return 'static';
  if (s === '左' || s === 'l' || /向左|往左|朝左|左移|后退|\bleft(?:ward|wards)?\b|\bback(?:ward)?\b/.test(s)) {
    return 'left';
  }
  if (s === '右' || s === 'r' || /向右|往右|朝右|右移|前进|\bright(?:ward|wards)?\b|\bforward\b/.test(s)) {
    return 'right';
  }
  if (s === '上' || s === 'u' || /向上|往上|朝上|上移|上升|\bup(?:ward|wards)?\b/.test(s)) {
    return 'up';
  }
  if (s === '下' || s === 'd' || /向下|往下|朝下|下移|下落|\bdown(?:ward|wards)?\b/.test(s)) {
    return 'down';
  }
  return 'right';
}

export function resolveActionControl(node: BoardNode): ActionControlConfig {
  if (node.fields.actionControl) return node.fields.actionControl;
  if (
    node.fields.actionCategory === 'object-interaction' ||
    node.fields.actionCategory === 'dialogue-choice'
  ) {
    return {
      device: 'mouse',
      input: 'Left Button',
      interactionType: 'press',
    };
  }
  const inferred = inferCardFieldsFromText('action', node.note).actionControl;
  if (inferred) return inferred;
  return {
    device: 'keyboard',
    input: node.fields.keyBinding || 'Space',
    interactionType: 'press',
  };
}

/**
 * Resolves Action execution config STRICTLY from the detail card (`actionBehavior` + `actionControl`),
 * falling back to inferred defaults only when the detail card has not been explicitly configured yet.
 */
export function resolveActionConfig(node: BoardNode): {
  category: ActionCategoryMode;
  kind: ActionExecutionKind;
  mechanic: ActionMechanic;
  direction: ActionDirection;
  enabled: boolean;
  actionLabel: string;
  parameters: CardParameterItem[];
  keyBinding: string;
  control: ActionControlConfig;
  objectInteraction?: ActionObjectInteractionConfig;
  dialogueChoice?: ActionDialogueChoiceConfig;
} {
  const category: ActionCategoryMode =
    node.fields.actionCategory ?? 'character-behavior';
  const inferred = inferCardFieldsFromText('action', node.note, 'en', {
    promptInput: node.promptInput,
  });
  const behavior = resolveActionBehavior(node, 'en', inferred);
  const kind: ActionExecutionKind = parseActionExecutionKind(behavior.action);
  const mechanic: ActionMechanic = node.fields.actionBehavior
    ? actionKindToMechanic(kind)
    : (node.fields.actionMechanic ?? actionKindToMechanic(kind));
  const direction: ActionDirection = parseActionDirection(behavior.direction);
  const enabled =
    category === 'character-behavior' ? behavior.enabled !== false : true;
  const parameters = behavior.parameters ?? node.fields.relatedParameters ?? [];
  const control = resolveActionControl(node);
  const keyBinding =
    node.fields.actionControl !== undefined ||
    category === 'object-interaction' ||
    category === 'dialogue-choice'
      ? formatActionControlKey(control)
      : (node.fields.keyBinding ?? inferred.keyBinding ?? 'Space');
  const objectInteraction = node.fields.actionObjectInteraction;
  const dialogueChoice = node.fields.actionDialogueChoice;

  let actionLabel = behavior.action;
  if (category === 'object-interaction') {
    const itype = control.interactionType;
    actionLabel =
      itype === 'press' && control.device === 'mouse'
        ? 'Click'
        : itype === 'double-click'
          ? 'Double click'
          : `${itype.charAt(0).toUpperCase()}${itype.slice(1)}`;
  } else if (category === 'dialogue-choice') {
    const code = dialogueChoice?.choiceCode?.trim();
    const txt = dialogueChoice?.choiceText?.trim();
    actionLabel = code
      ? txt
        ? `${code} · ${txt}`
        : code
      : node.note.trim() || 'Choice';
  }

  return {
    category,
    kind,
    mechanic,
    direction,
    enabled,
    actionLabel,
    parameters,
    keyBinding,
    control,
    objectInteraction,
    dialogueChoice,
  };
}

export function resolveOutcomeConfig(node: BoardNode): {
  scoreDelta: number;
  hpDelta: number;
  visual: OutcomeVisualKind;
} {
  const inferred = inferCardFieldsFromText('outcome', node.note);
  const fallbackDeltas = parseOutcomeDeltasFromText(node.note);
  const scoreDelta =
    node.fields.scoreDelta !== undefined ? node.fields.scoreDelta : fallbackDeltas.scoreDelta;
  const hpDelta =
    node.fields.hpDelta !== undefined ? node.fields.hpDelta : fallbackDeltas.hpDelta;
  const visual = node.fields.outcomeVisual ?? inferred.outcomeVisual ?? 'none';
  return { scoreDelta, hpDelta, visual };
}

export function findStartNodeId(
  nodes: BoardNode[],
  edges: BoardEdge[],
): string | null {
  const playable = getPlayableNodes(nodes).filter((n) => n.kind !== 'flow-control');
  if (playable.length === 0) return null;

  const allNodeMap = new Map(nodes.map((n) => [n.id, n]));
  const playableIds = new Set(playable.map((n) => n.id));
  const topLevel = playable.filter((n) => !n.parentId || !playableIds.has(n.parentId));
  const scopeNodes = topLevel.length > 0 ? topLevel : playable;

  const nodeMap = new Map(scopeNodes.map((n) => [n.id, n]));
  const forwardIncoming = new Map<string, number>();
  const guardedByEntryTrigger = new Set<string>();
  const associatedActionIds = new Set<string>();
  scopeNodes.forEach((n) => forwardIncoming.set(n.id, 0));

  for (const edge of edges) {
    if (edge.fromId === null) {
      if (nodeMap.has(edge.toId)) guardedByEntryTrigger.add(edge.toId);
      continue;
    }
    const from = nodeMap.get(edge.fromId);
    const to = nodeMap.get(edge.toId);
    if (!from || !to) continue;
    if (resolveEdgeType(edge, allNodeMap) === 'association') {
      if (isActionOwnerKind(from.kind) && to.kind === 'action') {
        associatedActionIds.add(to.id);
      } else if (from.kind === 'action' && isActionOwnerKind(to.kind)) {
        associatedActionIds.add(from.id);
      }
      continue;
    }
    if (to.x + 120 < from.x) continue;
    forwardIncoming.set(to.id, (forwardIncoming.get(to.id) ?? 0) + 1);
  }

  const roots = scopeNodes.filter(
    (n) =>
      (forwardIncoming.get(n.id) ?? 0) === 0 &&
      !guardedByEntryTrigger.has(n.id) &&
      !associatedActionIds.has(n.id),
  );
  const fallbackRoots = scopeNodes.filter(
    (n) => (forwardIncoming.get(n.id) ?? 0) === 0 && !guardedByEntryTrigger.has(n.id),
  );
  if (roots.length === 0 && fallbackRoots.length === 0 && guardedByEntryTrigger.size > 0) {
    return null;
  }
  const candidates =
    roots.length > 0 ? roots : fallbackRoots.length > 0 ? fallbackRoots : scopeNodes;

  const kindPriority: Record<string, number> = {
    group: 0,
    narration: 1,
    dialogue: 2,
    challenge: 3,
    action: 4,
    outcome: 5,
  };

  const sorted = [...candidates].sort((a, b) => {
    const pa = kindPriority[a.kind] ?? 9;
    const pb = kindPriority[b.kind] ?? 9;
    if (pa !== pb) return pa - pb;
    if (Math.abs(a.x - b.x) > 40) return a.x - b.x;
    return a.y - b.y;
  });

  return sorted[0]?.id ?? null;
}

export function computeLoopEdgeIds(
  nodes: BoardNode[],
  edges: BoardEdge[],
): Set<string> {
  const allNodeMap = new Map(nodes.map((n) => [n.id, n]));
  const playable = nodes.filter((n) => NODE_CATALOG[n.kind].isPlayable);
  const nodeMap = new Map(playable.map((n) => [n.id, n]));
  const playableEdges = edges.filter(
    (e): e is BoardEdge & { fromId: string } =>
      e.fromId !== null &&
      nodeMap.has(e.fromId) &&
      nodeMap.has(e.toId) &&
      resolveEdgeType(e, allNodeMap) === 'flow',
  );

  const loopIds = new Set<string>();
  const startId = findStartNodeId(nodes, edges) ?? playable[0]?.id ?? null;
  if (!startId) return loopIds;

  const adj = new Map<string, (BoardEdge & { fromId: string })[]>();
  for (const e of playableEdges) {
    const list = adj.get(e.fromId) ?? [];
    list.push(e);
    adj.set(e.fromId, list);
  }

  const state = new Map<string, 'visiting' | 'visited'>();
  const dfs = (u: string) => {
    state.set(u, 'visiting');
    for (const edge of adj.get(u) ?? []) {
      const vState = state.get(edge.toId);
      if (vState === 'visiting') {
        loopIds.add(edge.id);
      } else if (!vState) {
        dfs(edge.toId);
      }
    }
    state.set(u, 'visited');
  };

  dfs(startId);
  for (const node of playable) {
    if (!state.has(node.id)) dfs(node.id);
  }

  for (const edge of playableEdges) {
    const from = nodeMap.get(edge.fromId);
    const to = nodeMap.get(edge.toId);
    if (from && to && to.x + 120 < from.x && !loopIds.has(edge.id)) {
      const visited = new Set<string>([to.id]);
      const queue = [to.id];
      while (queue.length > 0) {
        const curr = queue.shift()!;
        if (curr === from.id) {
          loopIds.add(edge.id);
          break;
        }
        for (const nextEdge of adj.get(curr) ?? []) {
          if (!visited.has(nextEdge.toId)) {
            visited.add(nextEdge.toId);
            queue.push(nextEdge.toId);
          }
        }
      }
    }
  }

  return loopIds;
}

export function getEvaluatedOutgoing(
  activeNodeIds: string[],
  nodes: BoardNode[],
  edges: BoardEdge[],
  stats: PlayStats,
  customFlags: Record<string, boolean>,
  loopEdgeIds: Set<string>,
  scopedVariables: ScopedStateVariable[] = [],
  runtimeCtx?: PlayRuntimeContext,
): EvaluatedEdge[] {
  const allNodeMap = new Map(nodes.map((n) => [n.id, n]));
  const playableMap = new Map(getPlayableNodes(nodes).map((n) => [n.id, n]));
  const activeSet = new Set(activeNodeIds);
  const result: EvaluatedEdge[] = [];

  for (const edge of edges) {
    if (!edge.fromId || !activeSet.has(edge.fromId)) continue;
    if (resolveEdgeType(edge, allNodeMap) !== 'flow') continue;
    const target = playableMap.get(edge.toId);
    if (!target) continue;
    result.push({
      edge,
      target,
      evaluation: evaluateEdgeCondition(
        edge.condition,
        stats,
        customFlags,
        scopedVariables,
        edge.conditionGroup,
        runtimeCtx,
      ),
      isLoop: loopEdgeIds.has(edge.id),
    });
  }

  result.sort((a, b) => a.target.y - b.target.y || a.target.x - b.target.x);
  return result;
}

/**
 * Returns directed 'flow' edges pointing into an Action card that act as unlock gates
 * (e.g. Outcome --(cond)--> Action, Narration --> Action, standalone trigger --> Action).
 * Excludes legacy Challenge -> Action edges which act as direct bindings.
 */
export function getIncomingFlowGateEdgesForAction(
  actionId: string,
  nodes: BoardNode[],
  edges: BoardEdge[],
): BoardEdge[] {
  const allNodeMap = new Map(nodes.map((n) => [n.id, n]));
  const playableMap = new Map(getPlayableNodes(nodes).map((n) => [n.id, n]));
  return edges.filter((e) => {
    if (e.toId !== actionId) return false;
    if (resolveEdgeType(e, allNodeMap) !== 'flow') return false;
    if (e.fromId === null) return true;
    const fromNode = playableMap.get(e.fromId);
    if (!fromNode) return false;
    if (fromNode.kind === 'challenge') return false;
    return true;
  });
}

/**
 * Returns true when an Action card is linked to at least one playable Challenge, Narration, or Dialogue
 * via an undirected 'association' line (in either direction).
 */
export function isActionAssociatedWithAnyChallenge(
  actionId: string,
  nodes: BoardNode[],
  edges: BoardEdge[],
): boolean {
  const allNodeMap = new Map(nodes.map((n) => [n.id, n]));
  const playableMap = new Map(getPlayableNodes(nodes).map((n) => [n.id, n]));
  return edges.some((e) => {
    if (e.fromId === null) return false;
    if (resolveEdgeType(e, allNodeMap) !== 'association') return false;
    if (e.fromId === actionId) {
      return isActionOwnerKind(playableMap.get(e.toId)?.kind);
    }
    if (e.toId === actionId) {
      return isActionOwnerKind(playableMap.get(e.fromId)?.kind);
    }
    return false;
  });
}

/**
 * Resolves all playable Action cards associated with a given owner card (Challenge, Narration, or Dialogue)
 * via undirected 'association' links in either direction (or legacy Challenge -> Action flow edges).
 * If an associated Action also has incoming directed flow arrow(s) (e.g. Outcome --(cond)--> Action),
 * it stays LOCKED until one of those incoming flow arrows fires and unlocks it in `unlockedActionIds`.
 */
export function getAssociatedActionsForChallenge(
  challengeId: string,
  nodes: BoardNode[],
  edges: BoardEdge[],
  stats: PlayStats,
  customFlags: Record<string, boolean>,
  scopedVariables: ScopedStateVariable[] = [],
  runtimeCtx?: PlayRuntimeContext,
  unlockedActionIds?: Set<string>,
): { edge: BoardEdge; target: BoardNode; evaluation: ConditionEvaluation }[] {
  const allNodeMap = new Map(nodes.map((n) => [n.id, n]));
  const playableMap = new Map(getPlayableNodes(nodes).map((n) => [n.id, n]));
  const ownerNode = playableMap.get(challengeId);
  const result: { edge: BoardEdge; target: BoardNode; evaluation: ConditionEvaluation }[] = [];
  const seenActionIds = new Set<string>();

  for (const edge of edges) {
    if (edge.fromId === null) continue;
    const kind = resolveEdgeType(edge, allNodeMap);
    let candidateAction: BoardNode | undefined;

    if (kind === 'association') {
      if (edge.fromId === challengeId) {
        candidateAction = playableMap.get(edge.toId);
      } else if (edge.toId === challengeId) {
        candidateAction = playableMap.get(edge.fromId);
      }
    } else if (edge.fromId === challengeId && ownerNode?.kind === 'challenge') {
      candidateAction = playableMap.get(edge.toId);
    }

    if (!candidateAction || candidateAction.kind !== 'action') continue;
    if (seenActionIds.has(candidateAction.id)) continue;
    seenActionIds.add(candidateAction.id);

    const incomingGates = getIncomingFlowGateEdgesForAction(
      candidateAction.id,
      nodes,
      edges,
    );
    const isLockedByIncomingFlow =
      incomingGates.length > 0 && !(unlockedActionIds?.has(candidateAction.id));

    let evaluation: ConditionEvaluation;
    if (isLockedByIncomingFlow) {
      const gateLabels = incomingGates
        .map((gateEdge) => {
          const cond = gateEdge.condition?.trim();
          if (cond) return cond;
          if (gateEdge.fromId) {
            const src = playableMap.get(gateEdge.fromId);
            if (src) {
              const label = src.note.trim() || src.title.trim() || src.kind;
              return label.length > 28 ? `${label.slice(0, 27)}…` : label;
            }
          }
          return 'Locked';
        })
        .filter(Boolean);
      evaluation = {
        hasCondition: true,
        passed: false,
        kind: 'structured',
        raw: gateLabels.join(' / ') || 'Locked',
      };
    } else {
      evaluation = evaluateEdgeCondition(
        edge.condition,
        stats,
        customFlags,
        scopedVariables,
        edge.conditionGroup,
        runtimeCtx,
      );
    }

    result.push({
      edge,
      target: candidateAction,
      evaluation,
    });
  }

  result.sort((a, b) => a.target.y - b.target.y || a.target.x - b.target.x);
  return result;
}
