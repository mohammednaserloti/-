import React, { useEffect, useMemo, useRef, useState } from 'react';
import { APP_NAME, getBrandingFooterText } from '../config/branding';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FilePlus2,
  FileText,
  FolderOpen,
  Link2,
  ListPlus,
  PackagePlus,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Star,
  Trash2,
  Undo2,
  UserCheck,
  X,
} from 'lucide-react';
import { IconActionButton } from './IconActionButton';
import type { InventoryProjectList } from '../types/inventory';
import {
  computeEntryPoints,
  DEFAULT_POINTS_CATALOG,
  getHeightMultiplier,
} from '../data/pointsCatalog';
import {
  PointCatalogItem,
  ProjectPointEntry,
} from '../types/points';
import {
  loadClientProfiles,
  loadSavedProjects,
  saveClientProfiles,
  saveProjectToStore,
  SavedProjectMeta,
} from '../utils/projectStore';
import {
  exportReportRowsToPdf,
  shareReportRowsPdf,
} from '../utils/exportHelpers';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { AppSelect } from './AppSelect';
import { InlineCalcInput } from './InlineCalcInput';

const CATALOG_STORAGE_KEY = 'electrician_points_catalog_v1';
const PRICE_STORAGE_KEY = 'electrician_points_price_v1';
const TITLE_STORAGE_KEY = 'electrician_points_title_v1';

interface PointsCalculatorWorkspaceProps {
  entries: ProjectPointEntry[];
  onChangeEntries: React.Dispatch<React.SetStateAction<ProjectPointEntry[]>>;
  initialViewMode?: 'saved_list' | 'editor';
  launchNonce?: number;
  initialTitle?: string;
  initialPointPrice?: number;
  defaultPointPrice?: number;
  savedProjects?: SavedProjectMeta[];
  favoriteProjectIds?: string[];
  onToggleFavoriteProject?: (projectId: string) => void;
  onSelectSavedProject?: (proj: SavedProjectMeta) => void;
  onDeleteSavedProject?: (proj: SavedProjectMeta) => void;
  onRestoreSavedProject?: (proj: SavedProjectMeta) => void;
  onLinkSavedProjectClient?: (projectId: string, customerName: string) => void;
  onStartNewProject?: () => void;
  onMetaChange?: (title: string, pointPrice: number) => void;
  onRequestSaveProject?: () => void;
}

export const PointsCalculatorWorkspace: React.FC<PointsCalculatorWorkspaceProps> = ({
  entries,
  onChangeEntries,
  initialViewMode = 'editor',
  launchNonce = 0,
  initialTitle,
  initialPointPrice,
  defaultPointPrice,
  savedProjects,
  favoriteProjectIds = [],
  onToggleFavoriteProject,
  onSelectSavedProject,
  onDeleteSavedProject,
  onRestoreSavedProject,
  onLinkSavedProjectClient,
  onStartNewProject,
  onMetaChange,
  onRequestSaveProject,
}) => {
  const [screenMode, setScreenMode] = useState<'saved_list' | 'editor'>(initialViewMode);

  useEffect(() => {
    setScreenMode(initialViewMode);
  }, [initialViewMode, launchNonce]);

  const [catalog, setCatalog] = useState<PointCatalogItem[]>(() => {
    try {
      const saved = localStorage.getItem(CATALOG_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_POINTS_CATALOG;
  });

  const [pointPrice, setPointPrice] = useState<number>(() => {
    if (initialPointPrice !== undefined) return Math.max(0, initialPointPrice);
    try {
      const saved = localStorage.getItem(PRICE_STORAGE_KEY);
      if (saved) return Math.max(0, Number(saved));
    } catch {
      // ignore
    }
    return Math.max(0, defaultPointPrice ?? 5000);
  });

  const [projectTitle, setProjectTitle] = useState(() => {
    if (initialTitle !== undefined) return initialTitle;
    try {
      const saved = localStorage.getItem(TITLE_STORAGE_KEY);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return 'حساب مشروع كهرباء';
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [showCatalogDrawer, setShowCatalogDrawer] = useState<boolean>(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true)
  );

  // Undo stack inside statement editor
  const [entriesUndoStack, setEntriesUndoStack] = useState<ProjectPointEntry[][]>([]);

  // Saved-list swipe / link / undo deleted state
  const [swipeOffsets, setSwipeOffsets] = useState<Record<string, number>>({});
  const swipeGestureRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    locked: 'h' | 'v' | null;
    moved: boolean;
  } | null>(null);
  const justSwipedRef = useRef<boolean>(false);
  const [linkingProjectId, setLinkingProjectId] = useState<string | null>(null);
  const [newLinkClientName, setNewLinkClientName] = useState('');
  const [deletedUndoItem, setDeletedUndoItem] = useState<SavedProjectMeta | null>(null);
  const deletedUndoTimerRef = useRef<number | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [pointsStatusMsg, setPointsStatusMsg] = useState<string | null>(null);
  const activeSavedProjIdRef = useRef<string | null>(null);
  const [savedSnapshotStr, setSavedSnapshotStr] = useState<string>(() =>
    JSON.stringify({ entries, projectTitle: initialTitle ?? 'حساب مشروع كهرباء', pointPrice: initialPointPrice ?? defaultPointPrice ?? 5000 })
  );
  const showPointsToast = (msg: string) => {
    setPointsStatusMsg(msg);
    window.setTimeout(() => {
      setPointsStatusMsg((cur) => (cur === msg ? null : cur));
    }, 2200);
  };

  const pointsSavedList = useMemo(() => {
    const src = savedProjects ?? loadSavedProjects();
    return src.filter((p) => p.section === 'points');
  }, [savedProjects]);

  const savedClientNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of loadClientProfiles()) {
      if (c.nameAr.trim()) set.add(c.nameAr.trim());
    }
    const allProjs = savedProjects ?? loadSavedProjects();
    for (const p of allProjs) {
      if (p.customerName?.trim()) set.add(p.customerName.trim());
    }
    return Array.from(set);
  }, [savedProjects, linkingProjectId]);

  const pushEntriesUndo = (current: ProjectPointEntry[]) => {
    setEntriesUndoStack((prev) => [
      ...prev.slice(-19),
      current.map((e) => ({ ...e })),
    ]);
  };

  const handleUndoEntries = () => {
    if (entriesUndoStack.length === 0) return;
    const prevSnapshot = entriesUndoStack[entriesUndoStack.length - 1];
    setEntriesUndoStack((s) => s.slice(0, -1));
    onChangeEntries(prevSnapshot);
  };

  const handleNewPointsFile = () => {
    activeSavedProjIdRef.current = null;
    setEntriesUndoStack([]);
    onChangeEntries([]);
    const nextTitle = 'مشروع نقاط جديد';
    const nextPrice =
      defaultPointPrice !== undefined ? Math.max(0, defaultPointPrice) : pointPrice;
    setProjectTitle(nextTitle);
    if (defaultPointPrice !== undefined) {
      setPointPrice(nextPrice);
    }
    setSavedSnapshotStr(
      JSON.stringify({ entries: [], projectTitle: nextTitle, pointPrice: nextPrice })
    );
    onStartNewProject?.();
    setScreenMode('editor');
  };

  const handleOpenSavedPoints = (proj: SavedProjectMeta) => {
    activeSavedProjIdRef.current = proj.id;
    setEntriesUndoStack([]);
    const p = proj.payload as {
      entries?: ProjectPointEntry[];
      title?: string;
      pointPrice?: number;
    } | undefined;
    if (onSelectSavedProject) {
      onSelectSavedProject(proj);
      setSavedSnapshotStr(
        JSON.stringify({
          entries: p?.entries ?? [],
          projectTitle: p?.title ?? proj.nameAr,
          pointPrice: p?.pointPrice ?? pointPrice,
        })
      );
      setScreenMode('editor');
      return;
    }
    if (p) {
      onChangeEntries(p.entries ?? []);
      if (p.title) setProjectTitle(p.title);
      if (p.pointPrice !== undefined) setPointPrice(p.pointPrice);
      setSavedSnapshotStr(
        JSON.stringify({
          entries: p.entries ?? [],
          projectTitle: p.title ?? proj.nameAr,
          pointPrice: p.pointPrice ?? pointPrice,
        })
      );
    }
    setScreenMode('editor');
  };

  const isEditorDirty = useMemo(
    () =>
      JSON.stringify({ entries, projectTitle, pointPrice }) !== savedSnapshotStr,
    [entries, projectTitle, pointPrice, savedSnapshotStr]
  );

  const handleRequestExitEditor = () => {
    if (showCatalogDrawer && typeof window !== 'undefined' && window.innerWidth < 1024) {
      setShowCatalogDrawer(false);
      return;
    }
    if (isEditorDirty && entries.length > 0) {
      setShowExitConfirm(true);
      return;
    }
    setScreenMode('saved_list');
  };

  useSubBackHandler(
    screenMode === 'editor' || showExitConfirm || showClearConfirm || Boolean(linkingProjectId),
    () => {
      if (showClearConfirm) {
        setShowClearConfirm(false);
        return;
      }
      if (showExitConfirm) {
        setShowExitConfirm(false);
        return;
      }
      if (linkingProjectId) {
        setLinkingProjectId(null);
        setNewLinkClientName('');
        return;
      }
      handleRequestExitEditor();
    }
  );

  const triggerDeleteWithUndo = (proj: SavedProjectMeta) => {
    onDeleteSavedProject?.(proj);
    setDeletedUndoItem(proj);
    if (deletedUndoTimerRef.current) window.clearTimeout(deletedUndoTimerRef.current);
    deletedUndoTimerRef.current = window.setTimeout(() => {
      setDeletedUndoItem(null);
    }, 6000);
  };

  const handleRestoreDeleted = () => {
    if (!deletedUndoItem) return;
    onRestoreSavedProject?.(deletedUndoItem);
    setDeletedUndoItem(null);
    if (deletedUndoTimerRef.current) window.clearTimeout(deletedUndoTimerRef.current);
  };

  // Inline expanded item options inside catalog
  const [expandedCatalogId, setExpandedCatalogId] = useState<string | null>(null);
  const [draftQty, setDraftQty] = useState<number>(1);
  const [draftHeight, setDraftHeight] = useState<number>(3);
  const [draftAgreedAmt, setDraftAgreedAmt] = useState<number>(0);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  // Catalog edit state
  const [editingCatalogId, setEditingCatalogId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editBasePts, setEditBasePts] = useState('');
  const [editAltPts, setEditAltPts] = useState('');

  // New custom item form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPts, setNewPts] = useState(3);
  const [newAltPts, setNewAltPts] = useState('');
  const [newUnit, setNewUnit] = useState<'count' | 'meter'>('count');

  // Preferred second-column choice per catalog item
  const [chosenAltMap, setChosenAltMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (initialTitle !== undefined) setProjectTitle(initialTitle);
  }, [initialTitle]);

  useEffect(() => {
    if (initialPointPrice !== undefined) setPointPrice(Math.max(0, initialPointPrice));
  }, [initialPointPrice]);

  useEffect(() => {
    try {
      localStorage.setItem(TITLE_STORAGE_KEY, projectTitle);
    } catch {
      // ignore
    }
    onMetaChange?.(projectTitle, pointPrice);
  }, [projectTitle, pointPrice, onMetaChange]);

  useEffect(() => {
    try {
      localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(catalog));
    } catch {
      // ignore
    }
  }, [catalog]);

  useEffect(() => {
    try {
      localStorage.setItem(PRICE_STORAGE_KEY, String(pointPrice));
    } catch {
      // ignore
    }
  }, [pointPrice]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (item) =>
        item.nameAr.toLowerCase().includes(q) || String(item.number).includes(q)
    );
  }, [catalog, searchQuery]);

  const entryCountsByCatalog = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of entries) {
      map[e.catalogId] = (map[e.catalogId] ?? 0) + 1;
    }
    return map;
  }, [entries]);

  const totals = useMemo(() => {
    let totalPoints = 0;
    let totalAgreedFixed = 0;

    for (const e of entries) {
      const pts = computeEntryPoints(
        e.quantity,
        e.unitStep,
        e.selectedPointsPerUnit,
        e.heightMeters
      );
      totalPoints += pts;
      if (e.isAgreedByContract && e.agreedFixedAmount) {
        totalAgreedFixed += e.agreedFixedAmount;
      }
    }

    const pointsAmount = totalPoints * pointPrice;
    const grandTotal = pointsAmount + totalAgreedFixed;
    return {
      totalPoints: Number(totalPoints.toFixed(2)),
      pointsAmount,
      totalAgreedFixed,
      grandTotal,
    };
  }, [entries, pointPrice]);

  const handleToggleExpandItem = (item: PointCatalogItem) => {
    if (expandedCatalogId === item.id) {
      setExpandedCatalogId(null);
      return;
    }
    setExpandedCatalogId(item.id);
    setDraftQty(item.unit === 'meter' ? item.unitStep ?? 1 : 1);
    setDraftHeight(3);
    setDraftAgreedAmt(0);
  };

  const handleQuickAddCatalogItem = (item: PointCatalogItem) => {
    if (item.isAgreedByContract) {
      setExpandedCatalogId(item.id);
      setDraftQty(item.unit === 'meter' ? item.unitStep ?? 1 : 1);
      setDraftHeight(3);
      setDraftAgreedAmt(0);
      return;
    }
    const useAlt = Boolean(chosenAltMap[item.id] && item.altPoints !== undefined);
    const chosenPts =
      useAlt && item.altPoints !== undefined ? item.altPoints : item.basePoints ?? 0;

    const newEntry: ProjectPointEntry = {
      id: `pe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      catalogId: item.id,
      number: item.number,
      nameAr: item.nameAr,
      quantity: item.unit === 'meter' ? item.unitStep ?? 1 : 1,
      unit: item.unit,
      unitStep: item.unitStep ?? 1,
      selectedPointsPerUnit: chosenPts,
      isAgreedByContract: false,
      heightMeters: 3,
    };

    pushEntriesUndo(entries);
    onChangeEntries((prev) => {
      const idx = prev.findIndex(
        (e) =>
          e.catalogId === item.id &&
          !e.isAgreedByContract &&
          e.selectedPointsPerUnit === chosenPts &&
          e.heightMeters === 3
      );
      if (idx !== -1) {
        const next = [...prev];
        const step = item.unit === 'meter' ? item.unitStep ?? 1 : 1;
        next[idx] = { ...next[idx], quantity: Number((next[idx].quantity + step).toFixed(2)) };
        return next;
      }
      return [...prev, newEntry];
    });
    setJustAddedId(item.id);
    window.setTimeout(() => {
      setJustAddedId((cur) => (cur === item.id ? null : cur));
    }, 1000);
  };

  const handleAddExpandedEntry = (item: PointCatalogItem) => {
    const useAlt = Boolean(chosenAltMap[item.id] && item.altPoints !== undefined);
    const chosenPts = item.isAgreedByContract
      ? 0
      : useAlt && item.altPoints !== undefined
      ? item.altPoints
      : item.basePoints ?? 0;

    const addQty = Math.max(0.5, draftQty);
    const addHeight = Math.max(1, draftHeight);
    const addFixed = item.isAgreedByContract ? Math.max(0, draftAgreedAmt) : undefined;

    const newEntry: ProjectPointEntry = {
      id: `pe_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      catalogId: item.id,
      number: item.number,
      nameAr: item.nameAr,
      quantity: addQty,
      unit: item.unit,
      unitStep: item.unitStep ?? 1,
      selectedPointsPerUnit: chosenPts,
      isAgreedByContract: Boolean(item.isAgreedByContract),
      agreedFixedAmount: addFixed,
      heightMeters: addHeight,
    };

    pushEntriesUndo(entries);
    onChangeEntries((prev) => {
      const idx = prev.findIndex(
        (e) =>
          e.catalogId === item.id &&
          e.isAgreedByContract === Boolean(item.isAgreedByContract) &&
          e.selectedPointsPerUnit === chosenPts &&
          e.heightMeters === addHeight &&
          (e.agreedFixedAmount ?? 0) === (addFixed ?? 0)
      );
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Number((next[idx].quantity + addQty).toFixed(2)) };
        return next;
      }
      return [...prev, newEntry];
    });
    setJustAddedId(item.id);
    window.setTimeout(() => {
      setJustAddedId((cur) => (cur === item.id ? null : cur));
    }, 1500);
  };

  const handleTransferPointsToInventory = () => {
    if (entries.length === 0) return;
    try {
      const raw = localStorage.getItem('electrician_inventory_projects_v1');
      const existing: InventoryProjectList[] = raw ? JSON.parse(raw) : [];
      const newInv: InventoryProjectList = {
        id: `inv_from_pts_${Date.now()}`,
        projectName: `جرد نقاط — ${projectTitle || 'مشروع'}`,
        customerName: projectTitle || '',
        wastePercent: 0,
        lines: entries.map((e, idx) => ({
          id: `pts_ln_${Date.now()}_${idx}`,
          name: e.nameAr,
          category: 'points_switches',
          unit: e.unit === 'meter' ? 'متر' : 'قطعة',
          baseQty: e.quantity,
          wastePercentApplied: 0,
          finalQty: e.quantity,
          disbursedQty: 0,
          source: 'manual',
        })),
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(
        'electrician_inventory_projects_v1',
        JSON.stringify([newInv, ...(Array.isArray(existing) ? existing : [])])
      );
      showPointsToast(`تم تحويل ${entries.length} بند إلى جرد المواد بنجاح`);
    } catch {
      showPointsToast('تعذر التحويل إلى جرد المواد');
    }
  };

  const removeEntry = (id: string) => {
    pushEntriesUndo(entries);
    onChangeEntries((prev) => prev.filter((e) => e.id !== id));
  };

  const adjustEntryQty = (id: string, delta: number) => {
    pushEntriesUndo(entries);
    onChangeEntries((prev) =>
      prev.map((e) => {
        if (e.id !== id) return e;
        const step = e.unit === 'meter' ? e.unitStep || 1 : 1;
        const nextQty = Math.max(step, Number((e.quantity + delta * step).toFixed(2)));
        return { ...e, quantity: nextQty };
      })
    );
  };

  const handleLinkNewClientName = (projId: string, rawName: string) => {
    const clean = rawName.trim();
    if (!clean) return;
    const existing = loadClientProfiles();
    if (!existing.some((c) => c.nameAr.trim() === clean)) {
      saveClientProfiles([
        { id: `cli_${Date.now()}`, nameAr: clean, updatedAt: Date.now() },
        ...existing,
      ]);
    }
    onLinkSavedProjectClient?.(projId, clean);
    setNewLinkClientName('');
    setLinkingProjectId(null);
    showPointsToast(`تم الربط باسم «${clean}»`);
  };

  const clearAllEntries = () => {
    if (entries.length === 0) return;
    pushEntriesUndo(entries);
    onChangeEntries([]);
    setShowClearConfirm(false);
    showPointsToast('تفرّغ الكشف (تكدر تتراجع)');
  };

  const startEditCatalogItem = (item: PointCatalogItem) => {
    setEditingCatalogId(item.id);
    setEditName(item.nameAr);
    setEditBasePts(item.basePoints !== null ? String(item.basePoints) : '');
    setEditAltPts(item.altPoints !== undefined ? String(item.altPoints) : '');
  };

  const saveCatalogEdit = (id: string) => {
    setCatalog((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const parsedBase = editBasePts.trim() === '' ? null : Math.max(0, Number(editBasePts));
        const parsedAlt =
          editAltPts.trim() === '' ? undefined : Math.max(0, Number(editAltPts));
        return {
          ...c,
          nameAr: editName.trim() || c.nameAr,
          basePoints: parsedBase,
          altPoints: parsedAlt,
          isAgreedByContract: parsedBase === null,
        };
      })
    );
    setEditingCatalogId(null);
  };

  const handleAddCustomCatalogItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const maxNum = catalog.reduce((m, c) => Math.max(m, c.number), 81);
    const parsedAlt = newAltPts.trim() ? Math.max(0, Number(newAltPts)) : undefined;
    const item: PointCatalogItem = {
      id: `pt_custom_${Date.now()}`,
      number: maxNum + 1,
      nameAr: newName.trim(),
      basePoints: Math.max(0, newPts),
      altPoints: parsedAlt,
      unit: newUnit,
      unitStep: 1,
      isCustom: true,
    };
    setCatalog((prev) => [item, ...prev]);
    setNewName('');
    setNewAltPts('');
    setShowAddForm(false);
    setExpandedCatalogId(item.id);
  };

  const buildPointsReportDataUrl = () => {
    const rowH = 38;
    const headerH = 140;
    const footerH = 165;
    const w = 1100;
    const h = Math.max(520, headerH + Math.max(1, entries.length) * rowH + footerH);

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Noto Naskh Arabic, Tahoma, Arial';
    ctx.textAlign = 'right';
    ctx.fillText(`كشف حساب النقاط الكهربائية — ${projectTitle}`, w - 32, 42);
    ctx.font = '14px Noto Naskh Arabic, Tahoma, Arial';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(
      `سعر النقطة: ${pointPrice.toLocaleString()} | مجموع النقاط: ${totals.totalPoints} | الإجمالي النهائي: ${totals.grandTotal.toLocaleString()}`,
      w - 32,
      70
    );

    const y0 = 104;
    ctx.fillStyle = '#eef2ff';
    ctx.fillRect(28, y0, w - 56, 32);
    ctx.fillStyle = '#1e1b4b';
    ctx.font = 'bold 14px Noto Naskh Arabic, Tahoma, Arial';
    ctx.fillText('#', w - 42, y0 + 21);
    ctx.fillText('اسم النقطة', w - 95, y0 + 21);
    ctx.fillText('عدد النقاط', 300, y0 + 21);
    ctx.fillText('مجموع السعر', 120, y0 + 21);

    entries.forEach((e, idx) => {
      const y = y0 + 36 + idx * rowH;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(28, y, w - 56, rowH);
      }
      const pts = computeEntryPoints(
        e.quantity,
        e.unitStep,
        e.selectedPointsPerUnit,
        e.heightMeters
      );
      const amt = pts * pointPrice + (e.agreedFixedAmount ?? 0);

      ctx.fillStyle = '#1e293b';
      ctx.font = '14px Noto Naskh Arabic, Tahoma, Arial';
      ctx.fillText(String(idx + 1), w - 42, y + 24);
      ctx.fillText(e.nameAr.slice(0, 56), w - 95, y + 24);
      ctx.fillText(`${pts} نقطة`, 300, y + 24);
      ctx.fillText(amt.toLocaleString(), 120, y + 24);
    });

    const fy = h - footerH + 18;
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(28, fy);
    ctx.lineTo(w - 28, fy);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = '12px Noto Naskh Arabic, Tahoma, Arial';
    ctx.fillText(
      '• ارتفاع النقطة أكثر من 5 م تضرب ×3، وأكثر من 8 م ×5 (تلقائياً) — صاحب العمل يتحمل تكاليف السكلة أو الرافعة لهذه الارتفاعات',
      w - 32,
      fy + 26
    );
    ctx.fillText(
      '• الخطأ والسهو في احتساب النقاط قابل للنقاش — يحق للطرفين الطعن أمام الجهة النقابية المختصة',
      w - 32,
      fy + 48
    );

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, h - 46, w, 46);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px Noto Naskh Arabic, Tahoma, Arial';
    ctx.textAlign = 'center';
    ctx.fillText(getBrandingFooterText(), w / 2, h - 18);

    return canvas.toDataURL('image/png');
  };

  const buildPointsPdfData = () => {
    const rows = entries.map((e, idx) => {
      const pts = computeEntryPoints(
        e.quantity,
        e.unitStep,
        e.selectedPointsPerUnit,
        e.heightMeters
      );
      const amt = pts * pointPrice + (e.agreedFixedAmount ?? 0);
      return {
        label: `${idx + 1}. ${e.nameAr}`,
        detail: `${e.quantity} ${e.unit === 'meter' ? 'متر' : 'عدد'} · ${pts} نقطة`,
        value: `${amt.toLocaleString()} د.ع`,
      };
    });
    const cards = [
      { label: 'سعر النقطة', value: `${pointPrice.toLocaleString()} د.ع`, tone: 'amber' as const },
      { label: 'مجموع النقاط', value: `${totals.totalPoints} نقطة`, tone: 'blue' as const },
      { label: 'الإجمالي النهائي', value: `${totals.grandTotal.toLocaleString()} د.ع`, tone: 'emerald' as const },
    ];
    return {
      title: `كشف حساب النقاط — ${projectTitle}`,
      subtitle: 'ملاحظة: ارتفاع النقطة >5م يُضرب ×3 و>8م يُضرب ×5 تلقائياً (السكلة على صاحب العمل).',
      rows,
      cards,
    };
  };

  const handleExportPdf = () => {
    const data = buildPointsPdfData();
    exportReportRowsToPdf(data.title, data.subtitle, data.rows, data.cards);
    showPointsToast('تم تنزيل ملف PDF بنجاح');
  };

  const handleSharePoints = async () => {
    const data = buildPointsPdfData();
    const res = await shareReportRowsPdf(data.title, data.subtitle, data.rows, data.cards);
    showPointsToast(res === 'shared' ? 'تم فتح المشاركة بنجاح' : 'تم تنزيل ملف PDF بنجاح');
  };

  // ================= VIEW 1: SAVED ACCOUNTS LIST ONLY + (+) NEW BUTTON =================
  if (screenMode === 'saved_list') {
    return (
      <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#000000] text-slate-900 dark:text-slate-100 overflow-y-auto">
        <div className="max-w-2xl w-full mx-auto px-3 sm:px-5 py-4 pb-20 space-y-4">
          {/* Header with Prominent (+) Button */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FolderOpen className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>الحسابات المحفوظة ({pointsSavedList.length})</span>
              </h2>
              {pointsSavedList.length > 0 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  اسحب لليمين للحذف · اسحب لليسار للمفضلة
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleNewPointsFile}
              title="حساب نقاط جديد"
              aria-label="حساب نقاط جديد"
              className="flex items-center justify-center w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white shadow-md cursor-pointer shrink-0 active:scale-95 transition-transform"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {pointsSavedList.length === 0 ? (
            <div className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-8 text-center space-y-3 shadow-sm">
              <FileText className="w-11 h-11 text-blue-500/70 mx-auto" />
              <div className="space-y-1">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  ماكو حسابات نقاط محفوظة بعد
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  اضغط على زر (+) لإنشاء كشف حساب نقاط جديد.
                </p>
              </div>
              <button
                type="button"
                onClick={handleNewPointsFile}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إنشاء حساب جديد</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {pointsSavedList.map((proj) => {
                const payload = proj.payload as
                  | { entries?: ProjectPointEntry[]; title?: string; pointPrice?: number }
                  | undefined;
                const pEntries = payload?.entries ?? [];
                const pPrice = payload?.pointPrice ?? 5000;
                let pTotalPts = 0;
                let pGrand = 0;
                for (const e of pEntries) {
                  const pts = computeEntryPoints(
                    e.quantity,
                    e.unitStep,
                    e.selectedPointsPerUnit,
                    e.heightMeters
                  );
                  pTotalPts += pts;
                  pGrand += pts * pPrice + (e.agreedFixedAmount ?? 0);
                }
                const offsetX = swipeOffsets[proj.id] ?? 0;
                const isFav = favoriteProjectIds.includes(proj.id);
                const isLinking = linkingProjectId === proj.id;

                return (
                  <div key={proj.id} className="space-y-1.5">
                    <div className="relative overflow-hidden rounded-2xl border border-blue-200/80 dark:border-[#26262b] bg-white dark:bg-[#121215] shadow-xs">
                      {/* Swipe Reveal Layer */}
                      {offsetX !== 0 && (
                        <div
                          className={`absolute inset-0 flex items-center px-4 text-xs font-extrabold text-white pointer-events-none ${
                            offsetX > 0
                              ? 'justify-start bg-red-600'
                              : 'justify-end bg-amber-500'
                          }`}
                        >
                          {offsetX > 0 ? (
                            <span className="flex items-center gap-1.5">
                              <Trash2 className="w-4 h-4" />
                              <span>إفلات للحذف</span>
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5">
                              <span>{isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}</span>
                              <Star className="w-4 h-4 fill-white" />
                            </span>
                          )}
                        </div>
                      )}

                      {/* Foreground Interactive Card */}
                      <div
                        style={{
                          transform: `translateX(${offsetX}px)`,
                          transition:
                            swipeGestureRef.current?.id === proj.id
                              ? 'none'
                              : 'transform 220ms ease-out',
                          touchAction: 'pan-y',
                        }}
                        onPointerDown={(e) => {
                          if ((e.target as HTMLElement).closest('button')) return;
                          swipeGestureRef.current = {
                            id: proj.id,
                            startX: e.clientX,
                            startY: e.clientY,
                            locked: null,
                            moved: false,
                          };
                          justSwipedRef.current = false;
                        }}
                        onPointerMove={(e) => {
                          const g = swipeGestureRef.current;
                          if (!g || g.id !== proj.id) return;
                          const dx = e.clientX - g.startX;
                          const dy = e.clientY - g.startY;
                          if (g.locked === null) {
                            if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                              g.locked = 'h';
                              g.moved = true;
                            } else if (Math.abs(dy) > 12) {
                              g.locked = 'v';
                            }
                          }
                          if (g.locked === 'h') {
                            const clamped = Math.max(-115, Math.min(115, dx));
                            setSwipeOffsets((m) => ({ ...m, [proj.id]: clamped }));
                          }
                        }}
                        onPointerUp={() => {
                          const g = swipeGestureRef.current;
                          if (!g || g.id !== proj.id) return;
                          const curOffset = swipeOffsets[proj.id] ?? 0;
                          if (g.moved) {
                            justSwipedRef.current = true;
                          }
                          swipeGestureRef.current = null;
                          setSwipeOffsets((m) => {
                            const next = { ...m };
                            delete next[proj.id];
                            return next;
                          });

                          if (curOffset > 72) {
                            triggerDeleteWithUndo(proj);
                          } else if (curOffset < -65) {
                            onToggleFavoriteProject?.(proj.id);
                          }
                        }}
                        onPointerCancel={() => {
                          swipeGestureRef.current = null;
                          setSwipeOffsets((m) => {
                            const next = { ...m };
                            delete next[proj.id];
                            return next;
                          });
                        }}
                        onClick={() => {
                          if (justSwipedRef.current) {
                            justSwipedRef.current = false;
                            return;
                          }
                          handleOpenSavedPoints(proj);
                        }}
                        className="relative z-10 flex items-center justify-between gap-2.5 px-3.5 py-3 bg-white dark:bg-[#121215] cursor-pointer select-none"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {proj.nameAr}
                            </span>
                            {isFav && (
                              <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
                            {proj.customerName && (
                              <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-bold">
                                <UserCheck className="w-3 h-3 shrink-0" />
                                <span>{proj.customerName}</span>
                              </span>
                            )}
                            {proj.customerName && <span>·</span>}
                            <span>{Number(pTotalPts.toFixed(2))} نقطة</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs sm:text-sm font-mono-tech font-extrabold text-emerald-700 dark:text-emerald-300">
                            {Math.round(pGrand).toLocaleString()}
                          </span>

                          {/* Link to Previously Saved Client Icon */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLinkingProjectId(isLinking ? null : proj.id);
                            }}
                            title="ربط باسم زبون محفوظ سابقاً"
                            aria-label="ربط باسم زبون محفوظ سابقاً"
                            className={`flex items-center justify-center w-9 h-9 rounded-xl border cursor-pointer transition-colors ${
                              isLinking || proj.customerName
                                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-400 text-blue-600 dark:text-blue-300'
                                : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-600 dark:text-slate-300 hover:border-blue-500'
                            }`}
                          >
                            <Link2 className="w-4 h-4" />
                          </button>

                          {/* Direct Favorite Star Button */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavoriteProject?.(proj.id);
                            }}
                            title={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                            aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                            className="flex items-center justify-center w-9 h-9 rounded-xl hover:bg-slate-100 dark:hover:bg-[#222226] cursor-pointer"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                isFav ? 'text-amber-400 fill-amber-400' : 'text-slate-400'
                              }`}
                            />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Inline Saved Client Picker Dropdown (with Add New Name!) */}
                    {isLinking && (
                      <div className="rounded-2xl bg-white dark:bg-[#121215] border border-blue-300 dark:border-blue-500/50 p-3 shadow-lg space-y-2.5 animate-popover-in">
                        <div className="flex items-center justify-between text-xs font-extrabold text-slate-800 dark:text-slate-100">
                          <span>ربط «{proj.nameAr}» باسم زبون</span>
                          <button
                            type="button"
                            onClick={() => {
                              setLinkingProjectId(null);
                              setNewLinkClientName('');
                            }}
                            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {savedClientNames.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                            {savedClientNames.map((cname) => {
                              const selected = proj.customerName === cname;
                              return (
                                <button
                                  key={cname}
                                  type="button"
                                  onClick={() => {
                                    onLinkSavedProjectClient?.(proj.id, cname);
                                    setLinkingProjectId(null);
                                    showPointsToast(`تم الربط باسم «${cname}»`);
                                  }}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                                    selected
                                      ? 'bg-blue-600 border-blue-500 text-white'
                                      : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-800 dark:text-slate-200 hover:border-blue-500'
                                  }`}
                                >
                                  {cname}
                                </button>
                              );
                            })}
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
                              value={newLinkClientName}
                              onChange={(e) => setNewLinkClientName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleLinkNewClientName(proj.id, newLinkClientName);
                                }
                              }}
                              placeholder="اسم الزبون الجديد..."
                              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              disabled={!newLinkClientName.trim()}
                              onClick={() => handleLinkNewClientName(proj.id, newLinkClientName)}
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

        {/* Transient Undo Delete Toast Bar */}
        {deletedUndoItem && (
          <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-[#121215] border border-blue-500/60 text-white text-xs font-bold shadow-2xl">
            <span className="truncate max-w-[180px]">تم حذف «{deletedUndoItem.nameAr}»</span>
            <button
              type="button"
              onClick={handleRestoreDeleted}
              title="تراجع عن الحذف"
              aria-label="تراجع عن الحذف"
              className="flex items-center justify-center w-8 h-8 rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer shrink-0"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  }

  // ================= VIEW 2: POINTS STATEMENT EDITOR =================
  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#000000] text-slate-900 dark:text-slate-100 print:h-auto print:overflow-visible print:bg-white print:text-slate-900">
      {/* Single-Row Compact Icon-Only Top Toolbar */}
      <div className="flex items-center justify-between gap-1 px-2 py-1 bg-white/95 dark:bg-[#121215] border-b border-blue-200/80 dark:border-[#26262b] shrink-0 overflow-x-auto no-scrollbar print:hidden">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleRequestExitEditor}
            title="رجوع إلى المحفوظات"
            aria-label="رجوع إلى المحفوظات"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] cursor-pointer shrink-0"
          >
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowCatalogDrawer((s) => !s)}
            title={showCatalogDrawer ? 'إخفاء قائمة البنود' : 'إظهار قائمة البنود'}
            aria-label={showCatalogDrawer ? 'إخفاء قائمة البنود' : 'إظهار قائمة البنود'}
            className={`flex items-center justify-center w-8 h-8 rounded-xl cursor-pointer shrink-0 border text-white ${
              showCatalogDrawer
                ? 'bg-blue-500 border-blue-400'
                : 'bg-blue-600 hover:bg-blue-500 border-blue-500'
            }`}
          >
            {showCatalogDrawer ? (
              <PanelRightClose className="w-4 h-4" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
          </button>

          <IconActionButton
            size="sm"
            icon={<Undo2 className="w-3.5 h-3.5" />}
            label="تراجع عن آخر تعديل"
            variant={entriesUndoStack.length > 0 ? 'warning' : 'neutral'}
            disabled={entriesUndoStack.length === 0}
            badge={entriesUndoStack.length || undefined}
            onClick={handleUndoEntries}
          />
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <IconActionButton
            size="sm"
            icon={<PackagePlus className="w-3.5 h-3.5" />}
            label="تحويل النقاط إلى قائمة جرد تلقائياً"
            variant="save"
            disabled={entries.length === 0}
            onClick={handleTransferPointsToInventory}
          />
          <IconActionButton
            size="sm"
            icon={<Download className="w-3.5 h-3.5" />}
            label="تنزيل كشف الحساب كملف PDF"
            variant="primary"
            disabled={entries.length === 0}
            onClick={handleExportPdf}
          />
          <IconActionButton
            size="sm"
            icon={<Share2 className="w-3.5 h-3.5" />}
            label="إرسال / مشاركة"
            variant="share"
            disabled={entries.length === 0}
            onClick={handleSharePoints}
          />
          {entries.length > 0 && (
            <IconActionButton
              size="sm"
              icon={<Trash2 className="w-3.5 h-3.5" />}
              label="تفريغ الكشف"
              variant="delete"
              onClick={() => setShowClearConfirm(true)}
            />
          )}
        </div>
      </div>

      {/* Compact Title / Price / Totals Summary Strip */}
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#f4f8ff] dark:bg-[#0c0c0f] border-b border-blue-200/70 dark:border-[#26262b] shrink-0 print:hidden">
        <input
          type="text"
          value={projectTitle}
          onChange={(e) => setProjectTitle(e.target.value)}
          className="flex-1 min-w-0 px-2.5 py-1 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100"
          placeholder="اسم الزبون / المشروع"
        />
        <div
          title="سعر النقطة الواحدة"
          className="flex items-center gap-1 text-xs font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/35 px-1.5 py-0.5 rounded-xl border border-amber-300 dark:border-amber-800/70 shrink-0 w-28 sm:w-32"
        >
          <InlineCalcInput
            min={0}
            step={250}
            value={pointPrice}
            onChangeValue={(v) => setPointPrice(Math.max(0, Number(v) || 0))}
            inputClassName="pr-2 py-0.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#0c0c0f] font-mono-tech text-xs font-extrabold text-amber-700 dark:text-amber-300 text-center"
          />
        </div>
        <div className="flex items-center gap-1 text-xs font-mono-tech font-extrabold shrink-0">
          <span className="text-blue-700 dark:text-blue-300">{totals.totalPoints}ن</span>
          <span className="text-slate-400">·</span>
          <span className="text-emerald-700 dark:text-emerald-300">
            {totals.grandTotal.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden print:overflow-visible">
        {/* Mobile Backdrop for Side Drawer */}
        {showCatalogDrawer && (
          <div
            onClick={() => setShowCatalogDrawer(false)}
            className="fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[1px] lg:hidden print:hidden"
          />
        )}
        {/* Right Column (RTL): Compact Dropdown Points List anchored directly below the + button (matching Inventory) */}
        {showCatalogDrawer && (
          <aside className="absolute top-1.5 right-2 max-h-[calc(100%-12px)] h-[72vh] rounded-2xl lg:rounded-none lg:static lg:top-auto lg:right-auto lg:max-h-none lg:h-full z-50 lg:z-auto flex w-[min(74vw,264px)] lg:w-64 xl:w-72 shrink-0 flex-col min-h-0 bg-white dark:bg-[#121215] border border-blue-300 lg:border-0 lg:border-l dark:border-[#3b4759] lg:dark:border-[#26262b] shadow-2xl lg:shadow-none overflow-hidden print:hidden animate-popover-in lg:animate-none">
            <div className="flex lg:hidden items-center justify-between px-2.5 py-2 bg-[#f4f8ff] dark:bg-[#0c0c0f] border-b border-blue-200/80 dark:border-[#26262b] shrink-0">
              <span className="text-[11px] font-extrabold text-blue-950 dark:text-blue-200 truncate">
                بنود النقاط ({catalog.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setShowCatalogDrawer(false);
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
                  بنود النقاط (اضغط للإضافة)
                </h2>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowAddForm((s) => !s)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>بند جديد</span>
                  </button>
                  <button
                    type="button"
                    title="إرجاع قائمة البنود الأصلية"
                    onClick={() => setCatalog(DEFAULT_POINTS_CATALOG)}
                    className="p-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] hover:bg-blue-50 dark:hover:bg-[#222226] text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث في البنود..."
                  className="w-full pr-8 pl-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#0c0c0f] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {showAddForm && (
                <form
                  onSubmit={handleAddCustomCatalogItem}
                  className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-blue-900 dark:text-blue-200">
                      إضافة بند جديد
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="اسم البند الجديد"
                    className="w-full px-3 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 text-xs sm:text-sm"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <InlineCalcInput
                      step="0.5"
                      min={0}
                      value={newPts}
                      onChangeValue={(v) => setNewPts(Number(v) || 0)}
                      placeholder="النقاط"
                      inputClassName="pr-2 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 font-mono-tech text-xs"
                    />
                    <InlineCalcInput
                      step="0.5"
                      min={0}
                      value={newAltPts}
                      onChangeValue={setNewAltPts}
                      placeholder="خيار ثاني"
                      inputClassName="pr-2 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 font-mono-tech text-xs"
                    />
                  </div>
                  <AppSelect
                    value={newUnit}
                    onChange={(val) => setNewUnit(val as 'count' | 'meter')}
                    options={[
                      { value: 'count', label: 'بالعدد' },
                      { value: 'meter', label: 'بالمتر' },
                    ]}
                  />
                  <button
                    type="submit"
                    className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    حفظ وإضافة للقائمة
                  </button>
                </form>
              )}
            </div>

            <div
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-2.5 pb-12 space-y-1.5"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {filteredCatalog.map((item) => {
                const isEditing = editingCatalogId === item.id;
                const isExpanded = expandedCatalogId === item.id;
                const useAlt = Boolean(chosenAltMap[item.id]);
                const addedTimes = entryCountsByCatalog[item.id] ?? 0;
                const wasJustAdded = justAddedId === item.id;

                if (isEditing) {
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-2xl border-2 border-blue-500 bg-[#f4f8ff] dark:bg-[#0c0c0f] space-y-2"
                    >
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-bold"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <InlineCalcInput
                          step="0.5"
                          value={editBasePts}
                          onChangeValue={setEditBasePts}
                          placeholder="النقاط (فارغ=اتفاق)"
                          inputClassName="pr-2 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 font-mono-tech text-xs"
                        />
                        <InlineCalcInput
                          step="0.5"
                          value={editAltPts}
                          onChangeValue={setEditAltPts}
                          placeholder="الخيار بعد /"
                          inputClassName="pr-2 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 font-mono-tech text-xs"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => saveCatalogEdit(item.id)}
                          className="flex-1 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
                        >
                          حفظ
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCatalogId(null)}
                          className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-[#121215] text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  );
                }

                const activeUnitPts = item.isAgreedByContract
                  ? 0
                  : useAlt && item.altPoints !== undefined
                  ? item.altPoints
                  : item.basePoints ?? 0;

                const previewPts = isExpanded
                  ? computeEntryPoints(
                      draftQty,
                      item.unitStep ?? 1,
                      activeUnitPts,
                      draftHeight
                    )
                  : 0;
                const previewAmt = previewPts * pointPrice + (item.isAgreedByContract ? draftAgreedAmt : 0);
                const draftMult = getHeightMultiplier(draftHeight);

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border transition-colors ${
                      isExpanded
                        ? 'border-blue-500 bg-blue-50/70 dark:bg-[#1b2432] ring-1 ring-blue-400/50'
                        : 'border-blue-200/80 dark:border-[#26262b] bg-[#f8fbff] dark:bg-[#0c0c0f] hover:border-blue-400 dark:hover:border-blue-500/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 p-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (showAddForm) {
                            setShowAddForm(false);
                            return;
                          }
                          handleQuickAddCatalogItem(item);
                        }}
                        className="flex-1 text-right cursor-pointer"
                      >
                        <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-relaxed flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono-tech text-blue-600 dark:text-blue-400">{item.number}.</span>
                          <span>{item.nameAr}</span>
                          {wasJustAdded ? (
                            <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-blue-600 text-white inline-flex items-center gap-1">
                              <Check className="w-3 h-3" />
                              <span>أُضيف</span>
                            </span>
                          ) : (
                            addedTimes > 0 && (
                              <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 border border-emerald-400 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300">
                                مضاف ({addedTimes})
                              </span>
                            )
                          )}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono-tech">
                          {item.isAgreedByContract
                            ? 'حسب الاتفاق'
                            : item.altPoints !== undefined
                            ? `${item.basePoints} أو ${item.altPoints} نقطة`
                            : `${item.basePoints} ${item.basePoints === 1 ? 'نقطة' : 'نقاط'}${
                                item.unitStep && item.unitStep > 1 ? ` / ${item.unitStep}م` : ''
                              }`}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditCatalogItem(item)}
                          title="تعديل البند أو نقاطه"
                          className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-100/70 dark:hover:bg-[#222226] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleExpandItem(item)}
                          title={isExpanded ? 'إخفاء الخيارات' : 'عرض الخيارات'}
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-blue-100/70 dark:hover:bg-[#222226] cursor-pointer"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-3 pb-3 pt-2.5 border-t border-blue-200/80 dark:border-[#26262b] space-y-3">
                        {item.isAgreedByContract ? (
                          <div className="p-2.5 rounded-xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b]">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                              المبلغ المتفق عليه:
                            </label>
                            <InlineCalcInput
                              min={0}
                              step={1000}
                              value={draftAgreedAmt}
                              onChangeValue={(v) => setDraftAgreedAmt(Math.max(0, Number(v) || 0))}
                              inputClassName="pr-3 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-slate-100 font-mono-tech text-xs sm:text-sm font-bold"
                            />
                          </div>
                        ) : (
                          item.altPoints !== undefined && (
                            <div className="p-2.5 rounded-xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b]">
                              <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                                اختار فئة النقاط:
                              </div>
                              <div className="grid grid-cols-2 gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setChosenAltMap((m) => ({ ...m, [item.id]: false }))
                                  }
                                  className={`py-2 rounded-xl text-xs font-mono-tech font-bold border cursor-pointer ${
                                    !useAlt
                                      ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                                      : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {item.basePoints} نقطة
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setChosenAltMap((m) => ({ ...m, [item.id]: true }))
                                  }
                                  className={`py-2 rounded-xl text-xs font-mono-tech font-bold border cursor-pointer ${
                                    useAlt
                                      ? 'bg-blue-600 border-blue-500 text-white shadow-xs'
                                      : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {item.altPoints} نقطة (خيار)
                                </button>
                              </div>
                            </div>
                          )
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2 rounded-xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b]">
                            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                              {item.unit === 'meter' ? 'الأمتار (م)' : 'العدد'}
                            </label>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setDraftQty((q) => Math.max(0.5, q - 1))}
                                className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-800 dark:text-slate-100 font-bold cursor-pointer"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                min={0.5}
                                step="any"
                                value={draftQty}
                                onChange={(e) => setDraftQty(Math.max(0.5, Number(e.target.value)))}
                                className="w-full min-w-0 px-1.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-center font-mono-tech text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() => setDraftQty((q) => q + 1)}
                                className="w-8 h-8 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-800 dark:text-slate-100 font-bold cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="p-2 rounded-xl bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b]">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                              الارتفاع ({draftMult > 1 ? `×${draftMult}` : 'عادي'})
                            </label>
                            <div className="flex gap-1">
                              {[
                                { h: 3, lbl: '≤5م' },
                                { h: 6, lbl: '×3' },
                                { h: 9, lbl: '×5' },
                              ].map((p) => (
                                <button
                                  key={p.h}
                                  type="button"
                                  onClick={() => setDraftHeight(p.h)}
                                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                                    getHeightMultiplier(draftHeight) === getHeightMultiplier(p.h)
                                      ? 'bg-blue-600 border-blue-500 text-white'
                                      : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {p.lbl}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="text-xs sm:text-sm font-mono-tech">
                            <span className="text-blue-600 dark:text-blue-400 font-extrabold">{previewPts} ن</span>
                            <span className="text-slate-400 mx-1">·</span>
                            <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                              {previewAmt.toLocaleString()}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddExpandedEntry(item)}
                            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold text-white cursor-pointer transition-colors ${
                              wasJustAdded
                                ? 'bg-emerald-600'
                                : 'bg-blue-600 hover:bg-blue-500'
                            }`}
                          >
                            {wasJustAdded ? (
                              <>
                                <Check className="w-4 h-4" />
                                <span>تمت الإضافة</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-4 h-4" />
                                <span>إضافة للكشف</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>
        )}

        {/* Center/Left Main Stage: Account Statement */}
        <main className="flex flex-1 flex-col h-full bg-[#eef5ff] dark:bg-[#000000] overflow-y-auto p-3 sm:p-5 pb-16 space-y-4 print:block print:h-auto print:overflow-visible print:bg-white print:text-slate-900 print:p-4">
          {/* Print-only Header */}
          <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
            <h1 className="text-xl font-extrabold text-slate-900">
              {APP_NAME} — {projectTitle}
            </h1>
            <div className="text-sm text-slate-700 mt-1">
              سعر النقطة: {pointPrice.toLocaleString()} · مجموع النقاط: {totals.totalPoints} ·
              الإجمالي: {totals.grandTotal.toLocaleString()}
            </div>
          </div>

          {entries.length === 0 ? (
            <div className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl p-8 text-center space-y-2.5 shadow-sm">
              <FileText className="w-11 h-11 text-blue-500/70 mx-auto" />
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-slate-100">
                كشف الحساب فارغ
              </h3>
              <button
                type="button"
                onClick={() => setShowCatalogDrawer(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                <ListPlus className="w-4 h-4" />
                <span>فتح بنود النقاط</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between print:hidden">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100">
                  كشف الحساب ({entries.length} بند)
                </h3>
              </div>

              <div className="bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-2xl overflow-hidden shadow-sm print:bg-white print:border-slate-300">
                <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 sm:gap-3 items-center px-3 sm:px-4 py-3 bg-[#f4f8ff] dark:bg-[#0c0c0f] border-b border-blue-200/80 dark:border-[#26262b] text-xs font-extrabold text-slate-900 dark:text-slate-200 print:bg-slate-100 print:text-slate-900 print:border-slate-300">
                  <div>اسم النقطة</div>
                  <div className="text-center min-w-[76px]">العدد</div>
                  <div className="text-left min-w-[82px]">السعر</div>
                  <div className="w-7 print:hidden" />
                </div>

                <div className="divide-y divide-blue-100 dark:divide-[#2c3440] print:divide-slate-200">
                  {entries.map((entry, idx) => {
                    const entryPoints = computeEntryPoints(
                      entry.quantity,
                      entry.unitStep,
                      entry.selectedPointsPerUnit,
                      entry.heightMeters
                    );
                    const entryAmount =
                      entryPoints * pointPrice + (entry.agreedFixedAmount ?? 0);

                    return (
                      <div
                        key={entry.id}
                        className="grid grid-cols-[1fr_auto_auto_auto] gap-2 sm:gap-3 items-center px-3 sm:px-4 py-2.5 hover:bg-blue-50/70 dark:hover:bg-[#29303b] transition-colors print:text-slate-900"
                      >
                        <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 print:text-slate-900 leading-snug min-w-0">
                          <div>
                            <span className="font-mono-tech text-blue-600 dark:text-blue-400 print:text-blue-700 ml-1">
                              {idx + 1}.
                            </span>
                            {entry.nameAr}
                          </div>
                          <div className="text-[11px] font-mono-tech text-blue-600 dark:text-blue-400 mt-0.5">
                            {entryPoints} نقطة
                          </div>
                        </div>

                        <div className="flex items-center gap-1 min-w-[76px] justify-center print:hidden">
                          <button
                            type="button"
                            onClick={() => adjustEntryQty(entry.id, -1)}
                            className="w-6 h-6 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200 font-extrabold text-xs flex items-center justify-center cursor-pointer"
                          >
                            -
                          </button>
                          <span className="min-w-[24px] text-center text-xs font-mono-tech font-extrabold text-slate-900 dark:text-white">
                            {entry.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustEntryQty(entry.id, 1)}
                            className="w-6 h-6 rounded-lg bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center cursor-pointer"
                          >
                            +
                          </button>
                        </div>

                        <div className="text-left min-w-[82px] text-xs sm:text-sm font-mono-tech font-extrabold text-emerald-700 dark:text-emerald-400 print:text-emerald-700">
                          {entryAmount.toLocaleString()}
                        </div>

                        <button
                          type="button"
                          title="حذف من الكشف"
                          onClick={() => removeEntry(entry.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-slate-800 cursor-pointer print:hidden"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Print-only Notes Card */}
          <section className="hidden print:block bg-amber-50 border border-amber-200 rounded-2xl p-4 space-y-2 text-amber-950">
            <h4 className="text-xs sm:text-sm font-extrabold text-amber-950 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>ملاحظات وشروط احتساب النقاط:</span>
            </h4>
            <ul className="list-disc list-inside space-y-1 text-xs sm:text-sm text-amber-950 leading-relaxed">
              <li>ارتفاع النقطة أكثر من 5 م تضرب ×3، وأكثر من 8 م ×5 (تلقائياً).</li>
              <li>صاحب العمل يتحمل تكاليف السكلة أو الرافعة لهذه الارتفاعات.</li>
              <li>الخطأ والسهو في احتساب النقاط قابل للنقاش.</li>
              <li>يحق للطرفين الطعن أمام الجهة النقابية المختصة.</li>
            </ul>
          </section>

          <div className="hidden print:block text-center text-xs font-extrabold text-slate-900 pt-4 border-t border-slate-300">
            {getBrandingFooterText()}
          </div>
        </main>
      </div>

      {/* Exit Save / Discard Confirmation Modal */}
      {showExitConfirm && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={() => setShowExitConfirm(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] p-5 shadow-2xl space-y-4 text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                تغييرات غير محفوظة
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                لديك تعديلات غير محفوظة في «{projectTitle}». ماذا تريد أن تفعل؟
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const totalPts = totals.totalPoints;
                  const targetId = activeSavedProjIdRef.current ?? `pts_${Date.now()}`;
                  activeSavedProjIdRef.current = targetId;
                  saveProjectToStore({
                    id: targetId,
                    nameAr: projectTitle.trim() || 'حساب مشروع كهرباء',
                    customerName: projectTitle.trim() || undefined,
                    section: 'points',
                    updatedAt: Date.now(),
                    summaryAr: `${totalPts} نقطة · ${entries.length} بند`,
                    payload: { entries, title: projectTitle, pointPrice },
                  });
                  setSavedSnapshotStr(
                    JSON.stringify({ entries, projectTitle, pointPrice })
                  );
                  setShowExitConfirm(false);
                  setScreenMode('saved_list');
                  showPointsToast('انحفظ كشف الحساب بنجاح');
                  onRestoreSavedProject?.({
                    id: targetId,
                    nameAr: projectTitle.trim() || 'حساب مشروع كهرباء',
                    customerName: projectTitle.trim() || undefined,
                    section: 'points',
                    updatedAt: Date.now(),
                    summaryAr: `${totalPts} نقطة · ${entries.length} بند`,
                    payload: { entries, title: projectTitle, pointPrice },
                  });
                }}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold cursor-pointer"
              >
                حفظ
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  setScreenMode('saved_list');
                }}
                className="w-full py-2.5 rounded-xl bg-red-600/90 hover:bg-red-500 text-white text-sm font-extrabold cursor-pointer"
              >
                حذف
              </button>
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-[#0c0c0f] hover:bg-slate-200 dark:hover:bg-[#2a3340] border border-blue-200/70 dark:border-[#26262b] text-slate-800 dark:text-slate-200 text-sm font-extrabold cursor-pointer"
              >
                بقاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Clear Entries Modal */}
      {showClearConfirm && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onClick={() => setShowClearConfirm(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl bg-white dark:bg-[#121215] border border-red-200 dark:border-red-900/60 p-5 shadow-2xl space-y-4 text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                تفريغ كشف الحساب؟
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                راح تنحذف كل البنود ({entries.length}) من هذا الكشف، وتكدر ترجعها بزر التراجع.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={clearAllEntries}
                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
              >
                نعم، تفريغ الكشف
              </button>
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {pointsStatusMsg && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-[120] px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-[#121215] border border-blue-500/60 text-white text-xs font-bold shadow-2xl">
          {pointsStatusMsg}
        </div>
      )}
    </div>
  );
};
