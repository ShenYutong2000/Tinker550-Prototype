import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

interface CardDropdownPortalProps {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  minWidth?: number;
  width?: number;
  align?: 'left' | 'right';
  estimatedHeight?: number;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Viewport-fixed portal dropdown for board cards so menus are NEVER clipped
 * by scrollable card bodies or the DesignBoard overflow-clip container.
 */
export function CardDropdownPortal({
  open,
  anchorRef,
  minWidth,
  width,
  align = 'left',
  estimatedHeight = 260,
  className = '',
  onClose,
  children,
}: CardDropdownPortalProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    width: number;
    maxHeight: number;
  } | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }

    const updatePosition = () => {
      const anchor = anchorRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 8;
      const gap = 4;

      const desiredWidth = width ?? Math.max(rect.width, minWidth ?? 0);
      const clampedWidth = Math.min(Math.max(140, desiredWidth), vw - margin * 2);

      const rawLeft = align === 'right' ? rect.right - clampedWidth : rect.left;
      const left = Math.max(margin, Math.min(vw - clampedWidth - margin, rawLeft));

      const spaceBelow = vh - rect.bottom - margin - gap;
      const spaceAbove = rect.top - margin - gap;
      const openUpward = spaceBelow < Math.min(220, estimatedHeight) && spaceAbove > spaceBelow;

      if (openUpward) {
        const maxHeight = Math.max(140, Math.min(360, spaceAbove));
        const actualHeight = menuRef.current
          ? Math.min(maxHeight, menuRef.current.offsetHeight || maxHeight)
          : Math.min(maxHeight, estimatedHeight);
        const top = Math.max(margin, rect.top - gap - actualHeight);
        setPos({ left, top, width: clampedWidth, maxHeight });
      } else {
        const maxHeight = Math.max(140, Math.min(360, spaceBelow));
        const top = Math.min(vh - margin - 100, rect.bottom + gap);
        setPos({ left, top, width: clampedWidth, maxHeight });
      }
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
  }, [align, anchorRef, estimatedHeight, minWidth, open, width]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (anchorRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      onClose();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => window.removeEventListener('pointerdown', onPointerDown, true);
  }, [anchorRef, onClose, open]);

  if (!open || !pos) return null;

  return createPortal(
    <div
      ref={menuRef}
      data-card-popover="true"
      data-board-overlay="true"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        left: `${Math.round(pos.left)}px`,
        top: `${Math.round(pos.top)}px`,
        width: `${Math.round(pos.width)}px`,
        maxHeight: `${Math.round(pos.maxHeight)}px`,
      }}
      className={`z-[9999] bg-white rounded-xl border border-[#CBD5E1] shadow-[0_16px_38px_rgba(15,23,42,0.2)] flex flex-col overflow-hidden ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}
