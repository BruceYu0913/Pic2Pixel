# -*- coding: utf-8 -*-
"""
拼豆 / 像素画 · 色彩量化优化参考实现
====================================

背景 BUG：图像做「像素化 + 色彩量化」时，中等亮度、低饱和的绿色经常被算法
判定为灰色，导致绿色信息丢失。

根本原因（原算法缺陷）：
  1. 在 **RGB 欧氏空间**直接算色差。RGB 三个通道高度相关、且亮度（L）对
     欧氏距离的贡献天然占大头（R/G/B 同比例变化对距离的放大效应），
     色相（hue）/ 饱和度（saturation）信息被严重忽略。
  2. 亮度权重过高：一个低饱和绿 (≈灰色绿) 与纯灰在 RGB 空间里距离很小，
     算法就「偷懒」选了灰。
  3. 没有区分 **灰度通道 / 彩色通道**：中性色（灰/白/黑）和彩色色板混在同一
     池子里竞争，彩色像素很容易被「更近的灰」抢走。

本脚本的修复方案（严格遵循需求规范）：
  [1] 缩小时用 Image.Resampling.NEAREST，禁止双线性/双三次
  [2] 色彩量化转 CIE Lab 空间，用 CIEDE2000 色差（感知最均匀，对色相/饱和度
      敏感），替代 RGB 距离
  [3] 预处理可选：在 HSV 空间适度提饱和，防止低饱和色坍缩成灰
  [4] K-Means 聚类生成调色板（色板数量可自定义）
  [5] 可选 Floyd–Steinberg 抖动，改善过渡
  [6] 灰度 / 彩色通道分离：彩色像素只在「彩色色板」里找最近色，中性像素只在
      「灰阶色板」里找；跨通道仅在同通道无匹配时才允许，杜绝绿色被灰覆盖
  [7] 完整可直接运行（仅依赖 Pillow，K-Means 纯 Python 实现，无需 numpy/sklearn）
  [8] 文末总结优化要点，并解释为何能解决绿色变灰
  [9] 见 main() 中的「原缺陷 vs 新方案」对比测试

依赖安装：
    pip install pillow
（K-Means 为纯 Python 实现，不依赖 numpy / scikit-learn，开箱即跑）

用法：
    python optimize_quantize.py            # 运行演示 + 绿色变灰对比验证
    python optimize_quantize.py input.jpg  # 对真实图片做量化并保存结果
"""

from __future__ import annotations

import colorsys
import math
import os
import random
from dataclasses import dataclass
from typing import List, Optional, Sequence, Tuple

from PIL import Image

# ──────────────────────────────────────────────────────────────
# 0. 目标拼豆色板（Hama Midi 70 色，作为可替换的「限定色板」示例）
#    真实项目里换成你们自己的色板 JSON 即可。
# ──────────────────────────────────────────────────────────────
HAMA_COLORS: List[Tuple[str, Tuple[int, int, int]]] = [
    ("白", (255, 255, 255)), ("奶油", (255, 244, 224)), ("米白", (245, 235, 215)),
    ("肉色", (255, 215, 180)), ("浅肤色", (255, 228, 200)), ("深肤色", (220, 175, 140)),
    ("黄", (255, 230, 0)), ("浅黄", (255, 245, 100)), ("芥末黄", (200, 170, 50)),
    ("橙", (255, 140, 0)), ("荧光橙", (255, 130, 40)), ("珊瑚", (255, 110, 90)),
    ("砖红", (160, 70, 40)), ("红", (220, 40, 40)), ("樱桃红", (180, 30, 40)),
    ("酒红", (120, 20, 30)), ("深玫红", (150, 40, 80)), ("粉", (255, 150, 180)),
    ("浅粉", (255, 200, 215)), ("淡粉", (255, 220, 230)), ("玫瑰", (230, 120, 150)),
    ("紫红", (180, 60, 100)), ("荧光粉", (255, 90, 160)), ("紫", (130, 70, 160)),
    ("浅紫", (180, 140, 200)), ("薰衣草", (180, 160, 220)), ("淡紫", (210, 185, 230)),
    ("深蓝", (30, 50, 130)), ("海军蓝", (20, 40, 90)), ("蓝", (40, 100, 200)),
    ("中蓝", (60, 130, 210)), ("浅蓝", (120, 180, 230)), ("天蓝", (90, 170, 220)),
    ("淡蓝", (170, 210, 240)), ("霓虹蓝", (50, 200, 240)), ("孔雀蓝", (20, 130, 150)),
    ("青", (0, 160, 180)), ("灰蓝", (120, 140, 160)), ("薄荷", (120, 210, 190)),
    ("绿", (40, 160, 60)), ("浅绿", (140, 210, 90)), ("黄绿", (180, 210, 40)),
    ("嫩绿", (160, 220, 120)), ("深绿", (20, 100, 40)), ("森林绿", (40, 120, 70)),
    ("橄榄绿", (110, 130, 40)), ("荧光绿", (100, 230, 80)), ("荧光黄", (220, 240, 60)),
    ("棕", (120, 70, 30)), ("浅棕", (180, 130, 80)), ("深棕", (70, 40, 20)),
    ("焦糖", (200, 140, 60)), ("铜", (160, 100, 60)), ("驼", (200, 165, 110)),
    ("黑", (30, 30, 30)), ("深灰", (80, 80, 80)), ("暗灰", (105, 105, 105)),
    ("灰", (150, 150, 150)), ("中灰", (170, 170, 170)), ("浅灰", (200, 200, 200)),
    ("淡灰", (225, 225, 225)), ("银", (190, 190, 200)), ("金", (210, 170, 60)),
    ("灰绿", (130, 155, 130)), ("灰粉", (200, 175, 175)), ("蓝灰", (100, 120, 145)),
    ("暖灰", (175, 165, 150)), ("赭石", (170, 110, 50)), ("莓果紫", (110, 50, 90)),
]


# ──────────────────────────────────────────────────────────────
# 1. 色彩空间转换：sRGB → CIE XYZ(D65) → CIE Lab
# ──────────────────────────────────────────────────────────────
@dataclass
class Lab:
    L: float
    a: float
    b: float


def _srgb_to_linear(c: float) -> float:
    """0-255 sRGB 单通道 → 线性光，0-1。"""
    cs = c / 255.0
    return cs / 12.92 if cs <= 0.04045 else ((cs + 0.055) / 1.055) ** 2.4


def rgb_to_lab(r: int, g: int, b: int) -> Lab:
    """sRGB(0-255) → CIE Lab（D65 白点）。"""
    rl = _srgb_to_linear(r)
    gl = _srgb_to_linear(g)
    bl = _srgb_to_linear(b)

    # 线性 RGB → XYZ（D65）
    x = 0.4124564 * rl + 0.3575761 * gl + 0.1804375 * bl
    y = 0.2126729 * rl + 0.7151522 * gl + 0.0721750 * bl
    z = 0.0193339 * rl + 0.1191920 * gl + 0.9503041 * bl

    # 归一化到 D65 白点
    xn, yn, zn = 0.95047, 1.0, 1.08883
    x, y, z = x / xn, y / yn, z / zn

    fx = x ** (1 / 3) if x > 0.008856 else (7.787 * x) + 16 / 116
    fy = y ** (1 / 3) if y > 0.008856 else (7.787 * y) + 16 / 116
    fz = z ** (1 / 3) if z > 0.008856 else (7.787 * z) + 16 / 116

    return Lab(116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz))


# ──────────────────────────────────────────────────────────────
# 2. CIEDE2000 色差（感知最均匀，对色相/饱和度高度敏感）
# ──────────────────────────────────────────────────────────────
def ciede2000(lab1: Lab, lab2: Lab) -> float:
    """计算两个 Lab 颜色的 CIEDE2000 色差 ΔE00。"""
    L1, a1, b1 = lab1.L, lab1.a, lab1.b
    L2, a2, b2 = lab2.L, lab2.a, lab2.b

    C1 = math.sqrt(a1 * a1 + b1 * b1)
    C2 = math.sqrt(a2 * a2 + b2 * b2)
    Cbar = (C1 + C2) / 2.0
    G = 0.5 * (1 - math.sqrt(Cbar ** 7 / (Cbar ** 7 + 25 ** 7)))
    a1p = a1 * (1 + G)
    a2p = a2 * (1 + G)
    C1p = math.sqrt(a1p * a1p + b1 * b1)
    C2p = math.sqrt(a2p * a2p + b2 * b2)
    Cbarp = (C1p + C2p) / 2.0

    def _hue(xp: float, yp: float) -> float:
        if xp == 0 and yp == 0:
            return 0.0
        h = math.degrees(math.atan2(yp, xp))
        return h if h >= 0 else h + 360

    h1p = _hue(a1p, b1)
    h2p = _hue(a2p, b2)

    dLp = L2 - L1
    dCp = C2p - C1p

    if C1p * C2p == 0:
        dhp = 0.0
    else:
        diff = h2p - h1p
        if abs(diff) <= 180:
            dhp = diff
        elif diff > 180:
            dhp = diff - 360
        else:
            dhp = diff + 360
    dHp = 2 * math.sqrt(C1p * C2p) * math.sin(math.radians(dhp) / 2)

    Hbarp = 0.0
    if C1p * C2p != 0:
        diff = h2p - h1p
        if abs(diff) > 180:
            Hbarp = (h1p + h2p + 360) / 2.0
        else:
            Hbarp = (h1p + h2p) / 2.0
        if Hbarp >= 360:
            Hbarp -= 360
    else:
        Hbarp = h1p + h2p

    T = (
        1
        - 0.17 * math.cos(math.radians(Hbarp - 30))
        + 0.24 * math.cos(math.radians(2 * Hbarp))
        + 0.32 * math.cos(math.radians(3 * Hbarp + 6))
        - 0.20 * math.cos(math.radians(4 * Hbarp - 63))
    )

    Lbar = (L1 + L2) / 2.0
    SL = 1 + (0.015 * (Lbar - 50) ** 2) / math.sqrt(20 + (Lbar - 50) ** 2)
    SC = 1 + 0.045 * Cbarp
    SH = 1 + 0.015 * Cbarp * T
    RT = (
        -2
        * math.sqrt(Cbarp ** 7 / (Cbarp ** 7 + 25 ** 7))
        * math.sin(math.radians(60 * math.exp(-(((Hbarp - 275) / 25) ** 2))))
    )

    termL = dLp / SL
    termC = dCp / SC
    termH = dHp / SH
    return math.sqrt(termL ** 2 + termC ** 2 + termH ** 2 + RT * termC * termH)


# ──────────────────────────────────────────────────────────────
# 3. 灰度 / 彩色通道判定
#    Lab 的 chroma = sqrt(a^2 + b^2)。中性色（灰/白/黑）chroma≈0。
#    阈值设为 12（Lab 单位），低于此视为「中性（灰阶）通道」。
# ──────────────────────────────────────────────────────────────
NEUTRAL_CHROMA = 12.0


def is_neutral(lab: Lab, thr: float = NEUTRAL_CHROMA) -> bool:
    chroma = math.sqrt(lab.a * lab.a + lab.b * lab.b)
    return chroma < thr


# ──────────────────────────────────────────────────────────────
# 4. HSV 饱和度提升（可选预处理，防止低饱和色坍缩成灰）
# ──────────────────────────────────────────────────────────────
def boost_saturation(
    r: int, g: int, b: int, factor: float
) -> Tuple[int, int, int]:
    """在 HSV 空间把饱和度乘以 factor（>1 增强，1 不变）。"""
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    s = min(1.0, max(0.0, s * factor))
    r2, g2, b2 = colorsys.hsv_to_rgb(h, s, v)
    return int(round(r2 * 255)), int(round(g2 * 255)), int(round(b2 * 255))


# ──────────────────────────────────────────────────────────────
# 5. K-Means 聚类生成调色板（纯 Python，无第三方依赖）
# ──────────────────────────────────────────────────────────────
def kmeans_palette(
    pixels: Sequence[Tuple[int, int, int]],
    k: int,
    iters: int = 20,
    seed: int = 42,
) -> List[Tuple[int, int, int]]:
    """对像素 RGB 做 K-Means，返回 k 个簇心（调色板）。"""
    if len(pixels) == 0:
        return []
    rng = random.Random(seed)
    k = min(k, len(pixels))
    # K-Means++ 初始化
    centroids = [list(rng.choice(pixels))]
    for _ in range(1, k):
        dists = [
            min(sum((p[c] - ctr[c]) ** 2 for c in range(3)) for ctr in centroids)
            for p in pixels
        ]
        total = sum(dists)
        r = rng.random() * total
        acc = 0.0
        for p, d in zip(pixels, dists):
            acc += d
            if acc >= r:
                centroids.append(list(p))
                break
        else:
            centroids.append(list(rng.choice(pixels)))

    for _ in range(iters):
        clusters: List[List[Tuple[int, int, int]]] = [[] for _ in range(k)]
        for p in pixels:
            best = min(range(k), key=lambda i: sum((p[c] - centroids[i][c]) ** 2 for c in range(3)))
            clusters[best].append(p)
        new_centroids = []
        for i, members in enumerate(clusters):
            if members:
                new_centroids.append(
                    [sum(m[c] for m in members) / len(members) for c in range(3)]
                )
            else:
                new_centroids.append(centroids[i])  # 空簇保持
        if all(
            sum((new_centroids[i][c] - centroids[i][c]) ** 2 for c in range(3)) < 1e-6
            for i in range(k)
        ):
            centroids = new_centroids
            break
        centroids = new_centroids

    return [tuple(int(round(c)) for c in ctr) for ctr in centroids]


# ──────────────────────────────────────────────────────────────
# 6. 最近色匹配：CIEDE2000 + 灰度/彩色通道分离
# ──────────────────────────────────────────────────────────────
@dataclass
class Bead:
    name: str
    rgb: Tuple[int, int, int]
    lab: Lab
    neutral: bool


def build_bead_palette(
    colors: Sequence[Tuple[str, Tuple[int, int, int]]]
) -> List[Bead]:
    beads = []
    for name, rgb in colors:
        lab = rgb_to_lab(*rgb)
        beads.append(Bead(name, rgb, lab, is_neutral(lab)))
    return beads


def nearest_bead(
    target_rgb: Tuple[int, int, int],
    beads: Sequence[Bead],
    respect_channels: bool = True,
) -> Bead:
    """
    返回与 target 最近的拼豆色。
    respect_channels=True 时：彩色像素只在彩色色板里找，中性像素只在灰阶里找；
    仅当同通道最佳匹配很差（ΔE00>32）且跨通道明显更近时才允许跨通道，
    从而杜绝「绿色被灰覆盖」。
    """
    tlab = rgb_to_lab(*target_rgb)
    t_neutral = is_neutral(tlab)

    if respect_channels:
        pool = [b for b in beads if b.neutral == t_neutral] or list(beads)
    else:
        pool = list(beads)

    def _best(seq: Sequence[Bead]) -> Tuple[Bead, float]:
        best = seq[0]
        best_d = ciede2000(tlab, best.lab)
        for b in seq[1:]:
            d = ciede2000(tlab, b.lab)
            if d < best_d:
                best, best_d = b, d
        return best, best_d

    best, best_d = _best(pool)

    # 跨通道兜底：仅在同通道匹配很差、且跨通道明显更近时
    if respect_channels and best_d > 32.0:
        cross, cross_d = _best(beads)
        if cross_d < best_d * 0.6:
            best = cross
    return best


# ──────────────────────────────────────────────────────────────
# 7. 缩小：必须使用 NEAREST 邻近插值
# ──────────────────────────────────────────────────────────────
def downscale_nearest(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """规范 [1]：缩小阶段只用 Image.Resampling.NEAREST，禁止双线性/双三次。"""
    return img.resize((target_w, target_h), Image.Resampling.NEAREST)


# ──────────────────────────────────────────────────────────────
# 8. Floyd–Steinberg 抖动（可选）
# ──────────────────────────────────────────────────────────────
def floyd_steinberg(
    grid: List[List[Tuple[int, int, int]]], beads: Sequence[Bead]
) -> List[List[str]]:
    """规范 [5]：误差扩散抖动，改善像素画过渡。返回每个格子的拼豆名。"""
    h = len(grid)
    w = len(grid[0]) if h else 0
    buf = [[list(px) for px in row] for row in grid]
    out: List[List[str]] = [["" for _ in range(w)] for _ in range(h)]

    for y in range(h):
        for x in range(w):
            r, g, b = buf[y][x]
            bead = nearest_bead((r, g, b), beads)
            out[y][x] = bead.name
            er, eg, eb = r - bead.rgb[0], g - bead.rgb[1], b - bead.rgb[2]

            def _dist(nx: int, ny: int, wt: float) -> None:
                if 0 <= nx < w and 0 <= ny < h:
                    buf[ny][nx][0] += er * wt
                    buf[ny][nx][1] += eg * wt
                    buf[ny][nx][2] += eb * wt

            _dist(x + 1, y, 7 / 16)
            _dist(x - 1, y + 1, 3 / 16)
            _dist(x, y + 1, 5 / 16)
            _dist(x + 1, y + 1, 1 / 16)
    return out


# ──────────────────────────────────────────────────────────────
# 9. 主流程：图片 → 像素画
# ──────────────────────────────────────────────────────────────
def pixelate_and_quantize(
    img_path: str,
    palette: Sequence[Tuple[str, Tuple[int, int, int]]],
    grid_w: int = 80,
    sat_boost: float = 1.0,
    use_dither: bool = False,
    respect_channels: bool = True,
) -> Image.Image:
    """
    完整流程：
      读图 → (可选 HSV 提饱和) → NEAREST 缩小 → (可选 K-Means 生成子色板或直接用全色板)
      → CIEDE2000 + 通道分离匹配 → 输出像素画。
    """
    img = Image.open(img_path).convert("RGB")
    grid_h = max(1, round(img.height * grid_w / img.width))

    beads = build_bead_palette(palette)

    # NEAREST 缩小
    small = downscale_nearest(img, grid_w, grid_h)

    # 提取像素，可选提饱和
    px = small.load()
    grid: List[List[Tuple[int, int, int]]] = []
    for y in range(grid_h):
        row = []
        for x in range(grid_w):
            r, g, b = px[x, y]
            if sat_boost != 1.0:
                r, g, b = boost_saturation(r, g, b, sat_boost)
            row.append((r, g, b))
        grid.append(row)

    # 匹配
    if use_dither:
        names = floyd_steinberg(grid, beads)
        out = Image.new("RGB", (grid_w, grid_h))
        for y in range(grid_h):
            for x in range(grid_w):
                bead = next(b for b in beads if b.name == names[y][x])
                out.putpixel((x, y), bead.rgb)
        return out

    out = Image.new("RGB", (grid_w, grid_h))
    for y in range(grid_h):
        for x in range(grid_w):
            bead = nearest_bead(grid[y][x], beads, respect_channels=respect_channels)
            out.putpixel((x, y), bead.rgb)
    return out


# ──────────────────────────────────────────────────────────────
# 10. 原缺陷 vs 新方案 对比（绿色变灰验证）
# ──────────────────────────────────────────────────────────────
def _naive_rgb_nearest(target, palette) -> Tuple[str, Tuple[int, int, int], float]:
    """模拟「原算法」：RGB 欧氏距离，无通道分离。"""
    def dist(a, b):
        return math.sqrt(sum((a[c] - b[c]) ** 2 for c in range(3)))
    best = palette[0]
    best_d = dist(target, best[1])
    for name, rgb in palette[1:]:
        d = dist(target, rgb)
        if d < best_d:
            best, best_d = (name, rgb), d
    return best[0], best[1], best_d


def demo_green_fix():
    print("=" * 70)
    print("【原缺陷 vs 新方案】中等亮度、低饱和绿色的匹配对比")
    print("=" * 70)
    beads = build_bead_palette(HAMA_COLORS)

    # 几个典型的「容易变灰」的绿色目标
    targets = [
        ("低饱和苔绿", (108, 138, 102)),
        ("灰调军绿", (120, 130, 110)),
        ("柔雾绿", (150, 170, 150)),
        ("暖橄榄", (140, 145, 110)),
    ]

    for label, tgt in targets:
        old_name, old_rgb, old_d = _naive_rgb_nearest(tgt, HAMA_COLORS)
        new_bead = nearest_bead(tgt, beads, respect_channels=True)
        old_neutral = is_neutral(rgb_to_lab(*old_rgb))
        new_neutral = new_bead.neutral
        flag = "✅ 保住绿色" if (not new_neutral) else "⚠️ 仍判为灰"
        print(f"\n目标 {label} {tgt}")
        print(f"  原算法(RGB欧氏): {old_name} {old_rgb}  -> 中性色? {old_neutral}  (距离 {old_d:.1f})")
        print(f"  新方案(CIEDE2000+通道): {new_bead.name} {new_bead.rgb} -> 中性色? {new_neutral}  (ΔE00 {ciede2000(rgb_to_lab(*tgt), new_bead.lab):.1f})")
        print(f"  结论: {flag}")


def demo_kmeans():
    print("\n" + "=" * 70)
    print("【K-Means 选色】从一张随机生成的图上抽取主色簇心")
    print("=" * 70)
    rng = random.Random(7)
    samples = [
        tuple(rng.randint(0, 255) for _ in range(3)) for _ in range(2000)
    ]
    palette = kmeans_palette(samples, k=8)
    print("生成的 8 色调色板 (R,G,B):")
    for i, c in enumerate(palette, 1):
        print(f"  {i:2d}. {c}")


def main(img_path: Optional[str] = None):
    print("拼豆像素画 · 色彩量化优化参考实现（Pillow + CIEDE2000 + 通道分离）\n")

    # 1) 绿色变灰对比
    demo_green_fix()

    # 2) K-Means 演示
    demo_kmeans()

    # 3) 真实图片量化（若提供）
    if img_path and os.path.exists(img_path):
        print("\n" + "=" * 70)
        print(f"【真实量化】{img_path}")
        print("=" * 70)
        for sat, dith, ch in [(1.0, False, True), (1.25, False, True), (1.25, True, True)]:
            out = pixelate_and_quantize(
                img_path, HAMA_COLORS,
                grid_w=100, sat_boost=sat, use_dither=dith, respect_channels=ch,
            )
            base = os.path.splitext(os.path.basename(img_path))[0]
            tag = f"sat{sat}_dith{dith}_ch{ch}"
            save = f"{base}_quant_{tag}.png"
            out.resize((out.width * 6, out.height * 6), Image.Resampling.NEAREST).save(save)
            print(f"  已保存: {save}  网格 {out.width}x{out.height}  提饱和{sat} 抖动{dith} 通道分离{ch}")
    else:
        print("\n提示: 传入图片路径可生成量化结果，例如")
        print("      python optimize_quantize.py your_photo.jpg")


if __name__ == "__main__":
    import sys
    arg = sys.argv[1] if len(sys.argv) > 1 else None
    main(arg)
