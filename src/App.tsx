import { useEffect, useRef, useCallback, useState } from 'react';
import { useCubeStore } from './stores/cubeStore';
import CubeViewer3D, { type CubeViewerHandle } from './components/CubeViewer3D/CubeViewer3D';
import TeachingPanel from './components/TeachingPanel/TeachingPanel';
import ScanGuide from './components/ScanGuide/ScanGuide';
import WelcomeOverlay from './components/WelcomeOverlay';
import SettingsPanel from './components/SettingsPanel';
import { useAutoPlay } from './hooks/useAutoPlay';
import { useVoiceNarration } from './hooks/useVoiceNarration';
import { useTranslation } from './hooks/useTranslation';
import { detectCurrentStage, CFOP_STAGES } from './utils/cfopSolver';

function App() {
  const cubeViewerRef = useRef<CubeViewerHandle>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Mobile sub-tab: camera or 3D cube
  const [mobileTab, setMobileTab] = useState<'camera' | 'cube'>('camera');

  // ── Store ──
  const currentStep = useCubeStore((s) => s.currentSolutionStep);
  const nextStep = useCubeStore((s) => s.nextSolutionStep);
  const prevStep = useCubeStore((s) => s.prevSolutionStep);
  const solution = useCubeStore((s) => s.solution);
  const cubeState = useCubeStore((s) => s.cubeState);
  const shuffleCube = useCubeStore((s) => s.shuffleCube);
  const resetCube = useCubeStore((s) => s.resetCube);
  const teachingLayout = useCubeStore((s) => s.teachingLayout);
  const setTeachingLayout = useCubeStore((s) => s.setTeachingLayout);
  const setTeachingMode = useCubeStore((s) => s.setTeachingMode);
  const showWelcome = useCubeStore((s) => s.showWelcome);
  const setShowWelcome = useCubeStore((s) => s.setShowWelcome);

  // ── Hooks ──
  const { t } = useTranslation();
  const { speak, toggle: toggleVoice } = useVoiceNarration();

  const autoPlay = useAutoPlay({
    animateMove: (move) => cubeViewerRef.current?.animateMove(move) ?? Promise.resolve(),
    speakFn: speak,
  });

  // ── 动画 ──
  const doAnimatedMove = useCallback(
    async (stepIdx: number) => {
      if (stepIdx < 0 || stepIdx >= solution.length) return;
      const step = solution[stepIdx];
      if (!step) return;
      cubeViewerRef.current?.highlightNextMove(step.move);
      await new Promise((r) => setTimeout(r, 300));
      await cubeViewerRef.current?.animateMove(step.move);
      cubeViewerRef.current?.clearHighlight();
    },
    [solution],
  );

  // ── 键盘 ──
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' && solution.length > 0) {
        e.preventDefault();
        const nextIdx = Math.min(currentStep + 1, solution.length - 1);
        if (nextIdx > currentStep) {
          nextStep();
          doAnimatedMove(nextIdx);
        }
      } else if (e.key === 'ArrowLeft' && solution.length > 0) {
        e.preventDefault();
        if (currentStep >= 0) {
          prevStep();
          cubeViewerRef.current?.clearHighlight();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [solution, currentStep, nextStep, prevStep, doAnimatedMove]);

  // ── 布局切换 ──
  const handleLayoutChange = useCallback(
    (layout: 'scan' | 'learn') => {
      setTeachingLayout(layout);
      setTeachingMode(layout === 'learn' ? 'cfop' : 'full');
      cubeViewerRef.current?.clearHighlight();
      setMobileTab(layout === 'scan' ? 'camera' : 'cube');
    },
    [setTeachingLayout, setTeachingMode],
  );

  // ── 欢迎界面 action ──
  const handleWelcomeScan = () => { setShowWelcome(false); handleLayoutChange('scan'); };
  const handleWelcomeLearn = () => { setShowWelcome(false); handleLayoutChange('learn'); };

  // ── 阶段检测 ──
  const currentStage = detectCurrentStage(cubeState);
  const stageMeta = currentStage ? CFOP_STAGES.find((s) => s.id === currentStage) : null;

  // ═══════════════════════════════════════════════════════════════
  // 渲染
  // ═══════════════════════════════════════════════════════════════

  return (
    <div className="h-screen flex flex-col bg-slate-900 text-white overflow-hidden">
      {/* Welcome Overlay */}
      {showWelcome && (
        <WelcomeOverlay onStartScan={handleWelcomeScan} onStartLearn={handleWelcomeLearn} />
      )}

      {/* Settings Panel */}
      <SettingsPanel isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />

      {/* ═══ HEADER ═══ */}
      <header className="flex-shrink-0 bg-slate-800 border-b border-slate-700 px-3 lg:px-4 py-2 lg:py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          {/* Logo */}
          <div className="flex items-center gap-2 lg:gap-3 flex-shrink-0">
            <div className="text-xl lg:text-2xl">🧊</div>
            <h1 className="text-base lg:text-xl font-bold bg-gradient-to-r from-blue-400 to-green-400 bg-clip-text text-transparent whitespace-nowrap">
              {t('app.title')}
            </h1>
          </div>

          {/* Mode Tabs */}
          <div className="flex items-center gap-1 bg-slate-700 rounded-lg p-0.5">
            <button
              onClick={() => handleLayoutChange('scan')}
              className={`px-2 lg:px-3 py-1 lg:py-1.5 rounded-md text-xs lg:text-sm font-medium transition-all duration-200
                ${teachingLayout === 'scan' ? 'bg-slate-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
            >
              {t('app.scanSolve')}
            </button>
            <button
              onClick={() => handleLayoutChange('learn')}
              className={`px-2 lg:px-3 py-1 lg:py-1.5 rounded-md text-xs lg:text-sm font-medium transition-all duration-200
                ${teachingLayout === 'learn' ? 'bg-slate-600 text-white shadow' : 'text-slate-400 hover:text-white'}`}
            >
              {t('app.learnCfop')}
            </button>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-1 lg:gap-2 flex-shrink-0">
            <button
              onClick={() => shuffleCube(20)}
              className="px-2 lg:px-3 py-1 lg:py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300
                         rounded-lg text-xs lg:text-sm transition-colors duration-200"
              title={t('app.shuffle')}
            >
              {t('app.shuffle')}
            </button>
            <button
              onClick={resetCube}
              className="px-2 lg:px-3 py-1 lg:py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300
                         rounded-lg text-xs lg:text-sm transition-colors duration-200"
              title={t('app.reset')}
            >
              {t('app.reset')}
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="px-2 lg:px-3 py-1 lg:py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300
                         rounded-lg text-xs lg:text-sm transition-colors duration-200"
              title={t('app.settings')}
            >
              ⚙️
            </button>
          </div>
        </div>
      </header>

      {/* ═══ MAIN CONTENT ═══ */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {/* ── Desktop Layout (lg+) ── */}
        <div className="hidden lg:flex h-full max-w-7xl mx-auto p-4 gap-4">
          {/* Left: Camera / Scan (40%) */}
          <div className="w-[40%] flex-shrink-0 overflow-y-auto">
            <ScanGuide />
          </div>

          {/* Right: 3D Cube + Teaching (60%) */}
          <div className="flex-1 flex flex-col gap-4 min-h-0">
            {/* 3D Cube (60% height) */}
            <div className="flex-[3] flex items-center justify-center min-h-0">
              <div className="flex flex-col items-center gap-3">
                <CubeViewer3D ref={cubeViewerRef} size={380} />
                <div className="text-center text-sm text-slate-500">
                  {solution.length > 0 && currentStep >= 0
                    ? `${t('app.solutionSteps')}: ${solution[currentStep]?.description || ''}`
                    : teachingLayout === 'learn' && stageMeta
                      ? `${stageMeta.icon} ${t(`stage.${currentStage}` as any)}`
                      : t('app.dragRotate')}
                </div>
                {teachingLayout === 'learn' && stageMeta && solution.length === 0 && (
                  <div
                    className="text-xs px-3 py-1.5 rounded-full text-center animate-pulse"
                    style={{
                      backgroundColor: stageMeta.color + '20',
                      color: stageMeta.color,
                      border: `1px solid ${stageMeta.color}40`,
                    }}
                  >
                    {stageMeta.icon} {t(`stage.${currentStage}` as any)}
                    {stageMeta.order > 1 && ` — ${t('teach.noSolutionLearn')}`}
                  </div>
                )}
              </div>
            </div>

            {/* Teaching Panel (40% height) */}
            <div className="flex-[2] min-h-0">
              <TeachingPanel
                onAnimateMove={(move) =>
                  cubeViewerRef.current?.animateMove(move) ?? Promise.resolve()
                }
                onHighlightMove={(move) => cubeViewerRef.current?.highlightNextMove(move)}
                onClearHighlight={() => cubeViewerRef.current?.clearHighlight()}
                autoPlay={autoPlay}
                voice={{ isSpeaking: false, toggle: toggleVoice }}
              />
            </div>
          </div>
        </div>

        {/* ── Mobile Layout (<lg) ── */}
        <div className="lg:hidden h-full flex flex-col">
          {/* Mobile sub-tab */}
          <div className="flex-shrink-0 flex bg-slate-800 border-b border-slate-700 px-2 py-1.5 gap-1">
            {teachingLayout === 'scan' && (
              <button
                onClick={() => setMobileTab('camera')}
                className={`flex-1 py-1.5 rounded text-xs font-medium transition-all
                  ${mobileTab === 'camera' ? 'bg-slate-700 text-white' : 'text-slate-500'}`}
              >
                📷 Camera
              </button>
            )}
            <button
              onClick={() => setMobileTab('cube')}
              className={`flex-1 py-1.5 rounded text-xs font-medium transition-all
                ${mobileTab === 'cube' ? 'bg-slate-700 text-white' : 'text-slate-500'}`}
            >
              🧊 3D Cube
            </button>
          </div>

          {/* Mobile content */}
          <div className="flex-1 min-h-0 overflow-hidden">
            {mobileTab === 'camera' ? (
              <div className="h-full overflow-y-auto p-3">
                <ScanGuide />
              </div>
            ) : (
              <div className="h-full flex flex-col">
                <div className="flex-shrink-0 flex items-center justify-center p-3">
                  <CubeViewer3D ref={cubeViewerRef} size={Math.min(320, window.innerWidth - 32)} />
                </div>
                <div className="flex-1 min-h-0 px-3 pb-3">
                  <TeachingPanel
                    onAnimateMove={(move) =>
                      cubeViewerRef.current?.animateMove(move) ?? Promise.resolve()
                    }
                    onHighlightMove={(move) => cubeViewerRef.current?.highlightNextMove(move)}
                    onClearHighlight={() => cubeViewerRef.current?.clearHighlight()}
                    autoPlay={autoPlay}
                    voice={{ isSpeaking: false, toggle: toggleVoice }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* ═══ FOOTER ═══ */}
      <footer className="flex-shrink-0 bg-slate-800 border-t border-slate-700 px-3 lg:px-4 py-1.5 lg:py-2">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-[10px] lg:text-xs text-slate-500">
          <div className="flex items-center gap-2 lg:gap-4">
            <span className="hidden sm:inline">Rubik's Coach v1.0</span>
            <span className="hidden sm:inline">|</span>
            <span>
              {solution.length > 0 ? `${t('app.solutionSteps')}: ${solution.length}` : t('app.ready')}
            </span>
            {autoPlay.isPlaying && (
              <span className="text-green-400">{t('app.autoPlaying')} · {autoPlay.speed}x</span>
            )}
            {autoPlay.isPaused && <span className="text-yellow-400">{t('app.paused')}</span>}
          </div>
          <div className="flex items-center gap-2 lg:gap-4">
            <span className="hidden sm:inline">{t('app.dragRotate')}</span>
            <span>{t('app.keyboardHint')}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
