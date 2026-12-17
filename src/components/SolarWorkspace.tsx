import React, { useEffect, useMemo, useState } from 'react';
import { FilePlus2, FolderOpen, X } from 'lucide-react';
import { DEFAULT_SOLAR_ASSUMPTIONS } from '../data/solarPresets';
import {
  SolarAssumptions,
  SolarBuilderNode,
  SolarBuilderWire,
  SolarLoadItem,
  SolarWorkspaceMode,
} from '../types/solar';
import { loadSavedProjects, SavedProjectMeta } from '../utils/projectStore';
import { SolarBuilderCanvas } from './SolarBuilderCanvas';
import { SolarWeatherMode } from './SolarDiagramSvg';
import { SwipeableSavedProjectCard } from './SwipeableSavedProjectCard';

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
  favoriteProjectIds = [],
  onToggleFavoriteProject,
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
            solarMode: 'builder',
            builderNodes: Array.isArray(parsed.builderNodes) ? parsed.builderNodes : [],
            builderWires: Array.isArray(parsed.builderWires) ? parsed.builderWires : [],
          };
        }
      }
    } catch {
      // Ignore storage error
    }
    return {
      loads: [],
      assumptions: { ...DEFAULT_SOLAR_ASSUMPTIONS },
      solarMode: 'builder',
      builderNodes: [],
      builderWires: [],
    };
  }, [externalSeed]);

  const [builderNodes, setBuilderNodes] = useState<SolarBuilderNode[]>(initial.builderNodes ?? []);
  const [builderWires, setBuilderWires] = useState<SolarBuilderWire[]>(initial.builderWires ?? []);
  const [weather, setWeather] = useState<SolarWeatherMode>('sunny');
  const [showOpenPicker, setShowOpenPicker] = useState(false);

  const solarSavedList = useMemo(() => {
    const src = savedProjects ?? loadSavedProjects();
    return src.filter((p) => p.section === 'solar');
  }, [savedProjects, showOpenPicker]);

  useEffect(() => {
    if (externalSeed) {
      setBuilderNodes(externalSeed.builderNodes ?? []);
      setBuilderWires(externalSeed.builderWires ?? []);
    }
  }, [externalSeed]);

  useEffect(() => {
    const payload: SolarSavedPayload = {
      loads: initial.loads,
      assumptions: initial.assumptions,
      solarMode: 'builder',
      builderNodes,
      builderWires,
    };
    onStateSnapshot?.(payload);
    try {
      localStorage.setItem(SOLAR_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage error
    }
  }, [builderNodes, builderWires, initial.loads, initial.assumptions, onStateSnapshot]);

  const handleNewFile = () => {
    setBuilderNodes([]);
    setBuilderWires([]);
    setShowOpenPicker(false);
    onStartNewProject?.();
  };

  const handleOpenSaved = (proj: SavedProjectMeta) => {
    setShowOpenPicker(false);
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

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100">
      {/* Compact Icon Toolbar: New File + Open Saved File + Live Element/Wire Summary */}
      <div className="relative flex items-center justify-between gap-2 px-3 py-1.5 bg-[#f4f8ff] dark:bg-[#1e242d] border-b border-blue-200 dark:border-[#303947] shrink-0 z-30">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleNewFile}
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
                      <SwipeableSavedProjectCard
                        key={proj.id}
                        project={proj}
                        compact
                        isFavorite={favoriteProjectIds.includes(proj.id)}
                        onOpen={handleOpenSaved}
                        onToggleFavorite={(id) => onToggleFavoriteProject?.(id)}
                        onDelete={(p) => onDeleteSavedProject?.(p)}
                      />
                    ))}
                  </div>
                )}
              </div>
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
    </div>
  );
};
