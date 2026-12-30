import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import {
  EXPORT_FEEDBACK_EVENT,
  ExportFeedbackDetail,
} from '../utils/exportHelpers';

export const ExportFeedbackOverlay: React.FC = () => {
  const [state, setState] = useState<ExportFeedbackDetail | null>(null);

  useEffect(() => {
    let dismissTimer: number | null = null;
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<ExportFeedbackDetail>).detail;
      if (!detail) return;
      if (dismissTimer) window.clearTimeout(dismissTimer);
      setState(detail);
      if (detail.phase === 'done') {
        dismissTimer = window.setTimeout(() => setState(null), 2600);
      }
      if (detail.phase === 'error') {
        dismissTimer = window.setTimeout(() => setState(null), 3500);
      }
    };
    window.addEventListener(EXPORT_FEEDBACK_EVENT, handler);
    return () => {
      window.removeEventListener(EXPORT_FEEDBACK_EVENT, handler);
      if (dismissTimer) window.clearTimeout(dismissTimer);
    };
  }, []);

  if (!state) return null;

  if (state.phase === 'loading') {
    return (
      <div className="fixed inset-0 z-[200] bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden">
        <div className="bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl px-5 py-4 shadow-2xl flex items-center gap-3">
          <Loader2 className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-spin shrink-0" />
          <div className="text-right">
            <div className="text-sm font-extrabold text-slate-900 dark:text-white">
              {state.message || 'جاري تجهيز الملف...'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              يرجى الانتظار لحظات قليلة
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (state.phase === 'error') {
    return (
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[200] px-4 py-2.5 rounded-2xl bg-red-600 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 print:hidden">
        <span>{state.message || 'صار خطأ أثناء التصدير'}</span>
      </div>
    );
  }

  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[200] px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-[#121215] border border-emerald-500/60 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 print:hidden">
      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
      <span>{state.message || 'تم حفظ الملف بنجاح'}</span>
    </div>
  );
};
