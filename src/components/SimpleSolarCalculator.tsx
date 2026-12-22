import React, { useEffect, useState } from 'react';
import { DEFAULT_SOLAR_ASSUMPTIONS, SOLAR_TEMPLATES } from '../data/solarPresets';
import { SolarAssumptions, SolarLoadItem } from '../types/solar';
import { SolarLoadCalculatorPanel } from './SolarLoadCalculatorPanel';

const SIMPLE_SOLAR_KEY = 'electrician_simple_solar_v2';

export const SimpleSolarCalculator: React.FC = () => {
  const [loads, setLoads] = useState<SolarLoadItem[]>(() => {
    try {
      const raw = localStorage.getItem(SIMPLE_SOLAR_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.loads)) return parsed.loads as SolarLoadItem[];
      }
    } catch {
      // ignore
    }
    return SOLAR_TEMPLATES[1].loads.map((x) => ({ ...x }));
  });

  const [assumptions, setAssumptions] = useState<SolarAssumptions>(() => {
    try {
      const raw = localStorage.getItem(SIMPLE_SOLAR_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.assumptions) {
          return { ...DEFAULT_SOLAR_ASSUMPTIONS, ...parsed.assumptions };
        }
      }
    } catch {
      // ignore
    }
    return { ...DEFAULT_SOLAR_ASSUMPTIONS };
  });

  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SIMPLE_SOLAR_KEY, JSON.stringify({ loads, assumptions }));
    } catch {
      // ignore
    }
  }, [loads, assumptions]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2200);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100">
      <SolarLoadCalculatorPanel
        loads={loads}
        assumptions={assumptions}
        onChangeLoads={setLoads}
        onChangeAssumptions={setAssumptions}
        onNotify={showToast}
      />
      {toast && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-2xl bg-slate-900 text-white text-xs font-bold shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
};
