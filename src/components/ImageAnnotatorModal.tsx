import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Circle,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';

interface ImageAnnotatorModalProps {
  imageDataUrl: string;
  onSave: (annotatedDataUrl: string) => void;
  onClose: () => void;
}

type DrawShape =
  | { kind: 'arrow'; x1: number; y1: number; x2: number; y2: number; color: string }
  | { kind: 'circle'; cx: number; cy: number; rx: number; ry: number; color: string };

const MARKER_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6'];

export const ImageAnnotatorModal: React.FC<ImageAnnotatorModalProps> = ({
  imageDataUrl,
  onSave,
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [tool, setTool] = useState<'arrow' | 'circle'>('arrow');
  const [color, setColor] = useState('#ef4444');
  const [shapes, setShapes] = useState<DrawShape[]>([]);
  const [activeShape, setActiveShape] = useState<DrawShape | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setImgLoaded(true);
    };
    img.src = imageDataUrl;
  }, [imageDataUrl]);

  useEffect(() => {
    if (!imgLoaded || !imgRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const img = imgRef.current;
    const maxW = 720;
    const maxH = 720;
    const scale = Math.min(1, maxW / img.width, maxH / img.height);
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    redraw(canvas, img, shapes, activeShape);
  }, [imgLoaded, shapes, activeShape]);

  function redraw(
    canvas: HTMLCanvasElement,
    img: HTMLImageElement,
    list: DrawShape[],
    current: DrawShape | null
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const all = current ? [...list, current] : list;
    for (const s of all) {
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = Math.max(4, Math.round(canvas.width / 110));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (s.kind === 'arrow') {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len = Math.hypot(dx, dy);
        if (len < 4) {
          ctx.restore();
          continue;
        }
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();

        const angle = Math.atan2(dy, dx);
        const headLen = Math.max(16, Math.min(34, canvas.width / 18));
        ctx.beginPath();
        ctx.moveTo(s.x2, s.y2);
        ctx.lineTo(
          s.x2 - headLen * Math.cos(angle - Math.PI / 6),
          s.y2 - headLen * Math.sin(angle - Math.PI / 6)
        );
        ctx.lineTo(
          s.x2 - headLen * Math.cos(angle + Math.PI / 6),
          s.y2 - headLen * Math.sin(angle + Math.PI / 6)
        );
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(s.cx, s.cy, Math.max(4, Math.abs(s.rx)), Math.max(4, Math.abs(s.ry)), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function getCanvasPoint(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getCanvasPoint(e);
    if (tool === 'arrow') {
      setActiveShape({ kind: 'arrow', x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y, color });
    } else {
      setActiveShape({ kind: 'circle', cx: pt.x, cy: pt.y, rx: 1, ry: 1, color });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeShape || !canvasRef.current) return;
    const pt = getCanvasPoint(e);
    if (activeShape.kind === 'arrow') {
      setActiveShape({ ...activeShape, x2: pt.x, y2: pt.y });
    } else {
      setActiveShape({
        ...activeShape,
        rx: Math.abs(pt.x - activeShape.cx),
        ry: Math.abs(pt.y - activeShape.cy),
      });
    }
  };

  const handlePointerUp = () => {
    if (!activeShape) return;
    setShapes((prev) => [...prev, activeShape]);
    setActiveShape(null);
  };

  const handleApply = () => {
    if (!canvasRef.current) return;
    onSave(canvasRef.current.toDataURL('image/jpeg', 0.78));
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92dvh]"
      >
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-blue-100 dark:border-[#303947]">
          <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
            رسم سهم أو دائرة على الصورة
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tools row */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#f4f8ff] dark:bg-[#191f28] border-b border-blue-100 dark:border-[#303947]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTool('arrow')}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer ${
                tool === 'arrow'
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>سهم</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('circle')}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer ${
                tool === 'circle'
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Circle className="w-4 h-4" />
              <span>دائرة</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {MARKER_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setColor(hex)}
                style={{ backgroundColor: hex }}
                className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                  color === hex ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                }`}
                aria-label="لون الرسم"
              />
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShapes((prev) => prev.slice(0, -1))}
              disabled={shapes.length === 0}
              title="تراجع خطوة"
              className="w-9 h-9 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] flex items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShapes([])}
              disabled={shapes.length === 0}
              title="مسح الرسوم"
              className="w-9 h-9 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] flex items-center justify-center text-red-600 dark:text-red-400 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drawing canvas */}
        <div className="flex-1 min-h-0 overflow-auto bg-slate-900 flex items-center justify-center p-2">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="max-w-full max-h-[60dvh] touch-none rounded-lg cursor-crosshair"
          />
        </div>

        <div className="flex items-center gap-2 p-3 border-t border-blue-100 dark:border-[#303947]">
          <button
            type="button"
            onClick={handleApply}
            className="flex-1 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>اعتماد الصورة</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 text-sm font-bold cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
};
