import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  NativeGoogleAuthConfigError,
  refreshVerificationStatus,
  registerWithEmail,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signInWithGoogleViaBrowser,
  signOutAccount,
} from '../firebase';
import {
  deleteCloudBackup,
  getCloudBackupMeta,
  restoreCloudBackup,
  saveCloudBackupNow,
  type CloudBackupMeta,
} from '../services/cloudBackupService';

type AuthTab = 'login' | 'register';

interface AccountAuthModalProps {
  authUser: User | null;
  emailVerified: boolean;
  isSubscribed?: boolean;
  isFirstLaunch?: boolean;
  initialVerificationError?: string | null;
  onClearInitialVerificationError?: () => void;
  onVerificationChanged: (user: User | null, verified: boolean) => void;
  onContinueAsGuest?: () => void;
  onBackupRestored?: () => void;
  onClose: () => void;
}

function formatArabicDate(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return 'غير متوفر';
  try {
    return new Intl.DateTimeFormat('ar-IQ', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export const AccountAuthModal: React.FC<AccountAuthModalProps> = ({
  authUser,
  emailVerified,
  isSubscribed = false,
  isFirstLaunch = false,
  initialVerificationError = null,
  onClearInitialVerificationError,
  onVerificationChanged,
  onContinueAsGuest,
  onBackupRestored,
  onClose,
}) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [showResetInline, setShowResetInline] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(
    initialVerificationError
  );
  const [pendingSha1, setPendingSha1] = useState<{
    sha1: string;
    packageName: string;
  } | null>(null);
  const [copiedSha1, setCopiedSha1] = useState(false);

  const [backupMeta, setBackupMeta] = useState<CloudBackupMeta | null>(null);
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupBusy, setBackupBusy] = useState<'save' | 'restore' | 'delete' | null>(null);
  const [confirmDeleteBackup, setConfirmDeleteBackup] = useState(false);

  useEffect(() => {
    if (initialVerificationError) {
      setVerificationError(initialVerificationError);
    }
  }, [initialVerificationError]);

  const loadMeta = useCallback(async (uid: string) => {
    setBackupLoading(true);
    try {
      const meta = await getCloudBackupMeta(uid);
      setBackupMeta(meta);
    } catch {
      setBackupMeta(null);
    } finally {
      setBackupLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authUser && emailVerified) {
      void loadMeta(authUser.uid);
    } else {
      setBackupMeta(null);
      setConfirmDeleteBackup(false);
    }
  }, [authUser, emailVerified, loadMeta]);

  const clearFeedback = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setPendingSha1(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      if (showResetInline) {
        await sendPasswordReset(email);
        setSuccessMsg(
          'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك — تفقد البريد الوارد أو الرسائل غير المرغوب فيها (Spam)'
        );
      } else if (tab === 'login') {
        const user = await signInWithEmail(email, password);
        onVerificationChanged(user, Boolean(user.emailVerified));
        if (user.emailVerified) {
          setSuccessMsg('تم تسجيل الدخول بنجاح');
        } else {
          setSuccessMsg('تم الدخول — يرجى تفعيل بريدك الإلكتروني لإتاحة الحفظ السحابي');
        }
      } else {
        const { user, verificationError: sendErr } = await registerWithEmail(
          email,
          password,
          displayName
        );
        setVerificationError(sendErr);
        onVerificationChanged(user, Boolean(user.emailVerified));
        if (!sendErr) {
          setSuccessMsg(
            'تم إنشاء الحساب وإرسال رابط التفعيل إلى بريدك الإلكتروني'
          );
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إتمام العملية');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickResetClick = async () => {
    clearFeedback();
    if (!email.trim()) {
      setShowResetInline(true);
      setErrorMsg('اكتب بريدك الإلكتروني أعلاه ثم اضغط «إرسال رابط الاستعادة»');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordReset(email.trim());
      setSuccessMsg(
        'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك — تفقد البريد الوارد أو Spam'
      );
      setShowResetInline(false);
    } catch (err) {
      setShowResetInline(true);
      setErrorMsg(err instanceof Error ? err.message : 'تعذر إرسال رابط الاستعادة');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    clearFeedback();
    setBusy(true);
    try {
      const user = await signInWithGoogle();
      if (user) {
        setVerificationError(null);
        onClearInitialVerificationError?.();
        onVerificationChanged(user, Boolean(user.emailVerified));
        setSuccessMsg('تم تسجيل الدخول بحساب Google بنجاح');
      }
    } catch (err) {
      if (err instanceof NativeGoogleAuthConfigError) {
        setErrorMsg(err.message);
        setPendingSha1({ sha1: err.sha1, packageName: err.packageName });
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'تعذر تسجيل الدخول بحساب Google'
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopySha1 = async () => {
    if (!pendingSha1?.sha1) return;
    try {
      await navigator.clipboard.writeText(pendingSha1.sha1);
      setCopiedSha1(true);
      window.setTimeout(() => setCopiedSha1(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleBrowserFallback = async () => {
    clearFeedback();
    setBusy(true);
    try {
      await signInWithGoogleViaBrowser();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر فتح المتصفح لتسجيل الدخول'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!authUser) return;
    clearFeedback();
    setVerificationError(null);
    onClearInitialVerificationError?.();
    setBusy(true);
    try {
      await resendVerificationEmail(authUser);
      setSuccessMsg('تم إعادة إرسال رابط التفعيل بنجاح — تفقد بريدك الآن');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر إعادة إرسال رابط التفعيل';
      setVerificationError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!authUser) return;
    clearFeedback();
    setBusy(true);
    try {
      const res = await refreshVerificationStatus(authUser);
      onVerificationChanged(res.user, res.emailVerified);
      if (res.emailVerified) {
        setVerificationError(null);
        onClearInitialVerificationError?.();
        setSuccessMsg('تم تفعيل بريدك الإلكتروني بنجاح — الحفظ السحابي جاهز الآن');
      } else {
        setErrorMsg(
          'لم يتم تأكيد التفعيل بعد — افتح رابط التفعيل من بريدك الإلكتروني ثم اضغط «تحقق الآن» مرة أخرى'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر التحقق من حالة الحساب');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBackup = async () => {
    if (!authUser || !emailVerified) return;
    clearFeedback();
    setBackupBusy('save');
    try {
      const res = await saveCloudBackupNow(authUser.uid);
      setBackupMeta({
        exists: true,
        createdAtMs: res.savedAt,
        itemCount: res.itemCount,
      });
      setSuccessMsg(`تم حفظ النسخة السحابية بنجاح (${res.itemCount} سجل)`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ النسخة السحابية');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleRestoreBackup = async () => {
    if (!authUser || !emailVerified) return;
    clearFeedback();
    setBackupBusy('restore');
    try {
      const res = await restoreCloudBackup(authUser.uid);
      setSuccessMsg(`تمت استعادة ${res.restoredKeys} سجل من النسخة السحابية`);
      onBackupRestored?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر استعادة النسخة السحابية');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleDeleteBackup = async () => {
    if (!authUser || !emailVerified) return;
    clearFeedback();
    setBackupBusy('delete');
    try {
      await deleteCloudBackup(authUser.uid);
      setBackupMeta({ exists: false, createdAtMs: 0, itemCount: 0 });
      setConfirmDeleteBackup(false);
      setSuccessMsg('تم حذف النسخة السحابية من حسابك');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حذف النسخة السحابية');
    } finally {
      setBackupBusy(null);
    }
  };

  const handleSignOut = async () => {
    clearFeedback();
    setBusy(true);
    try {
      await signOutAccount();
      setVerificationError(null);
      onClearInitialVerificationError?.();
      setBackupMeta(null);
      setConfirmDeleteBackup(false);
      onVerificationChanged(null, false);
      setSuccessMsg('تم تسجيل الخروج بنجاح');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تسجيل الخروج');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[210] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#0a0a0c] border border-blue-200/80 dark:border-[#26262b] shadow-2xl p-5 space-y-4 text-slate-900 dark:text-slate-100"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#26262b]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                !authUser
                  ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                  : emailVerified
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
              }`}
            >
              {!authUser ? (
                <UserIcon className="w-5 h-5" />
              ) : !emailVerified ? (
                <AlertTriangle className="w-5 h-5" />
              ) : isSubscribed ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <UserIcon className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-extrabold truncate">
                {!authUser
                  ? 'حساب كهربجي والحفظ السحابي'
                  : emailVerified
                  ? 'الحساب مفعّل'
                  : 'بانتظار تفعيل البريد'}
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {!authUser
                  ? 'سجّل دخولك لحفظ نسخة احتياطية على السحابة'
                  : authUser.email || authUser.displayName || ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#2a313c] hover:bg-slate-200 dark:hover:bg-[#343d4b] text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Feedback banners */}
        {errorMsg && (
          <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 leading-relaxed break-words [overflow-wrap:anywhere] overflow-hidden">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-3.5 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 leading-relaxed flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Native Android SHA-1 helper */}
        {pendingSha1 && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 dark:border-amber-700/60 p-3 space-y-2 text-[11px]">
            <div className="font-extrabold text-amber-800 dark:text-amber-200">
              إعداد بصمة Android في Firebase Console
            </div>
            <div className="text-slate-700 dark:text-slate-300 font-mono-tech break-all" dir="ltr">
              Package: {pendingSha1.packageName}
            </div>
            {pendingSha1.sha1 && (
              <div className="flex items-center gap-2 bg-white dark:bg-[#151a22] rounded-xl border border-amber-200 dark:border-amber-800/60 px-2.5 py-2">
                <span className="flex-1 font-mono-tech text-[10px] break-all text-slate-800 dark:text-slate-200" dir="ltr">
                  {pendingSha1.sha1}
                </span>
                <button
                  type="button"
                  onClick={handleCopySha1}
                  className="p-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-200 cursor-pointer shrink-0"
                  aria-label="نسخ SHA-1"
                >
                  {copiedSha1 ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={handleBrowserFallback}
              disabled={busy}
              className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>الدخول بحساب Google عبر المتصفح</span>
            </button>
          </div>
        )}

        {/* STATE 1: Signed Out */}
        {!authUser && (
          <div className="space-y-4">
            {/* Tabs: Login / Register only (forgot password lives inline below the password input) */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-[#151a22]">
              {(
                [
                  { id: 'login', label: 'دخول' },
                  { id: 'register', label: 'حساب جديد' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setShowResetInline(false);
                    clearFeedback();
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    tab === item.id && !showResetInline
                      ? 'bg-white dark:bg-[#2a313c] text-blue-600 dark:text-blue-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {tab === 'register' && (
                <label className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span>الاسم الكامل أو اسم الورشة (اختياري)</span>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="مثال: ورشة النور الكهربائية"
                      className="w-full rounded-xl border border-slate-200 dark:border-[#26262b] bg-slate-50 dark:bg-[#151a22] pr-9 pl-3 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>
                </label>
              )}

              <label className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                <span>البريد الإلكتروني</span>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    required
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    autoComplete="email"
                    className="w-full rounded-xl border border-slate-200 dark:border-[#26262b] bg-slate-50 dark:bg-[#151a22] pr-9 pl-3 py-2.5 text-sm font-semibold text-left focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>
              </label>

              {!showResetInline && (
                <div className="space-y-1.5">
                  <label className="block space-y-1 text-xs font-bold text-slate-700 dark:text-slate-300">
                    <span>كلمة المرور</span>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        dir="ltr"
                        minLength={tab === 'register' ? 6 : undefined}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••"
                        autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
                        className="w-full rounded-xl border border-slate-200 dark:border-[#26262b] bg-slate-50 dark:bg-[#151a22] pr-9 pl-10 py-2.5 text-sm font-semibold text-left focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute left-2 top-1/2 -translate-y-1/2 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </label>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleQuickResetClick()}
                      className="text-[11px] font-extrabold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer disabled:opacity-60"
                    >
                      نسيت كلمة المرور؟
                    </button>
                  </div>
                </div>
              )}

              {showResetInline && (
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-blue-50/70 dark:bg-[#151a22] border border-blue-200/70 dark:border-[#26262b] rounded-xl px-3 py-2">
                  <span>سيُرسل رابط استعادة كلمة المرور إلى بريدك</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowResetInline(false);
                      clearFeedback();
                    }}
                    className="text-blue-600 dark:text-blue-400 font-extrabold cursor-pointer shrink-0 mr-2"
                  >
                    رجوع
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer transition-colors"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {showResetInline
                    ? 'إرسال رابط الاستعادة'
                    : tab === 'login'
                    ? 'تسجيل الدخول'
                    : 'إنشاء الحساب'}
                </span>
              </button>
            </form>

            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200 dark:bg-[#26262b]" />
              <span className="text-[11px] font-bold text-slate-400">أو</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-[#26262b]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-[#2a313c] hover:bg-slate-50 dark:hover:bg-[#333c4a] border border-slate-200 dark:border-[#3b4555] text-slate-800 dark:text-slate-100 text-sm font-extrabold flex items-center justify-center gap-2.5 cursor-pointer transition-colors disabled:opacity-60"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
                />
              </svg>
              <span>المتابعة بحساب Google</span>
            </button>

            {onContinueAsGuest && (
              <button
                type="button"
                disabled={busy}
                onClick={onContinueAsGuest}
                className={`w-full py-2.5 px-4 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60 ${
                  isFirstLaunch
                    ? 'bg-slate-100 dark:bg-[#1a2029] hover:bg-slate-200 dark:hover:bg-[#252d39] border-slate-300 dark:border-[#3b4555] text-slate-800 dark:text-slate-200'
                    : 'bg-transparent hover:bg-slate-100 dark:hover:bg-[#252d39] border-slate-200 dark:border-[#26262b] text-slate-600 dark:text-slate-300'
                }`}
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>الدخول كضيف (الأقسام المشتركة فقط)</span>
              </button>
            )}
          </div>
        )}

        {/* STATE 2: Signed In & Unverified */}
        {authUser && !emailVerified && (
          <div className="space-y-3.5">
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-700/60 p-4 space-y-2">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-extrabold text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>البريد الإلكتروني غير مفعّل بعد</span>
              </div>
              <p className="text-xs font-semibold text-amber-900/90 dark:text-amber-100/90 leading-relaxed">
                أرسلنا رابط التفعيل إلى{' '}
                <span className="font-mono-tech font-bold" dir="ltr">
                  {authUser.email}
                </span>
                . افتح الرابط ثم اضغط «تحقق الآن».
              </p>
              <p className="text-[11px] font-bold text-amber-800/80 dark:text-amber-200/80 leading-relaxed">
                إذا لم تجد الرسالة، تفقد مجلد Spam / Junk / Promotions وابحث عن{' '}
                <span className="font-mono-tech" dir="ltr">
                  firebaseapp.com
                </span>
                .
              </p>
            </div>

            {verificationError && (
              <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 leading-relaxed">
                فشل إرسال رابط التفعيل: {verificationError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleCheckVerification}
                disabled={busy}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>تحقق الآن</span>
              </button>
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={busy}
                className="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>إعادة إرسال الرابط</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              disabled={busy}
              className="w-full py-2.5 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/35 hover:bg-rose-100 dark:hover:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        )}

        {/* STATE 3: Signed In & Verified */}
        {authUser && emailVerified && (
          <div className="space-y-3.5">
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 p-4 space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-extrabold text-sm">
                {isSubscribed ? (
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>{authUser.displayName || 'مستخدم كهربجي'}</span>
              </div>
              <div className="text-xs font-mono-tech text-emerald-900/80 dark:text-emerald-200/80 truncate" dir="ltr">
                {authUser.email}
              </div>
              <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-800/50 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
                <span>آخر نسخة سحابية:</span>
                {backupLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                ) : backupMeta?.exists ? (
                  <span className="text-emerald-700 dark:text-emerald-300 text-[11px]">
                    {formatArabicDate(backupMeta.createdAtMs)} ({backupMeta.itemCount} سجل)
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                    لا توجد نسخة محفوظة بعد
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={handleSaveBackup}
                disabled={backupBusy !== null}
                className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                {backupBusy === 'save' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CloudUpload className="w-4 h-4" />
                )}
                <span>حفظ نسخة سحابية الآن</span>
              </button>

              <button
                type="button"
                onClick={handleRestoreBackup}
                disabled={backupBusy !== null || !backupMeta?.exists}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                {backupBusy === 'restore' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CloudDownload className="w-4 h-4" />
                )}
                <span>استعادة النسخة المحفوظة</span>
              </button>

              {!confirmDeleteBackup ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteBackup(true)}
                  disabled={backupBusy !== null || !backupMeta?.exists}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-[#2a313c] hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 border border-slate-200 dark:border-[#3b4555] text-slate-700 dark:text-slate-200 hover:text-rose-700 dark:hover:text-rose-300 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>حذف النسخة السحابية</span>
                </button>
              ) : (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 p-3 space-y-2">
                  <p className="text-[11px] font-bold text-rose-800 dark:text-rose-200">
                    متأكد تريد حذف النسخة الاحتياطية من السحابة؟ (البيانات المحلية تبقى بالجهاز)
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDeleteBackup}
                      disabled={backupBusy === 'delete'}
                      className="flex-1 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {backupBusy === 'delete' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>تأكيد الحذف</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteBackup(false)}
                      disabled={backupBusy === 'delete'}
                      className="flex-1 py-2 rounded-lg bg-white dark:bg-[#2a313c] border border-slate-200 dark:border-[#3b4555] text-xs font-extrabold cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-[#26262b]">
              <button
                type="button"
                onClick={handleSignOut}
                disabled={busy || backupBusy !== null}
                className="w-full py-2.5 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/35 hover:bg-rose-100 dark:hover:bg-rose-950/60 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
