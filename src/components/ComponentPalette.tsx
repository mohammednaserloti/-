import React, { useMemo, useRef, useState } from 'react';
import {
  Info,
  Search,
  X,
} from 'lucide-react';
import {
  CATALOG_ITEMS,
  getCatalogItemImageFile,
  getCatalogItemImageUrl,
  getCatalogLibraryStats,
  mapCatalogIdToCanvasType,
} from '../data/assets';
import {
  CATALOG_CATEGORIES,
  type CatalogCategory,
  type CatalogItem,
} from '../data/catalogManifest';
import { COMPONENT_CATALOG } from '../data/componentCatalog';
import { ElementFullInfo } from '../data/elementNames';
import { ComponentCategory, ComponentType } from '../types/circuit';
import { PureDevicePreviewOverlay } from './HomeDeviceSimulator';

interface ComponentPaletteProps {
  viewMode: 'iec' | 'realistic';
  onAddComponent: (type: ComponentType, catalogId?: string) => void;
  onClose?: () => void;
}

type PaletteGroupKey = 'all' | CatalogCategory;

const LEGACY_CATEGORY_LABELS_AR: Record<ComponentCategory, string> = {
  switches: 'مفاتيح كهربائية',
  protection: 'قواطع وحماية',
  control: 'أجهزة تحكم وريلاي',
  loads: 'أحمال ومحركات',
  sources: 'مصادر تغذية',
  meters: 'أجهزة قياس وعدادات',
  panel: 'مستلزمات اللوحة',
  fire: 'نظام إنذار الحريق',
};

/**
 * Kept for CircuitCanvas backward compatibility so existing saved projects,
 * exercises, and challenges continue to display info safely without crashing.
 */
export function buildCatalogElementInfo(type: ComponentType): ElementFullInfo {
  const item = COMPONENT_CATALOG[type];
  return {
    id: item.type,
    shortCode: item.iecCode,
    fullNameAr: item.nameAr,
    enName: item.nameEn,
    categoryAr: LEGACY_CATEGORY_LABELS_AR[item.category],
    functionAr: item.shortDescAr,
    howItWorksAr: item.howItWorksAr,
    extraSpecAr: item.ratedHint,
    wiringAr: item.wiringGuideAr,
    wiringNotesAr: item.wiringGuideAr,
    safetyTipAr: item.safetyTipAr,
    artworkKind: item.type,
    imageUrl: item.imageUrl,
    pins: item.terminals.map((t) => ({ pin: t.label, desc: t.hintAr })),
  };
}

interface CatalogSideDetailsPanelProps {
  item: CatalogItem | null;
  onClose: () => void;
  onPreview: (catalogId: string) => void;
}

/**
 * Compact, neat side dropdown panel positioned directly next to the elements list
 * (to its left in RTL) so the user can glance at details and dismiss effortlessly.
 */
const CatalogSideDetailsPanel: React.FC<CatalogSideDetailsPanelProps> = ({
  item,
  onClose,
  onPreview,
}) => {
  const [view, setView] = useState<'front' | 'rear'>('front');
  React.useEffect(() => {
    setView('front');
  }, [item?.id]);

  if (!item) return null;
  const hasRear = item.images.length > 1;
  const activeView: 'front' | 'rear' = hasRear ? view : 'front';
  const activeUrl = getCatalogItemImageUrl(item, activeView);
  const activeFile = getCatalogItemImageFile(item, activeView);

  return (
    <div
      dir="rtl"
      onClick={(e) => e.stopPropagation()}
      className="fixed sm:absolute top-[52px] sm:top-0 left-2 sm:left-auto sm:right-[calc(100%+6px)] z-[260] w-[min(calc(100vw-15rem),16.5rem)] min-w-[205px] max-w-[280px] sm:w-[272px] max-h-[66vh] flex flex-col rounded-2xl bg-white/98 dark:bg-[#1a202a]/98 backdrop-blur-md border border-blue-300 dark:border-[#3c495e] shadow-2xl overflow-hidden animate-popover-in"
    >
      {/* Compact Header */}
      <div className="px-2.5 py-2 bg-[#f4f8ff] dark:bg-[#141922] border-b border-blue-100 dark:border-[#2a3342] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-[9.5px] font-bold text-blue-600 dark:text-blue-400 truncate">
            {item.categoryLabel}
          </div>
          <div className="text-[11.5px] font-extrabold text-slate-900 dark:text-white truncate">
            {item.titleAr}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق التفاصيل"
          title="إغلاق التفاصيل"
          className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-[#2a3342] hover:bg-rose-500 hover:text-white text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="p-2.5 space-y-2 overflow-y-auto flex-1 min-h-0 overscroll-contain text-[11px]">
        <div className="relative">
          <button
            type="button"
            onClick={() => onPreview(item.id)}
            title="اضغط للتفاعل مع العنصر بحجم كامل"
            className="relative w-full h-32 rounded-xl bg-slate-50 dark:bg-[#10141c] border border-slate-200 dark:border-[#2d3646] hover:border-blue-400 p-2 flex items-center justify-center overflow-hidden cursor-pointer transition-colors"
          >
            {activeUrl ? (
              <img
                src={activeUrl}
                alt={item.titleAr}
                draggable={false}
                className="w-full h-full object-contain drop-shadow-sm"
              />
            ) : (
              <div className="text-[9.5px] font-mono-tech text-slate-400 text-center" dir="ltr">
                {activeFile}
              </div>
            )}
          </button>
          {hasRear && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setView((v) => (v === 'front' ? 'rear' : 'front'));
              }}
              className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-slate-900/80 hover:bg-blue-600 text-white text-[9.5px] font-bold cursor-pointer transition-colors"
            >
              {activeView === 'front' ? 'إظهار الظهر' : 'إظهار الوجه'}
            </button>
          )}
        </div>

        {item.viewNote && (
          <div className="rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 px-2 py-1 text-[10px] font-bold text-amber-800 dark:text-amber-300">
            {item.viewNote === 'front-only'
              ? 'الواجهة الأمامية فقط — أرسل الصورة الخلفية لربطها معاً.'
              : 'الواجهة الخلفية فقط — أرسل الصورة الأمامية لربطها معاً.'}
          </div>
        )}

        <div className="space-y-0.5">
          <div className="text-[10px] font-mono-tech font-bold text-slate-500 dark:text-slate-400 truncate" dir="ltr">
            {item.titleEn}
          </div>
          <div className="text-[10px] font-mono-tech font-extrabold text-sky-700 dark:text-sky-300" dir="ltr">
            {item.spec}
          </div>
        </div>

        <div className="rounded-xl bg-blue-50/90 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/50 p-2 space-y-0.5">
          <div className="text-[9.5px] font-extrabold text-blue-700 dark:text-blue-300">
            الوظيفة
          </div>
          <p className="leading-relaxed font-semibold text-slate-800 dark:text-slate-100">
            {item.purposeAr}
          </p>
        </div>

        <div className="rounded-xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 p-2 space-y-0.5">
          <div className="text-[9.5px] font-extrabold text-emerald-700 dark:text-emerald-300">
            طريقة الربط
          </div>
          <p className="leading-relaxed font-semibold text-slate-800 dark:text-slate-100">
            {item.wiringAr}
          </p>
        </div>

        <div className="rounded-xl bg-indigo-50/90 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/50 p-2 space-y-0.5">
          <div className="text-[9.5px] font-extrabold text-indigo-700 dark:text-indigo-300">
            مبدأ العمل
          </div>
          <p className="leading-relaxed font-semibold text-slate-800 dark:text-slate-100">
            {item.workingAr}
          </p>
        </div>

        <div className="rounded-xl bg-slate-100 dark:bg-[#141820] border border-slate-200 dark:border-[#2a3340] p-2 space-y-1">
          <div className="text-[9.5px] font-extrabold text-slate-700 dark:text-slate-300">
            الأطراف ({item.terminals.length})
          </div>
          <div className="flex flex-wrap gap-1" dir="ltr">
            {item.terminals.map((t, idx) => (
              <span
                key={`${t}-${idx}`}
                className="px-1.5 py-0.5 rounded bg-white dark:bg-[#232b36] border border-slate-300 dark:border-slate-600 font-mono-tech text-[9.5px] font-extrabold text-sky-700 dark:text-sky-300"
              >
                {t}
              </span>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
};

export const ComponentPalette: React.FC<ComponentPaletteProps> = ({
  onAddComponent,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<PaletteGroupKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [detailsItem, setDetailsItem] = useState<CatalogItem | null>(null);
  const [previewCatalogId, setPreviewCatalogId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const stats = useMemo(() => getCatalogLibraryStats(), []);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return CATALOG_ITEMS.filter((item) => {
      if (activeTab !== 'all' && item.category !== activeTab) return false;
      if (!q) return true;
      return (
        item.titleAr.toLowerCase().includes(q) ||
        item.titleEn.toLowerCase().includes(q) ||
        item.spec.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [activeTab, searchQuery]);

  const handleSelectTab = (key: PaletteGroupKey) => {
    setActiveTab(key);
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  const handleAddToCanvas = (item: CatalogItem) => {
    const mappedType = mapCatalogIdToCanvasType(item.id);
    onAddComponent(mappedType, item.id);
  };

  return (
    <aside className="relative flex flex-col h-full max-h-full min-h-0 w-full select-none overflow-visible">
      {/* Main Palette Card */}
      <div className="flex flex-col h-full max-h-full min-h-0 w-full bg-white dark:bg-[#1e242e] rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="px-2.5 py-2 border-b border-blue-100 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#171c24] flex items-center justify-between gap-1.5 shrink-0">
          <h2 className="text-[11.5px] font-extrabold text-slate-900 dark:text-white truncate">
            مكتبة العناصر ({visibleItems.length}/{stats.totalItems})
          </h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="إغلاق القائمة"
              aria-label="إغلاق القائمة"
              className="flex items-center justify-center w-6 h-6 rounded-lg bg-slate-200 dark:bg-[#2b3340] hover:bg-slate-300 dark:hover:bg-[#384354] text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Search Box */}
        <div className="shrink-0 px-2 pt-1.5 pb-1 bg-[#f8fbff] dark:bg-[#181d25]">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث عن عنصر..."
              className="w-full h-7 pr-7 pl-2 rounded-lg bg-white dark:bg-[#12161d] border border-blue-100 dark:border-[#2e3848] text-[10.5px] font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Category Tabs */}
        <div className="shrink-0 flex flex-nowrap overflow-x-auto no-scrollbar gap-1 px-2 py-1.5 border-b border-blue-100/80 dark:border-[#2a3340] bg-[#f8fbff] dark:bg-[#181d25]">
          {CATALOG_CATEGORIES.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`shrink-0 px-2 py-1 rounded-lg text-[10px] font-extrabold cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-[#232b36] text-slate-600 dark:text-slate-300 border border-blue-100 dark:border-[#323d4d]'
                }`}
              >
                {tab.labelAr}
              </button>
            );
          })}
        </div>

        {/* Clean Catalog List: ONLY Image + Arabic Name + Info Icon */}
        <div
          ref={listRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1.5 space-y-1 touch-pan-y"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {visibleItems.length === 0 ? (
            <div className="text-center py-8 text-[11px] font-bold text-slate-500">
              {CATALOG_ITEMS.length === 0 ? 'لا توجد عناصر حالياً' : 'لا توجد عناصر مطابقة للبحث'}
            </div>
          ) : (
            visibleItems.map((item) => {
              const imgUrl = getCatalogItemImageUrl(item, 'front');
              const mappedType = mapCatalogIdToCanvasType(item.id);
              const isDetailsOpen = detailsItem?.id === item.id;
              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-electric-component', mappedType);
                    e.dataTransfer.setData('application/x-catalog-id', item.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  className={`group flex items-center gap-1.5 w-full text-right p-1 rounded-xl border transition-all ${
                    isDetailsOpen
                      ? 'border-blue-500 bg-blue-50/90 dark:bg-blue-950/35'
                      : 'border-transparent hover:border-blue-400 bg-[#f8fbff] dark:bg-[#12161d]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleAddToCanvas(item)}
                    title={`اضغط لإضافة ${item.titleAr} إلى اللوحة`}
                    className="flex-1 min-w-0 flex items-center gap-2 text-right cursor-pointer active:scale-[0.98]"
                  >
                    <div className="w-10 h-10 shrink-0 rounded-lg bg-white/95 dark:bg-[#1a1f29] border border-slate-200 dark:border-[#3b4658] p-0.5 flex items-center justify-center overflow-hidden">
                      {imgUrl ? (
                        <img
                          src={imgUrl}
                          alt={item.titleAr}
                          loading="lazy"
                          draggable={false}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-[7px] font-extrabold text-slate-400 text-center">
                          ...
                        </span>
                      )}
                    </div>
                    <span className="flex-1 min-w-0 text-[11px] font-extrabold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                      {item.titleAr}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDetailsItem((cur) => (cur?.id === item.id ? null : item));
                    }}
                    title="التفاصيل"
                    aria-label={`تفاصيل ${item.titleAr}`}
                    className={`w-7 h-7 shrink-0 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                      isDetailsOpen
                        ? 'bg-sky-600 border-sky-500 text-white'
                        : 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-700/50 text-sky-600 dark:text-sky-300 hover:bg-sky-600 hover:text-white'
                    }`}
                  >
                    <Info className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Compact Side Details Dropdown right beside the elements list */}
      <CatalogSideDetailsPanel
        item={detailsItem}
        onClose={() => setDetailsItem(null)}
        onPreview={(id) => setPreviewCatalogId(id)}
      />

      {/* Pure Component-Only Interactive Fullscreen Preview */}
      <PureDevicePreviewOverlay
        catalogId={previewCatalogId}
        onClose={() => setPreviewCatalogId(null)}
      />
    </aside>
  );
};
