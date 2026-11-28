import type { AssetItem } from '../asset-library/assetLibraryModel';
import type { Language } from '../../../shared/i18n';
import { formatVariableValue, type ScopedStateVariable } from '../properties/stateModel';
import {
  getDescendantNodeIds,
  getNodeAssetIds,
  resolveChallengeBehaviors,
  resolveEdgeType,
  resolveGroupCode,
  resolveOutcomeCategory,
  type BoardEdge,
  type BoardNode,
  type FlowControlConfig,
} from './studioModel';
import { getBehaviorCardDisplayLabel } from './outcomeBehaviorHelpers';

export interface FlowHandoffItem {
  kind: 'property' | 'parameter';
  /** For property: StateVariable.id; for parameter: stable key */
  id: string;
  label: string;
  sublabel: string;
  initialHint: string;
  /** Highlighted priority flags within the connected Group(s) */
  usedInConditionOrEvent: boolean;
  modifiedInGroup: boolean;
  belongsToGroup: boolean;
  scopeTag: string;
}

export interface FlowHandoffBuckets {
  recommended: FlowHandoffItem[];
  inGroupOther: FlowHandoffItem[];
  boardOther: FlowHandoffItem[];
  all: FlowHandoffItem[];
}

export function makeChallengeParamKey(cardId: string, paramName: string): string {
  return `challenge-param:${cardId}:${paramName.trim().toLowerCase()}`;
}

export function makeActionParamKey(cardId: string, paramName: string): string {
  return `action-param:${cardId}:${paramName.trim().toLowerCase()}`;
}

export function makeSpawningParamKey(cardId: string): string {
  return `spawning:${cardId}`;
}

/**
 * Returns all Group nodes that have an outgoing flow arrow pointing to this Flow Control card.
 */
export function getConnectedSourceGroupsForFlowControl(
  flowNodeId: string,
  nodes: BoardNode[],
  edges: BoardEdge[],
): BoardNode[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const result: BoardNode[] = [];
  const seen = new Set<string>();
  for (const edge of edges) {
    if (edge.toId !== flowNodeId || !edge.fromId) continue;
    if (resolveEdgeType(edge, nodeMap) !== 'flow') continue;
    const src = nodeMap.get(edge.fromId);
    if (src && src.kind === 'group' && !seen.has(src.id)) {
      seen.add(src.id);
      result.push(src);
    }
  }
  return result;
}

/**
 * Analyzes one or more Group nodes to find all Variable IDs and Card IDs
 * that are referenced in conditions/events or modified inside those Groups.
 */
export function analyzeGroupDataUsage(
  groupIds: string[],
  nodes: BoardNode[],
  edges: BoardEdge[],
  scopedVariables: ScopedStateVariable[],
): {
  groupIdSet: Set<string>;
  descendantIdSet: Set<string>;
  groupAssetIdSet: Set<string>;
  conditionVarIds: Set<string>;
  modifiedVarIds: Set<string>;
  modifiedChallengeBehaviorCardIds: Set<string>;
  modifiedChallengeSpawningCardIds: Set<string>;
  modifiedActionCardIds: Set<string>;
} {
  const groupIdSet = new Set(groupIds);
  const descendantIdSet = new Set<string>();
  for (const gId of groupIds) {
    for (const dId of getDescendantNodeIds(gId, nodes)) {
      descendantIdSet.add(dId);
    }
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const groupAssetIdSet = new Set<string>();
  const conditionVarIds = new Set<string>();
  const modifiedVarIds = new Set<string>();
  const modifiedChallengeBehaviorCardIds = new Set<string>();
  const modifiedChallengeSpawningCardIds = new Set<string>();
  const modifiedActionCardIds = new Set<string>();

  const scanConditionGroup = (
    cg: BoardNode['availableWhenGroup'] | BoardEdge['conditionGroup'],
    freeText?: string,
  ) => {
    if (cg?.clauses) {
      for (const clause of cg.clauses) {
        if (clause.kind === 'property') {
          if (clause.propertyId) conditionVarIds.add(clause.propertyId);
          if (clause.comparePropertyId) conditionVarIds.add(clause.comparePropertyId);
          for (const fvId of clause.formulaVariableIds ?? []) {
            if (fvId) conditionVarIds.add(fvId);
          }
        } else if (clause.kind === 'event') {
          const eventAssetIds = [
            clause.subjectAssetId,
            clause.targetKind === 'asset' ? clause.targetId : undefined,
          ].filter((id): id is string => Boolean(id));
          for (const aid of eventAssetIds) {
            for (const sv of scopedVariables) {
              if (sv.scope === 'asset' && sv.assetId === aid) {
                conditionVarIds.add(sv.variable.id);
              }
            }
          }
        }
      }
    }
    const text = (freeText ?? '').trim().toLowerCase();
    if (text) {
      for (const sv of scopedVariables) {
        const nameLower = sv.variable.name.trim().toLowerCase();
        if (nameLower && text.includes(nameLower)) {
          conditionVarIds.add(sv.variable.id);
        }
      }
    }
  };

  for (const gId of groupIds) {
    const grp = nodeMap.get(gId);
    if (grp) {
      scanConditionGroup(grp.availableWhenGroup, grp.availableWhen);
    }
  }

  // Scan edges touching the Group or any of its descendants
  for (const edge of edges) {
    const touchesGroup =
      (edge.fromId !== null && (groupIdSet.has(edge.fromId) || descendantIdSet.has(edge.fromId))) ||
      groupIdSet.has(edge.toId) ||
      descendantIdSet.has(edge.toId);
    if (!touchesGroup) continue;
    scanConditionGroup(edge.conditionGroup, edge.condition);
  }

  // Scan all descendant cards inside the Group(s)
  for (const dId of descendantIdSet) {
    const card = nodeMap.get(dId);
    if (!card) continue;

    for (const aid of getNodeAssetIds(card)) {
      groupAssetIdSet.add(aid);
    }
    if (card.promptInput?.obstacleAssetId) groupAssetIdSet.add(card.promptInput.obstacleAssetId);
    if (card.promptInput?.actorAssetId) groupAssetIdSet.add(card.promptInput.actorAssetId);
    if (card.promptInput?.outcomeChangingTargetAssetId) {
      groupAssetIdSet.add(card.promptInput.outcomeChangingTargetAssetId);
    }
    if (card.fields.outcomeChangingAssetId) {
      groupAssetIdSet.add(card.fields.outcomeChangingAssetId);
    }

    if (card.kind === 'outcome') {
      const cat = resolveOutcomeCategory(card);
      if (cat === 'property') {
        for (const rule of card.fields.relatedProperties ?? []) {
          if (rule.variableId) modifiedVarIds.add(rule.variableId);
          for (const fVar of rule.formulaVariableIds ?? []) {
            if (scopedVariables.some((v) => v.variable.id === fVar)) {
              conditionVarIds.add(fVar);
            }
          }
        }
      }
      if (card.fields.outcomeBehaviorChange?.targetCardId) {
        const target = nodeMap.get(card.fields.outcomeBehaviorChange.targetCardId);
        if (target?.kind === 'challenge') {
          modifiedChallengeBehaviorCardIds.add(target.id);
        } else if (target?.kind === 'action') {
          modifiedActionCardIds.add(target.id);
        }
      }
      if (card.fields.outcomeSpawningChange?.targetCardId) {
        modifiedChallengeSpawningCardIds.add(card.fields.outcomeSpawningChange.targetCardId);
      }
    }
  }

  // Group-scoped timers automatically tick while the Group runs
  for (const sv of scopedVariables) {
    if (sv.variable.type === 'timer' && sv.scope === 'group' && sv.groupId && groupIdSet.has(sv.groupId)) {
      modifiedVarIds.add(sv.variable.id);
    }
  }

  return {
    groupIdSet,
    descendantIdSet,
    groupAssetIdSet,
    conditionVarIds,
    modifiedVarIds,
    modifiedChallengeBehaviorCardIds,
    modifiedChallengeSpawningCardIds,
    modifiedActionCardIds,
  };
}

/**
 * Builds the prioritized, searchable list of Properties & Card Parameters for
 * Flow Control -> End Group handoff selection.
 * Automatically surfaces properties/parameters used in events/conditions or modified
 * inside the connected Group(s) at the top!
 */
export function collectFlowHandoffCandidates(
  flowNodeId: string,
  nodes: BoardNode[],
  edges: BoardEdge[],
  scopedVariables: ScopedStateVariable[],
  assetItems: AssetItem[],
  lang: Language,
): FlowHandoffBuckets {
  const isZh = lang === 'zh';
  const sourceGroups = getConnectedSourceGroupsForFlowControl(flowNodeId, nodes, edges);
  const groupIds = sourceGroups.map((g) => g.id);
  const usage = analyzeGroupDataUsage(groupIds, nodes, edges, scopedVariables);

  const assetMap = new Map(assetItems.map((a) => [a.id, a]));
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  const items: FlowHandoffItem[] = [];

  // 1. All Scoped Properties (Global / Group / Asset)
  for (const sv of scopedVariables) {
    const belongsToGroup =
      (sv.scope === 'group' && Boolean(sv.groupId && usage.groupIdSet.has(sv.groupId))) ||
      (sv.scope === 'asset' && Boolean(sv.assetId && usage.groupAssetIdSet.has(sv.assetId)));
    const usedInConditionOrEvent = usage.conditionVarIds.has(sv.variable.id);
    const modifiedInGroup = usage.modifiedVarIds.has(sv.variable.id);

    let scopeTag = isZh ? '全局属性' : 'Global';
    if (sv.scope === 'group') {
      const grp = sv.groupId ? nodeMap.get(sv.groupId) : undefined;
      const gCode = grp ? resolveGroupCode(grp, nodes) : '';
      scopeTag = gCode ? `${gCode}` : isZh ? '机制组属性' : 'Group';
    } else if (sv.scope === 'asset') {
      const asset = sv.assetId ? assetMap.get(sv.assetId) : undefined;
      scopeTag = asset?.name || (isZh ? '素材属性' : 'Asset');
    }

    items.push({
      kind: 'property',
      id: sv.variable.id,
      label: sv.variable.name,
      sublabel: sv.fullKey,
      initialHint: formatVariableValue(sv.variable, sv.variable.initialValue, lang),
      usedInConditionOrEvent,
      modifiedInGroup,
      belongsToGroup,
      scopeTag,
    });
  }

  // 2. Card Parameters (Challenge Behavior Parameters, Challenge Spawning, Action Parameters)
  const seenParamKeys = new Set<string>();
  for (const card of nodes) {
    if (card.kind !== 'challenge' && card.kind !== 'action') continue;
    const isInGroup = usage.descendantIdSet.has(card.id);
    const cardLabel = getBehaviorCardDisplayLabel(card, lang);

    if (card.kind === 'challenge') {
      const isBehModified = usage.modifiedChallengeBehaviorCardIds.has(card.id);
      const isSpawnModified = usage.modifiedChallengeSpawningCardIds.has(card.id);
      const behaviors = resolveChallengeBehaviors(card, lang);
      for (const beh of behaviors) {
        for (const param of beh.parameters ?? []) {
          const name = param.name.trim();
          if (!name) continue;
          const key = makeChallengeParamKey(card.id, name);
          if (seenParamKeys.has(key)) continue;
          seenParamKeys.add(key);
          items.push({
            kind: 'parameter',
            id: key,
            label: `${name}`,
            sublabel: cardLabel,
            initialHint: `${param.value}${param.unit ? ` ${param.unit}` : ''}`,
            usedInConditionOrEvent: false,
            modifiedInGroup: isBehModified,
            belongsToGroup: isInGroup,
            scopeTag: isZh ? '行为参数' : 'Behavior Param',
          });
        }
      }
      if (card.fields.challengeSpawning || isSpawnModified) {
        const spawnKey = makeSpawningParamKey(card.id);
        if (!seenParamKeys.has(spawnKey)) {
          seenParamKeys.add(spawnKey);
          const sp = card.fields.challengeSpawning;
          const initHint = sp
            ? sp.frequency === 'once'
              ? isZh
                ? '仅1次'
                : 'Once'
              : isZh
                ? `每${sp.intervalSec}s · 最多${sp.maxAlive}`
                : `Every ${sp.intervalSec}s · Max ${sp.maxAlive}`
            : isZh
              ? '默认生成'
              : 'Default';
          items.push({
            kind: 'parameter',
            id: spawnKey,
            label: isZh ? '生成方式 (Spawning)' : 'Spawning',
            sublabel: cardLabel,
            initialHint: initHint,
            usedInConditionOrEvent: false,
            modifiedInGroup: isSpawnModified,
            belongsToGroup: isInGroup,
            scopeTag: isZh ? '生成参数' : 'Spawning',
          });
        }
      }
    } else if (card.kind === 'action') {
      const isActModified = usage.modifiedActionCardIds.has(card.id);
      for (const param of card.fields.relatedParameters ?? []) {
        const name = param.name.trim();
        if (!name) continue;
        const key = makeActionParamKey(card.id, name);
        if (seenParamKeys.has(key)) continue;
        seenParamKeys.add(key);
        items.push({
          kind: 'parameter',
          id: key,
          label: `${name}`,
          sublabel: cardLabel,
          initialHint: `${param.value}${param.unit ? ` ${param.unit}` : ''}`,
          usedInConditionOrEvent: false,
          modifiedInGroup: isActModified,
          belongsToGroup: isInGroup,
          scopeTag: isZh ? '动作参数' : 'Action Param',
        });
      }
    }
  }

  const recommended: FlowHandoffItem[] = [];
  const inGroupOther: FlowHandoffItem[] = [];
  const boardOther: FlowHandoffItem[] = [];

  for (const item of items) {
    if (item.usedInConditionOrEvent || item.modifiedInGroup) {
      recommended.push(item);
    } else if (item.belongsToGroup) {
      inGroupOther.push(item);
    } else {
      boardOther.push(item);
    }
  }

  // Sort recommended: both modified & event first, then properties before parameters
  recommended.sort((a, b) => {
    const scoreA = (a.modifiedInGroup ? 2 : 0) + (a.usedInConditionOrEvent ? 2 : 0) + (a.kind === 'property' ? 1 : 0);
    const scoreB = (b.modifiedInGroup ? 2 : 0) + (b.usedInConditionOrEvent ? 2 : 0) + (b.kind === 'property' ? 1 : 0);
    return scoreB - scoreA;
  });

  return {
    recommended,
    inGroupOther,
    boardOther,
    all: [...recommended, ...inGroupOther, ...boardOther],
  };
}

export function formatFlowControlSummary(
  cfg: FlowControlConfig,
  lang: Language,
): string {
  const isZh = lang === 'zh';
  if (cfg.mode === 'restart-group') {
    const scopeText =
      (cfg.restartResetScope ?? 'group-entry') === 'game-initial'
        ? isZh
          ? '全局→整局初值'
          : 'Shared→Game Init'
        : isZh
          ? '全局→入组快照'
          : 'Shared→Entry';
    return isZh ? `重启机制组 · ${scopeText}` : `Restart Group · ${scopeText}`;
  }
  if (cfg.mode === 'end-group') {
    const totalPassed =
      (cfg.passedVariableIds?.length ?? 0) + (cfg.passedParameterKeys?.length ?? 0);
    if (totalPassed > 0) {
      return isZh
        ? `结束机制组 · 传递 ${totalPassed} 项`
        : `End Group · Pass ${totalPassed}`;
    }
    return isZh ? '结束机制组 · 全部重置初值' : 'End Group · Reset all';
  }
  const msg = cfg.endGameMessage?.trim();
  return msg
    ? isZh
      ? `结束游戏 · ${msg}`
      : `End Game · ${msg}`
    : isZh
      ? '结束整局游戏'
      : 'End Game';
}
