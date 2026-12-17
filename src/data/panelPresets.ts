import { DEFAULT_PANEL_ACCESSORIES } from './panelCatalog';
import { PanelSavedPayload } from '../types/panel';

export interface PanelExamplePreset {
  id: string;
  titleAr: string;
  subtitleAr: string;
  payload: PanelSavedPayload;
}

export const PANEL_EXAMPLES: PanelExamplePreset[] = [
  {
    id: 'panel_home_18',
    titleAr: 'بدي سيركت منزل 18 خط (قياسي)',
    subtitleAr: 'قاطع رئيسي + إيرث لكج + حماية فولتية + إنارة وبرايز وسبالت',
    payload: {
      titleAr: 'بدي سيركت منزل قياسي 18 خط',
      boardKind: 'home_db',
      mountType: 'flush',
      totalSlots: 18,
      modules: [
        { id: 'pm_h1', type: 'main_mcb_2p', railIndex: 0, circuitName: 'قاطع رئيسي', ratedAmps: 63, wireMm2: 16, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_h2', type: 'rccb_2p', railIndex: 0, circuitName: 'إيرث لكج 30mA', ratedAmps: 63, wireMm2: 10, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_h3', type: 'voltage_guard', railIndex: 0, circuitName: 'حماية الفولتية', ratedAmps: 63, wireMm2: 10, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_h4', type: 'mcb_1p_10a', railIndex: 0, circuitName: 'إنارة الطابق', ratedAmps: 10, wireMm2: 1.5, estimatedLoadAmps: 4, phase: 'L1', on: true },
        { id: 'pm_h5', type: 'mcb_1p_16a', railIndex: 0, circuitName: 'برايز الغرف', ratedAmps: 16, wireMm2: 2.5, estimatedLoadAmps: 8, phase: 'L1', on: true },
        { id: 'pm_h6', type: 'mcb_1p_20a', railIndex: 1, circuitName: 'مطبخ وكيزر', ratedAmps: 20, wireMm2: 4, estimatedLoadAmps: 11, phase: 'L1', on: true },
        { id: 'pm_h7', type: 'mcb_1p_25a', railIndex: 1, circuitName: 'سبلت الصالة 2 طن', ratedAmps: 25, wireMm2: 4, estimatedLoadAmps: 12, phase: 'L1', on: true },
        { id: 'pm_h8', type: 'mcb_1p_25a', railIndex: 1, circuitName: 'سبلت النوم', ratedAmps: 25, wireMm2: 4, estimatedLoadAmps: 10, phase: 'L1', on: true },
      ],
      hasNeutralBar: true,
      hasEarthBar: true,
      hasCombBusbar: true,
      customAccessories: DEFAULT_PANEL_ACCESSORIES.map((a) => ({ ...a })),
    },
  },
  {
    id: 'panel_ats_changeover',
    titleAr: 'لوحة تحويل أوتوماتيك ATS (وطني / مولدة)',
    subtitleAr: 'تحويل تلقائي مع كونتكتر وميتر فولت وأمبير وحماية',
    payload: {
      titleAr: 'لوحة تحويل ATS وطني ومولدة',
      boardKind: 'main_ats',
      mountType: 'surface_ip65',
      totalSlots: 24,
      modules: [
        { id: 'pm_a1', type: 'main_mcb_2p', railIndex: 0, circuitName: 'دخول الخط الوطني', ratedAmps: 63, wireMm2: 16, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_a2', type: 'main_mcb_2p', railIndex: 0, circuitName: 'دخول المولدة', ratedAmps: 40, wireMm2: 10, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_a3', type: 'ats_changeover', railIndex: 0, circuitName: 'جهاز التحويل ATS', ratedAmps: 63, wireMm2: 10, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_a4', type: 'voltage_guard', railIndex: 1, circuitName: 'حماية الفولتية', ratedAmps: 63, wireMm2: 10, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_a5', type: 'digital_meter', railIndex: 1, circuitName: 'قراءة V / A', ratedAmps: 100, wireMm2: 1.5, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_a6', type: 'pilot_lamp', railIndex: 1, circuitName: 'إشارة وطني', ratedAmps: 1, wireMm2: 1.5, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_a7', type: 'mcb_1p_16a', railIndex: 1, circuitName: 'خط المنزل العام', ratedAmps: 16, wireMm2: 2.5, estimatedLoadAmps: 9, phase: 'L1', on: true },
        { id: 'pm_a8', type: 'mcb_1p_25a', railIndex: 1, circuitName: 'خط التكييف الثقيل', ratedAmps: 25, wireMm2: 4, estimatedLoadAmps: 12, phase: 'L1', on: true },
      ],
      hasNeutralBar: true,
      hasEarthBar: true,
      hasCombBusbar: true,
      customAccessories: DEFAULT_PANEL_ACCESSORIES.map((a) => ({ ...a })),
    },
  },
  {
    id: 'panel_3ph_workshop',
    titleAr: 'لوحة توزيع ثلاثية الطور 3-Phase (ورشة)',
    subtitleAr: 'قاطع رباعي 4P + ريلي فازات + إيرث لكج رباعي + توزيع متوازن L1/L2/L3',
    payload: {
      titleAr: 'لوحة توزيع ثلاثية 3-Phase',
      boardKind: 'industrial_3p',
      mountType: 'surface_ip65',
      totalSlots: 24,
      modules: [
        { id: 'pm_3p1', type: 'main_mcb_4p', railIndex: 0, circuitName: 'رئيسي 3 فيز 4P', ratedAmps: 63, wireMm2: 16, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_3p2', type: 'rccb_4p', railIndex: 0, circuitName: 'تفاضلي رباعي 4P', ratedAmps: 63, wireMm2: 16, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_3p3', type: 'phase_relay', railIndex: 0, circuitName: 'ريلي تعاقب الفازات', ratedAmps: 10, wireMm2: 1.5, estimatedLoadAmps: 0, phase: 'L1', on: true },
        { id: 'pm_3p4', type: 'mcb_3p_32a', railIndex: 1, circuitName: 'محرك رئيسي 3P', ratedAmps: 32, wireMm2: 6, estimatedLoadAmps: 14, phase: 'L1', on: true },
        { id: 'pm_3p5', type: 'mcb_1p_16a', railIndex: 1, circuitName: 'تغذية فاز L1', ratedAmps: 16, wireMm2: 2.5, estimatedLoadAmps: 8, phase: 'L1', on: true },
        { id: 'pm_3p6', type: 'mcb_1p_16a', railIndex: 1, circuitName: 'تغذية فاز L2', ratedAmps: 16, wireMm2: 2.5, estimatedLoadAmps: 9, phase: 'L2', on: true },
        { id: 'pm_3p7', type: 'mcb_1p_16a', railIndex: 1, circuitName: 'تغذية فاز L3', ratedAmps: 16, wireMm2: 2.5, estimatedLoadAmps: 8, phase: 'L3', on: true },
      ],
      hasNeutralBar: true,
      hasEarthBar: true,
      hasCombBusbar: true,
      customAccessories: DEFAULT_PANEL_ACCESSORIES.map((a) => ({ ...a })),
    },
  },
];
