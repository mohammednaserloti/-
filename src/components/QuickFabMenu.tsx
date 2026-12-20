import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calculator,
  Check,
  Cpu,
  Edit3,
  LayoutGrid,
  ListChecks,
  Package,
  Plus,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  StickyNote,
  Sun,
  Trash2,
  Users,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { useKeyboardOpen } from '../utils/useKeyboardOpen';
import { AppSelect } from './AppSelect';

const QUICK_FAB_STORAGE_KEY = 'electrician_quick_fab_items_v1';

export type QuickFabActionId =
  | 'new_note'
  | 'math_calc'
  | 'points'
  | 'home_loads'
  | 'new_debt'
  | 'calculator'
  | 'notes_section'
  | 'faults'
  | 'inventory'
  | 'clients'
  | 'ceiling'
  | 'panel'
  | 'solar'
  | 'circuits'
  | 'plc'
  | 'trash';

export interface QuickFabItem {
  id: string;
  action: QuickFabActionId;
  label: string;
  color: QuickFabColor;
}

export type QuickFabColor =
  | 'amber'
  | 'blue'
  | 'emerald'
  | 'violet'
  | 'rose'
  | 'cyan'
  | 'slate';

const COLOR_STYLES: Record<QuickFabColor, { bg: string; labelAr: string; dot: string }> = {
  amber: { bg: 'bg-amber-500 text-slate-950', labelAr: 'كهرماني', dot: 'bg-amber-500' },
  blue: { bg: 'bg-blue-600 text-white', labelAr: 'أزرق', dot: 'bg-blue-600' },
  emerald: { bg: 'bg-emerald-600 text-white', labelAr: 'أخضر', dot: 'bg-emerald-600' },
  violet: { bg: 'bg-violet-600 text-white', labelAr: 'بنفسجي', dot: 'bg-violet-600' },
  rose: { bg: 'bg-rose-600 text-white', labelAr: 'أحمر', dot: 'bg-rose-600' },
  cyan: { bg: 'bg-cyan-600 text-white', labelAr: 'فيروزي', dot: 'bg-cyan-600' },
  slate: { bg: 'bg-slate-700 text-white', labelAr: 'رمادي', dot: 'bg-slate-700' },
};

const ACTION_CATALOG: Record<
  QuickFabActionId,
  { defaultLabel: string; defaultColor: QuickFabColor; icon: React.FC<{ className?: string }> }
> = {
  new_note: { defaultLabel: 'ملاحظة', defaultColor: 'amber', icon: StickyNote },
  math_calc: { defaultLabel: 'حاسبة', defaultColor: 'blue', icon: Calculator },
  points: { defaultLabel: 'حاسبة نقاط', defaultColor: 'emerald', icon: ListChecks },
  home_loads: { defaultLabel: 'حاسبة احمال', defaultColor: 'cyan', icon: Zap },
  new_debt: { defaultLabel: 'دين جديد', defaultColor: 'rose', icon: Wallet },
  calculator: { defaultLabel: 'الأدوات والحسابات', defaultColor: 'blue', icon: Wrench },
  notes_section: { defaultLabel: 'قسم الملاحظات', defaultColor: 'amber', icon: StickyNote },
  faults: { defaultLabel: 'الأعطال الكهربائية', defaultColor: 'rose', icon: AlertTriangle },
  inventory: { defaultLabel: 'الجرد والمواد', defaultColor: 'emerald', icon: Package },
  clients: { defaultLabel: 'الزبائن', defaultColor: 'violet', icon: Users },
  ceiling: { defaultLabel: 'مخطط السقف', defaultColor: 'cyan', icon: Ruler },
  panel: { defaultLabel: 'لوحة التوزيع', defaultColor: 'slate', icon: LayoutGrid },
  solar: { defaultLabel: 'الطاقة الشمسية', defaultColor: 'amber', icon: Sun },
  circuits: { defaultLabel: 'الدوائر الكهربائية', defaultColor: 'blue', icon: Zap },
  plc: { defaultLabel: 'PLC الصناعي', defaultColor: 'violet', icon: Cpu },
  trash: { defaultLabel: 'سلة المحذوفات', defaultColor: 'slate', icon: Trash2 },
};

const DEFAULT_QUICK_FAB_ITEMS: QuickFabItem[] = [
  { id: 'fab_note', action: 'new_note', label: 'ملاحظة', color: 'amber' },
  { id: 'fab_calc', action: 'math_calc', label: 'حاسبة', color: 'blue' },
  { id: 'fab_points', action: 'points', label: 'حاسبة نقاط', color: 'emerald' },
  { id: 'fab_loads', action: 'home_loads', label: 'حاسبة احمال', color: 'cyan' },
  { id: 'fab_debt', action: 'new_debt', label: 'دين جديد', color: 'rose' },
];

function loadFabItems(): QuickFabItem[] {
  try {
    const raw = localStorage.getItem(QUICK_FAB_STORAGE_KEY);
    if (!raw) return DEFAULT_QUICK_FAB_ITEMS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_QUICK_FAB_ITEMS;
    const cleaned = parsed.filter(
      (x: unknown): x is QuickFabItem =>
        Boolean(x) &&
        typeof x === 'object' &&
        typeof (x as QuickFabItem).id === 'string' &&
        typeof (x as QuickFabItem).label === 'string' &&
        Boolean(ACTION_CATALOG[(x as QuickFabItem).action])
    );
    return cleaned.length > 0 ? cleaned : DEFAULT_QUICK_FAB_ITEMS;
  } catch {
    return DEFAULT_QUICK_FAB_ITEMS;
  }
}

interface QuickFabMenuProps {
  onTriggerAction: (action: QuickFabActionId) => void;
}

export const QuickFabMenu: React.FC<QuickFabMenuProps> = ({ onTriggerAction }) => {
  const isKeyboardOpen = useKeyboardOpen();
  const [items, setItems] = useState<QuickFabItem[]>(loadFabItems);
  const [isOpen, setIsOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newAction, setNewAction] = useState<QuickFabActionId>('faults');
  const [newLabel, setNewLabel] = useState('');
  const [newColor, setNewColor] = useState<QuickFabColor>('blue');

  const holdTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const draggingIdRef = useRef<string | null>(null);
  const pointerStartYRef = useRef<number>(0);

  useEffect(() => {
    try {
      localStorage.setItem(QUICK_FAB_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  }, [items]);

  useEffect(() => {
    if (!isOpen) {
      setIsEditMode(false);
      setDraggingId(null);
      draggingIdRef.current = null;
    }
  }, [isOpen]);

  useSubBackHandler(isOpen || showEditor || isEditMode, () => {
    if (showEditor) {
      setShowEditor(false);
      setEditingId(null);
      return true;
    }
    if (isEditMode) {
      setIsEditMode(false);
      setDraggingId(null);
      draggingIdRef.current = null;
      return true;
    }
    if (isOpen) {
      setIsOpen(false);
      return true;
    }
    return false;
  });

  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleSelectItem = (item: QuickFabItem) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (isEditMode) return;
    setIsOpen(false);
    onTriggerAction(item.action);
  };

  const handleItemPointerDown = (itemId: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    suppressClickRef.current = false;
    pointerStartYRef.current = e.clientY;
    if (isEditMode) {
      draggingIdRef.current = itemId;
      setDraggingId(itemId);
      e.currentTarget.setPointerCapture?.(e.pointerId);
      return;
    }
    clearHoldTimer();
    holdTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = true;
      setIsEditMode(true);
      draggingIdRef.current = itemId;
      setDraggingId(itemId);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(25);
      }
    }, 420);
  };

  const handleItemPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const activeDragId = draggingIdRef.current;
    if (!activeDragId) {
      if (Math.abs(e.clientY - pointerStartYRef.current) > 10) {
        clearHoldTimer();
      }
      return;
    }
    const y = e.clientY;
    let targetId: string | null = null;
    for (const it of items) {
      if (it.id === activeDragId) continue;
      const el = itemRefs.current[it.id];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (y >= r.top && y <= r.bottom) {
        targetId = it.id;
        break;
      }
    }
    if (targetId) {
      setItems((prev) => {
        const fromIdx = prev.findIndex((x) => x.id === activeDragId);
        const toIdx = prev.findIndex((x) => x.id === targetId);
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, moved);
        return next;
      });
    }
  };

  const handleItemPointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    clearHoldTimer();
    if (draggingIdRef.current) {
      draggingIdRef.current = null;
      setDraggingId(null);
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const handleRemove = (id: string) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const handleAddNewItem = () => {
    const meta = ACTION_CATALOG[newAction];
    const cleanLabel = newLabel.trim() || meta.defaultLabel;
    const item: QuickFabItem = {
      id: `fab_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      action: newAction,
      label: cleanLabel.slice(0, 24),
      color: newColor,
    };
    setItems((prev) => [...prev, item]);
    setNewLabel('');
  };

  const handleResetDefaults = () => {
    setItems(DEFAULT_QUICK_FAB_ITEMS);
    setEditingId(null);
  };

  return (
    <>
      {/* Backdrop when speed-dial menu is expanded */}
      {isOpen && (
        <div
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[1px] print:hidden"
        />
      )}

      {/* Floating Icon-Only Speed-Dial Container */}
      {!isKeyboardOpen && (
      <div className="fixed bottom-20 left-3 z-40 flex flex-col items-start gap-2 print:hidden">
        {isOpen && (
          <div className="flex flex-col items-start gap-2.5 mb-1 animate-popover-in">
            {/* Edit Mode Top Bar: Add (+) button + Done (✓) button */}
            {isEditMode && (
              <div className="flex items-center gap-2 mb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditor(true);
                  }}
                  title="إضافة عنصر جديد"
                  aria-label="إضافة عنصر جديد"
                  className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg flex items-center justify-center border border-emerald-300 cursor-pointer active:scale-95 transition-transform"
                >
                  <Plus className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditMode(false);
                    setDraggingId(null);
                    draggingIdRef.current = null;
                  }}
                  title="إنهاء التعديل"
                  aria-label="إنهاء التعديل"
                  className="w-10 h-10 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-lg flex items-center justify-center border border-white/40 cursor-pointer active:scale-95 transition-transform"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            )}

            {items.map((item) => {
              const meta = ACTION_CATALOG[item.action];
              const Icon = meta.icon;
              const style = COLOR_STYLES[item.color] ?? COLOR_STYLES.blue;
              const isDragging = draggingId === item.id;
              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    itemRefs.current[item.id] = el;
                  }}
                  onPointerDown={(e) => handleItemPointerDown(item.id, e)}
                  onPointerMove={handleItemPointerMove}
                  onPointerUp={handleItemPointerUpOrCancel}
                  onPointerCancel={handleItemPointerUpOrCancel}
                  onContextMenu={(e) => e.preventDefault()}
                  className={`relative select-none flex items-center gap-2.5 transition-transform ${
                    isEditMode ? 'touch-none cursor-grab active:cursor-grabbing' : ''
                  } ${isDragging ? 'scale-105 z-50 opacity-90' : isEditMode ? 'animate-pulse' : ''}`}
                >
                  {isEditMode && (
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemove(item.id);
                      }}
                      title={`حذف ${item.label}`}
                      aria-label={`حذف ${item.label}`}
                      className="absolute -top-2 -right-2 z-10 w-5 h-5 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-md border border-white cursor-pointer"
                    >
                      <X className="w-3 h-3 stroke-[3]" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleSelectItem(item)}
                    className={`group flex items-center gap-2.5 ${
                      isEditMode ? 'pointer-events-none' : 'cursor-pointer active:scale-95'
                    } transition-transform`}
                  >
                    <span
                      className={`w-10 h-10 rounded-full ${style.bg} shadow-lg flex items-center justify-center border shrink-0 ${
                        isEditMode ? 'border-white ring-2 ring-blue-400/70' : 'border-white/30'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white text-xs font-extrabold shadow-md whitespace-nowrap">
                      {item.label}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Main Icon-Only Floating Button */}
        <button
          type="button"
          onClick={() => setIsOpen((o) => !o)}
          title={isOpen ? 'إغلاق القائمة السريعة' : 'اختصارات سريعة'}
          aria-label={isOpen ? 'إغلاق القائمة السريعة' : 'اختصارات سريعة'}
          className={`w-12 h-12 rounded-full flex items-center justify-center shadow-[0_6px_20px_rgba(37,99,235,0.4)] border active:scale-95 transition-all cursor-pointer ${
            isOpen
              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 border-slate-700 dark:border-white rotate-45'
              : 'bg-blue-600 hover:bg-blue-500 text-white border-blue-400/70'
          }`}
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>
      )}

      {/* Quick Shortcuts Customize / Edit / Add Modal */}
      {showEditor && (
        <div
          onClick={() => {
            setShowEditor(false);
            setEditingId(null);
          }}
          className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[85dvh] flex flex-col bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 bg-[#f4f8ff] dark:bg-[#191f28] border-b border-blue-200 dark:border-[#303947] shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  تخصيص اختصارات الزر العائم
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetDefaults}
                  title="استعادة الاختصارات الافتراضية"
                  className="p-1.5 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-600 dark:text-slate-300 hover:text-blue-600 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowEditor(false);
                    setEditingId(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {/* Current Items List */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400">
                  الاختصارات الحالية ({items.length})
                </div>
                {items.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400 bg-[#f4f8ff] dark:bg-[#191f28] rounded-xl border border-dashed border-blue-200 dark:border-[#303947]">
                    لا توجد اختصارات، أضف اختصاراً من الأسفل
                  </div>
                ) : (
                  items.map((item, idx) => {
                    const meta = ACTION_CATALOG[item.action];
                    const Icon = meta.icon;
                    const style = COLOR_STYLES[item.color] ?? COLOR_STYLES.blue;
                    const isEditing = editingId === item.id;

                    return (
                      <div
                        key={item.id}
                        className="p-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-lg ${style.bg} flex items-center justify-center shrink-0`}
                            >
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                {item.label}
                              </div>
                              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                                {meta.defaultLabel}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMove(idx, -1)}
                              disabled={idx === 0}
                              title="للأعلى"
                              className="p-1 rounded-lg bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMove(idx, 1)}
                              disabled={idx === items.length - 1}
                              title="للأسفل"
                              className="p-1 rounded-lg bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(isEditing ? null : item.id)}
                              title="تعديل الاسم واللون"
                              className={`p-1 rounded-lg border cursor-pointer ${
                                isEditing
                                  ? 'bg-blue-600 border-blue-500 text-white'
                                  : 'bg-white dark:bg-[#222831] border-blue-200/80 dark:border-[#303947] text-blue-600 dark:text-blue-400'
                              }`}
                            >
                              {isEditing ? <Check className="w-3 h-3" /> : <Edit3 className="w-3 h-3" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemove(item.id)}
                              title="حذف الاختصار"
                              className="p-1 rounded-lg bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="pt-2 border-t border-blue-200/60 dark:border-[#303947] space-y-2">
                            <input
                              type="text"
                              value={item.label}
                              maxLength={24}
                              onChange={(e) =>
                                setItems((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id ? { ...x, label: e.target.value } : x
                                  )
                                )
                              }
                              placeholder="اسم الاختصار..."
                              className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-900 dark:text-white"
                            />
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(Object.keys(COLOR_STYLES) as QuickFabColor[]).map((cKey) => (
                                <button
                                  key={cKey}
                                  type="button"
                                  onClick={() =>
                                    setItems((prev) =>
                                      prev.map((x) =>
                                        x.id === item.id ? { ...x, color: cKey } : x
                                      )
                                    )
                                  }
                                  title={COLOR_STYLES[cKey].labelAr}
                                  className={`w-6 h-6 rounded-full ${COLOR_STYLES[cKey].dot} cursor-pointer border-2 ${
                                    item.color === cKey
                                      ? 'border-slate-900 dark:border-white scale-110'
                                      : 'border-transparent opacity-75'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Add New Shortcut Section */}
              <div className="pt-3 border-t border-blue-200 dark:border-[#303947] space-y-2.5">
                <div className="text-xs font-extrabold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" />
                  <span>إضافة اختصار جديد</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      القسم / الإجراء
                    </span>
                    <AppSelect
                      value={newAction}
                      onChange={(val) => {
                        const act = val as QuickFabActionId;
                        setNewAction(act);
                        setNewColor(ACTION_CATALOG[act].defaultColor);
                      }}
                      options={(Object.keys(ACTION_CATALOG) as QuickFabActionId[]).map((k) => ({
                        value: k,
                        label: ACTION_CATALOG[k].defaultLabel,
                      }))}
                    />
                  </div>
                  <div>
                    <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      الاسم (اختياري)
                    </span>
                    <input
                      type="text"
                      value={newLabel}
                      maxLength={24}
                      onChange={(e) => setNewLabel(e.target.value)}
                      placeholder={ACTION_CATALOG[newAction].defaultLabel}
                      className="w-full px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {(Object.keys(COLOR_STYLES) as QuickFabColor[]).map((cKey) => (
                      <button
                        key={cKey}
                        type="button"
                        onClick={() => setNewColor(cKey)}
                        title={COLOR_STYLES[cKey].labelAr}
                        className={`w-6 h-6 rounded-full ${COLOR_STYLES[cKey].dot} cursor-pointer border-2 ${
                          newColor === cKey
                            ? 'border-slate-900 dark:border-white scale-110'
                            : 'border-transparent opacity-70'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleAddNewItem}
                    title="إضافة عنصر"
                    aria-label="إضافة عنصر"
                    className="w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-4 py-2.5 bg-[#f4f8ff] dark:bg-[#191f28] border-t border-blue-200 dark:border-[#303947] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowEditor(false);
                  setEditingId(null);
                }}
                className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                حفظ وإغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
