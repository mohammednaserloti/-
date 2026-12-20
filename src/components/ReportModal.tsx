import React, { useState } from 'react';
import { Flag, Loader2, X } from 'lucide-react';
import { auth } from '../firebase';
import { submitContentReport } from '../services/firestoreMarketplace';

interface ReportModalProps {
  targetType: 'market_listing' | 'fault' | 'electrician';
  targetId: string;
  targetTitle: string;
  onClose: () => void;
  onSubmitted?: () => void;
}

const REPORT_REASONS = [
  'معلومات مضللة أو غير صحيحة',
  'سعر غير حقيقي أو احتيال',
  'رقم هاتف غير شغّال',
  'محتوى غير لائق أو سبام',
  'معلومة فنية خطرة',
];

export const ReportModal: React.FC<ReportModalProps> = ({
  targetType,
  targetId,
  targetTitle,
  onClose,
  onSubmitted,
}) => {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) {
      setErrMsg('لازم تسجّل دخول بحساب Google حتى ترسل البلاغ.');
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      await submitContentReport({
        id: `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetType,
        targetId,
        targetTitle,
        reason,
        details: details.trim(),
        reporterUid: auth.currentUser.uid,
        reporterName: auth.currentUser.displayName || 'مستخدم',
        status: 'open',
        createdAt: Date.now(),
      });
      setDone(true);
      onSubmitted?.();
      window.setTimeout(onClose, 1200);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'تعذر إرسال البلاغ');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      dir="rtl"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-white dark:bg-[#222831] border border-rose-200 dark:border-rose-500/30 rounded-2xl p-4 shadow-2xl space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Flag className="w-4 h-4 text-rose-500" />
            <span>إبلاغ عن محتوى</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg bg-slate-100 dark:bg-[#181c22] text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate bg-slate-50 dark:bg-[#181c22] rounded-xl px-2.5 py-2">
          {targetTitle}
        </div>

        {done ? (
          <div className="py-4 text-center text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
            تم إرسال البلاغ للمشرف، شكراً لك!
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              {REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className={`w-full text-right px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                    reason === r
                      ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-400 text-rose-700 dark:text-rose-300'
                      : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#2f3744] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="تفاصيل إضافية (اختياري)..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-xs text-slate-900 dark:text-white focus:outline-none"
            />

            {errMsg && (
              <div className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                {errMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>إرسال البلاغ</span>
            </button>
          </>
        )}
      </form>
    </div>
  );
};
