import { useEffect, useRef, useState } from 'react';
import ownIdeaImage from "../../assets/images/start_own_idea_1795136431602.jpg";
import genreImage from "../../assets/images/start_game_genre_1795136428830.jpg";
import remixImage from "../../assets/images/start_remix_game_1795136457225.jpg";
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Compass, FolderOpen, Layers, Shuffle, Sparkles, Trash2, X } from 'lucide-react';
import { COPY, type Language } from '../../shared/i18n';
import {
  deleteSavedProject,
  loadSavedProjects,
  refreshSavedProjects,
  importSavedProject,
  type SavedGameProject,
} from '../studio/projectStorage';

interface ChooseStartViewProps {
  lang: Language;
  initialTab?: 'new' | 'saved';
  onSelectOwnIdea: () => void;
  onSelectSavedProject?: (project: SavedGameProject) => void;
  onBack: () => void;
}

type OptionId = 'own-idea' | 'game-genre' | 'remix-game';

const OPTION_IMAGES: Record<OptionId, string> = {
  'own-idea': ownIdeaImage,
  'game-genre': genreImage,
  'remix-game': remixImage,
};

const FALLBACK_STYLES: Record<
  OptionId,
  { bg: string; iconColor: string; Icon: typeof Sparkles }
> = {
  'own-idea': {
    bg: 'from-[#FEF3C7] via-[#FFFDF7] to-[#E0F2FE]',
    iconColor: 'text-[#14244B]',
    Icon: Sparkles,
  },
  'game-genre': {
    bg: 'from-[#CCFBF1] via-[#F8FAFC] to-[#E0F2FE]',
    iconColor: 'text-[#0F766E]',
    Icon: Layers,
  },
  'remix-game': {
    bg: 'from-[#FFE4E6] via-[#FFFDF9] to-[#FEF3C7]',
    iconColor: 'text-[#C83E2B]',
    Icon: Shuffle,
  },
};

export function ChooseStartView({
  lang,
  initialTab = 'new',
  onSelectOwnIdea,
  onSelectSavedProject,
  onBack,
}: ChooseStartViewProps) {
  const t = COPY[lang].chooseStart;
  const [activeTab, setActiveTab] = useState<'new' | 'saved'>(initialTab);
  const [failedImages, setFailedImages] = useState<Partial<Record<OptionId, boolean>>>({});
  const [comingSoonNotice, setComingSoonNotice] = useState<string | null>(null);
  const [savedProjects, setSavedProjects] = useState<SavedGameProject[]>(() =>
    loadSavedProjects(),
  );
  const [fileError, setFileError] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const showComingSoon = (optionTitle: string) => {
    setComingSoonNotice(optionTitle);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setComingSoonNotice(null);
      timerRef.current = null;
    }, 3400);
  };

  useEffect(() => {
    let active = true;
    void refreshSavedProjects().then(projects => { if (active) setSavedProjects(projects); }).catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setComingSoonNotice(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCardClick = (id: OptionId, title: string) => {
    if (id === 'own-idea') {
      onSelectOwnIdea();
      return;
    }
    showComingSoon(title);
  };

  const formatDate = (ts: number) => {
    try {
      return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      return '';
    }
  };

  return (
    <div className="relative w-full max-w-[1200px] mx-auto px-5 sm:px-8 lg:px-12 py-8 sm:py-12">
      {/* Top Row: Quiet Back Link + Parallel Window Switcher (New Game | Saved Games) */}
      <div className="mb-6 sm:mb-8 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#14244B] transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer py-1.5 pr-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14244B]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{t.backToWelcome}</span>
        </button>

        <div
          role="tablist"
          aria-label="Game start mode"
          className="inline-flex items-center p-1 bg-white rounded-xl border border-[#E2E8F0] shadow-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'new'}
            onClick={() => setActiveTab('new')}
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-display font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'new'
                ? 'bg-[#14244B] text-white'
                : 'text-[#475569] hover:text-[#14244B]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.tabNewGame}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'saved'}
            onClick={() => {
              setSavedProjects(loadSavedProjects());
              setActiveTab('saved');
            }}
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-display font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'saved'
                ? 'bg-[#14244B] text-white'
                : 'text-[#475569] hover:text-[#14244B]'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.tabSavedGames}</span>
          </button>
        </div>
      </div>

      {/* Parallel Window 1: New Game ("What would you like to create?") */}
      {activeTab === 'new' && (
        <>
          <header className="text-center max-w-2xl mx-auto">
            <h1 className="font-display font-bold text-[#14244B] text-[clamp(2.1rem,4.2vw,3.35rem)] leading-[1.1] tracking-[-0.015em] text-balance">
              {t.title}
            </h1>
            <p className="mt-3 text-base sm:text-lg text-[#475569] leading-relaxed">
              {t.subtitle}
            </p>
          </header>

          {/* Three Equal Visual Starting-Point Cards */}
          <div className="mt-10 sm:mt-12 grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-stretch">
            {t.options.map((option) => {
              const isFailed = Boolean(failedImages[option.id]);
              const fallback = FALLBACK_STYLES[option.id];
              const FallbackIcon = fallback.Icon;

              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleCardClick(option.id, option.title)}
                  className="group text-left bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_8px_28px_rgba(20,36,75,0.06)] hover:shadow-[0_18px_40px_rgba(20,36,75,0.11)] hover:border-[#14244B]/35 hover:-translate-y-1 active:translate-y-0 transition-all duration-200 overflow-hidden flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14244B] focus-visible:ring-offset-4"
                >
                  {/* Top 4:3 Studio Illustration */}
                  <div className="w-full aspect-[4/3] bg-[#FAF8F4] border-b border-[#E2E8F0]/80 overflow-hidden relative">
                    {!isFailed ? (
                      <img
                        src={OPTION_IMAGES[option.id]}
                        alt={option.imageAlt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [option.id]: true }))
                        }
                        className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.035] select-none"
                      />
                    ) : (
                      <div
                        className={`w-full h-full bg-gradient-to-br ${fallback.bg} flex items-center justify-center`}
                      >
                        <FallbackIcon
                          className={`w-12 h-12 ${fallback.iconColor}`}
                          aria-hidden="true"
                        />
                      </div>
                    )}
                  </div>

                  {/* Bottom Typography: Bold Display Title + Concise Description */}
                  <div className="p-6 sm:p-7 flex-1 flex flex-col">
                    <h2 className="font-display font-bold text-[22px] sm:text-2xl leading-snug text-[#14244B] text-balance">
                      {option.title}
                    </h2>
                    <p className="mt-2.5 text-sm sm:text-[15px] leading-relaxed text-[#475569]">
                      {option.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Parallel Window 2: Saved Games (Aligned with New Game Header & Top Anchoring) */}
      {activeTab === 'saved' && (
        <>
          <header className="text-center max-w-2xl mx-auto">
            <h1 className="font-display font-bold text-[#14244B] text-[clamp(2.1rem,4.2vw,3.35rem)] leading-[1.1] tracking-[-0.015em] text-balance">
              {t.savedTitle}
            </h1>
            <p className="mt-3 text-base sm:text-lg text-[#475569] leading-relaxed">
              {t.savedSubtitle}
            </p>
            <label className="mt-4 inline-flex cursor-pointer rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-blue-500">
              {lang === "zh" ? "导入项目" : "Import project"}
              <input type="file" accept=".json,application/json" className="sr-only" onChange={async event => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file) return;
                try { setFileError(false); onSelectSavedProject?.(await importSavedProject(file)); }
                catch { setFileError(true); }
              }} />
            </label>
            {fileError && <p role="alert" className="mt-2 text-sm text-red-700">{lang === "zh" ? "无法处理该项目文件。" : "Could not process the project."}</p>}
          </header>

          {savedProjects.length === 0 ? (
            <div className="mt-10 sm:mt-12 max-w-xl mx-auto bg-white rounded-2xl border border-[#E2E8F0] shadow-[0_8px_28px_rgba(20,36,75,0.06)] p-10 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EFF6FF] text-[#4E9AE3] flex items-center justify-center mb-4">
                <FolderOpen className="w-6 h-6" aria-hidden="true" />
              </div>
              <h2 className="font-display font-bold text-lg text-[#14244B]">
                {t.emptySavedTitle}
              </h2>
              <p className="mt-1.5 text-sm text-[#475569] max-w-md mx-auto">
                {t.emptySavedDesc}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('new')}
                className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#14244B] hover:bg-[#1E3468] text-white text-sm font-display font-semibold cursor-pointer transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>{t.createOneBtn}</span>
              </button>
            </div>
          ) : (
            <div className="mt-10 sm:mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {savedProjects.map((proj) => (
                <div
                  key={proj.id}
                  onClick={() => onSelectSavedProject?.(proj)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectSavedProject?.(proj);
                    }
                  }}
                  className="group bg-white rounded-2xl border border-[#E2E8F0] hover:border-[#14244B]/40 shadow-[0_8px_28px_rgba(20,36,75,0.05)] hover:shadow-[0_14px_32px_rgba(20,36,75,0.1)] hover:-translate-y-0.5 px-5 py-4 flex items-center justify-between gap-3 cursor-pointer transition-all"
                >
                  <div className="min-w-0">
                    <div className="font-display font-semibold text-base text-[#14244B] truncate">
                      {proj.name}
                    </div>
                    <div className="mt-1 text-xs text-[#64748B] font-mono tabular-nums truncate">
                      {formatDate(proj.updatedAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteSavedProject(proj.id).then(setSavedProjects).catch(() => setFileError(true));
                    }}
                    aria-label={COPY[lang].studio.deleteSavedGame}
                    title={COPY[lang].studio.deleteSavedGame}
                    className="w-8 h-8 rounded-lg text-[#94A3B8] hover:text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center justify-center shrink-0 opacity-70 group-hover:opacity-100 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Compact Floating "Coming Soon" Notice for Entry 2 & 3 */}
      <AnimatePresence>
        {comingSoonNotice && (
          <motion.div
            key="coming-soon-toast"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-[#14244B] text-white rounded-xl shadow-[0_14px_34px_rgba(20,36,75,0.26)] px-5 py-3 flex items-center gap-3 whitespace-nowrap"
          >
            <Compass
              className="w-4 h-4 text-[#FBC53D] shrink-0"
              aria-hidden="true"
            />
            <span className="font-display font-semibold text-base leading-none">
              {t.comingSoonTitle}
            </span>
            <button
              type="button"
              onClick={() => setComingSoonNotice(null)}
              aria-label={t.closeNotice}
              className="text-white/70 hover:text-white p-1 -mr-1 rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
