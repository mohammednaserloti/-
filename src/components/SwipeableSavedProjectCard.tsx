import React, { useRef, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import { SavedProjectMeta } from '../utils/projectStore';

interface SwipeableSavedProjectCardProps {
  project: SavedProjectMeta;
  isFavorite: boolean;
  onOpen: (project: SavedProjectMeta) => void;
  onToggleFavorite: (projectId: string, e?: React.MouseEvent) => void;
  onDelete: (project: SavedProjectMeta) => void;
  subtitle?: string;
  compact?: boolean;
  className?: string;
}

export const SwipeableSavedProjectCard: React.FC<SwipeableSavedProjectCardProps> = ({
  project,
  isFavorite,
  onOpen,
  onToggleFavorite,
  onDelete,
  subtitle,
  compact = false,
  className = '',
}) => {
  const [swipeDx, setSwipeDx] = useState(0);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipeLockedAxisRef = useRef<'none' | 'h' | 'v'>('none');
  const didSwipeRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
    swipeLockedAxisRef.current = 'none';
    didSwipeRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;

    if (swipeLockedAxisRef.current === 'none') {
      if (Math.abs(dy) > 9 && Math.abs(dy) >= Math.abs(dx)) {
        swipeLockedAxisRef.current = 'v';
        swipeStartRef.current = null;
        setSwipeDx(0);
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        swipeLockedAxisRef.current = 'h';
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
    }

    if (swipeLockedAxisRef.current === 'h') {
      didSwipeRef.current = true;
      setSwipeDx(Math.max(-96, Math.min(96, dx)));
    }
  };

  const handlePointerUpOrCancel = () => {
    if (!swipeStartRef.current && swipeDx === 0) return;
    const finalDx = swipeDx;
    swipeStartRef.current = null;
    swipeLockedAxisRef.current = 'none';
    setSwipeDx(0);

    if (finalDx > 52) {
      onDelete(project);
    } else if (finalDx < -52) {
      onToggleFavorite(project.id);
    }
    window.setTimeout(() => {
      didSwipeRef.current = false;
    }, 60);
  };

  return (
    <div
      className={`relative overflow-hidden select-none touch-pan-y ${
        compact ? 'rounded-xl' : 'rounded-2xl'
      } ${className}`}
    >
      {/* Background Action Reveals: Right Drag = Delete | Left Drag = Toggle Favorite */}
      <div className="absolute inset-0 flex items-center justify-between pointer-events-none">
        <div
          className={`h-full flex items-center gap-1.5 px-3 text-white font-extrabold transition-opacity ${
            compact ? 'text-[11px]' : 'text-xs'
          } ${
            swipeDx > 16 ? 'opacity-100 bg-red-600' : 'opacity-0 bg-red-600'
          }`}
        >
          <Trash2 className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          <span>حذف</span>
        </div>
        <div
          className={`h-full flex items-center gap-1.5 px-3 text-white font-extrabold transition-opacity ${
            compact ? 'text-[11px]' : 'text-xs'
          } ${
            swipeDx < -16 ? 'opacity-100 bg-amber-500' : 'opacity-0 bg-amber-500'
          }`}
        >
          <span>{isFavorite ? 'إزالة' : 'المفضلة'}</span>
          <Star className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} fill-white`} />
        </div>
      </div>

      {/* Foreground Card */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        style={{
          transform: `translateX(${swipeDx}px)`,
          transition: swipeDx === 0 ? 'transform 180ms ease-out' : 'none',
        }}
        className={`relative flex items-center justify-between gap-2 border transition-colors ${
          compact
            ? 'p-2 rounded-xl bg-slate-50 dark:bg-[#1a1f27] border-slate-200/80 dark:border-[#2d3541] hover:border-blue-400'
            : 'p-3 rounded-2xl bg-white dark:bg-[#222831] border-blue-100/90 dark:border-[#2f3744] hover:border-blue-400 shadow-xs'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            if (didSwipeRef.current) return;
            onOpen(project);
          }}
          className="flex-1 text-right min-w-0 cursor-pointer"
        >
          <div
            className={`font-extrabold text-slate-900 dark:text-white truncate ${
              compact ? 'text-xs' : 'text-sm'
            }`}
          >
            {project.nameAr}
          </div>
          <div
            className={`text-blue-600 dark:text-blue-400 truncate mt-0.5 ${
              compact ? 'text-[10px]' : 'text-xs'
            }`}
          >
            {subtitle ?? project.summaryAr}
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(project.id, e);
            }}
            title={isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
            aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
            className={`rounded-xl hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer ${
              compact ? 'p-1.5' : 'p-2'
            }`}
          >
            <Star
              className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${
                isFavorite ? 'text-amber-400 fill-amber-400' : 'text-slate-400'
              }`}
            />
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(project);
            }}
            title="حذف الملف"
            aria-label="حذف الملف"
            className={`rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer ${
              compact ? 'p-1.5' : 'p-2'
            }`}
          >
            <Trash2 className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          </button>
        </div>
      </div>
    </div>
  );
};
