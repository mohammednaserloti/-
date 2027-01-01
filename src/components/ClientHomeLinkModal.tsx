import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  BellRing,
  Check,
  Copy,
  Link2,
  Loader2,
  Plus,
  QrCode,
  ShieldCheck,
  Unlink,
  X,
} from 'lucide-react';
import {
  createClientLinkInvite,
  disconnectHomeLink,
  listSharedItemIds,
  shareItemWithHomeowner,
  updateRcdReminderSchedule,
} from '../services/homeLinkService';
import {
  SHARED_ITEM_TYPE_LABELS_AR,
  type ClientHomeLink,
  type SharedItemType,
} from '../types/homeLink';
import { ToggleSwitch } from './ToggleSwitch';

export interface ShareableClientItem {
  id: string;
  itemType: SharedItemType;
  title: string;
  summary: string;
  date?: string;
  imageDataUrl?: string;
  lines?: Array<{ name: string; qty: number; unit: string }>;
  warrantyMonths?: number;
  warrantyUntil?: string;
  amountIqd?: number;
  paidAmountIqd?: number;
  remainingAmountIqd?: number;
  hasPriceOrDebt?: boolean;
}

interface ClientHomeLinkModalProps {
  clientKey: string;
  clientName: string;
  existingLink: ClientHomeLink | null;
  electricianName: string;
  electricianPhoto?: string;
  electricianPhone?: string;
  governorate?: string;
  items: ShareableClientItem[];
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  linked: {
    label: 'مرتبط',
    cls: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700',
  },
  pending: {
    label: 'بانتظار',
    cls: 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700',
  },
  disconnected: {
    label: 'مفصول',
    cls: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700',
  },
  rejected: {
    label: 'مرفوض',
    cls: 'bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 border-slate-300 dark:border-zinc-700',
  },
};

export const ClientHomeLinkModal: React.FC<ClientHomeLinkModalProps> = ({
  clientKey,
  clientName,
  existingLink,
  electricianName,
  electricianPhoto,
  electricianPhone,
  governorate,
  items,
  onClose,
  onNotify,
}) => {
  const [linkState, setLinkState] = useState<ClientHomeLink | null>(existingLink);
  const [inviteCode, setInviteCode] = useState<string>('');
  const [inviteExpiresAt, setInviteExpiresAt] = useState<number>(0);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Shared state tracking
  const [sharedIds, setSharedIds] = useState<Set<string>>(new Set());
  const [priceOptInMap, setPriceOptInMap] = useState<Record<string, boolean>>({});
  const [busyItemId, setBusyItemId] = useState<string | null>(null);

  // RCD periodic test reminder schedule
  const [rcdMonths, setRcdMonths] = useState<number>(existingLink?.rcdIntervalMonths || 6);
  const [savingRcd, setSavingRcd] = useState(false);

  // Optional custom warranty item creator
  const [showWarrantyForm, setShowWarrantyForm] = useState(false);
  const [warrantyTitle, setWarrantyTitle] = useState('ضمان التأسيسات الكهربائية');
  const [warrantyMonths, setWarrantyMonths] = useState(12);
  const [warrantyNotes, setWarrantyNotes] = useState('');

  useEffect(() => {
    setLinkState(existingLink);
    if (existingLink?.rcdIntervalMonths) setRcdMonths(existingLink.rcdIntervalMonths);
  }, [existingLink]);

  useEffect(() => {
    if (!linkState?.id || linkState.status !== 'linked') return;
    void listSharedItemIds(linkState.id).then((ids) => {
      setSharedIds(new Set(ids));
    });
  }, [linkState?.id, linkState?.status]);

  useEffect(() => {
    if (!inviteCode) {
      setQrDataUrl('');
      return;
    }
    void QRCode.toDataURL(`KAHRABJI-LINK:${inviteCode}`, {
      width: 196,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [inviteCode]);

  const badge = useMemo(() => {
    const st = linkState?.status || '';
    return STATUS_BADGE[st] || {
      label: 'غير مرتبط',
      cls: 'bg-slate-100 dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 border-slate-300 dark:border-zinc-700',
    };
  }, [linkState?.status]);

  const handleGenerateInvite = async () => {
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await createClientLinkInvite({
        clientKey,
        clientName,
        electricianName,
        electricianPhoto,
        electricianPhone,
        governorate,
      });
      setInviteCode(res.code);
      setInviteExpiresAt(res.expiresAt);
      setLinkState((prev) =>
        prev
          ? { ...prev, id: res.linkId, status: res.status as ClientHomeLink['status'], expiresAt: res.expiresAt }
          : {
              id: res.linkId,
              electricianUid: '',
              electricianName,
              electricianPhoto,
              electricianPhone,
              governorate,
              clientKey,
              clientName,
              homeownerUid: null,
              status: 'pending',
              createdAt: Date.now(),
              expiresAt: res.expiresAt,
              updatedAt: Date.now(),
            }
      );
      onNotify('تم توليد رمز دعوة صالح لمدة 48 ساعة');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر توليد رمز الدعوة.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyCode = async () => {
    if (!inviteCode) return;
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopied(true);
      onNotify('تم نسخ رمز الربط');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify(inviteCode);
    }
  };

  const handleToggleShareItem = async (
    item: ShareableClientItem,
    nextEnabled: boolean,
    explicitPrice?: boolean
  ) => {
    if (!linkState?.id || linkState.status !== 'linked') {
      setErrorMsg('يجب قبول صاحب البيت للربط أولاً قبل مشاركة العناصر.');
      return;
    }
    const includePrice = explicitPrice !== undefined ? explicitPrice : Boolean(priceOptInMap[item.id]);
    setBusyItemId(item.id);
    setErrorMsg(null);
    try {
      await shareItemWithHomeowner({
        linkId: linkState.id,
        itemId: item.id,
        itemType: item.itemType,
        enabled: nextEnabled,
        includePriceOrDebt: includePrice,
        payload: {
          title: item.title,
          summary: item.summary,
          date: item.date,
          imageDataUrl: item.imageDataUrl,
          lines: item.lines,
          warrantyMonths: item.warrantyMonths,
          warrantyUntil: item.warrantyUntil,
          amountIqd: item.amountIqd,
          paidAmountIqd: item.paidAmountIqd,
          remainingAmountIqd: item.remainingAmountIqd,
        },
      });
      setSharedIds((prev) => {
        const next = new Set(prev);
        if (nextEnabled) next.add(item.id);
        else next.delete(item.id);
        return next;
      });
      onNotify(nextEnabled ? 'تمت مشاركة نسخة من العنصر مع صاحب البيت' : 'تم إيقاف المشاركة وحذف النسخة');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحديث مشاركة العنصر.');
    } finally {
      setBusyItemId(null);
    }
  };

  const handleSaveWarrantyShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkState?.id || linkState.status !== 'linked') return;
    const months = Math.max(1, Math.min(120, Number(warrantyMonths) || 12));
    const until = new Date(Date.now() + months * 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const id = `warr_${Date.now()}`;
    await handleToggleShareItem(
      {
        id,
        itemType: 'warranty',
        title: warrantyTitle.trim() || 'شهادة ضمان كهربائي',
        summary: warrantyNotes.trim() || `ضمان لمدة ${months} شهر على الأعمال الكهربائية المنفذة.`,
        date: new Date().toISOString().slice(0, 10),
        warrantyMonths: months,
        warrantyUntil: until,
      },
      true,
      false
    );
    setShowWarrantyForm(false);
    setWarrantyNotes('');
  };

  const handleSaveRcdSchedule = async () => {
    if (!linkState?.id) return;
    setSavingRcd(true);
    setErrorMsg(null);
    try {
      const res = await updateRcdReminderSchedule(linkState.id, rcdMonths);
      setLinkState((prev) =>
        prev
          ? {
              ...prev,
              rcdIntervalMonths: res.rcdIntervalMonths,
              rcdNextDueAt: res.rcdNextDueAt,
            }
          : prev
      );
      onNotify(`تم ضبط تذكير فحص الإيرث لكج كل ${res.rcdIntervalMonths} أشهر`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ تذكير الإيرث لكج.');
    } finally {
      setSavingRcd(false);
    }
  };

  const handleDisconnect = async () => {
    if (!linkState?.id) return;
    setDisconnecting(true);
    setErrorMsg(null);
    try {
      await disconnectHomeLink(linkState.id);
      setLinkState((prev) => (prev ? { ...prev, status: 'disconnected' } : prev));
      onNotify('تم فصل الربط مع صاحب البيت — ملف زبونك محفوظ بالكامل');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر فصل الربط.');
    } finally {
      setDisconnecting(false);
    }
  };

  return (
    <div
      dir="rtl"
      onClick={onClose}
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[88svh] overflow-y-auto bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-600/15 border border-cyan-500/40 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
              <Link2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                ربط الزبون بصاحب البيت
              </h3>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                <span className="truncate">{clientName}</span>
                <span className={`px-1.5 py-0.5 rounded-md border text-[10px] font-extrabold ${badge.cls}`}>
                  {badge.label}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            title="إغلاق"
            className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-700/50 text-xs font-bold text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2">
            <span className="leading-relaxed">{errorMsg}</span>
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerateInvite()}
              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Invite code / QR block */}
        <div className="rounded-2xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>رمز الدعوة (صالح 48 ساعة · مرة واحدة)</span>
            </div>
            <div className="flex items-center gap-1.5">
              {inviteCode && (
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGenerateInvite()}
                  title="إنشاء رمز دعوة جديد"
                  aria-label="إنشاء رمز دعوة جديد"
                  className="w-9 h-9 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer"
                >
                  {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                </button>
              )}
              {linkState?.status === 'linked' && (
                <button
                  type="button"
                  disabled={disconnecting}
                  onClick={() => void handleDisconnect()}
                  title="فصل الربط"
                  aria-label="فصل الربط"
                  className="w-9 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer"
                >
                  {disconnecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlink className="w-4 h-4" />}
                </button>
              )}
            </div>
          </div>

          {!inviteCode ? (
            <div className="rounded-xl border border-dashed border-cyan-300 dark:border-cyan-800/70 bg-white/80 dark:bg-[#121215] p-4 flex flex-col items-center text-center gap-2.5">
              <div className="w-11 h-11 rounded-2xl bg-cyan-600/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <p className="text-[11.5px] font-bold text-slate-600 dark:text-zinc-300 leading-relaxed">
                {linkState?.status === 'linked'
                  ? 'يمكنك إنشاء رمز دعوة جديد إذا رغبت بإعادة الربط.'
                  : 'اضغط الزر أدناه لإنشاء رمز دعوة مكوّن من 6 خانات مع باركود (QR) يرسله الزبون في «ملف بيتي».'}
              </p>
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerateInvite()}
                className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center gap-2 cursor-pointer shadow-xs"
              >
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>إنشاء رمز دعوة + QR</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-1">
              {qrDataUrl && (
                <img
                  src={qrDataUrl}
                  alt="QR Code"
                  className="w-32 h-32 rounded-xl border border-slate-200 bg-white p-1 shrink-0"
                />
              )}
              <div className="flex-1 text-center sm:text-right space-y-2">
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <span
                    dir="ltr"
                    className="font-mono-tech text-2xl font-extrabold tracking-[0.25em] text-slate-900 dark:text-white bg-white dark:bg-[#121215] border border-cyan-400/50 rounded-xl px-3.5 py-2"
                  >
                    {inviteCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    title="نسخ الرمز"
                    aria-label="نسخ الرمز"
                    className="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer shrink-0"
                  >
                    {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                {inviteExpiresAt > 0 && (
                  <div className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                    ينتهي في: {new Date(inviteExpiresAt).toLocaleString('ar-IQ')}
                  </div>
                )}
              </div>
            </div>
          )}

          {linkState?.status === 'linked' && linkState.homeownerName && (
            <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 pt-1">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>مرتبط بحساب صاحب البيت: {linkState.homeownerName}</span>
            </div>
          )}
        </div>

        {/* RCD / Earth-Leakage periodic reminder */}
        {linkState?.status === 'linked' && (
          <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>تذكير فحص جوزة الإيرث لكج (RCD)</span>
              </div>
              <button
                type="button"
                disabled={savingRcd}
                onClick={() => void handleSaveRcdSchedule()}
                title="حفظ التذكير وإرسال إشعار"
                aria-label="حفظ التذكير وإرسال إشعار"
                className="w-8 h-8 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                {savingRcd ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              </button>
            </div>
            <div className="flex items-center gap-2">
              {[3, 6, 12].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setRcdMonths(m)}
                  className={`flex-1 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${
                    rcdMonths === m
                      ? 'bg-amber-600 border-amber-500 text-white'
                      : 'bg-white dark:bg-[#121215] border-amber-200 dark:border-amber-800/50 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  كل {m} أشهر
                </button>
              ))}
            </div>
            {linkState.rcdNextDueAt && (
              <div className="text-[10.5px] font-bold text-amber-800 dark:text-amber-300">
                الموعد القادم: {new Date(linkState.rcdNextDueAt).toLocaleDateString('ar-IQ')}
              </div>
            )}
          </div>
        )}

        {/* Per-item sharing switches (OFF by default) */}
        {linkState?.status === 'linked' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-slate-800 dark:text-white">
                مشاركة العناصر مع صاحب البيت (مطفأ افتراضياً)
              </div>
              <button
                type="button"
                onClick={() => setShowWarrantyForm((s) => !s)}
                title="إضافة ضمان للمشاركة"
                aria-label="إضافة ضمان للمشاركة"
                className="w-8 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
              </button>
            </div>

            {showWarrantyForm && (
              <form
                onSubmit={(e) => void handleSaveWarrantyShare(e)}
                className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 p-2.5 space-y-2 text-xs"
              >
                <input
                  type="text"
                  value={warrantyTitle}
                  onChange={(e) => setWarrantyTitle(e.target.value)}
                  placeholder="عنوان الضمان..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0c0c0f] border border-emerald-200 dark:border-emerald-800 font-bold"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(Number(e.target.value) || 12)}
                    className="w-24 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0c0c0f] border border-emerald-200 dark:border-emerald-800 font-mono-tech font-bold"
                  />
                  <span className="font-bold text-emerald-800 dark:text-emerald-300">شهر</span>
                  <button
                    type="submit"
                    aria-label="مشاركة الضمان"
                    title="مشاركة الضمان"
                    className="mr-auto w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
                <input
                  type="text"
                  value={warrantyNotes}
                  onChange={(e) => setWarrantyNotes(e.target.value)}
                  placeholder="تفاصيل الضمان (اختياري)..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0c0c0f] border border-emerald-200 dark:border-emerald-800 font-bold"
                />
              </form>
            )}

            {items.length === 0 ? (
              <div className="text-xs font-bold text-slate-400 text-center py-4 border border-dashed border-slate-300 dark:border-zinc-700 rounded-xl">
                لا توجد عناصر داخل ملف الزبون بعد.
              </div>
            ) : (
              <div className="space-y-1.5">
                {items.map((item) => {
                  const isShared = sharedIds.has(item.id);
                  const isBusy = busyItemId === item.id;
                  const includePrice = Boolean(priceOptInMap[item.id]);
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b] px-3 py-2 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">
                            {SHARED_ITEM_TYPE_LABELS_AR[item.itemType]}
                            {item.date ? ` · ${item.date}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />}
                          <ToggleSwitch
                            checked={isShared}
                            disabled={isBusy}
                            onChange={(checked) => void handleToggleShareItem(item, checked)}
                            ariaLabel={`مشاركة ${item.title}`}
                          />
                        </div>
                      </div>

                      {item.hasPriceOrDebt && (
                        <div className="flex items-center justify-between pt-1 border-t border-blue-100 dark:border-zinc-800/80 text-[10.5px] font-bold text-slate-600 dark:text-zinc-400">
                          <span>تضمين السعر / المبلغ (خيار صريح)</span>
                          <ToggleSwitch
                            checked={includePrice}
                            disabled={isBusy}
                            onChange={(checked) => {
                              setPriceOptInMap((prev) => ({ ...prev, [item.id]: checked }));
                              if (isShared) {
                                void handleToggleShareItem(item, true, checked);
                              }
                            }}
                            ariaLabel={`تضمين السعر لـ ${item.title}`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
