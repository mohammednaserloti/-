import React, { useMemo, useState } from 'react';
import { BatteryCharging, Cpu, Info, Sun, Zap } from 'lucide-react';

interface AppliancePreset {
  id: string;
  label: string;
  amps: number;
  count: number;
}

const DEFAULT_LOADS: AppliancePreset[] = [
  { id: 'lights', label: 'إنارة ليد ومراوح', amps: 2, count: 1 },
  { id: 'fridge', label: 'ثلاجة / مجمدة', amps: 1.5, count: 1 },
  { id: 'tv', label: 'تلفاز وراوتر ومبردة', amps: 2.5, count: 1 },
  { id: 'split', label: 'سبلت طن واحد', amps: 5, count: 0 },
  { id: 'washer', label: 'غسالة أو مكوى (تشغيل متقطع)', amps: 6, count: 0 },
];

export const SimpleSolarCalculator: React.FC = () => {
  const [loads, setLoads] = useState<AppliancePreset[]>(DEFAULT_LOADS);
  const [backupHours, setBackupHours] = useState(6);
  const [panelWatts, setPanelWatts] = useState(550);
  const [batteryType, setBatteryType] = useState<'lithium' | 'tubular'>('lithium');

  const updateCount = (id: string, delta: number) => {
    setLoads((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, count: Math.max(0, Math.min(20, item.count + delta)) } : item
      )
    );
  };

  const result = useMemo(() => {
    const totalAmps = loads.reduce((sum, item) => sum + item.amps * item.count, 0);
    const totalWatts = totalAmps * 220;
    const systemVoltage = totalWatts <= 1800 ? 24 : 48;
    const inverterKva = Math.max(3, Math.ceil((totalWatts * 1.35) / 1000));
    const dod = batteryType === 'lithium' ? 0.8 : 0.5;
    const dailyWh = totalWatts * backupHours * 1.15;
    const requiredBankWh = dailyWh / dod;
    const requiredAhAtSystemV = requiredBankWh / systemVoltage;
    const batteryUnitAh = batteryType === 'lithium' ? 100 : 200;
    const batteryCount =
      totalWatts === 0
        ? 0
        : batteryType === 'lithium'
        ? Math.max(1, Math.ceil(requiredBankWh / (systemVoltage * batteryUnitAh)))
        : Math.max(
            systemVoltage === 48 ? 4 : 2,
            Math.ceil(requiredAhAtSystemV / batteryUnitAh) * (systemVoltage === 48 ? 4 : 2)
          );
    const sunHours = 5;
    const panelCount =
      totalWatts === 0 ? 0 : Math.max(2, Math.ceil((dailyWh * 1.25) / (panelWatts * sunHours)));

    return {
      totalAmps: Number(totalAmps.toFixed(1)),
      totalWatts: Math.round(totalWatts),
      systemVoltage,
      inverterKva,
      batteryCount,
      batteryLabel:
        batteryType === 'lithium'
          ? `بطارية ليثيوم ${systemVoltage}V / 100Ah`
          : 'بطارية أنبوبية 12V / 200Ah',
      panelCount,
    };
  }, [loads, backupHours, panelWatts, batteryType]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-4 pb-24 space-y-4">
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="bg-gradient-to-l from-amber-500 to-orange-500 text-white rounded-2xl p-4 shadow-sm flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
            <Sun className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display text-base font-extrabold">
              حاسبة الطاقة الشمسية المبسّطة
            </h2>
            <p className="text-xs text-amber-50 mt-0.5">
              حدد أجهزتك وساعات التشغيل حتى تعرف شكد لوح وبطارية تحتاج تقريباً.
            </p>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-3 gap-2">
          <div className="bg-white dark:bg-[#222831] border border-amber-200 dark:border-amber-500/30 rounded-2xl p-3 text-center">
            <Sun className="w-5 h-5 text-amber-500 mx-auto mb-1" />
            <div className="font-mono-tech text-xl font-extrabold text-slate-900 dark:text-white">
              {result.panelCount}
            </div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              لوح {panelWatts}W
            </div>
          </div>
          <div className="bg-white dark:bg-[#222831] border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-3 text-center">
            <BatteryCharging className="w-5 h-5 text-emerald-500 mx-auto mb-1" />
            <div className="font-mono-tech text-xl font-extrabold text-slate-900 dark:text-white">
              {result.batteryCount}
            </div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              بطارية ({batteryType === 'lithium' ? 'ليثيوم' : 'أنبوبية'})
            </div>
          </div>
          <div className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-blue-500/30 rounded-2xl p-3 text-center">
            <Cpu className="w-5 h-5 text-blue-500 mx-auto mb-1" />
            <div className="font-mono-tech text-xl font-extrabold text-slate-900 dark:text-white">
              {result.inverterKva} kVA
            </div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              انفرتر ({result.systemVoltage}V)
            </div>
          </div>
        </div>

        {/* Loads List */}
        <div className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-amber-500" />
              <span>الأجهزة اللي تشتغل سوية</span>
            </h3>
            <span className="font-mono-tech text-xs font-extrabold text-blue-600 dark:text-blue-400">
              {result.totalAmps} A (~{result.totalWatts} W)
            </span>
          </div>

          <div className="space-y-2">
            {loads.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200/70 dark:border-[#2d3541]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {item.label}
                  </div>
                  <div className="text-[10px] font-mono-tech text-slate-500 dark:text-slate-400">
                    {item.amps} أمبير لكل جهاز
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateCount(item.id, -1)}
                    className="w-8 h-8 rounded-lg bg-white dark:bg-[#222831] border border-slate-200 dark:border-[#303947] font-extrabold text-sm text-slate-800 dark:text-white cursor-pointer"
                  >
                    -
                  </button>
                  <span className="font-mono-tech text-sm font-extrabold w-6 text-center text-slate-900 dark:text-white">
                    {item.count}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateCount(item.id, 1)}
                    className="w-8 h-8 rounded-lg bg-blue-600 text-white font-extrabold text-sm cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Options */}
        <div className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-3.5 space-y-3 text-xs font-bold">
          <label className="block">
            <div className="flex justify-between text-slate-700 dark:text-slate-200 mb-1">
              <span>ساعات التشغيل بالليل / بدون شمس</span>
              <span className="font-mono-tech text-blue-600 dark:text-blue-400">{backupHours} ساعة</span>
            </div>
            <input
              type="range"
              min={2}
              max={16}
              value={backupHours}
              onChange={(e) => setBackupHours(Number(e.target.value))}
              className="w-full accent-amber-500"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="text-slate-600 dark:text-slate-300 mb-1">نوع البطارية</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setBatteryType('lithium')}
                  className={`py-2 rounded-xl border cursor-pointer ${
                    batteryType === 'lithium'
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#2f3744] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  ليثيوم
                </button>
                <button
                  type="button"
                  onClick={() => setBatteryType('tubular')}
                  className={`py-2 rounded-xl border cursor-pointer ${
                    batteryType === 'tubular'
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#2f3744] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  أنبوبية
                </button>
              </div>
            </div>

            <div>
              <div className="text-slate-600 dark:text-slate-300 mb-1">قدرة اللوح</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[450, 550].map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setPanelWatts(w)}
                    className={`py-2 rounded-xl border font-mono-tech cursor-pointer ${
                      panelWatts === w
                        ? 'bg-amber-500 border-amber-400 text-white'
                        : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#2f3744] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {w}W
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 p-2.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 text-[11px] text-blue-800 dark:text-blue-200 leading-relaxed">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              التوصية المقترحة: <strong>{result.panelCount} ألواح ({panelWatts}W)</strong> +{' '}
              <strong>{result.batteryCount} {result.batteryLabel}</strong> + انفرتر{' '}
              <strong>{result.inverterKva} kVA</strong>. استشر كهربائي أو شركة متخصصة للمعاينة النهائية.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
