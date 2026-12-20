import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Calculator, Check, Loader2, Send, Wrench } from 'lucide-react';
import { IRAQI_GOVERNORATES } from '../types/roles';
import { createServiceRequest } from '../services/firestoreMarketplace';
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

  const estimate = useMemo(() => {
    const totalArea = Math.max(20, areaM2) * Math.max(1, floors);
    const estPoints = Math.round(totalArea * (finishLevel === 'eco' ? 0.45 : finishLevel === 'mid' ? 0.65 : 0.85));
    const laborCost = estPoints * Math.max(0, pointPrice);
    const materialPerPoint = finishLevel === 'eco' ? 14000 : finishLevel === 'mid' ? 22000 : 35000;
    const materialsCost = estPoints * materialPerPoint;
    return {
      totalArea,
      estPoints,
      laborCost,
      materialsCost,
      totalCost: laborCost + materialsCost,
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
      await createServiceRequest({
        id: `req_${Date.now()}`,
        fromUid: authUser.uid,
        fromName: reqName.trim() || 'صاحب منزل',
        fromPhone: reqPhone.trim(),
        targetType: 'open',
        governorate: reqGov,
        title: reqTitle.trim(),
        details: reqDetails.trim(),
        status: 'open',
        createdAt: Date.now(),
      });
      setReqTitle('');
      setReqDetails('');
      setMsg('تم إرسال طلبك بنجاح! سيتواصل وياك الكهربائيين المتاحين بمنطقتك.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'تعذر إرسال الطلب');
    } finally {
      setBusy(false);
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
            <div className="text-slate-600 dark:text-slate-300 mb-1">مستوى المواد</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['eco', 'اقتصادي'],
                  ['mid', 'متوسط'],
                  ['lux', 'ممتاز'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFinishLevel(id)}
                  className={`py-2 rounded-xl border cursor-pointer ${
                    finishLevel === id
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#2f3744] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-[#222831] border border-emerald-200 dark:border-emerald-500/35 rounded-2xl p-4 space-y-2.5">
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
