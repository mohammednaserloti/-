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
    'bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-[#273040]',
  primary:
    'bg-blue-600 hover:bg-blue-500 text-white border border-blue-500 shadow-xs',
  save:
    'bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-500 shadow-xs',
  delete:
    'bg-red-600 hover:bg-red-500 text-white border border-red-500 shadow-xs',
  share:
    'bg-sky-600 hover:bg-sky-500 text-white border border-sky-500 shadow-xs',
  warning:
    'bg-amber-500 hover:bg-amber-400 text-slate-950 border border-amber-400 shadow-xs',
  ghost:
    'bg-transparent hover:bg-slate-200/70 dark:hover:bg-[#2c3543] border border-transparent text-slate-700 dark:text-slate-200',
};

/**
 * Reusable icon-only action button with compact sm toolbar option,
 * semantic colors, aria-label, and hover/long-press tooltip.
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
      ? 'w-7 h-7 min-w-[28px] min-h-[28px] sm:w-8 sm:h-8 sm:min-w-[32px] sm:min-h-[32px] rounded-lg'
      : size === 'lg'
      ? 'min-w-[44px] min-h-[44px] rounded-xl'
      : 'w-9 h-9 min-w-[36px] min-h-[36px] rounded-xl';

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
        className={`relative inline-flex items-center justify-center rounded-xl transition-all active:scale-95 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${sizeClass} ${VARIANT_CLASSES[variant]} ${
          active ? 'ring-2 ring-blue-500/70' : ''
        } ${className}`}
        {...rest}
      >
        {icon}
        {badge !== undefined && badge !== '' && badge !== 0 && (
          <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold flex items-center justify-center leading-none border border-white dark:border-[#181c22]">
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
