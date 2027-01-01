import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, Loader2, Siren, X } from 'lucide-react';
import { createServiceRequest } from '../services/firestoreMarketplace';
import { IRAQI_GOVERNORATES, SERVICE_REQUEST_TTL_MS } from '../types/roles';
import { AppSelect } from './AppSelect';

interface HomeownerEmergencyButtonProps {
  authUser: User | null;
  defaultName: string;
  defaultPhone: string;
  defaultGovernorate: string;
}

export const HomeownerEmergencyButton: React.FC<HomeownerEmergencyButtonProps> = ({
  authUser,
  defaultName,
  defaultPhone,
  defaultGovernorate,
}) => {
  const [open, setOpen] = useState(false);
  const [gov, setGov] = useState(defaultGovernorate || 'بغداد');
  const [phone, setPhone] = useState(defaultPhone || '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSendEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      setStatusMsg('سجّل الدخول أولاً لإرسال طلب طوارئ.');
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const now = Date.now();
      await createServiceRequest({
        id: `emg_${now}`,
        fromUid: authUser.uid,
        fromName: defaultName || authUser.displayName || 'صاحب بيت',
        fromPhone: phone.trim() || defaultPhone || '',
        targetType: 'open',
        governorate: gov,
        title: '🚨 طوارئ كهربائية عاجلة',
        details: note.trim() || 'حالة طوارئ كهربائية عاجلة — يرجى التواصل الفوري.',
        status: 'open',
        createdAt: now,
        expiresAt: now + SERVICE_REQUEST_TTL_MS,
      });
      setStatusMsg(`تم إرسال طلب الطوارئ فوراً إلى كهربائيي ${gov} ✓`);
      setNote('');
      window.setTimeout(() => {
        setOpen(false);
        setStatusMsg(null);
      }, 2200);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'تعذر إرسال طلب الطوارئ');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="طوارئ كهربائية"
        aria-label="طوارئ كهربائية"
        className="print:hidden fixed bottom-20 right-3 z-[90] w-12 h-12 rounded-full bg-red-600 hover:bg-red-500 active:scale-95 text-white shadow-[0_8px_24px_rgba(220,38,38,0.5)] border-2 border-white/80 flex items-center justify-center cursor-pointer transition-transform"
      >
        <Siren className="w-5 h-5" />
      </button>

      {open && (
        <div
          dir="rtl"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-[200] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSendEmergency(e)}
            className="w-full max-w-sm bg-white dark:bg-[#121215] border-2 border-red-500/70 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                <Siren className="w-5 h-5" />
                <h3 className="font-display text-sm font-extrabold">طلب طوارئ كهربائية</h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="إغلاق"
                title="إغلاق"
                className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-zinc-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-[11px] font-bold text-slate-600 dark:text-zinc-300 leading-relaxed">
              إذا كنت تشم رائحة حرق أو ترى دخاناً أو شرارة، اطفئ القاطع الرئيسي فوراً وأرسل الطلب لأقرب كهربائي في محافظتك.
            </p>

            {statusMsg && (
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                {statusMsg}
              </div>
            )}

            <div className="space-y-2 text-xs font-bold">
              <AppSelect
                value={gov}
                onChange={setGov}
                options={IRAQI_GOVERNORATES.map((g) => ({ value: g, label: g }))}
              />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="رقم هاتفك للتواصل الفوري..."
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0c0c0f] border border-slate-300 dark:border-zinc-700 font-mono-tech font-bold text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="وصف سريع (مثلاً: القاطع الرئيسي يحترق)"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0c0c0f] border border-slate-300 dark:border-zinc-700 font-bold text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                aria-label="إرسال طوارئ"
                title="إرسال طوارئ"
                className="w-12 h-10 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white flex items-center justify-center cursor-pointer"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-5 h-5" />}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
