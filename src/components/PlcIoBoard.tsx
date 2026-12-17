import React from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { DEFAULT_PLC_OUTPUTS } from '../data/plcCatalog';
import {
  PlcExercise,
  PlcInputConfig,
  PlcSimulationSnapshot,
} from '../types/plc';

interface PlcIoBoardProps {
  inputs: PlcInputConfig[];
  snapshot: PlcSimulationSnapshot;
  activeExercise: PlcExercise | null;
  onInputPointerDown: (address: string) => void;
  onInputPointerUp: (address: string) => void;
  onToggleInputMode: (address: string) => void;
}

export const PlcIoBoard: React.FC<PlcIoBoardProps> = ({
  inputs,
  snapshot,
  activeExercise,
  onInputPointerDown,
  onInputPointerUp,
  onToggleInputMode,
}) => {
  const timers = Object.values(snapshot.timers);
  const counters = Object.values(snapshot.counters);

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#222831] border-r border-blue-200 dark:border-[#303947] overflow-y-auto p-4 space-y-5 text-slate-900 dark:text-slate-100">
      <section className="space-y-2.5 p-3 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
        <div className="flex items-center justify-between">
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
            لوحة المداخل (المفاتيح والحساسات)
          </h3>
          <span className="text-xs font-bold text-blue-600 dark:text-blue-400">اضغط للتجربة</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {inputs.map((inp) => {
            const isOn = snapshot.isRunning ? Boolean(snapshot.bits[inp.address]) : inp.active;
            const isToggle = inp.mode === 'toggle';

            return (
              <div
                key={inp.address}
                className={`rounded-xl border p-2 transition-colors ${
                  isOn
                    ? 'bg-emerald-100 dark:bg-emerald-950/60 border-emerald-500'
                    : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947]'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="font-mono-tech text-xs font-extrabold text-slate-800 dark:text-slate-200">
                    {inp.address}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleInputMode(inp.address)}
                    title="تبديل بين ضاغط لحظي ومفتاح ثابت"
                    className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#f4f8ff] dark:bg-[#181c22] border border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                  >
                    {isToggle ? 'مفتاح ثابت' : 'ضاغط لحظي'}
                  </button>
                </div>

                <button
                  type="button"
                  onPointerDown={() => onInputPointerDown(inp.address)}
                  onPointerUp={() => onInputPointerUp(inp.address)}
                  onPointerLeave={() => {
                    if (!isToggle && inp.active) onInputPointerUp(inp.address);
                  }}
                  className={`w-full py-2 px-2.5 rounded-lg text-xs sm:text-sm font-bold text-white transition-transform active:scale-95 cursor-pointer min-h-[44px] flex items-center justify-between ${
                    isOn
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-slate-600 dark:bg-slate-700 hover:bg-slate-500 dark:hover:bg-slate-600'
                  }`}
                >
                  <span className="truncate">{inp.labelAr}</span>
                  <span className="font-mono-tech text-xs bg-black/25 px-1.5 py-0.5 rounded">
                    {isOn ? '1' : '0'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-2.5 p-3 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
          لوحة المخارج المتحركة (الأحمال الفعلية)
        </h3>

        <div className="grid grid-cols-2 gap-2.5">
          {DEFAULT_PLC_OUTPUTS.map((out) => {
            const active = snapshot.isRunning && Boolean(snapshot.bits[out.address]);

            return (
              <div
                key={out.address}
                className={`rounded-xl border p-2.5 flex flex-col items-center text-center transition-colors ${
                  active
                    ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-500'
                    : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947]'
                }`}
              >
                <div className="w-full flex items-center justify-between text-xs font-bold mb-1">
                  <span className="font-mono-tech text-slate-800 dark:text-slate-200">
                    {out.address}
                  </span>
                  <span
                    className={
                      active
                        ? 'text-emerald-700 dark:text-emerald-400 font-extrabold'
                        : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {active ? 'يعمل ON' : 'متوقف'}
                  </span>
                </div>

                <div className="w-20 h-16 flex items-center justify-center">
                  {out.deviceType === 'lamp' && (
                    <svg viewBox="0 0 80 64" className="w-full h-full">
                      {active && (
                        <circle cx="40" cy="30" r="24" fill="#fde047" opacity="0.4" />
                      )}
                      <circle
                        cx="40"
                        cy="30"
                        r="16"
                        fill={active ? '#facc15' : '#475569'}
                        stroke={active ? '#ca8a04' : '#94a3b8'}
                        strokeWidth="2.5"
                      />
                      <rect x="33" y="46" width="14" height="8" rx="2" fill="#64748b" />
                    </svg>
                  )}

                  {out.deviceType === 'motor' && (
                    <svg viewBox="0 0 80 64" className="w-full h-full">
                      <rect
                        x="6"
                        y="38"
                        width="68"
                        height="14"
                        rx="7"
                        fill="#1e293b"
                        stroke="#64748b"
                        strokeWidth="2"
                      />
                      <g className={active ? 'rotor-spin-cw' : ''}>
                        <circle cx="20" cy="45" r="5" fill={active ? '#10b981' : '#64748b'} />
                        <line x1="16" y1="45" x2="24" y2="45" stroke="#fff" strokeWidth="1.5" />
                      </g>
                      <g className={active ? 'rotor-spin-cw' : ''}>
                        <circle cx="60" cy="45" r="5" fill={active ? '#10b981' : '#64748b'} />
                        <line x1="56" y1="45" x2="64" y2="45" stroke="#fff" strokeWidth="1.5" />
                      </g>
                      <rect
                        x={active ? '40' : '24'}
                        y="20"
                        width="18"
                        height="16"
                        rx="2"
                        fill={active ? '#ea580c' : '#64748b'}
                        className="transition-all duration-300"
                      />
                    </svg>
                  )}

                  {out.deviceType === 'fan' && (
                    <svg viewBox="0 0 80 64" className="w-full h-full">
                      <circle
                        cx="40"
                        cy="32"
                        r="24"
                        fill="#0f172a"
                        stroke={active ? '#f59e0b' : '#64748b'}
                        strokeWidth="2"
                      />
                      <g className={active ? 'rotor-spin-cw' : ''}>
                        <ellipse cx="40" cy="18" rx="4" ry="10" fill={active ? '#fbbf24' : '#64748b'} />
                        <ellipse cx="40" cy="46" rx="4" ry="10" fill={active ? '#fbbf24' : '#64748b'} />
                        <ellipse cx="26" cy="32" rx="10" ry="4" fill={active ? '#fbbf24' : '#64748b'} />
                        <ellipse cx="54" cy="32" rx="10" ry="4" fill={active ? '#fbbf24' : '#64748b'} />
                      </g>
                      <circle cx="40" cy="32" r="4.5" fill="#e2e8f0" />
                    </svg>
                  )}

                  {out.deviceType === 'alarm' && (
                    <svg viewBox="0 0 80 64" className="w-full h-full">
                      {active && (
                        <circle
                          cx="40"
                          cy="28"
                          r="22"
                          fill="#ef4444"
                          opacity="0.28"
                          className="fault-pulse-ring"
                        />
                      )}
                      <path
                        d="M 26 42 L 29 22 Q 40 12 51 22 L 54 42 Z"
                        fill={active ? '#ef4444' : '#475569'}
                        stroke={active ? '#fca5a5' : '#64748b'}
                        strokeWidth="2"
                      />
                      <rect x="22" y="42" width="36" height="8" rx="2" fill="#64748b" />
                    </svg>
                  )}
                </div>

                <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 mt-1">
                  {out.labelAr}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {(timers.length > 0 || counters.length > 0) && (
        <section className="space-y-2 p-3 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
          <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
            حالة المؤقتات والعدادات
          </h3>
          <div className="space-y-1.5">
            {timers.map((t) => (
              <div
                key={t.address}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs sm:text-sm"
              >
                <span className="font-mono-tech font-bold text-slate-800 dark:text-slate-200">
                  {t.address} (مؤقت)
                </span>
                <span className="font-mono-tech font-bold text-blue-600 dark:text-blue-400">
                  {t.elapsedSec.toFixed(1)}s / {t.presetSec}s {t.done ? '· مكتمل' : ''}
                </span>
              </div>
            ))}
            {counters.map((c) => (
              <div
                key={c.address}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs sm:text-sm"
              >
                <span className="font-mono-tech font-bold text-slate-800 dark:text-slate-200">
                  {c.address} (عدّاد)
                </span>
                <span className="font-mono-tech font-bold text-emerald-700 dark:text-emerald-400">
                  {c.currentCount} / {c.presetCount} {c.done ? '· وصل للهدف' : ''}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2.5 pt-2 border-t border-blue-200 dark:border-[#303947]">
        {snapshot.diagnostics.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-xs sm:text-sm font-extrabold text-red-700 dark:text-red-400 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>ملاحظات وأخطاء البرنامج ({snapshot.diagnostics.length})</span>
            </h3>
            {snapshot.diagnostics.map((d) => (
              <div
                key={d.id}
                className={`p-3 rounded-xl border text-xs sm:text-sm space-y-1 leading-relaxed ${
                  d.severity === 'error'
                    ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-900 dark:text-red-100'
                    : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-100'
                }`}
              >
                <div className="font-bold">{d.title}</div>
                <p>
                  <span className="font-bold">السبب: </span>
                  {d.reasonText}
                </p>
                <p>
                  <span className="font-bold">الحل: </span>
                  {d.solutionText}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-100 flex items-start gap-2 text-xs sm:text-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">برنامج السلم خالٍ من الأخطاء</div>
              <p className="text-emerald-800 dark:text-emerald-200/80 mt-0.5">
                {snapshot.isRunning
                  ? 'الـ PLC في وضع التشغيل (RUN). اضغط على المداخل أعلاه لمراقبة حركة الأحمال.'
                  : 'اضغط على "شغّل الـ PLC" في الأعلى لبدء تنفيذ البرنامج.'}
              </p>
            </div>
          </div>
        )}

        {activeExercise && (
          <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
            <div className="font-bold text-blue-900 dark:text-blue-200 flex items-center gap-1.5">
              <Info className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>تجربة: {activeExercise.titleAr}</span>
            </div>
            <p className="text-slate-600 dark:text-slate-300">{activeExercise.goalAr}</p>
            <ol className="list-decimal list-inside space-y-1">
              {activeExercise.stepsAr.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
        )}

        <div className="p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <span>
            ملاحظة تعليمية: محاكاة الـ PLC للتدريب والتعليم؛ راجع مهندس تحكم وتأكد من أزرار الطوارئ الصلبة (Hardwired E-Stop) قبل تشغيل أي آلة حقيقية.
          </span>
        </div>
      </section>
    </aside>
  );
};
