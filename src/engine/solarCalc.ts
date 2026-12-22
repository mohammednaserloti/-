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

export function resolveLoadHours(item: SolarLoadItem): { dayH: number; nightH: number; totalH: number } {
  const hasSplit = item.dayHours !== undefined || item.nightHours !== undefined;
  if (hasSplit) {
    const dayH = Math.max(0, Number(item.dayHours ?? 0));
    const nightH = Math.max(0, Number(item.nightHours ?? 0));
    return { dayH, nightH, totalH: dayH + nightH };
  }
  const fallbackTotal = Math.max(0, Number(item.hoursPerDay ?? 0));
  const dayH = Number((fallbackTotal * 0.4).toFixed(1));
  const nightH = Number((fallbackTotal - dayH).toFixed(1));
  return { dayH, nightH, totalH: fallbackTotal };
}

export function calculateSolarSystem(
  loads: SolarLoadItem[],
  assumptions: SolarAssumptions
): SolarSizingResult {
  // 1. Daytime, Nighttime & Daily Energy + Peak Running / Starting Surge Power
  let dayEnergyWh = 0;
  let nightEnergyWh = 0;
  let peakRunningWatts = 0;
  let maxSurgeExtraWatts = 0;

  for (const item of loads) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const w = Math.max(0, Number(item.watts) || 0);
    if (qty === 0 || w === 0) continue;

    const { dayH, nightH } = resolveLoadHours(item);
    const totalItemW = w * qty;
    dayEnergyWh += totalItemW * dayH;
    nightEnergyWh += totalItemW * nightH;
    peakRunningWatts += totalItemW;

    // Worst-case motor/compressor starting surge when other loads are already running
    const surgeExtra = w * Math.max(0, (Number(item.surgeMultiplier) || 1) - 1);
    if (surgeExtra > maxSurgeExtraWatts) maxSurgeExtraWatts = surgeExtra;
  }

  const dailyEnergyWh = dayEnergyWh + nightEnergyWh;
  const peakSurgeWatts = peakRunningWatts + maxSurgeExtraWatts;

  // 2. System Voltage Selection
  let effectiveVoltage: 12 | 24 | 48 = assumptions.systemVoltage;
  if (assumptions.autoVoltage) {
    if (peakRunningWatts <= 1200 && dailyEnergyWh <= 3000) effectiveVoltage = 12;
    else if (peakRunningWatts <= 3500 && dailyEnergyWh <= 9000) effectiveVoltage = 24;
    else effectiveVoltage = 48;
  }
  if (effectiveVoltage < assumptions.batteryVolts) {
    effectiveVoltage = assumptions.batteryVolts;
  }

  // 3. Solar PV Array Sizing (Day loads directly + Night loads through battery charge efficiency)
  const lossFactor = Math.max(0.4, 1 - assumptions.systemLossPercent / 100);
  const batteryChargeEfficiency = assumptions.batteryType === 'lithium' ? 0.9 : 0.82;
  const sunHours = Math.max(1, assumptions.sunHours);
  const effectiveDailyLoadWh = dayEnergyWh + nightEnergyWh / batteryChargeEfficiency;
  const requiredPvEnergyWh = effectiveDailyLoadWh / lossFactor;
  const requiredPvWatts = requiredPvEnergyWh / sunHours;
  const panelWatts = Math.max(50, assumptions.panelWatts);
  const panelCount = dailyEnergyWh > 0 ? Math.max(1, Math.ceil(requiredPvWatts / panelWatts)) : 0;
  const totalPvInstalledWatts = panelCount * panelWatts;

  // Smart Series/Parallel string configuration (keeps Voc under ~145V for standard 150V MPPT)
  let panelsInSeries = 1;
  if (panelCount >= 2) {
    const maxSeriesUnder150V = Math.max(
      1,
      Math.floor(145 / Math.max(20, assumptions.panelVoc * 1.1))
    );
    if (effectiveVoltage === 48) {
      panelsInSeries = Math.min(panelCount, Math.min(3, maxSeriesUnder150V));
    } else if (effectiveVoltage === 24) {
      panelsInSeries = Math.min(panelCount, Math.min(2, maxSeriesUnder150V));
    } else {
      panelsInSeries = 1;
    }
    while (panelsInSeries > 1 && panelCount % panelsInSeries !== 0) {
      panelsInSeries--;
    }
  }
  const panelStringsParallel = panelCount > 0 ? Math.ceil(panelCount / panelsInSeries) : 0;
  const arrayVoc = panelsInSeries * assumptions.panelVoc;
  const panelImp = panelWatts / Math.max(12, assumptions.panelVmp);
  const arrayImp = panelStringsParallel * panelImp;

  // 4. Battery Bank Sizing (sized from NIGHTTIME energy × autonomy nights)
  const dod = Math.max(0.2, Math.min(0.95, assumptions.dodPercent / 100));
  const inverterEff = 0.92;
  const autonomyDays = Math.max(0.5, assumptions.autonomyDays);
  const usableBatteryWh = nightEnergyWh * autonomyDays;
  const totalBatteryWh = nightEnergyWh > 0 ? usableBatteryWh / (dod * inverterEff) : 0;
  const totalBatteryAhNeeded = totalBatteryWh / effectiveVoltage;

  const batteriesInSeries = Math.max(1, effectiveVoltage / assumptions.batteryVolts);
  const singleBattAh = Math.max(20, assumptions.batteryAh);
  const batteryStringsParallel =
    nightEnergyWh > 0 ? Math.max(1, Math.ceil(totalBatteryAhNeeded / singleBattAh)) : 0;
  const batteryCount = batteriesInSeries * batteryStringsParallel;
  const totalBatteryInstalledAh = batteryStringsParallel * singleBattAh;

  // 5. Inverter Sizing (Continuous Running + Starting Surge margin)
  const inverterContinuousTargetW = Math.max(peakRunningWatts * 1.25, peakSurgeWatts * 0.75);
  const recommendedInverterW =
    peakRunningWatts > 0
      ? STANDARD_INVERTERS_W.find((w) => w >= inverterContinuousTargetW) ??
        Math.ceil(inverterContinuousTargetW / 1000) * 1000
      : 0;
  const recommendedInverterKva = Number((recommendedInverterW / 1000 / 0.8).toFixed(1));

  // 6. MPPT Charge Controller Sizing
  const mpptMinAmps =
    totalPvInstalledWatts > 0 ? (totalPvInstalledWatts / effectiveVoltage) * 1.2 : 0;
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
  const pvVoltage = panelsInSeries * assumptions.panelVmp;
  const pvDropRatio =
    pvVoltage > 0
      ? (2 * 0.0178 * assumptions.pvCableLengthM * arrayImp) / (pvCableOption.mm2 * pvVoltage)
      : 0;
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
      titleAr: 'تنبيه: نظام 12V غير مناسب لهاي القدرة العالية',
      detailAr: `الأحمال (${Math.round(peakRunningWatts)}W) تسحب تقريباً ${Math.round(
        maxBattCurrentA
      )} أمبير من البطاريات على 12V. الأفضل ترفع جهد النظام إلى 24V أو 48V لتقليل سماكة الأسلاك والخسائر.`,
    });
  }
  if (batteryStringsParallel > 4) {
    warnings.push({
      id: 'warn_parallel_batts',
      severity: 'warning',
      titleAr: 'كثرة صفوف البطاريات على التوازي',
      detailAr: `عندك ${batteryStringsParallel} صفوف بطاريات توازي. الأفضل بطاريات سعتها أكبر أو رفع جهد النظام إلى 48V حتى يقل عدد الربط ويكون الشحن متوازن.`,
    });
  }
  if (arrayVoc > 135) {
    warnings.push({
      id: 'warn_high_voc',
      severity: 'warning',
      titleAr: 'انتبه لجهد الدائرة المفتوحة (Voc)',
      detailAr: `جهد الألواح المفتوح وصل ${arrayVoc.toFixed(
        0
      )}V. تأكد إن منظم الشحن MPPT يتحمل جهد دخل أعلى من ${Math.ceil(arrayVoc * 1.15)}V بالشتاء.`,
    });
  }
  if (dayEnergyWh > 0 && nightEnergyWh === 0) {
    warnings.push({
      id: 'warn_no_night_load',
      severity: 'warning',
      titleAr: 'ماكو أحمال ليلية مدخلة',
      detailAr: 'كل الساعات المحددة نهارية، لهذا سعة البطاريات طلعت 0 Ah. إذا تحتاج تشغيل بالليل أضف ساعات ليلية للأجهزة.',
    });
  }

  // 9. Clear Step-by-step Equations (with live numbers)
  const steps: SolarStepExplanation[] = [
    {
      id: 'step_energy',
      titleAr: '1. حساب الاستهلاك النهاري والليلي (Wh)',
      formulaLtr: 'E_day = Σ(W × Qty × H_day)  |  E_night = Σ(W × Qty × H_night)',
      substitutionLtr: `E_day = ${Math.round(dayEnergyWh)} Wh  |  E_night = ${Math.round(
        nightEnergyWh
      )} Wh  |  Total = ${Math.round(dailyEnergyWh)} Wh (${(dailyEnergyWh / 1000).toFixed(2)} kWh)`,
      noteAr: 'نفصل ساعات النهار عن الليل لأن حمل الليل ينخزن بالبطارية بينما حمل النهار يشتغل مباشرة من الشمس.',
    },
    {
      id: 'step_pv',
      titleAr: '2. حساب عدد الألواح الشمسية',
      formulaLtr: 'N_panels = [(E_day + E_night ÷ η_bat) ÷ (1 - Loss) ÷ SunHours] ÷ Panel_W',
      substitutionLtr: `[(${Math.round(dayEnergyWh)} + ${Math.round(
        nightEnergyWh
      )} ÷ ${batteryChargeEfficiency.toFixed(2)}) ÷ ${lossFactor.toFixed(
        2
      )} ÷ ${sunHours}h] ÷ ${panelWatts}W = ${panelCount} panels`,
      noteAr: `يحسب كفاءة شحن البطارية (${Math.round(
        batteryChargeEfficiency * 100
      )}%) وفاقد النظام (${assumptions.systemLossPercent}%) على ${sunHours} ساعات ذروة شمسية.`,
    },
    {
      id: 'step_batt',
      titleAr: '3. حساب سعة وعدد البطاريات (من حمل الليل)',
      formulaLtr: 'Ah_total = (E_night × Nights) ÷ (DoD × 0.92 × V_sys)',
      substitutionLtr: `(${Math.round(nightEnergyWh)} × ${autonomyDays}) ÷ (${dod.toFixed(
        2
      )} × 0.92 × ${effectiveVoltage}V) = ${Math.round(
        totalBatteryAhNeeded
      )} Ah  →  ${batteryCount} pcs (${batteriesInSeries}S × ${batteryStringsParallel}P)`,
      noteAr: `عمق التفريغ DoD = ${assumptions.dodPercent}% (${
        assumptions.batteryType === 'lithium' ? 'ليثيوم' : 'أنبوبية / جل'
      }) لحماية البطاريات، وكفاءة العاكس 92%.`,
    },
    {
      id: 'step_inv',
      titleAr: '4. حساب حجم العاكس (الإنفرتر) مع تيار البدء',
      formulaLtr: 'P_inv ≥ max(P_run × 1.25 , P_surge × 0.75)  |  P_surge = P_run + max_extra',
      substitutionLtr: `P_run = ${Math.round(peakRunningWatts)}W  |  P_surge = ${Math.round(
        peakSurgeWatts
      )}W  →  Target ${Math.round(inverterContinuousTargetW)}W  →  ${recommendedInverterW}W (~${recommendedInverterKva} kVA)`,
      noteAr: 'نحسب أكبر تيار بدء لمحرك/كمبرسر (ثلاجة، مضخة، مكيف) حتى ما يفصل العاكس لحظة التشغيل.',
    },
    {
      id: 'step_mppt',
      titleAr: '5. منظم الشحن MPPT',
      formulaLtr: 'I_mppt = (Total_PV_W ÷ V_sys) × 1.2',
      substitutionLtr: `(${totalPvInstalledWatts}W ÷ ${effectiveVoltage}V) × 1.2 = ${Math.round(
        mpptMinAmps
      )}A  →  ${recommendedMpptAmps}A`,
      noteAr: 'يُضاف هامش أمان 20% لمنظم الشحن عند ذروة الإشعاع الشمسي.',
    },
  ];

  return {
    dayEnergyWh,
    nightEnergyWh,
    dailyEnergyWh,
    peakRunningWatts,
    maxSurgeExtraWatts,
    peakSurgeWatts,
    batteryChargeEfficiency,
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
    inverterContinuousTargetW,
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
