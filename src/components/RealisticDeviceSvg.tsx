import React from 'react';
import { COMPONENT_CATALOG } from '../data/componentCatalog';
import {
  LampSimState,
  MotorSimState,
  PlacedComponent,
  VoltageProtectorSimState,
} from '../types/circuit';

interface RealisticDeviceSvgProps {
  component: PlacedComponent;
  coilEnergized?: boolean;
  lampState?: LampSimState;
  motorState?: MotorSimState;
  protectorState?: VoltageProtectorSimState;
  phaseRelayState?: { healthy: boolean; reasonAr: string };
  buzzerState?: { ringing: boolean; voltageApplied: number };
  socketState?: { powered: boolean; voltageApplied: number; currentAmps: number };
  indSocketState?: { powered: boolean; voltageApplied: number; phaseLoss: boolean };
  meterState?: { powered: boolean; voltageApplied: number; currentAmps: number };
  isSimRunning: boolean;
  onInteractiveAction?: (
    e: React.MouseEvent | React.PointerEvent,
    action: 'toggle' | 'press_down' | 'press_up' | 'reset' | 'test_trip'
  ) => void;
  compact?: boolean;
}

export const RealisticDeviceSvg: React.FC<RealisticDeviceSvgProps> = ({
  component,
  coilEnergized = false,
  lampState,
  motorState,
  protectorState,
  phaseRelayState,
  buzzerState,
  socketState,
  indSocketState,
  meterState,
  isSimRunning,
  onInteractiveAction,
  compact = false,
}) => {
  const def = COMPONENT_CATALOG[component.type];
  const { width: w, height: h } = def;
  const st = component.state;

  const stopProp = (e: React.MouseEvent | React.PointerEvent) => {
    e.stopPropagation();
  };

  switch (component.type) {
    case 'source_1ph': {
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="6" y="8" width={w - 12} height="78" rx="10" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
          <rect x="16" y="16" width={w - 32} height="28" rx="4" fill="#090d16" stroke="#475569" strokeWidth="1.5" />
          <text x={w / 2} y="35" textAnchor="middle" className="fill-emerald-400 font-mono-tech text-[13px] font-extrabold">
            {isSimRunning ? `${component.settings.gridVoltage ?? 230}.0V~` : `${component.settings.gridVoltage ?? 230}V AC`}
          </text>
          <circle cx="24" cy="62" r="4.5" fill={isSimRunning ? '#22c55e' : '#ef4444'} />
          <text x="80" y="65" textAnchor="middle" className="fill-slate-200 text-[10px] font-bold">
            تغذية منزلية
          </text>
          <line x1="40" y1="86" x2="40" y2="100" stroke="#ef4444" strokeWidth="4" />
          <circle cx="40" cy="84" r="5" fill="#d97706" stroke="#fbbf24" strokeWidth="1.2" />
          <line x1="100" y1="86" x2="100" y2="100" stroke="#38bdf8" strokeWidth="4" />
          <circle cx="100" cy="84" r="5" fill="#d97706" stroke="#fbbf24" strokeWidth="1.2" />
        </svg>
      );
    }

    case 'source_3ph': {
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="6" y="8" width={w - 12} height="78" rx="10" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
          <rect x="16" y="16" width={w - 32} height="28" rx="4" fill="#090d16" stroke="#475569" />
          <text x={w / 2} y="34" textAnchor="middle" className="fill-amber-400 font-mono-tech text-[13px] font-extrabold">
            3~ 400V / 50Hz
          </text>
          <circle cx="40" cy="59" r="5" fill={isSimRunning ? '#ef4444' : '#7f1d1d'} stroke="#94a3b8" strokeWidth="1" />
          <circle cx="80" cy="59" r="5" fill={isSimRunning ? '#eab308' : '#713f12'} stroke="#94a3b8" strokeWidth="1" />
          <circle cx="120" cy="59" r="5" fill={isSimRunning ? '#22c55e' : '#14532d'} stroke="#94a3b8" strokeWidth="1" />
          <circle cx="160" cy="59" r="5" fill="#0284c7" stroke="#94a3b8" strokeWidth="1" />
          <line x1="40" y1="86" x2="40" y2="100" stroke="#92400e" strokeWidth="4" />
          <line x1="80" y1="86" x2="80" y2="100" stroke="#0f172a" strokeWidth="4" />
          <line x1="120" y1="86" x2="120" y2="100" stroke="#94a3b8" strokeWidth="4" />
          <line x1="160" y1="86" x2="160" y2="100" stroke="#0284c7" strokeWidth="4" />
          {[40, 80, 120, 160].map((cx) => (
            <circle key={cx} cx={cx} cy="83" r="5" fill="#d97706" stroke="#fde68a" strokeWidth="1" />
          ))}
        </svg>
      );
    }

    case 'mcb_1p': {
      const isClosed = Boolean(st.closed) && !st.tripped;
      const isTripped = Boolean(st.tripped);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="50" y1="0" x2="50" y2="14" stroke="#94a3b8" strokeWidth="4" />
          <line x1="50" y1="106" x2="50" y2="120" stroke="#94a3b8" strokeWidth="4" />
          {/* DZ47 White DIN MCB Body */}
          <rect x="20" y="10" width="60" height="100" rx="5" fill="#f1f5f9" stroke="#64748b" strokeWidth="2" />
          <rect x="38" y="12" width="24" height="13" rx="2" fill="#334155" />
          <circle cx="50" cy="18" r="4" fill="#cbd5e1" />
          <rect x="38" y="95" width="24" height="13" rx="2" fill="#334155" />
          <circle cx="50" cy="101" r="4" fill="#cbd5e1" />
          <rect x="24" y="29" width="52" height="14" rx="2" fill="#0369a1" />
          <text x="50" y="39" textAnchor="middle" className="fill-white font-mono-tech text-[9px] font-bold">
            DZ47 · C{component.settings.ratedAmps ?? 16}
          </text>
          <rect
            x="38"
            y="46"
            width="24"
            height="8"
            rx="2"
            fill={isTripped ? '#f59e0b' : isClosed ? '#dc2626' : '#16a34a'}
            stroke="#1e293b"
            strokeWidth="1"
          />
          {!compact ? (
            <g
              onPointerDown={stopProp}
              onClick={(e) => {
                e.stopPropagation();
                onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle');
              }}
              className="cursor-pointer"
            >
              <rect x="28" y="57" width="44" height="33" rx="4" fill="#cbd5e1" stroke="#64748b" />
              <rect
                x="32"
                y={isClosed ? 60 : 72}
                width="36"
                height="14"
                rx="3"
                fill={isTripped ? '#dc2626' : '#0284c7'}
                stroke="#0f172a"
              />
              <text x="50" y={isClosed ? 70 : 82} textAnchor="middle" className="fill-white text-[8px] font-bold">
                {isTripped ? 'TRIP' : isClosed ? 'I ON' : 'O OFF'}
              </text>
            </g>
          ) : (
            <rect x="32" y="62" width="36" height="14" rx="3" fill="#0284c7" />
          )}
        </svg>
      );
    }

    case 'mcb_2p': {
      const isClosed = st.closed !== false && !st.tripped;
      const isTripped = Boolean(st.tripped);
      const cols = [40, 80];
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          {cols.map((cx, i) => (
            <g key={cx}>
              <line x1={cx} y1="0" x2={cx} y2="14" stroke={i === 0 ? '#dc2626' : '#38bdf8'} strokeWidth="4" />
              <line x1={cx} y1="106" x2={cx} y2="120" stroke={i === 0 ? '#dc2626' : '#38bdf8'} strokeWidth="4" />
            </g>
          ))}
          <rect x="18" y="10" width={w - 36} height="100" rx="5" fill="#f1f5f9" stroke="#64748b" strokeWidth="2" />
          <line x1="60" y1="10" x2="60" y2="110" stroke="#94a3b8" strokeWidth="1" />
          {cols.map((cx) => (
            <g key={cx}>
              <rect x={cx - 9} y="12" width="18" height="12" rx="2" fill="#334155" />
              <circle cx={cx} cy="18" r="3.5" fill="#cbd5e1" />
              <rect x={cx - 9} y="96" width="18" height="12" rx="2" fill="#334155" />
              <circle cx={cx} cy="102" r="3.5" fill="#cbd5e1" />
              <rect x={cx - 7} y="46" width="14" height="7" rx="1.5" fill={isTripped ? '#f59e0b' : isClosed ? '#dc2626' : '#16a34a'} />
            </g>
          ))}
          <rect x="24" y="28" width={w - 48} height="14" rx="2" fill="#0369a1" />
          <text x="60" y="38" textAnchor="middle" className="fill-white font-mono-tech text-[9px] font-bold">
            2P · C{component.settings.ratedAmps ?? 32}
          </text>
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle'); }} className="cursor-pointer">
              <rect x="26" y="57" width={w - 52} height="34" rx="4" fill="#cbd5e1" stroke="#64748b" />
              <rect x="30" y={isClosed ? 60 : 74} width={w - 60} height="14" rx="3" fill={isTripped ? '#dc2626' : '#0284c7'} />
              <text x="60" y={isClosed ? 70 : 84} textAnchor="middle" className="fill-white text-[8.5px] font-bold">
                {isTripped ? 'TRIP — إرجاع' : isClosed ? 'I ON' : 'O OFF'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'mcb_3p': {
      const isClosed = Boolean(st.closed) && !st.tripped;
      const isTripped = Boolean(st.tripped);
      const cols = [40, 80, 120];
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          {cols.map((cx) => (
            <g key={cx}>
              <line x1={cx} y1="0" x2={cx} y2="14" stroke="#94a3b8" strokeWidth="4" />
              <line x1={cx} y1="106" x2={cx} y2="120" stroke="#94a3b8" strokeWidth="4" />
            </g>
          ))}
          <rect x="18" y="10" width={w - 36} height="100" rx="6" fill="#f1f5f9" stroke="#64748b" strokeWidth="2" />
          <line x1="60" y1="10" x2="60" y2="110" stroke="#94a3b8" strokeWidth="1" />
          <line x1="100" y1="10" x2="100" y2="110" stroke="#94a3b8" strokeWidth="1" />
          {cols.map((cx) => (
            <g key={cx}>
              <rect x={cx - 9} y="12" width="18" height="12" rx="2" fill="#334155" />
              <circle cx={cx} cy="18" r="3.5" fill="#cbd5e1" />
              <rect x={cx - 9} y="96" width="18" height="12" rx="2" fill="#334155" />
              <circle cx={cx} cy="102" r="3.5" fill="#cbd5e1" />
              <rect x={cx - 7} y="46" width="14" height="7" rx="1.5" fill={isTripped ? '#f59e0b' : isClosed ? '#dc2626' : '#16a34a'} />
            </g>
          ))}
          <rect x="24" y="28" width={w - 48} height="14" rx="2" fill="#0369a1" />
          <text x="80" y="38" textAnchor="middle" className="fill-white font-mono-tech text-[9px] font-bold">
            DZ47 3P · C{component.settings.ratedAmps ?? 25}
          </text>
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle'); }} className="cursor-pointer">
              <rect x="26" y="57" width={w - 52} height="34" rx="4" fill="#cbd5e1" stroke="#64748b" />
              <rect x="30" y={isClosed ? 60 : 74} width={w - 60} height="14" rx="3" fill={isTripped ? '#dc2626' : '#0284c7'} />
              <text x="80" y={isClosed ? 70 : 84} textAnchor="middle" className="fill-white text-[9px] font-bold">
                {isTripped ? 'فصل قصر — إرجاع' : isClosed ? 'I — متصل (ON)' : 'O — مفصول (OFF)'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'mccb_3p': {
      const isClosed = st.closed !== false && !st.tripped;
      const isTripped = Boolean(st.tripped);
      const cols = [45, 85, 125];
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          {cols.map((cx) => (
            <g key={cx}>
              <line x1={cx} y1="0" x2={cx} y2="16" stroke="#94a3b8" strokeWidth="5" />
              <line x1={cx} y1="114" x2={cx} y2="130" stroke="#94a3b8" strokeWidth="5" />
            </g>
          ))}
          {/* Schneider Compact NSX Dark Molded Case */}
          <rect x="14" y="10" width={w - 28} height="110" rx="6" fill="#27272a" stroke="#52525b" strokeWidth="2.5" />
          {cols.map((cx) => (
            <g key={cx}>
              <rect x={cx - 10} y="12" width="20" height="14" rx="2" fill="#09090b" stroke="#52525b" />
              <circle cx={cx} cy="19" r="4" fill="#d4d4d8" />
              <rect x={cx - 10} y="104" width="20" height="14" rx="2" fill="#09090b" stroke="#52525b" />
              <circle cx={cx} cy="111" r="4" fill="#d4d4d8" />
            </g>
          ))}
          {/* Label Faceplate */}
          <rect x="24" y="32" width="54" height="66" rx="3" fill="#18181b" stroke="#3f3f46" />
          <text x="51" y="47" textAnchor="middle" className="fill-emerald-400 text-[8.5px] font-extrabold">
            Compact
          </text>
          <text x="51" y="60" textAnchor="middle" className="fill-white font-mono-tech text-[9px] font-bold">
            NSX {component.settings.ratedAmps ?? 100}F
          </text>
          <text x="51" y="75" textAnchor="middle" className="fill-zinc-400 font-mono-tech text-[7.5px]">
            400V~ IEC
          </text>
          <rect x="33" y="83" width="36" height="9" rx="2" fill={isTripped ? '#f59e0b' : isClosed ? '#dc2626' : '#16a34a'} />
          {/* Heavy MCCB Rotary/Toggle Lever */}
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle'); }} className="cursor-pointer">
              <rect x="86" y="34" width="58" height="64" rx="4" fill="#3f3f46" stroke="#71717a" />
              <rect x="96" y={isClosed ? 40 : 66} width="38" height="22" rx="4" fill="#09090b" stroke="#a1a1aa" />
              <text x="115" y={isClosed ? 54 : 80} textAnchor="middle" className="fill-white text-[8px] font-bold">
                {isTripped ? 'TRIP' : isClosed ? 'ON' : 'OFF'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'rccb':
    case 'rcbo_1p': {
      const isClosed = st.closed !== false && !st.tripped && !st.leakageSim;
      const isTripped = Boolean(st.tripped || st.leakageSim);
      const isRcbo = component.type === 'rcbo_1p';
      const lx = isRcbo ? 42 : 45;
      const nx = isRcbo ? 88 : 95;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1={lx} y1="0" x2={lx} y2="14" stroke="#ef4444" strokeWidth="4" />
          <line x1={nx} y1="0" x2={nx} y2="14" stroke="#38bdf8" strokeWidth="4" />
          <line x1={lx} y1="106" x2={lx} y2="120" stroke="#ef4444" strokeWidth="4" />
          <line x1={nx} y1="106" x2={nx} y2="120" stroke="#38bdf8" strokeWidth="4" />
          <rect x="16" y="10" width={w - 32} height="100" rx="6" fill="#f1f5f9" stroke="#64748b" strokeWidth="2" />
          <rect x="22" y="22" width={w - 44} height="16" rx="2" fill={isRcbo ? '#0f766e' : '#0369a1'} />
          <text x={w / 2} y="33" textAnchor="middle" className="fill-white font-mono-tech text-[9px] font-bold">
            {isRcbo ? 'RCBO' : 'RCCB'} {component.settings.ratedAmps ?? (isRcbo ? 20 : 40)}A · 30mA
          </text>
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'test_trip'); }} className="cursor-pointer">
              <rect x="24" y="44" width="28" height="18" rx="3" fill="#f59e0b" stroke="#92400e" />
              <text x="38" y="56" textAnchor="middle" className="fill-slate-950 text-[8px] font-extrabold">T فحص</text>
            </g>
          )}
          <rect x="58" y="46" width={w - 82} height="14" rx="2" fill={isTripped ? '#f59e0b' : isClosed ? '#dc2626' : '#16a34a'} />
          <text x={58 + (w - 82) / 2} y="56" textAnchor="middle" className="fill-white text-[8px] font-bold">
            {isTripped ? 'TRIP' : isClosed ? 'ON' : 'OFF'}
          </text>
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle'); }} className="cursor-pointer">
              <rect x="24" y="68" width={w - 48} height="30" rx="4" fill="#cbd5e1" stroke="#64748b" />
              <rect x="28" y={isClosed ? 70 : 81} width={w - 56} height="13" rx="3" fill={isTripped ? '#dc2626' : '#0284c7'} />
              <text x={w / 2} y={isClosed ? 79 : 90} textAnchor="middle" className="fill-white text-[8px] font-bold">
                {isTripped ? 'أعد الرفع' : isClosed ? 'I — شغّال' : 'O — مفصول'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'voltage_protector': {
      const vDisplay = isSimRunning ? protectorState?.measuredVoltage ?? 0 : 230;
      const isFault = isSimRunning && (protectorState?.cutoffReason === 'under' || protectorState?.cutoffReason === 'over');
      const isActive = isSimRunning && Boolean(protectorState?.active);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="45" y1="0" x2="45" y2="14" stroke="#ef4444" strokeWidth="4" />
          <line x1="105" y1="0" x2="105" y2="14" stroke="#38bdf8" strokeWidth="4" />
          <line x1="45" y1="106" x2="45" y2="120" stroke="#ef4444" strokeWidth="4" />
          <line x1="105" y1="106" x2="105" y2="120" stroke="#38bdf8" strokeWidth="4" />
          <rect x="14" y="10" width={w - 28} height="100" rx="8" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
          <rect x="26" y="20" width={w - 52} height="36" rx="4" fill="#090d16" stroke="#334155" />
          <text x={w / 2} y="44" textAnchor="middle" className={`font-mono-tech text-[18px] font-extrabold ${isFault ? 'fill-red-500' : 'fill-emerald-400'}`}>
            {isSimRunning ? `${vDisplay} V` : '230 V'}
          </text>
          <circle cx="42" cy="70" r="5" fill={isActive ? '#22c55e' : '#14532d'} />
          <text x="54" y="73" className="fill-slate-300 text-[8px] font-bold">ON</text>
          <circle cx="88" cy="70" r="5" fill={isFault ? '#ef4444' : '#450a0a'} />
          <text x="100" y="73" className="fill-slate-300 text-[8px] font-bold">FAULT</text>
          <text x={w / 2} y="95" textAnchor="middle" className="fill-slate-400 text-[8px] font-bold">
            حماية 175–255V · {component.settings.ratedAmps ?? 63}A
          </text>
        </svg>
      );
    }

    case 'phase_relay': {
      const healthy = isSimRunning ? Boolean(phaseRelayState?.healthy) : true;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          {[35, 85, 135].map((cx) => (
            <line key={`t_${cx}`} x1={cx} y1="0" x2={cx} y2="14" stroke="#94a3b8" strokeWidth="3.5" />
          ))}
          {[45, 90, 135].map((cx) => (
            <line key={`b_${cx}`} x1={cx} y1="106" x2={cx} y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          ))}
          <rect x="12" y="10" width={w - 24} height="100" rx="6" fill="#e2e8f0" stroke="#475569" strokeWidth="2" />
          <rect x="20" y="20" width={w - 40} height="22" rx="3" fill="#0f172a" />
          <text x={w / 2} y="34" textAnchor="middle" className="fill-sky-400 text-[9px] font-extrabold">
            PHASE RELAY 3~
          </text>
          <circle cx="52" cy="60" r="7" fill={isSimRunning && healthy ? '#22c55e' : '#334155'} stroke="#0f172a" />
          <text x="52" y="78" textAnchor="middle" className="fill-slate-800 text-[8px] font-bold">OK</text>
          <circle cx="118" cy="60" r="7" fill={isSimRunning && !healthy ? '#ef4444' : '#334155'} stroke="#0f172a" />
          <text x="118" y="78" textAnchor="middle" className="fill-slate-800 text-[8px] font-bold">FAULT</text>
          <text x={w / 2} y="98" textAnchor="middle" className="fill-slate-700 font-mono-tech text-[8.5px] font-bold">
            15-18 OK · 15-16 ERR
          </text>
        </svg>
      );
    }

    case 'fuse': {
      const isBlown = Boolean(st.blown);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="50" y1="0" x2="50" y2="14" stroke="#94a3b8" strokeWidth="4" />
          <line x1="50" y1="106" x2="50" y2="120" stroke="#94a3b8" strokeWidth="4" />
          <rect x="24" y="10" width="52" height="100" rx="6" fill="#cbd5e1" stroke="#64748b" strokeWidth="2" />
          <rect x="34" y="24" width="32" height="72" rx="4" fill="#334155" stroke="#1e293b" />
          <rect x="40" y="34" width="20" height="42" rx="3" fill={isBlown ? '#fecaca' : '#e2e8f0'} />
          <rect x="40" y="34" width="20" height="8" fill="#d97706" />
          <rect x="40" y="68" width="20" height="8" fill="#d97706" />
          <circle cx="50" cy="55" r="4" fill={isBlown ? '#ef4444' : '#94a3b8'} />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); if (isBlown) onInteractiveAction?.(e, 'reset'); }} className={isBlown ? 'cursor-pointer' : ''}>
              <text x="50" y="90" textAnchor="middle" className={`text-[9px] font-bold ${isBlown ? 'fill-red-300' : 'fill-white'}`}>
                {isBlown ? 'استبدل' : `${component.settings.ratedAmps ?? 10}A`}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'switch_spst': {
      const isClosed = Boolean(st.closed);
      const ledColor = component.settings.color || '#38bdf8';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="50" y1="0" x2="50" y2="14" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="50" y1="106" x2="50" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <rect x="14" y="12" width="72" height="96" rx="10" fill="#e2e8f0" stroke="#475569" strokeWidth="2" />
          {!compact ? (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="23" y="22" width="54" height="76" rx="6" fill={isClosed ? '#ffffff' : '#f1f5f9'} stroke="#94a3b8" strokeWidth="1.5" />
              <line x1="23" y1={isClosed ? 36 : 82} x2="77" y2={isClosed ? 36 : 82} stroke="#94a3b8" strokeWidth="3" />
              <rect x="40" y="28" width="20" height="5" rx="2.5" fill={isClosed ? ledColor : '#94a3b8'} />
              <text x="50" y="64" textAnchor="middle" className="fill-slate-800 text-[10px] font-extrabold">
                {isClosed ? 'مضاء' : 'مطفأ'}
              </text>
            </g>
          ) : (
            <rect x="23" y="22" width="54" height="76" rx="6" fill="#f8fafc" />
          )}
        </svg>
      );
    }

    case 'switch_spdt': {
      const pos = st.spdtPos ?? 'A';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="60" y1="0" x2="60" y2="14" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="30" y1="106" x2="30" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="90" y1="106" x2="90" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <rect x="14" y="12" width="92" height="96" rx="10" fill="#e2e8f0" stroke="#475569" strokeWidth="2" />
          <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); if (!compact) onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
            <rect x="24" y="22" width="72" height="76" rx="6" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
            <circle cx="40" cy="84" r="5" fill={pos === 'A' ? '#0ea5e9' : '#cbd5e1'} />
            <circle cx="80" cy="84" r="5" fill={pos === 'B' ? '#0ea5e9' : '#cbd5e1'} />
            <text x="60" y="54" textAnchor="middle" className="fill-slate-800 text-[10px] font-extrabold">
              تبديل {pos === 'A' ? 'L1' : 'L2'}
            </text>
          </g>
        </svg>
      );
    }

    case 'pb_start': {
      const pressed = Boolean(st.pressed);
      const btnColor = component.settings.color || '#22c55e';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="50" y1="0" x2="50" y2="14" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="50" y1="106" x2="50" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <rect x="18" y="14" width="64" height="92" rx="10" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
          <circle cx="50" cy="58" r="28" fill="#cbd5e1" stroke="#475569" strokeWidth="2" />
          {!compact ? (
            <g
              onPointerDown={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'press_down'); }}
              onPointerUp={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'press_up'); }}
              onPointerLeave={() => { if (pressed) onInteractiveAction?.({ stopPropagation: () => {} } as React.MouseEvent, 'press_up'); }}
              className="cursor-pointer"
            >
              <circle cx="50" cy={pressed ? 60 : 58} r={pressed ? 20 : 22} fill={btnColor} opacity={pressed ? 0.85 : 1} stroke="#0f172a" strokeWidth="2" />
              <text x="50" y="62" textAnchor="middle" className="fill-white text-[10px] font-extrabold">تشغيل</text>
            </g>
          ) : (
            <circle cx="50" cy="58" r="22" fill={btnColor} />
          )}
        </svg>
      );
    }

    case 'pb_stop': {
      const pressed = Boolean(st.pressed);
      const btnColor = component.settings.color || '#ef4444';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="50" y1="0" x2="50" y2="14" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="50" y1="106" x2="50" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <rect x="18" y="14" width="64" height="92" rx="10" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
          <circle cx="50" cy="58" r="28" fill="#cbd5e1" stroke="#475569" strokeWidth="2" />
          {!compact ? (
            <g
              onPointerDown={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'press_down'); }}
              onPointerUp={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'press_up'); }}
              onPointerLeave={() => { if (pressed) onInteractiveAction?.({ stopPropagation: () => {} } as React.MouseEvent, 'press_up'); }}
              className="cursor-pointer"
            >
              <circle cx="50" cy={pressed ? 60 : 58} r={pressed ? 20 : 22} fill={btnColor} opacity={pressed ? 0.85 : 1} stroke="#0f172a" strokeWidth="2" />
              <text x="50" y="62" textAnchor="middle" className="fill-white text-[10px] font-extrabold">إيقاف</text>
            </g>
          ) : (
            <circle cx="50" cy="58" r="22" fill={btnColor} />
          )}
        </svg>
      );
    }

    case 'emergency_stop': {
      const pressed = Boolean(st.pressed);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="55" y1="0" x2="55" y2="14" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="55" y1="106" x2="55" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          {/* Yellow Industrial E-Stop Enclosure */}
          <rect x="15" y="14" width="80" height="92" rx="10" fill="#facc15" stroke="#a16207" strokeWidth="2.5" />
          <circle cx="55" cy="60" r="32" fill="#fef08a" stroke="#ca8a04" strokeWidth="1.5" />
          {!compact ? (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <circle cx="55" cy="60" r={pressed ? 22 : 26} fill="#dc2626" stroke="#7f1d1d" strokeWidth="2.5" />
              <text x="55" y="57" textAnchor="middle" className="fill-white text-[9px] font-extrabold">
                {pressed ? 'مضغوط' : 'طوارئ'}
              </text>
              <text x="55" y="69" textAnchor="middle" className="fill-red-100 text-[7.5px] font-bold">
                {pressed ? 'اضغط للفتح' : 'STOP'}
              </text>
            </g>
          ) : (
            <circle cx="55" cy="60" r="24" fill="#dc2626" />
          )}
        </svg>
      );
    }

    case 'limit_switch': {
      const pressed = Boolean(st.pressed);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="65" y1="0" x2="65" y2="16" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="35" y1="104" x2="35" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="95" y1="104" x2="95" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          {/* Blue Honeywell-style Limit Switch Housing + Roller Lever */}
          <rect x="20" y="34" width="90" height="70" rx="6" fill="#0284c7" stroke="#0c4a6e" strokeWidth="2" />
          <rect x="28" y="42" width="74" height="36" rx="3" fill="#f8fafc" />
          <text x="65" y="56" textAnchor="middle" className="fill-slate-900 text-[8.5px] font-extrabold">LIMIT SW</text>
          <text x="65" y="69" textAnchor="middle" className="fill-sky-700 font-mono-tech text-[8.5px] font-bold">
            {pressed ? 'NO مغلق' : 'NC مغلق'}
          </text>
          {/* Lever arm & roller */}
          <line x1="65" y1="34" x2={pressed ? 95 : 42} y2={pressed ? 24 : 18} stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round" />
          <circle cx={pressed ? 98 : 40} cy={pressed ? 24 : 18} r="7" fill="#e2e8f0" stroke="#475569" strokeWidth="2" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="30" y="82" width="70" height="16" rx="4" fill={pressed ? '#16a34a' : '#0f172a'} />
              <text x="65" y="93" textAnchor="middle" className="fill-white text-[8px] font-bold">
                {pressed ? 'مصطدم ✓' : 'تجربة لمس'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'float_switch': {
      const high = Boolean(st.floatHigh);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="65" y1="0" x2="65" y2="16" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="35" y1="104" x2="35" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="95" y1="104" x2="95" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <rect x="18" y="16" width="94" height="88" rx="10" fill="#0f172a" stroke="#0284c7" strokeWidth="2" />
          {/* Water Tank Visual */}
          <rect x="26" y="24" width="78" height="48" rx="5" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.2" />
          <rect x="27" y={high ? 32 : 56} width="76" height={high ? 39 : 15} rx="3" fill="#0ea5e9" opacity="0.55" />
          <rect x="52" y={high ? 28 : 50} width="26" height="12" rx="4" fill="#f97316" stroke="#fff" strokeWidth="1" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="26" y="78" width="78" height="19" rx="4" fill={high ? '#0284c7' : '#d97706'} />
              <text x="65" y="91" textAnchor="middle" className="fill-white text-[8.5px] font-bold">
                {high ? 'خزان ممتلئ' : 'خزان فارغ (ملء)'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'contactor': {
      const active = isSimRunning && coilEnergized;
      const topXs = [30, 70, 110, 150, 190, 230];
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          {topXs.map((cx) => (
            <g key={cx}>
              <line x1={cx} y1="0" x2={cx} y2="14" stroke="#94a3b8" strokeWidth="3.5" />
              <line x1={cx} y1="126" x2={cx} y2="140" stroke="#94a3b8" strokeWidth="3.5" />
            </g>
          ))}
          {/* Schneider TeSys Style Contactor */}
          <rect x="8" y="10" width={w - 16} height="120" rx="8" fill="#1e293b" stroke={active ? '#22c55e' : '#64748b'} strokeWidth="2.2" />
          {topXs.map((cx) => (
            <g key={cx}>
              <rect x={cx - 10} y="12" width="20" height="16" rx="2" fill="#0f172a" stroke="#475569" />
              <circle cx={cx} cy="20" r="4" fill="#d97706" />
              <rect x={cx - 10} y="112" width="20" height="16" rx="2" fill="#0f172a" stroke="#475569" />
              <circle cx={cx} cy="120" r="4" fill="#d97706" />
            </g>
          ))}
          <rect x="20" y="34" width="180" height="72" rx="5" fill="#f1f5f9" stroke="#94a3b8" />
          <rect x="26" y="38" width="168" height="10" rx="2" fill="#16a34a" />
          <text x="110" y="61" textAnchor="middle" className="fill-slate-900 text-[10px] font-extrabold">
            TeSys · {component.label}
          </text>
          <rect x="65" y="68" width="90" height="24" rx="4" fill="#0f172a" stroke="#64748b" />
          <rect x={active ? 72 : 68} y={active ? 73 : 70} width={active ? 76 : 84} height={active ? 14 : 20} rx="3" fill={active ? '#22c55e' : '#64748b'} />
          <text x="110" y="83" textAnchor="middle" className="fill-white text-[8.5px] font-bold">
            {active ? 'ملقط (ON)' : 'غير ملقط'}
          </text>
          <rect x="208" y="34" width="38" height="72" rx="4" fill={active ? '#78350f' : '#0f172a'} stroke={active ? '#f59e0b' : '#475569'} />
          <text x="227" y="74" textAnchor="middle" className="fill-amber-300 font-mono-tech text-[10px] font-bold">COIL</text>
        </svg>
      );
    }

    case 'overload': {
      const isTripped = Boolean(st.tripped);
      const topXs = [30, 70, 110, 155, 195];
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          {topXs.map((cx, i) => (
            <g key={cx}>
              <line x1={cx} y1="0" x2={cx} y2="14" stroke={i < 3 ? '#d97706' : '#94a3b8'} strokeWidth="3.5" />
              <line x1={cx} y1="106" x2={cx} y2="120" stroke="#94a3b8" strokeWidth="3.5" />
            </g>
          ))}
          <rect x="8" y="10" width={w - 16} height="100" rx="8" fill="#1e293b" stroke={isTripped ? '#ef4444' : '#64748b'} strokeWidth="2.2" />
          <circle cx="54" cy="60" r="22" fill="#0f172a" stroke="#94a3b8" strokeWidth="2" />
          <line x1="54" y1="60" x2="66" y2="48" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
          <text x="54" y="92" textAnchor="middle" className="fill-sky-300 font-mono-tech text-[10px] font-bold">
            {component.settings.ratedAmps ?? 10}A
          </text>
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle'); }} className="cursor-pointer">
              <rect x="92" y="42" width="44" height="36" rx="6" fill={isTripped ? '#dc2626' : '#0284c7'} stroke="#e2e8f0" strokeWidth="1.2" />
              <text x="114" y="64" textAnchor="middle" className="fill-white text-[9px] font-extrabold">
                {isTripped ? 'إرجاع' : 'RESET'}
              </text>
            </g>
          )}
          <rect x="144" y="24" width="62" height="72" rx="4" fill="#0f172a" stroke="#475569" />
          <text x="175" y="54" textAnchor="middle" className="fill-slate-300 font-mono-tech text-[9px]">95-96 NC</text>
          <text x="175" y="72" textAnchor="middle" className="fill-slate-400 font-mono-tech text-[9px]">97-98 NO</text>
        </svg>
      );
    }

    case 'timer': {
      const active = isSimRunning && coilEnergized;
      const done = active && Boolean(st.timerDone);
      const targetSec = component.settings.timerSec ?? 3;
      const elapsed = st.timerElapsed ?? 0;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="35" y1="0" x2="35" y2="14" stroke="#f59e0b" strokeWidth="3.5" />
          <line x1="115" y1="0" x2="115" y2="14" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="35" y1="106" x2="35" y2="120" stroke="#38bdf8" strokeWidth="3.5" />
          <line x1="90" y1="106" x2="90" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="145" y1="106" x2="145" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <rect x="10" y="10" width={w - 20} height="100" rx="8" fill="#1e293b" stroke={done ? '#22c55e' : active ? '#f59e0b' : '#64748b'} strokeWidth="2.2" />
          <circle cx="58" cy="60" r="24" fill="#0f172a" stroke="#94a3b8" strokeWidth="2" />
          <line x1="58" y1="60" x2={done ? 72 : 46} y2={done ? 48 : 46} stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
          <rect x="94" y="26" width="66" height="32" rx="4" fill="#090d16" stroke="#475569" />
          <text x="127" y="47" textAnchor="middle" className="fill-amber-400 font-mono-tech text-[13px] font-extrabold">
            {active ? `${elapsed.toFixed(1)}s` : `${targetSec}s`}
          </text>
          <circle cx="108" cy="78" r="5" fill={active ? '#22c55e' : '#334155'} />
          <text x="136" y="81" textAnchor="middle" className="fill-slate-300 text-[9px] font-bold">
            {done ? 'OUT Δ' : 'PWR'}
          </text>
        </svg>
      );
    }

    case 'timer_24h': {
      const on = st.timer24On !== false;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="40" y1="0" x2="40" y2="14" stroke="#dc2626" strokeWidth="3.5" />
          <line x1="110" y1="0" x2="110" y2="14" stroke="#38bdf8" strokeWidth="3.5" />
          <line x1="50" y1="106" x2="50" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="100" y1="106" x2="100" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <rect x="14" y="12" width={w - 28} height="96" rx="8" fill="#f1f5f9" stroke="#64748b" strokeWidth="2" />
          {/* 24h Mechanical Blue Clock Dial */}
          <circle cx="75" cy="54" r="28" fill="#ffffff" stroke="#0284c7" strokeWidth="4" />
          <circle cx="75" cy="54" r="18" fill="#e0f2fe" stroke="#64748b" strokeWidth="1" />
          <line x1="75" y1="54" x2="75" y2="39" stroke="#0f172a" strokeWidth="2.2" strokeLinecap="round" />
          <line x1="75" y1="54" x2="86" y2="54" stroke="#dc2626" strokeWidth="1.8" strokeLinecap="round" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="28" y="86" width={w - 56} height="16" rx="4" fill={on ? '#16a34a' : '#475569'} />
              <text x={w / 2} y="97" textAnchor="middle" className="fill-white text-[8px] font-bold">
                {on ? 'وقت التشغيل ON' : 'وقت الفصل OFF'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'digital_meter': {
      const powered = isSimRunning && Boolean(meterState?.powered);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="45" y1="0" x2="45" y2="16" stroke="#dc2626" strokeWidth="3.5" />
          <line x1="95" y1="0" x2="95" y2="16" stroke="#38bdf8" strokeWidth="3.5" />
          <rect x="16" y="14" width={w - 32} height="96" rx="8" fill="#18181b" stroke="#52525b" strokeWidth="2" />
          <rect x="24" y="24" width={w - 48} height="60" rx="4" fill="#090d16" stroke="#27272a" />
          <text x={w / 2} y="47" textAnchor="middle" className={`font-mono-tech text-[15px] font-extrabold ${powered ? 'fill-red-400' : 'fill-zinc-600'}`}>
            {powered ? `${meterState?.voltageApplied ?? 0} V` : '000 V'}
          </text>
          <text x={w / 2} y="71" textAnchor="middle" className={`font-mono-tech text-[13px] font-bold ${powered ? 'fill-emerald-400' : 'fill-zinc-600'}`}>
            {powered ? `${(meterState?.currentAmps ?? 0).toFixed(1)} A` : '0.0 A'}
          </text>
          <text x={w / 2} y="99" textAnchor="middle" className="fill-zinc-400 text-[8px] font-bold">
            مقياس لوحة رقمي
          </text>
        </svg>
      );
    }

    case 'lamp': {
      const lit = isSimRunning && Boolean(lampState?.lit);
      const bulbColor = component.settings.color || '#fde047';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="60" y1="0" x2="60" y2="16" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="60" y1="104" x2="60" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <rect x="44" y="14" width="32" height="14" rx="3" fill="#475569" />
          <rect x="46" y="88" width="28" height="18" rx="3" fill="#b45309" stroke="#f59e0b" strokeWidth="1" />
          {lit && <circle cx="60" cy="58" r="44" fill={bulbColor} opacity="0.34" />}
          <circle cx="60" cy="56" r="28" fill={lit ? bulbColor : '#334155'} stroke={lit ? bulbColor : component.settings.color || '#64748b'} strokeWidth="2.5" />
          <path d="M 48 64 L 54 46 L 60 58 L 66 46 L 72 64" fill="none" stroke={lit ? '#ffffff' : '#94a3b8'} strokeWidth="2.2" />
          {!compact && (
            <text x="60" y="100" textAnchor="middle" className="fill-white font-mono-tech text-[9px] font-bold">
              {lit ? `${lampState?.currentAmps.toFixed(1)}A` : `${component.settings.powerWatts ?? 100}W`}
            </text>
          )}
        </svg>
      );
    }

    case 'motor_1ph': {
      const running = isSimRunning && Boolean(motorState?.running);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="45" y1="0" x2="45" y2="24" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="95" y1="0" x2="95" y2="24" stroke="#94a3b8" strokeWidth="3.5" />
          <rect x="34" y="18" width="72" height="18" rx="3" fill="#1d4ed8" stroke="#60a5fa" strokeWidth="1.5" />
          <circle cx="45" cy="27" r="4" fill="#d97706" />
          <circle cx="95" cy="27" r="4" fill="#d97706" />
          <rect x="16" y="34" width="108" height="84" rx="14" fill="#1e40af" stroke={running ? '#22c55e' : '#60a5fa'} strokeWidth="2.2" />
          {[46, 56, 66, 94, 104].map((ry) => (
            <line key={ry} x1="22" y1={ry} x2="118" y2={ry} stroke="#1d4ed8" strokeWidth="2.5" />
          ))}
          <circle cx="70" cy="78" r="24" fill="#0f172a" stroke={running ? '#22c55e' : '#93c5fd'} strokeWidth="2" />
          <g className={running ? 'rotor-spin-cw' : ''}>
            <line x1="70" y1="58" x2="70" y2="98" stroke={running ? '#34d399' : '#93c5fd'} strokeWidth="4" strokeLinecap="round" />
            <line x1="50" y1="78" x2="90" y2="78" stroke={running ? '#34d399' : '#93c5fd'} strokeWidth="4" strokeLinecap="round" />
          </g>
          <circle cx="70" cy="78" r="6" fill="#cbd5e1" />
          {!compact && (
            <text x="70" y="132" textAnchor="middle" className="fill-slate-300 font-mono-tech text-[10px] font-bold">
              {running ? `يدور · ${motorState?.currentAmps.toFixed(1)}A` : `${component.settings.powerKw ?? 1.1} kW`}
            </text>
          )}
        </svg>
      );
    }

    case 'motor_3ph': {
      const running = isSimRunning && Boolean(motorState?.running);
      const phaseLoss = isSimRunning && Boolean(motorState?.phaseLoss);
      const overloaded = isSimRunning && Boolean(motorState?.overloaded);
      const dir = motorState?.direction ?? 'stopped';
      const mode = motorState?.connectionMode ?? 'idle';
      const spinClass =
        running && mode === 'star'
          ? dir === 'ccw' ? 'rotor-spin-ccw' : 'rotor-spin-star'
          : running
          ? dir === 'ccw' ? 'rotor-spin-ccw' : 'rotor-spin-cw'
          : '';

      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          {[45, 100, 155].map((cx) => (
            <g key={cx}>
              <line x1={cx} y1="0" x2={cx} y2="24" stroke="#94a3b8" strokeWidth="3.5" />
              <line x1={cx} y1="136" x2={cx} y2="160" stroke="#94a3b8" strokeWidth="3.5" />
            </g>
          ))}
          {/* Blue Industrial Ribbed 3-Phase Induction Motor */}
          <rect
            x="16"
            y="24"
            width={w - 32}
            height="112"
            rx="16"
            fill="#1e40af"
            stroke={phaseLoss || overloaded ? '#ef4444' : running ? '#22c55e' : '#60a5fa'}
            strokeWidth="2.5"
          />
          {[36, 46, 56, 104, 114, 124].map((ry) => (
            <line key={ry} x1="22" y1={ry} x2={w - 22} y2={ry} stroke="#1d4ed8" strokeWidth="2.8" />
          ))}
          {[45, 100, 155].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy="24" r="5" fill="#d97706" stroke="#fde68a" strokeWidth="1" />
              <circle cx={cx} cy="136" r="5" fill="#d97706" stroke="#fde68a" strokeWidth="1" />
            </g>
          ))}
          <circle cx="100" cy="80" r="30" fill="#0f172a" stroke={running ? '#22c55e' : '#93c5fd'} strokeWidth="2.2" />
          <g className={spinClass}>
            <line x1="100" y1="54" x2="100" y2="106" stroke={mode === 'star' ? '#f59e0b' : running ? '#34d399' : '#93c5fd'} strokeWidth="4.5" strokeLinecap="round" />
            <line x1="74" y1="80" x2="126" y2="80" stroke={mode === 'star' ? '#f59e0b' : running ? '#34d399' : '#93c5fd'} strokeWidth="4.5" strokeLinecap="round" />
          </g>
          <circle cx="100" cy="80" r="8" fill="#cbd5e1" />
          {!compact && (
            <text x="100" y="150" textAnchor="middle" className={`text-[10px] font-bold ${phaseLoss ? 'fill-red-400' : running ? 'fill-emerald-400' : 'fill-slate-300'}`}>
              {running
                ? `${mode === 'star' ? 'نجمة Y' : 'دلتا Δ'} · ${dir === 'cw' ? 'يمين ↻' : 'يسار ↺'} · ${motorState?.currentAmps.toFixed(1)}A`
                : `محرك 3~ (${component.settings.powerKw ?? 4} kW)`}
            </text>
          )}
        </svg>
      );
    }

    case 'selector_switch': {
      const pos = st.selectorPos ?? 1;
      const angle = pos === 1 ? -40 : pos === 2 ? 40 : 0;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="60" y1="0" x2="60" y2="16" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="30" y1="104" x2="30" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="90" y1="104" x2="90" y2="120" stroke="#94a3b8" strokeWidth="3.5" />
          <rect x="20" y="14" width="80" height="90" rx="8" fill="#e2e8f0" stroke="#475569" strokeWidth="2" />
          <text x="34" y="34" className="fill-slate-900 font-mono-tech text-[10px] font-extrabold">1</text>
          <text x="60" y="28" textAnchor="middle" className="fill-red-700 font-mono-tech text-[10px] font-extrabold">0</text>
          <text x="84" y="34" className="fill-slate-900 font-mono-tech text-[10px] font-extrabold">2</text>
          <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
            <circle cx="60" cy="64" r="24" fill="#1e293b" stroke="#0f172a" strokeWidth="2" />
            <g transform={`rotate(${angle}, 60, 64)`}>
              <rect x="55" y="42" width="10" height="44" rx="3" fill="#e2e8f0" />
              <polygon points="60,40 55,48 65,48" fill="#38bdf8" />
            </g>
          </g>
        </svg>
      );
    }

    case 'photocell': {
      const dark = st.isDark !== false;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="35" y1="0" x2="35" y2="20" stroke="#92400e" strokeWidth="3.5" />
          <line x1="105" y1="0" x2="105" y2="20" stroke="#0284c7" strokeWidth="3.5" />
          <line x1="70" y1="100" x2="70" y2="120" stroke="#dc2626" strokeWidth="3.5" />
          <rect x="22" y="18" width="96" height="84" rx="16" fill="#0284c7" stroke="#e2e8f0" strokeWidth="2" />
          <circle cx="70" cy="52" r="20" fill={dark ? '#0f172a' : '#fef08a'} stroke="#ffffff" strokeWidth="2" />
          <text x="70" y="56" textAnchor="middle" className={`text-[10px] font-bold ${dark ? 'fill-indigo-300' : 'fill-amber-900'}`}>
            {dark ? 'ليل' : 'نهار'}
          </text>
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="32" y="78" width="76" height="18" rx="4" fill="#0f172a" />
              <text x="70" y="90" textAnchor="middle" className="fill-white text-[8px] font-bold">
                {dark ? 'تبديل للنهار' : 'تبديل لليل'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'motion_sensor': {
      const active = Boolean(st.motionActive);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="35" y1="0" x2="35" y2="18" stroke="#92400e" strokeWidth="3.5" />
          <line x1="105" y1="0" x2="105" y2="18" stroke="#0284c7" strokeWidth="3.5" />
          <line x1="70" y1="100" x2="70" y2="120" stroke="#dc2626" strokeWidth="3.5" />
          <rect x="20" y="16" width="100" height="86" rx="14" fill="#e2e8f0" stroke="#64748b" strokeWidth="2" />
          <path d="M 38 62 Q 70 30 102 62 Z" fill={active ? '#10b981' : '#334155'} stroke="#0f172a" strokeWidth="1.5" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="28" y="74" width="84" height="20" rx="4" fill={active ? '#059669' : '#1e293b'} />
              <text x="70" y="87" textAnchor="middle" className="fill-white text-[8.5px] font-bold">
                {active ? 'حركة نشطة ✓' : 'تجربة مرور'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'buzzer': {
      const ringing = isSimRunning && Boolean(buzzerState?.ringing);
      const bzColor = component.settings.color || '#dc2626';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="45" y1="0" x2="45" y2="20" stroke="#94a3b8" strokeWidth="3.5" />
          <line x1="75" y1="100" x2="75" y2="120" stroke="#38bdf8" strokeWidth="3.5" />
          {ringing && <circle cx="60" cy="60" r="42" fill="none" stroke={bzColor} strokeWidth="3" className="fault-pulse-ring" />}
          <circle cx="60" cy="60" r="36" fill={bzColor} stroke="#1e293b" strokeWidth="3" />
          <circle cx="60" cy="60" r="24" fill="#1e293b" stroke="#cbd5e1" strokeWidth="2" />
          <circle cx="60" cy="60" r="8" fill={ringing ? '#fde047' : '#94a3b8'} />
        </svg>
      );
    }

    case 'socket_outlet': {
      const powered = isSimRunning && Boolean(socketState?.powered);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="40" y1="0" x2="40" y2="16" stroke="#ef4444" strokeWidth="3.5" />
          <line x1="90" y1="0" x2="90" y2="16" stroke="#38bdf8" strokeWidth="3.5" />
          <rect x="18" y="16" width="94" height="90" rx="10" fill="#f8fafc" stroke="#64748b" strokeWidth="2" />
          <circle cx="65" cy="58" r="26" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="2" />
          <circle cx="54" cy="58" r="4.5" fill="#0f172a" />
          <circle cx="76" cy="58" r="4.5" fill="#0f172a" />
          <circle cx="65" cy="25" r="3.5" fill={powered ? '#22c55e' : '#94a3b8'} />
          {!compact && (
            <text x="65" y="98" textAnchor="middle" className="fill-slate-800 font-mono-tech text-[9px] font-bold">
              {powered ? `${socketState?.currentAmps.toFixed(1)}A · 230V` : '16A · 230V'}
            </text>
          )}
        </svg>
      );
    }

    case 'ind_socket_3ph': {
      const powered = isSimRunning && Boolean(indSocketState?.powered);
      const loss = isSimRunning && Boolean(indSocketState?.phaseLoss);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <line x1="35" y1="0" x2="35" y2="16" stroke="#92400e" strokeWidth="3.5" />
          <line x1="68" y1="0" x2="68" y2="16" stroke="#0f172a" strokeWidth="3.5" />
          <line x1="101" y1="0" x2="101" y2="16" stroke="#64748b" strokeWidth="3.5" />
          <line x1="132" y1="0" x2="132" y2="16" stroke="#38bdf8" strokeWidth="3.5" />
          {/* Red 380V CEE Industrial Socket */}
          <rect x="16" y="16" width={w - 32} height="92" rx="12" fill="#e2e8f0" stroke="#475569" strokeWidth="2" />
          <circle cx="80" cy="60" r="32" fill="#dc2626" stroke="#7f1d1d" strokeWidth="2.5" />
          <circle cx="80" cy="60" r="22" fill="#991b1b" />
          <circle cx="69" cy="54" r="3.5" fill="#f8fafc" />
          <circle cx="91" cy="54" r="3.5" fill="#f8fafc" />
          <circle cx="80" cy="45" r="3.5" fill="#f8fafc" />
          <circle cx="80" cy="70" r="3.5" fill="#38bdf8" />
          <circle cx="130" cy="30" r="4.5" fill={loss ? '#f59e0b' : powered ? '#22c55e' : '#64748b'} />
          <text x="80" y="102" textAnchor="middle" className="fill-slate-900 font-mono-tech text-[8.5px] font-bold">
            {powered ? '3P+N · 400V ON' : 'CEE 32A 400V'}
          </text>
        </svg>
      );
    }
  }
};
