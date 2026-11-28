import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  CircleDot,
  Crosshair,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { AssetCategoryId, AssetItem } from '../../asset-library/assetLibraryModel';
import { COPY, type Language } from '../../../../shared/i18n';
import {
  evaluateNumberFormula,
  type NumericFormulaSymbol,
  type ScopedStateVariable,
} from '../../properties/stateModel';
import {
  filterAssetsForOutcomeScope,
  getBehaviorCardDisplayLabel,
  getMatchingBehaviorCardsForAsset,
  getObjectBehaviorsForAsset,
  getScopedNodesForOutcome,
  resolveActionCardOriginalFields,
} from '../outcomeBehaviorHelpers';
import {
  buildActionBehaviorDefaults,
  buildChallengeBehaviorDefaults,
  createChallengeBehaviorId,
  createParameterId,
  formatActionControlKey,
  formatBehaviorSummary,
  parseActionExecutionKind,
  type ActionControlConfig,
  type BoardNode,
  type CardFieldConfig,
  type CardParameterItem,
  type ChallengeBehaviorConfig,
  type CharacterBehaviorDimension,
  type ControlDevice,
  type ControlInteractionType,
  type ObjectBehaviorDimension,
  type OutcomeBehaviorChangeConfig,
  type OutcomeBehaviorMode,
} from '../studioModel';
import { AssetThumbnail } from '../../asset-library/AssetThumbnail';
import {
  ActionDirectionSelect,
  ActionTypeSelect,
  ChallengeActionSelect,
  getActionDirectionPresetMatch,
  renderActionDirIcon,
} from './ActionBehaviorSelectors';
import { CardDropdownPortal } from './CardDropdownPortal';
import { NumericFormulaInput } from './NumericFormulaInput';
import { RelatedParametersEditor } from './RelatedParametersEditor';
import { SectionTitleWithTip } from './SectionTitleWithTip';

interface OutcomeBehaviorPanelProps {
  lang: Language;
  node: BoardNode;
  nodes: BoardNode[];
  assetItems: AssetItem[];
  scopedVariables?: ScopedStateVariable[];
  numericParameters?: NumericFormulaSymbol[];
  /** 'add' = top-level New Behavior tab (objects only); 'change' = Change -> Behavior tab (objects & characters) */
  panelMode: OutcomeBehaviorMode;
  onUpdateNode: (
    id: string,
    patch: Partial<Pick<BoardNode, 'title' | 'note' | 'assetId' | 'assetIds' | 'promptInput'>>,
  ) => void;
  onUpdateNodeField: <K extends keyof CardFieldConfig>(
    id: string,
    key: K,
    value: CardFieldConfig[K],
  ) => void;
  onOpenAssetEditor?: (
    assetId: string,
    options?: { stateId?: string; createNewState?: boolean },
  ) => string | void;
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
}

type DirectionPresetKey =
  | 'left'
  | 'right'
  | 'downward'
  | 'upward'
  | 'back-and-forth'
  | 'toward-player'
  | 'in-place';

const DIRECTION_PRESETS: { key: DirectionPresetKey; zh: string; en: string }[] = [
  { key: 'left', zh: '向左', en: 'left' },
  { key: 'right', zh: '向右', en: 'right' },
  { key: 'downward', zh: '向下', en: 'downward' },
  { key: 'upward', zh: '向上', en: 'upward' },
  { key: 'back-and-forth', zh: '来回', en: 'back and forth' },
  { key: 'toward-player', zh: '朝向玩家', en: 'toward player' },
  { key: 'in-place', zh: '原地', en: 'in place' },
];

const KEYBOARD_PRESETS: { value: string; labelEn: string; labelZh: string }[] = [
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

const MOUSE_PRESETS: {
  value: string;
  labelKey: 'ctrlMouseLeft' | 'ctrlMouseRight' | 'ctrlMousePos';
}[] = [
  { value: 'Left Button', labelKey: 'ctrlMouseLeft' },
  { value: 'Right Button', labelKey: 'ctrlMouseRight' },
  { value: 'Mouse Position', labelKey: 'ctrlMousePos' },
];

const KEYBOARD_INTERACTIONS: ControlInteractionType[] = ['press', 'hold', 'release'];
const MOUSE_INTERACTIONS: ControlInteractionType[] = [
  'press',
  'hold',
  'release',
  'double-click',
  'drag',
];

function renderDirIcon(
  key: DirectionPresetKey | 'custom',
  className = 'w-3.5 h-3.5 shrink-0',
) {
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

function getDirectionPresetMatch(value: string) {
  const low = value.trim().toLowerCase();
  return DIRECTION_PRESETS.find(
    (p) => low === p.zh.toLowerCase() || low === p.en.toLowerCase(),
  );
}

function BehaviorDirectionSelect({
  lang,
  value,
  compact = false,
  dimmed = false,
  onChange,
}: {
  lang: Language;
  value: string;
  compact?: boolean;
  /** When true, indicates value still matches the unmodified original default (renders muted gray) */
  dimmed?: boolean;
  onChange: (nextDirection: string) => void;
}) {
  const b = COPY[lang].studio.board;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const matchedPreset = getDirectionPresetMatch(value);
  const isCustomActive = customMode || (!matchedPreset && value.trim().length > 0);
  const triggerIconKey: DirectionPresetKey | 'custom' = isCustomActive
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
      key: DirectionPresetKey | 'custom';
      label: string;
      val: string;
      isCustom?: boolean;
    }[] = [
      ...DIRECTION_PRESETS.map((p) => ({
        key: p.key,
        label: lang === 'zh' ? p.zh : p.en,
        val: lang === 'zh' ? p.zh : p.en,
      })),
      { key: 'custom', label: b.directionCustom, val: 'custom', isCustom: true },
    ];
    if (!q) return list;
    return list.filter((opt) => {
      const preset = DIRECTION_PRESETS.find((p) => p.key === opt.key);
      if (preset) {
        return (
          preset.zh.toLowerCase().includes(q) || preset.en.toLowerCase().includes(q)
        );
      }
      return opt.label.toLowerCase().includes(q) || 'custom'.includes(q);
    });
  }, [b.directionCustom, lang, query]);

  return (
    <div className="space-y-1">
      <div ref={rootRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`w-full ${
            compact ? 'px-2 py-1 text-[10.5px]' : 'px-2.5 py-1.5 text-[11px]'
          } rounded-lg bg-white border border-[#CBD5E1] hover:border-[#6366F1] font-semibold flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
            dimmed ? 'text-[#94A3B8]' : 'text-[#14244B]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <span
              className={`flex items-center justify-center shrink-0 ${
                dimmed ? 'text-[#94A3B8]' : 'text-[#4338CA]'
              }`}
            >
              {renderDirIcon(
                triggerIconKey,
                compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0',
              )}
            </span>
            <span className="truncate">{triggerLabel}</span>
          </span>
          <ChevronDown
            className={`w-3 h-3 text-[#64748B] shrink-0 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        <CardDropdownPortal
          open={open}
          anchorRef={rootRef}
          minWidth={190}
          estimatedHeight={240}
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
          <div className="max-h-48 overflow-y-auto p-1 space-y-0.5">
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
                        {renderDirIcon(opt.key)}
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
          className={`w-full px-2 py-1 text-[10.5px] font-medium placeholder:text-[#94A3B8] bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#6366F1] ${
            dimmed ? 'text-[#94A3B8]' : 'text-[#14244B]'
          }`}
        />
      )}
    </div>
  );
}

function ActionControlInlineEditor({
  lang,
  control,
  originalControl,
  compact = false,
  onChange,
}: {
  lang: Language;
  control: ActionControlConfig;
  /** Optional original control for Change Action override: unmodified parts render muted gray */
  originalControl?: ActionControlConfig;
  compact?: boolean;
  onChange: (next: ActionControlConfig) => void;
}) {
  const b = COPY[lang].studio.board;
  const [inputOpen, setInputOpen] = useState(false);
  const [inputQuery, setInputQuery] = useState('');
  const inputRef = useRef<HTMLDivElement | null>(null);

  const isDeviceSame = Boolean(originalControl && control.device === originalControl.device);
  const isInputSame = Boolean(
    originalControl &&
      control.device === originalControl.device &&
      control.input === originalControl.input &&
      (control.customKey ?? '') === (originalControl.customKey ?? ''),
  );
  const isInteractionSame = Boolean(
    originalControl && control.interactionType === originalControl.interactionType,
  );

  const patchControl = (patch: Partial<ActionControlConfig>) => {
    const next: ActionControlConfig = { ...control, ...patch };
    if (patch.device && patch.device !== control.device) {
      if (patch.device === 'mouse') {
        next.input = 'Left Button';
        next.customKey = undefined;
      } else {
        next.input = 'Space';
        if (next.interactionType === 'double-click' || next.interactionType === 'drag') {
          next.interactionType = 'press';
        }
      }
    }
    onChange(next);
  };

  const filteredInputs = useMemo(() => {
    const q = inputQuery.trim().toLowerCase();
    if (control.device === 'mouse') {
      return MOUSE_PRESETS.map((m) => ({
        value: m.value,
        label: b[m.labelKey],
      })).filter(
        (opt) =>
          !q || opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
      );
    }
    return KEYBOARD_PRESETS.map((k) => ({
      value: k.value,
      label: lang === 'zh' ? k.labelZh : k.labelEn,
    })).filter(
      (opt) =>
        !q || opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
    );
  }, [b, control.device, inputQuery, lang]);

  const currentInputLabel = useMemo(() => {
    if (control.device === 'mouse') {
      const m = MOUSE_PRESETS.find((item) => item.value === control.input);
      return m ? b[m.labelKey] : control.input;
    }
    const k = KEYBOARD_PRESETS.find((item) => item.value === control.input);
    if (k) return lang === 'zh' ? k.labelZh : k.labelEn;
    return control.input || 'Space';
  }, [b, control.device, control.input, lang]);

  const interactionLabel = (t: ControlInteractionType) => {
    switch (t) {
      case 'press':
        return b.ctrlPressOnce;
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

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      {/* Device */}
      <div className="space-y-0.5">
        <SectionTitleWithTip
          as="span"
          iconSize="xs"
          tip={b.subCtrlDeviceTip}
          className="text-[9.5px] text-[#64748B]"
        >
          {compact ? b.ctrlDevice : `a. ${b.ctrlDevice}`}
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
              onClick={() => patchControl({ device: dev.id })}
              className={`py-0.5 px-1 rounded-md ${
                compact ? 'text-[10px]' : 'text-[10.5px]'
              } font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                control.device === dev.id
                  ? isDeviceSame
                    ? 'bg-white text-[#94A3B8] shadow-xs'
                    : 'bg-white text-[#14244B] shadow-xs'
                  : 'text-[#64748B] hover:text-[#14244B]'
              }`}
            >
              {dev.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <div className="space-y-0.5">
        <SectionTitleWithTip
          as="span"
          iconSize="xs"
          tip={b.subCtrlInputTip}
          className="text-[9.5px] text-[#64748B]"
        >
          {compact ? b.ctrlInput : `b. ${b.ctrlInput}`}
        </SectionTitleWithTip>
        <div ref={inputRef} className="relative">
          <button
            type="button"
            onClick={() => setInputOpen((v) => !v)}
            className={`w-full ${
              compact ? 'px-2 py-1 text-[10.5px]' : 'px-2.5 py-1.5 text-[11px]'
            } rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0EA5E9] font-semibold flex items-center justify-between gap-1.5 cursor-pointer ${
              isInputSame ? 'text-[#94A3B8]' : 'text-[#14244B]'
            }`}
          >
            <span className="truncate">{currentInputLabel}</span>
            <ChevronDown className="w-3 h-3 text-[#64748B] shrink-0" aria-hidden="true" />
          </button>

          <CardDropdownPortal
            open={inputOpen}
            anchorRef={inputRef}
            minWidth={190}
            estimatedHeight={220}
            onClose={() => setInputOpen(false)}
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
                  value={inputQuery}
                  onChange={(e) => setInputQuery(e.target.value)}
                  placeholder={b.ctrlInputSearchPh}
                  className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#0EA5E9]"
                />
              </div>
            </div>
            <div className="max-h-44 overflow-y-auto py-1">
              {filteredInputs.length === 0 ? (
                <div className="px-2.5 py-2 text-[11px] text-[#94A3B8] text-center">
                  {b.assetNoMatch}
                </div>
              ) : (
                filteredInputs.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      patchControl({
                        input: opt.value,
                        customKey:
                          opt.value === 'custom' ? control.customKey || 'E' : undefined,
                      });
                      setInputOpen(false);
                      setInputQuery('');
                    }}
                    className={`w-full px-2.5 py-1.5 text-left text-[11px] cursor-pointer ${
                      control.input === opt.value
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

        {control.device === 'keyboard' && control.input === 'custom' && (
          <input
            type="text"
            value={control.customKey ?? ''}
            onChange={(e) => patchControl({ customKey: e.target.value })}
            placeholder={b.ctrlCustomKeyPh}
            className={`w-full px-2 py-1 font-mono text-[10.5px] font-semibold bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#0EA5E9] ${
              isInputSame ? 'text-[#94A3B8]' : 'text-[#14244B]'
            }`}
          />
        )}
      </div>

      {/* Interaction Type */}
      <div className="space-y-0.5">
        <SectionTitleWithTip
          as="span"
          iconSize="xs"
          tip={b.subCtrlInteractionTip}
          className="text-[9.5px] text-[#64748B]"
        >
          {compact ? b.ctrlInteraction : `c. ${b.ctrlInteraction}`}
        </SectionTitleWithTip>
        <div className="flex flex-wrap gap-1">
          {(control.device === 'mouse' ? MOUSE_INTERACTIONS : KEYBOARD_INTERACTIONS).map(
            (itype) => (
              <button
                key={itype}
                type="button"
                onClick={() => patchControl({ interactionType: itype })}
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  control.interactionType === itype
                    ? isInteractionSame
                      ? 'bg-[#94A3B8] text-white'
                      : 'bg-[#0369A1] text-white'
                    : 'bg-white border border-[#E2E8F0] text-[#475569] hover:border-[#94A3B8]'
                }`}
              >
                {interactionLabel(itype)}
              </button>
            ),
          )}
        </div>
      </div>
    </div>
  );
}

/** 2-column Original vs New parameter comparison table (supports plain values & unified fx formulas) */
function ParametersComparisonEditor({
  lang,
  originalParams,
  newParams,
  defaultParamName,
  addLabel,
  scopedVariables = [],
  numericParameters = [],
  onOpenNewPropertyModal,
  onChange,
}: {
  lang: Language;
  originalParams: CardParameterItem[];
  newParams: CardParameterItem[];
  defaultParamName: string;
  addLabel: string;
  scopedVariables?: ScopedStateVariable[];
  numericParameters?: NumericFormulaSymbol[];
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
  onChange: (next: CardParameterItem[]) => void;
}) {
  const b = COPY[lang].studio.board;

  const updateParamAt = (idx: number, patch: Partial<CardParameterItem>) => {
    onChange(newParams.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const removeParamAt = (idx: number) => {
    onChange(newParams.filter((_, i) => i !== idx));
  };

  const addExtraParam = () => {
    onChange([
      ...newParams,
      {
        id: createParameterId(),
        name: defaultParamName,
        value: 1,
        unit: '',
        min: 0,
        max: 100,
        step: 1,
      },
    ]);
  };

  const handleReset = () => {
    onChange(originalParams.map((p) => ({ ...p })));
  };

  const rows = useMemo(() => {
    const out: {
      key: string;
      orig?: CardParameterItem;
      curr?: CardParameterItem;
      currIdx: number;
    }[] = [];
    const usedCurr = new Set<number>();

    originalParams.forEach((orig, oIdx) => {
      let cIdx = newParams.findIndex(
        (p, idx) => !usedCurr.has(idx) && (p.id === orig.id || p.name === orig.name),
      );
      if (cIdx === -1 && oIdx < newParams.length && !usedCurr.has(oIdx)) {
        cIdx = oIdx;
      }
      if (cIdx >= 0) usedCurr.add(cIdx);
      out.push({
        key: orig.id || `orig-${oIdx}`,
        orig,
        curr: cIdx >= 0 ? newParams[cIdx] : undefined,
        currIdx: cIdx,
      });
    });

    newParams.forEach((p, idx) => {
      if (!usedCurr.has(idx)) {
        out.push({ key: p.id || `new-${idx}`, orig: undefined, curr: p, currIdx: idx });
      }
    });

    return out;
  }, [newParams, originalParams]);

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <span className="text-[10px] font-semibold text-[#64748B] px-1">
          {b.outcomeBehaviorOrigCol}
        </span>
        <div className="flex items-center justify-between gap-1 px-1">
          <span className="text-[10px] font-semibold text-[#4338CA]">
            {b.outcomeBehaviorNewCol}
          </span>
          {originalParams.length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-0.5 text-[9.5px] font-medium text-[#64748B] hover:text-[#14244B] cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
              <span>{b.outcomeBehaviorResetOrig}</span>
            </button>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="px-2 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[10.5px] text-[#94A3B8]">
            {b.outcomeBehaviorNoParamsOrig}
          </div>
          <div className="px-2 py-2 rounded-lg bg-white border border-dashed border-[#CBD5E1] text-[10.5px] text-[#64748B]">
            —
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          {rows.map((row) => {
            const orig = row.orig;
            const curr = row.curr;
            const isExtra = !orig && curr;
            const isFormula = curr?.valueMode === 'formula';
            const valueUnchanged = Boolean(
              !isFormula && orig && curr && orig.value === curr.value,
            );
            const formulaEval =
              isFormula && curr
                ? evaluateNumberFormula(
                    curr.formula ?? '',
                    scopedVariables,
                    numericParameters,
                  )
                : null;

            return (
              <div key={row.key} className="space-y-1.5">
                <div className="grid grid-cols-2 gap-2 items-stretch">
                  {/* Original Column (read-only) */}
                  <div className="px-2 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-center min-w-0">
                    {orig ? (
                      <>
                        <span className="text-[10px] text-[#64748B] truncate">{orig.name}</span>
                        <span className="font-mono tabular-nums text-[11px] font-semibold text-[#475569] truncate">
                          {orig.valueMode === 'formula' && orig.formula?.trim()
                            ? `fx: ${orig.formula}`
                            : `${orig.value}${orig.unit ? ` ${orig.unit}` : ''}`}
                        </span>
                      </>
                    ) : (
                      <span className="text-[10px] text-[#94A3B8]">—</span>
                    )}
                  </div>

                  {/* New Column (editable: plain number OR unified fx formula) */}
                  <div className="px-2 py-1.5 rounded-lg bg-white border border-[#C7D2FE] flex flex-col justify-center gap-1 min-w-0">
                    {curr ? (
                      <>
                        <div className="flex items-center justify-between gap-1">
                          {isExtra ? (
                            <input
                              type="text"
                              value={curr.name}
                              onChange={(e) =>
                                updateParamAt(row.currIdx, { name: e.target.value })
                              }
                              placeholder={b.paramNamePh}
                              className="flex-1 min-w-0 px-1 py-0.5 text-[10px] font-medium text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded focus:outline-none focus:border-[#6366F1]"
                            />
                          ) : (
                            <span className="text-[10px] font-medium text-[#312E81] truncate">
                              {curr.name}
                            </span>
                          )}
                          {isExtra && (
                            <button
                              type="button"
                              onClick={() => removeParamAt(row.currIdx)}
                              aria-label={`Remove ${curr.name}`}
                              className="w-4 h-4 rounded text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-2.5 h-2.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="flex-1 min-w-0 inline-flex items-stretch">
                            <button
                              type="button"
                              onClick={() => {
                                if (isFormula) {
                                  const resolvedVal =
                                    formulaEval?.ok && typeof formulaEval.value === 'number'
                                      ? Math.round(formulaEval.value * 1000) / 1000
                                      : curr.value;
                                  updateParamAt(row.currIdx, {
                                    valueMode: 'value',
                                    value: resolvedVal,
                                  });
                                } else {
                                  updateParamAt(row.currIdx, {
                                    valueMode: 'formula',
                                    formula:
                                      curr.formula?.trim() ||
                                      (orig?.name?.trim() ? orig.name : String(curr.value)),
                                  });
                                }
                              }}
                              title={
                                lang === 'zh'
                                  ? isFormula
                                    ? '切回直接输入数值'
                                    : '使用 fx 公式'
                                  : isFormula
                                    ? 'Switch to plain number'
                                    : 'Use fx formula'
                              }
                              aria-pressed={isFormula}
                              className={`px-1 py-0.5 rounded-l border border-r-0 font-serif italic text-[10px] font-bold leading-none shrink-0 cursor-pointer transition-colors ${
                                isFormula
                                  ? 'bg-[#14244B] border-[#14244B] text-white'
                                  : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#475569] hover:text-[#14244B]'
                              }`}
                            >
                              fx
                            </button>
                            {!isFormula ? (
                              <input
                                type="number"
                                step={curr.step ?? 'any'}
                                value={Number.isFinite(curr.value) ? curr.value : 0}
                                onChange={(e) => {
                                  const v = Number(e.target.value);
                                  updateParamAt(row.currIdx, {
                                    value: Number.isFinite(v) ? v : 0,
                                  });
                                }}
                                className={`flex-1 min-w-0 px-1.5 py-0.5 font-mono tabular-nums text-[11px] font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded-r focus:outline-none focus:bg-white focus:border-[#6366F1] ${
                                  valueUnchanged ? 'text-[#94A3B8]' : 'text-[#14244B]'
                                }`}
                              />
                            ) : (
                              <span className="flex-1 min-w-0 px-1.5 py-0.5 text-right font-mono tabular-nums text-[11px] font-semibold bg-[#EEF2FF] text-[#4338CA] border border-[#C7D2FE] rounded-r truncate">
                                {formulaEval?.ok && typeof formulaEval.value === 'number'
                                  ? Math.round(formulaEval.value * 100) / 100
                                  : 'fx'}
                              </span>
                            )}
                          </div>
                          {curr.unit && (
                            <span className="text-[10px] text-[#64748B] shrink-0">
                              {curr.unit}
                            </span>
                          )}
                        </div>
                      </>
                    ) : (
                      orig && (
                        <button
                          type="button"
                          onClick={() => onChange([...newParams, { ...orig }])}
                          className="text-[10px] font-semibold text-[#4338CA] hover:underline text-left cursor-pointer"
                        >
                          + {orig.name}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {isFormula && curr && (
                  <NumericFormulaInput
                    lang={lang}
                    formula={curr.formula ?? ''}
                    formulaVariableIds={curr.formulaVariableIds}
                    scopedVariables={scopedVariables}
                    numericParameters={numericParameters}
                    unit={curr.unit}
                    onChange={(patch) =>
                      updateParamAt(row.currIdx, {
                        ...(patch.formula !== undefined ? { formula: patch.formula } : {}),
                        ...(patch.formulaVariableIds !== undefined
                          ? { formulaVariableIds: patch.formulaVariableIds }
                          : {}),
                        ...(patch.evaluatedValue !== undefined
                          ? { value: patch.evaluatedValue }
                          : {}),
                      })
                    }
                    onOpenNewPropertyModal={onOpenNewPropertyModal}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={addExtraParam}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-semibold text-[#4338CA] hover:bg-[#EEF2FF] transition-colors cursor-pointer"
      >
        <Plus className="w-3 h-3" aria-hidden="true" />
        <span>{addLabel}</span>
      </button>
    </div>
  );
}

/** Portal dropdown picker for selecting a dimension or adding another change */
function DimensionPickerDropdown<T extends string>({
  placeholder,
  value,
  options,
  variant = 'select',
  onSelect,
}: {
  placeholder: string;
  value?: T;
  options: { id: T; label: string; description: string }[];
  variant?: 'select' | 'add';
  onSelect: (id: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const current = value ? options.find((o) => o.id === value) : undefined;

  return (
    <div ref={anchorRef} className="relative flex-1 min-w-0">
      {variant === 'add' ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed border-[#A5B4FC] bg-[#EEF2FF]/60 hover:bg-[#EEF2FF] text-[11px] font-semibold text-[#4338CA] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{placeholder}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#6366F1] text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span
            className={`truncate ${
              current ? 'font-semibold text-[#14244B]' : 'text-[#94A3B8]'
            }`}
          >
            {current?.label ?? placeholder}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      )}

      <CardDropdownPortal
        open={open}
        anchorRef={anchorRef}
        minWidth={230}
        estimatedHeight={220}
        onClose={() => setOpen(false)}
      >
        <div className="p-1 space-y-0.5">
          {options.map((opt) => {
            const active = opt.id === value;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onSelect(opt.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                  active ? 'bg-[#EEF2FF]' : 'hover:bg-[#F8FAFC]'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span
                    className={`block text-[11px] font-semibold truncate ${
                      active ? 'text-[#312E81]' : 'text-[#14244B]'
                    }`}
                  >
                    {opt.label}
                  </span>
                  <span className="block text-[10px] text-[#64748B] truncate">
                    {opt.description}
                  </span>
                </span>
                {active && (
                  <Check className="w-3.5 h-3.5 text-[#4338CA] shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </CardDropdownPortal>
    </div>
  );
}

/**
 * 4-part Object Behavior editor (used by New Behavior AND Change -> Behavior -> Change Action override).
 * When `originalBehavior` is supplied (Change Action mode), unmodified original defaults render in muted gray
 * and the Action box starts empty with the original action shown as gray placeholder so it is never confusing.
 */
function ObjectFullBehaviorForm({
  lang,
  behavior,
  originalBehavior,
  scopedVariables = [],
  numericParameters = [],
  onOpenNewPropertyModal,
  onChange,
}: {
  lang: Language;
  behavior: ChallengeBehaviorConfig;
  originalBehavior?: ChallengeBehaviorConfig;
  scopedVariables?: ScopedStateVariable[];
  numericParameters?: NumericFormulaSymbol[];
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
  onChange: (next: ChallengeBehaviorConfig) => void;
}) {
  const b = COPY[lang].studio.board;
  const isEnabled = behavior.enabled !== false;
  const actionVal =
    behavior.mode === 'custom' ? (behavior.customText ?? '') : (behavior.action ?? '');

  const origActionVal = originalBehavior
    ? originalBehavior.mode === 'custom'
      ? (originalBehavior.customText ?? '').trim()
      : (originalBehavior.action ?? '').trim()
    : '';
  const origDirVal = originalBehavior?.direction?.trim() ?? '';
  const origEnabledVal = originalBehavior ? originalBehavior.enabled !== false : undefined;
  const origParamsList = originalBehavior?.parameters ?? [];

  const defaults = buildChallengeBehaviorDefaults(
    actionVal || origActionVal,
    actionVal || origActionVal,
    lang,
    behavior.direction,
  );
  const currentDir = behavior.direction?.trim() || defaults.defaultDirection;
  const currentParams =
    behavior.parameters !== undefined ? behavior.parameters : defaults.params;

  const isDirUnchanged = Boolean(
    originalBehavior &&
      currentDir.trim().toLowerCase() === origDirVal.toLowerCase() &&
      !actionVal.trim(),
  );
  const isStatusUnchanged = Boolean(
    originalBehavior && isEnabled === origEnabledVal && !actionVal.trim(),
  );
  const isParamUnchanged = originalBehavior
    ? (param: CardParameterItem) =>
        origParamsList.some(
          (op) =>
            (op.id === param.id || op.name === param.name) &&
            op.name === param.name &&
            op.value === param.value &&
            (op.unit ?? '') === (param.unit ?? ''),
        )
    : undefined;

  const actionPlaceholder = origActionVal
    ? `${b.outcomeOrigActionPlaceholderPrefix} ${origActionVal}`
    : b.behaviorActPh;

  return (
    <div className="space-y-2.5">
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
          value={actionVal}
          placeholder={actionPlaceholder}
          dimmed={!actionVal.trim()}
          onChange={(nextAction) => {
            const auto = buildChallengeBehaviorDefaults(nextAction, nextAction, lang);
            onChange({
              ...behavior,
              mode: 'template',
              action: nextAction,
              direction:
                nextAction.trim() && isDirUnchanged
                  ? auto.defaultDirection
                  : auto.defaultDirection,
              parameters: nextAction.trim()
                ? auto.params
                : origParamsList.length > 0
                  ? origParamsList.map((p) => ({ ...p }))
                  : auto.params,
            });
          }}
        />
      </div>

      {/* b. Direction */}
      <div className="space-y-1">
        <SectionTitleWithTip
          as="span"
          iconSize="xs"
          tip={b.subBehaviorDirectionTip}
          className="text-[10px] text-[#64748B]"
        >
          b. {b.behaviorDirectionLabel}
        </SectionTitleWithTip>
        <BehaviorDirectionSelect
          lang={lang}
          value={currentDir}
          dimmed={isDirUnchanged}
          onChange={(nextDir) =>
            onChange({
              ...behavior,
              mode: 'template',
              action: actionVal,
              direction: nextDir,
            })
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
          parameters={currentParams}
          isOptional
          isParamUnchanged={isParamUnchanged}
          scopedVariables={scopedVariables}
          numericParameters={numericParameters}
          onOpenNewPropertyModal={onOpenNewPropertyModal}
          onChange={(nextParams) =>
            onChange({
              ...behavior,
              parameters: nextParams,
            })
          }
        />
      </div>

      {/* d. Status (default On) */}
      <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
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
            onClick={() => onChange({ ...behavior, enabled: true })}
            className={`py-0.5 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              isEnabled
                ? isStatusUnchanged
                  ? 'bg-[#94A3B8] text-white shadow-xs'
                  : 'bg-[#6366F1] text-white shadow-xs'
                : 'text-[#64748B] hover:text-[#14244B]'
            }`}
          >
            {b.behaviorOn}
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...behavior, enabled: false })}
            className={`py-0.5 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              !isEnabled
                ? isStatusUnchanged
                  ? 'bg-[#94A3B8] text-white shadow-xs'
                  : 'bg-[#475569] text-white shadow-xs'
                : 'text-[#64748B] hover:text-[#14244B]'
            }`}
          >
            {b.behaviorOff}
          </button>
        </div>
      </div>
    </div>
  );
}

export function OutcomeBehaviorPanel({
  lang,
  node,
  nodes,
  assetItems,
  scopedVariables = [],
  numericParameters = [],
  panelMode,
  onUpdateNode,
  onUpdateNodeField,
  onOpenAssetEditor,
  onOpenNewPropertyModal,
}: OutcomeBehaviorPanelProps) {
  const b = COPY[lang].studio.board;
  const isZh = lang === 'zh';

  const [assetOpen, setAssetOpen] = useState(false);
  const [assetQuery, setAssetQuery] = useState('');
  const assetRef = useRef<HTMLDivElement | null>(null);

  const [targetPickerOpen, setTargetPickerOpen] = useState(false);
  const [targetPickerQuery, setTargetPickerQuery] = useState('');
  const targetPickerRef = useRef<HTMLDivElement | null>(null);

  const [addCardOpen, setAddCardOpen] = useState(false);
  const addCardRef = useRef<HTMLDivElement | null>(null);

  // Scope candidate cards & Character/Object assets strictly to Design Board (or enclosing Group!)
  const scopedNodes = useMemo(() => getScopedNodesForOutcome(node, nodes), [node, nodes]);
  const scopedAssets = useMemo(
    () => filterAssetsForOutcomeScope(node, nodes, assetItems, ['characters', 'objects']),
    [assetItems, node, nodes],
  );

  const changingAssetId =
    node.fields.outcomeChangingAssetId ?? node.promptInput?.outcomeChangingTargetAssetId;
  const rawChangingAsset = changingAssetId
    ? assetItems.find((a) => a.id === changingAssetId)
    : undefined;
  const changingAsset =
    panelMode === 'add'
      ? rawChangingAsset?.categoryId === 'objects'
        ? rawChangingAsset
        : undefined
      : rawChangingAsset &&
          (rawChangingAsset.categoryId === 'characters' ||
            rawChangingAsset.categoryId === 'objects')
        ? rawChangingAsset
        : undefined;

  const isCharacter = panelMode === 'change' && changingAsset?.categoryId === 'characters';
  const isObject = changingAsset?.categoryId === 'objects';

  const allowedAssetCats: AssetCategoryId[] =
    panelMode === 'add' ? ['objects'] : ['characters', 'objects'];

  const assetGroups = useMemo(() => {
    const q = assetQuery.trim().toLowerCase();
    return allowedAssetCats
      .map((cat) => {
        const label = cat === 'characters' ? b.assetCatCharacters : b.assetCatObjects;
        const matchCat = q.length > 0 && label.toLowerCase().includes(q);
        const items = scopedAssets.filter(
          (a) => a.categoryId === cat && (!q || matchCat || a.name.toLowerCase().includes(q)),
        );
        return { cat, label, items };
      })
      .filter((g) => g.items.length > 0);
  }, [allowedAssetCats, assetQuery, b.assetCatCharacters, b.assetCatObjects, scopedAssets]);

  const emptyScopedMsg =
    panelMode === 'add'
      ? node.parentId
        ? b.outcomeGroupNoScopedObjects
        : b.outcomeBoardNoScopedObjects
      : node.parentId
        ? b.outcomeGroupNoScopedAssets
        : b.outcomeBoardNoScopedAssets;

  // Available behaviors / action cards (scoped to board or enclosing Group)
  const objectBehaviors = useMemo(
    () => (isObject ? getObjectBehaviorsForAsset(changingAsset, scopedNodes, lang) : []),
    [changingAsset, isObject, lang, scopedNodes],
  );
  const objectChallengeCards = useMemo(
    () =>
      isObject
        ? getMatchingBehaviorCardsForAsset(changingAsset, scopedNodes)
        : { matching: [], others: [] },
    [changingAsset, isObject, scopedNodes],
  );
  const characterActionCards = useMemo(
    () =>
      isCharacter
        ? getMatchingBehaviorCardsForAsset(changingAsset, scopedNodes)
        : { matching: [], others: [] },
    [changingAsset, isCharacter, scopedNodes],
  );

  const rawCfg = node.fields.outcomeBehaviorChange;

  const resolvedTargetCardId =
    rawCfg?.targetCardId ??
    node.promptInput?.outcomeBehaviorCardId ??
    (isCharacter
      ? (characterActionCards.matching[0]?.id ?? characterActionCards.others[0]?.id)
      : (objectBehaviors[0]?.card.id ??
        objectChallengeCards.matching[0]?.id ??
        objectChallengeCards.others[0]?.id));

  const selectedObjOption = useMemo(() => {
    if (!isObject || objectBehaviors.length === 0) return undefined;
    if (resolvedTargetCardId && rawCfg?.targetBehaviorId) {
      const exact = objectBehaviors.find(
        (opt) =>
          opt.card.id === resolvedTargetCardId &&
          opt.behaviorId === rawCfg.targetBehaviorId,
      );
      if (exact) return exact;
    }
    if (resolvedTargetCardId) {
      const byCard = objectBehaviors.find((opt) => opt.card.id === resolvedTargetCardId);
      if (byCard) return byCard;
    }
    return objectBehaviors[0];
  }, [isObject, objectBehaviors, rawCfg?.targetBehaviorId, resolvedTargetCardId]);

  const selectedCharCard = useMemo(() => {
    if (!isCharacter) return undefined;
    const all = [...characterActionCards.matching, ...characterActionCards.others];
    if (resolvedTargetCardId) {
      const exact = all.find((c) => c.id === resolvedTargetCardId);
      if (exact) return exact;
    }
    return all[0];
  }, [
    characterActionCards.matching,
    characterActionCards.others,
    isCharacter,
    resolvedTargetCardId,
  ]);

  const cfg: OutcomeBehaviorChangeConfig = useMemo(
    () => ({
      ...(rawCfg ?? { mode: panelMode }),
      mode: panelMode,
      targetCardId: isCharacter
        ? selectedCharCard?.id
        : (selectedObjOption?.card.id ?? resolvedTargetCardId),
      targetBehaviorId: isObject && panelMode === 'change' ? selectedObjOption?.behaviorId : undefined,
    }),
    [
      isCharacter,
      isObject,
      panelMode,
      rawCfg,
      resolvedTargetCardId,
      selectedCharCard?.id,
      selectedObjOption?.behaviorId,
      selectedObjOption?.card.id,
    ],
  );

  const commitConfig = (
    next: OutcomeBehaviorChangeConfig,
    syncCard?: { cardId?: string; cardLabel?: string },
  ) => {
    // Always sync front promptInput FIRST so handleUpdateNode doesn't clear manualFields and wipe our field update!
    if (syncCard && node.promptInput) {
      onUpdateNode(node.id, {
        promptInput: {
          ...node.promptInput,
          outcomeBehaviorCardId: syncCard.cardId,
          outcomeBehaviorCardLabel: syncCard.cardLabel,
        },
      });
    }
    onUpdateNodeField(node.id, 'outcomeBehaviorChange', { ...next, mode: panelMode });
  };

  const handleSelectAsset = (asset: AssetItem) => {
    const nextIsChar = asset.categoryId === 'characters';
    const { matching, others } = getMatchingBehaviorCardsForAsset(asset, scopedNodes);
    const firstCard = matching[0] ?? others[0];
    const firstCardLabel = firstCard ? getBehaviorCardDisplayLabel(firstCard, lang) : '';

    onUpdateNodeField(node.id, 'outcomeChangingAssetId', asset.id);
    if (node.promptInput) {
      onUpdateNode(node.id, {
        promptInput: {
          ...node.promptInput,
          mode: 'template',
          outcomeCategory: panelMode === 'add' ? 'adding' : 'changing',
          ...(panelMode === 'add'
            ? { outcomeAddingKind: 'behavior' as const }
            : { outcomeChangingKind: 'behavior' as const }),
          outcomeChangingTargetAssetId: asset.id,
          outcomeChangingTargetLabel: asset.name,
          ...(panelMode === 'change'
            ? {
                outcomeBehaviorCardId: firstCard?.id,
                outcomeBehaviorCardLabel: firstCardLabel,
              }
            : {}),
        },
      });
    }

    if (panelMode === 'add') {
      const defaultAct = isZh ? '移动' : 'moves';
      const defaultDir = isZh ? '向左' : 'left';
      const auto = buildChallengeBehaviorDefaults(defaultAct, '', lang, defaultDir);
      onUpdateNodeField(node.id, 'outcomeBehaviorChange', {
        mode: 'add',
        targetCardId: firstCard?.id,
        addedBehavior: cfg.addedBehavior ?? {
          id: createChallengeBehaviorId(),
          mode: 'template',
          action: defaultAct,
          direction: defaultDir,
          parameters: auto.params,
          enabled: true,
        },
      });
    } else if (nextIsChar) {
      onUpdateNodeField(node.id, 'outcomeBehaviorChange', {
        mode: 'change',
        targetCardId: firstCard?.id,
        characterDimensions: [],
      });
    } else {
      const objBehs = getObjectBehaviorsForAsset(asset, scopedNodes, lang);
      const firstBeh = objBehs[0];
      onUpdateNodeField(node.id, 'outcomeBehaviorChange', {
        mode: 'change',
        targetCardId: firstBeh?.card.id ?? firstCard?.id,
        targetBehaviorId: firstBeh?.behaviorId,
        objectDimensions: [],
      });
    }

    setAssetOpen(false);
    setAssetQuery('');
  };

  const allObjDimensionOpts: {
    id: ObjectBehaviorDimension;
    label: string;
    description: string;
  }[] = [
    {
      id: 'action',
      label: b.outcomeBehaviorDimAction,
      description: b.outcomeBehaviorDimActionObjDesc,
    },
    {
      id: 'direction',
      label: b.outcomeBehaviorDimDirection,
      description: b.outcomeBehaviorDimDirectionDesc,
    },
    {
      id: 'parameters',
      label: b.outcomeBehaviorDimBehParams,
      description: b.outcomeBehaviorDimBehParamsDesc,
    },
    {
      id: 'status',
      label: b.outcomeBehaviorDimStatus,
      description: b.outcomeBehaviorDimStatusDesc,
    },
  ];

  const allCharDimensionOpts: {
    id: CharacterBehaviorDimension;
    label: string;
    description: string;
  }[] = [
    {
      id: 'action',
      label: b.outcomeBehaviorDimAction,
      description: b.outcomeBehaviorDimActionCharDesc,
    },
    {
      id: 'control',
      label: b.outcomeBehaviorDimControl,
      description: b.outcomeBehaviorDimControlDesc,
    },
    {
      id: 'direction',
      label: b.outcomeBehaviorDimDirection,
      description: b.outcomeBehaviorDimDirectionDesc,
    },
    {
      id: 'parameters',
      label: b.outcomeBehaviorDimActParams,
      description: b.outcomeBehaviorDimActParamsDesc,
    },
    {
      id: 'status',
      label: b.outcomeBehaviorDimStatus,
      description: b.outcomeBehaviorDimStatusDesc,
    },
  ];

  const seedObjectDimension = (
    base: OutcomeBehaviorChangeConfig,
    dim: ObjectBehaviorDimension,
    origBeh: ChallengeBehaviorConfig | undefined,
  ): OutcomeBehaviorChangeConfig => {
    const next: OutcomeBehaviorChangeConfig = { ...base };
    if (dim === 'action') {
      const origAct = origBeh?.action || (isZh ? '移动' : 'moves');
      const dir = origBeh?.direction || (isZh ? '向左' : 'left');
      const defaults = buildChallengeBehaviorDefaults(origAct, origAct, lang, dir);
      // Leave action empty so user sees original action as gray placeholder (never confusing!)
      next.overrideObjectBehavior = next.overrideObjectBehavior ?? {
        id: origBeh?.id || createChallengeBehaviorId(),
        mode: 'template',
        action: '',
        direction: dir,
        parameters: (origBeh?.parameters ?? defaults.params).map((p) => ({ ...p })),
        enabled: origBeh?.enabled !== false,
      };
    } else if (dim === 'direction') {
      next.newDirection =
        next.newDirection ?? origBeh?.direction ?? (isZh ? '向左' : 'left');
    } else if (dim === 'parameters') {
      next.newObjectParameters =
        next.newObjectParameters ??
        (origBeh?.parameters ?? []).map((p) => ({ ...p }));
    } else if (dim === 'status') {
      if (next.newStatus === undefined) {
        next.newStatus = !(origBeh?.enabled !== false);
      }
    }
    return next;
  };

  const seedCharDimension = (
    base: OutcomeBehaviorChangeConfig,
    dim: CharacterBehaviorDimension,
    origSnap: ReturnType<typeof resolveActionCardOriginalFields> | undefined,
  ): OutcomeBehaviorChangeConfig => {
    const next: OutcomeBehaviorChangeConfig = { ...base };
    const defaultCtrl: ActionControlConfig = origSnap?.control
      ? { ...origSnap.control }
      : { device: 'keyboard', input: 'Space', interactionType: 'press' };
    const defaultDir = origSnap?.direction || (isZh ? '向右' : 'right');

    if (dim === 'action') {
      // Leave action empty so original action appears as gray placeholder until user picks/types!
      next.overrideCharacterActionText = next.overrideCharacterActionText ?? '';
      next.overrideCharacterDirection = next.overrideCharacterDirection ?? defaultDir;
      next.overrideCharacterControl =
        next.overrideCharacterControl ?? { ...defaultCtrl };
      next.overrideCharacterParameters =
        next.overrideCharacterParameters ??
        (origSnap?.parameters ?? []).map((p) => ({ ...p }));
      next.overrideCharacterStatus =
        next.overrideCharacterStatus ?? (origSnap?.enabled !== false);
    } else if (dim === 'control') {
      next.newCharacterControl = next.newCharacterControl ?? { ...defaultCtrl };
    } else if (dim === 'direction') {
      next.newCharacterDirection = next.newCharacterDirection ?? defaultDir;
    } else if (dim === 'parameters') {
      next.newCharacterParameters =
        next.newCharacterParameters ??
        (origSnap?.parameters ?? []).map((p) => ({ ...p }));
    } else if (dim === 'status') {
      if (next.newCharacterStatus === undefined) {
        next.newCharacterStatus = !(origSnap?.enabled !== false);
      }
    }
    return next;
  };

  const interactionLabel = (t: ControlInteractionType) => {
    switch (t) {
      case 'press':
        return b.ctrlPressOnce;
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

  return (
    <div className="space-y-3">
      {/* 1) Target Asset Picker (Board/Group-scoped: Objects only for New Behavior, Characters & Objects for Change) */}
      <section className="flex items-center justify-between gap-2">
        <SectionTitleWithTip
          tip={b.secChangingAssetsTip}
          className="text-[11px] font-semibold text-[#334155] shrink-0"
        >
          {b.secChangingAssets}
        </SectionTitleWithTip>

        <div ref={assetRef} className="relative flex-1 min-w-0 max-w-[190px]">
          <button
            type="button"
            onClick={() => setAssetOpen((v) => !v)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#10B981] text-[11px] flex items-center justify-between gap-2 cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              {changingAsset && <AssetThumbnail asset={changingAsset} size="xs" />}
              <span
                className={`truncate ${
                  changingAsset ? 'font-semibold text-[#14244B]' : 'text-[#94A3B8]'
                }`}
              >
                {changingAsset?.name ||
                  (panelMode === 'add'
                    ? b.outcomeNewBehaviorTargetPh
                    : b.outcomeBehaviorTargetPh)}
              </span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
                assetOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          <CardDropdownPortal
            open={assetOpen}
            anchorRef={assetRef}
            width={230}
            align="right"
            estimatedHeight={260}
            onClose={() => setAssetOpen(false)}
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
                  value={assetQuery}
                  onChange={(e) => setAssetQuery(e.target.value)}
                  placeholder={b.assetSearchPh}
                  className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#10B981]"
                />
              </div>
            </div>
            <div className="max-h-48 overflow-y-auto p-1 space-y-0.5">
              {assetGroups.length === 0 ? (
                <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8] leading-snug">
                  {assetQuery.trim() ? b.assetNoMatch : emptyScopedMsg}
                </div>
              ) : (
                assetGroups.map((group) => (
                  <div key={group.cat} className="mb-1 last:mb-0 space-y-0.5">
                    <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                      {group.label}
                    </div>
                    {group.items.map((asset) => {
                      const selected = asset.id === changingAsset?.id;
                      const linkedCount = getMatchingBehaviorCardsForAsset(asset, scopedNodes)
                        .matching.length;
                      const subtitle =
                        asset.categoryId === 'characters'
                          ? isZh
                            ? `${linkedCount} 张动作卡`
                            : `${linkedCount} action card${linkedCount === 1 ? '' : 's'}`
                          : isZh
                            ? `${linkedCount} 张挑战卡`
                            : `${linkedCount} challenge card${linkedCount === 1 ? '' : 's'}`;
                      return (
                        <div
                          key={asset.id}
                          className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg transition-colors ${
                            selected ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectAsset(asset)}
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
                              <Check
                                className="w-3.5 h-3.5 text-[#2563EB] shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                          {onOpenAssetEditor && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setAssetOpen(false);
                                onOpenAssetEditor(asset.id);
                              }}
                              title={isZh ? '编辑素材' : 'Edit asset'}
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

      {/* 2) Body (Cleanly separated: New Behavior OR Change Behavior — no Add/Change toggle!) */}
      <section className="pt-2.5 border-t border-black/8 space-y-2.5">
        {!changingAsset && (
          <div className="px-2.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-[10.5px] text-[#64748B]">
            {panelMode === 'add'
              ? b.outcomeNewBehaviorTargetPh
              : b.outcomeBehaviorPickAssetFirst}
          </div>
        )}

        {/* ==================== MODE 1: NEW BEHAVIOR (Objects only) ==================== */}
        {panelMode === 'add' && isObject && (() => {
          const allChallengeCards = [
            ...objectChallengeCards.matching,
            ...objectChallengeCards.others,
          ];
          const addTargetCard =
            allChallengeCards.find((c) => c.id === cfg.targetCardId) ?? allChallengeCards[0];
          const defaultAct = isZh ? '移动' : 'moves';
          const defaultDir = isZh ? '向左' : 'left';
          const fallbackAuto = buildChallengeBehaviorDefaults(defaultAct, '', lang, defaultDir);
          const addedBeh: ChallengeBehaviorConfig = cfg.addedBehavior ?? {
            id: createChallengeBehaviorId(),
            mode: 'template',
            action: defaultAct,
            direction: defaultDir,
            parameters: fallbackAuto.params,
            enabled: true,
          };

          return (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <SectionTitleWithTip tip={b.secNewBehaviorTip}>
                  {b.outcomeNewBehaviorSectionTitle}
                </SectionTitleWithTip>
                {allChallengeCards.length > 1 && (
                  <div ref={addCardRef} className="relative min-w-0 max-w-[175px]">
                    <button
                      type="button"
                      onClick={() => setAddCardOpen((v) => !v)}
                      className="w-full px-2 py-1 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#6366F1] text-[10px] font-semibold text-[#14244B] flex items-center justify-between gap-1.5 cursor-pointer"
                    >
                      <span className="truncate">
                        {addTargetCard ? getBehaviorCardDisplayLabel(addTargetCard, lang) : '—'}
                      </span>
                      <ChevronDown className="w-3 h-3 text-[#64748B] shrink-0" aria-hidden="true" />
                    </button>
                    <CardDropdownPortal
                      open={addCardOpen}
                      anchorRef={addCardRef}
                      minWidth={210}
                      estimatedHeight={200}
                      onClose={() => setAddCardOpen(false)}
                    >
                      <div className="max-h-44 overflow-y-auto p-1 space-y-0.5">
                        {allChallengeCards.map((c) => {
                          const picked = c.id === addTargetCard?.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => {
                                commitConfig({ ...cfg, mode: 'add', targetCardId: c.id });
                                setAddCardOpen(false);
                              }}
                              className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                                picked
                                  ? 'bg-[#EEF2FF] text-[#312E81] font-semibold'
                                  : 'text-[#334155] hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <span className="truncate">
                                {getBehaviorCardDisplayLabel(c, lang)}
                              </span>
                              {picked && <Check className="w-3.5 h-3.5 text-[#4338CA] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </CardDropdownPortal>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#C7D2FE] bg-white/90 p-2.5">
                <ObjectFullBehaviorForm
                  lang={lang}
                  behavior={addedBeh}
                  scopedVariables={scopedVariables}
                  numericParameters={numericParameters}
                  onOpenNewPropertyModal={onOpenNewPropertyModal}
                  onChange={(nextBeh) =>
                    commitConfig({
                      ...cfg,
                      mode: 'add',
                      targetCardId: addTargetCard?.id,
                      addedBehavior: nextBeh,
                    })
                  }
                />
              </div>
            </div>
          );
        })()}

        {/* ==================== MODE 2A: CHANGE OBJECT BEHAVIOR ==================== */}
        {panelMode === 'change' && isObject && (() => {
          if (objectBehaviors.length === 0) {
            return (
              <div className="px-2.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-[10.5px] text-[#64748B]">
                {b.outcomeBehaviorNoChallengeHint}
              </div>
            );
          }

          const origBeh = selectedObjOption?.behavior;
          const origBehSummary = formatBehaviorSummary(origBeh, lang) || (isZh ? '行为' : 'Behavior');
          const origDir = origBeh?.direction || (isZh ? '向左' : 'left');
          const origDirMatch = getDirectionPresetMatch(origDir);
          const origParams = origBeh?.parameters ?? [];
          const origEnabled = origBeh?.enabled !== false;

          const selectedDims = cfg.objectDimensions ?? [];
          const isActionOverride = selectedDims.includes('action');
          const nonActionDims = selectedDims.filter(
            (d): d is Exclude<ObjectBehaviorDimension, 'action'> => d !== 'action',
          );
          const remainingNonActionOpts = allObjDimensionOpts.filter(
            (opt) =>
              opt.id !== 'action' &&
              !nonActionDims.includes(opt.id as Exclude<ObjectBehaviorDimension, 'action'>),
          );

          const filteredBehaviorOpts = objectBehaviors.filter((opt) => {
            const q = targetPickerQuery.trim().toLowerCase();
            if (!q) return true;
            const summary = formatBehaviorSummary(opt.behavior, lang).toLowerCase();
            const cardLbl = getBehaviorCardDisplayLabel(opt.card, lang).toLowerCase();
            return summary.includes(q) || cardLbl.includes(q);
          });
          const matchedGroup = filteredBehaviorOpts.filter((o) => o.isMatchingAsset);
          const otherGroup = filteredBehaviorOpts.filter((o) => !o.isMatchingAsset);

          return (
            <div className="space-y-2.5">
              {/* Target Behavior selector */}
              <div className="space-y-1">
                <SectionTitleWithTip
                  as="span"
                  tip={b.secTargetBehaviorTip}
                  className="text-[10px] font-medium text-[#64748B] block"
                >
                  {b.outcomeBehaviorTargetBehaviorLabel}
                </SectionTitleWithTip>
                <div ref={targetPickerRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setTargetPickerOpen((v) => !v)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#6366F1] text-[11px] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          origEnabled ? 'bg-[#6366F1]' : 'bg-[#94A3B8]'
                        }`}
                      />
                      <span className="font-semibold text-[#14244B] truncate">
                        {origBehSummary}
                      </span>
                      {selectedObjOption && (
                        <span className="text-[10px] text-[#64748B] shrink-0">
                          · {b.behaviorItemTitle} {selectedObjOption.behaviorIndex + 1}
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
                        targetPickerOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <CardDropdownPortal
                    open={targetPickerOpen}
                    anchorRef={targetPickerRef}
                    minWidth={240}
                    estimatedHeight={250}
                    onClose={() => setTargetPickerOpen(false)}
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
                          value={targetPickerQuery}
                          onChange={(e) => setTargetPickerQuery(e.target.value)}
                          placeholder={b.outcomeBehaviorCardPh}
                          className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#6366F1]"
                        />
                      </div>
                    </div>
                    <div className="max-h-48 overflow-y-auto p-1 space-y-1">
                      {[
                        { key: 'matching', label: b.outcomeBehaviorGroupMatching, items: matchedGroup },
                        { key: 'others', label: b.outcomeBehaviorGroupOthers, items: otherGroup },
                      ]
                        .filter((g) => g.items.length > 0)
                        .map((group) => (
                          <div key={group.key} className="space-y-0.5">
                            <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                              {group.label}
                            </div>
                            {group.items.map((opt) => {
                              const picked =
                                opt.card.id === selectedObjOption?.card.id &&
                                opt.behaviorId === selectedObjOption?.behaviorId;
                              const label =
                                formatBehaviorSummary(opt.behavior, lang) ||
                                `${b.behaviorItemTitle} ${opt.behaviorIndex + 1}`;
                              const statusTxt =
                                opt.behavior.enabled !== false ? b.behaviorOn : b.behaviorOff;
                              return (
                                <button
                                  key={`${opt.card.id}::${opt.behaviorId}`}
                                  type="button"
                                  onClick={() => {
                                    const nextBase: OutcomeBehaviorChangeConfig = {
                                      ...cfg,
                                      mode: 'change',
                                      targetCardId: opt.card.id,
                                      targetBehaviorId: opt.behaviorId,
                                      newDirection: opt.behavior.direction,
                                      newObjectParameters: (opt.behavior.parameters ?? []).map(
                                        (p) => ({ ...p }),
                                      ),
                                      newStatus: !(opt.behavior.enabled !== false),
                                      overrideObjectBehavior: undefined,
                                    };
                                    commitConfig(nextBase, {
                                      cardId: opt.card.id,
                                      cardLabel: label,
                                    });
                                    setTargetPickerOpen(false);
                                    setTargetPickerQuery('');
                                  }}
                                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left cursor-pointer ${
                                    picked ? 'bg-[#EEF2FF]' : 'hover:bg-[#F8FAFC]'
                                  }`}
                                >
                                  <span className="min-w-0 flex-1">
                                    <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                                      {label}
                                    </span>
                                    <span className="block text-[10px] text-[#64748B] truncate">
                                      {b.behaviorItemTitle} {opt.behaviorIndex + 1} · {statusTxt}
                                    </span>
                                  </span>
                                  {picked && (
                                    <Check className="w-3.5 h-3.5 text-[#4338CA] shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ))}
                    </div>
                  </CardDropdownPortal>
                </div>
              </div>

              {/* Dimension(s) to change */}
              <div className="space-y-2">
                <SectionTitleWithTip
                  as="span"
                  tip={b.secWhatToChangeTip}
                  className="text-[10px] font-medium text-[#64748B] block"
                >
                  {b.outcomeBehaviorWhatToChange}
                </SectionTitleWithTip>

                {selectedDims.length === 0 && (
                  <DimensionPickerDropdown<ObjectBehaviorDimension>
                    placeholder={b.outcomeBehaviorPickDimPh}
                    options={allObjDimensionOpts}
                    onSelect={(dim) => {
                      const seeded = seedObjectDimension(
                        { ...cfg, objectDimensions: [dim] },
                        dim,
                        origBeh,
                      );
                      commitConfig(seeded);
                    }}
                  />
                )}

                {/* SPECIAL CASE: Change Action -> Full 4-part override with original defaults grayed out */}
                {isActionOverride && (() => {
                  const origAct = origBeh?.action || (isZh ? '移动' : 'moves');
                  const defaultDir = origBeh?.direction || (isZh ? '向左' : 'left');
                  const fallbackAuto = buildChallengeBehaviorDefaults(
                    origAct,
                    origAct,
                    lang,
                    defaultDir,
                  );
                  const overrideBeh: ChallengeBehaviorConfig = cfg.overrideObjectBehavior ?? {
                    id: origBeh?.id || createChallengeBehaviorId(),
                    mode: 'template',
                    action: '',
                    direction: defaultDir,
                    parameters: (origBeh?.parameters ?? fallbackAuto.params).map((p) => ({
                      ...p,
                    })),
                    enabled: origBeh?.enabled !== false,
                  };

                  return (
                    <div className="rounded-xl border border-[#C7D2FE] bg-white/95 p-2.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <DimensionPickerDropdown<ObjectBehaviorDimension>
                          placeholder={b.outcomeBehaviorPickDimPh}
                          value="action"
                          options={allObjDimensionOpts}
                          onSelect={(nextDim) => {
                            const seeded = seedObjectDimension(
                              { ...cfg, objectDimensions: [nextDim] },
                              nextDim,
                              origBeh,
                            );
                            commitConfig(seeded);
                          }}
                        />
                        <span className="px-1.5 py-0.5 rounded bg-[#EEF2FF] text-[#4338CA] text-[9.5px] font-semibold whitespace-nowrap shrink-0">
                          {b.outcomeBehaviorReplacesBadge}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            commitConfig({ ...cfg, objectDimensions: [] })
                          }
                          aria-label={b.behaviorRemove}
                          className="w-6 h-6 rounded-md text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="px-2 py-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] text-[#64748B] truncate">
                        {b.outcomeBehaviorOrigCol}: {origBehSummary} ·{' '}
                        {origEnabled ? b.behaviorOn : b.behaviorOff}
                      </div>

                      <ObjectFullBehaviorForm
                        lang={lang}
                        behavior={overrideBeh}
                        originalBehavior={origBeh}
                        scopedVariables={scopedVariables}
                        numericParameters={numericParameters}
                        onOpenNewPropertyModal={onOpenNewPropertyModal}
                        onChange={(nextBeh) =>
                          commitConfig({
                            ...cfg,
                            objectDimensions: ['action'],
                            overrideObjectBehavior: nextBeh,
                          })
                        }
                      />
                    </div>
                  );
                })()}

                {/* MULTI-SELECT INDIVIDUAL DIMENSIONS (2-column Original vs New comparison) */}
                {!isActionOverride && nonActionDims.length > 0 && (
                  <div className="space-y-2">
                    {nonActionDims.map((dim) => {
                      const switchOpts = allObjDimensionOpts.filter(
                        (o) =>
                          o.id === dim ||
                          o.id === 'action' ||
                          !nonActionDims.includes(
                            o.id as Exclude<ObjectBehaviorDimension, 'action'>,
                          ),
                      );
                      return (
                        <div
                          key={dim}
                          className="rounded-xl border border-[#E2E8F0] bg-white/95 p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <DimensionPickerDropdown<ObjectBehaviorDimension>
                              placeholder={b.outcomeBehaviorPickDimPh}
                              value={dim}
                              options={switchOpts}
                              onSelect={(nextDim) => {
                                if (nextDim === 'action') {
                                  const seeded = seedObjectDimension(
                                    { ...cfg, objectDimensions: ['action'] },
                                    'action',
                                    origBeh,
                                  );
                                  commitConfig(seeded);
                                } else {
                                  const replaced = nonActionDims.map((d) =>
                                    d === dim ? nextDim : d,
                                  );
                                  const seeded = seedObjectDimension(
                                    { ...cfg, objectDimensions: replaced },
                                    nextDim,
                                    origBeh,
                                  );
                                  commitConfig(seeded);
                                }
                              }}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                commitConfig({
                                  ...cfg,
                                  objectDimensions: nonActionDims.filter((d) => d !== dim),
                                })
                              }
                              aria-label={b.behaviorRemove}
                              className="w-6 h-6 rounded-md text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>

                          {/* Direction: 2-column Original vs New */}
                          {dim === 'direction' && (
                            <div className="space-y-1">
                              <div className="grid grid-cols-2 gap-2">
                                <span className="text-[10px] font-semibold text-[#64748B] px-1">
                                  {b.outcomeBehaviorOrigCol}
                                </span>
                                <span className="text-[10px] font-semibold text-[#4338CA] px-1">
                                  {b.outcomeBehaviorNewCol}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2 items-start">
                                <div className="px-2 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-[10.5px] font-semibold text-[#475569] flex items-center gap-1.5 min-w-0">
                                  <span className="text-[#64748B] shrink-0">
                                    {renderDirIcon(
                                      origDirMatch ? origDirMatch.key : 'custom',
                                      'w-3 h-3 shrink-0',
                                    )}
                                  </span>
                                  <span className="truncate">
                                    {origDirMatch
                                      ? isZh
                                        ? origDirMatch.zh
                                        : origDirMatch.en
                                      : origDir}
                                  </span>
                                </div>
                                <BehaviorDirectionSelect
                                  lang={lang}
                                  compact
                                  dimmed={
                                    (cfg.newDirection ?? origDir).trim().toLowerCase() ===
                                    origDir.trim().toLowerCase()
                                  }
                                  value={cfg.newDirection ?? origDir}
                                  onChange={(nextDir) =>
                                    commitConfig({ ...cfg, newDirection: nextDir })
                                  }
                                />
                              </div>
                            </div>
                          )}

                          {/* Behavior Parameters: 2-column Original vs New */}
                          {dim === 'parameters' && (
                            <ParametersComparisonEditor
                              lang={lang}
                              originalParams={origParams}
                              newParams={
                                cfg.newObjectParameters ??
                                origParams.map((p) => ({ ...p }))
                              }
                              defaultParamName={isZh ? '新参数' : 'Parameter'}
                              addLabel={b.paramAdd}
                              scopedVariables={scopedVariables}
                              numericParameters={numericParameters}
                              onOpenNewPropertyModal={onOpenNewPropertyModal}
                              onChange={(nextParams) =>
                                commitConfig({ ...cfg, newObjectParameters: nextParams })
                              }
                            />
                          )}

                          {/* Status: 2-column Original vs New */}
                          {dim === 'status' && (() => {
                            const newOn = cfg.newStatus ?? !origEnabled;
                            return (
                              <div className="space-y-1">
                                <div className="grid grid-cols-2 gap-2">
                                  <span className="text-[10px] font-semibold text-[#64748B] px-1">
                                    {b.outcomeBehaviorOrigCol}
                                  </span>
                                  <span className="text-[10px] font-semibold text-[#4338CA] px-1">
                                    {b.outcomeBehaviorNewCol}
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 items-center">
                                  <div className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-1.5">
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        origEnabled ? 'bg-[#6366F1]' : 'bg-[#94A3B8]'
                                      }`}
                                    />
                                    <span className="text-[10.5px] font-semibold text-[#475569]">
                                      {origEnabled ? b.behaviorOn : b.behaviorOff}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#C7D2FE]">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        commitConfig({ ...cfg, newStatus: true })
                                      }
                                      className={`py-1 px-1.5 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                        newOn
                                          ? 'bg-[#6366F1] text-white shadow-xs'
                                          : 'text-[#64748B] hover:text-[#14244B]'
                                      }`}
                                    >
                                      {b.behaviorOn}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        commitConfig({ ...cfg, newStatus: false })
                                      }
                                      className={`py-1 px-1.5 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                        !newOn
                                          ? 'bg-[#475569] text-white shadow-xs'
                                          : 'text-[#64748B] hover:text-[#14244B]'
                                      }`}
                                    >
                                      {b.behaviorOff}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}

                    {remainingNonActionOpts.length > 0 && (
                      <DimensionPickerDropdown<ObjectBehaviorDimension>
                        variant="add"
                        placeholder={b.outcomeBehaviorAddDimBtn}
                        options={remainingNonActionOpts}
                        onSelect={(dim) => {
                          const seeded = seedObjectDimension(
                            { ...cfg, objectDimensions: [...nonActionDims, dim] },
                            dim,
                            origBeh,
                          );
                          commitConfig(seeded);
                        }}
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ==================== MODE 2B: CHANGE CHARACTER ACTION ==================== */}
        {panelMode === 'change' && isCharacter && (() => {
          const allCharCards = [
            ...characterActionCards.matching,
            ...characterActionCards.others,
          ];
          if (allCharCards.length === 0) {
            return (
              <div className="px-2.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-[10.5px] text-[#64748B]">
                {b.outcomeBehaviorNoActionHint}
              </div>
            );
          }

          const origSnap = selectedCharCard
            ? resolveActionCardOriginalFields(selectedCharCard, lang)
            : undefined;
          const origLabel = selectedCharCard
            ? getBehaviorCardDisplayLabel(selectedCharCard, lang)
            : '';

          const selectedDims = cfg.characterDimensions ?? [];
          const isActionOverride = selectedDims.includes('action');
          const nonActionDims = selectedDims.filter(
            (d): d is Exclude<CharacterBehaviorDimension, 'action'> => d !== 'action',
          );
          const remainingNonActionOpts = allCharDimensionOpts.filter(
            (opt) =>
              opt.id !== 'action' &&
              !nonActionDims.includes(opt.id as Exclude<CharacterBehaviorDimension, 'action'>),
          );

          const q = targetPickerQuery.trim().toLowerCase();
          const filterActionCards = (list: BoardNode[]) =>
            list.filter((c) => {
              if (!q) return true;
              return (
                getBehaviorCardDisplayLabel(c, lang).toLowerCase().includes(q) ||
                c.note.toLowerCase().includes(q)
              );
            });
          const matchedActGroup = filterActionCards(characterActionCards.matching);
          const otherActGroup = filterActionCards(characterActionCards.others);

          return (
            <div className="space-y-2.5">
              {/* Target Action selector */}
              <div className="space-y-1">
                <SectionTitleWithTip
                  as="span"
                  tip={b.secTargetActionTip}
                  className="text-[10px] font-medium text-[#64748B] block"
                >
                  {b.outcomeBehaviorTargetActionLabel}
                </SectionTitleWithTip>
                <div ref={targetPickerRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setTargetPickerOpen((v) => !v)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] hover:border-[#0EA5E9] text-[11px] flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="font-semibold text-[#14244B] truncate">
                        {origLabel}
                      </span>
                      {origSnap && (
                        <span className="text-[10px] font-mono text-[#64748B] shrink-0">
                          · {origSnap.keyBinding}
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
                        targetPickerOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <CardDropdownPortal
                    open={targetPickerOpen}
                    anchorRef={targetPickerRef}
                    minWidth={240}
                    estimatedHeight={250}
                    onClose={() => setTargetPickerOpen(false)}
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
                          value={targetPickerQuery}
                          onChange={(e) => setTargetPickerQuery(e.target.value)}
                          placeholder={b.outcomeBehaviorCardPh}
                          className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#0EA5E9]"
                        />
                      </div>
                    </div>
                    <div className="max-h-48 overflow-y-auto p-1 space-y-1">
                      {[
                        {
                          key: 'matching',
                          label: b.outcomeBehaviorGroupMatching,
                          items: matchedActGroup,
                        },
                        {
                          key: 'others',
                          label: b.outcomeBehaviorGroupOthers,
                          items: otherActGroup,
                        },
                      ]
                        .filter((g) => g.items.length > 0)
                        .map((group) => (
                          <div key={group.key} className="space-y-0.5">
                            <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                              {group.label}
                            </div>
                            {group.items.map((actCard) => {
                              const picked = actCard.id === selectedCharCard?.id;
                              const snap = resolveActionCardOriginalFields(actCard, lang);
                              const lbl = getBehaviorCardDisplayLabel(actCard, lang);
                              return (
                                <button
                                  key={actCard.id}
                                  type="button"
                                  onClick={() => {
                                    commitConfig(
                                      {
                                        ...cfg,
                                        mode: 'change',
                                        targetCardId: actCard.id,
                                        newCharacterControl: { ...snap.control },
                                        newCharacterDirection: snap.direction,
                                        newCharacterParameters: snap.parameters.map((p) => ({
                                          ...p,
                                        })),
                                        newCharacterStatus: !snap.enabled,
                                        overrideCharacterActionText: undefined,
                                        overrideCharacterDirection: undefined,
                                        overrideCharacterControl: undefined,
                                        overrideCharacterParameters: undefined,
                                        overrideCharacterStatus: undefined,
                                      },
                                      { cardId: actCard.id, cardLabel: lbl },
                                    );
                                    setTargetPickerOpen(false);
                                    setTargetPickerQuery('');
                                  }}
                                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left cursor-pointer ${
                                    picked ? 'bg-[#F0F9FF]' : 'hover:bg-[#F8FAFC]'
                                  }`}
                                >
                                  <span className="min-w-0 flex-1">
                                    <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                                      {lbl}
                                    </span>
                                    <span className="block text-[10px] text-[#64748B] truncate">
                                      {snap.keyBinding} ·{' '}
                                      {interactionLabel(snap.control.interactionType)}
                                    </span>
                                  </span>
                                  {picked && (
                                    <Check className="w-3.5 h-3.5 text-[#0369A1] shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ))}
                    </div>
                  </CardDropdownPortal>
                </div>
              </div>

              {/* Dimension(s) to change */}
              <div className="space-y-2">
                <SectionTitleWithTip
                  as="span"
                  tip={b.secWhatToChangeTip}
                  className="text-[10px] font-medium text-[#64748B] block"
                >
                  {b.outcomeBehaviorWhatToChange}
                </SectionTitleWithTip>

                {selectedDims.length === 0 && (
                  <DimensionPickerDropdown<CharacterBehaviorDimension>
                    placeholder={b.outcomeBehaviorPickDimPh}
                    options={allCharDimensionOpts}
                    onSelect={(dim) => {
                      const seeded = seedCharDimension(
                        { ...cfg, mode: 'change', characterDimensions: [dim] },
                        dim,
                        origSnap,
                      );
                      commitConfig(seeded);
                    }}
                  />
                )}

                {/* SPECIAL CASE: Change Action -> Full Control + Action Behavior override with unmodified original values grayed out */}
                {isActionOverride && (() => {
                  const overrideActText = cfg.overrideCharacterActionText ?? '';
                  const overrideDir =
                    cfg.overrideCharacterDirection ??
                    origSnap?.direction ??
                    (isZh ? '向右' : 'right');
                  const overrideCtrl: ActionControlConfig = cfg.overrideCharacterControl ??
                    origSnap?.control ?? {
                      device: 'keyboard',
                      input: 'Space',
                      interactionType: 'press',
                    };
                  const overrideParams =
                    cfg.overrideCharacterParameters ?? origSnap?.parameters ?? [];
                  const overrideEnabled =
                    cfg.overrideCharacterStatus ?? (origSnap?.enabled !== false);
                  const origParamsList = origSnap?.parameters ?? [];
                  const isDirUnchanged = Boolean(
                    origSnap &&
                      overrideDir.trim().toLowerCase() ===
                        origSnap.direction.trim().toLowerCase() &&
                      !overrideActText.trim(),
                  );
                  const isStatusUnchanged = Boolean(
                    origSnap && overrideEnabled === origSnap.enabled && !overrideActText.trim(),
                  );
                  const isCharParamUnchanged = (param: CardParameterItem) =>
                    origParamsList.some(
                      (op) =>
                        (op.id === param.id || op.name === param.name) &&
                        op.name === param.name &&
                        op.value === param.value &&
                        (op.unit ?? '') === (param.unit ?? ''),
                    );
                  const actionPlaceholder = origSnap?.actionText
                    ? `${b.outcomeOrigActionPlaceholderPrefix} ${origSnap.actionText}`
                    : b.actionVerbPh;

                  return (
                    <div className="rounded-xl border border-[#BAE6FD] bg-white/95 p-2.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <DimensionPickerDropdown<CharacterBehaviorDimension>
                          placeholder={b.outcomeBehaviorPickDimPh}
                          value="action"
                          options={allCharDimensionOpts}
                          onSelect={(nextDim) => {
                            const seeded = seedCharDimension(
                              { ...cfg, mode: 'change', characterDimensions: [nextDim] },
                              nextDim,
                              origSnap,
                            );
                            commitConfig(seeded);
                          }}
                        />
                        <span className="px-1.5 py-0.5 rounded bg-[#F0F9FF] text-[#0369A1] text-[9.5px] font-semibold whitespace-nowrap shrink-0">
                          {b.outcomeBehaviorReplacesBadge}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            commitConfig({ ...cfg, characterDimensions: [] })
                          }
                          aria-label={b.behaviorRemove}
                          className="w-6 h-6 rounded-md text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </div>

                      {origSnap && (
                        <div className="px-2 py-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-[10px] text-[#64748B] truncate">
                          {b.outcomeBehaviorOrigCol}: {origLabel} · {origSnap.keyBinding}
                        </div>
                      )}

                      {/* 1. Control (unmodified defaults grayed out) */}
                      <div className="space-y-1.5">
                        <SectionTitleWithTip
                          as="span"
                          iconSize="xs"
                          tip={b.secControlTip}
                          className="text-[10px] font-semibold text-[#334155]"
                        >
                          1. {b.secControl}
                        </SectionTitleWithTip>
                        <ActionControlInlineEditor
                          lang={lang}
                          control={overrideCtrl}
                          originalControl={origSnap?.control}
                          onChange={(nextCtrl) =>
                            commitConfig({
                              ...cfg,
                              mode: 'change',
                              characterDimensions: ['action'],
                              overrideCharacterControl: nextCtrl,
                            })
                          }
                        />
                      </div>

                      {/* 2. Action Behavior (a. Action, b. Direction, c. Action Parameters, d. Status) */}
                      <div className="pt-2 border-t border-black/6 space-y-2.5">
                        <SectionTitleWithTip
                          as="span"
                          iconSize="xs"
                          tip={b.secActionBehaviorTip}
                          className="text-[10px] font-semibold text-[#334155] block"
                        >
                          2. {b.secActionBehavior}
                        </SectionTitleWithTip>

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
                            value={overrideActText}
                            placeholder={actionPlaceholder}
                            dimmed={!overrideActText.trim()}
                            onChange={(nextText) => {
                              const prevKind = parseActionExecutionKind(
                                overrideActText || origSnap?.actionText || '',
                              );
                              const nextKind = parseActionExecutionKind(nextText);
                              const auto = nextText.trim()
                                ? buildActionBehaviorDefaults(nextText, nextText, lang)
                                : null;
                              const kindChanged = Boolean(auto && nextKind !== prevKind);
                              commitConfig({
                                ...cfg,
                                mode: 'change',
                                characterDimensions: ['action'],
                                overrideCharacterActionText: nextText,
                                overrideCharacterDirection:
                                  kindChanged && auto
                                    ? auto.defaultDirection
                                    : overrideDir,
                                overrideCharacterControl:
                                  kindChanged && auto
                                    ? auto.defaultControl
                                    : overrideCtrl,
                                overrideCharacterParameters:
                                  kindChanged && auto
                                    ? auto.params.map((p) => ({ ...p }))
                                    : overrideParams,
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
                            value={overrideDir}
                            dimmed={isDirUnchanged}
                            onChange={(nextDir) =>
                              commitConfig({
                                ...cfg,
                                mode: 'change',
                                characterDimensions: ['action'],
                                overrideCharacterDirection: nextDir,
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
                            parameters={overrideParams}
                            isOptional
                            isParamUnchanged={isCharParamUnchanged}
                            addLabel={b.paramActionAdd}
                            defaultParamName={b.paramActionDefaultName}
                            scopedVariables={scopedVariables}
                            numericParameters={numericParameters}
                            onOpenNewPropertyModal={onOpenNewPropertyModal}
                            onChange={(nextParams) =>
                              commitConfig({
                                ...cfg,
                                mode: 'change',
                                characterDimensions: ['action'],
                                overrideCharacterParameters: nextParams,
                              })
                            }
                          />
                        </div>

                        {/* d. Status (On / Off) */}
                        <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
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
                                commitConfig({
                                  ...cfg,
                                  mode: 'change',
                                  characterDimensions: ['action'],
                                  overrideCharacterStatus: true,
                                })
                              }
                              className={`py-0.5 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                overrideEnabled
                                  ? isStatusUnchanged
                                    ? 'bg-[#94A3B8] text-white shadow-xs'
                                    : 'bg-[#0369A1] text-white shadow-xs'
                                  : 'text-[#64748B] hover:text-[#14244B]'
                              }`}
                            >
                              {b.behaviorOn}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                commitConfig({
                                  ...cfg,
                                  mode: 'change',
                                  characterDimensions: ['action'],
                                  overrideCharacterStatus: false,
                                })
                              }
                              className={`py-0.5 px-2 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                !overrideEnabled
                                  ? isStatusUnchanged
                                    ? 'bg-[#94A3B8] text-white shadow-xs'
                                    : 'bg-[#475569] text-white shadow-xs'
                                  : 'text-[#64748B] hover:text-[#14244B]'
                              }`}
                            >
                              {b.behaviorOff}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* MULTI-SELECT INDIVIDUAL DIMENSIONS (Control / Action Parameters 2-column comparison) */}
                {!isActionOverride && nonActionDims.length > 0 && (
                  <div className="space-y-2">
                    {nonActionDims.map((dim) => {
                      const switchOpts = allCharDimensionOpts.filter(
                        (o) =>
                          o.id === dim ||
                          o.id === 'action' ||
                          !nonActionDims.includes(
                            o.id as Exclude<CharacterBehaviorDimension, 'action'>,
                          ),
                      );
                      return (
                        <div
                          key={dim}
                          className="rounded-xl border border-[#E2E8F0] bg-white/95 p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <DimensionPickerDropdown<CharacterBehaviorDimension>
                              placeholder={b.outcomeBehaviorPickDimPh}
                              value={dim}
                              options={switchOpts}
                              onSelect={(nextDim) => {
                                if (nextDim === 'action') {
                                  const seeded = seedCharDimension(
                                    { ...cfg, mode: 'change', characterDimensions: ['action'] },
                                    'action',
                                    origSnap,
                                  );
                                  commitConfig(seeded);
                                } else {
                                  const replaced = nonActionDims.map((d) =>
                                    d === dim ? nextDim : d,
                                  );
                                  const seeded = seedCharDimension(
                                    { ...cfg, mode: 'change', characterDimensions: replaced },
                                    nextDim,
                                    origSnap,
                                  );
                                  commitConfig(seeded);
                                }
                              }}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                commitConfig({
                                  ...cfg,
                                  characterDimensions: nonActionDims.filter((d) => d !== dim),
                                })
                              }
                              aria-label={b.behaviorRemove}
                              className="w-6 h-6 rounded-md text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>

                          {/* Control: 2-column Original vs New */}
                          {dim === 'control' && origSnap && (
                            <div className="space-y-1">
                              <div className="grid grid-cols-2 gap-2">
                                <span className="text-[10px] font-semibold text-[#64748B] px-1">
                                  {b.outcomeBehaviorOrigCol}
                                </span>
                                <span className="text-[10px] font-semibold text-[#0369A1] px-1">
                                  {b.outcomeBehaviorNewCol}
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-2 items-start">
                                <div className="p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                                  <div>
                                    <span className="block text-[9.5px] text-[#94A3B8]">
                                      {b.ctrlDevice}
                                    </span>
                                    <span className="text-[10.5px] font-semibold text-[#475569]">
                                      {origSnap.control.device === 'mouse'
                                        ? b.ctrlMouse
                                        : b.ctrlKeyboard}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="block text-[9.5px] text-[#94A3B8]">
                                      {b.ctrlInput}
                                    </span>
                                    <span className="inline-block px-1.5 py-0.5 rounded bg-white border border-[#CBD5E1] font-mono text-[10.5px] font-semibold text-[#334155]">
                                      {formatActionControlKey(origSnap.control)}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="block text-[9.5px] text-[#94A3B8]">
                                      {b.ctrlInteraction}
                                    </span>
                                    <span className="text-[10.5px] font-semibold text-[#475569]">
                                      {interactionLabel(origSnap.control.interactionType)}
                                    </span>
                                  </div>
                                </div>

                                <div className="p-2 rounded-lg bg-white border border-[#BAE6FD]">
                                  <ActionControlInlineEditor
                                    lang={lang}
                                    compact
                                    control={cfg.newCharacterControl ?? origSnap.control}
                                    originalControl={origSnap.control}
                                    onChange={(nextCtrl) =>
                                      commitConfig({
                                        ...cfg,
                                        newCharacterControl: nextCtrl,
                                      })
                                    }
                                  />
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Direction: 2-column Original vs New */}
                          {dim === 'direction' && origSnap && (() => {
                            const origDirPreset = getActionDirectionPresetMatch(origSnap.direction);
                            const newDirVal = cfg.newCharacterDirection ?? origSnap.direction;
                            const isSameDir =
                              newDirVal.trim().toLowerCase() ===
                              origSnap.direction.trim().toLowerCase();
                            return (
                              <div className="space-y-1">
                                <div className="grid grid-cols-2 gap-2">
                                  <span className="text-[10px] font-semibold text-[#64748B] px-1">
                                    {b.outcomeBehaviorOrigCol}
                                  </span>
                                  <span className="text-[10px] font-semibold text-[#0369A1] px-1">
                                    {b.outcomeBehaviorNewCol}
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 items-start">
                                  <div className="px-2 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-1.5 text-[10.5px] font-semibold text-[#475569]">
                                    <span className="text-[#64748B] shrink-0">
                                      {renderActionDirIcon(
                                        origDirPreset?.key ?? 'custom',
                                        'w-3 h-3 shrink-0',
                                      )}
                                    </span>
                                    <span className="truncate">{origSnap.direction}</span>
                                  </div>
                                  <ActionDirectionSelect
                                    lang={lang}
                                    compact
                                    value={newDirVal}
                                    dimmed={isSameDir}
                                    onChange={(nextDir) =>
                                      commitConfig({
                                        ...cfg,
                                        newCharacterDirection: nextDir,
                                      })
                                    }
                                  />
                                </div>
                              </div>
                            );
                          })()}

                          {/* Action Parameters: 2-column Original vs New */}
                          {dim === 'parameters' && origSnap && (
                            <ParametersComparisonEditor
                              lang={lang}
                              originalParams={origSnap.parameters}
                              newParams={
                                cfg.newCharacterParameters ??
                                origSnap.parameters.map((p) => ({ ...p }))
                              }
                              defaultParamName={b.paramActionDefaultName}
                              addLabel={b.paramActionAdd}
                              scopedVariables={scopedVariables}
                              numericParameters={numericParameters}
                              onOpenNewPropertyModal={onOpenNewPropertyModal}
                              onChange={(nextParams) =>
                                commitConfig({
                                  ...cfg,
                                  newCharacterParameters: nextParams,
                                })
                              }
                            />
                          )}

                          {/* Status: 2-column Original vs New */}
                          {dim === 'status' && origSnap && (() => {
                            const origOn = origSnap.enabled;
                            const newOn = cfg.newCharacterStatus ?? !origOn;
                            return (
                              <div className="space-y-1">
                                <div className="grid grid-cols-2 gap-2">
                                  <span className="text-[10px] font-semibold text-[#64748B] px-1">
                                    {b.outcomeBehaviorOrigCol}
                                  </span>
                                  <span className="text-[10px] font-semibold text-[#0369A1] px-1">
                                    {b.outcomeBehaviorNewCol}
                                  </span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 items-center">
                                  <div className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center gap-1.5">
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        origOn ? 'bg-[#0369A1]' : 'bg-[#94A3B8]'
                                      }`}
                                    />
                                    <span className="text-[10.5px] font-semibold text-[#475569]">
                                      {origOn ? b.behaviorOn : b.behaviorOff}
                                    </span>
                                  </div>

                                  <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#BAE6FD]">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        commitConfig({ ...cfg, newCharacterStatus: true })
                                      }
                                      className={`py-1 px-1.5 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                        newOn
                                          ? 'bg-[#0369A1] text-white shadow-xs'
                                          : 'text-[#64748B] hover:text-[#14244B]'
                                      }`}
                                    >
                                      {b.behaviorOn}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        commitConfig({ ...cfg, newCharacterStatus: false })
                                      }
                                      className={`py-1 px-1.5 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                                        !newOn
                                          ? 'bg-[#475569] text-white shadow-xs'
                                          : 'text-[#64748B] hover:text-[#14244B]'
                                      }`}
                                    >
                                      {b.behaviorOff}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}

                    {remainingNonActionOpts.length > 0 && (
                      <DimensionPickerDropdown<CharacterBehaviorDimension>
                        variant="add"
                        placeholder={b.outcomeBehaviorAddDimBtn}
                        options={remainingNonActionOpts}
                        onSelect={(dim) => {
                          const seeded = seedCharDimension(
                            {
                              ...cfg,
                              mode: 'change',
                              characterDimensions: [...nonActionDims, dim],
                            },
                            dim,
                            origSnap,
                          );
                          commitConfig(seeded);
                        }}
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}
      </section>
    </div>
  );
}
