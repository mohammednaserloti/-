export type PhaseId = 'R' | 'S' | 'T';
export type PhaseLoadUnit = 'W' | 'kW' | 'A';
export type LoadSeason = 'both' | 'summer' | 'winter';

export interface PhaseLoadInput {
  id: string;
  name: string;
  power: number;
  unit: PhaseLoadUnit;
  qty: number;
  season?: LoadSeason;
}

export function inferLoadSeason(name: string): LoadSeason {
  const n = (name || '').toLowerCase();
  if (/سبلت|مكيف|مبرد|تبريد|مروحة|ثلاجة.*صيف|ac|split|cooler/.test(n)) return 'summer';
  if (/سخان|هيتر|مدف|تدفئة|دفاية|boiler|heater|geyser/.test(n)) return 'winter';
  return 'both';
}

export interface PhaseAssignedUnit {
  id: string;
  sourceId: string;
  name: string;
  watts: number;
  currentA: number;
  season?: LoadSeason;
}

export interface PhaseGroupedLoad {
  sourceId: string;
  name: string;
  unitWatts: number;
  count: number;
  totalWatts: number;
  totalCurrentA: number;
  season?: LoadSeason;
}

export interface PhaseResult {
  phase: PhaseId;
  units: PhaseAssignedUnit[];
  grouped: PhaseGroupedLoad[];
  totalWatts: number;
  totalKw: number;
  currentA: number;
  sharePct: number;
  barPct: number;
}

export type BalanceStatus = 'empty' | 'excellent' | 'good' | 'fair' | 'high';

export interface PhaseBalanceResult {
  phases: Record<PhaseId, PhaseResult>;
  orderedPhases: PhaseResult[];
  totalWatts: number;
  totalKw: number;
  totalCurrentSumA: number;
  avgPhaseWatts: number;
  maxPhase: PhaseId;
  minPhase: PhaseId;
  maxWatts: number;
  minWatts: number;
  diffWatts: number;
  imbalancePct: number;
  neutralApproxA: number;
  status: BalanceStatus;
  statusLabelAr: string;
  phaseVoltageV: number;
  lineVoltageV: number;
  cosPhi: number;
  totalUnitsCount: number;
}

export interface PhaseBalanceState {
  phaseVoltageV: number;
  cosPhi: number;
  loads: PhaseLoadInput[];
}

export const PHASE_IDS: PhaseId[] = ['R', 'S', 'T'];

export const PHASE_BALANCE_STORAGE_KEY = 'electrician_phase_balance_v1';

export const PHASE_LOAD_PRESETS: Array<{
  name: string;
  power: number;
  unit: PhaseLoadUnit;
  season: LoadSeason;
}> = [
  { name: 'سبلت 2 طن', power: 2400, unit: 'W', season: 'summer' },
  { name: 'سبلت 1.5 طن', power: 1800, unit: 'W', season: 'summer' },
  { name: 'سبلت 1 طن', power: 1200, unit: 'W', season: 'summer' },
  { name: 'مبردة هواء', power: 350, unit: 'W', season: 'summer' },
  { name: 'سخان كهربائي', power: 2000, unit: 'W', season: 'winter' },
  { name: 'هيتر تدفئة', power: 2000, unit: 'W', season: 'winter' },
  { name: 'غسالة', power: 1500, unit: 'W', season: 'both' },
  { name: 'ثلاجة', power: 350, unit: 'W', season: 'both' },
  { name: 'مجمدة', power: 400, unit: 'W', season: 'both' },
  { name: 'ماطور ماء', power: 750, unit: 'W', season: 'both' },
  { name: 'إنارة', power: 250, unit: 'W', season: 'both' },
  { name: 'برايز', power: 1000, unit: 'W', season: 'both' },
];

export const DEFAULT_PHASE_BALANCE_STATE: PhaseBalanceState = {
  phaseVoltageV: 230,
  cosPhi: 0.85,
  loads: [
    { id: 'pb_init_1', name: 'سبلت 2 طن', power: 2400, unit: 'W', qty: 3, season: 'summer' },
    { id: 'pb_init_2', name: 'سخان كهربائي', power: 2000, unit: 'W', qty: 2, season: 'winter' },
    { id: 'pb_init_3', name: 'غسالة', power: 1500, unit: 'W', qty: 1, season: 'both' },
    { id: 'pb_init_4', name: 'ثلاجة', power: 350, unit: 'W', qty: 2, season: 'both' },
    { id: 'pb_init_5', name: 'إنارة وبرايز', power: 800, unit: 'W', qty: 3, season: 'both' },
  ],
};

export function loadPhaseBalanceState(): PhaseBalanceState {
  try {
    const raw = localStorage.getItem(PHASE_BALANCE_STORAGE_KEY);
    if (!raw) return DEFAULT_PHASE_BALANCE_STATE;
    const parsed = JSON.parse(raw) as Partial<PhaseBalanceState>;
    const phaseVoltageV =
      Number.isFinite(Number(parsed.phaseVoltageV)) && Number(parsed.phaseVoltageV) >= 50
        ? Math.min(480, Math.max(50, Number(parsed.phaseVoltageV)))
        : 230;
    const cosPhi =
      Number.isFinite(Number(parsed.cosPhi)) && Number(parsed.cosPhi) > 0.1
        ? Math.min(1, Math.max(0.1, Number(parsed.cosPhi)))
        : 0.85;
    const loads: PhaseLoadInput[] = Array.isArray(parsed.loads)
      ? parsed.loads
          .filter(
            (item): item is PhaseLoadInput =>
              Boolean(item) &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              Number.isFinite(Number(item.power)) &&
              Number.isFinite(Number(item.qty))
          )
          .map((item) => ({
            id: item.id,
            name: item.name.trim() || 'حمل أحادي الطور',
            power: Math.max(0.1, Number(item.power)),
            unit: item.unit === 'kW' || item.unit === 'A' ? item.unit : 'W',
            qty: Math.min(200, Math.max(1, Math.round(Number(item.qty)))),
            season:
              item.season === 'summer' || item.season === 'winter' || item.season === 'both'
                ? item.season
                : inferLoadSeason(item.name),
          }))
      : DEFAULT_PHASE_BALANCE_STATE.loads;
    return { phaseVoltageV, cosPhi, loads };
  } catch {
    return DEFAULT_PHASE_BALANCE_STATE;
  }
}

export function savePhaseBalanceState(state: PhaseBalanceState): void {
  try {
    localStorage.setItem(PHASE_BALANCE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export function loadInputToWatts(
  item: Pick<PhaseLoadInput, 'power' | 'unit'>,
  phaseVoltageV: number,
  cosPhi: number
): number {
  const safeV = Math.max(50, Number(phaseVoltageV) || 230);
  const safePf = Math.min(1, Math.max(0.1, Number(cosPhi) || 0.85));
  const val = Math.max(0, Number(item.power) || 0);
  if (item.unit === 'kW') return val * 1000;
  if (item.unit === 'A') return val * safeV * safePf;
  return val;
}

function getStatusInfo(totalWatts: number, imbalancePct: number): {
  status: BalanceStatus;
  labelAr: string;
} {
  if (totalWatts <= 0) return { status: 'empty', labelAr: 'أضف أحمال للبدء' };
  if (imbalancePct <= 5) return { status: 'excellent', labelAr: 'توازن ممتاز' };
  if (imbalancePct <= 10) return { status: 'good', labelAr: 'توازن جيد' };
  if (imbalancePct <= 15) return { status: 'fair', labelAr: 'مقبول — يفضّل التعديل' };
  return { status: 'high', labelAr: 'عدم توازن عالي' };
}

/**
 * Distributes single-phase loads across phases R, S, and T using the
 * Longest Processing Time (LPT) greedy rule:
 * 1) Split each row by qty into individual single-phase loads.
 * 2) Sort descending from largest wattage to smallest.
 * 3) Assign each load to the currently lightest phase (R → S → T tie-break).
 */
export function balanceSinglePhaseLoads(
  loads: PhaseLoadInput[],
  phaseVoltageV = 230,
  cosPhi = 0.85,
  seasonFilter: 'all' | 'summer' | 'winter' = 'all'
): PhaseBalanceResult {
  const safeV = Math.min(480, Math.max(50, Number(phaseVoltageV) || 230));
  const safePf = Math.min(1, Math.max(0.1, Number(cosPhi) || 0.85));
  const denom = safeV * safePf;
  const lineVoltageV = Math.round(safeV * Math.sqrt(3));

  const expanded: PhaseAssignedUnit[] = [];
  for (const row of loads) {
    const rowSeason = row.season ?? inferLoadSeason(row.name);
    if (seasonFilter === 'summer' && rowSeason === 'winter') continue;
    if (seasonFilter === 'winter' && rowSeason === 'summer') continue;
    const qty = Math.min(200, Math.max(1, Math.round(Number(row.qty) || 1)));
    const unitWatts = loadInputToWatts(row, safeV, safePf);
    if (unitWatts <= 0) continue;
    const currentA = unitWatts / denom;
    const cleanName = row.name.trim() || 'حمل أحادي الطور';
    for (let i = 0; i < qty; i++) {
      expanded.push({
        id: `${row.id}_${i + 1}`,
        sourceId: row.id,
        name: cleanName,
        watts: unitWatts,
        currentA,
        season: rowSeason,
      });
    }
  }

  // Sort largest to smallest for greedy balancing onto the lightest phase
  expanded.sort((a, b) => {
    if (Math.abs(b.watts - a.watts) > 1e-6) return b.watts - a.watts;
    return a.id.localeCompare(b.id);
  });

  const buckets: Record<PhaseId, { units: PhaseAssignedUnit[]; totalWatts: number }> = {
    R: { units: [], totalWatts: 0 },
    S: { units: [], totalWatts: 0 },
    T: { units: [], totalWatts: 0 },
  };

  for (const unit of expanded) {
    let lightest: PhaseId = 'R';
    if (buckets.S.totalWatts < buckets[lightest].totalWatts) lightest = 'S';
    if (buckets.T.totalWatts < buckets[lightest].totalWatts) lightest = 'T';
    buckets[lightest].units.push(unit);
    buckets[lightest].totalWatts += unit.watts;
  }

  const totalWatts = buckets.R.totalWatts + buckets.S.totalWatts + buckets.T.totalWatts;
  const avgPhaseWatts = totalWatts / 3;

  let maxPhase: PhaseId = 'R';
  let minPhase: PhaseId = 'R';
  for (const ph of PHASE_IDS) {
    if (buckets[ph].totalWatts > buckets[maxPhase].totalWatts) maxPhase = ph;
    if (buckets[ph].totalWatts < buckets[minPhase].totalWatts) minPhase = ph;
  }

  const maxWatts = buckets[maxPhase].totalWatts;
  const minWatts = buckets[minPhase].totalWatts;
  const diffWatts = Math.max(0, maxWatts - minWatts);

  const maxDeviation = Math.max(
    Math.abs(buckets.R.totalWatts - avgPhaseWatts),
    Math.abs(buckets.S.totalWatts - avgPhaseWatts),
    Math.abs(buckets.T.totalWatts - avgPhaseWatts)
  );
  const imbalancePct = avgPhaseWatts > 0 ? (maxDeviation / avgPhaseWatts) * 100 : 0;

  const buildPhaseResult = (ph: PhaseId): PhaseResult => {
    const { units, totalWatts: pWatts } = buckets[ph];
    const groupedMap = new Map<string, PhaseGroupedLoad>();
    for (const u of units) {
      const prev = groupedMap.get(u.sourceId);
      if (prev) {
        prev.count += 1;
        prev.totalWatts += u.watts;
        prev.totalCurrentA += u.currentA;
      } else {
        groupedMap.set(u.sourceId, {
          sourceId: u.sourceId,
          name: u.name,
          unitWatts: u.watts,
          count: 1,
          totalWatts: u.watts,
          totalCurrentA: u.currentA,
          season: u.season,
        });
      }
    }
    const grouped = Array.from(groupedMap.values()).sort((a, b) => b.totalWatts - a.totalWatts);
    return {
      phase: ph,
      units,
      grouped,
      totalWatts: pWatts,
      totalKw: pWatts / 1000,
      currentA: pWatts / denom,
      sharePct: totalWatts > 0 ? (pWatts / totalWatts) * 100 : 0,
      barPct: maxWatts > 0 ? (pWatts / maxWatts) * 100 : 0,
    };
  };

  const phases: Record<PhaseId, PhaseResult> = {
    R: buildPhaseResult('R'),
    S: buildPhaseResult('S'),
    T: buildPhaseResult('T'),
  };

  const iR = phases.R.currentA;
  const iS = phases.S.currentA;
  const iT = phases.T.currentA;
  // Balanced-pf neutral current magnitude: sqrt(Ir^2 + Is^2 + It^2 - Ir*Is - Is*It - It*Ir)
  const neutralSq = Math.max(0, iR * iR + iS * iS + iT * iT - iR * iS - iS * iT - iT * iR);
  const neutralApproxA = Math.sqrt(neutralSq);

  const statusInfo = getStatusInfo(totalWatts, imbalancePct);

  return {
    phases,
    orderedPhases: [phases.R, phases.S, phases.T],
    totalWatts,
    totalKw: totalWatts / 1000,
    totalCurrentSumA: iR + iS + iT,
    avgPhaseWatts,
    maxPhase,
    minPhase,
    maxWatts,
    minWatts,
    diffWatts,
    imbalancePct,
    neutralApproxA,
    status: statusInfo.status,
    statusLabelAr: statusInfo.labelAr,
    phaseVoltageV: safeV,
    lineVoltageV,
    cosPhi: safePf,
    totalUnitsCount: expanded.length,
  };
}

export function formatWattsAr(watts: number): string {
  const safe = Math.max(0, Number(watts) || 0);
  if (safe >= 1000) return `${(safe / 1000).toFixed(2)} kW`;
  return `${Math.round(safe).toLocaleString('en-US')} W`;
}

export function buildPhaseBalancePdfPayload(result: PhaseBalanceResult): {
  title: string;
  subtitle: string;
  rows: Array<{ label: string; detail: string; value: string }>;
  cards: Array<{ label: string; value: string; tone: 'blue' | 'emerald' | 'amber' | 'rose' }>;
} {
  const toneByStatus =
    result.status === 'excellent'
      ? ('emerald' as const)
      : result.status === 'good'
      ? ('blue' as const)
      : result.status === 'fair'
      ? ('amber' as const)
      : ('rose' as const);

  const rows: Array<{ label: string; detail: string; value: string }> = [];
  for (const ph of result.orderedPhases) {
    rows.push({
      label: `الطور ${ph.phase} — المجموع`,
      detail: `${ph.units.length} قطعة · ${ph.sharePct.toFixed(1)}% من الكلي`,
      value: `${Math.round(ph.totalWatts).toLocaleString('en-US')} W (${ph.currentA.toFixed(1)} A)`,
    });
    for (const g of ph.grouped) {
      rows.push({
        label: `• [${ph.phase}] ${g.name}`,
        detail: `${Math.round(g.unitWatts).toLocaleString('en-US')} W × ${g.count}`,
        value: `${Math.round(g.totalWatts).toLocaleString('en-US')} W (${g.totalCurrentA.toFixed(1)} A)`,
      });
    }
  }

  return {
    title: 'تقرير توزيع الأحمال 3 Phase',
    subtitle: `فولتية الطور ${result.phaseVoltageV}V (L-L ≈ ${result.lineVoltageV}V) · cos φ = ${result.cosPhi} · ${result.statusLabelAr}`,
    cards: [
      { label: 'إجمالي القدرة', value: `${result.totalKw.toFixed(2)} kW`, tone: 'blue' },
      { label: 'نسبة عدم التوازن', value: `${result.imbalancePct.toFixed(1)}%`, tone: toneByStatus },
      { label: 'الفرق (أعلى - أخف)', value: formatWattsAr(result.diffWatts), tone: 'amber' },
      { label: 'تيار البارد التقريبي', value: `${result.neutralApproxA.toFixed(1)} A`, tone: 'blue' },
    ],
    rows,
  };
}
