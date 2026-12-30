import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronRight,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  HOME_CIRCUIT_CHALLENGES,
  type DesignWireRole,
  type HomeCircuitChallengeDef,
} from '../data/homeCircuitChallenges';
import { playStageCompleteSound, playWrongSound } from '../utils/ustaSounds';

interface DesignWire {
  id: string;
  from: string;
  to: string;
  role: DesignWireRole;
}

const BOARD_W = 800;
const BOARD_H = 420;

const ROLE_COLOR: Record<DesignWireRole, string> = {
  phase: '#dc2626',
  control: '#f59e0b',
  neutral: '#0284c7',
  earth: '#16a34a',
};

function normEdge(a: string, b: string) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

interface HomeCircuitDesignChallengeProps {
  completedIds: string[];
  onComplete: (challengeId: string, points: number) => void;
  /** When provided, directly opens this specific practical circuit as a mission stage */
  forcedChallengeId?: string;
  stageLabelAr?: string;
  onExitStage?: () => void;
  onNextStage?: () => void;
  nextStageLabelAr?: string;
}

export const HomeCircuitDesignChallenge: React.FC<HomeCircuitDesignChallengeProps> = ({
  completedIds,
  onComplete,
  forcedChallengeId,
  stageLabelAr,
  onExitStage,
  onNextStage,
  nextStageLabelAr,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(forcedChallengeId ?? null);
  const [wires, setWires] = useState<DesignWire[]>([]);
  const [activeStart, setActiveStart] = useState<string | null>(null);
  const [wireColorRole, setWireColorRole] = useState<DesignWireRole>('phase');
  const [showHint, setShowHint] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'warning';
    title: string;
    message: string;
    missing?: string[];
  } | null>(null);

  const activeId = forcedChallengeId ?? selectedId;

  React.useEffect(() => {
    if (forcedChallengeId) {
      setSelectedId(forcedChallengeId);
      setWires([]);
      setActiveStart(null);
      setShowHint(false);
      setFeedback(null);
    }
  }, [forcedChallengeId]);

  const challenge: HomeCircuitChallengeDef | null = useMemo(
    () => HOME_CIRCUIT_CHALLENGES.find((c) => c.id === activeId) ?? null,
    [activeId]
  );

  // Compute absolute board coordinates (in 800x420 viewBox space) for every terminal
  const terminalCoords = useMemo(() => {
    const map: Record<string, { x: number; y: number; label: string; role: DesignWireRole }> = {};
    if (!challenge) return map;
    for (const dev of challenge.devices) {
      const left = (dev.xPct / 100) * BOARD_W - dev.wPx / 2;
      const top = (dev.yPct / 100) * BOARD_H - dev.hPx / 2;
      for (const t of dev.terminals) {
        map[t.id] = {
          x: left + (t.px / 100) * dev.wPx,
          y: top + (t.py / 100) * dev.hPx,
          label: t.label,
          role: t.role,
        };
      }
    }
    return map;
  }, [challenge]);

  const startChallenge = (c: HomeCircuitChallengeDef) => {
    setSelectedId(c.id);
    setWires([]);
    setActiveStart(null);
    setShowHint(false);
    setFeedback(null);
  };

  const handleTerminalTap = (termId: string, role: DesignWireRole) => {
    setFeedback(null);
    if (!activeStart) {
      setActiveStart(termId);
      setWireColorRole(role);
      return;
    }
    if (activeStart === termId) {
      return;
    }
    const edge = normEdge(activeStart, termId);
    const exists = wires.some((w) => normEdge(w.from, w.to) === edge);
    if (!exists) {
      setWires((prev) => [
        ...prev,
        {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          from: activeStart,
          to: termId,
          role: wireColorRole,
        },
      ]);
    }
    setActiveStart(null);
  };

  const handleRemoveWire = (id: string) => {
    setWires((prev) => prev.filter((w) => w.id !== id));
    setFeedback(null);
  };

  const handleCheck = () => {
    if (!challenge) return;
    const wireEdges = new Set(wires.map((w) => normEdge(w.from, w.to)));

    // Build Union-Find graph of wired terminals for accurate electrical continuity
    const parent = new Map<string, string>();
    const find = (x: string): string => {
      let cur = x;
      if (!parent.has(cur)) parent.set(cur, cur);
      while (parent.get(cur) !== cur) {
        const p = parent.get(cur)!;
        parent.set(cur, parent.get(p) ?? p);
        cur = p;
      }
      return cur;
    };
    const union = (a: string, b: string) => {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };
    for (const w of wires) {
      union(w.from, w.to);
    }

    // 1. Check forbidden / short-circuit wires first
    if (challenge.forbiddenConnections) {
      for (const fc of challenge.forbiddenConnections) {
        if (wireEdges.has(normEdge(fc.from, fc.to)) || find(fc.from) === find(fc.to)) {
          playWrongSound();
          setFeedback({
            type: 'warning',
            title: 'انتبه: خطأ أمان خطير!',
            message: fc.warningAr,
          });
          return;
        }
      }
    }

    // Special allowance for 2-way staircase: crossed strappers (L1-L2 and L2-L1) work identically
    const crossedStrappersOk =
      challenge.id === 'hc_2way_stair' &&
      find('s1:L1') === find('s2:L2') &&
      find('s1:L2') === find('s2:L1');

    // 2. Check missing required connections (using electrical continuity)
    const missing: string[] = [];
    for (const rc of challenge.requiredConnections) {
      if (
        crossedStrappersOk &&
        ((rc.from === 's1:L1' && rc.to === 's2:L1') || (rc.from === 's1:L2' && rc.to === 's2:L2'))
      ) {
        continue;
      }
      if (find(rc.from) !== find(rc.to)) {
        missing.push(rc.labelAr);
      }
    }

    if (missing.length === 0) {
      playStageCompleteSound();
      setFeedback({
        type: 'success',
        title: `توصيل صحيح 100%! +${challenge.points} نقطة`,
        message: challenge.successExplainAr,
      });
      onComplete(challenge.id, challenge.points);
    } else {
      playWrongSound();
      setFeedback({
        type: 'error',
        title: `باقي ${missing.length} توصيلات لإكمال الدائرة`,
        message: 'راجع الخطوات التالية أو استخدم زر التلميح:',
        missing,
      });
    }
  };

  if (!challenge) {
    const doneCount = completedIds.length;
    return (
      <div className="space-y-4">
        <div className="rounded-2xl p-4 bg-gradient-to-l from-amber-500/20 via-orange-500/15 to-rose-500/15 border border-amber-400/40 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200 font-black text-base">
              <Zap className="w-5 h-5 text-amber-500" />
              <span>تحدي تصميم الدوائر المنزلية (المستوى المتقدم)</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">
              وصّل الأسلاك مباشرة على البراغي الحقيقية لكل جهاز واحصل على نقاط تُضاف فوراً لرصيدك الشهري.
            </p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-900 dark:text-amber-100 text-xs font-extrabold">
            <Trophy className="w-4 h-4 text-amber-500" />
            <span>{doneCount} / {HOME_CIRCUIT_CHALLENGES.length} منجزة</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {HOME_CIRCUIT_CHALLENGES.map((c) => {
            const isDone = completedIds.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => startChallenge(c)}
                className={`text-right rounded-2xl p-4 border transition-all active:scale-[0.99] cursor-pointer flex flex-col gap-2 ${
                  isDone
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-400/60 hover:border-emerald-400'
                    : 'bg-white dark:bg-[#17171c] border-slate-200 dark:border-slate-800 hover:border-amber-400/80 shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 font-black text-xs flex items-center justify-center border border-amber-400/40">
                      {c.order}
                    </span>
                    <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-400/30">
                      {c.difficultyAr}
                    </span>
                  </div>
                  {isDone ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-black text-amber-600 dark:text-amber-300">
                      <Award className="w-3.5 h-3.5" />
                      +{c.points}
                    </span>
                  )}
                </div>
                <div className="font-black text-sm text-slate-900 dark:text-white">{c.titleAr}</div>
                <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{c.subtitleAr}</div>
                <div className="mt-1 flex items-center gap-1.5 overflow-hidden">
                  {c.devices.map((d) => (
                    <img
                      key={d.id}
                      src={d.imageUrl}
                      alt={d.nameAr}
                      className="w-9 h-9 object-contain drop-shadow-sm"
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Challenge Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            if (onExitStage) onExitStage();
            else setSelectedId(null);
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
          <span>{onExitStage ? 'رجوع للمراحل' : 'رجوع للتحديات'}</span>
        </button>

        {stageLabelAr && (
          <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/40 text-cyan-800 dark:text-cyan-200 text-xs font-extrabold">
            {stageLabelAr}
          </span>
        )}

        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-800 dark:text-amber-200 text-xs font-black">
            +{challenge.points} نقطة
          </span>
          <button
            type="button"
            onClick={() => setShowHint((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-sky-500/15 border border-sky-400/40 text-sky-800 dark:text-sky-200 cursor-pointer"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>تلميح</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setWires([]);
              setActiveStart(null);
              setFeedback(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
            title="مسح الأسلاك"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>مسح</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl p-3 bg-white dark:bg-[#17171c] border border-slate-200 dark:border-slate-800">
        <div className="font-black text-sm text-slate-900 dark:text-white">{challenge.titleAr}</div>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{challenge.subtitleAr}</p>
        {showHint && (
          <div className="mt-2 p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-300/60 dark:border-sky-700/50 text-xs text-sky-900 dark:text-sky-100">
            {challenge.hintAr}
          </div>
        )}
      </div>

      {/* Interactive Board */}
      <div
        dir="ltr"
        className="relative w-full aspect-[800/420] rounded-2xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-[#0f141c] shadow-inner select-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(100,116,139,0.22) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      >
        {/* SVG Wire Layer */}
        <svg viewBox={`0 0 ${BOARD_W} ${BOARD_H}`} className="absolute inset-0 w-full h-full pointer-events-none z-10">
          {wires.map((w) => {
            const a = terminalCoords[w.from];
            const b = terminalCoords[w.to];
            if (!a || !b) return null;
            const midX = (a.x + b.x) / 2;
            const sag = Math.min(60, Math.abs(b.x - a.x) * 0.22 + 24);
            const d = `M ${a.x} ${a.y} Q ${midX} ${Math.max(a.y, b.y) + sag} ${b.x} ${b.y}`;
            return (
              <g key={w.id} className="pointer-events-auto cursor-pointer" onClick={() => handleRemoveWire(w.id)}>
                <path d={d} fill="none" stroke="transparent" strokeWidth="14" />
                <path
                  d={d}
                  fill="none"
                  stroke={ROLE_COLOR[w.role]}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  className="drop-shadow-sm hover:opacity-70"
                />
                {w.role === 'earth' && (
                  <path
                    d={d}
                    fill="none"
                    stroke="#facc15"
                    strokeWidth="2"
                    strokeDasharray="8 8"
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}
        </svg>

        {/* Devices with Real Transparent Cutout PNGs */}
        {challenge.devices.map((dev) => {
          const leftPct = dev.xPct - (dev.wPx / BOARD_W) * 50;
          const topPct = dev.yPct - (dev.hPx / BOARD_H) * 50;
          const wPct = (dev.wPx / BOARD_W) * 100;
          const hPct = (dev.hPx / BOARD_H) * 100;

          return (
            <div
              key={dev.id}
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                width: `${wPct}%`,
                height: `${hPct}%`,
              }}
              className="absolute z-20"
            >
              <img
                src={dev.imageUrl}
                alt={dev.nameAr}
                draggable={false}
                className="w-full h-full object-contain pointer-events-none select-none drop-shadow-[0_6px_12px_rgba(15,23,42,0.35)]"
              />
              <div
                dir="rtl"
                className="pointer-events-none absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-0.5 rounded bg-slate-900/85 text-white text-[9px] font-bold"
              >
                {dev.nameAr}
              </div>

              {/* Screw Hit Targets aligned directly on the real printed screws */}
              {dev.terminals.map((t) => {
                const isSelected = activeStart === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleTerminalTap(t.id, t.role)}
                    title={`برغي ${t.label} (${dev.nameAr})`}
                    style={{ left: `${t.px}%`, top: `${t.py}%` }}
                    className="group absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center cursor-crosshair z-30"
                  >
                    {isSelected && (
                      <span className="absolute w-7 h-7 rounded-full border-2 border-blue-400 bg-blue-400/25 animate-ping pointer-events-none" />
                    )}
                    <span
                      className={`w-4 h-4 rounded-full transition-all border-2 ${
                        isSelected
                          ? 'bg-blue-500 border-white scale-125 shadow-md'
                          : activeStart
                          ? 'bg-amber-400/45 border-amber-300 border-dashed group-hover:scale-125'
                          : 'bg-sky-500/20 border-sky-400/80 group-hover:bg-blue-400/40 group-hover:border-blue-500'
                      }`}
                    />
                    <span className="pointer-events-none absolute -top-4 px-1 rounded bg-slate-900/85 text-white text-[8.5px] font-mono-tech font-bold whitespace-nowrap">
                      {t.label}
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}

        {/* Active Wire Cancel Chip */}
        {activeStart && (
          <div
            dir="rtl"
            className="absolute top-2.5 right-2.5 z-40 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/90 text-white text-[11px] font-bold shadow-lg"
          >
            <span>اختر البرغي الثاني للتوصيل...</span>
            <button
              type="button"
              onClick={() => setActiveStart(null)}
              className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-extrabold cursor-pointer"
            >
              إلغاء ✕
            </button>
          </div>
        )}
      </div>

      {/* Connected Wires List + Check Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
            الأسلاك الموصّلة ({wires.length}/{challenge.requiredConnections.length}):
          </span>
          {wires.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => handleRemoveWire(w.id)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-mono-tech font-bold bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer"
              title="اضغط لحذف السلك"
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: ROLE_COLOR[w.role] }} />
              <span>{terminalCoords[w.from]?.label}→{terminalCoords[w.to]?.label}</span>
              <Trash2 className="w-2.5 h-2.5 text-red-500" />
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleCheck}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg cursor-pointer active:scale-95 transition-transform"
        >
          <Sparkles className="w-4 h-4" />
          <span>فحص الدائرة</span>
        </button>
      </div>

      {/* Validation Feedback */}
      {feedback && (
        <div
          className={`rounded-2xl p-3.5 border text-xs leading-relaxed ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-900 dark:text-emerald-100'
              : feedback.type === 'warning'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-400 text-red-900 dark:text-red-100'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 text-amber-900 dark:text-amber-100'
          }`}
        >
          <div className="flex items-center gap-2 font-black text-sm mb-1">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            ) : (
              <AlertTriangle className={`w-5 h-5 ${feedback.type === 'warning' ? 'text-red-500' : 'text-amber-500'}`} />
            )}
            <span>{feedback.title}</span>
          </div>
          <p>{feedback.message}</p>
          {feedback.missing && feedback.missing.length > 0 && (
            <ul className="mt-2 list-disc list-inside space-y-0.5 font-bold">
              {feedback.missing.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          )}
          {feedback.type === 'success' && (onNextStage || onExitStage) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {onNextStage && (
                <button
                  type="button"
                  onClick={onNextStage}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs cursor-pointer"
                >
                  {nextStageLabelAr || 'المرحلة التالية ←'}
                </button>
              )}
              {onExitStage && (
                <button
                  type="button"
                  onClick={onExitStage}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-extrabold text-xs cursor-pointer"
                >
                  العودة للمراحل
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
