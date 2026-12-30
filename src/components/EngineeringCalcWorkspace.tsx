import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  BatteryCharging,
  Cable,
  Calculator,
  Check,
  ChevronLeft,
  Cpu,
  Download,
  FilePlus2,
  FolderOpen,
  Gauge,
  GitMerge,
  Home,
  Lightbulb,
  Minus,
  Plus,
  Ruler,
  Save,
  Share2,
  Star,
  Sun,
  Table2,
  Thermometer,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  LoadSeason,
  balanceSinglePhaseLoads,
  inferLoadSeason,
} from '../engine/phaseBalancer';
import { loadSavedProjects, SavedProjectMeta } from '../utils/projectStore';
import { exportReportRowsToPdf, shareReportRowsPdf } from '../utils/exportHelpers';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { AppSelect } from './AppSelect';
import { MathCalculatorPad } from './MathCalculatorModal';
import { PhaseBalancerPanel } from './PhaseBalancerPanel';
import { SwipeableSavedProjectCard } from './SwipeableSavedProjectCard';

const ENG_CALC_STORAGE_KEY = 'electrician_eng_calc_v1';

export type CalcSystemMode = 'ac_1ph' | 'ac_3ph' | 'solar_dc';
export type CalcTabMode = 'sizing' | 'ohms';
export type OhmsPairMode = 'VI' | 'VP' | 'VR' | 'IR' | 'IP' | 'RP';
export type OhmsVarType = 'V' | 'I' | 'R' | 'P';
export type OhmsUnitType = 'V' | 'kV' | 'mV' | 'A' | 'mA' | 'ohm' | 'kohm' | 'W' | 'kW';
export type ExtraElecCalcMode =
  | 'ohms_power'
  | 'pf_kva'
  | 'energy_cost'
  | 'transformer'
  | 'resistors'
  | 'motor_battery';

export type ToolsBranchView =
  | 'hub'
  | 'home_loads'
  | 'cable_sizing'
  | 'ohms_elec'
  | 'converters'
  | 'tables'
  | 'math_calc';

export interface CalcLoadItem {
  id: string;
  nameAr: string;
  value: number;
  unit: 'W' | 'kW' | 'HP' | 'KVA';
  qty: number;
}

export interface HomeLoadEntry {
  id: string;
  nameAr: string;
  watts: number;
  qty: number;
  season?: LoadSeason;
}

export interface EngineeringCalcSavedPayload {
  systemMode: CalcSystemMode;
  calcTab: CalcTabMode;
  loads: CalcLoadItem[];
  voltage: number;
  cosPhi: number;
  lengthM: number;
  material: 'copper' | 'aluminum';
  maxDropPct: number;
  ohmsKnownPair: OhmsPairMode;
  ohmsV: number;
  ohmsI: number;
  ohmsR: number;
  ohmsP: number;
  activeBranch?: ToolsBranchView;
  homePhase?: '1ph' | '3ph';
  homeVoltage?: number;
  homeDiversityPct?: number;
  homeLengthM?: number;
  homeLoads?: HomeLoadEntry[];
}

interface EngineeringCalcWorkspaceProps {
  externalSeed?: EngineeringCalcSavedPayload | null;
  savedProjects?: SavedProjectMeta[];
  favoriteProjectIds?: string[];
  onToggleFavoriteProject?: (id: string) => void;
  onSelectSavedProject?: (proj: SavedProjectMeta) => void;
  onDeleteSavedProject?: (proj: SavedProjectMeta) => void;
  onStartNewProject?: () => void;
  onRequestSaveHomeLoads?: () => void;
  onStateSnapshot?: (payload: EngineeringCalcSavedPayload) => void;
}

interface IecCableRow {
  mm2: number;
  pvc70Cu1Ph: number;
  pvc70Cu3Ph: number;
  xlpe90Cu1Ph: number;
  xlpe90Cu3Ph: number;
  pvc70Al3Ph: number;
  xlpe90Al3Ph: number;
  useAr: string;
}

const IEC_CABLE_TABLE: IecCableRow[] = [
  { mm2: 1.5, pvc70Cu1Ph: 19.5, pvc70Cu3Ph: 17.5, xlpe90Cu1Ph: 24, xlpe90Cu3Ph: 22, pvc70Al3Ph: 13.5, xlpe90Al3Ph: 17, useAr: 'إنارة ومفاتيح' },
  { mm2: 2.5, pvc70Cu1Ph: 27, pvc70Cu3Ph: 24, xlpe90Cu1Ph: 33, xlpe90Cu3Ph: 30, pvc70Al3Ph: 18.5, xlpe90Al3Ph: 23, useAr: 'برايز ومآخذ' },
  { mm2: 4, pvc70Cu1Ph: 36, pvc70Cu3Ph: 32, xlpe90Cu1Ph: 45, xlpe90Cu3Ph: 40, pvc70Al3Ph: 25, xlpe90Al3Ph: 31, useAr: 'سبلت / سخان' },
  { mm2: 6, pvc70Cu1Ph: 46, pvc70Cu3Ph: 41, xlpe90Cu1Ph: 58, xlpe90Cu3Ph: 52, pvc70Al3Ph: 32, xlpe90Al3Ph: 40, useAr: 'أحمال ثقيلة / ألواح' },
  { mm2: 10, pvc70Cu1Ph: 63, pvc70Cu3Ph: 57, xlpe90Cu1Ph: 80, xlpe90Cu3Ph: 71, pvc70Al3Ph: 44, xlpe90Al3Ph: 54, useAr: 'مغذي فرعي / شمسية' },
  { mm2: 16, pvc70Cu1Ph: 85, pvc70Cu3Ph: 76, xlpe90Cu1Ph: 107, xlpe90Cu3Ph: 96, pvc70Al3Ph: 59, xlpe90Al3Ph: 73, useAr: 'رئيسي منزل / لوحة' },
  { mm2: 25, pvc70Cu1Ph: 112, pvc70Cu3Ph: 96, xlpe90Cu1Ph: 138, xlpe90Cu3Ph: 119, pvc70Al3Ph: 73, xlpe90Al3Ph: 90, useAr: 'كيبل رئيسي / إنفرتر' },
  { mm2: 35, pvc70Cu1Ph: 138, pvc70Cu3Ph: 119, xlpe90Cu1Ph: 171, xlpe90Cu3Ph: 147, pvc70Al3Ph: 90, xlpe90Al3Ph: 112, useAr: 'أحمال عالية / بطاريات' },
  { mm2: 50, pvc70Cu1Ph: 168, pvc70Cu3Ph: 144, xlpe90Cu1Ph: 209, xlpe90Cu3Ph: 179, pvc70Al3Ph: 110, xlpe90Al3Ph: 136, useAr: 'مغذي عمومي' },
  { mm2: 70, pvc70Cu1Ph: 213, pvc70Cu3Ph: 184, xlpe90Cu1Ph: 269, xlpe90Cu3Ph: 229, pvc70Al3Ph: 140, xlpe90Al3Ph: 174, useAr: 'خطوط رئيسية كبيرة' },
  { mm2: 95, pvc70Cu1Ph: 258, pvc70Cu3Ph: 223, xlpe90Cu1Ph: 328, xlpe90Cu3Ph: 278, pvc70Al3Ph: 170, xlpe90Al3Ph: 211, useAr: 'مغذيات صناعية' },
  { mm2: 120, pvc70Cu1Ph: 299, pvc70Cu3Ph: 259, xlpe90Cu1Ph: 382, xlpe90Cu3Ph: 322, pvc70Al3Ph: 197, xlpe90Al3Ph: 245, useAr: 'مغذيات محولات' },
  { mm2: 150, pvc70Cu1Ph: 344, pvc70Cu3Ph: 299, xlpe90Cu1Ph: 441, xlpe90Cu3Ph: 371, pvc70Al3Ph: 227, xlpe90Al3Ph: 283, useAr: 'خطوط قدرة عالية' },
  { mm2: 185, pvc70Cu1Ph: 392, pvc70Cu3Ph: 341, xlpe90Cu1Ph: 506, xlpe90Cu3Ph: 424, pvc70Al3Ph: 259, xlpe90Al3Ph: 323, useAr: 'شبكات رئيسية' },
  { mm2: 240, pvc70Cu1Ph: 461, pvc70Cu3Ph: 403, xlpe90Cu1Ph: 599, xlpe90Cu3Ph: 500, pvc70Al3Ph: 305, xlpe90Al3Ph: 382, useAr: 'تغذية مباني كبرى' },
];

const STANDARD_BREAKERS = [6, 10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400];

const TEMP_DERATING_POINTS: { temp: number; pvc70: number; xlpe90: number }[] = [
  { temp: 25, pvc70: 1.03, xlpe90: 1.02 },
  { temp: 30, pvc70: 1.0, xlpe90: 1.0 },
  { temp: 35, pvc70: 0.94, xlpe90: 0.96 },
  { temp: 40, pvc70: 0.87, xlpe90: 0.91 },
  { temp: 45, pvc70: 0.79, xlpe90: 0.87 },
  { temp: 50, pvc70: 0.71, xlpe90: 0.82 },
  { temp: 55, pvc70: 0.61, xlpe90: 0.76 },
  { temp: 60, pvc70: 0.5, xlpe90: 0.71 },
];

const GROUPING_DERATING: { count: number; factor: number; noteAr: string }[] = [
  { count: 1, factor: 1.0, noteAr: 'دائرة منفردة' },
  { count: 2, factor: 0.8, noteAr: 'دائرتان متجاورتان' },
  { count: 3, factor: 0.7, noteAr: '3 دوائر متجاورة' },
  { count: 4, factor: 0.65, noteAr: '4 دوائر متجاورة' },
  { count: 5, factor: 0.6, noteAr: '5 دوائر متجاورة' },
  { count: 6, factor: 0.57, noteAr: '6 دوائر متجاورة' },
  { count: 7, factor: 0.54, noteAr: '7 دوائر متجاورة' },
  { count: 8, factor: 0.52, noteAr: '8 دوائر متجاورة' },
  { count: 9, factor: 0.5, noteAr: '9 دوائر أو أكثر' },
];

const AWG_METRIC_MAP: { awg: string; mm2: number; diamMm: number }[] = [
  { awg: '18 AWG', mm2: 0.82, diamMm: 1.02 },
  { awg: '16 AWG', mm2: 1.31, diamMm: 1.29 },
  { awg: '14 AWG', mm2: 2.08, diamMm: 1.63 },
  { awg: '12 AWG', mm2: 3.31, diamMm: 2.05 },
  { awg: '10 AWG', mm2: 5.26, diamMm: 2.59 },
  { awg: '8 AWG', mm2: 8.37, diamMm: 3.26 },
  { awg: '6 AWG', mm2: 13.3, diamMm: 4.11 },
  { awg: '4 AWG', mm2: 21.2, diamMm: 5.19 },
  { awg: '2 AWG', mm2: 33.6, diamMm: 6.54 },
  { awg: '1 AWG', mm2: 42.4, diamMm: 7.35 },
  { awg: '1/0 AWG', mm2: 53.5, diamMm: 8.25 },
  { awg: '2/0 AWG', mm2: 67.4, diamMm: 9.27 },
  { awg: '3/0 AWG', mm2: 85.0, diamMm: 10.4 },
  { awg: '4/0 AWG', mm2: 107.2, diamMm: 11.68 },
];

const HOME_LOAD_PRESETS: { nameAr: string; watts: number }[] = [
  { nameAr: 'سبلت 2 طن', watts: 2600 },
  { nameAr: 'سبلت 1.5 طن', watts: 1950 },
  { nameAr: 'سخان ماء / كيزر', watts: 2500 },
  { nameAr: 'إنارة وبرايز غرفة', watts: 800 },
  { nameAr: 'صالة واستقبال', watts: 1500 },
  { nameAr: 'طباخ / فرن كهربائي', watts: 3000 },
  { nameAr: 'غسالة أوتوماتيك', watts: 1800 },
  { nameAr: 'مضخة ماء 1 حصان', watts: 750 },
  { nameAr: 'ثلاجة / مجمدة', watts: 450 },
];

const DEFAULT_HOME_LOADS: HomeLoadEntry[] = [
  { id: 'hl_1', nameAr: 'سبلت 2 طن', watts: 2600, qty: 2 },
  { id: 'hl_2', nameAr: 'سخان ماء / كيزر', watts: 2500, qty: 1 },
  { id: 'hl_3', nameAr: 'إنارة وبرايز المنزل', watts: 1800, qty: 1 },
];

const PRESET_LOADS: {
  mode: 'ac' | 'solar';
  nameAr: string;
  value: number;
  unit: CalcLoadItem['unit'];
}[] = [
  { mode: 'ac', nameAr: 'سبلت 2 طن', value: 2600, unit: 'W' },
  { mode: 'ac', nameAr: 'كيزر / سخان ماء', value: 2500, unit: 'W' },
  { mode: 'ac', nameAr: 'مضخة ماء 1 حصان', value: 1, unit: 'HP' },
  { mode: 'ac', nameAr: 'إنارة غرفة / 10 مصابيح', value: 180, unit: 'W' },
  { mode: 'ac', nameAr: 'طباخ / فرن كهربائي', value: 3, unit: 'kW' },
  { mode: 'solar', nameAr: 'لوح شمسي 550W', value: 550, unit: 'W' },
  { mode: 'solar', nameAr: 'حمل إنفرتر 5kVA', value: 5, unit: 'KVA' },
  { mode: 'solar', nameAr: 'شاحن / حمل DC', value: 1200, unit: 'W' },
];

const DEFAULT_CALC_PAYLOAD: EngineeringCalcSavedPayload = {
  systemMode: 'ac_3ph',
  calcTab: 'sizing',
  loads: [{ id: 'ld_1', nameAr: 'سبلت 2 طن', value: 2600, unit: 'W', qty: 1 }],
  voltage: 400,
  cosPhi: 0.85,
  lengthM: 50,
  material: 'copper',
  maxDropPct: 3,
  ohmsKnownPair: 'VI',
  ohmsV: 230,
  ohmsI: 12,
  ohmsR: 19.17,
  ohmsP: 2760,
  homePhase: '1ph',
  homeVoltage: 230,
  homeDiversityPct: 80,
  homeLengthM: 25,
  homeLoads: DEFAULT_HOME_LOADS,
};

function toWatts(value: number, unit: CalcLoadItem['unit'], cosPhi: number): number {
  const v = Math.max(0, Number(value) || 0);
  if (unit === 'kW') return v * 1000;
  if (unit === 'HP') return v * 746;
  if (unit === 'KVA') return v * 1000 * cosPhi;
  return v;
}

function getAmbientFactor(temp: number, insulation: 'pvc70' | 'xlpe90'): number {
  const clamped = Math.max(25, Math.min(60, temp));
  for (let i = 0; i < TEMP_DERATING_POINTS.length; i++) {
    const cur = TEMP_DERATING_POINTS[i];
    if (clamped <= cur.temp) {
      if (i === 0) return insulation === 'pvc70' ? cur.pvc70 : cur.xlpe90;
      const prev = TEMP_DERATING_POINTS[i - 1];
      const ratio = (clamped - prev.temp) / (cur.temp - prev.temp);
      const a = insulation === 'pvc70' ? prev.pvc70 : prev.xlpe90;
      const b = insulation === 'pvc70' ? cur.pvc70 : cur.xlpe90;
      return a + (b - a) * ratio;
    }
  }
  return insulation === 'pvc70' ? 0.5 : 0.71;
}

function getGroupingFactor(circuits: number): number {
  const n = Math.max(1, Math.round(circuits || 1));
  const row = GROUPING_DERATING.find((g) => g.count === n);
  if (row) return row.factor;
  return 0.5;
}

const FloatingField: React.FC<{
  label: string;
  unit?: string;
  value: number;
  min?: number;
  max?: number;
  step?: number | string;
  onChange: (val: number) => void;
}> = ({ label, unit, value, min = 0, max, step = 'any', onChange }) => (
  <div className="relative pt-1">
    <span className="absolute -top-1 right-3 z-10 px-1.5 text-[11px] font-bold bg-white dark:bg-[#121215] text-blue-600 dark:text-slate-300">
      {label}
    </span>
    <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200/90 dark:border-[#3b4554] bg-white dark:bg-[#121215] px-3.5 py-2.5 focus-within:border-blue-500 transition-colors">
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full min-w-0 bg-transparent text-right font-mono-tech text-sm sm:text-base font-extrabold text-slate-900 dark:text-white focus:outline-none"
      />
      {unit && (
        <span
          className="font-mono-tech text-xs sm:text-sm font-bold text-slate-400 dark:text-slate-400 shrink-0"
          dir="ltr"
        >
          {unit}
        </span>
      )}
    </div>
  </div>
);

export const EngineeringCalcWorkspace: React.FC<EngineeringCalcWorkspaceProps> = ({
  externalSeed,
  savedProjects,
  favoriteProjectIds = [],
  onToggleFavoriteProject,
  onSelectSavedProject,
  onDeleteSavedProject,
  onStartNewProject,
  onRequestSaveHomeLoads,
  onStateSnapshot,
}) => {
  const initial = useMemo<EngineeringCalcSavedPayload>(() => {
    if (externalSeed) return externalSeed;
    try {
      const raw = localStorage.getItem(ENG_CALC_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as EngineeringCalcSavedPayload;
        if (parsed && Array.isArray(parsed.loads)) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_CALC_PAYLOAD;
  }, [externalSeed]);

  const [viewMode, setViewMode] = useState<ToolsBranchView>(() =>
    externalSeed ? 'home_loads' : 'hub'
  );
  const [systemMode, setSystemMode] = useState<CalcSystemMode>(initial.systemMode);
  const [calcTab, setCalcTab] = useState<CalcTabMode>(initial.calcTab);
  const [loads, setLoads] = useState<CalcLoadItem[]>(initial.loads);
  const [voltage, setVoltage] = useState<number>(initial.voltage);
  const [cosPhi, setCosPhi] = useState<number>(initial.cosPhi);
  const [lengthM, setLengthM] = useState<number>(initial.lengthM);
  const [material, setMaterial] = useState<'copper' | 'aluminum'>(initial.material);
  const [maxDropPct, setMaxDropPct] = useState<number>(initial.maxDropPct);

  // Home Loads Branch state (the ONLY branch with Save button)
  const [homePhase, setHomePhase] = useState<'1ph' | '3ph'>(initial.homePhase ?? '1ph');
  const [homeVoltage, setHomeVoltage] = useState<number>(initial.homeVoltage ?? 230);
  const [homeDiversityPct, setHomeDiversityPct] = useState<number>(
    initial.homeDiversityPct ?? 80
  );
  const [homeLengthM, setHomeLengthM] = useState<number>(initial.homeLengthM ?? 25);
  const [homeLoads, setHomeLoads] = useState<HomeLoadEntry[]>(
    initial.homeLoads && initial.homeLoads.length > 0
      ? initial.homeLoads
      : DEFAULT_HOME_LOADS
  );
  const [newHomeName, setNewHomeName] = useState('');
  const [newHomeWatts, setNewHomeWatts] = useState<number>(1500);
  const [newHomeUnit, setNewHomeUnit] = useState<'W' | 'A'>('W');
  const [newHomeQty, setNewHomeQty] = useState<number>(1);
  const [showOpenPicker, setShowOpenPicker] = useState(false);
  const [homeScreenMode, setHomeScreenMode] = useState<'saved_list' | 'editor'>('editor');
  const [phaseSeasonFilter, setPhaseSeasonFilter] = useState<'all' | 'summer' | 'winter'>('all');

  const summerWinterTotals = useMemo(() => {
    let summerW = 0;
    let winterW = 0;
    for (const item of homeLoads) {
      const s = item.season ?? inferLoadSeason(item.nameAr);
      const w = Math.max(0, item.watts) * Math.max(1, item.qty);
      if (s === 'summer' || s === 'both') summerW += w;
      if (s === 'winter' || s === 'both') winterW += w;
    }
    return {
      summerKw: summerW / 1000,
      winterKw: winterW / 1000,
    };
  }, [homeLoads]);

  // Live R/S/T balancing for the 3-Phase Home Loads mode using the same homeLoads list
  const homePhaseBalance = useMemo(() => {
    const lineV = Math.max(100, Number(homeVoltage) || 400);
    const phaseV =
      lineV === 400 ? 230 : lineV === 380 ? 220 : Math.round(lineV / Math.sqrt(3));
    return balanceSinglePhaseLoads(
      homeLoads.map((item) => ({
        id: item.id,
        name: item.nameAr,
        power: item.watts,
        unit: 'W' as const,
        qty: item.qty,
        season: item.season ?? inferLoadSeason(item.nameAr),
      })),
      phaseV,
      0.85,
      phaseSeasonFilter
    );
  }, [homeLoads, homeVoltage, phaseSeasonFilter]);
  const [homeSavedFingerprint, setHomeSavedFingerprint] = useState<string>(() =>
    JSON.stringify({
      homePhase: initial.homePhase ?? '1ph',
      homeVoltage: initial.homeVoltage ?? 230,
      homeDiversityPct: initial.homeDiversityPct ?? 80,
      homeLengthM: initial.homeLengthM ?? 25,
      homeLoads:
        initial.homeLoads && initial.homeLoads.length > 0
          ? initial.homeLoads
          : DEFAULT_HOME_LOADS,
    })
  );
  const [showHomeExitConfirm, setShowHomeExitConfirm] = useState(false);
  const [homeStatusMsg, setHomeStatusMsg] = useState<string | null>(null);

  // Cable Sizing branch state
  const [cablePhase, setCablePhase] = useState<'1ph' | '3ph'>(() =>
    initial.systemMode === 'ac_1ph' ? '1ph' : '3ph'
  );
  const [cableVoltage, setCableVoltage] = useState<number>(() =>
    initial.systemMode === 'ac_1ph' ? 230 : 400
  );
  const [cableLoadAmps, setCableLoadAmps] = useState<number>(63);
  const [cableLengthM, setCableLengthM] = useState<number>(initial.lengthM || 50);
  const [cableMaxDropPct, setCableMaxDropPct] = useState<number>(initial.maxDropPct || 3);
  const [cableAmbientTemp, setCableAmbientTemp] = useState<number>(30);
  const [cableCircuitsCount, setCableCircuitsCount] = useState<number>(1);
  const [cableInsulation, setCableInsulation] = useState<'xlpe90' | 'pvc70'>('pvc70');

  // Ohm's law state
  const [ohmsKnownPair, setOhmsKnownPair] = useState<OhmsPairMode>(initial.ohmsKnownPair);
  const [ohmsV, setOhmsV] = useState<number>(initial.ohmsV);
  const [ohmsI, setOhmsI] = useState<number>(initial.ohmsI);
  const [ohmsR, setOhmsR] = useState<number>(initial.ohmsR);
  const [ohmsP, setOhmsP] = useState<number>(initial.ohmsP);

  const pairToVars = (pair: OhmsPairMode): [OhmsVarType, OhmsVarType] => {
    switch (pair) {
      case 'VI':
        return ['V', 'I'];
      case 'VP':
        return ['V', 'P'];
      case 'VR':
        return ['V', 'R'];
      case 'IR':
        return ['I', 'R'];
      case 'IP':
        return ['I', 'P'];
      case 'RP':
        return ['R', 'P'];
    }
  };

  const varsToPair = (a: OhmsVarType, b: OhmsVarType): OhmsPairMode => {
    const order: OhmsVarType[] = ['V', 'I', 'R', 'P'];
    const sorted = [a, b].sort((x, y) => order.indexOf(x) - order.indexOf(y));
    const key = sorted.join('');
    if (key === 'VI' || key === 'VP' || key === 'VR' || key === 'IR' || key === 'IP' || key === 'RP') {
      return key;
    }
    return 'VI';
  };

  const defaultUnitForVar = (v: OhmsVarType): OhmsUnitType =>
    v === 'V' ? 'V' : v === 'I' ? 'A' : v === 'R' ? 'ohm' : 'W';

  const unitMultiplier = (u: OhmsUnitType): number => {
    if (u === 'kV' || u === 'kohm' || u === 'kW') return 1000;
    if (u === 'mV' || u === 'mA') return 0.001;
    return 1;
  };

  const [initV1, initV2] = pairToVars(initial.ohmsKnownPair);
  const [field1Var, setField1Var] = useState<OhmsVarType>(initV1);
  const [field2Var, setField2Var] = useState<OhmsVarType>(initV2);
  const [field1Unit, setField1Unit] = useState<OhmsUnitType>(defaultUnitForVar(initV1));
  const [field2Unit, setField2Unit] = useState<OhmsUnitType>(defaultUnitForVar(initV2));
  const [field1Raw, setField1Raw] = useState<number>(() =>
    initV1 === 'V' ? initial.ohmsV : initV1 === 'I' ? initial.ohmsI : initV1 === 'R' ? initial.ohmsR : initial.ohmsP
  );
  const [field2Raw, setField2Raw] = useState<number>(() =>
    initV2 === 'V' ? initial.ohmsV : initV2 === 'I' ? initial.ohmsI : initV2 === 'R' ? initial.ohmsR : initial.ohmsP
  );
  const firstMissingVar =
    (['V', 'I', 'R', 'P'] as OhmsVarType[]).find((x) => x !== initV1 && x !== initV2) ?? 'R';
  const [targetVar, setTargetVar] = useState<OhmsVarType>(firstMissingVar);
  const [targetUnit, setTargetUnit] = useState<OhmsUnitType>(defaultUnitForVar(firstMissingVar));

  // Manual new load row form for power card
  const [newLoadName, setNewLoadName] = useState('');
  const [newLoadVal, setNewLoadVal] = useState<number>(1000);
  const [newLoadUnit, setNewLoadUnit] = useState<CalcLoadItem['unit']>('W');
  const [newLoadQty, setNewLoadQty] = useState<number>(1);

  // Additional Electrical Engineering Calculators
  const [elecCalcMode, setElecCalcMode] = useState<ExtraElecCalcMode>('ohms_power');
  const [pfPhase, setPfPhase] = useState<'1ph' | '3ph'>('3ph');
  const [pfVoltage, setPfVoltage] = useState<number>(400);
  const [pfKw, setPfKw] = useState<number>(25);
  const [pfCurCos, setPfCurCos] = useState<number>(0.72);
  const [pfTargetCos, setPfTargetCos] = useState<number>(0.95);

  const [enWatts, setEnWatts] = useState<number>(2500);
  const [enQty, setEnQty] = useState<number>(1);
  const [enHours, setEnHours] = useState<number>(8);
  const [enDays, setEnDays] = useState<number>(30);
  const [enPrice, setEnPrice] = useState<number>(35);

  const [trPhase, setTrPhase] = useState<'1ph' | '3ph'>('3ph');
  const [trV1, setTrV1] = useState<number>(11000);
  const [trV2, setTrV2] = useState<number>(400);
  const [trN1, setTrN1] = useState<number>(1100);
  const [trKva, setTrKva] = useState<number>(250);
  const [trEff, setTrEff] = useState<number>(98);

  const [resMode, setResMode] = useState<'series' | 'parallel'>('series');
  const [resV, setResV] = useState<number>(24);
  const [resR1, setResR1] = useState<number>(10);
  const [resR2, setResR2] = useState<number>(20);
  const [resR3, setResR3] = useState<number>(30);

  const [mbTab, setMbTab] = useState<'motor' | 'battery'>('motor');
  const [motVal, setMotVal] = useState<number>(5.5);
  const [motUnit, setMotUnit] = useState<'kW' | 'HP'>('HP');
  const [motPhase, setMotPhase] = useState<'1ph' | '3ph'>('3ph');
  const [motV, setMotV] = useState<number>(400);
  const [motCos] = useState<number>(0.85);
  const [motEff, setMotEff] = useState<number>(88);
  const [batAh, setBatAh] = useState<number>(200);
  const [batCount, setBatCount] = useState<number>(2);
  const [batVolt, setBatVolt] = useState<number>(12);
  const [batDod, setBatDod] = useState<number>(80);
  const [batLoadW, setBatLoadW] = useState<number>(600);

  // Converters State
  const [convHp, setConvHp] = useState<number>(5);
  const [convKw, setConvKw] = useState<number>(3.73);
  const [convMm2, setConvMm2] = useState<number>(16);
  const [convCelsius, setConvCelsius] = useState<number>(30);
  const [convFahrenheit, setConvFahrenheit] = useState<number>(86);
  const [convMeters, setConvMeters] = useState<number>(50);
  const [convFeet, setConvFeet] = useState<number>(164.04);

  // Reference Tables State
  const [tableTab, setTableTab] = useState<'cables' | 'breakers' | 'derating'>('cables');
  const [tableIns, setTableIns] = useState<'pvc70' | 'xlpe90'>('pvc70');

  const calcSavedList = useMemo(() => {
    const src = savedProjects ?? loadSavedProjects();
    return src.filter((p) => p.section === 'calculator');
  }, [savedProjects, showOpenPicker]);

  const applyCalcPayload = (p: EngineeringCalcSavedPayload) => {
    setSystemMode(p.systemMode);
    setCalcTab(p.calcTab);
    setLoads(p.loads);
    setVoltage(p.voltage);
    setCosPhi(p.cosPhi);
    setLengthM(p.lengthM);
    setMaterial(p.material);
    setMaxDropPct(p.maxDropPct);
    setOhmsKnownPair(p.ohmsKnownPair);
    setOhmsV(p.ohmsV);
    setOhmsI(p.ohmsI);
    setOhmsR(p.ohmsR);
    setOhmsP(p.ohmsP);
    if (p.homePhase) setHomePhase(p.homePhase);
    if (p.homeVoltage) setHomeVoltage(p.homeVoltage);
    if (p.homeDiversityPct !== undefined) setHomeDiversityPct(p.homeDiversityPct);
    if (p.homeLengthM) setHomeLengthM(p.homeLengthM);
    if (Array.isArray(p.homeLoads)) setHomeLoads(p.homeLoads);

    const [v1, v2] = pairToVars(p.ohmsKnownPair);
    setField1Var(v1);
    setField2Var(v2);
    setField1Unit(defaultUnitForVar(v1));
    setField2Unit(defaultUnitForVar(v2));
    setField1Raw(v1 === 'V' ? p.ohmsV : v1 === 'I' ? p.ohmsI : v1 === 'R' ? p.ohmsR : p.ohmsP);
    setField2Raw(v2 === 'V' ? p.ohmsV : v2 === 'I' ? p.ohmsI : v2 === 'R' ? p.ohmsR : p.ohmsP);
  };

  const computeHomeFingerprint = (
    phase: '1ph' | '3ph',
    v: number,
    div: number,
    len: number,
    list: HomeLoadEntry[]
  ) =>
    JSON.stringify({
      homePhase: phase,
      homeVoltage: v,
      homeDiversityPct: div,
      homeLengthM: len,
      homeLoads: list,
    });

  const isHomeDirty = useMemo(
    () =>
      computeHomeFingerprint(
        homePhase,
        homeVoltage,
        homeDiversityPct,
        homeLengthM,
        homeLoads
      ) !== homeSavedFingerprint,
    [homePhase, homeVoltage, homeDiversityPct, homeLengthM, homeLoads, homeSavedFingerprint]
  );

  const showHomeToast = (msg: string) => {
    setHomeStatusMsg(msg);
    window.setTimeout(() => {
      setHomeStatusMsg((cur) => (cur === msg ? null : cur));
    }, 2400);
  };

  const handleNewHomeLoadsFile = () => {
    setHomePhase('1ph');
    setHomeVoltage(230);
    setHomeDiversityPct(80);
    setHomeLengthM(25);
    setHomeLoads([]);
    setHomeSavedFingerprint(computeHomeFingerprint('1ph', 230, 80, 25, []));
    setShowOpenPicker(false);
    setHomeScreenMode('editor');
    onStartNewProject?.();
  };

  const handleOpenSavedHomeLoads = (proj: SavedProjectMeta) => {
    setShowOpenPicker(false);
    setViewMode('home_loads');
    setHomeScreenMode('editor');
    const p = proj.payload as EngineeringCalcSavedPayload | undefined;
    if (p) {
      applyCalcPayload(p);
      setHomeSavedFingerprint(
        computeHomeFingerprint(
          p.homePhase ?? '1ph',
          p.homeVoltage ?? 230,
          p.homeDiversityPct ?? 80,
          p.homeLengthM ?? 25,
          Array.isArray(p.homeLoads) ? p.homeLoads : []
        )
      );
    }
    if (onSelectSavedProject) {
      onSelectSavedProject(proj);
    }
  };

  const handleRequestExitHomeEditor = () => {
    if (isHomeDirty && homeLoads.length > 0) {
      setShowHomeExitConfirm(true);
      return;
    }
    setShowOpenPicker(false);
    setViewMode('hub');
  };

  const handleBranchBack = () => {
    if (showHomeExitConfirm) {
      setShowHomeExitConfirm(false);
      return;
    }
    if (viewMode === 'home_loads' && homeScreenMode === 'saved_list') {
      setHomeScreenMode('editor');
      return;
    }
    if (viewMode === 'home_loads' && homeScreenMode === 'editor') {
      handleRequestExitHomeEditor();
      return;
    }
    setViewMode('hub');
    setShowOpenPicker(false);
  };

  useSubBackHandler(viewMode !== 'hub' || showHomeExitConfirm, handleBranchBack);

  useEffect(() => {
    if (externalSeed) {
      applyCalcPayload(externalSeed);
      setViewMode(externalSeed.activeBranch ?? 'home_loads');
      if ((externalSeed.activeBranch ?? 'home_loads') === 'home_loads') {
        setHomeScreenMode('editor');
        setHomeSavedFingerprint(
          computeHomeFingerprint(
            externalSeed.homePhase ?? '1ph',
            externalSeed.homeVoltage ?? 230,
            externalSeed.homeDiversityPct ?? 80,
            externalSeed.homeLengthM ?? 25,
            Array.isArray(externalSeed.homeLoads) ? externalSeed.homeLoads : []
          )
        );
      }
    }
  }, [externalSeed]);

  const didMountCalcSaveRef = useRef(false);
  useEffect(() => {
    const snap: EngineeringCalcSavedPayload = {
      systemMode,
      calcTab,
      loads,
      voltage,
      cosPhi,
      lengthM,
      material,
      maxDropPct,
      ohmsKnownPair,
      ohmsV,
      ohmsI,
      ohmsR,
      ohmsP,
      activeBranch: viewMode,
      homePhase,
      homeVoltage,
      homeDiversityPct,
      homeLengthM,
      homeLoads,
    };
    onStateSnapshot?.(snap);
    try {
      localStorage.setItem(ENG_CALC_STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // ignore
    }
  }, [
    systemMode,
    calcTab,
    loads,
    voltage,
    cosPhi,
    lengthM,
    material,
    maxDropPct,
    ohmsKnownPair,
    ohmsV,
    ohmsI,
    ohmsR,
    ohmsP,
    viewMode,
    homePhase,
    homeVoltage,
    homeDiversityPct,
    homeLengthM,
    homeLoads,
    onStateSnapshot,
  ]);

  // Home Loads Calculation Summary
  const homeLoadResult = useMemo(() => {
    const connectedW = homeLoads.reduce(
      (sum, item) => sum + Math.max(0, item.watts) * Math.max(1, item.qty),
      0
    );
    const diversity = Math.max(0.3, Math.min(1, (homeDiversityPct || 80) / 100));
    const demandW = connectedW * diversity;
    const safeV = Math.max(1, homeVoltage || 230);
    const cos = 0.85;
    const currentAmps =
      homePhase === '3ph'
        ? demandW / (Math.sqrt(3) * safeV * cos)
        : demandW / (safeV * cos);

    const targetBreaker = currentAmps * 1.15;
    const breakerAmps =
      STANDARD_BREAKERS.find((b) => b >= targetBreaker) ??
      STANDARD_BREAKERS[STANDARD_BREAKERS.length - 1];

    const rho = 0.0175;
    const safeL = Math.max(1, homeLengthM || 20);
    const calcVdPct = (mm2: number) => {
      const vd =
        homePhase === '3ph'
          ? (Math.sqrt(3) * rho * safeL * currentAmps * cos) / mm2
          : (2 * rho * safeL * currentAmps * cos) / mm2;
      return (vd / safeV) * 100;
    };

    const cableRow =
      IEC_CABLE_TABLE.find((row) => {
        const cap = homePhase === '3ph' ? row.pvc70Cu3Ph : row.pvc70Cu1Ph;
        return cap >= Math.max(currentAmps, breakerAmps * 0.9) && calcVdPct(row.mm2) <= 3;
      }) ?? IEC_CABLE_TABLE[IEC_CABLE_TABLE.length - 1];

    return {
      connectedKw: connectedW / 1000,
      demandKw: demandW / 1000,
      currentAmps,
      breakerAmps,
      cableMm2: cableRow.mm2,
      vdPct: calcVdPct(cableRow.mm2),
    };
  }, [homeLoads, homeDiversityPct, homeVoltage, homePhase, homeLengthM]);

  const handleSwitchSystemMode = (mode: CalcSystemMode) => {
    setSystemMode(mode);
    if (mode === 'ac_1ph') {
      setVoltage(230);
      setCosPhi(0.85);
      setMaxDropPct(3);
    } else if (mode === 'ac_3ph') {
      setVoltage(400);
      setCosPhi(0.85);
      setMaxDropPct(3);
    } else {
      setVoltage(48);
      setCosPhi(1);
      setMaxDropPct(2);
    }
  };

  const handleAddLoad = (nameAr: string, value: number, unit: CalcLoadItem['unit'], qty = 1) => {
    if (!nameAr.trim() || value <= 0) return;
    setLoads((prev) => [
      ...prev,
      {
        id: `ld_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        nameAr: nameAr.trim(),
        value,
        unit,
        qty: Math.max(1, qty),
      },
    ]);
  };

  const handleAddHomeLoad = (nameAr: string, watts: number, qty = 1) => {
    if (!nameAr.trim() || watts <= 0) return;
    setHomeLoads((prev) => [
      ...prev,
      {
        id: `hl_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        nameAr: nameAr.trim(),
        watts,
        qty: Math.max(1, qty),
      },
    ]);
  };

  // IEC Cable Sizing Calculation
  const iecCableResult = useMemo(() => {
    const safeV = Math.max(1, cableVoltage || 400);
    const safeI = Math.max(0.1, cableLoadAmps || 0.1);
    const safeL = Math.max(1, cableLengthM || 1);
    const safeMaxPct = Math.max(0.1, cableMaxDropPct || 3);

    const kTemp = getAmbientFactor(cableAmbientTemp, cableInsulation);
    const kGroup = getGroupingFactor(cableCircuitsCount);
    const totalDerate = Math.max(0.15, kTemp * kGroup);

    const getBaseAmp = (row: IecCableRow) => {
      if (cablePhase === '1ph') {
        return cableInsulation === 'pvc70' ? row.pvc70Cu1Ph : row.xlpe90Cu1Ph;
      }
      return cableInsulation === 'pvc70' ? row.pvc70Cu3Ph : row.xlpe90Cu3Ph;
    };

    const rho = 0.0175;
    const phaseFactor = cablePhase === '3ph' ? Math.sqrt(3) : 2;
    const cos = 0.985;

    const calcDropV = (mm2: number) => (phaseFactor * rho * safeL * safeI * cos) / mm2;

    const rowForCurrent =
      IEC_CABLE_TABLE.find((r) => getBaseAmp(r) * totalDerate >= safeI) ??
      IEC_CABLE_TABLE[IEC_CABLE_TABLE.length - 1];

    const rowForVd =
      IEC_CABLE_TABLE.find((r) => (calcDropV(r.mm2) / safeV) * 100 <= safeMaxPct) ??
      IEC_CABLE_TABLE[IEC_CABLE_TABLE.length - 1];

    const recommendedRow =
      rowForCurrent.mm2 >= rowForVd.mm2 ? rowForCurrent : rowForVd;

    const deratedAmps = Math.round(getBaseAmp(recommendedRow) * totalDerate * 10) / 10;
    const dropV = calcDropV(recommendedRow.mm2);
    const dropPct = (dropV / safeV) * 100;

    return {
      recommendedMm2: recommendedRow.mm2,
      currentMm2: rowForCurrent.mm2,
      vdMm2: rowForVd.mm2,
      deratedAmps,
      dropV,
      dropPct,
      exceedsDrop: dropPct > safeMaxPct,
    };
  }, [
    cablePhase,
    cableVoltage,
    cableLoadAmps,
    cableLengthM,
    cableMaxDropPct,
    cableAmbientTemp,
    cableCircuitsCount,
    cableInsulation,
  ]);

  // Loads & Breaker Sizing Calculation
  const sizingResult = useMemo(() => {
    const effectiveCos =
      systemMode === 'solar_dc' ? 1 : Math.max(0.5, Math.min(1, cosPhi || 0.85));
    const safeV = Math.max(1, voltage || 230);
    const safeL = Math.max(1, lengthM || 15);
    const rho = material === 'copper' ? 0.0178 : 0.0282;

    const totalWatts = loads.reduce(
      (sum, item) => sum + toWatts(item.value, item.unit, effectiveCos) * Math.max(1, item.qty),
      0
    );

    const currentAmps =
      systemMode === 'ac_3ph'
        ? totalWatts / (Math.sqrt(3) * safeV * effectiveCos)
        : totalWatts / (safeV * effectiveCos);

    const targetBreaker = currentAmps * (systemMode === 'solar_dc' ? 1.25 : 1.15);
    const breakerAmps =
      STANDARD_BREAKERS.find((b) => b >= targetBreaker) ??
      STANDARD_BREAKERS[STANDARD_BREAKERS.length - 1];

    const getMaxAmp = (row: IecCableRow) => {
      if (material === 'copper') {
        return systemMode === 'ac_3ph' ? row.pvc70Cu3Ph : row.pvc70Cu1Ph;
      }
      return row.pvc70Al3Ph;
    };

    const computeDropV = (mm2: number) => {
      if (systemMode === 'ac_3ph') {
        return (Math.sqrt(3) * rho * safeL * currentAmps * effectiveCos) / mm2;
      }
      return (2 * rho * safeL * currentAmps * effectiveCos) / mm2;
    };

    let chosenCable =
      IEC_CABLE_TABLE.find((c) => getMaxAmp(c) >= Math.max(currentAmps, breakerAmps * 0.9)) ??
      IEC_CABLE_TABLE[IEC_CABLE_TABLE.length - 1];

    let dropV = computeDropV(chosenCable.mm2);
    let dropPct = (dropV / safeV) * 100;

    if (dropPct > maxDropPct && currentAmps > 0) {
      const upgraded = IEC_CABLE_TABLE.find(
        (c) => c.mm2 >= chosenCable.mm2 && (computeDropV(c.mm2) / safeV) * 100 <= maxDropPct
      );
      if (upgraded && upgraded.mm2 > chosenCable.mm2) {
        chosenCable = upgraded;
        dropV = computeDropV(chosenCable.mm2);
        dropPct = (dropV / safeV) * 100;
      }
    }

    const singleConductorR = (rho * safeL) / chosenCable.mm2;
    const loopResistanceOhm = systemMode === 'ac_3ph' ? singleConductorR : singleConductorR * 2;
    const powerLossW =
      systemMode === 'ac_3ph'
        ? 3 * currentAmps * currentAmps * singleConductorR
        : currentAmps * currentAmps * loopResistanceOhm;

    return {
      totalWatts,
      effectiveCos,
      safeV,
      safeL,
      currentAmps,
      breakerAmps,
      chosenCable,
      cableMaxAmp: getMaxAmp(chosenCable),
      dropV,
      dropPct,
      loopResistanceOhm,
      powerLossW,
    };
  }, [loads, systemMode, voltage, cosPhi, lengthM, material, maxDropPct]);

  // Ohm's law live computed result
  const ohmsResult = useMemo(() => {
    const v = Math.max(0.001, Number(ohmsV) || 0);
    const i = Math.max(0.001, Number(ohmsI) || 0);
    const r = Math.max(0.001, Number(ohmsR) || 0);
    const p = Math.max(0.001, Number(ohmsP) || 0);

    let calcV = v;
    let calcI = i;
    let calcR = r;
    let calcP = p;

    switch (ohmsKnownPair) {
      case 'VI':
        calcV = v;
        calcI = i;
        calcR = v / i;
        calcP = v * i;
        break;
      case 'VP':
        calcV = v;
        calcP = p;
        calcI = p / v;
        calcR = (v * v) / p;
        break;
      case 'VR':
        calcV = v;
        calcR = r;
        calcI = v / r;
        calcP = (v * v) / r;
        break;
      case 'IR':
        calcI = i;
        calcR = r;
        calcV = i * r;
        calcP = i * i * r;
        break;
      case 'IP':
        calcI = i;
        calcP = p;
        calcV = p / i;
        calcR = p / (i * i);
        break;
      case 'RP':
        calcR = r;
        calcP = p;
        calcI = Math.sqrt(p / r);
        calcV = Math.sqrt(p * r);
        break;
    }

    return { calcV, calcI, calcR, calcP };
  }, [ohmsKnownPair, ohmsV, ohmsI, ohmsR, ohmsP]);

  const closestAwg = useMemo(() => {
    let best = AWG_METRIC_MAP[0];
    let bestDiff = Math.abs(convMm2 - best.mm2);
    for (const row of AWG_METRIC_MAP) {
      const diff = Math.abs(convMm2 - row.mm2);
      if (diff < bestDiff) {
        best = row;
        bestDiff = diff;
      }
    }
    return best;
  }, [convMm2]);

  const branchItems: {
    id: Exclude<ToolsBranchView, 'hub'>;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'home_loads', title: 'حساب أحمال المنزل', icon: Home },
    { id: 'cable_sizing', title: 'قياس الكيبل', icon: Cable },
    { id: 'ohms_elec', title: 'قانون أوم وحسابات كهربائية', icon: Gauge },
    { id: 'converters', title: 'المحولات', icon: ArrowLeftRight },
    { id: 'tables', title: 'الجداول المرجعية', icon: Table2 },
  ];

  const activeBranchTitle =
    branchItems.find((b) => b.id === viewMode)?.title ?? 'مساعد الكهربائي';

  const cardBase =
    'rounded-2xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] shadow-sm';
  const innerBoxBase =
    'rounded-xl bg-[#eef5ff] dark:bg-[#0c0c0f] border border-blue-200/70 dark:border-[#2a3340]';

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#000000] text-slate-900 dark:text-slate-100 overflow-y-auto">
      {/* Compact Branch Top Bar */}
      {viewMode !== 'hub' && (
        <div className="relative flex items-center justify-between gap-2 px-3 sm:px-5 h-12 bg-white/90 dark:bg-[#121215] border-b border-blue-200/80 dark:border-[#26262b] shrink-0 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleBranchBack}
              title="رجوع"
              aria-label="رجوع"
              className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer shrink-0"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <span className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              {activeBranchTitle}
            </span>
          </div>

          {viewMode === 'home_loads' && homeScreenMode === 'saved_list' && (
            <button
              type="button"
              onClick={handleNewHomeLoadsFile}
              title="ملف حساب أحمال جديد"
              aria-label="ملف حساب أحمال جديد"
              className="flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer shadow-xs shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}

          {viewMode === 'home_loads' && homeScreenMode === 'editor' && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setHomeScreenMode('saved_list')}
                title="فتح ملف محفوظ"
                aria-label="فتح ملف محفوظ"
                className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
              >
                <FolderOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNewHomeLoadsFile}
                title="ملف جديد"
                aria-label="ملف جديد"
                className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const rows = homeLoads.map((item) => ({
                    label: item.nameAr,
                    detail: `${item.watts} W × ${item.qty}`,
                    value: `${(item.watts * item.qty).toLocaleString()} W`,
                  }));
                  if (homePhase === '3ph') {
                    for (const ph of homePhaseBalance.orderedPhases) {
                      rows.push({
                        label: `توزيع الطور ${ph.phase} (${ph.sharePct.toFixed(1)}%)`,
                        detail: ph.grouped.map((g) => `${g.name}${g.count > 1 ? ` ×${g.count}` : ''}`).join('، ') || 'فارغ',
                        value: `${Math.round(ph.totalWatts).toLocaleString('en-US')} W (${ph.currentA.toFixed(1)} A)`,
                      });
                    }
                  }
                  const cards = [
                    { label: 'الأحمال المركبة', value: `${homeLoadResult.connectedKw.toFixed(2)} kW`, tone: 'blue' as const },
                    { label: `بعد التنوع (${homeDiversityPct}%)`, value: `${homeLoadResult.demandKw.toFixed(2)} kW`, tone: 'emerald' as const },
                    { label: 'التيار الكلي', value: `${homeLoadResult.currentAmps.toFixed(1)} A`, tone: 'amber' as const },
                    homePhase === '3ph'
                      ? { label: 'عدم التوازن (R/S/T)', value: `${homePhaseBalance.imbalancePct.toFixed(1)}% · ${homeLoadResult.breakerAmps}A`, tone: homePhaseBalance.imbalancePct > 15 ? ('rose' as const) : ('blue' as const) }
                      : { label: 'القاطع / الكيبل', value: `${homeLoadResult.breakerAmps}A · ${homeLoadResult.cableMm2}mm²`, tone: 'blue' as const },
                  ];
                  exportReportRowsToPdf(
                    'تقرير حساب الأحمال المنزلية',
                    `${homePhase === '3ph' ? `ثلاث فيز · ${homePhaseBalance.statusLabelAr}` : 'فيز واحد'} · ${homeVoltage}V · طول المغذي ${homeLengthM}م`,
                    rows,
                    cards
                  );
                  showHomeToast('تم تنزيل ملف PDF بنجاح');
                }}
                disabled={homeLoads.length === 0}
                title="تنزيل PDF"
                aria-label="تنزيل PDF"
                className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-blue-600 dark:text-blue-400 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  const rows = homeLoads.map((item) => ({
                    label: item.nameAr,
                    detail: `${item.watts} W × ${item.qty}`,
                    value: `${(item.watts * item.qty).toLocaleString()} W`,
                  }));
                  if (homePhase === '3ph') {
                    for (const ph of homePhaseBalance.orderedPhases) {
                      rows.push({
                        label: `توزيع الطور ${ph.phase} (${ph.sharePct.toFixed(1)}%)`,
                        detail: ph.grouped.map((g) => `${g.name}${g.count > 1 ? ` ×${g.count}` : ''}`).join('، ') || 'فارغ',
                        value: `${Math.round(ph.totalWatts).toLocaleString('en-US')} W (${ph.currentA.toFixed(1)} A)`,
                      });
                    }
                  }
                  const cards = [
                    { label: 'الأحمال المركبة', value: `${homeLoadResult.connectedKw.toFixed(2)} kW`, tone: 'blue' as const },
                    { label: `بعد التنوع (${homeDiversityPct}%)`, value: `${homeLoadResult.demandKw.toFixed(2)} kW`, tone: 'emerald' as const },
                    { label: 'التيار الكلي', value: `${homeLoadResult.currentAmps.toFixed(1)} A`, tone: 'amber' as const },
                    homePhase === '3ph'
                      ? { label: 'عدم التوازن (R/S/T)', value: `${homePhaseBalance.imbalancePct.toFixed(1)}% · ${homeLoadResult.breakerAmps}A`, tone: homePhaseBalance.imbalancePct > 15 ? ('rose' as const) : ('blue' as const) }
                      : { label: 'القاطع / الكيبل', value: `${homeLoadResult.breakerAmps}A · ${homeLoadResult.cableMm2}mm²`, tone: 'blue' as const },
                  ];
                  const res = await shareReportRowsPdf(
                    'تقرير حساب الأحمال المنزلية',
                    `${homePhase === '3ph' ? `ثلاث فيز · ${homePhaseBalance.statusLabelAr}` : 'فيز واحد'} · ${homeVoltage}V · طول المغذي ${homeLengthM}م`,
                    rows,
                    cards
                  );
                  showHomeToast(res === 'shared' ? 'تم فتح المشاركة بنجاح' : 'تم تنزيل ملف PDF بنجاح');
                }}
                disabled={homeLoads.length === 0}
                title="مشاركة PDF"
                aria-label="مشاركة PDF"
                className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-blue-600 dark:text-blue-400 disabled:opacity-40 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>
              {onRequestSaveHomeLoads && (
                <button
                  type="button"
                  onClick={() => {
                    onRequestSaveHomeLoads();
                    setHomeSavedFingerprint(
                      computeHomeFingerprint(
                        homePhase,
                        homeVoltage,
                        homeDiversityPct,
                        homeLengthM,
                        homeLoads
                      )
                    );
                  }}
                  title="حفظ حساب أحمال المنزل"
                  aria-label="حفظ حساب أحمال المنزل"
                  className="flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer shadow-xs shrink-0"
                >
                  <Save className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* HUB: Branch Names List Only (Tap to Open) */}
      {viewMode === 'hub' && (
        <div className="max-w-2xl w-full mx-auto px-4 py-5 sm:py-7 space-y-3">
          {branchItems.map((branch) => {
            const Icon = branch.icon;
            return (
              <button
                key={branch.id}
                type="button"
                onClick={() => {
                  setViewMode(branch.id);
                  if (branch.id === 'home_loads') setHomeScreenMode('editor');
                }}
                className={`w-full flex items-center justify-between gap-3 px-4 py-4 min-h-[60px] ${cardBase} hover:border-blue-500/80 active:scale-[0.99] transition-all cursor-pointer group`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-[#25324a] text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate">
                    {branch.title}
                  </span>
                </div>
                <ChevronLeft className="w-5 h-5 text-slate-400 group-hover:text-blue-500 shrink-0 transition-colors" />
              </button>
            );
          })}
        </div>
      )}

      {/* BRANCH 1: حساب أحمال المنزل — Saved Files First */}
      {viewMode === 'home_loads' && homeScreenMode === 'saved_list' && (
        <div className="max-w-2xl w-full mx-auto px-3 sm:px-5 py-4 pb-20 space-y-4">
          {calcSavedList.length === 0 ? (
            <div className={`${cardBase} p-8 text-center space-y-3`}>
              <Home className="w-11 h-11 text-blue-500/70 mx-auto" />
              <div className="space-y-1">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  ماكو ملفات أحمال محفوظة بعد
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  اضغط على (+) لإنشاء أول ملف حساب أحمال منزلية.
                </p>
              </div>
              <button
                type="button"
                onClick={handleNewHomeLoadsFile}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>ملف حسابات جديد</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {calcSavedList.map((proj) => {
                const isFav = favoriteProjectIds.includes(proj.id);
                return (
                  <div
                    key={proj.id}
                    className={`${cardBase} p-3 flex items-center justify-between gap-2 hover:border-blue-500/70 transition-colors cursor-pointer`}
                    onClick={() => handleOpenSavedHomeLoads(proj)}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {proj.nameAr}
                        </span>
                        {isFav && <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {proj.customerName ? `${proj.customerName} · ` : ''}
                        {new Date(proj.updatedAt).toLocaleDateString('ar-IQ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavoriteProject?.(proj.id);
                        }}
                        title={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                        className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-blue-50 dark:hover:bg-[#2a3340] cursor-pointer"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            isFav ? 'text-amber-400 fill-amber-400' : 'text-slate-400'
                          }`}
                        />
                      </button>
                      {onDeleteSavedProject && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSavedProject(proj);
                          }}
                          title="حذف الملف"
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* BRANCH 1: حساب أحمال المنزل — Editor */}
      {viewMode === 'home_loads' && homeScreenMode === 'editor' && (
        <div className="max-w-3xl w-full mx-auto px-3 sm:px-5 py-4 pb-16 space-y-4">
          <section className={`${cardBase} p-4 sm:p-5 space-y-4`}>
            {/* 1Ph / 3Ph Toggle */}
            <div className="grid grid-cols-2 rounded-xl border border-blue-200/80 dark:border-[#3b4554] bg-[#f4f8ff] dark:bg-[#0c0c0f] p-0.5 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setHomePhase('1ph');
                  setHomeVoltage(230);
                }}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                  homePhase === '1ph'
                    ? 'bg-white dark:bg-[#2c3440] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {homePhase === '1ph' && <Check className="w-3.5 h-3.5 text-blue-500" />}
                <span>منزل فيز واحد (230V)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setHomePhase('3ph');
                  setHomeVoltage(400);
                }}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                  homePhase === '3ph'
                    ? 'bg-white dark:bg-[#2c3440] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {homePhase === '3ph' && <Check className="w-3.5 h-3.5 text-blue-500" />}
                <span>منزل ثلاث فيز (400V)</span>
              </button>
            </div>

            {/* Main Supply Parameters */}
            <div className="grid grid-cols-3 gap-2.5">
              <FloatingField
                label="الجهد"
                unit="V"
                value={homeVoltage}
                min={100}
                max={600}
                onChange={(v) => setHomeVoltage(Math.max(100, v))}
              />
              <FloatingField
                label="معامل التنوع"
                unit="%"
                value={homeDiversityPct}
                min={30}
                max={100}
                step={5}
                onChange={(v) => setHomeDiversityPct(Math.max(30, Math.min(100, v)))}
              />
              <FloatingField
                label="طول المغذي"
                unit="m"
                value={homeLengthM}
                min={1}
                max={300}
                onChange={(v) => setHomeLengthM(Math.max(1, v))}
              />
            </div>

            {/* Quick Home Appliance / Room Presets */}
            <div className="flex flex-wrap gap-1.5">
              {HOME_LOAD_PRESETS.map((preset) => (
                <button
                  key={preset.nameAr}
                  type="button"
                  onClick={() => handleAddHomeLoad(preset.nameAr, preset.watts, 1)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-50 dark:hover:bg-[#2a3342] border border-blue-200/80 dark:border-[#26262b] text-xs font-bold text-blue-700 dark:text-blue-300 cursor-pointer"
                >
                  + {preset.nameAr}
                </button>
              ))}
            </div>

            {/* Manual Room / Appliance Adder (Watt or Ampere + Qty Steppers) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const safeVal = Math.max(0.1, Number(newHomeWatts) || 0);
                const computedWatts =
                  newHomeUnit === 'A'
                    ? Math.round(
                        safeVal *
                          Math.max(100, homeVoltage) *
                          0.85 *
                          (homePhase === '3ph' ? Math.sqrt(3) : 1)
                      )
                    : Math.round(safeVal);
                handleAddHomeLoad(
                  newHomeName || 'حمل منزلي',
                  computedWatts,
                  Math.max(1, newHomeQty)
                );
                setNewHomeName('');
                setNewHomeQty(1);
              }}
              className="space-y-2 p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b]"
            >
              <input
                type="text"
                value={newHomeName}
                onChange={(e) => setNewHomeName(e.target.value)}
                placeholder="اسم الغرفة أو الجهاز..."
                className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] text-slate-900 dark:text-white text-xs sm:text-sm font-bold"
              />
              <div className="grid grid-cols-12 gap-1.5 items-center text-xs sm:text-sm">
                <div className="col-span-5 flex items-center gap-1">
                  <input
                    type="number"
                    min={0.5}
                    step={newHomeUnit === 'A' ? 0.5 : 50}
                    value={newHomeWatts}
                    onChange={(e) => setNewHomeWatts(Number(e.target.value))}
                    placeholder={newHomeUnit === 'A' ? 'أمبير' : 'واط'}
                    className="w-full min-w-0 px-2 py-2 rounded-xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                  <div className="grid grid-cols-2 rounded-xl border border-blue-200 dark:border-[#26262b] overflow-hidden shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (newHomeUnit === 'A') return;
                        setNewHomeUnit('A');
                        const a =
                          newHomeWatts /
                          (Math.max(100, homeVoltage) *
                            0.85 *
                            (homePhase === '3ph' ? Math.sqrt(3) : 1));
                        setNewHomeWatts(Math.max(1, Number(a.toFixed(1))));
                      }}
                      className={`px-2 py-2 text-[11px] font-extrabold cursor-pointer ${
                        newHomeUnit === 'A'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-[#121215] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      A
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (newHomeUnit === 'W') return;
                        setNewHomeUnit('W');
                        const w =
                          newHomeWatts *
                          Math.max(100, homeVoltage) *
                          0.85 *
                          (homePhase === '3ph' ? Math.sqrt(3) : 1);
                        setNewHomeWatts(Math.max(50, Math.round(w)));
                      }}
                      className={`px-2 py-2 text-[11px] font-extrabold cursor-pointer ${
                        newHomeUnit === 'W'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-[#121215] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      W
                    </button>
                  </div>
                </div>

                <div className="col-span-4 flex items-center justify-between gap-1 px-1 py-1 rounded-xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b]">
                  <button
                    type="button"
                    onClick={() => setNewHomeQty((q) => Math.max(1, q - 1))}
                    aria-label="إنقاص العدد"
                    className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono-tech font-extrabold text-sm text-center min-w-[20px]">
                    {newHomeQty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setNewHomeQty((q) => q + 1)}
                    aria-label="زيادة العدد"
                    className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="submit"
                  title="إضافة للمنزل"
                  aria-label="إضافة للمنزل"
                  className="col-span-3 h-10 flex items-center justify-center rounded-xl bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </form>

            {/* Added Home Loads List */}
            {homeLoads.length === 0 ? (
              <div className={`${innerBoxBase} p-5 text-center text-xs text-slate-500 dark:text-slate-400`}>
                أضف غرف وأجهزة المنزل من الأعلى لحساب القاطع والكيبل الرئيسي.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {homeLoads.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#f8fbff] dark:bg-[#0c0c0f] border border-blue-200/70 dark:border-[#2a3340] text-xs sm:text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-slate-900 dark:text-slate-100 truncate">
                          {item.nameAr}
                        </span>
                        {(() => {
                          const curSeason: LoadSeason = item.season ?? inferLoadSeason(item.nameAr);
                          const nextSeason: LoadSeason =
                            curSeason === 'both' ? 'summer' : curSeason === 'summer' ? 'winter' : 'both';
                          const label = curSeason === 'summer' ? 'صيفي' : curSeason === 'winter' ? 'شتوي' : 'دائم';
                          const cls =
                            curSeason === 'summer'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 border-amber-300/70 dark:border-amber-700/60'
                              : curSeason === 'winter'
                              ? 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300 border-sky-300/70 dark:border-sky-700/60'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
                          return (
                            <button
                              type="button"
                              title="تبديل الموسم (دائم / صيفي / شتوي)"
                              onClick={() =>
                                setHomeLoads((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id ? { ...x, season: nextSeason } : x
                                  )
                                )
                              }
                              className={`px-1.5 py-0.5 rounded-md border text-[9px] font-extrabold shrink-0 cursor-pointer ${cls}`}
                            >
                              {label}
                            </button>
                          );
                        })()}
                      </div>
                      <div className="text-[11px] font-mono-tech text-blue-600 dark:text-blue-300">
                        {item.watts} W × {item.qty} = {(item.watts * item.qty).toLocaleString()} W
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setHomeLoads((prev) =>
                            prev.map((x) =>
                              x.id === item.id ? { ...x, qty: Math.max(1, x.qty - 1) } : x
                            )
                          )
                        }
                        aria-label="إنقاص العدد"
                        className="w-7 h-7 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-7 text-center font-mono-tech font-extrabold text-xs">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setHomeLoads((prev) =>
                            prev.map((x) =>
                              x.id === item.id ? { ...x, qty: x.qty + 1 } : x
                            )
                          )
                        }
                        aria-label="زيادة العدد"
                        className="w-7 h-7 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setHomeLoads((prev) => prev.filter((x) => x.id !== item.id))}
                        className="p-1.5 text-red-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Home Load Engineering Results */}
            <div className={`${innerBoxBase} p-4 space-y-2.5 text-xs sm:text-sm`}>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">
                  مجموع الأحمال المركبة
                </span>
                <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white" dir="ltr">
                  {homeLoadResult.connectedKw.toFixed(2)} kW
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">
                  الحمل بعد معامل التنوع ({homeDiversityPct}%)
                </span>
                <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">
                  {homeLoadResult.demandKw.toFixed(2)} kW
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">
                  التيار الكلي المطلوب للمنزل
                </span>
                <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">
                  {homeLoadResult.currentAmps.toFixed(1)} A
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">
                  القاطع الرئيسي الموصى به
                </span>
                <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">
                  {homeLoadResult.breakerAmps} A
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">
                  الكيبل الرئيسي النحاسي المقترح
                </span>
                <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">
                  {homeLoadResult.cableMm2} mm² ({homeLoadResult.vdPct.toFixed(2)}% VD)
                </span>
              </div>
            </div>

            {/* Live R/S/T 3-Phase Load Distribution (shown inside 3ph mode only) */}
            {homePhase === '3ph' && (
              <PhaseBalancerPanel
                result={homePhaseBalance}
                seasonFilter={phaseSeasonFilter}
                onSeasonFilterChange={setPhaseSeasonFilter}
                summerKw={summerWinterTotals.summerKw}
                winterKw={summerWinterTotals.winterKw}
              />
            )}

            {onRequestSaveHomeLoads && (
              <button
                type="button"
                onClick={() => {
                  onRequestSaveHomeLoads();
                  setHomeSavedFingerprint(
                    computeHomeFingerprint(
                      homePhase,
                      homeVoltage,
                      homeDiversityPct,
                      homeLengthM,
                      homeLoads
                    )
                  );
                }}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold cursor-pointer shadow-sm"
              >
                <Save className="w-4 h-4" />
                <span>حفظ حساب أحمال المنزل</span>
              </button>
            )}
          </section>
        </div>
      )}

      {/* BRANCH 2: قياس الكيبل (No Save Button) */}
      {viewMode === 'cable_sizing' && (
        <div className="max-w-3xl w-full mx-auto px-3 sm:px-5 py-4 pb-16 space-y-5">
          <section className={`${cardBase} p-4 sm:p-5 space-y-4`}>
            <div className="grid grid-cols-2 rounded-xl border border-blue-200/80 dark:border-[#3b4554] bg-[#f4f8ff] dark:bg-[#0c0c0f] p-0.5 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setCablePhase('1ph');
                  setCableVoltage(230);
                }}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                  cablePhase === '1ph'
                    ? 'bg-white dark:bg-[#2c3440] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {cablePhase === '1ph' && <Check className="w-3.5 h-3.5 text-blue-500" />}
                <span>فيز واحد</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCablePhase('3ph');
                  setCableVoltage(400);
                }}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                  cablePhase === '3ph'
                    ? 'bg-white dark:bg-[#2c3440] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {cablePhase === '3ph' && <Check className="w-3.5 h-3.5 text-blue-500" />}
                <span>ثلاث فيز</span>
              </button>
            </div>

            <div className="space-y-3">
              <FloatingField
                label="الجهد"
                unit="V"
                value={cableVoltage}
                min={1}
                max={1500}
                onChange={(v) => setCableVoltage(Math.max(1, v))}
              />
              <FloatingField
                label="تيار الحمل"
                unit="A"
                value={cableLoadAmps}
                min={0.1}
                onChange={(v) => setCableLoadAmps(Math.max(0.1, v))}
              />
              <FloatingField
                label="طول التمديد"
                unit="m"
                value={cableLengthM}
                min={1}
                onChange={(v) => setCableLengthM(Math.max(1, v))}
              />
              <FloatingField
                label="أقصى هبوط جهد"
                unit="%"
                value={cableMaxDropPct}
                min={0.5}
                max={15}
                step={0.5}
                onChange={(v) => setCableMaxDropPct(Math.max(0.5, v))}
              />
              <FloatingField
                label="حرارة المحيط"
                unit="C°"
                value={cableAmbientTemp}
                min={10}
                max={65}
                onChange={(v) => setCableAmbientTemp(Math.max(10, Math.min(65, v)))}
              />
              <FloatingField
                label="عدد الدوائر المتجاورة"
                value={cableCircuitsCount}
                min={1}
                max={20}
                step={1}
                onChange={(v) => setCableCircuitsCount(Math.max(1, Math.round(v)))}
              />
            </div>

            <div className="grid grid-cols-2 rounded-xl border border-blue-200/80 dark:border-[#3b4554] bg-[#f4f8ff] dark:bg-[#0c0c0f] p-0.5 overflow-hidden">
              <button
                type="button"
                onClick={() => setCableInsulation('xlpe90')}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs sm:text-sm font-mono-tech font-bold cursor-pointer transition-colors ${
                  cableInsulation === 'xlpe90'
                    ? 'bg-white dark:bg-[#2c3440] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {cableInsulation === 'xlpe90' && <Check className="w-3.5 h-3.5 text-blue-500" />}
                <span dir="ltr">XLPE 90°</span>
              </button>
              <button
                type="button"
                onClick={() => setCableInsulation('pvc70')}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs sm:text-sm font-mono-tech font-bold cursor-pointer transition-colors ${
                  cableInsulation === 'pvc70'
                    ? 'bg-white dark:bg-[#2c3440] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {cableInsulation === 'pvc70' && <Check className="w-3.5 h-3.5 text-blue-500" />}
                <span dir="ltr">PVC 70°</span>
              </button>
            </div>

            <div className={`${innerBoxBase} p-4 space-y-2.5`}>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">القياس الموصى به</span>
                <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white text-sm sm:text-base" dir="ltr">
                  {iecCableResult.recommendedMm2} mm²
                </span>
              </div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">المطلوب للتيار</span>
                <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white" dir="ltr">
                  {iecCableResult.currentMm2} mm²
                </span>
              </div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">المطلوب لهبوط الجهد</span>
                <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white" dir="ltr">
                  {iecCableResult.vdMm2} mm²
                </span>
              </div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">التحمل بعد التخفيض</span>
                <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white" dir="ltr">
                  {iecCableResult.deratedAmps} A
                </span>
              </div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">هبوط الجهد</span>
                <span
                  className={`font-mono-tech font-extrabold ${
                    iecCableResult.exceedsDrop ? 'text-red-600 dark:text-red-400' : 'text-blue-600 dark:text-blue-400'
                  }`}
                  dir="ltr"
                >
                  {iecCableResult.dropV.toFixed(2)} V · {iecCableResult.dropPct.toFixed(2)} %
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* BRANCH 3: قانون أوم وحسابات كهربائية (No Save Button) */}
      {viewMode === 'ohms_elec' && (
        <div className="max-w-3xl w-full mx-auto px-3 sm:px-5 py-4 pb-16 space-y-5">
          {/* Ohm's law & electrical calculators */}
          <section className={`${cardBase} p-4 sm:p-5 space-y-4`}>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'ohms_power', label: 'قانون أوم والقدرة', icon: Gauge },
                  { id: 'pf_kva', label: 'معامل القدرة kVA', icon: Activity },
                  { id: 'energy_cost', label: 'استهلاك kWh والفاتورة', icon: Lightbulb },
                  { id: 'transformer', label: 'المحولات الكهربائية', icon: Cpu },
                  { id: 'resistors', label: 'ربط المقاومات', icon: GitMerge },
                  { id: 'motor_battery', label: 'المحركات والبطاريات', icon: BatteryCharging },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = elecCalcMode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setElecCalcMode(item.id)}
                    className={`flex items-center gap-1.5 px-2.5 py-2.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200/70 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {elecCalcMode === 'ohms_power' && (() => {
              const VAR_OPTIONS: { id: OhmsVarType; label: string }[] = [
                { id: 'V', label: 'الفولتية (V)' },
                { id: 'I', label: 'التيار (I)' },
                { id: 'R', label: 'المقاومة (R)' },
                { id: 'P', label: 'القدرة (P)' },
              ];
              const UNITS_FOR_VAR: Record<OhmsVarType, { id: OhmsUnitType; label: string }[]> = {
                V: [
                  { id: 'V', label: 'فولت (V)' },
                  { id: 'kV', label: 'كيلوفولت (kV)' },
                  { id: 'mV', label: 'ملي فولت (mV)' },
                ],
                I: [
                  { id: 'A', label: 'أمبير (A)' },
                  { id: 'mA', label: 'ملي أمبير (mA)' },
                ],
                R: [
                  { id: 'ohm', label: 'أوم (Ω)' },
                  { id: 'kohm', label: 'كيلو أوم (kΩ)' },
                ],
                P: [
                  { id: 'W', label: 'واط (W)' },
                  { id: 'kW', label: 'كيلوواط (kW)' },
                ],
              };

              const syncBaseAndPair = (v1: OhmsVarType, b1: number, v2: OhmsVarType, b2: number) => {
                setOhmsKnownPair(varsToPair(v1, v2));
                const assign = (k: OhmsVarType, val: number) => {
                  const safe = Math.max(0.0001, val || 0.0001);
                  if (k === 'V') setOhmsV(safe);
                  if (k === 'I') setOhmsI(safe);
                  if (k === 'R') setOhmsR(safe);
                  if (k === 'P') setOhmsP(safe);
                };
                assign(v1, b1);
                assign(v2, b2);
              };

              const f1Units = UNITS_FOR_VAR[field1Var];
              const f2Units = UNITS_FOR_VAR[field2Var];
              const targetUnits = UNITS_FOR_VAR[targetVar];
              const targetBaseVal =
                targetVar === 'V'
                  ? ohmsResult.calcV
                  : targetVar === 'I'
                  ? ohmsResult.calcI
                  : targetVar === 'R'
                  ? ohmsResult.calcR
                  : ohmsResult.calcP;
              const convertedTarget = targetBaseVal / unitMultiplier(targetUnit);

              return (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className={`${innerBoxBase} p-3 space-y-2`}>
                      <div className="text-xs font-extrabold text-blue-600 dark:text-blue-400">
                        المعطى الأول
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <AppSelect
                          value={field1Var}
                          onChange={(val) => {
                            const nextV = val as OhmsVarType;
                            let nextV2 = field2Var;
                            if (nextV === nextV2) {
                              nextV2 = (['V', 'I', 'R', 'P'] as OhmsVarType[]).find((x) => x !== nextV) ?? 'I';
                              setField2Var(nextV2);
                              setField2Unit(defaultUnitForVar(nextV2));
                            }
                            const nextU = defaultUnitForVar(nextV);
                            setField1Var(nextV);
                            setField1Unit(nextU);
                            syncBaseAndPair(
                              nextV,
                              field1Raw * unitMultiplier(nextU),
                              nextV2,
                              field2Raw * unitMultiplier(nextV2 === field2Var ? field2Unit : defaultUnitForVar(nextV2))
                            );
                          }}
                          options={VAR_OPTIONS.map((v) => ({ value: v.id, label: v.label }))}
                        />
                        <AppSelect
                          value={field1Unit}
                          onChange={(val) => {
                            const nextU = val as OhmsUnitType;
                            setField1Unit(nextU);
                            syncBaseAndPair(
                              field1Var,
                              field1Raw * unitMultiplier(nextU),
                              field2Var,
                              field2Raw * unitMultiplier(field2Unit)
                            );
                          }}
                          options={f1Units.map((u) => ({ value: u.id, label: u.label }))}
                        />
                      </div>
                      <input
                        type="number"
                        min={0.0001}
                        step="any"
                        value={field1Raw}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          setField1Raw(raw);
                          syncBaseAndPair(
                            field1Var,
                            raw * unitMultiplier(field1Unit),
                            field2Var,
                            field2Raw * unitMultiplier(field2Unit)
                          );
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] font-mono-tech text-sm font-extrabold"
                      />
                    </div>

                    <div className={`${innerBoxBase} p-3 space-y-2`}>
                      <div className="text-xs font-extrabold text-blue-600 dark:text-blue-400">
                        المعطى الثاني
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <AppSelect
                          value={field2Var}
                          onChange={(val) => {
                            const nextV = val as OhmsVarType;
                            let nextV1 = field1Var;
                            if (nextV === nextV1) {
                              nextV1 = (['V', 'I', 'R', 'P'] as OhmsVarType[]).find((x) => x !== nextV) ?? 'V';
                              setField1Var(nextV1);
                              setField1Unit(defaultUnitForVar(nextV1));
                            }
                            const nextU = defaultUnitForVar(nextV);
                            setField2Var(nextV);
                            setField2Unit(nextU);
                            syncBaseAndPair(
                              nextV1,
                              field1Raw * unitMultiplier(nextV1 === field1Var ? field1Unit : defaultUnitForVar(nextV1)),
                              nextV,
                              field2Raw * unitMultiplier(nextU)
                            );
                          }}
                          options={VAR_OPTIONS.map((v) => ({ value: v.id, label: v.label }))}
                        />
                        <AppSelect
                          value={field2Unit}
                          onChange={(val) => {
                            const nextU = val as OhmsUnitType;
                            setField2Unit(nextU);
                            syncBaseAndPair(
                              field1Var,
                              field1Raw * unitMultiplier(field1Unit),
                              field2Var,
                              field2Raw * unitMultiplier(nextU)
                            );
                          }}
                          options={f2Units.map((u) => ({ value: u.id, label: u.label }))}
                        />
                      </div>
                      <input
                        type="number"
                        min={0.0001}
                        step="any"
                        value={field2Raw}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          setField2Raw(raw);
                          syncBaseAndPair(
                            field1Var,
                            field1Raw * unitMultiplier(field1Unit),
                            field2Var,
                            raw * unitMultiplier(field2Unit)
                          );
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] font-mono-tech text-sm font-extrabold"
                      />
                    </div>

                    <div className={`${innerBoxBase} p-3 space-y-2`}>
                      <div className="text-xs font-extrabold text-blue-600 dark:text-blue-400">
                        المطلوب حسابه
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <AppSelect
                          value={targetVar}
                          onChange={(val) => {
                            const tv = val as OhmsVarType;
                            setTargetVar(tv);
                            setTargetUnit(defaultUnitForVar(tv));
                          }}
                          options={VAR_OPTIONS.map((v) => ({ value: v.id, label: v.label }))}
                        />
                        <AppSelect
                          value={targetUnit}
                          onChange={(val) => setTargetUnit(val as OhmsUnitType)}
                          options={targetUnits.map((u) => ({ value: u.id, label: u.label }))}
                        />
                      </div>
                      <div
                        className="w-full px-3 py-2 rounded-xl bg-blue-600 text-white font-mono-tech text-base font-extrabold text-center"
                        dir="ltr"
                      >
                        {convertedTarget >= 100
                          ? convertedTarget.toFixed(1)
                          : convertedTarget >= 1
                          ? convertedTarget.toFixed(2)
                          : convertedTarget.toFixed(4)}{' '}
                        {targetUnit === 'ohm' ? 'Ω' : targetUnit === 'kohm' ? 'kΩ' : targetUnit}
                      </div>
                    </div>
                  </div>

                  <div className={`${innerBoxBase} p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs sm:text-sm`}>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">الفولتية (V)</div>
                      <div className="font-mono-tech font-extrabold text-slate-900 dark:text-white" dir="ltr">
                        {ohmsResult.calcV.toFixed(2)} V
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">التيار (I)</div>
                      <div className="font-mono-tech font-extrabold text-slate-900 dark:text-white" dir="ltr">
                        {ohmsResult.calcI.toFixed(2)} A
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">المقاومة (R)</div>
                      <div className="font-mono-tech font-extrabold text-slate-900 dark:text-white" dir="ltr">
                        {ohmsResult.calcR.toFixed(2)} Ω
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">القدرة (P)</div>
                      <div className="font-mono-tech font-extrabold text-slate-900 dark:text-white" dir="ltr">
                        {ohmsResult.calcP.toFixed(1)} W
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {elecCalcMode === 'pf_kva' && (() => {
              const c1 = Math.max(0.3, Math.min(1, pfCurCos || 0.75));
              const c2 = Math.max(c1, Math.min(1, pfTargetCos || 0.95));
              const safeV = Math.max(1, pfVoltage || 400);
              const kw = Math.max(0.1, pfKw || 1);
              const kvaBefore = kw / c1;
              const neededCapKvar = Math.max(
                0,
                kw * Math.tan(Math.acos(c1)) - kw * Math.tan(Math.acos(c2))
              );
              const div = pfPhase === '3ph' ? Math.sqrt(3) : 1;
              const iBefore = (kw * 1000) / (div * safeV * c1);
              const iAfter = (kw * 1000) / (div * safeV * c2);
              const dropPct = iBefore > 0 ? ((iBefore - iAfter) / iBefore) * 100 : 0;

              return (
                <div className="space-y-3">
                  <div className="flex gap-1.5">
                    {(['1ph', '3ph'] as const).map((ph) => (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => {
                          setPfPhase(ph);
                          setPfVoltage(ph === '3ph' ? 400 : 230);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-mono-tech font-bold cursor-pointer ${
                          pfPhase === ph
                            ? 'bg-blue-600 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {ph === '3ph' ? '3-Phase' : '1-Phase'}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <FloatingField label="القدرة الفعالة" unit="kW" value={pfKw} min={0.1} onChange={setPfKw} />
                    <FloatingField label="الفولتية" unit="V" value={pfVoltage} min={1} onChange={setPfVoltage} />
                    <FloatingField label="معامل القدرة الحالي" value={pfCurCos} min={0.3} max={1} step={0.01} onChange={setPfCurCos} />
                    <FloatingField label="المطلوب" value={pfTargetCos} min={0.5} max={1} step={0.01} onChange={setPfTargetCos} />
                  </div>
                  <div className={`${innerBoxBase} p-3.5 space-y-2 text-xs sm:text-sm`}>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">القدرة الظاهرية</span>
                      <span className="font-mono-tech font-extrabold" dir="ltr">{kvaBefore.toFixed(2)} kVA</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">المكثفات المطلوبة</span>
                      <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">{neededCapKvar.toFixed(2)} KVAR</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">التيار قبل / بعد التحسين</span>
                      <span className="font-mono-tech font-extrabold" dir="ltr">{iBefore.toFixed(1)} A → {iAfter.toFixed(1)} A (-{dropPct.toFixed(1)}%)</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {elecCalcMode === 'energy_cost' && (() => {
              const dailyKwh = (Math.max(0, enWatts) * Math.max(1, enQty) * Math.max(0, enHours)) / 1000;
              const monthlyKwh = dailyKwh * Math.max(1, enDays);
              const monthlyCost = monthlyKwh * Math.max(0, enPrice);
              return (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <FloatingField label="القدرة" unit="W" value={enWatts} min={1} onChange={setEnWatts} />
                    <FloatingField label="العدد" value={enQty} min={1} step={1} onChange={setEnQty} />
                    <FloatingField label="ساعات/يوم" unit="h" value={enHours} min={0.5} max={24} step={0.5} onChange={setEnHours} />
                    <FloatingField label="أيام الشهر" unit="d" value={enDays} min={1} max={31} step={1} onChange={setEnDays} />
                    <FloatingField label="سعر الوحدة" value={enPrice} min={0} onChange={setEnPrice} />
                  </div>
                  <div className={`${innerBoxBase} p-3.5 space-y-2 text-xs sm:text-sm`}>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">الاستهلاك اليومي</span>
                      <span className="font-mono-tech font-extrabold" dir="ltr">{dailyKwh.toFixed(2)} kWh</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">الاستهلاك الشهري</span>
                      <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">{monthlyKwh.toFixed(1)} kWh</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">التكلفة التقديرية</span>
                      <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">{Math.round(monthlyCost).toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {elecCalcMode === 'transformer' && (() => {
              const v1 = Math.max(1, trV1 || 1);
              const v2 = Math.max(1, trV2 || 1);
              const ratio = v1 / v2;
              const n2 = Math.max(1, trN1) * (v2 / v1);
              const div = trPhase === '3ph' ? Math.sqrt(3) : 1;
              const eff = Math.max(0.5, Math.min(1, (trEff || 98) / 100));
              const i1 = (Math.max(0.1, trKva) * 1000) / (div * v1);
              const i2 = (Math.max(0.1, trKva) * 1000 * eff) / (div * v2);
              return (
                <div className="space-y-3">
                  <div className="flex gap-1.5">
                    {(['1ph', '3ph'] as const).map((ph) => (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => setTrPhase(ph)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-mono-tech font-bold cursor-pointer ${
                          trPhase === ph
                            ? 'bg-blue-600 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {ph === '3ph' ? '3-Phase' : '1-Phase'}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <FloatingField label="الابتدائي V1" unit="V" value={trV1} min={1} onChange={setTrV1} />
                    <FloatingField label="الثانوي V2" unit="V" value={trV2} min={1} onChange={setTrV2} />
                    <FloatingField label="لفات N1" value={trN1} min={1} onChange={setTrN1} />
                    <FloatingField label="القدرة" unit="kVA" value={trKva} min={0.1} onChange={setTrKva} />
                    <FloatingField label="الكفاءة" unit="%" value={trEff} min={50} max={100} onChange={setTrEff} />
                  </div>
                  <div className={`${innerBoxBase} p-3.5 space-y-2 text-xs sm:text-sm`}>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">نسبة التحويل</span>
                      <span className="font-mono-tech font-extrabold" dir="ltr">{ratio.toFixed(2)} : 1</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">لفات الثانوي N2</span>
                      <span className="font-mono-tech font-extrabold">{Math.round(n2)} لفة</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">تيار الابتدائي / الثانوي</span>
                      <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">{i1.toFixed(2)} A / {i2.toFixed(1)} A</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {elecCalcMode === 'resistors' && (() => {
              const list = [resR1, resR2, resR3].filter((r) => r > 0);
              const rEq =
                list.length === 0
                  ? 0
                  : resMode === 'series'
                  ? list.reduce((a, b) => a + b, 0)
                  : 1 / list.reduce((a, b) => a + 1 / b, 0);
              const totalI = rEq > 0 ? Math.max(0, resV) / rEq : 0;
              const totalP = Math.max(0, resV) * totalI;
              return (
                <div className="space-y-3">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setResMode('series')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        resMode === 'series' ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      ربط توالي
                    </button>
                    <button
                      type="button"
                      onClick={() => setResMode('parallel')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        resMode === 'parallel' ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      ربط توازي
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <FloatingField label="المصدر" unit="V" value={resV} min={0} onChange={setResV} />
                    <FloatingField label="R1" unit="Ω" value={resR1} min={0} onChange={setResR1} />
                    <FloatingField label="R2" unit="Ω" value={resR2} min={0} onChange={setResR2} />
                    <FloatingField label="R3" unit="Ω" value={resR3} min={0} onChange={setResR3} />
                  </div>
                  <div className={`${innerBoxBase} p-3.5 space-y-2 text-xs sm:text-sm`}>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">المقاومة المكافئة</span>
                      <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">{rEq.toFixed(2)} Ω</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">التيار الكلي</span>
                      <span className="font-mono-tech font-extrabold" dir="ltr">{totalI.toFixed(2)} A</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-600 dark:text-slate-300">القدرة الكلية</span>
                      <span className="font-mono-tech font-extrabold" dir="ltr">{totalP.toFixed(1)} W</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {elecCalcMode === 'motor_battery' && (() => {
              const mechKw = motUnit === 'HP' ? motVal * 0.746 : motVal;
              const eff = Math.max(0.4, Math.min(1, motEff / 100));
              const elecKw = mechKw / eff;
              const div = motPhase === '3ph' ? Math.sqrt(3) : 1;
              const runAmps = (elecKw * 1000) / (div * Math.max(1, motV) * Math.max(0.4, motCos));
              const totalBatWh = Math.max(1, batAh) * Math.max(1, batVolt) * Math.max(1, batCount);
              const usableWh = totalBatWh * (Math.max(20, Math.min(100, batDod)) / 100);
              const runHours = usableWh / Math.max(1, batLoadW);
              const hrs = Math.floor(runHours);
              const mins = Math.round((runHours - hrs) * 60);

              return (
                <div className="space-y-3">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMbTab('motor')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        mbTab === 'motor' ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      تيار المحركات
                    </button>
                    <button
                      type="button"
                      onClick={() => setMbTab('battery')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        mbTab === 'battery' ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      زمن البطارية
                    </button>
                  </div>

                  {mbTab === 'motor' ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <FloatingField label="القدرة" unit={motUnit} value={motVal} min={0.1} onChange={setMotVal} />
                        <FloatingField label="الفولتية" unit="V" value={motV} min={1} onChange={setMotV} />
                        <FloatingField label="الكفاءة" unit="%" value={motEff} min={40} max={100} onChange={setMotEff} />
                        <div className="grid grid-cols-2 gap-1 pt-1">
                          <button
                            type="button"
                            onClick={() => setMotUnit(motUnit === 'HP' ? 'kW' : 'HP')}
                            className="rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-bold cursor-pointer"
                          >
                            {motUnit}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const p = motPhase === '3ph' ? '1ph' : '3ph';
                              setMotPhase(p);
                              setMotV(p === '3ph' ? 400 : 230);
                            }}
                            className="rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-bold cursor-pointer"
                          >
                            {motPhase === '3ph' ? '3Ph' : '1Ph'}
                          </button>
                        </div>
                      </div>
                      <div className={`${innerBoxBase} p-3.5 space-y-2 text-xs sm:text-sm`}>
                        <div className="flex justify-between">
                          <span className="text-slate-600 dark:text-slate-300">تيار التشغيل</span>
                          <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">{runAmps.toFixed(1)} A</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600 dark:text-slate-300">إقلاع مباشر DOL / ستار دلتا</span>
                          <span className="font-mono-tech font-extrabold" dir="ltr">~{(runAmps * 6).toFixed(0)} A / ~{(runAmps * 2).toFixed(0)} A</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        <FloatingField label="السعة" unit="Ah" value={batAh} min={1} onChange={setBatAh} />
                        <FloatingField label="العدد" value={batCount} min={1} step={1} onChange={setBatCount} />
                        <FloatingField label="الجهد" unit="V" value={batVolt} min={6} onChange={setBatVolt} />
                        <FloatingField label="التفريغ" unit="%" value={batDod} min={20} max={100} onChange={setBatDod} />
                        <FloatingField label="الحمل" unit="W" value={batLoadW} min={1} onChange={setBatLoadW} />
                      </div>
                      <div className={`${innerBoxBase} p-3.5 space-y-2 text-xs sm:text-sm`}>
                        <div className="flex justify-between">
                          <span className="text-slate-600 dark:text-slate-300">الطاقة الصالحة</span>
                          <span className="font-mono-tech font-extrabold" dir="ltr">{(usableWh / 1000).toFixed(2)} kWh</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-600 dark:text-slate-300">زمن التشغيل المتوقع</span>
                          <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400">
                            {hrs} ساعة {mins > 0 ? `و ${mins} دقيقة` : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </section>
        </div>
      )}

      {/* BRANCH 4: المحولات (No Save Button) */}
      {viewMode === 'converters' && (
        <div className="max-w-3xl w-full mx-auto px-3 sm:px-5 py-4 pb-16 space-y-4">
          <section className={`${cardBase} p-4 sm:p-5 space-y-3`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  تحويل القدرة (الحصان ↔ الكيلوواط)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  1 HP = 0.7457 kW · 1 kW = 1.341 HP
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FloatingField
                label="الحصان الميكانيكي"
                unit="HP"
                value={convHp}
                min={0}
                onChange={(v) => {
                  const safe = Math.max(0, v);
                  setConvHp(safe);
                  setConvKw(Number((safe * 0.7457).toFixed(3)));
                }}
              />
              <FloatingField
                label="الكيلوواط"
                unit="kW"
                value={convKw}
                min={0}
                onChange={(v) => {
                  const safe = Math.max(0, v);
                  setConvKw(safe);
                  setConvHp(Number((safe / 0.7457).toFixed(3)));
                }}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[0.5, 1, 1.5, 2, 3, 5.5, 7.5, 10, 15].map((hp) => (
                <button
                  key={hp}
                  type="button"
                  onClick={() => {
                    setConvHp(hp);
                    setConvKw(Number((hp * 0.7457).toFixed(3)));
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/70 dark:border-[#26262b] text-xs font-mono-tech font-bold cursor-pointer"
                  dir="ltr"
                >
                  {hp} HP
                </button>
              ))}
            </div>
          </section>

          <section className={`${cardBase} p-4 sm:p-5 space-y-3`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Cable className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  تحويل مقطع السلك (ملم² ↔ AWG)
                </h2>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FloatingField
                label="المقطع المتري"
                unit="mm²"
                value={convMm2}
                min={0.5}
                onChange={(v) => setConvMm2(Math.max(0.5, v))}
              />
              <div className="relative pt-1">
                <span className="absolute -top-1 right-3 z-10 px-1.5 text-[11px] font-bold bg-white dark:bg-[#121215] text-blue-600 dark:text-slate-300">
                  اختار قياس AWG
                </span>
                <AppSelect
                  value={closestAwg.awg}
                  onChange={(val) => {
                    const row = AWG_METRIC_MAP.find((r) => r.awg === val);
                    if (row) setConvMm2(row.mm2);
                  }}
                  options={AWG_METRIC_MAP.map((r) => ({
                    value: r.awg,
                    label: `${r.awg} (${r.mm2} mm²)`,
                  }))}
                  className="h-[46px] font-mono-tech text-sm font-extrabold"
                />
              </div>
            </div>
            <div className={`${innerBoxBase} p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm`}>
              <span className="text-slate-600 dark:text-slate-300">أقرب قياس قياسي أمريكي:</span>
              <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">
                {closestAwg.awg} ≈ {closestAwg.mm2} mm² (قطر {closestAwg.diamMm} mm)
              </span>
            </div>
          </section>

          <section className={`${cardBase} p-4 sm:p-5 space-y-3`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Thermometer className="w-5 h-5" />
              </div>
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                تحويل درجة الحرارة (مئوية ↔ فهرنهايت)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FloatingField
                label="درجة مئوية"
                unit="°C"
                value={convCelsius}
                min={-50}
                onChange={(v) => {
                  setConvCelsius(v);
                  setConvFahrenheit(Number(((v * 9) / 5 + 32).toFixed(1)));
                }}
              />
              <FloatingField
                label="فهرنهايت"
                unit="°F"
                value={convFahrenheit}
                min={-60}
                onChange={(v) => {
                  setConvFahrenheit(v);
                  setConvCelsius(Number((((v - 32) * 5) / 9).toFixed(1)));
                }}
              />
            </div>
          </section>

          <section className={`${cardBase} p-4 sm:p-5 space-y-3`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Ruler className="w-5 h-5" />
              </div>
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                تحويل المسافة (متر ↔ قدم)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FloatingField
                label="الطول بالمتر"
                unit="m"
                value={convMeters}
                min={0}
                onChange={(v) => {
                  const safe = Math.max(0, v);
                  setConvMeters(safe);
                  setConvFeet(Number((safe * 3.28084).toFixed(2)));
                }}
              />
              <FloatingField
                label="الطول بالقدم"
                unit="ft"
                value={convFeet}
                min={0}
                onChange={(v) => {
                  const safe = Math.max(0, v);
                  setConvFeet(safe);
                  setConvMeters(Number((safe / 3.28084).toFixed(2)));
                }}
              />
            </div>
          </section>
        </div>
      )}

      {/* BRANCH 5: الجداول المرجعية (No Save Button) */}
      {viewMode === 'tables' && (
        <div className="max-w-4xl w-full mx-auto px-3 sm:px-5 py-4 pb-16 space-y-4">
          <div className="grid grid-cols-3 rounded-xl border border-blue-200/80 dark:border-[#3b4554] bg-white dark:bg-[#121215] p-1">
            {(
              [
                { id: 'cables', label: 'سعات الكيبلات' },
                { id: 'breakers', label: 'قياسات القواطع' },
                { id: 'derating', label: 'معاملات التخفيض' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTableTab(t.id)}
                className={`py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                  tableTab === t.id ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {tableTab === 'cables' && (
            <section className={`${cardBase} overflow-hidden`}>
              <div className="p-4 border-b border-blue-100 dark:border-[#26262b] flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  سعات التيار للكيبلات حسب IEC 60364-5-52 (طريقة C)
                </h3>
                <div className="flex gap-1 bg-[#f4f8ff] dark:bg-[#0c0c0f] p-1 rounded-xl border border-blue-200/70 dark:border-[#26262b]">
                  <button
                    type="button"
                    onClick={() => setTableIns('pvc70')}
                    className={`px-3 py-1 rounded-lg text-xs font-mono-tech font-bold cursor-pointer ${
                      tableIns === 'pvc70' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    PVC 70°
                  </button>
                  <button
                    type="button"
                    onClick={() => setTableIns('xlpe90')}
                    className={`px-3 py-1 rounded-lg text-xs font-mono-tech font-bold cursor-pointer ${
                      tableIns === 'xlpe90' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    XLPE 90°
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300 font-bold">
                    <tr>
                      <th className="py-2.5 px-3">المقطع (mm²)</th>
                      <th className="py-2.5 px-3">نحاس 1Ph</th>
                      <th className="py-2.5 px-3">نحاس 3Ph</th>
                      <th className="py-2.5 px-3">ألمنيوم 3Ph</th>
                      <th className="py-2.5 px-3">الاستخدام الشائع</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-100 dark:divide-[#2c3440]">
                    {IEC_CABLE_TABLE.map((row) => (
                      <tr key={row.mm2} className="hover:bg-blue-50/50 dark:hover:bg-[#29303b]">
                        <td className="py-2.5 px-3 font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">
                          {row.mm2} mm²
                        </td>
                        <td className="py-2.5 px-3 font-mono-tech font-bold">
                          {tableIns === 'pvc70' ? row.pvc70Cu1Ph : row.xlpe90Cu1Ph} A
                        </td>
                        <td className="py-2.5 px-3 font-mono-tech font-bold">
                          {tableIns === 'pvc70' ? row.pvc70Cu3Ph : row.xlpe90Cu3Ph} A
                        </td>
                        <td className="py-2.5 px-3 font-mono-tech font-semibold text-slate-600 dark:text-slate-400">
                          {tableIns === 'pvc70' ? row.pvc70Al3Ph : row.xlpe90Al3Ph} A
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">{row.useAr}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tableTab === 'breakers' && (
            <section className={`${cardBase} overflow-hidden`}>
              <div className="p-4 border-b border-blue-100 dark:border-[#26262b]">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                  قياسات القواطع القياسية (MCB / MCCB) والسلك المناسب
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300 font-bold">
                    <tr>
                      <th className="py-2.5 px-3">القاطع (A)</th>
                      <th className="py-2.5 px-3">السلك النحاسي الأدنى</th>
                      <th className="py-2.5 px-3">قدرة 1Ph (230V)</th>
                      <th className="py-2.5 px-3">قدرة 3Ph (400V)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-100 dark:divide-[#2c3440]">
                    {STANDARD_BREAKERS.map((brk) => {
                      const recCable =
                        IEC_CABLE_TABLE.find((c) => c.pvc70Cu1Ph >= brk) ??
                        IEC_CABLE_TABLE[IEC_CABLE_TABLE.length - 1];
                      const kw1 = (230 * brk * 0.85) / 1000;
                      const kw3 = (Math.sqrt(3) * 400 * brk * 0.85) / 1000;
                      return (
                        <tr key={brk} className="hover:bg-blue-50/50 dark:hover:bg-[#29303b]">
                          <td className="py-2.5 px-3 font-mono-tech font-extrabold text-blue-600 dark:text-blue-400" dir="ltr">
                            {brk} A
                          </td>
                          <td className="py-2.5 px-3 font-mono-tech font-bold text-blue-600 dark:text-blue-400" dir="ltr">
                            {recCable.mm2} mm²
                          </td>
                          <td className="py-2.5 px-3 font-mono-tech">{kw1.toFixed(1)} kW</td>
                          <td className="py-2.5 px-3 font-mono-tech">{kw3.toFixed(1)} kW</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {tableTab === 'derating' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className={`${cardBase} overflow-hidden`}>
                <div className="p-4 border-b border-blue-100 dark:border-[#26262b]">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    معامل تصحيح حرارة المحيط (k1)
                  </h3>
                </div>
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="bg-[#f4f8ff] dark:bg-[#0c0c0f] font-bold">
                    <tr>
                      <th className="py-2 px-3">الحرارة (°C)</th>
                      <th className="py-2 px-3">PVC 70°</th>
                      <th className="py-2 px-3">XLPE 90°</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-100 dark:divide-[#2c3440]">
                    {TEMP_DERATING_POINTS.map((row) => (
                      <tr key={row.temp}>
                        <td className="py-2 px-3 font-mono-tech font-bold">{row.temp} °C</td>
                        <td className="py-2 px-3 font-mono-tech">{row.pvc70.toFixed(2)}</td>
                        <td className="py-2 px-3 font-mono-tech text-blue-600 dark:text-blue-400">{row.xlpe90.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section className={`${cardBase} overflow-hidden`}>
                <div className="p-4 border-b border-blue-100 dark:border-[#26262b]">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    معامل التجميع للدوائر المتجاورة (k2)
                  </h3>
                </div>
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead className="bg-[#f4f8ff] dark:bg-[#0c0c0f] font-bold">
                    <tr>
                      <th className="py-2 px-3">عدد الدوائر</th>
                      <th className="py-2 px-3">المعامل</th>
                      <th className="py-2 px-3">ملاحظة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-100 dark:divide-[#2c3440]">
                    {GROUPING_DERATING.map((row) => (
                      <tr key={row.count}>
                        <td className="py-2 px-3 font-mono-tech font-bold">{row.count}</td>
                        <td className="py-2 px-3 font-mono-tech text-blue-600 dark:text-blue-400">{row.factor.toFixed(2)}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-300">{row.noteAr}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            </div>
          )}
        </div>
      )}

      {/* BRANCH 6: الحاسبة الرياضية (No Save Button) */}
      {viewMode === 'math_calc' && (
        <div className="max-w-md w-full mx-auto px-3 sm:px-5 py-4 pb-16">
          <div className={`${cardBase} p-4`}>
            <MathCalculatorPad embedded />
          </div>
        </div>
      )}
      {/* Home Loads Exit Save/Discard Confirmation Modal */}
      {showHomeExitConfirm && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={() => setShowHomeExitConfirm(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] p-5 shadow-2xl space-y-4 text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                حفظ التغييرات قبل الخروج؟
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                لديك تعديلات غير محفوظة في حساب أحمال المنزل.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              {onRequestSaveHomeLoads && (
                <button
                  type="button"
                  onClick={() => {
                    setShowHomeExitConfirm(false);
                    onRequestSaveHomeLoads();
                    setHomeSavedFingerprint(
                      computeHomeFingerprint(
                        homePhase,
                        homeVoltage,
                        homeDiversityPct,
                        homeLengthM,
                        homeLoads
                      )
                    );
                  }}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold cursor-pointer"
                >
                  حفظ التغييرات
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowHomeExitConfirm(false);
                  setViewMode('hub');
                }}
                className="w-full py-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-sm font-bold cursor-pointer"
              >
                الخروج بدون حفظ
              </button>
              <button
                type="button"
                onClick={() => setShowHomeExitConfirm(false)}
                className="w-full py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {homeStatusMsg && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[120] px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-[#121215] border border-blue-500/60 text-white text-xs font-bold shadow-2xl">
          {homeStatusMsg}
        </div>
      )}
    </div>
  );
};
