import React from 'react';
import { AlertTriangle, CheckCircle2, Scale, Snowflake, Sun } from 'lucide-react';
import {
  LoadSeason,
  PhaseBalanceResult,
  PhaseId,
  formatWattsAr,
} from '../engine/phaseBalancer';

export type PhaseSeasonFilter = 'all' | 'summer' | 'winter';

interface PhaseBalancerPanelProps {
  result: PhaseBalanceResult;
  seasonFilter?: PhaseSeasonFilter;
  onSeasonFilterChange?: (season: PhaseSeasonFilter) => void;
  summerKw?: number;
  winterKw?: number;
}

const PHASE_STYLES: Record<
  PhaseId,
  {
    badgeBg: string;
    border: string;
    barBg: string;
    tintBg: string;
    textAccent: string;
  }
> = {
  R: {
    badgeBg: 'bg-rose-600 text-white',
    border: 'border-rose-200 dark:border-rose-900/60',
    barBg: 'bg-rose-500',
    tintBg: 'bg-rose-50/70 dark:bg-rose-950/25',
    textAccent: 'text-rose-700 dark:text-rose-300',
  },
  S: {
    badgeBg: 'bg-amber-500 text-slate-950',
    border: 'border-amber-200 dark:border-amber-900/60',
    barBg: 'bg-amber-500',
    tintBg: 'bg-amber-50/70 dark:bg-amber-950/25',
    textAccent: 'text-amber-700 dark:text-amber-300',
  },
  T: {
    badgeBg: 'bg-blue-600 text-white',
    border: 'border-blue-200 dark:border-blue-900/60',
    barBg: 'bg-blue-500',
    tintBg: 'bg-blue-50/70 dark:bg-blue-950/25',
    textAccent: 'text-blue-700 dark:text-blue-300',
  },
};

const SEASON_BADGE_MAP: Record<LoadSeason, { label: string; cls: string }> = {
  summer: {
    label: 'صيفي',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  winter: {
    label: 'شتوي',
    cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  },
  both: {
    label: 'دائم',
    cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  },
};

export const PhaseBalancerPanel: React.FC<PhaseBalancerPanelProps> = ({
  result,
  seasonFilter = 'all',
  onSeasonFilterChange,
  summerKw,
  winterKw,
}) => {
  const innerBoxBase =
    'rounded-xl bg-[#eef5ff] dark:bg-[#0c0c0f] border border-blue-200/70 dark:border-[#2a3340]';

  const statusClasses =
    result.status === 'excellent'
      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
      : result.status === 'good'
      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-200'
      : result.status === 'fair'
      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200'
      : result.status === 'high'
      ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
      : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-600 dark:text-slate-300';

  const statusIcon =
    result.status === 'excellent' || result.status === 'good' ? (
      <CheckCircle2 className="w-4 h-4 shrink-0" />
    ) : result.status === 'fair' || result.status === 'high' ? (
      <AlertTriangle className="w-4 h-4 shrink-0" />
    ) : (
      <Scale className="w-4 h-4 shrink-0" />
    );

  return (
    <div className="pt-2 border-t border-blue-200/80 dark:border-[#26262b] space-y-3.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <div>
            <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
              توزيع الأحمال 3 Phase (R · S · T)
            </h3>
            <p className="text-[10px] font-mono-tech font-semibold text-slate-500 dark:text-slate-400">
              L-N {result.phaseVoltageV}V · cos φ = {result.cosPhi} · {result.totalUnitsCount} قطعة
            </p>
          </div>
        </div>
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-extrabold ${statusClasses}`}
        >
          {statusIcon}
          <span>{result.statusLabelAr}</span>
        </div>
      </div>

      {onSeasonFilterChange && (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/70 dark:border-[#26262b]">
            <button
              type="button"
              onClick={() => onSeasonFilterChange('all')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                seasonFilter === 'all'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <span>كل الأحمال</span>
            </button>
            <button
              type="button"
              onClick={() => onSeasonFilterChange('summer')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                seasonFilter === 'summer'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Sun className="w-3.5 h-3.5 shrink-0" />
              <span>الصيف</span>
            </button>
            <button
              type="button"
              onClick={() => onSeasonFilterChange('winter')}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors ${
                seasonFilter === 'winter'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Snowflake className="w-3.5 h-3.5 shrink-0" />
              <span>الشتاء</span>
            </button>
          </div>
          {(typeof summerKw === 'number' || typeof winterKw === 'number') && (
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60">
                <span className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                  <Sun className="w-3.5 h-3.5" />
                  <span>ذروة الصيف</span>
                </span>
                <span className="font-mono-tech font-extrabold text-amber-900 dark:text-amber-200" dir="ltr">
                  {(summerKw ?? 0).toFixed(2)} kW
                </span>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-sky-50/80 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/60">
                <span className="font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1">
                  <Snowflake className="w-3.5 h-3.5" />
                  <span>ذروة الشتاء</span>
                </span>
                <span className="font-mono-tech font-extrabold text-sky-900 dark:text-sky-200" dir="ltr">
                  {(winterKw ?? 0).toFixed(2)} kW
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Key Balance Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className={`p-2.5 ${innerBoxBase}`}>
          <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
            نسبة عدم التوازن
          </div>
          <div
            className={`font-mono-tech text-base font-extrabold ${
              result.status === 'high'
                ? 'text-rose-600 dark:text-rose-400'
                : result.status === 'fair'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {result.imbalancePct.toFixed(1)}%
          </div>
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            المعدل: {formatWattsAr(result.avgPhaseWatts)}
          </div>
        </div>

        <div className={`p-2.5 ${innerBoxBase}`}>
          <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
            الفرق (أعلى - أخف)
          </div>
          <div className="font-mono-tech text-base font-extrabold text-amber-600 dark:text-amber-400">
            {formatWattsAr(result.diffWatts)}
          </div>
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            {result.totalWatts > 0 ? `أعلى: ${result.maxPhase} · أخف: ${result.minPhase}` : '—'}
          </div>
        </div>

        <div className={`p-2.5 ${innerBoxBase}`}>
          <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
            تيار البارد التقريبي
          </div>
          <div className="font-mono-tech text-base font-extrabold text-blue-600 dark:text-blue-400">
            {result.neutralApproxA.toFixed(1)} A
          </div>
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            يقل كلما زاد التوازن
          </div>
        </div>

        <div className={`p-2.5 ${innerBoxBase}`}>
          <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
            إجمالي الأحمال الموزّعة
          </div>
          <div className="font-mono-tech text-base font-extrabold text-slate-900 dark:text-white">
            {result.totalKw.toFixed(2)} kW
          </div>
          <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            {Math.round(result.totalWatts).toLocaleString('en-US')} W
          </div>
        </div>
      </div>

      {/* Phase R, S, T Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {result.orderedPhases.map((ph) => {
          const st = PHASE_STYLES[ph.phase];
          return (
            <div
              key={ph.phase}
              className={`rounded-2xl border p-3 space-y-2.5 ${st.border} ${st.tintBg}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-7 h-7 rounded-lg font-mono-tech text-sm font-black flex items-center justify-center shadow-xs ${st.badgeBg}`}
                  >
                    {ph.phase}
                  </span>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-tight">
                      طور {ph.phase}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {ph.units.length} قطعة · {ph.sharePct.toFixed(1)}%
                    </div>
                  </div>
                </div>
                <div className="text-left">
                  <div className={`font-mono-tech text-sm font-extrabold ${st.textAccent}`}>
                    {ph.currentA.toFixed(1)} A
                  </div>
                  <div className="font-mono-tech text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {formatWattsAr(ph.totalWatts)}
                  </div>
                </div>
              </div>

              <div className="h-2.5 w-full rounded-full bg-white/80 dark:bg-[#0c0c0f] overflow-hidden border border-slate-200/70 dark:border-slate-700/60">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${st.barBg}`}
                  style={{ width: `${Math.max(ph.totalWatts > 0 ? 4 : 0, ph.barPct)}%` }}
                />
              </div>

              {ph.grouped.length === 0 ? (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 text-center py-2">
                  فارغ حالياً
                </div>
              ) : (
                <div className="space-y-1">
                  {ph.grouped.map((g) => (
                    <div
                      key={g.sourceId}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white/80 dark:bg-[#121215]/90 border border-slate-200/70 dark:border-[#26262b] text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                          {g.name}
                          {g.count > 1 && (
                            <span className="text-slate-500 dark:text-slate-400 font-mono-tech mr-1">
                              ×{g.count}
                            </span>
                          )}
                        </span>
                        {g.season && g.season !== 'both' && (
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${SEASON_BADGE_MAP[g.season].cls}`}>
                            {SEASON_BADGE_MAP[g.season].label}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-tech font-bold text-slate-700 dark:text-slate-300 shrink-0">
                        {Math.round(g.totalWatts).toLocaleString('en-US')}W
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 leading-relaxed">
        نفس الأحمال الفوك تتوزع تلقائياً: يفصل كل جهاز حسب العدد، ويرتبها من الأكبر للأصغر على أخف طور (R ثم S ثم T).
      </p>
    </div>
  );
};
