import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CheckSquare,
  Download,
  LayoutGrid,
  Maximize2,
  Package,
  Plus,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  DEFAULT_PANEL_ACCESSORIES,
  PANEL_CATEGORY_LABELS,
  PANEL_MODULES_CATALOG,
} from '../data/panelCatalog';
import {
  PanelAccessoryItem,
  PanelBoardKind,
  PanelModuleType,
  PanelSavedPayload,
  PlacedPanelModule,
} from '../types/panel';
import { ATTRIBUTION_TEXT, ProjectPointEntry } from '../types/points';
import { usePinchZoom } from '../utils/usePinchZoom';

const PANEL_STORAGE_KEY = 'electrician_panel_board_v1';

interface PanelBoardWorkspaceProps {
  externalSeed?: PanelSavedPayload | null;
  onStateSnapshot?: (payload: PanelSavedPayload) => void;
  onTransferToPoints: (entries: ProjectPointEntry[]) => void;
}

const DEFAULT_PAYLOAD: PanelSavedPayload = {
  titleAr: 'لوحة توزيع الطابق الأرضي',
  boardKind: 'home_db',
  mountType: 'flush',
  totalSlots: 18,
  modules: [
    {
      id: 'pm_1',
      type: 'main_mcb_2p',
      railIndex: 0,
      circuitName: 'قاطع رئيسي',
      ratedAmps: 63,
      wireMm2: 16,
      estimatedLoadAmps: 0,
      phase: 'L1',
      on: true,
    },
    {
      id: 'pm_2',
      type: 'rccb_2p',
      railIndex: 0,
      circuitName: 'إيرث لكج 30mA',
      ratedAmps: 63,
      wireMm2: 10,
      estimatedLoadAmps: 0,
      phase: 'L1',
      on: true,
    },
    {
      id: 'pm_3',
      type: 'voltage_guard',
      railIndex: 0,
      circuitName: 'حماية الفولتية',
      ratedAmps: 63,
      wireMm2: 10,
      estimatedLoadAmps: 0,
      phase: 'L1',
      on: true,
    },
    {
      id: 'pm_4',
      type: 'mcb_1p_10a',
      railIndex: 0,
      circuitName: 'إنارة الصالة والمدخل',
      ratedAmps: 10,
      wireMm2: 1.5,
      estimatedLoadAmps: 4,
      phase: 'L1',
      on: true,
    },
    {
      id: 'pm_5',
      type: 'mcb_1p_16a',
      railIndex: 0,
      circuitName: 'برايز الغرف',
      ratedAmps: 16,
      wireMm2: 2.5,
      estimatedLoadAmps: 8,
      phase: 'L1',
      on: true,
    },
    {
      id: 'pm_6',
      type: 'mcb_1p_25a',
      railIndex: 1,
      circuitName: 'سبلت الصالة 2 طن',
      ratedAmps: 25,
      wireMm2: 4,
      estimatedLoadAmps: 12,
      phase: 'L1',
      on: true,
    },
    {
      id: 'pm_7',
      type: 'mcb_1p_20a',
      railIndex: 1,
      circuitName: 'كيزر الحمام',
      ratedAmps: 20,
      wireMm2: 4,
      estimatedLoadAmps: 11,
      phase: 'L1',
      on: true,
    },
  ],
  hasNeutralBar: true,
  hasEarthBar: true,
  hasCombBusbar: true,
  customAccessories: DEFAULT_PANEL_ACCESSORIES,
};

export const PanelBoardWorkspace: React.FC<PanelBoardWorkspaceProps> = ({
  externalSeed,
  onStateSnapshot,
  onTransferToPoints,
}) => {
  const initial = useMemo<PanelSavedPayload>(() => {
    if (externalSeed) return externalSeed;
    try {
      const raw = localStorage.getItem(PANEL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PanelSavedPayload;
        if (parsed && Array.isArray(parsed.modules)) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_PAYLOAD;
  }, [externalSeed]);

  const [titleAr, setTitleAr] = useState(initial.titleAr);
  const [boardKind, setBoardKind] = useState<PanelBoardKind>(initial.boardKind);
  const [mountType, setMountType] = useState<'flush' | 'surface_ip65'>(initial.mountType);
  const [totalSlots, setTotalSlots] = useState<12 | 18 | 24 | 36>(initial.totalSlots);
  const [modules, setModules] = useState<PlacedPanelModule[]>(initial.modules);
  const [hasNeutralBar, setHasNeutralBar] = useState(initial.hasNeutralBar);
  const [hasEarthBar, setHasEarthBar] = useState(initial.hasEarthBar);
  const [hasCombBusbar, setHasCombBusbar] = useState(initial.hasCombBusbar);
  const [customAccessories, setCustomAccessories] = useState<PanelAccessoryItem[]>(
    initial.customAccessories ?? DEFAULT_PANEL_ACCESSORIES
  );

  const [selectedModId, setSelectedModId] = useState<string | null>(null);
  const [showPartsDrawer, setShowPartsDrawer] = useState(false);
  const [showBomDrawer, setShowBomDrawer] = useState(false);
  const [showBoardMenu, setShowBoardMenu] = useState(false);
  const [showWarningsMenu, setShowWarningsMenu] = useState(false);
  const [zoom, setZoom] = useState(1);
  const pinchHandlers = usePinchZoom(zoom, setZoom, 0.55, 1.8);

  const [newAccName, setNewAccName] = useState('');
  const [newAccQty, setNewAccQty] = useState(1);
  const [newAccUnit, setNewAccUnit] = useState('قطعة');

  useEffect(() => {
    if (externalSeed) {
      setTitleAr(externalSeed.titleAr);
      setBoardKind(externalSeed.boardKind);
      setMountType(externalSeed.mountType);
      setTotalSlots(externalSeed.totalSlots);
      setModules(externalSeed.modules);
      setHasNeutralBar(externalSeed.hasNeutralBar);
      setHasEarthBar(externalSeed.hasEarthBar);
      setHasCombBusbar(externalSeed.hasCombBusbar);
      setCustomAccessories(externalSeed.customAccessories ?? DEFAULT_PANEL_ACCESSORIES);
      setSelectedModId(null);
    }
  }, [externalSeed]);

  useEffect(() => {
    const snap: PanelSavedPayload = {
      titleAr,
      boardKind,
      mountType,
      totalSlots,
      modules,
      hasNeutralBar,
      hasEarthBar,
      hasCombBusbar,
      customAccessories,
    };
    onStateSnapshot?.(snap);
    try {
      localStorage.setItem(PANEL_STORAGE_KEY, JSON.stringify(snap));
    } catch {
      // ignore
    }
  }, [
    titleAr,
    boardKind,
    mountType,
    totalSlots,
    modules,
    hasNeutralBar,
    hasEarthBar,
    hasCombBusbar,
    customAccessories,
    onStateSnapshot,
  ]);

  const railCount = totalSlots <= 12 ? 1 : totalSlots <= 24 ? 2 : 3;
  const slotsPerRail = Math.round(totalSlots / railCount);

  const usedModulesCount = useMemo(
    () =>
      modules.reduce(
        (sum, m) => sum + PANEL_MODULES_CATALOG[m.type].dinWidthModules,
        0
      ),
    [modules]
  );

  const handleAddModule = (type: PanelModuleType) => {
    const def = PANEL_MODULES_CATALOG[type];
    // Pick rail with space
    let chosenRail = 0;
    for (let r = 0; r < railCount; r++) {
      const usedOnR = modules
        .filter((m) => m.railIndex === r)
        .reduce((s, m) => s + PANEL_MODULES_CATALOG[m.type].dinWidthModules, 0);
      if (usedOnR + def.dinWidthModules <= slotsPerRail) {
        chosenRail = r;
        break;
      }
      chosenRail = r;
    }

    const branchCount = modules.filter((m) => m.type === type).length + 1;
    const estLoad =
      def.category === 'branch' ? Math.max(2, Math.round(def.defaultAmps * 0.55)) : 0;

    const newMod: PlacedPanelModule = {
      id: `pm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      type,
      railIndex: chosenRail,
      circuitName:
        def.category === 'branch'
          ? `${def.defaultCircuitName} ${branchCount}`
          : def.defaultCircuitName,
      ratedAmps: def.defaultAmps,
      wireMm2: def.defaultWireMm2,
      estimatedLoadAmps: estLoad,
      phase: boardKind === 'industrial_3p' ? (['L1', 'L2', 'L3'][modules.length % 3] as 'L1' | 'L2' | 'L3') : 'L1',
      on: true,
    };
    setModules((prev) => [...prev, newMod]);
    setSelectedModId(newMod.id);
  };

  const selectedMod = useMemo(
    () => modules.find((m) => m.id === selectedModId) ?? null,
    [modules, selectedModId]
  );

  const analysis = useMemo(() => {
    const branchMods = modules.filter(
      (m) => PANEL_MODULES_CATALOG[m.type].category === 'branch' && m.on
    );
    const totalEstAmps = branchMods.reduce((s, m) => s + m.estimatedLoadAmps, 0);
    const diversityAmps = Number((totalEstAmps * 0.75).toFixed(1));
    const phaseAmps = { L1: 0, L2: 0, L3: 0 };
    for (const m of branchMods) {
      phaseAmps[m.phase] += m.estimatedLoadAmps;
    }

    const mainBreaker = modules.find(
      (m) => m.type === 'main_mcb_2p' || m.type === 'main_mcb_4p'
    );
    const hasRccb = modules.some(
      (m) => m.type === 'rccb_2p' || m.type === 'rccb_4p'
    );
    const warnings: string[] = [];

    if (!mainBreaker) {
      warnings.push('يفضّل إضافة قاطع رئيسي (2P أو 4P) في بداية السكة الأولى للفصل العمومي.');
    } else if (diversityAmps > mainBreaker.ratedAmps) {
      warnings.push(
        `الحمل المتزامن (${diversityAmps}A) يتجاوز سعة القاطع الرئيسي (${mainBreaker.ratedAmps}A) — كبّر القاطع الرئيسي.`
      );
    }
    if (!hasRccb) {
      warnings.push('ينقص اللوحة قاطع حماية تفاضلي (إيرث لكج 30mA) لحماية الأشخاص من الصعق.');
    }
    if (!hasNeutralBar) {
      warnings.push('أضف مجمع البارد النحاسي (Neutral Bar) لتجميع أسلاك N بأمان.');
    }
    if (!hasEarthBar) {
      warnings.push('أضف مجمع الإيرث النحاسي (Earth Bar) لربط خطوط التأريض PE.');
    }
    if (usedModulesCount > totalSlots) {
      warnings.push(
        `عدد القواطع (${usedModulesCount} خط) أكبر من سعة الصندوق (${totalSlots} خط) — اختر صندوقاً أكبر.`
      );
    }

    return {
      totalEstAmps,
      diversityAmps,
      phaseAmps,
      warnings,
    };
  }, [modules, hasNeutralBar, hasEarthBar, usedModulesCount, totalSlots]);

  // Automatic Bill of Materials (المواد المطلوبة للتركيب)
  const bomItems = useMemo(() => {
    const grouped: Record<string, { label: string; qty: number; unit: string }> = {};

    grouped['enclosure'] = {
      label: `صندوق ${boardKind === 'home_db' ? 'بدي سيركت' : 'بنل كهربائي'} (${totalSlots} خط - ${
        mountType === 'flush' ? 'غاطس' : 'ظاهري حديد IP65'
      })`,
      qty: 1,
      unit: 'صندوق',
    };
    grouped['din_rail'] = {
      label: `سكة DIN حديد مجلفن (${slotsPerRail} موديل لكل صف)`,
      qty: railCount,
      unit: 'سكة',
    };

    for (const m of modules) {
      const def = PANEL_MODULES_CATALOG[m.type];
      const key = `mod_${m.type}_${m.ratedAmps}`;
      if (!grouped[key]) {
        grouped[key] = {
          label: `${def.nameAr} (${m.ratedAmps}A)`,
          qty: 0,
          unit: 'قطعة',
        };
      }
      grouped[key].qty += 1;
    }

    if (hasNeutralBar) {
      grouped['neutral_bar'] = { label: 'مجمع بارد نحاسي مع عوازل (Neutral Bar)', qty: 1, unit: 'قطعة' };
    }
    if (hasEarthBar) {
      grouped['earth_bar'] = { label: 'مجمع إيرث نحاسي (Earth Bar)', qty: 1, unit: 'قطعة' };
    }
    if (hasCombBusbar) {
      grouped['comb_busbar'] = {
        label: `مشط باسبار نحاس للتوصيل بين الجوزات (${boardKind === 'industrial_3p' ? '3 فيز' : 'أحادي'})`,
        qty: railCount,
        unit: 'قطعة',
      };
    }

    const internalWireMeters = Math.max(4, Math.ceil(modules.length * 0.8));
    grouped['wire_internal_live'] = {
      label: `سلك ربط داخلي مرن حار ${boardKind === 'main_ats' || totalSlots >= 24 ? '10 ملم²' : '6 ملم²'} (أحمر/بني)`,
      qty: internalWireMeters,
      unit: 'متر',
    };
    grouped['wire_internal_neutral'] = {
      label: `سلك ربط داخلي مرن بارد ${boardKind === 'main_ats' || totalSlots >= 24 ? '10 ملم²' : '6 ملم²'} (أزرق)`,
      qty: Math.max(3, Math.ceil(internalWireMeters * 0.7)),
      unit: 'متر',
    };

    return Object.values(grouped);
  }, [boardKind, mountType, totalSlots, slotsPerRail, railCount, modules, hasNeutralBar, hasEarthBar, hasCombBusbar]);

  const handleTransferToPoints = () => {
    const now = Date.now();
    const singleBreakers = modules.filter((m) =>
      ['mcb_1p_10a', 'mcb_1p_16a', 'mcb_1p_20a', 'mcb_1p_25a', 'mcb_1p_32a'].includes(m.type)
    ).length;
    const hasAts = modules.some((m) => m.type === 'ats_changeover');
    const rccbCount = modules.filter((m) => m.type === 'rccb_2p' || m.type === 'rccb_4p').length;

    const entries: ProjectPointEntry[] = [
      {
        id: `pnl_box_${now}`,
        catalogId: hasAts ? 'pt_71' : 'pt_70',
        number: hasAts ? 71 : 70,
        nameAr: hasAts
          ? 'بنل+قاطع+تحويل+ميتر+مصباح إشارة'
          : 'بنل+قاطع+جهاز تحويل',
        quantity: 1,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: hasAts ? 25 : 18,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: titleAr,
      },
    ];

    if (singleBreakers > 0) {
      entries.push({
        id: `pnl_mcb_${now}`,
        catalogId: 'pt_24',
        number: 24,
        nameAr: 'جوزة مفردة داخل السيركت أو البنل',
        quantity: singleBreakers,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 2,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: titleAr,
      });
    }
    if (rccbCount > 0) {
      entries.push({
        id: `pnl_rccb_${now}`,
        catalogId: 'pt_76',
        number: 76,
        nameAr: 'إيرث داخل سيركت',
        quantity: rccbCount,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 10,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: titleAr,
      });
    }
    if (hasNeutralBar) {
      entries.push({
        id: `pnl_nb_${now}`,
        catalogId: 'pt_77',
        number: 77,
        nameAr: 'مجمع بارد الإيرث لكج',
        quantity: 1,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 6,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: titleAr,
      });
    }
    if (hasEarthBar) {
      entries.push({
        id: `pnl_eb_${now}`,
        catalogId: 'pt_78',
        number: 78,
        nameAr: 'مجمع الإيرث داخل السيركت',
        quantity: 1,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 5,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: titleAr,
      });
    }

    onTransferToPoints(entries);
  };

  const handleExportPng = () => {
    const w = 1080;
    const h = 420 + (bomItems.length + customAccessories.length) * 26;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px IBM Plex Sans Arabic, Tajawal, Arial';
    ctx.textAlign = 'right';
    ctx.fillText(`قائمة مواد وتوزيع: ${titleAr}`, w - 32, 42);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '14px IBM Plex Sans Arabic, Tajawal, Arial';
    ctx.fillText(
      `النوع: ${boardKind === 'home_db' ? 'بدي سيركت منزلي' : boardKind === 'main_ats' ? 'بنل تحويل ATS' : 'بنل 3 فيز'} · السعة: ${totalSlots} خط · الحمل المتوقع: ${analysis.diversityAmps}A`,
      w - 32,
      68
    );

    let y = 130;
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px IBM Plex Sans Arabic, Tajawal, Arial';
    ctx.fillText('1. القواطع وتوزيع الخطوط:', w - 32, y);
    y += 30;

    ctx.font = '14px IBM Plex Sans Arabic, Tajawal, Arial';
    modules.forEach((m, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
      ctx.fillRect(32, y - 18, w - 64, 24);
      ctx.fillStyle = '#1e293b';
      ctx.textAlign = 'right';
      ctx.fillText(
        `${idx + 1}. ${m.circuitName} — ${PANEL_MODULES_CATALOG[m.type].nameAr} (${m.ratedAmps}A / سلك ${m.wireMm2}mm²)`,
        w - 40,
        y
      );
      y += 24;
    });

    y += 22;
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px IBM Plex Sans Arabic, Tajawal, Arial';
    ctx.fillText('2. قائمة المواد المطلوبة للتركيب:', w - 32, y);
    y += 28;

    ctx.font = '14px IBM Plex Sans Arabic, Tajawal, Arial';
    [...bomItems, ...customAccessories.map((a) => ({ label: a.nameAr, qty: a.qty, unit: a.unitAr }))].forEach(
      (item, idx) => {
        ctx.fillStyle = idx % 2 === 0 ? '#f1f5f9' : '#ffffff';
        ctx.fillRect(32, y - 18, w - 64, 24);
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'right';
        ctx.fillText(`• ${item.label}`, w - 40, y);
        ctx.textAlign = 'left';
        ctx.fillText(`${item.qty} ${item.unit}`, 46, y);
        y += 24;
      }
    );

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, h - 46, w, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px IBM Plex Sans Arabic, Tajawal, Arial';
    ctx.textAlign = 'center';
    ctx.fillText(ATTRIBUTION_TEXT, w / 2, h - 18);

    const link = document.createElement('a');
    link.download = `panel_board_${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100">
      {/* Icon-Only Top Action Strip */}
      <div className="relative flex items-center justify-between gap-2 px-3 py-1.5 bg-white/95 dark:bg-[#222831] border-b border-blue-200/80 dark:border-[#303947] shrink-0 print:hidden z-30">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowPartsDrawer((s) => !s);
              setShowBoardMenu(false);
              setShowWarningsMenu(false);
            }}
            title="القواطع والقطع"
            className={`flex items-center justify-center w-9 h-9 rounded-xl border cursor-pointer transition-colors ${
              showPartsDrawer
                ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-[#2a3340]'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowBoardMenu((s) => !s);
                setShowWarningsMenu(false);
              }}
              title="نوع لوحة التوزيع والإعدادات (بدي سيركت / ATS / 3 فيز)"
              className={`flex items-center justify-center w-9 h-9 rounded-xl border cursor-pointer transition-colors ${
                showBoardMenu
                  ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                  : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-[#2a3340]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {showBoardMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowBoardMenu(false)}
                />
                <div className="absolute right-0 top-11 z-40 w-72 sm:w-80 rounded-2xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] shadow-2xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      إعدادات لوحة التوزيع
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowBoardMenu(false)}
                      className="p-1 rounded-lg text-slate-500 hover:bg-blue-50 dark:hover:bg-[#2a3340] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                      نوع اللوحة
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] p-1 rounded-xl text-xs font-bold">
                      {(
                        [
                          { id: 'home_db', label: 'بدي سيركت' },
                          { id: 'main_ats', label: 'تحويل ATS' },
                          { id: 'industrial_3p', label: '3 فيز' },
                        ] as { id: PanelBoardKind; label: string }[]
                      ).map((k) => (
                        <button
                          key={k.id}
                          type="button"
                          onClick={() => setBoardKind(k.id)}
                          className={`py-1.5 px-1 rounded-lg cursor-pointer transition-colors ${
                            boardKind === k.id
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-[#2a3340]'
                          }`}
                        >
                          {k.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      عدد الخطوط
                      <select
                        value={totalSlots}
                        onChange={(e) => setTotalSlots(Number(e.target.value) as 12 | 18 | 24 | 36)}
                        className="w-full mt-1 px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-blue-700 dark:text-blue-300"
                      >
                        <option value={12}>12 خط</option>
                        <option value={18}>18 خط</option>
                        <option value={24}>24 خط</option>
                        <option value={36}>36 خط</option>
                      </select>
                    </label>

                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      نوع التركيب
                      <select
                        value={mountType}
                        onChange={(e) => setMountType(e.target.value as 'flush' | 'surface_ip65')}
                        className="w-full mt-1 px-2.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-800 dark:text-slate-200"
                      >
                        <option value="flush">غاطس</option>
                        <option value="surface_ip65">ظاهري IP65</option>
                      </select>
                    </label>
                  </div>

                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                    اسم اللوحة
                    <input
                      type="text"
                      value={titleAr}
                      onChange={(e) => setTitleAr(e.target.value)}
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold text-slate-900 dark:text-white"
                      placeholder="لوحة توزيع..."
                    />
                  </label>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setShowBomDrawer((s) => !s);
              setShowBoardMenu(false);
              setShowWarningsMenu(false);
            }}
            title="قائمة المواد والتجهيزات"
            className={`relative flex items-center justify-center w-9 h-9 rounded-xl border cursor-pointer transition-colors ${
              showBomDrawer
                ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-[#2a3340]'
            }`}
          >
            <Package className="w-4 h-4" />
            {bomItems.length > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white text-[9px] font-mono-tech font-extrabold flex items-center justify-center">
                {bomItems.length}
              </span>
            )}
          </button>

          {/* Conditional Active Warnings & Notes Icon Button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowWarningsMenu((s) => !s);
                setShowBoardMenu(false);
              }}
              title={
                analysis.warnings.length > 0
                  ? `التحذيرات والملاحظات (${analysis.warnings.length})`
                  : 'الملاحظات والتحذيرات (سليم)'
              }
              aria-label="التحذيرات والملاحظات"
              className={`relative flex items-center justify-center w-9 h-9 rounded-xl border cursor-pointer transition-all ${
                analysis.warnings.length > 0
                  ? showWarningsMenu
                    ? 'bg-amber-500 border-amber-400 text-white shadow-md'
                    : 'bg-amber-500/15 dark:bg-amber-500/20 border-amber-500 text-amber-600 dark:text-amber-300 shadow-xs animate-pulse'
                  : showWarningsMenu
                  ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                  : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200/70 dark:border-[#303947] text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              {analysis.warnings.length > 0 && (
                <span className="absolute -top-1 -left-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-mono-tech font-extrabold flex items-center justify-center shadow-xs">
                  {analysis.warnings.length}
                </span>
              )}
            </button>

            {showWarningsMenu && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setShowWarningsMenu(false)}
                />
                <div className="absolute right-0 top-11 z-40 w-72 sm:w-80 rounded-2xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] shadow-2xl p-3.5 space-y-2.5 animate-popover-in">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-blue-100 dark:border-[#303947]">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <AlertTriangle
                        className={`w-4 h-4 ${
                          analysis.warnings.length > 0
                            ? 'text-amber-500'
                            : 'text-emerald-500'
                        }`}
                      />
                      <span>
                        {analysis.warnings.length > 0
                          ? `التحذيرات والملاحظات (${analysis.warnings.length})`
                          : 'التحذيرات والملاحظات'}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowWarningsMenu(false)}
                      className="p-1 rounded-lg text-slate-500 hover:bg-blue-50 dark:hover:bg-[#2a3340] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {analysis.warnings.length > 0 ? (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {analysis.warnings.map((w, i) => (
                        <div
                          key={i}
                          className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-700/70 text-amber-950 dark:text-amber-100 text-xs font-semibold flex items-start gap-2 leading-relaxed"
                        >
                          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300/70 dark:border-emerald-700/60 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2 leading-relaxed">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>توزيع اللوحة سليم ولا توجد تحذيرات أو ملاحظات حالياً.</span>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleTransferToPoints}
            disabled={modules.length === 0}
            title="ترحيل لحاسبة النقاط"
            className="flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleExportPng}
            title="حفظ صورة PNG"
            className="flex items-center justify-center w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            title="طباعة / PDF"
            className="flex items-center justify-center w-9 h-9 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-50 dark:hover:bg-[#2a3340] border border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Fullscreen Layout with Collapsible Side Drawers */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden print:block print:overflow-visible">
        {(showPartsDrawer || showBomDrawer) && (
          <div
            onClick={() => {
              setShowPartsDrawer(false);
              setShowBomDrawer(false);
            }}
            className="lg:hidden absolute inset-0 z-20 bg-slate-950/35 backdrop-blur-[1px] print:hidden"
          />
        )}

        {/* Right Side Dropdown Drawer (RTL): DIN Modules Palette */}
        {showPartsDrawer && (
        <aside
          className="absolute inset-y-0 right-0 z-30 lg:static w-80 max-w-[85vw] shrink-0 h-full bg-white dark:bg-[#222831] border-l border-blue-200 dark:border-[#303947] overflow-y-auto p-3.5 space-y-4 shadow-2xl lg:shadow-none print:hidden"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <LayoutGrid className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>القواطع والقطع</span>
            </h2>
            <div className="flex items-center gap-2">
              {modules.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setModules([]);
                    setSelectedModId(null);
                  }}
                  className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  تصفير
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowPartsDrawer(false)}
                className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 cursor-pointer"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {(['main', 'protection', 'branch', 'control'] as const).map((cat) => {
            const items = Object.values(PANEL_MODULES_CATALOG).filter(
              (m) => m.category === cat
            );
            const catStyle =
              'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300';

            return (
              <section key={cat} className={`p-2.5 rounded-2xl border space-y-2 ${catStyle}`}>
                <h3 className="text-xs font-extrabold px-1">
                  {PANEL_CATEGORY_LABELS[cat]}
                </h3>
                <div className="space-y-1.5">
                  {items.map((def) => (
                    <button
                      key={def.type}
                      type="button"
                      onClick={() => handleAddModule(def.type)}
                      className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-white dark:bg-[#222831] hover:bg-blue-50 dark:hover:bg-[#2a3340] border border-blue-200/80 dark:border-[#303947] hover:border-blue-500 text-right cursor-pointer transition-colors shadow-xs"
                    >
                      <span
                        style={{ backgroundColor: def.color }}
                        className="w-10 h-9 rounded-lg text-white font-mono-tech text-xs font-bold flex items-center justify-center shrink-0"
                      >
                        {def.shortCode}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {def.nameAr}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {def.dinWidthModules} خط · سلك {def.defaultWireMm2}mm²
                        </div>
                      </div>
                      <Plus className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </section>
            );
          })}

          {/* Essential Busbars Toggle */}
          <section className="p-3 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-2.5">
            <h3 className="text-xs font-extrabold text-blue-700 dark:text-blue-300">
              تجهيزات الربط الأساسية
            </h3>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={hasNeutralBar}
                onChange={(e) => setHasNeutralBar(e.target.checked)}
                className="accent-blue-600 w-4 h-4"
              />
              <span>مجمع البارد النحاسي (Neutral Bar)</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={hasEarthBar}
                onChange={(e) => setHasEarthBar(e.target.checked)}
                className="accent-emerald-600 w-4 h-4"
              />
              <span>مجمع الإيرث النحاسي (Earth Bar)</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={hasCombBusbar}
                onChange={(e) => setHasCombBusbar(e.target.checked)}
                className="accent-blue-600 w-4 h-4"
              />
              <span>مشط باسبار نحاس للقواطع (Busbar)</span>
            </label>
          </section>
        </aside>
        )}

        {/* Center Fullscreen Visual DIN-Rail Enclosure */}
        <main
          onTouchStart={pinchHandlers.onTouchStart}
          onTouchMove={pinchHandlers.onTouchMove}
          onTouchEnd={pinchHandlers.onTouchEnd}
          className="relative flex flex-1 w-full flex-col h-full bg-[#eef5ff] dark:bg-[#181c22] p-2.5 sm:p-4 overflow-auto items-center justify-start print:hidden"
        >
          {/* Zoom + Summary Strip */}
          <div className="w-full max-w-5xl flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-bold">
              <span>
                الخطوط المستخدمة:{' '}
                <strong className="font-mono-tech text-blue-700 dark:text-blue-400">
                  {usedModulesCount} / {totalSlots}
                </strong>
              </span>
              <span>·</span>
              <span>
                الحمل المتوقع:{' '}
                <strong className="font-mono-tech text-emerald-700 dark:text-emerald-400">
                  {analysis.diversityAmps} A
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-1 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-xl p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2a3340] text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <span className="px-1.5 text-xs font-mono-tech font-bold">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2a3340] text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2a3340] text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Visual Panel Enclosure Box */}
          <div
            style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
            className="w-full max-w-5xl rounded-2xl bg-slate-200 dark:bg-[#222831] border-4 border-slate-400 dark:border-[#394252] shadow-2xl p-4 sm:p-5 space-y-4 transition-transform"
          >
            {/* Enclosure Header + Top Copper Busbars (Neutral & Earth) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-300 dark:border-[#303947]">
              <div>
                <div className="text-sm font-extrabold text-slate-900 dark:text-white">{titleAr}</div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  {mountType === 'flush' ? 'علبة غاطسة PVC/معدن' : 'لوحة حديد ظاهرية IP65'} · {totalSlots} خط
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {hasNeutralBar && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-100 dark:bg-sky-950/60 border border-sky-400 dark:border-sky-700">
                    <span className="text-xs font-bold text-sky-900 dark:text-sky-300">مجمع بارد N</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((d) => (
                        <span
                          key={d}
                          className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-amber-700"
                        />
                      ))}
                    </div>
                  </div>
                )}
                {hasEarthBar && (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-400 dark:border-emerald-700">
                    <span className="text-xs font-bold text-emerald-900 dark:text-emerald-300">مجمع إيرث PE</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((d) => (
                        <span
                          key={d}
                          className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-amber-700"
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* DIN Rails */}
            <div className="space-y-4">
              {Array.from({ length: railCount }).map((_, rIdx) => {
                const railMods = modules.filter((m) => m.railIndex === rIdx);
                return (
                  <div
                    key={rIdx}
                    className="relative rounded-xl bg-slate-100 dark:bg-[#191f28] border border-slate-300 dark:border-[#303947] p-3 min-h-[150px]"
                  >
                    <div className="flex items-center justify-between mb-2 text-xs text-slate-600 dark:text-slate-400 font-bold">
                      <span>الصف رقم {rIdx + 1} (سكة DIN)</span>
                      {hasCombBusbar && (
                        <span className="text-amber-700 dark:text-amber-400 font-mono-tech">
                          ══ مشط باسبار نحاس ══
                        </span>
                      )}
                    </div>

                    {/* Metallic DIN Rail Backing Strip */}
                    <div className="relative flex flex-wrap items-stretch gap-1.5 py-2.5 px-2 rounded-lg bg-gradient-to-b from-slate-400/50 via-slate-300/60 to-slate-400/50 dark:from-slate-700/40 dark:via-slate-600/50 dark:to-slate-700/40 border-y border-slate-500 min-h-[112px]">
                      {railMods.length === 0 ? (
                        <div className="w-full flex items-center justify-center text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-400">
                          سكة فارغة — اختر قاطعاً من المكتبة لإضافته هنا
                        </div>
                      ) : (
                        railMods.map((mod) => {
                          const def = PANEL_MODULES_CATALOG[mod.type];
                          const isSel = selectedModId === mod.id;
                          const widthPx = def.dinWidthModules * 54;
                          return (
                            <div
                              key={mod.id}
                              onClick={() => setSelectedModId(mod.id)}
                              style={{ minWidth: `${widthPx}px` }}
                              className={`flex flex-col justify-between rounded-lg bg-slate-100 text-slate-900 p-1.5 border-2 cursor-pointer transition-all select-none shadow-sm ${
                                isSel
                                  ? 'border-blue-500 ring-2 ring-blue-400/60 scale-[1.02]'
                                  : 'border-slate-400 hover:border-blue-500'
                              }`}
                            >
                              {/* Top Screw Terminal + Code */}
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  style={{ backgroundColor: def.color }}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-mono-tech font-bold text-white"
                                >
                                  {def.shortCode}
                                </span>
                                <span className="w-2.5 h-2.5 rounded-full bg-slate-700 border border-slate-400" />
                              </div>

                              {/* Rating + Toggle Switch Lever */}
                              <div className="my-1 flex flex-col items-center gap-1">
                                <span className="font-mono-tech text-xs font-extrabold text-slate-800">
                                  {mod.ratedAmps}A
                                </span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setModules((prev) =>
                                      prev.map((x) =>
                                        x.id === mod.id ? { ...x, on: !x.on } : x
                                      )
                                    );
                                  }}
                                  className={`w-full py-0.5 rounded text-[10px] font-bold text-white cursor-pointer ${
                                    mod.on ? 'bg-red-600' : 'bg-emerald-700'
                                  }`}
                                >
                                  {mod.on ? 'ON' : 'OFF'}
                                </button>
                              </div>

                              {/* Circuit Label */}
                              <div className="text-[10px] font-bold text-slate-800 text-center truncate max-w-[125px]">
                                {mod.circuitName}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {boardKind === 'industrial_3p' && (
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-300 dark:border-[#303947] text-center text-xs">
                <div className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60">
                  <div className="text-xs font-bold text-amber-800 dark:text-amber-300">طور L1</div>
                  <div className="font-mono-tech text-sm font-extrabold text-slate-900 dark:text-white">{analysis.phaseAmps.L1} A</div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700/60">
                  <div className="text-xs font-bold text-rose-800 dark:text-rose-300">طور L2</div>
                  <div className="font-mono-tech text-sm font-extrabold text-slate-900 dark:text-white">{analysis.phaseAmps.L2} A</div>
                </div>
                <div className="p-2.5 rounded-xl bg-blue-100 dark:bg-blue-950/40 border border-blue-300 dark:border-blue-700/60">
                  <div className="text-xs font-bold text-blue-800 dark:text-blue-300">طور L3</div>
                  <div className="font-mono-tech text-sm font-extrabold text-slate-900 dark:text-white">{analysis.phaseAmps.L3} A</div>
                </div>
              </div>
            )}
          </div>

          {/* Compact Floating Quick Editor when a Breaker is Selected */}
          {selectedMod && (
            <div className="w-full max-w-5xl mt-3 p-3.5 rounded-2xl bg-white dark:bg-[#222831] border border-blue-300 dark:border-blue-800/70 shadow-lg space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-extrabold text-blue-700 dark:text-blue-300 truncate">
                  {PANEL_MODULES_CATALOG[selectedMod.type].nameAr}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setModules((prev) => prev.filter((x) => x.id !== selectedMod.id));
                      setSelectedModId(null);
                    }}
                    className="text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    حذف
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedModId(null)}
                    className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-500 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold">
                <label className="col-span-2 sm:col-span-1 text-slate-700 dark:text-slate-300">
                  تسمية الخط
                  <input
                    type="text"
                    value={selectedMod.circuitName}
                    onChange={(e) =>
                      setModules((prev) =>
                        prev.map((x) =>
                          x.id === selectedMod.id ? { ...x, circuitName: e.target.value } : x
                        )
                      )
                    }
                    className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white"
                  />
                </label>
                <label className="text-slate-700 dark:text-slate-300">
                  الأمبير (A)
                  <input
                    type="number"
                    min={1}
                    max={250}
                    value={selectedMod.ratedAmps}
                    onChange={(e) =>
                      setModules((prev) =>
                        prev.map((x) =>
                          x.id === selectedMod.id
                            ? { ...x, ratedAmps: Math.max(1, Number(e.target.value)) }
                            : x
                        )
                      )
                    }
                    className="w-full mt-1 px-2 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  />
                </label>
                <label className="text-slate-700 dark:text-slate-300">
                  مقطع السلك
                  <select
                    value={selectedMod.wireMm2}
                    onChange={(e) =>
                      setModules((prev) =>
                        prev.map((x) =>
                          x.id === selectedMod.id ? { ...x, wireMm2: Number(e.target.value) } : x
                        )
                      )
                    }
                    className="w-full mt-1 px-1.5 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  >
                    {[1.5, 2.5, 4, 6, 10, 16, 25].map((mm) => (
                      <option key={mm} value={mm}>
                        {mm}mm²
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-slate-700 dark:text-slate-300">
                  الصف (DIN)
                  <select
                    value={selectedMod.railIndex}
                    onChange={(e) =>
                      setModules((prev) =>
                        prev.map((x) =>
                          x.id === selectedMod.id
                            ? { ...x, railIndex: Number(e.target.value) }
                            : x
                        )
                      )
                    }
                    className="w-full mt-1 px-1.5 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white"
                  >
                    {Array.from({ length: railCount }).map((_, rIdx) => (
                      <option key={rIdx} value={rIdx}>
                        صف {rIdx + 1}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}
        </main>

        {/* Left Side Dropdown Drawer (RTL): Materials List (BOM) */}
        <aside
          className={`${
            showBomDrawer ? 'block' : 'hidden print:block'
          } absolute inset-y-0 left-0 z-30 lg:static w-84 xl:w-96 max-w-[88vw] shrink-0 h-full bg-white dark:bg-[#222831] border-r border-blue-200 dark:border-[#303947] overflow-y-auto p-3.5 space-y-4 shadow-2xl lg:shadow-none print:w-full print:bg-white print:text-slate-900`}
        >
          <div className="flex items-center justify-between print:hidden">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>قائمة المواد</span>
            </h2>
            <button
              type="button"
              onClick={() => setShowBomDrawer(false)}
              className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 cursor-pointer"
              title="إغلاق"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {/* Selected Module Settings */}
          {selectedMod && (
            <div className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-300 dark:border-blue-800/70 space-y-3 print:hidden">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-blue-700 dark:text-blue-300">
                  {PANEL_MODULES_CATALOG[selectedMod.type].nameAr}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setModules((prev) => prev.filter((x) => x.id !== selectedMod.id));
                    setSelectedModId(null);
                  }}
                  className="text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  حذف
                </button>
              </div>

              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                تسمية الخط (تُكتب على اللوحة):
                <input
                  type="text"
                  value={selectedMod.circuitName}
                  onChange={(e) =>
                    setModules((prev) =>
                      prev.map((x) =>
                        x.id === selectedMod.id ? { ...x, circuitName: e.target.value } : x
                      )
                    )
                  }
                  className="w-full mt-1 px-3 py-1.5 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white text-xs sm:text-sm font-bold"
                />
              </label>

              <div className="grid grid-cols-3 gap-2 text-xs font-bold">
                <label className="text-slate-700 dark:text-slate-300">
                  الأمبير (A)
                  <input
                    type="number"
                    min={1}
                    max={250}
                    value={selectedMod.ratedAmps}
                    onChange={(e) =>
                      setModules((prev) =>
                        prev.map((x) =>
                          x.id === selectedMod.id
                            ? { ...x, ratedAmps: Math.max(1, Number(e.target.value)) }
                            : x
                        )
                      )
                    }
                    className="w-full mt-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  />
                </label>

                <label className="text-slate-700 dark:text-slate-300">
                  مقطع السلك
                  <select
                    value={selectedMod.wireMm2}
                    onChange={(e) =>
                      setModules((prev) =>
                        prev.map((x) =>
                          x.id === selectedMod.id ? { ...x, wireMm2: Number(e.target.value) } : x
                        )
                      )
                    }
                    className="w-full mt-1 px-1.5 py-1.5 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white font-mono-tech"
                  >
                    {[1.5, 2.5, 4, 6, 10, 16, 25].map((mm) => (
                      <option key={mm} value={mm}>
                        {mm}mm²
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-slate-700 dark:text-slate-300">
                  الصف (DIN)
                  <select
                    value={selectedMod.railIndex}
                    onChange={(e) =>
                      setModules((prev) =>
                        prev.map((x) =>
                          x.id === selectedMod.id
                            ? { ...x, railIndex: Number(e.target.value) }
                            : x
                        )
                      )
                    }
                    className="w-full mt-1 px-1.5 py-1.5 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-slate-900 dark:text-white"
                  >
                    {Array.from({ length: railCount }).map((_, rIdx) => (
                      <option key={rIdx} value={rIdx}>
                        صف {rIdx + 1}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>
          )}

          {/* Auto BOM Section */}
          <section className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-blue-700 dark:text-blue-300 print:text-slate-900 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>المواد المطلوبة لتركيب البنل</span>
              </h3>
              <span className="text-xs font-mono-tech font-bold text-blue-600 dark:text-blue-300">
                {bomItems.length} بند
              </span>
            </div>

            <div className="space-y-1.5 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-xl p-3 text-xs sm:text-sm print:bg-slate-50 print:border-slate-300">
              {bomItems.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 py-1.5 border-b border-blue-100 dark:border-[#303947] last:border-0"
                >
                  <span className="text-slate-800 dark:text-slate-200 print:text-slate-800">{item.label}</span>
                  <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400 print:text-slate-900 shrink-0">
                    {item.qty} {item.unit}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Essential Installation Accessories Checklist */}
          <section className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-2.5">
            <h3 className="text-sm font-extrabold text-emerald-700 dark:text-emerald-300 print:text-slate-900 flex items-center gap-1.5">
              <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>ملحقات ومواد التثبيت والربط</span>
            </h3>

            <div className="space-y-1.5">
              {customAccessories.map((acc) => (
                <label
                  key={acc.id}
                  className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border text-xs sm:text-sm cursor-pointer ${
                    acc.checked
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-700 text-emerald-900 dark:text-emerald-100'
                      : 'bg-white dark:bg-[#222831] border-blue-200/80 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="checkbox"
                      checked={acc.checked}
                      onChange={() =>
                        setCustomAccessories((prev) =>
                          prev.map((x) =>
                            x.id === acc.id ? { ...x, checked: !x.checked } : x
                          )
                        )
                      }
                      className="accent-emerald-600 w-4 h-4 shrink-0"
                    />
                    <span className="truncate font-semibold">{acc.nameAr}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono-tech font-bold text-slate-700 dark:text-slate-300">
                      {acc.qty} {acc.unitAr}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setCustomAccessories((prev) => prev.filter((x) => x.id !== acc.id));
                      }}
                      className="text-slate-400 hover:text-red-500 print:hidden cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </label>
              ))}
            </div>

            {/* Add custom material to Panel BOM */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newAccName.trim()) return;
                setCustomAccessories((prev) => [
                  ...prev,
                  {
                    id: `acc_${Date.now()}`,
                    nameAr: newAccName.trim(),
                    qty: Math.max(1, newAccQty),
                    unitAr: newAccUnit.trim() || 'قطعة',
                    checked: false,
                  },
                ]);
                setNewAccName('');
                setNewAccQty(1);
              }}
              className="grid grid-cols-6 gap-1.5 pt-1 print:hidden"
            >
              <input
                type="text"
                value={newAccName}
                onChange={(e) => setNewAccName(e.target.value)}
                placeholder="أضف مادة أخرى..."
                className="col-span-3 px-2.5 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs text-slate-900 dark:text-white"
              />
              <input
                type="number"
                min={1}
                value={newAccQty}
                onChange={(e) => setNewAccQty(Math.max(1, Number(e.target.value)))}
                className="col-span-1 px-1.5 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs text-slate-900 dark:text-white font-mono-tech text-center"
              />
              <input
                type="text"
                value={newAccUnit}
                onChange={(e) => setNewAccUnit(e.target.value)}
                placeholder="وحدة"
                className="col-span-1 px-1.5 py-2 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-xs text-slate-900 dark:text-white text-center"
              />
              <button
                type="submit"
                className="col-span-1 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
          </section>

          {analysis.warnings.length === 0 && modules.length > 0 && (
            <div className="p-3 rounded-xl bg-emerald-100 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700/70 text-emerald-900 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>توزيع اللوحة سليم ويحتوي على الحماية ومجمعات البارد والإيرث.</span>
            </div>
          )}

          <div className="hidden print:block text-center text-xs font-bold text-slate-900 pt-4 border-t border-slate-300">
            {ATTRIBUTION_TEXT}
          </div>
        </aside>
      </div>
    </div>
  );
};
