import { useCallback, useRef, useState } from 'react';
import { Upload, ImageIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface UploadZoneProps {
  onImage: (file: File) => void;
  compact?: boolean;
}

export function UploadZone({ onImage, compact = false }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFile = useCallback(
    (file: File | undefined) => {
      if (!file) return;
      if (!file.type.startsWith('image/')) return;
      onImage(file);
    },
    [onImage],
  );

  if (compact) {
    return (
      <>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <button
          onClick={() => inputRef.current?.click()}
          className="flex items-center gap-2 rounded-md bg-secondary px-3 py-2 text-sm font-medium hover:bg-secondary/70 transition-colors"
        >
          <Upload className="size-4" />
          换图
        </button>
      </>
    );
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFile(e.dataTransfer.files?.[0]);
      }}
      onClick={() => inputRef.current?.click()}
      className={cn(
        'flex h-full min-h-[60vh] w-full cursor-pointer flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed border-border transition-colors',
        dragging && 'border-primary bg-primary/5',
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <div className="flex size-20 items-center justify-center rounded-full bg-secondary">
        <ImageIcon className="size-9 text-muted-foreground" />
      </div>
      <div className="text-center">
        <p className="text-lg font-medium">点击上传或拖拽图片到此</p>
        <p className="mt-1 text-sm text-muted-foreground">
          支持 JPG / PNG / WebP · 也可从手机相册选择
        </p>
      </div>
    </div>
  );
}
