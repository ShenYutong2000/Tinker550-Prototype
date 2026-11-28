import type { AssetCategoryId, AssetItem } from '../asset-library/assetLibraryModel';
import type { Language } from '../../../shared/i18n';
import {
  NODE_CATALOG,
  actionKindToMechanic,
  buildActionBehaviorDefaults,
  buildChallengeBehaviorDefaults,
  createChallengeBehaviorId,
  createDefaultChallengeSpawning,
  createParameterId,
  formatActionControlKey,
  formatBehaviorSummary,
  getDescendantNodeIds,
  getNodeAssetIds,
  inferCardFieldsFromText,
  parseActionExecutionKind,
  resolveActionBehavior,
  resolveChallengeBehaviors,
  type ActionControlConfig,
  type ActionMechanic,
  type BoardNode,
  type CardParameterItem,
  type ChallengeBehaviorConfig,
  type ChallengeSpawningConfig,
  type CharacterBehaviorDimension,
  type ControlDevice,
  type ControlInteractionType,
  type ObjectBehaviorDimension,
  type OutcomeBehaviorChangeConfig,
  type OutcomeSpawningChangeConfig,
} from './studioModel';

export interface MatchingBehaviorCardsResult {
  matching: BoardNode[];
  others: BoardNode[];
}

export interface ObjectBehaviorOption {
  card: BoardNode;
  behavior: ChallengeBehaviorConfig;
  behaviorId: string;
  behaviorIndex: number;
  isMatchingAsset: boolean;
}

export interface ActionCardOriginalSnapshot {
  actionText: string;
  direction: string;
  enabled: boolean;
  mechanic: ActionMechanic;
  control: ActionControlConfig;
  keyBinding: string;
  parameters: CardParameterItem[];
}

/**
 * Returns the candidate playable cards visible to an Outcome card:
 * - If the Outcome card is inside a Group, restricts strictly to cards inside that Group.
 * - Otherwise, includes all playable cards on the Design Board.
 */
export function getScopedNodesForOutcome(
  outcomeNode: Pick<BoardNode, 'id' | 'parentId'>,
  nodes: BoardNode[],
): BoardNode[] {
  if (outcomeNode.parentId) {
    const descSet = new Set(getDescendantNodeIds(outcomeNode.parentId, nodes));
    return nodes.filter(
      (n) => n.id !== outcomeNode.id && descSet.has(n.id) && NODE_CATALOG[n.kind].isPlayable,
    );
  }
  return nodes.filter((n) => n.id !== outcomeNode.id && NODE_CATALOG[n.kind].isPlayable);
}

/**
 * Collects the IDs of all assets referenced on the Design Board (or inside the Outcome's Group
 * when the Outcome card lives inside a Group).
 */
export function getScopedBoardAssetIds(
  outcomeNode: Pick<BoardNode, 'id' | 'parentId'>,
  nodes: BoardNode[],
  assetItems: AssetItem[],
): Set<string> {
  const scopedCards = getScopedNodesForOutcome(outcomeNode, nodes);
  const ids = new Set<string>();
  const nameToId = new Map<string, string>();
  for (const a of assetItems) {
    const key = a.name.trim().toLowerCase();
    if (key) nameToId.set(key, a.id);
  }

  for (const card of scopedCards) {
    for (const aid of getNodeAssetIds(card)) {
      ids.add(aid);
    }
    const p = card.promptInput;
    if (p?.obstacleAssetId) ids.add(p.obstacleAssetId);
    if (p?.actorAssetId) ids.add(p.actorAssetId);
    if (p?.sceneAssetId) ids.add(p.sceneAssetId);
    if (p?.outcomeChangingTargetAssetId) ids.add(p.outcomeChangingTargetAssetId);
    if (card.fields.outcomeChangingAssetId) ids.add(card.fields.outcomeChangingAssetId);

    // Name-based fallback for cards where the student typed a character/object name directly
    const nameCandidates = [
      card.kind === 'dialogue' ? card.title : '',
      p?.obstacle ?? '',
      p?.actorName ?? '',
    ];
    for (const raw of nameCandidates) {
      const k = raw.trim().toLowerCase();
      if (!k) continue;
      const matched = nameToId.get(k);
      if (matched) ids.add(matched);
    }
  }
  return ids;
}

/**
 * Filters `assetItems` so Characters and Objects only include assets that actually appear
 * on the Design Board (or inside the Outcome card's Group if nested inside a Group).
 */
export function filterAssetsForOutcomeScope(
  outcomeNode: Pick<BoardNode, 'id' | 'parentId'>,
  nodes: BoardNode[],
  assetItems: AssetItem[],
  scopedCategories: AssetCategoryId[] = ['characters', 'objects'],
): AssetItem[] {
  const scopedIds = getScopedBoardAssetIds(outcomeNode, nodes, assetItems);
  const catSet = new Set<AssetCategoryId>(scopedCategories);
  return assetItems.filter((a) => !catSet.has(a.categoryId) || scopedIds.has(a.id));
}

export function getBehaviorCardDisplayLabel(card: BoardNode, lang: Language): string {
  if (card.kind === 'action') {
    const beh = card.fields.actionBehavior;
    if (beh?.action?.trim()) {
      const dir = beh.direction?.trim();
      return dir ? `${beh.action.trim()} (${dir})` : beh.action.trim();
    }
    return (
      card.promptInput?.playerAction?.trim() ||
      card.note.trim() ||
      (lang === 'zh' ? '未命名动作' : 'Untitled action')
    );
  }
  if (card.kind === 'challenge') {
    const behaviors = resolveChallengeBehaviors(card, lang);
    const firstSummary = formatBehaviorSummary(behaviors[0], lang);
    return (
      card.promptInput?.obstacleAction?.trim() ||
      firstSummary ||
      card.note.trim() ||
      (lang === 'zh' ? '未命名行为' : 'Untitled behavior')
    );
  }
  return card.note.trim() || card.title.trim() || card.id;
}

export function resolveActionCardOriginalFields(
  actionNode: BoardNode,
  lang: Language,
): ActionCardOriginalSnapshot {
  const inferred = inferCardFieldsFromText('action', actionNode.note, lang, {
    promptInput: actionNode.promptInput,
  });
  const behavior = resolveActionBehavior(actionNode, lang, inferred);
  const actionText =
    behavior.action.trim() ||
    (actionNode.promptInput?.mode !== 'custom'
      ? (actionNode.promptInput?.playerAction ?? '').trim() || actionNode.note.trim()
      : actionNode.note.trim());
  const direction = behavior.direction?.trim() || (lang === 'zh' ? '向右' : 'right');
  const enabled = behavior.enabled !== false;
  const control: ActionControlConfig = actionNode.fields.actionControl ??
    inferred.actionControl ?? {
      device: 'keyboard',
      input: actionNode.fields.keyBinding || 'Space',
      interactionType: 'press',
    };
  const mechanic: ActionMechanic = actionNode.fields.actionBehavior
    ? actionKindToMechanic(parseActionExecutionKind(behavior.action))
    : (actionNode.fields.actionMechanic ?? inferred.actionMechanic ?? 'ability');
  const keyBinding = formatActionControlKey(control);
  const parameters: CardParameterItem[] = (behavior.parameters ?? []).map((p) => ({
    ...p,
    formulaVariableIds: p.formulaVariableIds ? [...p.formulaVariableIds] : undefined,
  }));

  return {
    actionText,
    direction,
    enabled,
    mechanic,
    control: { ...control },
    keyBinding,
    parameters,
  };
}

export function getMatchingBehaviorCardsForAsset(
  asset: AssetItem | undefined,
  nodes: BoardNode[],
): MatchingBehaviorCardsResult {
  if (!asset) {
    const all = nodes.filter((n) => n.kind === 'action' || n.kind === 'challenge');
    return { matching: all, others: [] };
  }

  const assetNameLower = asset.name.trim().toLowerCase();

  if (asset.categoryId === 'characters') {
    const actionNodes = nodes.filter((n) => n.kind === 'action');
    const matching: BoardNode[] = [];
    const others: BoardNode[] = [];
    for (const n of actionNodes) {
      const boundIds = getNodeAssetIds(n);
      const isMatch =
        n.promptInput?.actorAssetId === asset.id ||
        boundIds.includes(asset.id) ||
        (assetNameLower.length > 0 &&
          (n.promptInput?.actorName ?? '').trim().toLowerCase() === assetNameLower);
      if (isMatch) matching.push(n);
      else others.push(n);
    }
    return { matching, others };
  }

  if (asset.categoryId === 'objects') {
    const challengeNodes = nodes.filter((n) => n.kind === 'challenge');
    const matching: BoardNode[] = [];
    const others: BoardNode[] = [];
    for (const n of challengeNodes) {
      const boundIds = getNodeAssetIds(n);
      const isMatch =
        n.promptInput?.obstacleAssetId === asset.id ||
        boundIds.includes(asset.id) ||
        (assetNameLower.length > 0 &&
          (n.promptInput?.obstacle ?? '').trim().toLowerCase() === assetNameLower);
      if (isMatch) matching.push(n);
      else others.push(n);
    }
    return { matching, others };
  }

  return { matching: [], others: [] };
}

export function getObjectBehaviorsForAsset(
  asset: AssetItem | undefined,
  nodes: BoardNode[],
  lang: Language,
): ObjectBehaviorOption[] {
  const { matching, others } = getMatchingBehaviorCardsForAsset(asset, nodes);
  const result: ObjectBehaviorOption[] = [];

  const pushCard = (card: BoardNode, isMatchingAsset: boolean) => {
    if (card.kind !== 'challenge') return;
    const list = resolveChallengeBehaviors(card, lang);
    list.forEach((beh, idx) => {
      result.push({
        card,
        behavior: beh,
        behaviorId: beh.id || `beh-${idx + 1}`,
        behaviorIndex: idx,
        isMatchingAsset,
      });
    });
  };

  matching.forEach((c) => pushCard(c, true));
  others.forEach((c) => pushCard(c, false));
  return result;
}

function parseDirectionFromChangeText(
  text: string,
  lang: Language,
  originalDirection?: string,
): string | null {
  const isZh = lang === 'zh';
  const s = text.toLowerCase();

  if (/反向|反方向|掉头|折返|reverse|opposite/.test(s)) {
    const orig = (originalDirection ?? '').toLowerCase();
    if (/向右|\bright\b/.test(orig)) return isZh ? '向左' : 'left';
    if (/向左|\bleft\b/.test(orig)) return isZh ? '向右' : 'right';
    if (/向下|\bdown/.test(orig)) return isZh ? '向上' : 'upward';
    if (/向上|\bup/.test(orig)) return isZh ? '向下' : 'downward';
    return isZh ? '向右' : 'right';
  }
  if (/来回|左右|往返|巡逻|摆动|back\s*and\s*forth|patrol|oscillat|swing/.test(s)) {
    return isZh ? '来回' : 'back and forth';
  }
  if (/朝向目标|朝向敌人|瞄准|toward\s*(?:target|enemy)|aim/.test(s)) {
    return isZh ? '朝向目标' : 'toward target';
  }
  if (/朝向玩家|追向玩家|向玩家|toward\s*player|chase\s*player/.test(s)) {
    return isZh ? '朝向玩家' : 'toward player';
  }
  if (/向右|往右|朝右|右移|\bright(?:ward|wards)?\b/.test(s)) {
    return isZh ? '向右' : 'right';
  }
  if (/向左|往左|朝左|左移|\bleft(?:ward|wards)?\b/.test(s)) {
    return isZh ? '向左' : 'left';
  }
  if (/向下|往下|朝下|下移|下落|掉落|\bdown(?:ward|wards)?\b/.test(s)) {
    return isZh ? '向下' : 'downward';
  }
  if (/向上|往上|朝上|上移|上升|\bup(?:ward|wards)?\b/.test(s)) {
    return isZh ? '向上' : 'upward';
  }
  if (/原地|静止|不动|\bin\s+place\b|stationary|static/.test(s)) {
    return isZh ? '原地' : 'in place';
  }
  return null;
}

function adjustParametersFromText(
  origParams: CardParameterItem[],
  text: string,
  lang: Language,
): { matched: boolean; nextParams: CardParameterItem[] } {
  const s = text.toLowerCase();
  const isZh = lang === 'zh';
  const cloned = origParams.map((p) => ({ ...p }));
  let matched = false;

  const roundClean = (n: number, step?: number) => {
    const decimals = step && step < 1 ? (step < 0.1 ? 2 : 1) : 1;
    const factor = Math.pow(10, decimals);
    return Math.round(n * factor) / factor;
  };

  const clampParam = (p: CardParameterItem, val: number) => {
    let out = val;
    if (typeof p.min === 'number') out = Math.max(p.min, out);
    if (typeof p.max === 'number') out = Math.min(p.max, out);
    return roundClean(out, p.step);
  };

  const findParam = (re: RegExp) =>
    cloned.find((p) => re.test(p.name) || re.test(p.id));

  const applyNumericCue = (
    targetParam: CardParameterItem | undefined,
    clauseRegex: RegExp,
    upRegex: RegExp,
    downRegex: RegExp,
  ) => {
    if (!targetParam) return;
    const explicitSet = text.match(clauseRegex);
    if (explicitSet) {
      const val = Number(explicitSet[1]);
      if (Number.isFinite(val)) {
        targetParam.value = clampParam(targetParam, val);
        matched = true;
        return;
      }
    }
    const deltaMatch = text.match(/([+-])\s*(\d+(?:\.\d+)?)/);
    if (deltaMatch && (upRegex.test(s) || downRegex.test(s) || cloned.length === 1)) {
      const delta = Number(deltaMatch[2]) * (deltaMatch[1] === '-' ? -1 : 1);
      if (Number.isFinite(delta)) {
        targetParam.value = clampParam(targetParam, targetParam.value + delta);
        matched = true;
        return;
      }
    }
    if (/翻倍|加倍|两倍|\bdouble\b|x\s*2|\*\s*2/.test(s)) {
      targetParam.value = clampParam(targetParam, targetParam.value * 2);
      matched = true;
      return;
    }
    if (/减半|一半|\bhalf\b|\/\s*2/.test(s)) {
      targetParam.value = clampParam(targetParam, targetParam.value * 0.5);
      matched = true;
      return;
    }
    if (upRegex.test(s)) {
      targetParam.value = clampParam(targetParam, targetParam.value * 1.5);
      matched = true;
    } else if (downRegex.test(s)) {
      targetParam.value = clampParam(targetParam, targetParam.value * 0.6);
      matched = true;
    }
  };

  // Speed
  const speedParam = findParam(/speed|速度|速率/i);
  if (/速度|速率|变快|加快|加速|更快|变慢|减速|更慢|speed|faster|slower|quicker/.test(s)) {
    if (speedParam) {
      applyNumericCue(
        speedParam,
        /(?:速度|速率|speed)[^\d-]*?(?:变成|变为|改为|设为|=|to)?\s*(\d+(?:\.\d+)?)/i,
        /变快|加快|加速|更快|提高|提升|faster|quicker|speed\s*up|increase/,
        /变慢|减速|更慢|降低|减慢|slower|slow\s*down|decrease/,
      );
    } else {
      const explicit = text.match(/(?:速度|速率|speed)[^\d]*(\d+(?:\.\d+)?)/i);
      const val = explicit
        ? Number(explicit[1])
        : /变慢|减速|更慢|slower|slow/.test(s)
          ? 2
          : 6;
      cloned.push({
        id: createParameterId(),
        name: isZh ? '移动速度' : 'Move Speed',
        value: val,
        unit: isZh ? '格/秒' : 'u/s',
        min: 0.5,
        max: 15,
        step: 0.5,
      });
      matched = true;
    }
  }

  // Height (Jump / Bounce / Fly)
  const heightParam = findParam(/height|高度|跳/i);
  if (/高度|跳得更高|更高|跳得更低|更低|弹跳|height|higher|lower|jump/.test(s)) {
    if (heightParam) {
      applyNumericCue(
        heightParam,
        /(?:高度|跳跃高度|弹跳高度|飞行高度|height)[^\d-]*?(?:变成|变为|改为|设为|=|to)?\s*(\d+(?:\.\d+)?)/i,
        /更高|增加|提高|提升|higher|increase/,
        /更低|降低|减少|lower|decrease/,
      );
    } else if (/高度|跳得更高|higher/.test(s)) {
      const explicit = text.match(/(?:高度|height)[^\d]*(\d+(?:\.\d+)?)/i);
      cloned.push({
        id: createParameterId(),
        name: isZh ? '跳跃高度' : 'Jump Height',
        value: explicit ? Number(explicit[1]) : 170,
        unit: 'px',
        min: 40,
        max: 260,
        step: 10,
      });
      matched = true;
    }
  }

  // Cooldown / Interval / Duration
  const cdParam = findParam(/cooldown|interval|duration|冷却|间隔|时长/i);
  if (/冷却|间隔|时长|cd|cooldown|interval|duration|更短|更长/.test(s)) {
    if (cdParam) {
      applyNumericCue(
        cdParam,
        /(?:冷却|间隔|时长|cd|cooldown|interval|duration)[^\d-]*?(?:变成|变为|改为|设为|=|to)?\s*(\d+(?:\.\d+)?)/i,
        /更长|增加|变长|longer|increase/,
        /更短|减少|缩短|变短|shorter|faster|reduce|decrease/,
      );
    }
  }

  // Distance / Range / Gravity
  const rangeParam = findParam(/distance|range|radius|gravity|距离|范围|半径|重力/i);
  if (/距离|范围|半径|重力|更远|更近|distance|range|radius|gravity|farther/.test(s)) {
    if (rangeParam) {
      applyNumericCue(
        rangeParam,
        /(?:距离|范围|半径|重力|distance|range|radius|gravity)[^\d-]*?(?:变成|变为|改为|设为|=|to)?\s*(\d+(?:\.\d+)?)/i,
        /更远|更大|增加|提高|farther|larger|increase|higher/,
        /更近|更小|减少|降低|shorter|smaller|decrease|lower/,
      );
    }
  }

  // Fallback: single parameter & explicit number like "变成 10"
  if (!matched && cloned.length === 1) {
    const bareSet = text.match(/(?:变成|变为|改为|设为|=|to)\s*(\d+(?:\.\d+)?)/i);
    if (bareSet) {
      cloned[0].value = clampParam(cloned[0], Number(bareSet[1]));
      matched = true;
    }
  }

  return { matched, nextParams: cloned };
}

function parseControlFromChangeText(
  text: string,
  origControl: ActionControlConfig,
): { matched: boolean; nextControl: ActionControlConfig } {
  const s = text.toLowerCase();
  const next: ActionControlConfig = { ...origControl };
  let matched = false;

  if (/鼠标右键|右键|right\s*(?:click|button)/.test(s)) {
    next.device = 'mouse';
    next.input = 'Right Button';
    next.customKey = undefined;
    matched = true;
  } else if (/鼠标左键|左键|鼠标点击|left\s*(?:click|button)/.test(s)) {
    next.device = 'mouse';
    next.input = 'Left Button';
    next.customKey = undefined;
    matched = true;
  } else if (/鼠标位置|跟随鼠标|mouse\s*position/.test(s)) {
    next.device = 'mouse';
    next.input = 'Mouse Position';
    next.customKey = undefined;
    matched = true;
  } else if (/空格|\bspace\b/.test(s)) {
    next.device = 'keyboard';
    next.input = 'Space';
    next.customKey = undefined;
    matched = true;
  } else if (/方向上|上方向键|上键|arrow\s*up/.test(s)) {
    next.device = 'keyboard';
    next.input = 'ArrowUp';
    next.customKey = undefined;
    matched = true;
  } else if (/方向下|下方向键|下键|arrow\s*down/.test(s)) {
    next.device = 'keyboard';
    next.input = 'ArrowDown';
    next.customKey = undefined;
    matched = true;
  } else if (/方向左|左方向键|arrow\s*left/.test(s)) {
    next.device = 'keyboard';
    next.input = 'ArrowLeft';
    next.customKey = undefined;
    matched = true;
  } else if (/方向右|右方向键|arrow\s*right/.test(s)) {
    next.device = 'keyboard';
    next.input = 'ArrowRight';
    next.customKey = undefined;
    matched = true;
  } else {
    const keyMatch = text.match(
      /(?:按键|键位|改为按|改成按|改按|换成|按|key(?:\s+to)?|press)\s*([A-Za-z0-9]|Shift|Enter|Tab|Ctrl)/i,
    );
    if (keyMatch) {
      const rawKey = keyMatch[1].length === 1 ? keyMatch[1].toUpperCase() : keyMatch[1];
      next.device = 'keyboard';
      if (['W', 'A', 'S', 'D'].includes(rawKey)) {
        next.input = rawKey;
        next.customKey = undefined;
      } else {
        next.input = 'custom';
        next.customKey = rawKey;
      }
      matched = true;
    }
  }

  const nextInteraction: ControlInteractionType | null = /双击|double\s*click/.test(s)
    ? 'double-click'
    : /拖拽|拖动|\bdrag\b/.test(s)
      ? 'drag'
      : /长按|按住|\bhold\b/.test(s)
        ? 'hold'
        : /松开|释放|\brelease\b/.test(s)
          ? 'release'
          : /单击|按一次|点按|press\s*once/.test(s)
            ? 'press'
            : null;

  if (nextInteraction) {
    next.interactionType = nextInteraction;
    if (
      (nextInteraction === 'double-click' || nextInteraction === 'drag') &&
      next.device !== 'mouse'
    ) {
      next.device = 'mouse';
      next.input = 'Left Button';
      next.customKey = undefined;
    }
    matched = true;
  }

  return { matched, nextControl: next };
}

/**
 * Smart auto-matching for Outcome -> New Behavior ("xxx 新增加了一个 xxx 行为").
 * Parses action, direction, and matching behavior parameters with status defaulted to On.
 */
export function inferOutcomeNewBehavior(params: {
  asset?: AssetItem;
  nodes: BoardNode[];
  behaviorText: string;
  existing?: OutcomeBehaviorChangeConfig;
  lang: Language;
}): OutcomeBehaviorChangeConfig {
  const { asset, nodes, behaviorText, existing, lang } = params;
  const isZh = lang === 'zh';
  const trimmed = behaviorText.trim();

  const { matching, others } = getMatchingBehaviorCardsForAsset(asset, nodes);
  const targetCardId =
    existing?.targetCardId ?? matching[0]?.id ?? others[0]?.id;

  const cleanedAction = trimmed
    .replace(
      /^(?:新增|添加|增加一个|新增加了一个|加上一个|多一个|新加|add\s+new|add\s+a|adds?|new)\s*(?:一个|行为|动作|behavior|action)?\s*/i,
      '',
    )
    .trim();

  const parsedDir = parseDirectionFromChangeText(cleanedAction || trimmed, lang);
  let actionOnly = cleanedAction;
  if (actionOnly && parsedDir) {
    actionOnly = actionOnly
      .replace(
        /(?:从左[往向到至]右|从右[往向到至]左|从上[往向到至]下|从下[往向到至]上|向左|向右|向上|向下|往左|往右|往上|往下|朝左|朝右|朝上|朝下|来回|左右|往返|朝向玩家|原地)(?:边|侧|方)?/g,
        '',
      )
      .replace(
        /\b(?:to the\s+)?(?:left(?:ward|wards)?|right(?:ward|wards)?|up(?:ward|wards)?|down(?:ward|wards)?|back\s+and\s+forth|toward\s+player|in\s+place)\b/gi,
        '',
      )
      .trim();
  }

  const actText =
    actionOnly ||
    cleanedAction ||
    existing?.addedBehavior?.action ||
    (isZh ? '移动' : 'moves');
  const defaults = buildChallengeBehaviorDefaults(
    actText,
    trimmed,
    lang,
    parsedDir ?? undefined,
  );
  const paramAdjusted = adjustParametersFromText(defaults.params, trimmed, lang);

  return {
    ...existing,
    mode: 'add',
    targetCardId,
    addedBehavior: {
      id: existing?.addedBehavior?.id || createChallengeBehaviorId(),
      mode: 'template',
      action: actText,
      direction: parsedDir ?? defaults.defaultDirection,
      parameters: paramAdjusted.matched ? paramAdjusted.nextParams : defaults.params,
      enabled: existing?.addedBehavior?.enabled ?? true,
    },
  };
}

/**
 * Smart auto-matching for Outcome -> Change -> Behavior front prompt ("有了什么改变").
 * Always operates in 'change' mode (New Behavior has its own top-level tab).
 */
export function inferOutcomeBehaviorChange(params: {
  asset?: AssetItem;
  nodes: BoardNode[];
  targetCardId?: string;
  changeText: string;
  existing?: OutcomeBehaviorChangeConfig;
  lang: Language;
}): OutcomeBehaviorChangeConfig {
  const { asset, nodes, targetCardId, changeText, existing, lang } = params;
  const isZh = lang === 'zh';
  const trimmed = changeText.trim();
  const s = trimmed.toLowerCase();

  const isCharacter = asset?.categoryId === 'characters';
  const resolvedCardId = targetCardId ?? existing?.targetCardId;
  const targetCard = resolvedCardId
    ? nodes.find((n) => n.id === resolvedCardId)
    : undefined;

  // --- Branch B: Character (always 'change', follows Action card: Control + Action Behavior [Action, Direction, Parameters, Status]) ---
  if (isCharacter) {
    const { matching, others } = getMatchingBehaviorCardsForAsset(asset, nodes);
    const effectiveCard =
      (targetCard?.kind === 'action' ? targetCard : undefined) ??
      matching[0] ??
      others[0];
    const orig = effectiveCard
      ? resolveActionCardOriginalFields(effectiveCard, lang)
      : {
          actionText: '',
          direction: isZh ? '向右' : 'right',
          enabled: true,
          mechanic: 'ability' as ActionMechanic,
          control: {
            device: 'keyboard' as ControlDevice,
            input: 'Space',
            interactionType: 'press' as ControlInteractionType,
          },
          keyBinding: 'Space',
          parameters: [] as CardParameterItem[],
        };

    const base: OutcomeBehaviorChangeConfig = {
      ...existing,
      mode: 'change',
      targetCardId: effectiveCard?.id,
    };

    if (!trimmed) return base;

    // Detect Action replacement special case ("改为冲刺" / "switch to shoot" / bare action verb like "fire" or "dash")
    const replaceMatch = trimmed.match(
      /(?:改为|改成|变为|变成|换成|替换为|switch\s+to|change\s+to|replace\s+with|becomes?)\s*([^\s，,。.!！]+)/i,
    );
    const charVerbCandidate = replaceMatch ? replaceMatch[1].trim() : trimmed;
    const isActionVerb =
      /跳|跃|冲刺|闪避|翻滚|射击|发射|开火|攻击|火球|激光|护盾|格挡|抵挡|下蹲|滑铲|移动|奔跑|飞行|jump|dash|dodge|shoot|fire|blast|attack|shield|block|crouch|slide|move|run|fly/i.test(
        charVerbCandidate,
      ) &&
      (Boolean(replaceMatch) ||
        !/速度|高度|冷却|按键|键|鼠标|长按|双击|方向|状态|开启|关闭|禁用|启用|快|慢|高|低|speed|height|cooldown|key|mouse|hold|direction|status|on|off|fast|slow|higher|lower/.test(
          trimmed,
        ));

    if (isActionVerb) {
      const defaults = buildActionBehaviorDefaults(charVerbCandidate, trimmed, lang);
      const parsedDir = parseDirectionFromChangeText(trimmed, lang, orig.direction);
      const paramAdj = adjustParametersFromText(defaults.params, trimmed, lang);
      return {
        ...base,
        characterDimensions: ['action'],
        overrideCharacterActionText: defaults.defaultActionLabel,
        overrideCharacterDirection: parsedDir ?? defaults.defaultDirection,
        overrideCharacterControl: defaults.defaultControl ?? orig.control,
        overrideCharacterParameters: (paramAdj.matched ? paramAdj.nextParams : defaults.params).map(
          (p) => ({ ...p }),
        ),
        overrideCharacterStatus: true,
      };
    }

    const dims: CharacterBehaviorDimension[] = [];
    let newCharacterStatus: boolean | undefined;
    if (/关闭|关掉|停止|停下|禁用|无法使用|暂停|取消|turn\s*off|disable|\bstop\b|\boff\b/.test(s)) {
      dims.push('status');
      newCharacterStatus = false;
    } else if (/开启|启用|打开|解锁|恢复|启动|turn\s*on|enable|unlock|resume|\bon\b/.test(s)) {
      dims.push('status');
      newCharacterStatus = true;
    }

    const parsedDir = parseDirectionFromChangeText(trimmed, lang, orig.direction);
    if (parsedDir) {
      dims.push('direction');
    }

    const ctrlRes = parseControlFromChangeText(trimmed, orig.control);
    if (ctrlRes.matched) {
      dims.push('control');
    }
    const paramRes = adjustParametersFromText(orig.parameters, trimmed, lang);
    if (paramRes.matched) {
      dims.push('parameters');
    }

    if (dims.length > 0) {
      return {
        ...base,
        characterDimensions: dims,
        ...(ctrlRes.matched ? { newCharacterControl: ctrlRes.nextControl } : {}),
        ...(parsedDir ? { newCharacterDirection: parsedDir } : {}),
        ...(paramRes.matched ? { newCharacterParameters: paramRes.nextParams } : {}),
        ...(newCharacterStatus !== undefined ? { newCharacterStatus } : {}),
      };
    }

    return base;
  }

  // --- Branch A: Object (Change existing Challenge behavior) ---
  const behaviorOptions = getObjectBehaviorsForAsset(asset, nodes, lang);
  const matchingOption =
    (resolvedCardId
      ? behaviorOptions.find(
          (opt) =>
            opt.card.id === resolvedCardId &&
            (!existing?.targetBehaviorId || opt.behaviorId === existing.targetBehaviorId),
        ) ?? behaviorOptions.find((opt) => opt.card.id === resolvedCardId)
      : undefined) ?? behaviorOptions[0];

  const origBeh = matchingOption?.behavior;
  const origDir = origBeh?.direction || (isZh ? '向左' : 'left');
  const origParams = (origBeh?.parameters ?? []).map((p) => ({ ...p }));

  const base: OutcomeBehaviorChangeConfig = {
    ...existing,
    mode: 'change',
    targetCardId: matchingOption?.card.id ?? resolvedCardId,
    targetBehaviorId: matchingOption?.behaviorId ?? existing?.targetBehaviorId,
  };

  if (!trimmed) return base;

  // Detect Action replacement special case ("改为弹跳" / "switch to fire" / bare action verb like "fire" or "bounce")
  const replaceMatch = trimmed.match(
    /(?:改为|改成|变为|变成|换成|替换为|switch\s+to|change\s+to|replace\s+with|becomes?)\s*([^\s，,。.!！]+)/i,
  );
  const objVerbCandidate = replaceMatch ? replaceMatch[1].trim() : trimmed;
  const isObjActionVerb =
    /弹跳|弹|跳|飞|飞行|飘|滚|滚动|旋转|追击|追|追踪|发射|开火|射击|吐|喷|火球|激光|下落|掉落|巡逻|摆动|静止|移动|bounce|fly|float|roll|spin|chase|shoot|fire|spit|launch|blast|laser|fall|drop|patrol|swing|move/i.test(
      objVerbCandidate,
    ) &&
    (Boolean(replaceMatch) ||
      !/速度|高度|方向|状态|开启|关闭|快|慢|高|低|speed|height|direction|status|on|off|fast|slow|higher|lower/.test(
        trimmed,
      ));

  if (isObjActionVerb) {
    const newAct = objVerbCandidate;
    const parsedDir = parseDirectionFromChangeText(trimmed, lang, origDir);
    const defaults = buildChallengeBehaviorDefaults(
      newAct,
      trimmed,
      lang,
      parsedDir ?? undefined,
    );
    const paramAdjusted = adjustParametersFromText(defaults.params, trimmed, lang);
    return {
      ...base,
      objectDimensions: ['action'],
      overrideObjectBehavior: {
        id: origBeh?.id || createChallengeBehaviorId(),
        mode: 'template',
        action: newAct,
        direction: parsedDir ?? defaults.defaultDirection,
        parameters: paramAdjusted.matched ? paramAdjusted.nextParams : defaults.params,
        enabled: true,
      },
    };
  }

  const dims: ObjectBehaviorDimension[] = [];
  let newDirection: string | undefined;
  let newStatus: boolean | undefined;
  let newObjectParameters: CardParameterItem[] | undefined;

  // Status
  if (/关闭|关掉|停止|停下|禁用|暂停|取消|turn\s*off|disable|\bstop\b|\boff\b/.test(s)) {
    dims.push('status');
    newStatus = false;
  } else if (/开启|启用|打开|恢复|启动|turn\s*on|enable|resume|\bon\b/.test(s)) {
    dims.push('status');
    newStatus = true;
  }

  // Direction
  const parsedDir = parseDirectionFromChangeText(trimmed, lang, origDir);
  if (parsedDir) {
    dims.push('direction');
    newDirection = parsedDir;
  }

  // Behavior Parameters
  const paramRes = adjustParametersFromText(origParams, trimmed, lang);
  if (paramRes.matched) {
    dims.push('parameters');
    newObjectParameters = paramRes.nextParams;
  }

  if (dims.length > 0) {
    return {
      ...base,
      objectDimensions: dims,
      ...(newDirection !== undefined ? { newDirection } : {}),
      ...(newObjectParameters !== undefined ? { newObjectParameters } : {}),
      ...(newStatus !== undefined ? { newStatus } : {}),
    };
  }

  return base;
}

export function formatOutcomeBehaviorSummary(
  cfg: OutcomeBehaviorChangeConfig | undefined,
  asset: AssetItem | undefined,
  lang: Language,
): string {
  if (!cfg) return '';
  const isZh = lang === 'zh';
  const isCharacter = asset?.categoryId === 'characters';

  if (!isCharacter && cfg.mode === 'add') {
    const label = formatBehaviorSummary(cfg.addedBehavior, lang);
    return label
      ? isZh
        ? `新增行为: ${label}`
        : `Add: ${label}`
      : isZh
        ? '新增行为'
        : 'Add behavior';
  }

  if (isCharacter) {
    const dims = cfg.characterDimensions ?? [];
    if (dims.includes('action')) {
      const act = cfg.overrideCharacterActionText?.trim();
      const dir = cfg.overrideCharacterDirection?.trim();
      const label = act && dir ? `${act} (${dir})` : act;
      return label
        ? isZh
          ? `改为 ${label}`
          : `Replace → ${label}`
        : isZh
          ? '覆盖原动作'
          : 'Replace action';
    }
    const parts: string[] = [];
    if (dims.includes('control') && cfg.newCharacterControl) {
      parts.push(formatActionControlKey(cfg.newCharacterControl));
    }
    if (dims.includes('direction') && cfg.newCharacterDirection) {
      parts.push(cfg.newCharacterDirection);
    }
    if (dims.includes('parameters') && (cfg.newCharacterParameters?.length ?? 0) > 0) {
      const p = cfg.newCharacterParameters![0];
      parts.push(`${p.name} ${p.value}${p.unit ?? ''}`);
    }
    if (dims.includes('status') && cfg.newCharacterStatus !== undefined) {
      parts.push(cfg.newCharacterStatus ? (isZh ? '开启 On' : 'On') : isZh ? '关闭 Off' : 'Off');
    }
    return parts.join(' · ');
  }

  const dims = cfg.objectDimensions ?? [];
  if (dims.includes('action')) {
    const label = formatBehaviorSummary(cfg.overrideObjectBehavior, lang);
    return label
      ? isZh
        ? `改为 ${label}`
        : `Replace → ${label}`
      : isZh
        ? '覆盖原行为'
        : 'Replace behavior';
  }
  const parts: string[] = [];
  if (dims.includes('direction') && cfg.newDirection) {
    parts.push(cfg.newDirection);
  }
  if (dims.includes('parameters') && (cfg.newObjectParameters?.length ?? 0) > 0) {
    const p = cfg.newObjectParameters![0];
    parts.push(`${p.name} ${p.value}${p.unit ?? ''}`);
  }
  if (dims.includes('status') && cfg.newStatus !== undefined) {
    parts.push(cfg.newStatus ? (isZh ? '开启 On' : 'On') : isZh ? '关闭 Off' : 'Off');
  }
  return parts.join(' · ');
}

/**
 * Returns only Object assets that are linked to at least one Challenge card
 * on the Design Board (or inside the enclosing Group when the Outcome is in a Group).
 */
export function getChallengeLinkedObjectsForOutcome(
  outcomeNode: Pick<BoardNode, 'id' | 'parentId'>,
  nodes: BoardNode[],
  assetItems: AssetItem[],
): { assets: AssetItem[]; challengeCardsByAssetId: Map<string, BoardNode[]> } {
  const scopedChallenges = getScopedNodesForOutcome(outcomeNode, nodes).filter(
    (n) => n.kind === 'challenge',
  );
  const objectAssets = assetItems.filter((a) => a.categoryId === 'objects');
  const challengeCardsByAssetId = new Map<string, BoardNode[]>();

  for (const asset of objectAssets) {
    const nameLower = asset.name.trim().toLowerCase();
    const matchedCards = scopedChallenges.filter((ch) => {
      const boundIds = getNodeAssetIds(ch);
      return (
        ch.promptInput?.obstacleAssetId === asset.id ||
        boundIds.includes(asset.id) ||
        (nameLower.length > 0 &&
          (ch.promptInput?.obstacle ?? '').trim().toLowerCase() === nameLower)
      );
    });
    if (matchedCards.length > 0) {
      challengeCardsByAssetId.set(asset.id, matchedCards);
    }
  }

  const assets = objectAssets.filter((a) => challengeCardsByAssetId.has(a.id));
  return { assets, challengeCardsByAssetId };
}

export function resolveChallengeOriginalSpawning(
  challengeNode: BoardNode,
  lang: Language = 'en',
): ChallengeSpawningConfig {
  const inferred = inferCardFieldsFromText('challenge', challengeNode.note, lang, {
    promptInput: challengeNode.promptInput,
  });
  const raw =
    challengeNode.fields.challengeSpawning ??
    inferred.challengeSpawning ??
    createDefaultChallengeSpawning();
  return {
    frequency: raw.frequency === 'once' ? 'once' : 'interval',
    intervalSec:
      typeof raw.intervalSec === 'number' && Number.isFinite(raw.intervalSec) && raw.intervalSec >= 0.3
        ? raw.intervalSec
        : 2,
    spawnCount:
      typeof raw.spawnCount === 'number' && Number.isFinite(raw.spawnCount) && raw.spawnCount >= 1
        ? Math.round(raw.spawnCount)
        : 1,
    maxAlive:
      typeof raw.maxAlive === 'number' && Number.isFinite(raw.maxAlive) && raw.maxAlive >= 1
        ? Math.round(raw.maxAlive)
        : raw.frequency === 'once'
          ? 1
          : 3,
  };
}

/**
 * Smart auto-matching for Outcome -> Change Assets -> Spawning front prompt ("出现方式发生什么变化").
 */
export function inferOutcomeSpawningChange(params: {
  asset?: AssetItem;
  nodes: BoardNode[];
  targetCardId?: string;
  changeText: string;
  existing?: OutcomeSpawningChangeConfig;
  lang: Language;
}): OutcomeSpawningChangeConfig {
  const { asset, nodes, targetCardId, changeText, existing, lang } = params;
  const trimmed = changeText.trim();
  const s = trimmed.toLowerCase();

  const { matching, others } = getMatchingBehaviorCardsForAsset(asset, nodes);
  const resolvedId = targetCardId ?? existing?.targetCardId;
  const targetCard =
    (resolvedId ? nodes.find((n) => n.id === resolvedId && n.kind === 'challenge') : undefined) ??
    matching[0] ??
    others[0];

  const orig: ChallengeSpawningConfig = targetCard
    ? resolveChallengeOriginalSpawning(targetCard, lang)
    : createDefaultChallengeSpawning();

  const next: ChallengeSpawningConfig = { ...orig };

  if (!trimmed) {
    return {
      targetCardId: targetCard?.id,
      newSpawning: existing?.newSpawning ? { ...existing.newSpawning } : next,
    };
  }

  const onceMentioned =
    /(?:仅出现\s*[1一]\s*次|只出现\s*[1一]\s*次|出现\s*[1一]\s*次|改为单次|单次出现|\bonce\b|only\s*once|single\s*spawn)/i.test(
      s,
    );
  const intervalMatch = trimmed.match(
    /(?:每隔?|间隔|每|every|interval)[^\d]*(\d+(?:\.\d+)?)\s*(?:s|sec|seconds?|秒)?/i,
  );
  const waveCountMatch = trimmed.match(
    /(?:每次|一次|同时出现|出现|生成|spawn)[^\d]*(\d+)\s*(?:只|个|波|个物品)?/i,
  );
  const maxAliveMatch = trimmed.match(
    /(?:最多|上限|同时最多|同时存在|max(?:\s*alive|\s*active)?|up\s*to)[^\d]*(\d+)\s*(?:只|个)?/i,
  );

  if (onceMentioned) {
    next.frequency = 'once';
    next.maxAlive = maxAliveMatch ? Math.max(1, Math.min(30, Number(maxAliveMatch[1]))) : 1;
  } else {
    if (
      intervalMatch ||
      waveCountMatch ||
      /间隔|每隔|持续|不断|循环|一直|更频繁|加快|变快|更慢|变慢|interval|every|keep\s*spawning|faster|slower|frequent/i.test(
        s,
      )
    ) {
      next.frequency = 'interval';
    }

    if (intervalMatch) {
      const val = Number(intervalMatch[1]);
      if (Number.isFinite(val) && val >= 0.5) {
        next.intervalSec = Math.round(val * 10) / 10;
      }
    } else if (/更频繁|频繁|加快|变快|更快|间隔变短|缩短|faster|more\s*frequent|shorter/i.test(s)) {
      next.intervalSec = Math.max(0.5, Math.round(orig.intervalSec * 0.6 * 10) / 10);
    } else if (/更慢|变慢|稀疏|间隔变长|变长|slower|less\s*frequent|longer/i.test(s)) {
      next.intervalSec = Math.min(60, Math.round(orig.intervalSec * 1.5 * 10) / 10);
    }

    if (waveCountMatch && !maxAliveMatch) {
      const val = Math.round(Number(waveCountMatch[1]));
      if (Number.isFinite(val) && val >= 1) {
        next.spawnCount = Math.max(1, Math.min(10, val));
        next.maxAlive = Math.max(next.maxAlive, next.spawnCount);
      }
    } else if (/翻倍|加倍|两倍|\bdouble\b/i.test(s)) {
      next.spawnCount = Math.min(10, orig.spawnCount * 2);
      next.maxAlive = Math.min(30, Math.max(orig.maxAlive, next.spawnCount * 2));
    }

    if (maxAliveMatch) {
      const val = Math.round(Number(maxAliveMatch[1]));
      if (Number.isFinite(val) && val >= 1) {
        next.maxAlive = Math.max(1, Math.min(30, val));
      }
    }
  }

  return {
    targetCardId: targetCard?.id,
    newSpawning: next,
  };
}

export function formatOutcomeSpawningSummary(
  cfg: OutcomeSpawningChangeConfig | undefined,
  lang: Language,
): string {
  if (!cfg?.newSpawning) return '';
  const sp = cfg.newSpawning;
  if (sp.frequency === 'once') {
    return lang === 'zh' ? `出现1次 · 上限${sp.maxAlive}` : `Once · Max ${sp.maxAlive}`;
  }
  return lang === 'zh'
    ? `每${sp.intervalSec}s · ${sp.spawnCount}只 · 上限${sp.maxAlive}`
    : `Every ${sp.intervalSec}s · ${sp.spawnCount} · Max ${sp.maxAlive}`;
}
