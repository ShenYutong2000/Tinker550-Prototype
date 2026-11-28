import type { RunningVisual } from '../asset-library/effects/visualEffectsModel';
import type { AssetItem } from '../asset-library/assetLibraryModel';
import { areActionsInSameComboFrame, getAncestorGroupIds, getComboFramesForAction, isDescendantOf, resolveChallengeBehaviors, resolveEdgeType, resolveFlowControlConfig, type BoardComboFrame, type BoardEdge, type BoardNode, type CardFieldConfig } from '../design-board/studioModel';
import { getSimulatedEventKey } from '../design-board/arrowConditionModel';
import { analyzeGroupDataUsage, makeActionParamKey, makeChallengeParamKey, makeSpawningParamKey } from '../design-board/flowControlHelpers';
import { applyOutcomePropertyRule, clampNumberValue, evaluateNumberFormula, type ScopedStateVariable, type StateVariableValue } from '../properties/stateModel';
import { computeLoopEdgeIds, evaluateEdgeCondition, evaluateGroupAvailability, findStartNodeId, getGroupLocalRoots, getPlayableNodes, INITIAL_PLAY_STATS, resolveActionConfig, resolveNodeParametersWithFormulas, resolveOutcomeConfig, resolvePlaybackSettings, type RuntimeEventRecord } from './boardPlayEngine';
import { cardPreviewBehavior, cardPreviewTimeLimit, challengeMotion, challengeSpeed } from './cardPreviewMotion';
import { cameraX, exposedParameters, getStageParameters, overlaps, resolveStageParameter, type Placement, type Point, type Scene, type StageParameterSource } from './stageProject';
import { applyAssetOutcome, isHideOnly, runtimeCard, type StageAssetChange } from './stageOutcomeRuntime';

export interface StageVerdict {
  edgeId: string;
  nodeId?: string;
  objectId?: string;
  passed: boolean;
  at: number;
  clauses: { id: string; passed: boolean; actual?: string | number | boolean }[];
  scoreBefore: number;
  scoreAfter: number;
  parameters?: { id: string; name: string; value: number; source: StageParameterSource; assetName?: string }[];
  propertyChanges?: { id: string; name: string; before: StateVariableValue; after: StateVariableValue }[];
}

export type StageEntity = Placement & { collected?: boolean; open?: boolean; hiddenSince?: number; motionOffset?: { x: number; y: number }; spin?: -1 | 0 | 1;
  runtimeSource?: 'spawn' | 'outcome'; runtimeGroup?: string; runtimeRuleId?: string; runtimeText?: string; spawnAnchor?: Point; spawnOwner?: string; runtimeCard?: BoardNode };
type Entity = StageEntity;
export interface StageRun {
  sceneId: string;
  player: { x: number; y: number; vy: number; grounded: boolean; width: number; height: number };
  entities: Entity[];
  saved: Record<string, Entity[]>;
  contacts: string[];
  flags: string[];
  variables: ScopedStateVariable[];
  score: number;
  hp: number;
  time: number;
  entryTime: number;
  verdicts: Record<string, StageVerdict>;
  activationTimes: Record<string, number>;
  guardedChallenges: Set<string>;
  edgeId?: string;
  edgeTime?: number;
  firedEdges: Record<string, number>;
  actionChoices: Record<string, string>;
  activeActions: Record<string, { ownerId?: string; at: number; resolved?: boolean }>;
  visualOutcomes: Record<string, RunningVisual>;
  pendingOutcomes: { nodeId: string; sceneId: string; objectId?: string; until: number }[];
  message?: { key: 'formula' | 'outcome'; at: number };
  checkpointId?: string;
  checkpointVisits?: number;
  overlayId?: string;
  overlayQueue: string[];
  overlayTime: number;
  groupId?: string;
  unlockedGroups: string[];
  waitingGroups: string[];
  completedGroups: Set<string>;
  actionId?: string;
  actionOwnerId?: string;
  actionTime: number;
  guardUntil?: number;
  hurtUntil?: number;
  flareAt?: number;
  dodge?: { until: number; velocity: number };
  moveVelocity?: number;
  crouchUntil?: number;
  waves: { x: number; y: number; vx: number; vy: number; actionId: string; ownerId?: string }[];
  lockedCameraX?: number;
  focusedObjectId?: string;
  sound?: { id: string; assetId: string };
  finished?: 'victory' | 'defeat' | 'neutral';
  endText?: string;
  signals: { type: "action" | "outcome"; id: string }[];
  cardChanges: Record<string, Partial<CardFieldConfig>>;
  cardChangeGroups: Record<string, Set<string>>;
  assetChanges: Record<string, StageAssetChange>;
  entityAppearance: Record<string, StageAssetChange>;
  impactVisuals: { item: StageEntity; change: StageAssetChange; at: number }[];
  propertyChanges: Record<string, { before: StateVariableValue; after: StateVariableValue }>;
  chapterOwners: Record<string, string[]>;
  timers: Record<string, { raw: number; shown: number }>;
  spawnTimes: Record<string, number>;
  spawnSerial: number;
  groupEntries: Record<string, Record<string, StateVariableValue>>;
  groupMutations: Record<string, Set<string>>;
  restartGroup?: { groupId: string; scope: 'group-entry' | 'game-initial' };
  hoverId?: string;
  pointer?: Point;
  projectiles: { x: number; y: number; vx: number; vy: number; ownerId: string }[];
  fireTimes: Record<string, number>;
}

export type StageInput = {
  left: boolean;
  right: boolean;
  keys: Set<string>;
  held?: Set<string>;
  released?: Set<string>;
  actionId?: string;
};
export type StageGraph = { nodes: BoardNode[]; edges: BoardEdge[]; scenes: Scene[]; comboFrames?: BoardComboFrame[]; assets?: AssetItem[]; disconnectedGuideActionId?: string };
type Graph = StageGraph;

export function setStageEntityHidden(run: StageRun, item: StageEntity, hidden: boolean | undefined) {
  item.isHidden = hidden;
  if (hidden) {
    item.hiddenSince ??= run.time;
    run.contacts = run.contacts.filter(id => id !== item.id);
    run.flags = run.flags.filter(flag => flag !== 'appeared:' + item.id);
  } else if (item.hiddenSince !== undefined) {
    const activated = run.activationTimes[item.id] ?? run.entryTime;
    run.activationTimes[item.id] = activated + Math.max(0, run.time - Math.max(activated, item.hiddenSince));
    item.hiddenSince = undefined;
  }
}

export function stageEditPose(placement: Placement, active?: StageEntity, trialOffset?: Pick<Partial<Placement>, 'x' | 'y'>, trialEditing = false): StageEntity {
  if (!active) return placement;
  if (trialEditing) return active;
  return {
    ...placement,
    x: active.x - (trialOffset?.x ?? 0), y: active.y - (trialOffset?.y ?? 0),
    spin: active.spin, collected: active.collected, open: active.open,
  };
}

export function removeStageTrialOffset(entity: StageEntity, trial: Partial<Point>) {
  for (const axis of ['x', 'y'] as const) {
    const delta = trial[axis] ?? 0;
    entity[axis] -= delta;
    if (entity.motionOffset) entity.motionOffset[axis] -= delta;
  }
}

export function revertStageObjectTrial(run: StageRun, entity: StageEntity, placement: Placement, trial: Partial<Placement>) {
  removeStageTrialOffset(entity, trial);
  for (const key of Object.keys(trial) as (keyof Placement)[]) {
    if (key === 'x' || key === 'y' || key === 'isHidden') continue;
    Object.assign(entity, { [key]: structuredClone(placement[key]) });
  }
  if (Object.hasOwn(trial, 'isHidden') && entity.isHidden !== placement.isHidden) {
    setStageEntityHidden(run, entity, placement.isHidden);
  }
}

export function startScene(scene: Scene, variables: ScopedStateVariable[], previous?: StageRun): StageRun {
  const spawn = scene.placements.find(item => item.id === scene.entrySpawnId) ?? scene.placements.find(item => item.kind === 'spawn');
  const saved = previous ? { ...previous.saved, [previous.sceneId]: previous.entities } : {};
  const run: StageRun = {
    sceneId: scene.id, player: { x: spawn?.x ?? 55, y: spawn?.y ?? scene.height - 48, vy: 0, grounded: false, width: 23, height: 28 },
    entities: structuredClone(saved[scene.id] ?? scene.placements), saved, contacts: [], flags: previous?.flags ?? [],
    variables: structuredClone(previous?.variables ?? variables),
    score: previous?.score ?? INITIAL_PLAY_STATS.score, hp: previous?.hp ?? INITIAL_PLAY_STATS.hp,
    time: previous?.time ?? 0, entryTime: previous?.time ?? 0, verdicts: previous?.verdicts ?? {}, activationTimes: previous?.activationTimes ?? {},
    guardedChallenges: previous?.guardedChallenges ?? new Set(),
    edgeId: previous?.edgeId, edgeTime: previous?.edgeTime, firedEdges: previous?.firedEdges ?? {}, groupId: scene.entryGroupId,
    actionChoices: {}, activeActions: {}, visualOutcomes: previous?.visualOutcomes ?? {}, waves: [],
    unlockedGroups: previous?.unlockedGroups ?? [], waitingGroups: previous?.waitingGroups ?? [], completedGroups: previous?.completedGroups ?? new Set(),
    pendingOutcomes: previous?.pendingOutcomes ?? [], overlayQueue: [], overlayTime: 0, actionTime: -1,
    overlayId: undefined, actionId: undefined, actionOwnerId: undefined, checkpointId: undefined, checkpointVisits: undefined,
    lockedCameraX: undefined, focusedObjectId: undefined, guardUntil: undefined, dodge: undefined, moveVelocity: undefined, crouchUntil: undefined,
    message: undefined, sound: undefined, finished: undefined, endText: undefined, signals: previous?.signals ?? [],
    cardChanges: previous?.cardChanges ?? {}, cardChangeGroups: previous?.cardChangeGroups ?? {}, assetChanges: previous?.assetChanges ?? {},
    entityAppearance: previous?.entityAppearance ?? {}, impactVisuals: [], propertyChanges: previous?.propertyChanges ?? {},
    timers: previous?.timers ?? {}, spawnTimes: previous?.spawnTimes ?? {}, spawnSerial: previous?.spawnSerial ?? 0,
    groupEntries: previous?.groupEntries ?? {}, groupMutations: previous?.groupMutations ?? {}, projectiles: [], fireTimes: previous?.fireTimes ?? {}, chapterOwners: previous?.chapterOwners ?? {},
  };
  for (const item of run.entities) {
    if (item.isHidden) setStageEntityHidden(run, item, true);
  }
  return run;
}

export function restoreSceneCheckpoint(snapshot: StageRun, scenes: Scene[], nodes: BoardNode[]): StageRun | undefined {
  const scene = scenes.find(item => item.id === snapshot.sceneId);
  if (!scene || snapshot.entities.some(item => item.nodeId && !nodes.some(node => node.id === item.nodeId))) return;
  const restored = structuredClone(snapshot);
  restored.entities = [...scene.placements.map(placement => {
    const prior = snapshot.entities.find(item => item.id === placement.id);
    const next = structuredClone(placement);
    if (!prior) {
      if (next.isHidden) setStageEntityHidden(restored, next, true);
      return next;
    }
    const { x, y, collected, open, motionOffset, spin, hiddenSince } = prior;
    const entity = { ...next, x, y, collected, open, motionOffset: motionOffset && { ...motionOffset }, spin, hiddenSince };
    setStageEntityHidden(restored, entity, next.isHidden);
    return entity;
  }), ...restored.entities.filter(item => item.runtimeSource)];
  restored.verdicts = {};
  restored.edgeId = undefined;
  restored.firedEdges = {};
  restored.sound = undefined;
  return restored;
}

export function syncRunScenes(run: StageRun, previous: Scene[], next: Scene[], trial?: ReadonlyMap<string, Partial<Placement>>) {
  const reconcile = (id: string, entities: Entity[]) => {
    const before = new Map(previous.find(scene => scene.id === id)?.placements.map(item => [item.id, item]));
    const active = new Map(entities.map(item => [item.id, item]));
    const authored = next.find(scene => scene.id === id)?.placements ?? [];
    return [...authored.map(placement => {
      const entity = active.get(placement.id);
      const old = before.get(placement.id);
      if (!entity || !old) {
        if (id === run.sceneId) run.activationTimes[placement.id] = run.time;
        const added = structuredClone(placement);
        if (added.isHidden) setStageEntityHidden(run, added, true);
        return added;
      }
      const change: Entity = { ...entity };
      const trialPatch = id === run.sceneId ? trial?.get(placement.id) : undefined;
      for (const key of Object.keys({ ...old, ...placement }) as (keyof Placement)[]) {
        if (key === 'x' || key === 'y' || trialPatch && Object.hasOwn(trialPatch, key) || Object.is(old[key], placement[key])) continue;
        Object.assign(change, { [key]: structuredClone(placement[key]) });
      }
      change.x += placement.x - old.x;
      change.y += placement.y - old.y;
      if (entity.isHidden !== change.isHidden) setStageEntityHidden(run, change, change.isHidden);
      return change;
    }), ...entities.filter(item => item.runtimeSource && (!item.spawnOwner || authored.some(placement => placement.id === item.spawnOwner)))];
  };
  run.entities = reconcile(run.sceneId, run.entities);
  const present = new Set(run.entities.filter(item => !item.isHidden).map(item => item.id));
  run.contacts = run.contacts.filter(id => present.has(id));
  for (const [id, entities] of Object.entries(run.saved)) run.saved[id] = reconcile(id, entities);
}

function setOverlay(run: StageRun, node: BoardNode) {
  if (run.overlayId) {
    if (run.overlayId !== node.id && !run.overlayQueue.includes(node.id)) run.overlayQueue.push(node.id);
    return;
  }
  run.overlayId = node.id;
  run.overlayTime = run.time;
}

function symbols(graph: Pick<Graph, 'nodes' | 'assets'>, object?: Placement) {
  const source = graph.nodes.find(node => node.id === object?.nodeId);
  const asset = graph.assets?.find(item => item.id === object?.assetId);
  const nodes = source ? [source, ...graph.nodes.filter(node => node !== source)] : graph.nodes;
  const parameters = nodes.flatMap(node => getStageParameters(node.fields).map(parameter => ({
    key: parameter.name,
    value: object && node.id === source?.id && parameter.exposeOnStage ? resolveStageParameter(parameter, object, asset).value : parameter.value,
    source: 'parameter' as const,
  })));
  if (object) parameters.unshift(
    { key: 'StageWidth', value: object.width, source: 'parameter' },
    { key: 'StageHeight', value: object.height, source: 'parameter' },
  );
  return parameters;
}

export function calculateStageReward(node: BoardNode, nodes: BoardNode[], variables: ScopedStateVariable[], object?: Placement, assets?: AssetItem[]) {
  const formula = node.fields.stageScoreFormula?.trim();
  const result = formula ? evaluateNumberFormula(formula, variables, symbols({ nodes, assets }, object)) : undefined;
  return { formula, value: result?.ok ? result.value : resolveOutcomeConfig(node).scoreDelta, valid: !result || result.ok };
}

function stageEventContext(events: RuntimeEventRecord[], assets?: AssetItem[]) {
  const ruleIds = (id?: string) => id ? assets?.find(asset => asset.id === id)?.stagePreset?.ruleAssetIds : undefined;
  return {
    eventRecords: events.map(event => ({
      ...event, subjectRuleAssetIds: ruleIds(event.subjectAssetId), targetRuleAssetIds: ruleIds(event.targetAssetId),
    })),
    runtimeEvents: new Set(events.map(event => event.eventId)),
  };
}

function evaluate(run: StageRun, edge: BoardEdge, graph: Graph, object: Entity | undefined, events: RuntimeEventRecord[], record = true) {
  const scene = graph.scenes.find(item => item.id === run.sceneId);
  const hero = scene?.placements.find(item => item.id === scene.entrySpawnId);
  const asset = object && graph.assets?.find(item => item.id === object.assetId);
  const customFlags = Object.fromEntries(run.flags.map(flag => [flag, true]));
  const context = {
    ...stageEventContext(events, graph.assets),
    simulatedEvents: customFlags, numericParameters: symbols(graph, object), heroAssetId: hero?.assetId, hazardAssetId: object?.assetId,
  };
  const stats = { score: run.score, hp: run.hp };
  const passed = evaluateEdgeCondition(edge.condition, stats, customFlags, run.variables, edge.conditionGroup, context).passed;
  const verdict: StageVerdict = {
    edgeId: edge.id, nodeId: edge.fromId ?? undefined, objectId: object?.id, passed, at: run.time,
    clauses: edge.conditionGroup?.clauses.map(clause => ({
      id: clause.id,
      actual: clause.kind === 'property' ? run.variables.find(entry => entry.variable.id === clause.propertyId)?.playValue : undefined,
      passed: evaluateEdgeCondition('', stats, customFlags, run.variables, { combinator: 'AND', clauses: [clause] }, context).passed,
    })) ?? [],
    scoreBefore: run.score, scoreAfter: run.score,
    parameters: object && exposedParameters(graph.nodes, object).map(parameter => {
      const { value, source, assetName } = resolveStageParameter(parameter, object, asset);
      return { id: parameter.id, name: parameter.name, value, source, assetName };
    }),
  };
  if (record) run.verdicts[(object?.id ?? '') + ':' + edge.id] = verdict;
  return verdict;
}

function canEnterGroup(run: StageRun, graph: Graph, group: BoardNode, events: RuntimeEventRecord[] = []) {
  const flags = Object.fromEntries(run.flags.map(flag => [flag, true]));
  return evaluateGroupAvailability(group, graph.nodes, { score: run.score, hp: run.hp }, flags, run.variables, {
    ...stageEventContext(events, graph.assets),
    simulatedEvents: flags, numericParameters: symbols(graph),
  }).passed;
}

function markEdge(run: StageRun, id: string) {
  run.edgeId = id;
  run.edgeTime = run.time;
  run.firedEdges[id] = run.time;
}

type FollowOptions = {
  allPassing?: boolean;
  acceptEdge?: (edge: BoardEdge) => boolean;
  onMatch?: (edge: BoardEdge) => void;
  evaluated?: Map<string, StageVerdict>;
};

const hasCondition = (edge: BoardEdge) => Boolean(edge.condition?.trim() || edge.conditionGroup?.clauses.length);
const reactiveKey = (id: string, item: Entity) => 'reactive:' + item.id + ':' + id;

function isInUnlockedChapter(run: StageRun, nodeId: string, nodeMap: Map<string, BoardNode>) {
  return getAncestorGroupIds(nodeId, nodeMap).every(id => run.unlockedGroups.includes(id));
}

function follow(run: StageRun, nodeId: string | null, graph: Graph, object: Entity | undefined, events: RuntimeEventRecord[], visited = new Set<string>(), options: FollowOptions = {}): boolean {
  if (object?.isHidden) return false;
  if (nodeId && visited.has(nodeId)) return false;
  if (nodeId) visited.add(nodeId);
  const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
  if (nodeId && !isInUnlockedChapter(run, nodeId, nodeMap)) return false;
  const sceneId = run.sceneId;
  const passing = graph.edges.flatMap(edge => {
    if (edge.fromId !== nodeId || options.acceptEdge?.(edge) === false || visited.has(edge.toId) || resolveEdgeType(edge, nodeMap) !== 'flow') return [];
    if (object && run.flags.includes(reactiveKey(edge.id, object))) return [];
    const node = nodeMap.get(edge.toId);
    if (!node || node.kind === 'draft' || node.stageTemplate) return [];
    if (nodeId === null) {
      if (run.flags.includes('entry:' + edge.id) || node.kind === 'group' && run.unlockedGroups.includes(node.id)) return [];
      if (!hasCondition(edge) && edge.edgeType !== 'flow') return [];
      if (!isInUnlockedChapter(run, node.id, nodeMap)) return [];
    }
    if (node.kind === 'challenge') {
      const targets = run.entities.filter(item => item.nodeId === node.id && (!item.activationId || item.activationId === object?.id));
      if (targets.length > 0 && targets.every(item => item.isHidden)) return [];
    }
    const verdict = options.evaluated?.get(edge.id) ?? evaluate(run, edge, graph, object, events);
    return verdict.passed ? [{ edge, node, verdict }] : [];
  });
  if (!passing.length) return false;
  const outcomes = nodeId !== null && nodeMap.get(nodeId)?.kind !== 'group'
    ? passing.filter(({ node }) => node.kind === 'outcome' && (node.promptInput?.outcomeMode || node.promptInput?.outcomeCategory)) : [];
  const controls = passing.filter(({ node }) => node.kind === 'flow-control');
  const selected = controls.length ? [controls.find(({ node }) => resolveFlowControlConfig(node).mode === 'end-game')
    ?? controls.find(({ node }) => resolveFlowControlConfig(node).mode === 'end-group') ?? controls[0]]
    : options.allPassing || nodeId === null ? passing : outcomes.length > 1 ? outcomes
    : passing.filter(item => item === passing[0] || !!item.edge.sharedConditionId && item.edge.sharedConditionId === passing[0].edge.sharedConditionId);
  const executed = new Set<string>();
  for (const { edge, node, verdict } of selected) {
    if (nodeId === null) run.flags.push('entry:' + edge.id);
    if (node.kind === 'group' && !canEnterGroup(run, graph, node, events)) {
      if (!run.waitingGroups.includes(node.id)) run.waitingGroups.push(node.id);
      options.onMatch?.(edge);
      continue;
    }
    options.onMatch?.(edge);
    markEdge(run, edge.id);
    if (executed.has(node.id)) continue;
    executed.add(node.id);
    if (node.kind === 'flow-control') {
      executeFlowControl(run, node, nodeId, graph, events);
      return true;
    }
    if (node.kind === 'outcome') {
      run.signals.push({ type: 'outcome', id: node.id });
      const mode = node.promptInput?.outcomeMode;
      if (mode === 'visual') {
        const visual = node.fields.visualOutcome;
        if (!visual?.assetId) {
          run.message = { key: 'outcome', at: run.time };
          continue;
        }
        if (!run.pendingOutcomes.some(item => item.nodeId === node.id && item.objectId === object?.id)) {
          const duration = Math.max(0.016, visual.duration);
          const effect = { effect: visual.effect, start: run.time, duration, restore: visual.restore };
          run.visualOutcomes[visual.assetId] = effect;
          for (const asset of graph.assets ?? []) {
            if (asset.stagePreset?.ruleAssetIds.includes(visual.assetId)) run.visualOutcomes[asset.id] = effect;
          }
          run.pendingOutcomes.push({ nodeId: node.id, sceneId: run.sceneId, objectId: object?.id, until: run.time + duration });
        }
        continue;
      }
      const outcome = resolveOutcomeConfig(node);
      const allRules = node.fields.relatedProperties ?? [];
      const rules = mode === 'property' ? allRules.slice(0, 1) : allRules;
      const structured = Boolean(node.promptInput?.outcomeCategory && !mode);
      const impact = object && events.some(event => ['hits', 'touches', 'is_collected', 'blocks'].includes(event.eventId)) ? object : undefined;
      if (structured) applyAssetOutcome(run, node, graph, impact,
        Boolean(impact && (isWaveEntity(run, impact) && events.some(event => event.eventId !== 'blocks') || events.some(event => event.eventId === 'is_collected'))));
      const rule = rules[0];
      if (mode === 'property' && !rule && !node.fields.stageScoreFormula && !node.fields.stageTargetEffect) {
        run.message = { key: 'outcome', at: run.time };
        continue;
      }
      if (mode === 'property' && rule && (!run.variables.some(entry => entry.variable.id === rule.variableId && !entry.variable.stageParameterId)
        || rule.op === 'formula' && !rule.formula?.trim())) {
        run.message = { key: 'formula', at: run.time };
        continue;
      }
      const params = symbols(graph, object);
      const reward = calculateStageReward(node, graph.nodes, run.variables, object, graph.assets);
      const scoreDelta = (mode === 'property' || structured) && !reward.formula ? 0 : reward.value;
      const hpDelta = mode === 'property' || structured ? 0 : outcome.hpDelta;
      run.score = Math.max(0, run.score + scoreDelta);
      run.hp = Math.max(0, run.hp + hpDelta);
      for (const rule of rules) {
        const entry = run.variables.find(variable => variable.variable.id === rule.variableId);
        if (!entry || entry.variable.stageParameterId) continue;
        const before = entry.playValue;
        entry.playValue = applyOutcomePropertyRule(rule, entry, run.variables, params);
        if (entry.playValue !== before) {
          run.propertyChanges[entry.variable.id] = { before, after: entry.playValue };
          for (const groupId of getAncestorGroupIds(node.id, nodeMap)) (run.groupMutations[groupId] ??= new Set()).add(entry.variable.id);
          (verdict.propertyChanges ??= []).push({
            id: entry.variable.id, name: entry.fullKey, before, after: entry.playValue,
          });
        }
      }
      for (const entry of run.variables) {
        if (entry.variable.type !== 'number' || entry.variable.stageParameterId || rules.some(rule => rule.variableId === entry.variable.id)) continue;
        const name = entry.variable.name;
        const delta = /血量|血|生命|体力|\bhp\b|health|life/i.test(name) ? hpDelta
          : /分数|得分|积分|星星|金币|\bscore\b|point|\bpts\b|star|coin/i.test(name) ? scoreDelta : 0;
        if (delta) entry.playValue = clampNumberValue(Number(entry.playValue) + delta, entry.variable);
      }
      if (node.fields.stageTargetEffect === 'open' && object?.targetId) {
        const target = run.entities.find(item => item.id === object.targetId);
        if (target && !target.isHidden) target.open = true;
      }
      if (node.fields.stageTargetEffect === 'collect' && object) object.collected = true;
      if (node.fields.stageTargetEffect === 'lock-camera') {
        const scene = graph.scenes.find(item => item.id === run.sceneId);
        if (scene) run.lockedCameraX = sceneCamera(scene, run);
      }
      if (node.fields.stageTargetEffect === 'follow-camera') run.lockedCameraX = undefined;
      verdict.scoreAfter = run.score;
      if (outcome.visual === 'hurt' || outcome.visual === 'defeat') run.hurtUntil = run.time + .55;
      if (outcome.visual === 'celebrate' || outcome.visual === 'victory') run.flareAt = run.time;
      if (!mode && !structured && (outcome.visual === 'victory' || outcome.visual === 'defeat')) run.finished = outcome.visual;
      if (!run.finished) follow(run, node.id, graph, object, [], new Set(visited), { allPassing: mode === 'property' || structured });
    } else if (node.kind === 'narration' || node.kind === 'dialogue') {
      setOverlay(run, node);
    } else if (node.kind === 'action') {
      const flag = 'action:' + node.id;
      if (!run.flags.includes(flag)) run.flags.push(flag);
    } else if (node.kind === 'group') {
      focusStageChapter(run, node.id, graph, true);
    } else {
      for (const target of run.entities.filter(item => !item.isHidden && item.nodeId === node.id && (!item.activationId || item.activationId === object?.id))) {
        if (run.flags.includes('active:' + target.id)) continue;
        run.flags.push('active:' + target.id);
        run.activationTimes[target.id] = run.time;
      }
      follow(run, node.id, graph, object, [], new Set(visited));
    }
    if (run.sceneId !== sceneId || run.finished) break;
  }
  return true;
}

export function enterGroup(run: StageRun, groupId: string, graph: Graph) {
  run.groupId = groupId;
  const visited = new Set<string>();
  const unlock = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    run.completedGroups.delete(id);
    if (!run.unlockedGroups.includes(id)) run.unlockedGroups.push(id);
    run.groupEntries[id] ??= Object.fromEntries(run.variables.map(entry => [entry.variable.id, entry.playValue]));
    const flag = 'chapter-opening:' + id;
    if (!run.flags.includes(flag)) {
      run.flags.push(flag);
      for (const root of getGroupLocalRoots(id, graph.nodes, graph.edges)) {
        if (root.kind === 'dialogue' || root.kind === 'narration') setOverlay(run, root);
        else if (root.kind === 'action' && !run.flags.includes('action:' + root.id)) run.flags.push('action:' + root.id);
        else if (root.kind === 'group') {
          if (canEnterGroup(run, graph, root)) unlock(root.id);
          else if (!run.waitingGroups.includes(root.id)) run.waitingGroups.push(root.id);
        }
      }
    }
  };
  unlock(groupId);
}

export function focusStageChapter(run: StageRun, groupId: string, graph: Graph, entering = false) {
  if (!entering && !run.unlockedGroups.includes(groupId)) return;
  const destination = graph.scenes.find(scene => scene.id !== run.sceneId && scene.entryGroupId === groupId);
  if (destination) {
    enterScene(run, destination, graph);
    if (entering && graph.nodes.find(node => node.id === groupId)?.stageResetOnEntry) {
      run.score = INITIAL_PLAY_STATS.score;
      run.hp = INITIAL_PLAY_STATS.hp;
      run.variables = run.variables.map(entry => ({ ...entry, playValue: entry.variable.initialValue }));
    }
  } else {
    run.overlayId = undefined;
    run.focusedObjectId = undefined;
    enterGroup(run, groupId, graph);
  }
}

export function beginSceneRules(run: StageRun, scene: Scene, graph: Graph) {
  syncStageRules(run, graph);
  openSceneRules(run, scene, graph);
  if (!run.overlayId && run.sceneId === scene.id) {
    updateStageSpawning(run, graph, scene, new Map(graph.nodes.map(node => [node.id, node])));
  }
}

function openSceneRules(run: StageRun, scene: Scene, graph: Graph) {
  if (scene.entryGroupId) {
    enterGroup(run, scene.entryGroupId, graph);
    return;
  }
  if (scene.id !== graph.scenes[0]?.id) return;
  const nodes = graph.nodes.filter(node => !node.stageTemplate);
  const nodeMap = new Map(nodes.map(node => [node.id, node]));
  const roots = getPlayableNodes(nodes).filter(node => node.kind === 'group' && !node.parentId &&
    graph.edges.some(edge => edge.fromId === node.id || edge.toId === node.id ||
      Boolean(edge.fromId && isDescendantOf(edge.fromId, node.id, nodeMap)) || isDescendantOf(edge.toId, node.id, nodeMap)) &&
    !graph.edges.some(edge => edge.toId === node.id && edge.fromId !== node.id && resolveEdgeType(edge, nodeMap) === 'flow'))
    .sort((a, b) => Math.abs(a.y - b.y) > 40 ? a.y - b.y : a.x - b.x);
  for (const root of roots) {
    if (canEnterGroup(run, graph, root)) run.unlockedGroups.push(root.id);
    else run.waitingGroups.push(root.id);
  }
  if (run.unlockedGroups.length) {
    enterGroup(run, run.unlockedGroups[0], graph);
    return;
  }
  const start = findStartNodeId(nodes, graph.edges);
  const opening = graph.nodes.find(node => node.id === start)
    ?? (!graph.edges.length ? getPlayableNodes(nodes).find(node => node.kind === 'narration' || node.kind === 'dialogue') : undefined);
  if (opening?.kind === 'group' && canEnterGroup(run, graph, opening)) enterGroup(run, opening.id, graph);
  if (opening?.kind === 'action') run.flags.push('action:' + opening.id);
  if (opening?.kind === 'dialogue' || opening?.kind === 'narration') setOverlay(run, opening);
}

export function syncStageRules(run: StageRun, graph: Graph) {
  const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
  run.chapterOwners = Object.fromEntries(graph.nodes.map(node => [node.id, getAncestorGroupIds(node.id, nodeMap)]));
  const loops = computeLoopEdgeIds(graph.nodes, graph.edges);
  run.guardedChallenges = new Set(graph.edges.filter(edge => edge.edgeType === 'flow'
    && nodeMap.get(edge.toId)?.kind === 'challenge' && !loops.has(edge.id)).map(edge => edge.toId));
}

function resetGroupChanges(run: StageRun, groupId: string, graph: Graph, passed: Set<string>) {
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const belongs = (id?: string) => Boolean(id && (id === groupId || isDescendantOf(id, groupId, nodes)));
  const cards = new Set(graph.nodes.filter(node => belongs(node.id)).map(node => node.id));
  for (const [id, changes] of Object.entries(run.cardChangeGroups)) {
    if (!belongs(id)) continue;
    for (const cardId of changes) cards.add(cardId);
    delete run.cardChangeGroups[id];
  }
  for (const id of cards) {
    const change = run.cardChanges[id];
    const card = nodes.get(id);
    if (!change || !card) continue;
    const next: Partial<CardFieldConfig> = {};
    if (passed.has(makeSpawningParamKey(id))) next.challengeSpawning = change.challengeSpawning;
    if (change.relatedBehaviors) {
      const original = resolveChallengeBehaviors(card, 'en');
      const current = change.relatedBehaviors.flatMap(behavior => behavior.parameters ?? []);
      if (current.some(parameter => passed.has(makeChallengeParamKey(id, parameter.name)))) {
        next.relatedBehaviors = original.map(behavior => ({ ...behavior, parameters: behavior.parameters?.map(parameter =>
          passed.has(makeChallengeParamKey(id, parameter.name)) ? current.find(item => item.name === parameter.name) ?? parameter : parameter) }));
      }
    }
    if (change.actionBehavior?.parameters?.some(parameter => passed.has(makeActionParamKey(id, parameter.name)))) {
      const action = resolveActionConfig(card);
      next.actionBehavior = { action: action.actionLabel, direction: action.direction, enabled: action.enabled,
        parameters: action.parameters.map(parameter => passed.has(makeActionParamKey(id, parameter.name))
          ? change.actionBehavior?.parameters?.find(item => item.name === parameter.name) ?? parameter : parameter) };
    }
    if (Object.keys(next).length) run.cardChanges[id] = next;
    else delete run.cardChanges[id];
  }
  for (const [id, change] of Object.entries(run.assetChanges)) if (belongs(change.groupId)) delete run.assetChanges[id];
  for (const [id, change] of Object.entries(run.entityAppearance)) if (belongs(change.groupId)) delete run.entityAppearance[id];
  run.impactVisuals = run.impactVisuals.filter(visual => !belongs(visual.change.groupId));
  run.entities = run.entities.filter(item => !item.runtimeSource || !belongs(item.runtimeGroup ?? item.nodeId));
  run.unlockedGroups = run.unlockedGroups.filter(id => !belongs(id));
  run.waitingGroups = run.waitingGroups.filter(id => !belongs(id));
  if (belongs(run.groupId)) run.groupId = undefined;
  if (belongs(run.overlayId)) run.overlayId = undefined;
  run.overlayQueue = run.overlayQueue.filter(id => !belongs(id));
  run.pendingOutcomes = run.pendingOutcomes.filter(item => !belongs(item.nodeId));
  for (const id of cards) delete run.activeActions[id];
  return belongs;
}

function executeFlowControl(run: StageRun, node: BoardNode, sourceId: string | null, graph: Graph, events: RuntimeEventRecord[]) {
  const config = resolveFlowControlConfig(node);
  if (config.mode === 'end-game') {
    follow(run, node.id, graph, undefined, events, new Set(), { allPassing: true, acceptEdge: edge => edge.toId !== node.id });
    run.finished = 'neutral';
    run.endText = config.endGameMessage || node.note;
    return;
  }
  const groupId = graph.nodes.find(card => card.id === sourceId && card.kind === 'group')?.id ?? node.parentId ?? run.groupId;
  if (!groupId) return;
  if (config.mode === 'restart-group') {
    run.restartGroup = { groupId, scope: config.restartResetScope ?? 'group-entry' };
    return;
  }

  const usable = graph.edges.filter(edge => edge.fromId === groupId && graph.nodes.find(card => card.id === edge.toId)?.kind !== 'flow-control');
  const downstream = new Map(usable.map(edge => [edge.id, evaluate(run, edge, graph, undefined, events)]));
  const passIds = new Set(config.passedVariableIds ?? []);
  const usage = analyzeGroupDataUsage([groupId], graph.nodes, graph.edges, run.variables);
  const touched = run.groupMutations[groupId] ?? new Set<string>();
  const belongs = resetGroupChanges(run, groupId, graph, new Set(config.passedParameterKeys ?? []));
  run.completedGroups.add(groupId);
  const handoff = run.variables.filter(entry => belongs(entry.groupId) && passIds.has(entry.variable.id));
  const targetGroups = new Set(usable.filter(edge => downstream.get(edge.id)?.passed).map(edge => edge.toId));
  for (const entry of run.variables) {
    const forwarded = entry.groupId && targetGroups.has(entry.groupId) && handoff.find(source => source.variable.name === entry.variable.name && source.variable.type === entry.variable.type);
    if (forwarded) entry.playValue = forwarded.playValue;
    else if (!passIds.has(entry.variable.id) && (belongs(entry.groupId) || touched.has(entry.variable.id) || usage.modifiedVarIds.has(entry.variable.id))) {
      entry.playValue = entry.variable.initialValue;
      delete run.timers[entry.variable.id];
    }
  }
  follow(run, groupId, graph, undefined, events, new Set(), { evaluated: downstream, acceptEdge: edge => downstream.has(edge.id), allPassing: true });
  if (!run.groupId && !run.overlayId && ![...downstream.values()].some(verdict => verdict.passed)) run.finished = 'neutral';
}

export function confirmStageGroupRestart(run: StageRun, graph: Graph) {
  const restart = run.restartGroup;
  const scene = graph.scenes.find(item => item.id === run.sceneId);
  if (!restart || !scene) return;
  const usage = analyzeGroupDataUsage([restart.groupId], graph.nodes, graph.edges, run.variables);
  const touched = run.groupMutations[restart.groupId] ?? new Set<string>();
  const belongs = resetGroupChanges(run, restart.groupId, graph, new Set());
  for (const entry of run.variables) {
    if (!belongs(entry.groupId) && !touched.has(entry.variable.id) && !usage.modifiedVarIds.has(entry.variable.id)) continue;
    entry.playValue = restart.scope === 'group-entry' ? run.groupEntries[restart.groupId]?.[entry.variable.id] ?? entry.variable.initialValue : entry.variable.initialValue;
    delete run.timers[entry.variable.id];
  }
  const affected = scene.placements.filter(item => belongs(item.nodeId));
  const ids = new Set(affected.map(item => item.id));
  run.entities = [...run.entities.filter(item => !ids.has(item.id)), ...structuredClone(affected)];
  run.contacts = run.contacts.filter(id => !ids.has(id));
  run.projectiles = run.projectiles.filter(item => !ids.has(item.ownerId));
  run.flags = run.flags.filter(flag => {
    if (flag.startsWith('chapter-opening:') || flag.startsWith('action:')) return !belongs(flag.slice(flag.indexOf(':') + 1));
    return ![...ids].some(id => flag.endsWith(':' + id) || flag.startsWith('reactive:' + id + ':'));
  });
  for (const id of ids) {
    delete run.spawnTimes[id];
    delete run.fireTimes[id];
    delete run.actionChoices[id];
    run.activationTimes[id] = run.time;
  }
  delete run.groupEntries[restart.groupId];
  delete run.groupMutations[restart.groupId];
  run.restartGroup = undefined;
  enterGroup(run, restart.groupId, graph);
}

function enterScene(run: StageRun, destination: Scene, graph: Graph) {
  const next = startScene(destination, run.variables, run);
  Object.assign(run, next);
  beginSceneRules(run, destination, graph);
}

export function advanceOverlay(run: StageRun, graph: Graph, key?: string) {
  const node = graph.nodes.find(card => card.id === run.overlayId);
  if (!node) return;
  if (node.fields.narrativeChoices?.enabled && node.fields.narrativeChoices.items.length) return;
  const playback = resolvePlaybackSettings(node);
  if (playback.mode === 'key' && key !== playback.key?.toLowerCase()) return;
  if (playback.mode === 'auto' && key !== undefined) return;
  if (playback.mode === 'click' && key !== undefined && key !== 'space' && key !== 'enter') return;
  run.overlayId = undefined;
  const advanced = follow(run, node.id, graph, undefined, []);
  if (!advanced && graph.edges.length === 0) {
    const playable = getPlayableNodes(graph.nodes);
    const next = playable[playable.findIndex(item => item.id === node.id) + 1];
    if (next?.kind === 'narration' || next?.kind === 'dialogue') setOverlay(run, next);
  }
  while (!run.overlayId && run.overlayQueue.length) {
    const id = run.overlayQueue.shift();
    const queued = graph.nodes.find(card => card.id === id);
    if (queued) setOverlay(run, queued);
  }
  if (!advanced && !run.overlayId && !run.pendingOutcomes.length && !run.waitingGroups.length && !run.finished
    && !run.entities.some(item => item.kind === 'challenge' && !item.collected && !item.open && isActive(item, run))
    && !graph.edges.some(edge => edge.fromId === null && !run.flags.includes('entry:' + edge.id))) {
    run.finished = 'neutral';
    run.endText = node.note;
  }
}

export function getStageNarrativeOptions(run: StageRun, graph: Graph) {
  const overlay = graph.nodes.find(node => node.id === run.overlayId);
  const choices = overlay?.fields.narrativeChoices;
  if (!overlay || !choices?.enabled) return [];
  const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
  return choices.items.map(choice => {
    const linked = graph.edges.flatMap(edge => {
      const action = edge.fromId === overlay.id ? nodeMap.get(edge.toId) : undefined;
      if (action?.kind !== 'action' || action.fields.actionCategory !== 'dialogue-choice' || !isInUnlockedChapter(run, action.id, nodeMap) ||
        (action.fields.actionDialogueChoice?.choiceId !== choice.id && action.fields.actionDialogueChoice?.choiceCode !== choice.code)) return [];
      return [{ edge, action, config: resolveActionConfig(runtimeCard(run, action)), passed: evaluate(run, edge, graph, undefined, [], false).passed }];
    });
    return { choice, overlay, linked: linked.find(item => item.passed) ?? linked[0] };
  });
}

export function chooseStageNarrative(run: StageRun, graph: Graph, id: string,
  input = 'left button', gesture: 'press' | 'release' | 'double-click' | 'hover' | 'drag' = 'press') {
  const option = getStageNarrativeOptions(run, graph).find(item => item.choice.id === id);
  if (!option) return false;
  const { choice, overlay, linked } = option;
  if (linked) {
    const control = linked.config.control;
    const key = (control.input === 'custom' ? control.customKey : control.input)?.toLowerCase();
    if (!linked.passed || key !== input || (control.interactionType === 'hold' ? 'press' : control.interactionType) !== gesture) return false;
  } else if (input !== 'left button' || gesture !== 'press') return false;
  run.overlayId = undefined;
  if (linked) {
    const { edge, action } = linked;
    run.signals.push({ type: 'action', id: action.id });
    evaluate(run, edge, graph, undefined, []);
    markEdge(run, edge.id);
    follow(run, action.id, graph, undefined, [{ eventId: 'is_clicked', subjectAssetId: choice.id, subjectRole: 'ui' }]);
  } else {
    follow(run, overlay.id, graph, undefined, [], new Set(), { acceptEdge: edge => !graph.nodes.some(node => node.id === edge.toId && node.fields.actionCategory === 'dialogue-choice') });
  }
  if (!run.overlayId && !run.finished) {
    const nextId = run.overlayQueue.shift();
    const next = graph.nodes.find(node => node.id === nextId);
    if (next) setOverlay(run, next);
  }
  return true;
}

function stagePointerTarget(run: StageRun, graph: Graph, x: number, y: number) {
  const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
  const scene = graph.scenes.find(item => item.id === run.sceneId);
  const pan = scene ? sceneCamera(scene, run) : 0;
  return [...run.entities].reverse().sort((a, b) => Number(b.kind === 'hud') - Number(a.kind === 'hud') || b.layer - a.layer).find(item =>
    (item.kind === 'challenge' || item.assetId && (item.kind === 'decoration' || item.kind === 'hud')) && !item.open && !item.collected && isActive(item, run) &&
    (!item.nodeId || isInUnlockedChapter(run, item.nodeId, nodeMap)) &&
    !graph.nodes.some(node => node.id === item.nodeId && node.kind === 'challenge' && cardPreviewBehavior(node).isSceneOnly) &&
    overlaps({ x: item.kind === 'hud' ? x - pan : x, y, width: 0, height: 0 }, item));
}

export function clickStageObject(run: StageRun, graph: Graph, x: number, y: number) {
  if (run.overlayId || run.finished) return;
  const object = stagePointerTarget(run, graph, x, y);
  if (!object) return;
  const scene = graph.scenes.find(item => item.id === run.sceneId);
  const events: RuntimeEventRecord[] = [{
    eventId: 'is_clicked', subjectAssetId: object.assetId, subjectInstanceId: object.id, subjectRole: object.kind === 'hud' ? 'ui' : 'hazard',
  }];
  if (!follow(run, object.nodeId ?? null, graph, object, events) && object.nodeId) follow(run, null, graph, object, events);
  if (scene?.id === run.sceneId) checkSceneExit(run, scene, graph, object, events);
}

export function pointStageObject(run: StageRun, point?: Point) {
  run.pointer = point;
}

export function activateStageEvent(run: StageRun, flag: string, graph: Graph) {
  if (run.flags.includes(flag)) return;
  run.flags.push(flag);
  if (run.overlayId || run.finished) return;
  follow(run, null, graph, undefined, []);
  const scene = graph.scenes.find(item => item.id === run.sceneId);
  if (scene) checkSceneExit(run, scene, graph);
}

export function checkSceneExit(run: StageRun, scene: Scene, graph: Graph, object?: Entity, events: RuntimeEventRecord[] = []) {
  const groupId = run.groupId ?? scene.entryGroupId;
  if (!groupId || run.overlayId || run.finished || run.restartGroup) return false;
  const groups = [groupId, ...run.unlockedGroups.filter(id => id !== groupId &&
    !graph.scenes.some(other => other.id !== scene.id && other.entryGroupId === id))];
  const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
  for (const id of groups) {
    if (run.completedGroups.has(id)) continue;
    if (graph.edges.some(edge => edge.fromId === id && nodeMap.get(edge.toId)?.kind === 'flow-control')) {
      if (follow(run, id, graph, object, events, new Set(), { acceptEdge: edge => nodeMap.get(edge.toId)?.kind === 'flow-control' })) return true;
      continue;
    }
    const progressionFlag = 'exit:' + scene.id + ':' + id;
    if (run.flags.includes(progressionFlag)) continue;
    const challenges = run.entities.filter(item => item.kind === 'challenge' && !item.isHidden
      && (id === scene.entryGroupId || item.nodeId && isDescendantOf(item.nodeId, id, nodeMap)));
    const completed = challenges.length > 0 && challenges.every(item => item.collected || item.open);
    if (follow(run, id, graph, object, events, new Set(), {
      acceptEdge: edge => hasCondition(edge) || completed,
      onMatch: () => run.flags.push(progressionFlag),
    })) return true;
  }
  return false;
}

export function getStageActionControls(run: StageRun, graph: Graph) {
  const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
  const frames = graph.comboFrames ?? [];
  const result = graph.nodes.flatMap(action => {
    if (action.kind !== 'action' || action.id === graph.disconnectedGuideActionId || action.stageTemplate || !isInUnlockedChapter(run, action.id, nodeMap)) return [];
    const authored = runtimeCard(run, action);
    const config = resolveActionConfig(resolveNodeParametersWithFormulas(authored, run.variables, symbols(graph)));
    if (!config.enabled || config.category === 'dialogue-choice') return [];
    const entries = graph.edges.flatMap<{ edge?: BoardEdge; owner?: StageEntity; ownerKey: string; passed: boolean }>(edge => {
      const forward = edge.toId === action.id;
      const reverse = edge.fromId === action.id && resolveEdgeType(edge, nodeMap) === 'association';
      if (!forward && !reverse) return [];
      const source = forward ? edge.fromId : edge.toId;
      const available = source && isInUnlockedChapter(run, source, nodeMap)
        ? run.entities.filter(item => item.nodeId === source && isActive(item, run)) : [];
      const owners = available.filter(item => !item.open && !item.collected);
      const groupAction = forward && source !== null && run.groupId === source;
      const waveAnchor = available.find(item => !item.runtimeSource && isWaveEntity(run, item));
      return owners.length ? owners.map(owner => ({ edge, owner, ownerKey: owner.id, passed: evaluate(run, edge, graph, owner, [], false).passed }))
        : groupAction || waveAnchor ? [{ edge, owner: undefined, ownerKey: waveAnchor?.id ?? source!, passed: evaluate(run, edge, graph, waveAnchor, [], false).passed }] : [];
    });
    const frame = getComboFramesForAction(action.id, graph.nodes, frames)[0];
    const targetId = config.objectInteraction?.assetId;
    if (config.category === 'object-interaction' && targetId && (!entries.length || entries.some(entry => !entry.owner))) {
      for (const owner of run.entities) {
        if (owner.assetId !== targetId || owner.open || owner.collected || !isActive(owner, run) || entries.some(entry => entry.owner?.id === owner.id)) continue;
        if (owner.nodeId && !isInUnlockedChapter(run, owner.nodeId, nodeMap)) continue;
        entries.push({ owner, ownerKey: owner.id, passed: true });
      }
    }
    const standalone = run.flags.includes('action:' + action.id) || frame && graph.nodes.some(node =>
      run.flags.includes('action:' + node.id) && areActionsInSameComboFrame(action.id, node.id, graph.nodes, frames));
    if (!entries.length && standalone) entries.push({ ownerKey: frame?.id ?? action.parentId ?? action.id, passed: true });
    return entries.map(entry => {
      const chosen = run.actionChoices[entry.ownerKey];
      return {
        ...entry, action, config, frame,
        id: action.id + ':' + entry.ownerKey,
        locked: Boolean(chosen && !areActionsInSameComboFrame(action.id, chosen, graph.nodes, frames)),
      };
    });
  });
  return result.map(control => ({
    ...control,
    exclusive: result.some(other => other.ownerKey === control.ownerKey
      && !areActionsInSameComboFrame(other.action.id, control.action.id, graph.nodes, frames)),
  }));
}

function applyStageActions(run: StageRun, graph: Graph, scene: Scene, input: StageInput, hero: Placement | undefined) {
  if (!input.keys.size && !input.released?.size && !input.actionId) return;
  const controls = getStageActionControls(run, graph);
  const target = run.pointer && stagePointerTarget(run, graph, run.pointer.x, run.pointer.y);
  const candidates = controls.filter((candidate, index) => {
    if (!candidate.passed || candidate.locked) return false;
    if (input.actionId) return candidate.id === input.actionId;
    if (index < 4 && !candidate.action.fields.actionControl && input.keys.has(String(index + 1))) return true;
    const { control, category, objectInteraction } = candidate.config;
    if (category === 'object-interaction' && control.device === 'mouse' && objectInteraction?.assetId && target?.id !== candidate.owner?.id) return false;
    const key = (control.input === 'custom' ? control.customKey : control.input)?.toLowerCase();
    if (!key) return false;
    if (key === 'arrowleft/arrowright') return input.keys.has('arrowleft') || input.keys.has('arrowright');
    if (control.interactionType === 'hover') return input.keys.has('hover:mouse position');
    if (control.interactionType === 'release') return input.released?.has(key);
    if (control.interactionType === 'double-click' || control.interactionType === 'drag') {
      return input.keys.has(control.interactionType + ':' + key);
    }
    return input.keys.has(key) || control.interactionType === 'hold' && input.keys.has('repeat:' + key);
  });
  const used = new Set<string>();
  for (const candidate of candidates) {
    const { action, owner, ownerKey, edge, config } = candidate;
    const chosen = run.actionChoices[ownerKey];
    if (used.has(action.id) || chosen && !areActionsInSameComboFrame(action.id, chosen, graph.nodes, graph.comboFrames ?? [])) continue;
    const parameter = (pattern: RegExp) => config.parameters.find(item => pattern.test(item.name))?.value;
    const cooldown = parameter(/cooldown|\bcd\b|冷却|间隔/i) ?? 0;
    if (run.time - (run.activeActions[action.id]?.at ?? -Infinity) < cooldown) continue;
    used.add(action.id);
    run.signals.push({ type: 'action', id: action.id });
    run.actionChoices[ownerKey] = action.id;
    if (edge) {
      evaluate(run, edge, graph, owner, []);
      markEdge(run, edge.id);
    }
    const actionEvents: RuntimeEventRecord[] = [];
    const target = owner ?? run.entities.find(item => item.kind === 'challenge' && !item.collected && !item.open && isActive(item, run));
    const sign = config.direction === 'left' || config.direction === 'toward-target' && target && target.x < run.player.x ? -1 : 1;
    const authored = action.fields.actionBehavior || run.cardChanges[action.id]?.actionBehavior;
    if (config.category === 'object-interaction' && owner) {
      actionEvents.push({ eventId: config.control.interactionType === 'hover' || config.objectInteraction?.interaction === 'hover' ? 'is_hovered' : 'is_clicked',
        subjectAssetId: owner.assetId, subjectInstanceId: owner.id, subjectRole: owner.kind === 'hud' ? 'ui' : 'hazard' });
    } else if (config.mechanic === 'jump' && config.direction === 'down' && !run.player.grounded) {
      run.player.vy = 420;
    } else if (config.mechanic === 'jump' && run.player.grounded) {
      const height = parameter(/jump|height|跳|高/i);
      run.player.vy = -335 * (height && height > 0 ? Math.max(.55, Math.min(1.65, height / 120)) : 1);
      if (authored && ['left', 'right'].includes(config.direction)) run.moveVelocity = sign * 145;
      run.player.grounded = false;
      actionEvents.push({ eventId: 'jumps', subjectAssetId: hero?.assetId, subjectRole: 'hero' });
    } else if (config.kind === 'move') {
      const velocity = Math.max(.5, Math.min(20, parameter(/speed|速/i) || 5)) * 34;
      if (config.direction === 'up') {
        run.player.vy = -Math.max(150, velocity * .95);
        run.player.grounded = false;
      } else if (config.direction === 'down') {
        if (run.player.grounded) run.crouchUntil = run.time + .28;
        else run.player.vy = Math.max(180, velocity);
      } else if (config.direction !== 'static') {
        const arrow = input.keys.has('arrowleft') ? -1 : input.keys.has('arrowright') ? 1 : undefined;
        run.moveVelocity = (arrow ?? (config.direction === 'patrol' ? run.player.x < scene.width / 2 ? 1 : -1 : sign)) * velocity;
      }
    } else if (config.mechanic === 'dodge') {
      const value = parameter(/distance|dash|speed|冲|速|距/i);
      const factor = value && value > 0 ? Math.max(.45, Math.min(2.4, value / 90)) : 1;
      const vertical = authored && (config.direction === 'up' || config.direction === 'down');
      if (vertical) {
        run.player.vy = (config.direction === 'up' ? -1 : 1) * 280 * factor;
        run.player.grounded = false;
      }
      const direction = authored ? sign : input.left || (owner && owner.x < run.player.x) ? -1 : 1;
      run.dodge = { until: run.time + .52, velocity: vertical ? 0 : direction * (authored ? 220 : 190) * factor };
    } else if (config.kind === 'crouch') {
      run.crouchUntil = run.time + .55;
      if (['left', 'right'].includes(config.direction)) run.moveVelocity = (parameter(/speed|速/i) ?? 0) * 26 * sign;
    } else if (config.mechanic === 'ability' && (config.kind === 'fire' || config.kind === 'custom' || !authored)) {
      const value = parameter(/speed|速/i);
      const speed = value && value > 0 ? Math.max(120, Math.min(540, 120 + value * 30)) : 270;
      const vertical = authored && (config.direction === 'up' || config.direction === 'down');
      const dx = vertical ? 0 : authored ? sign : owner && owner.x < run.player.x ? -1 : 1;
      const dy = vertical ? config.direction === 'up' ? -1 : 1 : config.direction === 'toward-target' && target ? (target.y - run.player.y) / Math.max(1, Math.abs(target.x - run.player.x)) : 0;
      const norm = Math.hypot(dx, dy) || 1;
      run.waves.push({ x: run.player.x + 20 * dx / norm, y: run.player.y + 16 * dy / norm,
        vx: dx * speed / norm, vy: dy * speed / norm, actionId: action.id, ownerId: owner?.id });
      actionEvents.push({
        eventId: 'fires', subjectAssetId: hero?.assetId, subjectRole: 'hero', targetAssetId: owner?.assetId,
        targetInstanceId: owner?.id, targetRole: owner ? 'hazard' : undefined,
      });
    }
    else if (config.mechanic === 'shield') run.guardUntil = run.time + Math.max(.25, Math.min(6, parameter(/duration|time|持续|时长|时间/i) || (authored ? .9 : .72)));
    run.actionId = action.id;
    run.actionOwnerId = owner?.id;
    run.actionTime = run.time;
    const activation: StageRun['activeActions'][string] = { ownerId: owner?.id, at: run.time };
    run.activeActions[action.id] = activation;
    activation.resolved = follow(run, action.id, graph, owner, actionEvents);
    if (run.sceneId !== scene.id || run.finished) return;
  }
}

function tickStageTimers(run: StageRun, graph: Graph, scene: Scene, dt: number) {
  if (dt <= 0) return;
  const finished: RuntimeEventRecord[] = [];
  for (const entry of run.variables) {
    const variable = entry.variable;
    if (variable.type !== 'timer') continue;
    const rate = variable.timerUnit === 'hours' ? 3600 : variable.timerUnit === 'minutes' ? 60 : 1;
    const up = variable.timerDirection === 'up';
    const limit = variable.hasTimerEnding && Number.isFinite(variable.timerEndingValue) ? variable.timerEndingValue : undefined;
    const current = Number(entry.playValue);
    const prior = run.timers[variable.id];
    const before = prior && prior.shown === current ? prior.raw : current;
    if (limit !== undefined && (up ? before >= limit : before <= limit)) continue;
    const value = before + (up ? 1 : -1) * dt / rate;
    const reached = limit !== undefined && (up ? value >= limit - 1e-9 : value <= limit + 1e-9);
    const raw = reached ? limit : value;
    const wholeSeconds = rate === 1 && Number.isInteger(variable.initialValue) && (limit === undefined || Number.isInteger(limit));
    const factor = rate === 1 ? 10 : 100;
    const shown = reached ? limit : wholeSeconds ? up ? Math.floor(raw + 1e-6) : Math.ceil(raw - 1e-6) : Math.round(raw * factor) / factor;
    run.timers[variable.id] = { raw, shown };
    entry.playValue = shown;
    if (reached) {
      finished.push({ eventId: 'time_up', subjectRole: 'timer', subjectAssetId: variable.id, targetAssetId: entry.assetId });
      const backgroundId = run.entities.find(item => item.kind === 'background')?.assetId;
      if (backgroundId) finished.push({ eventId: 'time_up', subjectRole: 'timer', subjectAssetId: backgroundId });
    }
  }
  if (!finished.length) return;
  follow(run, null, graph, undefined, finished);
  if (run.sceneId === scene.id && !run.finished) checkSceneExit(run, scene, graph, undefined, finished);
}

function updateStageSpawning(run: StageRun, graph: Graph, scene: Scene, nodeMap: Map<string, BoardNode>) {
  for (const item of [...run.entities]) {
    if (item.kind !== 'challenge' || item.runtimeSource || !item.nodeId || !isActive(item, run) || !isInUnlockedChapter(run, item.nodeId, nodeMap)) continue;
    const card = nodeMap.get(item.nodeId);
    if (!card || !(run.cardChanges[card.id]?.challengeSpawning ?? card.fields.challengeSpawning)) continue;
    const config = cardPreviewBehavior(runtimeCard(run, card)).spawning;
    if (config.frequency !== 'interval') continue;
    const next = run.spawnTimes[item.id];
    if (next !== undefined && next > run.time + 1e-9) continue;
    run.spawnTimes[item.id] = run.time + config.intervalSec;
    const originals = run.entities.filter(entity => entity.id === item.id || entity.spawnOwner === item.id);
    const alive = originals.filter(entity => !entity.open && !entity.collected && !entity.isHidden).length;
    const count = Math.min(100, next === undefined ? config.spawnCount - alive : config.spawnCount, config.maxAlive - alive);
    const anchor = scene.placements.find(placement => placement.id === item.id) ?? item;
    if (count > 0 && item.assetId && isHideOnly(run.assetChanges[item.assetId]?.effects)) {
      const { effects: _effects, startedAt: _startedAt, ...change } = run.assetChanges[item.assetId];
      run.assetChanges[item.assetId] = change;
    }
    for (let i = 0; i < count; i += 1) {
      const id = `spawn:${item.id}:${++run.spawnSerial}`;
      const offset = (alive + i) * (item.width + 6);
      const right = anchor.x + offset;
      const x = right <= scene.width - item.width / 2 ? right : Math.max(item.width / 2, anchor.x - offset);
      run.entities.push({ ...structuredClone(anchor), id, x, runtimeSource: 'spawn', spawnOwner: item.id, spawnAnchor: { x, y: anchor.y } });
      run.flags.push('active:' + id);
      run.activationTimes[id] = run.time;
    }
    const retired = new Set(originals.filter(entity => entity.runtimeSource === 'spawn' && (entity.collected || entity.open)).map(entity => entity.id));
    if (retired.size) {
      run.entities = run.entities.filter(entity => !retired.has(entity.id));
      for (const id of retired) delete run.entityAppearance[id];
    }
  }
}

function isWaveEntity(run: StageRun, item: StageEntity) {
  return run.spawnTimes[item.spawnOwner ?? item.id] !== undefined;
}

export function stepScene(run: StageRun, graph: Graph, input: StageInput, dt: number) {
  const scene = graph.scenes.find(item => item.id === run.sceneId);
  if (!scene || run.finished || run.restartGroup) return;
  run.time += dt;
  run.impactVisuals = run.impactVisuals.filter(visual => run.time - visual.at <= .85);
  tickStageTimers(run, graph, scene, dt);
  if (run.sceneId !== scene.id || run.finished || run.restartGroup) return;
  const completing = run.pendingOutcomes.filter(item => item.until <= run.time);
  for (const outcome of completing) {
    run.pendingOutcomes = run.pendingOutcomes.filter(item => item !== outcome);
    const entities = outcome.sceneId === run.sceneId ? run.entities : run.saved[outcome.sceneId];
    const object = entities?.find(item => item.id === outcome.objectId);
    follow(run, outcome.nodeId, graph, object, [], new Set(), { allPassing: true });
    if (run.sceneId !== scene.id || run.finished) return;
  }
  const overlay = graph.nodes.find(node => node.id === run.overlayId);
  if (overlay) {
    const playback = resolvePlaybackSettings(overlay);
    if (playback.mode === 'auto' && run.time - run.overlayTime >= (playback.durationSec ?? 3)) advanceOverlay(run, graph);
    return;
  }
  const entryResult = follow(run, null, graph, undefined, []);
  if (entryResult && (run.sceneId !== scene.id || run.overlayId || run.finished)) return;
  for (const groupId of [...run.waitingGroups]) {
    const group = graph.nodes.find(node => node.id === groupId);
    if (!group || !canEnterGroup(run, graph, group)) continue;
    run.waitingGroups = run.waitingGroups.filter(id => id !== groupId);
    focusStageChapter(run, groupId, graph, true);
    if (run.sceneId !== scene.id || run.overlayId) return;
  }
  const reactive = graph.edges.filter(edge => edge.fromId !== null && hasCondition(edge)
    && (!edge.conditionGroup?.clauses.length || edge.conditionGroup.clauses.some(clause =>
      clause.kind === 'property' || run.flags.includes(getSimulatedEventKey(clause)))));
  if (reactive.length) {
    const candidateIds = new Set(reactive.map(edge => edge.id));
    const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
    for (const item of run.entities) {
      if (item.kind !== 'challenge' || !item.nodeId || item.open || item.collected || !isActive(item, run)
        || !isInUnlockedChapter(run, item.nodeId, nodeMap)) continue;
      follow(run, item.nodeId, graph, item, [], new Set(), {
        acceptEdge: edge => candidateIds.has(edge.id) && nodeMap.get(edge.toId)?.kind !== 'action',
        onMatch: edge => run.flags.push(reactiveKey(edge.id, item)),
      });
      if (run.sceneId !== scene.id || run.overlayId || run.finished) return;
    }
    for (const [id, action] of Object.entries(run.activeActions)) {
      if (action.resolved) continue;
      const owner = run.entities.find(item => item.id === action.ownerId);
      if (action.ownerId && (!owner || !isActive(owner, run))) continue;
      action.resolved = follow(run, id, graph, owner, [], new Set(), { acceptEdge: edge => candidateIds.has(edge.id) });
      if (run.sceneId !== scene.id || run.overlayId || run.finished) return;
    }
  }
  const player = run.player;
  if (input.left || input.right) run.focusedObjectId = undefined;
  const nodeMap = new Map(graph.nodes.map(node => [node.id, node]));
  const hero = scene.placements.find(item => item.id === scene.entrySpawnId);
  const events: RuntimeEventRecord[] = [];
  const pointed = run.pointer && stagePointerTarget(run, graph, run.pointer.x, run.pointer.y);
  if (pointed?.id !== run.hoverId) {
    run.hoverId = pointed?.id;
    if (pointed) {
      const hover: RuntimeEventRecord[] = [{ eventId: 'is_hovered', subjectAssetId: pointed.assetId, subjectInstanceId: pointed.id, subjectRole: 'hazard' }];
      input = { ...input, keys: new Set([...input.keys, 'hover:mouse position']) };
      if (!follow(run, pointed.nodeId ?? null, graph, pointed, hover) && pointed.nodeId) follow(run, null, graph, pointed, hover);
      if (run.sceneId === scene.id) checkSceneExit(run, scene, graph, pointed, hover);
      if (run.sceneId !== scene.id || run.overlayId || run.finished || run.restartGroup) return;
    }
  }
  if (hero?.assetId && !hero.isHidden && !run.flags.includes('appeared:' + hero.id)) {
    run.flags.push('appeared:' + hero.id);
    follow(run, null, graph, undefined, [{ eventId: 'appears', subjectRole: 'hero', subjectAssetId: hero.assetId }]);
    if (run.sceneId !== scene.id || run.overlayId || run.finished) return;
  }
  applyStageActions(run, graph, scene, input, hero);
  if (run.sceneId !== scene.id || run.finished || run.restartGroup) return;
  updateStageSpawning(run, graph, scene, nodeMap);
  const activeActions = Object.entries(run.activeActions).filter(([, action]) => run.time - action.at < 2
    && (!action.ownerId || run.entities.some(item => item.id === action.ownerId && isActive(item, run))));
  const oldX = player.x;
  const bottom = player.y + player.height / 2;
  const move = graph.disconnectedGuideActionId ? 0 : (Number(input.right) - Number(input.left)) * 145;
  const velocity = run.dodge && run.dodge.until > run.time ? run.dodge.velocity : move || run.moveVelocity || 0;
  if (run.moveVelocity) run.moveVelocity *= Math.pow(.015, dt);
  player.x = Math.max(player.width / 2, Math.min(scene.width - player.width / 2, player.x + velocity * dt));
  for (const platform of run.entities) {
    if (platform.kind !== 'platform' || platform.open || platform.isHidden || !overlaps(player, platform)) continue;
    if (bottom <= platform.y - platform.height / 2 + 1) continue;
    const halfSpan = (player.width + (platform.collider?.width ?? platform.width)) / 2;
    if (oldX <= platform.x - halfSpan) player.x = platform.x - halfSpan;
    else if (oldX >= platform.x + halfSpan) player.x = platform.x + halfSpan;
  }
  player.vy += 790 * dt;
  player.y += player.vy * dt;
  let floor = scene.height - 28;
  for (const platform of run.entities) {
    if (platform.kind !== 'platform' || platform.open || platform.isHidden) continue;
    const top = platform.y - platform.height / 2;
    if (bottom <= top + 1 && Math.abs(player.x - platform.x) < (player.width + platform.width) / 2) floor = Math.min(floor, top);
  }
  const wasGrounded = player.grounded;
  player.grounded = player.vy >= 0 && player.y + player.height / 2 >= floor;
  if (player.grounded) {
    player.y = floor - player.height / 2;
    player.vy = 0;
    if (!wasGrounded) events.push({ eventId: 'lands', subjectAssetId: hero?.assetId, subjectRole: 'hero' });
  }
  const contacts: string[] = [];
  for (const wave of [...run.waves]) {
    wave.x += wave.vx * dt;
    wave.y += wave.vy * dt;
    const owner = run.entities.find(item => item.id === wave.ownerId);
    const target = run.entities.find(item => item.kind === 'challenge' && isActive(item, run)
      && (!item.nodeId || isInUnlockedChapter(run, item.nodeId, nodeMap))
      && !item.collected && !item.open && (!wave.ownerId || wave.ownerId === item.id || isWaveEntity(run, item) && owner?.nodeId === item.nodeId)
      && overlaps({ x: wave.x, y: wave.y, width: 14, height: 10 }, item));
    if (target || wave.x < 0 || wave.x > scene.width || wave.y < 0 || wave.y > scene.height) run.waves = run.waves.filter(item => item !== wave);
    if (!target) continue;
    const impact: RuntimeEventRecord[] = [{
      eventId: 'hits', subjectAssetId: hero?.assetId, subjectRole: 'hero',
      targetAssetId: target.assetId, targetInstanceId: target.id, targetRole: 'hazard',
    }];
    const visited = new Set<string>();
    follow(run, wave.actionId, graph, target, impact, visited, { acceptEdge: hasCondition });
    if (run.sceneId !== scene.id || run.finished) return;
    if (target.nodeId) follow(run, target.nodeId, graph, target, impact, visited, { acceptEdge: hasCondition });
    if (isWaveEntity(run, target)) target.collected = true;
    if (run.sceneId !== scene.id || run.finished) return;
  }
  for (const item of run.entities) {
    if (item.open || item.collected || !isActive(item, run) || !['zone', 'challenge', 'checkpoint'].includes(item.kind)) continue;
    const source = item.runtimeCard ?? (item.nodeId ? nodeMap.get(item.nodeId) : undefined);
    const card = source?.kind === 'challenge' ? resolveNodeParametersWithFormulas(runtimeCard(run, source), run.variables, symbols(graph, item)) : undefined;
    const enabled = !card || isInUnlockedChapter(run, card.id, nodeMap);
    const behavior = card && cardPreviewBehavior(card);
    if (card && enabled && !behavior?.isSceneOnly && !run.flags.includes('appeared:' + item.id)) {
      run.flags.push('appeared:' + item.id);
      const appearance: RuntimeEventRecord[] = [{
        eventId: 'appears', subjectRole: 'hazard', subjectAssetId: item.assetId, subjectInstanceId: item.id,
      }];
      if (isWaveEntity(run, item)) {
        follow(run, card.id, graph, item, appearance, new Set(), {
          acceptEdge: edge => !hasCondition(edge) && nodeMap.get(edge.toId)?.kind === 'outcome',
          onMatch: edge => run.flags.push(reactiveKey(edge.id, item)),
          allPassing: true,
        });
        if (run.sceneId !== scene.id || run.overlayId || run.finished) return;
      }
      follow(run, card.id, graph, item, appearance, new Set(), { acceptEdge: hasCondition });
      if (run.sceneId !== scene.id || run.overlayId || run.finished) return;
      follow(run, null, graph, item, appearance);
      if (run.sceneId !== scene.id || run.overlayId || run.finished) return;
    }
    const activated = run.activationTimes[item.id] ?? run.entryTime;
    if (card && enabled) {
      const limit = cardPreviewTimeLimit(card, graph.edges);
      const expired = 'expired:' + item.id;
      if (limit !== null && run.time - activated >= limit && !run.flags.includes(expired)) {
        run.flags.push(expired);
        follow(run, card.id, graph, item, [{ eventId: 'time_up', subjectRole: 'timer', targetInstanceId: item.id }]);
        if (run.sceneId !== scene.id || run.finished) return;
      }
    }
    if (behavior?.isSceneOnly) continue;
    const original = item.spawnAnchor ?? scene.placements.find(placement => placement.id === item.id);
    if (original && card && behavior) {
      const anchor = { x: original.x + (item.motionOffset?.x ?? 0), y: original.y + (item.motionOffset?.y ?? 0) };
      const age = Math.max(0, run.time - activated);
      const asset = graph.assets?.find(candidate => candidate.id === item.assetId);
      const speed = challengeSpeed(item, card, behavior, asset);
      if (card.guidedChallenge && behavior.direction === 'down') {
        item.x = anchor.x;
        item.y = anchor.y - 68 + 112 * speed * behavior.gravityMultiplier * age + 45 * (behavior.gravityMultiplier - 1) * age ** 2;
        if (item.y > scene.height - 12) { item.collected = true; continue; }
      } else {
        Object.assign(item, challengeMotion(anchor, behavior, speed, scene, age));
      }
      if (behavior.fires && enabled && (run.fireTimes[item.id] ?? activated + Math.min(.35, behavior.fireIntervalSec)) <= run.time) {
        const dx = behavior.fireDirection === 'right' ? 1 : behavior.fireDirection === 'up' || behavior.fireDirection === 'down' ? 0 : -1;
        const dy = behavior.fireDirection === 'up' ? -1 : behavior.fireDirection === 'down' ? 1 : 0;
        run.projectiles.push({ x: item.x, y: item.y, vx: dx * behavior.projectileSpeed * 60, vy: dy * behavior.projectileSpeed * 60, ownerId: item.id });
        run.fireTimes[item.id] = run.time + behavior.fireIntervalSec;
      }
    }
    if (!enabled) continue;
    const crouching = (run.crouchUntil ?? 0) > run.time;
    const contactBody = crouching ? { ...player, y: player.y + 6, height: player.height - 12 } : player;
    if (!overlaps(contactBody, item) || item.kind === 'challenge' && (run.dodge?.until ?? 0) > run.time && card?.fields.relatedBehaviors !== undefined) {
      if (item.kind === 'challenge' && oldX !== player.x && (oldX < item.x && player.x >= item.x || oldX > item.x && player.x <= item.x)) {
        const crossing: RuntimeEventRecord[] = ['passes', 'avoids'].map(eventId => ({
          eventId, subjectAssetId: hero?.assetId, subjectRole: 'hero', targetAssetId: item.assetId, targetInstanceId: item.id, targetRole: 'hazard',
        }));
        for (const [actionId, action] of activeActions) {
          if (!action.ownerId || action.ownerId === item.id) follow(run, actionId, graph, item, crossing, new Set(), { acceptEdge: hasCondition });
        }
        if (run.sceneId !== scene.id || run.finished) return;
        if (item.nodeId) follow(run, item.nodeId, graph, item, crossing);
        if (run.sceneId !== scene.id || run.finished) return;
      }
      continue;
    }
    contacts.push(item.id);
    if (run.contacts.includes(item.id)) continue;
    if (item.kind === 'checkpoint') {
      run.checkpointId = item.id;
      run.checkpointVisits = (run.checkpointVisits ?? 0) + 1;
    }
    const flag = 'entered:' + item.id;
    if (!run.flags.includes(flag)) run.flags.push(flag);
    const contact: RuntimeEventRecord[] = [
      { eventId: 'touches', subjectAssetId: hero?.assetId, subjectRole: 'hero', targetAssetId: item.assetId, targetInstanceId: item.id, targetRole: 'hazard' },
      { eventId: 'hits', subjectAssetId: item.assetId, subjectInstanceId: item.id, subjectRole: 'hazard', targetAssetId: hero?.assetId, targetRole: 'hero' },
    ];
    if (item.kind === 'zone') contact.push({ eventId: 'enters_zone', subjectAssetId: hero?.assetId, subjectRole: 'hero', targetInstanceId: item.id });
    if (run.guardUntil && run.time < run.guardUntil) contact.push({ eventId: 'blocks', subjectAssetId: hero?.assetId, subjectRole: 'hero', targetAssetId: item.assetId, targetInstanceId: item.id });
    if (behavior?.pattern === 'collectible') {
      contact.push({ eventId: 'is_collected', subjectAssetId: item.assetId, subjectInstanceId: item.id, subjectRole: 'hazard', targetAssetId: hero?.assetId, targetRole: 'hero' });
    }
    if (contact.some(event => event.eventId === 'blocks')) {
      for (const [actionId, action] of activeActions) {
        if (!action.ownerId || action.ownerId === item.id) follow(run, actionId, graph, item, contact, new Set(), { acceptEdge: hasCondition });
      }
      if (run.sceneId !== scene.id || run.finished) return;
    }
    const handled = item.nodeId ? follow(run, item.nodeId, graph, item, contact) : false;
    if (handled && contact.some(event => event.eventId === 'is_collected')) {
      item.collected = true;
      if (item.assetId) run.sound = { id: item.id + ':' + run.time, assetId: item.assetId };
    }
    if (item.kind === 'challenge' && isWaveEntity(run, item)) {
      item.collected = true;
      if (behavior?.pattern !== 'collectible' && !contact.some(event => event.eventId === 'blocks')) run.hurtUntil = run.time + .55;
    }
    if (run.sceneId !== scene.id) return;
    if (!handled) checkSceneExit(run, scene, graph, item, contact);
    if (run.sceneId !== scene.id) return;
    if (!handled) follow(run, null, graph, item, contact);
    if (run.sceneId !== scene.id) return;
  }
  run.contacts = contacts;
  for (const projectile of [...run.projectiles]) {
    const owner = run.entities.find(item => item.id === projectile.ownerId);
    const invalid = !owner || !isActive(owner, run) || owner.nodeId && !isInUnlockedChapter(run, owner.nodeId, nodeMap);
    projectile.x += projectile.vx * dt;
    projectile.y += projectile.vy * dt;
    const hit = owner && !invalid && (run.dodge?.until ?? 0) <= run.time && overlaps(player, {
      ...owner, x: projectile.x, y: projectile.y, width: 12, height: 8, collider: undefined,
    });
    if (invalid || hit || projectile.x < 0 || projectile.x > scene.width || projectile.y < 0 || projectile.y > scene.height) {
      run.projectiles = run.projectiles.filter(item => item !== projectile);
    }
    if (hit && owner?.nodeId) {
      const blocked = (run.guardUntil ?? 0) > run.time;
      if (!blocked) run.hurtUntil = run.time + .55;
      follow(run, owner.nodeId, graph, owner, [{ eventId: blocked ? 'blocks' : 'hits',
        subjectAssetId: blocked ? hero?.assetId : owner.assetId, subjectInstanceId: blocked ? undefined : owner.id, subjectRole: blocked ? 'hero' : 'hazard',
        targetAssetId: blocked ? owner.assetId : hero?.assetId, targetInstanceId: blocked ? owner.id : undefined, targetRole: blocked ? 'hazard' : 'hero' }]);
      if (run.sceneId !== scene.id || run.finished || run.restartGroup) return;
    }
  }
  if (activeActions.length && events.length) for (const [actionId, action] of activeActions) {
    follow(run, actionId, graph, run.entities.find(item => item.id === action.ownerId), events, new Set(), { acceptEdge: hasCondition });
  }
  checkSceneExit(run, scene, graph);
  if (run.hp <= 0) run.finished = 'defeat';
}

export function sceneCamera(scene: Scene, run: StageRun) {
  const focused = run.entities.find(item => item.id === run.focusedObjectId && !item.collected && isActive(item, run));
  return run.lockedCameraX ?? cameraX(scene.width, focused?.x ?? run.player.x);
}

export function isActive(item: Placement, run: StageRun): boolean {
  const waits = item.activationId || item.nodeId && run.guardedChallenges.has(item.nodeId);
  const owners = item.nodeId ? run.chapterOwners[item.nodeId] ?? [] : [];
  return !item.isHidden && (!waits || run.flags.includes('active:' + item.id)) && owners.every(id => run.unlockedGroups.includes(id));
}
