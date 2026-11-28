import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Link2,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { AssetCategoryId, AssetItem } from '../asset-library/assetLibraryModel';
import {
  EVENT_CATALOG,
  createConditionClauseId,
  evaluateCustomEventHint,
  formatConditionGroupSummary,
  getAllowedSubjectCategories,
  getAllowedTargetCategories,
  getComparatorsForType,
  getDefaultComparatorForType,
  getEventSpec,
  getRecommendedEventsForNode,
  getUpstreamBoundAssetIds,
  getUpstreamPrimaryAsset,
  normalizeEventId,
  type ConditionCombinator,
  type EdgeConditionClause,
  type EdgeConditionGroup,
  type EventConditionClause,
  type EventSpec,
  type PropertyConditionClause,
  type PropertyValueMode,
} from './arrowConditionModel';
import { COPY, type Language } from '../../../shared/i18n';
import {
  evaluateNumberFormula,
  formatTimerUnitShort,
  type NumericFormulaSymbol,
  type ScopedStateVariable,
} from '../properties/stateModel';
import type { BoardEdge, BoardNode, EdgeType } from './studioModel';
import { AssetThumbnail } from '../asset-library/AssetThumbnail';

interface ArrowConditionBuilderProps {
  lang: Language;
  edge: BoardEdge;
  edgeType?: EdgeType;
  fromNode: BoardNode | undefined;
  nodes: BoardNode[];
  assetItems: AssetItem[];
  scopedVariables: ScopedStateVariable[];
  numericParameters: NumericFormulaSymbol[];
  siblingDonorEdges?: BoardEdge[];
  anchorX: number;
  anchorY: number;
  containerWidth: number;
  containerHeight: number;
  titleOverride?: string;
  onSave: (
    condition: string,
    conditionGroup: EdgeConditionGroup,
    options?: { scope?: 'single' | 'shared' },
  ) => void;
  onLinkSibling?: (donorEdgeId: string) => void;
  onStartShareBranch?: () => void;
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
  onClear: () => void;
  onClose: () => void;
}

const NUMBER_FORMULA_OPS = ['+', '-', '*', '/', '(', ')'] as const;

function formatChoiceSubjectLabel(code: string, text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return code;
  const short = trimmed.length > 16 ? `${trimmed.slice(0, 15)}…` : trimmed;
  return `${code} · ${short}`;
}

function buildDefaultEventClause(
  fromNode: BoardNode | undefined,
  nodes: BoardNode[],
  assetItems: AssetItem[],
  lang: Language,
): EventConditionClause {
  // If coming out of a Narration/Dialogue card with choices enabled, default directly to "Choice 1-A is clicked"!
  if (
    fromNode &&
    (fromNode.kind === 'narration' || fromNode.kind === 'dialogue') &&
    fromNode.fields.narrativeChoices?.enabled &&
    fromNode.fields.narrativeChoices.items.length > 0
  ) {
    const firstChoice = fromNode.fields.narrativeChoices.items[0];
    return {
      id: createConditionClauseId(),
      kind: 'event',
      subjectAssetId: firstChoice.id,
      subjectLabel: formatChoiceSubjectLabel(firstChoice.code, firstChoice.text),
      subjectKind: 'asset',
      eventId: 'is_clicked',
      targetMode: 'none',
    };
  }

  const recommended = getRecommendedEventsForNode(fromNode, nodes);
  const defaultEvent = recommended[0] ?? getEventSpec('touches')!;
  const primaryAsset = getUpstreamPrimaryAsset(fromNode, assetItems);
  const allowedCats = getAllowedSubjectCategories(defaultEvent.subjectRole);
  const fallbackAsset =
    (primaryAsset && allowedCats.includes(primaryAsset.categoryId) ? primaryAsset : undefined) ??
    assetItems.find((a) => allowedCats.includes(a.categoryId));

  const isTimerScene = defaultEvent.subjectRole === 'timer_scene';
  let defaultTargetAsset: AssetItem | undefined;
  if (defaultEvent.targetMode === 'required') {
    const allowedTargetCats = getAllowedTargetCategories(defaultEvent.targetRole);
    defaultTargetAsset =
      assetItems.find(
        (a) =>
          allowedTargetCats.includes(a.categoryId) &&
          a.id !== fallbackAsset?.id &&
          a.categoryId !== fallbackAsset?.categoryId,
      ) ??
      assetItems.find(
        (a) => allowedTargetCats.includes(a.categoryId) && a.id !== fallbackAsset?.id,
      );
  }

  return {
    id: createConditionClauseId(),
    kind: 'event',
    subjectAssetId: fallbackAsset?.id ?? (isTimerScene ? 'timer' : undefined),
    subjectLabel:
      fallbackAsset?.name ??
      (isTimerScene
        ? lang === 'zh'
          ? '倒计时'
          : 'Timer'
        : lang === 'zh'
          ? '角色'
          : 'Character'),
    subjectKind: fallbackAsset ? 'asset' : isTimerScene ? 'scene' : 'custom',
    eventId: defaultEvent.id,
    targetMode: defaultEvent.targetMode,
    targetId: defaultTargetAsset?.id,
    targetLabel: defaultTargetAsset?.name,
    targetKind: defaultTargetAsset ? 'asset' : undefined,
  };
}

function buildDefaultPropertyClause(
  fromNode: BoardNode | undefined,
  scopedVariables: ScopedStateVariable[],
): PropertyConditionClause {
  const boundIds = getUpstreamBoundAssetIds(fromNode);
  const prioritized =
    scopedVariables.find((v) => v.assetId && boundIds.has(v.assetId)) ?? scopedVariables[0];

  if (!prioritized) {
    return {
      id: createConditionClauseId(),
      kind: 'property',
      propertyId: '',
      propertyType: 'number',
      comparator: '>=',
      valueMode: 'literal',
      literalValue: '1',
    };
  }

  const t = prioritized.variable.type;
  const timerDefaultLiteral =
    (prioritized.variable.timerDirection ?? 'down') === 'down'
      ? String(
          prioritized.variable.hasTimerEnding &&
            typeof prioritized.variable.timerEndingValue === 'number'
            ? prioritized.variable.timerEndingValue
            : 0,
        )
      : String(
          prioritized.variable.hasTimerEnding &&
            typeof prioritized.variable.timerEndingValue === 'number'
            ? prioritized.variable.timerEndingValue
            : Number(prioritized.variable.initialValue) || 0,
        );
  return {
    id: createConditionClauseId(),
    kind: 'property',
    propertyId: prioritized.variable.id,
    propertyType: t,
    comparator: getDefaultComparatorForType(t),
    valueMode: 'literal',
    literalValue:
      t === 'number'
        ? String(Number(prioritized.variable.initialValue) || 0)
        : t === 'timer'
          ? timerDefaultLiteral
          : t === 'choice'
            ? prioritized.variable.options?.[0] ?? String(prioritized.variable.initialValue ?? '')
            : t === 'text'
              ? String(prioritized.variable.initialValue ?? '')
              : '',
    formulaExpression:
      t === 'number' || t === 'timer' ? prioritized.fullKey : undefined,
  };
}

// ---------------------------------------------------------------------------
// Viewport-Fixed Portal Dropdown (Never Clipped by Overflow Containers)
// ---------------------------------------------------------------------------

interface FloatingDropdownPortalProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  width: number;
  estimatedHeight?: number;
  onClose: () => void;
  children: ReactNode;
}

function FloatingDropdownPortal({
  open,
  anchorRef,
  width,
  estimatedHeight = 320,
  onClose,
  children,
}: FloatingDropdownPortalProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; maxH: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }

    const updatePosition = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 8;
      const gap = 4;

      const clampedWidth = Math.min(width, vw - margin * 2);
      const left = Math.max(margin, Math.min(vw - clampedWidth - margin, rect.left));

      const spaceBelow = vh - rect.bottom - margin - gap;
      const spaceAbove = rect.top - margin - gap;
      const openUpward = spaceBelow < Math.min(240, estimatedHeight) && spaceAbove > spaceBelow;

      if (openUpward) {
        const maxH = Math.max(160, Math.min(estimatedHeight, spaceAbove));
        const actualH = menuRef.current
          ? Math.min(maxH, menuRef.current.offsetHeight || maxH)
          : maxH;
        const top = Math.max(margin, rect.top - gap - actualH);
        setPos({ left, top, maxH });
      } else {
        const maxH = Math.max(160, Math.min(estimatedHeight, spaceBelow));
        const top = Math.min(vh - margin - 120, rect.bottom + gap);
        setPos({ left, top, maxH });
      }
    };

    updatePosition();
    const raf = requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [anchorRef, estimatedHeight, open, width]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      onClose();
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [anchorRef, onClose, open]);

  if (!open || !pos) return null;

  return createPortal(
    <div
      ref={menuRef}
      data-board-overlay="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        left: `${Math.round(pos.left)}px`,
        top: `${Math.round(pos.top)}px`,
        width: `${Math.min(width, window.innerWidth - 16)}px`,
        maxHeight: `${Math.round(pos.maxH)}px`,
      }}
      className="z-[9999] bg-white rounded-xl border border-[#CBD5E1] shadow-[0_18px_42px_rgba(15,23,42,0.24)] flex flex-col overflow-hidden"
    >
      {children}
    </div>,
    document.body,
  );
}

// ---------------------------------------------------------------------------
// Compact Inline Searchable Picker Popover
// ---------------------------------------------------------------------------

interface InlineSubjectPickerProps {
  lang: Language;
  clause: EventConditionClause;
  spec: EventSpec | undefined;
  fromNode?: BoardNode;
  nodes?: BoardNode[];
  assetItems: AssetItem[];
  onChange: (patch: Partial<EventConditionClause>) => void;
}

function InlineSubjectPicker({
  lang,
  clause,
  spec,
  fromNode,
  nodes = [],
  assetItems,
  onChange,
}: InlineSubjectPickerProps) {
  const ec = COPY[lang].studio.board.edgeCond;
  const b = COPY[lang].studio.board;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
    else setQuery('');
  }, [open]);

  const role = spec?.subjectRole ?? 'char_item';
  const allowedCategories = getAllowedSubjectCategories(role);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: {
      key: string;
      id?: string;
      label: string;
      kind: 'asset' | 'scene';
      groupLabel: string;
      asset?: AssetItem;
    }[] = [];

    const catLabel = (cat: AssetCategoryId) => {
      if (cat === 'characters') return b.assetCatCharacters;
      if (cat === 'objects') return b.assetCatObjects;
      if (cat === 'backgrounds') return b.assetCatBackgrounds;
      if (cat === 'interface') return b.assetCatInterface;
      return b.assetCatEffects;
    };

    if (role === 'timer_scene') {
      const timerLabel = lang === 'zh' ? '倒计时' : 'Timer';
      if (!q || timerLabel.toLowerCase().includes(q) || 'timer'.includes(q)) {
        list.push({
          key: 'scene:timer',
          id: 'timer',
          label: timerLabel,
          kind: 'scene',
          groupLabel: lang === 'zh' ? '时间 / 场景' : 'Timer / Scene',
        });
      }
    }

    // Surface Narration / Dialogue choices (1-A, 1-B...) when event supports UI subjects (e.g. is_clicked)
    if (role === 'char_item_ui') {
      const choiceNodesOrdered = [
        ...(fromNode ? [fromNode] : []),
        ...nodes.filter((n) => !fromNode || n.id !== fromNode.id),
      ];
      for (const cn of choiceNodesOrdered) {
        if (cn.kind !== 'narration' && cn.kind !== 'dialogue') continue;
        const nChoices = cn.fields.narrativeChoices;
        if (!nChoices?.enabled || nChoices.items.length === 0) continue;
        for (const ch of nChoices.items) {
          const lbl = formatChoiceSubjectLabel(ch.code, ch.text);
          if (
            q &&
            !ch.code.toLowerCase().includes(q) &&
            !ch.text.toLowerCase().includes(q) &&
            !lbl.toLowerCase().includes(q)
          ) {
            continue;
          }
          list.push({
            key: `choice:${ch.id}`,
            id: ch.id,
            label: lbl,
            kind: 'asset',
            groupLabel: lang === 'zh' ? '选项 Choices' : 'Choices',
          });
        }
      }
    }

    for (const a of assetItems) {
      if (!allowedCategories.includes(a.categoryId)) continue;
      if (q && !a.name.toLowerCase().includes(q)) continue;
      list.push({
        key: `asset:${a.id}`,
        id: a.id,
        label: a.name,
        kind: 'asset',
        groupLabel: catLabel(a.categoryId),
        asset: a,
      });
    }

    return list;
  }, [allowedCategories, assetItems, b, fromNode, lang, nodes, query, role]);

  const selectedSubjectAsset = useMemo(
    () =>
      clause.subjectAssetId
        ? assetItems.find((a) => a.id === clause.subjectAssetId)
        : undefined,
    [assetItems, clause.subjectAssetId],
  );

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-7 px-2 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0284C7] text-[11px] font-semibold text-[#14244B] inline-flex items-center gap-1.5 cursor-pointer max-w-[152px] whitespace-nowrap"
      >
        {selectedSubjectAsset && <AssetThumbnail asset={selectedSubjectAsset} size="xs" />}
        <span className="truncate">{clause.subjectLabel || ec.subjectPick}</span>
        <ChevronDown className="w-3 h-3 text-[#64748B] shrink-0" aria-hidden="true" />
      </button>

      <FloatingDropdownPortal
        open={open}
        anchorRef={rootRef}
        width={240}
        estimatedHeight={280}
        onClose={() => setOpen(false)}
      >
        <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
          <div className="relative">
            <Search className="w-3 h-3 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query.trim()) {
                  onChange({
                    subjectAssetId: undefined,
                    subjectLabel: query.trim(),
                    subjectKind: 'custom',
                  });
                  setOpen(false);
                }
              }}
              placeholder={ec.subjectSearchPh}
              className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#0284C7]"
            />
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-1">
          {candidates.map((item) => {
            const selected =
              (item.id && clause.subjectAssetId === item.id) ||
              (!clause.subjectAssetId && clause.subjectLabel === item.label);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  onChange({
                    subjectAssetId: item.id,
                    subjectLabel: item.label,
                    subjectKind: item.kind,
                  });
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                  selected
                    ? 'bg-[#F0F9FF] text-[#0369A1] font-semibold'
                    : 'text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  {item.asset && <AssetThumbnail asset={item.asset} size="md" />}
                  <span className="truncate">{item.label}</span>
                </span>
                <span className="text-[10px] text-[#94A3B8] shrink-0">{item.groupLabel}</span>
              </button>
            );
          })}
          {query.trim() && (
            <button
              type="button"
              onClick={() => {
                onChange({
                  subjectAssetId: undefined,
                  subjectLabel: query.trim(),
                  subjectKind: 'custom',
                });
                setOpen(false);
              }}
              className="w-full px-2.5 py-1.5 text-left text-[11px] text-[#0369A1] font-semibold hover:bg-[#F0F9FF] border-t border-[#F1F5F9] cursor-pointer truncate"
            >
              + “{query.trim()}”
            </button>
          )}
          {candidates.length === 0 && !query.trim() && (
            <div className="px-3 py-2.5 text-[11px] text-[#94A3B8] text-center">
              {ec.noMatchingTarget}
            </div>
          )}
        </div>
      </FloatingDropdownPortal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Searchable Event Picker (Top 3 Recommended + 4 Categorized Groups + Custom)
// ---------------------------------------------------------------------------

interface InlineEventPickerProps {
  lang: Language;
  clause: EventConditionClause;
  fromNode: BoardNode | undefined;
  nodes: BoardNode[];
  onSelectEvent: (spec: EventSpec | null, customText?: string) => void;
}

function InlineEventPicker({
  lang,
  clause,
  fromNode,
  nodes,
  onSelectEvent,
}: InlineEventPickerProps) {
  const ec = COPY[lang].studio.board.edgeCond;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [hoveredSpec, setHoveredSpec] = useState<EventSpec | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
    else {
      setQuery('');
      setHoveredSpec(null);
    }
  }, [open]);

  const currentSpec = clause.eventId === 'custom' ? null : getEventSpec(clause.eventId);
  const currentEventId = currentSpec?.id ?? clause.eventId;
  const currentLabel =
    clause.eventId === 'custom'
      ? clause.customEventText || ec.eventPick
      : currentSpec
        ? lang === 'zh'
          ? currentSpec.verbZh
          : currentSpec.verbEn
        : ec.eventPick;

  const recommended = useMemo(
    () => getRecommendedEventsForNode(fromNode, nodes),
    [fromNode, nodes],
  );
  const customHint = useMemo(
    () => (query.trim() ? evaluateCustomEventHint(query, lang) : null),
    [lang, query],
  );

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EVENT_CATALOG.filter((spec) => {
      if (!q) return true;
      return (
        spec.labelEn.toLowerCase().includes(q) ||
        spec.labelZh.toLowerCase().includes(q) ||
        spec.verbEn.toLowerCase().includes(q) ||
        spec.verbZh.toLowerCase().includes(q) ||
        spec.descEn.toLowerCase().includes(q) ||
        spec.descZh.toLowerCase().includes(q) ||
        spec.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [query]);

  const activePreviewSpec = hoveredSpec ?? currentSpec ?? filteredEvents[0] ?? null;

  const trimmedQuery = query.trim();

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-7 px-2.5 rounded-lg bg-[#F0F9FF] border border-[#7DD3FC] hover:border-[#0284C7] text-[11px] font-bold text-[#0369A1] inline-flex items-center gap-1 cursor-pointer max-w-[170px] whitespace-nowrap"
      >
        <Zap className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span className="truncate">{currentLabel}</span>
        <ChevronDown className="w-3 h-3 shrink-0" aria-hidden="true" />
      </button>

      <FloatingDropdownPortal
        open={open}
        anchorRef={rootRef}
        width={332}
        estimatedHeight={410}
        onClose={() => setOpen(false)}
      >
        <div className="p-2 border-b border-[#F1F5F9] space-y-1.5 shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && trimmedQuery) {
                  onSelectEvent(null, trimmedQuery);
                  setOpen(false);
                }
              }}
              placeholder={ec.eventSearchPh}
              className="w-full pl-7 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-[#0284C7]"
            />
          </div>

          {customHint && (
            <div
              className={`flex items-start gap-1.5 px-2 py-1 rounded-md text-[10.5px] leading-snug ${
                customHint.tone === 'warn'
                  ? 'bg-[#FFFBEB] text-[#B45309]'
                  : 'bg-[#F0F9FF] text-[#0369A1]'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{customHint.text}</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-1.5 space-y-2">
          {/* Top 3 Recommendations based on upstream Action */}
          {!trimmedQuery && recommended.length > 0 && (
            <div className="px-2 pb-1.5 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-1 px-1 pb-1 text-[10px] font-semibold text-[#0369A1]">
                <Sparkles className="w-3 h-3 text-[#F59E0B]" aria-hidden="true" />
                <span>{ec.recommendedTag}</span>
              </div>
              <div className="space-y-0.5">
                {recommended.map((spec) => {
                  const isSelected = currentEventId === spec.id;
                  return (
                    <button
                      key={`rec-${spec.id}`}
                      type="button"
                      onMouseEnter={() => setHoveredSpec(spec)}
                      onFocus={() => setHoveredSpec(spec)}
                      onClick={() => {
                        onSelectEvent(spec);
                        setOpen(false);
                      }}
                      className={`w-full px-2 py-1 rounded-lg text-left text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-[#E0F2FE] text-[#14244B] font-bold'
                          : 'bg-[#F8FAFC] hover:bg-[#F0F9FF] text-[#14244B] font-medium'
                      }`}
                    >
                      <span className="truncate">
                        {lang === 'zh' ? spec.labelZh : spec.labelEn}
                      </span>
                      <span className="text-[9.5px] font-mono text-[#64748B] shrink-0">
                        {spec.targetMode === 'optional'
                          ? 'A (→ B)'
                          : spec.targetMode === 'none'
                            ? 'A'
                            : 'A → B'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Flat List of All 7 Core Events (No categories) */}
          {filteredEvents.length > 0 && (
            <div className="px-1.5 space-y-0.5">
              {filteredEvents.map((spec) => {
                const isSelected = currentEventId === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onMouseEnter={() => setHoveredSpec(spec)}
                    onFocus={() => setHoveredSpec(spec)}
                    onClick={() => {
                      onSelectEvent(spec);
                      setOpen(false);
                    }}
                    className={`w-full px-2 py-1.5 rounded-md text-left text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-[#EFF6FF] text-[#0369A1] font-semibold'
                        : 'text-[#334155] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <span className="truncate">
                      {lang === 'zh' ? spec.labelZh : spec.labelEn}
                    </span>
                    <span className="text-[9.5px] font-mono text-[#94A3B8] shrink-0">
                      {spec.targetMode === 'optional'
                        ? 'A (→ B)'
                        : spec.targetMode === 'none'
                          ? 'A'
                          : 'A → B'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Custom Event Option */}
          {trimmedQuery && (
            <div className="px-1.5 pt-1 border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={() => {
                  onSelectEvent(null, trimmedQuery);
                  setOpen(false);
                }}
                className="w-full px-2 py-1.5 rounded-lg text-left text-[11px] font-semibold text-[#0369A1] bg-[#F0F9FF] hover:bg-[#E0F2FE] cursor-pointer truncate"
              >
                + {ec.useCustomEvent}: “{trimmedQuery}”
              </button>
            </div>
          )}
        </div>

        {/* Live Hover Explanation Footer (Always visible, never clipped) */}
        {activePreviewSpec && (
          <div className="px-3 py-2 bg-[#14244B] text-white border-t border-[#1E3468] shrink-0 space-y-0.5">
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-[#7DD3FC]">
              <span className="truncate">
                {lang === 'zh' ? activePreviewSpec.labelZh : activePreviewSpec.labelEn}
              </span>
              <span className="font-mono text-[9.5px] text-[#93C5FD] shrink-0">
                {activePreviewSpec.targetMode === 'optional'
                  ? 'A (→ B)'
                  : activePreviewSpec.targetMode === 'none'
                    ? 'A'
                    : 'A → B'}
              </span>
            </div>
            <p className="text-[11px] text-[#E2E8F0] leading-snug">
              {lang === 'zh' ? activePreviewSpec.descZh : activePreviewSpec.descEn}
            </p>
          </div>
        )}
      </FloatingDropdownPortal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Target B Picker (Handles Required ●, Dashed Optional ○, Distance + Target B)
// ---------------------------------------------------------------------------

interface InlineTargetPickerProps {
  lang: Language;
  clause: EventConditionClause;
  spec: EventSpec | undefined;
  assetItems: AssetItem[];
  onChange: (patch: Partial<EventConditionClause>) => void;
}

function InlineTargetPicker({
  lang,
  clause,
  spec,
  assetItems,
  onChange,
}: InlineTargetPickerProps) {
  const ec = COPY[lang].studio.board.edgeCond;
  const b = COPY[lang].studio.board;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
    else setQuery('');
  }, [open]);

  const isOptional = spec?.targetMode === 'optional';
  const targetRole = spec?.targetRole ?? 'char_item';

  const candidates = useMemo(() => {
    if (!spec || spec.targetMode === 'none') return [];
    const q = query.trim().toLowerCase();
    const list: {
      key: string;
      id: string;
      label: string;
      kind: 'asset';
      groupLabel: string;
      asset: AssetItem;
    }[] = [];

    const allowedCats = getAllowedTargetCategories(targetRole);
    for (const a of assetItems) {
      if (!allowedCats.includes(a.categoryId)) continue;
      if (q && !a.name.toLowerCase().includes(q)) continue;
      list.push({
        key: `asset:${a.id}`,
        id: a.id,
        label: a.name,
        kind: 'asset',
        groupLabel:
          a.categoryId === 'characters'
            ? b.assetCatCharacters
            : a.categoryId === 'objects'
              ? b.assetCatObjects
              : b.assetCatInterface,
        asset: a,
      });
    }
    return list;
  }, [assetItems, b, query, spec, targetRole]);

  const selectedTargetAsset = useMemo(
    () =>
      clause.targetId
        ? assetItems.find((a) => a.id === clause.targetId)
        : undefined,
    [assetItems, clause.targetId],
  );

  if (!spec || spec.targetMode === 'none') return null;

  const hasTarget = Boolean(clause.targetLabel?.trim());

  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap">
      <div ref={rootRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className={`h-7 px-2 rounded-lg text-[11px] inline-flex items-center gap-1.5 cursor-pointer max-w-[158px] whitespace-nowrap transition-colors ${
            isOptional && !hasTarget
              ? 'bg-[#F8FAFC] border border-dashed border-[#94A3B8] hover:border-[#0284C7] text-[#64748B] hover:text-[#0369A1] font-medium'
              : 'bg-white border border-[#CBD5E1] hover:border-[#0284C7] text-[#14244B] font-semibold'
          }`}
        >
          {hasTarget && selectedTargetAsset && (
            <AssetThumbnail asset={selectedTargetAsset} size="xs" />
          )}
          <span className="truncate">
            {hasTarget
              ? clause.targetLabel
              : isOptional
                ? ec.targetOptionalAny
                : ec.targetRequired}
          </span>
          <ChevronDown className="w-3 h-3 text-[#64748B] shrink-0" aria-hidden="true" />
        </button>

        <FloatingDropdownPortal
          open={open}
          anchorRef={rootRef}
          width={240}
          estimatedHeight={280}
          onClose={() => setOpen(false)}
        >
          <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
            <div className="relative">
              <Search className="w-3 h-3 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && query.trim()) {
                    onChange({
                      targetId: undefined,
                      targetLabel: query.trim(),
                      targetKind: 'custom',
                    });
                    setOpen(false);
                  }
                }}
                placeholder={ec.targetSearchPh}
                className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#0284C7]"
              />
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain py-1">
            {isOptional && (
              <button
                type="button"
                onClick={() => {
                  onChange({ targetId: undefined, targetLabel: undefined, targetKind: undefined });
                  setOpen(false);
                }}
                className={`w-full px-2.5 py-1.5 text-left text-[11px] border-b border-[#F1F5F9] flex items-center justify-between cursor-pointer ${
                  !hasTarget
                    ? 'bg-[#F0F9FF] text-[#0369A1] font-semibold'
                    : 'text-[#64748B] hover:bg-[#F8FAFC]'
                }`}
              >
                <span>{ec.targetResetAny}</span>
                {!hasTarget && <Check className="w-3 h-3 text-[#0284C7]" />}
              </button>
            )}

            {candidates.map((item) => {
              const selected = clause.targetId === item.id && clause.targetLabel === item.label;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    onChange({
                      targetId: item.id,
                      targetLabel: item.label,
                      targetKind: item.kind,
                    });
                    setOpen(false);
                  }}
                  className={`w-full px-2.5 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                    selected
                      ? 'bg-[#F0F9FF] text-[#0369A1] font-semibold'
                      : 'text-[#334155] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <AssetThumbnail asset={item.asset} size="md" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="text-[10px] text-[#94A3B8] shrink-0">{item.groupLabel}</span>
                </button>
              );
            })}

            {query.trim() && (
              <button
                type="button"
                onClick={() => {
                  onChange({
                    targetId: undefined,
                    targetLabel: query.trim(),
                    targetKind: 'custom',
                  });
                  setOpen(false);
                }}
                className="w-full px-2.5 py-1.5 text-left text-[11px] font-semibold text-[#0369A1] hover:bg-[#F0F9FF] border-t border-[#F1F5F9] cursor-pointer truncate"
              >
                + “{query.trim()}”
              </button>
            )}

            {candidates.length === 0 && !query.trim() && (
              <div className="px-3 py-2.5 text-[11px] text-[#94A3B8] text-center">
                {ec.noMatchingTarget}
              </div>
            )}
          </div>
        </FloatingDropdownPortal>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Category 2: Searchable Categorized Property Picker (Prioritizes Upstream Asset)
// ---------------------------------------------------------------------------

interface InlinePropertyPickerProps {
  lang: Language;
  selectedId: string;
  fromNode: BoardNode | undefined;
  scopedVariables: ScopedStateVariable[];
  filterType?: ScopedStateVariable['variable']['type'];
  placeholder?: string;
  onSelect: (entry: ScopedStateVariable) => void;
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
}

function InlinePropertyPicker({
  lang,
  selectedId,
  fromNode,
  scopedVariables,
  filterType,
  placeholder,
  onSelect,
  onOpenNewPropertyModal,
}: InlinePropertyPickerProps) {
  const ec = COPY[lang].studio.board.edgeCond;
  const s = COPY[lang].studio.states;
  const b = COPY[lang].studio.board;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
    else setQuery('');
  }, [open]);

  const boundIds = useMemo(() => getUpstreamBoundAssetIds(fromNode), [fromNode]);
  const selected = scopedVariables.find((v) => v.variable.id === selectedId);

  const typeLabel = (t: ScopedStateVariable['variable']['type']) => {
    if (t === 'number') return s.typeNumber;
    if (t === 'timer') return s.typeTimer;
    if (t === 'boolean') return s.typeBoolean;
    if (t === 'choice') return s.typeChoice;
    return s.typeText;
  };

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = filterType
      ? scopedVariables.filter((v) =>
          filterType === 'number' || filterType === 'timer'
            ? v.variable.type === 'number' || v.variable.type === 'timer'
            : v.variable.type === filterType,
        )
      : scopedVariables;

    const matchesQuery = (v: ScopedStateVariable) =>
      !q ||
      v.fullKey.toLowerCase().includes(q) ||
      v.variable.name.toLowerCase().includes(q);

    const out: { key: string; label: string; items: ScopedStateVariable[] }[] = [];

    const upstreamItems = pool.filter(
      (v) => v.assetId && boundIds.has(v.assetId) && matchesQuery(v),
    );
    if (upstreamItems.length > 0) {
      out.push({ key: 'upstream', label: ec.propUpstreamGroup, items: upstreamItems });
    }

    const globalItems = pool.filter((v) => v.scope === 'global' && matchesQuery(v));
    if (globalItems.length > 0) {
      out.push({ key: 'global', label: s.groupGlobal, items: globalItems });
    }

    const containerGroups = new Map<string, { label: string; items: ScopedStateVariable[] }>();
    for (const v of pool) {
      if (v.scope !== 'group') continue;
      if (!matchesQuery(v)) continue;
      const gKey = v.groupDefId ?? v.groupId ?? 'group';
      const grp = containerGroups.get(gKey) ?? {
        label: v.groupName || s.groupGroups,
        items: [],
      };
      grp.items.push(v);
      containerGroups.set(gKey, grp);
    }
    containerGroups.forEach((grp, id) => {
      out.push({ key: `group-${id}`, label: `${s.groupGroups} · ${grp.label}`, items: grp.items });
    });

    // Group remaining asset properties by individual asset so "Cat", "Log" show clearly
    const assetGroups = new Map<string, { label: string; items: ScopedStateVariable[] }>();
    for (const v of pool) {
      if (v.scope !== 'asset' || !v.assetId) continue;
      if (boundIds.has(v.assetId)) continue;
      if (!matchesQuery(v)) continue;
      const grp = assetGroups.get(v.assetId) ?? {
        label: v.assetName || s.groupCharacters,
        items: [],
      };
      grp.items.push(v);
      assetGroups.set(v.assetId, grp);
    }
    assetGroups.forEach((grp, id) => {
      out.push({ key: `asset-${id}`, label: grp.label, items: grp.items });
    });

    return out;
  }, [boundIds, ec.propUpstreamGroup, filterType, query, s, scopedVariables]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="h-7 px-2 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0284C7] text-[11px] font-semibold text-[#14244B] inline-flex items-center gap-1 cursor-pointer max-w-[164px] whitespace-nowrap"
      >
        <span className="truncate">{selected ? selected.fullKey : placeholder || ec.propPick}</span>
        {selected && !filterType && (
          <span className="text-[9.5px] font-normal text-[#64748B] shrink-0">
            · {typeLabel(selected.variable.type)}
          </span>
        )}
        <ChevronDown className="w-3 h-3 text-[#64748B] shrink-0" aria-hidden="true" />
      </button>

      <FloatingDropdownPortal
        open={open}
        anchorRef={rootRef}
        width={268}
        estimatedHeight={290}
        onClose={() => setOpen(false)}
      >
        <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
          <div className="relative">
            <Search className="w-3 h-3 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={b.propSearchPh}
              className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:border-[#0284C7]"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1 space-y-0.5">
          {groups.length === 0 ? (
            <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8]">
              {filterType ? ec.noMatchingProp : ec.propNone}
            </div>
          ) : (
            groups.map((grp) => (
              <div key={grp.key} className="mb-1 last:mb-0 space-y-0.5">
                <div className="px-2 pt-1 pb-0.5 text-[10px] font-semibold text-[#64748B]">
                  {grp.label}
                </div>
                {grp.items.map((entry) => {
                  const isSelected = entry.variable.id === selectedId;
                  return (
                    <button
                      key={entry.variable.id}
                      type="button"
                      onClick={() => {
                        onSelect(entry);
                        setOpen(false);
                      }}
                      className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#F0F7FF] text-[#14244B] font-semibold'
                          : 'text-[#334155] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className="truncate flex-1">{entry.fullKey}</span>
                      <span className="text-[10px] text-[#94A3B8] shrink-0">
                        {typeLabel(entry.variable.type)}
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {onOpenNewPropertyModal && (
          <div className="border-t border-[#E2E8F0] p-1 bg-[#F8FAFC] shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenNewPropertyModal((entry) => {
                  const matchesFilter =
                    !filterType ||
                    (filterType === 'number' || filterType === 'timer'
                      ? entry.variable.type === 'number' || entry.variable.type === 'timer'
                      : entry.variable.type === filterType);
                  if (matchesFilter) {
                    onSelect(entry);
                  }
                });
              }}
              className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'zh' ? '新增属性' : 'New Property'}</span>
            </button>
          </div>
        )}
      </FloatingDropdownPortal>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Floating Arrow Condition Builder
// ---------------------------------------------------------------------------

export function ArrowConditionBuilder({
  lang,
  edge,
  edgeType = 'flow',
  fromNode,
  nodes,
  assetItems,
  scopedVariables,
  numericParameters,
  siblingDonorEdges = [],
  anchorX,
  anchorY,
  containerWidth,
  containerHeight,
  titleOverride,
  onSave,
  onLinkSibling,
  onStartShareBranch,
  onOpenNewPropertyModal,
  onClear,
  onClose,
}: ArrowConditionBuilderProps) {
  const t = COPY[lang].studio.board;
  const ec = t.edgeCond;

  const canInheritSibling = edgeType === 'flow' && siblingDonorEdges.length > 0 && Boolean(onLinkSibling);
  const matchingSharedDonor = edge.sharedConditionId
    ? siblingDonorEdges.find((d) => d.sharedConditionId === edge.sharedConditionId)
    : undefined;
  const [inheritChecked, setInheritChecked] = useState<boolean>(
    () => Boolean(edge.sharedConditionId && matchingSharedDonor),
  );
  const [selectedDonorId, setSelectedDonorId] = useState<string>(
    () => matchingSharedDonor?.id ?? siblingDonorEdges[0]?.id ?? '',
  );

  const [group, setGroup] = useState<EdgeConditionGroup>(() => {
    if (edge.conditionGroup && edge.conditionGroup.clauses.length > 0) {
      return {
        combinator: edge.conditionGroup.combinator,
        clauses: edge.conditionGroup.clauses.map((c) =>
          c.kind === 'event' && c.eventId !== 'custom'
            ? { ...c, eventId: normalizeEventId(c.eventId) }
            : { ...c },
        ),
      };
    }
    return {
      combinator: 'AND',
      clauses: [buildDefaultEventClause(fromNode, nodes, assetItems, lang)],
    };
  });

  const updateClause = (id: string, next: EdgeConditionClause) => {
    setGroup((prev) => ({
      ...prev,
      clauses: prev.clauses.map((c) => (c.id === id ? next : c)),
    }));
  };

  const removeClause = (id: string) => {
    setGroup((prev) => {
      const remaining = prev.clauses.filter((c) => c.id !== id);
      if (remaining.length === 0) {
        return {
          ...prev,
          clauses: [buildDefaultEventClause(fromNode, nodes, assetItems, lang)],
        };
      }
      return { ...prev, clauses: remaining };
    });
  };

  const switchCategory = (clause: EdgeConditionClause, nextCat: 'event' | 'property') => {
    if (clause.kind === nextCat) return;
    if (nextCat === 'event') {
      const fresh = buildDefaultEventClause(fromNode, nodes, assetItems, lang);
      updateClause(clause.id, { ...fresh, id: clause.id });
    } else {
      const fresh = buildDefaultPropertyClause(fromNode, scopedVariables);
      updateClause(clause.id, { ...fresh, id: clause.id });
    }
  };

  const toggleCombinator = () => {
    setGroup((prev) => ({
      ...prev,
      combinator: prev.combinator === 'AND' ? 'OR' : 'AND',
    }));
  };

  const setCombinator = (combinator: ConditionCombinator) => {
    setGroup((prev) => ({ ...prev, combinator }));
  };

  const handleAddClause = () => {
    setGroup((prev) => ({
      ...prev,
      clauses: [...prev.clauses, buildDefaultEventClause(fromNode, nodes, assetItems, lang)],
    }));
  };

  const summaryPreview = useMemo(
    () => formatConditionGroupSummary(group, scopedVariables, lang),
    [group, lang, scopedVariables],
  );

  // Clamp floating popover inside container bounds
  const popW = Math.min(540, Math.max(320, containerWidth - 24));
  const left = Math.max(12, Math.min(containerWidth - popW - 12, Math.round(anchorX - popW / 2)));
  const top = Math.max(12, Math.min(containerHeight - 280, Math.round(anchorY - 36)));

  const hasSavedCondition = Boolean(edge.condition?.trim() || edge.conditionGroup?.clauses.length);

  return (
    <div
      data-board-overlay="true"
      style={{ left: `${left}px`, top: `${top}px`, width: `${popW}px` }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="absolute z-[60] bg-white rounded-2xl border border-[#CBD5E1] shadow-[0_20px_48px_rgba(20,36,75,0.22)] flex flex-col overflow-visible"
    >
      {/* Header */}
      <div className="px-3 py-2 border-b border-[#E2E8F0] flex items-center justify-between gap-2 bg-[#F8FAFC] rounded-t-2xl">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-display text-xs font-bold text-[#14244B] whitespace-nowrap">
            {titleOverride || ec.headerTitle}
          </span>
          {group.clauses.length > 1 && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#E2E8F0]/70">
              {(['AND', 'OR'] as const).map((comb) => (
                <button
                  key={comb}
                  type="button"
                  onClick={() => setCombinator(comb)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    group.combinator === comb
                      ? 'bg-[#14244B] text-white'
                      : 'text-[#475569] hover:text-[#14244B]'
                  }`}
                >
                  {comb}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {edgeType === 'flow' && hasSavedCondition && onStartShareBranch && (
            <button
              type="button"
              onClick={onStartShareBranch}
              title={t.menuShareBranchBtn}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-[#0369A1] bg-[#F0F9FF] hover:bg-[#E0F2FE] border border-[#BAE6FD] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" aria-hidden="true" />
              <span>{t.menuShareBranchShort}</span>
            </button>
          )}
          {hasSavedCondition && (
            <button
              type="button"
              onClick={onClear}
              className="px-2 py-1 rounded-md text-[11px] font-semibold text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer whitespace-nowrap"
            >
              {t.clearCondition}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-6 h-6 rounded-md text-[#64748B] hover:text-[#14244B] hover:bg-[#E2E8F0]/60 flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Optional Sibling Condition Inheritance Checkbox (Unchecked by Default) */}
      {canInheritSibling && (
        <div className="px-3 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC]/70 space-y-1.5">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={inheritChecked}
              onChange={(e) => {
                const next = e.target.checked;
                setInheritChecked(next);
                if (next && !selectedDonorId && siblingDonorEdges[0]) {
                  setSelectedDonorId(siblingDonorEdges[0].id);
                }
              }}
              className="w-3.5 h-3.5 rounded border-[#94A3B8] text-[#0284C7] focus:ring-[#0284C7] cursor-pointer"
            />
            <span className="text-[11px] font-semibold text-[#14244B]">
              {ec.inheritToggleLabel}
            </span>
          </label>

          {inheritChecked && (
            <div className="pl-5 space-y-1">
              <div className="text-[10px] font-medium text-[#64748B]">
                {ec.inheritPickPrompt}
              </div>
              <div className="space-y-1 max-h-[120px] overflow-y-auto">
                {siblingDonorEdges.map((donor) => {
                  const targetNode = nodes.find((n) => n.id === donor.toId);
                  const targetLabel =
                    targetNode?.note.trim() ||
                    targetNode?.title.trim() ||
                    targetNode?.kind ||
                    donor.toId;
                  const isPicked = selectedDonorId === donor.id;
                  return (
                    <button
                      key={donor.id}
                      type="button"
                      onClick={() => setSelectedDonorId(donor.id)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center gap-2 transition-colors cursor-pointer ${
                        isPicked
                          ? 'bg-[#E0F2FE] border-[#38BDF8] text-[#0369A1] font-semibold'
                          : 'bg-white border-[#E2E8F0] hover:border-[#94A3B8] text-[#334155]'
                      }`}
                    >
                      <Link2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate flex-1">
                        → {targetLabel}: {donor.condition}
                      </span>
                      {isPicked && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-[#64748B] leading-snug">
                {ec.inheritActiveNote}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Clause Rows (hidden while inheriting sibling condition directly) */}
      {!inheritChecked && (
        <div className="p-2.5 space-y-2 max-h-[340px] overflow-y-auto overscroll-contain">
          {group.clauses.map((clause, index) => (
          <div key={clause.id} className="space-y-1.5">
            {index > 0 && (
              <div className="flex items-center gap-2 px-1">
                <div className="h-px flex-1 bg-[#E2E8F0]" />
                <button
                  type="button"
                  onClick={toggleCombinator}
                  className="px-2 py-0.5 rounded-md bg-[#EFF6FF] hover:bg-[#DBEAFE] border border-[#BFDBFE] text-[10px] font-bold text-[#14244B] cursor-pointer whitespace-nowrap"
                >
                  {group.combinator === 'OR' ? ec.combineOr : ec.combineAnd}
                </button>
                <div className="h-px flex-1 bg-[#E2E8F0]" />
              </div>
            )}

            <div className="p-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]/80 space-y-2">
              {/* Top Category Switch + Delete Clause */}
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center p-0.5 rounded-lg bg-[#E2E8F0]/65">
                  <button
                    type="button"
                    onClick={() => switchCategory(clause, 'event')}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      clause.kind === 'event'
                        ? 'bg-white text-[#0369A1] shadow-2xs'
                        : 'text-[#64748B] hover:text-[#14244B]'
                    }`}
                  >
                    <Zap className="w-3 h-3" aria-hidden="true" />
                    <span>{ec.catEvent}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchCategory(clause, 'property')}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      clause.kind === 'property'
                        ? 'bg-white text-[#047857] shadow-2xs'
                        : 'text-[#64748B] hover:text-[#14244B]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                    <span>{ec.catProperty}</span>
                  </button>
                </div>

                {group.clauses.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeClause(clause.id)}
                    aria-label="Remove condition"
                    className="w-6 h-6 rounded-md text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Category 1: Inline Event Block Row */}
              {clause.kind === 'event' && (
                <EventClauseRow
                  lang={lang}
                  clause={clause}
                  fromNode={fromNode}
                  nodes={nodes}
                  assetItems={assetItems}
                  onUpdate={(next) => updateClause(clause.id, next)}
                />
              )}

              {/* Category 2: Inline Property Condition Block Row */}
              {clause.kind === 'property' && (
                <PropertyClauseRow
                  lang={lang}
                  clause={clause}
                  fromNode={fromNode}
                  scopedVariables={scopedVariables}
                  numericParameters={numericParameters}
                  onOpenNewPropertyModal={onOpenNewPropertyModal}
                  onUpdate={(next) => updateClause(clause.id, next)}
                />
              )}
            </div>
          </div>
        ))}
        </div>
      )}

      {/* Footer: Add Clause + Preview Summary + Save */}
      <div className="px-3 py-2 border-t border-[#E2E8F0] bg-[#F8FAFC] rounded-b-2xl flex items-center justify-between gap-2">
        {!inheritChecked ? (
          <button
            type="button"
            onClick={handleAddClause}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[#0369A1] hover:bg-[#E0F2FE] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{ec.addClause}</span>
          </button>
        ) : (
          <span className="text-[10.5px] font-medium text-[#0369A1] truncate">
            {ec.inheritToggleLabel}
          </span>
        )}

        <div className="min-w-0 flex-1 text-right">
          {!inheritChecked && summaryPreview && (
            <span className="text-[10.5px] font-medium text-[#64748B] truncate block">
              if {summaryPreview}
            </span>
          )}
        </div>

        {inheritChecked ? (
          <button
            type="button"
            onClick={() => {
              if (!selectedDonorId || !onLinkSibling) return;
              onLinkSibling(selectedDonorId);
            }}
            disabled={!selectedDonorId || !onLinkSibling}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedDonorId && onLinkSibling
                ? 'bg-[#0284C7] hover:bg-[#0369A1] text-white cursor-pointer'
                : 'bg-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{ec.inheritSaveBtn}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (!summaryPreview) return;
              const detachedFromShared = Boolean(edge.sharedConditionId && !inheritChecked);
              onSave(
                summaryPreview,
                group,
                detachedFromShared ? { scope: 'single' } : undefined,
              );
            }}
            disabled={!summaryPreview}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              summaryPreview
                ? 'bg-[#14244B] hover:bg-[#1E3468] text-white cursor-pointer'
                : 'bg-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
            }`}
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.saveCondition}</span>
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Extracted Event & Property Row Renderers
// ---------------------------------------------------------------------------

function EventClauseRow({
  lang,
  clause,
  fromNode,
  nodes,
  assetItems,
  onUpdate,
}: {
  lang: Language;
  clause: EventConditionClause;
  fromNode: BoardNode | undefined;
  nodes: BoardNode[];
  assetItems: AssetItem[];
  onUpdate: (next: EventConditionClause) => void;
}) {
  const spec = clause.eventId === 'custom' ? undefined : getEventSpec(clause.eventId);

  const handleSelectEvent = (nextSpec: EventSpec | null, customText?: string) => {
    if (!nextSpec) {
      onUpdate({
        ...clause,
        eventId: 'custom',
        customEventText: customText ?? '',
        targetMode: 'none',
        targetId: undefined,
        targetLabel: undefined,
        targetKind: undefined,
        distance: undefined,
      });
      return;
    }

    // Reconcile Subject A when switching between entity events and timer_scene / char_only
    const allowedSubjectCats = getAllowedSubjectCategories(nextSpec.subjectRole);
    const currentSubjAsset = clause.subjectAssetId
      ? assetItems.find((a) => a.id === clause.subjectAssetId)
      : undefined;

    let nextSubjectAssetId = clause.subjectAssetId;
    let nextSubjectLabel = clause.subjectLabel;
    let nextSubjectKind = clause.subjectKind;

    const needsSubjectReplacement =
      nextSpec.subjectRole === 'timer_scene'
        ? currentSubjAsset
          ? !allowedSubjectCats.includes(currentSubjAsset.categoryId)
          : clause.subjectKind !== 'scene'
        : currentSubjAsset
          ? !allowedSubjectCats.includes(currentSubjAsset.categoryId)
          : clause.subjectKind === 'scene';

    if (needsSubjectReplacement) {
      const primaryAsset = getUpstreamPrimaryAsset(fromNode, assetItems);
      const replacement =
        (primaryAsset && allowedSubjectCats.includes(primaryAsset.categoryId)
          ? primaryAsset
          : undefined) ??
        assetItems.find((a) => allowedSubjectCats.includes(a.categoryId));

      if (nextSpec.subjectRole === 'timer_scene') {
        nextSubjectAssetId = replacement?.id ?? 'timer';
        nextSubjectLabel = replacement?.name ?? (lang === 'zh' ? '倒计时' : 'Timer');
        nextSubjectKind = replacement ? 'asset' : 'scene';
      } else {
        nextSubjectAssetId = replacement?.id;
        nextSubjectLabel = replacement?.name ?? (lang === 'zh' ? '角色' : 'Character');
        nextSubjectKind = replacement ? 'asset' : 'custom';
      }
    }

    const keepTarget =
      nextSpec.targetMode !== 'none' &&
      nextSpec.targetRole === spec?.targetRole &&
      Boolean(clause.targetId);

    let autoTarget: AssetItem | undefined;
    if (!keepTarget && nextSpec.targetMode === 'required') {
      const allowedTargetCats = getAllowedTargetCategories(nextSpec.targetRole);
      const subjAsset = nextSubjectAssetId
        ? assetItems.find((a) => a.id === nextSubjectAssetId)
        : undefined;
      autoTarget =
        assetItems.find(
          (a) =>
            allowedTargetCats.includes(a.categoryId) &&
            a.id !== nextSubjectAssetId &&
            a.categoryId !== subjAsset?.categoryId,
        ) ??
        assetItems.find(
          (a) => allowedTargetCats.includes(a.categoryId) && a.id !== nextSubjectAssetId,
        );
    }

    onUpdate({
      ...clause,
      subjectAssetId: nextSubjectAssetId,
      subjectLabel: nextSubjectLabel,
      subjectKind: nextSubjectKind,
      eventId: nextSpec.id,
      customEventText: undefined,
      targetMode: nextSpec.targetMode,
      targetId: keepTarget ? clause.targetId : autoTarget?.id,
      targetLabel: keepTarget ? clause.targetLabel : autoTarget?.name,
      targetKind: keepTarget ? clause.targetKind : autoTarget ? 'asset' : undefined,
      distance: undefined,
    });
  };

  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <InlineSubjectPicker
        lang={lang}
        clause={clause}
        spec={spec}
        fromNode={fromNode}
        nodes={nodes}
        assetItems={assetItems}
        onChange={(patch) => onUpdate({ ...clause, ...patch })}
      />

      <InlineEventPicker
        lang={lang}
        clause={clause}
        fromNode={fromNode}
        nodes={nodes}
        onSelectEvent={handleSelectEvent}
      />

      <InlineTargetPicker
        lang={lang}
        clause={clause}
        spec={spec}
        assetItems={assetItems}
        onChange={(patch) => onUpdate({ ...clause, ...patch })}
      />
    </div>
  );
}

function ArrowConditionFormulaEditor({
  lang,
  clause,
  scopedVariables,
  numericParameters,
  onOpenNewPropertyModal,
  onUpdate,
}: {
  lang: Language;
  clause: PropertyConditionClause;
  scopedVariables: ScopedStateVariable[];
  numericParameters: NumericFormulaSymbol[];
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
  onUpdate: (patch: Partial<PropertyConditionClause>) => void;
}) {
  const b = COPY[lang].studio.board;
  const s = COPY[lang].studio.states;
  const [varsOpen, setVarsOpen] = useState(false);
  const [varQuery, setVarQuery] = useState('');
  const [fxOpen, setFxOpen] = useState(false);

  const varsBtnRef = useRef<HTMLButtonElement | null>(null);
  const varSearchRef = useRef<HTMLInputElement | null>(null);
  const fxBtnRef = useRef<HTMLButtonElement | null>(null);
  const formulaInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (varsOpen) {
      requestAnimationFrame(() => varSearchRef.current?.focus());
    } else {
      setVarQuery('');
    }
  }, [varsOpen]);

  const eligibleVariables = useMemo(
    () =>
      scopedVariables.filter(
        (v) => v.variable.type === 'number' || v.variable.type === 'timer',
      ),
    [scopedVariables],
  );

  // Selected variable/parameter keys (step 1); fall back to tokens already present in formulaExpression
  const selectedKeys = useMemo(() => {
    if (clause.formulaVariableIds && clause.formulaVariableIds.length > 0) {
      return clause.formulaVariableIds;
    }
    const expr = (clause.formulaExpression ?? '').toLowerCase();
    if (!expr) return [];
    const found: string[] = [];
    for (const v of eligibleVariables) {
      if (expr.includes(v.fullKey.toLowerCase()) && !found.includes(v.fullKey)) {
        found.push(v.fullKey);
      }
    }
    for (const p of numericParameters) {
      if (expr.includes(p.key.toLowerCase()) && !found.includes(p.key)) {
        found.push(p.key);
      }
    }
    return found;
  }, [clause.formulaExpression, clause.formulaVariableIds, eligibleVariables, numericParameters]);

  const groupedOptions = useMemo(() => {
    const q = varQuery.trim().toLowerCase();
    const defs: {
      key: string;
      label: string;
      items: { key: string; label: string; badge: string }[];
    }[] = [
      { key: 'global', label: s.groupGlobal, items: [] },
      { key: 'group', label: s.groupGroups, items: [] },
      { key: 'characters', label: s.groupCharacters, items: [] },
      { key: 'objects', label: s.groupObjects, items: [] },
      { key: 'backgrounds', label: s.groupBackgrounds, items: [] },
      { key: 'params', label: b.propFormulaParamsGroup, items: [] },
    ];

    for (const entry of eligibleVariables) {
      const targetKey =
        entry.scope === 'global'
          ? 'global'
          : entry.scope === 'group'
            ? 'group'
            : entry.assetCategoryId ?? 'objects';
      const group = defs.find((d) => d.key === targetKey);
      if (!group) continue;
      if (
        q &&
        !group.label.toLowerCase().includes(q) &&
        !entry.fullKey.toLowerCase().includes(q) &&
        !entry.variable.name.toLowerCase().includes(q)
      ) {
        continue;
      }
      group.items.push({
        key: entry.fullKey,
        label: entry.fullKey,
        badge: entry.variable.type === 'timer' ? s.typeTimer : s.typeNumber,
      });
    }

    const paramsGroup = defs.find((d) => d.key === 'params')!;
    for (const p of numericParameters) {
      if (
        q &&
        !paramsGroup.label.toLowerCase().includes(q) &&
        !p.key.toLowerCase().includes(q)
      ) {
        continue;
      }
      paramsGroup.items.push({
        key: p.key,
        label: p.key,
        badge: String(p.value),
      });
    }

    return defs.filter((g) => g.items.length > 0);
  }, [b.propFormulaParamsGroup, eligibleVariables, numericParameters, s, varQuery]);

  const toggleSelectedKey = (key: string) => {
    const exists = selectedKeys.includes(key);
    const nextKeys = exists
      ? selectedKeys.filter((k) => k !== key)
      : [...selectedKeys, key];
    const currentFormula = (clause.formulaExpression ?? '').trim();
    if (!exists && !currentFormula) {
      onUpdate({ formulaVariableIds: nextKeys, formulaExpression: key });
    } else {
      onUpdate({ formulaVariableIds: nextKeys });
    }
  };

  const insertToken = (token: string) => {
    const input = formulaInputRef.current;
    const raw = clause.formulaExpression ?? '';
    if (
      input &&
      typeof input.selectionStart === 'number' &&
      typeof input.selectionEnd === 'number'
    ) {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const before = raw.slice(0, start);
      const after = raw.slice(end);
      const padLeft = before.length > 0 && !/\s$/.test(before) ? ' ' : '';
      const padRight = after.length > 0 && !/^\s/.test(after) ? ' ' : '';
      const nextExpr = `${before}${padLeft}${token}${padRight}${after}`;
      onUpdate({ formulaExpression: nextExpr });
      requestAnimationFrame(() => {
        const nextPos = before.length + padLeft.length + token.length + padRight.length;
        input.focus();
        input.setSelectionRange(nextPos, nextPos);
      });
      return;
    }
    const trimmedEnd = raw.trimEnd();
    onUpdate({ formulaExpression: trimmedEnd ? `${trimmedEnd} ${token}` : token });
  };

  const evalResult = evaluateNumberFormula(
    clause.formulaExpression ?? '',
    scopedVariables,
    numericParameters,
  );

  return (
    <div className="p-2 rounded-lg bg-white border border-[#E2E8F0] space-y-2">
      {/* Step 1: Searchable Multi-Select Property & Parameter Picker */}
      <div className="space-y-1">
        <span className="text-[10px] font-medium text-[#64748B] block">
          {b.propFormulaSelectVars}
        </span>

        <button
          ref={varsBtnRef}
          type="button"
          onClick={() => setVarsOpen((v) => !v)}
          className="w-full px-2 py-1 rounded-md bg-white border border-[#CBD5E1] hover:border-[#94A3B8] text-[11px] flex items-center justify-between gap-1.5 cursor-pointer"
        >
          <span
            className={`truncate ${
              selectedKeys.length > 0
                ? 'font-semibold text-[#14244B]'
                : 'text-[#94A3B8]'
            }`}
          >
            {selectedKeys.length > 0
              ? `${selectedKeys.length} ${lang === 'zh' ? '项已勾选' : 'selected'}`
              : b.propFormulaSelectVarsPh}
          </span>
          <ChevronDown
            className={`w-3 h-3 text-[#64748B] shrink-0 transition-transform ${
              varsOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        <FloatingDropdownPortal
          open={varsOpen}
          anchorRef={varsBtnRef}
          width={280}
          estimatedHeight={240}
          onClose={() => setVarsOpen(false)}
        >
          <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
            <div className="relative">
              <Search
                className="w-3 h-3 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={varSearchRef}
                type="text"
                value={varQuery}
                onChange={(e) => setVarQuery(e.target.value)}
                placeholder={b.propFormulaSearchVarsPh}
                className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#4E9AE3]"
              />
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1 space-y-0.5">
            {groupedOptions.length === 0 ? (
              <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8]">
                {b.assetNoMatch}
              </div>
            ) : (
              groupedOptions.map((grp) => (
                <div key={grp.key} className="mb-1 last:mb-0 space-y-0.5">
                  <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                    {grp.label}
                  </div>
                  {grp.items.map((item) => {
                    const checked = selectedKeys.includes(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleSelectedKey(item.key)}
                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                          checked ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold font-mono text-[#14244B] truncate">
                            {item.label}
                          </span>
                          <span className="block text-[10px] text-[#64748B] truncate">
                            {item.badge}
                          </span>
                        </span>
                        {checked && (
                          <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
          {onOpenNewPropertyModal && (
            <div className="border-t border-[#E2E8F0] p-1 bg-[#F8FAFC] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setVarsOpen(false);
                  onOpenNewPropertyModal((entry) => {
                    if (
                      (entry.variable.type === 'number' || entry.variable.type === 'timer') &&
                      !selectedKeys.includes(entry.fullKey)
                    ) {
                      toggleSelectedKey(entry.fullKey);
                    }
                  });
                }}
                className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-white transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{lang === 'zh' ? '新增属性' : 'New Property'}</span>
              </button>
            </div>
          )}
        </FloatingDropdownPortal>

        {/* Checked variables/parameters chips (click chip to insert into formula) */}
        {selectedKeys.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {selectedKeys.map((key) => (
              <span
                key={key}
                className="inline-flex items-center rounded bg-[#F8FAFC] border border-[#CBD5E1] text-[10px] font-mono text-[#14244B] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => insertToken(key)}
                  title={lang === 'zh' ? '点击插入公式' : 'Click to insert'}
                  className="px-1.5 py-0.5 hover:bg-[#EFF6FF] hover:text-[#2563EB] transition-colors cursor-pointer"
                >
                  {key}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSelectedKey(key)}
                  aria-label={`Remove ${key}`}
                  className="px-1 py-0.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Step 2: Formula Input with left `fx` operator menu */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-medium text-[#64748B]">
            {b.propFormulaWriteExpr}
          </span>
          <span
            className={`text-[10px] font-mono tabular-nums ${
              evalResult.ok ? 'text-[#047857]' : 'text-[#B91C1C]'
            }`}
          >
            {evalResult.ok ? `= ${evalResult.value}` : b.propFormulaInvalid}
          </span>
        </div>

        <div className="relative flex items-stretch">
          <button
            ref={fxBtnRef}
            type="button"
            onClick={() => setFxOpen((v) => !v)}
            title={b.propFormulaOps}
            className={`px-2 py-1 rounded-l-md border border-r-0 text-[11px] font-serif italic font-bold inline-flex items-center gap-0.5 shrink-0 transition-colors cursor-pointer ${
              fxOpen
                ? 'bg-[#14244B] border-[#14244B] text-white'
                : 'bg-[#F1F5F9] border-[#CBD5E1] text-[#14244B] hover:bg-[#E2E8F0]'
            }`}
          >
            <span>fx</span>
            <ChevronDown className="w-2.5 h-2.5" aria-hidden="true" />
          </button>

          <input
            ref={formulaInputRef}
            type="text"
            value={clause.formulaExpression ?? ''}
            onChange={(e) => onUpdate({ formulaExpression: e.target.value })}
            placeholder={b.propFormulaPh}
            className="flex-1 min-w-0 px-2.5 py-1 font-mono text-[11px] font-medium text-[#14244B] bg-white border border-[#CBD5E1] rounded-r-md focus:outline-none focus:border-[#0284C7]"
          />

          <FloatingDropdownPortal
            open={fxOpen}
            anchorRef={fxBtnRef}
            width={210}
            estimatedHeight={100}
            onClose={() => setFxOpen(false)}
          >
            <div className="p-2 space-y-1.5">
              <div className="text-[10px] font-semibold text-[#64748B]">
                {b.propFormulaOps}
              </div>
              <div className="flex flex-wrap gap-1">
                {NUMBER_FORMULA_OPS.map((opTok) => (
                  <button
                    key={opTok}
                    type="button"
                    onClick={() => insertToken(opTok)}
                    className="px-2 py-1 rounded-md bg-[#F1F5F9] hover:bg-[#DBEAFE] hover:text-[#1D4ED8] font-mono text-[11px] font-semibold text-[#14244B] transition-colors cursor-pointer"
                  >
                    {opTok}
                  </button>
                ))}
              </div>
            </div>
          </FloatingDropdownPortal>
        </div>
      </div>
    </div>
  );
}

function PropertyClauseRow({
  lang,
  clause,
  fromNode,
  scopedVariables,
  numericParameters,
  onOpenNewPropertyModal,
  onUpdate,
}: {
  lang: Language;
  clause: PropertyConditionClause;
  fromNode: BoardNode | undefined;
  scopedVariables: ScopedStateVariable[];
  numericParameters: NumericFormulaSymbol[];
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
  onUpdate: (next: PropertyConditionClause) => void;
}) {
  const b = COPY[lang].studio.board;
  const ec = b.edgeCond;

  const selectedEntry = scopedVariables.find((v) => v.variable.id === clause.propertyId);
  const propType = selectedEntry?.variable.type ?? clause.propertyType;
  const comparators = getComparatorsForType(propType);
  const activeComp = comparators.find((c) => c.value === clause.comparator) ?? comparators[0];

  const isNumericLike = propType === 'number' || propType === 'timer';

  const handlePickProperty = (entry: ScopedStateVariable) => {
    const t = entry.variable.type;
    const typeChanged = t !== propType;
    const nextIsNumeric = t === 'number' || t === 'timer';
    const timerDefaultLit =
      (entry.variable.timerDirection ?? 'down') === 'down'
        ? String(
            entry.variable.hasTimerEnding &&
              typeof entry.variable.timerEndingValue === 'number'
              ? entry.variable.timerEndingValue
              : 0,
          )
        : String(
            entry.variable.hasTimerEnding &&
              typeof entry.variable.timerEndingValue === 'number'
              ? entry.variable.timerEndingValue
              : Number(entry.variable.initialValue) || 0,
          );
    onUpdate({
      ...clause,
      propertyId: entry.variable.id,
      propertyType: t,
      comparator: typeChanged ? getDefaultComparatorForType(t) : activeComp.value,
      valueMode: typeChanged ? 'literal' : clause.valueMode,
      literalValue:
        t === 'choice'
          ? entry.variable.options?.[0] ?? String(entry.variable.initialValue ?? '')
          : t === 'timer'
            ? typeChanged
              ? timerDefaultLit
              : clause.literalValue ?? timerDefaultLit
            : t === 'number'
              ? typeChanged
                ? String(Number(entry.variable.initialValue) || 0)
                : clause.literalValue ?? '0'
              : typeChanged
                ? String(entry.variable.initialValue ?? '')
                : clause.literalValue ?? '',
      comparePropertyId: typeChanged ? undefined : clause.comparePropertyId,
      formulaExpression:
        nextIsNumeric ? clause.formulaExpression || entry.fullKey : undefined,
      formulaVariableIds:
        nextIsNumeric
          ? clause.formulaVariableIds?.length
            ? clause.formulaVariableIds
            : [entry.fullKey]
          : undefined,
    });
  };

  const hidesRhs = Boolean(activeComp.hidesRightValue);

  const valueModes: { mode: PropertyValueMode; label: string }[] =
    isNumericLike
      ? [
          { mode: 'literal', label: ec.valModeNumber },
          { mode: 'property', label: ec.valModeProp },
          { mode: 'formula', label: ec.valModeFormula },
        ]
      : [
          { mode: 'literal', label: ec.valModeNumber },
          { mode: 'property', label: ec.valModeProp },
        ];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 flex-wrap">
        {/* Block 1: Property */}
        <InlinePropertyPicker
          lang={lang}
          selectedId={clause.propertyId}
          fromNode={fromNode}
          scopedVariables={scopedVariables}
          onSelect={handlePickProperty}
          onOpenNewPropertyModal={onOpenNewPropertyModal}
        />

        {/* Block 2: Comparator (strictly by unit) */}
        {selectedEntry && (
          <select
            value={activeComp.value}
            onChange={(e) =>
              onUpdate({ ...clause, comparator: e.target.value as PropertyConditionClause['comparator'] })
            }
            aria-label="Comparator"
            className="h-7 px-2 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-bold text-[#047857] focus:outline-none cursor-pointer"
          >
            {comparators.map((c) => (
              <option key={c.value} value={c.value}>
                {lang === 'zh' ? c.labelZh : c.labelEn}
              </option>
            ))}
          </select>
        )}

        {/* Block 3: Comparison Value */}
        {selectedEntry && !hidesRhs && (
          <div className="inline-flex items-center gap-1.5 flex-wrap">
            {clause.valueMode === 'literal' && isNumericLike && (
              <div className="inline-flex items-center gap-1">
                <input
                  type="number"
                  step="any"
                  value={clause.literalValue ?? '0'}
                  onChange={(e) => onUpdate({ ...clause, literalValue: e.target.value })}
                  className="h-7 w-20 px-2 rounded-lg bg-white border border-[#CBD5E1] font-mono tabular-nums text-[11px] font-semibold text-[#14244B] focus:outline-none focus:border-[#0284C7]"
                />
                {propType === 'timer' && (
                  <span className="text-[10.5px] font-medium text-[#64748B]">
                    {formatTimerUnitShort(selectedEntry.variable.timerUnit, lang)}
                  </span>
                )}
              </div>
            )}

            {clause.valueMode === 'literal' && propType === 'choice' && (
              <select
                value={clause.literalValue ?? ''}
                onChange={(e) => onUpdate({ ...clause, literalValue: e.target.value })}
                className="h-7 px-2 rounded-lg bg-white border border-[#CBD5E1] text-[11px] font-semibold text-[#14244B] focus:outline-none cursor-pointer max-w-[140px]"
              >
                {(selectedEntry.variable.options ?? []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            )}

            {clause.valueMode === 'literal' && propType === 'text' && (
              <input
                type="text"
                value={clause.literalValue ?? ''}
                onChange={(e) => onUpdate({ ...clause, literalValue: e.target.value })}
                placeholder={ec.textValuePh}
                className="h-7 w-28 px-2 rounded-lg bg-white border border-[#CBD5E1] text-[11px] text-[#14244B] focus:outline-none focus:border-[#0284C7]"
              />
            )}

            {clause.valueMode === 'property' && (
              <InlinePropertyPicker
                lang={lang}
                selectedId={clause.comparePropertyId ?? ''}
                fromNode={fromNode}
                scopedVariables={scopedVariables}
                filterType={propType}
                placeholder={ec.propPick}
                onSelect={(rhs) => onUpdate({ ...clause, comparePropertyId: rhs.variable.id })}
                onOpenNewPropertyModal={onOpenNewPropertyModal}
              />
            )}
          </div>
        )}
      </div>

      {/* Single-Select Checkable Mode Picker (Value / Property / Formula) */}
      {selectedEntry && !hidesRhs && (
        <div
          role="radiogroup"
          aria-label="Comparison value mode"
          className="flex items-center gap-1.5 flex-wrap pt-0.5"
        >
          {valueModes.map((m) => {
            const checked = clause.valueMode === m.mode;
            return (
              <button
                key={m.mode}
                type="button"
                role="radio"
                aria-checked={checked}
                onClick={() => onUpdate({ ...clause, valueMode: m.mode })}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  checked
                    ? 'bg-[#F0F7FF] border-[#93C5FD] text-[#1D4ED8]'
                    : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#CBD5E1] hover:text-[#14244B]'
                }`}
              >
                <span
                  className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors ${
                    checked
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-white border-[#94A3B8]'
                  }`}
                >
                  {checked && <Check className="w-2.5 h-2.5 stroke-[3]" aria-hidden="true" />}
                </span>
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* 2-Step Formula Editor (matches Outcome's Formula editor) */}
      {selectedEntry && !hidesRhs && isNumericLike && clause.valueMode === 'formula' && (
        <ArrowConditionFormulaEditor
          lang={lang}
          clause={clause}
          scopedVariables={scopedVariables}
          numericParameters={numericParameters}
          onOpenNewPropertyModal={onOpenNewPropertyModal}
          onUpdate={(patch) => onUpdate({ ...clause, ...patch })}
        />
      )}
    </div>
  );
}
