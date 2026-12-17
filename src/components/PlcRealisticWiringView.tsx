import React from 'react';
import { DEFAULT_PLC_OUTPUTS } from '../data/plcCatalog';
import { PlcInputConfig, PlcSimulationSnapshot } from '../types/plc';

interface PlcRealisticWiringViewProps {
  inputs: PlcInputConfig[];
  snapshot: PlcSimulationSnapshot;
  onInputPointerDown: (address: string) => void;
  onInputPointerUp: (address: string) => void;
  onToggleInputMode: (address: string) => void;
}

export const PlcRealisticWiringView: React.FC<PlcRealisticWiringViewProps> = ({
  inputs,
  snapshot,
  onInputPointerDown,
  onInputPointerUp,
  onToggleInputMode,
}) => {
  const inputX = [195, 290, 385, 480, 575, 670];
  const outputX = [250, 390, 530, 670];
  const timers = Object.values(snapshot.timers);
  const counters = Object.values(snapshot.counters);

  return (
    <div className="flex-1 h-full overflow-y-auto overflow-x-hidden bg-[#eef5ff] dark:bg-[#181c22] p-2.5 sm:p-4">
      <div className="max-w-5xl mx-auto space-y-3">
        {/* Interactive Field Inputs Bar (Tap directly or wire down to PLC Terminals) */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {inputs.slice(0, 6).map((inp) => {
            const isOn = snapshot.isRunning ? Boolean(snapshot.bits[inp.address]) : inp.active;
            const isToggle = inp.mode === 'toggle';
            const isStopOrEstop = inp.address === 'I0.1' || inp.address === 'I0.5';

            return (
              <div
                key={inp.address}
                className={`rounded-2xl border-2 p-2 flex flex-col items-center gap-1.5 transition-all shadow-xs ${
                  isOn
                    ? 'bg-emerald-100/90 dark:bg-emerald-950/70 border-emerald-500'
                    : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947]'
                }`}
              >
                <div className="w-full flex items-center justify-between text-[10px] font-bold">
                  <span className="font-mono-tech font-extrabold text-slate-800 dark:text-slate-200">
                    {inp.address}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleInputMode(inp.address)}
                    className="px-1.5 py-0.5 rounded bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    {isToggle ? 'ثابت' : 'لحظي'}
                  </button>
                </div>

                {/* Realistic Pushbutton / Selector / Sensor */}
                <button
                  type="button"
                  onPointerDown={() => onInputPointerDown(inp.address)}
                  onPointerUp={() => onInputPointerUp(inp.address)}
                  onPointerLeave={() => {
                    if (!isToggle && inp.active) onInputPointerUp(inp.address);
                  }}
                  className="relative w-12 h-12 rounded-full bg-slate-800 dark:bg-slate-900 border-2 border-slate-500 shadow-inner flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                >
                  <span
                    className={`w-8 h-8 rounded-full border-2 shadow-md transition-all ${
                      isStopOrEstop
                        ? isOn
                          ? 'bg-red-500 border-red-200 shadow-red-500/60'
                          : 'bg-red-700 border-red-400'
                        : isOn
                        ? 'bg-emerald-400 border-emerald-100 shadow-emerald-400/70'
                        : 'bg-emerald-700 border-emerald-400'
                    }`}
                  />
                </button>

                <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 truncate max-w-full">
                  {inp.labelAr}
                </span>
              </div>
            );
          })}
        </div>

        {/* Realistic Industrial PLC Hardware Wiring Schematic */}
        <div className="rounded-2xl bg-white dark:bg-[#222831] border-2 border-blue-200 dark:border-[#303947] p-2 sm:p-3 shadow-md overflow-hidden">
          <svg viewBox="0 0 840 620" className="w-full h-auto select-none">
            <defs>
              <linearGradient id="plcBodyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#334155" />
                <stop offset="100%" stopColor="#1e293b" />
              </linearGradient>
              <linearGradient id="motorGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#1d4ed8" />
                <stop offset="50%" stopColor="#3b82f6" />
                <stop offset="100%" stopColor="#1e40af" />
              </linearGradient>
            </defs>

            {/* +24V DC Top Power Supply Busbar */}
            <rect x="28" y="18" width="92" height="58" rx="8" fill="#0f172a" stroke="#475569" strokeWidth="2" />
            <text x="74" y="38" textAnchor="middle" fontSize="10" fontWeight="800" fill="#f8fafc">
              PSU 24V DC
            </text>
            <text x="74" y="55" textAnchor="middle" fontSize="10" fontWeight="800" fill="#fca5a5">
              230V AC → 24V
            </text>
            <circle cx="120" cy="34" r="4" fill="#dc2626" />
            <circle cx="120" cy="58" r="4" fill="#0284c7" />

            {/* +24V Red Rail */}
            <path d="M 120 34 L 740 34" stroke="#dc2626" strokeWidth="3.5" fill="none" />
            <text x="752" y="38" fontSize="11" fontWeight="800" fill="#dc2626">
              +24V
            </text>

            {/* 0V Blue Return to PLC M/0V */}
            <path d="M 120 58 L 152 58 L 152 178 L 170 178" stroke="#0284c7" strokeWidth="3" fill="none" />

            {/* Input Wires from +24V Bus -> Field Switch Symbol -> PLC Input Terminals */}
            {inputs.slice(0, 6).map((inp, idx) => {
              const x = inputX[idx];
              const isOn = snapshot.isRunning ? Boolean(snapshot.bits[inp.address]) : inp.active;
              const liveWire = snapshot.isRunning && isOn;

              return (
                <g key={inp.address}>
                  {/* +24V vertical drop to switch */}
                  <line x1={x} y1={34} x2={x} y2={62} stroke="#dc2626" strokeWidth={2.5} />

                  {/* Field Switch Housing on Panel */}
                  <rect
                    x={x - 28}
                    y={62}
                    width={56}
                    height={36}
                    rx={7}
                    fill={isOn ? '#dcfce7' : '#f1f5f9'}
                    stroke={isOn ? '#16a34a' : '#64748b'}
                    strokeWidth={2}
                  />
                  {/* Switch Contact Line */}
                  <circle cx={x - 12} cy={80} r={3} fill="#0f172a" />
                  <circle cx={x + 12} cy={80} r={3} fill="#0f172a" />
                  <line
                    x1={x - 12}
                    y1={80}
                    x2={x + 12}
                    y2={isOn ? 80 : 70}
                    stroke={isOn ? '#16a34a' : '#dc2626'}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                  />
                  <text x={x} y={94} textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#0f172a">
                    {inp.address}
                  </text>

                  {/* Wire from Switch Output down to PLC Input Terminal */}
                  <line
                    x1={x}
                    y1={98}
                    x2={x}
                    y2={166}
                    stroke={isOn ? '#f97316' : '#94a3b8'}
                    strokeWidth={3}
                  />
                  {liveWire && (
                    <line
                      x1={x}
                      y1={98}
                      x2={x}
                      y2={166}
                      stroke="#fde047"
                      strokeWidth={2}
                      className="wire-flow-active"
                    />
                  )}
                </g>
              );
            })}

            {/* DIN Rail Behind PLC */}
            <rect x="90" y="242" width="660" height="16" rx="3" fill="#94a3b8" opacity="0.45" />

            {/* Central Realistic Industrial PLC CPU Enclosure */}
            <rect
              x="140"
              y="164"
              width="560"
              height="176"
              rx="12"
              fill="url(#plcBodyGrad)"
              stroke="#475569"
              strokeWidth="3"
            />
            {/* Top & Bottom Terminal Covers */}
            <rect x="155" y="168" width="530" height="32" rx="5" fill="#0f172a" />
            <rect x="155" y="302" width="530" height="34" rx="5" fill="#0f172a" />

            {/* Power L+/M terminals on PLC */}
            <circle cx="170" cy="184" r="5" fill="#cbd5e1" stroke="#475569" strokeWidth="1.5" />
            <text x="170" y="197" textAnchor="middle" fontSize="8" fontWeight="800" fill="#93c5fd">
              0V
            </text>

            {/* Input Screw Terminals + Live Input LEDs */}
            {inputs.slice(0, 6).map((inp, idx) => {
              const x = inputX[idx];
              const ledOn = snapshot.isRunning ? Boolean(snapshot.bits[inp.address]) : inp.active;
              return (
                <g key={`term_${inp.address}`}>
                  <rect x={x - 13} y={171} width={26} height={24} rx={4} fill="#1e293b" stroke="#475569" />
                  <circle cx={x} cy={179} r={4.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={1.2} />
                  <line x1={x - 3} y1={179} x2={x + 3} y2={179} stroke="#334155" strokeWidth={1.2} />
                  <text x={x} y={192} textAnchor="middle" fontSize="8" fontWeight="800" fill="#e2e8f0">
                    {inp.address}
                  </text>
                  {/* Input Status LED on PLC Front */}
                  <circle
                    cx={x}
                    cy={212}
                    r={5}
                    fill={ledOn ? '#22c55e' : '#334155'}
                    stroke={ledOn ? '#bbf7d0' : '#475569'}
                    strokeWidth={1.5}
                  />
                </g>
              );
            })}

            {/* PLC CPU Brand Badge + Backlit LCD Screen */}
            <text x="176" y="242" fontSize="14" fontWeight="900" fill="#e2e8f0">
              PLC CPU 24DC/RLY
            </text>
            <text x="176" y="258" fontSize="9.5" fontWeight="700" fill="#94a3b8">
              6× DI (24V DC) · 4× DO (Relay 10A)
            </text>

            {/* RUN / STOP Status LED */}
            <circle
              cx="184"
              cy="280"
              r="7"
              fill={snapshot.isRunning ? '#22c55e' : '#f59e0b'}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
            <text x="198" y="284" fontSize="11" fontWeight="800" fill={snapshot.isRunning ? '#86efac' : '#fde68a'}>
              {snapshot.isRunning ? 'RUN (قيد التشغيل)' : 'STOP (متوقف)'}
            </text>

            {/* LCD Screen */}
            <rect
              x="420"
              y="224"
              width="255"
              height="68"
              rx="7"
              fill={snapshot.isRunning ? '#064e3b' : '#1e293b'}
              stroke={snapshot.isRunning ? '#10b981' : '#475569'}
              strokeWidth="2"
            />
            <text x="434" y="245" fontSize="10.5" fontWeight="800" fill="#a7f3d0">
              {`IN : ${inputs
                .slice(0, 6)
                .map((i) => ((snapshot.isRunning ? snapshot.bits[i.address] : i.active) ? '1' : '0'))
                .join(' ')}`}
            </text>
            <text x="434" y="264" fontSize="10.5" fontWeight="800" fill="#fde047">
              {`OUT: ${DEFAULT_PLC_OUTPUTS.map((o) =>
                snapshot.isRunning && snapshot.bits[o.address] ? '1' : '0'
              ).join(' ')}`}
            </text>
            <text x="434" y="282" fontSize="9.5" fontWeight="700" fill="#cbd5e1">
              {timers[0]
                ? `${timers[0].address}: ${timers[0].elapsedSec.toFixed(1)}s/${timers[0].presetSec}s`
                : counters[0]
                ? `${counters[0].address}: ${counters[0].currentCount}/${counters[0].presetCount}`
                : 'LADDER READY'}
            </text>

            {/* Bottom Output Screw Terminals (COM + Q0.0..Q0.3) + Live Output LEDs */}
            <circle cx="182" cy="322" r="5" fill="#fbbf24" stroke="#78350f" strokeWidth="1.5" />
            <text x="182" y="313" textAnchor="middle" fontSize="8" fontWeight="800" fill="#fde68a">
              COM (L)
            </text>
            {/* AC Live Feed into COM */}
            <path d="M 62 322 L 177 322" stroke="#b45309" strokeWidth="3.5" fill="none" />
            <text x="34" y="326" fontSize="11" fontWeight="800" fill="#b45309">
              L 230V
            </text>

            {DEFAULT_PLC_OUTPUTS.map((out, idx) => {
              const x = outputX[idx];
              const active = snapshot.isRunning && Boolean(snapshot.bits[out.address]);

              return (
                <g key={out.address}>
                  {/* Output Status LED on PLC Front */}
                  <circle
                    cx={x}
                    cy={296}
                    r={4.5}
                    fill={active ? '#facc15' : '#334155'}
                    stroke={active ? '#fef08a' : '#475569'}
                    strokeWidth={1.5}
                  />
                  {/* Terminal Screw */}
                  <rect x={x - 16} y={308} width={32} height={24} rx={4} fill="#1e293b" stroke="#475569" />
                  <circle cx={x} cy={322} r={4.5} fill="#cbd5e1" stroke="#64748b" strokeWidth={1.2} />
                  <text x={x} y={317} textAnchor="middle" fontSize="8" fontWeight="800" fill="#fde68a">
                    {out.address}
                  </text>

                  {/* Output Wire from PLC Q terminal down to Real Device */}
                  <line
                    x1={x}
                    y1={332}
                    x2={x}
                    y2={410}
                    stroke={active ? '#ea580c' : '#94a3b8'}
                    strokeWidth={3.5}
                  />
                  {active && (
                    <line
                      x1={x}
                      y1={332}
                      x2={x}
                      y2={410}
                      stroke="#fde047"
                      strokeWidth={2}
                      className="wire-flow-active"
                    />
                  )}

                  {/* Neutral Return Wire from Device to Bottom Neutral Bus */}
                  <line x1={x + 24} y1={525} x2={x + 24} y2={578} stroke="#0284c7" strokeWidth={3} />
                  {active && (
                    <line
                      x1={x + 24}
                      y1={525}
                      x2={x + 24}
                      y2={578}
                      stroke="#7dd3fc"
                      strokeWidth={2}
                      className="wire-flow-neutral"
                    />
                  )}

                  {/* Realistic Physical Device Card */}
                  <g transform={`translate(${x - 56}, 410)`}>
                    <rect
                      width="112"
                      height="116"
                      rx="12"
                      fill={active ? '#fffbeb' : '#f8fafc'}
                      stroke={active ? '#f59e0b' : '#cbd5e1'}
                      strokeWidth="2.5"
                    />
                    <text x="56" y="18" textAnchor="middle" fontSize="10" fontWeight="800" fill="#0f172a">
                      {out.address} · {active ? 'ON' : 'OFF'}
                    </text>

                    {/* Q0.0 Realistic Pilot Lamp */}
                    {out.deviceType === 'lamp' && (
                      <g transform="translate(26, 24)">
                        {active && (
                          <circle cx="30" cy="28" r="26" fill="#fde047" opacity="0.45" />
                        )}
                        <circle
                          cx="30"
                          cy="28"
                          r="18"
                          fill={active ? '#facc15' : '#64748b'}
                          stroke={active ? '#ca8a04' : '#334155'}
                          strokeWidth="3"
                        />
                        <rect x="20" y="46" width="20" height="10" rx="2" fill="#475569" />
                      </g>
                    )}

                    {/* Q0.1 Realistic Contactor + Spinning 3-Phase Induction Motor */}
                    {out.deviceType === 'motor' && (
                      <g transform="translate(8, 24)">
                        {/* Mini Contactor */}
                        <rect
                          x="4"
                          y="6"
                          width="28"
                          height="34"
                          rx="4"
                          fill={active ? '#0f172a' : '#475569'}
                          stroke={active ? '#22c55e' : '#334155'}
                          strokeWidth="1.5"
                        />
                        <text x="18" y="25" textAnchor="middle" fontSize="8" fontWeight="800" fill="#fff">
                          KM1
                        </text>
                        <line x1="32" y1="22" x2="44" y2="22" stroke={active ? '#f59e0b' : '#94a3b8'} strokeWidth="2.5" />
                        {/* Blue Induction Motor */}
                        <rect x="44" y="6" width="46" height="34" rx="6" fill="url(#motorGrad)" stroke="#1e3a8a" strokeWidth="1.5" />
                        <g className={active ? 'rotor-spin-cw' : ''}>
                          <circle cx="67" cy="23" r="10" fill="#dbeafe" stroke="#1e40af" strokeWidth="1.5" />
                          <line x1="59" y1="23" x2="75" y2="23" stroke="#1e3a8a" strokeWidth="2" />
                          <line x1="67" y1="15" x2="67" y2="31" stroke="#1e3a8a" strokeWidth="2" />
                        </g>
                        <rect x="48" y="42" width="38" height="6" rx="2" fill="#1e293b" />
                      </g>
                    )}

                    {/* Q0.2 Realistic Exhaust Fan */}
                    {out.deviceType === 'fan' && (
                      <g transform="translate(26, 22)">
                        <circle
                          cx="30"
                          cy="28"
                          r="23"
                          fill="#0f172a"
                          stroke={active ? '#10b981' : '#64748b'}
                          strokeWidth="2.5"
                        />
                        <g className={active ? 'rotor-spin-cw' : ''}>
                          <ellipse cx="30" cy="14" rx="4.5" ry="10" fill={active ? '#34d399' : '#64748b'} />
                          <ellipse cx="30" cy="42" rx="4.5" ry="10" fill={active ? '#34d399' : '#64748b'} />
                          <ellipse cx="16" cy="28" rx="10" ry="4.5" fill={active ? '#34d399' : '#64748b'} />
                          <ellipse cx="44" cy="28" rx="10" ry="4.5" fill={active ? '#34d399' : '#64748b'} />
                        </g>
                        <circle cx="30" cy="28" r="5" fill="#e2e8f0" />
                      </g>
                    )}

                    {/* Q0.3 Realistic Warning Beacon / Siren */}
                    {out.deviceType === 'alarm' && (
                      <g transform="translate(26, 22)">
                        {active && (
                          <circle
                            cx="30"
                            cy="26"
                            r="23"
                            fill="#ef4444"
                            opacity="0.3"
                            className="fault-pulse-ring"
                          />
                        )}
                        <path
                          d="M 16 42 L 20 20 Q 30 10 40 20 L 44 42 Z"
                          fill={active ? '#ef4444' : '#64748b'}
                          stroke={active ? '#fca5a5' : '#334155'}
                          strokeWidth="2"
                        />
                        <rect x="12" y="42" width="36" height="8" rx="2" fill="#334155" />
                      </g>
                    )}

                    <text x="56" y="102" textAnchor="middle" fontSize="10" fontWeight="800" fill="#1e293b">
                      {out.labelAr}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Neutral Return Busbar (N 230V) */}
            <line x1="62" y1="578" x2="720" y2="578" stroke="#0284c7" strokeWidth="4" />
            <text x="26" y="582" fontSize="11" fontWeight="800" fill="#0284c7">
              N 0V
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
};
