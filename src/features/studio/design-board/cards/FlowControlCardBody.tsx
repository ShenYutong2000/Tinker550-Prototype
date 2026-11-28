import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Flag,
  Layers,
  OctagonX,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { AssetItem } from '../../asset-library/assetLibraryModel';
import { COPY, type Language } from '../../../../shared/i18n';
import type { ScopedStateVariable } from '../../properties/stateModel';
import {
  formatFlowControlNote,
  resolveFlowControlConfig,
  resolveGroupCode,
  type BoardEdge,
  type BoardNode,
  type CardFieldConfig,
  type FlowControlConfig,
  type FlowControlMode,
  type FlowRestartResetScope,
} from '../studioModel';
import {
  analyzeGroupDataUsage,
  getConnectedSourceGroupsForFlowControl,
} from '../flowControlHelpers';
import { CardDropdownPortal } from './CardDropdownPortal';

interface FlowControlCardBodyProps {
  lang: Language;
  node: BoardNode;
  nodes: BoardNode[];
  edges: BoardEdge[];
  assetItems: AssetItem[];
  scopedVariables: ScopedStateVariable[];
  onUpdateNode: (
    id: string,
    patch: Partial<Pick<BoardNode, 'title' | 'note' | 'assetId' | 'assetIds' | 'promptInput'>>,
  ) => void;
  onUpdateNodeField: <K extends keyof CardFieldConfig>(
    id: string,
    key: K,
    value: CardFieldConfig[K],
  ) => void;
}

export function FlowControlCardBody({
  lang,
  node,
  nodes,
  edges,
  scopedVariables,
  onUpdateNode,
  onUpdateNodeField,
}: FlowControlCardBodyProps) {
  const b = COPY[lang].studio.board;
  const cfg = resolveFlowControlConfig(node);
  const [propDropdownOpen, setPropDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const propTriggerRef = useRef<HTMLDivElement | null>(null);

  const connectedGroups = useMemo(
    () => getConnectedSourceGroupsForFlowControl(node.id, nodes, edges),
    [edges, node.id, nodes],
  );

  // Properties-only list, sorted so the most used/active properties in the connected Group appear first!
  const sortedProperties = useMemo(() => {
    const groupIds = connectedGroups.map((g) => g.id);
    const usage = analyzeGroupDataUsage(groupIds, nodes, edges, scopedVariables);

    const scoreFor = (sv: ScopedStateVariable) => {
      let score = 0;
      if (usage.conditionVarIds.has(sv.variable.id)) score += 4;
      if (usage.modifiedVarIds.has(sv.variable.id)) score += 4;
      if (sv.scope === 'group' && sv.groupId && usage.groupIdSet.has(sv.groupId)) score += 2;
      if (sv.scope === 'asset' && sv.assetId && usage.groupAssetIdSet.has(sv.assetId)) score += 1;
      return score;
    };

    return [...scopedVariables].sort((a, bVar) => scoreFor(bVar) - scoreFor(a));
  }, [connectedGroups, edges, nodes, scopedVariables]);

  const passedVarSet = useMemo(
    () => new Set(cfg.passedVariableIds ?? []),
    [cfg.passedVariableIds],
  );

  const commitConfig = (next: FlowControlConfig) => {
    onUpdateNodeField(node.id, 'flowControl', next);
    onUpdateNode(node.id, { note: formatFlowControlNote(next, lang) });
  };

  const handleSelectMode = (mode: FlowControlMode) => {
    if (cfg.mode === mode) return;
    setPropDropdownOpen(false);
    commitConfig({
      ...cfg,
      mode,
    });
  };

  const handleSelectRestartScope = (scope: FlowRestartResetScope) => {
    commitConfig({
      ...cfg,
      restartResetScope: scope,
    });
  };

  const handleToggleProperty = (variableId: string) => {
    const nextIds = passedVarSet.has(variableId)
      ? (cfg.passedVariableIds ?? []).filter((id) => id !== variableId)
      : [...(cfg.passedVariableIds ?? []), variableId];
    commitConfig({
      ...cfg,
      passedVariableIds: nextIds,
      passedParameterKeys: [],
    });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredProperties = useMemo(() => {
    if (!normalizedQuery) return sortedProperties;
    return sortedProperties.filter(
      (sv) =>
        sv.variable.name.toLowerCase().includes(normalizedQuery) ||
        sv.fullKey.toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery, sortedProperties]);

  const selectedProperties = useMemo(
    () => sortedProperties.filter((sv) => passedVarSet.has(sv.variable.id)),
    [passedVarSet, sortedProperties],
  );

  return (
    <div
      className="px-3 py-2.5 space-y-2 text-[11px]"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Connected Group Pill */}
      {connectedGroups.length > 0 ? (
        <div className="flex items-center gap-1.5 flex-wrap px-2 py-1 rounded-lg bg-white/85 border border-[#E9D5FF]">
          <Layers className="w-3 h-3 text-[#7E22CE] shrink-0" aria-hidden="true" />
          <span className="text-[10px] font-semibold text-[#64748B]">
            {b.flowControlConnectedPrefix}
          </span>
          {connectedGroups.map((grp) => {
            const code = resolveGroupCode(grp, nodes);
            const title = grp.title.trim();
            return (
              <span
                key={grp.id}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F3E8FF] text-[#6B21A8] text-[10px] font-bold"
              >
                <span className="font-mono">{code}</span>
                {title && <span className="truncate max-w-[110px] font-semibold">{title}</span>}
              </span>
            );
          })}
        </div>
      ) : (
        <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[10px] font-medium">
          <AlertCircle className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />
          <span>{b.flowControlUnconnectedHint}</span>
        </div>
      )}

      {/* 3-State Flow Control Mode Selector (hover tooltips replace gray explanatory text) */}
      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#F3E8FF]/70 border border-[#E9D5FF]">
        <button
          type="button"
          title={b.flowControlRestartDesc}
          onClick={() => handleSelectMode('restart-group')}
          className={`px-1.5 py-1.5 rounded-md text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
            cfg.mode === 'restart-group'
              ? 'bg-[#7E22CE] text-white shadow-xs'
              : 'text-[#6B21A8] hover:bg-white/75'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="leading-tight text-center">{b.flowControlModeRestart}</span>
        </button>

        <button
          type="button"
          title={b.flowControlEndGroupDesc}
          onClick={() => handleSelectMode('end-group')}
          className={`px-1.5 py-1.5 rounded-md text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
            cfg.mode === 'end-group'
              ? 'bg-[#7E22CE] text-white shadow-xs'
              : 'text-[#6B21A8] hover:bg-white/75'
          }`}
        >
          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="leading-tight text-center">{b.flowControlModeEndGroup}</span>
        </button>

        <button
          type="button"
          title={b.flowControlEndGameDesc}
          onClick={() => handleSelectMode('end-game')}
          className={`px-1.5 py-1.5 rounded-md text-[10.5px] font-bold flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
            cfg.mode === 'end-game'
              ? 'bg-[#BE123C] text-white shadow-xs'
              : 'text-[#9F1239] hover:bg-white/75'
          }`}
        >
          <OctagonX className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="leading-tight text-center">{b.flowControlModeEndGame}</span>
        </button>
      </div>

      {/* Mode 1: Restart Group — clean human-friendly reset scope selector */}
      {cfg.mode === 'restart-group' && (
        <div className="space-y-1.5">
          <div
            title={b.flowControlRestartDesc}
            className="text-[10px] font-semibold text-[#6B21A8]"
          >
            {b.flowControlRestartScopeLabel}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                {
                  id: 'group-entry' as FlowRestartResetScope,
                  label: b.flowControlRestartScopeEntry,
                  tip: b.flowControlRestartScopeEntryTip,
                },
                {
                  id: 'game-initial' as FlowRestartResetScope,
                  label: b.flowControlRestartScopeInitial,
                  tip: b.flowControlRestartScopeInitialTip,
                },
              ] as const
            ).map((opt) => {
              const checked = (cfg.restartResetScope ?? 'group-entry') === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.tip}
                  onClick={() => handleSelectRestartScope(opt.id)}
                  className={`px-2 py-1.5 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    checked
                      ? 'bg-[#F3E8FF] border-[#9333EA] text-[#581C87]'
                      : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#C084FC]'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-[#7E22CE] border-[#7E22CE] text-white'
                        : 'bg-white border-[#CBD5E1]'
                    }`}
                  >
                    {checked && <Check className="w-2.5 h-2.5" aria-hidden="true" />}
                  </span>
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mode 2: End Group — clean searchable Properties-only dropdown */}
      {cfg.mode === 'end-group' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span
              title={b.flowControlEndGroupDesc}
              className="text-[10px] font-semibold text-[#6B21A8] shrink-0"
            >
              {b.flowControlEndGroupPropLabel}
            </span>

            <div ref={propTriggerRef} className="relative flex-1 min-w-0">
              <button
                type="button"
                title={b.flowControlEndGroupDesc}
                onClick={() => setPropDropdownOpen((v) => !v)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#D8B4FE] hover:border-[#9333EA] text-[11px] flex items-center justify-between gap-1.5 transition-colors cursor-pointer"
              >
                <span
                  className={`truncate ${
                    selectedProperties.length > 0
                      ? 'font-semibold text-[#581C87]'
                      : 'text-[#94A3B8]'
                  }`}
                >
                  {selectedProperties.length > 0
                    ? selectedProperties.map((p) => p.variable.name).join(', ')
                    : b.flowControlEndGroupPickerPh}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#7E22CE] shrink-0 transition-transform ${
                    propDropdownOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              <CardDropdownPortal
                open={propDropdownOpen}
                anchorRef={propTriggerRef}
                minWidth={210}
                estimatedHeight={230}
                onClose={() => {
                  setPropDropdownOpen(false);
                  setSearchQuery('');
                }}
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
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={b.flowControlEndGroupSearchPh}
                      className="w-full pl-6 pr-6 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#9333EA]"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569] cursor-pointer"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-48 overflow-y-auto p-1 space-y-0.5">
                  {sortedProperties.length === 0 ? (
                    <div className="px-2.5 py-3 text-center text-[11px] text-[#94A3B8]">
                      {b.flowControlEndGroupNoProps}
                    </div>
                  ) : filteredProperties.length === 0 ? (
                    <div className="px-2.5 py-3 text-center text-[11px] text-[#94A3B8]">
                      {b.flowControlEndGroupEmptySearch}
                    </div>
                  ) : (
                    filteredProperties.map((sv) => {
                      const checked = passedVarSet.has(sv.variable.id);
                      return (
                        <button
                          key={sv.variable.id}
                          type="button"
                          onClick={() => handleToggleProperty(sv.variable.id)}
                          className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] flex items-center gap-2 transition-colors cursor-pointer ${
                            checked
                              ? 'bg-[#F3E8FF] text-[#581C87] font-semibold'
                              : 'text-[#14244B] hover:bg-[#F8FAFC] font-medium'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-[#7E22CE] border-[#7E22CE] text-white'
                                : 'bg-white border-[#CBD5E1]'
                            }`}
                          >
                            {checked && <Check className="w-2.5 h-2.5" aria-hidden="true" />}
                          </span>
                          <span className="truncate">{sv.variable.name}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </CardDropdownPortal>
            </div>
          </div>

          {selectedProperties.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {selectedProperties.map((sv) => (
                <span
                  key={sv.variable.id}
                  className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-md bg-white border border-[#D8B4FE] text-[10px] font-semibold text-[#6B21A8]"
                >
                  <span className="truncate max-w-[110px]">{sv.variable.name}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleProperty(sv.variable.id)}
                    aria-label={`Remove ${sv.variable.name}`}
                    className="w-3.5 h-3.5 rounded hover:bg-[#F3E8FF] text-[#7E22CE] hover:text-[#DC2626] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mode 3: End Game — intentionally minimalist (nothing extra) */}
    </div>
  );
}
