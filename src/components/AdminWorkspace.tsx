import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  Flag,
  Loader2,
  Shield,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  ContentReport,
  ElectricianProfile,
  FaultSubmission,
  SubscriptionRecord,
} from '../types/roles';
import {
  adminUpdateElectricianFlags,
  listAllFaultSubmissionsForAdmin,
  listContentReportsForAdmin,
  listElectricianProfiles,
  updateContentReportStatus,
  updateFaultSubmissionStatus,
} from '../services/firestoreMarketplace';
import {
  adminFetchAllSubscriptions,
  adminUpdateUserSubscription,
} from '../services/paymentService';

type AdminTab = 'faults' | 'reports' | 'electricians' | 'subscriptions';

export const AdminWorkspace: React.FC = () => {
  const [tab, setTab] = useState<AdminTab>('faults');
  const [loading, setLoading] = useState(true);
  const [faults, setFaults] = useState<FaultSubmission[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [electricians, setElectricians] = useState<ElectricianProfile[]>([]);
  const [subs, setSubs] = useState<SubscriptionRecord[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showMsg = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2500);
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [fList, rList, eList, sList] = await Promise.all([
        listAllFaultSubmissionsForAdmin().catch(() => []),
        listContentReportsForAdmin().catch(() => []),
        listElectricianProfiles(80).catch(() => []),
        adminFetchAllSubscriptions().catch(() => []),
      ]);
      setFaults(fList);
      setReports(rList);
      setElectricians(eList);
      setSubs(sList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const pendingFaultCount = faults.filter((f) => f.status === 'pending').length;
  const openReportCount = reports.filter((r) => r.status === 'open').length;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="shrink-0 px-3 sm:px-4 pt-3 pb-2 bg-white/95 dark:bg-[#222831] border-b border-blue-200/70 dark:border-[#303947]">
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
          <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-[#181c22] p-1 rounded-xl text-[11px] font-extrabold">
            {(
              [
                ['faults', `الأعطال (${pendingFaultCount})`],
                ['reports', `البلاغات (${openReportCount})`],
                ['electricians', 'التوثيق'],
                ['subscriptions', 'الاشتراكات'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-2 rounded-lg cursor-pointer truncate px-1 ${
                  tab === id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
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
                  className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-3.5 space-y-2"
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
                  className="bg-white dark:bg-[#222831] border border-rose-100 dark:border-rose-500/20 rounded-2xl p-3.5 space-y-2"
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
                        className="flex-1 py-2 rounded-xl bg-slate-200 dark:bg-[#181c22] text-slate-700 dark:text-slate-300 text-xs font-extrabold cursor-pointer"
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
                  className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-3 flex items-center justify-between gap-2"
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
                        ? 'bg-slate-200 dark:bg-[#181c22] text-slate-700 dark:text-slate-300'
                        : 'bg-blue-600 text-white'
                    }`}
                  >
                    {p.isVerified ? 'إلغاء التوثيق' : 'منح موثّق'}
                  </button>
                </div>
              ))
            )
          ) : subs.length === 0 ? (
            <p className="text-center text-xs font-bold text-slate-500 py-8">
              لا توجد اشتراكات مسجلة بالسيرفر حالياً
            </p>
          ) : (
            subs.map((s) => (
              <div
                key={s.uid}
                className="bg-white dark:bg-[#222831] border border-amber-200 dark:border-amber-500/25 rounded-2xl p-3 space-y-2"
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
      </div>
    </div>
  );
};
