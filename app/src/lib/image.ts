import type {
  AspectRatio,
  BeadColor,
  BeadGrid,
  CellError,
  ColorAccuracy,
  ColorScheme,
  Dithering,
  MatchMode,
  PixelGrid,
  SamplingMode,
  ScanMode,
  ScannedSize,
} from '@/types';
import {
  buildLabCache,
  computeSimilarity,
  findNearest,
  findNearestBead,
  oklabDistance,
  rgbToOklab,
  type BeadLabEntry,
} from './color';

// ─── 线性空间工具 ───────────────────────────────────────────────

// sRGB → 线性 RGB（去 gamma）
function srgbToLinear(c: number): number {
  const cs = c / 255;
  return cs <= 0.04045 ? cs / 12.92 : Math.pow((cs + 0.055) / 1.055, 2.4);
}

// 线性 RGB → sRGB（加 gamma）
function linearToSrgb(c: number): number {
  const v = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(v * 255)));
}

// ─── 图像预处理 ─────────────────────────────────────────────────

/**
 * 对 ImageData 做亮度 / 对比度 / 饱和度调整。
 * 所有参数范围 -50 ~ 50，0 = 不变。
 */
export function preprocessImage(
  source: ImageData,
  brightness: number,
  contrast: number,
  saturation: number,
): ImageData {
  if (brightness === 0 && contrast === 0 && saturation === 0) return source;

  const data = source.data;
  const out = new Uint8ClampedArray(data.length);

  // 对比度因子：contrast 范围 -50~50 → factor 0~∞
  // factor = (259 * (C+255)) / (255 * (259 - C)) 是标准公式，但我们的范围是 -50~50
  // 这里用更直观的映射：contrast 0→1.0, 50→1.5, -50→0.5
  const cFactor = 1 + contrast / 100; // -50→0.5, 0→1.0, 50→1.5
  // 饱和度：0→1.0, 50→1.8, -50→0.2
  const sFactor = 1 + saturation / 62.5; // -50→0.2, 0→1.0, 50→1.8
  // 亮度偏移（-50~50 → -50~50 线性偏移）
  const bOffset = brightness;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    // 1. 亮度
    r += bOffset;
    g += bOffset;
    b += bOffset;

    // 2. 对比度（以 128 为中心拉伸）
    r = (r - 128) * cFactor + 128;
    g = (g - 128) * cFactor + 128;
    b = (b - 128) * cFactor + 128;

    // 3. 饱和度（以灰度为中心拉伸）
    if (sFactor !== 1) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray + (r - gray) * sFactor;
      g = gray + (g - gray) * sFactor;
      b = gray + (b - gray) * sFactor;
    }

    out[i] = Math.max(0, Math.min(255, r));
    out[i + 1] = Math.max(0, Math.min(255, g));
    out[i + 2] = Math.max(0, Math.min(255, b));
    out[i + 3] = data[i + 3];
  }

  return new ImageData(out, source.width, source.height);
}

// ─── 色彩方案预设 ─────────────────────────────────────────────────

/**
 * 根据色彩方案预设返回 brightness / contrast / saturation 值。
 * 参考 dazzlebean 的色彩方案选项。
 */
export function getColorSchemePreset(scheme: ColorScheme): {
  brightness: number;
  contrast: number;
  saturation: number;
} {
  switch (scheme) {
    case 'natural':
      return { brightness: 0, contrast: 0, saturation: 0 };
    case 'bright':
      // 明亮清透：提亮 + 适中对比 + 强饱和
      return { brightness: 8, contrast: 12, saturation: 30 };
    case 'soft':
      // 柔和少斑块：降对比 + 微降饱和 + 微提亮
      return { brightness: 5, contrast: -10, saturation: -8 };
    case 'contrast':
      // 高对比：强对比 + 适中饱和
      return { brightness: 0, contrast: 25, saturation: 15 };
    case 'skin':
      // 肤色优先：暖色偏移 + 适中饱和
      // 偏暖 = R 微升 B 微降，用 brightness + saturation 模拟
      return { brightness: 3, contrast: 8, saturation: 12 };
    default:
      return { brightness: 0, contrast: 0, saturation: 0 };
  }
}

// ─── 像素图检测 ───────────────────────────────────────────────────

/**
 * 检测图像是否可能是已有像素图（拼豆图纸等）。
 * 改进版：采样多行（上/中/下），检查是否存在周期性的颜色跳变（网格边界）。
 * 多行一致性检测大幅降低误判率。
 * 返回估算的格子大小（像素），0 表示未检测到规律。
 */
export function detectPixelArt(source: ImageData): number {
  const { width, height, data } = source;
  // 采样 3 行：上 1/4、中间、下 3/4
  const sampleYs = [
    Math.floor(height * 0.25),
    Math.floor(height * 0.5),
    Math.floor(height * 0.75),
  ];

  const detectedSizes: number[] = [];

  for (const sampleY of sampleYs) {
    const samples: number[] = [];
    for (let x = 0; x < width; x += 2) {
      const idx = (sampleY * width + x) * 4;
      const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
      samples.push(lum);
    }

    if (samples.length < 10) continue;

    const diffs: number[] = [];
    for (let i = 1; i < samples.length; i++) {
      diffs.push(Math.abs(samples[i] - samples[i - 1]));
    }

    const threshold = 15;
    const jumpPositions: number[] = [];
    for (let i = 0; i < diffs.length; i++) {
      if (diffs[i] > threshold) {
        jumpPositions.push(i * 2);
      }
    }

    if (jumpPositions.length < 3) continue;

    const intervals: number[] = [];
    for (let i = 1; i < jumpPositions.length; i++) {
      intervals.push(jumpPositions[i] - jumpPositions[i - 1]);
    }

    const freq = new Map<number, number>();
    for (const interval of intervals) {
      if (interval < 2 || interval > 80) continue;
      freq.set(interval, (freq.get(interval) ?? 0) + 1);
    }

    let bestSize = 0;
    let bestCount = 0;
    for (const [size, count] of freq) {
      let merged = count;
      for (const [s, c] of freq) {
        if (s !== size && Math.abs(s - size) <= 1) merged += c;
      }
      if (merged > bestCount) {
        bestCount = merged;
        bestSize = size;
      }
    }

    if (bestCount >= 3 && bestSize >= 4) {
      detectedSizes.push(bestSize);
    }
  }

  if (detectedSizes.length === 0) return 0;

  // 多行检测到的一致尺寸 → 取众数
  const sizeFreq = new Map<number, number>();
  for (const s of detectedSizes) {
    // 允许 ±1 误差归并
    let key = s;
    for (const existing of sizeFreq.keys()) {
      if (Math.abs(existing - s) <= 1) {
        key = existing;
        break;
      }
    }
    sizeFreq.set(key, (sizeFreq.get(key) ?? 0) + 1);
  }

  let bestSize = 0;
  let bestCount = 0;
  for (const [size, count] of sizeFreq) {
    if (count > bestCount) {
      bestCount = count;
      bestSize = size;
    }
  }

  // 至少 2 行检测到一致才认为是像素图
  return bestCount >= 2 ? bestSize : 0;
}

// ─── 降采样 ───────────────────────────────────────────────────────

function applyAspectRatio(
  imgW: number,
  imgH: number,
  ratio: AspectRatio,
): { w: number; h: number } {
  switch (ratio) {
    case 'original':
      return { w: imgW, h: imgH };
    case '1:1':
      return { w: imgW, h: imgW };
    case '4:3':
      return { w: imgW, h: Math.round((imgW * 3) / 4) };
    case '3:4':
      return { w: imgW, h: Math.round((imgW * 4) / 3) };
    case '16:9':
      return { w: imgW, h: Math.round((imgW * 9) / 16) };
    case '9:16':
      return { w: imgW, h: Math.round((imgW * 16) / 9) };
    default:
      return { w: imgW, h: imgH };
  }
}

/**
 * 降采样：支持三种模式
 * - average: 在线性 RGB 空间取块平均（适合照片，颜色平滑）
 * - center: 取每格中心像素（适合已有像素图/拼豆图纸，保留精确颜色）
 * - dominant: 多点采样取主导色（抗锯齿边缘更准，识别原图格子时推荐）
 */
export function pixelate(
  source: ImageData,
  pixelSize: number,
  ratio: AspectRatio,
  maxDim = 120,
  samplingMode: SamplingMode = 'average',
): PixelGrid {
  const srcW = source.width;
  const srcH = source.height;
  const data = source.data;

  let gridW = Math.max(1, Math.floor(srcW / pixelSize));
  const targetH = applyAspectRatio(gridW, Math.floor(srcH / pixelSize), ratio);
  let gridH = targetH.h;
  if (ratio === 'original') {
    gridH = Math.max(1, Math.floor(srcH / pixelSize));
  }

  if (gridW > maxDim) {
    const scale = maxDim / gridW;
    gridW = Math.floor(gridW * scale);
    gridH = Math.floor(gridH * scale);
  }
  gridW = Math.max(1, gridW);
  gridH = Math.max(1, gridH);

  const rgbs: [number, number, number][] = new Array(gridW * gridH);

  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      const x0 = Math.floor((gx * srcW) / gridW);
      const y0 = Math.floor((gy * srcH) / gridH);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * srcW) / gridW));
      const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * srcH) / gridH));

      if (samplingMode === 'center') {
        // 中心采样：取每格中心像素，保留精确颜色
        const cx = Math.floor((x0 + x1) / 2);
        const cy = Math.floor((y0 + y1) / 2);
        const idx = (cy * srcW + cx) * 4;
        rgbs[gy * gridW + gx] = [
          data[idx],
          data[idx + 1],
          data[idx + 2],
        ];
      } else if (samplingMode === 'dominant') {
        // 主导色提取：多点采样，量化到色桶，取出现最多的色桶代表色
        // 对抗锯齿边缘效果最好：边缘混合色只占少数，主导色仍是主体色
        const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
        const step = Math.max(1, Math.floor(Math.max(x1 - x0, y1 - y0) / 5));
        for (let y = y0; y < y1; y += step) {
          for (let x = x0; x < x1; x += step) {
            const idx = (y * srcW + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            // 量化到 32 级色桶（每通道 8 档）
            const key = `${r >> 5},${g >> 5},${b >> 5}`;
            const entry = buckets.get(key);
            if (entry) {
              entry.count++;
            } else {
              buckets.set(key, { r, g, b, count: 1 });
            }
          }
        }
        // 取计数最多的色桶
        let bestBucket: { r: number; g: number; b: number; count: number } | null = null;
        for (const entry of buckets.values()) {
          if (!bestBucket || entry.count > bestBucket.count) {
            bestBucket = entry;
          }
        }
        rgbs[gy * gridW + gx] = bestBucket
          ? [bestBucket.r, bestBucket.g, bestBucket.b]
          : [0, 0, 0];
      } else {
        // 线性空间块平均
        let lr = 0;
        let lg = 0;
        let lb = 0;
        let count = 0;
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const idx = (y * srcW + x) * 4;
            lr += srgbToLinear(data[idx]);
            lg += srgbToLinear(data[idx + 1]);
            lb += srgbToLinear(data[idx + 2]);
            count++;
          }
        }
        count = Math.max(1, count);
        rgbs[gy * gridW + gx] = [
          linearToSrgb(lr / count),
          linearToSrgb(lg / count),
          linearToSrgb(lb / count),
        ];
      }
    }
  }

  return { width: gridW, height: gridH, rgbs };
}

// ─── K-Means 聚类选色 ────────────────────────────────────────────

/**
 * 用 K-Means 聚类图像像素颜色，找到 N 个主色簇心，
 * 再为每个簇心匹配最近的拼豆色，取这些拼豆色作为限定色板。
 *
 * 比旧的"频率法"好在：直接分析图像色彩分布，不会因初次匹配错误而丢失颜色。
 */
function limitPaletteByKMeans(
  grid: PixelGrid,
  fullCache: BeadLabEntry[],
  limit: number,
): BeadLabEntry[] {
  if (limit <= 0 || limit >= fullCache.length) return fullCache;

  const { rgbs } = grid;
  const n = rgbs.length;

  // 采样：如果像素太多，随机采样加速
  const sampleSize = Math.min(n, 2000);
  const step = Math.max(1, Math.floor(n / sampleSize));
  const samples: [number, number, number][] = [];
  for (let i = 0; i < n; i += step) {
    samples.push(rgbs[i]);
  }

  const k = Math.min(limit, samples.length);

  // 初始化簇心：用 K-Means++ 策略
  const centroids: [number, number, number][] = [];
  // 第一个簇心随机选
  centroids.push([...samples[Math.floor(Math.random() * samples.length)]]);

  for (let c = 1; c < k; c++) {
    // 计算每个样本到最近簇心的距离
    let totalDist = 0;
    const dists = samples.map((s) => {
      let minDist = Infinity;
      for (const cen of centroids) {
        const dr = s[0] - cen[0];
        const dg = s[1] - cen[1];
        const db = s[2] - cen[2];
        const d = dr * dr + dg * dg + db * db;
        if (d < minDist) minDist = d;
      }
      totalDist += minDist;
      return minDist;
    });
    // 按距离平方的概率选下一个簇心
    const r = Math.random() * totalDist;
    let acc = 0;
    for (let i = 0; i < samples.length; i++) {
      acc += dists[i];
      if (acc >= r) {
        centroids.push([...samples[i]]);
        break;
      }
    }
  }

  // 迭代 K-Means
  const assignments = new Int32Array(samples.length);
  const MAX_ITER = 12;
  for (let iter = 0; iter < MAX_ITER; iter++) {
    let changed = false;

    // 分配
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let bestCluster = 0;
      let bestDist = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const cen = centroids[c];
        const dr = s[0] - cen[0];
        const dg = s[1] - cen[1];
        const db = s[2] - cen[2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDist) {
          bestDist = d;
          bestCluster = c;
        }
      }
      if (assignments[i] !== bestCluster) {
        assignments[i] = bestCluster;
        changed = true;
      }
    }

    if (!changed && iter > 0) break;

    // 更新簇心
    const sums: number[][] = Array.from({ length: k }, () => [0, 0, 0, 0]);
    for (let i = 0; i < samples.length; i++) {
      const c = assignments[i];
      sums[c][0] += samples[i][0];
      sums[c][1] += samples[i][1];
      sums[c][2] += samples[i][2];
      sums[c][3]++;
    }
    for (let c = 0; c < k; c++) {
      if (sums[c][3] > 0) {
        centroids[c] = [
          sums[c][0] / sums[c][3],
          sums[c][1] / sums[c][3],
          sums[c][2] / sums[c][3],
        ];
      }
    }
  }

  // 为每个簇心找最近的拼豆色（用 OKLab 加权距离）
  const selectedIds = new Set<string>();
  for (const cen of centroids) {
    const entry = findNearestBead(
      Math.round(cen[0]),
      Math.round(cen[1]),
      Math.round(cen[2]),
      fullCache,
    );
    selectedIds.add(entry.bead.id);
  }

  return fullCache.filter((e) => selectedIds.has(e.bead.id));
}

// ─── 抖动 ────────────────────────────────────────────────────────

// Floyd-Steinberg 抖动
function floydSteinberg(
  grid: PixelGrid,
  cache: BeadLabEntry[],
  matchMode: MatchMode = 'oklab',
): (string | null)[] {
  const { width, height, rgbs } = grid;
  const buf = new Float32Array(width * height * 3);
  for (let i = 0; i < rgbs.length; i++) {
    buf[i * 3] = rgbs[i][0];
    buf[i * 3 + 1] = rgbs[i][1];
    buf[i * 3 + 2] = rgbs[i][2];
  }

  const cells: (string | null)[] = new Array(width * height).fill(null);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const r = buf[idx * 3];
      const g = buf[idx * 3 + 1];
      const b = buf[idx * 3 + 2];

      const entry = findNearest(
        Math.max(0, Math.min(255, r)),
        Math.max(0, Math.min(255, g)),
        Math.max(0, Math.min(255, b)),
        cache,
        matchMode,
      );
      cells[idx] = entry.bead.id;

      const er = r - entry.bead.rgb[0];
      const eg = g - entry.bead.rgb[1];
      const eb = b - entry.bead.rgb[2];

      const distribute = (nx: number, ny: number, w: number) => {
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
        const ni = ny * width + nx;
        buf[ni * 3] += er * w;
        buf[ni * 3 + 1] += eg * w;
        buf[ni * 3 + 2] += eb * w;
      };
      distribute(x + 1, y, 7 / 16);
      distribute(x - 1, y + 1, 3 / 16);
      distribute(x, y + 1, 5 / 16);
      distribute(x + 1, y + 1, 1 / 16);
    }
  }
  return cells;
}

// Bayer 抖动（4x4 有序抖动）
const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function bayerDither(
  grid: PixelGrid,
  cache: BeadLabEntry[],
  matchMode: MatchMode = 'oklab',
): (string | null)[] {
  const { width, height, rgbs } = grid;
  const cells: (string | null)[] = new Array(width * height).fill(null);
  const strength = 40;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const threshold = (BAYER_4[y % 4][x % 4] / 16 - 0.5) * strength;
      const r = Math.max(0, Math.min(255, rgbs[idx][0] + threshold));
      const g = Math.max(0, Math.min(255, rgbs[idx][1] + threshold));
      const b = Math.max(0, Math.min(255, rgbs[idx][2] + threshold));
      const entry = findNearest(r, g, b, cache, matchMode);
      cells[idx] = entry.bead.id;
    }
  }
  return cells;
}

// ─── 主流程 ──────────────────────────────────────────────────────

export function matchToBeads(
  grid: PixelGrid,
  paletteColors: BeadColor[],
  colorCount: number,
  dithering: Dithering,
  matchMode: MatchMode = 'ciede2000',
): BeadGrid {
  const fullCache = buildLabCache(paletteColors);
  // K-Means 选色（替代旧的频率法）
  const cache =
    colorCount > 0 && colorCount < paletteColors.length
      ? limitPaletteByKMeans(grid, fullCache, colorCount)
      : fullCache;

  let cells: (string | null)[];
  if (dithering === 'floyd-steinberg') {
    cells = floydSteinberg(grid, cache, matchMode);
  } else if (dithering === 'bayer') {
    cells = bayerDither(grid, cache, matchMode);
  } else {
    cells = grid.rgbs.map(([r, g, b]) =>
      findNearest(r, g, b, cache, matchMode).bead.id,
    );
  }

  return { width: grid.width, height: grid.height, cells };
}

// 计算 MARD（Mean Absolute Relative Difference）颜色匹配误差
export function computeMard(
  pixelGrid: PixelGrid,
  beadGrid: BeadGrid,
  paletteColors: BeadColor[],
): number {
  const colorMap = new Map(paletteColors.map((c) => [c.id, c]));
  const len = Math.min(pixelGrid.rgbs.length, beadGrid.cells.length);
  let total = 0;
  let count = 0;
  for (let i = 0; i < len; i++) {
    const id = beadGrid.cells[i];
    if (!id) continue;
    const bead = colorMap.get(id);
    if (!bead) continue;
    const [r, g, b] = pixelGrid.rgbs[i];
    const dist = oklabDistance(
      rgbToOklab(r, g, b),
      rgbToOklab(bead.rgb[0], bead.rgb[1], bead.rgb[2]),
    );
    total += dist;
    count++;
  }
  if (count === 0) return 0;
  // 放大 1000 倍以匹配参考站数值范围（约 50 ~ 400）
  return Math.round((total / count) * 1000);
}

// 统计拼豆数量
export function countBeads(
  grid: BeadGrid,
  paletteColors: BeadColor[],
): { bead: BeadColor; count: number }[] {
  const map = new Map<string, number>();
  for (const cell of grid.cells) {
    if (!cell) continue;
    map.set(cell, (map.get(cell) ?? 0) + 1);
  }
  const colorMap = new Map(paletteColors.map((c) => [c.id, c]));
  const result: { bead: BeadColor; count: number }[] = [];
  for (const [id, count] of map) {
    const bead = colorMap.get(id);
    if (bead) result.push({ bead, count });
  }
  result.sort((a, b) => b.count - a.count);
  return result;
}

// ─── 色彩对应分析 ────────────────────────────────────────────────

/**
 * 计算每个匹配色的色彩对应质量。
 * 对每种拼豆色，找出原图中所有被匹配到该色的像素，
 * 计算它们的平均 RGB 与匹配色之间的 OKLab 色差和相似度。
 */
export function computeColorAccuracy(
  pixelGrid: PixelGrid,
  beadGrid: BeadGrid,
  paletteColors: BeadColor[],
): ColorAccuracy[] {
  // 按 beadId 分组，收集原图像素 RGB
  const groups = new Map<
    string,
    { rs: number[]; gs: number[]; bs: number[]; count: number }
  >();

  const len = Math.min(pixelGrid.rgbs.length, beadGrid.cells.length);
  for (let i = 0; i < len; i++) {
    const beadId = beadGrid.cells[i];
    if (!beadId) continue;
    const [r, g, b] = pixelGrid.rgbs[i];
    let group = groups.get(beadId);
    if (!group) {
      group = { rs: [], gs: [], bs: [], count: 0 };
      groups.set(beadId, group);
    }
    group.rs.push(r);
    group.gs.push(g);
    group.bs.push(b);
    group.count++;
  }

  const colorMap = new Map(paletteColors.map((c) => [c.id, c]));
  const results: ColorAccuracy[] = [];

  for (const [beadId, group] of groups) {
    const bead = colorMap.get(beadId);
    if (!bead) continue;

    // 计算平均 RGB
    const avg = (arr: number[]) =>
      Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
    const avgRgb: [number, number, number] = [
      avg(group.rs),
      avg(group.gs),
      avg(group.bs),
    ];

    const { deltaE, similarity, grade } = computeSimilarity(avgRgb, bead.rgb);

    results.push({
      bead,
      count: group.count,
      avgOriginalRgb: avgRgb,
      matchedRgb: bead.rgb,
      deltaE,
      similarity,
      grade,
    });
  }

  // 按色差从大到小排序（最差的在最前面）
  results.sort((a, b) => b.deltaE - a.deltaE);
  return results;
}

// ─── 色彩吸附 ────────────────────────────────────────────────────

/**
 * 色彩吸附：将 pixelGrid 中的每个颜色与色板对比，
 * 如果距离小于阈值，直接替换为色板的精确值。
 * 用于"识别原图格子"模式：原图本来就是拼豆图纸，
 * 颜色应该精确等于某个色板色，吸附后匹配更准确。
 */
export function snapColorsToPalette(
  grid: PixelGrid,
  paletteColors: BeadColor[],
  threshold = 0.08,
): PixelGrid {
  const cache = buildLabCache(paletteColors);
  const snapped = grid.rgbs.map(([r, g, b]) => {
    const entry = findNearestBead(r, g, b, cache);
    // 如果距离小于阈值，吸附到色板精确值
    const targetLab = rgbToOklab(r, g, b);
    const dist = oklabDistance(targetLab, entry.lab);
    if (dist < threshold) {
      return [...entry.bead.rgb] as [number, number, number];
    }
    return [r, g, b] as [number, number, number];
  });

  return { width: grid.width, height: grid.height, rgbs: snapped };
}

// ─── 逐格色彩误差分析 ─────────────────────────────────────────────

/**
 * 将原图切分成与 beadGrid 对应的小块，计算每一格的平均原色与匹配 bead 色之间的色差。
 * 用于「识别原图格子」时评估每个小块的色彩符合度。
 */
export function computeCellErrors(
  source: ImageData,
  beadGrid: BeadGrid,
  paletteColors: BeadColor[],
): CellError[] {
  const { width, height, cells } = beadGrid;
  const srcW = source.width;
  const srcH = source.height;
  const data = source.data;
  const colorMap = new Map(paletteColors.map((c) => [c.id, c]));

  const errors: CellError[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const beadId = cells[y * width + x];
      if (!beadId) continue;
      const bead = colorMap.get(beadId);
      if (!bead) continue;

      // 当前 cell 对应的原图区域
      const x0 = Math.floor((x * srcW) / width);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * srcW) / width));
      const y0 = Math.floor((y * srcH) / height);
      const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * srcH) / height));

      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          const idx = (py * srcW + px) * 4;
          r += data[idx];
          g += data[idx + 1];
          b += data[idx + 2];
          count++;
        }
      }
      count = Math.max(1, count);
      const avgRgb: [number, number, number] = [r / count, g / count, b / count];

      const deltaE = computeSimilarity(avgRgb, bead.rgb).deltaE;

      errors.push({
        x,
        y,
        originalRgb: avgRgb,
        matchedRgb: bead.rgb,
        deltaE,
      });
    }
  }

  return errors;
}

// ─── 多尺寸扫描推荐 ───────────────────────────────────────────────

/**
 * 连续扫描多个尺寸，将原图切分成高像素小块并检测与原图的色彩符合度，
 * 返回分类好的推荐尺寸列表。
 *
 * 参考 dazzlebean / pindou 的做法：
 * - 原网格 / 整图原格：最贴合原图格子的尺寸
 * - 邻近优化：在规则网格附近微调，使颜色误差（MARD）更小
 * - 省格：豆数较少、制作更快的方案
 * - 平衡拐点：在豆数和细节之间取得平衡
 * - 高保真平台：保留最多细节的方案
 *
 * 每个推荐项包含：格子宽高、pixelSize、豆数、颜色数、细节%、MARD、多标签。
 */
export function scanOptimalSizes(
  source: ImageData,
  paletteColors: BeadColor[],
  options: {
    maxDim?: number;
    samplingMode?: SamplingMode;
    matchMode?: MatchMode;
    colorCount?: number;
    dithering?: Dithering;
    maxScanPoints?: number;
  } = {},
): ScannedSize[] {
  const maxDim = options.maxDim ?? 200;
  const samplingMode = options.samplingMode ?? 'average';
  const matchMode = options.matchMode ?? 'ciede2000';
  const colorCount = options.colorCount ?? 0;
  const dithering = options.dithering ?? 'none';
  const maxScanPoints = options.maxScanPoints ?? 127;

  const srcW = source.width;
  const srcH = source.height;
  const minSide = Math.min(srcW, srcH);

  // 扫描范围
  const minGrid = 8;
  const maxGrid = Math.max(minGrid, Math.min(maxDim, Math.floor(minSide / 2)));

  // 检测原图是否为已有像素图/拼豆图纸
  const detectedSize = detectPixelArt(source);
  const detectedGridW = detectedSize > 0 ? Math.max(minGrid, Math.round(srcW / detectedSize)) : 0;

  // 生成连续扫描点：从 minGrid 到 maxGrid，步进 1，总量不超过 maxScanPoints
  const scanPoints: number[] = [];
  if (detectedGridW > 0) {
    scanPoints.push(detectedGridW);
  }
  const range = maxGrid - minGrid + 1;
  const step = Math.max(1, Math.floor(range / maxScanPoints));
  for (let gridW = minGrid; gridW <= maxGrid; gridW += step) {
    scanPoints.push(gridW);
  }

  // 去重并排序
  const uniquePoints = Array.from(new Set(scanPoints)).sort((a, b) => a - b);

  const candidates: ScannedSize[] = [];

  for (const gridW of uniquePoints) {
    const pixelSize = srcW / gridW;
    const gridH = Math.max(1, Math.round(srcH / pixelSize));

    try {
      // 将原图切分成 gridW x gridH 个小块，采样后匹配拼豆色
      const grid = pixelate(source, pixelSize, 'original', maxDim, samplingMode);
      const matched = matchToBeads(grid, paletteColors, colorCount, dithering, matchMode);

      const beadCount = matched.cells.filter(Boolean).length;
      const colorIds = new Set(matched.cells.filter(Boolean));
      const mard = computeMard(grid, matched, paletteColors);
      // 细节分：基于 MARD，归一化到 0-100（MARD 越小，细节保留越好）
      const detailScore = Math.max(0, Math.min(100, Math.round(100 * (1 - mard / 500))));

      candidates.push({
        width: grid.width,
        height: grid.height,
        pixelSize,
        beadCount,
        colorCount: colorIds.size,
        detailScore,
        mard,
        mode: 'regular' as ScanMode,
        label: `${gridW} x ${gridH}`,
        tags: [],
      });
    } catch {
      // 忽略异常候选
    }
  }

  if (candidates.length === 0) return [];

  // 按细节分排序并归一化
  candidates.sort((a, b) => b.detailScore - a.detailScore);
  const bestDetail = candidates[0].detailScore;
  for (const c of candidates) {
    c.detailScore = bestDetail > 0 ? Math.round((c.detailScore / bestDetail) * 100) : 100;
  }

  const maxBead = Math.max(...candidates.map((c) => c.beadCount));

  // 辅助：标记已选
  const pickedSet = new Set<string>();
  const markPicked = (c: ScannedSize) => pickedSet.add(`${c.width}x${c.height}`);
  const alreadyPicked = (c: ScannedSize) => pickedSet.has(`${c.width}x${c.height}`);

  const picks: ScannedSize[] = [];

  // 1. regular / 原网格 / 整图原格
  let regular: ScannedSize;
  if (detectedGridW > 0) {
    regular =
      candidates.find((c) => Math.abs(c.width - detectedGridW) <= 1) ?? candidates[0];
  } else {
    // 未检测到网格：选细节分最高且 pixelSize 最接近整数的
    regular = candidates.reduce((best, cur) => {
      if (cur.detailScore > best.detailScore + 2) return cur;
      const curRound = Math.abs(cur.pixelSize - Math.round(cur.pixelSize));
      const bestRound = Math.abs(best.pixelSize - Math.round(best.pixelSize));
      return curRound < bestRound ? cur : best;
    }, candidates[0]);
  }
  regular.mode = 'regular';
  regular.label = detectedGridW > 0 ? '原网格' : '整图原格';
  regular.tags = detectedGridW > 0 ? ['原网格'] : ['整图原格', '原网格'];
  markPicked(regular);
  picks.push(regular);

  // 2. neighbor / 邻近优化：在 regular ±2 范围内找 MARD 最小的
  const neighbors = candidates.filter(
    (c) =>
      !alreadyPicked(c) &&
      Math.abs(c.width - regular.width) <= 2 &&
      Math.abs(c.height - regular.height) <= 2,
  );
  if (neighbors.length > 0) {
    const neighbor = neighbors.reduce((best, cur) => (cur.mard < best.mard ? cur : best), neighbors[0]);
    neighbor.mode = 'neighbor';
    neighbor.label = '邻近优化';
    neighbor.tags = detectedGridW > 0 ? ['原网格', '邻近优化'] : ['整图原格', '邻近优化'];
    markPicked(neighbor);
    picks.push(neighbor);
  }

  // 3. highFidelity / 高保真平台：在剩余候选中细节分最高
  const remainingForHiFi = candidates.filter((c) => !alreadyPicked(c));
  if (remainingForHiFi.length > 0) {
    const highFidelity = remainingForHiFi.reduce(
      (best, cur) => (cur.detailScore > best.detailScore ? cur : best),
      remainingForHiFi[0],
    );
    highFidelity.mode = 'highFidelity';
    highFidelity.label = '高保真平台';
    highFidelity.tags = ['高保真平台'];
    markPicked(highFidelity);
    picks.push(highFidelity);
  }

  // 4. balance / 平衡拐点：细节分与豆数折中
  const remainingForBalance = candidates.filter((c) => !alreadyPicked(c));
  if (remainingForBalance.length > 0) {
    const balance = remainingForBalance.reduce((best, cur) => {
      const bestScore = best.detailScore * 0.5 + (1 - best.beadCount / maxBead) * 50;
      const curScore = cur.detailScore * 0.5 + (1 - cur.beadCount / maxBead) * 50;
      return curScore > bestScore ? cur : best;
    }, remainingForBalance[0]);
    balance.mode = 'balance';
    balance.label = '平衡拐点';
    balance.tags = ['平衡拐点'];
    markPicked(balance);
    picks.push(balance);
  }

  // 5. small / 省格：豆数较少但细节分仍较高的方案
  const remainingForSmall = candidates.filter((c) => !alreadyPicked(c));
  const smallCandidates = remainingForSmall.filter((c) => c.beadCount <= maxBead * 0.55);
  if (smallCandidates.length > 0) {
    const small = smallCandidates.reduce(
      (best, cur) => (cur.detailScore > best.detailScore ? cur : best),
      smallCandidates[0],
    );
    small.mode = 'small';
    small.label = '省格';
    small.tags = ['省格'];
    markPicked(small);
    picks.push(small);
  }

  // 按细节分降序展示，高保真和原网格优先
  return picks.sort((a, b) => b.detailScore - a.detailScore);
}
