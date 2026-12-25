import type { PanelSavedPayload } from '../types/panel';
import type {
  AtsNode,
  AtsSavedPayload,
  AtsSimConfig,
  AtsWire,
  AtsWireMm2,
} from '../types/ats';
import { ATS_CATALOG } from './atsCatalog';

export const DEFAULT_ATS_CONFIG: AtsSimConfig = {
  gridOn: true,
  genOn: true,
  solarOn: true,
  gridVoltage: 230,
  genVoltage: 230,
  missingPhaseL1: false,
  missingPhaseL2: false,
  missingPhaseL3: false,
  reversedPhases: false,
  atsMode: 'auto',
  genStartDelaySec: 2,
  transferDelaySec: 2,
  returnDelaySec: 3,
  injectedFault: 'none',
};

export function createEmptyAtsPanelPayload(
  widthCm = 60,
  heightCm = 70,
  titleAr = 'لوحة ATS جديدة'
): AtsSavedPayload {
  return {
    version: 2,
    titleAr,
    panelWidthCm: widthCm,
    panelHeightCm: heightCm,
    showDinRails: false,
    showWiringDucts: false,
    nodes: [],
    wires: [],
    config: { ...DEFAULT_ATS_CONFIG },
  };
}

function makeWire(
  id: string,
  fromNodeId: string,
  fromTerminalId: string,
  toNodeId: string,
  toTerminalId: string,
  mm2: AtsWireMm2,
  role: AtsWire['role'],
  lengthM = 3
): AtsWire {
  return { id, fromNodeId, fromTerminalId, toNodeId, toTerminalId, mm2, lengthM, role };
}

export interface AtsTemplatePreset {
  id: string;
  titleAr: string;
  subtitleAr: string;
  isQuiz?: boolean;
  payload: AtsSavedPayload;
}

const HOME_ATS_NODES: AtsNode[] = [
  { id: 'n_grid', type: 'grid_source', label: 'دخول الوطنية', x: -1.15, y: 1.55, z: 0.08, ratedAmps: 100, voltage: 230 },
  { id: 'n_ats', type: 'ats_4p_cb', label: 'ATS 4P', x: 0, y: 0.65, z: 0.1, ratedAmps: 63, closed: true, interlockEnabled: true },
  { id: 'n_rcd', type: 'rccb_4p', label: 'RCCB 63A', x: 0, y: -0.35, z: 0.1, ratedAmps: 63, sensitivityMa: 30, closed: true },
  { id: 'n_volt', type: 'meter_volt', label: 'V', x: -1.1, y: -0.35, z: 0.1 },
  { id: 'n_pm', type: 'phase_monitor', label: 'PM', x: 1.1, y: -0.35, z: 0.1 },
  { id: 'n_bb_pe', type: 'busbar_pe', label: 'بار إيرث PE', x: 0, y: -1.05, z: 0.08 },
  { id: 'n_sub', type: 'load_sub_panel', label: 'خروج البدي سيركت', x: 0, y: -1.65, z: 0.08, powerWatts: 5200, voltage: 230 },
];

const HOME_ATS_WIRES: AtsWire[] = [
  makeWire('w_g1', 'n_grid', 'L1', 'n_ats', 'S1_L1', 10, 'L1', 4),
  makeWire('w_g2', 'n_grid', 'L2', 'n_ats', 'S1_L2', 10, 'L2', 4),
  makeWire('w_g3', 'n_grid', 'L3', 'n_ats', 'S1_L3', 10, 'L3', 4),
  makeWire('w_gn', 'n_grid', 'N', 'n_ats', 'S1_N', 10, 'N', 4),
  makeWire('w_gpe', 'n_grid', 'PE', 'n_bb_pe', 'T1', 10, 'PE', 5),
  makeWire('w_a1', 'n_ats', 'OUT_L1', 'n_rcd', 'IN_L1', 10, 'L1', 1.5),
  makeWire('w_a2', 'n_ats', 'OUT_L2', 'n_rcd', 'IN_L2', 10, 'L2', 1.5),
  makeWire('w_a3', 'n_ats', 'OUT_L3', 'n_rcd', 'IN_L3', 10, 'L3', 1.5),
  makeWire('w_an', 'n_ats', 'OUT_N', 'n_rcd', 'IN_N', 10, 'N', 1.5),
  makeWire('w_r1', 'n_rcd', 'OUT_L1', 'n_sub', 'L1', 10, 'L1', 2.5),
  makeWire('w_r2', 'n_rcd', 'OUT_L2', 'n_sub', 'L2', 10, 'L2', 2.5),
  makeWire('w_r3', 'n_rcd', 'OUT_L3', 'n_sub', 'L3', 10, 'L3', 2.5),
  makeWire('w_rn', 'n_rcd', 'OUT_N', 'n_sub', 'N', 10, 'N', 2.5),
  makeWire('w_spe', 'n_bb_pe', 'T3', 'n_sub', 'PE', 10, 'PE', 2),
  makeWire('w_vl', 'n_rcd', 'OUT_L1', 'n_volt', 'L', 1.5, 'L1', 1.2),
  makeWire('w_vn', 'n_rcd', 'OUT_N', 'n_volt', 'N', 1.5, 'N', 1.2),
  makeWire('w_pm1', 'n_rcd', 'OUT_L1', 'n_pm', 'L1', 1.5, 'L1', 1.2),
  makeWire('w_pm2', 'n_rcd', 'OUT_L2', 'n_pm', 'L2', 1.5, 'L2', 1.2),
  makeWire('w_pm3', 'n_rcd', 'OUT_L3', 'n_pm', 'L3', 1.5, 'L3', 1.2),
  makeWire('w_pmn', 'n_rcd', 'OUT_N', 'n_pm', 'N', 1.5, 'N', 1.2),
];

export const ATS_TEMPLATES: AtsTemplatePreset[] = [
  {
    id: 'ats_iraqi_home',
    titleAr: 'لوحة تحويل منزلي عراقي (50×60)',
    subtitleAr: 'جهاز تحويل منزلي + قاطع رئيسي + حماية فولتية + جوزات فرعية',
    payload: {
      version: 2,
      titleAr: 'تحويل منزلي عراقي 50×60',
      panelWidthCm: 50,
      panelHeightCm: 60,
      showDinRails: false,
      showWiringDucts: false,
      nodes: [
        { id: 'iq_grid', type: 'grid_source', label: 'دخول الوطنية', x: -0.9, y: 1.25, z: 0.08, ratedAmps: 63, voltage: 230 },
        { id: 'iq_ats', type: 'ats_home_iq', label: 'تحويل منزلي', x: -0.55, y: 0.35, z: 0.1, ratedAmps: 63, closed: true, interlockEnabled: true },
        { id: 'iq_vp', type: 'voltage_protector', label: 'حماية فولتية', x: 0.55, y: 0.35, z: 0.1, ratedAmps: 63, closed: true },
        { id: 'iq_mcb1', type: 'mcb_1p', label: 'جوزة سبلت', x: -0.55, y: -0.55, z: 0.1, ratedAmps: 25, closed: true },
        { id: 'iq_rcd', type: 'rccb_2p', label: 'إيرث ليكج', x: 0.45, y: -0.55, z: 0.1, ratedAmps: 40, sensitivityMa: 30, closed: true },
        { id: 'iq_pe', type: 'busbar_pe', label: 'بار إيرث', x: 0, y: -1.18, z: 0.08 },
      ],
      wires: [
        makeWire('iqw1', 'iq_grid', 'L1', 'iq_ats', 'S1_L1', 6, 'L1', 2),
        makeWire('iqw2', 'iq_grid', 'N', 'iq_ats', 'S1_N', 6, 'N', 2),
        makeWire('iqw5', 'iq_ats', 'OUT_L1', 'iq_vp', 'IN_L1', 6, 'L1', 1),
        makeWire('iqw6', 'iq_ats', 'OUT_N', 'iq_vp', 'IN_N', 6, 'N', 1),
        makeWire('iqw7', 'iq_vp', 'OUT_L1', 'iq_mcb1', 'IN', 4, 'L1', 1),
        makeWire('iqw8', 'iq_vp', 'OUT_L1', 'iq_rcd', 'IN_L1', 6, 'L1', 1),
        makeWire('iqw9', 'iq_vp', 'OUT_N', 'iq_rcd', 'IN_N', 6, 'N', 1),
        makeWire('iqw10', 'iq_grid', 'PE', 'iq_pe', 'T1', 6, 'PE', 2),
      ],
      config: { ...DEFAULT_ATS_CONFIG, solarOn: false },
    },
  },
  {
    id: 'ats_home_residential',
    titleAr: 'لوحة بيت سكني 3 فاز (60×70)',
    subtitleAr: 'تحويل أوتوماتيك 4P مع حماية تفاضلية وتأريض ومراقب أطوار',
    payload: {
      version: 2,
      titleAr: 'ATS بيت سكني 60×70',
      panelWidthCm: 60,
      panelHeightCm: 70,
      showDinRails: false,
      showWiringDucts: false,
      nodes: HOME_ATS_NODES,
      wires: HOME_ATS_WIRES,
      config: { ...DEFAULT_ATS_CONFIG },
    },
  },
  {
    id: 'ats_pump_generator',
    titleAr: 'مضخة ماء بمولدة (1 فاز + RCD)',
    subtitleAr: 'مدخل وطنية + مولدة + ATS قطبين + تفاضلي 30mA + خروج مضخة',
    payload: {
      version: 2,
      titleAr: 'ATS مضخة ماء مع مولدة',
      panelWidthCm: 50,
      panelHeightCm: 60,
      showDinRails: false,
      showWiringDucts: false,
      nodes: [
        { id: 'p_grid', type: 'grid_source', label: 'دخول الوطنية', x: -0.9, y: 1.25, z: 0.08, ratedAmps: 63, voltage: 230 },
        { id: 'p_ats', type: 'ats_2p_cb', label: 'ATS 2P', x: 0, y: 0.45, z: 0.1, ratedAmps: 40, closed: true, interlockEnabled: true },
        { id: 'p_rcd', type: 'rccb_2p', label: 'RCCB 40A', x: 0, y: -0.45, z: 0.1, ratedAmps: 40, sensitivityMa: 30, closed: true },
        { id: 'p_pe', type: 'busbar_pe', label: 'بار إيرث PE', x: 0, y: -1.05, z: 0.08 },
        { id: 'p_pump', type: 'load_pump', label: 'خروج مضخة', x: 0, y: -1.5, z: 0.08, powerWatts: 1100, voltage: 230, phase: 'L1' },
      ],
      wires: [
        makeWire('pw1', 'p_grid', 'L1', 'p_ats', 'S1_L1', 6, 'L1', 3),
        makeWire('pw2', 'p_grid', 'N', 'p_ats', 'S1_N', 6, 'N', 3),
        makeWire('pw5', 'p_ats', 'OUT_L1', 'p_rcd', 'IN_L1', 4, 'L1', 1.5),
        makeWire('pw6', 'p_ats', 'OUT_N', 'p_rcd', 'IN_N', 4, 'N', 1.5),
        makeWire('pw7', 'p_rcd', 'OUT_L1', 'p_pump', 'L', 2.5, 'L1', 4),
        makeWire('pw8', 'p_rcd', 'OUT_N', 'p_pump', 'N', 2.5, 'N', 4),
        makeWire('pw9', 'p_grid', 'PE', 'p_pe', 'T1', 4, 'PE', 3),
        makeWire('pw10', 'p_pe', 'T2', 'p_pump', 'PE', 2.5, 'PE', 3),
      ],
      config: { ...DEFAULT_ATS_CONFIG, solarOn: false },
    },
  },
  {
    id: 'ats_solar_grid',
    titleAr: 'منظومة شمسية مع وطنية (70×80)',
    subtitleAr: 'مدخل وطنية + انفرتر + ATS قطبين + تفاضلي + 3 خطوط خروج',
    payload: {
      version: 2,
      titleAr: 'ATS طاقة شمسية وشبكة',
      panelWidthCm: 70,
      panelHeightCm: 80,
      showDinRails: false,
      showWiringDucts: false,
      nodes: [
        { id: 's_grid', type: 'grid_source', label: 'دخول الوطنية', x: -1.1, y: 1.75, z: 0.08, ratedAmps: 63, voltage: 230 },
        { id: 's_inv', type: 'solar_inverter', label: 'دخول الانفرتر', x: 1.1, y: 1.75, z: 0.08, ratedAmps: 40, voltage: 230 },
        { id: 's_ats', type: 'ats_2p_cb', label: 'ATS 2P', x: 0, y: 0.85, z: 0.1, ratedAmps: 63, closed: true, interlockEnabled: true },
        { id: 's_rcd', type: 'rccb_2p', label: 'RCCB 63A', x: 0, y: -0.05, z: 0.1, ratedAmps: 63, sensitivityMa: 30, closed: true },
        { id: 's_pe', type: 'busbar_pe', label: 'بار إيرث PE', x: 0, y: -0.82, z: 0.08 },
        { id: 's_ac', type: 'load_ac', label: 'خط سبلت', x: -1.15, y: -1.5, z: 0.08, powerWatts: 2600, phase: 'L1' },
        { id: 's_frg', type: 'load_fridge', label: 'خط ثلاجة', x: 0, y: -1.5, z: 0.08, powerWatts: 450, phase: 'L1' },
        { id: 's_lgt', type: 'load_lighting', label: 'خط إنارة', x: 1.15, y: -1.5, z: 0.08, powerWatts: 350, phase: 'L1' },
      ],
      wires: [
        makeWire('sw1', 's_grid', 'L1', 's_ats', 'S1_L1', 6, 'L1', 3),
        makeWire('sw2', 's_grid', 'N', 's_ats', 'S1_N', 6, 'N', 3),
        makeWire('sw3', 's_inv', 'L1', 's_ats', 'S2_L1', 6, 'L1', 3),
        makeWire('sw4', 's_inv', 'N', 's_ats', 'S2_N', 6, 'N', 3),
        makeWire('sw5', 's_ats', 'OUT_L1', 's_rcd', 'IN_L1', 6, 'L1', 1.5),
        makeWire('sw6', 's_ats', 'OUT_N', 's_rcd', 'IN_N', 6, 'N', 1.5),
        makeWire('sw7', 's_rcd', 'OUT_L1', 's_ac', 'L', 4, 'L1', 5),
        makeWire('sw8', 's_rcd', 'OUT_N', 's_ac', 'N', 4, 'N', 5),
        makeWire('sw9', 's_rcd', 'OUT_L1', 's_frg', 'L', 2.5, 'L1', 4),
        makeWire('sw10', 's_rcd', 'OUT_N', 's_frg', 'N', 2.5, 'N', 4),
        makeWire('sw11', 's_rcd', 'OUT_L1', 's_lgt', 'L', 1.5, 'L1', 4),
        makeWire('sw12', 's_rcd', 'OUT_N', 's_lgt', 'N', 1.5, 'N', 4),
        makeWire('sw13', 's_grid', 'PE', 's_pe', 'T1', 6, 'PE', 3),
        makeWire('sw14', 's_pe', 'T2', 's_ac', 'PE', 4, 'PE', 4),
        makeWire('sw15', 's_pe', 'T3', 's_frg', 'PE', 2.5, 'PE', 4),
      ],
      config: { ...DEFAULT_ATS_CONFIG, genOn: false, solarOn: true },
    },
  },
  {
    id: 'ats_quiz_interlock',
    titleAr: 'اختبار الكهربائي #1: خطأ خطير بالتعشيق',
    subtitleAr: 'اكشف الخطأ المخفي بهذه اللوحة قبل ما يصير ارتداد تيار!',
    isQuiz: true,
    payload: {
      version: 2,
      titleAr: 'تحدي #1: خطر الـ Interlock',
      panelWidthCm: 60,
      panelHeightCm: 70,
      showDinRails: false,
      showWiringDucts: false,
      nodes: [
        ...HOME_ATS_NODES.map((n) =>
          n.id === 'n_ats' ? { ...n, interlockEnabled: false } : { ...n }
        ),
      ],
      wires: HOME_ATS_WIRES.map((w) => ({ ...w })),
      config: { ...DEFAULT_ATS_CONFIG, injectedFault: 'interlock_fail' },
      quizMeta: {
        id: 'quiz_interlock',
        titleAr: 'اختبار #1: ليش الدائرة بيها خطر انفجار؟',
        hintAr: 'افحص الـ ATS وحالة الـ Interlock بين الوطنية والمولدة.',
        expectedIssueCode: 'DUAL_SOURCE_BACKFEED',
      },
    },
  },
  {
    id: 'ats_quiz_wire_earth',
    titleAr: 'اختبار الكهربائي #2: سلك ضعيف وبدون أرضي',
    subtitleAr: 'مكيف سبلت مربوط بسلك 1.5 ملم² وبدون حماية تفاضلية',
    isQuiz: true,
    payload: {
      version: 2,
      titleAr: 'تحدي #2: سلك ضعيف وحماية ناقصة',
      panelWidthCm: 50,
      panelHeightCm: 60,
      showDinRails: false,
      showWiringDucts: false,
      nodes: [
        { id: 'q_grid', type: 'grid_source', label: 'دخول الوطنية', x: -0.6, y: 1.15, z: 0.08, ratedAmps: 63, voltage: 230 },
        { id: 'q_mcb', type: 'mcb_1p', label: 'MCB 32A', x: 0, y: 0.1, z: 0.1, ratedAmps: 32, closed: true },
        { id: 'q_ac', type: 'load_ac', label: 'خط سبلت', x: 0, y: -1.1, z: 0.08, powerWatts: 3200, phase: 'L1' },
      ],
      wires: [
        makeWire('qw1', 'q_grid', 'L1', 'q_mcb', 'IN', 1.5, 'L1', 4),
        makeWire('qw2', 'q_mcb', 'OUT', 'q_ac', 'L', 1.5, 'L1', 12),
        makeWire('qw3', 'q_grid', 'N', 'q_ac', 'N', 1.5, 'N', 12),
      ],
      config: { ...DEFAULT_ATS_CONFIG, genOn: false, solarOn: false },
      quizMeta: {
        id: 'quiz_wire_earth',
        titleAr: 'اختبار #2: وين الخطأ بتغذية المكيف؟',
        hintAr: 'باوع على مقطع السلك (1.5 ملم²) مقارنةً بقيمة الجوزة (32A) ووجود الأرضي.',
        expectedIssueCode: 'WIRE_OVERLOAD',
      },
    },
  },
];

/**
 * Smart Auto-Wire generator: proposes the electrically correct wiring
 * between placed Incoming Feeders, ATS, Protection/RCD, Busbars, Meters, and Outgoing Loads.
 */
export function buildSmartAutoWires(nodes: AtsNode[]): AtsWire[] {
  const wires: AtsWire[] = [];
  let idx = 1;
  const add = (
    a: AtsNode,
    at: string,
    b: AtsNode,
    bt: string,
    mm2: AtsWireMm2,
    role: AtsWire['role'],
    len = 3
  ) => {
    const aDef = ATS_CATALOG[a.type];
    const bDef = ATS_CATALOG[b.type];
    if (!aDef?.terminals.some((t) => t.id === at)) return;
    if (!bDef?.terminals.some((t) => t.id === bt)) return;
    wires.push(makeWire(`auto_w_${idx++}`, a.id, at, b.id, bt, mm2, role, len));
  };

  const sources = nodes.filter((n) => ATS_CATALOG[n.type]?.category === 'sources');
  const atsNode = nodes.find((n) => ATS_CATALOG[n.type]?.category === 'ats');
  const rcdNode = nodes.find((n) => n.type === 'rccb_4p' || n.type === 'rccb_2p' || n.type === 'rcbo_1p');
  const vpNode = nodes.find((n) => n.type === 'voltage_protector');
  const mainBreaker = nodes.find(
    (n) => n.type === 'mccb_3p' || n.type === 'mcb_3p' || n.type === 'mcb_2p' || n.type === 'mcb_1p'
  );
  const peBar = nodes.find((n) => n.type === 'busbar_pe');
  const loads = nodes.filter((n) => ATS_CATALOG[n.type]?.category === 'loads');
  const meters = nodes.filter((n) => ATS_CATALOG[n.type]?.category === 'meters');

  const s1 = sources[0];
  const s2 = sources[1];

  if (atsNode) {
    if (s1) {
      add(s1, 'L1', atsNode, 'S1_L1', 10, 'L1', 4);
      add(s1, 'L2', atsNode, 'S1_L2', 10, 'L2', 4);
      add(s1, 'L3', atsNode, 'S1_L3', 10, 'L3', 4);
      add(s1, 'N', atsNode, 'S1_N', 10, 'N', 4);
      if (peBar) add(s1, 'PE', peBar, 'T1', 10, 'PE', 4);
    }
    if (s2) {
      add(s2, 'L1', atsNode, 'S2_L1', 10, 'L1', 4);
      add(s2, 'L2', atsNode, 'S2_L2', 10, 'L2', 4);
      add(s2, 'L3', atsNode, 'S2_L3', 10, 'L3', 4);
      add(s2, 'N', atsNode, 'S2_N', 10, 'N', 4);
      if (peBar) add(s2, 'PE', peBar, 'T2', 10, 'PE', 4);
    }
  }

  let feedNode: AtsNode | undefined = atsNode ?? s1;
  let feedPrefix = atsNode ? 'OUT_' : '';

  if (feedNode && vpNode && !rcdNode) {
    add(feedNode, `${feedPrefix}L1`, vpNode, 'IN_L1', 6, 'L1', 1.5);
    add(feedNode, `${feedPrefix}N`, vpNode, 'IN_N', 6, 'N', 1.5);
    feedNode = vpNode;
    feedPrefix = 'OUT_';
  }

  if (feedNode && rcdNode) {
    if (rcdNode.type === 'rccb_4p') {
      add(feedNode, `${feedPrefix}L1`, rcdNode, 'IN_L1', 10, 'L1', 2);
      add(feedNode, `${feedPrefix}L2`, rcdNode, 'IN_L2', 10, 'L2', 2);
      add(feedNode, `${feedPrefix}L3`, rcdNode, 'IN_L3', 10, 'L3', 2);
      add(feedNode, `${feedPrefix}N`, rcdNode, 'IN_N', 10, 'N', 2);
    } else {
      add(feedNode, `${feedPrefix}L1`, rcdNode, 'IN_L1', 6, 'L1', 2);
      add(feedNode, `${feedPrefix}N`, rcdNode, 'IN_N', 6, 'N', 2);
    }
    feedNode = rcdNode;
    feedPrefix = 'OUT_';
  } else if (feedNode && mainBreaker && mainBreaker.id !== feedNode.id) {
    if (mainBreaker.type === 'mcb_1p') {
      add(feedNode, `${feedPrefix}L1`, mainBreaker, 'IN', 6, 'L1', 2);
    } else if (mainBreaker.type === 'mcb_2p') {
      add(feedNode, `${feedPrefix}L1`, mainBreaker, 'IN_L1', 6, 'L1', 2);
      add(feedNode, `${feedPrefix}N`, mainBreaker, 'IN_N', 6, 'N', 2);
    } else {
      add(feedNode, `${feedPrefix}L1`, mainBreaker, 'IN_L1', 10, 'L1', 2);
      add(feedNode, `${feedPrefix}L2`, mainBreaker, 'IN_L2', 10, 'L2', 2);
      add(feedNode, `${feedPrefix}L3`, mainBreaker, 'IN_L3', 10, 'L3', 2);
    }
    feedNode = mainBreaker;
    feedPrefix = mainBreaker.type === 'mcb_1p' ? 'OUT' : 'OUT_';
  }

  if (feedNode) {
    for (const load of loads) {
      const lDef = ATS_CATALOG[load.type];
      const watts = load.powerWatts ?? lDef.defaultWatts ?? 1000;
      const mm2: AtsWireMm2 = watts >= 4500 ? 10 : watts >= 2200 ? 4 : watts >= 900 ? 2.5 : 1.5;
      if (lDef.isThreePhase || load.type === 'load_sub_panel') {
        add(feedNode, `${feedPrefix}L1`, load, 'L1', mm2, 'L1', 3);
        add(feedNode, `${feedPrefix}L2`, load, 'L2', mm2, 'L2', 3);
        add(feedNode, `${feedPrefix}L3`, load, 'L3', mm2, 'L3', 3);
        if (load.type === 'load_sub_panel') {
          const neutralSource = rcdNode ?? vpNode ?? atsNode ?? s1;
          const neutralTerm = rcdNode || vpNode || atsNode ? 'OUT_N' : 'N';
          if (neutralSource) add(neutralSource, neutralTerm, load, 'N', mm2, 'N', 3);
        }
      } else {
        const outLTerm = feedPrefix === 'OUT' ? 'OUT' : `${feedPrefix}L1`;
        add(feedNode, outLTerm, load, 'L', mm2, 'L1', 3);
        const neutralSource = rcdNode ?? vpNode ?? atsNode ?? s1;
        const neutralTerm = rcdNode || vpNode || atsNode ? 'OUT_N' : 'N';
        if (neutralSource) add(neutralSource, neutralTerm, load, 'N', mm2, 'N', 3);
      }
      if (peBar) {
        add(peBar, 'T3', load, 'PE', mm2 >= 6 ? 6 : 2.5, 'PE', 3);
      }
    }

    for (const meter of meters) {
      const lTerm = feedPrefix === 'OUT' ? 'OUT' : `${feedPrefix}L1`;
      if (meter.type === 'phase_monitor') {
        add(feedNode, lTerm, meter, 'L1', 1.5, 'L1', 1.5);
        add(feedNode, `${feedPrefix}L2`, meter, 'L2', 1.5, 'L2', 1.5);
        add(feedNode, `${feedPrefix}L3`, meter, 'L3', 1.5, 'L3', 1.5);
      } else {
        add(feedNode, lTerm, meter, 'L', 1.5, 'L1', 1.5);
      }
      const neutralSource = rcdNode ?? vpNode ?? atsNode ?? s1;
      const neutralTerm = rcdNode || vpNode || atsNode ? 'OUT_N' : 'N';
      if (neutralSource) add(neutralSource, neutralTerm, meter, 'N', 1.5, 'N', 1.5);
    }
  }

  return wires;
}

/**
 * Safely migrate legacy PanelSavedPayload ("لوحة التوزيع") into the new 3D orange-plate ATS format
 * without losing any saved breakers, ATS modules, ratings, or original data.
 */
export function migratePanelToAtsPayload(panel: PanelSavedPayload): AtsSavedPayload {
  const is3Ph =
    panel.boardKind === 'industrial_3p' ||
    panel.modules.some((m) => m.type.includes('4p') || m.type.includes('3p'));
  const hasAts =
    panel.boardKind === 'main_ats' || panel.modules.some((m) => m.type === 'ats_changeover');
  const hasRcd = panel.modules.some((m) => m.type.startsWith('rccb'));
  const hasPhaseRelay = panel.modules.some((m) => m.type === 'phase_relay');
  const hasMeter = panel.modules.some((m) => m.type === 'digital_meter');

  const mainMod = panel.modules.find((m) => m.type.startsWith('main_mcb'));
  const totalEstAmps = panel.modules.reduce((acc, m) => acc + (m.estimatedLoadAmps || 0), 0);
  const estWatts = Math.max(1200, Math.round(totalEstAmps * 220 * 0.85));

  const nodes: AtsNode[] = [
    {
      id: 'mig_grid',
      type: 'grid_source',
      label: 'دخول الوطنية',
      x: -1.0,
      y: 1.45,
      z: 0.08,
      ratedAmps: Math.max(63, mainMod?.ratedAmps ?? 63),
      voltage: 230,
    },
  ];

  if (hasAts) {
    nodes.push({
      id: 'mig_ats',
      type: is3Ph ? 'ats_4p_cb' : 'ats_2p_cb',
      label: 'ATS محوّل',
      x: 0,
      y: 0.65,
      z: 0.1,
      ratedAmps: Math.max(63, mainMod?.ratedAmps ?? 63),
      closed: true,
      interlockEnabled: true,
    });
  }

  if (hasRcd) {
    nodes.push({
      id: 'mig_rcd',
      type: is3Ph ? 'rccb_4p' : 'rccb_2p',
      label: 'إيرث ليكج RCCB',
      x: 0,
      y: -0.25,
      z: 0.1,
      ratedAmps: 63,
      sensitivityMa: 30,
      closed: true,
    });
  } else {
    nodes.push({
      id: 'mig_mcb',
      type: is3Ph ? 'mcb_3p' : 'mcb_1p',
      label: `رئيسي ${mainMod?.ratedAmps ?? 63}A`,
      x: 0,
      y: -0.25,
      z: 0.1,
      ratedAmps: mainMod?.ratedAmps ?? 63,
      closed: true,
    });
  }

  if (hasMeter) {
    nodes.push({ id: 'mig_volt', type: 'meter_volt', label: 'V', x: -1.05, y: -0.25, z: 0.1 });
  }
  if (hasPhaseRelay) {
    nodes.push({ id: 'mig_pm', type: 'phase_monitor', label: 'PM', x: 1.05, y: -0.25, z: 0.1 });
  }
  if (panel.hasEarthBar) {
    nodes.push({ id: 'mig_pe', type: 'busbar_pe', label: 'بار إيرث PE', x: 0, y: -0.95, z: 0.08 });
  }

  nodes.push({
    id: 'mig_sub',
    type: is3Ph ? 'load_motor_3ph' : 'load_sub_panel',
    label: panel.titleAr || 'خروج اللوحة',
    x: 0,
    y: -1.5,
    z: 0.08,
    powerWatts: estWatts,
    voltage: is3Ph ? 400 : 230,
  });

  const wires = buildSmartAutoWires(nodes);

  return {
    version: 2,
    titleAr: panel.titleAr || 'مشروع ATS منقول',
    panelWidthCm: is3Ph ? 70 : 60,
    panelHeightCm: is3Ph ? 80 : 70,
    showDinRails: false,
    showWiringDucts: false,
    nodes,
    wires,
    config: { ...DEFAULT_ATS_CONFIG, genOn: hasAts, solarOn: false },
    notesAr: `تم نقل ${panel.modules.length} قاطع من لوحة التوزيع القديمة بنجاح.`,
    migratedFromPanel: panel,
  };
}
