import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Camera,
  Check,
  EyeOff,
  Inbox,
  Loader2,
  Package,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CompanyInventoryItem,
  IRAQI_GOVERNORATES,
  isSubscriptionValid,
  MARKET_CATEGORIES,
  ServiceRequest,
  SubscriptionRecord,
} from '../types/roles';
import {
  deleteMarketListing,
  listIncomingServiceRequests,
  listMyMarketListings,
  loadLocalCompanyInventory,
  saveLocalCompanyInventory,
  saveMarketListing,
  toggleMarketListingActive,
  updateServiceRequestStatus,
} from '../services/firestoreMarketplace';
import { compressWorkshopImage } from '../utils/notesFaultsStore';
import { AppSelect } from './AppSelect';
import { InlineCalcInput } from './InlineCalcInput';

interface CompanyInventoryWorkspaceProps {
  initialTab?: 'inventory' | 'manage' | 'orders';
  authUser: User | null;
  companyName: string;
  defaultPhone: string;
  defaultGovernorate: string;
  subscription: SubscriptionRecord | null;
  onOpenSubscription: () => void;
}

export const CompanyInventoryWorkspace: React.FC<CompanyInventoryWorkspaceProps> = ({
  initialTab = 'inventory',
  authUser,
  companyName,
  defaultPhone,
  defaultGovernorate,
  subscription,
  onOpenSubscription,
}) => {
  const [tab, setTab] = useState<'inventory' | 'manage' | 'orders'>(initialTab);
  const [items, setItems] = useState<CompanyInventoryItem[]>(() => loadLocalCompanyInventory());
  const [publishedIds, setPublishedIds] = useState<Record<string, boolean>>({});
  const [orders, setOrders] = useState<ServiceRequest[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [phoneConsent, setPhoneConsent] = useState(false);

  const [formName, setFormName] = useState('');
  const [formCat, setFormCat] = useState<string>(MARKET_CATEGORIES[1]);
  const [formPrice, setFormPrice] = useState('');
  const [formQty, setFormQty] = useState('1');
  const [formUnit, setFormUnit] = useState('قطعة');
  const [formGov, setFormGov] = useState(defaultGovernorate || 'بغداد');
  const [formPhone, setFormPhone] = useState(defaultPhone || '');
  const [formDesc, setFormDesc] = useState('');
  const [formPhoto, setFormPhoto] = useState('');

  const isSubValid = isSubscriptionValid(subscription);

  const showMsg = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!authUser) return;
    let mounted = true;
    (async () => {
      setLoadingCloud(true);
      try {
        const [myListings, incoming] = await Promise.all([
          listMyMarketListings(authUser.uid),
          listIncomingServiceRequests(authUser.uid),
        ]);
        if (!mounted) return;
        const map: Record<string, boolean> = {};
        myListings.forEach((l) => {
          map[l.id] = l.active;
        });
        setPublishedIds(map);
        setOrders(incoming);
      } catch {
        // ignore offline
      } finally {
        if (mounted) setLoadingCloud(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [authUser]);

  const handlePhotoPick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const url = await compressWorkshopImage(file, 640, 0.72);
      setFormPhoto(url);
    } catch {
      showMsg('تعذر ضغط الصورة');
    }
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) return;
    const nextItem: CompanyInventoryItem = {
      id: `citem_${Date.now()}`,
      ownerUid: authUser?.uid || 'local',
      companyName: companyName || 'شركة كهربائيات',
      name: formName.trim(),
      category: formCat,
      priceIqd: Math.max(0, Number(formPrice) || 0),
      quantity: Math.max(0, Number(formQty) || 0),
      unit: formUnit.trim() || 'قطعة',
      governorate: formGov,
      phone: formPhone.trim(),
      publicContactConsent: phoneConsent,
      description: formDesc.trim(),
      photoDataUrl: formPhoto,
      isPublished: false,
      updatedAt: Date.now(),
    };
    const next = [nextItem, ...items];
    setItems(next);
    saveLocalCompanyInventory(next);
    setFormName('');
    setFormPrice('');
    setFormQty('1');
    setFormDesc('');
    setFormPhoto('');
    setAddOpen(false);
    showMsg('تم إضافة المادة لجرد الشركة');
  };

  const handlePublishToMarket = async (item: CompanyInventoryItem) => {
    if (!authUser) {
      showMsg('سجّل دخولك بحساب Google أولاً للنشر في السوق');
      return;
    }
    if (!isSubValid) {
      onOpenSubscription();
      return;
    }
    const listingId = item.publishedListingId || `mkt_${item.id}`;
    try {
      await saveMarketListing({
        id: listingId,
        ownerUid: authUser.uid,
        companyName: item.companyName || companyName || 'شركة كهربائيات',
        inventoryItemId: item.id,
        title: item.name,
        category: item.category,
        priceIqd: item.priceIqd,
        quantity: item.quantity,
        unit: item.unit,
        governorate: item.governorate,
        phone: item.publicContactConsent ? item.phone : '',
        description: item.description,
        photoDataUrl: item.photoDataUrl,
        photoModerationStatus: item.photoDataUrl ? 'pending' : 'none',
        active: true,
        subscriptionActive: true,
        subscriptionExpiresAt: subscription?.expiresAt ?? Date.now() + 30 * 86400000,
        updatedAt: Date.now(),
      });
      const next = items.map((x) =>
        x.id === item.id ? { ...x, isPublished: true, publishedListingId: listingId } : x
      );
      setItems(next);
      saveLocalCompanyInventory(next);
      setPublishedIds((m) => ({ ...m, [listingId]: true }));
      showMsg(
        item.photoDataUrl
          ? 'تم نشر المادة — الصورة بانتظار موافقة المشرف قبل ظهورها للعامة'
          : 'تم نشر المادة في السوق بنجاح!'
      );
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر نشر المادة');
    }
  };

  const handleUnpublish = async (item: CompanyInventoryItem) => {
    const listingId = item.publishedListingId || `mkt_${item.id}`;
    try {
      await toggleMarketListingActive(listingId, false);
      const next = items.map((x) => (x.id === item.id ? { ...x, isPublished: false } : x));
      setItems(next);
      saveLocalCompanyInventory(next);
      setPublishedIds((m) => ({ ...m, [listingId]: false }));
      showMsg('تم إخفاء المنشور مؤقتاً');
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'تعذر التحديث');
    }
  };

  const handleDeleteItem = async (item: CompanyInventoryItem) => {
    const next = items.filter((x) => x.id !== item.id);
    setItems(next);
    saveLocalCompanyInventory(next);
    if (item.publishedListingId && authUser) {
      await deleteMarketListing(item.publishedListingId).catch(() => undefined);
    }
    showMsg('تم حذف المادة');
  };

  const publishedItems = items.filter((x) => x.isPublished || publishedIds[`mkt_${x.id}`]);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Tabs */}
      <div className="shrink-0 px-3 sm:px-4 pt-3 pb-2 bg-white/90 dark:bg-[#121215] border-b border-blue-200/70 dark:border-[#26262b]">
        <div className="max-w-3xl mx-auto flex items-center gap-2">
          <div className="flex-1 grid grid-cols-3 gap-1 bg-slate-100 dark:bg-[#000000] p-1 rounded-xl text-xs font-extrabold">
            {(
              [
                ['inventory', 'جرد الشركة'],
                ['manage', `المنشورات (${publishedItems.length})`],
                ['orders', `الطلبات (${orders.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-2 rounded-lg cursor-pointer transition-colors ${
                  tab === id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'inventory' && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              title="إضافة مادة جديدة"
              aria-label="إضافة مادة جديدة"
              className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5">
          <Check className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3 pb-24">
        <div className="max-w-3xl mx-auto space-y-3">
          {!isSubValid && (
            <button
              type="button"
              onClick={onOpenSubscription}
              className="w-full text-right p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/80 dark:border-amber-500/40 flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
                <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  للنشر في السوق العام، فعّل اشتراك الشركة الشهري عبر كي كارد.
                  <span className="block text-[10px] font-semibold opacity-80">
                    منشوراتك السابقة لا تُحذف، بل تختفي مؤقتاً وتعود فوراً عند التجديد.
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-extrabold shrink-0">
                اشتراك
              </span>
            </button>
          )}

          {loadingCloud && (
            <div className="flex items-center gap-2 text-xs font-bold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري المزامنة...</span>
            </div>
          )}

          {tab === 'orders' ? (
            orders.length === 0 ? (
              <div className="bg-white dark:bg-[#121215] border border-dashed border-slate-300 dark:border-[#26262b] rounded-2xl p-8 text-center space-y-2">
                <Inbox className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="font-display text-sm font-extrabold text-slate-800 dark:text-white">
                  لا توجد طلبات أو رسائل واردة بعد
                </div>
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      {ord.title}
                    </div>
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
                      {ord.governorate}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{ord.details}</p>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-500 pt-1 border-t border-slate-100 dark:border-[#26262b]">
                    <span>
                      {ord.fromName} · <span className="font-mono-tech">{ord.fromPhone}</span>
                    </span>
                    {ord.status !== 'done' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateServiceRequestStatus(ord.id, 'done').catch(() => undefined);
                          setOrders((prev) =>
                            prev.map((x) => (x.id === ord.id ? { ...x, status: 'done' } : x))
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white cursor-pointer"
                      >
                        تم التواصل
                      </button>
                    )}
                  </div>
                </div>
              ))
            )
          ) : (
            (tab === 'inventory' ? items : publishedItems).length === 0 ? (
              <div className="bg-white dark:bg-[#121215] border border-dashed border-slate-300 dark:border-[#26262b] rounded-2xl p-8 text-center space-y-2">
                <Package className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="font-display text-sm font-extrabold text-slate-800 dark:text-white">
                  {tab === 'inventory' ? 'جرد الشركة فارغ' : 'لا توجد منشورات حالياً'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  أضف مواد الشركة مع صورها وأسعارها وانشرها بالسوق بضغطة واحدة.
                </p>
              </div>
            ) : (
              (tab === 'inventory' ? items : publishedItems).map((item) => {
                const isPub = Boolean(item.isPublished || publishedIds[`mkt_${item.id}`]);
                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-3 flex items-center gap-3"
                  >
                    <div className="w-16 h-16 rounded-xl bg-slate-100 dark:bg-[#000000] overflow-hidden flex items-center justify-center shrink-0">
                      {item.photoDataUrl ? (
                        <img src={item.photoDataUrl} alt={item.name} className="w-full h-full object-cover" />
                      ) : (
                        <Package className="w-6 h-6 text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="text-xs font-mono-tech font-extrabold text-emerald-600 dark:text-emerald-400">
                        {item.priceIqd.toLocaleString()} د.ع · كمية: {item.quantity} {item.unit}
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        {item.category} · {item.governorate} · {isPub ? 'منشور بالسوق' : 'مسودة داخل الجرد'}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1.5 shrink-0">
                      {isPub ? (
                        <button
                          type="button"
                          onClick={() => void handleUnpublish(item)}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#000000] text-slate-700 dark:text-slate-200 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>إخفاء</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handlePublishToMarket(item)}
                          title="نشر في السوق"
                          aria-label="نشر في السوق"
                          className="w-8 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteItem(item)}
                        title="حذف المادة"
                        aria-label="حذف المادة"
                        className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )
          )}
        </div>
      </div>

      {/* Add Material Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-[75] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3"
          dir="rtl"
        >
          <form
            onSubmit={handleAddItem}
            className="w-full max-w-md max-h-[90svh] overflow-y-auto bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-3xl p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-[#26262b]">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                إضافة مادة لجرد الشركة
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#000000] text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handlePhotoPick(e.target.files?.[0])}
              />
              <div className="w-16 h-16 rounded-2xl border-2 border-dashed border-emerald-300 bg-slate-50 dark:bg-[#000000] flex flex-col items-center justify-center text-[10px] font-bold text-emerald-600 overflow-hidden shrink-0">
                {formPhoto ? (
                  <img src={formPhoto} alt="" className="w-full h-full object-cover" />
                ) : (
                  <>
                    <Camera className="w-4 h-4" />
                    <span>صورة</span>
                  </>
                )}
              </div>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                اضغط لإرفاق صورة المادة (تنضغط تلقائياً).
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-bold">
              <label className="sm:col-span-2 block text-slate-600 dark:text-slate-300">
                اسم المادة
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="مثال: كيبل 4 ملم تركي 100 متر"
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white"
                />
              </label>

              <label className="block text-slate-600 dark:text-slate-300">
                الصنف
                <div className="mt-1">
                  <AppSelect
                    value={formCat}
                    onChange={setFormCat}
                    options={MARKET_CATEGORIES.filter((c) => c !== 'الكل').map((c) => ({
                      value: c,
                      label: c,
                    }))}
                  />
                </div>
              </label>

              <label className="block text-slate-600 dark:text-slate-300">
                المحافظة
                <div className="mt-1">
                  <AppSelect
                    value={formGov}
                    onChange={setFormGov}
                    options={IRAQI_GOVERNORATES.map((g) => ({ value: g, label: g }))}
                  />
                </div>
              </label>

              <label className="block text-slate-600 dark:text-slate-300">
                السعر (د.ع)
                <InlineCalcInput
                  required
                  min={0}
                  value={formPrice}
                  onChangeValue={setFormPrice}
                  className="mt-1"
                  inputClassName="pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech"
                />
              </label>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="block text-slate-600 dark:text-slate-300">
                  الكمية
                  <InlineCalcInput
                    min={0}
                    value={formQty}
                    onChangeValue={setFormQty}
                    className="mt-1"
                    inputClassName="pr-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech"
                  />
                </label>
                <label className="block text-slate-600 dark:text-slate-300">
                  الوحدة
                  <input
                    type="text"
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value)}
                    className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <label className="sm:col-span-2 block text-slate-600 dark:text-slate-300">
                رقم التواصل / واتساب
                <input
                  type="tel"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="077..."
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech"
                />
              </label>
            </div>

            <label className="flex items-start gap-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-800/50 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={phoneConsent}
                onChange={(e) => setPhoneConsent(e.target.checked)}
                className="mt-0.5 accent-emerald-600"
              />
              <span>أوافق صراحةً على نشر رقم الشركة مع هذا الإعلان في السوق.</span>
            </label>

            <textarea
              rows={2}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              placeholder="وصف مختصر للمادة / المنشأ / الضمان..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-xs text-slate-900 dark:text-white"
            />

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
            >
              حفظ في جرد الشركة
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
