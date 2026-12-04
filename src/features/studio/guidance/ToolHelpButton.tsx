import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Language } from '../../../shared/i18n';
import {
  STUDIO_TOOLTIP_ARROW_LEFT,
  STUDIO_TOOLTIP_ARROW_RIGHT,
  STUDIO_TOOLTIP_ARROW_TOP,
  STUDIO_TOOLTIP_BOX,
  STUDIO_TOOLTIP_DESC,
  STUDIO_TOOLTIP_TITLE,
} from '../tooltipStyles';
import { getToolHelpTooltip, type ToolHelpTopicId } from './toolHelpContent';

interface ToolHoverTitleProps {
  topic: ToolHelpTopicId;
  lang: Language;
  /** Optional pulse highlight (used during the tutorial tip introducing hover tool names) */
  highlight?: boolean;
  /** Preferred side for the hover tooltip relative to the wrapped title */
  preferredPlacement?: 'bottom' | 'right' | 'left' | 'top';
  /** Optional wrapper className */
  className?: string;
  children: ReactNode;
}

interface TooltipCoords {
  left: number;
  top: number;
  placement: 'bottom' | 'right' | 'left' | 'top';
}

export function ToolHoverTitle({
  topic,
  lang,
  highlight = false,
  preferredPlacement = 'bottom',
  className = '',
  children,
}: ToolHoverTitleProps) {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords>({
    left: 16,
    top: 64,
    placement: preferredPlacement,
  });
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);

  const info = getToolHelpTooltip(topic, lang);

  useLayoutEffect(() => {
    if (!visible) return;
    const updatePosition = () => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const tipW = Math.min(256, vw - 24);
      const tipH = tipRef.current?.offsetHeight || 86;
      const gap = 10;
      const margin = 12;

      let placement: TooltipCoords['placement'] = preferredPlacement;
      let left = rect.left + rect.width / 2 - tipW / 2;
      let top = rect.bottom + gap;

      if (preferredPlacement === 'right' && vw - rect.right - margin >= tipW + gap) {
        placement = 'right';
        left = rect.right + gap;
        top = rect.top + rect.height / 2 - tipH / 2;
      } else if (preferredPlacement === 'left' && rect.left - margin >= tipW + gap) {
        placement = 'left';
        left = rect.left - tipW - gap;
        top = rect.top + rect.height / 2 - tipH / 2;
      } else if (preferredPlacement === 'top' && rect.top - margin >= tipH + gap) {
        placement = 'top';
        left = rect.left + rect.width / 2 - tipW / 2;
        top = rect.top - tipH - gap;
      } else if (vh - rect.bottom - margin < tipH + gap && rect.top - margin >= tipH + gap) {
        placement = 'top';
        left = rect.left + rect.width / 2 - tipW / 2;
        top = rect.top - tipH - gap;
      } else {
        placement = 'bottom';
        left = rect.left + rect.width / 2 - tipW / 2;
        top = rect.bottom + gap;
      }

      left = Math.max(margin, Math.min(vw - tipW - margin, left));
      top = Math.max(margin, Math.min(vh - tipH - margin, top));
      setCoords({ left, top, placement });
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
  }, [visible, preferredPlacement]);

  const arrowClass =
    coords.placement === 'right'
      ? STUDIO_TOOLTIP_ARROW_LEFT
      : coords.placement === 'left'
        ? STUDIO_TOOLTIP_ARROW_RIGHT
        : coords.placement === 'bottom'
          ? STUDIO_TOOLTIP_ARROW_TOP
          : 'absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-[#14244B] border-r border-b border-[#38BDF8]/30 rotate-45';

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={0}
        data-tool-help-topic={topic}
        onMouseEnter={() => setVisible(true)}
        onMouseLeave={() => setVisible(false)}
        onFocus={() => setVisible(true)}
        onBlur={() => setVisible(false)}
        className={`inline-flex items-center min-w-0 rounded-md transition-all cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
          highlight
            ? 'px-1.5 -mx-1.5 py-0.5 bg-[#E0F2FE] ring-2 ring-[#38BDF8] shadow-[0_0_14px_rgba(56,189,248,0.55)] animate-pulse'
            : ''
        } ${className}`}
      >
        {children}
      </span>

      {visible &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tipRef}
            role="tooltip"
            style={{
              left: `${Math.round(coords.left)}px`,
              top: `${Math.round(coords.top)}px`,
              width: 'min(256px, calc(100vw - 24px))',
            }}
            className="pointer-events-none fixed z-[120]"
          >
            <div className={`relative ${STUDIO_TOOLTIP_BOX}`}>
              <span className={arrowClass} aria-hidden="true" />
              <span className={`relative ${STUDIO_TOOLTIP_TITLE}`}>{info.title}</span>
              <span className={`relative ${STUDIO_TOOLTIP_DESC}`}>{info.desc}</span>
            </div>
          </div>,
          document.fullscreenElement ?? document.body,
        )}
    </>
  );
}
