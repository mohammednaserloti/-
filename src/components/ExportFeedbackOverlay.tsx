import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  MessageCircle,
  Send,
  Share2,
  X,
} from 'lucide-react';
import {
  EXPORT_FEEDBACK_EVENT,
  ExportFeedbackDetail,
  openExternalShareText,
} from '../utils/exportHelpers';
import { APP_NAME, getBrandingFooterText } from '../config/branding';

export const ExportFeedbackOverlay: React.FC = () => {
  const [state, setState] = useState<ExportFeedbackDetail | null>(null);

  useEffect(() => {
    let dismissTimer: number | null = null;
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<ExportFeedbackDetail>).detail;
      if (!detail) return;
      if (dismissTimer) window.clearTimeout(dismissTimer);
      setState(detail);
      if (detail.phase === 'done' && !detail.showQuickShare) {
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
        <div className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl px-5 py-4 shadow-2xl flex items-center gap-3">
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

  if (!state.showQuickShare) {
    return (
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[200] px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-[#222831] border border-emerald-500/60 text-white text-xs font-extrabold shadow-2xl flex items-center gap-2 print:hidden">
        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>{state.message || 'تم حفظ الملف بنجاح'}</span>
      </div>
    );
  }

  const rawShareText =
    state.shareText || `${state.fileName || `ملف من ${APP_NAME}`}\n${getBrandingFooterText()}`;

  return (
    <div
      onClick={() => setState(null)}
      className="fixed inset-0 z-[200] bg-slate-950/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4 print:hidden"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 shadow-2xl space-y-3 text-right"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>{state.message || 'تم تجهيز الملف وحفظه'}</span>
            </h3>
            {state.fileName && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono-tech">
                {state.fileName}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setState(null)}
            className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs font-extrabold">
          {state.onReshare && (
            <button
              type="button"
              onClick={() => state.onReshare?.()}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>مشاركة الملف</span>
            </button>
          )}
          {state.onRedownload && (
            <button
              type="button"
              onClick={() => state.onRedownload?.()}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>حفظ بالهاتف</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (state.onShareWhatsApp) {
                state.onShareWhatsApp();
              } else {
                void openExternalShareText('whatsapp', rawShareText);
              }
            }}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>واتساب</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (state.onShareTelegram) {
                state.onShareTelegram();
              } else {
                void openExternalShareText('telegram', rawShareText);
              }
            }}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-white cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>تلغرام</span>
          </button>
        </div>
        <p className="text-[10px] text-slate-500 dark:text-slate-400 text-center">
          الملف يُحفظ داخل مجلد التنزيلات (Downloads/Kahrabji) ويمكن إرساله مباشرة كـ PDF لواتساب وتلغرام
        </p>
      </div>
    </div>
  );
};
