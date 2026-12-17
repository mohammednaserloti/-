import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, UserPlus, Users, X } from 'lucide-react';

interface CustomerPickerDropdownProps {
  customers: string[];
  value: string;
  allowCustomNew?: boolean;
  emptyLabel?: string;
  accentClass?: 'orange' | 'blue' | 'cyan';
  onChange: (nextValue: string, mode: 'none' | 'existing' | 'custom') => void;
}

export const CustomerPickerDropdown: React.FC<CustomerPickerDropdownProps> = ({
  customers,
  value,
  allowCustomNew = true,
  emptyLabel = '— بدون ربط بزبون —',
  accentClass = 'cyan',
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [isCustomMode, setIsCustomMode] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => c.toLowerCase().includes(q));
  }, [customers, search]);

  const borderCls =
    'border-blue-200 dark:border-[#303947] focus-within:ring-blue-500';

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        type="button"
        onClick={() => setOpen((s) => !s)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${borderCls} bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white text-xs font-bold cursor-pointer transition-colors hover:border-blue-500`}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          <Users className={`w-3.5 h-3.5 shrink-0 ${accentClass === 'cyan' ? 'text-blue-600 dark:text-blue-400' : 'text-blue-600 dark:text-blue-400'}`} />
          <span className="truncate">
            {isCustomMode
              ? 'كتابة اسم زبون جديد...'
              : value
              ? value
              : emptyLabel}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 left-0 top-full mt-1.5 z-50 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-2 shadow-2xl space-y-1.5 animate-popover-in">
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث في الزبائن المحفوظين..."
              className="flex-1 min-w-0 bg-transparent text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="max-h-44 overflow-y-auto space-y-1">
            <button
              type="button"
              onClick={() => {
                setIsCustomMode(false);
                setOpen(false);
                onChange('', 'none');
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                !value && !isCustomMode
                  ? 'bg-blue-100 dark:bg-[#2b3545] text-blue-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-[#1e242d]'
              }`}
            >
              <span>{emptyLabel}</span>
              {!value && !isCustomMode && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
            </button>

            {filtered.map((name) => {
              const selected = value === name && !isCustomMode;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setIsCustomMode(false);
                    setOpen(false);
                    onChange(name, 'existing');
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                    selected
                      ? 'bg-blue-600 text-white'
                      : 'bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-50 dark:hover:bg-[#2b3545] text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <span className="truncate">{name}</span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}

            {filtered.length === 0 && (
              <div className="py-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
                لا يوجد زبون مطابق
              </div>
            )}
          </div>

          {allowCustomNew && (
            <button
              type="button"
              onClick={() => {
                setIsCustomMode(true);
                setOpen(false);
                onChange('', 'custom');
              }}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>كتابة اسم زبون جديد</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
