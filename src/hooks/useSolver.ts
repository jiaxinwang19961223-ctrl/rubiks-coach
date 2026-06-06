import { useState, useCallback } from 'react';
import { useCubeStore } from '../stores/cubeStore';
import { solveCube, formatSolution, getMoveDescription } from '../utils/kociemba';
import { solveWithKociemba } from '../utils/solverAdapter';
import { segmentIntoStages } from '../utils/cfopSolver';

export function useSolver() {
  const [isSolving, setIsSolving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cubeState = useCubeStore((s) => s.cubeState);
  const setSolution = useCubeStore((s) => s.setSolution);
  const setCfopStageSteps = useCubeStore((s) => s.setCfopStageSteps);
  const setTeachingMode = useCubeStore((s) => s.setTeachingMode);

  /** 通用求解（fallback 到本地求解器） */
  const solve = useCallback(async (mode: 'full' | 'cfop' = 'full') => {
    setIsSolving(true);
    setError(null);

    try {
      // 尝试 cubing.js Kociemba 求解器
      let moves: string[];
      const result = await solveWithKociemba(cubeState);

      if (result.success) {
        moves = result.moves;
      } else {
        // 回退到本地求解器
        const fallback = solveCube(cubeState);
        if (fallback.success) {
          moves = fallback.solution;
        } else {
          setError(fallback.error || '求解失败');
          setIsSolving(false);
          return;
        }
      }

      // 格式化步骤
      const formatted = formatSolution(moves);

      if (mode === 'cfop') {
        // CFOP 模式：分段
        const segmented = segmentIntoStages(cubeState, moves);
        setCfopStageSteps(segmented.stages);
        setSolution(segmented.flatSteps);
        setTeachingMode('cfop');
      } else {
        // Full 模式：平铺
        setCfopStageSteps([[], [], [], [], [], [], []]);
        setSolution(formatted);
        setTeachingMode('full');
      }
    } catch (err) {
      setError(`求解出错: ${err instanceof Error ? err.message : String(err)}`);
      setSolution([]);
    } finally {
      setIsSolving(false);
    }
  }, [cubeState, setSolution, setCfopStageSteps, setTeachingMode]);

  const clearSolution = useCallback(() => {
    setSolution([]);
    setCfopStageSteps([[], [], [], [], [], [], []]);
    setError(null);
    setTeachingMode('full');
  }, [setSolution, setCfopStageSteps, setTeachingMode]);

  return {
    solve,
    clearSolution,
    isSolving,
    error,
  };
}

export { getMoveDescription };
