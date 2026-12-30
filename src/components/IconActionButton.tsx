import React, { useCallback, useRef, useState } from 'react';

export type IconActionVariant =
  | 'neutral'
  | 'primary'
  | 'save'
  | 'delete'
  | 'share'
  | 'warning'
  | 'ghost';

interface IconActionButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: React.ReactNode;
  label: string;
  variant?: IconActionVariant;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
  badge?: number | string;
}

const VARIANT_CLASSES: Record<IconActionVariant, string> = {
  neutral:
    'bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]',
  primary:
    'bg-white dark:bg-[#22222a] border border-slate-400 dark:border-white/60 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#2a2a34]',
  save:
    'bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]',
  delete:
    'bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-red-600 hover:border-red-500 hover:text-white',
  share:
    'bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]',
  warning:
    'bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]',
  ghost:
    'bg-transparent hover:bg-slate-200/70 dark:hover:bg-[#1e1e24] border border-transparent text-slate-900 dark:text-white',
};

/**
 * Reusable icon-only action button with unified shape (w-8 h-8 rounded-xl),
 * unified white icons in dark mode, aria-label, and hover/long-press tooltip.
 */
export const IconActionButton: React.FC<IconActionButtonProps> = ({
  icon,
  label,
  variant = 'neutral',
  size = 'md',
  active = false,
  badge,
  className = '',
  type = 'button',
  onPointerDown,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  onMouseEnter,
  onMouseLeave,
  ...rest
}) => {
  const [showTip, setShowTip] = useState(false);
  const timerRef = useRef<number | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    clearTimer();
    timerRef.current = window.setTimeout(() => setShowTip(true), 420);
    onPointerDown?.(e);
  };

  const handlePointerEnd = (
    e: React.PointerEvent<HTMLButtonElement>,
    cb?: React.PointerEventHandler<HTMLButtonElement>
  ) => {
    clearTimer();
    window.setTimeout(() => setShowTip(false), 700);
    cb?.(e);
  };

  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 min-w-[32px] min-h-[32px] rounded-xl'
      : size === 'lg'
      ? 'min-w-[44px] min-h-[44px] rounded-xl'
      : 'w-8 h-8 min-w-[32px] min-h-[32px] rounded-xl';

  return (
    <span className="relative inline-flex shrink-0">
      <button
        type={type}
        aria-label={label}
        title={label}
        onPointerDown={handlePointerDown}
        onPointerUp={(e) => handlePointerEnd(e, onPointerUp)}
        onPointerLeave={(e) => handlePointerEnd(e, onPointerLeave)}
        onPointerCancel={(e) => handlePointerEnd(e, onPointerCancel)}
        onMouseEnter={(e) => {
          setShowTip(true);
          onMouseEnter?.(e);
        }}
        onMouseLeave={(e) => {
          setShowTip(false);
          onMouseLeave?.(e);
        }}
        className={`relative inline-flex items-center justify-center rounded-xl transition-all active:scale-95 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${sizeClass} ${VARIANT_CLASSES[variant]} ${
          active ? 'ring-2 ring-white/50' : ''
        } ${className}`}
        {...rest}
      >
        {icon}
        {badge !== undefined && badge !== '' && badge !== 0 && (
          <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center leading-none border border-white dark:border-[#000000]">
            {badge}
          </span>
        )}
      </button>
      {showTip && (
        <span
          role="tooltip"
          className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 z-[150] whitespace-nowrap rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-2 py-1 text-[10px] font-bold shadow-lg"
        >
          {label}
        </span>
      )}
    </span>
  );
};
