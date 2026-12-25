import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { CATEGORY_LABELS, COMPONENT_CATALOG } from '../data/componentCatalog';
import { getElementFullInfo, type ElementFullInfo } from '../data/elementNames';
import { ComponentCatalogItem, ComponentType } from '../types/circuit';
import { IecSymbolSvg } from './IecSymbolSvg';
import {
  ElementDetailsModal,
  LongPressTooltip,
  useLongPressInfo,
  type ActiveTooltipState,
} from './LongPressTooltip';
import { RealisticDeviceSvg } from './RealisticDeviceSvg';

interface ComponentPaletteProps {
  viewMode: 'iec' | 'realistic';
  onAddComponent: (type: ComponentType) => void;
  onClose?: () => void;
}

const CATEGORIES: ComponentCatalogItem['category'][] = [
  'sources',
  'protection',
  'control',
  'loads',
];

const CATEGORY_BADGES: Record<ComponentCatalogItem['category'], string> = {
  sources: 'text-amber-700 dark:text-amber-300',
  protection: 'text-rose-700 dark:text-rose-300',
  control: 'text-blue-700 dark:text-blue-300',
  loads: 'text-emerald-700 dark:text-emerald-300',
};

export const ComponentPalette: React.FC<ComponentPaletteProps> = ({
  viewMode,
  onAddComponent,
  onClose,
}) => {
  const items = Object.values(COMPONENT_CATALOG);
  const [tooltip, setTooltip] = useState<ActiveTooltipState | null>(null);
  const [detailsInfo, setDetailsInfo] = useState<ElementFullInfo | null>(null);
  const { makeHandlers, wasLongPressed } = useLongPressInfo((info, clientX, clientY) => {
    setTooltip({ info, clientX, clientY });
  });

  return (
    <aside className="flex flex-col h-full w-full bg-white dark:bg-[#1e242e] select-none">
      <div className="px-3 py-2.5 border-b border-blue-100 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#171c24] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
            {viewMode === 'realistic' ? 'قطع واقعية' : 'عناصر الدائرة'}
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="إغلاق القائمة"
            aria-label="إغلاق القائمة"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-slate-200 dark:bg-[#2b3340] hover:bg-slate-300 dark:hover:bg-[#384354] text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div
        className="flex-1 overflow-y-auto p-2.5 space-y-3"
        onScroll={() => {
          if (tooltip) setTooltip(null);
        }}
      >
        {CATEGORIES.map((cat) => {
          const catItems = items.filter((item) => item.category === cat);
          return (
            <section key={cat} className="space-y-1.5">
              <div className={`text-[11px] font-extrabold px-1 text-center sm:text-right ${CATEGORY_BADGES[cat]}`}>
                {CATEGORY_LABELS[cat]}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-1 gap-1.5">
                {catItems.map((item) => {
                  const previewComp = {
                    id: `preview_${item.type}`,
                    type: item.type,
                    label: item.iecCode,
                    x: 0,
                    y: 0,
                    state: { closed: true, spdtPos: 'A' as const },
                    settings: item.defaultSettings,
                  };
                  const lpHandlers = makeHandlers(() =>
                    getElementFullInfo(item.type, {
                      ratedAmps: item.defaultSettings?.ratedAmps,
                      voltage: item.defaultSettings?.gridVoltage,
                      powerWatts: item.defaultSettings?.powerWatts,
                      delaySec: item.defaultSettings?.timerSec,
                    })
                  );
                  return (
                    <button
                      key={item.type}
                      type="button"
                      draggable
                      {...lpHandlers}
                      onDragStart={(e) => {
                        lpHandlers.onPointerCancel();
                        e.dataTransfer.setData('application/x-electric-component', item.type);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => {
                        if (wasLongPressed()) return;
                        setTooltip(null);
                        onAddComponent(item.type);
                      }}
                      title={item.shortDescAr}
                      className="group flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 w-full text-center sm:text-right p-2 sm:p-1.5 rounded-xl border border-blue-100/90 dark:border-[#303947] bg-[#f8fbff] dark:bg-[#1a1f27] hover:border-blue-500 dark:hover:border-blue-500 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <div className="w-12 h-9 sm:w-9 sm:h-8 shrink-0 rounded-lg bg-[#19202b] border border-slate-300/70 dark:border-[#3b4658] p-0.5 flex items-center justify-center overflow-hidden">
                        {viewMode === 'realistic' ? (
                          <RealisticDeviceSvg
                            component={previewComp}
                            isSimRunning={false}
                            compact
                          />
                        ) : (
                          <IecSymbolSvg
                            component={previewComp}
                            isSimRunning={false}
                            compact
                          />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 w-full">
                        <div className="text-[11px] font-extrabold text-slate-900 dark:text-slate-100 truncate">
                          {item.nameAr}
                        </div>
                        <div className="text-[10px] font-mono-tech font-bold text-blue-600 dark:text-blue-400 truncate">
                          {item.iecCode}
                        </div>
                      </div>
                      <Plus className="hidden sm:block w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <LongPressTooltip
        tooltip={tooltip}
        onDismiss={() => setTooltip(null)}
        onOpenDetails={(info) => setDetailsInfo(info)}
      />
      <ElementDetailsModal info={detailsInfo} onClose={() => setDetailsInfo(null)} />
    </aside>
  );
};
