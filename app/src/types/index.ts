// 拼豆颜色
export interface BeadColor {
  id: string; // 内部 id，如 'h1'
  code: string; // 显示编码，如 'H1'
  name: string; // 颜色名
  rgb: [number, number, number];
  hex: string;
}

// 色板（可插拔）
export interface BeadPalette {
  id: string; // 'hama' | 'perler' | 'custom'
  name: string; // 显示名称
  colors: BeadColor[];
}

export type AspectRatio =
  | 'original'
  | '1:1'
  | '4:3'
  | '3:4'
  | '16:9'
  | '9:16';

export type Dithering = 'none' | 'floyd-steinberg' | 'bayer';

// 采样模式：average = 块平均（适合照片），center = 中心采样（适合已有像素图），dominant = 主导色提取
export type SamplingMode = 'average' | 'center' | 'dominant';

// 颜色匹配算法：
// - oklab = 感知均匀空间（推荐）
// - hsl = HSL 加权（色调优先）
// - ciede2000 = CIE Lab + CIEDE2000 色差（对色相/饱和度最敏感，能避免低饱和绿被误判为灰）
export type MatchMode = 'oklab' | 'hsl' | 'ciede2000';

// 色彩方案预设
export type ColorScheme =
  | 'natural'    // 自然取色
  | 'bright'     // 明亮清透
  | 'soft'       // 柔和少斑块
  | 'contrast'   // 高对比
  | 'skin';      // 肤色优先

export interface RenderParams {
  pixelSize: number; // 像素块合并大小，越大越像素化（2-40）
  aspectRatio: AspectRatio;
  colorCount: number; // 颜色数量上限（0 = 不限制，用色板全部）
  dithering: Dithering;
  paletteId: string;
  showGrid: boolean;
  gridStrength: number; // 格线强度 0-100
  samplingMode: SamplingMode; // 采样模式
  colorScheme: ColorScheme; // 色彩方案预设
  matchMode: MatchMode; // 颜色匹配算法
  colorSnap: boolean; // 色彩吸附：识别原图格子时，将检测到的颜色吸附到最近的色板色
  // 图像预处理（-50 ~ 50，0 = 不调整）
  brightness: number;
  contrast: number;
  saturation: number;
  // 视图模式
  viewMode: ViewMode;
}

// 降采样后的原始像素网格（每格一个 rgb）
export interface PixelGrid {
  width: number;
  height: number;
  rgbs: [number, number, number][]; // 长度 = width*height
}

// 匹配后的拼豆网格（每格一个 beadId 或 null）
export interface BeadGrid {
  width: number;
  height: number;
  cells: (string | null)[]; // 长度 = width*height
}

export interface BeadCount {
  bead: BeadColor;
  count: number;
}

// 画布编辑工具
export type Tool = 'pan' | 'brush' | 'fill' | 'eraser' | 'picker';

// 视图模式：像素图 = 纯净色板色（无色号），拼豆图 = 色板色 + 放大后显示色号
export type ViewMode = 'pixel' | 'bead';

// 扫描推荐尺寸的分类
// - regular: 原网格 / 整图原格（最贴合原图格子的尺寸）
// - neighbor: 邻近优化（在规则网格附近微调，颜色误差最小）
// - balance: 平衡拐点（豆数与细节折中）
// - small: 省格 / 啃格（豆数最少，适合快速制作）
// - highFidelity: 高保真平台（保留最多细节）
export type ScanMode = 'regular' | 'neighbor' | 'balance' | 'small' | 'highFidelity';

// 扫描推荐的尺寸
export interface ScannedSize {
  width: number; // 格子宽
  height: number; // 格子高
  pixelSize: number; // 原图每格像素大小
  beadCount: number; // 总豆数
  colorCount: number; // 使用颜色数
  detailScore: number; // 细节保留分 0-100
  mard: number; // Mean Absolute Relative Difference（颜色匹配误差）
  mode: ScanMode;
  label: string; // 主标签
  tags: string[]; // 组合标签，如 ['整图原格', '邻近优化']
}

// 逐格色彩误差：用于评估某个尺寸下每个小块与原图的色彩符合度
export interface CellError {
  x: number;
  y: number;
  originalRgb: [number, number, number];
  matchedRgb: [number, number, number];
  deltaE: number;
}

// 色彩对应分析：每个匹配色的质量评分
export interface ColorAccuracy {
  bead: BeadColor;
  count: number;
  // 原图中该色区域的平均 RGB
  avgOriginalRgb: [number, number, number];
  // 匹配的拼豆色 RGB
  matchedRgb: [number, number, number];
  // OKLab 色差（越小越准）
  deltaE: number;
  // 相似度百分比（0-100，100 = 完美匹配）
  similarity: number;
  // 评级：'excellent' | 'good' | 'fair' | 'poor'
  grade: 'excellent' | 'good' | 'fair' | 'poor';
}
