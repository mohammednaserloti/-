import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Flag,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Search,
  Store,
} from 'lucide-react';
import {
  IRAQI_GOVERNORATES,
  isSubscriptionValid,
  MARKET_CATEGORIES,
  MarketListing,
  sanitizeIraqPhoneForWa,
} from '../types/roles';
import { listMarketListings } from '../services/firestoreMarketplace';
import { AppSelect } from './AppSelect';
import { ReportModal } from './ReportModal';

interface MarketWorkspaceProps {
  onOpenCompanyManage?: () => void;
  showManageShortcut?: boolean;
}

export const MarketWorkspace: React.FC<MarketWorkspaceProps> = ({
  onOpenCompanyManage,
  showManageShortcut = false,
}) => {
  const [listings, setListings] = useState<MarketListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [govFilter, setGovFilter] = useState('الكل');
  const [catFilter, setCatFilter] = useState('الكل');
  const [maxPrice, setMaxPrice] = useState('');
  const [reportTarget, setReportTarget] = useState<MarketListing | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const items = await listMarketListings(100);
        if (mounted) setListings(items);
      } catch {
        // offline fallback
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const visibleListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    const maxP = Number(maxPrice) || 0;
    return listings.filter((item) => {
      // Automatically hide listings of expired company subscriptions (do NOT delete them)
      if (!item.active || !isSubscriptionValid(item)) return false;
      if (govFilter !== 'الكل' && item.governorate !== govFilter) return false;
      if (catFilter !== 'الكل' && item.category !== catFilter) return false;
      if (maxP > 0 && item.priceIqd > maxP) return false;
      if (
        q &&
        !`${item.title} ${item.companyName} ${item.category} ${item.description}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [listings, search, govFilter, catFilter, maxPrice]);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Filter Bar */}
      <div className="shrink-0 px-3 sm:px-4 pt-3 pb-2.5 bg-white/90 dark:bg-[#222831] border-b border-blue-200/70 dark:border-[#303947] space-y-2">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-[160px] flex items-center gap-2 bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#303947] rounded-xl px-3 py-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث عن مادة أو شركة..."
              className="flex-1 bg-transparent text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          {showManageShortcut && onOpenCompanyManage && (
            <button
              type="button"
              onClick={onOpenCompanyManage}
              title="إدارة منشوراتي"
              aria-label="إدارة منشوراتي"
              className="w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shrink-0 flex items-center justify-center"
            >
              <Package className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="max-w-3xl mx-auto grid grid-cols-3 gap-2">
          <AppSelect
            value={govFilter}
            onChange={setGovFilter}
            options={['الكل', ...IRAQI_GOVERNORATES].map((g) => ({ value: g, label: g }))}
          />
          <AppSelect
            value={catFilter}
            onChange={setCatFilter}
            options={MARKET_CATEGORIES.map((c) => ({ value: c, label: c }))}
          />
          <input
            type="number"
            min={0}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="أعلى سعر (د.ع)"
            className="w-full px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#303947] text-xs font-mono-tech font-bold text-slate-900 dark:text-white focus:outline-none"
          />
        </div>
      </div>

      {/* Listings Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3 pb-24">
        <div className="max-w-3xl mx-auto space-y-3">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs font-bold text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري تحميل السوق...</span>
            </div>
          ) : visibleListings.length === 0 ? (
            <div className="bg-white dark:bg-[#222831] border border-dashed border-slate-300 dark:border-[#303947] rounded-2xl p-8 text-center space-y-2">
              <Store className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="font-display text-sm font-extrabold text-slate-800 dark:text-white">
                ماكو مواد منشورة مطابقة حالياً
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                الشركات المشتركة تكدر تنشر موادها من قسم «جرد الشركة» بضغطة واحدة.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visibleListings.map((item) => {
                const wa = sanitizeIraqPhoneForWa(item.phone);
                return (
                  <article
                    key={item.id}
                    className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl overflow-hidden shadow-xs flex flex-col"
                  >
                    <div className="h-36 bg-slate-100 dark:bg-[#181c22] relative flex items-center justify-center">
                      {item.photoDataUrl ? (
                        <img
                          src={item.photoDataUrl}
                          alt={item.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Package className="w-10 h-10 text-slate-300 dark:text-slate-600" />
                      )}
                      <button
                        type="button"
                        onClick={() => setReportTarget(item)}
                        title="إبلاغ عن الإعلان"
                        className="absolute top-2 left-2 p-1.5 rounded-xl bg-black/50 hover:bg-rose-600 text-white cursor-pointer"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg bg-black/60 text-white text-[10px] font-bold">
                        {item.category}
                      </span>
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                      <div className="space-y-1">
                        <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white line-clamp-1">
                          {item.title}
                        </h3>
                        <div className="font-mono-tech text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                          {Number(item.priceIqd || 0).toLocaleString()} د.ع
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
                            / {item.unit || 'قطعة'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Building2 className="w-3 h-3 text-blue-500" />
                            {item.companyName}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-rose-500" />
                            {item.governorate}
                          </span>
                          <span className="font-mono-tech">الكمية: {item.quantity}</span>
                        </div>
                        {item.description && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                            {item.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-[#2f3744]">
                        {item.phone ? (
                          <>
                            <a
                              href={`tel:${item.phone}`}
                              className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold flex items-center justify-center gap-1"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>اتصال</span>
                            </a>
                            {wa && (
                              <a
                                href={`https://wa.me/${wa}?text=${encodeURIComponent(
                                  `السلام عليكم، أستفسر عن: ${item.title} (${item.priceIqd.toLocaleString()} د.ع)`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>واتساب</span>
                              </a>
                            )}
                          </>
                        ) : (
                          <div className="flex-1 text-[11px] font-bold text-slate-400">
                            الاتفاق مباشرة مع البائع
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {reportTarget && (
        <ReportModal
          targetType="market_listing"
          targetId={reportTarget.id}
          targetTitle={reportTarget.title}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};
