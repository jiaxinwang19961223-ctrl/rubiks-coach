import type { FaceColor } from '../stores/cubeStore';

// ─── RGB ↔ HSV 转换 ───────────────────────────────────────────────

export interface HSV {
  h: number; // 0–360
  s: number; // 0–100
  v: number; // 0–100
}

/** 将 0-255 的 RGB 转换为 HSV */
export function rgbToHsv(r: number, g: number, b: number): HSV {
  const rNorm = r / 255;
  const gNorm = g / 255;
  const bNorm = b / 255;

  const max = Math.max(rNorm, gNorm, bNorm);
  const min = Math.min(rNorm, gNorm, bNorm);
  const delta = max - min;

  let h = 0;
  if (delta !== 0) {
    if (max === rNorm) {
      h = 60 * (((gNorm - bNorm) / delta) % 6);
    } else if (max === gNorm) {
      h = 60 * ((bNorm - rNorm) / delta + 2);
    } else {
      h = 60 * ((rNorm - gNorm) / delta + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : (delta / max) * 100;
  const v = max * 100;

  return { h: Math.round(h), s: Math.round(s), v: Math.round(v) };
}

// ─── HSV 颜色识别结果 ─────────────────────────────────────────────

export interface ColorDetectionResult {
  color: FaceColor;
  confidence: number; // 0–1
  hsv: HSV;
}

/** 魔方六色显示名称映射 */
export const FACE_COLOR_LABEL: Record<FaceColor, string> = {
  W: '白色',
  Y: '黄色',
  R: '红色',
  O: '橙色',
  B: '蓝色',
  G: '绿色',
};

export const FACE_COLOR_HEX: Record<FaceColor, string> = {
  W: '#FFFFFF',
  Y: '#FFD500',
  R: '#B71234',
  O: '#FF5800',
  B: '#0046AD',
  G: '#009B48',
};

// ─── HSV 分类规则 ─────────────────────────────────────────────────

/**
 * 根据 HSV 范围识别魔方颜色。
 *
 * 规则（来自需求）：
 *  - 白色: S < 30, V > 80
 *  - 黄色: H 40–70, S > 50
 *  - 红色: H < 15 或 H > 340, S > 50
 *  - 橙色: H 15–40, S > 50
 *  - 蓝色: H 200–250, S > 40
 *  - 绿色: H 100–160, S > 40
 */
export function classifyHsv(hsv: HSV): { color: FaceColor; confidence: number } {
  const { h, s, v } = hsv;

  // 白色 — 低饱和度 + 高亮度
  if (s < 30 && v > 80) {
    // 亮度越高、饱和度越低 → 越确信是白色
    const conf = Math.min(1, (v - 80) / 20 * 0.5 + (30 - s) / 30 * 0.5);
    return { color: 'W', confidence: clamp01(conf) };
  }

  // 黄色 — H 40-70, S > 50
  if (h >= 40 && h <= 70 && s > 50) {
    const conf = Math.min(1, (s - 50) / 50 * 0.6 + (1 - Math.abs(h - 55) / 15) * 0.4);
    return { color: 'Y', confidence: clamp01(conf) };
  }

  // 红色 — H < 15 或 H > 340, S > 50
  if ((h < 15 || h > 340) && s > 50) {
    const hDist = h < 15 ? h / 15 : (360 - h) / 20;
    const conf = Math.min(1, (s - 50) / 50 * 0.6 + (1 - hDist) * 0.4);
    return { color: 'R', confidence: clamp01(conf) };
  }

  // 橙色 — H 15-40, S > 50
  if (h >= 15 && h <= 40 && s > 50) {
    const conf = Math.min(1, (s - 50) / 50 * 0.6 + (1 - Math.abs(h - 27.5) / 12.5) * 0.4);
    return { color: 'O', confidence: clamp01(conf) };
  }

  // 蓝色 — H 200-250, S > 40
  if (h >= 200 && h <= 250 && s > 40) {
    const conf = Math.min(1, (s - 40) / 60 * 0.6 + (1 - Math.abs(h - 225) / 25) * 0.4);
    return { color: 'B', confidence: clamp01(conf) };
  }

  // 绿色 — H 100-160, S > 40
  if (h >= 100 && h <= 160 && s > 40) {
    const conf = Math.min(1, (s - 40) / 60 * 0.6 + (1 - Math.abs(h - 130) / 30) * 0.4);
    return { color: 'G', confidence: clamp01(conf) };
  }

  // 兜底：找最近的颜色中心
  return fallbackClassify(hsv);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** 当 HSV 不在任何规则范围时的兜底分类 */
function fallbackClassify(hsv: HSV): { color: FaceColor; confidence: number } {
  const { h, s } = hsv;

  const candidates: { color: FaceColor; score: number }[] = [
    { color: 'W', score: s < 40 ? (30 - s) / 30 : 0 },
    { color: 'Y', score: s > 30 && h >= 35 && h <= 75 ? 1 - Math.abs(h - 55) / 20 : 0 },
    { color: 'R', score: s > 30 && (h < 20 || h > 335) ? 1 - (h < 20 ? h : 360 - h) / 25 : 0 },
    { color: 'O', score: s > 30 && h >= 10 && h <= 45 ? 1 - Math.abs(h - 28) / 20 : 0 },
    { color: 'B', score: s > 25 && h >= 190 && h <= 260 ? 1 - Math.abs(h - 225) / 40 : 0 },
    { color: 'G', score: s > 25 && h >= 90 && h <= 170 ? 1 - Math.abs(h - 130) / 45 : 0 },
  ];

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];

  return {
    color: best.color,
    confidence: clamp01(best.score * 0.6), // 兜底置信度打折
  };
}

// ─── 像素采样 ─────────────────────────────────────────────────────

/**
 * 从 ImageData 指定坐标采样像素颜色。
 * 取 sampleSize × sampleSize 区域的平均值以降低噪点。
 */
export function sampleRegion(
  imageData: ImageData,
  centerX: number,
  centerY: number,
  sampleSize: number = 10
): { r: number; g: number; b: number } {
  const half = Math.floor(sampleSize / 2);
  const startX = Math.max(0, Math.round(centerX) - half);
  const startY = Math.max(0, Math.round(centerY) - half);
  const endX = Math.min(imageData.width, startX + sampleSize);
  const endY = Math.min(imageData.height, startY + sampleSize);

  let rSum = 0, gSum = 0, bSum = 0;
  let count = 0;

  for (let py = startY; py < endY; py++) {
    for (let px = startX; px < endX; px++) {
      const idx = (py * imageData.width + px) * 4;
      rSum += imageData.data[idx];
      gSum += imageData.data[idx + 1];
      bSum += imageData.data[idx + 2];
      count++;
    }
  }

  if (count === 0) return { r: 0, g: 0, b: 0 };

  return {
    r: Math.round(rSum / count),
    g: Math.round(gSum / count),
    b: Math.round(bSum / count),
  };
}

// ─── 网格计算 ─────────────────────────────────────────────────────

export interface GridRegion {
  /** 采样区域左上角 X（像素坐标） */
  x: number;
  /** 采样区域左上角 Y（像素坐标） */
  y: number;
  /** 采样区域边长（像素） */
  size: number;
}

/**
 * 根据采样区域参数计算 3×3 网格 9 个采样中心点。
 * 返回数组按行排列：索引 0-2 第一行，3-5 第二行，6-8 第三行。
 */
export function calculateGridCenters(region: GridRegion): { x: number; y: number }[] {
  const centers: { x: number; y: number }[] = [];
  const cellSize = region.size / 3;

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      centers.push({
        x: Math.round(region.x + cellSize * (col + 0.5)),
        y: Math.round(region.y + cellSize * (row + 0.5)),
      });
    }
  }

  return centers;
}

// ─── 核心识别 API ─────────────────────────────────────────────────

/**
 * 对一帧图像执行完整的 3×3 面颜色识别。
 * 返回 9 个识别结果（按行排列）和每个采样点的 HSV 值。
 */
export function detectFaceColors(
  imageData: ImageData,
  region: GridRegion
): ColorDetectionResult[] {
  const centers = calculateGridCenters(region);

  return centers.map((center) => {
    const rgb = sampleRegion(imageData, center.x, center.y, 10);
    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    const { color, confidence } = classifyHsv(hsv);

    return { color, confidence, hsv };
  });
}

/**
 * 快速识别单个像素点的颜色（不取区域平均）。
 * 用于实时预览或调试。
 */
export function classifyPixel(r: number, g: number, b: number): ColorDetectionResult {
  const hsv = rgbToHsv(r, g, b);
  const { color, confidence } = classifyHsv(hsv);
  return { color, confidence, hsv };
}

// ─── 兼容旧 API ───────────────────────────────────────────────────

/**
 * @deprecated 使用 detectFaceColors(imageData, region) 代替
 */
export function extractDominantColor(
  imageData: ImageData,
  x: number,
  y: number,
  size: number
): { r: number; g: number; b: number } {
  return sampleRegion(imageData, x, y, size);
}

/**
 * @deprecated 使用 classifyHsv(rgbToHsv(r, g, b)) 代替
 */
export function classifyColor(r: number, g: number, b: number): FaceColor {
  return classifyPixel(r, g, b).color;
}
