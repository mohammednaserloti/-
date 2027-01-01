import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  FileText,
  ImagePlus,
  Loader2,
  LogIn,
  QrCode,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CONTACT_PHONE,
  DEVELOPER_NAME,
  loadCustomSubscriberBranding,
  saveCustomSubscriberBranding,
} from '../config/branding';
import {
  isSubscriptionValid,
  type MerchantPaymentSettings,
  type SubscriptionOrder,
  type SubscriptionPlanConfig,
  type SubscriptionRecord,
  type UserRole,
} from '../types/roles';
import {
  NativeGoogleAuthConfigError,
  signInWithGoogleViaBrowser,
} from '../firebase';
import {
  compressImageForUpload,
  fetchServerSubscriptionStatus,
  formatOrderStatusAr,
  FREE_TRIAL_PLAN,
  paymentProvider,
  startElectricianFreeTrial,
} from '../services/paymentService';
import { IconActionButton } from './IconActionButton';

interface SubscriptionModalProps {
  authUser: User | null;
  userRole: UserRole;
  subscription: SubscriptionRecord | null;
  onSubscriptionUpdated: (rec: SubscriptionRecord) => void;
  onSignInGoogle: () => Promise<void>;
  onClose: () => void;
}

function formatDateAr(ms?: number): string {
  if (!ms) return '—';
  try {
    return new Intl.DateTimeFormat('ar-IQ-u-nu-latn', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString('ar');
  }
}

export const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  authUser,
  userRole,
  subscription,
  onSubscriptionUpdated,
  onSignInGoogle,
  onClose,
}) => {
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [paymentSettings, setPaymentSettings] = useState<MerchantPaymentSettings | null>(null);
  const [orders, setOrders] = useState<SubscriptionOrder[]>([]);
  const [activeOrder, setActiveOrder] = useState<SubscriptionOrder | null>(null);

  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [sha1Info, setSha1Info] = useState<string | null>(null);
  const [copiedOrderNum, setCopiedOrderNum] = useState(false);

  // Proof upload state
  const [txRef, setTxRef] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const [receiptMime, setReceiptMime] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [receiptSizeBytes, setReceiptSizeBytes] = useState(0);
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccessText, setSubmittedSuccessText] = useState<string | null>(null);

  // Zoom receipt preview modal
  const [previewReceiptUrl, setPreviewReceiptUrl] = useState<string | null>(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Custom export branding for active subscribers
  const [brandEnabled, setBrandEnabled] = useState(() => loadCustomSubscriberBranding().enabled);
  const [brandName, setBrandName] = useState(() => loadCustomSubscriberBranding().name);
  const [brandPhone, setBrandPhone] = useState(() => loadCustomSubscriberBranding().phone);
  const [brandSaved, setBrandSaved] = useState(false);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [plansRes, settingsRes, ordersRes, statusRes] = await Promise.all([
        paymentProvider.listPlans().catch(() => []),
        paymentProvider.getPaymentSettings().catch(() => null),
        authUser ? paymentProvider.listMyOrders().catch(() => []) : Promise.resolve([]),
        authUser ? fetchServerSubscriptionStatus().catch(() => null) : Promise.resolve(null),
      ]);
      setPlans(plansRes);
      if (settingsRes) setPaymentSettings(settingsRes);
      setOrders(ordersRes);
      if (statusRes?.record) onSubscriptionUpdated(statusRes.record);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.uid]);

  const isActive = isSubscriptionValid(subscription);
  const daysLeft =
    isActive && subscription?.expiresAt
      ? Math.max(0, Math.ceil((subscription.expiresAt - Date.now()) / 86_400_000))
      : 0;

  const visiblePlans = plans.filter((p) =>
    userRole === 'company'
      ? p.targetRole === 'company'
      : userRole === 'electrician'
      ? p.targetRole === 'electrician'
      : false
  );

  const canShowTrial = userRole === 'electrician' && !subscription?.trialUsed;

  const openOrderForProof = (order: SubscriptionOrder) => {
    setActiveOrder(order);
    setTxRef(order.transactionRef || '');
    setReceiptDataUrl('');
    setReceiptSizeBytes(0);
    setSubmittedSuccessText(null);
    setFeedback(null);
  };

  const handleSelectPlan = async (plan: SubscriptionPlanConfig) => {
    if (!authUser) {
      setFeedback({ type: 'err', text: 'سجّل دخولك بحساب Google أولاً حتى تطلب الاشتراك.' });
      return;
    }
    if (plan.targetRole !== userRole) {
      setFeedback({ type: 'err', text: 'هالباقة مو لنفس نوع حسابك.' });
      return;
    }
    setBusyPlan(plan.id);
    setFeedback(null);
    setSubmittedSuccessText(null);
    try {
      const { order } = await paymentProvider.createOrder(plan.id, plan.targetRole);
      setOrders((prev) => {
        const rest = prev.filter((o) => o.id !== order.id);
        return [order, ...rest];
      });
      openOrderForProof(order);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'ما كدرنا نسوّي الطلب الحين، حاول مرة ثانية.',
      });
    } finally {
      setBusyPlan(null);
    }
  };

  const handleActivateTrial = async () => {
    setBusyPlan('electrician_trial');
    setFeedback(null);
    try {
      const rec = await startElectricianFreeTrial();
      onSubscriptionUpdated(rec);
      setFeedback({
        type: 'ok',
        text: 'مبروك! تفعّلت الفترة التجريبية المجانية 30 يوم وتوثّقت بالسيرفر.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تفعيل الفترة التجريبية.',
      });
    } finally {
      setBusyPlan(null);
    }
  };

  const handlePickReceipt = async (file: File | undefined) => {
    if (!file) return;
    setCompressing(true);
    setFeedback(null);
    try {
      const compressed = await compressImageForUpload(file, {
        maxDim: 1280,
        maxDataUrlLen: 580_000,
        initialQuality: 0.78,
      });
      setReceiptDataUrl(compressed.dataUrl);
      setReceiptMime(compressed.mimeType);
      setReceiptSizeBytes(compressed.sizeBytes);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر تجهيز صورة الوصل.',
      });
    } finally {
      setCompressing(false);
    }
  };

  const cleanTxKey = txRef
    .trim()
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\s\-_./#]+/g, '')
    .toUpperCase();

  const canSubmitProof =
    Boolean(activeOrder) &&
    Boolean(receiptDataUrl) &&
    cleanTxKey.length >= 5 &&
    cleanTxKey.length <= 40 &&
    /^[A-Z0-9]+$/.test(cleanTxKey) &&
    !compressing &&
    !submitting;

  const handleSubmitProof = async () => {
    if (!activeOrder || !canSubmitProof) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await paymentProvider.submitProof(activeOrder.id, {
        transactionRef: txRef.trim(),
        receiptDataUrl,
        mimeType: receiptMime,
        sizeBytes: receiptSizeBytes,
      });
      setOrders((prev) => [res.order, ...prev.filter((o) => o.id !== res.order.id)]);
      setActiveOrder(null);
      setReceiptDataUrl('');
      setTxRef('');
      setSubmittedSuccessText(res.messageAr);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر إرسال الوصل، حاول مرة ثانية.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyOrderNumber = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedOrderNum(true);
      window.setTimeout(() => setCopiedOrderNum(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleOpenReceiptPreview = async (orderId: string) => {
    setLoadingReceiptId(orderId);
    setFeedback(null);
    try {
      const url = await paymentProvider.fetchReceiptImage(orderId);
      setPreviewReceiptUrl(url);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'تعذر فتح صورة الوصل.',
      });
    } finally {
      setLoadingReceiptId(null);
    }
  };

  const latestOrder = orders[0] ?? null;

  const roleHeadingAr =
    userRole === 'company'
      ? 'اشتراك المحلات والشركات'
      : userRole === 'electrician'
      ? 'اشتراك الكهربائي'
      : 'الاشتراكات';

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3"
      dir="rtl"
    >
      <div className="w-full max-w-md max-h-[92svh] overflow-y-auto bg-white dark:bg-[#121215] border border-amber-300/60 dark:border-amber-500/35 rounded-3xl p-4 sm:p-5 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
              <span className="truncate">
                {activeOrder ? `الدفع عبر سوبر كي (${activeOrder.orderNumber})` : roleHeadingAr}
              </span>
            </h2>
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
              {activeOrder
                ? `${activeOrder.planNameAr} · ${activeOrder.durationDays} يوم`
                : 'ادفع بسوبر كي عن طريق الـ QR وارفع الوصل حتى نفعّلك بسرعة'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {activeOrder ? (
              <IconActionButton
                icon={<ArrowRight className="w-4 h-4" />}
                label="رجوع للباقات"
                onClick={() => {
                  setActiveOrder(null);
                  setFeedback(null);
                }}
              />
            ) : (
              <IconActionButton
                icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
                label="تحديث"
                disabled={loading}
                onClick={() => void loadData()}
              />
            )}
            <IconActionButton
              icon={<X className="w-4 h-4" />}
              label="إغلاق"
              onClick={onClose}
            />
          </div>
        </div>

        {/* Success Notice after Proof Submission */}
        {submittedSuccessText && (
          <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/35 p-3.5 flex items-start gap-2.5 text-emerald-900 dark:text-emerald-100">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <p className="text-xs font-bold leading-relaxed">{submittedSuccessText}</p>
          </div>
        )}

        {/* Feedback Error / OK */}
        {feedback && (
          <div
            className={`p-3 rounded-2xl text-xs font-bold space-y-2 ${
              feedback.type === 'ok'
                ? 'bg-emerald-600 text-white'
                : 'bg-rose-600 text-white'
            }`}
          >
            <div className="leading-relaxed">{feedback.text}</div>
            {sha1Info && (
              <div className="space-y-1.5">
                <div
                  dir="ltr"
                  className="font-mono-tech text-[11px] bg-black/25 rounded-lg p-1.5 break-all select-all"
                >
                  {sha1Info}
                </div>
                <div className="flex items-center gap-2">
                  <IconActionButton
                    icon={<Copy className="w-4 h-4" />}
                    label="نسخ بصمة SHA-1"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(sha1Info);
                      } catch {
                        // ignore
                      }
                    }}
                  />
                  <IconActionButton
                    icon={<LogIn className="w-4 h-4" />}
                    label="دخول عبر المتصفح"
                    onClick={() => void signInWithGoogleViaBrowser()}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Sign-in Prompt */}
        {!authUser && (
          <div className="rounded-2xl border border-blue-200 dark:border-[#26262b] bg-blue-50/70 dark:bg-[#000000] p-3.5 flex items-center justify-between gap-3">
            <p className="text-xs font-bold text-slate-700 dark:text-slate-200 leading-relaxed">
              سجّل دخولك بحساب Google أولاً حتى نكدر نسجّل طلبك ونفعّل اشتراكك.
            </p>
            <IconActionButton
              icon={authBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <LogIn className="w-5 h-5" />}
              label="تسجيل الدخول بحساب Google"
              variant="primary"
              size="lg"
              disabled={authBusy}
              onClick={async () => {
                setAuthBusy(true);
                setFeedback(null);
                setSha1Info(null);
                try {
                  await onSignInGoogle();
                } catch (err) {
                  if (err instanceof NativeGoogleAuthConfigError) {
                    setSha1Info(err.sha1 || err.packageName);
                  }
                  setFeedback({
                    type: 'err',
                    text:
                      err instanceof Error && err.message
                        ? err.message
                        : 'ما كدرنا نسجّل الدخول بحساب Google حالياً.',
                  });
                } finally {
                  setAuthBusy(false);
                }
              }}
            />
          </div>
        )}

        {/* ========= ACTIVE ORDER PAYMENT & PROOF SCREEN ========= */}
        {activeOrder ? (
          <div className="space-y-3.5">
            {/* Merchant QR Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#26262b] bg-slate-50/80 dark:bg-[#0a0a0d] p-4 space-y-3 text-center">
              {paymentSettings?.merchantQrDataUrl ? (
                <div className="mx-auto w-56 h-56 rounded-2xl bg-white p-2.5 shadow-md border border-slate-200 flex items-center justify-center">
                  <img
                    src={paymentSettings.merchantQrDataUrl}
                    alt="QR حساب سوبر كي"
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
              ) : (
                <div className="mx-auto w-52 h-44 rounded-2xl bg-white dark:bg-[#121215] border-2 border-dashed border-amber-400/70 flex flex-col items-center justify-center gap-2 p-3 text-amber-600 dark:text-amber-300">
                  <QrCode className="w-10 h-10" />
                  <p className="text-[11px] font-bold leading-relaxed">
                    صورة الـ QR بعد ما مرفوعة من المشرف — تواصل ويانا قبل التحويل.
                  </p>
                </div>
              )}

              {paymentSettings?.merchantName && (
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {paymentSettings.merchantName}
                </div>
              )}
              {paymentSettings?.merchantNoteAr && (
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {paymentSettings.merchantNoteAr}
                </p>
              )}

              {/* Amount + Order Number */}
              <div className="grid grid-cols-2 gap-2 text-right pt-1">
                <div className="rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] p-2.5">
                  <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">المبلغ المطلوب</div>
                  <div className="font-mono-tech text-sm font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                    {activeOrder.amountIqd.toLocaleString()} د.ع
                  </div>
                </div>
                <div className="rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] p-2.5 flex items-center justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">رقم الطلب</div>
                    <div dir="ltr" className="font-mono-tech text-sm font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                      {activeOrder.orderNumber}
                    </div>
                  </div>
                  <IconActionButton
                    icon={copiedOrderNum ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                    label={copiedOrderNum ? 'تم النسخ' : 'نسخ رقم الطلب'}
                    size="sm"
                    onClick={() => void handleCopyOrderNumber(activeOrder.orderNumber)}
                  />
                </div>
              </div>
            </div>

            {/* Required Prominent Notice Box */}
            <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/30 p-3 flex items-start gap-2.5 text-amber-900 dark:text-amber-100">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs font-extrabold leading-relaxed">
                بعد الدفع من سوبر كي، لازم ترفع صورة الوصل وتكتب رقم العملية حتى نفعّل اشتراكك. بدون الصورة والرقم ما نكدر نفعّل.
              </p>
            </div>

            {/* Rejection / Correction Hint when editing */}
            {(activeOrder.status === 'rejected' && activeOrder.rejectionReason) && (
              <div className="rounded-2xl border border-rose-300 dark:border-rose-700/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs font-bold text-rose-800 dark:text-rose-200">
                سبب الرفض السابق: {activeOrder.rejectionReason}
              </div>
            )}
            {(activeOrder.status === 'correction_needed' && activeOrder.correctionNote) && (
              <div className="rounded-2xl border border-blue-300 dark:border-blue-700/60 bg-blue-50 dark:bg-blue-950/30 p-3 text-xs font-bold text-blue-800 dark:text-blue-200">
                المطلوب تصحيحه: {activeOrder.correctionNote}
              </div>
            )}

            {/* Proof Upload Form */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#26262b] bg-white dark:bg-[#0a0a0d] p-3.5 space-y-3">
              {/* Hidden file inputs */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handlePickReceipt(file);
                }}
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handlePickReceipt(file);
                }}
              />

              {/* Field 1: Receipt Image */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    1) صورة الوصل <span className="text-rose-500">*</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <IconActionButton
                      icon={compressing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                      label="تصوير الوصل بالكاميرا"
                      disabled={compressing}
                      onClick={() => cameraInputRef.current?.click()}
                    />
                    <IconActionButton
                      icon={<ImagePlus className="w-4 h-4" />}
                      label="اختيار صورة من المعرض"
                      disabled={compressing}
                      onClick={() => galleryInputRef.current?.click()}
                    />
                    {receiptDataUrl && (
                      <IconActionButton
                        icon={<Trash2 className="w-4 h-4" />}
                        label="حذف الصورة"
                        variant="delete"
                        onClick={() => {
                          setReceiptDataUrl('');
                          setReceiptSizeBytes(0);
                        }}
                      />
                    )}
                  </div>
                </div>

                {receiptDataUrl ? (
                  <div className="relative rounded-xl overflow-hidden border border-emerald-400/70 bg-black/5">
                    <img
                      src={receiptDataUrl}
                      alt="معاينة صورة الوصل"
                      className="w-full max-h-56 object-contain bg-slate-950/90"
                    />
                    <div className="px-2.5 py-1.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-between">
                      <span>تم ضغط الصورة وتجهيزها للرفع</span>
                      <span dir="ltr" className="font-mono-tech">
                        {Math.max(1, Math.round(receiptSizeBytes / 1024))} KB
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 p-4 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {compressing
                      ? 'جاري ضغط الصورة...'
                      : 'استخدم زر الكاميرا أو المعرض فوگ حتى ترفع صورة وصل سوبر كي'}
                  </div>
                )}
              </div>

              {/* Field 2: Transaction Number */}
              <div className="space-y-1.5">
                <label
                  htmlFor="superkey-tx-ref"
                  className="block text-xs font-extrabold text-slate-900 dark:text-white"
                >
                  2) رقم العملية <span className="text-rose-500">*</span>
                </label>
                <input
                  id="superkey-tx-ref"
                  type="text"
                  dir="ltr"
                  maxLength={40}
                  value={txRef}
                  onChange={(e) => setTxRef(e.target.value)}
                  placeholder="مثال: 9482716354"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#121215] border border-slate-300 dark:border-[#26262b] text-sm font-mono-tech font-extrabold text-slate-900 dark:text-white outline-none focus:border-amber-500 text-right"
                />
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  أقل شي 5 خانات (أرقام أو حروف إنكليزية فقط، وكل رقم يُستخدم مرة واحدة بس).
                </p>
              </div>

              {/* Submit Icon-Only Bar */}
              <div className="pt-2 border-t border-slate-100 dark:border-[#26262b] flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {canSubmitProof
                    ? 'كلشي جاهز — اضغط زر الإرسال'
                    : 'ارفع الصورة واكتب رقم العملية حتى يتفعّل الإرسال'}
                </span>
                <IconActionButton
                  icon={submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                  label="إرسال الوصل للمراجعة"
                  variant="primary"
                  size="lg"
                  disabled={!canSubmitProof}
                  onClick={() => void handleSubmitProof()}
                />
              </div>
            </div>
          </div>
        ) : (
          /* ========= PLANS & ORDER STATUS SCREEN ========= */
          <>
            {/* Current Subscription Summary */}
            <div
              className={`p-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${
                isActive
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300/80 dark:border-emerald-700/50 text-emerald-800 dark:text-emerald-200'
                  : 'bg-slate-50 dark:bg-[#000000] border-slate-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {isActive
                    ? `اشتراكك فعّال — باقي ${daysLeft} يوم (لغاية ${formatDateAr(subscription?.expiresAt)})`
                    : 'ما عندك اشتراك فعّال حالياً'}
                </span>
              </div>
            </div>

            {/* Latest Order Status Card */}
            {authUser && latestOrder && (
              <div
                className={`rounded-2xl border p-3.5 space-y-2 ${
                  latestOrder.status === 'approved'
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-700/60'
                    : latestOrder.status === 'rejected'
                    ? 'bg-rose-50/80 dark:bg-rose-950/25 border-rose-300 dark:border-rose-700/60'
                    : latestOrder.status === 'correction_needed'
                    ? 'bg-blue-50/80 dark:bg-blue-950/25 border-blue-300 dark:border-blue-700/60'
                    : latestOrder.status === 'pending_review'
                    ? 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-300 dark:border-amber-700/60'
                    : 'bg-slate-50 dark:bg-[#0a0a0d] border-slate-200 dark:border-[#26262b]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      {latestOrder.status === 'approved' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : latestOrder.status === 'rejected' ? (
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      ) : latestOrder.status === 'correction_needed' ? (
                        <AlertTriangle className="w-4 h-4 text-blue-600 shrink-0" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                      )}
                      <span>آخر طلب: {formatOrderStatusAr(latestOrder.status)}</span>
                    </div>
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      <span dir="ltr" className="font-mono-tech">{latestOrder.orderNumber}</span>
                      {' · '}
                      {latestOrder.planNameAr}
                      {' · '}
                      {latestOrder.amountIqd.toLocaleString()} د.ع
                    </div>
                    {latestOrder.transactionRef && (
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        رقم العملية: <span dir="ltr" className="font-mono-tech">{latestOrder.transactionRef}</span>
                      </div>
                    )}
                    {latestOrder.status === 'rejected' && latestOrder.rejectionReason && (
                      <div className="text-[11px] font-extrabold text-rose-700 dark:text-rose-300 pt-0.5">
                        السبب: {latestOrder.rejectionReason}
                      </div>
                    )}
                    {latestOrder.status === 'correction_needed' && latestOrder.correctionNote && (
                      <div className="text-[11px] font-extrabold text-blue-700 dark:text-blue-300 pt-0.5">
                        ملاحظة المشرف: {latestOrder.correctionNote}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {latestOrder.hasReceipt && (
                      <IconActionButton
                        icon={
                          loadingReceiptId === latestOrder.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )
                        }
                        label="عرض صورة الوصل"
                        size="sm"
                        onClick={() => void handleOpenReceiptPreview(latestOrder.id)}
                      />
                    )}
                    {(latestOrder.status === 'awaiting_payment' ||
                      latestOrder.status === 'rejected' ||
                      latestOrder.status === 'correction_needed') && (
                      <IconActionButton
                        icon={<Edit3 className="w-4 h-4" />}
                        label={
                          latestOrder.status === 'awaiting_payment'
                            ? 'إكمال الدفع ورفع الوصل'
                            : 'تعديل الوصل أو رقم العملية'
                        }
                        variant="primary"
                        size="sm"
                        onClick={() => openOrderForProof(latestOrder)}
                      />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Custom Branding for Active Subscribers */}
            {isActive && (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-700/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                    <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>اسمك ورقمك على الملفات المنزّلة</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={brandEnabled}
                    aria-label="تفعيل الاسم والرقم المخصص"
                    onClick={() => {
                      setBrandEnabled((v) => !v);
                      setBrandSaved(false);
                    }}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer flex items-center ${
                      brandEnabled ? 'bg-emerald-600 justify-end' : 'bg-slate-300 dark:bg-zinc-700 justify-start'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={brandName}
                    onChange={(e) => {
                      setBrandName(e.target.value);
                      setBrandSaved(false);
                    }}
                    placeholder="اسم الكهربائي أو المكتب"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0c0c0f] border border-slate-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                  <input
                    type="tel"
                    dir="ltr"
                    value={brandPhone}
                    onChange={(e) => {
                      setBrandPhone(e.target.value);
                      setBrandSaved(false);
                    }}
                    placeholder="07XXXXXXXXX"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0c0c0f] border border-slate-200 dark:border-[#26262b] text-xs font-mono-tech font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-500 text-right"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    {brandSaved ? 'انحفظت بياناتك ✓' : 'تظهر بدلاً من اسم التطبيق'}
                  </span>
                  <IconActionButton
                    icon={brandSaved ? <Check className="w-4 h-4 text-emerald-500" /> : <Save className="w-4 h-4" />}
                    label="حفظ بيانات التصدير"
                    variant="save"
                    onClick={() => {
                      saveCustomSubscriberBranding({
                        enabled: brandEnabled,
                        name: brandName.trim(),
                        phone: brandPhone.trim(),
                      });
                      setBrandSaved(true);
                    }}
                  />
                </div>
              </div>
            )}

            {/* Plans List */}
            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري تحميل الباقات...</span>
              </div>
            ) : userRole === 'homeowner' ? (
              <div className="rounded-2xl border border-blue-200 dark:border-[#26262b] bg-blue-50/70 dark:bg-[#000000] p-4 text-center space-y-1.5">
                <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  هذه الخدمة مخصصة للكهربائيين والشركات
                </div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  حساب صاحب البيت مجاني بالكامل.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Free Trial for Electricians */}
                {canShowTrial && (
                  <div className="rounded-2xl border border-emerald-300/70 dark:border-emerald-700/50 bg-emerald-50/50 dark:bg-emerald-950/15 p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                          {FREE_TRIAL_PLAN.titleAr}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                          مجاني · {FREE_TRIAL_PLAN.durationDays} يوم
                        </div>
                      </div>
                      <IconActionButton
                        icon={
                          busyPlan === 'electrician_trial' ? (
                            <Loader2 className="w-5 h-5 animate-spin" />
                          ) : (
                            <Sparkles className="w-5 h-5" />
                          )
                        }
                        label="تفعيل 30 يوم مجاناً"
                        variant="primary"
                        size="lg"
                        disabled={!authUser || busyPlan !== null}
                        onClick={() => void handleActivateTrial()}
                      />
                    </div>
                    <ul className="space-y-1">
                      {FREE_TRIAL_PLAN.featuresAr.map((f) => (
                        <li
                          key={f}
                          className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {visiblePlans.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 dark:border-zinc-700 p-6 text-center text-xs font-bold text-slate-500">
                    ماكو باقات متاحة حالياً.
                  </div>
                ) : (
                  visiblePlans.map((plan) => {
                    const busy = busyPlan === plan.id;
                    return (
                      <div
                        key={plan.id}
                        className="rounded-2xl border border-amber-200/80 dark:border-amber-500/25 bg-slate-50/70 dark:bg-[#0a0a0d] p-3.5 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                              {plan.nameAr}
                            </div>
                            <div className="font-mono-tech text-xs font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                              {plan.priceIqd.toLocaleString()} د.ع · {plan.durationDays} يوم
                            </div>
                          </div>
                          <IconActionButton
                            icon={busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <QrCode className="w-5 h-5" />}
                            label="اختيار الباقة والدفع عبر سوبر كي"
                            variant="primary"
                            size="lg"
                            disabled={!authUser || busyPlan !== null}
                            onClick={() => void handleSelectPlan(plan)}
                          />
                        </div>
                        {plan.featuresAr.length > 0 && (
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
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Older orders list */}
            {authUser && orders.length > 1 && (
              <div className="pt-2 border-t border-slate-100 dark:border-[#26262b] space-y-2">
                <div className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
                  طلباتك السابقة
                </div>
                <div className="space-y-1.5">
                  {orders.slice(1, 6).map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-xl border border-slate-200 dark:border-[#26262b] bg-slate-50 dark:bg-[#0a0a0d] px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                          <span dir="ltr" className="font-mono-tech">{ord.orderNumber}</span>
                          {' · '}
                          {formatOrderStatusAr(ord.status)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {ord.amountIqd.toLocaleString()} د.ع · {formatDateAr(ord.updatedAt)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {ord.hasReceipt && (
                          <IconActionButton
                            icon={<Eye className="w-3.5 h-3.5" />}
                            label="عرض الوصل"
                            size="sm"
                            onClick={() => void handleOpenReceiptPreview(ord.id)}
                          />
                        )}
                        {(ord.status === 'awaiting_payment' ||
                          ord.status === 'rejected' ||
                          ord.status === 'correction_needed') && (
                          <IconActionButton
                            icon={<Edit3 className="w-3.5 h-3.5" />}
                            label="تعديل أو إكمال الطلب"
                            size="sm"
                            onClick={() => openOrderForProof(ord)}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <p className="text-[10px] font-semibold text-center text-slate-400 pt-1">
          {CONTACT_PHONE.trim()
            ? `للاستفسار أو المساعدة: ${DEVELOPER_NAME} · ${CONTACT_PHONE.trim()}`
            : DEVELOPER_NAME}
        </p>
      </div>

      {/* Receipt Preview Lightbox */}
      {previewReceiptUrl && (
        <div
          className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setPreviewReceiptUrl(null)}
        >
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end mb-2">
              <IconActionButton
                icon={<X className="w-5 h-5" />}
                label="إغلاق المعاينة"
                onClick={() => setPreviewReceiptUrl(null)}
              />
            </div>
            <img
              src={previewReceiptUrl}
              alt="صورة وصل الدفع"
              className="w-full max-h-[82svh] object-contain rounded-2xl bg-black border border-white/15"
            />
          </div>
        </div>
      )}
    </div>
  );
};
