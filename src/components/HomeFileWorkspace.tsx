import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BellRing,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  FolderOpen,
  Home,
  KeyRound,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  StickyNote,
  Trash2,
  Unlink,
  Wrench,
  X,
} from 'lucide-react';
import {
  deleteHomeownerPrivateNote,
  lookupInviteCode,
  markRcdTestedByHomeowner,
  respondToInviteCode,
  saveHomeownerPrivateNote,
  subscribeHomeownerLinks,
  subscribeHomeownerPrivateNotes,
  subscribeSharedItems,
  toggleSharedItemHiddenByHomeowner,
  disconnectHomeLink,
} from '../services/homeLinkService';
import { createServiceRequest } from '../services/firestoreMarketplace';
import {
  SHARED_ITEM_TYPE_LABELS_AR,
  type ClientHomeLink,
  type HomeownerPrivateNote,
  type SharedItemSnapshot,
} from '../types/homeLink';
import { sanitizeIraqPhoneForWa, SERVICE_REQUEST_TTL_MS } from '../types/roles';

interface HomeFileWorkspaceProps {
  authUser: User | null;
  defaultName: string;
  defaultPhone: string;
  defaultGovernorate: string;
}

export const HomeFileWorkspace: React.FC<HomeFileWorkspaceProps> = ({
  authUser,
  defaultName,
  defaultPhone,
  defaultGovernorate,
}) => {
  const [links, setLinks] = useState<ClientHomeLink[]>([]);
  const [selectedLinkId, setSelectedLinkId] = useState<string | null>(null);
  const [sharedItems, setSharedItems] = useState<SharedItemSnapshot[]>([]);
  const [privateNotes, setPrivateNotes] = useState<HomeownerPrivateNote[]>([]);
  const [showHidden, setShowHidden] = useState(false);

  // Add electrician by 6-char code state
  const [showAddCode, setShowAddCode] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [respondBusy, setRespondBusy] = useState(false);
  const [preview, setPreview] = useState<{
    linkId: string;
    electricianName: string;
    electricianPhoto?: string;
    governorate?: string;
    expiresAt: number;
  } | null>(null);

  // Private note composer
  const [noteDraft, setNoteDraft] = useState('');
  const [noteBusy, setNoteBusy] = useState(false);

  // Direct service request modal
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [srvTitle, setSrvTitle] = useState('');
  const [srvDetails, setSrvDetails] = useState('');
  const [srvBusy, setSrvBusy] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const selectedLink = links.find((l) => l.id === selectedLinkId) || null;

  useEffect(() => {
    if (!authUser) {
      setLinks([]);
      return;
    }
    return subscribeHomeownerLinks(authUser.uid, (list) => {
      setLinks(list);
      if (selectedLinkId && !list.some((l) => l.id === selectedLinkId)) {
        setSelectedLinkId(null);
      }
    });
  }, [authUser, selectedLinkId]);

  useEffect(() => {
    if (!selectedLink?.id) {
      setSharedItems([]);
      setPrivateNotes([]);
      return;
    }
    const unsubItems = subscribeSharedItems(selectedLink.id, setSharedItems);
    const unsubNotes = subscribeHomeownerPrivateNotes(selectedLink.id, setPrivateNotes);
    return () => {
      unsubItems();
      unsubNotes();
    };
  }, [selectedLink?.id]);

  const handleLookupCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length !== 6) {
      notify('أدخل رمز الدعوة المكوّن من 6 خانات');
      return;
    }
    setLookupBusy(true);
    setPreview(null);
    try {
      const res = await lookupInviteCode(cleaned);
      setPreview(res.preview);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر التحقق من الرمز');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleRespond = async (decision: 'approve' | 'reject') => {
    const cleaned = codeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned.length !== 6) return;
    setRespondBusy(true);
    try {
      const res = await respondToInviteCode({
        code: cleaned,
        decision,
        homeownerName: defaultName || authUser?.displayName || 'صاحب بيت',
      });
      setPreview(null);
      setCodeInput('');
      setShowAddCode(false);
      if (decision === 'approve') {
        notify(`تم إنشاء ملف «${res.electricianName}» داخل ملف بيتي ✓`);
        setSelectedLinkId(res.linkId);
      } else {
        notify('تم رفض طلب الربط');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر تنفيذ الطلب');
    } finally {
      setRespondBusy(false);
    }
  };

  const handleDisconnect = async (link: ClientHomeLink) => {
    try {
      await disconnectHomeLink(link.id);
      if (selectedLinkId === link.id) setSelectedLinkId(null);
      notify('تم فصل الكهربائي وإيقاف وصوله فوراً');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر فصل الكهربائي');
    }
  };

  const handleToggleHide = async (item: SharedItemSnapshot) => {
    if (!selectedLink) return;
    try {
      await toggleSharedItemHiddenByHomeowner(selectedLink.id, item.id, !item.hiddenByHomeowner);
    } catch {
      notify('تعذر تحديث حالة الإخفاء');
    }
  };

  const handleAddPrivateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLink || !noteDraft.trim()) return;
    setNoteBusy(true);
    try {
      await saveHomeownerPrivateNote(selectedLink.id, noteDraft);
      setNoteDraft('');
      notify('انحفظت ملاحظتك الخاصة (لا يراها الكهربائي)');
    } catch {
      notify('تعذر حفظ الملاحظة');
    } finally {
      setNoteBusy(false);
    }
  };

  const handleConfirmRcdTest = async (link: ClientHomeLink) => {
    try {
      await markRcdTestedByHomeowner(link.id, link.rcdIntervalMonths || 6);
      notify('تم تسجيل فحص جوزة الإيرث لكج اليوم ✓');
    } catch {
      notify('تعذر تسجيل الفحص');
    }
  };

  const handleRequestSameElectrician = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !selectedLink || !srvTitle.trim()) return;
    setSrvBusy(true);
    try {
      const now = Date.now();
      await createServiceRequest({
        id: `req_${now}`,
        fromUid: authUser.uid,
        fromName: defaultName || authUser.displayName || 'صاحب بيت',
        fromPhone: defaultPhone || '',
        targetType: 'electrician',
        targetUid: selectedLink.electricianUid,
        governorate: selectedLink.governorate || defaultGovernorate || 'بغداد',
        title: srvTitle.trim(),
        details: srvDetails.trim(),
        status: 'open',
        createdAt: now,
        expiresAt: now + SERVICE_REQUEST_TTL_MS,
      });
      setSrvTitle('');
      setSrvDetails('');
      setShowServiceModal(false);
      notify(`تم إرسال طلب الخدمة إلى ${selectedLink.electricianName} ✓`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر إرسال الطلب');
    } finally {
      setSrvBusy(false);
    }
  };

  const visibleItems = sharedItems.filter((it) => showHidden || !it.hiddenByHomeowner);

  return (
    <div dir="rtl" className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3 pb-24 bg-[#eef5ff] dark:bg-[#000000]">
      <div className="max-w-2xl mx-auto space-y-3">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl px-3.5 py-2.5 shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            {selectedLink ? (
              <button
                type="button"
                onClick={() => setSelectedLinkId(null)}
                aria-label="رجوع"
                title="رجوع"
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-8 h-8 rounded-xl bg-teal-600/15 border border-teal-500/40 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <Home className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {selectedLink ? selectedLink.electricianName : 'ملف بيتي'}
              </h2>
              <p className="text-[10.5px] font-bold text-slate-500 dark:text-zinc-400 truncate">
                {selectedLink ? 'ملف كهربائي مرتبط · ملاحظاتك الخاصة محمية' : 'كهربائيو بيتك والأعمال والمخططات المشتركة'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowAddCode((s) => !s);
              setPreview(null);
            }}
            title="إضافة كهربائي برمز"
            aria-label="إضافة كهربائي برمز"
            className="w-9 h-9 rounded-xl bg-teal-600 hover:bg-teal-500 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <KeyRound className="w-4 h-4" />
          </button>
        </div>

        {!authUser && (
          <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/50 text-center text-xs font-extrabold text-amber-800 dark:text-amber-200">
            سجّل الدخول بحسابك لربط الكهربائيين وعرض ملف بيتك.
          </div>
        )}

        {/* Add Electrician by 6-char Code */}
        {authUser && showAddCode && (
          <div className="rounded-2xl bg-white dark:bg-[#121215] border border-teal-200 dark:border-teal-700/50 p-4 space-y-3 shadow-xs">
            <div className="flex items-center justify-between">
              <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-teal-600" />
                <span>إضافة كهربائي برمز (6 خانات)</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAddCode(false)}
                aria-label="إغلاق"
                title="إغلاق"
                className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-zinc-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleLookupCode(e)} className="flex items-center gap-2">
              <input
                type="text"
                dir="ltr"
                maxLength={6}
                value={codeInput}
                onChange={(e) =>
                  setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
                }
                placeholder="ABC123"
                className="flex-1 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0c0c0f] border border-slate-300 dark:border-zinc-700 text-center font-mono-tech text-lg font-extrabold tracking-[0.25em] text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={lookupBusy || codeInput.length !== 6}
                aria-label="بحث عن الكهربائي"
                title="بحث عن الكهربائي"
                className="w-11 h-11 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                {lookupBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-5 h-5" />}
              </button>
            </form>

            {preview && (
              <div className="rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-700/50 p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {preview.electricianPhoto ? (
                    <img
                      src={preview.electricianPhoto}
                      alt={preview.electricianName}
                      className="w-11 h-11 rounded-full object-cover border border-teal-400 shrink-0"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-teal-600 text-white flex items-center justify-center font-extrabold shrink-0">
                      {(preview.electricianName || 'ك').slice(0, 1)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {preview.electricianName}
                    </div>
                    <div className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                      {preview.governorate || 'العراق'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={respondBusy}
                    onClick={() => void handleRespond('approve')}
                    title="موافقة وربط"
                    aria-label="موافقة وربط"
                    className="w-10 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center cursor-pointer"
                  >
                    {respondBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-5 h-5" />}
                  </button>
                  <button
                    type="button"
                    disabled={respondBusy}
                    onClick={() => void handleRespond('reject')}
                    title="رفض"
                    aria-label="رفض"
                    className="w-10 h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Linked Electricians List */}
        {authUser && !selectedLink && (
          links.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#121215] border border-dashed border-slate-300 dark:border-zinc-700 p-8 text-center space-y-2">
              <FolderOpen className="w-9 h-9 text-slate-400 mx-auto" />
              <div className="text-sm font-extrabold text-slate-800 dark:text-white">
                لا يوجد كهربائيون مرتبطون بعد
              </div>
              <p className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                اضغط أيقونة المفتاح بالأعلى وأدخل الرمز من 6 خانات الذي يرسله لك الكهربائي.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {links.map((lnk) => {
                const isDue = Boolean(lnk.rcdNextDueAt && lnk.rcdNextDueAt <= Date.now());
                return (
                  <div
                    key={lnk.id}
                    className="rounded-2xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] p-3 flex items-center justify-between gap-2.5 shadow-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedLinkId(lnk.id)}
                      className="flex-1 flex items-center gap-2.5 text-right min-w-0 cursor-pointer"
                    >
                      {lnk.electricianPhoto ? (
                        <img
                          src={lnk.electricianPhoto}
                          alt={lnk.electricianName}
                          className="w-11 h-11 rounded-full object-cover border border-teal-400 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-full bg-teal-600/15 border border-teal-500/40 text-teal-700 dark:text-teal-300 flex items-center justify-center font-extrabold shrink-0">
                          {(lnk.electricianName || 'ك').slice(0, 1)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {lnk.electricianName}
                        </div>
                        <div className="text-[11px] font-bold text-slate-500 dark:text-zinc-400 flex items-center gap-1.5">
                          <span>{lnk.governorate || 'العراق'}</span>
                          {isDue && (
                            <span className="text-amber-600 dark:text-amber-400 flex items-center gap-0.5">
                              <BellRing className="w-3 h-3" /> فحص الإيرث لكج
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDisconnect(lnk)}
                      title="فصل الكهربائي"
                      aria-label="فصل الكهربائي"
                      className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Unlink className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )
        )}

        {/* Selected Electrician Folder */}
        {authUser && selectedLink && (
          <div className="space-y-3">
            {/* Quick contact & actions — icon-only */}
            <div className="rounded-2xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {selectedLink.electricianPhoto ? (
                  <img
                    src={selectedLink.electricianPhoto}
                    alt={selectedLink.electricianName}
                    className="w-11 h-11 rounded-full object-cover border border-teal-400 shrink-0"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-full bg-teal-600 text-white flex items-center justify-center font-extrabold shrink-0">
                    {(selectedLink.electricianName || 'ك').slice(0, 1)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    {selectedLink.electricianName}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                    {selectedLink.governorate || 'العراق'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {selectedLink.electricianPhone && (
                  <>
                    <a
                      href={`tel:${selectedLink.electricianPhone}`}
                      title="اتصال"
                      aria-label="اتصال"
                      className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                    {sanitizeIraqPhoneForWa(selectedLink.electricianPhone) && (
                      <a
                        href={`https://wa.me/${sanitizeIraqPhoneForWa(selectedLink.electricianPhone)}`}
                        target="_blank"
                        rel="noreferrer"
                        title="واتساب"
                        aria-label="واتساب"
                        className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setShowServiceModal(true)}
                  title="اطلب خدمة من هذا الكهربائي"
                  aria-label="اطلب خدمة من هذا الكهربائي"
                  className="w-9 h-9 rounded-xl bg-amber-600 hover:bg-amber-500 text-white flex items-center justify-center cursor-pointer"
                >
                  <Wrench className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDisconnect(selectedLink)}
                  title="فصل الكهربائي"
                  aria-label="فصل الكهربائي"
                  className="w-9 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer"
                >
                  <Unlink className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* RCD / Earth-Leakage Periodic Test Reminder */}
            <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-700/50 p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                  <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>فحص جوزة الإيرث لكج كل {selectedLink.rcdIntervalMonths || 6} أشهر</span>
                </div>
                <div className="text-[10.5px] font-bold text-amber-800 dark:text-amber-300 mt-0.5">
                  {selectedLink.rcdNextDueAt
                    ? `الموعد القادم: ${new Date(selectedLink.rcdNextDueAt).toLocaleDateString('ar-IQ')}`
                    : 'اضغط زر الفحص (Test) على جوزة الإيرث لكج للتأكد من عملها.'}
                  {selectedLink.rcdLastTestedAt
                    ? ` · آخر فحص: ${new Date(selectedLink.rcdLastTestedAt).toLocaleDateString('ar-IQ')}`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleConfirmRcdTest(selectedLink)}
                title="تأكيد الفحص اليوم"
                aria-label="تأكيد الفحص اليوم"
                className="w-9 h-9 rounded-xl bg-amber-600 hover:bg-amber-500 text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <ShieldCheck className="w-4 h-4" />
              </button>
            </div>

            {/* Shared Items */}
            <div className="rounded-2xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  العناصر المشاركة ({visibleItems.length})
                </div>
                <button
                  type="button"
                  onClick={() => setShowHidden((s) => !s)}
                  title={showHidden ? 'إخفاء العناصر المخفية' : 'إظهار العناصر المخفية'}
                  aria-label="إظهار أو إخفاء المخفية"
                  className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 flex items-center justify-center cursor-pointer"
                >
                  {showHidden ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {visibleItems.length === 0 ? (
                <div className="text-xs font-bold text-slate-400 text-center py-5">
                  لم يشارك الكهربائي أي عنصر معك بعد.
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleItems.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-xl border p-2.5 space-y-1.5 ${
                        item.hiddenByHomeowner
                          ? 'bg-slate-100/80 dark:bg-zinc-900/50 border-dashed border-slate-300 dark:border-zinc-700 opacity-75'
                          : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200/80 dark:border-[#26262b]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                            {item.title}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400">
                            {SHARED_ITEM_TYPE_LABELS_AR[item.itemType]}
                            {item.date ? ` · ${item.date}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleToggleHide(item)}
                          title={item.hiddenByHomeowner ? 'إظهار' : 'إخفاء عندي'}
                          aria-label={item.hiddenByHomeowner ? 'إظهار' : 'إخفاء عندي'}
                          className="w-7 h-7 rounded-lg bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700 flex items-center justify-center cursor-pointer shrink-0"
                        >
                          {item.hiddenByHomeowner ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      {item.imageDataUrl && (
                        <img
                          src={item.imageDataUrl}
                          alt={item.title}
                          className="w-full max-h-56 object-contain rounded-lg border border-slate-200 dark:border-zinc-800 bg-black/5"
                        />
                      )}

                      {item.summary && (
                        <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300 whitespace-pre-line">
                          {item.summary}
                        </p>
                      )}

                      {item.lines && item.lines.length > 0 && (
                        <div className="rounded-lg bg-white dark:bg-[#121215] border border-blue-100 dark:border-zinc-800 p-2 space-y-1 text-[11px]">
                          {item.lines.map((ln, idx) => (
                            <div key={idx} className="flex justify-between font-bold text-slate-700 dark:text-zinc-300">
                              <span>{ln.name}</span>
                              <span className="font-mono-tech">{ln.qty} {ln.unit}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {item.warrantyUntil && (
                        <div className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                          الضمان ساري حتى: {item.warrantyUntil}
                        </div>
                      )}

                      {item.includePriceOrDebt && item.amountIqd !== undefined && (
                        <div className="text-[11px] font-mono-tech font-extrabold text-blue-700 dark:text-blue-300 pt-1 border-t border-blue-100 dark:border-zinc-800">
                          المبلغ: {item.amountIqd.toLocaleString()} د.ع
                          {item.remainingAmountIqd !== undefined
                            ? ` · المتبقي: ${item.remainingAmountIqd.toLocaleString()} د.ع`
                            : ''}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Private Homeowner-Only Notes */}
            <div className="rounded-2xl bg-white dark:bg-[#121215] border border-indigo-200/80 dark:border-indigo-800/50 p-3 space-y-2.5">
              <div className="text-xs font-extrabold text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5">
                <StickyNote className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>ملاحظاتي الخاصة (لا تظهر للكهربائي)</span>
              </div>
              <form onSubmit={(e) => void handleAddPrivateNote(e)} className="flex items-center gap-2">
                <input
                  type="text"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="اكتب ملاحظة خاصة لك حول الشغل أو الضمان..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0c0c0f] border border-indigo-200 dark:border-indigo-800/60 text-xs font-bold text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={noteBusy || !noteDraft.trim()}
                  aria-label="حفظ ملاحظة خاصة"
                  title="حفظ ملاحظة خاصة"
                  className="w-9 h-9 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  {noteBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                </button>
              </form>

              {privateNotes.length > 0 && (
                <div className="space-y-1.5">
                  {privateNotes.map((n) => (
                    <div
                      key={n.id}
                      className="flex items-start justify-between gap-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/70 dark:border-indigo-800/40 px-2.5 py-2 text-xs"
                    >
                      <p className="font-bold text-slate-800 dark:text-zinc-200 whitespace-pre-line">
                        {n.text}
                      </p>
                      <button
                        type="button"
                        onClick={() => void deleteHomeownerPrivateNote(selectedLink.id, n.id)}
                        aria-label="حذف الملاحظة"
                        title="حذف الملاحظة"
                        className="text-rose-500 hover:text-rose-600 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Request Service from SAME Electrician Modal */}
      {showServiceModal && selectedLink && (
        <div
          onClick={() => setShowServiceModal(false)}
          className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleRequestSameElectrician(e)}
            className="w-full max-w-sm bg-white dark:bg-[#121215] border border-amber-200 dark:border-amber-700/50 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                طلب خدمة من {selectedLink.electricianName}
              </h3>
              <button
                type="button"
                onClick={() => setShowServiceModal(false)}
                aria-label="إغلاق"
                title="إغلاق"
                className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-zinc-900 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={srvTitle}
              onChange={(e) => setSrvTitle(e.target.value)}
              placeholder="عنوان الطلب (مثلاً: صيانة سبلت / فحص لوحة)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0c0c0f] border border-slate-300 dark:border-zinc-700 text-xs font-bold"
            />
            <textarea
              rows={3}
              value={srvDetails}
              onChange={(e) => setSrvDetails(e.target.value)}
              placeholder="تفاصيل إضافية (اختياري)..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0c0c0f] border border-slate-300 dark:border-zinc-700 text-xs font-bold"
            />
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={srvBusy || !srvTitle.trim()}
                aria-label="إرسال الطلب"
                title="إرسال الطلب"
                className="w-10 h-10 rounded-xl bg-amber-600 hover:bg-amber-500 text-white flex items-center justify-center cursor-pointer"
              >
                {srvBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-5 h-5" />}
              </button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[150] px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold shadow-xl max-w-[90vw] text-center">
          {toast}
        </div>
      )}
    </div>
  );
};
