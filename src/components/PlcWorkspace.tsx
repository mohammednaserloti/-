import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Cable,
  CheckCircle2,
  ChevronLeft,
  Cpu,
  FilePlus2,
  FolderOpen,
  GraduationCap,
  MonitorPlay,
  Plus,
  Redo2,
  RotateCcw,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import { createLadderCell } from '../data/plcCatalog';
import { PLC_EXERCISES } from '../data/plcExercises';
import { PLC_GUIDED_STAGES, PlcGuidedStage } from '../data/plcGuidedStages';
import { createInitialPlcSnapshot, scanPlcCycle } from '../engine/plcSolver';
import {
  LadderCell,
  LadderElementKind,
  LadderRung,
  PlcExercise,
  PlcInputConfig,
  PlcSimulationSnapshot,
} from '../types/plc';
import { loadSavedProjects, SavedProjectMeta } from '../utils/projectStore';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { PlcIoBoard } from './PlcIoBoard';
import { PlcLadderEditor } from './PlcLadderEditor';
import { PlcRealisticWiringView } from './PlcRealisticWiringView';
import { PlcToolbox } from './PlcToolbox';

const PLC_STORAGE_KEY = 'electrician_workshop_plc_v1';
const PLC_AWARDS_STORAGE_KEY = 'electrician_plc_awards_v1';

export interface PlcSavedPayload {
  inputs: PlcInputConfig[];
  rungs: LadderRung[];
  exerciseId: string | null;
}

interface PlcWorkspaceProps {
  isPlcRunning: boolean;
  onStopPlc: () => void;
  externalSeed?: PlcSavedPayload | null;
  courseLaunch?: { open: boolean; nonce: number };
  savedProjects?: SavedProjectMeta[];
  onSelectSavedProject?: (proj: SavedProjectMeta) => void;
  onDeleteSavedProject?: (proj: SavedProjectMeta) => void;
  onStartNewProject?: () => void;
  onStateSnapshot?: (payload: PlcSavedPayload) => void;
}

function clonePlcPayload(payload: PlcSavedPayload): PlcSavedPayload {
  return {
    exerciseId: payload.exerciseId,
    inputs: payload.inputs.map((i) => ({ ...i })),
    rungs: payload.rungs.map((r) => ({
      ...r,
      contacts: r.contacts.map((c) => (c ? { ...c } : null)),
      branchContacts: r.branchContacts.map((c) => (c ? { ...c } : null)),
      output: r.output ? { ...r.output } : null,
    })),
  };
}

function clonePlcExercise(ex: PlcExercise): {
  inputs: PlcInputConfig[];
  rungs: LadderRung[];
} {
  return {
    inputs: ex.inputs.map((i) => ({ ...i })),
    rungs: ex.rungs.map((r) => ({
      ...r,
      contacts: r.contacts.map((c) => (c ? { ...c } : null)),
      branchContacts: r.branchContacts.map((c) => (c ? { ...c } : null)),
      output: r.output ? { ...r.output } : null,
    })),
  };
}

function cloneGuidedStage(stage: PlcGuidedStage): {
  inputs: PlcInputConfig[];
  rungs: LadderRung[];
} {
  return {
    inputs: stage.inputs.map((i) => ({ ...i, active: false })),
    rungs: stage.rungs.map((r) => ({
      ...r,
      contacts: r.contacts.map((c) => (c ? { ...c } : null)),
      branchContacts: r.branchContacts.map((c) => (c ? { ...c } : null)),
      output: r.output ? { ...r.output } : null,
    })),
  };
}

export const PlcWorkspace: React.FC<PlcWorkspaceProps> = ({
  isPlcRunning,
  onStopPlc,
  externalSeed,
  courseLaunch,
  savedProjects,
  onSelectSavedProject,
  onDeleteSavedProject,
  onStartNewProject,
  onStateSnapshot,
}) => {
  const initialPlc = useMemo<PlcSavedPayload>(() => {
    if (externalSeed) return externalSeed;
    try {
      const saved = localStorage.getItem(PLC_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.rungs) && Array.isArray(parsed.inputs)) {
          return {
            inputs: parsed.inputs as PlcInputConfig[],
            rungs: parsed.rungs as LadderRung[],
            exerciseId: (parsed.exerciseId as string | null) ?? null,
          };
        }
      }
    } catch {
      // Ignore storage errors
    }
    const first = clonePlcExercise(PLC_EXERCISES[0]);
    return { ...first, exerciseId: PLC_EXERCISES[0].id };
  }, [externalSeed]);

  const [inputs, setInputs] = useState<PlcInputConfig[]>(initialPlc.inputs);
  const [rungs, setRungs] = useState<LadderRung[]>(initialPlc.rungs);
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(initialPlc.exerciseId);
  const [activeTool, setActiveTool] = useState<LadderElementKind | null>(null);

  // Icon-toggled drawers & realistic wiring view toggle
  const [plcViewMode, setPlcViewMode] = useState<'ladder' | 'realistic'>('ladder');
  const [showToolbox, setShowToolbox] = useState(false);
  const [showIoBoard, setShowIoBoard] = useState(false);
  const [showExamplePicker, setShowExamplePicker] = useState(false);
  const [pickerTab, setPickerTab] = useState<'examples' | 'saved'>('examples');
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // 1-step Undo / Redo snapshot history
  const [undoSnap, setUndoSnap] = useState<PlcSavedPayload | null>(null);
  const [redoSnap, setRedoSnap] = useState<PlcSavedPayload | null>(null);

  const plcSavedList = useMemo(() => {
    const src = savedProjects ?? loadSavedProjects();
    return src.filter((p) => p.section === 'plc');
  }, [savedProjects, showExamplePicker]);

  const pushUndoSnap = () => {
    setUndoSnap(clonePlcPayload({ inputs, rungs, exerciseId: activeExerciseId }));
    setRedoSnap(null);
  };

  const handleUndo = () => {
    if (!undoSnap) return;
    setRedoSnap(clonePlcPayload({ inputs, rungs, exerciseId: activeExerciseId }));
    setInputs(undoSnap.inputs);
    setRungs(undoSnap.rungs);
    setActiveExerciseId(undoSnap.exerciseId);
    setUndoSnap(null);
    notifyHint('تم التراجع خطوة واحدة');
  };

  const handleRedo = () => {
    if (!redoSnap) return;
    setUndoSnap(clonePlcPayload({ inputs, rungs, exerciseId: activeExerciseId }));
    setInputs(redoSnap.inputs);
    setRungs(redoSnap.rungs);
    setActiveExerciseId(redoSnap.exerciseId);
    setRedoSnap(null);
    notifyHint('تمت الإعادة خطوة واحدة');
  };

  useSubBackHandler(
    showResetConfirm || showExamplePicker || showToolbox || showIoBoard,
    () => {
      if (showResetConfirm) {
        setShowResetConfirm(false);
        return true;
      }
      if (showExamplePicker) {
        setShowExamplePicker(false);
        return true;
      }
      if (showToolbox) {
        setShowToolbox(false);
        return true;
      }
      if (showIoBoard) {
        setShowIoBoard(false);
        return true;
      }
      return false;
    }
  );

  // Brief icon-purpose helper toast
  const [iconHint, setIconHint] = useState<string | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const notifyHint = (msg: string) => {
    setIconHint(msg);
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setIconHint(null), 2000);
  };

  // Progressive Step-by-Step Guided Mode + Moral Rewards
  const [showGuidedPanel, setShowGuidedPanel] = useState<boolean>(() =>
    Boolean(courseLaunch?.open)
  );
  const [activeStageIdx, setActiveStageIdx] = useState(0);
  const [completedStageIds, setCompletedStageIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(PLC_AWARDS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [rewardModalStage, setRewardModalStage] = useState<PlcGuidedStage | null>(null);
  const celebratedThisRunRef = useRef<Record<string, boolean>>({});

  useEffect(() => {
    if (!courseLaunch) return;
    setShowGuidedPanel(courseLaunch.open);
    if (courseLaunch.open) {
      setActiveStageIdx(0);
    }
  }, [courseLaunch]);

  // Auto-open I/O Board when user runs simulation so switches/outputs are immediately usable
  useEffect(() => {
    if (isPlcRunning) {
      setShowIoBoard(true);
    }
  }, [isPlcRunning]);

  const [snapshot, setSnapshot] = useState<PlcSimulationSnapshot>(() =>
    createInitialPlcSnapshot(initialPlc.inputs, initialPlc.rungs, false)
  );

  useEffect(() => {
    try {
      localStorage.setItem(PLC_AWARDS_STORAGE_KEY, JSON.stringify(completedStageIds));
    } catch {
      // ignore
    }
  }, [completedStageIds]);

  useEffect(() => {
    if (externalSeed) {
      setInputs(externalSeed.inputs);
      setRungs(externalSeed.rungs);
      setActiveExerciseId(externalSeed.exerciseId);
      setSnapshot(createInitialPlcSnapshot(externalSeed.inputs, externalSeed.rungs, false));
    }
  }, [externalSeed]);

  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;
  const rungsRef = useRef(rungs);
  rungsRef.current = rungs;
  const releaseTimersRef = useRef<Record<string, number>>({});

  const didMountPlcSaveRef = useRef(false);
  useEffect(() => {
    const payload: PlcSavedPayload = { inputs, rungs, exerciseId: activeExerciseId };
    onStateSnapshot?.(payload);
    try {
      localStorage.setItem(PLC_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [inputs, rungs, activeExerciseId, onStateSnapshot]);

  useEffect(() => {
    if (!isPlcRunning) {
      setSnapshot(createInitialPlcSnapshot(inputsRef.current, rungsRef.current, false));
      return;
    }

    setSnapshot((prev) =>
      scanPlcCycle(prev, inputsRef.current, rungsRef.current, true, 0.1)
    );

    const timer = window.setInterval(() => {
      setSnapshot((prev) =>
        scanPlcCycle(prev, inputsRef.current, rungsRef.current, true, 0.1)
      );
    }, 100);

    return () => window.clearInterval(timer);
  }, [isPlcRunning]);

  useEffect(() => {
    if (!isPlcRunning) {
      setSnapshot(createInitialPlcSnapshot(inputs, rungs, false));
    }
  }, [inputs, rungs, isPlcRunning]);

  // Live Verification for Active Guided Stage -> Trigger Moral Reward!
  const activeStage = PLC_GUIDED_STAGES[activeStageIdx] ?? PLC_GUIDED_STAGES[0];
  useEffect(() => {
    if (!showGuidedPanel || !isPlcRunning || !activeStage) return;
    if (celebratedThisRunRef.current[activeStage.id]) return;

    if (activeStage.checkPassed(snapshot, rungs)) {
      celebratedThisRunRef.current[activeStage.id] = true;
      setCompletedStageIds((prev) =>
        prev.includes(activeStage.id) ? prev : [...prev, activeStage.id]
      );
      setRewardModalStage(activeStage);
    }
  }, [snapshot, rungs, showGuidedPanel, isPlcRunning, activeStage]);

  const loadGuidedStage = (idx: number) => {
    const st = PLC_GUIDED_STAGES[idx];
    if (!st) return;
    onStopPlc();
    const cloned = cloneGuidedStage(st);
    setInputs(cloned.inputs);
    setRungs(cloned.rungs);
    setActiveExerciseId(st.id);
    setActiveStageIdx(idx);
    celebratedThisRunRef.current[st.id] = false;
    setSnapshot(createInitialPlcSnapshot(cloned.inputs, cloned.rungs, false));
  };

  const loadExercise = (ex: PlcExercise) => {
    pushUndoSnap();
    onStopPlc();
    const cloned = clonePlcExercise(ex);
    setInputs(cloned.inputs);
    setRungs(cloned.rungs);
    setActiveExerciseId(ex.id);
    setSnapshot(createInitialPlcSnapshot(cloned.inputs, cloned.rungs, false));
    setShowExamplePicker(false);
  };

  const handleOpenSavedPlc = (proj: SavedProjectMeta) => {
    pushUndoSnap();
    onStopPlc();
    setShowExamplePicker(false);
    if (onSelectSavedProject) {
      onSelectSavedProject(proj);
      return;
    }
    const p = proj.payload as PlcSavedPayload | undefined;
    if (p && Array.isArray(p.rungs) && Array.isArray(p.inputs)) {
      setInputs(p.inputs);
      setRungs(p.rungs);
      setActiveExerciseId(p.exerciseId ?? null);
      setSnapshot(createInitialPlcSnapshot(p.inputs, p.rungs, false));
    }
  };

  const handleEmptyProgram = () => {
    pushUndoSnap();
    onStopPlc();
    const emptyRung: LadderRung = {
      id: `rung_${Date.now()}`,
      commentAr: 'سطر برمجي جديد',
      contacts: [null, null, null, null],
      branchContacts: [null, null],
      output: null,
    };
    const resetInputs = inputs.map((i) => ({ ...i, active: false }));
    setInputs(resetInputs);
    setRungs([emptyRung]);
    setActiveExerciseId(null);
    setShowResetConfirm(false);
    notifyHint('تصفير السلم: بدء برنامج PLC فارغ');
  };

  const handleNewBlankFile = () => {
    handleEmptyProgram();
    onStartNewProject?.();
  };

  const handlePlaceElement = (
    rungId: string,
    zone: 'main' | 'branch' | 'output',
    slotIndex: number,
    kind: LadderElementKind
  ) => {
    pushUndoSnap();
    const newCell = createLadderCell(kind);
    setRungs((prev) =>
      prev.map((r) => {
        if (r.id !== rungId) return r;
        if (zone === 'output') {
          return { ...r, output: newCell };
        }
        if (zone === 'branch') {
          const nextBranch = [...r.branchContacts];
          nextBranch[slotIndex] = newCell;
          return { ...r, branchContacts: nextBranch };
        }
        const nextMain = [...r.contacts];
        nextMain[slotIndex] = newCell;
        return { ...r, contacts: nextMain };
      })
    );
    setActiveTool(null);
  };

  const handleUpdateCell = (
    rungId: string,
    zone: 'main' | 'branch' | 'output',
    slotIndex: number,
    patch: Partial<LadderCell>
  ) => {
    pushUndoSnap();
    setRungs((prev) =>
      prev.map((r) => {
        if (r.id !== rungId) return r;
        if (zone === 'output' && r.output) {
          return { ...r, output: { ...r.output, ...patch } };
        }
        if (zone === 'branch') {
          const nextB = [...r.branchContacts];
          if (nextB[slotIndex]) nextB[slotIndex] = { ...nextB[slotIndex]!, ...patch };
          return { ...r, branchContacts: nextB };
        }
        const nextM = [...r.contacts];
        if (nextM[slotIndex]) nextM[slotIndex] = { ...nextM[slotIndex]!, ...patch };
        return { ...r, contacts: nextM };
      })
    );
  };

  const handleRemoveCell = (
    rungId: string,
    zone: 'main' | 'branch' | 'output',
    slotIndex: number
  ) => {
    pushUndoSnap();
    setRungs((prev) =>
      prev.map((r) => {
        if (r.id !== rungId) return r;
        if (zone === 'output') return { ...r, output: null };
        if (zone === 'branch') {
          const nextB = [...r.branchContacts];
          nextB[slotIndex] = null;
          return { ...r, branchContacts: nextB };
        }
        const nextM = [...r.contacts];
        nextM[slotIndex] = null;
        return { ...r, contacts: nextM };
      })
    );
  };

  const handleAddRung = () => {
    pushUndoSnap();
    setRungs((prev) => [
      ...prev,
      {
        id: `rung_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        commentAr: `سطر ${prev.length + 1}`,
        contacts: [null, null, null, null],
        branchContacts: [null, null],
        output: null,
      },
    ]);
    notifyHint('إضافة سطر برمجي جديد إلى مخطط السلم');
  };

  const handleDeleteRung = (rungId: string) => {
    pushUndoSnap();
    setRungs((prev) => prev.filter((r) => r.id !== rungId));
  };

  const handleUpdateRungComment = (rungId: string, commentAr: string) => {
    setRungs((prev) => prev.map((r) => (r.id === rungId ? { ...r, commentAr } : r)));
  };

  const handleInputPointerDown = (address: string) => {
    const target = inputs.find((i) => i.address === address);
    if (!target) return;

    if (target.mode === 'toggle') {
      const nextInputs = inputs.map((i) =>
        i.address === address ? { ...i, active: !i.active } : i
      );
      setInputs(nextInputs);
      if (isPlcRunning) {
        setSnapshot((prev) => scanPlcCycle(prev, nextInputs, rungs, true, 0));
      }
      return;
    }

    if (releaseTimersRef.current[address]) {
      window.clearTimeout(releaseTimersRef.current[address]);
      delete releaseTimersRef.current[address];
    }

    const nextInputs = inputs.map((i) =>
      i.address === address ? { ...i, active: true } : i
    );
    setInputs(nextInputs);
    if (isPlcRunning) {
      setSnapshot((prev) => scanPlcCycle(prev, nextInputs, rungs, true, 0));
    }
  };

  const handleInputPointerUp = (address: string) => {
    const target = inputs.find((i) => i.address === address);
    if (!target || target.mode === 'toggle') return;

    releaseTimersRef.current[address] = window.setTimeout(() => {
      setInputs((prev) =>
        prev.map((i) => (i.address === address ? { ...i, active: false } : i))
      );
    }, 200);
  };

  const handleToggleInputMode = (address: string) => {
    setInputs((prev) =>
      prev.map((i) =>
        i.address === address
          ? {
              ...i,
              mode: i.mode === 'toggle' ? 'momentary_no' : 'toggle',
              active: false,
            }
          : i
      )
    );
  };

  const activeExercise = useMemo(
    () => PLC_EXERCISES.find((e) => e.id === activeExerciseId) ?? null,
    [activeExerciseId]
  );

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100">
      {/* Compact Icon-Only PLC Toolbar (Maximizes Ladder Workspace) */}
      <div className="relative flex items-center justify-between gap-2 px-3 py-1.5 bg-white dark:bg-[#222831] border-b border-blue-200 dark:border-[#303947] shrink-0 z-30">
        <div className="flex items-center gap-1.5">
          {/* Highlighted Toolbox Toggle Icon */}
          <button
            type="button"
            onClick={() => {
              setShowToolbox((s) => !s);
              notifyHint('أدوات السلم: الملامسات والمؤقتات والعدادات والملفات');
            }}
            title="أدوات السلم"
            aria-label="أدوات السلم"
            className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
              showToolbox
                ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500'
            }`}
          >
            <Wrench className="w-4 h-4" />
          </button>

          {/* New Blank Program Icon */}
          <button
            type="button"
            onClick={handleNewBlankFile}
            title="ملف جديد"
            aria-label="ملف جديد"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500 cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
          </button>

          {/* Saved Files & Examples Picker Icon */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowExamplePicker((s) => !s);
                notifyHint('الملفات المحفوظة وأمثلة PLC الجاهزة');
              }}
              title="المحفوظات والأمثلة"
              aria-label="المحفوظات والأمثلة"
              className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                showExamplePicker
                  ? 'bg-blue-600 border-blue-500 text-white'
                  : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500'
              }`}
            >
              <FolderOpen className="w-4 h-4" />
            </button>

            {showExamplePicker && (
              <>
                <div
                  onClick={() => setShowExamplePicker(false)}
                  className="fixed inset-0 z-40"
                />
                <div className="absolute right-0 top-10 z-50 w-68 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-2.5 shadow-2xl space-y-2">
                  <div className="flex items-center justify-between gap-1 pb-1 border-b border-blue-200 dark:border-[#303947]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPickerTab('examples')}
                        className={`px-2 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                          pickerTab === 'examples'
                            ? 'bg-blue-600 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        الأمثلة
                      </button>
                      <button
                        type="button"
                        onClick={() => setPickerTab('saved')}
                        className={`px-2 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer ${
                          pickerTab === 'saved'
                            ? 'bg-blue-600 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        المحفوظة ({plcSavedList.length})
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowExamplePicker(false)}
                      className="p-0.5 text-slate-500 dark:text-slate-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {pickerTab === 'examples' ? (
                    <div className="max-h-52 overflow-y-auto space-y-1">
                      {PLC_EXERCISES.map((ex) => (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => loadExercise(ex)}
                          className={`w-full text-right px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            activeExerciseId === ex.id
                              ? 'bg-blue-600 text-white'
                              : 'bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-50 dark:hover:bg-[#2b3545] text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {ex.titleAr}
                        </button>
                      ))}
                    </div>
                  ) : plcSavedList.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                      لا توجد ملفات PLC محفوظة بعد
                    </div>
                  ) : (
                    <div className="max-h-52 overflow-y-auto space-y-1">
                      {plcSavedList.map((proj) => (
                        <div
                          key={proj.id}
                          className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/70 dark:border-[#303947]"
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenSavedPlc(proj)}
                            className="flex-1 min-w-0 text-right cursor-pointer"
                          >
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {proj.nameAr}
                            </div>
                          </button>
                          {onDeleteSavedProject && (
                            <button
                              type="button"
                              onClick={() => onDeleteSavedProject(proj)}
                              title="حذف"
                              className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Undo 1 step */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={!undoSnap}
            title="تراجع خطوة"
            aria-label="تراجع خطوة"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>

          {/* Redo 1 step */}
          <button
            type="button"
            onClick={handleRedo}
            disabled={!redoSnap}
            title="إعادة خطوة"
            aria-label="إعادة خطوة"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>

          {/* Add Rung Icon */}
          <button
            type="button"
            onClick={handleAddRung}
            title="إضافة سطر جديد"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          {/* Guided Learning Toggle Icon */}
          <button
            type="button"
            onClick={() => {
              setShowGuidedPanel((s) => !s);
              notifyHint('الدورة التعليمية التدريجية للـ PLC مع أوسمة الإنجاز');
            }}
            title="دورة التعلّم"
            className={`relative flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
              showGuidedPanel
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
          </button>

          {/* Reset/Empty Ladder Icon (with Confirmation Modal) */}
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            title="تصفير السلم بالكامل"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-600 dark:text-slate-300 hover:text-red-600 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        {/* Right Side: Realistic Hardware Wiring View Toggle Icon + I/O Board Icon */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setPlcViewMode((m) => {
                const next = m === 'ladder' ? 'realistic' : 'ladder';
                notifyHint(
                  next === 'realistic'
                    ? 'عرض الربط الواقعي لوحدة الـ PLC مع المفاتيح والأحمال'
                    : 'العودة إلى محرر السلم البرمجي (Ladder)'
                );
                return next;
              });
            }}
            title={plcViewMode === 'realistic' ? 'العودة للسلم البرمجي' : 'الربط الواقعي بالأجهزة'}
            aria-label={plcViewMode === 'realistic' ? 'العودة للسلم البرمجي' : 'الربط الواقعي بالأجهزة'}
            className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
              plcViewMode === 'realistic'
                ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500'
            }`}
          >
            {plcViewMode === 'realistic' ? (
              <Cpu className="w-4 h-4" />
            ) : (
              <Cable className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowIoBoard((s) => !s);
              notifyHint('لوحة المداخل والمخارج: مفاتيح التشغيل ومراقبة المخارج Q0–Q3');
            }}
            title="لوحة المداخل والمخارج"
            aria-label="لوحة المداخل والمخارج"
            className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
              showIoBoard
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500'
            }`}
          >
            <MonitorPlay className="w-4 h-4" />
          </button>
        </div>
      </div>

      {iconHint && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-lg">
          {iconHint}
        </div>
      )}

      {/* Compact Guided Step-by-Step Learning Banner */}
      {showGuidedPanel && (
        <div className="bg-[#f4f8ff] dark:bg-[#191f28] border-b border-blue-200 dark:border-[#303947] px-3 py-2 shrink-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1">
              {PLC_GUIDED_STAGES.map((st, idx) => {
                const isDone = completedStageIds.includes(st.id);
                const isActive = idx === activeStageIdx;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => loadGuidedStage(idx)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 border-blue-500 text-white shadow'
                        : isDone
                        ? 'bg-emerald-100 dark:bg-emerald-950/70 border-emerald-400 dark:border-emerald-700/70 text-emerald-900 dark:text-emerald-200'
                        : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <span className="font-mono-tech">{st.stageNumber}.</span>
                    )}
                    <span className="hidden sm:inline">{st.badgeLabelAr}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              {completedStageIds.length > 0 && (
                <span className="flex items-center gap-1 text-xs font-mono-tech font-extrabold text-amber-600 dark:text-amber-300">
                  <Trophy className="w-3.5 h-3.5" />
                  {completedStageIds.length}/{PLC_GUIDED_STAGES.length}
                </span>
              )}
              <button
                type="button"
                onClick={() => loadGuidedStage(activeStageIdx)}
                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
              >
                تحميل المرحلة
              </button>
              <button
                type="button"
                onClick={() => setShowGuidedPanel(false)}
                className="p-1 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="text-xs text-slate-700 dark:text-slate-200 flex flex-wrap items-center gap-x-4 gap-y-1">
            <strong className="text-blue-700 dark:text-blue-300">{activeStage.titleAr}:</strong>
            {activeStage.stepsAr.map((step, sIdx) => (
              <span key={sIdx}>
                {sIdx + 1}. {step}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Icon-Toggled Toolbox Drawer */}
        {showToolbox && (
          <div className="fixed inset-0 top-12 lg:static lg:inset-auto z-50 lg:z-auto w-full lg:w-72 shrink-0 h-full overflow-hidden flex flex-col bg-white dark:bg-[#222831]">
            <div className="flex items-center justify-between px-3 py-2 border-b border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] shrink-0">
              <span className="text-xs font-extrabold text-blue-700 dark:text-blue-300">
                أدوات السلم
              </span>
              <button
                type="button"
                onClick={() => setShowToolbox(false)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs font-bold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إخفاء</span>
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
              <PlcToolbox
                activeTool={activeTool}
                onSelectTool={(k) => {
                  setActiveTool(k);
                  if (k && window.innerWidth < 1024) setShowToolbox(false);
                }}
              />
            </div>
          </div>
        )}

        {/* Maximized Ladder Canvas OR Realistic Hardware Wiring View */}
        <main className="flex-1 min-w-0 h-full overflow-hidden">
          {plcViewMode === 'realistic' ? (
            <PlcRealisticWiringView
              inputs={inputs}
              snapshot={snapshot}
              onInputPointerDown={handleInputPointerDown}
              onInputPointerUp={handleInputPointerUp}
              onToggleInputMode={handleToggleInputMode}
            />
          ) : (
            <PlcLadderEditor
              rungs={rungs}
              snapshot={snapshot}
              activeTool={activeTool}
              onPlaceElement={handlePlaceElement}
              onUpdateCell={handleUpdateCell}
              onRemoveCell={handleRemoveCell}
              onAddRung={handleAddRung}
              onDeleteRung={handleDeleteRung}
              onUpdateRungComment={handleUpdateRungComment}
            />
          )}
        </main>

        {/* Icon-Toggled I/O Board Drawer */}
        {showIoBoard && (
          <div className="fixed inset-0 top-12 lg:static lg:inset-auto z-50 lg:z-auto w-full lg:w-80 xl:w-88 shrink-0 h-full overflow-hidden flex flex-col bg-white dark:bg-[#222831]">
            <div className="flex items-center justify-between px-3 py-2 border-b border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] shrink-0">
              <span className="text-xs font-extrabold text-blue-700 dark:text-blue-300">
                لوحة المداخل والمخارج
              </span>
              <button
                type="button"
                onClick={() => setShowIoBoard(false)}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs font-bold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إخفاء</span>
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
              <PlcIoBoard
                inputs={inputs}
                snapshot={snapshot}
                activeExercise={activeExercise}
                onInputPointerDown={handleInputPointerDown}
                onInputPointerUp={handleInputPointerUp}
                onToggleInputMode={handleToggleInputMode}
              />
            </div>
          </div>
        )}
      </div>

      {/* Compact Celebratory Moral Reward Modal on Passing a Guided Stage */}
      {rewardModalStage && (
        <div
          onClick={() => setRewardModalStage(null)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white dark:bg-[#222831] border-2 border-blue-500 rounded-2xl p-5 text-center space-y-3 shadow-2xl"
          >
            <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-500/20 border border-amber-400 flex items-center justify-center mx-auto">
              <Award className="w-7 h-7 text-amber-600 dark:text-amber-400" />
            </div>

            <div className="flex items-center justify-center gap-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star key={s} className="w-4 h-4 text-amber-400 fill-amber-400" />
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-center gap-1 text-xs font-extrabold text-blue-600 dark:text-blue-400">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>مبارك! اجتزت {rewardModalStage.titleAr}</span>
              </div>
              <h3 className="text-base font-extrabold text-amber-700 dark:text-amber-300">
                {rewardModalStage.rewardTitleAr}
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                {rewardModalStage.rewardMessageAr}
              </p>
            </div>

            <div className="flex gap-2 pt-1">
              {rewardModalStage.stageNumber < PLC_GUIDED_STAGES.length ? (
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = rewardModalStage.stageNumber;
                    setRewardModalStage(null);
                    loadGuidedStage(nextIdx);
                  }}
                  className="flex-1 flex items-center justify-center gap-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  <span>المرحلة التالية</span>
                  <ChevronLeft className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setRewardModalStage(null)}
                  className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  أتممت جميع المراحل!
                </button>
              )}
              <button
                type="button"
                onClick={() => setRewardModalStage(null)}
                className="py-2 px-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                متابعة
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Clear All / Reset Confirmation Modal */}
      {showResetConfirm && (
        <div
          onClick={() => setShowResetConfirm(false)}
          className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 shadow-2xl space-y-3 text-right"
          >
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              تصفير سلم الـ PLC بالكامل؟
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              سيتم مسح جميع الأسطر والملامسات وإعادة تصفير المداخل. يمكنك التراجع خطوة واحدة بعدها.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-3.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleEmptyProgram}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
              >
                تأكيد التصفير
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
