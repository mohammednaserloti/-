import type {
  AtsCategoryId,
  AtsElementDef,
  AtsElementType,
  AtsNode,
  AtsTerminalDef,
  AtsTerminalRole,
  AtsWireMm2,
} from '../types/ats';

export const ATS_CATEGORIES: { id: AtsCategoryId; labelAr: string }[] = [
  { id: 'sources', labelAr: 'الدخول' },
  { id: 'ats', labelAr: 'التحويل ATS' },
  { id: 'protection', labelAr: 'القواطع' },
  { id: 'control', labelAr: 'السيطرة' },
  { id: 'busbar', labelAr: 'البارات' },
  { id: 'accessories', labelAr: 'سكة وملحقات' },
  { id: 'meters', labelAr: 'القياس' },
];

export const ATS_PANEL_SIZE_PRESETS: { widthCm: number; heightCm: number; labelAr: string }[] = [
  { widthCm: 50, heightCm: 60, labelAr: '50 × 60 سم' },
  { widthCm: 60, heightCm: 70, labelAr: '60 × 70 سم' },
  { widthCm: 70, heightCm: 80, labelAr: '70 × 80 سم' },
  { widthCm: 80, heightCm: 100, labelAr: '80 × 100 سم' },
];

export const ATS_WIRE_SIZES: { mm2: AtsWireMm2; maxAmps: number; ohmPerM: number }[] = [
  { mm2: 1.5, maxAmps: 14, ohmPerM: 0.0121 },
  { mm2: 2.5, maxAmps: 21, ohmPerM: 0.00741 },
  { mm2: 4, maxAmps: 28, ohmPerM: 0.00461 },
  { mm2: 6, maxAmps: 36, ohmPerM: 0.00308 },
  { mm2: 10, maxAmps: 50, ohmPerM: 0.00183 },
  { mm2: 16, maxAmps: 68, ohmPerM: 0.00115 },
  { mm2: 25, maxAmps: 89, ohmPerM: 0.000727 },
];

export const ATS_ROLE_COLORS: Record<Exclude<AtsTerminalRole, 'any'>, string> = {
  L1: '#dc2626', // أحمر/بني
  L2: '#eab308', // أصفر
  L3: '#334155', // رمادي داكن / أزرق-رمادي
  N: '#0284c7', // أزرق نيوترال
  PE: '#16a34a', // أخضر-أصفر أرضي
  control: '#a855f7', // بنفسجي للتحكم
};

export function getWireMaxAmps(mm2: AtsWireMm2): number {
  return ATS_WIRE_SIZES.find((w) => w.mm2 === mm2)?.maxAmps ?? 21;
}

export function getWireOhmPerM(mm2: AtsWireMm2): number {
  return ATS_WIRE_SIZES.find((w) => w.mm2 === mm2)?.ohmPerM ?? 0.00741;
}

export function resolveWireRole(
  fromRole: AtsTerminalRole,
  toRole: AtsTerminalRole
): Exclude<AtsTerminalRole, 'any'> {
  if (fromRole !== 'any') return fromRole;
  if (toRole !== 'any') return toRole;
  return 'L1';
}

function rowTerminals(
  defs: { id: string; label: string; role: AtsTerminalRole; hintAr: string }[],
  width: number,
  ly: number,
  lz: number
): AtsTerminalDef[] {
  const n = defs.length;
  const span = Math.max(0.14, width * 0.78);
  return defs.map((d, i) => ({
    ...d,
    lx: n === 1 ? 0 : -span / 2 + (span * i) / (n - 1),
    ly,
    lz,
  }));
}

export const ATS_CATALOG: Record<AtsElementType, AtsElementDef> = {
  // ===== الدخول (نقاط التغذية داخل اللوحة — بدون مجسمات بيت أو مولدة) =====
  grid_source: {
    type: 'grid_source',
    category: 'sources',
    shortCode: 'IN-GRID',
    nameAr: 'مدخل وطنية (ترمينال)',
    enName: 'Grid Incoming Block',
    descriptionAr: 'مربط دخول كيبل الوطنية 3 فاز + نيوترال + أرضي داخل البورد',
    mountZone: 'source_side',
    width: 0.92,
    height: 0.42,
    depth: 0.24,
    colorHex: '#cbd5e1',
    accentHex: '#f59e0b',
    defaultVoltage: 230,
    defaultAmps: 100,
    isThreePhase: true,
    photoUrl: '/src/assets/images/grid_source_feeder_1798131238021.jpg',
    terminals: rowTerminals(
      [
        { id: 'L1', label: 'L1', role: 'L1', hintAr: 'حار الوطنية L1 (أحمر)' },
        { id: 'L2', label: 'L2', role: 'L2', hintAr: 'حار الوطنية L2 (أصفر)' },
        { id: 'L3', label: 'L3', role: 'L3', hintAr: 'حار الوطنية L3 (رمادي)' },
        { id: 'N', label: 'N', role: 'N', hintAr: 'نيوترال الوطنية (أزرق)' },
        { id: 'PE', label: 'PE', role: 'PE', hintAr: 'أرضي الوطنية (أخضر-أصفر)' },
      ],
      0.86,
      -0.2,
      0.14
    ),
    bomUnitAr: 'طقم',
  },
  solar_inverter: {
    type: 'solar_inverter',
    category: 'sources',
    shortCode: 'IN-SOL',
    nameAr: 'مدخل طاقة شمسية / عاكسة',
    enName: 'Inverter Feeder Terminal',
    descriptionAr: 'مدخل كيبل الانفرتر أو العاكسة المنزلية (حار + بارد + أرضي)',
    mountZone: 'source_side',
    width: 0.64,
    height: 0.42,
    depth: 0.22,
    colorHex: '#cbd5e1',
    accentHex: '#0284c7',
    defaultVoltage: 230,
    defaultAmps: 40,
    isThreePhase: false,
    photoUrl: '/src/assets/images/solar_inverter_source_1798131237372.jpg',
    terminals: rowTerminals(
      [
        { id: 'L1', label: 'L', role: 'L1', hintAr: 'حار العاكسة' },
        { id: 'N', label: 'N', role: 'N', hintAr: 'نيوترال العاكسة' },
        { id: 'PE', label: 'PE', role: 'PE', hintAr: 'أرضي العاكسة' },
      ],
      0.52,
      -0.2,
      0.13
    ),
    bomUnitAr: 'طقم',
  },

  // ===== ATS / أجهزة التحويل =====
  ats_home_iq: {
    type: 'ats_home_iq',
    category: 'ats',
    shortCode: 'ATS-IQ',
    nameAr: 'جهاز التحويل المنزلي (4 خطوط)',
    enName: 'Home 4-Line ATS',
    descriptionAr: 'جهاز تحويل منزلي عراقي بشاشة فولتية (وطنية / مولد خارجي / منزل / عاكسة)',
    mountZone: 'din_panel',
    width: 0.72,
    height: 0.86,
    depth: 0.28,
    colorHex: '#e2e8f0',
    accentHex: '#ef4444',
    defaultAmps: 63,
    defaultPoles: 2,
    isThreePhase: false,
    photoUrl: '/assets/panel-parts-360/ats_100a/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'S1_L1', label: 'L1', role: 'L1', hintAr: 'دخول الوطنية' },
          { id: 'S1_N', label: 'N1', role: 'N', hintAr: 'بارد الوطنية' },
          { id: 'S2_L1', label: 'L2', role: 'L1', hintAr: 'دخول المولدة الخارجية' },
          { id: 'S2_N', label: 'N2', role: 'N', hintAr: 'بارد المولدة' },
        ],
        0.64,
        0.41,
        0.16
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'OUT', role: 'L1', hintAr: 'خروج الحار للبيت' },
          { id: 'OUT_N', label: 'N', role: 'N', hintAr: 'خروج البارد للبيت' },
        ],
        0.44,
        -0.41,
        0.16
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  ats_home_elec: {
    type: 'ats_home_elec',
    category: 'ats',
    shortCode: 'ATS-E4',
    nameAr: 'تحويل إلكتروني (3 مصادر)',
    enName: 'Electronic 3-Line Changeover',
    descriptionAr: 'جهاز تحويل منزلي إلكتروني بشاشة رقمية يشبه مقياس الجهد: بارد وحار 1 وحار 2 وحار 3 وخروج منزل مع أولوية تتابعية (L1 ثم L2 ثم L3)',
    mountZone: 'din_panel',
    width: 0.78,
    height: 0.84,
    depth: 0.28,
    colorHex: '#f1f5f9',
    accentHex: '#0ea5e9',
    defaultAmps: 63,
    defaultVoltage: 230,
    isThreePhase: false,
    photoUrl: '/assets/panel-parts-360/voltage_protector/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_N', label: 'N', role: 'N', hintAr: 'بارد مشترك (N)' },
          { id: 'S1_L1', label: 'L1', role: 'L1', hintAr: 'حار 1 (الأولوية الأولى)' },
          { id: 'S2_L1', label: 'L2', role: 'L2', hintAr: 'حار 2 (الأولوية الثانية)' },
          { id: 'S3_L1', label: 'L3', role: 'L3', hintAr: 'حار 3 (الأولوية الثالثة)' },
        ],
        0.64,
        0.39,
        0.16
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'OUT', role: 'L1', hintAr: 'خروج حار المنزل' },
          { id: 'OUT_N', label: 'N-O', role: 'N', hintAr: 'خروج بارد المنزل' },
        ],
        0.4,
        -0.39,
        0.16
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  changeover_manual: {
    type: 'changeover_manual',
    category: 'ats',
    shortCode: 'CH-SW',
    nameAr: 'جهاز تحويل يدوي / دوّار',
    enName: 'Changeover Switch',
    descriptionAr: 'مفتاح تحويل دوّار بين مصدرين (I-0-II) يركب على السكة أو الصاج',
    mountZone: 'din_panel',
    width: 0.78,
    height: 0.72,
    depth: 0.28,
    colorHex: '#e2e8f0',
    accentHex: '#dc2626',
    defaultAmps: 63,
    defaultPoles: 4,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts-360/changeover_manual/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'S1_L1', label: '1', role: 'L1', hintAr: 'مصدر 1 طور L1' },
          { id: 'S1_L2', label: '3', role: 'L2', hintAr: 'مصدر 1 طور L2' },
          { id: 'S1_L3', label: '5', role: 'L3', hintAr: 'مصدر 1 طور L3' },
          { id: 'S2_L1', label: '2', role: 'L1', hintAr: 'مصدر 2 طور L1' },
        ],
        0.68,
        0.34,
        0.16
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'O1', role: 'L1', hintAr: 'خروج L1' },
          { id: 'OUT_L2', label: 'O2', role: 'L2', hintAr: 'خروج L2' },
          { id: 'OUT_L3', label: 'O3', role: 'L3', hintAr: 'خروج L3' },
        ],
        0.58,
        -0.34,
        0.16
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  ats_2p_cb: {
    type: 'ats_2p_cb',
    category: 'ats',
    shortCode: 'ATS 2P',
    nameAr: 'ATS قطبين (CB)',
    enName: 'CB-Class ATS 2P',
    descriptionAr: 'مفتاح تحويل أوتوماتيكي جاهز قطبين (مصدرين + خروج واحد)',
    mountZone: 'din_panel',
    width: 0.94,
    height: 0.72,
    depth: 0.28,
    colorHex: '#334155',
    accentHex: '#0ea5e9',
    defaultAmps: 63,
    defaultPoles: 2,
    isThreePhase: false,
    photoUrl: '/assets/panel-parts-360/ats_100a/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'S1_L1', label: 'S1-L', role: 'L1', hintAr: 'دخول حار المصدر 1' },
          { id: 'S1_N', label: 'S1-N', role: 'N', hintAr: 'دخول نيوترال المصدر 1' },
          { id: 'S2_L1', label: 'S2-L', role: 'L1', hintAr: 'دخول حار المصدر 2' },
          { id: 'S2_N', label: 'S2-N', role: 'N', hintAr: 'دخول نيوترال المصدر 2' },
        ],
        0.84,
        0.34,
        0.16
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'L', role: 'L1', hintAr: 'خروج الحار' },
          { id: 'OUT_N', label: 'N', role: 'N', hintAr: 'خروج البارد' },
        ],
        0.56,
        -0.34,
        0.16
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  ats_3p_cb: {
    type: 'ats_3p_cb',
    category: 'ats',
    shortCode: 'ATS 3P',
    nameAr: 'ATS ثلاث أقطاب (CB)',
    enName: 'CB-Class ATS 3P',
    descriptionAr: 'مفتاح تحويل جاهز 3 فازات مع تعشيق ميكانيكي داخلي',
    mountZone: 'din_panel',
    width: 1.15,
    height: 0.74,
    depth: 0.28,
    colorHex: '#334155',
    accentHex: '#0284c7',
    defaultAmps: 63,
    defaultPoles: 3,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts-360/ats_100a/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'S1_L1', label: 'S1-1', role: 'L1', hintAr: 'مصدر 1 طور L1' },
          { id: 'S1_L2', label: 'S1-2', role: 'L2', hintAr: 'مصدر 1 طور L2' },
          { id: 'S1_L3', label: 'S1-3', role: 'L3', hintAr: 'مصدر 1 طور L3' },
          { id: 'S2_L1', label: 'S2-1', role: 'L1', hintAr: 'مصدر 2 طور L1' },
          { id: 'S2_L2', label: 'S2-2', role: 'L2', hintAr: 'مصدر 2 طور L2' },
          { id: 'S2_L3', label: 'S2-3', role: 'L3', hintAr: 'مصدر 2 طور L3' },
        ],
        1.06,
        0.35,
        0.16
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'O-1', role: 'L1', hintAr: 'خروج L1' },
          { id: 'OUT_L2', label: 'O-2', role: 'L2', hintAr: 'خروج L2' },
          { id: 'OUT_L3', label: 'O-3', role: 'L3', hintAr: 'خروج L3' },
        ],
        0.74,
        -0.35,
        0.16
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  ats_4p_cb: {
    type: 'ats_4p_cb',
    category: 'ats',
    shortCode: 'ATS 4P',
    nameAr: 'ATS أربع أقطاب (CB)',
    enName: 'CB-Class ATS 4P',
    descriptionAr: 'تحويل أوتوماتيكي جاهز 3 فازات + نيوترال (الأكثر أماناً)',
    mountZone: 'din_panel',
    width: 1.32,
    height: 0.78,
    depth: 0.3,
    colorHex: '#1e293b',
    accentHex: '#38bdf8',
    defaultAmps: 100,
    defaultPoles: 4,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts-360/ats_100a/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'S1_L1', label: 'S1-1', role: 'L1', hintAr: 'مصدر 1 طور L1' },
          { id: 'S1_L2', label: 'S1-2', role: 'L2', hintAr: 'مصدر 1 طور L2' },
          { id: 'S1_L3', label: 'S1-3', role: 'L3', hintAr: 'مصدر 1 طور L3' },
          { id: 'S1_N', label: 'S1-N', role: 'N', hintAr: 'مصدر 1 نيوترال' },
          { id: 'S2_L1', label: 'S2-1', role: 'L1', hintAr: 'مصدر 2 طور L1' },
          { id: 'S2_L2', label: 'S2-2', role: 'L2', hintAr: 'مصدر 2 طور L2' },
          { id: 'S2_L3', label: 'S2-3', role: 'L3', hintAr: 'مصدر 2 طور L3' },
          { id: 'S2_N', label: 'S2-N', role: 'N', hintAr: 'مصدر 2 نيوترال' },
        ],
        1.24,
        0.37,
        0.17
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'O-1', role: 'L1', hintAr: 'خروج L1' },
          { id: 'OUT_L2', label: 'O-2', role: 'L2', hintAr: 'خروج L2' },
          { id: 'OUT_L3', label: 'O-3', role: 'L3', hintAr: 'خروج L3' },
          { id: 'OUT_N', label: 'O-N', role: 'N', hintAr: 'خروج نيوترال' },
        ],
        0.88,
        -0.37,
        0.17
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  ats_3p_contactor: {
    type: 'ats_3p_contactor',
    category: 'ats',
    shortCode: 'KM-ATS 3P',
    nameAr: 'ATS كونتاكتورات 3P',
    enName: 'Contactor ATS 3P + Interlock',
    descriptionAr: 'كونتاكتورين مع تعشيق ميكانيكي وكهربائي 3 أقطاب',
    mountZone: 'din_panel',
    width: 1.22,
    height: 0.76,
    depth: 0.3,
    colorHex: '#cbd5e1',
    accentHex: '#6366f1',
    defaultAmps: 63,
    defaultPoles: 3,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts-360/contactor/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'S1_L1', label: 'K1-1', role: 'L1', hintAr: 'دخول K1 L1' },
          { id: 'S1_L2', label: 'K1-2', role: 'L2', hintAr: 'دخول K1 L2' },
          { id: 'S1_L3', label: 'K1-3', role: 'L3', hintAr: 'دخول K1 L3' },
          { id: 'S2_L1', label: 'K2-1', role: 'L1', hintAr: 'دخول K2 L1' },
          { id: 'S2_L2', label: 'K2-2', role: 'L2', hintAr: 'دخول K2 L2' },
          { id: 'S2_L3', label: 'K2-3', role: 'L3', hintAr: 'دخول K2 L3' },
        ],
        1.14,
        0.36,
        0.17
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'O-1', role: 'L1', hintAr: 'خروج مشترك L1' },
          { id: 'OUT_L2', label: 'O-2', role: 'L2', hintAr: 'خروج مشترك L2' },
          { id: 'OUT_L3', label: 'O-3', role: 'L3', hintAr: 'خروج مشترك L3' },
          { id: 'A1', label: 'A1', role: 'control', hintAr: 'إشارة تحكم K1/K2' },
        ],
        0.92,
        -0.36,
        0.17
      ),
    ],
    bomUnitAr: 'طقم',
  },
  ats_4p_contactor: {
    type: 'ats_4p_contactor',
    category: 'ats',
    shortCode: 'KM-ATS 4P',
    nameAr: 'ATS كونتاكتورات 4P',
    enName: 'Contactor ATS 4P + Interlock',
    descriptionAr: 'كونتاكتورين 4 أقطاب مع Interlock ميكانيكي لعزل النيوترال',
    mountZone: 'din_panel',
    width: 1.38,
    height: 0.78,
    depth: 0.3,
    colorHex: '#cbd5e1',
    accentHex: '#818cf8',
    defaultAmps: 100,
    defaultPoles: 4,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts-360/contactor/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'S1_L1', label: 'K1-1', role: 'L1', hintAr: 'K1 L1' },
          { id: 'S1_L2', label: 'K1-2', role: 'L2', hintAr: 'K1 L2' },
          { id: 'S1_L3', label: 'K1-3', role: 'L3', hintAr: 'K1 L3' },
          { id: 'S1_N', label: 'K1-N', role: 'N', hintAr: 'K1 N' },
          { id: 'S2_L1', label: 'K2-1', role: 'L1', hintAr: 'K2 L1' },
          { id: 'S2_L2', label: 'K2-2', role: 'L2', hintAr: 'K2 L2' },
          { id: 'S2_L3', label: 'K2-3', role: 'L3', hintAr: 'K2 L3' },
          { id: 'S2_N', label: 'K2-N', role: 'N', hintAr: 'K2 N' },
        ],
        1.3,
        0.37,
        0.17
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'O-1', role: 'L1', hintAr: 'خروج L1' },
          { id: 'OUT_L2', label: 'O-2', role: 'L2', hintAr: 'خروج L2' },
          { id: 'OUT_L3', label: 'O-3', role: 'L3', hintAr: 'خروج L3' },
          { id: 'OUT_N', label: 'O-N', role: 'N', hintAr: 'خروج N' },
          { id: 'A1', label: 'A1', role: 'control', hintAr: 'تحكم A1' },
        ],
        1.0,
        -0.37,
        0.17
      ),
    ],
    bomUnitAr: 'طقم',
  },

  // ===== القواطع والحماية =====
  mcb_1p: {
    type: 'mcb_1p',
    category: 'protection',
    shortCode: 'MCB 1P',
    nameAr: 'جوزة أحادية (MCB 1P)',
    enName: 'Single-Pole MCB',
    descriptionAr: 'قاطع فرعي أحادي لحماية الخط الواحد من الحمل الزائد والقصر',
    mountZone: 'din_panel',
    width: 0.28,
    height: 0.64,
    depth: 0.24,
    colorHex: '#e2e8f0',
    accentHex: '#2563eb',
    defaultAmps: 20,
    defaultPoles: 1,
    photoUrl: '/assets/panel-parts-360/mcb_1p/front.png',
    terminals: [
      { id: 'IN', label: '1', role: 'L1', lx: 0, ly: 0.3, lz: 0.14, hintAr: 'دخول الخط (أعلى)' },
      { id: 'OUT', label: '2', role: 'L1', lx: 0, ly: -0.3, lz: 0.14, hintAr: 'خروج للحمل (أسفل)' },
    ],
    bomUnitAr: 'قطعة',
  },
  mcb_2p: {
    type: 'mcb_2p',
    category: 'protection',
    shortCode: 'MCB 2P',
    nameAr: 'جوزة ثنائية (MCB 2P)',
    enName: 'Double-Pole MCB',
    descriptionAr: 'قاطع ثنائي يفصل الحار والبارد سويةً للسخانات والسبالت',
    mountZone: 'din_panel',
    width: 0.44,
    height: 0.64,
    depth: 0.24,
    colorHex: '#e2e8f0',
    accentHex: '#2563eb',
    defaultAmps: 32,
    defaultPoles: 2,
    photoUrl: '/assets/panel-parts-360/mcb_2p/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L1', label: 'L', role: 'L1', hintAr: 'دخول الحار' },
          { id: 'IN_N', label: 'N', role: 'N', hintAr: 'دخول البارد' },
        ],
        0.34,
        0.3,
        0.14
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'L', role: 'L1', hintAr: 'خروج الحار' },
          { id: 'OUT_N', label: 'N', role: 'N', hintAr: 'خروج البارد' },
        ],
        0.34,
        -0.3,
        0.14
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  mcb_3p: {
    type: 'mcb_3p',
    category: 'protection',
    shortCode: 'MCB 3P',
    nameAr: 'جوزة ثلاثية (MCB 3P)',
    enName: 'Triple-Pole MCB',
    descriptionAr: 'قاطع ثلاثي الأطوار للأحمال والمحركات 3 فاز',
    mountZone: 'din_panel',
    width: 0.64,
    height: 0.64,
    depth: 0.24,
    colorHex: '#e2e8f0',
    accentHex: '#2563eb',
    defaultAmps: 32,
    defaultPoles: 3,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts-360/mcb_2p/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L1', label: '1', role: 'L1', hintAr: 'دخول L1' },
          { id: 'IN_L2', label: '3', role: 'L2', hintAr: 'دخول L2' },
          { id: 'IN_L3', label: '5', role: 'L3', hintAr: 'دخول L3' },
        ],
        0.54,
        0.3,
        0.14
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: '2', role: 'L1', hintAr: 'خروج L1' },
          { id: 'OUT_L2', label: '4', role: 'L2', hintAr: 'خروج L2' },
          { id: 'OUT_L3', label: '6', role: 'L3', hintAr: 'خروج L3' },
        ],
        0.54,
        -0.3,
        0.14
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  mccb_3p: {
    type: 'mccb_3p',
    category: 'protection',
    shortCode: 'MCCB',
    nameAr: 'قاطع رئيسي (MCCB)',
    enName: 'Main Circuit Breaker MCCB',
    descriptionAr: 'قاطع قولب صناعي رئيسي للدخول يتحمل التيارات العالية',
    mountZone: 'din_panel',
    width: 0.84,
    height: 0.9,
    depth: 0.34,
    colorHex: '#475569',
    accentHex: '#dc2626',
    defaultAmps: 100,
    defaultPoles: 3,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts-360/mccb_3p/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L1', label: 'L1', role: 'L1', hintAr: 'دخول L1' },
          { id: 'IN_L2', label: 'L2', role: 'L2', hintAr: 'دخول L2' },
          { id: 'IN_L3', label: 'L3', role: 'L3', hintAr: 'دخول L3' },
        ],
        0.68,
        0.43,
        0.18
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'T1', role: 'L1', hintAr: 'خروج T1' },
          { id: 'OUT_L2', label: 'T2', role: 'L2', hintAr: 'خروج T2' },
          { id: 'OUT_L3', label: 'T3', role: 'L3', hintAr: 'خروج T3' },
        ],
        0.68,
        -0.43,
        0.18
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  rccb_2p: {
    type: 'rccb_2p',
    category: 'protection',
    shortCode: 'RCCB 2P',
    nameAr: 'إيرث ليكج (RCD/ELCB 2P)',
    enName: 'RCCB 2P 30mA',
    descriptionAr: 'حماية من الصعق والتسرب الأرضي (30mA)',
    mountZone: 'din_panel',
    width: 0.48,
    height: 0.66,
    depth: 0.25,
    colorHex: '#e2e8f0',
    accentHex: '#0284c7',
    defaultAmps: 40,
    defaultPoles: 2,
    photoUrl: '/assets/panel-parts-360/rccb_2p/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L1', label: 'L', role: 'L1', hintAr: 'دخول الحار' },
          { id: 'IN_N', label: 'N', role: 'N', hintAr: 'دخول النيوترال' },
        ],
        0.4,
        0.31,
        0.14
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'L', role: 'L1', hintAr: 'خروج الحار' },
          { id: 'OUT_N', label: 'N', role: 'N', hintAr: 'خروج النيوترال' },
        ],
        0.4,
        -0.31,
        0.14
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  rccb_4p: {
    type: 'rccb_4p',
    category: 'protection',
    shortCode: 'RCCB 4P',
    nameAr: 'إيرث ليكج رباعي (RCCB 4P)',
    enName: 'RCCB 4P 30mA',
    descriptionAr: 'قاطع تفاضلي رباعي لحماية اللوحة الثلاثية من الصعق',
    mountZone: 'din_panel',
    width: 0.86,
    height: 0.66,
    depth: 0.25,
    colorHex: '#e2e8f0',
    accentHex: '#0369a1',
    defaultAmps: 63,
    defaultPoles: 4,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts-360/rccb_2p/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L1', label: 'L1', role: 'L1', hintAr: 'دخول L1' },
          { id: 'IN_L2', label: 'L2', role: 'L2', hintAr: 'دخول L2' },
          { id: 'IN_L3', label: 'L3', role: 'L3', hintAr: 'دخول L3' },
          { id: 'IN_N', label: 'N', role: 'N', hintAr: 'دخول N' },
        ],
        0.78,
        0.31,
        0.14
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'T1', role: 'L1', hintAr: 'خروج L1' },
          { id: 'OUT_L2', label: 'T2', role: 'L2', hintAr: 'خروج L2' },
          { id: 'OUT_L3', label: 'T3', role: 'L3', hintAr: 'خروج L3' },
          { id: 'OUT_N', label: 'N', role: 'N', hintAr: 'خروج N' },
        ],
        0.78,
        -0.31,
        0.14
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  rcbo_1p: {
    type: 'rcbo_1p',
    category: 'protection',
    shortCode: 'RCBO',
    nameAr: 'قاطع تفاضلي RCBO',
    enName: 'RCBO 30mA',
    descriptionAr: 'حماية مزدوجة: تسرب أرضي + حمل زائد وقصر بقطعة وحدة',
    mountZone: 'din_panel',
    width: 0.44,
    height: 0.66,
    depth: 0.25,
    colorHex: '#f1f5f9',
    accentHex: '#0ea5e9',
    defaultAmps: 25,
    defaultPoles: 2,
    photoUrl: '/assets/panel-parts-360/rccb_2p/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L1', label: 'L', role: 'L1', hintAr: 'دخول L' },
          { id: 'IN_N', label: 'N', role: 'N', hintAr: 'دخول N' },
        ],
        0.36,
        0.31,
        0.14
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'L', role: 'L1', hintAr: 'خروج L' },
          { id: 'OUT_N', label: 'N', role: 'N', hintAr: 'خروج N' },
        ],
        0.36,
        -0.31,
        0.14
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  voltage_protector: {
    type: 'voltage_protector',
    category: 'protection',
    shortCode: 'VP',
    nameAr: 'جهاز حماية الفولتية',
    enName: 'Digital Voltage Protector',
    descriptionAr: 'يفصل عند ارتفاع أو هبوط الفولت مع تأخير زمني عند العودة',
    mountZone: 'din_panel',
    width: 0.56,
    height: 0.66,
    depth: 0.24,
    colorHex: '#e2e8f0',
    accentHex: '#10b981',
    defaultAmps: 63,
    defaultPoles: 2,
    photoUrl: '/assets/panel-parts-360/voltage_protector/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L1', label: 'L', role: 'L1', hintAr: 'دخول حار' },
          { id: 'IN_N', label: 'N', role: 'N', hintAr: 'دخول بارد' },
        ],
        0.44,
        0.31,
        0.14
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'L', role: 'L1', hintAr: 'خروج محمي L' },
          { id: 'OUT_N', label: 'N', role: 'N', hintAr: 'خروج محمي N' },
        ],
        0.44,
        -0.31,
        0.14
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  fuse_holder: {
    type: 'fuse_holder',
    category: 'protection',
    shortCode: 'FH',
    nameAr: 'حامل فيوز على السكة',
    enName: 'DIN Fuse Holder',
    descriptionAr: 'حامل فيوز سيراميك لحماية دوائر السيطرة والقياس',
    mountZone: 'din_panel',
    width: 0.52,
    height: 0.38,
    depth: 0.22,
    colorHex: '#e2e8f0',
    accentHex: '#f59e0b',
    defaultAmps: 10,
    photoUrl: '/assets/panel-parts-360/fuse_holder/front.png',
    terminals: [
      { id: 'IN', label: '1', role: 'control', lx: -0.22, ly: 0, lz: 0.13, hintAr: 'دخول الفيوز' },
      { id: 'OUT', label: '2', role: 'control', lx: 0.22, ly: 0, lz: 0.13, hintAr: 'خروج الفيوز' },
    ],
    bomUnitAr: 'قطعة',
  },
  spd_2p: {
    type: 'spd_2p',
    category: 'protection',
    shortCode: 'SPD',
    nameAr: 'مانع صواعق وارتفاع جهد (SPD 2P)',
    enName: 'Surge Protective Device 2P',
    descriptionAr: 'يحمي اللوحة والأجهزة من الصواعق والارتفاع اللحظي العالي للفولتية',
    mountZone: 'din_panel',
    width: 0.44,
    height: 0.72,
    depth: 0.26,
    colorHex: '#f1f5f9',
    accentHex: '#ea580c',
    defaultVoltage: 275,
    defaultPoles: 2,
    photoUrl: '/assets/panel-parts-360/spd_2p/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L', label: 'L', role: 'L1', hintAr: 'توصيل الحار' },
          { id: 'IN_N', label: 'N', role: 'N', hintAr: 'توصيل البارد' },
        ],
        0.28,
        0.34,
        0.15
      ),
      { id: 'PE', label: 'PE', role: 'PE', lx: 0, ly: -0.34, lz: 0.15, hintAr: 'ربط مباشر مع الإيرث' },
    ],
    bomUnitAr: 'قطعة',
  },

  // ===== التحكم والسيطرة =====
  contactor: {
    type: 'contactor',
    category: 'control',
    shortCode: 'KM',
    nameAr: 'كونتاكتور (Contactor)',
    enName: 'AC Contactor',
    descriptionAr: 'مفتاح تلامس كهربائي مع ملف A1/A2 ونقاط قوى L1/L2/L3',
    mountZone: 'din_panel',
    width: 0.7,
    height: 0.7,
    depth: 0.3,
    colorHex: '#e2e8f0',
    accentHex: '#f97316',
    defaultAmps: 40,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts-360/contactor/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L1', label: '1', role: 'L1', hintAr: 'قوى دخول L1' },
          { id: 'IN_L2', label: '3', role: 'L2', hintAr: 'قوى دخول L2' },
          { id: 'IN_L3', label: '5', role: 'L3', hintAr: 'قوى دخول L3' },
          { id: 'NO_13', label: '13', role: 'control', hintAr: 'مساعد مفتوح NO 13' },
          { id: 'A1', label: 'A1', role: 'control', hintAr: 'تغذية الملف A1 (حار)' },
        ],
        0.6,
        0.32,
        0.16
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: '2', role: 'L1', hintAr: 'قوى خروج T1' },
          { id: 'OUT_L2', label: '4', role: 'L2', hintAr: 'قوى خروج T2' },
          { id: 'OUT_L3', label: '6', role: 'L3', hintAr: 'قوى خروج T3' },
          { id: 'NO_14', label: '14', role: 'control', hintAr: 'مساعد مفتوح NO 14' },
          { id: 'A2', label: 'A2', role: 'N', hintAr: 'تغذية الملف A2 (بارد)' },
        ],
        0.6,
        -0.32,
        0.16
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  relay: {
    type: 'relay',
    category: 'control',
    shortCode: 'RY',
    nameAr: 'ريلي وسيط (Relay)',
    enName: 'Auxiliary Relay',
    descriptionAr: 'مرحل تحكم رأسي (قاعدة بلاستيك على البليتة وجسم زجاجي للخارج) بـ 5 أو 8 أو 11 رجل: A1/A2 للملف + مجموعات COM/NO/NC',
    mountZone: 'din_panel',
    width: 0.42,
    height: 0.56,
    depth: 0.36,
    colorHex: '#e2e8f0',
    accentHex: '#8b5cf6',
    defaultAmps: 10,
    photoUrl: '/assets/panel-parts/relay_aux.png',
    terminals: [
      { id: 'A1', label: 'A1', role: 'control', lx: -0.11, ly: -0.24, lz: 0.04, hintAr: 'ملف الريلي A1 (حار)' },
      { id: 'A2', label: 'A2', role: 'N', lx: 0.11, ly: -0.24, lz: 0.04, hintAr: 'ملف الريلي A2 (بارد)' },
      { id: 'COM1', label: 'C1', role: 'control', lx: -0.13, ly: 0.24, lz: 0.04, hintAr: 'مشترك المجموعة 1 (COM1)' },
      { id: 'NO1', label: 'NO1', role: 'control', lx: 0, ly: 0.24, lz: 0.04, hintAr: 'نقطة مفتوحة المجموعة 1 (NO1)' },
      { id: 'NC1', label: 'NC1', role: 'control', lx: 0.13, ly: 0.24, lz: 0.04, hintAr: 'نقطة مغلقة المجموعة 1 (NC1)' },
    ],
    bomUnitAr: 'قطعة',
  },
  overload_relay: {
    type: 'overload_relay',
    category: 'control',
    shortCode: 'OL',
    nameAr: 'أوفرلود حراري',
    enName: 'Thermal Overload Relay',
    descriptionAr: 'حماية المحركات من ارتفاع التيار والتسخين الزائد',
    mountZone: 'din_panel',
    width: 0.52,
    height: 0.54,
    depth: 0.26,
    colorHex: '#334155',
    accentHex: '#f59e0b',
    defaultAmps: 25,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts/overload_relay.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L1', label: '1', role: 'L1', hintAr: 'دخول L1' },
          { id: 'IN_L2', label: '3', role: 'L2', hintAr: 'دخول L2' },
          { id: 'IN_L3', label: '5', role: 'L3', hintAr: 'دخول L3' },
        ],
        0.44,
        0.25,
        0.15
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: '2', role: 'L1', hintAr: 'خروج T1' },
          { id: 'OUT_L2', label: '4', role: 'L2', hintAr: 'خروج T2' },
          { id: 'OUT_L3', label: '6', role: 'L3', hintAr: 'خروج T3' },
        ],
        0.44,
        -0.25,
        0.15
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  delay_timer: {
    type: 'delay_timer',
    category: 'control',
    shortCode: 'KT',
    nameAr: 'مؤقت زمني (Timer)',
    enName: 'Time Delay Relay',
    descriptionAr: 'مؤقت لتأخير التحويل واستقرار المولدة أو الوطنية',
    mountZone: 'din_panel',
    width: 0.42,
    height: 0.58,
    depth: 0.24,
    colorHex: '#e2e8f0',
    accentHex: '#fbbf24',
    defaultAmps: 10,
    photoUrl: '/assets/panel-parts-360/delay_timer/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'A1', label: 'A1', role: 'control', hintAr: 'تغذية المؤقت' },
          { id: '15', label: '15', role: 'control', hintAr: 'مشترك' },
        ],
        0.34,
        0.27,
        0.14
      ),
      ...rowTerminals(
        [
          { id: 'A2', label: 'A2', role: 'N', hintAr: 'بارد المؤقت' },
          { id: '18', label: '18', role: 'control', hintAr: 'خروج بعد التأخير' },
        ],
        0.34,
        -0.27,
        0.14
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  control_transformer: {
    type: 'control_transformer',
    category: 'control',
    shortCode: 'TR',
    nameAr: 'محولة سيطرة',
    enName: 'Control Transformer',
    descriptionAr: 'خفض جهد دائرة السيطرة لعزل وحماية ملفات الكونتاكتورات',
    mountZone: 'din_panel',
    width: 0.62,
    height: 0.6,
    depth: 0.3,
    colorHex: '#d97706',
    accentHex: '#fbbf24',
    defaultAmps: 5,
    photoUrl: '/assets/panel-parts/control_transformer.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'IN_L1', label: 'P1', role: 'L1', hintAr: 'ابتدائي L' },
          { id: 'IN_N', label: 'P2', role: 'N', hintAr: 'ابتدائي N' },
        ],
        0.46,
        0.28,
        0.16
      ),
      ...rowTerminals(
        [
          { id: 'OUT_1', label: 'S1', role: 'control', hintAr: 'ثانوي +/L' },
          { id: 'OUT_2', label: 'S2', role: 'N', hintAr: 'ثانوي -/N' },
        ],
        0.46,
        -0.28,
        0.16
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  selector_switch: {
    type: 'selector_switch',
    category: 'control',
    shortCode: 'SA',
    nameAr: 'مفتاح اختيار (Auto/Man)',
    enName: 'Selector Switch',
    descriptionAr: 'التبديل بين التشغيل اليدوي والإطفاء والأوتوماتيكي',
    mountZone: 'din_panel',
    width: 0.52,
    height: 0.48,
    depth: 0.22,
    colorHex: '#e2e8f0',
    accentHex: '#0f172a',
    photoUrl: '/assets/panel-parts-360/changeover_manual/front.png',
    terminals: [
      { id: 'MAN', label: 'MAN', role: 'control', lx: -0.15, ly: 0.21, lz: 0.13, hintAr: 'خروج الوضع اليدوي (MAN)' },
      { id: 'AUTO', label: 'AUTO', role: 'control', lx: 0.15, ly: 0.21, lz: 0.13, hintAr: 'خروج الوضع الأوتوماتيك (AUTO)' },
      { id: 'COM', label: 'COM', role: 'control', lx: 0, ly: -0.21, lz: 0.13, hintAr: 'المدخل المشترك (COM)' },
    ],
    bomUnitAr: 'قطعة',
  },
  pilot_lamps: {
    type: 'pilot_lamps',
    category: 'control',
    shortCode: 'PL',
    nameAr: 'مصباح بيان (سنغل فيز)',
    enName: 'Single-Phase Pilot Lamp',
    descriptionAr: 'مصباح إشارة سنغل فيز (حار L وبارد N) يشتغل فقط عند وصول الكهرباء وينطفئ عند قطعها',
    mountZone: 'din_panel',
    width: 0.34,
    height: 0.34,
    depth: 0.22,
    colorHex: '#1e293b',
    accentHex: '#22c55e',
    defaultVoltage: 230,
    isThreePhase: false,
    photoUrl: '/assets/panel-parts-360/pilot_lamp/front.png',
    terminals: [
      { id: 'L1', label: 'L', role: 'L1', lx: -0.09, ly: -0.15, lz: 0.11, hintAr: 'حار المصباح (L)' },
      { id: 'N', label: 'N', role: 'N', lx: 0.09, ly: -0.15, lz: 0.11, hintAr: 'بارد المصباح (N)' },
    ],
    bomUnitAr: 'قطعة',
  },

  // ===== القضبان (Busbars) =====
  busbar_l1: {
    type: 'busbar_l1',
    category: 'busbar',
    shortCode: 'BB-L1',
    nameAr: 'قضيب طور L1 (أحمر)',
    enName: 'Busbar L1',
    descriptionAr: 'قضيب نحاسي أحمر لتوزيع الطور الأول',
    mountZone: 'busbar_zone',
    width: 1.25,
    height: 0.18,
    depth: 0.12,
    colorHex: '#dc2626',
    accentHex: '#fca5a5',
    defaultAmps: 125,
    photoUrl: '/assets/panel-parts-360/busbar_comb/front.png',
    terminals: rowTerminals(
      [
        { id: 'T1', label: '1', role: 'L1', hintAr: 'دخل L1' },
        { id: 'T2', label: '2', role: 'L1', hintAr: 'مخرج 2' },
        { id: 'T3', label: '3', role: 'L1', hintAr: 'مخرج 3' },
        { id: 'T4', label: '4', role: 'L1', hintAr: 'مخرج 4' },
      ],
      1.1,
      0,
      0.09
    ),
    bomUnitAr: 'قطعة',
  },
  busbar_l2: {
    type: 'busbar_l2',
    category: 'busbar',
    shortCode: 'BB-L2',
    nameAr: 'قضيب طور L2 (أصفر)',
    enName: 'Busbar L2',
    descriptionAr: 'قضيب نحاسي أصفر لتوزيع الطور الثاني',
    mountZone: 'busbar_zone',
    width: 1.25,
    height: 0.18,
    depth: 0.12,
    colorHex: '#eab308',
    accentHex: '#fef08a',
    defaultAmps: 125,
    photoUrl: '/assets/panel-parts-360/busbar_comb/front.png',
    terminals: rowTerminals(
      [
        { id: 'T1', label: '1', role: 'L2', hintAr: 'دخل L2' },
        { id: 'T2', label: '2', role: 'L2', hintAr: 'مخرج 2' },
        { id: 'T3', label: '3', role: 'L2', hintAr: 'مخرج 3' },
        { id: 'T4', label: '4', role: 'L2', hintAr: 'مخرج 4' },
      ],
      1.1,
      0,
      0.09
    ),
    bomUnitAr: 'قطعة',
  },
  busbar_l3: {
    type: 'busbar_l3',
    category: 'busbar',
    shortCode: 'BB-L3',
    nameAr: 'قضيب طور L3 (رمادي)',
    enName: 'Busbar L3',
    descriptionAr: 'قضيب نحاسي رمادي لتوزيع الطور الثالث',
    mountZone: 'busbar_zone',
    width: 1.25,
    height: 0.18,
    depth: 0.12,
    colorHex: '#334155',
    accentHex: '#94a3b8',
    defaultAmps: 125,
    photoUrl: '/assets/panel-parts-360/busbar_comb/front.png',
    terminals: rowTerminals(
      [
        { id: 'T1', label: '1', role: 'L3', hintAr: 'دخل L3' },
        { id: 'T2', label: '2', role: 'L3', hintAr: 'مخرج 2' },
        { id: 'T3', label: '3', role: 'L3', hintAr: 'مخرج 3' },
        { id: 'T4', label: '4', role: 'L3', hintAr: 'مخرج 4' },
      ],
      1.1,
      0,
      0.09
    ),
    bomUnitAr: 'قطعة',
  },
  busbar_n: {
    type: 'busbar_n',
    category: 'busbar',
    shortCode: 'BB-N',
    nameAr: 'بار النيوترال (البارد)',
    enName: 'Neutral Brass Busbar',
    descriptionAr: 'بار نحاسي معزول لتجميع أسلاك البارد (N)',
    mountZone: 'busbar_zone',
    width: 1.2,
    height: 0.2,
    depth: 0.14,
    colorHex: '#0284c7',
    accentHex: '#7dd3fc',
    defaultAmps: 125,
    photoUrl: '/assets/panel-parts-360/busbar_brass/front.png',
    terminals: rowTerminals(
      [
        { id: 'T1', label: 'N1', role: 'N', hintAr: 'دخل النيوترال' },
        { id: 'T2', label: 'N2', role: 'N', hintAr: 'فرعي 2' },
        { id: 'T3', label: 'N3', role: 'N', hintAr: 'فرعي 3' },
        { id: 'T4', label: 'N4', role: 'N', hintAr: 'فرعي 4' },
        { id: 'T5', label: 'N5', role: 'N', hintAr: 'فرعي 5' },
      ],
      1.08,
      0,
      0.1
    ),
    bomUnitAr: 'قطعة',
  },
  busbar_pe: {
    type: 'busbar_pe',
    category: 'busbar',
    shortCode: 'BB-PE',
    nameAr: 'بار التأريض (الإيرث)',
    enName: 'Earth Brass Busbar',
    descriptionAr: 'بار نحاسي أخضر-أصفر لتجميع أسلاك التأريض (PE)',
    mountZone: 'busbar_zone',
    width: 1.2,
    height: 0.2,
    depth: 0.14,
    colorHex: '#16a34a',
    accentHex: '#facc15',
    defaultAmps: 125,
    photoUrl: '/assets/panel-parts-360/busbar_brass/front.png',
    terminals: rowTerminals(
      [
        { id: 'T1', label: 'PE1', role: 'PE', hintAr: 'وتد الأرضي الرئيسي' },
        { id: 'T2', label: 'PE2', role: 'PE', hintAr: 'تأريض 2' },
        { id: 'T3', label: 'PE3', role: 'PE', hintAr: 'تأريض 3' },
        { id: 'T4', label: 'PE4', role: 'PE', hintAr: 'تأريض 4' },
      ],
      1.08,
      0,
      0.1
    ),
    bomUnitAr: 'قطعة',
  },
  busbar_copper: {
    type: 'busbar_copper',
    category: 'busbar',
    shortCode: 'CU-BAR',
    nameAr: 'قضيب توزيع نحاسي بعوازل',
    enName: 'Copper Distribution Bar',
    descriptionAr: 'قضيب نحاس صلب بعوازل حمراء لتوزيع التيار العالي',
    mountZone: 'busbar_zone',
    width: 1.35,
    height: 0.28,
    depth: 0.16,
    colorHex: '#b45309',
    accentHex: '#f59e0b',
    defaultAmps: 250,
    photoUrl: '/assets/panel-parts-360/busbar_comb/front.png',
    terminals: rowTerminals(
      [
        { id: 'T1', label: '1', role: 'L1', hintAr: 'دخل رئيسي' },
        { id: 'T2', label: '2', role: 'L1', hintAr: 'مخرج 2' },
        { id: 'T3', label: '3', role: 'L1', hintAr: 'مخرج 3' },
        { id: 'T4', label: '4', role: 'L1', hintAr: 'مخرج 4' },
      ],
      1.2,
      0.02,
      0.11
    ),
    bomUnitAr: 'قطعة',
  },
  busbar_brass: {
    type: 'busbar_brass',
    category: 'busbar',
    shortCode: 'BR-BAR',
    nameAr: 'بار براس تجميع (10 براغي)',
    enName: 'Brass Terminal Bar',
    descriptionAr: 'مسطرة نحاس أصفر متعددة البراغي لتجميع الخطوط',
    mountZone: 'busbar_zone',
    width: 1.15,
    height: 0.22,
    depth: 0.14,
    colorHex: '#ca8a04',
    accentHex: '#fde047',
    defaultAmps: 100,
    photoUrl: '/assets/panel-parts-360/busbar_brass/front.png',
    terminals: rowTerminals(
      [
        { id: 'T1', label: '1', role: 'N', hintAr: 'برغي 1' },
        { id: 'T2', label: '2', role: 'N', hintAr: 'برغي 2' },
        { id: 'T3', label: '3', role: 'N', hintAr: 'برغي 3' },
        { id: 'T4', label: '4', role: 'N', hintAr: 'برغي 4' },
        { id: 'T5', label: '5', role: 'N', hintAr: 'برغي 5' },
      ],
      1.02,
      0,
      0.1
    ),
    bomUnitAr: 'قطعة',
  },

  // ===== سكة الجوزات وملحقات التأسيس =====
  din_rail: {
    type: 'din_rail',
    category: 'accessories',
    shortCode: 'DIN',
    nameAr: 'سكة مال جوزات (DIN Rail)',
    enName: 'DIN Mounting Rail',
    descriptionAr: 'سكة معدنية مثقبة لتثبيت القواطع والكونتاكتورات داخل اللوحة',
    mountZone: 'din_panel',
    width: 1.85,
    height: 0.2,
    depth: 0.08,
    colorHex: '#94a3b8',
    accentHex: '#cbd5e1',
    photoUrl: '/assets/panel-parts-360/din_rail/iso.png',
    terminals: [],
    bomUnitAr: 'متر',
  },
  wiring_duct: {
    type: 'wiring_duct',
    category: 'accessories',
    shortCode: 'DUCT',
    nameAr: 'دكت / مجرى أسلاك (Trunking)',
    enName: 'Slotted Wiring Duct',
    descriptionAr: 'مجرى بلاستيكي مثقب لتنظيم وترتيب الوايرات داخل البورد',
    mountZone: 'din_panel',
    width: 1.75,
    height: 0.26,
    depth: 0.16,
    colorHex: '#64748b',
    accentHex: '#cbd5e1',
    photoUrl: '/assets/panel-parts-360/wiring_duct/left.png',
    terminals: [],
    bomUnitAr: 'متر',
  },
  cable_tray: {
    type: 'cable_tray',
    category: 'accessories',
    shortCode: 'TRAY',
    nameAr: 'حاملة كيبل مثقبة (Cable Tray)',
    enName: 'Perforated Cable Tray',
    descriptionAr: 'حاملة معدنية مثقبة للكيبلات الرئيسية الداخلة للوحة',
    mountZone: 'din_panel',
    width: 1.6,
    height: 0.26,
    depth: 0.14,
    colorHex: '#94a3b8',
    accentHex: '#475569',
    photoUrl: '/assets/panel-parts/cable_tray.png',
    terminals: [],
    bomUnitAr: 'متر',
  },
  term_single: {
    type: 'term_single',
    category: 'accessories',
    shortCode: 'TB-1',
    nameAr: 'جوزة توصيل أحادية (كونكتر)',
    enName: 'Single-Level Terminal Block',
    descriptionAr: 'ترمينال بلوك سكة لربط وتوصيل طرفي سلك داخل البورد',
    mountZone: 'din_panel',
    width: 0.28,
    height: 0.36,
    depth: 0.2,
    colorHex: '#cbd5e1',
    accentHex: '#64748b',
    photoUrl: '/assets/panel-parts/term_single.png',
    terminals: [
      { id: 'T1', label: '1', role: 'any', lx: 0, ly: 0.16, lz: 0.12, hintAr: 'طرف 1' },
      { id: 'T2', label: '2', role: 'any', lx: 0, ly: -0.16, lz: 0.12, hintAr: 'طرف 2' },
    ],
    bomUnitAr: 'قطعة',
  },
  term_multi: {
    type: 'term_multi',
    category: 'accessories',
    shortCode: 'TB-M',
    nameAr: 'كونكتر الشجرة (متعدد)',
    enName: 'Multi-Level Terminal Block',
    descriptionAr: 'جوزة توصيل متعددة الطوابق لترتيب دوائر السيطرة',
    mountZone: 'din_panel',
    width: 0.48,
    height: 0.42,
    depth: 0.22,
    colorHex: '#cbd5e1',
    accentHex: '#475569',
    photoUrl: '/assets/panel-parts/term_multi.png',
    terminals: rowTerminals(
      [
        { id: 'T1', label: '1', role: 'any', hintAr: 'نقطة 1' },
        { id: 'T2', label: '2', role: 'any', hintAr: 'نقطة 2' },
        { id: 'T3', label: '3', role: 'any', hintAr: 'نقطة 3' },
      ],
      0.38,
      0,
      0.13
    ),
    bomUnitAr: 'قطعة',
  },
  term_neutral: {
    type: 'term_neutral',
    category: 'accessories',
    shortCode: 'TB-N',
    nameAr: 'جوزة نيوترال زرقاء',
    enName: 'Neutral Terminal Block',
    descriptionAr: 'ترمينال بلوك أزرق مخصص لأسلاك البارد (N)',
    mountZone: 'din_panel',
    width: 0.3,
    height: 0.36,
    depth: 0.2,
    colorHex: '#0284c7',
    accentHex: '#38bdf8',
    photoUrl: '/assets/panel-parts/term_neutral.png',
    terminals: [
      { id: 'T1', label: 'N1', role: 'N', lx: 0, ly: 0.16, lz: 0.12, hintAr: 'دخل N' },
      { id: 'T2', label: 'N2', role: 'N', lx: 0, ly: -0.16, lz: 0.12, hintAr: 'خروج N' },
    ],
    bomUnitAr: 'قطعة',
  },
  term_earth: {
    type: 'term_earth',
    category: 'accessories',
    shortCode: 'TB-PE',
    nameAr: 'جوزة تأريض (إيرث)',
    enName: 'Earth / PE Terminal Block',
    descriptionAr: 'ترمينال بلوك أخضر-أصفر يربط السكة مباشرة بالتأريض',
    mountZone: 'din_panel',
    width: 0.3,
    height: 0.36,
    depth: 0.2,
    colorHex: '#16a34a',
    accentHex: '#facc15',
    photoUrl: '/assets/panel-parts/term_earth.png',
    terminals: [
      { id: 'T1', label: 'PE', role: 'PE', lx: 0, ly: 0.16, lz: 0.12, hintAr: 'دخل إيرث' },
      { id: 'T2', label: 'PE', role: 'PE', lx: 0, ly: -0.16, lz: 0.12, hintAr: 'خروج إيرث' },
    ],
    bomUnitAr: 'قطعة',
  },
  cable_gland: {
    type: 'cable_gland',
    category: 'accessories',
    shortCode: 'GLD',
    nameAr: 'جلاند (مدخل كيبل)',
    enName: 'Cable Gland',
    descriptionAr: 'مشد مانع للماء والغبار لتثبيت الكيبل بأسفل اللوحة',
    mountZone: 'din_panel',
    width: 0.26,
    height: 0.32,
    depth: 0.22,
    colorHex: '#94a3b8',
    accentHex: '#475569',
    photoUrl: '/assets/panel-parts/cable_gland.png',
    terminals: [],
    bomUnitAr: 'قطعة',
  },

  // ===== الأحمال (نقاط خروج داخل اللوحة) =====
  load_ac: {
    type: 'load_ac',
    category: 'loads',
    shortCode: 'OUT-AC',
    nameAr: 'خط مكيف سبلت',
    enName: 'AC Load Feeder',
    descriptionAr: 'مخرج تغذية سبلت 2 طن (2600W ~ 12A)',
    mountZone: 'load_side',
    width: 0.72,
    height: 0.34,
    depth: 0.22,
    colorHex: '#f1f5f9',
    accentHex: '#38bdf8',
    defaultWatts: 2600,
    defaultVoltage: 230,
    terminals: rowTerminals(
      [
        { id: 'L', label: 'L', role: 'L1', hintAr: 'حار المكيف' },
        { id: 'N', label: 'N', role: 'N', hintAr: 'بارد المكيف' },
        { id: 'PE', label: 'PE', role: 'PE', hintAr: 'أرضي المكيف' },
      ],
      0.52,
      0.16,
      0.13
    ),
    bomUnitAr: 'خط',
  },
  load_fridge: {
    type: 'load_fridge',
    category: 'loads',
    shortCode: 'OUT-FRG',
    nameAr: 'خط ثلاجة / مجمدة',
    enName: 'Fridge Load Feeder',
    descriptionAr: 'مخرج تغذية ثلاجة منزلية (450W)',
    mountZone: 'load_side',
    width: 0.58,
    height: 0.34,
    depth: 0.22,
    colorHex: '#e2e8f0',
    accentHex: '#64748b',
    defaultWatts: 450,
    defaultVoltage: 230,
    terminals: rowTerminals(
      [
        { id: 'L', label: 'L', role: 'L1', hintAr: 'حار الثلاجة' },
        { id: 'N', label: 'N', role: 'N', hintAr: 'بارد الثلاجة' },
        { id: 'PE', label: 'PE', role: 'PE', hintAr: 'أرضي الثلاجة' },
      ],
      0.44,
      0.16,
      0.13
    ),
    bomUnitAr: 'خط',
  },
  load_pump: {
    type: 'load_pump',
    category: 'loads',
    shortCode: 'OUT-PMP',
    nameAr: 'خط مضخة ماء',
    enName: 'Water Pump Feeder',
    descriptionAr: 'مخرج ماطور مي حساس للرطوبة (1100W) — يحتاج RCD وأرضي',
    mountZone: 'load_side',
    width: 0.64,
    height: 0.36,
    depth: 0.22,
    colorHex: '#0284c7',
    accentHex: '#bae6fd',
    defaultWatts: 1100,
    defaultVoltage: 230,
    isSensitiveLoad: true,
    isMotorLoad: true,
    terminals: rowTerminals(
      [
        { id: 'L', label: 'L', role: 'L1', hintAr: 'حار المضخة' },
        { id: 'N', label: 'N', role: 'N', hintAr: 'بارد المضخة' },
        { id: 'PE', label: 'PE', role: 'PE', hintAr: 'أرضي المضخة (ضروري)' },
      ],
      0.48,
      0.17,
      0.13
    ),
    bomUnitAr: 'خط',
  },
  load_lighting: {
    type: 'load_lighting',
    category: 'loads',
    shortCode: 'OUT-LGT',
    nameAr: 'خط إنارة',
    enName: 'Lighting Feeder',
    descriptionAr: 'مخرج إنارة LED منزلي (350W)',
    mountZone: 'load_side',
    width: 0.56,
    height: 0.3,
    depth: 0.2,
    colorHex: '#fef08a',
    accentHex: '#f59e0b',
    defaultWatts: 350,
    defaultVoltage: 230,
    terminals: rowTerminals(
      [
        { id: 'L', label: 'L', role: 'L1', hintAr: 'حار الإنارة' },
        { id: 'N', label: 'N', role: 'N', hintAr: 'بارد الإنارة' },
      ],
      0.38,
      0.14,
      0.12
    ),
    bomUnitAr: 'خط',
  },
  load_sub_panel: {
    type: 'load_sub_panel',
    category: 'loads',
    shortCode: 'OUT-DB',
    nameAr: 'خروج لوحة فرعية للبيت',
    enName: 'Sub-Panel Feeder',
    descriptionAr: 'خروج رئيسي يغذي بدي سيركت الغرف الفرعية',
    mountZone: 'load_side',
    width: 0.92,
    height: 0.42,
    depth: 0.24,
    colorHex: '#cbd5e1',
    accentHex: '#f97316',
    defaultWatts: 5200,
    defaultVoltage: 230,
    isSensitiveLoad: true,
    photoUrl: '/assets/panel-parts-360/enclosure/front.png',
    terminals: rowTerminals(
      [
        { id: 'L1', label: 'L1', role: 'L1', hintAr: 'خروج L1' },
        { id: 'L2', label: 'L2', role: 'L2', hintAr: 'خروج L2' },
        { id: 'L3', label: 'L3', role: 'L3', hintAr: 'خروج L3' },
        { id: 'N', label: 'N', role: 'N', hintAr: 'خروج النيوترال' },
        { id: 'PE', label: 'PE', role: 'PE', hintAr: 'خروج الأرضي' },
      ],
      0.8,
      0.19,
      0.14
    ),
    bomUnitAr: 'خط',
  },
  load_motor_3ph: {
    type: 'load_motor_3ph',
    category: 'loads',
    shortCode: 'OUT-M3',
    nameAr: 'خروج محرك 3 أطوار',
    enName: '3-Phase Motor Feeder',
    descriptionAr: 'مخرج محرك صناعي 400V (يتأثر بترتيب وفقدان الفازات)',
    mountZone: 'load_side',
    width: 0.78,
    height: 0.38,
    depth: 0.22,
    colorHex: '#1d4ed8',
    accentHex: '#93c5fd',
    defaultWatts: 5500,
    defaultVoltage: 400,
    isThreePhase: true,
    isMotorLoad: true,
    terminals: rowTerminals(
      [
        { id: 'L1', label: 'U', role: 'L1', hintAr: 'الطور U (L1)' },
        { id: 'L2', label: 'V', role: 'L2', hintAr: 'الطور V (L2)' },
        { id: 'L3', label: 'W', role: 'L3', hintAr: 'الطور W (L3)' },
        { id: 'PE', label: 'PE', role: 'PE', hintAr: 'أرضي جسم المحرك' },
      ],
      0.64,
      0.17,
      0.13
    ),
    bomUnitAr: 'خط',
  },

  // ===== أجهزة القياس =====
  energy_meter: {
    type: 'energy_meter',
    category: 'meters',
    shortCode: 'kWh',
    nameAr: 'العداد الكهربائي الرقمي',
    enName: 'Electric Energy Meter',
    descriptionAr: 'قياس وتسجيل استهلاك الطاقة (kWh) داخل اللوحة',
    mountZone: 'din_panel',
    width: 0.62,
    height: 0.72,
    depth: 0.24,
    colorHex: '#e2e8f0',
    accentHex: '#10b981',
    defaultAmps: 80,
    photoUrl: '/assets/panel-parts-360/energy_meter/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'L', label: 'L-IN', role: 'L1', hintAr: 'دخول الحار' },
          { id: 'N', label: 'N-IN', role: 'N', hintAr: 'دخول البارد' },
        ],
        0.38,
        0.34,
        0.14
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L', label: 'L-O', role: 'L1', hintAr: 'خروج الحار' },
          { id: 'OUT_N', label: 'N-O', role: 'N', hintAr: 'خروج البارد' },
        ],
        0.38,
        -0.34,
        0.14
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  energy_meter_3ph: {
    type: 'energy_meter_3ph',
    category: 'meters',
    shortCode: 'kWh-3P',
    nameAr: 'عداد كهرباء 3 فيز',
    enName: '3-Phase Energy Meter',
    descriptionAr: 'عداد رقمي ثلاثي الطور (L1 / L2 / L3 / N) يقيس الجهد والتيار واستهلاك الكيلوواط ساعة',
    mountZone: 'din_panel',
    width: 0.84,
    height: 0.82,
    depth: 0.28,
    colorHex: '#e2e8f0',
    accentHex: '#0284c7',
    defaultAmps: 100,
    defaultVoltage: 400,
    isThreePhase: true,
    photoUrl: '/assets/panel-parts-360/energy_meter/front.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'L1', label: 'L1', role: 'L1', hintAr: 'دخول فاز L1' },
          { id: 'L2', label: 'L2', role: 'L2', hintAr: 'دخول فاز L2' },
          { id: 'L3', label: 'L3', role: 'L3', hintAr: 'دخول فاز L3' },
          { id: 'N', label: 'N', role: 'N', hintAr: 'دخول البارد N' },
        ],
        0.68,
        0.38,
        0.16
      ),
      ...rowTerminals(
        [
          { id: 'OUT_L1', label: 'O-L1', role: 'L1', hintAr: 'خروج فاز L1' },
          { id: 'OUT_L2', label: 'O-L2', role: 'L2', hintAr: 'خروج فاز L2' },
          { id: 'OUT_L3', label: 'O-L3', role: 'L3', hintAr: 'خروج فاز L3' },
          { id: 'OUT_N', label: 'O-N', role: 'N', hintAr: 'خروج البارد N' },
        ],
        0.68,
        -0.38,
        0.16
      ),
    ],
    bomUnitAr: 'قطعة',
  },
  meter_volt: {
    type: 'meter_volt',
    category: 'meters',
    shortCode: 'V',
    nameAr: 'فولتميتر رقمي',
    enName: 'Digital Voltmeter',
    descriptionAr: 'قياس جهد اللوحة (V)',
    mountZone: 'din_panel',
    width: 0.44,
    height: 0.46,
    depth: 0.2,
    colorHex: '#0f172a',
    accentHex: '#38bdf8',
    photoUrl: '/assets/panel-parts-360/voltage_protector/front.png',
    terminals: [
      { id: 'L', label: 'L', role: 'L1', lx: -0.11, ly: -0.21, lz: 0.12, hintAr: 'طرف قياس L' },
      { id: 'N', label: 'N', role: 'N', lx: 0.11, ly: -0.21, lz: 0.12, hintAr: 'طرف قياس N' },
    ],
    bomUnitAr: 'قطعة',
  },
  meter_amp: {
    type: 'meter_amp',
    category: 'meters',
    shortCode: 'A',
    nameAr: 'أميتر رقمي',
    enName: 'Digital Ammeter',
    descriptionAr: 'قياس سحب التيار (A)',
    mountZone: 'din_panel',
    width: 0.44,
    height: 0.46,
    depth: 0.2,
    colorHex: '#0f172a',
    accentHex: '#10b981',
    photoUrl: '/assets/panel-parts-360/energy_meter/front.png',
    terminals: [
      { id: 'L', label: 'CT', role: 'L1', lx: -0.11, ly: -0.21, lz: 0.12, hintAr: 'إشارة محول التيار' },
      { id: 'N', label: 'N', role: 'N', lx: 0.11, ly: -0.21, lz: 0.12, hintAr: 'بارد الجهاز' },
    ],
    bomUnitAr: 'قطعة',
  },
  phase_monitor: {
    type: 'phase_monitor',
    category: 'meters',
    shortCode: 'PM',
    nameAr: 'مراقب الفولتية والفازات',
    enName: 'Voltage & Phase Monitor',
    descriptionAr: 'حماية وفحص فقدان وتعاقب الفازات الثلاثة',
    mountZone: 'din_panel',
    width: 0.56,
    height: 0.5,
    depth: 0.22,
    colorHex: '#1e293b',
    accentHex: '#ef4444',
    isThreePhase: true,
    photoUrl: '/assets/panel-parts/phase_monitor.png',
    terminals: [
      ...rowTerminals(
        [
          { id: 'L1', label: 'L1', role: 'L1', hintAr: 'فحص L1' },
          { id: 'L2', label: 'L2', role: 'L2', hintAr: 'فحص L2' },
          { id: 'L3', label: 'L3', role: 'L3', hintAr: 'فحص L3' },
        ],
        0.46,
        0.24,
        0.13
      ),
      { id: 'N', label: 'N', role: 'N', lx: 0, ly: -0.24, lz: 0.13, hintAr: 'بارد الجهاز' },
    ],
    bomUnitAr: 'قطعة',
  },
};

export function getRelayDims(pins?: 5 | 8 | 11): { w: number; h: number; d: number } {
  const p = pins ?? 5;
  if (p === 11) return { w: 0.68, h: 0.58, d: 0.36 };
  if (p === 8) return { w: 0.54, h: 0.58, d: 0.36 };
  return { w: 0.42, h: 0.56, d: 0.36 };
}

export function getNodeTerminals(node: AtsNode): AtsTerminalDef[] {
  if (node.type !== 'relay') {
    return ATS_CATALOG[node.type]?.terminals ?? [];
  }
  const pins = node.relayPins ?? 5;
  const groups = pins === 11 ? 3 : pins === 8 ? 2 : 1;
  const { w, h } = getRelayDims(pins);
  const topY = h / 2 - 0.04;
  const botY = -h / 2 + 0.04;
  const socketZ = 0.04;

  const topItems: { id: string; label: string; role: AtsTerminalDef['role']; hintAr: string }[] = [];
  for (let g = 1; g <= groups; g++) {
    topItems.push(
      { id: `COM${g}`, label: `C${g}`, role: 'control', hintAr: `مشترك المجموعة ${g} (COM${g})` },
      { id: `NO${g}`, label: `NO${g}`, role: 'control', hintAr: `مفتوح المجموعة ${g} (NO${g})` },
      { id: `NC${g}`, label: `NC${g}`, role: 'control', hintAr: `مغلق المجموعة ${g} (NC${g})` }
    );
  }
  const topTerms = rowTerminals(topItems, w * 0.84, topY, socketZ);
  const coilTerms = rowTerminals(
    [
      { id: 'A1', label: 'A1', role: 'control', hintAr: 'ملف التغذية A1 (حار)' },
      { id: 'A2', label: 'A2', role: 'N', hintAr: 'ملف التغذية A2 (بارد)' },
    ],
    Math.min(0.28, w * 0.58),
    botY,
    socketZ
  );
  return [...coilTerms, ...topTerms];
}

export function createAtsNode(
  type: AtsElementType,
  x: number,
  y: number,
  z: number,
  existingCount: number
): AtsNode {
  const def = ATS_CATALOG[type];
  const isVp = type === 'voltage_protector' || type === 'phase_monitor' || type === 'ats_home_elec';
  const isMcb = type === 'mcb_1p' || type === 'mcb_2p' || type === 'mcb_3p' || type === 'rcbo_1p';
  const isRcd = type === 'rccb_2p' || type === 'rccb_4p' || type === 'rcbo_1p';
  const isCoil = type === 'contactor' || type === 'relay' || type === 'delay_timer';
  return {
    id: `ats_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    label: `${def.shortCode}${existingCount + 1}`,
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    z: Math.round(z * 100) / 100,
    ratedAmps: def.defaultAmps,
    powerWatts: def.defaultWatts,
    voltage: type === 'spd_2p' ? 275 : def.defaultVoltage,
    minVoltage: isVp ? 175 : undefined,
    maxVoltage: isVp ? 250 : undefined,
    coilVoltage: isCoil ? 220 : undefined,
    tripCurve: isMcb ? 'C' : undefined,
    breakerType: isRcd ? 'AC' : undefined,
    lampColor: type === 'pilot_lamps' ? 'green' : undefined,
    relayPins: type === 'relay' ? 5 : undefined,
    delaySec:
      isVp || type === 'delay_timer'
        ? 5
        : def.category === 'ats'
        ? 3
        : undefined,
    closed: true,
    tripped: false,
    sensitivityMa: isRcd ? 30 : undefined,
    interlockEnabled: def.category === 'ats' ? true : undefined,
    phase: def.category === 'loads' && !def.isThreePhase ? 'L1' : undefined,
  };
}
