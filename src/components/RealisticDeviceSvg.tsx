import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/componentCatalog';
import {
  ComponentSettings,
  LampSimState,
  MotorSimState,
  PlacedComponent,
  VoltageProtectorSimState,
} from '../types/circuit';

export interface RealisticDeviceSvgProps {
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
  compact?: boolean;
  onInteractiveAction?: (
    compId: string,
    action:
      | 'toggle'
      | 'press'
      | 'release'
      | 'trip_test'
      | 'test_trip'
      | 'reset'
      | 'gang'
      | 'fan_up'
      | 'fan_down'
      | 'flip',
    gangIndex?: number
  ) => void;
  onUpdateSettings?: (compId: string, patch: Partial<ComponentSettings>) => void;
}

const AC_VOLT_STEPS = [110, 180, 220, 230, 240, 380, 400];
const DC_VOLT_STEPS = [0, 5, 9, 12, 15, 24, 30];
const DC_AMP_STEPS = [0.5, 1, 2, 2.5, 3, 5];
const TIMER_STEPS = [1, 3, 5, 10, 15, 30, 60];
const MULTIMETER_MODES = [
  { key: 'ACV', label: 'V~', angle: -52 },
  { key: 'DCV', label: 'V⎓', angle: -18 },
  { key: 'ACA', label: 'A~', angle: 22 },
  { key: 'OHM', label: 'Ω', angle: 58 },
];

function cycleValue<T>(arr: T[], current: T): T {
  const idx = arr.indexOf(current);
  if (idx === -1) return arr[0];
  return arr[(idx + 1) % arr.length];
}

export const RealisticDeviceSvg: React.FC<RealisticDeviceSvgProps> = ({
  component,
  coilEnergized = false,
  lampState,
  motorState,
  buzzerState,
  meterState,
  phaseRelayState,
  isSimRunning,
  compact = false,
  onInteractiveAction,
  onUpdateSettings,
}) => {
  const def = COMPONENT_CATALOG[component.type];
  const st = component.state;
  const settings = component.settings;

  const isLit = Boolean(isSimRunning && lampState?.lit);
  const isRunningMotor = Boolean(isSimRunning && motorState?.running);
  const isRinging = Boolean(isSimRunning && buzzerState?.ringing);
  const isTripped = Boolean(st.tripped || st.blown);
  const isCoilActive = Boolean(isSimRunning && coilEnergized);
  const isActive = Boolean(
    isCoilActive || st.alarmActive || isLit || isRunningMotor || isRinging
  );

  // Local UI interactive feedback for real screen buttons
  const [meterSetMode, setMeterSetMode] = useState(false);
  const [panelSilenced, setPanelSilenced] = useState(false);
  const [dmmModeIdx, setDmmModeIdx] = useState(0);
  const [timerHour, setTimerHour] = useState(12);
  const [timerMin, setTimerMin] = useState(0);
  const [timerAutoMode, setTimerAutoMode] = useState<'AUTO' | 'ON' | 'OFF'>('AUTO');

  const isShowingBack = Boolean(def.backImageUrl && st.showBack);
  const activeImgSrc = isShowingBack && def.backImageUrl ? def.backImageUrl : def.imageUrl;

  // Compact thumbnail mode for palette list — pure transparent cutout PNG
  if (compact) {
    return (
      <div className="w-full h-full flex items-center justify-center overflow-hidden p-0.5">
        <img
          src={def.imageUrl}
          alt={def.nameAr}
          draggable={false}
          loading="lazy"
          className="w-full h-full object-contain select-none pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)]"
        />
      </div>
    );
  }

  const stopProp = (e: React.PointerEvent | React.MouseEvent) => e.stopPropagation();

  const runAction = (
    e: React.PointerEvent | React.MouseEvent,
    action:
      | 'toggle'
      | 'press'
      | 'release'
      | 'test_trip'
      | 'reset'
      | 'gang'
      | 'fan_up'
      | 'fan_down'
      | 'flip',
    gangIndex?: number
  ) => {
    e.stopPropagation();
    onInteractiveAction?.(component.id, action, gangIndex);
  };

  const patchSettings = (
    e: React.PointerEvent | React.MouseEvent,
    patch: Partial<ComponentSettings>
  ) => {
    e.stopPropagation();
    onUpdateSettings?.(component.id, patch);
  };

  const renderInteractiveOverlays = () => {
    if (!onInteractiveAction || isShowingBack) return null;
    const kind = def.interactiveKind;
    const t = component.type;

    // ─── 1) BREAKERS & RCD/RCBO/MCCB: physical lever hit zone + real indicator + invisible TEST button
    if (kind === 'breaker' || kind === 'rcd') {
      const isOn = !isTripped && st.closed !== false;
      const isMccb = t === 'lp_54' || t === 'lp_55';
      const hasTestBtn =
        kind === 'rcd' || isMccb || t === 'lp_60' || t === 'lp_61' || t === 'lp_62' || t === 'lp_63';

      return (
        <>
          {/* Invisible hit zone directly over the real breaker handle — shifts visually only via realistic shadow/lever cue */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => runAction(e, isTripped ? 'reset' : 'toggle')}
            title={
              isTripped
                ? 'القاطع مفصول — اضغط لرفع المفتاح'
                : isOn
                ? 'اضغط لإنزال المفتاح للأسفل'
                : 'اضغط لرفع المفتاح للأعلى'
            }
            aria-label="التحكم بمفتاح القاطع"
            className={`absolute left-[14%] right-[14%] ${
              isMccb ? 'top-[28%] h-[36%]' : 'top-[32%] h-[30%]'
            } cursor-pointer bg-transparent`}
          >
            {/* Realistic recessed toggle shadow & indicator matching real DIN lever movement */}
            <div className="relative w-full h-full overflow-hidden">
              {/* Real DIN status flag (red I / green O / amber TRIP) */}
              <div
                className={`pointer-events-none absolute top-[6%] left-[22%] right-[22%] h-[14%] rounded-[1px] transition-colors duration-200 ${
                  isTripped
                    ? 'bg-amber-400 animate-pulse shadow-[0_0_6px_#fbbf24]'
                    : isOn
                    ? 'bg-red-600/90'
                    : 'bg-emerald-500/90'
                }`}
              />
              {/* Translucent physical lever bar sliding UP (ON) or DOWN (OFF/TRIP) */}
              <div
                className={`pointer-events-none absolute inset-x-[8%] h-[34%] rounded-[3px] transition-all duration-200 ease-out ${
                  isOn
                    ? 'top-[20%] bg-slate-900/20 shadow-[0_8px_12px_rgba(0,0,0,0.45)] border-t border-white/25'
                    : isTripped
                    ? 'top-[42%] bg-amber-500/25 shadow-[0_4px_8px_rgba(0,0,0,0.5)] border-y border-amber-300/60'
                    : 'top-[58%] bg-slate-950/65 shadow-[0_-6px_10px_rgba(0,0,0,0.55)] border-b border-white/20'
                }`}
              />
            </div>
          </button>

          {/* Invisible hit zone directly over the printed TEST (T) button on RCD/RCBO/MCCB */}
          {hasTestBtn && (
            <button
              type="button"
              onPointerDown={stopProp}
              onClick={(e) => runAction(e, 'test_trip')}
              title="زر الاختبار (T)"
              aria-label="اختبار القاطع"
              className={`absolute ${
                isMccb ? 'right-[12%] bottom-[21%]' : 'right-[10%] top-[22%]'
              } w-[24%] h-[15%] cursor-pointer bg-transparent active:bg-black/20 rounded-xs`}
            />
          )}
        </>
      );
    }

    // ─── 2) AC Adjustable Power Supply (lp_01): real LED window + real red rocker + real knob
    if (t === 'lp_01') {
      const on = st.closed !== false;
      const volts = settings.gridVoltage ?? 220;
      const stepIdx = Math.max(0, AC_VOLT_STEPS.indexOf(volts));
      const angle = -125 + (stepIdx / (AC_VOLT_STEPS.length - 1)) * 250;

      return (
        <>
          {/* Screen matched directly inside the photo's black LED window */}
          <div
            dir="ltr"
            className={`pointer-events-none absolute left-[35.5%] right-[35.5%] top-[13.5%] h-[13%] rounded-[2px] flex items-center justify-center font-mono-tech font-black text-[13px] tracking-wider transition-colors ${
              on
                ? 'bg-[#190404] text-red-500 shadow-[inset_0_0_8px_rgba(239,68,68,0.5)]'
                : 'bg-[#0e0f12] text-[#2a1212]'
            }`}
          >
            {on ? `${volts}` : '   '}
          </div>

          {/* Invisible hit zone over real red POWER rocker switch */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => runAction(e, 'toggle')}
            title={`مفتاح التشغيل: ${on ? 'ON' : 'OFF'}`}
            aria-label="مفتاح تشغيل المنظم"
            className={`absolute left-[10%] bottom-[28%] w-[13%] h-[15%] cursor-pointer rounded-[2px] transition-all ${
              on ? 'bg-red-500/15 shadow-[inset_0_-3px_5px_rgba(0,0,0,0.4)]' : 'bg-black/35 shadow-[inset_0_4px_6px_rgba(0,0,0,0.65)]'
            }`}
          />

          {/* Invisible hit zone over real big black voltage knob with subtle white pointer tick */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) =>
              patchSettings(e, { gridVoltage: cycleValue(AC_VOLT_STEPS, volts) })
            }
            title={`ضبط الجهد: ${volts}V`}
            aria-label="مقبض ضبط الجهد"
            className="absolute left-[32%] right-[30%] top-[35%] h-[29%] rounded-full cursor-pointer bg-transparent active:scale-[0.97] transition-transform"
          >
            <div
              className="w-full h-full relative transition-transform duration-200 ease-out"
              style={{ transform: `rotate(${angle}deg)` }}
            >
              <span className="absolute top-[7%] left-1/2 -translate-x-1/2 w-[3px] h-[20%] rounded-full bg-white shadow-[0_0_4px_rgba(255,255,255,0.85)]" />
            </div>
          </button>

          {/* Real green status LED glow */}
          <span
            className={`pointer-events-none absolute left-[63.5%] bottom-[23.5%] w-2 h-2 rounded-full transition-colors ${
              on ? 'bg-emerald-400 shadow-[0_0_7px_#34d399]' : 'bg-transparent'
            }`}
          />
        </>
      );
    }

    // ─── 3) DC Power Supply (lp_02): real dual LED readout + real POWER rocker + real V/A knobs
    if (t === 'lp_02') {
      const on = st.closed !== false;
      const v = settings.dcVoltage ?? 24;
      const a = settings.dcCurrent ?? 2.5;
      const vIdx = Math.max(0, DC_VOLT_STEPS.indexOf(v));
      const aIdx = Math.max(0, DC_AMP_STEPS.indexOf(a));
      const vAngle = -125 + (vIdx / (DC_VOLT_STEPS.length - 1)) * 250;
      const aAngle = -125 + (aIdx / (DC_AMP_STEPS.length - 1)) * 250;

      return (
        <>
          {/* Exact black LED readout window on right side of LP3005 */}
          <div
            dir="ltr"
            className={`pointer-events-none absolute left-[51%] right-[7%] top-[6%] h-[26.5%] rounded-[2px] flex flex-col justify-center px-2 font-mono-tech font-black leading-none transition-colors ${
              on ? 'bg-[#070a09]' : 'bg-[#0c0e11]'
            }`}
          >
            <div className={`text-[13px] text-right ${on ? 'text-emerald-400 drop-shadow-[0_0_5px_#34d399]' : 'text-[#13241c]'}`}>
              {on ? `${v.toFixed(1)} V` : '00.0 V'}
            </div>
            <div className={`text-[13px] text-right mt-0.5 ${on ? 'text-amber-400 drop-shadow-[0_0_5px_#fbbf24]' : 'text-[#241e10]'}`}>
              {on ? `${a.toFixed(2)} A` : '0.00 A'}
            </div>
          </div>

          {/* Invisible hit zone on real red POWER rocker */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => runAction(e, 'toggle')}
            title={`تشغيل مصدر DC: ${on ? 'ON' : 'OFF'}`}
            aria-label="مفتاح تشغيل مصدر DC"
            className={`absolute left-[11%] bottom-[26%] w-[12%] h-[11%] cursor-pointer rounded-[2px] transition-all ${
              on ? 'bg-red-500/10' : 'bg-black/40 shadow-[inset_0_2px_6px_rgba(0,0,0,0.7)]'
            }`}
          />
          <span
            className={`pointer-events-none absolute left-[28%] bottom-[30%] w-2 h-2 rounded-full ${
              on ? 'bg-emerald-400 shadow-[0_0_7px_#34d399]' : 'bg-transparent'
            }`}
          />

          {/* Invisible hit zone over real VOLTAGE Coarse knob */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => patchSettings(e, { dcVoltage: cycleValue(DC_VOLT_STEPS, v) })}
            title={`مقبض الفولتية DC: ${v}V`}
            aria-label="مقبض الفولتية"
            className="absolute left-[11.5%] top-[42.5%] w-[11.5%] h-[12%] rounded-full cursor-pointer bg-transparent"
          >
            <div
              className="w-full h-full relative transition-transform duration-200"
              style={{ transform: `rotate(${vAngle}deg)` }}
            >
              <span className="absolute top-[10%] left-1/2 -translate-x-1/2 w-[2px] h-[28%] rounded-full bg-white/90" />
            </div>
          </button>

          {/* Invisible hit zone over real CURRENT Coarse knob */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => patchSettings(e, { dcCurrent: cycleValue(DC_AMP_STEPS, a) })}
            title={`مقبض التيار DC: ${a}A`}
            aria-label="مقبض التيار"
            className="absolute left-[54.5%] top-[42.5%] w-[11.5%] h-[12%] rounded-full cursor-pointer bg-transparent"
          >
            <div
              className="w-full h-full relative transition-transform duration-200"
              style={{ transform: `rotate(${aAngle}deg)` }}
            >
              <span className="absolute top-[10%] left-1/2 -translate-x-1/2 w-[2px] h-[28%] rounded-full bg-white/90" />
            </div>
          </button>
        </>
      );
    }

    // ─── 4) Digital Meters & PID Temp Controller (lp_38, lp_39, lp_40, lp_45)
    if (t === 'lp_38' || t === 'lp_39' || t === 'lp_40' || t === 'lp_45') {
      const isTemp = t === 'lp_45';
      const isAmmeter = t === 'lp_38';
      const powered = Boolean(isSimRunning && meterState?.powered);
      const valDisplay = isTemp
        ? `${settings.tempSetC ?? 60}°C`
        : isAmmeter
        ? `${(powered ? meterState?.currentAmps ?? 0 : settings.ratedAmps ?? 0).toFixed(1)}A`
        : `${Math.round(powered ? meterState?.voltageApplied ?? 0 : settings.gridVoltage ?? (t === 'lp_40' ? 400 : 230))}V`;

      const adjust = (e: React.MouseEvent, delta: number) => {
        if (isTemp) {
          patchSettings(e, { tempSetC: Math.max(0, Math.min(400, (settings.tempSetC ?? 60) + delta * 5)) });
        } else if (isAmmeter) {
          patchSettings(e, { ratedAmps: Math.max(1, Math.min(500, (settings.ratedAmps ?? 20) + delta * 5)) });
        } else {
          patchSettings(e, { gridVoltage: Math.max(50, Math.min(500, (settings.gridVoltage ?? 230) + delta * 10)) });
        }
      };

      return (
        <>
          <div
            dir="ltr"
            className={`pointer-events-none absolute left-[17%] right-[17%] top-[21%] h-[20%] rounded-[2px] flex items-center justify-center font-mono-tech font-black text-[11px] transition-colors ${
              powered || meterSetMode
                ? meterSetMode
                  ? 'bg-[#1a1300] text-amber-300 animate-pulse'
                  : 'bg-[#170505] text-red-500 shadow-[inset_0_0_6px_rgba(239,68,68,0.45)]'
                : 'bg-[#121215]/85 text-slate-700'
            }`}
          >
            {powered || meterSetMode ? valDisplay : ''}
          </div>
          {/* Invisible hit zones over front keypad buttons */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => {
              e.stopPropagation();
              setMeterSetMode((m) => !m);
            }}
            title="SET"
            aria-label="زر الضبط"
            className="absolute left-[14%] bottom-[16%] w-[24%] h-[18%] cursor-pointer bg-transparent active:bg-black/20 rounded-xs"
          />
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => adjust(e, 1)}
            title="رفع"
            aria-label="رفع القيمة"
            className="absolute left-[39%] bottom-[16%] w-[22%] h-[18%] cursor-pointer bg-transparent active:bg-black/20 rounded-xs"
          />
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => adjust(e, -1)}
            title="خفض"
            aria-label="خفض القيمة"
            className="absolute right-[14%] bottom-[16%] w-[22%] h-[18%] cursor-pointer bg-transparent active:bg-black/20 rounded-xs"
          />
        </>
      );
    }

    // ─── 5) Digital Weekly Timer (lp_17): exact LCD + real P / D+ / H+ / M+ / RESET / CLOCK / MANUAL buttons
    if (t === 'lp_17') {
      const powered = Boolean(isCoilActive || st.energized);
      const hh = String(timerHour).padStart(2, '0');
      const mm = String(timerMin).padStart(2, '0');
      return (
        <>
          <div
            dir="ltr"
            className="pointer-events-none absolute left-[15.5%] right-[15.5%] top-[31.5%] h-[17%] rounded-[2px] bg-[#9eb09b]/95 flex flex-col items-center justify-center font-mono-tech font-black text-slate-950 leading-none"
          >
            <div className="w-full px-1 flex justify-end text-[6px] tracking-tight">
              <span>{powered ? 'ON' : 'OFF'}</span>
            </div>
            <div className="text-[14px] tracking-wider flex items-baseline gap-1">
              <span>
                {hh}:{mm}
              </span>
              <span className="text-[6.5px] font-bold">{timerAutoMode}</span>
            </div>
          </div>

          {/* Real row of 4 small grey buttons: P, D+, H+, M+ */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => patchSettings(e, { timerSec: cycleValue(TIMER_STEPS, settings.timerSec ?? 5) })}
            title="برمجة (P)"
            aria-label="برمجة المؤقت"
            className="absolute left-[11%] top-[59.5%] w-[14.5%] h-[4.8%] cursor-pointer rounded-full bg-transparent active:bg-black/25"
          />
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => {
              e.stopPropagation();
              setTimerHour((h) => (h + 1) % 24);
            }}
            title="اليوم (D+)"
            aria-label="تقديم اليوم"
            className="absolute left-[31.5%] top-[59.5%] w-[14.5%] h-[4.8%] cursor-pointer rounded-full bg-transparent active:bg-black/25"
          />
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => {
              e.stopPropagation();
              setTimerHour((h) => (h + 1) % 24);
            }}
            title="الساعة (H+)"
            aria-label="زيادة الساعة"
            className="absolute left-[53%] top-[59.5%] w-[14.5%] h-[4.8%] cursor-pointer rounded-full bg-transparent active:bg-black/25"
          />
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => {
              e.stopPropagation();
              setTimerMin((m) => (m + 5) % 60);
            }}
            title="الدقيقة (M+)"
            aria-label="زيادة الدقيقة"
            className="absolute left-[74%] top-[59.5%] w-[14.5%] h-[4.8%] cursor-pointer rounded-full bg-transparent active:bg-black/25"
          />
          {/* Real bottom row: RESET, CLOCK, MANUAL */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => {
              e.stopPropagation();
              setTimerHour(12);
              setTimerMin(0);
              setTimerAutoMode('AUTO');
              runAction(e, 'reset');
            }}
            title="إعادة ضبط (RESET)"
            aria-label="إعادة ضبط المؤقت"
            className="absolute left-[15%] top-[67%] w-[18%] h-[4.8%] cursor-pointer rounded-full bg-transparent active:bg-black/25"
          />
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => {
              e.stopPropagation();
              setTimerMin((m) => (m + 1) % 60);
            }}
            title="الساعة (CLOCK)"
            aria-label="ضبط الساعة"
            className="absolute left-[45%] top-[67%] w-[18%] h-[4.8%] cursor-pointer rounded-full bg-transparent active:bg-black/25"
          />
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => {
              e.stopPropagation();
              setTimerAutoMode((mode) => (mode === 'AUTO' ? 'ON' : mode === 'ON' ? 'OFF' : 'AUTO'));
              runAction(e, 'toggle');
            }}
            title="يدوي / تلقائي (MANUAL)"
            aria-label="تبديل وضع المؤقت"
            className="absolute left-[69%] top-[67%] w-[18%] h-[4.8%] cursor-pointer rounded-full bg-transparent active:bg-black/25"
          />
        </>
      );
    }

    // ─── 6) Classic delay timer (lp_11)
    if (kind === 'timer') {
      const powered = Boolean(isCoilActive || st.energized);
      return (
        <span
          className={`pointer-events-none absolute top-[24%] right-[22%] w-2.5 h-2.5 rounded-full ${
            powered ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-transparent'
          }`}
        />
      );
    }

    // ─── 7) Phase Failure Relay (lp_12): purely reactive LED indicator (no invented toggle overlay)
    if (kind === 'phase_relay') {
      const ok = phaseRelayState ? phaseRelayState.healthy : st.phaseFault !== 'L1';
      return (
        <span
          className={`pointer-events-none absolute top-[20%] right-[22%] w-2.5 h-2.5 rounded-full ${
            isSimRunning
              ? ok
                ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                : 'bg-red-500 animate-pulse shadow-[0_0_8px_#ef4444]'
              : 'bg-transparent'
          }`}
        />
      );
    }

    // ─── 8) RELAYS & CONTACTORS: NO manual toggle! Strictly coil-energized live reactions!
    if (t === 'lp_13') {
      // SSR-40DA: glow the REAL red input LED dot when 3(+)-4(-) receives power
      return isCoilActive ? (
        <span className="pointer-events-none absolute left-[71.5%] top-[37.5%] w-[6.5%] h-[5%] rounded-full bg-red-500 shadow-[0_0_12px_#ef4444,0_0_4px_#fca5a5]" />
      ) : null;
    }

    if (t === 'lp_14') {
      // 14-Pin 4PDT Relay: LIVE reactive schematic drawn directly over the relay's printed 4PDT diagram!
      const poles = [
        { cx: 36, ncX: 31, noX: 42 },
        { cx: 52, ncX: 47, noX: 57 },
        { cx: 67, ncX: 62, noX: 72 },
        { cx: 82, ncX: 77, noX: 87 },
      ];
      return (
        <svg
          viewBox="0 0 124 174"
          className="pointer-events-none absolute inset-0 w-full h-full"
        >
          {/* Reactive coil rectangle matching printed A1(13)–A2(14) coil */}
          <rect
            x="55"
            y="84"
            width="18"
            height="10"
            rx="1"
            fill={isCoilActive ? 'rgba(245,158,11,0.85)' : 'rgba(15,23,42,0.55)'}
            stroke={isCoilActive ? '#fde047' : '#38bdf8'}
            strokeWidth="1"
          />
          {isCoilActive && (
            <line x1="55" y1="94" x2="73" y2="84" stroke="#fef08a" strokeWidth="1.2" />
          )}
          {/* 4 live swinging changeover blades (9→1/5, 10→2/6, 11→3/7, 12→4/8) */}
          {poles.map((p, idx) => (
            <line
              key={idx}
              x1={p.cx + 4}
              y1="74"
              x2={isCoilActive ? p.noX + 3 : p.ncX + 3}
              y2="60"
              stroke={isCoilActive ? '#34d399' : '#38bdf8'}
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          ))}
        </svg>
      );
    }

    if (t === 'lp_15') {
      // Safety Relay 24VDC: light up REAL POWER / CH1 / CH2 / OUT LEDs
      return isCoilActive ? (
        <>
          <span className="pointer-events-none absolute left-[28%] top-[37.4%] w-[7%] h-[3.2%] rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="pointer-events-none absolute left-[28%] top-[42.2%] w-[7%] h-[3.2%] rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="pointer-events-none absolute left-[28%] top-[47.0%] w-[7%] h-[3.2%] rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="pointer-events-none absolute left-[28%] top-[51.8%] w-[7%] h-[3.2%] rounded-full bg-red-500 shadow-[0_0_8px_#ef4444]" />
        </>
      ) : null;
    }

    if (t === 'lp_16') {
      // Impulse Latching Relay: realistic physical indicator flag ON/OFF synced strictly with coil pulse
      return (
        <div
          dir="ltr"
          className={`pointer-events-none absolute left-[69.5%] top-[60.5%] w-[19%] h-[9.5%] rounded-[1px] flex flex-col items-center justify-center font-mono-tech font-black text-[6px] leading-none transition-colors ${
            isCoilActive ? 'bg-emerald-600 text-white' : 'bg-[#8f1d1d] text-white'
          }`}
        >
          <span>{isCoilActive ? 'ON' : 'OFF'}</span>
          <span className="text-[7px]">{isCoilActive ? 'I' : 'O'}</span>
        </div>
      );
    }

    if (t === 'lp_18') {
      // Contactor 2P 25A: real orange window shifts physically between I ON and O OFF (NO manual click!)
      return (
        <div
          dir="ltr"
          className={`pointer-events-none absolute left-[40.5%] top-[43.5%] w-[19%] h-[11%] rounded-[1px] flex items-center justify-center font-mono-tech font-black text-[9px] transition-all duration-150 ${
            isCoilActive
              ? 'bg-[#e86214] text-white shadow-[inset_0_2px_4px_rgba(0,0,0,0.45)] translate-y-[1px]'
              : 'bg-slate-900/85 text-slate-200'
          }`}
        >
          {isCoilActive ? 'I ON' : 'O OFF'}
        </div>
      );
    }

    if (t === 'lp_19') {
      // Contactor 4P 40A: real orange plunger drops mechanically from 0 to I ONLY when coil A1-A2 is energized
      return (
        <div
          dir="ltr"
          className={`pointer-events-none absolute left-[28.5%] w-[19.5%] h-[10.5%] rounded-[2px] flex items-center justify-center font-mono-tech font-black text-[12px] transition-all duration-150 ${
            isCoilActive
              ? 'top-[47%] bg-[#e86214] text-white shadow-[inset_0_3px_5px_rgba(0,0,0,0.55)]'
              : 'top-[43.5%] bg-[#f57c24]/95 text-slate-950 shadow-[0_2px_4px_rgba(0,0,0,0.35)]'
          }`}
        >
          {isCoilActive ? 'I' : '0'}
        </div>
      );
    }

    // ─── 9) Thermal Overload Relay (lp_22): invisible hit zones over real yellow dial, STOP, RESET, TEST
    if (kind === 'overload') {
      const amps = settings.ratedAmps ?? 16;
      const steps = [12, 14, 16, 18];
      const idx = Math.max(0, steps.indexOf(amps));
      const angle = -60 + idx * 40;
      return (
        <>
          {/* Yellow current dial */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => patchSettings(e, { ratedAmps: cycleValue(steps, amps) })}
            title={`ضبط تيار الأوفرلود: ${amps}A`}
            aria-label="قرص تيار الأوفرلود"
            className="absolute left-[16%] top-[36%] w-[15%] h-[14%] rounded-full cursor-pointer bg-transparent"
          >
            <div
              className="w-full h-full relative transition-transform duration-150"
              style={{ transform: `rotate(${angle}deg)` }}
            >
              <span className="absolute top-[12%] left-1/2 -translate-x-1/2 w-[2px] h-[30%] bg-slate-900 rounded-full" />
            </div>
          </button>
          {/* Real red STOP button */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => runAction(e, 'test_trip')}
            title="زر الإيقاف STOP"
            aria-label="زر إيقاف الأوفرلود"
            className="absolute left-[13.5%] top-[57%] w-[11%] h-[8%] cursor-pointer bg-transparent active:bg-black/30 rounded-[2px]"
          />
          {/* Real blue RESET button */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => runAction(e, 'reset')}
            title="زر إعادة الضبط RESET"
            aria-label="زر إعادة ضبط الأوفرلود"
            className="absolute left-[38.5%] top-[57%] w-[12%] h-[8%] cursor-pointer bg-transparent active:bg-black/30 rounded-[2px]"
          />
          {/* Real TEST slide recess */}
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => runAction(e, 'test_trip')}
            title="اختبار الفصل TEST"
            aria-label="زر اختبار الأوفرلود"
            className={`absolute left-[54%] top-[58%] w-[16%] h-[6.5%] cursor-pointer rounded-[2px] ${
              st.tripped ? 'bg-red-500/45 animate-pulse' : 'bg-transparent active:bg-black/30'
            }`}
          />
        </>
      );
    }

    // ─── 10) Phase Selector (lp_23) & Changeover (lp_43): invisible hit zone rotating the real knob
    if (kind === 'phase_selector' || kind === 'changeover') {
      const pos = st.selectorPos ?? 1;
      const lbl = pos === 0 ? '0' : `L${pos}`;
      const angle = pos === 0 ? -90 : pos === 1 ? -30 : pos === 2 ? 30 : 90;
      return (
        <button
          type="button"
          onPointerDown={stopProp}
          onClick={(e) => runAction(e, 'toggle')}
          title={`الوضع الحالي: ${lbl}`}
          aria-label="مفتاح اختيار الفاز"
          className="absolute left-[22%] right-[22%] top-[28%] h-[36%] rounded-full cursor-pointer bg-transparent"
        >
          <div
            className="w-full h-full relative transition-transform duration-200"
            style={{ transform: `rotate(${angle}deg)` }}
          >
            <span className="absolute top-[10%] left-1/2 -translate-x-1/2 w-[3px] h-[26%] rounded-full bg-white/85 shadow" />
          </div>
        </button>
      );
    }

    // ─── 11) Fire Alarm Control Panel (lp_24): real LCD + invisible button hit zones
    if (kind === 'fire_panel') {
      const alarm = Boolean(st.alarmActive);
      return (
        <>
          <div
            dir="ltr"
            className={`pointer-events-none absolute left-[18%] right-[18%] top-[20%] h-[18%] rounded-[2px] flex items-center justify-center font-mono-tech font-black text-[7.5px] ${
              alarm
                ? 'bg-red-950/95 text-red-200 animate-pulse'
                : 'bg-emerald-950/90 text-emerald-300'
            }`}
          >
            {alarm ? (panelSilenced ? 'SILENCED' : 'FIRE ALARM') : 'SYSTEM OK'}
          </div>
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => {
              e.stopPropagation();
              setPanelSilenced(false);
              if (alarm) runAction(e, 'toggle');
            }}
            title="RESET"
            aria-label="إعادة ضبط لوحة الإنذار"
            className="absolute left-[14%] bottom-[25%] w-[34%] h-[11%] cursor-pointer bg-transparent active:bg-black/25 rounded-xs"
          />
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => {
              e.stopPropagation();
              setPanelSilenced((s) => !s);
            }}
            title="SILENCE"
            aria-label="كتم الإنذار"
            className="absolute right-[14%] bottom-[25%] w-[34%] h-[11%] cursor-pointer bg-transparent active:bg-black/25 rounded-xs"
          />
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => runAction(e, 'toggle')}
            title="TEST"
            aria-label="اختبار الإنذار"
            className="absolute right-[14%] bottom-[13%] w-[34%] h-[11%] cursor-pointer bg-transparent active:bg-black/25 rounded-xs"
          />
        </>
      );
    }

    // ─── 12) Fire Devices (lp_25..lp_27)
    if (kind === 'fire_device') {
      const alarm = Boolean(st.alarmActive || isRinging);
      return (
        <button
          type="button"
          onPointerDown={stopProp}
          onClick={(e) => runAction(e, 'toggle')}
          title={alarm ? 'إيقاف الإنذار' : 'اختبار الإنذار'}
          aria-label="جهاز إنذار"
          className={`absolute inset-[18%] rounded-full cursor-pointer transition-colors ${
            alarm ? 'bg-red-500/35 ring-2 ring-red-400 animate-pulse' : 'bg-transparent'
          }`}
        />
      );
    }

    // ─── 13) Multimeter (lp_44): real LCD readout + invisible rotating dial hit zone
    if (t === 'lp_44') {
      const mode = MULTIMETER_MODES[dmmModeIdx];
      const reading =
        mode.key === 'ACV'
          ? isSimRunning
            ? `${settings.gridVoltage ?? 230}V`
            : '0.0V'
          : mode.key === 'DCV'
          ? isSimRunning
            ? `${settings.dcVoltage ?? 12}V`
            : '0.0V'
          : mode.key === 'ACA'
          ? isSimRunning
            ? `${(meterState?.currentAmps ?? 0).toFixed(1)}A`
            : '0.0A'
          : '0.4Ω';

      return (
        <>
          <div
            dir="ltr"
            className="pointer-events-none absolute left-[24%] right-[24%] top-[14%] h-[16%] rounded-[2px] bg-[#8fa888]/95 flex items-center justify-center font-mono-tech font-black text-[9.5px] text-slate-950"
          >
            {reading}
          </div>
          <button
            type="button"
            onPointerDown={stopProp}
            onClick={(e) => {
              e.stopPropagation();
              setDmmModeIdx((i) => (i + 1) % MULTIMETER_MODES.length);
            }}
            title={`وضع الملتيميتر: ${mode.label}`}
            aria-label="تدوير قرص الملتيميتر"
            className="absolute left-[26%] right-[26%] top-[44%] h-[28%] rounded-full cursor-pointer bg-transparent"
          >
            <div
              className="w-full h-full relative transition-transform duration-200"
              style={{ transform: `rotate(${mode.angle}deg)` }}
            >
              <span className="absolute top-[10%] left-1/2 -translate-x-1/2 w-[3px] h-[36%] rounded-full bg-white/80" />
            </div>
          </button>
        </>
      );
    }

    // ─── 14) Gang Switches (1..4 gang, 1-way & 2-way): pure invisible rocker hit zones with subtle pressed shadow
    if (kind === 'gang_1w' || kind === 'gang_2w') {
      const count = def.gangCount ?? 1;
      const gangs =
        st.gangs && st.gangs.length === count ? st.gangs : Array.from({ length: count }, () => false);
      const insetX =
        count === 1 ? 'left-[32%] right-[32%]' : count === 2 ? 'left-[20%] right-[20%]' : 'left-[13%] right-[13%]';
      return (
        <div
          onPointerDown={stopProp}
          className={`absolute ${insetX} top-[20%] bottom-[20%] flex gap-[3px]`}
        >
          {gangs.map((gOn, idx) => (
            <button
              key={idx}
              type="button"
              onClick={(e) => runAction(e, 'gang', idx)}
              title={`مفتاح ${idx + 1}: ${gOn ? 'تشغيل' : 'إيقاف'}`}
              aria-label={`مفتاح ${idx + 1}`}
              className={`flex-1 h-full cursor-pointer transition-all duration-150 ${
                gOn
                  ? 'bg-slate-900/12 shadow-[inset_0_-8px_12px_rgba(0,0,0,0.22)]'
                  : 'bg-white/5 shadow-[inset_0_6px_10px_rgba(0,0,0,0.12)]'
              }`}
            />
          ))}
        </div>
      );
    }

    // ─── 15) Fan Speed Regulator (sw_fan_reg): invisible hit zone rotating the real dial
    if (kind === 'fan_reg') {
      const speed = st.fanSpeed ?? 3;
      const angle = -125 + (speed / 5) * 250;
      return (
        <button
          type="button"
          onPointerDown={stopProp}
          onClick={(e) => runAction(e, speed >= 5 ? 'fan_down' : 'fan_up')}
          title={`سرعة المروحة: ${speed}/5`}
          aria-label="مقبض سرعة المروحة"
          className="absolute left-[22%] right-[22%] top-[28%] bottom-[26%] rounded-full cursor-pointer bg-transparent"
        >
          <div
            className="w-full h-full relative transition-transform duration-200 ease-out"
            style={{ transform: `rotate(${angle}deg)` }}
          >
            <span className="absolute top-[12%] left-1/2 -translate-x-1/2 w-[3px] h-[26%] rounded-full bg-slate-900/90" />
          </div>
        </button>
      );
    }

    // ─── 16) 13A Socket Switch & 32A DP Switch
    if (kind === 'socket_sw') {
      const on = st.closed !== false;
      return (
        <button
          type="button"
          onPointerDown={stopProp}
          onClick={(e) => runAction(e, 'toggle')}
          title={`مفتاح المقبس: ${on ? 'ON' : 'OFF'}`}
          aria-label="مفتاح المقبس"
          className={`absolute right-[18%] top-[14%] w-[24%] h-[28%] rounded-xs cursor-pointer transition-all ${
            on ? 'bg-red-500/20 shadow-[inset_0_-4px_6px_rgba(0,0,0,0.3)]' : 'bg-black/15'
          }`}
        />
      );
    }

    if (kind === 'dp_switch') {
      const on = st.closed !== false;
      return (
        <button
          type="button"
          onPointerDown={stopProp}
          onClick={(e) => runAction(e, 'toggle')}
          title={`مفتاح 32A: ${on ? 'ON' : 'OFF'}`}
          aria-label="مفتاح 32 أمبير"
          className={`absolute left-[32%] right-[28%] top-[24%] h-[44%] rounded-xs cursor-pointer transition-all ${
            on ? 'bg-red-600/20 shadow-[inset_0_-6px_10px_rgba(0,0,0,0.35)]' : 'bg-black/20'
          }`}
        />
      );
    }

    // ─── 17) Pushbuttons & Emergency Stop
    if (kind === 'push_no' || kind === 'push_nc') {
      return (
        <button
          type="button"
          onPointerDown={(e) => runAction(e, 'press')}
          onPointerUp={(e) => runAction(e, 'release')}
          onPointerLeave={(e) => {
            if (st.pressed) runAction(e, 'release');
          }}
          title={kind === 'push_no' ? 'زر التشغيل (START)' : 'زر الإيقاف (STOP)'}
          aria-label={kind === 'push_no' ? 'تشغيل' : 'إيقاف'}
          className={`absolute left-[12%] right-[12%] top-[6%] h-[50%] rounded-full cursor-pointer transition-transform ${
            st.pressed ? 'scale-92 bg-black/25' : 'bg-transparent'
          }`}
        />
      );
    }

    if (kind === 'e_stop') {
      const latched = Boolean(st.pressed);
      return (
        <button
          type="button"
          onPointerDown={stopProp}
          onClick={(e) => runAction(e, 'toggle')}
          title={latched ? 'إعادة تحرير زر الطوارئ' : 'إيقاف الطوارئ'}
          aria-label="زر الطوارئ"
          className={`absolute left-[8%] right-[8%] top-[4%] h-[52%] rounded-full cursor-pointer transition-transform ${
            latched ? 'scale-92 bg-red-900/35' : 'bg-transparent'
          }`}
        />
      );
    }

    // ─── 18) Sensors (Float, Photocell, Pressure, Limit): pure invisible hit zone
    if (kind === 'float_switch' || kind === 'photocell' || kind === 'sensor_toggle' || kind === 'thermostat') {
      return (
        <button
          type="button"
          onPointerDown={stopProp}
          onClick={(e) => runAction(e, 'toggle')}
          title="تبديل حالة الحساس"
          aria-label="حالة الحساس"
          className="absolute inset-[18%] rounded-xl cursor-pointer bg-transparent active:bg-black/15"
        />
      );
    }

    return null;
  };

  const isMotorDevice = component.type === 'lp_36' || component.type === 'lp_37';

  return (
    <div
      className={`relative w-full h-full select-none transition-all duration-200 ${
        isLit
          ? 'drop-shadow-[0_0_24px_rgba(250,204,21,0.95)]'
          : isRinging
          ? 'drop-shadow-[0_0_18px_rgba(239,68,68,0.95)] animate-pulse'
          : isRunningMotor
          ? `drop-shadow-[0_0_16px_rgba(52,211,153,0.85)] ${isMotorDevice ? 'motor-vibrating' : ''}`
          : isActive
          ? 'drop-shadow-[0_0_12px_rgba(34,211,238,0.55)]'
          : 'drop-shadow-[0_6px_14px_rgba(15,23,42,0.32)]'
      }`}
    >
      {/* Pure high-resolution transparent cutout PNG — preserved completely intact */}
      <img
        src={activeImgSrc}
        alt={isShowingBack ? `${def.nameAr} - الخلف` : def.nameAr}
        draggable={false}
        className="w-full h-full object-contain pointer-events-none select-none"
      />

      {/* Warm glow overlays for lit LED bulb (lp_35) & powered heater (lp_31) */}
      {isLit && component.type === 'lp_35' && (
        <div className="pointer-events-none absolute left-[18%] right-[18%] top-[6%] h-[58%] rounded-full bg-amber-300/45 blur-md animate-pulse" />
      )}
      {isActive && component.type === 'lp_31' && (
        <div className="pointer-events-none absolute inset-[22%] rounded-xl bg-orange-500/35 blur-md animate-pulse" />
      )}
      {/* Spinning rotor indicator for running fans (lp_28 / lp_29) & motors (lp_36 / lp_37) */}
      {isRunningMotor && isMotorDevice && (
        <div
          className={`pointer-events-none absolute flex items-center justify-center ${
            component.type === 'lp_36'
              ? 'left-[72%] top-[34%] w-[20%] h-[32%]'
              : 'left-[70%] top-[56%] w-[22%] h-[22%]'
          }`}
        >
          <span className="w-full h-full rounded-full border-2 border-dashed border-emerald-400 bg-emerald-400/15 animate-spin" />
          <span className="absolute w-2 h-2 rounded-full bg-emerald-300 shadow-[0_0_8px_#34d399]" />
        </div>
      )}
      {isRunningMotor && !isMotorDevice && (
        <div className="pointer-events-none absolute inset-[20%] rounded-full border-2 border-dashed border-emerald-400/80 animate-spin" />
      )}

      {/* Authentic invisible/embedded interactive overlays matching the real device hardware */}
      {renderInteractiveOverlays()}

      {/* Small corner flip button for switches/sockets with separate front & back photos */}
      {def.backImageUrl && onInteractiveAction && (
        <button
          type="button"
          onPointerDown={stopProp}
          onClick={(e) => runAction(e, 'flip')}
          title={isShowingBack ? 'العودة للوجه الأمامي' : 'قلب للخلف للتوصيل'}
          aria-label={isShowingBack ? 'عرض الوجه الأمامي' : 'عرض الوجه الخلفي'}
          className={`absolute -top-2.5 -right-2.5 z-30 w-6 h-6 rounded-full flex items-center justify-center border shadow-md cursor-pointer transition-transform active:scale-90 ${
            isShowingBack
              ? 'bg-amber-500 text-slate-950 border-amber-200 hover:bg-amber-400'
              : 'bg-slate-900/90 text-white border-white/60 hover:bg-blue-600'
          }`}
        >
          <RefreshCw
            className={`w-3.5 h-3.5 transition-transform duration-300 ${isShowingBack ? 'rotate-180' : ''}`}
          />
        </button>
      )}
    </div>
  );
};
