import type { BeadColor, MatchMode } from '@/types';

// sRGB -> OKLab 转换（感知均匀颜色空间，比 RGB 欧氏距离更贴合人眼）
// 参考：Björn Ottosson 的 OKLab 论文

function srgbToLinear(c: number): number {
  const cs = c / 255;
  return cs <= 0.04045 ? cs / 12.92 : Math.pow((cs + 0.055) / 1.055, 2.4);
}

export interface OkLab {
  L: number;
  a: number;
  b: number;
}

export function rgbToOklab(r: number, g: number, b: number): OkLab {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return {
    L: 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  };
}

// OKLab 空间下的加权距离
// 人眼对亮度（L）差异比对色度（a,b）更敏感，给 L 更高权重
// 权重参考 colour-science 实践经验：L×1.0, a×0.75, b×0.75
export function oklabDistance(c1: OkLab, c2: OkLab): number {
  const dL = (c1.L - c2.L) * 1.0;
  const da = (c1.a - c2.a) * 0.75;
  const db = (c1.b - c2.b) * 0.75;
  return Math.sqrt(dL * dL + da * da + db * db);
}

// 纯欧氏距离（不加权），备用
export function oklabDistanceRaw(c1: OkLab, c2: OkLab): number {
  const dL = c1.L - c2.L;
  const da = c1.a - c2.a;
  const db = c1.b - c2.b;
  return Math.sqrt(dL * dL + da * da + db * db);
}

// ─── CIE Lab + CIEDE2000（修复「绿色变灰」的核心） ───────────────
// 原算法缺陷：在 RGB 空间算欧氏距离时亮度权重过高、色相被忽略，
// 且中性色（灰）与彩色混在同一池子竞争，低饱和绿常被「更近的灰」抢走。
// 改用 CIE Lab + CIEDE2000，并对灰度/彩色通道做分离，可根治该问题。

export interface Lab {
  L: number;
  a: number;
  b: number;
}

// sRGB(0-255) → CIE Lab（D65 白点）
export function rgbToLab(r: number, g: number, b: number): Lab {
  const rl = srgbToLinear(r);
  const gl = srgbToLinear(g);
  const bl = srgbToLinear(b);

  const x = 0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl;
  const y = 0.2126729 * rl + 0.7151522 * gl + 0.072175 * bl;
  const z = 0.0193339 * rl + 0.119192 * gl + 0.9503041 * bl;

  const xn = 0.95047;
  const yn = 1.0;
  const zn = 1.08883;
  const fx = x > 0.008856 * xn ? Math.cbrt(x / xn) : (7.787 * x) / xn + 16 / 116;
  const fy = y > 0.008856 * yn ? Math.cbrt(y / yn) : (7.787 * y) / yn + 16 / 116;
  const fz = z > 0.008856 * zn ? Math.cbrt(z / zn) : (7.787 * z) / zn + 16 / 116;

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

// CIEDE2000 色差 ΔE00（感知最均匀，对色相/饱和度高度敏感）
export function ciede2000(l1: Lab, l2: Lab): number {
  const C1 = Math.sqrt(l1.a * l1.a + l1.b * l1.b);
  const C2 = Math.sqrt(l2.a * l2.a + l2.b * l2.b);
  const Cbar = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cbar ** 7 / (Cbar ** 7 + 25 ** 7)));
  const a1p = l1.a * (1 + G);
  const a2p = l2.a * (1 + G);
  const C1p = Math.sqrt(a1p * a1p + l1.b * l1.b);
  const C2p = Math.sqrt(a2p * a2p + l2.b * l2.b);
  const Cbarp = (C1p + C2p) / 2;

  const hue = (ap: number, bp: number): number => {
    if (ap === 0 && bp === 0) return 0;
    let h = (Math.atan2(bp, ap) * 180) / Math.PI;
    if (h < 0) h += 360;
    return h;
  };
  const h1p = hue(a1p, l1.b);
  const h2p = hue(a2p, l2.b);

  const dLp = l2.L - l1.L;
  const dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    let diff = h2p - h1p;
    if (diff > 180) diff -= 360;
    else if (diff < -180) diff += 360;
    dhp = diff;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp * Math.PI) / 360);

  let Hbarp = 0;
  if (C1p * C2p !== 0) {
    let diff = h2p - h1p;
    if (diff > 180) Hbarp = (h1p + h2p + 360) / 2;
    else if (diff < -180) Hbarp = (h1p + h2p - 360) / 2;
    else Hbarp = (h1p + h2p) / 2;
    if (Hbarp >= 360) Hbarp -= 360;
  } else {
    Hbarp = h1p + h2p;
  }

  const T =
    1 -
    0.17 * Math.cos(((Hbarp - 30) * Math.PI) / 180) +
    0.24 * Math.cos(((2 * Hbarp) * Math.PI) / 180) +
    0.32 * Math.cos(((3 * Hbarp + 6) * Math.PI) / 180) -
    0.2 * Math.cos(((4 * Hbarp - 63) * Math.PI) / 180);

  const Lbar = (l1.L + l2.L) / 2;
  const SL = 1 + (0.015 * (Lbar - 50) ** 2) / Math.sqrt(20 + (Lbar - 50) ** 2);
  const SC = 1 + 0.045 * Cbarp;
  const SH = 1 + 0.015 * Cbarp * T;
  const RT =
    -2 *
    Math.sqrt(Cbarp ** 7 / (Cbarp ** 7 + 25 ** 7)) *
    Math.sin(((60 * Math.exp(-(((Hbarp - 275) / 25) ** 2)) * Math.PI) / 180));

  const tL = dLp / SL;
  const tC = dCp / SC;
  const tH = dHp / SH;
  return Math.sqrt(tL * tL + tC * tC + tH * tH + RT * tC * tH);
}

// 中性色判定：OKLab chroma（色度）低于阈值即视为「灰阶通道」。
// 阈值 0.022 对应极淡的色偏；白/黑/纯灰 chroma≈0，明显 tint 的绿/蓝等远大于此。
export function isNeutralOklab(lab: OkLab, threshold = 0.022): boolean {
  const chroma = Math.sqrt(lab.a * lab.a + lab.b * lab.b);
  return chroma < threshold;
}

// 跨通道兜底阈值（按匹配模式取值）：同通道匹配已很差才允许跨通道
const CROSS_CHANNEL_POOR: Record<MatchMode, number> = {
  ciede2000: 30,
  oklab: 0.18,
  hsl: 0.6,
};

// ─── HSL 色彩空间工具（来自 Color Toolkit 的色彩科学） ──────────

export interface HSL {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
}

export function rgbToHsl(r: number, g: number, b: number): HSL {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const max = Math.max(rr, gg, bb);
  const min = Math.min(rr, gg, bb);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;

  if (delta !== 0) {
    s = delta / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case rr:
        h = ((gg - bb) / delta) % 6;
        break;
      case gg:
        h = (bb - rr) / delta + 2;
        break;
      case bb:
        h = (rr - gg) / delta + 4;
        break;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

/**
 * HSL 加权距离。
 * 色调（H）差异用环形距离计算（0-360 是环形的）。
 * 权重：H×1.0, S×0.5, L×0.8 —— 色调最重要，亮度次之，饱和度最低。
 * 这个权重设计参考了 Color Toolkit 的 HSL 色彩分析实践。
 *
 * HSL 距离在某些场景比 OKLab 更直观：
 * - 纯色调区分（如区分不同蓝色）
 * - 色相偏移检测
 */
export function hslDistance(c1: HSL, c2: HSL): number {
  // 环形色调距离
  let dh = Math.abs(c1.h - c2.h);
  if (dh > 180) dh = 360 - dh;
  // 归一化到 0-1
  const dhNorm = dh / 180;
  const dsNorm = Math.abs(c1.s - c2.s) / 100;
  const dlNorm = Math.abs(c1.l - c2.l) / 100;

  // 加权：H 最重要的前提是 S 不能太低（灰色色调无意义）
  // 如果两个颜色饱和度都很低，降低 H 权重
  const minS = Math.min(c1.s, c2.s);
  const hWeight = minS < 10 ? 0.1 : 1.0;

  return Math.sqrt(
    Math.pow(dhNorm * hWeight, 2) * 3.0 +
      Math.pow(dlNorm * 0.8, 2) +
      Math.pow(dsNorm * 0.5, 2),
  );
}

// ─── 色板缓存 ────────────────────────────────────────────────────

// 预计算色板的 OKLab / HSL / CIE Lab 值，并标记是否为中性（灰阶）色
export interface BeadLabEntry {
  bead: BeadColor;
  lab: OkLab; // OKLab（感知均匀）
  hsl: HSL;
  lab2: Lab; // CIE Lab（用于 CIEDE2000）
  neutral: boolean; // 是否灰阶通道（白/黑/灰等）
}

export function buildLabCache(colors: BeadColor[]): BeadLabEntry[] {
  return colors.map((bead) => {
    const lab = rgbToOklab(bead.rgb[0], bead.rgb[1], bead.rgb[2]);
    return {
      bead,
      lab,
      hsl: rgbToHsl(bead.rgb[0], bead.rgb[1], bead.rgb[2]),
      lab2: rgbToLab(bead.rgb[0], bead.rgb[1], bead.rgb[2]),
      neutral: isNeutralOklab(lab),
    };
  });
}

/**
 * 查找最近色——核心修复点：
 * 1. 支持 CIEDE2000（对色相/饱和度敏感）；
 * 2. 灰度/彩色通道分离：彩色像素只在「彩色色板」里找，中性像素只在
 *    「灰阶色板」里找，避免低饱和绿被更近的灰抢走；
 * 3. 仅在同通道匹配极差、且跨通道明显更近时才允许跨通道（兜底）。
 */
export function findNearest(
  r: number,
  g: number,
  b: number,
  cache: BeadLabEntry[],
  mode: MatchMode = 'ciede2000',
): BeadLabEntry {
  if (cache.length === 0) {
    throw new Error('色板为空，无法匹配');
  }
  const ok = rgbToOklab(r, g, b);
  const targetNeutral = isNeutralOklab(ok);

  // 通道分离：选同通道子池
  let pool = cache;
  if (targetNeutral) {
    const neu = cache.filter((e) => e.neutral);
    if (neu.length) pool = neu;
  } else {
    const chr = cache.filter((e) => !e.neutral);
    if (chr.length) pool = chr;
  }

  const tLab = mode === 'ciede2000' ? rgbToLab(r, g, b) : null;
  const tHsl = mode === 'hsl' ? rgbToHsl(r, g, b) : null;

  const distOf = (e: BeadLabEntry): number => {
    if (mode === 'ciede2000') return ciede2000(tLab!, e.lab2);
    if (mode === 'hsl') return hslDistance(tHsl!, e.hsl);
    return oklabDistance(ok, e.lab);
  };

  let best = pool[0];
  let bestDist = distOf(best);
  for (let i = 1; i < pool.length; i++) {
    const d = distOf(pool[i]);
    if (d < bestDist) {
      bestDist = d;
      best = pool[i];
    }
  }

  // 跨通道兜底：同通道匹配很差时才考虑跨通道，且必须明显更近
  const poor = CROSS_CHANNEL_POOR[mode];
  if (bestDist > poor) {
    let fb = cache[0];
    let fbDist = distOf(cache[0]);
    for (let i = 1; i < cache.length; i++) {
      const d = distOf(cache[i]);
      if (d < fbDist) {
        fbDist = d;
        fb = cache[i];
      }
    }
    if (fbDist < bestDist * 0.6) best = fb;
  }

  return best;
}

// 兼容旧调用：OKLab 加权距离 + 通道分离（用于色彩吸附等场景）
export function findNearestBead(
  r: number,
  g: number,
  b: number,
  cache: BeadLabEntry[],
): BeadLabEntry {
  return findNearest(r, g, b, cache, 'oklab');
}

// ─── 色彩相似度计算 ──────────────────────────────────────────────

/**
 * 计算 OKLab 色差并转换为相似度百分比和评级。
 * OKLab 距离约 0.0-1.0+，其中：
 * - < 0.01 = 几乎不可分辨
 * - < 0.05 = 轻微差异
 * - < 0.15 = 明显差异但可接受
 * - > 0.15 = 差异较大
 */
export function computeSimilarity(
  originalRgb: [number, number, number],
  matchedRgb: [number, number, number],
): { deltaE: number; similarity: number; grade: 'excellent' | 'good' | 'fair' | 'poor' } {
  const lab1 = rgbToOklab(originalRgb[0], originalRgb[1], originalRgb[2]);
  const lab2 = rgbToOklab(matchedRgb[0], matchedRgb[1], matchedRgb[2]);
  const deltaE = oklabDistance(lab1, lab2);

  // 转换为相似度百分比：deltaE 0→100%, 0.3→0%
  const similarity = Math.max(0, Math.round(100 * (1 - deltaE / 0.3)));

  let grade: 'excellent' | 'good' | 'fair' | 'poor';
  if (deltaE < 0.03) grade = 'excellent';
  else if (deltaE < 0.08) grade = 'good';
  else if (deltaE < 0.15) grade = 'fair';
  else grade = 'poor';

  return { deltaE: Math.round(deltaE * 1000) / 1000, similarity, grade };
}
