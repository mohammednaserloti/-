import { LadderRung, PlcInputConfig, PlcSimulationSnapshot } from '../types/plc';
import { PLC_EXERCISES } from './plcExercises';

export interface PlcGuidedStage {
  id: string;
  stageNumber: number;
  titleAr: string;
  subtitleAr: string;
  stepsAr: string[];
  rewardTitleAr: string;
  rewardMessageAr: string;
  badgeLabelAr: string;
  inputs: PlcInputConfig[];
  rungs: LadderRung[];
  checkPassed: (snapshot: PlcSimulationSnapshot, rungs: LadderRung[]) => boolean;
}

export const PLC_GUIDED_STAGES: PlcGuidedStage[] = [
  {
    id: 'stage_1_lamp',
    stageNumber: 1,
    titleAr: 'المرحلة 1: تشغيل مصباح بمفتاح',
    subtitleAr: 'أول خطوة: توصيل مفتاح I0.4 لتشغيل المصباح Q0.0',
    stepsAr: [
      'اضغط زر التشغيل (▶) في الشريط العلوي لتشغيل الـ PLC.',
      'من لوحة المداخل، اضغط على المفتاح الثابت I0.4.',
      'شاهد سريان الإشارة في السطر وإضاءة المصباح Q0.0!',
    ],
    rewardTitleAr: 'وسام الانطلاقة الذكية',
    rewardMessageAr:
      'أحسنت! أتقنت أول دائرة PLC وتعرّفت على نقطة التماس المفتوحة (NO) وملف الخرج (COIL).',
    badgeLabelAr: 'مبتدئ التحكم',
    inputs: [
      { address: 'I0.0', labelAr: 'زر تشغيل', mode: 'momentary_no', active: false },
      { address: 'I0.1', labelAr: 'زر إيقاف', mode: 'momentary_no', active: false },
      { address: 'I0.2', labelAr: 'حساس', mode: 'momentary_no', active: false },
      { address: 'I0.3', labelAr: 'تصفير', mode: 'momentary_no', active: false },
      { address: 'I0.4', labelAr: 'مفتاح المصباح', mode: 'toggle', active: false },
      { address: 'I0.5', labelAr: 'طوارئ', mode: 'toggle', active: false },
    ],
    rungs: [
      {
        id: 'st1_r1',
        commentAr: 'تشغيل المصباح Q0.0 عند تفعيل المفتاح I0.4',
        contacts: [{ id: 'st1_c1', kind: 'NO', address: 'I0.4' }, null, null, null],
        branchContacts: [null, null],
        output: { id: 'st1_o1', kind: 'COIL', address: 'Q0.0' },
      },
    ],
    checkPassed: (snap) => snap.isRunning && Boolean(snap.bits['Q0.0']),
  },
  {
    id: 'stage_2_latch',
    stageNumber: 2,
    titleAr: 'المرحلة 2: التعشيق الذاتي للمحرك',
    subtitleAr: 'تشغيل المحرك Q0.1 بضغطة واحدة مع فرع توازي',
    stepsAr: [
      'اضغط زر التشغيل (▶) في الأعلى إن لم يكن مشتغلاً.',
      'اضغط ضغطة واحدة على الزر اللحظي I0.0 في لوحة المداخل.',
      'لاحظ استمرار دوران المحرك Q0.1 وإضاءة Q0.0 بفضل فرع التوازي!',
    ],
    rewardTitleAr: 'وسام مهندس التعشيق الذاتي',
    rewardMessageAr:
      'عمل احترافي! دائرة التثبيت الذاتي (Latch) هي قلب تشغيل جميع المحركات الصناعية.',
    badgeLabelAr: 'مهندس تعشيق',
    inputs: PLC_EXERCISES[0].inputs.map((i) => ({ ...i, active: false })),
    rungs: PLC_EXERCISES[0].rungs.map((r) => ({
      ...r,
      contacts: r.contacts.map((c) => (c ? { ...c } : null)),
      branchContacts: r.branchContacts.map((c) => (c ? { ...c } : null)),
      output: r.output ? { ...r.output } : null,
    })),
    checkPassed: (snap, rungs) =>
      snap.isRunning &&
      Boolean(snap.bits['Q0.1']) &&
      rungs.some((r) => r.branchContacts.some(Boolean)),
  },
  {
    id: 'stage_3_timer',
    stageNumber: 3,
    titleAr: 'المرحلة 3: المؤقت الزمني (TON)',
    subtitleAr: 'تأخير تشغيل المحرك والمروحة 3 ثوانٍ تلقائياً',
    stepsAr: [
      'تأكد من تشغيل الـ PLC (▶) ثم فعّل مفتاح الخط I0.4.',
      'انتظر 3 ثوانٍ بينما يعدّ المؤقت T0 أمامك في السطر الثاني.',
      'بعد انتهاء العدّ سيعمل المحرك Q0.1 والمروحة Q0.2 تلقائياً!',
    ],
    rewardTitleAr: 'وسام خبير المؤقتات الصناعية',
    rewardMessageAr:
      'ممتاز! أصبحت تتقن برمجة التأخير الزمني والتشغيل المتتابع لحماية المحركات.',
    badgeLabelAr: 'خبير مؤقتات',
    inputs: PLC_EXERCISES[1].inputs.map((i) => ({ ...i, active: false })),
    rungs: PLC_EXERCISES[1].rungs.map((r) => ({
      ...r,
      contacts: r.contacts.map((c) => (c ? { ...c } : null)),
      branchContacts: r.branchContacts.map((c) => (c ? { ...c } : null)),
      output: r.output ? { ...r.output } : null,
    })),
    checkPassed: (snap) =>
      snap.isRunning && Boolean(snap.timers['T0']?.done) && Boolean(snap.bits['Q0.1']),
  },
  {
    id: 'stage_4_counter',
    stageNumber: 4,
    titleAr: 'المرحلة 4: عدّاد خط الإنتاج (CTU)',
    subtitleAr: 'عدّ 5 قطع بالحساس I0.2 وإطلاق التنبيه Q0.3',
    stepsAr: [
      'تأكد من تشغيل الـ PLC (▶) في الأعلى.',
      'اضغط على الحساس I0.2 خمس مرات متتالية لعدّ 5 صناديق.',
      'عند وصول العدّاد C0 إلى 5/5 ستعمل صفارة الامتلاء Q0.3!',
    ],
    rewardTitleAr: 'وسام مهندس خطوط الإنتاج',
    rewardMessageAr:
      'إنجاز رائع! برمجت عدّاداً صناعياً يراقب خط الإنتاج ويطلق التنبيه في الوقت الدقيق.',
    badgeLabelAr: 'مهندس إنتاج',
    inputs: PLC_EXERCISES[2].inputs.map((i) => ({ ...i, active: false })),
    rungs: PLC_EXERCISES[2].rungs.map((r) => ({
      ...r,
      contacts: r.contacts.map((c) => (c ? { ...c } : null)),
      branchContacts: r.branchContacts.map((c) => (c ? { ...c } : null)),
      output: r.output ? { ...r.output } : null,
    })),
    checkPassed: (snap) =>
      snap.isRunning && Boolean(snap.counters['C0']?.done) && Boolean(snap.bits['Q0.3']),
  },
  {
    id: 'stage_5_set_reset',
    stageNumber: 5,
    titleAr: 'المرحلة 5: أوامر التثبيت والإلغاء (S / R)',
    subtitleAr: 'تثبيت عمل المروحة Q0.2 بأمر SET وإلغاؤها بأمر RESET',
    stepsAr: [
      'شغّل الـ PLC (▶) ثم اضغط على زر التثبيت I0.0.',
      'ستثبت المروحة Q0.2 في حالة الدوران عبر ملف (S) دون فرع توازي.',
      'يمكنك إطفاؤها لاحقاً بزر الإيقاف I0.1 أو الطوارئ I0.5.',
    ],
    rewardTitleAr: 'وسام أستاذ برمجة الـ PLC',
    rewardMessageAr:
      'مبارك لك التخرّج! أتممت جميع المراحل الخمس بنجاح وأصبحت متقناً لأساسيات التحكم المبرمج.',
    badgeLabelAr: 'ماستر PLC',
    inputs: PLC_EXERCISES[3].inputs.map((i) => ({ ...i, active: false })),
    rungs: PLC_EXERCISES[3].rungs.map((r) => ({
      ...r,
      contacts: r.contacts.map((c) => (c ? { ...c } : null)),
      branchContacts: r.branchContacts.map((c) => (c ? { ...c } : null)),
      output: r.output ? { ...r.output } : null,
    })),
    checkPassed: (snap) => snap.isRunning && Boolean(snap.bits['Q0.2']),
  },
];
