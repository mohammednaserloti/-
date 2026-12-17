import React from 'react';
import { Plus, X } from 'lucide-react';
import { CATEGORY_LABELS, COMPONENT_CATALOG } from '../data/componentCatalog';
import { ComponentCatalogItem, ComponentType } from '../types/circuit';
import { IecSymbolSvg } from './IecSymbolSvg';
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

  return (
    <aside className="flex flex-col h-full w-full bg-white/95 dark:bg-[#222831]/95 backdrop-blur-md select-none">
      <div className="px-2.5 py-2 border-b border-blue-100 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#1c2129] flex items-center justify-between gap-1.5 shrink-0">
        <div className="min-w-0">
          <h2 className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
            {viewMode === 'realistic' ? 'قطع واقعية' : 'عناصر الدائرة'}
          </h2>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="إغلاق القائمة"
            aria-label="إغلاق القائمة"
            className="flex items-center justify-center w-6 h-6 rounded-lg bg-slate-200/80 dark:bg-[#2b3340] hover:bg-slate-300 dark:hover:bg-[#384354] text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 space-y-2.5">
        {CATEGORIES.map((cat) => {
          const catItems = items.filter((item) => item.category === cat);
          return (
            <section key={cat} className="space-y-1">
              <div className={`text-[11px] font-extrabold px-1.5 ${CATEGORY_BADGES[cat]}`}>
                {CATEGORY_LABELS[cat]}
              </div>
              <div className="space-y-1">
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
                  return (
                    <button
                      key={item.type}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-electric-component', item.type);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => onAddComponent(item.type)}
                      title={item.shortDescAr}
                      className="group flex items-center gap-2 w-full text-right p-1.5 rounded-xl border border-blue-100/90 dark:border-[#303947] bg-[#f8fbff] dark:bg-[#1a1f27] hover:border-blue-500 dark:hover:border-blue-500 active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <div className="w-9 h-8 shrink-0 rounded-lg bg-[#19202b] border border-slate-300/70 dark:border-[#3b4658] p-0.5 flex items-center justify-center overflow-hidden">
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
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] font-extrabold text-slate-900 dark:text-slate-100 truncate">
                          {item.nameAr}
                        </div>
                        <div className="text-[10px] font-mono-tech font-bold text-blue-600 dark:text-blue-400 truncate">
                          {item.iecCode}
                        </div>
                      </div>
                      <Plus className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </aside>
  );
};
