import { COMPONENT_CATALOG } from '../data/componentCatalog';
import { HOME_DEVICE_TERMINALS } from '../data/homeTerminalMap';
import {
  FaultDiagnostic,
  LampSimState,
  MotorSimState,
  PlacedComponent,
  Potential,
  SimulationResult,
  Wire,
} from '../types/circuit';

function termKey(compId: string, termId: string): string {
  return `${compId}:${termId}`;
}

class UnionFind {
  private parent: Map<string, string> = new Map();

  add(x: string) {
    if (!this.parent.has(x)) this.parent.set(x, x);
  }

  find(x: string): string {
    this.add(x);
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let curr = x;
    while (curr !== root) {
      const next = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  }

  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

function pair(uf: UnionFind, id: string, a: string, b: string) {
  uf.union(termKey(id, a), termKey(id, b));
}

function hasPhase(pots: Potential[] | undefined): boolean {
  if (!pots) return false;
  return pots.some((p) => p.phaseTag === 'L1' || p.phaseTag === 'L2' || p.phaseTag === 'L3' || p.phaseTag === 'DC+');
}

function hasNeutral(pots: Potential[] | undefined): boolean {
  if (!pots) return false;
  return pots.some((p) => p.phaseTag === 'N' || p.phaseTag === 'DC-');
}

function getDistinctPhases(pots: Potential[] | undefined): Set<string> {
  const s = new Set<string>();
  if (!pots) return s;
  for (const p of pots) {
    if (p.phaseTag === 'L1' || p.phaseTag === 'L2' || p.phaseTag === 'L3') s.add(p.phaseTag);
  }
  return s;
}

export function solveCircuit(
  components: PlacedComponent[],
  wires: Wire[],
  isRunning: boolean
): SimulationResult {
  const dominantVoltage: 230 | 400 = components.some((c) => c.type === 'lp_01' || c.type === 'lp_37' || c.type === 'lp_58' || c.type === 'lp_59')
    ? 400
    : 230;

  if (!isRunning) {
    return {
      isRunning: false,
      netPotentials: {},
      energizedWires: {},
      energizedCoils: {},
      lampStates: {},
      buzzerStates: {},
      socketStates: {},
      indSocketStates: {},
      meterStates: {},
      protectorStates: {},
      phaseRelayStates: {},
      motorStates: {},
      faults: [],
      trippedComponents: [],
      blownFuses: [],
      totalPowerWatts: 0,
      totalCurrentAmps: 0,
      dominantVoltage,
    };
  }

  // Two-pass union-find so contactor/relay coils energize and close their contacts on pass 2
  const energizedCoils: Record<string, boolean> = {};
  const faults: FaultDiagnostic[] = [];
  const trippedComponents: string[] = [];
  const blownFuses: string[] = [];

  for (const c of components) {
    if (c.state.tripped) trippedComponents.push(c.id);
    if (c.state.blown) blownFuses.push(c.id);
  }

  const runPass = (): {
    netPotentials: Record<string, Potential[]>;
    uf: UnionFind;
  } => {
    const uf = new UnionFind();

    // Register all terminals (including measured photo-device terminals)
    for (const c of components) {
      const def = COMPONENT_CATALOG[c.type];
      if (def) {
        for (const t of def.terminals) uf.add(termKey(c.id, t.id));
      }
      if (c.catalogId) {
        const pins = HOME_DEVICE_TERMINALS[c.catalogId];
        if (pins) {
          for (const p of pins) uf.add(termKey(c.id, p.id));
        }
      }
    }

    // Connect wires
    for (const w of wires) {
      uf.union(termKey(w.fromComponentId, w.fromTerminalId), termKey(w.toComponentId, w.toTerminalId));
    }

    // Connect internal conductive paths per component
    for (const c of components) {
      const st = c.state;
      const closed = st.closed !== false && !st.tripped && !st.blown;

      // Internal conductive paths for photo-simulated catalog devices
      if (c.catalogId && HOME_DEVICE_TERMINALS[c.catalogId]) {
        switch (c.catalogId) {
          case 'mcb-1pn-slim':
            if (closed) {
              pair(uf, c.id, 'L_in', 'L_out');
              pair(uf, c.id, 'N_in', 'N_out');
            }
            continue;
          case 'mcb-3p':
            if (closed) {
              pair(uf, c.id, 'L1', 'T1');
              pair(uf, c.id, 'L2', 'T2');
              pair(uf, c.id, 'L3', 'T3');
            }
            continue;
          case 'mcb-breaker-4p':
            if (closed) {
              pair(uf, c.id, 'L1', 'T1');
              pair(uf, c.id, 'L2', 'T2');
              pair(uf, c.id, 'L3', 'T3');
              pair(uf, c.id, 'N', 'N_out');
            }
            continue;
          case 'rccb-4p-blue':
            if (closed) {
              pair(uf, c.id, '1', '2');
              pair(uf, c.id, '3', '4');
              pair(uf, c.id, '5', '6');
              pair(uf, c.id, 'N_in', 'N_out');
            }
            continue;
          case 'voltage-protector-3p':
            if (closed) {
              pair(uf, c.id, 'L1_in', 'L1_out');
              pair(uf, c.id, 'L2_in', 'L2_out');
              pair(uf, c.id, 'L3_in', 'L3_out');
              pair(uf, c.id, 'N_in', 'N_out');
            }
            continue;
          case 'dc-battery-mccb-125a':
            if (closed) {
              pair(uf, c.id, '+_in', '+_out');
              pair(uf, c.id, '-_in', '-_out');
            }
            continue;
          case 'dc-fuse-holder-2p':
            if (closed) {
              pair(uf, c.id, '1', '2');
              pair(uf, c.id, '3', '4');
            }
            continue;
          case 'dc-isolator-switch-pv':
            if (closed) {
              pair(uf, c.id, 'PV+1', 'PV+2');
              pair(uf, c.id, 'PV-3', 'PV-4');
            }
            continue;
          case 'auto-0-man-switch':
            if (closed) {
              pair(uf, c.id, '1', '2');
              pair(uf, c.id, '3', '4');
              pair(uf, c.id, '5', '6');
            }
            continue;
          case 'iraq-auto-changeover-digital':
            if (closed) {
              pair(uf, c.id, 'L1_in', 'L_out');
              pair(uf, c.id, 'N1_in', 'N_out');
            }
            continue;
          case 'generator-ats-4p':
            if (closed) {
              pair(uf, c.id, 'A-L1', 'L1');
              pair(uf, c.id, 'A-L2', 'L2');
              pair(uf, c.id, 'A-L3', 'L3');
              pair(uf, c.id, 'A-N', 'N');
            }
            continue;
          case 'modular-contactor-2p':
            if (energizedCoils[c.id] || st.closed === true) {
              pair(uf, c.id, '1', '2');
              pair(uf, c.id, '3', '4');
            }
            continue;
          case 'impulse-relay-230v':
            if (energizedCoils[c.id] || st.closed === true) {
              pair(uf, c.id, '1', '2');
            }
            continue;
          case 'intermediate-switch':
            if (st.closed !== false) {
              pair(uf, c.id, 'L1', 'L3');
              pair(uf, c.id, 'L2', 'L4');
            } else {
              pair(uf, c.id, 'L1', 'L4');
              pair(uf, c.id, 'L2', 'L3');
            }
            continue;
          case 'din-start-stop-button':
            pair(uf, c.id, '11', '12');
            if (st.pressed) pair(uf, c.id, '13', '14');
            continue;
          case 'room-thermostat':
            if (closed) {
              pair(uf, c.id, 'L', 'LOAD_L');
              pair(uf, c.id, 'N', 'LOAD_N');
            }
            continue;
          case 'wifi-touch-switch-2g':
            if (closed || st.gangs?.[0]) pair(uf, c.id, 'L', 'L1');
            if (st.gangs?.[1]) pair(uf, c.id, 'L', 'L2');
            continue;
          case 'emergency-stop-button':
            if (!st.tripped) pair(uf, c.id, 'NC1', 'NC2');
            continue;

          // ── Batch 3 devices ──
          case 'mcb-breaker-1p':
          case 'fuse-holder-1p':
            if (closed) pair(uf, c.id, 'L_in', 'L_out');
            continue;
          case 'dc-mcb-breaker-2p':
            if (closed) {
              pair(uf, c.id, '1', '2');
              pair(uf, c.id, '3', '4');
            }
            continue;
          case 'mccb-breaker-3p-100a':
            if (closed) {
              pair(uf, c.id, 'L1', 'T1');
              pair(uf, c.id, 'L2', 'T2');
              pair(uf, c.id, 'L3', 'T3');
            }
            continue;
          case 'rccb-breaker-2p':
          case 'rcbo-breaker-2p':
          case 'voltage-protector-2p':
          case 'delay-timer-guard':
            if (closed) {
              pair(uf, c.id, 'L_in', 'L_out');
              pair(uf, c.id, 'N_in', 'N_out');
            }
            continue;
          case 'isolator-switch-2p':
            if (closed) {
              pair(uf, c.id, 'L_in', 'T1');
              pair(uf, c.id, 'N_in', 'T2');
            }
            continue;
          case 'din-terminal-blocks':
            pair(uf, c.id, 'L1_in', 'L1_out');
            pair(uf, c.id, 'L2_in', 'L2_out');
            pair(uf, c.id, 'N1_in', 'N1_out');
            pair(uf, c.id, 'N2_in', 'N2_out');
            pair(uf, c.id, 'PE1_in', 'PE1_out');
            pair(uf, c.id, 'PE2_in', 'PE2_out');
            continue;
          case 'thermal-overload-relay':
            pair(uf, c.id, 'L1', 'T1');
            pair(uf, c.id, 'L2', 'T2');
            pair(uf, c.id, 'L3', 'T3');
            if (!st.tripped) pair(uf, c.id, '95', '96');
            else pair(uf, c.id, '95', '98');
            continue;
          case 'ac-contactor-3p':
            if (energizedCoils[c.id] || st.closed === true) {
              pair(uf, c.id, 'L1', 'T1');
              pair(uf, c.id, 'L2', 'T2');
              pair(uf, c.id, 'L3', 'T3');
              pair(uf, c.id, '13', '14');
            }
            continue;
          case 'manual-changeover-switch': {
            const p = st.selectorPos ?? (closed ? 0 : 1);
            if (p === 0) {
              pair(uf, c.id, 'L1', 'LOAD_L');
              pair(uf, c.id, 'N1', 'LOAD_N');
            } else if (p === 2) {
              pair(uf, c.id, 'L2', 'LOAD_L');
              pair(uf, c.id, 'N2', 'LOAD_N');
            }
            continue;
          }
          case 'ats-changeover-2p': {
            const p = st.selectorPos ?? (closed ? 0 : 1);
            if (p === 0) {
              pair(uf, c.id, 'A_L', 'LOAD_L');
              pair(uf, c.id, 'A_N', 'LOAD_N');
            } else if (p === 2) {
              pair(uf, c.id, 'B_L', 'LOAD_L');
              pair(uf, c.id, 'B_N', 'LOAD_N');
            }
            continue;
          }
          case 'energy-meter-1p':
            pair(uf, c.id, 'L_in', 'L_out');
            pair(uf, c.id, 'N_in', 'N_out');
            continue;
          case 'energy-meter-3p-din':
            pair(uf, c.id, '1', '2');
            pair(uf, c.id, '3', '4');
            pair(uf, c.id, '5', '6');
            continue;
          case 'single-switch-1g':
          case 'bell-push-switch':
            if (closed || st.pressed) pair(uf, c.id, 'COM', 'L1');
            continue;
          case 'two-way-switch':
            pair(uf, c.id, 'COM', closed ? 'L2' : 'L1');
            continue;
          case 'double-switch-2g':
            if (st.gangs?.[0] ?? closed) pair(uf, c.id, 'COM1', 'L1_A');
            else pair(uf, c.id, 'COM1', 'L2_A');
            if (st.gangs?.[1]) pair(uf, c.id, 'COM2', 'L1_B');
            else pair(uf, c.id, 'COM2', 'L2_B');
            continue;
          case 'triple-switch-3g':
            pair(uf, c.id, 'COM1', st.gangs?.[0] ? '1_2' : '1_1');
            pair(uf, c.id, 'COM2', st.gangs?.[1] ? '2_2' : '2_1');
            pair(uf, c.id, 'COM3', st.gangs?.[2] ? '3_2' : '3_1');
            continue;
          case 'dp-heater-switch-45a':
            if (closed) {
              pair(uf, c.id, 'L_in', 'L_out');
              pair(uf, c.id, 'N_in', 'N_out');
            }
            continue;
          case 'dimmer-switch':
            if (closed) pair(uf, c.id, 'L_in', 'LOAD');
            continue;
          case 'fan-regulator':
            if (closed || (st.fanSpeed ?? 0) > 0) pair(uf, c.id, 'L_in', 'FAN_OUT');
            continue;
          case 'pir-motion-sensor-230v':
          case 'photocell-sensor-230v':
            if (closed) pair(uf, c.id, 'L', 'LOAD');
            continue;
          default:
            continue;
        }
      }

      switch (c.type) {
        // Breakers & RCDs & RCBOs & Fuse
        case 'lp_56':
        case 'lp_21':
          if (closed) pair(uf, c.id, '1', '2');
          break;
        case 'lp_57':
          if (closed) {
            pair(uf, c.id, '1', '2');
            pair(uf, c.id, '3', '4');
          }
          break;
        case 'lp_54':
        case 'lp_58':
          if (closed) {
            pair(uf, c.id, '1', '2');
            pair(uf, c.id, '3', '4');
            pair(uf, c.id, '5', '6');
          }
          break;
        case 'lp_55':
        case 'lp_59':
          if (closed) {
            pair(uf, c.id, '1', '2');
            pair(uf, c.id, '3', '4');
            pair(uf, c.id, '5', '6');
            pair(uf, c.id, 'N1', 'N2');
          }
          break;
        case 'lp_60':
          if (closed) {
            pair(uf, c.id, '1', '2');
            pair(uf, c.id, 'N1', 'N2');
          }
          break;
        case 'lp_61':
          if (closed) {
            pair(uf, c.id, '1', '2');
            pair(uf, c.id, '3', '4');
            pair(uf, c.id, '5', '6');
            pair(uf, c.id, 'N1', 'N2');
          }
          break;
        case 'lp_62':
          if (closed) {
            pair(uf, c.id, 'L_IN', 'L_OUT');
            pair(uf, c.id, 'N_IN', 'N_OUT');
          }
          break;
        case 'lp_63':
          if (closed) {
            pair(uf, c.id, 'L1', 'T1');
            pair(uf, c.id, 'L2', 'T2');
            pair(uf, c.id, 'L3', 'T3');
            pair(uf, c.id, 'N_IN', 'N_OUT');
          }
          break;

        // Distribution blocks / busbar / terminal block
        case 'lp_05':
          pair(uf, c.id, 'L1', '1');
          pair(uf, c.id, 'L2', '2');
          pair(uf, c.id, 'L3', '3');
          pair(uf, c.id, 'N', '5');
          pair(uf, c.id, 'PE', '6');
          break;
        case 'lp_06':
          pair(uf, c.id, 'IN1', 'IN2');
          pair(uf, c.id, 'IN1', 'O1');
          pair(uf, c.id, 'IN1', 'O2');
          pair(uf, c.id, 'IN1', 'O3');
          break;
        case 'lp_07':
          pair(uf, c.id, 'MAIN', 'O1');
          pair(uf, c.id, 'MAIN', 'O2');
          pair(uf, c.id, 'MAIN', 'O3');
          pair(uf, c.id, 'MAIN', 'O4');
          break;
        case 'lp_08':
          pair(uf, c.id, 'IN', 'OUT');
          break;

        // 1-way gang switches
        case 'sw_1g_1w':
          if (st.gangs?.[0] || st.closed) pair(uf, c.id, 'COM', 'L1');
          break;
        case 'sw_2g_1w':
          if (st.gangs?.[0]) pair(uf, c.id, 'COM', 'L1');
          if (st.gangs?.[1]) pair(uf, c.id, 'COM', 'L2');
          break;
        case 'sw_3g_1w':
          if (st.gangs?.[0]) pair(uf, c.id, 'COM', 'L1');
          if (st.gangs?.[1]) pair(uf, c.id, 'COM', 'L2');
          if (st.gangs?.[2]) pair(uf, c.id, 'COM', 'L3');
          break;
        case 'sw_4g_1w':
          if (st.gangs?.[0]) pair(uf, c.id, 'COM', 'L1');
          if (st.gangs?.[1]) pair(uf, c.id, 'COM', 'L2');
          if (st.gangs?.[2]) pair(uf, c.id, 'COM', 'L3');
          if (st.gangs?.[3]) pair(uf, c.id, 'COM', 'L4');
          break;

        // 2-way SPDT switches
        case 'sw_1g_2w': {
          const onB = st.gangs?.[0] ?? st.spdtPos === 'B';
          pair(uf, c.id, 'COM', onB ? 'L2' : 'L1');
          break;
        }
        case 'sw_2g_2w':
          pair(uf, c.id, 'C1', st.gangs?.[0] ? '1L2' : '1L1');
          pair(uf, c.id, 'C2', st.gangs?.[1] ? '2L2' : '2L1');
          break;
        case 'sw_3g_2w':
          pair(uf, c.id, 'C1', st.gangs?.[0] ? '1L2' : '1L1');
          pair(uf, c.id, 'C2', st.gangs?.[1] ? '2L2' : '2L1');
          pair(uf, c.id, 'C3', st.gangs?.[2] ? '3L2' : '3L1');
          break;
        case 'sw_4g_2w':
          pair(uf, c.id, 'C1', st.gangs?.[0] ? '1L2' : '1L1');
          pair(uf, c.id, 'C2', st.gangs?.[1] ? '2L2' : '2L1');
          pair(uf, c.id, 'C3', st.gangs?.[2] ? '3L2' : '3L1');
          pair(uf, c.id, 'C4', st.gangs?.[3] ? '4L2' : '4L1');
          break;

        // Fan speed regulator
        case 'sw_fan_reg':
          if ((st.fanSpeed ?? 0) > 0) pair(uf, c.id, 'L_IN', 'L_OUT');
          break;

        // 32A DP switch
        case 'sw_dp_32a':
          if (st.closed !== false) {
            pair(uf, c.id, 'L_IN', 'L_OUT');
            pair(uf, c.id, 'N_IN', 'N_OUT');
          }
          break;

        // Pushbuttons & E-Stop
        case 'lp_50':
          if (st.pressed) pair(uf, c.id, '3', '4');
          break;
        case 'lp_51':
          if (!st.pressed) pair(uf, c.id, '1', '2');
          break;
        case 'lp_52':
          if (!st.pressed) pair(uf, c.id, '1', '2');
          else pair(uf, c.id, '3', '4');
          break;

        // Contactors / Soft starter — actuated strictly by coil energization
        case 'lp_18':
          if (energizedCoils[c.id]) {
            pair(uf, c.id, '1', '2');
            pair(uf, c.id, '3', '4');
          }
          break;
        case 'lp_19':
          if (energizedCoils[c.id]) {
            pair(uf, c.id, '1', '2');
            pair(uf, c.id, '3', '4');
            pair(uf, c.id, '5', '6');
            pair(uf, c.id, '7', '8');
            pair(uf, c.id, '13', '14');
          } else {
            pair(uf, c.id, '21', '22');
          }
          break;
        case 'lp_53':
          if (energizedCoils[c.id] || st.energized) {
            pair(uf, c.id, 'L1', 'T1');
            pair(uf, c.id, 'L2', 'T2');
            pair(uf, c.id, 'L3', 'T3');
          }
          break;

        // Thermal overload relay
        case 'lp_22':
          pair(uf, c.id, 'L1', 'T1');
          pair(uf, c.id, 'L2', 'T2');
          pair(uf, c.id, 'L3', 'T3');
          if (!st.tripped) pair(uf, c.id, '95', '96');
          else pair(uf, c.id, '97', '98');
          break;

        // Timers / Relays
        case 'lp_11':
          if (energizedCoils[c.id] || st.energized) pair(uf, c.id, '15', '18');
          else pair(uf, c.id, '15', '16');
          break;
        case 'lp_12': {
          const healthy = (st.phaseFault ?? 'none') === 'none';
          if (healthy) pair(uf, c.id, '15', '18');
          else pair(uf, c.id, '15', '16');
          break;
        }
        case 'lp_13':
          if (energizedCoils[c.id]) pair(uf, c.id, '1', '2');
          break;
        case 'lp_14':
          if (energizedCoils[c.id]) {
            pair(uf, c.id, '9', '5');
            pair(uf, c.id, '10', '6');
            pair(uf, c.id, '11', '7');
            pair(uf, c.id, '12', '8');
          } else {
            pair(uf, c.id, '9', '1');
            pair(uf, c.id, '10', '2');
            pair(uf, c.id, '11', '3');
            pair(uf, c.id, '12', '4');
          }
          break;
        case 'lp_15':
          if (energizedCoils[c.id]) {
            pair(uf, c.id, '13', '14');
            pair(uf, c.id, '23', '24');
            pair(uf, c.id, '33', '34');
          } else {
            pair(uf, c.id, '41', '42');
          }
          break;
        case 'lp_16':
          if (energizedCoils[c.id]) {
            pair(uf, c.id, '1', '2');
            pair(uf, c.id, '3', '4');
          }
          break;
        case 'lp_17':
          if (st.energized || energizedCoils[c.id]) pair(uf, c.id, 'COM', 'NO');
          else pair(uf, c.id, 'COM', 'NC');
          break;

        // Phase selector switch (0, L1, L2, L3)
        case 'lp_23': {
          const pos = st.selectorPos ?? 1;
          if (pos === 1) pair(uf, c.id, 'L1', 'OUT');
          else if (pos === 2) pair(uf, c.id, 'L2', 'OUT');
          else if (pos === 3) pair(uf, c.id, 'L3', 'OUT');
          break;
        }

        // Changeover switch 30A
        case 'lp_43': {
          const src = st.selectorPos ?? 1;
          if (src === 1) {
            pair(uf, c.id, 'L1', 'LOUT');
            pair(uf, c.id, 'N1', 'NOUT');
          } else if (src === 2) {
            pair(uf, c.id, 'L2', 'LOUT');
            pair(uf, c.id, 'N2', 'NOUT');
          } else if (src === 3) {
            pair(uf, c.id, 'L3', 'LOUT');
            pair(uf, c.id, 'N3', 'NOUT');
          }
          break;
        }

        // Sensors
        case 'lp_46':
          if (st.sensorTriggered) pair(uf, c.id, 'COM', 'NO');
          else pair(uf, c.id, 'COM', 'NC');
          break;
        case 'lp_47':
          if (st.floatHigh) pair(uf, c.id, 'COM', 'NO');
          else pair(uf, c.id, 'COM', 'NC');
          break;
        case 'lp_48':
          if (st.sensorTriggered) pair(uf, c.id, '13', '14');
          else pair(uf, c.id, '21', '22');
          break;
        case 'lp_49':
          if (st.isDark !== false) pair(uf, c.id, 'LINE', 'LOAD');
          break;

        // kWh meters pass-through
        case 'lp_41':
          pair(uf, c.id, '1', '4');
          pair(uf, c.id, '2', '3');
          break;
        case 'lp_42':
          pair(uf, c.id, '1', '2');
          pair(uf, c.id, '3', '4');
          pair(uf, c.id, '5', '6');
          pair(uf, c.id, '7', '8');
          break;
        default:
          break;
      }
    }

    // Collect potentials by root
    const rootPots = new Map<string, Potential[]>();
    const pushPot = (key: string, pot: Potential) => {
      const r = uf.find(key);
      const list = rootPots.get(r) ?? [];
      if (!list.some((p) => p.id === pot.id)) list.push(pot);
      rootPots.set(r, list);
    };

    for (const c of components) {
      if (c.type === 'lp_01' && c.state.closed !== false) {
        const v = c.settings.gridVoltage ?? 230;
        pushPot(termKey(c.id, 'L1'), { id: `${c.id}:L1`, phaseTag: 'L1', voltageRMS: v, angleDeg: 0, sourceLabel: c.label });
        pushPot(termKey(c.id, 'L2'), { id: `${c.id}:L2`, phaseTag: 'L2', voltageRMS: v, angleDeg: -120, sourceLabel: c.label });
        pushPot(termKey(c.id, 'L3'), { id: `${c.id}:L3`, phaseTag: 'L3', voltageRMS: v, angleDeg: 120, sourceLabel: c.label });
        pushPot(termKey(c.id, 'N'), { id: `${c.id}:N`, phaseTag: 'N', voltageRMS: 0, angleDeg: 0, sourceLabel: c.label });
      }
      if (c.type === 'lp_02' && c.state.closed !== false) {
        const dcV = c.settings.dcVoltage ?? 24;
        pushPot(termKey(c.id, '+V'), { id: `${c.id}:+V`, phaseTag: 'DC+', voltageRMS: dcV, angleDeg: 0, sourceLabel: c.label });
        pushPot(termKey(c.id, '-V'), { id: `${c.id}:-V`, phaseTag: 'DC-', voltageRMS: 0, angleDeg: 0, sourceLabel: c.label });
      }
      if (c.type === 'lp_24' && c.state.alarmActive) {
        pushPot(termKey(c.id, 'NAC+'), { id: `${c.id}:NAC+`, phaseTag: 'DC+', voltageRMS: 24, angleDeg: 0, sourceLabel: c.label });
        pushPot(termKey(c.id, 'NAC-'), { id: `${c.id}:NAC-`, phaseTag: 'DC-', voltageRMS: 0, angleDeg: 0, sourceLabel: c.label });
      }
    }

    const netPotentials: Record<string, Potential[]> = {};
    for (const c of components) {
      const def = COMPONENT_CATALOG[c.type];
      if (def) {
        for (const t of def.terminals) {
          const k = termKey(c.id, t.id);
          netPotentials[k] = rootPots.get(uf.find(k)) ?? [];
        }
      }
      if (c.catalogId) {
        const pins = HOME_DEVICE_TERMINALS[c.catalogId];
        if (pins) {
          for (const p of pins) {
            const k = termKey(c.id, p.id);
            netPotentials[k] = rootPots.get(uf.find(k)) ?? [];
          }
        }
      }
    }
    return { netPotentials, uf };
  };

  // Pass 1: discover energized coils
  let pass = runPass();
  for (const c of components) {
    if (c.type === 'lp_18' || c.type === 'lp_19' || c.type === 'lp_11' || c.type === 'lp_14' || c.type === 'lp_15' || c.type === 'lp_16' || c.type === 'lp_53') {
      const a1 = pass.netPotentials[termKey(c.id, 'A1')];
      const a2 = pass.netPotentials[termKey(c.id, 'A2')];
      const coilPowered = (hasPhase(a1) && hasNeutral(a2)) || (hasPhase(a2) && hasNeutral(a1));
      if (c.type === 'lp_15') {
        // Safety relay requires coil power plus continuity across safety channels or direct A1-A2 power
        const s11 = pass.netPotentials[termKey(c.id, 'S11')];
        const s12 = pass.netPotentials[termKey(c.id, 'S12')];
        const s21 = pass.netPotentials[termKey(c.id, 'S21')];
        const s22 = pass.netPotentials[termKey(c.id, 'S22')];
        const chLinked =
          (hasPhase(s11) && hasPhase(s12)) ||
          (hasPhase(s21) && hasPhase(s22)) ||
          ((s11?.length ?? 0) === 0 && (s21?.length ?? 0) === 0);
        if (coilPowered && chLinked) energizedCoils[c.id] = true;
      } else if (coilPowered) {
        energizedCoils[c.id] = true;
      }
    } else if (c.type === 'lp_13') {
      const p1 = pass.netPotentials[termKey(c.id, '3+')];
      const p2 = pass.netPotentials[termKey(c.id, '4-')];
      if (hasPhase(p1) && hasNeutral(p2)) energizedCoils[c.id] = true;
    } else if (c.type === 'lp_17') {
      const l = pass.netPotentials[termKey(c.id, 'L')];
      const n = pass.netPotentials[termKey(c.id, 'N')];
      if (hasPhase(l) && hasNeutral(n)) energizedCoils[c.id] = true;
    }

    // Photo-simulated coil devices
    if (
      c.catalogId === 'modular-contactor-2p' ||
      c.catalogId === 'impulse-relay-230v' ||
      c.catalogId === 'ac-contactor-3p'
    ) {
      const a1 = pass.netPotentials[termKey(c.id, 'A1')];
      const a2 = pass.netPotentials[termKey(c.id, 'A2')];
      if ((hasPhase(a1) && hasNeutral(a2)) || (hasPhase(a2) && hasNeutral(a1))) {
        energizedCoils[c.id] = true;
      }
    } else if (c.catalogId === 'relay-socket-8pin') {
      const a1 = pass.netPotentials[termKey(c.id, '13')];
      const a2 = pass.netPotentials[termKey(c.id, '14')];
      if ((hasPhase(a1) && hasNeutral(a2)) || (hasPhase(a2) && hasNeutral(a1))) {
        energizedCoils[c.id] = true;
      }
    }
  }

  // Pass 2: re-solve with energized coils closed
  pass = runPass();
  const { netPotentials } = pass;

  // Evaluate loads, motors, lamps, sockets, meters, and phase relays
  const lampStates: Record<string, LampSimState> = {};
  const buzzerStates: Record<string, { ringing: boolean; voltageApplied: number }> = {};
  const socketStates: Record<string, { powered: boolean; voltageApplied: number; currentAmps: number }> = {};
  const meterStates: Record<string, { powered: boolean; voltageApplied: number; currentAmps: number }> = {};
  const phaseRelayStates: Record<string, { healthy: boolean; reasonAr: string }> = {};
  const motorStates: Record<string, MotorSimState> = {};
  let totalPowerWatts = 0;

  const protectorStates: SimulationResult['protectorStates'] = {};

  for (const c of components) {
    // Photo-simulated catalog devices: strictly powered only when live voltage actually reaches their terminals
    if (c.catalogId && HOME_DEVICE_TERMINALS[c.catalogId]) {
      const pins = HOME_DEVICE_TERMINALS[c.catalogId];
      const allPots: Potential[] = [];
      for (const p of pins) {
        const list = netPotentials[termKey(c.id, p.id)];
        if (list) allPots.push(...list);
      }
      const anyPhase = hasPhase(allPots);
      const anyNeutral = hasNeutral(allPots);
      const distinctPhases = getDistinctPhases(allPots);
      const isThreePhaseDevice =
        c.catalogId === 'voltage-protector-3p' ||
        c.catalogId === 'voltage-monitoring-relay-3p' ||
        c.catalogId === 'iraq-energy-meter-3p-wall' ||
        c.catalogId === 'energy-meter-3p-din' ||
        c.catalogId === 'phase-sequence-relay' ||
        c.catalogId === 'generator-ats-4p';
      const powered = isThreePhaseDevice
        ? (anyPhase && anyNeutral) || distinctPhases.size >= 2
        : anyPhase && anyNeutral;

      const vApplied = powered ? (isThreePhaseDevice && distinctPhases.size >= 2 ? 400 : 230) : 0;

      if (
        c.catalogId === 'led-bulb-lamp' ||
        c.catalogId === 'pilot-lamp-red-l1' ||
        c.catalogId === 'pilot-lamp-yellow-l2' ||
        c.catalogId === 'pilot-lamp-green-l3'
      ) {
        lampStates[c.id] = { lit: powered, voltageApplied: vApplied, currentAmps: powered ? 0.05 : 0 };
        if (powered) totalPowerWatts += 12;
      } else if (c.catalogId === 'din-buzzer-230v' || c.catalogId === 'electric-doorbell') {
        buzzerStates[c.id] = { ringing: powered, voltageApplied: vApplied };
        if (powered) totalPowerWatts += 10;
      } else if (
        c.catalogId === 'voltage-protector-3p' ||
        c.catalogId === 'voltage-protector-2p' ||
        c.catalogId === 'voltage-monitoring-relay-3p' ||
        c.catalogId === 'voltage-monitoring-relay-1p' ||
        c.catalogId === 'phase-sequence-relay' ||
        c.catalogId === 'delay-timer-guard' ||
        c.catalogId === 'iraq-auto-changeover-digital'
      ) {
        protectorStates[c.id] = {
          active: powered,
          measuredVoltage: vApplied,
          cutoffReason: powered ? 'ok' : 'no_supply',
        };
        meterStates[c.id] = { powered, voltageApplied: vApplied, currentAmps: 0 };
      } else if (
        c.catalogId === 'ceiling-fan-unit' ||
        c.catalogId === 'exhaust-fan-vent' ||
        c.catalogId === 'water-pump-motor' ||
        c.catalogId === 'washing-machine-front' ||
        c.catalogId === 'evaporative-air-cooler'
      ) {
        motorStates[c.id] = {
          running: powered,
          direction: powered ? 'cw' : 'stopped',
          connectionMode: powered ? 'single' : 'idle',
          currentAmps: powered ? 1.2 : 0,
          voltageApplied: vApplied,
          overloaded: false,
          phaseLoss: false,
        };
        if (powered) totalPowerWatts += 250;
      } else if (
        c.catalogId === 'usb-socket-13a' ||
        c.catalogId === 'din-rail-socket-16a' ||
        c.catalogId === 'socket-13a' ||
        c.catalogId === 'double-socket-13a'
      ) {
        socketStates[c.id] = { powered, voltageApplied: vApplied, currentAmps: 0 };
      } else {
        meterStates[c.id] = { powered, voltageApplied: vApplied, currentAmps: 0 };
      }
      continue;
    }

    if (c.type === 'lp_35') {
      const l = netPotentials[termKey(c.id, 'L')];
      const n = netPotentials[termKey(c.id, 'N')];
      const lit = (hasPhase(l) && hasNeutral(n)) || (hasPhase(n) && hasNeutral(l));
      const watts = c.settings.powerWatts ?? 9;
      lampStates[c.id] = { lit, voltageApplied: lit ? 230 : 0, currentAmps: lit ? watts / 230 : 0 };
      if (lit) totalPowerWatts += watts;
    } else if (c.type === 'lp_27') {
      const p = netPotentials[termKey(c.id, '+')];
      const m = netPotentials[termKey(c.id, '-')];
      const ringing = hasPhase(p) && hasNeutral(m);
      buzzerStates[c.id] = { ringing, voltageApplied: ringing ? 24 : 0 };
      if (ringing) totalPowerWatts += 15;
    } else if (c.type === 'sw_socket_13a') {
      const l = netPotentials[termKey(c.id, 'L')];
      const n = netPotentials[termKey(c.id, 'N')];
      const powered = c.state.closed !== false && hasPhase(l) && hasNeutral(n);
      const watts = c.settings.powerWatts ?? 1200;
      socketStates[c.id] = { powered, voltageApplied: powered ? 230 : 0, currentAmps: powered ? watts / 230 : 0 };
      if (powered) totalPowerWatts += watts;
    } else if (c.type === 'lp_28' || c.type === 'lp_29' || c.type === 'lp_31' || c.type === 'lp_32' || c.type === 'lp_33' || c.type === 'lp_34') {
      const l = netPotentials[termKey(c.id, 'L')];
      const n = netPotentials[termKey(c.id, 'N')];
      const powered = hasPhase(l) && hasNeutral(n);
      const watts = c.settings.powerWatts ?? 1000;
      motorStates[c.id] = {
        running: powered,
        direction: powered ? 'cw' : 'stopped',
        connectionMode: powered ? 'single' : 'idle',
        currentAmps: powered ? watts / 230 : 0,
        voltageApplied: powered ? 230 : 0,
        overloaded: false,
        phaseLoss: false,
      };
      if (powered) totalPowerWatts += watts;
    } else if (c.type === 'lp_30') {
      const l1 = netPotentials[termKey(c.id, 'L1')];
      const n = netPotentials[termKey(c.id, 'N')];
      const powered = hasPhase(l1) && hasNeutral(n);
      const watts = c.settings.powerWatts ?? 4500;
      lampStates[c.id] = { lit: powered, voltageApplied: powered ? 230 : 0, currentAmps: powered ? watts / 230 : 0 };
      if (powered) totalPowerWatts += watts;
    } else if (c.type === 'lp_36') {
      const l = netPotentials[termKey(c.id, 'L')];
      const n = netPotentials[termKey(c.id, 'N')];
      const running = hasPhase(l) && hasNeutral(n);
      const watts = (c.settings.powerKw ?? 1.1) * 1000;
      motorStates[c.id] = {
        running,
        direction: running ? 'cw' : 'stopped',
        connectionMode: running ? 'single' : 'idle',
        currentAmps: running ? watts / (230 * 0.85) : 0,
        voltageApplied: running ? 230 : 0,
        overloaded: false,
        phaseLoss: false,
      };
      if (running) totalPowerWatts += watts;
    } else if (c.type === 'lp_37') {
      const phases = new Set<string>([
        ...getDistinctPhases(netPotentials[termKey(c.id, 'U1')]),
        ...getDistinctPhases(netPotentials[termKey(c.id, 'V1')]),
        ...getDistinctPhases(netPotentials[termKey(c.id, 'W1')]),
      ]);
      const running = phases.size === 3;
      const phaseLoss = phases.size > 0 && phases.size < 3;
      const watts = (c.settings.powerKw ?? 4) * 1000;
      motorStates[c.id] = {
        running,
        direction: running ? 'cw' : 'stopped',
        connectionMode: running ? 'star' : phaseLoss ? 'fault' : 'idle',
        currentAmps: running ? watts / (Math.sqrt(3) * 400 * 0.85) : 0,
        voltageApplied: running ? 400 : 0,
        overloaded: false,
        phaseLoss,
      };
      if (running) totalPowerWatts += watts;
      if (phaseLoss) {
        faults.push({
          id: `fl_${c.id}`,
          severity: 'error',
          type: 'phase_loss',
          componentIds: [c.id],
          wireIds: [],
          title: `سقوط فيز على ${c.label}`,
          locationText: c.label,
          reasonText: `وصل المحرك ${phases.size} من أصل 3 فازات فقط.`,
          solutionText: 'افحص القواطع والكونتاكتور وتأكد من وصول L1 وL2 وL3 إلى U1 وV1 وW1.',
        });
      }
    } else if (c.type === 'lp_38' || c.type === 'lp_39') {
      const l = netPotentials[termKey(c.id, 'L')];
      const n = netPotentials[termKey(c.id, 'N')];
      const powered = hasPhase(l) && hasNeutral(n);
      meterStates[c.id] = { powered, voltageApplied: powered ? 230 : 0, currentAmps: totalPowerWatts / 230 };
    } else if (c.type === 'lp_40') {
      const v1 = netPotentials[termKey(c.id, 'V1')];
      const n = netPotentials[termKey(c.id, 'N')];
      const powered = hasPhase(v1) && hasNeutral(n);
      meterStates[c.id] = { powered, voltageApplied: powered ? 400 : 0, currentAmps: 0 };
    } else if (c.type === 'lp_12') {
      const fault = c.state.phaseFault ?? 'none';
      phaseRelayStates[c.id] = {
        healthy: fault === 'none',
        reasonAr: fault === 'none' ? 'الأطوار سليمة' : `عطل طور: ${fault}`,
      };
    }
  }

  // Energized wires
  const energizedWires: SimulationResult['energizedWires'] = {};
  for (const w of wires) {
    const pots = netPotentials[termKey(w.fromComponentId, w.fromTerminalId)] ?? [];
    const active = pots.length > 0;
    energizedWires[w.id] = {
      energized: active,
      carryingCurrent: active && totalPowerWatts > 0,
      phaseTag: pots[0]?.phaseTag,
    };
  }

  const totalCurrentAmps = dominantVoltage === 400
    ? totalPowerWatts / (Math.sqrt(3) * 400 * 0.85)
    : totalPowerWatts / 230;

  return {
    isRunning: true,
    netPotentials,
    energizedWires,
    energizedCoils,
    lampStates,
    buzzerStates,
    socketStates,
    indSocketStates: {},
    meterStates,
    protectorStates,
    phaseRelayStates,
    motorStates,
    faults,
    trippedComponents,
    blownFuses,
    totalPowerWatts: Math.round(totalPowerWatts),
    totalCurrentAmps: Number(totalCurrentAmps.toFixed(2)),
    dominantVoltage,
  };
}
