/**
 * cubing.js Kociemba 求解器适配层。
 * 将项目的 CubeState 与 cubing/search 的异步求解器对接。
 */

import type { CubeState, FaceName } from '../stores/cubeStore';

// ─── lazy 导入 cubing ─────────────────────────────────────────────

let _cubing: any = null;

async function loadCubing(): Promise<any> {
  if (!_cubing) {
    const [kpuzzleMod, puzzlesMod, searchMod] = await Promise.all([
      import('cubing/kpuzzle'),
      import('cubing/puzzles'),
      import('cubing/search'),
    ]);
    _cubing = { ...kpuzzleMod, ...puzzlesMod, ...searchMod };
  }
  return _cubing;
}

// ─── 类型 ─────────────────────────────────────────────────────────

export type SolverResult = {
  success: true;
  moves: string[];
} | {
  success: false;
  error: string;
};

// ─── 主求解 API ───────────────────────────────────────────────────

export async function solveWithKociemba(
  cube: CubeState,
): Promise<SolverResult> {
  try {
    const c = await loadCubing();
    const kpuzzle: any = await c.cube3x3x3.kpuzzle();
    const pattern = buildPatternData(cube, kpuzzle);

    const alg: any = await c.experimentalSolve3x3x3IgnoringCenters(pattern);
    const algStr: string = alg.toString();

    const moves = algStr
      .trim()
      .split(/\s+/)
      .filter((m: string) => m.length > 0);

    return { success: true, moves };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: `cubing 求解失败: ${msg}` };
  }
}

// ─── 内部：从 CubeState 构建 KPattern ──────────────────────────────

/** 目标中心颜色 */
const TARGET_CENTER: Record<string, string> = {
  U: 'W', R: 'R', F: 'G', D: 'Y', L: 'O', B: 'B',
};

async function buildPatternData(cube: CubeState, kpuzzle: any): Promise<any> {
  const { KPattern } = await import('cubing/kpuzzle');
  const data = build333PatternData(cube);
  return new KPattern(kpuzzle, data);
}

function build333PatternData(cube: CubeState) {
  // 角块：8 pieces, 3 orientations each
  // Order: URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB
  const cornerDefs = [
    { faces: ['U', 'R', 'F'], indices: [8, 0, 2] },
    { faces: ['U', 'F', 'L'], indices: [6, 0, 2] },
    { faces: ['U', 'L', 'B'], indices: [0, 0, 2] },
    { faces: ['U', 'B', 'R'], indices: [2, 0, 2] },
    { faces: ['D', 'F', 'R'], indices: [8, 6, 6] },
    { faces: ['D', 'L', 'F'], indices: [6, 6, 8] },
    { faces: ['D', 'B', 'L'], indices: [0, 6, 8] },
    { faces: ['D', 'R', 'B'], indices: [2, 8, 8] },
  ];

  const standardCorners = ['WRG', 'WGO', 'WOB', 'WRB', 'YGR', 'YOG', 'YBO', 'YRB'];

  const cornersPieces = new Array(8).fill(0);
  const cornersOri = new Array(8).fill(0);

  for (let p = 0; p < 8; p++) {
    const def = cornerDefs[p];
    const colors = def.faces.map((f, fi) => {
      const faceName = f as FaceName;
      return cube[faceName][def.indices[fi]] as string;
    });
    const key = [...colors].sort().join('');
    let bestMatch = -1;
    for (let s = 0; s < standardCorners.length; s++) {
      if (standardCorners[s].split('').sort().join('') === key) {
        bestMatch = s;
        break;
      }
    }
    cornersPieces[p] = bestMatch >= 0 ? bestMatch : p;

    const primaryIdx = def.faces.findIndex(f => f === 'U' || f === 'D');
    const primaryColor = cube[def.faces[primaryIdx] as FaceName][def.indices[primaryIdx]];
    cornersOri[p] = (primaryColor === 'W' || primaryColor === 'Y') ? primaryIdx : (primaryIdx + 1) % 3;
  }

  // 棱块：12 pieces, 2 orientations each
  // Order: UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR
  const edgeDefs = [
    { faces: ['U', 'R'], indices: [5, 1] },
    { faces: ['U', 'F'], indices: [7, 1] },
    { faces: ['U', 'L'], indices: [3, 1] },
    { faces: ['U', 'B'], indices: [1, 1] },
    { faces: ['D', 'R'], indices: [5, 7] },
    { faces: ['D', 'F'], indices: [7, 7] },
    { faces: ['D', 'L'], indices: [3, 7] },
    { faces: ['D', 'B'], indices: [1, 7] },
    { faces: ['F', 'R'], indices: [5, 3] },
    { faces: ['F', 'L'], indices: [3, 5] },
    { faces: ['B', 'L'], indices: [5, 3] },
    { faces: ['B', 'R'], indices: [3, 5] },
  ];

  const standardEdges = ['WR', 'WG', 'WO', 'WB', 'YR', 'YG', 'YO', 'YB', 'GR', 'GO', 'BO', 'BR'];

  const edgesPieces = new Array(12).fill(0);
  const edgesOri = new Array(12).fill(0);

  for (let p = 0; p < 12; p++) {
    const def = edgeDefs[p];
    const colors = def.faces.map((f, fi) => cube[f as FaceName][def.indices[fi]] as string);
    const key = [...colors].sort().join('');
    let bestMatch = -1;
    for (let s = 0; s < standardEdges.length; s++) {
      if (standardEdges[s].split('').sort().join('') === key) {
        bestMatch = s;
        break;
      }
    }
    edgesPieces[p] = bestMatch >= 0 ? bestMatch : p;

    const c0 = colors[0];
    const isGood = c0 === 'W' || c0 === 'Y' || c0 === 'G' || c0 === 'B';
    edgesOri[p] = isGood ? 0 : 1;
  }

  // 中心：6 pieces
  const centerFaces: FaceName[] = ['U', 'R', 'F', 'D', 'L', 'B'];
  const centersPieces = new Array(6).fill(0);
  const centersOri = new Array(6).fill(0);

  for (let i = 0; i < 6; i++) {
    const c = cube[centerFaces[i]][4] as string;
    const targetIdx = centerFaces.findIndex(f => TARGET_CENTER[f] === c);
    centersPieces[i] = targetIdx >= 0 ? targetIdx : i;
  }

  return {
    CORNERS: { pieces: cornersPieces, orientation: cornersOri },
    EDGES: { pieces: edgesPieces, orientation: edgesOri },
    CENTERS: { pieces: centersPieces, orientation: centersOri, orientationMod: [1, 1, 1, 1, 1, 1] },
  };
}
