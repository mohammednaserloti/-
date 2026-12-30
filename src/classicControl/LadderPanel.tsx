import React from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import { CCLadderElKind, CCLadderRung, CCSimResult } from './types';

interface LadderPanelProps {
  rungs: CCLadderRung[];
  onChangeRungs: (next: CCLadderRung[]) => void;
  sim: CCSimResult | null;
  isSimRunning: boolean;
  onToggleSim: () => void;
}

const INPUT_ADDRS = ['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'I0.5', 'M0', 'M1', 'M2', 'Q0.0', 'Q0.1', 'T0', 'T1'];
const OUTPUT_ADDRS = ['Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'Q0.5', 'M0', 'M1', 'M2'];

export const LadderPanel: React.FC<LadderPanelProps> = ({
  rungs,
  onChangeRungs,
  sim,
  isSimRunning,
  onToggleSim,
}) => {
  const addRung = () => {
    const id = `r_${Date.now()}`;
    onChangeRungs([
      ...rungs,
      {
        id,
        commentAr: `سطر منطقي ${rungs.length + 1}`,
        inputs: [{ id: `${id}_i0`, kind: 'NO', address: 'I0.0' }],
        output: { id: `${id}_o`, kind: 'COIL', address: 'Q0.0' },
      },
    ]);
  };

  const removeRung = (rungId: string) => {
    onChangeRungs(rungs.filter((r) => r.id !== rungId));
  };

  const addInputToRung = (rungId: string) => {
    onChangeRungs(
      rungs.map((r) =>
        r.id !== rungId
          ? r
          : {
              ...r,
              inputs: [
                ...r.inputs,
                { id: `${rungId}_i_${Date.now()}`, kind: 'NO', address: 'I0.1' },
              ],
            }
      )
    );
  };

  const updateInput = (
    rungId: string,
    elId: string,
    patch: { kind?: CCLadderElKind; address?: string; presetSec?: number }
  ) => {
    onChangeRungs(
      rungs.map((r) =>
        r.id !== rungId
          ? r
          : {
              ...r,
              inputs: r.inputs.map((el) => (el.id === elId ? { ...el, ...patch } : el)),
            }
      )
    );
  };

  const removeInput = (rungId: string, elId: string) => {
    onChangeRungs(
      rungs.map((r) =>
        r.id !== rungId
          ? r
          : {
              ...r,
              inputs: r.inputs.length > 1 ? r.inputs.filter((e) => e.id !== elId) : r.inputs,
            }
      )
    );
  };

  const updateOutput = (
    rungId: string,
    patch: { kind?: CCLadderElKind; address?: string }
  ) => {
    onChangeRungs(
      rungs.map((r) =>
        r.id !== rungId ? r : { ...r, output: { ...r.output, ...patch } }
      )
    );
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 bg-[#f1f5f9] dark:bg-[#141921] space-y-3" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#1b222c] border border-slate-200 dark:border-[#2d3848] rounded-2xl p-3">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            محرر PLC Ladder المدمج
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            يرتبط مباشرة مع أطراف وحدة <span className="font-mono font-bold text-cyan-500">PLC</span> في المخطط (I0.0–I0.5 → Q0.0–Q0.5).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={addRung}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-extrabold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>سطر جديد</span>
          </button>
        </div>
      </div>

      {/* Live I/O Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 text-[10.5px] font-mono font-extrabold">
        {['I0.0', 'I0.1', 'I0.2', 'I0.3', 'I0.4', 'I0.5'].map((addr) => {
          const on = Boolean(sim?.isRunning && sim.plcInputs[addr]);
          return (
            <div
              key={addr}
              className={`px-2 py-1 rounded-lg border text-center ${
                on
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-600 dark:text-emerald-300'
                  : 'bg-white dark:bg-[#1b222c] border-slate-200 dark:border-[#2d3848] text-slate-500'
              }`}
            >
              {addr}: {on ? '1' : '0'}
            </div>
          );
        })}
        {['Q0.0', 'Q0.1', 'Q0.2', 'Q0.3', 'Q0.4', 'Q0.5'].map((addr) => {
          const on = Boolean(sim?.isRunning && sim.plcOutputs[addr]);
          return (
            <div
              key={addr}
              className={`px-2 py-1 rounded-lg border text-center ${
                on
                  ? 'bg-amber-500/20 border-amber-500 text-amber-600 dark:text-amber-300'
                  : 'bg-white dark:bg-[#1b222c] border-slate-200 dark:border-[#2d3848] text-slate-500'
              }`}
            >
              {addr}: {on ? '1' : '0'}
            </div>
          );
        })}
      </div>

      {/* Ladder Rungs */}
      {rungs.length === 0 ? (
        <div className="bg-white dark:bg-[#1b222c] border border-dashed border-slate-300 dark:border-[#344154] rounded-2xl p-8 text-center text-xs text-slate-500">
          لا توجد أسطر Ladder بعد — اضغط «سطر جديد» لبرمجة وحدة الـ PLC.
        </div>
      ) : (
        <div className="space-y-2.5" dir="ltr">
          {rungs.map((rung, idx) => (
            <div
              key={rung.id}
              className="bg-white dark:bg-[#1b222c] border border-slate-200 dark:border-[#2d3848] rounded-2xl p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]" dir="rtl">
                <span className="font-extrabold text-cyan-600 dark:text-cyan-400">
                  Rung {idx + 1}: {rung.commentAr || 'منطق تحكم'}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => addInputToRung(rung.id)}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#252e3d] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                  >
                    + مدخل
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRung(rung.id)}
                    className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Power rail row */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <div className="w-1.5 h-11 rounded bg-rose-500 shrink-0" />
                {rung.inputs.map((el) => {
                  const active = Boolean(sim?.isRunning && sim.ladderActiveElements[el.id]);
                  return (
                    <React.Fragment key={el.id}>
                      <div className={`w-4 h-0.5 shrink-0 ${active ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                      <div
                        className={`shrink-0 flex flex-col items-center gap-1 px-2 py-1.5 rounded-xl border ${
                          active
                            ? 'bg-emerald-500/15 border-emerald-500'
                            : 'bg-slate-50 dark:bg-[#131820] border-slate-300 dark:border-[#344154]'
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <select
                            value={el.kind}
                            onChange={(e) => updateInput(rung.id, el.id, { kind: e.target.value as CCLadderElKind })}
                            className="bg-transparent text-[11px] font-mono font-extrabold text-slate-900 dark:text-white focus:outline-none"
                          >
                            <option value="NO">| | NO</option>
                            <option value="NC">|/| NC</option>
                            <option value="TON">TON</option>
                          </select>
                          {rung.inputs.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeInput(rung.id, el.id)}
                              className="text-slate-400 hover:text-rose-500 text-[10px] cursor-pointer"
                            >
                              ×
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <select
                            value={el.address}
                            onChange={(e) => updateInput(rung.id, el.id, { address: e.target.value })}
                            className="bg-transparent text-[11px] font-mono font-bold text-cyan-600 dark:text-cyan-400 focus:outline-none"
                          >
                            {INPUT_ADDRS.map((a) => (
                              <option key={a} value={a}>
                                {a}
                              </option>
                            ))}
                          </select>
                          {el.kind === 'TON' && (
                            <input
                              type="number"
                              min={0.5}
                              max={60}
                              step={0.5}
                              value={el.presetSec ?? 3}
                              onChange={(e) => updateInput(rung.id, el.id, { presetSec: Number(e.target.value) })}
                              className="w-10 text-center rounded bg-white dark:bg-[#1b222c] border border-slate-300 dark:border-[#344154] text-[10px] font-mono"
                            />
                          )}
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}

                <div
                  className={`flex-1 min-w-[16px] h-0.5 ${
                    sim?.isRunning && sim.ladderActiveElements[rung.output.id]
                      ? 'bg-emerald-500'
                      : 'bg-slate-400'
                  }`}
                />

                {/* Output Coil */}
                <div
                  className={`shrink-0 flex flex-col items-center gap-1 px-2.5 py-1.5 rounded-xl border ${
                    sim?.isRunning && sim.ladderActiveElements[rung.output.id]
                      ? 'bg-amber-500/20 border-amber-500'
                      : 'bg-slate-50 dark:bg-[#131820] border-slate-300 dark:border-[#344154]'
                  }`}
                >
                  <select
                    value={rung.output.kind}
                    onChange={(e) => updateOutput(rung.id, { kind: e.target.value as CCLadderElKind })}
                    className="bg-transparent text-[11px] font-mono font-extrabold text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="COIL">( ) COIL</option>
                    <option value="SET">(S) SET</option>
                    <option value="RST">(R) RST</option>
                  </select>
                  <select
                    value={rung.output.address}
                    onChange={(e) => updateOutput(rung.id, { address: e.target.value })}
                    className="bg-transparent text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400 focus:outline-none"
                  >
                    {OUTPUT_ADDRS.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="w-1.5 h-11 rounded bg-sky-500 shrink-0" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
