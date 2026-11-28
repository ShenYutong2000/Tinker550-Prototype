import type { CardParameterItem } from '../design-board/studioModel';
import { createStageParameterProperty } from '../playtest/stageProject';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { STUDIO_TOOLTIP_BOX } from '../tooltipStyles';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowUpRight,
  Bold,
  Check,
  ChevronDown,
  Database,
  Gauge,
  Hash,
  Image as ImageIcon,
  Info,
  Italic,
  Layers,
  Lock,
  Minus,
  Palette,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Shapes,
  Sparkles,
  Trash2,
  Type,
  Underline,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { COPY, type Language } from '../../../shared/i18n';
import {
  DEFAULT_EMPTY_BAR_COLOR,
  DEFAULT_EMPTY_ICON_COLOR,
  DEFAULT_FILL_BAR_COLOR,
  DEFAULT_FULL_ICON_COLOR,
  FIXED_ASSET_CATEGORIES,
  GAME_UI_FOLDER_IDS,
  INTERFACE_FONT_MAP,
  buildBarEmptySvg,
  buildBarFillSvg,
  buildUnitIconSvg,
  createAssetStateSlot,
  createDefaultIndicatorConfig,
  createDefaultIndicatorNumberTypography,
  createDefaultPanelContentSlot,
  createDefaultTypography,
  resolveIndicatorBounds,
  detectImageSupportsTint,
  detectMediaKindFromFile,
  generateAssetCandidates,
  generateAudioCandidates,
  getGameUiFolderRole,
  getGuidanceHeroPresetCandidates,
  getGuidanceObjectPresetCandidates,
  readFileAsMediaUrl,
  resolveGuidanceHeroPresetId,
  resolveGuidanceObjectPresetId,
  type AssetItem,
  type AssetStateSlot,
  type AudioCandidate,
  type BarFillDirection,
  type BarShapeId,
  type IndicatorConfig,
  type InterfaceFontId,
  type InterfaceMode,
  type InterfaceTypography,
  type MediaAssetEntry,
  type PanelContentSlot,
  type SlotTextAlign,
  type SlotVerticalAlign,
  type UnitShapeId,
} from './assetLibraryModel';
import {
  areVariableValuesEqual,
  coerceVariableValue,
  formatNumberRangeHint,
  formatTimerSummary,
  formatVariableValue,
  getVariableNumericBounds,
  type StateVariable,
  type StateVariableType,
  type StateVariableValue,
} from '../properties/stateModel';
import {
  getGroupDefId,
  resolveGroupCode,
  type BoardNode,
} from '../design-board/studioModel';
import { IndicatorPreview } from './IndicatorPreview';
import { PropertyEditorModal } from '../properties/PropertyEditorModal';
import {
  EffectedMediaPreview,
  EffectedTextPreview,
} from './effects/VisualEffectsSvgFilter';
import type { VisualEffectType } from './effects/visualEffectsModel';

interface AssetEditorDrawerProps {
  lang: Language;
  asset: AssetItem;
  assetItems: AssetItem[];
  nodes?: BoardNode[];
  globalVariables: StateVariable[];
  audioUnlocked: boolean;
  propertiesUnlocked: boolean;
  unlockedVisualEffects: VisualEffectType[];
  activeTab: 'looks' | 'properties';
  highlightPropertyId: string | null;
  playValues: Record<string, StateVariableValue>;
  leftOffsetPx: number;
  isSpotlighted?: boolean;
  onChangeTab: (tab: 'looks' | 'properties') => void;
  onClose: () => void;
  onUpdateAsset: (assetId: string, updater: (prev: AssetItem) => AssetItem) => void;
  onDeleteAsset: (assetId: string) => void;
  onRegisterMediaAsset?: (entry: MediaAssetEntry) => void;
  onOpenLibraryForSlot?: (
    slot: 'visual' | 'audio' | 'emptyBarUrl' | 'fillBarUrl' | 'fullIconUrl' | 'emptyIconUrl',
    slotLabel: string,
  ) => void;
  onSelectAsset?: (assetId: string) => void;
  onQuickCreateTextAsset?: (forPanelAssetId: string) => void;
  onAddProperty: (assetId: string, variable: StateVariable) => void;
  onUpdateProperty: (assetId: string, variable: StateVariable) => void;
  onDeleteProperty: (assetId: string, variableId: string) => void;
  onOpenStateManager: () => void;
  onSaveDraft?: () => void;
  draftError?: string;
  stageParameters?: CardParameterItem[];
}

const TEXT_SWATCHES = ['#14244B', '#2563EB', '#059669', '#D97706', '#E11D48', '#FFFFFF'];

interface StateTabTheme {
  tabBg: string;
  frameBg: string;
  borderColor: string;
}

const STATE_TAB_THEMES: readonly StateTabTheme[] = [
  { tabBg: '#6B9CE8', frameBg: '#6B9CE8', borderColor: '#4E80D1' },
  { tabBg: '#DC7A9E', frameBg: '#DC7A9E', borderColor: '#C25F84' },
  { tabBg: '#E3A468', frameBg: '#E3A468', borderColor: '#C98A4D' },
  { tabBg: '#66B5B0', frameBg: '#66B5B0', borderColor: '#4B9A95' },
  { tabBg: '#9B82DC', frameBg: '#9B82DC', borderColor: '#7F66C2' },
  { tabBg: '#73B986', frameBg: '#73B986', borderColor: '#589D6B' },
];

function HoverInfoTooltip({
  text,
  buttonClassName = 'w-5 h-5',
  iconClassName = 'w-3.5 h-3.5',
}: {
  text: string;
  buttonClassName?: string;
  iconClassName?: string;
}) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [coords, setCoords] = useState<{
    left: number;
    top: number;
    placeAbove: boolean;
  } | null>(null);

  const show = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = 240;
    const clampedLeft = Math.max(
      12,
      Math.min(window.innerWidth - tooltipWidth - 12, rect.left + rect.width / 2 - tooltipWidth / 2),
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < 110 && rect.top > 110;
    setCoords({
      left: clampedLeft,
      top: placeAbove ? rect.top - 8 : rect.bottom + 8,
      placeAbove,
    });
  };

  const hide = () => setCoords(null);

  return (
    <div className="inline-flex items-center shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-label={text}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className={`${buttonClassName} rounded-full text-[#94A3B8] hover:text-[#14244B] hover:bg-[#F1F5F9] flex items-center justify-center transition-colors cursor-help focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4E9AE3]`}
      >
        <Info className={iconClassName} aria-hidden="true" />
      </button>
      {coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              left: `${coords.left}px`,
              top: `${coords.top}px`,
              transform: coords.placeAbove ? 'translateY(-100%)' : undefined,
            }}
            className={`pointer-events-none fixed z-[140] w-60 ${STUDIO_TOOLTIP_BOX}`}
          >
            {text}
          </div>,
          document.body,
        )}
    </div>
  );
}

export function AssetEditorDrawer({
  lang,
  asset,
  assetItems,
  nodes = [],
  globalVariables,
  audioUnlocked = true,
  propertiesUnlocked,
  unlockedVisualEffects: _unlockedVisualEffects,
  activeTab,
  highlightPropertyId,
  playValues,
  leftOffsetPx,
  isSpotlighted = false,
  onChangeTab,
  onClose,
  onUpdateAsset,
  onDeleteAsset,
  onRegisterMediaAsset,
  onOpenLibraryForSlot,
  onSelectAsset,
  onQuickCreateTextAsset,
  onAddProperty,
  onUpdateProperty,
  onDeleteProperty,
  onOpenStateManager,
  onSaveDraft,
  draftError,
  stageParameters,
}: AssetEditorDrawerProps) {
  const t = COPY[lang].studio.assets;
  const ed = t.editor;
  const st = COPY[lang].studio.states;

  const categoryMeta =
    FIXED_ASSET_CATEGORIES.find((c) => c.id === asset.categoryId) ??
    FIXED_ASSET_CATEGORIES[0];

  const showPropertiesTab = (categoryMeta.supportsProperties || Boolean(asset.stagePreset) || Boolean(onSaveDraft)) && propertiesUnlocked;
  const effectiveTab: 'looks' | 'properties' = showPropertiesTab ? activeTab : 'looks';
  const properties = asset.properties ?? [];
  const availableStageParameters = stageParameters?.filter(parameter => !properties.some(property => property.stageParameterId === parameter.id)) ?? [];

  const activeStateIndex = Math.max(
    0,
    asset.states.findIndex((s) => s.id === asset.activeStateId),
  );
  const activeState: AssetStateSlot = asset.states[activeStateIndex] ?? asset.states[0];
  const activeStateTheme =
    STATE_TAB_THEMES[activeStateIndex % STATE_TAB_THEMES.length];

  const gameUiRole =
    asset.categoryId === 'interface' ? getGameUiFolderRole(asset.folderId) : null;
  const interfaceMode: InterfaceMode = !categoryMeta.supportsInterfaceModes
    ? 'image'
    : gameUiRole === 'text'
      ? 'text'
      : gameUiRole === 'indicators'
        ? 'indicator'
        : gameUiRole === 'controls' || gameUiRole === 'panels'
          ? 'image'
          : (asset.interfaceMode ?? 'text');

  // Progressive disclosure: AI generation panels stay collapsed until user clicks "AI Generate"
  const [openAiChannel, setOpenAiChannel] = useState<'visual' | 'audio' | null>(null);
  const [isGeneratingVisual, setIsGeneratingVisual] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [genSeed, setGenSeed] = useState(1);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [dynamicReplayNonce, setDynamicReplayNonce] = useState(0);

  const [renamingStateId, setRenamingStateId] = useState<string | null>(null);
  const [stateDraftName, setStateDraftName] = useState('');
  const [displayTypeMenuOpen, setDisplayTypeMenuOpen] = useState(false);
  const displayTypeMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!displayTypeMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        displayTypeMenuRef.current &&
        !displayTypeMenuRef.current.contains(e.target as Node)
      ) {
        setDisplayTypeMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [displayTypeMenuOpen]);
  const [propertyModal, setPropertyModal] = useState<{
    mode: 'add' | 'edit';
    variable?: StateVariable;
  } | null>(null);

  const [indicatorTestValue, setIndicatorTestValue] = useState<number | null>(null);
  const [textStyleDropdownOpen, setTextStyleDropdownOpen] = useState(false);
  const [slotAreaDropdownOpen, setSlotAreaDropdownOpen] = useState(false);

  const visualInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const customShapeInputRef = useRef<HTMLInputElement | null>(null);
  const pendingCustomShapeKindRef = useRef<'bar' | 'unit' | null>(null);
  const panelSlotStageRef = useRef<HTMLDivElement | null>(null);
  const textStyleDropdownRef = useRef<HTMLDivElement | null>(null);
  const slotAreaDropdownRef = useRef<HTMLDivElement | null>(null);
  const genTimerRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setOpenAiChannel(null);
    setRenamingStateId(null);
    setIndicatorTestValue(null);
    setTextStyleDropdownOpen(false);
    setSlotAreaDropdownOpen(false);
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
      setPlayingAudioId(null);
    }
  }, [asset.id, activeState.id]);

  useEffect(() => {
    if (!textStyleDropdownOpen && !slotAreaDropdownOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        textStyleDropdownOpen &&
        textStyleDropdownRef.current &&
        !textStyleDropdownRef.current.contains(e.target as Node)
      ) {
        setTextStyleDropdownOpen(false);
      }
      if (
        slotAreaDropdownOpen &&
        slotAreaDropdownRef.current &&
        !slotAreaDropdownRef.current.contains(e.target as Node)
      ) {
        setSlotAreaDropdownOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [textStyleDropdownOpen, slotAreaDropdownOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (propertyModal) {
          setPropertyModal(null);
        } else if (renamingStateId) {
          setRenamingStateId(null);
        } else if (openAiChannel) {
          setOpenAiChannel(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, renamingStateId, openAiChannel, propertyModal]);

  useEffect(() => {
    return () => {
      if (genTimerRef.current) window.clearTimeout(genTimerRef.current);
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
    };
  }, []);

  const updateActiveState = (updater: (slot: AssetStateSlot) => AssetStateSlot) => {
    onUpdateAsset(asset.id, (prev) => ({
      ...prev,
      states: prev.states.map((s) => (s.id === activeState.id ? updater(s) : s)),
    }));
  };

  // Visual AI Generation (Serves pre-crafted 3-style variants for starter heroes/objects, or generates 3 options cleanly)
  const handleGenerateVisual = () => {
    const promptText = activeState.prompt.trim() || asset.name;
    const heroPresetId = resolveGuidanceHeroPresetId(asset);
    const objectPresetId = resolveGuidanceObjectPresetId(asset);
    setIsGeneratingVisual(true);
    const nextSeed = genSeed + 1;
    setGenSeed(nextSeed);

    if (genTimerRef.current) window.clearTimeout(genTimerRef.current);
    genTimerRef.current = window.setTimeout(() => {
      const nextCandidates = heroPresetId
        ? getGuidanceHeroPresetCandidates(heroPresetId)
        : objectPresetId
          ? getGuidanceObjectPresetCandidates(objectPresetId)
          : generateAssetCandidates(
              promptText,
              asset.categoryId,
              3,
              nextSeed,
              asset.folderId,
            );
      updateActiveState((slot) => ({
        ...slot,
        candidates: nextCandidates,
      }));
      setIsGeneratingVisual(false);
    }, 240);
  };

  const handleSelectVisualCandidate = (candidateId: string, previewUrl: string) => {
    updateActiveState((slot) => ({
      ...slot,
      selectedCandidateId: candidateId,
      mediaKind: 'generated',
      mediaUrl: previewUrl,
      mediaFileName: undefined,
    }));
    setOpenAiChannel(null);
  };

  // Audio AI Generation (Always generates 3 playable WAV SFX options cleanly)
  const handleGenerateAudio = () => {
    const promptText = activeState.audioPrompt.trim() || asset.name;
    setIsGeneratingAudio(true);
    const nextSeed = genSeed + 1;
    setGenSeed(nextSeed);

    if (genTimerRef.current) window.clearTimeout(genTimerRef.current);
    genTimerRef.current = window.setTimeout(() => {
      const nextAudioCandidates = generateAudioCandidates(
        promptText,
        asset.categoryId,
        3,
        nextSeed,
      );
      updateActiveState((slot) => ({
        ...slot,
        audioCandidates: nextAudioCandidates,
      }));
      setIsGeneratingAudio(false);
    }, 240);
  };

  const handlePreviewAudioCandidate = (cand: AudioCandidate) => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    const audio = new Audio(cand.audioUrl);
    previewAudioRef.current = audio;
    setPlayingAudioId(cand.id);
    audio.onended = () => setPlayingAudioId(null);
    audio.onerror = () => setPlayingAudioId(null);
    void audio.play().catch(() => setPlayingAudioId(null));
  };

  const handleSelectAudioCandidate = (cand: AudioCandidate) => {
    const label = lang === 'zh' ? cand.labelZh : cand.labelEn;
    updateActiveState((slot) => ({
      ...slot,
      audioUrl: cand.audioUrl,
      audioFileName: `${asset.name} · ${label}`,
      selectedAudioCandidateId: cand.id,
    }));
    setOpenAiChannel(null);
  };

  // Real Local Uploads (auto-registered in All Assets for cross-object reuse)
  const handleVisualUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const url = await readFileAsMediaUrl(file);
    const detected = detectMediaKindFromFile(file);
    const kind = file.type.startsWith('video/') ? 'video' : 'image';
    onRegisterMediaAsset?.({
      id: `media-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      kind: detected === 'sound' ? 'image' : detected,
      url,
      mimeType: file.type,
      createdAt: Date.now(),
      source: 'uploaded',
    });
    updateActiveState((slot) => ({
      ...slot,
      mediaKind: kind,
      mediaUrl: url,
      mediaFileName: file.name,
      selectedCandidateId: null,
    }));
    setOpenAiChannel(null);
  };

  const handleAudioUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const url = await readFileAsMediaUrl(file);
    onRegisterMediaAsset?.({
      id: `media-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      kind: 'sound',
      url,
      mimeType: file.type,
      createdAt: Date.now(),
      source: 'uploaded',
    });
    updateActiveState((slot) => ({
      ...slot,
      audioUrl: url,
      audioFileName: file.name,
      selectedAudioCandidateId: null,
    }));
    setOpenAiChannel(null);
  };

  const handleCustomShapeUpload = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const kind = pendingCustomShapeKindRef.current;
    pendingCustomShapeKindRef.current = null;
    if (!file || !kind) return;
    const url = await readFileAsMediaUrl(file);
    const hasAlpha = await detectImageSupportsTint(url, file.type);
    onRegisterMediaAsset?.({
      id: `media-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      kind: detectMediaKindFromFile(file) === 'animation' ? 'animation' : 'image',
      url,
      mimeType: file.type,
      createdAt: Date.now(),
      source: 'uploaded',
    });
    if (kind === 'bar') {
      updateIndicator({
        barShape: 'custom',
        customBarShapeUrl: url,
        customBarShapeName: file.name,
        customBarHasAlpha: hasAlpha,
        emptyBarUrl: url,
        emptyBarName: file.name,
        fillBarUrl: url,
        fillBarName: file.name,
      });
    } else {
      updateIndicator({
        unitShape: 'custom',
        customUnitShapeUrl: url,
        customUnitShapeName: file.name,
        customUnitHasAlpha: hasAlpha,
        fullIconUrl: url,
        fullIconName: file.name,
        emptyIconUrl: url,
        emptyIconName: file.name,
      });
    }
  };

  // Multi-State Slot Handlers (Characters & Objects)
  const handleAddStateSlot = () => {
    const nextNum = asset.states.length + 1;
    const defaultLabel = `${ed.newStateDefault} ${nextNum}`;
    const nextSlot = createAssetStateSlot(
      defaultLabel,
      `${asset.name} ${defaultLabel}`,
      asset.categoryId,
      nextNum,
    );

    onUpdateAsset(asset.id, (prev) => ({
      ...prev,
      states: [...prev.states, nextSlot],
      activeStateId: nextSlot.id,
    }));
    setRenamingStateId(nextSlot.id);
    setStateDraftName(defaultLabel);
  };

  const handleCommitStateRename = (stateId: string) => {
    const trimmed = stateDraftName.trim();
    if (trimmed) {
      onUpdateAsset(asset.id, (prev) => ({
        ...prev,
        states: prev.states.map((s) => (s.id === stateId ? { ...s, name: trimmed } : s)),
      }));
    }
    setRenamingStateId(null);
  };

  const handleDeleteStateSlot = (stateId: string) => {
    if (asset.states.length <= 1) return;
    onUpdateAsset(asset.id, (prev) => {
      const remaining = prev.states.filter((s) => s.id !== stateId);
      const nextActive =
        prev.activeStateId === stateId ? remaining[0].id : prev.activeStateId;
      return {
        ...prev,
        states: remaining,
        activeStateId: nextActive,
      };
    });
  };

  const updateTypography = (patch: Partial<InterfaceTypography>) => {
    onUpdateAsset(asset.id, (prev) => ({
      ...prev,
      typography: {
        ...(prev.typography ?? createDefaultTypography(prev.name, lang)),
        ...patch,
      },
    }));
  };

  const updateIndicator = (patch: Partial<IndicatorConfig>) => {
    onUpdateAsset(asset.id, (prev) => ({
      ...prev,
      interfaceMode: 'indicator',
      indicator: {
        ...(prev.indicator ?? createDefaultIndicatorConfig()),
        ...patch,
      },
    }));
  };

  const isInterfaceTextMode =
    categoryMeta.supportsInterfaceModes && interfaceMode === 'text';
  const isIndicatorMode =
    categoryMeta.supportsInterfaceModes && interfaceMode === 'indicator';
  const isPanelsMode =
    categoryMeta.supportsInterfaceModes && gameUiRole === 'panels';

  const typography: InterfaceTypography | null = isInterfaceTextMode
    ? (asset.typography ?? createDefaultTypography(asset.name, lang))
    : null;

  const indicatorConfig: IndicatorConfig =
    asset.indicator ?? createDefaultIndicatorConfig('continuous-bar');

  const contentSlot: PanelContentSlot =
    asset.contentSlot ?? createDefaultPanelContentSlot();

  const textUiAssets = assetItems.filter(
    (item) =>
      item.categoryId === 'interface' &&
      (item.folderId === GAME_UI_FOLDER_IDS.text ||
        getGameUiFolderRole(item.folderId) === 'text'),
  );

  const linkedTextAsset = contentSlot.textAssetId
    ? (textUiAssets.find((item) => item.id === contentSlot.textAssetId) ?? null)
    : null;

  const updateContentSlot = (patch: Partial<PanelContentSlot>) => {
    onUpdateAsset(asset.id, (prev) => ({
      ...prev,
      contentSlot: {
        ...(prev.contentSlot ?? createDefaultPanelContentSlot()),
        ...patch,
      },
    }));
  };

  const handleStartPanelSlotDrag = (
    e: React.PointerEvent,
    mode: 'move' | 'nw' | 'ne' | 'sw' | 'se',
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const stageEl = panelSlotStageRef.current;
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const orig = {
      x: contentSlot.x,
      y: contentSlot.y,
      width: contentSlot.width,
      height: contentSlot.height,
    };
    const minW = 18;
    const minH = 16;

    const onMove = (moveEvt: PointerEvent) => {
      const dxPct = ((moveEvt.clientX - startClientX) / rect.width) * 100;
      const dyPct = ((moveEvt.clientY - startClientY) / rect.height) * 100;

      let nx = orig.x;
      let ny = orig.y;
      let nw = orig.width;
      let nh = orig.height;

      if (mode === 'move') {
        nx = Math.max(0, Math.min(100 - orig.width, orig.x + dxPct));
        ny = Math.max(0, Math.min(100 - orig.height, orig.y + dyPct));
      } else {
        if (mode === 'nw' || mode === 'sw') {
          const right = orig.x + orig.width;
          const nextX = Math.max(0, Math.min(right - minW, orig.x + dxPct));
          nw = right - nextX;
          nx = nextX;
        }
        if (mode === 'ne' || mode === 'se') {
          nw = Math.max(minW, Math.min(100 - orig.x, orig.width + dxPct));
        }
        if (mode === 'nw' || mode === 'ne') {
          const bottom = orig.y + orig.height;
          const nextY = Math.max(0, Math.min(bottom - minH, orig.y + dyPct));
          nh = bottom - nextY;
          ny = nextY;
        }
        if (mode === 'sw' || mode === 'se') {
          nh = Math.max(minH, Math.min(100 - orig.y, orig.height + dyPct));
        }
      }

      updateContentSlot({
        x: Math.round(nx),
        y: Math.round(ny),
        width: Math.round(nw),
        height: Math.round(nh),
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const revealMode = typography?.revealMode ?? 'instant';
  const typewriterSpeed = typography?.typewriterSpeed ?? 20;

  // Property Binding Subject & Property Resolution (for Indicator Mode)
  // Preserves all 5 categories (Global / Group / Character / Object / Background)
  // while only displaying owners/groups that currently have properties.
  type PropertyOwnerEntry = {
    optionValue: string;
    categoryKey: 'global' | 'group' | 'characters' | 'objects' | 'backgrounds';
    ownerType: 'global' | 'group' | 'asset';
    ownerAssetId?: string;
    ownerGroupDefId?: string;
    label: string;
    accentColor: string;
    variables: StateVariable[];
  };

  const propertyOwners: PropertyOwnerEntry[] = [];
  if (globalVariables.length > 0) {
    propertyOwners.push({
      optionValue: 'global',
      categoryKey: 'global',
      ownerType: 'global',
      label: st.scopeGlobal,
      accentColor: '#14244B',
      variables: globalVariables,
    });
  }

  const seenGroupDefs = new Set<string>();
  for (const node of nodes) {
    if (node.kind !== 'group') continue;
    const defId = getGroupDefId(node);
    if (seenGroupDefs.has(defId)) continue;
    seenGroupDefs.add(defId);
    const props = node.properties ?? [];
    if (props.length === 0) continue;
    const groupName =
      node.title.trim() ||
      resolveGroupCode(node, nodes) ||
      (lang === 'zh' ? '未命名容器' : 'Untitled Group');
    propertyOwners.push({
      optionValue: `group:${defId}`,
      categoryKey: 'group',
      ownerType: 'group',
      ownerGroupDefId: defId,
      label: groupName,
      accentColor: '#0284C7',
      variables: props,
    });
  }

  for (const a of assetItems) {
    if ((a.properties?.length ?? 0) === 0) continue;
    if (
      a.categoryId !== 'characters' &&
      a.categoryId !== 'objects' &&
      a.categoryId !== 'backgrounds'
    ) {
      continue;
    }
    propertyOwners.push({
      optionValue: `asset:${a.id}`,
      categoryKey: a.categoryId,
      ownerType: 'asset',
      ownerAssetId: a.id,
      label: a.name,
      accentColor:
        FIXED_ASSET_CATEGORIES.find((c) => c.id === a.categoryId)?.accentColor ??
        '#64748B',
      variables: a.properties ?? [],
    });
  }

  const propertyOwnerGroups: {
    key: PropertyOwnerEntry['categoryKey'];
    label: string;
    owners: PropertyOwnerEntry[];
  }[] = (
    [
      { key: 'global' as const, label: st.groupGlobal },
      { key: 'group' as const, label: st.groupGroups },
      { key: 'characters' as const, label: st.groupCharacters },
      { key: 'objects' as const, label: st.groupObjects },
      { key: 'backgrounds' as const, label: st.groupBackgrounds },
    ] as const
  )
    .map((cat) => ({
      key: cat.key,
      label: cat.label,
      owners: propertyOwners.filter((o) => o.categoryKey === cat.key),
    }))
    .filter((cat) => cat.owners.length > 0);

  const selectedOwner =
    propertyOwners.find((o) => {
      if (indicatorConfig.boundOwnerType === 'global') {
        return o.ownerType === 'global';
      }
      if (indicatorConfig.boundOwnerType === 'group') {
        return o.ownerType === 'group' && o.ownerGroupDefId === indicatorConfig.boundOwnerGroupDefId;
      }
      if (indicatorConfig.boundOwnerType === 'asset') {
        return o.ownerType === 'asset' && o.ownerAssetId === indicatorConfig.boundOwnerAssetId;
      }
      return false;
    }) ?? null;

  const boundVariable: StateVariable | null =
    selectedOwner?.variables.find((v) => v.id === indicatorConfig.boundVariableId) ??
    null;

  const boundVarBounds = boundVariable
    ? getVariableNumericBounds(boundVariable)
    : { min: null, max: null };
  const resolvedIndicatorBounds = resolveIndicatorBounds(indicatorConfig, boundVariable);
  const isNumericOrTimerBound =
    boundVariable?.type === 'number' || boundVariable?.type === 'timer';
  const defaultDisplayInitial =
    indicatorConfig.displayType === 'separated-units'
      ? Math.min(3, resolvedIndicatorBounds.maxValue)
      : indicatorConfig.displayType === 'number-text'
        ? 42
        : 60;
  const boundInitialNumeric =
    isNumericOrTimerBound && typeof boundVariable.initialValue === 'number'
      ? boundVariable.initialValue
      : boundVariable?.type === 'boolean'
        ? boundVariable.initialValue
          ? 1
          : 0
        : defaultDisplayInitial;

  const livePlayOrInitial =
    boundVariable && boundVariable.id in playValues
      ? Number(playValues[boundVariable.id]) || 0
      : boundInitialNumeric;
  const previewCurrentValue =
    indicatorTestValue !== null ? indicatorTestValue : livePlayOrInitial;
  const previewMin = resolvedIndicatorBounds.minValue;
  const previewMax = resolvedIndicatorBounds.maxValue;
  const previewAlignedUnitCount = resolvedIndicatorBounds.alignedUnitCount;
  const indicatorNumberTypo =
    indicatorConfig.numberTypography ?? createDefaultIndicatorNumberTypography();
  const updateIndicatorNumberTypo = (patch: Partial<InterfaceTypography>) => {
    updateIndicator({
      numberTypography: {
        ...indicatorNumberTypo,
        ...patch,
      },
    });
  };
  const previewNumberDisplayText =
    boundVariable &&
    boundVariable.type !== 'number' &&
    boundVariable.type !== 'timer' &&
    indicatorTestValue === null
      ? formatVariableValue(
          boundVariable,
          boundVariable.id in playValues
            ? playValues[boundVariable.id]
            : boundVariable.initialValue,
          lang,
        )
      : boundVariable?.type === 'timer'
        ? formatVariableValue(boundVariable, previewCurrentValue, lang)
        : String(Math.round(previewCurrentValue * 10) / 10);

  const propertyTypeLabel = (vt: StateVariableType) => {
    switch (vt) {
      case 'number':
        return st.typeNumber;
      case 'boolean':
        return st.typeBoolean;
      case 'text':
        return st.typeText;
      case 'choice':
        return st.typeChoice;
      case 'timer':
        return st.typeTimer;
    }
  };

  return (
    <>
      <div
        role="dialog"
        aria-label={asset.name}
        style={{ left: `${leftOffsetPx}px` }}
        className={`absolute top-3 bottom-3 z-50 w-[372px] max-w-[calc(100%-24px)] bg-white rounded-2xl flex flex-col overflow-hidden transition-shadow duration-300 ${
          isSpotlighted
            ? 'border-2 border-[#38BDF8] ring-4 ring-[#38BDF8]/35 shadow-[0_24px_64px_rgba(15,23,42,0.42)]'
            : 'border border-[#E2E8F0] shadow-xl'
        }`}
      >
        {/* Hidden Real Local File Inputs */}
        <input
          ref={visualInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={handleVisualUpload}
        />
        <input
          ref={audioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={handleAudioUpload}
        />
        <input
          ref={customShapeInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleCustomShapeUpload}
        />

        {/* Drawer Header: Title + Top Dual Tabs (Looks & Audio | Properties) */}
        <div className="px-4 py-3 border-b border-[#E2E8F0] space-y-2.5 shrink-0">
          {onSaveDraft && <div>
            <h2 className="text-sm font-bold text-[#14244B]">{lang === 'zh' ? '保存为新素材' : 'Save as new asset'}</h2>
            <p className="text-xs text-slate-600 mt-1">{lang === 'zh' ? '确认后，选中的舞台对象会使用这个素材，并继续沿用原有规则。' : 'Save to use this asset on the selected stage object and keep its existing rule.'}</p>
          </div>}
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              value={asset.name}
              onChange={(e) =>
                onUpdateAsset(asset.id, (prev) => ({ ...prev, name: e.target.value }))
              }
              aria-label="Asset name"
              className="min-w-0 flex-1 font-display font-bold text-base text-[#14244B] bg-transparent hover:bg-[#F8FAFC] focus:bg-[#F8FAFC] border border-transparent focus:border-[#CBD5E1] rounded-lg px-1.5 py-0.5 -ml-1.5 focus:outline-none transition-colors truncate"
            />

            <div className="flex items-center gap-1 shrink-0">
              {!onSaveDraft && <button
                type="button"
                onClick={() => onDeleteAsset(asset.id)}
                title={ed.deleteAsset}
                aria-label={ed.deleteAsset}
                className="w-8 h-8 rounded-lg text-[#64748B] hover:text-[#E11D48] hover:bg-[#FFF1F2] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>}
              <button
                type="button"
                onClick={onClose}
                title={ed.close}
                aria-label={ed.close}
                className="w-8 h-8 rounded-lg text-[#64748B] hover:text-[#14244B] hover:bg-[#F1F5F9] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Dual Top Tabs for Characters, Objects, Backgrounds when Properties are unlocked */}
          {showPropertiesTab && (
            <div
              role="tablist"
              className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'looks'}
                onClick={() => onChangeTab('looks')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveTab === 'looks'
                    ? 'bg-white text-[#14244B] shadow-xs'
                    : 'text-[#64748B] hover:text-[#14244B]'
                }`}
              >
                <Palette className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{ed.tabLooksAudio}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'properties'}
                onClick={() => onChangeTab('properties')}
                className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  effectiveTab === 'properties'
                    ? 'bg-white text-[#14244B] shadow-xs'
                    : 'text-[#64748B] hover:text-[#14244B]'
                }`}
              >
                <Database className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{ed.tabProperties}</span>
                {properties.length > 0 && (
                  <span className="font-mono text-[11px] tabular-nums opacity-70">
                    {properties.length}
                  </span>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Editor Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {effectiveTab === 'properties' ? (
            <>
              {!!availableStageParameters.length && <label className="grid gap-1 rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-[#14244B]">
                {lang === 'zh' ? '添加玩法默认值' : 'Add a gameplay default'}
                <select value="" className="w-full rounded border border-slate-300 px-2 py-1.5" onChange={event => {
                  const parameter = availableStageParameters.find(item => item.id === event.target.value);
                  if (!parameter) return;
                  const variable = createStageParameterProperty(parameter, properties);
                  setPropertyModal({ mode: 'add', variable });
                }}>
                  <option value="">{lang === 'zh' ? '选择设计板参数' : 'Select a board parameter'}</option>
                  {availableStageParameters.map(parameter => <option key={parameter.id} value={parameter.id}>{parameter.name}</option>)}
                </select>
              </label>}
              {asset.stagePreset && !stageParameters?.length && <p className="text-xs text-slate-600">
                {lang === 'zh' ? '在 Design Board 的挑战卡上开放玩法参数后，就可以在这里为素材设置默认值。' : 'Expose a parameter on the Challenge card in Design Board to set its default for this asset.'}
              </p>}
            {/* Asset-level properties */}
            <section className="space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Database
                    className="w-3.5 h-3.5 text-[#14244B] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-[#14244B] truncate">
                    {ed.tabProperties}
                  </span>
                  <div className="relative group inline-flex items-center shrink-0">
                    <button
                      type="button"
                      aria-label={ed.propertiesHint}
                      className="w-5 h-5 rounded-full text-[#94A3B8] hover:text-[#14244B] hover:bg-[#F1F5F9] flex items-center justify-center transition-colors cursor-help focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4E9AE3]"
                    >
                      <Info className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <div
                      role="tooltip"
                      className={`pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute left-0 top-full mt-1.5 z-30 w-56 ${STUDIO_TOOLTIP_BOX}`}
                    >
                      {ed.propertiesHint}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPropertyModal({ mode: 'add' })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{ed.addPropertyBtn}</span>
                </button>
              </div>

              {properties.length === 0 ? (
                <div className="px-4 py-8 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-center">
                  <p className="text-xs text-[#64748B]">{ed.emptyProperties}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {properties.map((variable) => {
                    const rangeHint = formatNumberRangeHint(variable);
                    const timerSummary = formatTimerSummary(variable, lang);
                    const rawPlay =
                      variable.id in playValues
                        ? playValues[variable.id]
                        : variable.initialValue;
                    const playValue = coerceVariableValue(variable, rawPlay);
                    const isDirty = !areVariableValuesEqual(
                      variable.type,
                      playValue,
                      variable.initialValue,
                    );
                    const isHighlighted = highlightPropertyId === variable.id;

                    return (
                      <div
                        key={variable.id}
                        className={`p-3 rounded-xl border transition-all space-y-1.5 ${
                          isHighlighted
                            ? 'bg-[#F0F9FF] border-[#4E9AE3] ring-2 ring-[#4E9AE3]/35'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#CBD5E1]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#14244B] truncate">
                              {variable.name}
                            </div>
                            <div className="text-[11px] text-[#64748B] flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span>{propertyTypeLabel(variable.type)}</span>
                              {variable.stageParameterId && <span className="font-semibold text-blue-700">{lang === "zh" ? "舞台默认值" : "Stage default"}</span>}
                              {rangeHint && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {rangeHint}
                                  </span>
                                </>
                              )}
                              {timerSummary && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {timerSummary}
                                  </span>
                                </>
                              )}
                              {variable.type === 'choice' && variable.options && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">
                                    {variable.options.length} {st.choicesCount}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPropertyModal({ mode: 'edit', variable })}
                              title={st.editProp}
                              aria-label={st.editProp}
                              className="w-7 h-7 rounded-lg text-[#64748B] hover:text-[#14244B] hover:bg-white flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteProperty(asset.id, variable.id)}
                              title={st.deleteProp}
                              aria-label={st.deleteProp}
                              className="w-7 h-7 rounded-lg text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E2E8F0]/80 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[11px] text-[#64748B] shrink-0">
                              {variable.stageParameterId ? (lang === "zh" ? "默认值" : "Default") : st.colInitial}
                            </span>
                            <span className="font-mono font-bold tabular-nums text-[#14244B] truncate">
                              {formatVariableValue(variable, variable.initialValue, lang)}
                            </span>
                          </div>

                          {isDirty && (
                            <div className="flex items-center gap-1 text-[11px] text-[#B45309] font-semibold shrink-0">
                              <span>{ed.playOverrideTag}:</span>
                              <span className="font-mono tabular-nums">
                                {formatVariableValue(variable, playValue, lang)}
                              </span>
                            </div>
                          )}
                        </div>

                        {variable.description && (
                          <p className="text-[11px] text-[#64748B] leading-snug">
                            {variable.description}
                          </p>
                        )}
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={onOpenStateManager}
                    className="w-full mt-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#14244B] text-xs font-semibold text-[#14244B] transition-colors cursor-pointer"
                  >
                    <span>{ed.openInStateManager}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </section>
            </>
          ) : (
            /* ============================================================
               TAB 1: VISUAL & AUDIO (Color-coded State Folder Pages)
               ============================================================ */
            <div className={categoryMeta.supportsStates ? 'space-y-2' : 'space-y-5'}>
              {categoryMeta.supportsStates && (
                /* States Header */
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#14244B]">
                  <Shapes
                    className="w-3.5 h-3.5 text-[#14244B] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{ed.statesLabel}</span>
                </div>
              )}

              <div>
                {categoryMeta.supportsStates && (
                  /* Color-Coded Folder Tabs Strip */
                  <div
                    role="tablist"
                    aria-label={ed.statesLabel}
                    className="relative z-10 flex items-end flex-wrap gap-1 px-2.5 -mb-[1px]"
                  >
                    {asset.states.map((slot, idx) => {
                      const isActive = slot.id === activeState.id;
                      const isRenaming = renamingStateId === slot.id;
                      const theme = STATE_TAB_THEMES[idx % STATE_TAB_THEMES.length];

                      return (
                        <div
                          key={slot.id}
                          role="tab"
                          aria-selected={isActive}
                          style={{
                            backgroundColor: theme.tabBg,
                            borderColor: theme.borderColor,
                          }}
                          className={`relative inline-flex items-center rounded-t-xl border border-b-0 transition-all shrink-0 ${
                            isActive
                              ? 'z-10 px-1.5 pt-1.5 pb-2 shadow-[0_-2px_6px_rgba(15,23,42,0.06)]'
                              : 'z-0 mb-[1px] opacity-90 hover:opacity-100'
                          }`}
                        >
                          {isActive ? (
                            <div className="inline-flex items-center gap-0.5 bg-white text-[#14244B] rounded-md border border-[#14244B]/15 px-1.5 py-0.5 shadow-2xs">
                              {isRenaming ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={stateDraftName}
                                  onChange={(e) => setStateDraftName(e.target.value)}
                                  onBlur={() => handleCommitStateRename(slot.id)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleCommitStateRename(slot.id);
                                    if (e.key === 'Escape') setRenamingStateId(null);
                                  }}
                                  className="w-20 px-1 py-0 text-xs font-semibold text-[#14244B] bg-white rounded focus:outline-none"
                                />
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onDoubleClick={() => {
                                      setRenamingStateId(slot.id);
                                      setStateDraftName(slot.name);
                                    }}
                                    className="px-0.5 text-xs font-semibold text-[#14244B] whitespace-nowrap shrink-0 cursor-pointer"
                                  >
                                    {slot.name}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRenamingStateId(slot.id);
                                      setStateDraftName(slot.name);
                                    }}
                                    title={ed.renameState}
                                    aria-label={ed.renameState}
                                    className="w-4 h-4 rounded text-[#64748B] hover:text-[#14244B] hover:bg-[#F1F5F9] flex items-center justify-center cursor-pointer"
                                  >
                                    <Pencil className="w-2.5 h-2.5" aria-hidden="true" />
                                  </button>
                                  {asset.states.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteStateSlot(slot.id)}
                                      title={ed.deleteState}
                                      aria-label={ed.deleteState}
                                      className="w-4 h-4 rounded text-[#64748B] hover:text-[#E11D48] hover:bg-[#FFF1F2] flex items-center justify-center cursor-pointer"
                                    >
                                      <X className="w-2.5 h-2.5" aria-hidden="true" />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAsset(asset.id, (prev) => ({
                                  ...prev,
                                  activeStateId: slot.id,
                                }))
                              }
                              className="px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {slot.name}
                            </button>
                          )}
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      onClick={handleAddStateSlot}
                      title={ed.addStateTitle}
                      aria-label={ed.addStateBtn}
                      className="w-7 h-7 mb-1.5 ml-0.5 rounded-lg border border-dashed border-[#CBD5E1] text-[#64748B] hover:text-[#14244B] hover:border-[#14244B] hover:bg-[#F8FAFC] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {/* Folder Frame (colored when multi-state, flat clean container otherwise) */}
                <div
                  style={
                    categoryMeta.supportsStates
                      ? {
                          backgroundColor: activeStateTheme.frameBg,
                          borderColor: activeStateTheme.borderColor,
                        }
                      : undefined
                  }
                  className={
                    categoryMeta.supportsStates
                      ? 'rounded-2xl border p-2 transition-colors duration-200 shadow-xs'
                      : ''
                  }
                >
                <div
                  className={
                    categoryMeta.supportsStates
                      ? 'bg-white rounded-xl border border-[#14244B]/12 p-3.5 space-y-5'
                      : 'space-y-5'
                  }
                >
                  {/* ============================================================
                      SECTION 1: INDICATOR VALUE DISPLAY OR VISUAL (Text / Image)
                     ============================================================ */}
        <section className="space-y-3">
          {isIndicatorMode ? (
            <>
              {/* Value Display Header Dropdown Selector with Checkmarks */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14244B]">
                  <Gauge className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                  <span>{ed.valueDisplayTypeSection}</span>
                </span>

                <div ref={displayTypeMenuRef} className="relative">
                  {(() => {
                    const barIcon = (
                      <svg
                        viewBox="0 0 16 16"
                        className="w-3.5 h-3.5 shrink-0"
                        fill="none"
                        aria-hidden="true"
                      >
                        <rect
                          x="1.5"
                          y="5"
                          width="13"
                          height="6"
                          rx="3"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        />
                        <rect
                          x="3"
                          y="6.5"
                          width="7"
                          height="3"
                          rx="1.5"
                          fill="currentColor"
                        />
                      </svg>
                    );
                    const displayOptions = [
                      {
                        id: 'continuous-bar' as const,
                        label: ed.valueDisplayContinuousBar,
                        icon: barIcon,
                      },
                      {
                        id: 'separated-units' as const,
                        label: ed.valueDisplaySeparatedUnits,
                        icon: <Shapes className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
                      },
                      {
                        id: 'number-text' as const,
                        label: ed.valueDisplayNumberText,
                        icon: <Hash className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
                      },
                    ];
                    const activeOpt =
                      displayOptions.find((o) => o.id === indicatorConfig.displayType) ??
                      displayOptions[0];

                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => setDisplayTypeMenuOpen((v) => !v)}
                          className="min-w-[144px] px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#4E9AE3] text-[11px] font-semibold text-[#14244B] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span className="text-[#4E9AE3] flex items-center shrink-0">
                              {activeOpt.icon}
                            </span>
                            <span className="truncate">{activeOpt.label}</span>
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
                              displayTypeMenuOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>

                        {displayTypeMenuOpen && (
                          <div className="absolute right-0 mt-1 w-44 rounded-xl bg-white border border-[#E2E8F0] shadow-lg p-1 z-30 space-y-0.5">
                            {displayOptions.map((opt) => {
                              const selected = opt.id === indicatorConfig.displayType;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => {
                                    if (opt.id === 'number-text') {
                                      updateIndicator({
                                        displayType: 'number-text',
                                        numberTypography:
                                          indicatorConfig.numberTypography ??
                                          createDefaultIndicatorNumberTypography(),
                                      });
                                    } else {
                                      updateIndicator({ displayType: opt.id });
                                    }
                                    setIndicatorTestValue(null);
                                    setDisplayTypeMenuOpen(false);
                                  }}
                                  className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                    selected
                                      ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                                      : 'text-[#334155] hover:bg-[#F8FAFC] font-medium'
                                  }`}
                                >
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <span
                                      className={`flex items-center shrink-0 ${
                                        selected ? 'text-[#2563EB]' : 'text-[#64748B]'
                                      }`}
                                    >
                                      {opt.icon}
                                    </span>
                                    <span className="truncate">{opt.label}</span>
                                  </span>
                                  {selected && (
                                    <Check
                                      className="w-3.5 h-3.5 text-[#2563EB] shrink-0"
                                      aria-hidden="true"
                                    />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Smooth Animated Live Preview Box */}
              <div
                className={`p-3.5 rounded-xl border border-[#E2E8F0] space-y-2.5 ${
                  indicatorConfig.displayType === 'number-text' &&
                  indicatorNumberTypo.textColor.toUpperCase() === '#FFFFFF'
                    ? 'bg-[#14244B]'
                    : 'bg-[#F8FAFC]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-semibold ${
                      indicatorConfig.displayType === 'number-text' &&
                      indicatorNumberTypo.textColor.toUpperCase() === '#FFFFFF'
                        ? 'text-white/80'
                        : 'text-[#475569]'
                    }`}
                  >
                    {ed.indicatorBoundPreviewLabel}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-bold tabular-nums ${
                      indicatorConfig.displayType === 'number-text' &&
                      indicatorNumberTypo.textColor.toUpperCase() === '#FFFFFF'
                        ? 'text-white'
                        : 'text-[#14244B]'
                    }`}
                  >
                    {indicatorConfig.displayType === 'number-text'
                      ? previewNumberDisplayText
                      : `${Math.round(previewCurrentValue * 10) / 10} / ${previewMax}`}
                  </span>
                </div>

                <div className="py-2 flex items-center justify-center">
                  <IndicatorPreview
                    config={indicatorConfig}
                    currentValue={previewCurrentValue}
                    minValue={previewMin}
                    maxValue={previewMax}
                    displayText={previewNumberDisplayText}
                    unitCountOverride={previewAlignedUnitCount}
                  />
                </div>

                {/* Interactive Value Test Scrub to preview smooth animation */}
                <div className="pt-2 border-t border-[#E2E8F0] space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-[#64748B] font-medium">
                      {ed.indicatorTestValue}
                    </span>
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const stepAmount =
                            indicatorConfig.displayType === 'separated-units'
                              ? indicatorConfig.progressiveFill
                                ? previewMax - previewMin <= 20
                                  ? 0.5
                                  : Math.max(1, Math.round((previewMax - previewMin) / 20))
                                : 1
                              : Math.max(1, Math.round((previewMax - previewMin) / 10));
                          setIndicatorTestValue(
                            Math.max(
                              previewMin,
                              Math.round((previewCurrentValue - stepAmount) * 10) / 10,
                            ),
                          );
                        }}
                        aria-label="Decrease preview value"
                        className="w-5 h-5 rounded border border-[#CBD5E1] bg-white hover:border-[#14244B] text-[#64748B] hover:text-[#14244B] flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const stepAmount =
                            indicatorConfig.displayType === 'separated-units'
                              ? indicatorConfig.progressiveFill
                                ? previewMax - previewMin <= 20
                                  ? 0.5
                                  : Math.max(1, Math.round((previewMax - previewMin) / 20))
                                : 1
                              : Math.max(1, Math.round((previewMax - previewMin) / 10));
                          setIndicatorTestValue(
                            Math.min(
                              previewMax,
                              Math.round((previewCurrentValue + stepAmount) * 10) / 10,
                            ),
                          );
                        }}
                        aria-label="Increase preview value"
                        className="w-5 h-5 rounded border border-[#CBD5E1] bg-white hover:border-[#14244B] text-[#64748B] hover:text-[#14244B] flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                      </button>
                      {indicatorTestValue !== null && (
                        <button
                          type="button"
                          onClick={() => setIndicatorTestValue(null)}
                          title={ed.indicatorResetDefault}
                          className="w-5 h-5 rounded text-[#64748B] hover:text-[#14244B] flex items-center justify-center cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={previewMin}
                    max={previewMax}
                    step={
                      indicatorConfig.displayType === 'separated-units' &&
                      indicatorConfig.progressiveFill &&
                      previewMax - previewMin <= 20
                        ? 0.1
                        : 1
                    }
                    value={Math.max(previewMin, Math.min(previewMax, previewCurrentValue))}
                    onChange={(e) => setIndicatorTestValue(Number(e.target.value))}
                    className="w-full accent-[#14244B] cursor-pointer"
                  />
                </div>
              </div>

              {/* Appearance Card */}
              <div className="p-3 rounded-xl border border-[#E2E8F0] bg-white space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#14244B]">
                  {indicatorConfig.displayType === 'number-text' ? (
                    <Type className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                  ) : (
                    <Palette className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                  )}
                  <span>{ed.indicatorAppearanceTitle}</span>
                </div>

                {indicatorConfig.displayType === 'number-text' ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-[1fr_auto] gap-2.5 items-end">
                      <div className="space-y-1 min-w-0">
                        <label className="block text-[11px] font-medium text-[#64748B]">
                          {ed.fontFamily}
                        </label>
                        <select
                          value={indicatorNumberTypo.fontId}
                          onChange={(e) =>
                            updateIndicatorNumberTypo({
                              fontId: e.target.value as InterfaceFontId,
                            })
                          }
                          className="w-full px-2 py-1.5 text-xs text-[#14244B] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#4E9AE3]"
                        >
                          {(Object.keys(INTERFACE_FONT_MAP) as InterfaceFontId[]).map((fid) => (
                            <option key={fid} value={fid}>
                              {lang === 'zh'
                                ? INTERFACE_FONT_MAP[fid].labelZh
                                : INTERFACE_FONT_MAP[fid].labelEn}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1 shrink-0">
                        <div className="text-[11px] font-medium text-[#64748B]">
                          {ed.fontStyle}
                        </div>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              updateIndicatorNumberTypo({
                                fontWeight: indicatorNumberTypo.fontWeight === 700 ? 500 : 700,
                              })
                            }
                            aria-pressed={indicatorNumberTypo.fontWeight === 700}
                            title={ed.weightBold}
                            aria-label={ed.weightBold}
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                              indicatorNumberTypo.fontWeight === 700
                                ? 'bg-[#14244B] text-white border-[#14244B]'
                                : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:text-[#14244B]'
                            }`}
                          >
                            <Bold className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateIndicatorNumberTypo({
                                italic: !indicatorNumberTypo.italic,
                              })
                            }
                            aria-pressed={indicatorNumberTypo.italic}
                            title={ed.italic}
                            aria-label={ed.italic}
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                              indicatorNumberTypo.italic
                                ? 'bg-[#14244B] text-white border-[#14244B]'
                                : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:text-[#14244B]'
                            }`}
                          >
                            <Italic className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateIndicatorNumberTypo({
                                underline: !indicatorNumberTypo.underline,
                              })
                            }
                            aria-pressed={indicatorNumberTypo.underline}
                            title={ed.underline}
                            aria-label={ed.underline}
                            className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                              indicatorNumberTypo.underline
                                ? 'bg-[#14244B] text-white border-[#14244B]'
                                : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:text-[#14244B]'
                            }`}
                          >
                            <Underline className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-[#64748B]">{ed.fontSize}</span>
                        <span className="font-mono tabular-nums text-[#14244B] font-semibold">
                          {indicatorNumberTypo.fontSize}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={14}
                        max={44}
                        value={indicatorNumberTypo.fontSize}
                        onChange={(e) =>
                          updateIndicatorNumberTypo({ fontSize: Number(e.target.value) })
                        }
                        className="w-full accent-[#14244B] cursor-pointer"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-medium text-[#64748B]">
                        {ed.textColor}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {TEXT_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => updateIndicatorNumberTypo({ textColor: hex })}
                            style={{ backgroundColor: hex }}
                            aria-label={hex}
                            className={`w-6 h-6 rounded-md border cursor-pointer transition-transform ${
                              indicatorNumberTypo.textColor.toLowerCase() === hex.toLowerCase()
                                ? 'ring-2 ring-[#4E9AE3] ring-offset-1 border-[#14244B]/30 scale-105'
                                : 'border-[#CBD5E1]'
                            }`}
                          />
                        ))}
                        <input
                          type="color"
                          value={indicatorNumberTypo.textColor}
                          onChange={(e) =>
                            updateIndicatorNumberTypo({ textColor: e.target.value })
                          }
                          aria-label={ed.textColor}
                          className="w-6 h-6 rounded border border-[#CBD5E1] cursor-pointer bg-transparent p-0"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                {/* Component Image Rows */}
                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold text-[#475569]">
                    {ed.indicatorComponentImage}
                  </div>

                  {indicatorConfig.displayType === 'continuous-bar' ? (
                    <>
                      {/* Bar Shape Dropdown (Pill / Rounded / Sharp / Ring / Upload Custom Shape) */}
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`bar-shape-${asset.id}`}
                          className="text-[11px] text-[#64748B] shrink-0"
                        >
                          {ed.indicatorShapeLabel}
                        </label>
                        <select
                          id={`bar-shape-${asset.id}`}
                          value={indicatorConfig.barShape ?? 'pill'}
                          onChange={(e) => {
                            const nextShape = e.target.value as BarShapeId;
                            if (nextShape === 'custom') {
                              pendingCustomShapeKindRef.current = 'bar';
                              customShapeInputRef.current?.click();
                              return;
                            }
                            const emptyColor =
                              indicatorConfig.emptyBarColor ?? DEFAULT_EMPTY_BAR_COLOR;
                            const fillColor =
                              indicatorConfig.fillBarColor ?? DEFAULT_FILL_BAR_COLOR;
                            updateIndicator({
                              barShape: nextShape,
                              emptyBarUrl: buildBarEmptySvg(nextShape, emptyColor),
                              fillBarUrl: buildBarFillSvg(nextShape, fillColor),
                              emptyBarName: undefined,
                              fillBarName: undefined,
                            });
                          }}
                          className="w-44 px-2 py-1 text-[11px] font-semibold text-[#14244B] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#4E9AE3] cursor-pointer"
                        >
                          <option value="pill">{ed.indicatorBarShapePill}</option>
                          <option value="rounded">{ed.indicatorBarShapeRounded}</option>
                          <option value="sharp">{ed.indicatorBarShapeSharp}</option>
                          <option value="ring">{ed.indicatorBarShapeRing}</option>
                          <option value="custom">{ed.indicatorShapeCustom}</option>
                        </select>
                      </div>

                      {indicatorConfig.barShape === 'custom' &&
                        indicatorConfig.customBarShapeUrl && (
                          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={indicatorConfig.customBarShapeUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-6 h-4 rounded object-contain bg-white border border-[#E2E8F0] shrink-0"
                              />
                              <span className="text-[11px] text-[#475569] truncate">
                                {indicatorConfig.customBarShapeName ?? ed.indicatorShapeCustom}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                pendingCustomShapeKindRef.current = 'bar';
                                customShapeInputRef.current?.click();
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#CBD5E1] bg-white hover:border-[#14244B] text-[10.5px] font-semibold text-[#14244B] shrink-0 cursor-pointer"
                            >
                              <Upload className="w-2.5 h-2.5 text-[#64748B]" aria-hidden="true" />
                              <span>{ed.indicatorCustomShapeReupload}</span>
                            </button>
                          </div>
                        )}

                      {/* Empty Bar Color (Always Visible) */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#64748B]">
                          {ed.indicatorEmptyBarColor}
                        </span>
                        <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#14244B] cursor-pointer">
                          <input
                            type="color"
                            value={indicatorConfig.emptyBarColor ?? DEFAULT_EMPTY_BAR_COLOR}
                            onChange={(e) => {
                              const hex = e.target.value;
                              if (indicatorConfig.barShape === 'custom') {
                                updateIndicator({ emptyBarColor: hex });
                                return;
                              }
                              updateIndicator({
                                emptyBarColor: hex,
                                emptyBarUrl: buildBarEmptySvg(
                                  indicatorConfig.barShape ?? 'pill',
                                  hex,
                                ),
                                emptyBarName: undefined,
                              });
                            }}
                            aria-label={ed.indicatorEmptyBarColor}
                            className="w-4 h-4 rounded-sm border-0 bg-transparent p-0 cursor-pointer"
                          />
                          <span className="font-mono text-[10.5px] uppercase text-[#475569] tabular-nums">
                            {indicatorConfig.emptyBarColor ?? DEFAULT_EMPTY_BAR_COLOR}
                          </span>
                        </label>
                      </div>

                      {/* Fill Image Color (Always Visible) */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#64748B]">
                          {ed.indicatorFillImageColor}
                        </span>
                        <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#14244B] cursor-pointer">
                          <input
                            type="color"
                            value={indicatorConfig.fillBarColor ?? DEFAULT_FILL_BAR_COLOR}
                            onChange={(e) => {
                              const hex = e.target.value;
                              if (indicatorConfig.barShape === 'custom') {
                                updateIndicator({ fillBarColor: hex });
                                return;
                              }
                              updateIndicator({
                                fillBarColor: hex,
                                fillBarUrl: buildBarFillSvg(
                                  indicatorConfig.barShape ?? 'pill',
                                  hex,
                                ),
                                fillBarName: undefined,
                              });
                            }}
                            aria-label={ed.indicatorFillImageColor}
                            className="w-4 h-4 rounded-sm border-0 bg-transparent p-0 cursor-pointer"
                          />
                          <span className="font-mono text-[10.5px] uppercase text-[#475569] tabular-nums">
                            {indicatorConfig.fillBarColor ?? DEFAULT_FILL_BAR_COLOR}
                          </span>
                        </label>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Unit Shape Dropdown (Heart / Star / Shield / Bullet / Upload Custom Shape) */}
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`unit-shape-${asset.id}`}
                          className="text-[11px] text-[#64748B] shrink-0"
                        >
                          {ed.indicatorUnitShapeLabel}
                        </label>
                        <select
                          id={`unit-shape-${asset.id}`}
                          value={indicatorConfig.unitShape ?? 'heart'}
                          onChange={(e) => {
                            const nextShape = e.target.value as UnitShapeId;
                            if (nextShape === 'custom') {
                              pendingCustomShapeKindRef.current = 'unit';
                              customShapeInputRef.current?.click();
                              return;
                            }
                            const fullColor =
                              indicatorConfig.fullIconColor ?? DEFAULT_FULL_ICON_COLOR;
                            const emptyColor =
                              indicatorConfig.emptyIconColor ?? DEFAULT_EMPTY_ICON_COLOR;
                            updateIndicator({
                              unitShape: nextShape,
                              fullIconUrl: buildUnitIconSvg(nextShape, fullColor, true),
                              emptyIconUrl: buildUnitIconSvg(nextShape, emptyColor, false),
                              fullIconName: undefined,
                              emptyIconName: undefined,
                            });
                          }}
                          className="w-44 px-2 py-1 text-[11px] font-semibold text-[#14244B] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#4E9AE3] cursor-pointer"
                        >
                          <option value="heart">{ed.indicatorUnitShapeHeart}</option>
                          <option value="star">{ed.indicatorUnitShapeStar}</option>
                          <option value="shield">{ed.indicatorUnitShapeShield}</option>
                          <option value="bullet">{ed.indicatorUnitShapeBullet}</option>
                          <option value="custom">{ed.indicatorShapeCustom}</option>
                        </select>
                      </div>

                      {indicatorConfig.unitShape === 'custom' &&
                        indicatorConfig.customUnitShapeUrl && (
                          <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
                            <div className="flex items-center gap-2 min-w-0">
                              <img
                                src={indicatorConfig.customUnitShapeUrl}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 rounded object-contain bg-white border border-[#E2E8F0] shrink-0"
                              />
                              <span className="text-[11px] text-[#475569] truncate">
                                {indicatorConfig.customUnitShapeName ?? ed.indicatorShapeCustom}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                pendingCustomShapeKindRef.current = 'unit';
                                customShapeInputRef.current?.click();
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#CBD5E1] bg-white hover:border-[#14244B] text-[10.5px] font-semibold text-[#14244B] shrink-0 cursor-pointer"
                            >
                              <Upload className="w-2.5 h-2.5 text-[#64748B]" aria-hidden="true" />
                              <span>{ed.indicatorCustomShapeReupload}</span>
                            </button>
                          </div>
                        )}

                      {/* Full Icon Color (Always Visible) */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#64748B]">
                          {ed.indicatorFullIconColor}
                        </span>
                        <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#14244B] cursor-pointer">
                          <input
                            type="color"
                            value={indicatorConfig.fullIconColor ?? DEFAULT_FULL_ICON_COLOR}
                            onChange={(e) => {
                              const hex = e.target.value;
                              if (indicatorConfig.unitShape === 'custom') {
                                updateIndicator({ fullIconColor: hex });
                                return;
                              }
                              updateIndicator({
                                fullIconColor: hex,
                                fullIconUrl: buildUnitIconSvg(
                                  indicatorConfig.unitShape ?? 'heart',
                                  hex,
                                  true,
                                ),
                                fullIconName: undefined,
                              });
                            }}
                            aria-label={ed.indicatorFullIconColor}
                            className="w-4 h-4 rounded-sm border-0 bg-transparent p-0 cursor-pointer"
                          />
                          <span className="font-mono text-[10.5px] uppercase text-[#475569] tabular-nums">
                            {indicatorConfig.fullIconColor ?? DEFAULT_FULL_ICON_COLOR}
                          </span>
                        </label>
                      </div>

                      {/* Empty Icon Color (Always Visible) */}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#64748B]">
                          {ed.indicatorEmptyIconColor}
                        </span>
                        <label className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#14244B] cursor-pointer">
                          <input
                            type="color"
                            value={indicatorConfig.emptyIconColor ?? DEFAULT_EMPTY_ICON_COLOR}
                            onChange={(e) => {
                              const hex = e.target.value;
                              if (indicatorConfig.unitShape === 'custom') {
                                updateIndicator({ emptyIconColor: hex });
                                return;
                              }
                              updateIndicator({
                                emptyIconColor: hex,
                                emptyIconUrl: buildUnitIconSvg(
                                  indicatorConfig.unitShape ?? 'heart',
                                  hex,
                                  false,
                                ),
                                emptyIconName: undefined,
                              });
                            }}
                            aria-label={ed.indicatorEmptyIconColor}
                            className="w-4 h-4 rounded-sm border-0 bg-transparent p-0 cursor-pointer"
                          />
                          <span className="font-mono text-[10.5px] uppercase text-[#475569] tabular-nums">
                            {indicatorConfig.emptyIconColor ?? DEFAULT_EMPTY_ICON_COLOR}
                          </span>
                        </label>
                      </div>
                    </>
                  )}
                </div>

                {/* Direct Fill Direction (Continuous Bar) OR Number of Icons + Space Between Icons + Progressive Fill (Separated Units) */}
                <div className="pt-2.5 border-t border-[#F1F5F9] space-y-2.5">
                  {indicatorConfig.displayType === 'continuous-bar' ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        {ed.indicatorFillDirection}
                      </span>
                      <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0]">
                        {(['ltr', 'rtl'] as BarFillDirection[]).map((dir) => (
                          <button
                            key={dir}
                            type="button"
                            onClick={() => updateIndicator({ fillDirection: dir })}
                            className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              indicatorConfig.fillDirection === dir
                                ? 'bg-white text-[#14244B] shadow-xs'
                                : 'text-[#64748B] hover:text-[#14244B]'
                            }`}
                          >
                            {dir === 'ltr' ? ed.indicatorDirLtr : ed.indicatorDirRtl}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <label
                            htmlFor={`unit-count-${asset.id}`}
                            className="text-[11px] font-semibold text-[#475569] shrink-0"
                          >
                            {ed.indicatorNumberOfIcons}
                          </label>
                          {resolvedIndicatorBounds.isAlignedToPropertyMax && (
                            <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[9.5px] font-semibold truncate">
                              {ed.indicatorAlignedToPropMax}
                            </span>
                          )}
                        </div>
                        <div className="inline-flex items-center gap-1 shrink-0">
                          {indicatorConfig.unitCountCustom && boundVariable && (
                            <button
                              type="button"
                              onClick={() => updateIndicator({ unitCountCustom: false })}
                              title={ed.indicatorAlignedToPropMax}
                              className="w-6 h-6 rounded-md text-[#64748B] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                          <input
                            id={`unit-count-${asset.id}`}
                            type="number"
                            min={1}
                            max={20}
                            value={
                              previewAlignedUnitCount ?? indicatorConfig.unitCount ?? 5
                            }
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10);
                              const clamped = Number.isFinite(parsed)
                                ? Math.max(1, Math.min(20, parsed))
                                : 1;
                              updateIndicator({
                                unitCount: clamped,
                                unitCountCustom: true,
                              });
                            }}
                            className="w-20 px-2 py-1 text-right font-mono text-xs font-bold tabular-nums text-[#14244B] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#4E9AE3]"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[#475569]">
                            {ed.indicatorIconSpacing}
                          </span>
                          <span className="font-mono tabular-nums font-semibold text-[#14244B]">
                            {indicatorConfig.iconSpacing}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          step={1}
                          value={indicatorConfig.iconSpacing}
                          onChange={(e) =>
                            updateIndicator({ iconSpacing: Number(e.target.value) })
                          }
                          className="w-full accent-[#14244B] cursor-pointer"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="inline-flex items-center gap-1 min-w-0">
                          <span className="text-[11px] font-semibold text-[#475569]">
                            {ed.indicatorProgressiveFill}
                          </span>
                          <HoverInfoTooltip
                            text={ed.indicatorProgressiveFillTooltip}
                            buttonClassName="w-4 h-4"
                            iconClassName="w-3 h-3"
                          />
                        </div>
                        <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0] shrink-0">
                          <button
                            type="button"
                            onClick={() => updateIndicator({ progressiveFill: false })}
                            className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              !indicatorConfig.progressiveFill
                                ? 'bg-white text-[#14244B] shadow-xs'
                                : 'text-[#64748B] hover:text-[#14244B]'
                            }`}
                          >
                            {ed.indicatorFillWholeOnly}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateIndicator({ progressiveFill: true })}
                            className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              indicatorConfig.progressiveFill
                                ? 'bg-white text-[#14244B] shadow-xs'
                                : 'text-[#64748B] hover:text-[#14244B]'
                            }`}
                          >
                            {ed.indicatorFillProgressive}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
                  </>
                )}
              </div>

              {/* Property Binding Card (Hover tooltip + Right-aligned Subject & Property selectors) */}
              <div className="p-3 rounded-xl border border-[#E2E8F0] bg-white space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#14244B]">
                  <Database className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                  <span>{ed.indicatorPropertyBindingTitle}</span>
                  <HoverInfoTooltip text={ed.indicatorBindingSubtitle} />
                </div>

                {propertyOwners.length === 0 ? (
                  <div className="p-3 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-center space-y-2">
                    <p className="text-[11px] text-[#64748B]">
                      {ed.indicatorNoOwnersHint}
                    </p>
                    <button
                      type="button"
                      onClick={onOpenStateManager}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      <span>{ed.indicatorCreateInPropertiesBtn}</span>
                      <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {/* 1. Subject (Label Left, Selector Right) */}
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`bind-owner-${asset.id}`}
                        className="text-[11px] font-semibold text-[#475569] shrink-0"
                      >
                        {ed.indicatorOwnerLabel}
                      </label>
                      <select
                        id={`bind-owner-${asset.id}`}
                        value={selectedOwner?.optionValue ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            updateIndicator({
                              boundOwnerType: undefined,
                              boundOwnerAssetId: undefined,
                              boundOwnerGroupDefId: undefined,
                              boundVariableId: undefined,
                              unitCountCustom: false,
                            });
                            setIndicatorTestValue(null);
                            return;
                          }
                          const owner = propertyOwners.find((o) => o.optionValue === val);
                          if (!owner) return;
                          const firstNumeric =
                            owner.variables.find(
                              (v) => v.type === 'number' || v.type === 'timer',
                            ) ?? owner.variables[0];
                          updateIndicator({
                            boundOwnerType: owner.ownerType,
                            boundOwnerAssetId: owner.ownerAssetId,
                            boundOwnerGroupDefId: owner.ownerGroupDefId,
                            boundVariableId: firstNumeric?.id,
                            unitCountCustom: false,
                          });
                          setIndicatorTestValue(null);
                        }}
                        className="w-44 px-2 py-1 text-[11px] font-semibold text-[#14244B] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#4E9AE3] cursor-pointer"
                      >
                        <option value="">{ed.indicatorPickPlaceholder}</option>
                        {propertyOwnerGroups.map((grp) => (
                          <optgroup key={grp.key} label={grp.label}>
                            {grp.owners.map((owner) => (
                              <option key={owner.optionValue} value={owner.optionValue}>
                                {owner.label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>

                    {/* 2. Property (Label Left, Selector Right) */}
                    {selectedOwner && (
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
                        <label
                          htmlFor={`bind-prop-${asset.id}`}
                          className="text-[11px] font-semibold text-[#475569] shrink-0"
                        >
                          {ed.indicatorPropertyLabel}
                        </label>
                        {selectedOwner.variables.length === 0 ? (
                          <span className="text-[11px] text-[#94A3B8]">
                            {ed.indicatorNoPropsInOwner}
                          </span>
                        ) : (
                          <select
                            id={`bind-prop-${asset.id}`}
                            value={indicatorConfig.boundVariableId ?? ''}
                            onChange={(e) => {
                              updateIndicator({
                                boundVariableId: e.target.value || undefined,
                                unitCountCustom: false,
                              });
                              setIndicatorTestValue(null);
                            }}
                            className="w-44 px-2 py-1 text-[11px] font-semibold text-[#14244B] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#4E9AE3] cursor-pointer"
                          >
                            <option value="">{ed.indicatorPickPlaceholder}</option>
                            {selectedOwner.variables.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.name} ({propertyTypeLabel(v.type)})
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    {/* Inherited Initial / Min / Max Summary */}
                    {boundVariable && (
                      <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-[#F1F5F9]">
                        <div className="px-2 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                          <div className="text-[10px] text-[#64748B]">
                            {ed.indicatorBoundInitial}
                          </div>
                          <div className="text-xs font-mono font-bold tabular-nums text-[#14244B] truncate">
                            {formatVariableValue(
                              boundVariable,
                              boundVariable.initialValue,
                              lang,
                            )}
                          </div>
                        </div>
                        <div className="px-2 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                          <div className="text-[10px] text-[#64748B]">
                            {ed.indicatorBoundMin}
                          </div>
                          <div className="text-xs font-mono font-bold tabular-nums text-[#14244B] truncate">
                            {boundVarBounds.min !== null
                              ? boundVarBounds.min
                              : ed.indicatorUnsetBound}
                          </div>
                        </div>
                        <div className="px-2 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                          <div className="text-[10px] text-[#64748B]">
                            {ed.indicatorBoundMax}
                          </div>
                          <div className="text-xs font-mono font-bold tabular-nums text-[#14244B] truncate">
                            {boundVarBounds.max !== null
                              ? boundVarBounds.max
                              : ed.indicatorUnsetBound}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14244B]">
                  {isInterfaceTextMode ? (
                    <Type className="w-3.5 h-3.5 text-[#14244B] shrink-0" aria-hidden="true" />
                  ) : (
                    <ImageIcon
                      className="w-3.5 h-3.5 text-[#14244B] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <span>{ed.visualSection}</span>
                </span>
              </div>

              {/* Live WYSIWYG Preview Box */}
              <div
                className={`rounded-xl border border-[#E2E8F0] overflow-hidden ${
                  typography?.textColor === '#FFFFFF'
                    ? 'bg-[#14244B]'
                    : 'bg-[#F8FAFC] studio-dot-grid'
                }`}
              >
                {isInterfaceTextMode && typography ? (
                  <EffectedTextPreview
                    lang={lang}
                    typography={typography}
                    fallbackText={asset.name}
                    effects={activeState.visualEffects}
                    replayNonce={dynamicReplayNonce}
                  />
                ) : (
                  <EffectedMediaPreview
                    lang={lang}
                    mediaKind={activeState.mediaKind}
                    mediaUrl={activeState.mediaUrl}
                    alt={asset.name}
                    effects={activeState.visualEffects}
                    replayNonce={dynamicReplayNonce}
                    slotOverlay={
                      isPanelsMode && contentSlot.enabled ? (
                        <div
                          ref={panelSlotStageRef}
                          className="absolute inset-0 select-none"
                        >
                          {(() => {
                            const linkedTypo = linkedTextAsset?.typography;
                            const previewFontFamily = linkedTypo
                              ? INTERFACE_FONT_MAP[linkedTypo.fontId]?.cssFamily
                              : undefined;
                            const previewFontSize = linkedTypo
                              ? Math.max(
                                  10,
                                  Math.min(18, Math.round(linkedTypo.fontSize * 0.56)),
                                )
                              : 12;
                            const hAlign = contentSlot.textAlign ?? 'left';
                            const vAlign = contentSlot.verticalAlign ?? 'top';
                            return (
                              <div
                                onPointerDown={(e) =>
                                  handleStartPanelSlotDrag(e, 'move')
                                }
                                style={{
                                  left: `${contentSlot.x}%`,
                                  top: `${contentSlot.y}%`,
                                  width: `${contentSlot.width}%`,
                                  height: `${contentSlot.height}%`,
                                }}
                                className={`absolute border-2 border-dashed border-[#4E9AE3] bg-[#4E9AE3]/12 rounded-md cursor-move px-1.5 py-1 flex overflow-hidden shadow-[0_0_0_1px_rgba(255,255,255,0.75)] ${
                                  vAlign === 'middle'
                                    ? 'items-center'
                                    : vAlign === 'bottom'
                                      ? 'items-end'
                                      : 'items-start'
                                }`}
                              >
                                <div
                                  style={{
                                    fontFamily: previewFontFamily,
                                    fontSize: `${previewFontSize}px`,
                                    fontWeight: linkedTypo?.fontWeight ?? 600,
                                    fontStyle: linkedTypo?.italic ? 'italic' : 'normal',
                                    textDecoration: linkedTypo?.underline
                                      ? 'underline'
                                      : 'none',
                                    color: linkedTypo?.textColor ?? '#14244B',
                                    textAlign: hAlign,
                                  }}
                                  className="w-full leading-tight break-words pointer-events-none select-none"
                                >
                                  {linkedTypo?.text?.trim() || ed.contentSlotSampleLine}
                                </div>

                                {(
                                  [
                                    {
                                      corner: 'nw' as const,
                                      cls: '-top-1 -left-1 cursor-nwse-resize',
                                    },
                                    {
                                      corner: 'ne' as const,
                                      cls: '-top-1 -right-1 cursor-nesw-resize',
                                    },
                                    {
                                      corner: 'sw' as const,
                                      cls: '-bottom-1 -left-1 cursor-nesw-resize',
                                    },
                                    {
                                      corner: 'se' as const,
                                      cls: '-bottom-1 -right-1 cursor-nwse-resize',
                                    },
                                  ] as const
                                ).map(({ corner, cls }) => (
                                  <div
                                    key={corner}
                                    onPointerDown={(e) =>
                                      handleStartPanelSlotDrag(e, corner)
                                    }
                                    className={`absolute ${cls} w-2.5 h-2.5 rounded-xs bg-white border-[1.5px] border-[#4E9AE3] shadow-xs`}
                                  />
                                ))}
                              </div>
                            );
                          })()}
                        </div>
                      ) : undefined
                    }
                  />
                )}
              </div>

              {/* Unified AI Generate, Upload & Shared All Assets Library Bar below Preview */}
              {!isInterfaceTextMode && (
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const nextOpen = openAiChannel === 'visual' ? null : 'visual';
                      if (nextOpen === 'visual' && activeState.candidates.length === 0) {
                        const heroPresetId = resolveGuidanceHeroPresetId(asset);
                        const objectPresetId = resolveGuidanceObjectPresetId(asset);
                        if (heroPresetId) {
                          updateActiveState((slot) => ({
                            ...slot,
                            candidates: getGuidanceHeroPresetCandidates(heroPresetId),
                          }));
                        } else if (objectPresetId) {
                          updateActiveState((slot) => ({
                            ...slot,
                            candidates: getGuidanceObjectPresetCandidates(objectPresetId),
                          }));
                        }
                      }
                      setOpenAiChannel(nextOpen);
                    }}
                    className={`inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      openAiChannel === 'visual'
                        ? 'bg-[#14244B] text-white border-[#14244B]'
                        : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#14244B] hover:text-[#14244B]'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{ed.aiGenerate}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => visualInputRef.current?.click()}
                    title={ed.uploadVisualTitle}
                    className="inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#14244B] hover:text-[#14244B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{ed.upload}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenAiChannel(null);
                      onOpenLibraryForSlot?.('visual', t.allAssetsSlotVisual);
                    }}
                    className="inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#14244B] hover:text-[#14244B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                    <span>{ed.fromAllAssets}</span>
                  </button>
                </div>
              )}

              {/* Content Slot Configuration (Panels & Windows only) */}
              {!isInterfaceTextMode && isPanelsMode && (
                <div className="p-3 rounded-xl bg-white border border-[#E2E8F0] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <svg
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-3.5 h-3.5 text-[#64748B] shrink-0"
                        aria-hidden="true"
                      >
                        <rect x="2" y="3" width="12" height="10" rx="2" />
                        <path d="M5 6.5h6M8 6.5v3.5" />
                      </svg>
                      <span className="text-xs font-semibold text-[#14244B] truncate">
                        {ed.contentSlotTitle}
                      </span>
                      <HoverInfoTooltip text={ed.contentSlotTooltip} />
                    </div>
                    <div
                      role="group"
                      aria-label={ed.contentSlotTitle}
                      className="grid grid-cols-2 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0] shrink-0 min-w-[96px]"
                    >
                      <button
                        type="button"
                        aria-pressed={contentSlot.enabled}
                        onClick={() => updateContentSlot({ enabled: true })}
                        className={`w-full px-2.5 py-0.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap text-center cursor-pointer ${
                          contentSlot.enabled
                            ? 'bg-white text-[#14244B] shadow-xs'
                            : 'text-[#64748B] hover:text-[#14244B]'
                        }`}
                      >
                        {ed.contentSlotEnabled}
                      </button>
                      <button
                        type="button"
                        aria-pressed={!contentSlot.enabled}
                        onClick={() => updateContentSlot({ enabled: false })}
                        className={`w-full px-2.5 py-0.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap text-center cursor-pointer ${
                          !contentSlot.enabled
                            ? 'bg-white text-[#14244B] shadow-xs'
                            : 'text-[#64748B] hover:text-[#14244B]'
                        }`}
                      >
                        {ed.contentSlotOff}
                      </button>
                    </div>
                  </div>

                  {!contentSlot.enabled ? (
                    <p className="text-[11px] text-[#64748B] leading-relaxed">
                      {ed.contentSlotDisabledHint}
                    </p>
                  ) : (
                    <div className="space-y-3 pt-1.5 border-t border-[#F1F5F9]">
                      {/* 1. Linked Text Style Dropdown (Default + defined Text Styles w/ Edit + "+ New Text Style") */}
                      <div ref={textStyleDropdownRef} className="relative space-y-1.5">
                        <span className="block text-[11px] font-semibold text-[#475569]">
                          {ed.contentSlotTextStyleLabel}
                        </span>

                        {(() => {
                          const selectedTypo = linkedTextAsset?.typography;
                          const selectedFontInfo = selectedTypo
                            ? INTERFACE_FONT_MAP[selectedTypo.fontId]
                            : null;
                          const selectedSwatchBg =
                            selectedTypo?.textColor?.toUpperCase() === '#FFFFFF'
                              ? '#14244B'
                              : '#F1F5F9';

                          return (
                            <button
                              type="button"
                              aria-haspopup="listbox"
                              aria-expanded={textStyleDropdownOpen}
                              onClick={() =>
                                setTextStyleDropdownOpen((prev) => !prev)
                              }
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] text-left transition-colors cursor-pointer"
                            >
                              <span className="flex items-center gap-2 min-w-0 flex-1">
                                {linkedTextAsset ? (
                                  <>
                                    <span
                                      style={{
                                        backgroundColor: selectedSwatchBg,
                                        color: selectedTypo?.textColor ?? '#14244B',
                                        fontFamily: selectedFontInfo?.cssFamily,
                                        fontWeight: selectedTypo?.fontWeight ?? 600,
                                        fontStyle: selectedTypo?.italic
                                          ? 'italic'
                                          : 'normal',
                                      }}
                                      className="w-5 h-5 rounded border border-[#CBD5E1] flex items-center justify-center text-[10px] shrink-0"
                                    >
                                      Aa
                                    </span>
                                    <span className="text-xs font-semibold text-[#14244B] truncate">
                                      {linkedTextAsset.name}
                                    </span>
                                    {selectedTypo && (
                                      <span className="text-[10px] text-[#64748B] truncate">
                                        {selectedTypo.fontSize}px
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-xs font-medium text-[#14244B] truncate">
                                    {ed.contentSlotNoTextStyle}
                                  </span>
                                )}
                              </span>
                              <ChevronDown
                                className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
                                  textStyleDropdownOpen ? 'rotate-180' : ''
                                }`}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })()}

                        {textStyleDropdownOpen && (
                          <div
                            role="listbox"
                            className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#CBD5E1] rounded-xl shadow-[0_12px_28px_rgba(15,23,42,0.14)] overflow-hidden"
                          >
                            <div className="max-h-48 overflow-y-auto p-1 space-y-0.5">
                              {/* Always show Default */}
                              <button
                                type="button"
                                role="option"
                                aria-selected={!contentSlot.textAssetId}
                                onClick={() => {
                                  updateContentSlot({ textAssetId: undefined });
                                  setTextStyleDropdownOpen(false);
                                }}
                                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                                  !contentSlot.textAssetId
                                    ? 'bg-[#F0F7FF] text-[#14244B]'
                                    : 'text-[#334155] hover:bg-[#F8FAFC]'
                                }`}
                              >
                                <span className="text-[11px] font-medium truncate">
                                  {ed.contentSlotNoTextStyle}
                                </span>
                                {!contentSlot.textAssetId && (
                                  <Check
                                    className="w-3.5 h-3.5 text-[#2563EB] shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>

                              {/* Defined Text Styles */}
                              {textUiAssets.map((tItem) => {
                                const isSelected = contentSlot.textAssetId === tItem.id;
                                const typo = tItem.typography;
                                const fontInfo = typo
                                  ? INTERFACE_FONT_MAP[typo.fontId]
                                  : null;
                                const swatchBg =
                                  typo?.textColor?.toUpperCase() === '#FFFFFF'
                                    ? '#14244B'
                                    : '#F1F5F9';
                                return (
                                  <div
                                    key={tItem.id}
                                    className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg transition-colors ${
                                      isSelected
                                        ? 'bg-[#F0F7FF]'
                                        : 'hover:bg-[#F8FAFC]'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      role="option"
                                      aria-selected={isSelected}
                                      onClick={() => {
                                        updateContentSlot({ textAssetId: tItem.id });
                                        setTextStyleDropdownOpen(false);
                                      }}
                                      className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer py-0.5 px-0.5"
                                    >
                                      <span
                                        style={{
                                          backgroundColor: swatchBg,
                                          color: typo?.textColor ?? '#14244B',
                                          fontFamily: fontInfo?.cssFamily,
                                          fontWeight: typo?.fontWeight ?? 600,
                                          fontStyle: typo?.italic ? 'italic' : 'normal',
                                        }}
                                        className="w-6 h-6 rounded-md border border-[#CBD5E1] flex items-center justify-center text-[11px] shrink-0"
                                      >
                                        Aa
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                                          {tItem.name}
                                        </span>
                                        {typo && (
                                          <span className="block text-[10px] text-[#64748B] truncate">
                                            {lang === 'zh'
                                              ? fontInfo?.labelZh
                                              : fontInfo?.labelEn}{' '}
                                            · {typo.fontSize}px
                                          </span>
                                        )}
                                      </span>
                                      {isSelected && (
                                        <Check
                                          className="w-3.5 h-3.5 text-[#2563EB] shrink-0"
                                          aria-hidden="true"
                                        />
                                      )}
                                    </button>
                                    {onSelectAsset && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setTextStyleDropdownOpen(false);
                                          onSelectAsset(tItem.id);
                                        }}
                                        title={ed.contentSlotEditTextBtn}
                                        aria-label={ed.contentSlotEditTextBtn}
                                        className="w-6 h-6 rounded-md text-[#64748B] hover:text-[#14244B] hover:bg-white flex items-center justify-center shrink-0 cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" aria-hidden="true" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <div className="border-t border-[#E2E8F0] p-1 bg-[#F8FAFC]">
                              <button
                                type="button"
                                onClick={() => {
                                  setTextStyleDropdownOpen(false);
                                  onQuickCreateTextAsset?.(asset.id);
                                }}
                                className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-white transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{ed.contentSlotCreateTextBtn}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* 2. Slot Area (5 Panel Alignments Dropdown w/ Icons) + Text Align */}
                      <div className="space-y-3 pt-2 border-t border-[#F1F5F9]">
                        <div ref={slotAreaDropdownRef} className="relative space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#475569]">
                              {ed.contentSlotRegionLabel}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateContentSlot({
                                  ...createDefaultPanelContentSlot(),
                                  textAssetId: contentSlot.textAssetId,
                                })
                              }
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-[#64748B] hover:text-[#14244B] cursor-pointer"
                            >
                              <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                              <span>{ed.contentSlotReset}</span>
                            </button>
                          </div>

                          {(() => {
                            const areaPresets = [
                              {
                                id: 'top' as const,
                                label: ed.contentSlotAreaTop,
                                x: 8,
                                y: 8,
                                width: 84,
                                height: 38,
                              },
                              {
                                id: 'bottom' as const,
                                label: ed.contentSlotAreaBottom,
                                x: 8,
                                y: 54,
                                width: 84,
                                height: 38,
                              },
                              {
                                id: 'center' as const,
                                label: ed.contentSlotAreaCenter,
                                x: 16,
                                y: 26,
                                width: 68,
                                height: 48,
                              },
                              {
                                id: 'left' as const,
                                label: ed.contentSlotAreaLeft,
                                x: 8,
                                y: 8,
                                width: 42,
                                height: 84,
                              },
                              {
                                id: 'right' as const,
                                label: ed.contentSlotAreaRight,
                                x: 50,
                                y: 8,
                                width: 42,
                                height: 84,
                              },
                            ];

                            const matchedPreset = areaPresets.find(
                              (p) =>
                                p.x === contentSlot.x &&
                                p.y === contentSlot.y &&
                                p.width === contentSlot.width &&
                                p.height === contentSlot.height,
                            );

                            const renderSlotAreaIcon = (
                              areaId:
                                | 'top'
                                | 'bottom'
                                | 'center'
                                | 'left'
                                | 'right'
                                | 'custom',
                            ) => (
                              <svg
                                viewBox="0 0 16 16"
                                fill="none"
                                className="w-3.5 h-3.5 text-[#64748B] shrink-0"
                                aria-hidden="true"
                              >
                                <rect
                                  x="1.5"
                                  y="2.5"
                                  width="13"
                                  height="11"
                                  rx="2"
                                  stroke="currentColor"
                                  strokeWidth="1.4"
                                />
                                {areaId === 'top' && (
                                  <rect
                                    x="3.5"
                                    y="4.5"
                                    width="9"
                                    height="3.5"
                                    rx="0.8"
                                    fill="currentColor"
                                  />
                                )}
                                {areaId === 'bottom' && (
                                  <rect
                                    x="3.5"
                                    y="8"
                                    width="9"
                                    height="3.5"
                                    rx="0.8"
                                    fill="currentColor"
                                  />
                                )}
                                {areaId === 'center' && (
                                  <rect
                                    x="4"
                                    y="5.5"
                                    width="8"
                                    height="5"
                                    rx="0.8"
                                    fill="currentColor"
                                  />
                                )}
                                {areaId === 'left' && (
                                  <rect
                                    x="3.5"
                                    y="4.5"
                                    width="4"
                                    height="7"
                                    rx="0.8"
                                    fill="currentColor"
                                  />
                                )}
                                {areaId === 'right' && (
                                  <rect
                                    x="8.5"
                                    y="4.5"
                                    width="4"
                                    height="7"
                                    rx="0.8"
                                    fill="currentColor"
                                  />
                                )}
                                {areaId === 'custom' && (
                                  <rect
                                    x="4"
                                    y="5"
                                    width="8"
                                    height="6"
                                    rx="0.8"
                                    stroke="currentColor"
                                    strokeWidth="1.2"
                                    strokeDasharray="1.8 1.4"
                                  />
                                )}
                              </svg>
                            );

                            return (
                              <>
                                <button
                                  type="button"
                                  aria-haspopup="listbox"
                                  aria-expanded={slotAreaDropdownOpen}
                                  onClick={() =>
                                    setSlotAreaDropdownOpen((prev) => !prev)
                                  }
                                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#94A3B8] text-left transition-colors cursor-pointer"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    {renderSlotAreaIcon(
                                      matchedPreset?.id ?? 'custom',
                                    )}
                                    <span className="text-xs font-medium text-[#14244B] truncate">
                                      {matchedPreset
                                        ? matchedPreset.label
                                        : ed.contentSlotAreaCustom}
                                    </span>
                                  </span>
                                  <ChevronDown
                                    className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
                                      slotAreaDropdownOpen ? 'rotate-180' : ''
                                    }`}
                                    aria-hidden="true"
                                  />
                                </button>

                                {slotAreaDropdownOpen && (
                                  <div
                                    role="listbox"
                                    className="absolute left-0 right-0 top-full mt-1 z-30 bg-white border border-[#CBD5E1] rounded-xl shadow-[0_12px_28px_rgba(15,23,42,0.14)] p-1 space-y-0.5"
                                  >
                                    {areaPresets.map((preset) => {
                                      const isSelected =
                                        matchedPreset?.id === preset.id;
                                      return (
                                        <button
                                          key={preset.id}
                                          type="button"
                                          role="option"
                                          aria-selected={isSelected}
                                          onClick={() => {
                                            updateContentSlot({
                                              x: preset.x,
                                              y: preset.y,
                                              width: preset.width,
                                              height: preset.height,
                                            });
                                            setSlotAreaDropdownOpen(false);
                                          }}
                                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                                            isSelected
                                              ? 'bg-[#F0F7FF] text-[#14244B]'
                                              : 'text-[#334155] hover:bg-[#F8FAFC]'
                                          }`}
                                        >
                                          <span className="flex items-center gap-2 min-w-0">
                                            {renderSlotAreaIcon(preset.id)}
                                            <span className="text-[11px] font-medium truncate">
                                              {preset.label}
                                            </span>
                                          </span>
                                          {isSelected && (
                                            <Check
                                              className="w-3.5 h-3.5 text-[#2563EB] shrink-0"
                                              aria-hidden="true"
                                            />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </>
                            );
                          })()}
                        </div>

                        {/* 3. Text Align (Bold Header + Horizontal Row + Vertical Row) */}
                        <div className="space-y-2 pt-2 border-t border-[#F1F5F9]">
                          <span className="block text-[11px] font-semibold text-[#475569]">
                            {ed.contentSlotTextAlignLabel}
                          </span>

                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#64748B] shrink-0">
                              {ed.contentSlotAlignH}
                            </span>
                            <div className="w-[152px] grid grid-cols-3 gap-0.5 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0] shrink-0">
                              {(
                                [
                                  { id: 'left' as SlotTextAlign, Icon: AlignLeft },
                                  { id: 'center' as SlotTextAlign, Icon: AlignCenter },
                                  { id: 'right' as SlotTextAlign, Icon: AlignRight },
                                ] as const
                              ).map(({ id, Icon }) => {
                                const active = (contentSlot.textAlign ?? 'left') === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => updateContentSlot({ textAlign: id })}
                                    className={`py-1 rounded-md flex items-center justify-center transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-white text-[#14244B] shadow-xs'
                                        : 'text-[#64748B] hover:text-[#14244B]'
                                    }`}
                                  >
                                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#64748B] shrink-0">
                              {ed.contentSlotAlignV}
                            </span>
                            <div className="w-[152px] grid grid-cols-3 gap-0.5 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0] shrink-0">
                              {(
                                [
                                  {
                                    id: 'top' as SlotVerticalAlign,
                                    label: ed.contentSlotAlignTop,
                                  },
                                  {
                                    id: 'middle' as SlotVerticalAlign,
                                    label: ed.contentSlotAlignMiddle,
                                  },
                                  {
                                    id: 'bottom' as SlotVerticalAlign,
                                    label: ed.contentSlotAlignBottom,
                                  },
                                ] as const
                              ).map(({ id, label }) => {
                                const active = (contentSlot.verticalAlign ?? 'top') === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => updateContentSlot({ verticalAlign: id })}
                                    className={`py-1 text-[10px] font-semibold rounded-md transition-colors cursor-pointer truncate ${
                                      active
                                        ? 'bg-white text-[#14244B] shadow-xs'
                                        : 'text-[#64748B] hover:text-[#14244B]'
                                    }`}
                                  >
                                    {label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Interface Text Mode: Typography Controls (Font + B / I / U + Size + Color) */}
          {isInterfaceTextMode && typography && (
            <div className="space-y-3 pt-1">
              <div className="space-y-1">
                <label className="block text-[11px] font-medium text-[#64748B]">
                  {ed.textContent}
                </label>
                <input
                  type="text"
                  value={typography.text}
                  onChange={(e) => updateTypography({ text: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs text-[#14244B] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#4E9AE3]"
                />
              </div>

              <div className="grid grid-cols-[1fr_auto] gap-2.5 items-end">
                <div className="space-y-1 min-w-0">
                  <label className="block text-[11px] font-medium text-[#64748B]">
                    {ed.fontFamily}
                  </label>
                  <select
                    value={typography.fontId}
                    onChange={(e) =>
                      updateTypography({ fontId: e.target.value as InterfaceFontId })
                    }
                    className="w-full px-2 py-1.5 text-xs text-[#14244B] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#4E9AE3]"
                  >
                    {(Object.keys(INTERFACE_FONT_MAP) as InterfaceFontId[]).map((fid) => (
                      <option key={fid} value={fid}>
                        {lang === 'zh'
                          ? INTERFACE_FONT_MAP[fid].labelZh
                          : INTERFACE_FONT_MAP[fid].labelEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 shrink-0">
                  <div className="text-[11px] font-medium text-[#64748B]">{ed.fontStyle}</div>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateTypography({
                          fontWeight: typography.fontWeight === 700 ? 500 : 700,
                        })
                      }
                      aria-pressed={typography.fontWeight === 700}
                      title={ed.weightBold}
                      aria-label={ed.weightBold}
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        typography.fontWeight === 700
                          ? 'bg-[#14244B] text-white border-[#14244B]'
                          : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:text-[#14244B]'
                      }`}
                    >
                      <Bold className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => updateTypography({ italic: !typography.italic })}
                      aria-pressed={typography.italic}
                      title={ed.italic}
                      aria-label={ed.italic}
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        typography.italic
                          ? 'bg-[#14244B] text-white border-[#14244B]'
                          : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:text-[#14244B]'
                      }`}
                    >
                      <Italic className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateTypography({ underline: !typography.underline })
                      }
                      aria-pressed={typography.underline}
                      title={ed.underline}
                      aria-label={ed.underline}
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                        typography.underline
                          ? 'bg-[#14244B] text-white border-[#14244B]'
                          : 'bg-[#F8FAFC] text-[#475569] border-[#CBD5E1] hover:text-[#14244B]'
                      }`}
                    >
                      <Underline className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#64748B]">{ed.fontSize}</span>
                  <span className="font-mono tabular-nums text-[#14244B] font-semibold">
                    {typography.fontSize}px
                  </span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={44}
                  value={typography.fontSize}
                  onChange={(e) => updateTypography({ fontSize: Number(e.target.value) })}
                  className="w-full accent-[#14244B] cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-[#64748B]">{ed.textColor}</div>
                <div className="flex items-center gap-1.5">
                  {TEXT_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateTypography({ textColor: hex })}
                      style={{ backgroundColor: hex }}
                      aria-label={hex}
                      className={`w-6 h-6 rounded-md border cursor-pointer transition-transform ${
                        typography.textColor.toLowerCase() === hex.toLowerCase()
                          ? 'ring-2 ring-[#4E9AE3] ring-offset-1 border-[#14244B]/30 scale-105'
                          : 'border-[#CBD5E1]'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    value={typography.textColor}
                    onChange={(e) => updateTypography({ textColor: e.target.value })}
                    aria-label={ed.textColor}
                    className="w-6 h-6 rounded border border-[#CBD5E1] cursor-pointer bg-transparent p-0"
                  />
                </div>
              </div>

              {/* Text Reveal: Instant | Typewriter (+ Speed slider when Typewriter) */}
              <div className="pt-2.5 border-t border-[#E2E8F0] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#64748B]">
                    {ed.textReveal}
                  </span>
                  <div className="inline-flex items-center p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0]">
                    <button
                      type="button"
                      onClick={() => updateTypography({ revealMode: 'instant' })}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        revealMode === 'instant'
                          ? 'bg-white text-[#14244B] shadow-xs'
                          : 'text-[#64748B] hover:text-[#14244B]'
                      }`}
                    >
                      {ed.revealInstant}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateTypography({
                          revealMode: 'typewriter',
                          typewriterSpeed: typography.typewriterSpeed ?? 20,
                        });
                        setDynamicReplayNonce((n) => n + 1);
                      }}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        revealMode === 'typewriter'
                          ? 'bg-white text-[#14244B] shadow-xs'
                          : 'text-[#64748B] hover:text-[#14244B]'
                      }`}
                    >
                      {ed.revealTypewriter}
                    </button>
                  </div>
                </div>

                {revealMode === 'typewriter' && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[#64748B]">
                        {ed.typewriterSpeed}
                      </span>
                      <span className="font-mono tabular-nums text-[#14244B] font-semibold">
                        {typewriterSpeed} {ed.charsPerSec}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={60}
                      step={1}
                      value={typewriterSpeed}
                      onChange={(e) =>
                        updateTypography({ typewriterSpeed: Number(e.target.value) })
                      }
                      className="w-full accent-[#14244B] cursor-pointer"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* On-Demand Visual AI Drawer (Clean: prompt + Generate -> 3 options, no 1/2/3 selector) */}
          {!isInterfaceTextMode && !isIndicatorMode && openAiChannel === 'visual' && (
            <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  autoFocus
                  value={activeState.prompt}
                  onChange={(e) =>
                    updateActiveState((slot) => ({ ...slot, prompt: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleGenerateVisual();
                  }}
                  placeholder={ed.promptPlaceholder}
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs text-[#14244B] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#4E9AE3]"
                />
                <button
                  type="button"
                  onClick={handleGenerateVisual}
                  disabled={isGeneratingVisual}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#14244B] hover:bg-[#1E3366] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isGeneratingVisual ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isGeneratingVisual ? ed.generatingBtn : ed.generateBtn}</span>
                </button>
              </div>

              {activeState.candidates.length > 0 && (
                <div className="space-y-1.5 pt-0.5">
                  <div className="text-[11px] text-[#64748B]">{ed.pickLook}</div>
                  <div className="grid grid-cols-3 gap-2">
                    {activeState.candidates.map((cand) => {
                      const isSelected =
                        activeState.mediaKind === 'generated' &&
                        activeState.selectedCandidateId === cand.id;
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() =>
                            handleSelectVisualCandidate(cand.id, cand.previewUrl)
                          }
                          className={`rounded-xl border p-1.5 bg-white transition-all cursor-pointer text-left ${
                            isSelected
                              ? 'border-[#14244B] ring-1 ring-[#14244B]'
                              : 'border-[#E2E8F0] hover:border-[#94A3B8]'
                          }`}
                        >
                          <div className="aspect-square rounded-lg overflow-hidden bg-[#F8FAFC] flex items-center justify-center">
                            <img
                              src={cand.previewUrl}
                              alt={lang === 'zh' ? cand.styleLabelZh : cand.styleLabelEn}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-1 px-0.5">
                            <span className="text-[10px] font-medium text-[#475569] truncate">
                              {lang === 'zh' ? cand.styleLabelZh : cand.styleLabelEn}
                            </span>
                            {isSelected && (
                              <Check
                                className="w-3 h-3 text-[#14244B] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

        </section>

        {/* ============================================================
            SECTION 2: AUDIO (Unlocked by default)
           ============================================================ */}
        <section className="space-y-3 pt-4 border-t border-[#E2E8F0]">
          {!audioUnlocked ? (
            <div
              aria-disabled="true"
              className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#F1F5F9] text-[#94A3B8] cursor-default"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Volume2 className="w-3.5 h-3.5 text-[#CBD5E1] shrink-0" aria-hidden="true" />
                <span className="text-xs font-medium text-[#94A3B8]">
                  {ed.audioSection}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0 text-[11px] text-[#94A3B8]">
                <Lock className="w-3 h-3" aria-hidden="true" />
                <span className="whitespace-nowrap">{t.lockedLabel}</span>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14244B]">
                  <Volume2
                    className="w-3.5 h-3.5 text-[#14244B] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{ed.audioSection}</span>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setOpenAiChannel((prev) => (prev === 'audio' ? null : 'audio'))
                  }
                  className={`inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    openAiChannel === 'audio'
                      ? 'bg-[#14244B] text-white border-[#14244B]'
                      : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#14244B] hover:text-[#14244B]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{ed.aiGenerate}</span>
                </button>
                <button
                  type="button"
                  onClick={() => audioInputRef.current?.click()}
                  title={ed.uploadAudioTitle}
                  className="inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#14244B] hover:text-[#14244B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{ed.upload}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenAiChannel(null);
                    onOpenLibraryForSlot?.('audio', t.allAssetsSlotAudio);
                  }}
                  className="inline-flex items-center justify-center gap-1 px-2 py-2 text-[11px] font-semibold rounded-lg border border-[#CBD5E1] bg-white text-[#334155] hover:border-[#14244B] hover:text-[#14244B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                  <span>{ed.fromAllAssets}</span>
                </button>
              </div>

              {activeState.audioUrl && (
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Volume2
                        className="w-3.5 h-3.5 text-[#4E9AE3] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-medium text-[#14244B] truncate">
                        {activeState.audioFileName || ed.audioAttached}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveState((slot) => ({
                          ...slot,
                          audioUrl: undefined,
                          audioFileName: undefined,
                          selectedAudioCandidateId: null,
                        }))
                      }
                      title={ed.removeAudio}
                      aria-label={ed.removeAudio}
                      className="w-6 h-6 rounded text-[#64748B] hover:text-[#E11D48] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <audio src={activeState.audioUrl} controls className="w-full h-8" />
                </div>
              )}

              {openAiChannel === 'audio' && (
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      autoFocus
                      value={activeState.audioPrompt}
                      onChange={(e) =>
                        updateActiveState((slot) => ({
                          ...slot,
                          audioPrompt: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleGenerateAudio();
                      }}
                      placeholder={ed.audioPromptPlaceholder}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs text-[#14244B] bg-white border border-[#CBD5E1] rounded-lg focus:outline-none focus:border-[#4E9AE3]"
                    />
                    <button
                      type="button"
                      onClick={handleGenerateAudio}
                      disabled={isGeneratingAudio}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#14244B] hover:bg-[#1E3366] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${isGeneratingAudio ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{isGeneratingAudio ? ed.generatingBtn : ed.generateBtn}</span>
                    </button>
                  </div>

                  {activeState.audioCandidates.length > 0 && (
                    <div className="space-y-1.5 pt-0.5">
                      <div className="text-[11px] text-[#64748B]">{ed.pickSound}</div>
                      <div className="space-y-1.5">
                        {activeState.audioCandidates.map((cand) => {
                          const isSelected =
                            activeState.selectedAudioCandidateId === cand.id;
                          const isPlaying = playingAudioId === cand.id;
                          return (
                            <div
                              key={cand.id}
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border bg-white ${
                                isSelected
                                  ? 'border-[#14244B] ring-1 ring-[#14244B]'
                                  : 'border-[#E2E8F0]'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => handlePreviewAudioCandidate(cand)}
                                  title={ed.playPreview}
                                  aria-label={ed.playPreview}
                                  className={`w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                                    isPlaying
                                      ? 'bg-[#4E9AE3] text-white'
                                      : 'bg-[#F1F5F9] text-[#14244B] hover:bg-[#E2E8F0]'
                                  }`}
                                >
                                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-[#14244B] truncate">
                                    {lang === 'zh' ? cand.labelZh : cand.labelEn}
                                  </div>
                                  <div className="text-[10px] font-mono tabular-nums text-[#94A3B8]">
                                    {cand.durationSec.toFixed(2)}s
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleSelectAudioCandidate(cand)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md bg-[#F1F5F9] hover:bg-[#14244B] text-[#14244B] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {isSelected && (
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                )}
                                <span>{ed.applyAudio}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        {onSaveDraft && <div className="shrink-0 border-t border-[#E2E8F0] px-4 py-3">
          {draftError && <p className="mb-2 text-xs text-red-700" role="alert">{draftError}</p>}
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700">
              {lang === 'zh' ? '取消' : 'Cancel'}
            </button>
            <button type="button" onClick={onSaveDraft} disabled={!asset.name.trim()}
              className="rounded-lg bg-[#14244B] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
              {lang === 'zh' ? '保存并应用' : 'Save and apply'}
            </button>
          </div>
        </div>}
      </div>

      {propertyModal && (
        <PropertyEditorModal
          lang={lang}
          scopeLabel={asset.name}
          initialVariable={propertyModal.variable ?? null}
          existingNames={properties.map((p) => p.name)}
          onClose={() => setPropertyModal(null)}
          onSave={(variable) => {
            if (propertyModal.mode === 'add') {
              onAddProperty(asset.id, variable);
            } else {
              onUpdateProperty(asset.id, variable);
            }
            setPropertyModal(null);
          }}
        />
      )}
    </>
  );
}
