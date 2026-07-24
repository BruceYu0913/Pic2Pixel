import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Button } from '@/components/ui/button';
import { Sparkles, RotateCcw } from 'lucide-react';
import type {
  AspectRatio,
  ColorScheme,
  Dithering,
  MatchMode,
  RenderParams,
  SamplingMode,
} from '@/types';
import { UploadZone } from './UploadZone';

interface ControlPanelProps {
  params: RenderParams;
  hasImage: boolean;
  onChange: (partial: Partial<RenderParams>) => void;
  onImage: (file: File) => void;
}

const RATIOS: { value: AspectRatio; label: string }[] = [
  { value: 'original', label: '原始比例' },
  { value: '1:1', label: '1 : 1' },
  { value: '4:3', label: '4 : 3' },
  { value: '3:4', label: '3 : 4' },
  { value: '16:9', label: '16 : 9' },
  { value: '9:16', label: '9 : 16' },
];

const DITHERS: { value: Dithering; label: string }[] = [
  { value: 'none', label: '关闭' },
  { value: 'floyd-steinberg', label: 'Floyd-Steinberg' },
  { value: 'bayer', label: 'Bayer' },
];

const COLOR_OPTIONS = [
  { value: '0', label: '全部色板 (70色)' },
  { value: '8', label: '8 色' },
  { value: '16', label: '16 色' },
  { value: '24', label: '24 色' },
  { value: '32', label: '32 色' },
  { value: '48', label: '48 色' },
  { value: '64', label: '64 色' },
];

const SCHEMES: { value: ColorScheme; label: string }[] = [
  { value: 'natural', label: '自然取色' },
  { value: 'bright', label: '明亮清透' },
  { value: 'soft', label: '柔和少斑块' },
  { value: 'contrast', label: '高对比' },
  { value: 'skin', label: '肤色优先' },
];

const SAMPLING_MODES: { value: SamplingMode; label: string }[] = [
  { value: 'average', label: '块平均（适合照片）' },
  { value: 'center', label: '中心采样（适合像素图）' },
  { value: 'dominant', label: '主导色（识别原图推荐）' },
];

const MATCH_MODES: { value: MatchMode; label: string }[] = [
  { value: 'ciede2000', label: 'CIEDE2000（修复绿色变灰）' },
  { value: 'oklab', label: 'OKLab 感知均匀' },
  { value: 'hsl', label: 'HSL 加权（色调优先）' },
];

export function ControlPanel({
  params,
  hasImage,
  onChange,
  onImage,
}: ControlPanelProps) {
  const hasAdjustment =
    params.brightness !== 0 || params.contrast !== 0 || params.saturation !== 0;

  return (
    <div className="flex h-full flex-col gap-5 overflow-y-auto p-4">
      {!hasImage && (
        <div className="min-h-[280px]">
          <UploadZone onImage={onImage} />
        </div>
      )}

      {hasImage && (
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-muted-foreground">图片</span>
          <UploadZone onImage={onImage} compact />
        </div>
      )}

      <Separator />

      {/* 像素大小：始终显示在照片下方 */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>像素大小</Label>
          <span className="text-xs font-medium text-muted-foreground">
            {params.pixelSize}px
          </span>
        </div>
        <Slider
          value={[params.pixelSize]}
          min={2}
          max={40}
          step={1}
          onValueChange={(v) => onChange({ pixelSize: v[0] })}
        />
        <p className="text-xs text-muted-foreground">
          数值越大，拼豆图案越粗（豆数越少）
        </p>
      </div>

      {hasImage && (
        <>
          <Separator />

          {/* 采样模式 */}
          <div className="space-y-2">
            <Label>采样模式</Label>
            <Select
              value={params.samplingMode}
              onValueChange={(v) => onChange({ samplingMode: v as SamplingMode })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SAMPLING_MODES.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              照片用块平均，已有像素图用中心采样
            </p>
          </div>

          <Separator />

          {/* 长宽比 */}
          <div className="space-y-2">
            <Label>长宽比</Label>
            <Select
              value={params.aspectRatio}
              onValueChange={(v) => onChange({ aspectRatio: v as AspectRatio })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RATIOS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* 色彩方案 */}
          <div className="space-y-2">
            <Label>色彩方案</Label>
            <Select
              value={params.colorScheme}
              onValueChange={(v) => onChange({ colorScheme: v as ColorScheme })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SCHEMES.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              预设色彩风格，可与下方手动调整叠加
            </p>
          </div>

          {/* 颜色数量 */}
          <div className="space-y-2">
            <Label>颜色数量</Label>
            <Select
              value={String(params.colorCount)}
              onValueChange={(v) => onChange({ colorCount: Number(v) })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COLOR_OPTIONS.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              限制使用的拼豆颜色种类（K-Means 智能选色）
            </p>
          </div>

          {/* 抖动 */}
          <div className="space-y-2">
            <Label>抖动</Label>
            <Select
              value={params.dithering}
              onValueChange={(v) => onChange({ dithering: v as Dithering })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DITHERS.map((d) => (
                  <SelectItem key={d.value} value={d.value}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Floyd-Steinberg 可在色数少时改善过渡
            </p>
          </div>

          {/* 色彩匹配算法 */}
          <div className="space-y-2">
            <Label>色彩匹配算法</Label>
            <Select
              value={params.matchMode}
              onValueChange={(v) => onChange({ matchMode: v as MatchMode })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MATCH_MODES.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              CIEDE2000 对色相/饱和度最敏感，可避免低饱和绿色被误判为灰
            </p>
          </div>

          <Separator />

          {/* 图像预处理 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label>色彩调整</Label>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 px-2 text-xs"
                  onClick={() => onChange({ brightness: 5, contrast: 15, saturation: 25 })}
                >
                  <Sparkles className="h-3 w-3" />
                  智能增强
                </Button>
                {hasAdjustment && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1 px-2 text-xs"
                    onClick={() => onChange({ brightness: 0, contrast: 0, saturation: 0 })}
                  >
                    <RotateCcw className="h-3 w-3" />
                    重置
                  </Button>
                )}
              </div>
            </div>

            {/* 亮度 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">亮度</span>
                <span className="text-xs font-medium text-muted-foreground">
                  {params.brightness > 0 ? `+${params.brightness}` : params.brightness}
                </span>
              </div>
              <Slider
                value={[params.brightness]}
                min={-50}
                max={50}
                step={1}
                onValueChange={(v) => onChange({ brightness: v[0] })}
              />
            </div>

            {/* 对比度 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">对比度</span>
                <span className="text-xs font-medium text-muted-foreground">
                  {params.contrast > 0 ? `+${params.contrast}` : params.contrast}
                </span>
              </div>
              <Slider
                value={[params.contrast]}
                min={-50}
                max={50}
                step={1}
                onValueChange={(v) => onChange({ contrast: v[0] })}
              />
            </div>

            {/* 饱和度 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">饱和度</span>
                <span className="text-xs font-medium text-muted-foreground">
                  {params.saturation > 0 ? `+${params.saturation}` : params.saturation}
                </span>
              </div>
              <Slider
                value={[params.saturation]}
                min={-50}
                max={50}
                step={1}
                onValueChange={(v) => onChange({ saturation: v[0] })}
              />
            </div>
          </div>

          <Separator />

          {/* 格线强度 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>格线强度</Label>
              <span className="text-xs font-medium text-muted-foreground">
                {params.gridStrength}%
              </span>
            </div>
            <Slider
              value={[params.gridStrength]}
              min={0}
              max={100}
              step={5}
              onValueChange={(v) => onChange({ gridStrength: v[0] })}
            />
          </div>

          {/* 网格显示 */}
          <div className="flex items-center justify-between">
            <Label htmlFor="grid-switch">显示网格</Label>
            <Switch
              id="grid-switch"
              checked={params.showGrid}
              onCheckedChange={(c) => onChange({ showGrid: c })}
            />
          </div>

          <Separator />

          {/* 色板 */}
          <div className="space-y-2">
            <Label>拼豆色板</Label>
            <Select
              value={params.paletteId}
              onValueChange={(v) => onChange({ paletteId: v })}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="hama">Hama Midi (70色)</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              后续可扩展 Perler / Artkal / 自定义
            </p>
          </div>
        </>
      )}
    </div>
  );
}
