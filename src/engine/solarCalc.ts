import { IEC_BREAKERS, IEC_CABLES } from './electricalCalc';
import {
  SolarAssumptions,
  SolarLoadItem,
  SolarSizingResult,
  SolarStepExplanation,
  SolarWarning,
} from '../types/solar';

const STANDARD_INVERTERS_W = [600, 1000, 1500, 2000, 3000, 5000, 8000, 10000, 12000, 15000];
const STANDARD_MPPT_A = [20, 30, 40, 50, 60, 80, 100, 120, 150, 200];
const HEAVY_DC_CABLES_MM2 = [
  { mm2: 6, maxA: 42 },
  { mm2: 10, maxA: 58 },
  { mm2: 16, maxA: 78 },
  { mm2: 25, maxA: 105 },
  { mm2: 35, maxA: 135 },
  { mm2: 50, maxA: 170 },
  { mm2: 70, maxA: 215 },
  { mm2: 95, maxA: 260 },
];

export function calculateSolarSystem(
  loads: SolarLoadItem[],
  assumptions: SolarAssumptions
): SolarSizingResult {
  // 1. Daily Energy & Peak Powers
  let dailyEnergyWh = 0;
  let peakRunningWatts = 0;
  let maxSurgeExtraWatts = 0;

  for (const item of loads) {
    const qty = Math.max(0, item.quantity);
    const w = Math.max(0, item.watts);
    const h = Math.max(0, item.hoursPerDay);
    const totalItemW = w * qty;
    dailyEnergyWh += totalItemW * h;
    peakRunningWatts += totalItemW;

    // Worst-case motor/compressor starting surge when other loads are running
    const surgeExtra = w * Math.max(0, item.surgeMultiplier - 1);
    if (surgeExtra > maxSurgeExtraWatts) maxSurgeExtraWatts = surgeExtra;
  }

  const peakSurgeWatts = peakRunningWatts + maxSurgeExtraWatts;

  // 2. System Voltage Selection
  let effectiveVoltage: 12 | 24 | 48 = assumptions.systemVoltage;
  if (assumptions.autoVoltage) {
    if (peakRunningWatts <= 1200 && dailyEnergyWh <= 3000) effectiveVoltage = 12;
    else if (peakRunningWatts <= 3500 && dailyEnergyWh <= 9000) effectiveVoltage = 24;
    else effectiveVoltage = 48;
  }
  // Never let system voltage be smaller than single battery unit voltage
  if (effectiveVoltage < assumptions.batteryVolts) {
    effectiveVoltage = assumptions.batteryVolts;
  }

  // 3. Solar PV Array Sizing
  const lossFactor = Math.max(0.4, 1 - assumptions.systemLossPercent / 100);
  const sunHours = Math.max(1, assumptions.sunHours);
  const requiredPvEnergyWh = dailyEnergyWh / lossFactor;
  const requiredPvWatts = requiredPvEnergyWh / sunHours;
  const panelWatts = Math.max(50, assumptions.panelWatts);
  const panelCount = dailyEnergyWh > 0 ? Math.max(1, Math.ceil(requiredPvWatts / panelWatts)) : 0;
  const totalPvInstalledWatts = panelCount * panelWatts;

  // Smart Series/Parallel string configuration (keeps Voc safely under ~145V for standard 150V MPPT)
  let panelsInSeries = 1;
  if (panelCount >= 2) {
    const maxSeriesUnder150V = Math.max(1, Math.floor(145 / Math.max(20, assumptions.panelVoc * 1.1)));
    if (effectiveVoltage === 48) {
      panelsInSeries = Math.min(panelCount, Math.min(3, maxSeriesUnder150V));
    } else if (effectiveVoltage === 24) {
      panelsInSeries = Math.min(panelCount, Math.min(2, maxSeriesUnder150V));
    } else {
      panelsInSeries = 1;
    }
    // Adjust if panelCount isn't cleanly divisible when > 1
    while (panelsInSeries > 1 && panelCount % panelsInSeries !== 0) {
      panelsInSeries--;
    }
  }
  const panelStringsParallel = panelCount > 0 ? Math.ceil(panelCount / panelsInSeries) : 0;
  const arrayVoc = panelsInSeries * assumptions.panelVoc;
  const panelImp = panelWatts / Math.max(12, assumptions.panelVmp);
  const arrayImp = panelStringsParallel * panelImp;

  // 4. Battery Bank Sizing
  const dod = Math.max(0.2, Math.min(0.95, assumptions.dodPercent / 100));
  const inverterEff = 0.92;
  const usableBatteryWh = dailyEnergyWh * Math.max(0.5, assumptions.autonomyDays);
  const totalBatteryWh = usableBatteryWh / (dod * inverterEff);
  const totalBatteryAhNeeded = totalBatteryWh / effectiveVoltage;

  const batteriesInSeries = Math.max(1, effectiveVoltage / assumptions.batteryVolts);
  const singleBattAh = Math.max(20, assumptions.batteryAh);
  const batteryStringsParallel =
    dailyEnergyWh > 0 ? Math.max(1, Math.ceil(totalBatteryAhNeeded / singleBattAh)) : 0;
  const batteryCount = batteriesInSeries * batteryStringsParallel;
  const totalBatteryInstalledAh = batteryStringsParallel * singleBattAh;

  // 5. Inverter Sizing
  const inverterTargetW = Math.max(peakRunningWatts * 1.25, peakSurgeWatts * 0.75);
  const recommendedInverterW =
    dailyEnergyWh > 0
      ? STANDARD_INVERTERS_W.find((w) => w >= inverterTargetW) ??
        Math.ceil(inverterTargetW / 1000) * 1000
      : 0;
  const recommendedInverterKva = Number((recommendedInverterW / 1000 / 0.8).toFixed(1));

  // 6. MPPT Charge Controller Sizing
  const mpptMinAmps = totalPvInstalledWatts > 0 ? (totalPvInstalledWatts / effectiveVoltage) * 1.2 : 0;
  const recommendedMpptAmps =
    totalPvInstalledWatts > 0
      ? STANDARD_MPPT_A.find((a) => a >= mpptMinAmps) ?? Math.ceil(mpptMinAmps / 10) * 10
      : 0;

  // 7. Cables & Protection Breakers
  const pvIscApprox = arrayImp * 1.25;
  const pvDcBreakerA =
    IEC_BREAKERS.find((b) => b >= pvIscApprox) ?? IEC_BREAKERS[IEC_BREAKERS.length - 1];
  const pvCableOption =
    IEC_CABLES.find((c) => c.mm2 >= 4 && c.maxAmps >= pvDcBreakerA) ??
    IEC_CABLES[IEC_CABLES.length - 1];
  // Check DC PV voltage drop over length
  const pvVoltage = panelsInSeries * assumptions.panelVmp;
  const pvDropRatio =
    pvVoltage > 0 ? (2 * 0.0178 * assumptions.pvCableLengthM * arrayImp) / (pvCableOption.mm2 * pvVoltage) : 0;
  const pvCableMm2 =
    pvDropRatio > 0.03
      ? IEC_CABLES.find((c) => c.mm2 > pvCableOption.mm2)?.mm2 ?? pvCableOption.mm2
      : pvCableOption.mm2;

  const maxBattCurrentA =
    recommendedInverterW > 0 ? recommendedInverterW / (effectiveVoltage * 0.88) : 0;
  const batteryFuseA = Math.max(20, Math.ceil((maxBattCurrentA * 1.25) / 10) * 10);
  const batteryCableMm2 =
    HEAVY_DC_CABLES_MM2.find((c) => c.maxA >= maxBattCurrentA)?.mm2 ?? 95;

  const acLoadAmps = recommendedInverterW > 0 ? recommendedInverterW / 230 : 0;
  const acBreakerA = IEC_BREAKERS.find((b) => b >= acLoadAmps * 1.15) ?? 63;
  const acCableMm2 =
    IEC_CABLES.find((c) => c.mm2 >= 2.5 && c.maxAmps >= acBreakerA)?.mm2 ?? 10;

  // 8. Educational Warnings
  const warnings: SolarWarning[] = [];
  if (effectiveVoltage === 12 && peakRunningWatts > 1500) {
    warnings.push({
      id: 'warn_12v_high_power',
      severity: 'error',
      titleAr: 'تنبيه: نظام 12V غير مناسب لهذه القدرة العالية!',
      detailAr: `قدرة الأحمال (${peakRunningWatts}W) تسحب أكثر من ${Math.round(
        maxBattCurrentA
      )} أمبير من البطاريات على 12 فولت. يُنصح برفع جهد النظام إلى 24V أو 48V لتقليل سماكة الأسلاك والفاقد.`,
    });
  }
  if (batteryStringsParallel > 4) {
    warnings.push({
      id: 'warn_parallel_batts',
      severity: 'warning',
      titleAr: 'كثرة صفوف البطاريات على التوازي',
      detailAr: `لديك ${batteryStringsParallel} صفوف بطاريات على التوازي. يفضّل استخدام بطاريات بسعة أكبر أو رفع جهد النظام إلى 48V لتقليل عدد الوصلات وضمان توازن الشحن.`,
    });
  }
  if (arrayVoc > 135) {
    warnings.push({
      id: 'warn_high_voc',
      severity: 'warning',
      titleAr: 'انتبه لجهد الدائرة المفتوحة (Voc)',
      detailAr: `جهد الألواح المفتوح وصل إلى ${arrayVoc.toFixed(
        0
      )}V. تأكد أن منظم الشحن MPPT يتحمل جهد دخل أعلى من ${Math.ceil(arrayVoc * 1.15)}V في الأجواء الباردة.`,
    });
  }

  // 9. Simplified Arabic Step-by-step Formulas
  const steps: SolarStepExplanation[] = [
    {
      id: 'step_energy',
      titleAr: '١. حساب الاستهلاك اليومي للطاقة (واط.ساعة)',
      formulaLtr: 'E_daily = Σ (Watts × Qty × Hours)',
      substitutionLtr: `E_daily = ${Math.round(dailyEnergyWh)} Wh/day (${(
        dailyEnergyWh / 1000
      ).toFixed(2)} kWh)`,
      noteAr: 'نضرب قدرة كل جهاز بعدده وبساعات تشغيله في اليوم ثم نجمعهم.',
    },
    {
      id: 'step_pv',
      titleAr: '٢. حساب قدرة وعدد الألواح الشمسية',
      formulaLtr: 'N_panels = (E_daily ÷ (1 - Loss) ÷ SunHours) ÷ Panel_W',
      substitutionLtr: `(${Math.round(dailyEnergyWh)} ÷ ${lossFactor.toFixed(
        2
      )} ÷ ${sunHours}h) ÷ ${panelWatts}W = ${panelCount} panels`,
      noteAr: `بعد تعويض فاقد النظام (${assumptions.systemLossPercent}%) وقسمة الناتج على ${sunHours} ساعات ذروة شمسية.`,
    },
    {
      id: 'step_batt',
      titleAr: '٣. حساب سعة وعدد البطاريات',
      formulaLtr: 'Ah_total = (E_daily × Days) ÷ (DoD × 0.92 × V_sys)',
      substitutionLtr: `(${Math.round(dailyEnergyWh)} × ${
        assumptions.autonomyDays
      }) ÷ (${dod.toFixed(2)} × 0.92 × ${effectiveVoltage}V) = ${Math.round(
        totalBatteryAhNeeded
      )} Ah -> ${batteryCount} pcs`,
      noteAr: `عمق التفريغ ${assumptions.dodPercent}% يحمي البطارية من التلف السريع ويزيد عمرها.`,
    },
    {
      id: 'step_inv_mppt',
      titleAr: '٤. اختيار حجم الإنفرتر ومنظم الشحن MPPT',
      formulaLtr: 'I_mppt = (Total_PV_W ÷ V_sys) × 1.2',
      substitutionLtr: `MPPT = (${totalPvInstalledWatts}W ÷ ${effectiveVoltage}V) × 1.2 = ${Math.round(
        mpptMinAmps
      )}A -> ${recommendedMpptAmps}A | Inv = ${recommendedInverterW}W`,
      noteAr: 'الإنفرتر يُختار أعلى من مجموع الأحمال مع مراعاة تيار بدء الثلاجات والمضخات.',
    },
  ];

  return {
    dailyEnergyWh,
    peakRunningWatts,
    peakSurgeWatts,
    effectiveVoltage,
    requiredPvEnergyWh,
    requiredPvWatts,
    panelCount,
    panelsInSeries,
    panelStringsParallel,
    totalPvInstalledWatts,
    arrayVoc,
    arrayImp,
    usableBatteryWh,
    totalBatteryWh,
    totalBatteryAhNeeded,
    batteryCount,
    batteriesInSeries,
    batteryStringsParallel,
    totalBatteryInstalledAh,
    recommendedInverterW,
    recommendedInverterKva,
    mpptMinAmps,
    recommendedMpptAmps,
    pvCableMm2,
    batteryCableMm2,
    acCableMm2,
    pvDcBreakerA,
    batteryFuseA,
    acBreakerA,
    steps,
    warnings,
  };
}
