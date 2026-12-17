import { ComponentCatalogItem, ComponentType, PlacedComponent } from '../types/circuit';

export const COMPONENT_CATALOG: Record<ComponentType, ComponentCatalogItem> = {
  source_1ph: {
    type: 'source_1ph',
    nameAr: 'مصدر أحادي الطور',
    shortDescAr: 'تغذية منزلية 230 فولت (حار L + بارد N)',
    iecCode: 'G1',
    category: 'sources',
    width: 140,
    height: 100,
    terminals: [
      { id: 'L', label: 'L', dx: 40, dy: 100, role: 'phase', hintAr: 'الطور الحار (230V)' },
      { id: 'N', label: 'N', dx: 100, dy: 100, role: 'neutral', hintAr: 'الحيادي البارد (0V)' },
    ],
    defaultSettings: { gridVoltage: 230 },
  },
  source_3ph: {
    type: 'source_3ph',
    nameAr: 'مصدر ثلاثي الطور',
    shortDescAr: 'تغذية صناعية 400 فولت (L1, L2, L3, N)',
    iecCode: 'G3',
    category: 'sources',
    width: 200,
    height: 100,
    terminals: [
      { id: 'L1', label: 'L1', dx: 40, dy: 100, role: 'phase', hintAr: 'الطور الأول L1' },
      { id: 'L2', label: 'L2', dx: 80, dy: 100, role: 'phase', hintAr: 'الطور الثاني L2' },
      { id: 'L3', label: 'L3', dx: 120, dy: 100, role: 'phase', hintAr: 'الطور الثالث L3' },
      { id: 'N', label: 'N', dx: 160, dy: 100, role: 'neutral', hintAr: 'السلك البارد N' },
    ],
    defaultSettings: {},
  },
  mcb_1p: {
    type: 'mcb_1p',
    nameAr: 'قاطع أحادي (MCB 1P)',
    shortDescAr: 'قاطع فرعي 1P للحماية من القصر والحمل الزائد',
    iecCode: 'Q',
    category: 'protection',
    width: 100,
    height: 120,
    terminals: [
      { id: '1', label: '1', dx: 50, dy: 0, role: 'power', hintAr: 'مدخل القاطع (أعلى)' },
      { id: '2', label: '2', dx: 50, dy: 120, role: 'power', hintAr: 'مخرج القاطع (أسفل)' },
    ],
    defaultSettings: { ratedAmps: 16 },
  },
  mcb_2p: {
    type: 'mcb_2p',
    nameAr: 'قاطع ثنائي (MCB 2P)',
    shortDescAr: 'يفصل الحار والبارد معاً (ممتاز للسخانات والسبالت)',
    iecCode: 'Q2',
    category: 'protection',
    width: 120,
    height: 120,
    terminals: [
      { id: '1', label: '1', dx: 40, dy: 0, role: 'power', hintAr: 'دخول الحار L' },
      { id: '3', label: '3', dx: 80, dy: 0, role: 'neutral', hintAr: 'دخول البارد N' },
      { id: '2', label: '2', dx: 40, dy: 120, role: 'power', hintAr: 'خروج الحار' },
      { id: '4', label: '4', dx: 80, dy: 120, role: 'neutral', hintAr: 'خروج البارد' },
    ],
    defaultSettings: { ratedAmps: 32 },
  },
  mcb_3p: {
    type: 'mcb_3p',
    nameAr: 'قاطع ثلاثي الطور (3P)',
    shortDescAr: 'قاطع ثلاثة فازات يفصل معاً عند العطل',
    iecCode: 'Q3',
    category: 'protection',
    width: 160,
    height: 120,
    terminals: [
      { id: '1', label: '1', dx: 40, dy: 0, role: 'power', hintAr: 'دخول L1' },
      { id: '3', label: '3', dx: 80, dy: 0, role: 'power', hintAr: 'دخول L2' },
      { id: '5', label: '5', dx: 120, dy: 0, role: 'power', hintAr: 'دخول L3' },
      { id: '2', label: '2', dx: 40, dy: 120, role: 'power', hintAr: 'خروج T1' },
      { id: '4', label: '4', dx: 80, dy: 120, role: 'power', hintAr: 'خروج T2' },
      { id: '6', label: '6', dx: 120, dy: 120, role: 'power', hintAr: 'خروج T3' },
    ],
    defaultSettings: { ratedAmps: 25 },
  },
  mccb_3p: {
    type: 'mccb_3p',
    nameAr: 'قاطع مضغوط (MCCB 100A)',
    shortDescAr: 'قاطع رئيسي للأحمال الصناعية العالية (Compact NSX)',
    iecCode: 'QM',
    category: 'protection',
    width: 170,
    height: 130,
    terminals: [
      { id: '1', label: 'L1', dx: 45, dy: 0, role: 'power', hintAr: 'دخول رئيسي L1' },
      { id: '3', label: 'L2', dx: 85, dy: 0, role: 'power', hintAr: 'دخول رئيسي L2' },
      { id: '5', label: 'L3', dx: 125, dy: 0, role: 'power', hintAr: 'دخول رئيسي L3' },
      { id: '2', label: 'T1', dx: 45, dy: 130, role: 'power', hintAr: 'خروج رئيسي T1' },
      { id: '4', label: 'T2', dx: 85, dy: 130, role: 'power', hintAr: 'خروج رئيسي T2' },
      { id: '6', label: 'T3', dx: 125, dy: 130, role: 'power', hintAr: 'خروج رئيسي T3' },
    ],
    defaultSettings: { ratedAmps: 100 },
  },
  rccb: {
    type: 'rccb',
    nameAr: 'قاطع تفاضلي (RCCB)',
    shortDescAr: 'يحمي من الصعق الكهربائي والتسرب الأرضي (30mA)',
    iecCode: 'RCCB',
    category: 'protection',
    width: 140,
    height: 120,
    terminals: [
      { id: '1', label: 'L_IN', dx: 45, dy: 0, role: 'power', hintAr: 'دخول الحار L' },
      { id: '3', label: 'N_IN', dx: 95, dy: 0, role: 'neutral', hintAr: 'دخول البارد N' },
      { id: '2', label: 'L_OUT', dx: 45, dy: 120, role: 'power', hintAr: 'خروج الحار للأحمال' },
      { id: '4', label: 'N_OUT', dx: 95, dy: 120, role: 'neutral', hintAr: 'خروج البارد للأحمال' },
    ],
    defaultSettings: { ratedAmps: 40 },
  },
  rcbo_1p: {
    type: 'rcbo_1p',
    nameAr: 'قاطع مزدوج (RCBO)',
    shortDescAr: 'يجمع حماية التسرب الأرضي (30mA) والقصر في قطعة واحدة',
    iecCode: 'RCBO',
    category: 'protection',
    width: 130,
    height: 120,
    terminals: [
      { id: '1', label: 'L_IN', dx: 42, dy: 0, role: 'power', hintAr: 'دخول الحار L' },
      { id: '3', label: 'N_IN', dx: 88, dy: 0, role: 'neutral', hintAr: 'دخول البارد N' },
      { id: '2', label: 'L_OUT', dx: 42, dy: 120, role: 'power', hintAr: 'خروج محمي للحمل' },
      { id: '4', label: 'N_OUT', dx: 88, dy: 120, role: 'neutral', hintAr: 'خروج البارد' },
    ],
    defaultSettings: { ratedAmps: 20 },
  },
  voltage_protector: {
    type: 'voltage_protector',
    nameAr: 'جهاز حماية الفولتية',
    shortDescAr: 'يفصل عند ارتفاع (>255V) أو هبوط (<175V) الجهد',
    iecCode: 'VP',
    category: 'protection',
    width: 150,
    height: 120,
    terminals: [
      { id: 'L_IN', label: 'L_IN', dx: 45, dy: 0, role: 'power', hintAr: 'دخول الحار' },
      { id: 'N_IN', label: 'N_IN', dx: 105, dy: 0, role: 'neutral', hintAr: 'دخول البارد' },
      { id: 'L_OUT', label: 'L_OUT', dx: 45, dy: 120, role: 'power', hintAr: 'خروج الحار المحمي' },
      { id: 'N_OUT', label: 'N_OUT', dx: 105, dy: 120, role: 'neutral', hintAr: 'خروج البارد' },
    ],
    defaultSettings: { ratedAmps: 63 },
  },
  phase_relay: {
    type: 'phase_relay',
    nameAr: 'ريلي مراقبة الفازات',
    shortDescAr: 'يفصل التحكم تلقائياً عند سقوط أو انقلاب أحد الفازات الثلاثة',
    iecCode: 'PF',
    category: 'protection',
    width: 170,
    height: 120,
    terminals: [
      { id: 'L1', label: 'L1', dx: 35, dy: 0, role: 'phase', hintAr: 'مراقبة الطور الأول' },
      { id: 'L2', label: 'L2', dx: 85, dy: 0, role: 'phase', hintAr: 'مراقبة الطور الثاني' },
      { id: 'L3', label: 'L3', dx: 135, dy: 0, role: 'phase', hintAr: 'مراقبة الطور الثالث' },
      { id: '15', label: '15', dx: 45, dy: 120, role: 'control', hintAr: 'مشترك ريليه الحماية' },
      { id: '18', label: '18', dx: 90, dy: 120, role: 'control', hintAr: 'نقطة سليمة NO تغلق عند انتظام الفازات' },
      { id: '16', label: '16', dx: 135, dy: 120, role: 'control', hintAr: 'نقطة إنذار عطل الفازات' },
    ],
    defaultSettings: {},
  },
  fuse: {
    type: 'fuse',
    nameAr: 'فيوز حماية',
    shortDescAr: 'مصهر ينقطع لحماية دائرة التحكم أو الحمل من القصر',
    iecCode: 'F',
    category: 'protection',
    width: 100,
    height: 120,
    terminals: [
      { id: '1', label: '1', dx: 50, dy: 0, role: 'power', hintAr: 'مدخل الفيوز' },
      { id: '2', label: '2', dx: 50, dy: 120, role: 'power', hintAr: 'مخرج الفيوز' },
    ],
    defaultSettings: { ratedAmps: 10 },
  },
  overload: {
    type: 'overload',
    nameAr: 'أوفرلود حراري (LRD)',
    shortDescAr: 'يحمي المحرك من زيادة الأمبير (95-96 فصل، 97-98 إنذار)',
    iecCode: 'FR',
    category: 'protection',
    width: 220,
    height: 120,
    terminals: [
      { id: '1', label: '1', dx: 30, dy: 0, role: 'power', hintAr: 'دخول L1' },
      { id: '3', label: '3', dx: 70, dy: 0, role: 'power', hintAr: 'دخول L2' },
      { id: '5', label: '5', dx: 110, dy: 0, role: 'power', hintAr: 'دخول L3' },
      { id: '95', label: '95', dx: 155, dy: 0, role: 'control', hintAr: 'نقطة فصل التحكم NC' },
      { id: '97', label: '97', dx: 195, dy: 0, role: 'control', hintAr: 'نقطة إنذار عطل NO' },
      { id: '2', label: '2', dx: 30, dy: 120, role: 'power', hintAr: 'خروج للمحرك U1' },
      { id: '4', label: '4', dx: 70, dy: 120, role: 'power', hintAr: 'خروج للمحرك V1' },
      { id: '6', label: '6', dx: 110, dy: 120, role: 'power', hintAr: 'خروج للمحرك W1' },
      { id: '96', label: '96', dx: 155, dy: 120, role: 'control', hintAr: 'مخرج NC لملف الكونتكتر' },
      { id: '98', label: '98', dx: 195, dy: 120, role: 'control', hintAr: 'مخرج NO للمبة العطل' },
    ],
    defaultSettings: { ratedAmps: 10 },
  },
  switch_spst: {
    type: 'switch_spst',
    nameAr: 'مفتاح مفرد جداري',
    shortDescAr: 'مفتاح إنارة جداري لتشغيل وإطفاء المصباح',
    iecCode: 'S',
    category: 'control',
    width: 100,
    height: 120,
    terminals: [
      { id: '1', label: '1', dx: 50, dy: 0, role: 'control', hintAr: 'الطرف المشترك (دخول)' },
      { id: '2', label: '2', dx: 50, dy: 120, role: 'control', hintAr: 'الراجع للمصباح' },
    ],
    defaultSettings: {},
  },
  switch_spdt: {
    type: 'switch_spdt',
    nameAr: 'مفتاح طرف سلم',
    shortDescAr: 'مفتاح تبديل (ديفاتوري) للتحكم بالإنارة من مكانين',
    iecCode: 'S2',
    category: 'control',
    width: 120,
    height: 120,
    terminals: [
      { id: 'COM', label: 'COM', dx: 60, dy: 0, role: 'control', hintAr: 'النقطة المشتركة' },
      { id: 'L1', label: 'L1', dx: 30, dy: 120, role: 'control', hintAr: 'المسار الأول' },
      { id: 'L2', label: 'L2', dx: 90, dy: 120, role: 'control', hintAr: 'المسار الثاني' },
    ],
    defaultSettings: {},
  },
  selector_switch: {
    type: 'selector_switch',
    nameAr: 'سلكتر تحويل (1-0-2)',
    shortDescAr: 'مفتاح دوّار 3 وضعيات للتبديل بين اليدوي والأوتوماتيك',
    iecCode: 'SA',
    category: 'control',
    width: 120,
    height: 120,
    terminals: [
      { id: 'COM', label: 'COM', dx: 60, dy: 0, role: 'control', hintAr: 'النقطة المشتركة' },
      { id: '1', label: '1', dx: 30, dy: 120, role: 'control', hintAr: 'مسار رقم 1 (يدوي)' },
      { id: '2', label: '2', dx: 90, dy: 120, role: 'control', hintAr: 'مسار رقم 2 (أوتوماتيك)' },
    ],
    defaultSettings: {},
  },
  pb_start: {
    type: 'pb_start',
    nameAr: 'ضاغط تشغيل (NO)',
    shortDescAr: 'زر أخضر يغلق الدائرة عند الضغط (3-4)',
    iecCode: 'SB1',
    category: 'control',
    width: 100,
    height: 120,
    terminals: [
      { id: '3', label: '3', dx: 50, dy: 0, role: 'control', hintAr: 'مدخل الضاغط المفتوح' },
      { id: '4', label: '4', dx: 50, dy: 120, role: 'control', hintAr: 'مخرج الضاغط المفتوح' },
    ],
    defaultSettings: {},
  },
  pb_stop: {
    type: 'pb_stop',
    nameAr: 'ضاغط إيقاف (NC)',
    shortDescAr: 'زر أحمر يفتح الدائرة لإيقاف المحرك (1-2)',
    iecCode: 'SB0',
    category: 'control',
    width: 100,
    height: 120,
    terminals: [
      { id: '1', label: '1', dx: 50, dy: 0, role: 'control', hintAr: 'مدخل الضاغط المغلق' },
      { id: '2', label: '2', dx: 50, dy: 120, role: 'control', hintAr: 'مخرج الضاغط المغلق' },
    ],
    defaultSettings: {},
  },
  emergency_stop: {
    type: 'emergency_stop',
    nameAr: 'زر طوارئ فطري (E-Stop)',
    shortDescAr: 'مفتاح أمان أحمر بقفل ذاتي يفصل التحكم فوراً عند الضغط',
    iecCode: 'SE',
    category: 'control',
    width: 110,
    height: 120,
    terminals: [
      { id: '1', label: '11', dx: 55, dy: 0, role: 'control', hintAr: 'مدخل الطوارئ المغلق NC' },
      { id: '2', label: '12', dx: 55, dy: 120, role: 'control', hintAr: 'مخرج الطوارئ المغلق NC' },
    ],
    defaultSettings: {},
  },
  limit_switch: {
    type: 'limit_switch',
    nameAr: 'مفتاح نهاية شوط (Limit)',
    shortDescAr: 'حساس ميكانيكي بعجلة لإيقاف أو عكس الحركة عند نهاية المسار',
    iecCode: 'SQ',
    category: 'control',
    width: 130,
    height: 120,
    terminals: [
      { id: 'COM', label: 'COM', dx: 65, dy: 0, role: 'control', hintAr: 'الطرف المشترك' },
      { id: 'NC', label: 'NC', dx: 35, dy: 120, role: 'control', hintAr: 'مغلق طبيعياً (يفتح عند التصادم)' },
      { id: 'NO', label: 'NO', dx: 95, dy: 120, role: 'control', hintAr: 'مفتوح طبيعياً (يغلق عند التصادم)' },
    ],
    defaultSettings: {},
  },
  float_switch: {
    type: 'float_switch',
    nameAr: 'طوافة خزان ماء (Float)',
    shortDescAr: 'تشغّل المضخة عند نقص الماء وتفصلها تلقائياً عند الامتلاء',
    iecCode: 'SL',
    category: 'control',
    width: 130,
    height: 120,
    terminals: [
      { id: 'COM', label: 'COM', dx: 65, dy: 0, role: 'control', hintAr: 'الطرف المشترك للطوافة' },
      { id: 'EMPTY', label: 'LOW', dx: 35, dy: 120, role: 'control', hintAr: 'يغلق عند انخفاض الماء (للملء)' },
      { id: 'FULL', label: 'HIGH', dx: 95, dy: 120, role: 'control', hintAr: 'يغلق عند امتلاء الخزان (للتفريغ)' },
    ],
    defaultSettings: {},
  },
  photocell: {
    type: 'photocell',
    nameAr: 'خلية ضوئية (فوتوسيل)',
    shortDescAr: 'تشغّل الإنارة ليلاً وتطفئها نهاراً تلقائياً',
    iecCode: 'PC',
    category: 'control',
    width: 140,
    height: 120,
    terminals: [
      { id: 'L', label: 'L', dx: 35, dy: 0, role: 'phase', hintAr: 'دخول الحار (بني)' },
      { id: 'N', label: 'N', dx: 105, dy: 0, role: 'neutral', hintAr: 'البارد المشترك (أزرق)' },
      { id: 'LOAD', label: 'LOAD', dx: 70, dy: 120, role: 'control', hintAr: 'خروج للحمل (أحمر)' },
    ],
    defaultSettings: {},
  },
  motion_sensor: {
    type: 'motion_sensor',
    nameAr: 'حساس حركة (PIR)',
    shortDescAr: 'يشغّل المصباح أو الجرس تلقائياً عند مرور شخص',
    iecCode: 'PIR',
    category: 'control',
    width: 140,
    height: 120,
    terminals: [
      { id: 'L', label: 'L', dx: 35, dy: 0, role: 'phase', hintAr: 'دخول الحار L' },
      { id: 'N', label: 'N', dx: 105, dy: 0, role: 'neutral', hintAr: 'البارد N' },
      { id: 'LOAD', label: 'LOAD', dx: 70, dy: 120, role: 'control', hintAr: 'خروج إلى المصباح' },
    ],
    defaultSettings: {},
  },
  contactor: {
    type: 'contactor',
    nameAr: 'كونتكتر (Contactor)',
    shortDescAr: 'ملف A1-A2، قوى 1-6، مساعد 13-14 (NO) و 21-22 (NC)',
    iecCode: 'KM',
    category: 'control',
    width: 260,
    height: 140,
    terminals: [
      { id: '1', label: '1', dx: 30, dy: 0, role: 'power', hintAr: 'دخول قوى L1' },
      { id: '3', label: '3', dx: 70, dy: 0, role: 'power', hintAr: 'دخول قوى L2' },
      { id: '5', label: '5', dx: 110, dy: 0, role: 'power', hintAr: 'دخول قوى L3' },
      { id: '13', label: '13', dx: 150, dy: 0, role: 'control', hintAr: 'نقطة مساعدة NO (تعشيق)' },
      { id: '21', label: '21', dx: 190, dy: 0, role: 'control', hintAr: 'نقطة مساعدة NC (حماية متبادلة)' },
      { id: 'A1', label: 'A1', dx: 230, dy: 0, role: 'coil', hintAr: 'طرف الملف (حار تحكم)' },
      { id: '2', label: '2', dx: 30, dy: 140, role: 'power', hintAr: 'خروج قوى T1' },
      { id: '4', label: '4', dx: 70, dy: 140, role: 'power', hintAr: 'خروج قوى T2' },
      { id: '6', label: '6', dx: 110, dy: 140, role: 'power', hintAr: 'خروج قوى T3' },
      { id: '14', label: '14', dx: 150, dy: 140, role: 'control', hintAr: 'مخرج NO (13-14)' },
      { id: '22', label: '22', dx: 190, dy: 140, role: 'control', hintAr: 'مخرج NC (21-22)' },
      { id: 'A2', label: 'A2', dx: 230, dy: 140, role: 'coil', hintAr: 'طرف الملف (بارد N)' },
    ],
    defaultSettings: {},
  },
  timer: {
    type: 'timer',
    nameAr: 'مؤقت زمني (Star/Delta)',
    shortDescAr: 'يؤخر التحويل بعد ثوانٍ محددة (مناسب لستار دلتا)',
    iecCode: 'KT',
    category: 'control',
    width: 180,
    height: 120,
    terminals: [
      { id: 'A1', label: 'A1', dx: 35, dy: 0, role: 'coil', hintAr: 'تغذية ملف المؤقت (حار)' },
      { id: '15', label: '15', dx: 115, dy: 0, role: 'control', hintAr: 'النقطة المشتركة للتبديل' },
      { id: 'A2', label: 'A2', dx: 35, dy: 120, role: 'coil', hintAr: 'بارد ملف المؤقت (N)' },
      { id: '16', label: '16', dx: 90, dy: 120, role: 'control', hintAr: 'مغلقة قبل انتهاء الوقت (لستار)' },
      { id: '18', label: '18', dx: 145, dy: 120, role: 'control', hintAr: 'تغلق بعد انتهاء الوقت (لدلتا)' },
    ],
    defaultSettings: { timerSec: 3 },
  },
  timer_24h: {
    type: 'timer_24h',
    nameAr: 'ساعة توقيت 24 ساعة',
    shortDescAr: 'مؤقت ميكانيكي أسبوعي/يومي لتشغيل الإنارة أو المضخات حسب الوقت',
    iecCode: 'T24',
    category: 'control',
    width: 150,
    height: 120,
    terminals: [
      { id: 'L', label: 'L', dx: 40, dy: 0, role: 'phase', hintAr: 'تغذية ساعة المؤقت L' },
      { id: 'N', label: 'N', dx: 110, dy: 0, role: 'neutral', hintAr: 'بارد ساعة المؤقت N' },
      { id: 'COM', label: '1', dx: 50, dy: 120, role: 'control', hintAr: 'مشترك التلامس' },
      { id: 'NO', label: '2', dx: 100, dy: 120, role: 'control', hintAr: 'خروج التشغيل الموقوت' },
    ],
    defaultSettings: {},
  },
  digital_meter: {
    type: 'digital_meter',
    nameAr: 'مقياس فولت/أمبير رقمي',
    shortDescAr: 'شاشة لوحة لقياس الفولتية والأمبيرية الحقيقية للوحة',
    iecCode: 'PV',
    category: 'loads',
    width: 140,
    height: 120,
    terminals: [
      { id: 'L', label: 'L', dx: 45, dy: 0, role: 'phase', hintAr: 'طرف قياس الحار L' },
      { id: 'N', label: 'N', dx: 95, dy: 0, role: 'neutral', hintAr: 'طرف قياس البارد N' },
    ],
    defaultSettings: {},
  },
  lamp: {
    type: 'lamp',
    nameAr: 'مصباح / لمبة إشارة',
    shortDescAr: 'مصباح إنارة أو لمبة بيان 230V (قابلة لتغيير اللون)',
    iecCode: 'H',
    category: 'loads',
    width: 120,
    height: 120,
    terminals: [
      { id: 'X1', label: 'X1', dx: 60, dy: 0, role: 'power', hintAr: 'الطرف الأول للمصباح' },
      { id: 'X2', label: 'X2', dx: 60, dy: 120, role: 'neutral', hintAr: 'الطرف الثاني (للبارد N)' },
    ],
    defaultSettings: { powerWatts: 100, cosPhi: 1 },
  },
  buzzer: {
    type: 'buzzer',
    nameAr: 'جرس / صافرة إنذار',
    shortDescAr: 'جرس صوتي 230V للتنبيه عند الأعطال أو الباب',
    iecCode: 'HA',
    category: 'loads',
    width: 120,
    height: 120,
    terminals: [
      { id: 'X1', label: 'X1', dx: 45, dy: 0, role: 'power', hintAr: 'طرف الحار / الراجع' },
      { id: 'X2', label: 'X2', dx: 75, dy: 120, role: 'neutral', hintAr: 'طرف البارد N' },
    ],
    defaultSettings: { powerWatts: 25, cosPhi: 1 },
  },
  socket_outlet: {
    type: 'socket_outlet',
    nameAr: 'بريزة جدارية 13/16A',
    shortDescAr: 'مأخذ طاقة جداري قياسي مع مفتاح ومؤشر تشغيل',
    iecCode: 'XS',
    category: 'loads',
    width: 130,
    height: 120,
    terminals: [
      { id: 'L', label: 'L', dx: 40, dy: 0, role: 'phase', hintAr: 'خط الحار L' },
      { id: 'N', label: 'N', dx: 90, dy: 0, role: 'neutral', hintAr: 'خط البارد N' },
    ],
    defaultSettings: { powerWatts: 1200, cosPhi: 0.95 },
  },
  ind_socket_3ph: {
    type: 'ind_socket_3ph',
    nameAr: 'مأخذ صناعي 3 فاز',
    shortDescAr: 'بريزة صناعية زرقاء/حمراء 380V للورش والماكينات (3P+N)',
    iecCode: 'XS3',
    category: 'loads',
    width: 160,
    height: 120,
    terminals: [
      { id: 'L1', label: 'L1', dx: 35, dy: 0, role: 'phase', hintAr: 'طور L1' },
      { id: 'L2', label: 'L2', dx: 68, dy: 0, role: 'phase', hintAr: 'طور L2' },
      { id: 'L3', label: 'L3', dx: 101, dy: 0, role: 'phase', hintAr: 'طور L3' },
      { id: 'N', label: 'N', dx: 132, dy: 0, role: 'neutral', hintAr: 'البارد N' },
    ],
    defaultSettings: { powerKw: 5.5, cosPhi: 0.85 },
  },
  motor_1ph: {
    type: 'motor_1ph',
    nameAr: 'محرك / مضخة 1 فاز',
    shortDescAr: 'محرك 230 فولت للمضخات والاستخدامات المنزلية',
    iecCode: 'M1',
    category: 'loads',
    width: 140,
    height: 140,
    terminals: [
      { id: 'U1', label: 'U1', dx: 45, dy: 0, role: 'power', hintAr: 'طرف الحار L' },
      { id: 'U2', label: 'U2', dx: 95, dy: 0, role: 'neutral', hintAr: 'طرف البارد N' },
    ],
    defaultSettings: { powerKw: 1.1, cosPhi: 0.82 },
  },
  motor_3ph: {
    type: 'motor_3ph',
    nameAr: 'محرك حثي 3 فاز',
    shortDescAr: 'محرك صناعي أزرق 400V بـ 6 أطراف (مباشر / عكس / ستار دلتا)',
    iecCode: 'M3',
    category: 'loads',
    width: 200,
    height: 160,
    terminals: [
      { id: 'U1', label: 'U1', dx: 45, dy: 0, role: 'power', hintAr: 'بداية الملف الأول U1' },
      { id: 'V1', label: 'V1', dx: 100, dy: 0, role: 'power', hintAr: 'بداية الملف الثاني V1' },
      { id: 'W1', label: 'W1', dx: 155, dy: 0, role: 'power', hintAr: 'بداية الملف الثالث W1' },
      { id: 'W2', label: 'W2', dx: 45, dy: 160, role: 'power', hintAr: 'نهاية الملف الثالث W2' },
      { id: 'U2', label: 'U2', dx: 100, dy: 160, role: 'power', hintAr: 'نهاية الملف الأول U2' },
      { id: 'V2', label: 'V2', dx: 155, dy: 160, role: 'power', hintAr: 'نهاية الملف الثاني V2' },
    ],
    defaultSettings: { powerKw: 4.0, cosPhi: 0.85 },
  },
};

export const CATEGORY_LABELS: Record<ComponentCatalogItem['category'], string> = {
  sources: 'مصادر التغذية',
  protection: 'القواطع والحماية',
  control: 'المفاتيح والتحكم والحساسات',
  loads: 'الأحمال والمحركات والقياسات',
};

export function createPlacedComponent(
  type: ComponentType,
  x: number,
  y: number,
  existingCount: number,
  customLabel?: string
): PlacedComponent {
  const def = COMPONENT_CATALOG[type];
  const label = customLabel ?? `${def.iecCode}${existingCount + 1}`;
  const defaultState: PlacedComponent['state'] = {};

  if (
    type === 'mcb_1p' ||
    type === 'mcb_2p' ||
    type === 'mcb_3p' ||
    type === 'mccb_3p' ||
    type === 'rccb' ||
    type === 'rcbo_1p'
  ) {
    defaultState.closed = true;
    defaultState.tripped = false;
  } else if (type === 'switch_spst') {
    defaultState.closed = false;
  } else if (type === 'switch_spdt') {
    defaultState.spdtPos = 'A';
  } else if (type === 'selector_switch') {
    defaultState.selectorPos = 1;
  } else if (type === 'photocell') {
    defaultState.isDark = true;
  } else if (type === 'motion_sensor') {
    defaultState.motionActive = false;
  } else if (type === 'timer_24h') {
    defaultState.timer24On = true;
  } else if (type === 'float_switch') {
    defaultState.floatHigh = false;
  } else if (type === 'fuse') {
    defaultState.blown = false;
  } else if (type === 'overload') {
    defaultState.tripped = false;
    defaultState.thermalHeat = 0;
  } else if (
    type === 'pb_start' ||
    type === 'pb_stop' ||
    type === 'emergency_stop' ||
    type === 'limit_switch'
  ) {
    defaultState.pressed = false;
  } else if (type === 'contactor' || type === 'timer' || type === 'phase_relay') {
    defaultState.energized = false;
    defaultState.timerElapsed = 0;
    defaultState.timerDone = false;
  }

  return {
    id: `${type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    label,
    x: Math.round(x / 20) * 20,
    y: Math.round(y / 20) * 20,
    state: defaultState,
    settings: { ...def.defaultSettings },
  };
}
