export type ComponentType =
  | 'source_1ph'
  | 'source_3ph'
  | 'mcb_1p'
  | 'mcb_2p'
  | 'mcb_3p'
  | 'mccb_3p'
  | 'rccb'
  | 'rcbo_1p'
  | 'voltage_protector'
  | 'phase_relay'
  | 'fuse'
  | 'switch_spst'
  | 'switch_spdt'
  | 'selector_switch'
  | 'pb_start'
  | 'pb_stop'
  | 'emergency_stop'
  | 'limit_switch'
  | 'float_switch'
  | 'photocell'
  | 'motion_sensor'
  | 'contactor'
  | 'overload'
  | 'timer'
  | 'timer_24h'
  | 'digital_meter'
  | 'lamp'
  | 'buzzer'
  | 'socket_outlet'
  | 'ind_socket_3ph'
  | 'motor_1ph'
  | 'motor_3ph';

export type TerminalRole = 'phase' | 'neutral' | 'power' | 'control' | 'coil';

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
  shortDescAr: string;
  iecCode: string;
  category: 'sources' | 'protection' | 'control' | 'loads';
  width: number;
  height: number;
  terminals: TerminalDef[];
  defaultSettings: ComponentSettings;
}

export interface ComponentSettings {
  ratedAmps?: number;
  powerWatts?: number;
  powerKw?: number;
  cosPhi?: number;
  timerSec?: number;
  wireGaugeMm2?: number;
  gridVoltage?: number; // Simulated grid supply voltage (e.g. 230V, 160V, 265V)
  color?: string; // Custom visual color for lamps, buzzers, pushbuttons, switches
}

export interface ComponentState {
  closed?: boolean; // For MCB, SPST, RCCB, RCBO, MCCB
  spdtPos?: 'A' | 'B'; // For SPDT (L1 vs L2)
  selectorPos?: 0 | 1 | 2; // For 1-0-2 Rotary Selector Switch
  pressed?: boolean; // For pushbuttons / emergency_stop / limit_switch
  tripped?: boolean; // For MCB, RCCB, RCBO, MCCB, or Overload
  blown?: boolean; // For Fuse
  energized?: boolean; // For Contactor / Timer coil / Phase Relay
  timerElapsed?: number; // Seconds elapsed while energized
  timerDone?: boolean; // True when timer reached target
  timer24On?: boolean; // For 24h Time Switch schedule output
  floatHigh?: boolean; // For Tank Float Switch (false = tank needs water, true = tank full)
  overloadSim?: boolean; // User toggle to simulate mechanical jam on motor
  leakageSim?: boolean; // User toggle to simulate earth leakage fault
  isDark?: boolean; // For Photocell (true = Night/Dark, false = Day)
  motionActive?: boolean; // For PIR Motion Sensor
  thermalHeat?: number; // 0..100% thermal accumulation on overload
}

export interface PlacedComponent {
  id: string;
  type: ComponentType;
  label: string;
  x: number;
  y: number;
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
}

export interface Potential {
  id: string; // e.g., 'SRC1:L', 'SRC2:L1', 'SRC2:N'
  phaseTag: 'L1' | 'L2' | 'L3' | 'N';
  voltageRMS: number; // 230 for phase, 0 for N
  angleDeg: number; // 0, -120, +120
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
  netPotentials: Record<string, Potential[]>; // terminalKey -> list of Potentials reaching it
  energizedWires: Record<string, { energized: boolean; carryingCurrent: boolean; phaseTag?: 'L1' | 'L2' | 'L3' | 'N' }>;
  energizedCoils: Record<string, boolean>; // componentId -> coil energized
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
