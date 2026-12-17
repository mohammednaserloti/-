import { CEILING_ELEMENTS, computePolylineMeters } from './ceilingCatalog';
import type { CeilingElement, PipePath } from '../types/ceiling';
import type {
  InventoryCategoryId,
  InventoryItem,
  InventoryUnit,
  SuggestedImportMaterial,
} from '../types/inventory';
import type { ProjectPointEntry } from '../types/points';

export interface InventoryCategoryConfig {
  id: InventoryCategoryId;
  labelAr: string;
  shortHintAr: string;
  defaultUnit: InventoryUnit;
  allowedUnits: InventoryUnit[];
  isToolCategory?: boolean;
  supportsWaste?: boolean;
  fields: {
    subType?: { label: string; options: string[] };
    sizeOrGauge?: { label: string; options: string[] };
    polarity?: { label: string; options: string[] };
    color?: { label: string; options: string[] };
    brand?: boolean;
    model?: boolean;
    metersPerUnit?: boolean;
  };
}

export const INVENTORY_CATEGORIES: InventoryCategoryConfig[] = [
  {
    id: 'wires',
    labelAr: 'الأسلاك والكيبلات',
    shortHintAr: 'سنكل · كيبل · مرن',
    defaultUnit: 'رول',
    allowedUnits: ['رول', 'متر', 'لفة'],
    supportsWaste: true,
    fields: {
      subType: { label: 'نوع السلك', options: ['سنكل', 'كيبل', 'مرن', 'مجدول'] },
      sizeOrGauge: {
        label: 'المقطع (ملم²)',
        options: ['1.5 ملم²', '2.5 ملم²', '4 ملم²', '6 ملم²', '10 ملم²', '16 ملم²', '25 ملم²', '35 ملم²'],
      },
      color: {
        label: 'اللون',
        options: ['أحمر', 'أصفر', 'أزرق', 'أسود', 'أخضر/أصفر (إيرث)', 'بني', 'رمادي'],
      },
      brand: true,
      metersPerUnit: true,
    },
  },
  {
    id: 'pipes',
    labelAr: 'الأنابيب (البوري)',
    shortHintAr: 'مرن · صلب · حلزوني',
    defaultUnit: 'لفة',
    allowedUnits: ['لفة', 'متر', 'قطعة'],
    supportsWaste: true,
    fields: {
      subType: { label: 'نوع البوري', options: ['مرن', 'صلب (PVC)', 'حلزوني', 'حديدي EMT'] },
      sizeOrGauge: {
        label: 'القطر (ملم)',
        options: ['16 ملم', '20 ملم', '25 ملم', '32 ملم', '40 ملم', '50 ملم'],
      },
      color: { label: 'اللون', options: ['أبيض', 'رمادي', 'أسود', 'برتقالي'] },
      brand: true,
      metersPerUnit: true,
    },
  },
  {
    id: 'boxes',
    labelAr: 'الجكشنات والعلب',
    shortHintAr: 'جكشن · علبة جوزة · بوكس',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة', 'علبة'],
    fields: {
      subType: {
        label: 'النوع',
        options: ['جكشن إنارة', 'جكشن مروحة', 'علبة جوزة', 'بوكس سبلت', 'بوكس بنل', 'علبة مضاعفة'],
      },
      sizeOrGauge: {
        label: 'الحجم / العمق',
        options: ['7×7 قياسي', '14×7 دبل', '45 ملم غاطس', 'عميق 60 ملم', 'قياسي'],
      },
      brand: true,
    },
  },
  {
    id: 'points_switches',
    labelAr: 'النقاط والمفاتيح',
    shortHintAr: 'جوزات · سويچات · مآخذ',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة', 'علبة'],
    fields: {
      subType: {
        label: 'نوع النقطة',
        options: ['جوزة مفردة', 'سويچ', 'أبراك (مأخذ ثلاثي)', 'مأخذ ثنائي', 'تو اي باي (2-Way)', 'حاكية / إنتركم', 'سويچ سبلت 45A'],
      },
      color: { label: 'اللون', options: ['أبيض', 'أسود', 'رمادي', 'ذهبي', 'فضي'] },
      brand: true,
      model: true,
    },
  },
  {
    id: 'breakers',
    labelAr: 'القواطع والحماية',
    shortHintAr: 'MCB · RCD · قاطع رئيسي',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة', 'علبة'],
    fields: {
      subType: {
        label: 'النوع',
        options: ['MCB', 'RCD', 'RCBO', 'قاطع رئيسي MCCB', 'حماية فولتية', 'جهاز تحويل ATS'],
      },
      sizeOrGauge: {
        label: 'الأمبير (A)',
        options: ['6A', '10A', '16A', '20A', '25A', '32A', '40A', '63A', '100A'],
      },
      polarity: { label: 'القطبية', options: ['1P', '2P', '3P', '4P'] },
      brand: true,
      model: true,
    },
  },
  {
    id: 'panels',
    labelAr: 'البنلات واللوحات',
    shortHintAr: 'داخلي · خارجي · عدد الخطوط',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة'],
    fields: {
      subType: { label: 'التركيب', options: ['داخلي (غاطس)', 'خارجي (ظاهري IP65)'] },
      sizeOrGauge: {
        label: 'عدد الخطوط',
        options: ['6 خطوط', '12 خط', '18 خط', '24 خط', '36 خط', '48 خط'],
      },
      brand: true,
      model: true,
    },
  },
  {
    id: 'lighting',
    labelAr: 'الإنارة',
    shortHintAr: 'ثريات · سبوت · لد · بروفايل',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة', 'متر', 'رول', 'علبة'],
    fields: {
      subType: {
        label: 'نوع الإنارة',
        options: ['ثريات', 'براكيت', 'لمبات', 'لد / سبوت لايت', 'بروفايل لد', 'تراك لايت'],
      },
      sizeOrGauge: {
        label: 'القدرة (واط) / القياس',
        options: ['7W', '12W', '18W', '24W', '36W', '50W', '100W'],
      },
      color: { label: 'لون الإضاءة', options: ['أبيض', 'أصفر (دافئ)', 'محايد (شمسي)', '3 ألوان'] },
      brand: true,
      model: true,
    },
  },
  {
    id: 'fans_cooling',
    labelAr: 'المراوح والتبريد',
    shortHintAr: 'سقفية · سمارت · مفرغات',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة'],
    fields: {
      subType: {
        label: 'النوع',
        options: ['مروحة سقفية 3 ريشة', 'مروحة سقفية سمارت', 'مفرغة هواء', 'ساحبة حمام / مطبخ'],
      },
      sizeOrGauge: { label: 'المقاس', options: ['4 بوصة', '6 بوصة', '8 بوصة', '10 بوصة', '56 إنش'] },
      color: { label: 'اللون', options: ['أبيض', 'أسود', 'بني / خشبي', 'فضي'] },
      brand: true,
      model: true,
    },
  },
  {
    id: 'earthing',
    labelAr: 'الإيرث',
    shortHintAr: 'أقطاب · أسلاك · مجمعات',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة', 'متر', 'رول'],
    fields: {
      subType: {
        label: 'النوع',
        options: ['قطب إيرث نحاس', 'سلك إيرث', 'مجمع إيرث نحاس (Earth Bar)', 'بوكس فحص إيرث', 'مادة تحسين التربة'],
      },
      sizeOrGauge: { label: 'المقاس / المقطع', options: ['16 ملم × 1.5م', '16 ملم²', '10 ملم²', '6 ملم²', '8 فتحات'] },
      color: { label: 'اللون', options: ['أخضر/أصفر', 'نحاسي'] },
      brand: true,
    },
  },
  {
    id: 'telecom_cctv',
    labelAr: 'الاتصالات والكاميرات والستلايت',
    shortHintAr: 'كيبل شبكة · ستلايت · كاميرات',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة', 'متر', 'رول', 'علبة'],
    fields: {
      subType: {
        label: 'النوع',
        options: ['كيبل شبكة (Cat6)', 'كيبل ستلايت (RG6)', 'كاميرا مراقبة', 'رسيفر / DVR / NVR', 'مجمع كاميرات / سويچ'],
      },
      sizeOrGauge: { label: 'الدقة / الطول', options: ['2MP', '4MP', '5MP', '8MP', '305 متر (بوكس)', '100 متر'] },
      brand: true,
      model: true,
    },
  },
  {
    id: 'solar_materials',
    labelAr: 'الطاقة الشمسية',
    shortHintAr: 'ألواح · إنفرتر · بطاريات',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة', 'متر', 'رول'],
    fields: {
      subType: {
        label: 'النوع',
        options: ['لوح شمسي', 'إنفرتر', 'بطارية', 'منظم شحن MPPT', 'كيبل DC', 'قاطع DC'],
      },
      sizeOrGauge: {
        label: 'القدرة / السعة',
        options: ['450W', '550W', '5KW', '8KW', '200Ah', '4 ملم² DC', '6 ملم² DC', '16A DC', '32A DC'],
      },
      brand: true,
      model: true,
    },
  },
  {
    id: 'consumables',
    labelAr: 'مستهلكات',
    shortHintAr: 'شريط عزل · رابطات · براغي · كونات',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة', 'علبة', 'رول', 'لفة'],
    fields: {
      subType: {
        label: 'النوع',
        options: ['شريط عزل (تيب)', 'رابطات بلاستيك (قفيص)', 'براغي ومسامير + جوبال', 'كونات / ترمنال بلوك', 'وصلات ومجاري'],
      },
      sizeOrGauge: { label: 'المقاس', options: ['صغير', 'وسط', 'كبير', '4×30 ملم', '20 سم', '30 سم'] },
      color: { label: 'اللون', options: ['أسود', 'أحمر', 'أبيض', 'أصفر', 'أزرق', 'متعدد'] },
      brand: true,
    },
  },
  {
    id: 'tools',
    labelAr: 'العدد والأدوات',
    shortHintAr: 'أدوات ومعدات الورشة (غير مستهلكة)',
    defaultUnit: 'قطعة',
    allowedUnits: ['قطعة'],
    isToolCategory: true,
    fields: {
      subType: {
        label: 'نوع الأداة',
        options: ['مالتيميتر / كلامب ميتر', 'دريل / همر', 'كاوية لحام', 'سلك سحب (سبرنك)', 'مفكات ومعزول', 'كتر وقشارة أسلاك'],
      },
      sizeOrGauge: { label: 'القدرة / المواصفة', options: ['عادي', '20V شحن', '800W', 'TRUE RMS'] },
      brand: true,
      model: true,
    },
  },
];

export const INVENTORY_CATEGORY_MAP: Record<InventoryCategoryId, InventoryCategoryConfig> =
  INVENTORY_CATEGORIES.reduce((acc, c) => {
    acc[c.id] = c;
    return acc;
  }, {} as Record<InventoryCategoryId, InventoryCategoryConfig>);

export const ALL_UNITS: InventoryUnit[] = ['قطعة', 'متر', 'لفة', 'رول', 'علبة'];

export const SEED_INVENTORY_ITEMS: InventoryItem[] = [
  {
    id: 'inv_seed_wire_25',
    name: 'سلك سنكل 2.5 ملم² أحمر',
    category: 'wires',
    subType: 'سنكل',
    sizeOrGauge: '2.5 ملم²',
    color: 'أحمر',
    brand: 'الفنار',
    unit: 'رول',
    metersPerUnit: 100,
    stockQty: 4,
    minThreshold: 2,
    requiredQty: 6,
    buyPrice: 36000,
    sellPrice: 40000,
    supplier: 'مخزن النور للكهربائيات',
    lastPurchaseDate: new Date().toISOString().slice(0, 10),
    notes: 'للبرايز والإنارة الرئيسية',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv_seed_pipe_20',
    name: 'بوري مرن 20 ملم (لفة 50م)',
    category: 'pipes',
    subType: 'مرن',
    sizeOrGauge: '20 ملم',
    color: 'رمادي',
    brand: 'الرافدين',
    unit: 'لفة',
    metersPerUnit: 50,
    stockQty: 2,
    minThreshold: 3,
    requiredQty: 5,
    buyPrice: 14000,
    sellPrice: 16000,
    supplier: 'مخزن النور للكهربائيات',
    lastPurchaseDate: new Date().toISOString().slice(0, 10),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv_seed_junc_light',
    name: 'جكشن إنارة سقفي عميق',
    category: 'boxes',
    subType: 'جكشن إنارة',
    sizeOrGauge: 'قياسي',
    unit: 'قطعة',
    stockQty: 25,
    minThreshold: 20,
    requiredQty: 40,
    buyPrice: 750,
    sellPrice: 1000,
    supplier: 'شركة البرق للمواد',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv_seed_mcb_16',
    name: 'قاطع جوزة MCB 16A أحادي',
    category: 'breakers',
    subType: 'MCB',
    sizeOrGauge: '16A',
    polarity: '1P',
    brand: 'شنايدر',
    model: 'Acti9 iC60N',
    unit: 'قطعة',
    stockQty: 8,
    minThreshold: 6,
    requiredQty: 8,
    buyPrice: 5500,
    sellPrice: 7000,
    supplier: 'وكيل شنايدر',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'inv_seed_tool_meter',
    name: 'كلامب ميتر رقمي فحص أمبير وفولت',
    category: 'tools',
    subType: 'مالتيميتر / كلامب ميتر',
    sizeOrGauge: 'TRUE RMS',
    brand: 'UNI-T',
    model: 'UT204+',
    unit: 'قطعة',
    stockQty: 1,
    minThreshold: 1,
    requiredQty: 1,
    isTool: true,
    notes: 'عدة شخصية للورشة — أداة غير مستهلكة',
    updatedAt: new Date().toISOString(),
  },
];

export function matchCatalogItemId(
  items: InventoryItem[],
  category: InventoryCategoryId,
  name: string,
  sizeOrGauge?: string
): string | undefined {
  const lower = name.trim().toLowerCase();
  const exact = items.find(
    (it) =>
      it.category === category &&
      (it.name.trim().toLowerCase() === lower ||
        (sizeOrGauge && it.sizeOrGauge === sizeOrGauge && it.name.includes(lower.split(' ')[0])))
  );
  if (exact) return exact.id;
  return items.find((it) => it.category === category)?.id;
}

export function generateImportSuggestionsFromWorkspace(
  existingItems: InventoryItem[]
): SuggestedImportMaterial[] {
  const suggestions: SuggestedImportMaterial[] = [];

  // 1. Read Points Calculator saved/live entries
  try {
    const rawPts = localStorage.getItem('electrician_points_entries_v1');
    if (rawPts) {
      const entries = JSON.parse(rawPts) as ProjectPointEntry[];
      if (Array.isArray(entries) && entries.length > 0) {
        let switchesCount = 0;
        let socketsCount = 0;
        let fanCount = 0;
        let acBoxCount = 0;
        let breakerCount = 0;
        let pipeMeters = 0;
        let panelCount = 0;

        for (const e of entries) {
          const qty = Number(e.quantity) || 0;
          if (qty <= 0) continue;
          const label = e.nameAr || '';
          if (e.unit === 'meter' || label.includes('سنكل') || label.includes('بوري')) {
            pipeMeters += qty;
          } else if (label.includes('سبلت') || label.includes('بوكس')) {
            acBoxCount += qty;
          } else if (label.includes('مروحة')) {
            fanCount += qty;
          } else if (label.includes('جوزة') || label.includes('قاطع')) {
            breakerCount += qty;
          } else if (label.includes('بنل') || label.includes('سيركت')) {
            panelCount += qty;
          } else if (label.includes('أبراك') || label.includes('مأخذ') || label.includes('بلاك')) {
            socketsCount += qty;
          } else if (label.includes('سويچ') || label.includes('مفتاح') || label.includes('نقطة')) {
            switchesCount += qty;
          }
        }

        if (switchesCount > 0) {
          suggestions.push({
            key: 'pts_switches',
            selected: true,
            source: 'points',
            sourceLabel: 'حاسبة النقاط',
            name: 'سويچات ومفاتيح إنارة',
            category: 'points_switches',
            subType: 'سويچ',
            unit: 'قطعة',
            qty: switchesCount,
            matchedItemId: matchCatalogItemId(existingItems, 'points_switches', 'سويچ'),
          });
        }
        if (socketsCount > 0) {
          suggestions.push({
            key: 'pts_sockets',
            selected: true,
            source: 'points',
            sourceLabel: 'حاسبة النقاط',
            name: 'مآخذ وأبراك جدارية',
            category: 'points_switches',
            subType: 'أبراك (مأخذ ثلاثي)',
            unit: 'قطعة',
            qty: socketsCount,
            matchedItemId: matchCatalogItemId(existingItems, 'points_switches', 'أبراك'),
          });
        }
        if (acBoxCount > 0) {
          suggestions.push({
            key: 'pts_ac_box',
            selected: true,
            source: 'points',
            sourceLabel: 'حاسبة النقاط',
            name: 'بوكس سبلت جداري',
            category: 'boxes',
            subType: 'بوكس سبلت',
            unit: 'قطعة',
            qty: acBoxCount,
            matchedItemId: matchCatalogItemId(existingItems, 'boxes', 'بوكس سبلت'),
          });
        }
        if (fanCount > 0) {
          suggestions.push({
            key: 'pts_fans',
            selected: true,
            source: 'points',
            sourceLabel: 'حاسبة النقاط',
            name: 'جكشن مروحة سقفية',
            category: 'boxes',
            subType: 'جكشن مروحة',
            unit: 'قطعة',
            qty: fanCount,
            matchedItemId: matchCatalogItemId(existingItems, 'boxes', 'جكشن مروحة'),
          });
        }
        if (breakerCount > 0) {
          suggestions.push({
            key: 'pts_breakers',
            selected: true,
            source: 'points',
            sourceLabel: 'حاسبة النقاط',
            name: 'قواطع فرعية MCB 16A',
            category: 'breakers',
            subType: 'MCB',
            sizeOrGauge: '16A',
            unit: 'قطعة',
            qty: breakerCount,
            matchedItemId: matchCatalogItemId(existingItems, 'breakers', 'MCB', '16A'),
          });
        }
        if (panelCount > 0) {
          suggestions.push({
            key: 'pts_panel',
            selected: true,
            source: 'points',
            sourceLabel: 'حاسبة النقاط',
            name: 'صندوق لوحة توزيع 18 خط',
            category: 'panels',
            subType: 'داخلي (غاطس)',
            sizeOrGauge: '18 خط',
            unit: 'قطعة',
            qty: panelCount,
            matchedItemId: matchCatalogItemId(existingItems, 'panels', 'لوحة'),
          });
        }
        if (pipeMeters > 0) {
          suggestions.push({
            key: 'pts_pipe_m',
            selected: true,
            source: 'points',
            sourceLabel: 'حاسبة النقاط',
            name: 'بوري مرن 20 ملم',
            category: 'pipes',
            subType: 'مرن',
            sizeOrGauge: '20 ملم',
            unit: 'متر',
            qty: Math.ceil(pipeMeters),
            matchedItemId: matchCatalogItemId(existingItems, 'pipes', 'بوري', '20 ملم'),
          });
        }
      }
    }
  } catch {
    // ignore
  }

  // 2. Read Ceiling Plan live payload
  try {
    const rawCeil = localStorage.getItem('electrician_ceiling_plan_v1');
    if (rawCeil) {
      const parsed = JSON.parse(rawCeil) as {
        elements?: CeilingElement[];
        pipes?: PipePath[];
      };
      const elements = Array.isArray(parsed?.elements) ? parsed.elements : [];
      const pipes = Array.isArray(parsed?.pipes) ? parsed.pipes : [];

      let lightJunc = 0;
      let fanJunc = 0;
      let acPipes = 0;
      let wallBoxes = 0;
      let cameras = 0;
      let panels = 0;

      for (const el of elements) {
        if (el.type === 'lighting_junction' || el.type === 'trim_fixture') lightJunc += 1;
        else if (el.type === 'fan_junction') fanJunc += 1;
        else if (el.type === 'ac_pipe' || el.type === 'wall_ac_switch') acPipes += 1;
        else if (el.type === 'wall_socket' || el.type === 'wall_switch') wallBoxes += 1;
        else if (el.type === 'camera_pipe' || el.type === 'satellite_pipe') cameras += 1;
        else if (el.type === 'sub_board' || el.type === 'main_panel') panels += 1;
      }

      let powerMeters = 0;
      let signalMeters = 0;
      for (const p of pipes) {
        const len = computePolylineMeters(p.points || []);
        if (p.kind === 'power') powerMeters += len;
        else signalMeters += len;
      }

      if (lightJunc > 0) {
        suggestions.push({
          key: 'ceil_light_junc',
          selected: true,
          source: 'ceiling',
          sourceLabel: 'مخطط السقف',
          name: `${CEILING_ELEMENTS.lighting_junction.nameAr}`,
          category: 'boxes',
          subType: 'جكشن إنارة',
          unit: 'قطعة',
          qty: lightJunc,
          matchedItemId: matchCatalogItemId(existingItems, 'boxes', 'جكشن إنارة'),
        });
      }
      if (fanJunc > 0) {
        suggestions.push({
          key: 'ceil_fan_junc',
          selected: true,
          source: 'ceiling',
          sourceLabel: 'مخطط السقف',
          name: 'جكشن مروحة سقفية',
          category: 'boxes',
          subType: 'جكشن مروحة',
          unit: 'قطعة',
          qty: fanJunc,
          matchedItemId: matchCatalogItemId(existingItems, 'boxes', 'جكشن مروحة'),
        });
      }
      if (wallBoxes > 0) {
        suggestions.push({
          key: 'ceil_wall_boxes',
          selected: true,
          source: 'ceiling',
          sourceLabel: 'مخطط السقف',
          name: 'علبة جوزة ومفاتيح جدارية',
          category: 'boxes',
          subType: 'علبة جوزة',
          unit: 'قطعة',
          qty: wallBoxes,
          matchedItemId: matchCatalogItemId(existingItems, 'boxes', 'علبة جوزة'),
        });
      }
      if (acPipes > 0) {
        suggestions.push({
          key: 'ceil_ac',
          selected: true,
          source: 'ceiling',
          sourceLabel: 'مخطط السقف',
          name: 'بوكس سبلت (من مخطط السقف)',
          category: 'boxes',
          subType: 'بوكس سبلت',
          unit: 'قطعة',
          qty: acPipes,
          matchedItemId: matchCatalogItemId(existingItems, 'boxes', 'بوكس سبلت'),
        });
      }
      if (powerMeters > 0) {
        const roundedPipeM = Math.ceil(powerMeters);
        suggestions.push({
          key: 'ceil_pipe_power',
          selected: true,
          source: 'ceiling',
          sourceLabel: 'مخطط السقف',
          name: 'بوري سقفي 20 ملم (مسارات القدرة)',
          category: 'pipes',
          subType: 'مرن',
          sizeOrGauge: '20 ملم',
          unit: 'متر',
          qty: roundedPipeM,
          matchedItemId: matchCatalogItemId(existingItems, 'pipes', 'بوري', '20 ملم'),
        });
        suggestions.push({
          key: 'ceil_wire_power',
          selected: true,
          source: 'ceiling',
          sourceLabel: 'مخطط السقف',
          name: 'سلك سنكل 2.5 ملم² (تقدير 2× مسار السقف)',
          category: 'wires',
          subType: 'سنكل',
          sizeOrGauge: '2.5 ملم²',
          unit: 'متر',
          qty: Math.ceil(roundedPipeM * 2),
          matchedItemId: matchCatalogItemId(existingItems, 'wires', 'سلك', '2.5 ملم²'),
        });
      }
      if (signalMeters > 0) {
        suggestions.push({
          key: 'ceil_pipe_sig',
          selected: true,
          source: 'ceiling',
          sourceLabel: 'مخطط السقف',
          name: 'بوري إشارة 16 ملم (ستلايت/كاميرات)',
          category: 'pipes',
          subType: 'مرن',
          sizeOrGauge: '16 ملم',
          unit: 'متر',
          qty: Math.ceil(signalMeters),
          matchedItemId: matchCatalogItemId(existingItems, 'pipes', 'بوري', '16 ملم'),
        });
      }
      if (cameras > 0) {
        suggestions.push({
          key: 'ceil_cctv',
          selected: true,
          source: 'ceiling',
          sourceLabel: 'مخطط السقف',
          name: 'نقاط كيبل كاميرات وستلايت',
          category: 'telecom_cctv',
          subType: 'كيبل ستلايت (RG6)',
          unit: 'متر',
          qty: cameras * 15,
          matchedItemId: matchCatalogItemId(existingItems, 'telecom_cctv', 'كيبل'),
        });
      }
      if (panels > 0) {
        suggestions.push({
          key: 'ceil_panel',
          selected: true,
          source: 'ceiling',
          sourceLabel: 'مخطط السقف',
          name: 'لوحة توزيع وبوكس بنل',
          category: 'panels',
          subType: 'داخلي (غاطس)',
          unit: 'قطعة',
          qty: panels,
          matchedItemId: matchCatalogItemId(existingItems, 'panels', 'لوحة'),
        });
      }
    }
  } catch {
    // ignore
  }

  return suggestions;
}
