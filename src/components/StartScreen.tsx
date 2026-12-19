import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Calculator,
  Check,
  ChevronLeft,
  Clock,
  Cpu,
  Download,
  FilePlus2,
  FolderOpen,
  Gauge,
  GraduationCap,
  Grid,
  Home,
  LayoutGrid,
  LogIn,
  LogOut,
  Moon,
  Move,
  Package,
  Phone,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  StickyNote,
  Sun,
  Trash2,
  Upload,
  User as UserIcon,
  Users,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { EXERCISES } from '../data/exercises';
import { PANEL_EXAMPLES } from '../data/panelPresets';
import { PLC_EXERCISES } from '../data/plcExercises';
import { SOLAR_BUILDER_EXAMPLES } from '../data/solarPresets';
import {
  AppSectionId,
  SavedProjectMeta,
  SECTION_NAMES_AR,
} from '../utils/projectStore';
import {
  exportAllWorkshopBackup,
  importAllWorkshopBackup,
  loadWorkshopSettings,
  WorkshopSettings,
} from '../utils/workshopSettings';
import type { BottomNavTab } from './BottomTaskBar';
import { SwipeableSavedProjectCard } from './SwipeableSavedProjectCard';
import { PWAInstallBanner, PWAStatusSettingsCard } from '../utils/pwaManager';

export type { BottomNavTab };

const SECTION_ORDER_STORAGE_KEY = 'electrician_section_order_v1';

export type CircuitBranchId = 'residential' | 'industrial' | 'panel';

export interface StartLaunchAction {
  section: AppSectionId;
  mode: 'new' | 'example' | 'saved' | 'plc_course' | 'resume';
  exampleId?: string;
  panelPresetId?: string;
  circuitCategory?: 'residential' | 'industrial';
  savedProject?: SavedProjectMeta;
}

interface StartScreenProps {
  activeTab: BottomNavTab;
  onChangeTab: (tab: BottomNavTab) => void;
  showCircuitsHub: boolean;
  onSetShowCircuitsHub: (open: boolean) => void;
  recentProjects: SavedProjectMeta[];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onLaunch: (action: StartLaunchAction) => void;
  onDeleteProject: (id: string) => void;
  favoriteSections: AppSectionId[];
  favoriteProjectIds: string[];
  onToggleFavoriteSection: (id: AppSectionId, e?: React.MouseEvent) => void;
  onToggleFavoriteProject: (id: string, e?: React.MouseEvent) => void;
  authUser: User | null;
  authReady: boolean;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveOwnerCloudProfile: (settings: WorkshopSettings) => Promise<void>;
  settings: WorkshopSettings;
  onUpdateSettings: (next: WorkshopSettings) => void;
  onBackupRestored?: () => void;
  trashTotalCount?: number;
  trashExpiringCount?: number;
  onOpenRecycleBin?: () => void;
}

const DEFAULT_ORDER: AppSectionId[] = [
  'circuits',
  'plc',
  'solar',
  'points',
  'ceiling',
  'inventory',
  'calculator',
  'ledger',
  'clients',
  'notes',
  'faults',
];

const SECTION_CARDS: {
  id: AppSectionId;
  titleAr: string;
  subtitleAr: string;
  hasExamples: boolean;
  directLaunch?: boolean;
  iconHaloLight: string;
  iconHaloDark: string;
  iconBadgeClass: string;
  accentBtnClass: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'circuits',
    titleAr: 'الدوائر الكهربائية',
    subtitleAr: 'منزلية · مخططات · لوحة توزيع',
    hasExamples: true,
    iconHaloLight: 'bg-orange-50/90 shadow-[0_6px_18px_rgba(249,115,22,0.16)]',
    iconHaloDark: 'bg-orange-500/12 shadow-[0_6px_18px_rgba(249,115,22,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-[0_4px_12px_rgba(234,88,12,0.35)]',
    accentBtnClass: 'bg-gradient-to-l from-teal-600 via-emerald-500 to-cyan-500 hover:brightness-105',
    icon: <Zap className="w-5 h-5" />,
  },
  {
    id: 'plc',
    titleAr: 'التحكم PLC',
    subtitleAr: 'سلم لادر ودورة تعليمية',
    hasExamples: true,
    directLaunch: true,
    iconHaloLight: 'bg-emerald-50/90 shadow-[0_6px_18px_rgba(16,185,129,0.16)]',
    iconHaloDark: 'bg-emerald-500/12 shadow-[0_6px_18px_rgba(16,185,129,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-[0_4px_12px_rgba(13,148,136,0.35)]',
    accentBtnClass: 'bg-emerald-600 hover:bg-emerald-500',
    icon: <Cpu className="w-5 h-5" />,
  },
  {
    id: 'solar',
    titleAr: 'الطاقة الشمسية',
    subtitleAr: 'ألواح · إنفرتر · بطاريات',
    hasExamples: true,
    directLaunch: true,
    iconHaloLight: 'bg-amber-50/90 shadow-[0_6px_18px_rgba(245,158,11,0.16)]',
    iconHaloDark: 'bg-amber-500/12 shadow-[0_6px_18px_rgba(245,158,11,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-[0_4px_12px_rgba(217,119,6,0.35)]',
    accentBtnClass: 'bg-amber-600 hover:bg-amber-500',
    icon: <Sun className="w-5 h-5" />,
  },
  {
    id: 'points',
    titleAr: 'حاسبة النقاط',
    subtitleAr: 'بنود العمل وكشف الحساب',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-rose-50/90 shadow-[0_6px_18px_rgba(244,63,94,0.16)]',
    iconHaloDark: 'bg-rose-500/12 shadow-[0_6px_18px_rgba(244,63,94,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-rose-400 to-pink-600 text-white shadow-[0_4px_12px_rgba(225,29,72,0.32)]',
    accentBtnClass: 'bg-rose-600 hover:bg-rose-500',
    icon: <Calculator className="w-5 h-5" />,
  },
  {
    id: 'ceiling',
    titleAr: 'السقف 360°',
    subtitleAr: 'توزيع الأنابيب والمعاينة',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-indigo-50/90 shadow-[0_6px_18px_rgba(99,102,241,0.16)]',
    iconHaloDark: 'bg-indigo-500/12 shadow-[0_6px_18px_rgba(99,102,241,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-indigo-400 to-blue-600 text-white shadow-[0_4px_12px_rgba(79,70,229,0.35)]',
    accentBtnClass: 'bg-indigo-600 hover:bg-indigo-500',
    icon: <Grid className="w-5 h-5" />,
  },
  {
    id: 'calculator',
    titleAr: 'أدوات الكهربائي',
    subtitleAr: 'الكيبل · أوم · الجداول',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-sky-50/90 shadow-[0_6px_18px_rgba(14,165,233,0.16)]',
    iconHaloDark: 'bg-sky-500/12 shadow-[0_6px_18px_rgba(14,165,233,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-[0_4px_12px_rgba(2,132,199,0.35)]',
    accentBtnClass: 'bg-sky-600 hover:bg-sky-500',
    icon: <Gauge className="w-5 h-5" />,
  },
  {
    id: 'ledger',
    titleAr: 'الديون والحسابات',
    subtitleAr: 'لي وعليّ والتسديدات',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-blue-50/90 shadow-[0_6px_18px_rgba(37,99,235,0.16)]',
    iconHaloDark: 'bg-blue-500/12 shadow-[0_6px_18px_rgba(37,99,235,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-[0_4px_12px_rgba(37,99,235,0.35)]',
    accentBtnClass: 'bg-blue-600 hover:bg-blue-500',
    icon: <Wallet className="w-5 h-5" />,
  },
  {
    id: 'clients',
    titleAr: 'الزبائن',
    subtitleAr: 'ملفات السقف والنقاط',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-cyan-50/90 shadow-[0_6px_18px_rgba(6,182,212,0.16)]',
    iconHaloDark: 'bg-cyan-500/12 shadow-[0_6px_18px_rgba(6,182,212,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-cyan-400 to-teal-600 text-white shadow-[0_4px_12px_rgba(8,145,178,0.35)]',
    accentBtnClass: 'bg-cyan-600 hover:bg-cyan-500',
    icon: <Users className="w-5 h-5" />,
  },
  {
    id: 'inventory',
    titleAr: 'الجرد',
    subtitleAr: 'المخزن · المطلوب · المشاريع',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-teal-50/90 shadow-[0_6px_18px_rgba(20,184,166,0.16)]',
    iconHaloDark: 'bg-teal-500/12 shadow-[0_6px_18px_rgba(20,184,166,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-teal-400 to-emerald-600 text-white shadow-[0_4px_12px_rgba(13,148,136,0.35)]',
    accentBtnClass: 'bg-teal-600 hover:bg-teal-500',
    icon: <Package className="w-5 h-5" />,
  },
  {
    id: 'notes',
    titleAr: 'الملاحظات',
    subtitleAr: 'نصوص · قوائم · قياسات · صور',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-yellow-50/90 shadow-[0_6px_18px_rgba(234,179,8,0.18)]',
    iconHaloDark: 'bg-yellow-500/12 shadow-[0_6px_18px_rgba(234,179,8,0.14)]',
    iconBadgeClass: 'bg-gradient-to-br from-yellow-400 to-amber-500 text-white shadow-[0_4px_12px_rgba(217,119,6,0.35)]',
    accentBtnClass: 'bg-amber-600 hover:bg-amber-500',
    icon: <StickyNote className="w-5 h-5" />,
  },
  {
    id: 'faults',
    titleAr: 'الأعطال الكهربائية',
    subtitleAr: '26 عطل · تشخيص · حلول',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-red-50/90 shadow-[0_6px_18px_rgba(239,68,68,0.16)]',
    iconHaloDark: 'bg-red-500/12 shadow-[0_6px_18px_rgba(239,68,68,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-red-500 to-orange-600 text-white shadow-[0_4px_12px_rgba(220,38,38,0.35)]',
    accentBtnClass: 'bg-red-600 hover:bg-red-500',
    icon: <Wrench className="w-5 h-5" />,
  },
];

export const StartScreen: React.FC<StartScreenProps> = ({
  activeTab,
  onChangeTab,
  showCircuitsHub,
  onSetShowCircuitsHub,
  recentProjects,
  theme,
  onToggleTheme,
  onLaunch,
  onDeleteProject,
  favoriteSections,
  favoriteProjectIds,
  onToggleFavoriteSection,
  onToggleFavoriteProject,
  authUser,
  authReady,
  onSignInGoogle,
  onSignOut,
  onSaveOwnerCloudProfile,
  settings,
  onUpdateSettings,
  onBackupRestored,
  trashTotalCount = 0,
  trashExpiringCount = 0,
  onOpenRecycleBin,
}) => {
  const [activeBranch, setActiveBranch] = useState<CircuitBranchId>('residential');

  const [selectedSection, setSelectedSection] = useState<AppSectionId | null>(null);
  const [popoverPos, setPopoverPos] = useState<{
    top: number;
    left: number;
    arrowOffset: number;
  } | null>(null);
  const [subPicker, setSubPicker] = useState<'none' | 'examples' | 'saved'>('none');

  // Long-press context menu & free floating drag state
  const [contextMenuCardId, setContextMenuCardId] = useState<AppSectionId | null>(null);
  const [floatingMoveId, setFloatingMoveId] = useState<AppSectionId | null>(null);
  const [floatingDragPos, setFloatingDragPos] = useState<{ x: number; y: number } | null>(null);
  const [isActivelyDragging, setIsActivelyDragging] = useState(false);

  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tappedCardId, setTappedCardId] = useState<AppSectionId | null>(null);

  // Local draft for Settings form
  const [draftSettings, setDraftSettings] = useState<WorkshopSettings>(settings);
  const [authBusy, setAuthBusy] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  const isSettingsDirty = useMemo(
    () =>
      draftSettings.ownerDisplayName !== settings.ownerDisplayName ||
      draftSettings.workshopName !== settings.workshopName ||
      draftSettings.ownerPhone !== settings.ownerPhone ||
      draftSettings.defaultPaperSize !== settings.defaultPaperSize ||
      draftSettings.defaultPointPrice !== settings.defaultPointPrice ||
      draftSettings.currencyLabel !== settings.currencyLabel ||
      draftSettings.showQuickFab !== settings.showQuickFab,
    [draftSettings, settings]
  );

  const gridRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Partial<Record<AppSectionId, HTMLDivElement | null>>>({});
  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number; cardId: AppSectionId } | null>(null);
  const suppressNextClickRef = useRef(false);

  const [sectionOrder, setSectionOrder] = useState<AppSectionId[]>(() => {
    try {
      const saved = localStorage.getItem(SECTION_ORDER_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as AppSectionId[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter((id) => DEFAULT_ORDER.includes(id));
          const missing = DEFAULT_ORDER.filter((id) => !valid.includes(id));
          return [...valid, ...missing];
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_ORDER;
  });

  useEffect(() => {
    try {
      localStorage.setItem(SECTION_ORDER_STORAGE_KEY, JSON.stringify(sectionOrder));
    } catch {
      // ignore
    }
  }, [sectionOrder]);

  useEffect(() => {
    if (!selectedSection) return;
    const handleDocClick = () => {
      setSelectedSection(null);
      setPopoverPos(null);
    };
    window.addEventListener('click', handleDocClick);
    return () => window.removeEventListener('click', handleDocClick);
  }, [selectedSection]);

  const orderedCards = useMemo(() => {
    const byId = new Map(SECTION_CARDS.map((c) => [c.id, c]));
    const full = sectionOrder
      .map((id) => byId.get(id))
      .filter((c): c is (typeof SECTION_CARDS)[number] => Boolean(c));
    const q = searchQuery.trim().toLowerCase();
    if (!q) return full;
    return full.filter(
      (c) =>
        c.titleAr.toLowerCase().includes(q) ||
        c.subtitleAr.toLowerCase().includes(q)
    );
  }, [sectionOrder, searchQuery]);

  const filteredRecent = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return recentProjects;
    return recentProjects.filter(
      (p) =>
        p.nameAr.toLowerCase().includes(q) ||
        (p.customerName ?? '').toLowerCase().includes(q) ||
        SECTION_NAMES_AR[p.section].toLowerCase().includes(q) ||
        p.summaryAr.toLowerCase().includes(q)
    );
  }, [recentProjects, searchQuery]);

  const favoriteProjectList = useMemo(
    () => recentProjects.filter((p) => favoriteProjectIds.includes(p.id)),
    [recentProjects, favoriteProjectIds]
  );

  const favoriteSectionCards = useMemo(
    () => SECTION_CARDS.filter((c) => favoriteSections.includes(c.id)),
    [favoriteSections]
  );

  const swapSectionOrder = (fromId: AppSectionId, toId: AppSectionId) => {
    if (fromId === toId) return;
    setSectionOrder((prev) => {
      const fromIdx = prev.indexOf(fromId);
      const toIdx = prev.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [removed] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, removed);
      return next;
    });
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleCardPointerDown = (
    cardId: AppSectionId,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // If this card is currently unlocked as floating move card, dragging anywhere moves it smoothly
    if (floatingMoveId === cardId) {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setIsActivelyDragging(true);
      setFloatingDragPos({ x: e.clientX, y: e.clientY });
      pressOriginRef.current = { x: e.clientX, y: e.clientY, cardId };
      return;
    }

    // If another card is floating and user taps a target slot, drop there immediately
    if (floatingMoveId && floatingMoveId !== cardId) {
      swapSectionOrder(floatingMoveId, cardId);
      setFloatingMoveId(null);
      setFloatingDragPos(null);
      setIsActivelyDragging(false);
      suppressNextClickRef.current = true;
      return;
    }

    clearLongPressTimer();
    pressOriginRef.current = { x: e.clientX, y: e.clientY, cardId };
    longPressTimerRef.current = window.setTimeout(() => {
      suppressNextClickRef.current = true;
      setSelectedSection(null);
      setPopoverPos(null);
      setContextMenuCardId(cardId);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate(25);
        } catch {
          // ignore
        }
      }
    }, 450);
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (floatingMoveId && isActivelyDragging) {
      setFloatingDragPos({ x: e.clientX, y: e.clientY });
      // Hit test against other cards bounding boxes for live smooth swapping
      for (const candidate of orderedCards) {
        if (candidate.id === floatingMoveId) continue;
        const el = cardRefs.current[candidate.id];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (
          e.clientX >= r.left &&
          e.clientX <= r.right &&
          e.clientY >= r.top &&
          e.clientY <= r.bottom
        ) {
          swapSectionOrder(floatingMoveId, candidate.id);
          break;
        }
      }
      return;
    }

    if (pressOriginRef.current) {
      const dx = Math.abs(e.clientX - pressOriginRef.current.x);
      const dy = Math.abs(e.clientY - pressOriginRef.current.y);
      if (dx > 10 || dy > 10) {
        clearLongPressTimer();
      }
    }
  };

  const handleCardPointerUpOrCancel = () => {
    clearLongPressTimer();
    pressOriginRef.current = null;
    if (isActivelyDragging) {
      setIsActivelyDragging(false);
      setFloatingDragPos(null);
      setFloatingMoveId(null);
      suppressNextClickRef.current = true;
    }
  };

  const resetOrder = () => {
    setSectionOrder(DEFAULT_ORDER);
    setSettingsMsg('تمت استعادة ترتيب الأقسام الافتراضي');
    window.setTimeout(() => setSettingsMsg(null), 2200);
  };

  const sectionMeta = selectedSection
    ? SECTION_CARDS.find((c) => c.id === selectedSection) ?? null
    : null;

  const sectionSavedProjects = selectedSection
    ? recentProjects.filter((p) => p.section === selectedSection)
    : [];

  const getExamplesForSection = (sec: AppSectionId): { id: string; titleAr: string }[] => {
    if (sec === 'circuits') return EXERCISES.map((e) => ({ id: e.id, titleAr: e.titleAr }));
    if (sec === 'plc') return PLC_EXERCISES.map((e) => ({ id: e.id, titleAr: e.titleAr }));
    if (sec === 'solar') return SOLAR_BUILDER_EXAMPLES.map((e) => ({ id: e.id, titleAr: e.titleAr }));
    return [];
  };

  const handleOpenCard = (sec: AppSectionId, e: React.MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (floatingMoveId) {
      if (floatingMoveId !== sec) {
        swapSectionOrder(floatingMoveId, sec);
      }
      setFloatingMoveId(null);
      setFloatingDragPos(null);
      setIsActivelyDragging(false);
      return;
    }
    setTappedCardId(sec);
    window.setTimeout(() => setTappedCardId((cur) => (cur === sec ? null : cur)), 280);

    // Circuits opens the 3-Branch Intermediate Hub Screen as requested
    if (sec === 'circuits') {
      setSelectedSection(null);
      setPopoverPos(null);
      window.setTimeout(() => onSetShowCircuitsHub(true), 90);
      return;
    }

    const meta = SECTION_CARDS.find((c) => c.id === sec);
    if (meta?.directLaunch) {
      window.setTimeout(() => onLaunch({ section: sec, mode: 'resume' }), 90);
      return;
    }

    if (selectedSection === sec) {
      setSelectedSection(null);
      setPopoverPos(null);
      return;
    }

    const cardRect = e.currentTarget.getBoundingClientRect();
    const gridRect = gridRef.current?.getBoundingClientRect();
    if (gridRect) {
      const boxWidth = 246;
      const cardCenterX = cardRect.left + cardRect.width / 2 - gridRect.left;
      const maxLeft = Math.max(0, gridRect.width - boxWidth);
      const rawLeft = cardCenterX - boxWidth / 2;
      const clampedLeft = Math.max(0, Math.min(maxLeft, rawLeft));
      const top = cardRect.bottom - gridRect.top + (gridRef.current?.scrollTop ?? 0) + 8;
      const arrowOffset = Math.max(18, Math.min(boxWidth - 18, cardCenterX - clampedLeft));
      setPopoverPos({ top, left: clampedLeft, arrowOffset });
    } else {
      setPopoverPos({ top: 100, left: 0, arrowOffset: 120 });
    }

    setSelectedSection(sec);
    setSubPicker('none');
  };

  const formatTime = (ts: number) => {
    try {
      return new Date(ts).toLocaleDateString('ar-IQ', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(draftSettings);
    if (authUser) {
      try {
        await onSaveOwnerCloudProfile(draftSettings);
        setSettingsMsg('تم حفظ معلومات الحساب والإعدادات سحابياً ومحلياً');
      } catch {
        setSettingsMsg('تم حفظ الإعدادات محلياً (تعذر المزامنة السحابية)');
      }
    } else {
      setSettingsMsg('تم حفظ الإعدادات بنجاح');
    }
    window.setTimeout(() => setSettingsMsg(null), 2600);
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const count = await importAllWorkshopBackup(file);
      onUpdateSettings(loadWorkshopSettings());
      onBackupRestored?.();
      setSettingsMsg(`تمت استعادة ${count} سجل بنجاح`);
    } catch {
      setSettingsMsg('ملف النسخة الاحتياطية غير صالح');
    }
    e.target.value = '';
    window.setTimeout(() => setSettingsMsg(null), 2600);
  };

  const ownerInitials = (
    authUser?.displayName ||
    settings.ownerDisplayName ||
    'M'
  )
    .trim()
    .slice(0, 1)
    .toUpperCase();

  // Filtered examples & saved items for the 3-Branch Circuits Intermediate Hub
  const residentialExamples = useMemo(
    () => EXERCISES.filter((ex) => ex.category === 'residential'),
    []
  );
  const industrialExamples = useMemo(
    () => EXERCISES.filter((ex) => ex.category !== 'residential'),
    []
  );
  const savedCircuitProjects = useMemo(
    () => recentProjects.filter((p) => p.section === 'circuits'),
    [recentProjects]
  );
  const savedPanelProjects = useMemo(
    () => recentProjects.filter((p) => p.section === 'panel'),
    [recentProjects]
  );

  return (
    <div className="relative h-[100svh] flex flex-col overflow-hidden workshop-start-bg text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* Animated Electrical Circuit Trace Pattern in Luminous Top Gradient */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 overflow-hidden z-0 select-none">
        <svg
          viewBox="0 0 800 260"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full opacity-90 dark:opacity-55"
        >
          <defs>
            <linearGradient id="traceBlueLight" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.1" />
              <stop offset="45%" stopColor="#3b82f6" stopOpacity="0.65" />
              <stop offset="75%" stopColor="#ffffff" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity="0.1" />
            </linearGradient>
            <linearGradient id="topBackdropMask" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="white" stopOpacity="1" />
              <stop offset="68%" stopColor="white" stopOpacity="0.82" />
              <stop offset="100%" stopColor="white" stopOpacity="0" />
            </linearGradient>
            <mask id="fadeCircuitMask">
              <rect x="0" y="0" width="800" height="260" fill="url(#topBackdropMask)" />
            </mask>
          </defs>

          <g mask="url(#fadeCircuitMask)">
            {/* Delicate geometric PCB trace tracks matching screenshot */}
            <g fill="none" stroke="currentColor" strokeWidth="1.25" className="text-white/75 dark:text-blue-400/20">
              <path d="M 0 32 H 165 L 198 65 H 415 L 448 32 H 800" />
              <path d="M 0 74 H 95 L 130 109 H 275 L 310 74 H 545 L 580 109 H 800" />
              <path d="M 0 132 H 150 L 185 167 H 385 L 420 132 H 635 L 670 167 H 800" />
              <path d="M 62 0 V 32 M 235 65 V 150 L 268 183 H 475" />
              <path d="M 505 32 V 109 L 540 144 H 710" />
              <path d="M 695 0 V 58 L 732 95 H 800" />
              <path d="M 355 0 V 45 L 380 70" />
              <circle cx="385" cy="75" r="7" />
              <circle cx="198" cy="65" r="5" />
              <circle cx="580" cy="109" r="6" />
              <circle cx="268" cy="183" r="5" />
            </g>

            {/* Animated electric current pulses traveling along PCB lines */}
            <g fill="none" stroke="url(#traceBlueLight)" strokeWidth="2.3" strokeLinecap="round">
              <path d="M 0 32 H 165 L 198 65 H 415 L 448 32 H 800" className="circuit-trace-flow" />
              <path d="M 0 74 H 95 L 130 109 H 275 L 310 74 H 545 L 580 109 H 800" className="circuit-trace-flow-slow" />
              <path d="M 0 132 H 150 L 185 167 H 385 L 420 132 H 635 L 670 167 H 800" className="circuit-trace-flow" />
              <path d="M 235 65 V 150 L 268 183 H 475" className="circuit-trace-flow-slow" />
            </g>

            {/* Glowing PCB solder pads & micro nodes */}
            <g className="fill-blue-500/55 dark:fill-blue-400/75">
              <circle cx="165" cy="32" r="3.5" className="circuit-node-pulse" />
              <circle cx="448" cy="32" r="3.5" className="circuit-node-pulse" />
              <circle cx="130" cy="109" r="3" className="circuit-node-pulse" />
              <circle cx="310" cy="74" r="3.5" className="circuit-node-pulse" />
              <circle cx="545" cy="74" r="3" />
              <circle cx="670" cy="167" r="3.5" className="circuit-node-pulse" />
              <circle cx="475" cy="183" r="3" />
            </g>
          </g>
        </svg>
      </div>

      {/* Main Content Container */}
      <main className="relative z-10 flex-1 min-h-0 flex flex-col w-full max-w-2xl mx-auto px-4 sm:px-6 pt-3.5 sm:pt-5">
        {/* Top Transparent Header (keeps top animated PCB lines & gradient visible behind it) */}
        <header className="shrink-0 flex items-center justify-between gap-2 pb-2 bg-transparent">
          <div className="flex items-center gap-2.5 min-w-0">
            {showCircuitsHub ? (
              <button
                type="button"
                onClick={() => onSetShowCircuitsHub(false)}
                className="w-9 h-9 rounded-xl bg-white/90 dark:bg-[#222831] border border-blue-200/80 dark:border-[#2f3744] text-slate-700 dark:text-slate-200 hover:border-blue-500 flex items-center justify-center shadow-xs cursor-pointer shrink-0"
                title="العودة للأقسام"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onChangeTab('settings')}
                title="حساب صاحب الورشة"
                className="w-9 h-9 rounded-full bg-blue-600 text-white font-display font-extrabold text-sm flex items-center justify-center shadow-sm cursor-pointer shrink-0 ring-2 ring-white/80 dark:ring-[#2f3744]"
              >
                {authUser?.photoURL ? (
                  <img
                    src={authUser.photoURL}
                    alt={ownerInitials}
                    className="w-full h-full rounded-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  ownerInitials
                )}
              </button>
            )}
            <div className="text-right leading-tight min-w-0">
              {!showCircuitsHub && activeTab === 'home' && (
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  مرحباً بك في
                </p>
              )}
              <h1 className="font-display text-lg sm:text-2xl font-extrabold text-blue-600 dark:text-white tracking-tight truncate">
                {showCircuitsHub
                  ? 'الدوائر الكهربائية'
                  : activeTab === 'recent'
                  ? 'المحفوظات الأخيرة'
                  : activeTab === 'favorites'
                  ? 'المفضلة'
                  : activeTab === 'settings'
                  ? 'الإعدادات'
                  : settings.workshopName || 'ورشة الكهربائي'}
              </h1>
              {!showCircuitsHub && activeTab === 'home' && (
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 truncate mt-0.5 font-mono-tech">
                  {(settings.ownerDisplayName && settings.ownerDisplayName !== 'كهربائي محترف'
                    ? settings.ownerDisplayName
                    : 'المهندس محمد الخفاجي')}{' '}
                  · {settings.ownerPhone?.trim() || '07717597403'}
                </p>
              )}
            </div>
          </div>

          {/* Shortcut Icons ONLY (Search & Dark Mode) */}
          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            {!showCircuitsHub && (activeTab === 'home' || activeTab === 'recent') && (
              <button
                type="button"
                onClick={() => {
                  setShowSearch((s) => !s);
                  if (showSearch) setSearchQuery('');
                }}
                title="بحث"
                aria-label="بحث"
                className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-xs ${
                  showSearch
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-white/90 dark:bg-[#222831] border-blue-200/80 dark:border-[#2f3744] text-slate-700 dark:text-slate-200 hover:border-blue-500'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? 'الوضع النهاري' : 'الوضع المظلم'}
              aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع المظلم'}
              className="w-9 h-9 rounded-xl bg-white/90 dark:bg-[#222831] border border-blue-200/80 dark:border-[#2f3744] text-slate-700 dark:text-amber-300 hover:border-blue-500 flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-xs"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Optional Search Bar */}
        {!showCircuitsHub && showSearch && (activeTab === 'home' || activeTab === 'recent') && (
          <div className="shrink-0 mb-3 flex items-center gap-2 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#2f3744] rounded-2xl px-3.5 py-2 shadow-xs">
            <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن قسم أو مشروع..."
              className="flex-1 bg-transparent text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Active Floating Move Banner */}
        {!showCircuitsHub && activeTab === 'home' && floatingMoveId && (
          <div className="shrink-0 mb-2.5 px-3.5 py-2 rounded-2xl bg-blue-600 text-white text-xs font-bold flex items-center justify-between gap-2 shadow-md">
            <span className="flex items-center gap-1.5 truncate">
              <Move className="w-4 h-4 shrink-0" />
              <span className="truncate">
                اسحب ({SECTION_NAMES_AR[floatingMoveId]}) لأي مكان أو اضغط على الموقع المطلوب
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setFloatingMoveId(null);
                setFloatingDragPos(null);
                setIsActivelyDragging(false);
              }}
              className="px-2.5 py-1 rounded-lg bg-white text-blue-700 text-[11px] font-extrabold cursor-pointer shrink-0"
            >
              تم
            </button>
          </div>
        )}

        {/* ================= VIEW A: CIRCUITS 3-BRANCH INTERMEDIATE HUB ================= */}
        {showCircuitsHub ? (
          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24 space-y-4">
            {/* 3 Branch Selector Cards (Matching Image 2 sleek stacked/grid cards) */}
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'residential' as CircuitBranchId,
                    title: 'كهرباء منزلية',
                    sub: `${residentialExamples.length} أمثلة`,
                    icon: <Home className="w-5 h-5" />,
                  },
                  {
                    id: 'industrial' as CircuitBranchId,
                    title: 'مخططات كهربائية',
                    sub: `${industrialExamples.length} أمثلة`,
                    icon: <Zap className="w-5 h-5" />,
                  },
                  {
                    id: 'panel' as CircuitBranchId,
                    title: 'لوحة توزيع',
                    sub: `${PANEL_EXAMPLES.length} أمثلة`,
                    icon: <LayoutGrid className="w-5 h-5" />,
                  },
                ] as const
              ).map((branch) => {
                const isSel = activeBranch === branch.id;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => setActiveBranch(branch.id)}
                    className={`relative overflow-visible p-3 rounded-2xl border transition-all flex flex-col items-center text-center gap-1.5 cursor-pointer ${
                      isSel
                        ? 'circuits-branch-active -translate-y-0.5'
                        : 'bg-white dark:bg-[#222831] border-blue-100 dark:border-[#2f3744] text-slate-800 dark:text-slate-100 hover:border-cyan-400 shadow-xs'
                    }`}
                  >
                    {isSel && (
                      <>
                        <span className="circuits-spark-left" aria-hidden="true" />
                        <span className="circuits-spark-right" aria-hidden="true" />
                      </>
                    )}
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        isSel
                          ? 'bg-white/25 text-white'
                          : 'bg-blue-50 dark:bg-[#1b222c] text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      {branch.icon}
                    </div>
                    <div className="font-display text-xs sm:text-sm font-extrabold leading-tight">
                      {branch.title}
                    </div>
                    <div
                      className={`text-[10px] font-semibold ${
                        isSel ? 'text-cyan-50' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {branch.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Primary Create New Button for Selected Branch */}
            <button
              type="button"
              onClick={() => {
                if (activeBranch === 'panel') {
                  onLaunch({ section: 'panel', mode: 'new' });
                } else {
                  onLaunch({
                    section: 'circuits',
                    mode: 'new',
                    circuitCategory: activeBranch,
                  });
                }
              }}
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl circuits-branch-active text-white font-display font-extrabold text-sm shadow-md transition-all active:scale-[0.99] cursor-pointer hover:brightness-105"
            >
              <span className="flex items-center gap-2.5">
                <FilePlus2 className="w-5 h-5" />
                <span>
                  {activeBranch === 'residential'
                    ? 'إنشاء دائرة منزلية جديدة'
                    : activeBranch === 'industrial'
                    ? 'إنشاء مخطط كهربائي جديد'
                    : 'إنشاء لوحة توزيع جديدة'}
                </span>
              </span>
              <ChevronLeft className="w-4 h-4 opacity-80" />
            </button>

            {/* Examples List for Selected Branch */}
            <div className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-3.5 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>الأمثلة الجاهزة</span>
                </h2>
              </div>

              {activeBranch === 'panel' ? (
                <div className="space-y-2">
                  {PANEL_EXAMPLES.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        onLaunch({
                          section: 'panel',
                          mode: 'example',
                          panelPresetId: preset.id,
                        })
                      }
                      className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#1a1f27] border border-slate-200/80 dark:border-[#2d3541] hover:border-blue-500 text-right transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {preset.titleAr}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {preset.subtitleAr}
                        </div>
                      </div>
                      <ChevronLeft className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="space-y-2">
                  {(activeBranch === 'residential' ? residentialExamples : industrialExamples).map(
                    (ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() =>
                          onLaunch({
                            section: 'circuits',
                            mode: 'example',
                            exampleId: ex.id,
                            circuitCategory: activeBranch,
                          })
                        }
                        className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#1a1f27] border border-slate-200/80 dark:border-[#2d3541] hover:border-blue-500 text-right transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {ex.titleAr}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {ex.subtitleAr}
                          </div>
                        </div>
                        <ChevronLeft className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      </button>
                    )
                  )}
                </div>
              )}
            </div>

            {/* Saved Projects for Selected Branch */}
            {(activeBranch === 'panel' ? savedPanelProjects : savedCircuitProjects).length > 0 && (
              <div className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-3.5 space-y-2 shadow-xs">
                <h3 className="font-display text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>الأعمال المحفوظة</span>
                </h3>
                <div className="space-y-1.5">
                  {(activeBranch === 'panel' ? savedPanelProjects : savedCircuitProjects).map(
                    (proj) => (
                      <SwipeableSavedProjectCard
                        key={proj.id}
                        project={proj}
                        compact
                        isFavorite={favoriteProjectIds.includes(proj.id)}
                        subtitle={`${proj.summaryAr} · ${formatTime(proj.updatedAt)}`}
                        onOpen={(p) =>
                          onLaunch({
                            section: p.section,
                            mode: 'saved',
                            savedProject: p,
                          })
                        }
                        onToggleFavorite={onToggleFavoriteProject}
                        onDelete={(p) => onDeleteProject(p.id)}
                      />
                    )
                  )}
                </div>
              </div>
            )}
          </section>
        ) : activeTab === 'home' ? (
          /* ================= VIEW B: HOME 2-COLUMN SECTION GRID ================= */
          <section
            ref={gridRef}
            className="relative flex-1 min-h-0 overflow-y-auto no-scrollbar pt-7 sm:pt-10 pb-28 animate-hero-slide-down"
          >
            <PWAInstallBanner />
            <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
              {orderedCards.map((card) => {
                const isSelected = selectedSection === card.id;
                const isFav = favoriteSections.includes(card.id);
                const isFloating = floatingMoveId === card.id;
                return (
                  <div
                    key={card.id}
                    ref={(el) => {
                      cardRefs.current[card.id] = el;
                    }}
                    onPointerDown={(e) => handleCardPointerDown(card.id, e)}
                    onPointerMove={handleCardPointerMove}
                    onPointerUp={handleCardPointerUpOrCancel}
                    onPointerCancel={handleCardPointerUpOrCancel}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={(e) => handleOpenCard(card.id, e)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenCard(
                          card.id,
                          e as unknown as React.MouseEvent<HTMLElement>
                        );
                      }
                    }}
                    className={`relative group py-2.5 px-2 rounded-3xl ${
                      isFloating
                        ? 'ring-2 ring-blue-500/70 bg-blue-500/10 scale-[1.04] z-20 cursor-grab active:cursor-grabbing touch-none animate-pulse'
                        : isSelected
                        ? 'ring-2 ring-blue-500/60 bg-blue-500/10 -translate-y-0.5'
                        : 'bg-transparent border-transparent'
                    } ${tappedCardId === card.id ? 'animate-section-tap' : ''} hover:-translate-y-0.5 active:scale-[0.95] transition-all duration-200 flex flex-col items-center justify-center text-center gap-2 cursor-pointer select-none`}
                  >
                    {/* Subtle favorite star toggle */}
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => onToggleFavoriteSection(card.id, e)}
                      title={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                      aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                      className={`absolute top-1 left-3 p-1 rounded-full transition-opacity cursor-pointer ${
                        isFav
                          ? 'text-amber-500 opacity-100'
                          : 'text-slate-300 dark:text-slate-600 opacity-0 group-hover:opacity-100 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                    </button>

                    {/* Circular Pastel Halo + Circular Gradient Inner Icon (No Square Background) */}
                    <div
                      className={`w-16 h-16 rounded-full flex items-center justify-center transition-transform duration-200 group-hover:scale-110 ${
                        theme === 'dark' ? card.iconHaloDark : card.iconHaloLight
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-full flex items-center justify-center ${card.iconBadgeClass}`}
                      >
                        {card.icon}
                      </div>
                    </div>
                    <h3 className="font-display text-sm sm:text-[15px] font-bold leading-tight text-slate-800 dark:text-slate-100">
                      {card.titleAr}
                    </h3>
                  </div>
                );
              })}
            </div>

            {/* Floating dragged card ghost following pointer across screen */}
            {floatingMoveId && isActivelyDragging && floatingDragPos && (() => {
              const dragCard = SECTION_CARDS.find((c) => c.id === floatingMoveId);
              if (!dragCard) return null;
              return (
                <div
                  style={{
                    left: floatingDragPos.x - 74,
                    top: floatingDragPos.y - 52,
                    width: 148,
                  }}
                  className="fixed pointer-events-none z-50 py-3 px-3 rounded-3xl bg-white/75 dark:bg-[#222831]/80 shadow-xl scale-105 flex flex-col items-center justify-center text-center gap-2 backdrop-blur-sm"
                >
                  <div
                    className={`w-14 h-14 rounded-full flex items-center justify-center ${
                      theme === 'dark' ? dragCard.iconHaloDark : dragCard.iconHaloLight
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center ${dragCard.iconBadgeClass}`}
                    >
                      {dragCard.icon}
                    </div>
                  </div>
                  <div className="font-display text-xs font-extrabold text-slate-900 dark:text-white">
                    {dragCard.titleAr}
                  </div>
                </div>
              );
            })()}

            {/* Long-Press Context Action Modal (Move / Add to Favorites) */}
            {contextMenuCardId && (() => {
              const card = SECTION_CARDS.find((c) => c.id === contextMenuCardId);
              if (!card) return null;
              const isFav = favoriteSections.includes(card.id);
              return (
                <div
                  onClick={() => setContextMenuCardId(null)}
                  className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="w-full max-w-xs bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#364152] rounded-2xl p-4 shadow-2xl space-y-2.5 animate-popover-in"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#2f3744]">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                            theme === 'dark' ? card.iconHaloDark : card.iconHaloLight
                          }`}
                        >
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center ${card.iconBadgeClass}`}
                          >
                            {card.icon}
                          </div>
                        </div>
                        <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {card.titleAr}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setContextMenuCardId(null)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setFloatingMoveId(card.id);
                        setContextMenuCardId(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer min-h-[44px]"
                    >
                      <Move className="w-4 h-4 shrink-0" />
                      <span>نقل القسم (سحب وإفلات حر)</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        onToggleFavoriteSection(card.id, e);
                        setContextMenuCardId(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1a1f27] border border-slate-200 dark:border-[#2f3744] text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-extrabold cursor-pointer min-h-[44px]"
                    >
                      <Star
                        className={`w-4 h-4 shrink-0 ${
                          isFav ? 'text-amber-400 fill-amber-400' : 'text-amber-500'
                        }`}
                      />
                      <span>{isFav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}</span>
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Inline Popover for Sections with Examples / Saved (PLC, Solar, Ceiling) */}
            {selectedSection && sectionMeta && popoverPos && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{ top: popoverPos.top, left: popoverPos.left }}
                className="absolute z-40 w-[246px] bg-white dark:bg-[#222831] border border-blue-300 dark:border-[#364152] rounded-2xl p-2.5 shadow-2xl space-y-2 animate-popover-in"
              >
                <div
                  style={{ left: popoverPos.arrowOffset - 6 }}
                  className="absolute -top-1.5 w-3 h-3 rotate-45 bg-white dark:bg-[#222831] border-t border-l border-blue-300 dark:border-[#364152]"
                />

                <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200 dark:border-[#2f3744]">
                  <span className="font-display text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {SECTION_NAMES_AR[selectedSection]}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSection(null);
                      setPopoverPos(null);
                    }}
                    className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#2d3541] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {subPicker === 'none' && (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => onLaunch({ section: selectedSection, mode: 'new' })}
                      className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl ${sectionMeta.accentBtnClass} text-white text-xs font-bold cursor-pointer`}
                    >
                      <FilePlus2 className="w-4 h-4 shrink-0" />
                      <span>إنشاء جديد</span>
                    </button>

                    {selectedSection === 'plc' && (
                      <button
                        type="button"
                        onClick={() => onLaunch({ section: 'plc', mode: 'plc_course' })}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
                      >
                        <GraduationCap className="w-4 h-4 shrink-0" />
                        <span>دورة تعلّم الـ PLC</span>
                      </button>
                    )}

                    {sectionMeta.hasExamples && (
                      <button
                        type="button"
                        onClick={() => setSubPicker('examples')}
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1a1f27] hover:bg-blue-50 dark:hover:bg-[#2a323e] border border-slate-200 dark:border-[#2f3744] text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span>فتح مثال جاهز</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSubPicker('saved')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1a1f27] hover:bg-blue-50 dark:hover:bg-[#2a323e] border border-slate-200 dark:border-[#2f3744] text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                    >
                      <FolderOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>فتح مشروع قديم ({sectionSavedProjects.length})</span>
                    </button>
                  </div>
                )}

                {subPicker === 'examples' && sectionMeta.hasExamples && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <span>اختر مثالاً:</span>
                      <button
                        type="button"
                        onClick={() => setSubPicker('none')}
                        className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        رجوع
                      </button>
                    </div>
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {getExamplesForSection(selectedSection).map((ex) => (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() =>
                            onLaunch({
                              section: selectedSection,
                              mode: 'example',
                              exampleId: ex.id,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#1a1f27] hover:bg-blue-50 dark:hover:bg-[#2a323e] border border-slate-200 dark:border-[#2f3744] text-right text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
                        >
                          {ex.titleAr}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {subPicker === 'saved' && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <span>المحفوظة:</span>
                      <button
                        type="button"
                        onClick={() => setSubPicker('none')}
                        className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        رجوع
                      </button>
                    </div>
                    {sectionSavedProjects.length === 0 ? (
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#1a1f27] text-center text-[11px] text-slate-500 dark:text-slate-400">
                        لا توجد مشاريع محفوظة هنا بعد
                      </div>
                    ) : (
                      <div className="space-y-1 max-h-48 overflow-y-auto">
                        {sectionSavedProjects.map((proj) => (
                          <SwipeableSavedProjectCard
                            key={proj.id}
                            project={proj}
                            compact
                            isFavorite={favoriteProjectIds.includes(proj.id)}
                            subtitle={`${proj.summaryAr} · ${formatTime(proj.updatedAt)}`}
                            onOpen={(p) =>
                              onLaunch({
                                section: p.section,
                                mode: 'saved',
                                savedProject: p,
                              })
                            }
                            onToggleFavorite={onToggleFavoriteProject}
                            onDelete={(p) => onDeleteProject(p.id)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        ) : activeTab === 'recent' ? (
          /* ================= VIEW C: RECENT PROJECTS TAB ================= */
          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24 space-y-2.5">
            {filteredRecent.length === 0 ? (
              <div className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-8 text-center space-y-2 shadow-xs">
                <Clock className="w-10 h-10 text-blue-500/60 mx-auto" />
                <h3 className="font-display text-sm font-extrabold text-slate-800 dark:text-white">
                  لا توجد محفوظات بعد
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  عند حفظ أي دائرة أو مشروع أو كشف نقاط سيظهر هنا للوصول السريع.
                </p>
              </div>
            ) : (
              filteredRecent.map((proj) => (
                <SwipeableSavedProjectCard
                  key={proj.id}
                  project={proj}
                  isFavorite={favoriteProjectIds.includes(proj.id)}
                  subtitle={`${SECTION_NAMES_AR[proj.section]} · ${proj.summaryAr} · ${formatTime(proj.updatedAt)}`}
                  onOpen={(p) =>
                    onLaunch({
                      section: p.section,
                      mode: 'saved',
                      savedProject: p,
                    })
                  }
                  onToggleFavorite={onToggleFavoriteProject}
                  onDelete={(p) => onDeleteProject(p.id)}
                />
              ))
            )}
          </section>
        ) : activeTab === 'favorites' ? (
          /* ================= VIEW D: FAVORITES TAB ================= */
          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24 space-y-4">
            {/* Favorite Sections */}
            <div className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-3.5 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  <span>الأقسام المفضلة</span>
                </h2>
              </div>

              {favoriteSectionCards.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  اضغط مطولاً على أي قسم بالرئيسية أو على علامة النجمة لإضافته هنا.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {favoriteSectionCards.map((card) => (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => {
                        if (card.id === 'circuits') {
                          onChangeTab('home');
                          onSetShowCircuitsHub(true);
                        } else if (card.directLaunch) {
                          onLaunch({ section: card.id, mode: 'resume' });
                        } else {
                          onLaunch({ section: card.id, mode: 'new' });
                        }
                      }}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#1a1f27] border border-slate-200/80 dark:border-[#2d3541] hover:border-blue-500 text-right cursor-pointer"
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          theme === 'dark' ? card.iconHaloDark : card.iconHaloLight
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center ${card.iconBadgeClass}`}
                        >
                          {card.icon}
                        </div>
                      </div>
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {card.titleAr}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Favorite Saved Projects */}
            <div className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-3.5 space-y-2.5 shadow-xs">
              <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Bookmark className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>المشاريع المفضلة ({favoriteProjectList.length})</span>
              </h2>
              {favoriteProjectList.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  يمكنك تمييز أي مشروع محفوظ بنجمة من داخل أي قسم أو من المحفوظات ليظهر هنا فوراً.
                </p>
              ) : (
                <div className="space-y-2">
                  {favoriteProjectList.map((proj) => (
                    <SwipeableSavedProjectCard
                      key={proj.id}
                      project={proj}
                      compact
                      isFavorite
                      subtitle={`${SECTION_NAMES_AR[proj.section]} · ${proj.summaryAr}`}
                      onOpen={(p) =>
                        onLaunch({
                          section: p.section,
                          mode: 'saved',
                          savedProject: p,
                        })
                      }
                      onToggleFavorite={onToggleFavoriteProject}
                      onDelete={(p) => onDeleteProject(p.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : (
          /* ================= VIEW E: SETTINGS TAB ================= */
          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24 space-y-3.5">
            {settingsMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-extrabold flex items-center gap-2 shadow-sm">
                <Check className="w-4 h-4 shrink-0" />
                <span>{settingsMsg}</span>
              </div>
            )}

            {/* 1. Sign-in & Account Owner Info */}
            <form
              onSubmit={handleSaveSettingsSubmit}
              className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-4 space-y-3.5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#2f3744]">
                <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>الحساب ومعلومات صاحب الورشة</span>
                </h2>
                {authReady && authUser ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      setAuthBusy(true);
                      try {
                        await onSignOut();
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-bold cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>خروج</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy || !authReady}
                    onClick={async () => {
                      setAuthBusy(true);
                      try {
                        await onSignInGoogle();
                      } catch (err) {
                        const msg =
                          err instanceof Error && err.message
                            ? err.message
                            : 'تعذر تسجيل الدخول بـ Google — يمكنك العمل بالملف الشخصي المحلي';
                        setSettingsMsg(msg);
                        window.setTimeout(() => setSettingsMsg(null), 4200);
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>تسجيل الدخول Google</span>
                  </button>
                )}
              </div>

              {/* Authenticated User Summary Banner or Local Offline Profile Banner */}
              {authUser ? (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-blue-50/70 dark:bg-[#1a222d] border border-blue-200/70 dark:border-[#2e3b4e]">
                  {authUser.photoURL ? (
                    <img
                      src={authUser.photoURL}
                      alt={authUser.displayName ?? 'User'}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold shrink-0">
                      {ownerInitials}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                      <span>{authUser.displayName || draftSettings.ownerDisplayName}</span>
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono-tech" dir="ltr">
                      {authUser.email}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-emerald-50/75 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60">
                  <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0">
                    {ownerInitials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>ملف شخصي محلي (يعمل بدون إنترنت)</span>
                    </div>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-0.5">
                      تُحفظ بياناتك تلقائياً على هذا الجهاز ويمكنك الربط بحساب Google عند توفر الإنترنت.
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <label className="block font-bold text-slate-600 dark:text-slate-300">
                  اسم صاحب الحساب
                  <input
                    type="text"
                    value={draftSettings.ownerDisplayName}
                    onChange={(e) =>
                      setDraftSettings((s) => ({ ...s, ownerDisplayName: e.target.value }))
                    }
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-bold"
                  />
                </label>

                <label className="block font-bold text-slate-600 dark:text-slate-300">
                  اسم الورشة / المكتب
                  <input
                    type="text"
                    value={draftSettings.workshopName}
                    onChange={(e) =>
                      setDraftSettings((s) => ({ ...s, workshopName: e.target.value }))
                    }
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-bold"
                  />
                </label>

                <label className="block font-bold text-slate-600 dark:text-slate-300">
                  رقم هاتف صاحب الحساب
                  <input
                    type="tel"
                    value={draftSettings.ownerPhone}
                    onChange={(e) =>
                      setDraftSettings((s) => ({ ...s, ownerPhone: e.target.value }))
                    }
                    placeholder="077..."
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                </label>

                <div className="font-bold text-slate-600 dark:text-slate-300">
                  المظهر العام للتطبيق
                  <div className="grid grid-cols-2 gap-1.5 mt-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (theme !== 'light') onToggleTheme();
                      }}
                      className={`py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                        theme === 'light'
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#2f3744] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Sun className="w-3.5 h-3.5" />
                      <span>نهاري</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (theme !== 'dark') onToggleTheme();
                      }}
                      className={`py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                        theme === 'dark'
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#2f3744] text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5" />
                      <span>ليلي</span>
                    </button>
                  </div>
                </div>

                <div className="font-bold text-slate-600 dark:text-slate-300">
                  مقاس الورقة الافتراضي
                  <div className="grid grid-cols-2 gap-1.5 mt-1">
                    {(['A4', 'A3'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() =>
                          setDraftSettings((s) => ({ ...s, defaultPaperSize: sz }))
                        }
                        className={`py-2 rounded-xl border text-xs font-mono-tech font-bold cursor-pointer ${
                          draftSettings.defaultPaperSize === sz
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-slate-50 dark:bg-[#181c22] border-slate-200 dark:border-[#2f3744] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block font-bold text-slate-600 dark:text-slate-300">
                    سعر النقطة الافتراضي
                    <input
                      type="number"
                      min={0}
                      step={250}
                      value={draftSettings.defaultPointPrice}
                      onChange={(e) =>
                        setDraftSettings((s) => ({
                          ...s,
                          defaultPointPrice: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-mono-tech font-bold"
                    />
                  </label>
                  <label className="block font-bold text-slate-600 dark:text-slate-300">
                    العملة
                    <input
                      type="text"
                      value={draftSettings.currencyLabel}
                      onChange={(e) =>
                        setDraftSettings((s) => ({ ...s, currencyLabel: e.target.value }))
                      }
                      className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#181c22] border border-slate-200 dark:border-[#2f3744] text-slate-900 dark:text-white font-bold text-center"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-[#2f3744]">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-700 dark:text-slate-200 text-xs">
                      الزر العائم السريع (+)
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                      إظهار أو إزالة زر الاختصارات السريعة من الشاشات
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextVal = !(draftSettings.showQuickFab ?? true);
                      const updated = { ...draftSettings, showQuickFab: nextVal };
                      setDraftSettings(updated);
                      onUpdateSettings(updated);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer shrink-0 transition-colors border ${
                      draftSettings.showQuickFab !== false
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-slate-100 dark:bg-[#181c22] border-slate-300 dark:border-[#2f3744] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {draftSettings.showQuickFab !== false ? 'ظاهر' : 'مُزال'}
                  </button>
                </div>
              </div>

              {isSettingsDirty && (
                <button
                  type="submit"
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer shadow-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>حفظ الإعدادات ومعلومات الحساب</span>
                </button>
              )}
            </form>

            {/* 2. Practical Tools: Backup, Restore & Reset */}
            <div className="bg-white dark:bg-[#222831] border border-blue-100 dark:border-[#2f3744] rounded-2xl p-4 space-y-2.5 shadow-xs">
              <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Wrench className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>النسخ الاحتياطي وإدارة البيانات</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => exportAllWorkshopBackup()}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-[#1a1f27] border border-slate-200 dark:border-[#2f3744] hover:border-blue-500 text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>تصدير نسخة احتياطية</span>
                </button>
                <input
                  ref={backupInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleRestoreBackup}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => backupInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-[#1a1f27] border border-slate-200 dark:border-[#2f3744] hover:border-emerald-500 text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>استعادة نسخة</span>
                </button>
                <button
                  type="button"
                  onClick={resetOrder}
                  className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-[#1a1f27] border border-slate-200 dark:border-[#2f3744] hover:border-amber-500 text-slate-800 dark:text-slate-100 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4 text-amber-500" />
                  <span>إعادة ترتيب الأقسام</span>
                </button>
              </div>
            </div>

            {/* 3. Android App Install, Offline Cache & Internal Update */}
            <PWAStatusSettingsCard />

            {/* 3.5 Recycle Bin Entry Card */}
            {onOpenRecycleBin && (
              <button
                type="button"
                onClick={onOpenRecycleBin}
                className="w-full text-right bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] hover:border-rose-400 rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>سلة المحذوفات</span>
                      <span className="font-mono-tech text-[11px] font-extrabold bg-rose-600 text-white rounded-full px-2 py-0.5">
                        {trashTotalCount}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                      {trashExpiringCount > 0
                        ? `تنبيه: ${trashExpiringCount} عناصر ستُحذف نهائياً خلال 3 أيام`
                        : 'استرجاع الملاحظات والأعطال والمشاريع ومواد الجرد'}
                    </div>
                  </div>
                </div>
                <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}

            {/* 4. Designer Attribution Card */}
            <div className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white rounded-2xl p-4 shadow-md space-y-1.5">
              <div className="text-[11px] font-semibold text-blue-100">معلومات عن المصمم</div>
              <div className="font-display text-base font-extrabold">
                المهندس محمد الخفاجي
              </div>
              <div className="text-xs text-blue-100 flex items-center gap-2 font-mono-tech">
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <a href="tel:07717597403" className="underline decoration-blue-200/60">
                  07717597403
                </a>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
