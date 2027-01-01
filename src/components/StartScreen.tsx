import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bell,
  Bookmark,
  Calculator,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  Download,
  FilePlus2,
  FolderOpen,
  Gauge,
  GraduationCap,
  Grid,
  Home,
  ImagePlus,
  LayoutGrid,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MessageCircle,
  Moon,
  Move,
  Package,
  Phone,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  StickyNote,
  Sun,
  Trash2,
  Trophy,
  Upload,
  User as UserIcon,
  Users,
  Wallet,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  NativeGoogleAuthConfigError,
  signInWithGoogleViaBrowser,
} from '../firebase';
import { submitSupportMessage } from '../services/firestoreMarketplace';
import { EXERCISES } from '../data/exercises';
import { LearnElectricityView, LearnViewMode } from './LearnElectricityView';
import { ToggleSwitch } from './ToggleSwitch';
import { PLC_EXERCISES } from '../data/plcExercises';
import { PLC_GUIDED_STAGES } from '../data/plcGuidedStages';
import {
  CLASSIC_CONTROL_PRESET_CATEGORIES,
  CLASSIC_CONTROL_PRESETS,
} from '../classicControl/presets';
import { CCPresetCategory } from '../classicControl/types';
import { SOLAR_BUILDER_EXAMPLES } from '../data/solarPresets';
import {
  AppSectionId,
  loadClientProfiles,
  SavedProjectMeta,
  SECTION_NAMES_AR,
} from '../utils/projectStore';
import {
  exportAllWorkshopBackup,
  FontSizeScale,
  importAllWorkshopBackup,
  loadWorkshopSettings,
  WorkshopSettings,
} from '../utils/workshopSettings';
import {
  loadTrashRetentionDays,
  saveTrashRetentionDays,
  TrashRetentionDays,
} from '../utils/trashStaging';
import {
  APP_LOGO_PATH,
  APP_NAME,
  APP_TAGLINE_AR,
  CONTACT_PHONE,
  DEVELOPER_NAME,
  ENABLE_SUBSCRIBER_HEADER_BRANDING,
} from '../config/branding';
import { restoreCloudBackup, saveCloudBackupNow } from '../services/cloudBackupService';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { IconActionButton } from './IconActionButton';
import type { BottomNavTab } from './BottomTaskBar';
import { SwipeableSavedProjectCard } from './SwipeableSavedProjectCard';
import { PWAInstallBanner, PWAStatusSettingsCard } from '../utils/pwaManager';
import { isAlwaysFreeOwnerEmail, USER_ROLE_LABELS_AR, UserRole } from '../types/roles';
import { CoverMenuButton } from './CoverMenuButton';
import { ImageCropModal } from './ImageCropModal';
import {
  Building2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Inbox,
  Info,
  Shield,
  Store,
  Type as TypeIcon,
} from 'lucide-react';

export type { BottomNavTab };

const SECTION_ORDER_STORAGE_KEY = 'electrician_section_order_v1';

export type CircuitBranchId = 'residential' | 'industrial';

export interface StartLaunchAction {
  section: AppSectionId;
  mode: 'new' | 'example' | 'saved' | 'plc_course' | 'solar_calc' | 'phase_balancer' | 'resume';
  exampleId?: string;
  plcStageId?: string;
  circuitCategory?: 'residential' | 'industrial';
  savedProject?: SavedProjectMeta;
}

interface StartScreenProps {
  activeTab: BottomNavTab;
  onChangeTab: (tab: BottomNavTab) => void;
  showCircuitsHub: boolean;
  onSetShowCircuitsHub: (open: boolean) => void;
  showPlcHub: boolean;
  onSetShowPlcHub: (open: boolean) => void;
  showSolarHub: boolean;
  onSetShowSolarHub: (open: boolean) => void;
  homeResetNonce?: number;
  initialCircuitBranch?: CircuitBranchId;
  onChangeCircuitBranch?: (branch: CircuitBranchId) => void;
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
  emailVerified?: boolean;
  authReady: boolean;
  onOpenAccountModal?: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveOwnerCloudProfile: (settings: WorkshopSettings) => Promise<void>;
  settings: WorkshopSettings;
  onUpdateSettings: (next: WorkshopSettings) => void;
  onBackupRestored?: () => void;
  trashTotalCount?: number;
  trashExpiringCount?: number;
  onOpenRecycleBin?: () => void;
  userRole?: UserRole;
  isGuest?: boolean;
  isAdmin?: boolean;
  isSubscribed?: boolean;
  onOpenRoleSelect?: () => void;
  onOpenSwitchRoleDelete?: () => void;
  onOpenSubscription?: () => void;
  onOpenAdmin?: () => void;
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
  'market',
  'company_inventory',
  'market_manage',
  'orders_inbox',
  'cost_estimator',
  'request_electrician',
  'home_file',
];

const ROLE_ALLOWED_SECTIONS: Record<UserRole, AppSectionId[]> = {
  electrician: [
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
    'market',
  ],
  company: [
    'company_inventory',
    'market_manage',
    'orders_inbox',
    'market',
    'circuits',
    'plc',
    'solar',
    'faults',
    'notes',
  ],
  homeowner: [
    'home_file',
    'cost_estimator',
    'request_electrician',
    'solar',
    'market',
    'circuits',
    'plc',
    'faults',
    'notes',
  ],
};

// Sections common to all three roles (electrician, company, homeowner) for guest mode
const SHARED_GUEST_SECTIONS: AppSectionId[] = [
  'circuits',
  'plc',
  'solar',
  'faults',
  'notes',
  'market',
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
    titleAr: 'تعلم الكهرباء',
    subtitleAr: 'منزلية · Classic Control',
    hasExamples: true,
    iconHaloLight: 'bg-orange-50/90 shadow-[0_6px_18px_rgba(249,115,22,0.16)]',
    iconHaloDark: 'bg-orange-500/12 shadow-[0_6px_18px_rgba(249,115,22,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-[0_4px_12px_rgba(234,88,12,0.35)]',
    accentBtnClass: 'bg-gradient-to-l from-orange-600 via-orange-500 to-amber-500 hover:brightness-105',
    icon: <Zap className="w-5 h-5" />,
  },
  {
    id: 'plc',
    titleAr: 'التحكم PLC',
    subtitleAr: 'سلم لادر ودورة تعليمية',
    hasExamples: true,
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
    titleAr: 'مساعد الكهربائي',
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
    titleAr: 'جرد المواد',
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
  {
    id: 'math_calc',
    titleAr: 'الآلة الحاسبة',
    subtitleAr: 'حسابات سريعة · نسب · تحويل',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-emerald-50/90 shadow-[0_6px_18px_rgba(16,185,129,0.16)]',
    iconHaloDark: 'bg-emerald-500/12 shadow-[0_6px_18px_rgba(16,185,129,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-[0_4px_12px_rgba(13,148,136,0.35)]',
    accentBtnClass: 'bg-emerald-600 hover:bg-emerald-500',
    icon: <Calculator className="w-5 h-5" />,
  },
  {
    id: 'market',
    titleAr: 'السوق',
    subtitleAr: 'أسعار المواد · شركات العراق',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-emerald-50/90 shadow-[0_6px_18px_rgba(16,185,129,0.16)]',
    iconHaloDark: 'bg-emerald-500/12 shadow-[0_6px_18px_rgba(16,185,129,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-emerald-500 to-green-600 text-white shadow-[0_4px_12px_rgba(5,150,105,0.35)]',
    accentBtnClass: 'bg-emerald-600 hover:bg-emerald-500',
    icon: <Store className="w-5 h-5" />,
  },
  {
    id: 'company_inventory',
    titleAr: 'جرد الشركة',
    subtitleAr: 'مواد · صور · نشر بضغطة',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-teal-50/90 shadow-[0_6px_18px_rgba(20,184,166,0.16)]',
    iconHaloDark: 'bg-teal-500/12 shadow-[0_6px_18px_rgba(20,184,166,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-[0_4px_12px_rgba(13,148,136,0.35)]',
    accentBtnClass: 'bg-teal-600 hover:bg-teal-500',
    icon: <Building2 className="w-5 h-5" />,
  },
  {
    id: 'market_manage',
    titleAr: 'إدارة منشورات السوق',
    subtitleAr: 'تعديل · إخفاء · تجديد',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-sky-50/90 shadow-[0_6px_18px_rgba(14,165,233,0.16)]',
    iconHaloDark: 'bg-sky-500/12 shadow-[0_6px_18px_rgba(14,165,233,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-[0_4px_12px_rgba(2,132,199,0.35)]',
    accentBtnClass: 'bg-sky-600 hover:bg-sky-500',
    icon: <Package className="w-5 h-5" />,
  },
  {
    id: 'orders_inbox',
    titleAr: 'الطلبات الواردة',
    subtitleAr: 'رسائل وطلبات الزبائن',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-indigo-50/90 shadow-[0_6px_18px_rgba(99,102,241,0.16)]',
    iconHaloDark: 'bg-indigo-500/12 shadow-[0_6px_18px_rgba(99,102,241,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-[0_4px_12px_rgba(79,70,229,0.35)]',
    accentBtnClass: 'bg-indigo-600 hover:bg-indigo-500',
    icon: <Inbox className="w-5 h-5" />,
  },
  {
    id: 'cost_estimator',
    titleAr: 'تقدير تكلفة الكهربائيات',
    subtitleAr: 'حساب تقريبي للمساحة والنقاط',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-indigo-50/90 shadow-[0_6px_18px_rgba(99,102,241,0.16)]',
    iconHaloDark: 'bg-indigo-500/12 shadow-[0_6px_18px_rgba(99,102,241,0.12)]',
    iconBadgeClass: 'bg-gradient-to-br from-indigo-500 to-blue-600 text-white shadow-[0_4px_12px_rgba(79,70,229,0.35)]',
    accentBtnClass: 'bg-indigo-600 hover:bg-indigo-500',
    icon: <Calculator className="w-5 h-5" />,
  },
  {
    id: 'request_electrician',
    titleAr: 'طلب كهربائي',
    subtitleAr: 'تواصل سريع مع فني بمنطقتك',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-amber-50/90 shadow-[0_6px_18px_rgba(245,158,11,0.18)]',
    iconHaloDark: 'bg-amber-500/12 shadow-[0_6px_18px_rgba(245,158,11,0.14)]',
    iconBadgeClass: 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-[0_4px_12px_rgba(217,119,6,0.35)]',
    accentBtnClass: 'bg-amber-600 hover:bg-amber-500',
    icon: <Wrench className="w-5 h-5" />,
  },
  {
    id: 'home_file',
    titleAr: 'ملف بيتي',
    subtitleAr: 'الكهربائيون والمخططات والضمانات',
    hasExamples: false,
    directLaunch: true,
    iconHaloLight: 'bg-teal-50/90 shadow-[0_6px_18px_rgba(20,184,166,0.18)]',
    iconHaloDark: 'bg-teal-500/12 shadow-[0_6px_18px_rgba(20,184,166,0.14)]',
    iconBadgeClass: 'bg-gradient-to-br from-teal-500 to-emerald-600 text-white shadow-[0_4px_12px_rgba(13,148,136,0.35)]',
    accentBtnClass: 'bg-teal-600 hover:bg-teal-500',
    icon: <Home className="w-5 h-5" />,
  },
];

export const StartScreen: React.FC<StartScreenProps> = ({
  activeTab,
  onChangeTab,
  showCircuitsHub,
  onSetShowCircuitsHub,
  showPlcHub,
  onSetShowPlcHub,
  showSolarHub,
  onSetShowSolarHub,
  homeResetNonce = 0,
  initialCircuitBranch = 'residential',
  onChangeCircuitBranch,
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
  emailVerified = false,
  authReady,
  onOpenAccountModal,
  onSignInGoogle,
  onSignOut,
  onSaveOwnerCloudProfile,
  settings,
  onUpdateSettings,
  onBackupRestored,
  trashTotalCount = 0,
  trashExpiringCount = 0,
  onOpenRecycleBin,
  userRole = 'electrician',
  isGuest = false,
  isAdmin = false,
  isSubscribed = false,
  onOpenRoleSelect,
  onOpenSwitchRoleDelete,
  onOpenSubscription,
  onOpenAdmin,
}) => {
  const subscriberName = (
    settings.ownerDisplayName?.trim() ||
    authUser?.displayName?.trim() ||
    ''
  );
  const subscriberAvatar = settings.avatarDataUrl || authUser?.photoURL || '';
  const showSubscriberHeader =
    ENABLE_SUBSCRIBER_HEADER_BRANDING &&
    Boolean(isSubscribed) &&
    Boolean(subscriberName || subscriberAvatar);

  const [activeBranch, setActiveBranchState] = useState<CircuitBranchId>(initialCircuitBranch);
  const setActiveBranch = (b: CircuitBranchId) => {
    setActiveBranchState(b);
    onChangeCircuitBranch?.(b);
  };
  useEffect(() => {
    setActiveBranchState(initialCircuitBranch);
  }, [initialCircuitBranch]);
  const [industrialBatch, setIndustrialBatch] = useState<'all' | CCPresetCategory>('all');
  const [activePlcBranch, setActivePlcBranch] = useState<'examples' | 'course'>('examples');
  const [activeSolarBranch, setActiveSolarBranch] = useState<'builder' | 'calc'>('builder');
  const [learnMode, setLearnMode] = useState<LearnViewMode | null>(null);
  const [showChallengeHub, setShowChallengeHub] = useState(false);
  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const showcaseTouchXRef = useRef<number | null>(null);
  const isAnyHubOpen = showCircuitsHub || showPlcHub || showSolarHub || showChallengeHub;

  const showcaseSlides = useMemo(
    () => [
      {
        id: 'challenge',
        titleAr: 'تحدي الأسطى التفاعلي',
        badgeAr: '40 سؤالاً',
        subtitleAr: '5 جزر تفاعلية · نجوم وسلاسل · جوائز اشتراك مجانية',
        gradientClass: 'from-[#0e1f33] via-[#12334d] to-[#1e1b3a] border-amber-400/55',
        iconBgClass: 'from-amber-300 via-amber-400 to-orange-500 text-slate-950 shadow-amber-500/30',
        badgeClass: 'bg-amber-400/25 border-amber-300/50 text-amber-200',
        glow1: 'bg-cyan-400/25',
        glow2: 'bg-amber-400/25',
        icon: <Trophy className="w-6 h-6" />,
        action: () => setShowChallengeHub(true),
      },
      {
        id: 'market',
        titleAr: 'السوق الإلكتروني',
        badgeAr: 'أسعار المواد',
        subtitleAr: 'مواد كهربائية · عروض · شركات العراق',
        gradientClass: 'from-[#0b2a2d] via-[#0e4042] to-[#11314b] border-emerald-400/50',
        iconBgClass: 'from-emerald-300 via-emerald-400 to-teal-500 text-slate-950 shadow-emerald-500/30',
        badgeClass: 'bg-emerald-400/20 border-emerald-300/45 text-emerald-200',
        glow1: 'bg-emerald-400/25',
        glow2: 'bg-cyan-400/25',
        icon: <Store className="w-6 h-6" />,
        action: () => onLaunch({ section: 'market', mode: 'resume' }),
      },
      {
        id: 'faults',
        titleAr: 'الأعطال الكهربائية',
        badgeAr: '26 عطل',
        subtitleAr: 'تشخيص ذكي · خطوات الفحص · حلول عملية',
        gradientClass: 'from-[#2a121b] via-[#471923] to-[#2e1b33] border-rose-400/50',
        iconBgClass: 'from-rose-300 via-orange-400 to-red-500 text-slate-950 shadow-rose-500/30',
        badgeClass: 'bg-rose-400/20 border-rose-300/45 text-rose-200',
        glow1: 'bg-rose-400/25',
        glow2: 'bg-orange-400/25',
        icon: <Wrench className="w-6 h-6" />,
        action: () => onLaunch({ section: 'faults', mode: 'resume' }),
      },
      {
        id: 'phase_balancer',
        titleAr: 'موازنة الأحمال',
        badgeAr: '3 فاز',
        subtitleAr: 'توزيع متوازن للأحمال على R / S / T بدقة',
        gradientClass: 'from-[#0d2238] via-[#13385b] to-[#192847] border-sky-400/50',
        iconBgClass: 'from-sky-300 via-cyan-400 to-blue-500 text-slate-950 shadow-sky-500/30',
        badgeClass: 'bg-sky-400/20 border-sky-300/45 text-sky-200',
        glow1: 'bg-sky-400/25',
        glow2: 'bg-indigo-400/25',
        icon: <Activity className="w-6 h-6" />,
        action: () => onLaunch({ section: 'calculator', mode: 'phase_balancer' }),
      },
      {
        id: 'solar_calc',
        titleAr: 'حاسبة الأحمال الشمسية',
        badgeAr: 'طاقة شمسية',
        subtitleAr: 'احسب الألواح والبطاريات والإنفرتر بدقة',
        gradientClass: 'from-[#2e220b] via-[#4b3310] to-[#1f293a] border-amber-400/50',
        iconBgClass: 'from-amber-300 via-yellow-400 to-orange-500 text-slate-950 shadow-amber-500/30',
        badgeClass: 'bg-amber-400/20 border-amber-300/45 text-amber-200',
        glow1: 'bg-amber-400/25',
        glow2: 'bg-orange-400/25',
        icon: <Sun className="w-6 h-6" />,
        action: () => onLaunch({ section: 'solar', mode: 'solar_calc' }),
      },
      {
        id: 'plc_course',
        titleAr: 'دورة الـ PLC التعليمية',
        badgeAr: `${PLC_GUIDED_STAGES.length} مراحل`,
        subtitleAr: 'تدرّب على اللادر خطوة بخطوة مع أمثلة عملية',
        gradientClass: 'from-[#0d2824] via-[#12423d] to-[#182940] border-teal-400/50',
        iconBgClass: 'from-teal-300 via-emerald-400 to-cyan-500 text-slate-950 shadow-teal-500/30',
        badgeClass: 'bg-teal-400/20 border-teal-300/45 text-teal-200',
        glow1: 'bg-teal-400/25',
        glow2: 'bg-emerald-400/25',
        icon: <GraduationCap className="w-6 h-6" />,
        action: () => onLaunch({ section: 'plc', mode: 'plc_course' }),
      },
    ],
    [onLaunch]
  );

  useEffect(() => {
    if (isAnyHubOpen || activeTab !== 'home') return;
    const timer = window.setInterval(() => {
      setShowcaseIndex((prev) => (prev + 1) % showcaseSlides.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [isAnyHubOpen, activeTab, showcaseSlides.length]);

  useEffect(() => {
    if (!showCircuitsHub) setLearnMode(null);
  }, [showCircuitsHub]);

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
  const [cloudBusy, setCloudBusy] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [settingsMsgIsError, setSettingsMsgIsError] = useState(false);
  const [sendingTestPush, setSendingTestPush] = useState(false);
  const [pushToggleBusy, setPushToggleBusy] = useState(false);
  const [pendingSha1Config, setPendingSha1Config] = useState<{
    sha1: string;
    packageName: string;
  } | null>(null);
  const [settingsSubPage, setSettingsSubPage] = useState<
    null | 'account_settings' | 'general_settings' | 'backup_restore' | 'contact_us' | 'about'
  >(null);
  const [contactSubject, setContactSubject] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactBusy, setContactBusy] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{ text: string; isError: boolean } | null>(null);
  const [trashRetentionDays, setTrashRetentionDays] = useState<TrashRetentionDays>(() =>
    loadTrashRetentionDays()
  );
  const backupInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (activeTab !== 'settings' && activeTab !== 'account') {
      setSettingsSubPage(null);
    }
  }, [activeTab]);

  useEffect(() => {
    if (homeResetNonce > 0) {
      setShowChallengeHub(false);
      setLearnMode(null);
      setSettingsSubPage(null);
    }
  }, [homeResetNonce]);

  useSubBackHandler(
    Boolean((activeTab === 'settings' || activeTab === 'account') && settingsSubPage),
    () => setSettingsSubPage(null)
  );

  const clientMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return loadClientProfiles().filter(
      (c) =>
        c.nameAr.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.address || '').toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const isSettingsDirty = useMemo(
    () =>
      draftSettings.ownerDisplayName !== settings.ownerDisplayName ||
      draftSettings.workshopName !== settings.workshopName ||
      draftSettings.ownerPhone !== settings.ownerPhone ||
      draftSettings.defaultPaperSize !== settings.defaultPaperSize ||
      draftSettings.defaultPointPrice !== settings.defaultPointPrice ||
      draftSettings.currencyLabel !== settings.currencyLabel ||
      draftSettings.showQuickFab !== settings.showQuickFab ||
      draftSettings.fontSizeScale !== settings.fontSizeScale ||
      draftSettings.weeklyAutoBackupEnabled !== settings.weeklyAutoBackupEnabled,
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
    const allowedSet = new Set(
      isGuest ? SHARED_GUEST_SECTIONS : ROLE_ALLOWED_SECTIONS[userRole]
    );
    const byId = new Map(SECTION_CARDS.map((c) => [c.id, c]));
    const full = sectionOrder
      .filter((id) => allowedSet.has(id))
      .map((id) => byId.get(id))
      .filter((c): c is (typeof SECTION_CARDS)[number] => Boolean(c));
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      // Market lives inside the auto-rotating showcase slider; Faults appears in both top slider and main grid.
      return full.filter((c) => c.id !== 'market');
    }
    return full.filter(
      (c) =>
        c.titleAr.toLowerCase().includes(q) ||
        c.subtitleAr.toLowerCase().includes(q)
    );
  }, [sectionOrder, searchQuery, userRole, isGuest]);

  const [recentlyOpenedIds, setRecentlyOpenedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('electrician_recent_opened_ids_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const recordOpenedProject = (projectId: string) => {
    setRecentlyOpenedIds((prev) => {
      const next = [projectId, ...prev.filter((id) => id !== projectId)].slice(0, 20);
      try {
        localStorage.setItem('electrician_recent_opened_ids_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const launchProject = (proj: SavedProjectMeta) => {
    recordOpenedProject(proj.id);
    onLaunch({
      section: proj.section,
      mode: 'saved',
      savedProject: proj,
    });
  };

  const filteredRecent = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const match = (p: SavedProjectMeta) =>
      !q ||
      p.nameAr.toLowerCase().includes(q) ||
      (p.customerName ?? '').toLowerCase().includes(q) ||
      SECTION_NAMES_AR[p.section].toLowerCase().includes(q) ||
      p.summaryAr.toLowerCase().includes(q);
    return recentProjects.filter(match);
  }, [recentProjects, searchQuery]);

  const recentlyOpenedProjects = useMemo(() => {
    const byId = new Map<string, SavedProjectMeta>(recentProjects.map((p) => [p.id, p]));
    const q = searchQuery.trim().toLowerCase();
    return recentlyOpenedIds
      .map((id) => byId.get(id))
      .filter((p): p is SavedProjectMeta => Boolean(p))
      .filter(
        (p) =>
          !q ||
          p.nameAr.toLowerCase().includes(q) ||
          (p.customerName ?? '').toLowerCase().includes(q) ||
          SECTION_NAMES_AR[p.section].toLowerCase().includes(q) ||
          p.summaryAr.toLowerCase().includes(q)
      );
  }, [recentlyOpenedIds, recentProjects, searchQuery]);

  const favoriteProjectList = useMemo(
    () => recentProjects.filter((p) => favoriteProjectIds.includes(p.id)),
    [recentProjects, favoriteProjectIds]
  );

  const favoriteSectionCards = useMemo(
    () => SECTION_CARDS.filter((c) => favoriteSections.includes(c.id)),
    [favoriteSections]
  );

  const savedPlcProjects = useMemo(
    () => recentProjects.filter((p) => p.section === 'plc'),
    [recentProjects]
  );

  const savedSolarProjects = useMemo(
    () => recentProjects.filter((p) => p.section === 'solar'),
    [recentProjects]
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

    // Intermediate Hub Screens for Circuits, PLC, and Solar
    if (sec === 'circuits') {
      setSelectedSection(null);
      setPopoverPos(null);
      window.setTimeout(() => onSetShowCircuitsHub(true), 90);
      return;
    }
    if (sec === 'plc') {
      setSelectedSection(null);
      setPopoverPos(null);
      window.setTimeout(() => onSetShowPlcHub(true), 90);
      return;
    }
    if (sec === 'solar') {
      setSelectedSection(null);
      setPopoverPos(null);
      window.setTimeout(() => onSetShowSolarHub(true), 90);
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

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [cropModal, setCropModal] = useState<{
    src: string;
    kind: 'cover' | 'avatar';
  } | null>(null);

  const handleProfileImagePick = (
    file: File | undefined,
    kind: 'cover' | 'avatar'
  ) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) setCropModal({ src: result, kind });
    };
    reader.onerror = () => {
      setSettingsMsg('تعذر قراءة الصورة المختارة');
      window.setTimeout(() => setSettingsMsg(null), 2400);
    };
    reader.readAsDataURL(file);
  };

  const handleApplyCroppedImage = (croppedDataUrl: string) => {
    if (!cropModal) return;
    const kind = cropModal.kind;
    const next: WorkshopSettings =
      kind === 'cover'
        ? { ...draftSettings, coverDataUrl: croppedDataUrl, coverOwnerUid: authUser?.uid || '' }
        : { ...draftSettings, avatarDataUrl: croppedDataUrl };
    setDraftSettings(next);
    onUpdateSettings(next);
    setCropModal(null);
    setSettingsMsg(kind === 'cover' ? 'تم تحديث صورة الغلاف وربطها بحسابك' : 'تم تحديث الصورة الشخصية');
    window.setTimeout(() => setSettingsMsg(null), 2400);
  };

  const handleRemoveProfileImage = (kind: 'cover' | 'avatar') => {
    const next: WorkshopSettings =
      kind === 'cover'
        ? { ...draftSettings, coverDataUrl: '', coverOwnerUid: '' }
        : { ...draftSettings, avatarDataUrl: '' };
    setDraftSettings(next);
    onUpdateSettings(next);
    setSettingsMsg(kind === 'cover' ? 'تم حذف صورة الغلاف' : 'تمت إزالة الصورة الشخصية المخصصة');
    window.setTimeout(() => setSettingsMsg(null), 2400);
  };

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings(draftSettings);
    if (authUser) {
      try {
        await onSaveOwnerCloudProfile(draftSettings);
        setSettingsMsg('انحفظت معلومات الحساب والإعدادات على السحابة والجهاز');
      } catch {
        setSettingsMsg('انحفظت الإعدادات محلياً (ما گدرنا نزامن وي السحابة هسه)');
      }
    } else {
      setSettingsMsg('انحفظت الإعدادات بنجاح');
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
  const industrialExamples = useMemo(() => CLASSIC_CONTROL_PRESETS, []);
  const industrialBatchCounts = useMemo(
    () => ({
      motors: industrialExamples.filter((ex) => ex.category === 'motors').length,
      timing: industrialExamples.filter((ex) => ex.category === 'timing').length,
      iraqi: industrialExamples.filter((ex) => ex.category === 'iraqi').length,
    }),
    [industrialExamples]
  );
  const filteredIndustrialExamples = useMemo(
    () =>
      industrialBatch === 'all'
        ? industrialExamples
        : industrialExamples.filter((ex) => ex.category === industrialBatch),
    [industrialExamples, industrialBatch]
  );
  const savedResidentialProjects = useMemo(
    () =>
      recentProjects.filter(
        (p) =>
          p.section === 'circuits' &&
          (p.payload as { circuitCategory?: string } | null)?.circuitCategory !== 'industrial'
      ),
    [recentProjects]
  );
  const savedIndustrialProjects = useMemo(
    () =>
      recentProjects.filter(
        (p) =>
          p.section === 'circuits' &&
          (p.payload as { circuitCategory?: string } | null)?.circuitCategory === 'industrial'
      ),
    [recentProjects]
  );
  const activeBranchSavedProjects =
    activeBranch === 'industrial'
      ? savedIndustrialProjects
      : savedResidentialProjects;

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
            {isAnyHubOpen && (
              <button
                type="button"
                onClick={() => {
                  onSetShowCircuitsHub(false);
                  onSetShowPlcHub(false);
                  onSetShowSolarHub(false);
                  setShowChallengeHub(false);
                }}
                className="w-8 h-8 rounded-lg bg-white/90 dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] text-slate-700 dark:text-slate-200 hover:border-blue-500 flex items-center justify-center shadow-xs cursor-pointer shrink-0"
                title="العودة للأقسام"
                aria-label="العودة للأقسام"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <div className="flex items-center gap-2.5 text-right leading-tight min-w-0">
              {!isAnyHubOpen && activeTab === 'home' && (
                showSubscriberHeader ? (
                  subscriberAvatar ? (
                    <img
                      src={subscriberAvatar}
                      alt={subscriberName || APP_NAME}
                      className="w-10 h-10 rounded-xl object-cover shadow-xs shrink-0 border border-blue-200/60 dark:border-[#26262b]"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-xl bg-blue-600/15 dark:bg-blue-500/20 text-blue-600 dark:text-blue-300 border border-blue-200/60 dark:border-blue-500/30 flex items-center justify-center shrink-0">
                      <UserIcon className="w-5 h-5" />
                    </div>
                  )
                ) : (
                  <img
                    src={APP_LOGO_PATH}
                    alt={APP_NAME}
                    className="w-10 h-10 rounded-xl object-cover shadow-xs shrink-0 border border-blue-200/60 dark:border-[#26262b]"
                  />
                )
              )}
              <div className="min-w-0">
                <h1 className="font-display text-lg sm:text-2xl font-extrabold text-blue-600 dark:text-white tracking-tight truncate">
                  {showChallengeHub
                    ? 'تحدي الأسطى'
                    : showCircuitsHub
                    ? learnMode === 'challenge'
                      ? 'تحدي الأسطة'
                      : 'تعلم الكهرباء'
                    : showPlcHub
                    ? 'التحكم PLC'
                    : showSolarHub
                    ? 'الطاقة الشمسية'
                    : activeTab === 'recent'
                    ? 'المفتوحة مؤخراً'
                    : activeTab === 'favorites'
                    ? 'المفضلة'
                    : activeTab === 'settings' || activeTab === 'account'
                    ? settingsSubPage === 'account_settings'
                      ? 'إعدادات الحساب'
                      : settingsSubPage === 'general_settings'
                      ? 'الإعدادات العامة'
                      : settingsSubPage === 'backup_restore'
                      ? 'النسخ الاحتياطي'
                      : settingsSubPage === 'contact_us'
                      ? 'تواصل معنا'
                      : settingsSubPage === 'about'
                      ? 'حول التطبيق'
                      : 'حسابي والإعدادات'
                    : APP_NAME}
                </h1>
                {!isAnyHubOpen && activeTab === 'home' && (
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 truncate mt-0.5">
                    {showSubscriberHeader && subscriberName ? subscriberName : APP_TAGLINE_AR}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Shortcut Icons ONLY (Recent, Favorites, Search & Dark Mode) */}
          <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
            {!isAnyHubOpen && (
              <>
                <button
                  type="button"
                  onClick={() => onChangeTab(activeTab === 'recent' ? 'home' : 'recent')}
                  title="المفتوحة مؤخراً"
                  aria-label="المفتوحة مؤخراً"
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-xs ${
                    activeTab === 'recent'
                      ? 'bg-sky-600 border-sky-500 text-white'
                      : 'bg-white/90 dark:bg-[#121215] border-blue-200/80 dark:border-[#26262b] text-sky-600 dark:text-sky-400 hover:border-sky-500'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTab(activeTab === 'favorites' ? 'home' : 'favorites')}
                  title="المفضلة"
                  aria-label="المفضلة"
                  className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-xs ${
                    activeTab === 'favorites'
                      ? 'bg-amber-500 border-amber-400 text-slate-950'
                      : 'bg-white/90 dark:bg-[#121215] border-blue-200/80 dark:border-[#26262b] text-amber-500 dark:text-amber-400 hover:border-amber-500'
                  }`}
                >
                  <Star className={`w-3.5 h-3.5 ${activeTab === 'favorites' ? 'fill-current' : ''}`} />
                </button>
              </>
            )}

            {!isAnyHubOpen && (activeTab === 'home' || activeTab === 'recent') && (
              <button
                type="button"
                onClick={() => {
                  setShowSearch((s) => !s);
                  if (showSearch) setSearchQuery('');
                }}
                title="بحث"
                aria-label="بحث"
                className={`w-8 h-8 rounded-lg border flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-xs ${
                  showSearch
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-white/90 dark:bg-[#121215] border-blue-200/80 dark:border-[#26262b] text-slate-700 dark:text-slate-200 hover:border-blue-500'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            )}

          </div>
        </header>

        {/* Optional Search Bar */}
        {!isAnyHubOpen && showSearch && (activeTab === 'home' || activeTab === 'recent') && (
          <div className="shrink-0 mb-3 flex items-center gap-2 bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl px-3.5 py-2 shadow-xs">
            <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن قسم، ملف، أو زبون..."
              className="flex-1 bg-transparent text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            {searchQuery && (
              <IconActionButton
                icon={<X className="w-4 h-4" />}
                label="مسح البحث"
                variant="ghost"
                onClick={() => setSearchQuery('')}
              />
            )}
          </div>
        )}

        {/* Active Floating Move Banner */}
        {!isAnyHubOpen && activeTab === 'home' && floatingMoveId && (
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

        {/* ================= VIEW 0: DIRECT FEATURED USTA CHALLENGE HUB ================= */}
        {showChallengeHub ? (
          <LearnElectricityView
            initialMode="challenge"
            challengeOnly
            isSubscribed={isSubscribed}
            onOpenSubscription={onOpenSubscription}
            onExit={() => setShowChallengeHub(false)}
          />
        ) : showCircuitsHub ? (
          learnMode ? (
            <LearnElectricityView
              initialMode="challenge"
              challengeOnly
              isSubscribed={isSubscribed}
              onOpenSubscription={onOpenSubscription}
              onExit={() => setLearnMode(null)}
            />
          ) : (
          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24 space-y-4">
            {/* 2 Branch Selector Cards: منزلية · Classic Control */}
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    id: 'residential' as CircuitBranchId,
                    title: 'كهرباء منزلية',
                    sub: `${residentialExamples.length} أمثلة`,
                    icon: <Home className="w-4 h-4 sm:w-5 sm:h-5" />,
                  },
                  {
                    id: 'industrial' as CircuitBranchId,
                    title: 'Classic Control',
                    sub: `${industrialExamples.length} أمثلة`,
                    icon: <Zap className="w-4 h-4 sm:w-5 sm:h-5" />,
                  },
                ] as const
              ).map((branch) => {
                const isSel = activeBranch === branch.id;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => setActiveBranch(branch.id)}
                    className={`relative overflow-visible px-1.5 py-2.5 sm:p-3 rounded-2xl border transition-all flex flex-col items-center justify-center text-center gap-1 sm:gap-1.5 cursor-pointer ${
                      isSel
                        ? 'circuits-branch-active -translate-y-0.5'
                        : 'bg-white dark:bg-[#121215] border-orange-100 dark:border-[#26262b] text-slate-800 dark:text-slate-100 hover:border-orange-400 shadow-xs'
                    }`}
                  >
                    {isSel && (
                      <>
                        <span className="circuits-spark-left" aria-hidden="true" />
                        <span className="circuits-spark-right" aria-hidden="true" />
                      </>
                    )}
                    <div
                      className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isSel
                          ? 'bg-white/25 text-white'
                          : 'bg-orange-50 dark:bg-[#1b222c] text-orange-600 dark:text-orange-400'
                      }`}
                    >
                      {branch.icon}
                    </div>
                    <div className="font-display text-[10.5px] sm:text-xs font-extrabold leading-tight">
                      {branch.title}
                    </div>
                    <div
                      className={`text-[9.5px] sm:text-[10px] font-semibold ${
                        isSel ? 'text-orange-50' : 'text-slate-500 dark:text-slate-400'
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
                onLaunch({
                  section: 'circuits',
                  mode: 'new',
                  circuitCategory: activeBranch,
                });
              }}
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] text-slate-800 dark:text-slate-100 active:bg-orange-500 active:border-orange-500 active:text-white font-display font-extrabold text-sm shadow-xs transition-colors active:scale-[0.99] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <FilePlus2 className="w-5 h-5" />
                <span>
                  {activeBranch === 'residential'
                    ? 'إنشاء دائرة منزلية جديدة'
                    : 'إنشاء مخطط Classic Control جديد'}
                </span>
              </span>
              <ChevronLeft className="w-4 h-4 opacity-80" />
            </button>

            {/* Examples List for Selected Branch */}
            <div className="bg-white dark:bg-[#121215] border border-orange-100 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-orange-500 dark:text-orange-400" />
                  <span>الأمثلة الجاهزة</span>
                </h2>
              </div>

              <div className="space-y-2.5">
                  {activeBranch === 'industrial' && (
                    <div className="grid grid-cols-4 gap-1.5">
                      {CLASSIC_CONTROL_PRESET_CATEGORIES.map((tab) => {
                        const count =
                          tab.id === 'all'
                            ? industrialExamples.length
                            : industrialBatchCounts[tab.id];
                        const active = industrialBatch === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setIndustrialBatch(tab.id)}
                            className={`px-2 py-1.5 rounded-xl text-[10.5px] font-extrabold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                              active
                                ? 'bg-orange-500 border-orange-500 text-white shadow-xs'
                                : 'bg-slate-50 dark:bg-[#0d0d10] border-slate-200 dark:border-[#2d3541] text-slate-700 dark:text-slate-200 hover:border-orange-400'
                            }`}
                          >
                            <span className="truncate">{tab.labelAr}</span>
                            <span className={`text-[9.5px] ${active ? 'text-orange-100' : 'text-slate-400'}`}>
                              ({count})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {activeBranch === 'industrial' && industrialBatch !== 'all' && (
                    <div className="text-[11px] font-semibold text-orange-700 dark:text-orange-300 bg-orange-50/80 dark:bg-orange-950/30 border border-orange-200/70 dark:border-orange-900/50 rounded-xl px-2.5 py-1.5">
                      {industrialBatch === 'motors'
                        ? 'دوائر المحركات: Start/Stop (DOL)، عكس الدوران، Star/Delta، وتشغيل من مكانين.'
                        : industrialBatch === 'timing'
                        ? 'دوائر التوقيت والتحكم التلقائي: TON/TOF، تبادل مضختين، وخزان ماء بعوامة.'
                        : 'دوائر عملية (السوق العراقي): حماية سقوط الفيز، تشغيل المحركات، وفلاشر إنارة.'}
                    </div>
                  )}

                  <div className="space-y-2">
                    {activeBranch === 'residential'
                      ? residentialExamples.length === 0
                        ? (
                            <div className="rounded-xl border border-dashed border-slate-200 dark:border-[#2d3541] bg-slate-50/70 dark:bg-[#0d0d10]/60 py-6 px-3 text-center text-xs font-bold text-slate-500 dark:text-slate-400">
                              لا توجد أمثلة جاهزة حالياً
                            </div>
                          )
                        : residentialExamples.map((ex) => (
                          <button
                            key={ex.id}
                            type="button"
                            onClick={() =>
                              onLaunch({
                                section: 'circuits',
                                mode: 'example',
                                exampleId: ex.id,
                                circuitCategory: 'residential',
                              })
                            }
                            className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#0d0d10] border border-slate-200/80 dark:border-[#2d3541] hover:border-orange-500 text-right transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {ex.titleAr}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {ex.subtitleAr}
                              </div>
                            </div>
                            <ChevronLeft className="w-4 h-4 text-orange-500 dark:text-orange-400 shrink-0" />
                          </button>
                        ))
                      : filteredIndustrialExamples.map((ex) => (
                          <button
                            key={ex.id}
                            type="button"
                            onClick={() =>
                              onLaunch({
                                section: 'circuits',
                                mode: 'example',
                                exampleId: ex.id,
                                circuitCategory: 'industrial',
                              })
                            }
                            className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#0d0d10] border border-slate-200/80 dark:border-[#2d3541] hover:border-orange-500 text-right transition-colors cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="shrink-0 px-1.5 py-0.5 rounded-md bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[9.5px] font-extrabold border border-orange-200/80 dark:border-orange-800/60">
                                  {ex.badgeAr}
                                </span>
                                <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                  {ex.titleAr}
                                </div>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {ex.subtitleAr}
                              </div>
                            </div>
                            <ChevronLeft className="w-4 h-4 text-orange-500 dark:text-orange-400 shrink-0" />
                          </button>
                        ))}
                  </div>
                </div>
            </div>

            {/* Saved Projects for Selected Branch */}
            {activeBranchSavedProjects.length > 0 && (
              <div className="bg-white dark:bg-[#121215] border border-orange-100 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2 shadow-xs">
                <h3 className="font-display text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-orange-500 dark:text-orange-400" />
                  <span>الأعمال المحفوظة</span>
                </h3>
                <div className="space-y-1.5">
                  {activeBranchSavedProjects.map(
                    (proj) => (
                      <SwipeableSavedProjectCard
                        key={proj.id}
                        project={proj}
                        compact
                        isFavorite={favoriteProjectIds.includes(proj.id)}
                        subtitle={`${proj.summaryAr} · ${formatTime(proj.updatedAt)}`}
                        onOpen={launchProject}
                        onToggleFavorite={onToggleFavoriteProject}
                        onDelete={(p) => onDeleteProject(p.id)}
                      />
                    )
                  )}
                </div>
              </div>
            )}
          </section>
          )
        ) : showPlcHub ? (
          /* ================= VIEW A2: PLC HUB (Examples + Guided Course) ================= */
          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24 space-y-4">
            {/* 2 Top Branch Selector Cards matching Circuits Hub layout in Emerald/Teal */}
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    id: 'examples' as const,
                    title: 'الأمثلة الجاهزة',
                    sub: `${PLC_EXERCISES.length} أمثلة`,
                    icon: <Cpu className="w-5 h-5" />,
                  },
                  {
                    id: 'course' as const,
                    title: 'الدورة التعليمية',
                    sub: `${PLC_GUIDED_STAGES.length} مراحل`,
                    icon: <GraduationCap className="w-5 h-5" />,
                  },
                ] as const
              ).map((branch) => {
                const isSel = activePlcBranch === branch.id;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => setActivePlcBranch(branch.id)}
                    className={`relative overflow-visible p-3 rounded-2xl border transition-all flex flex-col items-center text-center gap-1.5 cursor-pointer ${
                      isSel
                        ? 'plc-branch-active -translate-y-0.5'
                        : 'bg-white dark:bg-[#121215] border-emerald-100 dark:border-[#26262b] text-slate-800 dark:text-slate-100 hover:border-emerald-400 shadow-xs'
                    }`}
                  >
                    {isSel && (
                      <>
                        <span className="plc-spark-left" aria-hidden="true" />
                        <span className="plc-spark-right" aria-hidden="true" />
                      </>
                    )}
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        isSel
                          ? 'bg-white/25 text-white'
                          : 'bg-emerald-50 dark:bg-[#1b222c] text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {branch.icon}
                    </div>
                    <div className="font-display text-xs sm:text-sm font-extrabold leading-tight">
                      {branch.title}
                    </div>
                    <div
                      className={`text-[10px] font-semibold ${
                        isSel ? 'text-emerald-50' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {branch.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Primary Create New Button */}
            <button
              type="button"
              onClick={() => onLaunch({ section: 'plc', mode: 'new' })}
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] text-slate-800 dark:text-slate-100 active:bg-emerald-600 active:border-emerald-600 active:text-white font-display font-extrabold text-sm shadow-xs transition-colors active:scale-[0.99] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <FilePlus2 className="w-5 h-5" />
                <span>إنشاء مشروع PLC جديد</span>
              </span>
              <ChevronLeft className="w-4 h-4 opacity-80" />
            </button>

            {/* Examples or Course Stages List */}
            <div className="bg-white dark:bg-[#121215] border border-emerald-100 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2.5 shadow-xs">
              <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                {activePlcBranch === 'examples' ? (
                  <>
                    <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>الأمثلة الجاهزة</span>
                  </>
                ) : (
                  <>
                    <GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>مراحل الدورة التعليمية</span>
                  </>
                )}
              </h2>

              <div className="space-y-2">
                {activePlcBranch === 'examples'
                  ? PLC_EXERCISES.map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() =>
                          onLaunch({
                            section: 'plc',
                            mode: 'example',
                            exampleId: ex.id,
                          })
                        }
                        className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#0d0d10] border border-slate-200/80 dark:border-[#2d3541] hover:border-emerald-500 text-right transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {ex.titleAr}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {ex.subtitleAr}
                          </div>
                        </div>
                        <ChevronLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      </button>
                    ))
                  : PLC_GUIDED_STAGES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          onLaunch({
                            section: 'plc',
                            mode: 'plc_course',
                            plcStageId: st.id,
                          })
                        }
                        className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#0d0d10] border border-slate-200/80 dark:border-[#2d3541] hover:border-emerald-500 text-right transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {st.titleAr}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {st.subtitleAr}
                          </div>
                        </div>
                        <ChevronLeft className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      </button>
                    ))}
              </div>
            </div>

            {/* Saved PLC Projects */}
            {savedPlcProjects.length > 0 && (
              <div className="bg-white dark:bg-[#121215] border border-emerald-100 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2 shadow-xs">
                <h3 className="font-display text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>الأعمال المحفوظة</span>
                </h3>
                <div className="space-y-1.5">
                  {savedPlcProjects.map((proj) => (
                    <SwipeableSavedProjectCard
                      key={proj.id}
                      project={proj}
                      compact
                      isFavorite={favoriteProjectIds.includes(proj.id)}
                      subtitle={`${proj.summaryAr} · ${formatTime(proj.updatedAt)}`}
                      onOpen={launchProject}
                      onToggleFavorite={onToggleFavoriteProject}
                      onDelete={(p) => onDeleteProject(p.id)}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : showSolarHub ? (
          /* ================= VIEW A3: SOLAR HUB (New File + Examples) ================= */
          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24 space-y-4">
            {/* 2 Top Branch Selector Cards: Active color ONLY on selected branch */}
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    id: 'builder' as const,
                    title: 'مخططات المنظومة',
                    sub: `${SOLAR_BUILDER_EXAMPLES.length} أمثلة`,
                    icon: <Sun className="w-5 h-5" />,
                  },
                  {
                    id: 'calc' as const,
                    title: 'حاسبة الألواح الشمسية',
                    sub: 'حساب الأحمال والألواح',
                    icon: <Calculator className="w-5 h-5" />,
                  },
                ] as const
              ).map((branch) => {
                const isSel = activeSolarBranch === branch.id;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => setActiveSolarBranch(branch.id)}
                    className={`relative overflow-visible p-3 rounded-2xl border transition-all flex flex-col items-center text-center gap-1.5 cursor-pointer ${
                      isSel
                        ? 'solar-branch-active -translate-y-0.5'
                        : 'bg-white dark:bg-[#121215] border-amber-100 dark:border-[#26262b] text-slate-800 dark:text-slate-100 hover:border-amber-400 shadow-xs'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        isSel
                          ? 'bg-white/25 text-white'
                          : 'bg-amber-50 dark:bg-[#1b222c] text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {branch.icon}
                    </div>
                    <div className="font-display text-xs sm:text-sm font-extrabold leading-tight">
                      {branch.title}
                    </div>
                    <div
                      className={`text-[10px] font-semibold ${
                        isSel ? 'text-amber-50' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {branch.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Primary Create / Launch Button — Neutral by default, colored only on press */}
            <button
              type="button"
              onClick={() =>
                onLaunch({
                  section: 'solar',
                  mode: activeSolarBranch === 'calc' ? 'solar_calc' : 'new',
                })
              }
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-[#26262b] text-slate-800 dark:text-slate-100 active:bg-amber-500 active:border-amber-500 active:text-white font-display font-extrabold text-sm shadow-xs transition-colors active:scale-[0.99] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                {activeSolarBranch === 'calc' ? (
                  <Calculator className="w-5 h-5" />
                ) : (
                  <FilePlus2 className="w-5 h-5" />
                )}
                <span>
                  {activeSolarBranch === 'calc'
                    ? 'فتح حاسبة الألواح الشمسية'
                    : 'إنشاء منظومة شمسية جديدة'}
                </span>
              </span>
              <ChevronLeft className="w-4 h-4 opacity-80" />
            </button>

            {/* Solar Ready Examples List */}
            <div className="bg-white dark:bg-[#121215] border border-amber-100 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2.5 shadow-xs">
              <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                <span>الأمثلة الجاهزة ({SOLAR_BUILDER_EXAMPLES.length})</span>
              </h2>
              <div className="space-y-2">
                {SOLAR_BUILDER_EXAMPLES.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() =>
                      onLaunch({
                        section: 'solar',
                        mode: 'example',
                        exampleId: ex.id,
                      })
                    }
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-[#0d0d10] border border-slate-200/80 dark:border-[#2d3541] hover:border-amber-500 text-right transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {ex.titleAr}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {ex.nodes.length} عناصر · {ex.wires.length} أسلاك
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>

            {/* Saved Solar Projects */}
            {savedSolarProjects.length > 0 && (
              <div className="bg-white dark:bg-[#121215] border border-amber-100 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2 shadow-xs">
                <h3 className="font-display text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                  <span>الأعمال المحفوظة</span>
                </h3>
                <div className="space-y-1.5">
                  {savedSolarProjects.map((proj) => (
                    <SwipeableSavedProjectCard
                      key={proj.id}
                      project={proj}
                      compact
                      isFavorite={favoriteProjectIds.includes(proj.id)}
                      subtitle={`${proj.summaryAr} · ${formatTime(proj.updatedAt)}`}
                      onOpen={launchProject}
                      onToggleFavorite={onToggleFavoriteProject}
                      onDelete={(p) => onDeleteProject(p.id)}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : activeTab === 'home' ? (
          /* ================= VIEW B: HOME 2-COLUMN SECTION GRID ================= */
          <section
            ref={gridRef}
            className="relative flex-1 min-h-0 overflow-y-auto no-scrollbar pt-4 sm:pt-6 pb-28 animate-hero-slide-down"
          >
            <PWAInstallBanner />
            {/* Auto-rotating Horizontal Showcase Carousel (including تحدي الأسطى) */}
            {searchQuery.trim().length === 0 && (
              <div className="mb-4">
                <div
                  dir="ltr"
                  className="relative overflow-hidden rounded-3xl"
                  onTouchStart={(e) => {
                    showcaseTouchXRef.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    if (showcaseTouchXRef.current === null) return;
                    const endX = e.changedTouches[0]?.clientX ?? showcaseTouchXRef.current;
                    const dx = endX - showcaseTouchXRef.current;
                    showcaseTouchXRef.current = null;
                    if (Math.abs(dx) > 40) {
                      setShowcaseIndex((prev) =>
                        dx < 0
                          ? (prev + 1) % showcaseSlides.length
                          : (prev - 1 + showcaseSlides.length) % showcaseSlides.length
                      );
                    }
                  }}
                >
                  <div
                    className="flex transition-transform duration-500 ease-out"
                    style={{ transform: `translateX(-${showcaseIndex * 100}%)` }}
                  >
                    {showcaseSlides.map((slide) => (
                      <div key={slide.id} className="w-full shrink-0" dir="rtl">
                        <button
                          type="button"
                          onClick={slide.action}
                          className={`relative w-full overflow-hidden rounded-3xl border bg-gradient-to-l ${slide.gradientClass} p-4 text-right shadow-lg active:scale-[0.985] transition-transform cursor-pointer group`}
                        >
                          <div className={`pointer-events-none absolute -left-8 -top-8 w-28 h-28 rounded-full ${slide.glow1} blur-2xl`} />
                          <div className={`pointer-events-none absolute -right-6 -bottom-8 w-28 h-28 rounded-full ${slide.glow2} blur-2xl`} />
                          <div className="relative flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${slide.iconBgClass} flex items-center justify-center shadow-lg shrink-0`}>
                                {slide.icon}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-display text-sm sm:text-base font-extrabold text-white truncate">
                                    {slide.titleAr}
                                  </span>
                                  <span className={`px-1.5 py-0.5 rounded-md border text-[9.5px] font-extrabold shrink-0 ${slide.badgeClass}`}>
                                    {slide.badgeAr}
                                  </span>
                                </div>
                                <p className="text-[11px] font-semibold text-slate-100/85 truncate mt-0.5">
                                  {slide.subtitleAr}
                                </p>
                              </div>
                            </div>
                            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0">
                              <ChevronLeft className="w-5 h-5" />
                            </div>
                          </div>
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Subtle Carousel Controls (Prev/Next + Dots) */}
                  <div className="flex items-center justify-between px-3 pt-1.5" dir="rtl">
                    <button
                      type="button"
                      onClick={() =>
                        setShowcaseIndex((prev) => (prev - 1 + showcaseSlides.length) % showcaseSlides.length)
                      }
                      aria-label="السابق"
                      className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-[#2a3340] cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <div className="flex items-center gap-1.5">
                      {showcaseSlides.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setShowcaseIndex(idx)}
                          aria-label={s.titleAr}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            idx === showcaseIndex
                              ? 'w-5 bg-cyan-500'
                              : 'w-1.5 bg-slate-300 dark:bg-slate-600'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setShowcaseIndex((prev) => (prev + 1) % showcaseSlides.length)
                      }
                      aria-label="التالي"
                      className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-[#2a3340] cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
            {/* Global Search Results for Saved Files & Clients */}
            {searchQuery.trim().length > 0 && (
              <div className="mb-3 space-y-2">
                {filteredRecent.length > 0 && (
                  <div className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-3 space-y-1.5">
                    <div className="text-[11px] font-extrabold text-blue-600 dark:text-blue-400">
                      ملفات مطابقة ({filteredRecent.length})
                    </div>
                    {filteredRecent.slice(0, 5).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => launchProject(p)}
                        className="w-full text-right flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-blue-50 dark:hover:bg-[#0d0d10] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{p.nameAr}</div>
                          <div className="text-[10px] text-slate-500 truncate">{SECTION_NAMES_AR[p.section]}</div>
                        </div>
                        <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
                {clientMatches.length > 0 && (
                  <div className="bg-white dark:bg-[#121215] border border-emerald-200/80 dark:border-emerald-900/50 rounded-2xl p-3 space-y-1.5">
                    <div className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                      زبائن مطابقون ({clientMatches.length})
                    </div>
                    {clientMatches.slice(0, 5).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onLaunch({ section: 'clients', mode: 'resume' })}
                        className="w-full text-right flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-[#0d0d10] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{c.nameAr}</div>
                          <div className="text-[10px] text-slate-500 truncate font-mono-tech">{c.phone || c.address || 'زبون مسجّل'}</div>
                        </div>
                        <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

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
                  className="fixed pointer-events-none z-50 py-3 px-3 rounded-3xl bg-white/75 dark:bg-[#121215]/80 shadow-xl scale-105 flex flex-col items-center justify-center text-center gap-2 backdrop-blur-sm"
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
                    className="w-full max-w-xs bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#364152] rounded-2xl p-4 shadow-2xl space-y-2.5 animate-popover-in"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-[#26262b]">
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
                      className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0d0d10] border border-slate-200 dark:border-[#26262b] text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-extrabold cursor-pointer min-h-[44px]"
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
                className="absolute z-40 w-[246px] bg-white dark:bg-[#121215] border border-blue-300 dark:border-[#364152] rounded-2xl p-2.5 shadow-2xl space-y-2 animate-popover-in"
              >
                <div
                  style={{ left: popoverPos.arrowOffset - 6 }}
                  className="absolute -top-1.5 w-3 h-3 rotate-45 bg-white dark:bg-[#121215] border-t border-l border-blue-300 dark:border-[#364152]"
                />

                <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200 dark:border-[#26262b]">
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
                        className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0d0d10] hover:bg-blue-50 dark:hover:bg-[#222226] border border-slate-200 dark:border-[#26262b] text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span>فتح مثال جاهز</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSubPicker('saved')}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#0d0d10] hover:bg-blue-50 dark:hover:bg-[#222226] border border-slate-200 dark:border-[#26262b] text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                    >
                      <FolderOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>فتح مشروع قديم ({sectionSavedProjects.length})</span>
                    </button>
                  </div>
                )}

                {subPicker === 'examples' && sectionMeta.hasExamples && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      <span>اختار مثال:</span>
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
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#0d0d10] hover:bg-blue-50 dark:hover:bg-[#222226] border border-slate-200 dark:border-[#26262b] text-right text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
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
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#0d0d10] text-center text-[11px] text-slate-500 dark:text-slate-400">
                        ماكو مشاريع محفوظة هنا بعد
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
                            onOpen={launchProject}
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
          /* ================= VIEW C: RECENTLY OPENED TAB ================= */
          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24 space-y-2.5">
            {recentlyOpenedProjects.length === 0 ? (
              <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-8 text-center space-y-2 shadow-xs">
                <Clock className="w-10 h-10 text-blue-500/60 mx-auto" />
                <h3 className="font-display text-sm font-extrabold text-slate-800 dark:text-white">
                  ماكو ملفات مفتوحة هسه
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  افتح أي ملف من الأقسام وسيظهر هنا للوصول السريع.
                </p>
              </div>
            ) : (
              recentlyOpenedProjects.map((proj) => (
                <SwipeableSavedProjectCard
                  key={proj.id}
                  project={proj}
                  isFavorite={favoriteProjectIds.includes(proj.id)}
                  subtitle={`${SECTION_NAMES_AR[proj.section]} · ${proj.summaryAr} · ${formatTime(proj.updatedAt)}`}
                  onOpen={launchProject}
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
            <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2.5 shadow-xs">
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
                        } else if (card.id === 'plc') {
                          onChangeTab('home');
                          onSetShowPlcHub(true);
                        } else if (card.id === 'solar') {
                          onChangeTab('home');
                          onSetShowSolarHub(true);
                        } else if (card.directLaunch) {
                          onLaunch({ section: card.id, mode: 'resume' });
                        } else {
                          onLaunch({ section: card.id, mode: 'new' });
                        }
                      }}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-[#0d0d10] border border-slate-200/80 dark:border-[#2d3541] hover:border-blue-500 text-right cursor-pointer"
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
            <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-3.5 space-y-2.5 shadow-xs">
              <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Bookmark className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>المشاريع المفضلة ({favoriteProjectList.length})</span>
              </h2>
              {favoriteProjectList.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  تكدر تميّز أي مشروع محفوظ بنجمة من داخل أي قسم أو من المحفوظات حتى يطلع هنا بسرعة.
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
                      onOpen={launchProject}
                      onToggleFavorite={onToggleFavoriteProject}
                      onDelete={(p) => onDeleteProject(p.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : (
          /* ================= VIEW E: DRILL-DOWN SETTINGS / ACCOUNT TAB ================= */
          <section className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-24 space-y-3">
            {settingsMsg && (
              <div
                className={`px-3.5 py-2.5 rounded-xl text-white text-xs font-extrabold shadow-sm leading-relaxed space-y-2 ${
                  settingsMsgIsError ? 'bg-rose-600' : 'bg-emerald-600'
                }`}
              >
                <div className="flex items-start gap-2">
                  {settingsMsgIsError ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <Check className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span className="flex-1">{settingsMsg}</span>
                  {pendingSha1Config && (
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsMsg(null);
                        setSettingsMsgIsError(false);
                        setPendingSha1Config(null);
                      }}
                      className="p-0.5 rounded bg-white/15 hover:bg-white/25 cursor-pointer shrink-0"
                      aria-label="إغلاق"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {pendingSha1Config && (
                  <div className="rounded-lg bg-black/25 p-2 space-y-1.5 text-[11px] font-bold">
                    <div dir="ltr" className="font-mono-tech break-all text-white/95 select-all">
                      {pendingSha1Config.sha1 || pendingSha1Config.packageName}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {pendingSha1Config.sha1 && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(pendingSha1Config.sha1);
                            } catch {
                              // ignore clipboard errors
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white text-rose-700 font-extrabold cursor-pointer"
                        >
                          نسخ SHA-1
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await signInWithGoogleViaBrowser();
                          } catch {
                            // keep banner visible
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-white font-extrabold cursor-pointer"
                      >
                        الدخول عبر المتصفح (بديل)
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Back button bar when inside any sub-page */}
            {settingsSubPage && (
              <div className="flex items-center gap-2">
                <IconActionButton
                  icon={<ArrowRight className="w-5 h-5" />}
                  label="رجوع لقائمة الإعدادات"
                  variant="neutral"
                  onClick={() => setSettingsSubPage(null)}
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  العودة إلى القائمة الرئيسية للإعدادات
                </span>
              </div>
            )}

            {/* MAIN DRILL-DOWN LIST MENU */}
            {!settingsSubPage && (
              <>
                {/* 1. Account Hero */}
                <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl overflow-hidden shadow-xs">
                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleProfileImagePick(e.target.files?.[0], 'cover');
                      e.target.value = '';
                    }}
                  />
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleProfileImagePick(e.target.files?.[0], 'avatar');
                      e.target.value = '';
                    }}
                  />
                  <div className="h-28 bg-gradient-to-l from-blue-700 via-blue-600 to-indigo-700 relative">
                    <div className="absolute inset-0 overflow-hidden">
                      {draftSettings.coverDataUrl ? (
                        <>
                          <img
                            src={draftSettings.coverDataUrl}
                            alt="صورة الغلاف"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-slate-950/15 to-transparent" />
                        </>
                      ) : (
                        <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_25%_30%,white,transparent_55%)]" />
                      )}
                    </div>
                    <CoverMenuButton
                      hasCover={Boolean(draftSettings.coverDataUrl)}
                      canAdjust={Boolean(draftSettings.coverDataUrl?.startsWith('data:'))}
                      onChangeCover={() => coverInputRef.current?.click()}
                      onAdjustCover={() =>
                        setCropModal({ src: draftSettings.coverDataUrl!, kind: 'cover' })
                      }
                      onDeleteCover={() => handleRemoveProfileImage('cover')}
                    />
                  </div>
                  <div className="px-4 pb-4 -mt-10 relative">
                    <div className="flex items-end justify-between gap-3">
                      <div className="relative shrink-0">
                        {authUser?.photoURL || draftSettings.avatarDataUrl ? (
                          <img
                            src={draftSettings.avatarDataUrl || authUser?.photoURL || ''}
                            alt={authUser?.displayName ?? APP_NAME}
                            className="w-20 h-20 rounded-2xl object-cover border-4 border-white dark:border-[#121215] shadow-md bg-white shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="w-20 h-20 rounded-2xl bg-blue-600 text-white border-4 border-white dark:border-[#121215] shadow-md flex items-center justify-center font-display text-2xl font-extrabold shrink-0">
                            {ownerInitials}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          aria-label="تغيير الصورة الشخصية"
                          title="تغيير الصورة الشخصية"
                          className="absolute -bottom-1 -left-1 w-7 h-7 rounded-full bg-blue-600 hover:bg-blue-500 text-white border-2 border-white dark:border-[#121215] shadow-xs flex items-center justify-center cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {!authUser ? (
                        <IconActionButton
                          icon={
                            authBusy ? (
                              <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                              <LogIn className="w-5 h-5" />
                            )
                          }
                          label="تسجيل الدخول أو إنشاء حساب"
                          variant="primary"
                          size="lg"
                          disabled={authBusy}
                          onClick={async () => {
                            if (onOpenAccountModal) {
                              onOpenAccountModal();
                              return;
                            }
                            setAuthBusy(true);
                            setSettingsMsg(null);
                            setSettingsMsgIsError(false);
                            setPendingSha1Config(null);
                            try {
                              await onSignInGoogle();
                            } catch (err) {
                              if (err instanceof NativeGoogleAuthConfigError) {
                                setSettingsMsgIsError(true);
                                setSettingsMsg(err.message);
                                setPendingSha1Config({
                                  sha1: err.sha1,
                                  packageName: err.packageName,
                                });
                              } else {
                                const msg =
                                  err instanceof Error && err.message
                                    ? err.message
                                    : 'ما گدرنا نسجل دخول بـ Google — تكدر تشتغل محلي عادي';
                                setSettingsMsgIsError(true);
                                setSettingsMsg(msg);
                                window.setTimeout(() => {
                                  setSettingsMsg(null);
                                  setSettingsMsgIsError(false);
                                }, 8000);
                              }
                            } finally {
                              setAuthBusy(false);
                            }
                          }}
                        />
                      ) : onOpenAccountModal ? (
                        <IconActionButton
                          icon={
                            !emailVerified ? (
                              <AlertTriangle className="w-5 h-5" />
                            ) : isSubscribed ? (
                              <ShieldCheck className="w-5 h-5" />
                            ) : (
                              <UserIcon className="w-5 h-5" />
                            )
                          }
                          label={
                            emailVerified
                              ? 'إدارة الحساب والنسخ السحابي'
                              : 'تفعيل البريد الإلكتروني'
                          }
                          variant={emailVerified ? 'save' : 'primary'}
                          size="lg"
                          onClick={onOpenAccountModal}
                        />
                      ) : null}
                    </div>

                    <div className="mt-2.5 min-w-0">
                      <div className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                        <span className="truncate">
                          {authUser?.displayName || draftSettings.ownerDisplayName || APP_NAME}
                        </span>
                        {authUser &&
                          (!emailVerified ? (
                            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                          ) : isSubscribed ? (
                            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                          ) : null)}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {authUser ? (
                          <span className="font-mono-tech" dir="ltr">
                            {authUser.email}
                            {!emailVerified ? ' — بانتظار التفعيل' : ''}
                          </span>
                        ) : (
                          'غير مسجّل دخول — البيانات محفوظة محلياً على هذا الجهاز'
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Drill-down Navigation Cards */}
                <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl divide-y divide-slate-100 dark:divide-[#26262b] overflow-hidden shadow-xs">
                  <button
                    type="button"
                    onClick={() => setSettingsSubPage('account_settings')}
                    className="w-full text-right p-4 flex items-center justify-between gap-3 hover:bg-blue-50/60 dark:hover:bg-[#0d0d10] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                        <UserIcon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                          إعدادات الحساب
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          الاسم، اسم الورشة/الشركة، رقم الهاتف، نوع الحساب
                        </div>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettingsSubPage('general_settings')}
                    className="w-full text-right p-4 flex items-center justify-between gap-3 hover:bg-blue-50/60 dark:hover:bg-[#0d0d10] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                        <Wrench className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                          الإعدادات العامة
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          المظهر، حجم الخط، العملة، الزر العائم، مدة سلة المحذوفات
                        </div>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettingsSubPage('backup_restore')}
                    className="w-full text-right p-4 flex items-center justify-between gap-3 hover:bg-blue-50/60 dark:hover:bg-[#0d0d10] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <Cloud className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                          النسخ الاحتياطي والاستعادة
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          نسخ أسبوعي تلقائي للحساب + تصدير واستعادة ملف
                        </div>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>

                  {onOpenRecycleBin && (
                    <button
                      type="button"
                      onClick={onOpenRecycleBin}
                      className="w-full text-right p-4 flex items-center justify-between gap-3 hover:bg-rose-50/60 dark:hover:bg-[#0d0d10] cursor-pointer transition-colors"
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
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {trashExpiringCount > 0
                              ? `${trashExpiringCount} عناصر ستُحذف خلال 3 أيام`
                              : `الحذف النهائي بعد ${trashRetentionDays} يوم`}
                          </div>
                        </div>
                      </div>
                      <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onOpenSubscription}
                    className="w-full text-right p-4 flex items-center justify-between gap-3 hover:bg-amber-50/60 dark:hover:bg-[#0d0d10] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Sparkles className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                          الاشتراك وتفعيل المزايا
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {isSubscribed
                            ? 'اشتراكك فعّال — التوثيق والمزايا مفتوحة'
                            : 'تفعيل التوثيق وإظهار صورتك ونشر السوق'}
                        </div>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-amber-500 shrink-0" />
                  </button>

                  {(isAdmin || isAlwaysFreeOwnerEmail(authUser?.email)) && onOpenAdmin && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="w-full text-right p-4 flex items-center justify-between gap-3 bg-slate-900/5 dark:bg-blue-950/30 hover:bg-blue-50 dark:hover:bg-blue-950/50 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                          <Shield className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                            لوحة تحكم المشرف
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-blue-200 truncate">
                            مراجعة الأعطال المقترحة، البلاغات، الاشتراكات
                          </div>
                        </div>
                      </div>
                      <ChevronLeft className="w-4 h-4 text-blue-500 shrink-0" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setContactFeedback(null);
                      setContactPhone((p) => p || draftSettings.ownerPhone || '');
                      setSettingsSubPage('contact_us');
                    }}
                    className="w-full text-right p-4 flex items-center justify-between gap-3 hover:bg-blue-50/60 dark:hover:bg-[#0d0d10] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <MessageCircle className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                          تواصل معنا
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          رسالة مباشرة للإدارة أو عبر الواتساب
                        </div>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettingsSubPage('about')}
                    className="w-full text-right p-4 flex items-center justify-between gap-3 hover:bg-blue-50/60 dark:hover:bg-[#0d0d10] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 flex items-center justify-center shrink-0">
                        <Info className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                          حول التطبيق
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {APP_NAME} · {DEVELOPER_NAME}
                        </div>
                      </div>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                </div>

                {/* Sign Out at bottom */}
                {authReady && authUser && (
                  <div className="flex items-center justify-between bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-2xl px-4 py-3">
                    <span className="text-xs font-extrabold text-red-700 dark:text-red-300">
                      تسجيل الخروج من الحساب
                    </span>
                    <IconActionButton
                      icon={<LogOut className="w-5 h-5" />}
                      label="تسجيل الخروج"
                      variant="delete"
                      disabled={authBusy}
                      onClick={async () => {
                        setAuthBusy(true);
                        try {
                          await onSignOut();
                        } finally {
                          setAuthBusy(false);
                        }
                      }}
                    />
                  </div>
                )}
              </>
            )}

            {/* SUB-PAGE: ACCOUNT SETTINGS */}
            {settingsSubPage === 'account_settings' && (
              <form
                onSubmit={handleSaveSettingsSubmit}
                className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-xs"
              >
                {/* Cover & Profile Photos (Independent) */}
                <div className="space-y-2 pb-2 border-b border-slate-100 dark:border-[#26262b]">
                  <div className="h-24 rounded-2xl bg-gradient-to-l from-blue-700 via-blue-600 to-indigo-700 relative border border-slate-200 dark:border-[#26262b]">
                    <div className="absolute inset-0 rounded-2xl overflow-hidden">
                      {draftSettings.coverDataUrl ? (
                        <>
                          <img
                            src={draftSettings.coverDataUrl}
                            alt="صورة الغلاف"
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/50 via-transparent to-transparent" />
                        </>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white/80 text-xs font-bold gap-1.5">
                          <ImagePlus className="w-4 h-4" />
                          <span>بدون صورة غلاف</span>
                        </div>
                      )}
                    </div>
                    <CoverMenuButton
                      hasCover={Boolean(draftSettings.coverDataUrl)}
                      canAdjust={Boolean(draftSettings.coverDataUrl?.startsWith('data:'))}
                      onChangeCover={() => coverInputRef.current?.click()}
                      onAdjustCover={() =>
                        setCropModal({ src: draftSettings.coverDataUrl!, kind: 'cover' })
                      }
                      onDeleteCover={() => handleRemoveProfileImage('cover')}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>تغيير الصورة الشخصية</span>
                    </button>
                    {draftSettings.avatarDataUrl && (
                      <>
                        {draftSettings.avatarDataUrl.startsWith('data:') && (
                          <button
                            type="button"
                            onClick={() =>
                              setCropModal({ src: draftSettings.avatarDataUrl!, kind: 'avatar' })
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                          >
                            <Move className="w-3.5 h-3.5" />
                            <span>تحريك الشخصية</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveProfileImage('avatar')}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-500 dark:text-slate-400 flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>إزالة الشخصية</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <label className="block font-bold text-slate-600 dark:text-slate-300">
                    اسم صاحب الحساب
                    <input
                      type="text"
                      value={draftSettings.ownerDisplayName}
                      onChange={(e) =>
                        setDraftSettings((s) => ({ ...s, ownerDisplayName: e.target.value }))
                      }
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-bold"
                    />
                  </label>

                  <label className="block font-bold text-slate-600 dark:text-slate-300">
                    اسم الورشة / الشركة (يُطبع على PDF)
                    <input
                      type="text"
                      value={draftSettings.workshopName}
                      onChange={(e) =>
                        setDraftSettings((s) => ({ ...s, workshopName: e.target.value }))
                      }
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-bold"
                    />
                  </label>

                  <label className="block font-bold text-slate-600 dark:text-slate-300 sm:col-span-2">
                    رقم هاتف صاحب الحساب (يُطبع على PDF)
                    <input
                      type="tel"
                      value={draftSettings.ownerPhone}
                      onChange={(e) =>
                        setDraftSettings((s) => ({ ...s, ownerPhone: e.target.value }))
                      }
                      placeholder="077..."
                      className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech font-bold"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#26262b]">
                  <div className="text-xs font-extrabold text-slate-700 dark:text-slate-200">
                    نوع الحساب الحالي:{' '}
                    <span className="text-blue-600 dark:text-blue-400">
                      {USER_ROLE_LABELS_AR[userRole]}
                    </span>
                    {!isAlwaysFreeOwnerEmail(authUser?.email) && (
                      <span className="block text-[10px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                        تحويل نوع الحساب يحذف الحساب الحالي وصوره وبياناته بعد تأكيد كلمة السر
                      </span>
                    )}
                  </div>
                  {onOpenRoleSelect && isAlwaysFreeOwnerEmail(authUser?.email) && (
                    <IconActionButton
                      icon={<RotateCcw className="w-4 h-4" />}
                      label="تغيير نوع الحساب"
                      variant="primary"
                      onClick={onOpenRoleSelect}
                    />
                  )}
                  {onOpenSwitchRoleDelete && authUser && !isAlwaysFreeOwnerEmail(authUser.email) && (
                    <button
                      type="button"
                      onClick={onOpenSwitchRoleDelete}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-extrabold transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>تحويل نوع الحساب</span>
                    </button>
                  )}
                </div>

                {isSettingsDirty && (
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-[#26262b]">
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      تغييرات غير محفوظة
                    </span>
                    <IconActionButton
                      type="submit"
                      icon={<Save className="w-5 h-5" />}
                      label="حفظ إعدادات الحساب"
                      variant="save"
                      size="lg"
                    />
                  </div>
                )}
              </form>
            )}

            {/* SUB-PAGE: GENERAL SETTINGS */}
            {settingsSubPage === 'general_settings' && (
              <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-4 space-y-4 shadow-xs">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    {theme === 'dark' ? (
                      <Moon className="w-4 h-4 text-blue-400" />
                    ) : (
                      <Sun className="w-4 h-4 text-amber-500" />
                    )}
                    <span>المظهر العام ({theme === 'dark' ? 'ليلي' : 'نهاري'})</span>
                  </div>
                  <ToggleSwitch
                    checked={theme === 'dark'}
                    ariaLabel="تبديل المظهر العام"
                    onChange={(nextDark) => {
                      if ((nextDark && theme !== 'dark') || (!nextDark && theme !== 'light')) {
                        onToggleTheme();
                      }
                    }}
                  />
                </div>

                {/* Font Size */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-[#26262b]">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <TypeIcon className="w-4 h-4 text-blue-500" />
                    <span>
                      حجم الخط (
                      {(draftSettings.fontSizeScale || 'md') === 'sm'
                        ? 'صغير'
                        : (draftSettings.fontSizeScale || 'md') === 'lg'
                        ? 'كبير'
                        : 'متوسط'}
                      )
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'sm' as FontSizeScale, label: 'صغير' },
                        { id: 'md' as FontSizeScale, label: 'متوسط' },
                        { id: 'lg' as FontSizeScale, label: 'كبير' },
                      ]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const updated = { ...draftSettings, fontSizeScale: opt.id };
                          setDraftSettings(updated);
                          onUpdateSettings(updated);
                        }}
                        className={`min-h-[44px] rounded-xl border text-xs font-extrabold cursor-pointer ${
                          (draftSettings.fontSizeScale || 'md') === opt.id
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-slate-50 dark:bg-[#000000] border-slate-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Currency & Point Price */}
                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-[#26262b] text-xs">
                  <label className="block font-bold text-slate-600 dark:text-slate-300">
                    سعر النقطة الافتراضي
                    <input
                      type="number"
                      min={0}
                      step={250}
                      value={draftSettings.defaultPointPrice}
                      onChange={(e) => {
                        const updated = {
                          ...draftSettings,
                          defaultPointPrice: Math.max(0, Number(e.target.value)),
                        };
                        setDraftSettings(updated);
                        onUpdateSettings(updated);
                      }}
                      className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech font-bold"
                    />
                  </label>
                  <label className="block font-bold text-slate-600 dark:text-slate-300">
                    وحدة العملة
                    <input
                      type="text"
                      value={draftSettings.currencyLabel}
                      onChange={(e) => {
                        const updated = { ...draftSettings, currencyLabel: e.target.value };
                        setDraftSettings(updated);
                        onUpdateSettings(updated);
                      }}
                      className="w-full mt-1 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-slate-900 dark:text-white font-bold text-center"
                    />
                  </label>
                </div>

                {/* Trash Retention Days */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-[#26262b]">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    مدة الاحتفاظ بسلة المحذوفات ({trashRetentionDays} يوم)
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {([7, 30, 90] as TrashRetentionDays[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          saveTrashRetentionDays(d);
                          setTrashRetentionDays(d);
                        }}
                        className={`min-h-[44px] rounded-xl border text-xs font-mono-tech font-extrabold cursor-pointer ${
                          trashRetentionDays === d
                            ? 'bg-rose-600 border-rose-500 text-white'
                            : 'bg-slate-50 dark:bg-[#000000] border-slate-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {d} يوم
                      </button>
                    ))}
                  </div>
                </div>

                {/* Notifications Toggle + Icon-Only Test Push Button */}
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#26262b]">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Bell className="w-4 h-4 text-amber-500" />
                      <span>
                        إشعارات الطلبات والتنبيهات ({draftSettings.notificationsEnabled !== false ? 'مفعّلة' : 'متوقفة'})
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                      تنبيه فوري عند وصول طلبات أصحاب المنازل أو تحديثات الاشتراك
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <IconActionButton
                      icon={
                        sendingTestPush ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )
                      }
                      label="إشعار تجريبي لنفسي"
                      variant="primary"
                      disabled={sendingTestPush || !authUser}
                      onClick={async () => {
                        if (!authUser) {
                          setSettingsMsg('سجّل الدخول أولاً لإرسال إشعار تجريبي');
                          setSettingsMsgIsError(true);
                          window.setTimeout(() => setSettingsMsg(null), 3500);
                          return;
                        }
                        setSendingTestPush(true);
                        try {
                          const pushMod = await import('../services/pushNotifications');
                          const res = await pushMod.sendTestPushToSelf();
                          setSettingsMsg(res.message);
                          setSettingsMsgIsError(!res.ok);
                          if (res.ok) {
                            const notifMod = await import('../utils/notifications');
                            notifMod.playNotificationChime();
                          }
                        } catch {
                          setSettingsMsg('تعذر إرسال الإشعار التجريبي حالياً');
                          setSettingsMsgIsError(true);
                        } finally {
                          setSendingTestPush(false);
                          window.setTimeout(() => setSettingsMsg(null), 5000);
                        }
                      }}
                    />
                    <ToggleSwitch
                      checked={draftSettings.notificationsEnabled !== false}
                      disabled={pushToggleBusy}
                      ariaLabel="تفعيل أو إيقاف الإشعارات"
                      onChange={async (nextVal) => {
                        setPushToggleBusy(true);
                        try {
                          if (nextVal) {
                            if (authUser && emailVerified) {
                              const pushMod = await import('../services/pushNotifications');
                              const res = await pushMod.enableAndRegisterPushForUser(authUser.uid);
                              setSettingsMsg(res.message);
                              setSettingsMsgIsError(!res.ok && res.permission === 'denied');
                              if (res.ok) {
                                const notifMod = await import('../utils/notifications');
                                notifMod.playNotificationChime();
                              }
                            } else {
                              const mod = await import('../utils/notifications');
                              const perm = await mod.requestAppNotificationPermission();
                              if (perm === 'granted') {
                                mod.playNotificationChime();
                                setSettingsMsg(
                                  authUser
                                    ? 'تم تفعيل الإشعارات محلياً — فعّل بريدك الإلكتروني لحفظ رمز الجهاز سحابياً'
                                    : 'تم تفعيل الإشعارات بنجاح — سجّل الدخول لوصول الإشعارات الفورية'
                                );
                                setSettingsMsgIsError(false);
                              } else if (perm === 'denied') {
                                setSettingsMsg('اسمح بالإشعارات من إعدادات المتصفح/الهاتف — التنبيهات داخل البرنامج تبقى شغالة');
                                setSettingsMsgIsError(false);
                              } else {
                                setSettingsMsg('تم تفعيل التنبيهات داخل البرنامج');
                                setSettingsMsgIsError(false);
                              }
                            }
                          } else {
                            const pushMod = await import('../services/pushNotifications');
                            await pushMod.removeCurrentDevicePushToken(authUser?.uid);
                            setSettingsMsg('تم إيقاف الإشعارات الفورية وحذف رمز هذا الجهاز');
                            setSettingsMsgIsError(false);
                          }
                          const updated = { ...draftSettings, notificationsEnabled: nextVal };
                          setDraftSettings(updated);
                          onUpdateSettings(updated);
                        } finally {
                          setPushToggleBusy(false);
                          window.setTimeout(() => setSettingsMsg(null), 4500);
                        }
                      }}
                    />
                  </div>
                </div>

                {/* Paper Size & Quick FAB */}
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#26262b]">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    الزر العائم السريع
                  </div>
                  <ToggleSwitch
                    checked={draftSettings.showQuickFab !== false}
                    ariaLabel="إظهار أو إخفاء الزر العائم السريع"
                    onChange={(nextVal) => {
                      const updated = { ...draftSettings, showQuickFab: nextVal };
                      setDraftSettings(updated);
                      onUpdateSettings(updated);
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#26262b]">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    إعادة ترتيب الأقسام الافتراضي
                  </span>
                  <IconActionButton
                    icon={<RotateCcw className="w-5 h-5" />}
                    label="إعادة ترتيب الأقسام"
                    variant="warning"
                    onClick={resetOrder}
                  />
                </div>
              </div>
            )}

            {/* SUB-PAGE: BACKUP & RESTORE (Weekly Firebase Auto-Backup + Local JSON) */}
            {settingsSubPage === 'backup_restore' && (
              <div className="space-y-3">
                <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        النسخ الاحتياطي السحابي الأسبوعي
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {draftSettings.lastCloudBackupAt
                          ? `آخر نسخة: ${formatTime(draftSettings.lastCloudBackupAt)}`
                          : 'لم يتم إنشاء نسخة سحابية بعد'}
                      </div>
                    </div>
                    <ToggleSwitch
                      checked={draftSettings.weeklyAutoBackupEnabled !== false}
                      ariaLabel="تفعيل أو إيقاف النسخ الاحتياطي السحابي الأسبوعي"
                      onChange={(nextVal) => {
                        const updated = {
                          ...draftSettings,
                          weeklyAutoBackupEnabled: nextVal,
                        };
                        setDraftSettings(updated);
                        onUpdateSettings(updated);
                      }}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-[#26262b]">
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#000000]">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        حفظ سحابي الآن
                      </span>
                      <IconActionButton
                        icon={<CloudUpload className="w-5 h-5" />}
                        label="رفع نسخة احتياطية لحسابي"
                        variant="primary"
                        disabled={!authUser || !emailVerified || cloudBusy}
                        onClick={async () => {
                          if (!authUser || !emailVerified) return;
                          setCloudBusy(true);
                          try {
                            const res = await saveCloudBackupNow(authUser.uid);
                            setDraftSettings((s) => ({ ...s, lastCloudBackupAt: res.savedAt }));
                            setSettingsMsgIsError(false);
                            setSettingsMsg(`انحفظت نسخة سحابية (${res.itemCount} سجل)`);
                          } catch (err) {
                            setSettingsMsgIsError(true);
                            setSettingsMsg(err instanceof Error ? err.message : 'تعذر النسخ السحابي');
                          } finally {
                            setCloudBusy(false);
                            window.setTimeout(() => {
                              setSettingsMsg(null);
                              setSettingsMsgIsError(false);
                            }, 5000);
                          }
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#000000]">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        استعادة من الحساب
                      </span>
                      <IconActionButton
                        icon={<CloudDownload className="w-5 h-5" />}
                        label="استعادة النسخة السحابية"
                        variant="save"
                        disabled={!authUser || !emailVerified || cloudBusy}
                        onClick={async () => {
                          if (!authUser || !emailVerified) return;
                          setCloudBusy(true);
                          try {
                            const res = await restoreCloudBackup(authUser.uid);
                            setSettingsMsgIsError(false);
                            setSettingsMsg(`تم استعادة ${res.restoredKeys} سجل من حسابك`);
                            onBackupRestored?.();
                          } catch (err) {
                            setSettingsMsgIsError(true);
                            setSettingsMsg(err instanceof Error ? err.message : 'تعذر الاستعادة');
                          } finally {
                            setCloudBusy(false);
                            window.setTimeout(() => {
                              setSettingsMsg(null);
                              setSettingsMsgIsError(false);
                            }, 5000);
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-xs">
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    نسخ احتياطي محلي (ملف JSON)
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#000000]">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        تصدير ملف
                      </span>
                      <IconActionButton
                        icon={<Download className="w-5 h-5" />}
                        label="تصدير نسخة احتياطية"
                        variant="primary"
                        onClick={() => exportAllWorkshopBackup()}
                      />
                    </div>
                    <input
                      ref={backupInputRef}
                      type="file"
                      accept=".json,application/json"
                      onChange={handleRestoreBackup}
                      className="hidden"
                    />
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-[#000000]">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        استعادة ملف
                      </span>
                      <IconActionButton
                        icon={<Upload className="w-5 h-5" />}
                        label="استعادة من ملف JSON"
                        variant="save"
                        onClick={() => backupInputRef.current?.click()}
                      />
                    </div>
                  </div>
                </div>

                <PWAStatusSettingsCard />
              </div>
            )}

            {/* SUB-PAGE: CONTACT US */}
            {settingsSubPage === 'contact_us' && (() => {
              const rawPhone = CONTACT_PHONE.replace(/\D/g, '');
              const waNumber = rawPhone.startsWith('0')
                ? `964${rawPhone.slice(1)}`
                : rawPhone.startsWith('964')
                ? rawPhone
                : `964${rawPhone}`;
              return (
                <div className="space-y-3">
                  {/* Direct WhatsApp Contact Card */}
                  <div className="bg-white dark:bg-[#121215] border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-4 space-y-3 shadow-xs">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <MessageCircle className="w-6 h-6" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                          التواصل عبر الواتساب
                        </h3>
                        <p className="text-xs font-mono-tech font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                          {CONTACT_PHONE}
                        </p>
                      </div>
                    </div>
                    <a
                      href={`https://wa.me/${waNumber}?text=${encodeURIComponent(
                        `مرحباً، أتواصل معكم من تطبيق ${APP_NAME}`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>فتح محادثة واتساب الآن</span>
                    </a>
                  </div>

                  {/* In-App Message to Admin Panel */}
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setContactFeedback(null);
                      if (!authUser) {
                        setContactFeedback({
                          text: 'يرجى تسجيل الدخول أولاً لإرسال رسالة داخل التطبيق.',
                          isError: true,
                        });
                        return;
                      }
                      if (contactMessage.trim().length < 3) {
                        setContactFeedback({
                          text: 'اكتب نص الرسالة (3 أحرف على الأقل).',
                          isError: true,
                        });
                        return;
                      }
                      setContactBusy(true);
                      try {
                        await submitSupportMessage({
                          subject: contactSubject.trim() || 'استفسار عام',
                          message: contactMessage.trim(),
                          senderName:
                            draftSettings.ownerDisplayName ||
                            authUser.displayName ||
                            authUser.email?.split('@')[0] ||
                            'مستخدم',
                          senderPhone: contactPhone.trim(),
                        });
                        setContactSubject('');
                        setContactMessage('');
                        setContactFeedback({
                          text: 'تم إرسال رسالتك إلى لوحة المشرف بنجاح وسنرد عليك قريباً.',
                          isError: false,
                        });
                      } catch (err) {
                        setContactFeedback({
                          text:
                            err instanceof Error
                              ? err.message
                              : 'تعذر إرسال الرسالة حالياً — حاول لاحقاً.',
                          isError: true,
                        });
                      } finally {
                        setContactBusy(false);
                      }
                    }}
                    className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-xs"
                  >
                    <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                      <Send className="w-4 h-4 text-blue-500" />
                      <span>إرسال رسالة داخل التطبيق</span>
                    </div>

                    {!authUser && (
                      <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 p-3 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                          سجّل الدخول لإرسال رسالة تصل مباشرة إلى المشرف.
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await onSignInGoogle();
                            } catch {
                              // handled by parent
                            }
                          }}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-extrabold cursor-pointer"
                        >
                          دخول
                        </button>
                      </div>
                    )}

                    <input
                      type="text"
                      maxLength={100}
                      value={contactSubject}
                      onChange={(e) => setContactSubject(e.target.value)}
                      placeholder="الموضوع (مثلاً: اقتراح، مشكلة فنية، اشتراك)"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                    />

                    <input
                      type="tel"
                      maxLength={32}
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="رقم هاتفك للتواصل (اختياري)"
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500"
                    />

                    <textarea
                      rows={4}
                      maxLength={1000}
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="اكتب رسالتك هنا..."
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 resize-none"
                    />

                    {contactFeedback && (
                      <div
                        className={`rounded-xl px-3 py-2 text-xs font-bold border ${
                          contactFeedback.isError
                            ? 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {contactFeedback.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={contactBusy || !authUser}
                      className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      {contactBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>إرسال الرسالة للإدارة</span>
                    </button>
                  </form>
                </div>
              );
            })()}

            {/* SUB-PAGE: ABOUT */}
            {settingsSubPage === 'about' && (
              <div className="bg-white dark:bg-[#121215] border border-blue-100 dark:border-[#26262b] rounded-2xl p-6 text-center space-y-3 shadow-xs">
                <img
                  src={APP_LOGO_PATH}
                  alt={APP_NAME}
                  className="w-24 h-24 rounded-3xl object-cover mx-auto shadow-lg border border-blue-200/60 dark:border-[#26262b]"
                />
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                    {APP_NAME}
                  </h2>
                  <p className="text-sm font-bold text-blue-600 dark:text-blue-400">
                    {DEVELOPER_NAME}
                  </p>
                  {CONTACT_PHONE.trim() && (
                    <p className="text-xs font-mono-tech font-bold text-slate-600 dark:text-slate-300">
                      للتواصل: {CONTACT_PHONE.trim()}
                    </p>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
                  تطبيق هندسي وميداني شامل للكهربائيين والشركات وأصحاب المنازل، يعمل محلياً بدون إنترنت مع مزامنة ونسخ احتياطي اختياري.
                </p>
              </div>
            )}
          </section>
        )}
      </main>
      {cropModal && (
        <ImageCropModal
          imageSrc={cropModal.src}
          aspect={cropModal.kind}
          onConfirm={handleApplyCroppedImage}
          onCancel={() => setCropModal(null)}
        />
      )}
    </div>
  );
};
