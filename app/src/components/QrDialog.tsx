import { useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Smartphone } from 'lucide-react';

interface QrDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QrDialog({ open, onOpenChange }: QrDialogProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const url = window.location.href;
    QRCode.toCanvas(canvasRef.current, url, {
      width: 240,
      margin: 2,
      color: { dark: '#000000', light: '#ffffff' },
    });
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xs">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="size-5" />
            手机扫码进入
          </DialogTitle>
          <DialogDescription>
            用手机相机或微信扫一扫，即可在手机上打开并从相册上传图片
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-3 py-2">
          <canvas ref={canvasRef} className="rounded-lg" />
          <p className="break-all text-center text-xs text-muted-foreground">
            {typeof window !== 'undefined' ? window.location.href : ''}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
