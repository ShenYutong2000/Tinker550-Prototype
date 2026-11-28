import {
  DEFAULT_EMPTY_BAR_COLOR,
  DEFAULT_EMPTY_ICON_COLOR,
  DEFAULT_FILL_BAR_COLOR,
  DEFAULT_FULL_ICON_COLOR,
  INTERFACE_FONT_MAP,
  createDefaultIndicatorNumberTypography,
  type IndicatorConfig,
} from './assetLibraryModel';

interface IndicatorPreviewProps {
  config: IndicatorConfig;
  currentValue: number;
  minValue: number;
  maxValue: number;
  /** Optional formatted string value for number-text display (supports timers/text/booleans cleanly) */
  displayText?: string;
  /** Optional aligned unit count derived from bound Property's max value */
  unitCountOverride?: number;
  /** Scales font cleanly when displayed on a dark HUD overlay */
  onDarkOverlay?: boolean;
  compact?: boolean;
}

export function IndicatorPreview({
  config,
  currentValue,
  minValue,
  maxValue,
  displayText,
  unitCountOverride,
  onDarkOverlay = false,
  compact = false,
}: IndicatorPreviewProps) {
  const span = Math.max(0.0001, maxValue - minValue);
  const ratio = Math.max(0, Math.min(1, (currentValue - minValue) / span));
  const pct = Math.round(ratio * 1000) / 10;

  if (config.displayType === 'number-text') {
    const typo = config.numberTypography ?? createDefaultIndicatorNumberTypography();
    const fontFamily = INTERFACE_FONT_MAP[typo.fontId]?.cssFamily;
    const formattedVal =
      displayText !== undefined
        ? displayText
        : Number.isFinite(currentValue)
          ? String(Math.round(currentValue * 100) / 100)
          : '0';

    const resolvedColor =
      onDarkOverlay && typo.textColor.toLowerCase() === '#14244b'
        ? '#FFFFFF'
        : typo.textColor;

    if (compact) {
      const compactColor =
        typo.textColor.toUpperCase() === '#FFFFFF' ? '#14244B' : typo.textColor;
      return (
        <span
          style={{
            fontFamily,
            fontWeight: typo.fontWeight,
            fontStyle: typo.italic ? 'italic' : 'normal',
            textDecoration: typo.underline ? 'underline' : 'none',
            color: compactColor,
          }}
          className="text-[11px] leading-none tabular-nums select-none truncate"
        >
          {formattedVal}
        </span>
      );
    }

    const scaledSize = onDarkOverlay
      ? Math.max(13, Math.min(24, Math.round(typo.fontSize * 0.72)))
      : typo.fontSize;

    return (
      <span
        style={{
          fontFamily,
          fontSize: `${scaledSize}px`,
          fontWeight: typo.fontWeight,
          fontStyle: typo.italic ? 'italic' : 'normal',
          textDecoration: typo.underline ? 'underline' : 'none',
          color: resolvedColor,
        }}
        className="leading-tight tabular-nums select-none"
      >
        {formattedVal}
      </span>
    );
  }

  if (config.displayType === 'continuous-bar') {
    const barShape = config.barShape ?? 'pill';

    if (barShape === 'ring') {
      const size = compact ? 18 : 64;
      const strokeWidth = compact ? 3 : 7.5;
      const radius = (size - strokeWidth) / 2;
      const circumference = 2 * Math.PI * radius;
      const dashOffset = circumference * (1 - ratio);
      const trackColor = config.emptyBarColor ?? DEFAULT_EMPTY_BAR_COLOR;
      const fillColor = config.fillBarColor ?? DEFAULT_FILL_BAR_COLOR;

      return (
        <div
          className={`relative inline-flex items-center justify-center select-none ${
            compact ? 'w-[18px] h-[18px]' : 'w-16 h-16'
          }`}
        >
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className={config.fillDirection === 'rtl' ? '-scale-x-100 -rotate-90' : '-rotate-90'}
          >
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={trackColor}
              strokeWidth={strokeWidth}
            />
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={fillColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 300ms ease-out' }}
            />
          </svg>
          {!compact && (
            <span className="absolute font-mono text-[11px] font-bold tabular-nums text-[#14244B]">
              {Math.round(pct)}%
            </span>
          )}
        </div>
      );
    }

    const clipPath =
      config.fillDirection === 'rtl'
        ? `inset(0 0 0 ${100 - pct}%)`
        : `inset(0 ${100 - pct}% 0 0)`;

    const customShapeUrl = config.customBarShapeUrl;
    if (barShape === 'custom' && customShapeUrl && config.customBarHasAlpha !== false) {
      const emptyColor = config.emptyBarColor ?? DEFAULT_EMPTY_BAR_COLOR;
      const fillColor = config.fillBarColor ?? DEFAULT_FILL_BAR_COLOR;
      const maskStyle = {
        WebkitMaskImage: `url("${customShapeUrl}")`,
        maskImage: `url("${customShapeUrl}")`,
        WebkitMaskSize: '100% 100%',
        maskSize: '100% 100%',
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskPosition: 'center',
      };
      return (
        <div
          className={`relative w-full select-none ${
            compact ? 'h-2.5' : 'h-8 max-w-[280px]'
          }`}
        >
          <div
            style={{ ...maskStyle, backgroundColor: emptyColor }}
            className="absolute inset-0 pointer-events-none"
          />
          <div
            style={{
              ...maskStyle,
              backgroundColor: fillColor,
              clipPath,
            }}
            className="absolute inset-0 pointer-events-none transition-[clip-path] duration-300 ease-out"
          />
        </div>
      );
    }

    const innerRadiusClass =
      barShape === 'sharp' || barShape === 'custom'
        ? 'rounded-none'
        : barShape === 'rounded'
          ? compact
            ? 'rounded-[2px]'
            : 'rounded-[3.5px]'
          : compact
            ? 'rounded-[6px]'
            : 'rounded-[11px]';

    return (
      <div
        className={`relative w-full select-none ${
          compact ? 'h-2.5' : 'h-8 max-w-[280px]'
        }`}
      >
        {/* Background / Empty Bar — always visible */}
        <img
          src={config.emptyBarUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-fill pointer-events-none"
        />
        {/* Foreground / Fill Image — proportionally clipped & smoothly animated */}
        <div
          className={`absolute overflow-hidden pointer-events-none ${
            compact ? 'inset-[1.5px]' : 'inset-[3.5px]'
          } ${innerRadiusClass}`}
        >
          <img
            src={config.fillBarUrl}
            alt=""
            referrerPolicy="no-referrer"
            style={{ clipPath }}
            className="w-full h-full object-fill transition-[clip-path] duration-300 ease-out"
          />
        </div>
      </div>
    );
  }

  // Separated Units (e.g. hearts, stars, shields, bullets, custom)
  const unitShape = config.unitShape ?? 'heart';
  const customUnitUrl = config.customUnitShapeUrl;
  const useCustomUnitTint =
    unitShape === 'custom' && Boolean(customUnitUrl) && config.customUnitHasAlpha !== false;
  const fullColor = config.fullIconColor ?? DEFAULT_FULL_ICON_COLOR;
  const emptyColor = config.emptyIconColor ?? DEFAULT_EMPTY_ICON_COLOR;

  const unitMaskStyle = useCustomUnitTint
    ? {
        WebkitMaskImage: `url("${customUnitUrl}")`,
        maskImage: `url("${customUnitUrl}")`,
        WebkitMaskSize: 'contain',
        maskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskPosition: 'center',
      }
    : null;

  if (compact) {
    return (
      <div className="w-4 h-4 flex items-center justify-center select-none">
        {unitMaskStyle ? (
          <div
            style={{ ...unitMaskStyle, backgroundColor: fullColor }}
            className="w-full h-full pointer-events-none"
          />
        ) : (
          <img
            src={config.fullIconUrl}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain pointer-events-none"
          />
        )}
      </div>
    );
  }

  const rawUnits = maxValue - minValue;
  const totalUnits =
    typeof unitCountOverride === 'number' && unitCountOverride >= 1
      ? Math.min(20, Math.round(unitCountOverride))
      : typeof config.unitCount === 'number' && config.unitCount >= 1
        ? Math.min(20, Math.round(config.unitCount))
        : rawUnits >= 1 && rawUnits <= 20
          ? Math.max(1, Math.round(rawUnits))
          : 5;
  const exactFilled = ratio * totalUnits;
  const discreteFilledUnits = Math.max(0, Math.min(totalUnits, Math.round(exactFilled)));
  const isProgressive = Boolean(config.progressiveFill);
  const iconSize = totalUnits > 10 ? 22 : 28;
  const gapPx = config.iconSpacing;

  return (
    <div
      style={{ gap: `${gapPx}px` }}
      className="flex flex-wrap items-center justify-center select-none"
    >
      {Array.from({ length: totalUnits }).map((_, idx) => {
        const unitFraction = Math.max(0, Math.min(1, exactFilled - idx));
        const unitPct = Math.round(unitFraction * 1000) / 10;
        const isFull = idx < discreteFilledUnits;

        return (
          <div
            key={idx}
            style={{ width: `${iconSize}px`, height: `${iconSize}px` }}
            className="relative shrink-0"
          >
            {unitMaskStyle ? (
              <div
                style={{ ...unitMaskStyle, backgroundColor: emptyColor }}
                className="absolute inset-0 pointer-events-none"
              />
            ) : (
              <img
                src={config.emptyIconUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-contain pointer-events-none"
              />
            )}

            {isProgressive ? (
              unitMaskStyle ? (
                <div
                  style={{
                    ...unitMaskStyle,
                    backgroundColor: fullColor,
                    clipPath: `inset(0 ${100 - unitPct}% 0 0)`,
                  }}
                  className="absolute inset-0 pointer-events-none transition-[clip-path] duration-200 ease-out"
                />
              ) : (
                <img
                  src={config.fullIconUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  style={{ clipPath: `inset(0 ${100 - unitPct}% 0 0)` }}
                  className="absolute inset-0 w-full h-full object-contain pointer-events-none transition-[clip-path] duration-200 ease-out"
                />
              )
            ) : unitMaskStyle ? (
              <div
                style={{ ...unitMaskStyle, backgroundColor: fullColor }}
                className={`absolute inset-0 pointer-events-none transition-all duration-300 ease-out ${
                  isFull ? 'opacity-100 scale-100' : 'opacity-0 scale-75'
                }`}
              />
            ) : (
              <img
                src={config.fullIconUrl}
                alt=""
                referrerPolicy="no-referrer"
                className={`absolute inset-0 w-full h-full object-contain pointer-events-none transition-all duration-300 ease-out ${
                  isFull ? 'opacity-100 scale-100' : 'opacity-0 scale-75'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
