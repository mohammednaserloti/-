export interface SolarAppliancePreset {
  id: string;
  nameAr: string;
  defaultWatts: number;
  defaultHours: number;
  surgeMultiplier: number;
  categoryAr: string;
}

export interface SolarLoadItem {
  id: string;
  nameAr: string;
  watts: number;
  quantity: number;
  hoursPerDay: number;
  dayHours?: number;
  nightHours?: number;
  surgeMultiplier: number;
}

export interface SolarAssumptions {
  sunHours: number;
  systemLossPercent: number;
  dodPercent: number;
  autonomyDays: number;
  autoVoltage: boolean;
  systemVoltage: 12 | 24 | 48;
  panelWatts: number;
  panelVmp: number;
  panelVoc: number;
  batteryVolts: 12 | 24 | 48;
  batteryAh: number;
  batteryType: 'gel' | 'lithium';
  pvCableLengthM: number;
  batteryCableLengthM: number;
  clientName?: string;
}

export interface SolarStepExplanation {
  id: string;
  titleAr: string;
  formulaLtr: string;
  substitutionLtr: string;
  noteAr: string;
}

export interface SolarWarning {
  id: string;
  severity: 'error' | 'warning';
  titleAr: string;
  detailAr: string;
}

export interface SolarSizingResult {
  dayEnergyWh: number;
  nightEnergyWh: number;
  dailyEnergyWh: number;
  peakRunningWatts: number;
  maxSurgeExtraWatts: number;
  peakSurgeWatts: number;
  batteryChargeEfficiency: number;
  effectiveVoltage: 12 | 24 | 48;
  requiredPvEnergyWh: number;
  requiredPvWatts: number;
  panelCount: number;
  panelsInSeries: number;
  panelStringsParallel: number;
  totalPvInstalledWatts: number;
  arrayVoc: number;
  arrayImp: number;
  usableBatteryWh: number;
  totalBatteryWh: number;
  totalBatteryAhNeeded: number;
  batteryCount: number;
  batteriesInSeries: number;
  batteryStringsParallel: number;
  totalBatteryInstalledAh: number;
  inverterContinuousTargetW: number;
  recommendedInverterW: number;
  recommendedInverterKva: number;
  mpptMinAmps: number;
  recommendedMpptAmps: number;
  pvCableMm2: number;
  batteryCableMm2: number;
  acCableMm2: number;
  pvDcBreakerA: number;
  batteryFuseA: number;
  acBreakerA: number;
  steps: SolarStepExplanation[];
  warnings: SolarWarning[];
}

export type SolarWorkspaceMode = 'builder' | 'auto';

export type SolarBuilderComponentType =
  | 'pv_panel'
  | 'battery'
  | 'mppt'
  | 'hybrid_inverter'
  | 'inverter_dc_ac'
  | 'dc_breaker'
  | 'ac_breaker'
  | 'dc_spd'
  | 'dc_fuse'
  | 'ats'
  | 'ac_load'
  | 'dc_load';

export type SolarTerminalPolarity = 'dc_pos' | 'dc_neg' | 'ac_l' | 'ac_n' | 'pe' | 'any';

export interface SolarBuilderTerminal {
  id: string;
  label: string;
  dx: number;
  dy: number;
  polarity: SolarTerminalPolarity;
}

export interface SolarBuilderNode {
  id: string;
  type: SolarBuilderComponentType;
  x: number;
  y: number;
  label: string;
  watts?: number;
  volts?: number;
  amps?: number;
  closed?: boolean;
}

export interface SolarBuilderWire {
  id: string;
  fromNodeId: string;
  fromTermId: string;
  toNodeId: string;
  toTermId: string;
  color: string;
}

