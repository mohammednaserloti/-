import { CeilingElementDef, CeilingElementType, CeilingRoom, PrePourCheckItem } from '../types/ceiling';

export const CEILING_ELEMENTS: Record<CeilingElementType, CeilingElementDef> = {
  // Stage 1: نشر السقف قبل الصب
  lighting_junction: {
    type: 'lighting_junction',
    nameAr: 'جكشن إنارة',
    shortCode: 'L',
    color: '#eab308',
    layerCategory: 'lighting',
    stage: 'ceiling',
  },
  profile_led: {
    type: 'profile_led',
    nameAr: 'بروفايل إنارة (م)',
    shortCode: 'PR',
    color: '#f97316',
    layerCategory: 'lighting',
    stage: 'ceiling',
  },
  fan_junction: {
    type: 'fan_junction',
    nameAr: 'جكشن مروحة',
    shortCode: 'FN',
    color: '#06b6d4',
    layerCategory: 'lighting',
    stage: 'ceiling',
  },
  ac_pipe: {
    type: 'ac_pipe',
    nameAr: 'أنبوب سبلت',
    shortCode: 'AC',
    color: '#2563eb',
    layerCategory: 'power',
    stage: 'ceiling',
  },
  satellite_pipe: {
    type: 'satellite_pipe',
    nameAr: 'أنبوب ستلايت',
    shortCode: 'TV',
    color: '#7c3aed',
    layerCategory: 'signal',
    stage: 'ceiling',
  },
  camera_pipe: {
    type: 'camera_pipe',
    nameAr: 'أنبوب كاميرات',
    shortCode: 'CAM',
    color: '#4f46e5',
    layerCategory: 'signal',
    stage: 'ceiling',
  },
  power_drop: {
    type: 'power_drop',
    nameAr: 'نزال كهرباء',
    shortCode: 'DRP',
    color: '#dc2626',
    layerCategory: 'power',
    stage: 'ceiling',
  },
  sub_board: {
    type: 'sub_board',
    nameAr: 'بدي سيركت',
    shortCode: 'DB',
    color: '#be123c',
    layerCategory: 'power',
    stage: 'ceiling',
  },
  main_panel: {
    type: 'main_panel',
    nameAr: 'البنل الرئيسي',
    shortCode: 'MDB',
    color: '#0f172a',
    layerCategory: 'power',
    stage: 'ceiling',
  },

  // Stage 2: التشطيب على الحوائط
  wall_socket: {
    type: 'wall_socket',
    nameAr: 'بريزة / نقطة كهرباء جدارية',
    shortCode: 'SKT',
    color: '#10b981',
    layerCategory: 'wall',
    stage: 'finishing',
    defaultHeightM: 0.35,
  },
  wall_switch: {
    type: 'wall_switch',
    nameAr: 'علبة مفاتيح إنارة جدارية',
    shortCode: 'SW',
    color: '#0ea5e9',
    layerCategory: 'wall',
    stage: 'finishing',
    defaultHeightM: 1.2,
  },
  wall_ac_switch: {
    type: 'wall_ac_switch',
    nameAr: 'سويج سبلت / كيزر جداري',
    shortCode: 'AC-S',
    color: '#ef4444',
    layerCategory: 'wall',
    stage: 'finishing',
    defaultHeightM: 1.45,
  },
  wall_sconce: {
    type: 'wall_sconce',
    nameAr: 'براكيت / إنارة جدارية',
    shortCode: 'W-L',
    color: '#f59e0b',
    layerCategory: 'wall',
    stage: 'finishing',
    defaultHeightM: 2.1,
  },
  wall_tv: {
    type: 'wall_tv',
    nameAr: 'نقطة تلفاز / ستلايت جدارية',
    shortCode: 'TV-W',
    color: '#8b5cf6',
    layerCategory: 'wall',
    stage: 'finishing',
    defaultHeightM: 1.1,
  },
  wall_data: {
    type: 'wall_data',
    nameAr: 'نقطة إنترنت / داتا جدارية',
    shortCode: 'NET',
    color: '#6366f1',
    layerCategory: 'wall',
    stage: 'finishing',
    defaultHeightM: 0.45,
  },
  wall_intercom: {
    type: 'wall_intercom',
    nameAr: 'شاشة إنتركم / جرس باب',
    shortCode: 'INT',
    color: '#ec4899',
    layerCategory: 'wall',
    stage: 'finishing',
    defaultHeightM: 1.5,
  },
  wall_conduit: {
    type: 'wall_conduit',
    nameAr: 'بوري حفر جداري (نزال)',
    shortCode: 'W-P',
    color: '#64748b',
    layerCategory: 'wall',
    stage: 'finishing',
    defaultHeightM: 1.8,
  },

  // Stage 3: التقفيل النهائي
  trim_faceplate: {
    type: 'trim_faceplate',
    nameAr: 'تثبيت وجوه ولقم مفاتيح/برايز',
    shortCode: 'PLT',
    color: '#14b8a6',
    layerCategory: 'closure',
    stage: 'closure',
    defaultHeightM: 1.2,
  },
  trim_fixture: {
    type: 'trim_fixture',
    nameAr: 'تركيب ثريا / سبوت لايت نهائي',
    shortCode: 'FIX',
    color: '#facc15',
    layerCategory: 'closure',
    stage: 'closure',
    defaultHeightM: 3.1,
  },
};

export const DEFAULT_CEILING_ROOMS: CeilingRoom[] = [
  { id: 'rm_1', nameAr: 'صالة الاستقبال', xM: 1, yM: 1, widthM: 5, lengthM: 4, heightM: 3.2 },
  { id: 'rm_2', nameAr: 'غرفة نوم', xM: 6, yM: 1, widthM: 4, lengthM: 4, heightM: 3.2 },
  { id: 'rm_3', nameAr: 'مطبخ', xM: 1, yM: 5, widthM: 4, lengthM: 3.5, heightM: 3.2 },
];

export const DEFAULT_PRE_POUR_CHECKLIST: PrePourCheckItem[] = [
  { id: 'chk_1', textAr: 'تثبيت كافة الجكشنات بالحديد برباط سيم محكم لمنع حركتها بالهزاز', checked: false, stage: 'ceiling' },
  { id: 'chk_2', textAr: 'سد جميع فتحات البواري بالفلين أو الشريط اللاصق لمنع دخول الإسمنت', checked: false, stage: 'ceiling' },
  { id: 'chk_3', textAr: 'فصل أنابيب القدرة عن أنابيب الإشارة (ستلايت/كاميرات/نت) بمسافة ≥ 30 سم', checked: false, stage: 'ceiling' },
  { id: 'chk_4', textAr: 'مطابقة أماكن نزالات البدي سيركت والبنل الرئيسي مع الجدران المعمارية', checked: false, stage: 'ceiling' },
  { id: 'chk_5', textAr: 'المرحلة 2: فتح مسارات الجدران وتثبيت علب البرايز والمفاتيح بالليزر والميزان', checked: false, stage: 'finishing' },
  { id: 'chk_6', textAr: 'المرحلة 2: تسليك الأسلاك حسب المقاطع والألوان (1.5 إنارة، 2.5 برايز، 4 سبلت)', checked: false, stage: 'finishing' },
  { id: 'chk_7', textAr: 'المرحلة 3: شد الوجوه والسبوتات وفحص القصر والعزل قبل رفع القاطع الرئيسي', checked: false, stage: 'closure' },
];

export function computePolylineMeters(points: { xM: number; yM: number }[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].xM - points[i - 1].xM, points[i].yM - points[i - 1].yM);
  }
  return Number(total.toFixed(2));
}

function pointToSegmentDist(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function segmentsMinDistance(
  a1: { xM: number; yM: number },
  a2: { xM: number; yM: number },
  b1: { xM: number; yM: number },
  b2: { xM: number; yM: number }
): number {
  return Math.min(
    pointToSegmentDist(a1.xM, a1.yM, b1.xM, b1.yM, b2.xM, b2.yM),
    pointToSegmentDist(a2.xM, a2.yM, b1.xM, b1.yM, b2.xM, b2.yM),
    pointToSegmentDist(b1.xM, b1.yM, a1.xM, a1.yM, a2.xM, a2.yM),
    pointToSegmentDist(b2.xM, b2.yM, a1.xM, a1.yM, a2.xM, a2.yM)
  );
}

/** Check if any Signal conduit runs nearly parallel / closer than 0.30m to a Power conduit */
export function findPowerSignalProximityCm(
  powerPipes: { points: { xM: number; yM: number }[] }[],
  signalPipes: { points: { xM: number; yM: number }[] }[]
): number | null {
  let minDistM = Infinity;
  for (const pp of powerPipes) {
    for (let i = 1; i < pp.points.length; i++) {
      for (const sp of signalPipes) {
        for (let j = 1; j < sp.points.length; j++) {
          const d = segmentsMinDistance(
            pp.points[i - 1],
            pp.points[i],
            sp.points[j - 1],
            sp.points[j]
          );
          if (d < minDistM) minDistM = d;
        }
      }
    }
  }
  if (minDistM === Infinity) return null;
  return Math.round(minDistM * 100);
}
