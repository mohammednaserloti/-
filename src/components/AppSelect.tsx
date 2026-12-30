import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface AppSelectOption {
  value: string;
  label: string;
  subLabel?: string;
}

interface AppSelectProps {
  value: string;
  options: AppSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
}

/**
 * Custom styled dropdown matching the app's light/dark theme tokens.
 * Replaces native mobile <select> popups so options always match the app design.
 */
export const AppSelect: React.FC<AppSelectProps> = ({
  value,
  options,
  onChange,
  placeholder = 'اختر...',
  className = '',
  buttonClassName = '',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('touchstart', onDocDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('touchstart', onDocDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((s) => !s)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white text-xs sm:text-sm font-bold text-right cursor-pointer hover:border-blue-400 transition-colors ${buttonClassName}`}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown
          className={`w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 z-50 min-w-full w-max max-w-[min(82vw,230px)] max-h-60 overflow-y-auto bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#3b4759] rounded-xl p-1 shadow-2xl space-y-0.5 animate-popover-in">
          {options.map((opt) => {
            const isSel = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-right text-xs font-bold cursor-pointer transition-colors ${
                  isSel
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-[#1a222d]'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate">{opt.label}</div>
                  {opt.subLabel && (
                    <div
                      className={`text-[10px] truncate ${
                        isSel ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {opt.subLabel}
                    </div>
                  )}
                </div>
                {isSel && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
