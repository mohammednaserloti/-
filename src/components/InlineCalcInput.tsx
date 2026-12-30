import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calculator, Delete, Check, X } from 'lucide-react';

/**
 * Pure recursive-descent arithmetic evaluator (+, -, *, /, parentheses, decimals).
 * Zero eval() / Function() usage for security.
 */
function safeEvaluateMath(expr: string): number | null {
  const sanitized = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\s+/g, '');
  if (!sanitized || !/^[0-9+\-*/().]+$/.test(sanitized)) return null;

  let pos = 0;
  const peek = () => sanitized[pos];

  const parseExpression = (): number => {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = sanitized[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  };

  const parseTerm = (): number => {
    let val = parseFactor();
    while (peek() === '*' || peek() === '/') {
      const op = sanitized[pos++];
      const rhs = parseFactor();
      if (op === '/') {
        if (rhs === 0) throw new Error('div0');
        val /= rhs;
      } else {
        val *= rhs;
      }
    }
    return val;
  };

  const parseFactor = (): number => {
    if (peek() === '+') {
      pos++;
      return parseFactor();
    }
    if (peek() === '-') {
      pos++;
      return -parseFactor();
    }
    if (peek() === '(') {
      pos++;
      const val = parseExpression();
      if (sanitized[pos++] !== ')') throw new Error('paren');
      return val;
    }
    const start = pos;
    let dots = 0;
    while (pos < sanitized.length && ((sanitized[pos] >= '0' && sanitized[pos] <= '9') || sanitized[pos] === '.')) {
      if (sanitized[pos] === '.') dots++;
      if (dots > 1) throw new Error('num');
      pos++;
    }
    if (start === pos) throw new Error('num');
    const num = Number(sanitized.slice(start, pos));
    if (!Number.isFinite(num)) throw new Error('num');
    return num;
  };

  try {
    const result = parseExpression();
    if (pos !== sanitized.length || !Number.isFinite(result)) return null;
    return Math.round(result * 10000) / 10000;
  } catch {
    return null;
  }
}

export interface InlineCalcInputProps {
  value: string | number;
  onChangeValue: (val: string) => void;
  min?: number;
  max?: number;
  step?: number | string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  title?: string;
  className?: string;
  inputClassName?: string;
  allowDecimal?: boolean;
  darkOnly?: boolean;
}

export const InlineCalcInput: React.FC<InlineCalcInputProps> = ({
  value,
  onChangeValue,
  min,
  max,
  step,
  placeholder,
  required,
  disabled,
  title,
  className = '',
  inputClassName = '',
  allowDecimal = true,
  darkOnly = false,
}) => {
  const [open, setOpen] = useState(false);
  const [expr, setExpr] = useState('');
  const [errorMsg, setErrorMsg] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  const openPopover = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    const rawVal = value === '' || value === null || value === undefined ? '' : String(value);
    setExpr(rawVal);
    setErrorMsg(false);
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const popW = 212;
      const popH = 264;
      let left = rect.left;
      if (left + popW > window.innerWidth - 8) left = window.innerWidth - popW - 8;
      if (left < 8) left = 8;
      let top = rect.bottom + 6;
      if (top + popH > window.innerHeight - 8) {
        top = Math.max(8, rect.top - popH - 6);
      }
      setPopoverPos({ top, left });
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onOutside = (ev: PointerEvent) => {
      const target = ev.target as Node;
      if (popRef.current?.contains(target) || btnRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onScrollOrResize = () => setOpen(false);
    document.addEventListener('pointerdown', onOutside, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('pointerdown', onOutside, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open]);

  const preview = expr ? safeEvaluateMath(expr) : null;

  const appendToken = (tok: string) => {
    setErrorMsg(false);
    setExpr((prev) => {
      if (tok === '.' && !allowDecimal) return prev;
      if (tok === '000') {
        if (!prev) return prev;
        const last = prev[prev.length - 1];
        if (!/[0-9.]/.test(last)) return prev;
        return prev + '000';
      }
      if (['+', '-', '×', '÷'].includes(tok)) {
        if (!prev) return tok === '-' ? '-' : '';
        const last = prev[prev.length - 1];
        if (['+', '-', '×', '÷'].includes(last)) {
          return prev.slice(0, -1) + tok;
        }
      }
      return prev + tok;
    });
  };

  const handleEquals = () => {
    const res = safeEvaluateMath(expr);
    if (res === null) {
      setErrorMsg(true);
      return;
    }
    setExpr(String(res));
    setErrorMsg(false);
  };

  const handleApply = () => {
    let res = expr.trim() === '' ? 0 : safeEvaluateMath(expr);
    if (res === null) {
      setErrorMsg(true);
      return;
    }
    if (min !== undefined) res = Math.max(min, res);
    if (max !== undefined) res = Math.min(max, res);
    onChangeValue(String(res));
    setOpen(false);
  };

  const keys = [
    ['7', '8', '9', '÷'],
    ['4', '5', '6', '×'],
    ['1', '2', '3', '-'],
    ['0', allowDecimal ? '.' : '00', '=', '+'],
  ];

  return (
    <div className={`relative flex items-center w-full min-w-0 ${className}`}>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        title={title}
        onChange={(e) => onChangeValue(e.target.value)}
        className={`w-full min-w-0 pl-8 ${inputClassName}`}
      />
      <button
        ref={btnRef}
        type="button"
        disabled={disabled}
        onClick={openPopover}
        title="آلة حاسبة سريعة"
        aria-label="آلة حاسبة سريعة"
        className={`absolute left-1 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 ${
          open
            ? 'bg-blue-600 text-white'
            : darkOnly
            ? 'bg-slate-800 hover:bg-orange-600 text-orange-300 hover:text-white'
            : 'bg-blue-500/12 dark:bg-blue-500/20 hover:bg-blue-600 text-blue-600 dark:text-blue-300 hover:text-white'
        }`}
      >
        <Calculator className="w-3.5 h-3.5" />
      </button>

      {open &&
        popoverPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popRef}
            dir="ltr"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{ top: popoverPos.top, left: popoverPos.left, width: 212 }}
            className="fixed z-[120] rounded-2xl border border-blue-300 dark:border-[#3b4759] bg-white dark:bg-[#1a2230] shadow-2xl p-2 space-y-1.5 select-none animate-popover-in"
          >
            <div className="flex items-center justify-between gap-1 px-1">
              <span className="text-[10px] font-extrabold text-blue-600 dark:text-blue-300 flex items-center gap-1">
                <Calculator className="w-3 h-3" />
                حاسبة سريعة
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="إغلاق"
                className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            <div
              className={`rounded-xl px-2.5 py-1.5 text-right font-mono-tech border ${
                errorMsg
                  ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#10151e]'
              }`}
            >
              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate min-h-[18px]">
                {expr || '0'}
              </div>
              <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 truncate min-h-[14px]">
                {errorMsg ? 'صيغة غير صحيحة' : preview !== null ? `= ${preview.toLocaleString()}` : ''}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1">
              <button
                type="button"
                onClick={() => {
                  setExpr('');
                  setErrorMsg(false);
                }}
                className="py-1.5 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[11px] font-extrabold cursor-pointer active:scale-95"
              >
                C
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpr((p) => p.slice(0, -1));
                  setErrorMsg(false);
                }}
                aria-label="مسح رقم"
                className="py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Delete className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => appendToken('000')}
                title="إضافة 3 أصفار"
                aria-label="إضافة 3 أصفار"
                className="py-1.5 rounded-lg bg-blue-100 dark:bg-blue-950/70 hover:bg-blue-600 text-blue-700 dark:text-blue-300 hover:text-white text-[11px] font-mono-tech font-extrabold cursor-pointer active:scale-95 transition-colors"
              >
                000
              </button>
              <button
                type="button"
                onClick={handleApply}
                title="تطبيق الناتج"
                aria-label="تطبيق الناتج"
                className="py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Check className="w-3.5 h-3.5" />
              </button>

              {keys.flat().map((k) => {
                const isOp = ['÷', '×', '-', '+'].includes(k);
                const isEq = k === '=';
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() => (isEq ? handleEquals() : appendToken(k))}
                    className={`py-2 rounded-lg text-xs font-mono-tech font-extrabold cursor-pointer active:scale-95 transition-colors ${
                      isEq
                        ? 'bg-blue-600 hover:bg-blue-500 text-white'
                        : isOp
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                        : 'bg-slate-100 dark:bg-[#232d3f] hover:bg-slate-200 dark:hover:bg-[#2d3a50] text-slate-900 dark:text-white'
                    }`}
                  >
                    {k}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
