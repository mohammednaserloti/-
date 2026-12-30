import {
  SolarAppliancePreset,
  SolarAssumptions,
  SolarBuilderNode,
  SolarBuilderWire,
  SolarLoadItem,
} from '../types/solar';

export const SOLAR_APPLIANCE_PRESETS: SolarAppliancePreset[] = [
  { id: 'led_lamp', nameAr: 'مصباح LED', defaultWatts: 15, defaultHours: 6, surgeMultiplier: 1, categoryAr: 'إنارة' },
  { id: 'tv', nameAr: 'تلفاز', defaultWatts: 100, defaultHours: 5, surgeMultiplier: 1, categoryAr: 'منزل' },
  { id: 'router', nameAr: 'راوتر وشواحن', defaultWatts: 25, defaultHours: 12, surgeMultiplier: 1, categoryAr: 'اتصالات' },
  { id: 'fan', nameAr: 'مروحة', defaultWatts: 65, defaultHours: 8, surgeMultiplier: 1.5, categoryAr: 'تهوية' },
  { id: 'fridge', nameAr: 'ثلاجة منزلية', defaultWatts: 150, defaultHours: 10, surgeMultiplier: 3, categoryAr: 'تبريد' },
  { id: 'washer', nameAr: 'غسالة', defaultWatts: 500, defaultHours: 1.5, surgeMultiplier: 2, categoryAr: 'منزل' },
  { id: 'pump', nameAr: 'مضخة ماء (1 حصان)', defaultWatts: 750, defaultHours: 1.5, surgeMultiplier: 3, categoryAr: 'محركات' },
  { id: 'ac_inv', nameAr: 'مكيف إنفرتر (1 طن)', defaultWatts: 1000, defaultHours: 5, surgeMultiplier: 1.5, categoryAr: 'تكييف' },
];

export const DEFAULT_SOLAR_ASSUMPTIONS: SolarAssumptions = {
  sunHours: 5,
  systemLossPercent: 20,
  dodPercent: 50,
  autonomyDays: 1,
  autoVoltage: true,
  systemVoltage: 24,
  panelWatts: 550,
  panelVmp: 41.5,
  panelVoc: 49.8,
  batteryVolts: 12,
  batteryAh: 200,
  batteryType: 'gel',
  pvCableLengthM: 15,
  batteryCableLengthM: 2,
};

export interface SolarSystemTemplate {
  id: string;
  titleAr: string;
  loads: SolarLoadItem[];
}

export const SOLAR_TEMPLATES: SolarSystemTemplate[] = [
  {
    id: 'tpl_basic',
    titleAr: 'غرفة / استراحة بسيطة',
    loads: [
      { id: 'l1', nameAr: 'مصباح LED', watts: 15, quantity: 4, hoursPerDay: 6, dayHours: 1, nightHours: 5, surgeMultiplier: 1 },
      { id: 'l2', nameAr: 'تلفاز', watts: 100, quantity: 1, hoursPerDay: 5, dayHours: 2, nightHours: 3, surgeMultiplier: 1 },
      { id: 'l3', nameAr: 'راوتر وشواحن', watts: 25, quantity: 1, hoursPerDay: 14, dayHours: 6, nightHours: 8, surgeMultiplier: 1 },
      { id: 'l4', nameAr: 'مروحة', watts: 65, quantity: 1, hoursPerDay: 8, dayHours: 4, nightHours: 4, surgeMultiplier: 1.5 },
    ],
  },
  {
    id: 'tpl_home',
    titleAr: 'منزل متوسط (مع ثلاجة)',
    loads: [
      { id: 'h1', nameAr: 'مصباح LED', watts: 15, quantity: 8, hoursPerDay: 6, dayHours: 1, nightHours: 5, surgeMultiplier: 1 },
      { id: 'h2', nameAr: 'ثلاجة منزلية', watts: 150, quantity: 1, hoursPerDay: 10, dayHours: 5, nightHours: 5, surgeMultiplier: 3 },
      { id: 'h3', nameAr: 'تلفاز', watts: 100, quantity: 1, hoursPerDay: 5, dayHours: 2, nightHours: 3, surgeMultiplier: 1 },
      { id: 'h4', nameAr: 'غسالة', watts: 500, quantity: 1, hoursPerDay: 1.5, dayHours: 1.5, nightHours: 0, surgeMultiplier: 2 },
      { id: 'h5', nameAr: 'راوتر وشواحن', watts: 25, quantity: 1, hoursPerDay: 16, dayHours: 8, nightHours: 8, surgeMultiplier: 1 },
    ],
  },
  {
    id: 'tpl_heavy',
    titleAr: 'منزل / ورشة (مكيف + مضخة)',
    loads: [
      { id: 'w1', nameAr: 'مصباح LED', watts: 18, quantity: 10, hoursPerDay: 6, dayHours: 1, nightHours: 5, surgeMultiplier: 1 },
      { id: 'w2', nameAr: 'ثلاجة منزلية', watts: 160, quantity: 1, hoursPerDay: 10, dayHours: 5, nightHours: 5, surgeMultiplier: 3 },
      { id: 'w3', nameAr: 'مكيف إنفرتر (1 طن)', watts: 1000, quantity: 1, hoursPerDay: 6, dayHours: 4, nightHours: 2, surgeMultiplier: 1.5 },
      { id: 'w4', nameAr: 'مضخة ماء (1 حصان)', watts: 750, quantity: 1, hoursPerDay: 1.5, dayHours: 1, nightHours: 0.5, surgeMultiplier: 3 },
    ],
  },
];

export interface SolarBuilderExample {
  id: string;
  titleAr: string;
  nodes: SolarBuilderNode[];
  wires: SolarBuilderWire[];
}

export const SOLAR_BUILDER_EXAMPLES: SolarBuilderExample[] = [
  {
    id: 'solar_ex_home_hybrid',
    titleAr: 'منظومة منزلية هجينة 5kVA',
    nodes: [
      { id: 'n_pv', type: 'pv_panel', x: 70, y: 40, label: 'ألواح 2×550W', volts: 48, watts: 1100 },
      { id: 'n_dc_mcb', type: 'dc_breaker', x: 87, y: 185, label: 'قاطع DC 32A', amps: 32, closed: true },
      { id: 'n_bat', type: 'battery', x: 375, y: 45, label: 'بطاريات 24V', volts: 24, amps: 200 },
      { id: 'n_fuse', type: 'dc_fuse', x: 265, y: 78, label: 'فيوز 150A', amps: 150, closed: true },
      { id: 'n_inv', type: 'hybrid_inverter', x: 195, y: 295, label: 'إنفرتر هجين 5kVA', watts: 5000, volts: 24 },
      { id: 'n_ac_mcb', type: 'ac_breaker', x: 228, y: 455, label: 'قاطع AC 25A', amps: 25, closed: true },
      { id: 'n_load', type: 'ac_load', x: 219, y: 585, label: 'أحمال المنزل', watts: 1200, volts: 230 },
    ],
    wires: [
      { id: 'sw1', fromNodeId: 'n_pv', fromTermId: 'PV+', toNodeId: 'n_dc_mcb', toTermId: 'IN+', color: '#dc2626' },
      { id: 'sw2', fromNodeId: 'n_pv', fromTermId: 'PV-', toNodeId: 'n_dc_mcb', toTermId: 'IN-', color: '#1e293b' },
      { id: 'sw3', fromNodeId: 'n_dc_mcb', fromTermId: 'OUT+', toNodeId: 'n_inv', toTermId: 'PV+', color: '#dc2626' },
      { id: 'sw4', fromNodeId: 'n_dc_mcb', fromTermId: 'OUT-', toNodeId: 'n_inv', toTermId: 'PV-', color: '#1e293b' },
      { id: 'sw5', fromNodeId: 'n_bat', fromTermId: 'B+', toNodeId: 'n_fuse', toTermId: 'OUT', color: '#dc2626' },
      { id: 'sw6', fromNodeId: 'n_fuse', fromTermId: 'IN', toNodeId: 'n_inv', toTermId: 'B+', color: '#dc2626' },
      { id: 'sw7', fromNodeId: 'n_bat', fromTermId: 'B-', toNodeId: 'n_inv', toTermId: 'B-', color: '#1e293b' },
      { id: 'sw8', fromNodeId: 'n_inv', fromTermId: 'AC_L', toNodeId: 'n_ac_mcb', toTermId: 'L_IN', color: '#d97706' },
      { id: 'sw9', fromNodeId: 'n_inv', fromTermId: 'AC_N', toNodeId: 'n_ac_mcb', toTermId: 'N_IN', color: '#0284c7' },
      { id: 'sw10', fromNodeId: 'n_ac_mcb', fromTermId: 'L_OUT', toNodeId: 'n_load', toTermId: 'L', color: '#d97706' },
      { id: 'sw11', fromNodeId: 'n_ac_mcb', fromTermId: 'N_OUT', toNodeId: 'n_load', toTermId: 'N', color: '#0284c7' },
    ],
  },
  {
    id: 'solar_ex_mppt_room',
    titleAr: 'منظم MPPT وإنارة + إنفرتر 24V',
    nodes: [
      { id: 'r_pv', type: 'pv_panel', x: 75, y: 40, label: 'لوح 550W', volts: 42, watts: 550 },
      { id: 'r_dcmcb', type: 'dc_breaker', x: 92, y: 175, label: 'قاطع DC 20A', amps: 20, closed: true },
      { id: 'r_mppt', type: 'mppt', x: 195, y: 290, label: 'منظم شحن MPPT', volts: 24, amps: 60 },
      { id: 'r_bat', type: 'battery', x: 380, y: 120, label: 'بطارية 200Ah', volts: 24, amps: 200 },
      { id: 'r_dcload', type: 'dc_load', x: 95, y: 455, label: 'إنارة DC 24V', watts: 120, volts: 24 },
      { id: 'r_inv', type: 'inverter_dc_ac', x: 370, y: 310, label: 'إنفرتر 3000W', watts: 3000, volts: 24 },
      { id: 'r_acload', type: 'ac_load', x: 380, y: 470, label: 'حمل منزلي 230V', watts: 600, volts: 230 },
    ],
    wires: [
      { id: 'rw1', fromNodeId: 'r_pv', fromTermId: 'PV+', toNodeId: 'r_dcmcb', toTermId: 'IN+', color: '#dc2626' },
      { id: 'rw2', fromNodeId: 'r_pv', fromTermId: 'PV-', toNodeId: 'r_dcmcb', toTermId: 'IN-', color: '#1e293b' },
      { id: 'rw3', fromNodeId: 'r_dcmcb', fromTermId: 'OUT+', toNodeId: 'r_mppt', toTermId: 'PV+', color: '#dc2626' },
      { id: 'rw4', fromNodeId: 'r_dcmcb', fromTermId: 'OUT-', toNodeId: 'r_mppt', toTermId: 'PV-', color: '#1e293b' },
      { id: 'rw5', fromNodeId: 'r_bat', fromTermId: 'B+', toNodeId: 'r_mppt', toTermId: 'B+', color: '#dc2626' },
      { id: 'rw6', fromNodeId: 'r_bat', fromTermId: 'B-', toNodeId: 'r_mppt', toTermId: 'B-', color: '#1e293b' },
      { id: 'rw7', fromNodeId: 'r_mppt', fromTermId: 'L+', toNodeId: 'r_dcload', toTermId: '+', color: '#dc2626' },
      { id: 'rw8', fromNodeId: 'r_mppt', fromTermId: 'L-', toNodeId: 'r_dcload', toTermId: '-', color: '#1e293b' },
      { id: 'rw9', fromNodeId: 'r_bat', fromTermId: 'B+', toNodeId: 'r_inv', toTermId: 'B+', color: '#dc2626' },
      { id: 'rw10', fromNodeId: 'r_bat', fromTermId: 'B-', toNodeId: 'r_inv', toTermId: 'B-', color: '#1e293b' },
      { id: 'rw11', fromNodeId: 'r_inv', fromTermId: 'AC_L', toNodeId: 'r_acload', toTermId: 'L', color: '#d97706' },
      { id: 'rw12', fromNodeId: 'r_inv', fromTermId: 'AC_N', toNodeId: 'r_acload', toTermId: 'N', color: '#0284c7' },
    ],
  },
  {
    id: 'solar_ex_full_spd_ats',
    titleAr: 'منظومة محمية (SPD + ATS)',
    nodes: [
      { id: 'f_pv', type: 'pv_panel', x: 64, y: 36, label: 'ألواح 4×550W', volts: 48, watts: 2200 },
      { id: 'f_spd', type: 'dc_spd', x: 224, y: 148, label: 'SPD 600V', volts: 600 },
      { id: 'f_dcmcb', type: 'dc_breaker', x: 82, y: 172, label: 'قاطع DC 40A', amps: 40, closed: true },
      { id: 'f_bat', type: 'battery', x: 430, y: 40, label: 'بطاريات 48V', volts: 48, amps: 200 },
      { id: 'f_fuse', type: 'dc_fuse', x: 330, y: 80, label: 'فيوز 150A', amps: 150, closed: true },
      { id: 'f_inv', type: 'hybrid_inverter', x: 205, y: 290, label: 'إنفرتر هجين 5kW', watts: 5000, volts: 48 },
      { id: 'f_ats', type: 'ats', x: 218, y: 438, label: 'محول ATS 63A', amps: 63 },
      { id: 'f_acmcb', type: 'ac_breaker', x: 405, y: 438, label: 'قاطع AC 32A', amps: 32, closed: true },
      { id: 'f_load', type: 'ac_load', x: 396, y: 565, label: 'أحمال المنزل', watts: 1800, volts: 230 },
    ],
    wires: [
      { id: 'fw1', fromNodeId: 'f_pv', fromTermId: 'PV+', toNodeId: 'f_dcmcb', toTermId: 'IN+', color: '#dc2626' },
      { id: 'fw2', fromNodeId: 'f_pv', fromTermId: 'PV-', toNodeId: 'f_dcmcb', toTermId: 'IN-', color: '#1e293b' },
      { id: 'fw3', fromNodeId: 'f_pv', fromTermId: 'PV+', toNodeId: 'f_spd', toTermId: '+', color: '#dc2626' },
      { id: 'fw4', fromNodeId: 'f_pv', fromTermId: 'PV-', toNodeId: 'f_spd', toTermId: '-', color: '#1e293b' },
      { id: 'fw5', fromNodeId: 'f_dcmcb', fromTermId: 'OUT+', toNodeId: 'f_inv', toTermId: 'PV+', color: '#dc2626' },
      { id: 'fw6', fromNodeId: 'f_dcmcb', fromTermId: 'OUT-', toNodeId: 'f_inv', toTermId: 'PV-', color: '#1e293b' },
      { id: 'fw7', fromNodeId: 'f_bat', fromTermId: 'B+', toNodeId: 'f_fuse', toTermId: 'OUT', color: '#dc2626' },
      { id: 'fw8', fromNodeId: 'f_fuse', fromTermId: 'IN', toNodeId: 'f_inv', toTermId: 'B+', color: '#dc2626' },
      { id: 'fw9', fromNodeId: 'f_bat', fromTermId: 'B-', toNodeId: 'f_inv', toTermId: 'B-', color: '#1e293b' },
      { id: 'fw10', fromNodeId: 'f_inv', fromTermId: 'AC_L', toNodeId: 'f_ats', toTermId: 'S_L', color: '#d97706' },
      { id: 'fw11', fromNodeId: 'f_inv', fromTermId: 'AC_N', toNodeId: 'f_ats', toTermId: 'S_N', color: '#0284c7' },
      { id: 'fw12', fromNodeId: 'f_ats', fromTermId: 'OUT_L', toNodeId: 'f_acmcb', toTermId: 'L_IN', color: '#d97706' },
      { id: 'fw13', fromNodeId: 'f_ats', fromTermId: 'OUT_N', toNodeId: 'f_acmcb', toTermId: 'N_IN', color: '#0284c7' },
      { id: 'fw14', fromNodeId: 'f_acmcb', fromTermId: 'L_OUT', toNodeId: 'f_load', toTermId: 'L', color: '#d97706' },
      { id: 'fw15', fromNodeId: 'f_acmcb', fromTermId: 'N_OUT', toNodeId: 'f_load', toTermId: 'N', color: '#0284c7' },
    ],
  },
  {
    id: 'solar_ex_camping_12v',
    titleAr: 'منظومة 12V للتخييم والكرفان',
    nodes: [
      { id: 'c_pv', type: 'pv_panel', x: 75, y: 40, label: 'لوح 200W', volts: 18, watts: 200 },
      { id: 'c_mppt', type: 'mppt', x: 195, y: 195, label: 'منظم MPPT 20A', volts: 12, amps: 20 },
      { id: 'c_bat', type: 'battery', x: 375, y: 45, label: 'بطارية 12V 100Ah', volts: 12, amps: 100 },
      { id: 'c_fuse', type: 'dc_fuse', x: 265, y: 80, label: 'فيوز 30A', amps: 30, closed: true },
      { id: 'c_dcload', type: 'dc_load', x: 85, y: 375, label: 'إنارة + راوتر 12V', watts: 60, volts: 12 },
      { id: 'c_inv', type: 'inverter_dc_ac', x: 365, y: 270, label: 'إنفرتر 600W', watts: 600, volts: 12 },
      { id: 'c_acload', type: 'ac_load', x: 375, y: 430, label: 'شواحن + تلفاز', watts: 180, volts: 230 },
    ],
    wires: [
      { id: 'cw1', fromNodeId: 'c_pv', fromTermId: 'PV+', toNodeId: 'c_mppt', toTermId: 'PV+', color: '#dc2626' },
      { id: 'cw2', fromNodeId: 'c_pv', fromTermId: 'PV-', toNodeId: 'c_mppt', toTermId: 'PV-', color: '#1e293b' },
      { id: 'cw3', fromNodeId: 'c_bat', fromTermId: 'B+', toNodeId: 'c_fuse', toTermId: 'OUT', color: '#dc2626' },
      { id: 'cw4', fromNodeId: 'c_fuse', fromTermId: 'IN', toNodeId: 'c_mppt', toTermId: 'B+', color: '#dc2626' },
      { id: 'cw5', fromNodeId: 'c_bat', fromTermId: 'B-', toNodeId: 'c_mppt', toTermId: 'B-', color: '#1e293b' },
      { id: 'cw6', fromNodeId: 'c_mppt', fromTermId: 'L+', toNodeId: 'c_dcload', toTermId: '+', color: '#dc2626' },
      { id: 'cw7', fromNodeId: 'c_mppt', fromTermId: 'L-', toNodeId: 'c_dcload', toTermId: '-', color: '#1e293b' },
      { id: 'cw8', fromNodeId: 'c_bat', fromTermId: 'B+', toNodeId: 'c_inv', toTermId: 'B+', color: '#dc2626' },
      { id: 'cw9', fromNodeId: 'c_bat', fromTermId: 'B-', toNodeId: 'c_inv', toTermId: 'B-', color: '#1e293b' },
      { id: 'cw10', fromNodeId: 'c_inv', fromTermId: 'AC_L', toNodeId: 'c_acload', toTermId: 'L', color: '#d97706' },
      { id: 'cw11', fromNodeId: 'c_inv', fromTermId: 'AC_N', toNodeId: 'c_acload', toTermId: 'N', color: '#0284c7' },
    ],
  },
  {
    id: 'solar_ex_pump_48v',
    titleAr: 'مضخة ماء زراعية بالطاقة الشمسية',
    nodes: [
      { id: 'p_pv', type: 'pv_panel', x: 70, y: 36, label: 'ألواح 6×550W', volts: 48, watts: 3300 },
      { id: 'p_spd', type: 'dc_spd', x: 245, y: 40, label: 'SPD 600V', volts: 600 },
      { id: 'p_mcb', type: 'dc_breaker', x: 88, y: 175, label: 'قاطع DC 40A', amps: 40, closed: true },
      { id: 'p_inv', type: 'hybrid_inverter', x: 185, y: 300, label: 'إنفرتر مضخة 4kW', watts: 4000, volts: 48 },
      { id: 'p_acmcb', type: 'ac_breaker', x: 218, y: 455, label: 'قاطع AC 20A', amps: 20, closed: true },
      { id: 'p_load', type: 'ac_load', x: 208, y: 585, label: 'مضخة غاطسة 2HP', watts: 1500, volts: 230 },
    ],
    wires: [
      { id: 'pw1', fromNodeId: 'p_pv', fromTermId: 'PV+', toNodeId: 'p_spd', toTermId: '+', color: '#dc2626' },
      { id: 'pw2', fromNodeId: 'p_pv', fromTermId: 'PV-', toNodeId: 'p_spd', toTermId: '-', color: '#1e293b' },
      { id: 'pw3', fromNodeId: 'p_pv', fromTermId: 'PV+', toNodeId: 'p_mcb', toTermId: 'IN+', color: '#dc2626' },
      { id: 'pw4', fromNodeId: 'p_pv', fromTermId: 'PV-', toNodeId: 'p_mcb', toTermId: 'IN-', color: '#1e293b' },
      { id: 'pw5', fromNodeId: 'p_mcb', fromTermId: 'OUT+', toNodeId: 'p_inv', toTermId: 'PV+', color: '#dc2626' },
      { id: 'pw6', fromNodeId: 'p_mcb', fromTermId: 'OUT-', toNodeId: 'p_inv', toTermId: 'PV-', color: '#1e293b' },
      { id: 'pw7', fromNodeId: 'p_inv', fromTermId: 'AC_L', toNodeId: 'p_acmcb', toTermId: 'L_IN', color: '#d97706' },
      { id: 'pw8', fromNodeId: 'p_inv', fromTermId: 'AC_N', toNodeId: 'p_acmcb', toTermId: 'N_IN', color: '#0284c7' },
      { id: 'pw9', fromNodeId: 'p_acmcb', fromTermId: 'L_OUT', toNodeId: 'p_load', toTermId: 'L', color: '#d97706' },
      { id: 'pw10', fromNodeId: 'p_acmcb', fromTermId: 'N_OUT', toNodeId: 'p_load', toTermId: 'N', color: '#0284c7' },
    ],
  },
  {
    id: 'solar_ex_street_lighting',
    titleAr: 'منظومة إنارة حديقة وشوارع DC 24V',
    nodes: [
      { id: 's_pv', type: 'pv_panel', x: 75, y: 40, label: 'لوح 400W', volts: 36, watts: 400 },
      { id: 's_mcb', type: 'dc_breaker', x: 92, y: 175, label: 'قاطع DC 16A', amps: 16, closed: true },
      { id: 's_mppt', type: 'mppt', x: 195, y: 285, label: 'منظم شحن 30A', volts: 24, amps: 30 },
      { id: 's_bat', type: 'battery', x: 375, y: 120, label: 'بطاريتان 24V 150Ah', volts: 24, amps: 150 },
      { id: 's_fuse', type: 'dc_fuse', x: 270, y: 150, label: 'فيوز 40A', amps: 40, closed: true },
      { id: 's_dcload', type: 'dc_load', x: 195, y: 465, label: 'كشافات LED 24V', watts: 180, volts: 24 },
    ],
    wires: [
      { id: 'sl1', fromNodeId: 's_pv', fromTermId: 'PV+', toNodeId: 's_mcb', toTermId: 'IN+', color: '#dc2626' },
      { id: 'sl2', fromNodeId: 's_pv', fromTermId: 'PV-', toNodeId: 's_mcb', toTermId: 'IN-', color: '#1e293b' },
      { id: 'sl3', fromNodeId: 's_mcb', fromTermId: 'OUT+', toNodeId: 's_mppt', toTermId: 'PV+', color: '#dc2626' },
      { id: 'sl4', fromNodeId: 's_mcb', fromTermId: 'OUT-', toNodeId: 's_mppt', toTermId: 'PV-', color: '#1e293b' },
      { id: 'sl5', fromNodeId: 's_bat', fromTermId: 'B+', toNodeId: 's_fuse', toTermId: 'OUT', color: '#dc2626' },
      { id: 'sl6', fromNodeId: 's_fuse', fromTermId: 'IN', toNodeId: 's_mppt', toTermId: 'B+', color: '#dc2626' },
      { id: 'sl7', fromNodeId: 's_bat', fromTermId: 'B-', toNodeId: 's_mppt', toTermId: 'B-', color: '#1e293b' },
      { id: 'sl8', fromNodeId: 's_mppt', fromTermId: 'L+', toNodeId: 's_dcload', toTermId: '+', color: '#dc2626' },
      { id: 'sl9', fromNodeId: 's_mppt', fromTermId: 'L-', toNodeId: 's_dcload', toTermId: '-', color: '#1e293b' },
    ],
  },
  {
    id: 'solar_ex_dual_hybrid_8kw',
    titleAr: 'منظومة منزل كبير 8kW (ألواح + بطاريات + حماية)',
    nodes: [
      { id: 'd_pv', type: 'pv_panel', x: 64, y: 36, label: 'ألواح 8×550W', volts: 48, watts: 4400 },
      { id: 'd_spd', type: 'dc_spd', x: 224, y: 148, label: 'SPD 1000V', volts: 1000 },
      { id: 'd_dcmcb', type: 'dc_breaker', x: 82, y: 172, label: 'قاطع DC 63A', amps: 63, closed: true },
      { id: 'd_bat', type: 'battery', x: 430, y: 40, label: 'ليثيوم 48V 300Ah', volts: 48, amps: 300 },
      { id: 'd_fuse', type: 'dc_fuse', x: 330, y: 80, label: 'فيوز 200A', amps: 200, closed: true },
      { id: 'd_inv', type: 'hybrid_inverter', x: 205, y: 290, label: 'إنفرتر هجين 8kW', watts: 8000, volts: 48 },
      { id: 'd_acmcb', type: 'ac_breaker', x: 238, y: 448, label: 'قاطع AC 40A', amps: 40, closed: true },
      { id: 'd_ats', type: 'ats', x: 398, y: 448, label: 'ATS 63A', amps: 63 },
      { id: 'd_load', type: 'ac_load', x: 392, y: 580, label: 'أحمال المنزل الكلية', watts: 3500, volts: 230 },
    ],
    wires: [
      { id: 'dw1', fromNodeId: 'd_pv', fromTermId: 'PV+', toNodeId: 'd_dcmcb', toTermId: 'IN+', color: '#dc2626' },
      { id: 'dw2', fromNodeId: 'd_pv', fromTermId: 'PV-', toNodeId: 'd_dcmcb', toTermId: 'IN-', color: '#1e293b' },
      { id: 'dw3', fromNodeId: 'd_pv', fromTermId: 'PV+', toNodeId: 'd_spd', toTermId: '+', color: '#dc2626' },
      { id: 'dw4', fromNodeId: 'd_pv', fromTermId: 'PV-', toNodeId: 'd_spd', toTermId: '-', color: '#1e293b' },
      { id: 'dw5', fromNodeId: 'd_dcmcb', fromTermId: 'OUT+', toNodeId: 'd_inv', toTermId: 'PV+', color: '#dc2626' },
      { id: 'dw6', fromNodeId: 'd_dcmcb', fromTermId: 'OUT-', toNodeId: 'd_inv', toTermId: 'PV-', color: '#1e293b' },
      { id: 'dw7', fromNodeId: 'd_bat', fromTermId: 'B+', toNodeId: 'd_fuse', toTermId: 'OUT', color: '#dc2626' },
      { id: 'dw8', fromNodeId: 'd_fuse', fromTermId: 'IN', toNodeId: 'd_inv', toTermId: 'B+', color: '#dc2626' },
      { id: 'dw9', fromNodeId: 'd_bat', fromTermId: 'B-', toNodeId: 'd_inv', toTermId: 'B-', color: '#1e293b' },
      { id: 'dw10', fromNodeId: 'd_inv', fromTermId: 'AC_L', toNodeId: 'd_acmcb', toTermId: 'L_IN', color: '#d97706' },
      { id: 'dw11', fromNodeId: 'd_inv', fromTermId: 'AC_N', toNodeId: 'd_acmcb', toTermId: 'N_IN', color: '#0284c7' },
      { id: 'dw12', fromNodeId: 'd_acmcb', fromTermId: 'L_OUT', toNodeId: 'd_ats', toTermId: 'S_L', color: '#d97706' },
      { id: 'dw13', fromNodeId: 'd_acmcb', fromTermId: 'N_OUT', toNodeId: 'd_ats', toTermId: 'S_N', color: '#0284c7' },
      { id: 'dw14', fromNodeId: 'd_ats', fromTermId: 'OUT_L', toNodeId: 'd_load', toTermId: 'L', color: '#d97706' },
      { id: 'dw15', fromNodeId: 'd_ats', fromTermId: 'OUT_N', toNodeId: 'd_load', toTermId: 'N', color: '#0284c7' },
    ],
  },
];

