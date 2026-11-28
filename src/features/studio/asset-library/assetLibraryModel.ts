import type { Language } from '../../../shared/i18n';
import { getVariableNumericBounds, type StateVariable } from '../properties/stateModel';
import type { VisualEffectItem } from './effects/visualEffectsModel';

export type AssetCategoryId =
  | 'characters'
  | 'objects'
  | 'backgrounds'
  | 'interface'
  | 'effects';

export type MediaKind = 'generated' | 'image' | 'video';

export type InterfaceMode = 'text' | 'image' | 'indicator';

export type IndicatorDisplayType = 'continuous-bar' | 'separated-units' | 'number-text';
export type BarFillDirection = 'ltr' | 'rtl';
export type BarShapeId = 'pill' | 'rounded' | 'sharp' | 'ring' | 'custom';
export type UnitShapeId = 'heart' | 'star' | 'shield' | 'bullet' | 'custom';

export const GAME_UI_FOLDER_IDS = {
  text: 'folder-ui-text',
  indicators: 'folder-ui-indicators',
  controls: 'folder-ui-controls',
  panels: 'folder-ui-panels',
} as const;

export type GameUiFolderRole = 'text' | 'indicators' | 'controls' | 'panels' | null;

export function getGameUiFolderRole(folderId: string | null | undefined): GameUiFolderRole {
  switch (folderId) {
    case GAME_UI_FOLDER_IDS.text:
      return 'text';
    case GAME_UI_FOLDER_IDS.indicators:
      return 'indicators';
    case GAME_UI_FOLDER_IDS.controls:
      return 'controls';
    case GAME_UI_FOLDER_IDS.panels:
      return 'panels';
    default:
      return null;
  }
}

export function getInterfaceModeForGameUiFolder(
  folderId: string | null | undefined,
  fallback: InterfaceMode = 'text',
): InterfaceMode {
  const role = getGameUiFolderRole(folderId);
  if (role === 'text') return 'text';
  if (role === 'indicators') return 'indicator';
  if (role === 'controls' || role === 'panels') return 'image';
  return fallback;
}

export interface IndicatorConfig {
  displayType: IndicatorDisplayType;
  barShape?: BarShapeId;
  emptyBarColor?: string;
  fillBarColor?: string;
  emptyBarUrl: string;
  emptyBarName?: string;
  fillBarUrl: string;
  fillBarName?: string;
  customBarShapeUrl?: string;
  customBarShapeName?: string;
  customBarHasAlpha?: boolean;
  fillDirection: BarFillDirection;
  unitShape?: UnitShapeId;
  unitCount?: number;
  /** True when the user explicitly customized unitCount instead of defaulting to bound property's max */
  unitCountCustom?: boolean;
  fullIconColor?: string;
  emptyIconColor?: string;
  fullIconUrl: string;
  fullIconName?: string;
  emptyIconUrl: string;
  emptyIconName?: string;
  customUnitShapeUrl?: string;
  customUnitShapeName?: string;
  customUnitHasAlpha?: boolean;
  iconSpacing: number; // 0 - 24 px
  progressiveFill?: boolean;
  /** Typography settings reused from Text when displayType === 'number-text' */
  numberTypography?: InterfaceTypography;
  boundOwnerType?: 'global' | 'group' | 'asset';
  boundOwnerAssetId?: string;
  boundOwnerGroupDefId?: string;
  boundVariableId?: string;
}

export function createDefaultIndicatorNumberTypography(): InterfaceTypography {
  return {
    text: '0',
    fontId: 'mono',
    fontSize: 28,
    fontWeight: 700,
    italic: false,
    underline: false,
    textColor: '#14244B',
    revealMode: 'instant',
    typewriterSpeed: 20,
  };
}

/**
 * Resolves unified min, max, and aligned unit count for an Indicator asset
 * so Editor Preview, Play HUD, and On-Stage HUD strictly align with the bound Property's max!
 */
export function resolveIndicatorBounds(
  config: IndicatorConfig,
  boundVariable?: StateVariable | null,
): {
  minValue: number;
  maxValue: number;
  alignedUnitCount?: number;
  isAlignedToPropertyMax: boolean;
} {
  const defaultMin = 0;
  const fallbackUnits = Math.max(1, Math.min(20, Math.round(config.unitCount ?? 5)));
  const defaultMax = config.displayType === 'separated-units' ? fallbackUnits : 100;

  if (!boundVariable) {
    return {
      minValue: defaultMin,
      maxValue: defaultMax,
      alignedUnitCount: config.displayType === 'separated-units' ? fallbackUnits : undefined,
      isAlignedToPropertyMax: false,
    };
  }

  if (boundVariable.type === 'boolean') {
    const useCustomUnits = Boolean(config.unitCountCustom);
    return {
      minValue: 0,
      maxValue: 1,
      alignedUnitCount:
        config.displayType === 'separated-units'
          ? useCustomUnits
            ? fallbackUnits
            : 1
          : undefined,
      isAlignedToPropertyMax: !useCustomUnits,
    };
  }

  if (boundVariable.type === 'number' || boundVariable.type === 'timer') {
    const bounds = getVariableNumericBounds(boundVariable);
    const minValue = bounds.min !== null ? bounds.min : defaultMin;
    let maxValue: number;
    let hasPropertyMax = false;

    if (bounds.max !== null && bounds.max > minValue) {
      maxValue = bounds.max;
      hasPropertyMax = true;
    } else if (
      typeof boundVariable.initialValue === 'number' &&
      Number.isFinite(boundVariable.initialValue) &&
      boundVariable.initialValue > minValue
    ) {
      maxValue = boundVariable.initialValue;
      hasPropertyMax = true;
    } else {
      maxValue = Math.max(minValue + 1, defaultMax);
    }

    const span = Math.round(maxValue - minValue);
    const useCustomUnits = Boolean(config.unitCountCustom);
    const defaultUnitsFromProp = Math.max(1, Math.min(20, span));
    return {
      minValue,
      maxValue,
      alignedUnitCount:
        config.displayType === 'separated-units'
          ? useCustomUnits
            ? fallbackUnits
            : hasPropertyMax
              ? defaultUnitsFromProp
              : fallbackUnits
          : undefined,
      isAlignedToPropertyMax: hasPropertyMax && !useCustomUnits,
    };
  }

  return {
    minValue: defaultMin,
    maxValue: defaultMax,
    alignedUnitCount: config.displayType === 'separated-units' ? fallbackUnits : undefined,
    isAlignedToPropertyMax: false,
  };
}

export type MediaAssetKind =
  | 'image'
  | 'sound'
  | 'animation'
  | 'text'
  | 'visual-display';

export interface MediaAssetEntry {
  id: string;
  name: string;
  kind: MediaAssetKind;
  url?: string;
  mimeType?: string;
  createdAt: number;
  source: 'uploaded' | 'builtin';
}

export type InterfaceFontId = 'fredoka' | 'jakarta' | 'mono' | 'serif';

export type TextRevealMode = 'instant' | 'typewriter';

export interface InterfaceTypography {
  text: string;
  fontId: InterfaceFontId;
  fontSize: number; // 14 - 44
  fontWeight: 500 | 700;
  italic: boolean;
  underline: boolean;
  textColor: string;
  revealMode?: TextRevealMode;
  typewriterSpeed?: number; // characters per second (5 - 60)
}

export type SlotTextAlign = 'left' | 'center' | 'right';
export type SlotVerticalAlign = 'top' | 'middle' | 'bottom';

export interface PanelContentSlot {
  enabled: boolean;
  /** Bounding box in % relative to panel image (0 - 100) */
  x: number;
  y: number;
  width: number;
  height: number;
  textAlign?: SlotTextAlign;
  verticalAlign?: SlotVerticalAlign;
  /** Optional linked Text asset ID from Game UI -> Text folder */
  textAssetId?: string;
}

export function createDefaultPanelContentSlot(): PanelContentSlot {
  return {
    enabled: true,
    x: 12,
    y: 22,
    width: 76,
    height: 56,
    textAlign: 'left',
    verticalAlign: 'top',
  };
}

export interface AssetCandidate {
  id: string;
  styleLabelEn: string;
  styleLabelZh: string;
  previewUrl: string;
}

export interface AudioCandidate {
  id: string;
  labelEn: string;
  labelZh: string;
  durationSec: number;
  audioUrl: string;
}

export interface AssetStateSlot {
  id: string;
  name: string;
  // Visual channel (Image / Video via AI or Upload)
  prompt: string;
  mediaKind: MediaKind;
  mediaUrl: string;
  mediaFileName?: string;
  candidates: AssetCandidate[];
  selectedCandidateId: string | null;
  visualEffects?: VisualEffectItem[];
  // Audio channel (Optional SFX via AI or Upload)
  audioPrompt: string;
  audioUrl?: string;
  audioFileName?: string;
  audioCandidates: AudioCandidate[];
  selectedAudioCandidateId: string | null;
}

export interface AssetSubFolder {
  id: string;
  categoryId: AssetCategoryId;
  name: string;
  isAiCreated?: boolean;
  immutable?: boolean;
}

export interface AssetItem {
  displayBinding?: { variableId: string; style: 'bar' | 'text'; max: number; x: number; y: number; color: string };
  stagePreset?: {
    challengeNodeId: string;
    ruleAssetIds: string[];
    width: number;
    height: number;
    rotation: number;
    collider?: { width: number; height: number };
  };
  id: string;
  categoryId: AssetCategoryId;
  folderId: string | null; // null = directly under fixed category root
  name: string;
  guidancePresetId?: GuidanceHeroPresetId;
  guidanceObjectPresetId?: GuidanceObjectPresetId;
  states: AssetStateSlot[]; // Always >= 1; multi-slot UI activates for characters & objects
  activeStateId: string;
  properties?: StateVariable[]; // Asset-level data properties (characters, objects, backgrounds)
  interfaceMode?: InterfaceMode; // Only used when categoryId === 'interface'
  typography?: InterfaceTypography;
  indicator?: IndicatorConfig; // Used when interfaceMode === 'indicator'
  contentSlot?: PanelContentSlot; // Used for Game UI -> Panels & Windows
  isAiCreated?: boolean;
}

export interface FixedCategoryMeta {
  id: AssetCategoryId;
  labelEn: string;
  labelZh: string;
  supportsStates: boolean;
  supportsProperties: boolean;
  supportsInterfaceModes: boolean;
  accentColor: string;
}

export const FIXED_ASSET_CATEGORIES: readonly FixedCategoryMeta[] = [
  {
    id: 'characters',
    labelEn: 'Characters',
    labelZh: '角色',
    supportsStates: true,
    supportsProperties: true,
    supportsInterfaceModes: false,
    accentColor: '#2563EB',
  },
  {
    id: 'objects',
    labelEn: 'Objects',
    labelZh: '物品',
    supportsStates: true,
    supportsProperties: true,
    supportsInterfaceModes: false,
    accentColor: '#D97706',
  },
  {
    id: 'backgrounds',
    labelEn: 'Backgrounds',
    labelZh: '背景',
    supportsStates: false,
    supportsProperties: true,
    supportsInterfaceModes: false,
    accentColor: '#059669',
  },
  {
    id: 'interface',
    labelEn: 'Game UI',
    labelZh: '游戏界面',
    supportsStates: false,
    supportsProperties: false,
    supportsInterfaceModes: true,
    accentColor: '#4338CA',
  },
  {
    id: 'effects',
    labelEn: 'Effects',
    labelZh: '特效',
    supportsStates: false,
    supportsProperties: false,
    supportsInterfaceModes: false,
    accentColor: '#E11D48',
  },
] as const;

export const INTERFACE_FONT_MAP: Record<
  InterfaceFontId,
  { labelEn: string; labelZh: string; cssFamily: string }
> = {
  fredoka: {
    labelEn: 'Fredoka (Playful)',
    labelZh: 'Fredoka 圆润标题',
    cssFamily: '"Fredoka", "Noto Sans SC", sans-serif',
  },
  jakarta: {
    labelEn: 'Jakarta Sans (Clean)',
    labelZh: 'Jakarta 无衬线',
    cssFamily: '"Plus Jakarta Sans", "Noto Sans SC", sans-serif',
  },
  mono: {
    labelEn: 'IBM Mono (Arcade)',
    labelZh: 'IBM 等宽街机',
    cssFamily: '"IBM Plex Mono", monospace',
  },
  serif: {
    labelEn: 'Georgia (Storybook)',
    labelZh: '衬线故事体',
    cssFamily: 'Georgia, "Noto Serif SC", serif',
  },
};

export const DEFAULT_EMPTY_BAR_COLOR = '#D9DEE8';
export const DEFAULT_FILL_BAR_COLOR = '#D26B6D';
export const DEFAULT_FULL_ICON_COLOR = '#D26B6D';
export const DEFAULT_EMPTY_ICON_COLOR = '#D9DEE8';

function barRxForShape(shape: BarShapeId): number {
  switch (shape) {
    case 'pill':
      return 14;
    case 'rounded':
      return 5;
    case 'sharp':
    case 'ring':
    case 'custom':
      return 1;
  }
}

function darkenHex(hex: string, ratio = 0.2): string {
  const cleaned = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) return '#64748B';
  const r = Math.max(0, Math.round(parseInt(cleaned.slice(0, 2), 16) * (1 - ratio)));
  const g = Math.max(0, Math.round(parseInt(cleaned.slice(2, 4), 16) * (1 - ratio)));
  const b = Math.max(0, Math.round(parseInt(cleaned.slice(4, 6), 16) * (1 - ratio)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function buildBarEmptySvg(
  shape: BarShapeId = 'pill',
  color: string = DEFAULT_EMPTY_BAR_COLOR,
): string {
  const rx = barRxForShape(shape);
  const stroke = darkenHex(color, 0.34);
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 32" width="260" height="32" preserveAspectRatio="none">
      <rect x="2" y="2" width="256" height="28" rx="${rx}" fill="${color}" stroke="${stroke}" stroke-width="2.5"/>
    </svg>`,
  )}`;
}

export function buildBarFillSvg(
  shape: BarShapeId = 'pill',
  color: string = DEFAULT_FILL_BAR_COLOR,
): string {
  const rx = barRxForShape(shape);
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 32" width="260" height="32" preserveAspectRatio="none">
      <rect x="0" y="0" width="260" height="32" rx="${rx}" fill="${color}"/>
    </svg>`,
  )}`;
}

export function buildUnitIconSvg(
  shape: UnitShapeId = 'heart',
  color: string = DEFAULT_FULL_ICON_COLOR,
  isFull = true,
): string {
  const stroke = darkenHex(color, isFull ? 0.22 : 0.28);
  let shapeEl = '';
  if (shape === 'star') {
    shapeEl = `<polygon points="24,3.5 29.9,15.6 43.2,17.5 33.6,26.8 35.9,40.1 24,33.8 12.1,40.1 14.4,26.8 4.8,17.5 18.1,15.6" fill="${color}" stroke="${stroke}" stroke-width="2.8" stroke-linejoin="round"/>`;
  } else if (shape === 'shield') {
    shapeEl = `<path d="M24 3.5L40 9.5V21.5C40 31.8 32.8 38.6 24 41.5C15.2 38.6 8 31.8 8 21.5V9.5L24 3.5Z" fill="${color}" stroke="${stroke}" stroke-width="2.8" stroke-linejoin="round"/>`;
  } else if (shape === 'bullet') {
    shapeEl = `<path d="M16 40H32V36.5H16V40ZM17 34H31V18C31 11.2 27.6 5.2 24 3.2C20.4 5.2 17 11.2 17 18V34Z" fill="${color}" stroke="${stroke}" stroke-width="2.6" stroke-linejoin="round"/><line x1="17" y1="21" x2="31" y2="21" stroke="${stroke}" stroke-width="2.2"/>`;
  } else {
    shapeEl = `<path d="M24 40.5C24 40.5 4.5 28.4 4.5 14.8C4.5 8.6 9.4 3.8 15.4 3.8C19.1 3.8 22.3 5.7 24 8.6C25.7 5.7 28.9 3.8 32.6 3.8C38.6 3.8 43.5 8.6 43.5 14.8C43.5 28.4 24 40.5 24 40.5Z" fill="${color}" stroke="${stroke}" stroke-width="3" stroke-linejoin="round"/>`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 44" width="48" height="44">
      ${shapeEl}
    </svg>`,
  )}`;
}

export const DEFAULT_BAR_EMPTY_SVG = buildBarEmptySvg('pill', DEFAULT_EMPTY_BAR_COLOR);
export const DEFAULT_BAR_FILL_SVG = buildBarFillSvg('pill', DEFAULT_FILL_BAR_COLOR);
export const DEFAULT_HEART_FULL_SVG = buildUnitIconSvg('heart', DEFAULT_FULL_ICON_COLOR, true);
export const DEFAULT_HEART_EMPTY_SVG = buildUnitIconSvg('heart', DEFAULT_EMPTY_ICON_COLOR, false);

export function createDefaultIndicatorConfig(
  displayType: IndicatorDisplayType = 'continuous-bar',
): IndicatorConfig {
  return {
    displayType,
    barShape: 'pill',
    emptyBarColor: DEFAULT_EMPTY_BAR_COLOR,
    fillBarColor: DEFAULT_FILL_BAR_COLOR,
    emptyBarUrl: DEFAULT_BAR_EMPTY_SVG,
    fillBarUrl: DEFAULT_BAR_FILL_SVG,
    fillDirection: 'ltr',
    unitShape: 'heart',
    unitCount: 5,
    fullIconColor: DEFAULT_FULL_ICON_COLOR,
    emptyIconColor: DEFAULT_EMPTY_ICON_COLOR,
    fullIconUrl: DEFAULT_HEART_FULL_SVG,
    emptyIconUrl: DEFAULT_HEART_EMPTY_SVG,
    iconSpacing: 8,
    progressiveFill: false,
  };
}

export function getDefaultGameUiFolders(): AssetSubFolder[] {
  return [
    {
      id: GAME_UI_FOLDER_IDS.text,
      categoryId: 'interface',
      name: 'Text',
      immutable: true,
    },
    {
      id: GAME_UI_FOLDER_IDS.indicators,
      categoryId: 'interface',
      name: 'Indicators',
      immutable: true,
    },
    {
      id: GAME_UI_FOLDER_IDS.controls,
      categoryId: 'interface',
      name: 'Controls',
      immutable: true,
    },
    {
      id: GAME_UI_FOLDER_IDS.panels,
      categoryId: 'interface',
      name: 'Panels & Windows',
      immutable: true,
    },
  ];
}

export function ensureGameUiDefaultFolders(
  folders: AssetSubFolder[],
): AssetSubFolder[] {
  const defaults = getDefaultGameUiFolders();
  const defaultIds = new Set(defaults.map((f) => f.id));
  const otherFolders = folders.filter((f) => !defaultIds.has(f.id));
  return [...defaults, ...otherFolders];
}

export function detectMediaKindFromFile(file: File): MediaAssetKind {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (
    mime.startsWith('audio/') ||
    /\.(mp3|wav|ogg|m4a|aac|flac|opus)$/.test(name)
  ) {
    return 'sound';
  }
  if (
    mime.startsWith('video/') ||
    mime === 'image/gif' ||
    /\.(mp4|webm|mov|m4v|gif|apng)$/.test(name)
  ) {
    return 'animation';
  }
  return 'image';
}

export function detectImageSupportsTint(
  url: string,
  mimeType?: string,
): Promise<boolean> {
  if (
    mimeType?.toLowerCase().includes('svg') ||
    url.startsWith('data:image/svg+xml')
  ) {
    return Promise.resolve(true);
  }
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(false);
          return;
        }
        ctx.clearRect(0, 0, 32, 32);
        ctx.drawImage(img, 0, 0, 32, 32);
        const data = ctx.getImageData(0, 0, 32, 32).data;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 250) {
            resolve(true);
            return;
          }
        }
        resolve(false);
      } catch {
        resolve(false);
      }
    };
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

export function readFileAsMediaUrl(file: File): Promise<string> {
  return new Promise((resolve) => {
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
    if (!isVideo && file.size <= 2 * 1024 * 1024 && typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string' && reader.result) {
          resolve(reader.result);
        } else {
          resolve(URL.createObjectURL(file));
        }
      };
      reader.onerror = () => resolve(URL.createObjectURL(file));
      reader.readAsDataURL(file);
      return;
    }
    resolve(URL.createObjectURL(file));
  });
}

export function createDefaultTypography(name: string, lang: Language): InterfaceTypography {
  return {
    text: name || (lang === 'zh' ? '开始游戏' : 'Start Game'),
    fontId: 'fredoka',
    fontSize: 26,
    fontWeight: 700,
    italic: false,
    underline: false,
    textColor: '#14244B',
    revealMode: 'instant',
    typewriterSpeed: 20,
  };
}

// ---------------------------------------------------------------------------
// Zero-Token Visual Candidate Generator (1–3 distinct vector game-art styles)
// ---------------------------------------------------------------------------

type VisualMotif =
  | 'cat'
  | 'bird'
  | 'slime'
  | 'robot'
  | 'star'
  | 'potion'
  | 'key'
  | 'meadow'
  | 'night'
  | 'castle'
  | 'sparkle'
  | 'explosion'
  | 'panel'
  | 'ui'
  | 'generic';

function detectMotif(
  prompt: string,
  categoryId: AssetCategoryId,
  folderId?: string | null,
): VisualMotif {
  const p = prompt.toLowerCase();
  if (folderId === GAME_UI_FOLDER_IDS.panels) return 'panel';
  if (/dialog|dialogue|panel|window|frame|popup|modal|box|对话|面板|窗口|窗|框/.test(p)) {
    return 'panel';
  }
  if (/cat|kitten|tabby|猫|喵/.test(p)) return 'cat';
  if (/bird|owl|wing|duck|鸟|雀|鹰/.test(p)) return 'bird';
  if (/slime|blob|monster|enemy|史莱姆|怪|敌/.test(p)) return 'slime';
  if (/robot|bot|mech|机器人|机甲/.test(p)) return 'robot';
  if (/star|coin|gem|gold|星|金币|宝石|宝/.test(p)) return 'star';
  if (/potion|heart|apple|food|药水|爱心|果/.test(p)) return 'potion';
  if (/key|door|chest|switch|钥匙|机关|宝箱/.test(p)) return 'key';
  if (/night|space|moon|galaxy|夜|太空|星空|月/.test(p)) return 'night';
  if (/castle|tower|city|room|城|塔|屋|房/.test(p)) return 'castle';
  if (/meadow|forest|grass|tree|hill|草|森|树|地|山/.test(p)) return 'meadow';
  if (/boom|explo|fire|hit|crash|爆|火|撞|击/.test(p)) return 'explosion';
  if (/spark|glow|magic|flash|reward|闪|光|魔法|奖/.test(p)) return 'sparkle';
  if (/button|score|hud|menu|icon|按钮|分数|栏|图标/.test(p)) return 'ui';

  if (categoryId === 'characters') return 'cat';
  if (categoryId === 'objects') return 'star';
  if (categoryId === 'backgrounds') return 'meadow';
  if (categoryId === 'interface') return 'ui';
  return 'sparkle';
}

const STYLE_PALETTES = [
  {
    id: 'flat',
    labelEn: 'Studio Flat',
    labelZh: '扁平插画',
    bg: '#F0F7FF',
    accent: '#F59E0B',
    secondary: '#4E9AE3',
    ink: '#14244B',
    soft: '#DBEAFE',
    strokeWidth: 3.5,
  },
  {
    id: 'craft',
    labelEn: 'Warm Craft',
    labelZh: '暖色积木',
    bg: '#FFFBEB',
    accent: '#F05440',
    secondary: '#48B5A3',
    ink: '#1E293B',
    soft: '#FEF3C7',
    strokeWidth: 4.5,
  },
  {
    id: 'sticker',
    labelEn: 'Sticker Ink',
    labelZh: '贴纸描边',
    bg: '#F0FDF4',
    accent: '#6366F1',
    secondary: '#FBC53D',
    ink: '#0F172A',
    soft: '#DCFCE7',
    strokeWidth: 5,
  },
] as const;

function buildMotifSvg(motif: VisualMotif, variantIndex: number): string {
  const pal = STYLE_PALETTES[variantIndex % STYLE_PALETTES.length];
  const sw = pal.strokeWidth;
  const tilt = variantIndex === 0 ? 0 : variantIndex === 1 ? -4 : 4;

  let body = '';

  switch (motif) {
    case 'cat':
      body = `
        <g transform="rotate(${tilt} 100 100)">
          <polygon points="56,74 68,36 90,64" fill="${pal.accent}" stroke="${pal.ink}" stroke-width="${sw}" stroke-linejoin="round"/>
          <polygon points="144,74 132,36 110,64" fill="${pal.accent}" stroke="${pal.ink}" stroke-width="${sw}" stroke-linejoin="round"/>
          <ellipse cx="100" cy="106" rx="48" ry="42" fill="${pal.accent}" stroke="${pal.ink}" stroke-width="${sw}"/>
          <ellipse cx="100" cy="116" rx="28" ry="20" fill="#FFFDF7"/>
          <circle cx="82" cy="98" r="5.5" fill="${pal.ink}"/>
          <circle cx="118" cy="98" r="5.5" fill="${pal.ink}"/>
          <circle cx="84" cy="96" r="2" fill="#FFFFFF"/>
          <circle cx="120" cy="96" r="2" fill="#FFFFFF"/>
          <polygon points="95,109 105,109 100,115" fill="${pal.ink}"/>
          <path d="M90 119 Q100 127 110 119" fill="none" stroke="${pal.ink}" stroke-width="3" stroke-linecap="round"/>
          <path d="M52 106 L34 102 M52 114 L34 116 M148 106 L166 102 M148 114 L166 116" stroke="${pal.ink}" stroke-width="2.6" stroke-linecap="round"/>
        </g>`;
      break;
    case 'bird':
      body = `
        <g transform="rotate(${tilt} 100 100)">
          <ellipse cx="96" cy="108" rx="42" ry="34" fill="${pal.secondary}" stroke="${pal.ink}" stroke-width="${sw}"/>
          <path d="M54 114 Q74 88 106 112 Q80 132 54 114 Z" fill="${pal.accent}" stroke="${pal.ink}" stroke-width="${sw}" stroke-linejoin="round"/>
          <polygon points="136,98 160,106 136,114" fill="#FBC53D" stroke="${pal.ink}" stroke-width="${sw}" stroke-linejoin="round"/>
          <circle cx="118" cy="96" r="5.5" fill="${pal.ink}"/>
          <circle cx="120" cy="94" r="2" fill="#FFFFFF"/>
          <path d="M84 142 L80 158 M104 142 L108 158" stroke="${pal.ink}" stroke-width="3.5" stroke-linecap="round"/>
        </g>`;
      break;
    case 'slime':
      body = `
        <g transform="rotate(${tilt} 100 100)">
          <path d="M46 134 C46 78, 72 58, 100 58 C128 58, 154 78, 154 134 C154 148, 46 148, 46 134 Z" fill="${pal.secondary}" stroke="${pal.ink}" stroke-width="${sw}"/>
          <ellipse cx="78" cy="84" rx="10" ry="6" fill="#FFFFFF" opacity="0.65" transform="rotate(-24 78 84)"/>
          <circle cx="82" cy="108" r="6" fill="${pal.ink}"/>
          <circle cx="118" cy="108" r="6" fill="${pal.ink}"/>
          <path d="M90 122 Q100 129 110 122" fill="none" stroke="${pal.ink}" stroke-width="3" stroke-linecap="round"/>
        </g>`;
      break;
    case 'robot':
      body = `
        <g transform="rotate(${tilt} 100 100)">
          <line x1="100" y1="36" x2="100" y2="58" stroke="${pal.ink}" stroke-width="${sw}" stroke-linecap="round"/>
          <circle cx="100" cy="34" r="8" fill="${pal.accent}" stroke="${pal.ink}" stroke-width="${sw}"/>
          <rect x="56" y="58" width="88" height="72" rx="16" fill="${pal.secondary}" stroke="${pal.ink}" stroke-width="${sw}"/>
          <rect x="70" y="76" width="60" height="26" rx="8" fill="#14244B"/>
          <circle cx="86" cy="89" r="5" fill="#FBC53D"/>
          <circle cx="114" cy="89" r="5" fill="#FBC53D"/>
          <rect x="78" y="112" width="44" height="8" rx="4" fill="#FFFFFF"/>
        </g>`;
      break;
    case 'star':
      body = `
        <g transform="rotate(${tilt} 100 100)">
          <polygon points="100,36 118,76 162,80 128,108 138,152 100,128 62,152 72,108 38,80 82,76" fill="#FBC53D" stroke="${pal.ink}" stroke-width="${sw}" stroke-linejoin="round"/>
          <circle cx="90" cy="96" r="4.5" fill="${pal.ink}"/>
          <circle cx="110" cy="96" r="4.5" fill="${pal.ink}"/>
          <path d="M94 109 Q100 115 106 109" fill="none" stroke="${pal.ink}" stroke-width="2.8" stroke-linecap="round"/>
        </g>`;
      break;
    case 'potion':
      body = `
        <g transform="rotate(${tilt} 100 100)">
          <rect x="86" y="42" width="28" height="16" rx="4" fill="#D97706" stroke="${pal.ink}" stroke-width="${sw}"/>
          <path d="M88 58 L88 78 L58 124 C50 138, 60 154, 76 154 L124 154 C140 154, 150 138, 142 124 L112 78 L112 58 Z" fill="#FFFFFF" stroke="${pal.ink}" stroke-width="${sw}" stroke-linejoin="round"/>
          <path d="M70 112 L130 112 L140 126 C146 138, 138 150, 124 150 L76 150 C62 150, 54 138, 60 126 Z" fill="${pal.accent}"/>
          <circle cx="92" cy="132" r="5" fill="#FFFFFF" opacity="0.7"/>
          <circle cx="110" cy="124" r="3.5" fill="#FFFFFF" opacity="0.7"/>
        </g>`;
      break;
    case 'key':
      body = `
        <g transform="rotate(${tilt - 18} 100 100)">
          <circle cx="72" cy="100" r="26" fill="#FBC53D" stroke="${pal.ink}" stroke-width="${sw}"/>
          <circle cx="72" cy="100" r="10" fill="${pal.bg}" stroke="${pal.ink}" stroke-width="${sw}"/>
          <rect x="96" y="92" width="60" height="16" rx="6" fill="#FBC53D" stroke="${pal.ink}" stroke-width="${sw}"/>
          <rect x="132" y="108" width="12" height="18" rx="3" fill="#FBC53D" stroke="${pal.ink}" stroke-width="${sw}"/>
          <rect x="114" y="108" width="10" height="12" rx="3" fill="#FBC53D" stroke="${pal.ink}" stroke-width="${sw}"/>
        </g>`;
      break;
    case 'meadow':
      body = `
        <rect x="0" y="0" width="200" height="200" fill="${variantIndex === 1 ? '#FEF3C7' : '#DBEAFE'}"/>
        <circle cx="${variantIndex === 2 ? 148 : 54}" cy="52" r="22" fill="#FBC53D"/>
        <ellipse cx="144" cy="54" rx="22" ry="10" fill="#FFFFFF" opacity="0.9"/>
        <path d="M0 132 Q54 96 112 126 T200 118 L200 200 L0 200 Z" fill="${pal.secondary}"/>
        <path d="M0 150 Q78 124 148 148 T200 144 L200 200 L0 200 Z" fill="#10B981"/>
        <rect x="44" y="114" width="10" height="28" rx="3" fill="#92400E"/>
        <circle cx="49" cy="102" r="20" fill="#059669" stroke="${pal.ink}" stroke-width="3"/>`;
      break;
    case 'night':
      body = `
        <rect x="0" y="0" width="200" height="200" fill="#14244B"/>
        <circle cx="144" cy="54" r="22" fill="#FEF08A"/>
        <circle cx="154" cy="48" r="18" fill="#14244B"/>
        <circle cx="44" cy="42" r="3" fill="#FFFFFF"/>
        <circle cx="88" cy="34" r="2.5" fill="#FBC53D"/>
        <circle cx="62" cy="76" r="2.5" fill="#FFFFFF"/>
        <circle cx="114" cy="68" r="3" fill="#FFFFFF"/>
        <path d="M0 142 Q64 110 124 138 T200 128 L200 200 L0 200 Z" fill="#1E3A8A"/>
        <path d="M0 164 Q80 146 200 168 L200 200 L0 200 Z" fill="#0F172A"/>`;
      break;
    case 'castle':
      body = `
        <rect x="0" y="0" width="200" height="200" fill="${pal.soft}"/>
        <rect x="52" y="84" width="96" height="74" fill="#E2E8F0" stroke="${pal.ink}" stroke-width="${sw}"/>
        <rect x="46" y="64" width="26" height="94" fill="#CBD5E1" stroke="${pal.ink}" stroke-width="${sw}"/>
        <rect x="128" y="64" width="26" height="94" fill="#CBD5E1" stroke="${pal.ink}" stroke-width="${sw}"/>
        <polygon points="44,64 59,36 74,64" fill="${pal.accent}" stroke="${pal.ink}" stroke-width="${sw}" stroke-linejoin="round"/>
        <polygon points="126,64 141,36 156,64" fill="${pal.accent}" stroke="${pal.ink}" stroke-width="${sw}" stroke-linejoin="round"/>
        <path d="M86 158 L86 126 A14 14 0 0 1 114 126 L114 158 Z" fill="${pal.ink}"/>`;
      break;
    case 'explosion':
      body = `
        <g transform="rotate(${tilt * 2} 100 100)">
          <polygon points="100,26 116,66 158,46 136,88 176,104 134,120 152,162 110,138 96,176 82,136 42,156 64,116 26,98 66,84 48,44 88,66" fill="${pal.accent}" stroke="${pal.ink}" stroke-width="${sw}" stroke-linejoin="round"/>
          <polygon points="100,56 110,82 138,76 120,100 138,124 110,118 100,144 90,118 62,124 80,100 62,76 90,82" fill="#FEF08A"/>
        </g>`;
      break;
    case 'sparkle':
      body = `
        <g transform="rotate(${tilt} 100 100)">
          <path d="M100 32 Q108 92 168 100 Q108 108 100 168 Q92 108 32 100 Q92 92 100 32 Z" fill="${pal.accent}" stroke="${pal.ink}" stroke-width="${sw}" stroke-linejoin="round"/>
          <path d="M150 42 Q153 56 167 59 Q153 62 150 76 Q147 62 133 59 Q147 56 150 42 Z" fill="${pal.secondary}" stroke="${pal.ink}" stroke-width="2.5"/>
          <circle cx="54" cy="54" r="7" fill="#FBC53D" stroke="${pal.ink}" stroke-width="2.5"/>
        </g>`;
      break;
    case 'panel':
      body = `
        <rect x="18" y="42" width="164" height="122" rx="18" fill="${pal.ink}"/>
        <rect x="18" y="36" width="164" height="120" rx="18" fill="#FFFFFF" stroke="${pal.ink}" stroke-width="${sw}"/>
        <rect x="28" y="46" width="144" height="100" rx="11" fill="${pal.soft}" stroke="${pal.secondary}" stroke-width="2"/>
        <circle cx="38" cy="56" r="4" fill="${pal.accent}"/>
        <circle cx="50" cy="56" r="4" fill="${pal.secondary}"/>`;
      break;
    case 'ui':
      body = `
        <rect x="30" y="68" width="140" height="64" rx="16" fill="${pal.ink}"/>
        <rect x="30" y="62" width="140" height="62" rx="16" fill="${pal.secondary}" stroke="${pal.ink}" stroke-width="${sw}"/>
        <rect x="54" y="86" width="92" height="14" rx="7" fill="#FFFFFF"/>`;
      break;
    default:
      body = `
        <g transform="rotate(${tilt} 100 100)">
          <rect x="52" y="52" width="96" height="96" rx="22" fill="${pal.secondary}" stroke="${pal.ink}" stroke-width="${sw}"/>
          <circle cx="100" cy="100" r="24" fill="${pal.accent}" stroke="${pal.ink}" stroke-width="${sw}"/>
        </g>`;
      break;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
    <rect width="200" height="200" rx="24" fill="${pal.bg}"/>
    ${body}
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function generateAssetCandidates(
  prompt: string,
  categoryId: AssetCategoryId,
  count: 1 | 2 | 3 = 3,
  seedOffset = 0,
  folderId?: string | null,
): AssetCandidate[] {
  const motif = detectMotif(prompt, categoryId, folderId);
  const results: AssetCandidate[] = [];

  for (let i = 0; i < count; i += 1) {
    const styleIdx = (i + seedOffset) % STYLE_PALETTES.length;
    const pal = STYLE_PALETTES[styleIdx];
    results.push({
      id: `cand-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      styleLabelEn: pal.labelEn,
      styleLabelZh: pal.labelZh,
      previewUrl: buildMotifSvg(motif, styleIdx),
    });
  }
  return results;
}

// ---------------------------------------------------------------------------
// Zero-Token Real Playable Game SFX Synthesizer (16-bit PCM WAV data URLs)
// ---------------------------------------------------------------------------

type SfxStyle = 'chime' | 'jump' | 'click' | 'impact' | 'sparkle';

function detectSfxStyle(prompt: string, categoryId: AssetCategoryId): SfxStyle {
  const p = prompt.toLowerCase();
  if (/jump|hop|bounce|spring|cat|跳|弹|猫|喵/.test(p)) return 'jump';
  if (/boom|hit|crash|thud|punch|爆|撞|击|重/.test(p)) return 'impact';
  if (/click|tap|button|menu|ui|按|点|界面/.test(p)) return 'click';
  if (/spark|magic|power|glow|闪|魔|光/.test(p)) return 'sparkle';
  if (/coin|star|reward|win|score|星|币|奖|分/.test(p)) return 'chime';

  if (categoryId === 'interface') return 'click';
  if (categoryId === 'effects') return 'sparkle';
  if (categoryId === 'characters') return 'jump';
  return 'chime';
}

function encodeWavBase64(samples: Float32Array, sampleRate: number): string {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function synthesizeGameSfx(
  style: SfxStyle,
  variantIndex: number,
): { audioUrl: string; durationSec: number } {
  const sampleRate = 22050;
  const pitchShift = variantIndex === 0 ? 1 : variantIndex === 1 ? 1.18 : 0.86;
  const durationSec = style === 'click' ? 0.16 : style === 'jump' ? 0.34 : 0.48;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const samples = new Float32Array(totalSamples);

  let phase = 0;
  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    const progress = t / durationSec;
    const env = Math.sin(Math.min(1, progress * 12) * (Math.PI / 2)) * Math.pow(1 - progress, 1.8);

    let freq = 520 * pitchShift;
    let wave = 0;

    if (style === 'jump') {
      freq = (280 + 540 * Math.pow(progress, 0.75)) * pitchShift;
      phase += (2 * Math.PI * freq) / sampleRate;
      wave = Math.sin(phase) * 0.65 + Math.sin(phase * 2) * 0.2;
    } else if (style === 'click') {
      freq = (740 - 260 * progress) * pitchShift;
      phase += (2 * Math.PI * freq) / sampleRate;
      wave = Math.sin(phase) * 0.75;
    } else if (style === 'impact') {
      freq = (170 - 115 * progress) * pitchShift;
      phase += (2 * Math.PI * freq) / sampleRate;
      const noise = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      wave = Math.sin(phase) * 0.6 + noise * 0.28 * (1 - progress);
    } else if (style === 'sparkle') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const step = Math.min(notes.length - 1, Math.floor(progress * notes.length));
      freq = notes[step] * pitchShift;
      phase += (2 * Math.PI * freq) / sampleRate;
      wave = Math.sin(phase) * 0.55 + Math.sin(phase * 2) * 0.25;
    } else {
      // chime
      const notes = [587.33, 880];
      const step = progress < 0.42 ? 0 : 1;
      freq = notes[step] * pitchShift;
      phase += (2 * Math.PI * freq) / sampleRate;
      wave = Math.sin(phase) * 0.65 + Math.sin(phase * 3) * 0.12;
    }

    samples[i] = wave * env * 0.55;
  }

  return {
    audioUrl: encodeWavBase64(samples, sampleRate),
    durationSec,
  };
}

const AUDIO_VARIANT_META = [
  { labelEn: 'Crisp Tone', labelZh: '清脆版' },
  { labelEn: 'Bright Pop', labelZh: '明快版' },
  { labelEn: 'Warm Soft', labelZh: '柔和版' },
] as const;

export function generateAudioCandidates(
  prompt: string,
  categoryId: AssetCategoryId,
  count: 1 | 2 | 3 = 3,
  seedOffset = 0,
): AudioCandidate[] {
  const style = detectSfxStyle(prompt, categoryId);
  const results: AudioCandidate[] = [];

  for (let i = 0; i < count; i += 1) {
    const vIdx = (i + seedOffset) % AUDIO_VARIANT_META.length;
    const meta = AUDIO_VARIANT_META[vIdx];
    const synth = synthesizeGameSfx(style, vIdx);
    results.push({
      id: `aud-${Date.now().toString(36)}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      labelEn: meta.labelEn,
      labelZh: meta.labelZh,
      durationSec: synth.durationSec,
      audioUrl: synth.audioUrl,
    });
  }
  return results;
}

export function createAssetStateSlot(
  name: string,
  prompt: string,
  categoryId: AssetCategoryId,
  seedOffset = 0,
  folderId?: string | null,
): AssetStateSlot {
  const candidates = generateAssetCandidates(prompt, categoryId, 3, seedOffset, folderId);
  return {
    id: `state-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    prompt,
    mediaKind: 'generated',
    mediaUrl: candidates[0].previewUrl,
    candidates,
    selectedCandidateId: candidates[0].id,
    audioPrompt: '',
    audioCandidates: [],
    selectedAudioCandidateId: null,
  };
}

export type GuidanceHeroPresetId = 'cat' | 'robot' | 'fox' | 'astronaut';

export interface GuidanceHeroStyleVariant {
  styleId: string;
  styleLabelEn: string;
  styleLabelZh: string;
  svgDataUrl: string;
}

export interface GuidanceHeroPreset {
  id: GuidanceHeroPresetId;
  choiceLabelZh: string;
  choiceLabelEn: string;
  defaultNameZh: string;
  defaultNameEn: string;
  promptZh: string;
  promptEn: string;
  svgDataUrl: string;
  styles: readonly GuidanceHeroStyleVariant[];
}

function encodeInlineSvg(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

const CAT_STYLE_STORYBOOK = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="catFur" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FDBA74"/>
        <stop offset="100%" stop-color="#F97316"/>
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="105" rx="28" ry="6" fill="#0F172A" opacity="0.14"/>
    <path d="M84 84 C104 82, 108 62, 95 56" fill="none" stroke="#EA580C" stroke-width="8" stroke-linecap="round"/>
    <ellipse cx="60" cy="84" rx="26" ry="20" fill="url(#catFur)"/>
    <ellipse cx="60" cy="88" rx="14" ry="12" fill="#FFF7ED"/>
    <polygon points="34,48 28,22 50,36" fill="#F97316"/>
    <polygon points="35,44 32,29 45,38" fill="#FDE68A"/>
    <polygon points="86,48 92,22 70,36" fill="#F97316"/>
    <polygon points="85,44 88,29 75,38" fill="#FDE68A"/>
    <circle cx="60" cy="54" r="28" fill="url(#catFur)"/>
    <path d="M54 27 L60 36 L66 27" fill="none" stroke="#C2410C" stroke-width="3" stroke-linecap="round"/>
    <circle cx="49" cy="52" r="4.5" fill="#1E293B"/>
    <circle cx="71" cy="52" r="4.5" fill="#1E293B"/>
    <circle cx="50.5" cy="50.5" r="1.5" fill="#FFFFFF"/>
    <circle cx="72.5" cy="50.5" r="1.5" fill="#FFFFFF"/>
    <polygon points="56,59 64,59 60,64" fill="#FB7185"/>
    <path d="M53 66 Q60 71 67 66" fill="none" stroke="#7C2D12" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="25" y1="56" x2="38" y2="58" stroke="#7C2D12" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="26" y1="63" x2="38" y2="62" stroke="#7C2D12" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="95" y1="56" x2="82" y2="58" stroke="#7C2D12" stroke-width="1.8" stroke-linecap="round"/>
    <line x1="94" y1="63" x2="82" y2="62" stroke="#7C2D12" stroke-width="1.8" stroke-linecap="round"/>
  </svg>
`);

const CAT_STYLE_PIXEL = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" shape-rendering="crispEdges">
    <rect x="30" y="100" width="60" height="6" fill="#0F172A" opacity="0.14"/>
    <rect x="30" y="20" width="12" height="18" fill="#F97316"/>
    <rect x="34" y="26" width="6" height="8" fill="#FDE68A"/>
    <rect x="78" y="20" width="12" height="18" fill="#F97316"/>
    <rect x="80" y="26" width="6" height="8" fill="#FDE68A"/>
    <rect x="30" y="34" width="60" height="36" fill="#FB923C"/>
    <rect x="54" y="34" width="12" height="8" fill="#C2410C"/>
    <rect x="42" y="46" width="8" height="8" fill="#0F172A"/>
    <rect x="44" y="46" width="3" height="3" fill="#FFFFFF"/>
    <rect x="70" y="46" width="8" height="8" fill="#0F172A"/>
    <rect x="72" y="46" width="3" height="3" fill="#FFFFFF"/>
    <rect x="56" y="56" width="8" height="5" fill="#FB7185"/>
    <rect x="50" y="62" width="20" height="4" fill="#FFF7ED"/>
    <rect x="36" y="70" width="48" height="30" fill="#F97316"/>
    <rect x="48" y="76" width="24" height="20" fill="#FFF7ED"/>
    <rect x="84" y="76" width="14" height="8" fill="#EA580C"/>
    <rect x="92" y="60" width="8" height="20" fill="#EA580C"/>
    <rect x="38" y="96" width="12" height="6" fill="#C2410C"/>
    <rect x="70" y="96" width="12" height="6" fill="#C2410C"/>
  </svg>
`);

const CAT_STYLE_NEON = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="106" rx="28" ry="6" fill="#38BDF8" opacity="0.24"/>
    <path d="M84 86 C106 84, 110 60, 94 54" fill="none" stroke="#38BDF8" stroke-width="6" stroke-linecap="round"/>
    <ellipse cx="60" cy="84" rx="25" ry="19" fill="#1E1B4B" stroke="#38BDF8" stroke-width="2.5"/>
    <ellipse cx="60" cy="87" rx="12" ry="10" fill="#312E81"/>
    <polygon points="34,48 26,18 52,34" fill="#1E1B4B" stroke="#38BDF8" stroke-width="2.5"/>
    <polygon points="36,42 32,26 46,35" fill="#F472B6"/>
    <polygon points="86,48 94,18 68,34" fill="#1E1B4B" stroke="#38BDF8" stroke-width="2.5"/>
    <polygon points="84,42 88,26 74,35" fill="#F472B6"/>
    <circle cx="60" cy="54" r="27" fill="#1E1B4B" stroke="#38BDF8" stroke-width="2.5"/>
    <rect x="38" y="44" width="44" height="14" rx="7" fill="#0F172A" stroke="#F472B6" stroke-width="2"/>
    <circle cx="49" cy="51" r="3.5" fill="#38BDF8"/>
    <circle cx="71" cy="51" r="3.5" fill="#38BDF8"/>
    <polygon points="56,61 64,61 60,65" fill="#F472B6"/>
    <path d="M53 68 Q60 72 67 68" fill="none" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"/>
  </svg>
`);

const ROBOT_STYLE_STORYBOOK = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="106" rx="28" ry="6" fill="#0F172A" opacity="0.14"/>
    <line x1="60" y1="22" x2="60" y2="12" stroke="#64748B" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="60" cy="10" r="5" fill="#FBC53D"/>
    <rect x="34" y="68" width="52" height="32" rx="12" fill="#3B82F6"/>
    <rect x="44" y="75" width="32" height="14" rx="5" fill="#DBEAFE"/>
    <circle cx="52" cy="82" r="3" fill="#10B981"/>
    <circle cx="60" cy="82" r="3" fill="#F59E0B"/>
    <circle cx="68" cy="82" r="3" fill="#EF4444"/>
    <rect x="20" y="72" width="12" height="22" rx="6" fill="#60A5FA"/>
    <rect x="88" y="72" width="12" height="22" rx="6" fill="#60A5FA"/>
    <rect x="28" y="24" width="64" height="44" rx="16" fill="#60A5FA" stroke="#2563EB" stroke-width="2.5"/>
    <rect x="36" y="34" width="48" height="24" rx="9" fill="#0F172A"/>
    <circle cx="49" cy="46" r="5.5" fill="#38BDF8"/>
    <circle cx="71" cy="46" r="5.5" fill="#38BDF8"/>
    <circle cx="51" cy="44" r="2" fill="#FFFFFF"/>
    <circle cx="73" cy="44" r="2" fill="#FFFFFF"/>
  </svg>
`);

const ROBOT_STYLE_PIXEL = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" shape-rendering="crispEdges">
    <rect x="32" y="102" width="56" height="6" fill="#0F172A" opacity="0.14"/>
    <rect x="57" y="10" width="6" height="14" fill="#64748B"/>
    <rect x="54" y="6" width="12" height="8" fill="#FACC15"/>
    <rect x="28" y="24" width="64" height="42" fill="#38BDF8"/>
    <rect x="32" y="28" width="56" height="34" fill="#0284C7"/>
    <rect x="38" y="36" width="44" height="18" fill="#0F172A"/>
    <rect x="44" y="40" width="10" height="10" fill="#4ADE80"/>
    <rect x="66" y="40" width="10" height="10" fill="#4ADE80"/>
    <rect x="34" y="68" width="52" height="30" fill="#2563EB"/>
    <rect x="46" y="74" width="28" height="14" fill="#BAE6FD"/>
    <rect x="50" y="78" width="6" height="6" fill="#EF4444"/>
    <rect x="64" y="78" width="6" height="6" fill="#FACC15"/>
    <rect x="20" y="70" width="12" height="22" fill="#60A5FA"/>
    <rect x="88" y="70" width="12" height="22" fill="#60A5FA"/>
    <rect x="40" y="98" width="14" height="6" fill="#1E293B"/>
    <rect x="66" y="98" width="14" height="6" fill="#1E293B"/>
  </svg>
`);

const ROBOT_STYLE_NEON = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="106" rx="28" ry="6" fill="#F59E0B" opacity="0.22"/>
    <polygon points="60,8 66,22 54,22" fill="#F59E0B"/>
    <rect x="32" y="68" width="56" height="32" rx="10" fill="#0F172A" stroke="#F59E0B" stroke-width="2.5"/>
    <polygon points="60,74 68,84 60,94 52,84" fill="#38BDF8"/>
    <rect x="18" y="72" width="12" height="22" rx="5" fill="#1E293B" stroke="#38BDF8" stroke-width="2"/>
    <rect x="90" y="72" width="12" height="22" rx="5" fill="#1E293B" stroke="#38BDF8" stroke-width="2"/>
    <rect x="26" y="24" width="68" height="42" rx="14" fill="#1E293B" stroke="#F59E0B" stroke-width="2.5"/>
    <path d="M36 42 H84 L78 54 H42 Z" fill="#020617" stroke="#38BDF8" stroke-width="2"/>
    <rect x="44" y="45" width="12" height="5" rx="2.5" fill="#FACC15"/>
    <rect x="64" y="45" width="12" height="5" rx="2.5" fill="#FACC15"/>
  </svg>
`);

const FOX_STYLE_STORYBOOK = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="106" rx="28" ry="6" fill="#0F172A" opacity="0.14"/>
    <path d="M80 90 C108 92, 112 64, 92 60 C84 62, 78 76, 80 90 Z" fill="#EA580C"/>
    <path d="M98 62 C108 66, 108 78, 96 82 C94 74, 94 67, 98 62 Z" fill="#FFF7ED"/>
    <ellipse cx="58" cy="84" rx="24" ry="20" fill="#EA580C"/>
    <ellipse cx="58" cy="88" rx="12" ry="12" fill="#FFF7ED"/>
    <polygon points="32,48 25,18 52,34" fill="#EA580C"/>
    <polygon points="34,42 30,25 46,36" fill="#1E293B"/>
    <polygon points="84,48 91,18 64,34" fill="#EA580C"/>
    <polygon points="82,42 86,25 70,36" fill="#1E293B"/>
    <polygon points="58,78 28,50 42,30 74,30 88,50" fill="#F97316"/>
    <polygon points="58,78 33,54 48,54 58,64 68,54 83,54" fill="#FFF7ED"/>
    <circle cx="47" cy="49" r="4" fill="#1E293B"/>
    <circle cx="69" cy="49" r="4" fill="#1E293B"/>
    <circle cx="48.5" cy="47.5" r="1.4" fill="#FFFFFF"/>
    <circle cx="70.5" cy="47.5" r="1.4" fill="#FFFFFF"/>
    <circle cx="58" cy="64" r="3.5" fill="#1E293B"/>
  </svg>
`);

const FOX_STYLE_PIXEL = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" shape-rendering="crispEdges">
    <rect x="30" y="102" width="60" height="6" fill="#0F172A" opacity="0.14"/>
    <rect x="28" y="16" width="14" height="20" fill="#EA580C"/>
    <rect x="32" y="20" width="6" height="10" fill="#1E293B"/>
    <rect x="78" y="16" width="14" height="20" fill="#EA580C"/>
    <rect x="82" y="20" width="6" height="10" fill="#1E293B"/>
    <rect x="28" y="34" width="64" height="24" fill="#F97316"/>
    <rect x="34" y="54" width="52" height="16" fill="#FFF7ED"/>
    <rect x="42" y="44" width="8" height="8" fill="#0F172A"/>
    <rect x="70" y="44" width="8" height="8" fill="#0F172A"/>
    <rect x="56" y="62" width="8" height="6" fill="#0F172A"/>
    <rect x="38" y="70" width="44" height="30" fill="#EA580C"/>
    <rect x="50" y="74" width="20" height="22" fill="#FFF7ED"/>
    <rect x="82" y="74" width="18" height="14" fill="#EA580C"/>
    <rect x="92" y="64" width="12" height="14" fill="#FFF7ED"/>
  </svg>
`);

const FOX_STYLE_NEON = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="106" rx="28" ry="6" fill="#A855F7" opacity="0.25"/>
    <path d="M80 90 C108 92, 112 62, 92 58 C84 60, 78 76, 80 90 Z" fill="#4C1D95" stroke="#C084FC" stroke-width="2.5"/>
    <ellipse cx="58" cy="84" rx="23" ry="19" fill="#3B0764" stroke="#C084FC" stroke-width="2.5"/>
    <polygon points="32,48 24,16 52,34" fill="#3B0764" stroke="#C084FC" stroke-width="2.5"/>
    <polygon points="35,41 30,24 46,35" fill="#38BDF8"/>
    <polygon points="84,48 92,16 64,34" fill="#3B0764" stroke="#C084FC" stroke-width="2.5"/>
    <polygon points="81,41 86,24 70,35" fill="#38BDF8"/>
    <polygon points="58,78 28,50 42,30 74,30 88,50" fill="#581C87" stroke="#E879F9" stroke-width="2.5"/>
    <polygon points="58,76 35,54 50,54 58,64 66,54 81,54" fill="#1E1B4B"/>
    <circle cx="47" cy="49" r="4" fill="#38BDF8"/>
    <circle cx="69" cy="49" r="4" fill="#38BDF8"/>
    <circle cx="58" cy="64" r="3.5" fill="#E879F9"/>
  </svg>
`);

const ASTRO_STYLE_STORYBOOK = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="106" rx="26" ry="6" fill="#0F172A" opacity="0.14"/>
    <rect x="36" y="70" width="48" height="30" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="2.5"/>
    <rect x="48" y="78" width="24" height="12" rx="4" fill="#E0F2FE" stroke="#38BDF8" stroke-width="1.5"/>
    <circle cx="55" cy="84" r="2.5" fill="#F59E0B"/>
    <circle cx="65" cy="84" r="2.5" fill="#10B981"/>
    <rect x="22" y="74" width="12" height="20" rx="6" fill="#E2E8F0"/>
    <rect x="86" y="74" width="12" height="20" rx="6" fill="#E2E8F0"/>
    <circle cx="60" cy="48" r="28" fill="#F8FAFC" stroke="#94A3B8" stroke-width="3"/>
    <ellipse cx="60" cy="49" rx="20" ry="17" fill="#1E293B"/>
    <path d="M47 41 Q54 35 64 37" fill="none" stroke="#7DD3FC" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
    <circle cx="53" cy="50" r="3.2" fill="#FFFFFF"/>
    <circle cx="67" cy="50" r="3.2" fill="#FFFFFF"/>
    <path d="M55 57 Q60 61 65 57" fill="none" stroke="#7DD3FC" stroke-width="2" stroke-linecap="round"/>
  </svg>
`);

const ASTRO_STYLE_PIXEL = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" shape-rendering="crispEdges">
    <rect x="34" y="102" width="52" height="6" fill="#0F172A" opacity="0.14"/>
    <rect x="32" y="20" width="56" height="48" fill="#E2E8F0"/>
    <rect x="36" y="24" width="48" height="40" fill="#F8FAFC"/>
    <rect x="42" y="34" width="36" height="22" fill="#0F172A"/>
    <rect x="48" y="40" width="6" height="6" fill="#38BDF8"/>
    <rect x="66" y="40" width="6" height="6" fill="#38BDF8"/>
    <rect x="36" y="68" width="48" height="32" fill="#CBD5E1"/>
    <rect x="46" y="74" width="28" height="14" fill="#38BDF8"/>
    <rect x="52" y="78" width="6" height="6" fill="#F59E0B"/>
    <rect x="64" y="78" width="6" height="6" fill="#10B981"/>
    <rect x="24" y="72" width="12" height="20" fill="#94A3B8"/>
    <rect x="84" y="72" width="12" height="20" fill="#94A3B8"/>
  </svg>
`);

const ASTRO_STYLE_NEON = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="106" rx="26" ry="6" fill="#38BDF8" opacity="0.25"/>
    <rect x="36" y="70" width="48" height="30" rx="12" fill="#0F172A" stroke="#38BDF8" stroke-width="2.5"/>
    <rect x="48" y="78" width="24" height="12" rx="4" fill="#1E1B4B" stroke="#F472B6" stroke-width="1.8"/>
    <circle cx="55" cy="84" r="2.8" fill="#38BDF8"/>
    <circle cx="65" cy="84" r="2.8" fill="#F472B6"/>
    <rect x="22" y="74" width="12" height="20" rx="6" fill="#1E293B" stroke="#38BDF8" stroke-width="2"/>
    <rect x="86" y="74" width="12" height="20" rx="6" fill="#1E293B" stroke="#38BDF8" stroke-width="2"/>
    <circle cx="60" cy="48" r="28" fill="#0F172A" stroke="#38BDF8" stroke-width="3"/>
    <ellipse cx="60" cy="49" rx="20" ry="17" fill="#312E81" stroke="#F472B6" stroke-width="2"/>
    <circle cx="53" cy="50" r="3.4" fill="#FACC15"/>
    <circle cx="67" cy="50" r="3.4" fill="#FACC15"/>
    <path d="M54 57 Q60 61 66 57" fill="none" stroke="#38BDF8" stroke-width="2" stroke-linecap="round"/>
  </svg>
`);

export const GUIDANCE_HERO_PRESETS: readonly GuidanceHeroPreset[] = [
  {
    id: 'cat',
    choiceLabelZh: '一只小猫',
    choiceLabelEn: 'A cat',
    defaultNameZh: '小橘猫',
    defaultNameEn: 'Milo',
    promptZh: '友善的橘色小猫主角',
    promptEn: 'Friendly orange cat hero',
    svgDataUrl: CAT_STYLE_STORYBOOK,
    styles: [
      {
        styleId: 'cat-storybook',
        styleLabelEn: 'Storybook',
        styleLabelZh: '可爱绘本',
        svgDataUrl: CAT_STYLE_STORYBOOK,
      },
      {
        styleId: 'cat-pixel',
        styleLabelEn: 'Pixel Art',
        styleLabelZh: '复古像素',
        svgDataUrl: CAT_STYLE_PIXEL,
      },
      {
        styleId: 'cat-neon',
        styleLabelEn: 'Neon Cyber',
        styleLabelZh: '霓虹潮酷',
        svgDataUrl: CAT_STYLE_NEON,
      },
    ],
  },
  {
    id: 'robot',
    choiceLabelZh: '小机器人',
    choiceLabelEn: 'A robot',
    defaultNameZh: '小铁豆',
    defaultNameEn: 'BEEP-8',
    promptZh: '可爱的蓝色圆润小机器人主角',
    promptEn: 'Friendly compact blue robot hero',
    svgDataUrl: ROBOT_STYLE_STORYBOOK,
    styles: [
      {
        styleId: 'robot-storybook',
        styleLabelEn: 'Storybook',
        styleLabelZh: '可爱绘本',
        svgDataUrl: ROBOT_STYLE_STORYBOOK,
      },
      {
        styleId: 'robot-pixel',
        styleLabelEn: 'Pixel Art',
        styleLabelZh: '复古像素',
        svgDataUrl: ROBOT_STYLE_PIXEL,
      },
      {
        styleId: 'robot-neon',
        styleLabelEn: 'Neon Mecha',
        styleLabelZh: '霓虹机甲',
        svgDataUrl: ROBOT_STYLE_NEON,
      },
    ],
  },
  {
    id: 'fox',
    choiceLabelZh: '小狐狸',
    choiceLabelEn: 'A fox',
    defaultNameZh: '小狐狸阿狸',
    defaultNameEn: 'Pip the Fox',
    promptZh: '机灵的红色森林小狐狸主角',
    promptEn: 'Clever red forest fox hero',
    svgDataUrl: FOX_STYLE_STORYBOOK,
    styles: [
      {
        styleId: 'fox-storybook',
        styleLabelEn: 'Storybook',
        styleLabelZh: '可爱绘本',
        svgDataUrl: FOX_STYLE_STORYBOOK,
      },
      {
        styleId: 'fox-pixel',
        styleLabelEn: 'Pixel Art',
        styleLabelZh: '复古像素',
        svgDataUrl: FOX_STYLE_PIXEL,
      },
      {
        styleId: 'fox-neon',
        styleLabelEn: 'Starlight',
        styleLabelZh: '星光幻想',
        svgDataUrl: FOX_STYLE_NEON,
      },
    ],
  },
  {
    id: 'astronaut',
    choiceLabelZh: '太空探险家',
    choiceLabelEn: 'An astronaut',
    defaultNameZh: '星际小宇',
    defaultNameEn: 'Nova Explorer',
    promptZh: '穿白色宇航服的小太空探险家主角',
    promptEn: 'Young space explorer hero in white suit',
    svgDataUrl: ASTRO_STYLE_STORYBOOK,
    styles: [
      {
        styleId: 'astro-storybook',
        styleLabelEn: 'Storybook',
        styleLabelZh: '可爱绘本',
        svgDataUrl: ASTRO_STYLE_STORYBOOK,
      },
      {
        styleId: 'astro-pixel',
        styleLabelEn: 'Pixel Art',
        styleLabelZh: '复古像素',
        svgDataUrl: ASTRO_STYLE_PIXEL,
      },
      {
        styleId: 'astro-neon',
        styleLabelEn: 'Cosmic Neon',
        styleLabelZh: '霓虹星际',
        svgDataUrl: ASTRO_STYLE_NEON,
      },
    ],
  },
];

export function getGuidanceHeroPresetCandidates(
  presetId: GuidanceHeroPresetId,
): AssetCandidate[] {
  const preset =
    GUIDANCE_HERO_PRESETS.find((p) => p.id === presetId) ?? GUIDANCE_HERO_PRESETS[0];
  return preset.styles.map((variant) => ({
    id: variant.styleId,
    styleLabelEn: variant.styleLabelEn,
    styleLabelZh: variant.styleLabelZh,
    previewUrl: variant.svgDataUrl,
  }));
}

export function resolveGuidanceHeroPresetId(
  asset: Pick<AssetItem, 'id' | 'guidancePresetId'>,
): GuidanceHeroPresetId | null {
  if (asset.guidancePresetId) return asset.guidancePresetId;
  for (const preset of GUIDANCE_HERO_PRESETS) {
    if (asset.id.startsWith(`asset-hero-${preset.id}-`)) {
      return preset.id;
    }
  }
  return null;
}

export function createGuidanceCharacterAsset(
  presetId: GuidanceHeroPresetId,
  lang: Language,
  customName?: string,
): AssetItem {
  const isZh = lang === 'zh';
  const preset =
    GUIDANCE_HERO_PRESETS.find((p) => p.id === presetId) ?? GUIDANCE_HERO_PRESETS[0];
  const presetCandidates = getGuidanceHeroPresetCandidates(preset.id);
  const stateSlot = createAssetStateSlot(
    isZh ? '默认' : 'Default',
    isZh ? preset.promptZh : preset.promptEn,
    'characters',
    0,
  );
  stateSlot.mediaUrl = presetCandidates[0].previewUrl;
  stateSlot.mediaKind = 'generated';
  stateSlot.candidates = presetCandidates;
  stateSlot.selectedCandidateId = presetCandidates[0].id;
  return {
    id: `asset-hero-${preset.id}-${Date.now().toString(36)}`,
    categoryId: 'characters',
    folderId: null,
    name: customName?.trim() || (isZh ? preset.defaultNameZh : preset.defaultNameEn),
    guidancePresetId: preset.id,
    states: [stateSlot],
    activeStateId: stateSlot.id,
  };
}

export type GuidanceObjectPresetId = 'rock' | 'coin' | 'slime' | 'fireball';

export interface GuidanceObjectPreset {
  id: GuidanceObjectPresetId;
  choiceLabelZh: string;
  choiceLabelEn: string;
  defaultNameZh: string;
  defaultNameEn: string;
  promptZh: string;
  promptEn: string;
  svgDataUrl: string;
  styles: readonly GuidanceHeroStyleVariant[];
}

const ROCK_STYLE_STORYBOOK = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="102" rx="34" ry="7" fill="#0F172A" opacity="0.16"/>
    <polygon points="24,78 34,36 64,24 94,42 98,76 74,98 38,96" fill="#64748B" stroke="#334155" stroke-width="3" stroke-linejoin="round"/>
    <polygon points="34,36 64,24 80,44 48,50" fill="#94A3B8"/>
    <polygon points="64,24 94,42 98,76 78,66 80,44" fill="#475569"/>
    <circle cx="48" cy="64" r="6" fill="#475569"/>
    <circle cx="72" cy="76" r="5" fill="#334155"/>
    <path d="M52 40 L60 52 L54 60" fill="none" stroke="#334155" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
`);

const ROCK_STYLE_PIXEL = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" shape-rendering="crispEdges">
    <rect x="28" y="98" width="64" height="6" fill="#0F172A" opacity="0.16"/>
    <rect x="40" y="24" width="40" height="10" fill="#94A3B8"/>
    <rect x="30" y="34" width="60" height="16" fill="#64748B"/>
    <rect x="24" y="50" width="72" height="30" fill="#64748B"/>
    <rect x="30" y="80" width="60" height="14" fill="#475569"/>
    <rect x="40" y="34" width="24" height="12" fill="#CBD5E1"/>
    <rect x="74" y="54" width="16" height="22" fill="#475569"/>
    <rect x="40" y="60" width="12" height="12" fill="#334155"/>
    <rect x="62" y="72" width="10" height="10" fill="#334155"/>
  </svg>
`);

const ROCK_STYLE_NEON = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="102" rx="34" ry="7" fill="#A855F7" opacity="0.24"/>
    <polygon points="24,78 34,36 64,24 94,42 98,76 74,98 38,96" fill="#1E1B4B" stroke="#C084FC" stroke-width="3" stroke-linejoin="round"/>
    <polygon points="34,36 64,24 78,44 46,52" fill="#312E81"/>
    <path d="M46 38 L58 56 L48 76" fill="none" stroke="#38BDF8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M58 56 L82 62" fill="none" stroke="#E879F9" stroke-width="2.5" stroke-linecap="round"/>
    <circle cx="72" cy="78" r="4" fill="#38BDF8"/>
  </svg>
`);

const COIN_STYLE_STORYBOOK = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="coinGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#FEF08A"/>
        <stop offset="50%" stop-color="#FACC15"/>
        <stop offset="100%" stop-color="#D97706"/>
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="104" rx="26" ry="6" fill="#0F172A" opacity="0.16"/>
    <circle cx="60" cy="58" r="36" fill="url(#coinGold)" stroke="#B45309" stroke-width="3"/>
    <circle cx="60" cy="58" r="27" fill="none" stroke="#FEF9C3" stroke-width="2.5"/>
    <polygon points="60,38 65,51 79,51 68,59 72,73 60,65 48,73 52,59 41,51 55,51" fill="#FFFBEB" stroke="#D97706" stroke-width="1.5"/>
    <circle cx="38" cy="34" r="3.5" fill="#FFFFFF" opacity="0.85"/>
  </svg>
`);

const COIN_STYLE_PIXEL = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" shape-rendering="crispEdges">
    <rect x="34" y="100" width="52" height="6" fill="#0F172A" opacity="0.14"/>
    <rect x="40" y="20" width="40" height="8" fill="#B45309"/>
    <rect x="32" y="28" width="56" height="8" fill="#FACC15"/>
    <rect x="26" y="36" width="68" height="44" fill="#FACC15"/>
    <rect x="32" y="80" width="56" height="8" fill="#D97706"/>
    <rect x="40" y="88" width="40" height="8" fill="#B45309"/>
    <rect x="36" y="36" width="10" height="36" fill="#FEF08A"/>
    <rect x="54" y="40" width="12" height="36" fill="#FFFBEB"/>
    <rect x="62" y="40" width="4" height="36" fill="#D97706"/>
  </svg>
`);

const COIN_STYLE_NEON = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="104" rx="28" ry="6" fill="#FACC15" opacity="0.26"/>
    <circle cx="60" cy="58" r="36" fill="#0F172A" stroke="#FACC15" stroke-width="3.5"/>
    <circle cx="60" cy="58" r="26" fill="#1E1B4B" stroke="#38BDF8" stroke-width="2"/>
    <polygon points="60,36 74,58 60,80 46,58" fill="#38BDF8" stroke="#FACC15" stroke-width="2.5"/>
    <polygon points="60,46 67,58 60,70 53,58" fill="#FEF08A"/>
  </svg>
`);

const SLIME_STYLE_STORYBOOK = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <defs>
      <linearGradient id="slimeGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#A78BFA"/>
        <stop offset="100%" stop-color="#7C3AED"/>
      </linearGradient>
    </defs>
    <ellipse cx="60" cy="100" rx="36" ry="7" fill="#0F172A" opacity="0.16"/>
    <path d="M22 86 C20 48, 38 28, 60 28 C82 28, 100 48, 98 86 C98 96, 84 98, 60 98 C36 98, 22 96, 22 86 Z" fill="url(#slimeGrad)" stroke="#5B21B6" stroke-width="2.5"/>
    <ellipse cx="42" cy="44" rx="8" ry="4.5" transform="rotate(-24 42 44)" fill="#EDE9FE" opacity="0.75"/>
    <circle cx="46" cy="64" r="6" fill="#FFFFFF"/>
    <circle cx="74" cy="64" r="6" fill="#FFFFFF"/>
    <circle cx="45" cy="64" r="3" fill="#1E1B4B"/>
    <circle cx="73" cy="64" r="3" fill="#1E1B4B"/>
    <path d="M52 78 Q60 84 68 78" fill="none" stroke="#EDE9FE" stroke-width="2.5" stroke-linecap="round"/>
  </svg>
`);

const SLIME_STYLE_PIXEL = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" shape-rendering="crispEdges">
    <rect x="24" y="96" width="72" height="6" fill="#0F172A" opacity="0.16"/>
    <rect x="42" y="30" width="36" height="10" fill="#4ADE80"/>
    <rect x="30" y="40" width="60" height="14" fill="#22C55E"/>
    <rect x="22" y="54" width="76" height="32" fill="#16A34A"/>
    <rect x="26" y="86" width="68" height="10" fill="#15803D"/>
    <rect x="36" y="44" width="12" height="8" fill="#BBF7D0"/>
    <rect x="40" y="60" width="10" height="10" fill="#FFFFFF"/>
    <rect x="42" y="62" width="5" height="6" fill="#0F172A"/>
    <rect x="70" y="60" width="10" height="10" fill="#FFFFFF"/>
    <rect x="72" y="62" width="5" height="6" fill="#0F172A"/>
    <rect x="52" y="76" width="16" height="5" fill="#052E16"/>
  </svg>
`);

const SLIME_STYLE_NEON = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="100" rx="36" ry="7" fill="#34D399" opacity="0.28"/>
    <path d="M22 86 C20 48, 38 28, 60 28 C82 28, 100 48, 98 86 C98 96, 84 98, 60 98 C36 98, 22 96, 22 86 Z" fill="#0F172A" stroke="#34D399" stroke-width="3"/>
    <path d="M32 82 C32 54, 44 40, 60 40 C76 40, 88 54, 88 82 Z" fill="#064E3B"/>
    <circle cx="46" cy="64" r="5" fill="#F472B6"/>
    <circle cx="74" cy="64" r="5" fill="#F472B6"/>
    <path d="M48 78 L54 74 L60 78 L66 74 L72 78" fill="none" stroke="#34D399" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>
`);

const FIREBALL_STYLE_STORYBOOK = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <defs>
      <radialGradient id="fbGlow" cx="50%" cy="62%" r="46%">
        <stop offset="0%" stop-color="#FEF9C3"/>
        <stop offset="55%" stop-color="#FB923C"/>
        <stop offset="100%" stop-color="#DC2626"/>
      </radialGradient>
    </defs>
    <ellipse cx="60" cy="104" rx="26" ry="6" fill="#F97316" opacity="0.24"/>
    <path d="M60 16 C76 34, 94 48, 92 70 C90 88, 76 98, 60 98 C44 98, 30 88, 28 70 C26 52, 42 40, 44 26 C48 34, 52 38, 60 16 Z" fill="url(#fbGlow)" stroke="#B91C1C" stroke-width="2.2"/>
    <path d="M60 44 C70 56, 76 64, 74 76 C72 86, 66 90, 60 90 C54 90, 48 86, 46 76 C44 64, 52 56, 60 44 Z" fill="#FEF08A"/>
    <circle cx="52" cy="70" r="3.5" fill="#7C2D12"/>
    <circle cx="68" cy="70" r="3.5" fill="#7C2D12"/>
  </svg>
`);

const FIREBALL_STYLE_PIXEL = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120" shape-rendering="crispEdges">
    <rect x="34" y="100" width="52" height="6" fill="#F97316" opacity="0.22"/>
    <rect x="54" y="18" width="12" height="12" fill="#EF4444"/>
    <rect x="44" y="30" width="32" height="14" fill="#F97316"/>
    <rect x="32" y="44" width="56" height="18" fill="#F97316"/>
    <rect x="28" y="62" width="64" height="24" fill="#DC2626"/>
    <rect x="38" y="86" width="44" height="10" fill="#B91C1C"/>
    <rect x="44" y="48" width="32" height="32" fill="#FACC15"/>
    <rect x="50" y="58" width="20" height="18" fill="#FEF9C3"/>
    <rect x="46" y="64" width="6" height="6" fill="#7C2D12"/>
    <rect x="68" y="64" width="6" height="6" fill="#7C2D12"/>
  </svg>
`);

const FIREBALL_STYLE_NEON = encodeInlineSvg(`
  <svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 120 120">
    <ellipse cx="60" cy="104" rx="28" ry="6" fill="#38BDF8" opacity="0.28"/>
    <path d="M60 14 C78 34, 94 48, 92 70 C90 88, 76 98, 60 98 C44 98, 30 88, 28 70 C26 52, 42 40, 44 26 C48 34, 52 38, 60 14 Z" fill="#0F172A" stroke="#38BDF8" stroke-width="3"/>
    <path d="M60 36 C72 50, 80 62, 78 76 C76 86, 68 90, 60 90 C52 90, 44 86, 42 76 C40 62, 50 50, 60 36 Z" fill="#1D4ED8" stroke="#7DD3FC" stroke-width="2"/>
    <circle cx="60" cy="72" r="10" fill="#E0F2FE"/>
  </svg>
`);

export const GUIDANCE_OBJECT_PRESETS: readonly GuidanceObjectPreset[] = [
  {
    id: 'rock',
    choiceLabelZh: '一颗滚石',
    choiceLabelEn: 'A rock',
    defaultNameZh: '滚动巨石',
    defaultNameEn: 'Rolling Rock',
    promptZh: '滚落的石头障碍物',
    promptEn: 'Rolling boulder obstacle',
    svgDataUrl: ROCK_STYLE_STORYBOOK,
    styles: [
      {
        styleId: 'rock-storybook',
        styleLabelEn: 'Storybook',
        styleLabelZh: '可爱绘本',
        svgDataUrl: ROCK_STYLE_STORYBOOK,
      },
      {
        styleId: 'rock-pixel',
        styleLabelEn: 'Pixel Art',
        styleLabelZh: '复古像素',
        svgDataUrl: ROCK_STYLE_PIXEL,
      },
      {
        styleId: 'rock-neon',
        styleLabelEn: 'Neon Crystal',
        styleLabelZh: '霓虹晶石',
        svgDataUrl: ROCK_STYLE_NEON,
      },
    ],
  },
  {
    id: 'coin',
    choiceLabelZh: '一枚金币',
    choiceLabelEn: 'A coin',
    defaultNameZh: '闪亮金币',
    defaultNameEn: 'Gold Coin',
    promptZh: '发光的黄金收集币',
    promptEn: 'Shiny golden collectible coin',
    svgDataUrl: COIN_STYLE_STORYBOOK,
    styles: [
      {
        styleId: 'coin-storybook',
        styleLabelEn: 'Storybook',
        styleLabelZh: '可爱绘本',
        svgDataUrl: COIN_STYLE_STORYBOOK,
      },
      {
        styleId: 'coin-pixel',
        styleLabelEn: 'Pixel Art',
        styleLabelZh: '复古像素',
        svgDataUrl: COIN_STYLE_PIXEL,
      },
      {
        styleId: 'coin-neon',
        styleLabelEn: 'Cyber Token',
        styleLabelZh: '霓虹芯片',
        svgDataUrl: COIN_STYLE_NEON,
      },
    ],
  },
  {
    id: 'slime',
    choiceLabelZh: '一只史莱姆',
    choiceLabelEn: 'A slime',
    defaultNameZh: '跳跳史莱姆',
    defaultNameEn: 'Bouncy Slime',
    promptZh: '爱蹦跳的小史莱姆怪物',
    promptEn: 'Bouncy cute slime creature',
    svgDataUrl: SLIME_STYLE_STORYBOOK,
    styles: [
      {
        styleId: 'slime-storybook',
        styleLabelEn: 'Storybook',
        styleLabelZh: '可爱绘本',
        svgDataUrl: SLIME_STYLE_STORYBOOK,
      },
      {
        styleId: 'slime-pixel',
        styleLabelEn: 'Pixel Art',
        styleLabelZh: '复古像素',
        svgDataUrl: SLIME_STYLE_PIXEL,
      },
      {
        styleId: 'slime-neon',
        styleLabelEn: 'Neon Ooze',
        styleLabelZh: '霓虹怪兽',
        svgDataUrl: SLIME_STYLE_NEON,
      },
    ],
  },
  {
    id: 'fireball',
    choiceLabelZh: '一颗火球',
    choiceLabelEn: 'A fireball',
    defaultNameZh: '烈焰火球',
    defaultNameEn: 'Fireball',
    promptZh: '炽热飞来的火球障碍',
    promptEn: 'Blazing flying fireball hazard',
    svgDataUrl: FIREBALL_STYLE_STORYBOOK,
    styles: [
      {
        styleId: 'fireball-storybook',
        styleLabelEn: 'Storybook',
        styleLabelZh: '可爱绘本',
        svgDataUrl: FIREBALL_STYLE_STORYBOOK,
      },
      {
        styleId: 'fireball-pixel',
        styleLabelEn: 'Pixel Art',
        styleLabelZh: '复古像素',
        svgDataUrl: FIREBALL_STYLE_PIXEL,
      },
      {
        styleId: 'fireball-neon',
        styleLabelEn: 'Plasma Orb',
        styleLabelZh: '蓝焰能量',
        svgDataUrl: FIREBALL_STYLE_NEON,
      },
    ],
  },
];

export function getGuidanceObjectPresetCandidates(
  presetId: GuidanceObjectPresetId,
): AssetCandidate[] {
  const preset =
    GUIDANCE_OBJECT_PRESETS.find((p) => p.id === presetId) ?? GUIDANCE_OBJECT_PRESETS[0];
  return preset.styles.map((variant) => ({
    id: variant.styleId,
    styleLabelEn: variant.styleLabelEn,
    styleLabelZh: variant.styleLabelZh,
    previewUrl: variant.svgDataUrl,
  }));
}

export function resolveGuidanceObjectPresetId(
  asset: Pick<AssetItem, 'id' | 'guidanceObjectPresetId'>,
): GuidanceObjectPresetId | null {
  if (asset.guidanceObjectPresetId) return asset.guidanceObjectPresetId;
  for (const preset of GUIDANCE_OBJECT_PRESETS) {
    if (asset.id.startsWith(`asset-obj-${preset.id}-`)) {
      return preset.id;
    }
  }
  return null;
}

export function createGuidanceObjectAsset(
  presetId: GuidanceObjectPresetId,
  lang: Language,
  customName?: string,
): AssetItem {
  const isZh = lang === 'zh';
  const preset =
    GUIDANCE_OBJECT_PRESETS.find((p) => p.id === presetId) ?? GUIDANCE_OBJECT_PRESETS[0];
  const presetCandidates = getGuidanceObjectPresetCandidates(preset.id);
  const stateSlot = createAssetStateSlot(
    isZh ? '默认' : 'Default',
    isZh ? preset.promptZh : preset.promptEn,
    'objects',
    0,
  );
  stateSlot.mediaUrl = presetCandidates[0].previewUrl;
  stateSlot.mediaKind = 'generated';
  stateSlot.candidates = presetCandidates;
  stateSlot.selectedCandidateId = presetCandidates[0].id;
  return {
    id: `asset-obj-${preset.id}-${Date.now().toString(36)}`,
    categoryId: 'objects',
    folderId: null,
    name: customName?.trim() || (isZh ? preset.defaultNameZh : preset.defaultNameEn),
    guidanceObjectPresetId: preset.id,
    states: [stateSlot],
    activeStateId: stateSlot.id,
  };
}

export interface InitialAssetLibraryData {
  folders: AssetSubFolder[];
  items: AssetItem[];
  unlockedCategories: Record<AssetCategoryId, boolean>;
}

/**
 * First-time game starts with a completely empty `My Game Assets` library
 * (preserving only the immutable Game UI default subfolders) so students build their own assets!
 */
export function createInitialAssetLibrary(_lang: Language): InitialAssetLibraryData {
  const folders: AssetSubFolder[] = ensureGameUiDefaultFolders([]);
  return {
    folders,
    items: [],
    unlockedCategories: {
      characters: true,
      objects: true,
      backgrounds: true,
      interface: true,
      effects: true,
    },
  };
}
