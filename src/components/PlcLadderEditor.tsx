import React, { useState } from 'react';
import { GitBranch, Plus, Trash2, X } from 'lucide-react';
import {
  COIL_ADDRESSES,
  CONTACT_ADDRESSES,
  RESET_ADDRESSES,
} from '../data/plcCatalog';
import {
  LadderCell,
  LadderElementKind,
  LadderRung,
  PlcSimulationSnapshot,
} from '../types/plc';

interface PlcLadderEditorProps {
  rungs: LadderRung[];
  snapshot: PlcSimulationSnapshot;
  activeTool: LadderElementKind | null;
  onPlaceElement: (
    rungId: string,
    zone: 'main' | 'branch' | 'output',
    slotIndex: number,
    kind: LadderElementKind
  ) => void;
  onUpdateCell: (
    rungId: string,
    zone: 'main' | 'branch' | 'output',
    slotIndex: number,
    patch: Partial<LadderCell>
  ) => void;
  onRemoveCell: (
    rungId: string,
    zone: 'main' | 'branch' | 'output',
    slotIndex: number
  ) => void;
  onAddRung: () => void;
  onDeleteRung: (rungId: string) => void;
  onUpdateRungComment: (rungId: string, commentAr: string) => void;
}

interface EditingTarget {
  rungId: string;
  zone: 'main' | 'branch' | 'output';
  slotIndex: number;
}

export const PlcLadderEditor: React.FC<PlcLadderEditorProps> = ({
  rungs,
  snapshot,
  activeTool,
  onPlaceElement,
  onUpdateCell,
  onRemoveCell,
  onAddRung,
  onDeleteRung,
  onUpdateRungComment,
}) => {
  const [editing, setEditing] = useState<EditingTarget | null>(null);
  const [expandedBranches, setExpandedBranches] = useState<Record<string, boolean>>({});
  const [dropNotice, setDropNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setDropNotice(msg);
    window.setTimeout(() => setDropNotice(null), 2600);
  };

  const handleDropOnSlot = (
    e: React.DragEvent,
    rungId: string,
    zone: 'main' | 'branch' | 'output',
    slotIndex: number
  ) => {
    e.preventDefault();
    const kind = e.dataTransfer.getData('application/x-plc-element') as LadderElementKind;
    if (!kind) return;

    const isContactTool = kind === 'NO' || kind === 'NC';
    if (zone === 'output' && isContactTool) {
      showNotice('نقاط التماس (NO / NC) توضع في خانات الشروط على اليسار، والملفات في اليمين.');
      return;
    }
    if (zone !== 'output' && !isContactTool) {
      showNotice('الملفات والمؤقتات والعدادات توضع في خانة الخرج في نهاية السطر (أقصى اليمين).');
      return;
    }

    onPlaceElement(rungId, zone, slotIndex, kind);
  };

  const handleSlotClick = (
    rungId: string,
    zone: 'main' | 'branch' | 'output',
    slotIndex: number,
    cell: LadderCell | null
  ) => {
    if (activeTool) {
      const isContactTool = activeTool === 'NO' || activeTool === 'NC';
      if (zone === 'output' && isContactTool) {
        showNotice('اختر ملف خرج أو مؤقت أو عدّاد لوضعه في خانة الخرج.');
        return;
      }
      if (zone !== 'output' && !isContactTool) {
        showNotice('اختر نقطة مفتوحة NO أو مغلقة NC لوضعها في خانة الشروط.');
        return;
      }
      onPlaceElement(rungId, zone, slotIndex, activeTool);
      return;
    }

    if (cell) {
      setEditing({ rungId, zone, slotIndex });
    }
  };

  const renderCellSymbol = (
    cell: LadderCell | null,
    isLit: boolean,
    isOutput: boolean,
    rungId: string,
    zone: 'main' | 'branch' | 'output',
    slotIndex: number
  ) => {
    const isBitActive = cell ? Boolean(snapshot.bits[cell.address]) : false;
    const isEditingThis =
      editing?.rungId === rungId &&
      editing?.zone === zone &&
      editing?.slotIndex === slotIndex;

    if (!cell) {
      return (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => handleDropOnSlot(e, rungId, zone, slotIndex)}
          onClick={() => handleSlotClick(rungId, zone, slotIndex, null)}
          className={`relative h-15 flex items-center justify-center rounded-xl border border-dashed transition-colors cursor-pointer ${
            activeTool
              ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60'
              : 'border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] hover:border-blue-500'
          }`}
        >
          <div
            className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-0.5 pointer-events-none ${
              isLit && snapshot.isRunning ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          />
          <span className="relative z-10 px-2 py-0.5 rounded bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-600 dark:text-slate-300">
            {isOutput ? 'خرج' : activeTool ? '+ ضع هنا' : 'سلك'}
          </span>
        </div>
      );
    }

    const activeGlow =
      snapshot.isRunning && (isLit || (isOutput && isBitActive));

    const timerRt = cell.kind === 'TIMER_TON' ? snapshot.timers[cell.address] : undefined;
    const counterRt = cell.kind === 'COUNTER_CTU' ? snapshot.counters[cell.address] : undefined;

    return (
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => handleDropOnSlot(e, rungId, zone, slotIndex)}
        onClick={() => handleSlotClick(rungId, zone, slotIndex, cell)}
        className={`relative h-15 flex flex-col items-center justify-center rounded-xl border transition-all cursor-pointer select-none px-1.5 ${
          isEditingThis
            ? 'border-blue-500 ring-2 ring-blue-500/40 bg-blue-50 dark:bg-blue-950/60'
            : activeGlow
            ? 'border-emerald-500 bg-emerald-100 dark:bg-emerald-950/70 shadow-xs'
            : isOutput
            ? 'border-blue-300 dark:border-blue-700/70 bg-blue-50/70 dark:bg-[#191f28] hover:border-blue-500'
            : 'border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] hover:border-blue-500'
        }`}
      >
        <div
          className={`absolute left-0 top-1/2 -translate-y-1/2 w-2 h-0.5 ${
            activeGlow ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-500'
          }`}
        />
        {!isOutput && (
          <div
            className={`absolute right-0 top-1/2 -translate-y-1/2 w-2 h-0.5 ${
              activeGlow ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-500'
            }`}
          />
        )}

        <span
          className={`text-xs font-mono-tech font-extrabold leading-none ${
            activeGlow
              ? 'text-emerald-800 dark:text-emerald-300'
              : 'text-slate-800 dark:text-slate-200'
          }`}
        >
          {cell.address}
        </span>

        <div
          className={`font-mono-tech text-xs sm:text-sm font-extrabold mt-1 leading-none ${
            activeGlow
              ? 'text-emerald-700 dark:text-emerald-400'
              : isOutput
              ? 'text-blue-700 dark:text-blue-300'
              : 'text-blue-600 dark:text-blue-400'
          }`}
        >
          {cell.kind === 'NO' && '—| |—'}
          {cell.kind === 'NC' && '—|/|—'}
          {cell.kind === 'COIL' && '—( )—'}
          {cell.kind === 'COIL_SET' && '—(S)—'}
          {cell.kind === 'COIL_RESET' && '—(R)—'}
          {cell.kind === 'TIMER_TON' &&
            `TON ${timerRt ? `${timerRt.elapsedSec.toFixed(1)}/` : ''}${cell.preset ?? 3}s`}
          {cell.kind === 'COUNTER_CTU' &&
            `CTU ${counterRt ? `${counterRt.currentCount}/` : '0/'}${cell.preset ?? 5}`}
        </div>

        <button
          type="button"
          title="إزالة العنصر"
          onClick={(e) => {
            e.stopPropagation();
            if (isEditingThis) setEditing(null);
            onRemoveCell(rungId, zone, slotIndex);
          }}
          className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] hover:bg-red-100 dark:hover:bg-red-950 hover:border-red-500 text-slate-500 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-300 flex items-center justify-center shadow-xs cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    );
  };

  const editingRung = editing ? rungs.find((r) => r.id === editing.rungId) : null;
  const editingCell =
    editing && editingRung
      ? editing.zone === 'main'
        ? editingRung.contacts[editing.slotIndex]
        : editing.zone === 'branch'
        ? editingRung.branchContacts[editing.slotIndex]
        : editingRung.output
      : null;

  return (
    <div className="relative flex flex-col h-full bg-[#eef5ff] dark:bg-[#181c22] overflow-hidden">
      {dropNotice && (
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-40 px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950 border border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold shadow-lg">
          {dropNotice}
        </div>
      )}

      {/* Inline Cell Property Bar */}
      {editing && editingCell && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-white dark:bg-[#222831] border-b border-blue-200 dark:border-[#303947] shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-extrabold text-blue-700 dark:text-blue-300">
              تعديل العنصر:
            </span>
            <select
              value={editingCell.address}
              onChange={(e) =>
                onUpdateCell(editing.rungId, editing.zone, editing.slotIndex, {
                  address: e.target.value,
                })
              }
              className="px-3 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-sm font-bold text-slate-900 dark:text-slate-100"
            >
              {(editingCell.kind === 'NO' || editingCell.kind === 'NC') &&
                CONTACT_ADDRESSES.map((opt) => (
                  <option key={opt.address} value={opt.address}>
                    {opt.labelAr}
                  </option>
                ))}
              {(editingCell.kind === 'COIL' || editingCell.kind === 'COIL_SET') &&
                COIL_ADDRESSES.map((opt) => (
                  <option key={opt.address} value={opt.address}>
                    {opt.labelAr}
                  </option>
                ))}
              {editingCell.kind === 'COIL_RESET' &&
                RESET_ADDRESSES.map((opt) => (
                  <option key={opt.address} value={opt.address}>
                    {opt.labelAr}
                  </option>
                ))}
              {editingCell.kind === 'TIMER_TON' && (
                <>
                  <option value="T0">T0 (مؤقت 0)</option>
                  <option value="T1">T1 (مؤقت 1)</option>
                </>
              )}
              {editingCell.kind === 'COUNTER_CTU' && (
                <>
                  <option value="C0">C0 (عدّاد 0)</option>
                  <option value="C1">C1 (عدّاد 1)</option>
                </>
              )}
            </select>

            {(editingCell.kind === 'TIMER_TON' || editingCell.kind === 'COUNTER_CTU') && (
              <label className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-200">
                <span>
                  {editingCell.kind === 'TIMER_TON' ? 'الزمن (ثانية):' : 'العدد المطلوب:'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={editingCell.preset ?? (editingCell.kind === 'TIMER_TON' ? 3 : 5)}
                  onChange={(e) =>
                    onUpdateCell(editing.rungId, editing.zone, editing.slotIndex, {
                      preset: Math.max(1, Number(e.target.value)),
                    })
                  }
                  className="w-20 px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-slate-100 font-mono-tech text-sm font-bold"
                />
              </label>
            )}
          </div>

          <button
            type="button"
            onClick={() => setEditing(null)}
            className="px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-bold cursor-pointer"
          >
            تم
          </button>
        </div>
      )}

      {/* Clean Vertical-Scrolling Ladder Rungs Stage */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-5">
        <div className="space-y-4">
          {rungs.map((rung, idx) => {
            const rPow = snapshot.rungPower[rung.id];
            const hasBranch =
              Boolean(expandedBranches[rung.id]) || rung.branchContacts.some(Boolean);

            return (
              <div
                key={rung.id}
                className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-3.5 sm:p-4 space-y-3 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                    <span className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 text-xs sm:text-sm font-extrabold shrink-0">
                      السطر {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={rung.commentAr}
                      onChange={(e) => onUpdateRungComment(rung.id, e.target.value)}
                      placeholder="اكتب شرحاً بسيطاً لهذا السطر..."
                      className="flex-1 text-sm font-semibold text-slate-800 dark:text-slate-100 bg-transparent border-b border-transparent hover:border-blue-300 dark:hover:border-[#303947] focus:border-blue-500 focus:outline-none py-1"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedBranches((prev) => ({
                          ...prev,
                          [rung.id]: !hasBranch,
                        }))
                      }
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold border cursor-pointer ${
                        hasBranch
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-[#2b3545]'
                      }`}
                    >
                      <GitBranch className="w-4 h-4" />
                      <span>{hasBranch ? 'إخفاء فرع التوازي' : '+ فرع توازي (OR)'}</span>
                    </button>

                    {rungs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteRung(rung.id)}
                        title="حذف السطر"
                        className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div dir="ltr" className="overflow-x-auto pb-1">
                  <div className="min-w-[620px] flex items-stretch gap-2">
                    <div
                      className={`w-2.5 rounded-full shrink-0 ${
                        snapshot.isRunning ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'
                      }`}
                      title="+24V Power Rail"
                    />

                    <div className="flex-1 space-y-2">
                      <div className="grid grid-cols-5 gap-2 items-center">
                        {[0, 1, 2, 3].map((slotIdx) => (
                          <div key={slotIdx}>
                            {renderCellSymbol(
                              rung.contacts[slotIdx],
                              Boolean(rPow?.mainCellsLit[slotIdx]),
                              false,
                              rung.id,
                              'main',
                              slotIdx
                            )}
                          </div>
                        ))}
                        <div>
                          {renderCellSymbol(
                            rung.output,
                            Boolean(rPow?.outputLit),
                            true,
                            rung.id,
                            'output',
                            0
                          )}
                        </div>
                      </div>

                      {hasBranch && (
                        <div className="grid grid-cols-5 gap-2 items-center">
                          {[0, 1].map((bIdx) => (
                            <div key={bIdx} className="relative">
                              <div
                                className={`absolute -top-3 ${
                                  bIdx === 0 ? 'left-1' : 'right-1'
                                } w-0.5 h-3 ${
                                  snapshot.isRunning && rPow?.branchActive
                                    ? 'bg-emerald-500'
                                    : 'bg-slate-400 dark:bg-slate-600'
                                }`}
                              />
                              {renderCellSymbol(
                                rung.branchContacts[bIdx],
                                Boolean(rPow?.branchCellsLit[bIdx]),
                                false,
                                rung.id,
                                'branch',
                                bIdx
                              )}
                            </div>
                          ))}
                          <div className="col-span-3 text-right pr-2 text-xs font-semibold text-slate-600 dark:text-slate-300" dir="rtl">
                            فرع توازي (OR) متصل مع الخانتين الأوليين للتعشيق الذاتي
                          </div>
                        </div>
                      )}
                    </div>

                    <div
                      className={`w-2.5 rounded-full shrink-0 ${
                        snapshot.isRunning && rPow?.outputLit
                          ? 'bg-emerald-500'
                          : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                      title="0V Return Rail"
                    />
                  </div>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={onAddRung}
            className="w-full py-3.5 px-4 rounded-2xl border-2 border-dashed border-blue-300 dark:border-[#303947] hover:border-blue-500 bg-white/80 dark:bg-[#222831]/80 hover:bg-blue-50 dark:hover:bg-[#2b3545] text-blue-700 dark:text-blue-300 font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة سطر برمجي جديد (Rung)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
