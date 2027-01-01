import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  History,
  ImagePlus,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Trophy,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import type {
  MerchantPaymentSettings,
  SubscriptionAuditLogItem,
  SubscriptionOrder,
  SubscriptionOrderStatus,
  SubscriptionPlanConfig,
  SubscriptionRecord,
} from '../types/roles';
import {
  adminApproveSubscriptionOrder,
  adminDeleteSubscriptionPlan,
  adminFetchSubscriptionAuditLogs,
  adminFetchSubscriptionOrders,
  adminListSubscriptionPlans,
  adminRejectSubscriptionOrder,
  adminRequestOrderCorrection,
  adminRunSubscriptionReminders,
  adminSaveMerchantPaymentSettings,
  adminSaveSubscriptionPlan,
  adminUpdateUserSubscription,
  compressImageForUpload,
  formatOrderStatusAr,
  paymentProvider,
} from '../services/paymentService';
import type { ChallengeLeaderboardEntry } from '../services/firestoreMarketplace';
import { IconActionButton } from './IconActionButton';
import { InlineCalcInput } from './InlineCalcInput';

interface AdminSubscriptionsTabProps {
  subs: SubscriptionRecord[];
  leaderboard: ChallengeLeaderboardEntry[];
  onSubsChange: React.Dispatch<React.SetStateAction<SubscriptionRecord[]>>;
  showMsg: (msg: string) => void;
}

function formatDateTimeAr(ms?: number): string {
  if (!ms) return '—';
  try {
    return new Intl.DateTimeFormat('ar-IQ-u-nu-latn', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString('ar');
  }
}

export const AdminSubscriptionsTab: React.FC<AdminSubscriptionsTabProps> = ({
  subs,
  leaderboard,
  onSubsChange,
  showMsg,
}) => {
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<SubscriptionOrder[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionOrderStatus>('pending_review');
  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [auditLogs, setAuditLogs] = useState<SubscriptionAuditLogItem[]>([]);
  const [merchantSettings, setMerchantSettings] = useState<MerchantPaymentSettings>({
    providerId: 'manual_superkey_qr',
    merchantName: 'كهربجي — سوبر كي',
    merchantQrDataUrl: '',
    merchantNoteAr: '',
    updatedAt: 0,
  });

  // Receipt image cache + zoom modal
  const [receiptsMap, setReceiptsMap] = useState<Record<string, string>>({});
  const [loadingReceiptIds, setLoadingReceiptIds] = useState<Record<string, boolean>>({});
  const [zoomedImg, setZoomedImg] = useState<{ url: string; title: string } | null>(null);

  // Action dialogs
  const [confirmApproveOrder, setConfirmApproveOrder] = useState<SubscriptionOrder | null>(null);
  const [rejectOrderTarget, setRejectOrderTarget] = useState<SubscriptionOrder | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [correctionOrderTarget, setCorrectionOrderTarget] = useState<SubscriptionOrder | null>(null);
  const [correctionNote, setCorrectionNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Merchant QR form
  const [savingQr, setSavingQr] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  // Plan editor
  const [editingPlan, setEditingPlan] = useState<{
    id: string;
    nameAr: string;
    targetRole: 'electrician' | 'company';
    priceIqd: string;
    durationDays: string;
    featuresText: string;
    active: boolean;
  } | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [runningReminders, setRunningReminders] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ordList, planList, payCfg, logs] = await Promise.all([
        adminFetchSubscriptionOrders('all').catch(() => []),
        adminListSubscriptionPlans().catch(() => []),
        paymentProvider.getPaymentSettings().catch(() => null),
        adminFetchSubscriptionAuditLogs().catch(() => []),
      ]);
      setOrders(ordList);
      setPlans(planList);
      if (payCfg) setMerchantSettings(payCfg);
      setAuditLogs(logs);

      // Auto-load receipt thumbnails for pending orders so admin can inspect big receipts immediately
      const toFetch = ordList
        .filter((o) => o.hasReceipt && (o.status === 'pending_review' || o.status === 'correction_needed'))
        .slice(0, 12);
      for (const ord of toFetch) {
        if (receiptsMap[ord.id]) continue;
        setLoadingReceiptIds((prev) => ({ ...prev, [ord.id]: true }));
        void paymentProvider
          .fetchReceiptImage(ord.id)
          .then((url) => {
            if (url) setReceiptsMap((prev) => ({ ...prev, [ord.id]: url }));
          })
          .catch(() => undefined)
          .finally(() => {
            setLoadingReceiptIds((prev) => ({ ...prev, [ord.id]: false }));
          });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ensureReceiptLoaded = async (order: SubscriptionOrder) => {
    if (receiptsMap[order.id]) {
      setZoomedImg({
        url: receiptsMap[order.id],
        title: `وصل ${order.orderNumber} — ${order.displayName}`,
      });
      return;
    }
    setLoadingReceiptIds((prev) => ({ ...prev, [order.id]: true }));
    try {
      const url = await paymentProvider.fetchReceiptImage(order.id);
      setReceiptsMap((prev) => ({ ...prev, [order.id]: url }));
      setZoomedImg({ url, title: `وصل ${order.orderNumber} — ${order.displayName}` });
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر فتح صورة الوصل');
    } finally {
      setLoadingReceiptIds((prev) => ({ ...prev, [order.id]: false }));
    }
  };

  const handleUploadQrFile = async (file: File | undefined) => {
    if (!file) return;
    setUploadingQr(true);
    try {
      const compressed = await compressImageForUpload(file, {
        maxDim: 1024,
        maxDataUrlLen: 550_000,
        initialQuality: 0.88,
      });
      setMerchantSettings((prev) => ({ ...prev, merchantQrDataUrl: compressed.dataUrl }));
      showMsg('انضغطت صورة الـ QR — اضغط حفظ');
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر قراءة صورة الـ QR');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSaveMerchantQr = async () => {
    setSavingQr(true);
    try {
      const saved = await adminSaveMerchantPaymentSettings({
        merchantName: merchantSettings.merchantName,
        merchantQrDataUrl: merchantSettings.merchantQrDataUrl,
        merchantNoteAr: merchantSettings.merchantNoteAr,
      });
      setMerchantSettings(saved);
      showMsg('تم حفظ QR حساب سوبر كي بنجاح');
      const logs = await adminFetchSubscriptionAuditLogs().catch(() => []);
      setAuditLogs(logs);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر حفظ إعدادات التاجر');
    } finally {
      setSavingQr(false);
    }
  };

  const handleSavePlan = async () => {
    if (!editingPlan || !editingPlan.nameAr.trim()) {
      showMsg('اكتب اسم الباقة أولاً');
      return;
    }
    setSavingPlan(true);
    try {
      const saved = await adminSaveSubscriptionPlan({
        id: editingPlan.id || undefined,
        nameAr: editingPlan.nameAr.trim(),
        targetRole: editingPlan.targetRole,
        priceIqd: Math.max(0, Math.round(Number(editingPlan.priceIqd) || 0)),
        durationDays: Math.max(1, Math.round(Number(editingPlan.durationDays) || 30)),
        featuresAr: editingPlan.featuresText
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean),
        active: editingPlan.active,
      });
      setPlans((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
      });
      setEditingPlan(null);
      showMsg('انحفظت الباقة');
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر حفظ الباقة');
    } finally {
      setSavingPlan(false);
    }
  };

  const handleConfirmApprove = async () => {
    if (!confirmApproveOrder) return;
    setActionBusy(true);
    try {
      const res = await adminApproveSubscriptionOrder(confirmApproveOrder.id);
      setOrders((prev) => prev.map((o) => (o.id === res.order.id ? res.order : o)));
      onSubsChange((prev) => {
        const exists = prev.some((s) => s.uid === res.subscription.uid);
        return exists
          ? prev.map((s) => (s.uid === res.subscription.uid ? res.subscription : s))
          : [res.subscription, ...prev];
      });
      setConfirmApproveOrder(null);
      showMsg(`تم تفعيل الاشتراك لغاية ${res.endDateStr}`);
      const logs = await adminFetchSubscriptionAuditLogs().catch(() => []);
      setAuditLogs(logs);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر تفعيل الطلب');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectOrderTarget || rejectReason.trim().length < 2) {
      showMsg('اكتب سبب الرفض');
      return;
    }
    setActionBusy(true);
    try {
      const updated = await adminRejectSubscriptionOrder(rejectOrderTarget.id, rejectReason.trim());
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setRejectOrderTarget(null);
      setRejectReason('');
      showMsg('تم رفض الطلب وإرسال السبب للمشترك');
      const logs = await adminFetchSubscriptionAuditLogs().catch(() => []);
      setAuditLogs(logs);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر رفض الطلب');
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmCorrection = async () => {
    if (!correctionOrderTarget || correctionNote.trim().length < 2) {
      showMsg('اكتب ملاحظة التصحيح');
      return;
    }
    setActionBusy(true);
    try {
      const updated = await adminRequestOrderCorrection(
        correctionOrderTarget.id,
        correctionNote.trim()
      );
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setCorrectionOrderTarget(null);
      setCorrectionNote('');
      showMsg('تم إرسال طلب التصحيح للمشترك');
      const logs = await adminFetchSubscriptionAuditLogs().catch(() => []);
      setAuditLogs(logs);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر إرسال طلب التصحيح');
    } finally {
      setActionBusy(false);
    }
  };

  const filteredOrders = orders.filter((o) =>
    statusFilter === 'all' ? true : o.status === statusFilter
  );
  const pendingCount = orders.filter((o) => o.status === 'pending_review').length;

  return (
    <div className="space-y-3.5" dir="rtl">
      {/* Pinned Admin Verification Warning */}
      <div className="rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-950/35 p-3.5 flex items-center justify-between gap-2.5 text-amber-950 dark:text-amber-100 sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          <span className="text-xs font-extrabold leading-relaxed">
            تأكد من وصول المبلغ في تطبيق سوبر كي قبل التفعيل
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <IconActionButton
            icon={runningReminders ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
            label="تشغيل فحص الانتهاء والتذكيرات"
            disabled={runningReminders}
            onClick={async () => {
              setRunningReminders(true);
              try {
                const stats = await adminRunSubscriptionReminders();
                showMsg(`فحص ${stats.scanned} اشتراك · تذكير: ${stats.reminded3dCount} · منتهي: ${stats.expiredCount}`);
              } catch (err) {
                showMsg(err instanceof Error ? err.message : 'تعذر تشغيل التذكيرات');
              } finally {
                setRunningReminders(false);
              }
            }}
          />
          <IconActionButton
            icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
            label="تحديث الطلبات"
            onClick={() => void loadAll()}
          />
        </div>
      </div>

      {/* Orders Filter Row (Icon-Only Buttons with Badges) */}
      <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
            طلبات الاشتراك ({filteredOrders.length})
          </h3>
          <div className="flex items-center gap-1.5">
            <IconActionButton
              icon={<Clock className="w-4 h-4" />}
              label="قيد المراجعة"
              active={statusFilter === 'pending_review'}
              badge={pendingCount}
              onClick={() => setStatusFilter('pending_review')}
            />
            <IconActionButton
              icon={<RotateCcw className="w-4 h-4" />}
              label="مطلوب تصحيح"
              active={statusFilter === 'correction_needed'}
              onClick={() => setStatusFilter('correction_needed')}
            />
            <IconActionButton
              icon={<CheckCircle2 className="w-4 h-4" />}
              label="مفعّل"
              active={statusFilter === 'approved'}
              onClick={() => setStatusFilter('approved')}
            />
            <IconActionButton
              icon={<XCircle className="w-4 h-4" />}
              label="مرفوض"
              active={statusFilter === 'rejected'}
              onClick={() => setStatusFilter('rejected')}
            />
            <IconActionButton
              icon={<Sparkles className="w-4 h-4" />}
              label="كل الطلبات"
              active={statusFilter === 'all'}
              onClick={() => setStatusFilter('all')}
            />
          </div>
        </div>

        {loading && orders.length === 0 ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>جاري التحميل...</span>
          </div>
        ) : filteredOrders.length === 0 ? (
          <p className="text-center text-xs font-bold text-slate-500 py-6">
            ماكو طلبات بهذي الحالة حالياً
          </p>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((ord) => {
              const receiptUrl = receiptsMap[ord.id];
              const isLoadingImg = Boolean(loadingReceiptIds[ord.id]);
              return (
                <div
                  key={ord.id}
                  className="rounded-2xl border border-slate-200 dark:border-[#26262b] bg-slate-50/70 dark:bg-[#0a0a0d] p-3.5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                        <span>{ord.displayName}</span>
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300">
                          {ord.role === 'company' ? 'شركة' : 'كهربائي'}
                        </span>
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200">
                          {formatOrderStatusAr(ord.status)}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        {ord.planNameAr} · <span className="font-mono-tech text-amber-600 dark:text-amber-400">{ord.amountIqd.toLocaleString()} د.ع</span> ({ord.durationDays} يوم)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 pt-0.5">
                        <div>
                          رقم الطلب: <span dir="ltr" className="font-mono-tech text-slate-900 dark:text-white">{ord.orderNumber}</span>
                        </div>
                        <div>
                          رقم العملية: <span dir="ltr" className="font-mono-tech text-emerald-700 dark:text-emerald-300">{ord.transactionRef || '—'}</span>
                        </div>
                        <div>تاريخ الإرسال: {formatDateTimeAr(ord.submittedAt || ord.createdAt)}</div>
                        {ord.reviewedByEmail && (
                          <div dir="ltr" className="truncate">مراجع: {ord.reviewedByEmail}</div>
                        )}
                      </div>
                      {ord.rejectionReason && (
                        <div className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
                          سبب الرفض: {ord.rejectionReason}
                        </div>
                      )}
                      {ord.correctionNote && (
                        <div className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
                          طلب تصحيح: {ord.correctionNote}
                        </div>
                      )}
                    </div>

                    {/* Icon-only Admin Actions */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {ord.status !== 'approved' && (
                        <>
                          <IconActionButton
                            icon={<Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
                            label="تفعيل الاشتراك"
                            variant="save"
                            size="lg"
                            onClick={() => setConfirmApproveOrder(ord)}
                          />
                          <IconActionButton
                            icon={<RotateCcw className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
                            label="طلب تصحيح"
                            size="lg"
                            onClick={() => {
                              setCorrectionOrderTarget(ord);
                              setCorrectionNote(ord.correctionNote || '');
                            }}
                          />
                          <IconActionButton
                            icon={<X className="w-5 h-5 text-rose-600 dark:text-rose-400" />}
                            label="رفض الطلب"
                            variant="delete"
                            size="lg"
                            onClick={() => {
                              setRejectOrderTarget(ord);
                              setRejectReason(ord.rejectionReason || '');
                            }}
                          />
                        </>
                      )}
                    </div>
                  </div>

                  {/* Large Zoomable Receipt Image */}
                  {ord.hasReceipt && (
                    <div className="rounded-xl overflow-hidden border border-slate-300 dark:border-zinc-700 bg-slate-950/90">
                      {receiptUrl ? (
                        <div
                          className="relative cursor-zoom-in"
                          onClick={() =>
                            setZoomedImg({
                              url: receiptUrl,
                              title: `وصل ${ord.orderNumber} — ${ord.displayName}`,
                            })
                          }
                        >
                          <img
                            src={receiptUrl}
                            alt={`وصل ${ord.orderNumber}`}
                            className="w-full max-h-72 object-contain"
                          />
                          <div className="absolute bottom-2 left-2">
                            <IconActionButton
                              icon={<ZoomIn className="w-4 h-4" />}
                              label="تكبير صورة الوصل"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setZoomedImg({
                                  url: receiptUrl,
                                  title: `وصل ${ord.orderNumber} — ${ord.displayName}`,
                                });
                              }}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 flex items-center justify-between gap-2 text-xs font-bold text-slate-300">
                          <span>{isLoadingImg ? 'جاري تحميل صورة الوصل...' : 'اضغط لفتح صورة الوصل بحجم كبير'}</span>
                          <IconActionButton
                            icon={isLoadingImg ? <Loader2 className="w-4 h-4 animate-spin" /> : <ZoomIn className="w-4 h-4" />}
                            label="عرض وتكبير الوصل"
                            onClick={() => void ensureReceiptLoaded(ord)}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Merchant SuperKey QR Settings */}
      <div className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-display text-sm font-extrabold text-slate-900 dark:text-white">
            <QrCode className="w-4 h-4 text-amber-500" />
            <span>حساب التاجر وQR سوبر كي</span>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              ref={qrFileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                void handleUploadQrFile(file);
              }}
            />
            <IconActionButton
              icon={uploadingQr ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
              label="رفع صورة QR حساب سوبر كي"
              onClick={() => qrFileInputRef.current?.click()}
            />
            <IconActionButton
              icon={savingQr ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              label="حفظ إعدادات التاجر والـ QR"
              variant="primary"
              disabled={savingQr}
              onClick={() => void handleSaveMerchantQr()}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-3 items-start">
          <div className="w-full sm:w-[120px] h-[120px] rounded-2xl border border-slate-200 dark:border-zinc-700 bg-white flex items-center justify-center overflow-hidden p-1.5">
            {merchantSettings.merchantQrDataUrl ? (
              <img
                src={merchantSettings.merchantQrDataUrl}
                alt="QR التاجر"
                className="w-full h-full object-contain cursor-zoom-in"
                onClick={() =>
                  setZoomedImg({
                    url: merchantSettings.merchantQrDataUrl,
                    title: 'QR حساب التاجر (سوبر كي)',
                  })
                }
              />
            ) : (
              <QrCode className="w-8 h-8 text-slate-400" />
            )}
          </div>
          <div className="space-y-2">
            <input
              type="text"
              value={merchantSettings.merchantName}
              onChange={(e) =>
                setMerchantSettings((prev) => ({ ...prev, merchantName: e.target.value }))
              }
              placeholder="اسم حساب التاجر في سوبر كي"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0a0a0d] border border-slate-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={merchantSettings.merchantNoteAr}
              onChange={(e) =>
                setMerchantSettings((prev) => ({ ...prev, merchantNoteAr: e.target.value }))
              }
              placeholder="ملاحظة اختيارية للمشتركين (مثال: اكتب رقم الطلب بالملاحظة)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0a0a0d] border border-slate-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white"
            />
          </div>
        </div>
      </div>

      {/* Editable Subscription Plans (subscriptionPlans) */}
      <div className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
            باقات الاشتراك
          </h3>
          <IconActionButton
            icon={<Plus className="w-4 h-4" />}
            label="إضافة باقة جديدة"
            variant="primary"
            onClick={() =>
              setEditingPlan({
                id: '',
                nameAr: '',
                targetRole: 'electrician',
                priceIqd: '2000',
                durationDays: '30',
                featuresText: '',
                active: true,
              })
            }
          />
        </div>

        <div className="space-y-2">
          {plans.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-slate-200 dark:border-[#26262b] bg-slate-50/70 dark:bg-[#0a0a0d] p-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {p.nameAr}
                  {!p.active && <span className="text-rose-500 mr-1.5">(متوقفة)</span>}
                </div>
                <div className="text-[11px] font-bold text-slate-500">
                  {p.targetRole === 'company' ? 'شركة' : 'كهربائي'} · {p.priceIqd.toLocaleString()} د.ع · {p.durationDays} يوم
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <IconActionButton
                  icon={<Edit3 className="w-4 h-4" />}
                  label="تعديل الباقة"
                  size="sm"
                  onClick={() =>
                    setEditingPlan({
                      id: p.id,
                      nameAr: p.nameAr,
                      targetRole: p.targetRole,
                      priceIqd: String(p.priceIqd),
                      durationDays: String(p.durationDays),
                      featuresText: (p.featuresAr || []).join('\n'),
                      active: p.active !== false,
                    })
                  }
                />
                <IconActionButton
                  icon={<Trash2 className="w-4 h-4" />}
                  label="حذف الباقة"
                  variant="delete"
                  size="sm"
                  onClick={async () => {
                    try {
                      await adminDeleteSubscriptionPlan(p.id);
                      setPlans((prev) => prev.filter((x) => x.id !== p.id));
                      showMsg('انحذفت الباقة');
                    } catch (err) {
                      showMsg(err instanceof Error ? err.message : 'تعذر حذف الباقة');
                    }
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {editingPlan && (
          <div className="rounded-2xl border border-blue-300 dark:border-blue-500/40 bg-blue-50/50 dark:bg-[#0a0a0d] p-3 space-y-2">
            <input
              type="text"
              value={editingPlan.nameAr}
              onChange={(e) => setEditingPlan({ ...editingPlan, nameAr: e.target.value })}
              placeholder="اسم الباقة"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={editingPlan.targetRole}
                onChange={(e) =>
                  setEditingPlan({
                    ...editingPlan,
                    targetRole: e.target.value === 'company' ? 'company' : 'electrician',
                  })
                }
                className="px-2 py-2 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="electrician">كهربائي</option>
                <option value="company">شركة</option>
              </select>
              <InlineCalcInput
                min={0}
                value={editingPlan.priceIqd}
                onChangeValue={(v) => setEditingPlan({ ...editingPlan, priceIqd: v })}
                inputClassName="rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] pr-2 py-2 text-xs font-mono-tech font-extrabold text-slate-900 dark:text-white"
              />
              <InlineCalcInput
                min={1}
                value={editingPlan.durationDays}
                onChangeValue={(v) => setEditingPlan({ ...editingPlan, durationDays: v })}
                inputClassName="rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] pr-2 py-2 text-xs font-mono-tech font-extrabold text-slate-900 dark:text-white"
              />
            </div>
            <textarea
              rows={2}
              value={editingPlan.featuresText}
              onChange={(e) => setEditingPlan({ ...editingPlan, featuresText: e.target.value })}
              placeholder="المميزات (سطر لكل ميزة)"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] text-xs font-semibold text-slate-900 dark:text-white resize-none"
            />
            <div className="flex items-center justify-between">
              <button
                type="button"
                role="switch"
                aria-checked={editingPlan.active}
                aria-label="تفعيل الباقة"
                onClick={() => setEditingPlan({ ...editingPlan, active: !editingPlan.active })}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer flex items-center ${
                  editingPlan.active ? 'bg-emerald-600 justify-end' : 'bg-slate-300 dark:bg-zinc-700 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs" />
              </button>
              <div className="flex items-center gap-1.5">
                <IconActionButton
                  icon={<X className="w-4 h-4" />}
                  label="إلغاء"
                  onClick={() => setEditingPlan(null)}
                />
                <IconActionButton
                  icon={savingPlan ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  label="حفظ الباقة"
                  variant="primary"
                  disabled={savingPlan}
                  onClick={() => void handleSavePlan()}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Challenge Top-3 Reward Grants */}
      {leaderboard.length > 0 && (
        <div className="bg-white dark:bg-[#121215] border border-amber-300/70 dark:border-amber-500/30 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 font-display text-sm font-extrabold text-slate-900 dark:text-white">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>جوائز أوائل تحدي الأسطى</span>
          </div>
          <div className="space-y-1.5">
            {leaderboard.slice(0, 3).map((entry, idx) => {
              const months = idx === 0 ? 2 : 1;
              return (
                <div
                  key={entry.uid}
                  className="flex items-center justify-between gap-2 rounded-xl bg-amber-50/70 dark:bg-[#0a0a0d] border border-amber-200/70 dark:border-[#26262b] p-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      #{idx + 1} · {entry.displayName} ({entry.points} نقطة)
                    </div>
                    <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      المكافأة: {months === 2 ? 'شهرين مجاناً' : 'شهر واحد مجاناً'}
                    </div>
                  </div>
                  <IconActionButton
                    icon={<Sparkles className="w-4 h-4 text-amber-500" />}
                    label={`منح ${months === 2 ? 'شهرين' : 'شهر'} مجاناً`}
                    variant="primary"
                    onClick={async () => {
                      try {
                        const updated = await adminUpdateUserSubscription({
                          uid: entry.uid,
                          action: 'grant_months',
                          months,
                        });
                        onSubsChange((prev) =>
                          prev.some((x) => x.uid === entry.uid)
                            ? prev.map((x) => (x.uid === entry.uid ? updated : x))
                            : [updated, ...prev]
                        );
                        showMsg(`تم منح ${entry.displayName} ${months === 2 ? 'شهرين' : 'شهر'} مجاناً`);
                      } catch (err) {
                        showMsg(err instanceof Error ? err.message : 'تعذر منح الجائزة');
                      }
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Existing Subscribers List */}
      <div className="bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2">
        <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
          المشتركين ({subs.length})
        </h3>
        {subs.length === 0 ? (
          <p className="text-center text-xs font-bold text-slate-500 py-4">
            ماكو اشتراكات مسجلة حالياً
          </p>
        ) : (
          <div className="space-y-2">
            {subs.map((s) => (
              <div
                key={s.uid}
                className="rounded-xl border border-amber-200/70 dark:border-amber-500/20 bg-slate-50/60 dark:bg-[#0a0a0d] p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {s.displayName || s.email}
                  </div>
                  <div className="text-[10px] font-mono-tech text-slate-500 truncate" dir="ltr">
                    {s.role} · {s.status} · {s.expiresAt ? formatDateTimeAr(s.expiresAt) : '—'}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <IconActionButton
                    icon={<Check className="w-4 h-4 text-emerald-500" />}
                    label="تمديد 30 يوم"
                    size="sm"
                    onClick={async () => {
                      try {
                        const updated = await adminUpdateUserSubscription({
                          uid: s.uid,
                          action: 'activate_30d',
                          planId: s.role === 'company' ? 'company_monthly' : 'electrician_pro',
                        });
                        onSubsChange((prev) => prev.map((x) => (x.uid === s.uid ? updated : x)));
                        showMsg('تم التفعيل 30 يوم');
                      } catch (err) {
                        showMsg(err instanceof Error ? err.message : 'تعذر التفعيل');
                      }
                    }}
                  />
                  <IconActionButton
                    icon={<X className="w-4 h-4 text-rose-500" />}
                    label="إيقاف الاشتراك"
                    variant="delete"
                    size="sm"
                    onClick={async () => {
                      try {
                        const updated = await adminUpdateUserSubscription({
                          uid: s.uid,
                          action: 'expire',
                        });
                        onSubsChange((prev) => prev.map((x) => (x.uid === s.uid ? updated : x)));
                        showMsg('تم إيقاف الاشتراك وإخفاء الظهور');
                      } catch (err) {
                        showMsg(err instanceof Error ? err.message : 'تعذر الإيقاف');
                      }
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Log */}
      <div className="bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2">
        <div className="flex items-center gap-1.5 font-display text-sm font-extrabold text-slate-900 dark:text-white">
          <History className="w-4 h-4 text-cyan-500" />
          <span>سجل التدقيق ({auditLogs.length})</span>
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-center text-xs font-bold text-slate-500 py-4">لا توجد إجراءات مسجلة بعد</p>
        ) : (
          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl bg-slate-50 dark:bg-[#0a0a0d] border border-slate-100 dark:border-[#26262b] px-3 py-2 text-[11px] flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {log.action}
                    {log.orderNumber ? ` (${log.orderNumber})` : ''}
                  </div>
                  {log.note && <div className="text-slate-600 dark:text-slate-300">{log.note}</div>}
                  <div dir="ltr" className="text-[10px] text-slate-400 truncate">
                    {log.actorEmail}
                  </div>
                </div>
                <span className="text-[10px] text-slate-400 shrink-0">
                  {formatDateTimeAr(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirm Approve Dialog */}
      {confirmApproveOrder && (
        <div className="fixed inset-0 z-[95] bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#121215] border border-emerald-400/60 p-4 space-y-3 shadow-2xl">
            <h4 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              تأكيد تفعيل الاشتراك ({confirmApproveOrder.orderNumber})
            </h4>
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300 leading-relaxed">
              المشترك: <strong>{confirmApproveOrder.displayName}</strong> · الباقة: {confirmApproveOrder.planNameAr} ({confirmApproveOrder.amountIqd.toLocaleString()} د.ع / {confirmApproveOrder.durationDays} يوم).
              <br />
              تأكدت من وصول المبلغ بتطبيق سوبر كي؟
            </p>
            <div className="flex items-center justify-end gap-2">
              <IconActionButton
                icon={<X className="w-5 h-5" />}
                label="إلغاء"
                size="lg"
                onClick={() => setConfirmApproveOrder(null)}
              />
              <IconActionButton
                icon={actionBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-5 h-5 text-emerald-500" />}
                label="نعم، فعّل الاشتراك"
                variant="save"
                size="lg"
                disabled={actionBusy}
                onClick={() => void handleConfirmApprove()}
              />
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Dialog */}
      {rejectOrderTarget && (
        <div className="fixed inset-0 z-[95] bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#121215] border border-rose-400/60 p-4 space-y-3 shadow-2xl">
            <h4 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              رفض الطلب ({rejectOrderTarget.orderNumber})
            </h4>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="اكتب سبب الرفض (مثال: المبلغ مو مطابق أو الوصل غير واضح)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0a0a0d] border border-slate-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white resize-none"
            />
            <div className="flex items-center justify-end gap-2">
              <IconActionButton
                icon={<X className="w-5 h-5" />}
                label="إلغاء"
                size="lg"
                onClick={() => setRejectOrderTarget(null)}
              />
              <IconActionButton
                icon={actionBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <XCircle className="w-5 h-5 text-rose-500" />}
                label="تأكيد الرفض وإشعار المشترك"
                variant="delete"
                size="lg"
                disabled={actionBusy || rejectReason.trim().length < 2}
                onClick={() => void handleConfirmReject()}
              />
            </div>
          </div>
        </div>
      )}

      {/* Correction Note Dialog */}
      {correctionOrderTarget && (
        <div className="fixed inset-0 z-[95] bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#121215] border border-blue-400/60 p-4 space-y-3 shadow-2xl">
            <h4 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              طلب تصحيح ({correctionOrderTarget.orderNumber})
            </h4>
            <textarea
              rows={3}
              value={correctionNote}
              onChange={(e) => setCorrectionNote(e.target.value)}
              placeholder="اكتب شنو يحتاج يعدّل المشترك (صورة أوضح / رقم العملية الصحيح)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0a0a0d] border border-slate-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white resize-none"
            />
            <div className="flex items-center justify-end gap-2">
              <IconActionButton
                icon={<X className="w-5 h-5" />}
                label="إلغاء"
                size="lg"
                onClick={() => setCorrectionOrderTarget(null)}
              />
              <IconActionButton
                icon={actionBusy ? <Loader2 className="w-5 h-5 animate-spin" /> : <RotateCcw className="w-5 h-5 text-blue-500" />}
                label="إرسال طلب التصحيح"
                variant="primary"
                size="lg"
                disabled={actionBusy || correctionNote.trim().length < 2}
                onClick={() => void handleConfirmCorrection()}
              />
            </div>
          </div>
        </div>
      )}

      {/* Receipt Lightbox */}
      {zoomedImg && (
        <div
          className="fixed inset-0 z-[105] bg-black/92 flex items-center justify-center p-4"
          onClick={() => setZoomedImg(null)}
        >
          <div className="w-full max-w-3xl space-y-2" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2 text-white">
              <span className="text-xs font-extrabold truncate">{zoomedImg.title}</span>
              <IconActionButton
                icon={<X className="w-5 h-5" />}
                label="إغلاق الصورة"
                onClick={() => setZoomedImg(null)}
              />
            </div>
            <img
              src={zoomedImg.url}
              alt={zoomedImg.title}
              className="w-full max-h-[82svh] object-contain rounded-2xl bg-black border border-white/15"
            />
          </div>
        </div>
      )}
    </div>
  );
};
