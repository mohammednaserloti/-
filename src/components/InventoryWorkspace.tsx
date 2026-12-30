import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  FolderOpen,
  Link2,
  ListPlus,
  Minus,
  Package,
  PanelRightClose,
  Plus,
  Search,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Undo2,
  UserCheck,
  X,
} from 'lucide-react';
import { generateImportSuggestionsFromWorkspace } from '../data/inventoryCatalog';
import type {
  InventoryCategoryId,
  InventoryProjectLine,
  InventoryProjectList,
  InventoryUnit,
} from '../types/inventory';
import { exportReportRowsToPdf, shareReportRowsPdf } from '../utils/exportHelpers';
import {
  loadClientProfiles,
  saveClientProfiles,
  type SavedProjectMeta,
} from '../utils/projectStore';
import { stageItemForTrash } from '../utils/trashStaging';
import { useSubBackHandler } from '../utils/subBackRegistry';
import {
  loadSectionFilterState,
  loadSectionScroll,
  saveSectionFilterState,
  saveSectionScroll,
} from '../utils/navStack';
import { AppSelect } from './AppSelect';

const INVENTORY_PROJECTS_KEY = 'electrician_inventory_projects_v1';
const INVENTORY_FAV_PROJS_KEY = 'electrician_inventory_fav_projs_v1';
const INVENTORY_CUSTOM_MATS_KEY = 'electrician_inventory_custom_mats_v1';
const INVENTORY_PRESET_OVERRIDES_KEY = 'electrician_inventory_preset_overrides_v1';
const INVENTORY_HIDDEN_PRESETS_KEY = 'electrician_inventory_hidden_presets_v1';
const INVENTORY_CUSTOM_UNITS_KEY = 'electrician_inventory_custom_units_v1';

interface PresetOverride {
  name?: string;
  unit?: InventoryUnit;
  stage?: WorkStageId;
}

export type WorkStageId = 'ceiling' | 'wiring' | 'finishing';

interface StageMaterialPreset {
  id: string;
  name: string;
  stage: WorkStageId;
  category: InventoryCategoryId;
  unit: InventoryUnit;
  isCustom?: boolean;
}

const STAGE_META: Record<
  WorkStageId,
  { id: WorkStageId; label: string; shortLabel: string; categories: InventoryCategoryId[] }
> = {
  ceiling: {
    id: 'ceiling',
    label: '1. نشر السقف',
    shortLabel: 'نشر السقف',
    categories: ['pipes', 'boxes', 'earthing'],
  },
  wiring: {
    id: 'wiring',
    label: '2. التمديدات',
    shortLabel: 'التمديدات',
    categories: [
      'wires',
      'breakers',
      'panels',
      'telecom_cctv',
      'solar_materials',
      'consumables',
      'tools',
    ],
  },
  finishing: {
    id: 'finishing',
    label: '3. التشطيب والتقفيل',
    shortLabel: 'التشطيب',
    categories: ['points_switches', 'lighting', 'fans_cooling'],
  },
};

const STAGE_ORDER: WorkStageId[] = ['ceiling', 'wiring', 'finishing'];

function getStageForCategory(cat: InventoryCategoryId): WorkStageId {
  for (const sid of STAGE_ORDER) {
    if (STAGE_META[sid].categories.includes(cat)) return sid;
  }
  return 'wiring';
}

const ELECTRICIAN_PRESET_MATERIALS: StageMaterialPreset[] = [
  // Stage 1: نشر السقف
  { id: 'c_pipe_16', name: 'بوري سقف 16 ملم (خرطوم)', stage: 'ceiling', category: 'pipes', unit: 'لفة' },
  { id: 'c_pipe_20', name: 'بوري سقف 20 ملم (خرطوم)', stage: 'ceiling', category: 'pipes', unit: 'لفة' },
  { id: 'c_pipe_25', name: 'بوري سقف 25 ملم (رئيسي)', stage: 'ceiling', category: 'pipes', unit: 'لفة' },
  { id: 'c_pipe_32', name: 'بوري تغذية 32 ملم', stage: 'ceiling', category: 'pipes', unit: 'قطعة' },
  { id: 'c_box_oct', name: 'علبة سقف ثمانية / سبيشل', stage: 'ceiling', category: 'boxes', unit: 'قطعة' },
  { id: 'c_box_fan', name: 'علبة بانكة (مروحة) حديد', stage: 'ceiling', category: 'boxes', unit: 'قطعة' },
  { id: 'c_box_spot', name: 'علبة سبوت لايت / داون لايت', stage: 'ceiling', category: 'boxes', unit: 'قطعة' },
  { id: 'c_box_junc', name: 'بوكس تقسيم سقف', stage: 'ceiling', category: 'boxes', unit: 'قطعة' },
  { id: 'c_elbow_20', name: 'عكس / كوع بوري 20 ملم', stage: 'ceiling', category: 'pipes', unit: 'قطعة' },
  { id: 'c_wire_tie', name: 'سيم ربط / تيب عريض للسقف', stage: 'ceiling', category: 'pipes', unit: 'رول' },
  { id: 'c_earth_rod', name: 'سيخ تأريض نحاس + كلاب', stage: 'ceiling', category: 'earthing', unit: 'قطعة' },
  { id: 'c_box_7x7', name: 'علبة حائط 7×7 (مربع)', stage: 'ceiling', category: 'boxes', unit: 'قطعة' },
  { id: 'c_box_7x14', name: 'علبة حائط 7×14 (مزدوج)', stage: 'ceiling', category: 'boxes', unit: 'قطعة' },
  { id: 'c_box_panel', name: 'بوكس جوزة / لوحة توزيع (دفن)', stage: 'ceiling', category: 'boxes', unit: 'قطعة' },

  // Stage 2: التمديدات
  { id: 'w_1_5_red', name: 'واير 1.5 ملم² (حار / إنارة)', stage: 'wiring', category: 'wires', unit: 'لفة' },
  { id: 'w_1_5_blk', name: 'واير 1.5 ملم² (بارد / أسود)', stage: 'wiring', category: 'wires', unit: 'لفة' },
  { id: 'w_2_5_red', name: 'واير 2.5 ملم² (حار / مآخذ)', stage: 'wiring', category: 'wires', unit: 'لفة' },
  { id: 'w_2_5_blk', name: 'واير 2.5 ملم² (بارد)', stage: 'wiring', category: 'wires', unit: 'لفة' },
  { id: 'w_2_5_gnd', name: 'واير تأريض 2.5 ملم² (أخضر/أصفر)', stage: 'wiring', category: 'wires', unit: 'لفة' },
  { id: 'w_4_red', name: 'واير 4 ملم² (سبلت / سخان)', stage: 'wiring', category: 'wires', unit: 'لفة' },
  { id: 'w_6_red', name: 'واير 6 ملم² (تغذية / طباخ)', stage: 'wiring', category: 'wires', unit: 'لفة' },
  { id: 'w_10_cab', name: 'كيبل 10 ملم² رئيسي', stage: 'wiring', category: 'wires', unit: 'متر' },
  { id: 'w_16_cab', name: 'كيبل 16 ملم² رئيسي', stage: 'wiring', category: 'wires', unit: 'متر' },
  { id: 'w_cat6', name: 'كيبل نت CAT6', stage: 'wiring', category: 'telecom_cctv', unit: 'متر' },
  { id: 'w_dish', name: 'كيبل ستلايت RG6', stage: 'wiring', category: 'telecom_cctv', unit: 'متر' },
  { id: 'w_cctv', name: 'كيبل كاميرات', stage: 'wiring', category: 'telecom_cctv', unit: 'متر' },
  { id: 'w_tape', name: 'لاصق عازل (تيب كهرباء)', stage: 'wiring', category: 'consumables', unit: 'رول' },
  { id: 'w_wire_nut', name: 'كونكتر / واير نت ربط', stage: 'wiring', category: 'consumables', unit: 'علبة' },
  { id: 'w_clip', name: 'قفيص / كليبسات كيبل', stage: 'wiring', category: 'consumables', unit: 'علبة' },
  { id: 'w_steel', name: 'سبرنغ سحب أسلاك (سوستة)', stage: 'wiring', category: 'tools', unit: 'قطعة' },
  { id: 'w_br_16', name: 'جوزة 16A (إنارة)', stage: 'wiring', category: 'breakers', unit: 'قطعة' },
  { id: 'w_br_20', name: 'جوزة 20A (مآخذ)', stage: 'wiring', category: 'breakers', unit: 'قطعة' },
  { id: 'w_br_25', name: 'جوزة 25A / 32A (سبلت / كيزر)', stage: 'wiring', category: 'breakers', unit: 'قطعة' },
  { id: 'w_br_40', name: 'جوزة 40A / 63A (رئيسية)', stage: 'wiring', category: 'breakers', unit: 'قطعة' },
  { id: 'w_rcd', name: 'قاطع حماية إيرث ليكج (RCD/RCBO)', stage: 'wiring', category: 'breakers', unit: 'قطعة' },
  { id: 'w_ch_over', name: 'چنج أوفر (تحويل وطنية/مولدة)', stage: 'wiring', category: 'panels', unit: 'قطعة' },
  { id: 'w_phase_p', name: 'جهاز حماية فولتية / تايمر', stage: 'wiring', category: 'panels', unit: 'قطعة' },

  // Stage 3: التشطيب والتقفيل
  { id: 'f_sw_1', name: 'دكمة إنارة مفردة (1 كنج)', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
  { id: 'f_sw_2', name: 'دكمة إنارة مزدوجة (2 كنج)', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
  { id: 'f_sw_3', name: 'دكمة إنارة ثلاثية (3 كنج)', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
  { id: 'f_sw_dim', name: 'دكمة طرف سلم (ديركتر)', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
  { id: 'f_sock_13', name: 'مأخذ (نقطة) 13A مع دكمة', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
  { id: 'f_sock_20', name: 'مأخذ 20A (كيزر / سبلت)', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
  { id: 'f_sock_45', name: 'سويتش طباخ 45A', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
  { id: 'f_sock_tv', name: 'نقطة ستلايت / إنترنت', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
  { id: 'f_spot', name: 'سبوت لايت LED', stage: 'finishing', category: 'lighting', unit: 'قطعة' },
  { id: 'f_panel_led', name: 'بنل لايت سقف LED', stage: 'finishing', category: 'lighting', unit: 'قطعة' },
  { id: 'f_hidden_led', name: 'شريط إنارة مخفية (ليد بروفايل)', stage: 'finishing', category: 'lighting', unit: 'متر' },
  { id: 'f_trf', name: 'محولة إنارة مخفية / درايفر', stage: 'finishing', category: 'lighting', unit: 'قطعة' },
  { id: 'f_ext_lamp', name: 'إنارة خارجية / جدارية', stage: 'finishing', category: 'lighting', unit: 'قطعة' },
  { id: 'f_fan_ceil', name: 'بانكة سقفية (مروحة)', stage: 'finishing', category: 'fans_cooling', unit: 'قطعة' },
  { id: 'f_fan_exh', name: 'مفرغة هواء (حمام/مطبخ)', stage: 'finishing', category: 'fans_cooling', unit: 'قطعة' },
  { id: 'f_chime', name: 'جرس منزل / إنتركوم', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
  { id: 'f_bell_sw', name: 'دكمة جرس خارجية ضد الماء', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
  { id: 'f_cover_face', name: 'غطاء / وجه ديكور إضافي', stage: 'finishing', category: 'points_switches', unit: 'قطعة' },
];

const UNIT_OPTIONS: { value: InventoryUnit; label: string }[] = [
  { value: 'قطعة', label: 'قطعة' },
  { value: 'لفة', label: 'لفة' },
  { value: 'متر', label: 'متر' },
  { value: 'رول', label: 'رول' },
  { value: 'علبة', label: 'علبة' },
];

interface InventoryWorkspaceProps {
  savedProjects: SavedProjectMeta[];
  favoriteProjectIds?: string[];
  onToggleFavoriteProject?: (projectId: string) => void;
  trashCount?: number;
  onOpenTrash?: () => void;
  reloadNonce?: number;
  initialProjectId?: string | null;
  onClearInitialProjectId?: () => void;
  onReturnToCaller?: () => void;
}

function loadInventoryProjects(): InventoryProjectList[] {
  try {
    const raw = localStorage.getItem(INVENTORY_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadInventoryFavIds(): string[] {
  try {
    const raw = localStorage.getItem(INVENTORY_FAV_PROJS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadCustomMaterials(): StageMaterialPreset[] {
  try {
    const raw = localStorage.getItem(INVENTORY_CUSTOM_MATS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadPresetOverrides(): Record<string, PresetOverride> {
  try {
    const raw = localStorage.getItem(INVENTORY_PRESET_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadHiddenPresetIds(): string[] {
  try {
    const raw = localStorage.getItem(INVENTORY_HIDDEN_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadCustomUnits(): string[] {
  try {
    const raw = localStorage.getItem(INVENTORY_CUSTOM_UNITS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const InventoryWorkspace: React.FC<InventoryWorkspaceProps> = ({
  savedProjects,
  reloadNonce = 0,
  initialProjectId = null,
  onClearInitialProjectId,
  onReturnToCaller,
}) => {
  const [projects, setProjects] = useState<InventoryProjectList[]>(loadInventoryProjects);
  const [favIds, setFavIds] = useState<string[]>(loadInventoryFavIds);
  const [customMats, setCustomMats] = useState<StageMaterialPreset[]>(loadCustomMaterials);
  const [presetOverrides, setPresetOverrides] = useState<Record<string, PresetOverride>>(loadPresetOverrides);
  const [hiddenPresetIds, setHiddenPresetIds] = useState<string[]>(loadHiddenPresetIds);
  const [customUnits, setCustomUnits] = useState<string[]>(loadCustomUnits);
  const [newUnitInput, setNewUnitInput] = useState('');

  const [screenMode, setScreenMode] = useState<'list' | 'editor'>('list');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [draftProject, setDraftProject] = useState<InventoryProjectList | null>(null);
  const [activeStage, setActiveStage] = useState<WorkStageId>(() =>
    loadSectionFilterState<WorkStageId>('inventory_stage', 'ceiling')
  );
  const [showDrawer, setShowDrawer] = useState(false);

  const [listSearch, setListSearch] = useState(() =>
    loadSectionFilterState<string>('inventory_search', '')
  );
  const [drawerSearch, setDrawerSearch] = useState('');
  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const launchedFromExternalRef = useRef(false);

  // New / Edit customer file modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCustomer, setNewCustomer] = useState('');
  const [editingListId, setEditingListId] = useState<string | null>(null);

  // Linking customer inline dropdown on list view
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [newLinkName, setNewLinkName] = useState('');

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState<InventoryProjectList | null>(null);

  // Exit confirm (editor -> list only!)
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [editorSavedSnapshot, setEditorSavedSnapshot] = useState<string>('');

  // Undo stack inside editor
  const [undoStack, setUndoStack] = useState<InventoryProjectLine[][]>([]);

  // Add / Edit custom material inside drawer
  const [showAddMatForm, setShowAddMatForm] = useState(false);
  const [editingCustomMatId, setEditingCustomMatId] = useState<string | null>(null);
  const [matName, setMatName] = useState('');
  const [matUnit, setMatUnit] = useState<InventoryUnit>('قطعة');
  const [matStage, setMatStage] = useState<WorkStageId>('ceiling');

  // Edit line modal inside checklist
  const [editingLine, setEditingLine] = useState<InventoryProjectLine | null>(null);
  const [editLineName, setEditLineName] = useState('');
  const [editLineQty, setEditLineQty] = useState('1');
  const [editLineUnit, setEditLineUnit] = useState<InventoryUnit>('قطعة');
  const [editLineStage, setEditLineStage] = useState<WorkStageId>('ceiling');

  // Toast message
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2200);
  };

  // Reload if Recycle Bin restored an inventory item
  useEffect(() => {
    if (reloadNonce > 0) {
      setProjects(loadInventoryProjects());
    }
  }, [reloadNonce]);

  const didMountInvSaveRef = useRef(false);
  useEffect(() => {
    try {
      localStorage.setItem(INVENTORY_PROJECTS_KEY, JSON.stringify(projects));
    } catch {
      // ignore
    }
  }, [projects]);

  useEffect(() => {
    try {
      localStorage.setItem(INVENTORY_FAV_PROJS_KEY, JSON.stringify(favIds));
    } catch {
      // ignore
    }
  }, [favIds]);

  useEffect(() => {
    try {
      localStorage.setItem(INVENTORY_CUSTOM_MATS_KEY, JSON.stringify(customMats));
    } catch {
      // ignore
    }
  }, [customMats]);

  useEffect(() => {
    try {
      localStorage.setItem(INVENTORY_PRESET_OVERRIDES_KEY, JSON.stringify(presetOverrides));
    } catch {
      // ignore
    }
  }, [presetOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(INVENTORY_HIDDEN_PRESETS_KEY, JSON.stringify(hiddenPresetIds));
    } catch {
      // ignore
    }
  }, [hiddenPresetIds]);

  useEffect(() => {
    try {
      localStorage.setItem(INVENTORY_CUSTOM_UNITS_KEY, JSON.stringify(customUnits));
    } catch {
      // ignore
    }
  }, [customUnits]);

  useEffect(() => {
    saveSectionFilterState('inventory_search', listSearch);
  }, [listSearch]);

  useEffect(() => {
    saveSectionFilterState('inventory_stage', activeStage);
  }, [activeStage]);

  useEffect(() => {
    if (screenMode === 'list' && listScrollRef.current) {
      listScrollRef.current.scrollTop = loadSectionScroll('inventory_list');
    }
  }, [screenMode]);

  useEffect(() => {
    if (!initialProjectId) return;
    const latest = loadInventoryProjects();
    setProjects(latest);
    const target = latest.find((p) => p.id === initialProjectId);
    if (target) {
      launchedFromExternalRef.current = true;
      setActiveProjectId(target.id);
      setEditorSavedSnapshot(JSON.stringify(target));
      setUndoStack([]);
      setShowDrawer(false);
      setScreenMode('editor');
    }
    onClearInitialProjectId?.();
  }, [initialProjectId, onClearInitialProjectId]);

  const activeProject = useMemo(() => {
    if (draftProject && draftProject.id === activeProjectId) return draftProject;
    return projects.find((p) => p.id === activeProjectId) ?? null;
  }, [projects, activeProjectId, draftProject]);

  const updateActiveProject = (
    updater: (p: InventoryProjectList) => InventoryProjectList
  ) => {
    if (!activeProjectId) return;
    if (draftProject && draftProject.id === activeProjectId) {
      setDraftProject((prev) => (prev ? updater(prev) : prev));
    } else {
      setProjects((prev) => prev.map((p) => (p.id === activeProjectId ? updater(p) : p)));
    }
  };

  const savedClientNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of loadClientProfiles()) {
      if (c.nameAr.trim()) set.add(c.nameAr.trim());
    }
    for (const p of savedProjects) {
      if (p.customerName?.trim()) set.add(p.customerName.trim());
    }
    for (const ip of projects) {
      if (ip.customerName?.trim()) set.add(ip.customerName.trim());
    }
    return Array.from(set);
  }, [savedProjects, projects, linkingId, showNewModal]);

  const unitOptions = useMemo(() => {
    const merged: { value: string; label: string }[] = [...UNIT_OPTIONS];
    for (const u of customUnits) {
      const clean = u.trim();
      if (clean && !merged.some((o) => o.value === clean)) {
        merged.push({ value: clean, label: clean });
      }
    }
    return merged;
  }, [customUnits]);

  const handleAddCustomUnit = (onSelect?: (u: InventoryUnit) => void) => {
    const clean = newUnitInput.trim();
    if (!clean) return;
    if (!unitOptions.some((o) => o.value === clean)) {
      setCustomUnits((prev) => [...prev, clean]);
    }
    onSelect?.(clean as InventoryUnit);
    setNewUnitInput('');
    showToast(`تمت إضافة نوع «${clean}»`);
  };

  const allMaterials = useMemo(() => {
    const hiddenSet = new Set(hiddenPresetIds);
    const activePresets = ELECTRICIAN_PRESET_MATERIALS.filter(
      (m) => !hiddenSet.has(m.id)
    ).map((m) => {
      const ov = presetOverrides[m.id];
      if (!ov) return m;
      const nextStage = ov.stage ?? m.stage;
      const nextCat: InventoryCategoryId =
        ov.stage && ov.stage !== m.stage
          ? nextStage === 'ceiling'
            ? 'pipes'
            : nextStage === 'finishing'
            ? 'points_switches'
            : 'wires'
          : m.category;
      return {
        ...m,
        name: ov.name ?? m.name,
        unit: ov.unit ?? m.unit,
        stage: nextStage,
        category: nextCat,
      };
    });
    return [...customMats, ...activePresets];
  }, [customMats, presetOverrides, hiddenPresetIds]);

  const drawerMaterials = useMemo(() => {
    const q = drawerSearch.trim().toLowerCase();
    return allMaterials.filter((m) => {
      if (q) {
        return m.name.toLowerCase().includes(q);
      }
      return m.stage === activeStage;
    });
  }, [allMaterials, activeStage, drawerSearch]);

  const activeStageLines = useMemo(() => {
    if (!activeProject) return [];
    return activeProject.lines.filter(
      (line) => getStageForCategory(line.category) === activeStage
    );
  }, [activeProject, activeStage]);

  const projectContentFingerprint = (p: InventoryProjectList) =>
    JSON.stringify({
      projectName: p.projectName,
      customerName: p.customerName ?? '',
      lines: p.lines,
    });

  const isEditorDirty = useMemo(() => {
    if (!activeProject || !editorSavedSnapshot) return false;
    return projectContentFingerprint(activeProject) !== editorSavedSnapshot;
  }, [activeProject, editorSavedSnapshot]);

  const filteredProjects = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    const sorted = [...projects].sort((a, b) => {
      const af = favIds.includes(a.id) ? 1 : 0;
      const bf = favIds.includes(b.id) ? 1 : 0;
      if (af !== bf) return bf - af;
      return String(b.updatedAt).localeCompare(String(a.updatedAt));
    });
    if (!q) return sorted;
    return sorted.filter(
      (p) =>
        p.projectName.toLowerCase().includes(q) ||
        (p.customerName ?? '').toLowerCase().includes(q)
    );
  }, [projects, favIds, listSearch]);

  const ensureClientSaved = (rawName: string) => {
    const clean = rawName.trim();
    if (!clean) return;
    const existing = loadClientProfiles();
    if (!existing.some((c) => c.nameAr.trim() === clean)) {
      saveClientProfiles([
        { id: `cli_${Date.now()}`, nameAr: clean, updatedAt: Date.now() },
        ...existing,
      ]);
    }
  };

  const handleOpenFile = (proj: InventoryProjectList) => {
    setDraftProject(null);
    setActiveProjectId(proj.id);
    setEditorSavedSnapshot(projectContentFingerprint(proj));
    setUndoStack([]);
    setActiveStage('ceiling');
    setShowDrawer(false);
    setScreenMode('editor');
  };

  const handleCreateQuickInventory = () => {
    const dateLabel = new Date().toLocaleDateString('ar-IQ');
    const created: InventoryProjectList = {
      id: `inv_proj_${Date.now()}`,
      projectName: `جرد مواد - ${dateLabel}`,
      wastePercent: 0,
      lines: [],
      updatedAt: new Date().toISOString(),
    };
    // Keep as unsaved draft — do NOT persist to projects unless user modifies and confirms saving
    setDraftProject(created);
    setActiveProjectId(created.id);
    setEditorSavedSnapshot(projectContentFingerprint(created));
    setUndoStack([]);
    setActiveStage('ceiling');
    setShowAddMatForm(false);
    setShowDrawer(true);
    setScreenMode('editor');
  };

  const handleRequestExitEditor = () => {
    if (editingLine) {
      setEditingLine(null);
      return;
    }
    if (showDrawer) {
      setShowDrawer(false);
      return;
    }
    if (isEditorDirty) {
      setShowExitConfirm(true);
      return;
    }
    // No changes made — discard empty/unmodified draft without saving
    if (draftProject && draftProject.id === activeProjectId) {
      setDraftProject(null);
    }
    if (launchedFromExternalRef.current && onReturnToCaller) {
      launchedFromExternalRef.current = false;
      onReturnToCaller();
      return;
    }
    setScreenMode('list');
    setActiveProjectId(null);
  };

  useSubBackHandler(
    screenMode === 'editor' ||
      showDrawer ||
      showNewModal ||
      showExitConfirm ||
      Boolean(editingLine) ||
      Boolean(deleteTarget) ||
      Boolean(linkingId),
    () => {
      if (editingLine) {
        setEditingLine(null);
        return;
      }
      if (deleteTarget) {
        setDeleteTarget(null);
        return;
      }
      if (showExitConfirm) {
        setShowExitConfirm(false);
        return;
      }
      if (showNewModal) {
        setShowNewModal(false);
        setEditingListId(null);
        return;
      }
      if (linkingId) {
        setLinkingId(null);
        setNewLinkName('');
        return;
      }
      if (showDrawer) {
        setShowDrawer(false);
        return;
      }
      handleRequestExitEditor();
    }
  );

  const pushUndo = (lines: InventoryProjectLine[]) => {
    setUndoStack((prev) => [...prev.slice(-19), lines.map((l) => ({ ...l }))]);
  };

  const handleUndo = () => {
    if (!activeProject || undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    updateActiveProject((p) => ({
      ...p,
      lines: previous,
      updatedAt: new Date().toISOString(),
    }));
  };

  const toggleFav = (id: string) => {
    setFavIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev]
    );
  };

  const handleSaveNewOrEditFile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim() || newCustomer.trim();
    if (!cleanName) return;
    const cleanCustomer = newCustomer.trim() || undefined;
    if (cleanCustomer) ensureClientSaved(cleanCustomer);

    if (editingListId) {
      setProjects((prev) =>
        prev.map((p) =>
          p.id === editingListId
            ? {
                ...p,
                projectName: cleanName,
                customerName: cleanCustomer,
                updatedAt: new Date().toISOString(),
              }
            : p
        )
      );
      showToast('تم تعديل اسم الملف');
      setShowNewModal(false);
      setEditingListId(null);
      setNewName('');
      setNewCustomer('');
      return;
    }

    const created: InventoryProjectList = {
      id: `inv_proj_${Date.now()}`,
      projectName: cleanName,
      customerName: cleanCustomer,
      wastePercent: 0,
      lines: [],
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [created, ...prev]);
    setShowNewModal(false);
    setNewName('');
    setNewCustomer('');
    setActiveProjectId(created.id);
    setEditorSavedSnapshot(JSON.stringify(created));
    setUndoStack([]);
    setActiveStage('ceiling');
    setShowDrawer(true);
    setScreenMode('editor');
  };

  const handleQuickAddMaterial = (mat: StageMaterialPreset) => {
    if (!activeProject) return;
    pushUndo(activeProject.lines);
    updateActiveProject((p) => {
      const existingIdx = p.lines.findIndex(
        (l) => l.name === mat.name && getStageForCategory(l.category) === mat.stage
      );
      let nextLines: InventoryProjectLine[];
      if (existingIdx >= 0) {
        nextLines = p.lines.map((l, idx) =>
          idx === existingIdx
            ? {
                ...l,
                baseQty: l.baseQty + 1,
                finalQty: l.finalQty + 1,
              }
            : l
        );
      } else {
        nextLines = [
          {
            id: `line_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            itemId: mat.id,
            name: mat.name,
            category: mat.category,
            unit: mat.unit,
            baseQty: 1,
            wastePercentApplied: 0,
            finalQty: 1,
            disbursedQty: 0,
            source: 'manual',
          },
          ...p.lines,
        ];
      }
      return { ...p, lines: nextLines, updatedAt: new Date().toISOString() };
    });
    showToast(`+1 ${mat.name}`);
  };

  const handleAdjustLineQty = (lineId: string, delta: number) => {
    if (!activeProject) return;
    pushUndo(activeProject.lines);
    updateActiveProject((p) => ({
      ...p,
      updatedAt: new Date().toISOString(),
      lines: p.lines.map((l) => {
        if (l.id !== lineId) return l;
        const nextQty = Math.max(1, l.finalQty + delta);
        return { ...l, baseQty: nextQty, finalQty: nextQty };
      }),
    }));
  };

  const handleToggleLineDone = (lineId: string) => {
    if (!activeProject) return;
    pushUndo(activeProject.lines);
    updateActiveProject((p) => ({
      ...p,
      updatedAt: new Date().toISOString(),
      lines: p.lines.map((l) => {
        if (l.id !== lineId) return l;
        const isDone = l.disbursedQty >= l.finalQty;
        return { ...l, disbursedQty: isDone ? 0 : l.finalQty };
      }),
    }));
  };

  const handleRemoveLine = (lineId: string) => {
    if (!activeProject) return;
    pushUndo(activeProject.lines);
    updateActiveProject((p) => ({
      ...p,
      updatedAt: new Date().toISOString(),
      lines: p.lines.filter((l) => l.id !== lineId),
    }));
  };

  const handleOpenEditLine = (line: InventoryProjectLine) => {
    setEditingLine(line);
    setEditLineName(line.name);
    setEditLineQty(String(line.finalQty));
    setEditLineUnit(line.unit);
    setEditLineStage(getStageForCategory(line.category));
  };

  const handleSaveEditedLine = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !editingLine) return;
    const cleanName = editLineName.trim();
    if (!cleanName) return;
    const qty = Math.max(1, Number(editLineQty) || 1);
    const cat: InventoryCategoryId =
      editLineStage === 'ceiling'
        ? 'pipes'
        : editLineStage === 'finishing'
        ? 'points_switches'
        : 'wires';
    pushUndo(activeProject.lines);
    updateActiveProject((p) => ({
      ...p,
      updatedAt: new Date().toISOString(),
      lines: p.lines.map((l) =>
        l.id === editingLine.id
          ? {
              ...l,
              name: cleanName,
              unit: editLineUnit,
              baseQty: qty,
              finalQty: qty,
              category:
                getStageForCategory(l.category) === editLineStage ? l.category : cat,
            }
          : l
      ),
    }));
    setEditingLine(null);
    showToast('تم تعديل المادة');
  };

  const handleAddCustomMat = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = matName.trim();
    if (!clean) return;
    const cat: InventoryCategoryId =
      matStage === 'ceiling' ? 'pipes' : matStage === 'finishing' ? 'points_switches' : 'wires';
    if (editingCustomMatId) {
      const isCustom = customMats.some((m) => m.id === editingCustomMatId);
      if (isCustom) {
        setCustomMats((prev) =>
          prev.map((m) =>
            m.id === editingCustomMatId
              ? { ...m, name: clean, unit: matUnit, stage: matStage, category: cat }
              : m
          )
        );
      } else {
        setPresetOverrides((prev) => ({
          ...prev,
          [editingCustomMatId]: { name: clean, unit: matUnit, stage: matStage },
        }));
      }
      setEditingCustomMatId(null);
      setMatName('');
      setShowAddMatForm(false);
      showToast('تم تعديل المادة بنجاح');
      return;
    }
    const created: StageMaterialPreset = {
      id: `custom_mat_${Date.now()}`,
      name: clean,
      stage: matStage,
      category: cat,
      unit: matUnit,
      isCustom: true,
    };
    setCustomMats((prev) => [created, ...prev]);
    handleQuickAddMaterial(created);
    setMatName('');
    setShowAddMatForm(false);
  };

  const handleDeleteCustomMat = (matId: string) => {
    const isCustom = customMats.some((m) => m.id === matId);
    if (isCustom) {
      setCustomMats((prev) => prev.filter((m) => m.id !== matId));
    } else {
      setHiddenPresetIds((prev) => (prev.includes(matId) ? prev : [...prev, matId]));
    }
    showToast('تم حذف المادة من القائمة');
  };

  const handleSmartImport = () => {
    if (!activeProject) return;
    const suggestions = generateImportSuggestionsFromWorkspace([]);
    if (suggestions.length === 0) {
      showToast('ماكو مواد مستوردة من النقاط أو السقف بعد');
      return;
    }
    pushUndo(activeProject.lines);
    const added: InventoryProjectLine[] = suggestions.map((s) => ({
      id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: s.name,
      category: s.category,
      unit: s.unit,
      baseQty: Math.max(1, Math.round(s.qty)),
      wastePercentApplied: 0,
      finalQty: Math.max(1, Math.round(s.qty)),
      disbursedQty: 0,
      source: s.source,
    }));
    updateActiveProject((p) => ({
      ...p,
      lines: [...added, ...p.lines],
      updatedAt: new Date().toISOString(),
    }));
    showToast(`تم استيراد ${added.length} مادة بنجاح`);
  };

  const handleLinkCustomer = (projId: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    ensureClientSaved(clean);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projId
          ? { ...p, customerName: clean, updatedAt: new Date().toISOString() }
          : p
      )
    );
    setLinkingId(null);
    setNewLinkName('');
    showToast(`تم الربط باسم «${clean}»`);
  };

  const handleConfirmDeleteProject = () => {
    if (!deleteTarget) return;
    stageItemForTrash({
      originalId: deleteTarget.id,
      itemName: deleteTarget.projectName,
      itemType: 'inventory_item',
      sourceSection: 'inventory',
      locationLabel: deleteTarget.customerName || 'جرد المواد',
      payload: deleteTarget,
    });
    setProjects((prev) => prev.filter((p) => p.id !== deleteTarget.id));
    setFavIds((prev) => prev.filter((x) => x !== deleteTarget.id));
    setDeleteTarget(null);
    showToast('تم حذف الملف');
  };

  const buildPdfPayload = () => {
    if (!activeProject) return null;
    // Requirement 3: Do NOT record work stage/type (نشر/تمديد/تشطيب) beside each material
    const rows = activeProject.lines.map((l) => ({
      label: l.name,
      detail: l.disbursedQty >= l.finalQty ? 'تم التجهيز' : 'مطلوب',
      value: `${l.finalQty} ${l.unit}`,
    }));
    const cards = [
      { label: 'إجمالي البنود', value: `${activeProject.lines.length} بند`, tone: 'blue' as const },
      {
        label: 'المُجهّز',
        value: `${activeProject.lines.filter((l) => l.disbursedQty >= l.finalQty).length} بند`,
        tone: 'emerald' as const,
      },
      {
        label: 'المتبقي',
        value: `${activeProject.lines.filter((l) => l.disbursedQty < l.finalQty).length} بند`,
        tone: 'amber' as const,
      },
    ];
    return {
      title: `جرد مواد — ${activeProject.projectName}`,
      subtitle: activeProject.customerName
        ? `الزبون: ${activeProject.customerName} · إجمالي البنود: ${activeProject.lines.length}`
        : `إجمالي البنود: ${activeProject.lines.length}`,
      rows,
      cards,
    };
  };

  const handleDownloadPdf = () => {
    const data = buildPdfPayload();
    if (!data) return;
    exportReportRowsToPdf(data.title, data.subtitle, data.rows, data.cards);
    showToast('تم تنزيل ملف PDF بنجاح');
  };

  const handleSharePdf = async () => {
    const data = buildPdfPayload();
    if (!data) return;
    const res = await shareReportRowsPdf(data.title, data.subtitle, data.rows, data.cards);
    showToast(res === 'shared' ? 'تم فتح المشاركة بنجاح' : 'تم تنزيل ملف PDF بنجاح');
  };

  // ================= VIEW 1: SAVED CUSTOMER FILES LIST =================
  if (screenMode === 'list') {
    return (
      <div
        ref={listScrollRef}
        onScroll={(e) => saveSectionScroll('inventory_list', e.currentTarget.scrollTop)}
        className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#000000] text-slate-900 dark:text-slate-100 overflow-y-auto"
      >
        <div className="max-w-2xl w-full mx-auto px-3 sm:px-5 py-4 pb-20 space-y-3">
          {/* Compact Single Row Search + (+) Add Customer */}
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 px-3 h-10 rounded-xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] shadow-xs">
              <Search className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <input
                type="text"
                value={listSearch}
                onChange={(e) => setListSearch(e.target.value)}
                placeholder="ابحث باسم الزبون أو الموقع..."
                className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm font-bold text-slate-900 dark:text-white focus:outline-none"
              />
              {listSearch && (
                <button
                  type="button"
                  onClick={() => setListSearch('')}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleCreateQuickInventory}
              title="إنشاء جرد جديد"
              aria-label="جرد جديد"
              className="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center shadow-md shrink-0 cursor-pointer active:scale-95 transition-transform"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-8 text-center space-y-3 shadow-sm">
              <Package className="w-11 h-11 text-blue-500/70 mx-auto" />
              <div className="space-y-1">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  ماكو ملفات جرد للزبائن بعد
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  اضغط على (+) لفتح واجهة الجرد وتجهيز مواد السقف والتمديدات والتشطيب بسرعة.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateQuickInventory}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>بدء جرد جديد</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredProjects.map((proj) => {
                const isFav = favIds.includes(proj.id);
                const isLinking = linkingId === proj.id;
                const cCount = proj.lines.filter(
                  (l) => getStageForCategory(l.category) === 'ceiling'
                ).length;
                const wCount = proj.lines.filter(
                  (l) => getStageForCategory(l.category) === 'wiring'
                ).length;
                const fCount = proj.lines.filter(
                  (l) => getStageForCategory(l.category) === 'finishing'
                ).length;

                return (
                  <div key={proj.id} className="space-y-1.5">
                    <div
                      onClick={() => handleOpenFile(proj)}
                      className="rounded-2xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] p-3.5 shadow-xs hover:border-blue-500/70 transition-colors cursor-pointer space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <FolderOpen className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                            <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {proj.projectName}
                            </span>
                            {isFav && (
                              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                            {proj.customerName && (
                              <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-bold">
                                <UserCheck className="w-3 h-3" />
                                <span>{proj.customerName}</span>
                              </span>
                            )}
                            <span>سقف {cCount}</span>
                            <span>·</span>
                            <span>تمديدات {wCount}</span>
                            <span>·</span>
                            <span>تشطيب {fCount}</span>
                          </div>
                        </div>

                        {/* Single-Row Icon Actions */}
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setLinkingId(isLinking ? null : proj.id);
                              setNewLinkName('');
                            }}
                            title="ربط باسم زبون محفوظ أو جديد"
                            className={`w-8 h-8 rounded-xl border flex items-center justify-center cursor-pointer ${
                              isLinking || proj.customerName
                                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400 text-blue-600 dark:text-blue-300'
                                : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <Link2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingListId(proj.id);
                              setNewName(proj.projectName);
                              setNewCustomer(proj.customerName ?? '');
                              setShowNewModal(true);
                            }}
                            title="تعديل الاسم"
                            className="w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-blue-600 dark:text-blue-400 flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFav(proj.id)}
                            title={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                            className="w-8 h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-[#222226] flex items-center justify-center cursor-pointer"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                isFav ? 'text-amber-400 fill-amber-400' : 'text-slate-400'
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(proj)}
                            title="حذف الملف"
                            className="w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Inline Link Client Picker (with Add New Name!) */}
                    {isLinking && (
                      <div className="rounded-2xl bg-white dark:bg-[#121215] border border-blue-300 dark:border-blue-500/50 p-3 shadow-lg space-y-2.5 animate-popover-in">
                        <div className="flex items-center justify-between text-xs font-extrabold text-slate-800 dark:text-slate-100">
                          <span>ربط «{proj.projectName}» باسم زبون</span>
                          <button
                            type="button"
                            onClick={() => {
                              setLinkingId(null);
                              setNewLinkName('');
                            }}
                            className="p-1 text-slate-400 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {savedClientNames.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                            {savedClientNames.map((cname) => (
                              <button
                                key={cname}
                                type="button"
                                onClick={() => handleLinkCustomer(proj.id, cname)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                  proj.customerName === cname
                                    ? 'bg-blue-600 border-blue-500 text-white'
                                    : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {cname}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="pt-2 border-t border-blue-200/70 dark:border-[#26262b] space-y-1.5">
                          <span className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {savedClientNames.length === 0
                              ? 'ماكو أسماء محفوظة — ضيف اسم جديد للربط بيه مباشرة:'
                              : 'أو إضافة اسم جديد والربط به مباشرة:'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={newLinkName}
                              onChange={(e) => setNewLinkName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleLinkCustomer(proj.id, newLinkName);
                                }
                              }}
                              placeholder="اسم الزبون الجديد..."
                              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              disabled={!newLinkName.trim()}
                              onClick={() => handleLinkCustomer(proj.id, newLinkName)}
                              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-extrabold cursor-pointer shrink-0"
                            >
                              إضافة وربط
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* New / Edit Customer File Modal */}
        {showNewModal && (
          <div
            onClick={() => {
              setShowNewModal(false);
              setEditingListId(null);
            }}
            className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveNewOrEditFile}
              className="w-full max-w-sm bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  {editingListId ? 'تعديل ملف الجرد' : 'إضافة زبون / ملف جرد جديد'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewModal(false);
                    setEditingListId(null);
                  }}
                  className="p-1 text-slate-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <label className="block font-bold text-slate-700 dark:text-slate-300">
                اسم الملف / الموقع
                <input
                  type="text"
                  autoFocus
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="مثال: بيت أبو علي - الطابق الأول"
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-900 dark:text-white font-bold"
                />
              </label>

              <div className="space-y-1.5">
                <span className="block font-bold text-slate-700 dark:text-slate-300">
                  ربط باسم زبون (محفوظ أو جديد)
                </span>
                <input
                  type="text"
                  value={newCustomer}
                  onChange={(e) => setNewCustomer(e.target.value)}
                  placeholder="اكتب اسم زبون جديد أو اختار من جوه..."
                  className="w-full px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-900 dark:text-white font-bold"
                />
                {savedClientNames.length > 0 && (
                  <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto pt-0.5">
                    {savedClientNames.slice(0, 12).map((cname) => (
                      <button
                        key={cname}
                        type="button"
                        onClick={() => {
                          setNewCustomer(cname);
                          if (!newName.trim()) setNewName(cname);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          newCustomer === cname
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cname}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold cursor-pointer"
              >
                {editingListId ? 'حفظ التعديل' : 'إنشاء والبدء بإضافة المواد'}
              </button>
            </form>
          </div>
        )}

        {/* Delete Confirm Modal */}
        {deleteTarget && (
          <div
            onClick={() => setDeleteTarget(null)}
            className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs rounded-2xl bg-white dark:bg-[#121215] border border-red-200 dark:border-red-900/60 p-5 shadow-2xl space-y-4 text-right"
            >
              <div className="space-y-1">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  حذف ملف الجرد؟
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  متأكد تريد تحذف ملف «{deleteTarget.projectName}»؟
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleConfirmDeleteProject}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
                >
                  نعم، حذف
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        )}

        {toastMsg && (
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-2xl bg-slate-900 dark:bg-[#121215] border border-blue-500/60 text-white text-xs font-bold shadow-2xl flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>{toastMsg}</span>
          </div>
        )}
      </div>
    );
  }

  // ================= VIEW 2: 3-STAGE FAST MATERIAL CHECKLIST EDITOR =================
  if (!activeProject) return null;
  const isFavActive = favIds.includes(activeProject.id);

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#000000] text-slate-900 dark:text-slate-100">
      {/* Single-Row Icon-Only Toolbar */}
      <div className="flex items-center justify-between gap-1.5 px-2.5 sm:px-3 py-1.5 bg-white/95 dark:bg-[#121215] border-b border-blue-200/80 dark:border-[#26262b] shrink-0 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleRequestExitEditor}
            title="رجوع لملفات الزبائن"
            aria-label="رجوع"
            className="w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] flex items-center justify-center cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowDrawer((s) => !s)}
            title="إضافة مواد من القائمة الجانبية"
            aria-label="إضافة مواد"
            className={`w-8 h-8 rounded-xl border flex items-center justify-center cursor-pointer text-white ${
              showDrawer
                ? 'bg-blue-500 border-blue-400'
                : 'bg-blue-600 hover:bg-blue-500 border-blue-500'
            }`}
          >
            {showDrawer ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="تراجع"
            aria-label="تراجع"
            className="w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] disabled:opacity-35 flex items-center justify-center cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleSmartImport}
            title="استيراد تلقائي من النقاط ومخطط السقف"
            aria-label="استيراد ذكي"
            className="w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] flex items-center justify-center cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => toggleFav(activeProject.id)}
            title={isFavActive ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
            aria-label="المفضلة"
            className="w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] flex items-center justify-center cursor-pointer"
          >
            <Star
              className={`w-4 h-4 ${
                isFavActive ? 'fill-current' : ''
              }`}
            />
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={activeProject.lines.length === 0}
            title="تنزيل PDF"
            aria-label="تنزيل PDF"
            className="w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleSharePdf}
            disabled={activeProject.lines.length === 0}
            title="إرسال / مشاركة PDF"
            aria-label="إرسال PDF"
            className="w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] disabled:opacity-40 flex items-center justify-center cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Project Name + 3 Work Stages Switcher */}
      <div className="px-3 py-2 bg-[#f4f8ff] dark:bg-[#0c0c0f] border-b border-blue-200/70 dark:border-[#26262b] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="font-display text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
            {activeProject.projectName}
            {activeProject.customerName && activeProject.customerName !== activeProject.projectName && (
              <span className="text-blue-600 dark:text-blue-400 font-bold mr-1.5">
                ({activeProject.customerName})
              </span>
            )}
          </div>
          <span className="text-[11px] font-mono-tech font-extrabold text-slate-600 dark:text-slate-300 shrink-0">
            {activeProject.lines.length} مادة
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {STAGE_ORDER.map((sid) => {
            const count = activeProject.lines.filter(
              (l) => getStageForCategory(l.category) === sid
            ).length;
            const active = activeStage === sid;
            return (
              <button
                key={sid}
                type="button"
                onClick={() => setActiveStage(sid)}
                className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-extrabold border cursor-pointer transition-colors truncate ${
                  active
                    ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                    : 'bg-white dark:bg-[#121215] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                }`}
              >
                {STAGE_META[sid].label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content + Side Materials Drawer */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {showDrawer && (
          <div
            onClick={() => setShowDrawer(false)}
            className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[1px] lg:hidden"
          />
        )}

        {/* Compact Dropdown Materials List anchored directly below the + button (matching Points Calculator) */}
        {showDrawer && (
          <aside className="absolute top-1.5 right-2 max-h-[calc(100%-12px)] h-[72vh] rounded-2xl lg:rounded-none lg:static lg:top-auto lg:right-auto lg:max-h-none lg:h-full z-50 lg:z-auto flex w-[min(74vw,264px)] lg:w-64 xl:w-72 shrink-0 flex-col min-h-0 bg-white dark:bg-[#121215] border border-blue-300 lg:border-0 lg:border-l dark:border-[#3b4759] lg:dark:border-[#26262b] shadow-2xl lg:shadow-none overflow-hidden animate-popover-in lg:animate-none">
            <div className="flex lg:hidden items-center justify-between px-2.5 py-2 bg-[#f4f8ff] dark:bg-[#0c0c0f] border-b border-blue-200/80 dark:border-[#26262b] shrink-0">
              <span className="text-[11px] font-extrabold text-blue-950 dark:text-blue-200 truncate">
                مواد الجرد ({drawerMaterials.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowAddMatForm(false);
                  setEditingCustomMatId(null);
                  setShowDrawer(false);
                }}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] text-xs font-bold cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إغلاق</span>
              </button>
            </div>

            <div className="p-2.5 border-b border-blue-200/80 dark:border-[#26262b] space-y-2 bg-[#f7faff] dark:bg-[#1c222b] shrink-0">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                  المواد (اضغط للإضافة)
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCustomMatId(null);
                    setMatName('');
                    setMatStage(activeStage);
                    setShowAddMatForm((s) => !s);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>مادة جديدة</span>
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-blue-500 absolute right-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={drawerSearch}
                  onChange={(e) => setDrawerSearch(e.target.value)}
                  placeholder="ابحث في المواد..."
                  className="w-full pr-8 pl-2.5 py-1.5 rounded-xl bg-white dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {showAddMatForm && (
                <form
                  onSubmit={handleAddCustomMat}
                  className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-blue-900 dark:text-blue-200">
                      {editingCustomMatId ? 'تعديل المادة' : 'إضافة مادة جديدة'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddMatForm(false);
                        setEditingCustomMatId(null);
                      }}
                      className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={matName}
                    onChange={(e) => setMatName(e.target.value)}
                    placeholder="اسم المادة الجديدة..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <AppSelect
                      value={matUnit}
                      onChange={(val) => setMatUnit(val as InventoryUnit)}
                      options={unitOptions}
                    />
                    <AppSelect
                      value={matStage}
                      onChange={(val) => setMatStage(val as WorkStageId)}
                      options={STAGE_ORDER.map((sid) => ({
                        value: sid,
                        label: STAGE_META[sid].shortLabel,
                      }))}
                    />
                  </div>
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={newUnitInput}
                      onChange={(e) => setNewUnitInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomUnit((u) => setMatUnit(u));
                        }
                      }}
                      placeholder="نوع وحدة جديد (مثل: كارتون)"
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] text-[11px] font-bold text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddCustomUnit((u) => setMatUnit(u))}
                      disabled={!newUnitInput.trim()}
                      title="إضافة نوع وحدة جديد"
                      className="px-2 py-1 rounded-lg bg-blue-600/15 hover:bg-blue-600 hover:text-white disabled:opacity-40 text-blue-700 dark:text-blue-300 text-[11px] font-extrabold cursor-pointer shrink-0"
                    >
                      + نوع
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
                  >
                    {editingCustomMatId ? 'حفظ التعديل' : 'حفظ وإضافة للجرد'}
                  </button>
                </form>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-2 pb-16 space-y-1.5">
              {drawerMaterials.map((mat) => {
                const existing = activeProject.lines.find(
                  (l) => l.name === mat.name && getStageForCategory(l.category) === mat.stage
                );
                return (
                  <div
                    key={mat.id}
                    className="flex items-center gap-1 p-2 rounded-xl bg-[#f8fbff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b] hover:border-blue-500 transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (showAddMatForm) {
                          setShowAddMatForm(false);
                          setEditingCustomMatId(null);
                          return;
                        }
                        handleQuickAddMaterial(mat);
                      }}
                      className="flex-1 min-w-0 flex items-center justify-between gap-1.5 text-right cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">
                          {mat.name}
                        </div>
                        <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {mat.unit}
                        </div>
                      </div>
                      {existing ? (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-600 text-white font-mono-tech text-[10px] font-extrabold shrink-0">
                          {existing.finalQty}
                        </span>
                      ) : (
                        <span className="w-6 h-6 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <Plus className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCustomMatId(mat.id);
                          setMatName(mat.name);
                          setMatUnit(mat.unit);
                          setMatStage(mat.stage);
                          setShowAddMatForm(true);
                        }}
                        title="إعادة تسمية / تعديل المادة"
                        className="p-1 rounded-md text-slate-400 hover:text-blue-600 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomMat(mat.id)}
                        title="حذف المادة من القائمة"
                        className="p-1 rounded-md text-slate-400 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* Active Stage Checklist */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-4 pb-24 space-y-2.5">
          {activeStageLines.length === 0 ? (
            <div className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-8 text-center space-y-3 shadow-sm">
              <Package className="w-10 h-10 text-blue-500/70 mx-auto" />
              <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
                ماكو مواد بمرحلة {STAGE_META[activeStage].shortLabel} بعد
              </div>
              <button
                type="button"
                onClick={() => setShowDrawer(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold cursor-pointer"
              >
                <ListPlus className="w-4 h-4" />
                <span>فتح قائمة المواد الجانبية</span>
              </button>
            </div>
          ) : (
            activeStageLines.map((line) => {
              const isDone = line.disbursedQty >= line.finalQty;
              return (
                <div
                  key={line.id}
                  className={`rounded-2xl border p-3 flex items-center justify-between gap-2 transition-colors ${
                    isDone
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-700/70'
                      : 'bg-white dark:bg-[#121215] border-blue-200/80 dark:border-[#26262b]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleLineDone(line.id)}
                    title={isDone ? 'إلغاء التجهيز' : 'تحديد كمُجهّز'}
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer ${
                      isDone
                        ? 'bg-emerald-600 border-emerald-500 text-white'
                        : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </button>

                  <div className="flex-1 min-w-0">
                    <div
                      className={`text-xs sm:text-sm font-extrabold truncate ${
                        isDone
                          ? 'line-through text-slate-500 dark:text-slate-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {line.name}
                    </div>
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {line.unit}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAdjustLineQty(line.id, -1)}
                      className="w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="min-w-[28px] text-center font-mono-tech text-sm font-extrabold text-blue-700 dark:text-blue-300">
                      {line.finalQty}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAdjustLineQty(line.id, 1)}
                      className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEditLine(line)}
                      title="تعديل المادة"
                      className="w-7 h-7 rounded-lg text-slate-500 hover:text-blue-600 flex items-center justify-center cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(line.id)}
                      title="حذف المادة"
                      className="w-7 h-7 rounded-lg text-slate-400 hover:text-red-500 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </main>
      </div>

      {/* File-Level Exit Confirmation (NOT section-level!) */}
      {showExitConfirm && (
        <div
          onClick={() => setShowExitConfirm(false)}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] p-5 shadow-2xl space-y-4 text-right"
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                حفظ ملف الجرد قبل الرجوع؟
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                لديك تعديلات جديدة في «{activeProject.projectName}».
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  if (draftProject && draftProject.id === activeProject.id) {
                    setProjects((prev) => [draftProject, ...prev]);
                    setDraftProject(null);
                  }
                  setEditorSavedSnapshot(projectContentFingerprint(activeProject));
                  setShowExitConfirm(false);
                  setScreenMode('list');
                  setActiveProjectId(null);
                  showToast('انحفظ ملف الجرد بنجاح');
                }}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold cursor-pointer"
              >
                حفظ والرجوع
              </button>
              <button
                type="button"
                onClick={() => {
                  if (draftProject && draftProject.id === activeProject.id) {
                    setDraftProject(null);
                  } else if (editorSavedSnapshot) {
                    try {
                      const originalSnap = JSON.parse(editorSavedSnapshot) as {
                        projectName: string;
                        customerName?: string;
                        lines: InventoryProjectLine[];
                      };
                      setProjects((prev) =>
                        prev.map((p) =>
                          p.id === activeProject.id
                            ? {
                                ...p,
                                projectName: originalSnap.projectName,
                                customerName: originalSnap.customerName || undefined,
                                lines: originalSnap.lines,
                              }
                            : p
                        )
                      );
                    } catch {
                      // ignore
                    }
                  }
                  setShowExitConfirm(false);
                  setScreenMode('list');
                  setActiveProjectId(null);
                }}
                className="w-full py-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 text-sm font-bold cursor-pointer"
              >
                رجوع بدون حفظ التعديلات
              </button>
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="w-full py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Inventory Line Modal */}
      {editingLine && (
        <div
          onClick={() => setEditingLine(null)}
          className="fixed inset-0 z-[125] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEditedLine}
            className="w-full max-w-xs rounded-2xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] p-4 shadow-2xl space-y-3 text-right text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                تعديل المادة
              </h3>
              <button
                type="button"
                onClick={() => setEditingLine(null)}
                className="p-1 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block font-bold text-slate-700 dark:text-slate-300">
              اسم المادة
              <input
                type="text"
                required
                value={editLineName}
                onChange={(e) => setEditLineName(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-900 dark:text-white font-bold"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block font-bold text-slate-700 dark:text-slate-300">
                الكمية
                <input
                  type="number"
                  min={1}
                  value={editLineQty}
                  onChange={(e) => setEditLineQty(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech font-bold"
                />
              </label>
              <div className="font-bold text-slate-700 dark:text-slate-300">
                الوحدة
                <div className="mt-1">
                  <AppSelect
                    value={editLineUnit}
                    onChange={(val) => setEditLineUnit(val as InventoryUnit)}
                    options={unitOptions}
                  />
                </div>
              </div>
            </div>
            <div className="font-bold text-slate-700 dark:text-slate-300">
              القائمة
              <div className="mt-1">
                <AppSelect
                  value={editLineStage}
                  onChange={(val) => setEditLineStage(val as WorkStageId)}
                  options={STAGE_ORDER.map((sid) => ({
                    value: sid,
                    label: STAGE_META[sid].shortLabel,
                  }))}
                />
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-extrabold cursor-pointer"
              >
                حفظ التعديل
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRemoveLine(editingLine.id);
                  setEditingLine(null);
                }}
                className="px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 font-bold cursor-pointer"
              >
                حذف
              </button>
            </div>
          </form>
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[120] px-4 py-2 rounded-2xl bg-slate-900 dark:bg-[#121215] border border-blue-500/60 text-white text-xs font-bold shadow-2xl flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
};
