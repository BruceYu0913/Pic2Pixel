import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  BeadColor,
  BeadCount,
  BeadGrid,
  ColorAccuracy,
  PixelGrid,
  RenderParams,
  Tool,
} from '@/types';
import { getPalette } from '@/lib/beads';
import {
  computeColorAccuracy,
  computeMard,
  countBeads,
  getColorSchemePreset,
  matchToBeads,
  pixelate,
  preprocessImage,
  snapColorsToPalette,
} from '@/lib/image';

const DEFAULT_PARAMS: RenderParams = {
  pixelSize: 12,
  aspectRatio: 'original',
  colorCount: 0,
  dithering: 'none',
  paletteId: 'hama',
  showGrid: true,
  gridStrength: 30,
  samplingMode: 'average',
  colorScheme: 'natural',
  matchMode: 'ciede2000',
  colorSnap: false,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  viewMode: 'bead',
};

const MAX_HISTORY = 50;

export function usePixelArt() {
  // 原图全分辨率像素数据（用于参数变化时重新像素化）
  const [sourceData, setSourceData] = useState<ImageData | null>(null);
  const [params, setParams] = useState<RenderParams>(DEFAULT_PARAMS);

  const [pixelGrid, setPixelGrid] = useState<PixelGrid | null>(null);
  const [beadGrid, setBeadGrid] = useState<BeadGrid | null>(null);
  const [beadCounts, setBeadCounts] = useState<BeadCount[]>([]);
  const [colorAccuracy, setColorAccuracy] = useState<ColorAccuracy[]>([]);
  const [mard, setMard] = useState<number>(0);

  // 编辑工具状态
  const [tool, setTool] = useState<Tool>('pan');
  const [currentBeadId, setCurrentBeadId] = useState<string | null>(null);

  // 撤销/重做历史（只记录 beadGrid 的编辑）
  const historyRef = useRef<BeadGrid[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // useEffect 清理用
  const cleanupRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 像素图检测结果
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const palette = getPalette(params.paletteId);

  // 加载图片文件
  const loadImage = useCallback((file: File) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1600;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w === 0 || h === 0) {
          setError('图片尺寸无效，请更换图片');
          return;
        }
        if (Math.max(w, h) > maxSide) {
          const scale = maxSide / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          setError('无法创建画布上下文');
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h);
        setSourceData(data);
        setError(null);
        historyRef.current = [];
        setHistoryIndex(-1);
      } catch (err) {
        console.error('[loadImage] 失败:', err);
        setError('图片加载失败，请尝试更换图片格式');
      }
    };
    img.onerror = () => {
      setError('无法读取图片文件，请确认文件未损坏');
    };
    img.src = URL.createObjectURL(file);
  }, []);

  // 参数变化 / 图片变化 → 预处理 → 像素化 → 匹配
  useEffect(() => {
    if (!sourceData) {
      setPixelGrid(null);
      setBeadGrid(null);
      setBeadCounts([]);
      return;
    }

    setIsProcessing(true);
    setError(null);

    // 用 requestAnimationFrame + setTimeout 让 UI 先渲染 loading 状态，
    // 同时把重计算移到下一帧，避免阻塞 UI 响应。
    const frameId = requestAnimationFrame(() => {
      const timeoutId = setTimeout(() => {
        try {
          // 1. 色彩方案预设叠加到手动调整值上
          const preset = getColorSchemePreset(params.colorScheme);
          const finalBrightness = params.brightness + preset.brightness;
          const finalContrast = params.contrast + preset.contrast;
          const finalSaturation = params.saturation + preset.saturation;

          // 2. 图像预处理
          const processed = preprocessImage(
            sourceData,
            finalBrightness,
            finalContrast,
            finalSaturation,
          );
          // 3. 降采样（根据采样模式）；maxDim 放宽到 160 以保留更细的颜色信息
          let grid = pixelate(
            processed,
            params.pixelSize,
            params.aspectRatio,
            160,
            params.samplingMode,
          );
          // 3.5 色彩吸附（识别原图格子模式时，将颜色吸附到最近的色板色）
          if (params.colorSnap) {
            grid = snapColorsToPalette(grid, palette.colors, 0.12);
          }
          setPixelGrid(grid);
          // 4. 拼豆匹配（根据匹配算法）
          const matched = matchToBeads(
            grid,
            palette.colors,
            params.colorCount,
            params.dithering,
            params.matchMode,
          );
          setBeadGrid(matched);
          setBeadCounts(countBeads(matched, palette.colors));
          // 5. 色彩对应分析
          setColorAccuracy(computeColorAccuracy(grid, matched, palette.colors));
          // 6. MARD 颜色匹配误差
          setMard(computeMard(grid, matched, palette.colors));
          historyRef.current = [matched];
          setHistoryIndex(0);
        } catch (err) {
          console.error('[usePixelArt] 图像处理失败:', err);
          setError(
            err instanceof Error ? err.message : '图像处理失败，请尝试更换图片或调整参数',
          );
        } finally {
          setIsProcessing(false);
        }
      }, 0);
      // 保存 timeoutId 以便清理
      cleanupRef.current = timeoutId;
    });

    return () => {
      cancelAnimationFrame(frameId);
      if (cleanupRef.current !== null) {
        clearTimeout(cleanupRef.current);
        cleanupRef.current = null;
      }
    };
  }, [sourceData, params, palette.colors]);

  const updateParams = useCallback((partial: Partial<RenderParams>) => {
    setParams((prev) => ({ ...prev, ...partial }));
  }, []);

  // 把新的 beadGrid 写入并记录历史
  const commitGrid = useCallback(
    (next: BeadGrid) => {
      setBeadGrid(next);
      setBeadCounts(countBeads(next, palette.colors));
      if (pixelGrid) {
        setColorAccuracy(computeColorAccuracy(pixelGrid, next, palette.colors));
        setMard(computeMard(pixelGrid, next, palette.colors));
      }
      // 截断当前索引之后的历史
      const hist = historyRef.current.slice(0, historyIndex + 1);
      hist.push(next);
      if (hist.length > MAX_HISTORY) hist.shift();
      historyRef.current = hist;
      setHistoryIndex(hist.length - 1);
    },
    [historyIndex, palette.colors, pixelGrid],
  );

  const undo = useCallback(() => {
    if (historyIndex <= 0) return;
    const idx = historyIndex - 1;
    setHistoryIndex(idx);
    const prev = historyRef.current[idx];
    setBeadGrid(prev);
    setBeadCounts(countBeads(prev, palette.colors));
    if (pixelGrid) {
      setColorAccuracy(computeColorAccuracy(pixelGrid, prev, palette.colors));
      setMard(computeMard(pixelGrid, prev, palette.colors));
    }
  }, [historyIndex, palette.colors, pixelGrid]);

  const redo = useCallback(() => {
    if (historyIndex >= historyRef.current.length - 1) return;
    const idx = historyIndex + 1;
    setHistoryIndex(idx);
    const next = historyRef.current[idx];
    setBeadGrid(next);
    setBeadCounts(countBeads(next, palette.colors));
    if (pixelGrid) {
      setColorAccuracy(computeColorAccuracy(pixelGrid, next, palette.colors));
      setMard(computeMard(pixelGrid, next, palette.colors));
    }
  }, [historyIndex, palette.colors, pixelGrid]);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < historyRef.current.length - 1;

  // 在 (x,y) 处应用当前工具
  const applyTool = useCallback(
    (x: number, y: number) => {
      if (!beadGrid) return;
      const { width, height, cells } = beadGrid;
      if (x < 0 || x >= width || y < 0 || y >= height) return;

      if (tool === 'picker') {
        const id = cells[y * width + x];
        if (id) setCurrentBeadId(id);
        return;
      }

      const nextCells = cells.slice();
      if (tool === 'brush' && currentBeadId) {
        nextCells[y * width + x] = currentBeadId;
      } else if (tool === 'eraser') {
        nextCells[y * width + x] = null;
      } else if (tool === 'fill' && currentBeadId) {
        // 同色连通区域填充
        const target = cells[y * width + x];
        const stack = [[x, y]];
        const seen = new Set<number>();
        while (stack.length) {
          const [cx, cy] = stack.pop()!;
          if (cx < 0 || cx >= width || cy < 0 || cy >= height) continue;
          const i = cy * width + cx;
          if (seen.has(i)) continue;
          if (cells[i] !== target) continue;
          seen.add(i);
          nextCells[i] = currentBeadId;
          stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
        }
      } else {
        return; // pan 工具不做编辑
      }
      commitGrid({ width, height, cells: nextCells });
    },
    [beadGrid, tool, currentBeadId, commitGrid],
  );

  // 全局替换某颜色
  const replaceColor = useCallback(
    (fromId: string, toId: string) => {
      if (!beadGrid) return;
      const nextCells = beadGrid.cells.map((c) => (c === fromId ? toId : c));
      commitGrid({ ...beadGrid, cells: nextCells });
    },
    [beadGrid, commitGrid],
  );

  const currentBead: BeadColor | null =
    palette.colors.find((c) => c.id === currentBeadId) ?? null;

  return {
    // 数据
    hasImage: !!sourceData,
    pixelGrid,
    beadGrid,
    beadCounts,
    palette,
    params,
    tool,
    currentBead,
    currentBeadId,
    canUndo,
    canRedo,
    isProcessing,
    error,
    colorAccuracy,
    mard,
    // 操作
    loadImage,
    updateParams,
    setTool,
    setCurrentBeadId,
    applyTool,
    replaceColor,
    undo,
    redo,
  };
}
