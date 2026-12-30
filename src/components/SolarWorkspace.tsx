import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_SOLAR_ASSUMPTIONS, SOLAR_TEMPLATES } from '../data/solarPresets';
import {
  SolarAssumptions,
  SolarBuilderNode,
  SolarBuilderWire,
  SolarLoadItem,
  SolarWorkspaceMode,
} from '../types/solar';
import { SavedProjectMeta } from '../utils/projectStore';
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
  const [solarToast, setSolarToast] = useState<string | null>(null);

  const showSolarToast = (msg: string) => {
    setSolarToast(msg);
    window.setTimeout(() => setSolarToast((curr) => (curr === msg ? null : curr)), 2200);
  };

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

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#000000] text-slate-900 dark:text-slate-100">
      {solarMode === 'auto' ? (
        <SolarLoadCalculatorPanel
          loads={loads}
          assumptions={assumptions}
          onChangeLoads={setLoads}
          onChangeAssumptions={setAssumptions}
          onNotify={showSolarToast}
        />
      ) : (
        <div className="relative flex flex-1 min-h-0 overflow-hidden">
          <main className="flex flex-1 flex-col min-w-0 h-full bg-[#eef5ff] dark:bg-[#000000] overflow-hidden">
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
      )}

      {solarToast && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-2xl bg-slate-900 text-white text-xs font-bold shadow-2xl">
          {solarToast}
        </div>
      )}
    </div>
  );
};
