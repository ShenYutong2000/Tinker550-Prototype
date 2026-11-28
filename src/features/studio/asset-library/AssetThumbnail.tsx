import { Film } from 'lucide-react';
import {
  FIXED_ASSET_CATEGORIES,
  INTERFACE_FONT_MAP,
  createDefaultIndicatorConfig,
  type AssetItem,
} from './assetLibraryModel';
import {
  buildCssFilterString,
  getStaticOpacity,
} from './effects/visualEffectsModel';
import { IndicatorPreview } from './IndicatorPreview';

export type AssetThumbnailSize = 'xs' | 'sm' | 'md';

interface AssetThumbnailProps {
  asset: AssetItem;
  size?: AssetThumbnailSize;
  className?: string;
}

const SIZE_STYLES: Record<
  AssetThumbnailSize,
  {
    box: string;
    imgPad: string;
    textSize: string;
    indicatorWrap: string;
    filmIcon: string;
    fallbackDot: string;
  }
> = {
  xs: {
    box: 'w-4 h-4 rounded',
    imgPad: 'p-[1px]',
    textSize: 'text-[8px]',
    indicatorWrap: 'w-4 h-4 scale-[0.78]',
    filmIcon: 'w-2.5 h-2.5',
    fallbackDot: 'w-2 h-2',
  },
  sm: {
    box: 'w-5 h-5 rounded-md',
    imgPad: 'p-0.5',
    textSize: 'text-[9px]',
    indicatorWrap: 'w-4 h-4 scale-90',
    filmIcon: 'w-3 h-3',
    fallbackDot: 'w-2.5 h-2.5',
  },
  md: {
    box: 'w-6 h-6 rounded-md',
    imgPad: 'p-0.5',
    textSize: 'text-[10px]',
    indicatorWrap: 'w-5 h-5',
    filmIcon: 'w-3.5 h-3.5',
    fallbackDot: 'w-3 h-3',
  },
};

export function AssetThumbnail({
  asset,
  size = 'md',
  className = '',
}: AssetThumbnailProps) {
  const s = SIZE_STYLES[size];
  const activeSlot =
    asset.states.find((st) => st.id === asset.activeStateId) ?? asset.states[0];

  const isInterfaceIndicator =
    asset.categoryId === 'interface' && asset.interfaceMode === 'indicator';
  const isInterfaceText =
    asset.categoryId === 'interface' &&
    (asset.interfaceMode ?? 'text') === 'text';

  if (isInterfaceIndicator) {
    return (
      <span
        className={`${s.box} border border-[#CBD5E1] bg-white overflow-hidden inline-flex items-center justify-center shrink-0 ${className}`}
      >
        <span
          className={`${s.indicatorWrap} flex items-center justify-center shrink-0`}
        >
          <IndicatorPreview
            config={asset.indicator ?? createDefaultIndicatorConfig()}
            currentValue={3}
            minValue={0}
            maxValue={5}
            compact
          />
        </span>
      </span>
    );
  }

  if (isInterfaceText) {
    const typo = asset.typography;
    const fontInfo = typo ? INTERFACE_FONT_MAP[typo.fontId] : null;
    const textColor = typo?.textColor ?? '#14244B';
    const swatchBg =
      textColor.toUpperCase() === '#FFFFFF' ? '#14244B' : '#F8FAFC';
    return (
      <span
        style={{
          backgroundColor: swatchBg,
          color: textColor,
          fontFamily: fontInfo?.cssFamily,
          fontWeight: typo?.fontWeight ?? 700,
          fontStyle: typo?.italic ? 'italic' : 'normal',
        }}
        className={`${s.box} border border-[#CBD5E1] overflow-hidden inline-flex items-center justify-center leading-none shrink-0 ${s.textSize} ${className}`}
      >
        Aa
      </span>
    );
  }

  if (activeSlot?.mediaKind === 'video') {
    return (
      <span
        className={`${s.box} border border-[#CBD5E1] bg-white overflow-hidden inline-flex items-center justify-center shrink-0 ${className}`}
      >
        <Film className={`${s.filmIcon} text-[#48B5A3]`} aria-hidden="true" />
      </span>
    );
  }

  if (activeSlot?.mediaUrl) {
    const cssFilter = buildCssFilterString(activeSlot.visualEffects) || undefined;
    const rawOpacity = getStaticOpacity(activeSlot.visualEffects);
    const thumbOpacity = rawOpacity < 1 ? Math.max(0.25, rawOpacity) : undefined;
    return (
      <span
        className={`${s.box} ${s.imgPad} border border-[#CBD5E1] bg-white overflow-hidden inline-flex items-center justify-center shrink-0 ${className}`}
      >
        <img
          src={activeSlot.mediaUrl}
          alt={asset.name}
          referrerPolicy="no-referrer"
          style={{
            filter: cssFilter,
            opacity: thumbOpacity,
          }}
          className="w-full h-full object-contain"
        />
      </span>
    );
  }

  const accent =
    FIXED_ASSET_CATEGORIES.find((c) => c.id === asset.categoryId)?.accentColor ??
    '#CBD5E1';

  return (
    <span
      className={`${s.box} border border-[#CBD5E1] bg-[#F8FAFC] overflow-hidden inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <span
        aria-hidden="true"
        className={`${s.fallbackDot} rounded-sm border border-black/10`}
        style={{ backgroundColor: accent }}
      />
    </span>
  );
}
