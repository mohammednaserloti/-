import {
  CCLadderRung,
  CCMotorRuntime,
  CCNode,
  CCPotential,
  CCSimResult,
  CCTimerRuntime,
  CCWire,
} from './types';

export interface SimMemory {
  timerStates: Record<string, CCTimerRuntime>;
  counterStates: Record<string, { count: number; preset: number; done: boolean; lastPulse: boolean; lastDnPulse?: boolean }>;
  impulseStates: Record<string, { latched: boolean; lastPulse: boolean }>;
  hourMeters: Record<string, number>;
  plcMemory: Record<string, boolean>;
  plcTimers: Record<string, number>;
  motorSpeedPct: Record<string, number>;
}

export function createInitialSimMemory(): SimMemory {
  return {
    timerStates: {},
    counterStates: {},
    impulseStates: {},
    hourMeters: {},
    plcMemory: {},
    plcTimers: {},
    motorSpeedPct: {},
  };
}

const LIVE_HOT: Set<CCPotential> = new Set(['L', 'L1', 'L2', 'L3', 'DC+']);
const RETURN_POT: Set<CCPotential> = new Set(['N', 'DC-']);

function hasHot(pots?: Set<CCPotential>): boolean {
  if (!pots) return false;
  for (const p of pots) if (LIVE_HOT.has(p)) return true;
  return false;
}

function hasReturn(pots?: Set<CCPotential>): boolean {
  if (!pots) return false;
  for (const p of pots) if (RETURN_POT.has(p)) return true;
  return false;
}

function hasPotential(pots: Set<CCPotential> | undefined, target: CCPotential): boolean {
  return Boolean(pots && pots.has(target));
}

function hasAny(pots?: Set<CCPotential>): boolean {
  return Boolean(pots && pots.size > 0);
}

function getWireColor(pots: Set<CCPotential>, fallback: string): string {
  if (pots.size === 0) return fallback;
  if (pots.has('L1') || pots.has('L')) return '#ef4444';
  if (pots.has('L2')) return '#f59e0b';
  if (pots.has('L3')) return '#3b82f6';
  if (pots.has('DC+')) return '#ec4899';
  if (pots.has('N')) return '#0ea5e9';
  if (pots.has('DC-')) return '#94a3b8';
  if (pots.has('PE')) return '#10b981';
  return fallback;
}

function pickPrimaryPotential(pots: Set<CCPotential>): CCPotential | null {
  if (pots.size === 0) return null;
  if (pots.has('L1')) return 'L1';
  if (pots.has('L2')) return 'L2';
  if (pots.has('L3')) return 'L3';
  if (pots.has('L')) return 'L';
  if (pots.has('DC+')) return 'DC+';
  if (pots.has('N')) return 'N';
  if (pots.has('DC-')) return 'DC-';
  if (pots.has('PE')) return 'PE';
  return 'MIX';
}

function addEdge(adj: Map<string, string[]>, a: string, b: string) {
  let listA = adj.get(a);
  if (!listA) {
    listA = [];
    adj.set(a, listA);
  }
  listA.push(b);

  let listB = adj.get(b);
  if (!listB) {
    listB = [];
    adj.set(b, listB);
  }
  listB.push(a);
}

function isClosedBool(node: CCNode, def = true): boolean {
  return node.state.closed !== undefined ? node.state.closed : def;
}

function computeInternalEdges(
  nodes: CCNode[],
  energizedCoils: Record<string, boolean>,
  trippedOverloads: Record<string, boolean>,
  phaseFailureHealthy: Record<string, boolean>,
  timerStates: Record<string, CCTimerRuntime>,
  counterStates: Record<string, { count: number; preset: number; done: boolean }>,
  impulseStates: Record<string, boolean>,
  plcOutputs: Record<string, boolean>
): Array<[string, string]> {
  const edges: Array<[string, string]> = [];
  const k = (id: string, pin: string) => `${id}:${pin}`;

  for (const node of nodes) {
    const tag = node.tag.toUpperCase();
    switch (node.type) {
      case 'mcb_1p':
        if (!node.state.tripped && isClosedBool(node, true)) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
        }
        break;
      case 'mcb_2p':
        if (!node.state.tripped && isClosedBool(node, true)) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
          edges.push([k(node.id, '3'), k(node.id, '4')]);
        }
        break;
      case 'mcb_3p':
      case 'mccb_3p':
        if (!node.state.tripped && isClosedBool(node, true)) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
          edges.push([k(node.id, '3'), k(node.id, '4')]);
          edges.push([k(node.id, '5'), k(node.id, '6')]);
        }
        break;
      case 'terminal_block':
        edges.push([k(node.id, '1'), k(node.id, '2')]);
        edges.push([k(node.id, '2'), k(node.id, '3')]);
        edges.push([k(node.id, '3'), k(node.id, '4')]);
        break;
      case 'mcb_4p':
      case 'rccb_4p':
        if (!node.state.tripped && isClosedBool(node, true)) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
          edges.push([k(node.id, '3'), k(node.id, '4')]);
          edges.push([k(node.id, '5'), k(node.id, '6')]);
          edges.push([k(node.id, '7'), k(node.id, '8')]);
        }
        break;
      case 'rccb_2p':
        if (!node.state.tripped && isClosedBool(node, true)) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
          edges.push([k(node.id, '3'), k(node.id, '4')]);
        }
        break;
      case 'switch_fuse':
        if (!node.state.tripped && isClosedBool(node, true)) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
        }
        break;
      case 'ammeter':
        // Series current meter always passes current through
        edges.push([k(node.id, 'I1'), k(node.id, 'I2')]);
        break;
      case 'overload': {
        // Power poles always pass through unless physically isolated
        edges.push([k(node.id, '1'), k(node.id, '2')]);
        edges.push([k(node.id, '3'), k(node.id, '4')]);
        edges.push([k(node.id, '5'), k(node.id, '6')]);
        const tripped = Boolean(node.state.tripped || trippedOverloads[tag]);
        if (!tripped) {
          edges.push([k(node.id, '95'), k(node.id, '96')]);
        } else {
          edges.push([k(node.id, '97'), k(node.id, '98')]);
        }
        break;
      }
      case 'safety_relay':
        if (energizedCoils[tag]) {
          edges.push([k(node.id, '13'), k(node.id, '14')]);
          edges.push([k(node.id, '23'), k(node.id, '24')]);
        }
        break;
      case 'phase_failure': {
        const ok = Boolean(phaseFailureHealthy[tag]);
        if (ok) {
          edges.push([k(node.id, '15'), k(node.id, '18')]);
        } else {
          edges.push([k(node.id, '15'), k(node.id, '16')]);
        }
        break;
      }
      case 'contactor_2p':
        if (energizedCoils[tag]) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
          edges.push([k(node.id, '3'), k(node.id, '4')]);
        }
        break;
      case 'contactor_3p':
        if (energizedCoils[tag]) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
          edges.push([k(node.id, '3'), k(node.id, '4')]);
          edges.push([k(node.id, '5'), k(node.id, '6')]);
        }
        break;
      case 'relay_dpdt':
        if (energizedCoils[tag]) {
          edges.push([k(node.id, '11'), k(node.id, '14')]);
          edges.push([k(node.id, '21'), k(node.id, '24')]);
        } else {
          edges.push([k(node.id, '11'), k(node.id, '12')]);
          edges.push([k(node.id, '21'), k(node.id, '22')]);
        }
        break;
      case 'contactor_4p':
        if (energizedCoils[tag]) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
          edges.push([k(node.id, '3'), k(node.id, '4')]);
          edges.push([k(node.id, '5'), k(node.id, '6')]);
          edges.push([k(node.id, '7'), k(node.id, '8')]);
        }
        break;
      case 'impulse_relay':
        if (impulseStates[tag]) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
        }
        break;
      case 'aux_no':
        if (energizedCoils[tag]) {
          edges.push([k(node.id, '13'), k(node.id, '14')]);
        }
        break;
      case 'aux_nc':
        if (!energizedCoils[tag]) {
          edges.push([k(node.id, '21'), k(node.id, '22')]);
        }
        break;
      case 'aux_changeover':
        if (energizedCoils[tag]) {
          edges.push([k(node.id, '11'), k(node.id, '14')]);
        } else {
          edges.push([k(node.id, '11'), k(node.id, '12')]);
        }
        break;
      case 'timed_no':
        if (timerStates[tag]?.outputActive) {
          edges.push([k(node.id, '17'), k(node.id, '18')]);
        }
        break;
      case 'timed_nc':
        if (!timerStates[tag]?.outputActive) {
          edges.push([k(node.id, '15'), k(node.id, '16')]);
        }
        break;
      case 'timer_star_delta':
        if (energizedCoils[tag]) {
          if (timerStates[tag]?.outputActive) {
            edges.push([k(node.id, '15'), k(node.id, '28')]);
          } else {
            edges.push([k(node.id, '15'), k(node.id, '18')]);
          }
        }
        break;
      case 'counter_up':
      case 'counter_down':
      case 'counter_up_down':
        if (counterStates[tag]?.done) {
          edges.push([k(node.id, '13'), k(node.id, '14')]);
        }
        break;
      case 'pb_no':
      case 'pb_illuminated':
      case 'foot_switch':
        if (node.state.pressed || node.state.held) {
          edges.push([k(node.id, '3'), k(node.id, '4')]);
        }
        break;
      case 'pb_nc':
        if (!(node.state.pressed || node.state.held)) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
        }
        break;
      case 'pb_double':
        if (node.state.pressed || node.state.held) {
          edges.push([k(node.id, '3'), k(node.id, '4')]);
        } else {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
        }
        break;
      case 'selector_2':
      case 'selector_key':
        if ((node.state.pos ?? 0) === 1) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
        }
        break;
      case 'selector_3': {
        const pos = node.state.pos ?? 1;
        if (pos === 0) edges.push([k(node.id, '1'), k(node.id, '2')]);
        if (pos === 2) edges.push([k(node.id, '1'), k(node.id, '3')]);
        break;
      }
      case 'cam_changeover': {
        const pos = node.state.pos ?? 1;
        if (pos === 0) edges.push([k(node.id, 'C'), k(node.id, '1')]);
        if (pos === 2) edges.push([k(node.id, 'C'), k(node.id, '2')]);
        break;
      }
      case 'toggle_spdt': {
        const pos = node.state.pos ?? 0;
        if (pos === 0) edges.push([k(node.id, '1'), k(node.id, '2')]);
        else edges.push([k(node.id, '1'), k(node.id, '3')]);
        break;
      }
      case 'estop':
        if (!node.state.latched) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
        }
        break;
      case 'limit_switch':
      case 'float_switch':
        if (node.state.triggered) {
          edges.push([k(node.id, '1'), k(node.id, '4')]);
        } else {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
        }
        break;
      case 'pressure_switch':
      case 'thermostat':
      case 'flow_switch':
      case 'reed_switch':
        if (node.state.triggered) {
          edges.push([k(node.id, '1'), k(node.id, '2')]);
        }
        break;
      case 'soft_starter':
      case 'vfd':
        // Handled after checking control command pin
        break;
      case 'plc_unit':
        // PLC outputs Q0.x connect internally to L/+ pin when output bit is ON
        ['Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'Q0.5'].forEach((q) => {
          if (plcOutputs[q]) {
            edges.push([k(node.id, 'L'), k(node.id, q)]);
          }
        });
        break;
      default:
        break;
    }
  }

  return edges;
}

function propagatePotentials(
  nodes: CCNode[],
  wires: CCWire[],
  internalEdges: Array<[string, string]>,
  extraSeeds: Array<{ key: string; pot: CCPotential }> = []
): Record<string, Set<CCPotential>> {
  const adj = new Map<string, string[]>();
  const pinPotential: Record<string, Set<CCPotential>> = {};

  const getSet = (key: string) => {
    let s = pinPotential[key];
    if (!s) {
      s = new Set<CCPotential>();
      pinPotential[key] = s;
    }
    return s;
  };

  for (const w of wires) {
    addEdge(adj, `${w.fromNodeId}:${w.fromPinId}`, `${w.toNodeId}:${w.toPinId}`);
  }
  for (const [a, b] of internalEdges) {
    addEdge(adj, a, b);
  }

  const seeds: Array<{ key: string; pot: CCPotential }> = [];
  for (const n of nodes) {
    if (n.type === 'src_l') seeds.push({ key: `${n.id}:out`, pot: 'L' });
    if (n.type === 'src_n') seeds.push({ key: `${n.id}:out`, pot: 'N' });
    if (n.type === 'src_pe') seeds.push({ key: `${n.id}:out`, pot: 'PE' });
    if (n.type === 'src_dc_pos') seeds.push({ key: `${n.id}:out`, pot: 'DC+' });
    if (n.type === 'src_dc_neg') seeds.push({ key: `${n.id}:out`, pot: 'DC-' });
    if (n.type === 'battery_dc') {
      seeds.push({ key: `${n.id}:POS`, pot: 'DC+' });
      seeds.push({ key: `${n.id}:NEG`, pot: 'DC-' });
    }
    if (n.type === 'src_3ph') {
      seeds.push({ key: `${n.id}:L1`, pot: 'L1' });
      seeds.push({ key: `${n.id}:L2`, pot: 'L2' });
      seeds.push({ key: `${n.id}:L3`, pot: 'L3' });
      seeds.push({ key: `${n.id}:N`, pot: 'N' });
      seeds.push({ key: `${n.id}:PE`, pot: 'PE' });
    }
  }
  for (const es of extraSeeds) {
    seeds.push(es);
  }

  // BFS per potential seed
  for (const seed of seeds) {
    const queue: string[] = [seed.key];
    const visited = new Set<string>([seed.key]);
    getSet(seed.key).add(seed.pot);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const neighbors = adj.get(curr);
      if (!neighbors) continue;
      for (const next of neighbors) {
        if (!visited.has(next)) {
          visited.add(next);
          getSet(next).add(seed.pot);
          queue.push(next);
        }
      }
    }
  }

  return pinPotential;
}

function isTwoTerminalEnergized(
  pinPotential: Record<string, Set<CCPotential>>,
  nodeId: string,
  pinA: string,
  pinB: string
): boolean {
  const a = pinPotential[`${nodeId}:${pinA}`];
  const b = pinPotential[`${nodeId}:${pinB}`];
  if (!a || !b) return false;
  return (hasHot(a) && hasReturn(b)) || (hasHot(b) && hasReturn(a));
}

function evalLadder(
  rungs: CCLadderRung[],
  plcInputs: Record<string, boolean>,
  memory: SimMemory,
  dtSec: number
): { plcOutputs: Record<string, boolean>; ladderActiveElements: Record<string, boolean> } {
  const plcOutputs: Record<string, boolean> = {};
  const ladderActiveElements: Record<string, boolean> = {};

  const readAddr = (addr: string): boolean => {
    if (addr.startsWith('I')) return Boolean(plcInputs[addr]);
    if (addr.startsWith('M')) return Boolean(memory.plcMemory[addr]);
    if (addr.startsWith('Q')) return Boolean(plcOutputs[addr]);
    if (addr.startsWith('T')) return Boolean(memory.plcMemory[addr]);
    return false;
  };

  for (const rung of rungs) {
    let power: boolean = true;
    for (const el of rung.inputs) {
      if (el.kind === 'NO') {
        const ok: boolean = readAddr(el.address);
        ladderActiveElements[el.id] = power && ok;
        power = power && ok;
      } else if (el.kind === 'NC') {
        const ok: boolean = !readAddr(el.address);
        ladderActiveElements[el.id] = power && ok;
        power = power && ok;
      } else if (el.kind === 'TON') {
        const preset: number = el.presetSec ?? 3;
        const prev: number = memory.plcTimers[el.id] ?? 0;
        const next: number = power ? Math.min(preset, prev + dtSec) : 0;
        memory.plcTimers[el.id] = next;
        const done: boolean = power && next >= preset;
        if (el.address.startsWith('T')) {
          memory.plcMemory[el.address] = done;
        }
        ladderActiveElements[el.id] = done;
        power = done;
      }
    }

    const out = rung.output;
    ladderActiveElements[out.id] = power;
    if (out.kind === 'COIL') {
      if (out.address.startsWith('Q')) plcOutputs[out.address] = power;
      else memory.plcMemory[out.address] = power;
    } else if (out.kind === 'SET') {
      if (power) {
        if (out.address.startsWith('Q')) plcOutputs[out.address] = true;
        else memory.plcMemory[out.address] = true;
      }
    } else if (out.kind === 'RST') {
      if (power) {
        if (out.address.startsWith('Q')) plcOutputs[out.address] = false;
        else memory.plcMemory[out.address] = false;
      }
    }
  }

  return { plcOutputs, ladderActiveElements };
}

export function stepClassicControlSim(
  nodes: CCNode[],
  wires: CCWire[],
  ladderRungs: CCLadderRung[],
  memory: SimMemory,
  dtSec: number,
  isRunning: boolean
): CCSimResult {
  if (!isRunning) {
    return {
      isRunning: false,
      pinPotential: {},
      wireState: {},
      energizedCoils: {},
      trippedOverloads: {},
      phaseFailureHealthy: {},
      timerStates: {},
      counterStates: {},
      impulseStates: {},
      meterReadings: {},
      activeNodes: {},
      motorStates: {},
      buzzerActive: false,
      plcInputs: {},
      plcOutputs: {},
      plcMemory: {},
      ladderActiveElements: {},
      alerts: [],
    };
  }

  const energizedCoils: Record<string, boolean> = {};
  const trippedOverloads: Record<string, boolean> = {};
  const phaseFailureHealthy: Record<string, boolean> = {};
  const activeNodes: Record<string, boolean> = {};
  const motorStates: Record<string, CCMotorRuntime> = {};
  const alerts: string[] = [];

  for (const n of nodes) {
    if (n.type === 'overload' && n.state.tripped) {
      trippedOverloads[n.tag.toUpperCase()] = true;
      alerts.push(`الأوفرلود ${n.tag} مفصول بسبب زيادة الحمل`);
    }
    if (n.type === 'phase_failure') {
      phaseFailureHealthy[n.tag.toUpperCase()] = !n.state.phaseLost || n.state.phaseLost === 'none';
    }
  }

  let pinPotential: Record<string, Set<CCPotential>> = {};
  let plcInputs: Record<string, boolean> = {};
  let plcOutputs: Record<string, boolean> = {};
  let ladderActiveElements: Record<string, boolean> = {};
  const counterSummary: Record<string, { count: number; preset: number; done: boolean }> = {};
  const impulseSummary: Record<string, boolean> = {};
  const meterReadings: Record<string, string> = {};

  for (const [tag, st] of Object.entries(memory.counterStates)) {
    counterSummary[tag] = { count: st.count, preset: st.preset, done: st.done };
  }
  for (const [tag, st] of Object.entries(memory.impulseStates)) {
    impulseSummary[tag] = st.latched;
  }

  // Fixed-point convergence pass (up to 6 iterations for latching & interlocks)
  for (let pass = 0; pass < 6; pass++) {
    const internalEdges = computeInternalEdges(
      nodes,
      energizedCoils,
      trippedOverloads,
      phaseFailureHealthy,
      memory.timerStates,
      counterSummary,
      impulseSummary,
      plcOutputs
    );

    // Add Soft Starter / VFD / Electronic sensors output conductance when powered
    const passExtraSeeds: Array<{ key: string; pot: CCPotential }> = [];
    for (const n of nodes) {
      if (n.type === 'soft_starter' && hasHot(pinPotential[`${n.id}:CMD`])) {
        internalEdges.push([`${n.id}:L1`, `${n.id}:T1`]);
        internalEdges.push([`${n.id}:L2`, `${n.id}:T2`]);
        internalEdges.push([`${n.id}:L3`, `${n.id}:T3`]);
      }
      if (n.type === 'vfd' && hasHot(pinPotential[`${n.id}:RUN`])) {
        internalEdges.push([`${n.id}:L1`, `${n.id}:U`]);
        internalEdges.push([`${n.id}:L2`, `${n.id}:V`]);
        internalEdges.push([`${n.id}:L3`, `${n.id}:W`]);
      }
      if (n.type === 'proximity_no' || n.type === 'proximity_nc' || n.type === 'capacitive_sensor') {
        const powered = isTwoTerminalEnergized(pinPotential, n.id, 'BN', 'BU');
        const active = n.type === 'proximity_nc' ? !n.state.triggered : Boolean(n.state.triggered);
        if (powered && active) {
          internalEdges.push([`${n.id}:BN`, `${n.id}:BK`]);
        }
      }
      if (n.type === 'photo_sensor' || n.type === 'motion_pir') {
        const powered = isTwoTerminalEnergized(pinPotential, n.id, 'L', 'N');
        if (powered && n.state.triggered) {
          internalEdges.push([`${n.id}:L`, `${n.id}:OUT`]);
        }
      }
      if (n.type === 'time_switch_24h' || n.type === 'temp_controller') {
        const powered = isTwoTerminalEnergized(pinPotential, n.id, 'L', 'N');
        if (powered && n.state.triggered) {
          internalEdges.push([`${n.id}:1`, `${n.id}:2`]);
        }
      }
      if (n.type === 'ssr_relay') {
        const trigger = isTwoTerminalEnergized(pinPotential, n.id, 'IN+', 'IN-');
        if (trigger) {
          internalEdges.push([`${n.id}:L1`, `${n.id}:T1`]);
        }
      }
      if (n.type === 'voltage_relay') {
        const powered = isTwoTerminalEnergized(pinPotential, n.id, 'L', 'N');
        if (powered && !n.state.voltageFault) {
          internalEdges.push([`${n.id}:15`, `${n.id}:18`]);
        } else {
          internalEdges.push([`${n.id}:15`, `${n.id}:16`]);
        }
      }
      if (n.type === 'level_relay') {
        const powered = isTwoTerminalEnergized(pinPotential, n.id, 'A1', 'A2');
        if (powered && !n.state.levelFull) {
          internalEdges.push([`${n.id}:15`, `${n.id}:18`]);
        } else {
          internalEdges.push([`${n.id}:15`, `${n.id}:16`]);
        }
      }
      // Secondary isolated supplies from AC Transformer / 24V DC Power Supply
      if (n.type === 'transformer_ac') {
        if (isTwoTerminalEnergized(pinPotential, n.id, 'P1', 'P2')) {
          passExtraSeeds.push({ key: `${n.id}:S1`, pot: 'L' });
          passExtraSeeds.push({ key: `${n.id}:S2`, pot: 'N' });
        }
      }
      if (n.type === 'power_supply_24v') {
        if (isTwoTerminalEnergized(pinPotential, n.id, 'L', 'N')) {
          passExtraSeeds.push({ key: `${n.id}:DC+`, pot: 'DC+' });
          passExtraSeeds.push({ key: `${n.id}:DC-`, pot: 'DC-' });
        }
      }
    }

    pinPotential = propagatePotentials(nodes, wires, internalEdges, passExtraSeeds);

    // Check Phase Failure Relays based on actual L1/L2/L3 presence & simulated loss
    for (const n of nodes) {
      if (n.type === 'phase_failure') {
        const tag = n.tag.toUpperCase();
        const hasL1 = hasPotential(pinPotential[`${n.id}:L1`], 'L1');
        const hasL2 = hasPotential(pinPotential[`${n.id}:L2`], 'L2');
        const hasL3 = hasPotential(pinPotential[`${n.id}:L3`], 'L3');
        const simLoss = n.state.phaseLost && n.state.phaseLost !== 'none';
        const ok = hasL1 && hasL2 && hasL3 && !simLoss;
        phaseFailureHealthy[tag] = ok;
      }
    }

    // Check Coils & Safety Relays
    let changed = false;
    for (const n of nodes) {
      if (
        n.type === 'contactor_coil' ||
        n.type === 'relay_coil' ||
        n.type === 'relay_dpdt' ||
        n.type === 'safety_relay' ||
        n.type === 'timer_ton' ||
        n.type === 'timer_tof' ||
        n.type === 'timer_flash' ||
        n.type === 'timer_interval' ||
        n.type === 'timer_star_delta'
      ) {
        const on = isTwoTerminalEnergized(pinPotential, n.id, 'A1', 'A2');
        const tag = n.tag.toUpperCase();
        if (Boolean(energizedCoils[tag]) !== on) {
          energizedCoils[tag] = on;
          changed = true;
        }
        activeNodes[n.id] = on;
      }
    }

    // Read PLC inputs and evaluate Ladder
    plcInputs = {};
    const plcNode = nodes.find((n) => n.type === 'plc_unit');
    if (plcNode) {
      ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'I0.5'].forEach((addr) => {
        plcInputs[addr] = hasHot(pinPotential[`${plcNode.id}:${addr}`]);
      });
      const res = evalLadder(ladderRungs, plcInputs, memory, pass === 0 ? dtSec : 0);
      plcOutputs = res.plcOutputs;
      ladderActiveElements = res.ladderActiveElements;
    }

    if (!changed && pass >= 1) break;
  }

  // Advance Timer, Counter, and Impulse Relay states once per frame
  for (const n of nodes) {
    if (
      n.type === 'timer_ton' ||
      n.type === 'timer_tof' ||
      n.type === 'timer_flash' ||
      n.type === 'timer_interval' ||
      n.type === 'timer_star_delta'
    ) {
      const tag = n.tag.toUpperCase();
      const preset = Math.max(0.2, n.settings.presetSec ?? 3);
      const energized = Boolean(energizedCoils[tag]);
      const mode: 'TON' | 'TOF' | 'FLASH' =
        n.type === 'timer_tof' ? 'TOF' : n.type === 'timer_flash' ? 'FLASH' : 'TON';

      const prev: CCTimerRuntime = memory.timerStates[tag] ?? {
        elapsedSec: 0,
        presetSec: preset,
        running: false,
        outputActive: false,
        flashState: false,
        mode,
      };
      prev.presetSec = preset;
      prev.mode = mode;

      if (n.type === 'timer_interval') {
        if (energized) {
          prev.running = prev.elapsedSec < preset;
          prev.elapsedSec = Math.min(preset, prev.elapsedSec + dtSec);
          prev.outputActive = prev.elapsedSec < preset;
        } else {
          prev.running = false;
          prev.elapsedSec = 0;
          prev.outputActive = false;
        }
      } else if (mode === 'TON') {
        if (energized) {
          prev.running = prev.elapsedSec < preset;
          prev.elapsedSec = Math.min(preset, prev.elapsedSec + dtSec);
          prev.outputActive = prev.elapsedSec >= preset;
        } else {
          prev.running = false;
          prev.elapsedSec = 0;
          prev.outputActive = false;
        }
      } else if (mode === 'TOF') {
        if (energized) {
          prev.running = false;
          prev.elapsedSec = 0;
          prev.outputActive = true;
        } else if (prev.outputActive) {
          prev.running = true;
          prev.elapsedSec = Math.min(preset, prev.elapsedSec + dtSec);
          if (prev.elapsedSec >= preset) {
            prev.outputActive = false;
            prev.running = false;
            prev.elapsedSec = 0;
          }
        }
      } else {
        // FLASHER
        if (energized) {
          prev.running = true;
          prev.elapsedSec += dtSec;
          if (prev.elapsedSec >= preset) {
            prev.elapsedSec = 0;
            prev.flashState = !prev.flashState;
          }
          prev.outputActive = prev.flashState;
        } else {
          prev.running = false;
          prev.elapsedSec = 0;
          prev.flashState = false;
          prev.outputActive = false;
        }
      }
      memory.timerStates[tag] = prev;
    } else if (n.type === 'counter_up') {
      const tag = n.tag.toUpperCase();
      const preset = Math.max(1, Math.round(n.settings.presetCount ?? 5));
      const pulse = isTwoTerminalEnergized(pinPotential, n.id, 'A1', 'A2');
      const reset = isTwoTerminalEnergized(pinPotential, n.id, 'R', 'A2');
      const prev = memory.counterStates[tag] ?? {
        count: 0,
        preset,
        done: false,
        lastPulse: false,
      };
      prev.preset = preset;
      if (reset) {
        prev.count = 0;
        prev.done = false;
      } else if (pulse && !prev.lastPulse) {
        prev.count = Math.min(preset, prev.count + 1);
        prev.done = prev.count >= preset;
      }
      prev.lastPulse = pulse;
      memory.counterStates[tag] = prev;
      counterSummary[tag] = { count: prev.count, preset: prev.preset, done: prev.done };
      activeNodes[n.id] = prev.done;
    } else if (n.type === 'counter_down') {
      const tag = n.tag.toUpperCase();
      const preset = Math.max(1, Math.round(n.settings.presetCount ?? 5));
      const pulse = isTwoTerminalEnergized(pinPotential, n.id, 'A1', 'A2');
      const load = isTwoTerminalEnergized(pinPotential, n.id, 'R', 'A2');
      const prev = memory.counterStates[tag] ?? {
        count: preset,
        preset,
        done: false,
        lastPulse: false,
      };
      prev.preset = preset;
      if (load) {
        prev.count = preset;
        prev.done = false;
      } else if (pulse && !prev.lastPulse) {
        prev.count = Math.max(0, prev.count - 1);
        prev.done = prev.count <= 0;
      }
      prev.lastPulse = pulse;
      memory.counterStates[tag] = prev;
      counterSummary[tag] = { count: prev.count, preset: prev.preset, done: prev.done };
      activeNodes[n.id] = prev.done;
    } else if (n.type === 'counter_up_down') {
      const tag = n.tag.toUpperCase();
      const preset = Math.max(1, Math.round(n.settings.presetCount ?? 5));
      const upPulse = isTwoTerminalEnergized(pinPotential, n.id, 'A1', 'A2');
      const dnPulse = isTwoTerminalEnergized(pinPotential, n.id, 'DN', 'A2');
      const reset = isTwoTerminalEnergized(pinPotential, n.id, 'R', 'A2');
      const prev = memory.counterStates[tag] ?? {
        count: 0,
        preset,
        done: false,
        lastPulse: false,
        lastDnPulse: false,
      };
      prev.preset = preset;
      if (reset) {
        prev.count = 0;
        prev.done = false;
      } else {
        if (upPulse && !prev.lastPulse) prev.count = Math.min(999, prev.count + 1);
        if (dnPulse && !prev.lastDnPulse) prev.count = Math.max(0, prev.count - 1);
        prev.done = prev.count >= preset;
      }
      prev.lastPulse = upPulse;
      prev.lastDnPulse = dnPulse;
      memory.counterStates[tag] = prev;
      counterSummary[tag] = { count: prev.count, preset: prev.preset, done: prev.done };
      activeNodes[n.id] = prev.done;
    } else if (n.type === 'impulse_relay') {
      const tag = n.tag.toUpperCase();
      const pulse = isTwoTerminalEnergized(pinPotential, n.id, 'A1', 'A2');
      const prev = memory.impulseStates[tag] ?? { latched: false, lastPulse: false };
      if (pulse && !prev.lastPulse) {
        prev.latched = !prev.latched;
      }
      prev.lastPulse = pulse;
      memory.impulseStates[tag] = prev;
      impulseSummary[tag] = prev.latched;
      activeNodes[n.id] = prev.latched;
    }
  }

  // Evaluate Lamps, Buzzers, VFD/Soft Starter, Loads, Meters, Motors
  let buzzerActive = false;
  for (const n of nodes) {
    if (n.type === 'lamp' || n.type === 'flashing_lamp' || n.type === 'buzzer' || n.type === 'pb_illuminated') {
      const on = isTwoTerminalEnergized(pinPotential, n.id, 'X1', 'X2');
      activeNodes[n.id] = on;
      if (n.type === 'buzzer' && on) buzzerActive = true;
    } else if (n.type === 'solenoid_valve' || n.type === 'brake_coil') {
      activeNodes[n.id] = isTwoTerminalEnergized(pinPotential, n.id, 'A1', 'A2');
    } else if (n.type === 'heater_element' || n.type === 'fan_cooler' || n.type === 'capacitor_bank') {
      activeNodes[n.id] = isTwoTerminalEnergized(pinPotential, n.id, '1', '2');
    } else if (n.type === 'ssr_relay') {
      activeNodes[n.id] = isTwoTerminalEnergized(pinPotential, n.id, 'IN+', 'IN-');
    } else if (n.type === 'voltage_relay') {
      const ok = isTwoTerminalEnergized(pinPotential, n.id, 'L', 'N') && !n.state.voltageFault;
      activeNodes[n.id] = ok;
      if (n.state.voltageFault) alerts.push(`ريلاي الجهد ${n.tag}: خلل فولتية!`);
    } else if (n.type === 'level_relay') {
      const ok = isTwoTerminalEnergized(pinPotential, n.id, 'A1', 'A2') && !n.state.levelFull;
      activeNodes[n.id] = ok;
    } else if (n.type === 'motor_dc') {
      const pA = pinPotential[`${n.id}:A`];
      const pB = pinPotential[`${n.id}:B`];
      const fwd = Boolean(pA?.has('DC+') && pB?.has('DC-'));
      const rev = Boolean(pA?.has('DC-') && pB?.has('DC+'));
      const on = fwd || rev;
      activeNodes[n.id] = on;
      motorStates[n.id] = {
        running: on,
        direction: fwd ? 'CW' : rev ? 'CCW' : 'STOP',
        winding: '1PH',
        phaseFault: false,
        speedPct: on ? 100 : 0,
      };
    } else if (n.type === 'actuator_valve') {
      const op = isTwoTerminalEnergized(pinPotential, n.id, 'OP', 'N');
      const cl = isTwoTerminalEnergized(pinPotential, n.id, 'CL', 'N');
      activeNodes[n.id] = op || cl;
      meterReadings[n.id] = op && !cl ? 'OPEN' : cl && !op ? 'CLOSE' : op && cl ? 'ERR' : 'IDLE';
    } else if (n.type === 'hour_meter') {
      const on = isTwoTerminalEnergized(pinPotential, n.id, '1', '2');
      const prev = memory.hourMeters[n.id] ?? 0;
      const next = on ? prev + dtSec : prev;
      memory.hourMeters[n.id] = next;
      activeNodes[n.id] = on;
      meterReadings[n.id] = `${next.toFixed(1)}s`;
    } else if (n.type === 'freq_meter') {
      const on = isTwoTerminalEnergized(pinPotential, n.id, '1', '2');
      activeNodes[n.id] = on;
      meterReadings[n.id] = on ? '50.0Hz' : '0.0Hz';
    } else if (n.type === 'transformer_ac') {
      activeNodes[n.id] = isTwoTerminalEnergized(pinPotential, n.id, 'P1', 'P2');
    } else if (n.type === 'power_supply_24v') {
      activeNodes[n.id] = isTwoTerminalEnergized(pinPotential, n.id, 'L', 'N');
    } else if (n.type === 'proximity_no' || n.type === 'proximity_nc' || n.type === 'capacitive_sensor') {
      const powered = isTwoTerminalEnergized(pinPotential, n.id, 'BN', 'BU');
      activeNodes[n.id] =
        powered && (n.type === 'proximity_nc' ? !n.state.triggered : Boolean(n.state.triggered));
    } else if (n.type === 'photo_sensor' || n.type === 'motion_pir') {
      activeNodes[n.id] =
        isTwoTerminalEnergized(pinPotential, n.id, 'L', 'N') && Boolean(n.state.triggered);
    } else if (n.type === 'time_switch_24h' || n.type === 'temp_controller') {
      activeNodes[n.id] =
        isTwoTerminalEnergized(pinPotential, n.id, 'L', 'N') && Boolean(n.state.triggered);
    } else if (n.type === 'voltmeter') {
      const p1 = pinPotential[`${n.id}:V1`];
      const p2 = pinPotential[`${n.id}:V2`];
      const isLineToLine =
        p1 &&
        p2 &&
        ((p1.has('L1') && (p2.has('L2') || p2.has('L3'))) ||
          (p1.has('L2') && (p2.has('L1') || p2.has('L3'))) ||
          (p1.has('L3') && (p2.has('L1') || p2.has('L2'))));
      const isDc =
        p1 &&
        p2 &&
        ((p1.has('DC+') && p2.has('DC-')) || (p1.has('DC-') && p2.has('DC+')));
      const isAc220 = isTwoTerminalEnergized(pinPotential, n.id, 'V1', 'V2') && !isDc;
      if (isLineToLine) {
        meterReadings[n.id] = '380V';
        activeNodes[n.id] = true;
      } else if (isDc) {
        meterReadings[n.id] = '24V';
        activeNodes[n.id] = true;
      } else if (isAc220) {
        meterReadings[n.id] = '220V';
        activeNodes[n.id] = true;
      } else {
        meterReadings[n.id] = '0V';
        activeNodes[n.id] = false;
      }
    } else if (n.type === 'ammeter') {
      const p1 = pinPotential[`${n.id}:I1`];
      const on = hasHot(p1);
      meterReadings[n.id] = on ? `${(n.settings.ratedAmps ?? 4.5).toFixed(1)}A` : '0.0A';
      activeNodes[n.id] = on;
    } else if (n.type === 'rccb_2p' || n.type === 'rccb_4p') {
      if (n.state.tripped) {
        alerts.push(`قاطع التسريب الأرضي ${n.tag} مفصول بسبب تسريب!`);
      }
    } else if (n.type === 'soft_starter') {
      const on = hasHot(pinPotential[`${n.id}:CMD`]);
      activeNodes[n.id] = on;
    } else if (n.type === 'vfd') {
      const on = hasHot(pinPotential[`${n.id}:RUN`]);
      activeNodes[n.id] = on;
    } else if (n.type === 'motor_1ph') {
      const on = isTwoTerminalEnergized(pinPotential, n.id, 'U1', 'U2');
      activeNodes[n.id] = on;
      motorStates[n.id] = {
        running: on,
        direction: on ? 'CW' : 'STOP',
        winding: '1PH',
        phaseFault: false,
        speedPct: on ? 100 : 0,
      };
    } else if (n.type === 'motor_3ph') {
      const pU1 = pinPotential[`${n.id}:U1`];
      const pV1 = pinPotential[`${n.id}:V1`];
      const pW1 = pinPotential[`${n.id}:W1`];
      const pU2 = pinPotential[`${n.id}:U2`];
      const pV2 = pinPotential[`${n.id}:V2`];
      const pW2 = pinPotential[`${n.id}:W2`];

      const liveCount =
        (hasHot(pU1) ? 1 : 0) + (hasHot(pV1) ? 1 : 0) + (hasHot(pW1) ? 1 : 0);

      const phaseOrder = (pots?: Set<CCPotential>) =>
        !pots ? '' : pots.has('L1') ? '1' : pots.has('L2') ? '2' : pots.has('L3') ? '3' : '';

      const seq = `${phaseOrder(pU1)}${phaseOrder(pV1)}${phaseOrder(pW1)}`;
      const allThreeDistinct = seq.includes('1') && seq.includes('2') && seq.includes('3');

      const u2v2w2Connected =
        hasAny(pU2) && hasAny(pV2) && hasAny(pW2) && !(hasHot(pU2) && hasHot(pV2) && hasHot(pW2));
      const isDelta = hasHot(pU2) && hasHot(pV2) && hasHot(pW2);
      const isStar = !isDelta && u2v2w2Connected;

      // Also detect physical star bridge via wires even when de-energized or simple DOL
      const hasAnyBackWire = wires.some(
        (w) =>
          (w.fromNodeId === n.id && ['U2', 'V2', 'W2'].includes(w.fromPinId)) ||
          (w.toNodeId === n.id && ['U2', 'V2', 'W2'].includes(w.toPinId))
      );

      const running = liveCount === 3 && (allThreeDistinct || !hasAnyBackWire || isStar || isDelta);
      const phaseFault = liveCount > 0 && liveCount < 3;
      if (phaseFault) {
        alerts.push(`سقوط فيز على المحرك ${n.tag}!`);
      }

      const direction: 'CW' | 'CCW' | 'STOP' = !running
        ? 'STOP'
        : seq === '123' || seq === '231' || seq === '312'
        ? 'CW'
        : 'CCW';

      const winding: 'DOL' | 'STAR' | 'DELTA' = isDelta ? 'DELTA' : isStar ? 'STAR' : 'DOL';

      activeNodes[n.id] = running;
      motorStates[n.id] = {
        running,
        direction,
        winding,
        phaseFault,
        speedPct: running ? 100 : 0,
      };
    } else if (n.type === 'phase_failure') {
      const ok = Boolean(phaseFailureHealthy[n.tag.toUpperCase()]);
      activeNodes[n.id] = ok;
      if (!ok) {
        alerts.push(`جهاز حماية الفيز ${n.tag}: انقطاع أو خلل في الفازات!`);
      }
    }
  }

  // Wire live coloring map
  const wireState: CCSimResult['wireState'] = {};
  for (const w of wires) {
    const a = pinPotential[`${w.fromNodeId}:${w.fromPinId}`] ?? new Set<CCPotential>();
    const b = pinPotential[`${w.toNodeId}:${w.toPinId}`] ?? new Set<CCPotential>();
    const combined = new Set<CCPotential>([...a, ...b]);
    const energized = combined.size > 0;
    wireState[w.id] = {
      energized,
      potential: pickPrimaryPotential(combined),
      color: energized ? getWireColor(combined, w.color) : w.color,
    };
  }

  return {
    isRunning: true,
    pinPotential,
    wireState,
    energizedCoils,
    trippedOverloads,
    phaseFailureHealthy,
    timerStates: { ...memory.timerStates },
    counterStates: counterSummary,
    impulseStates: impulseSummary,
    meterReadings,
    activeNodes,
    motorStates,
    buzzerActive,
    plcInputs,
    plcOutputs,
    plcMemory: { ...memory.plcMemory },
    ladderActiveElements,
    alerts: Array.from(new Set(alerts)),
  };
}
