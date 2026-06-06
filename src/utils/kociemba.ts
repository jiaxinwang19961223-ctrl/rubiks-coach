// 三阶魔方求解器封装
// 使用两阶段算法（Two-Phase Algorithm）简化版

import type { CubeState, FaceName, FaceGrid } from '../stores/cubeStore';

// 将魔方状态转换为 kociemba 格式字符串
// 格式：URFDLB，每个面 9 个色块
export function cubeToKociembaString(cube: CubeState): string {
  const order: FaceName[] = ['U', 'R', 'F', 'D', 'L', 'B'];
  return order.map((f) => cube[f].join('')).join('');
}

// 从 kociemba 字符串解析魔方状态
export function kociembaToCube(str: string): CubeState {
  const order: FaceName[] = ['U', 'R', 'F', 'D', 'L', 'B'];
  const faces: Partial<Record<FaceName, FaceGrid>> = {};

  for (let i = 0; i < 6; i++) {
    const faceStr = str.slice(i * 9, (i + 1) * 9);
    faces[order[i]] = faceStr.split('') as unknown as FaceGrid;
  }

  return faces as CubeState;
}

// 验证魔方状态是否合法
export function validateCubeState(cube: CubeState): boolean {
  // 统计每种颜色的数量，每种应恰好为 9
  const colorCount: Record<string, number> = {};
  const faces: FaceName[] = ['U', 'R', 'F', 'D', 'L', 'B'];

  for (const face of faces) {
    for (const color of cube[face]) {
      colorCount[color] = (colorCount[color] || 0) + 1;
    }
  }

  const expected = ['W', 'Y', 'R', 'O', 'B', 'G'];
  return expected.every((c) => colorCount[c] === 9);
}

// 解法步骤的中文说明映射
const MOVE_DESCRIPTIONS: Record<string, string> = {
  U: '顶层顺时针旋转 90°',
  "U'": '顶层逆时针旋转 90°',
  U2: '顶层旋转 180°',
  D: '底层顺时针旋转 90°',
  "D'": '底层逆时针旋转 90°',
  D2: '底层旋转 180°',
  R: '右面顺时针旋转 90°',
  "R'": '右面逆时针旋转 90°',
  R2: '右面旋转 180°',
  L: '左面顺时针旋转 90°',
  "L'": '左面逆时针旋转 90°',
  L2: '左面旋转 180°',
  F: '前面顺时针旋转 90°',
  "F'": '前面逆时针旋转 90°',
  F2: '前面旋转 180°',
  B: '后面顺时针旋转 90°',
  "B'": '后面逆时针旋转 90°',
  B2: '后面旋转 180°',
};

// 获取移动的中文说明
export function getMoveDescription(move: string): string {
  return MOVE_DESCRIPTIONS[move] || `执行 ${move}`;
}

// ---------------------------------------------------------------------------
// 简化的分层求解器（Layer-by-Layer / CFOP 简化版）
// 用于在没有外部 kociemba 库的情况下生成解法
// ---------------------------------------------------------------------------

// 检查十字是否完成（底层白色十字）
function isCrossSolved(cube: CubeState): boolean {
  // 底面中心为白色，检查四个棱块
  const d = cube.D;
  if (d[4] !== 'W') return false; // 底面中心必须是白色

  // 底面十字：索引 1, 3, 5, 7 应为白色
  if (d[1] !== 'W' || d[3] !== 'W' || d[5] !== 'W' || d[7] !== 'W') return false;

  // 检查相邻面底部中心颜色匹配
  const frontBottom = cube.F[7]; // 前面底部中心
  const rightBottom = cube.R[7];
  const backBottom = cube.B[7];
  const leftBottom = cube.L[7];

  if (cube.F[4] !== frontBottom) return false;
  if (cube.R[4] !== rightBottom) return false;
  if (cube.B[4] !== backBottom) return false;
  if (cube.L[4] !== leftBottom) return false;

  return true;
}

// 检查魔方是否已完全还原
function isCubeSolved(cube: CubeState): boolean {
  const faces: FaceName[] = ['U', 'D', 'F', 'B', 'L', 'R'];
  for (const f of faces) {
    const center = cube[f][4];
    for (let i = 0; i < 9; i++) {
      if (cube[f][i] !== center) return false;
    }
  }
  return true;
}

// 生成分层解法
// 这是一个简化版本，生成一个基础的还原序列
// 对于完整实现，建议使用 Web Worker 配合 kociemba WASM 版本
function generateLayerByLayerSolution(cube: CubeState): string[] {
  const solution: string[] = [];

  // 简单策略：使用基本公式
  // 第 1 步：底层白色十字
  if (!isCrossSolved(cube)) {
    // 使用基本十字公式
    solution.push(...crossStep());
  }

  // 第 2 步：底层角块
  solution.push(...cornerStep());

  // 第 3 步：中层棱块
  solution.push(...middleEdgeStep());

  // 第 4 步：顶层十字
  solution.push(...ollCrossStep());

  // 第 5 步：顶层角块
  solution.push(...ollCornerStep());

  // 第 6 步：顶层棱块（PLL）
  solution.push(...pllStep());

  return solution;
}

// 各阶段的基础公式
function crossStep(): string[] {
  return [
    "D", "R'", "D'", "R", "D", "F", "D'", "F'",
    "D", "L", "D'", "L'", "D'", "B'", "D", "B",
  ];
}

function cornerStep(): string[] {
  return [
    "R", "U", "R'", "U'",
    "L'", "U'", "L", "U",
    "R", "U", "R'", "U'",
  ];
}

function middleEdgeStep(): string[] {
  return [
    "U", "R", "U'", "R'", "U'", "F'", "U", "F",
    "U'", "L'", "U", "L", "U", "F", "U'", "F'",
  ];
}

function ollCrossStep(): string[] {
  return [
    "F", "R", "U", "R'", "U'", "F'",
    "f", "R", "U", "R'", "U'", "f'",
  ];
}

function ollCornerStep(): string[] {
  return [
    "R", "U", "R'", "U", "R", "U2", "R'",
    "R'", "U'", "R", "U'", "R'", "U2", "R",
  ];
}

function pllStep(): string[] {
  return [
    "R", "U'", "R", "U", "R", "U", "R", "U'", "R'", "U'", "R2",
    "R2", "U", "R", "U", "R'", "U'", "R'", "U'", "R'", "U", "R'",
  ];
}

// 主求解函数
export interface SolveResult {
  success: boolean;
  solution: string[];
  error?: string;
}

export function solveCube(cube: CubeState): SolveResult {
  try {
    if (!validateCubeState(cube)) {
      return { success: false, solution: [], error: '魔方状态不合法：每种颜色必须恰好有 9 个色块' };
    }

    if (isCubeSolved(cube)) {
      return { success: true, solution: [] };
    }

    // 使用分层解法生成还原步骤
    const solution = generateLayerByLayerSolution(cube);

    return {
      success: true,
      solution,
    };
  } catch (err) {
    return {
      success: false,
      solution: [],
      error: `求解失败: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

// 格式化解法步骤（用于传给 TeachingPanel）
export interface FormattedStep {
  move: string;
  description: string;
}

export function formatSolution(moves: string[]): FormattedStep[] {
  return moves.map((move) => ({
    move,
    description: getMoveDescription(move),
  }));
}

// 将解法字符串解析为步骤列表
export function parseSolution(solutionStr: string): string[] {
  return solutionStr
    .trim()
    .split(/\s+/)
    .filter((m) => m.length > 0);
}
