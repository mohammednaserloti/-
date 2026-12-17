import React, { useRef, useState } from 'react';
import { Cloud, Maximize2, Moon, Sun, ZoomIn, ZoomOut } from 'lucide-react';
import { SolarAssumptions, SolarSizingResult } from '../types/solar';
import { usePinchPanZoom } from '../utils/usePinchZoom';

export type SolarWeatherMode = 'sunny' | 'cloudy' | 'night';

interface SolarDiagramSvgProps {
  sizing: SolarSizingResult;
  assumptions: SolarAssumptions;
  weather: SolarWeatherMode;
  isRunning: boolean;
  onChangeWeather: (w: SolarWeatherMode) => void;
}

export const SolarDiagramSvg: React.FC<SolarDiagramSvgProps> = ({
  sizing,
  assumptions,
  weather,
  isRunning,
  onChangeWeather,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragPanRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const pinchPanHandlers = usePinchPanZoom(zoom, setZoom, pan, setPan, 0.55, 2.4);

  const hasLoads = sizing.dailyEnergyWh > 0;
  const pvActive = isRunning && hasLoads && weather !== 'night';
  const battFlowing = isRunning && hasLoads;
  const acActive = isRunning && hasLoads;

  const pvOutputNowW =
    weather === 'sunny'
      ? Math.round(sizing.totalPvInstalledWatts * 0.85)
      : weather === 'cloudy'
      ? Math.round(sizing.totalPvInstalledWatts * 0.3)
      : 0;

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-2 sm:p-2.5 gap-2 shadow-lg">
      {/* Slim Icon-Only Diagram Controls Header */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-0.5 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] rounded-xl p-0.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
            className="p-1.5 text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-white cursor-pointer"
            title="تكبير"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <span className="text-[11px] font-mono-tech font-bold text-slate-800 dark:text-slate-100 px-1">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
            className="p-1.5 text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-white cursor-pointer"
            title="تصغير"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1.5 text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-white cursor-pointer"
            title="توسيط وإعادة ضبط"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* Icon-Only Weather Simulation Controls */}
        <div className="flex items-center gap-1 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] p-0.5 rounded-xl">
          <button
            type="button"
            onClick={() => onChangeWeather('sunny')}
            title="نهار مشمس"
            className={`w-8 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              weather === 'sunny'
                ? 'bg-amber-500 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-[#2b3545]'
            }`}
          >
            <Sun className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeWeather('cloudy')}
            title="غائم"
            className={`w-8 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              weather === 'cloudy'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-[#2b3545]'
            }`}
          >
            <Cloud className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onChangeWeather('night')}
            title="ليل (بطارية)"
            className={`w-8 h-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
              weather === 'night'
                ? 'bg-blue-800 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-blue-100 dark:hover:bg-[#2b3545]'
            }`}
          >
            <Moon className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Large Interactive Realistic Hardware Canvas */}
      <div
        onTouchStart={pinchPanHandlers.onTouchStart}
        onTouchMove={pinchPanHandlers.onTouchMove}
        onTouchEnd={pinchPanHandlers.onTouchEnd}
        onPointerDown={(e) => {
          dragPanRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            origX: pan.x,
            origY: pan.y,
          };
        }}
        onPointerMove={(e) => {
          if (!dragPanRef.current) return;
          setPan({
            x: dragPanRef.current.origX + (e.clientX - dragPanRef.current.startX),
            y: dragPanRef.current.origY + (e.clientY - dragPanRef.current.startY),
          });
        }}
        onPointerUp={() => {
          dragPanRef.current = null;
        }}
        onPointerCancel={() => {
          dragPanRef.current = null;
        }}
        className="flex-1 min-h-[340px] sm:min-h-[440px] overflow-hidden touch-none rounded-xl border border-blue-200 dark:border-[#303947] bg-[#0f172a] cursor-grab active:cursor-grabbing flex items-center justify-center relative"
      >
        <svg
          viewBox="0 0 980 465"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          className="w-full h-full max-h-full select-none will-change-transform"
        >
          <defs>
            {/* Subtle Engineering Grid */}
            <pattern id="solarGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="rgba(245, 158, 11, 0.06)"
                strokeWidth="1"
              />
            </pattern>
            {/* PV Cell Surface Gradient */}
            <linearGradient id="pvCellGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f294a" />
              <stop offset="50%" stopColor="#1e3a8a" />
              <stop offset="100%" stopColor="#081a33" />
            </linearGradient>
            {/* Metallic Aluminum Frame */}
            <linearGradient id="aluFrameGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="50%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
            {/* MPPT Blue Anodized Chassis */}
            <linearGradient id="mpptBodyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e3a5f" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            {/* Inverter White-Silver Chassis */}
            <linearGradient id="invBodyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
            {/* Battery Body */}
            <linearGradient id="battBodyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            {/* Sun Glow */}
            <radialGradient id="sunOrbGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="60%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="rgba(245, 158, 11, 0)" />
            </radialGradient>
          </defs>

          <rect x="0" y="0" width="980" height="465" fill="url(#solarGrid)" />

          {/* Weather Sky Indicator (Top Left of PV) */}
          <g transform="translate(56, 22)">
            {weather === 'sunny' && (
              <g>
                <circle cx="20" cy="20" r="22" fill="url(#sunOrbGrad)" opacity="0.55" />
                <circle cx="20" cy="20" r="11" fill="#fbbf24" stroke="#fef08a" strokeWidth="1.5" />
                {[0, 45, 90, 135, 180, 225, 270, 315].map((ang) => (
                  <line
                    key={ang}
                    x1={20 + Math.cos((ang * Math.PI) / 180) * 14}
                    y1={20 + Math.sin((ang * Math.PI) / 180) * 14}
                    x2={20 + Math.cos((ang * Math.PI) / 180) * 19}
                    y2={20 + Math.sin((ang * Math.PI) / 180) * 19}
                    stroke="#fde047"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                ))}
              </g>
            )}
            {weather === 'cloudy' && (
              <g>
                <circle cx="26" cy="14" r="9" fill="#f59e0b" opacity="0.85" />
                <path
                  d="M 8 28 C 3 28 1 24 3 20 C 5 17 9 16 12 18 C 14 13 21 12 26 16 C 31 16 34 20 33 24 C 33 27 30 28 27 28 Z"
                  fill="#94a3b8"
                  stroke="#cbd5e1"
                  strokeWidth="1.2"
                />
              </g>
            )}
            {weather === 'night' && (
              <g>
                <path
                  d="M 24 8 C 16 10 12 18 15 25 C 18 31 25 33 30 30 C 23 30 19 25 19 19 C 19 14 21 10 24 8 Z"
                  fill="#818cf8"
                />
                <circle cx="10" cy="12" r="1.5" fill="#e0e7ff" />
                <circle cx="32" cy="14" r="1.2" fill="#e0e7ff" />
              </g>
            )}
          </g>

          {/* ================= POWER CABLES / BUSES ================= */}

          {/* 1. PV (+) and (-) Red/Black cables -> DC MCB -> MPPT */}
          <path d="M 205 112 L 270 112" fill="none" stroke="#dc2626" strokeWidth="4" />
          <path d="M 205 130 L 270 130" fill="none" stroke="#334155" strokeWidth="4" />
          {pvActive && (
            <path
              d="M 205 112 L 270 112"
              fill="none"
              stroke="#fde047"
              strokeWidth="3.5"
              className="wire-flow-active"
            />
          )}

          <path d="M 358 112 L 420 112" fill="none" stroke="#dc2626" strokeWidth="4" />
          <path d="M 358 130 L 420 130" fill="none" stroke="#334155" strokeWidth="4" />
          {pvActive && (
            <path
              d="M 358 112 L 420 112"
              fill="none"
              stroke="#fde047"
              strokeWidth="3.5"
              className="wire-flow-active"
            />
          )}

          {/* PV Cable Gauge Tag */}
          <rect x="210" y="79" width="60" height="20" rx="5" fill="#1e160c" stroke="#92400e" />
          <text x="240" y="93" textAnchor="middle" className="fill-amber-200 text-[10px] font-bold">
            {sizing.pvCableMm2} mm²
          </text>

          {/* 2. MPPT -> Battery Bank (Red + and Black -) */}
          <path d="M 488 188 L 488 262" fill="none" stroke="#dc2626" strokeWidth="4.5" />
          <path d="M 512 188 L 512 262" fill="none" stroke="#475569" strokeWidth="4.5" />
          {pvActive && (
            <path
              d="M 488 188 L 488 262"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="4"
              className="wire-flow-neutral"
            />
          )}

          {/* 3. Heavy DC Bus: Battery Bank -> DC Fuse -> Inverter */}
          <path
            d="M 596 312 L 664 312 L 664 166 L 685 166"
            fill="none"
            stroke="#dc2626"
            strokeWidth="5.5"
            strokeLinejoin="round"
          />
          <path
            d="M 596 332 L 648 332 L 648 182 L 685 182"
            fill="none"
            stroke="#475569"
            strokeWidth="5.5"
            strokeLinejoin="round"
          />
          {battFlowing && (
            <path
              d="M 596 312 L 664 312 L 664 166 L 685 166"
              fill="none"
              stroke="#34d399"
              strokeWidth="4.5"
              strokeLinejoin="round"
              className="wire-flow-active"
            />
          )}

          {/* Inline Battery Mega-Fuse Module on Red Bus */}
          <g transform="translate(604, 297)">
            <rect x="0" y="0" width="52" height="28" rx="5" fill="#1e293b" stroke="#f59e0b" strokeWidth="1.5" />
            <rect x="12" y="6" width="28" height="10" rx="2" fill="#fbbf24" />
            <text x="26" y="24" textAnchor="middle" className="fill-amber-300 text-[8.5px] font-bold">
              فيوز {sizing.batteryFuseA}A
            </text>
          </g>

          {/* Heavy Cable Tag */}
          <rect x="598" y="348" width="84" height="21" rx="5" fill="#1e160c" stroke="#047857" />
          <text x="640" y="362" textAnchor="middle" className="fill-emerald-300 text-[10px] font-bold">
            كيبل {sizing.batteryCableMm2} mm²
          </text>

          {/* 4. Inverter -> AC Output Breaker -> Loads Distribution Box */}
          <path d="M 812 212 L 812 260" fill="none" stroke="#f59e0b" strokeWidth="4" />
          <path d="M 828 212 L 828 260" fill="none" stroke="#0284c7" strokeWidth="4" />
          {acActive && (
            <path
              d="M 812 212 L 812 260"
              fill="none"
              stroke="#fde047"
              strokeWidth="3.5"
              className="wire-flow-active"
            />
          )}

          <path d="M 812 330 L 812 365" fill="none" stroke="#f59e0b" strokeWidth="4" />
          <path d="M 828 330 L 828 365" fill="none" stroke="#0284c7" strokeWidth="4" />
          {acActive && (
            <path
              d="M 812 330 L 812 365"
              fill="none"
              stroke="#fde047"
              strokeWidth="3.5"
              className="wire-flow-active"
            />
          )}

          {/* ================= 1. REALISTIC SOLAR PV ARRAY ================= */}
          <g transform="translate(26, 48)">
            {/* Mounting Rails / Legs */}
            <line x1="25" y1="122" x2="18" y2="148" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
            <line x1="154" y1="122" x2="162" y2="148" stroke="#94a3b8" strokeWidth="4" strokeLinecap="round" />
            <line x1="10" y1="148" x2="170" y2="148" stroke="#64748b" strokeWidth="3" strokeLinecap="round" />

            {/* Tilted Aluminum Frame + Monocrystalline Cells */}
            <polygon
              points="18,12 174,12 162,122 6,122"
              fill="url(#aluFrameGrad)"
              stroke={pvActive ? '#fbbf24' : '#64748b'}
              strokeWidth="2.2"
            />
            <polygon points="24,18 167,18 156,115 13,115" fill="url(#pvCellGrad)" />

            {/* Realistic PV Grid Cells & Silver Busbars */}
            {[0.25, 0.5, 0.75].map((t) => (
              <line
                key={`v_${t}`}
                x1={24 + (167 - 24) * t}
                y1={18}
                x2={13 + (156 - 13) * t}
                y2={115}
                stroke="#38bdf8"
                strokeOpacity="0.45"
                strokeWidth="1.2"
              />
            ))}
            {[0.25, 0.5, 0.75].map((t) => (
              <line
                key={`h_${t}`}
                x1={24 + (13 - 24) * t}
                y1={18 + 97 * t}
                x2={167 + (156 - 167) * t}
                y2={18 + 97 * t}
                stroke="#7dd3fc"
                strokeOpacity="0.4"
                strokeWidth="1.1"
              />
            ))}
            {/* Gloss Highlight */}
            <polygon points="26,20 75,20 45,113 15,113" fill="rgba(255,255,255,0.08)" />

            {/* Junction Box on side */}
            <rect x="167" y="56" width="14" height="32" rx="3" fill="#1e293b" stroke="#475569" />
            <circle cx="174" cy="64" r="3" fill="#dc2626" />
            <circle cx="174" cy="82" r="3" fill="#475569" />

            {/* Info Card below Array */}
            <rect
              x="4"
              y="156"
              width="176"
              height="74"
              rx="10"
              fill="#1c160c"
              stroke={pvActive ? '#f59e0b' : '#475569'}
              strokeWidth="1.5"
            />
            <text x="92" y="176" textAnchor="middle" className="fill-amber-200 text-[12px] font-extrabold">
              الألواح ({sizing.panelCount} لوح · {sizing.totalPvInstalledWatts}W)
            </text>
            <text x="92" y="195" textAnchor="middle" className="fill-sky-300 text-[10.5px] font-bold">
              {sizing.panelsInSeries} توالي × {sizing.panelStringsParallel} توازي
            </text>
            <text x="92" y="216" textAnchor="middle" className="fill-emerald-300 text-[10.5px] font-bold">
              {isRunning ? `الإنتاج الآن: ${pvOutputNowW}W` : `Voc: ${sizing.arrayVoc.toFixed(0)}V`}
            </text>
          </g>

          {/* ================= 2. REALISTIC 2-POLE DC MCB BREAKER ================= */}
          <g transform="translate(270, 62)">
            {/* DIN Rail Back */}
            <rect x="-4" y="45" width="96" height="22" rx="2" fill="#475569" />
            {/* White Molded Breaker Body */}
            <rect
              x="0"
              y="0"
              width="88"
              height="112"
              rx="8"
              fill="#f1f5f9"
              stroke="#64748b"
              strokeWidth="2"
            />
            {/* Top Screw Terminals */}
            <circle cx="24" cy="14" r="6" fill="#94a3b8" stroke="#475569" />
            <line x1="20" y1="14" x2="28" y2="14" stroke="#334155" strokeWidth="1.5" />
            <circle cx="64" cy="14" r="6" fill="#94a3b8" stroke="#475569" />
            <line x1="60" y1="14" x2="68" y2="14" stroke="#334155" strokeWidth="1.5" />

            {/* DC Polarity Strip */}
            <rect x="8" y="26" width="72" height="16" rx="3" fill="#dc2626" />
            <text x="44" y="37" textAnchor="middle" className="fill-white text-[9.5px] font-extrabold">
              قاطع DC {sizing.pvDcBreakerA}A
            </text>

            {/* Twin Toggle Handle (ON Position = Up) */}
            <rect x="16" y="48" width="56" height="32" rx="4" fill="#cbd5e1" stroke="#94a3b8" />
            <rect x="20" y="51" width="48" height="13" rx="3" fill="#dc2626" />
            <text x="44" y="75" textAnchor="middle" className="fill-emerald-700 text-[8px] font-extrabold">
              ON · شغال
            </text>

            {/* Bottom Screw Terminals */}
            <circle cx="24" cy="96" r="6" fill="#94a3b8" stroke="#475569" />
            <circle cx="64" cy="96" r="6" fill="#94a3b8" stroke="#475569" />

            <text x="44" y="130" textAnchor="middle" className="fill-slate-300 text-[10px] font-bold">
              حماية الألواح
            </text>
          </g>

          {/* ================= 3. REALISTIC MPPT CHARGE CONTROLLER ================= */}
          <g transform="translate(420, 42)">
            {/* Side Aluminum Heatsink Fins */}
            {[16, 30, 44, 58, 72, 86, 100, 114].map((fy) => (
              <g key={fy}>
                <rect x="-5" y={fy} width="6" height="6" rx="1" fill="#64748b" />
                <rect x="159" y={fy} width="6" height="6" rx="1" fill="#64748b" />
              </g>
            ))}
            {/* Controller Metallic Chassis */}
            <rect
              x="0"
              y="0"
              width="160"
              height="146"
              rx="12"
              fill="url(#mpptBodyGrad)"
              stroke={pvActive ? '#38bdf8' : '#475569'}
              strokeWidth="2.2"
            />
            <text x="80" y="21" textAnchor="middle" className="fill-sky-300 text-[11px] font-extrabold">
              منظم شحن MPPT
            </text>

            {/* Backlit Digital LCD Screen */}
            <rect
              x="16"
              y="30"
              width="128"
              height="64"
              rx="6"
              fill={pvActive ? '#064e3b' : '#0f172a'}
              stroke="#38bdf8"
              strokeWidth="1.5"
            />
            <text x="80" y="50" textAnchor="middle" className="fill-sky-300 text-[14px] font-extrabold font-mono-tech">
              {sizing.recommendedMpptAmps}A · {sizing.effectiveVoltage}V
            </text>
            <text x="80" y="68" textAnchor="middle" className="fill-emerald-300 text-[10px] font-bold">
              {pvActive ? '● يشحن البطاريات الآن' : '○ وضع الاستعداد'}
            </text>
            <text x="80" y="84" textAnchor="middle" className="fill-amber-200 text-[9px] font-bold">
              {pvActive ? `PV: ${pvOutputNowW}W` : `Voc Max: ${sizing.arrayVoc.toFixed(0)}V`}
            </text>

            {/* Indicator LEDs + Buttons */}
            <circle cx="45" cy="108" r="4" fill={pvActive ? '#fbbf24' : '#475569'} />
            <circle cx="80" cy="108" r="4" fill={battFlowing ? '#22c55e' : '#475569'} />
            <circle cx="115" cy="108" r="4" fill="#38bdf8" />
            <text x="45" y="121" textAnchor="middle" className="fill-slate-400 text-[7.5px]">PV</text>
            <text x="80" y="121" textAnchor="middle" className="fill-slate-400 text-[7.5px]">BATT</text>
            <text x="115" y="121" textAnchor="middle" className="fill-slate-400 text-[7.5px]">LOAD</text>

            {/* Bottom Heavy Screw Terminal Block */}
            <rect x="20" y="127" width="120" height="18" rx="3" fill="#020617" stroke="#334155" />
            <circle cx="38" cy="136" r="4.5" fill="#dc2626" />
            <circle cx="62" cy="136" r="4.5" fill="#64748b" />
            <circle cx="96" cy="136" r="4.5" fill="#dc2626" />
            <circle cx="120" cy="136" r="4.5" fill="#64748b" />
          </g>

          {/* ================= 4. REALISTIC BATTERY BANK ================= */}
          <g transform="translate(398, 262)">
            {/* Back Depth Stacked Battery Silhouette */}
            <rect
              x="14"
              y="-10"
              width="174"
              height="120"
              rx="10"
              fill="#0f172a"
              stroke="#334155"
              strokeWidth="1.5"
            />

            {/* Main Battery Enclosure */}
            <rect
              x="0"
              y="4"
              width="198"
              height="128"
              rx="10"
              fill="url(#battBodyGrad)"
              stroke={battFlowing ? '#10b981' : '#475569'}
              strokeWidth="2.2"
            />
            {/* Top Molded Cap (Teal for Lithium, Slate for Gel) */}
            <rect
              x="0"
              y="4"
              width="198"
              height="24"
              rx="8"
              fill={assumptions.batteryType === 'lithium' ? '#0f766e' : '#1e293b'}
            />

            {/* Brass + / - Battery Terminals */}
            <rect x="82" y="-6" width="16" height="12" rx="2" fill="#dc2626" stroke="#f87171" />
            <circle cx="90" cy="0" r="3.5" fill="#fbbf24" />
            <text x="90" y="21" textAnchor="middle" className="fill-red-300 text-[10px] font-extrabold">+</text>

            <rect x="106" y="-6" width="16" height="12" rx="2" fill="#334155" stroke="#94a3b8" />
            <circle cx="114" cy="0" r="3.5" fill="#cbd5e1" />
            <text x="114" y="21" textAnchor="middle" className="fill-slate-300 text-[10px] font-extrabold">-</text>

            {/* Front Specification Plate */}
            <text x="99" y="48" textAnchor="middle" className="fill-white text-[12px] font-extrabold">
              بنك البطاريات ({assumptions.batteryType === 'lithium' ? 'ليثيوم' : 'جل/رصاص'})
            </text>
            <text x="99" y="68" textAnchor="middle" className="fill-emerald-400 text-[13px] font-extrabold font-mono-tech">
              {sizing.batteryCount} بطارية · {assumptions.batteryVolts}V {assumptions.batteryAh}Ah
            </text>

            {/* Charge Level Indicator Bars */}
            <rect x="26" y="78" width="146" height="14" rx="4" fill="#020617" stroke="#334155" />
            {[0, 1, 2, 3, 4].map((seg) => (
              <rect
                key={seg}
                x={30 + seg * 28}
                y="81"
                width="24"
                height="8"
                rx="2"
                fill={
                  weather === 'night' && seg === 4
                    ? '#334155'
                    : battFlowing
                    ? '#10b981'
                    : '#047857'
                }
              />
            ))}

            <text x="99" y="109" textAnchor="middle" className="fill-slate-200 text-[10.5px] font-bold">
              {sizing.batteriesInSeries} توالي × {sizing.batteryStringsParallel} توازي
            </text>
            <text x="99" y="124" textAnchor="middle" className="fill-slate-400 text-[9.5px]">
              عمق التفريغ المسموح: {assumptions.dodPercent}%
            </text>
          </g>

          {/* ================= 5. REALISTIC WALL-MOUNT HYBRID INVERTER ================= */}
          <g transform="translate(685, 32)">
            {/* Wall Mounting Ears */}
            <rect x="22" y="-6" width="24" height="10" rx="2" fill="#64748b" />
            <rect x="194" y="-6" width="24" height="10" rx="2" fill="#64748b" />

            {/* Main White-Silver Chassis */}
            <rect
              x="0"
              y="0"
              width="240"
              height="180"
              rx="14"
              fill="url(#invBodyGrad)"
              stroke={acActive ? '#f59e0b' : '#64748b'}
              strokeWidth="2.5"
            />
            {/* Top Accent Header Band */}
            <path d="M 14 0 L 226 0 Q 240 0 240 14 L 240 34 L 0 34 L 0 14 Q 0 0 14 0 Z" fill="#1e293b" />
            <text x="120" y="22" textAnchor="middle" className="fill-amber-400 text-[12px] font-extrabold">
              الإنفرتر الهجين (DC → AC 230V)
            </text>

            {/* Backlit LCD Display Screen */}
            <rect x="24" y="46" width="144" height="72" rx="8" fill="#0f172a" stroke="#334155" strokeWidth="2" />
            <text x="96" y="68" textAnchor="middle" className="fill-amber-400 text-[15px] font-extrabold font-mono-tech">
              {sizing.recommendedInverterW}W ({sizing.recommendedInverterKva} kVA)
            </text>
            <text x="96" y="88" textAnchor="middle" className="fill-emerald-400 text-[10.5px] font-bold">
              {acActive ? '230V ~ 50Hz · يغذي الأحمال' : 'متوقف'}
            </text>
            <text x="96" y="106" textAnchor="middle" className="fill-sky-300 text-[9.5px]">
              دخل بطارية: {sizing.effectiveVoltage}V · ذروة {Math.round(sizing.peakSurgeWatts)}W
            </text>

            {/* Status LEDs & Keypad */}
            <circle cx="196" cy="58" r="5" fill={acActive ? '#22c55e' : '#64748b'} />
            <circle cx="196" cy="76" r="5" fill={pvActive ? '#f59e0b' : '#64748b'} />
            <circle cx="196" cy="94" r="5" fill="#38bdf8" />
            <text x="214" y="61" className="fill-slate-700 text-[8px] font-bold">AC</text>
            <text x="214" y="79" className="fill-slate-700 text-[8px] font-bold">INV</text>
            <text x="214" y="97" className="fill-slate-700 text-[8px] font-bold">CHG</text>

            {/* Bottom Cooling Fan Grilles */}
            <circle cx="62" cy="148" r="20" fill="#1e293b" stroke="#475569" strokeWidth="2" />
            <circle cx="62" cy="148" r="6" fill="#475569" />
            <line x1="46" y1="148" x2="78" y2="148" stroke="#64748b" strokeWidth="2" />
            <line x1="62" y1="132" x2="62" y2="164" stroke="#64748b" strokeWidth="2" />

            <circle cx="178" cy="148" r="20" fill="#1e293b" stroke="#475569" strokeWidth="2" />
            <circle cx="178" cy="148" r="6" fill="#475569" />
            <line x1="162" y1="148" x2="194" y2="148" stroke="#64748b" strokeWidth="2" />
            <line x1="178" y1="132" x2="178" y2="164" stroke="#64748b" strokeWidth="2" />

            {/* DC Input Lugs (Left Side) & AC Output Block (Bottom Center) */}
            <rect x="-5" y="130" width="8" height="24" rx="2" fill="#dc2626" />
            <rect x="115" y="174" width="38" height="10" rx="2" fill="#1e293b" />
          </g>

          {/* ================= 6. REALISTIC AC OUTPUT MCB ================= */}
          <g transform="translate(765, 258)">
            <rect x="0" y="0" width="110" height="72" rx="8" fill="#f8fafc" stroke="#38bdf8" strokeWidth="2" />
            <rect x="10" y="8" width="90" height="16" rx="3" fill="#0284c7" />
            <text x="55" y="19" textAnchor="middle" className="fill-white text-[9.5px] font-extrabold">
              قاطع الخرج AC {sizing.acBreakerA}A
            </text>
            <rect x="30" y="30" width="50" height="20" rx="3" fill="#cbd5e1" />
            <rect x="34" y="32" width="42" height="9" rx="2" fill="#0f172a" />
            <text x="55" y="63" textAnchor="middle" className="fill-slate-700 text-[9.5px] font-bold">
              سلك AC: {sizing.acCableMm2} mm²
            </text>
          </g>

          {/* ================= 7. REALISTIC HOME / WORKSHOP LOADS PANEL ================= */}
          <g transform="translate(705, 365)">
            <rect
              x="0"
              y="0"
              width="235"
              height="82"
              rx="12"
              fill={acActive ? '#064e3b' : '#1e293b'}
              stroke={acActive ? '#10b981' : '#475569'}
              strokeWidth="2.2"
            />
            {/* Load Status Lamp */}
            <circle
              cx="32"
              cy="41"
              r="14"
              fill={acActive ? '#fef08a' : '#0f172a'}
              stroke={acActive ? '#f59e0b' : '#475569'}
              strokeWidth="2"
            />
            <path d="M 27 41 L 32 34 L 37 41 Z" fill={acActive ? '#d97706' : '#475569'} />

            <text x="138" y="31" textAnchor="middle" className="fill-white text-[13px] font-extrabold">
              الأحمال الكهربائية (230V AC)
            </text>
            <text x="138" y="52" textAnchor="middle" className="fill-emerald-300 text-[12px] font-extrabold font-mono-tech">
              {sizing.peakRunningWatts}W · {(sizing.dailyEnergyWh / 1000).toFixed(2)} kWh/يوم
            </text>
            <text x="138" y="70" textAnchor="middle" className="fill-slate-300 text-[9.5px]">
              {hasLoads
                ? acActive
                  ? 'التغذية مستقرة لجميع الأجهزة المضافة'
                  : 'اضغط تشغيل بالأعلى لمحاكاة التيار'
                : 'أضف أجهزة من قائمة الأجهزة لحساب المنظومة'}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
};
