import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Flame,
  Gauge,
  GitCommitHorizontal,
  MoveLeft,
  MoveRight,
  Play,
  Sparkles,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import {
  GUIDANCE_HERO_PRESETS,
  GUIDANCE_OBJECT_PRESETS,
  type AssetItem,
  type GuidanceHeroPresetId,
  type GuidanceObjectPresetId,
} from '../asset-library/assetLibraryModel';
import { COPY, type Language } from '../../../shared/i18n';

export type GuidanceActionChoice = 'jump' | 'move' | 'fire';
export type GuidanceChallengeChoice = 'move' | 'bounce' | 'fall';
export type GuidanceOutcomeDimension = 'score' | 'visual-effect' | 'object-speed';
export type GuidanceOutcomeDetail =
  | { kind: 'score'; delta: number }
  | { kind: 'visual-effect'; effect: 'flash' | 'shake' | 'hide' }
  | { kind: 'object-speed'; mode: 'faster' | 'slower' | 'stop' };

export type GuidancePhase =
  | 'ask-hero'
  | 'hero-unlocked'
  | 'name-hero'
  | 'assets-zone-tour'
  | 'ask-action'
  | 'action-unlocked'
  | 'board-zone-tour'
  | 'play-intro'
  | 'play-try'
  | 'play-celebrate'
  | 'play-unlocked'
  | 'ask-object'
  | 'object-unlocked'
  | 'name-object'
  | 'ask-challenge'
  | 'challenge-unlocked'
  | 'play-test-disconnected'
  | 'play-discover-disconnect'
  | 'connect-action-challenge'
  | 'play-test-connected'
  | 'play-connected-worked'
  | 'connect-unlocked'
  | 'ask-outcome-type'
  | 'explain-property-why'
  | 'create-score-property'
  | 'property-unlocked'
  | 'ask-outcome-detail'
  | 'outcome-unlocked'
  | 'connect-outcome'
  | 'edge-type-tip'
  | 'play-test-unconditional'
  | 'discover-need-condition'
  | 'add-edge-condition'
  | 'condition-unlocked'
  | 'play-test-final'
  | 'loop-complete'
  | 'game-feeling-north-star'
  | 'done';

export interface InferredGuidanceEvent {
  eventId: 'hits' | 'touches';
  eventLabelZh: string;
  eventLabelEn: string;
  /** Exact verb matching EVENT_CATALOG (for condition sentences like "Hero touches Rock") */
  verbZh: string;
  verbEn: string;
  /** Natural contact-oriented phrasing based on the Hero + Object action combo */
  contactPhraseZh: (hero: string, obj: string) => string;
  contactPhraseEn: (hero: string, obj: string) => string;
}

/** Infer a contact-oriented, 100% consistent Event from Hero Action + Object Challenge */
export function inferGuidanceEvent(
  action: GuidanceActionChoice | null,
  challenge: GuidanceChallengeChoice | null,
): InferredGuidanceEvent {
  if (action === 'fire') {
    return {
      eventId: 'hits',
      eventLabelZh: '攻击击中',
      eventLabelEn: 'Attack Hits',
      verbZh: '击中了',
      verbEn: 'hits',
      contactPhraseZh: (h, o) => `${h} 每击中「${o}」一次`,
      contactPhraseEn: (h, o) => `every time ${h} hits "${o}"`,
    };
  }
  if (action === 'jump' && (challenge === 'fall' || challenge === 'bounce')) {
    return {
      eventId: 'touches',
      eventLabelZh: '碰到 / 接触',
      eventLabelEn: 'Touches',
      verbZh: '碰到了',
      verbEn: 'touches',
      contactPhraseZh: (h, o) => `${h} 每跳起来接住（碰到）「${o}」一次`,
      contactPhraseEn: (h, o) => `every time ${h} jumps to catch (touches) "${o}"`,
    };
  }
  if (action === 'move' && challenge === 'fall') {
    return {
      eventId: 'touches',
      eventLabelZh: '碰到 / 接触',
      eventLabelEn: 'Touches',
      verbZh: '碰到了',
      verbEn: 'touches',
      contactPhraseZh: (h, o) => `${h} 每移动接住（碰到）「${o}」一次`,
      contactPhraseEn: (h, o) => `every time ${h} catches (touches) "${o}"`,
    };
  }
  return {
    eventId: 'touches',
    eventLabelZh: '碰到 / 接触',
    eventLabelEn: 'Touches',
    verbZh: '碰到了',
    verbEn: 'touches',
    contactPhraseZh: (h, o) => `${h} 每碰到「${o}」一次`,
    contactPhraseEn: (h, o) => `every time ${h} touches "${o}"`,
  };
}

const GUIDANCE_ACTION_OPTIONS: readonly {
  id: GuidanceActionChoice;
  labelEn: string;
  labelZh: string;
}[] = [
  { id: 'jump', labelEn: 'Jump', labelZh: '跳跃 (Jump)' },
  { id: 'move', labelEn: 'Move', labelZh: '移动 (Move)' },
  { id: 'fire', labelEn: 'Fire', labelZh: '发射 (Fire)' },
];

const GUIDANCE_CHALLENGE_OPTIONS: readonly {
  id: GuidanceChallengeChoice;
  labelEn: string;
  labelZh: string;
}[] = [
  { id: 'move', labelEn: 'Move toward hero', labelZh: '向角色移动过来 (Move)' },
  { id: 'bounce', labelEn: 'Bounce across stage', labelZh: '弹跳前进 (Bounce)' },
  { id: 'fall', labelEn: 'Fall from above', labelZh: '从上方掉落 (Fall)' },
];

function renderGuidanceActionIcon(id: GuidanceActionChoice) {
  const cls = 'w-3.5 h-3.5 shrink-0';
  switch (id) {
    case 'jump':
      return <ArrowUp className={cls} aria-hidden="true" />;
    case 'move':
      return <MoveRight className={cls} aria-hidden="true" />;
    case 'fire':
      return <Flame className={cls} aria-hidden="true" />;
  }
}

function renderGuidanceChallengeIcon(id: GuidanceChallengeChoice) {
  const cls = 'w-3.5 h-3.5 shrink-0';
  switch (id) {
    case 'move':
      return <MoveLeft className={cls} aria-hidden="true" />;
    case 'bounce':
      return <Activity className={cls} aria-hidden="true" />;
    case 'fall':
      return <ArrowDown className={cls} aria-hidden="true" />;
  }
}

function formatKeyForGuidance(rawKey: string, isZh: boolean): string {
  const k = rawKey.trim();
  if (!k || k.toLowerCase() === 'space') return isZh ? '空格键 (Space)' : 'Space';
  if (k === 'ArrowLeft/ArrowRight' || k.toLowerCase() === 'left/right') {
    return isZh ? '左右方向键 (← / →)' : 'Left / Right Arrows (← / →)';
  }
  if (k === 'ArrowRight') return isZh ? '方向右键 (→)' : 'Right Arrow (→)';
  if (k === 'ArrowLeft') return isZh ? '方向左键 (←)' : 'Left Arrow (←)';
  if (k === 'ArrowUp') return isZh ? '方向上键 (↑)' : 'Up Arrow (↑)';
  if (k === 'ArrowDown') return isZh ? '方向下键 (↓)' : 'Down Arrow (↓)';
  return k;
}

interface FloatingGuidanceProps {
  lang: Language;
  phase: GuidancePhase;
  focusedCardNodeId: string | null;
  focusedEdgeId: string | null;
  heroAsset: AssetItem | null;
  objectAsset: AssetItem | null;
  chosenAction: GuidanceActionChoice | null;
  chosenChallenge: GuidanceChallengeChoice | null;
  chosenOutcomeDimension: GuidanceOutcomeDimension | null;
  guidedScoreInitial: number;
  guidedScoreDelta: number;
  liveScoreValue: number | null;
  outcomeConnectedFrom: 'action' | 'challenge' | null;
  outcomeTriggerCount: number;
  gameFeeling: string;
  actionKeyLabel: string;
  playMode: 'preview' | 'playing' | 'paused';
  playActionCount: number;
  playTargetCount: number;
  cardAnchorLeftPx: number;
  assetsRightPx: number;
  playPanelWidthPx: number;
  onSelectHeroPreset: (presetId: GuidanceHeroPresetId) => void;
  onAcknowledgeHeroCard: () => void;
  onRenameHero: (nextName: string) => void;
  onFinishNamingHero: () => void;
  onAcknowledgeAssetsZone: () => void;
  onSelectHeroAction: (action: GuidanceActionChoice) => void;
  onAcknowledgeActionCard: () => void;
  onAcknowledgeBoardZone: () => void;
  onStartPlayTry: () => void;
  onAcknowledgePlayCelebrate: () => void;
  onAcknowledgePlayZone: () => void;
  onSelectObjectPreset: (presetId: GuidanceObjectPresetId) => void;
  onAcknowledgeObjectCard: () => void;
  onRenameObject: (nextName: string) => void;
  onFinishNamingObject: () => void;
  onSelectChallengeAction: (choice: GuidanceChallengeChoice) => void;
  onAcknowledgeChallengeCard: () => void;
  onAdvanceDisconnectedDiscover: () => void;
  onStartConnectActionChallenge: () => void;
  onAutoConnectActionChallenge: () => void;
  onAdvanceConnectedUnlock: () => void;
  onAcknowledgeConnectedWorked: () => void;
  onAcknowledgeConnectTool: () => void;
  onSelectOutcomeDimension: (dim: GuidanceOutcomeDimension) => void;
  onStartCreateScoreProperty: () => void;
  onSubmitScoreProperty: (initialValue: number) => void;
  onAcknowledgePropertyTool: () => void;
  onSubmitOutcomeDetail: (detail: GuidanceOutcomeDetail) => void;
  onAcknowledgeOutcomeCard: () => void;
  onAutoConnectOutcome: () => void;
  onAcknowledgeEdgeTypeTip: () => void;
  onAdvanceDiscoverCondition: () => void;
  onStartAddEdgeCondition: () => void;
  onAutoAddEdgeCondition: () => void;
  onAcknowledgeConditionTool: () => void;
  onAdvanceLoopComplete: () => void;
  onProceedToNorthStar: () => void;
  onSaveGameFeeling: (feeling: string) => void;
  onCompleteStep: () => void;
  onSkip: () => void;
}

interface AnchoredCardBox {
  cardLeft: number;
  cardTop: number;
  cardWidth: number;
  cardHeight: number;
  popLeft: number;
  popTop: number;
  placement: 'below' | 'right' | 'left' | 'above';
  caretOffset: number;
}

function CardAnchoredToolShell({
  targetNodeId,
  targetSelector,
  tone = 'tool',
  showTargetRing = true,
  preferredPlacement = 'below',
  zIndexClass = 'z-[55]',
  width = 348,
  ariaLabel,
  children,
}: {
  targetNodeId?: string | null;
  targetSelector?: string | null;
  tone?: 'tool' | 'guide';
  showTargetRing?: boolean;
  preferredPlacement?: 'below' | 'above';
  zIndexClass?: string;
  width?: number;
  ariaLabel: string;
  children: ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<AnchoredCardBox | null>(null);

  const effectiveSelector =
    targetSelector ?? (targetNodeId ? `[data-board-node-id="${targetNodeId}"]` : null);

  useLayoutEffect(() => {
    if (!effectiveSelector) {
      setBox(null);
      return;
    }

    const measure = () => {
      const host = hostRef.current;
      if (!host) return;
      const el = document.querySelector<HTMLElement>(effectiveSelector);
      if (!el) return;
      const hostRect = host.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      if (elRect.width <= 0 || elRect.height <= 0) return;

      const cardLeft = elRect.left - hostRect.left;
      const cardTop = elRect.top - hostRect.top;
      const cardWidth = elRect.width;
      const cardHeight = elRect.height;
      const cardRight = cardLeft + cardWidth;
      const cardBottom = cardTop + cardHeight;
      const cardCx = cardLeft + cardWidth / 2;
      const cardCy = cardTop + cardHeight / 2;

      const popW = Math.min(width, hostRect.width - 24);
      const popH = cardRef.current?.offsetHeight || 200;
      const gap = 14;
      const margin = 12;

      const spaceBelow = hostRect.height - cardBottom - margin;
      const spaceRight = hostRect.width - cardRight - margin;
      const spaceAbove = cardTop - margin;
      const spaceLeft = cardLeft - margin;

      let placement: AnchoredCardBox['placement'] = 'below';
      let popLeft = Math.max(margin, Math.min(hostRect.width - popW - margin, cardCx - popW / 2));
      let popTop = cardBottom + gap;
      let caretOffset = Math.max(24, Math.min(popW - 24, cardCx - popLeft));

      if (preferredPlacement === 'above' && spaceAbove >= popH + gap) {
        placement = 'above';
        popLeft = Math.max(margin, Math.min(hostRect.width - popW - margin, cardCx - popW / 2));
        popTop = cardTop - popH - gap;
        caretOffset = Math.max(24, Math.min(popW - 24, cardCx - popLeft));
      } else if (spaceBelow >= popH + gap) {
        placement = 'below';
        popLeft = Math.max(margin, Math.min(hostRect.width - popW - margin, cardCx - popW / 2));
        popTop = cardBottom + gap;
        caretOffset = Math.max(24, Math.min(popW - 24, cardCx - popLeft));
      } else if (spaceAbove >= popH + gap) {
        placement = 'above';
        popLeft = Math.max(margin, Math.min(hostRect.width - popW - margin, cardCx - popW / 2));
        popTop = cardTop - popH - gap;
        caretOffset = Math.max(24, Math.min(popW - 24, cardCx - popLeft));
      } else if (spaceRight >= popW + gap) {
        placement = 'right';
        popLeft = cardRight + gap;
        popTop = Math.max(margin, Math.min(hostRect.height - popH - margin, cardCy - popH / 2));
        caretOffset = Math.max(24, Math.min(popH - 24, cardCy - popTop));
      } else if (spaceLeft >= popW + gap) {
        placement = 'left';
        popLeft = cardLeft - popW - gap;
        popTop = Math.max(margin, Math.min(hostRect.height - popH - margin, cardCy - popH / 2));
        caretOffset = Math.max(24, Math.min(popH - 24, cardCy - popTop));
      } else {
        placement = 'right';
        popLeft = Math.max(margin, Math.min(hostRect.width - popW - margin, cardRight + gap));
        popTop = Math.max(margin, Math.min(hostRect.height - popH - margin, cardTop));
        caretOffset = Math.max(24, Math.min(popH - 24, cardCy - popTop));
      }

      setBox({
        cardLeft,
        cardTop,
        cardWidth,
        cardHeight,
        popLeft,
        popTop,
        placement,
        caretOffset,
      });
    };

    measure();
    let rafId = 0;
    let frames = 0;
    const tick = () => {
      measure();
      frames += 1;
      if (frames < 12) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measure);
    };
  }, [effectiveSelector, width]);

  const isGuide = tone === 'guide';
  const cardSurfaceCls = isGuide
    ? 'bg-[#FFFDF7] text-[#14244B] rounded-2xl border-2 border-[#FCD34D] shadow-[0_20px_50px_rgba(15,23,42,0.22)] ring-4 ring-[#FBC53D]/25'
    : 'bg-[#0F172A] text-white rounded-2xl border border-[#38BDF8]/65 shadow-[0_24px_60px_rgba(15,23,42,0.52)] ring-2 ring-[#38BDF8]/30';
  const caretBgCls = isGuide ? 'bg-[#FFFDF7]' : 'bg-[#0F172A]';
  const caretBorderTopLeft = isGuide
    ? 'border-l-2 border-t-2 border-[#FCD34D]'
    : 'border-l border-t border-[#38BDF8]/65';
  const caretBorderBottomRight = isGuide
    ? 'border-r-2 border-b-2 border-[#FCD34D]'
    : 'border-r border-b border-[#38BDF8]/65';
  const caretBorderLeftBottom = isGuide
    ? 'border-l-2 border-b-2 border-[#FCD34D]'
    : 'border-l border-b border-[#38BDF8]/65';
  const caretBorderRightTop = isGuide
    ? 'border-r-2 border-t-2 border-[#FCD34D]'
    : 'border-r border-t border-[#38BDF8]/65';

  return (
    <div ref={hostRef} className={`pointer-events-none absolute inset-0 ${zIndexClass}`}>
      {box && showTargetRing && (
        <div
          aria-hidden="true"
          style={{
            left: `${Math.round(box.cardLeft - 5)}px`,
            top: `${Math.round(box.cardTop - 5)}px`,
            width: `${Math.round(box.cardWidth + 10)}px`,
            height: `${Math.round(box.cardHeight + 10)}px`,
          }}
          className="pointer-events-none absolute rounded-2xl ring-2 ring-[#38BDF8] shadow-[0_0_26px_rgba(56,189,248,0.45)] transition-all duration-150"
        />
      )}

      <div
        style={
          box
            ? {
                left: `${Math.round(box.popLeft)}px`,
                top: `${Math.round(box.popTop)}px`,
                width: `${width}px`,
              }
            : {
                right: '16px',
                top: '64px',
                width: `${width}px`,
              }
        }
        className="pointer-events-none absolute max-w-[calc(100%-24px)]"
      >
        <div
          ref={cardRef}
          role="dialog"
          aria-label={ariaLabel}
          onPointerDown={(e) => e.stopPropagation()}
          className={`relative pointer-events-auto p-4 space-y-3 ${cardSurfaceCls}`}
        >
          {box?.placement === 'below' && (
            <span
              aria-hidden="true"
              style={{ left: `${Math.round(box.caretOffset - 8)}px` }}
              className={`absolute -top-2 w-4 h-4 rotate-45 ${caretBgCls} ${caretBorderTopLeft}`}
            />
          )}
          {box?.placement === 'above' && (
            <span
              aria-hidden="true"
              style={{ left: `${Math.round(box.caretOffset - 8)}px` }}
              className={`absolute -bottom-2 w-4 h-4 rotate-45 ${caretBgCls} ${caretBorderBottomRight}`}
            />
          )}
          {box?.placement === 'right' && (
            <span
              aria-hidden="true"
              style={{ top: `${Math.round(box.caretOffset - 8)}px` }}
              className={`absolute -left-2 w-4 h-4 rotate-45 ${caretBgCls} ${caretBorderLeftBottom}`}
            />
          )}
          {box?.placement === 'left' && (
            <span
              aria-hidden="true"
              style={{ top: `${Math.round(box.caretOffset - 8)}px` }}
              className={`absolute -right-2 w-4 h-4 rotate-45 ${caretBgCls} ${caretBorderRightTop}`}
            />
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

export function FloatingGuidance({
  lang,
  phase,
  focusedCardNodeId,
  focusedEdgeId,
  heroAsset,
  objectAsset,
  chosenAction,
  chosenChallenge,
  chosenOutcomeDimension,
  guidedScoreInitial,
  guidedScoreDelta,
  liveScoreValue,
  outcomeConnectedFrom,
  outcomeTriggerCount,
  gameFeeling,
  actionKeyLabel,
  playMode,
  playActionCount,
  playTargetCount,
  cardAnchorLeftPx,
  assetsRightPx,
  playPanelWidthPx,
  onSelectHeroPreset,
  onAcknowledgeHeroCard,
  onRenameHero,
  onFinishNamingHero,
  onAcknowledgeAssetsZone,
  onSelectHeroAction,
  onAcknowledgeActionCard,
  onAcknowledgeBoardZone,
  onStartPlayTry,
  onAcknowledgePlayCelebrate,
  onAcknowledgePlayZone,
  onSelectObjectPreset,
  onAcknowledgeObjectCard,
  onRenameObject,
  onFinishNamingObject,
  onSelectChallengeAction,
  onAcknowledgeChallengeCard,
  onAdvanceDisconnectedDiscover,
  onStartConnectActionChallenge,
  onAutoConnectActionChallenge,
  onAdvanceConnectedUnlock,
  onAcknowledgeConnectedWorked,
  onAcknowledgeConnectTool,
  onSelectOutcomeDimension,
  onStartCreateScoreProperty,
  onSubmitScoreProperty,
  onAcknowledgePropertyTool,
  onSubmitOutcomeDetail,
  onAcknowledgeOutcomeCard,
  onAutoConnectOutcome,
  onAcknowledgeEdgeTypeTip,
  onAdvanceDiscoverCondition,
  onStartAddEdgeCondition,
  onAutoAddEdgeCondition,
  onAcknowledgeConditionTool,
  onAdvanceLoopComplete,
  onProceedToNorthStar,
  onSaveGameFeeling,
  onCompleteStep,
  onSkip,
}: FloatingGuidanceProps) {
  const isZh = lang === 'zh';
  const [catError, setCatError] = useState(false);
  const [actionDropdownOpen, setActionDropdownOpen] = useState(false);
  const [challengeDropdownOpen, setChallengeDropdownOpen] = useState(false);
  const [scoreStartDraft, setScoreStartDraft] = useState('0');
  const [feelingDraft, setFeelingDraft] = useState(gameFeeling);

  if (phase === 'done') {
    return null;
  }

  const heroDisplayName =
    heroAsset?.name.trim() || (isZh ? '你的主人公' : 'your hero');
  const objectDisplayName =
    objectAsset?.name.trim() || (isZh ? '这个物品' : 'the object');
  const displayKey = formatKeyForGuidance(actionKeyLabel, isZh);
  const actionWordZh =
    chosenAction === 'jump' ? '跳跃' : chosenAction === 'fire' ? '发射' : '移动';
  const actionWordEn =
    chosenAction === 'jump' ? 'Jump' : chosenAction === 'fire' ? 'Fire' : 'Move';

  // =========================================================================
  // 引导卡 · Step 1A: Pick a protagonist
  // =========================================================================
  if (phase === 'ask-hero') {
    return (
      <div className="pointer-events-none absolute inset-0 z-[55] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-label={isZh ? '新手引导' : 'Guidance'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[420px] bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_20px_54px_rgba(20,36,75,0.20)] ring-4 ring-[#FBC53D]/25 p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-11 h-11 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 1 步 · 创造主人公' : 'Step 1 · Create Your Hero'}</span>
                </span>
                <h2 className="font-display text-base font-bold text-[#14244B] leading-snug">
                  {isZh ? '欢迎来到 Tinker 550!!' : 'Welcome to Tinker 550!!'}
                </h2>
                <p className="mt-1 text-[12.5px] text-[#475569] leading-relaxed">
                  {isZh
                    ? '首先，请想象一个游戏的主人公，先选择一个角色吧：'
                    : 'First, imagine the hero of your game — pick a starter character:'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '跳过引导' : 'Skip guide'}
              className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="guidance-hero-select"
              className="text-[11px] font-semibold text-[#334155] block"
            >
              {isZh ? '选择一个主人公' : 'Pick a protagonist'}
            </label>
            <select
              id="guidance-hero-select"
              defaultValue=""
              onChange={(e) => {
                const val = e.target.value as GuidanceHeroPresetId | '';
                if (val) onSelectHeroPreset(val);
              }}
              className="w-full px-3 py-2 text-xs font-semibold text-[#14244B] bg-white border border-[#F59E0B]/60 focus:border-[#D97706] rounded-xl focus:outline-none transition-colors cursor-pointer"
            >
              <option value="" disabled>
                {isZh ? '请选择...' : 'Select one...'}
              </option>
              {GUIDANCE_HERO_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {isZh ? preset.choiceLabelZh : preset.choiceLabelEn}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 工具卡 · Step 1B: Explain unlocked Character Card
  // =========================================================================
  if (phase === 'hero-unlocked') {
    return (
      <div
        style={{ left: `min(${cardAnchorLeftPx}px, calc(100% - 336px))` }}
        className="pointer-events-none absolute top-14 z-[55] w-[320px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? 'Character 卡片说明' : 'Character Card Guide'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#0F172A] text-white rounded-2xl border border-[#38BDF8]/65 shadow-[0_24px_60px_rgba(15,23,42,0.52)] ring-2 ring-[#38BDF8]/30 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -left-2 w-4 h-4 bg-[#0F172A] border-l border-b border-[#38BDF8]/65 rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
                {isZh ? '恭喜你解锁了 Character 卡片！' : 'You unlocked the Character card!'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
            {isZh
              ? '这张 Character 卡片用来管理你的主人公：你可以在这里更换或生成它的外观图片、添加不同状态（比如开心、受伤）、配置音效，还可以为它添加属性，并在画板上随时使用。'
              : 'This Character card manages your hero — here you can change or generate its look, add states (like happy or hurt), attach sound effects, and add properties to use on the board.'}
          </p>

          <div className="relative rounded-xl bg-[#38BDF8]/12 border border-[#38BDF8]/35 px-3 py-2 text-[11px] text-[#BAE6FD] leading-relaxed">
            {isZh
              ? '入口提示：以后想新增角色，点击左侧 My Game Assets 顶部高亮的「新建素材」图标即可创建。'
              : 'Where to create more: Click the glowing Create Asset icon at the top of My Game Assets on the left anytime.'}
          </div>

          <div className="relative flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={onAcknowledgeHeroCard}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
            >
              <span>{isZh ? '知道了' : 'Got it'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 1C: Name the hero
  // =========================================================================
  if (phase === 'name-hero') {
    return (
      <div
        style={{ left: `min(${cardAnchorLeftPx}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-14 z-[55] w-[332px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '给主人公取名' : 'Name Your Hero'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.34)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -left-2 w-4 h-4 bg-[#FFFDF7] border-l-2 border-b-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 1 步 · 命名主人公' : 'Step 1 · Name Your Hero'}</span>
                </span>
                <h3 className="font-display text-sm font-bold text-[#14244B] leading-snug">
                  {isZh ? '给你的主人公起个名字吧！' : 'Now, give your hero a name!'}
                </h3>
                <p className="mt-0.5 text-[11.5px] text-[#475569] leading-relaxed">
                  {isZh
                    ? '输入的名字会立刻同步到左侧的角色卡片上。'
                    : 'Type a name below and watch it update on your Character card.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {heroAsset && (
            <input
              id="guidance-hero-name"
              type="text"
              autoFocus
              value={heroAsset.name}
              onChange={(e) => onRenameHero(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onFinishNamingHero();
                }
              }}
              placeholder={isZh ? '输入主人公名字...' : 'Enter hero name...'}
              className="relative w-full px-3 py-2 text-xs font-semibold text-[#14244B] bg-white border border-[#F59E0B]/60 focus:border-[#D97706] rounded-xl focus:outline-none transition-colors"
            />
          )}

          <div className="relative flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={onFinishNamingHero}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{isZh ? '下一步' : 'Next'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 工具卡 · Between Step 1 & Step 2: Spotlight ENTIRE My Game Assets Zone
  // =========================================================================
  if (phase === 'assets-zone-tour') {
    return (
      <div
        style={{ left: `min(${assetsRightPx + 14}px, calc(100% - 346px))` }}
        className="pointer-events-none absolute top-16 z-[55] w-[332px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? 'My Game Assets 区域说明' : 'My Game Assets Guide'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#0F172A] text-white rounded-2xl border border-[#38BDF8]/65 shadow-[0_24px_60px_rgba(15,23,42,0.52)] ring-2 ring-[#38BDF8]/30 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -left-2 w-4 h-4 bg-[#0F172A] border-l border-b border-[#38BDF8]/65 rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
                {isZh ? '认识一下 My Game Assets 区域' : 'Meet Your Game Assets Library'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
            {isZh
              ? '左侧的 My Game Assets 是你游戏的「素材仓库」。除了刚才的 Character（角色）卡片之外，你以后还可以在这里定义 Objects（道具与障碍）、Backgrounds（场景背景）、Game UI（界面面板、文字与指示器）和 Effects（特效）——后面我们会一一了解！'
              : 'My Game Assets on the left is your game’s asset warehouse. Besides Characters, you can also create Objects (props & obstacles), Backgrounds (scenes), Game UI (panels, text & indicators), and Effects here — we’ll explore them one by one!'}
          </p>

          <div className="relative flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={onAcknowledgeAssetsZone}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
            >
              <span>{isZh ? '知道了，继续' : 'Got it, next'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 2A: Pick hero's main action (Icon Dropdown: Jump / Move / Fire)
  // =========================================================================
  if (phase === 'ask-action') {
    return (
      <div className="pointer-events-none absolute inset-0 z-[55] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-label={isZh ? '第 2 步 · 主角动作' : 'Step 2 · Hero Action'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[420px] bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_20px_54px_rgba(20,36,75,0.20)] ring-4 ring-[#FBC53D]/25 p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-11 h-11 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 2 步 · 主角行动' : 'Step 2 · Hero Action'}</span>
                </span>
                <h2 className="font-display text-base font-bold text-[#14244B] leading-snug">
                  {isZh
                    ? `接下来，请想象 ${heroDisplayName} 在你的游戏里，主要在做什么？`
                    : `Next, imagine what ${heroDisplayName} mainly does in your game:`}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-[#334155] block">
              {isZh ? '选择一个主要动作' : 'Choose a main action'}
            </span>
            <div className="relative">
              <button
                type="button"
                onClick={() => setActionDropdownOpen((v) => !v)}
                aria-expanded={actionDropdownOpen}
                className="w-full px-3 py-2 text-xs font-semibold text-[#64748B] bg-white border border-[#F59E0B]/65 hover:border-[#D97706] rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span>{isZh ? '请选择动作...' : 'Select an action...'}</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#94A3B8] transition-transform ${
                    actionDropdownOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {actionDropdownOpen && (
                <div className="mt-1.5 rounded-xl bg-white border border-[#E2E8F0] shadow-lg p-1 space-y-0.5">
                  {GUIDANCE_ACTION_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setActionDropdownOpen(false);
                        onSelectHeroAction(opt.id);
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-[#FFFBEB] text-left text-xs font-semibold text-[#14244B] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-lg bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center shrink-0">
                        {renderGuidanceActionIcon(opt.id)}
                      </span>
                      <span>{isZh ? opt.labelZh : opt.labelEn}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 工具卡 · Step 2B: Explain unlocked Action Card (anchored right beside the Action card!)
  // =========================================================================
  if (phase === 'action-unlocked') {
    return (
      <CardAnchoredToolShell
        targetNodeId={focusedCardNodeId}
        width={356}
        ariaLabel={isZh ? 'Action 卡片说明' : 'Action Card Guide'}
      >
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
              {isZh ? '恭喜你解锁了 Action 卡片！' : 'You unlocked the Action card!'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
          {isZh
            ? 'Action 卡片用来定义玩家在游戏里怎么操作——你可以让角色执行跳跃、移动或发射等动作，也可以用来点击物体或选择对话选项，并通过连线触发接下来的结果。'
            : 'The Action card defines what the player can do — from making your character jump, move, or fire, to interacting with objects or picking dialogue choices and triggering what happens next.'}
        </p>

        <div className="relative rounded-xl bg-[#38BDF8]/12 border border-[#38BDF8]/35 px-3 py-2 text-[11px] text-[#BAE6FD] leading-relaxed">
          {isZh
            ? '入口提示：留意画板上方闪烁的「+」按钮！以后想再添加 Action 等卡片，点开它即可选择生成。'
            : 'Where it comes from: See the glowing "+" button in the top toolbar above? Click it anytime to add new Action cards and more!'}
        </div>

        <div className="relative flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={onAcknowledgeActionCard}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
          >
            <span>{isZh ? '知道了' : 'Got it'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </CardAnchoredToolShell>
    );
  }

  // =========================================================================
  // 工具卡 · Between Step 2 & Step 3: Spotlight ENTIRE Design Board Zone
  // =========================================================================
  if (phase === 'board-zone-tour') {
    return (
      <div className="pointer-events-none absolute top-16 right-4 z-[55] w-[336px] max-w-[calc(100%-32px)]">
        <div
          role="dialog"
          aria-label={isZh ? 'Design Board 区域说明' : 'Design Board Guide'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#0F172A] text-white rounded-2xl border border-[#38BDF8]/65 shadow-[0_24px_60px_rgba(15,23,42,0.52)] ring-2 ring-[#38BDF8]/30 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -left-2 w-4 h-4 bg-[#0F172A] border-l border-b border-[#38BDF8]/65 rotate-45"
          />
          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
                {isZh ? '认识一下 Design Board 设计画板' : 'Meet Your Design Board'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
            {isZh
              ? '中间的 Design Board 是你编排游戏玩法的「逻辑蓝图」。除了 Action 卡片之外，你还可以添加旁白与对话（Narration / Dialogue）、挑战障碍（Challenge）、触发结果（Outcome）、容器分组（Group）和流程控制（Flow Control），并用连线串联成完整游戏——敬请期待了解更多！'
              : 'The Design Board in the center is your game’s logic blueprint. Besides Action cards, you can also add Narration & Dialogue, Challenges (obstacles & goals), Outcomes (rewards & changes), Groups, and Flow Control, then wire them together — stay tuned to learn more!'}
          </p>

          <div className="relative flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={onAcknowledgeBoardZone}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
            >
              <span>{isZh ? '知道了，去试玩区' : 'Got it, check Play'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 3A: Look at Play area
  // =========================================================================
  if (phase === 'play-intro') {
    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 16}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-14 z-[55] w-[332px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '第 3 步 · 看看试玩区' : 'Step 3 · Inspect Play Area'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.24)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -right-2 w-4 h-4 bg-[#FFFDF7] border-r-2 border-t-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 3 步 · 试玩体验' : 'Step 3 · Play Test'}</span>
                </span>
                <h3 className="font-display text-sm font-bold text-[#14244B] leading-snug">
                  {isZh ? '现在让我们来看看试玩区发生了什么！' : "Now let's see what happened in Play!"}
                </h3>
                <p className="mt-1 text-[12px] text-[#475569] leading-relaxed">
                  {isZh
                    ? `当你生成了关于 ${heroDisplayName} 的卡片后，它就已经出现在右侧的试玩区里了。`
                    : `Once you created a card about ${heroDisplayName}, it immediately appeared on the Play stage on the right.`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={onStartPlayTry}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{isZh ? '下一步' : 'Next'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 3B: Right beside Play button — Click Play & press key 3 times
  // =========================================================================
  if (phase === 'play-try') {
    const isPlayingNow = playMode === 'playing';
    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 14}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-2.5 z-[55] w-[332px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '试着运行游戏' : 'Try Playing'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.24)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-4 -right-2 w-4 h-4 bg-[#FFFDF7] border-r-2 border-t-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  <span>{isZh ? '第 3 步 · 动手试一试' : 'Step 3 · Try It Live'}</span>
                </span>
                <p className="text-[12.5px] font-semibold text-[#14244B] leading-relaxed">
                  {isZh
                    ? `现在试着点击右侧的 Play 按钮，再按两三次 ${displayKey} 看看发生什么！`
                    : `Now click the Play button on the right, then press ${displayKey} a couple of times to see what happens!`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative rounded-xl bg-white/90 border border-[#FDE68A] px-3 py-2 space-y-1.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                  isPlayingNow
                    ? 'bg-[#10B981] text-white'
                    : 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                }`}
              >
                {isPlayingNow ? (
                  <Check className="w-2.5 h-2.5" aria-hidden="true" />
                ) : (
                  <span className="text-[9px] font-bold">1</span>
                )}
              </span>
              <span
                className={
                  isPlayingNow
                    ? 'text-[#047857] font-semibold line-through opacity-80'
                    : 'text-[#14244B] font-semibold'
                }
              >
                {isZh ? '点击右侧 Play 按钮' : 'Click the Play button'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                    playActionCount >= playTargetCount
                      ? 'bg-[#10B981] text-white'
                      : 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                  }`}
                >
                  {playActionCount >= playTargetCount ? (
                    <Check className="w-2.5 h-2.5" aria-hidden="true" />
                  ) : (
                    <span className="text-[9px] font-bold">2</span>
                  )}
                </span>
                <span className="text-[#14244B] font-semibold truncate">
                  {isZh ? `按 ${displayKey}` : `Press ${displayKey}`}
                </span>
              </div>
              <div className="inline-flex items-center gap-1 shrink-0">
                {Array.from({ length: playTargetCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-full transition-colors ${
                      idx < playActionCount ? 'bg-[#10B981]' : 'bg-[#E2E8F0]'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 3C: Celebrate hero action!
  // =========================================================================
  if (phase === 'play-celebrate') {
    const celebrateTitle =
      chosenAction === 'jump'
        ? isZh
          ? `太棒了！${heroDisplayName} 跳起来了！`
          : `Awesome! ${heroDisplayName} jumped!`
        : chosenAction === 'fire'
          ? isZh
            ? `太棒了！${heroDisplayName} 发射出攻击波了！`
            : `Awesome! ${heroDisplayName} fired!`
          : isZh
            ? `太棒了！${heroDisplayName} 动起来了！`
            : `Awesome! ${heroDisplayName} started moving!`;

    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 16}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-14 z-[55] w-[332px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={celebrateTitle}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.24)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -right-2 w-4 h-4 bg-[#FFFDF7] border-r-2 border-t-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '成功跑起来啦' : 'It Works!'}</span>
                </span>
                <h3 className="font-display text-sm font-bold text-[#14244B] leading-snug">
                  {celebrateTitle}
                </h3>
                <p className="mt-1 text-[12px] text-[#475569] leading-relaxed">
                  {isZh
                    ? '你在画板上做的每一次设计，都能立刻在这里真实运行！'
                    : 'Everything you design on the board comes alive right here!'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={onAcknowledgePlayCelebrate}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{isZh ? '下一步' : 'Next'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 工具卡 · Step 3D: Spotlight ENTIRE Play Area
  // =========================================================================
  if (phase === 'play-unlocked') {
    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 16}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-14 z-[55] w-[332px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? 'Play 试玩区说明' : 'Play Area Guide'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#0F172A] text-white rounded-2xl border border-[#38BDF8]/65 shadow-[0_24px_60px_rgba(15,23,42,0.52)] ring-2 ring-[#38BDF8]/30 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -right-2 w-4 h-4 bg-[#0F172A] border-r border-t border-[#38BDF8]/65 rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
                {isZh ? '恭喜你解锁了 Play 试玩区！' : 'You unlocked the Play area!'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
            {isZh
              ? '右侧的 Play 试玩区用来实时预览并测试你的游戏——点击 Play 即可按画板里的卡片和连线完整试玩，随时暂停查看数值与状态变化，改完画板立刻再测！'
              : 'The Play area on the right previews and tests your game live — hit Play to run your cards and connections, pause anytime to inspect live properties, and iterate right away!'}
          </p>

          <div className="relative flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={onAcknowledgePlayZone}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
            >
              <span>{isZh ? '知道了，继续' : 'Got it, next'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 4A: Pick an Object
  // =========================================================================
  if (phase === 'ask-object') {
    return (
      <div className="pointer-events-none absolute inset-0 z-[55] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-label={isZh ? '第 4 步 · 设想挑战对象' : 'Step 4 · Challenge Object'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[440px] bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_20px_54px_rgba(20,36,75,0.20)] ring-4 ring-[#FBC53D]/25 p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-11 h-11 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 4 步 · 加入挑战' : 'Step 4 · Add a Challenge'}</span>
                </span>
                <h2 className="font-display text-base font-bold text-[#14244B] leading-snug">
                  {isZh
                    ? '光能动还不够，加点挑战才像真正的游戏！'
                    : 'A game needs a challenge — not just an animation!'}
                </h2>
                <p className="mt-1.5 text-[12.5px] text-[#475569] leading-relaxed">
                  {isZh
                    ? `想想看，${heroDisplayName} 用「${actionWordZh}」可以在游戏里遇到什么？它可以是要躲开的障碍、要收集的宝物，或是要击中的目标。先选一个放到游戏里吧：`
                    : `What can ${heroDisplayName} encounter while using "${actionWordEn}"? It could be an obstacle to avoid, a treasure to collect, or a target to hit. Pick an object to bring into your game:`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="guidance-object-select"
              className="text-[11px] font-semibold text-[#334155] block"
            >
              {isZh ? '选择一个游戏物品 (Object)' : 'Choose an object'}
            </label>
            <select
              id="guidance-object-select"
              defaultValue=""
              onChange={(e) => {
                const val = e.target.value as GuidanceObjectPresetId | '';
                if (val) onSelectObjectPreset(val);
              }}
              className="w-full px-3 py-2 text-xs font-semibold text-[#14244B] bg-white border border-[#F59E0B]/60 focus:border-[#D97706] rounded-xl focus:outline-none transition-colors cursor-pointer"
            >
              <option value="" disabled>
                {isZh ? '请选择...' : 'Select one...'}
              </option>
              {GUIDANCE_OBJECT_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {isZh ? preset.choiceLabelZh : preset.choiceLabelEn}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 工具卡 · Step 4B: Explain unlocked Object Card
  // =========================================================================
  if (phase === 'object-unlocked') {
    return (
      <div
        style={{ left: `min(${cardAnchorLeftPx}px, calc(100% - 336px))` }}
        className="pointer-events-none absolute top-14 z-[55] w-[320px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? 'Object 卡片说明' : 'Object Card Guide'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#0F172A] text-white rounded-2xl border border-[#38BDF8]/65 shadow-[0_24px_60px_rgba(15,23,42,0.52)] ring-2 ring-[#38BDF8]/30 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -left-2 w-4 h-4 bg-[#0F172A] border-l border-b border-[#38BDF8]/65 rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" aria-hidden="true" />
              </div>
              <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
                {isZh ? '恭喜你解锁了 Object 卡片！' : 'You unlocked the Object card!'}
              </h3>
            </div>
            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
            {isZh
              ? 'Object 用来定义游戏世界里所有可交互的物品——不管是障碍物、收集品、道具还是目标。你可以在这里通过 AI Generate 切换外观风格、添加不同状态、配置音效与属性。'
              : 'Objects represent anything in your world that players interact with — obstacles, collectibles, props, or targets. Style its look with AI Generate, add states, and attach sounds or properties here.'}
          </p>

          <div className="relative rounded-xl bg-[#38BDF8]/12 border border-[#38BDF8]/35 px-3 py-2 text-[11px] text-[#BAE6FD] leading-relaxed">
            {isZh
              ? '入口提示：以后想新增更多物品，点击左侧 My Game Assets 顶部高亮的「新建素材」图标并选择 Objects 即可创建。'
              : 'Where to create more: Click the glowing Create Asset icon at the top of My Game Assets on the left to add new Objects anytime.'}
          </div>

          <div className="relative flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={onAcknowledgeObjectCard}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
            >
              <span>{isZh ? '知道了' : 'Got it'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 4C: Name the Object
  // =========================================================================
  if (phase === 'name-object') {
    return (
      <div
        style={{ left: `min(${cardAnchorLeftPx}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-14 z-[55] w-[332px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '给物品起名' : 'Name Your Object'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.34)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -left-2 w-4 h-4 bg-[#FFFDF7] border-l-2 border-b-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 4 步 · 给物品起名' : 'Step 4 · Name Your Object'}</span>
                </span>
                <h3 className="font-display text-sm font-bold text-[#14244B] leading-snug">
                  {isZh ? '给这个物品起个名字吧！' : 'Give this object a name!'}
                </h3>
                <p className="mt-0.5 text-[11.5px] text-[#475569] leading-relaxed">
                  {isZh
                    ? '起个好记的名字，待会儿在画板上设计它的玩法时就能直接用到它。'
                    : 'Give it a memorable name so you can easily use it when designing how it behaves in your game.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {objectAsset && (
            <input
              id="guidance-object-name"
              type="text"
              autoFocus
              value={objectAsset.name}
              onChange={(e) => onRenameObject(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onFinishNamingObject();
                }
              }}
              placeholder={isZh ? '输入物品名字...' : 'Enter object name...'}
              className="relative w-full px-3 py-2 text-xs font-semibold text-[#14244B] bg-white border border-[#F59E0B]/60 focus:border-[#D97706] rounded-xl focus:outline-none transition-colors"
            />
          )}

          <div className="relative flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={onFinishNamingObject}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{isZh ? '下一步' : 'Next'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 5A: Ask how Object challenges Hero (3 icon Challenge actions)
  // =========================================================================
  if (phase === 'ask-challenge') {
    return (
      <div className="pointer-events-none absolute inset-0 z-[55] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-label={isZh ? '第 5 步 · 设计挑战' : 'Step 5 · Design the Challenge'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[430px] bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_20px_54px_rgba(20,36,75,0.20)] ring-4 ring-[#FBC53D]/25 p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-11 h-11 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 5 步 · 设计挑战' : 'Step 5 · Design a Challenge'}</span>
                </span>
                <h2 className="font-display text-base font-bold text-[#14244B] leading-snug">
                  {isZh
                    ? `接下来，想想「${objectDisplayName}」在游戏里会怎么给 ${heroDisplayName} 带来挑战？`
                    : `Next, how does "${objectDisplayName}" challenge ${heroDisplayName} in your game?`}
                </h2>
                <p className="mt-1 text-[12px] text-[#475569] leading-relaxed">
                  {isZh
                    ? `选一种「${objectDisplayName}」在舞台上的行动方式：`
                    : `Pick how "${objectDisplayName}" moves or behaves on stage:`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold text-[#334155] block">
              {isZh ? `选择「${objectDisplayName}」的挑战行动` : `Choose "${objectDisplayName}"'s behavior`}
            </span>
            <div className="relative">
              <button
                type="button"
                onClick={() => setChallengeDropdownOpen((v) => !v)}
                aria-expanded={challengeDropdownOpen}
                className="w-full px-3 py-2 text-xs font-semibold text-[#64748B] bg-white border border-[#F59E0B]/65 hover:border-[#D97706] rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span>{isZh ? '请选择它的行动方式...' : 'Select how it behaves...'}</span>
                <ChevronDown
                  className={`w-4 h-4 text-[#94A3B8] transition-transform ${
                    challengeDropdownOpen ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {challengeDropdownOpen && (
                <div className="mt-1.5 rounded-xl bg-white border border-[#E2E8F0] shadow-lg p-1 space-y-0.5">
                  {GUIDANCE_CHALLENGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setChallengeDropdownOpen(false);
                        onSelectChallengeAction(opt.id);
                      }}
                      className="w-full px-3 py-2 rounded-lg hover:bg-[#FFFBEB] text-left text-xs font-semibold text-[#14244B] flex items-center gap-2.5 transition-colors cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-lg bg-[#FFEDD5] text-[#C2410C] flex items-center justify-center shrink-0">
                        {renderGuidanceChallengeIcon(opt.id)}
                      </span>
                      <span>{isZh ? opt.labelZh : opt.labelEn}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 工具卡 · Step 5B: Explain unlocked Challenge Card (anchored right beside the Challenge card!)
  // =========================================================================
  if (phase === 'challenge-unlocked') {
    return (
      <CardAnchoredToolShell
        targetNodeId={focusedCardNodeId}
        width={356}
        ariaLabel={isZh ? 'Challenge 卡片说明' : 'Challenge Card Guide'}
      >
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
              {isZh ? '恭喜你解锁了 Challenge 卡片！' : 'You unlocked the Challenge card!'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
          {isZh
            ? 'Challenge 卡片用来定义游戏里的挑战、障碍或任务目标——你可以控制物体怎么移动、弹跳、掉落或定时出现，让舞台充满变化。'
            : 'The Challenge card defines obstacles, moving hazards, collectibles, or tasks in your game — controlling how objects move, bounce, fall, and spawn on stage.'}
        </p>

        <div className="relative rounded-xl bg-[#38BDF8]/12 border border-[#38BDF8]/35 px-3 py-2 text-[11px] text-[#BAE6FD] leading-relaxed">
          {isZh
            ? '入口提示：留意画板上方闪烁的「+」按钮，以后想添加更多 Challenge 卡片都可以从那里创建。'
            : 'Where it comes from: Just like Action cards, click the glowing "+" button in the top toolbar above to create more Challenge cards anytime.'}
        </div>

        <div className="relative flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={onAcknowledgeChallengeCard}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
          >
            <span>{isZh ? '知道了，去试玩' : 'Got it, play test'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </CardAnchoredToolShell>
    );
  }

  // =========================================================================
  // 引导卡 · Step 6A: Play test before connecting Action & Challenge
  // =========================================================================
  if (phase === 'play-test-disconnected') {
    const isPlayingNow = playMode === 'playing';
    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 14}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-2.5 z-[55] w-[332px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '第 6 步 · 试玩观察' : 'Step 6 · Play Test'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.24)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-4 -right-2 w-4 h-4 bg-[#FFFDF7] border-r-2 border-t-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  <span>{isZh ? '第 6 步 · 试玩观察' : 'Step 6 · Play Test'}</span>
                </span>
                <p className="text-[12.5px] font-semibold text-[#14244B] leading-relaxed">
                  {isZh
                    ? `现在点击右侧的 Play 按钮，再试着按三次 ${displayKey}，看看发生什么？`
                    : `Click the Play button on the right, then try pressing ${displayKey} 3 times — watch closely what happens!`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative rounded-xl bg-white/90 border border-[#FDE68A] px-3 py-2 space-y-1.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                  isPlayingNow
                    ? 'bg-[#10B981] text-white'
                    : 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                }`}
              >
                {isPlayingNow ? (
                  <Check className="w-2.5 h-2.5" aria-hidden="true" />
                ) : (
                  <span className="text-[9px] font-bold">1</span>
                )}
              </span>
              <span
                className={
                  isPlayingNow
                    ? 'text-[#047857] font-semibold line-through opacity-80'
                    : 'text-[#14244B] font-semibold'
                }
              >
                {isZh ? '点击右侧 Play 按钮' : 'Click the Play button'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                    playActionCount >= playTargetCount
                      ? 'bg-[#10B981] text-white'
                      : 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                  }`}
                >
                  {playActionCount >= playTargetCount ? (
                    <Check className="w-2.5 h-2.5" aria-hidden="true" />
                  ) : (
                    <span className="text-[9px] font-bold">2</span>
                  )}
                </span>
                <span className="text-[#14244B] font-semibold truncate">
                  {isZh ? `尝试按 ${displayKey}` : `Try pressing ${displayKey}`}
                </span>
              </div>
              <div className="inline-flex items-center gap-1 shrink-0">
                {Array.from({ length: playTargetCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-full transition-colors ${
                      idx < playActionCount ? 'bg-[#10B981]' : 'bg-[#E2E8F0]'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="relative flex items-center justify-end">
            <button
              type="button"
              onClick={onAdvanceDisconnectedDiscover}
              className="text-[11px] font-semibold text-[#B45309] hover:underline cursor-pointer"
            >
              {isZh ? '我发现了 →' : 'I noticed →'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 6B: Aha! Object moves, but player can't control hero!
  // =========================================================================
  if (phase === 'play-discover-disconnect') {
    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 16}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-14 z-[55] w-[340px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '发现问题' : 'Spot the Missing Link'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.24)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -right-2 w-4 h-4 bg-[#FFFDF7] border-r-2 border-t-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 6 步 · 发现关键' : 'Step 6 · Key Discovery'}</span>
                </span>
                <h3 className="font-display text-sm font-bold text-[#14244B] leading-snug">
                  {isZh
                    ? `咦，是不是只能看到「${objectDisplayName}」在动，但玩家什么都控制不了？`
                    : `Notice that? "${objectDisplayName}" moves, but you can't control ${heroDisplayName}!`}
                </h3>
                <p className="mt-1 text-[12px] text-[#475569] leading-relaxed">
                  {isZh
                    ? '因为画板上的 Action 卡片和 Challenge 卡片还没有连起来，游戏不知道你的操作要作用于这个挑战！'
                    : "That's because the Action card and Challenge card aren't connected yet — the game doesn't know your action applies to this challenge!"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={onStartConnectActionChallenge}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{isZh ? '去连线解决' : 'Let’s connect them'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 7A: Connect Action and Challenge (Anchored directly under Connect button!)
  // =========================================================================
  if (phase === 'connect-action-challenge') {
    return (
      <CardAnchoredToolShell
        targetSelector='[data-guidance-anchor="connect-btn"]'
        tone="guide"
        showTargetRing={false}
        width={380}
        ariaLabel={isZh ? '第 7 步 · 连接卡片' : 'Step 7 · Connect Cards'}
      >
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            {!catError && (
              <img
                src="/assets/aistudio/image_3fb512a9.png"
                alt={COPY[lang].catAlt}
                referrerPolicy="no-referrer"
                onError={() => setCatError(true)}
                className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
              />
            )}
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                <GitCommitHorizontal className="w-3 h-3" aria-hidden="true" />
                <span>{isZh ? '第 7 步 · 连接作用关系' : 'Step 7 · Connect Cards'}</span>
              </span>
              <p className="text-[12.5px] font-semibold text-[#14244B] leading-relaxed">
                {isZh
                  ? '点击上面高亮的「Connect（连线）」按钮（或直接从卡片边上的小圆点拖出），在 Challenge 和 Action 卡片之间连一条线！'
                  : 'Click the glowing Connect button right above (or drag from a card’s side dot) to draw a line between your Challenge card and Action card!'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="relative flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <span>{isZh ? '连好后会自动进入下一步试玩' : 'Advances automatically once connected'}</span>
          <button
            type="button"
            onClick={onAutoConnectActionChallenge}
            className="text-[11px] font-semibold text-[#0369A1] hover:underline cursor-pointer shrink-0"
          >
            {isZh ? '帮我连好' : 'Auto-connect'}
          </button>
        </div>
      </CardAnchoredToolShell>
    );
  }

  // =========================================================================
  // 引导卡 · Step 7B: Play test after connecting Action & Challenge (click Play + 3 actions!)
  // =========================================================================
  if (phase === 'play-test-connected') {
    const isPlayingNow = playMode === 'playing';
    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 14}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-2.5 z-[55] w-[332px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '试玩验证互动' : 'Test Interaction'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.24)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-4 -right-2 w-4 h-4 bg-[#FFFDF7] border-r-2 border-t-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold mb-1">
                  <Check className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '已连线 · 试玩看看' : 'Connected · Try Play'}</span>
                </span>
                <p className="text-[12.5px] font-semibold text-[#14244B] leading-relaxed">
                  {isZh
                    ? `连好啦！点击右侧 Play，再按三次 ${displayKey}，看看 ${heroDisplayName} 和「${objectDisplayName}」现在是不是能互动了！`
                    : `Connected! Click Play on the right, then press ${displayKey} 3 times to see ${heroDisplayName} and "${objectDisplayName}" interact!`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative rounded-xl bg-white/90 border border-[#FDE68A] px-3 py-2 space-y-1.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                  isPlayingNow
                    ? 'bg-[#10B981] text-white'
                    : 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                }`}
              >
                {isPlayingNow ? (
                  <Check className="w-2.5 h-2.5" aria-hidden="true" />
                ) : (
                  <span className="text-[9px] font-bold">1</span>
                )}
              </span>
              <span
                className={
                  isPlayingNow
                    ? 'text-[#047857] font-semibold line-through opacity-80'
                    : 'text-[#14244B] font-semibold'
                }
              >
                {isZh ? '点击右侧 Play 按钮' : 'Click the Play button'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                    playActionCount >= playTargetCount
                      ? 'bg-[#10B981] text-white'
                      : 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                  }`}
                >
                  {playActionCount >= playTargetCount ? (
                    <Check className="w-2.5 h-2.5" aria-hidden="true" />
                  ) : (
                    <span className="text-[9px] font-bold">2</span>
                  )}
                </span>
                <span className="text-[#14244B] font-semibold truncate">
                  {isZh ? `按 ${displayKey}` : `Press ${displayKey}`}
                </span>
              </div>
              <div className="inline-flex items-center gap-1 shrink-0">
                {Array.from({ length: playTargetCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-full transition-colors ${
                      idx < playActionCount ? 'bg-[#10B981]' : 'bg-[#E2E8F0]'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="relative flex items-center justify-end">
            <button
              type="button"
              onClick={onAdvanceConnectedUnlock}
              className="text-[11px] font-semibold text-[#B45309] hover:underline cursor-pointer"
            >
              {isZh ? '继续 →' : 'Continue →'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 7B-2: Celebrate! Now it works because they're connected!
  // =========================================================================
  if (phase === 'play-connected-worked') {
    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 16}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-14 z-[55] w-[340px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '互动生效啦' : 'It Works Now!'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.24)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -right-2 w-4 h-4 bg-[#FFFDF7] border-r-2 border-t-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '这次有效果啦！' : 'It Works Now!'}</span>
                </span>
                <h3 className="font-display text-sm font-bold text-[#14244B] leading-snug">
                  {isZh
                    ? `太棒了！${heroDisplayName} 现在可以和「${objectDisplayName}」在同一个舞台里互动了！`
                    : `Awesome! Now ${heroDisplayName} and "${objectDisplayName}" interact together on stage!`}
                </h3>
                <p className="mt-1 text-[12px] text-[#475569] leading-relaxed">
                  {isZh
                    ? '因为你用连线把 Action 和 Challenge 关联了起来，游戏才知道你的操作要作用于这个挑战！'
                    : 'Because you linked your Action and Challenge cards together, the game now knows your controls apply to this challenge!'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={onAcknowledgeConnectedWorked}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{isZh ? '下一步' : 'Next'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 工具卡 · Step 7C: Unlock Connect Tool (Anchored directly under Connect button!)
  // =========================================================================
  if (phase === 'connect-unlocked') {
    return (
      <CardAnchoredToolShell
        targetSelector='[data-guidance-anchor="connect-btn"]'
        tone="tool"
        showTargetRing={false}
        width={384}
        ariaLabel={isZh ? 'Connect 连线工具说明' : 'Connect Tool Guide'}
      >
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
              <GitCommitHorizontal className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
              {isZh ? '恭喜你解锁了 Connect 连线工具！' : 'You unlocked the Connect tool!'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
          {isZh
            ? '刚才连接 Action 和 Challenge 的是一条「虚线关联」，代表“作用关系”——只有建立关联，游戏才知道玩家的动作作用于当前挑战，角色和物体才会真正产生互动！马上我们还会用到「实线箭头」来触发结果推进。'
            : 'That dashed line between Action and Challenge is an Association link — it tells the game which Actions act on a Challenge so your character and object truly interact! Next, we’ll also use solid Flow arrows to trigger outcomes.'}
        </p>

        <div className="relative flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={onAcknowledgeConnectTool}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
          >
            <span>{isZh ? '知道了，继续' : 'Got it, next'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </CardAnchoredToolShell>
    );
  }

  // =========================================================================
  // 引导卡 · Step 8A: Choose Outcome dimension (Action + Purpose!)
  // =========================================================================
  if (phase === 'ask-outcome-type') {
    const dimOptions: {
      id: GuidanceOutcomeDimension;
      icon: typeof Trophy;
      labelZh: string;
      descZh: string;
      labelEn: string;
      descEn: string;
    }[] = [
      {
        id: 'score',
        icon: Trophy,
        labelZh: '记录分数变化（加分 / 扣分）',
        descZh: '记录每次互动的成绩，让玩家清楚看到游戏进度、更有目标感。',
        labelEn: 'Track a Score (+ / -)',
        descEn: 'Count points on each interaction, so players can see their progress and chase a high score.',
      },
      {
        id: 'visual-effect',
        icon: Sparkles,
        labelZh: `改变「${objectDisplayName}」的视觉效果`,
        descZh: '让它在互动时闪烁、抖动或消失，让游戏画面更酷炫、更有打击感。',
        labelEn: `Add a Visual Effect to "${objectDisplayName}"`,
        descEn: 'Make it flash, shake, or vanish on impact, so every move looks crisp and exciting.',
      },
      {
        id: 'object-speed',
        icon: Gauge,
        labelZh: `改变「${objectDisplayName}」的移动速度`,
        descZh: '让它加速、减速或停下来，让游戏节奏更有变化、更具挑战性。',
        labelEn: `Change "${objectDisplayName}"'s Speed`,
        descEn: 'Speed it up, slow it down, or stop it, so your game feels more dynamic and challenging.',
      },
    ];

    return (
      <div className="pointer-events-none absolute inset-0 z-[55] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-label={isZh ? '第 8 步 · 设计结果变化' : 'Step 8 · Design Outcome'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[460px] bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_20px_54px_rgba(20,36,75,0.20)] ring-4 ring-[#FBC53D]/25 p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-11 h-11 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 8 步 · 设计反馈与推进' : 'Step 8 · Make It Rewarding'}</span>
                </span>
                <h2 className="font-display text-base font-bold text-[#14244B] leading-snug">
                  {isZh
                    ? `${heroDisplayName} 和「${objectDisplayName}」能互动了——接下来该发生什么，才能让你的游戏更有成就感、更好玩呢？`
                    : `${heroDisplayName} and "${objectDisplayName}" can interact now — what should happen next to make your game feel truly rewarding and fun?`}
                </h2>
                <p className="mt-1 text-[12px] text-[#475569] leading-relaxed">
                  {isZh
                    ? '选一种你想在互动后带给玩家的变化和体验：'
                    : 'Pick one feedback you want players to experience after they interact:'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-2">
            {dimOptions.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectOutcomeDimension(opt.id)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white hover:bg-[#FFFBEB] border border-[#E2E8F0] hover:border-[#F59E0B] text-left flex items-start justify-between gap-2.5 transition-all cursor-pointer active:scale-[0.99]"
                >
                  <span className="flex items-start gap-2.5 min-w-0">
                    <span className="w-7 h-7 mt-0.5 rounded-lg bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-bold text-[#14244B]">
                        {isZh ? opt.labelZh : opt.labelEn}
                      </span>
                      <span className="block mt-0.5 text-[11px] text-[#64748B] leading-snug">
                        {isZh ? opt.descZh : opt.descEn}
                      </span>
                    </span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 mt-1 text-[#94A3B8] shrink-0" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const inferredEvt = inferGuidanceEvent(chosenAction, chosenChallenge);
  const inferredEventPhraseZh = inferredEvt.contactPhraseZh(heroDisplayName, objectDisplayName);
  const inferredEventPhraseEn = inferredEvt.contactPhraseEn(heroDisplayName, objectDisplayName);
  const conditionSentenceZh = `${heroDisplayName} ${inferredEvt.verbZh} ${objectDisplayName}`;
  const conditionSentenceEn = `${heroDisplayName} ${inferredEvt.verbEn} ${objectDisplayName}`;

  // =========================================================================
  // 引导卡 · Step 8A-1 (Score branch): Why do games need a Property to store Score?
  // =========================================================================
  if (phase === 'explain-property-why') {
    return (
      <div className="pointer-events-none absolute inset-0 z-[55] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-label={isZh ? '为什么需要属性来存分数' : 'Why Do We Need a Property?'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[440px] bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_20px_54px_rgba(20,36,75,0.20)] ring-4 ring-[#FBC53D]/25 p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-11 h-11 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 8 步 · 先想一想' : 'Step 8 · Quick Question'}</span>
                </span>
                <h2 className="font-display text-base font-bold text-[#14244B] leading-snug">
                  {isZh
                    ? '在改变分数之前，你有没有想过：游戏里的「分数」存在哪里？'
                    : 'Before we change the score — where does a game actually store it?'}
                </h2>
                <p className="mt-1.5 text-[12px] text-[#475569] leading-relaxed">
                  {isZh
                    ? '游戏不会凭空记住分数！我们需要先创建一个专属的 Property（属性）来保存「Score」，就像一个小账本，它会从游戏一开始就记录每一次加分或扣分的变化。'
                    : 'A game can’t remember numbers out of thin air! First, we need a dedicated Property to store "Score" — like a live scoreboard that tracks every single point change from start to finish.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={onStartCreateScoreProperty}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{isZh ? '原来如此！' : 'Oh, I see!'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 8A-2 (Score branch): Define starting value for Score Property
  // =========================================================================
  if (phase === 'create-score-property') {
    const submitStartScore = () => {
      const parsed = Number(scoreStartDraft.trim());
      onSubmitScoreProperty(Number.isFinite(parsed) ? parsed : 0);
    };

    return (
      <div className="pointer-events-none absolute inset-0 z-[55] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-label={isZh ? '设置初始分数' : 'Set Starting Score'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[430px] bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_20px_54px_rgba(20,36,75,0.20)] ring-4 ring-[#FBC53D]/25 p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-11 h-11 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 8 步 · 定义 Score 属性' : 'Step 8 · Define Score Property'}</span>
                </span>
                <h2 className="font-display text-base font-bold text-[#14244B] leading-snug">
                  {isZh
                    ? '在游戏互动真正开始之前，分数（Score）一开始应该是多少？'
                    : 'Before the game starts, what should the starting Score be?'}
                </h2>
                <p className="mt-1 text-[12px] text-[#475569] leading-relaxed">
                  {isZh
                    ? '先为你的 Score 属性设定一个初始值：'
                    : 'Pick a starting value for your Score property:'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <label
              htmlFor="guidance-score-initial"
              className="text-xs font-bold text-[#14244B] whitespace-nowrap shrink-0"
            >
              {isZh ? '初始分数' : 'Starting Score'}
            </label>
            <input
              id="guidance-score-initial"
              type="number"
              autoFocus
              value={scoreStartDraft}
              onChange={(e) => setScoreStartDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitStartScore();
                }
              }}
              className="flex-1 min-w-0 px-3 py-2 text-xs font-mono font-bold text-[#14244B] bg-white border border-[#F59E0B]/60 focus:border-[#D97706] rounded-xl focus:outline-none transition-colors"
            />
          </div>

          <div className="flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={submitStartScore}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{isZh ? '生成 Score 属性' : 'Create Score Property'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 工具卡 · Step 8A-3 (Score branch): Anchored right below the new Score row!
  // =========================================================================
  if (phase === 'property-unlocked') {
    return (
      <CardAnchoredToolShell
        targetSelector='[data-guidance-anchor="score-property-row"]'
        tone="tool"
        showTargetRing={true}
        width={384}
        ariaLabel={isZh ? 'Property 属性说明' : 'Property Guide'}
      >
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
              {isZh ? '恭喜你解锁了 Property（属性）！' : 'You unlocked Properties!'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
          {isZh
            ? `上面这条就是刚为你生成的「Score（初始值 ${guidedScoreInitial}）」！Property 用来储存游戏里会动态变化的数据（比如分数、生命值、倒计时或开关），让你的游戏卡片都能随时读取和修改它。`
            : `Look right above — your new "Score (starts at ${guidedScoreInitial})" property is live! Properties store changing game data like Score, HP, timers, or switches so any card in your game can read or update them.`}
        </p>

        <div className="relative rounded-xl bg-[#38BDF8]/12 border border-[#38BDF8]/35 px-3 py-2 text-[11px] text-[#BAE6FD] leading-relaxed">
          {isZh
            ? '入口提示：以后随时点击画板顶部最右侧高亮的「目录 / 属性」图标，就能查看、编辑或新建更多属性！'
            : 'Where to find it: Click the glowing Directory / Properties icon on the right of the top toolbar anytime to view, edit, or add more Properties!'}
        </div>

        <div className="relative flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={onAcknowledgePropertyTool}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
          >
            <span>{isZh ? '知道了，设置分数变化' : 'Got it, set score rule'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </CardAnchoredToolShell>
    );
  }

  // =========================================================================
  // 引导卡 · Step 8B: Event-Inferred Outcome Detail Question
  // =========================================================================
  if (phase === 'ask-outcome-detail') {
    const dim = chosenOutcomeDimension ?? 'score';
    const questionTitle =
      dim === 'score'
        ? isZh
          ? `当 ${inferredEventPhraseZh} 时，Score（分数）应该如何变化？`
          : `How should Score change ${inferredEventPhraseEn}?`
        : dim === 'visual-effect'
          ? isZh
            ? `当 ${inferredEventPhraseZh} 时，「${objectDisplayName}」应该出现什么特别的效果？`
            : `What special visual effect should play on "${objectDisplayName}" ${inferredEventPhraseEn}?`
          : isZh
            ? `当 ${inferredEventPhraseZh} 时，「${objectDisplayName}」的速度应该怎么变化？`
            : `How should "${objectDisplayName}"'s speed change ${inferredEventPhraseEn}?`;

    const choices: { labelZh: string; labelEn: string; detail: GuidanceOutcomeDetail }[] =
      dim === 'score'
        ? [
            { labelZh: 'Score +10（获得奖励）', labelEn: 'Score +10 (Reward)', detail: { kind: 'score', delta: 10 } },
            { labelZh: 'Score +1（稳步得分）', labelEn: 'Score +1 (Point)', detail: { kind: 'score', delta: 1 } },
            { labelZh: 'Score -1（失误扣分）', labelEn: 'Score -1 (Penalty)', detail: { kind: 'score', delta: -1 } },
          ]
        : dim === 'visual-effect'
          ? [
              { labelZh: '闪烁 (Flash)', labelEn: 'Flash', detail: { kind: 'visual-effect', effect: 'flash' } },
              { labelZh: '抖动 (Shake)', labelEn: 'Shake', detail: { kind: 'visual-effect', effect: 'shake' } },
              { labelZh: '隐藏消失 (Hide)', labelEn: 'Hide / Disappear', detail: { kind: 'visual-effect', effect: 'hide' } },
            ]
          : [
              { labelZh: '变快（加速挑战！）', labelEn: 'Speed up (Harder!)', detail: { kind: 'object-speed', mode: 'faster' } },
              { labelZh: '变慢（减速缓冲）', labelEn: 'Slow down', detail: { kind: 'object-speed', mode: 'slower' } },
              { labelZh: '停下来（暂停行动）', labelEn: 'Stop moving', detail: { kind: 'object-speed', mode: 'stop' } },
            ];

    return (
      <div className="pointer-events-none absolute inset-0 z-[55] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-label={questionTitle}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[440px] bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_20px_54px_rgba(20,36,75,0.20)] ring-4 ring-[#FBC53D]/25 p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-11 h-11 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 8 步 · 设置具体变化' : 'Step 8 · Set the Result'}</span>
                </span>
                <h2 className="font-display text-base font-bold text-[#14244B] leading-snug">
                  {questionTitle}
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5">
            {choices.map((c, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onSubmitOutcomeDetail(c.detail)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#FFFBEB] border border-[#E2E8F0] hover:border-[#F59E0B] text-left text-xs font-semibold text-[#14244B] flex items-center justify-between gap-2 transition-all cursor-pointer active:scale-[0.99]"
              >
                <span>{isZh ? c.labelZh : c.labelEn}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 工具卡 · Step 8C: Unlock Outcome Card (anchored right beside the Outcome card!)
  // =========================================================================
  if (phase === 'outcome-unlocked') {
    return (
      <CardAnchoredToolShell
        targetNodeId={focusedCardNodeId}
        width={356}
        ariaLabel={isZh ? 'Outcome 卡片说明' : 'Outcome Card Guide'}
      >
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
              {isZh ? '恭喜你解锁了 Outcome 卡片！' : 'You unlocked the Outcome card!'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
          {isZh
            ? 'Outcome 卡片用来定义互动后游戏里发生的真实结果——无论是更新 Score 等属性、改变物体外观特效、调整运动速度，还是展示新的界面提示，都靠它来驱动！'
            : 'The Outcome card defines what actually changes after an interaction — updating Score or properties, triggering visual effects on objects, changing movement speed, or revealing new UI!'}
        </p>

        <div className="relative rounded-xl bg-[#38BDF8]/12 border border-[#38BDF8]/35 px-3 py-2 text-[11px] text-[#BAE6FD] leading-relaxed">
          {isZh
            ? '入口提示：留意画板上方闪烁的「+」按钮，以后想添加更多 Outcome 卡片都可以从那里创建。'
            : 'Where it comes from: Click the glowing "+" button in the top toolbar above anytime to create more Outcome cards.'}
        </div>

        <div className="relative flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={onAcknowledgeOutcomeCard}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
          >
            <span>{isZh ? '知道了，去连线' : 'Got it, connect it'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </CardAnchoredToolShell>
    );
  }

  // =========================================================================
  // 引导卡 · Step 8D: Remind to Connect + Explain Solid Arrow vs Dashed Line (Anchored directly under Connect!)
  // =========================================================================
  if (phase === 'connect-outcome') {
    return (
      <CardAnchoredToolShell
        targetSelector='[data-guidance-anchor="connect-btn"]'
        tone="guide"
        showTargetRing={false}
        width={400}
        ariaLabel={isZh ? '连向 Outcome 卡片' : 'Connect to Outcome'}
      >
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            {!catError && (
              <img
                src="/assets/aistudio/image_3fb512a9.png"
                alt={COPY[lang].catAlt}
                referrerPolicy="no-referrer"
                onError={() => setCatError(true)}
                className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
              />
            )}
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                <GitCommitHorizontal className="w-3 h-3" aria-hidden="true" />
                <span>{isZh ? '第 8 步 · 连接并触发结果' : 'Step 8 · Connect to Trigger'}</span>
              </span>
              <p className="text-[12px] font-semibold text-[#14244B] leading-relaxed">
                {isZh
                  ? '还记得吗？要让这张 Outcome 卡片真正生效，必须先和前面的玩法连起来！点击上面高亮的 Connect，从 Challenge 卡片连一条线到 Outcome 卡片。'
                  : 'Remember how cards work together? To make this Outcome actually run, click the glowing Connect button right above and link your Challenge card to the Outcome card.'}
              </p>
              <p className="mt-1 text-[11.5px] text-[#475569] leading-relaxed">
                {isZh
                  ? '留意这次画出来的线不一样：之前是「虚线（作用关联）」，连向 Outcome 的是「实线箭头（触发推进）」！'
                  : 'Watch closely — this line looks different! Earlier was a dashed Association line; linking to an Outcome draws a solid Flow arrow that triggers what happens next!'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="relative flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <span>{isZh ? '连到 Outcome 后自动继续' : 'Advances automatically once linked'}</span>
          <button
            type="button"
            onClick={onAutoConnectOutcome}
            className="text-[11px] font-semibold text-[#0369A1] hover:underline cursor-pointer shrink-0"
          >
            {isZh ? '帮我连好' : 'Auto-connect'}
          </button>
        </div>
      </CardAnchoredToolShell>
    );
  }

  // =========================================================================
  // 引导卡 · Step 8E: Left-click any line to switch between the 2 line types! (Anchored to arrow!)
  // =========================================================================
  if (phase === 'edge-type-tip') {
    return (
      <CardAnchoredToolShell
        targetSelector={focusedEdgeId ? `[data-guidance-edge-id="${focusedEdgeId}"]` : null}
        tone="guide"
        showTargetRing={true}
        width={384}
        ariaLabel={isZh ? '切换连线类型' : 'Switch Line Types'}
      >
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            {!catError && (
              <img
                src="/assets/aistudio/image_3fb512a9.png"
                alt={COPY[lang].catAlt}
                referrerPolicy="no-referrer"
                onError={() => setCatError(true)}
                className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
              />
            )}
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold mb-1">
                <Check className="w-3 h-3" aria-hidden="true" />
                <span>{isZh ? '连好啦 · 小技巧' : 'Connected · Quick Tip'}</span>
              </span>
              <h3 className="font-display text-sm font-bold text-[#14244B] leading-snug">
                {isZh
                  ? '左键点击这条线，可以随时切换两种线型！'
                  : 'Left-click this line anytime to switch between the two line types!'}
              </h3>
              <p className="mt-1 text-[12px] text-[#475569] leading-relaxed">
                {isZh
                  ? '画板已经自动帮你选对了「实线箭头」。以后如果想把虚线（作用关联）和实线箭头（触发推进）互换，只需左键点一下线就能切换。现在先去试玩看看效果吧！'
                  : 'The board automatically picked the solid Flow arrow for you. Whenever you want to switch between a dashed Association line and a solid Flow arrow, just left-click the line. Now let’s test it in Play!'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="relative flex items-center justify-end pt-0.5">
          <button
            type="button"
            onClick={onAcknowledgeEdgeTypeTip}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <span>{isZh ? '去试玩看看' : 'Try Play Test'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </CardAnchoredToolShell>
    );
  }

  // =========================================================================
  // 引导卡 · Step 8F: Play Test BEFORE adding Condition (Notice unconditional bug!)
  // =========================================================================
  if (phase === 'play-test-unconditional') {
    const isPlayingNow = playMode === 'playing';
    const isFromChallenge = outcomeConnectedFrom === 'challenge';
    const watchWhatZh =
      chosenOutcomeDimension === 'score'
        ? '留意 Score 分数是什么时候开始变的'
        : chosenOutcomeDimension === 'visual-effect'
          ? `留意「${objectDisplayName}」是什么时候出现特效的`
          : `留意「${objectDisplayName}」是什么时候改变速度的`;
    const watchWhatEn =
      chosenOutcomeDimension === 'score'
        ? 'watch closely WHEN the Score changes'
        : chosenOutcomeDimension === 'visual-effect'
          ? `watch closely WHEN "${objectDisplayName}" plays its visual effect`
          : `watch closely WHEN "${objectDisplayName}" changes speed`;

    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 14}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-2.5 z-[55] w-[340px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '试玩观察结果变化' : 'Play & Observe'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.24)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-4 -right-2 w-4 h-4 bg-[#FFFDF7] border-r-2 border-t-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  <span>{isZh ? '第 8 步 · 试玩观察' : 'Step 8 · Observe Live'}</span>
                </span>
                <p className="text-[12.5px] font-semibold text-[#14244B] leading-relaxed">
                  {isFromChallenge
                    ? isZh
                      ? `点击右侧 Play（甚至先不用操作！），${watchWhatZh}！`
                      : `Click Play on the right (you don't even need to press a key yet!) and ${watchWhatEn}!`
                    : isZh
                      ? `点击右侧 Play，按三次 ${displayKey}，${watchWhatZh}！`
                      : `Click Play on the right, press ${displayKey} 3 times, and ${watchWhatEn}!`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative rounded-xl bg-white/90 border border-[#FDE68A] px-3 py-2 space-y-1.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                  isPlayingNow
                    ? 'bg-[#10B981] text-white'
                    : 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                }`}
              >
                {isPlayingNow ? (
                  <Check className="w-2.5 h-2.5" aria-hidden="true" />
                ) : (
                  <span className="text-[9px] font-bold">1</span>
                )}
              </span>
              <span
                className={
                  isPlayingNow
                    ? 'text-[#047857] font-semibold line-through opacity-80'
                    : 'text-[#14244B] font-semibold'
                }
              >
                {isZh ? '点击右侧 Play 按钮' : 'Click the Play button'}
              </span>
            </div>

            {isFromChallenge ? (
              <div className="flex items-center gap-2">
                <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]">
                  <span className="text-[9px] font-bold">2</span>
                </span>
                <span className="text-[#14244B] font-semibold">
                  {isPlayingNow
                    ? isZh
                      ? '观察舞台上是不是一出现就立刻触发了...'
                      : 'Watch if it triggers right on spawn...'
                    : isZh
                      ? '观察结果是不是提前触发了'
                      : 'Observe when the Outcome triggers'}
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                      playActionCount >= playTargetCount
                        ? 'bg-[#10B981] text-white'
                        : 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                    }`}
                  >
                    {playActionCount >= playTargetCount ? (
                      <Check className="w-2.5 h-2.5" aria-hidden="true" />
                    ) : (
                      <span className="text-[9px] font-bold">2</span>
                    )}
                  </span>
                  <span className="text-[#14244B] font-semibold truncate">
                    {isZh ? `按 ${displayKey} 观察变化` : `Press ${displayKey} & watch`}
                  </span>
                </div>
                <div className="inline-flex items-center gap-1 shrink-0">
                  {Array.from({ length: playTargetCount }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`w-2 h-2 rounded-full transition-colors ${
                        idx < playActionCount ? 'bg-[#10B981]' : 'bg-[#E2E8F0]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="relative flex items-center justify-end">
            <button
              type="button"
              onClick={onAdvanceDiscoverCondition}
              className="text-[11px] font-semibold text-[#B45309] hover:underline cursor-pointer"
            >
              {isZh ? '我发现了奇怪的地方 →' : 'I noticed something →'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 8G: Aha! Contrast Unconditional vs Conditional Arrows!
  // =========================================================================
  if (phase === 'discover-need-condition') {
    const isFromChallenge = outcomeConnectedFrom === 'challenge';
    const resultNounZh =
      chosenOutcomeDimension === 'score'
        ? '分数'
        : chosenOutcomeDimension === 'visual-effect'
          ? '视觉特效'
          : '速度变化';
    const resultNounEn =
      chosenOutcomeDimension === 'score'
        ? 'Score'
        : chosenOutcomeDimension === 'visual-effect'
          ? 'the visual effect'
          : 'the speed change';

    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 16}px, calc(100% - 356px))` }}
        className="pointer-events-none absolute top-14 z-[55] w-[352px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '发现为什么需要条件' : 'Why Do We Need a Condition?'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.24)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-6 -right-2 w-4 h-4 bg-[#FFFDF7] border-r-2 border-t-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>{isZh ? '第 8 步 · 发现关键问题！' : 'Step 8 · Spot the Bug!'}</span>
                </span>
                <h3 className="font-display text-sm font-bold text-[#14244B] leading-snug">
                  {isFromChallenge
                    ? isZh
                      ? `发现了吗？「${objectDisplayName}」刚一出现，还没发生「${conditionSentenceZh}」，${resultNounZh}就已经跟着触发了！`
                      : `Did you notice? As soon as "${objectDisplayName}" appeared — even before ${conditionSentenceEn} — ${resultNounEn} triggered right away!`
                    : isZh
                      ? `发现了吗？只要一按 ${displayKey}，还没发生「${conditionSentenceZh}」，${resultNounZh}就已经跟着触发了！`
                      : `Did you notice? Every time you pressed ${displayKey} — even before ${conditionSentenceEn} — ${resultNounEn} triggered right away!`}
                </h3>
                <p className="mt-1.5 text-[12px] text-[#475569] leading-relaxed">
                  {isFromChallenge
                    ? isZh
                      ? `因为这条实线箭头目前「没有条件」，而且它的起点连在 Challenge 卡片上——无条件的箭头会直接跟着起点卡片走（起点是 Challenge 就跟着物体出现触发；如果起点换到 Action，就会跟着按键触发）。想让它只在「${conditionSentenceZh}」那一刻才发生，需要给箭头加上 Condition！`
                      : `Because this arrow has no Condition yet, it simply follows whichever card it starts from — here it starts at your Challenge card (if it started at your Action card instead, it would follow your keypresses!). To make it trigger ONLY when ${conditionSentenceEn}, let’s add a Condition!`
                    : isZh
                      ? `因为这条实线箭头目前「没有条件」，而且它的起点连在 Action 卡片上——无条件的箭头会直接跟着起点卡片走（起点是 Action 就跟着按键触发；如果起点换到 Challenge，就会跟着物体出现触发）。想让它只在「${conditionSentenceZh}」那一刻才发生，需要给箭头加上 Condition！`
                      : `Because this arrow has no Condition yet, it simply follows whichever card it starts from — here it starts at your Action card (if it started at your Challenge card instead, it would fire as soon as the object appeared!). To make it trigger ONLY when ${conditionSentenceEn}, let’s add a Condition!`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative flex items-center justify-end pt-0.5">
            <button
              type="button"
              onClick={onStartAddEdgeCondition}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{isZh ? '去给箭头加条件' : 'Add a Condition'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 引导卡 · Step 8H: Right-click the solid arrow to add the Condition! (Above arrow + below Condition Builder z-index!)
  // =========================================================================
  if (phase === 'add-edge-condition') {
    return (
      <CardAnchoredToolShell
        targetSelector={focusedEdgeId ? `[data-guidance-edge-id="${focusedEdgeId}"]` : null}
        tone="guide"
        showTargetRing={true}
        preferredPlacement="above"
        zIndexClass="z-[42]"
        width={396}
        ariaLabel={isZh ? '右键箭头添加条件' : 'Right-Click Arrow to Add Condition'}
      >
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            {!catError && (
              <img
                src="/assets/aistudio/image_3fb512a9.png"
                alt={COPY[lang].catAlt}
                referrerPolicy="no-referrer"
                onError={() => setCatError(true)}
                className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
              />
            )}
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>{isZh ? '第 8 步 · 设置触发条件' : 'Step 8 · Add Arrow Condition'}</span>
              </span>
              <p className="text-[12.5px] font-semibold text-[#14244B] leading-relaxed">
                {isZh
                  ? `右键点击下面高亮处的「实线箭头」，选择事件「${inferredEvt.eventLabelZh}」，组成「${conditionSentenceZh}」并保存！`
                  : `Right-click the highlighted solid arrow right below, pick "${inferredEvt.eventLabelEn}" so it reads "${conditionSentenceEn}", and save!`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSkip}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="relative flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
          <span>{isZh ? '添加条件后会自动进入下一步' : 'Advances automatically once condition is set'}</span>
          <button
            type="button"
            onClick={onAutoAddEdgeCondition}
            className="text-[11px] font-semibold text-[#0369A1] hover:underline cursor-pointer shrink-0"
          >
            {isZh ? '帮我加上这个条件' : 'Auto-add condition'}
          </button>
        </div>
      </CardAnchoredToolShell>
    );
  }

  // =========================================================================
  // 工具卡 · Step 8I: Unlock Arrow Condition Tool! (Anchored to arrow!)
  // =========================================================================
  if (phase === 'condition-unlocked') {
    return (
      <CardAnchoredToolShell
        targetSelector={focusedEdgeId ? `[data-guidance-edge-id="${focusedEdgeId}"]` : null}
        tone="tool"
        showTargetRing={true}
        width={396}
        ariaLabel={isZh ? '箭头条件工具说明' : 'Arrow Condition Guide'}
      >
        <div className="relative flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#38BDF8]/18 border border-[#38BDF8]/40 text-[#38BDF8] flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" aria-hidden="true" />
            </div>
            <h3 className="font-display text-sm font-bold text-white leading-snug pt-0.5">
              {isZh ? '恭喜你解锁了 Condition（触发条件）！' : 'You unlocked Arrow Conditions!'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="relative text-[12px] text-[#CBD5E1] leading-relaxed">
          {isZh
            ? '给实线箭头加上条件后，结果就不再乱触发了！无条件箭头会“立刻触发”，而有条件箭头只会在你指定的事件（如碰到、攻击击中、格挡住、成功躲过）或属性规则（如 Score ≥ 30）真正满足时才触发。'
            : 'With a Condition on a solid arrow, your game becomes smart! Unconditional arrows fire every time, while conditional arrows wait until your exact Event (Touches, Attack Hits, Blocks, Dodges) or Property rule (like Score ≥ 30) actually happens.'}
        </p>

        <div className="relative rounded-xl bg-[#38BDF8]/12 border border-[#38BDF8]/35 px-3 py-2 text-[11px] text-[#BAE6FD] leading-relaxed">
          {isZh
            ? '操作口诀：左键点连线切换「虚线 / 实线」，右键点实线箭头编辑「触发条件 (Condition)」！'
            : 'Quick rule: Left-click a line to switch Dashed / Solid, and right-click a solid arrow anytime to edit its Condition!'}
        </div>

        <div className="relative flex items-center justify-end pt-1">
          <button
            type="button"
            onClick={onAcknowledgeConditionTool}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38BDF8] hover:bg-[#7DD3FC] text-[#0F172A] text-xs font-bold transition-colors cursor-pointer"
          >
            <span>{isZh ? '知道了，去挑战目标！' : 'Got it, play for real!'}</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </CardAnchoredToolShell>
    );
  }

  // =========================================================================
  // 引导卡 · Step 8J: Final Conditional Play Test (Trigger real Outcome 3 times!)
  // =========================================================================
  if (phase === 'play-test-final') {
    const isPlayingNow = playMode === 'playing';
    const targetScore = guidedScoreInitial + guidedScoreDelta * playTargetCount;
    const scoreGoalLabelZh =
      guidedScoreDelta >= 0
        ? `通过真实互动触发 3 次，让 Score 达到 ${targetScore} 分`
        : `通过真实互动触发 3 次，让 Score 变为 ${targetScore} 分`;
    const scoreGoalLabelEn = `Trigger "${conditionSentenceEn}" 3× to reach Score ${targetScore}`;

    return (
      <div
        style={{ right: `min(${playPanelWidthPx + 14}px, calc(100% - 348px))` }}
        className="pointer-events-none absolute top-2.5 z-[55] w-[340px] max-w-[calc(100%-32px)]"
      >
        <div
          role="dialog"
          aria-label={isZh ? '最终试玩挑战' : 'Final Play Challenge'}
          onPointerDown={(e) => e.stopPropagation()}
          className="relative pointer-events-auto bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_22px_54px_rgba(15,23,42,0.24)] ring-4 ring-[#FBC53D]/25 p-4 space-y-3"
        >
          <span
            aria-hidden="true"
            className="absolute top-4 -right-2 w-4 h-4 bg-[#FFFDF7] border-r-2 border-t-2 border-[#FCD34D] rotate-45"
          />

          <div className="relative flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {!catError && (
                <img
                  src="/assets/aistudio/image_3fb512a9.png"
                  alt={COPY[lang].catAlt}
                  referrerPolicy="no-referrer"
                  onError={() => setCatError(true)}
                  className="w-10 h-10 object-contain mix-blend-multiply shrink-0 select-none"
                />
              )}
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold mb-1">
                  <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                  <span>{isZh ? '最终试玩 · 检验完整闭环' : 'Final Test · Real Loop'}</span>
                </span>
                <p className="text-[12.5px] font-semibold text-[#14244B] leading-relaxed">
                  {chosenOutcomeDimension === 'score'
                    ? outcomeConnectedFrom === 'challenge'
                      ? isZh
                        ? `现在点击 Play，用 ${displayKey} 真实完成 3 次「${conditionSentenceZh}」，拿到目标分数 ${targetScore} 分吧！（物体刚出现已经不会自己乱加分啦！）`
                        : `Click Play and achieve "${conditionSentenceEn}" 3 times using ${displayKey} to reach Score ${targetScore}! (Notice objects appearing no longer score on their own!)`
                      : isZh
                        ? `现在点击 Play，用 ${displayKey} 真实完成 3 次「${conditionSentenceZh}」，拿到目标分数 ${targetScore} 分吧！（空按按键已经不会乱加分啦！）`
                        : `Click Play and achieve "${conditionSentenceEn}" 3 times using ${displayKey} to reach Score ${targetScore}! (Notice pressing ${displayKey} in empty air no longer scores!)`
                    : isZh
                      ? `现在点击 Play，用 ${displayKey} 真实完成 3 次「${conditionSentenceZh}」，亲眼见证结果只在真正互动时才触发！`
                      : `Click Play and achieve "${conditionSentenceEn}" 3 times using ${displayKey} — watch your Outcome trigger ONLY on real interactions!`}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onSkip}
              aria-label={isZh ? '关闭引导' : 'Close guide'}
              className="w-6 h-6 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative rounded-xl bg-white/90 border border-[#FDE68A] px-3 py-2 space-y-1.5 text-[11px]">
            <div className="flex items-center gap-2">
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                  isPlayingNow
                    ? 'bg-[#10B981] text-white'
                    : 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                }`}
              >
                {isPlayingNow ? (
                  <Check className="w-2.5 h-2.5" aria-hidden="true" />
                ) : (
                  <span className="text-[9px] font-bold">1</span>
                )}
              </span>
              <span
                className={
                  isPlayingNow
                    ? 'text-[#047857] font-semibold line-through opacity-80'
                    : 'text-[#14244B] font-semibold'
                }
              >
                {isZh ? '点击右侧 Play 按钮' : 'Click the Play button'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                    outcomeTriggerCount >= playTargetCount
                      ? 'bg-[#10B981] text-white'
                      : 'bg-[#FEF3C7] text-[#B45309] border border-[#FCD34D]'
                  }`}
                >
                  {outcomeTriggerCount >= playTargetCount ? (
                    <Check className="w-2.5 h-2.5" aria-hidden="true" />
                  ) : (
                    <span className="text-[9px] font-bold">2</span>
                  )}
                </span>
                <span className="text-[#14244B] font-semibold truncate">
                  {chosenOutcomeDimension === 'score'
                    ? isZh
                      ? scoreGoalLabelZh
                      : scoreGoalLabelEn
                    : isZh
                      ? `触发真实互动 3 次`
                      : `Trigger real interaction 3×`}
                </span>
              </div>
              <div className="inline-flex items-center gap-1 shrink-0">
                {Array.from({ length: playTargetCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-2 h-2 rounded-full transition-colors ${
                      idx < outcomeTriggerCount ? 'bg-[#10B981]' : 'bg-[#E2E8F0]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {chosenOutcomeDimension === 'score' && liveScoreValue !== null && (
              <div className="pt-1 border-t border-[#FEF3C7] flex items-center justify-between text-[10.5px] font-mono">
                <span className="text-[#64748B]">{isZh ? '当前 Score' : 'Current Score'}</span>
                <span className="font-bold text-[#14244B]">
                  {liveScoreValue} / {targetScore}
                </span>
              </div>
            )}
          </div>

          <div className="relative flex items-center justify-end">
            <button
              type="button"
              onClick={onAdvanceLoopComplete}
              className="text-[11px] font-semibold text-[#B45309] hover:underline cursor-pointer"
            >
              {isZh ? '完成引导 →' : 'Finish →'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 🎉 Final Celebration Card: First Complete Game Loop Unlocked!
  // =========================================================================
  if (phase === 'loop-complete') {
    return (
      <div className="pointer-events-none absolute inset-0 z-[55] flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-label={isZh ? '引导完成' : 'Guidance Complete'}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto w-full max-w-[440px] bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_24px_64px_rgba(20,36,75,0.26)] ring-4 ring-[#FBC53D]/30 p-5 space-y-4"
        >
          <div className="flex items-start gap-3">
            {!catError && (
              <img
                src="/assets/aistudio/image_3fb512a9.png"
                alt={COPY[lang].catAlt}
                referrerPolicy="no-referrer"
                onError={() => setCatError(true)}
                className="w-12 h-12 object-contain mix-blend-multiply shrink-0 select-none"
              />
            )}
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10.5px] font-bold mb-1.5">
                <Trophy className="w-3 h-3" aria-hidden="true" />
                <span>{isZh ? '第一个小闭环完成' : 'First Loop Unlocked'}</span>
              </span>
              <h2 className="font-display text-lg font-bold text-[#14244B] leading-snug">
                {isZh
                  ? '🎉 恭喜解锁你的第一个游戏小闭环!!'
                  : '🎉 Congrats! You unlocked your first game loop!!'}
              </h2>
              <p className="mt-1 text-[12px] text-[#475569] leading-relaxed">
                {isZh
                  ? '你已经亲手打通了制作一款互动游戏的核心闭环。在正式开始自由创作前，还有一个小小的思考送给你！'
                  : 'You just built the core loop of an interactive game from scratch. Before you dive into creating freely, here is one quick designer thought!'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px] font-semibold text-[#14244B]">
            {[
              isZh ? `Character · ${heroDisplayName}` : `Character · ${heroDisplayName}`,
              isZh ? `Action · ${actionWordZh}` : `Action · ${actionWordEn}`,
              isZh ? `Object · ${objectDisplayName}` : `Object · ${objectDisplayName}`,
              isZh ? 'Challenge 挑战卡' : 'Challenge Card',
              isZh ? 'Connect 虚线与实线' : 'Connect (Dashed & Solid)',
              isZh ? 'Condition 条件与 Outcome' : 'Condition & Outcome',
            ].map((item, idx) => (
              <div
                key={idx}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-[#FDE68A] flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5 text-[#10B981] shrink-0" aria-hidden="true" />
                <span className="truncate">{item}</span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onCompleteStep}
              className="text-[11px] font-semibold text-[#64748B] hover:text-[#14244B] cursor-pointer"
            >
              {isZh ? '跳过直接创作' : 'Skip & create'}
            </button>
            <button
              type="button"
              onClick={onProceedToNorthStar}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <span>{isZh ? '最后一个小思考' : 'One Last Thought'}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ✨ Reflective Finale: Game Feeling North Star!
  // =========================================================================
  return (
    <div className="pointer-events-none absolute inset-0 z-[55] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label={isZh ? '设定你的游戏感觉' : 'Set Your Game Feeling'}
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto w-full max-w-[465px] bg-[#FFFDF7] rounded-2xl border-2 border-[#FCD34D] shadow-[0_24px_64px_rgba(20,36,75,0.26)] ring-4 ring-[#FBC53D]/30 p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {!catError && (
              <img
                src="/assets/aistudio/image_3fb512a9.png"
                alt={COPY[lang].catAlt}
                referrerPolicy="no-referrer"
                onError={() => setCatError(true)}
                className="w-11 h-11 object-contain mix-blend-multiply shrink-0 select-none"
              />
            )}
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10.5px] font-bold mb-1.5">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>{isZh ? '设计北极星 · 游戏设计的本质' : 'Design North Star · The Secret of Game Design'}</span>
              </span>
              <h2 className="font-display text-base font-bold text-[#14244B] leading-snug">
                {isZh
                  ? '在刚刚设计游戏的过程中，你有没有意识到——你心里其实想打造一种怎样的「游戏感觉」？'
                  : 'While designing your game just now, did you notice a special "feeling" you wanted players to experience?'}
              </h2>
              <p className="mt-1.5 text-[12px] text-[#475569] leading-relaxed">
                {isZh
                  ? '其实，游戏设计的本质不只是写规则，而是通过画面、动作和挑战，为玩家营造一种特别的感觉！如果你已经有想法，欢迎写下来——它会作为一颗「北极星」留在画板右上角指引你的创作；如果还没想好，也完全没关系，可以边探索边随时补充和修改！'
                  : 'At its heart, game design isn’t just about rules — it’s about crafting a special feeling for players to experience! If you already have one in mind, write it down to pin it as a North Star at the top-right of your board. Still exploring? That’s totally okay — you can add or edit it anytime!'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCompleteStep}
            aria-label={isZh ? '关闭引导' : 'Close guide'}
            className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div>
          <input
            type="text"
            autoFocus
            value={feelingDraft}
            onChange={(e) => setFeelingDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && feelingDraft.trim()) {
                e.preventDefault();
                onSaveGameFeeling(feelingDraft.trim());
              }
            }}
            placeholder={
              isZh
                ? '写下你想让玩家体验到的感觉...'
                : 'Write the feeling you want players to experience...'
            }
            className="w-full px-3 py-2 text-xs font-semibold text-[#14244B] bg-white border border-[#F59E0B]/60 focus:border-[#D97706] rounded-xl focus:outline-none transition-colors"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => onSaveGameFeeling('')}
            className="px-3 py-1.5 rounded-lg text-[11.5px] font-semibold text-[#64748B] hover:text-[#14244B] hover:bg-[#FEF3C7]/60 transition-colors cursor-pointer"
          >
            {isZh ? '还没想好，先继续探索' : "Still exploring — I'll add it later"}
          </button>
          <button
            type="button"
            onClick={() => onSaveGameFeeling(feelingDraft.trim())}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#14244B] hover:bg-[#1E3468] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FBC53D] shrink-0" aria-hidden="true" />
            <span>
              {feelingDraft.trim()
                ? isZh
                  ? '设为我的北极星！'
                  : 'Pin as My North Star!'
                : isZh
                  ? '开始自由创作！'
                  : 'Start Creating!'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
