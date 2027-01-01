export type SwitchCatalogType =
  | 'sw_1g_1w'
  | 'sw_2g_1w'
  | 'sw_3g_1w'
  | 'sw_4g_1w'
  | 'sw_1g_2w'
  | 'sw_2g_2w'
  | 'sw_3g_2w'
  | 'sw_4g_2w'
  | 'sw_fan_reg'
  | 'sw_socket_13a'
  | 'sw_dp_32a';

export type LightPlusCatalogType =
  | 'lp_01'
  | 'lp_02'
  | 'lp_03'
  | 'lp_04'
  | 'lp_05'
  | 'lp_06'
  | 'lp_07'
  | 'lp_08'
  | 'lp_09'
  | 'lp_10'
  | 'lp_11'
  | 'lp_12'
  | 'lp_13'
  | 'lp_14'
  | 'lp_15'
  | 'lp_16'
  | 'lp_17'
  | 'lp_18'
  | 'lp_19'
  | 'lp_20'
  | 'lp_21'
  | 'lp_22'
  | 'lp_23'
  | 'lp_24'
  | 'lp_25'
  | 'lp_26'
  | 'lp_27'
  | 'lp_28'
  | 'lp_29'
  | 'lp_30'
  | 'lp_31'
  | 'lp_32'
  | 'lp_33'
  | 'lp_34'
  | 'lp_35'
  | 'lp_36'
  | 'lp_37'
  | 'lp_38'
  | 'lp_39'
  | 'lp_40'
  | 'lp_41'
  | 'lp_42'
  | 'lp_43'
  | 'lp_44'
  | 'lp_45'
  | 'lp_46'
  | 'lp_47'
  | 'lp_48'
  | 'lp_49'
  | 'lp_50'
  | 'lp_51'
  | 'lp_52'
  | 'lp_53'
  | 'lp_54'
  | 'lp_55'
  | 'lp_56'
  | 'lp_57'
  | 'lp_58'
  | 'lp_59'
  | 'lp_60'
  | 'lp_61'
  | 'lp_62'
  | 'lp_63';

export type ComponentType = SwitchCatalogType | LightPlusCatalogType;

export type ComponentCategory =
  | 'sources'
  | 'protection'
  | 'switches'
  | 'control'
  | 'loads'
  | 'meters'
  | 'panel'
  | 'fire';

export type InteractiveKind =
  | 'none'
  | 'power_supply_ac'
  | 'power_supply_dc'
  | 'breaker'
  | 'rcd'
  | 'gang_1w'
  | 'gang_2w'
  | 'fan_reg'
  | 'socket_sw'
  | 'dp_switch'
  | 'push_no'
  | 'push_nc'
  | 'e_stop'
  | 'contactor'
  | 'relay'
  | 'timer'
  | 'overload'
  | 'phase_relay'
  | 'phase_selector'
  | 'changeover'
  | 'sensor_toggle'
  | 'float_switch'
  | 'photocell'
  | 'fire_panel'
  | 'fire_device'
  | 'thermostat'
  | 'load';

export type TerminalRole = 'phase' | 'neutral' | 'power' | 'control' | 'coil' | 'earth';

export interface TerminalDef {
  id: string;
  label: string;
  dx: number;
  dy: number;
  role: TerminalRole;
  hintAr: string;
}

export interface ComponentCatalogItem {
  type: ComponentType;
  nameAr: string;
  nameEn: string;
  shortDescAr: string;
  howItWorksAr: string;
  wiringGuideAr: string;
  safetyTipAr: string;
  iecCode: string;
  category: ComponentCategory;
  imageUrl: string;
  backImageUrl?: string;
  offImageUrl?: string;
  onImageUrl?: string;
  hasPrintedLabels?: boolean;
  width: number;
  height: number;
  terminals: TerminalDef[];
  defaultSettings: ComponentSettings;
  interactiveKind: InteractiveKind;
  gangCount?: number;
  sourceKind?: 'ac_3ph' | 'dc';
  isLoad?: boolean;
  loadKind?: 'lamp' | 'fan' | 'heater' | 'motor_1ph' | 'motor_3ph' | 'socket' | 'appliance' | 'siren';
  ratedHint?: string;
  hiddenFromPalette?: boolean;
}

export interface ComponentSettings {
  ratedAmps?: number;
  powerWatts?: number;
  powerKw?: number;
  cosPhi?: number;
  timerSec?: number;
  wireGaugeMm2?: number;
  gridVoltage?: number;
  dcVoltage?: number;
  dcCurrent?: number;
  tempSetC?: number;
  color?: string;
  linkedLabel?: string;
}

export interface ComponentState {
  closed?: boolean; // For breakers, switches, sockets, power supplies, DP switch
  showBack?: boolean; // For switches/sockets with front & back photos
  gangs?: boolean[]; // Per-gang state for 1..4 gang switches
  spdtPos?: 'A' | 'B'; // For 1-gang 2-way switch
  selectorPos?: 0 | 1 | 2 | 3; // For phase selector (0, L1, L2, L3) or changeover
  fanSpeed?: 0 | 1 | 2 | 3 | 4 | 5; // For fan regulator
  pressed?: boolean; // For pushbuttons / emergency stop / limit switch / manual call point
  tripped?: boolean; // For MCB, MCCB, RCD, RCBO, Overload
  blown?: boolean; // For fuse holder
  energized?: boolean; // For contactors / relays / timers / soft starter
  timerElapsed?: number;
  timerDone?: boolean;
  timer24On?: boolean;
  floatHigh?: boolean; // For float level switch
  overloadSim?: boolean;
  leakageSim?: boolean;
  isDark?: boolean; // For photocell
  alarmActive?: boolean; // For fire alarm panel / smoke detector / manual call point / siren
  sensorTriggered?: boolean; // For pressure / limit / thermostat
  thermalHeat?: number;
  phaseFault?: 'none' | 'L1' | 'L2' | 'L3' | 'seq'; // For phase failure relay
}

export interface PlacedComponent {
  id: string;
  type: ComponentType;
  catalogId?: string;
  label: string;
  x: number;
  y: number;
  rotation?: 0 | 90 | 180 | 270;
  scale?: number;
  state: ComponentState;
  settings: ComponentSettings;
}

export interface TextAnnotation {
  id: string;
  x: number;
  y: number;
  text: string;
  color?: string;
  fontSize?: number;
}

export interface RevisionEntry {
  rev: string;
  date: string;
  description: string;
  by: string;
}

export interface SchematicTitleBlock {
  paperSize?: 'A4' | 'A3';
  projectName: string;
  drawingName?: string;
  drawingNo: string;
  sheetNo?: string;
  date?: string;
  revisionNo?: string;
  engineerName: string;
  checkedBy?: string;
  scale: string;
  voltageFreq?: string;
  notes: string;
  showRevisionTable?: boolean;
  revisions?: RevisionEntry[];
}

export type WireColor = '#dc2626' | '#92400e' | '#1e293b' | '#64748b' | '#0284c7' | '#d97706';

export interface Wire {
  id: string;
  fromComponentId: string;
  fromTerminalId: string;
  toComponentId: string;
  toTerminalId: string;
  color: WireColor;
  strokeWidth?: number;
  bendOffset?: number;
  waypoints?: Array<{ x: number; y: number }>;
}

export interface Potential {
  id: string;
  phaseTag: 'L1' | 'L2' | 'L3' | 'N' | 'DC+' | 'DC-';
  voltageRMS: number;
  angleDeg: number;
  sourceLabel: string;
}

export type FaultType =
  | 'short_circuit'
  | 'overload'
  | 'phase_loss'
  | 'missing_neutral'
  | 'incomplete_wiring'
  | 'breaker_undersized'
  | 'earth_leakage'
  | 'voltage_out_of_range';

export interface FaultDiagnostic {
  id: string;
  severity: 'error' | 'warning';
  type: FaultType;
  componentIds: string[];
  wireIds: string[];
  title: string;
  locationText: string;
  reasonText: string;
  solutionText: string;
}

export interface MotorSimState {
  running: boolean;
  direction: 'cw' | 'ccw' | 'stopped';
  connectionMode: 'single' | 'star' | 'delta' | 'fault' | 'idle';
  currentAmps: number;
  voltageApplied: number;
  overloaded: boolean;
  phaseLoss: boolean;
}

export interface LampSimState {
  lit: boolean;
  voltageApplied: number;
  currentAmps: number;
}

export interface VoltageProtectorSimState {
  active: boolean;
  measuredVoltage: number;
  cutoffReason: 'ok' | 'under' | 'over' | 'no_supply';
}

export interface SimulationResult {
  isRunning: boolean;
  netPotentials: Record<string, Potential[]>;
  energizedWires: Record<string, { energized: boolean; carryingCurrent: boolean; phaseTag?: 'L1' | 'L2' | 'L3' | 'N' | 'DC+' | 'DC-' }>;
  energizedCoils: Record<string, boolean>;
  lampStates: Record<string, LampSimState>;
  buzzerStates: Record<string, { ringing: boolean; voltageApplied: number }>;
  socketStates: Record<string, { powered: boolean; voltageApplied: number; currentAmps: number }>;
  indSocketStates: Record<string, { powered: boolean; voltageApplied: number; phaseLoss: boolean }>;
  meterStates: Record<string, { powered: boolean; voltageApplied: number; currentAmps: number }>;
  protectorStates: Record<string, VoltageProtectorSimState>;
  phaseRelayStates: Record<string, { healthy: boolean; reasonAr: string }>;
  motorStates: Record<string, MotorSimState>;
  faults: FaultDiagnostic[];
  trippedComponents: string[];
  blownFuses: string[];
  totalPowerWatts: number;
  totalCurrentAmps: number;
  dominantVoltage: 230 | 400;
}

export interface ExerciseDefinition {
  id: string;
  category?: 'residential' | 'industrial';
  batch?: 'A' | 'B' | 'C';
  titleAr: string;
  subtitleAr: string;
  difficultyAr: string;
  goalAr: string;
  stepsAr: string[];
  components: PlacedComponent[];
  wires: Wire[];
}
