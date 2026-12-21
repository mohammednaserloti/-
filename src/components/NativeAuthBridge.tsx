import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, LogIn, ShieldAlert } from 'lucide-react';
import {
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { auth, formatFirebaseAuthError, googleProvider } from '../firebase';
import { APP_LOGO_PATH, APP_NAME } from '../config/branding';

const BRIDGE_NONCE_KEY = 'kahrabji_auth_bridge_nonce_v1';
const NONCE_RE = /^[a-zA-Z0-9_-]{16,128}$/;

function buildDeepLink(idToken: string, nonce: string): string {
  return `kahrabji://auth#id_token=${encodeURIComponent(idToken)}&nonce=${encodeURIComponent(nonce)}`;
}

function getInitialNonce(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = (params.get('nonce') || '').trim();
    if (NONCE_RE.test(fromQuery)) {
      sessionStorage.setItem(BRIDGE_NONCE_KEY, fromQuery);
      return fromQuery;
    }
    const stored = (sessionStorage.getItem(BRIDGE_NONCE_KEY) || '').trim();
    if (NONCE_RE.test(stored)) return stored;
  } catch {
    // ignore storage errors
  }
  return '';
}

export const NativeAuthBridge: React.FC = () => {
  const [nonce] = useState<string>(() => getInitialNonce());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deepLink, setDeepLink] = useState<string | null>(null);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);

  const finishWithToken = useCallback(
    (idToken: string, email?: string | null) => {
      if (!NONCE_RE.test(nonce)) {
        setError('رابط تسجيل الدخول غير مكتمل أو منتهي الصلاحية. ارجع للتطبيق وحاول مرة أخرى.');
        return;
      }
      const target = buildDeepLink(idToken, nonce);
      setDeepLink(target);
      setSignedInEmail(email || null);
      setError(null);
      try {
        sessionStorage.removeItem(BRIDGE_NONCE_KEY);
      } catch {
        // ignore
      }
      window.location.replace(target);
    },
    [nonce]
  );

  // Handle redirect-based fallback inside Chrome if popup was blocked.
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await getRedirectResult(auth);
        if (!active || !res) return;
        const cred = GoogleAuthProvider.credentialFromResult(res);
        if (cred?.idToken) {
          finishWithToken(cred.idToken, res.user.email);
        } else {
          setError('تعذر الحصول على رمز التحقق من Google. حاول مرة أخرى.');
        }
      } catch (err) {
        if (!active) return;
        setError(formatFirebaseAuthError(err));
      }
    })();
    return () => {
      active = false;
    };
  }, [finishWithToken]);

  const handleStartGoogleSignIn = async () => {
    if (!NONCE_RE.test(nonce)) {
      setError('رابط تسجيل الدخول غير صالح. ارجع إلى التطبيق واضغط تسجيل الدخول من جديد.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (!cred?.idToken) {
        throw new Error('لم يصل رمز التحقق من Google — أعد المحاولة');
      }
      finishWithToken(cred.idToken, result.user.email);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          sessionStorage.setItem(BRIDGE_NONCE_KEY, nonce);
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setError(formatFirebaseAuthError(redirectErr));
        }
      } else {
        setError(formatFirebaseAuthError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-dvh bg-[#11151b] text-slate-100 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm rounded-3xl bg-[#1b212a] border border-slate-700/80 shadow-2xl p-6 text-center space-y-5">
        <img
          src={APP_LOGO_PATH}
          alt={APP_NAME}
          className="w-16 h-16 rounded-2xl mx-auto object-cover border border-slate-700 shadow-lg"
        />

        <div className="space-y-1.5">
          <h1 className="font-display text-lg font-extrabold text-white">
            تسجيل الدخول إلى {APP_NAME}
          </h1>
          <p className="text-xs font-semibold text-slate-400 leading-relaxed">
            أكمل تسجيل الدخول بحساب Google من المتصفح ثم سيتم إعادتك تلقائياً إلى التطبيق.
          </p>
        </div>

        {deepLink ? (
          <div className="space-y-3">
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 p-3.5 text-emerald-200 text-xs font-bold flex items-center justify-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
              <div className="text-right">
                <div>تم تسجيل الدخول بنجاح</div>
                {signedInEmail && (
                  <div dir="ltr" className="font-mono-tech text-[11px] opacity-90">
                    {signedInEmail}
                  </div>
                )}
              </div>
            </div>
            <a
              href={deepLink}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
              <span>العودة إلى تطبيق {APP_NAME}</span>
            </a>
          </div>
        ) : (
          <div className="space-y-3">
            {error && (
              <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 p-3 text-rose-200 text-xs font-bold flex items-start gap-2 text-right leading-relaxed">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartGoogleSignIn()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-extrabold transition-colors cursor-pointer"
            >
              {busy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جارٍ فتح Google...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>متابعة بحساب Google</span>
                </>
              )}
            </button>

            <p className="text-[11px] text-slate-500 font-medium">
              بعد إتمام الدخول يمكنك إغلاق هذه الصفحة إذا لم تنتقل تلقائياً.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
