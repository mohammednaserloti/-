import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  Copy,
  Delete,
  History,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  hasActiveNumericTarget,
  sendValueToActiveNumericField,
} from '../utils/calcBridge';
import { IconActionButton } from './IconActionButton';

interface CalcHistoryEntry {
  expr: string;
  result: string;
}

const MATH_HISTORY_KEY = 'electrician_math_calc_history_v1';

// Safe recursive-descent mathematical expression evaluator (no eval / Function)
function evaluateMathExpression(raw: string): number | null {
  const cleaned = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, `(${Math.PI})`)
    .replace(/√3/g, `(${Math.sqrt(3)})`)
    .replace(/√\(/g, 'sqrt(')
    .replace(/(\d*\.?\d+)%/g, '($1/100)')
    .replace(/\s+/g, '');

  if (!cleaned) return null;

  let pos = 0;
  const peek = () => cleaned[pos] ?? '';
  const consume = () => cleaned[pos++] ?? '';

  const parseExpression = (): number => {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('div0');
        left /= right;
      } else {
        left = left % right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (peek() === ')') consume();
      return val;
    }

    // Named functions: sin, cos, tan, sqrt, log, ln
    const remaining = cleaned.slice(pos);
    const fnMatch = remaining.match(/^(sin|cos|tan|sqrt|log|ln)\(/);
    if (fnMatch) {
      const fn = fnMatch[1];
      pos += fn.length + 1;
      const arg = parseExpression();
      if (peek() === ')') consume();
      if (fn === 'sin') return Math.sin((arg * Math.PI) / 180);
      if (fn === 'cos') return Math.cos((arg * Math.PI) / 180);
      if (fn === 'tan') return Math.tan((arg * Math.PI) / 180);
      if (fn === 'sqrt') {
        if (arg < 0) throw new Error('sqrt_neg');
        return Math.sqrt(arg);
      }
      if (fn === 'log') {
        if (arg <= 0) throw new Error('log_neg');
        return Math.log10(arg);
      }
      if (arg <= 0) throw new Error('ln_neg');
      return Math.log(arg);
    }

    // Number literal
    const numMatch = remaining.match(/^\d*\.?\d+/);
    if (numMatch) {
      pos += numMatch[0].length;
      return Number(numMatch[0]);
    }

    throw new Error('syntax');
  };

  try {
    const val = parseExpression();
    if (pos !== cleaned.length || !Number.isFinite(val)) return null;
    return val;
  } catch {
    return null;
  }
}

function formatCalcNumber(n: number): string {
  if (Math.abs(n) < 1e-12) return '0';
  const rounded = Number(n.toPrecision(12));
  if (Math.abs(rounded) >= 1e12 || (Math.abs(rounded) > 0 && Math.abs(rounded) < 1e-7)) {
    return rounded.toExponential(5);
  }
  return String(rounded);
}

export const MathCalculatorPad: React.FC<{
  embedded?: boolean;
  onSentToField?: () => void;
}> = ({ embedded = false, onSentToField }) => {
  const [expr, setExpr] = useState<string>('');
  const [lastAns, setLastAns] = useState<string>('0');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<CalcHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(MATH_HISTORY_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const livePreview = useMemo(() => {
    if (!expr.trim()) return null;
    const val = evaluateMathExpression(expr);
    return val === null ? null : formatCalcNumber(val);
  }, [expr]);

  const appendToken = (tok: string) => {
    setErrorText(null);
    setExpr((prev) => prev + tok);
  };

  const handleClear = () => {
    setExpr('');
    setErrorText(null);
  };

  const handleBackspace = () => {
    setErrorText(null);
    setExpr((prev) => {
      if (prev.endsWith('sqrt(')) return prev.slice(0, -5);
      if (prev.endsWith('sin(') || prev.endsWith('cos(') || prev.endsWith('tan(') || prev.endsWith('log(')) {
        return prev.slice(0, -4);
      }
      if (prev.endsWith('ln(')) return prev.slice(0, -3);
      if (prev.endsWith('√3')) return prev.slice(0, -2);
      return prev.slice(0, -1);
    });
  };

  const handleEvaluate = () => {
    if (!expr.trim()) return;
    const val = evaluateMathExpression(expr);
    if (val === null) {
      setErrorText('عملية غير صالحة');
      return;
    }
    const formatted = formatCalcNumber(val);
    setLastAns(formatted);
    const nextHist = [{ expr, result: formatted }, ...history].slice(0, 20);
    setHistory(nextHist);
    try {
      localStorage.setItem(MATH_HISTORY_KEY, JSON.stringify(nextHist));
    } catch {
      // ignore
    }
    setExpr(formatted);
    setErrorText(null);
  };

  const handleCopyResult = async () => {
    const val = livePreview ?? (expr.trim() || lastAns);
    try {
      await navigator.clipboard.writeText(val);
      setCopiedMsg('copied');
      window.setTimeout(() => setCopiedMsg(null), 1500);
    } catch {
      setCopiedMsg('copied');
      window.setTimeout(() => setCopiedMsg(null), 1200);
    }
  };

  const handleSendToField = () => {
    const val = livePreview ?? (expr.trim() || lastAns);
    const num = Number(val);
    if (!Number.isFinite(num)) {
      setErrorText('لا توجد نتيجة رقمية للإرسال');
      return;
    }
    const ok = sendValueToActiveNumericField(num);
    if (ok) {
      setCopiedMsg('sent');
      window.setTimeout(() => setCopiedMsg(null), 1200);
      onSentToField?.();
    } else {
      setErrorText('اضغط أولاً على حقل سعر أو كمية داخل القسم');
    }
  };

  const handleToggleSign = () => {
    if (!expr.trim()) {
      setExpr('-');
      return;
    }
    if (expr.startsWith('-')) setExpr(expr.slice(1));
    else setExpr(`-${expr}`);
  };

  const sciButtons: { label: string; action: () => void }[] = [
    { label: '√(', action: () => appendToken('sqrt(') },
    { label: 'x²', action: () => appendToken('^2') },
    { label: 'xʸ', action: () => appendToken('^') },
    { label: 'π', action: () => appendToken('π') },
    { label: '√3', action: () => appendToken('√3') },
    { label: 'sin', action: () => appendToken('sin(') },
    { label: 'cos', action: () => appendToken('cos(') },
    { label: 'tan', action: () => appendToken('tan(') },
    { label: '(', action: () => appendToken('(') },
    { label: ')', action: () => appendToken(')') },
  ];

  const mainButtons: {
    label: string;
    variant: 'action' | 'op' | 'num' | 'eq';
    action: () => void;
    icon?: React.ReactNode;
  }[] = [
    { label: 'C', variant: 'action', action: handleClear },
    { label: 'DEL', variant: 'action', action: handleBackspace, icon: <Delete className="w-4 h-4 mx-auto" /> },
    { label: '%', variant: 'op', action: () => appendToken('%') },
    { label: '÷', variant: 'op', action: () => appendToken('÷') },

    { label: '7', variant: 'num', action: () => appendToken('7') },
    { label: '8', variant: 'num', action: () => appendToken('8') },
    { label: '9', variant: 'num', action: () => appendToken('9') },
    { label: '×', variant: 'op', action: () => appendToken('×') },

    { label: '4', variant: 'num', action: () => appendToken('4') },
    { label: '5', variant: 'num', action: () => appendToken('5') },
    { label: '6', variant: 'num', action: () => appendToken('6') },
    { label: '−', variant: 'op', action: () => appendToken('-') },

    { label: '1', variant: 'num', action: () => appendToken('1') },
    { label: '2', variant: 'num', action: () => appendToken('2') },
    { label: '3', variant: 'num', action: () => appendToken('3') },
    { label: '+', variant: 'op', action: () => appendToken('+') },

    { label: '±', variant: 'num', action: handleToggleSign },
    { label: '0', variant: 'num', action: () => appendToken('0') },
    { label: '00', variant: 'num', action: () => appendToken('00') },
    { label: '000', variant: 'num', action: () => appendToken('000') },

    { label: '.', variant: 'num', action: () => appendToken('.') },
    { label: '=', variant: 'eq', action: handleEvaluate },
  ];

  const canSend = hasActiveNumericTarget();

  return (
    <div className={`space-y-2.5 ${embedded ? '' : ''}`}>
      {/* Display Panel */}
      <div className="rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] p-3 space-y-1.5">
        <div className="flex items-center justify-between gap-1.5 text-[11px]">
          <div className="flex items-center gap-1.5">
            <IconActionButton
              icon={<History className="w-4 h-4" />}
              label={`السجل (${history.length})`}
              variant={showHistory ? 'primary' : 'neutral'}
              badge={history.length || undefined}
              onClick={() => setShowHistory((s) => !s)}
            />
            <IconActionButton
              icon={copiedMsg === 'copied' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              label="نسخ النتيجة"
              variant={copiedMsg === 'copied' ? 'save' : 'neutral'}
              onClick={() => void handleCopyResult()}
            />
            <IconActionButton
              icon={copiedMsg === 'sent' ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              label={canSend ? 'إرسال النتيجة للحقل النشط' : 'اختر حقل سعر/كمية أولاً'}
              variant={canSend ? 'save' : 'neutral'}
              onClick={handleSendToField}
            />
          </div>
          <button
            type="button"
            onClick={() => appendToken(lastAns)}
            className="min-h-[44px] px-2.5 rounded-xl bg-white dark:bg-[#222831] border border-blue-200/70 dark:border-[#303947] text-blue-600 dark:text-blue-400 font-mono-tech font-bold cursor-pointer"
            dir="ltr"
          >
            Ans: {lastAns}
          </button>
        </div>

        <div
          dir="ltr"
          className="min-h-[34px] text-right font-mono-tech text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white break-all select-all"
        >
          {expr || '0'}
        </div>

        <div className="flex items-center justify-between min-h-[22px]">
          {errorText ? (
            <span className="text-xs font-bold text-red-600 dark:text-red-400">{errorText}</span>
          ) : (
            <span className="text-[11px] text-slate-400">درجات للزاوية (DEG)</span>
          )}
          <span
            dir="ltr"
            className="font-mono-tech text-sm font-bold text-blue-600 dark:text-blue-400"
          >
            {livePreview && livePreview !== expr ? `= ${livePreview}` : ''}
          </span>
        </div>
      </div>

      {/* History Drawer */}
      {showHistory && (
        <div className="rounded-2xl bg-white dark:bg-[#1a2029] border border-blue-200/80 dark:border-[#303947] p-2.5 space-y-1.5 max-h-40 overflow-y-auto">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 pb-1 border-b border-blue-100 dark:border-[#2c3442]">
            <span>العمليات الأخيرة</span>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHistory([]);
                  try {
                    localStorage.removeItem(MATH_HISTORY_KEY);
                  } catch {
                    // ignore
                  }
                }}
                className="flex items-center gap-1 text-red-500 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>مسح</span>
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <div className="py-2 text-center text-xs text-slate-400">لا توجد عمليات بعد</div>
          ) : (
            history.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setExpr(item.result);
                  setShowHistory(false);
                }}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#252d3a] text-xs font-mono-tech cursor-pointer"
                dir="ltr"
              >
                <span className="text-slate-500 dark:text-slate-400 truncate">{item.expr}</span>
                <span className="font-extrabold text-blue-600 dark:text-blue-400 shrink-0">
                  = {item.result}
                </span>
              </button>
            ))
          )}
        </div>
      )}

      {/* Scientific Row */}
      <div className="grid grid-cols-5 gap-1.5" dir="ltr">
        {sciButtons.map((b) => (
          <button
            key={b.label}
            type="button"
            onClick={b.action}
            className="h-10 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-50 dark:hover:bg-[#27303e] border border-blue-200/70 dark:border-[#303947] font-mono-tech text-xs font-extrabold text-blue-700 dark:text-blue-300 cursor-pointer active:scale-95 transition-transform"
          >
            {b.label}
          </button>
        ))}
      </div>

      {/* Main Numeric Keypad */}
      <div className="grid grid-cols-4 gap-2" dir="ltr">
        {mainButtons.map((b) => {
          const cls =
            b.variant === 'eq'
              ? 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white'
              : b.variant === 'op'
              ? 'bg-blue-50 dark:bg-[#243042] hover:bg-blue-100 dark:hover:bg-[#2e3c52] border-blue-200 dark:border-[#36465e] text-blue-700 dark:text-blue-300'
              : b.variant === 'action'
              ? 'bg-red-50 dark:bg-red-950/35 hover:bg-red-100 dark:hover:bg-red-950/55 border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-300'
              : 'bg-white dark:bg-[#222831] hover:bg-slate-50 dark:hover:bg-[#2a313c] border-blue-200/80 dark:border-[#303947] text-slate-900 dark:text-white';
          return (
            <button
              key={b.label}
              type="button"
              onClick={b.action}
              className={`min-h-[46px] rounded-xl border font-mono-tech text-base sm:text-lg font-extrabold cursor-pointer active:scale-95 transition-transform ${
                b.label === '=' ? 'col-span-3' : ''
              } ${cls}`}
            >
              {b.icon ?? b.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface MathCalculatorModalProps {
  open: boolean;
  onClose: () => void;
}

export const MathCalculatorModal: React.FC<MathCalculatorModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      data-math-calc-modal="true"
      onClick={onClose}
      className="fixed inset-x-0 top-0 bottom-[74px] z-[35] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-2.5 sm:p-4 print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm max-h-full overflow-y-auto bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#364152] rounded-2xl p-3.5 shadow-2xl space-y-2.5 animate-popover-in"
      >
        <div className="flex items-center justify-between pb-2 border-b border-blue-100 dark:border-[#303947]">
          <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>الحاسبة الرياضية</span>
          </h2>
          <IconActionButton
            icon={<X className="w-5 h-5" />}
            label="إغلاق الحاسبة"
            variant="ghost"
            onClick={onClose}
          />
        </div>

        <MathCalculatorPad onSentToField={onClose} />
      </div>
    </div>
  );
};

export const MathCalculatorWorkspace: React.FC = () => {
  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100 p-3 sm:p-5 pb-24">
      <div className="max-w-lg mx-auto bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-blue-100 dark:border-[#303947]">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Calculator className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                الحاسبة الرياضية والعلمية
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                حسابات الجذر، التربيع، √3 للثلاثي فيز، والدوال المثلثية
              </p>
            </div>
          </div>
        </div>

        <MathCalculatorPad embedded />
      </div>
    </div>
  );
};
