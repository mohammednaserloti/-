import type { PanelSavedPayload } from './panel';

export type AtsCategoryId =
  | 'sources'
  | 'ats'
  | 'protection'
  | 'control'
  | 'busbar'
  | 'loads'
  | 'meters'
  | 'accessories'
  | 'door';

export type AtsElementType =
  // المصادر (نقاط دخول اللوحة + المصادر)
  | 'grid_source'
  | 'gen_source'
  | 'solar_inverter'
  // ATS / أجهزة التحويل
  | 'ats_2p_cb'
  | 'ats_3p_cb'
  | 'ats_4p_cb'
  | 'ats_3p_contactor'
  | 'ats_4p_contactor'
  | 'ats_home_iq'
  | 'ats_home_elec'
  | 'changeover_manual'
  // القواطع والحماية
  | 'mcb_1p'
  | 'mcb_2p'
  | 'mcb_3p'
  | 'mccb_3p'
  | 'rccb_2p'
  | 'rccb_4p'
  | 'rcbo_1p'
  | 'voltage_protector'
  | 'spd_2p'
  | 'fuse_holder'
  // التحكم والسيطرة
  | 'contactor'
  | 'relay'
  | 'overload_relay'
  | 'delay_timer'
  | 'control_transformer'
  | 'selector_switch'
  | 'pilot_lamps'
  // القضبان (Busbars)
  | 'busbar_l1'
  | 'busbar_l2'
  | 'busbar_l3'
  | 'busbar_n'
  | 'busbar_pe'
  | 'busbar_copper'
  | 'busbar_brass'
  // ملحقات وتأسيس اللوحة (سكة جوزات / دكت / جوينات / جلاند)
  | 'din_rail'
  | 'wiring_duct'
  | 'cable_tray'
  | 'term_single'
  | 'term_multi'
  | 'term_neutral'
  | 'term_earth'
  | 'cable_gland'
  // الأحمال (تمثيل أطراف الخروج)
  | 'load_ac'
  | 'load_fridge'
  | 'load_pump'
  | 'load_lighting'
  | 'load_sub_panel'
  | 'load_motor_3ph'
  // أجهزة القياس
  | 'meter_volt'
  | 'meter_amp'
  | 'energy_meter'
  | 'energy_meter_3ph'
  | 'phase_monitor'
  // عناصر باب اللوحة
  | 'door_filter'
  | 'door_fan'
  | 'door_lamp'
  | 'door_estop'
  | 'door_selector'
  | 'door_meter';

export type AtsTerminalRole = 'L1' | 'L2' | 'L3' | 'N' | 'PE' | 'control' | 'any';

export interface AtsTerminalDef {
  id: string;
  label: string;
  role: AtsTerminalRole;
  /** Local 3D offset relative to element center (meters) */
  lx: number;
  ly: number;
  lz: number;
  hintAr: string;
}

export interface AtsElementDef {
  type: AtsElementType;
  category: AtsCategoryId;
  shortCode: string;
  nameAr: string;
  enName: string;
  descriptionAr: string;
  mountZone: 'source_side' | 'din_panel' | 'busbar_zone' | 'load_side' | 'door';
  /** 3D bounding dimensions in meters */
  width: number;
  height: number;
  depth: number;
  colorHex: string;
  accentHex: string;
  defaultAmps?: number;
  defaultVoltage?: number;
  defaultWatts?: number;
  defaultPoles?: 1 | 2 | 3 | 4;
  isThreePhase?: boolean;
  isSensitiveLoad?: boolean;
  isMotorLoad?: boolean;
  terminals: AtsTerminalDef[];
  bomUnitAr?: string;
  /** Local high-res real product photo extracted from user's PDF catalogs */
  photoUrl?: string;
}

export type AtsWireMm2 = 1.5 | 2.5 | 4 | 6 | 10 | 16 | 25;

export interface AtsNode {
  id: string;
  type: AtsElementType;
  label: string;
  /** World 3D coordinates (meters) */
  x: number;
  y: number;
  z: number;
  /** Where the element is mounted: orange backplate or exterior steel door */
  mount?: 'plate' | 'door';
  /** Optional ratings/settings override */
  ratedAmps?: number;
  powerWatts?: number;
  closed?: boolean; // For breakers/switches
  tripped?: boolean; // Tripped by simulation fault
  voltage?: number;
  minVoltage?: number;
  maxVoltage?: number;
  coilVoltage?: 24 | 110 | 220 | 380;
  tripCurve?: 'B' | 'C' | 'D';
  breakerType?: 'AC' | 'A';
  lampColor?: 'green' | 'red' | 'yellow' | 'blue';
  relayPins?: 5 | 8 | 11;
  sensitivityMa?: number;
  delaySec?: number;
  interlockEnabled?: boolean;
  phase?: 'L1' | 'L2' | 'L3';
  reversedSequence?: boolean;
}

export type AtsWireRouteMode = 'auto' | 'left' | 'right' | 'top' | 'bottom' | 'direct';

export interface AtsWire {
  id: string;
  fromNodeId: string;
  fromTerminalId: string;
  toNodeId: string;
  toTerminalId: string;
  mm2: AtsWireMm2;
  lengthM: number;
  role: Exclude<AtsTerminalRole, 'any'>;
  /** Optional custom insulation color selected by the user */
  colorHex?: string;
  /** Preferred routing channel around devices */
  routeMode?: AtsWireRouteMode;
  /** Route curvature/lane offset for manual path adjustment (-1..1) */
  routeOffset?: number;
  /** Optional secondary offset along Y */
  routeLift?: number;
}

export type AtsCameraView = 'orbit360' | 'front' | 'top' | 'inside';

export type AtsSwitchMode = 'auto' | 'manual_s1' | 'manual_s2' | 'off';

export type AtsFaultInjectionType =
  | 'none'
  | 'short_circuit'
  | 'phase_loss'
  | 'overload'
  | 'ats_fault'
  | 'interlock_fail';

export type AtsStageId =
  | 'idle'
  | 'grid_active'
  | 'grid_lost_gen_starting'
  | 'gen_delay'
  | 'gen_active'
  | 'solar_active'
  | 'grid_returned_stabilizing'
  | 'dual_source_fault'
  | 'off';

export interface AtsSimConfig {
  gridOn: boolean;
  genOn: boolean;
  solarOn: boolean;
  gridVoltage: number;
  genVoltage: number;
  missingPhaseL1: boolean;
  missingPhaseL2: boolean;
  missingPhaseL3: boolean;
  reversedPhases: boolean;
  atsMode: AtsSwitchMode;
  genStartDelaySec: number;
  transferDelaySec: number;
  returnDelaySec: number;
  injectedFault: AtsFaultInjectionType;
}

export type AtsWireHeatState = 'off' | 'normal' | 'warm' | 'danger' | 'short';

export interface AtsWireSimState {
  energized: boolean;
  voltage: number;
  currentAmps: number;
  voltageDropPct: number;
  heatState: AtsWireHeatState;
  roleActive: Exclude<AtsTerminalRole, 'any'>;
}

export interface AtsNodeSimState {
  energized: boolean;
  voltageL1: number;
  voltageL2: number;
  voltageL3: number;
  currentAmps: number;
  powerWatts: number;
  tripped: boolean;
  hasEarth: boolean;
  hasNeutral: boolean;
  activeSource?: 'grid' | 'gen' | 'solar' | 'both' | 'none';
  atsPosition?: 'S1' | 'S2' | 'S3' | 'OFF';
  coilEnergized?: boolean;
  hasFault: boolean;
  terminalVoltages: Record<string, number>;
}

export interface AtsDiagnosticIssue {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  code: string;
  titleAr: string;
  reasonAr: string;
  fixAr: string;
  targetNodeId?: string;
  targetWireId?: string;
}

export interface AtsPhaseBalance {
  l1Amps: number;
  l2Amps: number;
  l3Amps: number;
  l1Watts: number;
  l2Watts: number;
  l3Watts: number;
  unbalancePct: number;
}

export interface AtsSimResult {
  stage: AtsStageId;
  stageLabelAr: string;
  stageElapsedSec: number;
  stageDurationSec: number;
  activeSource: 'grid' | 'gen' | 'solar' | 'both' | 'none';
  totalWatts: number;
  totalAmps: number;
  maxVoltage: number;
  nodeStates: Record<string, AtsNodeSimState>;
  wireStates: Record<string, AtsWireSimState>;
  issues: AtsDiagnosticIssue[];
  phaseBalance: AtsPhaseBalance;
  quizSolved?: boolean;
}

export interface AtsQuizMeta {
  id: string;
  titleAr: string;
  hintAr: string;
  expectedIssueCode: string;
}

export interface AtsSavedPayload {
  version: 2;
  titleAr: string;
  customerName?: string;
  /** Enclosure mounting backplate width in cm (e.g., 50, 60, 70) */
  panelWidthCm?: number;
  /** Enclosure mounting backplate height in cm (e.g., 60, 70, 80) */
  panelHeightCm?: number;
  /** Show pre-mounted horizontal DIN rails on the orange backplate */
  showDinRails?: boolean;
  /** Show slotted wiring ducts along sides */
  showWiringDucts?: boolean;
  nodes: AtsNode[];
  wires: AtsWire[];
  config: AtsSimConfig;
  notesAr?: string;
  quizMeta?: AtsQuizMeta;
  /** Preserved copy of legacy panel board data so zero old data is lost */
  migratedFromPanel?: PanelSavedPayload;
}
