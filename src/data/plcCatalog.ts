import {
  LadderCell,
  LadderElementKind,
  PlcInputConfig,
  PlcOutputConfig,
} from '../types/plc';

export interface PlcToolboxItem {
  kind: LadderElementKind;
  nameAr: string;
  shortDescAr: string;
  symbolText: string;
  isOutput: boolean;
  defaultAddress: string;
  defaultPreset?: number;
}

export const PLC_TOOLBOX: PlcToolboxItem[] = [
  {
    kind: 'NO',
    nameAr: 'نقطة مفتوحة (NO)',
    shortDescAr: 'تمرر الإشارة عندما يكون المدخل أو الملف فعّالاً (1)',
    symbolText: '—| |—',
    isOutput: false,
    defaultAddress: 'I0.0',
  },
  {
    kind: 'NC',
    nameAr: 'نقطة مغلقة (NC)',
    shortDescAr: 'تمرر الإشارة عندما يكون المدخل متوقفاً وتقطع عند تفعيله',
    symbolText: '—|/|—',
    isOutput: false,
    defaultAddress: 'I0.1',
  },
  {
    kind: 'COIL',
    nameAr: 'ملف خرج (Coil)',
    shortDescAr: 'يشغّل المخرج (Q) أو الذاكرة (M) طالما السطر متصل',
    symbolText: '—( )—',
    isOutput: true,
    defaultAddress: 'Q0.0',
  },
  {
    kind: 'COIL_SET',
    nameAr: 'ملف تثبيت (SET)',
    shortDescAr: 'يثبّت التشغيل حتى يتم إيقافه بأمر Reset',
    symbolText: '—(S)—',
    isOutput: true,
    defaultAddress: 'Q0.0',
  },
  {
    kind: 'COIL_RESET',
    nameAr: 'ملف إيقاف / تصفير (RST)',
    shortDescAr: 'يوقف الخرج المثبّت أو يصفّر العداد C0/C1',
    symbolText: '—(R)—',
    isOutput: true,
    defaultAddress: 'Q0.0',
  },
  {
    kind: 'TIMER_TON',
    nameAr: 'مؤقت تشغيل (TON)',
    shortDescAr: 'يعدّ ثوانٍ محددة ثم يفعّل النقطة T0 أو T1',
    symbolText: '[TON]',
    isOutput: true,
    defaultAddress: 'T0',
    defaultPreset: 3,
  },
  {
    kind: 'COUNTER_CTU',
    nameAr: 'عدّاد تصاعدي (CTU)',
    shortDescAr: 'يعدّ النبضات وعند الوصول للهدف يفعّل C0 أو C1',
    symbolText: '[CTU]',
    isOutput: true,
    defaultAddress: 'C0',
    defaultPreset: 5,
  },
];

export const DEFAULT_PLC_INPUTS: PlcInputConfig[] = [
  { address: 'I0.0', labelAr: 'زر تشغيل', mode: 'momentary_no', active: false },
  { address: 'I0.1', labelAr: 'زر إيقاف', mode: 'momentary_no', active: false },
  { address: 'I0.2', labelAr: 'حساس عدّ', mode: 'momentary_no', active: false },
  { address: 'I0.3', labelAr: 'زر تصفير', mode: 'momentary_no', active: false },
  { address: 'I0.4', labelAr: 'مفتاح يدوي', mode: 'toggle', active: false },
  { address: 'I0.5', labelAr: 'حماية / طوارئ', mode: 'toggle', active: false },
];

export const DEFAULT_PLC_OUTPUTS: PlcOutputConfig[] = [
  { address: 'Q0.0', labelAr: 'مصباح الإشارة', deviceType: 'lamp' },
  { address: 'Q0.1', labelAr: 'محرك السير', deviceType: 'motor' },
  { address: 'Q0.2', labelAr: 'مروحة التبريد', deviceType: 'fan' },
  { address: 'Q0.3', labelAr: 'صفارة / بوابة', deviceType: 'alarm' },
];

export const CONTACT_ADDRESSES: { address: string; labelAr: string }[] = [
  { address: 'I0.0', labelAr: 'I0.0 (مدخل 0)' },
  { address: 'I0.1', labelAr: 'I0.1 (مدخل 1)' },
  { address: 'I0.2', labelAr: 'I0.2 (مدخل 2)' },
  { address: 'I0.3', labelAr: 'I0.3 (مدخل 3)' },
  { address: 'I0.4', labelAr: 'I0.4 (مدخل 4)' },
  { address: 'I0.5', labelAr: 'I0.5 (مدخل 5)' },
  { address: 'Q0.0', labelAr: 'Q0.0 (مصباح)' },
  { address: 'Q0.1', labelAr: 'Q0.1 (محرك)' },
  { address: 'Q0.2', labelAr: 'Q0.2 (مروحة)' },
  { address: 'Q0.3', labelAr: 'Q0.3 (إنذار/بوابة)' },
  { address: 'M0.0', labelAr: 'M0.0 (ذاكرة 0)' },
  { address: 'M0.1', labelAr: 'M0.1 (ذاكرة 1)' },
  { address: 'T0', labelAr: 'T0 (مؤقت 0)' },
  { address: 'T1', labelAr: 'T1 (مؤقت 1)' },
  { address: 'C0', labelAr: 'C0 (عدّاد 0)' },
  { address: 'C1', labelAr: 'C1 (عدّاد 1)' },
];

export const COIL_ADDRESSES: { address: string; labelAr: string }[] = [
  { address: 'Q0.0', labelAr: 'Q0.0 (مصباح)' },
  { address: 'Q0.1', labelAr: 'Q0.1 (محرك)' },
  { address: 'Q0.2', labelAr: 'Q0.2 (مروحة)' },
  { address: 'Q0.3', labelAr: 'Q0.3 (إنذار/بوابة)' },
  { address: 'M0.0', labelAr: 'M0.0 (ذاكرة 0)' },
  { address: 'M0.1', labelAr: 'M0.1 (ذاكرة 1)' },
];

export const RESET_ADDRESSES: { address: string; labelAr: string }[] = [
  ...COIL_ADDRESSES,
  { address: 'C0', labelAr: 'C0 (تصفير العدّاد 0)' },
  { address: 'C1', labelAr: 'C1 (تصفير العدّاد 1)' },
];

export function createLadderCell(
  kind: LadderElementKind,
  address?: string,
  preset?: number
): LadderCell {
  const item = PLC_TOOLBOX.find((t) => t.kind === kind)!;
  return {
    id: `cell_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind,
    address: address ?? item.defaultAddress,
    preset: preset ?? item.defaultPreset,
  };
}
