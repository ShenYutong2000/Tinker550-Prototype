import { getNodeAssetIds, resolveChallengeBehaviors, resolveOutcomeAddingKind, resolveOutcomeCategory, type BoardNode, type CardFieldConfig } from '../design-board/studioModel';
import { getMatchingBehaviorCardsForAsset, inferOutcomeBehaviorChange, inferOutcomeNewBehavior } from '../design-board/outcomeBehaviorHelpers';
import { getPlayableNodes, resolveActionConfig } from './boardPlayEngine';
import type { AssetItem } from '../asset-library/assetLibraryModel';
import type { VisualEffectItem } from '../asset-library/effects/visualEffectsModel';
import type { StageEntity, StageRun, StageGraph } from './sceneRuntime';
import type { Scene } from './stageProject';

export type StageAssetChange = { stateId?: string; effects?: VisualEffectItem[]; groupId?: string; startedAt?: number };

export function mergeStageEffects(base?: VisualEffectItem[], override?: VisualEffectItem[]) {
  if (!override?.length) return base;
  const types = new Set(override.map(effect => effect.type));
  return [...(base ?? []).filter(effect => !types.has(effect.type)), ...override];
}

export function stageAssetState(asset: AssetItem, change?: StageAssetChange) {
  const slot = asset.states.find(state => state.id === change?.stateId)
    ?? asset.states.find(state => state.id === asset.activeStateId) ?? asset.states[0];
  return slot && change?.effects?.length ? { ...slot, visualEffects: mergeStageEffects(slot.visualEffects, change.effects) } : slot;
}

export function stageOutcomeAppearance(outcome?: BoardNode) {
  if (!outcome || resolveOutcomeCategory(outcome) !== 'changing' || (outcome.promptInput?.outcomeChangingKind ?? 'appearance') !== 'appearance') return;
  const assetId = outcome.fields.outcomeChangingAssetId || outcome.promptInput?.outcomeChangingTargetAssetId || getNodeAssetIds(outcome)[0];
  if (!assetId) return;
  const change: StageAssetChange = outcome.fields.outcomeAppearanceMode === 'effects'
    ? { effects: outcome.fields.outcomeVisualEffects } : { stateId: outcome.fields.outcomeTargetStateId };
  if (change.stateId || change.effects?.length) return { assetId, change };
}

export function stagePreviewOutcome(nodes: BoardNode[], selectedNodeId: string | null) {
  const playable = getPlayableNodes(nodes);
  const selected = playable.find(node => node.id === selectedNodeId);
  if (selected) return selected.kind === 'outcome' ? selected : undefined;
  return playable.filter(node => node.kind === 'outcome').at(-1);
}

export function isHideOnly(effects?: VisualEffectItem[]) {
  return Boolean(effects?.length && effects.every(effect => effect.type === 'visibility' && effect.enabled && !effect.visible));
}

export function stageOutcomeAssets(outcome: BoardNode | undefined, assets: AssetItem[]) {
  if (!outcome || resolveOutcomeCategory(outcome) !== 'adding' || resolveOutcomeAddingKind(outcome) !== 'appearance') return [];
  return getNodeAssetIds(outcome).flatMap(id => {
    const asset = assets.find(item => item.id === id);
    return asset ? [asset] : [];
  });
}

export function stageOutcomePlacement(asset: AssetItem, outcome: BoardNode, scene: Scene, originX: number, index: number): StageEntity {
  const id = asset.id;
  const kind = asset.categoryId === 'interface' ? 'hud' : asset.categoryId === 'backgrounds' ? 'background' : 'decoration';
  const width = kind === 'background' ? scene.width : kind === 'hud' ? 143 : asset.categoryId === 'effects' ? 46 : 38;
  return {
    id: `outcome:${kind}:${id}`, name: asset.name, assetId: id, kind, rotation: 0, runtimeSource: 'outcome',
    runtimeGroup: outcome.parentId ?? undefined, runtimeRuleId: outcome.id,
    x: kind === 'background' ? scene.width / 2 : kind === 'hud' ? 85 + 78 * index : Math.min(scene.width - width / 2, originX + 62 + 40 * index),
    y: kind === 'background' ? scene.height / 2 : kind === 'hud' ? 39 : scene.height - 56,
    width, height: kind === 'background' ? scene.height : kind === 'hud' ? 37 : width,
    layer: kind === 'background' ? -10 : 1,
    runtimeText: outcome.fields.outcomePanelMessages?.[id],
  };
}

export function runtimeCard(run: StageRun, node: BoardNode): BoardNode {
  const changed = run.cardChanges[node.id];
  return changed ? { ...node, fields: { ...node.fields, ...changed } } : node;
}

export function applyAssetOutcome(run: StageRun, outcome: BoardNode, graph: StageGraph, impact?: StageEntity, retiresOnImpact = false) {
  const category = resolveOutcomeCategory(outcome);
  const addBehavior = category === 'adding-behavior' || (category === 'adding' && resolveOutcomeAddingKind(outcome) === 'behavior');
  const assetIds = getNodeAssetIds(outcome);
  const fields = outcome.fields;
  const sourceGroup = outcome.parentId ?? undefined;
  if (category === 'adding' && !addBehavior) {
    const scene = graph.scenes.find(item => item.id === run.sceneId);
    if (!scene) return;
    for (const asset of stageOutcomeAssets(outcome, graph.assets ?? [])) {
      const kind = asset.categoryId === 'interface' ? 'hud' : asset.categoryId === 'backgrounds' ? 'background' : 'decoration';
      const index = run.entities.filter(item => item.runtimeSource === 'outcome' && item.kind === kind).length;
      const placement = stageOutcomePlacement(asset, outcome, scene, run.player.x, index);
      run.entities = run.entities.filter(item => item.id !== placement.id && !(kind === 'background' && item.runtimeSource === 'outcome' && item.kind === 'background'));
      run.entities.push(placement);
      run.activationTimes[placement.id] = run.time;
      if ((asset.states.find(slot => slot.id === asset.activeStateId) ?? asset.states[0])?.audioUrl) {
        run.sound = { id: `${placement.id}:${run.time}`, assetId: asset.id };
      }
    }
    return;
  }
  if (category !== 'changing' && !addBehavior) return;

  const targetId = fields.outcomeChangingAssetId || outcome.promptInput?.outcomeChangingTargetAssetId || assetIds[0];
  const asset = graph.assets?.find(candidate => candidate.id === targetId);
  const kind = addBehavior ? 'behavior' : outcome.promptInput?.outcomeChangingKind ?? 'appearance';
  if (kind === 'appearance') {
    const selected = stageOutcomeAppearance(outcome);
    if (!selected) return;
    const { assetId, change } = selected;
    const instance = impact?.assetId && graph.assets?.find(candidate => candidate.id === impact.assetId);
    const matchesImpact = impact && (impact.assetId === assetId || Boolean(instance && instance.stagePreset?.ruleAssetIds.includes(assetId)));
    const changes = matchesImpact ? run.entityAppearance : run.assetChanges;
    const id = matchesImpact ? impact.id : assetId;
    changes[id] = { ...changes[id], ...change, groupId: sourceGroup, ...(change.effects && { startedAt: run.time }) };
    if (matchesImpact && retiresOnImpact && change.effects && !isHideOnly(change.effects)) {
      run.impactVisuals.push({ item: { ...impact }, change: changes[id], at: run.time });
    }
    return;
  }

  const { matching, others } = getMatchingBehaviorCardsForAsset(asset, graph.nodes);
  const changeCard = (id: string, patch: Partial<CardFieldConfig>) => {
    run.cardChanges[id] = { ...run.cardChanges[id], ...patch };
    if (sourceGroup) (run.cardChangeGroups[sourceGroup] ??= new Set()).add(id);
  };
  if (kind === 'spawning') {
    const config = fields.outcomeSpawningChange;
    const target = config && (graph.nodes.find(node => node.id === config.targetCardId && node.kind === 'challenge') ?? matching[0] ?? others[0]);
    if (config && target) {
      changeCard(target.id, { challengeSpawning: config.newSpawning });
      for (const item of run.entities) if (item.nodeId === target.id) delete run.spawnTimes[item.id];
    }
    return;
  }

  const config = fields.outcomeBehaviorChange ?? (addBehavior ? inferOutcomeNewBehavior({
    asset, nodes: graph.nodes, behaviorText: outcome.promptInput?.outcomeNewBehaviorText ?? outcome.note, lang: 'en',
  }) : inferOutcomeBehaviorChange({
    asset, nodes: graph.nodes, targetCardId: outcome.promptInput?.outcomeBehaviorCardId,
    changeText: outcome.promptInput?.outcomeBehaviorChangeText ?? outcome.note, lang: 'en',
  }));
  if (!config) return;
  const target = graph.nodes.find(node => node.id === config.targetCardId) ?? matching[0] ?? others[0];
  if (!target) {
    const scene = graph.scenes.find(item => item.id === run.sceneId);
    if (!scene || !asset || !config.addedBehavior || !(addBehavior || config.mode === 'add')) return;
    const id = `outcome:behavior:${asset.id}`;
    const from = run.entities.find(item => item.assetId === asset.id && item.kind === 'decoration' && !item.isHidden);
    const x = from?.x ?? Math.min(scene.width - 18, run.player.x + 100);
    const y = from?.y ?? scene.height - 48;
    const behavior: BoardNode = { ...outcome, id, kind: 'challenge', assetIds: [asset.id], fields: { relatedBehaviors: [config.addedBehavior] } };
    run.entities = run.entities.filter(item => item.id !== id && !(item.assetId === asset.id && item.runtimeSource === 'outcome' && item.kind === 'decoration'));
    run.entities.push({ id, name: asset.name, assetId: asset.id, kind: 'challenge', x, y, width: from?.width ?? 36, height: from?.height ?? 36,
      rotation: from?.rotation ?? 0, layer: from?.layer ?? 0, runtimeSource: 'outcome', runtimeGroup: sourceGroup, runtimeRuleId: outcome.id, spawnAnchor: { x, y }, runtimeCard: behavior });
    run.activationTimes[id] = run.time;
    return;
  }
  const current = runtimeCard(run, target);
  if (target.kind === 'action') {
    const action = resolveActionConfig(current);
    const dimensions = config.characterDimensions ?? [];
    const full = dimensions.includes('action');
    const behavior = {
      action: full ? config.overrideCharacterActionText || action.actionLabel : action.actionLabel,
      direction: full ? config.overrideCharacterDirection ?? action.direction : dimensions.includes('direction') ? config.newCharacterDirection ?? action.direction : action.direction,
      parameters: full ? config.overrideCharacterParameters ?? action.parameters : dimensions.includes('parameters') ? config.newCharacterParameters ?? action.parameters : action.parameters,
      enabled: full ? config.overrideCharacterStatus ?? true : dimensions.includes('status') ? config.newCharacterStatus ?? action.enabled : action.enabled,
    };
    const control = full ? config.overrideCharacterControl : dimensions.includes('control') ? config.newCharacterControl : undefined;
    changeCard(target.id, { actionBehavior: behavior, ...(control && { actionControl: control }) });
  } else if (target.kind === 'challenge') {
    const behaviors = resolveChallengeBehaviors(current, 'en');
    if ((addBehavior || config.mode === 'add') && config.addedBehavior) {
      const added = { ...config.addedBehavior, id: config.addedBehavior.id ?? outcome.id };
      changeCard(target.id, { relatedBehaviors: [...behaviors.filter(behavior => behavior.id !== added.id), added] });
    } else {
      const index = Math.max(0, behaviors.findIndex(behavior => behavior.id === config.targetBehaviorId));
      const dimensions = config.objectDimensions ?? [];
      changeCard(target.id, { relatedBehaviors: behaviors.map((behavior, slot) => {
        if (slot !== index) return behavior;
        if (dimensions.includes('action') && config.overrideObjectBehavior) return { ...config.overrideObjectBehavior, id: behavior.id };
        return {
          ...behavior,
          ...(dimensions.includes('direction') && { direction: config.newDirection ?? behavior.direction }),
          ...(dimensions.includes('parameters') && { parameters: config.newObjectParameters ?? behavior.parameters }),
          ...(dimensions.includes('status') && { enabled: config.newStatus ?? behavior.enabled }),
        };
      }) });
    }
  }
}
