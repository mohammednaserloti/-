import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Calculator, Check, CheckCircle2, Loader2, MapPin, MessageCircle, Phone, Send, Star, Wrench } from 'lucide-react';
import {
  getServiceRequestDaysLeft,
  IRAQI_GOVERNORATES,
  sanitizeIraqPhoneForWa,
  SERVICE_REQUEST_TTL_MS,
  type ElectricianProfile,
  type ServiceRequest,
} from '../types/roles';
import {
  createServiceRequest,
  deleteServiceRequest,
  listElectricianProfiles,
  listMyServiceRequests,
} from '../services/firestoreMarketplace';
import { AppSelect } from './AppSelect';
import { InlineCalcInput } from './InlineCalcInput';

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
  const [roomsCount, setRoomsCount] = useState(4);
  const [pointsCount, setPointsCount] = useState(48);
  const [finishLevel, setFinishLevel] = useState<'eco' | 'mid' | 'lux'>('mid');
  const [pointPrice, setPointPrice] = useState(defaultPointPrice || 5000);
  const [targetRating, setTargetRating] = useState<number>(4);
  const [electricians, setElectricians] = useState<ElectricianProfile[]>([]);
  const [elecLoading, setElecLoading] = useState(false);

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
    if (mode !== 'cost_estimator') return;
    let cancelled = false;
    setElecLoading(true);
    listElectricianProfiles(80)
      .then((list) => {
        if (!cancelled) setElectricians(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setElecLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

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
    const safeRooms = Math.max(1, roomsCount);
    const safePoints = Math.max(1, pointsCount);
    const safePrice = Math.max(0, pointPrice);
    const matPerPoint = finishLevel === 'eco' ? 12000 : finishLevel === 'mid' ? 18000 : 28000;
    const laborCost = Math.round(safePoints * safePrice);
    const materialsCost = Math.round(safePoints * matPerPoint);
    const totalCost = laborCost + materialsCost;
    return {
      safeRooms,
      safePoints,
      matPerPoint,
      laborCost,
      materialsCost,
      totalCost,
    };
  }, [roomsCount, pointsCount, finishLevel, pointPrice]);

  const matchingElectricians = useMemo(() => {
    const targetP = Math.max(0, pointPrice);
    return [...electricians]
      .filter((e) => {
        const rating = Number(e.ratingAvg) || 0;
        const ePrice = Number(e.pointPrice) || 0;
        const ratingOk = rating === 0 ? targetRating <= 3 : rating >= Math.max(1, targetRating - 0.8);
        const priceOk = targetP === 0 || ePrice === 0 || Math.abs(ePrice - targetP) <= Math.max(3000, targetP * 0.5);
        return ratingOk && priceOk;
      })
      .sort((a, b) => {
        const rDiffA = Math.abs((Number(a.ratingAvg) || 0) - targetRating);
        const rDiffB = Math.abs((Number(b.ratingAvg) || 0) - targetRating);
        const pDiffA = Math.abs((Number(a.pointPrice) || targetP) - targetP) / 5000;
        const pDiffB = Math.abs((Number(b.pointPrice) || targetP) - targetP) / 5000;
        return rDiffA + pDiffA - (rDiffB + pDiffB);
      })
      .slice(0, 8);
  }, [electricians, targetRating, pointPrice]);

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
          className="max-w-lg mx-auto bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-3xl p-4 sm:p-5 shadow-xs space-y-3"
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
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white"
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
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech"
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
              className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white"
            />
          </label>

          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            تفاصيل أكثر (المنطقة / الوقت المناسب)
            <textarea
              rows={3}
              value={reqDetails}
              onChange={(e) => setReqDetails(e.target.value)}
              placeholder="اكتب أي تفاصيل تساعد الكهربائي..."
              className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white"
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
              <div className="bg-white dark:bg-[#121215] border border-dashed border-slate-300 dark:border-[#26262b] rounded-2xl p-5 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                ما عندك طلبات فعّالة حالياً.
              </div>
            ) : (
              myRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-3.5 shadow-xs space-y-2"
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
              تقدير الحسابات واختيار الكهربائي
            </h2>
            <p className="text-xs text-blue-100 mt-0.5">
              حدد عدد الغرف والنقاط وسعر النقطة والتقييم المطلوب لعرض الكلفة التقريبية وأقرب الكهربائيين.
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-4 space-y-3 text-xs font-bold">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block text-slate-600 dark:text-slate-300">
              عدد الغرف
              <InlineCalcInput
                min={1}
                max={40}
                value={roomsCount}
                onChangeValue={(v) => {
                  const r = Math.max(1, Number(v) || 1);
                  setRoomsCount(r);
                  setPointsCount(r * 12);
                }}
                className="mt-1"
                inputClassName="pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech"
              />
            </label>
            <label className="block text-slate-600 dark:text-slate-300">
              عدد النقاط
              <InlineCalcInput
                min={1}
                max={1000}
                value={pointsCount}
                onChangeValue={(v) => setPointsCount(Math.max(1, Number(v) || 1))}
                className="mt-1"
                inputClassName="pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech"
              />
            </label>
          </div>

          <label className="block text-slate-600 dark:text-slate-300">
            سعر النقطة المطلوب (د.ع)
            <InlineCalcInput
              min={0}
              step={500}
              value={pointPrice}
              onChangeValue={(v) => setPointPrice(Math.max(0, Number(v) || 0))}
              className="mt-1"
              inputClassName="pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech"
            />
          </label>

          <div>
            <div className="text-slate-600 dark:text-slate-300 mb-1.5">التقييم المطلوب للكهربائي</div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setTargetRating(star)}
                  className={`flex-1 py-2 rounded-xl border cursor-pointer flex items-center justify-center gap-1 font-mono-tech font-extrabold ${
                    targetRating === star
                      ? 'bg-amber-500 border-amber-400 text-white'
                      : 'bg-slate-50 dark:bg-[#000000] border-slate-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${targetRating === star ? 'fill-white' : 'text-amber-500 fill-amber-500'}`} />
                  <span>{star}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-slate-600 dark:text-slate-300 mb-1">جودة المواد التقريبية للنقطة</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['eco', 'اقتصادي', '12 ألف/نقطة'],
                  ['mid', 'متوسط', '18 ألف/نقطة'],
                  ['lux', 'ممتاز', '28 ألف/نقطة'],
                ] as const
              ).map(([id, label, sub]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFinishLevel(id)}
                  className={`py-2 px-1 rounded-xl border cursor-pointer flex flex-col items-center gap-0.5 ${
                    finishLevel === id
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-slate-50 dark:bg-[#000000] border-slate-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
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

        <div className="bg-white dark:bg-[#121215] border border-emerald-200 dark:border-emerald-500/35 rounded-2xl p-4 space-y-2.5">
          <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
            <span>عدد الغرف / النقاط</span>
            <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white">
              {estimate.safeRooms} غرف · {estimate.safePoints} نقطة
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
          <div className="pt-2 border-t border-slate-200 dark:border-[#26262b] flex justify-between items-center">
            <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              المجموع التقديري الكلي
            </span>
            <span className="font-mono-tech text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
              {estimate.totalCost.toLocaleString()} د.ع
            </span>
          </div>
        </div>

        {/* Matching Electricians */}
        <div className="space-y-2">
          <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white px-1">
            كهربائيون قريبون من تقييم {targetRating}★ وسعر {pointPrice.toLocaleString()} د.ع
          </h3>
          {elecLoading ? (
            <div className="py-6 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري البحث عن كهربائيين...</span>
            </div>
          ) : matchingElectricians.length === 0 ? (
            <div className="bg-white dark:bg-[#121215] border border-dashed border-slate-300 dark:border-[#26262b] rounded-2xl p-5 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
              لا يوجد كهربائيون مطابقون تماماً حالياً — جرّب تعديل التقييم أو سعر النقطة.
            </div>
          ) : (
            <div className="space-y-2">
              {matchingElectricians.map((e) => {
                const wa = sanitizeIraqPhoneForWa(e.phone || '');
                return (
                  <div
                    key={e.uid}
                    className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-3 flex items-center justify-between gap-2.5 shadow-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {e.photoDataUrl ? (
                        <img
                          src={e.photoDataUrl}
                          alt={e.displayName}
                          className="w-10 h-10 rounded-full object-cover border border-blue-300 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-indigo-600/15 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-extrabold shrink-0">
                          {(e.displayName || 'ك').slice(0, 1)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {e.displayName}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-[10.5px] font-bold text-slate-500 dark:text-zinc-400">
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-mono-tech">
                            <Star className="w-3 h-3 fill-amber-500" />
                            {Number(e.ratingAvg || 0).toFixed(1)}
                          </span>
                          <span>{e.governorate}</span>
                          <span className="font-mono-tech text-emerald-700 dark:text-emerald-400">
                            {Number(e.pointPrice || 0).toLocaleString()} د.ع/نقطة
                          </span>
                        </div>
                      </div>
                    </div>
                    {e.phone && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <a
                          href={`tel:${e.phone}`}
                          title="اتصال"
                          aria-label="اتصال"
                          className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center"
                        >
                          <Phone className="w-4 h-4" />
                        </a>
                        {wa && (
                          <a
                            href={`https://wa.me/${wa}`}
                            target="_blank"
                            rel="noreferrer"
                            title="واتساب"
                            aria-label="واتساب"
                            className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
