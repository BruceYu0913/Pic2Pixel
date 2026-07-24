import { useState } from 'react';
import { SlidersHorizontal, Palette, QrCode, Sparkles, Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Toaster } from '@/components/ui/sonner';
import { toast } from 'sonner';
import { usePixelArt } from '@/hooks/usePixelArt';
import { ControlPanel } from '@/components/ControlPanel';
import { PixelCanvas } from '@/components/PixelCanvas';
import { ColorList } from '@/components/ColorList';
import { QrDialog } from '@/components/QrDialog';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { exportCsv, exportPng } from '@/lib/export';

function App() {
  const art = usePixelArt();
  const [panelOpen, setPanelOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const handleImage = (file: File) => {
    art.loadImage(file);
    setPanelOpen(false);
    toast.success('图片已加载');
  };

  const handleExportPng = (withCodes: boolean) => {
    if (!art.beadGrid) return;
    exportPng(art.beadGrid, art.palette, withCodes, art.params.showGrid);
    toast.success(withCodes ? '带色号 PNG 已导出' : 'PNG 已导出');
  };

  const handleExportCsv = () => {
    if (!art.beadGrid) return;
    exportCsv(art.beadCounts, art.palette.name);
    toast.success('颜色清单 CSV 已导出');
  };

  return (
    <ErrorBoundary>
    <div className="flex h-full flex-col bg-background text-foreground">
      {/* 顶部栏 */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-border px-3">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-md bg-primary">
            <Sparkles className="size-4 text-primary-foreground" />
          </div>
          <span className="text-sm font-semibold">拼豆大师</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            · 图片转像素画
          </span>
        </div>
        <div className="flex items-center gap-1">
          {/* 移动端：打开参数面板 */}
          <Button
            variant="ghost"
            size="sm"
            className="md:hidden"
            onClick={() => setPanelOpen(true)}
          >
            <SlidersHorizontal className="size-4" />
            参数
          </Button>
          {/* 移动端：打开颜色清单 */}
          <Button
            variant="ghost"
            size="sm"
            className="md:hidden"
            onClick={() => setListOpen(true)}
          >
            <Palette className="size-4" />
            清单
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setQrOpen(true)}>
            <QrCode className="size-4" />
            <span className="hidden sm:inline">扫码进入</span>
          </Button>
        </div>
      </header>

      {/* 主体 */}
      <main className="flex flex-1 overflow-hidden">
        {/* 左侧参数面板（桌面） */}
        <aside className="hidden w-72 shrink-0 border-r border-border md:block">
          <ControlPanel
            params={art.params}
            hasImage={art.hasImage}
            onChange={art.updateParams}
            onImage={handleImage}
          />
        </aside>

        {/* 中间画布 */}
        <section className="flex flex-1 flex-col overflow-hidden">
          {art.error ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <AlertCircle className="size-10 text-destructive" />
              <div className="space-y-1">
                <p className="text-sm font-semibold">图像处理失败</p>
                <p className="max-w-xs text-xs text-muted-foreground">{art.error}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => art.updateParams({ pixelSize: art.params.pixelSize })}
              >
                重试
              </Button>
            </div>
          ) : art.hasImage ? (
            <div className="relative flex flex-1 flex-col overflow-hidden">
              <PixelCanvas
                beadGrid={art.beadGrid}
                palette={art.palette}
                tool={art.tool}
                viewMode={art.params.viewMode}
                currentBeadId={art.currentBeadId}
                showGrid={art.params.showGrid}
                gridStrength={art.params.gridStrength}
                canUndo={art.canUndo}
                canRedo={art.canRedo}
                onToolChange={art.setTool}
                onCurrentBead={art.setCurrentBeadId}
                onApplyTool={art.applyTool}
                onUndo={art.undo}
                onRedo={art.redo}
                onViewModeChange={(mode) => art.updateParams({ viewMode: mode })}
              />
              {/* 处理中遮罩 */}
              {art.isProcessing && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-sm">
                  <div className="flex items-center gap-2 rounded-lg bg-card px-4 py-2.5 shadow-lg">
                    <Loader2 className="size-4 animate-spin text-primary" />
                    <span className="text-sm text-muted-foreground">处理中...</span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 p-4">
              <ControlPanel
                params={art.params}
                hasImage={false}
                onChange={art.updateParams}
                onImage={handleImage}
              />
            </div>
          )}
        </section>

        {/* 右侧颜色清单（桌面） */}
        <aside className="hidden w-64 shrink-0 border-l border-border md:block">
          <ColorList
            beadCounts={art.beadCounts}
            beadGrid={art.beadGrid}
            currentBeadId={art.currentBeadId}
            mard={art.mard}
            onPickColor={art.setCurrentBeadId}
            onExportPng={handleExportPng}
            onExportCsv={handleExportCsv}
          />
        </aside>
      </main>

      {/* 移动端参数抽屉 */}
      <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
        <SheetContent side="left" className="w-[85vw] max-w-xs p-0">
          <SheetHeader className="px-4 pt-4">
            <SheetTitle>参数设置</SheetTitle>
          </SheetHeader>
          <ControlPanel
            params={art.params}
            hasImage={art.hasImage}
            onChange={art.updateParams}
            onImage={handleImage}
          />
        </SheetContent>
      </Sheet>

      {/* 移动端清单抽屉 */}
      <Sheet open={listOpen} onOpenChange={setListOpen}>
        <SheetContent side="right" className="w-[85vw] max-w-xs p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>颜色清单</SheetTitle>
          </SheetHeader>
          <ColorList
            beadCounts={art.beadCounts}
            beadGrid={art.beadGrid}
            currentBeadId={art.currentBeadId}
            mard={art.mard}
            onPickColor={(id) => {
              art.setCurrentBeadId(id);
              setListOpen(false);
            }}
            onExportPng={handleExportPng}
            onExportCsv={handleExportCsv}
          />
        </SheetContent>
      </Sheet>

      {/* 二维码弹窗 */}
      <QrDialog open={qrOpen} onOpenChange={setQrOpen} />

      <Toaster position="top-center" theme="dark" />
    </div>
    </ErrorBoundary>
  );
}

export default App;
