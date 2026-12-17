import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Copy,
  ShieldAlert,
  Sliders,
  Trash2,
  Wrench,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/componentCatalog';
import { calculateElectricalSizing } from '../engine/electricalCalc';
import { ExerciseDefinition, PlacedComponent, SimulationResult } from '../types/circuit';

const COLORABLE_TYPES = new Set(['lamp', 'buzzer', 'pb_start', 'pb_stop', 'switch_spst']);
const COMPONENT_COLOR_SWATCHES = [
  { hex: '#facc15', label: 'أصفر' },
  { hex: '#ef4444', label: 'أحمر' },
  { hex: '#22c55e', label: 'أخضر' },
  { hex: '#38bdf8', label: 'أزرق' },
  { hex: '#f97316', label: 'برتقالي' },
  { hex: '#f8fafc', label: 'أبيض' },
];

interface InspectorCalculatorPanelProps {
  activeMode?: 'diagnostics' | 'calculator' | 'safety';
  selectedComponent: PlacedComponent | null;
  simulation: SimulationResult;
  activeExercise: ExerciseDefinition | null;
  onUpdateComponent: (id: string, patch: Partial<PlacedComponent>) => void;
  onDeleteComponent: (id: string) => void;
  onDuplicateComponent?: (id: string) => void;
}

type PanelTab = 'diagnostics' | 'calculator' | 'safety';

export const InspectorCalculatorPanel: React.FC<InspectorCalculatorPanelProps> = ({
  activeMode,
  selectedComponent,
  simulation,
  activeExercise,
  onUpdateComponent,
  onDeleteComponent,
  onDuplicateComponent,
}) => {
  const [internalTab, setInternalTab] = useState<PanelTab>('diagnostics');
  const tab = activeMode ?? internalTab;

  const [phaseType, setPhaseType] = useState<'1ph' | '3ph'>('3ph');
  const [powerValue, setPowerValue] = useState<number>(4);
  const [powerUnit, setPowerUnit] = useState<'W' | 'kW' | 'HP'>('kW');
  const [cosPhi, setCosPhi] = useState<number>(0.85);
  const [lengthMeters, setLengthMeters] = useState<number>(25);

  const calc = useMemo(
    () =>
      calculateElectricalSizing({
        phaseType,
        powerValue,
        powerUnit,
        cosPhi,
        lengthMeters,
      }),
    [phaseType, powerValue, powerUnit, cosPhi, lengthMeters]
  );

  const syncFromCircuit = () => {
    setPhaseType(simulation.dominantVoltage === 400 ? '3ph' : '1ph');
    if (simulation.totalPowerWatts > 0) {
      if (simulation.totalPowerWatts >= 1000) {
        setPowerValue(Number((simulation.totalPowerWatts / 1000).toFixed(2)));
        setPowerUnit('kW');
      } else {
        setPowerValue(Math.round(simulation.totalPowerWatts));
        setPowerUnit('W');
      }
    }
    setCosPhi(simulation.dominantVoltage === 400 ? 0.85 : 0.9);
  };

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-[#222831] text-slate-900 dark:text-slate-100">
      {!activeMode && (
        <div className="p-2.5 border-b border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28]">
          <div className="grid grid-cols-3 gap-1 bg-white dark:bg-[#181c22] border border-blue-200 dark:border-[#303947] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setInternalTab('diagnostics')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                tab === 'diagnostics'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span>الفحص والأعطال</span>
            </button>
            <button
              type="button"
              onClick={() => setInternalTab('calculator')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                tab === 'calculator'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Calculator className="w-4 h-4 shrink-0" />
              <span>حاسبة الأسلاك</span>
            </button>
            <button
              type="button"
              onClick={() => setInternalTab('safety')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer ${
                tab === 'safety'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>السلامة</span>
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {tab === 'diagnostics' && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
                <div className="text-xs font-bold text-blue-700 dark:text-blue-300">الجهد النشط</div>
                <div className="text-lg font-extrabold font-mono-tech text-slate-900 dark:text-slate-100 mt-0.5">
                  {simulation.isRunning ? `${simulation.dominantVoltage} V` : 'متوقف'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
                <div className="text-xs font-bold text-blue-700 dark:text-blue-300">التيار الكلي المسحوب</div>
                <div className="text-lg font-extrabold font-mono-tech text-blue-600 dark:text-blue-400 mt-0.5">
                  {simulation.isRunning ? `${simulation.totalCurrentAmps.toFixed(2)} A` : '0.00 A'}
                </div>
              </div>
            </div>

            {simulation.faults.length > 0 ? (
              <div className="space-y-3">
                <h3 className="text-sm sm:text-base font-extrabold text-red-700 dark:text-red-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>التنبيهات والأعطال المكتشفة ({simulation.faults.length})</span>
                </h3>
                {simulation.faults.map((f) => (
                  <div
                    key={f.id}
                    className={`p-3.5 rounded-xl border space-y-2 ${
                      f.severity === 'error'
                        ? 'bg-red-50 dark:bg-red-950/60 border-red-300 dark:border-red-800 text-red-900 dark:text-red-100'
                        : 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-100'
                    }`}
                  >
                    <div className="font-extrabold text-sm">{f.title}</div>
                    <div className="text-xs sm:text-sm space-y-1.5 leading-relaxed">
                      <p>
                        <span className="font-bold">المكان: </span>
                        {f.locationText}
                      </p>
                      <p>
                        <span className="font-bold">السبب: </span>
                        {f.reasonText}
                      </p>
                      <p className="pt-1 border-t border-black/10 dark:border-white/10">
                        <span className="font-bold">الحل المقترح: </span>
                        {f.solutionText}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-100 flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm leading-relaxed">
                  <div className="font-extrabold text-sm">
                    {simulation.isRunning ? 'الدائرة تعمل بشكل سليم' : 'الدائرة جاهزة للتشغيل'}
                  </div>
                  <p className="text-emerald-800 dark:text-emerald-200/80 mt-0.5">
                    {simulation.isRunning
                      ? 'لا توجد أعطال قصر أو فقدان طور. اضغط على المفاتيح والضواغط مباشرة لاختبار التشغيل.'
                      : 'اضغط على زر "شغّل الدائرة" في الأعلى لمراقبة حركة التيار وعمل المصابيح والمحركات.'}
                  </p>
                </div>
              </div>
            )}

            {selectedComponent ? (
              <div className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                      {COMPONENT_CATALOG[selectedComponent.type].nameAr}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onDuplicateComponent && (
                      <button
                        type="button"
                        onClick={() => onDuplicateComponent(selectedComponent.id)}
                        title="نسخ العنصر"
                        aria-label="نسخ العنصر"
                        className="flex items-center justify-center p-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteComponent(selectedComponent.id)}
                      title="حذف العنصر"
                      aria-label="حذف العنصر"
                      className="flex items-center justify-center p-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    اسم القطعة على اللوحة
                  </label>
                  <input
                    type="text"
                    value={selectedComponent.label}
                    onChange={(e) =>
                      onUpdateComponent(selectedComponent.id, { label: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm rounded-xl border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {COLORABLE_TYPES.has(selectedComponent.type) && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      لون القطعة / الإضاءة
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {COMPONENT_COLOR_SWATCHES.map((sw) => {
                        const active = selectedComponent.settings.color === sw.hex;
                        return (
                          <button
                            key={sw.hex}
                            type="button"
                            title={sw.label}
                            onClick={() =>
                              onUpdateComponent(selectedComponent.id, {
                                settings: { ...selectedComponent.settings, color: sw.hex },
                              })
                            }
                            style={{ backgroundColor: sw.hex }}
                            className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                              active ? 'border-slate-900 dark:border-white scale-115 ring-2 ring-blue-500' : 'border-slate-400 dark:border-slate-600'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {(selectedComponent.type === 'mcb_1p' ||
                  selectedComponent.type === 'mcb_2p' ||
                  selectedComponent.type === 'mcb_3p' ||
                  selectedComponent.type === 'mccb_3p' ||
                  selectedComponent.type === 'rccb' ||
                  selectedComponent.type === 'rcbo_1p' ||
                  selectedComponent.type === 'voltage_protector' ||
                  selectedComponent.type === 'fuse' ||
                  selectedComponent.type === 'overload') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      تيار القطع / الضبط (أمبير):{' '}
                      <span className="font-mono-tech font-extrabold text-slate-900 dark:text-slate-100">
                        {selectedComponent.settings.ratedAmps ?? 16} A
                      </span>
                    </label>
                    <input
                      type="range"
                      min={selectedComponent.type === 'overload' ? 2 : 6}
                      max={selectedComponent.type === 'overload' ? 32 : selectedComponent.type === 'mccb_3p' ? 250 : 63}
                      step={selectedComponent.type === 'mccb_3p' ? 10 : 1}
                      value={selectedComponent.settings.ratedAmps ?? 16}
                      onChange={(e) =>
                        onUpdateComponent(selectedComponent.id, {
                          settings: {
                            ...selectedComponent.settings,
                            ratedAmps: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>
                )}

                {selectedComponent.type === 'source_1ph' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      جهد الشبكة التجريبي (فولت):{' '}
                      <span className="font-mono-tech font-extrabold text-blue-700 dark:text-blue-300">
                        {selectedComponent.settings.gridVoltage ?? 230} V
                      </span>
                    </label>
                    <input
                      type="range"
                      min={150}
                      max={275}
                      step={5}
                      value={selectedComponent.settings.gridVoltage ?? 230}
                      onChange={(e) =>
                        onUpdateComponent(selectedComponent.id, {
                          settings: {
                            ...selectedComponent.settings,
                            gridVoltage: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                    <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300 mt-1">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateComponent(selectedComponent.id, {
                            settings: { ...selectedComponent.settings, gridVoltage: 160 },
                          })
                        }
                        className="hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        تجربة هبوط 160V
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateComponent(selectedComponent.id, {
                            settings: { ...selectedComponent.settings, gridVoltage: 230 },
                          })
                        }
                        className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        طبيعي 230V
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateComponent(selectedComponent.id, {
                            settings: { ...selectedComponent.settings, gridVoltage: 265 },
                          })
                        }
                        className="hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        تجربة ارتفاع 265V
                      </button>
                    </div>
                  </div>
                )}

                {(selectedComponent.type === 'rccb' || selectedComponent.type === 'rcbo_1p') && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateComponent(selectedComponent.id, {
                        state: {
                          ...selectedComponent.state,
                          leakageSim: !selectedComponent.state.leakageSim,
                          tripped: !selectedComponent.state.leakageSim ? true : false,
                        },
                      })
                    }
                    className={`w-full py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold border cursor-pointer ${
                      selectedComponent.state.leakageSim
                        ? 'bg-red-600 border-red-500 text-white'
                        : 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    {selectedComponent.state.leakageSim
                      ? 'إزالة تسرب الأرضي وإعادة التشغيل'
                      : 'محاكاة تسرب أرضي / صعق (30mA)'}
                  </button>
                )}

                {(selectedComponent.type === 'lamp' || selectedComponent.type === 'socket_outlet') && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {selectedComponent.type === 'socket_outlet' ? 'حمل البريزة (واط): ' : 'قدرة المصباح (واط): '}
                      <span className="font-mono-tech font-extrabold text-slate-900 dark:text-slate-100">
                        {selectedComponent.settings.powerWatts ?? (selectedComponent.type === 'socket_outlet' ? 1200 : 100)} W
                      </span>
                    </label>
                    <input
                      type="range"
                      min={15}
                      max={selectedComponent.type === 'socket_outlet' ? 3500 : 1000}
                      step={selectedComponent.type === 'socket_outlet' ? 50 : 5}
                      value={selectedComponent.settings.powerWatts ?? (selectedComponent.type === 'socket_outlet' ? 1200 : 100)}
                      onChange={(e) =>
                        onUpdateComponent(selectedComponent.id, {
                          settings: {
                            ...selectedComponent.settings,
                            powerWatts: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>
                )}

                {(selectedComponent.type === 'motor_1ph' ||
                  selectedComponent.type === 'motor_3ph' ||
                  selectedComponent.type === 'ind_socket_3ph') && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        {selectedComponent.type === 'ind_socket_3ph' ? 'حمل المأخذ الصناعي (كيلوواط): ' : 'قدرة المحرك (كيلوواط): '}
                        <span className="font-mono-tech font-extrabold text-slate-900 dark:text-slate-100">
                          {selectedComponent.settings.powerKw ?? 4} kW
                        </span>
                      </label>
                      <input
                        type="range"
                        min={0.5}
                        max={22}
                        step={0.5}
                        value={selectedComponent.settings.powerKw ?? 4}
                        onChange={(e) =>
                          onUpdateComponent(selectedComponent.id, {
                            settings: {
                              ...selectedComponent.settings,
                              powerKw: Number(e.target.value),
                            },
                          })
                        }
                        className="w-full accent-blue-600 cursor-pointer"
                      />
                    </div>

                    {selectedComponent.type !== 'ind_socket_3ph' && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateComponent(selectedComponent.id, {
                            state: {
                              ...selectedComponent.state,
                              overloadSim: !selectedComponent.state.overloadSim,
                            },
                          })
                        }
                        className={`w-full py-2.5 px-3 rounded-xl text-xs sm:text-sm font-bold border transition-colors cursor-pointer ${
                          selectedComponent.state.overloadSim
                            ? 'bg-red-600 border-red-500 text-white'
                            : 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-200 dark:hover:bg-amber-900/60'
                        }`}
                      >
                        {selectedComponent.state.overloadSim
                          ? 'إلغاء محاكاة الحمل الزائد (175%)'
                          : 'تجربة عطل: محاكاة حمل ميكانيكي زائد (175%)'}
                      </button>
                    )}
                  </div>
                )}

                {selectedComponent.type === 'timer' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      زمن التحويل (ثانية):{' '}
                      <span className="font-mono-tech font-extrabold text-slate-900 dark:text-slate-100">
                        {selectedComponent.settings.timerSec ?? 3} ثوانٍ
                      </span>
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={1}
                      value={selectedComponent.settings.timerSec ?? 3}
                      onChange={(e) =>
                        onUpdateComponent(selectedComponent.id, {
                          settings: {
                            ...selectedComponent.settings,
                            timerSec: Number(e.target.value),
                          },
                        })
                      }
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>
                )}
              </div>
            ) : (
              activeExercise && (
                <div className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-2.5">
                  <div className="flex items-center gap-1.5 text-blue-900 dark:text-blue-200 font-extrabold text-sm sm:text-base">
                    <Wrench className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>خطوات تجربة: {activeExercise.titleAr}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeExercise.goalAr}
                  </p>
                  <ol className="space-y-1.5 text-xs sm:text-sm text-slate-800 dark:text-slate-200 list-decimal list-inside">
                    {activeExercise.stepsAr.map((step, i) => (
                      <li key={i} className="leading-relaxed">
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>
              )
            )}
          </>
        )}

        {tab === 'calculator' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                حاسبة التيار والسلك والقاطع
              </h3>
              <button
                type="button"
                onClick={syncFromCircuit}
                className="px-3 py-1.5 rounded-xl bg-blue-100 dark:bg-blue-900/50 hover:bg-blue-200 dark:hover:bg-blue-800/60 text-blue-700 dark:text-blue-200 text-xs font-bold cursor-pointer"
              >
                جلب من الدائرة
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-[#f4f8ff] dark:bg-[#181c22] border border-blue-200 dark:border-[#303947] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setPhaseType('1ph')}
                className={`py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
                  phaseType === '1ph' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                أحادي الطور (230V)
              </button>
              <button
                type="button"
                onClick={() => setPhaseType('3ph')}
                className={`py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
                  phaseType === '3ph' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                ثلاثي الطور (400V)
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    قدرة الحمل
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={powerValue}
                    onChange={(e) => setPowerValue(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] text-slate-900 dark:text-slate-100 font-mono-tech text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الوحدة
                  </label>
                  <select
                    value={powerUnit}
                    onChange={(e) => setPowerUnit(e.target.value as 'W' | 'kW' | 'HP')}
                    className="w-full px-2 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] text-slate-900 dark:text-slate-100 text-sm font-bold"
                  >
                    <option value="kW">kW</option>
                    <option value="W">W</option>
                    <option value="HP">HP حصان</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    معامل القدرة (cosφ):{' '}
                    <span className="font-mono-tech text-slate-900 dark:text-slate-100">
                      {cosPhi.toFixed(2)}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0.65}
                    max={1}
                    step={0.01}
                    value={cosPhi}
                    onChange={(e) => setCosPhi(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    طول السلك (متر):{' '}
                    <span className="font-mono-tech text-slate-900 dark:text-slate-100">
                      {lengthMeters}m
                    </span>
                  </label>
                  <input
                    type="range"
                    min={5}
                    max={150}
                    step={5}
                    value={lengthMeters}
                    onChange={(e) => setLengthMeters(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-center">
                <div className="text-xs text-blue-700 dark:text-blue-300 font-bold">التيار</div>
                <div className="text-base font-extrabold font-mono-tech text-slate-900 dark:text-white mt-0.5">
                  {calc.currentAmps.toFixed(1)} A
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-center">
                <div className="text-xs text-emerald-800 dark:text-emerald-300 font-bold">مقطع السلك</div>
                <div className="text-base font-extrabold font-mono-tech text-slate-900 dark:text-white mt-0.5">
                  {calc.recommendedCableMm2} mm²
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-center">
                <div className="text-xs text-blue-700 dark:text-blue-300 font-bold">القاطع (MCB)</div>
                <div className="text-base font-extrabold font-mono-tech text-slate-900 dark:text-white mt-0.5">
                  {calc.recommendedBreakerA} A
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-2">
              <div className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-200">
                المعادلة وخطوات الحساب:
              </div>
              <div
                dir="ltr"
                className="font-mono-tech text-xs sm:text-sm bg-white dark:bg-[#181c22] border border-blue-200 dark:border-[#303947] rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-semibold"
              >
                <div>{calc.formulaText}</div>
                <div className="text-blue-600 dark:text-blue-400 mt-1">{calc.substitutionText}</div>
              </div>
              <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed space-y-1">
                <p>
                  <span className="font-bold">تحقق الأمان: </span>
                  {calc.ruleCheckText}
                </p>
                <p>
                  <span className="font-bold">هبوط الجهد: </span>
                  <span className="font-mono-tech font-bold">
                    {calc.voltageDropVolts.toFixed(1)}V ({calc.voltageDropPercent.toFixed(2)}%)
                  </span>
                  {calc.cableUpgradedForDrop && ' — تم تكبير مقطع السلك لتجنب هبوط الجهد فوق 3%.'}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              ملاحظة تعليمية: الحسابات تعتمد على كابلات نحاس PVC قياسية وفق معيار IEC، وتحتاج تدقيق مهندس أو فني مختص حسب حرارة الجو وطريقة التمديد قبل التنفيذ.
            </p>
          </div>
        )}

        {tab === 'safety' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-red-900 dark:text-red-100 space-y-1.5">
              <div className="font-extrabold text-sm sm:text-base flex items-center gap-1.5">
                <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400" />
                تنبيه مهم قبل العمل العملي
              </div>
              <p className="text-xs sm:text-sm leading-relaxed text-red-800 dark:text-red-200/90">
                هذا البرنامج أداة تعليمية للمحاكاة والتدريب. جميع النتائج والقياسات تحتاج تدقيق فني أو مهندس كهرباء مختص قبل التنفيذ على أرض الواقع.
              </p>
            </div>

            <div className="space-y-2.5 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                الخطوات الذهبية للسلامة الكهربائية:
              </h4>
              <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
                1. افصل القاطع الرئيسي أولاً وتأكد من وضع علامة تحذير (LOTO) حتى لا يرفعه أحد أثناء عملك.
              </div>
              <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
                2. افحص انعدام الجهد (Zero Voltage) باستخدام مفك فحص معتمد أو جهاز الملتيميتر قبل لمس أي سلك.
              </div>
              <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
                3. التزم بألوان الأسلاك القياسية (IEC): البني/الأسود/الرمادي للفازات، الأزرق للبارد (N)، والأصفر-الأخضر للتأريض (PE).
              </div>
              <div className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947]">
                4. لا تضع قاطعاً أكبر من قدرة تحمّل السلك، لأن وظيفة القاطع حماية السلك من الاحتراق قبل أن يحترق العازل.
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
