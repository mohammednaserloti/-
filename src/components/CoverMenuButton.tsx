import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, MoreVertical, Move, Trash2 } from 'lucide-react';

interface CoverMenuButtonProps {
  hasCover: boolean;
  canAdjust: boolean;
  onChangeCover: () => void;
  onAdjustCover: () => void;
  onDeleteCover: () => void;
  className?: string;
}

export const CoverMenuButton: React.FC<CoverMenuButtonProps> = ({
  hasCover,
  canAdjust,
  onChangeCover,
  onAdjustCover,
  onDeleteCover,
  className = 'absolute top-2.5 left-2.5 z-20',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <div ref={rootRef} className={className} dir="rtl">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label="خيارات صورة الغلاف"
        title="خيارات صورة الغلاف"
        className="w-8 h-8 rounded-full bg-slate-950/60 hover:bg-slate-950/80 text-white backdrop-blur-xs border border-white/25 flex items-center justify-center shadow-sm cursor-pointer transition-colors"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open && (
        <div className="absolute top-10 left-0 w-44 rounded-2xl bg-white dark:bg-[#222831] border border-slate-200 dark:border-[#303947] shadow-xl py-1.5 z-30 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onChangeCover();
            }}
            className="w-full px-3 py-2 text-right text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-[#181c22] flex items-center gap-2 cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>{hasCover ? 'تغيير الغلاف' : 'إضافة صورة غلاف'}</span>
          </button>

          {hasCover && canAdjust && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAdjustCover();
              }}
              className="w-full px-3 py-2 text-right text-xs font-extrabold text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-[#181c22] flex items-center gap-2 cursor-pointer"
            >
              <Move className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>تحريك وتعديل الغلاف</span>
            </button>
          )}

          {hasCover && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onDeleteCover();
              }}
              className="w-full px-3 py-2 text-right text-xs font-extrabold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35 flex items-center gap-2 cursor-pointer border-t border-slate-100 dark:border-[#2f3744]"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>حذف الغلاف</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
