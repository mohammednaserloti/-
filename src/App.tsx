import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  Box,
  Calculator,
  CheckSquare,
  Download,
  Eraser,
  FilePlus2,
  FileText,
  FolderOpen,
  Home,
  ImageDown,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Upload,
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
import { FaultsWorkspace } from './components/FaultsWorkspace';
import { InspectorCalculatorPanel } from './components/InspectorCalculatorPanel';
import { InventoryWorkspace } from './components/InventoryWorkspace';
import { MathCalculatorWorkspace } from './components/MathCalculatorModal';
import { NotesWorkspace } from './components/NotesWorkspace';
import { PlcSavedPayload, PlcWorkspace } from './components/PlcWorkspace';
import { ClassicControlWorkspace } from './classicControl/ClassicControlWorkspace';
import { CLASSIC_CONTROL_PRESETS } from './classicControl/presets';
import { CCProjectData } from './classicControl/types';
import { PointsCalculatorWorkspace } from './components/PointsCalculatorWorkspace';
import { QuickFabActionId, QuickFabMenu } from './components/QuickFabMenu';
import { QuickNoteModal } from './components/QuickNoteModal';
import { RecycleBinModal, TrashFilterId } from './components/RecycleBinModal';
import { SolarSavedPayload, SolarWorkspace } from './components/SolarWorkspace';
import { StartLaunchAction, StartScreen } from './components/StartScreen';
import { SwipeableSavedProjectCard } from './components/SwipeableSavedProjectCard';
import { ToggleSwitch } from './components/ToggleSwitch';
import { CATALOG_ITEMS_BY_ID } from './data/assets';
import { DEFAULT_PRE_POUR_CHECKLIST } from './data/ceilingCatalog';
import { COMPONENT_CATALOG, createPlacedComponent } from './data/componentCatalog';
import { EXERCISES } from './data/exercises';
import { PLC_EXERCISES } from './data/plcExercises';
import { PLC_GUIDED_STAGES } from './data/plcGuidedStages';
import {
  DEFAULT_SOLAR_ASSUMPTIONS,
  SOLAR_BUILDER_EXAMPLES,
  SOLAR_TEMPLATES,
} from './data/solarPresets';
import { solveCircuit } from './engine/circuitSolver';
import {
  loadUserProfileFromCloud,
  saveUserProfileToCloud,
  signInWithGoogle,
  signOutAccount,
  subscribeToAuth,
  subscribeToAuthError,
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
import { ProjectPointEntry } from './types/points';
import type { ElectricalFaultItem, FaultUsageMap } from './types/faults';
import type { FieldNote, NoteTemplate } from './types/notes';
import {
  NOTES_UPDATED_EVENT,
  loadCustomFaults,
  loadFaultUsage,
  loadNotes,
  saveCustomFaults,
  saveFaultUsage,
  saveNotes,
} from './utils/notesFaultsStore';
import {
  getTrashCounts,
  popStagedTrashEntry,
  StagedTrashEntry,
  stageItemForTrash,
  TRASH_UPDATED_EVENT,
} from './utils/trashStaging';
import { restoreClientPhoto } from './utils/clientPhotosDb';
import type { InventoryItem } from './types/inventory';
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
  wipeAllAccountLocalData,
  WorkshopSettings,
} from './utils/workshopSettings';
import { initPWAManager, PWAUpdateBanner } from './utils/pwaManager';
import { runTopSubBackHandler, setSubBackActivateListener } from './utils/subBackRegistry';
import { ExportFeedbackOverlay } from './components/ExportFeedbackOverlay';
import {
  clearNavStack,
  type NavEntry,
  peekNavEntry,
  popNavEntry,
  pushNavEntry,
  saveSectionFilterState,
} from './utils/navStack';
import { RoleSelectModal } from './components/RoleSelectModal';
import { SwitchRoleDeleteModal } from './components/SwitchRoleDeleteModal';
import { PushPermissionModal } from './components/PushPermissionModal';
import {
  bindPushForegroundListeners,
  enableAndRegisterPushForUser,
  getCurrentPushPermissionState,
  hasSeenPushPromptForUser,
  markPushPromptSeenForUser,
  setForegroundPushHandler,
} from './services/pushNotifications';
import { SimpleSolarCalculator } from './components/SimpleSolarCalculator';
import { ElectriciansWorkspace } from './components/ElectriciansWorkspace';
import { MarketWorkspace } from './components/MarketWorkspace';
import { CompanyInventoryWorkspace } from './components/CompanyInventoryWorkspace';
import { HomeownerToolsWorkspace } from './components/HomeownerToolsWorkspace';
import { HomeFileWorkspace } from './components/HomeFileWorkspace';
import { HomeownerEmergencyButton } from './components/HomeownerEmergencyButton';
import { AdminWorkspace } from './components/AdminWorkspace';
import { SubscriptionModal } from './components/SubscriptionModal';
import { AccountAuthModal } from './components/AccountAuthModal';
import { fetchServerSubscriptionStatus } from './services/paymentService';
import { subscribeServiceRequestAlerts } from './services/firestoreMarketplace';
import {
  loadSeenRequestIds,
  playNotificationChime,
  saveSeenRequestIds,
  showSystemNotification,
} from './utils/notifications';
import {
  createFreeOwnerSubscription,
  isAlwaysFreeOwnerEmail,
  isSubscriptionValid,
  SubscriptionRecord,
  USER_ROLE_LABELS_AR,
  UserRole,
} from './types/roles';
import { DEVELOPER_NAME } from './config/branding';
import { maybeRunWeeklyAutoBackup } from './services/cloudBackupService';
import { initNumericInputTracker } from './utils/calcBridge';
import { Check } from 'lucide-react';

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
  engineerName: DEVELOPER_NAME,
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
      by: DEVELOPER_NAME,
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
  bg: 'bg-[#eef5ff] dark:bg-[#000000]',
  header: 'bg-white/95 dark:bg-[#121215] border-blue-200/80 dark:border-[#26262b]',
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
  notes: UNIFIED_LIGHT_THEME,
  faults: UNIFIED_LIGHT_THEME,
  market: UNIFIED_LIGHT_THEME,
  electricians: UNIFIED_LIGHT_THEME,
  company_inventory: UNIFIED_LIGHT_THEME,
  market_manage: UNIFIED_LIGHT_THEME,
  orders_inbox: UNIFIED_LIGHT_THEME,
  cost_estimator: UNIFIED_LIGHT_THEME,
  request_electrician: UNIFIED_LIGHT_THEME,
  home_file: UNIFIED_LIGHT_THEME,
  admin: UNIFIED_LIGHT_THEME,
};

const SECTION_ACCENT_PALETTE: Record<AppSectionId, string> = {
  circuits: 'orange',
  plc: 'emerald',
  solar: 'amber',
  points: 'rose',
  ceiling: 'indigo',
  calculator: 'sky',
  ledger: 'blue',
  clients: 'cyan',
  panel: 'blue',
  inventory: 'teal',
  math_calc: 'emerald',
  notes: 'amber',
  faults: 'red',
  market: 'emerald',
  electricians: 'cyan',
  company_inventory: 'teal',
  market_manage: 'sky',
  orders_inbox: 'indigo',
  cost_estimator: 'indigo',
  request_electrician: 'amber',
  home_file: 'teal',
  admin: 'blue',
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
  const [showPlcHub, setShowPlcHub] = useState(false);
  const [showSolarHub, setShowSolarHub] = useState(false);
  const [homeResetNonce, setHomeResetNonce] = useState(0);
  const returnHubRef = useRef<'circuits' | 'plc' | 'solar' | null>(null);
  const [returnCircuitBranch, setReturnCircuitBranch] = useState<'residential' | 'industrial'>('residential');
  const [activeSection, setActiveSection] = useState<AppSectionId>('circuits');
  const [activeCircuitBranch, setActiveCircuitBranch] = useState<'residential' | 'industrial' | null>(null);
  const [circuitsSaveTarget, setCircuitsSaveTarget] = useState<'current_sheet' | 'new_file'>('current_sheet');
  const [pointsLaunchViewMode, setPointsLaunchViewMode] = useState<'saved_list' | 'editor'>('editor');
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
  const [deletedProjectUndo, setDeletedProjectUndo] = useState<{
    project: SavedProjectMeta;
    trashId?: string;
  } | null>(null);
  const deletedProjectTimerRef = useRef<number | null>(null);

  const handleDeleteSavedProjectWithUndo = useCallback((proj: SavedProjectMeta) => {
    const staged = stageItemForTrash({
      originalId: proj.id,
      itemName: proj.nameAr,
      itemType: 'project',
      sourceSection: proj.section,
      locationLabel: proj.customerName || SECTION_NAMES_AR[proj.section],
      payload: proj,
    });
    setRecentProjects(deleteProjectFromStore(proj.id));
    setDeletedProjectUndo({ project: proj, trashId: staged.id });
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
    if (deletedProjectUndo.trashId) {
      popStagedTrashEntry(deletedProjectUndo.trashId);
    }
    setRecentProjects(saveProjectToStore(deletedProjectUndo.project));
    setDeletedProjectUndo(null);
    if (deletedProjectTimerRef.current !== null) {
      window.clearTimeout(deletedProjectTimerRef.current);
      deletedProjectTimerRef.current = null;
    }
  }, [deletedProjectUndo]);

  // Firebase Auth & Workshop Settings
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [guestMode, setGuestMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kahrabji_guest_mode_v1') === '1';
    } catch {
      return false;
    }
  });
  const [firstLaunchPromptDone, setFirstLaunchPromptDone] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kahrabji_first_launch_auth_seen_v1') === '1';
    } catch {
      return false;
    }
  });
  const [initialVerificationError, setInitialVerificationError] = useState<string | null>(null);
  const verifiedCloudSyncUidRef = useRef<string | null>(null);
  const [workshopSettings, setWorkshopSettings] = useState<WorkshopSettings>(() =>
    loadWorkshopSettings()
  );

  const [showRoleModal, setShowRoleModal] = useState(false);
  const [showSwitchRoleDeleteModal, setShowSwitchRoleDeleteModal] = useState(false);
  const [showPushPromptModal, setShowPushPromptModal] = useState(false);
  const [accountDeletedBanner, setAccountDeletedBanner] = useState<string | null>(null);
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [subscriptionRecord, setSubscriptionRecord] = useState<SubscriptionRecord | null>(null);
  const [electriciansStartRequests, setElectriciansStartRequests] = useState(false);
  const [liveNotifBanner, setLiveNotifBanner] = useState<{
    title: string;
    body: string;
    target: 'electricians' | 'orders_inbox';
  } | null>(null);
  const activeRole: UserRole = workshopSettings.role || 'electrician';

  useEffect(() => {
    initNumericInputTracker();
  }, []);

  useEffect(() => {
    const scale = workshopSettings.fontSizeScale || 'md';
    document.documentElement.style.fontSize =
      scale === 'sm' ? '14px' : scale === 'lg' ? '18px' : '16px';
  }, [workshopSettings.fontSizeScale]);
  const isFreeOwner = isAlwaysFreeOwnerEmail(authUser?.email);
  const isAdminUser = isFreeOwner;
  const effectiveSubscription = useMemo<SubscriptionRecord | null>(() => {
    if (isFreeOwner && authUser) {
      return createFreeOwnerSubscription(
        authUser.uid,
        authUser.email || '',
        workshopSettings.ownerDisplayName || authUser.displayName || 'المشرف',
        activeRole
      );
    }
    return subscriptionRecord;
  }, [isFreeOwner, authUser, workshopSettings.ownerDisplayName, activeRole, subscriptionRecord]);

  useEffect(() => {
    const readyTimer = window.setTimeout(() => {
      setAuthReady(true);
    }, 3000);
    const unsubErr = subscribeToAuthError((message) => {
      setAuthError(message);
    });
    const unsub = subscribeToAuth((user) => {
      window.clearTimeout(readyTimer);
      setAuthUser(user);
      setEmailVerified(Boolean(user?.emailVerified));
      setAuthReady(true);
      if (user) {
        setAuthError(null);
        setGuestMode(false);
        setFirstLaunchPromptDone(true);
        try {
          localStorage.removeItem('kahrabji_guest_mode_v1');
          localStorage.setItem('kahrabji_first_launch_auth_seen_v1', '1');
        } catch {
          // ignore
        }
        // If a cover photo belonged to a different account, automatically clear it
        const curSettings = loadWorkshopSettings();
        if (
          curSettings.coverDataUrl &&
          curSettings.coverOwnerUid &&
          curSettings.coverOwnerUid !== user.uid
        ) {
          const cleared: WorkshopSettings = {
            ...curSettings,
            coverDataUrl: '',
            coverOwnerUid: '',
          };
          saveWorkshopSettings(cleared);
          setWorkshopSettings(cleared);
        }
      } else {
        verifiedCloudSyncUidRef.current = null;
        setSubscriptionRecord(null);
        setShowRoleModal(false);
        setShowSwitchRoleDeleteModal(false);
        setShowPushPromptModal(false);
        setInitialVerificationError(null);
        // Automatically clear any account-linked cover photo when signed out / cancelled
        const curSettings = loadWorkshopSettings();
        if (curSettings.coverDataUrl || curSettings.coverOwnerUid) {
          const cleared: WorkshopSettings = {
            ...curSettings,
            coverDataUrl: '',
            coverOwnerUid: '',
          };
          saveWorkshopSettings(cleared);
          setWorkshopSettings(cleared);
        }
      }
    });
    return () => {
      window.clearTimeout(readyTimer);
      unsubErr();
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!authUser || !emailVerified) return;
    if (verifiedCloudSyncUidRef.current === authUser.uid) return;
    verifiedCloudSyncUidRef.current = authUser.uid;
    let cancelled = false;

    const runVerifiedSync = async () => {
      try {
        const cloud = await loadUserProfileFromCloud(authUser.uid);
        if (cancelled) return;
        if (cloud) {
          const cur = loadWorkshopSettings();
          const merged: WorkshopSettings = {
            ...cur,
            ownerDisplayName: cloud.displayName || authUser.displayName || cur.ownerDisplayName,
            ownerPhone: cloud.phone || cur.ownerPhone,
            workshopName: cloud.workshopName || cur.workshopName,
            role: cloud.role || undefined,
            governorate: cloud.governorate || cur.governorate,
            defaultPaperSize: cloud.defaultPaperSize || cur.defaultPaperSize,
            defaultPointPrice:
              cloud.defaultPointPrice !== undefined
                ? cloud.defaultPointPrice
                : cur.defaultPointPrice,
            currencyLabel: cloud.currencyLabel || cur.currencyLabel,
          };
          saveWorkshopSettings(merged);
          setWorkshopSettings(merged);
          if (cloud.role) {
            setShowRoleModal(false);
          } else {
            setShowAccountModal(false);
            setShowRoleModal(true);
          }
        } else {
          const cur = loadWorkshopSettings();
          const merged: WorkshopSettings = {
            ...cur,
            ownerDisplayName: authUser.displayName || cur.ownerDisplayName,
            role: undefined,
          };
          saveWorkshopSettings(merged);
          setWorkshopSettings(merged);
          setShowAccountModal(false);
          setShowRoleModal(true);
        }
      } catch {
        // ignore offline cloud fetch issues
      }
      if (cancelled) return;
      void fetchServerSubscriptionStatus()
        .then((res) => {
          if (!cancelled) setSubscriptionRecord(res.record);
        })
        .catch(() => undefined);
      void maybeRunWeeklyAutoBackup(authUser.uid);

      // FCM Push Notifications: sync token silently if already granted, or show explanatory modal once
      const curPrefs = loadWorkshopSettings();
      if (curPrefs.notificationsEnabled !== false) {
        void getCurrentPushPermissionState()
          .then((perm) => {
            if (cancelled) return;
            if (perm === 'granted') {
              void enableAndRegisterPushForUser(authUser.uid, { requestPermission: false }).catch(
                () => undefined
              );
              void bindPushForegroundListeners(authUser.uid);
            } else if (perm === 'default' && !hasSeenPushPromptForUser(authUser.uid)) {
              window.setTimeout(() => {
                if (!cancelled) setShowPushPromptModal(true);
              }, 1200);
            }
          })
          .catch(() => undefined);
      }
    };

    void runVerifiedSync();
    return () => {
      cancelled = true;
    };
  }, [authUser, emailVerified]);

  useEffect(() => {
    setForegroundPushHandler(({ title, body }) => {
      setLiveNotifBanner({
        title,
        body,
        target: activeRole === 'company' ? 'orders_inbox' : 'electricians',
      });
      window.setTimeout(() => setLiveNotifBanner(null), 6500);
    });
    return () => {
      setForegroundPushHandler(null);
    };
  }, [activeRole]);

  // Live real-time notifications for electricians (open homeowner requests) & companies (direct orders)
  useEffect(() => {
    if (!authUser || workshopSettings.notificationsEnabled === false) return;
    if (activeRole !== 'electrician' && activeRole !== 'company') return;

    let initialized = false;
    const seen = loadSeenRequestIds();
    const unsub = subscribeServiceRequestAlerts(activeRole, authUser.uid, (items) => {
      if (!initialized) {
        items.forEach((it) => seen.add(it.id));
        saveSeenRequestIds(seen);
        initialized = true;
        return;
      }
      const fresh = items.find((it) => !seen.has(it.id) && it.status === 'open' && it.fromUid !== authUser.uid);
      if (fresh) {
        items.forEach((it) => seen.add(it.id));
        saveSeenRequestIds(seen);
        const title =
          activeRole === 'company' ? 'طلب شراء جديد وارد' : `طلب كهربائي جديد (${fresh.governorate})`;
        const body = `${fresh.fromName}: ${fresh.title}`;
        playNotificationChime();
        void showSystemNotification(title, body, fresh.id);
        setLiveNotifBanner({
          title,
          body,
          target: activeRole === 'company' ? 'orders_inbox' : 'electricians',
        });
        window.setTimeout(() => setLiveNotifBanner(null), 6500);
      }
    });
    return () => unsub();
  }, [authUser, activeRole, workshopSettings.notificationsEnabled]);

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
      if (!authUser || !emailVerified) return;
      await saveUserProfileToCloud({
        uid: authUser.uid,
        displayName: next.ownerDisplayName || authUser.displayName || 'مستخدم الورشة',
        email: authUser.email || '',
        phone: next.ownerPhone,
        workshopName: next.workshopName,
        role: next.role || 'electrician',
        governorate: next.governorate || 'بغداد',
        defaultPaperSize: next.defaultPaperSize,
        defaultPointPrice: next.defaultPointPrice,
        currencyLabel: next.currencyLabel,
      });
    },
    [authUser, emailVerified, handleUpdateWorkshopSettings]
  );

  const handleSelectRole = useCallback(
    (role: UserRole) => {
      if (!isFreeOwner && workshopSettings.role) {
        setShowRoleModal(false);
        return;
      }
      const next: WorkshopSettings = { ...workshopSettings, role };
      handleUpdateWorkshopSettings(next);
      setShowRoleModal(false);
      if (authUser && emailVerified) {
        void saveUserProfileToCloud({
          uid: authUser.uid,
          displayName: next.ownerDisplayName || authUser.displayName || 'مستخدم الورشة',
          email: authUser.email || '',
          phone: next.ownerPhone,
          workshopName: next.workshopName,
          role,
          governorate: next.governorate || 'بغداد',
          defaultPaperSize: next.defaultPaperSize,
          defaultPointPrice: next.defaultPointPrice,
          currencyLabel: next.currencyLabel,
        }).catch(() => undefined);
      }
    },
    [isFreeOwner, workshopSettings, authUser, emailVerified, handleUpdateWorkshopSettings]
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
  const [circuitViewMode, setCircuitViewMode] = useState<'iec' | 'realistic'>('realistic');
  const [circuitFitTrigger, setCircuitFitTrigger] = useState(0);

  // External seeds when launching New / Example / Saved / PLC Course from StartScreen
  const [plcSeed, setPlcSeed] = useState<PlcSavedPayload | null>(null);
  const [plcCourseLaunch, setPlcCourseLaunch] = useState<{ open: boolean; nonce: number }>({
    open: false,
    nonce: 0,
  });
  const [solarSeed, setSolarSeed] = useState<SolarSavedPayload | null>(null);
  const [ceilingSeed, setCeilingSeed] = useState<CeilingSavedPayload | null>(null);
  const [ceilingScreenMode, setCeilingScreenMode] = useState<'saved_list' | 'editor'>('saved_list');
  const [calcSeed, setCalcSeed] = useState<EngineeringCalcSavedPayload | null>(null);
  const [ledgerSeed, setLedgerSeed] = useState<DebtLedgerSavedPayload | null>(null);
  const [classicSeed, setClassicSeed] = useState<CCProjectData | null>(null);

  useEffect(() => {
    const refresh = () => setRecentProjects(loadSavedProjects());
    window.addEventListener('kahrabji-projects-changed', refresh);
    return () => window.removeEventListener('kahrabji-projects-changed', refresh);
  }, []);
  const [pointsTitleSeed, setPointsTitleSeed] = useState<string | undefined>(undefined);
  const [pointsPriceSeed, setPointsPriceSeed] = useState<number | undefined>(undefined);

  // Phase 1: Notes & Electrical Faults offline state
  const [notesList, setNotesList] = useState<FieldNote[]>(() => loadNotes());
  const [customFaultsList, setCustomFaultsList] = useState<ElectricalFaultItem[]>(() =>
    loadCustomFaults()
  );
  const [faultUsageMap, setFaultUsageMap] = useState<FaultUsageMap>(() => loadFaultUsage());
  const [quickNoteModal, setQuickNoteModal] = useState<{
    open: boolean;
    note: FieldNote | null;
    template: NoteTemplate | null;
  }>({ open: false, note: null, template: null });
  const [faultSeedFromNote, setFaultSeedFromNote] = useState<FieldNote | null>(null);
  const [activeReminderNote, setActiveReminderNote] = useState<FieldNote | null>(null);
  const [phase1Undo, setPhase1Undo] = useState<{
    trashId: string;
    label: string;
    kind: 'note' | 'fault';
  } | null>(null);
  const phase1UndoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const syncNotesFromStore = () => {
      setNotesList(loadNotes());
    };
    window.addEventListener(NOTES_UPDATED_EVENT, syncNotesFromStore);
    return () => {
      window.removeEventListener(NOTES_UPDATED_EVENT, syncNotesFromStore);
    };
  }, []);

  const handleSaveNote = useCallback((note: FieldNote) => {
    setNotesList((prev) => {
      const exists = prev.some((n) => n.id === note.id);
      const next = exists
        ? prev.map((n) => (n.id === note.id ? note : n))
        : [note, ...prev];
      saveNotes(next);
      return next;
    });
  }, []);

  const handleDeleteNoteSoft = useCallback((note: FieldNote) => {
    const staged = stageItemForTrash({
      originalId: note.id,
      itemName: note.title?.trim() || 'ملاحظة',
      itemType: 'note',
      sourceSection: 'notes',
      locationLabel: note.location || note.projectName,
      payload: note,
    });
    setNotesList((prev) => {
      const next = prev.filter((n) => n.id !== note.id);
      saveNotes(next);
      return next;
    });
    setPhase1Undo({
      trashId: staged.id,
      label: staged.itemName,
      kind: 'note',
    });
    if (phase1UndoTimerRef.current) window.clearTimeout(phase1UndoTimerRef.current);
    phase1UndoTimerRef.current = window.setTimeout(() => setPhase1Undo(null), 5500);
  }, []);

  const handleSaveCustomFault = useCallback((fault: ElectricalFaultItem) => {
    setCustomFaultsList((prev) => {
      const exists = prev.some((f) => f.id === fault.id);
      const next = exists
        ? prev.map((f) => (f.id === fault.id ? fault : f))
        : [fault, ...prev];
      saveCustomFaults(next);
      return next;
    });
  }, []);

  const handleDeleteCustomFaultSoft = useCallback((fault: ElectricalFaultItem) => {
    const staged = stageItemForTrash({
      originalId: fault.id,
      itemName: fault.name,
      itemType: 'fault',
      sourceSection: 'faults',
      locationLabel: fault.location || fault.projectName,
      payload: fault,
    });
    setCustomFaultsList((prev) => {
      const next = prev.filter((f) => f.id !== fault.id);
      saveCustomFaults(next);
      return next;
    });
    setPhase1Undo({
      trashId: staged.id,
      label: staged.itemName,
      kind: 'fault',
    });
    if (phase1UndoTimerRef.current) window.clearTimeout(phase1UndoTimerRef.current);
    phase1UndoTimerRef.current = window.setTimeout(() => setPhase1Undo(null), 5500);
  }, []);

  const handleUndoPhase1Delete = useCallback(() => {
    if (!phase1Undo) return;
    const popped = popStagedTrashEntry(phase1Undo.trashId);
    if (popped && popped.payload) {
      if (popped.itemType === 'note') {
        const restored = popped.payload as FieldNote;
        setNotesList((prev) => {
          const next = [restored, ...prev.filter((x) => x.id !== restored.id)];
          saveNotes(next);
          return next;
        });
      } else if (popped.itemType === 'fault') {
        const restored = popped.payload as ElectricalFaultItem;
        setCustomFaultsList((prev) => {
          const next = [restored, ...prev.filter((x) => x.id !== restored.id)];
          saveCustomFaults(next);
          return next;
        });
      }
    }
    setPhase1Undo(null);
  }, [phase1Undo]);

  const handleLogFaultOccurrence = useCallback((faultId: string) => {
    const nowIso = new Date().toISOString();
    setFaultUsageMap((prev) => {
      const cur = prev[faultId] ?? { count: 0, dates: [] };
      const next: FaultUsageMap = {
        ...prev,
        [faultId]: {
          count: cur.count + 1,
          dates: [nowIso, ...cur.dates].slice(0, 50),
        },
      };
      saveFaultUsage(next);
      return next;
    });
  }, []);

  const handleImportCustomFaults = useCallback((imported: ElectricalFaultItem[]) => {
    setCustomFaultsList((prev) => {
      const existingIds = new Set(prev.map((x) => x.id));
      const merged = [
        ...imported.map((f) => ({
          ...f,
          id: existingIds.has(f.id)
            ? `custom_imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
            : f.id,
          isCustom: true,
        })),
        ...prev,
      ];
      saveCustomFaults(merged);
      return merged;
    });
  }, []);

  const handleConvertNoteToFault = useCallback((note: FieldNote) => {
    setFaultSeedFromNote(note);
    setActiveWorkName(SECTION_NAMES_AR.faults);
    setActiveSection('faults');
    setShowStartScreen(false);
    pushActivatedHistoryRef.current('faults');
  }, []);

  // Offline in-app reminder watcher for Notes
  useEffect(() => {
    const checkDueReminders = () => {
      const now = Date.now();
      const due = notesList.find(
        (n) =>
          !n.done &&
          n.reminderAt &&
          !n.reminderNotified &&
          new Date(n.reminderAt).getTime() <= now
      );
      if (due) {
        const updatedNote: FieldNote = { ...due, reminderNotified: true };
        setNotesList((prev) => {
          const next = prev.map((x) => (x.id === due.id ? updatedNote : x));
          saveNotes(next);
          return next;
        });
        setActiveReminderNote(updatedNote);
      }
    };
    checkDueReminders();
    const timer = window.setInterval(checkDueReminders, 30000);
    return () => window.clearInterval(timer);
  }, [notesList]);

  // Phase 2: Recycle Bin live counts, modal state, and universal restore handler
  const [trashCounts, setTrashCounts] = useState(() => getTrashCounts());
  const [recycleBinModal, setRecycleBinModal] = useState<{
    open: boolean;
    filter: TrashFilterId;
  }>({ open: false, filter: 'all' });
  const [inventoryReloadNonce, setInventoryReloadNonce] = useState(0);
  const [initialInventoryProjectId, setInitialInventoryProjectId] = useState<string | null>(null);

  useEffect(() => {
    const syncTrash = () => setTrashCounts(getTrashCounts());
    syncTrash();
    window.addEventListener(TRASH_UPDATED_EVENT, syncTrash);
    return () => window.removeEventListener(TRASH_UPDATED_EVENT, syncTrash);
  }, []);

  const handleOpenRecycleBin = useCallback((filter: TrashFilterId = 'all') => {
    setRecycleBinModal({ open: true, filter });
  }, []);

  const handleRestoreTrashEntry = useCallback(
    (entry: StagedTrashEntry, replacementProject?: { id?: string; name?: string }) => {
      const popped = popStagedTrashEntry(entry.id);
      if (!popped || !popped.payload) return;

      if (popped.itemType === 'note') {
        const rawNote = popped.payload as FieldNote;
        const restoredNote: FieldNote = replacementProject
          ? {
              ...rawNote,
              projectId: replacementProject.id,
              projectName: replacementProject.name,
              updatedAt: new Date().toISOString(),
            }
          : rawNote;
        setNotesList((prev) => {
          const next = [restoredNote, ...prev.filter((x) => x.id !== restoredNote.id)];
          saveNotes(next);
          return next;
        });
      } else if (popped.itemType === 'fault') {
        const rawFault = popped.payload as ElectricalFaultItem;
        const restoredFault: ElectricalFaultItem = replacementProject
          ? {
              ...rawFault,
              projectName: replacementProject.name,
              updatedAt: new Date().toISOString(),
            }
          : rawFault;
        setCustomFaultsList((prev) => {
          const next = [restoredFault, ...prev.filter((x) => x.id !== restoredFault.id)];
          saveCustomFaults(next);
          return next;
        });
      } else if (popped.itemType === 'project') {
        const restoredProj = popped.payload as SavedProjectMeta;
        setRecentProjects(saveProjectToStore(restoredProj));
      } else if (popped.itemType === 'inventory_item') {
        const restoredItem = popped.payload as InventoryItem;
        try {
          const key = 'electrician_inventory_items_v1';
          const raw = localStorage.getItem(key);
          const list = raw ? (JSON.parse(raw) as InventoryItem[]) : [];
          const next = [
            restoredItem,
            ...(Array.isArray(list) ? list.filter((x) => x.id !== restoredItem.id) : []),
          ];
          localStorage.setItem(key, JSON.stringify(next));
          setInventoryReloadNonce((n) => n + 1);
        } catch {
          // ignore
        }
      } else if (popped.itemType === 'client_photo') {
        void restoreClientPhoto(popped.originalId);
      }
    },
    []
  );

  // Live snapshots from child workspaces for Save Project
  const plcLiveRef = useRef<PlcSavedPayload | null>(null);
  const solarLiveRef = useRef<SolarSavedPayload | null>(null);
  const classicLiveRef = useRef<CCProjectData | null>(null);
  const ceilingLiveRef = useRef<CeilingSavedPayload | null>(null);
  const calcLiveRef = useRef<EngineeringCalcSavedPayload | null>(null);
  const ledgerLiveRef = useRef<DebtLedgerSavedPayload | null>(null);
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
  const pendingNavigationFromBackRef = useRef(false);
  const baselineJsonRef = useRef<string | null>(null);
  const baselineSnapshotRef = useRef<unknown>(null);
  const activeProjectIdRef = useRef<string | null>(null);
  const activeProjectNameRef = useRef<string | null>(null);
  const activeCustomerNameRef = useRef<string | null>(null);

  const [activeFloatingTool, setActiveFloatingTool] = useState<
    null | 'diagnostics' | 'calculator' | 'safety'
  >(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [circuitConfirmAction, setCircuitConfirmAction] = useState<
    | null
    | { type: 'new' }
    | { type: 'clear_wires' }
    | { type: 'clear_all' }
    | { type: 'open_example'; example: ExerciseDefinition }
    | { type: 'open_saved'; project: SavedProjectMeta }
  >(null);
  const circuitViewportCenterRef = useRef<{ x: number; y: number }>({ x: 320, y: 220 });

  const pushedGuardCountRef = useRef(0);
  const allowBrowserExitRef = useRef(false);
  const prevStartSubViewKeyRef = useRef('home');
  const handleStepBackRef = useRef<(fromNative: boolean) => void>(() => {});
  const pushActivatedHistoryRef = useRef<(stateName: string, requireActivation?: boolean) => void>(() => {});
  const activeClientKeyRef = useRef<string | null>(null);
  const [showCircuitPalette, setShowCircuitPalette] = useState(false);
  const popStateSnapshotRef = useRef({
    showStartScreen: true,
    showCircuitsHub: false,
    showPlcHub: false,
    showSolarHub: false,
    bottomTab: 'home' as BottomNavTab,
    hasUnsavedChanges: false,
    showSaveModal: false,
    showSettingsModal: false,
    showOpenPicker: false,
    hasFloatingTool: false,
    showExportMenu: false,
    showCircuitPalette: false,
    hasCircuitConfirm: false,
    showExitConfirm: false,
    hasPendingNavigation: false,
    showSubscriptionModal: false,
    showAccountModal: false,
    hasAuthError: false,
    quickNoteModalOpen: false,
    recycleBinModalOpen: false,
  });
  popStateSnapshotRef.current = {
    showStartScreen,
    showCircuitsHub,
    showPlcHub,
    showSolarHub,
    bottomTab,
    hasUnsavedChanges,
    showSaveModal,
    showSettingsModal,
    showOpenPicker,
    hasFloatingTool: activeFloatingTool !== null,
    showExportMenu,
    showCircuitPalette,
    hasCircuitConfirm: circuitConfirmAction !== null,
    showExitConfirm,
    hasPendingNavigation: pendingNavigation !== null,
    showSubscriptionModal,
    showAccountModal,
    hasAuthError: authError !== null,
    quickNoteModalOpen: quickNoteModal.open,
    recycleBinModalOpen: recycleBinModal.open,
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

  const didMountPointsSaveRef = useRef(false);
  useEffect(() => {
    try {
      localStorage.setItem(POINTS_ENTRIES_STORAGE_KEY, JSON.stringify(pointsEntries));
    } catch {
      // ignore
    }
  }, [pointsEntries]);

  const initialData = useMemo(() => {
    const DELETED_RESIDENTIAL_EX_IDS = new Set([
      'ex_lamp_1way',
      'ex_two_way_lamp',
      'ex_heater_dp32',
    ]);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          Array.isArray(parsed.components) &&
          Array.isArray(parsed.wires) &&
          !DELETED_RESIDENTIAL_EX_IDS.has(String(parsed.exerciseId ?? ''))
        ) {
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
    return {
      components: [] as PlacedComponent[],
      wires: [] as Wire[],
      annotations: [] as TextAnnotation[],
      titleBlock: { ...DEFAULT_TITLE_BLOCK, projectName: 'دائرة منزلية جديدة' },
      exerciseId: null as string | null,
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
  const [isExportingSheet, setIsExportingSheet] = useState(false);

  const circuitSheetRef = useRef<HTMLDivElement | null>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);
  const releaseTimeoutsRef = useRef<Record<string, number>>({});

  const didMountCircuitSaveRef = useRef(false);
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
      _tb: SchematicTitleBlock
    ) =>
      JSON.stringify({
        componentIds: comps.map((c) => `${c.id}:${c.type}`).sort(),
        wireIds: wrs
          .map(
            (w) =>
              `${w.fromComponentId}.${w.fromTerminalId}->${w.toComponentId}.${w.toTerminalId}`
          )
          .sort(),
        annotationIds: anns.map((a) => a.id).sort(),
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
    // Points manages its own save/discard prompt when exiting an open file back to saved_list
    setHasUnsavedChanges(false);
  }, [showStartScreen, activeSection, pointsEntries]);

  const handleChildSnapshot = useCallback(
    (sec: 'plc' | 'solar' | 'ceiling' | 'calculator' | 'ledger', snap: unknown) => {
      if (sec === 'plc') plcLiveRef.current = snap as PlcSavedPayload;
      if (sec === 'solar') solarLiveRef.current = snap as SolarSavedPayload;
      if (sec === 'ceiling') ceilingLiveRef.current = snap as CeilingSavedPayload;
      if (sec === 'calculator') calcLiveRef.current = snap as EngineeringCalcSavedPayload;
      if (sec === 'ledger') ledgerLiveRef.current = snap as DebtLedgerSavedPayload;

      if (showStartScreen || activeSection !== sec) return;
      if (sec === 'calculator') {
        // Home Load Calculator handles its own save/discard prompt when leaving the calculator
        setHasUnsavedChanges(false);
        return;
      }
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

          const kind = COMPONENT_CATALOG[c.type].interactiveKind;
          if (kind === 'contactor' || kind === 'relay' || kind === 'timer') {
            const shouldEnergize = Boolean(simNow.energizedCoils[c.id]);
            if (Boolean(st.energized) !== shouldEnergize) {
              st.energized = shouldEnergize;
              itemChanged = true;
            }
            if (kind === 'timer') {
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

          if (kind === 'overload' && !st.tripped) {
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
    const nextBranch = ex.category === 'residential' ? 'residential' : 'industrial';
    setActiveCircuitBranch(nextBranch);
    setCircuitViewMode(nextBranch === 'residential' ? 'realistic' : 'iec');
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

  const handleAddComponentFromPalette = (type: ComponentType, catalogId?: string) => {
    pushHistory();
    const countSame = components.filter((c) => (catalogId ? c.catalogId === catalogId : c.type === type)).length;
    const center = circuitViewportCenterRef.current;
    const stagger = (components.length % 5) * 26 - 52;
    const spawnX = Math.round(center.x - 48 + stagger);
    const spawnY = Math.round(center.y - 60 + stagger * 0.6);
    const baseComp = createPlacedComponent(type, spawnX, spawnY, countSame);
    const catalogItem = catalogId ? CATALOG_ITEMS_BY_ID[catalogId] : undefined;
    const newComp: PlacedComponent = catalogItem
      ? {
          ...baseComp,
          catalogId: catalogItem.id,
          label: countSame > 0 ? `${catalogItem.titleAr} ${countSame + 1}` : catalogItem.titleAr,
        }
      : baseComp;
    setComponents((prev) => [...prev, newComp]);
    setSelectedComponentId(newComp.id);
    setSelectedAnnotationId(null);
  };

  const handleDropNewComponent = (type: ComponentType, x: number, y: number, catalogId?: string) => {
    pushHistory();
    const countSame = components.filter((c) => (catalogId ? c.catalogId === catalogId : c.type === type)).length;
    const baseComp = createPlacedComponent(type, x, y, countSame);
    const catalogItem = catalogId ? CATALOG_ITEMS_BY_ID[catalogId] : undefined;
    const newComp: PlacedComponent = catalogItem
      ? {
          ...baseComp,
          catalogId: catalogItem.id,
          label: countSame > 0 ? `${catalogItem.titleAr} ${countSame + 1}` : catalogItem.titleAr,
        }
      : baseComp;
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
    const center = circuitViewportCenterRef.current;
    const newAnn: TextAnnotation = {
      id: `txt_${Date.now()}`,
      x: center.x + ((annotations.length % 3) - 1) * 14,
      y: center.y + ((annotations.length % 3) - 1) * 14,
      text: 'ملاحظة فنية',
      color: '#1e293b',
      fontSize: 14,
    };
    setAnnotations((prev) => [...prev, newAnn]);
    setSelectedAnnotationId(newAnn.id);
    setSelectedComponentId(null);
    setSelectedWireId(null);
    announceIconBenefit('تمت إضافة النص في منتصف الشاشة — اسحبه أو عدّل نصه');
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
    if (fromTermId === 'N' || toTermId === 'N' || fromTermId === 'N_IN' || fromTermId === 'N_OUT') chosenColor = '#0284c7';
    else if (fromComp && COMPONENT_CATALOG[fromComp.type]?.sourceKind === 'ac_3ph' && fromTermId === 'L1') chosenColor = '#92400e';
    else if (fromComp && COMPONENT_CATALOG[fromComp.type]?.sourceKind === 'ac_3ph' && fromTermId === 'L2') chosenColor = '#1e293b';
    else if (fromComp && COMPONENT_CATALOG[fromComp.type]?.sourceKind === 'ac_3ph' && fromTermId === 'L3') chosenColor = '#64748b';
    else if (toComp && COMPONENT_CATALOG[toComp.type]?.sourceKind === 'ac_3ph' && toTermId === 'L1') chosenColor = '#92400e';
    else if (fromTermId === 'E' || toTermId === 'E' || fromTermId === 'PE' || toTermId === 'PE') chosenColor = '#d97706';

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

  const handleUpdateWire = (wireId: string, patch: Partial<Wire>) => {
    setWires((prev) => prev.map((w) => (w.id === wireId ? { ...w, ...patch } : w)));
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


  const handleExportCircuitPdfOrImage = async (format: 'pdf' | 'png' | 'share') => {
    if (!circuitSheetRef.current || isExportingSheet) return;
    setShowExportMenu(false);
    setIsExportingSheet(true);
    announceIconBenefit(
      format === 'share'
        ? 'جاري تجهيز المخطط للإرسال...'
        : format === 'pdf'
        ? `جاري تصدير ورقة المخطط (${titleBlock.paperSize ?? 'A4'}) بصيغة PDF...`
        : `جاري تصدير ورقة المخطط (${titleBlock.paperSize ?? 'A4'}) كصورة PNG...`
    );
    try {
      const result = await exportEngineeringSheetFile(
        circuitSheetRef.current,
        titleBlock.paperSize ?? 'A4',
        titleBlock.drawingNo || titleBlock.projectName || 'circuit',
        format
      );
      const confirmMsg =
        format === 'share'
          ? result === 'shared'
            ? 'تمت مشاركة المخطط بنجاح ✓'
            : 'تم تنزيل ملف PDF للمشاركة ✓'
          : format === 'pdf'
          ? 'تم تنزيل ملف PDF الهندسي بنجاح ✓'
          : 'تم تنزيل صورة المخطط PNG بنجاح ✓';
      setSaveSuccessMsg(confirmMsg);
      window.setTimeout(() => setSaveSuccessMsg(null), 2600);
      announceIconBenefit(confirmMsg);
    } catch {
      announceIconBenefit('تعذر تجهيز ملف المخطط حالياً، حاول مرة أخرى');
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
    const msg = 'تم حفظ وتنزيل ملف المشروع JSON بنجاح ✓';
    setSaveSuccessMsg(msg);
    window.setTimeout(() => setSaveSuccessMsg(null), 2600);
    announceIconBenefit(msg);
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
    action: 'toggle' | 'press' | 'release' | 'press_down' | 'press_up' | 'reset' | 'test_trip' | 'gang' | 'fan_up' | 'fan_down' | 'flip',
    gangIndex?: number
  ) => {
    if (action === 'flip') {
      setComponents((prev) =>
        prev.map((c) =>
          c.id === compId ? { ...c, state: { ...c.state, showBack: !c.state.showBack } } : c
        )
      );
      return;
    }

    if (action === 'press_down' || action === 'press') {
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
          return updated.map((c) => {
            const k = COMPONENT_CATALOG[c.type]?.interactiveKind;
            return k === 'contactor' || k === 'relay' || k === 'timer'
              ? { ...c, state: { ...c.state, energized: Boolean(immediate.energizedCoils[c.id]) } }
              : c;
          });
        }
        return updated;
      });
      return;
    }

    if (action === 'press_up' || action === 'release') {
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
        const def = COMPONENT_CATALOG[c.type];
        const kind = def?.interactiveKind ?? 'none';

        if (action === 'gang' && typeof gangIndex === 'number') {
          const count = def?.gangCount ?? 1;
          const curGangs = Array.isArray(c.state.gangs) && c.state.gangs.length === count
            ? [...c.state.gangs]
            : Array.from({ length: count }, () => Boolean(c.state.closed));
          curGangs[gangIndex] = !curGangs[gangIndex];
          const nextSpdt: 'A' | 'B' = curGangs[0] ? 'A' : 'B';
          return {
            ...c,
            state: {
              ...c.state,
              gangs: curGangs,
              closed: curGangs.some(Boolean),
              spdtPos: kind === 'gang_2w' && gangIndex === 0 ? nextSpdt : c.state.spdtPos,
            },
          };
        }

        if (action === 'fan_up') {
          const cur = c.state.fanSpeed ?? 0;
          const next = Math.min(5, cur + 1) as 0 | 1 | 2 | 3 | 4 | 5;
          return { ...c, state: { ...c.state, fanSpeed: next, closed: next > 0 } };
        }

        if (action === 'fan_down') {
          const cur = c.state.fanSpeed ?? 0;
          const next = Math.max(0, cur - 1) as 0 | 1 | 2 | 3 | 4 | 5;
          return { ...c, state: { ...c.state, fanSpeed: next, closed: next > 0 } };
        }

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
              closed: kind === 'breaker' || kind === 'rcd' || kind === 'overload' ? true : c.state.closed,
            },
          };
        }

        if (action === 'toggle') {
          if (kind === 'gang_1w' || kind === 'gang_2w') {
            const count = def?.gangCount ?? 1;
            const curGangs = Array.isArray(c.state.gangs) && c.state.gangs.length === count
              ? [...c.state.gangs]
              : Array.from({ length: count }, () => Boolean(c.state.closed));
            const nextVal = !curGangs[0];
            curGangs[0] = nextVal;
            return {
              ...c,
              state: {
                ...c.state,
                gangs: curGangs,
                closed: curGangs.some(Boolean),
                spdtPos: kind === 'gang_2w' ? (nextVal ? 'A' : 'B') : c.state.spdtPos,
              },
            };
          }
          if (kind === 'phase_selector' || kind === 'changeover') {
            const cur = c.state.selectorPos ?? 1;
            const next: 0 | 1 | 2 | 3 = cur === 0 ? 1 : cur === 1 ? 2 : cur === 2 ? 3 : 0;
            return { ...c, state: { ...c.state, selectorPos: next } };
          }
          if (kind === 'photocell') {
            return { ...c, state: { ...c.state, isDark: !(c.state.isDark !== false) } };
          }
          if (kind === 'sensor_toggle' || kind === 'thermostat') {
            return { ...c, state: { ...c.state, sensorTriggered: !c.state.sensorTriggered, closed: !c.state.closed } };
          }
          if (kind === 'fire_panel' || kind === 'fire_device') {
            return { ...c, state: { ...c.state, alarmActive: !c.state.alarmActive } };
          }
          if (kind === 'e_stop' || kind === 'push_no' || kind === 'push_nc') {
            return { ...c, state: { ...c.state, pressed: !c.state.pressed } };
          }
          if (kind === 'float_switch') {
            return { ...c, state: { ...c.state, floatHigh: !c.state.floatHigh } };
          }
          if (kind === 'rcd') {
            if (c.state.tripped) return c;
            return { ...c, state: { ...c.state, closed: c.state.closed === false } };
          }
          if (kind === 'overload') {
            return { ...c, state: { ...c.state, tripped: !c.state.tripped, thermalHeat: 0 } };
          }
          if (kind === 'contactor' || kind === 'relay') {
            return c;
          }
          if (kind === 'timer') {
            return { ...c, state: { ...c.state, energized: !c.state.energized } };
          }
          return { ...c, state: { ...c.state, closed: c.state.closed === false } };
        }
        return c;
      })
    );
  };

  // StartScreen Launch Handler
  const handleStartLaunch = (action: StartLaunchAction) => {
    const { section, mode, exampleId, savedProject } = action;
    if (section === 'panel') {
      return;
    }

    if (showStartScreen) {
      clearNavStack();
      activeClientKeyRef.current = null;
      returnHubRef.current = showCircuitsHub
        ? 'circuits'
        : showPlcHub
        ? 'plc'
        : showSolarHub
        ? 'solar'
        : null;
    }

    // Remember exact hub & branch so exiting any project returns right to its own branch
    if (section === 'circuits') {
      returnHubRef.current = 'circuits';
      const savedCat =
        mode === 'saved' && savedProject
          ? (savedProject.payload as { circuitCategory?: 'residential' | 'industrial' })?.circuitCategory
          : undefined;
      const exCat =
        mode === 'example'
          ? EXERCISES.find((e) => e.id === exampleId)?.category
          : undefined;
      const resolvedBranch =
        action.circuitCategory ??
        savedCat ??
        (exCat === 'industrial' ? 'industrial' : exCat === 'residential' ? 'residential' : undefined);
      if (resolvedBranch) setReturnCircuitBranch(resolvedBranch);
    } else if (section === 'plc') {
      returnHubRef.current = 'plc';
    } else if (section === 'solar') {
      returnHubRef.current = 'solar';
    }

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
      setShowCircuitPalette(false);
      const savedCircuitCat =
        mode === 'saved' && savedProject
          ? (savedProject.payload as { circuitCategory?: 'residential' | 'industrial' })?.circuitCategory
          : undefined;
      const resolvedCircuitCat = action.circuitCategory ?? savedCircuitCat ?? 'residential';
      setActiveCircuitBranch(resolvedCircuitCat);
      setCircuitViewMode(resolvedCircuitCat === 'residential' ? 'realistic' : 'iec');
      if (resolvedCircuitCat === 'industrial') {
        if (mode === 'new') {
          setClassicSeed({
            version: 2,
            standard: 'IEC',
            nodes: [],
            wires: [],
            ladderRungs: [],
            linkedProcess: 'water_tank',
            presetId: null,
            projectTitle: 'مخطط Classic Control جديد',
          });
          resolvedWorkName = 'مخطط Classic Control جديد';
        } else if (mode === 'example') {
          const preset =
            CLASSIC_CONTROL_PRESETS.find((p) => p.id === exampleId) ?? CLASSIC_CONTROL_PRESETS[0];
          setClassicSeed({
            version: 2,
            standard: preset.standard ?? 'IEC',
            nodes: preset.nodes.map((n) => ({ ...n, state: { ...n.state }, settings: { ...n.settings } })),
            wires: preset.wires.map((w) => ({ ...w })),
            ladderRungs: preset.ladderRungs ?? [],
            linkedProcess: preset.linkedProcess ?? 'water_tank',
            presetId: preset.id,
            projectTitle: preset.titleAr,
          });
          resolvedWorkName = preset.titleAr;
        } else if (mode === 'saved' && savedProject) {
          const p = savedProject.payload as { classicControlData?: CCProjectData } | null;
          if (p?.classicControlData) {
            setClassicSeed(p.classicControlData);
          }
          resolvedWorkName = savedProject.nameAr;
        }
      } else if (mode === 'new') {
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
        resolvedWorkName = 'دائرة منزلية جديدة';
        setCircuitFitTrigger((n) => n + 1);
      } else if (mode === 'example') {
        const ex = EXERCISES.find((e) => e.id === exampleId && e.category === 'residential');
        if (!ex) {
          setComponents([]);
          setWires([]);
          setAnnotations([]);
          setTitleBlock({
            ...DEFAULT_TITLE_BLOCK,
            paperSize: workshopSettings.defaultPaperSize,
            engineerName: workshopSettings.ownerDisplayName || DEFAULT_TITLE_BLOCK.engineerName,
            projectName: 'دائرة منزلية جديدة',
          });
          setActiveExerciseId(null);
          setActiveCircuitBranch('residential');
          resolvedWorkName = 'دائرة منزلية جديدة';
          setCircuitFitTrigger((n) => n + 1);
        } else {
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
          setActiveCircuitBranch('residential');
          resolvedWorkName = ex.titleAr;
          setCircuitFitTrigger((n) => n + 1);
        }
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
    } else if (targetSection === 'plc') {
      setIsPlcRunning(false);
      if (mode === 'plc_course') {
        const st1 =
          (action.plcStageId
            ? PLC_GUIDED_STAGES.find((s) => s.id === action.plcStageId)
            : null) ?? PLC_GUIDED_STAGES[0];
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
        resolvedWorkName = st1.titleAr || 'دورة تعلّم الـ PLC';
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
      if (mode === 'solar_calc') {
        let savedLoads = SOLAR_TEMPLATES[1].loads.map((x) => ({ ...x }));
        let savedAssumptions = { ...DEFAULT_SOLAR_ASSUMPTIONS };
        let savedNodes: SolarSavedPayload['builderNodes'] = [];
        let savedWires: SolarSavedPayload['builderWires'] = [];
        try {
          const raw = localStorage.getItem('electrician_workshop_solar_v1');
          if (raw) {
            const parsed = JSON.parse(raw) as Partial<SolarSavedPayload>;
            if (Array.isArray(parsed.loads) && parsed.loads.length > 0) {
              savedLoads = parsed.loads;
            }
            if (parsed.assumptions) {
              savedAssumptions = { ...DEFAULT_SOLAR_ASSUMPTIONS, ...parsed.assumptions };
            }
            if (Array.isArray(parsed.builderNodes)) savedNodes = parsed.builderNodes;
            if (Array.isArray(parsed.builderWires)) savedWires = parsed.builderWires;
          }
        } catch {
          // ignore storage errors
        }
        setSolarSeed({
          loads: savedLoads,
          assumptions: savedAssumptions,
          solarMode: 'auto',
          builderNodes: savedNodes,
          builderWires: savedWires,
        });
        resolvedWorkName = 'حاسبة الألواح الشمسية';
      } else if (mode === 'example') {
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
        setPointsLaunchViewMode('editor');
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
      if (mode === 'phase_balancer') {
        setCalcSeed({
          systemMode: 'ac_3ph',
          calcTab: 'sizing',
          loads: [],
          voltage: 380,
          cosPhi: 0.85,
          lengthM: 25,
          material: 'copper',
          maxDropPct: 3,
          ohmsKnownPair: 'VI',
          ohmsV: 380,
          ohmsI: 12,
          ohmsR: 31.67,
          ohmsP: 4560,
          activeBranch: 'home_loads',
          homePhase: '3ph',
          homeVoltage: 230,
          homeDiversityPct: 80,
          homeLengthM: 25,
        });
        resolvedWorkName = 'موازنة الأحمال (3 فاز)';
      } else if (mode === 'new') {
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
    pushActivatedHistoryRef.current(targetSection);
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
        if (activeCircuitBranch === 'industrial' && classicLiveRef.current) {
          const snap = classicLiveRef.current;
          summaryAr = `${snap.nodes.length} عنصر · ${snap.wires.length} سلك (${snap.standard})`;
          payload = {
            circuitCategory: 'industrial',
            classicControlData: { ...snap, projectTitle: nameAr },
          };
          baselineJsonRef.current = JSON.stringify(snap);
          baselineSnapshotRef.current = payload;
        } else {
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
        }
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
      fromPopState = false,
      preserveWorkName?: string
    ) => {
      baselineJsonRef.current = null;
      baselineSnapshotRef.current = null;
      setHasUnsavedChanges(false);
      activeProjectIdRef.current = null;
      activeProjectNameRef.current = null;
      activeCustomerNameRef.current = null;
      setActiveWorkName(preserveWorkName ?? null);

      if (target.type === 'home') {
        clearNavStack();
        activeClientKeyRef.current = null;
        if (target.tab) {
          setBottomTab(target.tab);
          returnHubRef.current = null;
          setShowCircuitsHub(false);
          setShowPlcHub(false);
          setShowSolarHub(false);
        } else if (returnHubRef.current) {
          const hub = returnHubRef.current;
          setShowCircuitsHub(hub === 'circuits');
          setShowPlcHub(hub === 'plc');
          setShowSolarHub(hub === 'solar');
          setBottomTab('home');
        } else {
          setShowCircuitsHub(false);
          setShowPlcHub(false);
          setShowSolarHub(false);
        }
        setShowStartScreen(true);
        // Never call history.back() here — keep all real user-activated entries intact
      } else {
        setActiveSection(target.section);
      }
    },
    []
  );

  const restoreNavEntry = useCallback(
    (entry: NavEntry, fromPopState = false) => {
      const targetTitle = entry.activeWorkName ?? SECTION_NAMES_AR[entry.section];
      if (entry.section === 'clients' && entry.clientKey !== undefined) {
        activeClientKeyRef.current = entry.clientKey;
        saveSectionFilterState('clients_expanded_key', entry.clientKey);
      }
      executeNavigation(
        { type: 'section', section: entry.section },
        fromPopState,
        targetTitle
      );
    },
    [executeNavigation]
  );

  const requestNavigation = useCallback(
    (
      target: { type: 'home'; tab?: BottomNavTab } | { type: 'section'; section: AppSectionId },
      fromPopState = false
    ) => {
      if (target.type === 'section' && target.section === activeSection) return;
      if (hasUnsavedChanges) {
        pendingNavigationFromBackRef.current = fromPopState;
        setPendingNavigation(target);
        return;
      }
      executeNavigation(target, fromPopState);
    },
    [activeSection, hasUnsavedChanges, executeNavigation]
  );

  // Push real user-activated history entries for browser/PWA (respects Chromium History Manipulation Intervention)
  pushActivatedHistoryRef.current = (stateName: string, requireActivation = true) => {
    if (allowBrowserExitRef.current) return;
    if (pushedGuardCountRef.current >= 40) return;
    try {
      const nav = navigator as Navigator & { userActivation?: { isActive?: boolean } };
      if (requireActivation && nav.userActivation && !nav.userActivation.isActive) {
        return;
      }
      window.history.pushState({ workshopSection: stateName, __kahrabjiGuard: 1 }, '');
      pushedGuardCountRef.current += 1;
    } catch {
      // ignore
    }
  };

  // Push a real history entry whenever entering a StartScreen sub-view (Hubs or secondary tabs)
  useEffect(() => {
    const key = !showStartScreen
      ? `section:${activeSection}`
      : showCircuitsHub
      ? 'hub:circuits'
      : showPlcHub
      ? 'hub:plc'
      : showSolarHub
      ? 'hub:solar'
      : `tab:${bottomTab}`;
    const prevKey = prevStartSubViewKeyRef.current;
    prevStartSubViewKeyRef.current = key;
    if (showStartScreen && key !== 'tab:home' && key !== prevKey) {
      pushActivatedHistoryRef.current(`start_${key}`);
    }
  }, [showStartScreen, showCircuitsHub, showPlcHub, showSolarHub, bottomTab, activeSection]);

  // Keep latest step-back handler in a ref so the native/popstate listener never tears down on re-render
  handleStepBackRef.current = () => {
    const snap = popStateSnapshotRef.current;

    // 0. Close root-level confirmation/error/quick modals first
    if (snap.showExitConfirm) {
      setShowExitConfirm(false);
      return;
    }
    if (snap.hasPendingNavigation) {
      setPendingNavigation(null);
      return;
    }
    if (snap.quickNoteModalOpen) {
      setQuickNoteModal({ open: false, note: null, template: null });
      return;
    }
    if (snap.recycleBinModalOpen) {
      setRecycleBinModal((s) => ({ ...s, open: false }));
      return;
    }
    if (snap.showAccountModal) {
      setShowAccountModal(false);
      return;
    }
    if (snap.showSubscriptionModal) {
      setShowSubscriptionModal(false);
      return;
    }
    if (snap.hasAuthError) {
      setAuthError(null);
      return;
    }

    // 1. Always allow active nested views/modals inside any section to consume Back first
    if (runTopSubBackHandler()) {
      return;
    }

    // 2. If inside StartScreen secondary screens (Hubs or non-home tab), go back to Home tab
    if (snap.showStartScreen) {
      if (snap.showCircuitsHub || snap.showPlcHub || snap.showSolarHub) {
        setShowCircuitsHub(false);
        setShowPlcHub(false);
        setShowSolarHub(false);
        return;
      }
      if (snap.bottomTab !== 'home') {
        setBottomTab('home');
        return;
      }
      // Only at Home root: ask confirmation before exiting app
      setShowExitConfirm(true);
      return;
    }

    // 3. Close open App-level overlays/palettes before leaving the workspace
    if (
      snap.hasCircuitConfirm ||
      snap.showCircuitPalette ||
      snap.showSaveModal ||
      snap.showSettingsModal ||
      snap.showOpenPicker ||
      snap.hasFloatingTool ||
      snap.showExportMenu
    ) {
      setCircuitConfirmAction(null);
      setShowCircuitPalette(false);
      setShowSaveModal(false);
      setShowSettingsModal(false);
      setShowOpenPicker(false);
      setActiveFloatingTool(null);
      setShowExportMenu(false);
      return;
    }

    // 4. Step back to the previous section if navigated from another section
    const returnEntry = peekNavEntry();
    if (returnEntry && !returnEntry.showStartScreen && returnEntry.section) {
      const popped = popNavEntry();
      if (popped && popped.section) {
        restoreNavEntry(popped, true);
        return;
      }
    }

    // 5. Return to Home (with unsaved changes confirmation if modified)
    if (snap.hasUnsavedChanges) {
      setPendingNavigation({ type: 'home' });
    } else {
      executeNavigation({ type: 'home' }, true);
    }
  };

  // Support Android native hardware/gesture Back button AND browser/PWA Back button
  useEffect(() => {
    // Tag the initial base entry without pushing an un-activated entry (which Chromium would skip)
    try {
      const st = window.history.state as { __kahrabjiGuard?: number } | null;
      if (!st || st.__kahrabjiGuard === undefined) {
        window.history.replaceState(
          { ...(st && typeof st === 'object' ? st : {}), workshopSection: 'app_root_base', __kahrabjiGuard: 0 },
          ''
        );
      }
    } catch {
      // ignore
    }

    // Ensure at least one real user-activated guard exists once the user interacts with the app
    const onUserGesture = () => {
      if (pushedGuardCountRef.current === 0) {
        pushActivatedHistoryRef.current('home_guard', true);
      }
    };

    // Every nested modal/drawer/sub-view that opens registers one real history entry
    setSubBackActivateListener(() => {
      pushActivatedHistoryRef.current('sub_layer', true);
    });

    const onPopState = () => {
      if (allowBrowserExitRef.current) return;
      pushedGuardCountRef.current = Math.max(0, pushedGuardCountRef.current - 1);
      handleStepBackRef.current(false);
    };

    const win = window as unknown as { __kahrabjiOnNativeBack?: () => void };
    win.__kahrabjiOnNativeBack = () => {
      handleStepBackRef.current(true);
    };

    window.addEventListener('pointerup', onUserGesture, { capture: true, passive: true });
    window.addEventListener('click', onUserGesture, { capture: true, passive: true });
    window.addEventListener('popstate', onPopState);
    return () => {
      setSubBackActivateListener(null);
      window.removeEventListener('pointerup', onUserGesture, { capture: true });
      window.removeEventListener('click', onUserGesture, { capture: true });
      window.removeEventListener('popstate', onPopState);
      if (win.__kahrabjiOnNativeBack) {
        delete win.__kahrabjiOnNativeBack;
      }
    };
  }, []);

  const handleExitSaveAndContinue = () => {
    if (!pendingNavigation) return;
    performSaveCurrentSection();
    setSaveSuccessMsg('تم حفظ التغييرات');
    window.setTimeout(() => setSaveSuccessMsg(null), 2000);
    const target = pendingNavigation;
    const fromBack = pendingNavigationFromBackRef.current;
    pendingNavigationFromBackRef.current = false;
    setPendingNavigation(null);
    executeNavigation(target, fromBack);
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
      }
    } catch {
      // ignore storage errors
    }

    const target = pendingNavigation;
    const fromBack = pendingNavigationFromBackRef.current;
    pendingNavigationFromBackRef.current = false;
    setPendingNavigation(null);
    executeNavigation(target, fromBack);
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
    () =>
      recentProjects.filter((p) => {
        if (p.section !== 'circuits') return false;
        const cat = (p.payload as { circuitCategory?: 'residential' | 'industrial' } | null)
          ?.circuitCategory;
        if (activeCircuitBranch === 'industrial') return cat === 'industrial';
        if (activeCircuitBranch === 'residential') return cat !== 'industrial';
        return true;
      }),
    [recentProjects, activeCircuitBranch]
  );

  const openPickerExercises = useMemo(() => {
    if (activeCircuitBranch === 'industrial') {
      return EXERCISES.filter((ex) => ex.category !== 'residential');
    }
    if (activeCircuitBranch === 'residential') {
      return EXERCISES.filter((ex) => ex.category === 'residential');
    }
    return EXERCISES;
  }, [activeCircuitBranch]);

  useEffect(() => {
    if (activeSection === 'circuits' && activeCircuitBranch === 'industrial' && circuitViewMode !== 'iec') {
      setCircuitViewMode('iec');
    }
  }, [activeSection, activeCircuitBranch, circuitViewMode]);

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
      if (tab === 'market') {
        setShowCircuitsHub(false);
        setActiveWorkName(SECTION_NAMES_AR.market);
        setActiveSection('market');
        setShowStartScreen(false);
        return;
      }
      if (tab === 'electricians') {
        setShowCircuitsHub(false);
        setElectriciansStartRequests(false);
        setActiveWorkName(SECTION_NAMES_AR.electricians);
        setActiveSection('electricians');
        setShowStartScreen(false);
        return;
      }
      const mappedTab: BottomNavTab = tab === 'account' ? 'settings' : tab;
      if (mappedTab === 'home') {
        clearNavStack();
        returnHubRef.current = null;
        setHomeResetNonce((n) => n + 1);
      }
      if (showStartScreen) {
        setShowCircuitsHub(false);
        setShowPlcHub(false);
        setShowSolarHub(false);
        setBottomTab(mappedTab);
      } else {
        requestNavigation({ type: 'home', tab: mappedTab });
      }
    },
    [showStartScreen, requestNavigation]
  );

  const handleOpenMathCalcSection = useCallback(() => {
    if (!showStartScreen && activeSection === 'math_calc') {
      const caller = peekNavEntry();
      if (caller && !caller.showStartScreen && caller.section) {
        const popped = popNavEntry();
        if (popped?.section) {
          restoreNavEntry(popped, true);
          return;
        }
      }
      requestNavigation({ type: 'home', tab: bottomTab });
      return;
    }
    if (showStartScreen) {
      clearNavStack();
      activeClientKeyRef.current = null;
      activeProjectIdRef.current = null;
      activeProjectNameRef.current = null;
      activeCustomerNameRef.current = null;
      baselineJsonRef.current = null;
      baselineSnapshotRef.current = null;
      setHasUnsavedChanges(false);
      setActiveWorkName(SECTION_NAMES_AR.math_calc);
      setActiveSection('math_calc');
      setShowStartScreen(false);
      pushActivatedHistoryRef.current('math_calc');
    } else {
      pushNavEntry({
        showStartScreen: false,
        bottomTab,
        section: activeSection,
        activeWorkName: activeWorkName ?? SECTION_NAMES_AR[activeSection],
        clientKey: activeSection === 'clients' ? activeClientKeyRef.current : undefined,
      });
      requestNavigation({ type: 'section', section: 'math_calc' });
    }
  }, [showStartScreen, activeSection, activeWorkName, bottomTab, requestNavigation, restoreNavEntry]);

  const pushCurrentBeforeFabJump = (targetSection: AppSectionId) => {
    if (!showStartScreen && activeSection !== targetSection) {
      pushNavEntry({
        showStartScreen: false,
        bottomTab,
        section: activeSection,
        activeWorkName: activeWorkName ?? SECTION_NAMES_AR[activeSection],
        clientKey: activeSection === 'clients' ? activeClientKeyRef.current : undefined,
      });
    }
  };

  const handleQuickFabAction = (action: QuickFabActionId) => {
    switch (action) {
      case 'new_note':
        setQuickNoteModal({ open: true, note: null, template: null });
        return;
      case 'math_calc':
        handleOpenMathCalcSection();
        return;
      case 'trash':
        handleOpenRecycleBin('all');
        return;
      case 'points':
        pushCurrentBeforeFabJump('points');
        handleStartLaunch({ section: 'points', mode: 'new' });
        return;
      case 'new_debt':
        pushCurrentBeforeFabJump('ledger');
        handleStartLaunch({ section: 'ledger', mode: 'new' });
        return;
      case 'home_loads':
        pushCurrentBeforeFabJump('calculator');
        baselineJsonRef.current = null;
        baselineSnapshotRef.current = null;
        setHasUnsavedChanges(false);
        activeProjectIdRef.current = null;
        activeProjectNameRef.current = null;
        activeCustomerNameRef.current = null;
        setCalcSeed({
          systemMode: 'ac_1ph',
          calcTab: 'sizing',
          loads: [],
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
          activeBranch: 'home_loads',
          homePhase: '1ph',
          homeVoltage: 230,
          homeDiversityPct: 80,
          homeLengthM: 25,
          homeLoads: [],
        });
        setActiveWorkName('حساب الأحمال المنزلية');
        setActiveSection('calculator');
        setShowStartScreen(false);
        pushActivatedHistoryRef.current('calculator');
        return;
      case 'notes_section':
        pushCurrentBeforeFabJump('notes');
        handleStartLaunch({ section: 'notes', mode: 'resume' });
        return;
      case 'calculator':
      case 'faults':
      case 'inventory':
      case 'clients':
      case 'ceiling':
      case 'solar':
      case 'circuits':
      case 'plc':
        pushCurrentBeforeFabJump(action);
        handleStartLaunch({ section: action, mode: 'resume' });
        return;
    }
  };

  const activeTheme = SECTION_THEMES[activeSection];
  const headerDisplayTitle =
    activeWorkName ||
    (activeSection === 'circuits' && titleBlock.projectName && titleBlock.projectName !== 'مخطط جديد'
      ? titleBlock.projectName
      : null) ||
    SECTION_NAMES_AR[activeSection];


  const isCanvasWorkspace =
    !showStartScreen &&
    (activeSection === 'circuits' ||
      (activeSection === 'solar' && activeRole !== 'homeowner') ||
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
          showPlcHub={showPlcHub}
          onSetShowPlcHub={setShowPlcHub}
          showSolarHub={showSolarHub}
          onSetShowSolarHub={setShowSolarHub}
          homeResetNonce={homeResetNonce}
          initialCircuitBranch={returnCircuitBranch}
          onChangeCircuitBranch={setReturnCircuitBranch}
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
          emailVerified={emailVerified}
          authReady={authReady}
          onOpenAccountModal={() => setShowAccountModal(true)}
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
          trashTotalCount={trashCounts.total}
          trashExpiringCount={trashCounts.expiringSoon}
          onOpenRecycleBin={() => handleOpenRecycleBin('all')}
          userRole={activeRole}
          isGuest={!authUser && guestMode}
          isAdmin={isAdminUser}
          isSubscribed={isSubscriptionValid(effectiveSubscription)}
          onOpenRoleSelect={isFreeOwner ? () => setShowRoleModal(true) : undefined}
          onOpenSwitchRoleDelete={
            authUser && !isFreeOwner ? () => setShowSwitchRoleDeleteModal(true) : undefined
          }
          onOpenSubscription={() => setShowSubscriptionModal(true)}
          onOpenAdmin={() => {
            setActiveWorkName(SECTION_NAMES_AR.admin);
            setActiveSection('admin');
            setShowStartScreen(false);
          }}
        />
      ) : (
        <div
          data-section-accent={SECTION_ACCENT_PALETTE[activeSection]}
          className={`flex flex-col h-[100svh] w-screen ${activeTheme.bg} text-slate-900 dark:text-slate-100 overflow-hidden transition-colors duration-300 ${
            !isCanvasWorkspace ? 'pb-[72px]' : ''
          } print:h-auto print:overflow-visible print:bg-white print:text-slate-900 print:pb-0`}
        >
          {/* Row 1 Header: Home + Workspace Name + Favorite + Theme Toggle + Save (except Calc) + Run/Stop */}
          <header
            className={`flex items-center justify-between gap-2 px-2.5 sm:px-4 h-10 sm:h-11 ${activeTheme.header} border-b shrink-0 z-40 transition-colors duration-300 print:hidden`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  clearNavStack();
                  returnHubRef.current = null;
                  setHomeResetNonce((n) => n + 1);
                  requestNavigation({ type: 'home', tab: 'home' }, true);
                }}
                title="العودة للشاشة الرئيسية"
                aria-label="العودة للشاشة الرئيسية"
                className="flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white transition-colors cursor-pointer shrink-0"
              >
                <Home className="w-4 h-4" />
              </button>
              <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {headerDisplayTitle}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {(activeSection === 'circuits' ||
                activeSection === 'plc' ||
                (activeSection === 'solar' && activeRole !== 'homeowner') ||
                activeSection === 'points' ||
                (activeSection === 'ceiling' && ceilingScreenMode === 'editor')) && (
                <button
                  type="button"
                  onClick={handleOpenSaveModal}
                  title={hasUnsavedChanges ? 'حفظ التغييرات' : 'حفظ المشروع'}
                  aria-label={hasUnsavedChanges ? 'حفظ التغييرات' : 'حفظ المشروع'}
                  className={`relative flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer ${
                    hasUnsavedChanges
                      ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                      : 'bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white'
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
                  aria-label={isSimRunning ? 'إيقاف المحاكاة' : 'تشغيل الدائرة'}
                  className={`flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer ${
                    isSimRunning
                      ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                      : 'bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white'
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
                  aria-label={isPlcRunning ? 'إيقاف الـ PLC' : 'شغّل الـ PLC'}
                  className={`flex items-center justify-center w-8 h-8 rounded-xl border transition-colors cursor-pointer ${
                    isPlcRunning
                      ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                      : 'bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white'
                  }`}
                >
                  {isPlcRunning ? (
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
            <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 dark:bg-[#121215]/95 border border-blue-500/50 text-blue-100 px-3.5 py-1.5 rounded-xl text-xs font-bold shadow-lg print:hidden">
              {iconBenefitMsg}
            </div>
          )}

          {activeSection === 'circuits' && activeCircuitBranch === 'industrial' ? (
            <ClassicControlWorkspace
              externalSeed={classicSeed}
              isDarkTheme={theme === 'dark'}
              isSimRunning={isSimRunning}
              onStateSnapshot={(snap) => {
                classicLiveRef.current = snap;
              }}
              onNotify={(msg) => announceIconBenefit(msg)}
            />
          ) : activeSection === 'circuits' ? (
            <div className="flex flex-col flex-1 min-h-0">
              {/* Row 2 Toolbar: Single Horizontal Scrollable Row */}
              <div className={`relative shrink-0 z-30 ${activeTheme.toolbar} border-b print:hidden`}>
                <div className="flex flex-nowrap overflow-x-auto no-scrollbar items-center justify-start sm:justify-center gap-1.5 px-2.5 py-2">
                  {/* Add Components Side Dropdown Toggle (Section Color: Orange) */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowCircuitPalette((s) => !s);
                      announceIconBenefit('إضافة القطع: فتح قائمة العناصر الجانبية');
                    }}
                    title="إضافة القطع الكهربائية"
                    aria-label="إضافة القطع الكهربائية"
                    className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors text-white ${
                      showCircuitPalette
                        ? 'bg-orange-500 border-orange-400'
                        : 'bg-orange-600 hover:bg-orange-500 border-orange-500'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                  </button>

                  {/* View Mode Toggle Icons: IEC Schematic vs Realistic Hardware (residential only) */}
                  {activeCircuitBranch !== 'industrial' && (
                    <div className="shrink-0 flex items-center bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 p-0.5 rounded-xl gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCircuitViewMode('iec');
                          announceIconBenefit('وضع المخطط الهندسي: رموز IEC وأسلاك مستقيمة');
                        }}
                        title="مخطط رموز IEC"
                        className={`flex items-center justify-center w-7 h-7 rounded-lg cursor-pointer ${
                          circuitViewMode === 'iec'
                            ? 'bg-slate-200 dark:bg-[#22222a] text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-white/75'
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
                            ? 'bg-slate-200 dark:bg-[#22222a] text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-white/75'
                        }`}
                      >
                        <Box className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  <span className="shrink-0 h-5 w-px bg-slate-200 dark:bg-zinc-800 mx-0.5" />

                  {/* Add Text / Undo / Redo / Select All / Clear Wires / Reset */}
                  <button
                    type="button"
                    onClick={handleAddTextAnnotation}
                    title="إضافة نص على المخطط"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] cursor-pointer"
                  >
                    <Type className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={history.length === 0}
                    title="تراجع"
                    aria-label="تراجع"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] disabled:opacity-35 text-slate-900 dark:text-white cursor-pointer"
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={redoHistory.length === 0}
                    title="تقدم خطوة"
                    aria-label="تقدم خطوة"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] disabled:opacity-35 text-slate-900 dark:text-white cursor-pointer"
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
                        ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] text-slate-900 dark:text-white'
                    }`}
                  >
                    <CheckSquare className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    disabled={wires.length === 0}
                    onClick={() => setCircuitConfirmAction({ type: 'clear_wires' })}
                    title="حذف جميع الأسلاك"
                    aria-label="حذف جميع الأسلاك"
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] text-slate-900 dark:text-white disabled:opacity-35 cursor-pointer"
                  >
                    <Eraser className="w-4 h-4" />
                  </button>

                  {components.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCircuitConfirmAction({ type: 'clear_all' })}
                      title="مسح اللوحة"
                      className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] text-slate-900 dark:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  )}

                  <span className="shrink-0 h-5 w-px bg-slate-200 dark:bg-zinc-800 mx-0.5" />

                  {/* Diagnostics + Wire Calc + Safety + Export + Import + Sheet Settings */}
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
                      simulation.faults.length > 0 || activeFloatingTool === 'diagnostics'
                        ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                        : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
                    }`}
                  >
                    <Activity className="w-4 h-4" />
                    {simulation.faults.length > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[15px] h-3.5 px-0.5 rounded-full bg-red-600 text-white text-[10px] font-mono-tech font-extrabold flex items-center justify-center">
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
                        ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                        : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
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
                        ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                        : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4" />
                  </button>

                  {/* Unified Share & Download menu button */}
                  <button
                    type="button"
                    disabled={isExportingSheet}
                    onClick={() => {
                      setActiveFloatingTool(null);
                      setShowOpenPicker(false);
                      setShowExportMenu((s) => !s);
                      announceIconBenefit('المشاركة والتنزيل: مشاركة أو تنزيل PDF / PNG / JSON');
                    }}
                    title="مشاركة وتنزيل المخطط"
                    aria-label="مشاركة وتنزيل المخطط"
                    className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors disabled:opacity-50 ${
                      showExportMenu
                        ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                        : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
                    }`}
                  >
                    <Share2 className="w-4 h-4" />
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
                    className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] text-slate-900 dark:text-white cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                  </button>

                  {activeCircuitBranch !== 'residential' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSettingsModal(true);
                        announceIconBenefit('إعدادات ورقة الرسم (A4/A3) وجدول المعلومات والمراجعات');
                      }}
                      title="إعدادات ورقة الرسم وجدول المعلومات"
                      className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] text-slate-900 dark:text-white cursor-pointer"
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Unclipped Popovers anchored cleanly outside overflow-x-auto */}
                {showOpenPicker && (
                  <div className="absolute right-3 top-11 z-50 w-64 bg-white dark:bg-[#121215] border border-blue-300 dark:border-[#3b4759] rounded-2xl p-2.5 shadow-2xl space-y-2 animate-popover-in">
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
                      {openPickerExercises.map((ex) => (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => {
                            if (components.length > 0 || wires.length > 0) {
                              setShowOpenPicker(false);
                              setCircuitConfirmAction({ type: 'open_example', example: ex });
                            } else {
                              loadExercise(ex);
                            }
                          }}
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
                                setShowOpenPicker(false);
                                if (components.length > 0 || wires.length > 0) {
                                  setCircuitConfirmAction({ type: 'open_saved', project: p });
                                } else {
                                  handleStartLaunch({
                                    section: 'circuits',
                                    mode: 'saved',
                                    savedProject: p,
                                  });
                                }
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

                {(showOpenPicker || showExportMenu) && (
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => {
                      setShowOpenPicker(false);
                      setShowExportMenu(false);
                    }}
                  />
                )}

                {showExportMenu && (
                  <div className="absolute left-3 top-11 z-50 w-56 bg-white dark:bg-[#121215] border border-blue-300 dark:border-[#3b4759] rounded-2xl p-2 shadow-2xl space-y-1 animate-popover-in">
                    <button
                      type="button"
                      disabled={isExportingSheet}
                      onClick={() => handleExportCircuitPdfOrImage('share')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      <Share2 className="w-4 h-4 shrink-0" />
                      <span>مشاركة المخطط (PDF)</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExportingSheet}
                      onClick={() => handleExportCircuitPdfOrImage('pdf')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      <FileText className="w-4 h-4 shrink-0" />
                      <span>تنزيل PDF ({titleBlock.paperSize ?? 'A4'})</span>
                    </button>
                    <button
                      type="button"
                      disabled={isExportingSheet}
                      onClick={() => handleExportCircuitPdfOrImage('png')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      <ImageDown className="w-4 h-4 shrink-0" />
                      <span>تنزيل كصورة PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowExportMenu(false);
                        handleExportCircuitJson();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#191f27] border border-slate-200 dark:border-[#2c2c32] text-slate-900 dark:text-slate-100 text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>حفظ ملف مشروع JSON</span>
                    </button>
                  </div>
                )}
              </div>

          <div className="relative flex flex-1 min-h-0 overflow-hidden">
            {/* Slim Dropdown for Electrical Components anchored directly below the + button */}
            {showCircuitPalette && (
              <>
                <div
                  className="absolute inset-0 z-30 bg-slate-950/25 sm:bg-transparent print:hidden"
                  onClick={() => setShowCircuitPalette(false)}
                />
                <div
                  className="absolute top-1.5 right-2 w-56 sm:w-64 max-h-[calc(100%-12px)] sm:max-h-[76vh] h-[68vh] z-40 flex flex-col min-h-0 rounded-2xl border border-blue-300 dark:border-[#3b4759] shadow-2xl overflow-visible animate-popover-in print:hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ComponentPalette
                    viewMode={circuitViewMode}
                    onAddComponent={handleAddComponentFromPalette}
                    onClose={() => setShowCircuitPalette(false)}
                  />
                </div>
              </>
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
                onUpdateWire={handleUpdateWire}
                onUpdateComponent={handleUpdateComponent}
                onDeleteComponent={handleDeleteComponent}
                onDeleteMultipleComponents={handleDeleteMultipleComponents}
                onDuplicateComponent={handleDuplicateComponent}
                onDuplicateMultipleComponents={handleDuplicateMultipleComponents}
                onComponentInteractiveAction={handleComponentInteractiveAction}
                onOpenTitleBlockSettings={() => setShowSettingsModal(true)}
                onDismissOverlays={() => {
                  setShowOpenPicker(false);
                  setShowExportMenu(false);
                  setActiveFloatingTool(null);
                  setShowCircuitPalette(false);
                }}
                fitTrigger={circuitFitTrigger}
                viewportCenterRef={circuitViewportCenterRef}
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
      ) : activeSection === 'plc' ? (
        <PlcWorkspace
          isPlcRunning={isPlcRunning}
          onStopPlc={() => setIsPlcRunning(false)}
          externalSeed={plcSeed}
          courseLaunch={plcCourseLaunch}
          savedProjects={recentProjects}
          onDeleteSavedProject={handleDeleteSavedProjectWithUndo}
          onSelectSavedProject={(proj) =>
            handleStartLaunch({
              section: 'plc',
              mode: 'saved',
              savedProject: proj,
            })
          }
          onStartNewProject={() => {
            activeProjectIdRef.current = null;
            activeProjectNameRef.current = null;
            activeCustomerNameRef.current = null;
            setActiveWorkName('مشروع PLC جديد');
            baselineJsonRef.current = null;
            setHasUnsavedChanges(false);
          }}
          onStateSnapshot={(snap) => handleChildSnapshot('plc', snap)}
        />
      ) : activeSection === 'solar' ? (
        activeRole === 'homeowner' ? (
          <SimpleSolarCalculator />
        ) : (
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
        )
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
          onDeleteSavedProject={(proj) => {
            stageItemForTrash({
              originalId: proj.id,
              itemName: proj.nameAr,
              itemType: 'project',
              sourceSection: proj.section,
              locationLabel: proj.customerName || SECTION_NAMES_AR[proj.section],
              payload: proj,
            });
            setRecentProjects(deleteProjectFromStore(proj.id));
          }}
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
          }}
          onRequestSaveProject={handleOpenSaveModal}
        />
      ) : activeSection === 'ceiling' ? (
        <CeilingPlanWorkspace
          externalSeed={ceilingSeed}
          savedProjects={recentProjects}
          favoriteProjectIds={favoriteProjectIds}
          onScreenModeChange={setCeilingScreenMode}
          onToggleFavoriteProject={(id) => handleToggleFavoriteProject(id)}
          onDeleteSavedProject={handleDeleteSavedProjectWithUndo}
          onSelectSavedProject={(proj) =>
            handleStartLaunch({
              section: 'ceiling',
              mode: 'saved',
              savedProject: proj,
            })
          }
          onStartNewProject={() => {
            activeProjectIdRef.current = null;
            activeProjectNameRef.current = null;
            activeCustomerNameRef.current = null;
            setActiveWorkName('مخطط سقف جديد');
            baselineJsonRef.current = null;
            setHasUnsavedChanges(false);
          }}
          onSavePointsProjectDirectly={(transferred, customerName, title) => {
            const totalPts = transferred.reduce(
              (acc, item) => acc + item.quantity * item.selectedPointsPerUnit,
              0
            );
            const updated = saveProjectToStore({
              id: `proj_points_ceiling_${Date.now()}`,
              section: 'points',
              nameAr: title.trim() || `نقاط ${customerName || 'مخطط سقف'}`,
              customerName: customerName.trim() || undefined,
              updatedAt: Date.now(),
              summaryAr: `${totalPts} نقطة · ${transferred.length} بند (من مخطط السقف)`,
              payload: {
                entries: transferred,
                title: title.trim() || `نقاط ${customerName || 'مخطط سقف'}`,
                pointPrice: workshopSettings.defaultPointPrice,
              },
            });
            setRecentProjects(updated);
          }}
          onStateSnapshot={(snap) => handleChildSnapshot('ceiling', snap)}
          onSaveCurrentProject={() => performSaveCurrentSection()}
          onResetUnsavedBaseline={() => {
            baselineJsonRef.current = null;
            baselineSnapshotRef.current = null;
            setHasUnsavedChanges(false);
          }}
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
          authUserUid={authUser?.uid}
          electricianName={workshopSettings.ownerDisplayName || authUser?.displayName || undefined}
          electricianPhoto={workshopSettings.avatarDataUrl || authUser?.photoURL || undefined}
          electricianPhone={workshopSettings.ownerPhone || undefined}
          governorate={workshopSettings.governorate || 'بغداد'}
          onActiveClientChange={(key) => {
            activeClientKeyRef.current = key;
          }}
          onOpenProject={(proj) => {
            pushNavEntry({
              showStartScreen: false,
              bottomTab,
              section: 'clients',
              activeWorkName: SECTION_NAMES_AR.clients,
              clientKey: activeClientKeyRef.current,
            });
            handleStartLaunch({
              section: proj.section,
              mode: 'saved',
              savedProject: proj,
            });
          }}
          onOpenInventoryProject={(inventoryProjectId) => {
            pushNavEntry({
              showStartScreen: false,
              bottomTab,
              section: 'clients',
              activeWorkName: SECTION_NAMES_AR.clients,
              clientKey: activeClientKeyRef.current,
            });
            setInitialInventoryProjectId(inventoryProjectId);
            setActiveWorkName(SECTION_NAMES_AR.inventory);
            setActiveSection('inventory');
            setShowStartScreen(false);
          }}
          onFaultAdded={(fault) => {
            setCustomFaultsList((prev) => {
              const next = [fault, ...prev.filter((f) => f.id !== fault.id)];
              saveCustomFaults(next);
              return next;
            });
          }}
          onNoteAdded={(note) => {
            setNotesList((prev) => {
              const next = [note, ...prev.filter((n) => n.id !== note.id)];
              saveNotes(next);
              return next;
            });
          }}
          onEditNote={(note) => {
            setQuickNoteModal({ open: true, note, template: null });
          }}
          onDeleteProject={(id) => {
            const target = recentProjects.find((x) => x.id === id);
            if (target) handleDeleteSavedProjectWithUndo(target);
            else setRecentProjects(deleteProjectFromStore(id));
          }}
          onProjectsUpdated={() => setRecentProjects(loadSavedProjects())}
        />
      ) : activeSection === 'inventory' ? (
        <InventoryWorkspace
          savedProjects={recentProjects}
          favoriteProjectIds={favoriteProjectIds}
          onToggleFavoriteProject={(id) => handleToggleFavoriteProject(id)}
          reloadNonce={inventoryReloadNonce}
          initialProjectId={initialInventoryProjectId}
          onClearInitialProjectId={() => setInitialInventoryProjectId(null)}
          onReturnToCaller={() => {
            const caller = popNavEntry();
            if (caller?.section) {
              restoreNavEntry(caller, true);
            } else {
              requestNavigation({ type: 'home' }, true);
            }
          }}
        />
      ) : activeSection === 'notes' ? (
        <NotesWorkspace
          notes={notesList}
          savedProjects={recentProjects}
          onSaveNote={handleSaveNote}
          onDeleteNote={handleDeleteNoteSoft}
          onOpenQuickAdd={(template) =>
            setQuickNoteModal({ open: true, note: null, template: template ?? null })
          }
          onEditNote={(note) =>
            setQuickNoteModal({ open: true, note, template: null })
          }
          onConvertToFault={handleConvertNoteToFault}
        />
      ) : activeSection === 'faults' ? (
        <FaultsWorkspace
          customFaults={customFaultsList}
          usageMap={faultUsageMap}
          savedProjects={recentProjects}
          seedFromNote={faultSeedFromNote}
          onClearSeedFromNote={() => setFaultSeedFromNote(null)}
          onSaveCustomFault={handleSaveCustomFault}
          onDeleteCustomFault={handleDeleteCustomFaultSoft}
          onLogOccurrence={handleLogFaultOccurrence}
          onImportCustomFaults={handleImportCustomFaults}
          onSaveFaultToNotes={handleSaveNote}
          userRole={activeRole}
          userDisplayName={workshopSettings.ownerDisplayName || authUser?.displayName || undefined}
        />
      ) : activeSection === 'market' ? (
        <MarketWorkspace
          showManageShortcut={activeRole === 'company'}
          showBuyAdvisor={activeRole === 'homeowner'}
          onOpenCompanyManage={() => {
            setActiveWorkName(SECTION_NAMES_AR.company_inventory);
            setActiveSection('company_inventory');
          }}
        />
      ) : activeSection === 'electricians' ||
        (activeSection === 'orders_inbox' && activeRole === 'electrician') ? (
        <ElectriciansWorkspace
          authUser={authUser}
          userRole={activeRole}
          defaultDisplayName={workshopSettings.ownerDisplayName}
          defaultPhone={workshopSettings.ownerPhone}
          defaultGovernorate={workshopSettings.governorate || 'بغداد'}
          defaultPointPrice={workshopSettings.defaultPointPrice}
          defaultAvatarDataUrl={workshopSettings.avatarDataUrl || authUser?.photoURL || ''}
          defaultCoverDataUrl={workshopSettings.coverDataUrl || ''}
          initialSubTab={
            activeSection === 'orders_inbox' || electriciansStartRequests ? 'requests' : 'directory'
          }
          subscription={effectiveSubscription}
          onOpenSubscription={() => setShowSubscriptionModal(true)}
        />
      ) : activeSection === 'company_inventory' ||
        activeSection === 'market_manage' ||
        activeSection === 'orders_inbox' ? (
        <CompanyInventoryWorkspace
          initialTab={
            activeSection === 'market_manage'
              ? 'manage'
              : activeSection === 'orders_inbox'
              ? 'orders'
              : 'inventory'
          }
          authUser={authUser}
          companyName={workshopSettings.workshopName || workshopSettings.ownerDisplayName}
          defaultPhone={workshopSettings.ownerPhone}
          defaultGovernorate={workshopSettings.governorate || 'بغداد'}
          subscription={effectiveSubscription}
          onOpenSubscription={() => setShowSubscriptionModal(true)}
        />
      ) : activeSection === 'home_file' ? (
        <HomeFileWorkspace
          authUser={authUser}
          defaultName={workshopSettings.ownerDisplayName}
          defaultPhone={workshopSettings.ownerPhone}
          defaultGovernorate={workshopSettings.governorate || 'بغداد'}
        />
      ) : activeSection === 'cost_estimator' || activeSection === 'request_electrician' ? (
        <HomeownerToolsWorkspace
          mode={activeSection}
          authUser={authUser}
          defaultName={workshopSettings.ownerDisplayName}
          defaultPhone={workshopSettings.ownerPhone}
          defaultGovernorate={workshopSettings.governorate || 'بغداد'}
          defaultPointPrice={workshopSettings.defaultPointPrice}
        />
      ) : activeSection === 'admin' && isAdminUser ? (
        <AdminWorkspace />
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

      {/* Anchored Floating Popover for Diagnostics / Calculator / Safety (non-blocking for circuit view) */}
      {activeFloatingTool && activeSection === 'circuits' && (
        <div
          className={`fixed z-50 w-[min(92vw,360px)] max-h-[62dvh] flex flex-col bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl shadow-2xl overflow-hidden animate-popover-in print:hidden ${
            activeFloatingTool === 'diagnostics'
              ? 'top-[98px] left-3'
              : 'top-[98px] left-1/2 -translate-x-1/2'
          }`}
        >
          <div
            className={`flex items-center justify-between px-3.5 py-2 border-b border-blue-200/30 shrink-0 ${
              activeFloatingTool === 'diagnostics'
                ? 'bg-blue-600 text-white'
                : activeFloatingTool === 'calculator'
                ? 'bg-sky-600 text-white'
                : 'bg-rose-600 text-white'
            }`}
          >
            <span className="flex items-center gap-2 font-display text-xs sm:text-sm font-extrabold">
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
              <X className="w-3.5 h-3.5" />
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
      )}

      {/* Circuits Confirmation Modal for New / Open / Clear Wires / Clear All */}
      {circuitConfirmAction && activeSection === 'circuits' && (
        <div
          onClick={() => setCircuitConfirmAction(null)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 shadow-2xl space-y-3 animate-popover-in"
          >
            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              {circuitConfirmAction.type === 'new'
                ? 'تأكيد فتح صفحة جديدة'
                : circuitConfirmAction.type === 'clear_wires'
                ? 'تأكيد حذف جميع الأسلاك'
                : circuitConfirmAction.type === 'clear_all'
                ? 'تأكيد التصفير الكلي للوحة'
                : 'تأكيد فتح مشروع آخر'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {circuitConfirmAction.type === 'new'
                ? 'هل تريد مسح اللوحة الحالية والبدء بمخطط جديد؟ يمكنك التراجع خطوة بعد ذلك.'
                : circuitConfirmAction.type === 'clear_wires'
                ? 'سيتم فك جميع التوصيلات والأسلاك مع إبقاء العناصر في أماكنها. هل أنت متأكد؟'
                : circuitConfirmAction.type === 'clear_all'
                ? 'سيتم حذف جميع القطع والأسلاك والملاحظات من اللوحة الحالية. هل أنت متأكد؟'
                : 'سيتم استبدال المخطط الحالي بالمشروع المختار. هل تريد المتابعة؟'}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const act = circuitConfirmAction;
                  setCircuitConfirmAction(null);
                  if (act.type === 'new') {
                    handleClearCanvas();
                    announceIconBenefit('تم فتح صفحة جديدة');
                  } else if (act.type === 'clear_wires') {
                    handleClearWiresOnly();
                  } else if (act.type === 'clear_all') {
                    handleClearCanvas();
                    announceIconBenefit('تم تصفير اللوحة');
                  } else if (act.type === 'open_example') {
                    loadExercise(act.example);
                  } else if (act.type === 'open_saved') {
                    handleStartLaunch({
                      section: 'circuits',
                      mode: 'saved',
                      savedProject: act.project,
                    });
                  }
                }}
                className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold cursor-pointer"
              >
                نعم، تأكيد
              </button>
              <button
                type="button"
                onClick={() => setCircuitConfirmAction(null)}
                className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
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
            className="w-full max-w-lg max-h-[88dvh] flex flex-col bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-blue-100 dark:border-[#26262b] shrink-0">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                ورقة الرسم الهندسي وجدول المعلومات
              </h3>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="p-1 rounded-lg bg-slate-100 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-200 cursor-pointer"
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
                            : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-800 dark:text-slate-200'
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-300 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech font-bold"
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech font-bold"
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech font-bold"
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech font-bold"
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech font-bold"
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
                    className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech font-bold"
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
                  className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
                />
              </div>

              {/* Optional Revision Table Toggle & Rows */}
              <div className="pt-2 border-t border-blue-100 dark:border-[#26262b] space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5 font-extrabold text-slate-800 dark:text-slate-200">
                    <ToggleSwitch
                      checked={Boolean(titleBlock.showRevisionTable)}
                      ariaLabel="إظهار أو إخفاء جدول المراجعات"
                      onChange={(next) =>
                        setTitleBlock((tb) => ({ ...tb, showRevisionTable: next }))
                      }
                    />
                    <span>إظهار جدول المراجعات (Revisions) فوق جدول المعلومات</span>
                  </div>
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
                          className="col-span-2 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech font-bold"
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
                          className="col-span-6 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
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
                          className="col-span-3 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-bold"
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

            <div className="p-3 border-t border-blue-100 dark:border-[#26262b] shrink-0">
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
            className="w-full max-w-xs bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                حفظ ({SECTION_NAMES_AR[activeSection]})
              </h3>
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="p-1 rounded-lg bg-slate-100 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-200 cursor-pointer"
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
                className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                  className="mt-2 w-full px-3 py-2 rounded-xl border border-blue-300 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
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
                        : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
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
                        : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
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
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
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
            pushActivatedHistoryRef.current(activeSection);
          }}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                تغييرات غير محفوظة
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                لديك تعديلات غير محفوظة في ({SECTION_NAMES_AR[activeSection]}). ماذا تريد أن تفعل؟
              </p>
            </div>

            <div className="space-y-1.5">
              <button
                type="button"
                onClick={handleExitSaveAndContinue}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>حفظ</span>
              </button>

              <button
                type="button"
                onClick={handleExitDiscardChanges}
                className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-red-600/90 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPendingNavigation(null);
                  pushActivatedHistoryRef.current(activeSection);
                }}
                className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-[#0c0c0f] hover:bg-slate-200 dark:hover:bg-[#2a3340] text-slate-800 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
              >
                بقاء
              </button>
            </div>
            </div>
          </div>
        )}
        </div>
      )}

      {/* Persistent Global Bottom Task Bar (الرئيسية · السوق · الكهربائيين · حسابي) */}
      <BottomTaskBar
        activeTab={bottomTab}
        isInWorkspace={isCanvasWorkspace}
        workspaceKey={`${activeSection}_${showStartScreen ? 'home' : 'ws'}_${activeCircuitBranch ?? ''}`}
        isAtStartScreen={showStartScreen}
        isCircuitsHubOpen={showStartScreen && (showCircuitsHub || showPlcHub || showSolarHub)}
        isMathCalcOpen={!showStartScreen && activeSection === 'math_calc'}
        activeSection={activeSection}
        onSelectTab={handleSelectBottomTab}
        onOpenMathCalc={handleOpenMathCalcSection}
      />

      {/* Global Undo Toast for Swiped / Deleted Saved Projects */}
      {deletedProjectUndo && (
        <div className="fixed bottom-[132px] left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-2xl border border-slate-700 animate-popover-in print:hidden">
          <span className="text-xs font-bold truncate max-w-[200px]">
            تم نقل «{deletedProjectUndo.project.nameAr}» للمحذوفات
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
      {/* Icon-Only Quick Speed-Dial Floating Button — shown ONLY on the main home screen */}
      {showStartScreen &&
        !showCircuitsHub &&
        !showPlcHub &&
        !showSolarHub &&
        bottomTab === 'home' &&
        workshopSettings.showQuickFab !== false && (
          <QuickFabMenu onTriggerAction={handleQuickFabAction} />
        )}

      {/* Quick Note Capture / Edit Modal */}
      {quickNoteModal.open && (
        <QuickNoteModal
          initialNote={quickNoteModal.note}
          initialTemplate={quickNoteModal.template}
          savedProjects={recentProjects}
          onSaveNote={handleSaveNote}
          onClose={() => setQuickNoteModal({ open: false, note: null, template: null })}
        />
      )}

      {/* In-App Note Reminder Alert Banner */}
      {activeReminderNote && (
        <div className="fixed top-3 inset-x-3 z-50 mx-auto max-w-md bg-amber-500 text-slate-950 rounded-2xl shadow-2xl border border-amber-300 p-3 flex items-center justify-between gap-2.5 animate-popover-in print:hidden">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold">تذكير ملاحظة</div>
              <div className="text-xs font-bold truncate">
                {activeReminderNote.title || activeReminderNote.text || 'ملاحظة ميدانية'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveWorkName(SECTION_NAMES_AR.notes);
                setActiveSection('notes');
                setShowStartScreen(false);
                setActiveReminderNote(null);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-950 text-white text-[11px] font-extrabold cursor-pointer"
            >
              فتح
            </button>
            <button
              type="button"
              onClick={() => setActiveReminderNote(null)}
              className="p-1 rounded-lg bg-slate-950/15 hover:bg-slate-950/25 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Global Undo Toast for Soft-Deleted Notes / Custom Faults */}
      {phase1Undo && (
        <div className="fixed bottom-[132px] left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-2xl border border-slate-700 animate-popover-in print:hidden">
          <span className="text-xs font-bold truncate max-w-[200px]">
            تم حذف «{phase1Undo.label}»
          </span>
          <button
            type="button"
            onClick={handleUndoPhase1Delete}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer shrink-0"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>تراجع</span>
          </button>
          <button
            type="button"
            onClick={() => setPhase1Undo(null)}
            className="p-0.5 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Phase 2: Global Recycle Bin Modal */}
      {recycleBinModal.open && (
        <RecycleBinModal
          initialFilter={recycleBinModal.filter}
          savedProjects={recentProjects}
          onRestoreEntry={handleRestoreTrashEntry}
          onClose={() => setRecycleBinModal((s) => ({ ...s, open: false }))}
        />
      )}

      {/* In-App Update Notification Banner */}
      <PWAUpdateBanner />

      {/* Export Loading / Toast / Quick Share Overlay */}
      <ExportFeedbackOverlay />

      {/* Post-Sign-In One-Time Role / Owner Switch Role Modal */}
      {showRoleModal && authUser && (
        <RoleSelectModal
          currentRole={workshopSettings.role}
          allowClose={Boolean(workshopSettings.role) || isFreeOwner}
          isPrivilegedOwner={isFreeOwner}
          onSelectRole={handleSelectRole}
          onClose={() => setShowRoleModal(false)}
        />
      )}

      {/* Account Role Switch & Permanent Deletion Confirmation Modal */}
      {showSwitchRoleDeleteModal && authUser && (
        <SwitchRoleDeleteModal
          authUser={authUser}
          currentRole={activeRole}
          onDeleted={(targetRole) => {
            setShowSwitchRoleDeleteModal(false);
            verifiedCloudSyncUidRef.current = null;
            const cleanSettings = wipeAllAccountLocalData();
            setWorkshopSettings(cleanSettings);
            setRecentProjects(loadSavedProjects());
            setFavoriteSections(loadFavoriteSections());
            setFavoriteProjectIds(loadFavoriteProjectIds());
            setAuthUser(null);
            setEmailVerified(false);
            setSubscriptionRecord(null);
            setShowRoleModal(false);
            setShowStartScreen(true);
            setAccountDeletedBanner(
              `تم حذف حسابك السابق وصورة الغلاف وجميع بياناته نهائياً. يمكنك الآن التسجيل من جديد واختيار «${USER_ROLE_LABELS_AR[targetRole]}».`
            );
            window.setTimeout(() => setAccountDeletedBanner(null), 9000);
          }}
          onClose={() => setShowSwitchRoleDeleteModal(false)}
        />
      )}

      {showPushPromptModal && authUser && (
        <PushPermissionModal
          onAccept={async () => {
            markPushPromptSeenForUser(authUser.uid);
            const res = await enableAndRegisterPushForUser(authUser.uid, {
              requestPermission: true,
            });
            if (res.ok) {
              const updated = { ...loadWorkshopSettings(), notificationsEnabled: true };
              saveWorkshopSettings(updated);
              setWorkshopSettings(updated);
            }
            return { ok: res.ok, message: res.message };
          }}
          onLater={() => {
            markPushPromptSeenForUser(authUser.uid);
            setShowPushPromptModal(false);
          }}
        />
      )}

      {accountDeletedBanner && (
        <div
          dir="rtl"
          className="fixed top-4 inset-x-4 z-[96] max-w-md mx-auto rounded-2xl bg-emerald-600 text-white px-4 py-3 shadow-2xl border border-emerald-400/50 text-xs font-extrabold flex items-center justify-between gap-2"
        >
          <span className="leading-relaxed">{accountDeletedBanner}</span>
          <button
            type="button"
            onClick={() => setAccountDeletedBanner(null)}
            className="shrink-0 text-white/80 hover:text-white cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Server-Verified Subscription Modal */}
      {showSubscriptionModal && (
        <SubscriptionModal
          authUser={authUser}
          userRole={activeRole}
          subscription={effectiveSubscription}
          onSubscriptionUpdated={(rec) => setSubscriptionRecord(rec)}
          onSignInGoogle={handleSignInGoogle}
          onClose={() => setShowSubscriptionModal(false)}
        />
      )}

      {/* Account Auth & Cloud Backup Modal (also shown on first launch when signed out) */}
      {(showAccountModal || (authReady && !authUser && !guestMode && !firstLaunchPromptDone)) && (
        <AccountAuthModal
          authUser={authUser}
          emailVerified={emailVerified}
          isSubscribed={isSubscriptionValid(effectiveSubscription)}
          isFirstLaunch={!authUser && !firstLaunchPromptDone}
          initialVerificationError={initialVerificationError}
          onClearInitialVerificationError={() => setInitialVerificationError(null)}
          onContinueAsGuest={() => {
            setGuestMode(true);
            setFirstLaunchPromptDone(true);
            setShowAccountModal(false);
            try {
              localStorage.setItem('kahrabji_guest_mode_v1', '1');
              localStorage.setItem('kahrabji_first_launch_auth_seen_v1', '1');
            } catch {
              // ignore
            }
          }}
          onVerificationChanged={(user, verified) => {
            setAuthUser(user);
            setEmailVerified(verified);
            if (user) {
              setGuestMode(false);
              setFirstLaunchPromptDone(true);
              try {
                localStorage.removeItem('kahrabji_guest_mode_v1');
                localStorage.setItem('kahrabji_first_launch_auth_seen_v1', '1');
              } catch {
                // ignore
              }
            } else {
              verifiedCloudSyncUidRef.current = null;
              setSubscriptionRecord(null);
            }
          }}
          onBackupRestored={() => {
            setRecentProjects(loadSavedProjects());
            setFavoriteSections(loadFavoriteSections());
            setFavoriteProjectIds(loadFavoriteProjectIds());
          }}
          onClose={() => {
            setShowAccountModal(false);
            if (!authUser && !firstLaunchPromptDone) {
              setGuestMode(true);
              setFirstLaunchPromptDone(true);
              try {
                localStorage.setItem('kahrabji_guest_mode_v1', '1');
                localStorage.setItem('kahrabji_first_launch_auth_seen_v1', '1');
              } catch {
                // ignore
              }
            }
          }}
        />
      )}

      {liveNotifBanner && (
        <button
          type="button"
          dir="rtl"
          onClick={() => {
            const target = liveNotifBanner.target;
            setLiveNotifBanner(null);
            setElectriciansStartRequests(target === 'electricians');
            setActiveWorkName(SECTION_NAMES_AR[target]);
            setActiveSection(target);
            setShowStartScreen(false);
          }}
          className="fixed top-4 left-3 right-3 z-[235] max-w-md mx-auto rounded-2xl bg-amber-500 text-slate-950 shadow-2xl border border-amber-300 px-3.5 py-3 flex items-start gap-2.5 text-right cursor-pointer"
        >
          <Bell className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-extrabold">{liveNotifBanner.title}</div>
            <div className="text-[11px] font-bold opacity-90 truncate">{liveNotifBanner.body}</div>
          </div>
          <span className="text-[10px] font-extrabold bg-slate-950 text-white px-2 py-1 rounded-lg shrink-0">
            فتح
          </span>
        </button>
      )}

      {authError && (
        <div
          dir="rtl"
          className="fixed top-4 left-3 right-3 z-[230] max-w-md mx-auto rounded-2xl bg-rose-600 text-white shadow-2xl border border-rose-400/50 px-3.5 py-3 flex items-start gap-2.5 text-xs font-bold leading-relaxed"
        >
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
          <span className="flex-1">{authError}</span>
          <button
            type="button"
            aria-label="إغلاق"
            onClick={() => setAuthError(null)}
            className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Home-only Exit Confirmation Modal (icon-only Check / X) */}
      {showExitConfirm && (
        <div
          className="fixed inset-0 z-[220] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setShowExitConfirm(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-5 text-center space-y-4 shadow-2xl"
          >
            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              تأكيد الخروج من التطبيق؟
            </h3>
            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                aria-label="تأكيد الخروج"
                title="تأكيد الخروج"
                onClick={() => {
                  setShowExitConfirm(false);
                  try {
                    const cap = (
                      window as unknown as {
                        Capacitor?: {
                          Plugins?: {
                            NativeBackButton?: { exitApp?: () => Promise<void> | void };
                            App?: { exitApp?: () => void };
                          };
                        };
                      }
                    ).Capacitor;
                    if (cap?.Plugins?.NativeBackButton?.exitApp) {
                      void cap.Plugins.NativeBackButton.exitApp();
                    } else if (cap?.Plugins?.App?.exitApp) {
                      cap.Plugins.App.exitApp();
                    } else {
                      allowBrowserExitRef.current = true;
                      const steps = Math.max(
                        1,
                        Math.min(pushedGuardCountRef.current + 1, Math.max(1, window.history.length - 1))
                      );
                      window.history.go(-steps);
                    }
                  } catch {
                    // ignore
                  }
                }}
                className="min-w-[52px] min-h-[52px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                <Check className="w-6 h-6" />
              </button>
              <button
                type="button"
                aria-label="إلغاء والبقاء بالتطبيق"
                title="إلغاء"
                onClick={() => setShowExitConfirm(false)}
                className="min-w-[52px] min-h-[52px] rounded-2xl bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-md cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Homeowner-only Emergency Button visible in main interface */}
      {activeRole === 'homeowner' && (
        <HomeownerEmergencyButton
          authUser={authUser}
          defaultName={workshopSettings.ownerDisplayName}
          defaultPhone={workshopSettings.ownerPhone}
          defaultGovernorate={workshopSettings.governorate || 'بغداد'}
        />
      )}
    </>
  );
}
