import type { BeadColor, BeadPalette } from '@/types';

// Hama Midi 拼豆色板（70 色）
// RGB 为参考值，可能因批次/显示器有色差，后期可替换为实测值。
// 相比初版 50 色扩充了：灰阶细分、蓝色/绿色/粉色过渡色、肤色过渡、浅色系。
export const HAMA_PALETTE: BeadPalette = {
  id: 'hama',
  name: 'Hama Midi (70色)',
  colors: [
    // ── 白 / 米 / 肤色系 ──
    { id: 'h1', code: 'H1', name: '白色', rgb: [255, 255, 255], hex: '#FFFFFF' },
    { id: 'h2', code: 'H2', name: '奶油色', rgb: [255, 244, 224], hex: '#FFF4E0' },
    { id: 'h51', code: 'H51', name: '米白色', rgb: [245, 235, 215], hex: '#F5EBD7' },
    { id: 'h28', code: 'H28', name: '肉色', rgb: [255, 215, 180], hex: '#FFD7B4' },
    { id: 'h52', code: 'H52', name: '浅肤色', rgb: [255, 228, 200], hex: '#FFE4C8' },
    { id: 'h53', code: 'H53', name: '深肤色', rgb: [220, 175, 140], hex: '#DCAF8C' },

    // ── 黄 / 橙系 ──
    { id: 'h3', code: 'H3', name: '黄色', rgb: [255, 230, 0], hex: '#FFE600' },
    { id: 'h54', code: 'H54', name: '浅黄色', rgb: [255, 245, 100], hex: '#FFF564' },
    { id: 'h55', code: 'H55', name: '芥末黄', rgb: [200, 170, 50], hex: '#C8AA32' },
    { id: 'h4', code: 'H4', name: '橙色', rgb: [255, 140, 0], hex: '#FF8C00' },
    { id: 'h35', code: 'H35', name: '荧光橙', rgb: [255, 130, 40], hex: '#FF8228' },
    { id: 'h40', code: 'H40', name: '珊瑚色', rgb: [255, 110, 90], hex: '#FF6E5A' },
    { id: 'h44', code: 'H44', name: '砖红色', rgb: [160, 70, 40], hex: '#A04628' },

    // ── 红 / 粉系 ──
    { id: 'h5', code: 'H5', name: '红色', rgb: [220, 40, 40], hex: '#DC2828' },
    { id: 'h6', code: 'H6', name: '樱桃红', rgb: [180, 30, 40], hex: '#B41E28' },
    { id: 'h7', code: 'H7', name: '酒红色', rgb: [120, 20, 30], hex: '#78141E' },
    { id: 'h50', code: 'H50', name: '深玫红', rgb: [150, 40, 80], hex: '#962850' },
    { id: 'h8', code: 'H8', name: '粉色', rgb: [255, 150, 180], hex: '#FF96B4' },
    { id: 'h9', code: 'H9', name: '浅粉色', rgb: [255, 200, 215], hex: '#FFC8D7' },
    { id: 'h56', code: 'H56', name: '淡粉色', rgb: [255, 220, 230], hex: '#FFDCE6' },
    { id: 'h10', code: 'H10', name: '玫瑰色', rgb: [230, 120, 150], hex: '#E67896' },
    { id: 'h11', code: 'H11', name: '紫红色', rgb: [180, 60, 100], hex: '#B43C64' },
    { id: 'h36', code: 'H36', name: '荧光粉', rgb: [255, 90, 160], hex: '#FF5AA0' },

    // ── 紫系 ──
    { id: 'h12', code: 'H12', name: '紫色', rgb: [130, 70, 160], hex: '#8246A0' },
    { id: 'h13', code: 'H13', name: '浅紫色', rgb: [180, 140, 200], hex: '#B48CC8' },
    { id: 'h41', code: 'H41', name: '薰衣草', rgb: [180, 160, 220], hex: '#B4A0DC' },
    { id: 'h57', code: 'H57', name: '淡紫色', rgb: [210, 185, 230], hex: '#D2B9E6' },

    // ── 蓝系 ──
    { id: 'h14', code: 'H14', name: '深蓝色', rgb: [30, 50, 130], hex: '#1E3282' },
    { id: 'h46', code: 'H46', name: '海军蓝', rgb: [20, 40, 90], hex: '#14285A' },
    { id: 'h15', code: 'H15', name: '蓝色', rgb: [40, 100, 200], hex: '#2864C8' },
    { id: 'h58', code: 'H58', name: '中蓝色', rgb: [60, 130, 210], hex: '#3C82D2' },
    { id: 'h16', code: 'H16', name: '浅蓝色', rgb: [120, 180, 230], hex: '#78B4E6' },
    { id: 'h17', code: 'H17', name: '天蓝色', rgb: [90, 170, 220], hex: '#5AAADC' },
    { id: 'h59', code: 'H59', name: '淡蓝色', rgb: [170, 210, 240], hex: '#AAD2F0' },
    { id: 'h47', code: 'H47', name: '霓虹蓝', rgb: [50, 200, 240], hex: '#32C8F0' },
    { id: 'h42', code: 'H42', name: '孔雀蓝', rgb: [20, 130, 150], hex: '#148296' },
    { id: 'h18', code: 'H18', name: '青色', rgb: [0, 160, 180], hex: '#00A0B4' },
    { id: 'h49', code: 'H49', name: '灰蓝色', rgb: [120, 140, 160], hex: '#788CA0' },

    // ── 绿系 ──
    { id: 'h19', code: 'H19', name: '薄荷色', rgb: [120, 210, 190], hex: '#78D2BE' },
    { id: 'h20', code: 'H20', name: '绿色', rgb: [40, 160, 60], hex: '#28A03C' },
    { id: 'h21', code: 'H21', name: '浅绿色', rgb: [140, 210, 90], hex: '#8CD25A' },
    { id: 'h24', code: 'H24', name: '黄绿色', rgb: [180, 210, 40], hex: '#B4D228' },
    { id: 'h60', code: 'H60', name: '嫩绿色', rgb: [160, 220, 120], hex: '#A0DC78' },
    { id: 'h22', code: 'H22', name: '深绿色', rgb: [20, 100, 40], hex: '#146428' },
    { id: 'h45', code: 'H45', name: '森林绿', rgb: [40, 120, 70], hex: '#287846' },
    { id: 'h23', code: 'H23', name: '橄榄绿', rgb: [110, 130, 40], hex: '#6E8228' },
    { id: 'h34', code: 'H34', name: '荧光绿', rgb: [100, 230, 80], hex: '#64E650' },
    { id: 'h33', code: 'H33', name: '荧光黄', rgb: [220, 240, 60], hex: '#DCF03C' },

    // ── 棕系 ──
    { id: 'h25', code: 'H25', name: '棕色', rgb: [120, 70, 30], hex: '#78461E' },
    { id: 'h26', code: 'H26', name: '浅棕色', rgb: [180, 130, 80], hex: '#B48250' },
    { id: 'h27', code: 'H27', name: '深棕色', rgb: [70, 40, 20], hex: '#462814' },
    { id: 'h48', code: 'H48', name: '焦糖色', rgb: [200, 140, 60], hex: '#C88C3C' },
    { id: 'h39', code: 'H39', name: '铜色', rgb: [160, 100, 60], hex: '#A0643C' },
    { id: 'h61', code: 'H61', name: '驼色', rgb: [200, 165, 110], hex: '#C8A56E' },

    // ── 灰阶（细分） ──
    { id: 'h32', code: 'H32', name: '黑色', rgb: [30, 30, 30], hex: '#1E1E1E' },
    { id: 'h31', code: 'H31', name: '深灰色', rgb: [80, 80, 80], hex: '#505050' },
    { id: 'h62', code: 'H62', name: '暗灰色', rgb: [105, 105, 105], hex: '#696969' },
    { id: 'h29', code: 'H29', name: '灰色', rgb: [150, 150, 150], hex: '#969696' },
    { id: 'h63', code: 'H63', name: '中灰色', rgb: [170, 170, 170], hex: '#AAAAAA' },
    { id: 'h30', code: 'H30', name: '浅灰色', rgb: [200, 200, 200], hex: '#C8C8C8' },
    { id: 'h64', code: 'H64', name: '淡灰色', rgb: [225, 225, 225], hex: '#E1E1E1' },
    { id: 'h38', code: 'H38', name: '银色', rgb: [190, 190, 200], hex: '#BEBEC8' },

    // ── 金属 / 特殊 ──
    { id: 'h37', code: 'H37', name: '金色', rgb: [210, 170, 60], hex: '#D2AA3C' },

    // ── 补充过渡色 ──
    { id: 'h65', code: 'H65', name: '灰绿色', rgb: [130, 155, 130], hex: '#829B82' },
    { id: 'h66', code: 'H66', name: '灰粉色', rgb: [200, 175, 175], hex: '#C8AFAF' },
    { id: 'h67', code: 'H67', name: '蓝灰色', rgb: [100, 120, 145], hex: '#647891' },
    { id: 'h68', code: 'H68', name: '暖灰色', rgb: [175, 165, 150], hex: '#AFA596' },
    { id: 'h69', code: 'H69', name: '赭石色', rgb: [170, 110, 50], hex: '#AA6E32' },
    { id: 'h70', code: 'H70', name: '莓果紫', rgb: [110, 50, 90], hex: '#6E325A' },
  ],
};

export const PALETTES: BeadPalette[] = [HAMA_PALETTE];

export function getPalette(id: string): BeadPalette {
  return PALETTES.find((p) => p.id === id) ?? HAMA_PALETTE;
}

export function getBeadColor(palette: BeadPalette, beadId: string | null): BeadColor | null {
  if (!beadId) return null;
  return palette.colors.find((c) => c.id === beadId) ?? null;
}
