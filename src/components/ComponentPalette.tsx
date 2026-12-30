import React, { useRef, useState } from 'react';
import { Info, Plus, X } from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/componentCatalog';
import { ComponentCategory, ComponentType } from '../types/circuit';
import { ElementFullInfo } from '../data/elementNames';
import { ElementDetailsModal } from './LongPressTooltip';

interface ComponentPaletteProps {
  viewMode: 'iec' | 'realistic';
  onAddComponent: (type: ComponentType) => void;
  onClose?: () => void;
}

type PaletteGroupKey = 'all' | ComponentCategory;

const PALETTE_TABS: { key: PaletteGroupKey; label: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'switches', label: 'مفاتيح' },
  { key: 'protection', label: 'حماية' },
  { key: 'control', label: 'تحكم' },
  { key: 'loads', label: 'أحمال' },
  { key: 'sources', label: 'مصادر' },
  { key: 'meters', label: 'قياس' },
  { key: 'panel', label: 'لوحات' },
  { key: 'fire', label: 'حريق' },
];

const CATEGORY_LABELS_AR: Record<ComponentCategory, string> = {
  switches: 'مفاتيح كهربائية',
  protection: 'قواطع وحماية',
  control: 'أجهزة تحكم وريلاي',
  loads: 'أحمال ومحركات',
  sources: 'مصادر تغذية',
  meters: 'أجهزة قياس وعدادات',
  panel: 'مستلزمات اللوحة',
  fire: 'نظام إنذار الحريق',
};

export function buildCatalogElementInfo(type: ComponentType): ElementFullInfo {
  const item = COMPONENT_CATALOG[type];
  return {
    id: item.type,
    shortCode: item.iecCode,
    fullNameAr: item.nameAr,
    enName: item.nameEn,
    categoryAr: CATEGORY_LABELS_AR[item.category],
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

export const ComponentPalette: React.FC<ComponentPaletteProps> = ({
  onAddComponent,
  onClose,
}) => {
  const items = Object.values(COMPONENT_CATALOG);
  const [activeTab, setActiveTab] = useState<PaletteGroupKey>('all');
  const [detailsInfo, setDetailsInfo] = useState<ElementFullInfo | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const visibleItems =
    activeTab === 'all'
      ? items
      : items.filter((item) => item.category === activeTab);

  const handleSelectTab = (key: PaletteGroupKey) => {
    setActiveTab(key);
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  return (
    <aside className="flex flex-col h-full max-h-full min-h-0 w-full bg-white dark:bg-[#1e242e] select-none overflow-hidden">
      <div className="px-2.5 py-1.5 border-b border-blue-100 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#171c24] flex items-center justify-between gap-1.5 shrink-0">
        <h2 className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
          العناصر ({visibleItems.length})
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

      {/* Category tabs */}
      <div className="shrink-0 flex flex-nowrap overflow-x-auto no-scrollbar gap-1 px-2 py-1.5 border-b border-blue-100/80 dark:border-[#2a3340] bg-[#f8fbff] dark:bg-[#181d25]">
        {PALETTE_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleSelectTab(tab.key)}
              className={`shrink-0 px-2 py-1 rounded-lg text-[10px] font-extrabold cursor-pointer transition-colors ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white dark:bg-[#232b36] text-slate-600 dark:text-slate-300 border border-blue-100 dark:border-[#323d4d]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Scrollable elements list showing exact unaltered PDF photos */}
      <div
        ref={listRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-1.5 space-y-1 touch-pan-y"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {visibleItems.map((item) => (
          <div
            key={item.type}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-electric-component', item.type);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            className="group flex items-center gap-1.5 w-full text-right p-1 rounded-lg border border-transparent hover:border-blue-400 bg-[#f8fbff] dark:bg-[#121215] transition-all"
          >
            <button
              type="button"
              onClick={() => onAddComponent(item.type)}
              title={item.shortDescAr}
              className="flex-1 min-w-0 flex items-center gap-1.5 text-right cursor-pointer active:scale-[0.98]"
            >
              <div className="w-10 h-10 shrink-0 rounded-md bg-white border border-slate-200 dark:border-[#3b4658] p-0.5 flex items-center justify-center overflow-hidden">
                <img
                  src={item.imageUrl}
                  alt={item.nameAr}
                  loading="lazy"
                  draggable={false}
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[10.5px] font-extrabold text-slate-900 dark:text-slate-100 truncate leading-tight">
                  {item.nameAr}
                </div>
                <div className="text-[9px] font-mono-tech font-bold text-blue-600 dark:text-blue-400 truncate leading-tight">
                  {item.iecCode}
                  {item.ratedHint ? ` · ${item.ratedHint}` : ''}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDetailsInfo(buildCatalogElementInfo(item.type));
              }}
              title="تفاصيل العنصر"
              aria-label={`تفاصيل ${item.nameAr}`}
              className="w-6 h-6 shrink-0 rounded-md bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-700/50 text-sky-600 dark:text-sky-300 hover:bg-sky-600 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <Info className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => onAddComponent(item.type)}
              title="إضافة للوحة"
              aria-label={`إضافة ${item.nameAr}`}
              className="w-6 h-6 shrink-0 rounded-md bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-300 hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      <ElementDetailsModal info={detailsInfo} onClose={() => setDetailsInfo(null)} />
    </aside>
  );
};
