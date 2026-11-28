import { useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Pencil,
  Search,
} from 'lucide-react';
import type { AssetCategoryId, AssetItem } from '../../asset-library/assetLibraryModel';
import { COPY, type Language } from '../../../../shared/i18n';
import type {
  ActionDialogueChoiceConfig,
  ActionObjectInteractionConfig,
  BoardNode,
} from '../studioModel';
import { AssetThumbnail } from '../../asset-library/AssetThumbnail';
import { CardDropdownPortal } from './CardDropdownPortal';
import {
  CategoryCreateAssetRow,
  getAssetItemSubtitle,
} from './CategoryCreateAssetRow';
import { SectionTitleWithTip } from './SectionTitleWithTip';

/**
 * Mode 2 of Action card Section 2: Object Interaction
 * Target Asset picker (Objects + Game UI); interaction trigger lives in Section 3 Control.
 */
export function ActionObjectInteractionPanel({
  lang,
  config,
  assetItems,
  onChange,
  onCreateAsset,
  onOpenAssetEditor,
}: {
  lang: Language;
  config: ActionObjectInteractionConfig;
  assetItems: AssetItem[];
  onChange: (next: ActionObjectInteractionConfig) => void;
  onCreateAsset?: (categoryId: AssetCategoryId, folderId?: string | null) => AssetItem | void;
  onOpenAssetEditor?: (assetId: string) => void;
}) {
  const b = COPY[lang].studio.board;
  const isZh = lang === 'zh';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const anchorRef = useRef<HTMLDivElement | null>(null);

  const selectedAsset = useMemo(
    () => (config.assetId ? assetItems.find((a) => a.id === config.assetId) : undefined),
    [assetItems, config.assetId],
  );

  const groupedAssets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const cats: { id: AssetCategoryId; label: string }[] = [
      { id: 'objects', label: b.assetCatObjects },
      { id: 'interface', label: b.assetCatInterface },
    ];
    return cats
      .map((cat) => {
        const matchCat = q.length > 0 && cat.label.toLowerCase().includes(q);
        const items = assetItems.filter(
          (a) =>
            a.categoryId === cat.id &&
            (!q || matchCat || a.name.toLowerCase().includes(q)),
        );
        return { ...cat, items };
      })
      .filter((g) => g.items.length > 0 || (Boolean(onCreateAsset) && !q));
  }, [assetItems, b.assetCatInterface, b.assetCatObjects, onCreateAsset, query]);

  const handleCreateInCategory = (cat: AssetCategoryId, folderId?: string) => {
    const created = onCreateAsset?.(cat, folderId ?? null);
    if (created && typeof created === 'object' && 'id' in created) {
      const createdAsset = created as AssetItem;
      onChange({ ...config, assetId: createdAsset.id });
      onOpenAssetEditor?.(createdAsset.id);
    }
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white/85 p-2.5 space-y-2">
      {/* Target Asset (Objects / Game UI) */}
      <div className="space-y-1">
        <SectionTitleWithTip
          as="span"
          iconSize="xs"
          tip={b.subActionObjAssetTip}
          className="text-[10px] text-[#64748B]"
        >
          {b.actionObjAssetLabel}
        </SectionTitleWithTip>
        <div ref={anchorRef} className="relative">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0EA5E9] text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              {selectedAsset && <AssetThumbnail asset={selectedAsset} size="xs" />}
              <span
                className={`truncate ${
                  selectedAsset ? 'font-semibold text-[#14244B]' : 'text-[#94A3B8]'
                }`}
              >
                {selectedAsset ? selectedAsset.name : b.actionObjAssetPh}
              </span>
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
            anchorRef={anchorRef}
            minWidth={220}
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
                  placeholder={b.assetSearchPh}
                  className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#0EA5E9]"
                />
              </div>
            </div>
            <div className="max-h-52 overflow-y-auto p-1 space-y-1">
              {groupedAssets.length === 0 ? (
                <div className="px-2.5 py-3 text-[11px] text-[#94A3B8] text-center">
                  {b.assetNoMatch}
                </div>
              ) : (
                groupedAssets.map((grp) => (
                  <div key={grp.id} className="space-y-0.5">
                    <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                      {grp.label}
                    </div>
                    {grp.items.map((asset) => {
                      const selected = asset.id === config.assetId;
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
                              onChange({ ...config, assetId: asset.id });
                              setOpen(false);
                              setQuery('');
                            }}
                            className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer py-0.5 px-0.5"
                          >
                            <AssetThumbnail asset={asset} size="md" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                                {asset.name}
                              </span>
                              <span className="block text-[10px] text-[#64748B] truncate">
                                {getAssetItemSubtitle(asset, lang)}
                              </span>
                            </span>
                            {selected && (
                              <Check className="w-3.5 h-3.5 text-[#0369A1] shrink-0" aria-hidden="true" />
                            )}
                          </button>
                          {onOpenAssetEditor && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpen(false);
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
                    {onCreateAsset && (
                      <CategoryCreateAssetRow
                        lang={lang}
                        categoryId={grp.id}
                        onCreate={handleCreateInCategory}
                      />
                    )}
                  </div>
                ))
              )}
            </div>
          </CardDropdownPortal>
        </div>
      </div>
    </div>
  );
}

/**
 * Mode 3 of Action card Section 2: Dialogue Choice
 * Searchable dropdown of Narrative/Dialogue choices (code ID + choice text)
 */
export function ActionDialogueChoicePanel({
  lang,
  config,
  nodes,
  onChange,
}: {
  lang: Language;
  config: ActionDialogueChoiceConfig;
  nodes: BoardNode[];
  onChange: (next: ActionDialogueChoiceConfig) => void;
}) {
  const b = COPY[lang].studio.board;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const anchorRef = useRef<HTMLDivElement | null>(null);

  const allChoices = useMemo(() => {
    const list: {
      id: string;
      code: string;
      text: string;
      cardTitle: string;
    }[] = [];
    for (const n of nodes) {
      if (n.kind !== 'narration' && n.kind !== 'dialogue') continue;
      const nc = n.fields.narrativeChoices;
      if (!nc?.enabled || nc.items.length === 0) continue;
      const cardTitle =
        n.title.trim() ||
        n.note.trim().slice(0, 18) ||
        (n.kind === 'dialogue'
          ? lang === 'zh'
            ? '对话卡片'
            : 'Dialogue'
          : lang === 'zh'
            ? '旁白卡片'
            : 'Narration');
      for (const item of nc.items) {
        list.push({
          id: item.id,
          code: item.code,
          text: item.text,
          cardTitle,
        });
      }
    }
    return list;
  }, [lang, nodes]);

  const filteredChoices = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allChoices;
    return allChoices.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.text.toLowerCase().includes(q) ||
        c.cardTitle.toLowerCase().includes(q),
    );
  }, [allChoices, query]);

  const activeChoice = useMemo(
    () =>
      config.choiceId
        ? allChoices.find((c) => c.id === config.choiceId)
        : undefined,
    [allChoices, config.choiceId],
  );

  const displayCode = activeChoice?.code ?? config.choiceCode;
  const displayText = activeChoice?.text ?? config.choiceText ?? '';

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white/85 p-2.5 space-y-2">
      {/* Choice Picker (ID + content, searchable) */}
      <div className="space-y-1">
        <SectionTitleWithTip
          as="span"
          iconSize="xs"
          tip={b.subActionDialogueChoiceTip}
          className="text-[10px] text-[#64748B]"
        >
          {b.actionDialogueChoiceLabel}
        </SectionTitleWithTip>
        <div ref={anchorRef} className="relative">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#0EA5E9] text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              {displayCode ? (
                <>
                  <span className="px-1.5 py-0.5 rounded bg-[#F4EFE4] border border-[#DDD4BE] font-mono text-[10px] font-bold text-[#6B5840] shrink-0">
                    {displayCode}
                  </span>
                  <span className="font-semibold text-[#14244B] truncate">
                    {displayText.trim() ||
                      (lang === 'zh' ? `选项 ${displayCode}` : `Choice ${displayCode}`)}
                  </span>
                </>
              ) : (
                <span className="text-[#94A3B8] truncate">{b.actionDialogueChoicePh}</span>
              )}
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
            anchorRef={anchorRef}
            minWidth={230}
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
                  placeholder={b.actionDialogueChoiceSearchPh}
                  className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#0EA5E9]"
                />
              </div>
            </div>
            <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
              {allChoices.length === 0 ? (
                <div className="px-2.5 py-3 text-[11px] text-[#94A3B8] text-center leading-snug">
                  {b.actionDialogueChoiceEmpty}
                </div>
              ) : filteredChoices.length === 0 ? (
                <div className="px-2.5 py-3 text-[11px] text-[#94A3B8] text-center">
                  {b.assetNoMatch}
                </div>
              ) : (
                filteredChoices.map((item) => {
                  const selected = item.id === config.choiceId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onChange({
                          ...config,
                          choiceId: item.id,
                          choiceCode: item.code,
                          choiceText: item.text,
                        });
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#F0F9FF] text-[#0369A1] font-semibold'
                          : 'text-[#334155] hover:bg-[#F8FAFC] font-medium'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0 flex-1">
                        <span className="px-1.5 py-0.5 rounded bg-[#F4EFE4] border border-[#DDD4BE] font-mono text-[9.5px] font-bold text-[#6B5840] shrink-0">
                          {item.code}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">
                            {item.text.trim() ||
                              (lang === 'zh' ? `选项 ${item.code}` : `Choice ${item.code}`)}
                          </span>
                          <span className="block text-[9.5px] text-[#94A3B8] truncate">
                            {item.cardTitle}
                          </span>
                        </span>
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
      </div>
    </div>
  );
}
