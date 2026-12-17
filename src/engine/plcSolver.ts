import {
  LadderCell,
  LadderRung,
  PlcCounterRuntime,
  PlcDiagnostic,
  PlcInputConfig,
  PlcSimulationSnapshot,
  PlcTimerRuntime,
} from '../types/plc';

export function createInitialPlcSnapshot(
  inputs: PlcInputConfig[],
  rungs: LadderRung[],
  isRunning: boolean
): PlcSimulationSnapshot {
  const bits: Record<string, boolean> = {};
  for (const inp of inputs) {
    bits[inp.address] = inp.active;
  }

  const timers: Record<string, PlcTimerRuntime> = {};
  const counters: Record<string, PlcCounterRuntime> = {};

  for (const r of rungs) {
    if (r.output?.kind === 'TIMER_TON') {
      timers[r.output.address] = {
        address: r.output.address,
        presetSec: r.output.preset ?? 3,
        elapsedSec: 0,
        done: false,
        timing: false,
      };
    } else if (r.output?.kind === 'COUNTER_CTU') {
      counters[r.output.address] = {
        address: r.output.address,
        presetCount: r.output.preset ?? 5,
        currentCount: 0,
        done: false,
        prevInputTrue: false,
      };
    }
  }

  return {
    isRunning,
    bits,
    timers,
    counters,
    rungPower: {},
    diagnostics: diagnoseLadderProgram(rungs),
  };
}

function evalContact(cell: LadderCell | null, bits: Record<string, boolean>): boolean {
  if (!cell) return true;
  const val = Boolean(bits[cell.address]);
  if (cell.kind === 'NO') return val;
  if (cell.kind === 'NC') return !val;
  return true;
}

export function diagnoseLadderProgram(rungs: LadderRung[]): PlcDiagnostic[] {
  const diagnostics: PlcDiagnostic[] = [];
  const normalCoilCounts: Record<string, number[]> = {};
  const usedCounters = new Set<string>();
  const resetCounters = new Set<string>();

  rungs.forEach((rung, idx) => {
    const hasAnyContact =
      rung.contacts.some(Boolean) || rung.branchContacts.some(Boolean);

    if (hasAnyContact && !rung.output) {
      diagnostics.push({
        id: `missing_out_${rung.id}`,
        severity: 'warning',
        rungIndex: idx,
        title: `السطر ${idx + 1} يحتوي نقاط تماس بدون ملف خرج`,
        reasonText: 'وضعت شروطاً في السطر ولكنك لم تضع ملف خرج (Coil) أو مؤقت أو عدّاد في نهايته.',
        solutionText: 'اسحب "ملف خرج (Coil)" أو اضغط على خانة الخرج في يمين السطر لإكمال التنفيذ.',
      });
    }

    if (rung.output) {
      if (rung.output.kind === 'COIL') {
        const addr = rung.output.address;
        normalCoilCounts[addr] = [...(normalCoilCounts[addr] ?? []), idx + 1];
      } else if (rung.output.kind === 'COUNTER_CTU') {
        usedCounters.add(rung.output.address);
      } else if (rung.output.kind === 'COIL_RESET' && rung.output.address.startsWith('C')) {
        resetCounters.add(rung.output.address);
      }
    }
  });

  Object.entries(normalCoilCounts).forEach(([addr, rungNums]) => {
    if (rungNums.length > 1) {
      diagnostics.push({
        id: `double_coil_${addr}`,
        severity: 'error',
        title: `خطأ برمجي: تكرار ملف الخرج (${addr}) في أكثر من سطر`,
        reasonText: `استخدمت ملفاً عادياً للخرج ${addr} في الأسطر (${rungNums.join(' و ')}). في الـ PLC السطر الأخير يلغي نتيجة السطر الذي قبله!`,
        solutionText:
          'اجمع شروط التشغيل في سطر واحد باستخدام فرع التوازي (OR)، أو استخدم أوامر التثبيت (SET) والإلغاء (RST).',
      });
    }
  });

  usedCounters.forEach((cAddr) => {
    if (!resetCounters.has(cAddr)) {
      diagnostics.push({
        id: `counter_no_reset_${cAddr}`,
        severity: 'warning',
        title: `تنبيه: العدّاد (${cAddr}) بدون زر تصفير`,
        reasonText: `عند وصول العدّاد ${cAddr} إلى الرقم المطلوب سيبقى مفعّلاً ولن يعود للصفر تلقائياً.`,
        solutionText: `أضف سطراً جديداً بمدخل (مثل I0.3) مع ملف إيقاف/تصفير (RST) موجه إلى ${cAddr}.`,
      });
    }
  });

  return diagnostics;
}

export function scanPlcCycle(
  prev: PlcSimulationSnapshot,
  inputs: PlcInputConfig[],
  rungs: LadderRung[],
  isRunning: boolean,
  dtSec: number
): PlcSimulationSnapshot {
  const diagnostics = diagnoseLadderProgram(rungs);

  if (!isRunning) {
    return {
      ...createInitialPlcSnapshot(inputs, rungs, false),
      diagnostics,
    };
  }

  // Copy bits and preserve latched Q/M/T/C states, update physical Inputs I0.x
  const bits: Record<string, boolean> = { ...prev.bits };
  for (const inp of inputs) {
    bits[inp.address] = inp.active;
  }

  const timers: Record<string, PlcTimerRuntime> = { ...prev.timers };
  const counters: Record<string, PlcCounterRuntime> = { ...prev.counters };
  const rungPower: PlcSimulationSnapshot['rungPower'] = {};

  for (const rung of rungs) {
    // Zone 1: contacts[0..1] in parallel with branchContacts[0..1]
    const topLeftActive = Boolean(rung.contacts[0] || rung.contacts[1]);
    const branchHasCells = rung.branchContacts.some(Boolean);

    let topLeftTrue = true;
    if (topLeftActive) {
      topLeftTrue =
        evalContact(rung.contacts[0], bits) && evalContact(rung.contacts[1], bits);
    } else if (branchHasCells) {
      topLeftTrue = false;
    }

    let branchTrue = false;
    const branchCellsLit: boolean[] = [false, false];
    if (branchHasCells) {
      const b0 = evalContact(rung.branchContacts[0], bits);
      const b1 = evalContact(rung.branchContacts[1], bits);
      branchTrue = b0 && b1;
      branchCellsLit[0] = b0 && Boolean(rung.branchContacts[0]);
      branchCellsLit[1] = b0 && b1 && Boolean(rung.branchContacts[1]);
    }

    const zone01True = topLeftTrue || branchTrue;

    // Zone 2: series contacts[2..3]
    const c2True = evalContact(rung.contacts[2], bits);
    const c3True = evalContact(rung.contacts[3], bits);

    const rungOutputTrue = zone01True && c2True && c3True;

    // Visual power flow flags per cell
    const c0Eval = evalContact(rung.contacts[0], bits);
    const c1Eval = evalContact(rung.contacts[1], bits);
    const mainCellsLit = [
      c0Eval,
      c0Eval && c1Eval,
      zone01True && c2True,
      zone01True && c2True && c3True,
    ];

    rungPower[rung.id] = {
      mainCellsLit,
      branchCellsLit,
      branchActive: branchTrue,
      outputLit: rungOutputTrue,
    };

    // Execute right-hand output instruction
    const out = rung.output;
    if (!out) continue;

    if (out.kind === 'COIL') {
      bits[out.address] = rungOutputTrue;
    } else if (out.kind === 'COIL_SET') {
      if (rungOutputTrue) bits[out.address] = true;
    } else if (out.kind === 'COIL_RESET') {
      if (rungOutputTrue) {
        if (out.address.startsWith('C')) {
          const existing = counters[out.address];
          if (existing) {
            counters[out.address] = {
              ...existing,
              currentCount: 0,
              done: false,
            };
          }
          bits[out.address] = false;
        } else {
          bits[out.address] = false;
        }
      }
    } else if (out.kind === 'TIMER_TON') {
      const target = Math.max(1, out.preset ?? 3);
      const prevT = timers[out.address] ?? {
        address: out.address,
        presetSec: target,
        elapsedSec: 0,
        done: false,
        timing: false,
      };
      if (rungOutputTrue) {
        const nextElapsed = Math.min(target, Number((prevT.elapsedSec + dtSec).toFixed(2)));
        const done = nextElapsed >= target;
        timers[out.address] = {
          address: out.address,
          presetSec: target,
          elapsedSec: nextElapsed,
          done,
          timing: !done,
        };
        bits[out.address] = done;
      } else {
        timers[out.address] = {
          address: out.address,
          presetSec: target,
          elapsedSec: 0,
          done: false,
          timing: false,
        };
        bits[out.address] = false;
      }
    } else if (out.kind === 'COUNTER_CTU') {
      const target = Math.max(1, out.preset ?? 5);
      const prevC = counters[out.address] ?? {
        address: out.address,
        presetCount: target,
        currentCount: 0,
        done: false,
        prevInputTrue: false,
      };
      let nextCount = prevC.currentCount;
      if (rungOutputTrue && !prevC.prevInputTrue) {
        nextCount = prevC.currentCount + 1;
      }
      const done = nextCount >= target;
      counters[out.address] = {
        address: out.address,
        presetCount: target,
        currentCount: nextCount,
        done,
        prevInputTrue: rungOutputTrue,
      };
      bits[out.address] = done;
    }
  }

  return {
    isRunning: true,
    bits,
    timers,
    counters,
    rungPower,
    diagnostics,
  };
}
