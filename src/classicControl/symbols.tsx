import React from 'react';
import { getCatalogItem } from './catalog';
import { CCNode, CCSimResult, CCStandard } from './types';

interface CCSymbolProps {
  node: CCNode;
  standard: CCStandard;
  sim: CCSimResult | null;
  selected?: boolean;
  isDark?: boolean;
}

const LAMP_COLORS: Record<string, { on: string; glow: string; off: string }> = {
  green: { on: '#22c55e', glow: 'rgba(34,197,94,0.75)', off: '#166534' },
  red: { on: '#ef4444', glow: 'rgba(239,68,68,0.75)', off: '#7f1d1d' },
  amber: { on: '#f59e0b', glow: 'rgba(245,158,11,0.75)', off: '#78350f' },
  blue: { on: '#3b82f6', glow: 'rgba(59,130,246,0.75)', off: '#1e3a8a' },
};

export const CCSymbolSvg: React.FC<CCSymbolProps> = ({
  node,
  standard,
  sim,
  selected = false,
  isDark = true,
}) => {
  const item = getCatalogItem(node.type);
  const w = item.width;
  const h = item.height;
  const stroke = isDark ? '#e2e8f0' : '#0f172a';
  const muted = isDark ? '#64748b' : '#94a3b8';
  const liveRed = '#ef4444';
  const liveGreen = '#22c55e';
  const liveAmber = '#f59e0b';
  const liveBlue = '#38bdf8';

  const running = Boolean(sim?.isRunning);
  const tagUpper = node.tag.toUpperCase();
  const isCoilOn = Boolean(running && sim?.energizedCoils[tagUpper]);
  const isNodeOn = Boolean(running && sim?.activeNodes[node.id]);
  const timerRt = running ? sim?.timerStates[tagUpper] : undefined;
  const motorRt = running ? sim?.motorStates[node.id] : undefined;
  const isOverloadTripped = Boolean(
    node.state.tripped || (running && sim?.trippedOverloads[tagUpper])
  );
  const pfHealthy =
    node.type === 'phase_failure'
      ? running
        ? Boolean(sim?.phaseFailureHealthy[tagUpper])
        : node.state.phaseLost === 'none' || !node.state.phaseLost
      : true;

  const isClosed = (def = false) =>
    node.state.closed !== undefined ? node.state.closed : def;

  const contactHighlight = (active: boolean) => (active ? liveGreen : stroke);

  // Subtle selection outline
  const selStroke = selected ? '#06b6d4' : 'transparent';

  return (
    <g>
      {selected && (
        <rect
          x={-4}
          y={-4}
          width={w + 8}
          height={h + 8}
          rx={10}
          fill="rgba(6,182,212,0.08)"
          stroke={selStroke}
          strokeWidth={1.6}
          strokeDasharray="4 3"
        />
      )}

      {/* ===================== SOURCES ===================== */}
      {node.type === 'src_l' && (
        <>
          <rect x={8} y={6} width={40} height={28} rx={7} fill="#dc2626" stroke="#fca5a5" strokeWidth={1.4} />
          <text x={28} y={24} textAnchor="middle" fill="#fff" fontSize={12} fontWeight={800}>
            {standard === 'NEMA' ? 'L1' : 'L'}
          </text>
          <line x1={28} y1={34} x2={28} y2={48} stroke={liveRed} strokeWidth={2.4} />
        </>
      )}

      {node.type === 'src_n' && (
        <>
          <rect x={8} y={6} width={40} height={28} rx={7} fill="#0284c7" stroke="#7dd3fc" strokeWidth={1.4} />
          <text x={28} y={24} textAnchor="middle" fill="#fff" fontSize={12} fontWeight={800}>
            N
          </text>
          <line x1={28} y1={34} x2={28} y2={48} stroke={liveBlue} strokeWidth={2.4} />
        </>
      )}

      {node.type === 'src_pe' && (
        <>
          <rect x={8} y={6} width={40} height={28} rx={7} fill="#059669" stroke="#fde047" strokeWidth={1.4} />
          <text x={28} y={24} textAnchor="middle" fill="#fff" fontSize={11} fontWeight={800}>
            {standard === 'NEMA' ? 'GND' : 'PE'}
          </text>
          <line x1={28} y1={34} x2={28} y2={48} stroke="#10b981" strokeWidth={2.4} strokeDasharray="4 2" />
        </>
      )}

      {node.type === 'src_dc_pos' && (
        <>
          <rect x={6} y={6} width={46} height={28} rx={7} fill="#db2777" stroke="#f9a8d4" strokeWidth={1.4} />
          <text x={29} y={24} textAnchor="middle" fill="#fff" fontSize={10.5} fontWeight={800}>
            +24V
          </text>
          <line x1={29} y1={34} x2={29} y2={48} stroke="#ec4899" strokeWidth={2.4} />
        </>
      )}

      {node.type === 'src_dc_neg' && (
        <>
          <rect x={6} y={6} width={46} height={28} rx={7} fill="#475569" stroke="#cbd5e1" strokeWidth={1.4} />
          <text x={29} y={24} textAnchor="middle" fill="#fff" fontSize={11} fontWeight={800}>
            0V
          </text>
          <line x1={29} y1={34} x2={29} y2={48} stroke="#94a3b8" strokeWidth={2.4} />
        </>
      )}

      {node.type === 'src_3ph' && (
        <>
          <rect
            x={4}
            y={4}
            width={132}
            height={36}
            rx={9}
            fill={isDark ? '#1e293b' : '#f1f5f9'}
            stroke={isDark ? '#475569' : '#94a3b8'}
            strokeWidth={1.5}
          />
          {[
            { x: 20, label: 'L1', c: '#ef4444' },
            { x: 45, label: 'L2', c: '#f59e0b' },
            { x: 70, label: 'L3', c: '#3b82f6' },
            { x: 95, label: 'N', c: '#0ea5e9' },
            { x: 120, label: 'PE', c: '#10b981' },
          ].map((p) => (
            <g key={p.label}>
              <rect x={p.x - 10} y={10} width={20} height={22} rx={5} fill={p.c} />
              <text x={p.x} y={25} textAnchor="middle" fill="#fff" fontSize={9.5} fontWeight={800}>
                {p.label}
              </text>
              <line x1={p.x} y1={32} x2={p.x} y2={52} stroke={p.c} strokeWidth={2.2} />
            </g>
          ))}
        </>
      )}

      {node.type === 'transformer_ac' && (
        <g>
          <line x1={24} y1={4} x2={24} y2={20} stroke={stroke} strokeWidth={2} />
          <line x1={58} y1={4} x2={58} y2={20} stroke={stroke} strokeWidth={2} />
          <line x1={24} y1={62} x2={24} y2={78} stroke={stroke} strokeWidth={2} />
          <line x1={58} y1={62} x2={58} y2={78} stroke={stroke} strokeWidth={2} />
          <circle cx={41} cy={31} r={14} fill="none" stroke={isNodeOn ? liveAmber : stroke} strokeWidth={2} />
          <circle cx={41} cy={51} r={14} fill="none" stroke={isNodeOn ? liveGreen : stroke} strokeWidth={2} />
          <text x={41} y={34} textAnchor="middle" fill={muted} fontSize={7.5} fontWeight={800}>220</text>
          <text x={41} y={54} textAnchor="middle" fill={isNodeOn ? liveGreen : muted} fontSize={7.5} fontWeight={800}>24~</text>
        </g>
      )}

      {node.type === 'power_supply_24v' && (
        <g>
          <line x1={26} y1={4} x2={26} y2={16} stroke={stroke} strokeWidth={2} />
          <line x1={66} y1={4} x2={66} y2={16} stroke={stroke} strokeWidth={2} />
          <line x1={26} y1={68} x2={26} y2={80} stroke="#ec4899" strokeWidth={2} />
          <line x1={66} y1={68} x2={66} y2={80} stroke="#94a3b8" strokeWidth={2} />
          <rect
            x={8}
            y={16}
            width={76}
            height={52}
            rx={8}
            fill={isDark ? '#0f172a' : '#f1f5f9'}
            stroke={isNodeOn ? liveGreen : '#ec4899'}
            strokeWidth={2}
          />
          <line x1={18} y1={60} x2={74} y2={24} stroke={muted} strokeWidth={1.2} strokeDasharray="3 2" />
          <text x={28} y={35} textAnchor="middle" fill={stroke} fontSize={8.5} fontWeight={800}>AC~</text>
          <text x={60} y={56} textAnchor="middle" fill={isNodeOn ? liveGreen : '#f472b6'} fontSize={8.5} fontWeight={800}>24V=</text>
          <circle cx={72} cy={26} r={3.5} fill={isNodeOn ? liveGreen : '#334155'} />
        </g>
      )}

      {node.type === 'terminal_block' && (
        <g>
          <rect
            x={6}
            y={8}
            width={84}
            height={30}
            rx={6}
            fill={isDark ? '#18181b' : '#e2e8f0'}
            stroke={muted}
            strokeWidth={1.6}
          />
          <line x1={16} y1={23} x2={80} y2={23} stroke={liveAmber} strokeWidth={2.4} />
          {[16, 37, 59, 80].map((px) => (
            <circle key={px} cx={px} cy={23} r={4} fill={isDark ? '#09090b' : '#fff'} stroke={stroke} strokeWidth={1.6} />
          ))}
        </g>
      )}

      {node.type === 'battery_dc' && (
        <g>
          <line x1={22} y1={48} x2={22} y2={64} stroke="#ec4899" strokeWidth={2.2} />
          <line x1={46} y1={48} x2={46} y2={64} stroke="#94a3b8" strokeWidth={2.2} />
          <rect x={8} y={14} width={52} height={34} rx={6} fill={isDark ? '#1e293b' : '#f1f5f9'} stroke="#ec4899" strokeWidth={2} />
          <line x1={24} y1={26} x2={24} y2={36} stroke="#f472b6" strokeWidth={2.6} />
          <line x1={19} y1={31} x2={29} y2={31} stroke="#f472b6" strokeWidth={2.6} />
          <line x1={41} y1={31} x2={51} y2={31} stroke="#94a3b8" strokeWidth={2.6} />
          <text x={34} y={11} textAnchor="middle" fill="#f472b6" fontSize={7.5} fontWeight={800}>12/24V</text>
        </g>
      )}

      {/* ===================== CIRCUIT BREAKERS & RCCB ===================== */}
      {(node.type === 'mcb_1p' ||
        node.type === 'mcb_2p' ||
        node.type === 'mcb_3p' ||
        node.type === 'mcb_4p' ||
        node.type === 'mccb_3p' ||
        node.type === 'rccb_2p' ||
        node.type === 'rccb_4p') && (() => {
        const isRccb = node.type === 'rccb_2p' || node.type === 'rccb_4p';
        const isMccb = node.type === 'mccb_3p';
        const closed = !node.state.tripped && isClosed(true);
        const xs =
          node.type === 'mcb_1p'
            ? [29]
            : node.type === 'mcb_2p'
            ? [22, 56]
            : node.type === 'rccb_2p'
            ? [24, 58]
            : node.type === 'mccb_3p'
            ? [22, 54, 86]
            : node.type === 'mcb_3p'
            ? [20, 50, 80]
            : [18, 46, 74, 102];
        const yBottom = isRccb ? 76 : isMccb ? 78 : 72;
        const poleColor = node.state.tripped ? liveRed : closed ? liveGreen : muted;
        return (
          <g>
            {xs.map((px, idx) => (
              <g key={px}>
                <line x1={px} y1={4} x2={px} y2={22} stroke={stroke} strokeWidth={2} />
                <line x1={px} y1={54} x2={px} y2={yBottom} stroke={stroke} strokeWidth={2} />
                {/* IEC x cross or NEMA breaker arc */}
                {standard === 'IEC' ? (
                  <>
                    <line x1={px - 4} y1={18} x2={px + 4} y2={26} stroke={stroke} strokeWidth={1.7} />
                    <line x1={px + 4} y1={18} x2={px - 4} y2={26} stroke={stroke} strokeWidth={1.7} />
                    <line
                      x1={px}
                      y1={54}
                      x2={closed ? px : px - 12}
                      y2={closed ? 22 : 27}
                      stroke={poleColor}
                      strokeWidth={2.4}
                    />
                  </>
                ) : (
                  <path
                    d={
                      closed
                        ? `M ${px} 22 Q ${px + 10} 38 ${px} 54`
                        : `M ${px} 22 L ${px - 10} 30 M ${px} 54 L ${px - 2} 44`
                    }
                    fill="none"
                    stroke={poleColor}
                    strokeWidth={2.3}
                  />
                )}
                {idx === xs.length - 1 && xs.length > 1 && (
                  <>
                    <line
                      x1={xs[0] - 4}
                      y1={38}
                      x2={xs[xs.length - 1] - 4}
                      y2={38}
                      stroke={isRccb ? liveAmber : muted}
                      strokeWidth={1.2}
                      strokeDasharray="3 2"
                    />
                    {isRccb && (
                      <ellipse
                        cx={(xs[0] + xs[xs.length - 1]) / 2}
                        cy={46}
                        rx={(xs[xs.length - 1] - xs[0]) / 2 + 6}
                        ry={5}
                        fill="none"
                        stroke={liveAmber}
                        strokeWidth={1.3}
                      />
                    )}
                  </>
                )}
              </g>
            ))}
            <rect
              x={w / 2 - (isRccb ? 20 : 14)}
              y={56}
              width={isRccb ? 40 : 28}
              height={12}
              rx={3}
              fill={closed ? 'rgba(34,197,94,0.18)' : 'rgba(239,68,68,0.2)'}
              stroke={closed ? liveGreen : liveRed}
              strokeWidth={1}
            />
            <text x={w / 2} y={65} textAnchor="middle" fill={closed ? liveGreen : liveRed} fontSize={7.2} fontWeight={800}>
              {node.state.tripped ? 'LEAK!' : isRccb ? `${node.settings.rcdMa ?? 30}mA` : isMccb ? 'MCCB' : closed ? 'ON' : 'OFF'}
            </text>
          </g>
        );
      })()}

      {node.type === 'spd_arrester' && (
        <g>
          <line x1={36} y1={4} x2={36} y2={18} stroke={liveRed} strokeWidth={2} />
          <line x1={36} y1={58} x2={36} y2={72} stroke="#10b981" strokeWidth={2} />
          <rect x={20} y={18} width={32} height={40} rx={4} fill={isDark ? '#1e293b' : '#f1f5f9'} stroke={liveAmber} strokeWidth={2} />
          <polygon points="39,23 28,39 36,39 33,53 44,36 36,36" fill={liveAmber} />
        </g>
      )}

      {(node.type === 'voltage_relay' || node.type === 'level_relay') && (() => {
        const isVolt = node.type === 'voltage_relay';
        const healthy = isVolt ? !node.state.voltageFault : !node.state.levelFull;
        const p1 = isVolt ? 22 : 20;
        const p2 = isVolt ? 48 : 46;
        const p15 = isVolt ? 80 : 82;
        return (
          <g>
            <line x1={p1} y1={4} x2={p1} y2={14} stroke={stroke} strokeWidth={1.8} />
            <line x1={p2} y1={4} x2={p2} y2={14} stroke={stroke} strokeWidth={1.8} />
            <line x1={p15} y1={4} x2={p15} y2={14} stroke={stroke} strokeWidth={1.8} />
            <line x1={74} y1={68} x2={74} y2={78} stroke={healthy ? liveGreen : stroke} strokeWidth={1.8} />
            <line x1={isVolt ? 92 : 94} y1={68} x2={isVolt ? 92 : 94} y2={78} stroke={!healthy ? liveRed : stroke} strokeWidth={1.8} />
            <rect
              x={6}
              y={14}
              width={w - 12}
              height={54}
              rx={8}
              fill={isDark ? '#0f172a' : '#f8fafc'}
              stroke={healthy ? liveGreen : liveRed}
              strokeWidth={2}
            />
            <text x={40} y={36} textAnchor="middle" fill={stroke} fontSize={9} fontWeight={800}>
              {isVolt ? 'UV / OV' : 'LEVEL'}
            </text>
            <text x={40} y={52} textAnchor="middle" fill={healthy ? liveGreen : liveRed} fontSize={8} fontWeight={800}>
              {healthy ? (isVolt ? '220V OK' : 'NORMAL') : (isVolt ? 'FAULT!' : 'FULL!')}
            </text>
            <text x={82} y={42} textAnchor="middle" fill={healthy ? liveGreen : liveRed} fontSize={7.5} fontWeight={800}>
              {healthy ? '15-18' : '15-16'}
            </text>
          </g>
        );
      })()}

      {/* ===================== SWITCH FUSE ===================== */}
      {node.type === 'switch_fuse' && (() => {
        const closed = !node.state.tripped && isClosed(true);
        return (
          <g>
            <line x1={29} y1={4} x2={29} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={29} y1={54} x2={29} y2={72} stroke={stroke} strokeWidth={2} />
            {standard === 'IEC' ? (
              <rect
                x={21}
                y={22}
                width={16}
                height={32}
                rx={2}
                fill={isDark ? '#1e293b' : '#fff'}
                stroke={closed ? liveAmber : liveRed}
                strokeWidth={2}
              />
            ) : (
              <path
                d="M 29 22 C 20 28, 38 48, 29 54"
                fill="none"
                stroke={closed ? liveAmber : liveRed}
                strokeWidth={2.4}
              />
            )}
            <line
              x1={29}
              y1={22}
              x2={29}
              y2={54}
              stroke={closed ? stroke : liveRed}
              strokeWidth={closed ? 1.8 : 1.5}
              strokeDasharray={closed ? undefined : '3 3'}
            />
          </g>
        );
      })()}

      {/* ===================== THERMAL OVERLOAD ===================== */}
      {node.type === 'overload' && (
        <g>
          {[18, 44, 70].map((px) => (
            <g key={px}>
              <line x1={px} y1={4} x2={px} y2={20} stroke={stroke} strokeWidth={2} />
              <path
                d={`M ${px} 20 L ${px} 28 L ${px - 6} 28 L ${px - 6} 46 L ${px} 46 L ${px} 78`}
                fill="none"
                stroke={isOverloadTripped ? liveRed : liveAmber}
                strokeWidth={2.2}
              />
            </g>
          ))}
          <line x1={12} y1={37} x2={122} y2={37} stroke={muted} strokeWidth={1.1} strokeDasharray="3 2" />
          {/* 95-96 NC */}
          <line x1={98} y1={4} x2={98} y2={24} stroke={stroke} strokeWidth={1.8} />
          <line x1={98} y1={52} x2={98} y2={78} stroke={stroke} strokeWidth={1.8} />
          <line
            x1={98}
            y1={52}
            x2={isOverloadTripped ? 88 : 102}
            y2={isOverloadTripped ? 28 : 22}
            stroke={isOverloadTripped ? liveRed : liveGreen}
            strokeWidth={2.2}
          />
          <text x={98} y={66} textAnchor="middle" fill={muted} fontSize={6.5} fontWeight={700}>
            NC
          </text>
          {/* 97-98 NO */}
          <line x1={122} y1={4} x2={122} y2={24} stroke={stroke} strokeWidth={1.8} />
          <line x1={122} y1={52} x2={122} y2={78} stroke={stroke} strokeWidth={1.8} />
          <line
            x1={122}
            y1={52}
            x2={isOverloadTripped ? 122 : 112}
            y2={isOverloadTripped ? 24 : 28}
            stroke={isOverloadTripped ? liveAmber : stroke}
            strokeWidth={2.2}
          />
          <text x={122} y={66} textAnchor="middle" fill={muted} fontSize={6.5} fontWeight={700}>
            NO
          </text>
          {isOverloadTripped && (
            <rect x={28} y={54} width={34} height={14} rx={4} fill={liveRed} />
          )}
          {isOverloadTripped && (
            <text x={45} y={64} textAnchor="middle" fill="#fff" fontSize={7.5} fontWeight={800}>
              TRIP
            </text>
          )}
        </g>
      )}

      {/* ===================== SAFETY RELAY ===================== */}
      {node.type === 'safety_relay' && (
        <g>
          <rect
            x={4}
            y={12}
            width={88}
            height={54}
            rx={8}
            fill={isDark ? '#1e293b' : '#fef9c3'}
            stroke={isCoilOn ? liveGreen : liveAmber}
            strokeWidth={2}
          />
          <text x={48} y={32} textAnchor="middle" fill={isCoilOn ? liveGreen : liveAmber} fontSize={9} fontWeight={800}>
            SAFETY
          </text>
          <text x={48} y={44} textAnchor="middle" fill={stroke} fontSize={7.5} fontWeight={700}>
            {isCoilOn ? 'OK' : 'SAFE'}
          </text>
          {[20, 52, 78].map((px) => (
            <g key={px}>
              <line x1={px} y1={4} x2={px} y2={12} stroke={stroke} strokeWidth={1.8} />
              <line x1={px} y1={66} x2={px} y2={74} stroke={stroke} strokeWidth={1.8} />
            </g>
          ))}
        </g>
      )}

      {/* ===================== PHASE FAILURE RELAY ===================== */}
      {node.type === 'phase_failure' && (
        <g>
          <rect
            x={6}
            y={12}
            width={112}
            height={56}
            rx={8}
            fill={isDark ? '#172033' : '#f8fafc'}
            stroke={pfHealthy ? liveGreen : liveRed}
            strokeWidth={2}
          />
          {[18, 42, 66].map((px) => (
            <line key={px} x1={px} y1={4} x2={px} y2={12} stroke={stroke} strokeWidth={1.8} />
          ))}
          <line x1={96} y1={4} x2={96} y2={12} stroke={stroke} strokeWidth={1.8} />
          <line x1={96} y1={68} x2={96} y2={76} stroke={stroke} strokeWidth={1.8} />
          <line x1={112} y1={68} x2={112} y2={76} stroke={stroke} strokeWidth={1.8} />
          <text x={42} y={32} textAnchor="middle" fill={stroke} fontSize={9.5} fontWeight={800}>
            3~ PF
          </text>
          <circle cx={42} cy={49} r={7} fill={pfHealthy ? liveGreen : liveRed} />
          <text x={42} y={52} textAnchor="middle" fill="#fff" fontSize={6.5} fontWeight={800}>
            {pfHealthy ? 'OK' : '!'}
          </text>
          <text x={96} y={40} textAnchor="middle" fill={pfHealthy ? liveGreen : liveRed} fontSize={8} fontWeight={800}>
            {pfHealthy ? '15-18' : '15-16'}
          </text>
        </g>
      )}

      {/* ===================== COILS (CONTACTOR / RELAY) ===================== */}
      {(node.type === 'contactor_coil' || node.type === 'relay_coil') && (
        <g>
          <line x1={32} y1={4} x2={32} y2={22} stroke={stroke} strokeWidth={2} />
          <line x1={32} y1={54} x2={32} y2={72} stroke={stroke} strokeWidth={2} />
          {standard === 'IEC' ? (
            <rect
              x={12}
              y={22}
              width={40}
              height={32}
              rx={node.type === 'relay_coil' ? 3 : 5}
              fill={isCoilOn ? 'rgba(34,197,94,0.28)' : isDark ? '#1e293b' : '#ffffff'}
              stroke={isCoilOn ? liveGreen : stroke}
              strokeWidth={isCoilOn ? 2.6 : 2}
            />
          ) : (
            <circle
              cx={32}
              cy={38}
              r={18}
              fill={isCoilOn ? 'rgba(34,197,94,0.28)' : isDark ? '#1e293b' : '#ffffff'}
              stroke={isCoilOn ? liveGreen : stroke}
              strokeWidth={isCoilOn ? 2.6 : 2}
            />
          )}
          {node.type === 'relay_coil' && standard === 'IEC' && (
            <line x1={12} y1={54} x2={52} y2={22} stroke={isCoilOn ? liveGreen : muted} strokeWidth={1.3} />
          )}
          <text
            x={32}
            y={42}
            textAnchor="middle"
            fill={isCoilOn ? liveGreen : stroke}
            fontSize={11}
            fontWeight={800}
          >
            {node.tag}
          </text>
        </g>
      )}

      {/* ===================== 2-POLE / 3-POLE / 4-POLE POWER CONTACTOR ===================== */}
      {(node.type === 'contactor_2p' || node.type === 'contactor_3p' || node.type === 'contactor_4p') && (() => {
        const xs =
          node.type === 'contactor_2p'
            ? [22, 56]
            : node.type === 'contactor_4p'
            ? [18, 46, 74, 102]
            : [20, 50, 80];
        return (
          <g>
            {xs.map((px) => (
              <g key={px}>
                <line x1={px} y1={4} x2={px} y2={22} stroke={stroke} strokeWidth={2} />
                <line x1={px} y1={54} x2={px} y2={72} stroke={stroke} strokeWidth={2} />
                {standard === 'IEC' ? (
                  <line
                    x1={px}
                    y1={54}
                    x2={isCoilOn ? px : px - 12}
                    y2={isCoilOn ? 22 : 28}
                    stroke={contactHighlight(isCoilOn)}
                    strokeWidth={2.5}
                  />
                ) : (
                  <>
                    <line x1={px - 7} y1={28} x2={px + 7} y2={28} stroke={contactHighlight(isCoilOn)} strokeWidth={2.3} />
                    <line x1={px - 7} y1={46} x2={px + 7} y2={46} stroke={contactHighlight(isCoilOn)} strokeWidth={2.3} />
                    {isCoilOn && <line x1={px} y1={28} x2={px} y2={46} stroke={liveGreen} strokeWidth={2.5} />}
                  </>
                )}
              </g>
            ))}
            <line x1={xs[0] - 4} y1={38} x2={xs[xs.length - 1]} y2={38} stroke={isCoilOn ? liveGreen : muted} strokeWidth={1.2} strokeDasharray="3 2" />
          </g>
        );
      })()}

      {node.type === 'ssr_relay' && (
        <g>
          <line x1={22} y1={4} x2={22} y2={16} stroke="#ec4899" strokeWidth={2} />
          <line x1={60} y1={4} x2={60} y2={16} stroke="#94a3b8" strokeWidth={2} />
          <line x1={22} y1={66} x2={22} y2={78} stroke={stroke} strokeWidth={2} />
          <line x1={60} y1={66} x2={60} y2={78} stroke={stroke} strokeWidth={2} />
          <rect
            x={8}
            y={16}
            width={66}
            height={50}
            rx={6}
            fill={isDark ? '#0f172a' : '#f1f5f9'}
            stroke={isNodeOn ? liveGreen : liveAmber}
            strokeWidth={2}
          />
          <text x={41} y={38} textAnchor="middle" fill={isNodeOn ? liveGreen : stroke} fontSize={11} fontWeight={800}>SSR</text>
          <circle cx={41} cy={52} r={4} fill={isNodeOn ? liveGreen : '#334155'} />
        </g>
      )}

      {node.type === 'relay_dpdt' && (
        <g>
          <line x1={18} y1={4} x2={18} y2={20} stroke={stroke} strokeWidth={1.8} />
          <line x1={18} y1={62} x2={18} y2={78} stroke={stroke} strokeWidth={1.8} />
          <rect
            x={6}
            y={20}
            width={24}
            height={42}
            rx={4}
            fill={isCoilOn ? 'rgba(34,197,94,0.28)' : isDark ? '#1e293b' : '#ffffff'}
            stroke={isCoilOn ? liveGreen : stroke}
            strokeWidth={1.8}
          />
          <text x={18} y={44} textAnchor="middle" fill={isCoilOn ? liveGreen : stroke} fontSize={8} fontWeight={800}>{node.tag}</text>
          {[
            { c: 52, nc: 42, no: 62 },
            { c: 90, nc: 80, no: 100 },
          ].map((sw) => (
            <g key={sw.c}>
              <line x1={sw.c} y1={4} x2={sw.c} y2={22} stroke={stroke} strokeWidth={1.8} />
              <line x1={sw.nc} y1={56} x2={sw.nc} y2={78} stroke={stroke} strokeWidth={1.8} />
              <line x1={sw.no} y1={56} x2={sw.no} y2={78} stroke={stroke} strokeWidth={1.8} />
              <line x1={sw.c} y1={22} x2={isCoilOn ? sw.no : sw.nc} y2={56} stroke={isCoilOn ? liveGreen : stroke} strokeWidth={2.2} />
            </g>
          ))}
          <line x1={30} y1={41} x2={88} y2={41} stroke={muted} strokeWidth={1} strokeDasharray="3 2" />
        </g>
      )}

      {/* ===================== IMPULSE / LATCHING RELAY ===================== */}
      {node.type === 'impulse_relay' && (() => {
        const latched = Boolean(running ? sim?.impulseStates[tagUpper] : false);
        return (
          <g>
            <line x1={24} y1={4} x2={24} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={24} y1={56} x2={24} y2={74} stroke={stroke} strokeWidth={2} />
            <rect
              x={8}
              y={22}
              width={32}
              height={34}
              rx={4}
              fill={latched ? 'rgba(34,197,94,0.22)' : isDark ? '#1e293b' : '#ffffff'}
              stroke={latched ? liveGreen : stroke}
              strokeWidth={2}
            />
            <path d="M 14 44 L 20 44 L 20 32 L 28 32 L 28 44 L 34 44" fill="none" stroke={latched ? liveGreen : liveAmber} strokeWidth={1.8} />
            <line x1={52} y1={4} x2={52} y2={24} stroke={stroke} strokeWidth={2} />
            <line x1={52} y1={54} x2={52} y2={74} stroke={stroke} strokeWidth={2} />
            <line
              x1={52}
              y1={54}
              x2={latched ? 52 : 62}
              y2={latched ? 24 : 30}
              stroke={latched ? liveGreen : stroke}
              strokeWidth={2.4}
            />
            <line x1={40} y1={39} x2={56} y2={39} stroke={muted} strokeWidth={1.1} strokeDasharray="3 2" />
          </g>
        );
      })()}

      {/* ===================== CHANGEOVER AUX CONTACT (11-12-14) ===================== */}
      {node.type === 'aux_changeover' && (
        <g>
          <line x1={33} y1={4} x2={33} y2={22} stroke={stroke} strokeWidth={2} />
          <line x1={18} y1={54} x2={18} y2={72} stroke={stroke} strokeWidth={2} />
          <line x1={48} y1={54} x2={48} y2={72} stroke={stroke} strokeWidth={2} />
          <line
            x1={33}
            y1={22}
            x2={isCoilOn ? 48 : 18}
            y2={54}
            stroke={isCoilOn ? liveGreen : stroke}
            strokeWidth={2.5}
          />
          <text x={18} y={66} textAnchor="middle" fill={isCoilOn ? muted : liveGreen} fontSize={6.5} fontWeight={800}>12</text>
          <text x={48} y={66} textAnchor="middle" fill={isCoilOn ? liveGreen : muted} fontSize={6.5} fontWeight={800}>14</text>
        </g>
      )}

      {/* ===================== AUX & TIMED CONTACTS ===================== */}
      {(node.type === 'aux_no' || node.type === 'timed_no') && (() => {
        const closed =
          node.type === 'timed_no'
            ? Boolean(timerRt?.outputActive)
            : isCoilOn;
        return (
          <g>
            <line x1={29} y1={4} x2={29} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={29} y1={52} x2={29} y2={70} stroke={stroke} strokeWidth={2} />
            {standard === 'IEC' ? (
              <line
                x1={29}
                y1={52}
                x2={closed ? 29 : 16}
                y2={closed ? 22 : 27}
                stroke={contactHighlight(closed)}
                strokeWidth={2.4}
              />
            ) : (
              <>
                <line x1={18} y1={28} x2={40} y2={28} stroke={contactHighlight(closed)} strokeWidth={2.2} />
                <line x1={18} y1={46} x2={40} y2={46} stroke={contactHighlight(closed)} strokeWidth={2.2} />
                {closed && <line x1={29} y1={28} x2={29} y2={46} stroke={liveGreen} strokeWidth={2.4} />}
              </>
            )}
            {node.type === 'timed_no' && (
              <path d="M 10 38 A 7 7 0 0 1 19 32" fill="none" stroke={liveAmber} strokeWidth={1.8} />
            )}
          </g>
        );
      })()}

      {(node.type === 'aux_nc' || node.type === 'timed_nc') && (() => {
        const open =
          node.type === 'timed_nc'
            ? Boolean(timerRt?.outputActive)
            : isCoilOn;
        const c = open ? liveRed : liveGreen;
        return (
          <g>
            <line x1={29} y1={4} x2={29} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={29} y1={52} x2={29} y2={70} stroke={stroke} strokeWidth={2} />
            {standard === 'IEC' ? (
              <>
                <line x1={29} y1={22} x2={36} y2={22} stroke={c} strokeWidth={2} />
                <line
                  x1={29}
                  y1={52}
                  x2={open ? 44 : 33}
                  y2={open ? 28 : 20}
                  stroke={c}
                  strokeWidth={2.4}
                />
              </>
            ) : (
              <>
                <line x1={18} y1={28} x2={40} y2={28} stroke={c} strokeWidth={2.2} />
                <line x1={18} y1={46} x2={40} y2={46} stroke={c} strokeWidth={2.2} />
                <line x1={19} y1={48} x2={39} y2={26} stroke={c} strokeWidth={2.1} />
              </>
            )}
            {node.type === 'timed_nc' && (
              <path d="M 10 38 A 7 7 0 0 1 19 32" fill="none" stroke={liveAmber} strokeWidth={1.8} />
            )}
          </g>
        );
      })()}

      {/* ===================== PUSH BUTTONS & SWITCHES ===================== */}
      {node.type === 'pb_no' && (() => {
        const pressed = Boolean(node.state.pressed || node.state.held);
        return (
          <g>
            <line x1={30} y1={4} x2={30} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={30} y1={52} x2={30} y2={70} stroke={stroke} strokeWidth={2} />
            <line
              x1={30}
              y1={52}
              x2={pressed ? 30 : 18}
              y2={pressed ? 22 : 27}
              stroke={pressed ? liveGreen : stroke}
              strokeWidth={2.6}
            />
            <line x1={6} y1={37} x2={pressed ? 30 : 23} y2={37} stroke={liveGreen} strokeWidth={1.8} strokeDasharray="3 2" />
            <rect x={2} y={28} width={6} height={18} rx={2} fill={liveGreen} />
          </g>
        );
      })()}

      {node.type === 'pb_nc' && (() => {
        const pressed = Boolean(node.state.pressed || node.state.held);
        return (
          <g>
            <line x1={30} y1={4} x2={30} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={30} y1={52} x2={30} y2={70} stroke={stroke} strokeWidth={2} />
            <line
              x1={30}
              y1={52}
              x2={pressed ? 44 : 33}
              y2={pressed ? 28 : 20}
              stroke={pressed ? liveRed : liveGreen}
              strokeWidth={2.6}
            />
            <line x1={6} y1={37} x2={pressed ? 38 : 31} y2={37} stroke={liveRed} strokeWidth={1.8} strokeDasharray="3 2" />
            <rect x={2} y={28} width={6} height={18} rx={2} fill={liveRed} />
          </g>
        );
      })()}

      {node.type === 'pb_double' && (() => {
        const pressed = Boolean(node.state.pressed || node.state.held);
        return (
          <g>
            {/* NC left */}
            <line x1={22} y1={4} x2={22} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={22} y1={52} x2={22} y2={70} stroke={stroke} strokeWidth={2} />
            <line x1={22} y1={52} x2={pressed ? 34 : 25} y2={pressed ? 28 : 20} stroke={pressed ? liveRed : liveGreen} strokeWidth={2.3} />
            {/* NO right */}
            <line x1={60} y1={4} x2={60} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={60} y1={52} x2={60} y2={70} stroke={stroke} strokeWidth={2} />
            <line x1={60} y1={52} x2={pressed ? 60 : 48} y2={pressed ? 22 : 28} stroke={pressed ? liveGreen : stroke} strokeWidth={2.3} />
            <line x1={8} y1={37} x2={56} y2={37} stroke={liveAmber} strokeWidth={1.6} strokeDasharray="3 2" />
            <rect x={4} y={29} width={6} height={16} rx={2} fill={liveAmber} />
          </g>
        );
      })()}

      {node.type === 'selector_2' && (() => {
        const on = (node.state.pos ?? 0) === 1;
        return (
          <g>
            <line x1={31} y1={4} x2={31} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={31} y1={52} x2={31} y2={70} stroke={stroke} strokeWidth={2} />
            <line x1={31} y1={52} x2={on ? 31 : 17} y2={on ? 22 : 28} stroke={on ? liveGreen : stroke} strokeWidth={2.5} />
            <circle cx={12} cy={37} r={7} fill={isDark ? '#0f172a' : '#e2e8f0'} stroke={on ? liveGreen : muted} strokeWidth={1.6} />
            <line
              x1={12}
              y1={37}
              x2={on ? 17 : 7}
              y2={on ? 32 : 32}
              stroke={on ? liveGreen : muted}
              strokeWidth={2}
            />
          </g>
        );
      })()}

      {node.type === 'selector_3' && (() => {
        const pos = node.state.pos ?? 1; // 0 = M(left), 1 = 0(off), 2 = A(right)
        return (
          <g>
            <line x1={42} y1={4} x2={42} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={22} y1={52} x2={22} y2={70} stroke={stroke} strokeWidth={2} />
            <line x1={62} y1={52} x2={62} y2={70} stroke={stroke} strokeWidth={2} />
            <line
              x1={42}
              y1={22}
              x2={pos === 0 ? 22 : pos === 2 ? 62 : 42}
              y2={pos === 1 ? 46 : 52}
              stroke={pos === 1 ? muted : liveGreen}
              strokeWidth={2.6}
            />
            <text x={22} y={64} textAnchor="middle" fill={pos === 0 ? liveGreen : muted} fontSize={7.5} fontWeight={800}>M</text>
            <text x={42} y={64} textAnchor="middle" fill={pos === 1 ? liveAmber : muted} fontSize={7.5} fontWeight={800}>0</text>
            <text x={62} y={64} textAnchor="middle" fill={pos === 2 ? liveBlue : muted} fontSize={7.5} fontWeight={800}>A</text>
          </g>
        );
      })()}

      {node.type === 'toggle_spdt' && (() => {
        const pos = node.state.pos ?? 0;
        return (
          <g>
            <line x1={33} y1={4} x2={33} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={18} y1={52} x2={18} y2={70} stroke={stroke} strokeWidth={2} />
            <line x1={48} y1={52} x2={48} y2={70} stroke={stroke} strokeWidth={2} />
            <line
              x1={33}
              y1={22}
              x2={pos === 0 ? 18 : 48}
              y2={52}
              stroke={pos === 0 ? liveGreen : liveAmber}
              strokeWidth={2.6}
            />
            <circle cx={33} cy={22} r={3.2} fill={stroke} />
            <text x={18} y={65} textAnchor="middle" fill={pos === 0 ? liveGreen : muted} fontSize={7} fontWeight={800}>A</text>
            <text x={48} y={65} textAnchor="middle" fill={pos === 1 ? liveAmber : muted} fontSize={7} fontWeight={800}>B</text>
          </g>
        );
      })()}

      {node.type === 'pb_illuminated' && (() => {
        const pressed = Boolean(node.state.pressed || node.state.held);
        return (
          <g>
            <line x1={24} y1={4} x2={24} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={24} y1={54} x2={24} y2={72} stroke={stroke} strokeWidth={2} />
            <line x1={24} y1={54} x2={pressed ? 24 : 12} y2={pressed ? 22 : 28} stroke={pressed ? liveGreen : stroke} strokeWidth={2.4} />
            <line x1={58} y1={4} x2={58} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={58} y1={54} x2={58} y2={72} stroke={stroke} strokeWidth={2} />
            <circle cx={58} cy={38} r={14} fill={isNodeOn ? liveGreen : isDark ? '#1e293b' : '#e2e8f0'} stroke={isNodeOn ? '#fff' : '#166534'} strokeWidth={1.8} />
            <line x1={49} y1={29} x2={67} y2={47} stroke={isNodeOn ? '#0f172a' : stroke} strokeWidth={1.6} />
            <line x1={67} y1={29} x2={49} y2={47} stroke={isNodeOn ? '#0f172a' : stroke} strokeWidth={1.6} />
          </g>
        );
      })()}

      {node.type === 'selector_key' && (() => {
        const on = (node.state.pos ?? 0) === 1;
        return (
          <g>
            <line x1={33} y1={4} x2={33} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={33} y1={52} x2={33} y2={70} stroke={stroke} strokeWidth={2} />
            <line x1={33} y1={52} x2={on ? 33 : 20} y2={on ? 22 : 28} stroke={on ? liveGreen : stroke} strokeWidth={2.4} />
            <circle cx={12} cy={34} r={6} fill="none" stroke={on ? liveGreen : liveAmber} strokeWidth={1.8} />
            <line x1={12} y1={40} x2={12} y2={50} stroke={on ? liveGreen : liveAmber} strokeWidth={1.8} />
            <line x1={12} y1={47} x2={16} y2={47} stroke={on ? liveGreen : liveAmber} strokeWidth={1.8} />
          </g>
        );
      })()}

      {node.type === 'foot_switch' && (() => {
        const pressed = Boolean(node.state.pressed || node.state.held);
        return (
          <g>
            <line x1={34} y1={4} x2={34} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={34} y1={52} x2={34} y2={70} stroke={stroke} strokeWidth={2} />
            <line x1={34} y1={52} x2={pressed ? 34 : 21} y2={pressed ? 22 : 28} stroke={pressed ? liveGreen : stroke} strokeWidth={2.4} />
            <path d="M 6 44 L 18 32 L 18 44 Z" fill={pressed ? liveGreen : liveAmber} />
          </g>
        );
      })()}

      {node.type === 'cam_changeover' && (() => {
        const pos = node.state.pos ?? 1;
        return (
          <g>
            <line x1={43} y1={4} x2={43} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={20} y1={54} x2={20} y2={72} stroke={stroke} strokeWidth={2} />
            <line x1={66} y1={54} x2={66} y2={72} stroke={stroke} strokeWidth={2} />
            <line x1={43} y1={22} x2={pos === 0 ? 20 : pos === 2 ? 66 : 43} y2={pos === 1 ? 46 : 54} stroke={pos === 1 ? muted : liveGreen} strokeWidth={2.6} />
            <text x={20} y={66} textAnchor="middle" fill={pos === 0 ? liveGreen : muted} fontSize={7.5} fontWeight={800}>1</text>
            <text x={43} y={66} textAnchor="middle" fill={pos === 1 ? liveAmber : muted} fontSize={7.5} fontWeight={800}>0</text>
            <text x={66} y={66} textAnchor="middle" fill={pos === 2 ? liveBlue : muted} fontSize={7.5} fontWeight={800}>2</text>
          </g>
        );
      })()}

      {node.type === 'estop' && (() => {
        const latched = Boolean(node.state.latched);
        return (
          <g>
            <line x1={32} y1={4} x2={32} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={32} y1={52} x2={32} y2={70} stroke={stroke} strokeWidth={2} />
            <line
              x1={32}
              y1={52}
              x2={latched ? 46 : 34}
              y2={latched ? 29 : 21}
              stroke={latched ? liveRed : liveGreen}
              strokeWidth={2.5}
            />
            <line x1={12} y1={37} x2={latched ? 40 : 32} y2={37} stroke={liveRed} strokeWidth={1.8} strokeDasharray="3 2" />
            <path d="M 12 24 A 9 13 0 0 0 12 50 Z" fill={latched ? '#b91c1c' : '#ef4444'} stroke="#fecaca" strokeWidth={1.2} />
          </g>
        );
      })()}

      {/* ===================== SENSORS ===================== */}
      {(node.type === 'limit_switch' || node.type === 'float_switch') && (() => {
        const trig = Boolean(node.state.triggered);
        return (
          <g>
            <line x1={w / 2} y1={4} x2={w / 2} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={18} y1={52} x2={18} y2={70} stroke={stroke} strokeWidth={1.8} />
            <line x1={w - 18} y1={52} x2={w - 18} y2={70} stroke={stroke} strokeWidth={1.8} />
            <line
              x1={w / 2}
              y1={22}
              x2={trig ? w - 18 : 18}
              y2={52}
              stroke={trig ? liveAmber : liveGreen}
              strokeWidth={2.4}
            />
            {node.type === 'float_switch' ? (
              <circle cx={10} cy={trig ? 26 : 44} r={6} fill={liveBlue} stroke="#fff" strokeWidth={1} />
            ) : (
              <polygon points="4,30 14,37 4,44" fill={trig ? liveAmber : muted} />
            )}
          </g>
        );
      })()}

      {(node.type === 'pressure_switch' ||
        node.type === 'thermostat' ||
        node.type === 'flow_switch') && (() => {
        const trig = Boolean(node.state.triggered);
        const iconLabel =
          node.type === 'pressure_switch' ? 'P' : node.type === 'thermostat' ? 'T°' : 'FL';
        return (
          <g>
            <line x1={32} y1={4} x2={32} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={32} y1={52} x2={32} y2={70} stroke={stroke} strokeWidth={2} />
            <line
              x1={32}
              y1={52}
              x2={trig ? 32 : 18}
              y2={trig ? 22 : 28}
              stroke={trig ? liveGreen : stroke}
              strokeWidth={2.4}
            />
            <rect
              x={2}
              y={27}
              width={17}
              height={19}
              rx={4}
              fill={trig ? liveAmber : isDark ? '#1e293b' : '#e2e8f0'}
              stroke={trig ? '#fff' : muted}
              strokeWidth={1.2}
            />
            <text x={10.5} y={40} textAnchor="middle" fill={trig ? '#0f172a' : stroke} fontSize={8} fontWeight={800}>
              {iconLabel}
            </text>
          </g>
        );
      })()}

      {(node.type === 'proximity_no' ||
        node.type === 'proximity_nc' ||
        node.type === 'capacitive_sensor' ||
        node.type === 'photo_sensor' ||
        node.type === 'motion_pir') && (() => {
        const trig = Boolean(node.state.triggered);
        const isPhoto = node.type === 'photo_sensor';
        const isPir = node.type === 'motion_pir';
        const isCap = node.type === 'capacitive_sensor';
        const isNc = node.type === 'proximity_nc';
        const x1 = 20;
        const x2 = isPhoto || isPir ? 54 : 52;
        const xo = isPhoto || isPir ? 37 : 36;
        return (
          <g>
            <line x1={x1} y1={4} x2={x1} y2={18} stroke={isPhoto || isPir ? liveRed : '#ec4899'} strokeWidth={2} />
            <line x1={x2} y1={4} x2={x2} y2={18} stroke={liveBlue} strokeWidth={2} />
            <line x1={xo} y1={60} x2={xo} y2={74} stroke={isNodeOn ? liveGreen : liveAmber} strokeWidth={2} />
            <polygon
              points={`36,12 64,39 36,62 8,39`}
              fill={trig ? 'rgba(245,158,11,0.2)' : isDark ? '#0f172a' : '#f1f5f9'}
              stroke={isNodeOn ? liveGreen : trig ? liveAmber : stroke}
              strokeWidth={1.9}
            />
            {isPhoto ? (
              <g>
                <circle cx={36} cy={38} r={6} fill={trig ? liveAmber : muted} />
                <line x1={26} y1={28} x2={31} y2={33} stroke={liveAmber} strokeWidth={1.4} />
                <line x1={46} y1={28} x2={41} y2={33} stroke={liveAmber} strokeWidth={1.4} />
              </g>
            ) : isPir ? (
              <text x={36} y={42} textAnchor="middle" fill={isNodeOn ? liveGreen : liveAmber} fontSize={8.5} fontWeight={800}>PIR</text>
            ) : isCap ? (
              <text x={36} y={42} textAnchor="middle" fill={isNodeOn ? liveGreen : stroke} fontSize={8.5} fontWeight={800}>CAP</text>
            ) : (
              <text x={36} y={42} textAnchor="middle" fill={isNodeOn ? liveGreen : stroke} fontSize={8.5} fontWeight={800}>
                {isNc ? 'NC' : 'NO'}
              </text>
            )}
          </g>
        );
      })()}

      {node.type === 'reed_switch' && (() => {
        const trig = Boolean(node.state.triggered);
        return (
          <g>
            <line x1={33} y1={4} x2={33} y2={22} stroke={stroke} strokeWidth={2} />
            <line x1={33} y1={52} x2={33} y2={70} stroke={stroke} strokeWidth={2} />
            <ellipse cx={33} cy={37} rx={13} ry={17} fill="none" stroke={trig ? liveGreen : muted} strokeWidth={1.6} />
            <line x1={33} y1={52} x2={trig ? 33 : 24} y2={trig ? 22 : 28} stroke={trig ? liveGreen : stroke} strokeWidth={2.2} />
          </g>
        );
      })()}

      {(node.type === 'time_switch_24h' || node.type === 'temp_controller') && (() => {
        const trig = Boolean(node.state.triggered);
        const isTemp = node.type === 'temp_controller';
        return (
          <g>
            <line x1={isTemp ? 20 : 22} y1={4} x2={isTemp ? 20 : 22} y2={14} stroke={liveRed} strokeWidth={1.8} />
            <line x1={isTemp ? 46 : 48} y1={4} x2={isTemp ? 46 : 48} y2={14} stroke={liveBlue} strokeWidth={1.8} />
            <line x1={isTemp ? 78 : 76} y1={4} x2={isTemp ? 78 : 76} y2={14} stroke={stroke} strokeWidth={1.8} />
            <line x1={isTemp ? 78 : 76} y1={68} x2={isTemp ? 78 : 76} y2={78} stroke={isNodeOn ? liveGreen : stroke} strokeWidth={1.8} />
            <rect x={6} y={14} width={w - 12} height={54} rx={8} fill={isDark ? '#0f172a' : '#f8fafc'} stroke={isNodeOn ? liveGreen : isTemp ? liveRed : liveAmber} strokeWidth={2} />
            <text x={38} y={35} textAnchor="middle" fill={stroke} fontSize={8.5} fontWeight={800}>
              {isTemp ? 'PID °C' : '24H'}
            </text>
            <text x={38} y={53} textAnchor="middle" fill={trig ? liveGreen : muted} fontSize={8.5} fontWeight={800} fontFamily="monospace">
              {isTemp ? `${node.settings.tempSetC ?? 60}°C` : trig ? 'ON' : 'OFF'}
            </text>
          </g>
        );
      })()}

      {/* ===================== LAMPS / BUZZER ===================== */}
      {(node.type === 'lamp' || node.type === 'flashing_lamp') && (() => {
        const palette = LAMP_COLORS[node.settings.lampColor || (node.type === 'flashing_lamp' ? 'amber' : 'green')];
        const isFlashing = node.type === 'flashing_lamp' && isNodeOn;
        return (
          <g>
            <line x1={w / 2} y1={4} x2={w / 2} y2={18} stroke={stroke} strokeWidth={2} />
            <line x1={w / 2} y1={54} x2={w / 2} y2={68} stroke={stroke} strokeWidth={2} />
            {isNodeOn && (
              <circle
                cx={w / 2}
                cy={36}
                r={24}
                fill={palette.glow}
                className={isFlashing ? 'animate-ping' : 'animate-pulse'}
                opacity={0.45}
              />
            )}
            <circle
              cx={w / 2}
              cy={36}
              r={18}
              fill={isNodeOn ? palette.on : isDark ? '#1e293b' : '#e2e8f0'}
              stroke={isNodeOn ? '#fff' : palette.off}
              strokeWidth={2}
            />
            <line x1={w / 2 - 12} y1={24} x2={w / 2 + 12} y2={48} stroke={isNodeOn ? '#0f172a' : stroke} strokeWidth={1.8} />
            <line x1={w / 2 + 12} y1={24} x2={w / 2 - 12} y2={48} stroke={isNodeOn ? '#0f172a' : stroke} strokeWidth={1.8} />
          </g>
        );
      })()}

      {node.type === 'buzzer' && (
        <g>
          <line x1={30} y1={4} x2={30} y2={18} stroke={stroke} strokeWidth={2} />
          <line x1={30} y1={54} x2={30} y2={68} stroke={stroke} strokeWidth={2} />
          <path
            d="M 16 26 L 30 26 L 44 17 L 44 55 L 30 46 L 16 46 Z"
            fill={isNodeOn ? liveAmber : isDark ? '#1e293b' : '#e2e8f0'}
            stroke={isNodeOn ? '#fff' : stroke}
            strokeWidth={2}
          />
          {isNodeOn && (
            <>
              <path d="M 48 27 Q 54 36 48 45" fill="none" stroke={liveRed} strokeWidth={2} className="animate-pulse" />
              <path d="M 52 21 Q 60 36 52 51" fill="none" stroke={liveAmber} strokeWidth={1.8} className="animate-ping" />
            </>
          )}
        </g>
      )}

      {/* ===================== MOTORS ===================== */}
      {node.type === 'motor_1ph' && (
        <g>
          <line x1={24} y1={4} x2={24} y2={22} stroke={stroke} strokeWidth={2} />
          <line x1={54} y1={4} x2={54} y2={22} stroke={stroke} strokeWidth={2} />
          <line x1={39} y1={68} x2={39} y2={78} stroke="#10b981" strokeWidth={2} strokeDasharray="3 2" />
          <circle
            cx={39}
            cy={43}
            r={25}
            fill={motorRt?.running ? 'rgba(34,197,94,0.22)' : isDark ? '#1e293b' : '#f1f5f9'}
            stroke={motorRt?.running ? liveGreen : stroke}
            strokeWidth={2.4}
          />
          {motorRt?.running && (
            <circle
              cx={39}
              cy={43}
              r={20}
              fill="none"
              stroke={liveGreen}
              strokeWidth={1.8}
              strokeDasharray="6 6"
              className="animate-spin origin-[39px_43px]"
            />
          )}
          <text x={39} y={44} textAnchor="middle" fill={motorRt?.running ? liveGreen : stroke} fontSize={12} fontWeight={800}>
            M
          </text>
          <text x={39} y={55} textAnchor="middle" fill={muted} fontSize={8} fontWeight={700}>
            1~
          </text>
        </g>
      )}

      {node.type === 'motor_3ph' && (() => {
        const runningM = Boolean(motorRt?.running);
        const dir = motorRt?.direction ?? 'STOP';
        const wind = motorRt?.winding ?? 'DOL';
        return (
          <g>
            {[24, 56, 88].map((px) => (
              <g key={px}>
                <line x1={px} y1={4} x2={px} y2={22} stroke={stroke} strokeWidth={2} />
                <line x1={px} y1={70} x2={px} y2={88} stroke={stroke} strokeWidth={2} />
              </g>
            ))}
            <line x1={88} y1={46} x2={108} y2={46} stroke="#10b981" strokeWidth={2} strokeDasharray="3 2" />
            <circle
              cx={56}
              cy={46}
              r={31}
              fill={
                motorRt?.phaseFault
                  ? 'rgba(239,68,68,0.22)'
                  : runningM
                  ? 'rgba(34,197,94,0.2)'
                  : isDark
                  ? '#1e293b'
                  : '#f1f5f9'
              }
              stroke={motorRt?.phaseFault ? liveRed : runningM ? liveGreen : stroke}
              strokeWidth={2.5}
            />
            {runningM && (
              <g
                style={{
                  transformOrigin: '56px 46px',
                  animation: `${dir === 'CCW' ? 'spin-ccw' : 'spin'} 1.1s linear infinite`,
                }}
              >
                <circle
                  cx={56}
                  cy={46}
                  r={25}
                  fill="none"
                  stroke={dir === 'CCW' ? liveBlue : liveGreen}
                  strokeWidth={2}
                  strokeDasharray="8 6"
                />
              </g>
            )}
            <text x={56} y={44} textAnchor="middle" fill={runningM ? liveGreen : stroke} fontSize={14} fontWeight={800}>
              M
            </text>
            <text x={56} y={56} textAnchor="middle" fill={muted} fontSize={8.5} fontWeight={700}>
              3~ {runningM ? (wind === 'STAR' ? '★' : wind === 'DELTA' ? '△' : '') : ''}
            </text>
            {runningM && (
              <rect x={30} y={62} width={52} height={14} rx={5} fill={dir === 'CCW' ? liveBlue : liveGreen} />
            )}
            {runningM && (
              <text x={56} y={72} textAnchor="middle" fill="#fff" fontSize={7.5} fontWeight={800}>
                {dir === 'CCW' ? '⟲ يسار' : '⟳ يمين'}
              </text>
            )}
          </g>
        );
      })()}

      {/* ===================== SOFT STARTER / VFD ===================== */}
      {(node.type === 'soft_starter' || node.type === 'vfd') && (
        <g>
          {[20, 46, 72].map((px) => (
            <g key={px}>
              <line x1={px} y1={4} x2={px} y2={16} stroke={stroke} strokeWidth={2} />
              <line x1={px} y1={h - 16} x2={px} y2={h - 4} stroke={stroke} strokeWidth={2} />
            </g>
          ))}
          <line x1={node.type === 'vfd' ? 98 : 96} y1={4} x2={node.type === 'vfd' ? 98 : 96} y2={16} stroke={liveAmber} strokeWidth={1.8} />
          <rect
            x={8}
            y={16}
            width={w - 16}
            height={h - 32}
            rx={8}
            fill={isDark ? '#0f172a' : '#f8fafc'}
            stroke={isNodeOn ? liveGreen : node.type === 'vfd' ? liveBlue : liveAmber}
            strokeWidth={2}
          />
          <rect x={16} y={24} width={w - 32} height={22} rx={4} fill="#020617" />
          <text
            x={w / 2}
            y={39}
            textAnchor="middle"
            fill={isNodeOn ? '#4ade80' : '#64748b'}
            fontSize={10.5}
            fontWeight={800}
            fontFamily="monospace"
          >
            {node.type === 'vfd'
              ? isNodeOn
                ? `${node.settings.vfdHz ?? 50} Hz`
                : '0.0 Hz'
              : isNodeOn
              ? 'RAMP OK'
              : 'READY'}
          </text>
          <text x={w / 2} y={60} textAnchor="middle" fill={muted} fontSize={8} fontWeight={800}>
            {node.type === 'vfd' ? 'VFD INVERTER' : 'SOFT STARTER'}
          </text>
        </g>
      )}

      {/* ===================== SOLENOID VALVE / HEATER / METERS ===================== */}
      {node.type === 'solenoid_valve' && (
        <g>
          <line x1={34} y1={4} x2={34} y2={18} stroke={stroke} strokeWidth={2} />
          <line x1={34} y1={56} x2={34} y2={74} stroke={stroke} strokeWidth={2} />
          <rect
            x={14}
            y={18}
            width={40}
            height={28}
            rx={4}
            fill={isNodeOn ? 'rgba(56,189,248,0.28)' : isDark ? '#1e293b' : '#ffffff'}
            stroke={isNodeOn ? liveBlue : stroke}
            strokeWidth={2}
          />
          <line x1={14} y1={46} x2={54} y2={18} stroke={isNodeOn ? liveBlue : muted} strokeWidth={1.5} />
          <polygon points="18,52 34,58 18,64" fill={isNodeOn ? liveBlue : muted} />
          <polygon points="50,52 34,58 50,64" fill={isNodeOn ? liveBlue : muted} />
        </g>
      )}

      {node.type === 'heater_element' && (
        <g>
          <line x1={32} y1={4} x2={32} y2={18} stroke={stroke} strokeWidth={2} />
          <line x1={32} y1={58} x2={32} y2={72} stroke={stroke} strokeWidth={2} />
          <rect
            x={14}
            y={18}
            width={36}
            height={40}
            rx={4}
            fill={isNodeOn ? 'rgba(239,68,68,0.26)' : isDark ? '#1e293b' : '#f1f5f9'}
            stroke={isNodeOn ? liveRed : liveAmber}
            strokeWidth={2}
          />
          <path
            d="M 22 24 L 42 24 M 22 33 L 42 33 M 22 42 L 42 42 M 22 51 L 42 51"
            stroke={isNodeOn ? liveRed : liveAmber}
            strokeWidth={2}
          />
        </g>
      )}

      {(node.type === 'voltmeter' || node.type === 'ammeter') && (() => {
        const reading = running ? sim?.meterReadings[node.id] : undefined;
        const isVolt = node.type === 'voltmeter';
        return (
          <g>
            <line x1={34} y1={4} x2={34} y2={16} stroke={stroke} strokeWidth={2} />
            <line x1={34} y1={60} x2={34} y2={72} stroke={stroke} strokeWidth={2} />
            <circle
              cx={34}
              cy={38}
              r={22}
              fill={isDark ? '#0b0f19' : '#f8fafc'}
              stroke={isNodeOn ? (isVolt ? liveGreen : liveAmber) : stroke}
              strokeWidth={2.2}
            />
            <text
              x={34}
              y={reading ? 35 : 42}
              textAnchor="middle"
              fill={isVolt ? liveBlue : liveAmber}
              fontSize={reading ? 9.5 : 13}
              fontWeight={800}
            >
              {isVolt ? 'V' : 'A'}
            </text>
            {reading && (
              <text
                x={34}
                y={47}
                textAnchor="middle"
                fill={isNodeOn ? '#4ade80' : muted}
                fontSize={8}
                fontWeight={800}
                fontFamily="monospace"
              >
                {reading}
              </text>
            )}
          </g>
        );
      })()}

      {node.type === 'motor_dc' && (() => {
        const dir = motorRt?.direction ?? 'STOP';
        return (
          <g>
            <line x1={26} y1={4} x2={26} y2={22} stroke="#ec4899" strokeWidth={2} />
            <line x1={52} y1={4} x2={52} y2={22} stroke="#94a3b8" strokeWidth={2} />
            <circle cx={39} cy={46} r={24} fill={motorRt?.running ? 'rgba(34,197,94,0.22)' : isDark ? '#1e293b' : '#f1f5f9'} stroke={motorRt?.running ? liveGreen : stroke} strokeWidth={2.4} />
            <text x={39} y={46} textAnchor="middle" fill={motorRt?.running ? liveGreen : stroke} fontSize={12} fontWeight={800}>M</text>
            <text x={39} y={58} textAnchor="middle" fill={muted} fontSize={7.5} fontWeight={800}>{dir === 'CW' ? 'DC ⟳' : dir === 'CCW' ? 'DC ⟲' : 'DC ='}</text>
          </g>
        );
      })()}

      {node.type === 'actuator_valve' && (() => {
        const reading = running ? sim?.meterReadings[node.id] : 'ACT';
        return (
          <g>
            <line x1={22} y1={4} x2={22} y2={16} stroke={liveGreen} strokeWidth={2} />
            <line x1={70} y1={4} x2={70} y2={16} stroke={liveAmber} strokeWidth={2} />
            <line x1={46} y1={66} x2={46} y2={78} stroke={liveBlue} strokeWidth={2} />
            <rect x={8} y={16} width={76} height={50} rx={8} fill={isDark ? '#0f172a' : '#f1f5f9'} stroke={isNodeOn ? liveGreen : liveAmber} strokeWidth={2} />
            <text x={46} y={45} textAnchor="middle" fill={isNodeOn ? liveGreen : stroke} fontSize={10} fontWeight={800}>{reading}</text>
          </g>
        );
      })()}

      {node.type === 'fan_cooler' && (
        <g>
          <line x1={24} y1={4} x2={24} y2={18} stroke={stroke} strokeWidth={2} />
          <line x1={50} y1={4} x2={50} y2={18} stroke={stroke} strokeWidth={2} />
          <circle cx={37} cy={42} r={22} fill={isDark ? '#0f172a' : '#f1f5f9'} stroke={isNodeOn ? liveBlue : stroke} strokeWidth={2} />
          <g style={isNodeOn ? { transformOrigin: '37px 42px', animation: 'spin 0.9s linear infinite' } : undefined}>
            <ellipse cx={37} cy={30} rx={4} ry={9} fill={isNodeOn ? liveBlue : muted} />
            <ellipse cx={37} cy={54} rx={4} ry={9} fill={isNodeOn ? liveBlue : muted} />
            <ellipse cx={25} cy={42} rx={9} ry={4} fill={isNodeOn ? liveBlue : muted} />
            <ellipse cx={49} cy={42} rx={9} ry={4} fill={isNodeOn ? liveBlue : muted} />
          </g>
        </g>
      )}

      {node.type === 'brake_coil' && (
        <g>
          <line x1={34} y1={4} x2={34} y2={20} stroke={stroke} strokeWidth={2} />
          <line x1={34} y1={56} x2={34} y2={72} stroke={stroke} strokeWidth={2} />
          <rect x={14} y={20} width={40} height={36} rx={6} fill={isNodeOn ? 'rgba(34,197,94,0.22)' : isDark ? '#1e293b' : '#fff'} stroke={isNodeOn ? liveGreen : liveRed} strokeWidth={2} />
          <text x={34} y={42} textAnchor="middle" fill={isNodeOn ? liveGreen : liveRed} fontSize={9.5} fontWeight={800}>BRK</text>
        </g>
      )}

      {node.type === 'capacitor_bank' && (
        <g>
          <line x1={36} y1={4} x2={36} y2={30} stroke={stroke} strokeWidth={2} />
          <line x1={36} y1={46} x2={36} y2={72} stroke={stroke} strokeWidth={2} />
          <line x1={18} y1={30} x2={54} y2={30} stroke={isNodeOn ? liveGreen : liveBlue} strokeWidth={3} />
          <line x1={18} y1={46} x2={54} y2={46} stroke={isNodeOn ? liveGreen : liveBlue} strokeWidth={3} />
        </g>
      )}

      {(node.type === 'hour_meter' || node.type === 'freq_meter') && (() => {
        const isHour = node.type === 'hour_meter';
        const reading = running ? sim?.meterReadings[node.id] : isHour ? '0.0s' : '0.0Hz';
        return (
          <g>
            <line x1={w / 2} y1={4} x2={w / 2} y2={18} stroke={stroke} strokeWidth={2} />
            <line x1={w / 2} y1={58} x2={w / 2} y2={72} stroke={stroke} strokeWidth={2} />
            <rect x={8} y={18} width={w - 16} height={40} rx={6} fill="#020617" stroke={isNodeOn ? liveGreen : stroke} strokeWidth={2} />
            <text x={w / 2} y={33} textAnchor="middle" fill={muted} fontSize={7} fontWeight={800}>{isHour ? 'HOUR METER' : 'FREQ'}</text>
            <text x={w / 2} y={48} textAnchor="middle" fill={isNodeOn ? '#4ade80' : muted} fontSize={10} fontWeight={800} fontFamily="monospace">{reading}</text>
          </g>
        );
      })()}

      {/* ===================== TIMERS ===================== */}
      {(node.type === 'timer_ton' ||
        node.type === 'timer_tof' ||
        node.type === 'timer_flash' ||
        node.type === 'timer_interval') && (() => {
        const preset = node.settings.presetSec ?? 3;
        const remaining = timerRt
          ? Math.max(0, preset - timerRt.elapsedSec)
          : preset;
        const pct = timerRt ? Math.min(1, timerRt.elapsedSec / Math.max(0.1, preset)) : 0;
        const activeOut = Boolean(timerRt?.outputActive);
        const typeLabel =
          node.type === 'timer_ton' ? 'TON' : node.type === 'timer_tof' ? 'TOF' : node.type === 'timer_interval' ? '1-S' : 'FLS';
        return (
          <g>
            <line x1={34} y1={4} x2={34} y2={20} stroke={stroke} strokeWidth={2} />
            <line x1={34} y1={60} x2={34} y2={76} stroke={stroke} strokeWidth={2} />
            <rect
              x={8}
              y={20}
              width={52}
              height={40}
              rx={6}
              fill={
                activeOut
                  ? 'rgba(34,197,94,0.28)'
                  : isCoilOn
                  ? 'rgba(245,158,11,0.22)'
                  : isDark
                  ? '#1e293b'
                  : '#ffffff'
              }
              stroke={activeOut ? liveGreen : isCoilOn ? liveAmber : stroke}
              strokeWidth={2}
            />
            <rect
              x={8}
              y={20}
              width={13}
              height={40}
              rx={4}
              fill={node.type === 'timer_ton' ? '#f59e0b' : node.type === 'timer_tof' ? '#3b82f6' : '#ec4899'}
              opacity={0.85}
            />
            <text x={41} y={36} textAnchor="middle" fill={stroke} fontSize={9.5} fontWeight={800}>
              {typeLabel}
            </text>
            <text
              x={41}
              y={50}
              textAnchor="middle"
              fill={activeOut ? liveGreen : isCoilOn ? liveAmber : muted}
              fontSize={9}
              fontWeight={800}
              fontFamily="monospace"
            >
              {remaining.toFixed(1)}s
            </text>
            {/* Progress bar */}
            <rect x={22} y={54} width={34} height={3} rx={1.5} fill="rgba(148,163,184,0.3)" />
            <rect
              x={22}
              y={54}
              width={34 * pct}
              height={3}
              rx={1.5}
              fill={activeOut ? liveGreen : liveAmber}
            />
          </g>
        );
      })()}

      {/* ===================== STAR-DELTA TIMER ===================== */}
      {node.type === 'timer_star_delta' && (() => {
        const preset = node.settings.presetSec ?? 4;
        const remaining = timerRt ? Math.max(0, preset - timerRt.elapsedSec) : preset;
        const isDelta = Boolean(timerRt?.outputActive);
        return (
          <g>
            <line x1={20} y1={4} x2={20} y2={16} stroke={stroke} strokeWidth={2} />
            <line x1={20} y1={66} x2={20} y2={78} stroke={stroke} strokeWidth={2} />
            <line x1={56} y1={4} x2={56} y2={16} stroke={stroke} strokeWidth={2} />
            <line x1={56} y1={66} x2={56} y2={78} stroke={isCoilOn && !isDelta ? liveAmber : stroke} strokeWidth={2} />
            <line x1={88} y1={66} x2={88} y2={78} stroke={isCoilOn && isDelta ? liveGreen : stroke} strokeWidth={2} />
            <rect
              x={8}
              y={16}
              width={92}
              height={50}
              rx={8}
              fill={isDark ? '#0f172a' : '#f1f5f9'}
              stroke={isDelta ? liveGreen : isCoilOn ? liveAmber : stroke}
              strokeWidth={2}
            />
            <text x={54} y={33} textAnchor="middle" fill={stroke} fontSize={9.5} fontWeight={800}>
              Y / Δ TIMER
            </text>
            <text
              x={54}
              y={47}
              textAnchor="middle"
              fill={isDelta ? liveGreen : liveAmber}
              fontSize={9}
              fontWeight={800}
              fontFamily="monospace"
            >
              {isCoilOn ? (isDelta ? 'DELTA Δ' : `Y ${remaining.toFixed(1)}s`) : `${preset.toFixed(1)}s`}
            </text>
            <text x={56} y={60} textAnchor="middle" fill={isCoilOn && !isDelta ? liveAmber : muted} fontSize={7.5} fontWeight={800}>Y</text>
            <text x={88} y={60} textAnchor="middle" fill={isCoilOn && isDelta ? liveGreen : muted} fontSize={7.5} fontWeight={800}>Δ</text>
          </g>
        );
      })()}

      {/* ===================== UP / DOWN / UP-DOWN COUNTERS ===================== */}
      {(node.type === 'counter_up' || node.type === 'counter_down' || node.type === 'counter_up_down') && (() => {
        const crt = running ? sim?.counterStates[tagUpper] : undefined;
        const count = crt?.count ?? (node.type === 'counter_down' ? node.settings.presetCount ?? 5 : 0);
        const preset = node.settings.presetCount ?? 5;
        const done = Boolean(crt?.done);
        const isUd = node.type === 'counter_up_down';
        const cLabel = node.type === 'counter_down' ? 'CTD' : isUd ? 'CTUD' : 'CTU';
        const pinOutX = isUd ? 92 : 80;
        return (
          <g>
            <line x1={18} y1={4} x2={18} y2={16} stroke={stroke} strokeWidth={2} />
            {isUd && <line x1={42} y1={4} x2={42} y2={16} stroke={liveBlue} strokeWidth={1.8} />}
            <line x1={isUd ? 66 : 46} y1={4} x2={isUd ? 66 : 46} y2={16} stroke={liveAmber} strokeWidth={1.8} />
            <line x1={18} y1={66} x2={18} y2={78} stroke={stroke} strokeWidth={2} />
            <line x1={pinOutX} y1={4} x2={pinOutX} y2={16} stroke={stroke} strokeWidth={2} />
            <line x1={pinOutX} y1={66} x2={pinOutX} y2={78} stroke={done ? liveGreen : stroke} strokeWidth={2} />
            <rect
              x={6}
              y={16}
              width={w - 12}
              height={50}
              rx={8}
              fill={isDark ? '#0f172a' : '#f1f5f9'}
              stroke={done ? liveGreen : '#8b5cf6'}
              strokeWidth={2}
            />
            <rect x={14} y={24} width={isUd ? 58 : 50} height={22} rx={4} fill="#020617" />
            <text
              x={isUd ? 43 : 39}
              y={39}
              textAnchor="middle"
              fill={done ? '#4ade80' : '#c4b5fd'}
              fontSize={10.5}
              fontWeight={800}
              fontFamily="monospace"
            >
              {count}/{preset}
            </text>
            <text x={isUd ? 43 : 39} y={58} textAnchor="middle" fill={muted} fontSize={7.5} fontWeight={800}>
              {cLabel}
            </text>
            <text x={pinOutX} y={45} textAnchor="middle" fill={done ? liveGreen : muted} fontSize={7.5} fontWeight={800}>
              {done ? 'ON' : 'NO'}
            </text>
          </g>
        );
      })()}

      {/* ===================== PLC UNIT ===================== */}
      {node.type === 'plc_unit' && (
        <g>
          <rect
            x={4}
            y={14}
            width={w - 8}
            height={h - 28}
            rx={10}
            fill={isDark ? '#0f172a' : '#f1f5f9'}
            stroke="#06b6d4"
            strokeWidth={2}
          />
          <rect x={12} y={24} width={w - 24} height={24} rx={5} fill="#0e7490" opacity={0.25} />
          <text x={w / 2} y={40} textAnchor="middle" fill="#22d3ee" fontSize={11} fontWeight={800}>
            PLC · LADDER RUN
          </text>
          {/* DI LEDs */}
          {['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'I0.5'].map((addr, i) => {
            const on = Boolean(running && sim?.plcInputs[addr]);
            const x = 70 + i * 26;
            return (
              <g key={addr}>
                <line x1={x} y1={4} x2={x} y2={14} stroke={on ? liveGreen : stroke} strokeWidth={1.8} />
                <circle cx={x} cy={60} r={4.5} fill={on ? liveGreen : '#334155'} />
                <text x={x} y={71} textAnchor="middle" fill={muted} fontSize={6.2} fontWeight={700}>
                  I{i}
                </text>
              </g>
            );
          })}
          {/* Power pins */}
          <line x1={18} y1={4} x2={18} y2={14} stroke={liveRed} strokeWidth={2} />
          <line x1={40} y1={4} x2={40} y2={14} stroke={liveBlue} strokeWidth={2} />
          {/* DO LEDs */}
          {['Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'Q0.5'].map((addr, i) => {
            const on = Boolean(running && sim?.plcOutputs[addr]);
            const x = 34 + i * 30;
            return (
              <g key={addr}>
                <line x1={x} y1={h - 14} x2={x} y2={h - 4} stroke={on ? liveAmber : stroke} strokeWidth={1.8} />
                <circle cx={x} cy={83} r={4.5} fill={on ? liveAmber : '#334155'} />
                <text x={x} y={94} textAnchor="middle" fill={muted} fontSize={6.2} fontWeight={700}>
                  Q{i}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* Tag label beside component (skip sources/coils that already show tag) */}
      {node.type !== 'src_l' &&
        node.type !== 'src_n' &&
        node.type !== 'src_pe' &&
        node.type !== 'src_dc_pos' &&
        node.type !== 'src_dc_neg' &&
        node.type !== 'contactor_coil' &&
        node.type !== 'relay_coil' && (
          <text
            x={-5}
            y={h / 2 + 4}
            textAnchor="end"
            fill={isCoilOn || isNodeOn ? liveGreen : isDark ? '#cbd5e1' : '#334155'}
            fontSize={9.5}
            fontWeight={800}
          >
            {node.tag}
          </text>
        )}
    </g>
  );
};
