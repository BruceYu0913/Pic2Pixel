#!/usr/bin/env python3
"""Verify Hama bead palette RGB->HEX consistency using Color Toolkit."""
import sys
sys.path.insert(0, r"C:\Users\Lenovo\.workbuddy\skills\color-toolkit__skillhub\scripts")
import color_toolkit as ct

beads = [
    ('H1', 255, 255, 255, '#FFFFFF'),
    ('H2', 255, 244, 224, '#FFF4E0'),
    ('H51', 245, 235, 215, '#F5EBD7'),
    ('H28', 255, 215, 180, '#FFD7B4'),
    ('H52', 255, 228, 200, '#FFE4C8'),
    ('H53', 220, 175, 140, '#DCAF8C'),
    ('H3', 255, 230, 0, '#FFE600'),
    ('H54', 255, 245, 100, '#FFF564'),
    ('H55', 200, 170, 50, '#C8AA32'),
    ('H4', 255, 140, 0, '#FF8C00'),
    ('H35', 255, 130, 40, '#FF8228'),
    ('H40', 255, 110, 90, '#FF6E5A'),
    ('H44', 160, 70, 40, '#A04628'),
    ('H5', 220, 40, 40, '#DC2828'),
    ('H6', 180, 30, 40, '#B41E28'),
    ('H7', 120, 20, 30, '#78141E'),
    ('H50', 150, 40, 80, '#962850'),
    ('H8', 255, 150, 180, '#FF96B4'),
    ('H9', 255, 200, 215, '#FFC8D7'),
    ('H56', 255, 220, 230, '#FFDCE6'),
    ('H10', 230, 120, 150, '#E67896'),
    ('H11', 180, 60, 100, '#B43C64'),
    ('H36', 255, 90, 160, '#FF5AA0'),
    ('H12', 130, 70, 160, '#8246A0'),
    ('H13', 180, 140, 200, '#B48CC8'),
    ('H41', 180, 160, 220, '#B4A0DC'),
    ('H57', 210, 185, 230, '#D2B9E6'),
    ('H14', 30, 50, 130, '#1E3282'),
    ('H46', 20, 40, 90, '#14285A'),
    ('H15', 40, 100, 200, '#2864C8'),
    ('H58', 60, 130, 210, '#3C82D2'),
    ('H16', 120, 180, 230, '#78B4E6'),
    ('H17', 90, 170, 220, '#5AADDC'),
    ('H59', 170, 210, 240, '#AAD2F0'),
    ('H47', 50, 200, 240, '#32C8F0'),
    ('H42', 20, 130, 150, '#148296'),
    ('H18', 0, 160, 180, '#00A0B4'),
    ('H49', 120, 140, 160, '#788CA0'),
    ('H19', 120, 210, 190, '#78D2BE'),
    ('H20', 40, 160, 60, '#28A03C'),
    ('H21', 140, 210, 90, '#8CD25A'),
    ('H24', 180, 210, 40, '#B4D228'),
    ('H60', 160, 220, 120, '#A0DC78'),
    ('H22', 20, 100, 40, '#146428'),
    ('H45', 40, 120, 70, '#287846'),
    ('H23', 110, 130, 40, '#6E8228'),
    ('H34', 100, 230, 80, '#64E650'),
    ('H33', 220, 240, 60, '#DCF03C'),
    ('H25', 120, 70, 30, '#78461E'),
    ('H26', 180, 130, 80, '#B48250'),
    ('H27', 70, 40, 20, '#462814'),
    ('H48', 200, 140, 60, '#C88C3C'),
    ('H39', 160, 100, 60, '#A0643C'),
    ('H61', 200, 165, 110, '#C8A56E'),
    ('H32', 30, 30, 30, '#1E1E1E'),
    ('H31', 80, 80, 80, '#505050'),
    ('H62', 105, 105, 105, '#696969'),
    ('H29', 150, 150, 150, '#969696'),
    ('H63', 170, 170, 170, '#AAAAAA'),
    ('H30', 200, 200, 200, '#C8C8C8'),
    ('H64', 225, 225, 225, '#E1E1E1'),
    ('H38', 190, 190, 200, '#BEBEC8'),
    ('H37', 210, 170, 60, '#D2AA3C'),
    ('H65', 130, 155, 130, '#829B82'),
    ('H66', 200, 175, 175, '#C8AFAF'),
    ('H67', 100, 120, 145, '#647891'),
    ('H68', 175, 165, 150, '#AFA596'),
    ('H69', 170, 110, 50, '#AA6E32'),
    ('H70', 110, 50, 90, '#6E325A'),
]

errors = []
print("=== Hama 色板 RGB->HEX 一致性验证 ===")
print("共 %d 色\n" % len(beads))

for code, r, g, b, expected_hex in beads:
    actual_hex = ct.rgb_to_hex(r, g, b).upper()
    expected_hex_upper = expected_hex.upper()
    if actual_hex != expected_hex_upper:
        errors.append((code, r, g, b, expected_hex_upper, actual_hex))
        print("  [ERROR] %s: RGB(%d,%d,%d) -> %s != %s" % (code, r, g, b, actual_hex, expected_hex_upper))

if not errors:
    print("  全部 70 色 RGB->HEX 一致性验证通过！")
else:
    print("\n  发现 %d 个不一致" % len(errors))

# HSL distribution analysis
print("\n=== HSL 色彩空间分布分析 ===")
hues = {}
for code, r, g, b, _ in beads:
    h, s, l = ct.rgb_to_hsl(r, g, b)
    if s < 10:
        hue_bin = 'gray'
    elif h < 15 or h >= 345:
        hue_bin = 'red'
    elif h < 45:
        hue_bin = 'orange'
    elif h < 65:
        hue_bin = 'yellow'
    elif h < 165:
        hue_bin = 'green'
    elif h < 195:
        hue_bin = 'cyan'
    elif h < 255:
        hue_bin = 'blue'
    elif h < 290:
        hue_bin = 'purple'
    else:
        hue_bin = 'pink'
    hues.setdefault(hue_bin, []).append((code, h, s, l))

for bin_name in ['gray', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink']:
    items = hues.get(bin_name, [])
    if items:
        print("  %-8s: %2d 色 - %s" % (bin_name, len(items), [i[0] for i in items]))
    else:
        print("  %-8s:  0 色 *** 缺失 ***")

# Gray scale coverage
print("\n=== 灰阶覆盖检查 ===")
gray_codes = []
for code, r, g, b, _ in beads:
    h, s, l = ct.rgb_to_hsl(r, g, b)
    if s < 10:
        gray_codes.append((code, l))
gray_codes.sort(key=lambda x: x[1])
print("  灰阶 (%d 色): L 值 = %s" % (len(gray_codes), ["%s:%.0f" % (c, l) for c, l in gray_codes]))
gaps = []
for i in range(1, len(gray_codes)):
    gap = gray_codes[i][1] - gray_codes[i-1][1]
    if gap > 20:
        gaps.append("%s(%.0f) -> %s(%.0f) = %.0f" % (gray_codes[i-1][0], gray_codes[i-1][1], gray_codes[i][0], gray_codes[i][1], gap))
if gaps:
    print("  灰阶间隔过大 (>20): %s" % gaps)
else:
    print("  灰阶覆盖均匀")

# Lightness distribution
print("\n=== 亮度分布检查 (L < 20 或 L > 90 的极端值) ===")
for code, r, g, b, _ in beads:
    h, s, l = ct.rgb_to_hsl(r, g, b)
    if l < 15:
        print("  极暗: %s L=%.0f S=%.0f H=%.0f" % (code, l, s, h))
    elif l > 92:
        print("  极亮: %s L=%.0f S=%.0f H=%.0f" % (code, l, s, h))
