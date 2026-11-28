import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent as ReactDragEvent,
} from 'react';
import {
  Check,
  Film,
  Gauge,
  Image as ImageIcon,
  LayoutGrid,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  Type,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { COPY, type Language } from '../../../shared/i18n';
import {
  FIXED_ASSET_CATEGORIES,
  INTERFACE_FONT_MAP,
  createDefaultIndicatorConfig,
  createDefaultTypography,
  detectMediaKindFromFile,
  readFileAsMediaUrl,
  type AssetCategoryId,
  type AssetItem,
  type IndicatorConfig,
  type InterfaceTypography,
  type MediaAssetEntry,
  type MediaAssetKind,
} from './assetLibraryModel';
import { IndicatorPreview } from './IndicatorPreview';

export type ReuseTargetSlot =
  | 'visual'
  | 'audio'
  | 'emptyBarUrl'
  | 'fillBarUrl'
  | 'fullIconUrl'
  | 'emptyIconUrl'
  | 'typography'
  | 'indicator';

interface UsageRef {
  assetId: string;
  assetName: string;
  categoryId: AssetCategoryId;
  accentColor: string;
  detailLabel: string;
}

interface UnifiedMediaRow {
  id: string;
  name: string;
  kind: MediaAssetKind;
  url?: string;
  source: 'uploaded' | 'builtin';
  uploadedEntryId?: string;
  typography?: InterfaceTypography;
  indicator?: IndicatorConfig;
  usedBy: UsageRef[];
}

export interface AllAssetsPickTarget {
  assetId: string;
  assetName: string;
  slot: ReuseTargetSlot;
  slotLabel: string;
}

export interface MediaRenameTarget {
  uploadedEntryId?: string;
  url?: string;
  kind: MediaAssetKind;
  usedByAssetIds: string[];
}

interface AllAssetsModalProps {
  lang: Language;
  assetItems: AssetItem[];
  mediaAssets: MediaAssetEntry[];
  pickingTarget?: AllAssetsPickTarget | null;
  onClearPickingTarget?: () => void;
  onClose: () => void;
  onUploadMediaAssets: (entries: MediaAssetEntry[]) => void;
  onDeleteMediaAsset: (entryId: string) => void;
  onRenameMediaAsset: (target: MediaRenameTarget, nextName: string) => void;
  onApplyMediaToObject: (
    targetAssetId: string,
    slot: ReuseTargetSlot,
    payload: {
      url?: string;
      name: string;
      kind: MediaAssetKind;
      typography?: InterfaceTypography;
      indicator?: IndicatorConfig;
    },
  ) => void;
  onSelectObjectAsset: (assetId: string) => void;
}

export function AllAssetsModal({
  lang,
  assetItems,
  mediaAssets,
  pickingTarget = null,
  onClearPickingTarget,
  onClose,
  onUploadMediaAssets,
  onDeleteMediaAsset,
  onRenameMediaAsset,
  onApplyMediaToObject,
  onSelectObjectAsset,
}: AllAssetsModalProps) {
  const t = COPY[lang].studio.assets;
  const b = COPY[lang].studio.board;

  const [activeTab, setActiveTab] = useState<'all' | MediaAssetKind>(() => {
    if (!pickingTarget) return 'all';
    if (pickingTarget.slot === 'audio') return 'sound';
    return 'image';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [playingRowId, setPlayingRowId] = useState<string | null>(null);
  const [assignMenuRowId, setAssignMenuRowId] = useState<string | null>(null);
  const [indicatorSlotTarget, setIndicatorSlotTarget] = useState<{
    rowId: string;
    targetAssetId: string;
  } | null>(null);
  const [recentAutoTag, setRecentAutoTag] = useState<string | null>(null);
  const [renamingRowId, setRenamingRowId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  const categoryColorMap = useMemo(() => {
    const map = new Map<AssetCategoryId, string>();
    FIXED_ASSET_CATEGORIES.forEach((c) => map.set(c.id, c.accentColor));
    return map;
  }, []);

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

  // Build unified index of uploaded files + media currently in assetItems, with cross-object usage
  const unifiedRows = useMemo<UnifiedMediaRow[]>(() => {
    const rowsByKey = new Map<string, UnifiedMediaRow>();

    const makeMediaKey = (kind: MediaAssetKind, url?: string, idFallback?: string) => {
      if (url && (kind === 'image' || kind === 'animation' || kind === 'sound')) {
        return `${kind}::${url}`;
      }
      return `${kind}::${idFallback ?? ''}`;
    };

    // 1. Seed with explicit uploaded media library entries
    for (const entry of mediaAssets) {
      const key = makeMediaKey(entry.kind, entry.url, entry.id);
      if (!rowsByKey.has(key)) {
        rowsByKey.set(key, {
          id: entry.id,
          name: entry.name,
          kind: entry.kind,
          url: entry.url,
          source: entry.source,
          uploadedEntryId: entry.id,
          usedBy: [],
        });
      }
    }

    const pushUsage = (
      key: string,
      rowBase: Omit<UnifiedMediaRow, 'usedBy'>,
      usage: UsageRef,
    ) => {
      let existing = rowsByKey.get(key);
      if (!existing) {
        existing = { ...rowBase, usedBy: [] };
        rowsByKey.set(key, existing);
      }
      const alreadyListed = existing.usedBy.some(
        (u) => u.assetId === usage.assetId && u.detailLabel === usage.detailLabel,
      );
      if (!alreadyListed) {
        existing.usedBy.push(usage);
      }
    };

    // 2. Scan all objects across the 5 categories
    for (const asset of assetItems) {
      const accentColor = categoryColorMap.get(asset.categoryId) ?? '#64748B';
      const uiMode =
        asset.categoryId === 'interface' ? (asset.interfaceMode ?? 'text') : 'image';

      if (asset.categoryId === 'interface' && uiMode === 'text') {
        const typo = asset.typography ?? createDefaultTypography(asset.name, lang);
        const key = makeMediaKey('text', undefined, `text-${asset.id}`);
        pushUsage(
          key,
          {
            id: `media-text-${asset.id}`,
            name: typo.text || asset.name,
            kind: 'text',
            source: 'builtin',
            typography: typo,
          },
          {
            assetId: asset.id,
            assetName: asset.name,
            categoryId: asset.categoryId,
            accentColor,
            detailLabel: 'Text',
          },
        );
      } else if (asset.categoryId === 'interface' && uiMode === 'indicator') {
        const cfg = asset.indicator ?? createDefaultIndicatorConfig();
        const dispKey = makeMediaKey('visual-display', undefined, `disp-${asset.id}`);
        pushUsage(
          dispKey,
          {
            id: `media-disp-${asset.id}`,
            name: asset.name,
            kind: 'visual-display',
            source: 'builtin',
            indicator: cfg,
          },
          {
            assetId: asset.id,
            assetName: asset.name,
            categoryId: asset.categoryId,
            accentColor,
            detailLabel:
              cfg.displayType === 'continuous-bar'
                ? 'Continuous Bar'
                : 'Separated Units',
          },
        );

        // Also link custom images used inside Indicator sub-slots if uploaded/registered
        const indicatorImageSlots: Array<{ url: string; label: string; name?: string }> =
          cfg.displayType === 'continuous-bar'
            ? [
                { url: cfg.emptyBarUrl, label: t.allAssetsSlotEmptyBar, name: cfg.emptyBarName },
                { url: cfg.fillBarUrl, label: t.allAssetsSlotFillBar, name: cfg.fillBarName },
              ]
            : [
                { url: cfg.fullIconUrl, label: t.allAssetsSlotFullIcon, name: cfg.fullIconName },
                { url: cfg.emptyIconUrl, label: t.allAssetsSlotEmptyIcon, name: cfg.emptyIconName },
              ];

        for (const sub of indicatorImageSlots) {
          if (!sub.url) continue;
          const imgKey = makeMediaKey('image', sub.url);
          if (rowsByKey.has(imgKey) || sub.name) {
            pushUsage(
              imgKey,
              {
                id: `media-ind-${asset.id}-${sub.label}`,
                name: sub.name || `${asset.name} · ${sub.label}`,
                kind: 'image',
                url: sub.url,
                source: 'builtin',
              },
              {
                assetId: asset.id,
                assetName: asset.name,
                categoryId: asset.categoryId,
                accentColor,
                detailLabel: sub.label,
              },
            );
          }
        }
      } else {
        for (const slot of asset.states) {
          if (slot.mediaUrl) {
            const mediaKind: MediaAssetKind =
              slot.mediaKind === 'video' ||
              (slot.mediaFileName && /\.gif$/i.test(slot.mediaFileName))
                ? 'animation'
                : 'image';
            const key = makeMediaKey(mediaKind, slot.mediaUrl);
            pushUsage(
              key,
              {
                id: `media-vis-${asset.id}-${slot.id}`,
                name: slot.mediaFileName || asset.name,
                kind: mediaKind,
                url: slot.mediaUrl,
                source: 'builtin',
              },
              {
                assetId: asset.id,
                assetName: asset.name,
                categoryId: asset.categoryId,
                accentColor,
                detailLabel: asset.states.length > 1 ? slot.name : t.allAssetsSlotVisual,
              },
            );
          }

          if (slot.audioUrl) {
            const audioKey = makeMediaKey('sound', slot.audioUrl);
            pushUsage(
              audioKey,
              {
                id: `media-aud-${asset.id}-${slot.id}`,
                name: slot.audioFileName || `${asset.name} SFX`,
                kind: 'sound',
                url: slot.audioUrl,
                source: 'builtin',
              },
              {
                assetId: asset.id,
                assetName: asset.name,
                categoryId: asset.categoryId,
                accentColor,
                detailLabel:
                  asset.states.length > 1
                    ? `${slot.name} · ${t.allAssetsSlotAudio}`
                    : t.allAssetsSlotAudio,
              },
            );
          }
        }
      }
    }

    return Array.from(rowsByKey.values()).sort((a, b) => {
      if (a.source !== b.source) return a.source === 'uploaded' ? -1 : 1;
      return b.usedBy.length - a.usedBy.length;
    });
  }, [assetItems, categoryColorMap, lang, mediaAssets, t]);

  const countsByKind = useMemo(() => {
    const counts: Record<'all' | MediaAssetKind, number> = {
      all: unifiedRows.length,
      image: 0,
      sound: 0,
      animation: 0,
      text: 0,
      'visual-display': 0,
    };
    for (const row of unifiedRows) {
      counts[row.kind] += 1;
    }
    return counts;
  }, [unifiedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedRows.filter((row) => {
      if (activeTab !== 'all' && row.kind !== activeTab) return false;
      if (!q) return true;
      if (row.name.toLowerCase().includes(q)) return true;
      if (row.usedBy.some((u) => u.assetName.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [activeTab, searchQuery, unifiedRows]);

  const kindLabel = (kind: MediaAssetKind): string => {
    switch (kind) {
      case 'image':
        return t.allAssetsTabImage;
      case 'sound':
        return t.allAssetsTabSound;
      case 'animation':
        return t.allAssetsTabAnimation;
      case 'text':
        return t.allAssetsTabText;
      case 'visual-display':
        return t.allAssetsTabVisualDisplay;
    }
  };

  const handleFilesSelected = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;

    const created: MediaAssetEntry[] = [];
    for (const file of list) {
      const kind = detectMediaKindFromFile(file);
      const url = await readFileAsMediaUrl(file);
      created.push({
        id: `media-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        kind,
        url,
        mimeType: file.type,
        createdAt: Date.now(),
        source: 'uploaded',
      });
    }
    onUploadMediaAssets(created);
    if (created.length === 1) {
      setRecentAutoTag(`${created[0].name} → ${kindLabel(created[0].kind)}`);
      window.setTimeout(() => setRecentAutoTag(null), 3200);
    }
  };

  const handleInputUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      await handleFilesSelected(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = async (e: ReactDragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files?.length) {
      await handleFilesSelected(e.dataTransfer.files);
    }
  };

  const togglePlaySound = (row: UnifiedMediaRow) => {
    if (!row.url) return;
    if (playingRowId === row.id && audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
      setPlayingRowId(null);
      return;
    }
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    const audio = new Audio(row.url);
    audioPlayerRef.current = audio;
    setPlayingRowId(row.id);
    audio.onended = () => setPlayingRowId(null);
    audio.onerror = () => setPlayingRowId(null);
    void audio.play().catch(() => setPlayingRowId(null));
  };

  const getCompatibleTargets = (row: UnifiedMediaRow): AssetItem[] => {
    if (row.kind === 'text') {
      return assetItems.filter(
        (a) => a.categoryId === 'interface' && (a.interfaceMode ?? 'text') === 'text',
      );
    }
    if (row.kind === 'visual-display') {
      return assetItems.filter(
        (a) => a.categoryId === 'interface' && a.interfaceMode === 'indicator',
      );
    }
    if (row.kind === 'sound') {
      return assetItems;
    }
    // image / animation can apply to visual objects OR indicator component slots
    return assetItems.filter(
      (a) => !(a.categoryId === 'interface' && (a.interfaceMode ?? 'text') === 'text'),
    );
  };

  const handlePickTargetObject = (row: UnifiedMediaRow, target: AssetItem) => {
    if (
      (row.kind === 'image' || row.kind === 'animation') &&
      target.categoryId === 'interface' &&
      target.interfaceMode === 'indicator'
    ) {
      setIndicatorSlotTarget({ rowId: row.id, targetAssetId: target.id });
      return;
    }

    const slot: ReuseTargetSlot =
      row.kind === 'sound'
        ? 'audio'
        : row.kind === 'text'
          ? 'typography'
          : row.kind === 'visual-display'
            ? 'indicator'
            : 'visual';

    onApplyMediaToObject(target.id, slot, {
      url: row.url,
      name: row.name,
      kind: row.kind,
      typography: row.typography,
      indicator: row.indicator,
    });
    setAssignMenuRowId(null);
    setIndicatorSlotTarget(null);
  };

  const isRowCompatibleWithPickingTarget = (row: UnifiedMediaRow): boolean => {
    if (!pickingTarget) return false;
    if (pickingTarget.slot === 'audio') {
      return row.kind === 'sound' && Boolean(row.url);
    }
    if (pickingTarget.slot === 'typography') {
      return row.kind === 'text';
    }
    if (pickingTarget.slot === 'indicator') {
      return row.kind === 'visual-display';
    }
    return (row.kind === 'image' || row.kind === 'animation') && Boolean(row.url);
  };

  const handleApplyToPickingTarget = (row: UnifiedMediaRow) => {
    if (!pickingTarget) return;
    onApplyMediaToObject(pickingTarget.assetId, pickingTarget.slot, {
      url: row.url,
      name: row.name,
      kind: row.kind,
      typography: row.typography,
      indicator: row.indicator,
    });
    onClose();
  };

  const commitRenameRow = (row: UnifiedMediaRow) => {
    const trimmed = renameDraft.trim();
    setRenamingRowId(null);
    if (!trimmed || trimmed === row.name) return;
    onRenameMediaAsset(
      {
        uploadedEntryId: row.uploadedEntryId,
        url: row.url,
        kind: row.kind,
        usedByAssetIds: Array.from(new Set(row.usedBy.map((u) => u.assetId))),
      },
      trimmed,
    );
  };

  const tabs: Array<{ id: 'all' | MediaAssetKind; label: string }> = [
    { id: 'all', label: t.allAssetsTabAll },
    { id: 'image', label: t.allAssetsTabImage },
    { id: 'sound', label: t.allAssetsTabSound },
    { id: 'animation', label: t.allAssetsTabAnimation },
    { id: 'text', label: t.allAssetsTabText },
    { id: 'visual-display', label: t.allAssetsTabVisualDisplay },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.allAssetsTitle}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*,audio/*,video/*"
        className="hidden"
        onChange={handleInputUpload}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`w-full max-w-4xl max-h-[86vh] bg-white rounded-2xl border shadow-[0_24px_60px_rgba(20,36,75,0.22)] flex flex-col overflow-hidden transition-colors ${
          isDragOver ? 'border-[#4E9AE3] ring-2 ring-[#4E9AE3]/30' : 'border-[#E2E8F0]'
        }`}
      >
        {/* Top Modal Header */}
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#14244B] flex items-center justify-center shrink-0">
              <LayoutGrid className="w-4.5 h-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-lg text-[#14244B] truncate">
                {t.allAssetsTitle}
              </h2>
              <p className="text-xs text-[#64748B] truncate">{t.allAssetsSubtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.allAssetsUploadBtn}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={COPY[lang].studio.closeModalBtn}
              className="w-8 h-8 rounded-lg text-[#64748B] hover:text-[#14244B] hover:bg-[#F1F5F9] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Picking Context Banner (when opened via card's Library button) */}
        {pickingTarget && (
          <div className="px-6 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <span className="text-[#475569] font-medium shrink-0">
                {t.allAssetsPickingFor}:
              </span>
              <span className="font-bold text-[#14244B] truncate">
                {pickingTarget.assetName} · {pickingTarget.slotLabel}
              </span>
            </div>
            {onClearPickingTarget && (
              <button
                type="button"
                onClick={onClearPickingTarget}
                className="px-2.5 py-1 rounded-lg bg-white border border-[#CBD5E1] hover:border-[#14244B] text-[11px] font-semibold text-[#14244B] transition-colors shrink-0 cursor-pointer"
              >
                {t.allAssetsCancelPickBtn}
              </button>
            )}
          </div>
        )}

        {/* Search & Category Tabs Bar */}
        <div className="px-6 py-3 border-b border-[#E2E8F0] bg-[#FAFBFD] space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search
                className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.allAssetsSearchPh}
                className="w-full pl-9 pr-3 py-2 text-xs text-[#14244B] bg-white border border-[#CBD5E1] rounded-xl focus:outline-none focus:border-[#4E9AE3]"
              />
            </div>

            {recentAutoTag ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-semibold text-[#047857]">
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-[260px]">{recentAutoTag}</span>
              </div>
            ) : (
              <span className="text-[11px] text-[#64748B]">
                {t.allAssetsAutoClassified}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#14244B] text-white border-[#14244B]'
                      : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#94A3B8] hover:text-[#14244B]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-white/80' : 'text-[#94A3B8]'
                    }`}
                  >
                    {countsByKind[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body Grid / List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2.5">
          {filteredRows.length === 0 ? (
            <div className="py-14 px-6 rounded-2xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-center space-y-2">
              <div className="text-sm font-semibold text-[#14244B]">{t.allAssetsEmpty}</div>
              <p className="text-xs text-[#64748B] max-w-md mx-auto">
                {t.allAssetsEmptyHint}
              </p>
            </div>
          ) : (
            filteredRows.map((row) => {
              const isMenuOpen = assignMenuRowId === row.id;
              const compatibleTargets = isMenuOpen ? getCompatibleTargets(row) : [];
              const pickingIndSlot =
                indicatorSlotTarget?.rowId === row.id
                  ? compatibleTargets.find((a) => a.id === indicatorSlotTarget.targetAssetId)
                  : null;

              return (
                <div
                  key={row.id}
                  className="p-3.5 rounded-xl border border-[#E2E8F0] bg-white hover:border-[#CBD5E1] transition-colors flex flex-col sm:flex-row sm:items-center gap-3.5"
                >
                  {/* Thumbnail */}
                  <div className="w-16 h-16 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden flex items-center justify-center shrink-0 p-1.5">
                    {row.kind === 'image' && row.url && (
                      <img
                        src={row.url}
                        alt={row.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain"
                      />
                    )}
                    {row.kind === 'animation' && (
                      <div className="flex flex-col items-center justify-center text-[#059669] gap-1">
                        {row.url && /\.gif/i.test(row.name) ? (
                          <img
                            src={row.url}
                            alt={row.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <Film className="w-6 h-6" aria-hidden="true" />
                        )}
                      </div>
                    )}
                    {row.kind === 'sound' && (
                      <button
                        type="button"
                        onClick={() => togglePlaySound(row)}
                        aria-label={t.editor.playPreview}
                        className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                          playingRowId === row.id
                            ? 'bg-[#14244B] text-white'
                            : 'bg-[#EFF6FF] text-[#2563EB] hover:bg-[#DBEAFE]'
                        }`}
                      >
                        {playingRowId === row.id ? (
                          <Pause className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Play className="w-4 h-4 ml-0.5" aria-hidden="true" />
                        )}
                      </button>
                    )}
                    {row.kind === 'text' && row.typography && (
                      <span
                        style={{
                          fontFamily: INTERFACE_FONT_MAP[row.typography.fontId].cssFamily,
                          color:
                            row.typography.textColor === '#FFFFFF'
                              ? '#14244B'
                              : row.typography.textColor,
                        }}
                        className="text-sm font-bold truncate max-w-full"
                      >
                        Aa
                      </span>
                    )}
                    {row.kind === 'visual-display' && row.indicator && (
                      <div className="w-full px-0.5">
                        <IndicatorPreview
                          config={row.indicator}
                          currentValue={3}
                          minValue={0}
                          maxValue={5}
                          compact
                        />
                      </div>
                    )}
                  </div>

                  {/* Metadata + Used-by Objects */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {renamingRowId === row.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => commitRenameRow(row)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRenameRow(row);
                            if (e.key === 'Escape') setRenamingRowId(null);
                          }}
                          aria-label={t.allAssetsRename}
                          className="px-2 py-0.5 text-sm font-bold text-[#14244B] bg-[#F8FAFC] border border-[#4E9AE3] rounded-md focus:outline-none min-w-[160px] max-w-[260px]"
                        />
                      ) : (
                        <>
                          <span
                            onDoubleClick={() => {
                              setRenamingRowId(row.id);
                              setRenameDraft(row.name);
                            }}
                            title={t.allAssetsRename}
                            className="text-sm font-bold text-[#14244B] truncate max-w-[260px] cursor-text"
                          >
                            {row.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingRowId(row.id);
                              setRenameDraft(row.name);
                            }}
                            title={t.allAssetsRename}
                            aria-label={t.allAssetsRename}
                            className="w-6 h-6 rounded-md text-[#94A3B8] hover:text-[#14244B] hover:bg-[#F1F5F9] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </>
                      )}
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[10.5px] font-semibold text-[#475569]">
                        {row.kind === 'image' && <ImageIcon className="w-3 h-3" aria-hidden="true" />}
                        {row.kind === 'sound' && <Volume2 className="w-3 h-3" aria-hidden="true" />}
                        {row.kind === 'animation' && <Film className="w-3 h-3" aria-hidden="true" />}
                        {row.kind === 'text' && <Type className="w-3 h-3" aria-hidden="true" />}
                        {row.kind === 'visual-display' && <Gauge className="w-3 h-3" aria-hidden="true" />}
                        <span>{kindLabel(row.kind)}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-medium text-[#64748B] shrink-0">
                        {t.allAssetsUsedIn}:
                      </span>
                      {row.usedBy.length === 0 ? (
                        <span className="text-[11px] text-[#94A3B8] italic">
                          {t.allAssetsUnused}
                        </span>
                      ) : (
                        row.usedBy.map((usage) => (
                          <button
                            key={`${usage.assetId}-${usage.detailLabel}`}
                            type="button"
                            onClick={() => {
                              onSelectObjectAsset(usage.assetId);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0] hover:border-[#93C5FD] text-[11px] font-medium text-[#14244B] transition-colors cursor-pointer"
                          >
                            <span
                              style={{ backgroundColor: usage.accentColor }}
                              className="w-2 h-2 rounded-full shrink-0"
                            />
                            <span className="truncate max-w-[140px]">{usage.assetName}</span>
                            <span className="text-[10px] text-[#64748B]">
                              · {usage.detailLabel}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Actions: Apply (if pickingTarget) or Reuse in Object + Remove uploaded */}
                  <div className="relative flex items-center gap-1.5 shrink-0">
                    {pickingTarget && isRowCompatibleWithPickingTarget(row) && (
                      <button
                        type="button"
                        onClick={() => handleApplyToPickingTarget(row)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.allAssetsApplyPickBtn}</span>
                      </button>
                    )}

                    {!pickingTarget && (
                      <button
                        type="button"
                        onClick={() => {
                          setIndicatorSlotTarget(null);
                          setAssignMenuRowId((prev) => (prev === row.id ? null : row.id));
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white hover:border-[#14244B] text-xs font-semibold text-[#14244B] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.allAssetsUseInBtn}</span>
                      </button>
                    )}

                    {row.uploadedEntryId && row.source === 'uploaded' && (
                      <button
                        type="button"
                        onClick={() => onDeleteMediaAsset(row.uploadedEntryId!)}
                        title={t.allAssetsRemoveMedia}
                        aria-label={t.allAssetsRemoveMedia}
                        className="w-8 h-8 rounded-lg text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2] flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}

                    {isMenuOpen && (
                      <div className="absolute right-0 top-full mt-1.5 z-50 w-64 bg-white rounded-xl border border-[#CBD5E1] shadow-[0_14px_34px_rgba(15,23,42,0.18)] p-2 space-y-1">
                        {pickingIndSlot ? (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between px-1.5 py-1 border-b border-[#F1F5F9]">
                              <span className="text-[11px] font-semibold text-[#14244B] truncate">
                                {pickingIndSlot.name} · {t.allAssetsPickSlotTitle}
                              </span>
                              <button
                                type="button"
                                onClick={() => setIndicatorSlotTarget(null)}
                                className="text-[10px] text-[#64748B] hover:text-[#14244B] cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                            {(
                              (pickingIndSlot.indicator?.displayType ?? 'continuous-bar') ===
                              'continuous-bar'
                                ? [
                                    { key: 'emptyBarUrl' as const, label: t.allAssetsSlotEmptyBar },
                                    { key: 'fillBarUrl' as const, label: t.allAssetsSlotFillBar },
                                  ]
                                : [
                                    { key: 'fullIconUrl' as const, label: t.allAssetsSlotFullIcon },
                                    { key: 'emptyIconUrl' as const, label: t.allAssetsSlotEmptyIcon },
                                  ]
                            ).map((slotChoice) => (
                              <button
                                key={slotChoice.key}
                                type="button"
                                onClick={() => {
                                  onApplyMediaToObject(
                                    pickingIndSlot.id,
                                    slotChoice.key,
                                    {
                                      url: row.url,
                                      name: row.name,
                                      kind: row.kind,
                                    },
                                  );
                                  setIndicatorSlotTarget(null);
                                  setAssignMenuRowId(null);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium text-[#14244B] hover:bg-[#EFF6FF] cursor-pointer"
                              >
                                {slotChoice.label}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <>
                            <div className="px-1.5 py-1 text-[10.5px] font-semibold text-[#64748B]">
                              {t.allAssetsPickObjectPh}
                            </div>
                            <div className="max-h-52 overflow-y-auto space-y-0.5">
                              {compatibleTargets.map((target) => {
                                const dotColor =
                                  categoryColorMap.get(target.categoryId) ?? '#64748B';
                                return (
                                  <button
                                    key={target.id}
                                    type="button"
                                    onClick={() => handlePickTargetObject(row, target)}
                                    className="w-full px-2 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 hover:bg-[#F8FAFC] text-[#14244B] cursor-pointer"
                                  >
                                    <span className="inline-flex items-center gap-2 min-w-0">
                                      <span
                                        style={{ backgroundColor: dotColor }}
                                        className="w-2 h-2 rounded-full shrink-0"
                                      />
                                      <span className="truncate font-medium">
                                        {target.name}
                                      </span>
                                    </span>
                                    <span className="text-[10px] text-[#94A3B8] shrink-0">
                                      {categoryLabel(target.categoryId)}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
