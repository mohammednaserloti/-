import React, { useEffect, useState } from 'react';
import { Droplets, Gauge, Play, RotateCcw, Waves } from 'lucide-react';
import { CCNode, CCProcessType, CCSimResult } from './types';

interface ProcessesPanelProps {
  activeProcess: CCProcessType;
  onChangeProcess: (p: CCProcessType) => void;
  nodes: CCNode[];
  sim: CCSimResult | null;
  isSimRunning: boolean;
  onSetSensorByTag: (tagMatches: string[], triggered: boolean) => void;
  onToggleSim: () => void;
}

export const ProcessesPanel: React.FC<ProcessesPanelProps> = ({
  activeProcess,
  onChangeProcess,
  nodes,
  sim,
  isSimRunning,
  onSetSensorByTag,
  onToggleSim,
}) => {
  const [tankLevel, setTankLevel] = useState(42);
  const [wellLevel, setWellLevel] = useState(78);
  const [pressureBar, setPressureBar] = useState(2.2);
  const [drainRate, setDrainRate] = useState(2.4);

  const isAnyMotorOrCoilOn = (tags: string[]) => {
    if (!sim?.isRunning) return false;
    for (const t of tags) {
      if (sim.energizedCoils[t.toUpperCase()]) return true;
    }
    return false;
  };

  const pump1Running = isAnyMotorOrCoilOn(['K1', 'KM1', 'M1']) ||
    nodes.some((n) => (n.type === 'motor_3ph' || n.type === 'motor_1ph') && n.tag.toUpperCase().includes('1') && sim?.motorStates[n.id]?.running);
  const pump2Running = isAnyMotorOrCoilOn(['K2', 'KM2', 'M2']) ||
    nodes.some((n) => (n.type === 'motor_3ph' || n.type === 'motor_1ph') && n.tag.toUpperCase().includes('2') && sim?.motorStates[n.id]?.running);

  // Live physical process loop coupled to circuit sensors!
  useEffect(() => {
    if (!isSimRunning) return;
    const id = window.setInterval(() => {
      if (activeProcess === 'water_tank') {
        setTankLevel((lvl) => {
          const fill = pump1Running ? 5.2 : 0;
          const next = Math.max(0, Math.min(100, lvl + fill - drainRate));
          // Auto-trigger float switches in the schematic
          onSetSensorByTag(['FL1', 'LS1', 'LOW'], next <= 20);
          onSetSensorByTag(['FL2', 'LS2', 'HIGH'], next >= 85);
          return next;
        });
      } else if (activeProcess === 'pumping_station') {
        setPressureBar((p) => {
          const gain = (pump1Running ? 0.25 : 0) + (pump2Running ? 0.25 : 0);
          const next = Math.max(0.5, Math.min(6.0, p + gain - drainRate * 0.08));
          onSetSensorByTag(['PS1', 'PS'], next <= 2.4);
          onSetSensorByTag(['FW1', 'FS1'], pump1Running || pump2Running);
          return Number(next.toFixed(2));
        });
      } else {
        setWellLevel((wl) => {
          const drop = pump1Running ? 3.5 : -1.8;
          const next = Math.max(0, Math.min(100, wl - drop));
          onSetSensorByTag(['FL1', 'DRY', 'LS1'], next <= 18);
          return next;
        });
        setTankLevel((tl) => {
          const fill = pump1Running && wellLevel > 15 ? 4.5 : 0;
          const next = Math.max(0, Math.min(100, tl + fill - drainRate * 0.7));
          onSetSensorByTag(['FL2', 'HIGH', 'LS2'], next >= 88);
          return next;
        });
      }
    }, 350);
    return () => window.clearInterval(id);
  }, [isSimRunning, activeProcess, pump1Running, pump2Running, drainRate, wellLevel, onSetSensorByTag]);

  const tabs: Array<{ id: CCProcessType; title: string; icon: React.ReactNode }> = [
    { id: 'water_tank', title: 'خزان الماء (Water Tank)', icon: <Droplets className="w-4 h-4" /> },
    { id: 'pumping_station', title: 'محطة ضخ (Pumping Station)', icon: <Gauge className="w-4 h-4" /> },
    { id: 'borehole_pump', title: 'مضخة بئر غاطسة (Borehole)', icon: <Waves className="w-4 h-4" /> },
  ];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 bg-[#f1f5f9] dark:bg-[#141921] space-y-3" dir="rtl">
      <div className="flex flex-wrap items-center gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeProcess(t.id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
              activeProcess === t.id
                ? 'bg-cyan-600 border-cyan-500 text-white shadow-sm'
                : 'bg-white dark:bg-[#1e2632] border-slate-200 dark:border-[#303b4d] text-slate-700 dark:text-slate-200'
            }`}
          >
            {t.icon}
            <span>{t.title}</span>
          </button>
        ))}

        <div className="flex-1" />

        <button
          type="button"
          onClick={() => {
            setTankLevel(40);
            setWellLevel(78);
            setPressureBar(2.2);
          }}
          className="flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-[#1e2632] border border-slate-200 dark:border-[#303b4d] text-slate-600 dark:text-slate-300 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>إعادة ضبط</span>
        </button>
      </div>

      {/* Live Animated SVG Stage */}
      <div className="bg-white dark:bg-[#1b222c] border border-slate-200 dark:border-[#2d3848] rounded-2xl p-4 shadow-sm">
        {activeProcess === 'water_tank' && (
          <div className="grid md:grid-cols-[1fr_240px] gap-4 items-center">
            <svg viewBox="0 0 420 260" className="w-full max-w-xl mx-auto">
              {/* Pipe from pump to tank */}
              <path d="M 80 205 L 80 65 L 185 65 L 185 88" fill="none" stroke={pump1Running ? '#0ea5e9' : '#64748b'} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" />
              {pump1Running && (
                <path d="M 80 205 L 80 65 L 185 65 L 185 88" fill="none" stroke="#e0f2fe" strokeWidth={4} strokeDasharray="10 10" className="animate-pulse" />
              )}
              {/* Pump */}
              <circle cx={80} cy={210} r={28} fill={pump1Running ? '#16a34a' : '#334155'} stroke="#e2e8f0" strokeWidth={3} />
              <text x={80} y={214} textAnchor="middle" fill="#fff" fontSize={12} fontWeight={800}>P1</text>
              <text x={80} y={252} textAnchor="middle" fill={pump1Running ? '#22c55e' : '#94a3b8'} fontSize={11} fontWeight={800}>
                {pump1Running ? 'المضخة تعمل' : 'متوقفة'}
              </text>

              {/* Water Tank */}
              <rect x={165} y={85} width={160} height={145} rx={12} fill="#0f172a" stroke="#64748b" strokeWidth={4} />
              <rect
                x={171}
                y={85 + 140 * (1 - tankLevel / 100)}
                width={148}
                height={Math.max(4, 140 * (tankLevel / 100))}
                rx={6}
                fill="#0284c7"
                opacity={0.85}
              />
              {/* Float indicators */}
              <line x1={325} y1={108} x2={345} y2={108} stroke={tankLevel >= 85 ? '#22c55e' : '#64748b'} strokeWidth={3} />
              <text x={352} y={112} fill={tankLevel >= 85 ? '#22c55e' : '#94a3b8'} fontSize={11} fontWeight={800}>FL2 (ممتلئ)</text>

              <line x1={325} y1={202} x2={345} y2={202} stroke={tankLevel <= 20 ? '#ef4444' : '#64748b'} strokeWidth={3} />
              <text x={352} y={206} fill={tankLevel <= 20 ? '#ef4444' : '#94a3b8'} fontSize={11} fontWeight={800}>FL1 (منخفض)</text>

              <text x={245} y={162} textAnchor="middle" fill="#fff" fontSize={26} fontWeight={900}>
                {Math.round(tankLevel)}%
              </text>
            </svg>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#131820] border border-slate-200 dark:border-[#2a3444]">
                <div className="font-extrabold text-slate-700 dark:text-slate-200 mb-1">حالة الربط مع المخطط</div>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  المضخة P1 ترتبط تلقائياً بملف <span className="font-mono text-cyan-500 font-bold">K1 / KM1</span>. عندما ينخفض المستوى أقل من 20% تتفعل عوامة <span className="font-mono font-bold">FL1</span>، وعند 85% تفصل عوامة <span className="font-mono font-bold">FL2</span>.
                </p>
              </div>
              <label className="block font-bold text-slate-600 dark:text-slate-300">
                معدل استهلاك الماء: {drainRate.toFixed(1)}
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={0.2}
                  value={drainRate}
                  onChange={(e) => setDrainRate(Number(e.target.value))}
                  className="w-full mt-1 accent-cyan-500"
                />
              </label>
            </div>
          </div>
        )}

        {activeProcess === 'pumping_station' && (
          <div className="grid md:grid-cols-[1fr_240px] gap-4 items-center">
            <svg viewBox="0 0 420 250" className="w-full max-w-xl mx-auto">
              {/* Manifold */}
              <path d="M 60 80 L 340 80" stroke={pump1Running || pump2Running ? '#0ea5e9' : '#64748b'} strokeWidth={14} strokeLinecap="round" />
              <path d="M 120 180 L 120 80" stroke={pump1Running ? '#0ea5e9' : '#64748b'} strokeWidth={10} />
              <path d="M 250 180 L 250 80" stroke={pump2Running ? '#0ea5e9' : '#64748b'} strokeWidth={10} />
              {/* Pump 1 */}
              <circle cx={120} cy={185} r={30} fill={pump1Running ? '#16a34a' : '#334155'} stroke="#e2e8f0" strokeWidth={3} />
              <text x={120} y={190} textAnchor="middle" fill="#fff" fontSize={13} fontWeight={800}>P1</text>
              {/* Pump 2 */}
              <circle cx={250} cy={185} r={30} fill={pump2Running ? '#2563eb' : '#334155'} stroke="#e2e8f0" strokeWidth={3} />
              <text x={250} y={190} textAnchor="middle" fill="#fff" fontSize={13} fontWeight={800}>P2</text>
              {/* Pressure Gauge */}
              <circle cx={340} cy={130} r={42} fill="#0f172a" stroke={pressureBar < 2.2 ? '#ef4444' : '#22c55e'} strokeWidth={4} />
              <text x={340} y={128} textAnchor="middle" fill="#fff" fontSize={19} fontWeight={900}>
                {pressureBar.toFixed(1)}
              </text>
              <text x={340} y={145} textAnchor="middle" fill="#94a3b8" fontSize={10} fontWeight={800}>BAR</text>
              <text x={340} y={192} textAnchor="middle" fill="#94a3b8" fontSize={10} fontWeight={700}>PS1 ({pressureBar <= 2.4 ? 'منخفض' : 'جيد'})</text>
            </svg>
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#131820] border border-slate-200 dark:border-[#2a3444]">
                <div className="font-extrabold text-slate-700 dark:text-slate-200 mb-1">محطة مضختين (Lead / Lag)</div>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  ترتبط <span className="font-mono font-bold text-emerald-500">K1/KM1</span> بالمضخة P1 و<span className="font-mono font-bold text-blue-500">K2/KM2</span> بالمضخة P2. يضغط حساس <span className="font-mono font-bold">PS1</span> تلقائياً عند هبوط الضغط أقل من 2.4 بار.
                </p>
              </div>
              <label className="block font-bold text-slate-600 dark:text-slate-300">
                السحب من الشبكة: {drainRate.toFixed(1)}
                <input
                  type="range"
                  min={0.4}
                  max={6}
                  step={0.2}
                  value={drainRate}
                  onChange={(e) => setDrainRate(Number(e.target.value))}
                  className="w-full mt-1 accent-cyan-500"
                />
              </label>
            </div>
          </div>
        )}

        {activeProcess === 'borehole_pump' && (
          <div className="grid md:grid-cols-[1fr_240px] gap-4 items-center">
            <svg viewBox="0 0 420 260" className="w-full max-w-xl mx-auto">
              {/* Ground line */}
              <rect x={0} y={115} width={420} height={8} fill="#78350f" />
              {/* Borehole shaft */}
              <rect x={60} y={123} width={60} height={125} fill="#0f172a" stroke="#64748b" strokeWidth={3} />
              <rect
                x={63}
                y={123 + 122 * (1 - wellLevel / 100)}
                width={54}
                height={Math.max(4, 122 * (wellLevel / 100))}
                fill="#0369a1"
              />
              {/* Submersible pump */}
              <rect x={76} y={200} width={28} height={36} rx={4} fill={pump1Running ? '#16a34a' : '#475569'} stroke="#fff" strokeWidth={1.5} />
              {/* Riser pipe */}
              <path d="M 90 200 L 90 48 L 245 48 L 245 62" fill="none" stroke={pump1Running && wellLevel > 15 ? '#0ea5e9' : '#64748b'} strokeWidth={10} />
              {/* Surface tank */}
              <rect x={220} y={60} width={140} height={55} rx={8} fill="#0f172a" stroke="#64748b" strokeWidth={3} />
              <rect
                x={224}
                y={60 + 50 * (1 - tankLevel / 100)}
                width={132}
                height={Math.max(3, 50 * (tankLevel / 100))}
                rx={4}
                fill="#0ea5e9"
              />
              <text x={290} y={94} textAnchor="middle" fill="#fff" fontSize={14} fontWeight={800}>
                {Math.round(tankLevel)}%
              </text>
              <text x={90} y={175} textAnchor="middle" fill="#fff" fontSize={11} fontWeight={800}>
                بئر {Math.round(wellLevel)}%
              </text>
              {wellLevel <= 18 && (
                <text x={150} y={230} fill="#ef4444" fontSize={12} fontWeight={800}>
                  ⚠️ جفاف البئر (FL1)
                </text>
              )}
            </svg>
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#131820] border border-slate-200 dark:border-[#2a3444]">
                <div className="font-extrabold text-slate-700 dark:text-slate-200 mb-1">حماية الغاطسة من الجفاف</div>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  إذا انخفض منسوب البئر أقل من 18% يفعل حساس الجفاف <span className="font-mono font-bold text-rose-500">FL1</span> لإيقاف المضخة وحمايتها من الاحتراق، وعند امتلاء الخزان يفصل <span className="font-mono font-bold">FL2</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWellLevel(12)}
                className="w-full py-2 rounded-xl bg-rose-600/15 border border-rose-500/40 text-rose-600 dark:text-rose-400 font-extrabold cursor-pointer"
              >
                محاكاة جفاف البئر الآن
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
