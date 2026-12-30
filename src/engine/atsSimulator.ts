import { ATS_CATALOG, getNodeTerminals, getWireMaxAmps, getWireOhmPerM } from '../data/atsCatalog';
import type {
  AtsDiagnosticIssue,
  AtsNode,
  AtsNodeSimState,
  AtsSimConfig,
  AtsSimResult,
  AtsStageId,
  AtsWire,
  AtsWireSimState,
} from '../types/ats';

export interface AtsStateMachine {
  stage: AtsStageId;
  stageElapsedSec: number;
  stageDurationSec: number;
  atsPosition: 'S1' | 'S2' | 'OFF';
}

export function advanceAtsStateMachine(
  prev: AtsStateMachine,
  config: AtsSimConfig,
  dtSec: number,
  isRunning: boolean
): AtsStateMachine {
  if (!isRunning) {
    return { stage: 'idle', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'OFF' };
  }

  // Manual overrides
  if (config.atsMode === 'off' || config.injectedFault === 'ats_fault') {
    return { stage: 'off', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'OFF' };
  }
  if (config.injectedFault === 'interlock_fail') {
    return { stage: 'dual_source_fault', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'S1' };
  }
  if (config.atsMode === 'manual_s1') {
    return {
      stage: config.gridOn ? 'grid_active' : 'off',
      stageElapsedSec: 0,
      stageDurationSec: 0,
      atsPosition: config.gridOn ? 'S1' : 'OFF',
    };
  }
  if (config.atsMode === 'manual_s2') {
    const s2Avail = config.genOn || config.solarOn;
    return {
      stage: s2Avail ? (config.genOn ? 'gen_active' : 'solar_active') : 'off',
      stageElapsedSec: 0,
      stageDurationSec: 0,
      atsPosition: s2Avail ? 'S2' : 'OFF',
    };
  }

  // AUTO ATS sequence:
  // grid_active -> grid_lost_gen_starting -> gen_delay -> gen_active -> grid_returned_stabilizing -> grid_active
  const gridHealthy = config.gridOn && !config.missingPhaseL1 && config.injectedFault !== 'phase_loss';
  const s2Healthy = config.genOn || config.solarOn;

  let { stage, stageElapsedSec, stageDurationSec, atsPosition } = prev;
  if (stage === 'idle' || stage === 'off' || stage === 'dual_source_fault') {
    if (gridHealthy) {
      return { stage: 'grid_active', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'S1' };
    }
    if (s2Healthy) {
      return {
        stage: 'grid_lost_gen_starting',
        stageElapsedSec: 0,
        stageDurationSec: Math.max(0.5, config.genStartDelaySec),
        atsPosition: 'OFF',
      };
    }
    return { stage: 'off', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'OFF' };
  }

  stageElapsedSec += dtSec;

  if (stage === 'grid_active') {
    if (!gridHealthy) {
      if (s2Healthy) {
        return {
          stage: 'grid_lost_gen_starting',
          stageElapsedSec: 0,
          stageDurationSec: Math.max(0.5, config.genStartDelaySec),
          atsPosition: 'OFF',
        };
      }
      return { stage: 'off', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'OFF' };
    }
    return { stage: 'grid_active', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'S1' };
  }

  if (stage === 'grid_lost_gen_starting') {
    if (gridHealthy) {
      return { stage: 'grid_active', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'S1' };
    }
    if (!s2Healthy) {
      return { stage: 'off', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'OFF' };
    }
    if (stageElapsedSec >= stageDurationSec) {
      return {
        stage: 'gen_delay',
        stageElapsedSec: 0,
        stageDurationSec: Math.max(0.5, config.transferDelaySec),
        atsPosition: 'OFF',
      };
    }
    return { stage, stageElapsedSec, stageDurationSec, atsPosition: 'OFF' };
  }

  if (stage === 'gen_delay') {
    if (gridHealthy) {
      return { stage: 'grid_active', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'S1' };
    }
    if (!s2Healthy) {
      return { stage: 'off', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'OFF' };
    }
    if (stageElapsedSec >= stageDurationSec) {
      return {
        stage: config.genOn ? 'gen_active' : 'solar_active',
        stageElapsedSec: 0,
        stageDurationSec: 0,
        atsPosition: 'S2',
      };
    }
    return { stage, stageElapsedSec, stageDurationSec, atsPosition: 'OFF' };
  }

  if (stage === 'gen_active' || stage === 'solar_active') {
    if (gridHealthy) {
      return {
        stage: 'grid_returned_stabilizing',
        stageElapsedSec: 0,
        stageDurationSec: Math.max(0.5, config.returnDelaySec),
        atsPosition: 'S2',
      };
    }
    if (!s2Healthy) {
      return { stage: 'off', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'OFF' };
    }
    return { stage, stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'S2' };
  }

  if (stage === 'grid_returned_stabilizing') {
    if (!gridHealthy) {
      return {
        stage: config.genOn ? 'gen_active' : 'solar_active',
        stageElapsedSec: 0,
        stageDurationSec: 0,
        atsPosition: 'S2',
      };
    }
    if (stageElapsedSec >= stageDurationSec) {
      return {
        stage: 'grid_active',
        stageElapsedSec: 0,
        stageDurationSec: 0,
        atsPosition: 'S1',
      };
    }
    return { stage, stageElapsedSec, stageDurationSec, atsPosition: 'S2' };
  }

  return { stage, stageElapsedSec, stageDurationSec, atsPosition };
}

export const STAGE_LABELS_AR: Record<AtsStageId, string> = {
  idle: 'متوقف',
  grid_active: 'التغذية على الوطنية (S1)',
  grid_lost_gen_starting: 'انقطعت الوطنية — بدء المولدة…',
  gen_delay: 'تأخير التحويل للمولدة…',
  gen_active: 'التغذية على المولدة (S2)',
  solar_active: 'التغذية على الطاقة الشمسية (S2)',
  grid_returned_stabilizing: 'رجعت الوطنية — انتظار الاستقرار…',
  dual_source_fault: 'خطر! المصدران شغالان معاً',
  off: 'الخرج مفصول',
};

/**
 * Pure simulation & diagnostics engine for 3D ATS studio.
 */
export function runAtsSimulation(
  nodes: AtsNode[],
  wires: AtsWire[],
  config: AtsSimConfig,
  sm: AtsStateMachine,
  isRunning: boolean,
  quizExpectedCode?: string
): AtsSimResult {
  const nodeMap = new Map<string, AtsNode>();
  nodes.forEach((n) => nodeMap.set(n.id, n));

  const nodeStates: Record<string, AtsNodeSimState> = {};
  nodes.forEach((n) => {
    nodeStates[n.id] = {
      energized: false,
      voltageL1: 0,
      voltageL2: 0,
      voltageL3: 0,
      currentAmps: 0,
      powerWatts: 0,
      tripped: Boolean(n.tripped),
      hasEarth: false,
      hasNeutral: false,
      hasFault: false,
      terminalVoltages: {},
    };
  });

  const wireStates: Record<string, AtsWireSimState> = {};
  wires.forEach((w) => {
    wireStates[w.id] = {
      energized: false,
      voltage: 0,
      currentAmps: 0,
      voltageDropPct: 0,
      heatState: 'off',
      roleActive: w.role,
    };
  });

  const issues: AtsDiagnosticIssue[] = [];
  const addIssue = (issue: AtsDiagnosticIssue) => {
    if (!issues.some((i) => i.code === issue.code && i.targetNodeId === issue.targetNodeId && i.targetWireId === issue.targetWireId)) {
      issues.push(issue);
    }
  };

  // Adjacency for graph checks (role-aware terminals)
  const termKey = (nid: string, tid: string) => `${nid}::${tid}`;
  const adj = new Map<string, { wire: AtsWire; nextKey: string; nextNode: string; nextTerm: string }[]>();
  const addEdge = (a: string, at: string, b: string, bt: string, w: AtsWire) => {
    const k = termKey(a, at);
    if (!adj.has(k)) adj.set(k, []);
    adj.get(k)!.push({ wire: w, nextKey: termKey(b, bt), nextNode: b, nextTerm: bt });
  };

  for (const w of wires) {
    if (!nodeMap.has(w.fromNodeId) || !nodeMap.has(w.toNodeId)) continue;
    addEdge(w.fromNodeId, w.fromTerminalId, w.toNodeId, w.toTerminalId, w);
    addEdge(w.toNodeId, w.toTerminalId, w.fromNodeId, w.fromTerminalId, w);
  }

  // Track which roles exist on each terminal using BFS propagation from sources
  const activeRolesAt = new Map<string, Set<'L1' | 'L2' | 'L3' | 'N' | 'PE'>>();
  const sourceAt = new Map<string, Set<'grid' | 'gen' | 'solar'>>();

  const mark = (
    key: string,
    role: 'L1' | 'L2' | 'L3' | 'N' | 'PE',
    src: 'grid' | 'gen' | 'solar'
  ): boolean => {
    let added = false;
    if (!activeRolesAt.has(key)) activeRolesAt.set(key, new Set());
    if (!activeRolesAt.get(key)!.has(role)) {
      activeRolesAt.get(key)!.add(role);
      added = true;
    }
    if (!sourceAt.has(key)) sourceAt.set(key, new Set());
    if (!sourceAt.get(key)!.has(src)) {
      sourceAt.get(key)!.add(src);
      added = true;
    }
    return added;
  };

  const queue: { key: string; nodeId: string; termId: string; role: 'L1' | 'L2' | 'L3' | 'N' | 'PE'; src: 'grid' | 'gen' | 'solar' }[] = [];

  const sourceVoltageMap = new Map<'grid' | 'gen' | 'solar', number>();
  sourceVoltageMap.set('grid', config.gridVoltage || 230);
  sourceVoltageMap.set('gen', config.genVoltage || 230);
  sourceVoltageMap.set('solar', 230);

  const relayCoilOn = new Set<string>();
  const atsElecValid = new Map<string, Set<'S1_L1' | 'S2_L1' | 'S3_L1'>>();
  const atsElecAnyLive = new Map<string, Set<'S1_L1' | 'S2_L1' | 'S3_L1'>>();
  const atsElecWinner = new Map<string, 'S1_L1' | 'S2_L1' | 'S3_L1' | null>();

  const runPropagationPass = () => {
    activeRolesAt.clear();
    sourceAt.clear();
    queue.length = 0;

    // Seed active sources
    for (const n of nodes) {
      const isGrid = n.type === 'grid_source';
      const isGen = n.type === 'gen_source';
      const isSolar = n.type === 'solar_inverter';
      if (!isGrid && !isGen && !isSolar) continue;

      const srcOn = isRunning
        ? isGrid
          ? config.gridOn
          : isGen
          ? config.genOn
          : config.solarOn
        : false;

      const srcKind: 'grid' | 'gen' | 'solar' = isGrid ? 'grid' : isGen ? 'gen' : 'solar';
      if (!srcOn) continue;

      if (typeof n.voltage === 'number' && n.voltage > 0) {
        sourceVoltageMap.set(srcKind, n.voltage);
      }

      const terms = getNodeTerminals(n);
      for (const t of terms) {
        if (t.role === 'L1' && config.missingPhaseL1 && isGrid) continue;
        if (t.role === 'L2' && config.missingPhaseL2 && isGrid) continue;
        if (t.role === 'L3' && config.missingPhaseL3 && isGrid) continue;
        if (t.role === 'L1' && config.injectedFault === 'phase_loss' && isGrid) continue;
        if (t.role === 'L1' || t.role === 'L2' || t.role === 'L3' || t.role === 'N' || t.role === 'PE') {
          const k = termKey(n.id, t.id);
          mark(k, t.role, srcKind);
          queue.push({ key: k, nodeId: n.id, termId: t.id, role: t.role, src: srcKind });
        }
      }
    }

    // BFS through wires and internal device conduction paths
    let guard = 0;
    while (queue.length > 0 && guard < 4000) {
    guard++;
    const cur = queue.shift()!;
    const node = nodeMap.get(cur.nodeId);
    if (!node) continue;

    // 1. Propagate through connected wires
    const edges = adj.get(cur.key) ?? [];
    for (const edge of edges) {
      if (mark(edge.nextKey, cur.role, cur.src)) {
        queue.push({
          key: edge.nextKey,
          nodeId: edge.nextNode,
          termId: edge.nextTerm,
          role: cur.role,
          src: cur.src,
        });
      }
    }

    // 2. Propagate internally inside device
    const def = ATS_CATALOG[node.type];
    const isBreaker =
      node.type === 'mcb_1p' ||
      node.type === 'mcb_2p' ||
      node.type === 'mcb_3p' ||
      node.type === 'mccb_3p' ||
      node.type === 'rccb_2p' ||
      node.type === 'rccb_4p' ||
      node.type === 'rcbo_1p' ||
      node.type === 'voltage_protector' ||
      node.type === 'fuse_holder' ||
      node.type === 'energy_meter' ||
      node.type === 'energy_meter_3ph' ||
      node.type === 'contactor';

    if (isBreaker && (node.closed === false || node.tripped)) {
      continue;
    }

    // Real voltage cutoff protection for Voltage Protector (حماية الفولتية)
    if (node.type === 'voltage_protector') {
      const srcV = sourceVoltageMap.get(cur.src) ?? config.gridVoltage ?? 230;
      const minV = node.minVoltage ?? 175;
      const maxV = node.maxVoltage ?? 250;
      if (srcV < minV || srcV > maxV) {
        nodeStates[node.id].tripped = true;
        nodeStates[node.id].hasFault = true;
        addIssue({
          id: `vp_cut_${node.id}`,
          severity: 'warning',
          code: 'VOLTAGE_OUT_OF_RANGE',
          titleAr: srcV > maxV ? `فصل حماية الفولتية (عالي ${srcV}V)` : `فصل حماية الفولتية (منخفض ${srcV}V)`,
          reasonAr: `جهد المصدر (${srcV}V) خارج النطاق المضبوط في (${node.label}) [${minV}V – ${maxV}V].`,
          fixAr: 'اضبط حدود الفولتية المناسبة داخل إعدادات جهاز الحماية أو صحّح جهد المصدر.',
          targetNodeId: node.id,
        });
        continue;
      }
    }

    const terms = getNodeTerminals(node);
    if (def.category === 'busbar') {
      // All busbar terminals are shorted together internally
      for (const t of terms) {
        const tk = termKey(node.id, t.id);
        if (tk !== cur.key && mark(tk, cur.role, cur.src)) {
          queue.push({ key: tk, nodeId: node.id, termId: t.id, role: cur.role, src: cur.src });
        }
      }
    } else if (node.type === 'ats_home_elec') {
      // Electronic 3-line sequential priority changeover: N passes straight; L1 > L2 > L3 -> OUT_L1
      if (cur.termId === 'IN_N') {
        const tk = termKey(node.id, 'OUT_N');
        if (mark(tk, cur.role, cur.src)) {
          queue.push({ key: tk, nodeId: node.id, termId: 'OUT_N', role: cur.role, src: cur.src });
        }
      } else if (cur.termId === 'S1_L1' || cur.termId === 'S2_L1' || cur.termId === 'S3_L1') {
        const isLivePhase = cur.role === 'L1' || cur.role === 'L2' || cur.role === 'L3';
        if (isLivePhase) {
          if (!atsElecAnyLive.has(node.id)) atsElecAnyLive.set(node.id, new Set());
          atsElecAnyLive.get(node.id)!.add(cur.termId);

          const srcV = sourceVoltageMap.get(cur.src) ?? config.gridVoltage ?? 230;
          const minV = node.minVoltage ?? 175;
          const maxV = node.maxVoltage ?? 250;
          const inRange = srcV >= minV && srcV <= maxV;
          if (inRange) {
            if (!atsElecValid.has(node.id)) atsElecValid.set(node.id, new Set());
            atsElecValid.get(node.id)!.add(cur.termId);
          }

          if (atsElecWinner.has(node.id) && atsElecWinner.get(node.id) === cur.termId && inRange) {
            const tk = termKey(node.id, 'OUT_L1');
            if (mark(tk, cur.role, cur.src)) {
              queue.push({ key: tk, nodeId: node.id, termId: 'OUT_L1', role: cur.role, src: cur.src });
            }
          }
        }
      }
    } else if (node.type === 'selector_switch') {
      // COM <-> AUTO when closed===true (default), COM <-> MAN when closed===false
      const activeOut = node.closed === false ? 'MAN' : 'AUTO';
      let nextTid: string | null = null;
      if (cur.termId === 'COM') nextTid = activeOut;
      else if (cur.termId === activeOut) nextTid = 'COM';
      if (nextTid) {
        const tk = termKey(node.id, nextTid);
        if (mark(tk, cur.role, cur.src)) {
          queue.push({ key: tk, nodeId: node.id, termId: nextTid, role: cur.role, src: cur.src });
        }
      }
    } else if (def.category === 'ats') {
      // Internal ATS interlock / transfer mapping
      const allowS1 =
        node.interlockEnabled === false ||
        config.injectedFault === 'interlock_fail' ||
        sm.atsPosition === 'S1';
      const allowS2 =
        node.interlockEnabled === false ||
        config.injectedFault === 'interlock_fail' ||
        sm.atsPosition === 'S2';

      if (cur.termId.startsWith('S1_') && allowS1) {
        const outId = cur.termId.replace('S1_', 'OUT_');
        if (def.terminals.some((t) => t.id === outId)) {
          const tk = termKey(node.id, outId);
          if (mark(tk, cur.role, cur.src)) {
            queue.push({ key: tk, nodeId: node.id, termId: outId, role: cur.role, src: cur.src });
          }
        }
      }
      if (cur.termId.startsWith('S2_') && allowS2) {
        const outId = cur.termId.replace('S2_', 'OUT_');
        if (def.terminals.some((t) => t.id === outId)) {
          const tk = termKey(node.id, outId);
          if (mark(tk, cur.role, cur.src)) {
            queue.push({ key: tk, nodeId: node.id, termId: outId, role: cur.role, src: cur.src });
          }
        }
      }
      if (node.interlockEnabled === false || config.injectedFault === 'interlock_fail') {
        nodeStates[node.id].atsPosition = 'S1';
      } else {
        nodeStates[node.id].atsPosition = sm.atsPosition;
      }
    } else if (node.type === 'relay') {
      // Coil energized switches COM{g} <-> NO{g}; de-energized keeps COM{g} <-> NC{g}
      const isEnergized = relayCoilOn.has(node.id) && node.closed !== false;
      const groups = node.relayPins === 11 ? 3 : node.relayPins === 8 ? 2 : 1;
      for (let g = 1; g <= groups; g++) {
        const com = `COM${g}`;
        const target = isEnergized ? `NO${g}` : `NC${g}`;
        let nextTid: string | null = null;
        if (cur.termId === com) nextTid = target;
        else if (cur.termId === target) nextTid = com;
        if (nextTid) {
          const tk = termKey(node.id, nextTid);
          if (mark(tk, cur.role, cur.src)) {
            queue.push({ key: tk, nodeId: node.id, termId: nextTid, role: cur.role, src: cur.src });
          }
        }
      }
    } else if (isBreaker) {
      // IN_* <-> OUT_* (plus energy_meter & energy_meter_3ph L/N <-> OUT_*)
      const pairMap: Record<string, string> = {
        IN: 'OUT',
        OUT: 'IN',
        L: 'OUT_L',
        N: 'OUT_N',
        L1: 'OUT_L1',
        L2: 'OUT_L2',
        L3: 'OUT_L3',
        IN_L1: 'OUT_L1',
        OUT_L1: 'IN_L1',
        IN_L2: 'OUT_L2',
        OUT_L2: 'IN_L2',
        IN_L3: 'OUT_L3',
        OUT_L3: 'IN_L3',
        IN_N: 'OUT_N',
        OUT_N: 'IN_N',
        NO_13: 'NO_14',
        NO_14: 'NO_13',
      };
      if (node.type === 'energy_meter' && cur.termId === 'OUT_L') {
        const tk = termKey(node.id, 'L');
        if (mark(tk, cur.role, cur.src)) {
          queue.push({ key: tk, nodeId: node.id, termId: 'L', role: cur.role, src: cur.src });
        }
      }
      if ((node.type === 'energy_meter' || node.type === 'energy_meter_3ph') && cur.termId === 'OUT_N') {
        const tk = termKey(node.id, 'N');
        if (mark(tk, cur.role, cur.src)) {
          queue.push({ key: tk, nodeId: node.id, termId: 'N', role: cur.role, src: cur.src });
        }
      }
      if (node.type === 'energy_meter_3ph') {
        const rev3: Record<string, string> = { OUT_L1: 'L1', OUT_L2: 'L2', OUT_L3: 'L3' };
        const back = rev3[cur.termId];
        if (back) {
          const tk = termKey(node.id, back);
          if (mark(tk, cur.role, cur.src)) {
            queue.push({ key: tk, nodeId: node.id, termId: back, role: cur.role, src: cur.src });
          }
        }
      }
      const nextTid = pairMap[cur.termId];
      if (nextTid && terms.some((t) => t.id === nextTid)) {
        const tk = termKey(node.id, nextTid);
        if (mark(tk, cur.role, cur.src)) {
          queue.push({ key: tk, nodeId: node.id, termId: nextTid, role: cur.role, src: cur.src });
        }
      }
    }
    }
  };

  // Pass 1 discovers energized relay/contactor coils (A1 powered) and live lines on electronic changeovers;
  // Pass 2 propagates switched contacts with deterministic L1 > L2 > L3 priority
  runPropagationPass();
  let changed = false;
  for (const n of nodes) {
    if (n.type === 'ats_home_elec') {
      const valid = atsElecValid.get(n.id);
      const anyLive = atsElecAnyLive.get(n.id);
      const winner: 'S1_L1' | 'S2_L1' | 'S3_L1' | null = valid?.has('S1_L1')
        ? 'S1_L1'
        : valid?.has('S2_L1')
        ? 'S2_L1'
        : valid?.has('S3_L1')
        ? 'S3_L1'
        : null;
      atsElecWinner.set(n.id, winner);
      if (winner) {
        nodeStates[n.id].atsPosition = winner === 'S1_L1' ? 'S1' : winner === 'S2_L1' ? 'S2' : 'S3';
        changed = true;
      } else {
        nodeStates[n.id].atsPosition = 'OFF';
        if (anyLive && anyLive.size > 0) {
          nodeStates[n.id].tripped = true;
          nodeStates[n.id].hasFault = true;
        }
      }
    }
    if (n.type === 'contactor' && n.closed !== false) {
      const a1Roles = activeRolesAt.get(termKey(n.id, 'A1'));
      if (a1Roles && (a1Roles.has('L1') || a1Roles.has('L2') || a1Roles.has('L3'))) {
        nodeStates[n.id].coilEnergized = true;
      }
    }
    if (n.type !== 'relay' || n.closed === false) continue;
    const a1Roles = activeRolesAt.get(termKey(n.id, 'A1'));
    const a1Live = Boolean(a1Roles && (a1Roles.has('L1') || a1Roles.has('L2') || a1Roles.has('L3')));
    if (a1Live) {
      relayCoilOn.add(n.id);
      nodeStates[n.id].coilEnergized = true;
      changed = true;
    }
  }
  if (changed) {
    runPropagationPass();
  }

  // Evaluate node voltages, neutral/earth presence, and short circuits
  const hasShortCircuit = config.injectedFault === 'short_circuit';
  let anyDualSource = false;

  for (const n of nodes) {
    const def = ATS_CATALOG[n.type];
    const st = nodeStates[n.id];
    const rolesOnNode = new Set<'L1' | 'L2' | 'L3' | 'N' | 'PE'>();
    const sourcesOnNode = new Set<'grid' | 'gen' | 'solar'>();

    for (const t of getNodeTerminals(n)) {
      const k = termKey(n.id, t.id);
      const rSet = activeRolesAt.get(k);
      const sSet = sourceAt.get(k);
      if (rSet) {
        rSet.forEach((r) => rolesOnNode.add(r));
        if (rSet.has('L1') || rSet.has('L2') || rSet.has('L3')) {
          st.terminalVoltages[t.id] = config.gridVoltage || 230;
        }
        // Detect short circuit: phase-to-phase or phase-to-neutral on SAME terminal
        const phaseCount = (rSet.has('L1') ? 1 : 0) + (rSet.has('L2') ? 1 : 0) + (rSet.has('L3') ? 1 : 0);
        if (phaseCount >= 2 || (phaseCount >= 1 && rSet.has('N'))) {
          st.hasFault = true;
          addIssue({
            id: `short_${n.id}_${t.id}`,
            severity: 'critical',
            code: 'SHORT_CIRCUIT',
            titleAr: 'قصر كهربائي خطير (شورت)',
            reasonAr: `تلامس مباشر بين طورين أو بين طور ونيوترال على الطرف ${t.label} في (${n.label}).`,
            fixAr: 'افصل السلك الملامس وأعد ربط كل طور بمكانه الصحيح.',
            targetNodeId: n.id,
          });
        }
      }
      if (sSet) sSet.forEach((s) => sourcesOnNode.add(s));
    }

    // Check dual-source backfeed on ATS outputs or loads
    if (
      (def.category === 'ats' && (n.interlockEnabled === false || config.injectedFault === 'interlock_fail')) ||
      ((def.category === 'loads' || def.category === 'protection') && sourcesOnNode.size >= 2)
    ) {
      anyDualSource = true;
      st.hasFault = true;
      st.activeSource = 'both';
      addIssue({
        id: `dual_${n.id}`,
        severity: 'critical',
        code: 'DUAL_SOURCE_BACKFEED',
        titleAr: 'خطر! المصدران شغالان معاً',
        reasonAr: `التعشيق الميكانيكي (Interlock) مطفي أو تالف في (${n.label}) فصار خطر ارتداد تيار وتلف المولدة.`,
        fixAr: 'فعّل الـ Interlock داخل الـ ATS أو افصل أحد المصدرين قبل التشغيل.',
        targetNodeId: n.id,
      });
    } else if (sourcesOnNode.has('grid')) {
      st.activeSource = 'grid';
    } else if (sourcesOnNode.has('gen')) {
      st.activeSource = 'gen';
    } else if (sourcesOnNode.has('solar')) {
      st.activeSource = 'solar';
    } else {
      st.activeSource = 'none';
    }

    const vBase =
      st.activeSource === 'gen'
        ? sourceVoltageMap.get('gen') ?? config.genVoltage
        : st.activeSource === 'solar'
        ? sourceVoltageMap.get('solar') ?? 230
        : sourceVoltageMap.get('grid') ?? config.gridVoltage;
    st.voltageL1 = rolesOnNode.has('L1') ? vBase : 0;
    st.voltageL2 = rolesOnNode.has('L2') ? vBase : 0;
    st.voltageL3 = rolesOnNode.has('L3') ? vBase : 0;
    st.hasNeutral = rolesOnNode.has('N');
    st.hasEarth = rolesOnNode.has('PE');

    // Phase monitor out-of-range check
    if (n.type === 'phase_monitor' && (st.voltageL1 > 0 || st.voltageL2 > 0 || st.voltageL3 > 0)) {
      const minV = n.minVoltage ?? 175;
      const maxV = n.maxVoltage ?? 250;
      if (vBase < minV || vBase > maxV) {
        st.tripped = true;
        st.hasFault = true;
        addIssue({
          id: `pm_v_${n.id}`,
          severity: 'warning',
          code: 'VOLTAGE_OUT_OF_RANGE',
          titleAr: vBase > maxV ? `مراقب الفازات: فولتية عالية (${vBase}V)` : `مراقب الفازات: فولتية منخفضة (${vBase}V)`,
          reasonAr: `الفولتية خارج الحدود المضبوطة [${minV}V – ${maxV}V] في (${n.label}).`,
          fixAr: 'عدّل حدود الحماية أو افحص استقرار الفولتية.',
          targetNodeId: n.id,
        });
      }
    }

    // Check missing terminals (skip door-mounted accessories)
    if (def.mountZone !== 'door') {
      for (const t of getNodeTerminals(n)) {
        if (t.role === 'control') continue;
        const connected = (adj.get(termKey(n.id, t.id))?.length ?? 0) > 0;
        if (!connected && def.category !== 'busbar') {
        if (t.role === 'PE' && (def.category === 'loads' || n.type === 'load_sub_panel')) {
          addIssue({
            id: `no_pe_${n.id}`,
            severity: 'warning',
            code: 'MISSING_EARTH',
            titleAr: 'ماكو أرضي (PE)',
            reasonAr: `الجهاز (${n.label}) بدون خط تأريض، هذا يسبب خطر صعق كهربائي.`,
            fixAr: 'وصل طرف PE إلى قضيب الأرضي (BB-PE) بسلك أخضر-أصفر.',
            targetNodeId: n.id,
          });
        } else if (t.role === 'N' && def.category === 'loads' && !def.isThreePhase) {
          addIssue({
            id: `no_n_${n.id}`,
            severity: 'critical',
            code: 'MISSING_NEUTRAL',
            titleAr: 'النيوترال مفصول (N)',
            reasonAr: `ماكو سلك بارد واصل إلى (${n.label}) فما راح يشتغل الحمل.`,
            fixAr: 'اربط طرف N بقضيب النيوترال أو مخرج الـ RCCB.',
            targetNodeId: n.id,
          });
        } else if (def.category === 'loads' || def.category === 'protection') {
          addIssue({
            id: `open_t_${n.id}_${t.id}`,
            severity: 'info',
            code: 'UNCONNECTED_TERMINAL',
            titleAr: 'طرف غير موصول',
            reasonAr: `الطرف ${t.label} في (${n.label}) بعده مفتوح ما مربوط.`,
            fixAr: 'اسحب سلك من الطرف إلى النقطة المناسبة.',
            targetNodeId: n.id,
          });
          }
        }
      }
    }

    // Energize check for loads
    if (def.category === 'loads') {
      const powered1P = st.voltageL1 > 0 && st.hasNeutral;
      const powered3P = st.voltageL1 > 0 && st.voltageL2 > 0 && st.voltageL3 > 0;
      const loadMult = config.injectedFault === 'overload' ? 1.8 : 1;
      const watts = (n.powerWatts ?? def.defaultWatts ?? 0) * loadMult;

      if (def.isThreePhase) {
        st.energized = powered3P;
        if (st.voltageL1 > 0 || st.voltageL2 > 0 || st.voltageL3 > 0) {
          if (!powered3P) {
            st.hasFault = true;
            addIssue({
              id: `phloss_${n.id}`,
              severity: 'critical',
              code: 'PHASE_LOSS',
              titleAr: 'فقدان أحد الأطوار',
              reasonAr: `المحرك (${n.label}) ما واصلته كل الفازات الثلاثة، ممكن يحترق.`,
              fixAr: 'افحص الفيوزات والقاطع وتأكد من توصيل L1 و L2 و L3.',
              targetNodeId: n.id,
            });
          } else if (config.reversedPhases) {
            st.hasFault = true;
            addIssue({
              id: `phrev_${n.id}`,
              severity: 'warning',
              code: 'PHASE_REVERSAL',
              titleAr: 'ترتيب الأطوار معكوس',
              reasonAr: `المحرك (${n.label}) راح يفتر بالعكس بسبب انقلاب فازين.`,
              fixAr: 'بدّل سلكين فقط (مثلاً L2 مكان L3) حتى يرجع الدوران صحيح.',
              targetNodeId: n.id,
            });
          }
        }
        if (st.energized) {
          st.powerWatts = watts;
          st.currentAmps = Number((watts / (1.732 * 400 * 0.85)).toFixed(1));
        }
      } else {
        st.energized = powered1P || (n.type === 'load_sub_panel' && (st.voltageL1 > 0 || st.voltageL2 > 0 || st.voltageL3 > 0) && st.hasNeutral);
        if (st.energized) {
          st.powerWatts = watts;
          st.currentAmps = Number((watts / Math.max(110, vBase * 0.9)).toFixed(1));
        }
      }

      // Check RCD protection for sensitive loads
      if (def.isSensitiveLoad) {
        const hasRcdInScene = nodes.some((x) => x.type === 'rccb_2p' || x.type === 'rccb_4p' || x.type === 'rcbo_1p');
        if (!hasRcdInScene) {
          addIssue({
            id: `norcd_${n.id}`,
            severity: 'warning',
            code: 'MISSING_RCD',
            titleAr: 'ماكو حماية تفاضلية RCD/RCCB',
            reasonAr: `الحمل الحساس (${n.label}) ما عليه قاطع تفاضلي 30mA ضد الصعق.`,
            fixAr: 'أضف RCCB 2P/4P قبل الحمل لحماية الأشخاص من التكهرب.',
            targetNodeId: n.id,
          });
        }
      }
    } else if (def.category === 'meters') {
      st.energized = st.voltageL1 > 0 || st.voltageL2 > 0 || st.voltageL3 > 0;
    } else {
      st.energized = st.voltageL1 > 0 || st.voltageL2 > 0 || st.voltageL3 > 0;
    }
  }

  // Phase balance calculation across loads
  let l1Amps = 0;
  let l2Amps = 0;
  let l3Amps = 0;
  let l1Watts = 0;
  let l2Watts = 0;
  let l3Watts = 0;
  let totalWatts = 0;

  for (const n of nodes) {
    const def = ATS_CATALOG[n.type];
    if (def.category !== 'loads') continue;
    const st = nodeStates[n.id];
    if (!st.energized) continue;
    totalWatts += st.powerWatts;
    if (def.isThreePhase || n.type === 'load_sub_panel') {
      l1Amps += st.currentAmps / 3;
      l2Amps += st.currentAmps / 3;
      l3Amps += st.currentAmps / 3;
      l1Watts += st.powerWatts / 3;
      l2Watts += st.powerWatts / 3;
      l3Watts += st.powerWatts / 3;
    } else {
      const ph = n.phase ?? 'L1';
      if (ph === 'L1') { l1Amps += st.currentAmps; l1Watts += st.powerWatts; }
      if (ph === 'L2') { l2Amps += st.currentAmps; l2Watts += st.powerWatts; }
      if (ph === 'L3') { l3Amps += st.currentAmps; l3Watts += st.powerWatts; }
    }
  }

  const avgA = (l1Amps + l2Amps + l3Amps) / 3;
  const maxDev = Math.max(Math.abs(l1Amps - avgA), Math.abs(l2Amps - avgA), Math.abs(l3Amps - avgA));
  const unbalancePct = avgA > 0.5 ? Number(((maxDev / avgA) * 100).toFixed(1)) : 0;

  if (unbalancePct > 25 && (l2Amps > 0 || l3Amps > 0)) {
    addIssue({
      id: 'phase_unbalance',
      severity: 'warning',
      code: 'PHASE_UNBALANCE',
      titleAr: `عدم توازن أطوار (${unbalancePct}%)`,
      reasonAr: 'الأحمال مركّزة على طور واحد أكثر من البقية وهذا يسخن النيوترال.',
      fixAr: 'وزّع المكيفات والبرايز بالتساوي بين L1 و L2 و L3.',
    });
  }

  const totalAmps = Number((l1Amps + l2Amps + l3Amps).toFixed(1));

  // Evaluate each wire current, heat state, voltage drop, and breaker/wire mismatch
  for (const w of wires) {
    const ws = wireStates[w.id];
    const fk = termKey(w.fromNodeId, w.fromTerminalId);
    const tk = termKey(w.toNodeId, w.toTerminalId);
    const rolesF = activeRolesAt.get(fk);
    const rolesT = activeRolesAt.get(tk);
    const energized = Boolean(
      (rolesF && (rolesF.has('L1') || rolesF.has('L2') || rolesF.has('L3'))) ||
      (rolesT && (rolesT.has('L1') || rolesT.has('L2') || rolesT.has('L3')))
    );

    ws.energized = energized;
    ws.voltage = energized ? config.gridVoltage : 0;

    if (hasShortCircuit && energized) {
      ws.currentAmps = 120;
      ws.heatState = 'short';
      ws.voltageDropPct = 100;
      addIssue({
        id: `inj_short_${w.id}`,
        severity: 'critical',
        code: 'SHORT_CIRCUIT',
        titleAr: 'تم حقن قصر كهربائي (شورت)',
        reasonAr: 'التيار ارتفع بشكل خطر — لازم القاطع يفصل فوراً!',
        fixAr: 'أوقف حقن العطل وتحقق من فصل القاطع الرئيسي.',
        targetWireId: w.id,
      });
      continue;
    }

    const fromNode = nodeMap.get(w.fromNodeId);
    const toNode = nodeMap.get(w.toNodeId);
    let estCurrent = 0;

    if (energized) {
      if (fromNode && ATS_CATALOG[fromNode.type].category === 'loads') {
        estCurrent = nodeStates[fromNode.id].currentAmps;
      } else if (toNode && ATS_CATALOG[toNode.type].category === 'loads') {
        estCurrent = nodeStates[toNode.id].currentAmps;
      } else if (w.role === 'control' || (fromNode && ATS_CATALOG[fromNode.type].category === 'meters') || (toNode && ATS_CATALOG[toNode.type].category === 'meters')) {
        estCurrent = 0.3;
      } else {
        estCurrent = Math.max(0.5, totalAmps / Math.max(1, w.role === 'N' ? 1.5 : 3));
      }
      if (config.injectedFault === 'overload') {
        estCurrent *= 1.85;
      }
    }

    ws.currentAmps = Number(estCurrent.toFixed(1));
    const maxAmps = getWireMaxAmps(w.mm2);
    const ratio = maxAmps > 0 ? ws.currentAmps / maxAmps : 0;
    ws.heatState = !energized
      ? 'off'
      : ratio >= 1.0
      ? 'danger'
      : ratio >= 0.78
      ? 'warm'
      : 'normal';

    const dropV = ws.currentAmps * 2 * getWireOhmPerM(w.mm2) * Math.max(0.5, w.lengthM);
    ws.voltageDropPct = ws.voltage > 0 ? Number(((dropV / ws.voltage) * 100).toFixed(1)) : 0;

    if (ratio >= 1.0 && energized) {
      addIssue({
        id: `wire_ovl_${w.id}`,
        severity: 'critical',
        code: 'WIRE_OVERLOAD',
        titleAr: `سلك ضعيف (${w.mm2} ملم²)!`,
        reasonAr: `يمر بالسلك ${ws.currentAmps}A وهو يتحمل فقط ${maxAmps}A، خطر يحترق العازل.`,
        fixAr: 'كبّر مقطع السلك (مثلاً 4 أو 6 أو 10 ملم²) حتى يتحمل التيار.',
        targetWireId: w.id,
      });
    }

    if (ws.voltageDropPct > 4 && energized) {
      addIssue({
        id: `vdrop_${w.id}`,
        severity: 'warning',
        code: 'HIGH_VDROP',
        titleAr: `هبوط جهد عالي (${ws.voltageDropPct}%)`,
        reasonAr: `السلك طويل (${w.lengthM}م) ومقطعه (${w.mm2} ملم²) يضيع فولتية.`,
        fixAr: 'قصّر طول المسار أو كبّر مقطع الكيبل.',
        targetWireId: w.id,
      });
    }

    // Breaker rated > wire ampacity check
    const brNode =
      fromNode && ATS_CATALOG[fromNode.type].category === 'protection'
        ? fromNode
        : toNode && ATS_CATALOG[toNode.type].category === 'protection'
        ? toNode
        : null;
    if (brNode && brNode.ratedAmps && brNode.ratedAmps > maxAmps * 1.15 && w.role !== 'PE') {
      addIssue({
        id: `br_wire_${w.id}`,
        severity: 'warning',
        code: 'BREAKER_TOO_BIG',
        titleAr: 'القاطع أكبر من تحمل السلك',
        reasonAr: `القاطع (${brNode.ratedAmps}A) ما راح يفصل قبل ما يذوب سلك (${w.mm2} ملم² · ${maxAmps}A).`,
        fixAr: 'نزّل أمبير القاطع أو كبّر مقطع السلك.',
        targetNodeId: brNode.id,
        targetWireId: w.id,
      });
    }
  }

  // Update injected ATS fault diagnostic
  if (config.injectedFault === 'ats_fault') {
    addIssue({
      id: 'inj_ats_fault',
      severity: 'critical',
      code: 'ATS_FAULT',
      titleAr: 'عطل محقون: تلف مفتاح ATS',
      reasonAr: 'المفتاح قفل على الوضع المفصول وما دا يحوّل لا وطنية ولا مولدة.',
      fixAr: 'افحص ملفات التحويل ومؤقت التأخير أو أوقف حقن العطل.',
    });
  }

  // Check if electrician quiz issue was detected
  const quizSolved = Boolean(quizExpectedCode && issues.some((i) => i.code === quizExpectedCode));

  // Derive overall active source
  let activeSource: AtsSimResult['activeSource'] = 'none';
  if (anyDualSource) activeSource = 'both';
  else if (sm.atsPosition === 'S1' && config.gridOn) activeSource = 'grid';
  else if (sm.atsPosition === 'S2' && config.genOn) activeSource = 'gen';
  else if (sm.atsPosition === 'S2' && config.solarOn) activeSource = 'solar';

  return {
    stage: sm.stage,
    stageLabelAr: STAGE_LABELS_AR[sm.stage],
    stageElapsedSec: sm.stageElapsedSec,
    stageDurationSec: sm.stageDurationSec,
    activeSource,
    totalWatts: Math.round(totalWatts),
    totalAmps,
    maxVoltage: isRunning ? Math.max(config.gridOn ? config.gridVoltage : 0, config.genOn ? config.genVoltage : 0) : 0,
    nodeStates,
    wireStates,
    issues,
    phaseBalance: {
      l1Amps: Number(l1Amps.toFixed(1)),
      l2Amps: Number(l2Amps.toFixed(1)),
      l3Amps: Number(l3Amps.toFixed(1)),
      l1Watts: Math.round(l1Watts),
      l2Watts: Math.round(l2Watts),
      l3Watts: Math.round(l3Watts),
      unbalancePct,
    },
    quizSolved,
  };
}
