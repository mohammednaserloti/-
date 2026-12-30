import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  DollarSign,
  Flag,
  Loader2,
  MessageCircle,
  Send,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  ContentReport,
  DEFAULT_SUBSCRIPTION_PRICING,
  ElectricianProfile,
  FaultSubmission,
  IRAQI_GOVERNORATES,
  SubscriptionRecord,
} from '../types/roles';
import {
  adminSaveSubscriptionPricingConfig,
  adminUpdateElectricianFlags,
  type ChallengeLeaderboardEntry,
  deleteSupportMessage,
  getSubscriptionPricingConfig,
  listAllFaultSubmissionsForAdmin,
  listChallengeLeaderboard,
  listContentReportsForAdmin,
  listElectricianProfiles,
  listSupportMessagesForAdmin,
  markSupportMessageRead,
  type SupportMessageItem,
  updateContentReportStatus,
  updateFaultSubmissionStatus,
} from '../services/firestoreMarketplace';
import { InlineCalcInput } from './InlineCalcInput';
import {
  adminFetchAllSubscriptions,
  adminSaveServerSubscriptionPricing,
  adminUpdateUserSubscription,
} from '../services/paymentService';
import {
  type BroadcastLogItem,
  type BroadcastPreviewResponse,
  type BroadcastQuota,
  type BroadcastTargetType,
  fetchAdminNotificationLogs,
  previewAdminBroadcast,
  sendAdminBroadcast,
} from '../services/pushNotifications';
import { IconActionButton } from './IconActionButton';

type AdminTab = 'faults' | 'reports' | 'messages' | 'electricians' | 'subscriptions' | 'notifications';

const TARGET_OPTIONS: ReadonlyArray<{ id: BroadcastTargetType; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'electrician', label: 'كهربائيون' },
  { id: 'company', label: 'شركات' },
  { id: 'homeowner', label: 'أصحاب بيوت' },
  { id: 'governorate', label: 'محافظة معينة' },
];

function formatLogDate(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  try {
    return new Intl.DateTimeFormat('ar-IQ', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString('ar');
  }
}

export const AdminWorkspace: React.FC = () => {
  const [tab, setTab] = useState<AdminTab>('faults');
  const [loading, setLoading] = useState(true);
  const [faults, setFaults] = useState<FaultSubmission[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [messages, setMessages] = useState<SupportMessageItem[]>([]);
  const [electricians, setElectricians] = useState<ElectricianProfile[]>([]);
  const [leaderboard, setLeaderboard] = useState<ChallengeLeaderboardEntry[]>([]);
  const [subs, setSubs] = useState<SubscriptionRecord[]>([]);
  const [priceElec, setPriceElec] = useState(String(DEFAULT_SUBSCRIPTION_PRICING.electrician_pro));
  const [priceComp, setPriceComp] = useState(String(DEFAULT_SUBSCRIPTION_PRICING.company_monthly));
  const [savingPrices, setSavingPrices] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Admin broadcast notification state
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifTarget, setNotifTarget] = useState<BroadcastTargetType>('all');
  const [notifGov, setNotifGov] = useState<string>(IRAQI_GOVERNORATES[0]);
  const [notifLogs, setNotifLogs] = useState<BroadcastLogItem[]>([]);
  const [notifQuota, setNotifQuota] = useState<BroadcastQuota | null>(null);
  const [notifLogsLoading, setNotifLogsLoading] = useState(false);
  const [notifLogsLoaded, setNotifLogsLoaded] = useState(false);
  const [notifError, setNotifError] = useState<string | null>(null);
  const [notifSuccess, setNotifSuccess] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmPreview, setConfirmPreview] = useState<BroadcastPreviewResponse | null>(null);

  const showMsg = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2500);
  };

  const loadNotifLogs = async () => {
    setNotifLogsLoading(true);
    setNotifError(null);
    try {
      const res = await fetchAdminNotificationLogs();
      setNotifLogs(res.items);
      if (res.quota) setNotifQuota(res.quota);
      if (res.error) setNotifError(res.error);
      setNotifLogsLoaded(true);
    } finally {
      setNotifLogsLoading(false);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [fList, rList, mList, eList, sList, lbList, pricing] = await Promise.all([
        listAllFaultSubmissionsForAdmin().catch(() => []),
        listContentReportsForAdmin().catch(() => []),
        listSupportMessagesForAdmin().catch(() => []),
        listElectricianProfiles(80).catch(() => []),
        adminFetchAllSubscriptions().catch(() => []),
        listChallengeLeaderboard(20).catch(() => []),
        getSubscriptionPricingConfig().catch(() => DEFAULT_SUBSCRIPTION_PRICING),
      ]);
      setFaults(fList);
      setReports(rList);
      setMessages(mList);
      setElectricians(eList);
      setSubs(sList);
      setLeaderboard(lbList);
      setPriceElec(String(pricing.electrician_pro));
      setPriceComp(String(pricing.company_monthly));
    } finally {
      setLoading(false);
    }
    if (tab === 'notifications') {
      void loadNotifLogs();
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (tab === 'notifications' && !notifLogsLoaded && !notifLogsLoading) {
      void loadNotifLogs();
    }
  }, [tab, notifLogsLoaded, notifLogsLoading]);

  const handleOpenSendPreview = async () => {
    setNotifError(null);
    setNotifSuccess(null);
    const cleanTitle = notifTitle.trim();
    const cleanBody = notifBody.trim();
    if (cleanTitle.length < 2) {
      setNotifError('اكتب عنواناً واضحاً للإشعار (حرفين على الأقل).');
      return;
    }
    if (cleanBody.length < 2) {
      setNotifError('اكتب نص الإشعار قبل الإرسال.');
      return;
    }
    if (notifTarget === 'governorate' && !notifGov) {
      setNotifError('اختر المحافظة المستهدفة أولاً.');
      return;
    }
    setPreviewing(true);
    try {
      const res = await previewAdminBroadcast({
        targetType: notifTarget,
        governorate: notifTarget === 'governorate' ? notifGov : '',
      });
      if (!res.ok) {
        setNotifError(res.error);
        return;
      }
      setNotifQuota(res.data.quota);
      setConfirmPreview(res.data);
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirmSend = async () => {
    if (!confirmPreview) return;
    setSending(true);
    setNotifError(null);
    setNotifSuccess(null);
    try {
      const res = await sendAdminBroadcast({
        title: notifTitle.trim(),
        body: notifBody.trim(),
        targetType: confirmPreview.targetType,
        governorate: confirmPreview.governorate,
      });
      if (!res.ok) {
        if (res.quota) setNotifQuota(res.quota);
        setNotifError(res.error);
        setConfirmPreview(null);
        return;
      }
      setNotifQuota(res.quota);
      setNotifLogs((prev) => [res.log, ...prev].slice(0, 30));
      setNotifSuccess(res.message);
      setNotifTitle('');
      setNotifBody('');
      setConfirmPreview(null);
      showMsg('تم إرسال الإشعار بنجاح');
    } finally {
      setSending(false);
    }
  };

  const pendingFaultCount = faults.filter((f) => f.status === 'pending').length;
  const openReportCount = reports.filter((r) => r.status === 'open').length;
  const unreadMessageCount = messages.filter((m) => m.status === 'open').length;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="shrink-0 px-3 sm:px-4 pt-3 pb-2 bg-white/95 dark:bg-[#121215] border-b border-blue-200/70 dark:border-[#26262b]">
        <div className="max-w-3xl mx-auto space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>لوحة تحكم المشرف</span>
            </h2>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="text-xs font-bold text-blue-600 dark:text-blue-400 cursor-pointer"
            >
              تحديث
            </button>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto bg-slate-100 dark:bg-[#000000] p-1 rounded-xl text-[11px] font-extrabold no-scrollbar">
            {(
              [
                ['faults', `الأعطال (${pendingFaultCount})`],
                ['reports', `البلاغات (${openReportCount})`],
                ['messages', `الرسائل (${unreadMessageCount})`],
                ['electricians', 'التوثيق'],
                ['subscriptions', 'الاشتراكات'],
                ['notifications', 'إرسال إشعار'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex-1 shrink-0 whitespace-nowrap py-2 px-2.5 rounded-lg cursor-pointer transition-colors ${
                  tab === id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-[#121215]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5">
          <Check className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3 pb-24">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري التحميل...</span>
            </div>
          ) : tab === 'faults' ? (
            faults.length === 0 ? (
              <p className="text-center text-xs font-bold text-slate-500 py-8">
                لا توجد أعطال مقترحة حالياً
              </p>
            ) : (
              faults.map((f) => (
                <div
                  key={f.id}
                  className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                        {f.titleAr}
                      </div>
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {f.categoryAr} · مقترح من: {f.submittedByName}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-lg ${
                        f.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-700'
                          : f.status === 'rejected'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {f.status === 'approved'
                        ? 'منشور'
                        : f.status === 'rejected'
                        ? 'مرفوض'
                        : 'بانتظار الموافقة'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    <strong>الأعراض:</strong> {f.symptomsAr}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    <strong>الحل:</strong> {f.solutionAr}
                  </p>
                  {f.status === 'pending' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateFaultSubmissionStatus(f.id, 'approved');
                          setFaults((prev) =>
                            prev.map((x) => (x.id === f.id ? { ...x, status: 'approved' } : x))
                          );
                          showMsg('تم اعتماد العطل ونشره للجميع');
                        }}
                        className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>موافقة ونشر</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateFaultSubmissionStatus(f.id, 'rejected');
                          setFaults((prev) =>
                            prev.map((x) => (x.id === f.id ? { ...x, status: 'rejected' } : x))
                          );
                          showMsg('تم رفض العطل');
                        }}
                        className="flex-1 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>رفض</span>
                      </button>
                    </div>
                  )}
                </div>
              ))
            )
          ) : tab === 'reports' ? (
            reports.length === 0 ? (
              <p className="text-center text-xs font-bold text-slate-500 py-8">
                لا توجد بلاغات حالياً
              </p>
            ) : (
              reports.map((r) => (
                <div
                  key={r.id}
                  className="bg-white dark:bg-[#121215] border border-rose-100 dark:border-rose-500/20 rounded-2xl p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Flag className="w-4 h-4 text-rose-500" />
                      <span>{r.targetTitle}</span>
                    </div>
                    <span className="text-[10px] font-bold text-slate-500">{r.status}</span>
                  </div>
                  <div className="text-xs font-bold text-rose-600 dark:text-rose-400">
                    {r.reason}
                  </div>
                  {r.details && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">{r.details}</p>
                  )}
                  {r.status === 'open' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateContentReportStatus(r.id, 'resolved');
                          setReports((prev) =>
                            prev.map((x) => (x.id === r.id ? { ...x, status: 'resolved' } : x))
                          );
                          showMsg('تم إغلاق البلاغ كمعالج');
                        }}
                        className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                      >
                        تمت المعالجة
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateContentReportStatus(r.id, 'dismissed');
                          setReports((prev) =>
                            prev.map((x) => (x.id === r.id ? { ...x, status: 'dismissed' } : x))
                          );
                          showMsg('تم تجاهل البلاغ');
                        }}
                        className="flex-1 py-2 rounded-xl bg-slate-200 dark:bg-[#000000] text-slate-700 dark:text-slate-300 text-xs font-extrabold cursor-pointer"
                      >
                        تجاهل
                      </button>
                    </div>
                  )}
                </div>
              ))
            )
          ) : tab === 'electricians' ? (
            electricians.length === 0 ? (
              <p className="text-center text-xs font-bold text-slate-500 py-8">
                لا يوجد كهربائيين مسجلين بعد
              </p>
            ) : (
              electricians.map((p) => (
                <div
                  key={p.uid}
                  className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1 truncate">
                      <span>{p.displayName}</span>
                      {p.isVerified && <BadgeCheck className="w-4 h-4 text-blue-500 shrink-0" />}
                    </div>
                    <div className="text-[11px] font-bold text-slate-500">
                      {p.governorate} · {p.phone || 'بدون رقم منشور'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = !p.isVerified;
                      await adminUpdateElectricianFlags(p.uid, { isVerified: next });
                      setElectricians((prev) =>
                        prev.map((x) => (x.uid === p.uid ? { ...x, isVerified: next } : x))
                      );
                      showMsg(next ? 'تم منح شارة موثّق' : 'تم إلغاء شارة التوثيق');
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer shrink-0 ${
                      p.isVerified
                        ? 'bg-slate-200 dark:bg-[#000000] text-slate-700 dark:text-slate-300'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {p.isVerified ? 'إلغاء التوثيق' : 'منح موثّق'}
                  </button>
                </div>
              ))
            )
          ) : tab === 'subscriptions' ? (
            <div className="space-y-3">
              {/* Editable Subscription Pricing */}
              <div className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  <DollarSign className="w-4 h-4 text-emerald-500" />
                  <span>تعديل أسعار الاشتراك الشهري</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <span>سعر اشتراك الكهربائي (د.ع)</span>
                    <InlineCalcInput
                      min={0}
                      value={priceElec}
                      onChangeValue={setPriceElec}
                      inputClassName="rounded-xl bg-[#f4f8ff] dark:bg-[#000000] border border-blue-200 dark:border-[#26262b] pr-3 py-2 text-sm font-mono-tech font-extrabold text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="space-y-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <span>سعر اشتراك الشركات (د.ع)</span>
                    <InlineCalcInput
                      min={0}
                      value={priceComp}
                      onChangeValue={setPriceComp}
                      inputClassName="rounded-xl bg-[#f4f8ff] dark:bg-[#000000] border border-blue-200 dark:border-[#26262b] pr-3 py-2 text-sm font-mono-tech font-extrabold text-slate-900 dark:text-white"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={savingPrices}
                  onClick={async () => {
                    const elecVal = Math.max(0, Math.round(Number(priceElec) || 0));
                    const compVal = Math.max(0, Math.round(Number(priceComp) || 0));
                    setSavingPrices(true);
                    try {
                      await Promise.all([
                        adminSaveSubscriptionPricingConfig({
                          electrician_pro: elecVal,
                          company_monthly: compVal,
                        }),
                        adminSaveServerSubscriptionPricing({
                          electrician_pro: elecVal,
                          company_monthly: compVal,
                        }),
                      ]);
                      showMsg('تم تحديث أسعار الاشتراك بنجاح');
                    } catch (err) {
                      showMsg(err instanceof Error ? err.message : 'تعذر حفظ الأسعار');
                    } finally {
                      setSavingPrices(false);
                    }
                  }}
                  className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {savingPrices && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>حفظ الأسعار الجديدة</span>
                </button>
              </div>

              {/* Challenge Top-3 Reward Grants */}
              {leaderboard.length > 0 && (
                <div className="bg-white dark:bg-[#121215] border border-amber-300/70 dark:border-amber-500/30 rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 font-display text-sm font-extrabold text-slate-900 dark:text-white">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    <span>جوائز أوائل تحدي الأسطى (منح الاشتراك المجاني)</span>
                  </div>
                  <div className="space-y-1.5">
                    {leaderboard.slice(0, 3).map((entry, idx) => {
                      const months = idx === 0 ? 2 : 1;
                      return (
                        <div
                          key={entry.uid}
                          className="flex items-center justify-between gap-2 rounded-xl bg-amber-50/70 dark:bg-[#000000] border border-amber-200/70 dark:border-[#26262b] p-2.5"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              #{idx + 1} · {entry.displayName} ({entry.points} نقطة)
                            </div>
                            <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                              المكافأة: {months === 2 ? 'شهرين مجاناً' : 'شهر واحد مجاناً'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const updated = await adminUpdateUserSubscription({
                                  uid: entry.uid,
                                  action: 'grant_months',
                                  months,
                                });
                                await adminUpdateElectricianFlags(entry.uid, {
                                  subscriptionActive: true,
                                  subscriptionExpiresAt: updated.expiresAt,
                                }).catch(() => undefined);
                                showMsg(
                                  `تم منح ${entry.displayName} ${months === 2 ? 'شهرين' : 'شهراً'} مجاناً`
                                );
                              } catch (err) {
                                showMsg(err instanceof Error ? err.message : 'تعذر منح الجائزة');
                              }
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold cursor-pointer shrink-0"
                          >
                            منح {months === 2 ? 'شهرين' : 'شهر'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {subs.length === 0 ? (
                <p className="text-center text-xs font-bold text-slate-500 py-8">
                  لا توجد اشتراكات مسجلة بالسيرفر حالياً
                </p>
              ) : (
                subs.map((s) => (
                  <div
                    key={s.uid}
                    className="bg-white dark:bg-[#121215] border border-amber-200 dark:border-amber-500/25 rounded-2xl p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1">
                          <Sparkles className="w-4 h-4 text-amber-500" />
                          <span>{s.displayName || s.email}</span>
                        </div>
                        <div className="text-[11px] font-mono-tech text-slate-500" dir="ltr">
                          {s.email} · {s.role} · {s.status}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const updated = await adminUpdateUserSubscription({
                            uid: s.uid,
                            action: 'activate_30d',
                            planId: s.role === 'company' ? 'company_monthly' : 'electrician_pro',
                          });
                          setSubs((prev) => prev.map((x) => (x.uid === s.uid ? updated : x)));
                          await adminUpdateElectricianFlags(s.uid, {
                            subscriptionActive: true,
                            subscriptionExpiresAt: updated.expiresAt,
                          }).catch(() => undefined);
                          showMsg('تم تفعيل الاشتراك 30 يوم');
                        }}
                        className="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold cursor-pointer"
                      >
                        تفعيل 30 يوم
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const updated = await adminUpdateUserSubscription({
                            uid: s.uid,
                            action: 'expire',
                          });
                          setSubs((prev) => prev.map((x) => (x.uid === s.uid ? updated : x)));
                          await adminUpdateElectricianFlags(s.uid, {
                            subscriptionActive: false,
                            subscriptionExpiresAt: 0,
                          }).catch(() => undefined);
                          showMsg('تم إيقاف الاشتراك');
                        }}
                        className="flex-1 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold cursor-pointer"
                      >
                        إيقاف
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-4 space-y-3.5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-blue-600/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                      <Bell className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                        إرسال إشعار جماعي
                      </h3>
                      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        يُرسل فقط للمستخدمين الذين فعّلوا الإشعارات
                      </p>
                    </div>
                  </div>
                  {notifQuota && (
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                        notifQuota.remaining > 0
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30'
                          : 'bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        المتبقي هذه الساعة: {notifQuota.remaining} / {notifQuota.limit}
                      </span>
                    </span>
                  )}
                </div>

                {notifError && (
                  <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{notifError}</span>
                  </div>
                )}

                {notifSuccess && (
                  <div className="flex items-start gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{notifSuccess}</span>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="admin-notif-title"
                      className="text-xs font-extrabold text-slate-700 dark:text-slate-200"
                    >
                      عنوان الإشعار
                    </label>
                    <span className="text-[10px] font-mono-tech text-slate-400">
                      {notifTitle.length}/120
                    </span>
                  </div>
                  <input
                    id="admin-notif-title"
                    type="text"
                    maxLength={120}
                    value={notifTitle}
                    onChange={(e) => setNotifTitle(e.target.value)}
                    placeholder="مثال: تحديث جديد في تطبيق كهربجي"
                    className="w-full rounded-xl bg-[#f4f8ff] dark:bg-[#000000] border border-blue-200/80 dark:border-[#26262b] px-3 py-2.5 text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="admin-notif-body"
                      className="text-xs font-extrabold text-slate-700 dark:text-slate-200"
                    >
                      نص الإشعار
                    </label>
                    <span className="text-[10px] font-mono-tech text-slate-400">
                      {notifBody.length}/400
                    </span>
                  </div>
                  <textarea
                    id="admin-notif-body"
                    rows={3}
                    maxLength={400}
                    value={notifBody}
                    onChange={(e) => setNotifBody(e.target.value)}
                    placeholder="اكتب رسالة مختصرة وواضحة للمستخدمين..."
                    className="w-full rounded-xl bg-[#f4f8ff] dark:bg-[#000000] border border-blue-200/80 dark:border-[#26262b] px-3 py-2.5 text-sm font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <span className="block text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    الفئة المستهدفة
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {TARGET_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setNotifTarget(opt.id)}
                        className={`py-2 px-2.5 rounded-xl text-xs font-extrabold border transition-colors cursor-pointer ${
                          notifTarget === opt.id
                            ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                            : 'bg-[#f4f8ff] dark:bg-[#000000] text-slate-700 dark:text-slate-300 border-blue-200/70 dark:border-[#26262b] hover:bg-blue-50 dark:hover:bg-[#273040]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {notifTarget === 'governorate' && (
                    <select
                      aria-label="اختر المحافظة المستهدفة"
                      value={notifGov}
                      onChange={(e) => setNotifGov(e.target.value)}
                      className="w-full rounded-xl bg-[#f4f8ff] dark:bg-[#000000] border border-blue-200/80 dark:border-[#26262b] px-3 py-2.5 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    >
                      {IRAQI_GOVERNORATES.map((gov) => (
                        <option key={gov} value={gov}>
                          {gov}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-[#26262b]">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    ستظهر نافذة تأكيد بعدد المستلمين قبل الإرسال الفعلي
                  </span>
                  <IconActionButton
                    icon={
                      previewing ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Send className="w-5 h-5" />
                      )
                    }
                    label="إرسال الإشعار"
                    variant="primary"
                    size="lg"
                    disabled={
                      previewing ||
                      sending ||
                      notifTitle.trim().length < 2 ||
                      notifBody.trim().length < 2 ||
                      (notifQuota !== null && notifQuota.remaining <= 0)
                    }
                    onClick={() => void handleOpenSendPreview()}
                  />
                </div>
              </div>

              <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-display text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>سجل الإشعارات المرسلة</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => void loadNotifLogs()}
                    disabled={notifLogsLoading}
                    className="text-[11px] font-extrabold text-blue-600 dark:text-blue-400 cursor-pointer disabled:opacity-50"
                  >
                    {notifLogsLoading ? 'جاري التحديث...' : 'تحديث السجل'}
                  </button>
                </div>

                {notifLogsLoading && notifLogs.length === 0 ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري تحميل السجل...</span>
                  </div>
                ) : notifLogs.length === 0 ? (
                  <p className="text-center text-xs font-bold text-slate-500 dark:text-slate-400 py-6">
                    لا توجد إشعارات جماعية مرسلة بعد
                  </p>
                ) : (
                  <div className="space-y-2">
                    {notifLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl bg-[#f8fbff] dark:bg-[#000000] border border-blue-100 dark:border-[#26262b] p-3 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {log.title}
                            </div>
                            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">
                              {log.body}
                            </p>
                          </div>
                          <span className="shrink-0 text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300">
                            {log.targetLabelAr}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                              <Users className="w-3 h-3" />
                              {log.recipientUserCount} مستخدم ({log.sentCount} جهاز)
                            </span>
                            {log.removedInvalidCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                                <Trash2 className="w-3 h-3" />
                                حُذف {log.removedInvalidCount} غير صالح
                              </span>
                            )}
                          </div>
                          <span>{formatLogDate(log.createdAtMs)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'messages' && (
            <div className="space-y-2.5">
              {messages.length === 0 ? (
                <div className="bg-white dark:bg-[#121215] border border-dashed border-slate-200 dark:border-[#26262b] rounded-2xl p-8 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                  لا توجد رسائل تواصل من المستخدمين حالياً.
                </div>
              ) : (
                messages.map((msg) => {
                  const phoneDigits = (msg.senderPhone || '').replace(/\D/g, '');
                  const waReply = phoneDigits
                    ? phoneDigits.startsWith('0')
                      ? `964${phoneDigits.slice(1)}`
                      : phoneDigits.startsWith('964')
                      ? phoneDigits
                      : `964${phoneDigits}`
                    : '';
                  return (
                    <div
                      key={msg.id}
                      className={`bg-white dark:bg-[#121215] border rounded-2xl p-4 space-y-2.5 ${
                        msg.status === 'open'
                          ? 'border-emerald-400/70 dark:border-emerald-500/50'
                          : 'border-slate-200 dark:border-[#26262b]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                              {msg.subject}
                            </span>
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-lg ${
                                msg.status === 'open'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-slate-200 dark:bg-zinc-800 text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {msg.status === 'open' ? 'جديدة' : 'مقروءة'}
                            </span>
                          </div>
                          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-0.5">
                            {msg.senderName}
                            {msg.senderEmail ? ` · ${msg.senderEmail}` : ''}
                            {msg.senderPhone ? ` · ${msg.senderPhone}` : ''}
                          </div>
                        </div>
                        <span className="text-[10px] font-bold text-slate-400 shrink-0">
                          {formatLogDate(msg.createdAt)}
                        </span>
                      </div>

                      <p className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap bg-slate-50 dark:bg-[#000000] border border-slate-100 dark:border-[#26262b] rounded-xl p-3">
                        {msg.message}
                      </p>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {waReply && (
                          <a
                            href={`https://wa.me/${waReply}?text=${encodeURIComponent(
                              `مرحباً ${msg.senderName}، بخصوص رسالتك: ${msg.subject}`
                            )}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>رد واتساب</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            const nextStatus = msg.status === 'open' ? 'read' : 'open';
                            await markSupportMessageRead(msg.id, nextStatus);
                            setMessages((prev) =>
                              prev.map((m) => (m.id === msg.id ? { ...m, status: nextStatus } : m))
                            );
                            showMsg(nextStatus === 'read' ? 'تم تحديدها كمقروءة' : 'تمت إعادتها كجديدة');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{msg.status === 'open' ? 'تحديد كمقروءة' : 'تعليم كجديدة'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteSupportMessage(msg.id);
                            setMessages((prev) => prev.filter((m) => m.id !== msg.id));
                            showMsg('تم حذف الرسالة');
                          }}
                          aria-label="حذف الرسالة"
                          className="p-1.5 rounded-xl bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {confirmPreview && (
        <div
          className="fixed inset-0 z-[160] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-broadcast-title"
          onClick={() => {
            if (!sending) setConfirmPreview(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] shadow-2xl p-4 space-y-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="confirm-broadcast-title"
                    className="font-display text-sm font-extrabold text-slate-900 dark:text-white"
                  >
                    تأكيد إرسال الإشعار
                  </h3>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    الفئة: {confirmPreview.targetLabelAr}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="إغلاق"
                disabled={sending}
                onClick={() => setConfirmPreview(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#26262b] cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#f4f8ff] dark:bg-[#000000] border border-blue-100 dark:border-[#26262b] p-3 space-y-1">
              <div className="font-display text-xs font-extrabold text-slate-900 dark:text-white">
                {notifTitle.trim()}
              </div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                {notifBody.trim()}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/30 p-3 text-center">
                <div className="font-display text-xl font-black text-emerald-700 dark:text-emerald-300">
                  {confirmPreview.recipientUserCount}
                </div>
                <div className="text-[11px] font-extrabold text-emerald-800 dark:text-emerald-200">
                  عدد المستلمين (مفعّلين)
                </div>
              </div>
              <div className="rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200/80 dark:border-blue-500/30 p-3 text-center">
                <div className="font-display text-xl font-black text-blue-700 dark:text-blue-300">
                  {confirmPreview.tokenCount}
                </div>
                <div className="text-[11px] font-extrabold text-blue-800 dark:text-blue-200">
                  عدد الأجهزة المسجّلة
                </div>
              </div>
            </div>

            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 text-center">
              المتبقي من حد الإرسال هذه الساعة: {confirmPreview.quota.remaining} من{' '}
              {confirmPreview.quota.limit}
              {confirmPreview.matchedUserCount > confirmPreview.recipientUserCount && (
                <span>
                  {' '}
                  · ({confirmPreview.matchedUserCount - confirmPreview.recipientUserCount} غير
                  مفعّل لن يصله الإشعار)
                </span>
              )}
            </div>

            {confirmPreview.recipientUserCount === 0 && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-300 text-center">
                لا يوجد مستخدمون مفعّلون للإشعارات في هذه الفئة حالياً.
              </div>
            )}

            {confirmPreview.quota.remaining <= 0 && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300 text-center">
                وصلت للحد الأقصى بالساعة — حاول بعد {confirmPreview.quota.retryAfterMinutes} دقيقة.
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={
                  sending ||
                  confirmPreview.recipientUserCount === 0 ||
                  confirmPreview.quota.remaining <= 0
                }
                onClick={() => void handleConfirmSend()}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {sending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>جاري الإرسال...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>تأكيد الإرسال</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => setConfirmPreview(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-[#000000] text-slate-700 dark:text-slate-200 text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
