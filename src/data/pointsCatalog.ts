import { PointCatalogItem } from '../types/points';

export const DEFAULT_POINTS_CATALOG: PointCatalogItem[] = [
  { id: 'pt_22', number: 22, nameAr: 'ثرية سقفية جاهزة', basePoints: 5, unit: 'count' },
  { id: 'pt_23', number: 23, nameAr: 'ثرية سقفية تركيب', basePoints: null, unit: 'count', isAgreedByContract: true },
  { id: 'pt_24', number: 24, nameAr: 'جوزة مفردة داخل السيركت أو البنل', basePoints: 2, unit: 'count' },
  { id: 'pt_25', number: 25, nameAr: 'جوزة مفردة داخل غطاء', basePoints: 3, unit: 'count' },
  { id: 'pt_26', number: 26, nameAr: 'براكيت جداري جاهز', basePoints: 2, unit: 'count' },
  { id: 'pt_27', number: 27, nameAr: 'براكيت جداري تركيب', basePoints: 3, unit: 'count' },
  { id: 'pt_28', number: 28, nameAr: 'لد درج طابق ثاني', basePoints: 2, unit: 'count' },
  { id: 'pt_29', number: 29, nameAr: 'لد درج طابق ثالث', basePoints: 3, unit: 'count' },
  { id: 'pt_30', number: 30, nameAr: 'بوري سبلت مع البوكس', basePoints: 5, unit: 'count' },
  { id: 'pt_31', number: 31, nameAr: 'فانوس باب مع التركيب', basePoints: 3, unit: 'count' },
  { id: 'pt_32', number: 32, nameAr: 'مروحة 3 ريشة مع التركيب', basePoints: 2, altPoints: 2.5, unit: 'count' },
  { id: 'pt_33', number: 33, nameAr: 'مروحة سمارت مع التركيب', basePoints: 5, altPoints: 5.5, unit: 'count' },
  { id: 'pt_34', number: 34, nameAr: 'مروحة جدارية تركيب', basePoints: 3, altPoints: 3.5, unit: 'count' },
  { id: 'pt_35', number: 35, nameAr: 'حاكية كلاسيكي خطين', basePoints: 5, unit: 'count' },
  { id: 'pt_36', number: 36, nameAr: 'حاكية حديثة', basePoints: 10, unit: 'count' },
  { id: 'pt_37', number: 37, nameAr: 'مغذي قفل باب مع المحولة', basePoints: 5, unit: 'count' },
  { id: 'pt_38', number: 38, nameAr: 'كيبل داخل بوري 10-35 ملم، لكل متر', basePoints: 2, unit: 'meter', unitStep: 1 },
  { id: 'pt_39', number: 39, nameAr: 'كيبل داخل بوري 50-120 ملم، لكل متر', basePoints: 4, unit: 'meter', unitStep: 1 },
  { id: 'pt_40', number: 40, nameAr: 'سنكل داخل بوري 6-35 ملم، لكل 2 متر', basePoints: 1, unit: 'meter', unitStep: 2 },
  { id: 'pt_41', number: 41, nameAr: 'تو اي باي مكان', basePoints: 3, unit: 'count' },
  { id: 'pt_42', number: 42, nameAr: 'تلفون داخلي، لكل تلفون', basePoints: 5, unit: 'count' },
  { id: 'pt_43', number: 43, nameAr: 'بدالة تلفون، لكل خط', basePoints: 2, unit: 'count' },
  { id: 'pt_44', number: 44, nameAr: 'مجمع كاميرات', basePoints: 5, unit: 'count' },
  { id: 'pt_45', number: 45, nameAr: 'مغذي نت', basePoints: 5, unit: 'count' },
  { id: 'pt_46', number: 46, nameAr: 'مغذي سبلت داخلي', basePoints: 2, unit: 'count' },
  { id: 'pt_47', number: 47, nameAr: 'كيزر طابق 1', basePoints: 3, altPoints: 3.5, unit: 'count' },
  { id: 'pt_48', number: 48, nameAr: 'كيزر طابق 2 أو داخل بيتونة', basePoints: 5, altPoints: 5.5, unit: 'count' },
  { id: 'pt_49', number: 49, nameAr: 'مغذي المولد الصغير مع الإطفاء', basePoints: 5, unit: 'count' },
  { id: 'pt_50', number: 50, nameAr: 'بروجكتر مع التثبيت', basePoints: 5, altPoints: 5.5, unit: 'count' },
  { id: 'pt_51', number: 51, nameAr: 'حساس حركة', basePoints: 3, unit: 'count' },
  { id: 'pt_52', number: 52, nameAr: 'فوتوسيل فقط', basePoints: 2, unit: 'count' },
  { id: 'pt_53', number: 53, nameAr: 'فوتوسيل+كونتكتر+جوزات+بوكس', basePoints: 15, unit: 'count' },
  { id: 'pt_54', number: 54, nameAr: 'إنارة داخل جبسن بورد (نشرة داخلية)، لكل 3 متر', basePoints: 1, unit: 'meter', unitStep: 3 },
  { id: 'pt_55', number: 55, nameAr: 'بروفايل داخل الجبسن بدون حفر، لكل متر', basePoints: 2, unit: 'meter', unitStep: 1 },
  { id: 'pt_56', number: 56, nameAr: 'بروفايل بالصب أو جداري أو واجهات، لكل متر', basePoints: 5, unit: 'meter', unitStep: 1 },
  { id: 'pt_57', number: 57, nameAr: 'بيانو الدرج، لكل باية', basePoints: 3, unit: 'count' },
  { id: 'pt_58', number: 58, nameAr: 'أردوينو الدرج، لكل جهاز', basePoints: 10, unit: 'count' },
  { id: 'pt_59', number: 59, nameAr: 'حساس درج', basePoints: 5, unit: 'count' },
  { id: 'pt_60', number: 60, nameAr: 'رسيفر ستلايت داخل بنل، لكل خط وطابق', basePoints: 2, unit: 'count' },
  { id: 'pt_61', number: 61, nameAr: 'تراك لايت ظاهري، لكل متر', basePoints: 2, unit: 'meter', unitStep: 1 },
  { id: 'pt_62', number: 62, nameAr: 'سستم صوت، لكل سماعة', basePoints: 5, unit: 'count' },
  { id: 'pt_63', number: 63, nameAr: 'مغذي البوستر', basePoints: 2, unit: 'count' },
  { id: 'pt_64', number: 64, nameAr: 'مغذي مفرغة صاروخية مع السويج، لكل طابق', basePoints: 3, unit: 'count' },
  { id: 'pt_65', number: 65, nameAr: 'منظومة الإطفاء', basePoints: 25, unit: 'count' },
  { id: 'pt_66', number: 66, nameAr: 'كاسر زجاج', basePoints: 5, unit: 'count' },
  { id: 'pt_67', number: 67, nameAr: 'حساس دخان', basePoints: 5, unit: 'count' },
  { id: 'pt_68', number: 68, nameAr: 'جرس إنذار', basePoints: 5, unit: 'count' },
  { id: 'pt_69', number: 69, nameAr: 'مصباح إشارة إنذار', basePoints: 3, unit: 'count' },
  { id: 'pt_70', number: 70, nameAr: 'بنل+قاطع+جهاز تحويل', basePoints: 18, unit: 'count' },
  { id: 'pt_71', number: 71, nameAr: 'بنل+قاطع+تحويل+ميتر+مصباح إشارة', basePoints: 25, unit: 'count' },
  { id: 'pt_72', number: 72, nameAr: 'بنل+قاطع+تحويل+ميتر+مصباح إشارة+تري كيبل', basePoints: 35, unit: 'count' },
  { id: 'pt_73', number: 73, nameAr: 'بنل+قاطع+تحويل+ميتر+مصباح إشارة+سلكتر', basePoints: 30, unit: 'count' },
  { id: 'pt_74', number: 74, nameAr: 'مروحة+ثرموستات', basePoints: 15, unit: 'count' },
  { id: 'pt_75', number: 75, nameAr: 'إيرث لكج الكيزر الخارجي+غطاء', basePoints: 4, unit: 'count' },
  { id: 'pt_76', number: 76, nameAr: 'إيرث داخل سيركت', basePoints: 10, unit: 'count' },
  { id: 'pt_77', number: 77, nameAr: 'مجمع بارد الإيرث لكج', basePoints: 6, unit: 'count' },
  { id: 'pt_78', number: 78, nameAr: 'مجمع الإيرث داخل السيركت', basePoints: 5, unit: 'count' },
  { id: 'pt_79', number: 79, nameAr: 'جوزة ذكية (حماية)', basePoints: 4, unit: 'count' },
  { id: 'pt_80', number: 80, nameAr: 'تركيب مفرغة صاروخية بالسطح', basePoints: 5, altPoints: 5.5, unit: 'count' },
  { id: 'pt_81', number: 81, nameAr: 'سويج سبلت 45 أمبير', basePoints: 3, altPoints: 3.5, unit: 'count' },
];

export function getHeightMultiplier(heightMeters: number): 1 | 3 | 5 {
  if (heightMeters > 8) return 5;
  if (heightMeters > 5) return 3;
  return 1;
}

export function computeEntryPoints(
  quantity: number,
  unitStep: number,
  pointsPerUnit: number,
  heightMeters: number
): number {
  const safeQty = Math.max(0, quantity);
  const safeStep = Math.max(1, unitStep || 1);
  const mult = getHeightMultiplier(heightMeters);
  return Number((((safeQty / safeStep) * pointsPerUnit) * mult).toFixed(2));
}
