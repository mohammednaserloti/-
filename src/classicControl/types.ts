export type CCStandard = 'IEC' | 'NEMA';

export type CCCategory =
  | 'sources'
  | 'protections'
  | 'contactors'
  | 'switches'
  | 'sensors'
  | 'loads'
  | 'timers'
  | 'plc';

export type CCComponentType =
  // Sources
  | 'src_l'
  | 'src_n'
  | 'src_pe'
  | 'src_3ph'
  | 'src_dc_pos'
  | 'src_dc_neg'
  | 'transformer_ac'
  | 'power_supply_24v'
  | 'terminal_block'
  | 'battery_dc'
  // Protections
  | 'mcb_1p'
  | 'mcb_2p'
  | 'mcb_3p'
  | 'mcb_4p'
  | 'mccb_3p'
  | 'rccb_2p'
  | 'rccb_4p'
  | 'switch_fuse'
  | 'spd_arrester'
  | 'overload'
  | 'safety_relay'
  | 'phase_failure'
  | 'voltage_relay'
  | 'level_relay'
  // Coils & Contactors
  | 'contactor_coil'
  | 'contactor_2p'
  | 'contactor_3p'
  | 'contactor_4p'
  | 'relay_coil'
  | 'relay_dpdt'
  | 'ssr_relay'
  | 'impulse_relay'
  | 'aux_no'
  | 'aux_nc'
  | 'aux_changeover'
  // Push Buttons & Switches
  | 'pb_no'
  | 'pb_nc'
  | 'pb_double'
  | 'pb_illuminated'
  | 'selector_2'
  | 'selector_3'
  | 'selector_key'
  | 'toggle_spdt'
  | 'foot_switch'
  | 'cam_changeover'
  | 'estop'
  // Sensors & Process Switches
  | 'limit_switch'
  | 'float_switch'
  | 'pressure_switch'
  | 'thermostat'
  | 'flow_switch'
  | 'proximity_no'
  | 'proximity_nc'
  | 'capacitive_sensor'
  | 'reed_switch'
  | 'photo_sensor'
  | 'motion_pir'
  | 'time_switch_24h'
  | 'temp_controller'
  // Lamps, Alarms, Meters & Loads
  | 'lamp'
  | 'flashing_lamp'
  | 'buzzer'
  | 'motor_1ph'
  | 'motor_3ph'
  | 'motor_dc'
  | 'soft_starter'
  | 'vfd'
  | 'solenoid_valve'
  | 'actuator_valve'
  | 'heater_element'
  | 'fan_cooler'
  | 'brake_coil'
  | 'capacitor_bank'
  | 'voltmeter'
  | 'ammeter'
  | 'freq_meter'
  | 'hour_meter'
  // Timers & Counters
  | 'timer_ton'
  | 'timer_tof'
  | 'timer_flash'
  | 'timer_interval'
  | 'timer_star_delta'
  | 'timed_no'
  | 'timed_nc'
  | 'counter_up'
  | 'counter_down'
  | 'counter_up_down'
  // PLC
  | 'plc_unit';

export type CCPinKind =
  | 'L'
  | 'L1'
  | 'L2'
  | 'L3'
  | 'N'
  | 'PE'
  | 'DC+'
  | 'DC-'
  | 'coil'
  | 'contact'
  | 'load'
  | 'di'
  | 'do'
  | 'any';

export interface CCPin {
  id: string;
  label: string;
  x: number; // relative to node top-left
  y: number; // relative to node top-left
  kind?: CCPinKind;
}

export interface CCCatalogItem {
  type: CCComponentType;
  category: CCCategory;
  nameAr: string;
  shortAr: string;
  iecCode: string;
  nemaCode: string;
  defaultTagPrefix: string;
  width: number;
  height: number;
  pins: CCPin[];
  hasTagLink?: boolean;
  isPro?: boolean;
  descriptionAr: string;
}

export interface CCNodeState {
  closed?: boolean; // breakers, switch fuse, safety relay reset
  pressed?: boolean; // momentary push buttons
  held?: boolean; // latched PB hold (handy on mobile touch)
  latched?: boolean; // e-stop, safety relay
  pos?: number; // selector 2-pos (0|1) or 3-pos (0|1|2)
  triggered?: boolean; // sensors (limit, float, pressure, thermostat, flow)
  tripped?: boolean; // thermal overload, breaker trip
  phaseLost?: 'none' | 'L1' | 'L2' | 'L3'; // phase failure simulation
  voltageFault?: boolean; // under/over voltage relay trip simulation
  levelFull?: boolean; // liquid level relay simulation
}

export interface CCNodeSettings {
  presetSec?: number; // timer TON/TOF/Flasher/Y-D/Interval seconds
  presetCount?: number; // counter target count
  tempSetC?: number; // PID temperature controller setpoint
  lampColor?: 'green' | 'red' | 'amber' | 'blue';
  motorKw?: number;
  ratedAmps?: number;
  rcdMa?: number; // RCCB leakage rating (30 / 100 / 300 mA)
  vfdHz?: number;
  rampSec?: number;
  note?: string;
}

export interface CCNode {
  id: string;
  type: CCComponentType;
  tag: string; // e.g., K1, KM1, T1, OL1, S1, Q1, PF1
  labelAr?: string;
  x: number;
  y: number;
  rotation?: number; // 0 | 90 | 180 | 270
  state: CCNodeState;
  settings: CCNodeSettings;
}

export interface CCWire {
  id: string;
  fromNodeId: string;
  fromPinId: string;
  toNodeId: string;
  toPinId: string;
  color: string;
  thickness?: number;
  bends?: Array<{ x: number; y: number }>;
}

export type CCLadderElKind = 'NO' | 'NC' | 'TON' | 'COIL' | 'SET' | 'RST';

export interface CCLadderInstruction {
  id: string;
  kind: CCLadderElKind;
  address: string; // e.g. I0.0 .. I0.7, Q0.0 .. Q0.5, M0 .. M7, T0 .. T3
  presetSec?: number;
}

export interface CCLadderRung {
  id: string;
  commentAr?: string;
  inputs: CCLadderInstruction[];
  output: CCLadderInstruction;
}

export type CCProcessType = 'water_tank' | 'pumping_station' | 'borehole_pump';

export type CCPresetCategory = 'motors' | 'timing' | 'iraqi';

export interface CCPreset {
  id: string;
  category: CCPresetCategory;
  titleAr: string;
  subtitleAr: string;
  descriptionAr: string;
  badgeAr: string;
  standard?: CCStandard;
  nodes: CCNode[];
  wires: CCWire[];
  ladderRungs?: CCLadderRung[];
  linkedProcess?: CCProcessType;
}

export interface CCProjectData {
  version: number;
  standard: CCStandard;
  nodes: CCNode[];
  wires: CCWire[];
  ladderRungs: CCLadderRung[];
  linkedProcess: CCProcessType;
  presetId: string | null;
  projectTitle: string;
}

export type CCPotential = 'L' | 'L1' | 'L2' | 'L3' | 'N' | 'DC+' | 'DC-' | 'PE' | 'MIX';

export interface CCTimerRuntime {
  elapsedSec: number;
  presetSec: number;
  running: boolean;
  outputActive: boolean;
  flashState: boolean;
  mode: 'TON' | 'TOF' | 'FLASH';
}

export interface CCMotorRuntime {
  running: boolean;
  direction: 'CW' | 'CCW' | 'STOP';
  winding: 'DOL' | 'STAR' | 'DELTA' | '1PH';
  phaseFault: boolean;
  speedPct: number; // 0..100 (for VFD/Soft Starter ramp)
}

export interface CCSimResult {
  isRunning: boolean;
  pinPotential: Record<string, Set<CCPotential>>; // key = `${nodeId}:${pinId}`
  wireState: Record<string, { energized: boolean; potential: CCPotential | null; color: string }>;
  energizedCoils: Record<string, boolean>; // tag -> bool
  trippedOverloads: Record<string, boolean>; // tag -> bool
  phaseFailureHealthy: Record<string, boolean>; // tag -> bool
  timerStates: Record<string, CCTimerRuntime>; // tag -> runtime
  counterStates: Record<string, { count: number; preset: number; done: boolean }>; // tag -> counter runtime
  impulseStates: Record<string, boolean>; // tag -> latched state
  meterReadings: Record<string, string>; // nodeId -> formatted reading (e.g. "220 V", "4.2 A")
  activeNodes: Record<string, boolean>; // nodeId -> bool (lamps, buzzers, energized coils)
  motorStates: Record<string, CCMotorRuntime>; // nodeId -> runtime
  buzzerActive: boolean;
  plcInputs: Record<string, boolean>; // I0.0 .. I0.7
  plcOutputs: Record<string, boolean>; // Q0.0 .. Q0.5
  plcMemory: Record<string, boolean>; // M0 .. M7
  ladderActiveElements: Record<string, boolean>;
  alerts: string[];
}
