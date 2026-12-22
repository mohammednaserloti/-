import { getBrandingFooterText } from '../config/branding';

export const APP_OFFICIAL_FOOTER = getBrandingFooterText();

export type NoteType = 'text' | 'checklist' | 'measurement' | 'photo';

export type NoteColorId = 'red' | 'yellow' | 'green' | 'blue';

export type MeasurementUnit = 'V' | 'A' | 'Ω' | 'MΩ';

export interface NoteChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteMeasurement {
  pointName: string;
  value: string;
  unit: MeasurementUnit;
}

export interface FieldNote {
  id: string;
  type: NoteType;
  title?: string;
  text: string;
  checklist?: NoteChecklistItem[];
  measurement?: NoteMeasurement;
  imageDataUrl?: string;
  imageCaption?: string;
  color: NoteColorId;
  tags: string[];
  projectId?: string;
  projectName?: string;
  clientName?: string;
  location?: string;
  pinned: boolean;
  done: boolean;
  reminderAt?: string;
  reminderNotified?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NoteDraft {
  id?: string;
  type: NoteType;
  title: string;
  text: string;
  checklist: NoteChecklistItem[];
  measurement: NoteMeasurement;
  imageDataUrl?: string;
  imageCaption?: string;
  color: NoteColorId;
  tagsText: string;
  projectId?: string;
  projectName?: string;
  clientName?: string;
  location: string;
  reminderAt?: string;
  updatedAt: number;
}

export const NOTE_COLOR_META: Record<
  NoteColorId,
  {
    label: string;
    cardTint: string;
    borderTint: string;
    dotBg: string;
    textTint: string;
  }
> = {
  red: {
    label: 'عاجل',
    cardTint: 'bg-red-50/70 dark:bg-red-950/25',
    borderTint: 'border-red-300/80 dark:border-red-800/60',
    dotBg: 'bg-red-500',
    textTint: 'text-red-700 dark:text-red-300',
  },
  yellow: {
    label: 'مهم',
    cardTint: 'bg-amber-50/75 dark:bg-amber-950/25',
    borderTint: 'border-amber-300/80 dark:border-amber-800/60',
    dotBg: 'bg-amber-500',
    textTint: 'text-amber-700 dark:text-amber-300',
  },
  green: {
    label: 'عادي',
    cardTint: 'bg-emerald-50/70 dark:bg-emerald-950/25',
    borderTint: 'border-emerald-300/80 dark:border-emerald-800/60',
    dotBg: 'bg-emerald-500',
    textTint: 'text-emerald-700 dark:text-emerald-300',
  },
  blue: {
    label: 'معلومة',
    cardTint: 'bg-blue-50/75 dark:bg-blue-950/25',
    borderTint: 'border-blue-300/80 dark:border-blue-800/60',
    dotBg: 'bg-blue-500',
    textTint: 'text-blue-700 dark:text-blue-300',
  },
};

export const NOTE_TYPE_LABELS: Record<NoteType, string> = {
  text: 'نص عادي',
  checklist: 'قائمة مهام',
  measurement: 'قياس فني',
  photo: 'صورة وتعليق',
};

export const MEASUREMENT_UNITS: { id: MeasurementUnit; label: string }[] = [
  { id: 'V', label: 'فولتية (V)' },
  { id: 'A', label: 'أمبير (A)' },
  { id: 'Ω', label: 'مقاومة إيرث (Ω)' },
  { id: 'MΩ', label: 'مقاومة عزل (MΩ)' },
];

export interface NoteTemplate {
  id: string;
  label: string;
  type: NoteType;
  color: NoteColorId;
  title: string;
  text: string;
  tags: string;
  checklist?: string[];
  measurementPoint?: string;
  measurementUnit?: MeasurementUnit;
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'tpl_issue',
    label: 'مشكلة بالموقع',
    type: 'text',
    color: 'red',
    title: 'مشكلة بالموقع',
    text: 'وصف المشكلة: \nالإجراء المطلوب: ',
    tags: '#مشكلة #متابعة',
  },
  {
    id: 'tpl_missing',
    label: 'مواد ناقصة',
    type: 'checklist',
    color: 'yellow',
    title: 'مواد ناقصة للشراء',
    text: 'النواقص المطلوبة قبل الاستمرار بالعمل',
    tags: '#نواقص #مواد',
    checklist: ['سلك 2.5 ملم²', 'جوزة مفردة', 'شريط عزل'],
  },
  {
    id: 'tpl_client',
    label: 'ملاحظة للزبون',
    type: 'text',
    color: 'blue',
    title: 'ملاحظة للزبون',
    text: 'تم إبلاغ الزبون بالتفاصيل التالية: ',
    tags: '#زبون',
  },
  {
    id: 'tpl_panel',
    label: 'قياسات بنل',
    type: 'measurement',
    color: 'green',
    title: 'قياسات لوحة التوزيع',
    text: 'الفحص تحت الحمل الطبيعي',
    tags: '#بنل #قياسات',
    measurementPoint: 'الخط الرئيسي L1-N',
    measurementUnit: 'V',
  },
];
