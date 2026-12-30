import React, { useState } from 'react';
import { Bell, CheckCircle2, Loader2, ShieldCheck, X } from 'lucide-react';

interface PushPermissionModalProps {
  onAccept: () => Promise<{ ok: boolean; message: string }>;
  onLater: () => void;
}

export const PushPermissionModal: React.FC<PushPermissionModalProps> = ({
  onAccept,
  onLater,
}) => {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleEnable = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await onAccept();
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        window.setTimeout(() => {
          onLater();
        }, 1200);
      }
    } catch {
      setFeedback({ ok: false, text: 'تعذر تفعيل الإشعارات حالياً — يمكنك تفعيلها لاحقاً من الإعدادات' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[220] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onLater}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0a0a0c] border border-blue-200/80 dark:border-[#26262b] shadow-2xl p-5 space-y-4 text-slate-900 dark:text-slate-100 animate-popover-in"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
            <Bell className="w-6 h-6" />
          </div>
          <button
            type="button"
            onClick={onLater}
            title="إغلاق"
            aria-label="إغلاق"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2a3340] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-base font-extrabold leading-snug">
            تفعيل الإشعارات الفورية
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            خلّي التنبيهات شغالة حتى توصلك فوراً حتى لو التطبيق مغلق:
          </p>
        </div>

        <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-200 bg-blue-50/70 dark:bg-[#151a22] border border-blue-100 dark:border-[#2c3442] rounded-2xl p-3">
          <li className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>طلبات الزبائن وأصحاب المنازل الجديدة فوراً</span>
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>تحديثات الطلبات والاشتراكات والتنبيهات المهمة</span>
          </li>
          <li className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-500 shrink-0" />
            <span>تگدر تتحكم بيها أو توگفها أي وقت من الإعدادات</span>
          </li>
        </ul>

        {feedback && (
          <div
            className={`rounded-xl px-3 py-2 text-xs font-bold border ${
              feedback.ok
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnable()}
            className="flex-1 min-h-[44px] rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
            <span>{busy ? 'جاري التفعيل...' : 'تفعيل الإشعارات'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onLater}
            className="min-h-[44px] px-4 rounded-2xl bg-slate-100 dark:bg-[#2a3340] hover:bg-slate-200 dark:hover:bg-[#333e4e] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            لاحقاً
          </button>
        </div>
      </div>
    </div>
  );
};
