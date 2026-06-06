/**
 * CFOP 七阶段求解器。
 *
 * 将 Kociemba 求解结果按 CFOP 阶段分割：
 *   1. 底层十字 (White Cross)
 *   2. 第一层角块 (First Layer Corners)
 *   3. 第二层棱块 (Second Layer Edges)
 *   4. 顶层十字 (OLL Cross)
 *   5. 顶层角块朝向 (OLL Corners)
 *   6. 顶层角块位置 (PLL Corners)
 *   7. 顶层棱块位置 (PLL Edges)
 *
 * 核心算法：对解法逐步模拟，当某阶段完成时记录边界。
 */

import type { CubeState, FaceName, SolutionStep } from '../stores/cubeStore';
import { applyMoves } from '../stores/cubeStore';
import { getMoveDescription } from './kociemba';

// ─── 类型 ─────────────────────────────────────────────────────────

export const CFOP_STAGE_IDS = [
  'white-cross',
  'first-layer-corners',
  'second-layer-edges',
  'oll-cross',
  'oll-corners',
  'pll-corners',
  'pll-edges',
] as const;

export type CfopStageId = typeof CFOP_STAGE_IDS[number];

export interface CfopStageMeta {
  id: CfopStageId;
  order: number;       // 1-7
  label: string;       // 中文名称
  shortLabel: string;  // 中文短名
  description: string;
  color: string;       // 徽章颜色
  icon: string;        // emoji
}

export const CFOP_STAGES: CfopStageMeta[] = [
  {
    id: 'white-cross', order: 1,
    label: '底层十字', shortLabel: '十字',
    description: '完成底层白色十字，棱块颜色与侧面中心对齐',
    color: '#009B48', icon: '✝',
  },
  {
    id: 'first-layer-corners', order: 2,
    label: '第一层角块', shortLabel: '角块',
    description: '完成底层四个角块，白色面全部朝下',
    color: '#0046AD', icon: '⛶',
  },
  {
    id: 'second-layer-edges', order: 3,
    label: '第二层棱块', shortLabel: '中层',
    description: '完成中层四个棱块，对齐侧面中心颜色',
    color: '#FF5800', icon: '≡',
  },
  {
    id: 'oll-cross', order: 4,
    label: '顶层十字', shortLabel: 'OLL十字',
    description: '完成顶层黄色十字（OLL 第一阶段）',
    color: '#FFD500', icon: '✦',
  },
  {
    id: 'oll-corners', order: 5,
    label: '顶层角块朝向', shortLabel: 'OLL角块',
    description: '使顶面全部变为黄色（OLL 第二阶段）',
    color: '#B71234', icon: '◉',
  },
  {
    id: 'pll-corners', order: 6,
    label: '顶层角块位置', shortLabel: 'PLL角块',
    description: '调整顶层四个角块到正确位置（PLL 第一阶段）',
    color: '#FFFFFF', icon: '⊞',
  },
  {
    id: 'pll-edges', order: 7,
    label: '顶层棱块位置', shortLabel: 'PLL棱块',
    description: '调整顶层四个棱块到正确位置，完成还原（PLL 第二阶段）',
    color: '#8899BB', icon: '⊠',
  },
];

// ─── 阶段检测 ─────────────────────────────────────────────────────

/**
 * 检测当前魔方处于哪个 CFOP 阶段。
 * 返回第一个未完成的阶段（1-7），或 0 表示已还原 / 检测不到。
 */
export function detectCurrentStage(cube: CubeState): CfopStageId | null {
  for (const stage of CFOP_STAGES) {
    if (!isStageComplete(cube, stage.id)) {
      return stage.id;
    }
  }
  return null; // 全部完成（已还原）
}

/** 检查指定阶段是否已完成 */
export function isStageComplete(cube: CubeState, stageId: CfopStageId): boolean {
  switch (stageId) {
    case 'white-cross': return isWhiteCrossComplete(cube);
    case 'first-layer-corners': return isFirstLayerComplete(cube);
    case 'second-layer-edges': return isSecondLayerComplete(cube);
    case 'oll-cross': return isOllCrossComplete(cube);
    case 'oll-corners': return isOllCornersComplete(cube);
    case 'pll-corners': return isPllCornersComplete(cube);
    case 'pll-edges': return isAllFacesSolved(cube);
  }
}

// ── 阶段 1：底层白色十字 ──

function isWhiteCrossComplete(cube: CubeState): boolean {
  // D 面中心 = 白色，D[1,3,5,7] = 白色
  const D = cube.D;
  if (D[4] !== 'W') return false;
  if (D[1] !== 'W' || D[3] !== 'W' || D[5] !== 'W' || D[7] !== 'W') return false;

  // 侧面底部中心颜色对齐
  // D面十字的四个棱块颜色必须与侧面中心匹配
  // D[1]（上边）= 背面底部中心 → B 面中心
  // D[3]（左边）= 左面底部中心 → L 面中心
  // D[5]（右边）= 右面底部中心 → R 面中心
  // D[7]（下边）= 前面底部中心 → F 面中心
  // 但我们需要检查侧面顶部中心颜色是否匹配...
  // 简化检查：四个侧面底行中心颜色与各面中心相同
  if (cube.F[7] !== cube.F[4]) return false;
  if (cube.R[7] !== cube.R[4]) return false;
  if (cube.B[7] !== cube.B[4]) return false;
  if (cube.L[7] !== cube.L[4]) return false;

  return true;
}

// ── 阶段 2：第一层角块 ──

function isFirstLayerComplete(cube: CubeState): boolean {
  // D 面完成 = 十字 + 四个角块都是白色
  if (!isWhiteCrossComplete(cube)) return false;

  // D 面所有 9 个贴纸都是白色
  const D = cube.D;
  for (let i = 0; i < 9; i++) {
    if (D[i] !== 'W') return false;
  }

  // 四个侧面的底行颜色对齐
  if (cube.F[6] !== cube.F[4] || cube.F[7] !== cube.F[4] || cube.F[8] !== cube.F[4]) return false;
  if (cube.R[6] !== cube.R[4] || cube.R[7] !== cube.R[4] || cube.R[8] !== cube.R[4]) return false;
  if (cube.B[6] !== cube.B[4] || cube.B[7] !== cube.B[4] || cube.B[8] !== cube.B[4]) return false;
  if (cube.L[6] !== cube.L[4] || cube.L[7] !== cube.L[4] || cube.L[8] !== cube.L[4]) return false;

  return true;
}

// ── 阶段 3：第二层棱块 ──

function isSecondLayerComplete(cube: CubeState): boolean {
  if (!isFirstLayerComplete(cube)) return false;

  // 四个侧面中层（索引 3,5）颜色与中心相同
  const faces: FaceName[] = ['F', 'R', 'B', 'L'];
  for (const f of faces) {
    const center = cube[f][4];
    if (cube[f][3] !== center || cube[f][5] !== center) return false;
  }

  return true;
}

// ── 阶段 4：顶层十字（OLL Cross） ──

function isOllCrossComplete(cube: CubeState): boolean {
  if (!isSecondLayerComplete(cube)) return false;

  // U 面中心为黄色，U[1,3,5,7] 为黄色
  const U = cube.U;
  return U[1] === 'Y' && U[3] === 'Y' && U[5] === 'Y' && U[7] === 'Y';
}

// ── 阶段 5：顶层角块朝向（OLL Corners） ──

function isOllCornersComplete(cube: CubeState): boolean {
  if (!isOllCrossComplete(cube)) return false;

  // U 面全部为黄色
  const U = cube.U;
  for (let i = 0; i < 9; i++) {
    if (U[i] !== 'Y') return false;
  }

  return true;
}

// ── 阶段 6：顶层角块位置（PLL Corners） ──

function isPllCornersComplete(cube: CubeState): boolean {
  if (!isOllCornersComplete(cube)) return false;

  // 检查顶层四个角块的侧面颜色是否与各自面中心匹配
  // U[0] 角块：属于 UFL → 检查 L[2] == L[4] && B[6] == B[4]
  // U[2] 角块：属于 UBR → 检查 B[2] == B[4] && R[0] == R[4]
  // U[6] 角块：属于 UFL → 检查 F[2] == F[4] && L[6] == L[4]
  // U[8] 角块：属于 UFR → 检查 R[2] == R[4] && F[0] == F[4]

  // 使用角块相邻侧面的颜色来验证
  const cornersMatch =
    cube.L[2] === cube.L[4] && // U[0] → L 面
    cube.R[0] === cube.R[4] && // U[2] → R 面
    cube.F[0] === cube.F[4] && // U[8] → F 面
    cube.F[2] === cube.F[4];    // U[6] → F 面

  return cornersMatch;
}

// ── 阶段 7：顶层棱块位置 & 全部还原 ──

function isAllFacesSolved(cube: CubeState): boolean {
  if (!isPllCornersComplete(cube)) return false;

  // 每个面都是纯色（9 个相同贴纸，以中心为准）
  const faces: FaceName[] = ['U', 'D', 'F', 'B', 'L', 'R'];
  for (const f of faces) {
    const center = cube[f][4];
    for (let i = 0; i < 9; i++) {
      if (cube[f][i] !== center) return false;
    }
  }
  return true;
}

// ─── 解法分段 ─────────────────────────────────────────────────────

export interface SegmentedSolution {
  /** 7 个阶段，每个阶段是一个步骤数组（可能为空） */
  stages: SolutionStep[][];
  /** 平铺的步骤列表（每步带 stage 标注） */
  flatSteps: SolutionStep[];
  /** 总步数 */
  totalMoves: number;
}

/**
 * 将 Kociemba 求解结果按 CFOP 阶段分段。
 *
 * 算法：逐步模拟解法，在每个阶段完成时记录其结束位置。
 */
export function segmentIntoStages(
  initialState: CubeState,
  allMoves: string[],
): SegmentedSolution {
  const stages: SolutionStep[][] = [[], [], [], [], [], [], []];
  const flatSteps: SolutionStep[] = [];
  const stageIds = CFOP_STAGE_IDS;

  let state = structuredClone(initialState);
  let stageIndex = 0;
  let solvedInStage: SolutionStep[] = [];

  for (const move of allMoves) {
    if (!move.trim()) continue;

    // 应用这一步
    state = applyMoves(state, [move]);

    const step: SolutionStep = {
      move: move.trim(),
      description: getMoveDescription(move.trim()),
      stageId: stageIds[stageIndex],
      stageOrder: stageIndex + 1,
      stageStepIndex: solvedInStage.length,
      stageTotalSteps: 0, // 稍后回填
    };

    solvedInStage.push(step);
    flatSteps.push(step);

    // 检查当前阶段是否完成
    if (stageIndex < 6 && isStageComplete(state, stageIds[stageIndex])) {
      // 回填 stageTotalSteps
      for (const s of solvedInStage) {
        s.stageTotalSteps = solvedInStage.length;
      }
      stages[stageIndex] = solvedInStage;
      solvedInStage = [];
      stageIndex++;

      if (stageIndex >= 7) break;
    }
  }

  // 剩余步骤归入最后一个阶段
  if (solvedInStage.length > 0 && stageIndex < 7) {
    for (const s of solvedInStage) {
      s.stageTotalSteps = solvedInStage.length;
    }
    stages[stageIndex] = solvedInStage;
  }

  return {
    stages,
    flatSteps,
    totalMoves: allMoves.length,
  };
}
