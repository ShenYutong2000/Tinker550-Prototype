import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  CircleDot,
  Crosshair,
  Flame,
  Move,
  Pencil,
  RotateCw,
  Search,
  Shield,
  Wind,
  Zap,
} from 'lucide-react';
import { COPY, type Language } from '../../../../shared/i18n';
import {
  ACTION_BEHAVIOR_PRESETS,
  CHALLENGE_BEHAVIOR_PRESETS,
  parseActionExecutionKind,
  parseChallengeExecutionKind,
  type ActionExecutionKind,
  type ChallengeExecutionKind,
} from '../studioModel';
import { CardDropdownPortal } from './CardDropdownPortal';

export type ActionDirectionPresetKey =
  | 'upward'
  | 'downward'
  | 'left'
  | 'right'
  | 'back-and-forth'
  | 'toward-target'
  | 'in-place';

export const ACTION_DIRECTION_PRESETS: {
  key: ActionDirectionPresetKey;
  zh: string;
  en: string;
}[] = [
  { key: 'upward', zh: '向上', en: 'upward' },
  { key: 'downward', zh: '向下', en: 'downward' },
  { key: 'left', zh: '向左', en: 'left' },
  { key: 'right', zh: '向右', en: 'right' },
  { key: 'back-and-forth', zh: '来回', en: 'back and forth' },
  { key: 'toward-target', zh: '朝向目标', en: 'toward target' },
  { key: 'in-place', zh: '原地', en: 'in place' },
];

function renderActionKindIcon(
  kind: ActionExecutionKind,
  className = 'w-3.5 h-3.5 shrink-0',
) {
  switch (kind) {
    case 'jump':
      return <ArrowUp className={className} aria-hidden="true" />;
    case 'move':
      return <Move className={className} aria-hidden="true" />;
    case 'dash':
      return <Wind className={className} aria-hidden="true" />;
    case 'fire':
      return <Zap className={className} aria-hidden="true" />;
    case 'shield':
      return <Shield className={className} aria-hidden="true" />;
    case 'crouch':
      return <ArrowDown className={className} aria-hidden="true" />;
    case 'custom':
      return <Pencil className={className} aria-hidden="true" />;
  }
}

export function renderActionDirIcon(
  key: ActionDirectionPresetKey | 'custom',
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
    case 'toward-target':
      return <Crosshair className={className} aria-hidden="true" />;
    case 'in-place':
      return <CircleDot className={className} aria-hidden="true" />;
    case 'custom':
      return <Pencil className={className} aria-hidden="true" />;
  }
}

export function getActionDirectionPresetMatch(value: string) {
  const low = value.trim().toLowerCase();
  return ACTION_DIRECTION_PRESETS.find(
    (p) => low === p.zh.toLowerCase() || low === p.en.toLowerCase(),
  );
}

function renderChallengeActionIcon(
  kind: ChallengeExecutionKind,
  className = 'w-3.5 h-3.5 shrink-0',
) {
  switch (kind) {
    case 'move':
      return <Move className={className} aria-hidden="true" />;
    case 'fall':
      return <ArrowDown className={className} aria-hidden="true" />;
    case 'fly':
      return <Wind className={className} aria-hidden="true" />;
    case 'bounce':
      return <ArrowUpDown className={className} aria-hidden="true" />;
    case 'roll':
      return <RotateCw className={className} aria-hidden="true" />;
    case 'patrol':
      return <ArrowLeftRight className={className} aria-hidden="true" />;
    case 'fire':
      return <Flame className={className} aria-hidden="true" />;
    case 'still':
      return <CircleDot className={className} aria-hidden="true" />;
  }
}

/**
 * Searchable icon dropdown for Challenge Card `2. Behavior -> a. Action`
 * (and Outcome Object Behavior forms). Strictly lists only engine-backed Challenge actions.
 */
export function ChallengeActionSelect({
  lang,
  value,
  placeholder,
  dimmed = false,
  compact = false,
  onChange,
}: {
  lang: Language;
  value: string;
  placeholder?: string;
  dimmed?: boolean;
  compact?: boolean;
  onChange: (nextAction: string, matchedKind: ChallengeExecutionKind) => void;
}) {
  const b = COPY[lang].studio.board;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);

  const trimmed = value.trim();
  const matchedKind: ChallengeExecutionKind | null = trimmed
    ? parseChallengeExecutionKind(trimmed)
    : null;
  const matchedPreset = matchedKind
    ? CHALLENGE_BEHAVIOR_PRESETS.find((p) => p.kind === matchedKind)
    : undefined;

  const triggerKind: ChallengeExecutionKind = matchedPreset?.kind ?? 'move';
  const triggerLabel = !trimmed
    ? placeholder || (lang === 'zh' ? '选择动作...' : 'Select action...')
    : matchedPreset
      ? lang === 'zh'
        ? matchedPreset.zh
        : matchedPreset.en
      : trimmed;

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = CHALLENGE_BEHAVIOR_PRESETS.map((p) => ({
      kind: p.kind,
      label: lang === 'zh' ? p.zh : p.en,
      val: lang === 'zh' ? p.zh : p.en,
      zh: p.zh,
      en: p.en,
    }));
    if (!q) return list;
    return list.filter(
      (opt) =>
        opt.zh.toLowerCase().includes(q) ||
        opt.en.toLowerCase().includes(q) ||
        opt.kind.includes(q),
    );
  }, [lang, query]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`w-full ${
          compact ? 'px-2 py-1 text-[10.5px]' : 'px-2.5 py-1.5 text-[11px]'
        } rounded-lg bg-white border border-[#CBD5E1] hover:border-[#6366F1] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          dimmed || !trimmed ? 'text-[#94A3B8]' : 'text-[#14244B]'
        }`}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <span
            className={`flex items-center justify-center shrink-0 ${
              dimmed || !trimmed ? 'text-[#94A3B8]' : 'text-[#4338CA]'
            }`}
          >
            {renderChallengeActionIcon(
              triggerKind,
              compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0',
            )}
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
        estimatedHeight={260}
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
              placeholder={b.challengeActSearchPh}
              className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#6366F1]"
            />
          </div>
        </div>
        <div className="max-h-56 overflow-y-auto p-1 space-y-0.5">
          {options.length === 0 ? (
            <div className="px-2.5 py-2 text-[11px] text-[#94A3B8] text-center">
              {b.assetNoMatch}
            </div>
          ) : (
            options.map((opt) => {
              const selected = Boolean(trimmed && matchedPreset?.kind === opt.kind);
              return (
                <button
                  key={opt.kind}
                  type="button"
                  onClick={() => {
                    onChange(opt.val, opt.kind);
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
                      {renderChallengeActionIcon(opt.kind)}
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
  );
}

/**
 * Searchable icon dropdown for Action Card `a. Action` (and Outcome Character Action override).
 * Gives clear executable presets (Jump, Move, Dash, Fire, Shield, Crouch) plus Custom input.
 */
export function ActionTypeSelect({
  lang,
  value,
  placeholder,
  dimmed = false,
  compact = false,
  onChange,
}: {
  lang: Language;
  value: string;
  placeholder?: string;
  dimmed?: boolean;
  compact?: boolean;
  onChange: (nextAction: string, matchedKind: ActionExecutionKind) => void;
}) {
  const b = COPY[lang].studio.board;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const trimmed = value.trim();
  const parsedKind = trimmed ? parseActionExecutionKind(trimmed) : 'custom';
  const matchedPreset = trimmed
    ? ACTION_BEHAVIOR_PRESETS.find(
        (p) =>
          p.kind === parsedKind &&
          (trimmed.toLowerCase() === p.zh.toLowerCase() ||
            trimmed.toLowerCase() === p.en.toLowerCase() ||
            trimmed.toLowerCase() === p.kind),
      ) ??
      ACTION_BEHAVIOR_PRESETS.find((p) => p.kind === parsedKind)
    : undefined;

  const isCustomActive = customMode || (trimmed.length > 0 && !matchedPreset);
  const triggerKind: ActionExecutionKind = !trimmed
    ? 'custom'
    : isCustomActive
      ? 'custom'
      : (matchedPreset?.kind ?? 'custom');
  const triggerLabel = !trimmed
    ? placeholder || b.actionActCustom
    : isCustomActive
      ? trimmed
      : matchedPreset
        ? lang === 'zh'
          ? matchedPreset.zh
          : matchedPreset.en
        : trimmed;

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: {
      kind: ActionExecutionKind;
      label: string;
      val: string;
      isCustom?: boolean;
    }[] = [
      ...ACTION_BEHAVIOR_PRESETS.map((p) => ({
        kind: p.kind,
        label: lang === 'zh' ? p.zh : p.en,
        val: lang === 'zh' ? p.zh : p.en,
      })),
      {
        kind: 'custom',
        label: b.actionActCustom,
        val: 'custom',
        isCustom: true,
      },
    ];
    if (!q) return list;
    return list.filter((opt) => {
      const preset = ACTION_BEHAVIOR_PRESETS.find((p) => p.kind === opt.kind);
      if (preset) {
        return (
          preset.zh.toLowerCase().includes(q) ||
          preset.en.toLowerCase().includes(q) ||
          preset.kind.includes(q)
        );
      }
      return opt.label.toLowerCase().includes(q) || 'custom'.includes(q);
    });
  }, [b.actionActCustom, lang, query]);

  return (
    <div className="space-y-1.5">
      <div ref={rootRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`w-full ${
            compact ? 'px-2 py-1 text-[10.5px]' : 'px-2.5 py-1.5 text-[11px]'
          } rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0EA5E9] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            dimmed || !trimmed ? 'text-[#94A3B8]' : 'text-[#14244B]'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <span
              className={`flex items-center justify-center shrink-0 ${
                dimmed || !trimmed ? 'text-[#94A3B8]' : 'text-[#0369A1]'
              }`}
            >
              {renderActionKindIcon(
                triggerKind,
                compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0',
              )}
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
                placeholder={b.actionActSearchPh}
                className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#0EA5E9]"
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
                  : !isCustomActive && matchedPreset?.kind === opt.kind;
                return (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => {
                      if (opt.isCustom) {
                        setCustomMode(true);
                      } else {
                        setCustomMode(false);
                        onChange(opt.val, opt.kind);
                      }
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#F0F9FF] text-[#0369A1] font-semibold'
                        : 'text-[#334155] hover:bg-[#F8FAFC] font-medium'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className={`flex items-center justify-center shrink-0 ${
                          selected ? 'text-[#0369A1]' : 'text-[#64748B]'
                        }`}
                      >
                        {renderActionKindIcon(opt.kind)}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {selected && (
                      <Check className="w-3.5 h-3.5 text-[#0369A1] shrink-0" aria-hidden="true" />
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
          onChange={(e) => onChange(e.target.value, parseActionExecutionKind(e.target.value))}
          placeholder={placeholder || b.actionActCustomPh}
          className={`w-full px-2.5 py-1 text-[11px] font-medium placeholder:text-[#94A3B8] bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#0EA5E9] ${
            dimmed ? 'text-[#94A3B8]' : 'text-[#14244B]'
          }`}
        />
      )}
    </div>
  );
}

/**
 * Searchable icon dropdown for Action Card `b. Direction` (and Outcome Character Direction change).
 */
export function ActionDirectionSelect({
  lang,
  value,
  compact = false,
  dimmed = false,
  onChange,
}: {
  lang: Language;
  value: string;
  compact?: boolean;
  dimmed?: boolean;
  onChange: (nextDirection: string) => void;
}) {
  const b = COPY[lang].studio.board;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const matchedPreset = getActionDirectionPresetMatch(value);
  const isCustomActive = customMode || (!matchedPreset && value.trim().length > 0);
  const triggerIconKey: ActionDirectionPresetKey | 'custom' = isCustomActive
    ? 'custom'
    : (matchedPreset?.key ?? 'right');
  const triggerLabel = isCustomActive
    ? value.trim() || b.directionCustom
    : matchedPreset
      ? lang === 'zh'
        ? matchedPreset.zh
        : matchedPreset.en
      : value.trim() || (lang === 'zh' ? '向右' : 'right');

  const options = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: {
      key: ActionDirectionPresetKey | 'custom';
      label: string;
      val: string;
      isCustom?: boolean;
    }[] = [
      ...ACTION_DIRECTION_PRESETS.map((p) => ({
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
      const preset = ACTION_DIRECTION_PRESETS.find((p) => p.key === opt.key);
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
          } rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0EA5E9] font-semibold flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
            dimmed ? 'text-[#94A3B8]' : 'text-[#14244B]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <span
              className={`flex items-center justify-center shrink-0 ${
                dimmed ? 'text-[#94A3B8]' : 'text-[#0369A1]'
              }`}
            >
              {renderActionDirIcon(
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
                className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#0EA5E9]"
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
                        ? 'bg-[#F0F9FF] text-[#0369A1] font-semibold'
                        : 'text-[#334155] hover:bg-[#F8FAFC] font-medium'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className={`flex items-center justify-center shrink-0 ${
                          selected ? 'text-[#0369A1]' : 'text-[#64748B]'
                        }`}
                      >
                        {renderActionDirIcon(opt.key)}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {selected && (
                      <Check className="w-3.5 h-3.5 text-[#0369A1] shrink-0" aria-hidden="true" />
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
          className={`w-full px-2 py-1 text-[10.5px] font-medium placeholder:text-[#94A3B8] bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#0EA5E9] ${
            dimmed ? 'text-[#94A3B8]' : 'text-[#14244B]'
          }`}
        />
      )}
    </div>
  );
}
