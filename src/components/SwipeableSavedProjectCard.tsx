import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Link2, Pencil, Star, Trash2, Users, X } from 'lucide-react';
import {
  loadAllSavedCustomerNames,
  SavedProjectMeta,
  saveProjectToStore,
} from '../utils/projectStore';
import { CustomerPickerDropdown } from './CustomerPickerDropdown';

interface SwipeableSavedProjectCardProps {
  project: SavedProjectMeta;
  isFavorite: boolean;
  onOpen: (project: SavedProjectMeta) => void;
  onToggleFavorite: (projectId: string, e?: React.MouseEvent) => void;
  onDelete: (project: SavedProjectMeta) => void;
  onUpdateProject?: (updated: SavedProjectMeta) => void;
  subtitle?: string;
  compact?: boolean;
  className?: string;
}

export const SwipeableSavedProjectCard: React.FC<SwipeableSavedProjectCardProps> = ({
  project,
  isFavorite,
  onOpen,
  onToggleFavorite,
  onDelete,
  onUpdateProject,
  subtitle,
  compact = false,
  className = '',
}) => {
  const [swipeDx, setSwipeDx] = useState(0);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipeLockedAxisRef = useRef<'none' | 'h' | 'v'>('none');
  const didSwipeRef = useRef(false);

  const [modalMode, setModalMode] = useState<'none' | 'edit' | 'link'>('none');
  const [editName, setEditName] = useState(project.nameAr);
  const [customerInput, setCustomerInput] = useState(project.customerName ?? '');
  const [isCustomCustomer, setIsCustomCustomer] = useState(false);
  const [customerNames, setCustomerNames] = useState<string[]>([]);

  useEffect(() => {
    if (modalMode !== 'none') {
      setEditName(project.nameAr);
      setCustomerInput(project.customerName ?? '');
      setIsCustomCustomer(false);
      setCustomerNames(loadAllSavedCustomerNames());
    }
  }, [modalMode, project.nameAr, project.customerName]);

  const commitUpdate = (nextName: string, nextCustomer: string) => {
    const cleanName = nextName.trim() || project.nameAr;
    const cleanCustomer = nextCustomer.trim();
    const updated: SavedProjectMeta = {
      ...project,
      nameAr: cleanName,
      customerName: cleanCustomer || undefined,
      updatedAt: Date.now(),
    };
    saveProjectToStore(updated);
    onUpdateProject?.(updated);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kahrabji-projects-changed'));
    }
    setModalMode('none');
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
    swipeLockedAxisRef.current = 'none';
    didSwipeRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;

    if (swipeLockedAxisRef.current === 'none') {
      if (Math.abs(dy) > 9 && Math.abs(dy) >= Math.abs(dx)) {
        swipeLockedAxisRef.current = 'v';
        swipeStartRef.current = null;
        setSwipeDx(0);
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        swipeLockedAxisRef.current = 'h';
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }
    }

    if (swipeLockedAxisRef.current === 'h') {
      didSwipeRef.current = true;
      setSwipeDx(Math.max(-96, Math.min(96, dx)));
    }
  };

  const handlePointerUpOrCancel = () => {
    if (!swipeStartRef.current && swipeDx === 0) return;
    const finalDx = swipeDx;
    swipeStartRef.current = null;
    swipeLockedAxisRef.current = 'none';
    setSwipeDx(0);

    if (finalDx > 52) {
      onDelete(project);
    } else if (finalDx < -52) {
      onToggleFavorite(project.id);
    }
    window.setTimeout(() => {
      didSwipeRef.current = false;
    }, 60);
  };

  const isLinked = Boolean(project.customerName?.trim());
  const btnPad = compact ? 'p-1.5' : 'p-2';
  const iconCls = compact ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <>
      <div
        className={`relative overflow-hidden select-none touch-pan-y ${
          compact ? 'rounded-xl' : 'rounded-2xl'
        } ${className}`}
      >
        {/* Background Action Reveals: Right Drag = Delete | Left Drag = Toggle Favorite */}
        <div className="absolute inset-0 flex items-center justify-between pointer-events-none">
          <div
            className={`h-full flex items-center gap-1.5 px-3 text-white font-extrabold transition-opacity ${
              compact ? 'text-[11px]' : 'text-xs'
            } ${
              swipeDx > 16 ? 'opacity-100 bg-red-600' : 'opacity-0 bg-red-600'
            }`}
          >
            <Trash2 className={iconCls} />
          </div>
          <div
            className={`h-full flex items-center gap-1.5 px-3 text-white font-extrabold transition-opacity ${
              compact ? 'text-[11px]' : 'text-xs'
            } ${
              swipeDx < -16 ? 'opacity-100 bg-amber-500' : 'opacity-0 bg-amber-500'
            }`}
          >
            <Star className={`${iconCls} fill-white`} />
          </div>
        </div>

        {/* Foreground Card */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          style={{
            transform: `translateX(${swipeDx}px)`,
            transition: swipeDx === 0 ? 'transform 180ms ease-out' : 'none',
          }}
          className={`relative flex items-center justify-between gap-2 border transition-colors ${
            compact
              ? 'p-2 rounded-xl bg-slate-50 dark:bg-[#0d0d10] border-slate-200/80 dark:border-[#2d3541] hover:border-blue-400'
              : 'p-3 rounded-2xl bg-white dark:bg-[#121215] border-blue-100/90 dark:border-[#26262b] hover:border-blue-400 shadow-xs'
          }`}
        >
          <button
            type="button"
            onClick={() => {
              if (didSwipeRef.current) return;
              onOpen(project);
            }}
            className="flex-1 text-right min-w-0 cursor-pointer"
          >
            <div
              className={`font-extrabold text-slate-900 dark:text-white truncate ${
                compact ? 'text-xs' : 'text-sm'
              }`}
            >
              {project.nameAr}
            </div>
            <div
              className={`text-blue-600 dark:text-blue-400 truncate mt-0.5 flex items-center gap-1 ${
                compact ? 'text-[10px]' : 'text-xs'
              }`}
            >
              {isLinked && (
                <span className="inline-flex items-center gap-0.5 text-cyan-600 dark:text-cyan-400 font-bold shrink-0">
                  <Users className="w-2.5 h-2.5" />
                  <span>{project.customerName}</span>
                  <span>·</span>
                </span>
              )}
              <span className="truncate">{subtitle ?? project.summaryAr}</span>
            </div>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setModalMode('link');
              }}
              title={isLinked ? `مرتبط بـ: ${project.customerName}` : 'ربط باسم زبون'}
              aria-label="ربط باسم زبون"
              className={`rounded-xl cursor-pointer ${btnPad} ${
                isLinked
                  ? 'text-cyan-600 dark:text-cyan-400 bg-cyan-500/10 hover:bg-cyan-500/20'
                  : 'text-slate-400 hover:text-cyan-600 hover:bg-cyan-50 dark:hover:bg-cyan-950/30'
              }`}
            >
              <Link2 className={iconCls} />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setModalMode('edit');
              }}
              title="تعديل الاسم"
              aria-label="تعديل الاسم"
              className={`rounded-xl text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30 cursor-pointer ${btnPad}`}
            >
              <Pencil className={iconCls} />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(project.id, e);
              }}
              title={isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
              aria-label={isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
              className={`rounded-xl hover:bg-amber-50 dark:hover:bg-amber-950/30 cursor-pointer ${btnPad}`}
            >
              <Star
                className={`${iconCls} ${
                  isFavorite ? 'text-amber-400 fill-amber-400' : 'text-slate-400'
                }`}
              />
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(project);
              }}
              title="حذف الملف"
              aria-label="حذف الملف"
              className={`rounded-xl text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer ${btnPad}`}
            >
              <Trash2 className={iconCls} />
            </button>
          </div>
        </div>
      </div>

      {modalMode !== 'none' &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            dir="rtl"
            onClick={(e) => {
              e.stopPropagation();
              setModalMode('none');
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="fixed inset-0 z-[160] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] p-4 shadow-2xl space-y-3 text-right"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  {modalMode === 'link' ? (
                    <>
                      <Link2 className="w-4 h-4 text-cyan-500" />
                      <span>ربط الملف باسم زبون</span>
                    </>
                  ) : (
                    <>
                      <Pencil className="w-4 h-4 text-blue-500" />
                      <span>تعديل بيانات الملف</span>
                    </>
                  )}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalMode('none')}
                  aria-label="إغلاق"
                  className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {modalMode === 'edit' && (
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    اسم الملف / المخطط
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="أدخل اسماً واضحاً..."
                    className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  اسم الزبون المرتبط
                </label>
                <CustomerPickerDropdown
                  customers={customerNames}
                  value={isCustomCustomer ? '' : customerInput}
                  allowCustomNew
                  emptyLabel="— بدون ربط بزبون —"
                  accentClass="cyan"
                  onChange={(nextVal, mode) => {
                    if (mode === 'custom') {
                      setIsCustomCustomer(true);
                      setCustomerInput('');
                    } else {
                      setIsCustomCustomer(false);
                      setCustomerInput(nextVal);
                    }
                  }}
                />
                {(isCustomCustomer || customerNames.length === 0) && (
                  <input
                    type="text"
                    value={customerInput}
                    onChange={(e) => setCustomerInput(e.target.value)}
                    placeholder="اكتب اسم الزبون..."
                    className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalMode('none')}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => commitUpdate(editName, customerInput)}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>حفظ</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
