export interface CableOption {
  mm2: number;
  maxAmps: number; // PVC insulated copper in conduit (approx IEC 60364-5-52 Method B2)
  typicalUseAr: string;
}

export const IEC_CABLES: CableOption[] = [
  { mm2: 1.5, maxAmps: 14.5, typicalUseAr: 'إنارة ومفاتيح وأحمال خفيفة' },
  { mm2: 2.5, maxAmps: 20, typicalUseAr: 'برايز ومآخذ ومحركات صغيرة' },
  { mm2: 4, maxAmps: 27, typicalUseAr: 'مكيفات وسخانات ومحركات متوسطة' },
  { mm2: 6, maxAmps: 34, typicalUseAr: 'أحمال عالية وخطوط فرعية' },
  { mm2: 10, maxAmps: 46, typicalUseAr: 'تغذية لوحات ومحركات صناعية' },
  { mm2: 16, maxAmps: 62, typicalUseAr: 'كابل رئيسي للوحات' },
  { mm2: 25, maxAmps: 80, typicalUseAr: 'خطوط رئيسية وأحمال ثقيلة' },
  { mm2: 35, maxAmps: 99, typicalUseAr: 'أحمال صناعية كبيرة' },
  { mm2: 50, maxAmps: 119, typicalUseAr: 'مغذيات رئيسية عالية القدرة' },
];

export const IEC_BREAKERS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100];

export interface CalcInput {
  phaseType: '1ph' | '3ph';
  powerValue: number;
  powerUnit: 'W' | 'kW' | 'HP';
  cosPhi: number;
  lengthMeters: number;
}

export interface CalcResult {
  powerWatts: number;
  voltage: number;
  currentAmps: number;
  recommendedBreakerA: number;
  recommendedCableMm2: number;
  cableMaxAmps: number;
  voltageDropVolts: number;
  voltageDropPercent: number;
  cableUpgradedForDrop: boolean;
  formulaText: string;
  substitutionText: string;
  ruleCheckText: string;
}

export function calculateElectricalSizing(input: CalcInput): CalcResult {
  const voltage = input.phaseType === '1ph' ? 230 : 400;
  const cosPhi = Math.max(0.5, Math.min(1, input.cosPhi || 0.85));

  let powerWatts = input.powerValue;
  if (input.powerUnit === 'kW') powerWatts = input.powerValue * 1000;
  if (input.powerUnit === 'HP') powerWatts = input.powerValue * 746;

  powerWatts = Math.max(0, powerWatts);

  const currentAmps =
    input.phaseType === '1ph'
      ? powerWatts / (voltage * cosPhi)
      : powerWatts / (Math.sqrt(3) * voltage * cosPhi);

  // Recommended Breaker: next standard rating >= 1.1 * I_load (or >= I_load with safety margin)
  const targetBreaker = currentAmps * 1.15;
  const recommendedBreakerA =
    IEC_BREAKERS.find((b) => b >= targetBreaker) ?? IEC_BREAKERS[IEC_BREAKERS.length - 1];

  // Copper resistivity rho ≈ 0.0178 Ohm·mm²/m at ~30°C
  const rho = 0.0178;
  const length = Math.max(1, input.lengthMeters || 15);

  // Step 1: Select minimum cable that satisfies I_breaker <= I_cable_max
  let chosenCable =
    IEC_CABLES.find((c) => c.maxAmps >= recommendedBreakerA) ?? IEC_CABLES[IEC_CABLES.length - 1];
  let cableUpgradedForDrop = false;

  const computeDropV = (mm2: number) => {
    if (input.phaseType === '1ph') {
      return (2 * rho * length * currentAmps * cosPhi) / mm2;
    }
    return (Math.sqrt(3) * rho * length * currentAmps * cosPhi) / mm2;
  };

  let dropV = computeDropV(chosenCable.mm2);
  let dropPct = voltage > 0 ? (dropV / voltage) * 100 : 0;

  // Step 2: Check 3% voltage drop limit and upgrade cable if needed
  if (dropPct > 3 && currentAmps > 0) {
    const upgraded = IEC_CABLES.find(
      (c) => c.mm2 >= chosenCable.mm2 && (computeDropV(c.mm2) / voltage) * 100 <= 3
    );
    if (upgraded && upgraded.mm2 > chosenCable.mm2) {
      chosenCable = upgraded;
      cableUpgradedForDrop = true;
      dropV = computeDropV(chosenCable.mm2);
      dropPct = (dropV / voltage) * 100;
    }
  }

  const formulaText =
    input.phaseType === '1ph'
      ? 'I = P ÷ (V × cosφ)'
      : 'I = P ÷ (√3 × V × cosφ)';

  const substitutionText =
    input.phaseType === '1ph'
      ? `I = ${Math.round(powerWatts)} ÷ (230 × ${cosPhi.toFixed(2)}) = ${currentAmps.toFixed(2)} A`
      : `I = ${Math.round(powerWatts)} ÷ (1.732 × 400 × ${cosPhi.toFixed(2)}) = ${currentAmps.toFixed(2)} A`;

  const ruleCheckText = `تيار الحمل (${currentAmps.toFixed(1)}A) ≤ القاطع (${recommendedBreakerA}A) ≤ تحمّل السلك (${chosenCable.maxAmps}A)`;

  return {
    powerWatts,
    voltage,
    currentAmps,
    recommendedBreakerA,
    recommendedCableMm2: chosenCable.mm2,
    cableMaxAmps: chosenCable.maxAmps,
    voltageDropVolts: dropV,
    voltageDropPercent: dropPct,
    cableUpgradedForDrop,
    formulaText,
    substitutionText,
    ruleCheckText,
  };
}
