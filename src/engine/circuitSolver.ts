import { COMPONENT_CATALOG } from '../data/componentCatalog';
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

function getPotentialPhasor(p: Potential): { re: number; im: number } {
  const rad = (p.angleDeg * Math.PI) / 180;
  return {
    re: p.voltageRMS * Math.cos(rad),
    im: p.voltageRMS * Math.sin(rad),
  };
}

function voltageBetweenPotentials(a: Potential | undefined, b: Potential | undefined): number {
  if (!a || !b) return 0;
  const pa = getPotentialPhasor(a);
  const pb = getPotentialPhasor(b);
  return Math.hypot(pa.re - pb.re, pa.im - pb.im);
}

function pickRepresentativePotential(pots: Potential[]): Potential | undefined {
  if (pots.length === 0) return undefined;
  return pots[0];
}

function getDistinctPhaseTags(pots: Potential[]): Set<string> {
  const tags = new Set<string>();
  for (const p of pots) tags.add(p.phaseTag);
  return tags;
}

export function solveCircuit(
  components: PlacedComponent[],
  wires: Wire[],
  isRunning: boolean
): SimulationResult {
  const compMap = new Map<string, PlacedComponent>();
  components.forEach((c) => compMap.set(c.id, c));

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
      dominantVoltage: components.some((c) => c.type === 'source_3ph') ? 400 : 230,
    };
  }

  const energizedCoils: Record<string, boolean> = {};
  const activeProtectors: Record<string, boolean> = {};
  const activeSensors: Record<string, boolean> = {};
  const activePhaseRelays: Record<string, boolean> = {};
  const activeTimers24h: Record<string, boolean> = {};

  for (const c of components) {
    if (c.type === 'contactor' || c.type === 'timer') {
      energizedCoils[c.id] = Boolean(c.state.energized);
    } else if (c.type === 'voltage_protector') {
      activeProtectors[c.id] = true;
    } else if (c.type === 'photocell') {
      activeSensors[c.id] = c.state.isDark !== false;
    } else if (c.type === 'motion_sensor') {
      activeSensors[c.id] = Boolean(c.state.motionActive);
    } else if (c.type === 'phase_relay') {
      activePhaseRelays[c.id] = Boolean(c.state.energized);
    } else if (c.type === 'timer_24h') {
      activeTimers24h[c.id] = false;
    }
  }

  const buildGraph = (
    coilsState: Record<string, boolean>,
    protState: Record<string, boolean>,
    sensState: Record<string, boolean>,
    phaseState: Record<string, boolean>,
    timer24State: Record<string, boolean>
  ): UnionFind => {
    const uf = new UnionFind();

    for (const c of components) {
      const def = COMPONENT_CATALOG[c.type];
      for (const t of def.terminals) {
        uf.add(termKey(c.id, t.id));
      }
    }

    for (const w of wires) {
      if (compMap.has(w.fromComponentId) && compMap.has(w.toComponentId)) {
        uf.union(termKey(w.fromComponentId, w.fromTerminalId), termKey(w.toComponentId, w.toTerminalId));
      }
    }

    for (const c of components) {
      const st = c.state;
      switch (c.type) {
        case 'mcb_1p':
          if (st.closed && !st.tripped) {
            uf.union(termKey(c.id, '1'), termKey(c.id, '2'));
          }
          break;
        case 'mcb_2p':
          if (st.closed !== false && !st.tripped) {
            uf.union(termKey(c.id, '1'), termKey(c.id, '2'));
            uf.union(termKey(c.id, '3'), termKey(c.id, '4'));
          }
          break;
        case 'mcb_3p':
        case 'mccb_3p':
          if (st.closed !== false && !st.tripped) {
            uf.union(termKey(c.id, '1'), termKey(c.id, '2'));
            uf.union(termKey(c.id, '3'), termKey(c.id, '4'));
            uf.union(termKey(c.id, '5'), termKey(c.id, '6'));
          }
          break;
        case 'rccb':
        case 'rcbo_1p':
          if (st.closed !== false && !st.tripped && !st.leakageSim) {
            uf.union(termKey(c.id, '1'), termKey(c.id, '2'));
            uf.union(termKey(c.id, '3'), termKey(c.id, '4'));
          }
          break;
        case 'voltage_protector':
          if (protState[c.id]) {
            uf.union(termKey(c.id, 'L_IN'), termKey(c.id, 'L_OUT'));
            uf.union(termKey(c.id, 'N_IN'), termKey(c.id, 'N_OUT'));
          }
          break;
        case 'phase_relay':
          if (phaseState[c.id]) {
            uf.union(termKey(c.id, '15'), termKey(c.id, '18'));
          } else {
            uf.union(termKey(c.id, '15'), termKey(c.id, '16'));
          }
          break;
        case 'fuse':
          if (!st.blown) {
            uf.union(termKey(c.id, '1'), termKey(c.id, '2'));
          }
          break;
        case 'overload':
          uf.union(termKey(c.id, '1'), termKey(c.id, '2'));
          uf.union(termKey(c.id, '3'), termKey(c.id, '4'));
          uf.union(termKey(c.id, '5'), termKey(c.id, '6'));
          if (!st.tripped) {
            uf.union(termKey(c.id, '95'), termKey(c.id, '96'));
          } else {
            uf.union(termKey(c.id, '97'), termKey(c.id, '98'));
          }
          break;
        case 'switch_spst':
          if (st.closed) {
            uf.union(termKey(c.id, '1'), termKey(c.id, '2'));
          }
          break;
        case 'switch_spdt':
          if ((st.spdtPos ?? 'A') === 'A') {
            uf.union(termKey(c.id, 'COM'), termKey(c.id, 'L1'));
          } else {
            uf.union(termKey(c.id, 'COM'), termKey(c.id, 'L2'));
          }
          break;
        case 'selector_switch':
          if (st.selectorPos === 1) {
            uf.union(termKey(c.id, 'COM'), termKey(c.id, '1'));
          } else if (st.selectorPos === 2) {
            uf.union(termKey(c.id, 'COM'), termKey(c.id, '2'));
          }
          break;
        case 'limit_switch':
          if (st.pressed) {
            uf.union(termKey(c.id, 'COM'), termKey(c.id, 'NO'));
          } else {
            uf.union(termKey(c.id, 'COM'), termKey(c.id, 'NC'));
          }
          break;
        case 'float_switch':
          if (st.floatHigh) {
            uf.union(termKey(c.id, 'COM'), termKey(c.id, 'FULL'));
          } else {
            uf.union(termKey(c.id, 'COM'), termKey(c.id, 'EMPTY'));
          }
          break;
        case 'photocell':
        case 'motion_sensor':
          if (sensState[c.id]) {
            uf.union(termKey(c.id, 'L'), termKey(c.id, 'LOAD'));
          }
          break;
        case 'timer_24h':
          if (timer24State[c.id]) {
            uf.union(termKey(c.id, 'COM'), termKey(c.id, 'NO'));
          }
          break;
        case 'pb_start':
          if (st.pressed) {
            uf.union(termKey(c.id, '3'), termKey(c.id, '4'));
          }
          break;
        case 'pb_stop':
        case 'emergency_stop':
          if (!st.pressed) {
            uf.union(termKey(c.id, '1'), termKey(c.id, '2'));
          }
          break;
        case 'contactor':
          if (coilsState[c.id]) {
            uf.union(termKey(c.id, '1'), termKey(c.id, '2'));
            uf.union(termKey(c.id, '3'), termKey(c.id, '4'));
            uf.union(termKey(c.id, '5'), termKey(c.id, '6'));
            uf.union(termKey(c.id, '13'), termKey(c.id, '14'));
          } else {
            uf.union(termKey(c.id, '21'), termKey(c.id, '22'));
          }
          break;
        case 'timer':
          if (coilsState[c.id] && st.timerDone) {
            uf.union(termKey(c.id, '15'), termKey(c.id, '18'));
          } else {
            uf.union(termKey(c.id, '15'), termKey(c.id, '16'));
          }
          break;
        default:
          break;
      }
    }

    return uf;
  };

  const computeRootPotentials = (uf: UnionFind): Map<string, Potential[]> => {
    const rootPots = new Map<string, Potential[]>();
    const addPot = (tKey: string, pot: Potential) => {
      const r = uf.find(tKey);
      const arr = rootPots.get(r) ?? [];
      if (!arr.some((p) => p.phaseTag === pot.phaseTag && p.sourceLabel === pot.sourceLabel)) {
        arr.push(pot);
      }
      rootPots.set(r, arr);
    };

    for (const c of components) {
      if (c.type === 'source_1ph') {
        const vGrid = c.settings.gridVoltage ?? 230;
        addPot(termKey(c.id, 'L'), {
          id: `${c.id}:L`,
          phaseTag: 'L1',
          voltageRMS: vGrid,
          angleDeg: 0,
          sourceLabel: c.label,
        });
        addPot(termKey(c.id, 'N'), {
          id: `${c.id}:N`,
          phaseTag: 'N',
          voltageRMS: 0,
          angleDeg: 0,
          sourceLabel: c.label,
        });
      } else if (c.type === 'source_3ph') {
        addPot(termKey(c.id, 'L1'), {
          id: `${c.id}:L1`,
          phaseTag: 'L1',
          voltageRMS: 230,
          angleDeg: 0,
          sourceLabel: c.label,
        });
        addPot(termKey(c.id, 'L2'), {
          id: `${c.id}:L2`,
          phaseTag: 'L2',
          voltageRMS: 230,
          angleDeg: -120,
          sourceLabel: c.label,
        });
        addPot(termKey(c.id, 'L3'), {
          id: `${c.id}:L3`,
          phaseTag: 'L3',
          voltageRMS: 230,
          angleDeg: 120,
          sourceLabel: c.label,
        });
        addPot(termKey(c.id, 'N'), {
          id: `${c.id}:N`,
          phaseTag: 'N',
          voltageRMS: 0,
          angleDeg: 0,
          sourceLabel: c.label,
        });
      }
    }
    return rootPots;
  };

  let uf = buildGraph(energizedCoils, activeProtectors, activeSensors, activePhaseRelays, activeTimers24h);
  let rootPots = computeRootPotentials(uf);
  const protectorStates: SimulationResult['protectorStates'] = {};
  const phaseRelayStates: SimulationResult['phaseRelayStates'] = {};

  for (let iter = 0; iter < 6; iter++) {
    let changed = false;
    uf = buildGraph(energizedCoils, activeProtectors, activeSensors, activePhaseRelays, activeTimers24h);
    rootPots = computeRootPotentials(uf);

    for (const c of components) {
      if (c.type === 'voltage_protector') {
        const potsInL = rootPots.get(uf.find(termKey(c.id, 'L_IN'))) ?? [];
        const potsInN = rootPots.get(uf.find(termKey(c.id, 'N_IN'))) ?? [];
        const vIn = voltageBetweenPotentials(
          pickRepresentativePotential(potsInL),
          pickRepresentativePotential(potsInN)
        );
        const hasSupply = potsInL.length > 0 && potsInN.length > 0;
        const ok = hasSupply && vIn >= 175 && vIn <= 255;
        protectorStates[c.id] = {
          active: ok,
          measuredVoltage: Math.round(vIn),
          cutoffReason: !hasSupply ? 'no_supply' : vIn < 175 ? 'under' : vIn > 255 ? 'over' : 'ok',
        };
        if (ok !== activeProtectors[c.id]) {
          activeProtectors[c.id] = ok;
          changed = true;
        }
      } else if (c.type === 'phase_relay') {
        const p1 = pickRepresentativePotential(rootPots.get(uf.find(termKey(c.id, 'L1'))) ?? []);
        const p2 = pickRepresentativePotential(rootPots.get(uf.find(termKey(c.id, 'L2'))) ?? []);
        const p3 = pickRepresentativePotential(rootPots.get(uf.find(termKey(c.id, 'L3'))) ?? []);
        const tags = [p1?.phaseTag, p2?.phaseTag, p3?.phaseTag].filter(
          (t): t is 'L1' | 'L2' | 'L3' => t === 'L1' || t === 'L2' || t === 'L3'
        );
        const distinct = new Set(tags);
        const seq = tags.join('-');
        const rightSeq = seq === 'L1-L2-L3' || seq === 'L2-L3-L1' || seq === 'L3-L1-L2';
        const healthy = distinct.size === 3 && rightSeq;
        phaseRelayStates[c.id] = {
          healthy,
          reasonAr:
            distinct.size < 3
              ? 'فقدان أحد الفازات'
              : !rightSeq
              ? 'انقلاب تسلسل الفازات!'
              : 'الفازات الثلاثة سليمة',
        };
        if (healthy !== activePhaseRelays[c.id]) {
          activePhaseRelays[c.id] = healthy;
          changed = true;
        }
      } else if (c.type === 'photocell' || c.type === 'motion_sensor') {
        const potsL = rootPots.get(uf.find(termKey(c.id, 'L'))) ?? [];
        const potsN = rootPots.get(uf.find(termKey(c.id, 'N'))) ?? [];
        const vSupply = voltageBetweenPotentials(
          pickRepresentativePotential(potsL),
          pickRepresentativePotential(potsN)
        );
        const triggered =
          c.type === 'photocell' ? c.state.isDark !== false : Boolean(c.state.motionActive);
        const shouldClose = vSupply >= 175 && triggered;
        if (shouldClose !== activeSensors[c.id]) {
          activeSensors[c.id] = shouldClose;
          changed = true;
        }
      } else if (c.type === 'timer_24h') {
        const potsL = rootPots.get(uf.find(termKey(c.id, 'L'))) ?? [];
        const potsN = rootPots.get(uf.find(termKey(c.id, 'N'))) ?? [];
        const vSupply = voltageBetweenPotentials(
          pickRepresentativePotential(potsL),
          pickRepresentativePotential(potsN)
        );
        const shouldClose = vSupply >= 175 && c.state.timer24On !== false;
        if (shouldClose !== activeTimers24h[c.id]) {
          activeTimers24h[c.id] = shouldClose;
          changed = true;
        }
      } else if (c.type === 'contactor' || c.type === 'timer') {
        const potsA1 = rootPots.get(uf.find(termKey(c.id, 'A1'))) ?? [];
        const potsA2 = rootPots.get(uf.find(termKey(c.id, 'A2'))) ?? [];
        const vDiff = voltageBetweenPotentials(
          pickRepresentativePotential(potsA1),
          pickRepresentativePotential(potsA2)
        );
        const shouldEnergize = vDiff >= 175;
        if (shouldEnergize !== energizedCoils[c.id]) {
          energizedCoils[c.id] = shouldEnergize;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  uf = buildGraph(energizedCoils, activeProtectors, activeSensors, activePhaseRelays, activeTimers24h);
  rootPots = computeRootPotentials(uf);

  const faults: FaultDiagnostic[] = [];
  const trippedComponents: string[] = [];
  const blownFuses: string[] = [];

  const shortedRoots = new Set<string>();
  for (const [root, pots] of rootPots.entries()) {
    const tags = getDistinctPhaseTags(pots);
    if (tags.size > 1) {
      shortedRoots.add(root);
    }
  }

  if (shortedRoots.size > 0) {
    const affectedComps: string[] = [];
    const affectedWires: string[] = [];

    for (const w of wires) {
      const r = uf.find(termKey(w.fromComponentId, w.fromTerminalId));
      if (shortedRoots.has(r)) affectedWires.push(w.id);
    }

    for (const c of components) {
      const def = COMPONENT_CATALOG[c.type];
      const touchesShort = def.terminals.some((t) =>
        shortedRoots.has(uf.find(termKey(c.id, t.id)))
      );
      if (touchesShort) {
        affectedComps.push(c.id);
        if (
          (c.type === 'mcb_1p' ||
            c.type === 'mcb_2p' ||
            c.type === 'mcb_3p' ||
            c.type === 'mccb_3p' ||
            c.type === 'rccb' ||
            c.type === 'rcbo_1p') &&
          c.state.closed !== false &&
          !c.state.tripped
        ) {
          trippedComponents.push(c.id);
        } else if (c.type === 'fuse' && !c.state.blown) {
          blownFuses.push(c.id);
        }
      }
    }

    const shortedLabels = Array.from(shortedRoots)
      .flatMap((r) => Array.from(getDistinctPhaseTags(rootPots.get(r) ?? [])))
      .join(' مع ');

    faults.push({
      id: 'fault_short_circuit',
      severity: 'error',
      type: 'short_circuit',
      componentIds: affectedComps,
      wireIds: affectedWires,
      title: 'خطأ خطير: قصر كهربائي (شورت)!',
      locationText: `تلامس مباشر بين (${shortedLabels}) في المسار المؤشّر بالأحمر`,
      reasonText:
        'اتصل الطور الحار مباشرة بالبارد أو بطور آخر بدون وجود حمل يحد من التيار، ففصلت الحماية فوراً.',
      solutionText:
        'افصل القاطع، احذف السلك الذي يربط بين الطرفين مباشرة، وتأكد أن كل حمل يفصل بين الحار والبارد، ثم أعد رفع القاطع.',
    });
  }

  for (const c of components) {
    if (
      (c.type === 'mcb_1p' ||
        c.type === 'mcb_2p' ||
        c.type === 'mcb_3p' ||
        c.type === 'mccb_3p') &&
      c.state.tripped &&
      !trippedComponents.includes(c.id)
    ) {
      faults.push({
        id: `mcb_tripped_${c.id}`,
        severity: 'error',
        type: 'short_circuit',
        componentIds: [c.id],
        wireIds: [],
        title: `القاطع (${c.label}) مفصول بسبب عطل سابق`,
        locationText: `القاطع ${c.label}`,
        reasonText: 'فصل القاطع تلقائياً لحماية الدائرة والأسلاك من التلف.',
        solutionText: 'بعد التأكد من إصلاح التوصيل، اضغط فوق القاطع لإعادة الرفع.',
      });
    }
    if (c.type === 'fuse' && c.state.blown && !blownFuses.includes(c.id)) {
      faults.push({
        id: `fuse_blown_${c.id}`,
        severity: 'error',
        type: 'short_circuit',
        componentIds: [c.id],
        wireIds: [],
        title: `الفيوز (${c.label}) منصهر (تالف)`,
        locationText: `الفيوز ${c.label}`,
        reasonText: 'انقطع سلك الفيوز الداخلي بسبب مرور تيار قصر.',
        solutionText: 'أصلح التوصيل الخاطئ ثم اضغط على الفيوز لاستبداله.',
      });
    }
    if ((c.type === 'rccb' || c.type === 'rcbo_1p') && (c.state.tripped || c.state.leakageSim)) {
      faults.push({
        id: `rccb_tripped_${c.id}`,
        severity: 'error',
        type: 'earth_leakage',
        componentIds: [c.id],
        wireIds: [],
        title: `فصل قاطع التسرب الأرضي (${c.label})!`,
        locationText: `القاطع ${c.label}`,
        reasonText: c.state.leakageSim
          ? 'تم اكتشاف تسرب تيار للأرض (>30mA) ففصل الجهاز فوراً لحماية الإنسان من الصعق.'
          : 'فصل القاطع إما بسبب اختبار زر الفحص (T) أو لوجود تسرب.',
        solutionText: 'تأكد من سلامة العزل ثم اضغط لإعادة رفع القاطع.',
      });
    }
    if (c.type === 'phase_relay') {
      const pst = phaseRelayStates[c.id];
      if (pst && !pst.healthy) {
        faults.push({
          id: `phase_relay_${c.id}`,
          severity: 'warning',
          type: 'phase_loss',
          componentIds: [c.id],
          wireIds: [],
          title: `ريلي الفازات (${c.label}): ${pst.reasonAr}`,
          locationText: `مداخل L1-L2-L3 في ${c.label}`,
          reasonText: 'لم تصل الفازات الثلاثة بالترتيب الصحيح فتوقفت النقطة 15-18 لحماية المحرك.',
          solutionText: 'تأكد من وصول الفازات الثلاثة L1 و L2 و L3 بالترتيب الصحيح.',
        });
      }
    }
    if (c.type === 'voltage_protector') {
      const pst = protectorStates[c.id];
      if (pst && (pst.cutoffReason === 'under' || pst.cutoffReason === 'over')) {
        faults.push({
          id: `vp_cutoff_${c.id}`,
          severity: 'error',
          type: 'voltage_out_of_range',
          componentIds: [c.id],
          wireIds: [],
          title:
            pst.cutoffReason === 'under'
              ? `فصل جهاز الحماية (${c.label}): هبوط فولتية (${pst.measuredVoltage}V)`
              : `فصل جهاز الحماية (${c.label}): ارتفاع فولتية (${pst.measuredVoltage}V)`,
          locationText: `جهاز حماية الفولتية ${c.label}`,
          reasonText: 'الجهد خارج النطاق الآمن (175V–255V).',
          solutionText: 'اضبط فولتية المصدر لتعود بين 200V و 240V.',
        });
      }
    }
    if (c.type === 'overload' && c.state.tripped) {
      faults.push({
        id: `ol_tripped_${c.id}`,
        severity: 'error',
        type: 'overload',
        componentIds: [c.id],
        wireIds: [],
        title: `فصل الأوفرلود الحراري (${c.label})`,
        locationText: `الأوفرلود ${c.label} (النقطة 95-96 مفتوحة)`,
        reasonText: 'سحب المحرك تياراً أعلى من قيمة الضبط ففتح نقطة التحكم.',
        solutionText: 'افحص الحمل الميكانيكي ثم اضغط زر الإرجاع RESET.',
      });
    }
  }

  const netPotentials: Record<string, Potential[]> = {};
  for (const c of components) {
    for (const t of COMPONENT_CATALOG[c.type].terminals) {
      const k = termKey(c.id, t.id);
      netPotentials[k] = rootPots.get(uf.find(k)) ?? [];
    }
  }

  const lampStates: Record<string, LampSimState> = {};
  const buzzerStates: Record<string, { ringing: boolean; voltageApplied: number }> = {};
  const socketStates: Record<string, { powered: boolean; voltageApplied: number; currentAmps: number }> = {};
  const indSocketStates: Record<string, { powered: boolean; voltageApplied: number; phaseLoss: boolean }> = {};
  const meterStates: Record<string, { powered: boolean; voltageApplied: number; currentAmps: number }> = {};

  let totalPowerWatts = 0;
  let totalCurrentAmps = 0;
  const activeCurrentRoots = new Set<string>();

  if (shortedRoots.size === 0) {
    for (const c of components) {
      if (c.type === 'lamp') {
        const p1 = netPotentials[termKey(c.id, 'X1')] ?? [];
        const p2 = netPotentials[termKey(c.id, 'X2')] ?? [];
        const vDiff = voltageBetweenPotentials(pickRepresentativePotential(p1), pickRepresentativePotential(p2));
        const lit = vDiff >= 170;
        const watts = c.settings.powerWatts ?? 100;
        const amps = lit ? watts / vDiff : 0;

        lampStates[c.id] = { lit, voltageApplied: vDiff, currentAmps: amps };

        if (lit) {
          totalPowerWatts += watts;
          totalCurrentAmps += amps;
          activeCurrentRoots.add(uf.find(termKey(c.id, 'X1')));
          activeCurrentRoots.add(uf.find(termKey(c.id, 'X2')));
        } else if ((p1.length > 0 && p2.length === 0) || (p2.length > 0 && p1.length === 0)) {
          const liveOnX1 = p1.length > 0 && p1[0].phaseTag !== 'N';
          const liveOnX2 = p2.length > 0 && p2[0].phaseTag !== 'N';
          if (liveOnX1 || liveOnX2) {
            faults.push({
              id: `lamp_missing_neutral_${c.id}`,
              severity: 'warning',
              type: 'missing_neutral',
              componentIds: [c.id],
              wireIds: [],
              title: `المصباح (${c.label}) لا يضيء: ينقصه خط البارد (N)`,
              locationText: `الطرف ${liveOnX1 ? 'X2' : 'X1'} من المصباح ${c.label}`,
              reasonText: 'وصلت الكهرباء الحارة لطرف واحد فقط بدون خط رجوع.',
              solutionText: `وصّل الطرف ${liveOnX1 ? 'X2' : 'X1'} بالسلك البارد (N).`,
            });
          }
        }
      } else if (c.type === 'buzzer') {
        const p1 = netPotentials[termKey(c.id, 'X1')] ?? [];
        const p2 = netPotentials[termKey(c.id, 'X2')] ?? [];
        const vDiff = voltageBetweenPotentials(pickRepresentativePotential(p1), pickRepresentativePotential(p2));
        const ringing = vDiff >= 170;
        buzzerStates[c.id] = { ringing, voltageApplied: vDiff };
        if (ringing) {
          const watts = c.settings.powerWatts ?? 25;
          totalPowerWatts += watts;
          totalCurrentAmps += watts / vDiff;
          activeCurrentRoots.add(uf.find(termKey(c.id, 'X1')));
          activeCurrentRoots.add(uf.find(termKey(c.id, 'X2')));
        }
      } else if (c.type === 'socket_outlet') {
        const pL = netPotentials[termKey(c.id, 'L')] ?? [];
        const pN = netPotentials[termKey(c.id, 'N')] ?? [];
        const vDiff = voltageBetweenPotentials(pickRepresentativePotential(pL), pickRepresentativePotential(pN));
        const powered = vDiff >= 170;
        const watts = c.settings.powerWatts ?? 1200;
        const amps = powered ? watts / vDiff : 0;
        socketStates[c.id] = { powered, voltageApplied: vDiff, currentAmps: amps };
        if (powered) {
          totalPowerWatts += watts;
          totalCurrentAmps += amps;
          activeCurrentRoots.add(uf.find(termKey(c.id, 'L')));
          activeCurrentRoots.add(uf.find(termKey(c.id, 'N')));
        } else if (pL.length > 0 && pN.length === 0) {
          faults.push({
            id: `socket_missing_n_${c.id}`,
            severity: 'warning',
            type: 'missing_neutral',
            componentIds: [c.id],
            wireIds: [],
            title: `البريزة (${c.label}) بدون بارد (N)`,
            locationText: `الطرف N من البريزة ${c.label}`,
            reasonText: 'وصل الحار ولم يُوصل البارد N.',
            solutionText: 'وصّل طرف N بالبارد.',
          });
        }
      } else if (c.type === 'ind_socket_3ph') {
        const p1 = pickRepresentativePotential(netPotentials[termKey(c.id, 'L1')] ?? []);
        const p2 = pickRepresentativePotential(netPotentials[termKey(c.id, 'L2')] ?? []);
        const p3 = pickRepresentativePotential(netPotentials[termKey(c.id, 'L3')] ?? []);
        const tags = [p1?.phaseTag, p2?.phaseTag, p3?.phaseTag].filter(
          (t): t is 'L1' | 'L2' | 'L3' => t === 'L1' || t === 'L2' || t === 'L3'
        );
        const distinct = new Set(tags);
        const powered = distinct.size === 3;
        const phaseLoss = tags.length > 0 && distinct.size < 3;
        indSocketStates[c.id] = {
          powered,
          voltageApplied: powered ? 400 : 0,
          phaseLoss,
        };
        if (powered) {
          const kw = c.settings.powerKw ?? 5.5;
          totalPowerWatts += kw * 1000;
          totalCurrentAmps += (kw * 1000) / (Math.sqrt(3) * 400 * 0.85);
          activeCurrentRoots.add(uf.find(termKey(c.id, 'L1')));
          activeCurrentRoots.add(uf.find(termKey(c.id, 'L2')));
          activeCurrentRoots.add(uf.find(termKey(c.id, 'L3')));
        }
      }
    }

    for (const c of components) {
      if ((c.type === 'contactor' || c.type === 'timer') && energizedCoils[c.id]) {
        activeCurrentRoots.add(uf.find(termKey(c.id, 'A1')));
        activeCurrentRoots.add(uf.find(termKey(c.id, 'A2')));
        const p1 = pickRepresentativePotential(netPotentials[termKey(c.id, 'A1')] ?? []);
        const p2 = pickRepresentativePotential(netPotentials[termKey(c.id, 'A2')] ?? []);
        const vCoil = voltageBetweenPotentials(p1, p2);
        if (vCoil > 320) {
          faults.push({
            id: `coil_overvoltage_${c.id}`,
            severity: 'warning',
            type: 'incomplete_wiring',
            componentIds: [c.id],
            wireIds: [],
            title: `تنبيه: جهد ملف (${c.label}) هو 400V`,
            locationText: `أطراف الملف A1 - A2 في ${c.label}`,
            reasonText: 'وصلت طورين مختلفين على ملف الكونتكتر 230V.',
            solutionText: 'وصّل طرف A2 بالسلك البارد (N).',
          });
        }
      }
    }
  }

  const motorStates: Record<string, MotorSimState> = {};

  if (shortedRoots.size === 0) {
    for (const c of components) {
      if (c.type === 'motor_1ph') {
        const p1 = netPotentials[termKey(c.id, 'U1')] ?? [];
        const p2 = netPotentials[termKey(c.id, 'U2')] ?? [];
        const vDiff = voltageBetweenPotentials(pickRepresentativePotential(p1), pickRepresentativePotential(p2));
        const running = vDiff >= 180;
        const kw = c.settings.powerKw ?? 1.1;
        const cosPhi = c.settings.cosPhi ?? 0.82;
        const baseAmps = (kw * 1000) / (230 * cosPhi * 0.85);
        const currentAmps = running ? baseAmps * (c.state.overloadSim ? 1.7 : 1) : 0;

        motorStates[c.id] = {
          running,
          direction: running ? 'cw' : 'stopped',
          connectionMode: running ? 'single' : 'idle',
          currentAmps,
          voltageApplied: vDiff,
          overloaded: Boolean(c.state.overloadSim) && running,
          phaseLoss: false,
        };

        if (running) {
          totalPowerWatts += kw * 1000;
          totalCurrentAmps += currentAmps;
          activeCurrentRoots.add(uf.find(termKey(c.id, 'U1')));
          activeCurrentRoots.add(uf.find(termKey(c.id, 'U2')));
        }
      } else if (c.type === 'motor_3ph') {
        const u1 = netPotentials[termKey(c.id, 'U1')] ?? [];
        const v1 = netPotentials[termKey(c.id, 'V1')] ?? [];
        const w1 = netPotentials[termKey(c.id, 'W1')] ?? [];
        const u2 = netPotentials[termKey(c.id, 'U2')] ?? [];
        const v2 = netPotentials[termKey(c.id, 'V2')] ?? [];
        const w2 = netPotentials[termKey(c.id, 'W2')] ?? [];

        const rU2 = uf.find(termKey(c.id, 'U2'));
        const rV2 = uf.find(termKey(c.id, 'V2'));
        const rW2 = uf.find(termKey(c.id, 'W2'));

        const rU1 = uf.find(termKey(c.id, 'U1'));
        const rV1 = uf.find(termKey(c.id, 'V1'));
        const rW1 = uf.find(termKey(c.id, 'W1'));

        const potU1 = pickRepresentativePotential(u1);
        const potV1 = pickRepresentativePotential(v1);
        const potW1 = pickRepresentativePotential(w1);
        const potU2 = pickRepresentativePotential(u2);
        const potV2 = pickRepresentativePotential(v2);
        const potW2 = pickRepresentativePotential(w2);

        const topTags = [potU1?.phaseTag, potV1?.phaseTag, potW1?.phaseTag].filter(
          (t): t is 'L1' | 'L2' | 'L3' => t === 'L1' || t === 'L2' || t === 'L3'
        );
        const topDistinct = new Set(topTags);

        const bottomBridged = rU2 === rV2 && rV2 === rW2 && u2.length === 0;
        const topBridged = rU1 === rV1 && rV1 === rW1 && u1.length === 0;

        const vWindingU = voltageBetweenPotentials(potU1, potU2);
        const vWindingV = voltageBetweenPotentials(potV1, potV2);
        const vWindingW = voltageBetweenPotentials(potW1, potW2);
        const isDelta = vWindingU >= 350 && vWindingV >= 350 && vWindingW >= 350;
        const isStar =
          (bottomBridged && topDistinct.size === 3) ||
          (topBridged && new Set([potU2?.phaseTag, potV2?.phaseTag, potW2?.phaseTag].filter(Boolean)).size === 3);

        const kw = c.settings.powerKw ?? 4.0;
        const cosPhi = c.settings.cosPhi ?? 0.85;
        const nominalDeltaAmps = (kw * 1000) / (Math.sqrt(3) * 400 * cosPhi * 0.88);

        let direction: 'cw' | 'ccw' | 'stopped' = 'stopped';
        if ((isStar || isDelta) && topTags.length === 3) {
          const seq = topTags.join('-');
          if (seq === 'L1-L2-L3' || seq === 'L2-L3-L1' || seq === 'L3-L1-L2') {
            direction = 'cw';
          } else {
            direction = 'ccw';
          }
        }

        if (isStar || isDelta) {
          const modeMultiplier = isStar ? 0.35 : 1.0;
          const overloadMult = c.state.overloadSim ? 1.75 : 1.0;
          const currentAmps = nominalDeltaAmps * modeMultiplier * overloadMult;

          motorStates[c.id] = {
            running: true,
            direction,
            connectionMode: isStar ? 'star' : 'delta',
            currentAmps,
            voltageApplied: isStar ? 230 : 400,
            overloaded: Boolean(c.state.overloadSim),
            phaseLoss: false,
          };

          totalPowerWatts += kw * 1000 * (isStar ? 0.35 : 1);
          totalCurrentAmps += currentAmps;

          activeCurrentRoots.add(rU1);
          activeCurrentRoots.add(rV1);
          activeCurrentRoots.add(rW1);
          activeCurrentRoots.add(rU2);
          activeCurrentRoots.add(rV2);
          activeCurrentRoots.add(rW2);
        } else if (
          topTags.length > 0 &&
          topDistinct.size < 3 &&
          (bottomBridged || u2.length > 0 || v2.length > 0 || w2.length > 0)
        ) {
          motorStates[c.id] = {
            running: false,
            direction: 'stopped',
            connectionMode: 'fault',
            currentAmps: nominalDeltaAmps * 1.6,
            voltageApplied: 0,
            overloaded: false,
            phaseLoss: true,
          };
          faults.push({
            id: `motor_phase_loss_${c.id}`,
            severity: 'error',
            type: 'phase_loss',
            componentIds: [c.id],
            wireIds: [],
            title: `عطل خطير في المحرك (${c.label}): فقدان طور!`,
            locationText: `أطراف المحرك ${c.label} (وصلت ${topDistinct.size} فازات فقط)`,
            reasonText: 'المحرك الثلاثي يحتاج 3 فازات مختلفة ليدور بشكل سليم.',
            solutionText: 'تأكد من إغلاق القاطع الثلاثي وسلامة الفازات الثلاثة.',
          });
        } else if (
          topDistinct.size === 3 &&
          !bottomBridged &&
          u2.length === 0 &&
          v2.length === 0 &&
          w2.length === 0
        ) {
          motorStates[c.id] = {
            running: false,
            direction: 'stopped',
            connectionMode: 'idle',
            currentAmps: 0,
            voltageApplied: 0,
            overloaded: false,
            phaseLoss: false,
          };
          faults.push({
            id: `motor_open_star_${c.id}`,
            severity: 'warning',
            type: 'incomplete_wiring',
            componentIds: [c.id],
            wireIds: [],
            title: `المحرك (${c.label}) توصيله غير مكتمل`,
            locationText: `الأطراف السفلية W2 - U2 - V2 للمحرك ${c.label}`,
            reasonText: 'نهايات الملفات السفلية غير موصولة نجمة أو دلتا.',
            solutionText: 'اربط W2 مع U2 مع V2 كنجمة (Y) أو اربطها بستار/دلتا.',
          });
        } else {
          motorStates[c.id] = {
            running: false,
            direction: 'stopped',
            connectionMode: 'idle',
            currentAmps: 0,
            voltageApplied: 0,
            overloaded: false,
            phaseLoss: false,
          };
        }
      }
    }
  }

  // Update panel digital volt/amp meters after totalCurrentAmps is solved
  if (shortedRoots.size === 0) {
    for (const c of components) {
      if (c.type === 'digital_meter') {
        const pL = netPotentials[termKey(c.id, 'L')] ?? [];
        const pN = netPotentials[termKey(c.id, 'N')] ?? [];
        const vDiff = voltageBetweenPotentials(pickRepresentativePotential(pL), pickRepresentativePotential(pN));
        const powered = vDiff >= 80;
        meterStates[c.id] = {
          powered,
          voltageApplied: Math.round(vDiff),
          currentAmps: powered ? Number(totalCurrentAmps.toFixed(1)) : 0,
        };
      }
    }
  }

  if (shortedRoots.size === 0 && totalCurrentAmps > 0) {
    for (const c of components) {
      if (c.type === 'overload' && !c.state.tripped) {
        const r2 = uf.find(termKey(c.id, '2'));
        const r4 = uf.find(termKey(c.id, '4'));
        const r6 = uf.find(termKey(c.id, '6'));
        const carrying =
          activeCurrentRoots.has(r2) || activeCurrentRoots.has(r4) || activeCurrentRoots.has(r6);
        if (carrying) {
          const rated = c.settings.ratedAmps ?? 10;
          const runningMotor = Object.values(motorStates).find((m) => m.running);
          const mCurrent = runningMotor?.currentAmps ?? totalCurrentAmps;
          if (mCurrent > rated) {
            faults.push({
              id: `overload_warning_${c.id}`,
              severity: 'warning',
              type: 'overload',
              componentIds: [c.id],
              wireIds: [],
              title: `تحذير حمل زائد على الأوفرلود (${c.label})`,
              locationText: `الأوفرلود ${c.label} (يسحب ${mCurrent.toFixed(1)}A والمضبوط ${rated}A)`,
              reasonText: 'التيار الحالي أكبر من قيمة ضبط الأوفرلود الحراري.',
              solutionText: 'خفف الحمل الميكانيكي أو اضبط أمبير الأوفرلود.',
            });
          }
        }
      }

      if (
        (c.type === 'mcb_1p' ||
          c.type === 'mcb_2p' ||
          c.type === 'mcb_3p' ||
          c.type === 'mccb_3p' ||
          c.type === 'rcbo_1p') &&
        c.state.closed !== false &&
        !c.state.tripped
      ) {
        const carrying = activeCurrentRoots.has(uf.find(termKey(c.id, '2')));
        const rated = c.settings.ratedAmps ?? 16;
        if (carrying && totalCurrentAmps > rated * 1.25) {
          faults.push({
            id: `breaker_undersized_${c.id}`,
            severity: 'warning',
            type: 'breaker_undersized',
            componentIds: [c.id],
            wireIds: [],
            title: `تنبيه: القاطع (${c.label}) أصغر من تيار الحمل`,
            locationText: `القاطع ${c.label} (${rated}A) بينما الحمل يسحب ${totalCurrentAmps.toFixed(1)}A`,
            reasonText: 'قدرة الأحمال تتجاوز السعة الاسمية للقاطع.',
            solutionText: 'اختر قاطعاً بسعة أكبر وتأكد من مقطع السلك.',
          });
        }
      }
    }
  }

  const energizedWires: SimulationResult['energizedWires'] = {};
  for (const w of wires) {
    const k = termKey(w.fromComponentId, w.fromTerminalId);
    const root = uf.find(k);
    const pots = rootPots.get(root) ?? [];
    const rep = pickRepresentativePotential(pots);
    const energized = pots.length > 0;
    const carryingCurrent = energized && activeCurrentRoots.has(root);
    energizedWires[w.id] = {
      energized,
      carryingCurrent,
      phaseTag: rep?.phaseTag,
    };
  }

  return {
    isRunning: true,
    netPotentials,
    energizedWires,
    energizedCoils,
    lampStates,
    buzzerStates,
    socketStates,
    indSocketStates,
    meterStates,
    protectorStates,
    phaseRelayStates,
    motorStates,
    faults,
    trippedComponents,
    blownFuses,
    totalPowerWatts,
    totalCurrentAmps,
    dominantVoltage: components.some((c) => c.type === 'source_3ph') ? 400 : 230,
  };
}
