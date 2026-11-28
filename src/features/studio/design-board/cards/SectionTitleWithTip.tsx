import { useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { STUDIO_TOOLTIP_BOX } from '../../tooltipStyles';

interface SectionTitleWithTipProps {
  tip: string;
  children: ReactNode;
  as?: 'h4' | 'span';
  className?: string;
  iconSize?: 'sm' | 'xs';
}

interface TipCoords {
  left: number;
  top: number;
  placement: 'above' | 'below';
}

export function SectionTitleWithTip({
  tip,
  children,
  as = 'h4',
  className = 'text-[11px] font-semibold text-[#334155]',
  iconSize = 'sm',
}: SectionTitleWithTipProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const [coords, setCoords] = useState<TipCoords | null>(null);

  const openTip = () => {
    const el = triggerRef.current;
    if (!el || !tip.trim()) return;
    const rect = el.getBoundingClientRect();
    const tipWidth = 236;
    const margin = 10;
    const centerX = rect.left + rect.width / 2;
    const clampedLeft = Math.max(
      margin,
      Math.min(window.innerWidth - tipWidth - margin, centerX - tipWidth / 2),
    );
    const placeBelow = rect.top < 84;
    setCoords({
      left: clampedLeft,
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      placement: placeBelow ? 'below' : 'above',
    });
  };

  const closeTip = () => setCoords(null);

  const content = (
    <span
      ref={triggerRef}
      tabIndex={0}
      onMouseEnter={openTip}
      onMouseLeave={closeTip}
      onFocus={openTip}
      onBlur={closeTip}
      className="group inline-flex items-center gap-1 cursor-help rounded-sm focus:outline-none focus-visible:ring-1 focus-visible:ring-[#38BDF8]"
    >
      <span className="border-b border-dotted border-transparent group-hover:border-[#94A3B8] transition-colors">
        {children}
      </span>
      <Info
        className={`${iconSize === 'xs' ? 'w-2.5 h-2.5' : 'w-3 h-3'} text-[#94A3B8] group-hover:text-[#0284C7] transition-colors shrink-0`}
        aria-hidden="true"
      />
    </span>
  );

  const tooltipPortal =
    coords && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="tooltip"
            style={{
              left: `${Math.round(coords.left)}px`,
              top: `${Math.round(coords.top)}px`,
              transform: coords.placement === 'above' ? 'translateY(-100%)' : undefined,
              width: '236px',
            }}
            className={`pointer-events-none fixed z-[120] ${STUDIO_TOOLTIP_BOX}`}
          >
            {tip}
          </div>,
          document.body,
        )
      : null;

  if (as === 'span') {
    return (
      <>
        <span className={className}>{content}</span>
        {tooltipPortal}
      </>
    );
  }

  return (
    <>
      <h4 className={className}>{content}</h4>
      {tooltipPortal}
    </>
  );
}
