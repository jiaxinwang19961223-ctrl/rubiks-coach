import { create } from 'zustand';

// 魔方六个面的颜色
export type FaceColor = 'W' | 'Y' | 'R' | 'O' | 'B' | 'G';
export type FaceName = 'U' | 'D' | 'F' | 'B' | 'L' | 'R';

// 每个面 3×3 = 9 个色块
export type FaceGrid = [
  FaceColor, FaceColor, FaceColor,
  FaceColor, FaceColor, FaceColor,
  FaceColor, FaceColor, FaceColor,
];

// 完整魔方状态：6 个面
export interface CubeState {
  U: FaceGrid; // 上面 (白)
  D: FaceGrid; // 下面 (黄)
  F: FaceGrid; // 前面 (绿)
  B: FaceGrid; // 后面 (蓝)
  L: FaceGrid; // 左面 (橙)
  R: FaceGrid; // 右面 (红)
}

// 解法步骤
export interface SolutionStep {
  move: string;
  description: string;
  rotation?: { face: string; direction: 'cw' | 'ccw' | 'dbl' };
  /** 所属 CFOP 阶段 ID */
  stageId?: string;
  /** 阶段序号 1-7 */
  stageOrder?: number;
  /** 在阶段内的步骤索引（0-based） */
  stageStepIndex?: number;
  /** 该阶段的总步数 */
  stageTotalSteps?: number;
}

// 教学模式
export type TeachingMode = 'full' | 'cfop';
export type TeachingLayout = 'scan' | 'learn';
export type AutoPlayState = 'idle' | 'playing' | 'paused';

// 阶段元数据
export interface CfopProgress {
  stageIndex: number;         // 0-6, or -1 if none
  stageId: string;
  completedStages: number;    // 0-7
  stageStepTotal: number;     // steps in current stage
  completedSteps: number;     // completed steps in current stage
  totalSteps: number;         // total steps across all stages
}

// 扫描阶段
export type ScanPhase = 'idle' | 'scanning' | 'complete';

// 应用模式
export type AppMode = 'scan' | 'manual' | 'solve';

// 每个面的扫描顺序和标签
export const FACE_SCAN_ORDER: { name: FaceName; label: string; color: string }[] = [
  { name: 'U', label: '上面 (白色)', color: '#FFFFFF' },
  { name: 'R', label: '右面 (红色)', color: '#B71234' },
  { name: 'F', label: '前面 (绿色)', color: '#009B48' },
  { name: 'D', label: '下面 (黄色)', color: '#FFD500' },
  { name: 'L', label: '左面 (橙色)', color: '#FF5800' },
  { name: 'B', label: '后面 (蓝色)', color: '#0046AD' },
];

// 还原状态的默认面颜色
const SOLVED_FACE: Record<FaceName, FaceColor> = {
  U: 'W',
  D: 'Y',
  F: 'G',
  B: 'B',
  L: 'O',
  R: 'R',
};

// 创建一个面全是同一颜色的网格
function makeFace(color: FaceColor): FaceGrid {
  return [color, color, color, color, color, color, color, color, color];
}

// 初始化已还原的魔方
export function createSolvedCube(): CubeState {
  return {
    U: makeFace('W'),
    D: makeFace('Y'),
    F: makeFace('G'),
    B: makeFace('B'),
    L: makeFace('O'),
    R: makeFace('R'),
  };
}

// 生成随机打乱的魔方（模拟20步随机转动）
function shuffleCube(cube: CubeState, moves: number = 20): CubeState {
  const faces: FaceName[] = ['U', 'D', 'F', 'B', 'L', 'R'];
  const opposites: Record<FaceName, FaceName> = { U: 'D', D: 'U', F: 'B', B: 'F', L: 'R', R: 'L' };
  let state = structuredClone(cube);
  let lastFace = '';

  for (let i = 0; i < moves; i++) {
    let face: FaceName;
    do {
      face = faces[Math.floor(Math.random() * faces.length)];
    } while (face === lastFace);

    // 避免连续转动同一面或对面
    if (i > 0 && (face === lastFace || face === opposites[lastFace as FaceName])) {
      const remaining = faces.filter(f => f !== lastFace && f !== opposites[lastFace as FaceName]);
      face = remaining[Math.floor(Math.random() * remaining.length)];
    }

    const dir = Math.random() < 0.5 ? 'cw' : 'ccw';
    state = rotateFace(state, face, dir);
    lastFace = face;
  }
  return state;
}

// 转动一个面
function rotateFace(cube: CubeState, face: FaceName, direction: 'cw' | 'ccw'): CubeState {
  const newCube = structuredClone(cube);
  const cw = direction === 'cw';

  // 旋转面本身
  const f = [...newCube[face]];
  if (cw) {
    // 顺时针：0→6, 1→3, 2→0, 3→7, 5→1, 6→8, 7→5, 8→2
    newCube[face] = [
      f[6], f[3], f[0],
      f[7], f[4], f[1],
      f[8], f[5], f[2],
    ];
  } else {
    // 逆时针：0→2, 1→5, 2→8, 3→1, 5→7, 6→0, 7→3, 8→6
    newCube[face] = [
      f[2], f[5], f[8],
      f[1], f[4], f[7],
      f[0], f[3], f[6],
    ];
  }

  // 旋转相邻面的边
  // 定义每个面的相邻面及其受影响的索引
  const adj: Record<FaceName, { face: FaceName; indices: number[] }[]> = {
    U: [
      { face: 'B', indices: [0, 1, 2] },
      { face: 'R', indices: [0, 1, 2] },
      { face: 'F', indices: [0, 1, 2] },
      { face: 'L', indices: [0, 1, 2] },
    ],
    D: [
      { face: 'F', indices: [6, 7, 8] },
      { face: 'R', indices: [6, 7, 8] },
      { face: 'B', indices: [6, 7, 8] },
      { face: 'L', indices: [6, 7, 8] },
    ],
    F: [
      { face: 'U', indices: [6, 7, 8] },
      { face: 'R', indices: [0, 3, 6] },
      { face: 'D', indices: [2, 1, 0] },
      { face: 'L', indices: [8, 5, 2] },
    ],
    B: [
      { face: 'U', indices: [2, 1, 0] },
      { face: 'L', indices: [0, 3, 6] },
      { face: 'D', indices: [6, 7, 8] },
      { face: 'R', indices: [8, 5, 2] },
    ],
    L: [
      { face: 'U', indices: [0, 3, 6] },
      { face: 'F', indices: [0, 3, 6] },
      { face: 'D', indices: [0, 3, 6] },
      { face: 'B', indices: [8, 5, 2] },
    ],
    R: [
      { face: 'U', indices: [8, 5, 2] },
      { face: 'B', indices: [0, 3, 6] },
      { face: 'D', indices: [8, 5, 2] },
      { face: 'F', indices: [8, 5, 2] },
    ],
  };

  const edges = adj[face];
  const edgeValues = edges.map(e => e.indices.map(i => newCube[e.face][i]));

  if (cw) {
    // 顺时针：每条边移到下一条
    for (let i = 0; i < edges.length; i++) {
      const next = (i + 1) % edges.length;
      edges[next].indices.forEach((idx, j) => {
        newCube[edges[next].face][idx] = edgeValues[i][j];
      });
    }
  } else {
    // 逆时针：每条边移到上一条
    for (let i = 0; i < edges.length; i++) {
      const prev = (i - 1 + edges.length) % edges.length;
      edges[prev].indices.forEach((idx, j) => {
        newCube[edges[prev].face][idx] = edgeValues[i][j];
      });
    }
  }

  return newCube;
}

// 应用转动序列
export function applyMoves(cube: CubeState, moves: string[]): CubeState {
  let state = structuredClone(cube);
  for (const move of moves) {
    const m = move.trim();
    if (!m) continue;
    const face = m[0] as FaceName;
    const suffix = m.slice(1);
    const dir: 'cw' | 'ccw' = suffix === "'" ? 'ccw' : 'cw';
    if (['U', 'D', 'F', 'B', 'L', 'R'].includes(face)) {
      state = rotateFace(state, face, dir);
      if (suffix === '2') {
        state = rotateFace(state, face, dir); // double turn
      }
    }
  }
  return state;
}

// 魔方状态转为标准颜色字符串（用于求解器，kociemba 格式）
export function cubeToColorString(cube: CubeState): string {
  // Kociemba 格式：URFDLB 顺序，每个面 9 个色块
  const order: FaceName[] = ['U', 'R', 'F', 'D', 'L', 'B'];
  return order.map(f => cube[f].join('')).join('');
}

// Store 类型
interface CubeStore {
  // 状态
  cubeState: CubeState;
  scanPhase: ScanPhase;
  currentScanFace: number;
  scannedFaces: Partial<Record<FaceName, FaceGrid>>;
  solution: SolutionStep[];
  currentSolutionStep: number;
  appMode: AppMode;
  cameraActive: boolean;

  // 设置
  language: 'zh' | 'en';
  teachingMethod: 'cfop' | 'beginner';
  showWelcome: boolean;
  scanConfidence: number;

  // 教学 & CFOP
  teachingMode: TeachingMode;
  teachingLayout: TeachingLayout;
  autoPlayState: AutoPlayState;
  autoPlaySpeed: number;
  voiceEnabled: boolean;
  cfopStageSteps: SolutionStep[][];
  cfopCurrentStageIndex: number;

  // 操作
  setCubeState: (state: CubeState) => void;
  setFaceColors: (face: FaceName, colors: FaceGrid) => void;
  resetCube: () => void;
  shuffleCube: (moves?: number) => void;
  setScanPhase: (phase: ScanPhase) => void;
  setCurrentScanFace: (index: number) => void;
  setScannedFace: (face: FaceName, colors: FaceGrid) => void;
  setSolution: (steps: SolutionStep[]) => void;
  setCurrentSolutionStep: (step: number) => void;
  nextSolutionStep: () => void;
  prevSolutionStep: () => void;
  setAppMode: (mode: AppMode) => void;
  setCameraActive: (active: boolean) => void;
  applyMove: (move: string) => void;

  // 设置操作
  setLanguage: (lang: 'zh' | 'en') => void;
  setTeachingMethod: (method: 'cfop' | 'beginner') => void;
  setShowWelcome: (show: boolean) => void;
  setScanConfidence: (conf: number) => void;

  // 教学操作
  setTeachingMode: (mode: TeachingMode) => void;
  setTeachingLayout: (layout: TeachingLayout) => void;
  setAutoPlayState: (state: AutoPlayState) => void;
  setAutoPlaySpeed: (speed: number) => void;
  setVoiceEnabled: (enabled: boolean) => void;
  setCfopStageSteps: (stages: SolutionStep[][]) => void;
  setCfopCurrentStageIndex: (index: number) => void;

  // 计算属性
  isAllFacesScanned: () => boolean;
  getSolutionProgress: () => { current: number; total: number };
  getCfopProgress: () => CfopProgress;
}

export const useCubeStore = create<CubeStore>((set, get) => ({
  cubeState: createSolvedCube(),
  scanPhase: 'idle',
  currentScanFace: 0,
  scannedFaces: {},
  solution: [],
  currentSolutionStep: -1,
  appMode: 'manual',
  cameraActive: false,

  // 设置
  language: 'zh',
  teachingMethod: 'cfop',
  showWelcome: true,
  scanConfidence: 0,

  // 教学 & CFOP
  teachingMode: 'full',
  teachingLayout: 'scan',
  autoPlayState: 'idle',
  autoPlaySpeed: 1,
  voiceEnabled: true,
  cfopStageSteps: [[], [], [], [], [], [], []],
  cfopCurrentStageIndex: -1,

  setCubeState: (state) => set({ cubeState: state }),

  setFaceColors: (face, colors) =>
    set((s) => ({
      cubeState: { ...s.cubeState, [face]: colors },
    })),

  resetCube: () =>
    set({
      cubeState: createSolvedCube(),
      solution: [],
      currentSolutionStep: -1,
      scanPhase: 'idle',
      currentScanFace: 0,
      scannedFaces: {},
      cfopStageSteps: [[], [], [], [], [], [], []],
      cfopCurrentStageIndex: -1,
      autoPlayState: 'idle',
    }),

  shuffleCube: (moves = 20) =>
    set((s) => ({
      cubeState: shuffleCube(s.cubeState, moves),
      solution: [],
      currentSolutionStep: -1,
      cfopStageSteps: [[], [], [], [], [], [], []],
      cfopCurrentStageIndex: -1,
      autoPlayState: 'idle',
    })),

  setScanPhase: (phase) => set({ scanPhase: phase }),

  setCurrentScanFace: (index) => set({ currentScanFace: index }),

  setScannedFace: (face, colors) =>
    set((s) => ({
      scannedFaces: { ...s.scannedFaces, [face]: colors },
      cubeState: { ...s.cubeState, [face]: colors },
    })),

  setSolution: (steps) =>
    set({ solution: steps, currentSolutionStep: -1, cfopCurrentStageIndex: -1 }),

  setCurrentSolutionStep: (step) => set({ currentSolutionStep: step }),

  nextSolutionStep: () =>
    set((s) => ({
      currentSolutionStep: Math.min(s.currentSolutionStep + 1, s.solution.length - 1),
    })),

  prevSolutionStep: () =>
    set((s) => ({
      currentSolutionStep: Math.max(s.currentSolutionStep - 1, -1),
    })),

  setAppMode: (mode) => set({ appMode: mode }),

  setCameraActive: (active) => set({ cameraActive: active }),

  // ── 设置操作 ──
  setLanguage: (lang) => set({ language: lang }),
  setTeachingMethod: (method) => set({ teachingMethod: method }),
  setShowWelcome: (show) => set({ showWelcome: show }),
  setScanConfidence: (conf) => set({ scanConfidence: conf }),

  applyMove: (move) =>
    set((s) => ({
      cubeState: applyMoves(s.cubeState, [move]),
      currentSolutionStep: s.currentSolutionStep < s.solution.length - 1
        ? s.currentSolutionStep + 1
        : s.currentSolutionStep,
    })),

  // ── 教学操作 ──

  setTeachingMode: (mode) => set({ teachingMode: mode }),
  setTeachingLayout: (layout) => set({ teachingLayout: layout }),
  setAutoPlayState: (state) => set({ autoPlayState: state }),
  setAutoPlaySpeed: (speed) => set({ autoPlaySpeed: speed }),
  setVoiceEnabled: (enabled) => set({ voiceEnabled: enabled }),

  setCfopStageSteps: (stages) => set({ cfopStageSteps: stages }),
  setCfopCurrentStageIndex: (index) => set({ cfopCurrentStageIndex: index }),

  isAllFacesScanned: () => {
    const { scannedFaces } = get();
    return FACE_SCAN_ORDER.every((f) => scannedFaces[f.name] !== undefined);
  },

  getSolutionProgress: () => ({
    current: get().currentSolutionStep + 1,
    total: get().solution.length,
  }),

  getCfopProgress: () => {
    const { cfopStageSteps, currentSolutionStep } = get();
    // 从 currentSolutionStep 推导当前阶段
    let cumulative = 0;
    let stageIndex = -1;
    let stageStepTotal = 0;
    let completedSteps = 0;

    for (let i = 0; i < 7; i++) {
      const len = cfopStageSteps[i]?.length ?? 0;
      if (currentSolutionStep < cumulative + len) {
        stageIndex = i;
        stageStepTotal = len;
        completedSteps = currentSolutionStep - cumulative + 1;
        break;
      }
      cumulative += len;
    }

    // 如果没有找到（即已完成所有步骤）
    if (stageIndex === -1) {
      stageIndex = 6;
      stageStepTotal = cfopStageSteps[6]?.length ?? 0;
      completedSteps = stageStepTotal;
    }

    const stageIdList = ['white-cross', 'first-layer-corners', 'second-layer-edges', 'oll-cross', 'oll-corners', 'pll-corners', 'pll-edges'];
    const completedStages = cumulative > 0 || currentSolutionStep >= 0
      ? stageIdList.slice(0, stageIndex).length
      : 0;

    const totalSteps = cfopStageSteps.reduce((sum, s) => sum + s.length, 0);

    return {
      stageIndex,
      stageId: stageIdList[stageIndex] ?? '',
      completedStages,
      stageStepTotal,
      completedSteps,
      totalSteps,
    };
  },
}));

export { rotateFace, SOLVED_FACE };
