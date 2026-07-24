import { Download, FileDown, ImageDown } from 'lucide-react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { BeadCount, BeadGrid } from '@/types';

interface ColorListProps {
  beadCounts: BeadCount[];
  beadGrid: BeadGrid | null;
  currentBeadId: string | null;
  mard?: number;
  onPickColor: (id: string) => void;
  onExportPng: (withCodes: boolean) => void;
  onExportCsv: () => void;
}

export function ColorList({
  beadCounts,
  beadGrid,
  currentBeadId,
  mard,
  onPickColor,
  onExportPng,
  onExportCsv,
}: ColorListProps) {
  const total = beadCounts.reduce((s, c) => s + c.count, 0);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold">颜色清单</h3>
          <p className="text-xs text-muted-foreground">
            {beadCounts.length} 种颜色 · 共 {total} 颗
            {mard ? ` · MARD ${mard}` : ''}
          </p>
        </div>
      </div>

      <ScrollArea className="flex-1">
        <div className="space-y-1 p-2">
          {beadCounts.map(({ bead, count }) => (
            <button
              key={bead.id}
              onClick={() => onPickColor(bead.id)}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-secondary',
                currentBeadId === bead.id && 'bg-secondary ring-1 ring-primary',
              )}
            >
              <span
                className="size-6 shrink-0 rounded border border-border"
                style={{ backgroundColor: bead.hex }}
              />
              <span className="w-8 shrink-0 font-mono text-xs font-semibold">
                {bead.code}
              </span>
              <span className="flex-1 truncate text-xs text-muted-foreground">
                {bead.name}
              </span>
              <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-xs font-medium tabular-nums">
                {count}
              </span>
            </button>
          ))}
          {beadCounts.length === 0 && (
            <p className="px-2 py-8 text-center text-xs text-muted-foreground">
              上传图片后显示颜色清单
            </p>
          )}
        </div>
      </ScrollArea>

      {/* 导出区 */}
      <div className="space-y-2 border-t border-border p-3">
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start"
          disabled={!beadGrid}
          onClick={() => onExportPng(false)}
        >
          <ImageDown className="size-4" />
          导出 PNG 图片
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start"
          disabled={!beadGrid}
          onClick={() => onExportPng(true)}
        >
          <Download className="size-4" />
          导出带色号 PNG
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start"
          disabled={!beadGrid}
          onClick={onExportCsv}
        >
          <FileDown className="size-4" />
          导出清单 CSV
        </Button>
      </div>
    </div>
  );
}
