import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Box,
  Calculator,
  CheckSquare,
  Copy,
  Download,
  Eraser,
  FilePlus2,
  FileText,
  FolderOpen,
  Home,
  ImageDown,
  Moon,
  Play,
  Plus,
  Printer,
  Redo2,
  RotateCcw,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Sun,
  Trash2,
  Type,
  Undo2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { BottomNavTab, BottomTaskBar } from './components/BottomTaskBar';
import {
  CeilingPlanWorkspace,
  CeilingSavedPayload,
} from './components/CeilingPlanWorkspace';
import { CircuitCanvas } from './components/CircuitCanvas';
import { ClientsWorkspace } from './components/ClientsWorkspace';
import { ComponentPalette } from './components/ComponentPalette';
import { CustomerPickerDropdown } from './components/CustomerPickerDropdown';
import {
  DebtLedgerSavedPayload,
  DebtLedgerWorkspace,
} from './components/DebtLedgerWorkspace';
import {
  EngineeringCalcSavedPayload,
  EngineeringCalcWorkspace,
} from './components/EngineeringCalcWorkspace';
import { InspectorCalculatorPanel } from './components/InspectorCalculatorPanel';
import { InventoryWorkspace } from './components/InventoryWorkspace';
import { MathCalculatorWorkspace } from './components/MathCalculatorModal';
import { PanelBoardWorkspace } from './components/PanelBoardWorkspace';
import { PlcSavedPayload, PlcWorkspace } from './components/PlcWorkspace';
import { PointsCalculatorWorkspace } from './components/PointsCalculatorWorkspace';
import { SolarSavedPayload, SolarWorkspace } from './components/SolarWorkspace';
import { StartLaunchAction, StartScreen } from './components/StartScreen';
import { SwipeableSavedProjectCard } from './components/SwipeableSavedProjectCard';
import { DEFAULT_PRE_POUR_CHECKLIST } from './data/ceilingCatalog';
import { COMPONENT_CATALOG, createPlacedComponent } from './data/componentCatalog';
import { EXERCISES } from './data/exercises';
import { PANEL_EXAMPLES } from './data/panelPresets';
import { PLC_EXERCISES } from './data/plcExercises';
import { PLC_GUIDED_STAGES } from './data/plcGuidedStages';
import {
  DEFAULT_SOLAR_ASSUMPTIONS,
  SOLAR_BUILDER_EXAMPLES,
} from './data/solarPresets';
import { solveCircuit } from './engine/circuitSolver';
import {
  loadUserProfileFromCloud,
  saveUserProfileToCloud,
  signInWithGoogle,
  signOutAccount,
  subscribeToAuth,
} from './firebase';
import {
  ComponentType,
  ExerciseDefinition,
  PlacedComponent,
  SchematicTitleBlock,
  TextAnnotation,
  Wire,
  WireColor,
} from './types/circuit';
import { PanelSavedPayload } from './types/panel';
import { ProjectPointEntry } from './types/points';
import {
  AppSectionId,
  deleteProjectFromStore,
  loadClientProfiles,
  loadSavedProjects,
  SavedProjectMeta,
  saveProjectToStore,
  SECTION_NAMES_AR,
} from './utils/projectStore';
import { exportEngineeringSheetFile, PAPER_DIMENSIONS } from './utils/exportHelpers';
import {
  loadFavoriteProjectIds,
  loadFavoriteSections,
  loadWorkshopSettings,
  saveFavoriteProjectIds,
  saveFavoriteSections,
  saveWorkshopSettings,
  WorkshopSettings,
} from './utils/workshopSettings';
import { initPWAManager, PWAUpdateBanner } from './utils/pwaManager';

const STORAGE_KEY = 'electrician_workshop_v1';
const POINTS_ENTRIES_STORAGE_KEY = 'electrician_points_entries_v1';
const THEME_STORAGE_KEY = 'electrician_theme_v1';

const DEFAULT_TITLE_BLOCK: SchematicTitleBlock = {
  paperSize: 'A4',
  projectName: 'مخطط تحكم كهربائي',
  drawingName: 'دائرة القوى والتحكم',
  drawingNo: 'EL-01',
  sheetNo: '1 / 1',
  date: new Date().toISOString().slice(0, 10),
  revisionNo: '00',
  engineerName: 'المهندس محمد الخفاجي',
  checkedBy: 'قسم الهندسة الكهربائية',
  scale: '1:1',
  voltageFreq: '230/400V · 50Hz',
  notes: 'مطابق لمعيار IEC 60617',
  showRevisionTable: false,
  revisions: [
    {
      rev: '00',
      date: new Date().toISOString().slice(0, 10),
      description: 'إصدار أولي للتنفيذ',
      by: 'م. محمد الخفاجي',
    },
  ],
};

const WIRE_COLORS: { color: WireColor; label: string }[] = [
  { color: '#dc2626', label: 'أحمر (تحكم / حار)' },
  { color: '#92400e', label: 'بني (L1)' },
  { color: '#1e293b', label: 'أسود (L2)' },
  { color: '#64748b', label: 'رمادي (L3)' },
  { color: '#0284c7', label: 'أزرق (بارد N)' },
  { color: '#d97706', label: 'برتقالي (تعشيق)' },
];

const UNIFIED_LIGHT_THEME = {
  bg: 'bg-[#eef5ff] dark:bg-[#181c22]',
  header: 'bg-white/95 dark:bg-[#222831] border-blue-200/80 dark:border-[#303947]',
  toolbar: 'bg-[#f4f8ff] dark:bg-[#1c222b] border-blue-200/70 dark:border-[#2c3442]',
  accentText: 'text-blue-700 dark:text-blue-400',
};

const SECTION_THEMES: Record<
  AppSectionId,
  { bg: string; header: string; toolbar: string; accentText: string }
> = {
  circuits: UNIFIED_LIGHT_THEME,
  plc: UNIFIED_LIGHT_THEME,
  solar: UNIFIED_LIGHT_THEME,
  points: UNIFIED_LIGHT_THEME,
  ceiling: UNIFIED_LIGHT_THEME,
  calculator: UNIFIED_LIGHT_THEME,
  ledger: UNIFIED_LIGHT_THEME,
  clients: UNIFIED_LIGHT_THEME,
  panel: UNIFIED_LIGHT_THEME,
  inventory: UNIFIED_LIGHT_THEME,
  math_calc: UNIFIED_LIGHT_THEME,
};

function cloneExercise(ex: ExerciseDefinition): {
  components: PlacedComponent[];
  wires: Wire[];
} {
  return {
    components: ex.components.map((c) => ({
      ...c,
      state: { ...c.state },
      settings: { ...c.settings },
    })),
    wires: ex.wires.map((w) => ({ ...w })),
  };
}

function prepareExampleCircuitForSheet(
  ex: ExerciseDefinition,
  preferredPaper: 'A4' | 'A3'
): {
  components: PlacedComponent[];
  wires: Wire[];
  paperSize: 'A4' | 'A3';
} {
  const cloned = cloneExercise(ex);
  if (cloned.components.length === 0) {
    return { ...cloned, paperSize: preferredPaper };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const c of cloned.components) {
    const def = COMPONENT_CATALOG[c.type];
    minX = Math.min(minX, c.x);
    minY = Math.min(minY, c.y);
    maxX = Math.max(maxX, c.x + def.width);
    maxY = Math.max(maxY, c.y + def.height);
  }

  const spanW = maxX - minX;
  const spanH = maxY - minY;
  const autoPaper: 'A4' | 'A3' =
    preferredPaper === 'A3' || spanW > 900 || spanH > 680 ? 'A3' : 'A4';

  const dims = PAPER_DIMENSIONS[autoPaper];
  const innerW = dims.widthPx - 48;
  const innerH = dims.heightPx - 48;
  // Leave room on bottom-right for the 560px title block
  const safeRight = innerW - 40;
  const safeBottom = innerH - 180;

  let dx = Math.max(50, Math.round((innerW - spanW) / 2)) - minX;
  if (maxX + dx > safeRight) {
    dx = Math.max(40 - minX, safeRight - maxX);
  }
  let dy = Math.max(44, Math.round((safeBottom - spanH) / 2)) - minY;
  if (minY + dy < 40) dy = 40 - minY;

  return {
    components: cloned.components.map((c) => ({
      ...c,
      x: Math.max(30, Math.round(c.x + dx)),
      y: Math.max(30, Math.round(c.y + dy)),
    })),
    wires: cloned.wires,
    paperSize: autoPaper,
  };
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'dark';
  });

  useEffect(() => {
    initPWAManager();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  const [showStartScreen, setShowStartScreen] = useState(true);
  const [bottomTab, setBottomTab] = useState<BottomNavTab>('home');
  const [showCircuitsHub, setShowCircuitsHub] = useState(false);
  const [activeSection, setActiveSection] = useState<AppSectionId>('circuits');
  const [activeCircuitBranch, setActiveCircuitBranch] = useState<'residential' | 'industrial' | null>(null);
  const [circuitsSaveTarget, setCircuitsSaveTarget] = useState<'current_sheet' | 'new_file'>('current_sheet');
  const [pointsLaunchViewMode, setPointsLaunchViewMode] = useState<'saved_list' | 'editor'>('saved_list');
  const [pointsLaunchNonce, setPointsLaunchNonce] = useState(0);
  const [recentProjects, setRecentProjects] = useState<SavedProjectMeta[]>(() =>
    loadSavedProjects()
  );
  const [favoriteSections, setFavoriteSections] = useState<AppSectionId[]>(() =>
    loadFavoriteSections()
  );
  const [favoriteProjectIds, setFavoriteProjectIds] = useState<string[]>(() =>
    loadFavoriteProjectIds()
  );
  const [deletedProjectUndo, setDeletedProjectUndo] = useState<SavedProjectMeta | null>(null);
  const deletedProjectTimerRef = useRef<number | null>(null);

  const handleDeleteSavedProjectWithUndo = useCallback((proj: SavedProjectMeta) => {
    setRecentProjects(deleteProjectFromStore(proj.id));
    setDeletedProjectUndo(proj);
    if (deletedProjectTimerRef.current !== null) {
      window.clearTimeout(deletedProjectTimerRef.current);
    }
    deletedProjectTimerRef.current = window.setTimeout(() => {
      setDeletedProjectUndo(null);
      deletedProjectTimerRef.current = null;
    }, 5500);
  }, []);

  const handleUndoDeletedProject = useCallback(() => {
    if (!deletedProjectUndo) return;
    setRecentProjects(saveProjectToStore(deletedProjectUndo));
    setDeletedProjectUndo(null);
    if (deletedProjectTimerRef.current !== null) {
      window.clearTimeout(deletedProjectTimerRef.current);
      deletedProjectTimerRef.current = null;
    }
  }, [deletedProjectUndo]);

  // Firebase Auth & Workshop Settings
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workshopSettings, setWorkshopSettings] = useState<WorkshopSettings>(() =>
    loadWorkshopSettings()
  );

  useEffect(() => {
    const unsub = subscribeToAuth(async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const cloud = await loadUserProfileFromCloud(user.uid);
          if (cloud) {
            setWorkshopSettings((prev) => {
              const merged: WorkshopSettings = {
                ...prev,
                ownerDisplayName: cloud.displayName || user.displayName || prev.ownerDisplayName,
                ownerPhone: cloud.phone || prev.ownerPhone,
                workshopName: cloud.workshopName || prev.workshopName,
                defaultPaperSize: cloud.defaultPaperSize || prev.defaultPaperSize,
                defaultPointPrice:
                  cloud.defaultPointPrice !== undefined
                    ? cloud.defaultPointPrice
                    : prev.defaultPointPrice,
                currencyLabel: cloud.currencyLabel || prev.currencyLabel,
              };
              saveWorkshopSettings(merged);
              return merged;
            });
          } else {
            const cur = loadWorkshopSettings();
            const merged: WorkshopSettings = {
              ...cur,
              ownerDisplayName: user.displayName || cur.ownerDisplayName,
            };
            saveWorkshopSettings(merged);
            setWorkshopSettings(merged);
          }
        } catch {
          // ignore offline cloud fetch issues
        }
      }
    });
    return () => unsub();
  }, []);

  const handleUpdateWorkshopSettings = useCallback((next: WorkshopSettings) => {
    setWorkshopSettings(next);
    saveWorkshopSettings(next);
  }, []);

  const handleSignInGoogle = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const handleSignOut = useCallback(async () => {
    await signOutAccount();
  }, []);

  const handleSaveOwnerCloudProfile = useCallback(
    async (next: WorkshopSettings) => {
      handleUpdateWorkshopSettings(next);
      if (!authUser) return;
      await saveUserProfileToCloud({
        uid: authUser.uid,
        displayName: next.ownerDisplayName || authUser.displayName || 'مستخدم الورشة',
        email: authUser.email || '',
        phone: next.ownerPhone,
        workshopName: next.workshopName,
        defaultPaperSize: next.defaultPaperSize,
        defaultPointPrice: next.defaultPointPrice,
        currencyLabel: next.currencyLabel,
      });
    },
    [authUser, handleUpdateWorkshopSettings]
  );

  // Modals & Popovers
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveNameInput, setSaveNameInput] = useState('');
  const [saveCustomerInput, setSaveCustomerInput] = useState('');
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [showOpenPicker, setShowOpenPicker] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);

  // Tooltip/benefit toast shown briefly whenever a toolbar icon is pressed
  const [iconBenefitMsg, setIconBenefitMsg] = useState<string | null>(null);
  const benefitTimeoutRef = useRef<number | null>(null);
  const announceIconBenefit = useCallback((msg: string) => {
    setIconBenefitMsg(msg);
    if (benefitTimeoutRef.current) window.clearTimeout(benefitTimeoutRef.current);
    benefitTimeoutRef.current = window.setTimeout(() => setIconBenefitMsg(null), 2200);
  }, []);

  // Section 1 view mode (IEC schematic vs Realistic hardware)
  const [circuitViewMode, setCircuitViewMode] = useState<'iec' | 'realistic'>('iec');
  const [circuitFitTrigger, setCircuitFitTrigger] = useState(0);

  // External seeds when launching New / Example / Saved / PLC Course from StartScreen
  const [plcSeed, setPlcSeed] = useState<PlcSavedPayload | null>(null);
  const [plcCourseLaunch, setPlcCourseLaunch] = useState<{ open: boolean; nonce: number }>({
    open: false,
    nonce: 0,
  });
  const [solarSeed, setSolarSeed] = useState<SolarSavedPayload | null>(null);
  const [ceilingSeed, setCeilingSeed] = useState<CeilingSavedPayload | null>(null);
  const [calcSeed, setCalcSeed] = useState<EngineeringCalcSavedPayload | null>(null);
  const [ledgerSeed, setLedgerSeed] = useState<DebtLedgerSavedPayload | null>(null);
  const [panelSeed, setPanelSeed] = useState<PanelSavedPayload | null>(null);
  const [pointsTitleSeed, setPointsTitleSeed] = useState<string | undefined>(undefined);
  const [pointsPriceSeed, setPointsPriceSeed] = useState<number | undefined>(undefined);

  // Live snapshots from child workspaces for Save Project
  const plcLiveRef = useRef<PlcSavedPayload | null>(null);
  const solarLiveRef = useRef<SolarSavedPayload | null>(null);
  const ceilingLiveRef = useRef<CeilingSavedPayload | null>(null);
  const calcLiveRef = useRef<EngineeringCalcSavedPayload | null>(null);
  const ledgerLiveRef = useRef<DebtLedgerSavedPayload | null>(null);
  const panelLiveRef = useRef<PanelSavedPayload | null>(null);
  const pointsMetaRef = useRef<{ title: string; pointPrice: number }>({
    title: (() => {
      try {
        return localStorage.getItem('electrician_points_title_v1') || 'حساب مشروع كهرباء';
      } catch {
        return 'حساب مشروع كهرباء';
      }
    })(),
    pointPrice: (() => {
      try {
        const s = localStorage.getItem('electrician_points_price_v1');
        return s ? Math.max(0, Number(s)) : workshopSettings.defaultPointPrice;
      } catch {
        return workshopSettings.defaultPointPrice;
      }
    })(),
  });

  // Unsaved-changes tracking & Exit confirmation modal
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [activeWorkName, setActiveWorkName] = useState<string | null>(null);
  const [pendingNavigation, setPendingNavigation] = useState<
    { type: 'home'; tab?: BottomNavTab } | { type: 'section'; section: AppSectionId } | null
  >(null);
  const baselineJsonRef = useRef<string | null>(null);
  const baselineSnapshotRef = useRef<unknown>(null);
  const activeProjectIdRef = useRef<string | null>(null);
  const activeProjectNameRef = useRef<string | null>(null);
  const activeCustomerNameRef = useRef<string | null>(null);

  const [activeFloatingTool, setActiveFloatingTool] = useState<
    null | 'diagnostics' | 'calculator' | 'safety'
  >(null);
  const [showExportMenu, setShowExportMenu] = useState(false);

  const inWorkspaceHistoryRef = useRef(false);
  const ignoreNextPopRef = useRef(false);
  const popStateSnapshotRef = useRef({
    showStartScreen: true,
    hasUnsavedChanges: false,
    showSaveModal: false,
    showSettingsModal: false,
    showOpenPicker: false,
    hasFloatingTool: false,
    showExportMenu: false,
  });
  popStateSnapshotRef.current = {
    showStartScreen,
    hasUnsavedChanges,
    showSaveModal,
    showSettingsModal,
    showOpenPicker,
    hasFloatingTool: activeFloatingTool !== null,
    showExportMenu,
  };

  const [pointsEntries, setPointsEntries] = useState<ProjectPointEntry[]>(() => {
    try {
      const saved = localStorage.getItem(POINTS_ENTRIES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(POINTS_ENTRIES_STORAGE_KEY, JSON.stringify(pointsEntries));
    } catch {
      // ignore
    }
  }, [pointsEntries]);

  const initialData = useMemo(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed.components) && Array.isArray(parsed.wires)) {
          return {
            components: parsed.components as PlacedComponent[],
            wires: parsed.wires as Wire[],
            annotations: Array.isArray(parsed.annotations)
              ? (parsed.annotations as TextAnnotation[])
              : [],
            titleBlock: parsed.titleBlock
              ? ({ ...DEFAULT_TITLE_BLOCK, ...parsed.titleBlock } as SchematicTitleBlock)
              : DEFAULT_TITLE_BLOCK,
            exerciseId: (parsed.exerciseId as string | null) ?? null,
          };
        }
      }
    } catch {
      // Ignore storage error
    }
    const first = cloneExercise(EXERCISES[0]);
    return {
      ...first,
      annotations: [] as TextAnnotation[],
      titleBlock: { ...DEFAULT_TITLE_BLOCK, projectName: EXERCISES[0].titleAr },
      exerciseId: EXERCISES[0].id,
    };
  }, []);

  const [components, setComponents] = useState<PlacedComponent[]>(initialData.components);
  const [wires, setWires] = useState<Wire[]>(initialData.wires);
  const [annotations, setAnnotations] = useState<TextAnnotation[]>(initialData.annotations);
  const [titleBlock, setTitleBlock] = useState<SchematicTitleBlock>(initialData.titleBlock);
  const [activeExerciseId, setActiveExerciseId] = useState<string | null>(initialData.exerciseId);
  const [history, setHistory] = useState<
    { components: PlacedComponent[]; wires: Wire[]; annotations: TextAnnotation[] }[]
  >([]);
  const [redoHistory, setRedoHistory] = useState<
    { components: PlacedComponent[]; wires: Wire[]; annotations: TextAnnotation[] }[]
  >([]);

  const [isSimRunning, setIsSimRunning] = useState(false);
  const [isPlcRunning, setIsPlcRunning] = useState(false);
  const [isSolarRunning, setIsSolarRunning] = useState(true);
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [selectedComponentIds, setSelectedComponentIds] = useState<string[]>([]);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [activeWireColor, setActiveWireColor] = useState<WireColor>('#dc2626');

  // Toggleable Slim Side Dropdown & Standalone Floating Export Flag
  const [showCircuitPalette, setShowCircuitPalette] = useState(false);
  const [isExportingSheet, setIsExportingSheet] = useState(false);

  const circuitSheetRef = useRef<HTMLDivElement | null>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const releaseTimeoutsRef = useRef<Record<string, number>>({});

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          components,
          wires,
          annotations,
          titleBlock,
          exerciseId: activeExerciseId,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [components, wires, annotations, titleBlock, activeExerciseId]);

  const getCircuitFingerprint = useCallback(
    (
      comps: PlacedComponent[],
      wrs: Wire[],
      anns: TextAnnotation[],
      tb: SchematicTitleBlock
    ) =>
      JSON.stringify({
        components: comps.map((c) => ({
          id: c.id,
          type: c.type,
          x: c.x,
          y: c.y,
          label: c.label,
          settings: c.settings,
          closed: c.state.closed,
          spdtPos: c.state.spdtPos,
          selectorPos: c.state.selectorPos,
          isDark: c.state.isDark,
          motionActive: c.state.motionActive,
          leakageSim: c.state.leakageSim,
          floatHigh: c.state.floatHigh,
          timer24On: c.state.timer24On,
        })),
        wires: wrs,
        annotations: anns,
        titleBlock: tb,
      }),
    []
  );

  useEffect(() => {
    if (showStartScreen || activeSection !== 'circuits') return;
    const fp = getCircuitFingerprint(components, wires, annotations, titleBlock);
    if (baselineJsonRef.current === null) {
      baselineJsonRef.current = fp;
      baselineSnapshotRef.current = {
        components: components.map((c) => ({
          ...c,
          state: { ...c.state },
          settings: { ...c.settings },
        })),
        wires: wires.map((w) => ({ ...w })),
        annotations: annotations.map((a) => ({ ...a })),
        titleBlock: { ...titleBlock },
        exerciseId: activeExerciseId,
      };
    } else {
      setHasUnsavedChanges(fp !== baselineJsonRef.current);
    }
  }, [
    showStartScreen,
    activeSection,
    components,
    wires,
    annotations,
    titleBlock,
    activeExerciseId,
    getCircuitFingerprint,
  ]);

  useEffect(() => {
    if (showStartScreen || activeSection !== 'points') return;
    const fp = JSON.stringify({
      entries: pointsEntries,
      title: pointsMetaRef.current.title,
      pointPrice: pointsMetaRef.current.pointPrice,
    });
    if (baselineJsonRef.current === null) {
      baselineJsonRef.current = fp;
      baselineSnapshotRef.current = {
        entries: pointsEntries.map((e) => ({ ...e })),
        title: pointsMetaRef.current.title,
        pointPrice: pointsMetaRef.current.pointPrice,
      };
    } else {
      setHasUnsavedChanges(fp !== baselineJsonRef.current);
    }
  }, [showStartScreen, activeSection, pointsEntries]);

  const handleChildSnapshot = useCallback(
    (sec: 'plc' | 'solar' | 'ceiling' | 'calculator' | 'ledger' | 'panel', snap: unknown) => {
      if (sec === 'plc') plcLiveRef.current = snap as PlcSavedPayload;
      if (sec === 'solar') solarLiveRef.current = snap as SolarSavedPayload;
      if (sec === 'ceiling') ceilingLiveRef.current = snap as CeilingSavedPayload;
      if (sec === 'calculator') calcLiveRef.current = snap as EngineeringCalcSavedPayload;
      if (sec === 'panel') panelLiveRef.current = snap as PanelSavedPayload;
      if (sec === 'ledger') {
        ledgerLiveRef.current = snap as DebtLedgerSavedPayload;
        return;
      }

      if (showStartScreen || activeSection !== sec) return;
      const fp = JSON.stringify(snap);
      if (baselineJsonRef.current === null) {
        baselineJsonRef.current = fp;
        baselineSnapshotRef.current = JSON.parse(fp);
      } else {
        setHasUnsavedChanges(fp !== baselineJsonRef.current);
      }
    },
    [showStartScreen, activeSection]
  );

  const pushHistory = useCallback(() => {
    setHistory((prev) => [
      ...prev.slice(-19),
      {
        components: components.map((c) => ({
          ...c,
          state: { ...c.state },
          settings: { ...c.settings },
        })),
        wires: wires.map((w) => ({ ...w })),
        annotations: annotations.map((a) => ({ ...a })),
      },
    ]);
    setRedoHistory([]);
  }, [components, wires, annotations]);

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setRedoHistory((r) => [
      ...r.slice(-19),
      {
        components: components.map((c) => ({
          ...c,
          state: { ...c.state },
          settings: { ...c.settings },
        })),
        wires: wires.map((w) => ({ ...w })),
        annotations: annotations.map((a) => ({ ...a })),
      },
    ]);
    setHistory((h) => h.slice(0, -1));
    setComponents(prev.components);
    setWires(prev.wires);
    setAnnotations(prev.annotations);
    setSelectedComponentId(null);
    setSelectedComponentIds([]);
    setSelectedWireId(null);
    setSelectedAnnotationId(null);
    announceIconBenefit('تراجع: إعادة آخر خطوة في الرسم والتوصيل');
  };

  const handleRedo = () => {
    if (redoHistory.length === 0) return;
    const next = redoHistory[redoHistory.length - 1];
    setHistory((h) => [
      ...h.slice(-19),
      {
        components: components.map((c) => ({
          ...c,
          state: { ...c.state },
          settings: { ...c.settings },
        })),
        wires: wires.map((w) => ({ ...w })),
        annotations: annotations.map((a) => ({ ...a })),
      },
    ]);
    setRedoHistory((r) => r.slice(0, -1));
    setComponents(next.components);
    setWires(next.wires);
    setAnnotations(next.annotations);
    setSelectedComponentId(null);
    setSelectedComponentIds([]);
    setSelectedWireId(null);
    setSelectedAnnotationId(null);
    announceIconBenefit('تقدم خطوة: استعادة التعديل المتراجع عنه');
  };

  const simulation = useMemo(
    () => solveCircuit(components, wires, isSimRunning),
    [components, wires, isSimRunning]
  );

  useEffect(() => {
    if (!isSimRunning) return;

    const interval = window.setInterval(() => {
      setComponents((prev) => {
        const simNow = solveCircuit(prev, wires, true);
        let changed = false;

        const next = prev.map((c) => {
          const st = { ...c.state };
          let itemChanged = false;

          if (simNow.trippedComponents.includes(c.id) && !st.tripped) {
            st.tripped = true;
            itemChanged = true;
          }
          if (simNow.blownFuses.includes(c.id) && !st.blown) {
            st.blown = true;
            itemChanged = true;
          }

          if (c.type === 'contactor' || c.type === 'timer') {
            const shouldEnergize = Boolean(simNow.energizedCoils[c.id]);
            if (Boolean(st.energized) !== shouldEnergize) {
              st.energized = shouldEnergize;
              itemChanged = true;
            }
            if (c.type === 'timer') {
              const target = c.settings.timerSec ?? 3;
              if (shouldEnergize) {
                if (!st.timerDone) {
                  const elapsed = Math.min(target, (st.timerElapsed ?? 0) + 0.2);
                  st.timerElapsed = Number(elapsed.toFixed(1));
                  if (elapsed >= target) st.timerDone = true;
                  itemChanged = true;
                }
              } else if ((st.timerElapsed ?? 0) > 0 || st.timerDone) {
                st.timerElapsed = 0;
                st.timerDone = false;
                itemChanged = true;
              }
            }
          }

          if (c.type === 'overload' && !st.tripped) {
            const overloadFault = simNow.faults.some(
              (f) => f.type === 'overload' && f.componentIds.includes(c.id)
            );
            if (overloadFault) {
              const heat = Math.min(100, (st.thermalHeat ?? 0) + 12);
              st.thermalHeat = heat;
              if (heat >= 100) st.tripped = true;
              itemChanged = true;
            } else if ((st.thermalHeat ?? 0) > 0) {
              st.thermalHeat = Math.max(0, (st.thermalHeat ?? 0) - 8);
              itemChanged = true;
            }
          }

          if (itemChanged) {
            changed = true;
            return { ...c, state: st };
          }
          return c;
        });

        return changed ? next : prev;
      });
    }, 200);

    return () => window.clearInterval(interval);
  }, [isSimRunning, wires]);

  const toggleSimulation = () => {
    if (isSimRunning) {
      setIsSimRunning(false);
      setComponents((prev) =>
        prev.map((c) => ({
          ...c,
          state: {
            ...c.state,
            energized: false,
            timerElapsed: 0,
            timerDone: false,
            pressed: false,
            thermalHeat: 0,
          },
        }))
      );
      announceIconBenefit('إيقاف التشغيل والمحاكاة للتعديل بأمان');
    } else {
      setIsSimRunning(true);
      announceIconBenefit('تشغيل المحاكاة: اختبار مرور التيار واكتشاف الأعطال');
    }
  };

  const loadExercise = (ex: ExerciseDefinition) => {
    pushHistory();
    setIsSimRunning(false);
    const prepared = prepareExampleCircuitForSheet(ex, workshopSettings.defaultPaperSize);
    setComponents(prepared.components);
    setWires(prepared.wires);
    setAnnotations([]);
    setTitleBlock({
      ...DEFAULT_TITLE_BLOCK,
      paperSize: prepared.paperSize,
      engineerName: workshopSettings.ownerDisplayName || DEFAULT_TITLE_BLOCK.engineerName,
      projectName: ex.titleAr,
    });
    setActiveExerciseId(ex.id);
    setActiveWorkName(ex.titleAr);
    setSelectedComponentId(null);
    setSelectedWireId(null);
    setSelectedAnnotationId(null);
    setShowOpenPicker(false);
    setCircuitFitTrigger((n) => n + 1);
  };

  const handleClearCanvas = () => {
    pushHistory();
    setIsSimRunning(false);
    setComponents([]);
    setWires([]);
    setAnnotations([]);
    setTitleBlock({
      ...DEFAULT_TITLE_BLOCK,
      paperSize: workshopSettings.defaultPaperSize,
      engineerName: workshopSettings.ownerDisplayName || DEFAULT_TITLE_BLOCK.engineerName,
      projectName: 'مخطط جديد',
    });
    setActiveExerciseId(null);
    setSelectedComponentId(null);
    setSelectedWireId(null);
    setSelectedAnnotationId(null);
  };

  const handleClearWiresOnly = () => {
    pushHistory();
    setIsSimRunning(false);
    setWires([]);
    setSelectedWireId(null);
    announceIconBenefit('مسح الأسلاك فقط للإعادة والتدريب على التوصيل');
  };

  const handleAddComponentFromPalette = (type: ComponentType) => {
    pushHistory();
    const countSame = components.filter((c) => c.type === type).length;
    const offset = (components.length % 6) * 40;
    const newComp = createPlacedComponent(type, 120 + offset, 120 + offset, countSame);
    setComponents((prev) => [...prev, newComp]);
    setSelectedComponentId(newComp.id);
    setSelectedAnnotationId(null);
  };

  const handleDropNewComponent = (type: ComponentType, x: number, y: number) => {
    pushHistory();
    const countSame = components.filter((c) => c.type === type).length;
    const newComp = createPlacedComponent(type, x, y, countSame);
    setComponents((prev) => [...prev, newComp]);
    setSelectedComponentId(newComp.id);
    setSelectedAnnotationId(null);
  };

  const handleMoveComponent = (id: string, x: number, y: number) => {
    setComponents((prev) => prev.map((c) => (c.id === id ? { ...c, x, y } : c)));
  };

  const handleMoveMultipleComponents = (positions: { id: string; x: number; y: number }[]) => {
    const posMap = new Map(positions.map((p) => [p.id, p]));
    setComponents((prev) =>
      prev.map((c) => {
        const p = posMap.get(c.id);
        return p ? { ...c, x: p.x, y: p.y } : c;
      })
    );
  };

  const handleAddTextAnnotation = () => {
    pushHistory();
    const newAnn: TextAnnotation = {
      id: `txt_${Date.now()}`,
      x: 160 + (annotations.length % 4) * 30,
      y: 80 + (annotations.length % 4) * 30,
      text: 'ملاحظة فنية',
      color: '#1e293b',
      fontSize: 14,
    };
    setAnnotations((prev) => [...prev, newAnn]);
    setSelectedAnnotationId(newAnn.id);
    setSelectedComponentId(null);
    setSelectedWireId(null);
    announceIconBenefit('إضافة نص: يمكنك سحبه وتعديل نصه ولونه فوق المخطط');
  };

  const handleMoveAnnotation = (id: string, x: number, y: number) => {
    setAnnotations((prev) => prev.map((a) => (a.id === id ? { ...a, x, y } : a)));
  };

  const handleUpdateAnnotation = (id: string, patch: Partial<TextAnnotation>) => {
    setAnnotations((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const handleDeleteAnnotation = (id: string) => {
    pushHistory();
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
    if (selectedAnnotationId === id) setSelectedAnnotationId(null);
  };

  const handleAddWire = (
    fromCompId: string,
    fromTermId: string,
    toCompId: string,
    toTermId: string
  ) => {
    const exists = wires.some(
      (w) =>
        (w.fromComponentId === fromCompId &&
          w.fromTerminalId === fromTermId &&
          w.toComponentId === toCompId &&
          w.toTerminalId === toTermId) ||
        (w.fromComponentId === toCompId &&
          w.fromTerminalId === toTermId &&
          w.toComponentId === fromCompId &&
          w.toTerminalId === fromTermId)
    );
    if (exists) return;

    pushHistory();

    const fromComp = components.find((c) => c.id === fromCompId);
    const toComp = components.find((c) => c.id === toCompId);
    let chosenColor = activeWireColor;
    if (fromTermId === 'N' || toTermId === 'N') chosenColor = '#0284c7';
    else if (fromComp?.type === 'source_3ph' && fromTermId === 'L1') chosenColor = '#92400e';
    else if (fromComp?.type === 'source_3ph' && fromTermId === 'L2') chosenColor = '#1e293b';
    else if (fromComp?.type === 'source_3ph' && fromTermId === 'L3') chosenColor = '#64748b';
    else if (toComp?.type === 'source_3ph' && toTermId === 'L1') chosenColor = '#92400e';

    const newWire: Wire = {
      id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fromComponentId: fromCompId,
      fromTerminalId: fromTermId,
      toComponentId: toCompId,
      toTerminalId: toTermId,
      color: chosenColor,
    };
    setWires((prev) => [...prev, newWire]);
  };

  const handleDeleteWire = (wireId: string) => {
    pushHistory();
    setWires((prev) => prev.filter((w) => w.id !== wireId));
    if (selectedWireId === wireId) setSelectedWireId(null);
  };

  const handleUpdateComponent = (id: string, patch: Partial<PlacedComponent>) => {
    setComponents((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleDeleteComponent = (id: string) => {
    pushHistory();
    setComponents((prev) => prev.filter((c) => c.id !== id));
    setWires((prev) => prev.filter((w) => w.fromComponentId !== id && w.toComponentId !== id));
    if (selectedComponentId === id) setSelectedComponentId(null);
    setSelectedComponentIds((prev) => prev.filter((x) => x !== id));
  };

  const handleDeleteMultipleComponents = (ids: string[]) => {
    if (ids.length === 0) return;
    pushHistory();
    const idSet = new Set(ids);
    setComponents((prev) => prev.filter((c) => !idSet.has(c.id)));
    setWires((prev) =>
      prev.filter((w) => !idSet.has(w.fromComponentId) && !idSet.has(w.toComponentId))
    );
    setSelectedComponentId(null);
    setSelectedComponentIds([]);
    announceIconBenefit(`تم حذف ${ids.length} عناصر محددة`);
  };

  const handleDuplicateComponent = (id: string) => {
    const src = components.find((c) => c.id === id);
    if (!src) return;
    pushHistory();
    const copyId = `${src.type}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const baseLabel = src.label.replace(/\s*\(نسخة.*\)$/, '');
    const copyNum = components.filter((c) => c.label.startsWith(baseLabel)).length + 1;
    const cloned: PlacedComponent = {
      ...src,
      id: copyId,
      x: src.x + 44,
      y: src.y + 44,
      label: `${baseLabel} (${copyNum})`,
      state: {
        ...src.state,
        energized: false,
        tripped: false,
        blown: false,
        pressed: false,
        timerElapsed: 0,
        timerDone: false,
        thermalHeat: 0,
      },
      settings: { ...src.settings },
    };
    setComponents((prev) => [...prev, cloned]);
    setSelectedComponentId(copyId);
    setSelectedComponentIds([copyId]);
    announceIconBenefit('تم نسخ القطعة المحددة');
  };

  const handleDuplicateMultipleComponents = (ids: string[]) => {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    const sources = components.filter((c) => idSet.has(c.id));
    if (sources.length === 0) return;
    pushHistory();
    const clones: PlacedComponent[] = sources.map((src, i) => ({
      ...src,
      id: `${src.type}_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
      x: src.x + 48,
      y: src.y + 48,
      label: `${src.label}*`,
      state: {
        ...src.state,
        energized: false,
        tripped: false,
        blown: false,
        pressed: false,
        timerElapsed: 0,
        timerDone: false,
        thermalHeat: 0,
      },
      settings: { ...src.settings },
    }));
    setComponents((prev) => [...prev, ...clones]);
    setSelectedComponentIds(clones.map((c) => c.id));
    setSelectedComponentId(clones.length === 1 ? clones[0].id : null);
    announceIconBenefit(`تم نسخ ${clones.length} عناصر معاً`);
  };

  const handleSelectAllComponents = useCallback(() => {
    if (components.length === 0) {
      announceIconBenefit('تحديد الكل: لا توجد عناصر على الورقة بعد');
      return;
    }
    const allIds = components.map((c) => c.id);
    setSelectedComponentIds(allIds);
    setSelectedComponentId(allIds.length === 1 ? allIds[0] : null);
    setSelectedWireId(null);
    setSelectedAnnotationId(null);
    announceIconBenefit(`تم تحديد جميع العناصر (${allIds.length}) — اسحب أي عنصر لتحريك الجميع أو انسخ/احذف`);
  }, [components, announceIconBenefit]);

  useEffect(() => {
    if (showStartScreen || activeSection !== 'circuits') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'a' || e.key === 'A')) {
        const tag = document.activeElement?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          e.preventDefault();
          handleSelectAllComponents();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showStartScreen, activeSection, handleSelectAllComponents]);

  const handleDeleteCurrentSelection = () => {
    if (selectedWireId) {
      handleDeleteWire(selectedWireId);
      announceIconBenefit('تم حذف السلك المحدد');
    } else if (selectedAnnotationId) {
      handleDeleteAnnotation(selectedAnnotationId);
      announceIconBenefit('تم حذف النص المحدد');
    } else if (selectedComponentIds.length > 1) {
      handleDeleteMultipleComponents(selectedComponentIds);
    } else if (selectedComponentId) {
      handleDeleteComponent(selectedComponentId);
      announceIconBenefit('تم حذف القطعة المحددة');
    } else {
      announceIconBenefit('حذف العنصر: حدد قطعة أو سلكاً أولاً ثم اضغط حذف');
    }
  };

  const handleDuplicateCurrentSelection = () => {
    if (selectedComponentIds.length > 1) {
      handleDuplicateMultipleComponents(selectedComponentIds);
    } else if (selectedComponentId) {
      handleDuplicateComponent(selectedComponentId);
    } else {
      announceIconBenefit('نسخ العنصر: حدد قطعة أولاً ثم اضغط نسخ');
    }
  };

  const handleExportCircuitPdfOrImage = async (format: 'pdf' | 'png') => {
    if (!circuitSheetRef.current || isExportingSheet) return;
    setShowExportMenu(false);
    setIsExportingSheet(true);
    announceIconBenefit(
      format === 'pdf'
        ? `جاري تصدير ورقة المخطط (${titleBlock.paperSize ?? 'A4'}) بصيغة PDF...`
        : `جاري تصدير ورقة المخطط (${titleBlock.paperSize ?? 'A4'}) كصورة PNG...`
    );
    try {
      await exportEngineeringSheetFile(
        circuitSheetRef.current,
        titleBlock.paperSize ?? 'A4',
        titleBlock.drawingNo || titleBlock.projectName || 'circuit',
        format
      );
      announceIconBenefit(
        format === 'pdf' ? 'تم تنزيل ملف PDF الهندسي بنجاح' : 'تم تنزيل صورة المخطط بنجاح'
      );
    } catch {
      announceIconBenefit('تعذر التصدير المباشر، استخدم زر الطباعة كبديل');
    } finally {
      setIsExportingSheet(false);
    }
  };

  const handleExportCircuitJson = () => {
    const data = {
      app: 'electrician-workshop',
      components,
      wires,
      annotations,
      titleBlock,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(titleBlock.projectName || 'circuit').replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    announceIconBenefit('تصدير المشروع: تم تنزيل ملف المشروع بصيغة JSON');
  };

  const handleImportCircuitJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.components) && Array.isArray(parsed.wires)) {
          pushHistory();
          setIsSimRunning(false);
          setComponents(parsed.components);
          setWires(parsed.wires);
          setAnnotations(Array.isArray(parsed.annotations) ? parsed.annotations : []);
          if (parsed.titleBlock) {
            setTitleBlock({ ...DEFAULT_TITLE_BLOCK, ...parsed.titleBlock });
          }
          setActiveExerciseId(null);
          announceIconBenefit('استيراد مشروع: تم فتح المخطط من جهازك بنجاح');
        }
      } catch {
        announceIconBenefit('ملف غير صالح: اختر ملف مشروع بصيغة JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleComponentInteractiveAction = (
    compId: string,
    action: 'toggle' | 'press_down' | 'press_up' | 'reset' | 'test_trip'
  ) => {
    if (action === 'press_down') {
      if (releaseTimeoutsRef.current[compId]) {
        window.clearTimeout(releaseTimeoutsRef.current[compId]);
        delete releaseTimeoutsRef.current[compId];
      }
      setComponents((prev) => {
        const updated = prev.map((c) =>
          c.id === compId ? { ...c, state: { ...c.state, pressed: true } } : c
        );
        if (isSimRunning) {
          const immediate = solveCircuit(updated, wires, true);
          return updated.map((c) =>
            c.type === 'contactor' || c.type === 'timer'
              ? { ...c, state: { ...c.state, energized: Boolean(immediate.energizedCoils[c.id]) } }
              : c
          );
        }
        return updated;
      });
      return;
    }

    if (action === 'press_up') {
      releaseTimeoutsRef.current[compId] = window.setTimeout(() => {
        setComponents((prev) =>
          prev.map((c) =>
            c.id === compId ? { ...c, state: { ...c.state, pressed: false } } : c
          )
        );
      }, 220);
      return;
    }

    setComponents((prev) =>
      prev.map((c) => {
        if (c.id !== compId) return c;
        if (action === 'test_trip') {
          return {
            ...c,
            state: {
              ...c.state,
              tripped: true,
              closed: false,
            },
          };
        }
        if (action === 'reset') {
          return {
            ...c,
            state: {
              ...c.state,
              tripped: false,
              blown: false,
              leakageSim: false,
              thermalHeat: 0,
              closed:
                c.type === 'mcb_1p' ||
                c.type === 'mcb_2p' ||
                c.type === 'mcb_3p' ||
                c.type === 'mccb_3p' ||
                c.type === 'rccb' ||
                c.type === 'rcbo_1p'
                  ? true
                  : c.state.closed,
            },
          };
        }
        if (action === 'toggle') {
          if (c.type === 'switch_spdt') {
            return {
              ...c,
              state: { ...c.state, spdtPos: c.state.spdtPos === 'A' ? 'B' : 'A' },
            };
          }
          if (c.type === 'selector_switch') {
            const cur = c.state.selectorPos ?? 1;
            const next: 0 | 1 | 2 = cur === 1 ? 0 : cur === 0 ? 2 : 1;
            return {
              ...c,
              state: { ...c.state, selectorPos: next },
            };
          }
          if (c.type === 'photocell') {
            return {
              ...c,
              state: { ...c.state, isDark: !(c.state.isDark !== false) },
            };
          }
          if (c.type === 'motion_sensor') {
            return {
              ...c,
              state: { ...c.state, motionActive: !c.state.motionActive },
            };
          }
          if (c.type === 'emergency_stop' || c.type === 'limit_switch') {
            return {
              ...c,
              state: { ...c.state, pressed: !c.state.pressed },
            };
          }
          if (c.type === 'float_switch') {
            return {
              ...c,
              state: { ...c.state, floatHigh: !c.state.floatHigh },
            };
          }
          if (c.type === 'timer_24h') {
            return {
              ...c,
              state: { ...c.state, timer24On: !(c.state.timer24On !== false) },
            };
          }
          if (c.type === 'rccb' || c.type === 'rcbo_1p') {
            if (c.state.tripped) return c;
            return {
              ...c,
              state: { ...c.state, closed: c.state.closed === false },
            };
          }
          if (c.type === 'overload') {
            return {
              ...c,
              state: { ...c.state, tripped: !c.state.tripped, thermalHeat: 0 },
            };
          }
          return {
            ...c,
            state: { ...c.state, closed: !c.state.closed },
          };
        }
        return c;
      })
    );
  };

  // StartScreen Launch Handler
  const handleStartLaunch = (action: StartLaunchAction) => {
    const { section, mode, exampleId, panelPresetId, savedProject } = action;

    baselineJsonRef.current = null;
    baselineSnapshotRef.current = null;
    setHasUnsavedChanges(false);
    activeProjectIdRef.current = mode === 'saved' && savedProject ? savedProject.id : null;
    activeProjectNameRef.current = mode === 'saved' && savedProject ? savedProject.nameAr : null;
    activeCustomerNameRef.current =
      mode === 'saved' && savedProject ? savedProject.customerName || null : null;

    const targetSection: AppSectionId = section;
    let resolvedWorkName: string | null =
      mode === 'saved' && savedProject ? savedProject.nameAr : SECTION_NAMES_AR[targetSection];

    if (targetSection === 'circuits') {
      setIsSimRunning(false);
      setCircuitViewMode('iec');
      setShowCircuitPalette(false);
      const savedCircuitCat =
        mode === 'saved' && savedProject
          ? (savedProject.payload as { circuitCategory?: 'residential' | 'industrial' })?.circuitCategory
          : undefined;
      setActiveCircuitBranch(action.circuitCategory ?? savedCircuitCat ?? 'residential');
      if (mode === 'new') {
        setComponents([]);
        setWires([]);
        setAnnotations([]);
        setTitleBlock({
          ...DEFAULT_TITLE_BLOCK,
          paperSize: workshopSettings.defaultPaperSize,
          engineerName: workshopSettings.ownerDisplayName || DEFAULT_TITLE_BLOCK.engineerName,
          projectName: 'مخطط جديد',
        });
        setActiveExerciseId(null);
        resolvedWorkName =
          action.circuitCategory === 'industrial' ? 'مخطط كهربائي جديد' : 'دائرة منزلية جديدة';
        setCircuitFitTrigger((n) => n + 1);
      } else if (mode === 'example') {
        const ex = EXERCISES.find((e) => e.id === exampleId) ?? EXERCISES[0];
        const prepared = prepareExampleCircuitForSheet(ex, workshopSettings.defaultPaperSize);
        setComponents(prepared.components);
        setWires(prepared.wires);
        setAnnotations([]);
        setTitleBlock({
          ...DEFAULT_TITLE_BLOCK,
          paperSize: prepared.paperSize,
          engineerName: workshopSettings.ownerDisplayName || DEFAULT_TITLE_BLOCK.engineerName,
          projectName: ex.titleAr,
        });
        setActiveExerciseId(ex.id);
        setActiveCircuitBranch(ex.category === 'residential' ? 'residential' : 'industrial');
        resolvedWorkName = ex.titleAr;
        setCircuitFitTrigger((n) => n + 1);
      } else if (mode === 'saved' && savedProject) {
        const p = savedProject.payload as {
          components: PlacedComponent[];
          wires: Wire[];
          annotations?: TextAnnotation[];
          titleBlock?: SchematicTitleBlock;
          exerciseId: string | null;
        };
        setComponents(p.components ?? []);
        setWires(p.wires ?? []);
        setAnnotations(p.annotations ?? []);
        setTitleBlock(
          p.titleBlock ?? {
            ...DEFAULT_TITLE_BLOCK,
            paperSize: workshopSettings.defaultPaperSize,
            projectName: savedProject.nameAr,
          }
        );
        setActiveExerciseId(p.exerciseId ?? null);
        setCircuitFitTrigger((n) => n + 1);
      }
    } else if (targetSection === 'panel') {
      setActiveCircuitBranch(null);
      if (mode === 'example') {
        const ex = PANEL_EXAMPLES.find((e) => e.id === panelPresetId) ?? PANEL_EXAMPLES[0];
        setPanelSeed(JSON.parse(JSON.stringify(ex.payload)) as PanelSavedPayload);
        resolvedWorkName = ex.titleAr;
      } else if (mode === 'saved' && savedProject) {
        setPanelSeed(savedProject.payload as PanelSavedPayload);
      } else if (mode === 'new') {
        setPanelSeed({
          titleAr: 'بدي سيركت جديدة',
          boardKind: 'home_db',
          mountType: 'flush',
          totalSlots: 18,
          modules: [],
          hasNeutralBar: true,
          hasEarthBar: true,
          hasCombBusbar: true,
          customAccessories: [],
        });
        resolvedWorkName = 'لوحة توزيع جديدة';
      } else {
        setPanelSeed(null);
        resolvedWorkName = SECTION_NAMES_AR.panel;
      }
    } else if (targetSection === 'plc') {
      setIsPlcRunning(false);
      if (mode === 'plc_course') {
        const st1 = PLC_GUIDED_STAGES[0];
        setPlcCourseLaunch({ open: true, nonce: Date.now() });
        setPlcSeed({
          inputs: st1.inputs.map((i) => ({ ...i, active: false })),
          rungs: st1.rungs.map((r) => ({
            ...r,
            contacts: r.contacts.map((c) => (c ? { ...c } : null)),
            branchContacts: r.branchContacts.map((c) => (c ? { ...c } : null)),
            output: r.output ? { ...r.output } : null,
          })),
          exerciseId: st1.id,
        });
        resolvedWorkName = 'دورة تعلّم الـ PLC';
      } else {
        setPlcCourseLaunch({ open: false, nonce: Date.now() });
        if (mode === 'new') {
          setPlcSeed({
            inputs: PLC_EXERCISES[0].inputs.map((i) => ({ ...i, active: false })),
            rungs: [
              {
                id: `rung_${Date.now()}`,
                commentAr: 'سطر برمجي جديد',
                contacts: [null, null, null, null],
                branchContacts: [null, null],
                output: null,
              },
            ],
            exerciseId: null,
          });
          resolvedWorkName = 'برنامج PLC جديد';
        } else if (mode === 'example') {
          const ex = PLC_EXERCISES.find((e) => e.id === exampleId) ?? PLC_EXERCISES[0];
          setPlcSeed({
            inputs: ex.inputs.map((i) => ({ ...i })),
            rungs: ex.rungs.map((r) => ({
              ...r,
              contacts: r.contacts.map((c) => (c ? { ...c } : null)),
              branchContacts: r.branchContacts.map((c) => (c ? { ...c } : null)),
              output: r.output ? { ...r.output } : null,
            })),
            exerciseId: ex.id,
          });
          resolvedWorkName = ex.titleAr;
        } else if (mode === 'saved' && savedProject) {
          setPlcSeed(savedProject.payload as PlcSavedPayload);
        }
      }
    } else if (targetSection === 'solar') {
      if (mode === 'example') {
        const ex =
          SOLAR_BUILDER_EXAMPLES.find((e) => e.id === exampleId) ?? SOLAR_BUILDER_EXAMPLES[0];
        setSolarSeed({
          loads: [],
          assumptions: { ...DEFAULT_SOLAR_ASSUMPTIONS },
          solarMode: 'builder',
          builderNodes: ex.nodes.map((n) => ({ ...n })),
          builderWires: ex.wires.map((w) => ({ ...w })),
        });
        resolvedWorkName = ex.titleAr;
      } else if (mode === 'saved' && savedProject) {
        setSolarSeed(savedProject.payload as SolarSavedPayload);
      } else {
        setSolarSeed({
          loads: [],
          assumptions: { ...DEFAULT_SOLAR_ASSUMPTIONS },
          solarMode: 'builder',
          builderNodes: [],
          builderWires: [],
        });
        resolvedWorkName = 'مشروع طاقة شمسية جديد';
      }
    } else if (targetSection === 'points') {
      if (mode === 'new') {
        setPointsEntries([]);
        setPointsTitleSeed('مشروع نقاط جديد');
        setPointsPriceSeed(workshopSettings.defaultPointPrice || 5000);
        pointsMetaRef.current = {
          title: 'مشروع نقاط جديد',
          pointPrice: workshopSettings.defaultPointPrice || 5000,
        };
        resolvedWorkName = 'مشروع نقاط جديد';
        setPointsLaunchViewMode('editor');
        setPointsLaunchNonce((n) => n + 1);
      } else if (mode === 'saved' && savedProject) {
        const p = savedProject.payload as {
          entries: ProjectPointEntry[];
          title: string;
          pointPrice: number;
        };
        const t = p.title ?? savedProject.nameAr;
        const pr = p.pointPrice ?? workshopSettings.defaultPointPrice ?? 5000;
        setPointsEntries(p.entries ?? []);
        setPointsTitleSeed(t);
        setPointsPriceSeed(pr);
        pointsMetaRef.current = { title: t, pointPrice: pr };
        setPointsLaunchViewMode('editor');
        setPointsLaunchNonce((n) => n + 1);
      } else if (mode === 'resume') {
        setPointsTitleSeed(undefined);
        setPointsPriceSeed(undefined);
        resolvedWorkName = SECTION_NAMES_AR.points;
        setPointsLaunchViewMode('saved_list');
        setPointsLaunchNonce((n) => n + 1);
      }
    } else if (targetSection === 'ceiling') {
      if (mode === 'new') {
        setCeilingSeed({
          rooms: [{ id: 'rm_new', nameAr: 'غرفة 1', xM: 1, yM: 1, widthM: 5, lengthM: 4, heightM: 3.2 }],
          walls: [],
          stage: 'ceiling',
          elements: [],
          pipes: [],
          checklist: DEFAULT_PRE_POUR_CHECKLIST.map((c) => ({ ...c, checked: false })),
          bgImage: null,
          bgWidthM: 12,
          bgOpacity: 0.55,
        });
        resolvedWorkName = 'مخطط سقف جديد';
      } else if (mode === 'saved' && savedProject) {
        setCeilingSeed(savedProject.payload as CeilingSavedPayload);
      }
    } else if (targetSection === 'calculator') {
      if (mode === 'new') {
        setCalcSeed({
          systemMode: 'ac_1ph',
          calcTab: 'sizing',
          loads: [{ id: `ld_${Date.now()}`, nameAr: 'سبلت 2 طن', value: 2600, unit: 'W', qty: 1 }],
          voltage: 230,
          cosPhi: 0.85,
          lengthM: 20,
          material: 'copper',
          maxDropPct: 3,
          ohmsKnownPair: 'VI',
          ohmsV: 230,
          ohmsI: 12,
          ohmsR: 19.17,
          ohmsP: 2760,
        });
        resolvedWorkName = 'حساب أسلاك جديد';
      } else if (mode === 'saved' && savedProject) {
        setCalcSeed(savedProject.payload as EngineeringCalcSavedPayload);
      } else if (mode === 'resume') {
        setCalcSeed(null);
      }
    } else if (targetSection === 'ledger') {
      if (mode === 'new') {
        setLedgerSeed({ entries: [] });
        resolvedWorkName = 'دفتر ديون جديد';
      } else if (mode === 'saved' && savedProject) {
        setLedgerSeed(savedProject.payload as DebtLedgerSavedPayload);
      } else if (mode === 'resume') {
        setLedgerSeed(null);
      }
    }

    setActiveWorkName(resolvedWorkName);
    setActiveSection(targetSection);
    setShowStartScreen(false);
    if (!inWorkspaceHistoryRef.current) {
      try {
        window.history.pushState({ workshopSection: targetSection }, '');
        inWorkspaceHistoryRef.current = true;
      } catch {
        // ignore history error
      }
    }
  };

  const performSaveCurrentSection = useCallback(
    (customName?: string, customCustomer?: string, saveAsNew?: boolean) => {
      const effectiveSection: AppSectionId = activeSection;

      const nameAr =
        customName?.trim() ||
        activeProjectNameRef.current ||
        `${SECTION_NAMES_AR[effectiveSection]} - ${new Date().toLocaleDateString('ar-IQ')}`;
      const resolvedCustomer =
        customCustomer !== undefined
          ? customCustomer.trim() || undefined
          : activeCustomerNameRef.current?.trim() || undefined;
      let summaryAr = '';
      let payload: unknown = null;

      if (effectiveSection === 'circuits') {
        const updatedTitleBlock = { ...titleBlock, projectName: nameAr };
        setTitleBlock(updatedTitleBlock);
        summaryAr = `${components.length} قطعة · ${wires.length} سلك`;
        payload = {
          components,
          wires,
          annotations,
          titleBlock: updatedTitleBlock,
          exerciseId: activeExerciseId,
          circuitCategory: activeCircuitBranch ?? 'residential',
        };
        baselineJsonRef.current = getCircuitFingerprint(components, wires, annotations, updatedTitleBlock);
        baselineSnapshotRef.current = payload;
      } else if (effectiveSection === 'plc') {
        const snap = plcLiveRef.current;
        summaryAr = `${snap?.rungs.length ?? 1} أسطر سلم`;
        payload = snap;
        baselineJsonRef.current = JSON.stringify(snap);
        baselineSnapshotRef.current = snap ? JSON.parse(JSON.stringify(snap)) : null;
      } else if (effectiveSection === 'solar') {
        const snap = solarLiveRef.current;
        summaryAr = `${snap?.builderNodes?.length ?? 0} عناصر شمسية · ${snap?.builderWires?.length ?? 0} أسلاك`;
        payload = snap;
        baselineJsonRef.current = JSON.stringify(snap);
        baselineSnapshotRef.current = snap ? JSON.parse(JSON.stringify(snap)) : null;
      } else if (effectiveSection === 'points') {
        summaryAr = `${pointsEntries.length} بند حساب`;
        payload = {
          entries: pointsEntries,
          title: pointsMetaRef.current.title,
          pointPrice: pointsMetaRef.current.pointPrice,
        };
        baselineJsonRef.current = JSON.stringify(payload);
        baselineSnapshotRef.current = JSON.parse(JSON.stringify(payload));
      } else if (effectiveSection === 'ceiling') {
        const snap = ceilingLiveRef.current;
        summaryAr = `${snap?.rooms.length ?? 0} غرف · ${snap?.elements.length ?? 0} عناصر`;
        payload = snap;
        baselineJsonRef.current = JSON.stringify(snap);
        baselineSnapshotRef.current = snap ? JSON.parse(JSON.stringify(snap)) : null;
      } else if (effectiveSection === 'calculator') {
        const snap = calcLiveRef.current;
        summaryAr = `${snap?.homeLoads?.length ?? snap?.loads.length ?? 0} أحمال · ${snap?.homeVoltage ?? snap?.voltage ?? 230}V`;
        payload = snap;
        baselineJsonRef.current = JSON.stringify(snap);
        baselineSnapshotRef.current = snap ? JSON.parse(JSON.stringify(snap)) : null;
      } else if (effectiveSection === 'ledger') {
        const snap = ledgerLiveRef.current;
        summaryAr = `${snap?.entries.length ?? 0} قيد مالي`;
        payload = snap;
        baselineJsonRef.current = JSON.stringify(snap);
        baselineSnapshotRef.current = snap ? JSON.parse(JSON.stringify(snap)) : null;
      } else if (effectiveSection === 'panel') {
        const snap = panelLiveRef.current;
        summaryAr = `${snap?.modules.length ?? 0} قاطع · ${snap?.totalSlots ?? 18} خط`;
        payload = snap;
        baselineJsonRef.current = JSON.stringify(snap);
        baselineSnapshotRef.current = snap ? JSON.parse(JSON.stringify(snap)) : null;
      }

      const id =
        saveAsNew || !activeProjectIdRef.current
          ? `proj_${effectiveSection}_${Date.now()}`
          : activeProjectIdRef.current;
      activeProjectIdRef.current = id;
      activeProjectNameRef.current = nameAr;
      activeCustomerNameRef.current = resolvedCustomer ?? null;

      const updated = saveProjectToStore({
        id,
        section: effectiveSection,
        nameAr,
        customerName: resolvedCustomer,
        updatedAt: Date.now(),
        summaryAr,
        payload,
      });
      setRecentProjects(updated);
      setActiveWorkName(nameAr);
      setHasUnsavedChanges(false);
    },
    [
      activeSection,
      activeCircuitBranch,
      components,
      wires,
      annotations,
      titleBlock,
      activeExerciseId,
      pointsEntries,
      getCircuitFingerprint,
    ]
  );

  const [customerSelectChoice, setCustomerSelectChoice] = useState<string>('');

  const handleOpenSaveModal = () => {
    const defaultCustomer =
      activeCustomerNameRef.current ||
      (activeSection === 'points' && pointsMetaRef.current.title !== 'حساب مشروع كهرباء'
        ? pointsMetaRef.current.title
        : '');
    setSaveNameInput(
      activeProjectNameRef.current ||
        (activeCustomerNameRef.current
          ? `${SECTION_NAMES_AR[activeSection]} - ${activeCustomerNameRef.current}`
          : activeSection === 'points' && pointsMetaRef.current.title !== 'حساب مشروع كهرباء'
          ? pointsMetaRef.current.title
          : `${SECTION_NAMES_AR[activeSection]} - ${new Date().toLocaleDateString('ar-IQ')}`)
    );
    setSaveCustomerInput(defaultCustomer);
    const isKnown = knownCustomerNames.includes(defaultCustomer);
    setCustomerSelectChoice(
      !defaultCustomer ? '' : isKnown ? defaultCustomer : '__custom__'
    );
    setCircuitsSaveTarget('current_sheet');
    setShowSaveModal(true);
  };

  const handleConfirmSaveProject = (e: React.FormEvent) => {
    e.preventDefault();
    const saveAsNew =
      activeSection === 'circuits' &&
      activeCircuitBranch === 'industrial' &&
      circuitsSaveTarget === 'new_file';
    performSaveCurrentSection(saveNameInput, saveCustomerInput, saveAsNew);
    setShowSaveModal(false);
    setSaveSuccessMsg(
      saveAsNew
        ? 'تم حفظ المخطط كملف جديد'
        : activeSection === 'circuits' && activeCircuitBranch === 'industrial'
        ? 'تم الحفظ على الورقة الحالية بنجاح'
        : 'تم الحفظ في المشاريع الأخيرة'
    );
    window.setTimeout(() => setSaveSuccessMsg(null), 2400);
  };

  const executeNavigation = useCallback(
    (
      target: { type: 'home'; tab?: BottomNavTab } | { type: 'section'; section: AppSectionId },
      fromPopState = false
    ) => {
      baselineJsonRef.current = null;
      baselineSnapshotRef.current = null;
      setHasUnsavedChanges(false);
      activeProjectIdRef.current = null;
      activeProjectNameRef.current = null;
      activeCustomerNameRef.current = null;
      setActiveWorkName(null);

      if (target.type === 'home') {
        if (target.tab) setBottomTab(target.tab);
        setShowCircuitsHub(false);
        setShowStartScreen(true);
        if (!fromPopState && inWorkspaceHistoryRef.current) {
          inWorkspaceHistoryRef.current = false;
          ignoreNextPopRef.current = true;
          try {
            window.history.back();
          } catch {
            ignoreNextPopRef.current = false;
          }
        }
      } else {
        setActiveSection(target.section);
      }
    },
    []
  );

  const requestNavigation = useCallback(
    (
      target: { type: 'home'; tab?: BottomNavTab } | { type: 'section'; section: AppSectionId },
      fromPopState = false
    ) => {
      if (target.type === 'section' && target.section === activeSection) return;
      if (hasUnsavedChanges) {
        setPendingNavigation(target);
        return;
      }
      executeNavigation(target, fromPopState);
    },
    [activeSection, hasUnsavedChanges, executeNavigation]
  );

  // Support standard phone hardware/gesture Back button to exit workspace cleanly
  useEffect(() => {
    const onPopState = () => {
      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        return;
      }
      const snap = popStateSnapshotRef.current;
      if (snap.showStartScreen) return;

      if (
        snap.showSaveModal ||
        snap.showSettingsModal ||
        snap.showOpenPicker ||
        snap.hasFloatingTool ||
        snap.showExportMenu
      ) {
        setShowSaveModal(false);
        setShowSettingsModal(false);
        setShowOpenPicker(false);
        setActiveFloatingTool(null);
        setShowExportMenu(false);
        try {
          window.history.pushState({ workshopSection: 'modal_closed' }, '');
          inWorkspaceHistoryRef.current = true;
        } catch {
          // ignore
        }
        return;
      }

      inWorkspaceHistoryRef.current = false;
      if (snap.hasUnsavedChanges) {
        setPendingNavigation({ type: 'home' });
      } else {
        executeNavigation({ type: 'home' }, true);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [executeNavigation]);

  const handleExitSaveAndContinue = () => {
    if (!pendingNavigation) return;
    performSaveCurrentSection();
    setSaveSuccessMsg('تم حفظ التغييرات');
    window.setTimeout(() => setSaveSuccessMsg(null), 2000);
    const target = pendingNavigation;
    setPendingNavigation(null);
    executeNavigation(target);
  };

  const handleExitDiscardChanges = () => {
    if (!pendingNavigation) return;
    const base = baselineSnapshotRef.current;

    try {
      if (activeSection === 'circuits' && base) {
        const b = base as {
          components: PlacedComponent[];
          wires: Wire[];
          annotations?: TextAnnotation[];
          titleBlock?: SchematicTitleBlock;
          exerciseId: string | null;
        };
        setComponents(b.components ?? []);
        setWires(b.wires ?? []);
        setAnnotations(b.annotations ?? []);
        if (b.titleBlock) setTitleBlock(b.titleBlock);
        setActiveExerciseId(b.exerciseId ?? null);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(b));
      } else if (activeSection === 'points' && base) {
        const b = base as { entries: ProjectPointEntry[]; title: string; pointPrice: number };
        setPointsEntries(b.entries ?? []);
        setPointsTitleSeed(b.title);
        setPointsPriceSeed(b.pointPrice);
        localStorage.setItem(POINTS_ENTRIES_STORAGE_KEY, JSON.stringify(b.entries ?? []));
        localStorage.setItem('electrician_points_price_v1', String(b.pointPrice ?? 5000));
      } else if (activeSection === 'plc' && base) {
        setPlcSeed(base as PlcSavedPayload);
        localStorage.setItem('electrician_workshop_plc_v1', JSON.stringify(base));
      } else if (activeSection === 'solar' && base) {
        setSolarSeed(base as SolarSavedPayload);
        localStorage.setItem('electrician_workshop_solar_v1', JSON.stringify(base));
      } else if (activeSection === 'ceiling' && base) {
        setCeilingSeed(base as CeilingSavedPayload);
        localStorage.setItem('electrician_ceiling_plan_v1', JSON.stringify(base));
      } else if (activeSection === 'calculator' && base) {
        setCalcSeed(base as EngineeringCalcSavedPayload);
        localStorage.setItem('electrician_eng_calc_v1', JSON.stringify(base));
      } else if (activeSection === 'ledger' && base) {
        setLedgerSeed(base as DebtLedgerSavedPayload);
        localStorage.setItem('electrician_debt_ledger_v1', JSON.stringify(base));
      } else if (activeSection === 'panel' && base) {
        setPanelSeed(base as PanelSavedPayload);
        localStorage.setItem('electrician_panel_board_v1', JSON.stringify(base));
      }
    } catch {
      // ignore storage errors
    }

    const target = pendingNavigation;
    setPendingNavigation(null);
    executeNavigation(target);
  };

  const selectedComponent = useMemo(
    () => components.find((c) => c.id === selectedComponentId) ?? null,
    [components, selectedComponentId]
  );

  const activeExercise = useMemo(
    () => EXERCISES.find((e) => e.id === activeExerciseId) ?? null,
    [activeExerciseId]
  );

  const savedCircuitProjects = useMemo(
    () => recentProjects.filter((p) => p.section === 'circuits'),
    [recentProjects]
  );

  const knownCustomerNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of loadClientProfiles()) {
      if (c.nameAr.trim()) set.add(c.nameAr.trim());
    }
    for (const p of recentProjects) {
      if (p.customerName?.trim()) set.add(p.customerName.trim());
    }
    return Array.from(set);
  }, [recentProjects]);

  const handleToggleFavoriteSection = useCallback((id: AppSectionId, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavoriteSections((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveFavoriteSections(next);
      return next;
    });
  }, []);

  const handleToggleFavoriteProject = useCallback((id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavoriteProjectIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveFavoriteProjectIds(next);
      return next;
    });
  }, []);

  const handleLinkSavedProjectClient = useCallback((projectId: string, customerName: string) => {
    const all = loadSavedProjects();
    const target = all.find((p) => p.id === projectId);
    if (!target) return;
    const updated = saveProjectToStore({
      ...target,
      customerName: customerName.trim() || undefined,
      updatedAt: Date.now(),
    });
    setRecentProjects(updated);
  }, []);

  const handleSelectBottomTab = useCallback(
    (tab: BottomNavTab) => {
      if (showStartScreen) {
        setShowCircuitsHub(false);
        setBottomTab(tab);
      } else {
        requestNavigation({ type: 'home', tab });
      }
    },
    [showStartScreen, requestNavigation]
  );

  const handleOpenMathCalcSection = useCallback(() => {
    if (!showStartScreen && activeSection === 'math_calc') {
      requestNavigation({ type: 'home', tab: bottomTab });
      return;
    }
    if (showStartScreen) {
      activeProjectIdRef.current = null;
      activeProjectNameRef.current = null;
      activeCustomerNameRef.current = null;
      baselineJsonRef.current = null;
      baselineSnapshotRef.current = null;
      setHasUnsavedChanges(false);
      setActiveWorkName(SECTION_NAMES_AR.math_calc);
      setActiveSection('math_calc');
      setShowStartScreen(false);
      if (!inWorkspaceHistoryRef.current) {
        try {
          window.history.pushState({ workshopSection: 'math_calc' }, '');
          inWorkspaceHistoryRef.current = true;
        } catch {
          // ignore
        }
      }
    } else {
      requestNavigation({ type: 'section', section: 'math_calc' });
    }
  }, [showStartScreen, activeSection, bottomTab, requestNavigation]);

  const activeTheme = SECTION_THEMES[activeSection];
  const headerDisplayTitle =
    activeWorkName ||
    (activeSection === 'circuits' && titleBlock.projectName && titleBlock.projectName !== 'مخطط جديد'
      ? titleBlock.projectName
      : null) ||
    SECTION_NAMES_AR[activeSection];

  const isWorkspaceFavorited = activeProjectIdRef.current
    ? favoriteProjectIds.includes(activeProjectIdRef.current)
    : favoriteSections.includes(activeSection);

  const handleToggleWorkspaceFavorite = () => {
    const projId = activeProjectIdRef.current;
    if (projId) {
      const willAdd = !favoriteProjectIds.includes(projId);
      handleToggleFavoriteProject(projId);
      announceIconBenefit(willAdd ? 'تمت إضافة المشروع إلى المفضلة' : 'تمت إزالة المشروع من المفضلة');
    } else {
      const willAdd = !favoriteSections.includes(activeSection);
      handleToggleFavoriteSection(activeSection);
      announceIconBenefit(willAdd ? 'تمت إضافة القسم إلى المفضلة' : 'تمت إزالة القسم من المفضلة');
    }
  };

  const isCanvasWorkspace =
    !showStartScreen &&
    (activeSection === 'circuits' ||
      activeSection === 'panel' ||
      activeSection === 'solar' ||
      activeSection === 'plc' ||
      activeSection === 'ceiling');

  return (
    <>
      {showStartScreen ? (
        <StartScreen
          activeTab={bottomTab}
          onChangeTab={setBottomTab}
          showCircuitsHub={showCircuitsHub}
          onSetShowCircuitsHub={setShowCircuitsHub}
          recentProjects={recentProjects}
          theme={theme}
          onToggleTheme={toggleTheme}
          onLaunch={handleStartLaunch}
          onDeleteProject={(id) => {
            const target = recentProjects.find((x) => x.id === id);
            if (target) handleDeleteSavedProjectWithUndo(target);
            else setRecentProjects(deleteProjectFromStore(id));
          }}
          favoriteSections={favoriteSections}
          favoriteProjectIds={favoriteProjectIds}
          onToggleFavoriteSection={handleToggleFavoriteSection}
          onToggleFavoriteProject={handleToggleFavoriteProject}
          authUser={authUser}
          authReady={authReady}
          onSignInGoogle={handleSignInGoogle}
          onSignOut={handleSignOut}
          onSaveOwnerCloudProfile={handleSaveOwnerCloudProfile}
          settings={workshopSettings}
          onUpdateSettings={handleUpdateWorkshopSettings}
          onBackupRestored={() => {
            setRecentProjects(loadSavedProjects());
            setFavoriteSections(loadFavoriteSections());
            setFavoriteProjectIds(loadFavoriteProjectIds());
          }}
        />
      ) : (
        <div
          className={`flex flex-col h-dvh w-screen ${activeTheme.bg} text-slate-900 dark:text-slate-100 overflow-hidden transition-colors duration-300 ${
            !isCanvasWorkspace ? 'pb-[72px]' : ''
          } print:h-auto print:overflow-visible print:bg-white print:text-slate-900 print:pb-0`}
        >
          {/* Row 1 Header: Home + Workspace Name + Favorite + Theme Toggle + Save (except Calc) + Run/Stop */}
          <header
            className={`flex items-center justify-between gap-2 px-3 sm:px-4 h-12 ${activeTheme.header} border-b shrink-0 z-40 transition-colors duration-300 print:hidden`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => requestNavigation({ type: 'home' })}
                title="العودة للشاشة الرئيسية"
                aria-label="العودة للشاشة الرئيسية"
                className="flex items-center justify-center w-8 h-8 rounded-xl bg-blue-50 dark:bg-[#2a313c] hover:bg-blue-600 hover:text-white border border-blue-200 dark:border-[#394252] text-blue-700 dark:text-blue-300 transition-colors cursor-pointer shrink-0"
              >
                <Home className="w-4 h-4" />
              </button>
              <span className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                {headerDisplayTitle}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Universal Favorite Button in Every Workspace */}
              <button
                type="button"
                onClick={handleToggleWorkspaceFavorite}
                title={isWorkspaceFavorited ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                aria-label={isWorkspaceFavorited ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                className={`flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer ${
                  isWorkspaceFavorited
                    ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-400 text-amber-500'
                    : 'bg-slate-100 dark:bg-[#2a313c] hover:bg-amber-50 dark:hover:bg-[#353f4e] border-slate-200 dark:border-[#394252] text-slate-500 dark:text-slate-300'
                }`}
              >
                <Star className={`w-4 h-4 ${isWorkspaceFavorited ? 'fill-amber-400' : ''}`} />
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                title={theme === 'dark' ? 'الوضع النهاري' : 'الوضع المظلم'}
                aria-label={theme === 'dark' ? 'الوضع النهاري' : 'الوضع المظلم'}
                className="flex items-center justify-center w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#2a313c] hover:bg-blue-100 dark:hover:bg-[#353f4e] border border-slate-200 dark:border-[#394252] text-slate-700 dark:text-amber-300 transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {activeSection !== 'clients' &&
                activeSection !== 'calculator' &&
                activeSection !== 'inventory' &&
                activeSection !== 'math_calc' && (
                <button
                  type="button"
                  onClick={handleOpenSaveModal}
                  title={hasUnsavedChanges ? 'حفظ التغييرات' : 'حفظ المشروع'}
                  className={`relative flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer ${
                    hasUnsavedChanges
                      ? 'bg-amber-100 dark:bg-amber-600/25 border-amber-500 text-amber-800 dark:text-amber-300'
                      : 'bg-slate-100 dark:bg-[#2a313c] hover:bg-blue-100 dark:hover:bg-[#353f4e] border-slate-200 dark:border-[#394252] text-blue-700 dark:text-blue-300'
                  }`}
                >
                  <Save className="w-4 h-4" />
                  {hasUnsavedChanges && (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500" />
                  )}
                </button>
              )}

              {activeSection === 'circuits' && (
                <button
                  type="button"
                  onClick={toggleSimulation}
                  title={isSimRunning ? 'إيقاف المحاكاة' : 'تشغيل الدائرة'}
                  className={`flex items-center justify-center w-8 h-8 rounded-xl text-white transition-colors cursor-pointer shadow-xs ${
                    isSimRunning ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {isSimRunning ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                </button>
              )}
              {activeSection === 'plc' && (
                <button
                  type="button"
                  onClick={() => setIsPlcRunning((r) => !r)}
                  title={isPlcRunning ? 'إيقاف الـ PLC' : 'شغّل الـ PLC'}
                  className={`flex items-center justify-center w-8 h-8 rounded-xl text-white transition-colors cursor-pointer shadow-xs ${
                    isPlcRunning ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {isPlcRunning ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                </button>
              )}
              {activeSection === 'solar' && (
                <button
                  type="button"
                  onClick={() => setIsSolarRunning((r) => !r)}
                  title={isSolarRunning ? 'إيقاف الحركة' : 'شغّل المنظومة'}
                  className={`flex items-center justify-center w-8 h-8 rounded-xl text-white transition-colors cursor-pointer shadow-xs ${
                    isSolarRunning ? 'bg-red-600 hover:bg-red-500' : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {isSolarRunning ? (
                    <Square className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                </button>
              )}
            </div>
          </header>

          {saveSuccessMsg && (
            <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white px-3.5 py-1 rounded-xl text-xs font-extrabold shadow-lg print:hidden">
              {saveSuccessMsg}
            </div>
          )}

          {iconBenefitMsg && (
            <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 dark:bg-[#222831]/95 border border-blue-500/50 text-blue-100 px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-lg print:hidden">
              {iconBenefitMsg}
            </div>
          )}

          {activeSection === 'circuits' ? (
            <div className="flex flex-col flex-1 min-h-0">
              {/* Row 2 Toolbar: Consolidated Single Horizontal Scrollable Row (Row 2 + Row 3 unified) */}
              <div className={`relative shrink-0 z-30 ${activeTheme.toolbar} border-b print:hidden`}>
                <div className="flex items-center gap-1 px-2.5 py-1.5 overflow-x-auto no-scrollbar flex-nowrap">
                  {/* Add Components Side Dropdown Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowCircuitPalette((s) => !s);
                      announceIconBenefit('إضافة القطع: فتح قائمة العناصر الجانبية');
                    }}
                    title="إضافة القطع الكهربائية"
                    aria-label="إضافة القطع الكهربائية"
                    className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
                      showCircuitPalette
                        ? 'bg-blue-700 border-blue-600 text-white shadow-sm'
                        : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white shadow-xs'
                    }`}
                  >
                    <Wrench className="w-4 h-4" />
                  </button>

                  {/* View Mode Toggle Icons: IEC Schematic vs Realistic Hardware */}
                  <div className="shrink-0 flex items-center bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#343e4d] p-0.5 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setCircuitViewMode('iec');
                        announceIconBenefit('وضع المخطط الهندسي: رموز IEC وأسلاك مستقيمة');
                      }}
                      title="مخطط رموز IEC"
                      className={`flex items-center justify-center w-7 h-7 rounded-lg cursor-pointer ${
                        circuitViewMode === 'iec'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCircuitViewMode('realistic');
                        announceIconBenefit('الوضع الواقعي: عرض القطع بشكلها الحقيقي');
                      }}
                      title="القطع الحقيقية"
                      className={`flex items-center justify-center w-7 h-7 rounded-lg cursor-pointer ${
                        circuitViewMode === 'realistic'
                          ? 'bg-amber-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Box className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <span className="shrink-0 h-5 w-px bg-blue-200 dark:bg-[#343e4d] mx-0.5" />

                  {/* New Blank Page */}
                  <button
                    type="button"
                    onClick={() => {
                      handleClearCanvas();
                      announceIconBenefit('صفحة جديدة: مسح اللوحة لبدء مخطط جديد');
                    }}
                    title="صفحة جديدة"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#343e4d] text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                  >
                    <FilePlus2 className="w-4 h-4" />
                  </button>

                  {/* Open Example or Saved Work Picker */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      setShowOpenPicker((s) => !s);
                      announceIconBenefit('فتح مثال أو عمل محفوظ سابقاً');
                    }}
                    title="فتح مثال أو مشروع محفوظ"
                    className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                      showOpenPicker
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#343e4d] text-slate-700 dark:text-slate-200 hover:border-blue-500'
                    }`}
                  >
                    <FolderOpen className="w-4 h-4" />
                  </button>

                  <span className="shrink-0 h-5 w-px bg-blue-200 dark:bg-[#343e4d] mx-0.5" />

                  {/* Add Text / Undo / Redo / Select All / Duplicate / Delete / Clear Wires / Reset */}
                  <button
                    type="button"
                    onClick={handleAddTextAnnotation}
                    title="إضافة نص على المخطط"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#343e4d] text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                  >
                    <Type className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={history.length === 0}
                    title="تراجع"
                    aria-label="تراجع"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-blue-200 dark:border-[#343e4d] bg-white dark:bg-[#222831] disabled:opacity-35 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoHistory.length === 0}
                    title="تقدم خطوة"
                    aria-label="تقدم خطوة"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-blue-200 dark:border-[#343e4d] bg-white dark:bg-[#222831] disabled:opacity-35 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    <Redo2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleSelectAllComponents}
                    title="تحديد جميع العناصر"
                    aria-label="تحديد جميع العناصر"
                    className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                      components.length > 0 && selectedComponentIds.length === components.length
                        ? 'border-blue-500 bg-blue-600 text-white'
                        : 'border-blue-200 dark:border-[#343e4d] bg-white dark:bg-[#222831] text-slate-700 dark:text-slate-200 hover:border-blue-500'
                    }`}
                  >
                    <CheckSquare className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleDuplicateCurrentSelection}
                    title="نسخ العنصر المحدد"
                    aria-label="نسخ العنصر المحدد"
                    className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                      selectedComponentId || selectedComponentIds.length > 0
                        ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                        : 'border-blue-200 dark:border-[#343e4d] bg-white dark:bg-[#222831] text-slate-400'
                    }`}
                  >
                    <Copy className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleDeleteCurrentSelection}
                    title="حذف العنصر المحدد"
                    aria-label="حذف العنصر المحدد"
                    className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                      selectedComponentId ||
                      selectedComponentIds.length > 0 ||
                      selectedWireId ||
                      selectedAnnotationId
                        ? 'border-red-500 bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-300'
                        : 'border-blue-200 dark:border-[#343e4d] bg-white dark:bg-[#222831] text-slate-400'
                    }`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>

                  {wires.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearWiresOnly}
                      title="فك الأسلاك فقط"
                      className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-amber-400 dark:border-amber-700 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 cursor-pointer"
                    >
                      <Eraser className="w-4 h-4" />
                    </button>
                  )}

                  {components.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        handleClearCanvas();
                        announceIconBenefit('تصفير اللوحة: مسح جميع العناصر والأسلاك');
                      }}
                      title="مسح اللوحة"
                      className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-blue-200 dark:border-[#343e4d] bg-white dark:bg-[#222831] hover:text-red-600 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  )}

                  {/* Wire colors inline in the same single row */}
                  <div className="shrink-0 flex items-center gap-1 bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#343e4d] px-1.5 py-1 rounded-xl">
                    {WIRE_COLORS.map((wc) => (
                      <button
                        key={wc.color}
                        type="button"
                        title={wc.label}
                        onClick={() => {
                          setActiveWireColor(wc.color);
                          announceIconBenefit(`لون السلك المختار: ${wc.label}`);
                        }}
                        style={{ backgroundColor: wc.color }}
                        className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                          activeWireColor === wc.color
                            ? 'border-slate-900 dark:border-white scale-115 ring-2 ring-blue-500'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      />
                    ))}
                  </div>

                  <span className="shrink-0 h-5 w-px bg-blue-200 dark:bg-[#343e4d] mx-0.5" />

                  {/* Diagnostics + Wire Calc + Safety + Export + Print + Import + Sheet Settings (all in Row 2!) */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      setShowOpenPicker(false);
                      setActiveFloatingTool((m) => (m === 'diagnostics' ? null : 'diagnostics'));
                      announceIconBenefit('الفحص والأعطال: فحص التيار والجهد وتشخيص الأعطال');
                    }}
                    title="الفحص والأعطال"
                    aria-label="الفحص والأعطال"
                    className={`shrink-0 relative flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
                      simulation.faults.length > 0
                        ? 'bg-red-600 border-red-500 text-white'
                        : activeFloatingTool === 'diagnostics'
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#343e4d] text-slate-700 dark:text-slate-200 hover:border-blue-500'
                    }`}
                  >
                    <Activity className="w-4 h-4" />
                    {simulation.faults.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[15px] h-3.5 px-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-mono-tech font-extrabold flex items-center justify-center">
                        {simulation.faults.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      setShowOpenPicker(false);
                      setActiveFloatingTool((m) => (m === 'calculator' ? null : 'calculator'));
                      announceIconBenefit('حاسبة الأسلاك والقاطع: حساب التيار والمقطع المناسب للدائرة');
                    }}
                    title="حاسبة الأسلاك"
                    aria-label="حاسبة الأسلاك"
                    className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
                      activeFloatingTool === 'calculator'
                        ? 'bg-teal-600 border-teal-500 text-white'
                        : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#343e4d] text-teal-600 dark:text-teal-300 hover:border-teal-500'
                    }`}
                  >
                    <Calculator className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      setShowOpenPicker(false);
                      setActiveFloatingTool((m) => (m === 'safety' ? null : 'safety'));
                      announceIconBenefit('إرشادات السلامة الكهربائية والوقاية قبل التنفيذ');
                    }}
                    title="السلامة الكهربائية"
                    aria-label="السلامة الكهربائية"
                    className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
                      activeFloatingTool === 'safety'
                        ? 'bg-rose-600 border-rose-500 text-white'
                        : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#343e4d] text-rose-600 dark:text-rose-300 hover:border-rose-500'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveFloatingTool(null);
                      setShowOpenPicker(false);
                      setShowExportMenu((s) => !s);
                      announceIconBenefit('تحميل المخطط بصيغة PDF أو صورة PNG أو ملف JSON');
                    }}
                    title="تحميل وتصدير المخطط"
                    aria-label="تحميل وتصدير المخطط"
                    className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors ${
                      showExportMenu
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-white dark:bg-[#222831] border-blue-200 dark:border-[#343e4d] text-slate-700 dark:text-slate-200 hover:border-blue-500'
                    }`}
                  >
                    <Download className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      announceIconBenefit('طباعة ورقة الرسم الهندسي');
                      window.setTimeout(() => window.print(), 120);
                    }}
                    title="طباعة المخطط"
                    aria-label="طباعة المخطط"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#343e4d] text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                  </button>

                  <input
                    ref={importFileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportCircuitJson}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => importFileInputRef.current?.click()}
                    title="استيراد مشروع من الهاتف"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-blue-200 dark:border-[#343e4d] bg-white dark:bg-[#222831] text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowSettingsModal(true);
                      announceIconBenefit('إعدادات ورقة الرسم (A4/A3) وجدول المعلومات والمراجعات');
                    }}
                    title="إعدادات ورقة الرسم وجدول المعلومات"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-blue-200 dark:border-[#343e4d] bg-white dark:bg-[#222831] text-slate-700 dark:text-slate-200 hover:border-blue-500 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                  </button>
                </div>

                {/* Unclipped Popovers anchored cleanly outside overflow-x-auto */}
                {showOpenPicker && (
                  <div className="absolute right-3 top-11 z-50 w-64 bg-white dark:bg-[#222831] border border-blue-300 dark:border-[#3b4759] rounded-2xl p-2.5 shadow-2xl space-y-2 animate-popover-in">
                    <div className="flex items-center justify-between text-xs font-extrabold text-slate-900 dark:text-white">
                      <span>أمثلة ومشاريع</span>
                      <button
                        type="button"
                        onClick={() => setShowOpenPicker(false)}
                        className="p-0.5 text-slate-400 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="max-h-56 overflow-y-auto space-y-1">
                      <div className="text-[10px] font-bold text-blue-600 dark:text-blue-400 px-1">
                        الأمثلة الجاهزة
                      </div>
                      {EXERCISES.map((ex) => (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => loadExercise(ex)}
                          className={`w-full text-right px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            activeExerciseId === ex.id
                              ? 'bg-blue-600 text-white'
                              : 'bg-blue-50/70 dark:bg-[#191f27] hover:bg-blue-100 dark:hover:bg-[#2a3340] text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {ex.titleAr}
                        </button>
                      ))}
                      {savedCircuitProjects.length > 0 && (
                        <>
                          <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 px-1 pt-1">
                            أعمالك المحفوظة
                          </div>
                          {savedCircuitProjects.map((proj) => (
                            <SwipeableSavedProjectCard
                              key={proj.id}
                              project={proj}
                              compact
                              isFavorite={favoriteProjectIds.includes(proj.id)}
                              onOpen={(p) => {
                                handleStartLaunch({
                                  section: 'circuits',
                                  mode: 'saved',
                                  savedProject: p,
                                });
                                setShowOpenPicker(false);
                              }}
                              onToggleFavorite={(id) => handleToggleFavoriteProject(id)}
                              onDelete={handleDeleteSavedProjectWithUndo}
                            />
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                )}

                {showExportMenu && (
                  <div className="absolute left-3 top-11 z-50 w-56 bg-white dark:bg-[#222831] border border-blue-300 dark:border-[#3b4759] rounded-2xl p-2 shadow-2xl space-y-1 animate-popover-in">
                    <button
                      type="button"
                      disabled={isExportingSheet}
                      onClick={() => handleExportCircuitPdfOrImage('pdf')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>تصدير PDF ({titleBlock.paperSize ?? 'A4'} أفقي)</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExportingSheet}
                      onClick={() => handleExportCircuitPdfOrImage('png')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      <ImageDown className="w-4 h-4 shrink-0" />
                      <span>تنزيل كصورة PNG ({titleBlock.paperSize ?? 'A4'})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowExportMenu(false);
                        handleExportCircuitJson();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#191f27] border border-slate-200 dark:border-[#343e4d] text-slate-900 dark:text-slate-100 text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>حفظ ملف مشروع JSON</span>
                    </button>
                  </div>
                )}
              </div>

          <div className="relative flex flex-1 min-h-0 overflow-hidden">
            {/* Slim Side Dropdown for Electrical Components */}
            {showCircuitPalette && (
              <div className="absolute right-2 top-2 bottom-2 w-48 sm:w-56 z-40 rounded-2xl border border-blue-200 dark:border-[#343e4d] shadow-2xl overflow-hidden animate-popover-in print:hidden">
                <ComponentPalette
                  viewMode={circuitViewMode}
                  onAddComponent={handleAddComponentFromPalette}
                  onClose={() => setShowCircuitPalette(false)}
                />
              </div>
            )}

            {/* Maximized Interactive Circuit Engineering Sheet Canvas */}
            <main className="relative flex-1 min-w-0 h-full">
              <CircuitCanvas
                sheetRef={circuitSheetRef}
                isResidential={activeCircuitBranch === 'residential'}
                components={components}
                wires={wires}
                annotations={annotations}
                titleBlock={titleBlock}
                simulation={simulation}
                viewMode={circuitViewMode}
                selectedComponentId={selectedComponentId}
                selectedComponentIds={selectedComponentIds}
                selectedWireId={selectedWireId}
                selectedAnnotationId={selectedAnnotationId}
                activeWireColor={activeWireColor}
                onSelectComponent={setSelectedComponentId}
                onSelectComponents={setSelectedComponentIds}
                onSelectWire={setSelectedWireId}
                onSelectAnnotation={setSelectedAnnotationId}
                onMoveComponent={handleMoveComponent}
                onMoveMultipleComponents={handleMoveMultipleComponents}
                onMoveAnnotation={handleMoveAnnotation}
                onUpdateAnnotation={handleUpdateAnnotation}
                onDeleteAnnotation={handleDeleteAnnotation}
                onDropNewComponent={handleDropNewComponent}
                onAddWire={handleAddWire}
                onDeleteWire={handleDeleteWire}
                onUpdateComponent={handleUpdateComponent}
                onDeleteComponent={handleDeleteComponent}
                onDeleteMultipleComponents={handleDeleteMultipleComponents}
                onDuplicateComponent={handleDuplicateComponent}
                onDuplicateMultipleComponents={handleDuplicateMultipleComponents}
                onComponentInteractiveAction={handleComponentInteractiveAction}
                onOpenTitleBlockSettings={() => setShowSettingsModal(true)}
                fitTrigger={circuitFitTrigger}
              />

              {simulation.isRunning && simulation.faults.length > 0 && (
                <div className="print:hidden absolute bottom-14 right-3 left-28 sm:left-auto sm:max-w-sm z-30 bg-red-600 text-white rounded-xl p-2.5 shadow-lg flex items-start justify-between gap-2">
                  <div className="text-xs leading-relaxed">
                    <div className="font-extrabold">{simulation.faults[0].title}</div>
                    <p className="text-red-100 mt-0.5">{simulation.faults[0].solutionText}</p>
                  </div>
                </div>
              )}
            </main>
          </div>
        </div>
      ) : activeSection === 'panel' ? (
        <PanelBoardWorkspace
          externalSeed={panelSeed}
          onStateSnapshot={(snap) => handleChildSnapshot('panel', snap)}
          onTransferToPoints={(transferred) => {
            setPointsEntries((prev) => [...prev, ...transferred]);
            setHasUnsavedChanges(false);
            baselineJsonRef.current = null;
            setActiveWorkName(SECTION_NAMES_AR.points);
            setPointsLaunchViewMode('editor');
            setPointsLaunchNonce((n) => n + 1);
            setActiveSection('points');
          }}
        />
      ) : activeSection === 'plc' ? (
        <PlcWorkspace
          isPlcRunning={isPlcRunning}
          onStopPlc={() => setIsPlcRunning(false)}
          externalSeed={plcSeed}
          courseLaunch={plcCourseLaunch}
          onStateSnapshot={(snap) => handleChildSnapshot('plc', snap)}
        />
      ) : activeSection === 'solar' ? (
        <SolarWorkspace
          isSolarRunning={isSolarRunning}
          externalSeed={solarSeed}
          savedProjects={recentProjects}
          favoriteProjectIds={favoriteProjectIds}
          onToggleFavoriteProject={(id) => handleToggleFavoriteProject(id)}
          onDeleteSavedProject={handleDeleteSavedProjectWithUndo}
          onSelectSavedProject={(proj) =>
            handleStartLaunch({
              section: 'solar',
              mode: 'saved',
              savedProject: proj,
            })
          }
          onStartNewProject={() => {
            activeProjectIdRef.current = null;
            activeProjectNameRef.current = null;
            activeCustomerNameRef.current = null;
            setActiveWorkName('مشروع طاقة شمسية جديد');
            baselineJsonRef.current = null;
            setHasUnsavedChanges(false);
          }}
          onStateSnapshot={(snap) => handleChildSnapshot('solar', snap)}
        />
      ) : activeSection === 'points' ? (
        <PointsCalculatorWorkspace
          entries={pointsEntries}
          onChangeEntries={setPointsEntries}
          initialViewMode={pointsLaunchViewMode}
          launchNonce={pointsLaunchNonce}
          initialTitle={pointsTitleSeed}
          initialPointPrice={pointsPriceSeed}
          defaultPointPrice={workshopSettings.defaultPointPrice}
          savedProjects={recentProjects}
          favoriteProjectIds={favoriteProjectIds}
          onToggleFavoriteProject={(id) => handleToggleFavoriteProject(id)}
          onSelectSavedProject={(proj) =>
            handleStartLaunch({
              section: 'points',
              mode: 'saved',
              savedProject: proj,
            })
          }
          onDeleteSavedProject={(proj) =>
            setRecentProjects(deleteProjectFromStore(proj.id))
          }
          onRestoreSavedProject={(proj) =>
            setRecentProjects(saveProjectToStore(proj))
          }
          onLinkSavedProjectClient={handleLinkSavedProjectClient}
          onStartNewProject={() => {
            activeProjectIdRef.current = null;
            activeProjectNameRef.current = null;
            activeCustomerNameRef.current = null;
            setActiveWorkName('مشروع نقاط جديد');
            pointsMetaRef.current = {
              title: 'مشروع نقاط جديد',
              pointPrice: pointsMetaRef.current.pointPrice,
            };
            baselineJsonRef.current = null;
            setHasUnsavedChanges(false);
          }}
          onMetaChange={(title, pointPrice) => {
            pointsMetaRef.current = { title, pointPrice };
            if (activeSection === 'points' && baselineJsonRef.current !== null) {
              const fp = JSON.stringify({ entries: pointsEntries, title, pointPrice });
              setHasUnsavedChanges(fp !== baselineJsonRef.current);
            }
          }}
        />
      ) : activeSection === 'ceiling' ? (
        <CeilingPlanWorkspace
          externalSeed={ceilingSeed}
          onStateSnapshot={(snap) => handleChildSnapshot('ceiling', snap)}
          onTransferToPoints={(transferred) => {
            setPointsEntries((prev) => [...prev, ...transferred]);
            setHasUnsavedChanges(false);
            baselineJsonRef.current = null;
            setActiveWorkName(SECTION_NAMES_AR.points);
            setPointsLaunchViewMode('editor');
            setPointsLaunchNonce((n) => n + 1);
            setActiveSection('points');
          }}
        />
      ) : activeSection === 'ledger' ? (
        <DebtLedgerWorkspace
          externalSeed={ledgerSeed}
          savedProjects={recentProjects}
          favoriteProjectIds={favoriteProjectIds}
          onToggleFavoriteProject={(id) => handleToggleFavoriteProject(id)}
          onDeleteSavedProject={handleDeleteSavedProjectWithUndo}
          onSelectSavedProject={(proj) =>
            handleStartLaunch({
              section: 'ledger',
              mode: 'saved',
              savedProject: proj,
            })
          }
          onStartNewProject={() => {
            activeProjectIdRef.current = null;
            activeProjectNameRef.current = null;
            activeCustomerNameRef.current = null;
            setActiveWorkName('دفتر ديون جديد');
          }}
          onStateSnapshot={(snap) => handleChildSnapshot('ledger', snap)}
        />
      ) : activeSection === 'clients' ? (
        <ClientsWorkspace
          recentProjects={recentProjects}
          favoriteProjectIds={favoriteProjectIds}
          onToggleFavoriteProject={(id) => handleToggleFavoriteProject(id)}
          onOpenProject={(proj) =>
            handleStartLaunch({
              section: proj.section,
              mode: 'saved',
              savedProject: proj,
            })
          }
          onLaunchNewForCustomer={(section, customerName) => {
            handleStartLaunch({ section, mode: 'new' });
            activeCustomerNameRef.current = customerName;
            setActiveWorkName(`${SECTION_NAMES_AR[section]} · ${customerName}`);
            if (section === 'points') {
              setPointsTitleSeed(customerName);
              pointsMetaRef.current = {
                title: customerName,
                pointPrice: pointsMetaRef.current.pointPrice,
              };
            }
          }}
          onDeleteProject={(id) => {
            const target = recentProjects.find((x) => x.id === id);
            if (target) handleDeleteSavedProjectWithUndo(target);
            else setRecentProjects(deleteProjectFromStore(id));
          }}
          onProjectsUpdated={() => setRecentProjects(loadSavedProjects())}
        />
      ) : activeSection === 'inventory' ? (
        <InventoryWorkspace savedProjects={recentProjects} />
      ) : activeSection === 'math_calc' ? (
        <MathCalculatorWorkspace />
      ) : (
        <EngineeringCalcWorkspace
          externalSeed={calcSeed}
          savedProjects={recentProjects}
          favoriteProjectIds={favoriteProjectIds}
          onToggleFavoriteProject={(id) => handleToggleFavoriteProject(id)}
          onDeleteSavedProject={handleDeleteSavedProjectWithUndo}
          onSelectSavedProject={(proj) =>
            handleStartLaunch({
              section: 'calculator',
              mode: 'saved',
              savedProject: proj,
            })
          }
          onStartNewProject={() => {
            activeProjectIdRef.current = null;
            activeProjectNameRef.current = null;
            activeCustomerNameRef.current = null;
            setActiveWorkName('حساب أحمال المنزل');
            baselineJsonRef.current = null;
            setHasUnsavedChanges(false);
          }}
          onRequestSaveHomeLoads={handleOpenSaveModal}
          onStateSnapshot={(snap) => handleChildSnapshot('calculator', snap)}
        />
      )}

      {/* Standalone Floating Message Modal for Diagnostics / Calculator / Safety */}
      {activeFloatingTool && activeSection === 'circuits' && (
        <div
          onClick={() => setActiveFloatingTool(null)}
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[84dvh] flex flex-col bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl shadow-2xl overflow-hidden animate-popover-in"
          >
            <div
              className={`flex items-center justify-between px-4 py-2.5 border-b border-blue-200/30 shrink-0 ${
                activeFloatingTool === 'diagnostics'
                  ? 'bg-blue-600 text-white'
                  : activeFloatingTool === 'calculator'
                  ? 'bg-sky-600 text-white'
                  : 'bg-rose-600 text-white'
              }`}
            >
              <span className="flex items-center gap-2 font-display text-sm font-extrabold">
                {activeFloatingTool === 'diagnostics' ? (
                  <>
                    <Activity className="w-4 h-4" />
                    <span>الفحص والأعطال</span>
                  </>
                ) : activeFloatingTool === 'calculator' ? (
                  <>
                    <Calculator className="w-4 h-4" />
                    <span>حاسبة الأسلاك والقاطع</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-4 h-4" />
                    <span>السلامة الكهربائية</span>
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => setActiveFloatingTool(null)}
                className="p-1 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
              <InspectorCalculatorPanel
                activeMode={activeFloatingTool}
                selectedComponent={selectedComponent}
                simulation={simulation}
                activeExercise={activeExercise}
                onUpdateComponent={handleUpdateComponent}
                onDeleteComponent={handleDeleteComponent}
                onDuplicateComponent={handleDuplicateComponent}
              />
            </div>
          </div>
        </div>
      )}

      {/* Engineering Sheet Size, 11-Field Title Block & Revision Table Settings Modal */}
      {showSettingsModal && (
        <div
          onClick={() => setShowSettingsModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88dvh] flex flex-col bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-blue-100 dark:border-[#303947] shrink-0">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                ورقة الرسم الهندسي وجدول المعلومات
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="p-1 rounded-lg bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
              {/* Paper Size A4 vs A3 Landscape */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  مقاس ورقة الرسم (أفقي)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['A4', 'A3'] as const).map((sz) => {
                    const active = (titleBlock.paperSize ?? 'A4') === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setTitleBlock((tb) => ({ ...tb, paperSize: sz }))}
                        className={`py-2 px-3 rounded-xl border font-extrabold cursor-pointer transition-colors ${
                          active
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {sz} أفقي ({sz === 'A4' ? '297×210 mm' : '420×297 mm'})
                      </button>
                    );
                  })}
                </div>
              </div>

              {selectedComponent && (
                <div>
                  <label className="block font-bold text-blue-700 dark:text-blue-300 mb-1">
                    اسم القطعة المحددة ({COMPONENT_CATALOG[selectedComponent.type].nameAr})
                  </label>
                  <input
                    type="text"
                    value={selectedComponent.label}
                    onChange={(e) =>
                      handleUpdateComponent(selectedComponent.id, { label: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-300 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                    اسم المشروع
                  </label>
                  <input
                    type="text"
                    value={titleBlock.projectName}
                    onChange={(e) =>
                      setTitleBlock((tb) => ({ ...tb, projectName: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                    اسم المخطط
                  </label>
                  <input
                    type="text"
                    value={titleBlock.drawingName ?? ''}
                    onChange={(e) =>
                      setTitleBlock((tb) => ({ ...tb, drawingName: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                    رقم المخطط
                  </label>
                  <input
                    type="text"
                    value={titleBlock.drawingNo}
                    onChange={(e) =>
                      setTitleBlock((tb) => ({ ...tb, drawingNo: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                    رقم الورقة
                  </label>
                  <input
                    type="text"
                    value={titleBlock.sheetNo ?? '1 / 1'}
                    onChange={(e) =>
                      setTitleBlock((tb) => ({ ...tb, sheetNo: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                    التاريخ
                  </label>
                  <input
                    type="date"
                    value={titleBlock.date ?? new Date().toISOString().slice(0, 10)}
                    onChange={(e) =>
                      setTitleBlock((tb) => ({ ...tb, date: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                    رقم المراجعة
                  </label>
                  <input
                    type="text"
                    value={titleBlock.revisionNo ?? '00'}
                    onChange={(e) =>
                      setTitleBlock((tb) => ({ ...tb, revisionNo: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                    المصمم
                  </label>
                  <input
                    type="text"
                    value={titleBlock.engineerName}
                    onChange={(e) =>
                      setTitleBlock((tb) => ({ ...tb, engineerName: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                    المدقق
                  </label>
                  <input
                    type="text"
                    value={titleBlock.checkedBy ?? ''}
                    onChange={(e) =>
                      setTitleBlock((tb) => ({ ...tb, checkedBy: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                    مقياس الرسم
                  </label>
                  <input
                    type="text"
                    value={titleBlock.scale}
                    onChange={(e) =>
                      setTitleBlock((tb) => ({ ...tb, scale: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                    الجهد والتردد
                  </label>
                  <input
                    type="text"
                    value={titleBlock.voltageFreq ?? '230/400V · 50Hz'}
                    onChange={(e) =>
                      setTitleBlock((tb) => ({ ...tb, voltageFreq: e.target.value }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1">
                  ملاحظات
                </label>
                <input
                  type="text"
                  value={titleBlock.notes}
                  onChange={(e) => setTitleBlock((tb) => ({ ...tb, notes: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                />
              </div>

              {/* Optional Revision Table Toggle & Rows */}
              <div className="pt-2 border-t border-blue-100 dark:border-[#303947] space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 font-extrabold text-slate-800 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(titleBlock.showRevisionTable)}
                      onChange={(e) =>
                        setTitleBlock((tb) => ({ ...tb, showRevisionTable: e.target.checked }))
                      }
                      className="accent-blue-600 w-4 h-4 cursor-pointer"
                    />
                    <span>إظهار جدول المراجعات (Revisions) فوق جدول المعلومات</span>
                  </label>
                  {titleBlock.showRevisionTable && (
                    <button
                      type="button"
                      onClick={() =>
                        setTitleBlock((tb) => {
                          const list = tb.revisions ?? [];
                          return {
                            ...tb,
                            revisions: [
                              ...list,
                              {
                                rev: String(list.length).padStart(2, '0'),
                                date: new Date().toISOString().slice(0, 10),
                                description: 'تعديل في التوصيل',
                                by: tb.engineerName || 'المصمم',
                              },
                            ],
                          };
                        })
                      }
                      className="flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة مراجعة</span>
                    </button>
                  )}
                </div>

                {titleBlock.showRevisionTable && (
                  <div className="space-y-1.5">
                    {(titleBlock.revisions ?? []).map((rev, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          type="text"
                          value={rev.rev}
                          onChange={(e) =>
                            setTitleBlock((tb) => ({
                              ...tb,
                              revisions: (tb.revisions ?? []).map((r, i) =>
                                i === idx ? { ...r, rev: e.target.value } : r
                              ),
                            }))
                          }
                          placeholder="م"
                          className="col-span-2 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech font-bold"
                        />
                        <input
                          type="text"
                          value={rev.description}
                          onChange={(e) =>
                            setTitleBlock((tb) => ({
                              ...tb,
                              revisions: (tb.revisions ?? []).map((r, i) =>
                                i === idx ? { ...r, description: e.target.value } : r
                              ),
                            }))
                          }
                          placeholder="وصف التعديل"
                          className="col-span-6 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                        />
                        <input
                          type="text"
                          value={rev.by}
                          onChange={(e) =>
                            setTitleBlock((tb) => ({
                              ...tb,
                              revisions: (tb.revisions ?? []).map((r, i) =>
                                i === idx ? { ...r, by: e.target.value } : r
                              ),
                            }))
                          }
                          placeholder="بواسطة"
                          className="col-span-3 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-bold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setTitleBlock((tb) => ({
                              ...tb,
                              revisions: (tb.revisions ?? []).filter((_, i) => i !== idx),
                            }))
                          }
                          className="col-span-1 p-1 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer flex justify-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 border-t border-blue-100 dark:border-[#303947] shrink-0">
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                تطبيق وإغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Save Project Name Modal */}
      {showSaveModal && (
        <div
          onClick={() => setShowSaveModal(false)}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmSaveProject}
            className="w-full max-w-xs bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                حفظ ({SECTION_NAMES_AR[activeSection]})
              </h3>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="p-1 rounded-lg bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                اسم المشروع
              </label>
              <input
                type="text"
                autoFocus
                required
                value={saveNameInput}
                onChange={(e) => setSaveNameInput(e.target.value)}
                placeholder="مثال: حساب الطابق الأول"
                className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                الربط بزبون (قائمة الأسماء المحفوظة)
              </label>
              <CustomerPickerDropdown
                customers={knownCustomerNames}
                value={saveCustomerInput}
                allowCustomNew={true}
                onChange={(nextVal, mode) => {
                  if (mode === 'custom') {
                    setCustomerSelectChoice('__custom__');
                    setSaveCustomerInput('');
                  } else {
                    setCustomerSelectChoice(nextVal);
                    setSaveCustomerInput(nextVal);
                  }
                }}
              />

              {customerSelectChoice === '__custom__' && (
                <input
                  type="text"
                  value={saveCustomerInput}
                  onChange={(e) => setSaveCustomerInput(e.target.value)}
                  placeholder="اكتب اسم الزبون الجديد..."
                  className="mt-2 w-full px-3 py-2 rounded-xl border border-blue-300 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              )}
            </div>
            {activeSection === 'circuits' && activeCircuitBranch === 'industrial' && (
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 mb-1">
                  طريقة الحفظ في المخططات الكهربائية
                </label>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-extrabold">
                  <button
                    type="button"
                    onClick={() => setCircuitsSaveTarget('current_sheet')}
                    className={`py-2 px-2 rounded-xl border cursor-pointer transition-colors ${
                      circuitsSaveTarget === 'current_sheet'
                        ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                        : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    حفظ على الورقة الموجودة حالياً
                  </button>
                  <button
                    type="button"
                    onClick={() => setCircuitsSaveTarget('new_file')}
                    className={`py-2 px-2 rounded-xl border cursor-pointer transition-colors ${
                      circuitsSaveTarget === 'new_file'
                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                        : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    حفظ كملف جديد
                  </button>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                حفظ
              </button>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Compact Unsaved Changes Exit Prompt Modal */}
      {pendingNavigation && (
        <div
          onClick={() => {
            setPendingNavigation(null);
            if (!inWorkspaceHistoryRef.current) {
              try {
                window.history.pushState({ workshopSection: activeSection }, '');
                inWorkspaceHistoryRef.current = true;
              } catch {
                // ignore
              }
            }
          }}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                حفظ التغييرات قبل الخروج؟
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                توجد تعديلات غير محفوظة في ({SECTION_NAMES_AR[activeSection]}).
              </p>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={handleExitSaveAndContinue}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>حفظ والمتابعة</span>
              </button>

              <button
                type="button"
                onClick={handleExitDiscardChanges}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-red-600/90 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف التغييرات</span>
              </button>

                <button
                  type="button"
                  onClick={() => {
                    setPendingNavigation(null);
                    if (!inWorkspaceHistoryRef.current) {
                      try {
                        window.history.pushState({ workshopSection: activeSection }, '');
                        inWorkspaceHistoryRef.current = true;
                      } catch {
                        // ignore
                      }
                    }
                  }}
                  className="w-full py-2 rounded-xl bg-slate-100 dark:bg-[#191f28] hover:bg-slate-200 dark:hover:bg-[#2a3340] text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  بقاء هنا
                </button>
              </div>
            </div>
          </div>
        )}
        </div>
      )}

      {/* Persistent Global Bottom Task Bar (الرئيسية · المحفوظات · المفضلة · الحاسبة · الإعدادات) */}
      <BottomTaskBar
        activeTab={bottomTab}
        isInWorkspace={isCanvasWorkspace}
        workspaceKey={`${activeSection}_${showStartScreen ? 'home' : 'ws'}_${activeCircuitBranch ?? ''}`}
        isAtStartScreen={showStartScreen}
        isCircuitsHubOpen={showStartScreen && showCircuitsHub}
        isMathCalcOpen={!showStartScreen && activeSection === 'math_calc'}
        onSelectTab={handleSelectBottomTab}
        onOpenMathCalc={handleOpenMathCalcSection}
      />

      {/* Global Undo Toast for Swiped / Deleted Saved Projects */}
      {deletedProjectUndo && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-2xl border border-slate-700 animate-popover-in print:hidden">
          <span className="text-xs font-bold truncate max-w-[200px]">
            تم حذف «{deletedProjectUndo.nameAr}»
          </span>
          <button
            type="button"
            onClick={handleUndoDeletedProject}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>تراجع</span>
          </button>
          <button
            type="button"
            onClick={() => setDeletedProjectUndo(null)}
            className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {/* In-App Update Notification Banner */}
      <PWAUpdateBanner />
    </>
  );
}
