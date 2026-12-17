import React from 'react';
import { Plus } from 'lucide-react';
import { PLC_TOOLBOX } from '../data/plcCatalog';
import { LadderElementKind } from '../types/plc';

interface PlcToolboxProps {
  activeTool: LadderElementKind | null;
  onSelectTool: (kind: LadderElementKind | null) => void;
}

export const PlcToolbox: React.FC<PlcToolboxProps> = ({ activeTool, onSelectTool }) => {
  const contacts = PLC_TOOLBOX.filter((t) => !t.isOutput);
  const outputs = PLC_TOOLBOX.filter((t) => t.isOutput);

  const renderGroup = (
    title: string,
    items: typeof PLC_TOOLBOX,
    tone: 'contacts' | 'outputs'
  ) => (
    <section
      className="rounded-2xl p-2.5 border bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947]"
    >
      <h3
        className={`text-xs sm:text-sm font-extrabold px-1.5 mb-2.5 ${
          tone === 'contacts'
            ? 'text-blue-700 dark:text-blue-300'
            : 'text-emerald-700 dark:text-emerald-400'
        }`}
      >
        {title}
      </h3>
      <div className="space-y-2">
        {items.map((item) => {
          const isSelected = activeTool === item.kind;
          return (
            <button
              key={item.kind}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('application/x-plc-element', item.kind);
                e.dataTransfer.effectAllowed = 'copy';
              }}
              onClick={() => onSelectTool(isSelected ? null : item.kind)}
              className={`group flex items-center gap-3 w-full text-right p-2.5 rounded-xl border transition-all cursor-pointer min-h-[60px] ${
                isSelected
                  ? 'bg-blue-100 dark:bg-blue-950/60 border-blue-500 ring-1 ring-blue-500/40'
                  : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947] hover:border-blue-500'
              }`}
            >
              <div
                dir="ltr"
                className={`w-16 h-11 shrink-0 rounded-lg border flex items-center justify-center font-mono-tech text-xs font-extrabold ${
                  tone === 'contacts'
                    ? 'bg-blue-50 dark:bg-[#181c22] border-blue-200 dark:border-[#303947] text-blue-800 dark:text-blue-300'
                    : 'bg-emerald-50 dark:bg-[#181c22] border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {item.symbolText}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                  {item.nameAr}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1 mt-0.5">
                  {item.shortDescAr}
                </p>
              </div>
              <Plus
                className={`w-4 h-4 shrink-0 ${
                  isSelected
                    ? 'text-blue-600 dark:text-blue-400 rotate-45'
                    : 'text-slate-400 group-hover:text-blue-600 dark:group-hover:text-blue-400'
                }`}
              />
            </button>
          );
        })}
      </div>
    </section>
  );

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#222831] border-l border-blue-200 dark:border-[#303947] select-none">
      <div className="px-4 py-3.5 border-b border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28]">
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
          أدوات برمجة السلم (Ladder)
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
          اسحب أي عنصر إلى سطر البرمجة أو اضغط عليه ثم اضغط على الخانة
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {renderGroup('نقاط التماس (الشروط)', contacts, 'contacts')}
        {renderGroup('الملفات والمؤقتات والعدادات (الأوامر)', outputs, 'outputs')}
      </div>
    </aside>
  );
};
