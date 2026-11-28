import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Pencil, Plus, Search, X } from 'lucide-react';
import {
  type AssetCategoryId,
  type AssetItem,
} from '../../asset-library/assetLibraryModel';
import { COPY, type Language } from '../../../../shared/i18n';
import { AssetThumbnail } from '../../asset-library/AssetThumbnail';
import { CardDropdownPortal } from './CardDropdownPortal';
import {
  CategoryCreateAssetRow,
  getAssetItemSubtitle,
} from './CategoryCreateAssetRow';

interface AssetMultiSelectProps {
  lang: Language;
  assetItems: AssetItem[];
  selectedIds: string[];
  preferredCategories?: AssetCategoryId[];
  allowedCategories?: AssetCategoryId[];
  triggerLabel?: string;
  onChange: (nextIds: string[]) => void;
  onCreateAsset?: (categoryId: AssetCategoryId, folderId?: string | null) => AssetItem | void;
  onOpenAssetEditor?: (assetId: string) => void;
}

const ALL_CATEGORIES: AssetCategoryId[] = [
  'characters',
  'objects',
  'backgrounds',
  'interface',
  'effects',
];

export function AssetMultiSelect({
  lang,
  assetItems,
  selectedIds,
  preferredCategories,
  allowedCategories,
  triggerLabel,
  onChange,
  onCreateAsset,
  onOpenAssetEditor,
}: AssetMultiSelectProps) {
  const b = COPY[lang].studio.board;
  const isZh = lang === 'zh';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    } else {
      setQuery('');
    }
  }, [open]);

  const categoryLabel = (cat: AssetCategoryId): string => {
    switch (cat) {
      case 'characters':
        return b.assetCatCharacters;
      case 'objects':
        return b.assetCatObjects;
      case 'backgrounds':
        return b.assetCatBackgrounds;
      case 'interface':
        return b.assetCatInterface;
      case 'effects':
        return b.assetCatEffects;
    }
  };

  const orderedCategories = useMemo(() => {
    const base =
      allowedCategories && allowedCategories.length > 0
        ? ALL_CATEGORIES.filter((c) => allowedCategories.includes(c))
        : ALL_CATEGORIES;
    if (!preferredCategories || preferredCategories.length === 0) return base;
    const prefSet = new Set(preferredCategories);
    return [
      ...preferredCategories.filter((c) => base.includes(c)),
      ...base.filter((c) => !prefSet.has(c)),
    ];
  }, [allowedCategories, preferredCategories]);

  const selectedAssets = useMemo(
    () =>
      selectedIds
        .map((id) => assetItems.find((a) => a.id === id))
        .filter((a): a is AssetItem => Boolean(a)),
    [assetItems, selectedIds],
  );

  const groupedFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orderedCategories
      .map((cat) => {
        const catName = categoryLabel(cat);
        const matchesCat = q.length > 0 && catName.toLowerCase().includes(q);
        const items = assetItems.filter((a) => {
          if (a.categoryId !== cat) return false;
          if (!q || matchesCat) return true;
          return a.name.toLowerCase().includes(q);
        });
        return { categoryId: cat, label: catName, items };
      })
      .filter((g) => g.items.length > 0 || (Boolean(onCreateAsset) && !q));
  }, [assetItems, orderedCategories, query, lang, onCreateAsset]);

  const toggleAsset = (id: string) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((item) => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const handleCreateInCategory = (cat: AssetCategoryId, folderId?: string) => {
    const created = onCreateAsset?.(cat, folderId ?? null);
    if (created && typeof created === 'object' && 'id' in created) {
      const createdAsset = created as AssetItem;
      onChange(Array.from(new Set([...selectedIds, createdAsset.id])));
      onOpenAssetEditor?.(createdAsset.id);
    }
    setOpen(false);
    setQuery('');
  };

  return (
    <div
      ref={rootRef}
      onPointerDown={(e) => e.stopPropagation()}
      className="relative space-y-1.5"
    >
      {/* Selected assets list */}
      {selectedAssets.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selectedAssets.map((asset) => (
            <span
              key={asset.id}
              className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-md bg-white border border-[#CBD5E1] text-[11px] font-medium text-[#14244B] max-w-full"
            >
              <AssetThumbnail asset={asset} size="xs" />
              <span className="truncate max-w-[116px]">{asset.name}</span>
              <span className="text-[10px] font-normal text-[#94A3B8] shrink-0">
                · {categoryLabel(asset.categoryId)}
              </span>
              <button
                type="button"
                onClick={() => toggleAsset(asset.id)}
                aria-label={`Remove ${asset.name}`}
                className="w-4 h-4 rounded text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-2.5 h-2.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Picker Trigger */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#94A3B8] text-[11px] font-medium text-[#334155] flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          <Plus className="w-3 h-3 text-[#64748B] shrink-0" aria-hidden="true" />
          <span className="truncate">{triggerLabel ?? b.assetBindAdd}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#64748B] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {/* Searchable Categorized Dropdown (Viewport-Fixed Portal) */}
      <CardDropdownPortal
        open={open}
        anchorRef={triggerRef}
        minWidth={240}
        estimatedHeight={260}
        onClose={() => setOpen(false)}
      >
        <div className="p-2 border-b border-[#F1F5F9] shrink-0">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={b.assetSearchPh}
              className="w-full pl-7 pr-2.5 py-1.5 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg focus:outline-none focus:bg-white focus:border-[#4E9AE3]"
            />
          </div>
        </div>

        <div className="max-h-56 overflow-y-auto p-1 space-y-1">
          {groupedFiltered.length === 0 ? (
            <div className="px-3 py-4 text-center text-[11px] text-[#94A3B8]">
              {b.assetNoMatch}
            </div>
          ) : (
            groupedFiltered.map((group) => (
              <div key={group.categoryId} className="space-y-0.5">
                <div className="px-2 pt-1 pb-0.5 text-[10px] font-semibold text-[#64748B] select-none">
                  {group.label}
                </div>
                {group.items.map((asset) => {
                  const checked = selectedIds.includes(asset.id);
                  return (
                    <div
                      key={asset.id}
                      className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg transition-colors ${
                        checked ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleAsset(asset.id)}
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
                        {checked && (
                          <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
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
                    categoryId={group.categoryId}
                    onCreate={handleCreateInCategory}
                  />
                )}
              </div>
            ))
          )}
        </div>
      </CardDropdownPortal>
    </div>
  );
}
