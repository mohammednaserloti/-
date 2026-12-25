import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Minus, Move, Plus, RotateCcw, RotateCw, X } from 'lucide-react';

export interface ImageCropModalProps {
  imageSrc: string;
  aspect: 'avatar' | 'cover';
  titleAr?: string;
  outputWidth?: number;
  outputQuality?: number;
  onConfirm: (croppedDataUrl: string) => void;
  onCancel: () => void;
}

const FRAME_DIMS = {
  avatar: { width: 240, height: 240, outW: 420, outH: 420, quality: 0.82 },
  cover: { width: 320, height: 100, outW: 960, outH: 300, quality: 0.78 },
} as const;

export const ImageCropModal: React.FC<ImageCropModalProps> = ({
  imageSrc,
  aspect,
  titleAr,
  outputWidth,
  outputQuality,
  onConfirm,
  onCancel,
}) => {
  const spec = FRAME_DIMS[aspect];
  const frameW = spec.width;
  const frameH = spec.height;

  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, pointerId: -1, startX: 0, startY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    setImgEl(null);
    setLoadError(null);
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });

    const img = new Image();
    if (!imageSrc.startsWith('data:') && !imageSrc.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => setImgEl(img);
    img.onerror = () =>
      setLoadError('تعذر فتح هذه الصورة للتعديل. اختر صورة مباشرة من جهازك.');
    img.src = imageSrc;
  }, [imageSrc]);

  const metrics = useMemo(() => {
    if (!imgEl) {
      return { baseScale: 1, drawW: frameW, drawH: frameH, maxX: 0, maxY: 0 };
    }
    const swapped = rotation === 90 || rotation === 270;
    const natW = swapped ? imgEl.naturalHeight : imgEl.naturalWidth;
    const natH = swapped ? imgEl.naturalWidth : imgEl.naturalHeight;
    // Scale so the rotated image always covers the crop frame at zoom=1
    const baseScale = Math.max(frameW / Math.max(1, natW), frameH / Math.max(1, natH));
    const totalScale = baseScale * zoom;
    const drawW = natW * totalScale;
    const drawH = natH * totalScale;
    return {
      baseScale,
      drawW,
      drawH,
      maxX: Math.max(0, (drawW - frameW) / 2),
      maxY: Math.max(0, (drawH - frameH) / 2),
    };
  }, [imgEl, rotation, zoom, frameW, frameH]);

  const clampOffset = useCallback(
    (x: number, y: number) => ({
      x: Math.max(-metrics.maxX, Math.min(metrics.maxX, x)),
      y: Math.max(-metrics.maxY, Math.min(metrics.maxY, y)),
    }),
    [metrics.maxX, metrics.maxY]
  );

  useEffect(() => {
    setOffset((prev) => {
      const next = clampOffset(prev.x, prev.y);
      return next.x === prev.x && next.y === prev.y ? prev : next;
    });
  }, [clampOffset]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imgEl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.origX + dx, dragRef.current.origY + dy));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.pointerId === e.pointerId) {
      dragRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleConfirm = () => {
    if (!imgEl) return;
    setSaving(true);
    try {
      const outW = outputWidth ?? spec.outW;
      const outH = Math.round((outW * frameH) / frameW);
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setLoadError('تعذر تجهيز الصورة على هذا الجهاز.');
        setSaving(false);
        return;
      }

      const ratio = outW / frameW;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, outW, outH);

      ctx.save();
      ctx.translate(outW / 2 + offset.x * ratio, outH / 2 + offset.y * ratio);
      ctx.rotate((rotation * Math.PI) / 180);
      const totalScale = metrics.baseScale * zoom * ratio;
      const w = imgEl.naturalWidth * totalScale;
      const h = imgEl.naturalHeight * totalScale;
      ctx.drawImage(imgEl, -w / 2, -h / 2, w, h);
      ctx.restore();

      const dataUrl = canvas.toDataURL('image/jpeg', outputQuality ?? spec.quality);
      onConfirm(dataUrl);
    } catch {
      setLoadError('تعذر حفظ التعديل على هذه الصورة. جرّب اختيار الصورة من جهازك.');
      setSaving(false);
    }
  };

  const clamped = clampOffset(offset.x, offset.y);
  const rawDrawW = imgEl ? imgEl.naturalWidth * metrics.baseScale * zoom : frameW;
  const rawDrawH = imgEl ? imgEl.naturalHeight * metrics.baseScale * zoom : frameH;

  return (
    <div
      className="fixed inset-0 z-[95] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3"
      dir="rtl"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-3xl p-4 shadow-2xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
              {titleAr || (aspect === 'cover' ? 'تعديل صورة الغلاف' : 'تعديل الصورة الشخصية')}
            </h3>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
              <Move className="w-3 h-3 text-blue-500 shrink-0" />
              <span>اسحب الصورة لتحريكها واستخدم الشريط للتكبير والتدوير</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="إغلاق"
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#181c22] text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Crop Viewport */}
        <div className="bg-slate-950 rounded-2xl p-4 flex items-center justify-center select-none overflow-hidden min-h-[220px]">
          {loadError ? (
            <div className="text-center text-xs font-bold text-rose-300 px-3">{loadError}</div>
          ) : !imgEl ? (
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري تحميل الصورة...</span>
            </div>
          ) : (
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ width: frameW, height: frameH, touchAction: 'none' }}
              className={`relative overflow-hidden cursor-grab active:cursor-grabbing border-2 border-white/90 shadow-2xl ${
                aspect === 'avatar' ? 'rounded-2xl' : 'rounded-xl'
              }`}
            >
              <img
                src={imageSrc}
                alt="crop-preview"
                draggable={false}
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: rawDrawW,
                  height: rawDrawH,
                  maxWidth: 'none',
                  maxHeight: 'none',
                  transform: `translate(calc(-50% + ${clamped.x}px), calc(-50% + ${clamped.y}px)) rotate(${rotation}deg)`,
                  pointerEvents: 'none',
                  userSelect: 'none',
                }}
              />
              {/* Subtle rule-of-thirds guide */}
              <div className="pointer-events-none absolute inset-0 border border-white/30">
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/20" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/20" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/20" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/20" />
              </div>
            </div>
          )}
        </div>

        {/* Zoom & Rotate Controls */}
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!imgEl}
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
              aria-label="تصغير"
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#181c22] text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-45"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={1}
              max={3.5}
              step={0.05}
              value={zoom}
              disabled={!imgEl}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 accent-blue-600 cursor-pointer"
            />
            <button
              type="button"
              disabled={!imgEl}
              onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.15).toFixed(2))))}
              aria-label="تكبير"
              className="p-2 rounded-xl bg-slate-100 dark:bg-[#181c22] text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-45"
            >
              <Plus className="w-4 h-4" />
            </button>
            <span className="text-[11px] font-mono-tech font-bold text-slate-500 dark:text-slate-400 w-10 text-center">
              {zoom.toFixed(1)}×
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={!imgEl}
              onClick={() => {
                setRotation((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270));
                setOffset({ x: 0, y: 0 });
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#181c22] border border-slate-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>تدوير 90°</span>
            </button>
            <button
              type="button"
              disabled={!imgEl}
              onClick={() => {
                setZoom(1);
                setRotation(0);
                setOffset({ x: 0, y: 0 });
              }}
              className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#181c22] border border-slate-200 dark:border-[#303947] text-slate-600 dark:text-slate-300 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إعادة ضبط</span>
            </button>
          </div>
        </div>

        {/* Save / Cancel */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={!imgEl || saving}
            onClick={handleConfirm}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-55 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            <span>حفظ التعديل</span>
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#181c22] border border-slate-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
};
