import { CC_CATEGORIES } from './catalog';
import { CCCatalogItem } from './types';

export interface CCElementDetailsAr {
  categoryLabelAr: string;
  functionAr: string;
  howItWorksAr: string;
  wiringGuideAr: string;
  pinList: Array<{ label: string; roleAr: string }>;
  safetyTipAr: string;
}

const PIN_KIND_AR: Record<string, string> = {
  L: 'خط حار (فاز 220V AC)',
  L1: 'فاز أول (L1 / R)',
  L2: 'فاز ثاني (L2 / S)',
  L3: 'فاز ثالث (L3 / T)',
  N: 'خط بارد / نيوترال (N)',
  PE: 'تأريض حماية (PE)',
  'DC+': 'موجب تيار مستمر (+24V DC)',
  'DC-': 'سالب / مرجع تيار مستمر (0V DC)',
  COM: 'نقطة مشتركة (COM)',
  NO: 'نقطة مفتوحة طبيعياً (NO)',
  NC: 'نقطة مغلقة طبيعياً (NC)',
  COIL: 'طرف ملف تشغيل (Coil)',
  LOAD: 'خروج نحو الحمل',
  SIG: 'إشارة تحكم أو دخل/خرج منطقي',
  ANY: 'طرف توصيل حر',
};

function getHowItWorks(item: CCCatalogItem): string {
  const t = item.type;
  if (t === 'src_l' || t === 'src_n' || t === 'src_pe' || t === 'src_3ph' || t === 'src_dc_pos' || t === 'src_dc_neg') {
    return 'يمثّل نقطة تغذية كهربائية رئيسية تغذي باقي عناصر الدائرة. تتحول الأسلاك المتصلة به إلى لون الفاز أو القطب فور تشغيل المحاكاة.';
  }
  if (t === 'transformer_ac') {
    return 'يخفض ويعزل جهد التيار المتردد من 220V في الملف الابتدائي إلى 24V في الملف الثانوي لزيادة الأمان في دوائر التحكم.';
  }
  if (t === 'power_supply_24v') {
    return 'يحوّل جهد الشبكة المتردد (220V AC) إلى جهد مستمر منظم (+24V / 0V DC) لتغذية وحدات PLC والحساسات والمرحلات.';
  }
  if (t.startsWith('mcb') || t === 'mccb_3p' || t === 'switch_fuse') {
    return 'يوصل أو يفصل الدائرة يدوياً عند لمس ذراعه، ويحمي الأسلاك والأحمال من القصر (Short Circuit) والتيار الزائد.';
  }
  if (t.startsWith('rccb')) {
    return 'يقارن بين التيار الداخل في الفاز والراجع في النيوترال، وعند حدوث تسريب أرضي يتجاوز القيمة المضبوطة (mA) يفصل الدائرة فوراً لحماية الأشخاص.';
  }
  if (t === 'overload') {
    return 'يحتوي على شرائح ثنائية المعدن تسخن عند زيادة تيار المحرك عن الحد الطبيعي، فيفصل نقطة NC لإيقاف الكونتاكتور ويغلق نقطة NO لتشغيل لمبة الإنذار.';
  }
  if (t === 'phase_failure') {
    return 'يراقب وجود الفازات الثلاثة (L1/L2/L3) وترتيبها؛ وعند سقوط أي فاز أو انعكاسه يفصل نقطته المساعدة فوراً لحماية المحركات ثلاثية الطور.';
  }
  if (t === 'voltage_relay') {
    return 'يراقب جهد الخط بشكل مستمر، ويفصل الدائرة تلقائياً عند ارتفاع أو انخفاض الجهد عن النطاق الآمن، ثم يعود بعد الاستقرار.';
  }
  if (t === 'level_relay') {
    return 'يقيس مستوى السائل في الخزان عبر أقطاب الاستشعار ويقوم بتشغيل أو إيقاف المضخة تلقائياً لمنع الفيضان أو التشغيل الجاف.';
  }
  if (t === 'estop') {
    return 'زر أمان أحمر يعمل بنظام القفل (Latching)؛ عند الضغط عليه تُفتح نقاط NC وتُغلق NO فوراً لإيقاف الماكينة، ويبقى مقفولاً حتى يُدار للتحرير.';
  }
  if (t.startsWith('pb_') || t === 'foot_switch') {
    return 'مفتاح لحظي يعمل طالما استمر الضغط عليه، ثم يعود تلقائياً لوضعيته الأصلية فور تركه. يستخدم للبدء (NO) أو الإيقاف (NC).';
  }
  if (t.startsWith('selector') || t === 'toggle_spdt' || t === 'cam_changeover') {
    return 'مفتاح تبديل متعدد الوضعيات يحافظ على وضعيته بعد تدويره، ويستخدم لاختيار نمط التشغيل (يدوي/تلقائي) أو تحويل المصادر.';
  }
  if (t.startsWith('timer_') || t === 'time_switch_24h') {
    return 'يعمل عند تغذية ملفه ثم يبدأ بعدّ الزمن المضبوط (ثوانٍ) قبل أن يبدّل حالة نقاطه (NO/NC) وفق نوع التأخير أو التبديل.';
  }
  if (t.startsWith('counter_')) {
    return 'يعدّ النبضات الواردة إلى مدخله، وعندما يصل العدد إلى القيمة المضبوطة يفعّل مخرجه لتغيير حالة الدائرة.';
  }
  if (item.category === 'contactors') {
    return 'عند تغذية طرفَي الملف (A1 و A2) يتولّد مجال مغناطيسي يجذب القالب الحديدي فتُغلق نقاط التلامس المفتوحة (NO) وتُفتح المغلقة (NC) في آنٍ واحد.';
  }
  if (item.category === 'sensors') {
    return 'يتحسس حالة فيزيائية (حركة، ضغط، حرارة، مستوى، معدن أو ضوء) وعند تحقق الشرط تبدّل نقاطه وضعيتها تلقائياً لإرسال إشارة للدائرة أو للـ PLC.';
  }
  if (t === 'lamp' || t === 'flashing_lamp') {
    return 'تضيء عند وصول الجهد إلى طرفَيها لتوضيح حالة التشغيل أو التوقف أو العطل بلون مميز.';
  }
  if (t === 'vfd') {
    return 'يتحكم بسرعة المحرك ثلاثي الطور عن طريق تغيير التردد (Hz) والجهد الخارج، مع بدء وإيقاف ناعم وحماية مدمجة.';
  }
  if (t === 'plc_unit') {
    return 'وحدة تحكم منطقية مبرمجة تقرأ حالات المداخل (I0.x) وتنفّذ برنامج السلم (Ladder) لإخراج الأوامر على المخارج (Q0.x).';
  }
  return 'يعمل ضمن دائرة التحكم الكلاسيكية عند توصيل أطرافه بالمسار الصحيح وتشغيل المحاكاة من زر التشغيل العلوي.';
}

function getSafetyTip(item: CCCatalogItem): string {
  if (item.category === 'sources') {
    return 'تأكد من فصل القاطع الرئيسي والتحقق بعدم وجود جهد بأداة قياس قبل تعديل أو ربط أي طرف تغذية.';
  }
  if (item.category === 'protections') {
    return 'اختر سعة القاطع أو الحماية مطابقة لمقطع السلك والتيار الاسمي للحمل، ولا تتجاوز أبداً عنصر الحماية بتوصيل مباشر.';
  }
  if (item.category === 'loads') {
    return 'تأكد من ربط خط التأريض (PE) بهيكل المحرك أو الحمل المعدني وشد البراغي جيداً لمنع السخونة والشرر.';
  }
  if (item.type === 'estop') {
    return 'يُربط زر الطوارئ دائماً على التوالي في خط تغذية دائرة التحكم لضمان فصل جميع الكونتاكتورات فوراً عند الخطر.';
  }
  return 'استخدم أسلاكاً بمقطع مناسب لدوائر التحكم (1.0–1.5 مم²) مع ترقيم واضح للأطراف لسهولة الصيانة وتتبع الأعطال.';
}

function buildWiringGuide(item: CCCatalogItem): string {
  if (item.pins.length === 0) return 'لا توجد أطراف توصيل لهذا العنصر.';
  if (item.pins.length === 1) {
    return `يوصل الطرف (${item.pins[0].label}) مباشرةً إلى مدخل العنصر التالي في الدائرة.`;
  }
  if (item.pins.length === 2) {
    return `اربط الطرف (${item.pins[0].label}) بجهة التغذية القادمة، والطرف (${item.pins[1].label}) نحو العنصر التالي أو خط البارد (N) لإكمال المسار المغلق.`;
  }
  if (item.category === 'contactors') {
    return 'اربط ملف التشغيل (A1/A2) في دائرة التحكم، ثم وصّل نقاط القدرة أو النقاط المساعدة بالتوازي/التوالي حسب وظيفة الإغلاق أو التعشيق المطلوبة.';
  }
  if (item.category === 'protections') {
    return 'أدخل التغذية القادمة من المصدر على الأطراف العلوية، وخذ الخروج نحو الكونتاكتور أو الحمل من الأطراف السفلية بنفس ترتيب الفازات.';
  }
  const labels = item.pins.map((p) => p.label).join(' · ');
  return `تحقق من توصيل الأطراف (${labels}) كلٌ حسب وظيفته الموضحة في الجدول أدناه، ثم اضغط زر التشغيل لمراقبة تدفق التيار بالألوان.`;
}

export function getClassicElementDetailsAr(item: CCCatalogItem): CCElementDetailsAr {
  const cat = CC_CATEGORIES.find((c) => c.id === item.category);
  return {
    categoryLabelAr: cat?.labelAr ?? item.category,
    functionAr: item.descriptionAr || item.nameAr,
    howItWorksAr: getHowItWorks(item),
    wiringGuideAr: buildWiringGuide(item),
    pinList: item.pins.map((p) => ({
      label: p.label,
      roleAr: PIN_KIND_AR[p.kind ?? 'ANY'] ?? 'طرف توصيل كهربائي',
    })),
    safetyTipAr: getSafetyTip(item),
  };
}
