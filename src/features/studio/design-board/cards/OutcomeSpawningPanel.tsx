import { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Pencil, RotateCcw, Search } from 'lucide-react';
import type { AssetItem } from '../../asset-library/assetLibraryModel';
import { COPY, type Language } from '../../../../shared/i18n';
import {
  getBehaviorCardDisplayLabel,
  getChallengeLinkedObjectsForOutcome,
  resolveChallengeOriginalSpawning,
} from '../outcomeBehaviorHelpers';
import {
  createDefaultChallengeSpawning,
  type BoardNode,
  type CardFieldConfig,
  type ChallengeSpawnFrequency,
  type ChallengeSpawningConfig,
  type OutcomeSpawningChangeConfig,
} from '../studioModel';
import { AssetThumbnail } from '../../asset-library/AssetThumbnail';
import { CardDropdownPortal } from './CardDropdownPortal';
import { SectionTitleWithTip } from './SectionTitleWithTip';

interface OutcomeSpawningPanelProps {
  lang: Language;
  node: BoardNode;
  nodes: BoardNode[];
  assetItems: AssetItem[];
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
}

export function OutcomeSpawningPanel({
  lang,
  node,
  nodes,
  assetItems,
  onUpdateNode,
  onUpdateNodeField,
  onOpenAssetEditor,
}: OutcomeSpawningPanelProps) {
  const b = COPY[lang].studio.board;
  const isZh = lang === 'zh';

  const [assetOpen, setAssetOpen] = useState(false);
  const [assetQuery, setAssetQuery] = useState('');
  const assetRef = useRef<HTMLDivElement | null>(null);

  const [cardOpen, setCardOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  // Strictly show ONLY objects that have at least one Challenge card on the Board / in this Group
  const { assets: eligibleObjects, challengeCardsByAssetId } = useMemo(
    () => getChallengeLinkedObjectsForOutcome(node, nodes, assetItems),
    [assetItems, node, nodes],
  );

  const changingAssetId =
    node.fields.outcomeChangingAssetId ?? node.promptInput?.outcomeChangingTargetAssetId;
  const selectedAsset = eligibleObjects.find((a) => a.id === changingAssetId);
  const linkedChallengeCards = selectedAsset
    ? (challengeCardsByAssetId.get(selectedAsset.id) ?? [])
    : [];

  const rawCfg = node.fields.outcomeSpawningChange;
  const selectedCard =
    linkedChallengeCards.find((c) => c.id === rawCfg?.targetCardId) ?? linkedChallengeCards[0];

  const origSpawning: ChallengeSpawningConfig = useMemo(
    () =>
      selectedCard
        ? resolveChallengeOriginalSpawning(selectedCard, lang)
        : createDefaultChallengeSpawning(),
    [lang, selectedCard],
  );

  const newSpawning: ChallengeSpawningConfig = rawCfg?.newSpawning ?? origSpawning;

  const commitSpawning = (
    nextSpawning: ChallengeSpawningConfig,
    overrideCardId?: string,
  ) => {
    const nextCfg: OutcomeSpawningChangeConfig = {
      targetCardId: overrideCardId ?? selectedCard?.id,
      newSpawning: nextSpawning,
    };
    onUpdateNodeField(node.id, 'outcomeSpawningChange', nextCfg);
  };

  const updateNewSpawning = (patch: Partial<ChallengeSpawningConfig>) => {
    commitSpawning({ ...newSpawning, ...patch });
  };

  const filteredObjects = useMemo(() => {
    const q = assetQuery.trim().toLowerCase();
    if (!q) return eligibleObjects;
    return eligibleObjects.filter((a) => a.name.toLowerCase().includes(q));
  }, [assetQuery, eligibleObjects]);

  const emptyHint = node.parentId
    ? b.outcomeGroupNoChallengeObjects
    : b.outcomeBoardNoChallengeObjects;

  const handleSelectObject = (asset: AssetItem) => {
    const cards = challengeCardsByAssetId.get(asset.id) ?? [];
    const firstCard = cards[0];
    const orig = firstCard
      ? resolveChallengeOriginalSpawning(firstCard, lang)
      : createDefaultChallengeSpawning();

    onUpdateNodeField(node.id, 'outcomeChangingAssetId', asset.id);
    if (node.promptInput) {
      onUpdateNode(node.id, {
        promptInput: {
          ...node.promptInput,
          mode: 'template',
          outcomeCategory: 'changing',
          outcomeChangingKind: 'spawning',
          outcomeChangingTargetAssetId: asset.id,
          outcomeChangingTargetLabel: asset.name,
        },
      });
    }
    onUpdateNodeField(node.id, 'outcomeSpawningChange', {
      targetCardId: firstCard?.id,
      newSpawning: { ...orig },
    });
    setAssetOpen(false);
    setAssetQuery('');
  };

  const isFreqSame = newSpawning.frequency === origSpawning.frequency;
  const isIntervalSame = newSpawning.intervalSec === origSpawning.intervalSec;
  const isCountSame = newSpawning.spawnCount === origSpawning.spawnCount;
  const isMaxSame = newSpawning.maxAlive === origSpawning.maxAlive;

  return (
    <div className="space-y-3">
      {/* 1) Changed Assets (only objects that have a Challenge card in Board / Group) */}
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
              {selectedAsset && <AssetThumbnail asset={selectedAsset} size="xs" />}
              <span
                className={`truncate ${
                  selectedAsset ? 'font-semibold text-[#14244B]' : 'text-[#94A3B8]'
                }`}
              >
                {selectedAsset?.name || b.outcomeSpawningTargetPh}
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
            estimatedHeight={240}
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
              {filteredObjects.length === 0 ? (
                <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8] leading-snug">
                  {assetQuery.trim() ? b.assetNoMatch : emptyHint}
                </div>
              ) : (
                <div className="space-y-0.5">
                  <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                    {b.assetCatObjects}
                  </div>
                  {filteredObjects.map((asset) => {
                    const picked = asset.id === selectedAsset?.id;
                    const count = challengeCardsByAssetId.get(asset.id)?.length ?? 0;
                    const subtitle = isZh
                      ? `${count} 张挑战卡`
                      : `${count} challenge card${count === 1 ? '' : 's'}`;
                    return (
                      <div
                        key={asset.id}
                        className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg transition-colors ${
                          picked ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectObject(asset)}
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
                          {picked && (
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
              )}
            </div>
          </CardDropdownPortal>
        </div>
      </section>

      {/* 2) Spawning Original vs New Comparison */}
      <section className="pt-2.5 border-t border-black/8 space-y-2.5">
        {!selectedAsset ? (
          <div className="px-2.5 py-2.5 rounded-lg bg-[#F8FAFC] border border-dashed border-[#CBD5E1] text-[10.5px] text-[#64748B]">
            {eligibleObjects.length === 0 ? emptyHint : b.outcomeSpawningTargetPh}
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Optional Challenge card selector when this object appears on multiple Challenge cards */}
            {linkedChallengeCards.length > 1 && (
              <div className="flex items-center justify-between gap-2">
                <SectionTitleWithTip
                  as="span"
                  tip={b.secSpawningTargetCardTip}
                  className="text-[10px] font-medium text-[#64748B] shrink-0"
                >
                  {b.outcomeSpawningTargetCardLabel}
                </SectionTitleWithTip>
                <div ref={cardRef} className="relative flex-1 min-w-0 max-w-[190px]">
                  <button
                    type="button"
                    onClick={() => setCardOpen((v) => !v)}
                    className="w-full px-2 py-1 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#6366F1] text-[10.5px] font-semibold text-[#14244B] flex items-center justify-between gap-1.5 cursor-pointer"
                  >
                    <span className="truncate">
                      {selectedCard ? getBehaviorCardDisplayLabel(selectedCard, lang) : '—'}
                    </span>
                    <ChevronDown className="w-3 h-3 text-[#64748B] shrink-0" aria-hidden="true" />
                  </button>
                  <CardDropdownPortal
                    open={cardOpen}
                    anchorRef={cardRef}
                    minWidth={210}
                    estimatedHeight={200}
                    onClose={() => setCardOpen(false)}
                  >
                    <div className="max-h-44 overflow-y-auto p-1 space-y-0.5">
                      {linkedChallengeCards.map((c) => {
                        const picked = c.id === selectedCard?.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              const nextOrig = resolveChallengeOriginalSpawning(c, lang);
                              commitSpawning({ ...nextOrig }, c.id);
                              setCardOpen(false);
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
              </div>
            )}

            {/* Column headers: Original vs New (+ Reset) */}
            <div className="grid grid-cols-2 gap-2">
              <span className="text-[10px] font-semibold text-[#64748B] px-1">
                {b.outcomeBehaviorOrigCol}
              </span>
              <div className="flex items-center justify-between gap-1 px-1">
                <span className="text-[10px] font-semibold text-[#4338CA]">
                  {b.outcomeBehaviorNewCol}
                </span>
                <button
                  type="button"
                  onClick={() => commitSpawning({ ...origSpawning })}
                  className="inline-flex items-center gap-0.5 text-[9.5px] font-medium text-[#64748B] hover:text-[#14244B] cursor-pointer"
                >
                  <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>{b.outcomeBehaviorResetOrig}</span>
                </button>
              </div>
            </div>

            {/* a. Spawn Frequency (Original vs New) */}
            <div className="space-y-1">
              <SectionTitleWithTip
                as="span"
                iconSize="xs"
                tip={b.subSpawnFreqTip}
                className="text-[10px] text-[#64748B]"
              >
                a. {b.spawnFreqLabel}
              </SectionTitleWithTip>
              <div className="grid grid-cols-2 gap-2 items-stretch">
                {/* Original Frequency (read-only) */}
                <div className="p-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5 flex flex-col justify-center">
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#475569]">
                    {origSpawning.frequency === 'once' ? b.spawnOnce : b.spawnInterval}
                  </span>
                  {origSpawning.frequency === 'interval' && (
                    <span className="text-[10px] font-mono tabular-nums text-[#64748B] leading-snug">
                      {b.spawnEveryPrefix} {origSpawning.intervalSec} {b.spawnEveryMid}{' '}
                      {origSpawning.spawnCount} {b.spawnEverySuffix}
                    </span>
                  )}
                </div>

                {/* New Frequency (editable, mirroring Challenge Spawning) */}
                <div className="p-2 rounded-lg bg-white border border-[#C7D2FE] space-y-1.5">
                  <div className="grid grid-cols-2 gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md border border-[#E2E8F0]">
                    {(
                      [
                        { id: 'once' as ChallengeSpawnFrequency, label: b.spawnOnce },
                        { id: 'interval' as ChallengeSpawnFrequency, label: b.spawnInterval },
                      ] as const
                    ).map((opt) => {
                      const active = newSpawning.frequency === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateNewSpawning({
                              frequency: opt.id,
                              maxAlive:
                                opt.id === 'once'
                                  ? 1
                                  : Math.max(newSpawning.maxAlive, newSpawning.spawnCount, 3),
                            })
                          }
                          className={`py-0.5 px-1 rounded text-[9.5px] font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                            active
                              ? isFreqSame
                                ? 'bg-white text-[#94A3B8] shadow-xs'
                                : 'bg-white text-[#4338CA] shadow-xs'
                              : 'text-[#64748B] hover:text-[#14244B]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {newSpawning.frequency === 'interval' && (
                    <div className="space-y-1 text-[10px] text-[#312E81]">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[#64748B] truncate">{b.spawnEveryPrefix}</span>
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            min={0.5}
                            max={60}
                            step={0.5}
                            value={newSpawning.intervalSec}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              updateNewSpawning({
                                intervalSec: Number.isFinite(val) && val >= 0.5 ? val : 2,
                              });
                            }}
                            aria-label={b.spawnEveryPrefix}
                            className={`w-12 px-1 py-0.5 text-right font-mono tabular-nums text-[10.5px] font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:bg-white focus:border-[#6366F1] ${
                              isIntervalSame && isFreqSame ? 'text-[#94A3B8]' : 'text-[#14244B]'
                            }`}
                          />
                          <span className="text-[#64748B]">{isZh ? '秒' : 's'}</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[#64748B] truncate">
                          {isZh ? '每次出现' : 'Count'}
                        </span>
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            min={1}
                            max={10}
                            step={1}
                            value={newSpawning.spawnCount}
                            onChange={(e) => {
                              const val = Math.round(Number(e.target.value));
                              const safeCount = Number.isFinite(val) && val >= 1 ? val : 1;
                              updateNewSpawning({
                                spawnCount: safeCount,
                                maxAlive: Math.max(newSpawning.maxAlive, safeCount),
                              });
                            }}
                            aria-label={b.spawnEverySuffix}
                            className={`w-12 px-1 py-0.5 text-right font-mono tabular-nums text-[10.5px] font-semibold bg-[#F8FAFC] border border-[#CBD5E1] rounded focus:outline-none focus:bg-white focus:border-[#6366F1] ${
                              isCountSame && isFreqSame ? 'text-[#94A3B8]' : 'text-[#14244B]'
                            }`}
                          />
                          <span className="text-[#64748B]">{isZh ? '只' : 'x'}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* b. Max active objects at once (Original vs New) */}
            <div className="space-y-1">
              <SectionTitleWithTip
                as="span"
                iconSize="xs"
                tip={b.subSpawnMaxAliveTip}
                className="text-[10px] text-[#64748B]"
              >
                b. {b.spawnMaxAliveLabel}
              </SectionTitleWithTip>
              <div className="grid grid-cols-2 gap-2 items-center">
                <div className="px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] font-mono tabular-nums text-[11px] font-semibold text-[#475569]">
                  {origSpawning.maxAlive}
                </div>
                <input
                  type="number"
                  min={1}
                  max={30}
                  step={1}
                  value={newSpawning.maxAlive}
                  onChange={(e) => {
                    const val = Math.round(Number(e.target.value));
                    updateNewSpawning({
                      maxAlive: Number.isFinite(val) && val >= 1 ? val : 1,
                    });
                  }}
                  aria-label={b.spawnMaxAliveLabel}
                  className={`w-full px-2.5 py-1.5 font-mono tabular-nums text-[11px] font-semibold bg-white border border-[#C7D2FE] rounded-lg focus:outline-none focus:border-[#6366F1] ${
                    isMaxSame ? 'text-[#94A3B8]' : 'text-[#14244B]'
                  }`}
                />
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
