/**
 * Unified Studio hover tooltip design tokens.
 * Single source of truth for background, border, radius, shadow, and typography
 * across top toolbars, dropdown menus, panels, and expanded card sections.
 * Explicitly resets font-sans / font-normal / not-italic / tracking-normal / text-left
 * so parent button/heading styles never bleed into tooltip copy.
 */
export const STUDIO_TOOLTIP_BOX =
  'rounded-lg bg-[#14244B] border border-[#38BDF8]/30 text-[#F1F5F9] font-sans font-normal not-italic tracking-normal text-[11px] leading-relaxed text-left px-2.5 py-1.5 shadow-[0_10px_24px_rgba(20,36,75,0.28)]';

export const STUDIO_TOOLTIP_TITLE =
  'block font-sans font-semibold text-white text-[11px] leading-snug mb-0.5';

export const STUDIO_TOOLTIP_DESC =
  'block font-sans font-normal text-[#CBD5E1] text-[11px] leading-relaxed';

export const STUDIO_TOOLTIP_ARROW_TOP =
  'absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-[#14244B] border-l border-t border-[#38BDF8]/30 rotate-45';

export const STUDIO_TOOLTIP_ARROW_TOP_LEFT =
  'absolute -top-1 left-3 w-2 h-2 bg-[#14244B] border-l border-t border-[#38BDF8]/30 rotate-45';

export const STUDIO_TOOLTIP_ARROW_LEFT =
  'absolute top-1/2 -left-1 -translate-y-1/2 w-2 h-2 bg-[#14244B] border-l border-b border-[#38BDF8]/30 rotate-45';

export const STUDIO_TOOLTIP_ARROW_RIGHT =
  'absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-2 bg-[#14244B] border-r border-t border-[#38BDF8]/30 rotate-45';
