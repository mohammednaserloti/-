import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Calculator, Check, CheckCircle2, Loader2, MapPin, Send, Wrench } from 'lucide-react';
import {
  getServiceRequestDaysLeft,
  IRAQI_GOVERNORATES,
  SERVICE_REQUEST_TTL_MS,
  ServiceRequest,
} from '../types/roles';
import {
  createServiceRequest,
  deleteServiceRequest,
  listMyServiceRequests,
} from '../services/firestoreMarketplace';
import { AppSelect } from './AppSelect';

interface HomeownerToolsWorkspaceProps {
  mode: 'cost_estimator' | 'request_electrician';
  authUser: User | null;
  defaultName: string;
  defaultPhone: string;
  defaultGovernorate: string;
  defaultPointPrice: number;
}

export const HomeownerToolsWorkspace: React.FC<HomeownerToolsWorkspaceProps> = ({
  mode,
  authUser,
  defaultName,
  defaultPhone,
  defaultGovernorate,
  defaultPointPrice,
}) => {
  // Cost Estimator state
  const [areaM2, setAreaM2] = useState(150);
  const [floors, setFloors] = useState(1);
  const [finishLevel, setFinishLevel] = useState<'eco' | 'mid' | 'lux'>('mid');
  const [pointPrice, setPointPrice] = useState(defaultPointPrice || 5000);

  // Request Electrician state
  const [reqName, setReqName] = useState(defaultName || authUser?.displayName || '');
  const [reqPhone, setReqPhone] = useState(defaultPhone || '');
  const [reqGov, setReqGov] = useState(defaultGovernorate || 'بغداد');
  const [reqTitle, setReqTitle] = useState('');
  const [reqDetails, setReqDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [myRequests, setMyRequests] = useState<ServiceRequest[]>([]);
  const [myReqLoading, setMyReqLoading] = useState(false);
  const [deletingReqId, setDeletingReqId] = useState<string | null>(null);

  useEffect(() => {
    if (mode !== 'request_electrician' || !authUser) {
      setMyRequests([]);
      return;
    }
    let cancelled = false;
    setMyReqLoading(true);
    listMyServiceRequests(authUser.uid)
      .then((list) => {
        if (!cancelled) setMyRequests(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setMyReqLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, authUser?.uid]);

  const estimate = useMemo(() => {
    const totalArea = Math.max(20, areaM2) * Math.max(1, floors);
    const ratePer100m2 =
      finishLevel === 'eco' ? 700000 : finishLevel === 'mid' ? 900000 : 1250000;
    const estPoints = Math.round(
      totalArea * (finishLevel === 'eco' ? 0.45 : finishLevel === 'mid' ? 0.6 : 0.78)
    );
    const totalCost = Math.round((totalArea / 100) * ratePer100m2);
    const laborCost = Math.min(totalCost, Math.round(estPoints * Math.max(0, pointPrice)));
    const materialsCost = Math.max(0, totalCost - laborCost);
    return {
      totalArea,
      ratePer100m2,
      estPoints,
      laborCost,
      materialsCost,
      totalCost,
    };
  }, [areaM2, floors, finishLevel, pointPrice]);

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      setMsg('سجّل دخولك بحساب Google أولاً حتى يوصل طلبك للكهربائيين.');
      return;
    }
    if (!reqTitle.trim() || !reqPhone.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const now = Date.now();
      const newReq: ServiceRequest = {
        id: `req_${now}`,
        fromUid: authUser.uid,
        fromName: reqName.trim() || 'صاحب منزل',
        fromPhone: reqPhone.trim(),
        targetType: 'open',
        governorate: reqGov,
        title: reqTitle.trim(),
        details: reqDetails.trim(),
        status: 'open',
        createdAt: now,
        expiresAt: now + SERVICE_REQUEST_TTL_MS,
      };
      await createServiceRequest(newReq);
      setMyRequests((prev) => [newReq, ...prev]);
      setReqTitle('');
      setReqDetails('');
      setMsg('تم إرسال طلبك بنجاح! ينحذف الطلب تلقائياً بعد أسبوعين أو من تضغط «مكتمل».');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'تعذر إرسال الطلب');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkCompleted = async (id: string) => {
    setDeletingReqId(id);
    setMsg(null);
    try {
      await deleteServiceRequest(id);
      setMyRequests((prev) => prev.filter((r) => r.id !== id));
      setMsg('تم تحديد الطلب كمكتمل وحذفه من قائمة الكهربائيين.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'تعذر حذف الطلب حالياً');
    } finally {
      setDeletingReqId(null);
    }
  };

  if (mode === 'request_electrician') {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-4 pb-24">
        <form
          onSubmit={handleSendRequest}
          className="max-w-lg mx-auto bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-3xl p-4 sm:p-5 shadow-xs space-y-3"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                طلب كهربائي لمنزلك
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                اكتب المشكلة أو الشغل المطلوب ومحافظتك حتى يتواصل وياك فني مختص.
              </p>
            </div>
          </div>

          {msg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-700/50 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
              <Check className="w-4 h-4 shrink-0" />
              <span>{msg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-bold">
            <label className="block text-slate-600 dark:text-slate-300">
              اسمك
              <input
                type="text"
                required
                value={reqName}
                onChange={(e) => setReqName(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white"
              />
            </label>
            <label className="block text-slate-600 dark:text-slate-300">
              رقم هاتفك
              <input
                type="tel"
                required
                value={reqPhone}
                onChange={(e) => setReqPhone(e.target.value)}
                placeholder="077..."
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-mono-tech"
              />
            </label>
          </div>

          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            المحافظة
            <div className="mt-1">
              <AppSelect
                value={reqGov}
                onChange={setReqGov}
                options={IRAQI_GOVERNORATES.map((g) => ({ value: g, label: g }))}
              />
            </div>
          </label>

          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            نوع الشغل المطلوب
            <input
              type="text"
              required
              value={reqTitle}
              onChange={(e) => setReqTitle(e.target.value)}
              placeholder="مثال: تصليح قاطع رئيسي / تأسيس شقة جديدة..."
              className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white"
            />
          </label>

          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            تفاصيل أكثر (المنطقة / الوقت المناسب)
            <textarea
              rows={3}
              value={reqDetails}
              onChange={(e) => setReqDetails(e.target.value)}
              placeholder="اكتب أي تفاصيل تساعد الكهربائي..."
              className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>إرسال الطلب للكهربائيين</span>
          </button>
        </form>

        {/* Homeowner's Sent Requests List */}
        {authUser && (
          <div className="max-w-lg mx-auto mt-4 space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                طلباتي المرسلة
              </h3>
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                اضغط «مكتمل» لحذف الطلب بعد إنجازه
              </span>
            </div>

            {myReqLoading ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري تحميل طلباتك...</span>
              </div>
            ) : myRequests.length === 0 ? (
              <div className="bg-white dark:bg-[#222831] border border-dashed border-slate-300 dark:border-[#303947] rounded-2xl p-5 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                ما عندك طلبات فعّالة حالياً.
              </div>
            ) : (
              myRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-3.5 shadow-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                        {req.title}
                      </div>
                      <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-blue-500 shrink-0" />
                          <span>{req.governorate}</span>
                        </span>
                        {req.fromPhone && (
                          <span className="font-mono-tech">• {req.fromPhone}</span>
                        )}
                        <span className="text-amber-600 dark:text-amber-400">
                          • ينحذف تلقائياً بعد {getServiceRequestDaysLeft(req)} يوم
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={deletingReqId === req.id}
                      onClick={() => void handleMarkCompleted(req.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {deletingReqId === req.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>مكتمل</span>
                    </button>
                  </div>
                  {req.details && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {req.details}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-4 pb-24">
      <div className="max-w-lg mx-auto space-y-4">
        <div className="bg-gradient-to-l from-indigo-600 to-blue-600 text-white rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Calculator className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold">
              حاسبة تقدير تكلفة كهربائيات البيت
            </h2>
            <p className="text-xs text-blue-100 mt-0.5">
              تقدير تقريبي لعدد النقاط وأجرة العمل والمواد حسب مساحة بيتك.
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-4 space-y-3 text-xs font-bold">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block text-slate-600 dark:text-slate-300">
              مساحة الطابق (م²)
              <input
                type="number"
                min={20}
                max={2000}
                value={areaM2}
                onChange={(e) => setAreaM2(Number(e.target.value) || 0)}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-mono-tech"
              />
            </label>
            <label className="block text-slate-600 dark:text-slate-300">
              عدد الطوابق
              <input
                type="number"
                min={1}
                max={6}
                value={floors}
                onChange={(e) => setFloors(Math.max(1, Number(e.target.value) || 1))}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-mono-tech"
              />
            </label>
          </div>

          <label className="block text-slate-600 dark:text-slate-300">
            سعر النقطة التقديري (د.ع)
            <input
              type="number"
              min={0}
              step={500}
              value={pointPrice}
              onChange={(e) => setPointPrice(Math.max(0, Number(e.target.value) || 0))}
              className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-mono-tech"
            />
          </label>

          <div>
            <div className="text-slate-600 dark:text-slate-300 mb-1">مستوى المواد (السعر لكل 100 م²)</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['eco', 'اقتصادي', '700 ألف'],
                  ['mid', 'متوسط', '900 ألف'],
                  ['lux', 'ممتاز', '1.25 مليون'],
                ] as const
              ).map(([id, label, sub]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFinishLevel(id)}
                  className={`py-2 px-1 rounded-xl border cursor-pointer flex flex-col items-center gap-0.5 ${
                    finishLevel === id
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#2f3744] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span>{label}</span>
                  <span className={`text-[10px] font-mono-tech ${finishLevel === id ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                    {sub}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#222831] border border-emerald-200 dark:border-emerald-500/35 rounded-2xl p-4 space-y-2.5">
          <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>السعر المعتمد لكل 100 م²</span>
            <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white">
              {estimate.ratePer100m2.toLocaleString()} د.ع
            </span>
          </div>
          <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>عدد النقاط التقديري ({estimate.totalArea} م²)</span>
            <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white">
              ~{estimate.estPoints} نقطة
            </span>
          </div>
          <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>أجرة العمل التقريبية</span>
            <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400">
              {estimate.laborCost.toLocaleString()} د.ع
            </span>
          </div>
          <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>تكلفة المواد التقريبية</span>
            <span className="font-mono-tech font-extrabold text-amber-600 dark:text-amber-400">
              {estimate.materialsCost.toLocaleString()} د.ع
            </span>
          </div>
          <div className="pt-2 border-t border-slate-200 dark:border-[#2f3744] flex justify-between items-center">
            <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              المجموع التقديري الكلي
            </span>
            <span className="font-mono-tech text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
              {estimate.totalCost.toLocaleString()} د.ع
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
