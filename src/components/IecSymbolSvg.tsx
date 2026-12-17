import React from 'react';
import { COMPONENT_CATALOG } from '../data/componentCatalog';
import {
  LampSimState,
  MotorSimState,
  PlacedComponent,
  VoltageProtectorSimState,
} from '../types/circuit';

interface IecSymbolSvgProps {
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

export const IecSymbolSvg: React.FC<IecSymbolSvgProps> = ({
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
          <rect x="8" y="10" width={w - 16} height="74" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="1.8" />
          <circle cx="42" cy="46" r="18" fill="#450a0a" stroke="#ef4444" strokeWidth="2" />
          <path d="M 32 46 Q 37 36 42 46 T 52 46" fill="none" stroke="#f87171" strokeWidth="2.2" strokeLinecap="round" />
          <text x="98" y="42" textAnchor="middle" className="fill-slate-100 text-[12px] font-bold">{component.settings.gridVoltage ?? 230}V ~</text>
          <text x="98" y="58" textAnchor="middle" className="fill-slate-400 text-[10px]">أحادي الطور</text>
          <line x1="40" y1="84" x2="40" y2="100" stroke="#ef4444" strokeWidth="2.5" />
          <line x1="100" y1="84" x2="100" y2="100" stroke="#38bdf8" strokeWidth="2.5" />
        </svg>
      );
    }

    case 'source_3ph': {
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="8" y="10" width={w - 16} height="74" rx="10" fill="#1e293b" stroke="#475569" strokeWidth="1.8" />
          <circle cx="44" cy="46" r="18" fill="#450a0a" stroke="#ef4444" strokeWidth="2" />
          <text x="44" y="51" textAnchor="middle" className="fill-red-400 text-[13px] font-bold">3~</text>
          <text x="124" y="40" textAnchor="middle" className="fill-slate-100 text-[13px] font-bold">400V / 230V</text>
          <text x="124" y="58" textAnchor="middle" className="fill-slate-400 text-[10px]">مصدر ثلاثي الطور</text>
          <line x1="40" y1="84" x2="40" y2="100" stroke="#b45309" strokeWidth="2.5" />
          <line x1="80" y1="84" x2="80" y2="100" stroke="#94a3b8" strokeWidth="2.5" />
          <line x1="120" y1="84" x2="120" y2="100" stroke="#64748b" strokeWidth="2.5" />
          <line x1="160" y1="84" x2="160" y2="100" stroke="#38bdf8" strokeWidth="2.5" />
        </svg>
      );
    }

    case 'mcb_1p': {
      const isClosed = Boolean(st.closed) && !st.tripped;
      const isTripped = Boolean(st.tripped);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="14" y="14" width={w - 28} height={h - 28} rx="10" fill={isTripped ? '#450a0a' : '#1e293b'} stroke={isTripped ? '#ef4444' : isClosed ? '#10b981' : '#64748b'} strokeWidth="2" />
          <line x1="50" y1="0" x2="50" y2="40" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="50" y1="80" x2="50" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="45" y1="35" x2="55" y2="45" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="45" y1="45" x2="55" y2="35" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="50" y1="80" x2={isClosed ? '50' : '28'} y2={isClosed ? '40' : '46'} stroke={isTripped ? '#f87171' : isClosed ? '#34d399' : '#94a3b8'} strokeWidth="3" strokeLinecap="round" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle'); }} className="cursor-pointer">
              <rect x="22" y="88" width="56" height="20" rx="5" fill={isTripped ? '#dc2626' : isClosed ? '#059669' : '#475569'} />
              <text x="50" y="102" textAnchor="middle" className="fill-white text-[10px] font-bold">
                {isTripped ? 'أعد الرفع' : isClosed ? `ON ${component.settings.ratedAmps ?? 16}A` : 'OFF'}
              </text>
            </g>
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
          <rect x="14" y="14" width={w - 28} height={h - 28} rx="10" fill={isTripped ? '#450a0a' : '#1e293b'} stroke={isTripped ? '#ef4444' : isClosed ? '#10b981' : '#64748b'} strokeWidth="2" />
          <line x1="28" y1="60" x2="88" y2="60" stroke="#64748b" strokeWidth="1.5" strokeDasharray="4 3" />
          {cols.map((cx) => (
            <g key={cx}>
              <line x1={cx} y1="0" x2={cx} y2="38" stroke="#cbd5e1" strokeWidth="2.5" />
              <line x1={cx} y1="80" x2={cx} y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
              <line x1={cx - 4} y1="34" x2={cx + 4} y2="42" stroke="#cbd5e1" strokeWidth="1.8" />
              <line x1={cx - 4} y1="42" x2={cx + 4} y2="34" stroke="#cbd5e1" strokeWidth="1.8" />
              <line x1={cx} y1="80" x2={isClosed ? cx : cx - 15} y2={isClosed ? 38 : 44} stroke={isTripped ? '#f87171' : isClosed ? '#34d399' : '#94a3b8'} strokeWidth="2.8" strokeLinecap="round" />
            </g>
          ))}
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle'); }} className="cursor-pointer">
              <rect x="26" y="88" width="68" height="20" rx="5" fill={isTripped ? '#dc2626' : isClosed ? '#059669' : '#475569'} />
              <text x="60" y="102" textAnchor="middle" className="fill-white text-[9.5px] font-bold">
                {isTripped ? 'فصل قصر!' : isClosed ? `2P ${component.settings.ratedAmps ?? 32}A` : 'OFF'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'mcb_3p':
    case 'mccb_3p': {
      const isMccb = component.type === 'mccb_3p';
      const isClosed = st.closed !== false && !st.tripped;
      const isTripped = Boolean(st.tripped);
      const cols = isMccb ? [45, 85, 125] : [40, 80, 120];
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="14" y="14" width={w - 28} height={h - 28} rx="10" fill={isTripped ? '#450a0a' : '#1e293b'} stroke={isTripped ? '#ef4444' : isClosed ? (isMccb ? '#f59e0b' : '#10b981') : '#64748b'} strokeWidth="2.2" />
          <line x1={cols[0] - 12} y1={h / 2} x2={cols[2] + 6} y2={h / 2} stroke="#64748b" strokeWidth="1.5" strokeDasharray="4 3" />
          {cols.map((cx) => (
            <g key={cx}>
              <line x1={cx} y1="0" x2={cx} y2="38" stroke="#cbd5e1" strokeWidth="2.5" />
              <line x1={cx} y1={h - 40} x2={cx} y2={h} stroke="#cbd5e1" strokeWidth="2.5" />
              <line x1={cx - 4} y1="34" x2={cx + 4} y2="42" stroke="#cbd5e1" strokeWidth="1.8" />
              <line x1={cx - 4} y1="42" x2={cx + 4} y2="34" stroke="#cbd5e1" strokeWidth="1.8" />
              <line x1={cx} y1={h - 40} x2={isClosed ? cx : cx - 16} y2={isClosed ? 38 : 44} stroke={isTripped ? '#f87171' : isClosed ? '#34d399' : '#94a3b8'} strokeWidth="2.8" strokeLinecap="round" />
            </g>
          ))}
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle'); }} className="cursor-pointer">
              <rect x={w / 2 - 42} y={h - 32} width="84" height="20" rx="5" fill={isTripped ? '#dc2626' : isClosed ? '#059669' : '#475569'} />
              <text x={w / 2} y={h - 18} textAnchor="middle" className="fill-white text-[9.5px] font-bold">
                {isTripped ? 'فصل قصر!' : isClosed ? `${isMccb ? 'MCCB' : 'ON'} ${component.settings.ratedAmps ?? 25}A` : 'OFF'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'fuse': {
      const isBlown = Boolean(st.blown);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="16" y="14" width={w - 32} height={h - 28} rx="10" fill={isBlown ? '#450a0a' : '#1e293b'} stroke={isBlown ? '#ef4444' : '#475569'} strokeWidth="1.8" />
          <line x1="50" y1="0" x2="50" y2="34" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="50" y1="84" x2="50" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <rect x="38" y="34" width="24" height="50" rx="2" fill="#0f172a" stroke={isBlown ? '#ef4444' : '#cbd5e1'} strokeWidth="2" />
          {!isBlown ? (
            <line x1="50" y1="34" x2="50" y2="84" stroke="#cbd5e1" strokeWidth="2.2" />
          ) : (
            <g>
              <line x1="50" y1="34" x2="46" y2="50" stroke="#ef4444" strokeWidth="2.2" />
              <line x1="54" y1="68" x2="50" y2="84" stroke="#ef4444" strokeWidth="2.2" />
              <circle cx="50" cy="59" r="6" fill="#7f1d1d" stroke="#ef4444" strokeWidth="1.5" />
            </g>
          )}
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); if (isBlown) onInteractiveAction?.(e, 'reset'); }} className={isBlown ? 'cursor-pointer' : ''}>
              <text x="50" y="100" textAnchor="middle" className={`text-[10px] font-bold ${isBlown ? 'fill-red-400' : 'fill-slate-300'}`}>
                {isBlown ? 'تالف (استبدل)' : `${component.settings.ratedAmps ?? 10}A`}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'switch_spst': {
      const isClosed = Boolean(st.closed);
      const accentColor = component.settings.color || '#38bdf8';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="14" y="14" width={w - 28} height={h - 28} rx="10" fill="#1e293b" stroke={isClosed ? accentColor : '#475569'} strokeWidth="2" />
          <line x1="50" y1="0" x2="50" y2="38" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="50" y1="80" x2="50" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <circle cx="50" cy="38" r="3.5" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
          <circle cx="50" cy="80" r="3.5" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="50" y1="80" x2={isClosed ? '50' : '27'} y2={isClosed ? '38' : '44'} stroke={isClosed ? accentColor : '#94a3b8'} strokeWidth="3" strokeLinecap="round" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="24" y="88" width="52" height="19" rx="5" fill={isClosed ? accentColor : '#334155'} />
              <text x="50" y="101" textAnchor="middle" className="fill-white text-[10px] font-bold">
                {isClosed ? 'مغلق ON' : 'مفتوح'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'switch_spdt': {
      const pos = st.spdtPos ?? 'A';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill="#1e293b" stroke="#0284c7" strokeWidth="1.8" />
          <line x1="60" y1="0" x2="60" y2="36" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="30" y1="82" x2="30" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="90" y1="82" x2="90" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <circle cx="60" cy="36" r="3.5" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
          <circle cx="30" cy="82" r="3.5" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
          <circle cx="90" cy="82" r="3.5" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="60" y1="36" x2={pos === 'A' ? '30' : '90'} y2="82" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="28" y="88" width="64" height="19" rx="5" fill="#0284c7" />
              <text x="60" y="101" textAnchor="middle" className="fill-white text-[10px] font-bold">
                {pos === 'A' ? 'مسار L1' : 'مسار L2'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'pb_start': {
      const pressed = Boolean(st.pressed);
      const btnColor = component.settings.color || '#10b981';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="14" y="14" width={w - 28} height={h - 28} rx="10" fill={pressed ? '#064e3b' : '#1e293b'} stroke={btnColor} strokeWidth="2" />
          <line x1="50" y1="0" x2="50" y2="38" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="50" y1="78" x2="50" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <circle cx="50" cy="38" r="3" fill="#cbd5e1" />
          <circle cx="50" cy="78" r="3" fill="#cbd5e1" />
          <line x1="50" y1="78" x2={pressed ? '50' : '32'} y2={pressed ? '38' : '43'} stroke={btnColor} strokeWidth="2.8" />
          <line x1="20" y1="58" x2="40" y2="58" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="3 2" />
          <path d="M 20 50 L 20 66" stroke={btnColor} strokeWidth="3" strokeLinecap="round" />
          {!compact && (
            <g
              onPointerDown={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'press_down'); }}
              onPointerUp={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'press_up'); }}
              onPointerLeave={() => { if (pressed) onInteractiveAction?.({ stopPropagation: () => {} } as React.MouseEvent, 'press_up'); }}
              className="cursor-pointer"
            >
              <rect x="20" y="86" width="60" height="22" rx="6" fill={btnColor} opacity={pressed ? 0.8 : 1} />
              <text x="50" y="101" textAnchor="middle" className="fill-white text-[10px] font-bold">
                {pressed ? 'مضغوط' : 'تشغيل'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'pb_stop':
    case 'emergency_stop': {
      const isEmergency = component.type === 'emergency_stop';
      const pressed = Boolean(st.pressed);
      const btnColor = component.settings.color || '#ef4444';
      const cx = w / 2;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="14" y="14" width={w - 28} height={h - 28} rx="10" fill={pressed ? '#450a0a' : '#1e293b'} stroke={isEmergency ? '#facc15' : btnColor} strokeWidth="2" />
          <line x1={cx} y1="0" x2={cx} y2="38" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1={cx} y1="78" x2={cx} y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1={cx} y1="38" x2={cx + 12} y2="38" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1={cx} y1="78" x2={pressed ? cx + 20 : cx + 8} y2={pressed ? '42' : '35'} stroke={btnColor} strokeWidth="2.8" />
          <line x1="20" y1="58" x2={cx + 2} y2="58" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="3 2" />
          {isEmergency ? (
            <path d="M 18 48 C 12 48, 12 68, 18 68 Z" fill="#ef4444" stroke="#facc15" strokeWidth="1.5" />
          ) : (
            <path d="M 20 50 L 20 66" stroke={btnColor} strokeWidth="3" strokeLinecap="round" />
          )}
          {!compact && (
            isEmergency ? (
              <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
                <rect x="18" y="86" width={w - 36} height="22" rx="6" fill={pressed ? '#b91c1c' : '#eab308'} />
                <text x={cx} y="101" textAnchor="middle" className={`text-[9.5px] font-extrabold ${pressed ? 'fill-white' : 'fill-slate-950'}`}>
                  {pressed ? 'طوارئ مقفول' : 'زر طوارئ'}
                </text>
              </g>
            ) : (
              <g
                onPointerDown={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'press_down'); }}
                onPointerUp={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'press_up'); }}
                onPointerLeave={() => { if (pressed) onInteractiveAction?.({ stopPropagation: () => {} } as React.MouseEvent, 'press_up'); }}
                className="cursor-pointer"
              >
                <rect x="20" y="86" width="60" height="22" rx="6" fill={btnColor} opacity={pressed ? 0.8 : 1} />
                <text x="50" y="101" textAnchor="middle" className="fill-white text-[10px] font-bold">
                  {pressed ? 'مفتوح' : 'إيقاف'}
                </text>
              </g>
            )
          )}
        </svg>
      );
    }

    case 'limit_switch': {
      const pressed = Boolean(st.pressed);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill="#1e293b" stroke="#0ea5e9" strokeWidth="1.8" />
          <line x1="65" y1="0" x2="65" y2="36" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="35" y1="82" x2="35" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="95" y1="82" x2="95" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <circle cx="24" cy="48" r="6" fill="none" stroke="#38bdf8" strokeWidth="2" />
          <line x1="30" y1="48" x2="65" y2="58" stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="3 2" />
          <line x1="65" y1="36" x2={pressed ? 95 : 35} y2="82" stroke={pressed ? '#22c55e' : '#38bdf8'} strokeWidth="3" strokeLinecap="round" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="24" y="88" width="82" height="19" rx="5" fill={pressed ? '#16a34a' : '#0284c7'} />
              <text x="65" y="101" textAnchor="middle" className="fill-white text-[9px] font-bold">
                {pressed ? 'نهاية شوط ON' : 'نهاية شوط NC'}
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
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill="#1e293b" stroke="#06b6d4" strokeWidth="1.8" />
          <line x1="65" y1="0" x2="65" y2="36" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="35" y1="82" x2="35" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="95" y1="82" x2="95" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <ellipse cx="26" cy="58" rx="8" ry="5" fill="#0ea5e9" />
          <line x1="65" y1="36" x2={high ? 95 : 35} y2="82" stroke={high ? '#38bdf8' : '#f59e0b'} strokeWidth="3" strokeLinecap="round" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="22" y="88" width="86" height="19" rx="5" fill={high ? '#0284c7' : '#d97706'} />
              <text x="65" y="101" textAnchor="middle" className="fill-white text-[9px] font-bold">
                {high ? 'خزان ممتلئ' : 'نقص ماء (ملء)'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'contactor': {
      const active = isSimRunning && coilEnergized;
      const powerCols = [30, 70, 110];
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill={active ? '#0c4a6e' : '#1e293b'} stroke={active ? '#38bdf8' : '#475569'} strokeWidth="2" />
          <line x1="30" y1="70" x2="212" y2="70" stroke="#64748b" strokeWidth="1.4" strokeDasharray="4 3" />
          {powerCols.map((cx) => (
            <g key={cx}>
              <line x1={cx} y1="0" x2={cx} y2="44" stroke="#cbd5e1" strokeWidth="2.5" />
              <line x1={cx} y1="94" x2={cx} y2="140" stroke="#cbd5e1" strokeWidth="2.5" />
              <line x1={cx} y1="94" x2={active ? cx : cx - 13} y2={active ? 44 : 49} stroke={active ? '#38bdf8' : '#cbd5e1'} strokeWidth="2.8" strokeLinecap="round" />
            </g>
          ))}
          <line x1="150" y1="0" x2="150" y2="44" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="150" y1="94" x2="150" y2="140" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="150" y1="94" x2={active ? 150 : 138} y2={active ? 44 : 49} stroke={active ? '#34d399' : '#cbd5e1'} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="190" y1="0" x2="190" y2="44" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="190" y1="94" x2="190" y2="140" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="190" y1="44" x2="201" y2="44" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="190" y1="94" x2={active ? 206 : 196} y2={active ? 48 : 42} stroke={active ? '#f87171' : '#34d399'} strokeWidth="2.4" strokeLinecap="round" />
          <line x1="230" y1="0" x2="230" y2="48" stroke="#f59e0b" strokeWidth="2.2" />
          <line x1="230" y1="92" x2="230" y2="140" stroke="#38bdf8" strokeWidth="2.2" />
          <rect x="214" y="48" width="32" height="44" rx="3" fill={active ? '#78350f' : '#0f172a'} stroke={active ? '#f59e0b' : '#cbd5e1'} strokeWidth="2" />
          <text x="230" y="74" textAnchor="middle" className="fill-slate-100 text-[10px] font-bold">{component.label}</text>
          <text x="70" y="114" textAnchor="middle" className="fill-slate-400 text-[9px] font-semibold">قوى</text>
          <text x="170" y="114" textAnchor="middle" className="fill-slate-400 text-[9px] font-semibold">مساعد</text>
        </svg>
      );
    }

    case 'overload': {
      const isTripped = Boolean(st.tripped);
      const heat = Math.round(st.thermalHeat ?? 0);
      const powerCols = [30, 70, 110];
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill={isTripped ? '#450a0a' : '#1e293b'} stroke={isTripped ? '#ef4444' : '#475569'} strokeWidth="2" />
          {powerCols.map((cx) => (
            <g key={cx}>
              <line x1={cx} y1="0" x2={cx} y2="42" stroke="#cbd5e1" strokeWidth="2.4" />
              <polyline points={`${cx},42 ${cx - 7},49 ${cx + 7},57 ${cx - 7},65 ${cx},72`} fill="none" stroke={heat > 35 || isTripped ? '#f87171' : '#cbd5e1'} strokeWidth="2.2" />
              <line x1={cx} y1="72" x2={cx} y2="120" stroke="#cbd5e1" strokeWidth="2.4" />
            </g>
          ))}
          <line x1="155" y1="0" x2="155" y2="42" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="155" y1="78" x2="155" y2="120" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="155" y1="42" x2="165" y2="42" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="155" y1="78" x2={isTripped ? 170 : 161} y2={isTripped ? 47 : 40} stroke={isTripped ? '#f87171' : '#34d399'} strokeWidth="2.4" />
          <line x1="195" y1="0" x2="195" y2="42" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="195" y1="78" x2="195" y2="120" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="195" y1="78" x2={isTripped ? 195 : 183} y2={isTripped ? 42 : 47} stroke={isTripped ? '#fbbf24' : '#94a3b8'} strokeWidth="2.4" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle'); }} className="cursor-pointer">
              <rect x="24" y="86" width="92" height="18" rx="4" fill={isTripped ? '#dc2626' : '#0f172a'} stroke={isTripped ? '#dc2626' : '#475569'} />
              <text x="70" y="99" textAnchor="middle" className="text-[9px] font-bold fill-slate-100">
                {isTripped ? 'فصل حراري! إرجاع' : `ضبط ${component.settings.ratedAmps ?? 10}A`}
              </text>
            </g>
          )}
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
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill={done ? '#064e3b' : active ? '#451a03' : '#1e293b'} stroke={done ? '#10b981' : active ? '#f59e0b' : '#475569'} strokeWidth="2" />
          <line x1="35" y1="0" x2="35" y2="38" stroke="#f59e0b" strokeWidth="2.2" />
          <line x1="35" y1="82" x2="35" y2="120" stroke="#38bdf8" strokeWidth="2.2" />
          <rect x="20" y="38" width="30" height="44" fill={active ? '#78350f' : '#0f172a'} stroke="#cbd5e1" strokeWidth="2" />
          <text x="35" y="72" textAnchor="middle" className="fill-slate-100 text-[9px] font-bold">
            {active ? `${elapsed.toFixed(1)}s` : `${targetSec}s`}
          </text>
          <line x1="115" y1="0" x2="115" y2="36" stroke="#cbd5e1" strokeWidth="2.2" />
          <line x1="90" y1="82" x2="90" y2="120" stroke="#cbd5e1" strokeWidth="2.2" />
          <line x1="145" y1="82" x2="145" y2="120" stroke="#cbd5e1" strokeWidth="2.2" />
          <circle cx="115" cy="36" r="3" fill="#cbd5e1" />
          <circle cx="90" cy="82" r="3" fill="#cbd5e1" />
          <circle cx="145" cy="82" r="3" fill="#cbd5e1" />
          <line x1="115" y1="36" x2={done ? 145 : 90} y2="82" stroke={done ? '#34d399' : '#fbbf24'} strokeWidth="2.8" strokeLinecap="round" />
          <text x="115" y="102" textAnchor="middle" className="fill-slate-300 text-[9px] font-semibold">
            {done ? 'دلتا Δ' : active ? 'عدّ ستار Y' : 'مؤقت'}
          </text>
        </svg>
      );
    }

    case 'timer_24h': {
      const on = st.timer24On !== false;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill="#1e293b" stroke={on ? '#38bdf8' : '#64748b'} strokeWidth="2" />
          <line x1="40" y1="0" x2="40" y2="32" stroke="#ef4444" strokeWidth="2.2" />
          <line x1="110" y1="0" x2="110" y2="32" stroke="#38bdf8" strokeWidth="2.2" />
          <line x1="50" y1="82" x2="50" y2="120" stroke="#cbd5e1" strokeWidth="2.2" />
          <line x1="100" y1="82" x2="100" y2="120" stroke="#cbd5e1" strokeWidth="2.2" />
          <circle cx="75" cy="48" r="16" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
          <line x1="75" y1="48" x2="75" y2="38" stroke="#fbbf24" strokeWidth="2" />
          <line x1="75" y1="48" x2="83" y2="48" stroke="#fbbf24" strokeWidth="2" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="26" y="84" width="98" height="20" rx="5" fill={on ? '#059669' : '#475569'} />
              <text x="75" y="97" textAnchor="middle" className="fill-white text-[9px] font-bold">
                {on ? '24h شغّال' : '24h متوقف'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'phase_relay': {
      const healthy = isSimRunning ? Boolean(phaseRelayState?.healthy) : true;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill={!healthy && isSimRunning ? '#450a0a' : '#1e293b'} stroke={healthy ? '#22c55e' : '#ef4444'} strokeWidth="2" />
          {[35, 85, 135].map((cx) => (
            <line key={`pt_${cx}`} x1={cx} y1="0" x2={cx} y2="32" stroke="#cbd5e1" strokeWidth="2.2" />
          ))}
          {[45, 90, 135].map((cx) => (
            <line key={`pb_${cx}`} x1={cx} y1="86" x2={cx} y2="120" stroke="#cbd5e1" strokeWidth="2.2" />
          ))}
          <text x={w / 2} y="52" textAnchor="middle" className="fill-sky-300 text-[10px] font-extrabold">3~ PHASE SEQ</text>
          <line x1="45" y1="86" x2={healthy ? 90 : 135} y2="62" stroke={healthy ? '#22c55e' : '#ef4444'} strokeWidth="2.8" />
          <text x={w / 2} y="100" textAnchor="middle" className="fill-slate-300 text-[8.5px] font-bold">
            {healthy ? 'الفازات منتظمة' : 'خلل فازات!'}
          </text>
        </svg>
      );
    }

    case 'digital_meter': {
      const powered = isSimRunning && Boolean(meterState?.powered);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="12" y="14" width={w - 24} height={h - 28} rx="10" fill="#1e293b" stroke="#38bdf8" strokeWidth="2" />
          <line x1="45" y1="0" x2="45" y2="28" stroke="#ef4444" strokeWidth="2.5" />
          <line x1="95" y1="0" x2="95" y2="28" stroke="#38bdf8" strokeWidth="2.5" />
          <circle cx="70" cy="60" r="24" fill="#090d16" stroke="#94a3b8" strokeWidth="2" />
          <text x="70" y="57" textAnchor="middle" className={`font-mono-tech text-[11px] font-bold ${powered ? 'fill-amber-400' : 'fill-slate-500'}`}>
            {powered ? `${meterState?.voltageApplied ?? 0}V` : 'V/A'}
          </text>
          <text x="70" y="72" textAnchor="middle" className={`font-mono-tech text-[10px] font-bold ${powered ? 'fill-emerald-400' : 'fill-slate-500'}`}>
            {powered ? `${(meterState?.currentAmps ?? 0).toFixed(1)}A` : '---'}
          </text>
        </svg>
      );
    }

    case 'lamp': {
      const lit = isSimRunning && Boolean(lampState?.lit);
      const bulbColor = component.settings.color || '#facc15';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="14" y="14" width={w - 28} height={h - 28} rx="10" fill={lit ? '#1c1917' : '#1e293b'} stroke={lit ? bulbColor : '#475569'} strokeWidth="2" />
          <line x1="60" y1="0" x2="60" y2="32" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="60" y1="88" x2="60" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          {lit && <circle cx="60" cy="60" r="36" fill={bulbColor} opacity="0.34" />}
          <circle cx="60" cy="60" r="26" fill={lit ? bulbColor : '#0f172a'} stroke={lit ? bulbColor : component.settings.color || '#cbd5e1'} strokeWidth="2.4" />
          <line x1="42" y1="42" x2="78" y2="78" stroke={lit ? '#0f172a' : '#cbd5e1'} strokeWidth="2.2" />
          <line x1="78" y1="42" x2="42" y2="78" stroke={lit ? '#0f172a' : '#cbd5e1'} strokeWidth="2.2" />
          {!compact && (
            <text x="60" y="101" textAnchor="middle" className="fill-slate-200 text-[9px] font-bold">
              {lit ? `مضيء · ${lampState?.currentAmps.toFixed(2)}A` : `${component.settings.powerWatts ?? 100}W`}
            </text>
          )}
        </svg>
      );
    }

    case 'motor_1ph': {
      const running = isSimRunning && Boolean(motorState?.running);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="18" width={w - 20} height={h - 28} rx="12" fill={running ? '#064e3b' : '#1e293b'} stroke={running ? '#10b981' : '#475569'} strokeWidth="2" />
          <line x1="45" y1="0" x2="45" y2="42" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="95" y1="0" x2="95" y2="42" stroke="#cbd5e1" strokeWidth="2.5" />
          <circle cx="70" cy="72" r="32" fill="#0f172a" stroke={running ? '#34d399' : '#cbd5e1'} strokeWidth="2.5" />
          {running && (
            <g className="rotor-spin-cw">
              <line x1="70" y1="44" x2="70" y2="100" stroke="#34d399" strokeWidth="2" strokeDasharray="4 4" />
              <line x1="42" y1="72" x2="98" y2="72" stroke="#34d399" strokeWidth="2" strokeDasharray="4 4" />
            </g>
          )}
          <text x="70" y="71" textAnchor="middle" className="fill-slate-100 text-[15px] font-bold">M</text>
          <text x="70" y="86" textAnchor="middle" className="fill-slate-400 text-[10px] font-semibold">1~</text>
          {!compact && (
            <text x="70" y="120" textAnchor="middle" className="fill-slate-200 text-[10px] font-bold">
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
      const modeBadge = mode === 'star' ? 'نجمة Y' : mode === 'delta' ? 'دلتا Δ' : phaseLoss ? 'فقد طور!' : 'متوقف';

      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="18" width={w - 20} height={h - 36} rx="12" fill={phaseLoss || overloaded ? '#450a0a' : running ? '#064e3b' : '#1e293b'} stroke={phaseLoss || overloaded ? '#ef4444' : running ? '#10b981' : '#475569'} strokeWidth="2.2" />
          <line x1="45" y1="0" x2="45" y2="34" stroke="#b45309" strokeWidth="2.5" />
          <line x1="100" y1="0" x2="100" y2="34" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="155" y1="0" x2="155" y2="34" stroke="#94a3b8" strokeWidth="2.5" />
          <line x1="45" y1="126" x2="45" y2="160" stroke="#94a3b8" strokeWidth="2.5" />
          <line x1="100" y1="126" x2="100" y2="160" stroke="#94a3b8" strokeWidth="2.5" />
          <line x1="155" y1="126" x2="155" y2="160" stroke="#94a3b8" strokeWidth="2.5" />
          <circle cx="100" cy="78" r="34" fill="#0f172a" stroke={phaseLoss ? '#ef4444' : running ? '#34d399' : '#cbd5e1'} strokeWidth="2.5" />
          {running && (
            <g className={spinClass}>
              <circle cx="100" cy="78" r="26" fill="none" stroke={mode === 'star' ? '#f59e0b' : '#10b981'} strokeWidth="3" strokeDasharray="10 8" />
              <polygon points="100,48 106,56 94,56" fill={dir === 'ccw' ? '#38bdf8' : '#34d399'} />
            </g>
          )}
          <text x="100" y="77" textAnchor="middle" className="fill-slate-100 text-[16px] font-bold">M</text>
          <text x="100" y="92" textAnchor="middle" className="fill-slate-400 text-[11px] font-semibold">3~</text>
          {!compact && (
            <text x="100" y="134" textAnchor="middle" className={`text-[10px] font-bold ${phaseLoss ? 'fill-red-400' : running ? 'fill-emerald-400' : 'fill-slate-300'}`}>
              {running
                ? `${modeBadge} · ${dir === 'cw' ? 'يمين ↻' : 'يسار ↺'} · ${motorState?.currentAmps.toFixed(1)}A`
                : `${modeBadge} · ${component.settings.powerKw ?? 4} kW`}
            </text>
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
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill={isTripped ? '#450a0a' : '#1e293b'} stroke={isTripped ? '#ef4444' : isClosed ? '#0ea5e9' : '#64748b'} strokeWidth="2" />
          <line x1={lx} y1="0" x2={lx} y2="38" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1={lx} y1="80" x2={lx} y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1={nx} y1="0" x2={nx} y2="38" stroke="#38bdf8" strokeWidth="2.5" />
          <line x1={nx} y1="80" x2={nx} y2="120" stroke="#38bdf8" strokeWidth="2.5" />
          <ellipse cx={w / 2} cy="60" rx="32" ry="10" fill="none" stroke="#a855f7" strokeWidth="1.8" strokeDasharray="3 2" />
          <line x1={lx} y1="80" x2={isClosed ? lx : lx - 15} y2={isClosed ? 38 : 44} stroke={isClosed ? '#34d399' : '#94a3b8'} strokeWidth="2.8" />
          <line x1={nx} y1="80" x2={isClosed ? nx : nx - 15} y2={isClosed ? 38 : 44} stroke={isClosed ? '#38bdf8' : '#94a3b8'} strokeWidth="2.8" />
          {!compact && (
            <g>
              <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, isTripped ? 'reset' : 'toggle'); }} className="cursor-pointer">
                <rect x="16" y="88" width={w - 68} height="19" rx="5" fill={isTripped ? '#dc2626' : isClosed ? '#0284c7' : '#475569'} />
                <text x={16 + (w - 68) / 2} y="101" textAnchor="middle" className="fill-white text-[8.5px] font-bold">
                  {isTripped ? 'فصل!' : isClosed ? `${isRcbo ? 'RCBO' : '30mA'}` : 'OFF'}
                </text>
              </g>
              <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'test_trip'); }} className="cursor-pointer">
                <rect x={w - 48} y="88" width="32" height="19" rx="5" fill="#f59e0b" />
                <text x={w - 32} y="101" textAnchor="middle" className="fill-slate-950 text-[9px] font-extrabold">T فحص</text>
              </g>
            </g>
          )}
        </svg>
      );
    }

    case 'voltage_protector': {
      const ok = !isSimRunning || protectorState?.active !== false;
      const vDisplay = isSimRunning ? protectorState?.measuredVoltage ?? 0 : 230;
      const isFault = isSimRunning && (protectorState?.cutoffReason === 'under' || protectorState?.cutoffReason === 'over');
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill={isFault ? '#450a0a' : '#1e293b'} stroke={isFault ? '#ef4444' : '#8b5cf6'} strokeWidth="2" />
          <line x1="45" y1="0" x2="45" y2="28" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="105" y1="0" x2="105" y2="28" stroke="#38bdf8" strokeWidth="2.5" />
          <line x1="45" y1="92" x2="45" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="105" y1="92" x2="105" y2="120" stroke="#38bdf8" strokeWidth="2.5" />
          <rect x="34" y="34" width={w - 68} height="34" rx="5" fill="#090d16" stroke="#475569" />
          <text x={w / 2} y="56" textAnchor="middle" className={`font-mono-tech text-[14px] font-bold ${isFault ? 'fill-red-400' : 'fill-emerald-400'}`}>
            {isSimRunning ? `${vDisplay}V` : '230V'}
          </text>
          <text x={w / 2} y="82" textAnchor="middle" className={`text-[9px] font-bold ${isFault ? 'fill-red-300' : ok ? 'fill-sky-300' : 'fill-slate-400'}`}>
            {isFault ? 'قطع حماية' : 'حماية الفولتية'}
          </text>
        </svg>
      );
    }

    case 'selector_switch': {
      const pos = st.selectorPos ?? 1;
      const targetX = pos === 1 ? 30 : pos === 2 ? 90 : 60;
      const targetY = pos === 0 ? 58 : 82;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill="#1e293b" stroke="#06b6d4" strokeWidth="1.8" />
          <line x1="60" y1="0" x2="60" y2="36" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="30" y1="82" x2="30" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="90" y1="82" x2="90" y2="120" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="60" y1="36" x2={targetX} y2={targetY} stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="26" y="88" width="68" height="19" rx="5" fill="#0891b2" />
              <text x="60" y="101" textAnchor="middle" className="fill-white text-[10px] font-bold">
                وضع ({pos})
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'photocell': {
      const dark = st.isDark !== false;
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill="#1e293b" stroke={dark ? '#f59e0b' : '#38bdf8'} strokeWidth="2" />
          <line x1="35" y1="0" x2="35" y2="36" stroke="#ef4444" strokeWidth="2.5" />
          <line x1="105" y1="0" x2="105" y2="36" stroke="#38bdf8" strokeWidth="2.5" />
          <line x1="70" y1="82" x2="70" y2="120" stroke="#fbbf24" strokeWidth="2.5" />
          <circle cx="70" cy="54" r="16" fill={dark ? '#1e1b4b' : '#fef08a'} stroke={dark ? '#a78bfa' : '#eab308'} strokeWidth="2" />
          <text x="70" y="59" textAnchor="middle" className="fill-white text-[10px] font-bold">{dark ? 'ليل' : 'نهار'}</text>
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="30" y="86" width="80" height="20" rx="5" fill={dark ? '#4f46e5' : '#ca8a04'} />
              <text x="70" y="99" textAnchor="middle" className="fill-white text-[9px] font-bold">
                {dark ? 'مظلم (موصل)' : 'نهار (مفصول)'}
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
          <rect x="10" y="14" width={w - 20} height={h - 28} rx="10" fill="#1e293b" stroke={active ? '#10b981' : '#64748b'} strokeWidth="2" />
          <line x1="35" y1="0" x2="35" y2="34" stroke="#ef4444" strokeWidth="2.5" />
          <line x1="105" y1="0" x2="105" y2="34" stroke="#38bdf8" strokeWidth="2.5" />
          <line x1="70" y1="82" x2="70" y2="120" stroke="#34d399" strokeWidth="2.5" />
          <path d="M 46 62 Q 70 36 94 62" fill="none" stroke={active ? '#34d399' : '#94a3b8'} strokeWidth="2.5" />
          <circle cx="70" cy="64" r="7" fill={active ? '#10b981' : '#475569'} />
          {!compact && (
            <g onPointerDown={stopProp} onClick={(e) => { e.stopPropagation(); onInteractiveAction?.(e, 'toggle'); }} className="cursor-pointer">
              <rect x="26" y="86" width="88" height="20" rx="5" fill={active ? '#059669' : '#334155'} />
              <text x="70" y="99" textAnchor="middle" className="fill-white text-[9px] font-bold">
                {active ? 'حركة نشطة!' : 'تجربة مرور شخص'}
              </text>
            </g>
          )}
        </svg>
      );
    }

    case 'buzzer': {
      const ringing = isSimRunning && Boolean(buzzerState?.ringing);
      const bzColor = component.settings.color || '#f59e0b';
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="12" y="14" width={w - 24} height={h - 28} rx="10" fill={ringing ? '#451a03' : '#1e293b'} stroke={ringing ? bzColor : '#475569'} strokeWidth="2" />
          <line x1="45" y1="0" x2="45" y2="42" stroke="#cbd5e1" strokeWidth="2.5" />
          <line x1="75" y1="78" x2="75" y2="120" stroke="#38bdf8" strokeWidth="2.5" />
          <path d="M 38 72 L 82 72 L 74 44 L 46 44 Z" fill={ringing ? bzColor : '#334155'} stroke={component.settings.color || '#cbd5e1'} strokeWidth="2" />
          {ringing && <circle cx="60" cy="58" r="32" fill="none" stroke={bzColor} strokeWidth="2" className="fault-pulse-ring" />}
          <text x="60" y="98" textAnchor="middle" className={`text-[9px] font-bold ${ringing ? 'fill-amber-300' : 'fill-slate-400'}`}>
            {ringing ? 'يرن الآن!' : 'جرس 230V'}
          </text>
        </svg>
      );
    }

    case 'socket_outlet': {
      const powered = isSimRunning && Boolean(socketState?.powered);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="12" y="14" width={w - 24} height={h - 28} rx="10" fill={powered ? '#064e3b' : '#1e293b'} stroke={powered ? '#10b981' : '#64748b'} strokeWidth="2" />
          <line x1="40" y1="0" x2="40" y2="34" stroke="#ef4444" strokeWidth="2.5" />
          <line x1="90" y1="0" x2="90" y2="34" stroke="#38bdf8" strokeWidth="2.5" />
          <circle cx="65" cy="64" r="22" fill="#0f172a" stroke="#cbd5e1" strokeWidth="2" />
          <circle cx="55" cy="64" r="3.5" fill={powered ? '#34d399' : '#94a3b8'} />
          <circle cx="75" cy="64" r="3.5" fill={powered ? '#34d399' : '#94a3b8'} />
          <text x="65" y="99" textAnchor="middle" className="fill-slate-200 font-mono-tech text-[9px] font-bold">
            {powered ? `230V · ${socketState?.currentAmps.toFixed(1)}A` : `${component.settings.powerWatts ?? 1200}W`}
          </text>
        </svg>
      );
    }

    case 'ind_socket_3ph': {
      const powered = isSimRunning && Boolean(indSocketState?.powered);
      return (
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-full select-none overflow-visible">
          <rect x="12" y="14" width={w - 24} height={h - 28} rx="10" fill={powered ? '#7f1d1d' : '#1e293b'} stroke={powered ? '#ef4444' : '#64748b'} strokeWidth="2" />
          <line x1="35" y1="0" x2="35" y2="32" stroke="#b45309" strokeWidth="2.2" />
          <line x1="68" y1="0" x2="68" y2="32" stroke="#cbd5e1" strokeWidth="2.2" />
          <line x1="101" y1="0" x2="101" y2="32" stroke="#94a3b8" strokeWidth="2.2" />
          <line x1="132" y1="0" x2="132" y2="32" stroke="#38bdf8" strokeWidth="2.2" />
          <circle cx="80" cy="62" r="22" fill="#0f172a" stroke="#ef4444" strokeWidth="2" />
          <text x="80" y="66" textAnchor="middle" className="fill-red-300 font-mono-tech text-[10px] font-bold">3P+N</text>
          <text x="80" y="99" textAnchor="middle" className="fill-slate-200 text-[9px] font-bold">
            {powered ? '400V شغّال' : 'مأخذ صناعي'}
          </text>
        </svg>
      );
    }
  }
};
