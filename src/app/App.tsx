import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { TopBar } from './TopBar';
import { HeroBoardCanvas } from '../features/start/HeroBoardCanvas';
import { ChooseStartView } from '../features/start/ChooseStartView';
import { StudioWorkspace } from '../features/studio/StudioWorkspace';
import type { Language } from '../shared/i18n';
import type { SavedGameProject } from '../features/studio/projectStorage';

type AppView = 'welcome' | 'choose-start' | 'studio';

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [view, setView] = useState<AppView>('welcome');
  const [chooseStartTab, setChooseStartTab] = useState<'new' | 'saved'>('new');
  const [activeSavedProject, setActiveSavedProject] = useState<SavedGameProject | null>(null);
  const [studioInstanceKey, setStudioInstanceKey] = useState(0);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  }, [lang]);

  // Full-bleed Studio Workspace uses its own compact studio top bar
  if (view === 'studio') {
    return (
      <StudioWorkspace
        key={studioInstanceKey}
        lang={lang}
        initialProject={activeSavedProject}
        onChangeLang={setLang}
        onGoHome={() => setView('welcome')}
        onBackToChoose={() => {
          setChooseStartTab('new');
          setView('choose-start');
        }}
        onNewGameChooseStart={() => {
          setActiveSavedProject(null);
          setChooseStartTab('new');
          setView('choose-start');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen studio-dot-grid flex flex-col">
      <TopBar
        lang={lang}
        onChangeLang={setLang}
        onLogoClick={() => setView('welcome')}
      />

      <main className="flex-1 flex flex-col">
        <AnimatePresence mode="wait">
          {view === 'welcome' && (
            <motion.div
              key="welcome"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1"
            >
              <HeroBoardCanvas
                lang={lang}
                onStart={() => {
                  setChooseStartTab('new');
                  setView('choose-start');
                }}
                onOpenSaved={() => {
                  setChooseStartTab('saved');
                  setView('choose-start');
                }}
              />
            </motion.div>
          )}

          {view === 'choose-start' && (
            <motion.div
              key="choose-start"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex-1 flex flex-col"
            >
              <ChooseStartView
                lang={lang}
                initialTab={chooseStartTab}
                onSelectOwnIdea={() => {
                  setActiveSavedProject(null);
                  setStudioInstanceKey((k) => k + 1);
                  setView('studio');
                }}
                onSelectSavedProject={(proj) => {
                  setActiveSavedProject(proj);
                  setStudioInstanceKey((k) => k + 1);
                  setView('studio');
                }}
                onBack={() => setView('welcome')}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
