import React, { useEffect, useRef, useState } from 'react';
import { getCatalogImageMeta, getCatalogItemImageFile } from '../data/assets';
import { CATALOG_ITEMS_BY_ID } from '../data/catalogManifest';
import { soundEngine } from '../utils/soundEngine';

export interface HomeDeviceSimulatorProps {
  catalogId: string;
  powered?: boolean;
  view?: 'front' | 'rear';
  interactive?: boolean;
  onOutputChange?: (on: boolean) => void;
  onStateChange?: (state: Record<string, unknown>) => void;
  onToggleAction?: () => void;
  className?: string;
}

const pctBox = (left: number, top: number, width: number, height: number): React.CSSProperties => ({
  position: 'absolute',
  left: `${left}%`,
  top: `${top}%`,
  width: `${width}%`,
  height: `${height}%`,
});

const stopEv = (e: React.SyntheticEvent) => {
  e.stopPropagation();
};

/**
 * Proportional SVG readout container clipped inside a device bezel so digits
 * scale continuously with zero pixel font-size floor and never overflow at any zoom.
 */
const ScreenSvg: React.FC<{
  viewBox: string;
  children: React.ReactNode;
}> = ({ viewBox, children }) => (
  <svg
    viewBox={viewBox}
    preserveAspectRatio="xMidYMid meet"
    className="w-full h-full block pointer-events-none select-none overflow-hidden"
    aria-hidden="true"
  >
    {children}
  </svg>
);

/** Tiny SVG status strip for breaker ON/OFF windows so text stays razor sharp & fitted. */
const BreakerStripSvg: React.FC<{
  label: string;
  color: string;
  glow?: boolean;
}> = ({ label, color, glow }) => (
  <div
    className="w-full h-full rounded-[1px] overflow-hidden"
    style={{
      backgroundColor: color,
      boxShadow: glow ? `0 0 6px ${color}b0` : 'inset 0 1px 1px rgba(0,0,0,0.35)',
      transition: 'background-color 140ms ease',
    }}
  >
    <ScreenSvg viewBox="0 0 40 12">
      <text
        x="20"
        y="6.4"
        textAnchor="middle"
        dominantBaseline="central"
        fill="#ffffff"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fontWeight="800"
        fontSize={label.length > 3 ? '7.6' : '8.8'}
        letterSpacing="0.4"
      >
        {label}
      </text>
    </ScreenSvg>
  </div>
);

/** Ribbed 3D slide knob inside an opaque recessed track so the static printed slider never doubles. */
const SlideTrackKnob: React.FC<{
  trackBg: string;
  knobTop: string;
  knobMid: string;
  knobBot: string;
  knobBorder: string;
  positionFrac: number; // 0 = top, 1 = bottom
  knobHeightPct?: number;
}> = ({
  trackBg,
  knobTop,
  knobMid,
  knobBot,
  knobBorder,
  positionFrac,
  knobHeightPct = 52,
}) => (
  <div
    className="relative w-full h-full rounded-[2px] overflow-hidden"
    style={{
      background: trackBg,
      boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.68)',
    }}
  >
    <div
      className="absolute left-[4%] right-[4%] rounded-[1.5px] flex flex-col justify-evenly py-[8%]"
      style={{
        height: `${knobHeightPct}%`,
        top: `${positionFrac * (100 - knobHeightPct)}%`,
        background: `linear-gradient(180deg, ${knobTop} 0%, ${knobMid} 52%, ${knobBot} 100%)`,
        border: `1px solid ${knobBorder}`,
        boxShadow: '0 2px 4px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.45)',
        transition: 'top 150ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
      }}
    >
      <span className="block w-full h-[1.5px] bg-black/20" />
      <span className="block w-full h-[1.5px] bg-black/20" />
    </div>
  </div>
);

/**
 * Opaque, solid 3D slotted rotary dial knob that sits cleanly over a printed trimmer
 * so rotation is crisp & unmistakable with zero double-image ghosting.
 * Supports click (step), vertical drag, and mouse wheel.
 */
const RotaryDial3D: React.FC<{
  style: React.CSSProperties;
  angleDeg: number;
  ariaLabel: string;
  interactive: boolean;
  onStep: (delta: 1 | -1) => void;
  knobColor?: 'light' | 'dark' | 'grey';
  pointerColor?: string;
  maskBg?: string;
}> = ({
  style,
  angleDeg,
  ariaLabel,
  interactive,
  onStep,
  knobColor = 'light',
  pointerColor = '#1f2937',
  maskBg,
}) => {
  const dragRef = useRef<{ startY: number; lastStep: number; moved: boolean } | null>(null);

  const palette =
    knobColor === 'dark'
      ? {
          outer: '#2d3136',
          face: 'radial-gradient(circle at 35% 30%, #4f565e 0%, #272b30 62%, #171a1d 100%)',
          slot: '#0b0c0e',
          border: '#111316',
        }
      : knobColor === 'grey'
      ? {
          outer: '#8a9198',
          face: 'radial-gradient(circle at 35% 30%, #cbd1d6 0%, #969da4 60%, #6b7278 100%)',
          slot: '#2d3338',
          border: '#3f464d',
        }
      : {
          outer: '#9ea3a8',
          face: 'radial-gradient(circle at 35% 30%, #e5e7eb 0%, #b5bcc3 62%, #858c93 100%)',
          slot: '#374151',
          border: '#4b5563',
        };

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (!interactive) return;
        dragRef.current = { startY: e.clientY, lastStep: 0, moved: false };
        try {
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        } catch {
          // ignore
        }
      }}
      onPointerMove={(e) => {
        const d = dragRef.current;
        if (!d || !interactive) return;
        e.stopPropagation();
        const dy = d.startY - e.clientY;
        const stepIdx = Math.trunc(dy / 14);
        if (stepIdx !== d.lastStep) {
          d.moved = true;
          const dir: 1 | -1 = stepIdx > d.lastStep ? 1 : -1;
          d.lastStep = stepIdx;
          soundEngine.playDialTick();
          onStep(dir);
        }
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        const d = dragRef.current;
        dragRef.current = null;
        if (!d || !interactive) return;
        if (!d.moved) {
          soundEngine.playDialTick();
          onStep(1);
        }
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      onWheel={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        soundEngine.playDialTick();
        onStep(e.deltaY < 0 ? 1 : -1);
      }}
      onClick={stopEv}
      style={{
        ...style,
        background: maskBg ?? palette.outer,
        border: `1.5px solid ${palette.border}`,
        boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.45), 0 1px 2px rgba(0,0,0,0.25)',
        pointerEvents: interactive ? 'auto' : 'none',
        touchAction: 'none',
      }}
      className={`${interactive ? 'cursor-grab active:cursor-grabbing' : ''} rounded-full p-0 flex items-center justify-center focus:outline-none overflow-hidden`}
    >
      <div
        className="w-full h-full rounded-full relative flex items-center justify-center"
        style={{
          background: palette.face,
          transform: `rotate(${angleDeg}deg)`,
          transition: 'transform 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
        }}
      >
        {/* Center screwdriver slot bar */}
        <span
          className="absolute rounded-full"
          style={{
            width: '18%',
            height: '78%',
            backgroundColor: palette.slot,
            boxShadow: 'inset 0 1px 1px rgba(0,0,0,0.55)',
          }}
        />
        {/* Crisp arrow/pointer dot at top edge indicating exact value */}
        <span
          className="absolute rounded-full"
          style={{
            width: '22%',
            height: '22%',
            top: '9%',
            backgroundColor: pointerColor,
            boxShadow: '0 0 2px rgba(255,255,255,0.65)',
          }}
        />
      </div>
    </button>
  );
};


/**
 * Pure, chrome-free interactive hardware simulator rendered directly over the exact
 * uploaded device photo with pixel-accurate percentage overlays.
 */
export const HomeDeviceSimulator: React.FC<HomeDeviceSimulatorProps> = ({
  catalogId,
  powered = true,
  view = 'front',
  interactive = true,
  onOutputChange,
  onStateChange,
  onToggleAction,
  className = '',
}) => {
  const item = CATALOG_ITEMS_BY_ID[catalogId];
  const fileName = item ? getCatalogItemImageFile(item, view) : undefined;
  const meta = getCatalogImageMeta(fileName);

  // Generic toggle / breaker / relay / switch states (aligned with each photo's initial state)
  const [isOn, setIsOn] = useState<boolean>(
    catalogId === 'rccb-4p-blue' ||
      catalogId === 'dc-battery-mccb-125a' ||
      catalogId === 'dc-isolator-switch-pv' ||
      catalogId === 'lifepo4-battery-48v' ||
      catalogId === 'usb-socket-13a'
  );
  const [gang2On, setGang2On] = useState(false);
  const [tripped, setTripped] = useState(false);
  const [pressingA, setPressingA] = useState(false);
  const [pressingB, setPressingB] = useState(false);

  // SPD 4-cartridge health states (true = OK green, false = fault red)
  const [spdOk, setSpdOk] = useState<[boolean, boolean, boolean, boolean]>([true, true, true, true]);

  // Digital protectors / monitors
  const [setMode, setSetMode] = useState(false);
  const [vpLimit, setVpLimit] = useState(250);
  const [vmrMenu, setVmrMenu] = useState<0 | 1 | 2 | 3>(0); // 0=Live V, 1=U>, 2=U<, 3=DELAY
  const [vmrOverIdx, setVmrOverIdx] = useState(1); // index into [240,260,280,320,380,420,450,480]
  const [vmrUnderIdx, setVmrUnderIdx] = useState(2); // index into [160,175,190,210,240,270,300,340,380]
  const [vmrDelayIdx, setVmrDelayIdx] = useState(4); // index into [0.1,0.5,1,2,3,5,7,10]
  const [vmrPeek, setVmrPeek] = useState<0 | 1 | 2 | 3>(0);
  const vmrPeekRef = useRef<number | null>(null);
  const [activeLine, setActiveLine] = useState<1 | 2>(1);
  const [delayCounting, setDelayCounting] = useState(false);

  // Meters
  const [hours, setHours] = useState(124.5);
  const [kwh, setKwh] = useState(14258.6);
  const [impPulse, setImpPulse] = useState(false);

  // Thermostat / AC
  const [setTemp, setSetTemp] = useState(22.0);
  const [roomTemp] = useState(24.5);
  const [acTemp, setAcTemp] = useState(24);
  const [thermoPower, setThermoPower] = useState(true);
  const [thermoMode, setThermoMode] = useState<'cool' | 'heat' | 'fan'>('cool');

  // Air cooler / heaters / cooktop / boiler / washer
  const [fanOn, setFanOn] = useState(true);
  const [pumpOn, setPumpOn] = useState(false);
  const [heaterDial, setHeaterDial] = useState(0.65);
  const [boilerSet, setBoilerSet] = useState(65);
  const [boilerTemp, setBoilerTemp] = useState(54);
  const [q1000, setQ1000] = useState(true);
  const [q2000, setQ2000] = useState(false);
  const [cookPower, setCookPower] = useState(false);
  const [cookLevel, setCookLevel] = useState(5);
  const [washProg, setWashProg] = useState(0);
  const [washRunning, setWashRunning] = useState(false);
  const [washMins, setWashMins] = useState(105);
  const [chimeFlash, setChimeFlash] = useState(false);

  // Batch 2 device states
  const [dialA, setDialA] = useState(2);
  const [dialB, setDialB] = useState(2);
  const [fuseOk, setFuseOk] = useState<[boolean, boolean]>([true, true]);
  const [selectorPos, setSelectorPos] = useState<0 | 1 | 2>(1); // 0=AUTO, 1=0, 2=MAN
  const [atsMode, setAtsMode] = useState<'auto' | 'manual'>('auto');
  const [atsSource, setAtsSource] = useState<0 | 1 | 2>(1); // 0=I(A), 1=0, 2=II(B)
  const [timerSlider, setTimerSlider] = useState<0 | 1 | 2>(1); // 0=ON, 1=AUTO, 2=OFF
  const [timerDeg, setTimerDeg] = useState(0);
  const [screenPage, setScreenPage] = useState(0);
  const [coupled, setCoupled] = useState(false);
  const [buzzerActive, setBuzzerActive] = useState(false);
  const [batSoc, setBatSoc] = useState(98);
  const [ssrIn, setSsrIn] = useState(false);

  // Batch 3 device states
  const [gang3On, setGang3On] = useState(false);
  const [dimmerLevel, setDimmerLevel] = useState(6); // 0..10
  const [fanSpeed, setFanSpeed] = useState(0); // 0..5
  const [pirActive, setPirActive] = useState(false);
  const [isNight, setIsNight] = useState(true);
  const [timerHour, setTimerHour] = useState(12);
  const [timerMin, setTimerMin] = useState(30);
  const [timerDayIdx, setTimerDayIdx] = useState(0);
  const [timerManual, setTimerManual] = useState<'auto' | 'on' | 'off'>('auto');
  const [vp2Menu, setVp2Menu] = useState<0 | 1 | 2 | 3>(0); // 0=Live, 1=U>, 2=U<, 3=I>
  const [vp2Over, setVp2Over] = useState(260);
  const [vp2Under, setVp2Under] = useState(170);
  const [vp2Amp, setVp2Amp] = useState(63);
  const [delayStep, setDelayStep] = useState(1); // 0=10s, 1=1m, 2=3m, 3=5m
  const [fuseOpen, setFuseOpen] = useState(false);
  const [kwh1p, setKwh1p] = useState(142.8);
  const [kwh3pDin, setKwh3pDin] = useState(1482.5);
  const [overloadTest, setOverloadTest] = useState(false);
  const delayTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (delayTimerRef.current) window.clearTimeout(delayTimerRef.current);
      if (vmrPeekRef.current) window.clearTimeout(vmrPeekRef.current);
    };
  }, []);

  // Live hour meter ticking while powered
  useEffect(() => {
    if (catalogId !== 'hour-meter-din' || !powered) return;
    const t = window.setInterval(() => {
      setHours((h) => +(h + 0.1).toFixed(1));
    }, 3000);
    return () => window.clearInterval(t);
  }, [catalogId, powered]);

  // Live energy meter pulse & kWh increment while powered
  useEffect(() => {
    if (
      (catalogId !== 'iraq-energy-meter-3p-wall' &&
        catalogId !== 'energy-meter-1p' &&
        catalogId !== 'energy-meter-3p-din') ||
      !powered
    )
      return;
    const t = window.setInterval(() => {
      setImpPulse(true);
      if (catalogId === 'energy-meter-1p') setKwh1p((v) => +(v + 0.1).toFixed(1));
      else if (catalogId === 'energy-meter-3p-din') setKwh3pDin((v) => +(v + 0.1).toFixed(1));
      else setKwh((v) => +(v + 0.1).toFixed(1));
      window.setTimeout(() => setImpPulse(false), 180);
    }, 1500);
    return () => window.clearInterval(t);
  }, [catalogId, powered]);

  // Boiler heating drift when powered and below setpoint
  useEffect(() => {
    if (catalogId !== 'water-heater-boiler' || !powered) return;
    const t = window.setInterval(() => {
      setBoilerTemp((cur) => {
        if (cur < boilerSet) return Math.min(boilerSet, cur + 1);
        if (cur > boilerSet) return Math.max(boilerSet, cur - 1);
        return cur;
      });
    }, 1800);
    return () => window.clearInterval(t);
  }, [catalogId, powered, boilerSet]);

  // Washing machine countdown when running
  useEffect(() => {
    if (catalogId !== 'washing-machine-front' || !powered || !washRunning) return;
    const t = window.setInterval(() => {
      setWashMins((m) => (m > 0 ? m - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [catalogId, powered, washRunning]);

  const emitState = (on: boolean, extra?: Record<string, unknown>) => {
    onOutputChange?.(on);
    onStateChange?.({ isOn: on, ...extra });
  };

  if (!item || !meta) return null;

  const isRear = view === 'rear' && item.images.length > 1;
  const cursorCls = interactive ? 'cursor-pointer' : 'pointer-events-none';
  const ptrEvt: React.CSSProperties = interactive ? {} : { pointerEvents: 'none' };

  const formatWashTime = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;

  const toggleLever = (heavy = true) => {
    if (!interactive) return;
    soundEngine.playClick(heavy);
    const next = !isOn;
    setIsOn(next);
    if (next) setTripped(false);
    emitState(next);
    onToggleAction?.();
  };

  const triggerRccbTest = () => {
    if (!interactive) return;
    soundEngine.playEmergencyLatch(true);
    setIsOn(false);
    setTripped(true);
    emitState(false, { tripped: true });
    onToggleAction?.();
  };

  const renderOverlay = () => {
    if (isRear) return null;

    switch (catalogId) {
      /* ── MCB 1P+N Slim C16 ── */
      case 'mcb-1pn-slim':
        return (
          <>
            {/* Opaque inner cavity masking the static printed lever & barrel */}
            <div
              style={{
                ...pctBox(43.7, 39.8, 12.85, 18.2),
                background: 'linear-gradient(180deg, #1b2024 0%, #2a3136 45%, #15191c 100%)',
                boxShadow: 'inset 0 3px 6px rgba(0,0,0,0.75)',
              }}
              className="rounded-[2px] overflow-hidden pointer-events-none"
            >
              {/* Moving inner drum barrel with ON/OFF window */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  height: '64%',
                  top: isOn ? '4%' : '20%',
                  background: isOn
                    ? 'linear-gradient(180deg, #4b5359 0%, #636b72 30%, #3d4449 100%)'
                    : 'linear-gradient(180deg, #3c4348 0%, #596168 45%, #2f3539 100%)',
                  boxShadow: '0 2px 5px rgba(0,0,0,0.6)',
                  transition: 'top 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                }}
              >
                {/* Status strip inside the barrel */}
                <div
                  style={{
                    position: 'absolute',
                    left: '6%',
                    right: '6%',
                    height: '24%',
                    top: isOn ? '64%' : '8%',
                  }}
                >
                  <BreakerStripSvg
                    label={isOn ? 'ON' : 'OFF'}
                    color={isOn ? '#dc2626' : '#059669'}
                    glow={isOn}
                  />
                </div>
              </div>
            </div>

            {/* Interactive full-slot hit target + solid 3D molded lever bar */}
            <button
              type="button"
              aria-label={isOn ? 'فصل القاطع' : 'تشغيل القاطع'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(true);
              }}
              style={{
                ...pctBox(38.4, 39.8, 23.6, 18.4),
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 p-0 focus:outline-none`}
            >
              {/* Solid 3D molded dark-grey handle traveling UP (ON) <-> DOWN (OFF) */}
              <div
                style={{
                  position: 'absolute',
                  left: '1%',
                  right: '1%',
                  height: '25%',
                  top: isOn ? '6%' : '68%',
                  borderRadius: '3px',
                  background: isOn
                    ? 'linear-gradient(180deg, #6e777e 0%, #535b61 48%, #3b4146 100%)'
                    : 'linear-gradient(180deg, #677077 0%, #4d555b 50%, #373d42 100%)',
                  boxShadow: isOn
                    ? '0 4px 7px rgba(0,0,0,0.6), inset 0 1px 1px rgba(255,255,255,0.35)'
                    : '0 3px 6px rgba(0,0,0,0.55), inset 0 1px 1px rgba(255,255,255,0.3)',
                  border: '1px solid #2e3438',
                  transition: 'top 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                }}
              />
            </button>

            {/* Small indicator flag window next to C16 */}
            <div
              style={{
                ...pctBox(52.68, 59.67, 6.03, 2.08),
                backgroundColor: isOn ? '#ef4444' : '#10b981',
                boxShadow: isOn ? '0 0 6px rgba(239,68,68,0.85)' : 'inset 0 1px 1px rgba(0,0,0,0.35)',
                transition: 'background-color 140ms ease',
              }}
              className="rounded-[2px] pointer-events-none"
            />
          </>
        );

      /* ── MCB 3P C40 ── */
      case 'mcb-3p':
        return (
          <>
            {/* Opaque dark inner cavity covering all 3 pole slots */}
            <div
              style={{
                ...pctBox(24.3, 43.2, 51.4, 21.8),
                background: 'linear-gradient(180deg, #1b2024 0%, #2a3136 50%, #15191c 100%)',
                boxShadow: 'inset 0 3px 6px rgba(0,0,0,0.75)',
              }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
            >
              {/* Moving inner drum across all 3 poles */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  height: '58%',
                  top: isOn ? '6%' : '22%',
                  background: 'linear-gradient(180deg, #4f575d 0%, #636c73 35%, #3b4247 100%)',
                  boxShadow: '0 2px 5px rgba(0,0,0,0.6)',
                  transition: 'top 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                }}
              />
            </div>

            {/* Matching white housing ribs separating the 3 poles */}
            {[
              { l: 37.3, w: 8.25 },
              { l: 54.45, w: 8.25 },
            ].map((rib, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(rib.l, 43.1, rib.w, 22.0),
                  background: 'linear-gradient(90deg, #c9cac4 0%, #e1e2dc 18%, #dcddd7 82%, #bdbeb8 100%)',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6), 0 0 2px rgba(0,0,0,0.2)',
                }}
                className="pointer-events-none rounded-[2px]"
              />
            ))}

            {/* Pole indicator windows (4 slim green/red slots embedded in the ribs) */}
            {[24.33, 39.83, 57.0, 74.17].map((left, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(left, 48.8, i === 0 || i === 3 ? 1.55 : 3.25, 3.6),
                  backgroundColor: isOn ? '#ef4444' : '#15803d',
                  boxShadow: isOn ? '0 0 5px rgba(239,68,68,0.85)' : 'inset 0 1px 1px rgba(0,0,0,0.35)',
                  transition: 'background-color 140ms ease',
                }}
                className="pointer-events-none rounded-[1px]"
              />
            ))}

            {/* Crisp I ON / O OFF status labels inside center/right pole cavities */}
            {[45.8, 62.9].map((left, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(left, isOn ? 55.0 : 45.2, 8.5, 3.0),
                  transition: 'top 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                }}
                className="pointer-events-none"
              >
                <ScreenSvg viewBox="0 0 52 14">
                  <text
                    x="26"
                    y="7.4"
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={isOn ? '#fca5a5' : '#e2e8f0'}
                    fontFamily="ui-sans-serif, system-ui, sans-serif"
                    fontWeight="700"
                    fontSize="8.2"
                  >
                    {isOn ? 'I ON' : 'O OFF'}
                  </text>
                </ScreenSvg>
              </div>
            ))}

            {/* Interactive full-width hit target + solid 3D tie-bar handle */}
            <button
              type="button"
              aria-label={isOn ? 'فصل القاطع الثلاثي' : 'تشغيل القاطع الثلاثي'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(true);
              }}
              style={{
                ...pctBox(23.8, 42.6, 52.4, 24.4),
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 p-0 focus:outline-none`}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '1%',
                  right: '1%',
                  height: '32%',
                  top: isOn ? '8%' : '62%',
                  borderRadius: '3px',
                  background: 'linear-gradient(180deg, #6e777e 0%, #525a60 45%, #3a4045 100%)',
                  boxShadow: '0 4px 8px rgba(0,0,0,0.6), inset 0 1px 1px rgba(255,255,255,0.35)',
                  border: '1px solid #2b3034',
                  transition: 'top 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                }}
              >
                {/* Raised center grip bar matching the photo */}
                <div
                  style={{
                    position: 'absolute',
                    left: '21%',
                    right: '21%',
                    top: '-6%',
                    bottom: '-6%',
                    borderRadius: '3px',
                    background: 'linear-gradient(180deg, #747d85 0%, #565e64 52%, #3d4348 100%)',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.4)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: '14%',
                    padding: '0 6%',
                  }}
                >
                  <span className="block w-full h-[1px] bg-black/35" />
                  <span className="block w-full h-[1px] bg-black/35" />
                </div>
              </div>
            </button>
          </>
        );

      /* ── RCCB 4P Blue Lever ── */
      case 'rccb-4p-blue':
        return (
          <>
            {/* Opaque dark inner cavity behind the two blue RCCB toggles */}
            <div
              style={{
                ...pctBox(53.2, 42.5, 19.6, 14.5),
                background: 'linear-gradient(180deg, #162230 0%, #1d2c3d 50%, #101924 100%)',
                boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.7)',
              }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
            >
              {/* Two moving blue inner drums */}
              {[0, 58].map((leftPct, i) => (
                <div
                  key={i}
                  style={{
                    position: 'absolute',
                    left: `${leftPct}%`,
                    width: '42%',
                    height: '72%',
                    top: isOn ? '10%' : '20%',
                    background: 'linear-gradient(180deg, #2563eb 0%, #1d4ed8 55%, #1e40af 100%)',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.55)',
                    transition: 'top 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      left: '8%',
                      right: '8%',
                      height: '34%',
                      top: isOn ? '58%' : '8%',
                    }}
                  >
                    <ScreenSvg viewBox="0 0 40 14">
                      <text
                        x="20"
                        y="7.4"
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#ffffff"
                        fontFamily="ui-sans-serif, system-ui, sans-serif"
                        fontWeight="800"
                        fontSize="8.6"
                      >
                        {isOn ? 'I-ON' : 'O-OFF'}
                      </text>
                    </ScreenSvg>
                  </div>
                </div>
              ))}
            </div>

            {/* White center housing divider rib */}
            <div
              style={{
                ...pctBox(61.55, 42.4, 3.05, 14.8),
                background: 'linear-gradient(90deg, #d1d4d0 0%, #e7e8e4 25%, #e2e3df 75%, #c7c9c5 100%)',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.65)',
              }}
              className="pointer-events-none rounded-[1px]"
            />

            {/* Interactive full-slot hit target + solid 3D blue handle bar */}
            <button
              type="button"
              aria-label={isOn ? 'فصل قاطع التسريب' : 'تشغيل قاطع التسريب'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(true);
              }}
              style={{
                ...pctBox(51.8, 42.0, 22.3, 16.0),
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 p-0 focus:outline-none`}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '1%',
                  right: '1%',
                  height: '30%',
                  top: isOn ? '5%' : '62%',
                  borderRadius: '3px',
                  background: 'linear-gradient(180deg, #60a5fa 0%, #2563eb 38%, #1d4ed8 100%)',
                  border: '1px solid #1e3a8a',
                  boxShadow: '0 4px 8px rgba(0,0,0,0.52), inset 0 1px 1px rgba(255,255,255,0.5)',
                  transition: 'top 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: '18%',
                    right: '18%',
                    top: '-6%',
                    bottom: '-6%',
                    borderRadius: '2px',
                    background: 'linear-gradient(180deg, #60a5fa 0%, #2b6ee6 50%, #1d4ed8 100%)',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.45)',
                  }}
                />
              </div>
            </button>

            <button
              type="button"
              aria-label="اختبار الفصل (T)"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                triggerRccbTest();
              }}
              style={{ ...pctBox(28.83, 59.82, 5.92, 6.03), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-sm active:scale-90 transition-transform focus:outline-none`}
            />
            <div
              style={{
                ...pctBox(65.58, 61.94, 5.92, 1.45),
                backgroundColor: isOn ? '#ef4444' : '#16a34a',
                boxShadow: tripped ? '0 0 8px rgba(239,68,68,0.9)' : 'inset 0 1px 1px rgba(0,0,0,0.3)',
                transition: 'background-color 140ms ease',
              }}
              className="rounded-[2px] pointer-events-none"
            />
          </>
        );

      /* ── SPD 3P+N Surge Protector ── */
      case 'spd-3pn': {
        const slots = [30.42, 42.0, 53.5, 65.0];
        return (
          <>
            {slots.map((left, i) => {
              const ok = spdOk[i];
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={`خرطوشة SPD ${i + 1}`}
                  onPointerDown={stopEv}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!interactive) return;
                    if (ok) soundEngine.playSpdSurge();
                    else soundEngine.playFuseLatch(true);
                    setSpdOk((prev) => {
                      const next: [boolean, boolean, boolean, boolean] = [...prev];
                      next[i] = !next[i];
                      return next;
                    });
                  }}
                  style={{
                    ...pctBox(left, 49.35, 5.25, 3.6),
                    backgroundColor: ok ? 'rgba(22,163,74,0.12)' : '#dc2626',
                    boxShadow: ok ? 'none' : '0 0 8px rgba(220,38,38,0.85)',
                    ...ptrEvt,
                  }}
                  className={`${cursorCls} border-0 rounded-[2px] flex items-center justify-center focus:outline-none`}
                >
                  {!ok && (
                    <span className="text-[7px] font-bold text-white leading-none select-none">✕</span>
                  )}
                </button>
              );
            })}
          </>
        );
      }

      /* ── 3P+N Voltage & Current Protector 63A ── */
      case 'voltage-protector-3p':
        return (
          <>
            <div
              style={{
                ...pctBox(36.0, 32.8, 28.1, 27.3),
                backgroundColor: '#050505',
              }}
              className="rounded-[2px] overflow-hidden pointer-events-none"
              dir="ltr"
            >
              {powered && (
                <ScreenSvg viewBox="0 0 120 88">
                  <text x="72" y="13" textAnchor="end" dominantBaseline="central" fill="#ff2a2a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="19">{setMode ? vpLimit : '224'}</text>
                  <text x="112" y="13" textAnchor="end" dominantBaseline="central" fill="rgba(255,255,255,0.88)" fontFamily="ui-sans-serif, sans-serif" fontWeight="600" fontSize="11.5">L1 V</text>
                  <text x="72" y="34" textAnchor="end" dominantBaseline="central" fill="#ff2a2a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="19">{setMode ? 'SET' : '226'}</text>
                  <text x="112" y="34" textAnchor="end" dominantBaseline="central" fill="rgba(255,255,255,0.88)" fontFamily="ui-sans-serif, sans-serif" fontWeight="600" fontSize="11.5">L2 V</text>
                  <text x="72" y="55" textAnchor="end" dominantBaseline="central" fill="#ff2a2a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="19">225</text>
                  <text x="112" y="55" textAnchor="end" dominantBaseline="central" fill="rgba(255,255,255,0.88)" fontFamily="ui-sans-serif, sans-serif" fontWeight="600" fontSize="11.5">L3 V</text>
                  <text x="72" y="76" textAnchor="end" dominantBaseline="central" fill="#22ff55" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="19">{isOn ? '18.5' : '0.0'}</text>
                  <text x="104" y="76" textAnchor="end" dominantBaseline="central" fill="rgba(255,255,255,0.88)" fontFamily="ui-sans-serif, sans-serif" fontWeight="600" fontSize="11.5">A</text>
                </ScreenSvg>
              )}
            </div>
            {/* - / SET / + */}
            <button
              type="button"
              aria-label="خفض القيمة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                setVpLimit((v) => Math.max(230, v - 5));
              }}
              style={{ ...pctBox(36.0, 64.4, 10.0, 6.7), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 active:bg-black/15 rounded`}
            />
            <button
              type="button"
              aria-label="ضبط SET"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                setSetMode((s) => !s);
              }}
              style={{ ...pctBox(45.0, 64.4, 9.1, 6.7), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 active:bg-black/15 rounded`}
            />
            <button
              type="button"
              aria-label="رفع القيمة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                setVpLimit((v) => Math.min(280, v + 5));
              }}
              style={{ ...pctBox(54.0, 64.3, 9.6, 6.8), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 active:bg-black/15 rounded`}
            />
          </>
        );

      /* ── 3-Phase Voltage Monitoring Relay (transparent PNG) ── */
      case 'voltage-monitoring-relay-3p': {
        const overSteps = [240, 260, 280, 320, 380, 420, 450, 480];
        const underSteps = [160, 175, 190, 210, 240, 270, 300, 340, 380];
        const delaySteps = [0.1, 0.5, 1, 2, 3, 5, 7, 10];
        const vmrOver = overSteps[vmrOverIdx];
        const vmrUnder = underSteps[vmrUnderIdx];
        const vmrDelay = delaySteps[vmrDelayIdx];

        const faultOver = 234 > vmrOver;
        const faultUnder = 231 < vmrUnder;
        const relayOk = powered && !faultOver && !faultUnder;

        const peekMenu = (m: 1 | 2 | 3) => {
          setVmrPeek(m);
          if (vmrPeekRef.current) window.clearTimeout(vmrPeekRef.current);
          vmrPeekRef.current = window.setTimeout(() => setVmrPeek(0), 2200);
        };

        const stepOver = (delta: 1 | -1) => {
          setVmrOverIdx((i) => (i + delta + overSteps.length) % overSteps.length);
          peekMenu(1);
        };
        const stepUnder = (delta: 1 | -1) => {
          setVmrUnderIdx((i) => (i + delta + underSteps.length) % underSteps.length);
          peekMenu(2);
        };
        const stepDelay = (delta: 1 | -1) => {
          setVmrDelayIdx((i) => (i + delta + delaySteps.length) % delaySteps.length);
          peekMenu(3);
        };

        const activeScreen = vmrMenu !== 0 ? vmrMenu : vmrPeek;
        const screenVals: [string, string, string] = !powered
          ? ['', '', '']
          : activeScreen === 1
          ? ['UHi', String(vmrOver), 'SET']
          : activeScreen === 2
          ? ['ULo', String(vmrUnder), 'SET']
          : activeScreen === 3
          ? ['dLY', String(vmrDelay), 'SEC']
          : ['231', '232', '234'];

        const overAngle = -130 + (vmrOverIdx / (overSteps.length - 1)) * 260;
        const underAngle = -130 + (vmrUnderIdx / (underSteps.length - 1)) * 260;
        const delayAngle = -130 + (vmrDelayIdx / (delaySteps.length - 1)) * 260;

        return (
          <>
            {/* 3 red 7-segment boxes — settings appear strictly INSIDE these 3 screens */}
            {[31.8, 44.5, 57.3].map((left, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(left, 37.0, 11.4, 6.4),
                  backgroundColor: powered ? '#1f0404' : '#120808',
                  boxShadow:
                    powered && activeScreen !== 0 && i === 1
                      ? 'inset 0 0 0 1px rgba(255,90,90,0.65)'
                      : 'none',
                }}
                className="overflow-hidden rounded-[2px] pointer-events-none"
                dir="ltr"
              >
                {powered && (
                  <ScreenSvg viewBox="0 0 64 34">
                    <text
                      x="32"
                      y="17.5"
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={activeScreen !== 0 && i === 1 ? '#ffe066' : '#ff2c2c'}
                      fontFamily="ui-monospace, monospace"
                      fontWeight="700"
                      fontSize="24"
                    >
                      {screenVals[i]}
                    </text>
                  </ScreenSvg>
                )}
              </div>
            ))}
            {/* 5 LEDs (strictly dark when not powered) */}
            {[
              { cx: 34.84, on: powered && faultOver, color: '#ef4444' },
              { cx: 42.38, on: powered && faultUnder, color: '#ef4444' },
              { cx: 49.8, on: false, color: '#f59e0b' },
              { cx: 57.24, on: false, color: '#f59e0b' },
              { cx: 64.79, on: relayOk, color: '#22c55e' },
            ].map((led, i) => (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: `${led.cx}%`,
                  top: '47.66%',
                  width: '2.2%',
                  height: '2.2%',
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: led.on ? led.color : 'rgba(15,23,42,0.5)',
                  boxShadow: led.on ? `0 0 9px ${led.color}` : 'none',
                }}
                className="rounded-full pointer-events-none"
              />
            ))}
            {/* 3 solid 3D rotating slotted rotary trimmers (click / drag / wheel) */}
            <RotaryDial3D
              ariaLabel="ضبط أعلى جهد U>"
              style={{
                position: 'absolute',
                left: '35.94%',
                top: '55.32%',
                width: '4.1%',
                height: '4.1%',
                transform: 'translate(-50%, -50%)',
              }}
              angleDeg={overAngle}
              interactive={interactive}
              knobColor="light"
              pointerColor="#dc2626"
              onStep={stepOver}
            />
            <RotaryDial3D
              ariaLabel="ضبط أقل جهد U<"
              style={{
                position: 'absolute',
                left: '45.75%',
                top: '55.32%',
                width: '4.1%',
                height: '4.1%',
                transform: 'translate(-50%, -50%)',
              }}
              angleDeg={underAngle}
              interactive={interactive}
              knobColor="light"
              pointerColor="#dc2626"
              onStep={stepUnder}
            />
            <RotaryDial3D
              ariaLabel="ضبط زمن التأخير DELAY"
              style={{
                position: 'absolute',
                left: '55.66%',
                top: '55.32%',
                width: '4.1%',
                height: '4.1%',
                transform: 'translate(-50%, -50%)',
              }}
              angleDeg={delayAngle}
              interactive={interactive}
              knobColor="light"
              pointerColor="#d97706"
              onStep={stepDelay}
            />
            {/* SET button cycles edit mode directly inside the 3 red screens */}
            <button
              type="button"
              aria-label="زر SET"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                soundEngine.playTouchBeep();
                setVmrMenu((m) => ((m + 1) % 4) as 0 | 1 | 2 | 3);
              }}
              style={{ ...pctBox(62.4, 53.6, 3.6, 3.6), ...ptrEvt }}
              className={`${cursorCls} rounded-full bg-transparent border-0 active:scale-90 transition-transform`}
            />
            {/* Up ▲ / Down ▼ buttons adjust active SET parameter right inside the screen */}
            <button
              type="button"
              aria-label="زيادة القيمة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                soundEngine.playTouchBeep();
                if (vmrMenu === 1) stepOver(1);
                else if (vmrMenu === 2) stepUnder(1);
                else if (vmrMenu === 3) stepDelay(1);
                else setVmrMenu(1);
              }}
              style={{ ...pctBox(66.0, 51.8, 3.0, 2.5), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/15`}
            />
            <button
              type="button"
              aria-label="تقليل القيمة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                soundEngine.playTouchBeep();
                if (vmrMenu === 1) stepOver(-1);
                else if (vmrMenu === 2) stepUnder(-1);
                else if (vmrMenu === 3) stepDelay(-1);
                else setVmrMenu(2);
              }}
              style={{ ...pctBox(66.0, 54.9, 3.0, 2.5), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/15`}
            />
          </>
        );
      }

      /* ── Modular Contactor 2P 25A ── */
      case 'modular-contactor-2p': {
        const closed = powered && isOn;
        return (
          <button
            type="button"
            aria-label={closed ? 'فصل الكونتكتر' : 'تغذية ملف الكونتكتر'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playRelayClack();
              const next = !isOn;
              setIsOn(next);
              emitState(next);
              onToggleAction?.();
            }}
            style={{ ...pctBox(57.2, 47.6, 4.8, 4.8), ...ptrEvt }}
            className={`${cursorCls} bg-transparent border-0 overflow-hidden rounded-[2px] flex flex-col justify-center`}
          >
            <span
              className="block w-full h-full transition-colors duration-150"
              style={{
                background: closed
                  ? 'linear-gradient(180deg, #dc2626 0% 55%, #b91c1c 55% 100%)'
                  : 'linear-gradient(180deg, #e2e8f0 0% 55%, #cbd5e1 55% 100%)',
                boxShadow: closed ? 'inset 0 0 4px rgba(255,255,255,0.4)' : 'none',
              }}
            />
          </button>
        );
      }

      /* ── Impulse Relay 16A ── */
      case 'impulse-relay-230v':
        return (
          <button
            type="button"
            aria-label={isOn ? 'إيقاف الريلاي النبضي' : 'تشغيل الريلاي النبضي'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playRelayClack();
              const next = !isOn;
              setIsOn(next);
              emitState(next);
              onToggleAction?.();
            }}
            style={{
              ...pctBox(37.4, 46.1, 4.9, 8.2),
              ...ptrEvt,
            }}
            className={`${cursorCls} bg-transparent border-0 p-0 rounded-[2px] overflow-hidden`}
          >
            <SlideTrackKnob
              trackBg="linear-gradient(180deg, #3b1907 0%, #5e2c11 50%, #2a1104 100%)"
              knobTop="#fb923c"
              knobMid="#ea580c"
              knobBot="#c2410c"
              knobBorder="#7c2d12"
              positionFrac={isOn ? 0 : 1}
              knobHeightPct={52}
            />
          </button>
        );

      /* ── DIN Start/Stop Push Button Station ── */
      case 'din-start-stop-button':
        return (
          <>
            <button
              type="button"
              aria-label="زر تشغيل (I)"
              onPointerDown={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                setPressingA(true);
                soundEngine.playClick(false);
                emitState(true);
                onToggleAction?.();
              }}
              onPointerUp={() => setPressingA(false)}
              onPointerLeave={() => setPressingA(false)}
              style={{
                ...pctBox(40.4, 33.75, 19.31, 14.42),
                transform: pressingA ? 'scale(0.95)' : 'scale(1)',
                transition: 'transform 80ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} rounded bg-transparent border-0 ${pressingA ? 'bg-black/20' : ''}`}
            />
            <button
              type="button"
              aria-label="زر إيقاف (O)"
              onPointerDown={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                setPressingB(true);
                soundEngine.playClick(false);
                emitState(false);
                onToggleAction?.();
              }}
              onPointerUp={() => setPressingB(false)}
              onPointerLeave={() => setPressingB(false)}
              style={{
                ...pctBox(40.63, 53.33, 19.2, 14.5),
                transform: pressingB ? 'scale(0.95)' : 'scale(1)',
                transition: 'transform 80ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} rounded bg-transparent border-0 ${pressingB ? 'bg-black/20' : ''}`}
            />
          </>
        );

      /* ── Pilot Lamp Red L1/R ── */
      case 'pilot-lamp-red-l1':
        return (
          <div
            style={{
              ...pctBox(35.27, 39.17, 28.57, 23.08),
              background: powered
                ? 'radial-gradient(circle at 46% 42%, rgba(255,190,170,0.92) 0%, rgba(255,48,38,0.82) 38%, rgba(220,38,38,0.4) 70%, transparent 100%)'
                : 'radial-gradient(circle, rgba(20,0,0,0.45) 0%, transparent 80%)',
              boxShadow: powered ? '0 0 28px rgba(239,68,68,0.88)' : 'none',
              transition: 'all 180ms ease',
            }}
            className="rounded-full pointer-events-none"
          />
        );

      /* ── Iraq Auto Changeover Digital 40A ── */
      case 'iraq-auto-changeover-digital': {
        const switchLine = () => {
          if (!interactive) return;
          soundEngine.playRelayClack();
          const next: 1 | 2 = activeLine === 1 ? 2 : 1;
          setDelayCounting(true);
          setActiveLine(next);
          if (delayTimerRef.current) window.clearTimeout(delayTimerRef.current);
          delayTimerRef.current = window.setTimeout(() => setDelayCounting(false), 900);
        };
        return (
          <>
            <button
              type="button"
              aria-label="التبديل بين LINE 1 و LINE 2"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                switchLine();
              }}
              style={{
                ...pctBox(34.3, 29.2, 31.8, 23.8),
                backgroundColor: powered ? '#170a08' : '#09090b',
                ...ptrEvt,
              }}
              className={`${cursorCls} border-0 p-0 rounded-[2px] overflow-hidden`}
              dir="ltr"
            >
              {powered && (
                <ScreenSvg viewBox="0 0 120 72">
                  <text x="84" y="21" textAnchor="end" dominantBaseline="central" fill="#ff2b2b" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="29">{activeLine === 1 ? '224' : '219'}</text>
                  <text x="106" y="23" textAnchor="end" dominantBaseline="central" fill="rgba(255,255,255,0.8)" fontFamily="ui-sans-serif, sans-serif" fontWeight="600" fontSize="15">V</text>
                  <text x="84" y="51" textAnchor="end" dominantBaseline="central" fill="#22ff55" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="29">{delayCounting ? '0.0' : activeLine === 1 ? '14.2' : '9.8'}</text>
                  <text x="106" y="53" textAnchor="end" dominantBaseline="central" fill="rgba(255,255,255,0.8)" fontFamily="ui-sans-serif, sans-serif" fontWeight="600" fontSize="15">A</text>
                </ScreenSvg>
              )}
            </button>
            {[
              { l: 31.58, t: 56.25, w: 3.33, h: 4.46, on: powered && activeLine === 1, c: '#22c55e' },
              { l: 43.17, t: 56.47, w: 2.92, h: 4.02, on: powered && activeLine === 2, c: '#eab308' },
              { l: 54.67, t: 56.58, w: 2.58, h: 3.91, on: powered && delayCounting, c: '#f97316' },
              { l: 65.58, t: 56.14, w: 3.42, h: 4.69, on: powered && !delayCounting, c: '#3b82f6' },
            ].map((led, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(led.l, led.t, led.w, led.h),
                  backgroundColor: led.on ? led.c : 'rgba(15,23,42,0.55)',
                  boxShadow: led.on ? `0 0 12px ${led.c}` : 'none',
                }}
                className={`rounded-full pointer-events-none ${led.on && i === 2 ? 'led-blink-fast' : ''}`}
              />
            ))}
          </>
        );
      }

      /* ── Hour Meter DIN ── */
      case 'hour-meter-din':
        return (
          <>
            <div
              style={{ ...pctBox(27.0, 42.65, 47.9, 15.35), backgroundColor: '#98a793' }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
              dir="ltr"
            >
              <ScreenSvg viewBox="0 0 150 48">
                <text x="128" y="25" textAnchor="end" dominantBaseline="central" fill="#141a13" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="30" letterSpacing="1">
                  {hours.toFixed(1).padStart(7, '0')}
                </text>
                <text x="142" y="30" textAnchor="end" dominantBaseline="central" fill="#141a13" fontFamily="ui-sans-serif, sans-serif" fontWeight="700" fontSize="16">
                  h
                </text>
              </ScreenSvg>
            </div>
            <div
              style={{
                ...pctBox(32.92, 63.58, 3.91, 2.75),
                backgroundColor: powered ? '#f59e0b' : '#451a03',
                boxShadow: powered ? '0 0 10px rgba(245,158,11,0.9)' : 'none',
              }}
              className={`rounded-full pointer-events-none ${powered ? 'led-blink-slow' : ''}`}
            />
            <button
              type="button"
              aria-label="تصفير العداد (RST)"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                setHours(0);
              }}
              style={{ ...pctBox(64.5, 62.6, 5.6, 4.4), ...ptrEvt }}
              className={`${cursorCls} rounded-full bg-transparent border-0 active:scale-90`}
            />
          </>
        );

      /* ── 3P 4W Wall Energy Meter ── */
      case 'iraq-energy-meter-3p-wall':
        return (
          <>
            <div
              style={{ ...pctBox(29.8, 22.4, 40.0, 10.0), backgroundColor: '#98a594' }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
              dir="ltr"
            >
              <ScreenSvg viewBox="0 0 160 40">
                <text x="154" y="21" textAnchor="end" dominantBaseline="central" fill="#151a14" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="31" letterSpacing="1.5">
                  {kwh.toFixed(1).padStart(8, '0')}
                </text>
              </ScreenSvg>
            </div>
            <div
              style={{
                ...pctBox(38.28, 37.5, 1.9, 1.67),
                backgroundColor: powered && impPulse ? '#ff2a2a' : '#7f1d1d',
                boxShadow: powered && impPulse ? '0 0 10px #ff2a2a' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            {[51.56, 58.04, 64.29].map((left, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(left, 37.1, 2.25, 1.9),
                  backgroundColor: powered ? '#22c55e' : '#14532d',
                  boxShadow: powered ? '0 0 8px rgba(34,197,94,0.85)' : 'none',
                }}
                className="rounded-full pointer-events-none"
              />
            ))}
          </>
        );

      /* ── Single Wall Switch 1G ── */
      case 'single-switch-1g':
        return (
          <button
            type="button"
            aria-label={isOn ? 'إطفاء المفتاح' : 'تشغيل المفتاح'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              if (!interactive) return;
              const next = !isOn;
              soundEngine.playRockerClick(next);
              setIsOn(next);
              emitState(next);
              onToggleAction?.();
            }}
            style={{
              ...pctBox(44.34, 36.82, 11.52, 26.37),
              boxShadow: isOn
                ? 'inset 0 8px 14px rgba(15,23,42,0.16)'
                : 'inset 0 -8px 14px rgba(15,23,42,0.16)',
              transform: isOn ? 'perspective(220px) rotateX(8deg)' : 'perspective(220px) rotateX(-8deg)',
              transition: 'all 120ms ease',
              ...ptrEvt,
            }}
            className={`${cursorCls} bg-transparent border-0 rounded-[3px]`}
          />
        );

      /* ── Double Wall Switch 2G ── */
      case 'double-switch-2g':
        return (
          <>
            <button
              type="button"
              aria-label="المفتاح الأول"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                const next = !isOn;
                soundEngine.playRockerClick(next);
                setIsOn(next);
                emitState(next, { gang2On });
                onToggleAction?.();
              }}
              style={{
                ...pctBox(36.23, 32.23, 12.01, 35.64),
                boxShadow: isOn
                  ? 'inset 0 8px 14px rgba(15,23,42,0.18)'
                  : 'inset 0 -8px 14px rgba(15,23,42,0.16)',
                transform: isOn ? 'perspective(240px) rotateX(8deg)' : 'perspective(240px) rotateX(-8deg)',
                transition: 'all 120ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 rounded-[3px]`}
            />
            <button
              type="button"
              aria-label="المفتاح الثاني"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                const next = !gang2On;
                soundEngine.playRockerClick(next);
                setGang2On(next);
                emitState(isOn, { gang2On: next });
                onToggleAction?.();
              }}
              style={{
                ...pctBox(51.95, 32.13, 11.91, 35.64),
                boxShadow: gang2On
                  ? 'inset 0 8px 14px rgba(15,23,42,0.18)'
                  : 'inset 0 -8px 14px rgba(15,23,42,0.16)',
                transform: gang2On ? 'perspective(240px) rotateX(8deg)' : 'perspective(240px) rotateX(-8deg)',
                transition: 'all 120ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 rounded-[3px]`}
            />
          </>
        );

      /* ── Digital Room Thermostat ── */
      case 'room-thermostat':
        return (
          <>
            <div
              style={{
                ...pctBox(26.95, 27.25, 46.29, 33.3),
                backgroundColor: powered && thermoPower ? 'rgba(232,243,255,0.94)' : 'rgba(203,213,225,0.94)',
                boxShadow: powered && thermoPower ? 'inset 0 0 14px rgba(147,197,253,0.45)' : 'none',
              }}
              className="pointer-events-none overflow-hidden rounded-[3px]"
              dir="ltr"
            >
              {powered && thermoPower && (
                <ScreenSvg viewBox="0 0 140 100">
                  <text x="98" y="37" textAnchor="end" dominantBaseline="central" fill="#0f172a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="48">{roomTemp.toFixed(1)}</text>
                  <text x="128" y="23" textAnchor="end" dominantBaseline="central" fill="#0f172a" fontFamily="ui-sans-serif, sans-serif" fontWeight="700" fontSize="18">°C</text>
                  <text x="12" y="81" textAnchor="start" dominantBaseline="central" fill="#0f172a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="16">SET {setTemp.toFixed(1)}°</text>
                  <text x="128" y="81" textAnchor="end" dominantBaseline="central" fill="#0f172a" fontFamily="ui-sans-serif, sans-serif" fontWeight="800" fontSize="13">{thermoMode.toUpperCase()}</text>
                </ScreenSvg>
              )}
            </div>
            {/* POWER / M / ▲ / ▼ */}
            <button
              type="button"
              aria-label="POWER"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playApplianceBeep(true);
                setThermoPower((p) => !p);
              }}
              style={{ ...pctBox(24.0, 68.9, 12.2, 7.6), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/15`}
            />
            <button
              type="button"
              aria-label="MODE"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playApplianceBeep(false);
                setThermoMode((m) => (m === 'cool' ? 'heat' : m === 'heat' ? 'fan' : 'cool'));
              }}
              style={{ ...pctBox(37.2, 68.9, 12.2, 7.6), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/15`}
            />
            <button
              type="button"
              aria-label="رفع الحرارة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playApplianceBeep(false);
                setSetTemp((t) => Math.min(35, +(t + 0.5).toFixed(1)));
              }}
              style={{ ...pctBox(50.5, 68.9, 12.2, 7.6), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/15`}
            />
            <button
              type="button"
              aria-label="خفض الحرارة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playApplianceBeep(false);
                setSetTemp((t) => Math.max(10, +(t - 0.5).toFixed(1)));
              }}
              style={{ ...pctBox(63.8, 68.9, 12.2, 7.6), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/15`}
            />
          </>
        );

      /* ── LED Bulb E27 12W ── */
      case 'led-bulb-lamp':
        return (
          <div
            style={{
              ...pctBox(27.5, 59.0, 45.0, 31.0),
              background: powered
                ? 'radial-gradient(circle, rgba(255,253,230,0.92) 0%, rgba(254,240,138,0.55) 45%, transparent 78%)'
                : 'none',
              boxShadow: powered ? '0 0 42px 10px rgba(254,249,195,0.85)' : 'none',
              transition: 'all 220ms ease',
            }}
            className="rounded-full pointer-events-none"
          />
        );

      /* ── Ceiling Fan 3-Blade ── */
      case 'ceiling-fan-unit':
        return (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '52.5%',
              width: '72%',
              height: '72%',
              transform: 'translate(-50%, -50%)',
              pointerEvents: 'none',
            }}
            className="flex items-center justify-center"
          >
            {powered && (
              <div
                className="w-full h-full rounded-full rotor-spin-cw"
                style={{
                  background:
                    'conic-gradient(from 0deg, transparent 0deg 35deg, rgba(226,232,240,0.45) 42deg 58deg, transparent 65deg 155deg, rgba(226,232,240,0.45) 162deg 178deg, transparent 185deg 275deg, rgba(226,232,240,0.45) 282deg 298deg, transparent 305deg 360deg)',
                  animationDuration: '0.65s',
                }}
              />
            )}
          </div>
        );

      /* ── Exhaust Fan Vent ── */
      case 'exhaust-fan-vent':
        return (
          <div
            style={{
              ...pctBox(24.22, 25.98, 51.27, 51.27),
              pointerEvents: 'none',
            }}
            className="rounded-full overflow-hidden flex items-center justify-center"
          >
            {powered && (
              <div
                className="w-[90%] h-[90%] rounded-full rotor-spin-cw"
                style={{
                  background:
                    'conic-gradient(from 0deg, transparent 0deg 25deg, rgba(148,163,184,0.34) 30deg 60deg, transparent 65deg 115deg, rgba(148,163,184,0.34) 120deg 150deg, transparent 155deg 205deg, rgba(148,163,184,0.34) 210deg 240deg, transparent 245deg 295deg, rgba(148,163,184,0.34) 300deg 330deg, transparent 335deg 360deg)',
                  animationDuration: '0.45s',
                }}
              />
            )}
          </div>
        );

      /* ── Split AC Indoor Unit ── */
      case 'split-ac-unit':
        return (
          <>
            <button
              type="button"
              aria-label="تغيير درجة التبريد"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playApplianceBeep(false);
                setAcTemp((t) => (t <= 16 ? 30 : t - 1));
              }}
              style={{ ...pctBox(72.5, 40.5, 13.0, 9.0), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 p-0 overflow-hidden`}
              dir="ltr"
            >
              {powered && (
                <ScreenSvg viewBox="0 0 90 40">
                  <text x="45" y="21" textAnchor="middle" dominantBaseline="central" fill="#e0f2fe" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="24">
                    ❄ {acTemp}°
                  </text>
                </ScreenSvg>
              )}
            </button>
            {powered && (
              <div
                style={{ ...pctBox(15.0, 65.5, 70.0, 14.0) }}
                className="pointer-events-none flex justify-around overflow-visible"
              >
                {[0, 0.25, 0.5, 0.75, 1.0].map((d, idx) => (
                  <span
                    key={idx}
                    style={{ animationDelay: `${d}s` }}
                    className="ac-airflow-streak block w-[2px] h-full rounded-full bg-gradient-to-b from-sky-300/80 via-cyan-200/40 to-transparent"
                  />
                ))}
              </div>
            )}
          </>
        );

      /* ── Evaporative Air Cooler ── */
      case 'evaporative-air-cooler':
        return (
          <>
            <button
              type="button"
              aria-label="مفتاح المروحة FAN"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                const next = !fanOn;
                soundEngine.playRockerClick(next);
                setFanOn(next);
              }}
              style={{
                ...pctBox(70.2, 14.5, 3.13, 2.92),
                boxShadow: fanOn && powered ? 'inset 0 -4px 0 rgba(56,189,248,0.85)' : 'none',
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px]`}
            />
            <button
              type="button"
              aria-label="مفتاح المضخة PUMP"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                const next = !pumpOn;
                soundEngine.playRockerClick(next);
                setPumpOn(next);
              }}
              style={{
                ...pctBox(74.89, 14.42, 3.13, 3.0),
                boxShadow: pumpOn && powered ? 'inset 0 -4px 0 rgba(34,211,238,0.85)' : 'none',
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px]`}
            />
            {powered && fanOn && (
              <div
                style={{ ...pctBox(28.0, 26.0, 44.0, 32.0) }}
                className="pointer-events-none flex flex-col justify-around"
              >
                {[0, 0.3, 0.6].map((d, i) => (
                  <span
                    key={i}
                    style={{ animationDelay: `${d}s` }}
                    className={`ac-airflow-streak block w-full h-[2px] rounded-full ${
                      pumpOn ? 'bg-cyan-300/75' : 'bg-sky-200/55'
                    }`}
                  />
                ))}
              </div>
            )}
          </>
        );

      /* ── Electric Water Heater Boiler ── */
      case 'water-heater-boiler': {
        const angle = -125 + ((boilerTemp - 20) / 55) * 250;
        const heating = powered && boilerTemp < boilerSet;
        return (
          <>
            {/* Analog temperature gauge needle overlay */}
            <div
              style={{ ...pctBox(43.3, 58.58, 14.51, 10.75) }}
              className="pointer-events-none flex items-center justify-center"
            >
              <div
                className="w-[2px] h-[36%] bg-slate-900 origin-bottom rounded-full transition-transform duration-500"
                style={{ transform: `translateY(-50%) rotate(${angle}deg)` }}
              />
            </div>
            {/* Rotary temp knob */}
            <RotaryDial3D
              ariaLabel="تدوير ثرموستات السخان"
              style={{ ...pctBox(46.32, 71.92, 9.15, 6.25) }}
              angleDeg={-110 + ((boilerSet - 30) / 45) * 220}
              interactive={interactive}
              knobColor="light"
              pointerColor="#dc2626"
              onStep={(d) => setBoilerSet((s) => Math.max(30, Math.min(75, s + d * 5)))}
            />
            {/* Red HEAT LED */}
            <div
              style={{
                ...pctBox(56.7, 74.75, 1.34, 0.92),
                backgroundColor: heating ? '#ff2a2a' : '#450a0a',
                boxShadow: heating ? '0 0 10px rgba(255,42,42,0.95)' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
          </>
        );
      }

      /* ── Quartz Heater 3-Tube ── */
      case 'quartz-heater-tubes': {
        const tube1 = powered && (q1000 || q2000);
        const tube2 = powered && q2000;
        const tube3 = powered && q2000;
        const glowOp = 0.35 + heaterDial * 0.65;
        return (
          <>
            {[
              { top: 33.48, on: tube1 },
              { top: 47.88, on: tube2 },
              { top: 61.94, on: tube3 },
            ].map((tb, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(21.8, tb.top, 55.9, 3.8),
                  background: tb.on
                    ? `rgba(255,115,20,${glowOp})`
                    : 'rgba(30,41,59,0.52)',
                  boxShadow: tb.on ? `0 0 ${16 + heaterDial * 18}px rgba(255,90,10,${glowOp})` : 'none',
                  transition: 'all 220ms ease',
                }}
                className="rounded-full pointer-events-none"
              />
            ))}
            <RotaryDial3D
              ariaLabel="مقبض MIN/MAX"
              style={{ ...pctBox(70.0, 76.9, 9.0, 8.59) }}
              angleDeg={-100 + heaterDial * 200}
              interactive={interactive}
              knobColor="dark"
              pointerColor="#f97316"
              onStep={(d) => setHeaterDial((v) => Math.max(0.2, Math.min(1, +(v + d * 0.2).toFixed(2))))}
            />
            <button
              type="button"
              aria-label="1000W"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                const next = !q1000;
                soundEngine.playRockerClick(next);
                setQ1000(next);
              }}
              style={{
                ...pctBox(79.83, 79.46, 2.67, 6.14),
                boxShadow: q1000 && powered ? 'inset 0 0 0 1px rgba(251,146,60,0.85)' : 'none',
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px]`}
            />
            <button
              type="button"
              aria-label="2000W"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                const next = !q2000;
                soundEngine.playRockerClick(next);
                setQ2000(next);
              }}
              style={{
                ...pctBox(82.92, 79.46, 2.67, 5.58),
                boxShadow: q2000 && powered ? 'inset 0 0 0 1px rgba(251,146,60,0.85)' : 'none',
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px]`}
            />
            <div
              style={{
                ...pctBox(86.17, 81.25, 1.33, 1.67),
                backgroundColor: powered && (q1000 || q2000) ? '#ff2a2a' : '#450a0a',
                boxShadow: powered && (q1000 || q2000) ? '0 0 10px #ff2a2a' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
          </>
        );
      }

      /* ── Dual-Zone Electric Cooktop ── */
      case 'electric-cooktop-oven': {
        const active = powered && cookPower;
        const glowAlpha = active ? 0.25 + (cookLevel / 9) * 0.65 : 0;
        return (
          <>
            {/* 2000W left ring glow */}
            <div
              style={{
                ...pctBox(14.83, 28.68, 32.75, 43.75),
                background: active
                  ? `radial-gradient(circle, rgba(255,60,15,${glowAlpha}) 0%, rgba(239,68,68,${glowAlpha * 0.65}) 48%, transparent 72%)`
                  : 'none',
                transition: 'all 260ms ease',
              }}
              className="rounded-full pointer-events-none"
            />
            {/* 1000W right ring glow */}
            <div
              style={{
                ...pctBox(59.92, 33.04, 25.08, 33.59),
                background:
                  active && cookLevel >= 5
                    ? `radial-gradient(circle, rgba(255,60,15,${glowAlpha}) 0%, rgba(239,68,68,${glowAlpha * 0.6}) 48%, transparent 72%)`
                    : 'none',
                transition: 'all 260ms ease',
              }}
              className="rounded-full pointer-events-none"
            />
            {/* Small touch display */}
            <div
              style={{ ...pctBox(68.67, 79.02, 7.58, 4.35) }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
              dir="ltr"
            >
              {active && (
                <ScreenSvg viewBox="0 0 44 24">
                  <text x="22" y="12.5" textAnchor="middle" dominantBaseline="central" fill="#ff3b3b" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="20">
                    {cookLevel}
                  </text>
                </ScreenSvg>
              )}
            </div>
            {/* Power / - / + */}
            <button
              type="button"
              aria-label="تشغيل الطباخ"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                setCookPower((p) => !p);
              }}
              style={{ ...pctBox(58.8, 78.2, 4.0, 5.8), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-full`}
            />
            <button
              type="button"
              aria-label="خفض الحرارة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                setCookLevel((v) => Math.max(1, v - 1));
              }}
              style={{ ...pctBox(63.4, 78.2, 4.2, 5.8), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-full`}
            />
            <button
              type="button"
              aria-label="رفع الحرارة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                setCookLevel((v) => Math.min(9, v + 1));
              }}
              style={{ ...pctBox(77.4, 78.2, 4.2, 5.8), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-full`}
            />
          </>
        );
      }

      /* ── Washing Machine 7kg ── */
      case 'washing-machine-front':
        return (
          <>
            {/* Program rotary knob */}
            <RotaryDial3D
              ariaLabel="مقبض البرامج"
              style={{ ...pctBox(44.98, 11.0, 11.05, 7.5) }}
              angleDeg={washProg * 36}
              interactive={interactive}
              knobColor="light"
              pointerColor="#0f172a"
              onStep={(d) => {
                const next = (washProg + d + 6) % 6;
                setWashProg(next);
                setWashMins([105, 160, 75, 45, 30, 15][next]);
              }}
            />
            {/* Dark LED display */}
            <div
              style={{ ...pctBox(65.4, 10.92, 17.3, 5.42), backgroundColor: powered ? '#06070a' : '#09090b' }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
              dir="ltr"
            >
              {powered && (
                <ScreenSvg viewBox="0 0 110 38">
                  <text x="55" y="20" textAnchor="middle" dominantBaseline="central" fill="#f8fafc" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="27">
                    {formatWashTime(washMins)}
                  </text>
                </ScreenSvg>
              )}
            </div>
            {/* START/PAUSE button */}
            <button
              type="button"
              aria-label="تشغيل/إيقاف مؤقت"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playApplianceBeep(true);
                setWashRunning((r) => !r);
              }}
              style={{ ...pctBox(75.5, 16.5, 4.5, 3.0), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded`}
            />
            {/* Spinning drum subtle swirl */}
            {powered && washRunning && (
              <div
                style={{
                  ...pctBox(29.0, 34.0, 42.0, 28.0),
                  background:
                    'conic-gradient(from 0deg, transparent 0deg 60deg, rgba(148,163,184,0.22) 80deg 140deg, transparent 160deg 240deg, rgba(148,163,184,0.22) 260deg 320deg, transparent 340deg)',
                  animationDuration: '1.1s',
                }}
                className="rounded-full pointer-events-none rotor-spin-cw"
              />
            )}
          </>
        );

      /* ── Electric Doorbell Chime ── */
      case 'electric-doorbell':
        return (
          <button
            type="button"
            aria-label="اختبار جرس الباب"
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              if (!interactive) return;
              soundEngine.playDoorbellChime();
              setChimeFlash(true);
              window.setTimeout(() => setChimeFlash(false), 900);
            }}
            style={{
              ...pctBox(20.0, 25.0, 60.0, 36.0),
              boxShadow: chimeFlash ? '0 0 26px rgba(56,189,248,0.65)' : 'none',
              background: chimeFlash
                ? 'radial-gradient(circle, rgba(56,189,248,0.18) 0%, transparent 70%)'
                : 'transparent',
              transition: 'all 180ms ease',
              ...ptrEvt,
            }}
            className={`${cursorCls} border-0 rounded-lg`}
          />
        );

      /* ── Water Pump Motor 1HP ── */
      case 'water-pump-motor':
        return powered ? (
          <div
            style={{ ...pctBox(18.0, 32.0, 74.0, 58.0) }}
            className="pointer-events-none rounded-xl border border-sky-400/20 shadow-[0_0_24px_rgba(56,189,248,0.18)]"
          />
        ) : null;

      /* ── Domestic Refrigerator ── */
      case 'refrigerator-fridge':
        return powered ? (
          <div
            style={{
              position: 'absolute',
              left: '68%',
              top: '31%',
              width: '2.2%',
              height: '1.1%',
              backgroundColor: '#38bdf8',
              boxShadow: '0 0 10px rgba(56,189,248,0.9)',
            }}
            className="rounded-full pointer-events-none"
          />
        ) : null;

      /* ══════════════════════════════════════════════════
         Batch 2 Realistic Interactive Simulations
         ══════════════════════════════════════════════════ */

      /* ── MCB 4P C63 ── */
      case 'mcb-breaker-4p':
        return (
          <>
            {/* Opaque dark inner cavity covering all 4 pole slots */}
            <div
              style={{
                ...pctBox(23.2, 51.8, 54.6, 18.6),
                background: 'linear-gradient(180deg, #1b2024 0%, #2a3136 50%, #15191c 100%)',
                boxShadow: 'inset 0 3px 6px rgba(0,0,0,0.75)',
              }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
            >
              {/* Moving dark inner drum */}
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  height: '58%',
                  top: isOn ? '8%' : '20%',
                  background: 'linear-gradient(180deg, #4b5359 0%, #636b72 35%, #3d4449 100%)',
                  boxShadow: '0 2px 5px rgba(0,0,0,0.6)',
                  transition: 'top 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                }}
              />
            </div>

            {/* White divider ribs between the 4 poles (matching exact measured positions) */}
            {[
              { l: 23.58, w: 2.1 },
              { l: 33.48, w: 6.15 },
              { l: 47.4, w: 6.15 },
              { l: 61.3, w: 6.15 },
              { l: 75.25, w: 2.2 },
            ].map((rib, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(rib.l, 51.7, rib.w, 18.8),
                  background: 'linear-gradient(90deg, #c9cac4 0%, #e1e2dc 22%, #dcddd7 78%, #bdbeb8 100%)',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6)',
                }}
                className="pointer-events-none rounded-[1px]"
              />
            ))}

            {/* 4 crisp SVG status strips (0 OFF green / I ON red) */}
            {[25.75, 39.67, 53.58, 67.5].map((left, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(left, isOn ? 63.4 : 52.8, 7.67, 3.0),
                  transition: 'top 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                }}
                className="pointer-events-none"
              >
                <BreakerStripSvg
                  label={isOn ? 'I ON' : '0 OFF'}
                  color={isOn ? '#dc2626' : '#059669'}
                  glow={isOn}
                />
              </div>
            ))}

            {/* Interactive full-slot hit target + solid 3D 4-pole tie-bar lever */}
            <button
              type="button"
              aria-label={isOn ? 'فصل القاطع الرباعي' : 'تشغيل القاطع الرباعي'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(true);
              }}
              style={{
                ...pctBox(22.6, 51.2, 55.6, 22.0),
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 p-0 focus:outline-none`}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '1%',
                  right: '1%',
                  height: '32%',
                  top: isOn ? '8%' : '62%',
                  borderRadius: '3px',
                  background: 'linear-gradient(180deg, #6f7880 0%, #525a60 48%, #393f44 100%)',
                  border: '1px solid #2b3034',
                  boxShadow: '0 4px 8px rgba(0,0,0,0.6), inset 0 1px 1px rgba(255,255,255,0.35)',
                  transition: 'top 140ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    left: '14%',
                    right: '14%',
                    top: '-6%',
                    bottom: '-6%',
                    borderRadius: '2px',
                    background: 'linear-gradient(180deg, #757e86 0%, #575f66 50%, #3e4449 100%)',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.4)',
                  }}
                />
              </div>
            </button>
          </>
        );

      /* ── Staircase Timer Switch 16A ── */
      case 'staircase-timer-switch':
        return (
          <>
            <RotaryDial3D
              ariaLabel="تدوير مؤقت الدرج"
              style={{ ...pctBox(43.2, 56.8, 9.2, 6.8) }}
              angleDeg={-115 + dialA * 33}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#f8fafc"
              onStep={(d) => setDialA((v) => (v + d + 8) % 8)}
            />
            <button
              type="button"
              aria-label="تحويل AUTO / ON"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playRockerClick(!isOn);
                setIsOn((v) => !v);
                emitState(!isOn);
              }}
              style={{ ...pctBox(57.2, 56.4, 4.6, 6.9), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 p-0 overflow-hidden rounded-[2px]`}
            >
              <SlideTrackKnob
                trackBg="linear-gradient(180deg, #3b1907 0%, #5e2c11 50%, #2a1104 100%)"
                knobTop="#fb923c"
                knobMid="#ea580c"
                knobBot="#c2410c"
                knobBorder="#7c2d12"
                positionFrac={isOn ? 1 : 0}
                knobHeightPct={48}
              />
            </button>
          </>
        );

      /* ── Current Limit Relay 0.5-16A ── */
      case 'current-limit-relay': {
        const trip = powered && dialA === 0;
        return (
          <>
            <RotaryDial3D
              ariaLabel="ضبط التيار الأقصى Imax"
              style={{ ...pctBox(46.2, 37.2, 8.2, 6.2) }}
              angleDeg={-100 + dialA * 40}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#111827"
              onStep={(d) => setDialA((v) => (v + d + 6) % 6)}
            />
            <div
              style={{
                ...pctBox(52.1, 47.0, 2.8, 2.1),
                backgroundColor: powered ? '#22c55e' : '#14532d',
                boxShadow: powered ? '0 0 8px #22c55e' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <div
              style={{
                ...pctBox(52.1, 50.6, 2.8, 2.1),
                backgroundColor: trip ? '#ef4444' : '#450a0a',
                boxShadow: trip ? '0 0 10px #ef4444' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <RotaryDial3D
              ariaLabel="ضبط التأخير DELAY"
              style={{ ...pctBox(46.2, 56.2, 8.2, 6.2) }}
              angleDeg={-100 + dialB * 40}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#111827"
              onStep={(d) => setDialB((v) => (v + d + 6) % 6)}
            />
          </>
        );
      }

      /* ── 1P Voltage Monitoring Relay ── */
      case 'voltage-monitoring-relay-1p': {
        const err = powered && (dialA === 0 || dialB === 5);
        return (
          <>
            <div
              style={{
                ...pctBox(44.2, 40.9, 3.0, 2.2),
                backgroundColor: powered ? '#22c55e' : '#14532d',
                boxShadow: powered ? '0 0 8px #22c55e' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <div
              style={{
                ...pctBox(52.9, 40.9, 3.0, 2.2),
                backgroundColor: err ? '#ef4444' : '#450a0a',
                boxShadow: err ? '0 0 10px #ef4444' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <RotaryDial3D
              ariaLabel="ضبط Umax"
              style={{ ...pctBox(49.5, 49.5, 9.2, 6.8) }}
              angleDeg={-110 + dialA * 44}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#dc2626"
              onStep={(d) => setDialA((v) => (v + d + 6) % 6)}
            />
            <RotaryDial3D
              ariaLabel="ضبط Umin"
              style={{ ...pctBox(49.5, 62.0, 9.2, 6.8) }}
              angleDeg={-110 + dialB * 44}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#dc2626"
              onStep={(d) => setDialB((v) => (v + d + 6) % 6)}
            />
          </>
        );
      }

      /* ── Multifunction Timer Relay 16A ── */
      case 'multifunction-timer-relay':
        return (
          <>
            <RotaryDial3D
              ariaLabel="اختيار مدى الزمن RANGE"
              style={{ ...pctBox(43.8, 40.8, 8.8, 6.5) }}
              angleDeg={-120 + dialA * 34}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#111827"
              onStep={(d) => setDialA((v) => (v + d + 8) % 8)}
            />
            <RotaryDial3D
              ariaLabel="ضبط القيمة TIME"
              style={{ ...pctBox(43.8, 55.6, 8.8, 6.5) }}
              angleDeg={-125 + dialB * 27}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#111827"
              onStep={(d) => {
                setDialB((v) => (v + d + 10) % 10);
                setIsOn((v) => !v);
              }}
            />
            <div
              style={{
                ...pctBox(59.4, 42.9, 3.6, 2.7),
                backgroundColor: powered ? '#22c55e' : '#14532d',
                boxShadow: powered ? '0 0 8px #22c55e' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <div
              style={{
                ...pctBox(59.4, 52.8, 3.6, 2.7),
                backgroundColor: powered && isOn ? '#ef4444' : '#450a0a',
                boxShadow: powered && isOn ? '0 0 10px #ef4444' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
          </>
        );

      /* ── Analog Timer 24H ── */
      case 'analog-timer-24h':
        return (
          <>
            <button
              type="button"
              aria-label="تدوير قرص 24 ساعة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playDialTick();
                setTimerDeg((d) => (d + 30) % 360);
              }}
              style={{
                ...pctBox(25.0, 32.75, 49.78, 37.0),
                transform: `rotate(${timerDeg}deg)`,
                transition: 'transform 220ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} rounded-full bg-transparent border-0`}
            />
            <button
              type="button"
              aria-label="مفتاح ON / AUTO / OFF"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playRockerClick(timerSlider !== 2);
                setTimerSlider((s) => ((s + 1) % 3) as 0 | 1 | 2);
              }}
              style={{ ...pctBox(77.2, 46.2, 4.2, 11.1), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 p-0 rounded-sm overflow-hidden`}
            >
              <SlideTrackKnob
                trackBg="linear-gradient(180deg, #4b5563 0%, #6b7280 50%, #374151 100%)"
                knobTop="#f8fafc"
                knobMid="#e2e8f0"
                knobBot="#cbd5e1"
                knobBorder="#64748b"
                positionFrac={timerSlider === 0 ? 0 : timerSlider === 1 ? 0.5 : 1}
                knobHeightPct={36}
              />
            </button>
          </>
        );

      /* ── Earth Leakage Relay (ELR) ── */
      case 'earth-leakage-relay-elr':
        return (
          <>
            <RotaryDial3D
              ariaLabel="حساسية التسريب IΔn"
              style={{ ...pctBox(45.8, 35.0, 9.2, 6.9) }}
              angleDeg={-90 + dialA * 45}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#111827"
              onStep={(d) => setDialA((v) => (v + d + 5) % 5)}
            />
            <RotaryDial3D
              ariaLabel="زمن الفصل Δt"
              style={{ ...pctBox(45.8, 55.6, 9.2, 6.9) }}
              angleDeg={-90 + dialB * 45}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#111827"
              onStep={(d) => setDialB((v) => (v + d + 5) % 5)}
            />
            <button
              type="button"
              aria-label="اختبار التسريب T"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playEmergencyLatch(true);
                setTripped(true);
                emitState(false, { tripped: true });
              }}
              style={{ ...pctBox(41.29, 47.5, 4.13, 3.17), ...ptrEvt }}
              className={`${cursorCls} rounded-[2px] bg-transparent border-0 active:scale-90`}
            />
            <button
              type="button"
              aria-label="إعادة الضبط R"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playClick(false);
                setTripped(false);
                emitState(true, { tripped: false });
              }}
              style={{ ...pctBox(55.69, 47.5, 4.46, 3.17), ...ptrEvt }}
              className={`${cursorCls} rounded-[2px] bg-transparent border-0 active:scale-90`}
            />
            <div
              style={{
                ...pctBox(48.8, 48.0, 3.1, 2.3),
                backgroundColor: powered ? '#22c55e' : '#14532d',
                boxShadow: powered ? '0 0 8px #22c55e' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <div
              style={{
                ...pctBox(64.8, 48.0, 3.3, 2.4),
                backgroundColor: powered && tripped ? '#ef4444' : '#450a0a',
                boxShadow: powered && tripped ? '0 0 10px #ef4444' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
          </>
        );

      /* ── Water Level Relay 230V ── */
      case 'water-level-relay-230v':
        return (
          <>
            <RotaryDial3D
              ariaLabel="حساسية الماء kΩ"
              style={{ ...pctBox(46.2, 37.3, 7.6, 5.5) }}
              angleDeg={-110 + dialA * 44}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#111827"
              onStep={(d) => {
                setDialA((v) => (v + d + 6) % 6);
                setIsOn((v) => !v);
              }}
            />
            <div
              style={{
                ...pctBox(44.2, 48.2, 3.6, 2.6),
                backgroundColor: powered ? '#22c55e' : '#14532d',
                boxShadow: powered ? '0 0 8px #22c55e' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <div
              style={{
                ...pctBox(52.4, 48.2, 3.6, 2.6),
                backgroundColor: powered && isOn ? '#f59e0b' : '#451a03',
                boxShadow: powered && isOn ? '0 0 10px #f59e0b' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
          </>
        );

      /* ── AUTO - 0 - MAN DIN Selector Switch ── */
      case 'auto-0-man-switch': {
        const deg = selectorPos === 0 ? -45 : selectorPos === 2 ? 45 : 0;
        return (
          <button
            type="button"
            aria-label="تغيير الوضع AUTO / 0 / MAN"
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playClick(true);
              setSelectorPos((p) => {
                const next = ((p + 1) % 3) as 0 | 1 | 2;
                emitState(next !== 1, { mode: next === 0 ? 'AUTO' : next === 2 ? 'MAN' : '0' });
                return next;
              });
            }}
            style={{
              ...pctBox(38.0, 40.2, 24.0, 18.2),
              ...ptrEvt,
            }}
            className={`${cursorCls} rounded-full bg-transparent border-0 p-0 focus:outline-none`}
          >
            {/* Opaque housing mask hiding the printed knob so it never doubles */}
            <div
              className="w-full h-full rounded-full flex items-center justify-center"
              style={{
                background: 'radial-gradient(circle, #c8c8c4 0%, #dcdcd8 85%, #b8b8b2 100%)',
              }}
            >
              <div
                style={{
                  width: '92%',
                  height: '92%',
                  borderRadius: '9999px',
                  background: 'radial-gradient(circle at 38% 32%, #3a3d42 0%, #17191c 70%, #090a0b 100%)',
                  boxShadow: '0 3px 8px rgba(0,0,0,0.55), inset 0 1px 2px rgba(255,255,255,0.22)',
                  transform: `rotate(${deg}deg)`,
                  transition: 'transform 170ms cubic-bezier(0.22, 0.9, 0.32, 1.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <div
                  style={{
                    width: '28%',
                    height: '90%',
                    borderRadius: '9999px',
                    background: 'linear-gradient(90deg, #121417 0%, #3d4248 48%, #101214 100%)',
                    boxShadow: '0 0 6px rgba(0,0,0,0.7)',
                    display: 'flex',
                    justifyContent: 'center',
                    paddingTop: '10%',
                  }}
                >
                  <span className="block w-[22%] h-[22%] rounded-full bg-slate-200/90" />
                </div>
              </div>
            </div>
          </button>
        );
      }

      /* ── Emergency Stop Button ── */
      case 'emergency-stop-button':
        return (
          <button
            type="button"
            aria-label={tripped ? 'إدارة لفك الطوارئ' : 'ضغط إيقاف الطوارئ'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              const next = !tripped;
              soundEngine.playEmergencyLatch(next);
              setTripped(next);
              emitState(!next, { latched: next });
            }}
            style={{
              ...pctBox(32.71, 32.81, 34.67, 34.57),
              transform: tripped ? 'scale(0.88) rotate(-25deg)' : 'scale(1) rotate(0deg)',
              boxShadow: tripped ? 'inset 0 0 24px rgba(0,0,0,0.55)' : 'none',
              transition: 'transform 150ms cubic-bezier(0.2, 0.9, 0.3, 1.2)',
              ...ptrEvt,
            }}
            className={`${cursorCls} rounded-full bg-transparent border-0`}
          />
        );

      /* ── DIN Buzzer 230V 80dB ── */
      case 'din-buzzer-230v':
        return (
          <button
            type="button"
            aria-label="اختبار الصفارة"
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playTripAlarm();
              setBuzzerActive(true);
              window.setTimeout(() => setBuzzerActive(false), 750);
            }}
            style={{
              ...pctBox(28.0, 41.0, 44.0, 22.0),
              boxShadow: powered && buzzerActive ? '0 0 26px rgba(239,68,68,0.75)' : 'none',
              background:
                powered && buzzerActive
                  ? 'radial-gradient(circle, rgba(239,68,68,0.22) 0%, transparent 72%)'
                  : 'transparent',
              ...ptrEvt,
            }}
            className={`${cursorCls} rounded-xl border-0`}
          />
        );

      /* ── Power Supply 12V DC DIN ── */
      case 'power-supply-12v-din':
        return (
          <div
            style={{
              ...pctBox(62.2, 18.6, 2.8, 2.1),
              backgroundColor: powered ? '#22c55e' : '#14532d',
              boxShadow: powered ? '0 0 10px #22c55e' : 'none',
            }}
            className="rounded-full pointer-events-none"
          />
        );

      /* ── MY2N Relay 8-Pin Socket ── */
      case 'relay-socket-8pin':
        return (
          <button
            type="button"
            aria-label="اختبار تفعيل ملف الريلاي"
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playRelayClack();
              const next = !isOn;
              setIsOn(next);
              emitState(next);
            }}
            style={{ ...pctBox(31.0, 32.0, 38.0, 36.0), ...ptrEvt }}
            className={`${cursorCls} bg-transparent border-0 rounded`}
          >
            <span
              className="block rounded-full"
              style={{
                position: 'absolute',
                left: '70%',
                top: '56%',
                width: '11%',
                height: '11%',
                backgroundColor: powered && isOn ? '#ff2c2c' : '#581515',
                boxShadow: powered && isOn ? '0 0 12px #ff2c2c' : 'none',
              }}
            />
          </button>
        );

      /* ── Solid State Relay SSR-40DA ── */
      case 'solid-state-relay-ssr':
        return (
          <button
            type="button"
            aria-label="إشارة دخل DC"
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playTouchBeep();
              const next = !ssrIn;
              setSsrIn(next);
              emitState(next);
            }}
            style={{
              ...pctBox(66.96, 61.08, 3.91, 2.92),
              backgroundColor: ssrIn && powered ? '#ff2a2a' : '#450a0a',
              boxShadow: ssrIn && powered ? '0 0 12px #ff2a2a' : 'none',
              ...ptrEvt,
            }}
            className={`${cursorCls} rounded-full border-0`}
          />
        );

      /* ── Generator ATS 4P 63A ── */
      case 'generator-ats-4p': {
        const rotDeg = atsSource === 0 ? -50 : atsSource === 2 ? 50 : 0;
        return (
          <>
            <button
              type="button"
              aria-label="تدوير مقبض ATS"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playRelayClack();
                setAtsSource((s) => ((s + 1) % 3) as 0 | 1 | 2);
              }}
              style={{
                ...pctBox(22.4, 39.2, 16.9, 22.8),
                ...ptrEvt,
              }}
              className={`${cursorCls} rounded-full bg-transparent border-0 p-0 focus:outline-none`}
            >
              {/* Opaque slate ring mask + solid 3D rotating handle with red bar */}
              <div
                className="w-full h-full rounded-full flex items-center justify-center"
                style={{
                  background: '#57656e',
                }}
              >
                <div
                  style={{
                    width: '94%',
                    height: '94%',
                    borderRadius: '9999px',
                    background: 'radial-gradient(circle at 38% 32%, #3a3d42 0%, #141619 72%, #090a0b 100%)',
                    boxShadow: '0 4px 10px rgba(0,0,0,0.58), inset 0 1px 2px rgba(255,255,255,0.2)',
                    transform: `rotate(${rotDeg}deg)`,
                    transition: 'transform 180ms cubic-bezier(0.22, 0.9, 0.32, 1.18)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <div
                    style={{
                      width: '28%',
                      height: '88%',
                      borderRadius: '4px',
                      background: 'linear-gradient(90deg, #b91c1c 0%, #ef4444 48%, #991b1b 100%)',
                      boxShadow: '0 0 6px rgba(0,0,0,0.6), inset 0 2px 1px rgba(255,255,255,0.35)',
                    }}
                  />
                </div>
              </div>
            </button>
            <button
              type="button"
              aria-label="مفتاح AUTO / MANUAL"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playRockerClick(atsMode === 'auto');
                setAtsMode((m) => (m === 'auto' ? 'manual' : 'auto'));
              }}
              style={{
                ...pctBox(74.17, 44.31, 6.25, 12.28),
                boxShadow:
                  atsMode === 'auto'
                    ? 'inset 0 8px 12px rgba(255,255,255,0.14)'
                    : 'inset 0 -8px 12px rgba(0,0,0,0.45)',
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px]`}
            />
            <div
              style={{
                ...pctBox(76.1, 36.2, 2.5, 3.3),
                backgroundColor: powered && atsSource === 0 ? '#22c55e' : '#14532d',
                boxShadow: powered && atsSource === 0 ? '0 0 10px #22c55e' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <div
              style={{
                ...pctBox(76.1, 60.6, 2.5, 3.3),
                backgroundColor: powered && atsSource === 2 ? '#22c55e' : '#14532d',
                boxShadow: powered && atsSource === 2 ? '0 0 10px #22c55e' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
          </>
        );
      }

      /* ── Freq / Volt Meter Hz ── */
      case 'freq-volt-meter-hz':
        return (
          <div
            style={{ ...pctBox(29.02, 37.0, 43.08, 27.42), backgroundColor: '#060606' }}
            className="pointer-events-none overflow-hidden rounded-[2px]"
            dir="ltr"
          >
            {powered && (
              <ScreenSvg viewBox="0 0 130 82">
                <text x="96" y="24" textAnchor="end" dominantBaseline="central" fill="#ff2c2c" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="34">224</text>
                <text x="118" y="26" textAnchor="end" dominantBaseline="central" fill="#ff2c2c" fontFamily="ui-sans-serif, sans-serif" fontWeight="700" fontSize="18">V</text>
                <text x="96" y="60" textAnchor="end" dominantBaseline="central" fill="#eab308" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="34">50.0</text>
                <text x="122" y="62" textAnchor="end" dominantBaseline="central" fill="#eab308" fontFamily="ui-sans-serif, sans-serif" fontWeight="700" fontSize="16">Hz</text>
              </ScreenSvg>
            )}
          </div>
        );

      /* ── DC Volt / Amp Meter DIN ── */
      case 'dc-volt-amp-meter-din':
        return (
          <div
            style={{ ...pctBox(28.24, 37.5, 43.64, 24.92), backgroundColor: '#060606' }}
            className="pointer-events-none overflow-hidden rounded-[2px]"
            dir="ltr"
          >
            {powered && (
              <ScreenSvg viewBox="0 0 130 78">
                <text x="96" y="22" textAnchor="end" dominantBaseline="central" fill="#ff2c2c" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="33">52.4</text>
                <text x="118" y="24" textAnchor="end" dominantBaseline="central" fill="#ff2c2c" fontFamily="ui-sans-serif, sans-serif" fontWeight="700" fontSize="18">V</text>
                <text x="96" y="57" textAnchor="end" dominantBaseline="central" fill="#22d3ee" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="33">24.8</text>
                <text x="118" y="59" textAnchor="end" dominantBaseline="central" fill="#22d3ee" fontFamily="ui-sans-serif, sans-serif" fontWeight="700" fontSize="18">A</text>
              </ScreenSvg>
            )}
          </div>
        );

      /* ── WiFi Smart Touch Switch 2G (Front) ── */
      case 'wifi-touch-switch-2g':
        return (
          <>
            <button
              type="button"
              aria-label="المفتاح اللمسي الأول"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                const next = !isOn;
                setIsOn(next);
                emitState(next, { gang2On });
              }}
              style={{
                ...pctBox(31.93, 44.53, 11.23, 11.23),
                boxShadow:
                  powered && isOn
                    ? '0 0 18px 4px rgba(56,189,248,0.9), inset 0 0 10px rgba(56,189,248,0.55)'
                    : 'inset 0 0 0 1.5px rgba(148,163,184,0.35)',
                transition: 'all 140ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} rounded-full bg-transparent border-0`}
            />
            <button
              type="button"
              aria-label="المفتاح اللمسي الثاني"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                const next = !gang2On;
                setGang2On(next);
                emitState(isOn, { gang2On: next });
              }}
              style={{
                ...pctBox(56.84, 44.53, 11.23, 11.23),
                boxShadow:
                  powered && gang2On
                    ? '0 0 18px 4px rgba(56,189,248,0.9), inset 0 0 10px rgba(56,189,248,0.55)'
                    : 'inset 0 0 0 1.5px rgba(148,163,184,0.35)',
                transition: 'all 140ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} rounded-full bg-transparent border-0`}
            />
          </>
        );

      /* ── USB 13A Socket (Front) ── */
      case 'usb-socket-13a':
        return (
          <>
            <button
              type="button"
              aria-label={isOn ? 'فصل المقبس 13A' : 'تشغيل المقبس 13A'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                const next = !isOn;
                soundEngine.playRockerClick(next);
                setIsOn(next);
                emitState(next);
              }}
              style={{
                ...pctBox(50.8, 22.0, 10.0, 19.2),
                transform: isOn ? 'perspective(180px) rotateX(-8deg)' : 'perspective(180px) rotateX(8deg)',
                boxShadow: isOn
                  ? 'inset 0 -6px 10px rgba(15,23,42,0.16)'
                  : 'inset 0 6px 10px rgba(15,23,42,0.18)',
                transition: 'all 120ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 rounded-[3px]`}
            />
            <div
              style={{
                ...pctBox(53.52, 22.95, 4.49, 0.9),
                backgroundColor: isOn ? '#ff2a2a' : '#7f1d1d',
                boxShadow: isOn && powered ? '0 0 8px #ff2a2a' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
          </>
        );

      /* ── Hybrid Solar Inverter 5kW ── */
      case 'solar-inverter-hybrid': {
        const invPages = [
          ['PV 320V · BAT 52.8V', '230V 50Hz · 3.4kW'],
          ['CHG 45A · SOC 98%', 'LOAD 72% · NORMAL'],
          ['TEMP 36°C · MPPT', 'GRID OK · BYPASS'],
        ];
        const lines = invPages[screenPage % invPages.length];
        return (
          <>
            <div
              style={{
                ...pctBox(43.2, 35.6, 3.0, 1.4),
                backgroundColor: powered ? '#22c55e' : '#14532d',
                boxShadow: powered ? '0 0 10px #22c55e' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <div
              style={{
                ...pctBox(48.6, 35.6, 3.0, 1.4),
                backgroundColor: powered ? '#f59e0b' : '#451a03',
                boxShadow: powered ? '0 0 8px #f59e0b' : 'none',
              }}
              className={`rounded-full pointer-events-none ${powered ? 'led-blink-slow' : ''}`}
            />
            <div
              style={{
                ...pctBox(36.38, 38.5, 27.34, 9.5),
                backgroundColor: powered ? 'rgba(191,219,254,0.92)' : 'rgba(148,163,184,0.82)',
              }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
              dir="ltr"
            >
              {powered && (
                <ScreenSvg viewBox="0 0 180 56">
                  <text x="90" y="19" textAnchor="middle" dominantBaseline="central" fill="#0f172a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="14.5">{lines[0]}</text>
                  <text x="90" y="39" textAnchor="middle" dominantBaseline="central" fill="#0f172a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="14.5">{lines[1]}</text>
                </ScreenSvg>
              )}
            </div>
            {[39.5, 45.2, 50.8, 56.4].map((left, i) => (
              <button
                key={i}
                type="button"
                aria-label={`زر الشاشة ${i + 1}`}
                onPointerDown={stopEv}
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playTouchBeep();
                  setScreenPage((p) => (i === 1 ? p + 1 : i === 2 ? Math.max(0, p - 1) : 0));
                }}
                style={{ ...pctBox(left, 48.8, 4.4, 2.8), ...ptrEvt }}
                className={`${cursorCls} bg-transparent border-0 rounded-sm active:bg-black/15`}
              />
            ))}
          </>
        );
      }

      /* ── MPPT Solar Charge Controller 60A ── */
      case 'mppt-charge-controller': {
        const mpptPages = [
          ['PV', '84.2V', 'BAT', '48.6V', '38.4A'],
          ['CHG', 'BULK', 'SOC', '94%', '1866W'],
          ['LOAD', 'ON', 'TEMP', '31°C', 'OK'],
        ];
        const mp = mpptPages[screenPage % mpptPages.length];
        return (
          <>
            <div
              style={{
                ...pctBox(30.92, 30.0, 38.06, 20.0),
                backgroundColor: powered ? 'rgba(219,234,254,0.94)' : 'rgba(148,163,184,0.86)',
              }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
              dir="ltr"
            >
              {powered && (
                <ScreenSvg viewBox="0 0 140 84">
                  <text x="10" y="18" textAnchor="start" dominantBaseline="central" fill="#0f172a" fontFamily="ui-sans-serif, sans-serif" fontWeight="700" fontSize="18">{mp[0]}</text>
                  <text x="130" y="18" textAnchor="end" dominantBaseline="central" fill="#0f172a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="20">{mp[1]}</text>
                  <text x="10" y="44" textAnchor="start" dominantBaseline="central" fill="#0f172a" fontFamily="ui-sans-serif, sans-serif" fontWeight="700" fontSize="18">{mp[2]}</text>
                  <text x="130" y="44" textAnchor="end" dominantBaseline="central" fill="#0f172a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="20">{mp[3]}</text>
                  <text x="130" y="70" textAnchor="end" dominantBaseline="central" fill="#0f172a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="21">{mp[4]}</text>
                </ScreenSvg>
              )}
            </div>
            {[34.2, 43.2, 52.2, 61.2].map((left, i) => (
              <button
                key={i}
                type="button"
                aria-label={`زر MPPT ${i + 1}`}
                onPointerDown={stopEv}
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playTouchBeep();
                  setScreenPage((p) => (i === 1 ? p + 1 : i === 2 ? Math.max(0, p - 1) : 0));
                }}
                style={{ ...pctBox(left, 51.6, 5.4, 3.6), ...ptrEvt }}
                className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/20`}
              />
            ))}
          </>
        );
      }

      /* ── LiFePO4 Battery 51.2V 100Ah ── */
      case 'lifepo4-battery-48v':
        return (
          <>
            <div
              style={{
                ...pctBox(41.96, 24.83, 10.83, 2.92),
                backgroundColor: isOn && powered ? '#9ab09e' : '#334155',
              }}
              className="pointer-events-none overflow-hidden rounded-[1px]"
              dir="ltr"
            >
              {isOn && powered && (
                <ScreenSvg viewBox="0 0 110 26">
                  <text x="55" y="13.5" textAnchor="middle" dominantBaseline="central" fill="#0f172a" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="18">
                    52.8V·{batSoc}%
                  </text>
                </ScreenSvg>
              )}
            </div>
            <button
              type="button"
              aria-label="تحديث حالة الشحن"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                setBatSoc((s) => (s <= 20 ? 100 : s - 15));
              }}
              style={{ ...pctBox(28.5, 24.2, 3.4, 3.8), ...ptrEvt }}
              className={`${cursorCls} rounded-full bg-transparent border-0 active:bg-white/20`}
            />
            <button
              type="button"
              aria-label={isOn ? 'إطفاء البطارية' : 'تشغيل البطارية'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playRockerClick(!isOn);
                const next = !isOn;
                setIsOn(next);
                emitState(next);
              }}
              style={{ ...pctBox(57.2, 23.8, 4.2, 4.8), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px]`}
            />
          </>
        );

      /* ── DC Isolator Switch PV 32A 1000V ── */
      case 'dc-isolator-switch-pv':
        return (
          <button
            type="button"
            aria-label={isOn ? 'فصل الألواح DC' : 'توصيل الألواح DC'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playClick(true);
              const next = !isOn;
              setIsOn(next);
              emitState(next);
            }}
            style={{
              ...pctBox(38.6, 38.8, 22.8, 25.4),
              ...ptrEvt,
            }}
            className={`${cursorCls} rounded-full bg-transparent border-0 p-0 focus:outline-none`}
          >
            {/* Yellow plate mask sized tightly to the red knob so I ON & O OFF stay uncovered */}
            <div
              className="w-full h-full rounded-full flex items-center justify-center"
              style={{ background: '#ebbe01' }}
            >
              <div
                style={{
                  width: '86%',
                  height: '78%',
                  borderRadius: '9999px',
                  background: 'radial-gradient(circle at 38% 32%, #a8332c 0%, #7d231e 72%, #591612 100%)',
                  boxShadow: '0 4px 10px rgba(0,0,0,0.45), inset 0 1px 2px rgba(255,255,255,0.22)',
                  transform: isOn ? 'rotate(0deg)' : 'rotate(-90deg)',
                  transition: 'transform 180ms cubic-bezier(0.22, 0.9, 0.32, 1.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {/* Raised vertical pointer handle */}
                <div
                  style={{
                    width: '32%',
                    height: '124%',
                    borderRadius: '6px',
                    background: 'linear-gradient(90deg, #6e1c18 0%, #b53830 48%, #6e1c18 100%)',
                    boxShadow: '0 3px 8px rgba(0,0,0,0.5), inset 0 1px 1px rgba(255,255,255,0.3)',
                    display: 'flex',
                    justifyContent: 'center',
                    paddingTop: '10%',
                  }}
                >
                  <span className="block w-[22%] h-[18%] rounded-sm bg-red-200/80" />
                </div>
              </div>
            </div>
          </button>
        );

      /* ── DC Fuse Holder 2P 32A ── */
      case 'dc-fuse-holder-2p':
        return (
          <>
            {[
              { l: 37.39, idx: 0 as const },
              { l: 54.13, idx: 1 as const },
            ].map((f) => {
              const ok = fuseOk[f.idx];
              return (
                <button
                  key={f.idx}
                  type="button"
                  aria-label={`فيوز DC رقم ${f.idx + 1}`}
                  onPointerDown={stopEv}
                  onClick={(e) => {
                    e.stopPropagation();
                    soundEngine.playFuseLatch(!ok);
                    setFuseOk((prev) => {
                      const next: [boolean, boolean] = [...prev];
                      next[f.idx] = !next[f.idx];
                      return next;
                    });
                  }}
                  style={{
                    ...pctBox(f.l, 53.8, 8.8, 5.2),
                    backgroundColor: ok ? 'rgba(220,38,38,0.08)' : '#0f172a',
                    boxShadow: ok ? 'none' : 'inset 0 0 6px rgba(239,68,68,0.9)',
                    ...ptrEvt,
                  }}
                  className={`${cursorCls} border-0 rounded-[2px] flex items-center justify-center`}
                >
                  {!ok && (
                    <span className="text-[7px] font-bold text-red-400 leading-none select-none">
                      ✕
                    </span>
                  )}
                </button>
              );
            })}
          </>
        );

      /* ── DC Battery MCCB 2P 125A ── */
      case 'dc-battery-mccb-125a':
        return (
          <>
            <button
              type="button"
              aria-label={isOn ? 'فصل قاطع البطارية' : 'تشغيل قاطع البطارية'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(true);
              }}
              style={{
                ...pctBox(44.0, 40.25, 12.1, 19.7),
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 p-0 rounded-[2px] overflow-hidden focus:outline-none`}
            >
              {/* Opaque recessed black slot hiding the printed toggle */}
              <div
                className="relative w-full h-full"
                style={{
                  background: 'linear-gradient(180deg, #0b0c0e 0%, #15171a 50%, #090a0c 100%)',
                  boxShadow: 'inset 0 4px 8px rgba(0,0,0,0.85)',
                }}
              >
                {/* Solid matte-black 3D MCCB handle sliding UP (I ON) <-> DOWN (O OFF) */}
                <div
                  style={{
                    position: 'absolute',
                    left: '7%',
                    right: '7%',
                    height: '38%',
                    top: isOn ? '5%' : '56%',
                    borderRadius: '3px',
                    background: 'linear-gradient(180deg, #3c4046 0%, #202327 48%, #0f1113 100%)',
                    border: '1px solid #050506',
                    boxShadow: isOn
                      ? '0 5px 10px rgba(0,0,0,0.75), inset 0 1px 1px rgba(255,255,255,0.2)'
                      : '0 -3px 8px rgba(0,0,0,0.75), inset 0 1px 1px rgba(255,255,255,0.18)',
                    transition: 'top 150ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                  }}
                />
              </div>
            </button>
            <button
              type="button"
              aria-label="اختبار الفصل (T)"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                triggerRccbTest();
              }}
              style={{ ...pctBox(63.28, 56.5, 7.25, 3.58), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px] active:scale-90`}
            />
          </>
        );

      /* ── MC4 Solar Connectors ── */
      case 'mc4-solar-connectors':
        return (
          <button
            type="button"
            aria-label={coupled ? 'فصل موصل MC4' : 'توصيل موصل MC4'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              const next = !coupled;
              soundEngine.playConnectorSnap(next);
              setCoupled(next);
              emitState(next);
            }}
            style={{
              ...pctBox(8.0, 38.0, 84.0, 24.0),
              boxShadow: coupled ? 'inset 0 0 0 2px rgba(34,197,94,0.45)' : 'none',
              borderRadius: '10px',
              ...ptrEvt,
            }}
            className={`${cursorCls} bg-transparent border-0 transition-all`}
          />
        );

      /* ══════════════════════════════════════════════════════════════
         BATCH 3 (FINAL BATCH) — Realistic Hardware Overlays
         ══════════════════════════════════════════════════════════════ */

      /* ── Intermediate Switch (Front Rocker) ── */
      case 'intermediate-switch':
        return (
          <button
            type="button"
            aria-label={isOn ? 'عكس اتجاه المفتاح الوسطي' : 'تشغيل المفتاح الوسطي'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              if (!interactive) return;
              const next = !isOn;
              soundEngine.playRockerClick(next);
              setIsOn(next);
              emitState(next);
            }}
            style={{
              ...pctBox(29.0, 29.0, 42.0, 42.0),
              boxShadow: isOn
                ? 'inset 0 10px 16px rgba(15,23,42,0.18)'
                : 'inset 0 -10px 16px rgba(15,23,42,0.16)',
              transform: isOn ? 'perspective(260px) rotateX(7deg)' : 'perspective(260px) rotateX(-7deg)',
              transition: 'all 120ms ease',
              ...ptrEvt,
            }}
            className={`${cursorCls} bg-transparent border-0 rounded-[4px]`}
          />
        );

      /* ── Two-Way Wall Switch (Front Rocker) ── */
      case 'two-way-switch':
        return (
          <button
            type="button"
            aria-label={isOn ? 'تبديل للطرف L2' : 'تبديل للطرف L1'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              if (!interactive) return;
              const next = !isOn;
              soundEngine.playRockerClick(next);
              setIsOn(next);
              emitState(next);
            }}
            style={{
              ...pctBox(31.8, 31.8, 36.4, 36.4),
              boxShadow: isOn
                ? 'inset 0 10px 16px rgba(15,23,42,0.18)'
                : 'inset 0 -10px 16px rgba(15,23,42,0.16)',
              transform: isOn ? 'perspective(250px) rotateX(8deg)' : 'perspective(250px) rotateX(-8deg)',
              transition: 'all 120ms ease',
              ...ptrEvt,
            }}
            className={`${cursorCls} bg-transparent border-0 rounded-[4px]`}
          />
        );

      /* ── Triple Wall Switch 3G ── */
      case 'triple-switch-3g':
        return (
          <>
            {[
              { l: 32.8, on: isOn, idx: 0 },
              { l: 44.3, on: gang2On, idx: 1 },
              { l: 55.8, on: gang3On, idx: 2 },
            ].map((g) => (
              <button
                key={g.idx}
                type="button"
                aria-label={`مفتاح ${g.idx + 1}`}
                onPointerDown={stopEv}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!interactive) return;
                  const next = !g.on;
                  soundEngine.playRockerClick(next);
                  const g1 = g.idx === 0 ? next : isOn;
                  const g2 = g.idx === 1 ? next : gang2On;
                  const g3 = g.idx === 2 ? next : gang3On;
                  if (g.idx === 0) setIsOn(next);
                  else if (g.idx === 1) setGang2On(next);
                  else setGang3On(next);
                  emitState(g1 || g2 || g3, { gangs: [g1, g2, g3] });
                }}
                style={{
                  ...pctBox(g.l, 32.6, 11.4, 34.8),
                  boxShadow: g.on
                    ? 'inset 0 8px 14px rgba(15,23,42,0.18)'
                    : 'inset 0 -8px 14px rgba(15,23,42,0.16)',
                  transform: g.on ? 'perspective(240px) rotateX(8deg)' : 'perspective(240px) rotateX(-8deg)',
                  transition: 'all 120ms ease',
                  ...ptrEvt,
                }}
                className={`${cursorCls} bg-transparent border-0 rounded-[3px]`}
              />
            ))}
          </>
        );

      /* ── Bell Push Switch (Momentary) ── */
      case 'bell-push-switch':
        return (
          <button
            type="button"
            aria-label="زر الجرس"
            onPointerDown={(e) => {
              e.stopPropagation();
              if (!interactive) return;
              setPressingA(true);
              soundEngine.playDoorbellChime();
              emitState(true, { pressed: true });
            }}
            onPointerUp={() => {
              setPressingA(false);
              emitState(false, { pressed: false });
            }}
            onPointerLeave={() => {
              if (pressingA) {
                setPressingA(false);
                emitState(false, { pressed: false });
              }
            }}
            style={{
              ...pctBox(34.0, 34.0, 32.0, 32.0),
              transform: pressingA ? 'scale(0.94)' : 'scale(1)',
              boxShadow: pressingA ? 'inset 0 6px 14px rgba(15,23,42,0.22)' : 'none',
              transition: 'all 80ms ease',
              ...ptrEvt,
            }}
            className={`${cursorCls} bg-transparent border-0 rounded-[6px]`}
          />
        );

      /* ── 45A DP Water Heater Switch ── */
      case 'dp-heater-switch-45a':
        return (
          <>
            <div
              style={{
                ...pctBox(46.2, 26.8, 7.6, 3.8),
                background:
                  powered && isOn
                    ? 'radial-gradient(ellipse, #ff5555 0%, #dc2626 60%, rgba(153,27,27,0.4) 100%)'
                    : 'radial-gradient(ellipse, rgba(45,10,10,0.4) 0%, transparent 100%)',
                boxShadow: powered && isOn ? '0 0 18px 4px rgba(239,68,68,0.85)' : 'none',
                transition: 'all 160ms ease',
              }}
              className="rounded-full pointer-events-none"
            />
            <button
              type="button"
              aria-label={isOn ? 'إطفاء مفتاح السخان' : 'تشغيل مفتاح السخان'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                const next = !isOn;
                soundEngine.playClick(true);
                setIsOn(next);
                emitState(next);
              }}
              style={{
                ...pctBox(41.2, 38.6, 17.6, 27.2),
                boxShadow: isOn
                  ? 'inset 0 10px 18px rgba(0,0,0,0.28)'
                  : 'inset 0 -10px 18px rgba(0,0,0,0.32)',
                transform: isOn ? 'perspective(260px) rotateX(9deg)' : 'perspective(260px) rotateX(-9deg)',
                transition: 'all 120ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 rounded-[4px]`}
            />
          </>
        );

      /* ── Rotary Dimmer Switch (0..10) ── */
      case 'dimmer-switch': {
        const angle = -135 + (dimmerLevel / 10) * 270;
        return (
          <RotaryDial3D
            ariaLabel="منظم شدة الإضاءة"
            style={{
              position: 'absolute',
              left: '49.8%',
              top: '50.0%',
              width: '31.2%',
              height: '31.2%',
              transform: 'translate(-50%, -50%)',
            }}
            angleDeg={angle}
            interactive={interactive}
            knobColor="light"
            pointerColor="#334155"
            maskBg="#d1d5db"
            onStep={(dir) => {
              setDimmerLevel((v) => {
                const next = Math.max(0, Math.min(10, v + dir));
                setIsOn(next > 0);
                emitState(next > 0, { dimmerLevel: next });
                return next;
              });
            }}
          />
        );
      }

      /* ── Rotary Fan Speed Regulator (0..5) ── */
      case 'fan-regulator': {
        const angle = -110 + (fanSpeed / 5) * 220;
        return (
          <RotaryDial3D
            ariaLabel="منظم سرعة المروحة"
            style={{
              position: 'absolute',
              left: '50.0%',
              top: '48.6%',
              width: '31.0%',
              height: '31.0%',
              transform: 'translate(-50%, -50%)',
            }}
            angleDeg={angle}
            interactive={interactive}
            knobColor="light"
            pointerColor="#0f172a"
            maskBg="#d8dce0"
            onStep={(dir) => {
              setFanSpeed((v) => {
                const next = Math.max(0, Math.min(5, v + dir));
                setIsOn(next > 0);
                emitState(next > 0, { fanSpeed: next });
                return next;
              });
            }}
          />
        );
      }

      /* ── 13A Single Switched Socket ── */
      case 'socket-13a':
        return (
          <>
            <button
              type="button"
              aria-label={isOn ? 'إطفاء المقبس' : 'تشغيل المقبس'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                const next = !isOn;
                soundEngine.playRockerClick(next);
                setIsOn(next);
                emitState(next);
              }}
              style={{
                ...pctBox(66.8, 18.2, 13.4, 24.4),
                boxShadow: isOn
                  ? 'inset 0 8px 14px rgba(15,23,42,0.18)'
                  : 'inset 0 -8px 14px rgba(15,23,42,0.16)',
                transform: isOn ? 'perspective(220px) rotateX(9deg)' : 'perspective(220px) rotateX(-9deg)',
                transition: 'all 120ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} bg-transparent border-0 rounded-[3px]`}
            />
            <div
              style={{
                ...pctBox(70.5, 20.6, 6.0, 1.3),
                backgroundColor: isOn && powered ? '#ff2a2a' : isOn ? '#ef4444' : 'transparent',
                boxShadow: isOn && powered ? '0 0 8px #ff2a2a' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
          </>
        );

      /* ── 13A Double Switched Socket 2G ── */
      case 'double-socket-13a':
        return (
          <>
            {[
              { l: 40.9, on: isOn, idx: 0 },
              { l: 51.8, on: gang2On, idx: 1 },
            ].map((s) => (
              <React.Fragment key={s.idx}>
                <button
                  type="button"
                  aria-label={`مفتاح المقبس ${s.idx + 1}`}
                  onPointerDown={stopEv}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!interactive) return;
                    const next = !s.on;
                    soundEngine.playRockerClick(next);
                    const g1 = s.idx === 0 ? next : isOn;
                    const g2 = s.idx === 1 ? next : gang2On;
                    if (s.idx === 0) setIsOn(next);
                    else setGang2On(next);
                    emitState(g1 || g2, { gangs: [g1, g2] });
                  }}
                  style={{
                    ...pctBox(s.l, 23.2, 7.3, 20.2),
                    boxShadow: s.on
                      ? 'inset 0 6px 12px rgba(15,23,42,0.18)'
                      : 'inset 0 -6px 12px rgba(15,23,42,0.16)',
                    transform: s.on ? 'perspective(220px) rotateX(8deg)' : 'perspective(220px) rotateX(-8deg)',
                    transition: 'all 120ms ease',
                    ...ptrEvt,
                  }}
                  className={`${cursorCls} bg-transparent border-0 rounded-[2px]`}
                />
                <div
                  style={{
                    ...pctBox(s.l + 1.5, 24.4, 4.3, 1.0),
                    backgroundColor: s.on && powered ? '#ff2a2a' : s.on ? '#dc2626' : 'transparent',
                    boxShadow: s.on && powered ? '0 0 6px #ff2a2a' : 'none',
                  }}
                  className="rounded-full pointer-events-none"
                />
              </React.Fragment>
            ))}
          </>
        );

      /* ── MCB 1P C16 ── */
      case 'mcb-breaker-1p':
        return (
          <>
            <button
              type="button"
              aria-label={isOn ? 'فصل القاطع' : 'تشغيل القاطع'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(false);
              }}
              style={{ ...pctBox(40.2, 42.2, 20.2, 17.5), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 p-0 rounded-[2px] overflow-hidden focus:outline-none`}
            >
              <SlideTrackKnob
                trackBg="linear-gradient(180deg, #1b1e23 0%, #374151 50%, #1b1e23 100%)"
                knobTop="#6b7280"
                knobMid="#4b5563"
                knobBot="#374151"
                knobBorder="#1f2937"
                positionFrac={isOn ? 0 : 1}
                knobHeightPct={46}
              />
            </button>
            <div style={pctBox(44.8, 60.5, 11.0, 3.8)} className="pointer-events-none">
              <BreakerStripSvg label={isOn ? 'ON' : 'OFF'} color={isOn ? '#dc2626' : '#15803d'} glow={isOn && powered} />
            </div>
          </>
        );

      /* ── DC MCB 2P C32 ── */
      case 'dc-mcb-breaker-2p':
        return (
          <>
            <button
              type="button"
              aria-label={isOn ? 'فصل قاطع DC' : 'تشغيل قاطع DC'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(true);
              }}
              style={{ ...pctBox(31.2, 51.6, 37.4, 15.2), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 p-0 rounded-[2px] overflow-hidden focus:outline-none`}
            >
              <SlideTrackKnob
                trackBg="linear-gradient(180deg, #27272a 0%, #52525b 50%, #18181b 100%)"
                knobTop="#71717a"
                knobMid="#52525b"
                knobBot="#3f3f46"
                knobBorder="#18181b"
                positionFrac={isOn ? 0 : 1}
                knobHeightPct={44}
              />
            </button>
            {[41.8, 56.4].map((left, i) => (
              <div key={i} style={pctBox(left, 41.2, 4.9, 2.2)} className="pointer-events-none">
                <BreakerStripSvg label={isOn ? 'I' : 'O'} color={isOn ? '#dc2626' : '#15803d'} glow={isOn && powered} />
              </div>
            ))}
          </>
        );

      /* ── MCCB 3P 100A ── */
      case 'mccb-breaker-3p-100a':
        return (
          <>
            <button
              type="button"
              aria-label={isOn ? 'فصل قاطع MCCB' : 'تشغيل قاطع MCCB'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(true);
              }}
              style={{ ...pctBox(43.2, 42.0, 13.6, 15.8), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 p-0 rounded-[2px] overflow-hidden focus:outline-none`}
            >
              <SlideTrackKnob
                trackBg="linear-gradient(180deg, #0b0c0e 0%, #1f2937 50%, #090a0c 100%)"
                knobTop="#4b5563"
                knobMid="#1f2937"
                knobBot="#090a0c"
                knobBorder="#030712"
                positionFrac={tripped ? 0.5 : isOn ? 0 : 1}
                knobHeightPct={42}
              />
            </button>
            <button
              type="button"
              aria-label="زر الاختبار (T)"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                triggerRccbTest();
              }}
              style={{ ...pctBox(35.0, 63.4, 5.2, 4.2), ...ptrEvt }}
              className={`${cursorCls} rounded-full bg-transparent border-0 active:scale-90`}
            />
          </>
        );

      /* ── RCCB 2P 40A 30mA ── */
      case 'rccb-breaker-2p':
        return (
          <>
            <button
              type="button"
              aria-label={isOn ? 'فصل قاطع RCCB' : 'تشغيل قاطع RCCB'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(true);
              }}
              style={{ ...pctBox(30.4, 38.6, 16.4, 18.8), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 p-0 rounded-[2px] overflow-hidden focus:outline-none`}
            >
              <SlideTrackKnob
                trackBg="linear-gradient(180deg, #0c2340 0%, #1e3a8a 50%, #0b1930 100%)"
                knobTop="#3b82f6"
                knobMid="#2563eb"
                knobBot="#1d4ed8"
                knobBorder="#1e3a8a"
                positionFrac={isOn ? 0 : 1}
                knobHeightPct={48}
              />
            </button>
            <button
              type="button"
              aria-label="اختبار التسريب (T)"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                triggerRccbTest();
              }}
              style={{ ...pctBox(56.0, 57.2, 13.0, 6.2), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px] active:scale-95`}
            />
            <div style={pctBox(56.0, 66.2, 13.0, 4.2)} className="pointer-events-none">
              <BreakerStripSvg label={isOn ? 'ON' : 'OFF'} color={isOn ? '#dc2626' : '#15803d'} glow={isOn && powered} />
            </div>
          </>
        );

      /* ── RCBO 2P C20 30mA ── */
      case 'rcbo-breaker-2p':
        return (
          <>
            <button
              type="button"
              aria-label={isOn ? 'فصل قاطع RCBO' : 'تشغيل قاطع RCBO'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(true);
              }}
              style={{ ...pctBox(23.2, 48.2, 25.8, 20.6), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 p-0 rounded-[2px] overflow-hidden focus:outline-none`}
            >
              <SlideTrackKnob
                trackBg="linear-gradient(180deg, #1f2937 0%, #374151 50%, #111827 100%)"
                knobTop="#64748b"
                knobMid="#475569"
                knobBot="#334155"
                knobBorder="#0f172a"
                positionFrac={isOn ? 0 : 1}
                knobHeightPct={46}
              />
            </button>
            <div style={pctBox(56.4, 43.2, 8.2, 3.2)} className="pointer-events-none">
              <BreakerStripSvg label={isOn ? 'I' : 'O'} color={isOn ? '#dc2626' : '#15803d'} glow={isOn && powered} />
            </div>
            <button
              type="button"
              aria-label="اختبار التسريب (T)"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                triggerRccbTest();
              }}
              style={{ ...pctBox(55.4, 57.2, 15.6, 7.6), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px] active:scale-95`}
            />
          </>
        );

      /* ── Main Isolator Switch 2P 63A ── */
      case 'isolator-switch-2p':
        return (
          <>
            <button
              type="button"
              aria-label={isOn ? 'فصل المفتاح الرئيسي' : 'توصيل المفتاح الرئيسي'}
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                toggleLever(true);
              }}
              style={{ ...pctBox(29.0, 38.6, 42.4, 18.6), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 p-0 rounded-[3px] overflow-hidden focus:outline-none`}
            >
              <SlideTrackKnob
                trackBg="linear-gradient(180deg, #450a0a 0%, #7f1d1d 50%, #3b0707 100%)"
                knobTop="#ef4444"
                knobMid="#dc2626"
                knobBot="#b91c1c"
                knobBorder="#7f1d1d"
                positionFrac={isOn ? 0 : 1}
                knobHeightPct={48}
              />
            </button>
            <div style={pctBox(58.0, 60.2, 12.2, 4.0)} className="pointer-events-none">
              <BreakerStripSvg label={isOn ? 'ON' : 'OFF'} color={isOn ? '#dc2626' : '#15803d'} glow={isOn && powered} />
            </div>
          </>
        );

      /* ── DIN Fuse Holder 1P 32A ── */
      case 'fuse-holder-1p':
        return (
          <button
            type="button"
            aria-label={fuseOpen ? 'إغلاق حامل الفيوز' : 'فتح حامل الفيوز'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              if (!interactive) return;
              const nextOpen = !fuseOpen;
              soundEngine.playFuseLatch(!nextOpen);
              setFuseOpen(nextOpen);
              setIsOn(!nextOpen);
              emitState(!nextOpen);
            }}
            style={{
              ...pctBox(26.6, 34.4, 46.8, 30.8),
              transform: fuseOpen ? 'perspective(280px) rotateX(-24deg) translateY(6%)' : 'none',
              transformOrigin: '50% 95%',
              boxShadow: fuseOpen ? '0 -8px 20px rgba(0,0,0,0.45)' : 'none',
              transition: 'all 180ms ease',
              ...ptrEvt,
            }}
            className={`${cursorCls} bg-transparent border-0 rounded-[3px]`}
          >
            <div
              style={{
                ...pctBox(64.8, 52.2, 19.6, 15.6),
                backgroundColor: fuseOpen ? '#0f172a' : 'rgba(220,38,38,0.12)',
                boxShadow: fuseOpen ? 'inset 0 0 6px #ef4444' : 'none',
              }}
              className="rounded-[2px] flex items-center justify-center pointer-events-none"
            >
              {fuseOpen && <span className="text-[9px] font-bold text-red-400">OPEN</span>}
            </div>
          </button>
        );

      /* ── AC SPD 2P 275V~ & DC SPD 2P 1000V ── */
      case 'spd-surge-protector-2p':
      case 'dc-spd-protector-2p': {
        const isDc = catalogId === 'dc-spd-protector-2p';
        const winTop = isDc ? 47.2 : 44.2;
        const winH = isDc ? 5.6 : 6.2;
        const lefts = isDc ? [34.2, 54.4] : [31.2, 56.6];
        return (
          <>
            {lefts.map((left, i) => {
              const ok = spdOk[i];
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={`فحص خرطوشة SPD ${i + 1}`}
                  onPointerDown={stopEv}
                  onClick={(e) => {
                    e.stopPropagation();
                    soundEngine.playClick(false);
                    setSpdOk((prev) => {
                      const next: [boolean, boolean, boolean, boolean] = [...prev];
                      next[i] = !next[i];
                      return next;
                    });
                  }}
                  style={{ ...pctBox(left, winTop, 11.4, winH), ...ptrEvt }}
                  className={`${cursorCls} border-0 p-0 rounded-[2px] overflow-hidden`}
                >
                  <BreakerStripSvg label={ok ? 'OK' : 'FAULT'} color={ok ? '#16a34a' : '#dc2626'} glow={!ok} />
                </button>
              );
            })}
          </>
        );
      }

      /* ── 2P Digital Voltage & Current Protector 63A ── */
      case 'voltage-protector-2p': {
        const liveV = vp2Menu === 1 ? vp2Over : vp2Menu === 2 ? vp2Under : 225;
        const liveA = vp2Menu === 3 ? vp2Amp : 12.5;
        const vLbl = vp2Menu === 1 ? 'HI' : vp2Menu === 2 ? 'LO' : 'V';
        const aLbl = vp2Menu === 3 ? 'MAX' : 'A';
        return (
          <>
            {/* Top red screen — strictly dark when !powered */}
            <div
              style={{ ...pctBox(36.13, 36.72, 27.75, 10.16), backgroundColor: '#09090b' }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
              dir="ltr"
            >
              {powered && (
                <ScreenSvg viewBox="0 0 120 44">
                  <text x="114" y="23" textAnchor="end" dominantBaseline="central" fill={vp2Menu === 1 || vp2Menu === 2 ? '#fbbf24' : '#ff2b2b'} fontFamily="ui-monospace, monospace" fontWeight="800" fontSize="32">
                    {liveV}
                  </text>
                  {vp2Menu > 0 && vp2Menu < 3 && (
                    <text x="8" y="13" textAnchor="start" fill="#fbbf24" fontFamily="ui-sans-serif, sans-serif" fontWeight="800" fontSize="12">{vLbl}</text>
                  )}
                </ScreenSvg>
              )}
            </div>
            {/* Bottom green screen — strictly dark when !powered */}
            <div
              style={{ ...pctBox(36.13, 49.61, 27.75, 10.16), backgroundColor: '#09090b' }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
              dir="ltr"
            >
              {powered && (
                <ScreenSvg viewBox="0 0 120 44">
                  <text x="114" y="23" textAnchor="end" dominantBaseline="central" fill={vp2Menu === 3 ? '#fbbf24' : '#22ff55'} fontFamily="ui-monospace, monospace" fontWeight="800" fontSize="32">
                    {vp2Menu === 3 ? liveA : liveA.toFixed(1)}
                  </text>
                  {vp2Menu === 3 && (
                    <text x="8" y="13" textAnchor="start" fill="#fbbf24" fontFamily="ui-sans-serif, sans-serif" fontWeight="800" fontSize="12">{aLbl}</text>
                  )}
                </ScreenSvg>
              )}
            </div>
            {/* − / SET / + buttons */}
            <button
              type="button"
              aria-label="خفض القيمة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                if (vp2Menu === 1) setVp2Over((v) => Math.max(230, v - 5));
                else if (vp2Menu === 2) setVp2Under((v) => Math.max(120, v - 5));
                else if (vp2Menu === 3) setVp2Amp((v) => Math.max(5, v - 1));
                else setVp2Menu(2);
              }}
              style={{ ...pctBox(33.0, 62.6, 8.2, 6.2), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded active:bg-white/20`}
            />
            <button
              type="button"
              aria-label="SET"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                setVp2Menu((m) => ((m + 1) % 4) as 0 | 1 | 2 | 3);
              }}
              style={{ ...pctBox(45.8, 62.6, 8.4, 6.2), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded active:bg-white/20`}
            />
            <button
              type="button"
              aria-label="رفع القيمة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                if (vp2Menu === 1) setVp2Over((v) => Math.min(300, v + 5));
                else if (vp2Menu === 2) setVp2Under((v) => Math.min(210, v + 5));
                else if (vp2Menu === 3) setVp2Amp((v) => Math.min(63, v + 1));
                else setVp2Menu(1);
              }}
              style={{ ...pctBox(58.8, 62.6, 8.2, 6.2), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded active:bg-white/20`}
            />
          </>
        );
      }

      /* ── Delay Timer Guard 30A (AC / Fridge Protector) ── */
      case 'delay-timer-guard': {
        const angles = [-52, 0, 52, 110];
        return (
          <>
            <RotaryDial3D
              ariaLabel="ضبط زمن التأخير"
              style={{
                position: 'absolute',
                left: '52.1%',
                top: '44.5%',
                width: '15.8%',
                height: '11.8%',
                transform: 'translate(-50%, -50%)',
              }}
              angleDeg={angles[delayStep]}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#f8fafc"
              maskBg="#334155"
              onStep={(dir) => {
                setDelayStep((s) => (s + dir + 4) % 4);
                setDelayCounting(true);
                if (delayTimerRef.current) window.clearTimeout(delayTimerRef.current);
                delayTimerRef.current = window.setTimeout(() => setDelayCounting(false), 1100);
              }}
            />
            {[
              { t: 53.0, c: '#22c55e', on: powered && !delayCounting },
              { t: 58.6, c: '#f59e0b', on: powered && delayCounting },
              { t: 64.2, c: '#ef4444', on: false },
            ].map((led, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(33.2, led.t, 4.0, 3.0),
                  backgroundColor: led.on ? led.c : 'rgba(15,23,42,0.5)',
                  boxShadow: led.on ? `0 0 10px ${led.c}` : 'none',
                }}
                className={`rounded-full pointer-events-none ${led.on && i === 1 ? 'led-blink-fast' : ''}`}
              />
            ))}
          </>
        );
      }

      /* ── Phase Sequence Relay 400V~ ── */
      case 'phase-sequence-relay':
        return (
          <>
            <RotaryDial3D
              ariaLabel="OVERVOLTAGE"
              style={{
                position: 'absolute',
                left: '36.4%',
                top: '45.3%',
                width: '10.6%',
                height: '7.9%',
                transform: 'translate(-50%, -50%)',
              }}
              angleDeg={-120 + dialA * 48}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#0f172a"
              onStep={(dir) => setDialA((v) => Math.max(0, Math.min(5, v + dir)))}
            />
            <RotaryDial3D
              ariaLabel="DELAY (s)"
              style={{
                position: 'absolute',
                left: '36.4%',
                top: '60.2%',
                width: '10.6%',
                height: '7.9%',
                transform: 'translate(-50%, -50%)',
              }}
              angleDeg={-120 + dialB * 48}
              interactive={interactive}
              knobColor="grey"
              pointerColor="#0f172a"
              onStep={(dir) => setDialB((v) => Math.max(0, Math.min(5, v + dir)))}
            />
            {[
              { t: 38.8, c: '#22c55e', on: powered },
              { t: 48.8, c: '#ef4444', on: false },
              { t: 55.2, c: '#eab308', on: powered },
            ].map((led, i) => (
              <div
                key={i}
                style={{
                  ...pctBox(61.5, led.t, 3.6, 2.7),
                  backgroundColor: led.on ? led.c : 'rgba(15,23,42,0.5)',
                  boxShadow: led.on ? `0 0 10px ${led.c}` : 'none',
                }}
                className="rounded-full pointer-events-none"
              />
            ))}
          </>
        );

      /* ── Thermal Overload Relay 12-18A ── */
      case 'thermal-overload-relay':
        return (
          <>
            <RotaryDial3D
              ariaLabel="ضبط تيار الأوفرلود 12-18A"
              style={{
                position: 'absolute',
                left: '34.4%',
                top: '41.4%',
                width: '14.5%',
                height: '10.8%',
                transform: 'translate(-50%, -50%)',
              }}
              angleDeg={-60 + dialA * 30}
              interactive={interactive}
              knobColor="dark"
              pointerColor="#f8fafc"
              onStep={(dir) => setDialA((v) => Math.max(0, Math.min(4, v + dir)))}
            />
            <button
              type="button"
              aria-label="STOP"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playEmergencyLatch(true);
                setTripped(true);
                setIsOn(false);
                emitState(false, { tripped: true });
              }}
              style={{ ...pctBox(26.4, 52.0, 6.4, 5.2), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px] active:scale-90`}
            />
            <button
              type="button"
              aria-label="RESET"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playClick(false);
                setTripped(false);
                setOverloadTest(false);
                setIsOn(true);
                emitState(true, { tripped: false });
              }}
              style={{ ...pctBox(39.4, 51.8, 6.8, 5.2), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px] active:scale-90`}
            />
            <button
              type="button"
              aria-label="TEST"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playClick(false);
                const next = !overloadTest;
                setOverloadTest(next);
                setTripped(next);
                emitState(!next, { tripped: next });
              }}
              style={{ ...pctBox(53.2, 53.0, 9.6, 3.2), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-full flex items-center`}
            >
              <span
                className="block w-[42%] h-[78%] rounded-full bg-slate-200 transition-transform duration-150"
                style={{ transform: overloadTest ? 'translateX(125%)' : 'translateX(8%)' }}
              />
            </button>
          </>
        );

      /* ── AC Contactor 3P 32A ── */
      case 'ac-contactor-3p': {
        const pulled = powered && isOn;
        return (
          <button
            type="button"
            aria-label={pulled ? 'فصل الكونتكتر' : 'تفعيل الكونتكتر'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playRelayClack();
              const next = !isOn;
              setIsOn(next);
              emitState(next);
            }}
            style={{
              ...pctBox(41.8, 45.2, 16.4, 9.4),
              backgroundColor: pulled ? '#0f172a' : '#1e293b',
              boxShadow: 'inset 0 4px 10px rgba(0,0,0,0.85)',
              ...ptrEvt,
            }}
            className={`${cursorCls} rounded-[3px] border-0 overflow-hidden p-0 flex items-center justify-center`}
          >
            <div
              className="w-[84%] h-[82%] rounded-[2px] transition-all duration-150"
              style={{
                background: pulled
                  ? 'linear-gradient(180deg, #94a3b8 0%, #64748b 100%)'
                  : 'linear-gradient(180deg, #e2e8f0 0%, #cbd5e1 100%)',
                transform: pulled ? 'scale(0.86) translateY(6%)' : 'scale(1)',
                boxShadow: pulled ? 'inset 0 2px 6px rgba(0,0,0,0.5)' : '0 3px 6px rgba(0,0,0,0.45)',
              }}
            />
          </button>
        );
      }

      /* ── Digital Weekly Timer Switch 16A ── */
      case 'digital-timer-switch': {
        const days = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
        return (
          <>
            <div
              style={{ ...pctBox(32.64, 35.0, 35.15, 15.31), backgroundColor: '#b7c3b2' }}
              className="pointer-events-none overflow-hidden rounded-[2px]"
              dir="ltr"
            >
              {powered && (
                <ScreenSvg viewBox="0 0 140 60">
                  <text x="128" y="25" textAnchor="end" dominantBaseline="central" fill="#141a13" fontFamily="ui-monospace, monospace" fontWeight="800" fontSize="34">
                    {String(timerHour).padStart(2, '0')}:{String(timerMin).padStart(2, '0')}
                  </text>
                  <text x="12" y="48" textAnchor="start" dominantBaseline="central" fill="#141a13" fontFamily="ui-sans-serif, sans-serif" fontWeight="800" fontSize="13">
                    {days[timerDayIdx]} · {timerManual.toUpperCase()}
                  </text>
                </ScreenSvg>
              )}
            </div>
            {[
              { l: 31.2, fn: () => setTimerManual((m) => (m === 'auto' ? 'on' : m === 'on' ? 'off' : 'auto')) },
              { l: 41.6, fn: () => setTimerDayIdx((d) => (d + 1) % 7) },
              { l: 52.0, fn: () => setTimerHour((h) => (h + 1) % 24) },
              { l: 62.4, fn: () => setTimerMin((m) => (m + 5) % 60) },
            ].map((b, i) => (
              <button
                key={i}
                type="button"
                aria-label={`زر تايمر ${i + 1}`}
                onPointerDown={stopEv}
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playTouchBeep();
                  b.fn();
                }}
                style={{ ...pctBox(b.l, 57.2, 6.4, 3.6), ...ptrEvt }}
                className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/20`}
              />
            ))}
            <button
              type="button"
              aria-label="MANUAL"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playTouchBeep();
                setTimerManual((m) => {
                  const next = m === 'auto' ? 'on' : m === 'on' ? 'off' : 'auto';
                  setIsOn(next !== 'off');
                  emitState(next !== 'off');
                  return next;
                });
              }}
              style={{ ...pctBox(31.2, 64.2, 6.4, 3.6), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/20`}
            />
          </>
        );
      }

      /* ── PIR Motion Sensor 230V~ ── */
      case 'pir-motion-sensor-230v':
        return (
          <>
            <button
              type="button"
              aria-label="محاكاة حركة"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                if (!interactive) return;
                soundEngine.playClick(false);
                const next = !pirActive;
                setPirActive(next);
                setIsOn(next);
                emitState(next);
              }}
              style={{
                ...pctBox(37.4, 31.2, 25.0, 20.6),
                background:
                  powered && pirActive
                    ? 'radial-gradient(circle, rgba(254,240,138,0.82) 0%, rgba(250,204,21,0.35) 55%, transparent 80%)'
                    : 'none',
                boxShadow: powered && pirActive ? '0 0 28px rgba(250,204,21,0.75)' : 'none',
                transition: 'all 180ms ease',
                ...ptrEvt,
              }}
              className={`${cursorCls} rounded-full bg-transparent border-0`}
            />
            <RotaryDial3D
              ariaLabel="TIME"
              style={{ position: 'absolute', left: '44.6%', top: '55.9%', width: '6.8%', height: '5.1%', transform: 'translate(-50%, -50%)' }}
              angleDeg={-120 + dialA * 48}
              interactive={interactive}
              knobColor="light"
              pointerColor="#334155"
              onStep={(dir) => setDialA((v) => Math.max(0, Math.min(5, v + dir)))}
            />
            <RotaryDial3D
              ariaLabel="LUX"
              style={{ position: 'absolute', left: '55.4%', top: '55.9%', width: '6.8%', height: '5.1%', transform: 'translate(-50%, -50%)' }}
              angleDeg={-120 + dialB * 48}
              interactive={interactive}
              knobColor="light"
              pointerColor="#334155"
              onStep={(dir) => setDialB((v) => Math.max(0, Math.min(5, v + dir)))}
            />
          </>
        );

      /* ── Photocell Sensor 230V~ ── */
      case 'photocell-sensor-230v':
        return (
          <button
            type="button"
            aria-label={isNight ? 'وضع النهار (إطفاء)' : 'وضع الليل (تشغيل)'}
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              if (!interactive) return;
              soundEngine.playClick(false);
              const next = !isNight;
              setIsNight(next);
              setIsOn(next);
              emitState(next);
            }}
            style={{
              ...pctBox(39.2, 32.8, 21.6, 16.0),
              background: isNight
                ? 'radial-gradient(circle, rgba(15,23,42,0.58) 0%, rgba(15,23,42,0.22) 70%, transparent 100%)'
                : 'radial-gradient(circle, rgba(254,249,195,0.68) 0%, rgba(253,224,71,0.2) 70%, transparent 100%)',
              boxShadow: !isNight ? '0 0 22px rgba(253,224,71,0.6)' : 'none',
              transition: 'all 180ms ease',
              ...ptrEvt,
            }}
            className={`${cursorCls} rounded-full bg-transparent border-0`}
          />
        );

      /* ── Pilot Lamp Yellow L2/S ── */
      case 'pilot-lamp-yellow-l2':
        return (
          <div
            style={{
              ...pctBox(36.1, 38.3, 26.8, 22.7),
              background: powered
                ? 'radial-gradient(circle at 46% 42%, rgba(254,249,195,0.92) 0%, rgba(245,158,11,0.8) 42%, rgba(217,119,6,0.35) 72%, transparent 100%)'
                : 'radial-gradient(circle, rgba(30,15,0,0.45) 0%, transparent 80%)',
              boxShadow: powered ? '0 0 28px rgba(245,158,11,0.88)' : 'none',
              transition: 'all 180ms ease',
            }}
            className="rounded-full pointer-events-none"
          />
        );

      /* ── Pilot Lamp Green L3/T ── */
      case 'pilot-lamp-green-l3':
        return (
          <div
            style={{
              ...pctBox(36.6, 37.9, 27.7, 25.0),
              background: powered
                ? 'radial-gradient(circle at 46% 42%, rgba(220,252,231,0.92) 0%, rgba(34,197,94,0.82) 40%, rgba(22,163,74,0.35) 72%, transparent 100%)'
                : 'radial-gradient(circle, rgba(0,25,10,0.48) 0%, transparent 80%)',
              boxShadow: powered ? '0 0 28px rgba(34,197,94,0.88)' : 'none',
              transition: 'all 180ms ease',
            }}
            className="rounded-full pointer-events-none"
          />
        );

      /* ── Manual Changeover Switch I-0-II 63A ── */
      case 'manual-changeover-switch': {
        const ang = selectorPos === 0 ? -45 : selectorPos === 1 ? 0 : 45;
        return (
          <button
            type="button"
            aria-label="تحويل يدوي I - 0 - II"
            onPointerDown={stopEv}
            onClick={(e) => {
              e.stopPropagation();
              soundEngine.playClick(true);
              const next = ((selectorPos + 1) % 3) as 0 | 1 | 2;
              setSelectorPos(next);
              emitState(next !== 1, { selectorPos: next });
            }}
            style={{
              position: 'absolute',
              left: '49.8%',
              top: '50.0%',
              width: '20.4%',
              height: '27.4%',
              transform: 'translate(-50%, -50%)',
              background: 'radial-gradient(circle at 38% 32%, #3f4348 0%, #1d1f23 68%, #0b0c0e 100%)',
              boxShadow: 'inset 0 2px 5px rgba(255,255,255,0.16), 0 4px 10px rgba(0,0,0,0.45)',
              ...ptrEvt,
            }}
            className={`${cursorCls} rounded-full border-0 p-0 flex items-center justify-center`}
          >
            <div
              className="w-[24%] h-[92%] rounded-[4px]"
              style={{
                background: 'linear-gradient(90deg, #111316 0%, #4b5563 45%, #111316 100%)',
                transform: `rotate(${ang}deg)`,
                transition: 'transform 160ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                boxShadow: '0 2px 6px rgba(0,0,0,0.6)',
              }}
            >
              <span className="block w-[46%] h-[16%] mx-auto mt-[14%] rounded-sm bg-white/85" />
            </div>
          </button>
        );
      }

      /* ── ATS Changeover Switch 2P 63A ── */
      case 'ats-changeover-2p': {
        const ang = atsSource === 0 ? -45 : atsSource === 1 ? 0 : 45;
        return (
          <>
            <div
              style={{
                ...pctBox(38.1, 37.3, 2.2, 3.0),
                backgroundColor: powered && atsSource === 0 ? '#22c55e' : '#14532d',
                boxShadow: powered && atsSource === 0 ? '0 0 10px #22c55e' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <div
              style={{
                ...pctBox(58.8, 37.3, 2.2, 3.0),
                backgroundColor: powered && atsSource === 2 ? '#22c55e' : '#14532d',
                boxShadow: powered && atsSource === 2 ? '0 0 10px #22c55e' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            <button
              type="button"
              aria-label="AUTO / MANUAL"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playRockerClick(atsMode === 'manual');
                setAtsMode((m) => (m === 'auto' ? 'manual' : 'auto'));
              }}
              style={{ ...pctBox(24.8, 48.0, 5.4, 11.2), ...ptrEvt }}
              className={`${cursorCls} bg-transparent border-0 rounded-[2px]`}
            />
            <button
              type="button"
              aria-label="تحويل ATS I - 0 - II"
              onPointerDown={stopEv}
              onClick={(e) => {
                e.stopPropagation();
                soundEngine.playRelayClack();
                const next = ((atsSource + 1) % 3) as 0 | 1 | 2;
                setAtsSource(next);
                emitState(next !== 1, { selectorPos: next });
              }}
              style={{
                position: 'absolute',
                left: '49.8%',
                top: '57.3%',
                width: '15.0%',
                height: '20.2%',
                transform: 'translate(-50%, -50%)',
                background: 'radial-gradient(circle, #dc2626 0% 62%, #991b1b 72% 100%)',
                boxShadow: 'inset 0 2px 4px rgba(255,255,255,0.22), 0 3px 8px rgba(0,0,0,0.45)',
                ...ptrEvt,
              }}
              className={`${cursorCls} rounded-full border-0 p-0 flex items-center justify-center`}
            >
              <div
                className="w-[28%] h-[92%] rounded-[4px]"
                style={{
                  background: 'linear-gradient(90deg, #991b1b 0%, #ef4444 48%, #7f1d1d 100%)',
                  transform: `rotate(${ang}deg)`,
                  transition: 'transform 160ms cubic-bezier(0.22, 0.9, 0.32, 1.15)',
                  boxShadow: '0 2px 6px rgba(0,0,0,0.55)',
                }}
              />
            </button>
          </>
        );
      }

      /* ── Panel Volt & Amp Meter 80-300V / 100A ── */
      case 'panel-volt-amp-meter':
        return (
          <>
            <div style={{ ...pctBox(32.46, 34.77, 35.08, 12.5), backgroundColor: '#09090b' }} className="pointer-events-none overflow-hidden rounded-[2px]" dir="ltr">
              {powered && (
                <ScreenSvg viewBox="0 0 120 44">
                  <text x="114" y="23" textAnchor="end" dominantBaseline="central" fill="#ff2b2b" fontFamily="ui-monospace, monospace" fontWeight="800" fontSize="34">224</text>
                </ScreenSvg>
              )}
            </div>
            <div style={{ ...pctBox(32.46, 51.17, 35.08, 12.89), backgroundColor: '#09090b' }} className="pointer-events-none overflow-hidden rounded-[2px]" dir="ltr">
              {powered && (
                <ScreenSvg viewBox="0 0 120 44">
                  <text x="114" y="23" textAnchor="end" dominantBaseline="central" fill="#06b6d4" fontFamily="ui-monospace, monospace" fontWeight="800" fontSize="34">18.6</text>
                </ScreenSvg>
              )}
            </div>
          </>
        );

      /* ── DIN 1P Energy Meter 5(60)A ── */
      case 'energy-meter-1p':
        return (
          <>
            <div style={{ ...pctBox(23.43, 37.19, 46.86, 15.94), backgroundColor: '#c7d2c6' }} className="pointer-events-none overflow-hidden rounded-[2px]" dir="ltr">
              {powered && (
                <ScreenSvg viewBox="0 0 160 52">
                  <text x="150" y="28" textAnchor="end" dominantBaseline="central" fill="#141a13" fontFamily="ui-monospace, monospace" fontWeight="800" fontSize="34" letterSpacing="1">
                    {kwh1p.toFixed(1).padStart(7, '0')}
                  </text>
                </ScreenSvg>
              )}
            </div>
            <div
              style={{
                ...pctBox(73.8, 43.2, 4.2, 3.2),
                backgroundColor: powered && impPulse ? '#ff2a2a' : '#7f1d1d',
                boxShadow: powered && impPulse ? '0 0 12px #ff2a2a' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            {[55.2, 67.8].map((left, i) => (
              <button
                key={i}
                type="button"
                aria-label={i === 0 ? 'SELECT' : 'MODE'}
                onPointerDown={stopEv}
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playTouchBeep();
                  setScreenPage((p) => p + 1);
                }}
                style={{ ...pctBox(left, 62.2, 8.2, 3.6), ...ptrEvt }}
                className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/20`}
              />
            ))}
          </>
        );

      /* ── DIN 3P Energy Meter 5(80)A ── */
      case 'energy-meter-3p-din':
        return (
          <>
            <div style={{ ...pctBox(28.44, 33.89, 40.62, 15.06), backgroundColor: '#b7c3b2' }} className="pointer-events-none overflow-hidden rounded-[2px]" dir="ltr">
              {powered && (
                <ScreenSvg viewBox="0 0 180 54">
                  <text x="170" y="29" textAnchor="end" dominantBaseline="central" fill="#141a13" fontFamily="ui-monospace, monospace" fontWeight="800" fontSize="34" letterSpacing="1">
                    {kwh3pDin.toFixed(1).padStart(7, '0')}
                  </text>
                </ScreenSvg>
              )}
            </div>
            <div
              style={{
                ...pctBox(72.9, 37.0, 2.8, 3.8),
                backgroundColor: powered && impPulse ? '#ff2a2a' : '#7f1d1d',
                boxShadow: powered && impPulse ? '0 0 12px #ff2a2a' : 'none',
              }}
              className="rounded-full pointer-events-none"
            />
            {[56.4, 69.0].map((left, i) => (
              <button
                key={i}
                type="button"
                aria-label={i === 0 ? 'SET' : 'PAGE'}
                onPointerDown={stopEv}
                onClick={(e) => {
                  e.stopPropagation();
                  soundEngine.playTouchBeep();
                  setScreenPage((p) => p + 1);
                }}
                style={{ ...pctBox(left, 56.0, 5.2, 7.0), ...ptrEvt }}
                className={`${cursorCls} bg-transparent border-0 rounded active:bg-black/20`}
              />
            ))}
          </>
        );

      default:
        return null;
    }
  };

  const shouldVibrate =
    powered &&
    ((catalogId === 'water-pump-motor') ||
      (catalogId === 'washing-machine-front' && washRunning));

  return (
    <div
      className={`relative select-none ${shouldVibrate ? 'motor-vibrating' : ''} ${className}`}
      style={{
        aspectRatio: `${meta.width} / ${meta.height}`,
        containerType: 'inline-size',
      }}
    >
      <img
        src={meta.url}
        alt={item.titleAr}
        draggable={false}
        className="w-full h-full object-contain block pointer-events-none"
      />
      {renderOverlay()}
    </div>
  );
};

interface PureDevicePreviewOverlayProps {
  catalogId: string | null;
  onClose: () => void;
}

/**
 * Pure component-only fullscreen preview overlay — NO cards, NO headers, NO descriptions,
 * NO sliders, NO extra buttons. Tap outside or press Esc to close.
 */
export const PureDevicePreviewOverlay: React.FC<PureDevicePreviewOverlayProps> = ({
  catalogId,
  onClose,
}) => {
  useEffect(() => {
    if (!catalogId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [catalogId, onClose]);

  if (!catalogId) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[500] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[min(86vw,520px)] max-h-[84vh] flex items-center justify-center"
      >
        <HomeDeviceSimulator
          catalogId={catalogId}
          powered
          interactive
          className="w-full max-h-[84vh]"
        />
      </div>
    </div>
  );
};
