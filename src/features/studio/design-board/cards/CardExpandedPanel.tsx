import { VisualOutcomeEditor } from './VisualOutcomeEditor';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  CircleDot,
  Crosshair,
  Eye,
  Hand,
  Layers,
  MessageSquare,
  MessageSquareQuote,
  MousePointerClick,
  Move,
  Pencil,
  Plus,
  Pointer,
  RotateCcw,
  Search,
  Trash2,
  User,
} from 'lucide-react';
import {
  GAME_UI_FOLDER_IDS,
  getGameUiFolderRole,
  type AssetCategoryId,
  type AssetItem,
} from '../../asset-library/assetLibraryModel';
import { COPY, type Language } from '../../../../shared/i18n';
import type { NumericFormulaSymbol, ScopedStateVariable } from '../../properties/stateModel';
import {
  actionKindToMechanic,
  buildActionBehaviorDefaults,
  formatActionControlKey,
  getNodeAssetIds,
  parseActionExecutionKind,
  parseChallengeExecutionKind,
  resolveActionBehavior,
  resolveActionShowCharacterAsset,
  resolveChallengeBehaviors,
  resolveOutcomeAddingKind,
  resolveOutcomeCategory,
  buildChallengeBehaviorDefaults,
  createChallengeBehaviorId,
  createDefaultChallengeSpawning,
  type ActionBehaviorConfig,
  type ActionCategoryMode,
  type ActionControlConfig,
  type ActionDialogueChoiceConfig,
  type ActionObjectInteractionConfig,
  type BoardNode,
  type CardFieldConfig,
  type ChallengeBehaviorConfig,
  type ChallengeSpawnFrequency,
  type ChallengeSpawningConfig,
  type ControlDevice,
  type ControlInteractionType,
  type OutcomeAppearanceMode,
  type PlaybackMode,
  type PlaybackSettings,
} from '../studioModel';
import {
  resolveActionControl,
  resolvePlaybackSettings,
} from '../../playtest/boardPlayEngine';
import {
  VISUAL_EFFECT_GROUPS,
  buildCssFilterString,
  getStaticOpacity,
  type VisualEffectType,
} from '../../asset-library/effects/visualEffectsModel';
import { AssetThumbnail } from '../../asset-library/AssetThumbnail';
import { VisualEffectsEditor } from '../../asset-library/effects/VisualEffectsEditor';
import { filterAssetsForOutcomeScope } from '../outcomeBehaviorHelpers';
import {
  ActionDirectionSelect,
  ActionTypeSelect,
  ChallengeActionSelect,
} from './ActionBehaviorSelectors';
import {
  ActionDialogueChoicePanel,
  ActionObjectInteractionPanel,
} from './ActionInteractionPanel';
import { AssetMultiSelect } from './AssetMultiSelect';
import { CardDropdownPortal } from './CardDropdownPortal';
import { OutcomeBehaviorPanel } from './OutcomeBehaviorPanel';
import { OutcomeSpawningPanel } from './OutcomeSpawningPanel';
import { RelatedParametersEditor } from './RelatedParametersEditor';
import { RelatedPropertiesEditor } from './RelatedPropertiesEditor';
import { SectionTitleWithTip } from './SectionTitleWithTip';

const ALL_VISUAL_EFFECT_TYPES: VisualEffectType[] = VISUAL_EFFECT_GROUPS.flatMap(
  (g) => [...g.types],
);

interface CardExpandedPanelProps {
  lang: Language;
  node: BoardNode;
  nodes?: BoardNode[];
  assetItems: AssetItem[];
  scopedVariables: ScopedStateVariable[];
  numericParameters: NumericFormulaSymbol[];
  onUpdateNode: (
    id: string,
    patch: Partial<Pick<BoardNode, 'title' | 'note' | 'assetId' | 'assetIds' | 'promptInput'>>,
  ) => void;
  onUpdateNodeField: <K extends keyof CardFieldConfig>(
    id: string,
    key: K,
    value: CardFieldConfig[K],
  ) => void;
  onResetAutoFields: (id: string) => void;
  onEnableChoiceOrdering?: (entry: ScopedStateVariable) => void;
  onAddAssetState?: (assetId: string, stateName: string) => string | undefined;
  onCreateAsset?: (categoryId: AssetCategoryId, folderId?: string | null) => AssetItem | void;
  onOpenAssetEditor?: (
    assetId: string,
    options?: { stateId?: string; createNewState?: boolean },
  ) => string | void;
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
  maxBodyHeight?: number;
  frontSlot?: ReactNode;
  onCollapse: () => void;
}

const KEYBOARD_PRESET_INPUTS: { value: string; labelEn: string; labelZh: string }[] = [
  { value: 'Space', labelEn: 'Space', labelZh: '空格键 (Space)' },
  { value: 'ArrowLeft/ArrowRight', labelEn: 'Left / Right (← / →)', labelZh: '左右方向键 (← / →)' },
  { value: 'ArrowUp', labelEn: 'Arrow Up (↑)', labelZh: '方向上键 (↑)' },
  { value: 'ArrowDown', labelEn: 'Arrow Down (↓)', labelZh: '方向下键 (↓)' },
  { value: 'ArrowLeft', labelEn: 'Arrow Left (←)', labelZh: '方向左键 (←)' },
  { value: 'ArrowRight', labelEn: 'Arrow Right (→)', labelZh: '方向右键 (→)' },
  { value: 'W', labelEn: 'W', labelZh: 'W 键' },
  { value: 'A', labelEn: 'A', labelZh: 'A 键' },
  { value: 'S', labelEn: 'S', labelZh: 'S 键' },
  { value: 'D', labelEn: 'D', labelZh: 'D 键' },
  { value: 'custom', labelEn: 'Custom key...', labelZh: '自定义按键...' },
];

const MOUSE_INPUTS: { value: string; labelKey: 'ctrlMouseLeft' | 'ctrlMouseRight' | 'ctrlMousePos' }[] = [
  { value: 'Left Button', labelKey: 'ctrlMouseLeft' },
  { value: 'Right Button', labelKey: 'ctrlMouseRight' },
  { value: 'Mouse Position', labelKey: 'ctrlMousePos' },
];

const KEYBOARD_INTERACTIONS: ControlInteractionType[] = ['press', 'hold', 'release'];
const MOUSE_INTERACTIONS: ControlInteractionType[] = [
  'press',
  'hover',
  'double-click',
  'hold',
  'release',
  'drag',
];

const PREFERRED_ASSETS_BY_KIND: Record<string, AssetCategoryId[]> = {
  narration: ['backgrounds', 'interface', 'effects'],
  dialogue: ['characters', 'interface', 'objects', 'backgrounds'],
  challenge: ['objects', 'effects', 'backgrounds'],
  action: ['characters', 'effects', 'objects'],
  outcome: ['characters', 'objects', 'effects', 'backgrounds', 'interface'],
};

type ChallengeDirectionPresetKey =
  | 'left'
  | 'right'
  | 'downward'
  | 'upward'
  | 'back-and-forth'
  | 'toward-player'
  | 'in-place';

const CHALLENGE_DIRECTION_PRESETS: {
  key: ChallengeDirectionPresetKey;
  zh: string;
  en: string;
}[] = [
  { key: 'left', zh: '向左', en: 'left' },
  { key: 'right', zh: '向右', en: 'right' },
  { key: 'downward', zh: '向下', en: 'downward' },
  { key: 'upward', zh: '向上', en: 'upward' },
  { key: 'back-and-forth', zh: '来回', en: 'back and forth' },
  { key: 'toward-player', zh: '朝向玩家', en: 'toward player' },
  { key: 'in-place', zh: '原地', en: 'in place' },
];

function renderDirectionIcon(key: ChallengeDirectionPresetKey | 'custom', className = 'w-3.5 h-3.5 shrink-0') {
  switch (key) {
    case 'left':
      return <ArrowLeft className={className} aria-hidden="true" />;
    case 'right':
      return <ArrowRight className={className} aria-hidden="true" />;
    case 'downward':
      return <ArrowDown className={className} aria-hidden="true" />;
    case 'upward':
      return <ArrowUp className={className} aria-hidden="true" />;
    case 'back-and-forth':
      return <ArrowLeftRight className={className} aria-hidden="true" />;
    case 'toward-player':
      return <Crosshair className={className} aria-hidden="true" />;
    case 'in-place':
      return <CircleDot className={className} aria-hidden="true" />;
    case 'custom':
      return <Pencil className={className} aria-hidden="true" />;
  }
}

function ChallengeDirectionSelect({
  lang,
  value,
  onChange,
}: {
  lang: Language;
  value: string;
  onChange: (nextDirection: string) => void;
}) {
  const b = COPY[lang].studio.board;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const matchedPreset = CHALLENGE_DIRECTION_PRESETS.find(
    (p) =>
      value.trim().toLowerCase() === p.zh.toLowerCase() ||
      value.trim().toLowerCase() === p.en.toLowerCase(),
  );
  const isCustomActive = customMode || (!matchedPreset && value.trim().length > 0);
  const triggerIconKey: ChallengeDirectionPresetKey | 'custom' = isCustomActive
    ? 'custom'
    : (matchedPreset?.key ?? 'left');
  const triggerLabel = isCustomActive
    ? value.trim() || b.directionCustom
    : matchedPreset
      ? lang === 'zh'
        ? matchedPreset.zh
        : matchedPreset.en
      : value.trim() || (lang === 'zh' ? '向左' : 'left');

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: {
      key: ChallengeDirectionPresetKey | 'custom';
      label: string;
      val: string;
      isCustom?: boolean;
    }[] = [
      ...CHALLENGE_DIRECTION_PRESETS.map((p) => ({
        key: p.key,
        label: lang === 'zh' ? p.zh : p.en,
        val: lang === 'zh' ? p.zh : p.en,
      })),
      {
        key: 'custom',
        label: b.directionCustom,
        val: 'custom',
        isCustom: true,
      },
    ];
    if (!q) return list;
    return list.filter((opt) => {
      const preset = CHALLENGE_DIRECTION_PRESETS.find((p) => p.key === opt.key);
      if (preset) {
        return (
          preset.zh.toLowerCase().includes(q) ||
          preset.en.toLowerCase().includes(q)
        );
      }
      return opt.label.toLowerCase().includes(q) || 'custom'.includes(q);
    });
  }, [b.directionCustom, lang, query]);

  return (
    <div className="space-y-1.5">
      <div ref={rootRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#6366F1] text-[11px] font-semibold text-[#14244B] flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <span className="text-[#4338CA] flex items-center justify-center shrink-0">
              {renderDirectionIcon(triggerIconKey)}
            </span>
            <span className="truncate">{triggerLabel}</span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        <CardDropdownPortal
          open={open}
          anchorRef={rootRef}
          minWidth={200}
          estimatedHeight={250}
          onClose={() => setOpen(false)}
        >
          <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
            <div className="relative">
              <Search
                className="w-3 h-3 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={b.behaviorDirSearchPh}
                className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#6366F1]"
              />
            </div>
          </div>
          <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
            {options.length === 0 ? (
              <div className="px-2.5 py-2 text-[11px] text-[#94A3B8] text-center">
                {b.assetNoMatch}
              </div>
            ) : (
              options.map((opt) => {
                const selected = opt.isCustom
                  ? isCustomActive
                  : !isCustomActive && matchedPreset?.key === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      if (opt.isCustom) {
                        setCustomMode(true);
                      } else {
                        setCustomMode(false);
                        onChange(opt.val);
                      }
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#EEF2FF] text-[#312E81] font-semibold'
                        : 'text-[#334155] hover:bg-[#F8FAFC] font-medium'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className={`flex items-center justify-center shrink-0 ${
                          selected ? 'text-[#4338CA]' : 'text-[#64748B]'
                        }`}
                      >
                        {renderDirectionIcon(opt.key)}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {selected && (
                      <Check className="w-3.5 h-3.5 text-[#4338CA] shrink-0" aria-hidden="true" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </CardDropdownPortal>
      </div>

      {isCustomActive && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={b.behaviorDirPh}
          className="w-full px-2.5 py-1 text-[11px] font-medium text-[#14244B] placeholder:text-[#94A3B8] bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#6366F1]"
        />
      )}
    </div>
  );
}

export function CardExpandedPanel({
  lang,
  node,
  nodes = [],
  assetItems,
  scopedVariables,
  numericParameters,
  onUpdateNode,
  onUpdateNodeField,
  onResetAutoFields,
  onEnableChoiceOrdering,
  onAddAssetState,
  onCreateAsset,
  onOpenAssetEditor,
  onOpenNewPropertyModal,
  maxBodyHeight,
  frontSlot,
  onCollapse,
}: CardExpandedPanelProps) {
  const b = COPY[lang].studio.board;
  const boundAssetIds = getNodeAssetIds(node);

  // Action category & Control dropdowns
  const [actionCatOpen, setActionCatOpen] = useState(false);
  const actionCatRef = useRef<HTMLDivElement | null>(null);
  const [ctrlInputOpen, setCtrlInputOpen] = useState(false);
  const [ctrlInputQuery, setCtrlInputQuery] = useState('');
  const ctrlInputRef = useRef<HTMLDivElement | null>(null);
  const [ctrlInteractOpen, setCtrlInteractOpen] = useState(false);
  const ctrlInteractRef = useRef<HTMLDivElement | null>(null);

  // Outcome Changing Assets searchable picker + inline state creator
  const [changingAssetOpen, setChangingAssetOpen] = useState(false);
  const [changingAssetQuery, setChangingAssetQuery] = useState('');
  const changingAssetRef = useRef<HTMLDivElement | null>(null);
  const [stateDropdownOpen, setStateDropdownOpen] = useState(false);
  const stateDropdownRef = useRef<HTMLDivElement | null>(null);

  const playback: PlaybackSettings = resolvePlaybackSettings(node);
  const actionCtrl: ActionControlConfig = resolveActionControl(node);

  const updatePlayback = (patch: Partial<PlaybackSettings>) => {
    onUpdateNodeField(node.id, 'playbackSettings', {
      ...playback,
      ...patch,
    });
  };

  const updateActionControl = (patch: Partial<ActionControlConfig>) => {
    const next: ActionControlConfig = { ...actionCtrl, ...patch };
    // Ensure valid input & interactionType when switching device
    if (patch.device && patch.device !== actionCtrl.device) {
      if (patch.device === 'mouse') {
        next.input = 'Left Button';
        next.customKey = undefined;
      } else {
        next.input = 'Space';
        if (
          next.interactionType === 'hover' ||
          next.interactionType === 'double-click' ||
          next.interactionType === 'drag'
        ) {
          next.interactionType = 'press';
        }
      }
    }
    onUpdateNodeField(node.id, 'actionControl', next);
    onUpdateNodeField(node.id, 'keyBinding', formatActionControlKey(next));
  };

  const filteredControlInputs = useMemo(() => {
    const q = ctrlInputQuery.trim().toLowerCase();
    if (actionCtrl.device === 'mouse') {
      return MOUSE_INPUTS.map((m) => ({
        value: m.value,
        label: b[m.labelKey],
      })).filter((opt) => !q || opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q));
    }
    return KEYBOARD_PRESET_INPUTS.map((k) => ({
      value: k.value,
      label: lang === 'zh' ? k.labelZh : k.labelEn,
    })).filter((opt) => !q || opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q));
  }, [actionCtrl.device, b, ctrlInputQuery, lang]);

  const currentControlInputLabel = useMemo(() => {
    if (actionCtrl.device === 'mouse') {
      const m = MOUSE_INPUTS.find((item) => item.value === actionCtrl.input);
      return m ? b[m.labelKey] : actionCtrl.input;
    }
    const k = KEYBOARD_PRESET_INPUTS.find((item) => item.value === actionCtrl.input);
    if (k) return lang === 'zh' ? k.labelZh : k.labelEn;
    return actionCtrl.input || 'Space';
  }, [actionCtrl.device, actionCtrl.input, b, lang]);

  const interactionLabel = (t: ControlInteractionType, device: ControlDevice = actionCtrl.device) => {
    switch (t) {
      case 'press':
        return device === 'mouse' ? b.ctrlClick : b.ctrlPressOnce;
      case 'hover':
        return b.ctrlHover;
      case 'hold':
        return b.ctrlHold;
      case 'release':
        return b.ctrlRelease;
      case 'double-click':
        return b.ctrlDoubleClick;
      case 'drag':
        return b.ctrlDrag;
    }
  };

  const renderControlInteractionIcon = (
    t: ControlInteractionType,
    device: ControlDevice = actionCtrl.device,
  ) => {
    const cls = 'w-3.5 h-3.5 shrink-0';
    switch (t) {
      case 'press':
        return device === 'mouse' ? (
          <MousePointerClick className={cls} aria-hidden="true" />
        ) : (
          <Pointer className={cls} aria-hidden="true" />
        );
      case 'hover':
        return <Eye className={cls} aria-hidden="true" />;
      case 'hold':
        return <Hand className={cls} aria-hidden="true" />;
      case 'release':
        return <ArrowUp className={cls} aria-hidden="true" />;
      case 'double-click':
        return <MousePointerClick className={cls} aria-hidden="true" />;
      case 'drag':
        return <Move className={cls} aria-hidden="true" />;
    }
  };

  const renderActionCategoryIcon = (cat: ActionCategoryMode) => {
    const cls = 'w-3.5 h-3.5 shrink-0';
    switch (cat) {
      case 'character-behavior':
        return <User className={cls} aria-hidden="true" />;
      case 'object-interaction':
        return <MousePointerClick className={cls} aria-hidden="true" />;
      case 'dialogue-choice':
        return <MessageSquareQuote className={cls} aria-hidden="true" />;
    }
  };

  const parameters = node.fields.relatedParameters ?? [];
  const propertyRules = node.fields.relatedProperties ?? [];

  return (
    <div className="flex flex-col rounded-b-[inherit]">
      <div
        data-card-scroll="true"
        style={maxBodyHeight ? { maxHeight: `${maxBodyHeight}px` } : undefined}
        className="overflow-y-auto overscroll-contain [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#CBD5E1] hover:[&::-webkit-scrollbar-thumb]:bg-[#94A3B8]"
      >
        {frontSlot}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="border-t border-black/10 bg-white/85 text-[#14244B] px-3.5 py-3 space-y-3.5"
        >
      {/* 1. Asset Binding (Narration, Dialogue, Challenge, Action — Outcome has category-specific layouts below) */}
      {node.kind !== 'outcome' && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <SectionTitleWithTip tip={b.secAssetBindingTip}>
              1. {b.secAssetBinding}
            </SectionTitleWithTip>
            {boundAssetIds.length > 0 && (
              <span className="font-mono tabular-nums text-[10px] text-[#64748B]">
                {boundAssetIds.length}
              </span>
            )}
          </div>
          <AssetMultiSelect
            lang={lang}
            assetItems={assetItems}
            selectedIds={boundAssetIds}
            preferredCategories={PREFERRED_ASSETS_BY_KIND[node.kind]}
            onCreateAsset={onCreateAsset}
            onOpenAssetEditor={onOpenAssetEditor}
            onChange={(nextIds) => {
              const nextSet = new Set(nextIds);
              const p = node.promptInput;
              if (p) {
                const patch: Partial<NonNullable<BoardNode['promptInput']>> = {};
                let touched = false;
                if (p.actorAssetId && !nextSet.has(p.actorAssetId)) {
                  patch.actorAssetId = undefined;
                  patch.actorName = '';
                  touched = true;
                }
                if (p.obstacleAssetId && !nextSet.has(p.obstacleAssetId)) {
                  patch.obstacleAssetId = undefined;
                  patch.obstacle = '';
                  touched = true;
                }
                if (touched) {
                  onUpdateNode(node.id, {
                    assetIds: nextIds,
                    promptInput: { ...p, ...patch },
                  });
                  return;
                }
              }
              onUpdateNode(node.id, { assetIds: nextIds });
            }}
          />

          {/* Action-only toggle: whether to show the Character asset on stage */}
          {node.kind === 'action' && (() => {
            const showChar = resolveActionShowCharacterAsset(node);
            return (
              <div className="pt-1.5 flex items-center justify-between gap-2">
                <SectionTitleWithTip
                  as="span"
                  iconSize="xs"
                  tip={b.subActionShowCharTip}
                  className="text-[10.5px] font-medium text-[#475569]"
                >
                  {b.actionShowCharAssetLabel}
                </SectionTitleWithTip>
                <div className="grid grid-cols-2 gap-0.5 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0] min-w-[112px]">
                  <button
                    type="button"
                    onClick={() => onUpdateNodeField(node.id, 'showCharacterAsset', true)}
                    className={`py-0.5 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      showChar
                        ? 'bg-white text-[#0369A1] shadow-xs'
                        : 'text-[#64748B] hover:text-[#14244B]'
                    }`}
                  >
                    {b.actionShowCharYes}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateNodeField(node.id, 'showCharacterAsset', false)}
                    className={`py-0.5 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      !showChar
                        ? 'bg-white text-[#14244B] shadow-xs'
                        : 'text-[#64748B] hover:text-[#14244B]'
                    }`}
                  >
                    {b.actionShowCharNo}
                  </button>
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* 2. Narration & Dialogue: Playback Settings (only applies when Show Choices is Off) */}
      {(node.kind === 'narration' || node.kind === 'dialogue') &&
        !node.fields.narrativeChoices?.enabled && (
        <section className="pt-3 border-t border-black/8 space-y-2">
          <SectionTitleWithTip tip={b.secPlaybackTip}>
            2. {b.secPlayback}
          </SectionTitleWithTip>

          <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0]">
            {(
              [
                { id: 'click' as PlaybackMode, label: b.playClick },
                { id: 'key' as PlaybackMode, label: b.playKey },
                { id: 'auto' as PlaybackMode, label: b.playAuto },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => updatePlayback({ mode: opt.id })}
                className={`py-1.5 px-1 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                  playback.mode === opt.id
                    ? 'bg-white text-[#14244B] shadow-xs'
                    : 'text-[#64748B] hover:text-[#14244B]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {playback.mode === 'key' && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#64748B] shrink-0">{b.playKeyLabel}</span>
              <input
                type="text"
                value={playback.key ?? 'Space'}
                onChange={(e) => updatePlayback({ key: e.target.value })}
                placeholder="Space / Enter / E"
                className="flex-1 min-w-0 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#14244B] bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#4E9AE3]"
              />
            </div>
          )}

          {playback.mode === 'auto' && (
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0.5}
                max={60}
                step={0.5}
                value={playback.durationSec ?? 3}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updatePlayback({
                    durationSec: Number.isFinite(val) && val > 0 ? val : 3,
                  });
                }}
                className="w-20 px-2.5 py-1 font-mono tabular-nums text-[11px] font-semibold text-[#14244B] bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#4E9AE3]"
              />
              <span className="text-[11px] text-[#64748B]">{b.playSecUnit}</span>
            </div>
          )}
        </section>
      )}

      {/* 2 & 3. Challenge: 2. Behavior (Multi-Behavior: a. Action, b. Direction dropdown, c. Parameters, d. Enabled On/Off) + 3. Spawning */}
      {node.kind === 'challenge' && (() => {
        const behaviors = resolveChallengeBehaviors(node, lang);
        const activeBehaviorCount = behaviors.filter((item) => item.enabled !== false).length;

        const commitBehaviors = (nextList: ChallengeBehaviorConfig[]) => {
          onUpdateNodeField(node.id, 'relatedBehaviors', nextList);
        };

        const updateBehaviorAt = (
          index: number,
          updater: (prev: ChallengeBehaviorConfig) => ChallengeBehaviorConfig,
        ) => {
          const nextList = behaviors.map((item, idx) =>
            idx === index ? updater(item) : item,
          );
          commitBehaviors(nextList);
        };

        const removeBehaviorAt = (index: number) => {
          commitBehaviors(behaviors.filter((_, idx) => idx !== index));
        };

        const handleAddBehavior = () => {
          const defaultAct = lang === 'zh' ? '移动' : 'moves';
          const defaultDir = lang === 'zh' ? '向左' : 'left';
          const { params } = buildChallengeBehaviorDefaults(
            defaultAct,
            '',
            lang,
            defaultDir,
          );
          commitBehaviors([
            ...behaviors,
            {
              id: createChallengeBehaviorId(),
              mode: 'template',
              action: defaultAct,
              direction: defaultDir,
              parameters: params,
              enabled: true,
            },
          ]);
        };

        const spawning: ChallengeSpawningConfig =
          node.fields.challengeSpawning ?? createDefaultChallengeSpawning();

        const updateSpawning = (patch: Partial<ChallengeSpawningConfig>) => {
          onUpdateNodeField(node.id, 'challengeSpawning', {
            ...spawning,
            ...patch,
          });
        };

        return (
          <>
            <section className="pt-3 border-t border-black/8 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <SectionTitleWithTip tip={b.secBehaviorTip}>
                  2. {b.secBehavior}
                </SectionTitleWithTip>
                {behaviors.length > 0 && (
                  <span className="font-mono tabular-nums text-[10px] text-[#64748B]">
                    {activeBehaviorCount}/{behaviors.length}
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                {behaviors.map((beh, idx) => {
                  const isEnabled = beh.enabled !== false;
                  const resolvedActionValue =
                    beh.mode === 'custom'
                      ? (beh.customText ?? '')
                      : (beh.action ?? '');
                  const behaviorDefaults = buildChallengeBehaviorDefaults(
                    resolvedActionValue,
                    node.note,
                    lang,
                    beh.direction,
                  );
                  const currentDirection =
                    beh.direction?.trim() || behaviorDefaults.defaultDirection;
                  const itemParams =
                    beh.parameters !== undefined
                      ? beh.parameters
                      : behaviorDefaults.params;

                  return (
                    <div
                      key={beh.id || `beh-${idx}`}
                      className={`rounded-xl border p-2.5 space-y-2.5 transition-colors ${
                        isEnabled
                          ? 'bg-white/85 border-[#E2E8F0]'
                          : 'bg-[#F8FAFC]/90 border-dashed border-[#CBD5E1]'
                      }`}
                    >
                      {/* Behavior item header */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              isEnabled ? 'bg-[#6366F1]' : 'bg-[#94A3B8]'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-[11px] font-semibold text-[#14244B] truncate">
                            {b.behaviorItemTitle} {idx + 1}
                          </span>
                          {!isEnabled && (
                            <span className="text-[10px] font-medium text-[#64748B] shrink-0">
                              · {b.behaviorOff}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => removeBehaviorAt(idx)}
                          title={b.behaviorRemove}
                          aria-label={`${b.behaviorRemove} ${b.behaviorItemTitle} ${idx + 1}`}
                          className="w-6 h-6 rounded-md text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>

                      <div className={`space-y-2.5 ${isEnabled ? '' : 'opacity-70'}`}>
                        {/* a. Action (engine-backed presets with icons) */}
                        <div className="space-y-1">
                          <SectionTitleWithTip
                            as="span"
                            iconSize="xs"
                            tip={b.subBehaviorActionTip}
                            className="text-[10px] text-[#64748B]"
                          >
                            a. {b.behaviorActionLabel}
                          </SectionTitleWithTip>
                          <ChallengeActionSelect
                            lang={lang}
                            value={resolvedActionValue}
                            onChange={(nextAction, nextKind) => {
                              const prevKind = parseChallengeExecutionKind(resolvedActionValue);
                              const auto = buildChallengeBehaviorDefaults(
                                nextAction,
                                nextAction,
                                lang,
                              );
                              const kindChanged = nextKind !== prevKind;
                              updateBehaviorAt(idx, (prev) => ({
                                ...prev,
                                mode: 'template',
                                action: nextAction,
                                direction: kindChanged
                                  ? auto.defaultDirection
                                  : currentDirection,
                                parameters: kindChanged ? auto.params : itemParams,
                              }));
                            }}
                          />
                        </div>

                        {/* b. Direction (Action-style searchable dropdown with leading icons) */}
                        <div className="space-y-1">
                          <SectionTitleWithTip
                            as="span"
                            iconSize="xs"
                            tip={b.subBehaviorDirectionTip}
                            className="text-[10px] text-[#64748B]"
                          >
                            b. {b.behaviorDirectionLabel}
                          </SectionTitleWithTip>
                          <ChallengeDirectionSelect
                            lang={lang}
                            value={currentDirection}
                            onChange={(nextDir) =>
                              updateBehaviorAt(idx, (prev) => ({
                                ...prev,
                                mode: 'template',
                                action: resolvedActionValue,
                                direction: nextDir,
                              }))
                            }
                          />
                        </div>

                        {/* c. Behavior Parameters */}
                        <div className="space-y-1">
                          <SectionTitleWithTip
                            as="span"
                            iconSize="xs"
                            tip={b.subBehaviorParamsTip}
                            className="text-[10px] text-[#64748B]"
                          >
                            c. {b.behaviorParamsLabel}
                          </SectionTitleWithTip>
                          <RelatedParametersEditor
                            lang={lang}
                            parameters={itemParams}
                            isOptional
                            scopedVariables={scopedVariables}
                            numericParameters={numericParameters}
                            onOpenNewPropertyModal={onOpenNewPropertyModal}
                            onChange={(nextParams) =>
                              updateBehaviorAt(idx, (prev) => ({
                                ...prev,
                                parameters: nextParams,
                              }))
                            }
                          />
                        </div>
                      </div>

                      {/* d. Enabled Status (On / Off) */}
                      <div className="pt-2 border-t border-[#F1F5F9] space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <SectionTitleWithTip
                            as="span"
                            iconSize="xs"
                            tip={b.subBehaviorStatusTip}
                            className="text-[10px] text-[#64748B]"
                          >
                            d. {b.behaviorStatusLabel}
                          </SectionTitleWithTip>
                          <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0] min-w-[126px]">
                            <button
                              type="button"
                              onClick={() =>
                                updateBehaviorAt(idx, (prev) => ({
                                  ...prev,
                                  enabled: true,
                                }))
                              }
                              className={`py-0.5 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                isEnabled
                                  ? 'bg-[#6366F1] text-white shadow-xs'
                                  : 'text-[#64748B] hover:text-[#14244B]'
                              }`}
                            >
                              {b.behaviorOn}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateBehaviorAt(idx, (prev) => ({
                                  ...prev,
                                  enabled: false,
                                }))
                              }
                              className={`py-0.5 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                !isEnabled
                                  ? 'bg-[#64748B] text-white shadow-xs'
                                  : 'text-[#64748B] hover:text-[#14244B]'
                              }`}
                            >
                              {b.behaviorOff}
                            </button>
                          </div>
                        </div>
                        {!isEnabled && (
                          <p className="text-[10px] text-[#64748B] leading-snug">
                            {b.behaviorOffHint}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={handleAddBehavior}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] hover:border-[#6366F1] text-[11px] font-semibold text-[#4338CA] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{b.behaviorAdd}</span>
                </button>
              </div>
            </section>

            {/* 3. Spawning Mechanism */}
            <section className="pt-3 border-t border-black/8 space-y-2.5">
              <SectionTitleWithTip tip={b.secSpawningTip}>
                3. {b.secSpawning}
              </SectionTitleWithTip>

              {/* a. Spawn Frequency */}
              <div className="space-y-1.5">
                <SectionTitleWithTip
                  as="span"
                  iconSize="xs"
                  tip={b.subSpawnFreqTip}
                  className="text-[10px] text-[#64748B]"
                >
                  a. {b.spawnFreqLabel}
                </SectionTitleWithTip>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0]">
                  {(
                    [
                      { id: 'once' as ChallengeSpawnFrequency, label: b.spawnOnce },
                      { id: 'interval' as ChallengeSpawnFrequency, label: b.spawnInterval },
                    ] as const
                  ).map((opt) => {
                    const selected = spawning.frequency === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          updateSpawning({
                            frequency: opt.id,
                            maxAlive:
                              opt.id === 'once'
                                ? 1
                                : Math.max(spawning.maxAlive, spawning.spawnCount, 3),
                          })
                        }
                        className={`py-1 px-2 rounded-md text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                          selected
                            ? 'bg-white text-[#4338CA] shadow-xs'
                            : 'text-[#64748B] hover:text-[#14244B]'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {spawning.frequency === 'interval' && (
                  <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#EEF2FF]/65 border border-[#C7D2FE] text-[11px] text-[#312E81]">
                    <span>{b.spawnEveryPrefix}</span>
                    <input
                      type="number"
                      min={0.5}
                      max={60}
                      step={0.5}
                      value={spawning.intervalSec}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        updateSpawning({
                          intervalSec: Number.isFinite(val) && val >= 0.5 ? val : 2,
                        });
                      }}
                      aria-label={b.spawnEveryPrefix}
                      className="w-12 px-1.5 py-0.5 text-center font-mono tabular-nums text-[11px] font-semibold text-[#14244B] bg-white border border-[#C7D2FE] rounded-md focus:outline-none focus:border-[#6366F1]"
                    />
                    <span>{b.spawnEveryMid}</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      step={1}
                      value={spawning.spawnCount}
                      onChange={(e) => {
                        const val = Math.round(Number(e.target.value));
                        const safeCount = Number.isFinite(val) && val >= 1 ? val : 1;
                        updateSpawning({
                          spawnCount: safeCount,
                          maxAlive: Math.max(spawning.maxAlive, safeCount),
                        });
                      }}
                      aria-label={b.spawnEverySuffix}
                      className="w-11 px-1.5 py-0.5 text-center font-mono tabular-nums text-[11px] font-semibold text-[#14244B] bg-white border border-[#C7D2FE] rounded-md focus:outline-none focus:border-[#6366F1]"
                    />
                    <span>{b.spawnEverySuffix}</span>
                  </div>
                )}
              </div>

              {/* b. Max active objects at once */}
              <div className="flex items-center justify-between gap-2">
                <SectionTitleWithTip
                  as="span"
                  iconSize="xs"
                  tip={b.subSpawnMaxAliveTip}
                  className="text-[10px] text-[#64748B]"
                >
                  b. {b.spawnMaxAliveLabel}
                </SectionTitleWithTip>
                <input
                  type="number"
                  min={1}
                  max={30}
                  step={1}
                  value={spawning.maxAlive}
                  onChange={(e) => {
                    const val = Math.round(Number(e.target.value));
                    updateSpawning({
                      maxAlive: Number.isFinite(val) && val >= 1 ? val : 1,
                    });
                  }}
                  aria-label={b.spawnMaxAliveLabel}
                  className="w-16 px-2 py-1 text-right font-mono tabular-nums text-[11px] font-semibold text-[#14244B] bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#6366F1]"
                />
              </div>
            </section>
          </>
        );
      })()}

      {/* 2 & 3. Action: 2. Action (Icon Dropdown Category) -> 3. Control (Device / Input / Icon Interaction Dropdown) */}
      {node.kind === 'action' && (() => {
        const actionCategory: ActionCategoryMode =
          node.fields.actionCategory ?? 'character-behavior';
        const actBeh = resolveActionBehavior(node, lang);
        const isEnabled = actBeh.enabled !== false;
        const actParams = actBeh.parameters ?? parameters;
        const objInteraction: ActionObjectInteractionConfig =
          node.fields.actionObjectInteraction ?? {
            assetId: boundAssetIds.find((id) => {
              const a = assetItems.find((item) => item.id === id);
              return a?.categoryId === 'objects' || a?.categoryId === 'interface';
            }),
            interaction: 'click',
          };
        const dlgChoice: ActionDialogueChoiceConfig =
          node.fields.actionDialogueChoice ?? {
            interaction: 'click',
          };

        const actionCategoryOptions: {
          id: ActionCategoryMode;
          label: string;
        }[] = [
          { id: 'character-behavior', label: b.actionCatCharBehavior },
          { id: 'object-interaction', label: b.actionCatObjInteraction },
          { id: 'dialogue-choice', label: b.actionCatDialogueChoice },
        ];
        const activeCategoryOpt =
          actionCategoryOptions.find((o) => o.id === actionCategory) ?? actionCategoryOptions[0];

        const commitActionBehavior = (next: ActionBehaviorConfig) => {
          onUpdateNodeField(node.id, 'actionBehavior', next);
          onUpdateNodeField(
            node.id,
            'actionMechanic',
            actionKindToMechanic(parseActionExecutionKind(next.action)),
          );
          if (next.parameters !== undefined) {
            onUpdateNodeField(node.id, 'relatedParameters', next.parameters);
          }
        };

        const handleSelectCategory = (nextCat: ActionCategoryMode) => {
          onUpdateNodeField(node.id, 'actionCategory', nextCat);
          onUpdateNodeField(node.id, 'showCharacterAsset', nextCat === 'character-behavior');
          if (nextCat === 'object-interaction') {
            if (!node.fields.actionObjectInteraction) {
              onUpdateNodeField(node.id, 'actionObjectInteraction', objInteraction);
            }
            const nextCtrl: ActionControlConfig =
              actionCtrl.device === 'mouse'
                ? actionCtrl
                : { device: 'mouse', input: 'Left Button', interactionType: 'press' };
            onUpdateNodeField(node.id, 'actionControl', nextCtrl);
            onUpdateNodeField(node.id, 'keyBinding', formatActionControlKey(nextCtrl));
          } else if (nextCat === 'dialogue-choice') {
            if (!node.fields.actionDialogueChoice) {
              onUpdateNodeField(node.id, 'actionDialogueChoice', dlgChoice);
            }
            const nextCtrl: ActionControlConfig = {
              device: 'mouse',
              input: 'Left Button',
              interactionType: 'press',
            };
            onUpdateNodeField(node.id, 'actionControl', nextCtrl);
            onUpdateNodeField(node.id, 'keyBinding', formatActionControlKey(nextCtrl));
          }
          setActionCatOpen(false);
        };

        const availableInteractions =
          actionCtrl.device === 'mouse' ? MOUSE_INTERACTIONS : KEYBOARD_INTERACTIONS;

        return (
          <>
            {/* 2. Action (with Icon Dropdown for 3 categories) */}
            <section className="pt-3 border-t border-black/8 space-y-2.5">
              <SectionTitleWithTip tip={b.secActionTitleTip}>
                2. {b.secActionTitle}
              </SectionTitleWithTip>

              <div ref={actionCatRef} className="relative">
                <button
                  type="button"
                  onClick={() => setActionCatOpen((v) => !v)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0EA5E9] text-[11px] font-semibold text-[#14244B] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0 text-[#0369A1]">
                    {renderActionCategoryIcon(activeCategoryOpt.id)}
                    <span className="truncate text-[#14244B]">{activeCategoryOpt.label}</span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
                      actionCatOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                <CardDropdownPortal
                  open={actionCatOpen}
                  anchorRef={actionCatRef}
                  minWidth={210}
                  estimatedHeight={132}
                  onClose={() => setActionCatOpen(false)}
                >
                  <div className="p-1 space-y-0.5">
                    {actionCategoryOptions.map((opt) => {
                      const active = opt.id === actionCategory;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectCategory(opt.id)}
                          className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#F0F9FF] text-[#0369A1] font-semibold'
                              : 'text-[#334155] hover:bg-[#F8FAFC] font-medium'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            {renderActionCategoryIcon(opt.id)}
                            <span className="truncate">{opt.label}</span>
                          </span>
                          {active && (
                            <Check className="w-3.5 h-3.5 text-[#0369A1] shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </CardDropdownPortal>
              </div>

              {actionCategory === 'character-behavior' && (
                <div
                  className={`rounded-xl border p-2.5 space-y-2.5 transition-colors ${
                    isEnabled
                      ? 'bg-white/85 border-[#E2E8F0]'
                      : 'bg-[#F8FAFC]/90 border-dashed border-[#CBD5E1]'
                  }`}
                >
                  <div className={`space-y-2.5 ${isEnabled ? '' : 'opacity-70'}`}>
                    {/* a. Action */}
                    <div className="space-y-1">
                      <SectionTitleWithTip
                        as="span"
                        iconSize="xs"
                        tip={b.subActionTypeTip}
                        className="text-[10px] text-[#64748B]"
                      >
                        a. {b.behaviorActionLabel}
                      </SectionTitleWithTip>
                      <ActionTypeSelect
                        lang={lang}
                        value={actBeh.action}
                        onChange={(nextAction) => {
                          const prevKind = parseActionExecutionKind(actBeh.action);
                          const nextKind = parseActionExecutionKind(nextAction);
                          const defaults = buildActionBehaviorDefaults(
                            nextAction,
                            nextAction,
                            lang,
                          );
                          const kindChanged = nextKind !== prevKind;
                          commitActionBehavior({
                            ...actBeh,
                            action: nextAction,
                            direction: kindChanged
                              ? defaults.defaultDirection
                              : actBeh.direction || defaults.defaultDirection,
                            parameters: kindChanged
                              ? defaults.params
                              : actParams,
                          });
                        }}
                      />
                    </div>

                    {/* b. Direction */}
                    <div className="space-y-1">
                      <SectionTitleWithTip
                        as="span"
                        iconSize="xs"
                        tip={b.subActionDirectionTip}
                        className="text-[10px] text-[#64748B]"
                      >
                        b. {b.behaviorDirectionLabel}
                      </SectionTitleWithTip>
                      <ActionDirectionSelect
                        lang={lang}
                        value={actBeh.direction || (lang === 'zh' ? '向右' : 'right')}
                        onChange={(nextDir) =>
                          commitActionBehavior({
                            ...actBeh,
                            direction: nextDir,
                          })
                        }
                      />
                    </div>

                    {/* c. Action Parameters */}
                    <div className="space-y-1">
                      <SectionTitleWithTip
                        as="span"
                        iconSize="xs"
                        tip={b.subActionParamsTip}
                        className="text-[10px] text-[#64748B]"
                      >
                        c. {b.secActionParameters}
                      </SectionTitleWithTip>
                      <RelatedParametersEditor
                        lang={lang}
                        parameters={actParams}
                        isOptional
                        addLabel={b.paramActionAdd}
                        defaultParamName={b.paramActionDefaultName}
                        scopedVariables={scopedVariables}
                        numericParameters={numericParameters}
                        onOpenNewPropertyModal={onOpenNewPropertyModal}
                        onChange={(nextParams) =>
                          commitActionBehavior({
                            ...actBeh,
                            parameters: nextParams,
                          })
                        }
                      />
                    </div>
                  </div>

                  {/* d. Enabled Status (On / Off) */}
                  <div className="pt-2 border-t border-[#F1F5F9] space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <SectionTitleWithTip
                        as="span"
                        iconSize="xs"
                        tip={b.subActionStatusTip}
                        className="text-[10px] text-[#64748B]"
                      >
                        d. {b.behaviorStatusLabel}
                      </SectionTitleWithTip>
                      <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0] min-w-[126px]">
                        <button
                          type="button"
                          onClick={() =>
                            commitActionBehavior({
                              ...actBeh,
                              enabled: true,
                            })
                          }
                          className={`py-0.5 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            isEnabled
                              ? 'bg-[#0369A1] text-white shadow-xs'
                              : 'text-[#64748B] hover:text-[#14244B]'
                          }`}
                        >
                          {b.behaviorOn}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            commitActionBehavior({
                              ...actBeh,
                              enabled: false,
                            })
                          }
                          className={`py-0.5 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                            !isEnabled
                              ? 'bg-[#64748B] text-white shadow-xs'
                              : 'text-[#64748B] hover:text-[#14244B]'
                          }`}
                        >
                          {b.behaviorOff}
                        </button>
                      </div>
                    </div>
                    {!isEnabled && (
                      <p className="text-[10px] text-[#64748B] leading-snug">
                        {b.actionOffHint}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {actionCategory === 'object-interaction' && (
                <ActionObjectInteractionPanel
                  lang={lang}
                  config={objInteraction}
                  assetItems={assetItems}
                  onCreateAsset={onCreateAsset}
                  onOpenAssetEditor={onOpenAssetEditor}
                  onChange={(next) =>
                    onUpdateNodeField(node.id, 'actionObjectInteraction', next)
                  }
                />
              )}

              {actionCategory === 'dialogue-choice' && (
                <ActionDialogueChoicePanel
                  lang={lang}
                  config={dlgChoice}
                  nodes={nodes}
                  onChange={(next) =>
                    onUpdateNodeField(node.id, 'actionDialogueChoice', next)
                  }
                />
              )}
            </section>

            {/* 3. Control (Device / Input / Interaction icon dropdown) */}
            <section className="pt-3 border-t border-black/8 space-y-2.5">
              <SectionTitleWithTip tip={b.secControlTip}>
                3. {b.secControl}
              </SectionTitleWithTip>

              {/* a. Device */}
              <div className="space-y-1">
                <SectionTitleWithTip
                  as="span"
                  iconSize="xs"
                  tip={b.subCtrlDeviceTip}
                  className="text-[10px] text-[#64748B]"
                >
                  a. {b.ctrlDevice}
                </SectionTitleWithTip>
                <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0]">
                  {(
                    [
                      { id: 'keyboard' as ControlDevice, label: b.ctrlKeyboard },
                      { id: 'mouse' as ControlDevice, label: b.ctrlMouse },
                    ] as const
                  ).map((dev) => (
                    <button
                      key={dev.id}
                      type="button"
                      onClick={() => updateActionControl({ device: dev.id })}
                      className={`py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        actionCtrl.device === dev.id
                          ? 'bg-white text-[#14244B] shadow-xs'
                          : 'text-[#64748B] hover:text-[#14244B]'
                      }`}
                    >
                      {dev.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* b. Searchable Input Selector */}
              <div className="space-y-1">
                <SectionTitleWithTip
                  as="span"
                  iconSize="xs"
                  tip={b.subCtrlInputTip}
                  className="text-[10px] text-[#64748B]"
                >
                  b. {b.ctrlInput}
                </SectionTitleWithTip>
                <div ref={ctrlInputRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setCtrlInputOpen((v) => !v)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0EA5E9] text-[11px] font-semibold text-[#14244B] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="truncate">{currentControlInputLabel}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
                  </button>

                  <CardDropdownPortal
                    open={ctrlInputOpen}
                    anchorRef={ctrlInputRef}
                    minWidth={200}
                    estimatedHeight={220}
                    onClose={() => setCtrlInputOpen(false)}
                  >
                    <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
                      <div className="relative">
                        <Search
                          className="w-3 h-3 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="text"
                          autoFocus
                          value={ctrlInputQuery}
                          onChange={(e) => setCtrlInputQuery(e.target.value)}
                          placeholder={b.ctrlInputSearchPh}
                          className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#0EA5E9]"
                        />
                      </div>
                    </div>
                    <div className="max-h-44 overflow-y-auto py-1">
                      {filteredControlInputs.length === 0 ? (
                        <div className="px-2.5 py-2 text-[11px] text-[#94A3B8] text-center">
                          {b.assetNoMatch}
                        </div>
                      ) : (
                        filteredControlInputs.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              updateActionControl({
                                input: opt.value,
                                customKey:
                                  opt.value === 'custom'
                                    ? actionCtrl.customKey || 'E'
                                    : undefined,
                              });
                              setCtrlInputOpen(false);
                              setCtrlInputQuery('');
                            }}
                            className={`w-full px-2.5 py-1.5 text-left text-[11px] cursor-pointer ${
                              actionCtrl.input === opt.value
                                ? 'bg-[#F0F9FF] text-[#0369A1] font-semibold'
                                : 'text-[#334155] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))
                      )}
                    </div>
                  </CardDropdownPortal>
                </div>

                {actionCtrl.device === 'keyboard' && actionCtrl.input === 'custom' && (
                  <input
                    type="text"
                    value={actionCtrl.customKey ?? ''}
                    onChange={(e) => updateActionControl({ customKey: e.target.value })}
                    placeholder={b.ctrlCustomKeyPh}
                    className="w-full px-2.5 py-1 font-mono text-[11px] font-semibold text-[#14244B] bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#0EA5E9]"
                  />
                )}
              </div>

              {/* c. Interaction Type (Icon Dropdown) */}
              <div className="space-y-1">
                <SectionTitleWithTip
                  as="span"
                  iconSize="xs"
                  tip={b.subCtrlInteractionTip}
                  className="text-[10px] text-[#64748B]"
                >
                  c. {b.ctrlInteraction}
                </SectionTitleWithTip>
                <div ref={ctrlInteractRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setCtrlInteractOpen((v) => !v)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0EA5E9] text-[11px] font-semibold text-[#14244B] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0 text-[#0369A1]">
                      {renderControlInteractionIcon(actionCtrl.interactionType, actionCtrl.device)}
                      <span className="truncate text-[#14244B]">
                        {interactionLabel(actionCtrl.interactionType, actionCtrl.device)}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
                        ctrlInteractOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <CardDropdownPortal
                    open={ctrlInteractOpen}
                    anchorRef={ctrlInteractRef}
                    minWidth={200}
                    estimatedHeight={220}
                    onClose={() => setCtrlInteractOpen(false)}
                  >
                    <div className="p-1 space-y-0.5">
                      {availableInteractions.map((itype) => {
                        const active = actionCtrl.interactionType === itype;
                        return (
                          <button
                            key={itype}
                            type="button"
                            onClick={() => {
                              updateActionControl({ interactionType: itype });
                              setCtrlInteractOpen(false);
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#F0F9FF] text-[#0369A1] font-semibold'
                                : 'text-[#334155] hover:bg-[#F8FAFC] font-medium'
                            }`}
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              {renderControlInteractionIcon(itype, actionCtrl.device)}
                              <span className="truncate">
                                {interactionLabel(itype, actionCtrl.device)}
                              </span>
                            </span>
                            {active && (
                              <Check className="w-3.5 h-3.5 text-[#0369A1] shrink-0" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </CardDropdownPortal>
                </div>
              </div>
            </section>
          </>
        );
      })()}

      {/* Outcome: Category-Specific Expanded Views */}
      {node.kind === 'outcome' && node.promptInput?.outcomeMode === 'visual' && <VisualOutcomeEditor node={node} assetItems={assetItems} lang={lang} onChange={value => onUpdateNodeField(node.id, 'visualOutcome', value)} />}
      {node.kind === 'outcome' && node.promptInput?.outcomeMode !== 'visual' && (() => {
        const outcomeCategory = resolveOutcomeCategory(node);
        const addingKind = resolveOutcomeAddingKind(node);

        if (outcomeCategory === 'adding' && addingKind === 'behavior') {
          return (
            <OutcomeBehaviorPanel
              lang={lang}
              node={node}
              nodes={nodes}
              assetItems={assetItems}
              scopedVariables={scopedVariables}
              numericParameters={numericParameters}
              panelMode="add"
              onUpdateNode={onUpdateNode}
              onUpdateNodeField={onUpdateNodeField}
              onOpenAssetEditor={onOpenAssetEditor}
              onOpenNewPropertyModal={onOpenNewPropertyModal}
            />
          );
        }

        if (outcomeCategory === 'adding') {
          const panelAssets = boundAssetIds
            .map((id) => assetItems.find((a) => a.id === id))
            .filter(
              (a): a is AssetItem =>
                Boolean(
                  a &&
                    a.categoryId === 'interface' &&
                    (a.folderId === GAME_UI_FOLDER_IDS.panels ||
                      getGameUiFolderRole(a.folderId) === 'panels') &&
                    a.contentSlot?.enabled !== false,
                ),
            );

          return (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <SectionTitleWithTip tip={b.secAddingAssetsTip}>
                  {b.secAddingAssets}
                </SectionTitleWithTip>
                {boundAssetIds.length > 0 && (
                  <span className="font-mono tabular-nums text-[10px] text-[#64748B]">
                    {boundAssetIds.length}
                  </span>
                )}
              </div>

              <AssetMultiSelect
                lang={lang}
                assetItems={assetItems}
                selectedIds={boundAssetIds}
                allowedCategories={['objects', 'interface', 'effects']}
                preferredCategories={['objects', 'interface', 'effects']}
                triggerLabel={b.assetBindAddAdding}
                onCreateAsset={onCreateAsset}
                onOpenAssetEditor={onOpenAssetEditor}
                onChange={(nextIds) => onUpdateNode(node.id, { assetIds: nextIds })}
              />

              {/* Dedicated Panel `msg` input when a Panels & Windows asset with Content Slot ON is picked */}
              {panelAssets.map((panelAsset) => {
                const currentMsg = node.fields.outcomePanelMessages?.[panelAsset.id] ?? '';
                return (
                  <div
                    key={panelAsset.id}
                    className="p-2.5 rounded-lg bg-[#ECFDF5]/70 border border-[#A7F3D0] space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#047857]">
                        <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {panelAssets.length > 1
                            ? `${b.outcomePanelMsgLabel} (${panelAsset.name})`
                            : b.outcomePanelMsgLabel}
                        </span>
                      </span>
                    </div>
                    <textarea
                      rows={2}
                      value={currentMsg}
                      onChange={(e) => {
                        const prevMsgs = node.fields.outcomePanelMessages ?? {};
                        onUpdateNodeField(node.id, 'outcomePanelMessages', {
                          ...prevMsgs,
                          [panelAsset.id]: e.target.value,
                        });
                      }}
                      placeholder={b.outcomePanelMsgPh}
                      className="w-full px-2.5 py-1.5 text-[11px] text-[#14244B] placeholder:text-[#94A3B8] bg-white border border-[#A7F3D0] focus:border-[#10B981] rounded-md resize-none focus:outline-none"
                    />
                  </div>
                );
              })}
            </section>
          );
        }

        if (outcomeCategory === 'changing') {
          const changingKind = node.promptInput?.outcomeChangingKind ?? 'appearance';
          if (changingKind === 'behavior') {
            return (
              <OutcomeBehaviorPanel
                lang={lang}
                node={node}
                nodes={nodes}
                assetItems={assetItems}
                scopedVariables={scopedVariables}
                numericParameters={numericParameters}
                panelMode="change"
                onUpdateNode={onUpdateNode}
                onUpdateNodeField={onUpdateNodeField}
                onOpenAssetEditor={onOpenAssetEditor}
                onOpenNewPropertyModal={onOpenNewPropertyModal}
              />
            );
          }
          if (changingKind === 'spawning') {
            return (
              <OutcomeSpawningPanel
                lang={lang}
                node={node}
                nodes={nodes}
                assetItems={assetItems}
                onUpdateNode={onUpdateNode}
                onUpdateNodeField={onUpdateNodeField}
                onOpenAssetEditor={onOpenAssetEditor}
              />
            );
          }

          const changingAssetId =
            node.fields.outcomeChangingAssetId ??
            node.promptInput?.outcomeChangingTargetAssetId;
          const changingAsset = changingAssetId
            ? assetItems.find((a) => a.id === changingAssetId)
            : undefined;
          const appearanceMode: OutcomeAppearanceMode =
            node.fields.outcomeAppearanceMode ?? 'state';

          const scopedAppearanceAssets = filterAssetsForOutcomeScope(
            node,
            nodes,
            assetItems,
            ['characters', 'objects'],
          );
          const changingCats: AssetCategoryId[] = ['characters', 'objects', 'backgrounds'];
          const changingGroups = changingCats
            .map((cat) => {
              const label =
                cat === 'characters'
                  ? b.assetCatCharacters
                  : cat === 'objects'
                    ? b.assetCatObjects
                    : b.assetCatBackgrounds;
              const q = changingAssetQuery.trim().toLowerCase();
              const matchCat = q.length > 0 && label.toLowerCase().includes(q);
              const items = scopedAppearanceAssets.filter(
                (a) =>
                  a.categoryId === cat &&
                  (!q || matchCat || a.name.toLowerCase().includes(q)),
              );
              return { cat, label, items };
            })
            .filter((g) => g.items.length > 0);

          return (
            <div className="space-y-3">
              {/* a. Changed Assets Picker (label on left, picker on right) */}
              <section className="flex items-center justify-between gap-2">
                <SectionTitleWithTip
                  tip={b.secChangingAssetsTip}
                  className="text-[11px] font-semibold text-[#334155] shrink-0"
                >
                  {b.secChangingAssets}
                </SectionTitleWithTip>

                <div ref={changingAssetRef} className="relative flex-1 min-w-0 max-w-[180px]">
                  <button
                    type="button"
                    onClick={() => setChangingAssetOpen((v) => !v)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#10B981] text-[11px] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      {changingAsset && <AssetThumbnail asset={changingAsset} size="xs" />}
                      <span
                        className={`truncate ${
                          changingAsset
                            ? 'font-semibold text-[#14244B]'
                            : 'text-[#94A3B8]'
                        }`}
                      >
                        {changingAsset?.name || b.outcomeChangingTargetPh}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
                        changingAssetOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <CardDropdownPortal
                    open={changingAssetOpen}
                    anchorRef={changingAssetRef}
                    width={224}
                    align="right"
                    estimatedHeight={260}
                    onClose={() => setChangingAssetOpen(false)}
                  >
                    <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
                        <div className="relative">
                          <Search
                            className="w-3 h-3 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            type="text"
                            autoFocus
                            value={changingAssetQuery}
                            onChange={(e) => setChangingAssetQuery(e.target.value)}
                            placeholder={b.assetSearchPh}
                            className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#10B981]"
                          />
                        </div>
                      </div>
                      <div className="max-h-48 overflow-y-auto p-1 space-y-0.5">
                        {changingGroups.length === 0 ? (
                          <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8]">
                            {b.assetNoMatch}
                          </div>
                        ) : (
                          changingGroups.map((group) => (
                            <div key={group.cat} className="mb-1 last:mb-0 space-y-0.5">
                              <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                                {group.label}
                              </div>
                              {group.items.map((asset) => {
                                const selected = asset.id === changingAssetId;
                                const activeSt =
                                  asset.states.find((s) => s.id === asset.activeStateId) ??
                                  asset.states[0];
                                const subtitle =
                                  asset.states.length > 1
                                    ? lang === 'zh'
                                      ? `${asset.states.length} 个状态`
                                      : `${asset.states.length} states`
                                    : activeSt?.name || group.label;
                                return (
                                  <div
                                    key={asset.id}
                                    className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg transition-colors ${
                                      selected ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onUpdateNodeField(
                                          node.id,
                                          'outcomeChangingAssetId',
                                          asset.id,
                                        );
                                        if (node.promptInput) {
                                          onUpdateNode(node.id, {
                                            promptInput: {
                                              ...node.promptInput,
                                              outcomeChangingTargetAssetId: asset.id,
                                              outcomeChangingTargetLabel: asset.name,
                                            },
                                          });
                                        }
                                        setChangingAssetOpen(false);
                                        setChangingAssetQuery('');
                                      }}
                                      className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer py-0.5 px-0.5"
                                    >
                                      <AssetThumbnail asset={asset} size="md" />
                                      <span className="min-w-0 flex-1">
                                        <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                                          {asset.name}
                                        </span>
                                        <span className="block text-[10px] text-[#64748B] truncate">
                                          {subtitle}
                                        </span>
                                      </span>
                                      {selected && (
                                        <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                                      )}
                                    </button>
                                    {onOpenAssetEditor && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setChangingAssetOpen(false);
                                          onOpenAssetEditor(asset.id);
                                        }}
                                        title={lang === 'zh' ? '编辑素材' : 'Edit asset'}
                                        className="w-6 h-6 rounded-md text-[#64748B] hover:text-[#14244B] hover:bg-white flex items-center justify-center shrink-0 cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" aria-hidden="true" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ))
                        )}
                      </div>
                  </CardDropdownPortal>
                </div>
              </section>

              {/* b. Change via (neutral gray label on left, States vs Visual Effects on right) */}
              <section className="pt-2.5 border-t border-black/8 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <SectionTitleWithTip
                    as="span"
                    tip={b.secChangeViaTip}
                    className="text-[11px] font-semibold text-[#334155] shrink-0"
                  >
                    {lang === 'zh' ? '改变方式' : 'Change via'}
                  </SectionTitleWithTip>
                  <div className="flex-1 grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#F1F5F9] border border-[#E2E8F0] max-w-[190px]">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNodeField(node.id, 'outcomeAppearanceMode', 'state')
                      }
                      className={`py-1 px-1.5 rounded-md text-[10px] font-semibold inline-flex items-center justify-center transition-colors cursor-pointer ${
                        appearanceMode === 'state'
                          ? 'bg-white text-[#14244B] shadow-xs'
                          : 'text-[#64748B] hover:text-[#14244B]'
                      }`}
                    >
                      <span className="truncate">{b.outcomeAppearanceStateOpt}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNodeField(node.id, 'outcomeAppearanceMode', 'effects')
                      }
                      className={`py-1 px-1.5 rounded-md text-[10px] font-semibold inline-flex items-center justify-center transition-colors cursor-pointer ${
                        appearanceMode === 'effects'
                          ? 'bg-white text-[#14244B] shadow-xs'
                          : 'text-[#64748B] hover:text-[#14244B]'
                      }`}
                    >
                      <span className="truncate">{b.outcomeAppearanceEffectsOpt}</span>
                    </button>
                  </div>
                </div>

                {appearanceMode === 'state' ? (
                  <div className="space-y-2">
                    {!changingAsset ? (
                      <p className="text-[10.5px] text-[#64748B]">
                        {b.outcomeChangingTargetPh}
                      </p>
                    ) : (() => {
                      const activeTargetState =
                        changingAsset.states.find(
                          (st) =>
                            st.id ===
                            (node.fields.outcomeTargetStateId ?? changingAsset.activeStateId),
                        ) ?? changingAsset.states[0];

                      return (
                        <div ref={stateDropdownRef} className="relative">
                          <button
                            type="button"
                            onClick={() => setStateDropdownOpen((v) => !v)}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#94A3B8] text-[11px] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              {activeTargetState?.mediaUrl && activeTargetState.mediaKind !== 'video' && (
                                <span className="w-5 h-5 rounded-md border border-[#CBD5E1] bg-white overflow-hidden inline-flex items-center justify-center p-0.5 shrink-0">
                                  <img
                                    src={activeTargetState.mediaUrl}
                                    alt={activeTargetState.name}
                                    referrerPolicy="no-referrer"
                                    style={{
                                      filter:
                                        buildCssFilterString(activeTargetState.visualEffects) ||
                                        undefined,
                                      opacity:
                                        getStaticOpacity(activeTargetState.visualEffects) < 1
                                          ? Math.max(
                                              0.25,
                                              getStaticOpacity(activeTargetState.visualEffects),
                                            )
                                          : undefined,
                                    }}
                                    className="w-full h-full object-contain"
                                  />
                                </span>
                              )}
                              <span className="truncate font-semibold text-[#14244B]">
                                {activeTargetState?.name ?? b.outcomePickStateLabel}
                              </span>
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
                                stateDropdownOpen ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>

                          <CardDropdownPortal
                            open={stateDropdownOpen}
                            anchorRef={stateDropdownRef}
                            minWidth={220}
                            estimatedHeight={260}
                            onClose={() => setStateDropdownOpen(false)}
                          >
                            <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
                                {changingAsset.states.map((st, stIdx) => {
                                  const picked =
                                    (node.fields.outcomeTargetStateId ?? changingAsset.activeStateId) ===
                                    st.id;
                                  const enabledFxCount = (st.visualEffects ?? []).filter(
                                    (e) => e.enabled,
                                  ).length;
                                  const stateSubtitle =
                                    enabledFxCount > 0
                                      ? lang === 'zh'
                                        ? `${enabledFxCount} 项视觉效果`
                                        : `${enabledFxCount} visual effect${enabledFxCount > 1 ? 's' : ''}`
                                      : stIdx === 0
                                        ? lang === 'zh'
                                          ? '初始外观'
                                          : 'Initial look'
                                        : lang === 'zh'
                                          ? '素材状态'
                                          : 'Asset state';
                                  return (
                                    <div
                                      key={st.id}
                                      className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg transition-colors ${
                                        picked ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onUpdateNodeField(node.id, 'outcomeTargetStateId', st.id);
                                          setStateDropdownOpen(false);
                                        }}
                                        className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer py-0.5 px-0.5"
                                      >
                                        <span className="w-6 h-6 rounded-md border border-[#CBD5E1] bg-white flex items-center justify-center overflow-hidden shrink-0 p-0.5">
                                          {st.mediaUrl && st.mediaKind !== 'video' ? (
                                            <img
                                              src={st.mediaUrl}
                                              alt={st.name}
                                              referrerPolicy="no-referrer"
                                              style={{
                                                filter:
                                                  buildCssFilterString(st.visualEffects) ||
                                                  undefined,
                                                opacity:
                                                  getStaticOpacity(st.visualEffects) < 1
                                                    ? Math.max(
                                                        0.25,
                                                        getStaticOpacity(st.visualEffects),
                                                      )
                                                    : undefined,
                                              }}
                                              className="w-full h-full object-contain"
                                            />
                                          ) : (
                                            <span className="text-[10px] font-bold text-[#64748B]">
                                              {st.name.slice(0, 2).toUpperCase()}
                                            </span>
                                          )}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                          <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                                            {st.name}
                                          </span>
                                          <span className="block text-[10px] text-[#64748B] truncate">
                                            {stateSubtitle}
                                          </span>
                                        </span>
                                        {picked && (
                                          <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                                        )}
                                      </button>
                                      {onOpenAssetEditor && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setStateDropdownOpen(false);
                                            onOpenAssetEditor(changingAsset.id, {
                                              stateId: st.id,
                                            });
                                          }}
                                          title={lang === 'zh' ? '编辑此状态' : 'Edit this state'}
                                          className="w-6 h-6 rounded-md text-[#64748B] hover:text-[#14244B] hover:bg-white flex items-center justify-center shrink-0 cursor-pointer"
                                        >
                                          <Pencil className="w-3 h-3" aria-hidden="true" />
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>

                              {onOpenAssetEditor && (
                                <div className="border-t border-[#E2E8F0] p-1 bg-[#F8FAFC]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStateDropdownOpen(false);
                                      const createdStateId = onOpenAssetEditor(
                                        changingAsset.id,
                                        { createNewState: true },
                                      );
                                      if (createdStateId) {
                                        onUpdateNodeField(
                                          node.id,
                                          'outcomeTargetStateId',
                                          createdStateId,
                                        );
                                      }
                                    }}
                                    className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-white transition-colors cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>{b.outcomeAddStateBtn}</span>
                                  </button>
                                </div>
                              )}
                          </CardDropdownPortal>
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <VisualEffectsEditor
                    lang={lang}
                    compact
                    effects={node.fields.outcomeVisualEffects ?? []}
                    unlockedEffects={ALL_VISUAL_EFFECT_TYPES}
                    onChange={(next) =>
                      onUpdateNodeField(node.id, 'outcomeVisualEffects', next)
                    }
                    onTriggerDynamicPreview={() => {}}
                  />
                )}
              </section>
            </div>
          );
        }

        return (
          <section className="space-y-2">
            <details className="rounded-md border border-slate-200 p-2 text-xs">
              <summary className="cursor-pointer font-semibold">{lang === 'zh' ? '舞台规则' : 'Stage rules'}</summary>

            </details>
            <SectionTitleWithTip tip={b.secPropertiesTip}>
              {b.secProperties}
            </SectionTitleWithTip>
            <RelatedPropertiesEditor
              lang={lang}
              rules={propertyRules}
              scopedVariables={scopedVariables}
              numericParameters={numericParameters}
              onChange={(next) => onUpdateNodeField(node.id, 'relatedProperties', next)}
              onEnableChoiceOrdering={onEnableChoiceOrdering}
              onOpenNewPropertyModal={onOpenNewPropertyModal}
            />
          </section>
        );
      })()}

        </div>
      </div>

      {/* Pinned Footer Actions */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="px-3.5 py-2 border-t border-black/8 bg-white/95 rounded-b-[inherit] flex items-center justify-between gap-2 shrink-0"
      >
        {node.manualFields.length > 0 ? (
          <button
            type="button"
            onClick={() => onResetAutoFields(node.id)}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#64748B] hover:text-[#14244B] transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>{b.resetAuto}</span>
          </button>
        ) : (
          <span className="text-[10px] text-[#94A3B8]">{b.autoMappedTag}</span>
        )}
        <button
          type="button"
          onClick={onCollapse}
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold text-[#475569] hover:text-[#14244B] hover:bg-black/5 transition-colors whitespace-nowrap cursor-pointer"
        >
          <ChevronUp className="w-3 h-3" aria-hidden="true" />
          <span>{b.collapseCard}</span>
        </button>
      </div>
    </div>
  );
}
