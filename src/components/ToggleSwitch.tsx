import React from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  ariaLabel: string;
}

/**
 * Pure sliding pill toggle switch with zero text inside.
 * Slides smoothly between right (OFF) and left (ON) in RTL layouts.
 */
export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      dir="ltr"
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
        disabled
          ? 'opacity-50 cursor-not-allowed'
          : 'cursor-pointer active:scale-95'
      } ${
        checked
          ? 'bg-emerald-500 border-emerald-400 dark:bg-emerald-500 dark:border-emerald-400'
          : 'bg-slate-300 border-slate-300 dark:bg-zinc-700 dark:border-zinc-600'
      }`}
    >
      <span
        className={`pointer-events-none block h-5.5 w-5.5 rounded-full bg-white shadow-md transition-transform duration-200 ease-out ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
};
