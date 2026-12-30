import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Building2,
  Eye,
  EyeOff,
  Home,
  Loader2,
  Lock,
  ShieldAlert,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  hasPasswordSignInProvider,
  reauthenticateAndDeleteAccount,
  sendPasswordReset,
} from '../firebase';
import { USER_ROLE_LABELS_AR, type UserRole } from '../types/roles';
import { useSubBackHandler } from '../utils/subBackRegistry';

interface SwitchRoleDeleteModalProps {
  authUser: User;
  currentRole: UserRole;
  onDeleted: (targetRole: UserRole) => void;
  onClose: () => void;
}

const ROLE_OPTIONS: {
  id: UserRole;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'electrician',
    label: USER_ROLE_LABELS_AR.electrician,
    desc: 'أدوات التصميم والحسابات ودليل الكهربائيين',
    icon: Wrench,
  },
  {
    id: 'company',
    label: USER_ROLE_LABELS_AR.company,
    desc: 'إدارة المعرض والمنتجات واستقبال طلبات الشراء',
    icon: Building2,
  },
  {
    id: 'homeowner',
    label: USER_ROLE_LABELS_AR.homeowner,
    desc: 'تصفح السوق وحساب التكلفة وطلب كهربائي',
    icon: Home,
  },
];

export const SwitchRoleDeleteModal: React.FC<SwitchRoleDeleteModalProps> = ({
  authUser,
  currentRole,
  onDeleted,
  onClose,
}) => {
  const availableTargets = ROLE_OPTIONS.filter((r) => r.id !== currentRole);
  const [targetRole, setTargetRole] = useState<UserRole>(
    availableTargets[0]?.id || 'homeowner'
  );
  const [step, setStep] = useState<'pick' | 'confirm'>('pick');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const usesPassword = hasPasswordSignInProvider(authUser);

  useSubBackHandler(true, () => {
    if (busy) return;
    if (step === 'confirm') {
      setStep('pick');
      setErrorMsg(null);
    } else {
      onClose();
    }
  });

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (usesPassword && !password) {
      setErrorMsg('يرجى إدخال كلمة المرور لتأكيد حذف الحساب');
      return;
    }
    if (!usesPassword) {
      const expected = (authUser.email || '').trim().toLowerCase();
      if (confirmEmail.trim().toLowerCase() !== expected) {
        setErrorMsg('اكتب البريد الإلكتروني بشكل مطابق تماماً لتأكيد الحذف');
        return;
      }
    }

    setBusy(true);
    try {
      await reauthenticateAndDeleteAccount({
        password: usesPassword ? password : undefined,
        confirmEmail: usesPassword ? undefined : confirmEmail,
      });
      onDeleted(targetRole);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر التحقق أو حذف الحساب حالياً'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[95] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl bg-white dark:bg-[#1e242e] border border-rose-200 dark:border-rose-500/35 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-slate-100 dark:border-[#2e3746]">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                تحويل نوع الحساب
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                من «{USER_ROLE_LABELS_AR[currentRole]}» إلى «{USER_ROLE_LABELS_AR[targetRole]}»
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Critical Warning Banner */}
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/12 border border-rose-200 dark:border-rose-500/40 p-3.5 text-rose-800 dark:text-rose-200 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-extrabold">
              <ShieldAlert className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
              <span>تنبيه مهم قبل تحويل الحساب</span>
            </div>
            <p className="text-xs font-semibold leading-relaxed">
              تحويل حسابك من{' '}
              <strong className="font-extrabold">{USER_ROLE_LABELS_AR[currentRole]}</strong> إلى{' '}
              <strong className="font-extrabold">{USER_ROLE_LABELS_AR[targetRole]}</strong> راح{' '}
              <strong className="underline">يحذف حسابك المرتبط بهذا البريد الإلكتروني</strong>{' '}
              نهائياً، ويحذف كل معلوماتك وصورة الملف الشخصي وصورة الغلاف وشغلك المحفوظ ومشاريعك
              وإعلاناتك.
            </p>
            {authUser.email && (
              <div
                dir="ltr"
                className="font-mono-tech text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-white/60 dark:bg-black/25 rounded-lg px-2.5 py-1 inline-block mt-1 break-all"
              >
                {authUser.email}
              </div>
            )}
          </div>

          {step === 'pick' ? (
            <div className="space-y-3">
              <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                اختر نوع الحساب الجديد الذي تريد التحويل إليه:
              </div>
              <div className="space-y-2">
                {availableTargets.map((opt) => {
                  const Icon = opt.icon;
                  const selected = targetRole === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTargetRole(opt.id)}
                      className={`w-full flex items-center gap-3 p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                        selected
                          ? 'bg-rose-50/80 dark:bg-rose-500/15 border-rose-400 dark:border-rose-400/70 shadow-sm'
                          : 'bg-slate-50 dark:bg-[#171c24] border-slate-200 dark:border-[#2e3746] hover:border-slate-300 dark:hover:border-slate-500'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {opt.label}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {opt.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 px-4 rounded-2xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
                >
                  إلغاء والاحتفاظ بحسابي
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStep('confirm');
                  }}
                  className="flex-1 py-2.5 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  أفهم، متابعة التأكيد
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConfirmDelete} className="space-y-3.5">
              {usesPassword ? (
                <div className="space-y-1.5">
                  <label className="block space-y-1.5">
                    <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                      <Lock className="w-3.5 h-3.5 text-rose-500" />
                      أدخل كلمة سر حسابك لتأكيد الحذف نهائياً
                    </span>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        dir="ltr"
                        autoFocus
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3.5 py-2.5 pl-10 rounded-xl bg-slate-50 dark:bg-[#141922] border border-slate-300 dark:border-[#344052] text-slate-900 dark:text-white text-sm font-bold focus:outline-none focus:border-rose-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </label>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      {resetMsg || ''}
                    </span>
                    <button
                      type="button"
                      disabled={resetBusy || !authUser.email}
                      onClick={async () => {
                        if (!authUser.email) return;
                        setErrorMsg(null);
                        setResetMsg(null);
                        setResetBusy(true);
                        try {
                          await sendPasswordReset(authUser.email);
                          setResetMsg('تم إرسال رابط استعادة كلمة المرور إلى بريدك');
                        } catch (err) {
                          setErrorMsg(
                            err instanceof Error ? err.message : 'تعذر إرسال رابط الاستعادة'
                          );
                        } finally {
                          setResetBusy(false);
                        }
                      }}
                      className="text-[11px] font-extrabold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      {resetBusy ? 'جاري الإرسال...' : 'نسيت كلمة المرور؟'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/12 border border-amber-200 dark:border-amber-500/35 rounded-xl p-2.5 leading-relaxed">
                    هذا الحساب مسجّل عبر <strong>Google</strong> ولا يملك كلمة سر محلية. اكتب
                    بريدك الإلكتروني أدناه ثم سيطلب منك تأكيد الهوية عبر حساب Google قبل الحذف.
                  </p>
                  <label className="block space-y-1">
                    <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                      أعد كتابة بريدك الإلكتروني للتأكيد
                    </span>
                    <input
                      type="email"
                      dir="ltr"
                      autoFocus
                      value={confirmEmail}
                      onChange={(e) => setConfirmEmail(e.target.value)}
                      placeholder={authUser.email || ''}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#141922] border border-slate-300 dark:border-[#344052] text-slate-900 dark:text-white text-sm font-mono-tech font-bold focus:outline-none focus:border-rose-500"
                    />
                  </label>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 p-2.5 text-xs font-bold text-rose-700 dark:text-rose-200 break-words [overflow-wrap:anywhere]">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setErrorMsg(null);
                    setStep('pick');
                  }}
                  className="py-2.5 px-4 rounded-2xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  رجوع
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>جاري التحقق وحذف الحساب...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      <span>تأكيد حذف الحساب نهائياً</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
