import React from 'react';
import { LearnLessonId } from '../data/learnElectricityData';

interface LearnLessonSvgProps {
  lessonId: LearnLessonId;
}

export const LearnLessonSvg: React.FC<LearnLessonSvgProps> = ({ lessonId }) => {
  switch (lessonId) {
    case 'safety':
      return (
        <svg viewBox="0 0 360 150" className="w-full h-auto" role="img" aria-label="خطوات السلامة الكهربائية">
          <rect x="4" y="4" width="352" height="142" rx="16" className="fill-emerald-50 dark:fill-emerald-950/30 stroke-emerald-300 dark:stroke-emerald-800" strokeWidth="1.5" />
          {/* Step 1: Isolate */}
          <rect x="24" y="34" width="84" height="72" rx="12" className="fill-white dark:fill-slate-800 stroke-emerald-500" strokeWidth="2" />
          <rect x="52" y="48" width="28" height="34" rx="4" className="fill-slate-200 dark:fill-slate-700" />
          <rect x="58" y="65" width="16" height="10" rx="2" className="fill-rose-500" />
          <text x="66" y="96" textAnchor="middle" className="fill-slate-800 dark:fill-white text-[10px] font-bold">1. افصل</text>
          {/* Arrow */}
          <path d="M114 70 L132 70" className="stroke-emerald-600" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M126 64 L132 70 L126 76" fill="none" className="stroke-emerald-600" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Step 2: Test */}
          <rect x="138" y="34" width="84" height="72" rx="12" className="fill-white dark:fill-slate-800 stroke-amber-500" strokeWidth="2" />
          <rect x="164" y="46" width="32" height="24" rx="4" className="fill-amber-100 dark:fill-amber-950/60 stroke-amber-500" strokeWidth="1.5" />
          <text x="180" y="62" textAnchor="middle" className="fill-amber-700 dark:fill-amber-300 text-[10px] font-extrabold">0.0V</text>
          <path d="M172 70 L166 84 M188 70 L194 84" className="stroke-slate-700 dark:stroke-slate-300" strokeWidth="2" />
          <text x="180" y="96" textAnchor="middle" className="fill-slate-800 dark:fill-white text-[10px] font-bold">2. افحص</text>
          {/* Arrow */}
          <path d="M228 70 L246 70" className="stroke-emerald-600" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M240 64 L246 70 L240 76" fill="none" className="stroke-emerald-600" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* Step 3: Safe Work */}
          <rect x="252" y="34" width="84" height="72" rx="12" className="fill-white dark:fill-slate-800 stroke-blue-500" strokeWidth="2" />
          <path d="M294 45 L312 52 V66 C312 76 303 82 294 86 C285 82 276 76 276 66 V52 Z" className="fill-emerald-500/20 stroke-emerald-600" strokeWidth="2" />
          <path d="M286 65 L292 71 L303 59" fill="none" className="stroke-emerald-600" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <text x="294" y="96" textAnchor="middle" className="fill-slate-800 dark:fill-white text-[10px] font-bold">3. اشتغل</text>
          <text x="180" y="130" textAnchor="middle" className="fill-emerald-800 dark:fill-emerald-300 text-[11px] font-extrabold">القاعدة الذهبية: لا تلمس أي خط قبل ما تفحصه</text>
        </svg>
      );

    case 'tools':
      return (
        <svg viewBox="0 0 360 150" className="w-full h-auto" role="img" aria-label="العدة الأساسية للكهربائي">
          <rect x="4" y="4" width="352" height="142" rx="16" className="fill-blue-50 dark:fill-slate-800/80 stroke-blue-200 dark:stroke-slate-700" strokeWidth="1.5" />
          {/* VDE Screwdriver */}
          <rect x="34" y="30" width="22" height="44" rx="6" className="fill-rose-500" />
          <rect x="41" y="74" width="8" height="36" rx="2" className="fill-slate-400" />
          <text x="45" y="128" textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[9px] font-bold">VDE 1000V</text>
          {/* Clamp Meter */}
          <rect x="108" y="46" width="52" height="62" rx="8" className="fill-amber-400 stroke-amber-600" strokeWidth="1.5" />
          <path d="M120 46 C120 20 148 20 148 46" fill="none" className="stroke-slate-700 dark:stroke-slate-300" strokeWidth="6" />
          <rect x="116" y="56" width="36" height="18" rx="3" className="fill-slate-900" />
          <text x="134" y="69" textAnchor="middle" className="fill-emerald-400 text-[9px] font-bold">230V</text>
          <text x="134" y="128" textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[9px] font-bold">كلامب أمبير</text>
          {/* Wire Stripper */}
          <path d="M214 34 L224 72 M242 34 L232 72" className="stroke-slate-500" strokeWidth="6" strokeLinecap="round" />
          <path d="M224 72 L214 106 M232 72 L242 106" className="stroke-orange-500" strokeWidth="8" strokeLinecap="round" />
          <text x="228" y="128" textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[9px] font-bold">مقشرة أسلاك</text>
          {/* Insulation Tape */}
          <circle cx="305" cy="70" r="24" className="fill-slate-900" />
          <circle cx="305" cy="70" r="10" className="fill-blue-50 dark:fill-slate-800" />
          <text x="305" y="128" textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[9px] font-bold">تيب عازل</text>
        </svg>
      );

    case 'wires':
      return (
        <svg viewBox="0 0 360 150" className="w-full h-auto" role="img" aria-label="ألوان ومقاسات الأسلاك">
          <rect x="4" y="4" width="352" height="142" rx="16" className="fill-slate-50 dark:fill-slate-800/80 stroke-blue-200 dark:stroke-slate-700" strokeWidth="1.5" />
          {/* L wire */}
          <line x1="28" y1="36" x2="210" y2="36" className="stroke-rose-600" strokeWidth="10" strokeLinecap="round" />
          <line x1="210" y1="36" x2="232" y2="36" className="stroke-amber-500" strokeWidth="4" strokeLinecap="round" />
          <text x="255" y="40" className="fill-rose-600 dark:fill-rose-400 text-[12px] font-extrabold">L حار</text>
          {/* N wire */}
          <line x1="28" y1="74" x2="210" y2="74" className="stroke-sky-600" strokeWidth="10" strokeLinecap="round" />
          <line x1="210" y1="74" x2="232" y2="74" className="stroke-amber-500" strokeWidth="4" strokeLinecap="round" />
          <text x="255" y="78" className="fill-sky-600 dark:fill-sky-400 text-[12px] font-extrabold">N بارد</text>
          {/* PE wire */}
          <line x1="28" y1="112" x2="210" y2="112" className="stroke-emerald-600" strokeWidth="10" strokeLinecap="round" />
          <line x1="28" y1="112" x2="210" y2="112" className="stroke-yellow-400" strokeWidth="10" strokeDasharray="16 16" strokeLinecap="butt" />
          <line x1="210" y1="112" x2="232" y2="112" className="stroke-amber-500" strokeWidth="4" strokeLinecap="round" />
          <text x="255" y="116" className="fill-emerald-700 dark:fill-emerald-400 text-[12px] font-extrabold">PE أرضي</text>
        </svg>
      );

    case 'breakers':
      return (
        <svg viewBox="0 0 360 150" className="w-full h-auto" role="img" aria-label="أنواع القواطع MCB و RCCB و RCBO">
          <rect x="4" y="4" width="352" height="142" rx="16" className="fill-slate-50 dark:fill-slate-800/80 stroke-blue-200 dark:stroke-slate-700" strokeWidth="1.5" />
          {/* MCB */}
          <rect x="26" y="24" width="84" height="96" rx="10" className="fill-white dark:fill-slate-900 stroke-blue-500" strokeWidth="2" />
          <rect x="52" y="52" width="32" height="18" rx="4" className="fill-blue-600" />
          <text x="68" y="42" textAnchor="middle" className="fill-blue-600 dark:fill-blue-400 text-[12px] font-extrabold">MCB</text>
          <text x="68" y="90" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold">حمل زائد</text>
          <text x="68" y="104" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold">+ شورت</text>
          {/* RCCB */}
          <rect x="138" y="24" width="84" height="96" rx="10" className="fill-white dark:fill-slate-900 stroke-emerald-500" strokeWidth="2" />
          <rect x="156" y="52" width="32" height="18" rx="4" className="fill-emerald-600" />
          <circle cx="204" cy="61" r="7" className="fill-amber-400" />
          <text x="204" y="64" textAnchor="middle" className="fill-slate-900 text-[8px] font-black">T</text>
          <text x="180" y="42" textAnchor="middle" className="fill-emerald-600 dark:fill-emerald-400 text-[12px] font-extrabold">RCCB</text>
          <text x="180" y="90" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold">تسريب أرضي</text>
          <text x="180" y="104" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold">30mA صعقة</text>
          {/* RCBO */}
          <rect x="250" y="24" width="84" height="96" rx="10" className="fill-white dark:fill-slate-900 stroke-amber-500" strokeWidth="2" />
          <rect x="268" y="52" width="32" height="18" rx="4" className="fill-amber-500" />
          <circle cx="316" cy="61" r="7" className="fill-blue-500" />
          <text x="316" y="64" textAnchor="middle" className="fill-white text-[8px] font-black">T</text>
          <text x="292" y="42" textAnchor="middle" className="fill-amber-600 dark:fill-amber-400 text-[12px] font-extrabold">RCBO</text>
          <text x="292" y="90" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold">حماية شاملة</text>
          <text x="292" y="104" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold">MCB + RCCB</text>
        </svg>
      );

    case 'switches_sockets':
      return (
        <svg viewBox="0 0 360 150" className="w-full h-auto" role="img" aria-label="ربط السويچ على الخط الحار">
          <rect x="4" y="4" width="352" height="142" rx="16" className="fill-amber-50/70 dark:fill-slate-800/80 stroke-amber-200 dark:stroke-slate-700" strokeWidth="1.5" />
          {/* Live path through switch */}
          <text x="30" y="48" className="fill-rose-600 dark:fill-rose-400 text-[12px] font-extrabold">L</text>
          <line x1="46" y1="44" x2="128" y2="44" className="stroke-rose-600" strokeWidth="3.5" />
          <circle cx="128" cy="44" r="5" className="fill-rose-600" />
          <line x1="128" y1="44" x2="174" y2="28" className="stroke-rose-600" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="180" cy="44" r="5" className="fill-rose-600" />
          <line x1="180" y1="44" x2="262" y2="44" className="stroke-rose-600" strokeWidth="3.5" />
          <text x="154" y="72" textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[10px] font-bold">سويچ (يقطع L)</text>
          {/* Lamp */}
          <circle cx="286" cy="70" r="26" className="fill-amber-200/70 dark:fill-amber-900/50 stroke-amber-500" strokeWidth="2.5" />
          <path d="M276 60 L296 80 M296 60 L276 80" className="stroke-amber-700 dark:stroke-amber-300" strokeWidth="2" />
          {/* Neutral direct */}
          <text x="30" y="102" className="fill-sky-600 dark:fill-sky-400 text-[12px] font-extrabold">N</text>
          <path d="M46 98 H262 V86" fill="none" className="stroke-sky-600" strokeWidth="3.5" />
          <text x="180" y="128" textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[10px] font-bold">البارد N يذهب مباشرة للمصباح دائماً</text>
        </svg>
      );

    case 'panel_board':
      return (
        <svg viewBox="0 0 360 150" className="w-full h-auto" role="img" aria-label="ترتيب البورد الكهربائي">
          <rect x="4" y="4" width="352" height="142" rx="16" className="fill-slate-50 dark:fill-slate-800/80 stroke-blue-200 dark:stroke-slate-700" strokeWidth="1.5" />
          {/* Enclosure */}
          <rect x="46" y="18" width="268" height="114" rx="12" className="fill-white dark:fill-slate-900 stroke-slate-400 dark:stroke-slate-600" strokeWidth="2" />
          {/* N & PE busbars */}
          <rect x="64" y="28" width="96" height="12" rx="3" className="fill-sky-600" />
          <text x="112" y="37" textAnchor="middle" className="fill-white text-[8px] font-bold">N Busbar</text>
          <rect x="200" y="28" width="96" height="12" rx="3" className="fill-emerald-600" />
          <text x="248" y="37" textAnchor="middle" className="fill-white text-[8px] font-bold">PE Busbar</text>
          {/* DIN rail breakers */}
          <line x1="60" y1="80" x2="300" y2="80" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="4" />
          <rect x="66" y="54" width="44" height="54" rx="5" className="fill-rose-500/20 stroke-rose-600" strokeWidth="2" />
          <text x="88" y="84" textAnchor="middle" className="fill-rose-700 dark:fill-rose-300 text-[9px] font-extrabold">رئيسي</text>
          <rect x="118" y="54" width="44" height="54" rx="5" className="fill-emerald-500/20 stroke-emerald-600" strokeWidth="2" />
          <text x="140" y="84" textAnchor="middle" className="fill-emerald-700 dark:fill-emerald-300 text-[9px] font-extrabold">RCCB</text>
          {[174, 212, 250].map((x, idx) => (
            <g key={x}>
              <rect x={x} y="56" width="32" height="50" rx="5" className="fill-blue-500/20 stroke-blue-600" strokeWidth="2" />
              <text x={x + 16} y="84" textAnchor="middle" className="fill-blue-700 dark:fill-blue-300 text-[8px] font-extrabold">
                C{idx + 1}
              </text>
            </g>
          ))}
          <text x="180" y="122" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold">رئيسي ← إيرث لكج ← قواطع فرعية مع تسمية كل خط</text>
        </svg>
      );

    case 'faults':
      return (
        <svg viewBox="0 0 360 150" className="w-full h-auto" role="img" aria-label="تشخيص الأعطال الكهربائية">
          <rect x="4" y="4" width="352" height="142" rx="16" className="fill-rose-50/70 dark:fill-rose-950/25 stroke-rose-200 dark:stroke-rose-900/60" strokeWidth="1.5" />
          <rect x="24" y="34" width="94" height="68" rx="12" className="fill-white dark:fill-slate-900 stroke-rose-500" strokeWidth="2" />
          <text x="71" y="60" textAnchor="middle" className="fill-rose-600 dark:fill-rose-400 text-[11px] font-extrabold">شورت L-N</text>
          <text x="71" y="80" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold">فصل MCB فوراً</text>

          <rect x="133" y="34" width="94" height="68" rx="12" className="fill-white dark:fill-slate-900 stroke-amber-500" strokeWidth="2" />
          <text x="180" y="60" textAnchor="middle" className="fill-amber-600 dark:fill-amber-400 text-[11px] font-extrabold">تسريب أرضي</text>
          <text x="180" y="80" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold">فصل RCCB</text>

          <rect x="242" y="34" width="94" height="68" rx="12" className="fill-white dark:fill-slate-900 stroke-sky-500" strokeWidth="2" />
          <text x="289" y="60" textAnchor="middle" className="fill-sky-600 dark:fill-sky-400 text-[11px] font-extrabold">نيوترال راخي</text>
          <text x="289" y="80" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[9px] font-bold">تذبذب فولتية</text>

          <text x="180" y="128" textAnchor="middle" className="fill-slate-700 dark:fill-slate-200 text-[10px] font-extrabold">اعزل الخطوط وحدة وحدة حتى تحدد السبب الحقيقي بأمان</text>
        </svg>
      );
  }
};
