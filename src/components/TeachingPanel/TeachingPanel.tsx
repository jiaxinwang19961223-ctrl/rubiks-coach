import { useCubeStore } from '../../stores/cubeStore';
import { useSolver } from '../../hooks/useSolver';
import { CFOP_STAGES } from '../../utils/cfopSolver';
import StageBadge from './StageBadge';

// ─── 颜色映射 ────────────────────────────────────────────────────

const MOVE_COLORS: Record<string, { bg: string; text: string }> = {
  U: { bg: 'bg-white/15', text: 'text-white' },
  D: { bg: 'bg-yellow-500/20', text: 'text-yellow-300' },
  R: { bg: 'bg-red-500/20', text: 'text-red-300' },
  L: { bg: 'bg-orange-500/20', text: 'text-orange-300' },
  F: { bg: 'bg-green-500/20', text: 'text-green-300' },
  B: { bg: 'bg-blue-500/20', text: 'text-blue-300' },
};

function getMoveColor(move: string) {
  const face = move[0]?.toUpperCase() ?? '';
  return MOVE_COLORS[face] ?? { bg: 'bg-slate-600', text: 'text-slate-300' };
}

// ─── Props ────────────────────────────────────────────────────────

interface TeachingPanelProps {
  onAnimateMove?: (move: string) => Promise<void>;
  onHighlightMove?: (move: string) => void;
  onClearHighlight?: () => void;
  /** Auto-play controls (from useAutoPlay hook) */
  autoPlay?: {
    isPlaying: boolean;
    isPaused: boolean;
    speed: number;
    start: () => void;
    pause: () => void;
    resume: () => void;
    stop: () => void;
    setSpeed: (speed: number) => void;
  };
  /** Voice controls (from useVoiceNarration hook) */
  voice?: {
    isSpeaking: boolean;
    toggle: () => void;
  };
}

// ═══════════════════════════════════════════════════════════════════
// 主组件
// ═══════════════════════════════════════════════════════════════════

export default function TeachingPanel({
  onAnimateMove,
  onHighlightMove,
  onClearHighlight,
  autoPlay,
  voice,
}: TeachingPanelProps) {
  const solution = useCubeStore((s) => s.solution);
  const currentStep = useCubeStore((s) => s.currentSolutionStep);
  const nextStep = useCubeStore((s) => s.nextSolutionStep);
  const prevStep = useCubeStore((s) => s.prevSolutionStep);
  const setCurrentSolutionStep = useCubeStore((s) => s.setCurrentSolutionStep);

  const teachingMode = useCubeStore((s) => s.teachingMode);
  const teachingLayout = useCubeStore((s) => s.teachingLayout);
  const voiceEnabled = useCubeStore((s) => s.voiceEnabled);
  const cfopStageSteps = useCubeStore((s) => s.cfopStageSteps);
  const getCfopProgress = useCubeStore((s) => s.getCfopProgress);

  const { solve, clearSolution, isSolving, error } = useSolver();

  // ── 计算进度 ──
  const progress = solution.length > 0 ? ((currentStep + 1) / solution.length) * 100 : 0;
  const cfopProg = teachingMode === 'cfop' && cfopStageSteps.length === 7
    ? getCfopProgress()
    : null;

  const isCfop = teachingMode === 'cfop' && cfopStageSteps.some(s => s.length > 0);

  // ── 步骤操作 ──
  const handleStepClick = async (i: number) => {
    if (solution[i] && onAnimateMove) {
      onHighlightMove?.(solution[i].move);
      await new Promise((r) => setTimeout(r, 200));
      await onAnimateMove(solution[i].move);
      setCurrentSolutionStep(i);
      onClearHighlight?.();
    } else {
      setCurrentSolutionStep(i);
    }
  };

  const handleNext = async () => {
    if (currentStep >= solution.length - 1) return;
    const nextIdx = currentStep + 1;
    const step = solution[nextIdx];
    if (step && onAnimateMove) {
      onHighlightMove?.(step.move);
      await new Promise((r) => setTimeout(r, 200));
      await onAnimateMove(step.move);
      nextStep();
      onClearHighlight?.();
    } else {
      nextStep();
    }
  };

  const handlePrev = () => {
    onClearHighlight?.();
    prevStep();
  };

  // ── 阶段跳转 ──
  const jumpToStage = async (stageIndex: number) => {
    if (stageIndex < 0 || stageIndex >= 7) return;
    // 找到该阶段第一步的全局索引
    let offset = 0;
    for (let i = 0; i < stageIndex; i++) {
      offset += cfopStageSteps[i]?.length ?? 0;
    }
    if (offset < solution.length) {
      setCurrentSolutionStep(offset - 1); // prev step = before first step of this stage
    }
  };

  const nextStage = () => {
    if (cfopProg && cfopProg.stageIndex < 6) {
      jumpToStage(cfopProg.stageIndex + 1);
    }
  };

  const prevStage = () => {
    if (cfopProg && cfopProg.stageIndex > 0) {
      jumpToStage(cfopProg.stageIndex - 1);
    }
  };

  // ── 从零学习模式的求解 ──
  const handleLearnSolve = async () => {
    await solve('cfop');
  };

  // ── 阶段列表（仅 CFOP 模式） ──
  const renderStageList = () => {
    if (!isCfop) return null;

    return (
      <div className="space-y-1 mb-3">
        {CFOP_STAGES.map((stage, i) => {
          const stageSteps = cfopStageSteps[i] ?? [];
          // 通过比较 cumulative offset 来判断
          let cumBefore = 0;
          for (let j = 0; j < i; j++) cumBefore += cfopStageSteps[j]?.length ?? 0;
          const isCurrent = i === (cfopProg?.stageIndex ?? -1);
          const done = currentStep >= 0 && cumBefore + stageSteps.length <= currentStep + 1 && stageSteps.length > 0;

          return (
            <button
              key={stage.id}
              onClick={() => jumpToStage(i)}
              className={`w-full text-left px-2 py-1.5 rounded-lg flex items-center gap-2
                         transition-all duration-200 text-xs
                ${isCurrent
                  ? 'bg-blue-600/20 border border-blue-500/30 text-white'
                  : done
                    ? 'bg-green-900/15 border border-green-700/20 text-green-300'
                    : 'hover:bg-slate-700/50 text-slate-500'
                }`}
            >
              <span className="w-4 text-center">
                {done ? '✅' : isCurrent ? '▶️' : stage.icon}
              </span>
              <span className="flex-1">{stage.shortLabel}</span>
              {stageSteps.length > 0 && (
                <span className="text-[10px] opacity-60">{stageSteps.length}步</span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  // ── 步骤列表渲染 ──
  const renderStepList = () => {
    if (solution.length === 0) {
      return (
        <div className="text-slate-500 text-sm text-center py-8">
          {isSolving
            ? '正在计算解法...'
            : teachingLayout === 'learn'
              ? '点击「CFOP 求解」开始分步教学'
              : '扫描魔方或手动输入后点击「求解魔方」'}
        </div>
      );
    }

    // CFOP 模式：阶段分组
    if (isCfop) {
      let cumulativeIdx = 0;
      return (
        <div className="space-y-2">
          {cfopStageSteps.map((stageSteps, si) => {
            if (stageSteps.length === 0) return null;
            const meta = CFOP_STAGES[si];
            const stageStart = cumulativeIdx;
            cumulativeIdx += stageSteps.length;
            const stageEnd = cumulativeIdx - 1;

            // 判断阶段状态
            const allDone = currentStep >= stageEnd;
            const someDone = currentStep >= stageStart;

            return (
              <div key={si}>
                {/* 阶段标题 */}
                <div
                  className={`flex items-center gap-2 px-2 py-1 rounded text-xs font-medium mb-1
                    ${allDone
                      ? 'text-green-400'
                      : someDone
                        ? 'text-blue-400'
                        : 'text-slate-500'
                    }`}
                  style={{
                    backgroundColor: allDone ? `${meta.color}15` : someDone ? `${meta.color}10` : 'transparent',
                  }}
                >
                  <span>{allDone ? '✅' : someDone ? '▶️' : meta.icon}</span>
                  <span>{meta.shortLabel}</span>
                  <span className="opacity-60">
                    ({stageSteps.length} 步)
                  </span>
                </div>

                {/* 阶段内步骤 */}
                <div className="space-y-0.5 ml-3">
                  {stageSteps.map((step, siLocal) => {
                    const globalIdx = stageStart + siLocal;
                    const colors = getMoveColor(step.move);
                    const isCurrent = globalIdx === currentStep;
                    const isPast = globalIdx < currentStep;

                    return (
                      <div
                        key={globalIdx}
                        onClick={() => handleStepClick(globalIdx)}
                        onMouseEnter={() => {
                          if (globalIdx > currentStep) onHighlightMove?.(step.move);
                        }}
                        onMouseLeave={() => {
                          if (globalIdx > currentStep) onClearHighlight?.();
                        }}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded cursor-pointer
                                   transition-all duration-150 text-xs
                          ${isCurrent
                            ? 'bg-blue-600/25 border border-blue-500/40 text-white'
                            : isPast
                              ? 'text-green-400/80 hover:bg-slate-700/30'
                              : 'text-slate-400 hover:bg-slate-700/30'
                          }`}
                      >
                        <span className={`px-1.5 py-0.5 rounded font-mono font-bold text-[11px] ${colors.bg} ${colors.text}`}>
                          {step.move}
                        </span>
                        <span className="flex-1 truncate">{step.description}</span>
                        {isPast && <span className="text-green-400 text-[10px]">✓</span>}
                        {isCurrent && (
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    // Full 模式：平铺列表
    return (
      <div className="space-y-0.5">
        {solution.map((step, i) => {
          const colors = getMoveColor(step.move);
          const isCurrent = i === currentStep;
          const isPast = i < currentStep;

          return (
            <div
              key={i}
              onClick={() => handleStepClick(i)}
              onMouseEnter={() => {
                if (i > currentStep) onHighlightMove?.(step.move);
              }}
              onMouseLeave={() => {
                if (i > currentStep) onClearHighlight?.();
              }}
              className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer
                         transition-all duration-150 text-xs
                ${isCurrent
                  ? 'bg-blue-600/25 border border-blue-500/40 text-white'
                  : isPast
                    ? 'text-green-400/80 hover:bg-slate-700/30'
                    : 'text-slate-400 hover:bg-slate-700/30'
                }`}
            >
              <span className={`px-1.5 py-0.5 rounded font-mono font-bold text-[11px] ${colors.bg} ${colors.text}`}>
                {step.move}
              </span>
              <span className="flex-1 truncate">{step.description}</span>
              {isPast && <span className="text-green-400 text-[10px]">✓</span>}
            </div>
          );
        })}
      </div>
    );
  };

  // ═══════════════════════════════════════════════════════════════
  // 渲染
  // ═══════════════════════════════════════════════════════════════

  return (
    <div className="bg-slate-800 rounded-xl border border-slate-700 p-5 flex flex-col h-full">
      <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
        <span>📖</span> 教学面板
      </h2>

      {/* ── 操作按钮 ── */}
      <div className="flex gap-2 mb-3">
        {teachingLayout === 'learn' ? (
          <button
            onClick={handleLearnSolve}
            disabled={isSolving}
            className="flex-1 px-4 py-2.5 bg-purple-600 hover:bg-purple-500
                       disabled:bg-slate-600 disabled:cursor-not-allowed
                       text-white rounded-lg font-medium text-sm
                       transition-colors duration-200"
          >
            {isSolving ? (
              <span className="flex items-center justify-center gap-2">
                <span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" />
                求解中...
              </span>
            ) : (
              '🧩 CFOP 求解'
            )}
          </button>
        ) : (
          <button
            onClick={() => solve('full')}
            disabled={isSolving}
            className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-500
                       disabled:bg-slate-600 disabled:cursor-not-allowed
                       text-white rounded-lg font-medium text-sm
                       transition-colors duration-200"
          >
            {isSolving ? (
              <span className="flex items-center justify-center gap-2">
                <span className="animate-spin inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full" />
                求解中...
              </span>
            ) : (
              '🧩 求解魔方'
            )}
          </button>
        )}

        {solution.length > 0 && (
          <button
            onClick={() => {
              clearSolution();
              autoPlay?.stop();
              onClearHighlight?.();
            }}
            className="px-3 py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-300
                       rounded-lg text-sm transition-colors duration-200"
          >
            清除
          </button>
        )}
      </div>

      {/* ── 错误提示 ── */}
      {error && (
        <div className="mb-3 p-3 bg-red-900/40 border border-red-700/50 rounded-lg text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* ── CFOP 阶段徽章 ── */}
      {isCfop && cfopProg && (
        <div className="mb-3">
          <StageBadge
            stageIndex={cfopProg.stageIndex}
            completed={cfopProg.completedStages >= 7}
            isCurrent={true}
          />
        </div>
      )}

      {/* ── 进度条 ── */}
      {solution.length > 0 && (
        <div className="mb-3">
          {isCfop && cfopProg ? (
            <>
              {/* 阶段进度 */}
              <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                <span>
                  阶段 {cfopProg.completedStages + 1}/7 · 步骤 {cfopProg.completedSteps}/{cfopProg.stageStepTotal}
                </span>
                <span>共 {cfopProg.totalSteps} 步</span>
              </div>
              <div className="h-2 bg-slate-700 rounded-full overflow-hidden mb-1.5">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-green-500 rounded-full transition-all duration-300"
                  style={{ width: `${(cfopProg.completedStages / 7) * 100}%` }}
                />
              </div>
              {/* 阶段指示条 */}
              <div className="flex gap-0.5">
                {CFOP_STAGES.map((_, i) => {
                  const done = i < cfopProg.completedStages ||
                    (i === cfopProg.completedStages && cfopProg.completedSteps > 0);
                  const current = i === cfopProg.stageIndex;
                  return (
                    <div
                      key={i}
                      className={`flex-1 h-1 rounded-full transition-all duration-300
                        ${done ? 'bg-green-500' : current ? 'bg-blue-400' : 'bg-slate-600'}
                      `}
                    />
                  );
                })}
              </div>
            </>
          ) : (
            <>
              <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                <span>步骤 {currentStep + 1} / {solution.length}</span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-green-500 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </>
          )}
        </div>
      )}

      {/* ── 自动播放 & 语音 ── */}
      {solution.length > 0 && autoPlay && (
        <div className="mb-3 space-y-2">
          {/* 播放控制 */}
          <div className="flex items-center gap-1.5">
            {!autoPlay.isPlaying && !autoPlay.isPaused ? (
              <button
                onClick={autoPlay.start}
                className="px-3 py-1.5 bg-green-600 hover:bg-green-500 text-white
                           rounded-lg text-xs font-medium transition-colors"
              >
                ▶ 自动播放
              </button>
            ) : autoPlay.isPaused ? (
              <button
                onClick={autoPlay.resume}
                className="px-3 py-1.5 bg-yellow-600 hover:bg-yellow-500 text-white
                           rounded-lg text-xs font-medium transition-colors"
              >
                ▶ 继续
              </button>
            ) : (
              <button
                onClick={autoPlay.pause}
                className="px-3 py-1.5 bg-yellow-600 hover:bg-yellow-500 text-white
                           rounded-lg text-xs font-medium transition-colors"
              >
                ⏸ 暂停
              </button>
            )}
            <button
              onClick={autoPlay.stop}
              className="px-2 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300
                         rounded-lg text-xs transition-colors"
            >
              ⏹
            </button>

            {/* 速度选择 */}
            <div className="ml-auto flex gap-0.5 bg-slate-700 rounded-lg p-0.5">
              {[0.5, 1, 2].map((s) => (
                <button
                  key={s}
                  onClick={() => autoPlay.setSpeed(s)}
                  className={`px-2 py-1 rounded text-[10px] font-bold transition-all
                    ${autoPlay.speed === s
                      ? 'bg-slate-500 text-white'
                      : 'text-slate-400 hover:text-white'
                    }`}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>

          {/* 语音开关 */}
          {voice && (
            <button
              onClick={voice.toggle}
              className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors
                ${voiceEnabled
                  ? 'bg-blue-600/20 text-blue-300'
                  : 'bg-slate-700 text-slate-500'
                }`}
            >
              {voiceEnabled ? '🔊 语音开' : '🔇 语音关'}
              {voice.isSpeaking && voiceEnabled && (
                <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
              )}
            </button>
          )}
        </div>
      )}

      {/* ── 阶段列表（CFOP 模式快捷导航） ── */}
      {renderStageList()}

      {/* ── 步骤控制 ── */}
      {solution.length > 0 && (
        <div className="flex gap-2 mb-3">
          <button
            onClick={handlePrev}
            disabled={currentStep < 0}
            className="flex-1 px-3 py-2 bg-slate-700 hover:bg-slate-600
                       disabled:bg-slate-800 disabled:cursor-not-allowed
                       text-white rounded-lg text-xs transition-colors"
          >
            ⬅ 上一步
          </button>
          <button
            onClick={handleNext}
            disabled={currentStep >= solution.length - 1}
            className="flex-1 px-3 py-2 bg-slate-700 hover:bg-slate-600
                       disabled:bg-slate-800 disabled:cursor-not-allowed
                       text-white rounded-lg text-xs transition-colors"
          >
            下一步 ➡
          </button>
        </div>
      )}

      {/* ── 阶段跳转（CFOP 模式） ── */}
      {isCfop && solution.length > 0 && (
        <div className="flex gap-2 mb-3">
          <button
            onClick={prevStage}
            disabled={(cfopProg?.stageIndex ?? 0) <= 0}
            className="flex-1 px-3 py-1.5 bg-purple-700/40 hover:bg-purple-700/60
                       disabled:bg-slate-800 disabled:cursor-not-allowed
                       text-purple-200 rounded-lg text-xs transition-colors"
          >
            ← 上一阶段
          </button>
          <button
            onClick={nextStage}
            disabled={(cfopProg?.stageIndex ?? 0) >= 6}
            className="flex-1 px-3 py-1.5 bg-purple-700/40 hover:bg-purple-700/60
                       disabled:bg-slate-800 disabled:cursor-not-allowed
                       text-purple-200 rounded-lg text-xs transition-colors"
          >
            下一阶段 →
          </button>
        </div>
      )}

      {/* ── 步骤列表 ── */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {renderStepList()}
      </div>

      {/* ── 键盘提示 ── */}
      {solution.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-700 text-xs text-slate-500">
          提示：← → 切换步骤 · 悬停高亮 · 点击跳转
        </div>
      )}
    </div>
  );
}
