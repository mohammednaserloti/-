import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  ChevronDown,
  ChevronUp,
  Cpu,
  Download,
  Info,
  Minus,
  Moon,
  Plus,
  Share2,
  Sigma,
  SlidersHorizontal,
  Sun,
  Trash2,
  UserCheck,
  Zap,
} from 'lucide-react';
import {
  SOLAR_APPLIANCE_PRESETS,
  SOLAR_TEMPLATES,
} from '../data/solarPresets';
import { calculateSolarSystem, resolveLoadHours } from '../engine/solarCalc';
import { SolarAssumptions, SolarLoadItem } from '../types/solar';
import { exportReportRowsToPdf, shareReportRowsPdf } from '../utils/exportHelpers';
import { loadAllSavedCustomerNames, normalizeCustomerKey } from '../utils/projectStore';
import { AppSelect } from './AppSelect';

interface SolarLoadCalculatorPanelProps {
  loads: SolarLoadItem[];
  assumptions: SolarAssumptions;
  onChangeLoads: (next: SolarLoadItem[]) => void;
  onChangeAssumptions: (next: SolarAssumptions) => void;
  onNotify?: (msg: string) => void;
}

const SURGE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: '1× عادي' },
  { value: 1.5, label: '1.5× مروحة/إنفرتر' },
  { value: 2, label: '2× غسالة' },
  { value: 3, label: '3× ثلاجة/ماطور' },
  { value: 4, label: '4× كمبرسر كبير' },
];

const PANEL_WATT_OPTIONS = [450, 550, 600, 650];

export const SolarLoadCalculatorPanel: React.FC<SolarLoadCalculatorPanelProps> = ({
  loads,
  assumptions,
  onChangeLoads,
  onChangeAssumptions,
  onNotify,
}) => {
  const [newName, setNewName] = useState('');
  const [newPower, setNewPower] = useState<number>(150);
  const [newUnit, setNewUnit] = useState<'W' | 'A'>('W');
  const [newQty, setNewQty] = useState<number>(1);
  const [newDayH, setNewDayH] = useState<number>(4);
  const [newNightH, setNewNightH] = useState<number>(4);
  const [newSurge, setNewSurge] = useState<number>(1);
  const [showSettings, setShowSettings] = useState(false);
  const [showFormulas, setShowFormulas] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const savedClients = useMemo(() => loadAllSavedCustomerNames(), []);
  const selectedClient = assumptions.clientName?.trim() || '';

  const result = useMemo(
    () => calculateSolarSystem(loads, assumptions),
    [loads, assumptions]
  );

  const daySharePct =
    result.dailyEnergyWh > 0 ? (result.dayEnergyWh / result.dailyEnergyWh) * 100 : 0;
  const nightSharePct =
    result.dailyEnergyWh > 0 ? (result.nightEnergyWh / result.dailyEnergyWh) * 100 : 0;

  const cardBase =
    'rounded-2xl bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] shadow-sm';
  const innerBoxBase =
    'rounded-xl bg-[#eef5ff] dark:bg-[#191f28] border border-blue-200/70 dark:border-[#2a3340]';

  const handleAddLoad = (
    nameAr: string,
    watts: number,
    qty: number,
    dayHours: number,
    nightHours: number,
    surgeMultiplier: number
  ) => {
    const cleanName = nameAr.trim() || 'جهاز منزلي';
    const safeW = Math.max(1, Math.round(watts));
    const safeQ = Math.max(1, Math.min(100, Math.round(qty)));
    const safeDay = Math.max(0, Math.min(14, Number(dayHours) || 0));
    const safeNight = Math.max(0, Math.min(14, Number(nightHours) || 0));
    const item: SolarLoadItem = {
      id: `sol_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nameAr: cleanName,
      watts: safeW,
      quantity: safeQ,
      hoursPerDay: Number((safeDay + safeNight).toFixed(1)),
      dayHours: safeDay,
      nightHours: safeNight,
      surgeMultiplier: Math.max(1, surgeMultiplier),
    };
    onChangeLoads([item, ...loads]);
    onNotify?.(`انضاف «${cleanName}» وتحدّثت الحسابات`);
  };

  const handleUpdateLoad = (id: string, patch: Partial<SolarLoadItem>) => {
    onChangeLoads(
      loads.map((item) => {
        if (item.id !== id) return item;
        const curr = resolveLoadHours(item);
        const dayHours =
          patch.dayHours !== undefined ? Math.max(0, Math.min(14, patch.dayHours)) : curr.dayH;
        const nightHours =
          patch.nightHours !== undefined
            ? Math.max(0, Math.min(14, patch.nightHours))
            : curr.nightH;
        return {
          ...item,
          ...patch,
          dayHours: Number(dayHours.toFixed(1)),
          nightHours: Number(nightHours.toFixed(1)),
          hoursPerDay: Number((dayHours + nightHours).toFixed(1)),
        };
      })
    );
  };

  const handleRemoveLoad = (id: string) => {
    onChangeLoads(loads.filter((item) => item.id !== id));
  };

  const buildPdfReport = () => {
    const rows = loads.map((item) => {
      const { dayH, nightH } = resolveLoadHours(item);
      const dayWh = Math.round(item.watts * item.quantity * dayH);
      const nightWh = Math.round(item.watts * item.quantity * nightH);
      return {
        label: item.nameAr,
        detail: `${item.watts}W × ${item.quantity} · نهار ${dayH}س / ليل ${nightH}س · بدء ${item.surgeMultiplier}×`,
        value: `${(dayWh + nightWh).toLocaleString('en-US')} Wh`,
      };
    });
    rows.push({
      label: 'إجمالي الطاقة النهارية / الليلية',
      detail: `ساعات الذروة ${assumptions.sunHours}س · فاقد ${assumptions.systemLossPercent}%`,
      value: `نهار ${Math.round(result.dayEnergyWh)} / ليل ${Math.round(result.nightEnergyWh)} Wh`,
    });
    rows.push({
      label: 'تفاصيل التوصية (تقديرية)',
      detail: `DoD ${assumptions.dodPercent}% · MPPT ${result.recommendedMpptAmps}A · كابل الألواح ${result.pvCableMm2}mm²`,
      value: `بدء ${Math.round(result.peakSurgeWatts)} W`,
    });

    const cards = [
      {
        label: 'الألواح الشمسية',
        value: `${result.panelCount} × ${assumptions.panelWatts}W`,
        tone: 'amber' as const,
      },
      {
        label: 'البطاريات',
        value: `${result.batteryCount} (${Math.round(result.totalBatteryAhNeeded)}Ah@${result.effectiveVoltage}V)`,
        tone: 'emerald' as const,
      },
      {
        label: 'العاكس (مع البدء)',
        value: `${result.recommendedInverterW}W (${result.recommendedInverterKva}kVA)`,
        tone: 'blue' as const,
      },
      {
        label: 'منظم الشحن MPPT',
        value: `${result.recommendedMpptAmps}A · ${result.effectiveVoltage}V`,
        tone: 'blue' as const,
      },
    ];

    const subtitleParts = ['نتائج تقديرية — راجع مختص طاقة شمسية قبل التنفيذ'];
    if (selectedClient) subtitleParts.unshift(`الزبون: ${selectedClient}`);

    return {
      title: 'تقرير تقدير منظومة الطاقة الشمسية',
      subtitle: subtitleParts.join(' · '),
      rows,
      cards,
    };
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-4 pb-24">
      <div className="max-w-3xl mx-auto space-y-4">
        {/* 1. Link to Saved Client + PDF Export/Share */}
        <section className={`${cardBase} p-3.5 space-y-2`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-700 dark:text-amber-300">
              <UserCheck className="w-4 h-4 shrink-0" />
              <span>ربط الحساب باسم زبون</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={loads.length === 0}
                onClick={() => {
                  const pdf = buildPdfReport();
                  exportReportRowsToPdf(pdf.title, pdf.subtitle, pdf.rows, pdf.cards);
                  onNotify?.('تم تنزيل ملف PDF بنجاح');
                }}
                title="تنزيل PDF"
                aria-label="تنزيل PDF"
                className="w-8 h-8 flex items-center justify-center rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={loads.length === 0}
                onClick={async () => {
                  const pdf = buildPdfReport();
                  const res = await shareReportRowsPdf(pdf.title, pdf.subtitle, pdf.rows, pdf.cards);
                  onNotify?.(res === 'shared' ? 'تم فتح المشاركة بنجاح' : 'تم تنزيل ملف PDF بنجاح');
                }}
                title="مشاركة PDF"
                aria-label="مشاركة PDF"
                className="w-8 h-8 flex items-center justify-center rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-blue-600 dark:text-blue-400 disabled:opacity-40 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <AppSelect
            value={selectedClient}
            onChange={(val) =>
              onChangeAssumptions({
                ...assumptions,
                clientName: val || undefined,
              })
            }
            options={[
              { value: '', label: 'بدون ربط بزبون' },
              ...(selectedClient &&
              !savedClients.some(
                (c) => normalizeCustomerKey(c) === normalizeCustomerKey(selectedClient)
              )
                ? [{ value: selectedClient, label: selectedClient }]
                : []),
              ...savedClients.map((name) => ({ value: name, label: name })),
            ]}
          />
        </section>

        {/* 2. FIRST: Quick Templates + Add Appliance Form */}
        <section className={`${cardBase} p-4 space-y-3`}>
          <div className="space-y-1.5">
            <div className="text-[11px] font-extrabold text-slate-600 dark:text-slate-300">
              نماذج سريعة جاهزة:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SOLAR_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onChangeLoads(tpl.loads.map((x) => ({ ...x, id: `${x.id}_${Date.now()}` })));
                    onNotify?.(`انحط نموذج «${tpl.titleAr}»`);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-xs font-bold text-amber-800 dark:text-amber-200 cursor-pointer"
                >
                  {tpl.titleAr}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SOLAR_APPLIANCE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  const dayH = Math.round(p.defaultHours * 0.4 * 2) / 2;
                  const nightH = Math.max(0, Number((p.defaultHours - dayH).toFixed(1)));
                  handleAddLoad(p.nameAr, p.defaultWatts, 1, dayH, nightH, p.surgeMultiplier);
                }}
                className="px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] text-[11px] font-bold text-blue-700 dark:text-blue-300 cursor-pointer"
              >
                + {p.nameAr}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const safeVal = Math.max(0.1, Number(newPower) || 0);
              const watts = newUnit === 'A' ? Math.round(safeVal * 220 * 0.85) : Math.round(safeVal);
              handleAddLoad(newName, watts, newQty, newDayH, newNightH, newSurge);
              setNewName('');
              setNewQty(1);
            }}
            className="p-3 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] space-y-2.5"
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="اسم الجهاز (مثلاً: ثلاجة، مبردة، سبلت...)"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] text-xs sm:text-sm font-bold text-slate-900 dark:text-white"
            />

            <div className="grid grid-cols-12 gap-2 items-center">
              <div className="col-span-7 flex items-center gap-1">
                <input
                  type="number"
                  min={newUnit === 'W' ? 1 : 0.1}
                  step={newUnit === 'W' ? 10 : 0.5}
                  value={newPower}
                  onChange={(e) => setNewPower(Number(e.target.value))}
                  placeholder="القدرة"
                  className="w-full min-w-0 px-2.5 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] font-mono-tech text-xs sm:text-sm font-bold text-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-2 rounded-xl border border-blue-200 dark:border-[#303947] overflow-hidden shrink-0">
                  {(['W', 'A'] as const).map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => {
                        if (newUnit === u) return;
                        setNewUnit(u);
                        if (u === 'A') {
                          setNewPower(Math.max(0.5, Number((newPower / (220 * 0.85)).toFixed(1))));
                        } else {
                          setNewPower(Math.max(10, Math.round(newPower * 220 * 0.85)));
                        }
                      }}
                      className={`px-2 py-2 text-[11px] font-extrabold cursor-pointer ${
                        newUnit === u
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-[#222831] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div className="col-span-5 flex items-center justify-between rounded-xl bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] px-1 py-1">
                <button
                  type="button"
                  onClick={() => setNewQty((q) => Math.max(1, q - 1))}
                  aria-label="تقليل العدد"
                  className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-blue-50 dark:hover:bg-[#2d3748] cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono-tech text-xs font-extrabold">{newQty}</span>
                <button
                  type="button"
                  onClick={() => setNewQty((q) => Math.min(100, q + 1))}
                  aria-label="زيادة العدد"
                  className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-blue-50 dark:hover:bg-[#2d3748] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-12 gap-2 items-end">
              <label className="col-span-4 space-y-1">
                <span className="flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                  <Sun className="w-3 h-3" /> ساعات نهاراً
                </span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  step={0.5}
                  value={newDayH}
                  onChange={(e) => setNewDayH(Math.max(0, Math.min(14, Number(e.target.value))))}
                  className="w-full px-2 py-2 rounded-xl bg-white dark:bg-[#222831] border border-amber-200 dark:border-amber-800/60 font-mono-tech text-xs font-bold text-slate-900 dark:text-white"
                />
              </label>

              <label className="col-span-4 space-y-1">
                <span className="flex items-center gap-1 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                  <Moon className="w-3 h-3" /> ساعات ليلاً
                </span>
                <input
                  type="number"
                  min={0}
                  max={14}
                  step={0.5}
                  value={newNightH}
                  onChange={(e) => setNewNightH(Math.max(0, Math.min(14, Number(e.target.value))))}
                  className="w-full px-2 py-2 rounded-xl bg-white dark:bg-[#222831] border border-indigo-200 dark:border-indigo-800/60 font-mono-tech text-xs font-bold text-slate-900 dark:text-white"
                />
              </label>

              <label className="col-span-4 space-y-1">
                <span className="block text-[10px] font-bold text-slate-600 dark:text-slate-300">
                  تيار البدء
                </span>
                <select
                  value={newSurge}
                  onChange={(e) => setNewSurge(Number(e.target.value))}
                  className="w-full px-1.5 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] text-[11px] font-bold text-slate-900 dark:text-white"
                >
                  {SURGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة الجهاز للحساب</span>
            </button>
          </form>
        </section>

        {/* 3. Entered Appliances List (right above calculated results) */}
        <section className={`${cardBase} p-4 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-amber-500" />
              <span>الأجهزة المُدخلة ({loads.length})</span>
            </h3>
            {loads.length > 0 &&
              (confirmClear ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeLoads([]);
                      setConfirmClear(false);
                      onNotify?.('تم مسح جميع الأجهزة');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    تأكيد المسح
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-[11px] font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  title="مسح الكل"
                  aria-label="مسح الكل"
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              ))}
          </div>

          {loads.length === 0 ? (
            <div className={`${innerBoxBase} p-5 text-center text-xs font-semibold text-slate-500 dark:text-slate-400`}>
              ماكو أجهزة بعد — اختر نموذج جاهز أو أضف جهازك من الأعلى.
            </div>
          ) : (
            <div className="space-y-2">
              {loads.map((item) => {
                const { dayH, nightH } = resolveLoadHours(item);
                const dayWh = item.watts * item.quantity * dayH;
                const nightWh = item.watts * item.quantity * nightH;
                return (
                  <div key={item.id} className={`${innerBoxBase} p-3 space-y-2`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {item.nameAr}
                        </div>
                        <div className="text-[11px] font-mono-tech text-slate-500 dark:text-slate-400">
                          {item.watts}W × {item.quantity} · بدء {item.surgeMultiplier}× · المجموع:{' '}
                          {Math.round(dayWh + nightWh).toLocaleString('en-US')} Wh
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveLoad(item.id)}
                        title="حذف الجهاز"
                        aria-label="حذف الجهاز"
                        className="w-7 h-7 flex items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      <div className="flex items-center justify-between px-1.5 py-1 rounded-lg bg-white dark:bg-[#222831] border border-blue-200/70 dark:border-[#303947]">
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateLoad(item.id, { quantity: Math.max(1, item.quantity - 1) })
                          }
                          className="w-5 h-5 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono-tech font-extrabold">{item.quantity} عدد</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateLoad(item.id, { quantity: Math.min(100, item.quantity + 1) })
                          }
                          className="w-5 h-5 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between px-1.5 py-1 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60">
                        <button
                          type="button"
                          onClick={() => handleUpdateLoad(item.id, { dayHours: dayH - 0.5 })}
                          className="w-5 h-5 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono-tech font-extrabold text-amber-800 dark:text-amber-300">
                          ☀ {dayH}س
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateLoad(item.id, { dayHours: dayH + 0.5 })}
                          className="w-5 h-5 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex items-center justify-between px-1.5 py-1 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-800/60">
                        <button
                          type="button"
                          onClick={() => handleUpdateLoad(item.id, { nightHours: nightH - 0.5 })}
                          className="w-5 h-5 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono-tech font-extrabold text-indigo-800 dark:text-indigo-300">
                          ☾ {nightH}س
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateLoad(item.id, { nightHours: nightH + 0.5 })}
                          className="w-5 h-5 flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. BELOW LOADS: Calculated Solar System Results */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className={`${cardBase} p-3.5 space-y-1 border-amber-300/80 dark:border-amber-700/50`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-amber-700 dark:text-amber-300">
                عدد الألواح الشمسية
              </span>
              <Sun className="w-4 h-4 text-amber-500" />
            </div>
            <div className="font-mono-tech text-2xl font-black text-slate-900 dark:text-white">
              {result.panelCount}{' '}
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                × {assumptions.panelWatts}W
              </span>
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 font-mono-tech">
              {result.totalPvInstalledWatts.toLocaleString('en-US')}W
              {result.panelCount > 0 && ` · (${result.panelsInSeries}S × ${result.panelStringsParallel}P)`}
            </div>
          </div>

          <div className={`${cardBase} p-3.5 space-y-1 border-emerald-300/80 dark:border-emerald-700/50`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                سعة البطاريات (الليل)
              </span>
              <BatteryCharging className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="font-mono-tech text-2xl font-black text-slate-900 dark:text-white">
              {Math.round(result.totalBatteryAhNeeded)}{' '}
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Ah @ {result.effectiveVoltage}V
              </span>
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {result.batteryCount > 0
                ? `${result.batteryCount} بطارية (${assumptions.batteryVolts}V/${assumptions.batteryAh}Ah · ${result.batteriesInSeries}S×${result.batteryStringsParallel}P)`
                : 'بدون بطارية (حمل نهاري فقط)'}
            </div>
          </div>

          <div className={`${cardBase} p-3.5 space-y-1 border-blue-300/80 dark:border-blue-700/50`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-blue-700 dark:text-blue-300">
                حجم العاكس (مع البدء)
              </span>
              <Cpu className="w-4 h-4 text-blue-500" />
            </div>
            <div className="font-mono-tech text-2xl font-black text-slate-900 dark:text-white">
              {result.recommendedInverterW > 0
                ? `${(result.recommendedInverterW / 1000).toFixed(result.recommendedInverterW % 1000 === 0 ? 0 : 1)} kW`
                : '0 W'}{' '}
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                (~{result.recommendedInverterKva} kVA)
              </span>
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 font-mono-tech">
              مستمر {Math.round(result.peakRunningWatts)}W · بدء {Math.round(result.peakSurgeWatts)}W
            </div>
          </div>
        </div>

        {/* Day vs Night Energy Breakdown + MPPT */}
        <section className={`${cardBase} p-3.5 space-y-2.5`}>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className={`p-2 ${innerBoxBase}`}>
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                <Sun className="w-3 h-3" />
                <span>نهاراً</span>
              </div>
              <div className="font-mono-tech text-sm font-extrabold text-slate-900 dark:text-white">
                {(result.dayEnergyWh / 1000).toFixed(2)} kWh
              </div>
              <div className="text-[10px] font-mono-tech text-slate-500 dark:text-slate-400">
                {Math.round(result.dayEnergyWh)} Wh
              </div>
            </div>

            <div className={`p-2 ${innerBoxBase}`}>
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                <Moon className="w-3 h-3" />
                <span>ليلاً (بطارية)</span>
              </div>
              <div className="font-mono-tech text-sm font-extrabold text-slate-900 dark:text-white">
                {(result.nightEnergyWh / 1000).toFixed(2)} kWh
              </div>
              <div className="text-[10px] font-mono-tech text-slate-500 dark:text-slate-400">
                {Math.round(result.nightEnergyWh)} Wh
              </div>
            </div>

            <div className={`p-2 ${innerBoxBase}`}>
              <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                <Zap className="w-3 h-3" />
                <span>MPPT / جهد</span>
              </div>
              <div className="font-mono-tech text-sm font-extrabold text-slate-900 dark:text-white">
                {result.recommendedMpptAmps} A
              </div>
              <div className="text-[10px] font-mono-tech text-slate-500 dark:text-slate-400">
                {result.effectiveVoltage}V · كيبل {result.pvCableMm2}mm²
              </div>
            </div>
          </div>

          {result.dailyEnergyWh > 0 && (
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-200 dark:bg-[#191f28]">
              <div
                className="bg-amber-400 h-full transition-all duration-300"
                style={{ width: `${daySharePct}%` }}
                title={`نهاراً ${daySharePct.toFixed(0)}%`}
              />
              <div
                className="bg-indigo-500 h-full transition-all duration-300"
                style={{ width: `${nightSharePct}%` }}
                title={`ليلاً ${nightSharePct.toFixed(0)}%`}
              />
            </div>
          )}
        </section>

        {/* Warnings */}
        {result.warnings.length > 0 && (
          <div className="space-y-2">
            {result.warnings.map((w) => (
              <div
                key={w.id}
                className={`flex items-start gap-2 p-3 rounded-2xl border text-xs leading-relaxed ${
                  w.severity === 'error'
                    ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300/80 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
                }`}
              >
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold">{w.titleAr}</div>
                  <div className="opacity-90">{w.detailAr}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* System Assumptions (Collapsible) */}
        <section className={`${cardBase} overflow-hidden`}>
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            className="w-full flex items-center justify-between px-4 py-3 text-right cursor-pointer"
          >
            <span className="flex items-center gap-2 font-display text-sm font-extrabold text-slate-900 dark:text-white">
              <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                إعدادات المنظومة ({assumptions.panelWatts}W ·{' '}
                {assumptions.batteryType === 'lithium' ? 'ليثيوم' : 'أنبوبية'} ·{' '}
                {assumptions.sunHours}س شمس)
              </span>
            </span>
            {showSettings ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showSettings && (
            <div className="px-4 pb-4 pt-1 border-t border-blue-100 dark:border-[#303947] grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-bold">
              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-300">ساعات الذروة الشمسية</span>
                <input
                  type="number"
                  min={2}
                  max={8}
                  step={0.5}
                  value={assumptions.sunHours}
                  onChange={(e) =>
                    onChangeAssumptions({
                      ...assumptions,
                      sunHours: Math.max(2, Math.min(8, Number(e.target.value) || 5)),
                    })
                  }
                  className="w-full px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-mono-tech"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-300">فاقد النظام (%)</span>
                <input
                  type="number"
                  min={5}
                  max={45}
                  step={1}
                  value={assumptions.systemLossPercent}
                  onChange={(e) =>
                    onChangeAssumptions({
                      ...assumptions,
                      systemLossPercent: Math.max(5, Math.min(45, Number(e.target.value) || 20)),
                    })
                  }
                  className="w-full px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-mono-tech"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-300">أيام/ليالي الاحتياط</span>
                <input
                  type="number"
                  min={0.5}
                  max={5}
                  step={0.5}
                  value={assumptions.autonomyDays}
                  onChange={(e) =>
                    onChangeAssumptions({
                      ...assumptions,
                      autonomyDays: Math.max(0.5, Math.min(5, Number(e.target.value) || 1)),
                    })
                  }
                  className="w-full px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-mono-tech"
                />
              </label>

              <div className="space-y-1">
                <span className="text-slate-600 dark:text-slate-300">نوع البطارية</span>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAssumptions({
                        ...assumptions,
                        batteryType: 'lithium',
                        dodPercent: 80,
                        batteryAh: 100,
                      })
                    }
                    className={`py-2 rounded-xl border cursor-pointer ${
                      assumptions.batteryType === 'lithium'
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947]'
                    }`}
                  >
                    ليثيوم
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeAssumptions({
                        ...assumptions,
                        batteryType: 'gel',
                        dodPercent: 50,
                        batteryVolts: 12,
                        batteryAh: 200,
                      })
                    }
                    className={`py-2 rounded-xl border cursor-pointer ${
                      assumptions.batteryType === 'gel'
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947]'
                    }`}
                  >
                    أنبوبية/جل
                  </button>
                </div>
              </div>

              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-300">قدرة اللوح (W)</span>
                <select
                  value={assumptions.panelWatts}
                  onChange={(e) =>
                    onChangeAssumptions({ ...assumptions, panelWatts: Number(e.target.value) })
                  }
                  className="w-full px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-mono-tech"
                >
                  {PANEL_WATT_OPTIONS.map((w) => (
                    <option key={w} value={w}>
                      {w}W
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-300">جهد النظام</span>
                <select
                  value={assumptions.autoVoltage ? 'auto' : String(assumptions.systemVoltage)}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === 'auto') {
                      onChangeAssumptions({ ...assumptions, autoVoltage: true });
                    } else {
                      const num = Number(v) as 12 | 24 | 48;
                      onChangeAssumptions({
                        ...assumptions,
                        autoVoltage: false,
                        systemVoltage: num,
                        batteryVolts: num < assumptions.batteryVolts ? num : assumptions.batteryVolts,
                      });
                    }
                  }}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-mono-tech"
                >
                  <option value="auto">تلقائي ({result.effectiveVoltage}V)</option>
                  <option value="12">12V</option>
                  <option value="24">24V</option>
                  <option value="48">48V</option>
                </select>
              </label>
            </div>
          )}
        </section>

        {/* Equations / Formulas Explanation (collapsed by default) */}
        <section className={`${cardBase} overflow-hidden`}>
          <button
            type="button"
            onClick={() => setShowFormulas((s) => !s)}
            className="w-full flex items-center justify-between px-4 py-3 text-right cursor-pointer"
          >
            <span className="flex items-center gap-2 font-display text-sm font-extrabold text-slate-900 dark:text-white">
              <Sigma className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>المعادلات وطريقة الحساب (بالأرقام الفعلية)</span>
            </span>
            {showFormulas ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {showFormulas && (
            <div className="px-4 pb-4 pt-1 border-t border-blue-100 dark:border-[#303947] space-y-2.5">
              {result.steps.map((step) => (
                <div key={step.id} className={`${innerBoxBase} p-3 space-y-1`}>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {step.titleAr}
                  </div>
                  <div
                    dir="ltr"
                    className="text-[11px] font-mono-tech font-bold text-blue-700 dark:text-blue-300 bg-white/80 dark:bg-[#222831] px-2.5 py-1.5 rounded-lg border border-blue-100 dark:border-[#303947] overflow-x-auto"
                  >
                    {step.formulaLtr}
                  </div>
                  <div
                    dir="ltr"
                    className="text-[11px] font-mono-tech text-slate-700 dark:text-slate-200 overflow-x-auto"
                  >
                    {step.substitutionLtr}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {step.noteAr}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Estimate Warning Notice */}
        <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 text-xs leading-relaxed">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>
            <span className="font-extrabold">تنبيه: هذه الحسابات تقديرية فقط</span>{' '}
            وتعتمد على معدلات عامة لساعات الشمس والفاقد وتيار البدء. تأكد من مواصفات الأجهزة الفعلية ومراجعة مختص طاقة شمسية قبل الشراء أو التنصيب.
          </span>
        </div>
      </div>
    </div>
  );
};
