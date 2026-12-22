import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FilePlus2, FolderOpen, Trash2, X } from 'lucide-react';
import { DEFAULT_SOLAR_ASSUMPTIONS, SOLAR_TEMPLATES } from '../data/solarPresets';
import {
  SolarAssumptions,
  SolarBuilderNode,
  SolarBuilderWire,
  SolarLoadItem,
  SolarWorkspaceMode,
} from '../types/solar';
import { loadSavedProjects, SavedProjectMeta } from '../utils/projectStore';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { SolarBuilderCanvas } from './SolarBuilderCanvas';
import { SolarWeatherMode } from './SolarDiagramSvg';
import { SolarLoadCalculatorPanel } from './SolarLoadCalculatorPanel';

const SOLAR_STORAGE_KEY = 'electrician_workshop_solar_v1';

export interface SolarSavedPayload {
  loads: SolarLoadItem[];
  assumptions: SolarAssumptions;
  solarMode?: SolarWorkspaceMode;
  builderNodes?: SolarBuilderNode[];
  builderWires?: SolarBuilderWire[];
}

interface SolarWorkspaceProps {
  isSolarRunning: boolean;
  externalSeed?: SolarSavedPayload | null;
  savedProjects?: SavedProjectMeta[];
  favoriteProjectIds?: string[];
  onToggleFavoriteProject?: (id: string) => void;
  onSelectSavedProject?: (proj: SavedProjectMeta) => void;
  onDeleteSavedProject?: (proj: SavedProjectMeta) => void;
  onStartNewProject?: () => void;
  onStateSnapshot?: (payload: SolarSavedPayload) => void;
}

export const SolarWorkspace: React.FC<SolarWorkspaceProps> = ({
  isSolarRunning,
  externalSeed,
  savedProjects,
  onSelectSavedProject,
  onDeleteSavedProject,
  onStartNewProject,
  onStateSnapshot,
}) => {
  const initial = useMemo<SolarSavedPayload>(() => {
    if (externalSeed) return externalSeed;
    try {
      const saved = localStorage.getItem(SOLAR_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed) {
          return {
            loads: Array.isArray(parsed.loads) ? (parsed.loads as SolarLoadItem[]) : [],
            assumptions: parsed.assumptions
              ? ({ ...DEFAULT_SOLAR_ASSUMPTIONS, ...parsed.assumptions } as SolarAssumptions)
              : { ...DEFAULT_SOLAR_ASSUMPTIONS },
            solarMode: parsed.solarMode === 'auto' ? 'auto' : 'builder',
            builderNodes: Array.isArray(parsed.builderNodes) ? parsed.builderNodes : [],
            builderWires: Array.isArray(parsed.builderWires) ? parsed.builderWires : [],
          };
        }
      }
    } catch {
      // Ignore storage error
    }
    return {
      loads: SOLAR_TEMPLATES[1].loads.map((x) => ({ ...x })),
      assumptions: { ...DEFAULT_SOLAR_ASSUMPTIONS },
      solarMode: 'builder',
      builderNodes: [],
      builderWires: [],
    };
  }, [externalSeed]);

  const [solarMode, setSolarMode] = useState<SolarWorkspaceMode>(initial.solarMode ?? 'builder');
  const [loads, setLoads] = useState<SolarLoadItem[]>(
    initial.loads.length > 0 ? initial.loads : SOLAR_TEMPLATES[1].loads.map((x) => ({ ...x }))
  );
  const [assumptions, setAssumptions] = useState<SolarAssumptions>(initial.assumptions);
  const [builderNodes, setBuilderNodes] = useState<SolarBuilderNode[]>(initial.builderNodes ?? []);
  const [builderWires, setBuilderWires] = useState<SolarBuilderWire[]>(initial.builderWires ?? []);
  const [weather, setWeather] = useState<SolarWeatherMode>('sunny');
  const [showOpenPicker, setShowOpenPicker] = useState(false);
  const [solarToast, setSolarToast] = useState<string | null>(null);

  const showSolarToast = (msg: string) => {
    setSolarToast(msg);
    window.setTimeout(() => setSolarToast((curr) => (curr === msg ? null : curr)), 2200);
  };

  const [confirmAction, setConfirmAction] = useState<
    | { type: 'new' }
    | { type: 'open'; project: SavedProjectMeta }
    | null
  >(null);

  const solarSavedList = useMemo(() => {
    const src = savedProjects ?? loadSavedProjects();
    return src.filter((p) => p.section === 'solar');
  }, [savedProjects, showOpenPicker]);

  useSubBackHandler(showOpenPicker || Boolean(confirmAction), () => {
    if (confirmAction) {
      setConfirmAction(null);
      return true;
    }
    if (showOpenPicker) {
      setShowOpenPicker(false);
      return true;
    }
    return false;
  });

  useEffect(() => {
    if (externalSeed) {
      setBuilderNodes(externalSeed.builderNodes ?? []);
      setBuilderWires(externalSeed.builderWires ?? []);
      if (Array.isArray(externalSeed.loads) && externalSeed.loads.length > 0) {
        setLoads(externalSeed.loads);
      }
      if (externalSeed.assumptions) {
        setAssumptions({ ...DEFAULT_SOLAR_ASSUMPTIONS, ...externalSeed.assumptions });
      }
      if (externalSeed.solarMode) {
        setSolarMode(externalSeed.solarMode);
      }
    }
  }, [externalSeed]);

  const didMountSolarSaveRef = useRef(false);
  useEffect(() => {
    const payload: SolarSavedPayload = {
      loads,
      assumptions,
      solarMode,
      builderNodes,
      builderWires,
    };
    onStateSnapshot?.(payload);
    try {
      localStorage.setItem(SOLAR_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage error
    }
  }, [builderNodes, builderWires, loads, assumptions, solarMode, onStateSnapshot]);

  const executeNewFile = () => {
    setBuilderNodes([]);
    setBuilderWires([]);
    setShowOpenPicker(false);
    setConfirmAction(null);
    onStartNewProject?.();
  };

  const executeOpenSaved = (proj: SavedProjectMeta) => {
    setShowOpenPicker(false);
    setConfirmAction(null);
    if (onSelectSavedProject) {
      onSelectSavedProject(proj);
      return;
    }
    const p = proj.payload as SolarSavedPayload | undefined;
    if (p) {
      setBuilderNodes(p.builderNodes ?? []);
      setBuilderWires(p.builderWires ?? []);
    }
  };

  const handleNewFileClick = () => {
    if (builderNodes.length > 0 || builderWires.length > 0) {
      setConfirmAction({ type: 'new' });
      return;
    }
    executeNewFile();
  };

  const handleOpenSavedClick = (proj: SavedProjectMeta) => {
    if (builderNodes.length > 0 || builderWires.length > 0) {
      setShowOpenPicker(false);
      setConfirmAction({ type: 'open', project: proj });
      return;
    }
    executeOpenSaved(proj);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100">
      {solarMode === 'auto' ? (
        <SolarLoadCalculatorPanel
          loads={loads}
          assumptions={assumptions}
          onChangeLoads={setLoads}
          onChangeAssumptions={setAssumptions}
          onNotify={showSolarToast}
        />
      ) : (
        <>
          {/* Compact Icon Toolbar: New File + Open Saved File + Live Element/Wire Summary */}
          <div className="relative flex items-center justify-between gap-2 px-3 py-1.5 bg-[#f4f8ff] dark:bg-[#1e242d] border-b border-blue-200 dark:border-[#303947] shrink-0 z-30">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleNewFileClick}
                title="فتح ملف جديد"
                aria-label="فتح ملف جديد"
                className="flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500 cursor-pointer"
              >
                <FilePlus2 className="w-4 h-4" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowOpenPicker((s) => !s)}
                  title="فتح ملف سابق"
                  aria-label="فتح ملف سابق"
                  className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                    showOpenPicker
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 hover:border-blue-500'
                  }`}
                >
                  <FolderOpen className="w-4 h-4" />
                </button>

                {showOpenPicker && (
                  <>
                    <div
                      onClick={() => setShowOpenPicker(false)}
                      className="fixed inset-0 z-40"
                    />
                    <div className="absolute right-0 top-10 z-50 w-64 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-2.5 shadow-2xl space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-extrabold text-slate-900 dark:text-white pb-1 border-b border-blue-100 dark:border-[#303947]">
                        <span>المشاريع الشمسية المحفوظة</span>
                        <button
                          type="button"
                          onClick={() => setShowOpenPicker(false)}
                          className="p-0.5 text-slate-500 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {solarSavedList.length === 0 ? (
                        <div className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                          لا توجد ملفات محفوظة بعد
                        </div>
                      ) : (
                        <div className="max-h-56 overflow-y-auto space-y-1.5">
                          {solarSavedList.map((proj) => (
                            <div
                              key={proj.id}
                              className="flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947]"
                            >
                              <button
                                type="button"
                                onClick={() => handleOpenSavedClick(proj)}
                                className="flex-1 min-w-0 text-right cursor-pointer"
                              >
                                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                  {proj.nameAr}
                                </div>
                                {proj.customerName && (
                                  <div className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 truncate">
                                    {proj.customerName}
                                  </div>
                                )}
                              </button>
                              {onDeleteSavedProject && (
                                <button
                                  type="button"
                                  onClick={() => onDeleteSavedProject(proj)}
                                  title="حذف الملف"
                                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0 cursor-pointer"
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
            </div>

            <div className="flex items-center gap-2 text-[11px] sm:text-xs font-mono-tech font-bold text-blue-700 dark:text-blue-300 truncate">
              <span>{builderNodes.length} عنصر</span>
              <span className="text-slate-400">·</span>
              <span>{builderWires.length} سلك</span>
            </div>

            <div className="w-8 shrink-0" />
          </div>

          {/* Main Interactive Fullscreen Solar Canvas */}
          <div className="relative flex flex-1 min-h-0 overflow-hidden">
            <main className="flex flex-1 flex-col min-w-0 h-full bg-[#eef5ff] dark:bg-[#181c22] overflow-hidden">
              <SolarBuilderCanvas
                nodes={builderNodes}
                wires={builderWires}
                weather={weather}
                isRunning={isSolarRunning}
                onChangeWeather={setWeather}
                onChangeNodes={setBuilderNodes}
                onChangeWires={setBuilderWires}
              />
            </main>
          </div>
        </>
      )}

      {solarToast && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-2xl bg-slate-900 text-white text-xs font-bold shadow-2xl">
          {solarToast}
        </div>
      )}

      {/* Confirmation Modal for New File / Open Saved File */}
      {confirmAction && (
        <div
          onClick={() => setConfirmAction(null)}
          className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 shadow-2xl space-y-3 text-right"
          >
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {confirmAction.type === 'new'
                ? 'فتح مشروع شمسي جديد؟'
                : 'فتح المشروع المحفوظ؟'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {confirmAction.type === 'new'
                ? 'سيتم تفريغ اللوحة الحالية لبدء مخطط جديد. تأكد من حفظ عملك الحالي إن كنت تحتاجه.'
                : `سيتم استبدال اللوحة الحالية بالمشروع "${confirmAction.project.nameAr}". هل تريد المتابعة؟`}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction.type === 'new') {
                    executeNewFile();
                  } else {
                    executeOpenSaved(confirmAction.project);
                  }
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                تأكيد
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
