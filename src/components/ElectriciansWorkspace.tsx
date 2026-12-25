import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BadgeCheck,
  Bell,
  Camera,
  Check,
  Flag,
  ImagePlus,
  Loader2,
  MapPin,
  MessageCircle,
  Move,
  Phone,
  Search,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ElectricianProfile,
  getServiceRequestDaysLeft,
  IRAQI_GOVERNORATES,
  isSubscriptionValid,
  sanitizeIraqPhoneForWa,
  ServiceRequest,
  SubscriptionRecord,
  UserRole,
} from '../types/roles';
import {
  listElectricianProfiles,
  listOpenServiceRequests,
  submitElectricianRating,
  upsertElectricianProfile,
} from '../services/firestoreMarketplace';
import { compressWorkshopImage } from '../utils/notesFaultsStore';
import { AppSelect } from './AppSelect';
import { CoverMenuButton } from './CoverMenuButton';
import { ImageCropModal } from './ImageCropModal';
import { ReportModal } from './ReportModal';

interface ElectriciansWorkspaceProps {
  authUser: User | null;
  userRole: UserRole;
  defaultDisplayName: string;
  defaultPhone: string;
  defaultGovernorate: string;
  defaultPointPrice: number;
  defaultAvatarDataUrl?: string;
  defaultCoverDataUrl?: string;
  initialSubTab?: 'directory' | 'requests';
  subscription: SubscriptionRecord | null;
  onOpenSubscription: () => void;
}

export const ElectriciansWorkspace: React.FC<ElectriciansWorkspaceProps> = ({
  authUser,
  userRole,
  defaultDisplayName,
  defaultPhone,
  defaultGovernorate,
  defaultPointPrice,
  defaultAvatarDataUrl = '',
  defaultCoverDataUrl = '',
  initialSubTab = 'directory',
  subscription,
  onOpenSubscription,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'directory' | 'requests'>(initialSubTab);
  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);
  const [profiles, setProfiles] = useState<ElectricianProfile[]>([]);
  const [openRequests, setOpenRequests] = useState<ServiceRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [govFilter, setGovFilter] = useState('الكل');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<ElectricianProfile | null>(null);
  const [rateTarget, setRateTarget] = useState<ElectricianProfile | null>(null);
  const [rateStars, setRateStars] = useState(5);
  const [rateComment, setRateComment] = useState('');
  const [rateBusy, setRateBusy] = useState(false);
  const [cropModal, setCropModal] = useState<{
    src: string;
    kind: 'photo' | 'cover';
  } | null>(null);

  const isSubValid = isSubscriptionValid(subscription);

  const [draft, setDraft] = useState<ElectricianProfile>(() => ({
    uid: authUser?.uid || '',
    displayName: defaultDisplayName || authUser?.displayName || 'كهربائي',
    phone: defaultPhone || '',
    publicContactConsent: false,
    governorate: defaultGovernorate || 'بغداد',
    bio: '',
    pointPrice: defaultPointPrice || 5000,
    isAvailable: true,
    isVerified: false,
    subscriptionActive: isSubValid,
    subscriptionExpiresAt: subscription?.expiresAt ?? 0,
    photoDataUrl: defaultAvatarDataUrl || authUser?.photoURL || '',
    logoDataUrl: '',
    coverDataUrl: defaultCoverDataUrl || '',
    portfolioUrls: [],
    ratingAvg: 0,
    ratingCount: 0,
    updatedAt: Date.now(),
  }));

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const portfolioInputRef = useRef<HTMLInputElement | null>(null);

  const showMsg = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const fetchRequests = async () => {
    if (!authUser || userRole !== 'electrician') return;
    setRequestsLoading(true);
    try {
      const list = await listOpenServiceRequests();
      setOpenRequests(list);
    } catch {
      // ignore offline
    } finally {
      setRequestsLoading(false);
    }
  };

  const fetchProfiles = async () => {
    setLoading(true);
    try {
      const list = await listElectricianProfiles(80);
      setProfiles(list);
      if (authUser && userRole === 'electrician') {
        const mine = list.find((p) => p.uid === authUser.uid);
        if (mine) {
          setDraft({
            ...mine,
            photoDataUrl: mine.photoDataUrl || defaultAvatarDataUrl || authUser.photoURL || '',
            coverDataUrl: mine.coverDataUrl || defaultCoverDataUrl || '',
            subscriptionActive: isSubValid || mine.subscriptionActive,
            subscriptionExpiresAt: Math.max(
              mine.subscriptionExpiresAt || 0,
              subscription?.expiresAt || 0
            ),
          });
        } else {
          // Auto-register logged-in electrician in the directory without exposing phone until explicit consent
          const autoProfile: ElectricianProfile = {
            uid: authUser.uid,
            displayName: authUser.displayName || defaultDisplayName || 'كهربائي',
            phone: '',
            publicContactConsent: false,
            governorate: defaultGovernorate || 'بغداد',
            bio: '',
            pointPrice: defaultPointPrice || 5000,
            isAvailable: true,
            isVerified: false,
            subscriptionActive: isSubValid,
            subscriptionExpiresAt: subscription?.expiresAt ?? 0,
            photoDataUrl: defaultAvatarDataUrl || authUser.photoURL || '',
            logoDataUrl: '',
            coverDataUrl: defaultCoverDataUrl || '',
            portfolioUrls: [],
            ratingAvg: 0,
            ratingCount: 0,
            updatedAt: Date.now(),
          };
          setDraft(autoProfile);
          try {
            await upsertElectricianProfile(autoProfile);
            setProfiles((prev) => [autoProfile, ...prev.filter((x) => x.uid !== autoProfile.uid)]);
          } catch {
            // ignore offline error
          }
        }
      }
    } catch {
      // show empty state gracefully offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchProfiles();
    void fetchRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.uid, userRole, isSubValid]);

  const sortedFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles
      .filter((p) => {
        if (govFilter !== 'الكل' && p.governorate !== govFilter) return false;
        if (onlyAvailable && !p.isAvailable) return false;
        if (q) {
          if (!isSubscriptionValid(p)) return false;
          if (!`${p.displayName} ${p.governorate} ${p.bio}`.toLowerCase().includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        const aSub = isSubscriptionValid(a) ? 1 : 0;
        const bSub = isSubscriptionValid(b) ? 1 : 0;
        if (aSub !== bSub) return bSub - aSub;
        if (a.isVerified !== b.isVerified) return a.isVerified ? -1 : 1;
        if (a.ratingAvg !== b.ratingAvg) return b.ratingAvg - a.ratingAvg;
        return b.updatedAt - a.updatedAt;
      });
  }, [profiles, govFilter, onlyAvailable, search]);

  const handleImagePick = async (
    file: File | undefined,
    kind: 'photo' | 'logo' | 'cover' | 'portfolio'
  ) => {
    if (!file) return;
    if (kind === 'photo' || kind === 'cover') {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (result) setCropModal({ src: result, kind });
      };
      reader.onerror = () => showMsg('تعذر قراءة الصورة المختارة');
      reader.readAsDataURL(file);
      return;
    }
    try {
      const dataUrl = await compressWorkshopImage(
        file,
        kind === 'portfolio' ? 680 : 420,
        0.72
      );
      if (kind === 'logo') setDraft((d) => ({ ...d, logoDataUrl: dataUrl }));
      else {
        setDraft((d) => ({
          ...d,
          portfolioUrls: [...d.portfolioUrls, dataUrl].slice(0, 6),
        }));
      }
    } catch {
      showMsg('تعذر ضغط الصورة، جرّب صورة أصغر');
    }
  };

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      showMsg('سجّل دخولك بحساب Google أولاً حتى يظهر ملفك بالعام');
      return;
    }
    setSaving(true);
    try {
      const nextProfile: ElectricianProfile = {
        ...draft,
        uid: authUser.uid,
        subscriptionActive: isSubValid || draft.subscriptionActive,
        subscriptionExpiresAt: Math.max(
          draft.subscriptionExpiresAt || 0,
          subscription?.expiresAt || 0
        ),
        updatedAt: Date.now(),
      };
      await upsertElectricianProfile(nextProfile);
      setProfiles((prev) => [nextProfile, ...prev.filter((p) => p.uid !== nextProfile.uid)]);
      setEditOpen(false);
      showMsg('تم تحديث ملفك بدليل الكهربائيين');
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر حفظ الملف');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rateTarget || !authUser) {
      showMsg('سجّل دخولك أولاً لتقييم الكهربائي');
      return;
    }
    setRateBusy(true);
    try {
      await submitElectricianRating(rateTarget.uid, rateStars, rateComment);
      setRateTarget(null);
      setRateComment('');
      setRateStars(5);
      showMsg('تم تسجيل تقييمك بنجاح');
      await fetchProfiles();
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر إرسال التقييم');
    } finally {
      setRateBusy(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Top Filters */}
      <div className="shrink-0 px-3 sm:px-4 pt-3 pb-2.5 bg-white/90 dark:bg-[#222831] border-b border-blue-200/70 dark:border-[#303947] space-y-2">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-[160px] flex items-center gap-2 bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#303947] rounded-xl px-3 py-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم أو المنطقة..."
              className="flex-1 bg-transparent text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          <div className="w-36 shrink-0">
            <AppSelect
              value={govFilter}
              onChange={setGovFilter}
              options={['الكل', ...IRAQI_GOVERNORATES].map((g) => ({ value: g, label: g }))}
            />
          </div>

          <button
            type="button"
            onClick={() => setOnlyAvailable((v) => !v)}
            className={`px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer shrink-0 ${
              onlyAvailable
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#303947] text-slate-700 dark:text-slate-200'
            }`}
          >
            متاح الآن
          </button>

          {userRole === 'electrician' && (
            <>
              <button
                type="button"
                onClick={() => {
                  setActiveSubTab((t) => (t === 'requests' ? 'directory' : 'requests'));
                  void fetchRequests();
                }}
                className={`px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer shrink-0 flex items-center gap-1 border ${
                  activeSubTab === 'requests'
                    ? 'bg-amber-500 border-amber-400 text-slate-950'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-300'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                <span>
                  الطلبات
                  {openRequests.filter((r) => r.status === 'open').length > 0
                    ? ` (${openRequests.filter((r) => r.status === 'open').length})`
                    : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer shrink-0 flex items-center gap-1"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>ملفي</span>
              </button>
            </>
          )}
        </div>
      </div>

      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5">
          <Check className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Directory List or Homeowner Open Requests Inbox */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3 pb-24">
        <div className="max-w-3xl mx-auto space-y-3">
          {userRole === 'electrician' && !isSubValid && (
            <button
              type="button"
              onClick={onOpenSubscription}
              className="w-full text-right p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-500/40 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  فعّل اشتراكك حتى يظهر اسمك وصورتك وتقييمك وتظهر في البحث ومقدمة القائمة وتفتح قسم ATS.
                </span>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-amber-500 text-slate-950 text-[11px] font-extrabold shrink-0">
                اشتراك
              </span>
            </button>
          )}

          {activeSubTab === 'requests' && userRole === 'electrician' ? (
            requestsLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>جاري تحميل طلبات أصحاب المنازل...</span>
              </div>
            ) : !authUser ? (
              <div className="bg-white dark:bg-[#222831] border border-dashed border-slate-300 dark:border-[#303947] rounded-2xl p-8 text-center text-xs font-bold text-slate-500">
                سجّل دخولك بحساب Google أولاً لعرض طلبات أصحاب المنازل.
              </div>
            ) : openRequests.filter((r) => govFilter === 'الكل' || r.governorate === govFilter).length === 0 ? (
              <div className="bg-white dark:bg-[#222831] border border-dashed border-slate-300 dark:border-[#303947] rounded-2xl p-8 text-center space-y-1.5">
                <div className="font-display text-sm font-extrabold text-slate-800 dark:text-white">
                  ماكو طلبات مفتوحة حالياً
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  أي طلب جديد يرسله صاحب منزل راح يوصلك إشعار فوري ويظهر هنا.
                </p>
              </div>
            ) : (
              openRequests
                .filter((r) => govFilter === 'الكل' || r.governorate === govFilter)
                .map((req) => {
                  const waPhone = sanitizeIraqPhoneForWa(req.fromPhone);
                  return (
                    <div
                      key={req.id}
                      className="bg-white dark:bg-[#222831] rounded-2xl p-3.5 border border-blue-200 dark:border-[#303947] shadow-xs space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                            {req.title}
                          </div>
                          <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                            <span>{req.fromName}</span>
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="w-3 h-3 text-blue-500" />
                              {req.governorate}
                            </span>
                            <span className="text-amber-600 dark:text-amber-400">
                              • باقي {getServiceRequestDaysLeft(req)} يوم
                            </span>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold shrink-0 ${
                            req.status === 'done'
                              ? 'bg-emerald-100 text-emerald-700'
                              : req.status === 'seen'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {req.status === 'done' ? 'مكتمل' : req.status === 'seen' ? 'تم التواصل' : 'جديد'}
                        </span>
                      </div>
                      {req.details && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {req.details}
                        </p>
                      )}
                      <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-[#2f3744]">
                        {req.fromPhone && (
                          <a
                            href={`tel:${req.fromPhone}`}
                            className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center justify-center gap-1"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>اتصال</span>
                          </a>
                        )}
                        {waPhone && (
                          <a
                            href={`https://wa.me/${waPhone}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>واتساب</span>
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })
            )
          ) : loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري تحميل دليل الكهربائيين...</span>
            </div>
          ) : sortedFiltered.length === 0 ? (
            <div className="bg-white dark:bg-[#222831] border border-dashed border-slate-300 dark:border-[#303947] rounded-2xl p-8 text-center space-y-2">
              <div className="font-display text-sm font-extrabold text-slate-800 dark:text-white">
                ماكو كهربائيين مطابقين للبحث حالياً
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {userRole === 'electrician'
                  ? 'اضغط على «ملفي» فوك وسجّل معلوماتك حتى تظهر للزبائن.'
                  : 'جرّب تغيير المحافظة أو إلغاء فلتر التوفر.'}
              </p>
            </div>
          ) : (
            sortedFiltered.map((p) => {
              const hasActiveSub = isSubscriptionValid(p);
              const showPhoto = hasActiveSub && (p.photoDataUrl || p.logoDataUrl);
              const waPhone = sanitizeIraqPhoneForWa(p.phone);
              const canContact = p.publicContactConsent && Boolean(p.phone);
              return (
                <div
                  key={p.uid}
                  className={`bg-white dark:bg-[#222831] rounded-2xl overflow-hidden border shadow-xs ${
                    hasActiveSub
                      ? 'border-amber-300/90 dark:border-amber-500/40'
                      : 'border-blue-100 dark:border-[#2f3744]'
                  }`}
                >
                  {hasActiveSub && p.coverDataUrl && (
                    <div className="h-24 w-full relative overflow-hidden bg-slate-200 dark:bg-[#181c22]">
                      <img
                        src={p.coverDataUrl}
                        alt="غلاف الحساب"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/35 to-transparent" />
                    </div>
                  )}
                  <div className="p-3.5 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="relative shrink-0">
                      {showPhoto ? (
                        <img
                          src={p.photoDataUrl || p.logoDataUrl}
                          alt={p.displayName}
                          className="w-14 h-14 rounded-2xl object-cover border-2 border-amber-400 shadow-xs"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white font-display text-lg font-extrabold flex items-center justify-center">
                          {(hasActiveSub ? p.displayName : 'ك').slice(0, 1)}
                        </div>
                      )}
                      {hasActiveSub && p.logoDataUrl && p.photoDataUrl && (
                        <img
                          src={p.logoDataUrl}
                          alt="logo"
                          className="w-6 h-6 rounded-full object-cover border-2 border-white dark:border-[#222831] absolute -bottom-1 -left-1 bg-white"
                        />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                          <span className="truncate">
                            {hasActiveSub ? p.displayName : 'كهربائي مسجّل'}
                          </span>
                          {p.isVerified && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold text-blue-600 dark:text-blue-400 shrink-0">
                              <BadgeCheck className="w-3.5 h-3.5" />
                              موثّق
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setReportTarget(p)}
                          title="إبلاغ"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-blue-500" />
                          {p.governorate}
                        </span>
                        <span className="font-mono-tech">
                          النقطة: {Number(p.pointPrice || 0).toLocaleString()} د.ع
                        </span>
                        {hasActiveSub && (
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            {p.ratingCount > 0 ? `${p.ratingAvg} (${p.ratingCount})` : 'جديد'}
                          </span>
                        )}
                        <span
                          className={
                            p.isAvailable
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          }
                        >
                          {p.isAvailable ? '• متاح حالياً' : '• مشغول'}
                        </span>
                      </div>

                      {p.bio && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed line-clamp-2">
                          {p.bio}
                        </p>
                      )}
                    </div>
                  </div>

                  {p.portfolioUrls?.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                      {p.portfolioUrls.map((url, idx) => (
                        <img
                          key={idx}
                          src={url}
                          alt={`work-${idx}`}
                          className="w-20 h-16 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-[#303947]"
                        />
                      ))}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1 border-t border-slate-100 dark:border-[#2f3744]">
                    {canContact ? (
                      <>
                        <a
                          href={`tel:${p.phone}`}
                          className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>اتصال</span>
                        </a>
                        {waPhone && (
                          <a
                            href={`https://wa.me/${waPhone}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>واتساب</span>
                          </a>
                        )}
                      </>
                    ) : (
                      <div className="flex-1 text-[11px] font-bold text-slate-400">
                        صاحب الحساب لم يفعّل نشر رقمه للعامة
                      </div>
                    )}
                    {authUser?.uid !== p.uid && (
                      <button
                        type="button"
                        onClick={() => setRateTarget(p)}
                        className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-extrabold cursor-pointer flex items-center gap-1"
                      >
                        <Star className="w-3.5 h-3.5" />
                        <span>تقييم</span>
                      </button>
                    )}
                  </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Edit Own Electrician Profile Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-[75] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3"
          dir="rtl"
        >
          <form
            onSubmit={handleSaveMyProfile}
            className="w-full max-w-md max-h-[90svh] overflow-y-auto bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-3xl p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#2f3744]">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                تعديل ملفي بدليل الكهربائيين
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#181c22] text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!isSubValid && (
              <button
                type="button"
                onClick={() => {
                  setEditOpen(false);
                  onOpenSubscription();
                }}
                className="w-full text-right p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 shrink-0 text-amber-500" />
                <span>
                  حتى يظهر اسمك واللوغو بالمقدمة، فعّل الشهر التجريبي المجاني من هنا!
                </span>
              </button>
            )}

            {/* Independent Cover Photo Picker */}
            <div className="space-y-1.5">
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleImagePick(e.target.files?.[0], 'cover');
                  e.target.value = '';
                }}
              />
              <div className="h-24 rounded-2xl relative bg-gradient-to-l from-blue-700 via-blue-600 to-indigo-700 border border-slate-200 dark:border-[#303947]">
                <div className="absolute inset-0 rounded-2xl overflow-hidden">
                  {draft.coverDataUrl ? (
                    <>
                      <img
                        src={draft.coverDataUrl}
                        alt="غلاف الحساب"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/45 to-transparent" />
                    </>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-white/85 text-[11px] font-bold gap-1.5">
                      <ImagePlus className="w-4 h-4" />
                      <span>صورة الغلاف (منفصلة عن الصورة الشخصية)</span>
                    </div>
                  )}
                </div>
                <CoverMenuButton
                  hasCover={Boolean(draft.coverDataUrl)}
                  canAdjust={Boolean(draft.coverDataUrl?.startsWith('data:'))}
                  onChangeCover={() => coverInputRef.current?.click()}
                  onAdjustCover={() =>
                    setCropModal({ src: draft.coverDataUrl!, kind: 'cover' })
                  }
                  onDeleteCover={() => setDraft((d) => ({ ...d, coverDataUrl: '' }))}
                  className="absolute top-2 left-2 z-20"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleImagePick(e.target.files?.[0], 'photo');
                  e.target.value = '';
                }}
              />
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="w-16 h-16 rounded-2xl border-2 border-dashed border-blue-300 dark:border-blue-500/40 bg-slate-50 dark:bg-[#181c22] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-blue-600 dark:text-blue-400 overflow-hidden cursor-pointer shrink-0"
                >
                  {draft.photoDataUrl ? (
                    <img src={draft.photoDataUrl} alt="me" className="w-full h-full object-cover" />
                  ) : (
                    <>
                      <Camera className="w-4 h-4" />
                      <span>صورتي</span>
                    </>
                  )}
                </button>
                {draft.photoDataUrl && draft.photoDataUrl.startsWith('data:') && (
                  <button
                    type="button"
                    onClick={() => setCropModal({ src: draft.photoDataUrl, kind: 'photo' })}
                    aria-label="تحريك الصورة الشخصية"
                    title="تحريك وضبط الصورة"
                    className="absolute -bottom-1 -left-1 w-6 h-6 rounded-full bg-slate-900/80 text-white border border-white flex items-center justify-center cursor-pointer"
                  >
                    <Move className="w-3 h-3" />
                  </button>
                )}
              </div>

              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleImagePick(e.target.files?.[0], 'logo')}
              />
              <button
                type="button"
                disabled={!isSubValid}
                onClick={() => logoInputRef.current?.click()}
                className="w-16 h-16 rounded-2xl border-2 border-dashed border-amber-300 dark:border-amber-500/40 bg-slate-50 dark:bg-[#181c22] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400 overflow-hidden cursor-pointer shrink-0 disabled:opacity-45"
              >
                {draft.logoDataUrl ? (
                  <img src={draft.logoDataUrl} alt="logo" className="w-full h-full object-cover" />
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>اللوغو</span>
                  </>
                )}
              </button>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                الصور تنضغط تلقائياً قبل الرفع. اللوغو متاح أثناء الاشتراك أو الفترة التجريبية.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-bold">
              <label className="block text-slate-600 dark:text-slate-300">
                الاسم الظاهر
                <input
                  type="text"
                  required
                  value={draft.displayName}
                  onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white"
                />
              </label>

              <label className="block text-slate-600 dark:text-slate-300">
                المحافظة
                <div className="mt-1">
                  <AppSelect
                    value={draft.governorate}
                    onChange={(v) => setDraft((d) => ({ ...d, governorate: v }))}
                    options={IRAQI_GOVERNORATES.map((g) => ({ value: g, label: g }))}
                  />
                </div>
              </label>

              <label className="block text-slate-600 dark:text-slate-300">
                سعر النقطة (د.ع)
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={draft.pointPrice}
                  onChange={(e) => setDraft((d) => ({ ...d, pointPrice: Number(e.target.value) || 0 }))}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-mono-tech"
                />
              </label>

              <label className="block text-slate-600 dark:text-slate-300">
                رقم الهاتف (واتساب / اتصال)
                <input
                  type="tel"
                  value={draft.phone}
                  onChange={(e) => setDraft((d) => ({ ...d, phone: e.target.value }))}
                  placeholder="077..."
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-mono-tech"
                />
              </label>
            </div>

            <label className="flex items-start gap-2 p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/25 border border-blue-200/70 dark:border-blue-800/50 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.publicContactConsent}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, publicContactConsent: e.target.checked }))
                }
                className="mt-0.5 accent-blue-600"
              />
              <span>أوافق صراحةً على نشر رقم هاتفي للعامة حتى يتواصل معي أصحاب المنازل والشركات.</span>
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
              <span>الحالة: متاح حالياً لاستلام العمل</span>
              <input
                type="checkbox"
                checked={draft.isAvailable}
                onChange={(e) => setDraft((d) => ({ ...d, isAvailable: e.target.checked }))}
                className="accent-emerald-600 w-4 h-4"
              />
            </label>

            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
              نبذة عن خبرتك وأعمالك
              <textarea
                rows={2}
                value={draft.bio}
                onChange={(e) => setDraft((d) => ({ ...d, bio: e.target.value }))}
                placeholder="مثال: تأسيس منازل حديثة، لوحات ATS، طاقة شمسية..."
                className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white"
              />
            </label>

            {/* Portfolio Photos */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span>صور الأعمال ({draft.portfolioUrls.length}/6)</span>
                <input
                  ref={portfolioInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleImagePick(e.target.files?.[0], 'portfolio')}
                />
                {draft.portfolioUrls.length < 6 && (
                  <button
                    type="button"
                    onClick={() => portfolioInputRef.current?.click()}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>إضافة صورة</span>
                  </button>
                )}
              </div>
              {draft.portfolioUrls.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {draft.portfolioUrls.map((url, idx) => (
                    <div key={idx} className="relative shrink-0">
                      <img src={url} alt="" className="w-16 h-16 rounded-xl object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) => ({
                            ...d,
                            portfolioUrls: d.portfolioUrls.filter((_, i) => i !== idx),
                          }))
                        }
                        className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>حفظ الملف ونشره</span>
            </button>
          </form>
        </div>
      )}

      {/* Rating Modal */}
      {rateTarget && (
        <div
          className="fixed inset-0 z-[78] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          dir="rtl"
        >
          <form
            onSubmit={handleSubmitRating}
            className="w-full max-w-sm bg-white dark:bg-[#222831] border border-amber-200 dark:border-amber-500/30 rounded-2xl p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                تقييم {rateTarget.displayName}
              </h3>
              <button
                type="button"
                onClick={() => setRateTarget(null)}
                className="p-1 rounded-lg bg-slate-100 dark:bg-[#181c22] text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 py-2">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setRateStars(s)}
                  className="p-1 cursor-pointer"
                >
                  <Star
                    className={`w-7 h-7 ${
                      s <= rateStars ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={rateComment}
              onChange={(e) => setRateComment(e.target.value)}
              placeholder="اكتب رأيك بالعمل والتزام الوقت (اختياري)..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={rateBusy}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {rateBusy ? 'جاري الإرسال...' : 'إرسال التقييم'}
            </button>
          </form>
        </div>
      )}

      {reportTarget && (
        <ReportModal
          targetType="electrician"
          targetId={reportTarget.uid}
          targetTitle={reportTarget.displayName || 'كهربائي'}
          onClose={() => setReportTarget(null)}
        />
      )}

      {cropModal && (
        <ImageCropModal
          imageSrc={cropModal.src}
          aspect={cropModal.kind === 'cover' ? 'cover' : 'avatar'}
          outputWidth={cropModal.kind === 'cover' ? 840 : 420}
          outputQuality={cropModal.kind === 'cover' ? 0.72 : 0.8}
          onConfirm={(croppedDataUrl) => {
            if (cropModal.kind === 'cover') {
              setDraft((d) => ({ ...d, coverDataUrl: croppedDataUrl }));
            } else {
              setDraft((d) => ({ ...d, photoDataUrl: croppedDataUrl }));
            }
            setCropModal(null);
          }}
          onCancel={() => setCropModal(null)}
        />
      )}
    </div>
  );
};
