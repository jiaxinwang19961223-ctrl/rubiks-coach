import { useRef, useCallback, useEffect } from 'react';
import { useCubeStore } from '../stores/cubeStore';

// ─── 类型 ─────────────────────────────────────────────────────────

export interface AutoPlayOptions {
  onBeforeStep?: (stepIndex: number) => Promise<void> | void;
  onAfterStep?: (stepIndex: number) => Promise<void> | void;
  onStageChange?: (stageIndex: number) => void;
  onComplete?: () => void;
  animateMove: (move: string) => Promise<void>;
  speakFn?: (text: string) => Promise<void>;
}

export interface AutoPlayHandle {
  isPlaying: boolean;
  isPaused: boolean;
  speed: number;
  start: () => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  setSpeed: (speed: number) => void;
}

// ─── Hook ─────────────────────────────────────────────────────────

export function useAutoPlay(options: AutoPlayOptions): AutoPlayHandle {
  const stateRef = useRef<'idle' | 'playing' | 'paused'>('idle');
  const stoppedRef = useRef(false);
  const speedRef = useRef(1);

  // 读取 store 状态
  const autoPlayState = useCubeStore((s) => s.autoPlayState);
  const autoPlaySpeed = useCubeStore((s) => s.autoPlaySpeed);
  const setAutoPlayState = useCubeStore((s) => s.setAutoPlayState);
  const setAutoPlaySpeed = useCubeStore((s) => s.setAutoPlaySpeed);

  // 同步 speed
  useEffect(() => {
    speedRef.current = autoPlaySpeed;
  }, [autoPlaySpeed]);

  // ── 播放循环 ──
  const playLoop = useCallback(async () => {
    while (stateRef.current === 'playing') {
      const store = useCubeStore.getState();
      const nextIdx = store.currentSolutionStep + 1;
      const solution = store.solution;

      // 检查是否完成
      if (nextIdx >= solution.length) {
        setAutoPlayState('idle');
        options.onComplete?.();
        return;
      }

      const step = solution[nextIdx];
      if (!step) {
        setAutoPlayState('idle');
        return;
      }

      // 1) 步骤前回调
      await options.onBeforeStep?.(nextIdx);

      // 2) 动画
      await options.animateMove(step.move);

      // 检查中途是否被停止
      if (stateRef.current !== 'playing') return;

      // 3) 前进步骤
      store.nextSolutionStep();

      // 4) 检查阶段变化
      if (step.stageOrder !== undefined) {
        const prevStageIdx = store.cfopCurrentStageIndex;
        const newStageIdx = (step.stageOrder ?? prevStageIdx + 1) - 1;
        if (newStageIdx !== prevStageIdx && newStageIdx >= 0) {
          store.setCfopCurrentStageIndex(newStageIdx);
          options.onStageChange?.(newStageIdx);
        }
      }

      // 5) 语音
      if (store.voiceEnabled && options.speakFn) {
        await options.speakFn(step.description);
      }

      // 检查中途是否被停止
      if (stateRef.current !== 'playing') return;

      // 6) 步骤后暂停
      const pauseMs = 800 / speedRef.current;
      await delay(pauseMs);

      // 7) 步骤后回调
      await options.onAfterStep?.(nextIdx);
    }
  }, [options, setAutoPlayState]);

  // ── 控制方法 ──
  const start = useCallback(() => {
    stateRef.current = 'playing';
    stoppedRef.current = false;
    setAutoPlayState('playing');
    playLoop();
  }, [playLoop, setAutoPlayState]);

  const pause = useCallback(() => {
    stateRef.current = 'paused';
    setAutoPlayState('paused');
  }, [setAutoPlayState]);

  const resume = useCallback(() => {
    stateRef.current = 'playing';
    setAutoPlayState('playing');
    playLoop();
  }, [playLoop, setAutoPlayState]);

  const stop = useCallback(() => {
    stateRef.current = 'idle';
    stoppedRef.current = true;
    setAutoPlayState('idle');
  }, [setAutoPlayState]);

  const setSpeed = useCallback((speed: number) => {
    speedRef.current = speed;
    setAutoPlaySpeed(speed);
  }, [setAutoPlaySpeed]);

  // 响应 store 中的 autoPlayState 变化（外部触发）
  useEffect(() => {
    if (autoPlayState === 'playing' && stateRef.current !== 'playing') {
      stateRef.current = 'playing';
      playLoop();
    } else if (autoPlayState === 'paused' && stateRef.current === 'playing') {
      stateRef.current = 'paused';
    } else if (autoPlayState === 'idle' && stateRef.current !== 'idle') {
      stateRef.current = 'idle';
    }
  }, [autoPlayState, playLoop]);

  return {
    isPlaying: stateRef.current === 'playing',
    isPaused: stateRef.current === 'paused',
    speed: autoPlaySpeed,
    start,
    pause,
    resume,
    stop,
    setSpeed,
  };
}

// ─── 工具 ─────────────────────────────────────────────────────────

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
