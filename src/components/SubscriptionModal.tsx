import React, { useState } from 'react';
import { CONTACT_PHONE, DEVELOPER_NAME } from '../config/branding';
import { Check, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  isSubscriptionValid,
  SubscriptionRecord,
  UserRole,
} from '../types/roles';
import {
  NativeGoogleAuthConfigError,
  signInWithGoogleViaBrowser,
} from '../firebase';
import {
  qiCardPaymentService,
  startElectricianFreeTrial,
  SUBSCRIPTION_PLANS,
} from '../services/paymentService';

interface SubscriptionModalProps {
  authUser: User | null;
  userRole: UserRole;
  subscription: SubscriptionRecord | null;
  onSubscriptionUpdated: (rec: SubscriptionRecord) => void;
  onSignInGoogle: () => Promise<void>;
  onClose: () => void;
}

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  authUser,
  userRole,
  subscription,
  onSubscriptionUpdated,
  onSignInGoogle,
  onClose,
}) => {
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [sha1Info, setSha1Info] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isActive = isSubscriptionValid(subscription);
  const daysLeft =
    isActive && subscription?.expiresAt
      ? Math.max(0, Math.ceil((subscription.expiresAt - Date.now()) / 86400000))
      : 0;

  const visiblePlans = SUBSCRIPTION_PLANS.filter((plan) =>
    userRole === 'company'
      ? plan.targetRole === 'company'
      : userRole === 'electrician'
      ? plan.targetRole === 'electrician'
      : false
  );

  const roleHeadingAr =
    userRole === 'company'
      ? 'اشتراك المحلات والشركات'
      : userRole === 'electrician'
      ? 'اشتراك الكهربائي'
      : 'ترقية الحساب (فتح ATS)';

  const handleActivateTrial = async () => {
    setBusyPlan('electrician_trial');
    setMsg(null);
    try {
      const rec = await startElectricianFreeTrial();
      onSubscriptionUpdated(rec);
      setMsg({
        type: 'ok',
        text: 'مبروك! تم تفعيل الشهر التجريبي المجاني لمدة 30 يوم وتوثيقه بالسيرفر.',
      });
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تفعيل التجربة المجانية',
      });
    } finally {
      setBusyPlan(null);
    }
  };

  const handleQiCardCheckout = async (planId: 'electrician_pro' | 'company_monthly') => {
    setBusyPlan(planId);
    setMsg(null);
    try {
      const res = await qiCardPaymentService.createCheckout(planId, userRole);
      if (res.record) onSubscriptionUpdated(res.record);
      if (res.mode === 'qicard_redirect' && res.paymentUrl) {
        setMsg({ type: 'ok', text: 'تم تجهيز رابط الدفع عبر كي كارد...' });
        window.location.assign(res.paymentUrl);
        return;
      }
      setMsg({ type: 'ok', text: res.messageAr });
    } catch (err) {
      setMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر إنشاء طلب الدفع حالياً',
      });
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3"
      dir="rtl"
    >
      <div className="w-full max-w-md max-h-[92svh] overflow-y-auto bg-white dark:bg-[#222831] border border-amber-300/60 dark:border-amber-500/35 rounded-3xl p-4 sm:p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <span>{roleHeadingAr}</span>
            </h2>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
              يظهر السعر الخاص باختصاصك فقط. حالة الاشتراك تُحفظ وتُفحص من السيرفر.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#181c22] text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Card */}
        <div
          className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
            isActive
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300/80 dark:border-emerald-700/50 text-emerald-800 dark:text-emerald-200'
              : subscription?.status === 'pending_review'
              ? 'bg-blue-50 dark:bg-blue-950/30 border-blue-300/80 text-blue-800 dark:text-blue-200'
              : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#303947] text-slate-700 dark:text-slate-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {isActive
                ? `اشتراكك فعّال (${daysLeft} يوم متبقي)`
                : subscription?.status === 'pending_review'
                ? 'طلبك قيد المراجعة والتفعيل من المشرف'
                : 'لا يوجد اشتراك فعّال حالياً'}
            </span>
          </div>
        </div>

        {!authUser && (
          <button
            type="button"
            disabled={authBusy}
            onClick={async () => {
              setAuthBusy(true);
              setMsg(null);
              setSha1Info(null);
              try {
                await onSignInGoogle();
              } catch (err) {
                if (err instanceof NativeGoogleAuthConfigError) {
                  setSha1Info(err.sha1 || err.packageName);
                }
                setMsg({
                  type: 'err',
                  text:
                    err instanceof Error && err.message
                      ? err.message
                      : 'تعذر تسجيل الدخول بحساب Google حالياً',
                });
              } finally {
                setAuthBusy(false);
              }
            }}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-2"
          >
            {authBusy ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جارٍ تسجيل الدخول...</span>
              </>
            ) : (
              <span>سجّل دخول بحساب Google أولاً لإدارة اشتراكك</span>
            )}
          </button>
        )}

        {msg && (
          <div
            className={`p-2.5 rounded-xl text-xs font-bold space-y-2 overflow-hidden ${
              msg.type === 'ok'
                ? 'bg-emerald-600 text-white'
                : 'bg-rose-600 text-white'
            }`}
          >
            <div className="leading-relaxed break-words [overflow-wrap:anywhere]">{msg.text}</div>
            {sha1Info && (
              <div className="space-y-1.5">
                <div dir="ltr" className="font-mono-tech text-[11px] bg-black/25 rounded-lg p-1.5 break-all select-all">
                  {sha1Info}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(sha1Info);
                      } catch {
                        // ignore
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white text-rose-700 text-[11px] font-extrabold cursor-pointer"
                  >
                    نسخ SHA-1
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogleViaBrowser()}
                    className="px-2.5 py-1 rounded-lg bg-white/20 text-white text-[11px] font-extrabold cursor-pointer"
                  >
                    الدخول عبر المتصفح (بديل)
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="space-y-3">
          {visiblePlans.length === 0 ? (
            <div className="rounded-2xl border border-blue-200 dark:border-[#303947] bg-blue-50/70 dark:bg-[#181c22] p-4 text-center space-y-2">
              <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                هذه الخدمة مخصصة للكهربائيين والمحلات والشركات
              </div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                الباقات الشهرية مخصصة لحسابات الكهربائيين والمحلات والشركات.
              </p>
            </div>
          ) : (
            visiblePlans.map((plan) => {
              const isTrial = plan.id === 'electrician_trial';
              const trialAlreadyUsed = isTrial && Boolean(subscription?.trialUsed);
              const busy = busyPlan === plan.id;

              return (
                <div
                  key={plan.id}
                  className="rounded-2xl border border-blue-100 dark:border-[#303947] bg-slate-50/70 dark:bg-[#181c22] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      {plan.titleAr}
                    </div>
                    <div className="font-mono-tech text-sm font-extrabold text-amber-600 dark:text-amber-400 shrink-0">
                      {plan.priceIqd === 0
                        ? 'مجاني'
                        : `${plan.priceIqd.toLocaleString()} د.ع / شهر`}
                    </div>
                  </div>

                  <ul className="space-y-1">
                    {plan.featuresAr.map((f) => (
                      <li
                        key={f}
                        className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    disabled={!authUser || busy || trialAlreadyUsed}
                    onClick={() =>
                      isTrial
                        ? void handleActivateTrial()
                        : void handleQiCardCheckout(plan.id as 'electrician_pro' | 'company_monthly')
                    }
                    className={`w-full py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                      isTrial
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                    }`}
                  >
                    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>
                      {trialAlreadyUsed
                        ? 'تم استخدام الفترة التجريبية مسبقاً'
                        : isTrial
                        ? 'تفعيل 30 يوم مجاناً الآن'
                        : 'الاشتراك والدفع عبر كي كارد'}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <p className="text-[10px] font-semibold text-center text-slate-400">
          {CONTACT_PHONE.trim()
            ? `لتفعيل سريع أو استفسار الدفع: ${DEVELOPER_NAME} ${CONTACT_PHONE.trim()}`
            : DEVELOPER_NAME}
        </p>
      </div>
    </div>
  );
};
