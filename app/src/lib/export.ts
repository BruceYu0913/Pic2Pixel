import type { BeadCount, BeadGrid, BeadPalette } from '@/types';

// 导出 PNG（可选带色号标注）
export function exportPng(
  grid: BeadGrid,
  palette: BeadPalette,
  withCodes: boolean,
  showGrid = true,
) {
  const cell = withCodes ? 48 : 16;
  const canvas = document.createElement('canvas');
  canvas.width = grid.width * cell;
  canvas.height = grid.height * cell;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const colorMap = new Map(palette.colors.map((c) => [c.id, c]));

  // 背景
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const id = grid.cells[y * grid.width + x];
      if (!id) continue;
      const bead = colorMap.get(id);
      if (!bead) continue;
      ctx.fillStyle = bead.hex;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }

  // 网格
  if (showGrid) {
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= grid.width; x++) {
      ctx.moveTo(x * cell + 0.5, 0);
      ctx.lineTo(x * cell + 0.5, canvas.height);
    }
    for (let y = 0; y <= grid.height; y++) {
      ctx.moveTo(0, y * cell + 0.5);
      ctx.lineTo(canvas.width, y * cell + 0.5);
    }
    ctx.stroke();
  }

  // 色号
  if (withCodes) {
    ctx.font = `${Math.floor(cell * 0.28)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const id = grid.cells[y * grid.width + x];
        if (!id) continue;
        const bead = colorMap.get(id);
        if (!bead) continue;
        const [r, g, b] = bead.rgb;
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        ctx.fillStyle = lum > 0.55 ? 'rgba(0,0,0,0.8)' : 'rgba(255,255,255,0.9)';
        ctx.fillText(bead.code, x * cell + cell / 2, y * cell + cell / 2);
      }
    }
  }

  canvas.toBlob((blob) => {
    if (!blob) return;
    downloadBlob(blob, withCodes ? 'pindou-codes.png' : 'pindou.png');
  }, 'image/png');
}

// 导出 CSV 清单
export function exportCsv(counts: BeadCount[], paletteName: string) {
  const total = counts.reduce((s, c) => s + c.count, 0);
  const rows = [
    ['色板', '编码', '颜色名', 'HEX', 'RGB', '数量'],
    ...counts.map((c) => [
      paletteName,
      c.bead.code,
      c.bead.name,
      c.bead.hex,
      c.bead.rgb.join(','),
      String(c.count),
    ]),
    ['', '', '', '', '合计', String(total)],
  ];
  const csv = rows
    .map((r) => r.map((cell) => `"${cell}"`).join(','))
    .join('\n');
  // 加 BOM 防止 Excel 中文乱码
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, 'pindou-list.csv');
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
