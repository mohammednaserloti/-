import React, { useEffect, useState } from 'react';
import { Info, ShieldAlert, X } from 'lucide-react';
import type { ElementFullInfo } from '../data/elementNames';
import { AtsDeviceArtwork } from './AtsDeviceArtwork';

export interface ActiveTooltipState {
  info: ElementFullInfo;
  clientX: number;
  clientY: number;
}

interface LongPressTooltipProps {
  tooltip: ActiveTooltipState | null;
  onDismiss: () => void;
  onOpenDetails: (info: ElementFullInfo) => void;
}

/**
 * Floating tooltip shown on ~500ms long-press without movement.
 * Stays strictly within viewport edges and provides a single icon button to open full details.
 */
export const LongPressTooltip: React.FC<LongPressTooltipProps> = ({
  tooltip,
  onDismiss,
  onOpenDetails,
}) => {
  if (!tooltip) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
  const boxW = Math.min(276, vw - 20);
  const estH = 104;

  let left = tooltip.clientX - boxW / 2;
  left = Math.max(10, Math.min(vw - boxW - 10, left));

  let top = tooltip.clientY - estH - 22;
  if (top < 12) {
    top = Math.min(vh - estH - 12, tooltip.clientY + 24);
  }

  const ratings = [tooltip.info.voltageAr, tooltip.info.currentAr, tooltip.info.powerAr]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      role="tooltip"
      dir="rtl"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      style={{
        left: `${Math.round(left)}px`,
        top: `${Math.round(top)}px`,
        width: `${Math.round(boxW)}px`,
      }}
      className="fixed z-[260] rounded-2xl bg-white dark:bg-[#111827] border border-orange-400/90 dark:border-orange-500/80 text-slate-900 dark:text-white shadow-2xl p-2.5 flex items-start gap-2.5"
    >
      <div className="w-12 h-10 rounded-xl bg-slate-50 dark:bg-white border border-slate-200 dark:border-slate-600 p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
        {tooltip.info.imageUrl ? (
          <img
            src={tooltip.info.imageUrl}
            alt={tooltip.info.fullNameAr}
            draggable={false}
            className="w-full h-full object-contain"
          />
        ) : (
          <AtsDeviceArtwork kind={tooltip.info.artworkKind} className="w-full h-full" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[12px] font-extrabold leading-snug text-orange-700 dark:text-orange-300">
          {tooltip.info.fullNameAr}
          {tooltip.info.enName && (
            <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-300 ms-1" dir="ltr">
              ({tooltip.info.enName})
            </span>
          )}
        </div>
        <div className="text-[10.5px] text-slate-700 dark:text-slate-200 leading-snug mt-0.5">
          {tooltip.info.functionAr}
        </div>
        {ratings && (
          <div className="text-[10px] font-mono-tech font-bold text-sky-700 dark:text-sky-300 mt-1" dir="ltr">
            {ratings}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            const info = tooltip.info;
            onDismiss();
            onOpenDetails(info);
          }}
          aria-label="تفاصيل"
          title="تفاصيل"
          className="w-7 h-7 rounded-xl bg-orange-600 hover:bg-orange-500 text-white flex items-center justify-center cursor-pointer"
        >
          <Info className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="إغلاق"
          title="إغلاق"
          className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

interface ElementDetailsModalProps {
  info: ElementFullInfo | null;
  onClose: () => void;
}

export const ElementDetailsModal: React.FC<ElementDetailsModalProps> = ({ info, onClose }) => {
  if (!info) return null;

  return (
    <div
      className="fixed inset-0 z-[270] bg-slate-950/70 flex items-center justify-center p-4"
      onClick={onClose}
      dir="rtl"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[min(95vw,440px)] max-h-[88vh] flex flex-col rounded-3xl bg-white dark:bg-[#1e242e] border border-orange-200 dark:border-[#344052] shadow-2xl overflow-hidden"
      >
        <div className="p-3.5 bg-slate-100 dark:bg-slate-900 text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold text-orange-600 dark:text-orange-400">{info.categoryAr}</div>
            <div className="text-sm font-extrabold truncate">{info.fullNameAr}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            title="إغلاق"
            className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto flex-1 min-h-0">
          <div className={`w-full ${info.imageUrl ? 'h-48 bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700' : 'h-36 bg-slate-100 dark:bg-[#0f172a] border-slate-200 dark:border-slate-700'} rounded-2xl border p-2 flex items-center justify-center overflow-hidden`}>
            {info.imageUrl ? (
              <img
                src={info.imageUrl}
                alt={info.fullNameAr}
                draggable={false}
                className="w-full h-full object-contain"
              />
            ) : (
              <AtsDeviceArtwork kind={info.artworkKind} className="w-full h-full max-w-[200px]" />
            )}
          </div>

          <div className="space-y-1.5">
            {info.enName && (
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400" dir="ltr">
                {info.enName} · {info.shortCode}
              </div>
            )}
            <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
              {info.functionAr}
            </p>
          </div>

          {info.howItWorksAr && (
            <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-700/50 p-2.5 text-xs text-indigo-950 dark:text-indigo-100 space-y-1">
              <div className="text-[10.5px] font-extrabold text-indigo-700 dark:text-indigo-300">طريقة العمل</div>
              <p className="leading-relaxed font-semibold">{info.howItWorksAr}</p>
            </div>
          )}

          {(info.voltageAr || info.currentAr || info.powerAr || info.extraSpecAr) && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              {info.voltageAr && (
                <div className="rounded-xl bg-slate-100 dark:bg-[#151a22] p-2">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">الجهد</div>
                  <div className="font-mono-tech font-extrabold text-sky-600 dark:text-sky-400" dir="ltr">
                    {info.voltageAr}
                  </div>
                </div>
              )}
              {info.currentAr && (
                <div className="rounded-xl bg-slate-100 dark:bg-[#151a22] p-2">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">التيار</div>
                  <div className="font-mono-tech font-extrabold text-amber-600 dark:text-amber-400">
                    {info.currentAr}
                  </div>
                </div>
              )}
              {info.powerAr && (
                <div className="rounded-xl bg-slate-100 dark:bg-[#151a22] p-2">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">القدرة</div>
                  <div className="font-mono-tech font-extrabold text-emerald-600 dark:text-emerald-400" dir="ltr">
                    {info.powerAr}
                  </div>
                </div>
              )}
              {info.extraSpecAr && (
                <div className="rounded-xl bg-slate-100 dark:bg-[#151a22] p-2">
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">التصنيف / المواصفة</div>
                  <div className="font-extrabold text-violet-600 dark:text-violet-400">
                    {info.extraSpecAr}
                  </div>
                </div>
              )}
            </div>
          )}

          {(info.wiringNotesAr || info.wiringAr) && (
            <div className="rounded-2xl bg-sky-50 dark:bg-sky-950/35 border border-sky-300/70 dark:border-sky-700/60 p-2.5 text-xs text-sky-950 dark:text-sky-100 space-y-1">
              <div className="text-[10.5px] font-extrabold text-sky-700 dark:text-sky-300">طريقة الربط والتوصيل</div>
              <p className="leading-relaxed font-semibold">{info.wiringNotesAr || info.wiringAr}</p>
            </div>
          )}

          {info.pins && info.pins.length > 0 && (
            <div className="rounded-2xl bg-slate-100 dark:bg-[#151a22] border border-slate-200 dark:border-[#2a3340] p-2.5 text-xs space-y-1.5">
              <div className="text-[10.5px] font-extrabold text-slate-700 dark:text-slate-300">أطراف التوصيل</div>
              <div className="space-y-1">
                {info.pins.map((p, idx) => (
                  <div key={`${p.pin}-${idx}`} className="flex items-start gap-2 text-[11px]">
                    <span
                      dir="ltr"
                      className="shrink-0 px-1.5 py-0.5 rounded bg-white dark:bg-[#232b36] border border-slate-300 dark:border-slate-600 font-mono-tech font-extrabold text-sky-700 dark:text-sky-300"
                    >
                      {p.pin}
                    </span>
                    <span className="text-slate-700 dark:text-slate-200 font-semibold leading-snug pt-0.5">
                      {p.desc}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {info.safetyTipAr && (
            <div className="flex items-start gap-2 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 dark:border-amber-700/60 p-2.5 text-xs text-amber-900 dark:text-amber-200">
              <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{info.safetyTipAr}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Helper hook for clean 500ms long-press detection on any DOM button/card
 * without interfering with scrolling, clicking, or dragging.
 */
export function useLongPressInfo(
  onTrigger: (info: ElementFullInfo, clientX: number, clientY: number) => void
) {
  const [timerId, setTimerId] = useState<number | null>(null);
  const startPosRef = React.useRef<{ x: number; y: number } | null>(null);
  const firedRef = React.useRef(false);

  useEffect(() => {
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [timerId]);

  const cancel = React.useCallback(() => {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      setTimerId(null);
    }
    startPosRef.current = null;
  }, [timerId]);

  const makeHandlers = React.useCallback(
    (getInfo: () => ElementFullInfo) => ({
      onPointerDown: (e: React.PointerEvent) => {
        firedRef.current = false;
        const x = e.clientX;
        const y = e.clientY;
        startPosRef.current = { x, y };
        if (timerId !== null) window.clearTimeout(timerId);
        const id = window.setTimeout(() => {
          firedRef.current = true;
          try {
            navigator.vibrate?.(22);
          } catch {
            // ignore
          }
          onTrigger(getInfo(), x, y);
        }, 480);
        setTimerId(id);
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (!startPosRef.current) return;
        const dx = e.clientX - startPosRef.current.x;
        const dy = e.clientY - startPosRef.current.y;
        if (dx * dx + dy * dy > 100) {
          cancel();
        }
      },
      onPointerUp: () => cancel(),
      onPointerCancel: () => cancel(),
      onPointerLeave: () => cancel(),
      onContextMenu: (e: React.MouseEvent) => {
        if (firedRef.current) e.preventDefault();
      },
    }),
    [cancel, onTrigger, timerId]
  );

  return { makeHandlers, wasLongPressed: () => firedRef.current };
}
