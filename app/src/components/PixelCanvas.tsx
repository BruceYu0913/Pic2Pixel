import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Undo2,
  Redo2,
  Pencil,
  PaintBucket,
  Eraser,
  Pipette,
  Hand,
  ZoomIn,
  ZoomOut,
  Maximize,
} from 'lucide-react';
import type { BeadGrid, Tool, ViewMode } from '@/types';
import type { BeadPalette } from '@/types';
import { cn } from '@/lib/utils';

interface PixelCanvasProps {
  beadGrid: BeadGrid | null;
  palette: BeadPalette;
  tool: Tool;
  viewMode: ViewMode;
  currentBeadId: string | null;
  showGrid: boolean;
  gridStrength: number;
  canUndo: boolean;
  canRedo: boolean;
  onToolChange: (t: Tool) => void;
  onCurrentBead: (id: string | null) => void;
  onApplyTool: (x: number, y: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onViewModeChange?: (mode: ViewMode) => void;
}

const TOOLS: { id: Tool; icon: typeof Pencil; label: string }[] = [
  { id: 'pan', icon: Hand, label: '拖动' },
  { id: 'brush', icon: Pencil, label: '画笔' },
  { id: 'fill', icon: PaintBucket, label: '填充' },
  { id: 'eraser', icon: Eraser, label: '橡皮' },
  { id: 'picker', icon: Pipette, label: '取色' },
];

const CELL_BASE = 24; // 1x 缩放时每格像素
const MIN_SCALE = 0.05;
const MAX_SCALE = 12;

export function PixelCanvas({
  beadGrid,
  palette,
  tool,
  viewMode,
  currentBeadId,
  showGrid,
  gridStrength,
  canUndo,
  canRedo,
  onToolChange,
  onCurrentBead,
  onApplyTool,
  onUndo,
  onRedo,
  onViewModeChange,
}: PixelCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  // 触摸/拖拽状态
  const dragRef = useRef<{
    mode: 'pan' | 'paint' | null;
    lastX: number;
    lastY: number;
    pinchDist: number;
  }>({ mode: null, lastX: 0, lastY: 0, pinchDist: 0 });

  const colorMap = new Map(palette.colors.map((c) => [c.id, c]));

  // 根据当前视图模式决定渲染哪个网格
  const activeGrid = beadGrid;

  // 绘制画布
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const grid = activeGrid;
    if (!canvas || !grid) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cell = CELL_BASE * scale;
    const w = grid.width * cell;
    const h = grid.height * cell;
    canvas.width = w;
    canvas.height = h;

    // 背景（棋盘格表示透明）
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, w, h);
    const checker = cell / 2;
    ctx.fillStyle = '#222';
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillRect(x * cell, y * cell, checker, checker);
          ctx.fillRect(x * cell + checker, y * cell + checker, checker, checker);
        }
      }
    }

    // 绘制像素 / 拼豆（两视图统一使用色板色）
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const idx = y * grid.width + x;
        const id = grid.cells[idx];
        if (!id) continue;
        const bead = colorMap.get(id);
        if (!bead) continue;
        ctx.fillStyle = bead.hex;
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }

    // 网格线（强度可调）
    if (showGrid && cell >= 6 && gridStrength > 0) {
      ctx.strokeStyle = `rgba(0,0,0,${gridStrength / 100})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= grid.width; x++) {
        ctx.moveTo(x * cell + 0.5, 0);
        ctx.lineTo(x * cell + 0.5, h);
      }
      for (let y = 0; y <= grid.height; y++) {
        ctx.moveTo(0, y * cell + 0.5);
        ctx.lineTo(w, y * cell + 0.5);
      }
      ctx.stroke();
    }

    // 色号显示：仅在拼豆图视图下，当格子面积足够清晰显示色号时自动显示
    // 色号如 H17 约 2-3 字符，需要 cell >= 28px 才能清晰阅读
    const showCodes = viewMode === 'bead' && cell >= 28;
    if (showCodes) {
      const fontSize = Math.max(8, Math.min(cell * 0.26, 16));
      ctx.font = `bold ${fontSize}px sans-serif`;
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
          ctx.fillStyle = lum > 0.55 ? 'rgba(0,0,0,0.75)' : 'rgba(255,255,255,0.85)';
          ctx.fillText(bead.code, x * cell + cell / 2, y * cell + cell / 2);
        }
      }
    }
  }, [beadGrid, viewMode, scale, showGrid, gridStrength, palette.colors]);

  useEffect(() => {
    draw();
  }, [draw]);

  // 居中适配
  const fitToScreen = useCallback(() => {
    const container = containerRef.current;
    const grid = beadGrid;
    if (!container || !grid) return;
    const cw = container.clientWidth - 32;
    const ch = container.clientHeight - 32;
    const s = Math.min(cw / (grid.width * CELL_BASE), ch / (grid.height * CELL_BASE), 4);
    setScale(Math.max(MIN_SCALE, s));
    setOffset({ x: 0, y: 0 });
  }, [beadGrid]);

  // 图片变化时自动适配
  useEffect(() => {
    if (beadGrid) fitToScreen();
  }, [beadGrid, fitToScreen]);

  // 把屏幕坐标转换为网格坐标
  const screenToGrid = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return null;
      const rect = canvas.getBoundingClientRect();
      const cell = CELL_BASE * scale;
      const x = Math.floor((clientX - rect.left) / cell);
      const y = Math.floor((clientY - rect.top) / cell);
      if (x < 0 || y < 0 || x >= (beadGrid?.width ?? 0) || y >= (beadGrid?.height ?? 0))
        return null;
      return { x, y };
    },
    [scale, beadGrid],
  );

  // 滚轮缩放
  const onWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0015;
      setScale((s) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, s * (1 + delta))));
    },
    [],
  );

  // 鼠标交互
  const onMouseDown = (e: React.MouseEvent) => {
    if (tool === 'pan' || e.button === 1 || e.button === 2) {
      dragRef.current = { mode: 'pan', lastX: e.clientX, lastY: e.clientY, pinchDist: 0 };
    } else {
      const pos = screenToGrid(e.clientX, e.clientY);
      if (pos) {
        onApplyTool(pos.x, pos.y);
        dragRef.current = { mode: 'paint', lastX: e.clientX, lastY: e.clientY, pinchDist: 0 };
      }
    }
  };

  const onMouseMove = (e: React.MouseEvent) => {
    const d = dragRef.current;
    if (!d.mode) return;
    if (d.mode === 'pan') {
      setOffset((o) => ({ x: o.x + (e.clientX - d.lastX), y: o.y + (e.clientY - d.lastY) }));
      d.lastX = e.clientX;
      d.lastY = e.clientY;
    } else if (d.mode === 'paint' && (tool === 'brush' || tool === 'eraser')) {
      const pos = screenToGrid(e.clientX, e.clientY);
      if (pos) onApplyTool(pos.x, pos.y);
    }
  };

  const endDrag = () => {
    dragRef.current.mode = null;
  };

  // 触摸交互（双指缩放 + 单指拖拽/绘画）
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      dragRef.current = {
        mode: 'pan',
        lastX: (e.touches[0].clientX + e.touches[1].clientX) / 2,
        lastY: (e.touches[0].clientY + e.touches[1].clientY) / 2,
        pinchDist: Math.hypot(dx, dy),
      };
    } else if (e.touches.length === 1) {
      if (tool === 'pan') {
        dragRef.current = { mode: 'pan', lastX: e.touches[0].clientX, lastY: e.touches[0].clientY, pinchDist: 0 };
      } else {
        const pos = screenToGrid(e.touches[0].clientX, e.touches[0].clientY);
        if (pos) {
          onApplyTool(pos.x, pos.y);
          dragRef.current = { mode: 'paint', lastX: e.touches[0].clientX, lastY: e.touches[0].clientY, pinchDist: 0 };
        }
      }
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const d = dragRef.current;
    if (!d.mode) return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (d.pinchDist > 0) {
        const ratio = dist / d.pinchDist;
        setScale((s) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, s * ratio)));
      }
      d.pinchDist = dist;
    } else if (e.touches.length === 1) {
      if (d.mode === 'pan') {
        setOffset((o) => ({
          x: o.x + (e.touches[0].clientX - d.lastX),
          y: o.y + (e.touches[0].clientY - d.lastY),
        }));
        d.lastX = e.touches[0].clientX;
        d.lastY = e.touches[0].clientY;
      } else if (d.mode === 'paint' && (tool === 'brush' || tool === 'eraser')) {
        const pos = screenToGrid(e.touches[0].clientX, e.touches[0].clientY);
        if (pos) onApplyTool(pos.x, pos.y);
      }
    }
  };

  const zoomBy = (factor: number) =>
    setScale((s) => Math.max(MIN_SCALE, Math.min(MAX_SCALE, s * factor)));

  return (
    <div className="flex h-full flex-col">
      {/* 顶部工具栏 */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-border px-2 py-2 [&::-webkit-scrollbar]:hidden">
        <ToolbarButton onClick={onUndo} disabled={!canUndo} title="撤销">
          <Undo2 className="size-4" />
        </ToolbarButton>
        <ToolbarButton onClick={onRedo} disabled={!canRedo} title="重做">
          <Redo2 className="size-4" />
        </ToolbarButton>
        <div className="mx-1 h-5 w-px bg-border" />
        {TOOLS.map((t) => (
          <ToolbarButton
            key={t.id}
            onClick={() => onToolChange(t.id)}
            active={tool === t.id}
            title={t.label}
          >
            <t.icon className="size-4" />
          </ToolbarButton>
        ))}
        <div className="mx-1 h-5 w-px bg-border" />
        <ToolbarButton onClick={() => zoomBy(1 / 1.3)} title="缩小">
          <ZoomOut className="size-4" />
        </ToolbarButton>
        <span className="w-12 text-center text-xs text-muted-foreground">
          {Math.round(scale * 100)}%
        </span>
        <ToolbarButton onClick={() => zoomBy(1.3)} title="放大">
          <ZoomIn className="size-4" />
        </ToolbarButton>
        <ToolbarButton onClick={fitToScreen} title="适应屏幕">
          <Maximize className="size-4" />
        </ToolbarButton>
        <div className="mx-1 h-5 w-px bg-border" />
        {/* 视图模式切换 */}
        <div className="flex rounded-md border border-border bg-background/50 p-0.5">
          {(
            [
              { id: 'pixel', label: '像素图' },
              { id: 'bead', label: '拼豆图' },
            ] as { id: ViewMode; label: string }[]
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => onViewModeChange?.(m.id)}
              className={cn(
                'rounded px-2 py-0.5 text-xs transition-colors',
                viewMode === m.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        {/* 当前颜色 */}
        {currentBeadId && (
          <div className="ml-2 flex items-center gap-1.5 rounded-md bg-secondary px-2 py-1">
            <span
              className="size-4 rounded-sm border border-border"
              style={{
                backgroundColor: colorMap.get(currentBeadId)?.hex ?? '#000',
              }}
            />
            <span className="text-xs font-medium">
              {colorMap.get(currentBeadId)?.code}
            </span>
            <button
              onClick={() => onCurrentBead(null)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* 画布区域 */}
      <div
        ref={containerRef}
        className="relative flex-1 touch-none overflow-hidden bg-neutral-950"
        onWheel={onWheel}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={endDrag}
        onContextMenu={(e) => e.preventDefault()}
        style={{ cursor: tool === 'pan' ? 'grab' : 'crosshair' }}
      >
        <div
          className="absolute"
          style={{
            transform: `translate(${offset.x}px, ${offset.y}px)`,
            left: '50%',
            top: '50%',
            marginLeft: `-${(beadGrid?.width ?? 0) * CELL_BASE * scale / 2}px`,
            marginTop: `-${(beadGrid?.height ?? 0) * CELL_BASE * scale / 2}px`,
          }}
        >
          <canvas ref={canvasRef} className="block" />
        </div>
        {/* 缩放提示 */}
        <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white/80">
          {viewMode === 'pixel'
            ? '像素图 · 切换到拼豆图可在放大后查看色号'
            : '拼豆图 · 放大至足够清晰时自动显示色号'}
        </div>
      </div>
    </div>
  );
}

function ToolbarButton({
  children,
  onClick,
  active,
  disabled,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'flex size-8 items-center justify-center rounded-md transition-colors',
        'hover:bg-secondary disabled:opacity-30 disabled:hover:bg-transparent',
        active && 'bg-primary text-primary-foreground hover:bg-primary',
      )}
    >
      {children}
    </button>
  );
}
