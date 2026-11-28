import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  Check,
  ChevronDown,
  Gamepad2,
  Gauge,
  MessageSquare,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
  Type,
  X,
  Zap,
} from 'lucide-react';
import {
  GAME_UI_FOLDER_IDS,
  INTERFACE_FONT_MAP,
  getGameUiFolderRole,
  type AssetCategoryId,
  type AssetItem,
} from '../../asset-library/assetLibraryModel';
import { COPY, type Language } from '../../../../shared/i18n';
import type { ScopedStateVariable } from '../../properties/stateModel';
import {
  MAX_NARRATIVE_CHOICES,
  createDefaultNarrativeChoices,
  createDefaultPromptInput,
  createNarrativeChoiceId,
  formatNarrativeChoiceCode,
  getNextNarrativeChoiceGroupNum,
  getNodeAssetIds,
  resolveOutcomeAddingKind,
  resolveOutcomeCategory,
  type BoardEdge,
  type BoardNode,
  type CardFieldConfig,
  type CardPromptInput,
  type NarrativeChoicesConfig,
  type OutcomeAddingKind,
  type OutcomeCategory,
  type OutcomeChangingKind,
} from '../studioModel';
import {
  filterAssetsForOutcomeScope,
  getBehaviorCardDisplayLabel,
  getChallengeLinkedObjectsForOutcome,
  getMatchingBehaviorCardsForAsset,
  getScopedNodesForOutcome,
  resolveActionCardOriginalFields,
} from '../outcomeBehaviorHelpers';
import { AssetThumbnail } from '../../asset-library/AssetThumbnail';
import { CardDropdownPortal } from './CardDropdownPortal';
import { CategoryCreateAssetRow } from './CategoryCreateAssetRow';
import { FlowControlCardBody } from './FlowControlCardBody';

interface CardPromptFrontProps {
  lang: Language;
  node: BoardNode;
  nodes?: BoardNode[];
  edges?: BoardEdge[];
  assetItems: AssetItem[];
  scopedVariables: ScopedStateVariable[];
  autoFocus?: boolean;
  onUpdateNode: (
    id: string,
    patch: Partial<Pick<BoardNode, 'title' | 'note' | 'assetId' | 'assetIds' | 'promptInput'>>,
  ) => void;
  onUpdateNodeField: <K extends keyof CardFieldConfig>(
    id: string,
    key: K,
    value: CardFieldConfig[K],
  ) => void;
  onCreateAsset?: (categoryId: AssetCategoryId, folderId?: string | null) => AssetItem | void;
  onOpenAssetEditor?: (
    assetId: string,
    options?: { stateId?: string; createNewState?: boolean },
  ) => string | void;
  onOpenNewPropertyModal?: (onCreated?: (entry: ScopedStateVariable) => void) => void;
}

const ALL_ASSET_CATS: AssetCategoryId[] = [
  'characters',
  'objects',
  'backgrounds',
  'interface',
  'effects',
];

function renderMiniAssetThumb(asset: AssetItem) {
  return <AssetThumbnail asset={asset} size="xs" />;
}

function renderDropdownAssetThumb(asset: AssetItem) {
  return <AssetThumbnail asset={asset} size="md" />;
}

function getAssetDropdownSubtitle(asset: AssetItem, lang: Language): string {
  const isZh = lang === 'zh';
  if (asset.categoryId === 'interface') {
    if (asset.interfaceMode === 'text' && asset.typography) {
      const fontInfo = INTERFACE_FONT_MAP[asset.typography.fontId];
      const fontLabel = fontInfo ? (isZh ? fontInfo.labelZh : fontInfo.labelEn) : '';
      return fontLabel ? `${fontLabel} · ${asset.typography.fontSize}px` : `${asset.typography.fontSize}px`;
    }
    const role = getGameUiFolderRole(asset.folderId);
    if (role === 'panels') return isZh ? '面板与窗口' : 'Panels & Windows';
    if (role === 'indicators') return isZh ? '数值指示器' : 'Indicator';
    if (role === 'controls') return isZh ? '交互控件' : 'Control';
    return isZh ? '游戏界面' : 'Game UI';
  }
  const count = asset.states.length;
  if (count > 1) {
    return isZh ? `${count} 个状态` : `${count} states`;
  }
  const activeState =
    asset.states.find((s) => s.id === asset.activeStateId) ?? asset.states[0];
  return activeState?.name || (isZh ? '默认状态' : 'Default');
}

interface FrontAssetPickerProps {
  lang: Language;
  assetItems: AssetItem[];
  preferredCategories: AssetCategoryId[];
  restrictToCategories?: AssetCategoryId[];
  valueLabel: string;
  selectedAssetId?: string;
  placeholder: string;
  accentBorderClass: string;
  accentFocusBorderClass: string;
  accentRowHoverClass: string;
  accentTextClass: string;
  allowClear?: boolean;
  emptyStateMessage?: string;
  onSelectAsset: (asset: AssetItem) => void;
  onSelectCustom: (text: string) => void;
  onClear?: () => void;
  onCreateAsset?: (categoryId: AssetCategoryId, folderId?: string | null) => AssetItem | void;
  onOpenAssetEditor?: (assetId: string) => void;
}

function FrontAssetPicker({
  lang,
  assetItems,
  preferredCategories,
  restrictToCategories,
  valueLabel,
  selectedAssetId,
  placeholder,
  accentBorderClass,
  accentFocusBorderClass,
  accentRowHoverClass,
  accentTextClass,
  allowClear = false,
  emptyStateMessage,
  onSelectAsset,
  onSelectCustom,
  onClear,
  onCreateAsset,
  onOpenAssetEditor,
}: FrontAssetPickerProps) {
  const b = COPY[lang].studio.board;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchRef.current?.focus());
    } else {
      setQuery('');
    }
  }, [open]);

  const categoryLabel = (cat: AssetCategoryId) => {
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
    if (restrictToCategories && restrictToCategories.length > 0) {
      return restrictToCategories;
    }
    const prefSet = new Set(preferredCategories);
    return [
      ...preferredCategories,
      ...ALL_ASSET_CATS.filter((c) => !prefSet.has(c)),
    ];
  }, [preferredCategories, restrictToCategories]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orderedCategories
      .map((cat) => {
        const label = categoryLabel(cat);
        const matchCat = q.length > 0 && label.toLowerCase().includes(q);
        const items = assetItems.filter((a) => {
          if (a.categoryId !== cat) return false;
          if (!q || matchCat) return true;
          return a.name.toLowerCase().includes(q);
        });
        return { categoryId: cat, label, items };
      })
      .filter((g) => g.items.length > 0 || (Boolean(onCreateAsset) && !q));
  }, [assetItems, orderedCategories, query, lang, onCreateAsset]);

  const selectedAsset = selectedAssetId
    ? assetItems.find((a) => a.id === selectedAssetId)
    : undefined;

  const displayLabel = selectedAsset?.name ?? valueLabel;

  const handleCreateInCategory = (cat: AssetCategoryId, folderId?: string) => {
    const created = onCreateAsset?.(cat, folderId ?? null);
    if (created && typeof created === 'object' && 'id' in created) {
      const createdAsset = created as AssetItem;
      onSelectAsset(createdAsset);
      onOpenAssetEditor?.(createdAsset.id);
    }
    setOpen(false);
    setQuery('');
  };

  const trimmedQuery = query.trim();
  const hasExactMatch =
    trimmedQuery.length > 0 &&
    groups.some((g) =>
      g.items.some((item) => item.name.toLowerCase() === trimmedQuery.toLowerCase()),
    );

  return (
    <div ref={rootRef} className="relative flex-1 min-w-0">
      <div
        className={`w-full px-2 py-1.5 rounded-lg bg-white border ${accentBorderClass} text-[11px] flex items-center justify-between gap-1.5 transition-colors`}
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
        >
          {selectedAsset && renderMiniAssetThumb(selectedAsset)}
          <span
            className={`truncate ${
              displayLabel.trim()
                ? 'font-semibold text-[#14244B]'
                : 'font-normal text-[#94A3B8]'
            }`}
          >
            {displayLabel.trim() || placeholder}
          </span>
        </button>

        {allowClear && displayLabel.trim() && onClear && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClear();
            }}
            aria-label="Clear selection"
            className="w-4 h-4 rounded text-[#94A3B8] hover:text-[#475569] hover:bg-black/5 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-2.5 h-2.5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle options"
          className="text-[#64748B] hover:text-[#14244B] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      <CardDropdownPortal
        open={open}
        anchorRef={rootRef}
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
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && trimmedQuery) {
                    e.preventDefault();
                    const allowedSet = new Set(orderedCategories);
                    const exact = assetItems.find(
                      (a) =>
                        allowedSet.has(a.categoryId) &&
                        a.name.toLowerCase() === trimmedQuery.toLowerCase(),
                    );
                    if (exact) {
                      onSelectAsset(exact);
                    } else {
                      onSelectCustom(trimmedQuery);
                    }
                    setOpen(false);
                    setQuery('');
                  }
                }}
                placeholder={placeholder}
                className={`w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white ${accentFocusBorderClass}`}
              />
            </div>
          </div>

          <div className="max-h-48 overflow-y-auto p-1 space-y-0.5">
            {groups.map((group) => (
              <div key={group.categoryId} className="mb-1 last:mb-0 space-y-0.5">
                <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                  {group.label}
                </div>
                {group.items.map((asset) => {
                  const isSelected =
                    selectedAssetId === asset.id ||
                    (!selectedAssetId &&
                      valueLabel.trim().toLowerCase() === asset.name.toLowerCase());
                  return (
                    <div
                      key={asset.id}
                      className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg transition-colors ${
                        isSelected ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectAsset(asset);
                          setOpen(false);
                          setQuery('');
                        }}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer py-0.5 px-0.5"
                      >
                        {renderDropdownAssetThumb(asset)}
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                            {asset.name}
                          </span>
                          <span className="block text-[10px] text-[#64748B] truncate">
                            {getAssetDropdownSubtitle(asset, lang)}
                          </span>
                        </span>
                        {isSelected && (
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
                          title={lang === 'zh' ? '编辑素材' : 'Edit asset'}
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
            ))}

            {trimmedQuery && !hasExactMatch && (
              <button
                type="button"
                onClick={() => {
                  onSelectCustom(trimmedQuery);
                  setOpen(false);
                  setQuery('');
                }}
                className="w-full px-2 py-1.5 rounded-lg text-left text-[11px] text-[#2563EB] hover:bg-[#F8FAFC] font-semibold cursor-pointer border-t border-[#F1F5F9]"
              >
                + “{trimmedQuery}”
              </button>
            )}

            {groups.length === 0 && !trimmedQuery && (
              <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8] leading-snug">
                {emptyStateMessage ?? b.assetNoMatch}
              </div>
            )}
          </div>
        </CardDropdownPortal>
    </div>
  );
}

interface OutcomeNewMultiSelectProps {
  lang: Language;
  assetItems: AssetItem[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  onCreateAsset?: (categoryId: AssetCategoryId, folderId?: string | null) => AssetItem | void;
  onOpenAssetEditor?: (assetId: string) => void;
}

function OutcomeNewMultiSelect({
  lang,
  assetItems,
  selectedIds,
  onChange,
  onCreateAsset,
  onOpenAssetEditor,
}: OutcomeNewMultiSelectProps) {
  const b = COPY[lang].studio.board;
  const isZh = lang === 'zh';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => searchRef.current?.focus());
    } else {
      setQuery('');
    }
  }, [open]);

  const [uiSubtypeOpen, setUiSubtypeOpen] = useState(false);

  useEffect(() => {
    if (!open) setUiSubtypeOpen(false);
  }, [open]);

  const gameUiSubtypes = useMemo(
    () => [
      {
        folderId: GAME_UI_FOLDER_IDS.text,
        label: isZh ? '文本' : 'Text',
        hint: isZh ? '标题、得分、对话文字' : 'Titles, scores, labels',
        Icon: Type,
      },
      {
        folderId: GAME_UI_FOLDER_IDS.indicators,
        label: isZh ? '指示器' : 'Indicators',
        hint: isZh ? '血条、能量条、心形计数' : 'Bars, hearts, counters',
        Icon: Gauge,
      },
      {
        folderId: GAME_UI_FOLDER_IDS.controls,
        label: isZh ? '控件' : 'Controls',
        hint: isZh ? '按钮、摇杆、交互键' : 'Buttons, switches, pads',
        Icon: Gamepad2,
      },
      {
        folderId: GAME_UI_FOLDER_IDS.panels,
        label: isZh ? '面板与窗口' : 'Panels & Windows',
        hint: isZh ? '弹窗、对话框、信息板' : 'Popups, dialogs, HUD boxes',
        Icon: AppWindow,
      },
    ],
    [isZh],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedAssets = useMemo(
    () => selectedIds.map((id) => assetItems.find((a) => a.id === id)).filter(Boolean) as AssetItem[],
    [selectedIds, assetItems],
  );

  const categories = useMemo(
    () => [
      {
        cat: 'objects' as AssetCategoryId,
        label: b.assetCatObjects,
        addLabel: isZh ? '新增物体' : 'New Object',
      },
      {
        cat: 'interface' as AssetCategoryId,
        label: b.assetCatInterface,
        addLabel: isZh ? '新增界面' : 'New Game UI',
      },
      {
        cat: 'effects' as AssetCategoryId,
        label: b.assetCatEffects,
        addLabel: isZh ? '新增特效' : 'New Effect',
      },
    ],
    [b, isZh],
  );

  const q = query.trim().toLowerCase();
  const groups = useMemo(() => {
    return categories
      .map((c) => {
        const matchCat = q.length > 0 && c.label.toLowerCase().includes(q);
        const items = assetItems.filter(
          (a) =>
            a.categoryId === c.cat &&
            (!q || matchCat || a.name.toLowerCase().includes(q)),
        );
        return { ...c, items };
      })
      .filter((g) => g.items.length > 0 || !q);
  }, [categories, assetItems, q]);

  const toggleAsset = (id: string) => {
    if (selectedSet.has(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const handleCreate = (cat: AssetCategoryId, folderId?: string) => {
    const created = onCreateAsset?.(cat, folderId ?? null);
    if (created && typeof created === 'object' && 'id' in created) {
      const createdAsset = created as AssetItem;
      onChange(Array.from(new Set([...selectedIds, createdAsset.id])));
      onOpenAssetEditor?.(createdAsset.id);
    }
    setUiSubtypeOpen(false);
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative flex-1 min-w-0">
      <div className="w-full px-2 py-1.5 rounded-lg bg-white border border-[#A7F3D0] hover:border-[#10B981] text-[11px] flex items-center justify-between gap-1 transition-colors">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex-1 min-w-0 inline-flex items-center gap-1.5 text-left cursor-pointer"
        >
          {selectedAssets.length === 0 ? (
            <span className="text-[#94A3B8] truncate">
              {isZh ? '选择物品 / 游戏界面 / 特效...' : 'Pick objects / Game UI / effects...'}
            </span>
          ) : (
            <div className="flex items-center gap-1 min-w-0 truncate">
              {renderMiniAssetThumb(selectedAssets[0])}
              <span className="truncate font-semibold text-[#14244B]">
                {selectedAssets[0].name}
              </span>
              {selectedAssets.length > 1 && (
                <span className="px-1 py-0.2 rounded bg-[#D1FAE5] text-[#047857] text-[9.5px] font-bold">
                  +{selectedAssets.length - 1}
                </span>
              )}
            </div>
          )}
        </button>

        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange([]);
            }}
            aria-label="Clear all"
            className="w-4 h-4 rounded text-[#94A3B8] hover:text-[#475569] hover:bg-black/5 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-2.5 h-2.5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle options"
          className="text-[#64748B] hover:text-[#14244B] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      <CardDropdownPortal
        open={open}
        anchorRef={rootRef}
        minWidth={240}
        estimatedHeight={290}
        onClose={() => setOpen(false)}
      >
        <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
            <div className="relative">
              <Search
                className="w-3 h-3 text-[#94A3B8] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isZh
                    ? '选择物品 / 游戏界面 / 特效...'
                    : 'Pick objects / Game UI / effects...'
                }
                className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#10B981]"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto p-1 space-y-1">
            {groups.map((group) => (
              <div key={group.cat} className="space-y-0.5">
                <div className="px-2 pt-1 pb-0.5 text-[10px] font-semibold text-[#64748B]">
                  {group.label}
                </div>
                {group.items.map((asset) => {
                  const isChecked = selectedSet.has(asset.id);
                  return (
                    <div
                      key={asset.id}
                      className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg transition-colors ${
                        isChecked ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleAsset(asset.id)}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer py-0.5 px-0.5"
                      >
                        {renderDropdownAssetThumb(asset)}
                        <span className="min-w-0 flex-1">
                          <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                            {asset.name}
                          </span>
                          <span className="block text-[10px] text-[#64748B] truncate">
                            {getAssetDropdownSubtitle(asset, lang)}
                          </span>
                        </span>
                        {isChecked && (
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
                  <div className="pt-0.5 pb-1 border-b border-[#F1F5F9] last:border-b-0">
                    {group.cat === 'interface' ? (
                      <div className="space-y-1">
                        <button
                          type="button"
                          onClick={() => setUiSubtypeOpen((v) => !v)}
                          className="w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{group.addLabel}</span>
                          </span>
                          <ChevronDown
                            className={`w-3 h-3 text-[#2563EB] transition-transform ${
                              uiSubtypeOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                        {uiSubtypeOpen && (
                          <div className="mx-1 p-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-0.5">
                            <div className="px-2 py-0.5 text-[9.5px] font-semibold text-[#64748B]">
                              {isZh ? '选择界面类型' : 'Choose Game UI type'}
                            </div>
                            {gameUiSubtypes.map(({ folderId, label, hint, Icon }) => (
                              <button
                                key={folderId}
                                type="button"
                                onClick={() => handleCreate('interface', folderId)}
                                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-left hover:bg-[#F0F7FF] transition-colors cursor-pointer"
                              >
                                <span className="w-6 h-6 rounded-md bg-white border border-[#E2E8F0] flex items-center justify-center shrink-0 text-[#475569]">
                                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                                    {label}
                                  </span>
                                  <span className="block text-[9.5px] text-[#64748B] truncate">
                                    {hint}
                                  </span>
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleCreate(group.cat)}
                        className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{group.addLabel}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
      </CardDropdownPortal>
    </div>
  );
}

function FrontBehaviorCardPicker({
  lang,
  asset,
  nodes,
  selectedCardId,
  valueLabel,
  onSelectCard,
  onClear,
}: {
  lang: Language;
  asset: AssetItem | undefined;
  nodes: BoardNode[];
  selectedCardId?: string;
  valueLabel: string;
  onSelectCard: (card: BoardNode) => void;
  onClear: () => void;
}) {
  const b = COPY[lang].studio.board;
  const isZh = lang === 'zh';
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);

  const { matching, others } = useMemo(
    () => getMatchingBehaviorCardsForAsset(asset, nodes),
    [asset, nodes],
  );

  const filterList = (list: BoardNode[]) => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) => {
      const lbl = getBehaviorCardDisplayLabel(c, lang).toLowerCase();
      return lbl.includes(q) || c.note.toLowerCase().includes(q);
    });
  };

  const groups = useMemo(() => {
    const m = filterList(matching);
    const o = filterList(others);
    const out: { key: string; label: string; items: BoardNode[] }[] = [];
    if (m.length > 0) {
      out.push({
        key: 'matching',
        label: asset
          ? b.outcomeBehaviorGroupMatching
          : isZh
            ? '已有动作 / 挑战卡片'
            : 'Existing Action / Challenge cards',
        items: m,
      });
    }
    if (o.length > 0) {
      out.push({ key: 'others', label: b.outcomeBehaviorGroupOthers, items: o });
    }
    return out;
  }, [asset, b.outcomeBehaviorGroupMatching, b.outcomeBehaviorGroupOthers, isZh, matching, others, query, lang]);

  const emptyHint =
    asset?.categoryId === 'characters'
      ? b.outcomeBehaviorNoActionHint
      : asset?.categoryId === 'objects'
        ? b.outcomeBehaviorNoChallengeHint
        : isZh
          ? '画板上暂无 Action 或 Challenge 卡片'
          : 'No Action or Challenge cards on board yet';

  return (
    <div ref={rootRef} className="relative flex-1 min-w-0">
      <div className="w-full px-2 py-1.5 rounded-lg bg-white border border-[#A7F3D0] hover:border-[#10B981] text-[11px] flex items-center justify-between gap-1.5 transition-colors">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer"
        >
          <span
            className={`truncate ${
              valueLabel.trim()
                ? 'font-semibold text-[#14244B]'
                : 'font-normal text-[#94A3B8]'
            }`}
          >
            {valueLabel.trim() || b.outcomeBehaviorCardPh}
          </span>
        </button>

        {valueLabel.trim() && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClear();
            }}
            aria-label="Clear behavior card"
            className="w-4 h-4 rounded text-[#94A3B8] hover:text-[#475569] hover:bg-black/5 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-2.5 h-2.5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle behavior cards"
          className="text-[#64748B] hover:text-[#14244B] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      <CardDropdownPortal
        open={open}
        anchorRef={rootRef}
        minWidth={225}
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
              placeholder={b.outcomeBehaviorCardPh}
              className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#10B981]"
            />
          </div>
        </div>
        <div className="max-h-52 overflow-y-auto p-1 space-y-1">
          {groups.length === 0 ? (
            <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8] leading-snug">
              {emptyHint}
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.key} className="space-y-0.5">
                <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                  {group.label}
                </div>
                {group.items.map((card) => {
                  const isSelected = card.id === selectedCardId;
                  const lbl = getBehaviorCardDisplayLabel(card, lang);
                  const subtitle =
                    card.kind === 'action'
                      ? `${isZh ? '动作卡' : 'Action'} · ${resolveActionCardOriginalFields(card, lang).keyBinding}`
                      : `${isZh ? '挑战卡' : 'Challenge'}${card.promptInput?.obstacle ? ` · ${card.promptInput.obstacle}` : ''}`;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        onSelectCard(card);
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#F0F7FF]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                          {lbl}
                        </span>
                        <span className="block text-[10px] text-[#64748B] truncate">
                          {subtitle}
                        </span>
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
      </CardDropdownPortal>
    </div>
  );
}

function renderOutcomeCategoryIcon(
  cat: OutcomeCategory,
  className = 'w-3.5 h-3.5 shrink-0',
) {
  switch (cat) {
    case 'adding':
      return <PackagePlus className={className} aria-hidden="true" />;
    case 'adding-behavior':
      return <Zap className={className} aria-hidden="true" />;
    case 'changing':
      return <RefreshCw className={className} aria-hidden="true" />;
    case 'property':
      return <SlidersHorizontal className={className} aria-hidden="true" />;
  }
}

function OutcomeCategoryDropdown({
  value,
  options,
  onChange,
}: {
  value: OutcomeCategory;
  options: readonly { id: OutcomeCategory; label: string }[];
  onChange: (next: OutcomeCategory) => void;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const current = options.find((opt) => opt.id === value) ?? options[0];

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#A7F3D0] hover:border-[#10B981] text-[11px] font-semibold text-[#047857] flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <span className="text-[#059669] flex items-center justify-center shrink-0">
            {renderOutcomeCategoryIcon(current.id)}
          </span>
          <span className="truncate">{current.label}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#047857]/80 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      <CardDropdownPortal
        open={open}
        anchorRef={rootRef}
        minWidth={210}
        estimatedHeight={190}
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
                  onChange(opt.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-[11px] transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#ECFDF5] text-[#047857] font-semibold'
                    : 'text-[#334155] hover:bg-[#F8FAFC] font-medium'
                }`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span
                    className={`flex items-center justify-center shrink-0 ${
                      active ? 'text-[#059669]' : 'text-[#64748B]'
                    }`}
                  >
                    {renderOutcomeCategoryIcon(opt.id)}
                  </span>
                  <span className="truncate">{opt.label}</span>
                </span>
                {active && (
                  <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </CardDropdownPortal>
    </div>
  );
}

export function CardPromptFront({
  lang,
  node,
  nodes = [],
  edges = [],
  assetItems,
  scopedVariables,
  autoFocus,
  onUpdateNode,
  onUpdateNodeField,
  onCreateAsset,
  onOpenAssetEditor,
  onOpenNewPropertyModal,
}: CardPromptFrontProps) {
  const b = COPY[lang].studio.board;
  const s = COPY[lang].studio.states;
  const firstInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  // Dialogue speaker dropdown state
  const [speakerOpen, setSpeakerOpen] = useState(false);
  const [speakerQuery, setSpeakerQuery] = useState('');
  const speakerRef = useRef<HTMLDivElement | null>(null);

  // Outcome searchable target (Assets + Properties) dropdown state
  const [targetOpen, setTargetOpen] = useState(false);
  const [targetQuery, setTargetQuery] = useState('');
  const targetRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (autoFocus) {
      requestAnimationFrame(() => firstInputRef.current?.focus());
    }
  }, [autoFocus]);

  const speakerAssets = useMemo(
    () =>
      assetItems.filter(
        (a) => a.categoryId === 'characters' || a.categoryId === 'objects',
      ),
    [assetItems],
  );

  const filteredSpeakerGroups = useMemo(() => {
    const q = speakerQuery.trim().toLowerCase();
    const chars = speakerAssets.filter(
      (a) => a.categoryId === 'characters' && (!q || a.name.toLowerCase().includes(q)),
    );
    const objs = speakerAssets.filter(
      (a) => a.categoryId === 'objects' && (!q || a.name.toLowerCase().includes(q)),
    );
    const groups: { key: 'characters' | 'objects'; label: string; items: AssetItem[] }[] = [];
    if (chars.length > 0) {
      groups.push({ key: 'characters', label: b.assetCatCharacters, items: chars });
    }
    if (objs.length > 0) {
      groups.push({ key: 'objects', label: b.assetCatObjects, items: objs });
    }
    return groups;
  }, [b.assetCatCharacters, b.assetCatObjects, speakerAssets, speakerQuery]);

  const prompt: CardPromptInput =
    node.promptInput ?? createDefaultPromptInput(node.kind) ?? { mode: 'template' };

  const patchPrompt = (patch: Partial<CardPromptInput>) => {
    const next: CardPromptInput = { ...prompt, ...patch };
    onUpdateNode(node.id, { promptInput: next });
  };

  /**
   * Swaps a front-slot asset binding cleanly: removes `prevAssetId` if replaced,
   * and binds `nextAssetId` while preserving all other bound assets.
   */
  const swapSlotAsset = (prevAssetId: string | undefined, nextAssetId: string | undefined) => {
    let list = getNodeAssetIds(node);
    if (prevAssetId && prevAssetId !== nextAssetId) {
      list = list.filter((id) => id !== prevAssetId);
    }
    if (nextAssetId && !list.includes(nextAssetId)) {
      list = [...list, nextAssetId];
    }
    return list;
  };

  const categoryLabel = (cat: AssetCategoryId) => {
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

  const outcomePropertyGroups = useMemo(() => {
    const q = targetQuery.trim().toLowerCase();
    const defs = [
      { key: 'global', label: s.groupGlobal },
      { key: 'group', label: s.groupGroups },
      { key: 'characters', label: s.groupCharacters },
      { key: 'objects', label: s.groupObjects },
      { key: 'backgrounds', label: s.groupBackgrounds },
    ];
    return defs
      .map((g) => {
        const matchGroup = q.length > 0 && g.label.toLowerCase().includes(q);
        const items = scopedVariables.filter((v) => {
          const belongs =
            g.key === 'global'
              ? v.scope === 'global'
              : g.key === 'group'
                ? v.scope === 'group'
                : v.scope === 'asset' && v.assetCategoryId === g.key;
          if (!belongs) return false;
          if (!q || matchGroup) return true;
          return (
            v.fullKey.toLowerCase().includes(q) ||
            v.variable.name.toLowerCase().includes(q)
          );
        });
        return { ...g, items };
      })
      .filter((g) => g.items.length > 0);
  }, [s, scopedVariables, targetQuery]);

  // 1. NARRATION — direct narration text input
  if (node.kind === 'flow-control') {
    return (
      <FlowControlCardBody
        lang={lang}
        node={node}
        nodes={nodes}
        edges={edges}
        assetItems={assetItems}
        scopedVariables={scopedVariables}
        onUpdateNode={onUpdateNode}
        onUpdateNodeField={onUpdateNodeField}
      />
    );
  }

  const renderNarrativeChoicesFront = (accent: 'amber' | 'rose') => {
    const rawChoices = node.fields.narrativeChoices;
    const choicesEnabled = Boolean(rawChoices?.enabled);
    const choiceItems = rawChoices?.items ?? [];
    const groupNum =
      rawChoices?.choiceGroupNum ?? getNextNarrativeChoiceGroupNum(nodes, node.id);

    const commitChoices = (next: NarrativeChoicesConfig) => {
      onUpdateNodeField(node.id, 'narrativeChoices', next);
    };

    const handleToggleChoices = (enable: boolean) => {
      if (!enable) {
        commitChoices({
          enabled: false,
          choiceGroupNum: rawChoices?.choiceGroupNum,
          items: choiceItems,
        });
        return;
      }
      const assignedNum =
        rawChoices?.choiceGroupNum ?? getNextNarrativeChoiceGroupNum(nodes, node.id);
      if (choiceItems.length === 0) {
        commitChoices(createDefaultNarrativeChoices(assignedNum));
      } else {
        commitChoices({
          enabled: true,
          choiceGroupNum: assignedNum,
          items: choiceItems.map((item, idx) => ({
            ...item,
            code: formatNarrativeChoiceCode(assignedNum, idx),
          })),
        });
      }
    };

    const handleAddChoice = () => {
      if (choiceItems.length >= MAX_NARRATIVE_CHOICES) return;
      const nextIdx = choiceItems.length;
      commitChoices({
        enabled: true,
        choiceGroupNum: groupNum,
        items: [
          ...choiceItems,
          {
            id: createNarrativeChoiceId(),
            code: formatNarrativeChoiceCode(groupNum, nextIdx),
            text: '',
          },
        ],
      });
    };

    const handleUpdateChoiceText = (choiceId: string, text: string) => {
      commitChoices({
        enabled: true,
        choiceGroupNum: groupNum,
        items: choiceItems.map((c) => (c.id === choiceId ? { ...c, text } : c)),
      });
    };

    const handleRemoveChoice = (choiceId: string) => {
      const remaining = choiceItems
        .filter((c) => c.id !== choiceId)
        .map((c, idx) => ({
          ...c,
          code: formatNarrativeChoiceCode(groupNum, idx),
        }));
      commitChoices({
        enabled: true,
        choiceGroupNum: groupNum,
        items: remaining,
      });
    };

    const activeToggleCls =
      accent === 'rose'
        ? 'bg-[#BE123C] text-white shadow-xs'
        : 'bg-[#B45309] text-white shadow-xs';
    const focusBorderCls =
      accent === 'rose' ? 'focus:border-[#F43F5E]' : 'focus:border-[#F59E0B]';

    return (
      <div className="pt-1.5 border-t border-black/8 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold text-[#475569]">
            {b.secNarrativeChoices}
          </span>
          <div className="grid grid-cols-2 gap-0.5 p-0.5 bg-white/75 rounded-lg border border-black/10 min-w-[100px]">
            <button
              type="button"
              onClick={() => handleToggleChoices(false)}
              className={`py-0.5 px-1.5 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                !choicesEnabled
                  ? 'bg-[#14244B] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#14244B]'
              }`}
            >
              {b.narrativeChoicesNo}
            </button>
            <button
              type="button"
              onClick={() => handleToggleChoices(true)}
              className={`py-0.5 px-1.5 rounded-md text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                choicesEnabled
                  ? activeToggleCls
                  : 'text-[#64748B] hover:text-[#14244B]'
              }`}
            >
              {b.narrativeChoicesYes}
            </button>
          </div>
        </div>

        {choicesEnabled && (
          <div className="space-y-1.5">
            {choiceItems.map((choice) => (
              <div key={choice.id} className="flex items-center gap-1.5">
                <span className="px-1.5 py-1 rounded-md bg-[#F4EFE4] border border-[#DDD4BE] font-mono text-[10px] font-bold text-[#6B5840] shrink-0 min-w-[32px] text-center">
                  {choice.code}
                </span>
                <input
                  type="text"
                  value={choice.text}
                  onChange={(e) => handleUpdateChoiceText(choice.id, e.target.value)}
                  placeholder={b.narrativeChoicesPh}
                  aria-label={choice.code}
                  className={`flex-1 min-w-0 px-2 py-1 text-[11px] font-medium text-[#14244B] placeholder:text-[#94A3B8] bg-white/90 border border-black/10 rounded-md focus:outline-none focus:bg-white ${focusBorderCls}`}
                />
                {choiceItems.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveChoice(choice.id)}
                    title={b.behaviorRemove}
                    aria-label={`${b.behaviorRemove} ${choice.code}`}
                    className="w-5 h-5 rounded-md text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEE2E2] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}

            <div className="flex items-center justify-between gap-2 pt-0.5">
              {choiceItems.length < MAX_NARRATIVE_CHOICES ? (
                <button
                  type="button"
                  onClick={handleAddChoice}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-[#D6C7A9] bg-white/80 hover:bg-[#FAF7F0] hover:border-[#B45309] text-[10px] font-semibold text-[#78350F] transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{b.narrativeChoicesAdd}</span>
                </button>
              ) : (
                <span className="text-[10px] text-[#94A3B8]">
                  {b.narrativeChoicesMaxHint}
                </span>
              )}
              <span className="font-mono tabular-nums text-[10px] text-[#64748B]">
                {choiceItems.length}/{MAX_NARRATIVE_CHOICES}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (node.kind === 'narration') {
    return (
      <div onPointerDown={(e) => e.stopPropagation()} className="px-3 py-2.5 space-y-2">
        <textarea
          ref={(el) => {
            firstInputRef.current = el;
          }}
          rows={3}
          value={node.note}
          onChange={(e) => onUpdateNode(node.id, { note: e.target.value })}
          placeholder={b.narrationPlaceholder}
          className="w-full text-[12px] leading-relaxed text-[#14244B] placeholder:text-[#94A3B8] bg-white/70 border border-black/10 focus:border-[#F59E0B] focus:bg-white rounded-lg px-2.5 py-1.5 resize-none focus:outline-none transition-colors"
        />
        {renderNarrativeChoicesFront('amber')}
      </div>
    );
  }

  // 2. DIALOGUE — speaker picker (auto-binds Character or Object asset) + dialogue text input
  if (node.kind === 'dialogue') {
    const currentSpeakerAsset = speakerAssets.find(
      (c) => c.name.trim().toLowerCase() === node.title.trim().toLowerCase(),
    );

    return (
      <div onPointerDown={(e) => e.stopPropagation()} className="px-3 py-2.5 space-y-2">
        {/* Speaker Name Picker */}
        <div ref={speakerRef} className="relative">
          <button
            type="button"
            onClick={() => setSpeakerOpen((v) => !v)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-white/85 border border-black/10 hover:border-[#F43F5E]/60 text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <span className="text-[10px] font-normal text-[#94A3B8] shrink-0">
                {b.speakerLabel}
              </span>
              {currentSpeakerAsset && renderMiniAssetThumb(currentSpeakerAsset)}
              <span
                className={`truncate ${
                  node.title.trim() ? 'font-semibold text-[#14244B]' : 'text-[#94A3B8]'
                }`}
              >
                {node.title.trim() || b.speakerPlaceholder}
              </span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#64748B] shrink-0" aria-hidden="true" />
          </button>

          <CardDropdownPortal
            open={speakerOpen}
            anchorRef={speakerRef}
            minWidth={210}
            estimatedHeight={240}
            onClose={() => setSpeakerOpen(false)}
          >
            <div className="p-1.5 border-b border-[#F1F5F9] shrink-0">
                <input
                  type="text"
                  autoFocus
                  value={speakerQuery}
                  onChange={(e) => setSpeakerQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && speakerQuery.trim()) {
                      e.preventDefault();
                      const match = speakerAssets.find(
                        (c) => c.name.toLowerCase() === speakerQuery.trim().toLowerCase(),
                      );
                      onUpdateNode(node.id, {
                        title: match ? match.name : speakerQuery.trim(),
                        assetIds: match
                          ? swapSlotAsset(currentSpeakerAsset?.id, match.id)
                          : getNodeAssetIds(node),
                      });
                      setSpeakerOpen(false);
                      setSpeakerQuery('');
                    }
                  }}
                  placeholder={b.speakerCustomPlaceholder}
                  className="w-full px-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#F43F5E]"
                />
              </div>

              <div className="max-h-48 overflow-y-auto py-1">
                {filteredSpeakerGroups.map((group) => (
                  <div key={group.key}>
                    <div className="px-2.5 pt-1 pb-0.5 text-[10px] font-normal text-[#64748B]">
                      {group.label}
                    </div>
                    {group.items.map((item) => {
                      const selected = node.title.trim() === item.name;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onUpdateNode(node.id, {
                              title: item.name,
                              assetIds: swapSlotAsset(currentSpeakerAsset?.id, item.id),
                            });
                            setSpeakerOpen(false);
                            setSpeakerQuery('');
                          }}
                          className={`w-full px-2.5 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 cursor-pointer ${
                            selected
                              ? 'bg-[#FFF1F2] text-[#BE123C] font-semibold'
                              : 'text-[#334155] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            {renderMiniAssetThumb(item)}
                            <span className="truncate">{item.name}</span>
                          </span>
                          {selected && <Check className="w-3 h-3 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                ))}
                {speakerQuery.trim() &&
                  !speakerAssets.some(
                    (c) => c.name.toLowerCase() === speakerQuery.trim().toLowerCase(),
                  ) && (
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateNode(node.id, { title: speakerQuery.trim() });
                        setSpeakerOpen(false);
                        setSpeakerQuery('');
                      }}
                      className="w-full px-2.5 py-1.5 text-left text-[11px] text-[#BE123C] hover:bg-[#FFF1F2] font-medium cursor-pointer"
                    >
                      + “{speakerQuery.trim()}”
                    </button>
                  )}
              </div>
          </CardDropdownPortal>
        </div>

        {/* Dialogue Line Textbox */}
        <textarea
          ref={(el) => {
            firstInputRef.current = el;
          }}
          rows={2}
          value={node.note}
          onChange={(e) => onUpdateNode(node.id, { note: e.target.value })}
          placeholder={b.dialoguePlaceholder}
          className="w-full text-[12px] leading-relaxed text-[#14244B] placeholder:text-[#94A3B8] bg-white/75 border border-black/10 focus:border-[#F43F5E] focus:bg-white rounded-lg px-2.5 py-1.5 resize-none focus:outline-none transition-colors"
        />
        {renderNarrativeChoicesFront('rose')}
      </div>
    );
  }

  // 3. CHALLENGE — guiding question (+ Custom toggle beside question) + searchable [Object] picker + [action]
  if (node.kind === 'challenge') {
    const isCustom = prompt.mode === 'custom';

    return (
      <div onPointerDown={(e) => e.stopPropagation()} className="px-3 py-2.5 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <p className="text-[11px] font-medium text-[#3730A3] leading-snug">
            {b.challengeQuestion}
          </p>
          <button
            type="button"
            onClick={() => patchPrompt({ mode: isCustom ? 'template' : 'custom' })}
            className="text-[10px] font-semibold text-[#4338CA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isCustom ? b.modeTemplate : b.modeCustom}
          </button>
        </div>

        {isCustom ? (
          <textarea
            ref={(el) => {
              firstInputRef.current = el;
            }}
            rows={2}
            value={node.note}
            onChange={(e) => onUpdateNode(node.id, { note: e.target.value })}
            placeholder={b.challengeCustomPh}
            className="w-full text-[12px] leading-relaxed text-[#14244B] placeholder:text-[#94A3B8] bg-white/85 border border-[#C7D2FE] focus:border-[#6366F1] rounded-lg px-2.5 py-1.5 resize-none focus:outline-none"
          />
        ) : (
          <div className="space-y-1.5">
            {/* Searchable Obstacle Asset Picker (Objects only) */}
            <FrontAssetPicker
              lang={lang}
              assetItems={assetItems}
              preferredCategories={['objects']}
              restrictToCategories={['objects']}
              valueLabel={prompt.obstacle ?? ''}
              selectedAssetId={prompt.obstacleAssetId}
              placeholder={b.challengeObstaclePh}
              accentBorderClass="border-[#C7D2FE] hover:border-[#6366F1]"
              accentFocusBorderClass="focus:border-[#6366F1]"
              accentRowHoverClass="hover:bg-[#EEF2FF]"
              accentTextClass="text-[#4338CA]"
              allowClear
              onSelectAsset={(asset) => {
                onUpdateNode(node.id, {
                  promptInput: {
                    ...prompt,
                    mode: 'template',
                    challengeTemplate: 'obstacle-action',
                    obstacle: asset.name,
                    obstacleAssetId: asset.id,
                  },
                  assetIds: swapSlotAsset(prompt.obstacleAssetId, asset.id),
                });
              }}
              onSelectCustom={(text) => {
                onUpdateNode(node.id, {
                  promptInput: {
                    ...prompt,
                    mode: 'template',
                    challengeTemplate: 'obstacle-action',
                    obstacle: text,
                    obstacleAssetId: undefined,
                  },
                  assetIds: swapSlotAsset(prompt.obstacleAssetId, undefined),
                });
              }}
              onClear={() => {
                onUpdateNode(node.id, {
                  promptInput: {
                    ...prompt,
                    obstacle: '',
                    obstacleAssetId: undefined,
                  },
                  assetIds: swapSlotAsset(prompt.obstacleAssetId, undefined),
                });
              }}
              onCreateAsset={onCreateAsset}
              onOpenAssetEditor={onOpenAssetEditor}
            />

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#4338CA] shrink-0">
                {b.challengeIsWord}
              </span>
              <input
                ref={(el) => {
                  firstInputRef.current = el;
                }}
                type="text"
                value={prompt.obstacleAction ?? ''}
                onChange={(e) => patchPrompt({ obstacleAction: e.target.value })}
                placeholder={b.challengeDoingPh}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] font-medium text-[#14244B] placeholder:text-[#94A3B8] bg-white border border-[#C7D2FE] focus:border-[#6366F1] rounded-lg focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // 4. ACTION — guiding question + searchable [Character optional] picker + [concrete move] OR custom text
  if (node.kind === 'action') {
    const isCustom = prompt.mode === 'custom';

    return (
      <div onPointerDown={(e) => e.stopPropagation()} className="px-3 py-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-medium text-[#0369A1] leading-snug">
            {b.actionQuestion}
          </p>
          <button
            type="button"
            onClick={() => patchPrompt({ mode: isCustom ? 'template' : 'custom' })}
            className="text-[10px] font-semibold text-[#0369A1] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isCustom ? b.modeTemplate : b.modeCustom}
          </button>
        </div>

        {isCustom ? (
          <textarea
            ref={(el) => {
              firstInputRef.current = el;
            }}
            rows={2}
            value={node.note}
            onChange={(e) => onUpdateNode(node.id, { note: e.target.value })}
            placeholder={b.actionCustomPh}
            className="w-full text-[12px] leading-relaxed text-[#14244B] placeholder:text-[#94A3B8] bg-white/85 border border-[#BAE6FD] focus:border-[#0EA5E9] rounded-lg px-2.5 py-1.5 resize-none focus:outline-none"
          />
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-[#0369A1] shrink-0">{b.actionPrefix}</span>
              <FrontAssetPicker
                lang={lang}
                assetItems={assetItems}
                preferredCategories={['characters']}
                restrictToCategories={['characters']}
                valueLabel={prompt.actorName ?? ''}
                selectedAssetId={prompt.actorAssetId}
                placeholder={b.actionActorPh}
                accentBorderClass="border-[#BAE6FD] hover:border-[#0EA5E9]"
                accentFocusBorderClass="focus:border-[#0EA5E9]"
                accentRowHoverClass="hover:bg-[#F0F9FF]"
                accentTextClass="text-[#0369A1]"
                allowClear
                onSelectAsset={(asset) => {
                  onUpdateNode(node.id, {
                    promptInput: {
                      ...prompt,
                      mode: 'template',
                      actorName: asset.name,
                      actorAssetId: asset.id,
                    },
                    assetIds: swapSlotAsset(prompt.actorAssetId, asset.id),
                  });
                }}
                onSelectCustom={(text) => {
                  onUpdateNode(node.id, {
                    promptInput: {
                      ...prompt,
                      mode: 'template',
                      actorName: text,
                      actorAssetId: undefined,
                    },
                    assetIds: swapSlotAsset(prompt.actorAssetId, undefined),
                  });
                }}
                onClear={() => {
                  onUpdateNode(node.id, {
                    promptInput: {
                      ...prompt,
                      actorName: '',
                      actorAssetId: undefined,
                    },
                    assetIds: swapSlotAsset(prompt.actorAssetId, undefined),
                  });
                }}
                onCreateAsset={onCreateAsset}
                onOpenAssetEditor={onOpenAssetEditor}
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-[#0369A1] shrink-0">{b.actionToWord}</span>
              <input
                ref={(el) => {
                  firstInputRef.current = el;
                }}
                type="text"
                value={prompt.playerAction ?? ''}
                onChange={(e) => patchPrompt({ playerAction: e.target.value })}
                placeholder={b.actionVerbPh}
                className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] font-medium text-[#14244B] placeholder:text-[#94A3B8] bg-white border border-[#BAE6FD] focus:border-[#0EA5E9] rounded-lg focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // 5. OUTCOME — 3 switchable categories (Adding / Existing Changed / Properties) + top-right Custom mode toggle
  if (node.kind === 'outcome') {
    const isCustom = prompt.mode === 'custom';
    const outcomeCategory = resolveOutcomeCategory({
      promptInput: prompt,
      fields: node.fields,
    });
    const addingKind: OutcomeAddingKind = resolveOutcomeAddingKind({ promptInput: prompt });
    const changingKind: OutcomeChangingKind = prompt.outcomeChangingKind ?? 'appearance';

    const headerQuestion =
      outcomeCategory === 'adding'
        ? addingKind === 'behavior'
          ? b.outcomeNewBehaviorQuestion
          : b.outcomeAddingQuestion
        : outcomeCategory === 'changing'
          ? b.outcomeChangingQuestion
          : b.outcomePropertyQuestion;

    // Board/Group-scoped assets (characters & objects only show ones present on the Design Board or inside this Group)
    const scopedOutcomeAssets = filterAssetsForOutcomeScope(
      node,
      nodes,
      assetItems,
      ['characters', 'objects'],
    );
    const scopedOutcomeNodes = getScopedNodesForOutcome(node, nodes);
    const { assets: challengeLinkedObjects } = getChallengeLinkedObjectsForOutcome(
      node,
      nodes,
      assetItems,
    );
    const emptyScopedAssetsMsg = node.parentId
      ? b.outcomeGroupNoScopedAssets
      : b.outcomeBoardNoScopedAssets;
    const emptyScopedObjectsMsg = node.parentId
      ? b.outcomeGroupNoScopedObjects
      : b.outcomeBoardNoScopedObjects;
    const emptyChallengeObjectsMsg = node.parentId
      ? b.outcomeGroupNoChallengeObjects
      : b.outcomeBoardNoChallengeObjects;

    const handleSwitchOutcomeCategory = (nextCat: OutcomeCategory) => {
      onUpdateNode(node.id, {
        promptInput: {
          ...prompt,
          mode: 'template',
          outcomeCategory: nextCat,
          outcomeMode: undefined,
        },
      });
    };

    const handleOutcomeAddingTextChange = (text: string) => {
      const lower = text.trim().toLowerCase();
      const eligible = assetItems.filter(
        (a) =>
          a.categoryId === 'objects' ||
          a.categoryId === 'interface' ||
          a.categoryId === 'effects',
      );
      const matchedIds: string[] = [];
      if (lower.length >= 2) {
        for (const asset of eligible) {
          const aName = asset.name.trim().toLowerCase();
          if (aName.length >= 2 && (lower.includes(aName) || aName.includes(lower))) {
            matchedIds.push(asset.id);
            continue;
          }
          if (
            (asset.interfaceMode as string) === 'panels' &&
            /弹窗|对话框|对话窗|通知|公告|panel|dialog|window|popup|message|toast/.test(lower)
          ) {
            matchedIds.push(asset.id);
          } else if (
            asset.categoryId === 'effects' &&
            /特效|粒子|闪光|发光|火焰|爆炸|星星|effect|sparkle|glow|confetti|flash/.test(lower)
          ) {
            matchedIds.push(asset.id);
          }
        }
      }
      const prevAutoSet = new Set(prompt.outcomeAutoAssetIds ?? []);
      const manualKept = getNodeAssetIds(node).filter((id) => !prevAutoSet.has(id));
      const nextAssetIds = Array.from(new Set([...manualKept, ...matchedIds]));
      onUpdateNode(node.id, {
        promptInput: {
          ...prompt,
          mode: 'template',
          outcomeCategory: 'adding',
          outcomeAddingText: text,
          outcomeAutoAssetIds: matchedIds,
        },
        assetIds: nextAssetIds,
      });
    };

    const changingAssetId =
      prompt.outcomeChangingTargetAssetId ?? node.fields.outcomeChangingAssetId;
    const changingAsset = changingAssetId
      ? assetItems.find((a) => a.id === changingAssetId)
      : undefined;
    const changingLabel =
      prompt.outcomeChangingTargetLabel?.trim() || changingAsset?.name || '';

    const prevPropVarAssetId =
      prompt.outcomeTargetKind === 'variable' && prompt.outcomeTargetRef
        ? scopedVariables.find((v) => v.variable.id === prompt.outcomeTargetRef)?.assetId
        : undefined;

    const selectOutcomeVariable = (entry: ScopedStateVariable) => {
      onUpdateNode(node.id, {
        promptInput: {
          ...prompt,
          mode: 'template',
          outcomeCategory: 'property',
          outcomeTargetLabel: entry.fullKey,
          outcomeTargetKind: 'variable',
          outcomeTargetRef: entry.variable.id,
        },
        assetIds: swapSlotAsset(prevPropVarAssetId, entry.assetId),
      });
      setTargetOpen(false);
      setTargetQuery('');
    };

    const boundAssetIds = getNodeAssetIds(node);
    const selectedAddingAssets = boundAssetIds
      .map((id) => assetItems.find((a) => a.id === id))
      .filter((a): a is AssetItem => Boolean(a));
    const panelAssetsWithContentSlot = selectedAddingAssets.filter(
      (a) =>
        a.categoryId === 'interface' &&
        (a.folderId === GAME_UI_FOLDER_IDS.panels ||
          getGameUiFolderRole(a.folderId) === 'panels') &&
        a.contentSlot?.enabled !== false,
    );

    return (
      <div onPointerDown={(e) => e.stopPropagation()} className="px-3 py-2.5 space-y-2">
        {/* 3-Category Dropdown with Leading Icons (New Assets / Change Assets / Change Properties) */}
        <OutcomeCategoryDropdown
          value={outcomeCategory}
          options={[
            { id: 'adding', label: b.outcomeCatAdding },
            { id: 'changing', label: b.outcomeCatChanging },
            { id: 'property', label: b.outcomeCatProperty },
          ]}
          onChange={(nextCat) => {
            if (nextCat !== outcomeCategory) {
              handleSwitchOutcomeCategory(nextCat);
            }
          }}
        />

        {/* Question header + Custom toggle right beside it */}
        <div className="flex items-start justify-between gap-2">
          <p className="text-[11px] font-medium text-[#047857] leading-snug">
            {headerQuestion}
          </p>
          <button
            type="button"
            onClick={() => patchPrompt({ mode: isCustom ? 'template' : 'custom' })}
            className="text-[10px] font-semibold text-[#047857] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isCustom ? b.modeTemplate : b.modeCustom}
          </button>
        </div>

        {isCustom ? (
          <textarea
            ref={(el) => {
              firstInputRef.current = el;
            }}
            rows={2}
            value={node.note}
            onChange={(e) => onUpdateNode(node.id, { note: e.target.value })}
            placeholder={b.outcomeCustomPh}
            className="w-full text-[12px] leading-relaxed text-[#14244B] placeholder:text-[#94A3B8] bg-white/85 border border-[#A7F3D0] focus:border-[#10B981] rounded-lg px-2.5 py-1.5 resize-none focus:outline-none"
          />
        ) : (
          <div className="space-y-2">
            {/* Category 1: New Assets (Sub-tabs: Appearance vs Behavior) */}
            {outcomeCategory === 'adding' && (
              <div className="space-y-1.5">
                {/* Sub-tabs: Appearance (Add objects/UI/effects) vs Behavior (Object adds a new behavior) */}
                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'appearance' as OutcomeAddingKind, label: b.outcomeChangingTypeAppearance },
                      { id: 'behavior' as OutcomeAddingKind, label: b.outcomeChangingTypeBehavior },
                    ] as const
                  ).map((opt) => {
                    const active = addingKind === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateNode(node.id, {
                            promptInput: {
                              ...prompt,
                              mode: 'template',
                              outcomeCategory: 'adding',
                              outcomeAddingKind: opt.id,
                            },
                          })
                        }
                        className={`px-1.5 py-1 rounded-md text-[10px] font-semibold border transition-colors truncate cursor-pointer ${
                          active
                            ? 'bg-[#047857] border-[#047857] text-white'
                            : 'bg-white border-[#A7F3D0] text-[#047857] hover:bg-[#ECFDF5]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {addingKind === 'appearance' ? (
                  <>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#047857] shrink-0">
                        {b.outcomeAddingPrefix}
                      </span>
                      <OutcomeNewMultiSelect
                        lang={lang}
                        assetItems={assetItems}
                        selectedIds={boundAssetIds}
                        onChange={(nextIds) => {
                          const nextNames = nextIds
                            .map((id) => assetItems.find((a) => a.id === id)?.name)
                            .filter((n): n is string => Boolean(n));
                          onUpdateNode(node.id, {
                            assetIds: nextIds,
                            promptInput: {
                              ...prompt,
                              mode: 'template',
                              outcomeCategory: 'adding',
                              outcomeAddingKind: 'appearance',
                              outcomeAddingText: nextNames.join(', '),
                            },
                          });
                        }}
                        onCreateAsset={onCreateAsset}
                        onOpenAssetEditor={onOpenAssetEditor}
                      />
                      <span className="text-[11px] font-semibold text-[#047857] shrink-0">
                        {b.outcomeAddingToTheGame}
                      </span>
                    </div>

                    {selectedAddingAssets.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {selectedAddingAssets.map((asset) => {
                          return (
                            <span
                              key={asset.id}
                              className="inline-flex items-center gap-1 pl-1 pr-1 py-0.5 rounded-md bg-white border border-[#A7F3D0] text-[10px] font-semibold text-[#047857] max-w-full"
                            >
                              <AssetThumbnail asset={asset} size="xs" />
                              <span className="truncate max-w-[120px]">{asset.name}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextIds = boundAssetIds.filter((id) => id !== asset.id);
                                  const nextNames = nextIds
                                    .map((id) => assetItems.find((a) => a.id === id)?.name)
                                    .filter((n): n is string => Boolean(n));
                                  onUpdateNode(node.id, {
                                    assetIds: nextIds,
                                    promptInput: {
                                      ...prompt,
                                      mode: 'template',
                                      outcomeCategory: 'adding',
                                      outcomeAddingKind: 'appearance',
                                      outcomeAddingText: nextNames.join(', '),
                                    },
                                  });
                                }}
                                aria-label={`Remove ${asset.name}`}
                                className="w-3.5 h-3.5 rounded hover:bg-[#ECFDF5] text-[#64748B] hover:text-[#DC2626] flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" aria-hidden="true" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {/* Dedicated Panel `msg` input when a Panels & Windows asset with Content Slot is picked */}
                    {panelAssetsWithContentSlot.map((panelAsset) => {
                      const currentMsg = node.fields.outcomePanelMessages?.[panelAsset.id] ?? '';
                      return (
                        <div
                          key={panelAsset.id}
                          className="p-2 rounded-lg bg-[#ECFDF5]/80 border border-[#A7F3D0] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-semibold text-[#047857]">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">
                                {panelAssetsWithContentSlot.length > 1
                                  ? `${b.outcomePanelMsgLabel} (${panelAsset.name})`
                                  : b.outcomePanelMsgLabel}
                              </span>
                            </span>
                          </div>
                          <input
                            type="text"
                            value={currentMsg}
                            onChange={(e) => {
                              const prevMsgs = node.fields.outcomePanelMessages ?? {};
                              onUpdateNodeField(node.id, 'outcomePanelMessages', {
                                ...prevMsgs,
                                [panelAsset.id]: e.target.value,
                              });
                            }}
                            placeholder={b.outcomePanelMsgPh}
                            className="w-full px-2.5 py-1 text-[11px] text-[#14244B] placeholder:text-[#94A3B8] bg-white border border-[#A7F3D0] focus:border-[#10B981] rounded-md focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </>
                ) : (() => {
                  const objAsset =
                    changingAsset && changingAsset.categoryId === 'objects'
                      ? changingAsset
                      : undefined;

                  return (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 min-w-0">
                          <FrontAssetPicker
                            lang={lang}
                            assetItems={scopedOutcomeAssets}
                            preferredCategories={['objects']}
                            restrictToCategories={['objects']}
                            valueLabel={objAsset ? objAsset.name : ''}
                            selectedAssetId={objAsset?.id}
                            placeholder={b.outcomeNewBehaviorTargetPh}
                            emptyStateMessage={emptyScopedObjectsMsg}
                            accentBorderClass="border-[#A7F3D0] hover:border-[#10B981]"
                            accentFocusBorderClass="focus:border-[#10B981]"
                            accentRowHoverClass="hover:bg-[#ECFDF5]"
                            accentTextClass="text-[#047857]"
                            allowClear
                            onSelectAsset={(asset) => {
                              onUpdateNode(node.id, {
                                promptInput: {
                                  ...prompt,
                                  mode: 'template',
                                  outcomeCategory: 'adding',
                                  outcomeAddingKind: 'behavior',
                                  outcomeChangingTargetAssetId: asset.id,
                                  outcomeChangingTargetLabel: asset.name,
                                },
                              });
                              onUpdateNodeField(node.id, 'outcomeChangingAssetId', asset.id);
                            }}
                            onSelectCustom={(text) => {
                              onUpdateNode(node.id, {
                                promptInput: {
                                  ...prompt,
                                  mode: 'template',
                                  outcomeCategory: 'adding',
                                  outcomeAddingKind: 'behavior',
                                  outcomeChangingTargetAssetId: undefined,
                                  outcomeChangingTargetLabel: text,
                                },
                              });
                            }}
                            onClear={() => {
                              onUpdateNode(node.id, {
                                promptInput: {
                                  ...prompt,
                                  outcomeChangingTargetAssetId: undefined,
                                  outcomeChangingTargetLabel: '',
                                },
                              });
                              onUpdateNodeField(node.id, 'outcomeChangingAssetId', undefined);
                            }}
                            onOpenAssetEditor={onOpenAssetEditor}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-[#047857] shrink-0">
                          {b.outcomeNewBehaviorPrefix}
                        </span>
                      </div>

                      <input
                        ref={(el) => {
                          firstInputRef.current = el;
                        }}
                        type="text"
                        value={prompt.outcomeNewBehaviorText ?? ''}
                        onChange={(e) =>
                          onUpdateNode(node.id, {
                            promptInput: {
                              ...prompt,
                              mode: 'template',
                              outcomeCategory: 'adding',
                              outcomeAddingKind: 'behavior',
                              outcomeNewBehaviorText: e.target.value,
                            },
                          })
                        }
                        placeholder={b.outcomeNewBehaviorPh}
                        className="w-full px-2.5 py-1.5 text-[11px] font-medium text-[#14244B] placeholder:text-[#94A3B8] bg-white border border-[#A7F3D0] focus:border-[#10B981] rounded-lg focus:outline-none"
                      />
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Category 2: Changing Existing Things */}
            {outcomeCategory === 'changing' && (
              <div className="space-y-1.5">
                {/* Step 1: Select what aspect changed (Appearance / Behavior / Spawning) */}
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'appearance' as OutcomeChangingKind, label: b.outcomeChangingTypeAppearance },
                      { id: 'behavior' as OutcomeChangingKind, label: b.outcomeChangingTypeBehavior },
                      { id: 'spawning' as OutcomeChangingKind, label: b.outcomeChangingTypeSpawning },
                    ] as const
                  ).map((opt) => {
                    const active = changingKind === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          onUpdateNode(node.id, {
                            promptInput: {
                              ...prompt,
                              mode: 'template',
                              outcomeCategory: 'changing',
                              outcomeChangingKind: opt.id,
                            },
                          })
                        }
                        className={`px-1.5 py-1 rounded-md text-[10px] font-semibold border transition-colors truncate cursor-pointer ${
                          active
                            ? 'bg-[#047857] border-[#047857] text-white'
                            : 'bg-white border-[#A7F3D0] text-[#047857] hover:bg-[#ECFDF5]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {/* Step 2: Fill-in for Appearance, Behavior, OR Placeholder for Spawning */}
                {changingKind === 'appearance' ? (
                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 min-w-0">
                      <FrontAssetPicker
                        lang={lang}
                        assetItems={scopedOutcomeAssets}
                        preferredCategories={['characters', 'objects', 'backgrounds']}
                        restrictToCategories={['characters', 'objects', 'backgrounds']}
                        valueLabel={changingLabel}
                        selectedAssetId={changingAssetId}
                        placeholder={b.outcomeChangingTargetPh}
                        emptyStateMessage={emptyScopedAssetsMsg}
                        accentBorderClass="border-[#A7F3D0] hover:border-[#10B981]"
                        accentFocusBorderClass="focus:border-[#10B981]"
                        accentRowHoverClass="hover:bg-[#ECFDF5]"
                        accentTextClass="text-[#047857]"
                        allowClear
                        onSelectAsset={(asset) => {
                          onUpdateNode(node.id, {
                            promptInput: {
                              ...prompt,
                              mode: 'template',
                              outcomeCategory: 'changing',
                              outcomeChangingKind: 'appearance',
                              outcomeChangingTargetAssetId: asset.id,
                              outcomeChangingTargetLabel: asset.name,
                            },
                          });
                          onUpdateNodeField(node.id, 'outcomeChangingAssetId', asset.id);
                        }}
                        onSelectCustom={(text) => {
                          onUpdateNode(node.id, {
                            promptInput: {
                              ...prompt,
                              mode: 'template',
                              outcomeCategory: 'changing',
                              outcomeChangingKind: 'appearance',
                              outcomeChangingTargetAssetId: undefined,
                              outcomeChangingTargetLabel: text,
                            },
                          });
                        }}
                        onClear={() => {
                          onUpdateNode(node.id, {
                            promptInput: {
                              ...prompt,
                              outcomeChangingTargetAssetId: undefined,
                              outcomeChangingTargetLabel: '',
                            },
                          });
                          onUpdateNodeField(node.id, 'outcomeChangingAssetId', undefined);
                        }}
                        onOpenAssetEditor={onOpenAssetEditor}
                      />
                    </div>
                    <input
                      ref={(el) => {
                        firstInputRef.current = el;
                      }}
                      type="text"
                      value={prompt.outcomeChangingText ?? ''}
                      onChange={(e) =>
                        onUpdateNode(node.id, {
                          promptInput: {
                            ...prompt,
                            mode: 'template',
                            outcomeCategory: 'changing',
                            outcomeChangingKind: 'appearance',
                            outcomeChangingText: e.target.value,
                          },
                        })
                      }
                      placeholder={b.outcomeChangingPh}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] font-medium text-[#14244B] placeholder:text-[#94A3B8] bg-white border border-[#A7F3D0] focus:border-[#10B981] rounded-lg focus:outline-none"
                    />
                  </div>
                ) : changingKind === 'behavior' ? (() => {
                  const behCard = prompt.outcomeBehaviorCardId
                    ? nodes.find((n) => n.id === prompt.outcomeBehaviorCardId)
                    : undefined;
                  const behCardLabel =
                    (behCard ? getBehaviorCardDisplayLabel(behCard, lang) : '') ||
                    (prompt.outcomeBehaviorCardLabel ?? '');
                  const behAsset =
                    changingAsset &&
                    (changingAsset.categoryId === 'characters' ||
                      changingAsset.categoryId === 'objects')
                      ? changingAsset
                      : undefined;
                  const changePh =
                    behAsset?.categoryId === 'characters'
                      ? b.outcomeBehaviorChangeCharPh
                      : behAsset?.categoryId === 'objects'
                        ? b.outcomeBehaviorChangeObjPh
                        : b.outcomeBehaviorChangePh;

                  return (
                    <div className="space-y-1.5">
                      {/* Row 1: "[character/object]" 的 "[existing action/challenge card]" */}
                      <div className="flex items-center gap-1">
                        <div className="flex-1 min-w-0">
                          <FrontAssetPicker
                            lang={lang}
                            assetItems={scopedOutcomeAssets}
                            preferredCategories={['characters', 'objects']}
                            restrictToCategories={['characters', 'objects']}
                            valueLabel={behAsset ? behAsset.name : changingLabel}
                            selectedAssetId={behAsset?.id}
                            placeholder={b.outcomeBehaviorTargetPh}
                            emptyStateMessage={emptyScopedAssetsMsg}
                            accentBorderClass="border-[#A7F3D0] hover:border-[#10B981]"
                            accentFocusBorderClass="focus:border-[#10B981]"
                            accentRowHoverClass="hover:bg-[#ECFDF5]"
                            accentTextClass="text-[#047857]"
                            allowClear
                            onSelectAsset={(asset) => {
                              const { matching, others } = getMatchingBehaviorCardsForAsset(
                                asset,
                                nodes,
                              );
                              const autoCard = matching[0] ?? others[0];
                              onUpdateNode(node.id, {
                                promptInput: {
                                  ...prompt,
                                  mode: 'template',
                                  outcomeCategory: 'changing',
                                  outcomeChangingKind: 'behavior',
                                  outcomeChangingTargetAssetId: asset.id,
                                  outcomeChangingTargetLabel: asset.name,
                                  outcomeBehaviorCardId: autoCard?.id,
                                  outcomeBehaviorCardLabel: autoCard
                                    ? getBehaviorCardDisplayLabel(autoCard, lang)
                                    : '',
                                },
                              });
                              onUpdateNodeField(node.id, 'outcomeChangingAssetId', asset.id);
                            }}
                            onSelectCustom={(text) => {
                              onUpdateNode(node.id, {
                                promptInput: {
                                  ...prompt,
                                  mode: 'template',
                                  outcomeCategory: 'changing',
                                  outcomeChangingKind: 'behavior',
                                  outcomeChangingTargetAssetId: undefined,
                                  outcomeChangingTargetLabel: text,
                                },
                              });
                            }}
                            onClear={() => {
                              onUpdateNode(node.id, {
                                promptInput: {
                                  ...prompt,
                                  outcomeChangingTargetAssetId: undefined,
                                  outcomeChangingTargetLabel: '',
                                  outcomeBehaviorCardId: undefined,
                                  outcomeBehaviorCardLabel: '',
                                },
                              });
                              onUpdateNodeField(node.id, 'outcomeChangingAssetId', undefined);
                            }}
                            onOpenAssetEditor={onOpenAssetEditor}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-[#047857] shrink-0">
                          {b.outcomeBehaviorPossessive}
                        </span>
                        <FrontBehaviorCardPicker
                          lang={lang}
                          asset={behAsset}
                          nodes={scopedOutcomeNodes}
                          selectedCardId={prompt.outcomeBehaviorCardId}
                          valueLabel={behCardLabel}
                          onSelectCard={(card) => {
                            const lbl = getBehaviorCardDisplayLabel(card, lang);
                            // If no asset picked yet, auto-bind the card's primary Character / Object
                            let inferredAssetId = behAsset?.id;
                            let inferredAssetLabel = behAsset?.name ?? changingLabel;
                            if (!inferredAssetId) {
                              const candidateAssetId =
                                card.kind === 'action'
                                  ? card.promptInput?.actorAssetId ??
                                    getNodeAssetIds(card).find(
                                      (aid) =>
                                        assetItems.find((a) => a.id === aid)?.categoryId ===
                                        'characters',
                                    )
                                  : card.promptInput?.obstacleAssetId ??
                                    getNodeAssetIds(card).find(
                                      (aid) =>
                                        assetItems.find((a) => a.id === aid)?.categoryId ===
                                        'objects',
                                    );
                              const foundAsset = candidateAssetId
                                ? assetItems.find((a) => a.id === candidateAssetId)
                                : undefined;
                              if (foundAsset) {
                                inferredAssetId = foundAsset.id;
                                inferredAssetLabel = foundAsset.name;
                                onUpdateNodeField(
                                  node.id,
                                  'outcomeChangingAssetId',
                                  foundAsset.id,
                                );
                              }
                            }
                            onUpdateNode(node.id, {
                              promptInput: {
                                ...prompt,
                                mode: 'template',
                                outcomeCategory: 'changing',
                                outcomeChangingKind: 'behavior',
                                ...(inferredAssetId
                                  ? {
                                      outcomeChangingTargetAssetId: inferredAssetId,
                                      outcomeChangingTargetLabel: inferredAssetLabel,
                                    }
                                  : {}),
                                outcomeBehaviorCardId: card.id,
                                outcomeBehaviorCardLabel: lbl,
                              },
                            });
                          }}
                          onClear={() => {
                            onUpdateNode(node.id, {
                              promptInput: {
                                ...prompt,
                                outcomeBehaviorCardId: undefined,
                                outcomeBehaviorCardLabel: '',
                              },
                            });
                          }}
                        />
                      </div>

                      {/* Row 2: "有了什么改变" (auto-matches effects & parameters) */}
                      <input
                        ref={(el) => {
                          firstInputRef.current = el;
                        }}
                        type="text"
                        value={prompt.outcomeBehaviorChangeText ?? ''}
                        onChange={(e) =>
                          onUpdateNode(node.id, {
                            promptInput: {
                              ...prompt,
                              mode: 'template',
                              outcomeCategory: 'changing',
                              outcomeChangingKind: 'behavior',
                              outcomeBehaviorChangeText: e.target.value,
                            },
                          })
                        }
                        placeholder={changePh}
                        className="w-full px-2.5 py-1.5 text-[11px] font-medium text-[#14244B] placeholder:text-[#94A3B8] bg-white border border-[#A7F3D0] focus:border-[#10B981] rounded-lg focus:outline-none"
                      />
                    </div>
                  );
                })() : (() => {
                  // Spawning fill-in: "[Object with Challenge card] 的出现方式 [发生什么变化]"
                  const spawnAsset = challengeLinkedObjects.find(
                    (a) => a.id === changingAssetId,
                  );

                  return (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 min-w-0">
                          <FrontAssetPicker
                            lang={lang}
                            assetItems={challengeLinkedObjects}
                            preferredCategories={['objects']}
                            restrictToCategories={['objects']}
                            valueLabel={spawnAsset ? spawnAsset.name : ''}
                            selectedAssetId={spawnAsset?.id}
                            placeholder={b.outcomeSpawningTargetPh}
                            emptyStateMessage={emptyChallengeObjectsMsg}
                            accentBorderClass="border-[#A7F3D0] hover:border-[#10B981]"
                            accentFocusBorderClass="focus:border-[#10B981]"
                            accentRowHoverClass="hover:bg-[#ECFDF5]"
                            accentTextClass="text-[#047857]"
                            allowClear
                            onSelectAsset={(asset) => {
                              onUpdateNode(node.id, {
                                promptInput: {
                                  ...prompt,
                                  mode: 'template',
                                  outcomeCategory: 'changing',
                                  outcomeChangingKind: 'spawning',
                                  outcomeChangingTargetAssetId: asset.id,
                                  outcomeChangingTargetLabel: asset.name,
                                },
                              });
                              onUpdateNodeField(node.id, 'outcomeChangingAssetId', asset.id);
                            }}
                            onSelectCustom={(text) => {
                              onUpdateNode(node.id, {
                                promptInput: {
                                  ...prompt,
                                  mode: 'template',
                                  outcomeCategory: 'changing',
                                  outcomeChangingKind: 'spawning',
                                  outcomeChangingTargetAssetId: undefined,
                                  outcomeChangingTargetLabel: text,
                                },
                              });
                            }}
                            onClear={() => {
                              onUpdateNode(node.id, {
                                promptInput: {
                                  ...prompt,
                                  outcomeChangingTargetAssetId: undefined,
                                  outcomeChangingTargetLabel: '',
                                },
                              });
                              onUpdateNodeField(node.id, 'outcomeChangingAssetId', undefined);
                            }}
                            onOpenAssetEditor={onOpenAssetEditor}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-[#047857] shrink-0">
                          {b.outcomeSpawningPossessive}
                        </span>
                      </div>

                      <input
                        ref={(el) => {
                          firstInputRef.current = el;
                        }}
                        type="text"
                        value={prompt.outcomeSpawningChangeText ?? ''}
                        onChange={(e) =>
                          onUpdateNode(node.id, {
                            promptInput: {
                              ...prompt,
                              mode: 'template',
                              outcomeCategory: 'changing',
                              outcomeChangingKind: 'spawning',
                              outcomeSpawningChangeText: e.target.value,
                            },
                          })
                        }
                        placeholder={b.outcomeSpawningChangePh}
                        className="w-full px-2.5 py-1.5 text-[11px] font-medium text-[#14244B] placeholder:text-[#94A3B8] bg-white border border-[#A7F3D0] focus:border-[#10B981] rounded-lg focus:outline-none"
                      />
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Category 3: Property Change (Properties-only picker grouped by category) */}
            {outcomeCategory === 'property' && (
              <div className="space-y-1.5">
                <div ref={targetRef} className="relative">
                  <div className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#A7F3D0] hover:border-[#10B981] text-[11px] flex items-center justify-between gap-1.5 transition-colors">
                    <button
                      type="button"
                      onClick={() => setTargetOpen((v) => !v)}
                      className="flex-1 min-w-0 inline-flex items-center gap-1.5 text-left cursor-pointer"
                    >
                      <span
                        className={`truncate ${
                          prompt.outcomeTargetLabel?.trim()
                            ? 'font-semibold text-[#14244B]'
                            : 'text-[#94A3B8]'
                        }`}
                      >
                        {prompt.outcomeTargetLabel?.trim() || b.outcomeTargetPh}
                      </span>
                    </button>
                    {prompt.outcomeTargetLabel?.trim() && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateNode(node.id, {
                            promptInput: {
                              ...prompt,
                              outcomeTargetLabel: '',
                              outcomeTargetKind: 'variable',
                              outcomeTargetRef: undefined,
                            },
                            assetIds: swapSlotAsset(prevPropVarAssetId, undefined),
                          });
                        }}
                        aria-label="Clear target"
                        className="w-4 h-4 rounded text-[#94A3B8] hover:text-[#475569] hover:bg-black/5 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTargetOpen((v) => !v)}
                      aria-label="Toggle property options"
                      className="text-[#64748B] hover:text-[#14244B] flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${targetOpen ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <CardDropdownPortal
                    open={targetOpen}
                    anchorRef={targetRef}
                    minWidth={220}
                    estimatedHeight={260}
                    onClose={() => setTargetOpen(false)}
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
                            value={targetQuery}
                            onChange={(e) => setTargetQuery(e.target.value)}
                            placeholder={b.propSearchPh}
                            className="w-full pl-6 pr-2 py-1 text-[11px] text-[#14244B] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md focus:outline-none focus:bg-white focus:border-[#10B981]"
                          />
                        </div>
                      </div>

                      <div className="max-h-52 overflow-y-auto p-1 space-y-0.5">
                        {outcomePropertyGroups.length === 0 ? (
                          <div className="px-3 py-3 text-center text-[11px] text-[#94A3B8]">
                            {scopedVariables.length === 0 ? b.propNoneAvailable : b.assetNoMatch}
                          </div>
                        ) : (
                          outcomePropertyGroups.map((group) => (
                            <div key={group.key} className="mb-1 last:mb-0 space-y-0.5">
                              <div className="px-2 pt-1 pb-0.5 text-[10px] font-medium text-[#64748B]">
                                {group.label}
                              </div>
                              {group.items.map((entry) => {
                                const isSelected =
                                  prompt.outcomeTargetKind === 'variable' &&
                                  prompt.outcomeTargetRef === entry.variable.id;
                                const typeText =
                                  entry.variable.type === 'number'
                                    ? s.typeNumber
                                    : entry.variable.type === 'timer'
                                      ? s.typeTimer
                                      : entry.variable.type === 'boolean'
                                        ? s.typeBoolean
                                        : entry.variable.type === 'choice'
                                          ? s.typeChoice
                                          : s.typeText;
                                return (
                                  <button
                                    key={entry.variable.id}
                                    type="button"
                                    onClick={() => selectOutcomeVariable(entry)}
                                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#F0F7FF]'
                                        : 'hover:bg-[#F8FAFC]'
                                    }`}
                                  >
                                    <span className="min-w-0 flex-1">
                                      <span className="block text-[11px] font-semibold text-[#14244B] truncate">
                                        {entry.fullKey}
                                      </span>
                                      <span className="block text-[10px] text-[#64748B] truncate">
                                        {typeText}
                                      </span>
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
                        <div className="border-t border-[#E2E8F0] p-1 bg-[#F8FAFC]">
                          <button
                            type="button"
                            onClick={() => {
                              setTargetOpen(false);
                              setTargetQuery('');
                              onOpenNewPropertyModal((entry) => {
                                selectOutcomeVariable(entry);
                              });
                            }}
                            className="w-full flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold text-[#2563EB] hover:bg-white transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{lang === 'zh' ? '新增属性' : 'New Property'}</span>
                          </button>
                        </div>
                      )}
                  </CardDropdownPortal>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-[#047857] shrink-0">
                    {b.outcomeWillWord}
                  </span>
                  <input
                    ref={(el) => {
                      firstInputRef.current = el;
                    }}
                    type="text"
                    value={prompt.outcomeChange ?? ''}
                    onChange={(e) =>
                      onUpdateNode(node.id, {
                        promptInput: {
                          ...prompt,
                          mode: 'template',
                          outcomeCategory: 'property',
                          outcomeChange: e.target.value,
                        },
                      })
                    }
                    placeholder={b.outcomeChangePh}
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-[11px] font-medium text-[#14244B] placeholder:text-[#94A3B8] bg-white border border-[#A7F3D0] focus:border-[#10B981] rounded-lg focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return null;
}
