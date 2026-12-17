export type PlcAddressType = 'I' | 'Q' | 'M' | 'T' | 'C';

export type LadderElementKind =
  | 'NO'          // —| |— Normally Open Contact
  | 'NC'          // —|/|— Normally Closed Contact
  | 'COIL'        // —( )— Standard Output Coil
  | 'COIL_SET'    // —(S)— Latch / Set Coil
  | 'COIL_RESET'  // —(R)— Unlatch / Reset Coil (or Counter Reset)
  | 'TIMER_TON'   // [TON] On-Delay Timer
  | 'COUNTER_CTU'; // [CTU] Up Counter

export type InputMode = 'momentary_no' | 'toggle' | 'sensor' | 'momentary_nc';

export interface PlcInputConfig {
  address: string; // 'I0.0'..'I0.5'
  labelAr: string;
  mode: InputMode;
  active: boolean; // Current logical state (for NC emergency stop, idle is true unless pressed)
}

export interface PlcOutputConfig {
  address: string; // 'Q0.0'..'Q0.3'
  labelAr: string;
  deviceType: 'lamp' | 'motor' | 'fan' | 'alarm';
}

export interface LadderCell {
  id: string;
  kind: LadderElementKind;
  address: string; // e.g. 'I0.0', 'Q0.1', 'M0.0', 'T0', 'C0'
  preset?: number; // Seconds for TON, target count for CTU
}

export interface LadderRung {
  id: string;
  commentAr: string;
  /** Main series contacts (left to right before output) */
  contacts: (LadderCell | null)[];
  /** Optional parallel OR branch spanning contacts[0..1] (e.g. latching contact) */
  branchContacts: (LadderCell | null)[];
  /** Right-hand output instruction */
  output: LadderCell | null;
}

export interface PlcTimerRuntime {
  address: string;
  presetSec: number;
  elapsedSec: number;
  done: boolean;
  timing: boolean;
}

export interface PlcCounterRuntime {
  address: string;
  presetCount: number;
  currentCount: number;
  done: boolean;
  prevInputTrue: boolean;
}

export interface PlcDiagnostic {
  id: string;
  severity: 'error' | 'warning';
  rungIndex?: number;
  title: string;
  reasonText: string;
  solutionText: string;
}

export interface PlcSimulationSnapshot {
  isRunning: boolean;
  bits: Record<string, boolean>; // I0.0.., Q0.0.., M0.0.., T0.., C0..
  timers: Record<string, PlcTimerRuntime>;
  counters: Record<string, PlcCounterRuntime>;
  rungPower: Record<
    string,
    {
      mainCellsLit: boolean[];
      branchCellsLit: boolean[];
      branchActive: boolean;
      outputLit: boolean;
    }
  >;
  diagnostics: PlcDiagnostic[];
}

export interface PlcExercise {
  id: string;
  titleAr: string;
  subtitleAr: string;
  goalAr: string;
  stepsAr: string[];
  inputs: PlcInputConfig[];
  rungs: LadderRung[];
}
