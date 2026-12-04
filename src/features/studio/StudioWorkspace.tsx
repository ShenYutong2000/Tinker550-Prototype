import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Compass,
  FilePlus2,
  FileText,
  FolderOpen,
  Pause,
  Pencil,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { COPY, type Language } from '../../shared/i18n';
import {
  STUDIO_TOOLTIP_ARROW_RIGHT,
  STUDIO_TOOLTIP_BOX,
  STUDIO_TOOLTIP_DESC,
  STUDIO_TOOLTIP_TITLE,
} from './tooltipStyles';
import {
  getScopedNodesForOutcome,
  inferOutcomeBehaviorChange,
  inferOutcomeNewBehavior,
  inferOutcomeSpawningChange,
} from './design-board/outcomeBehaviorHelpers';
import {
  GAME_UI_FOLDER_IDS,
  createAssetStateSlot,
  createDefaultIndicatorConfig,
  createDefaultPanelContentSlot,
  createDefaultTypography,
  createGuidanceCharacterAsset,
  createGuidanceObjectAsset,
  createInitialAssetLibrary,
  ensureGameUiDefaultFolders,
  getInterfaceModeForGameUiFolder,
  type AssetCategoryId,
  type AssetItem,
  type AssetSubFolder,
  type GuidanceHeroPresetId,
  type GuidanceObjectPresetId,
  type IndicatorConfig,
  type InterfaceTypography,
  type MediaAssetEntry,
  type MediaAssetKind,
} from './asset-library/assetLibraryModel';
import {
  collectAllScopedVariables,
  coerceVariableValue,
  type PropertyScopeKind,
  type ScopedStateVariable,
  type StateVariable,
  type StateVariableValue,
} from './properties/stateModel';
import {
  COMBO_FRAME_DEFAULT_HEIGHT,
  COMBO_FRAME_DEFAULT_WIDTH,
  COMBO_FRAME_MIN_HEIGHT,
  COMBO_FRAME_MIN_WIDTH,
  GROUP_DEFAULT_HEIGHT,
  GROUP_DEFAULT_WIDTH,
  GROUP_MIN_HEIGHT,
  GROUP_MIN_WIDTH,
  INITIAL_EDGES,
  INITIAL_NODES,
  NODE_CATALOG,
  actionKindToMechanic,
  buildActionBehaviorDefaults,
  buildChallengeBehaviorDefaults,
  cloneGroupSubtree,
  composeNoteFromPromptInput,
  createDefaultFlowControlConfig,
  createDefaultPromptInput,
  createChallengeBehaviorId,
  createDefaultChallengeSpawning,
  detachGroupInstance,
  findOwningSharedGroupId,
  formatBehaviorSummary,
  formatFlowControlNote,
  formatOutcomeRuleSummary,
  getAncestorGroupIds,
  getDefaultKeyForMechanic,
  getDescendantNodeIds,
  getGroupDefId,
  getNextGroupCode,
  getNodeAssetIds,
  getNodeDepth,
  getNodeDimensions,
  inferCardFieldsFromText,
  inferDefaultEdgeType,
  isDescendantOf,
  mergeAutoFields,
  propagateGroupDefinitionFrom,
  type ActionMechanic,
  type BoardComboFrame,
  type BoardEdge,
  type BoardNode,
  type CardFieldConfig,
  type ChallengeBehaviorConfig,
  type EdgeType,
  type NodeKind,
  type OnboardingChecklist,
  type OutcomePropertyRule,
  type SpotlightStage,
} from './design-board/studioModel';
import {
  createNewProjectId,
  refreshSavedProjects,
  exportSavedProject,
  importSavedProject,
  deleteSavedProject,
  loadSavedProjects,
  saveGameProject,
  setActiveProjectId,
  type SavedGameProject,
} from './projectStorage';
import {
  createConditionClauseId,
  formatConditionGroupSummary,
  type EdgeConditionGroup,
} from './design-board/arrowConditionModel';
import {
  createDefaultVisualEffect,
  detectUnlockedVisualEffectsFromText,
  type VisualEffectType,
} from './asset-library/effects/visualEffectsModel';
import {
  AllAssetsModal,
  type AllAssetsPickTarget,
  type MediaRenameTarget,
  type ReuseTargetSlot,
} from './asset-library/AllAssetsModal';
import { AssetEditorDrawer } from './asset-library/AssetEditorDrawer';
import { AssetsPanel, type AiPlacedNotice } from './asset-library/AssetsPanel';
import { DesignBoard } from './design-board/DesignBoard';
import {
  FloatingGuidance,
  getGuidanceStepInfo,
  inferGuidanceEvent,
  normalizeGuidancePhase,
  type GuidanceActionChoice,
  type GuidanceChallengeChoice,
  type GuidanceOutcomeDetail,
  type GuidanceOutcomeDimension,
  type GuidancePhase,
  type GuidanceProgressState,
} from './guidance/FloatingGuidance';
import { StageEditor } from './playtest/StageEditor';
import { applyStageAssetVariant, createScene, createStageAssetVariant, exposedParameters, patchScenePlacement, projectBoardScenes, resolveStageParameter, type Placement, type Scene, type StageBoardSelection, type StageBoardTarget , getStageParameters } from './playtest/stageProject';
import { createStageHistory, stageHistoryReducer, type StageSceneUpdate } from './playtest/stageHistory';

import { createStarterAsset } from './asset-library/starterAssets';

interface StudioWorkspaceProps {
  lang: Language;
  initialProject?: SavedGameProject | null;
  onChangeLang: (lang: Language) => void;
  onGoHome: () => void;
  onBackToChoose: () => void;
  onNewGameChooseStart: () => void;
}

interface BoardHistorySnapshot {
  nodes: BoardNode[];
  edges: BoardEdge[];
  comboFrames: BoardComboFrame[];
  assetFolders: AssetSubFolder[];
  assetItems: AssetItem[];
  mediaAssets: MediaAssetEntry[];
  globalVariables: StateVariable[];
  unlockedVisualEffects: VisualEffectType[];
}

const MAX_HISTORY_STEPS = 60;

const DEFAULT_LEFT_WIDTH = 252;
const MIN_LEFT_WIDTH = 200;
const MAX_LEFT_WIDTH = 380;

const DEFAULT_RIGHT_WIDTH = 360;
const MIN_RIGHT_WIDTH = 276;

export function StudioWorkspace({
  lang,
  initialProject = null,
  onChangeLang,
  onGoHome,
  onBackToChoose,
  onNewGameChooseStart,
}: StudioWorkspaceProps) {
  const t = COPY[lang].studio;
  const workspaceRef = useRef<HTMLDivElement | null>(null);

  const [logoError, setLogoError] = useState(false);
  const [projectId, setProjectId] = useState<string>(
    () => initialProject?.id ?? createNewProjectId(),
  );
  const [projectName, setProjectName] = useState<string>(
    () => initialProject?.name ?? t.defaultProject,
  );
  const [hasRenamedProject, setHasRenamedProject] = useState<boolean>(() =>
    Boolean(initialProject?.name),
  );
  const [savedProjects, setSavedProjects] = useState<SavedGameProject[]>(() =>
    loadSavedProjects(),
  );
  const [saveToast, setSaveToast] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [stageLoadId, setStageLoadId] = useState(0);
  const [activeTopMenu, setActiveTopMenu] = useState<'file' | 'edit' | 'guide' | null>(null);
  const [savePromptModal, setSavePromptModal] = useState<{
    mode: 'open' | 'new';
    draftName: string;
  } | null>(null);
  const [saveAsModal, setSaveAsModal] = useState<{ draftName: string } | null>(null);
  const [openGamesModalOpen, setOpenGamesModalOpen] = useState(false);
  const [allAssetsOpen, setAllAssetsOpen] = useState(false);
  const [allAssetsPickingTarget, setAllAssetsPickingTarget] =
    useState<AllAssetsPickTarget | null>(null);
  const saveToastTimerRef = useRef<number | null>(null);
  const projectMenuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!hasRenamedProject) {
      setProjectName(COPY[lang].studio.defaultProject);
    }
  }, [lang, hasRenamedProject]);

  useEffect(() => {
    return () => {
      if (saveToastTimerRef.current !== null) {
        window.clearTimeout(saveToastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!activeTopMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        projectMenuContainerRef.current &&
        !projectMenuContainerRef.current.contains(e.target as Node)
      ) {
        setActiveTopMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveTopMenu(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeTopMenu]);

  useEffect(() => {
    if (!savePromptModal && !saveAsModal && !openGamesModalOpen && !allAssetsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSavePromptModal(null);
        setSaveAsModal(null);
        setOpenGamesModalOpen(false);
        setAllAssetsOpen(false);
        setAllAssetsPickingTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allAssetsOpen, openGamesModalOpen, saveAsModal, savePromptModal]);

  // Collapsible & drag-resizable Left (Assets) and Right (Play) columns
  // For a brand-new first-time game, Assets panel starts collapsed until Step 1 unlocks Characters!
  const [leftOpen, setLeftOpen] = useState<boolean>(() => {
    if (!initialProject) return false;
    return typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
  });
  const [leftWidth, setLeftWidth] = useState(DEFAULT_LEFT_WIDTH);

  const [rightOpen, setRightOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [rightWidth, setRightWidth] = useState(DEFAULT_RIGHT_WIDTH);
  const [activeSplitter, setActiveSplitter] = useState<'left' | 'right' | null>(null);

  // Asset Library State
  const initialLibraryRef = useRef<ReturnType<typeof createInitialAssetLibrary> | null>(
    null,
  );
  if (!initialLibraryRef.current) {
    initialLibraryRef.current = createInitialAssetLibrary(lang);
  }
  const [assetFolders, setAssetFolders] = useState<AssetSubFolder[]>(() =>
    ensureGameUiDefaultFolders(
      initialProject?.assetFolders ?? initialLibraryRef.current!.folders,
    ),
  );
  const [assetItems, setAssetItems] = useState<AssetItem[]>(
    () => initialProject?.assetItems ?? initialLibraryRef.current!.items,
  );
  const [mediaAssets, setMediaAssets] = useState<MediaAssetEntry[]>(
    () => initialProject?.mediaAssets ?? [],
  );
  const [unlockedCategories] = useState<Record<AssetCategoryId, boolean>>(
    () => initialLibraryRef.current!.unlockedCategories,
  );
  const [stageFocus, setStageFocus] = useState<{ nodeId: string; nonce: number } | null>(null);
  const [stageAssetPick, setStageAssetPick] = useState<'picking' | { assetId: string } | null>(null);
  const [stageAssetDraft, setStageAssetDraft] = useState<{ asset: AssetItem; sceneId: string; placementId: string; error?: string } | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [assetEditorTab, setAssetEditorTab] = useState<'looks' | 'properties'>('looks');
  const [highlightPropertyId, setHighlightPropertyId] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<AiPlacedNotice | null>(null);

  // Progressive unlock flags: Properties tab follows the same gating architecture as Audio
  // (hidden when false; defaulted to true in this test build so it is immediately inspectable).
  const [propertiesUnlocked] = useState<boolean>(true);
  // Visual Effects starts overall locked (empty) and unlocks specific effects progressively by board intent.
  const [unlockedVisualEffects, setUnlockedVisualEffects] = useState<VisualEffectType[]>(
    () => initialProject?.unlockedVisualEffects ?? [],
  );

  // Test preview preset: unlock a representative subset on the starter Cat card so both
  // unlocked effects, locked items in the picker, and overall-locked cards can be tested side by side.
  const testCatUnlockedEffects = useMemo<VisualEffectType[]>(
    () => [
      'opacity',
      'brightness',
      'saturation',
      'blur',
      'pixelate',
      'glow',
      'shadow',
      'fade',
      'shake',
    ],
    [],
  );

  // Unified Global State Variables & Live Play Mode Sandbox Override Map
  const [globalVariables, setGlobalVariables] = useState<StateVariable[]>(
    () => initialProject?.globalVariables ?? [],
  );
  const [playValues, setPlayValues] = useState<Record<string, StateVariableValue>>({});
  const [playValueEdit, setPlayValueEdit] = useState<{ variableId?: string; value?: StateVariableValue }>();
  const [stateManagerOpen, setStateManagerOpen] = useState(false);
  const [boardFocusTarget, setBoardFocusTarget] = useState<(Omit<StageBoardTarget, 'stage'> & { nonce: number }) | null>(null);
  const [stageBoardSelection, setStageBoardSelection] = useState<StageBoardSelection>();

  // Design Board State — starts completely blank (from 0) unless loaded from SavedGameProject
  const [nodes, setNodes] = useState<BoardNode[]>(
    () => initialProject?.nodes ?? [...INITIAL_NODES],
  );
  const [edges, setEdges] = useState<BoardEdge[]>(
    () => initialProject?.edges ?? [...INITIAL_EDGES],
  );
  const [comboFrames, setComboFrames] = useState<BoardComboFrame[]>(
    () => initialProject?.comboFrames ?? [],
  );

  const [stageHistory, dispatchStageHistory] = useReducer(stageHistoryReducer, initialProject?.scenes, initial => createStageHistory(
    initial?.length ? initial : [createScene(lang === 'zh' ? '第一关' : 'Level 1', lang === 'zh' ? '玩家出生点' : 'Player spawn')],
  ));
  const sceneDrafts = stageHistory.scenes;
  const setSceneDrafts = useCallback((sceneId: string, update: StageSceneUpdate, group?: symbol) => {
    dispatchStageHistory({ type: 'edit', sceneId, update, group });
    setIsDirty(true);
  }, []);
  const retainStageAnchors = useCallback((projected: Scene[]) => {
    dispatchStageHistory({ type: 'retain-anchors', projected });
  }, []);
  const stageBoardContext = useMemo(() => {
    const target = stageBoardSelection;
    if (!target) return undefined;
    const scene = projectBoardScenes(sceneDrafts, nodes, assetItems).find(item => item.id === target.sceneId);
    const placement = scene?.placements.find(item => item.id === target.placementId);
    if (!placement) return undefined;
    const asset = assetItems.find(item => item.id === placement.assetId);
    const inspected = target.trialParameters ? { ...placement, parameters: target.trialParameters } : placement;
    return {
      name: placement.name,
      trial: Boolean(target.trial),
      parameters: exposedParameters(nodes, placement).map(parameter => ({
        id: parameter.id, name: parameter.name, ...resolveStageParameter(parameter, inspected, asset),
      })),
    };
  }, [assetItems, stageBoardSelection, nodes, sceneDrafts]);
  const [placementCounts, setPlacementCounts] = useState<Record<string, number>>({});
  const importInput = useRef<HTMLInputElement>(null);
  const [projectError, setProjectError] = useState('');
  useEffect(() => { void refreshSavedProjects().then(setSavedProjects).catch(() => {}); }, []);

  const scopedVariables = useMemo(
    () => collectAllScopedVariables(globalVariables, assetItems, playValues, nodes, lang),
    [assetItems, globalVariables, lang, nodes, playValues],
  );
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const edgesRef = useRef(edges);
  edgesRef.current = edges;
  const comboFramesRef = useRef(comboFrames);
  comboFramesRef.current = comboFrames;
  const assetFoldersRef = useRef(assetFolders);
  assetFoldersRef.current = assetFolders;
  const assetItemsRef = useRef(assetItems);
  assetItemsRef.current = assetItems;
  const mediaAssetsRef = useRef(mediaAssets);
  mediaAssetsRef.current = mediaAssets;
  const globalVariablesRef = useRef(globalVariables);
  globalVariablesRef.current = globalVariables;
  const unlockedVisualEffectsRef = useRef(unlockedVisualEffects);
  unlockedVisualEffectsRef.current = unlockedVisualEffects;

  const historyPastRef = useRef<BoardHistorySnapshot[]>([]);
  const historyFutureRef = useRef<BoardHistorySnapshot[]>([]);
  const lastSnapshotRef = useRef<BoardHistorySnapshot>({
    nodes,
    edges,
    comboFrames,
    assetFolders,
    assetItems,
    mediaAssets,
    globalVariables,
    unlockedVisualEffects,
  });
  const lastCommitMetaRef = useRef<{ tag?: string; time: number }>({ time: 0 });
  const [historyButtons, setHistoryButtons] = useState({ canUndo: false, canRedo: false });

  const syncHistoryButtons = useCallback(() => {
    setHistoryButtons({
      canUndo: historyPastRef.current.length > 0,
      canRedo: historyFutureRef.current.length > 0,
    });
  }, []);

  const recordHistorySnapshot = useCallback(
    (partial: Partial<BoardHistorySnapshot>, coalesceTag?: string) => {
      const next: BoardHistorySnapshot = {
        nodes: partial.nodes ?? nodesRef.current,
        edges: partial.edges ?? edgesRef.current,
        comboFrames: partial.comboFrames ?? comboFramesRef.current,
        assetFolders: partial.assetFolders ?? assetFoldersRef.current,
        assetItems: partial.assetItems ?? assetItemsRef.current,
        mediaAssets: partial.mediaAssets ?? mediaAssetsRef.current,
        globalVariables: partial.globalVariables ?? globalVariablesRef.current,
        unlockedVisualEffects:
          partial.unlockedVisualEffects ?? unlockedVisualEffectsRef.current,
      };
      const prev = lastSnapshotRef.current;
      if (
        next.nodes === prev.nodes &&
        next.edges === prev.edges &&
        next.comboFrames === prev.comboFrames &&
        next.assetFolders === prev.assetFolders &&
        next.assetItems === prev.assetItems &&
        next.mediaAssets === prev.mediaAssets &&
        next.globalVariables === prev.globalVariables &&
        next.unlockedVisualEffects === prev.unlockedVisualEffects
      ) {
        return;
      }

      const now = Date.now();
      const canCoalesce =
        Boolean(coalesceTag) &&
        lastCommitMetaRef.current.tag === coalesceTag &&
        now - lastCommitMetaRef.current.time < 700;

      if (!canCoalesce) {
        const nextPast = [...historyPastRef.current, prev];
        if (nextPast.length > MAX_HISTORY_STEPS) {
          nextPast.splice(0, nextPast.length - MAX_HISTORY_STEPS);
        }
        historyPastRef.current = nextPast;
        historyFutureRef.current = [];
      }
      lastSnapshotRef.current = next;
      lastCommitMetaRef.current = { tag: coalesceTag, time: now };
      syncHistoryButtons();
      setIsDirty(true);
    },
    [syncHistoryButtons],
  );

  const resetHistory = useCallback(
    (snapshot: BoardHistorySnapshot) => {
      historyPastRef.current = [];
      historyFutureRef.current = [];
      lastSnapshotRef.current = snapshot;
      lastCommitMetaRef.current = { time: 0 };
      syncHistoryButtons();
      setIsDirty(false);
    },
    [syncHistoryButtons],
  );

  const applyHistorySnapshot = useCallback(
    (snapshot: BoardHistorySnapshot) => {
      nodesRef.current = snapshot.nodes;
      edgesRef.current = snapshot.edges;
      comboFramesRef.current = snapshot.comboFrames;
      assetFoldersRef.current = snapshot.assetFolders;
      assetItemsRef.current = snapshot.assetItems;
      mediaAssetsRef.current = snapshot.mediaAssets;
      globalVariablesRef.current = snapshot.globalVariables;
      unlockedVisualEffectsRef.current = snapshot.unlockedVisualEffects;

      setNodes(snapshot.nodes);
      setEdges(snapshot.edges);
      setComboFrames(snapshot.comboFrames);
      setAssetFolders(snapshot.assetFolders);
      setAssetItems(snapshot.assetItems);
      setMediaAssets(snapshot.mediaAssets);
      setGlobalVariables(snapshot.globalVariables);
      setUnlockedVisualEffects(snapshot.unlockedVisualEffects);
      setSelectedNodeId((prev) =>
        prev && snapshot.nodes.some((n) => n.id === prev) ? prev : null,
      );
      lastSnapshotRef.current = snapshot;
      lastCommitMetaRef.current = { time: 0 };
      syncHistoryButtons();
      setIsDirty(true);
    },
    [syncHistoryButtons],
  );

  const handleUndo = useCallback(() => {
    if (historyPastRef.current.length === 0) return;
    const past = historyPastRef.current;
    const target = past[past.length - 1];
    historyPastRef.current = past.slice(0, -1);
    historyFutureRef.current = [...historyFutureRef.current, lastSnapshotRef.current];
    applyHistorySnapshot(target);
  }, [applyHistorySnapshot]);

  const handleRedo = useCallback(() => {
    if (historyFutureRef.current.length === 0) return;
    const future = historyFutureRef.current;
    const target = future[future.length - 1];
    historyFutureRef.current = future.slice(0, -1);
    historyPastRef.current = [...historyPastRef.current, lastSnapshotRef.current];
    applyHistorySnapshot(target);
  }, [applyHistorySnapshot]);

  const commitBoardState = useCallback(
    (
      nextNodes: BoardNode[],
      nextEdges: BoardEdge[],
      syncSourceNodeId?: string | null,
      options?: { recordHistory?: boolean; coalesceTag?: string },
    ) => {
      let finalNodes = nextNodes;
      let finalEdges = nextEdges;
      if (syncSourceNodeId) {
        const ownerGroupId = findOwningSharedGroupId(syncSourceNodeId, finalNodes);
        if (ownerGroupId) {
          const synced = propagateGroupDefinitionFrom(
            ownerGroupId,
            finalNodes,
            finalEdges,
          );
          finalNodes = synced.nodes;
          finalEdges = synced.edges;
        }
      }
      nodesRef.current = finalNodes;
      edgesRef.current = finalEdges;
      setNodes(finalNodes);
      setEdges(finalEdges);
      if (options?.recordHistory !== false) {
        recordHistorySnapshot(
          { nodes: finalNodes, edges: finalEdges },
          options?.coalesceTag,
        );
      }
    },
    [recordHistorySnapshot],
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [autoFocusNodeId, setAutoFocusNodeId] = useState<string | null>(null);

  // Cumulatively unlock specific Visual Effects when student cards or edges express that visual intent
  useEffect(() => {
    const texts: string[] = [];
    for (const node of nodes) {
      if (node.note) texts.push(node.note);
    }
    for (const edge of edges) {
      if (edge.condition) texts.push(edge.condition);
    }
    const detected = detectUnlockedVisualEffectsFromText(texts);
    if (detected.length === 0) return;
    setUnlockedVisualEffects((prev) => {
      const existing = new Set(prev);
      const added = detected.filter((type) => !existing.has(type));
      if (added.length === 0) return prev;
      const next = [...prev, ...added];
      unlockedVisualEffectsRef.current = next;
      lastSnapshotRef.current = {
        ...lastSnapshotRef.current,
        unlockedVisualEffects: next,
      };
      return next;
    });
  }, [nodes, edges]);

  // Contextual Step-by-Step Floating Guidance (persists per-project tutorial progress)
  const initialGuidance: GuidanceProgressState = (() => {
    if (initialProject?.guidanceProgress) {
      const gp = initialProject.guidanceProgress;
      const phase = normalizeGuidancePhase(gp.phase);
      return {
        ...gp,
        phase,
        completed: Boolean(gp.completed || phase === 'done'),
        dismissed: Boolean(gp.dismissed && phase !== 'done'),
      };
    }
    if (
      initialProject &&
      (initialProject.nodes.length > 0 || (initialProject.assetItems?.length ?? 0) > 0)
    ) {
      return { phase: 'done', completed: true, dismissed: false };
    }
    return { phase: 'ask-hero', completed: false, dismissed: false };
  })();

  const [guidancePhase, setGuidancePhase] = useState<GuidancePhase>(initialGuidance.phase);
  const [guidanceDismissed, setGuidanceDismissed] = useState<boolean>(
    Boolean(initialGuidance.dismissed),
  );
  const [guidanceCompleted, setGuidanceCompleted] = useState<boolean>(
    Boolean(initialGuidance.completed),
  );
  const [guidedHeroAssetId, setGuidedHeroAssetId] = useState<string | null>(
    initialGuidance.heroAssetId ?? null,
  );
  const [guidedObjectAssetId, setGuidedObjectAssetId] = useState<string | null>(
    initialGuidance.objectAssetId ?? null,
  );
  const [guidedActionChoice, setGuidedActionChoice] = useState<GuidanceActionChoice | null>(
    initialGuidance.actionChoice ?? null,
  );
  const [guidedChallengeChoice, setGuidedChallengeChoice] =
    useState<GuidanceChallengeChoice | null>(initialGuidance.challengeChoice ?? null);
  const [guidedActionNodeId, setGuidedActionNodeId] = useState<string | null>(
    initialGuidance.actionNodeId ?? null,
  );
  const [guidedChallengeNodeId, setGuidedChallengeNodeId] = useState<string | null>(
    initialGuidance.challengeNodeId ?? null,
  );
  const [guidedOutcomeNodeId, setGuidedOutcomeNodeId] = useState<string | null>(
    initialGuidance.outcomeNodeId ?? null,
  );
  const [guidedOutcomeEdgeId, setGuidedOutcomeEdgeId] = useState<string | null>(
    initialGuidance.outcomeEdgeId ?? null,
  );
  const [guidedOutcomeDimension, setGuidedOutcomeDimension] =
    useState<GuidanceOutcomeDimension | null>(initialGuidance.outcomeDimension ?? null);
  const [guidedScoreInitial, setGuidedScoreInitial] = useState(
    initialGuidance.scoreInitial ?? 0,
  );
  const [guidedScoreDelta, setGuidedScoreDelta] = useState(
    initialGuidance.scoreDelta ?? 10,
  );
  const [guidedOutcomeTriggerCount, setGuidedOutcomeTriggerCount] = useState(0);
  const [gameFeeling, setGameFeeling] = useState<string>(
    () => initialProject?.gameFeeling ?? '',
  );
  const gameFeelingRef = useRef(gameFeeling);
  gameFeelingRef.current = gameFeeling;
  const [studioPlayMode, setStudioPlayMode] = useState<'preview' | 'playing' | 'paused'>('preview');
  const [stopPlayNonce, setStopPlayNonce] = useState(0);
  const [guidedPlayActionCount, setGuidedPlayActionCount] = useState(0);
  const GUIDANCE_PLAY_TARGET_COUNT = 3;
  const guidancePhaseRef = useRef(guidancePhase);
  guidancePhaseRef.current = guidancePhase;
  const guidanceDismissedRef = useRef(guidanceDismissed);
  guidanceDismissedRef.current = guidanceDismissed;
  const guidanceProgressSnapshot: GuidanceProgressState = useMemo(
    () => ({
      phase: guidancePhase,
      dismissed: guidanceDismissed,
      completed: guidanceCompleted,
      heroAssetId: guidedHeroAssetId,
      objectAssetId: guidedObjectAssetId,
      actionChoice: guidedActionChoice,
      challengeChoice: guidedChallengeChoice,
      actionNodeId: guidedActionNodeId,
      challengeNodeId: guidedChallengeNodeId,
      outcomeNodeId: guidedOutcomeNodeId,
      outcomeEdgeId: guidedOutcomeEdgeId,
      outcomeDimension: guidedOutcomeDimension,
      scoreInitial: guidedScoreInitial,
      scoreDelta: guidedScoreDelta,
    }),
    [
      guidancePhase,
      guidanceDismissed,
      guidanceCompleted,
      guidedHeroAssetId,
      guidedObjectAssetId,
      guidedActionChoice,
      guidedChallengeChoice,
      guidedActionNodeId,
      guidedChallengeNodeId,
      guidedOutcomeNodeId,
      guidedOutcomeEdgeId,
      guidedOutcomeDimension,
      guidedScoreInitial,
      guidedScoreDelta,
    ],
  );
  const guidanceProgressRef = useRef<GuidanceProgressState>(guidanceProgressSnapshot);
  guidanceProgressRef.current = guidanceProgressSnapshot;
  const isGuidanceActive = !guidanceDismissed && guidancePhase !== 'done';
  const guidanceCelebrateTimerRef = useRef<number | null>(null);

  const handleLiveActionExecuted = useCallback((_actionNodeId: string) => {
    if (guidanceDismissedRef.current) return;
    const p = guidancePhaseRef.current;
    if (p === 'play-try') {
      setGuidedPlayActionCount((prev) => {
        const next = prev + 1;
        if (next >= GUIDANCE_PLAY_TARGET_COUNT && guidanceCelebrateTimerRef.current === null) {
          guidanceCelebrateTimerRef.current = window.setTimeout(() => {
            guidanceCelebrateTimerRef.current = null;
            if (guidancePhaseRef.current === 'play-try') {
              setGuidancePhase('play-celebrate');
            }
          }, 380);
        }
        return next;
      });
      return;
    }
    if (p === 'play-test-connected') {
      setGuidedPlayActionCount((prev) => {
        const next = prev + 1;
        if (next >= GUIDANCE_PLAY_TARGET_COUNT && guidanceCelebrateTimerRef.current === null) {
          guidanceCelebrateTimerRef.current = window.setTimeout(() => {
            guidanceCelebrateTimerRef.current = null;
            if (guidancePhaseRef.current === 'play-test-connected') {
              setGuidancePhase('play-connected-worked');
            }
          }, 450);
        }
        return next;
      });
      return;
    }
    if (p === 'play-test-unconditional') {
      setGuidedPlayActionCount((prev) => {
        const next = prev + 1;
        if (next >= GUIDANCE_PLAY_TARGET_COUNT && guidanceCelebrateTimerRef.current === null) {
          guidanceCelebrateTimerRef.current = window.setTimeout(() => {
            guidanceCelebrateTimerRef.current = null;
            if (guidancePhaseRef.current === 'play-test-unconditional') {
              setGuidancePhase('discover-need-condition');
            }
          }, 550);
        }
        return next;
      });
    }
  }, []);

  const handleOutcomeExecuted = useCallback((outcomeNodeId: string) => {
    if (guidanceDismissedRef.current || guidancePhaseRef.current !== 'play-test-final') return;
    if (guidedOutcomeNodeId && outcomeNodeId !== guidedOutcomeNodeId) return;
    setGuidedOutcomeTriggerCount((prev) => {
      const next = prev + 1;
      if (next >= GUIDANCE_PLAY_TARGET_COUNT && guidanceCelebrateTimerRef.current === null) {
        guidanceCelebrateTimerRef.current = window.setTimeout(() => {
          guidanceCelebrateTimerRef.current = null;
          if (guidancePhaseRef.current === 'play-test-final') {
            setGuidancePhase('loop-complete');
          }
        }, 650);
      }
      return next;
    });
  }, [guidedOutcomeNodeId]);

  // Step 6: During 'play-test-disconnected', require Play + 3 presses of the action key (even though hero is unlinked!)
  useEffect(() => {
    if (!isGuidanceActive || guidancePhase !== 'play-test-disconnected' || studioPlayMode !== 'playing') return;
    const guidedNode = guidedActionNodeId
      ? nodesRef.current.find((n) => n.id === guidedActionNodeId)
      : null;
    const rawKey = (
      guidedNode?.fields.keyBinding ||
      (guidedActionChoice === 'move'
        ? 'ArrowLeft/ArrowRight'
        : guidedActionChoice === 'fire'
          ? 'F'
          : 'Space')
    )
      .trim()
      .toLowerCase();

    const matchesGuidedKey = (e: KeyboardEvent): boolean => {
      if (rawKey === 'space' || rawKey === ' ') return e.code === 'Space';
      if (rawKey === 'arrowleft/arrowright' || rawKey === 'left/right') {
        return e.code === 'ArrowLeft' || e.code === 'ArrowRight';
      }
      if (rawKey === 'arrowleft') return e.code === 'ArrowLeft';
      if (rawKey === 'arrowright') return e.code === 'ArrowRight';
      if (rawKey === 'arrowup') return e.code === 'ArrowUp';
      if (rawKey === 'arrowdown') return e.code === 'ArrowDown';
      return e.key.toLowerCase() === rawKey || e.code.toLowerCase() === `key${rawKey}`;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const activeTag = (document.activeElement?.tagName ?? '').toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') return;
      if (!matchesGuidedKey(e)) return;
      setGuidedPlayActionCount((prev) => {
        const next = prev + 1;
        if (next >= GUIDANCE_PLAY_TARGET_COUNT && guidanceCelebrateTimerRef.current === null) {
          guidanceCelebrateTimerRef.current = window.setTimeout(() => {
            guidanceCelebrateTimerRef.current = null;
            if (guidancePhaseRef.current === 'play-test-disconnected') {
              setGuidancePhase('play-discover-disconnect');
            }
          }, 450);
        }
        return next;
      });
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isGuidanceActive, guidancePhase, studioPlayMode, guidedActionNodeId, guidedActionChoice]);

  // Step 7A: Auto-advance as soon as user connects Action <-> Challenge
  useEffect(() => {
    if (!isGuidanceActive || guidancePhase !== 'connect-action-challenge') return;
    if (!guidedActionNodeId || !guidedChallengeNodeId) return;
    const hasLink = edges.some(
      (e) =>
        (e.fromId === guidedActionNodeId && e.toId === guidedChallengeNodeId) ||
        (e.fromId === guidedChallengeNodeId && e.toId === guidedActionNodeId),
    );
    if (hasLink) {
      setGuidedPlayActionCount(0);
      setStopPlayNonce((n) => n + 1);
      setRightOpen(true);
      setGuidancePhase('play-test-connected');
    }
  }, [edges, isGuidanceActive, guidancePhase, guidedActionNodeId, guidedChallengeNodeId]);

  // Step 8D: Auto-advance as soon as user connects Challenge/Action -> Outcome (prefer Challenge -> Outcome)
  useEffect(() => {
    if (!isGuidanceActive || guidancePhase !== 'connect-outcome') return;
    if (!guidedOutcomeNodeId) return;
    const linkedEdge =
      edges.find(
        (e) => e.toId === guidedOutcomeNodeId && e.fromId === guidedChallengeNodeId,
      ) ??
      edges.find(
        (e) => e.toId === guidedOutcomeNodeId && e.fromId === guidedActionNodeId,
      );
    if (linkedEdge) {
      setGuidedOutcomeEdgeId(linkedEdge.id);
      setBoardFocusTarget({ edgeId: linkedEdge.id, nonce: Date.now() });
      setGuidancePhase('edge-type-tip');
    }
  }, [edges, isGuidanceActive, guidancePhase, guidedActionNodeId, guidedChallengeNodeId, guidedOutcomeNodeId]);

  // Keep guidedOutcomeEdgeId synced if user deletes & redraws the Outcome arrow during Step 8
  useEffect(() => {
    if (!guidedOutcomeNodeId) return;
    if (guidedOutcomeEdgeId && edges.some((e) => e.id === guidedOutcomeEdgeId)) return;
    const replacement =
      edges.find(
        (e) => e.toId === guidedOutcomeNodeId && e.fromId === guidedChallengeNodeId,
      ) ??
      edges.find(
        (e) => e.toId === guidedOutcomeNodeId && e.fromId === guidedActionNodeId,
      );
    if (replacement) {
      setGuidedOutcomeEdgeId(replacement.id);
    }
  }, [edges, guidedActionNodeId, guidedChallengeNodeId, guidedOutcomeEdgeId, guidedOutcomeNodeId]);

  // Step 8F: During 'play-test-unconditional', when Outcome is connected from Challenge (no condition),
  // it fires on Wave 1 (t=0s) and Wave 2 (t=2.5s) automatically — give ~3.4s so student sees both trigger, then show Aha! card
  useEffect(() => {
    if (!isGuidanceActive || guidancePhase !== 'play-test-unconditional' || studioPlayMode !== 'playing') return;
    const outcomeEdge =
      (guidedOutcomeEdgeId ? edges.find((e) => e.id === guidedOutcomeEdgeId) : undefined) ??
      (guidedOutcomeNodeId
        ? edges.find((e) => e.toId === guidedOutcomeNodeId && e.fromId === guidedChallengeNodeId) ??
          edges.find((e) => e.toId === guidedOutcomeNodeId)
        : undefined);
    if (!outcomeEdge || outcomeEdge.fromId !== guidedChallengeNodeId) return;
    const timer = window.setTimeout(() => {
      if (!guidanceDismissedRef.current && guidancePhaseRef.current === 'play-test-unconditional') {
        setGuidancePhase('discover-need-condition');
      }
    }, 3400);
    return () => window.clearTimeout(timer);
  }, [edges, isGuidanceActive, guidancePhase, guidedChallengeNodeId, guidedOutcomeEdgeId, guidedOutcomeNodeId, studioPlayMode]);

  // Step 8H: Auto-advance as soon as user adds a condition onto the Outcome arrow
  useEffect(() => {
    if (!isGuidanceActive || guidancePhase !== 'add-edge-condition') return;
    if (!guidedOutcomeNodeId) return;
    const outcomeEdge =
      (guidedOutcomeEdgeId ? edges.find((e) => e.id === guidedOutcomeEdgeId) : undefined) ??
      edges.find(
        (e) =>
          e.toId === guidedOutcomeNodeId &&
          (e.fromId === guidedActionNodeId || e.fromId === guidedChallengeNodeId),
      );
    if (!outcomeEdge) return;
    const hasCond =
      Boolean(outcomeEdge.condition?.trim()) ||
      Boolean(outcomeEdge.conditionGroup && outcomeEdge.conditionGroup.clauses.length > 0);
    if (hasCond) {
      setGuidedOutcomeEdgeId(outcomeEdge.id);
      setRightOpen(true);
      setGuidedOutcomeTriggerCount(0);
      setGuidedPlayActionCount(0);
      setStopPlayNonce((n) => n + 1);
      setGuidancePhase('play-test-final');
    }
  }, [
    edges,
    isGuidanceActive,
    guidancePhase,
    guidedActionNodeId,
    guidedChallengeNodeId,
    guidedOutcomeEdgeId,
    guidedOutcomeNodeId,
  ]);

  const handleSelectGuidanceHero = useCallback(
    (presetId: GuidanceHeroPresetId) => {
      const hero = createGuidanceCharacterAsset(presetId, lang);
      const nextItems = [hero, ...assetItemsRef.current];
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetItems: nextItems });
      setGuidedHeroAssetId(hero.id);
      setLeftOpen(true);
      setSelectedAssetId(hero.id);
      setAssetEditorTab('looks');
      setStateManagerOpen(false);
      setGuidancePhase('name-hero');
    },
    [lang, recordHistorySnapshot],
  );

  const handleRenameGuidedHero = useCallback(
    (nextName: string) => {
      if (!guidedHeroAssetId) return;
      const nextItems = assetItemsRef.current.map((item) =>
        item.id === guidedHeroAssetId ? { ...item, name: nextName } : item,
      );
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetItems: nextItems }, `asset-name:${guidedHeroAssetId}`);
    },
    [guidedHeroAssetId, recordHistorySnapshot],
  );

  const handleSelectGuidanceObject = useCallback(
    (presetId: GuidanceObjectPresetId) => {
      const obj = createGuidanceObjectAsset(presetId, lang);
      const nextItems = [obj, ...assetItemsRef.current];
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetItems: nextItems });
      setGuidedObjectAssetId(obj.id);
      setLeftOpen(true);
      setSelectedAssetId(obj.id);
      setAssetEditorTab('looks');
      setStateManagerOpen(false);
      setGuidancePhase('name-object');
    },
    [lang, recordHistorySnapshot],
  );

  const handleRenameGuidedObject = useCallback(
    (nextName: string) => {
      if (!guidedObjectAssetId) return;
      const nextItems = assetItemsRef.current.map((item) =>
        item.id === guidedObjectAssetId ? { ...item, name: nextName } : item,
      );
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetItems: nextItems }, `asset-name:${guidedObjectAssetId}`);
    },
    [guidedObjectAssetId, recordHistorySnapshot],
  );

  const handleSelectGuidanceAction = useCallback(
    (actionChoice: GuidanceActionChoice) => {
      const hero = guidedHeroAssetId
        ? assetItemsRef.current.find((a) => a.id === guidedHeroAssetId) ?? null
        : assetItemsRef.current.find((a) => a.categoryId === 'characters') ?? null;

      const moveWord =
        actionChoice === 'jump'
          ? lang === 'zh'
            ? '跳跃'
            : 'Jump'
          : actionChoice === 'move'
            ? lang === 'zh'
              ? '移动'
              : 'Move'
            : lang === 'zh'
              ? '发射'
              : 'Fire';

      const behaviorDefaults = buildActionBehaviorDefaults(actionChoice, moveWord, lang);
      const defaultInput =
        actionChoice === 'jump'
          ? 'Space'
          : actionChoice === 'move'
            ? 'ArrowLeft/ArrowRight'
            : 'F';
      const defaultDirection =
        actionChoice === 'move'
          ? lang === 'zh'
            ? '来回'
            : 'back and forth'
          : behaviorDefaults.defaultDirection;
      const defaultCtrl = {
        device: 'keyboard' as const,
        input: defaultInput,
        interactionType: 'press' as const,
      };
      const promptInput = {
        mode: 'template' as const,
        actorAssetId: hero?.id,
        actorName: hero?.name ?? '',
        playerAction: moveWord,
      };
      const composedNote = composeNoteFromPromptInput('action', promptInput, lang);
      const id = `n-action-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

      const newNode: BoardNode = {
        id,
        kind: 'action',
        parentId: null,
        title: '',
        note: composedNote,
        assetId: hero?.id,
        assetIds: hero ? [hero.id] : [],
        promptInput,
        fields: {
          actionCategory: 'character-behavior',
          showCharacterAsset: true,
          actionMechanic: actionKindToMechanic(actionChoice),
          actionControl: defaultCtrl,
          keyBinding: defaultInput,
          actionBehavior: {
            action: moveWord,
            direction: defaultDirection,
            parameters: behaviorDefaults.params,
            enabled: true,
          },
          relatedParameters: behaviorDefaults.params,
        },
        manualFields: [],
        x: 240,
        y: 190,
      };

      commitBoardState([...nodesRef.current, newNode], edgesRef.current);
      setGuidedActionChoice(actionChoice);
      setGuidedActionNodeId(id);
      setSelectedAssetId(null);
      setSelectedNodeId(id);
      setAutoFocusNodeId(null);
      setBoardFocusTarget({ nodeId: id, nonce: Date.now() });
      setChecklist((c) => ({ ...c, addedFirstCard: true }));
      setRightOpen(true);
      setGuidancePhase('play-intro');
    },
    [commitBoardState, guidedHeroAssetId, lang],
  );

  const handleSelectGuidanceChallenge = useCallback(
    (choice: GuidanceChallengeChoice) => {
      const obj = guidedObjectAssetId
        ? assetItemsRef.current.find((a) => a.id === guidedObjectAssetId) ?? null
        : assetItemsRef.current.find((a) => a.categoryId === 'objects') ?? null;

      const actionWord =
        choice === 'move'
          ? lang === 'zh'
            ? '移动'
            : 'move'
          : choice === 'bounce'
            ? lang === 'zh'
              ? '弹跳'
              : 'bounce'
            : lang === 'zh'
              ? '掉落'
              : 'fall';
      const directionWord =
        choice === 'fall'
          ? lang === 'zh'
            ? '向下'
            : 'downward'
          : lang === 'zh'
            ? '向左'
            : 'left';

      const behDefaults = buildChallengeBehaviorDefaults(choice, actionWord, lang);
      const behaviorItem = {
        id: createChallengeBehaviorId(),
        mode: 'template' as const,
        action: actionWord,
        direction: directionWord,
        parameters: behDefaults.params,
        enabled: true,
      };
      const promptInput = {
        mode: 'template' as const,
        challengeTemplate: 'obstacle-action' as const,
        obstacleAssetId: obj?.id,
        obstacle: obj?.name ?? (lang === 'zh' ? '物体' : 'Object'),
        obstacleAction: lang === 'zh' ? `${directionWord}${actionWord}` : `${actionWord} ${directionWord}`,
      };
      const composedNote = composeNoteFromPromptInput('challenge', promptInput, lang);
      const actionNode = guidedActionNodeId
        ? nodesRef.current.find((n) => n.id === guidedActionNodeId)
        : null;
      const baseX = actionNode ? actionNode.x + 340 : 560;
      const baseY = actionNode ? actionNode.y : 190;
      const id = `n-challenge-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

      const spawning = {
        ...createDefaultChallengeSpawning(),
        frequency: 'interval' as const,
        intervalSec: 2.5,
        spawnCount: 1,
        maxAlive: 3,
      };

      const newNode: BoardNode = {
        id,
        kind: 'challenge',
        guidedChallenge: true,
        parentId: null,
        title: '',
        note: composedNote,
        assetId: obj?.id,
        assetIds: obj ? [obj.id] : [],
        promptInput,
        fields: {
          relatedBehaviors: [behaviorItem],
          relatedBehavior: behaviorItem,
          relatedParameters: behDefaults.params,
          challengeSpawning: spawning,
        },
        manualFields: [],
        x: baseX,
        y: baseY,
      };

      commitBoardState([...nodesRef.current, newNode], edgesRef.current);
      setGuidedChallengeChoice(choice);
      setGuidedChallengeNodeId(id);
      setSelectedAssetId(null);
      setSelectedNodeId(id);
      setAutoFocusNodeId(null);
      setBoardFocusTarget({ nodeId: id, nonce: Date.now() });
      setGuidedPlayActionCount(0);
      setStopPlayNonce((n) => n + 1);
      setRightOpen(true);
      setGuidancePhase('play-test-disconnected');
    },
    [commitBoardState, guidedActionNodeId, guidedObjectAssetId, lang],
  );

  const handleSubmitGuidedScoreProperty = useCallback(
    (initialValue: number) => {
      const cleanVal = Number.isFinite(initialValue) ? initialValue : 0;
      setGuidedScoreInitial(cleanVal);
      const existing = globalVariablesRef.current.find(
        (v) => v.type === 'number' && /^(score|分数)$/i.test(v.name.trim()),
      );
      if (existing) {
        const updatedVar: StateVariable = { ...existing, initialValue: cleanVal };
        const nextVars = globalVariablesRef.current.map((v) =>
          v.id === existing.id ? updatedVar : v,
        );
        globalVariablesRef.current = nextVars;
        setGlobalVariables(nextVars);
        recordHistorySnapshot({ globalVariables: nextVars });
        setPlayValues((prev) => ({ ...prev, [existing.id]: cleanVal }));
      } else {
        const newScoreVar: StateVariable = {
          id: `var-score-${Date.now().toString(36)}`,
          name: 'Score',
          type: 'number',
          initialValue: cleanVal,
          hasMin: false,
          hasMax: false,
        };
        const nextVars = [...globalVariablesRef.current, newScoreVar];
        globalVariablesRef.current = nextVars;
        setGlobalVariables(nextVars);
        recordHistorySnapshot({ globalVariables: nextVars });
        setPlayValues((prev) => ({ ...prev, [newScoreVar.id]: cleanVal }));
      }
      setSelectedAssetId(null);
      setStateManagerOpen(false);
      setGuidancePhase('ask-outcome-detail');
    },
    [recordHistorySnapshot],
  );

  const handleSubmitGuidanceOutcome = useCallback(
    (detail: GuidanceOutcomeDetail) => {
      if (detail.kind === 'score') {
        setGuidedScoreDelta(detail.delta);
      }
      const obj = guidedObjectAssetId
        ? assetItemsRef.current.find((a) => a.id === guidedObjectAssetId) ?? null
        : assetItemsRef.current.find((a) => a.categoryId === 'objects') ?? null;
      const challengeNode = guidedChallengeNodeId
        ? nodesRef.current.find((n) => n.id === guidedChallengeNodeId) ?? null
        : null;
      const actionNode = guidedActionNodeId
        ? nodesRef.current.find((n) => n.id === guidedActionNodeId) ?? null
        : null;

      const baseX = challengeNode
        ? challengeNode.x + 340
        : actionNode
          ? actionNode.x + 340
          : 560;
      const baseY = challengeNode ? challengeNode.y : actionNode ? actionNode.y : 190;
      const id = `n-outcome-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

      let promptInput: BoardNode['promptInput'];
      let fields: BoardNode['fields'] = {};
      let manualFields: (keyof CardFieldConfig)[] = [];
      let assetIds: string[] = [];

      if (detail.kind === 'score') {
        let scoreVar = globalVariablesRef.current.find(
          (v) => v.type === 'number' && /^(score|分数)$/i.test(v.name.trim()),
        );
        if (!scoreVar) {
          scoreVar = {
            id: `var-score-${Date.now().toString(36)}`,
            name: 'Score',
            type: 'number',
            initialValue: guidedScoreInitial,
            hasMin: false,
            hasMax: false,
          };
          const nextVars = [...globalVariablesRef.current, scoreVar];
          globalVariablesRef.current = nextVars;
          setGlobalVariables(nextVars);
          recordHistorySnapshot({ globalVariables: nextVars });
          setPlayValues((prev) => ({ ...prev, [scoreVar!.id]: guidedScoreInitial }));
        }
        const signStr = detail.delta >= 0 ? `+${detail.delta}` : `${detail.delta}`;
        const formulaStr =
          detail.delta >= 0
            ? `${scoreVar.name} + ${detail.delta}`
            : `${scoreVar.name} - ${Math.abs(detail.delta)}`;
        promptInput = {
          mode: 'template',
          outcomeCategory: 'property',
          outcomeTargetLabel: scoreVar.name,
          outcomeTargetKind: 'variable',
          outcomeTargetRef: scoreVar.id,
          outcomeChange: signStr,
        };
        fields = {
          relatedProperties: [
            {
              id: `rule-${Date.now().toString(36)}`,
              variableId: scoreVar.id,
              op: 'formula',
              formulaVariableIds: [scoreVar.name],
              formula: formulaStr,
              numberValue: Number(scoreVar.initialValue) || 0,
            },
          ],
        };
        manualFields = ['relatedProperties'];
      } else if (detail.kind === 'visual-effect') {
        const effLabel =
          detail.effect === 'flash'
            ? lang === 'zh'
              ? '闪烁'
              : 'flashes'
            : detail.effect === 'shake'
              ? lang === 'zh'
                ? '抖动'
                : 'shakes'
              : lang === 'zh'
                ? '隐藏'
                : 'hides';
        const effectItem = createDefaultVisualEffect(
          detail.effect === 'hide' ? 'visibility' : detail.effect,
        );
        assetIds = obj ? [obj.id] : [];
        promptInput = {
          mode: 'template',
          outcomeCategory: 'changing',
          outcomeChangingKind: 'appearance',
          outcomeChangingTargetAssetId: obj?.id,
          outcomeChangingTargetLabel: obj?.name ?? (lang === 'zh' ? '物体' : 'Object'),
          outcomeChangingText: effLabel,
        };
        fields = {
          outcomeChangingAssetId: obj?.id,
          outcomeAppearanceMode: 'effects',
          outcomeVisualEffects: [effectItem],
        };
        manualFields = ['outcomeChangingAssetId', 'outcomeAppearanceMode', 'outcomeVisualEffects'];
      } else {
        const firstBeh = challengeNode?.fields.relatedBehaviors?.[0];
        const speedParam = firstBeh?.parameters?.find((p) => /speed|速/i.test(p.name));
        const changeText =
          detail.mode === 'faster'
            ? lang === 'zh'
              ? '速度变快'
              : 'speeds up'
            : detail.mode === 'slower'
              ? lang === 'zh'
                ? '速度变慢'
                : 'slows down'
              : lang === 'zh'
                ? '停止移动'
                : 'stops moving';
        assetIds = obj ? [obj.id] : [];
        promptInput = {
          mode: 'template',
          outcomeCategory: 'changing',
          outcomeChangingKind: 'behavior',
          outcomeChangingTargetAssetId: obj?.id,
          outcomeChangingTargetLabel: obj?.name ?? (lang === 'zh' ? '物体' : 'Object'),
          outcomeBehaviorCardId: challengeNode?.id,
          outcomeBehaviorCardLabel: challengeNode?.note ?? '',
          outcomeBehaviorChangeText: changeText,
        };
        fields = {
          outcomeChangingAssetId: obj?.id,
          outcomeBehaviorChange:
            detail.mode === 'stop'
              ? {
                  mode: 'change',
                  targetCardId: challengeNode?.id,
                  targetBehaviorId: firstBeh?.id,
                  objectDimensions: ['status'],
                  newStatus: false,
                }
              : {
                  mode: 'change',
                  targetCardId: challengeNode?.id,
                  targetBehaviorId: firstBeh?.id,
                  objectDimensions: ['parameters'],
                  newObjectParameters: [
                    {
                      id: speedParam?.id ?? 'auto-speed',
                      name: speedParam?.name ?? (lang === 'zh' ? '速度' : 'Speed'),
                      value: detail.mode === 'faster' ? 9 : 2,
                    },
                  ],
                },
        };
        manualFields = ['outcomeChangingAssetId', 'outcomeBehaviorChange'];
      }

      const composedNote = composeNoteFromPromptInput('outcome', promptInput, lang);
      const newNode: BoardNode = {
        id,
        kind: 'outcome',
        parentId: null,
        title: '',
        note: composedNote,
        assetId: assetIds[0],
        assetIds,
        promptInput,
        fields,
        manualFields,
        x: baseX,
        y: baseY,
      };

      commitBoardState([...nodesRef.current, newNode], edgesRef.current);
      setGuidedOutcomeNodeId(id);
      setSelectedAssetId(null);
      setSelectedNodeId(id);
      setAutoFocusNodeId(null);
      setBoardFocusTarget({ nodeId: id, nonce: Date.now() });
      setGuidancePhase('connect-outcome');
    },
    [
      commitBoardState,
      guidedActionNodeId,
      guidedChallengeNodeId,
      guidedObjectAssetId,
      guidedScoreInitial,
      lang,
      recordHistorySnapshot,
    ],
  );

  const [spotlightStage, setSpotlightStage] = useState<SpotlightStage>('free');
  const [checklist, setChecklist] = useState<OnboardingChecklist>(() =>
    initialProject && initialProject.nodes.length > 0
      ? {
          addedFirstCard: true,
          connectedCards: initialProject.edges.length > 0,
          testedInPlay: true,
        }
      : {
          addedFirstCard: false,
          connectedCards: false,
          testedInPlay: false,
        },
  );

  // Live Play -> Design Board synchronized highlighting
  const [activePlayNodeIds, setActivePlayNodeIds] = useState<string[]>([]);
  const [activePlayEdgeId, setActivePlayEdgeId] = useState<string | null>(null);
  const [activePlayEdgeIds, setActivePlayEdgeIds] = useState<string[]>([]);

  const handleActivePlayChange = useCallback(
    (nodeIds: string[], edgeId: string | null, edgeIds?: string[]) => {
      setActivePlayNodeIds(nodeIds);
      setActivePlayEdgeId(edgeId);
      setActivePlayEdgeIds(
        edgeIds && edgeIds.length > 0 ? edgeIds : edgeId ? [edgeId] : [],
      );
    },
    [],
  );

  const markCardAdded = useCallback(() => {
    setChecklist((prev) => ({ ...prev, addedFirstCard: true }));
    setSpotlightStage((prev) => (prev === 'focus-build' ? 'focus-play' : prev));
    setRightOpen(true);
  }, []);

  const markCardsConnected = useCallback(() => {
    setChecklist((prev) => ({ ...prev, connectedCards: true }));
    setSpotlightStage((prev) => (prev === 'focus-build' ? 'focus-play' : prev));
    setRightOpen(true);
  }, []);

  const handleUserTestedInPlay = useCallback(() => {
    setChecklist((prev) => ({ ...prev, testedInPlay: true }));
    setSpotlightStage('free');
  }, []);

  // Splitter Drag Handlers
  const startResizeLeft = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setActiveSplitter('left');
  };

  const startResizeRight = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setActiveSplitter('right');
  };

  const handleWorkspacePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!activeSplitter) return;
    const rect = workspaceRef.current?.getBoundingClientRect();
    if (!rect) return;
    const minCenterWidth = 280;

    if (activeSplitter === 'left') {
      const occupiedRight = rightOpen ? rightWidth + 6 : 44;
      const availableMaxLeft = Math.max(
        MIN_LEFT_WIDTH,
        rect.width - occupiedRight - 6 - minCenterWidth,
      );
      const next = Math.round(event.clientX - rect.left);
      setLeftWidth(
        Math.max(MIN_LEFT_WIDTH, Math.min(MAX_LEFT_WIDTH, availableMaxLeft, next)),
      );
    } else if (activeSplitter === 'right') {
      const occupiedLeft = leftOpen ? leftWidth + 6 : 44;
      const maxRight = Math.max(360, Math.round(rect.width * 0.56));
      const availableMaxRight = Math.max(
        MIN_RIGHT_WIDTH,
        rect.width - occupiedLeft - 6 - minCenterWidth,
      );
      const next = Math.round(rect.right - event.clientX);
      setRightWidth(
        Math.max(MIN_RIGHT_WIDTH, Math.min(maxRight, availableMaxRight, next)),
      );
    }
  };

  const handleWorkspacePointerUp = () => {
    if (activeSplitter) {
      setActiveSplitter(null);
    }
  };

  // Asset Library Handlers
  const handleCreateSubFolder = useCallback(
    (categoryId: AssetCategoryId, name: string) => {
      const id = `folder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const nextFolders = [...assetFoldersRef.current, { id, categoryId, name }];
      assetFoldersRef.current = nextFolders;
      setAssetFolders(nextFolders);
      recordHistorySnapshot({ assetFolders: nextFolders });
      return id;
    },
    [recordHistorySnapshot],
  );

  const handleRenameSubFolder = useCallback(
    (folderId: string, nextName: string) => {
      const nextFolders = assetFoldersRef.current.map((f) =>
        f.id === folderId ? { ...f, name: nextName } : f,
      );
      assetFoldersRef.current = nextFolders;
      setAssetFolders(nextFolders);
      recordHistorySnapshot({ assetFolders: nextFolders }, `folder:${folderId}`);
    },
    [recordHistorySnapshot],
  );

  const handleDeleteSubFolder = useCallback(
    (folderId: string) => {
      if (assetFoldersRef.current.find((f) => f.id === folderId)?.immutable) return;
      const nextFolders = assetFoldersRef.current.filter((f) => f.id !== folderId);
      const nextItems = assetItemsRef.current.map((item) =>
        item.folderId === folderId ? { ...item, folderId: null } : item,
      );
      assetFoldersRef.current = nextFolders;
      assetItemsRef.current = nextItems;
      setAssetFolders(nextFolders);
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetFolders: nextFolders, assetItems: nextItems });
    },
    [recordHistorySnapshot],
  );

  const handleCreateAsset = useCallback(
    (categoryId: AssetCategoryId, folderId: string | null = null) => {
      const isZh = lang === 'zh';
      const resolvedFolderId =
        folderId ?? (categoryId === 'interface' ? GAME_UI_FOLDER_IDS.panels : null);
      const defaultName =
        categoryId === 'interface'
          ? resolvedFolderId === GAME_UI_FOLDER_IDS.text
            ? isZh
              ? '新文本'
              : 'New Text'
            : resolvedFolderId === GAME_UI_FOLDER_IDS.indicators
              ? isZh
                ? '新指示器'
                : 'New Indicator'
              : resolvedFolderId === GAME_UI_FOLDER_IDS.controls
                ? isZh
                  ? '新控件'
                  : 'New Control'
                : isZh
                  ? '新面板'
                  : 'New Panel'
          : categoryId === 'effects'
            ? isZh
              ? '新特效'
              : 'New Effect'
            : categoryId === 'objects'
              ? isZh
                ? '新物品'
                : 'New Object'
              : categoryId === 'characters'
                ? isZh
                  ? '新角色'
                  : 'New Character'
                : categoryId === 'backgrounds'
                  ? isZh
                    ? '新场景'
                    : 'New Scene'
                  : isZh
                    ? '新素材'
                    : 'New Asset';
      const currentItems = assetItemsRef.current;
      const state = createAssetStateSlot(
        isZh ? '默认' : 'Default',
        defaultName,
        categoryId,
        currentItems.length,
        resolvedFolderId,
      );
      const id = `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const uiMode =
        categoryId === 'interface'
          ? getInterfaceModeForGameUiFolder(resolvedFolderId, 'text')
          : undefined;
      const isPanelsFolder =
        categoryId === 'interface' &&
        (resolvedFolderId === GAME_UI_FOLDER_IDS.panels || !resolvedFolderId);
      const created: AssetItem = {
        id,
        categoryId,
        folderId: resolvedFolderId,
        name: defaultName,
        states: [state],
        activeStateId: state.id,
        interfaceMode: uiMode,
        typography:
          uiMode === 'text' ? createDefaultTypography(defaultName, lang) : undefined,
        indicator:
          uiMode === 'indicator'
            ? createDefaultIndicatorConfig('continuous-bar')
            : undefined,
        contentSlot: isPanelsFolder ? createDefaultPanelContentSlot() : undefined,
      };
      const nextItems = [...currentItems, created];
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      setSelectedAssetId(id);
      recordHistorySnapshot({ assetItems: nextItems });
      return created;
    },
    [lang, recordHistorySnapshot],
  );

  const handleQuickCreateTextAsset = useCallback(
    (forPanelAssetId: string) => {
      const isZh = lang === 'zh';
      const currentItems = assetItemsRef.current;
      const existingTextCount = currentItems.filter(
        (item) =>
          item.categoryId === 'interface' &&
          item.folderId === GAME_UI_FOLDER_IDS.text,
      ).length;
      const name = isZh
        ? `文本样式 ${existingTextCount + 1}`
        : `Text Style ${existingTextCount + 1}`;
      const state = createAssetStateSlot(
        isZh ? '默认' : 'Default',
        name,
        'interface',
        currentItems.length,
        GAME_UI_FOLDER_IDS.text,
      );
      const id = `asset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const created: AssetItem = {
        id,
        categoryId: 'interface',
        folderId: GAME_UI_FOLDER_IDS.text,
        name,
        states: [state],
        activeStateId: state.id,
        interfaceMode: 'text',
        typography: createDefaultTypography(name, lang),
      };
      const nextItems = [
        ...currentItems.map((item) =>
          item.id === forPanelAssetId
            ? {
                ...item,
                contentSlot: {
                  ...(item.contentSlot ?? createDefaultPanelContentSlot()),
                  enabled: true,
                  textAssetId: id,
                },
              }
            : item,
        ),
        created,
      ];
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetItems: nextItems });
    },
    [lang, recordHistorySnapshot],
  );

  const handleUpdateAsset = useCallback(
    (assetId: string, updater: (prev: AssetItem) => AssetItem) => {
      if (stageAssetDraft?.asset.id === assetId) {
        setStageAssetDraft(current => current?.asset.id === assetId ? { ...current, asset: updater(current.asset), error: undefined } : current);
        return;
      }
      const nextItems = assetItemsRef.current.map((item) =>
        item.id === assetId ? updater(item) : item,
      );
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetItems: nextItems }, `asset:${assetId}`);
    },
    [recordHistorySnapshot, stageAssetDraft?.asset.id],
  );

  const handleStartStageAsset = (sceneId: string, placement: Placement) => {
    const source = assetItems.find(asset => asset.id === placement.assetId);
    const node = nodes.find(card => card.id === placement.nodeId && card.kind === 'challenge');
    if (!source || !node) return;
    const baseName = (placement.name.trim() || source.name) + (lang === 'zh' ? '（变体）' : ' Variant');
    let name = baseName;
    let suffix = 2;
    while (assetItems.some(item => item.name.trim().toLowerCase() === name.toLowerCase())) {
      name = baseName + ' ' + suffix++;
    }
    const asset = createStageAssetVariant(source, placement, node, name);
    setStageAssetDraft({ asset, sceneId, placementId: placement.id });
    setLeftOpen(true);
    setStateManagerOpen(false);
    setAssetEditorTab('properties');
    setSelectedAssetId(asset.id);
  };

  const handleSaveStageAsset = () => {
    if (!stageAssetDraft) return;
    const { asset, sceneId, placementId } = stageAssetDraft;
    const name = asset.name.trim();
    if (!name) return;
    if (assetItems.some(item => item.name.trim().toLowerCase() === name.toLowerCase())) {
      setStageAssetDraft({ ...stageAssetDraft, error: lang === 'zh' ? '已有同名素材，请换一个名称。' : 'An asset already has this name. Choose another name.' });
      return;
    }
    const placement = projectBoardScenes(sceneDrafts, nodes, assetItems)
      .find(scene => scene.id === sceneId)?.placements.find(item => item.id === placementId);
    if (!placement || !asset.stagePreset || placement.nodeId !== asset.stagePreset.challengeNodeId
      || !nodes.some(node => node.id === placement.nodeId && node.kind === 'challenge')) {
      setStageAssetDraft({ ...stageAssetDraft, error: lang === 'zh' ? '原舞台对象或挑战已找不到。请关闭后重新选择对象。' : 'The stage object or its challenge is unavailable. Close and select the object again.' });
      return;
    }
    const { width, height, rotation, collider } = placement;
    const saved = { ...asset, name, stagePreset: { ...asset.stagePreset, width, height, rotation, collider } };
    const nextItems = [...assetItemsRef.current, saved];
    assetItemsRef.current = nextItems;
    setAssetItems(nextItems);
    recordHistorySnapshot({ assetItems: nextItems });
    setSceneDrafts(sceneId, current => current.map(scene => scene.id === sceneId
      ? patchScenePlacement(scene, placementId, applyStageAssetVariant(placement, saved)) : scene));
    setStageAssetDraft(null);
  };

  const handleAddAssetState = useCallback(
    (assetId: string, stateName: string): string | undefined => {
      const target = assetItemsRef.current.find((item) => item.id === assetId);
      const clean = stateName.trim();
      if (!target || !clean) return undefined;
      const newSlot = createAssetStateSlot(
        clean,
        target.name,
        target.categoryId,
        target.states.length,
        target.folderId,
      );
      const nextItems = assetItemsRef.current.map((item) =>
        item.id === assetId
          ? { ...item, states: [...item.states, newSlot] }
          : item,
      );
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetItems: nextItems });
      return newSlot.id;
    },
    [recordHistorySnapshot],
  );

  const handleDeleteAsset = useCallback(
    (assetId: string) => {
      const target = assetItemsRef.current.find((item) => item.id === assetId);
      if (target?.properties?.length) {
        const doomedIds = new Set(target.properties.map((p) => p.id));
        setPlayValues((pv) => {
          const next = { ...pv };
          doomedIds.forEach((vid) => delete next[vid]);
          return next;
        });
      }
      const nextItems = assetItemsRef.current.filter((item) => item.id !== assetId);
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      setSelectedAssetId((prev) => (prev === assetId ? null : prev));
      recordHistorySnapshot({ assetItems: nextItems });
    },
    [recordHistorySnapshot],
  );

  const handleUploadMediaAssets = useCallback(
    (entries: MediaAssetEntry[]) => {
      if (entries.length === 0) return;
      const nextMedia = [...entries, ...mediaAssetsRef.current];
      mediaAssetsRef.current = nextMedia;
      setMediaAssets(nextMedia);
      recordHistorySnapshot({ mediaAssets: nextMedia });
    },
    [recordHistorySnapshot],
  );

  const handleRegisterMediaAsset = useCallback(
    (entry: MediaAssetEntry) => {
      const exists = mediaAssetsRef.current.some(
        (m) => m.url && entry.url && m.url === entry.url && m.kind === entry.kind,
      );
      if (exists) return;
      const nextMedia = [entry, ...mediaAssetsRef.current];
      mediaAssetsRef.current = nextMedia;
      setMediaAssets(nextMedia);
      recordHistorySnapshot({ mediaAssets: nextMedia });
    },
    [recordHistorySnapshot],
  );

  const handleDeleteMediaAsset = useCallback(
    (entryId: string) => {
      const nextMedia = mediaAssetsRef.current.filter((m) => m.id !== entryId);
      mediaAssetsRef.current = nextMedia;
      setMediaAssets(nextMedia);
      recordHistorySnapshot({ mediaAssets: nextMedia });
    },
    [recordHistorySnapshot],
  );

  const handleRenameMediaAsset = useCallback(
    (target: MediaRenameTarget, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;

      const nextMedia = mediaAssetsRef.current.map((entry) => {
        const matchesId = target.uploadedEntryId && entry.id === target.uploadedEntryId;
        const matchesUrl =
          target.url && entry.url === target.url && entry.kind === target.kind;
        return matchesId || matchesUrl ? { ...entry, name: trimmed } : entry;
      });

      const usedIdSet = new Set(target.usedByAssetIds);
      const nextItems = assetItemsRef.current.map((item) => {
        if (target.kind === 'text' && usedIdSet.has(item.id)) {
          return {
            ...item,
            typography: {
              ...(item.typography ?? createDefaultTypography(item.name, lang)),
              text: trimmed,
            },
          };
        }
        if (target.kind === 'visual-display' && usedIdSet.has(item.id)) {
          return { ...item, name: trimmed };
        }
        if (
          (target.kind === 'image' || target.kind === 'animation') &&
          target.url
        ) {
          let changed = false;
          const nextStates = item.states.map((s) => {
            if (s.mediaUrl === target.url) {
              changed = true;
              return { ...s, mediaFileName: trimmed };
            }
            return s;
          });
          let nextInd = item.indicator;
          if (nextInd) {
            const patch: Partial<IndicatorConfig> = {};
            if (nextInd.emptyBarUrl === target.url) patch.emptyBarName = trimmed;
            if (nextInd.fillBarUrl === target.url) patch.fillBarName = trimmed;
            if (nextInd.fullIconUrl === target.url) patch.fullIconName = trimmed;
            if (nextInd.emptyIconUrl === target.url) patch.emptyIconName = trimmed;
            if (Object.keys(patch).length > 0) {
              changed = true;
              nextInd = { ...nextInd, ...patch };
            }
          }
          if (changed) {
            return { ...item, states: nextStates, indicator: nextInd };
          }
        }
        if (target.kind === 'sound' && target.url) {
          let changed = false;
          const nextStates = item.states.map((s) => {
            if (s.audioUrl === target.url) {
              changed = true;
              return { ...s, audioFileName: trimmed };
            }
            return s;
          });
          if (changed) {
            return { ...item, states: nextStates };
          }
        }
        return item;
      });

      mediaAssetsRef.current = nextMedia;
      assetItemsRef.current = nextItems;
      setMediaAssets(nextMedia);
      setAssetItems(nextItems);
      recordHistorySnapshot({ mediaAssets: nextMedia, assetItems: nextItems });
    },
    [lang, recordHistorySnapshot],
  );

  const handleApplyMediaToObject = useCallback(
    (
      targetAssetId: string,
      slot: ReuseTargetSlot,
      payload: {
        url?: string;
        name: string;
        kind: MediaAssetKind;
        typography?: InterfaceTypography;
        indicator?: IndicatorConfig;
      },
    ) => {
      const nextItems = assetItemsRef.current.map((item) => {
        if (item.id !== targetAssetId) return item;
        if (slot === 'typography' && payload.typography) {
          return {
            ...item,
            interfaceMode: 'text' as const,
            typography: { ...payload.typography },
          };
        }
        if (slot === 'indicator' && payload.indicator) {
          return {
            ...item,
            interfaceMode: 'indicator' as const,
            indicator: { ...payload.indicator },
          };
        }
        if (
          slot === 'emptyBarUrl' ||
          slot === 'fillBarUrl' ||
          slot === 'fullIconUrl' ||
          slot === 'emptyIconUrl'
        ) {
          if (!payload.url) return item;
          const nameKey =
            slot === 'emptyBarUrl'
              ? 'emptyBarName'
              : slot === 'fillBarUrl'
                ? 'fillBarName'
                : slot === 'fullIconUrl'
                  ? 'fullIconName'
                  : 'emptyIconName';
          const shapePatch: Partial<IndicatorConfig> =
            slot === 'emptyBarUrl' || slot === 'fillBarUrl'
              ? { barShape: 'custom' }
              : { unitShape: 'custom' };
          return {
            ...item,
            interfaceMode: 'indicator' as const,
            indicator: {
              ...(item.indicator ?? createDefaultIndicatorConfig()),
              ...shapePatch,
              [slot]: payload.url,
              [nameKey]: payload.name,
            },
          };
        }
        if (slot === 'audio' && payload.url) {
          return {
            ...item,
            states: item.states.map((s) =>
              s.id === item.activeStateId
                ? {
                    ...s,
                    audioUrl: payload.url,
                    audioFileName: payload.name,
                    selectedAudioCandidateId: null,
                  }
                : s,
            ),
          };
        }
        if (slot === 'visual' && payload.url) {
          return {
            ...item,
            states: item.states.map((s) =>
              s.id === item.activeStateId
                ? {
                    ...s,
                    mediaKind: payload.kind === 'animation' ? ('video' as const) : ('image' as const),
                    mediaUrl: payload.url!,
                    mediaFileName: payload.name,
                    selectedCandidateId: null,
                  }
                : s,
            ),
          };
        }
        return item;
      });
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetItems: nextItems });
    },
    [recordHistorySnapshot],
  );

  // Unified Global & Asset State Property Handlers
  const handleAddGlobalVariable = useCallback(
    (variable: StateVariable) => {
      const nextVars = [...globalVariablesRef.current, variable];
      globalVariablesRef.current = nextVars;
      setGlobalVariables(nextVars);
      recordHistorySnapshot({ globalVariables: nextVars });
    },
    [recordHistorySnapshot],
  );

  const updateGroupPropertiesByNodeId = useCallback(
    (
      currNodes: BoardNode[],
      groupId: string,
      updater: (prevProps: StateVariable[]) => StateVariable[],
    ): BoardNode[] => {
      const target = currNodes.find((n) => n.id === groupId && n.kind === 'group');
      if (!target) return currNodes;
      const defId = getGroupDefId(target);
      return currNodes.map((n) => {
        if (n.kind === 'group' && getGroupDefId(n) === defId) {
          return { ...n, properties: updater(n.properties ?? []) };
        }
        return n;
      });
    },
    [],
  );

  const handleAddGroupProperty = useCallback(
    (groupId: string, variable: StateVariable) => {
      const nextNodes = updateGroupPropertiesByNodeId(
        nodesRef.current,
        groupId,
        (props) => [...props, variable],
      );
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
      recordHistorySnapshot({ nodes: nextNodes });
    },
    [recordHistorySnapshot, updateGroupPropertiesByNodeId],
  );

  const handleAddAssetProperty = useCallback(
    (assetId: string, variable: StateVariable) => {
      if (stageAssetDraft?.asset.id === assetId) {
        handleUpdateAsset(assetId, item => ({ ...item, properties: [...item.properties ?? [], variable] }));
        return;
      }
      const nextItems = assetItemsRef.current.map((item) =>
        item.id === assetId
          ? { ...item, properties: [...(item.properties ?? []), variable] }
          : item,
      );
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetItems: nextItems });
    },
    [recordHistorySnapshot, handleUpdateAsset, stageAssetDraft?.asset.id],
  );

  const handleUpdateScopedVariable = useCallback(
    (
      scope: PropertyScopeKind,
      ownerId: string | undefined,
      variable: StateVariable,
    ) => {
      if (scope === 'asset' && ownerId && stageAssetDraft?.asset.id === ownerId) {
        handleUpdateAsset(ownerId, item => ({ ...item, properties: (item.properties ?? []).map(p => p.id === variable.id ? variable : p) }));
        return;
      }
      if (scope === 'global') {
        const nextVars = globalVariablesRef.current.map((v) =>
          v.id === variable.id ? variable : v,
        );
        globalVariablesRef.current = nextVars;
        setGlobalVariables(nextVars);
        recordHistorySnapshot({ globalVariables: nextVars });
      } else if (scope === 'group' && ownerId) {
        const nextNodes = updateGroupPropertiesByNodeId(
          nodesRef.current,
          ownerId,
          (props) => props.map((p) => (p.id === variable.id ? variable : p)),
        );
        nodesRef.current = nextNodes;
        setNodes(nextNodes);
        recordHistorySnapshot({ nodes: nextNodes });
      } else if (scope === 'asset' && ownerId) {
        const nextItems = assetItemsRef.current.map((item) =>
          item.id === ownerId
            ? {
                ...item,
                properties: (item.properties ?? []).map((p) =>
                  p.id === variable.id ? variable : p,
                ),
              }
            : item,
        );
        assetItemsRef.current = nextItems;
        setAssetItems(nextItems);
        recordHistorySnapshot({ assetItems: nextItems });
      }
      // Re-clamp existing play override if type or bounds changed
      setPlayValues((prev) => {
        if (!(variable.id in prev)) return prev;
        return {
          ...prev,
          [variable.id]: coerceVariableValue(variable, prev[variable.id]),
        };
      });
    },
    [recordHistorySnapshot, updateGroupPropertiesByNodeId, handleUpdateAsset, stageAssetDraft?.asset.id],
  );

  const handleMoveVariableScope = useCallback(
    (
      fromScope: PropertyScopeKind,
      fromOwnerId: string | undefined,
      toScope: PropertyScopeKind,
      toOwnerId: string | undefined,
      variable: StateVariable,
    ) => {
      let nextVars = globalVariablesRef.current;
      let nextItems = assetItemsRef.current;
      let nextNodes = nodesRef.current;

      if (fromScope === 'global') {
        nextVars = nextVars.filter((v) => v.id !== variable.id);
      } else if (fromScope === 'group' && fromOwnerId) {
        nextNodes = updateGroupPropertiesByNodeId(
          nextNodes,
          fromOwnerId,
          (props) => props.filter((p) => p.id !== variable.id),
        );
      } else if (fromScope === 'asset' && fromOwnerId) {
        nextItems = nextItems.map((item) =>
          item.id === fromOwnerId
            ? {
                ...item,
                properties: (item.properties ?? []).filter((p) => p.id !== variable.id),
              }
            : item,
        );
      }

      if (toScope === 'global') {
        nextVars = [...nextVars, variable];
      } else if (toScope === 'group' && toOwnerId) {
        nextNodes = updateGroupPropertiesByNodeId(
          nextNodes,
          toOwnerId,
          (props) => [...props, variable],
        );
      } else if (toScope === 'asset' && toOwnerId) {
        nextItems = nextItems.map((item) =>
          item.id === toOwnerId
            ? {
                ...item,
                properties: [...(item.properties ?? []), variable],
              }
            : item,
        );
      }

      globalVariablesRef.current = nextVars;
      assetItemsRef.current = nextItems;
      nodesRef.current = nextNodes;
      setGlobalVariables(nextVars);
      setAssetItems(nextItems);
      setNodes(nextNodes);
      recordHistorySnapshot({
        globalVariables: nextVars,
        assetItems: nextItems,
        nodes: nextNodes,
      });

      setPlayValues((prev) => {
        if (!(variable.id in prev)) return prev;
        return {
          ...prev,
          [variable.id]: coerceVariableValue(variable, prev[variable.id]),
        };
      });
    },
    [recordHistorySnapshot, updateGroupPropertiesByNodeId],
  );

  const handleDeleteScopedVariable = useCallback(
    (
      scope: PropertyScopeKind,
      ownerId: string | undefined,
      variableId: string,
    ) => {
      if (scope === 'asset' && ownerId && stageAssetDraft?.asset.id === ownerId) {
        handleUpdateAsset(ownerId, item => ({ ...item, properties: (item.properties ?? []).filter(p => p.id !== variableId) }));
        return;
      }
      if (scope === 'global') {
        const nextVars = globalVariablesRef.current.filter((v) => v.id !== variableId);
        globalVariablesRef.current = nextVars;
        setGlobalVariables(nextVars);
        recordHistorySnapshot({ globalVariables: nextVars });
      } else if (scope === 'group' && ownerId) {
        const nextNodes = updateGroupPropertiesByNodeId(
          nodesRef.current,
          ownerId,
          (props) => props.filter((p) => p.id !== variableId),
        );
        nodesRef.current = nextNodes;
        setNodes(nextNodes);
        recordHistorySnapshot({ nodes: nextNodes });
      } else if (scope === 'asset' && ownerId) {
        const nextItems = assetItemsRef.current.map((item) =>
          item.id === ownerId
            ? {
                ...item,
                properties: (item.properties ?? []).filter((p) => p.id !== variableId),
              }
            : item,
        );
        assetItemsRef.current = nextItems;
        setAssetItems(nextItems);
        recordHistorySnapshot({ assetItems: nextItems });
      }
      setPlayValues((prev) => {
        if (!(variableId in prev)) return prev;
        const next = { ...prev };
        delete next[variableId];
        return next;
      });
    },
    [recordHistorySnapshot, updateGroupPropertiesByNodeId, handleUpdateAsset, stageAssetDraft?.asset.id],
  );

  const handleUpdatePlayValue = useCallback(
    (variableId: string, value: StateVariableValue) => {
      setPlayValueEdit({ variableId, value });
      setPlayValues((prev) => ({ ...prev, [variableId]: value }));
    },
    [],
  );

  const handleApplyPlayToInitial = useCallback(
    (entry: ScopedStateVariable) => {
      const updated: StateVariable = {
        ...entry.variable,
        initialValue: coerceVariableValue(entry.variable, entry.playValue),
      };
      const ownerId =
        entry.scope === 'group'
          ? entry.groupId
          : entry.scope === 'asset'
            ? entry.assetId
            : undefined;
      handleUpdateScopedVariable(entry.scope, ownerId, updated);
      setPlayValues((prev) => {
        const next = { ...prev };
        delete next[entry.variable.id];
        return next;
      });
    },
    [handleUpdateScopedVariable],
  );

  const handleResetPlayValue = useCallback((variableId: string) => {
    setPlayValueEdit({ variableId });
    setPlayValues((prev) => {
      if (!(variableId in prev)) return prev;
      const next = { ...prev };
      delete next[variableId];
      return next;
    });
  }, []);

  const handleResetAllPlayValues = useCallback(() => {
    setPlayValueEdit({});
    setPlayValues({});
  }, []);

  const handleJumpToAssetProperty = useCallback(
    (assetId: string, variableId?: string) => {
      setLeftOpen(true);
      setStateManagerOpen(false);
      setStageAssetDraft(null);
      setSelectedAssetId(assetId);
      setAssetEditorTab('properties');
      setHighlightPropertyId(variableId ?? null);
      if (variableId) window.setTimeout(() => {
        setHighlightPropertyId((curr) => (curr === variableId ? null : curr));
      }, 2200);
    },
    [],
  );

  const handleLocateBoardReference = useCallback(
    (target: StageBoardTarget) => {
      setStateManagerOpen(false);
      if (target.nodeId) {
        setNodes((prev) => {
          const map = new Map(prev.map((n) => [n.id, n]));
          const ancestorIds = new Set(getAncestorGroupIds(target.nodeId!, map));
          if (ancestorIds.size === 0) return prev;
          const hasCollapsed = prev.some(
            (n) => ancestorIds.has(n.id) && n.kind === 'group' && n.collapsed,
          );
          if (!hasCollapsed) return prev;
          return prev.map((n) =>
            ancestorIds.has(n.id) && n.kind === 'group' && n.collapsed
              ? { ...n, collapsed: false }
              : n,
          );
        });
      }
      setStageBoardSelection(target.stage);
      setBoardFocusTarget({ nodeId: target.nodeId, edgeId: target.edgeId, nonce: Date.now() });
    },
    [],
  );

  const handleMoveAsset = useCallback(
    (
      assetId: string,
      targetCategoryId: AssetCategoryId,
      targetFolderId: string | null,
    ) => {
      const nextItems = assetItemsRef.current.map((item) => {
        if (item.id !== assetId) return item;
        const resolvedUiMode =
          targetCategoryId === 'interface'
            ? getInterfaceModeForGameUiFolder(
                targetFolderId,
                item.interfaceMode ?? 'text',
              )
            : item.interfaceMode;
        return {
          ...item,
          categoryId: targetCategoryId,
          folderId: targetFolderId,
          interfaceMode: resolvedUiMode,
          typography:
            targetCategoryId === 'interface' &&
            resolvedUiMode === 'text' &&
            !item.typography
              ? createDefaultTypography(item.name, lang)
              : item.typography,
          indicator:
            targetCategoryId === 'interface' &&
            resolvedUiMode === 'indicator' &&
            !item.indicator
              ? createDefaultIndicatorConfig('continuous-bar')
              : item.indicator,
        };
      });
      assetItemsRef.current = nextItems;
      setAssetItems(nextItems);
      recordHistorySnapshot({ assetItems: nextItems });
    },
    [lang, recordHistorySnapshot],
  );

  // Design Board Handlers — every newly added card starts truly blank & ready to type
  const addNodeAt = useCallback(
    (kind: NodeKind, x: number, y: number, explicitParentId?: string | null) => {
      const meta = NODE_CATALOG[kind];
      const id = `n-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const prev = nodesRef.current;
      const nodeMap = new Map(prev.map((n) => [n.id, n]));
      const defaultFlowCfg =
        kind === 'flow-control' ? createDefaultFlowControlConfig() : undefined;
      const tempNode: BoardNode = {
        id,
        kind,
        parentId: null,
        title: '',
        note: defaultFlowCfg ? formatFlowControlNote(defaultFlowCfg, lang) : '',
        assetId: undefined,
        assetIds: [],
        promptInput: createDefaultPromptInput(kind),
        fields: defaultFlowCfg ? { flowControl: defaultFlowCfg } : {},
        manualFields: [],
        x,
        y,
        ...(kind === 'group'
          ? {
              width: GROUP_DEFAULT_WIDTH,
              height: GROUP_DEFAULT_HEIGHT,
              collapsed: false,
            }
          : {}),
      };
      const dim = getNodeDimensions(tempNode);
      const cx = x + dim.width / 2;
      const cy = y + dim.height / 2;

      let resolvedParentId: string | null = explicitParentId ?? null;
      if (explicitParentId === undefined && kind !== 'flow-control') {
        let bestDepth = -1;
        let bestArea = Infinity;
        for (const g of prev) {
          if (g.kind !== 'group' || g.collapsed) continue;
          const gDim = getNodeDimensions(g);
          if (
            cx >= g.x &&
            cx <= g.x + gDim.width &&
            cy >= g.y &&
            cy <= g.y + gDim.height
          ) {
            const depth = getNodeDepth(g.id, nodeMap);
            const area = gDim.width * gDim.height;
            if (depth > bestDepth || (depth === bestDepth && area < bestArea)) {
              bestDepth = depth;
              bestArea = area;
              resolvedParentId = g.id;
            }
          }
        }
      }

      const nextGroupCode = kind === 'group' ? getNextGroupCode(prev) : undefined;
      const groupNumSuffix = nextGroupCode ? nextGroupCode.slice(1) : '';
      const defaultGroupTitle =
        kind === 'group'
          ? lang === 'zh'
            ? `机制组 ${groupNumSuffix}`
            : `Group ${groupNumSuffix}`
          : '';

      const newNode: BoardNode = {
        ...tempNode,
        parentId: resolvedParentId,
        title: defaultGroupTitle,
        ...(nextGroupCode ? { groupCode: nextGroupCode, groupDefId: id } : {}),
      };
      commitBoardState([...prev, newNode], edgesRef.current, resolvedParentId);
      setSelectedNodeId(id);
      setAutoFocusNodeId(id);
      if (meta.isPlayable) {
        markCardAdded();
      }
    },
    [commitBoardState, lang, markCardAdded],
  );

  const handleAddComboFrame = useCallback(
    (x: number, y: number, width = COMBO_FRAME_DEFAULT_WIDTH, height = COMBO_FRAME_DEFAULT_HEIGHT) => {
      const id = `combo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const nextFrames: BoardComboFrame[] = [
        ...comboFramesRef.current,
        {
          id,
          x: Math.round(x),
          y: Math.round(y),
          width: Math.max(COMBO_FRAME_MIN_WIDTH, Math.round(width)),
          height: Math.max(COMBO_FRAME_MIN_HEIGHT, Math.round(height)),
        },
      ];
      comboFramesRef.current = nextFrames;
      setComboFrames(nextFrames);
      recordHistorySnapshot({ comboFrames: nextFrames });
      return id;
    },
    [recordHistorySnapshot],
  );

  const handleUpdateComboFrame = useCallback(
    (id: string, patch: Partial<BoardComboFrame>) => {
      const nextFrames = comboFramesRef.current.map((frame) => {
        if (frame.id !== id) return frame;
        return {
          ...frame,
          ...patch,
          width: Math.max(COMBO_FRAME_MIN_WIDTH, Math.round(patch.width ?? frame.width)),
          height: Math.max(COMBO_FRAME_MIN_HEIGHT, Math.round(patch.height ?? frame.height)),
        };
      });
      comboFramesRef.current = nextFrames;
      setComboFrames(nextFrames);
      recordHistorySnapshot({ comboFrames: nextFrames }, `combo:${id}`);
    },
    [recordHistorySnapshot],
  );

  const handleDeleteComboFrame = useCallback(
    (id: string) => {
      const nextFrames = comboFramesRef.current.filter((frame) => frame.id !== id);
      comboFramesRef.current = nextFrames;
      setComboFrames(nextFrames);
      recordHistorySnapshot({ comboFrames: nextFrames });
    },
    [recordHistorySnapshot],
  );

  const handleDragNode = useCallback((id: string, dx: number, dy: number) => {
    const prevNodes = nodesRef.current;
    const target = prevNodes.find((n) => n.id === id);
    if (!target) return;
    const moveIds = new Set<string>([id]);
    if (target.kind === 'group') {
      for (const descId of getDescendantNodeIds(id, prevNodes)) {
        moveIds.add(descId);
      }
      const gDim = getNodeDimensions(target);
      const nextFrames = comboFramesRef.current.map((frame) => {
        const fcx = frame.x + frame.width / 2;
        const fcy = frame.y + frame.height / 2;
        if (
          fcx >= target.x &&
          fcx <= target.x + gDim.width &&
          fcy >= target.y &&
          fcy <= target.y + gDim.height
        ) {
          return { ...frame, x: frame.x + dx, y: frame.y + dy };
        }
        return frame;
      });
      comboFramesRef.current = nextFrames;
      setComboFrames(nextFrames);
    }
    const nextNodes = prevNodes.map((n) =>
      moveIds.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n,
    );
    nodesRef.current = nextNodes;
    setNodes(nextNodes);
  }, []);

  const handleCommitNodeDrop = useCallback(
    (id: string) => {
      const prev = nodesRef.current;
      const dragged = prev.find((n) => n.id === id);
      if (!dragged) return;
      const prevOwnerGroupId = findOwningSharedGroupId(id, prev);
      const nodeMap = new Map(prev.map((n) => [n.id, n]));
      const dim = getNodeDimensions(dragged);
      const cx = dragged.x + dim.width / 2;
      const cy = dragged.y + dim.height / 2;

      let bestGroupId: string | null = null;
      let bestDepth = -1;
      let bestArea = Infinity;

      for (const candidate of prev) {
        if (dragged.kind === 'flow-control') break;
        if (candidate.kind !== 'group' || candidate.collapsed) continue;
        if (candidate.id === dragged.id) continue;
        if (
          dragged.kind === 'group' &&
          isDescendantOf(candidate.id, dragged.id, nodeMap)
        ) {
          continue;
        }
        const gDim = getNodeDimensions(candidate);
        if (
          cx >= candidate.x &&
          cx <= candidate.x + gDim.width &&
          cy >= candidate.y &&
          cy <= candidate.y + gDim.height
        ) {
          const depth = getNodeDepth(candidate.id, nodeMap);
          const area = gDim.width * gDim.height;
          if (depth > bestDepth || (depth === bestDepth && area < bestArea)) {
            bestDepth = depth;
            bestArea = area;
            bestGroupId = candidate.id;
          }
        }
      }

      let nextNodes = prev;
      if (bestGroupId) {
        const targetGroup = prev.find((n) => n.id === bestGroupId);
        if (targetGroup) {
          const gDim = getNodeDimensions(targetGroup);
          const neededW = Math.max(
            gDim.width,
            Math.round(dragged.x + dim.width + 20 - targetGroup.x),
          );
          const neededH = Math.max(
            gDim.height,
            Math.round(dragged.y + dim.height + 20 - targetGroup.y),
          );
          const groupNeedsExpand = neededW > gDim.width || neededH > gDim.height;
          if (dragged.parentId !== bestGroupId || groupNeedsExpand) {
            nextNodes = prev.map((n) => {
              if (n.id === dragged.id) return { ...n, parentId: bestGroupId };
              if (n.id === bestGroupId && groupNeedsExpand) {
                return { ...n, width: neededW, height: neededH };
              }
              return n;
            });
          }
        }
      } else if (dragged.parentId !== null) {
        nextNodes = prev.map((n) =>
          n.id === dragged.id ? { ...n, parentId: null } : n,
        );
      }

      const nextOwnerGroupId = findOwningSharedGroupId(id, nextNodes);
      let workingNodes = nextNodes;
      let workingEdges = edgesRef.current;

      if (prevOwnerGroupId && prevOwnerGroupId !== id && prevOwnerGroupId !== nextOwnerGroupId) {
        const syncedPrev = propagateGroupDefinitionFrom(
          prevOwnerGroupId,
          workingNodes,
          workingEdges,
        );
        workingNodes = syncedPrev.nodes;
        workingEdges = syncedPrev.edges;
      }
      if (nextOwnerGroupId && nextOwnerGroupId !== id) {
        const syncedNext = propagateGroupDefinitionFrom(
          nextOwnerGroupId,
          workingNodes,
          workingEdges,
        );
        workingNodes = syncedNext.nodes;
        workingEdges = syncedNext.edges;
      }

      if (workingNodes !== prev || workingEdges !== edgesRef.current) {
        commitBoardState(workingNodes, workingEdges);
      } else if (
        workingNodes !== lastSnapshotRef.current.nodes ||
        comboFramesRef.current !== lastSnapshotRef.current.comboFrames
      ) {
        recordHistorySnapshot({
          nodes: workingNodes,
          edges: workingEdges,
          comboFrames: comboFramesRef.current,
        });
      }
    },
    [commitBoardState, recordHistorySnapshot],
  );

  const handleResizeGroup = useCallback(
    (
      id: string,
      rect: { x?: number; y?: number; width: number; height: number },
    ) => {
      const nextW = Math.round(Math.max(GROUP_MIN_WIDTH, rect.width));
      const nextH = Math.round(Math.max(GROUP_MIN_HEIGHT, rect.height));
      const nextNodes = nodesRef.current.map((n) =>
        n.id === id && n.kind === 'group'
          ? {
              ...n,
              x: rect.x !== undefined ? Math.round(rect.x) : n.x,
              y: rect.y !== undefined ? Math.round(rect.y) : n.y,
              width: nextW,
              height: nextH,
            }
          : n,
      );
      nodesRef.current = nextNodes;
      setNodes(nextNodes);
    },
    [],
  );

  const handleCommitGroupResize = useCallback(
    (groupId: string) => {
      const prev = nodesRef.current;
      const grp = prev.find(
        (n) => n.id === groupId && n.kind === 'group' && !n.collapsed,
      );
      if (!grp) return;
      const nodeMap = new Map(prev.map((n) => [n.id, n]));
      const gDim = getNodeDimensions(grp);
      const gx1 = grp.x;
      const gy1 = grp.y;
      const gx2 = grp.x + gDim.width;
      const gy2 = grp.y + gDim.height;

      let changed = false;
      const next = prev.map((n) => {
        if (n.id === grp.id) return n;
        if (n.kind === 'group' && isDescendantOf(grp.id, n.id, nodeMap)) return n;

        const dim = getNodeDimensions(n);
        const cx = n.x + dim.width / 2;
        const cy = n.y + dim.height / 2;
        const isInside = cx >= gx1 && cx <= gx2 && cy >= gy1 && cy <= gy2;

        if (isInside && n.parentId === grp.parentId) {
          changed = true;
          return { ...n, parentId: grp.id };
        }
        if (!isInside && n.parentId === grp.id) {
          changed = true;
          return { ...n, parentId: grp.parentId };
        }
        return n;
      });
      if (changed) {
        commitBoardState(next, edgesRef.current, groupId);
      } else if (next !== lastSnapshotRef.current.nodes) {
        recordHistorySnapshot({ nodes: next });
      }
    },
    [commitBoardState, recordHistorySnapshot],
  );

  const handleToggleGroupCollapse = useCallback(
    (id: string) => {
      const nextNodes = nodesRef.current.map((n) =>
        n.id === id && n.kind === 'group' ? { ...n, collapsed: !n.collapsed } : n,
      );
      commitBoardState(nextNodes, edgesRef.current);
    },
    [commitBoardState],
  );

  const handleDuplicateNode = useCallback(
    (id: string, mode: 'duplicate' | 'reuse' = 'duplicate') => {
      const res = cloneGroupSubtree(id, mode, nodesRef.current, edgesRef.current, lang);
      commitBoardState(res.nodes, res.edges);
      if (res.createdRootId) {
        setSelectedNodeId(res.createdRootId);
      }
    },
    [commitBoardState, lang],
  );

  const handleDetachGroupInstance = useCallback(
    (id: string) => {
      const nextNodes = detachGroupInstance(id, nodesRef.current);
      commitBoardState(nextNodes, edgesRef.current);
      setSelectedNodeId(id);
    },
    [commitBoardState],
  );

  const handleRemoveReusedPlacement = useCallback(
    (id: string) => {
      const prevNodes = nodesRef.current;
      const target = prevNodes.find((n) => n.id === id && n.kind === 'group');
      if (!target) return;
      const removeSet = new Set<string>([id, ...getDescendantNodeIds(id, prevNodes)]);
      const nextNodes = prevNodes.filter((n) => !removeSet.has(n.id));
      const nextEdges = edgesRef.current.filter(
        (e) =>
          !removeSet.has(e.toId) &&
          (e.fromId === null || !removeSet.has(e.fromId)),
      );
      commitBoardState(nextNodes, nextEdges);
      setSelectedNodeId((prev) => (prev && removeSet.has(prev) ? null : prev));
    },
    [commitBoardState],
  );

  const handleUngroupDefinition = useCallback(
    (defId: string) => {
      const prevNodes = nodesRef.current;
      const matchingGroups = prevNodes.filter(
        (n) => n.kind === 'group' && getGroupDefId(n) === defId,
      );
      if (matchingGroups.length === 0) return;

      const groupById = new Map(matchingGroups.map((g) => [g.id, g]));
      const removedGroupIds = new Set(matchingGroups.map((g) => g.id));

      const nextNodes = prevNodes
        .filter((n) => !removedGroupIds.has(n.id))
        .map((n) => {
          const parentGrp = n.parentId ? groupById.get(n.parentId) : undefined;
          if (!parentGrp) return { ...n, syncKey: undefined };
          return {
            ...n,
            parentId: parentGrp.parentId ?? null,
            syncKey: undefined,
          };
        });

      const nextEdges = edgesRef.current.filter(
        (e) =>
          !removedGroupIds.has(e.toId) &&
          (e.fromId === null || !removedGroupIds.has(e.fromId)),
      );
      commitBoardState(nextNodes, nextEdges);
      setSelectedNodeId((prev) => (prev && removedGroupIds.has(prev) ? null : prev));
    },
    [commitBoardState],
  );

  const handleDeleteGroupDefinition = useCallback(
    (defId: string) => {
      const prevNodes = nodesRef.current;
      const matchingGroups = prevNodes.filter(
        (n) => n.kind === 'group' && getGroupDefId(n) === defId,
      );
      if (matchingGroups.length === 0) return;

      const removeSet = new Set<string>();
      for (const grp of matchingGroups) {
        removeSet.add(grp.id);
        for (const descId of getDescendantNodeIds(grp.id, prevNodes)) {
          removeSet.add(descId);
        }
      }

      const nextNodes = prevNodes.filter((n) => !removeSet.has(n.id));
      const nextEdges = edgesRef.current.filter(
        (e) =>
          !removeSet.has(e.toId) &&
          (e.fromId === null || !removeSet.has(e.fromId)),
      );
      commitBoardState(nextNodes, nextEdges);
      setSelectedNodeId((prev) => (prev && removeSet.has(prev) ? null : prev));
    },
    [commitBoardState],
  );

  const handleUpdateNode = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<BoardNode, 'groupCode' | 'title' | 'note' | 'assetId' | 'assetIds' | 'promptInput'>
      >,
    ) => {
      const nextNodes = nodesRef.current.map((n) => {
          if (n.id !== id) return n;

          let nextTitle = patch.title !== undefined ? patch.title : n.title;
          let nextPrompt = patch.promptInput !== undefined ? patch.promptInput : n.promptInput;
          let nextNote = patch.note !== undefined ? patch.note : n.note;

          // Keep note synced whenever structured fill-in prompt changes in template mode
          if (patch.promptInput !== undefined && patch.note === undefined) {
            if (patch.promptInput.mode !== 'custom') {
              nextNote = composeNoteFromPromptInput(n.kind, patch.promptInput, lang);
            }
          }

          // Keep assetId and assetIds bidirectionally synced
          let nextAssetIds = getNodeAssetIds(n);
          const isDirectAssetBindingEdit =
            (patch.assetIds !== undefined || patch.assetId !== undefined) &&
            patch.promptInput === undefined &&
            patch.title === undefined &&
            patch.note === undefined;

          if (patch.assetIds !== undefined) {
            nextAssetIds = patch.assetIds;
          } else if (patch.assetId !== undefined) {
            nextAssetIds = patch.assetId ? [patch.assetId] : [];
          }

          // Top-down: when front text/prompt changes, auto-bind any existing asset explicitly mentioned by name
          const textOrPromptChanged =
            nextNote !== n.note || patch.promptInput !== undefined || patch.title !== undefined;
          if (textOrPromptChanged && !isDirectAssetBindingEdit) {
            const combined = `${nextTitle} ${nextNote}`.trim().toLowerCase();
            if (combined) {
              const prevCombined = `${n.title} ${n.note}`.trim().toLowerCase();
              const addedIds: string[] = [];
              for (const asset of assetItems) {
                const nm = asset.name.trim().toLowerCase();
                if (!nm || nm.length < 2) continue;
                const nowMentions = combined.includes(nm);
                const prevMentioned = prevCombined.includes(nm);
                if (nowMentions && !prevMentioned && !nextAssetIds.includes(asset.id)) {
                  addedIds.push(asset.id);
                }
              }
              if (addedIds.length > 0) {
                nextAssetIds = [...nextAssetIds, ...addedIds];
              }
            }
          }

          // Bottom-up: when Asset Binding is edited in the expanded panel, sync cleanly back to front card
          if (isDirectAssetBindingEdit) {
            const boundSet = new Set(nextAssetIds);
            const boundAssets = nextAssetIds
              .map((aid) => assetItems.find((a) => a.id === aid))
              .filter((a): a is AssetItem => Boolean(a));

            if (n.kind === 'dialogue') {
              const firstChar = [...boundAssets]
                .reverse()
                .find((a) => a.categoryId === 'characters');
              if (!nextTitle.trim() && firstChar) {
                nextTitle = firstChar.name;
              }
            } else if (n.kind === 'challenge') {
              const p = nextPrompt ?? createDefaultPromptInput('challenge');
              if (p && p.mode !== 'custom') {
                const updatedPrompt = { ...p };
                let changed = false;
                if (updatedPrompt.obstacleAssetId && !boundSet.has(updatedPrompt.obstacleAssetId)) {
                  updatedPrompt.obstacleAssetId = undefined;
                  changed = true;
                }
                const firstObs = [...boundAssets]
                  .reverse()
                  .find((a) => a.categoryId === 'objects');
                if (!updatedPrompt.obstacle?.trim() && firstObs) {
                  updatedPrompt.obstacle = firstObs.name;
                  updatedPrompt.obstacleAssetId = firstObs.id;
                  changed = true;
                }
                if (changed) {
                  nextPrompt = updatedPrompt;
                  nextNote = composeNoteFromPromptInput(n.kind, updatedPrompt, lang);
                }
              }
            } else if (n.kind === 'action') {
              const p = nextPrompt ?? createDefaultPromptInput('action');
              if (p && p.mode !== 'custom') {
                const updatedPrompt = { ...p };
                let changed = false;
                if (updatedPrompt.actorAssetId && !boundSet.has(updatedPrompt.actorAssetId)) {
                  updatedPrompt.actorAssetId = undefined;
                  changed = true;
                }
                const firstChar = [...boundAssets]
                  .reverse()
                  .find((a) => a.categoryId === 'characters');
                if (!updatedPrompt.actorName?.trim() && firstChar) {
                  updatedPrompt.actorName = firstChar.name;
                  updatedPrompt.actorAssetId = firstChar.id;
                  changed = true;
                }
                if (changed) {
                  nextPrompt = updatedPrompt;
                  nextNote = composeNoteFromPromptInput(n.kind, updatedPrompt, lang);
                }
              }
            } else if (n.kind === 'outcome') {
              const p = nextPrompt ?? createDefaultPromptInput('outcome');
              if (p && p.mode !== 'custom') {
                const updatedPrompt = { ...p };
                let changed = false;
                if (
                  updatedPrompt.outcomeTargetKind === 'asset' &&
                  updatedPrompt.outcomeTargetRef &&
                  !boundSet.has(updatedPrompt.outcomeTargetRef)
                ) {
                  updatedPrompt.outcomeTargetRef = undefined;
                  updatedPrompt.outcomeTargetKind = 'custom';
                  changed = true;
                }
                if (!updatedPrompt.outcomeTargetLabel?.trim() && boundAssets[0]) {
                  updatedPrompt.outcomeTargetLabel = boundAssets[0].name;
                  updatedPrompt.outcomeTargetKind = 'asset';
                  updatedPrompt.outcomeTargetRef = boundAssets[0].id;
                  changed = true;
                }
                if (changed) {
                  nextPrompt = updatedPrompt;
                  nextNote = composeNoteFromPromptInput(n.kind, updatedPrompt, lang);
                }
              }
            }
          }

          let effectiveManualFields = n.manualFields;
          if (!isDirectAssetBindingEdit) {
            if (n.kind === 'challenge') {
              const behaviorClauseChanged =
                (patch.promptInput !== undefined &&
                  (patch.promptInput.obstacleAction !== n.promptInput?.obstacleAction ||
                    patch.promptInput.mode !== n.promptInput?.mode)) ||
                (patch.note !== undefined && patch.note !== n.note);

              if (behaviorClauseChanged) {
                effectiveManualFields = effectiveManualFields.filter(
                  (k) =>
                    k !== 'relatedBehavior' &&
                    k !== 'relatedBehaviors' &&
                    k !== 'challengePattern' &&
                    k !== 'challengeSpeed' &&
                    k !== 'challengeVisual',
                );
              }
            }
            if (
              n.kind === 'outcome' &&
              patch.promptInput !== undefined &&
              patch.promptInput.outcomeTargetRef !== n.promptInput?.outcomeTargetRef
            ) {
              effectiveManualFields = effectiveManualFields.filter(
                (k) => k !== 'relatedProperties',
              );
            }
            if (
              n.kind === 'outcome' &&
              patch.promptInput !== undefined &&
              ((patch.promptInput.outcomeCategory === 'changing' &&
                patch.promptInput.outcomeChangingKind === 'behavior' &&
                (patch.promptInput.outcomeBehaviorChangeText !==
                  n.promptInput?.outcomeBehaviorChangeText ||
                  patch.promptInput.outcomeBehaviorCardId !==
                    n.promptInput?.outcomeBehaviorCardId ||
                  patch.promptInput.outcomeChangingTargetAssetId !==
                    n.promptInput?.outcomeChangingTargetAssetId ||
                  patch.promptInput.outcomeChangingKind !==
                    n.promptInput?.outcomeChangingKind)) ||
                ((patch.promptInput.outcomeCategory === 'adding-behavior' ||
                  (patch.promptInput.outcomeCategory === 'adding' &&
                    patch.promptInput.outcomeAddingKind === 'behavior')) &&
                  (patch.promptInput.outcomeNewBehaviorText !==
                    n.promptInput?.outcomeNewBehaviorText ||
                    patch.promptInput.outcomeChangingTargetAssetId !==
                      n.promptInput?.outcomeChangingTargetAssetId ||
                    patch.promptInput.outcomeAddingKind !==
                      n.promptInput?.outcomeAddingKind ||
                    patch.promptInput.outcomeCategory !==
                      n.promptInput?.outcomeCategory)))
            ) {
              effectiveManualFields = effectiveManualFields.filter(
                (k) => k !== 'outcomeBehaviorChange',
              );
            }
            if (
              n.kind === 'outcome' &&
              patch.promptInput !== undefined &&
              patch.promptInput.outcomeCategory === 'changing' &&
              patch.promptInput.outcomeChangingKind === 'spawning' &&
              (patch.promptInput.outcomeSpawningChangeText !==
                n.promptInput?.outcomeSpawningChangeText ||
                patch.promptInput.outcomeChangingTargetAssetId !==
                  n.promptInput?.outcomeChangingTargetAssetId ||
                patch.promptInput.outcomeChangingKind !==
                  n.promptInput?.outcomeChangingKind)
            ) {
              effectiveManualFields = effectiveManualFields.filter(
                (k) => k !== 'outcomeSpawningChange',
              );
            }
          }

          const shouldReinfer = nextNote !== n.note || patch.promptInput !== undefined;
          let nextFields = shouldReinfer
            ? mergeAutoFields(n.kind, nextNote, n.fields, effectiveManualFields, lang, {
                promptInput: nextPrompt,
                scopedVariables,
              })
            : n.fields;

          // Auto-match Outcome -> New Assets (Behavior) & Change Assets (Behavior / Spawning)
          if (
            n.kind === 'outcome' &&
            shouldReinfer &&
            !isDirectAssetBindingEdit &&
            nextPrompt?.mode !== 'custom'
          ) {
            const scopedCards = getScopedNodesForOutcome(n, nodesRef.current);
            const targetAssetId =
              nextPrompt?.outcomeChangingTargetAssetId ?? nextFields.outcomeChangingAssetId;
            const targetAsset = targetAssetId
              ? assetItems.find((a) => a.id === targetAssetId)
              : undefined;

            const isNewBeh =
              nextPrompt?.outcomeCategory === 'adding-behavior' ||
              (nextPrompt?.outcomeCategory === 'adding' &&
                nextPrompt?.outcomeAddingKind === 'behavior');

            if (isNewBeh && !effectiveManualFields.includes('outcomeBehaviorChange')) {
              const inferredNew = inferOutcomeNewBehavior({
                asset: targetAsset,
                nodes: scopedCards,
                behaviorText: nextPrompt?.outcomeNewBehaviorText ?? '',
                existing: nextFields.outcomeBehaviorChange,
                lang,
              });
              nextFields = {
                ...nextFields,
                ...(targetAssetId ? { outcomeChangingAssetId: targetAssetId } : {}),
                outcomeBehaviorChange: inferredNew,
              };
            } else if (
              nextPrompt?.outcomeCategory === 'changing' &&
              nextPrompt?.outcomeChangingKind === 'behavior' &&
              !effectiveManualFields.includes('outcomeBehaviorChange')
            ) {
              const inferredBeh = inferOutcomeBehaviorChange({
                asset: targetAsset,
                nodes: scopedCards,
                targetCardId: nextPrompt.outcomeBehaviorCardId,
                changeText: nextPrompt.outcomeBehaviorChangeText ?? '',
                existing: nextFields.outcomeBehaviorChange,
                lang,
              });
              nextFields = {
                ...nextFields,
                ...(targetAssetId ? { outcomeChangingAssetId: targetAssetId } : {}),
                outcomeBehaviorChange: inferredBeh,
              };
            } else if (
              nextPrompt?.outcomeCategory === 'changing' &&
              nextPrompt?.outcomeChangingKind === 'spawning' &&
              !effectiveManualFields.includes('outcomeSpawningChange')
            ) {
              const inferredSpawn = inferOutcomeSpawningChange({
                asset: targetAsset,
                nodes: scopedCards,
                changeText: nextPrompt.outcomeSpawningChangeText ?? '',
                existing: nextFields.outcomeSpawningChange,
                lang,
              });
              nextFields = {
                ...nextFields,
                ...(targetAssetId ? { outcomeChangingAssetId: targetAssetId } : {}),
                outcomeSpawningChange: inferredSpawn,
              };
            }
          }

          // If a Challenge card has multiple user-configured behaviors, keep extra behaviors intact
          // while updating only the primary behavior when the front prompt changes.
          if (
            n.kind === 'challenge' &&
            shouldReinfer &&
            n.fields.relatedBehaviors &&
            n.fields.relatedBehaviors.length > 0 &&
            nextFields.relatedBehaviors &&
            nextFields.relatedBehaviors.length > 0
          ) {
            const prevFirst = n.fields.relatedBehaviors[0];
            const updatedFirst: ChallengeBehaviorConfig = {
              ...nextFields.relatedBehaviors[0],
              id: prevFirst.id || 'beh-primary',
              enabled: prevFirst.enabled !== false,
            };
            const rest = n.fields.relatedBehaviors.slice(1);
            nextFields = {
              ...nextFields,
              relatedBehaviors: [updatedFirst, ...rest],
              relatedBehavior: updatedFirst,
            };
          }

          return {
            ...n,
            ...patch,
            title: nextTitle,
            note: nextNote,
            promptInput: nextPrompt,
            assetId: nextAssetIds[0],
            assetIds: nextAssetIds,
            fields: nextFields,
            manualFields: effectiveManualFields,
          };
        });
      const isTextCoalesce =
        patch.note !== undefined ||
        patch.title !== undefined ||
        patch.promptInput !== undefined;
      commitBoardState(nextNodes, edgesRef.current, id, {
        coalesceTag: isTextCoalesce ? `node-text:${id}` : undefined,
      });
    },
    [assetItems, commitBoardState, lang, scopedVariables],
  );

  const handleUpdateNodeField = useCallback(
    <K extends keyof CardFieldConfig>(
      id: string,
      key: K,
      value: CardFieldConfig[K],
    ) => {
      const nextNodes = nodesRef.current.map((n) => {
          if (n.id !== id) return n;
          const manualFields = n.manualFields.includes(key)
            ? n.manualFields
            : [...n.manualFields, key];
          const nextFields: CardFieldConfig = {
            ...n.fields,
            [key]: value,
          };
          if (
            key === 'actionMechanic' &&
            typeof value === 'string' &&
            !n.manualFields.includes('keyBinding')
          ) {
            nextFields.keyBinding = getDefaultKeyForMechanic(value as ActionMechanic);
          }

          let nextPrompt = n.promptInput;
          let nextNote = n.note;
          let nextAssetIds = getNodeAssetIds(n);

          // Bottom-up sync: Challenge Behaviors (multi-behavior list) -> front card [Doing] & legacy fields
          if (n.kind === 'challenge' && key === 'relatedBehaviors') {
            const list = (value as ChallengeBehaviorConfig[] | undefined) ?? [];
            const enabledList = list.filter((item) => item.enabled !== false);
            const primary = enabledList[0] ?? list[0] ?? null;
            nextFields.relatedBehavior = primary;
            nextFields.relatedParameters = (enabledList.length > 0 ? enabledList : list).flatMap(
              (item) => item.parameters ?? [],
            );
            const summaryParts = (enabledList.length > 0 ? enabledList : list)
              .map((item) => formatBehaviorSummary(item, lang))
              .filter(Boolean);
            const summary = summaryParts.join(lang === 'zh' ? '、' : ', ');
            const p = nextPrompt ?? createDefaultPromptInput('challenge');
            if (p && p.mode !== 'custom' && summary) {
              const updatedPrompt = {
                ...p,
                challengeTemplate: 'obstacle-action' as const,
                obstacleAction: summary,
              };
              nextPrompt = updatedPrompt;
              nextNote = composeNoteFromPromptInput('challenge', updatedPrompt, lang);
            }
          }

          // Bottom-up sync: Legacy single Challenge Behavior -> front card [Doing] & action-bound parameters
          if (n.kind === 'challenge' && key === 'relatedBehavior') {
            const behaviorVal = value as ChallengeBehaviorConfig | null | undefined;
            const summary = formatBehaviorSummary(behaviorVal, lang);
            const p = nextPrompt ?? createDefaultPromptInput('challenge');
            if (p && p.mode !== 'custom' && behaviorVal) {
              const updatedPrompt = {
                ...p,
                challengeTemplate: 'obstacle-action' as const,
                obstacleAction: summary,
              };
              nextPrompt = updatedPrompt;
              nextNote = composeNoteFromPromptInput('challenge', updatedPrompt, lang);
            }
            if (!manualFields.includes('relatedParameters')) {
              if (!behaviorVal) {
                nextFields.relatedParameters = [];
              } else {
                const actionSrc =
                  behaviorVal.mode === 'custom'
                    ? (behaviorVal.customText ?? '').trim()
                    : (behaviorVal.action ?? '').trim();
                const dirSrc =
                  behaviorVal.mode === 'custom'
                    ? undefined
                    : (behaviorVal.direction ?? '').trim();
                const { params } = buildChallengeBehaviorDefaults(
                  actionSrc,
                  summary || nextNote,
                  lang,
                  dirSrc,
                );
                nextFields.relatedParameters = params;
              }
            }
          }

          // Bottom-up sync: Outcome Related Properties -> front card [Target] + [Change] + asset binding
          if (n.kind === 'outcome' && key === 'relatedProperties') {
            const rules = (value as OutcomePropertyRule[] | undefined) ?? [];
            const primaryRule = rules[0];
            if (primaryRule) {
              const entry = scopedVariables.find(
                (v) => v.variable.id === primaryRule.variableId,
              );
              if (entry) {
                const changeSummary = formatOutcomeRuleSummary(primaryRule, entry, lang);
                const p = nextPrompt ?? createDefaultPromptInput('outcome');
                if (p && p.mode !== 'custom') {
                  const updatedPrompt = {
                    ...p,
                    outcomeTargetLabel: entry.fullKey,
                    outcomeTargetKind: 'variable' as const,
                    outcomeTargetRef: entry.variable.id,
                    outcomeChange: changeSummary,
                  };
                  nextPrompt = updatedPrompt;
                  nextNote = composeNoteFromPromptInput('outcome', updatedPrompt, lang);
                }
                if (entry.assetId && !nextAssetIds.includes(entry.assetId)) {
                  nextAssetIds = [...nextAssetIds, entry.assetId];
                }
              }
            }
          }

          return {
            ...n,
            note: nextNote,
            promptInput: nextPrompt,
            assetId: nextAssetIds[0],
            assetIds: nextAssetIds,
            fields: nextFields,
            manualFields,
          };
        });
      commitBoardState(nextNodes, edgesRef.current, id);
    },
    [commitBoardState, lang, scopedVariables],
  );

  const handleResetNodeAutoFields = useCallback(
    (id: string) => {
      const nextNodes = nodesRef.current.map((n) => {
        if (n.id !== id) return n;
        let resetFields = inferCardFieldsFromText(n.kind, n.note, lang, {
          promptInput: n.promptInput,
          scopedVariables,
        });
        if (n.kind === 'outcome') {
          const isNewBeh =
            n.promptInput?.outcomeCategory === 'adding-behavior' ||
            (n.promptInput?.outcomeCategory === 'adding' &&
              n.promptInput?.outcomeAddingKind === 'behavior');
          const isChangeBeh =
            n.promptInput?.outcomeCategory === 'changing' &&
            n.promptInput?.outcomeChangingKind === 'behavior';
          const isChangeSpawn =
            n.promptInput?.outcomeCategory === 'changing' &&
            n.promptInput?.outcomeChangingKind === 'spawning';

          if (isNewBeh || isChangeBeh || isChangeSpawn) {
            const scopedCards = getScopedNodesForOutcome(n, nodesRef.current);
            const targetId =
              n.promptInput?.outcomeChangingTargetAssetId ?? n.fields.outcomeChangingAssetId;
            const targetAsset = targetId
              ? assetItems.find((a) => a.id === targetId)
              : undefined;
            resetFields = {
              ...resetFields,
              ...(targetId ? { outcomeChangingAssetId: targetId } : {}),
              ...(isNewBeh
                ? {
                    outcomeBehaviorChange: inferOutcomeNewBehavior({
                      asset: targetAsset,
                      nodes: scopedCards,
                      behaviorText: n.promptInput?.outcomeNewBehaviorText ?? '',
                      lang,
                    }),
                  }
                : isChangeBeh
                  ? {
                      outcomeBehaviorChange: inferOutcomeBehaviorChange({
                        asset: targetAsset,
                        nodes: scopedCards,
                        targetCardId: n.promptInput?.outcomeBehaviorCardId,
                        changeText: n.promptInput?.outcomeBehaviorChangeText ?? '',
                        lang,
                      }),
                    }
                  : {
                      outcomeSpawningChange: inferOutcomeSpawningChange({
                        asset: targetAsset,
                        nodes: scopedCards,
                        changeText: n.promptInput?.outcomeSpawningChangeText ?? '',
                        lang,
                      }),
                    }),
            };
          }
        }
        return {
          ...n,
          fields: resetFields,
          manualFields: [],
        };
      });
      commitBoardState(nextNodes, edgesRef.current, id);
    },
    [assetItems, commitBoardState, lang, scopedVariables],
  );

  const handleDeleteNode = useCallback(
    (id: string) => {
      const prevNodes = nodesRef.current;
      const ownerGroupId = findOwningSharedGroupId(id, prevNodes);
      const deleted = prevNodes.find((n) => n.id === id);
      const fallbackParent = deleted?.parentId ?? null;
      const nextNodes = prevNodes
        .filter((n) => n.id !== id)
        .map((n) => (n.parentId === id ? { ...n, parentId: fallbackParent } : n));
      const nextEdges = edgesRef.current.filter(
        (e) => e.fromId !== id && e.toId !== id,
      );
      commitBoardState(
        nextNodes,
        nextEdges,
        ownerGroupId && ownerGroupId !== id ? ownerGroupId : null,
      );
      setSelectedNodeId((prev) => (prev === id ? null : prev));
    },
    [commitBoardState],
  );

  const handleConnectNodes = useCallback(
    (
      fromId: string | null,
      toId: string,
      entryOffset?: { dx: number; dy: number },
    ): string | null => {
      if (fromId !== null && fromId === toId) return null;
      const prevEdges = edgesRef.current;
      const fromNode = fromId
        ? nodesRef.current.find((n) => n.id === fromId)
        : undefined;
      const toNode = nodesRef.current.find((n) => n.id === toId);
      // Flow Control only acts on Groups: only incoming arrows from a Group are permitted
      if (toNode?.kind === 'flow-control' && (fromId === null || fromNode?.kind !== 'group')) {
        return null;
      }
      const edgeType: EdgeType =
        fromId === null ? 'flow' : inferDefaultEdgeType(fromNode, toNode);

      if (
        fromId !== null &&
        prevEdges.some(
          (e) =>
            (e.fromId === fromId && e.toId === toId) ||
            (edgeType === 'association' && e.fromId === toId && e.toId === fromId),
        )
      ) {
        markCardsConnected();
        return null;
      }
      const newEdgeId = `e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      const nextEdges: BoardEdge[] = [
        ...prevEdges,
        {
          id: newEdgeId,
          fromId,
          toId,
          edgeType,
          ...(fromId === null && entryOffset ? { entryOffset } : {}),
        },
      ];
      const ownerTo = findOwningSharedGroupId(toId, nodesRef.current);
      const shouldSync =
        ownerTo !== null &&
        ownerTo !== toId &&
        (fromId === null ||
          findOwningSharedGroupId(fromId, nodesRef.current) === ownerTo);
      commitBoardState(nodesRef.current, nextEdges, shouldSync ? ownerTo : null);
      markCardsConnected();
      return newEdgeId;
    },
    [commitBoardState, markCardsConnected],
  );

  const handleUpdateEntryEdgeOffset = useCallback(
    (edgeId: string, entryOffset: { dx: number; dy: number }) => {
      const prevEdges = edgesRef.current;
      const edge = prevEdges.find((e) => e.id === edgeId && e.fromId === null);
      if (!edge) return;
      const nextEdges = prevEdges.map((e) =>
        e.id === edgeId && e.fromId === null
          ? {
              ...e,
              entryOffset: {
                dx: Math.round(entryOffset.dx),
                dy: Math.round(entryOffset.dy),
              },
            }
          : e,
      );
      const ownerTo = findOwningSharedGroupId(edge.toId, nodesRef.current);
      commitBoardState(
        nodesRef.current,
        nextEdges,
        ownerTo && ownerTo !== edge.toId ? ownerTo : null,
      );
    },
    [commitBoardState],
  );

  const handleUpdateEdgeCondition = useCallback(
    (
      edgeId: string,
      condition: string,
      conditionGroup?: EdgeConditionGroup,
      options?: { scope?: 'single' | 'shared' },
    ) => {
      const prevEdges = edgesRef.current;
      const edge = prevEdges.find((e) => e.id === edgeId);
      const sharedId = edge?.sharedConditionId;
      const cleanCondition = condition ? condition : undefined;
      const cleanGroup =
        condition && conditionGroup && conditionGroup.clauses.length > 0
          ? conditionGroup
          : undefined;

      let nextEdges: BoardEdge[];
      if (!cleanCondition || options?.scope === 'single') {
        // Clearing a condition or saving as independent ONLY affects this specific edge
        const updated = prevEdges.map((e) =>
          e.id === edgeId
            ? {
                ...e,
                condition: cleanCondition,
                conditionGroup: cleanGroup,
                sharedConditionId: undefined,
              }
            : e,
        );
        const remainingSameGroup = sharedId
          ? updated.filter((e) => e.sharedConditionId === sharedId)
          : [];
        nextEdges =
          sharedId && remainingSameGroup.length <= 1
            ? updated.map((e) =>
                e.sharedConditionId === sharedId
                  ? { ...e, sharedConditionId: undefined }
                  : e,
              )
            : updated;
      } else {
        nextEdges = prevEdges.map((e) => {
          const matches = sharedId ? e.sharedConditionId === sharedId : e.id === edgeId;
          if (!matches) return e;
          return {
            ...e,
            condition: cleanCondition,
            conditionGroup: cleanGroup,
          };
        });
      }

      let syncOwner: string | null = null;
      if (edge) {
        const ownerTo = findOwningSharedGroupId(edge.toId, nodesRef.current);
        if (
          ownerTo &&
          ownerTo !== edge.toId &&
          (edge.fromId === null ||
            (edge.fromId !== ownerTo &&
              findOwningSharedGroupId(edge.fromId, nodesRef.current) === ownerTo))
        ) {
          syncOwner = ownerTo;
        }
      }
      commitBoardState(nodesRef.current, nextEdges, syncOwner);
      markCardsConnected();
    },
    [commitBoardState, markCardsConnected],
  );

  const handleBranchFromSharedCondition = useCallback(
    (sourceEdgeId: string, targetId: string): string | null => {
      const prevEdges = edgesRef.current;
      const sourceEdge = prevEdges.find((e) => e.id === sourceEdgeId);
      if (!sourceEdge) return null;
      if (sourceEdge.fromId !== null && sourceEdge.fromId === targetId) return null;

      const hasCond = Boolean(
        sourceEdge.condition?.trim() || sourceEdge.conditionGroup?.clauses.length,
      );
      if (!hasCond) return null;

      const sharedId =
        sourceEdge.sharedConditionId ??
        `sc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

      const existingTargetEdge = prevEdges.find(
        (e) => e.fromId === sourceEdge.fromId && e.toId === targetId,
      );

      let resultEdgeId: string;
      let nextEdges: BoardEdge[];
      if (existingTargetEdge) {
        resultEdgeId = existingTargetEdge.id;
        nextEdges = prevEdges.map((e) => {
          if (e.id === sourceEdge.id) {
            return { ...e, edgeType: 'flow' as EdgeType, sharedConditionId: sharedId };
          }
          if (e.id === existingTargetEdge.id) {
            return {
              ...e,
              edgeType: 'flow' as EdgeType,
              condition: sourceEdge.condition,
              conditionGroup: sourceEdge.conditionGroup,
              sharedConditionId: sharedId,
            };
          }
          return e;
        });
      } else {
        resultEdgeId = `e-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
        nextEdges = prevEdges.map((e) =>
          e.id === sourceEdge.id
            ? { ...e, edgeType: 'flow' as EdgeType, sharedConditionId: sharedId }
            : e,
        );
        nextEdges.push({
          id: resultEdgeId,
          fromId: sourceEdge.fromId,
          toId: targetId,
          edgeType: 'flow',
          entryOffset: sourceEdge.entryOffset ? { ...sourceEdge.entryOffset } : undefined,
          condition: sourceEdge.condition,
          conditionGroup: sourceEdge.conditionGroup,
          sharedConditionId: sharedId,
        });
      }

      let syncOwner: string | null = null;
      const ownerTo = findOwningSharedGroupId(targetId, nodesRef.current);
      if (
        ownerTo &&
        ownerTo !== targetId &&
        (sourceEdge.fromId === null ||
          (sourceEdge.fromId !== ownerTo &&
            findOwningSharedGroupId(sourceEdge.fromId, nodesRef.current) === ownerTo))
      ) {
        syncOwner = ownerTo;
      }

      commitBoardState(nodesRef.current, nextEdges, syncOwner);
      markCardsConnected();
      return resultEdgeId;
    },
    [commitBoardState, markCardsConnected],
  );

  const handleLinkEdgeToSharedCondition = useCallback(
    (edgeId: string, donorEdgeId: string) => {
      const prevEdges = edgesRef.current;
      const targetEdge = prevEdges.find((e) => e.id === edgeId);
      const donorEdge = prevEdges.find((e) => e.id === donorEdgeId);
      if (!targetEdge || !donorEdge || targetEdge.id === donorEdge.id) return;
      if (targetEdge.fromId !== donorEdge.fromId) return;

      const oldSharedId = targetEdge.sharedConditionId;
      const sharedId =
        donorEdge.sharedConditionId ??
        `sc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

      const linked = prevEdges.map((e) => {
        if (e.id === donorEdge.id) {
          return { ...e, edgeType: 'flow' as EdgeType, sharedConditionId: sharedId };
        }
        if (e.id === targetEdge.id) {
          return {
            ...e,
            edgeType: 'flow' as EdgeType,
            condition: donorEdge.condition,
            conditionGroup: donorEdge.conditionGroup,
            sharedConditionId: sharedId,
          };
        }
        return e;
      });
      const remainingOld =
        oldSharedId && oldSharedId !== sharedId
          ? linked.filter((e) => e.sharedConditionId === oldSharedId)
          : [];
      const nextEdges =
        oldSharedId && oldSharedId !== sharedId && remainingOld.length <= 1
          ? linked.map((e) =>
              e.sharedConditionId === oldSharedId
                ? { ...e, sharedConditionId: undefined }
                : e,
            )
          : linked;
      commitBoardState(nodesRef.current, nextEdges, null);
      markCardsConnected();
    },
    [commitBoardState, markCardsConnected],
  );

  const handleDetachSharedCondition = useCallback(
    (edgeId: string, clearDetachedEdge = false) => {
      const prevEdges = edgesRef.current;
      const edge = prevEdges.find((e) => e.id === edgeId);
      if (!edge?.sharedConditionId) return;
      const sharedId = edge.sharedConditionId;
      const afterDetach = prevEdges.map((e) =>
        e.id === edgeId
          ? clearDetachedEdge
            ? {
                ...e,
                condition: undefined,
                conditionGroup: undefined,
                sharedConditionId: undefined,
              }
            : { ...e, sharedConditionId: undefined }
          : e,
      );
      const remainingSameGroup = afterDetach.filter(
        (e) => e.sharedConditionId === sharedId,
      );
      const finalEdges =
        remainingSameGroup.length <= 1
          ? afterDetach.map((e) =>
              e.sharedConditionId === sharedId
                ? { ...e, sharedConditionId: undefined }
                : e,
            )
          : afterDetach;
      commitBoardState(nodesRef.current, finalEdges, null);
    },
    [commitBoardState],
  );

  const handleUpdateEdgeType = useCallback(
    (edgeId: string, nextEdgeType: EdgeType) => {
      const prevEdges = edgesRef.current;
      const edge = prevEdges.find((e) => e.id === edgeId);
      if (!edge || edge.fromId === null) return;
      const sharedId = edge.sharedConditionId;
      const afterType = prevEdges.map((e) =>
        e.id === edgeId
          ? {
              ...e,
              edgeType: nextEdgeType,
              sharedConditionId: nextEdgeType === 'association' ? undefined : e.sharedConditionId,
            }
          : e,
      );
      const remainingSameGroup = sharedId
        ? afterType.filter((e) => e.sharedConditionId === sharedId)
        : [];
      const nextEdges =
        sharedId && remainingSameGroup.length <= 1
          ? afterType.map((e) =>
              e.sharedConditionId === sharedId
                ? { ...e, sharedConditionId: undefined }
                : e,
            )
          : afterType;
      let syncOwner: string | null = null;
      const ownerTo = findOwningSharedGroupId(edge.toId, nodesRef.current);
      if (
        ownerTo &&
        ownerTo !== edge.toId &&
        edge.fromId !== ownerTo &&
        findOwningSharedGroupId(edge.fromId, nodesRef.current) === ownerTo
      ) {
        syncOwner = ownerTo;
      }
      commitBoardState(nodesRef.current, nextEdges, syncOwner);
    },
    [commitBoardState],
  );

  const handleDeleteEdge = useCallback(
    (edgeId: string) => {
      const prevEdges = edgesRef.current;
      const edge = prevEdges.find((e) => e.id === edgeId);
      const sharedId = edge?.sharedConditionId;
      const filtered = prevEdges.filter((e) => e.id !== edgeId);
      const remainingSameGroup = sharedId
        ? filtered.filter((e) => e.sharedConditionId === sharedId)
        : [];
      const nextEdges =
        sharedId && remainingSameGroup.length <= 1
          ? filtered.map((e) =>
              e.sharedConditionId === sharedId
                ? { ...e, sharedConditionId: undefined }
                : e,
            )
          : filtered;
      let syncOwner: string | null = null;
      if (edge) {
        const ownerTo = findOwningSharedGroupId(edge.toId, nodesRef.current);
        if (
          ownerTo &&
          ownerTo !== edge.toId &&
          (edge.fromId === null ||
            (edge.fromId !== ownerTo &&
              findOwningSharedGroupId(edge.fromId, nodesRef.current) === ownerTo))
        ) {
          syncOwner = ownerTo;
        }
      }
      commitBoardState(nodesRef.current, nextEdges, syncOwner);
    },
    [commitBoardState],
  );

  const currentGame = useCallback((name = projectName, id = projectId): SavedGameProject => ({
    id, name, updatedAt: Date.now(), nodes: nodesRef.current, edges: edgesRef.current,
    comboFrames: comboFramesRef.current, assetFolders: assetFoldersRef.current, assetItems: assetItemsRef.current,
    mediaAssets: mediaAssetsRef.current, globalVariables: globalVariablesRef.current,
    unlockedVisualEffects: unlockedVisualEffectsRef.current, gameFeeling: gameFeelingRef.current.trim() || undefined,
    guidanceProgress: guidanceProgressRef.current,
    scenes: sceneDrafts,
  }), [projectId, projectName, sceneDrafts]);
  useEffect(() => {
    const hasProgressChange =
      guidanceProgressSnapshot.phase !== 'ask-hero' ||
      Boolean(guidanceProgressSnapshot.dismissed) ||
      Boolean(guidanceProgressSnapshot.completed);
    if (!initialProject && !nodes.length && !assetItems.length && !stageHistory.past.length && !globalVariables.length && !hasProgressChange) return;
    const timer = window.setTimeout(() => {
      void saveGameProject(currentGame()).catch(() => setProjectError(lang === 'zh' ? '自动保存失败' : 'Autosave failed'));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [currentGame, nodes, edges, assetItems, assetFolders, comboFrames, globalVariables, mediaAssets, unlockedVisualEffects, gameFeeling, guidanceProgressSnapshot, initialProject, stageHistory.past.length, lang]);

  const saveCurrentGameWithName = useCallback(
    async (nameOverride?: string, saveAsNewCopy = false) => {
      const targetName = (nameOverride ?? projectName).trim() || t.defaultProject;
      const targetId = saveAsNewCopy ? createNewProjectId() : projectId;
      let updated: SavedGameProject[];
      try {
        updated = await saveGameProject(currentGame(targetName, targetId));
        setProjectError('');
      } catch {
        setProjectError(lang === 'zh' ? '项目保存失败，可以导出备份。' : 'Save failed. You can export a backup.');
        return false;
      }
      if (saveAsNewCopy) setProjectId(targetId);
      setProjectName(targetName);
      setHasRenamedProject(true);
      setSavedProjects(updated);
      setActiveProjectId(targetId);
      setIsDirty(false);
      setSaveToast(true);
      if (saveToastTimerRef.current !== null) {
        window.clearTimeout(saveToastTimerRef.current);
      }
      saveToastTimerRef.current = window.setTimeout(() => {
        setSaveToast(false);
        saveToastTimerRef.current = null;
      }, 2200);
      return true;
    },
    [currentGame, lang, projectId, projectName, t.defaultProject],
  );

  const handleSaveGame = useCallback(() => {
    saveCurrentGameWithName(undefined, false);
  }, [saveCurrentGameWithName]);

  const showGuidanceContext = useCallback((progress: GuidanceProgressState) => {
    const { phase, heroAssetId, objectAssetId, outcomeEdgeId } = progress;
    if (phase === 'name-hero' || phase === 'name-object') {
      const assetId = phase === 'name-hero' ? heroAssetId : objectAssetId;
      if (assetId && assetItemsRef.current.some(asset => asset.id === assetId)) {
        setLeftOpen(true);
        setSelectedAssetId(assetId);
        setAssetEditorTab('looks');
      } else {
        setGuidancePhase(phase === 'name-hero' ? 'ask-hero' : 'ask-object');
      }
    } else if (
      phase.startsWith('play-') || phase === 'discover-need-condition'
    ) {
      setRightOpen(true);
    } else if (phase === 'tool-help-tip') {
      setLeftOpen(true);
      setRightOpen(true);
    } else if ((phase === 'edge-type-tip' || phase === 'add-edge-condition') && outcomeEdgeId) {
      setBoardFocusTarget({ edgeId: outcomeEdgeId, nonce: Date.now() });
    }
  }, []);

  useEffect(() => {
    if (initialProject?.guidanceProgress && !initialProject.guidanceProgress.dismissed) {
      showGuidanceContext(guidanceProgressRef.current);
    }
  }, [initialProject, showGuidanceContext]);

  const handleLoadProject = useCallback(
    (proj: SavedGameProject) => {
      const nextNodes = proj.nodes ?? [];
      const nextEdges = proj.edges ?? [];
      const nextComboFrames = proj.comboFrames ?? [];
      const nextFolders = ensureGameUiDefaultFolders(proj.assetFolders ?? []);
      const nextItems = proj.assetItems;
      const nextMedia = proj.mediaAssets ?? [];
      const nextGlobals = proj.globalVariables ?? [];
      const nextEffects = proj.unlockedVisualEffects ?? [];

      if (guidanceCelebrateTimerRef.current !== null) {
        window.clearTimeout(guidanceCelebrateTimerRef.current);
        guidanceCelebrateTimerRef.current = null;
      }
      setStageLoadId(value => value + 1);
      dispatchStageHistory({ type: 'load', scenes: proj.scenes?.length ? proj.scenes : [createScene(lang === 'zh' ? '第一关' : 'Level 1', lang === 'zh' ? '玩家出生点' : 'Player spawn')] });
      setStageAssetDraft(null);
      setStageAssetPick(null);
      setStageBoardSelection(undefined);
      setProjectId(proj.id);
      setProjectName(proj.name || COPY[lang].studio.defaultProject);
      setHasRenamedProject(true);
      assetFoldersRef.current = nextFolders;
      assetItemsRef.current = nextItems;
      mediaAssetsRef.current = nextMedia;
      unlockedVisualEffectsRef.current = nextEffects;
      globalVariablesRef.current = nextGlobals;
      comboFramesRef.current = nextComboFrames;

      setAssetFolders(nextFolders);
      setAssetItems(nextItems);
      setMediaAssets(nextMedia);
      setUnlockedVisualEffects(nextEffects);
      setGlobalVariables(nextGlobals);
      const nextFeeling = proj.gameFeeling ?? '';
      gameFeelingRef.current = nextFeeling;
      setGameFeeling(nextFeeling);
      setPlayValues({});
      setComboFrames(nextComboFrames);
      commitBoardState(nextNodes, nextEdges, null, { recordHistory: false });
      resetHistory({
        nodes: nextNodes,
        edges: nextEdges,
        comboFrames: nextComboFrames,
        assetFolders: nextFolders,
        assetItems: nextItems,
        mediaAssets: nextMedia,
        globalVariables: nextGlobals,
        unlockedVisualEffects: nextEffects,
      });
      setSelectedNodeId(null);
      setSelectedAssetId(null);
      setStateManagerOpen(false);
      if (proj.guidanceProgress) {
        const gp = proj.guidanceProgress;
        const normalizedPhase = normalizeGuidancePhase(gp.phase);
        const isDone = normalizedPhase === 'done';
        setGuidancePhase(normalizedPhase);
        setGuidanceDismissed(Boolean(gp.dismissed && !isDone));
        setGuidanceCompleted(Boolean(gp.completed || isDone));
        setGuidedHeroAssetId(gp.heroAssetId ?? null);
        setGuidedObjectAssetId(gp.objectAssetId ?? null);
        setGuidedActionChoice(gp.actionChoice ?? null);
        setGuidedChallengeChoice(gp.challengeChoice ?? null);
        setGuidedActionNodeId(gp.actionNodeId ?? null);
        setGuidedChallengeNodeId(gp.challengeNodeId ?? null);
        setGuidedOutcomeNodeId(gp.outcomeNodeId ?? null);
        setGuidedOutcomeEdgeId(gp.outcomeEdgeId ?? null);
        setGuidedOutcomeDimension(gp.outcomeDimension ?? null);
        setGuidedScoreInitial(gp.scoreInitial ?? 0);
        setGuidedScoreDelta(gp.scoreDelta ?? 10);
        if (!gp.dismissed) showGuidanceContext({ ...gp, phase: normalizedPhase });
      } else {
        const hasContent = nextNodes.length > 0 || nextItems.length > 0;
        setGuidancePhase(hasContent ? 'done' : 'ask-hero');
        setGuidanceDismissed(false);
        setGuidanceCompleted(hasContent);
        setGuidedHeroAssetId(null);
        setGuidedObjectAssetId(null);
        setGuidedActionChoice(null);
        setGuidedChallengeChoice(null);
        setGuidedActionNodeId(null);
        setGuidedChallengeNodeId(null);
        setGuidedOutcomeNodeId(null);
        setGuidedOutcomeEdgeId(null);
        setGuidedOutcomeDimension(null);
        setGuidedScoreInitial(0);
        setGuidedScoreDelta(10);
      }
      setGuidedOutcomeTriggerCount(0);
      setGuidedPlayActionCount(0);
      setIsDirty(false);
      setSpotlightStage(nextNodes.length > 0 || proj.guidanceProgress ? 'free' : 'focus-build');
      setChecklist({
        addedFirstCard: nextNodes.length > 0,
        connectedCards: nextEdges.length > 0,
        testedInPlay: nextNodes.length > 0,
      });
      setActiveProjectId(proj.id);
      setActiveTopMenu(null);
      setOpenGamesModalOpen(false);
      setAllAssetsOpen(false);
      setAllAssetsPickingTarget(null);
      setSavePromptModal(null);
      setSaveAsModal(null);
    },
    [commitBoardState, lang, resetHistory, showGuidanceContext],
  );

  const handleDeleteSavedProjectItem = useCallback((id: string) => {
    void deleteSavedProject(id).then(setSavedProjects).catch(() => setProjectError(COPY[lang].studio.defaultProject + (lang === 'zh' ? ' 删除失败' : ' could not be deleted')));
  }, [lang]);

  const handleFileOpen = useCallback(() => {
    setActiveTopMenu(null);
    setSavedProjects(loadSavedProjects());
    if (isDirty) {
      setSavePromptModal({
        mode: 'open',
        draftName: projectName.trim() || t.defaultProject,
      });
      return;
    }
    setOpenGamesModalOpen(true);
  }, [isDirty, projectName, t.defaultProject]);

  const handleFileNew = useCallback(() => {
    setActiveTopMenu(null);
    if (isDirty) {
      setSavePromptModal({
        mode: 'new',
        draftName: projectName.trim() || t.defaultProject,
      });
      return;
    }
    setActiveProjectId(null);
    onNewGameChooseStart();
  }, [isDirty, onNewGameChooseStart, projectName, t.defaultProject]);

  const handleFileSaveAs = useCallback(() => {
    setActiveTopMenu(null);
    setSaveAsModal({
      draftName: projectName.trim() || t.defaultProject,
    });
  }, [projectName, t.defaultProject]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const lower = e.key.toLowerCase();
      if (lower === 's') {
        e.preventDefault();
        handleSaveGame();
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (lower === 'y' && !e.metaKey) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRedo, handleSaveGame, handleUndo]);

  const formatSavedDate = (ts: number) => {
    try {
      return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      return '';
    }
  };

  const handleRestartGuide = useCallback(() => {
    if (guidanceCelebrateTimerRef.current !== null) {
      window.clearTimeout(guidanceCelebrateTimerRef.current);
      guidanceCelebrateTimerRef.current = null;
    }
    setGuidedHeroAssetId(null);
    setGuidedObjectAssetId(null);
    setGuidedActionChoice(null);
    setGuidedChallengeChoice(null);
    setGuidedActionNodeId(null);
    setGuidedChallengeNodeId(null);
    setGuidedOutcomeNodeId(null);
    setGuidedOutcomeEdgeId(null);
    setGuidedOutcomeDimension(null);
    setGuidedOutcomeTriggerCount(0);
    setGuidedPlayActionCount(0);
    setSelectedAssetId(null);
    setStateManagerOpen(false);
    setSpotlightStage('free');
    setGuidanceDismissed(false);
    setGuidancePhase('ask-hero');
    setActiveTopMenu(null);
  }, []);

  const handlePauseGuide = useCallback(() => {
    if (guidanceCelebrateTimerRef.current !== null) {
      window.clearTimeout(guidanceCelebrateTimerRef.current);
      guidanceCelebrateTimerRef.current = null;
    }
    setGuidanceDismissed(true);
    setActiveTopMenu(null);
  }, []);

  const handleResumeGuide = useCallback(() => {
    setActiveTopMenu(null);
    if (guidancePhaseRef.current === 'done') {
      handleRestartGuide();
      return;
    }
    showGuidanceContext(guidanceProgressRef.current);
    setGuidanceDismissed(false);
  }, [handleRestartGuide, showGuidanceContext]);

  const isTopBarDimmed = spotlightStage !== 'free';

  return (
    <div
      ref={workspaceRef}
      onPointerMove={handleWorkspacePointerMove}
      onPointerUp={handleWorkspacePointerUp}
      onScroll={(e) => {
        if (e.currentTarget.scrollTop !== 0 || e.currentTarget.scrollLeft !== 0) {
          e.currentTarget.scrollTo(0, 0);
        }
      }}
      className={`h-screen w-screen overflow-clip flex flex-col bg-[#F8FAFC] ${
        activeSplitter ? 'select-none cursor-col-resize' : ''
      }`}
    >
      {/* Compact Studio Top Bar */}
      <header className="relative h-14 px-4 sm:px-5 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-4 shrink-0 z-30">
        {isTopBarDimmed && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[#0F172A]/18 pointer-events-none transition-opacity duration-300"
          />
        )}

        <div className="relative flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Tinker 550 Home"
            className="flex items-center shrink-0 rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14244B]"
          >
            {!logoError ? (
              <img
                src="/assets/aistudio/image_8e7dab7b.png"
                alt={COPY[lang].brandAlt}
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-8 w-auto object-contain mix-blend-multiply select-none"
              />
            ) : (
              <span className="font-display text-lg font-bold text-[#14244B] whitespace-nowrap">
                Tinker 550
              </span>
            )}
          </button>

          <span aria-hidden="true" className="text-[#CBD5E1] hidden sm:inline">
            /
          </span>

          <button
            type="button"
            onClick={onBackToChoose}
            className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#14244B] transition-colors whitespace-nowrap shrink-0 cursor-pointer rounded px-1.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14244B]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.backToChoose}</span>
          </button>

          <span aria-hidden="true" className="text-[#CBD5E1]">
            /
          </span>

          <input
            type="text"
            aria-label={t.projectAria}
            value={projectName}
            onChange={(e) => {
              setProjectName(e.target.value);
              setHasRenamedProject(true);
              setIsDirty(true);
            }}
            className="text-sm font-semibold text-[#14244B] bg-transparent hover:bg-[#F8FAFC] focus:bg-[#F8FAFC] border border-transparent focus:border-[#CBD5E1] rounded-lg px-2 py-1 min-w-[110px] max-w-[200px] truncate focus:outline-none transition-colors"
          />

          {saveToast && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[11px] font-semibold whitespace-nowrap shrink-0">
              <Check className="w-3 h-3" aria-hidden="true" />
              <span>{t.savedBadge}</span>
            </span>
          )}
        </div>

        <div
          ref={projectMenuContainerRef}
          className="relative flex items-center gap-2 shrink-0"
        >
          <input ref={importInput} type="file" accept=".json,application/json" className="hidden" aria-label={lang === 'zh' ? '导入项目文件' : 'Import project file'} onChange={async event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (!file) return;
            try { handleLoadProject(await importSavedProject(file)); setProjectError(''); }
            catch { setProjectError(lang === 'zh' ? '无法导入项目文件。' : 'Could not import the project file.'); }
          }} />
          {projectError && <small role="alert" className="text-rose-700">{projectError}</small>}
          {/* File Dropdown (Save / Save As / Open / New) */}
          <div className="relative group/toptool">
            <button
              type="button"
              onClick={() =>
                setActiveTopMenu((prev) => (prev === 'file' ? null : 'file'))
              }
              aria-expanded={activeTopMenu === 'file'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14244B] ${
                activeTopMenu === 'file'
                  ? 'bg-[#14244B] border-[#14244B] text-white'
                  : 'bg-white border-[#E2E8F0] text-[#14244B] hover:bg-[#F8FAFC]'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.fileMenu}</span>
              <ChevronDown className="w-3 h-3 opacity-70 shrink-0" aria-hidden="true" />
            </button>
            {activeTopMenu !== 'file' && (
              <div className="pointer-events-none opacity-0 group-hover/toptool:opacity-100 transition-opacity duration-150 absolute top-full right-0 mt-2 z-50 w-52">
                <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
                  <span className={STUDIO_TOOLTIP_TITLE}>{t.fileMenu}</span>
                  <span className={STUDIO_TOOLTIP_DESC}>
                    {lang === 'zh'
                      ? '管理游戏项目：保存、另存副本、打开已有游戏或新建项目。'
                      : 'Manage your project: save, save a copy, open saved games, or start new.'}
                  </span>
                </div>
              </div>
            )}

            {activeTopMenu === 'file' && (
              <div className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-xl border border-[#E2E8F0] shadow-[0_14px_34px_rgba(20,36,75,0.14)] p-1.5 z-50 space-y-0.5">
                <button type="button" className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold hover:bg-slate-50" onClick={() => { importInput.current?.click(); setActiveTopMenu(null); }}>{lang === 'zh' ? '导入项目' : 'Import project'}</button>
                <button type="button" className="w-full text-left px-2.5 py-2 rounded-lg text-xs font-semibold hover:bg-slate-50" onClick={() => { exportSavedProject(currentGame()); setActiveTopMenu(null); }}>{lang === 'zh' ? '导出项目' : 'Export project'}</button>
                <div className="relative group/menuitem">
                  <button
                    type="button"
                    onClick={() => {
                      handleSaveGame();
                      setActiveTopMenu(null);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#14244B] hover:bg-[#F8FAFC] cursor-pointer text-left"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Save className="w-3.5 h-3.5 text-[#4E9AE3]" aria-hidden="true" />
                      <span>{t.fileSave}</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#94A3B8] tabular-nums">
                      ⌘S
                    </span>
                  </button>
                  <div className="pointer-events-none opacity-0 group-hover/menuitem:opacity-100 transition-opacity duration-150 absolute right-full top-1/2 -translate-y-1/2 mr-2.5 z-60 w-48">
                    <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
                      <span className={STUDIO_TOOLTIP_ARROW_RIGHT} />
                      <span className="relative">
                        {lang === 'zh'
                          ? '把当前的画板与素材进度保存到这个游戏中。'
                          : 'Save your latest board and asset changes to this game.'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="relative group/menuitem">
                  <button
                    type="button"
                    onClick={handleFileSaveAs}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer text-left"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                    <span>{t.fileSaveAs}</span>
                  </button>
                  <div className="pointer-events-none opacity-0 group-hover/menuitem:opacity-100 transition-opacity duration-150 absolute right-full top-1/2 -translate-y-1/2 mr-2.5 z-60 w-48">
                    <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
                      <span className={STUDIO_TOOLTIP_ARROW_RIGHT} />
                      <span className="relative">
                        {lang === 'zh'
                          ? '用新名字另存一份当前游戏的独立副本。'
                          : 'Save a separate copy of this game under a new name.'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="my-1 border-t border-[#F1F5F9]" />

                <div className="relative group/menuitem">
                  <button
                    type="button"
                    onClick={handleFileOpen}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer text-left"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                    <span>{t.fileOpen}</span>
                  </button>
                  <div className="pointer-events-none opacity-0 group-hover/menuitem:opacity-100 transition-opacity duration-150 absolute right-full top-1/2 -translate-y-1/2 mr-2.5 z-60 w-48">
                    <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
                      <span className={STUDIO_TOOLTIP_ARROW_RIGHT} />
                      <span className="relative">
                        {lang === 'zh'
                          ? '打开并切换到你之前保存过的其他游戏。'
                          : 'Browse and open another game you saved earlier.'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="relative group/menuitem">
                  <button
                    type="button"
                    onClick={handleFileNew}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] cursor-pointer text-left"
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-[#48B5A3]" aria-hidden="true" />
                    <span>{t.fileNew}</span>
                  </button>
                  <div className="pointer-events-none opacity-0 group-hover/menuitem:opacity-100 transition-opacity duration-150 absolute right-full top-1/2 -translate-y-1/2 mr-2.5 z-60 w-48">
                    <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
                      <span className={STUDIO_TOOLTIP_ARROW_RIGHT} />
                      <span className="relative">
                        {lang === 'zh'
                          ? '从头创建一个全新的空白游戏项目。'
                          : 'Start fresh with a brand-new game project.'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Edit Dropdown on the Right (Undo / Redo) */}
          <div className="relative group/toptool">
            <button
              type="button"
              onClick={() =>
                setActiveTopMenu((prev) => (prev === 'edit' ? null : 'edit'))
              }
              aria-expanded={activeTopMenu === 'edit'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14244B] ${
                activeTopMenu === 'edit'
                  ? 'bg-[#14244B] border-[#14244B] text-white'
                  : 'bg-white border-[#E2E8F0] text-[#14244B] hover:bg-[#F8FAFC]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.editMenu}</span>
              <ChevronDown className="w-3 h-3 opacity-70 shrink-0" aria-hidden="true" />
            </button>
            {activeTopMenu !== 'edit' && (
              <div className="pointer-events-none opacity-0 group-hover/toptool:opacity-100 transition-opacity duration-150 absolute top-full right-0 mt-2 z-50 w-48">
                <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
                  <span className={STUDIO_TOOLTIP_TITLE}>{t.editMenu}</span>
                  <span className={STUDIO_TOOLTIP_DESC}>
                    {lang === 'zh'
                      ? '撤销或重做你刚刚做的操作。'
                      : 'Step backward (Undo) or forward (Redo) through recent edits.'}
                  </span>
                </div>
              </div>
            )}

            {activeTopMenu === 'edit' && (
              <div className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-xl border border-[#E2E8F0] shadow-[0_14px_34px_rgba(20,36,75,0.14)] p-1.5 z-50 space-y-0.5">
                <div className="relative group/menuitem">
                  <button
                    type="button"
                    disabled={!historyButtons.canUndo}
                    onClick={() => {
                      handleUndo();
                      setActiveTopMenu(null);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-left ${
                      historyButtons.canUndo
                        ? 'text-[#14244B] hover:bg-[#F8FAFC] cursor-pointer'
                        : 'text-[#CBD5E1] cursor-not-allowed'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.editUndo}</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#94A3B8] tabular-nums">
                      ⌘Z
                    </span>
                  </button>
                  <div className="pointer-events-none opacity-0 group-hover/menuitem:opacity-100 transition-opacity duration-150 absolute right-full top-1/2 -translate-y-1/2 mr-2.5 z-60 w-48">
                    <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
                      <span className={STUDIO_TOOLTIP_ARROW_RIGHT} />
                      <span className="relative">
                        {lang === 'zh'
                          ? '撤销上一步在画板、连线或素材里的修改。'
                          : 'Revert your last change on the board, connections, or assets.'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="relative group/menuitem">
                  <button
                    type="button"
                    disabled={!historyButtons.canRedo}
                    onClick={() => {
                      handleRedo();
                      setActiveTopMenu(null);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-left ${
                      historyButtons.canRedo
                        ? 'text-[#14244B] hover:bg-[#F8FAFC] cursor-pointer'
                        : 'text-[#CBD5E1] cursor-not-allowed'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.editRedo}</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#94A3B8] tabular-nums">
                      ⇧⌘Z
                    </span>
                  </button>
                  <div className="pointer-events-none opacity-0 group-hover/menuitem:opacity-100 transition-opacity duration-150 absolute right-full top-1/2 -translate-y-1/2 mr-2.5 z-60 w-48">
                    <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
                      <span className={STUDIO_TOOLTIP_ARROW_RIGHT} />
                      <span className="relative">
                        {lang === 'zh'
                          ? '恢复刚刚被撤销的那一步修改。'
                          : 'Re-apply the change you just undid.'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {spotlightStage === 'free' && (() => {
            const stepInfo = getGuidanceStepInfo(guidancePhase);
            const isPaused = guidanceDismissed && guidancePhase !== 'done';
            const isActiveNow = !guidanceDismissed && guidancePhase !== 'done';
            const isCompleted = guidancePhase === 'done';

            return (
              <div className="relative group/toptool">
                {isPaused ? (
                  <div className="inline-flex items-center rounded-lg border border-[#FCD34D] bg-[#FFFBEB] overflow-hidden shadow-xs">
                    <button
                      type="button"
                      onClick={handleResumeGuide}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14244B]"
                    >
                      <Play className="w-3 h-3 fill-current text-[#D97706]" aria-hidden="true" />
                      <span>{lang === 'zh' ? '继续引导' : 'Resume Guide'}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#FDE68A]/80 text-[#92400E] font-mono text-[10px] font-bold tabular-nums leading-none">
                        {stepInfo.step}/{stepInfo.total}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveTopMenu((prev) => (prev === 'guide' ? null : 'guide'))
                      }
                      aria-label={lang === 'zh' ? '新手引导选项' : 'Tutorial options'}
                      aria-expanded={activeTopMenu === 'guide'}
                      className="px-1.5 py-1.5 border-l border-[#FCD34D]/80 text-[#92400E] hover:bg-[#FEF3C7] transition-colors cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setActiveTopMenu((prev) => (prev === 'guide' ? null : 'guide'))
                    }
                    aria-expanded={activeTopMenu === 'guide'}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14244B] ${
                      activeTopMenu === 'guide'
                        ? 'bg-[#14244B] border-[#14244B] text-white'
                        : isActiveNow
                          ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E] hover:bg-[#FEF3C7]'
                          : 'bg-white border-transparent text-[#475569] hover:text-[#14244B] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Compass
                      className={`w-3.5 h-3.5 shrink-0 ${
                        activeTopMenu === 'guide'
                          ? 'text-[#FBC53D]'
                          : isActiveNow
                            ? 'text-[#D97706]'
                            : 'text-[#4E9AE3]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{lang === 'zh' ? '新手引导' : 'Tutorial'}</span>
                    {isActiveNow && (
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold tabular-nums leading-none ${
                          activeTopMenu === 'guide'
                            ? 'bg-white/15 text-[#FDE68A]'
                            : 'bg-[#FDE68A]/80 text-[#92400E]'
                        }`}
                      >
                        {stepInfo.step}/{stepInfo.total}
                      </span>
                    )}
                    {isCompleted && guidanceCompleted && (
                      <span
                        className={`w-4 h-4 rounded-full inline-flex items-center justify-center ${
                          activeTopMenu === 'guide'
                            ? 'bg-[#10B981]/25 text-[#6EE7B7]'
                            : 'bg-[#DCFCE7] text-[#15803D]'
                        }`}
                        aria-hidden="true"
                      >
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <ChevronDown className="w-3 h-3 opacity-70 shrink-0" aria-hidden="true" />
                  </button>
                )}

                {activeTopMenu !== 'guide' && (
                  <div className="pointer-events-none opacity-0 group-hover/toptool:opacity-100 transition-opacity duration-150 absolute top-full right-0 mt-2 z-50 w-56">
                    <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
                      <span className={STUDIO_TOOLTIP_TITLE}>
                        {lang === 'zh' ? '新手引导' : 'Interactive Tutorial'}
                      </span>
                      <span className={STUDIO_TOOLTIP_DESC}>
                        {isPaused
                          ? lang === 'zh'
                            ? `已暂停在第 ${stepInfo.step}/${stepInfo.total} 步，点击直接继续上次进度。`
                            : `Paused at step ${stepInfo.step}/${stepInfo.total}. Click to pick up right where you left off.`
                          : isActiveNow
                            ? lang === 'zh'
                              ? `当前进行到第 ${stepInfo.step}/${stepInfo.total} 步，可随时暂存进度或从头重来。`
                              : `Currently on step ${stepInfo.step}/${stepInfo.total}. Pause anytime without losing progress.`
                            : lang === 'zh'
                              ? '随时打开或重新开始分步互动新手引导。'
                              : 'Open or restart the step-by-step interactive tutorial anytime.'}
                      </span>
                    </div>
                  </div>
                )}

                {activeTopMenu === 'guide' && (
                  <div className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-xl border border-[#E2E8F0] shadow-[0_14px_34px_rgba(20,36,75,0.14)] p-1.5 z-50 space-y-0.5">
                    <div className="px-2.5 py-1.5 border-b border-[#F1F5F9] mb-1">
                      <div className="text-[11px] font-bold text-[#14244B]">
                        {isCompleted
                          ? lang === 'zh'
                            ? '新手引导已完成'
                            : 'Tutorial completed'
                          : isPaused
                            ? lang === 'zh'
                              ? `已保存进度 · 第 ${stepInfo.step}/${stepInfo.total} 步`
                              : `Progress saved · Step ${stepInfo.step}/${stepInfo.total}`
                            : lang === 'zh'
                              ? `正在引导 · 第 ${stepInfo.step}/${stepInfo.total} 步`
                              : `In progress · Step ${stepInfo.step}/${stepInfo.total}`}
                      </div>
                      <div className="text-[10.5px] text-[#64748B] mt-0.5 leading-snug">
                        {lang === 'zh'
                          ? '鼠标悬停在各工具名称或图标上即可查看作用。'
                          : 'Hover any tool name or icon to see what it does.'}
                      </div>
                    </div>

                    {isPaused && (
                      <button
                        type="button"
                        onClick={handleResumeGuide}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#14244B] hover:bg-[#FFFBEB] text-left cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 text-[#D97706] fill-current shrink-0" aria-hidden="true" />
                        <span>
                          {lang === 'zh'
                            ? `继续上次进度 (第 ${stepInfo.step}/${stepInfo.total} 步)`
                            : `Resume (Step ${stepInfo.step}/${stepInfo.total})`}
                        </span>
                      </button>
                    )}

                    {isActiveNow && (
                      <button
                        type="button"
                        onClick={handlePauseGuide}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#14244B] hover:bg-[#F8FAFC] text-left cursor-pointer"
                      >
                        <Pause className="w-3.5 h-3.5 text-[#475569] shrink-0" aria-hidden="true" />
                        <span>
                          {lang === 'zh'
                            ? '暂时收起（保留进度）'
                            : 'Pause (keep progress)'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleRestartGuide}
                      className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-[#475569] hover:text-[#14244B] hover:bg-[#F8FAFC] text-left cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {isCompleted
                          ? lang === 'zh'
                            ? '重新开始引导'
                            : 'Restart Tutorial'
                          : lang === 'zh'
                            ? '从第 1 步重新开始'
                            : 'Restart from Step 1'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="relative group/toptool">
            <div
              role="group"
              aria-label="Language switcher"
              className="inline-flex items-center p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0] shrink-0"
            >
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lang === 'en'
                    ? 'bg-white text-[#14244B] shadow-xs'
                    : 'text-[#475569] hover:text-[#14244B]'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('zh')}
                aria-pressed={lang === 'zh'}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lang === 'zh'
                    ? 'bg-white text-[#14244B] shadow-xs'
                    : 'text-[#475569] hover:text-[#14244B]'
                }`}
              >
                中文
              </button>
            </div>
            <div className="pointer-events-none opacity-0 group-hover/toptool:opacity-100 transition-opacity duration-150 absolute top-full right-0 mt-2 z-50 w-48">
              <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
                <span className={STUDIO_TOOLTIP_TITLE}>
                  {lang === 'zh' ? '界面语言' : 'Language'}
                </span>
                <span className={STUDIO_TOOLTIP_DESC}>
                  {lang === 'zh'
                    ? '在中英文界面之间切换。'
                    : 'Switch interface language between English and Chinese.'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main 3-Panel Studio Body */}
      <div className="relative flex-1 flex min-h-0 overflow-clip">
        {/* Full-workspace spotlight dim overlay during focused naming steps */}
        {isGuidanceActive &&
          (guidancePhase === 'name-hero' || guidancePhase === 'name-object') && (
          <div
            aria-hidden="true"
            className="absolute inset-0 z-[45] bg-[#0F172A]/48 backdrop-blur-[1px] transition-opacity duration-300"
          />
        )}

        {/* Contextual Floating Tutorial (Pure Yellow-Cat Guidance; tool guides live in "?" buttons) */}
        {isGuidanceActive && (
        <FloatingGuidance
          lang={lang}
          phase={guidancePhase}
          focusedEdgeId={guidedOutcomeEdgeId}
          heroAsset={
            guidedHeroAssetId
              ? assetItems.find((a) => a.id === guidedHeroAssetId) ?? null
              : null
          }
          objectAsset={
            guidedObjectAssetId
              ? assetItems.find((a) => a.id === guidedObjectAssetId) ?? null
              : null
          }
          chosenAction={guidedActionChoice}
          chosenChallenge={guidedChallengeChoice}
          chosenOutcomeDimension={guidedOutcomeDimension}
          guidedScoreInitial={guidedScoreInitial}
          guidedScoreDelta={guidedScoreDelta}
          liveScoreValue={(() => {
            const sv = scopedVariables.find(
              (v) => v.variable.type === 'number' && /^(score|分数)$/i.test(v.variable.name.trim()),
            );
            return sv ? Number(sv.playValue) : null;
          })()}
          outcomeConnectedFrom={(() => {
            const targetEdge =
              (guidedOutcomeEdgeId ? edges.find((e) => e.id === guidedOutcomeEdgeId) : undefined) ??
              (guidedOutcomeNodeId
                ? edges.find(
                    (e) => e.toId === guidedOutcomeNodeId && e.fromId === guidedChallengeNodeId,
                  ) ?? edges.find((e) => e.toId === guidedOutcomeNodeId)
                : undefined);
            if (!targetEdge) return null;
            if (targetEdge.fromId === guidedChallengeNodeId) return 'challenge';
            if (targetEdge.fromId === guidedActionNodeId) return 'action';
            return null;
          })()}
          outcomeTriggerCount={guidedOutcomeTriggerCount}
          gameFeeling={gameFeeling}
          actionKeyLabel={(() => {
            const guidedNode = guidedActionNodeId
              ? nodes.find((n) => n.id === guidedActionNodeId)
              : null;
            if (guidedNode?.fields.keyBinding) return guidedNode.fields.keyBinding;
            if (guidedActionChoice === 'move') return 'ArrowLeft/ArrowRight';
            if (guidedActionChoice === 'fire') return 'F';
            return 'Space';
          })()}
          playMode={studioPlayMode}
          playActionCount={guidedPlayActionCount}
          playTargetCount={GUIDANCE_PLAY_TARGET_COUNT}
          cardAnchorLeftPx={
            selectedAssetId
              ? (leftOpen ? leftWidth + 14 : 56) + 372 + 16
              : (leftOpen ? leftWidth + 18 : 60)
          }
          playPanelWidthPx={rightOpen ? rightWidth : 44}
          onSelectHeroPreset={handleSelectGuidanceHero}
          onRenameHero={handleRenameGuidedHero}
          onFinishNamingHero={() => {
            setSelectedAssetId(null);
            setGuidancePhase('ask-action');
          }}
          onSelectHeroAction={handleSelectGuidanceAction}
          onStartPlayTry={() => {
            setRightOpen(true);
            setGuidedPlayActionCount(0);
            setGuidancePhase('play-try');
          }}
          onAcknowledgePlayCelebrate={() => {
            setSelectedAssetId(null);
            setGuidancePhase('ask-object');
          }}
          onSelectObjectPreset={handleSelectGuidanceObject}
          onRenameObject={handleRenameGuidedObject}
          onFinishNamingObject={() => {
            setSelectedAssetId(null);
            setGuidancePhase('ask-challenge');
          }}
          onSelectChallengeAction={handleSelectGuidanceChallenge}
          onAdvanceDisconnectedDiscover={() => setGuidancePhase('play-discover-disconnect')}
          onStartConnectActionChallenge={() => setGuidancePhase('connect-action-challenge')}
          onAutoConnectActionChallenge={() => {
            if (guidedChallengeNodeId && guidedActionNodeId) {
              handleConnectNodes(guidedChallengeNodeId, guidedActionNodeId);
            }
          }}
          onAdvanceConnectedUnlock={() => setGuidancePhase('play-connected-worked')}
          onAcknowledgeConnectedWorked={() => setGuidancePhase('ask-outcome-type')}
          onSelectOutcomeDimension={(dim) => {
            setGuidedOutcomeDimension(dim);
            if (dim === 'score') {
              setGuidancePhase('explain-property-why');
            } else {
              setGuidancePhase('ask-outcome-detail');
            }
          }}
          onStartCreateScoreProperty={() => setGuidancePhase('create-score-property')}
          onSubmitScoreProperty={handleSubmitGuidedScoreProperty}
          onSubmitOutcomeDetail={handleSubmitGuidanceOutcome}
          onAutoConnectOutcome={() => {
            const srcId = guidedChallengeNodeId ?? guidedActionNodeId;
            if (srcId && guidedOutcomeNodeId) {
              handleConnectNodes(srcId, guidedOutcomeNodeId);
            }
          }}
          onAcknowledgeEdgeTypeTip={() => {
            setRightOpen(true);
            setGuidedPlayActionCount(0);
            setStopPlayNonce((n) => n + 1);
            setGuidancePhase('play-test-unconditional');
          }}
          onAdvanceDiscoverCondition={() => setGuidancePhase('discover-need-condition')}
          onStartAddEdgeCondition={() => {
            if (guidedOutcomeEdgeId) {
              setBoardFocusTarget({ edgeId: guidedOutcomeEdgeId, nonce: Date.now() });
            }
            setGuidancePhase('add-edge-condition');
          }}
          onAutoAddEdgeCondition={() => {
            const targetEdge =
              (guidedOutcomeEdgeId
                ? edgesRef.current.find((e) => e.id === guidedOutcomeEdgeId)
                : undefined) ??
              (guidedOutcomeNodeId
                ? edgesRef.current.find(
                    (e) =>
                      e.toId === guidedOutcomeNodeId &&
                      (e.fromId === guidedActionNodeId || e.fromId === guidedChallengeNodeId),
                  )
                : undefined);
            if (!targetEdge) return;
            const hero = guidedHeroAssetId
              ? assetItemsRef.current.find((a) => a.id === guidedHeroAssetId) ?? null
              : assetItemsRef.current.find((a) => a.categoryId === 'characters') ?? null;
            const obj = guidedObjectAssetId
              ? assetItemsRef.current.find((a) => a.id === guidedObjectAssetId) ?? null
              : assetItemsRef.current.find((a) => a.categoryId === 'objects') ?? null;
            const inferred = inferGuidanceEvent(guidedActionChoice, guidedChallengeChoice);
            const group: EdgeConditionGroup = {
              combinator: 'AND',
              clauses: [
                {
                  id: createConditionClauseId(),
                  kind: 'event',
                  subjectAssetId: hero?.id,
                  subjectLabel: hero?.name ?? (lang === 'zh' ? '主角' : 'Hero'),
                  subjectKind: 'asset',
                  eventId: inferred.eventId,
                  targetMode: 'required',
                  targetId: obj?.id,
                  targetLabel: obj?.name ?? (lang === 'zh' ? '物体' : 'Object'),
                  targetKind: 'asset',
                },
              ],
            };
            const summary = formatConditionGroupSummary(group, scopedVariables, lang);
            handleUpdateEdgeCondition(targetEdge.id, summary, group, { scope: 'single' });
          }}
          onAdvanceLoopComplete={() => setGuidancePhase('loop-complete')}
          onProceedToToolHelpTip={() => {
            setLeftOpen(true);
            setRightOpen(true);
            setGuidancePhase('tool-help-tip');
          }}
          onProceedToNorthStar={() => setGuidancePhase('game-feeling-north-star')}
          onSaveGameFeeling={(feeling) => {
            gameFeelingRef.current = feeling;
            setGameFeeling(feeling);
            setIsDirty(true);
            setGuidanceCompleted(true);
            setGuidanceDismissed(false);
            setGuidancePhase('done');
          }}
          onCompleteStep={() => {
            setGuidanceCompleted(true);
            setGuidanceDismissed(false);
            setGuidancePhase('done');
          }}
          onSkip={handlePauseGuide}
        />
        )}

        {/* LEFT + CENTER SPOTLIGHT ZONE */}
        <div
          className={`relative flex-1 min-w-0 flex min-h-0 overflow-clip transition-shadow duration-300 ${
            spotlightStage === 'focus-build'
              ? 'z-30 ring-2 ring-inset ring-[#FBC53D]/80'
              : ''
          }`}
        >
          {/* ① Left Column: Game Asset Library */}
          <AssetsPanel
            lang={lang}
            isOpen={leftOpen}
            width={leftWidth}
            folders={assetFolders}
            items={assetItems}
            unlockedCategories={unlockedCategories}
            selectedAssetId={selectedAssetId}
            aiNotice={aiNotice}
            isSpotlighted={false}
            highlightAddAsset={false}
            highlightToolHelp={isGuidanceActive && guidancePhase === 'tool-help-tip'}
            pickingForStage={stageAssetPick === 'picking'}
            onAddStarter={key => {
              const item = createStarterAsset(key, lang);
              const next = [...assetItemsRef.current, item];
              assetItemsRef.current = next;
              setAssetItems(next);
              recordHistorySnapshot({ assetItems: next });
              setSelectedAssetId(item.id);
            }}
            onToggle={() => { setStageAssetPick(null); setLeftOpen((v) => !v); }}
            onSelectAsset={(id) => {
              if (stageAssetPick === 'picking') { setStageAssetPick({ assetId: id }); return; }
              setStageAssetDraft(null);
              setSelectedAssetId((prev) => {
                const next = prev === id ? null : id;
                if (next) {
                  setAssetEditorTab('looks');
                  setStateManagerOpen(false);
                }
                return next;
              });
            }}
            onCreateSubFolder={handleCreateSubFolder}
            onRenameSubFolder={handleRenameSubFolder}
            onDeleteSubFolder={handleDeleteSubFolder}
            onCreateAsset={handleCreateAsset}
            onMoveAsset={handleMoveAsset}
            onOpenAllAssets={() => {
              setAllAssetsPickingTarget(null);
              setAllAssetsOpen(true);
            }}
            onDismissAiNotice={() => setAiNotice(null)}
          />

          {/* Side Floating Asset Card Editor */}
          {(() => {
            const draft = stageAssetDraft?.asset.id === selectedAssetId ? stageAssetDraft : null;
            const activeAsset = draft?.asset ?? assetItems.find(item => item.id === selectedAssetId) ?? null;
            if (!activeAsset) return null;
            return (
              <AssetEditorDrawer
                key={activeAsset.id}
                lang={lang}
                asset={activeAsset}
                assetItems={assetItems}
                nodes={nodes}
                globalVariables={globalVariables}
                audioUnlocked={true}
                propertiesUnlocked={propertiesUnlocked}
                unlockedVisualEffects={
                  activeAsset.id === 'asset-cat' || activeAsset.id === 'asset-score-hud'
                    ? Array.from(
                        new Set([...testCatUnlockedEffects, ...unlockedVisualEffects]),
                      )
                    : unlockedVisualEffects
                }
                activeTab={assetEditorTab}
                highlightPropertyId={highlightPropertyId}
                playValues={playValues}
                leftOffsetPx={leftOpen ? leftWidth + 14 : 56}
                isSpotlighted={
                  isGuidanceActive &&
                  ((guidancePhase === 'name-hero' && activeAsset.id === guidedHeroAssetId) ||
                    (guidancePhase === 'name-object' && activeAsset.id === guidedObjectAssetId))
                }
                onChangeTab={setAssetEditorTab}
                onClose={() => { setStageAssetDraft(null); setSelectedAssetId(null); }}
                onSaveDraft={draft ? handleSaveStageAsset : undefined}
                draftError={draft?.error}
                stageParameters={activeAsset.stagePreset ? getStageParameters(nodes.find(node => node.id === activeAsset.stagePreset?.challengeNodeId)?.fields).filter(parameter => parameter.exposeOnStage) : undefined}
                onUpdateAsset={handleUpdateAsset}
                onDeleteAsset={handleDeleteAsset}
                onRegisterMediaAsset={handleRegisterMediaAsset}
                onOpenLibraryForSlot={(slot, slotLabel) => {
                  setAllAssetsPickingTarget({
                    assetId: activeAsset.id,
                    assetName: activeAsset.name,
                    slot,
                    slotLabel,
                  });
                  setAllAssetsOpen(true);
                }}
                onSelectAsset={setSelectedAssetId}
                onQuickCreateTextAsset={handleQuickCreateTextAsset}
                onAddProperty={handleAddAssetProperty}
                onUpdateProperty={(aid, variable) =>
                  handleUpdateScopedVariable('asset', aid, variable)
                }
                onDeleteProperty={(aid, vid) =>
                  handleDeleteScopedVariable('asset', aid, vid)
                }
                onOpenStateManager={() => {
                  setSelectedAssetId(null);
                  setStateManagerOpen(true);
                }}
              />
            );
          })()}

          {/* Left Vertical Drag Splitter */}
          {leftOpen && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label={t.assets.resizeAria}
              onPointerDown={startResizeLeft}
              onDoubleClick={() => setLeftWidth(DEFAULT_LEFT_WIDTH)}
              className={`w-1.5 shrink-0 cursor-col-resize flex items-center justify-center group transition-colors ${
                activeSplitter === 'left'
                  ? 'bg-[#4E9AE3]/45'
                  : 'bg-transparent hover:bg-[#4E9AE3]/25'
              }`}
            >
              <div className="w-[2px] h-8 rounded-full bg-[#CBD5E1] group-hover:bg-[#4E9AE3] transition-colors" />
            </div>
          )}

          {/* ② Center Column: Design Board */}
          <div className="relative flex-1 min-w-[280px] flex flex-col min-h-0 overflow-clip transition-shadow duration-300">
            <DesignBoard
              lang={lang}
              nodes={nodes}
              edges={edges}
              comboFrames={comboFrames}
              assetItems={assetItems}
              scopedVariables={scopedVariables}
              stateManagerOpen={stateManagerOpen}
              focusTarget={boardFocusTarget}
              stageContext={stageBoardContext}
              onDismissStageContext={() => setStageBoardSelection(undefined)}
              placementCounts={placementCounts}
              onLocateStage={(nodeId) => {
                setRightOpen(true);
                setStageFocus({ nodeId, nonce: Date.now() });
              }}
              onToggleStageTemplate={id => commitBoardState(nodes.map(item => item.id === id ? { ...item, stageTemplate: !item.stageTemplate } : item), edges, id)}
              onToggleStageReset={id => commitBoardState(nodes.map(item => item.id === id ? { ...item, stageResetOnEntry: !item.stageResetOnEntry } : item), edges, id)}
              selectedNodeId={selectedNodeId}
              autoFocusNodeId={autoFocusNodeId}
              activePlayNodeIds={activePlayNodeIds}
              activePlayEdgeId={activePlayEdgeId}
              activePlayEdgeIds={activePlayEdgeIds}
              guidanceHighlightButtons={
                isGuidanceActive &&
                (guidancePhase === 'connect-action-challenge' ||
                  guidancePhase === 'connect-outcome')
                  ? ['connect']
                  : []
              }
              highlightToolHelp={isGuidanceActive && guidancePhase === 'tool-help-tip'}
              gameFeeling={gameFeeling}
              showNorthStar={
                guidanceCompleted ||
                guidancePhase === 'done' ||
                Boolean(gameFeeling.trim())
              }
              onChangeGameFeeling={(next) => {
                gameFeelingRef.current = next;
                setGameFeeling(next);
                setIsDirty(true);
              }}
              onSelectNode={setSelectedNodeId}
              onConsumeAutoFocus={() => setAutoFocusNodeId(null)}
              onDragNode={handleDragNode}
              onCommitNodeDrop={handleCommitNodeDrop}
              onResizeGroup={handleResizeGroup}
              onCommitGroupResize={handleCommitGroupResize}
              onToggleGroupCollapse={handleToggleGroupCollapse}
              onDuplicateNode={handleDuplicateNode}
              onDetachGroupInstance={handleDetachGroupInstance}
              onRemoveReusedPlacement={handleRemoveReusedPlacement}
              onUngroupDefinition={handleUngroupDefinition}
              onDeleteGroupDefinition={handleDeleteGroupDefinition}
              onUpdateNode={handleUpdateNode}
              onUpdateNodeField={handleUpdateNodeField}
              onResetNodeAutoFields={handleResetNodeAutoFields}
              onDeleteNode={handleDeleteNode}
              onAddNodeAt={addNodeAt}
              onAddComboFrame={handleAddComboFrame}
              onUpdateComboFrame={handleUpdateComboFrame}
              onDeleteComboFrame={handleDeleteComboFrame}
              onConnectNodes={handleConnectNodes}
              onUpdateEntryEdgeOffset={handleUpdateEntryEdgeOffset}
              onUpdateEdgeCondition={handleUpdateEdgeCondition}
              onBranchFromSharedCondition={handleBranchFromSharedCondition}
              onLinkEdgeToSharedCondition={handleLinkEdgeToSharedCondition}
              onDetachSharedCondition={handleDetachSharedCondition}
              onUpdateEdgeType={handleUpdateEdgeType}
              onDeleteEdge={handleDeleteEdge}
              onToggleStateManager={(open) =>
                setStateManagerOpen((prev) => {
                  const next = open !== undefined ? open : !prev;
                  if (next) setSelectedAssetId(null);
                  return next;
                })
              }
              onAddGlobalVariable={handleAddGlobalVariable}
              onAddGroupProperty={handleAddGroupProperty}
              onAddAssetProperty={handleAddAssetProperty}
              onAddAssetState={handleAddAssetState}
              onCreateAsset={handleCreateAsset}
              onOpenAssetEditor={(id, options) => {
                let createdStateId: string | undefined;
                if (options?.createNewState) {
                  const target = assetItemsRef.current.find((a) => a.id === id);
                  const nextNum = (target?.states.length ?? 1) + 1;
                  const newStateName =
                    lang === 'zh' ? `状态 ${nextNum}` : `State ${nextNum}`;
                  createdStateId = handleAddAssetState(id, newStateName);
                  if (createdStateId) {
                    handleUpdateAsset(id, (prev) => ({
                      ...prev,
                      activeStateId: createdStateId!,
                    }));
                  }
                } else if (options?.stateId) {
                  const targetStateId = options.stateId;
                  handleUpdateAsset(id, (prev) => ({
                    ...prev,
                    activeStateId: targetStateId,
                  }));
                }
                setSelectedAssetId(id);
                setAssetEditorTab('looks');
                setStateManagerOpen(false);
                return createdStateId;
              }}
              onUpdateVariable={handleUpdateScopedVariable}
              onMoveVariableScope={handleMoveVariableScope}
              onDeleteVariable={handleDeleteScopedVariable}
              onUpdatePlayValue={handleUpdatePlayValue}
              onApplyPlayToInitial={handleApplyPlayToInitial}
              onResetPlayValue={handleResetPlayValue}
              onResetAllPlayValues={handleResetAllPlayValues}
              onJumpToAssetProperty={handleJumpToAssetProperty}
              onLocateBoardReference={handleLocateBoardReference}
            />
          </div>
        </div>

        {/* Right Vertical Drag Splitter */}
        {rightOpen && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t.play.resizeAria}
            onPointerDown={startResizeRight}
            onDoubleClick={() => setRightWidth(DEFAULT_RIGHT_WIDTH)}
            className={`w-1.5 shrink-0 cursor-col-resize flex items-center justify-center group transition-colors ${
              activeSplitter === 'right'
                ? 'bg-[#4E9AE3]/45'
                : 'bg-transparent hover:bg-[#4E9AE3]/25'
            }`}
          >
            <div className="w-[2px] h-8 rounded-full bg-[#CBD5E1] group-hover:bg-[#4E9AE3] transition-colors" />
          </div>
        )}

        {/* ③ Right Column: Live Build Preview + Explicit Play Viewport */}
        <StageEditor
            key={stageLoadId}
            stopPlayNonce={stopPlayNonce}
            onPlayModeChange={setStudioPlayMode}
            onLiveActionExecuted={handleLiveActionExecuted}
            onOutcomeExecuted={handleOutcomeExecuted}
            guidanceSpotlight={false}
            highlightToolHelp={isGuidanceActive && guidancePhase === 'tool-help-tip'}
            disconnectedGuideActionId={
              isGuidanceActive &&
              (guidancePhase === 'play-test-disconnected' ||
                guidancePhase === 'play-discover-disconnect')
                ? guidedActionNodeId ?? undefined
                : undefined
            }
            lang={lang}
            isOpen={rightOpen}
            width={rightWidth}
            nodes={nodes}
            comboFrames={comboFrames}
            sceneDrafts={sceneDrafts}
            onScenesChange={setSceneDrafts}
            onRetainAnchors={retainStageAnchors}
            undoSceneId={stageHistory.past.at(-1)?.sceneId}
            redoSceneId={stageHistory.future[0]?.sceneId}
            onUndo={() => { dispatchStageHistory({ type: 'undo' }); setIsDirty(true); }}
            onRedo={() => { dispatchStageHistory({ type: 'redo' }); setIsDirty(true); }}
            onPlayVariables={setPlayValues}
            onUpdatePlayValue={handleUpdatePlayValue}
            playValueEdit={playValueEdit}
            spotlightStage={spotlightStage}
            edges={edges}
            assets={assetItems}
            variables={scopedVariables}
            selectedNodeId={selectedNodeId}
            stageFocus={stageFocus}
            assetPick={stageAssetPick}
            onAssetPickChange={setStageAssetPick}
            onOpenLibrary={() => { setSelectedAssetId(null); setLeftOpen(true); }}
            onOpenAsset={handleJumpToAssetProperty}
            onSaveAsset={handleStartStageAsset}
            onPlacementCounts={setPlacementCounts}
            onToggle={() => { setStageAssetPick(null); setRightOpen((v) => !v); }}
            onLocate={handleLocateBoardReference}
            onUpdateBoardTrial={(selection) => setStageBoardSelection(current => {
              if (!current?.trial) return current;
              if (!selection) return { sceneId: current.sceneId, placementId: current.placementId };
              return current.sceneId === selection.sceneId && current.placementId === selection.placementId
                ? { ...current, trialParameters: selection.trialParameters } : current;
            })}
            onActive={handleActivePlayChange}
            onPlay={handleUserTestedInPlay}
        />
      </div>

      {/* Centered Modal 1: Save & Rename Prompt before Open / New */}
      {savePromptModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSavePromptModal(null)}
          className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_24px_60px_rgba(20,36,75,0.22)] p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display font-bold text-lg text-[#14244B] leading-snug">
                {savePromptModal.mode === 'open'
                  ? t.savePromptTitleOpen
                  : t.savePromptTitleNew}
              </h2>
              <button
                type="button"
                onClick={() => setSavePromptModal(null)}
                aria-label={t.closeModalBtn}
                className="w-7 h-7 rounded-lg text-[#64748B] hover:text-[#14244B] hover:bg-[#F1F5F9] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="save-prompt-name"
                className="block text-xs font-semibold text-[#475569]"
              >
                {t.savePromptNameLabel}
              </label>
              <input
                id="save-prompt-name"
                type="text"
                autoFocus
                value={savePromptModal.draftName}
                onChange={(e) =>
                  setSavePromptModal((prev) =>
                    prev ? { ...prev, draftName: e.target.value } : null,
                  )
                }
                onKeyDown={async (e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const mode = savePromptModal.mode;
                    if (!await saveCurrentGameWithName(savePromptModal.draftName, false)) return;
                    setSavePromptModal(null);
                    if (mode === 'open') {
                      setSavedProjects(loadSavedProjects());
                      setOpenGamesModalOpen(true);
                    } else {
                      setActiveProjectId(null);
                      onNewGameChooseStart();
                    }
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] focus:border-[#14244B] focus:outline-none text-sm font-semibold text-[#14244B]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSavePromptModal(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                {t.savePromptCancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  const mode = savePromptModal.mode;
                  setSavePromptModal(null);
                  if (mode === 'open') {
                    setSavedProjects(loadSavedProjects());
                    setOpenGamesModalOpen(true);
                  } else {
                    setActiveProjectId(null);
                    onNewGameChooseStart();
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {t.savePromptDontSave}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const mode = savePromptModal.mode;
                  if (!await saveCurrentGameWithName(savePromptModal.draftName, false)) return;
                  setSavePromptModal(null);
                  if (mode === 'open') {
                    setSavedProjects(loadSavedProjects());
                    setOpenGamesModalOpen(true);
                  } else {
                    setActiveProjectId(null);
                    onNewGameChooseStart();
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {t.savePromptSaveAndContinue}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Centered Modal 2: Save As / Rename Game */}
      {saveAsModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSaveAsModal(null)}
          className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_24px_60px_rgba(20,36,75,0.22)] p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display font-bold text-lg text-[#14244B]">
                {t.saveAsTitle}
              </h2>
              <button
                type="button"
                onClick={() => setSaveAsModal(null)}
                aria-label={t.closeModalBtn}
                className="w-7 h-7 rounded-lg text-[#64748B] hover:text-[#14244B] hover:bg-[#F1F5F9] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="save-as-name"
                className="block text-xs font-semibold text-[#475569]"
              >
                {t.savePromptNameLabel}
              </label>
              <input
                id="save-as-name"
                type="text"
                autoFocus
                value={saveAsModal.draftName}
                onChange={(e) =>
                  setSaveAsModal((prev) =>
                    prev ? { ...prev, draftName: e.target.value } : null,
                  )
                }
                onKeyDown={async (e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (!await saveCurrentGameWithName(saveAsModal.draftName, true)) return;
                    setSaveAsModal(null);
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] focus:border-[#14244B] focus:outline-none text-sm font-semibold text-[#14244B]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSaveAsModal(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] cursor-pointer whitespace-nowrap"
              >
                {t.savePromptCancel}
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!await saveCurrentGameWithName(saveAsModal.draftName, true)) return;
                  setSaveAsModal(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {t.saveAsConfirm}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Centered Modal 3: Open Saved Game (No Card Counts) */}
      {openGamesModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setOpenGamesModalOpen(false)}
          className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_24px_60px_rgba(20,36,75,0.22)] p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FolderOpen className="w-4 h-4 text-[#4E9AE3]" aria-hidden="true" />
                <h2 className="font-display font-bold text-lg text-[#14244B]">
                  {t.openGameTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpenGamesModalOpen(false)}
                aria-label={t.closeModalBtn}
                className="w-7 h-7 rounded-lg text-[#64748B] hover:text-[#14244B] hover:bg-[#F1F5F9] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {savedProjects.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#64748B]">
                {t.noSavedGames}
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {savedProjects.map((proj) => {
                  const isCurrent = proj.id === projectId;
                  return (
                    <div
                      key={proj.id}
                      onClick={() => handleLoadProject(proj)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleLoadProject(proj);
                        }
                      }}
                      className={`group flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl border transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-[#EFF6FF] border-[#93C5FD] text-[#14244B]'
                          : 'bg-white border-[#E2E8F0] hover:border-[#14244B]/40 hover:bg-[#F8FAFC] text-[#14244B]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-display font-semibold text-sm truncate">
                          {proj.name}
                        </div>
                        <div className="mt-0.5 text-xs text-[#64748B] font-mono tabular-nums truncate">
                          {formatSavedDate(proj.updatedAt)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteSavedProjectItem(proj.id);
                        }}
                        aria-label={t.deleteSavedGame}
                        title={t.deleteSavedGame}
                        className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center justify-center shrink-0 opacity-70 group-hover:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setOpenGamesModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                {t.closeModalBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Centered Modal 4: All Assets Media & Reuse Manager (Shared with card Library buttons) */}
      {allAssetsOpen && (
        <AllAssetsModal
          lang={lang}
          assetItems={assetItems}
          mediaAssets={mediaAssets}
          pickingTarget={allAssetsPickingTarget}
          onClearPickingTarget={() => setAllAssetsPickingTarget(null)}
          onClose={() => {
            setAllAssetsOpen(false);
            setAllAssetsPickingTarget(null);
          }}
          onUploadMediaAssets={handleUploadMediaAssets}
          onDeleteMediaAsset={handleDeleteMediaAsset}
          onRenameMediaAsset={handleRenameMediaAsset}
          onApplyMediaToObject={handleApplyMediaToObject}
          onSelectObjectAsset={(id) => {
            setLeftOpen(true);
            setSelectedAssetId(id);
            setAssetEditorTab('looks');
            setStateManagerOpen(false);
            setAllAssetsOpen(false);
            setAllAssetsPickingTarget(null);
          }}
        />
      )}
    </div>
  );
}
