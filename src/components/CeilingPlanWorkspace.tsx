import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clipboard,
  Compass,
  Copy,
  Crop,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  Grid3X3,
  ImagePlus,
  Layers,
  Lightbulb,
  Maximize2,
  Move,
  PackagePlus,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Route,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Spline,
  Square,
  Star,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SwipeableSavedProjectCard } from './SwipeableSavedProjectCard';
import {
  CEILING_ELEMENTS,
  computePolylineMeters,
  CUSTOM_ELEMENT_COLOR_PRESETS,
  DEFAULT_CEILING_ROOMS,
  DEFAULT_PRE_POUR_CHECKLIST,
  findPowerSignalProximityCm,
  getPipeAppearance,
  loadCustomCeilingElements,
  PIPE_TYPE_DEFS,
  PIPE_TYPE_MAP,
  resolveCeilingElementDef,
  saveCustomCeilingElements,
} from '../data/ceilingCatalog';
import { jsPDF } from 'jspdf';
import { buildApiUrl } from '../utils/apiUrl';
import {
  downloadPdfBlob,
  shareOrDownloadPdf,
} from '../utils/exportHelpers';
import {
  AnyCeilingElementType,
  CeilingElement,
  CeilingElementDef,
  CeilingElementType,
  CeilingRoom,
  CeilingWall,
  CeilingWorkflowStage,
  PipePath,
  PipeRouteMode,
  PipeTypeId,
  PrePourCheckItem,
} from '../types/ceiling';
import type { InventoryProjectList } from '../types/inventory';
import { IconActionButton } from './IconActionButton';
import { ProjectPointEntry } from '../types/points';
import { getBrandingFooterText } from '../config/branding';
import {
  loadClientProfiles,
  loadSavedProjects,
  saveProjectToStore,
  SavedProjectMeta,
} from '../utils/projectStore';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { Ceiling360Viewer } from './Ceiling360Viewer';

const CEILING_STORAGE_KEY = 'electrician_ceiling_plan_v1';
const PX_PER_METER = 56;
const WALL_THICKNESS_M = 0.25; // Real-world 25 cm architectural wall thickness

function snapM(val: number, enabled: boolean): number {
  if (!enabled) return Number(val.toFixed(2));
  return Math.round(val * 4) / 4; // 0.25m snap grid
}

function getDefaultControlPoint(pipe: PipePath): { xM: number; yM: number } {
  const first = pipe.points[0] ?? { xM: 0, yM: 0 };
  const last = pipe.points[pipe.points.length - 1] ?? first;
  if (pipe.controlPoint) return pipe.controlPoint;
  const mx = (first.xM + last.xM) / 2;
  const my = (first.yM + last.yM) / 2;
  const dx = last.xM - first.xM;
  const dy = last.yM - first.yM;
  const len = Math.hypot(dx, dy) || 1;
  const offset = Math.min(1.8, Math.max(0.6, len * 0.25));
  return {
    xM: Number((mx - (dy / len) * offset).toFixed(2)),
    yM: Number((my + (dx / len) * offset).toFixed(2)),
  };
}

function perpendicularDistM(
  p: { xM: number; yM: number },
  a: { xM: number; yM: number },
  b: { xM: number; yM: number }
): number {
  const dx = b.xM - a.xM;
  const dy = b.yM - a.yM;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return Math.hypot(p.xM - a.xM, p.yM - a.yM);
  const t = Math.max(0, Math.min(1, ((p.xM - a.xM) * dx + (p.yM - a.yM) * dy) / lenSq));
  return Math.hypot(p.xM - (a.xM + t * dx), p.yM - (a.yM + t * dy));
}

/** Ramer-Douglas-Peucker simplification to eliminate hand-jitter bends while preserving overall path shape */
function simplifyPolylineRdp(
  pts: { xM: number; yM: number }[],
  epsilonM = 0.14
): { xM: number; yM: number }[] {
  if (pts.length <= 2) return pts;
  let maxDist = 0;
  let index = 0;
  const end = pts.length - 1;
  for (let i = 1; i < end; i++) {
    const d = perpendicularDistM(pts[i], pts[0], pts[end]);
    if (d > maxDist) {
      maxDist = d;
      index = i;
    }
  }
  if (maxDist > epsilonM) {
    const left = simplifyPolylineRdp(pts.slice(0, index + 1), epsilonM);
    const right = simplifyPolylineRdp(pts.slice(index), epsilonM);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[end]];
}

/** One light moving-average pass keeps curves silky smooth without shrinking endpoints */
function smoothPipePoints(pts: { xM: number; yM: number }[]): { xM: number; yM: number }[] {
  const simplified = pts.length > 6 ? simplifyPolylineRdp(pts, 0.16) : pts;
  if (simplified.length <= 2) return simplified;
  const out: { xM: number; yM: number }[] = [simplified[0]];
  for (let i = 1; i < simplified.length - 1; i++) {
    const prev = simplified[i - 1];
    const curr = simplified[i];
    const next = simplified[i + 1];
    out.push({
      xM: Number((prev.xM * 0.2 + curr.xM * 0.6 + next.xM * 0.2).toFixed(2)),
      yM: Number((prev.yM * 0.2 + curr.yM * 0.6 + next.yM * 0.2).toFixed(2)),
    });
  }
  out.push(simplified[simplified.length - 1]);
  return out;
}

function buildSmoothFreehandPath(pts: { xM: number; yM: number }[]): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].xM * PX_PER_METER} ${pts[0].yM * PX_PER_METER}`;
  const clean = pts.length > 6 ? smoothPipePoints(pts) : pts;
  if (clean.length === 2) {
    return `M ${clean[0].xM * PX_PER_METER} ${clean[0].yM * PX_PER_METER} L ${clean[1].xM * PX_PER_METER} ${clean[1].yM * PX_PER_METER}`;
  }
  let d = `M ${clean[0].xM * PX_PER_METER} ${clean[0].yM * PX_PER_METER}`;
  for (let i = 1; i < clean.length - 1; i++) {
    const cx = clean[i].xM * PX_PER_METER;
    const cy = clean[i].yM * PX_PER_METER;
    const mx = ((clean[i].xM + clean[i + 1].xM) / 2) * PX_PER_METER;
    const my = ((clean[i].yM + clean[i + 1].yM) / 2) * PX_PER_METER;
    d += ` Q ${cx} ${cy} ${mx} ${my}`;
  }
  const last = clean[clean.length - 1];
  d += ` L ${last.xM * PX_PER_METER} ${last.yM * PX_PER_METER}`;
  return d;
}

function getPipeSvgPath(pipe: PipePath): string {
  const pts = pipe.points;
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].xM * PX_PER_METER} ${pts[0].yM * PX_PER_METER}`;
  const mode = pipe.routeMode ?? 'straight';
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (mode === 'curved') {
    if (pts.length > 2) {
      return buildSmoothFreehandPath(pts);
    }
    const cp = getDefaultControlPoint(pipe);
    return `M ${first.xM * PX_PER_METER} ${first.yM * PX_PER_METER} Q ${cp.xM * PX_PER_METER} ${cp.yM * PX_PER_METER} ${last.xM * PX_PER_METER} ${last.yM * PX_PER_METER}`;
  }
  return pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.xM * PX_PER_METER} ${p.yM * PX_PER_METER}`)
    .join(' ');
}

function computePipeLengthMeters(pipe: PipePath): number {
  const pts = pipe.points;
  if (pts.length < 2) return 0;
  const mode = pipe.routeMode ?? 'straight';
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (mode === 'curved' && pts.length === 2) {
    const cp = getDefaultControlPoint(pipe);
    const steps = 24;
    let total = 0;
    let px = first.xM;
    let py = first.yM;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const omt = 1 - t;
      const nx = omt * omt * first.xM + 2 * omt * t * cp.xM + t * t * last.xM;
      const ny = omt * omt * first.yM + 2 * omt * t * cp.yM + t * t * last.yM;
      total += Math.hypot(nx - px, ny - py);
      px = nx;
      py = ny;
    }
    return Number(total.toFixed(1));
  }
  return computePolylineMeters(pts);
}

function getPipeLabelPoint(pipe: PipePath): { xM: number; yM: number } {
  const pts = pipe.points;
  if (pts.length === 0) return { xM: 0, yM: 0 };
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (pipe.routeMode === 'curved' && pts.length === 2) {
    const cp = getDefaultControlPoint(pipe);
    return {
      xM: 0.25 * first.xM + 0.5 * cp.xM + 0.25 * last.xM,
      yM: 0.25 * first.yM + 0.5 * cp.yM + 0.25 * last.yM,
    };
  }
  return pts[Math.floor(pts.length / 2)] ?? first;
}

export interface BackgroundImageLayer {
  id: string;
  url: string;
  xM: number;
  yM: number;
  widthM: number;
  opacity: number;
  rotationDeg?: number;
  cropPct?: { top: number; right: number; bottom: number; left: number };
}

export interface CeilingSavedPayload {
  rooms: CeilingRoom[];
  walls?: CeilingWall[];
  stage?: CeilingWorkflowStage;
  elements: CeilingElement[];
  pipes: PipePath[];
  checklist: PrePourCheckItem[];
  bgImage: string | null;
  bgWidthM: number;
  bgOpacity: number;
  bgXM?: number;
  bgYM?: number;
  bgLayers?: BackgroundImageLayer[];
}

function resolveBgLayersFromPayload(p: Partial<CeilingSavedPayload>): BackgroundImageLayer[] {
  if (Array.isArray(p.bgLayers) && p.bgLayers.length > 0) {
    return p.bgLayers;
  }
  if (p.bgImage) {
    return [
      {
        id: 'bg_primary',
        url: p.bgImage,
        xM: p.bgXM ?? 0,
        yM: p.bgYM ?? 0,
        widthM: p.bgWidthM ?? 12,
        opacity: p.bgOpacity ?? 0.55,
      },
    ];
  }
  return [];
}

interface CeilingPlanWorkspaceProps {
  onTransferToPoints?: (newEntries: ProjectPointEntry[]) => void;
  onSavePointsProjectDirectly?: (
    entries: ProjectPointEntry[],
    customerName: string,
    title: string
  ) => void;
  savedProjects?: SavedProjectMeta[];
  favoriteProjectIds?: string[];
  onToggleFavoriteProject?: (id: string) => void;
  onDeleteSavedProject?: (proj: SavedProjectMeta) => void;
  onSelectSavedProject?: (proj: SavedProjectMeta) => void;
  onStartNewProject?: () => void;
  externalSeed?: CeilingSavedPayload | null;
  onStateSnapshot?: (payload: CeilingSavedPayload) => void;
  onSaveCurrentProject?: () => void;
  onResetUnsavedBaseline?: () => void;
  onScreenModeChange?: (mode: 'saved_list' | 'editor') => void;
}

export const CeilingPlanWorkspace: React.FC<CeilingPlanWorkspaceProps> = ({
  onTransferToPoints,
  onSavePointsProjectDirectly,
  savedProjects,
  favoriteProjectIds = [],
  onToggleFavoriteProject,
  onDeleteSavedProject,
  onSelectSavedProject,
  onStartNewProject,
  externalSeed,
  onStateSnapshot,
  onSaveCurrentProject,
  onResetUnsavedBaseline,
  onScreenModeChange,
}) => {
  const initial = useMemo<CeilingSavedPayload>(() => {
    if (externalSeed) return externalSeed;
    try {
      const saved = localStorage.getItem(CEILING_STORAGE_KEY);
      if (saved) {
        const p = JSON.parse(saved);
        return {
          rooms: (p.rooms as CeilingRoom[]) ?? DEFAULT_CEILING_ROOMS,
          walls: (p.walls as CeilingWall[]) ?? [],
          stage: (p.stage as CeilingWorkflowStage) ?? 'ceiling',
          elements: (p.elements as CeilingElement[]) ?? [],
          pipes: (p.pipes as PipePath[]) ?? [],
          checklist: (p.checklist as PrePourCheckItem[]) ?? DEFAULT_PRE_POUR_CHECKLIST,
          bgImage: (p.bgImage as string | null) ?? null,
          bgWidthM: (p.bgWidthM as number) ?? 12,
          bgOpacity: (p.bgOpacity as number) ?? 0.55,
          bgXM: (p.bgXM as number) ?? 0,
          bgYM: (p.bgYM as number) ?? 0,
          bgLayers: resolveBgLayersFromPayload(p),
        };
      }
    } catch {
      // ignore
    }
    return {
      rooms: DEFAULT_CEILING_ROOMS,
      walls: [],
      stage: 'ceiling',
      elements: [],
      pipes: [],
      checklist: DEFAULT_PRE_POUR_CHECKLIST,
      bgImage: null,
      bgWidthM: 12,
      bgOpacity: 0.55,
      bgXM: 0,
      bgYM: 0,
      bgLayers: [],
    };
  }, [externalSeed]);

  const [rooms, setRooms] = useState<CeilingRoom[]>(initial.rooms);
  const [walls, setWalls] = useState<CeilingWall[]>(initial.walls ?? []);
  const [activeStage, setActiveStage] = useState<CeilingWorkflowStage>(initial.stage ?? 'ceiling');
  const [elements, setElements] = useState<CeilingElement[]>(initial.elements);
  const [pipes, setPipes] = useState<PipePath[]>(initial.pipes);
  const [checklist, setChecklist] = useState<PrePourCheckItem[]>(initial.checklist);
  const [bgLayers, setBgLayers] = useState<BackgroundImageLayer[]>(() =>
    resolveBgLayersFromPayload(initial)
  );
  const [selectedBgId, setSelectedBgId] = useState<string | null>(
    () => resolveBgLayersFromPayload(initial)[0]?.id ?? null
  );
  const [bgMoveMode, setBgMoveMode] = useState(false);
  const [showBgPopover, setShowBgPopover] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const update = () => setIsDark(document.documentElement.classList.contains('dark'));
    update();
    const obs = new MutationObserver(update);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedElementIds, setSelectedElementIds] = useState<string[]>([]);
  const [pipeMultiVertexMode, setPipeMultiVertexMode] = useState(false);
  const replaceBgInputRef = useRef<HTMLInputElement>(null);
  const didDragPushUndoRef = useRef(false);
  const twoFingerRef = useRef<{
    startDist: number;
    startAngle: number;
    startMidX: number;
    startMidY: number;
    startZoom: number;
    startPanX: number;
    startPanY: number;
    startBgW: number;
    startBgRot: number;
    bgId: string | null;
  } | null>(null);

  const [screenMode, setScreenMode] = useState<'saved_list' | 'editor'>(() =>
    externalSeed ? 'editor' : 'saved_list'
  );
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const editorBaselineJsonRef = useRef<string | null>(null);
  const editorBaselinePayloadRef = useRef<CeilingSavedPayload | null>(null);
  const didDragRef = useRef(false);
  const [undoStack, setUndoStack] = useState<
    {
      rooms: CeilingRoom[];
      walls: CeilingWall[];
      elements: CeilingElement[];
      pipes: PipePath[];
      bgLayers: BackgroundImageLayer[];
    }[]
  >([]);
  const [redoStack, setRedoStack] = useState<
    {
      rooms: CeilingRoom[];
      walls: CeilingWall[];
      elements: CeilingElement[];
      pipes: PipePath[];
      bgLayers: BackgroundImageLayer[];
    }[]
  >([]);
  const snapshotState = () => ({
    rooms: rooms.map((r) => ({ ...r })),
    walls: walls.map((w) => ({ ...w })),
    elements: elements.map((e) => ({ ...e })),
    pipes: pipes.map((p) => ({
      ...p,
      points: p.points.map((pt) => ({ ...pt })),
      controlPoint: p.controlPoint ? { ...p.controlPoint } : undefined,
    })),
    bgLayers: bgLayers.map((b) => ({
      ...b,
      cropPct: b.cropPct ? { ...b.cropPct } : undefined,
    })),
  });
  const pushUndo = () => {
    const snap = snapshotState();
    setUndoStack((prev) => [...prev.slice(-29), snap]);
    setRedoStack([]);
  };
  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    const currentSnap = snapshotState();
    setRedoStack((r) => [...r.slice(-29), currentSnap]);
    setUndoStack((s) => s.slice(0, -1));
    setRooms(prev.rooms);
    setWalls(prev.walls);
    setElements(prev.elements);
    setPipes(prev.pipes);
    setBgLayers(prev.bgLayers);
    setSelectedElementId(null);
    setSelectedPipeId(null);
    setSelectedWallId(null);
  };
  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const currentSnap = snapshotState();
    setUndoStack((u) => [...u.slice(-29), currentSnap]);
    setRedoStack((r) => r.slice(0, -1));
    setRooms(next.rooms);
    setWalls(next.walls);
    setElements(next.elements);
    setPipes(next.pipes);
    setBgLayers(next.bgLayers);
    setSelectedElementId(null);
    setSelectedPipeId(null);
    setSelectedWallId(null);
  };

  // Inline Transfer-to-Points modal state (saves directly WITHOUT leaving Ceiling Plan)
  const [transferModalItems, setTransferModalItems] = useState<ProjectPointEntry[] | null>(null);
  const [transferCustomerName, setTransferCustomerName] = useState('');
  const [transferProjectTitle, setTransferProjectTitle] = useState('كشف نقاط مخطط السقف');
  const [isAiConverting, setIsAiConverting] = useState(false);

  const ceilingSavedList = useMemo(() => {
    const src = savedProjects ?? loadSavedProjects();
    return src.filter((p) => p.section === 'ceiling');
  }, [savedProjects, screenMode]);

  const savedClientNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of loadClientProfiles()) {
      if (c.nameAr.trim()) set.add(c.nameAr.trim());
    }
    for (const p of savedProjects ?? loadSavedProjects()) {
      if (p.customerName?.trim()) set.add(p.customerName.trim());
    }
    return Array.from(set);
  }, [savedProjects, transferModalItems]);

  const activeBgLayer = useMemo(
    () => bgLayers.find((b) => b.id === selectedBgId) ?? bgLayers[0] ?? null,
    [bgLayers, selectedBgId]
  );

  useEffect(() => {
    if (externalSeed) {
      setRooms(externalSeed.rooms);
      setWalls(externalSeed.walls ?? []);
      setActiveStage(externalSeed.stage ?? 'ceiling');
      setElements(externalSeed.elements);
      setPipes(externalSeed.pipes);
      setChecklist(externalSeed.checklist);
      const nextLayers = resolveBgLayersFromPayload(externalSeed);
      setBgLayers(nextLayers);
      setSelectedBgId(nextLayers[0]?.id ?? null);
      setSelectedRoomId(externalSeed.rooms[0]?.id ?? null);
      editorBaselineJsonRef.current = JSON.stringify(externalSeed);
      editorBaselinePayloadRef.current = JSON.parse(JSON.stringify(externalSeed)) as CeilingSavedPayload;
      setScreenMode('editor');
    }
  }, [externalSeed]);

  // Smooth Pan + 2-finger Pinch-Zoom on Blueprint
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // 360° Viewer Modal & Lighting feedback
  const [show360, setShow360] = useState(false);
  const [lightToast, setLightToast] = useState<string | null>(null);
  const showNotice = (msg: string) => {
    setLightToast(msg);
    window.setTimeout(() => {
      setLightToast((cur) => (cur === msg ? null : cur));
    }, 3000);
  };

  const [customElements, setCustomElements] = useState<CeilingElementDef[]>(() =>
    loadCustomCeilingElements()
  );
  const allElementDefs = useMemo<CeilingElementDef[]>(
    () => [...Object.values(CEILING_ELEMENTS), ...customElements],
    [customElements]
  );

  const [showCustomElForm, setShowCustomElForm] = useState(false);
  const [customElName, setCustomElName] = useState('');
  const [customElCode, setCustomElCode] = useState('');
  const [customElColor, setCustomElColor] = useState<string>(CUSTOM_ELEMENT_COLOR_PRESETS[2]);
  const [customElStage, setCustomElStage] = useState<CeilingWorkflowStage>('ceiling');

  const [visibleTypes, setVisibleTypes] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = { pipe_power: true, pipe_signal: true };
    Object.keys(CEILING_ELEMENTS).forEach((k) => {
      map[k] = true;
    });
    loadCustomCeilingElements().forEach((c) => {
      map[c.type] = true;
    });
    return map;
  });

  const [activeTool, setActiveTool] = useState<
    | { kind: 'select' }
    | { kind: 'element'; type: AnyCeilingElementType }
    | { kind: 'pipe'; pipeKind: 'power' | 'signal'; pipeTypeId: PipeTypeId; color: string; labelAr: string }
  >({ kind: 'select' });

  const [pendingPipePoints, setPendingPipePoints] = useState<{ xM: number; yM: number }[]>([]);
  const pendingPipePtsRef = useRef<{ xM: number; yM: number }[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(rooms[0]?.id ?? null);
  const [selectedWallId, setSelectedWallId] = useState<string | null>(null);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [selectedPipeId, setSelectedPipeId] = useState<string | null>(null);
  const [pipeRouteMode, setPipeRouteMode] = useState<PipeRouteMode>('curved');
  const [showGrid, setShowGrid] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [showAddDrawer, setShowAddDrawer] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [clipboard, setClipboard] = useState<
    | { kind: 'element'; data: CeilingElement }
    | { kind: 'room'; data: CeilingRoom }
    | null
  >(null);
  const [lightingDensity, setLightingDensity] = useState<'normal' | 'bright'>('normal');

  // Icon-toggled drawers (closed by default on mobile so canvas occupies the full viewport!)
  const [showToolsDrawer, setShowToolsDrawer] = useState<boolean>(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : false)
  );
  const [showSummaryDrawer, setShowSummaryDrawer] = useState<boolean>(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1280 : false)
  );

  // On-demand Add Room / Wall Modal
  const [addModalTab, setAddModalTab] = useState<'room' | 'wall' | null>(null);

  // New room custom form (supports ANY dimensions)
  const [newRoomName, setNewRoomName] = useState('غرفة جديدة');
  const [newRoomW, setNewRoomW] = useState(4.5);
  const [newRoomL, setNewRoomL] = useState(5.0);

  // Custom numeric wall adder
  const [newWallName, setNewWallName] = useState('حائط فاصل');
  const [newWallLen, setNewWallLen] = useState(3.5);
  const [newWallHeight, setNewWallHeight] = useState(3.2);
  const [newWallOri, setNewWallOri] = useState<'horizontal' | 'vertical'>('horizontal');

  const svgRef = useRef<SVGSVGElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 960, h: 640 });
  const hasAutoFittedRef = useRef(false);

  useEffect(() => {
    if (screenMode !== 'editor') return;
    const el = viewportRef.current;
    if (!el) return;
    hasAutoFittedRef.current = false;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 20 && rect.height > 20) {
        setViewportSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    window.addEventListener('resize', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [screenMode]);

  const dragRef = useRef<
    | { kind: 'element'; id: string; startXM: number; startYM: number; origXM: number; origYM: number; moved?: boolean }
    | { kind: 'room'; id: string; startXM: number; startYM: number; origXM: number; origYM: number }
    | { kind: 'resize_room'; id: string; origXM: number; origYM: number }
    | { kind: 'bg'; id: string; startXM: number; startYM: number; origXM: number; origYM: number }
    | {
        kind: 'pipe_draw';
        pipeKind: 'power' | 'signal';
        pipeTypeId: PipeTypeId;
        color: string;
        labelAr: string;
        startClientX: number;
        startClientY: number;
        startPos: { xM: number; yM: number };
        dragged: boolean;
      }
    | { kind: 'pipe_move'; id: string; startXM: number; startYM: number; startClientX: number; startClientY: number; origPts: { xM: number; yM: number }[]; origCp?: { xM: number; yM: number } }
    | { kind: 'pipe_end'; id: string; end: 'start' | 'end' }
    | { kind: 'pipe_vertex'; id: string; index: number }
    | { kind: 'pipe_cp'; id: string }
    | { kind: 'wall_move'; id: string; startXM: number; startYM: number; startClientX: number; startClientY: number; origXM: number; origYM: number }
    | { kind: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
    | null
  >(null);

  const captureSvgPointer = (pointerId: number) => {
    try {
      svgRef.current?.setPointerCapture(pointerId);
    } catch {
      // ignore if capture is unavailable
    }
  };

  const buildCurrentPayload = (): CeilingSavedPayload => {
    const primaryBg = bgLayers[0] ?? null;
    return {
      rooms,
      walls,
      stage: activeStage,
      elements,
      pipes,
      checklist,
      bgImage: primaryBg ? primaryBg.url : null,
      bgWidthM: primaryBg ? primaryBg.widthM : 12,
      bgOpacity: primaryBg ? primaryBg.opacity : 0.55,
      bgXM: primaryBg ? primaryBg.xM : 0,
      bgYM: primaryBg ? primaryBg.yM : 0,
      bgLayers,
    };
  };

  const isEditorDirty = (): boolean => {
    if (screenMode !== 'editor' || editorBaselineJsonRef.current === null) return false;
    return JSON.stringify(buildCurrentPayload()) !== editorBaselineJsonRef.current;
  };

  const requestExitEditor = () => {
    if (isEditorDirty()) {
      setShowExitConfirm(true);
      return;
    }
    onResetUnsavedBaseline?.();
    setScreenMode('saved_list');
  };

  const handleConfirmExitSave = () => {
    const payload = buildCurrentPayload();
    if (onSaveCurrentProject) {
      onSaveCurrentProject();
    } else {
      saveProjectToStore({
        id: `proj_ceiling_${Date.now()}`,
        section: 'ceiling',
        nameAr: `مخطط سقف ${new Date().toLocaleDateString('ar-IQ')}`,
        updatedAt: Date.now(),
        summaryAr: `${rooms.length} غرف · ${elements.length} عناصر`,
        payload,
      });
    }
    editorBaselineJsonRef.current = JSON.stringify(payload);
    editorBaselinePayloadRef.current = JSON.parse(JSON.stringify(payload)) as CeilingSavedPayload;
    onResetUnsavedBaseline?.();
    setShowExitConfirm(false);
    setScreenMode('saved_list');
  };

  const handleConfirmExitDiscard = () => {
    const base = editorBaselinePayloadRef.current;
    if (base) {
      setRooms(base.rooms ?? DEFAULT_CEILING_ROOMS);
      setWalls(base.walls ?? []);
      setActiveStage(base.stage ?? 'ceiling');
      setElements(base.elements ?? []);
      setPipes(base.pipes ?? []);
      setChecklist(base.checklist ?? DEFAULT_PRE_POUR_CHECKLIST);
      const nextLayers = resolveBgLayersFromPayload(base);
      setBgLayers(nextLayers);
      setSelectedBgId(nextLayers[0]?.id ?? null);
      try {
        localStorage.setItem(CEILING_STORAGE_KEY, JSON.stringify(base));
      } catch {
        // ignore
      }
    }
    onResetUnsavedBaseline?.();
    setShowExitConfirm(false);
    setScreenMode('saved_list');
  };

  useSubBackHandler(
    showExitConfirm ||
      Boolean(transferModalItems) ||
      Boolean(addModalTab) ||
      showAddDrawer ||
      showLegend ||
      Boolean(selectedPipeId) ||
      Boolean(selectedWallId) ||
      showBgPopover ||
      show360 ||
      (showToolsDrawer && typeof window !== 'undefined' && window.innerWidth < 1024) ||
      (showSummaryDrawer && typeof window !== 'undefined' && window.innerWidth < 1280) ||
      screenMode === 'editor',
    () => {
      if (showExitConfirm) {
        setShowExitConfirm(false);
        return;
      }
      if (transferModalItems) {
        setTransferModalItems(null);
        return;
      }
      if (showAddDrawer) {
        setShowAddDrawer(false);
        return;
      }
      if (showLegend) {
        setShowLegend(false);
        return;
      }
      if (addModalTab) {
        setAddModalTab(null);
        return;
      }
      if (selectedPipeId) {
        setSelectedPipeId(null);
        return;
      }
      if (selectedWallId) {
        setSelectedWallId(null);
        return;
      }
      if (showBgPopover) {
        setShowBgPopover(false);
        return;
      }
      if (show360) {
        setShow360(false);
        return;
      }
      if (showToolsDrawer && typeof window !== 'undefined' && window.innerWidth < 1024) {
        setShowToolsDrawer(false);
        return;
      }
      if (showSummaryDrawer && typeof window !== 'undefined' && window.innerWidth < 1280) {
        setShowSummaryDrawer(false);
        return;
      }
      if (screenMode === 'editor') {
        requestExitEditor();
      }
    }
  );

  useEffect(() => {
    const primaryBg = bgLayers[0] ?? null;
    const payload: CeilingSavedPayload = {
      rooms,
      walls,
      stage: activeStage,
      elements,
      pipes,
      checklist,
      bgImage: primaryBg ? primaryBg.url : null,
      bgWidthM: primaryBg ? primaryBg.widthM : 12,
      bgOpacity: primaryBg ? primaryBg.opacity : 0.55,
      bgXM: primaryBg ? primaryBg.xM : 0,
      bgYM: primaryBg ? primaryBg.yM : 0,
      bgLayers,
    };
    if (screenMode === 'editor') {
      if (editorBaselineJsonRef.current === null) {
        editorBaselineJsonRef.current = JSON.stringify(payload);
        editorBaselinePayloadRef.current = JSON.parse(JSON.stringify(payload)) as CeilingSavedPayload;
      }
      onStateSnapshot?.(payload);
    }
    try {
      localStorage.setItem(CEILING_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [rooms, walls, activeStage, elements, pipes, checklist, bgLayers, screenMode, onStateSnapshot]);

  useEffect(() => {
    onScreenModeChange?.(screenMode);
  }, [screenMode, onScreenModeChange]);

  // Dynamic SVG bounds so arbitrarily large rooms & background layers always fit cleanly
  const svgWorld = useMemo(() => {
    let maxXM = 17;
    let maxYM = 11.4;
    for (const r of rooms) {
      maxXM = Math.max(maxXM, r.xM + r.widthM + 1.5);
      maxYM = Math.max(maxYM, r.yM + r.lengthM + 1.5);
    }
    for (const bg of bgLayers) {
      maxXM = Math.max(maxXM, bg.xM + bg.widthM + 1);
      maxYM = Math.max(maxYM, bg.yM + bg.widthM * 0.75 + 1);
    }
    return {
      wPx: Math.round(maxXM * PX_PER_METER),
      hPx: Math.round(maxYM * PX_PER_METER),
    };
  }, [rooms, bgLayers]);

  const fitToBlueprint = (targetW = viewportSize.w, targetH = viewportSize.h) => {
    if (targetW < 40 || targetH < 40) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const r of rooms) {
      minX = Math.min(minX, r.xM * PX_PER_METER);
      minY = Math.min(minY, r.yM * PX_PER_METER);
      maxX = Math.max(maxX, (r.xM + r.widthM) * PX_PER_METER);
      maxY = Math.max(maxY, (r.yM + r.lengthM) * PX_PER_METER);
    }
    if (!Number.isFinite(minX)) {
      minX = 0;
      minY = 0;
      maxX = svgWorld.wPx;
      maxY = svgWorld.hPx;
    }
    const contentW = Math.max(220, maxX - minX + 80);
    const contentH = Math.max(220, maxY - minY + 80);
    const nextZoom = Number(
      Math.min(1.35, Math.max(0.45, Math.min(targetW / contentW, targetH / contentH) * 0.92)).toFixed(2)
    );
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    setZoom(nextZoom);
    setPan({
      x: Math.round(targetW / 2 - cx * nextZoom),
      y: Math.round(targetH / 2 - cy * nextZoom),
    });
  };

  const findRoomAtPoint = (xM: number, yM: number): CeilingRoom | null => {
    for (let i = rooms.length - 1; i >= 0; i--) {
      const r = rooms[i];
      if (xM >= r.xM && xM <= r.xM + r.widthM && yM >= r.yM && yM <= r.yM + r.lengthM) {
        return r;
      }
    }
    return null;
  };

  const focusRoom = (rm: CeilingRoom) => {
    setSelectedRoomId(rm.id);
    setPendingPipePoints([]);
    setSelectedPipeId(null);
    setSelectedWallId(null);
    const cx = (rm.xM + rm.widthM / 2) * PX_PER_METER;
    const cy = (rm.yM + rm.lengthM / 2) * PX_PER_METER;
    setPan({
      x: Math.round(viewportSize.w / 2 - cx * zoom),
      y: Math.round(viewportSize.h / 2 - cy * zoom),
    });
  };

  useEffect(() => {
    if (!hasAutoFittedRef.current && viewportSize.w > 120 && viewportSize.h > 120) {
      hasAutoFittedRef.current = true;
      fitToBlueprint(viewportSize.w, viewportSize.h);
    }
  }, [viewportSize.w, viewportSize.h]);

  const clientToMeters = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { xM: 0, yM: 0 };
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const transformed = pt.matrixTransform(ctm.inverse());
      return {
        xM: Math.round((transformed.x / PX_PER_METER) * 4) / 4,
        yM: Math.round((transformed.y / PX_PER_METER) * 4) / 4,
      };
    }
    const rect = svg.getBoundingClientRect();
    const vbW = viewportSize.w / zoom;
    const vbH = viewportSize.h / zoom;
    const vbX = -pan.x / zoom;
    const vbY = -pan.y / zoom;
    const px = vbX + ((clientX - rect.left) / Math.max(1, rect.width)) * vbW;
    const py = vbY + ((clientY - rect.top) / Math.max(1, rect.height)) * vbH;
    return {
      xM: Math.round((px / PX_PER_METER) * 4) / 4,
      yM: Math.round((py / PX_PER_METER) * 4) / 4,
    };
  };

  const clientToMetersRaw = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { xM: 0, yM: 0 };
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const transformed = pt.matrixTransform(ctm.inverse());
      return {
        xM: Number((transformed.x / PX_PER_METER).toFixed(2)),
        yM: Number((transformed.y / PX_PER_METER).toFixed(2)),
      };
    }
    const rect = svg.getBoundingClientRect();
    const vbW = viewportSize.w / zoom;
    const vbH = viewportSize.h / zoom;
    const vbX = -pan.x / zoom;
    const vbY = -pan.y / zoom;
    const px = vbX + ((clientX - rect.left) / Math.max(1, rect.width)) * vbW;
    const py = vbY + ((clientY - rect.top) / Math.max(1, rect.height)) * vbH;
    return {
      xM: Number((px / PX_PER_METER).toFixed(2)),
      yM: Number((py / PX_PER_METER).toFixed(2)),
    };
  };

  const updateActiveBgLayer = (patch: Partial<BackgroundImageLayer>, targetId?: string) => {
    const id = targetId ?? activeBgLayer?.id;
    if (!id) return;
    setBgLayers((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const handleDuplicateActiveBgLayer = () => {
    if (!activeBgLayer) return;
    const copy: BackgroundImageLayer = {
      ...activeBgLayer,
      id: `bg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      xM: Number((activeBgLayer.xM + 1.5).toFixed(2)),
      yM: Number((activeBgLayer.yM + 1.5).toFixed(2)),
    };
    setBgLayers((prev) => [...prev, copy]);
    setSelectedBgId(copy.id);
    setBgMoveMode(true);
  };

  const handleDeleteActiveBgLayer = () => {
    if (!activeBgLayer) return;
    setBgLayers((prev) => {
      const next = prev.filter((b) => b.id !== activeBgLayer.id);
      setSelectedBgId(next[0]?.id ?? null);
      if (next.length === 0) {
        setShowBgPopover(false);
        setBgMoveMode(false);
      }
      return next;
    });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const newLayer: BackgroundImageLayer = {
          id: `bg_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          url: reader.result,
          xM: 0,
          yM: 0,
          widthM: 12,
          opacity: 0.55,
        };
        setBgLayers((prev) => [...prev, newLayer]);
        setSelectedBgId(newLayer.id);
        setBgMoveMode(true);
        showNotice('تم إدراج الصورة كخلفية جاهزة للرسم فوقها');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAnalyzeBgWithAi = async () => {
    if (!activeBgLayer) {
      showNotice('ارفع صورة السقف أو الرسم الورقي أولاً');
      return;
    }
    if (!navigator.onLine) {
      setBgMoveMode(false);
      showNotice('لا يوجد إنترنت — تم تفعيل وضع الرسم اليدوي فوق الصورة');
      return;
    }
    setIsAiConverting(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
    try {
      const res = await fetch(buildApiUrl('/api/ceiling-analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: activeBgLayer.url }),
        signal: controller.signal,
      });
      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.includes('application/json');
      if (!res.ok) {
        if (isJson) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || `تعذّر تحليل الصورة (رمز ${res.status})`);
        }
        if (res.status === 404) {
          throw new Error('مسار تحليل المخطط غير متوفر على الخادم الحالي (404)');
        }
        throw new Error(`الخادم لم يُرجع استجابة صالحة (رمز ${res.status})`);
      }
      const data = isJson
        ? ((await res.json()) as {
            rooms?: CeilingRoom[];
            elements?: CeilingElement[];
          })
        : {};
      if (Array.isArray(data.rooms) && data.rooms.length > 0) {
        pushUndo();
        setRooms(data.rooms);
        if (Array.isArray(data.elements)) setElements(data.elements);
        showNotice('تم تحويل الصورة إلى مخطط تفاعلي بنجاح');
      } else {
        throw new Error('لم يُعثر على غرف واضحة في الصورة');
      }
    } catch (err) {
      setBgMoveMode(false);
      let msg = 'الذكاء الاصطناعي غير متوفر حالياً';
      if (err instanceof DOMException && err.name === 'AbortError') {
        msg = 'انتهت مهلة انتظار التحليل (45 ثانية)';
      } else if (err instanceof Error && err.message && err.message !== 'unavailable') {
        msg = err.message;
      }
      showNotice(`${msg} — تم الإبقاء على الصورة للرسم اليدوي فوقها`);
    } finally {
      window.clearTimeout(timeoutId);
      setIsAiConverting(false);
    }
  };

  const handleAddRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const id = `rm_${Date.now()}`;
    const newRm: CeilingRoom = {
      id,
      nameAr: newRoomName.trim() || 'غرفة',
      xM: 1,
      yM: 1,
      widthM: Math.max(0.5, Number(newRoomW) || 4),
      lengthM: Math.max(0.5, Number(newRoomL) || 4),
    };
    setRooms((prev) => [...prev, newRm]);
    setSelectedRoomId(id);
  };

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) ?? null,
    [rooms, selectedRoomId]
  );

  const updateSelectedRoom = (patch: Partial<CeilingRoom>) => {
    if (!selectedRoomId) return;
    setRooms((prev) =>
      prev.map((r) => (r.id === selectedRoomId ? { ...r, ...patch } : r))
    );
  };

  const handleAutoDistributeLighting = () => {
    const room = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0];
    if (!room) return;
    const areaM2 = Number((room.widthM * room.lengthM).toFixed(1));
    const spacing = lightingDensity === 'bright' ? 1.6 : 2.15;
    const cols = Math.max(1, Math.round(room.widthM / spacing));
    const rows = Math.max(1, Math.round(room.lengthM / spacing));

    const stepX = room.widthM / cols;
    const stepY = room.lengthM / rows;

    const created: CeilingElement[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        created.push({
          id: `el_${Date.now()}_${r}_${c}_${Math.random().toString(36).slice(2, 5)}`,
          type: 'lighting_junction',
          xM: Number((room.xM + stepX * (c + 0.5)).toFixed(2)),
          yM: Number((room.yM + stepY * (r + 0.5)).toFixed(2)),
          label: `إنارة ${created.length + 1}`,
        });
      }
    }
    pushUndo();
    setElements((prev) => [...prev, ...created]);
    setLightToast(`مساحة ${room.nameAr} (${areaM2} م²): تم توزيع ${created.length} نقطة إنارة`);
    window.setTimeout(() => setLightToast(null), 3200);
  };

  const finishPipePath = () => {
    if (pendingPipePoints.length >= 2 && activeTool.kind === 'pipe') {
      pushUndo();
      const newPipe: PipePath = {
        id: `pipe_${Date.now()}`,
        kind: activeTool.pipeKind,
        pipeTypeId: activeTool.pipeTypeId,
        color: activeTool.color,
        points: pendingPipePoints,
        routeMode: pipeRouteMode,
        labelAr: activeTool.labelAr,
      };
      setPipes((prev) => [...prev, newPipe]);
      setSelectedPipeId(newPipe.id);
    }
    setPendingPipePoints([]);
  };

  const handleCreateCustomElement = () => {
    const cleanName = customElName.trim();
    if (!cleanName) {
      showNotice('اكتب اسم العنصر أولاً');
      return;
    }
    const rawCode = customElCode.trim().toUpperCase();
    const shortCode = (rawCode || cleanName.replace(/\s+/g, '').slice(0, 3)).toUpperCase();
    const newDef: CeilingElementDef = {
      type: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      nameAr: cleanName,
      shortCode: shortCode || 'C',
      color: customElColor,
      layerCategory:
        customElStage === 'finishing'
          ? 'wall'
          : customElStage === 'closure'
          ? 'closure'
          : 'lighting',
      stage: customElStage,
      defaultHeightM: customElStage === 'finishing' ? 1.2 : undefined,
      isCustom: true,
    };
    const nextList = [...customElements, newDef];
    setCustomElements(nextList);
    saveCustomCeilingElements(nextList);
    setVisibleTypes((prev) => ({ ...prev, [newDef.type]: true }));
    setCustomElName('');
    setCustomElCode('');
    setShowCustomElForm(false);
    setActiveTool({ kind: 'element', type: newDef.type });
    setShowAddDrawer(false);
    showNotice(`تمت إضافة «${newDef.nameAr}» — المس المخطط لوضعه`);
  };

  const handleDeleteCustomElement = (typeId: string) => {
    const nextList = customElements.filter((c) => c.type !== typeId);
    setCustomElements(nextList);
    saveCustomCeilingElements(nextList);
    if (activeTool.kind === 'element' && activeTool.type === typeId) {
      setActiveTool({ kind: 'select' });
    }
    showNotice('تم حذف العنصر المخصص من القائمة');
  };

  const handleCopySelected = () => {
    if (selectedElementId) {
      const el = elements.find((x) => x.id === selectedElementId);
      if (el) {
        setClipboard({ kind: 'element', data: { ...el } });
        setLightToast(`تم نسخ «${el.label}»`);
        window.setTimeout(() => setLightToast(null), 1600);
      }
    } else if (selectedRoomId) {
      const rm = rooms.find((x) => x.id === selectedRoomId);
      if (rm) {
        setClipboard({ kind: 'room', data: { ...rm } });
        setLightToast(`تم نسخ غرفة «${rm.nameAr}»`);
        window.setTimeout(() => setLightToast(null), 1600);
      }
    }
  };

  const handlePasteClipboard = () => {
    if (!clipboard) return;
    pushUndo();
    if (clipboard.kind === 'element') {
      const id = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      setElements((prev) => [
        ...prev,
        { ...clipboard.data, id, xM: Number((clipboard.data.xM + 0.6).toFixed(2)), yM: Number((clipboard.data.yM + 0.6).toFixed(2)) },
      ]);
      setSelectedElementId(id);
    } else {
      const id = `rm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      setRooms((prev) => [
        ...prev,
        { ...clipboard.data, id, xM: Number((clipboard.data.xM + 1).toFixed(2)), yM: Number((clipboard.data.yM + 1).toFixed(2)) },
      ]);
      setSelectedRoomId(id);
    }
  };

  const handleTransferCeilingToInventory = () => {
    try {
      const raw = localStorage.getItem('electrician_inventory_projects_v1');
      const existing: InventoryProjectList[] = raw ? JSON.parse(raw) : [];
      const lines: InventoryProjectList['lines'] = [];
      const now = Date.now();
      allElementDefs.forEach((def) => {
        const count = inventory.counts[def.type] || 0;
        if (count > 0) {
          lines.push({
            id: `ceil_el_${def.type}_${now}`,
            name: def.nameAr,
            category: def.layerCategory === 'lighting' ? 'lighting' : 'boxes',
            unit: def.type === 'profile_led' ? 'متر' : 'قطعة',
            baseQty: def.type === 'profile_led' ? inventory.profileMeters : count,
            wastePercentApplied: 0,
            finalQty: def.type === 'profile_led' ? inventory.profileMeters : count,
            disbursedQty: 0,
            source: 'manual',
          });
        }
      });
      inventory.pipeBreakdown.forEach((grp) => {
        if (grp.meters > 0) {
          lines.push({
            id: `ceil_pipe_${grp.key}_${now}`,
            name: `أنبوب: ${grp.nameAr}`,
            category: 'pipes',
            unit: 'متر',
            baseQty: grp.meters,
            wastePercentApplied: 0,
            finalQty: grp.meters,
            disbursedQty: 0,
            source: 'manual',
          });
        }
      });
      if (lines.length === 0) return;
      const newInv: InventoryProjectList = {
        id: `inv_from_ceil_${now}`,
        projectName: `جرد مخطط السقف — ${new Date().toLocaleDateString('ar-IQ')}`,
        customerName: transferCustomerName || '',
        wastePercent: 0,
        lines,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(
        'electrician_inventory_projects_v1',
        JSON.stringify([newInv, ...(Array.isArray(existing) ? existing : [])])
      );
      setLightToast(`تم نقل ${lines.length} مادة (مع مجموع الأنابيب) إلى جرد المواد`);
      window.setTimeout(() => setLightToast(null), 3000);
    } catch {
      setLightToast('تعذر النقل إلى جرد المواد');
      window.setTimeout(() => setLightToast(null), 2500);
    }
  };

  const handleAddWall = (wall: CeilingWall) => {
    setWalls((prev) => [...prev, wall]);
  };

  const handleDeleteWall = (wallId: string) => {
    setWalls((prev) => prev.filter((w) => w.id !== wallId));
  };

  const handleAddWallFromSidebar = (e: React.FormEvent) => {
    e.preventDefault();
    const baseRoom = selectedRoom ?? rooms[0];
    handleAddWall({
      id: `wall_${Date.now()}`,
      nameAr: newWallName.trim() || 'حائط',
      xM: baseRoom ? Number((baseRoom.xM + 0.5).toFixed(1)) : 1,
      yM: baseRoom ? Number((baseRoom.yM + baseRoom.lengthM / 2).toFixed(1)) : 2,
      lengthM: Math.max(0.5, Number(newWallLen) || 3),
      orientation: newWallOri,
      heightM: Math.max(1, Number(newWallHeight) || 3.2),
    });
  };

  const handleCanvasClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    const pos = clientToMeters(e.clientX, e.clientY);
    const hitRoom = findRoomAtPoint(pos.xM, pos.yM);

    if (activeTool.kind === 'element') {
      if (hitRoom) setSelectedRoomId(hitRoom.id);
      pushUndo();
      const def =
        allElementDefs.find((d) => d.type === activeTool.type) ??
        resolveCeilingElementDef(
          { id: 'tmp', type: activeTool.type, xM: 0, yM: 0, label: 'C' },
          customElements
        );
      const countSame = elements.filter((el) => el.type === activeTool.type).length;
      const newId = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      setElements((prev) => [
        ...prev,
        {
          id: newId,
          type: activeTool.type,
          xM: pos.xM,
          yM: pos.yM,
          label: `${def.shortCode}${countSame + 1}`,
          lengthM: activeTool.type === 'profile_led' ? 3 : undefined,
          mountHeightM: def.defaultHeightM,
          stage: def.stage,
          customMeta: def.isCustom
            ? {
                nameAr: def.nameAr,
                shortCode: def.shortCode,
                color: def.color,
                layerCategory: def.layerCategory,
                stage: def.stage,
              }
            : undefined,
        },
      ]);
      setSelectedElementId(newId);
    } else if (activeTool.kind === 'pipe') {
      // Pipe drawing happens strictly via drag/swipe onPointerDown/Move/Up (single tap never draws)
      setSelectedElementId(null);
      setSelectedPipeId(null);
      setSelectedWallId(null);
      setSelectedRoomId(null);
      setShowBgPopover(false);
    } else {
      // Tapping a room selects it immediately on the first tap; tapping empty space deselects everything
      const hitPos = clientToMetersRaw(e.clientX, e.clientY);
      const hitRoom = findRoomAtPoint(hitPos.xM, hitPos.yM);
      if (hitRoom) {
        setSelectedRoomId(hitRoom.id);
        setSelectedElementId(null);
        setSelectedPipeId(null);
        setSelectedWallId(null);
        setShowBgPopover(false);
        setPipeMultiVertexMode(false);
        return;
      }
      setSelectedElementId(null);
      setSelectedPipeId(null);
      setSelectedWallId(null);
      setSelectedRoomId(null);
      setShowBgPopover(false);
      setPipeMultiVertexMode(false);
      if (multiSelectMode) {
        setSelectedElementIds([]);
      }
    }
  };

  const handleSvgDrop = (e: React.DragEvent<SVGSVGElement>) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('application/x-ceiling-el') as AnyCeilingElementType;
    const def = allElementDefs.find((d) => d.type === type);
    if (!type || !def) return;
    const pos = clientToMeters(e.clientX, e.clientY);
    const countSame = elements.filter((el) => el.type === type).length;
    const newId = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setElements((prev) => [
      ...prev,
      {
        id: newId,
        type,
        xM: pos.xM,
        yM: pos.yM,
        label: `${def.shortCode}${countSame + 1}`,
        lengthM: type === 'profile_led' ? 3 : undefined,
        mountHeightM: def.defaultHeightM,
        stage: def.stage,
        customMeta: def.isCustom
          ? {
              nameAr: def.nameAr,
              shortCode: def.shortCode,
              color: def.color,
              layerCategory: def.layerCategory,
              stage: def.stage,
            }
          : undefined,
      },
    ]);
    setSelectedElementId(newId);
  };

  const inventory = useMemo(() => {
    const counts: Record<string, number> = {};
    allElementDefs.forEach((d) => {
      counts[d.type] = 0;
    });
    let profileMeters = 0;

    for (const el of elements) {
      counts[el.type] = (counts[el.type] || 0) + 1;
      if (el.type === 'profile_led') {
        profileMeters += el.lengthM ?? 3;
      }
    }

    const powerPipes = pipes.filter((p) => p.kind === 'power');
    const signalPipes = pipes.filter((p) => p.kind === 'signal');
    const powerPipeMeters = Number(
      powerPipes.reduce((sum, p) => sum + computePipeLengthMeters(p), 0).toFixed(1)
    );
    const signalPipeMeters = Number(
      signalPipes.reduce((sum, p) => sum + computePipeLengthMeters(p), 0).toFixed(1)
    );

    const pipeGroupMap = new Map<
      string,
      { key: string; nameAr: string; color: string; meters: number }
    >();
    pipes.forEach((p) => {
      const app = getPipeAppearance(p);
      const key = `${app.pipeTypeId}_${app.color}_${app.nameAr}`;
      const existing = pipeGroupMap.get(key);
      const len = computePipeLengthMeters(p);
      if (existing) {
        existing.meters = Number((existing.meters + len).toFixed(1));
      } else {
        pipeGroupMap.set(key, {
          key,
          nameAr: app.nameAr,
          color: app.color,
          meters: Number(len.toFixed(1)),
        });
      }
    });

    const minSeparationCm = findPowerSignalProximityCm(powerPipes, signalPipes);

    return {
      counts,
      profileMeters: Number(profileMeters.toFixed(1)),
      powerPipeMeters,
      signalPipeMeters,
      pipeBreakdown: Array.from(pipeGroupMap.values()),
      minSeparationCm,
    };
  }, [elements, pipes, allElementDefs]);

  const handleTransferInventoryToCalculator = () => {
    const now = Date.now();
    const transferred: ProjectPointEntry[] = [];

    if (inventory.counts.lighting_junction > 0) {
      transferred.push({
        id: `tr_light_${now}`,
        catalogId: 'pt_24',
        number: 24,
        nameAr: 'جوزة مفردة / جكشن إنارة بالسقف',
        quantity: inventory.counts.lighting_junction,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 2,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من مخطط السقف',
      });
    }
    if (inventory.profileMeters > 0) {
      transferred.push({
        id: `tr_prof_${now}`,
        catalogId: 'pt_56',
        number: 56,
        nameAr: 'بروفايل بالصب أو جداري أو واجهات، لكل متر',
        quantity: inventory.profileMeters,
        unit: 'meter',
        unitStep: 1,
        selectedPointsPerUnit: 5,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من مخطط السقف',
      });
    }
    if (inventory.counts.fan_junction > 0) {
      transferred.push({
        id: `tr_fan_${now}`,
        catalogId: 'pt_32',
        number: 32,
        nameAr: 'مروحة 3 ريشة مع التركيب',
        quantity: inventory.counts.fan_junction,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 2,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من مخطط السقف',
      });
    }
    if (inventory.counts.ac_pipe > 0) {
      transferred.push({
        id: `tr_ac_${now}`,
        catalogId: 'pt_30',
        number: 30,
        nameAr: 'بوري سبلت مع البوكس',
        quantity: inventory.counts.ac_pipe,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 5,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من مخطط السقف',
      });
    }
    if (inventory.counts.satellite_pipe > 0) {
      transferred.push({
        id: `tr_sat_${now}`,
        catalogId: 'pt_60',
        number: 60,
        nameAr: 'رسيفر ستلايت داخل بنل، لكل خط وطابق',
        quantity: inventory.counts.satellite_pipe,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 2,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من مخطط السقف',
      });
    }
    if (inventory.counts.camera_pipe > 0) {
      transferred.push({
        id: `tr_cam_${now}`,
        catalogId: 'pt_44',
        number: 44,
        nameAr: 'مجمع كاميرات',
        quantity: inventory.counts.camera_pipe,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 5,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من مخطط السقف',
      });
    }
    if (inventory.powerPipeMeters > 0) {
      transferred.push({
        id: `tr_pow_${now}`,
        catalogId: 'pt_40',
        number: 40,
        nameAr: 'سنكل داخل بوري 6-35 ملم، لكل 2 متر',
        quantity: inventory.powerPipeMeters,
        unit: 'meter',
        unitStep: 2,
        selectedPointsPerUnit: 1,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'أمتار أنابيب القدرة من مخطط السقف',
      });
    }
    if (inventory.counts.sub_board + inventory.counts.main_panel > 0) {
      transferred.push({
        id: `tr_panel_${now}`,
        catalogId: 'pt_70',
        number: 70,
        nameAr: 'بنل+قاطع+جهاز تحويل',
        quantity: inventory.counts.sub_board + inventory.counts.main_panel,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 18,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'اللوحات والبدي سيركت من مخطط السقف',
      });
    }

    const wallOutletsCount =
      inventory.counts.wall_socket + inventory.counts.wall_switch + inventory.counts.wall_ac_switch;
    if (wallOutletsCount > 0) {
      transferred.push({
        id: `tr_wall_sw_${now}`,
        catalogId: 'pt_24',
        number: 24,
        nameAr: 'مفاتيح وبرايز جدارية (مرحلة التشطيب)',
        quantity: wallOutletsCount,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 2,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من التشطيب على الحوائط',
      });
    }
    if (inventory.counts.wall_sconce > 0) {
      transferred.push({
        id: `tr_sconce_${now}`,
        catalogId: 'pt_26',
        number: 26,
        nameAr: 'براكيت جداري جاهز',
        quantity: inventory.counts.wall_sconce,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 2,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من التشطيب على الحوائط',
      });
    }
    if (inventory.counts.wall_data > 0) {
      transferred.push({
        id: `tr_net_${now}`,
        catalogId: 'pt_45',
        number: 45,
        nameAr: 'مغذي نت',
        quantity: inventory.counts.wall_data,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 5,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من التشطيب على الحوائط',
      });
    }
    if (inventory.counts.wall_intercom > 0) {
      transferred.push({
        id: `tr_int_${now}`,
        catalogId: 'pt_35',
        number: 35,
        nameAr: 'حاكية / إنتركم',
        quantity: inventory.counts.wall_intercom,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 5,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من التشطيب على الحوائط',
      });
    }
    if (inventory.counts.trim_fixture > 0) {
      transferred.push({
        id: `tr_fix_${now}`,
        catalogId: 'pt_22',
        number: 22,
        nameAr: 'ثرية سقفية جاهزة (التقفيل)',
        quantity: inventory.counts.trim_fixture,
        unit: 'count',
        unitStep: 1,
        selectedPointsPerUnit: 5,
        isAgreedByContract: false,
        heightMeters: 3,
        noteAr: 'مرحّل من التقفيل النهائي',
      });
    }

    if (transferred.length === 0) {
      showNotice('لا توجد عناصر أو أنابيب للترحيل بعد');
      return;
    }
    setTransferModalItems(transferred);
    setTransferProjectTitle(`كشف نقاط السقف — ${new Date().toLocaleDateString('ar-IQ')}`);
  };

  const handleConfirmInlineTransfer = () => {
    if (!transferModalItems || transferModalItems.length === 0) return;
    const cleanTitle = transferProjectTitle.trim() || 'كشف نقاط مخطط السقف';
    const cleanCustomer = transferCustomerName.trim();
    if (onSavePointsProjectDirectly) {
      onSavePointsProjectDirectly(transferModalItems, cleanCustomer, cleanTitle);
    } else {
      const totalPts = transferModalItems.reduce(
        (acc, item) => acc + item.quantity * item.selectedPointsPerUnit,
        0
      );
      saveProjectToStore({
        id: `pts_ceil_${Date.now()}`,
        nameAr: cleanTitle,
        customerName: cleanCustomer || undefined,
        section: 'points',
        updatedAt: Date.now(),
        summaryAr: `${totalPts} نقطة · ${transferModalItems.length} بند (من مخطط السقف)`,
        payload: {
          entries: transferModalItems,
          title: cleanTitle,
          pointPrice: 5000,
        },
      });
    }
    setTransferModalItems(null);
    showNotice('تم حفظ الكشف داخل ملفات حاسبة النقاط بنجاح دون مغادرة المخطط');
  };

  const handleExportCeilingPng = (mode: 'download' | 'share' = 'download') => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svgClone = svgEl.cloneNode(true) as SVGSVGElement;
    svgClone.setAttribute('viewBox', `0 0 ${svgWorld.wPx} ${svgWorld.hPx}`);
    svgClone.setAttribute('width', String(svgWorld.wPx));
    svgClone.setAttribute('height', String(svgWorld.hPx));
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgClone);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = async () => {
      const w = 1120;
      const h = 860;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        return;
      }

      const footerTxt = getBrandingFooterText();
      ctx.fillStyle = isDark ? '#0f172a' : '#f8fafc';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = isDark ? '#020617' : '#0f172a';
      ctx.fillRect(0, 0, w, 64);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px Noto Naskh Arabic, Tahoma, Arial';
      ctx.textAlign = 'right';
      ctx.fillText('مخطط السقف قبل الصب — الجرد الهندسي ومسارات الأنابيب', w - 28, 40);

      ctx.drawImage(img, 36, 76, w - 72, 718);
      ctx.strokeStyle = isDark ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(36, 76, w - 72, 718);

      // Build compact used-symbols legend drawn DIRECTLY in the bottom corner of the blueprint sheet
      interface LegendRow {
        kind: 'element' | 'pipe';
        color: string;
        shortCode?: string;
        dashed?: boolean;
        nameAr: string;
        qtyText: string;
      }
      const usedRows: LegendRow[] = [];
      allElementDefs.forEach((def) => {
        const count = inventory.counts[def.type] || 0;
        if (count > 0) {
          usedRows.push({
            kind: 'element',
            color: def.color,
            shortCode: def.shortCode,
            nameAr: def.nameAr,
            qtyText:
              def.type === 'profile_led' ? `${count} (${inventory.profileMeters}م)` : `${count}`,
          });
        }
      });
      const pipeGroupCountMap = new Map<
        string,
        { nameAr: string; color: string; dashed: boolean; count: number; meters: number }
      >();
      pipes.forEach((p) => {
        const app = getPipeAppearance(p);
        const key = `${app.pipeTypeId}_${app.color}_${app.nameAr}_${app.isDashed ? 1 : 0}`;
        const len = computePipeLengthMeters(p);
        const cur = pipeGroupCountMap.get(key);
        if (cur) {
          cur.count += 1;
          cur.meters = Number((cur.meters + len).toFixed(1));
        } else {
          pipeGroupCountMap.set(key, {
            nameAr: app.nameAr,
            color: app.color,
            dashed: app.isDashed,
            count: 1,
            meters: Number(len.toFixed(1)),
          });
        }
      });
      pipeGroupCountMap.forEach((grp) => {
        usedRows.push({
          kind: 'pipe',
          color: grp.color,
          dashed: grp.dashed,
          nameAr: grp.nameAr,
          qtyText: `${grp.meters}م`,
        });
      });

      if (usedRows.length > 0) {
        const maxRows = Math.min(usedRows.length, 10);
        const displayRows = usedRows.slice(0, maxRows);
        const boxW = 286;
        const headerH = 26;
        const rowH = 22;
        const boxH = headerH + displayRows.length * rowH + (usedRows.length > maxRows ? 18 : 6);
        const boxX = w - 46 - boxW;
        const boxY = 786 - boxH;

        ctx.save();
        ctx.fillStyle = isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)';
        ctx.strokeStyle = isDark ? '#475569' : '#64748b';
        ctx.lineWidth = 1.5;
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeRect(boxX, boxY, boxW, boxH);

        // Compact legend header
        ctx.fillStyle = isDark ? '#1e293b' : '#0f172a';
        ctx.fillRect(boxX, boxY, boxW, headerH);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px Noto Naskh Arabic, Tahoma, Arial';
        ctx.textAlign = 'right';
        ctx.fillText('دليل الرموز', boxX + boxW - 10, boxY + 17);
        ctx.textAlign = 'left';
        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 10px Noto Naskh Arabic, Tahoma, Arial';
        ctx.fillText(`${usedRows.length} بند`, boxX + 8, boxY + 17);

        displayRows.forEach((row, idx) => {
          const ry = boxY + headerH + idx * rowH;
          if (idx % 2 === 1) {
            ctx.fillStyle = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)';
            ctx.fillRect(boxX + 1, ry, boxW - 2, rowH);
          }
          const symCx = boxX + boxW - 18;
          const symCy = ry + rowH / 2;
          if (row.kind === 'pipe') {
            ctx.save();
            ctx.strokeStyle = row.color;
            ctx.lineWidth = 3;
            if (row.dashed) ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(symCx - 10, symCy);
            ctx.lineTo(symCx + 10, symCy);
            ctx.stroke();
            ctx.restore();
          } else {
            ctx.fillStyle = row.color;
            ctx.beginPath();
            ctx.arc(symCx, symCy, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 7px Noto Naskh Arabic, Tahoma, Arial';
            ctx.textAlign = 'center';
            ctx.fillText((row.shortCode || '').slice(0, 3), symCx, symCy + 2.5);
          }
          ctx.fillStyle = isDark ? '#f1f5f9' : '#0f172a';
          ctx.font = 'bold 10.5px Noto Naskh Arabic, Tahoma, Arial';
          ctx.textAlign = 'right';
          ctx.fillText(row.nameAr.slice(0, 26), boxX + boxW - 34, symCy + 3.5);
          ctx.fillStyle = isDark ? '#38bdf8' : '#0369a1';
          ctx.font = 'bold 10px Noto Naskh Arabic, Tahoma, Arial';
          ctx.textAlign = 'left';
          ctx.fillText(row.qtyText, boxX + 8, symCy + 3.5);
        });

        if (usedRows.length > maxRows) {
          ctx.fillStyle = isDark ? '#94a3b8' : '#475569';
          ctx.font = 'bold 9.5px Noto Naskh Arabic, Tahoma, Arial';
          ctx.textAlign = 'center';
          ctx.fillText(`+ ${usedRows.length - maxRows} بنود أخرى`, boxX + boxW / 2, boxY + boxH - 6);
        }
        ctx.restore();
      }

      ctx.fillStyle = isDark ? '#020617' : '#0f172a';
      ctx.fillRect(0, h - 48, w, 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px Noto Naskh Arabic, Tahoma, Arial';
      ctx.textAlign = 'center';
      ctx.fillText(footerTxt, w / 2, h - 19);

      URL.revokeObjectURL(url);
      const dataUrl = canvas.toDataURL('image/png');
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pdfW = pdf.internal.pageSize.getWidth();
      const pdfH = pdf.internal.pageSize.getHeight();
      const margin = 6;
      const maxW = pdfW - margin * 2;
      const maxH = pdfH - margin * 2;
      const imgAspect = w / h;
      let drawW = maxW;
      let drawH = drawW / imgAspect;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * imgAspect;
      }
      pdf.addImage(dataUrl, 'PNG', (pdfW - drawW) / 2, (pdfH - drawH) / 2, drawW, drawH);

      const fileName = `ceiling_plan_${Date.now()}.pdf`;
      if (mode === 'share') {
        await shareOrDownloadPdf(
          pdf,
          fileName,
          'مخطط السقف قبل الصب',
          `مخطط السقف قبل الصب — ${footerTxt}`
        );
      } else {
        downloadPdfBlob(pdf, fileName);
        showNotice('تم تنزيل مخطط السقف مع دليل الرموز في الزاوية بصيغة PDF');
      }
    };
    img.src = url;
  };

  const checkedCount = checklist.filter((c) => c.checked).length;
  const roomFor360: CeilingRoom = selectedRoom ?? {
    id: 'all',
    nameAr: 'المخطط العام',
    xM: 0.5,
    yM: 0.5,
    widthM: 12,
    lengthM: 9,
  };

  const handleNewCeilingPlan = () => {
    pushUndo();
    setRooms(DEFAULT_CEILING_ROOMS);
    setWalls([]);
    setElements([]);
    setPipes([]);
    setBgLayers([]);
    setSelectedBgId(null);
    setSelectedElementId(null);
    setSelectedRoomId(DEFAULT_CEILING_ROOMS[0]?.id ?? null);
    editorBaselineJsonRef.current = null;
    editorBaselinePayloadRef.current = null;
    onResetUnsavedBaseline?.();
    onStartNewProject?.();
    setScreenMode('editor');
  };

  const handleOpenSavedCeiling = (proj: SavedProjectMeta) => {
    const p = proj.payload as CeilingSavedPayload | undefined;
    if (p) {
      setRooms(p.rooms ?? DEFAULT_CEILING_ROOMS);
      setWalls(p.walls ?? []);
      setActiveStage(p.stage ?? 'ceiling');
      setElements(p.elements ?? []);
      setPipes(p.pipes ?? []);
      setChecklist(p.checklist ?? DEFAULT_PRE_POUR_CHECKLIST);
      const nextLayers = resolveBgLayersFromPayload(p);
      setBgLayers(nextLayers);
      setSelectedBgId(nextLayers[0]?.id ?? null);
      setSelectedRoomId(p.rooms?.[0]?.id ?? null);
      editorBaselineJsonRef.current = JSON.stringify(p);
      editorBaselinePayloadRef.current = JSON.parse(JSON.stringify(p)) as CeilingSavedPayload;
    } else {
      editorBaselineJsonRef.current = null;
      editorBaselinePayloadRef.current = null;
    }
    setUndoStack([]);
    setSelectedElementId(null);
    onResetUnsavedBaseline?.();
    onSelectSavedProject?.(proj);
    setScreenMode('editor');
  };

  if (screenMode === 'saved_list') {
    return (
      <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#000000] text-slate-900 dark:text-slate-100 overflow-y-auto">
        <div className="max-w-2xl w-full mx-auto px-3 sm:px-5 py-4 pb-20 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FolderOpen className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>مخططات السقف المحفوظة ({ceilingSavedList.length})</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                افتح مخططاً سابقاً أو اضغط (+) لإنشاء مخطط جديد
              </p>
            </div>
            <button
              type="button"
              onClick={handleNewCeilingPlan}
              title="مخطط سقف جديد"
              aria-label="مخطط سقف جديد"
              className="flex items-center justify-center w-9 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white shadow-md cursor-pointer shrink-0 active:scale-95 transition-transform"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {ceilingSavedList.length === 0 ? (
            <div className="bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-8 text-center space-y-3 shadow-sm">
              <Layers className="w-11 h-11 text-blue-500/70 mx-auto" />
              <div className="space-y-1">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  لا توجد مخططات سقف محفوظة بعد
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  اضغط على (+) لبدء رسم مخطط سقف جديد.
                </p>
              </div>
              <button
                type="button"
                onClick={handleNewCeilingPlan}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إنشاء مخطط جديد</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {ceilingSavedList.map((proj) => (
                <SwipeableSavedProjectCard
                  key={proj.id}
                  project={proj}
                  isFavorite={favoriteProjectIds.includes(proj.id)}
                  subtitle={new Date(proj.updatedAt).toLocaleDateString('ar-IQ')}
                  onOpen={handleOpenSavedCeiling}
                  onToggleFavorite={(id) => onToggleFavoriteProject?.(id)}
                  onDelete={(p) => onDeleteSavedProject?.(p)}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#000000] text-slate-900 dark:text-slate-100">
      {/* Mobile-Safe Scrollable Compact Icon-Only Top Action Toolbar */}
      <div className="relative flex items-center gap-1 px-2 py-1 bg-white/95 dark:bg-[#121215] border-b border-blue-200/80 dark:border-[#26262b] shrink-0 overflow-x-auto no-scrollbar print:hidden">
        <div className="flex items-center gap-1 shrink-0">
          <IconActionButton
            size="sm"
            icon={<ArrowRight className="w-3.5 h-3.5" />}
            label="رجوع إلى قائمة المخططات"
            variant="neutral"
            onClick={requestExitEditor}
          />

          <IconActionButton
            size="sm"
            icon={<Plus className="w-4 h-4" />}
            label="إضافة غرفة أو جدار أو عنصر أو أنبوب"
            variant="neutral"
            className="!bg-indigo-600 hover:!bg-indigo-500 !border-indigo-500 !text-white"
            onClick={() => setShowAddDrawer((s) => !s)}
          />

          <IconActionButton
            size="sm"
            icon={<Undo2 className="w-3.5 h-3.5" />}
            label="تراجع"
            variant="neutral"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
          />

          <IconActionButton
            size="sm"
            icon={<Redo2 className="w-3.5 h-3.5" />}
            label="إعادة"
            variant="neutral"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
          />

          <IconActionButton
            size="sm"
            icon={<Grid3X3 className="w-3.5 h-3.5" />}
            label={snapToGrid ? 'إيقاف الشبكة والمحاذاة' : 'تفعيل الشبكة والمحاذاة'}
            variant={snapToGrid ? 'primary' : 'neutral'}
            onClick={() => {
              const next = !snapToGrid;
              setSnapToGrid(next);
              setShowGrid(next);
            }}
          />

          <IconActionButton
            size="sm"
            icon={<Copy className="w-3.5 h-3.5" />}
            label="نسخ العنصر أو الغرفة المحددة"
            variant="neutral"
            disabled={!selectedElementId && !selectedRoomId}
            onClick={handleCopySelected}
          />

          <IconActionButton
            size="sm"
            icon={<Clipboard className="w-3.5 h-3.5" />}
            label="لصق"
            variant="primary"
            disabled={!clipboard}
            onClick={handlePasteClipboard}
          />

          <IconActionButton
            size="sm"
            icon={<BookOpen className="w-3.5 h-3.5" />}
            label="دليل الرموز"
            variant={showLegend ? 'primary' : 'neutral'}
            onClick={() => setShowLegend((s) => !s)}
          />

          <label
            title={bgLayers.length > 0 ? 'إضافة صورة خارطة أخرى' : 'رفع صورة خارطة البيت'}
            aria-label={bgLayers.length > 0 ? 'إضافة صورة خارطة أخرى' : 'رفع صورة خارطة البيت'}
            className="flex items-center justify-center w-8 h-8 min-w-[32px] min-h-[32px] rounded-xl bg-white dark:bg-[#121215] hover:bg-slate-100 dark:hover:bg-[#1e1e24] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white cursor-pointer shrink-0"
          >
            <ImagePlus className="w-4 h-4" />
            <input
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
          </label>

          {activeBgLayer && (
            <>
              <IconActionButton
                size="sm"
                icon={<Move className="w-3.5 h-3.5" />}
                label={bgMoveMode ? 'إيقاف تحريك الصورة' : 'تحريك الصورة باللمس'}
                variant={bgMoveMode ? 'primary' : 'neutral'}
                onClick={() => setBgMoveMode((m) => !m)}
              />
              <IconActionButton
                size="sm"
                icon={<ZoomIn className="w-3.5 h-3.5" />}
                label="تكبير صورة الخلفية"
                variant="neutral"
                onClick={() =>
                  updateActiveBgLayer({
                    widthM: Math.min(60, Number((activeBgLayer.widthM + 1.5).toFixed(1))),
                  })
                }
              />
              <IconActionButton
                size="sm"
                icon={<ZoomOut className="w-3.5 h-3.5" />}
                label="تصغير صورة الخلفية"
                variant="neutral"
                onClick={() =>
                  updateActiveBgLayer({
                    widthM: Math.max(2, Number((activeBgLayer.widthM - 1.5).toFixed(1))),
                  })
                }
              />
              <IconActionButton
                size="sm"
                icon={<Copy className="w-3.5 h-3.5" />}
                label="نسخ صورة الخلفية"
                variant="neutral"
                onClick={handleDuplicateActiveBgLayer}
              />
              <IconActionButton
                size="sm"
                icon={<Trash2 className="w-3.5 h-3.5" />}
                label="حذف صورة الخلفية"
                variant="delete"
                onClick={handleDeleteActiveBgLayer}
              />
              <IconActionButton
                size="sm"
                icon={<Sparkles className={`w-3.5 h-3.5 ${isAiConverting ? 'animate-pulse' : ''}`} />}
                label="تحويل الصورة إلى مخطط بالذكاء الاصطناعي"
                variant="primary"
                disabled={isAiConverting}
                onClick={handleAnalyzeBgWithAi}
              />
              <IconActionButton
                size="sm"
                icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                label="تعديل حجم وشفافية وموقع الصورة"
                variant={showBgPopover ? 'primary' : 'neutral'}
                onClick={() => setShowBgPopover((p) => !p)}
              />
            </>
          )}

          <IconActionButton
            size="sm"
            icon={<Lightbulb className="w-3.5 h-3.5" />}
            label="حساب وتوزيع الإضاءة المناسبة تلقائياً حسب مساحة الغرفة"
            variant="warning"
            onClick={handleAutoDistributeLighting}
          />

          {activeTool.kind === 'pipe' && (
            <div className="flex items-center gap-1.5 bg-slate-800 text-white px-2 py-0.5 rounded-lg text-[10px] font-bold shrink-0 border border-slate-600">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: activeTool.color }}
              />
              <span className="whitespace-nowrap max-w-[90px] truncate">{activeTool.labelAr}</span>
              <IconActionButton
                size="sm"
                icon={<X className="w-3 h-3" />}
                label="إنهاء وضع رسم الخط"
                variant="ghost"
                onClick={() => {
                  setPendingPipePoints([]);
                  setActiveTool({ kind: 'select' });
                }}
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <IconActionButton
            size="sm"
            icon={<Compass className="w-3.5 h-3.5" />}
            label="معاينة 360° للسقف"
            variant="primary"
            onClick={() => setShow360(true)}
          />
          <IconActionButton
            size="sm"
            icon={<ArrowUpRight className="w-3.5 h-3.5" />}
            label="ترحيل الجرد لحاسبة النقاط"
            variant="save"
            disabled={elements.length === 0 && pipes.length === 0}
            onClick={handleTransferInventoryToCalculator}
          />
          <IconActionButton
            size="sm"
            icon={<Download className="w-3.5 h-3.5" />}
            label="تنزيل المخطط PDF"
            variant="primary"
            onClick={() => handleExportCeilingPng('download')}
          />
          <IconActionButton
            size="sm"
            icon={<Share2 className="w-3.5 h-3.5" />}
            label="مشاركة المخطط PDF"
            variant="share"
            onClick={() => handleExportCeilingPng('share')}
          />
          <IconActionButton
            size="sm"
            icon={<CheckSquare className="w-3.5 h-3.5" />}
            label={multiSelectMode ? 'إيقاف التحديد المتعدد' : 'تحديد أكثر من عنصر'}
            variant={multiSelectMode ? 'save' : 'neutral'}
            onClick={() => {
              setMultiSelectMode((prev) => {
                const next = !prev;
                if (!next) setSelectedElementIds([]);
                else if (selectedElementId) setSelectedElementIds([selectedElementId]);
                return next;
              });
            }}
          />
        </div>

        {/* Floating Background Image Controls Popover — anchored near the selected image */}
        {activeBgLayer && showBgPopover && (() => {
          const svgRect = svgRef.current?.getBoundingClientRect();
          const vbX = -pan.x / zoom;
          const vbY = -pan.y / zoom;
          const vbW = Math.max(120, viewportSize.w / zoom);
          const vbH = Math.max(120, viewportSize.h / zoom);
          const bx = activeBgLayer.xM * PX_PER_METER;
          const by = activeBgLayer.yM * PX_PER_METER;
          const bw = activeBgLayer.widthM * PX_PER_METER;
          const bh = bw * 0.72;
          const cx = bx + bw / 2;
          const cy = by + bh / 2;
          const popW = Math.min(260, (typeof window !== 'undefined' ? window.innerWidth : 380) - 24);
          let popLeft = 12;
          let popTop = 96;
          if (svgRect && vbW > 0 && vbH > 0) {
            const sx = svgRect.left + ((cx - vbX) / vbW) * svgRect.width;
            const sy = svgRect.top + ((cy - vbY) / vbH) * svgRect.height;
            const maxW = typeof window !== 'undefined' ? window.innerWidth : 380;
            const maxH = typeof window !== 'undefined' ? window.innerHeight : 700;
            popLeft = Math.min(Math.max(12, maxW - popW - 12), Math.max(12, sx - popW / 2));
            popTop = Math.min(Math.max(64, maxH - 180), Math.max(64, sy + 18));
          }
          return (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{ left: popLeft, top: popTop, width: popW }}
            className="fixed z-[120] rounded-2xl bg-white/95 dark:bg-[#121215]/95 backdrop-blur-md border border-blue-200 dark:border-[#26262b] shadow-2xl p-3 space-y-2.5 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-900 dark:text-white">
                خيارات الصورة ({bgLayers.length})
              </span>
              <IconActionButton
                size="sm"
                icon={<X className="w-4 h-4" />}
                label="إغلاق التحكم بالصورة"
                variant="ghost"
                onClick={() => setShowBgPopover(false)}
              />
            </div>

            {bgLayers.length > 1 && (
              <div className="flex flex-wrap gap-1">
                {bgLayers.map((layer, idx) => (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => setSelectedBgId(layer.id)}
                    className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                      layer.id === activeBgLayer.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    صورة {idx + 1}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-300">
                <span>الشفافية</span>
                <span className="font-mono-tech">{Math.round(activeBgLayer.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={activeBgLayer.opacity}
                onChange={(e) => updateActiveBgLayer({ opacity: Number(e.target.value) })}
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between gap-1.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  updateActiveBgLayer({
                    rotationDeg: ((activeBgLayer.rotationDeg ?? 0) + 90) % 360,
                  })
                }
                title="تدوير الصورة 90°"
                className="p-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-[#26262b] cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const cur = activeBgLayer.cropPct;
                  const nextCrop =
                    cur && (cur.top > 0 || cur.left > 0)
                      ? { top: 0, right: 0, bottom: 0, left: 0 }
                      : { top: 10, right: 10, bottom: 10, left: 10 };
                  pushUndo();
                  updateActiveBgLayer({ cropPct: nextCrop });
                }}
                title="قص حواف الصورة / استعادة"
                className="p-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] text-amber-700 dark:text-amber-300 border border-blue-200 dark:border-[#26262b] cursor-pointer"
              >
                <Crop className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => replaceBgInputRef.current?.click()}
                title="استبدال الصورة"
                className="p-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] text-emerald-700 dark:text-emerald-300 border border-blue-200 dark:border-[#26262b] cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <input
                ref={replaceBgInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file || !activeBgLayer) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      pushUndo();
                      updateActiveBgLayer({ url: reader.result });
                    }
                  };
                  reader.readAsDataURL(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={handleDuplicateActiveBgLayer}
                title="نسخ الصورة"
                className="p-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-[#26262b] cursor-pointer"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => updateActiveBgLayer({ xM: 0, yM: 0, rotationDeg: 0, cropPct: undefined })}
                title="تصفير الموقع والتدوير"
                className="p-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300 border border-blue-200 dark:border-[#26262b] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleDeleteActiveBgLayer}
                title="حذف الصورة"
                className="p-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          );
        })()}
      </div>

      {/* Main Split: Icon-Toggled Drawers + Maximized Canvas */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden print:block print:overflow-visible">
        {/* Right Column (RTL): Stage Switcher, Tools, Layers, Rooms & Walls */}
        {showToolsDrawer && (
          <aside className="fixed inset-0 top-12 lg:static lg:inset-auto z-40 lg:z-auto w-full lg:w-76 shrink-0 h-full bg-white dark:bg-[#121215] border-l border-blue-200/80 dark:border-[#26262b] overflow-y-auto p-3.5 space-y-4 print:hidden">
            <div className="flex lg:hidden items-center justify-between pb-2 border-b border-blue-200/80 dark:border-[#26262b]">
              <span className="text-xs font-extrabold text-blue-950 dark:text-blue-200">العناصر والغرف</span>
              <button
                type="button"
                onClick={() => setShowToolsDrawer(false)}
                className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-bold cursor-pointer"
              >
                إغلاق ✕
              </button>
            </div>
          {/* Distinct Color-Coded 3-Stage Workflow Stepper */}
          <div className="p-2.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b] space-y-2">
            <div className="text-xs font-extrabold text-slate-900 dark:text-blue-200">
              مراحل تنفيذ الكهرباء:
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveStage('ceiling')}
                className={`py-2 px-1 rounded-xl text-center cursor-pointer transition-colors ${
                  activeStage === 'ceiling'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-[#121215] text-slate-700 dark:text-slate-300 border border-blue-200/80 dark:border-[#26262b]'
                }`}
              >
                ١. السقف
              </button>
              <button
                type="button"
                onClick={() => setActiveStage('finishing')}
                className={`py-2 px-1 rounded-xl text-center cursor-pointer transition-colors ${
                  activeStage === 'finishing'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white dark:bg-[#121215] text-slate-700 dark:text-slate-300 border border-blue-200/80 dark:border-[#26262b]'
                }`}
              >
                ٢. التشطيب
              </button>
              <button
                type="button"
                onClick={() => setActiveStage('closure')}
                className={`py-2 px-1 rounded-xl text-center cursor-pointer transition-colors ${
                  activeStage === 'closure'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-white dark:bg-[#121215] text-slate-700 dark:text-slate-300 border border-blue-200/80 dark:border-[#26262b]'
                }`}
              >
                ٣. التقفيل
              </button>
            </div>
            {activeStage !== 'closure' && (
              <button
                type="button"
                onClick={() =>
                  setActiveStage((s) => (s === 'ceiling' ? 'finishing' : 'closure'))
                }
                className="w-full py-2 rounded-xl bg-white dark:bg-[#121215] hover:bg-blue-50 dark:hover:bg-[#222226] border border-blue-200 dark:border-[#26262b] text-xs font-bold text-blue-700 dark:text-blue-300 cursor-pointer"
              >
                {activeStage === 'ceiling'
                  ? 'أكملت نشر السقف؟ انتقل للتشطيب ←'
                  : 'أكملت التشطيب؟ انتقل للتقفيل النهائي ←'}
              </button>
            )}
          </div>

          {/* Mode Select + Pipe Tools */}
          <div className="p-2.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b] space-y-2">
            <button
              type="button"
              onClick={() => {
                setActiveTool({ kind: 'select' });
                setPendingPipePoints([]);
              }}
              className={`w-full py-2 px-3 rounded-xl text-xs sm:text-sm font-bold border cursor-pointer ${
                activeTool.kind === 'select'
                  ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                  : 'bg-white dark:bg-[#121215] text-slate-800 dark:text-slate-200 border-blue-200/80 dark:border-[#26262b]'
              }`}
            >
              وضع التحريك والتحديد (السهم)
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              {PIPE_TYPE_DEFS.map((pt) => {
                const isSelectedPipe =
                  activeTool.kind === 'pipe' && activeTool.pipeTypeId === pt.id;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => {
                      setPendingPipePoints([]);
                      setActiveTool({
                        kind: 'pipe',
                        pipeKind: pt.kind,
                        pipeTypeId: pt.id,
                        color: pt.color,
                        labelAr: pt.nameAr,
                      });
                      if (window.innerWidth < 1024) setShowToolsDrawer(false);
                    }}
                    className={`flex items-center gap-1.5 py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer min-w-0 ${
                      isSelectedPipe
                        ? 'bg-slate-900 text-white border-white/70 ring-1 ring-blue-400'
                        : 'bg-white dark:bg-[#121215] text-slate-800 dark:text-slate-100 border-blue-200/80 dark:border-[#26262b]'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0 border border-black/20"
                      style={{ backgroundColor: pt.color }}
                    />
                    <span className="truncate">{pt.shortAr}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stage Elements with Layer Toggles */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-200">
              <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {activeStage === 'ceiling'
                  ? 'عناصر السقف قبل الصب'
                  : activeStage === 'finishing'
                  ? 'عناصر التشطيب على الحوائط'
                  : 'عناصر التقفيل النهائي'}
              </span>
            </div>

            <div className="space-y-1.5">
              {allElementDefs
                .filter((def) => def.stage === activeStage)
                .map((def) => {
                  const isSelected =
                    activeTool.kind === 'element' && activeTool.type === def.type;
                  const isVisible = visibleTypes[def.type] !== false;

                  return (
                    <div
                      key={def.type}
                      className={`flex items-center gap-1.5 rounded-xl border p-2 ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 ring-1 ring-blue-400/50'
                          : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200/80 dark:border-[#26262b]'
                      }`}
                    >
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-ceiling-el', def.type);
                        }}
                        onClick={() => {
                          setActiveTool({ kind: 'element', type: def.type });
                          if (window.innerWidth < 1024) setShowToolsDrawer(false);
                        }}
                        className="flex-1 flex items-center gap-2 text-right cursor-pointer py-0.5 px-1"
                      >
                        <span
                          style={{ backgroundColor: def.color }}
                          className={`w-8 h-8 ${
                            def.stage === 'finishing' ? 'rounded-lg' : 'rounded-full'
                          } text-white font-mono-tech text-[10px] font-extrabold flex items-center justify-center shrink-0`}
                        >
                          {def.shortCode}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                            {def.nameAr}
                          </div>
                          {def.defaultHeightM !== undefined && (
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              الارتفاع الافتراضي: {def.defaultHeightM}م
                            </div>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setVisibleTypes((v) => ({ ...v, [def.type]: !v[def.type] }))
                        }
                        title="إظهار / إخفاء الطبقة"
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-blue-100 dark:hover:bg-[#222226] cursor-pointer"
                      >
                        {isVisible ? (
                          <Eye className="w-4 h-4" />
                        ) : (
                          <EyeOff className="w-4 h-4 text-slate-400 dark:text-slate-600" />
                        )}
                      </button>
                    </div>
                  );
                })}
            </div>
          </section>

          {/* On-demand + Add Room or Wall & Selected Room Editor */}
          <section className="pt-3 border-t border-blue-200/80 dark:border-[#26262b] space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setAddModalTab('room')}
                className="py-2 px-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-50 dark:hover:bg-[#222226] border border-blue-200 dark:border-[#26262b] text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة غرفة</span>
              </button>
              <button
                type="button"
                onClick={() => setAddModalTab('wall')}
                className="py-2 px-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-50 dark:hover:bg-[#222226] border border-blue-200 dark:border-[#26262b] text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة جدار</span>
              </button>
            </div>

            {/* Live Selected Room Custom Size Editor */}
            {selectedRoom && (
              <div className="p-3 rounded-2xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs sm:text-sm font-extrabold text-blue-700 dark:text-blue-300">
                    الغرفة المحددة
                  </span>
                  {rooms.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRooms((prev) => prev.filter((r) => r.id !== selectedRoom.id));
                        setSelectedRoomId(null);
                      }}
                      className="text-xs text-red-600 dark:text-red-400 hover:underline font-bold cursor-pointer"
                    >
                      حذف
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  value={selectedRoom.nameAr}
                  onChange={(e) => updateSelectedRoom({ nameAr: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-bold"
                />
                <div className="grid grid-cols-3 gap-1.5 text-xs font-bold">
                  <label className="text-slate-600 dark:text-slate-400">
                    العرض (م)
                    <input
                      type="number"
                      min={0.5}
                      max={100}
                      step="any"
                      value={selectedRoom.widthM}
                      onChange={(e) =>
                        updateSelectedRoom({ widthM: Math.max(0.5, Number(e.target.value)) })
                      }
                      className="w-full mt-0.5 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 font-mono-tech"
                    />
                  </label>
                  <label className="text-slate-600 dark:text-slate-400">
                    الطول (م)
                    <input
                      type="number"
                      min={0.5}
                      max={100}
                      step="any"
                      value={selectedRoom.lengthM}
                      onChange={(e) =>
                        updateSelectedRoom({ lengthM: Math.max(0.5, Number(e.target.value)) })
                      }
                      className="w-full mt-0.5 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 font-mono-tech"
                    />
                  </label>
                  <label className="text-slate-600 dark:text-slate-400">
                    الارتفاع (م)
                    <input
                      type="number"
                      min={2.2}
                      max={12}
                      step={0.1}
                      value={selectedRoom.heightM ?? 3.2}
                      onChange={(e) =>
                        updateSelectedRoom({ heightM: Math.max(2.2, Number(e.target.value)) })
                      }
                      className="w-full mt-0.5 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 font-mono-tech"
                    />
                  </label>
                </div>

                <div className="pt-2 border-t border-blue-200/80 dark:border-[#26262b] space-y-2">
                  <div className="text-xs font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>توزيع إنارة متناسق</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 bg-white dark:bg-[#121215] p-1 rounded-xl border border-blue-200 dark:border-[#26262b]">
                    <button
                      type="button"
                      onClick={() => setLightingDensity('normal')}
                      className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        lightingDensity === 'normal' ? 'bg-blue-600 text-white' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      عادي (~2.2م)
                    </button>
                    <button
                      type="button"
                      onClick={() => setLightingDensity('bright')}
                      className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        lightingDensity === 'bright' ? 'bg-blue-600 text-white' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      قوي (~1.6م)
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoDistributeLighting}
                    className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    توزيع الجكشنات تلقائياً
                  </button>
                </div>
              </div>
            )}

            {walls.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-blue-200/80 dark:border-[#26262b]">
                <div className="text-xs font-extrabold text-blue-700 dark:text-blue-300">الجدران المضافة ({walls.length})</div>
                {walls.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between text-xs bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b] px-2.5 py-1.5 rounded-lg"
                  >
                    <span className="truncate text-slate-800 dark:text-slate-200 font-semibold">
                      {w.nameAr} ({w.lengthM}م)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteWall(w.id)}
                      className="text-red-500 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
        )}

        {/* Fullscreen Interactive SVG Ceiling Blueprint with Smooth Pan & Pinch-to-Zoom */}
        <main
          onTouchStart={(e) => {
            if (e.touches.length === 2) {
              dragRef.current = null;
              const t1 = e.touches[0];
              const t2 = e.touches[1];
              twoFingerRef.current = {
                startDist: Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)),
                startAngle: Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX),
                startMidX: (t1.clientX + t2.clientX) / 2,
                startMidY: (t1.clientY + t2.clientY) / 2,
                startZoom: zoom,
                startPanX: pan.x,
                startPanY: pan.y,
                startBgW: activeBgLayer?.widthM ?? 10,
                startBgRot: activeBgLayer?.rotationDeg ?? 0,
                bgId: bgMoveMode && activeBgLayer ? activeBgLayer.id : null,
              };
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length === 2 && twoFingerRef.current) {
              e.preventDefault();
              const g = twoFingerRef.current;
              const t1 = e.touches[0];
              const t2 = e.touches[1];
              const dist = Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
              const angle = Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX);
              const midX = (t1.clientX + t2.clientX) / 2;
              const midY = (t1.clientY + t2.clientY) / 2;
              const scale = dist / g.startDist;

              if (g.bgId) {
                const degDelta = ((angle - g.startAngle) * 180) / Math.PI;
                updateActiveBgLayer(
                  {
                    widthM: Math.max(2, Math.min(60, Number((g.startBgW * scale).toFixed(1)))),
                    rotationDeg: Math.round(g.startBgRot + degDelta),
                  },
                  g.bgId
                );
              } else {
                const nextZoom = Math.max(0.45, Math.min(2.6, Number((g.startZoom * scale).toFixed(2))));
                setZoom(nextZoom);
                setPan({
                  x: g.startPanX + (midX - g.startMidX),
                  y: g.startPanY + (midY - g.startMidY),
                });
              }
            }
          }}
          onTouchEnd={() => {
            twoFingerRef.current = null;
          }}
          className="relative flex flex-1 flex-col w-full h-full min-h-0 bg-slate-100 dark:bg-[#0f172a] p-0 overflow-hidden items-center justify-center print:block print:p-2 print:bg-white"
        >
          {lightToast && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4" />
              <span>{lightToast}</span>
            </div>
          )}

          {rooms.length > 1 && (
            <div className="absolute top-2.5 right-2.5 left-2.5 z-25 flex items-center gap-1 overflow-x-auto no-scrollbar pointer-events-auto print:hidden">
              {rooms.map((rm) => {
                const isActive = rm.id === selectedRoomId;
                return (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => focusRoom(rm)}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-extrabold border backdrop-blur-sm cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-sky-500 text-white border-sky-300 shadow-md'
                        : 'bg-white/90 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-600/80 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {rm.nameAr}
                  </button>
                );
              })}
            </div>
          )}

          {inventory.minSeparationCm !== null && inventory.minSeparationCm < 30 && (
            <div className={`absolute ${rooms.length > 1 ? 'top-11' : 'top-3'} right-3 left-3 sm:left-auto sm:max-w-md z-20 p-2.5 rounded-xl bg-amber-100/95 dark:bg-amber-950/90 border border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-100 flex items-center gap-2 text-xs font-bold shadow-md`}>
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                فصل مسارات الإشارة ({inventory.minSeparationCm} سم &lt; 30 سم)
              </span>
            </div>
          )}

          {/* Compact Floating Zoom Controls */}
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 bg-white/95 dark:bg-[#121215]/95 border border-blue-200 dark:border-[#26262b] rounded-xl p-1 shadow-md backdrop-blur-sm print:hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
              className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#222226] text-slate-800 dark:text-slate-200 cursor-pointer"
              title="تكبير"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <span className="px-1 text-[11px] font-mono-tech font-bold text-slate-800 dark:text-slate-200">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
              className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#222226] text-slate-800 dark:text-slate-200 cursor-pointer"
              title="تصغير"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => fitToBlueprint()}
              className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2a3340] text-slate-800 dark:text-slate-200 cursor-pointer"
              title="إعادة التمركز والحجم"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden print:block text-right w-full mb-2 border-b border-slate-400 pb-2 text-slate-900">
            <h2 className="text-lg font-extrabold">مخطط السقف قبل الصب — الجرد ومسارات الأنابيب</h2>
          </div>

          <div
            ref={viewportRef}
            className="w-full h-full flex-1 bg-slate-100 dark:bg-[#0f172a] overflow-hidden"
          >
            {(() => {
              const vbX = -pan.x / zoom;
              const vbY = -pan.y / zoom;
              const vbW = Math.max(120, viewportSize.w / zoom);
              const vbH = Math.max(120, viewportSize.h / zoom);
              return (
            <svg
              ref={svgRef}
              viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
              preserveAspectRatio="xMidYMid meet"
              onClick={handleCanvasClick}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleSvgDrop}
              onPointerDown={(e) => {
                didDragRef.current = false;
                if (activeTool.kind === 'pipe') {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setSelectedElementId(null);
                  setSelectedPipeId(null);
                  setSelectedWallId(null);
                  const pos = clientToMetersRaw(e.clientX, e.clientY);
                  const hitRoom = findRoomAtPoint(pos.xM, pos.yM);
                  if (hitRoom) setSelectedRoomId(hitRoom.id);
                  // Drag-only pipe drawing: do not start line until pointer actually drags >= 12px
                  pendingPipePtsRef.current = [];
                  setPendingPipePoints([]);
                  dragRef.current = {
                    kind: 'pipe_draw',
                    pipeKind: activeTool.pipeKind,
                    pipeTypeId: activeTool.pipeTypeId,
                    color: activeTool.color,
                    labelAr: activeTool.labelAr,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    startPos: pos,
                    dragged: false,
                  };
                  return;
                }
                if (activeTool.kind === 'select') {
                  // Tapping empty space dismisses pipe/wall settings immediately
                  setSelectedPipeId(null);
                  setSelectedWallId(null);
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragRef.current = {
                    kind: 'pan',
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origPanX: pan.x,
                    origPanY: pan.y,
                  };
                }
              }}
              onPointerMove={(e) => {
                const drag = dragRef.current;
                if (!drag) return;
                if (drag.kind === 'pipe_draw') {
                  const screenDist = Math.hypot(
                    e.clientX - drag.startClientX,
                    e.clientY - drag.startClientY
                  );
                  if (!drag.dragged) {
                    if (screenDist < 12) return;
                    drag.dragged = true;
                    didDragRef.current = true;
                  }
                  const pos = clientToMetersRaw(e.clientX, e.clientY);
                  const prev = pendingPipePtsRef.current;
                  let next = prev;
                  if (prev.length === 0) {
                    next = [drag.startPos, pos];
                  } else if (pipeRouteMode === 'straight') {
                    next = [drag.startPos, pos];
                  } else {
                    const last = prev[prev.length - 1];
                    if (Math.hypot(pos.xM - last.xM, pos.yM - last.yM) >= 0.08) {
                      next = [...prev, pos];
                    }
                  }
                  if (next !== prev) {
                    pendingPipePtsRef.current = next;
                    setPendingPipePoints(next);
                  }
                  return;
                }
                if (drag.kind === 'pan') {
                  if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 5) {
                    didDragRef.current = true;
                  }
                  setPan({
                    x: drag.origPanX + (e.clientX - drag.startClientX),
                    y: drag.origPanY + (e.clientY - drag.startClientY),
                  });
                  return;
                }
                if (drag.kind === 'pipe_move') {
                  if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 4) {
                    didDragRef.current = true;
                  }
                  const rawPos = clientToMetersRaw(e.clientX, e.clientY);
                  const rawDx = rawPos.xM - drag.startXM;
                  const rawDy = rawPos.yM - drag.startYM;
                  const dx = snapToGrid ? Math.round(rawDx * 4) / 4 : Number(rawDx.toFixed(2));
                  const dy = snapToGrid ? Math.round(rawDy * 4) / 4 : Number(rawDy.toFixed(2));
                  setPipes((prev) =>
                    prev.map((p) =>
                      p.id === drag.id
                        ? {
                            ...p,
                            points: drag.origPts.map((pt) => ({
                              xM: Number((pt.xM + dx).toFixed(2)),
                              yM: Number((pt.yM + dy).toFixed(2)),
                            })),
                            controlPoint: drag.origCp
                              ? {
                                  xM: Number((drag.origCp.xM + dx).toFixed(2)),
                                  yM: Number((drag.origCp.yM + dy).toFixed(2)),
                                }
                              : p.controlPoint,
                          }
                        : p
                    )
                  );
                  return;
                }
                if (drag.kind === 'wall_move') {
                  if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 4) {
                    didDragRef.current = true;
                  }
                  const rawPos = clientToMetersRaw(e.clientX, e.clientY);
                  const rawDx = rawPos.xM - drag.startXM;
                  const rawDy = rawPos.yM - drag.startYM;
                  setWalls((prev) =>
                    prev.map((w) =>
                      w.id === drag.id
                        ? {
                            ...w,
                            xM: snapM(drag.origXM + rawDx, snapToGrid),
                            yM: snapM(drag.origYM + rawDy, snapToGrid),
                          }
                        : w
                    )
                  );
                  return;
                }
                const pos = clientToMeters(e.clientX, e.clientY);
                if (drag.kind === 'bg') {
                  updateActiveBgLayer(
                    {
                      xM: Number((drag.origXM + (pos.xM - drag.startXM)).toFixed(2)),
                      yM: Number((drag.origYM + (pos.yM - drag.startYM)).toFixed(2)),
                    },
                    drag.id
                  );
                  return;
                }
                if (drag.kind === 'pipe_end') {
                  didDragRef.current = true;
                  setPipes((prev) =>
                    prev.map((p) => {
                      if (p.id !== drag.id || p.points.length < 2) return p;
                      const nextPts = [...p.points];
                      const targetIdx = drag.end === 'start' ? 0 : nextPts.length - 1;
                      nextPts[targetIdx] = {
                        xM: snapM(pos.xM, snapToGrid),
                        yM: snapM(pos.yM, snapToGrid),
                      };
                      return { ...p, points: nextPts };
                    })
                  );
                  return;
                }
                if (drag.kind === 'pipe_vertex') {
                  if (!didDragPushUndoRef.current) {
                    pushUndo();
                    didDragPushUndoRef.current = true;
                  }
                  didDragRef.current = true;
                  setPipes((prev) =>
                    prev.map((p) => {
                      if (p.id !== drag.id) return p;
                      const nextPts = [...p.points];
                      if (nextPts[drag.index]) {
                        nextPts[drag.index] = {
                          xM: snapM(pos.xM, snapToGrid),
                          yM: snapM(pos.yM, snapToGrid),
                        };
                      }
                      return { ...p, points: nextPts };
                    })
                  );
                  return;
                }
                if (drag.kind === 'pipe_cp') {
                  didDragRef.current = true;
                  setPipes((prev) =>
                    prev.map((p) =>
                      p.id === drag.id
                        ? {
                            ...p,
                            controlPoint: {
                              xM: snapM(pos.xM, snapToGrid),
                              yM: snapM(pos.yM, snapToGrid),
                            },
                          }
                        : p
                    )
                  );
                  return;
                }
                if (drag.kind === 'resize_room') {
                  if (!didDragPushUndoRef.current) {
                    pushUndo();
                    didDragPushUndoRef.current = true;
                  }
                  didDragRef.current = true;
                  setRooms((prev) =>
                    prev.map((rm) =>
                      rm.id === drag.id
                        ? {
                            ...rm,
                            widthM: Math.max(1, snapM(pos.xM - drag.origXM, snapToGrid)),
                            lengthM: Math.max(1, snapM(pos.yM - drag.origYM, snapToGrid)),
                          }
                        : rm
                    )
                  );
                  return;
                }
                const dx = pos.xM - drag.startXM;
                const dy = pos.yM - drag.startYM;
                if (drag.kind === 'element') {
                  if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
                    if (!didDragPushUndoRef.current) {
                      pushUndo();
                      didDragPushUndoRef.current = true;
                    }
                    drag.moved = true;
                    didDragRef.current = true;
                  }
                  setElements((prev) =>
                    prev.map((el) =>
                      el.id === drag.id
                        ? {
                            ...el,
                            xM: snapM(drag.origXM + dx, snapToGrid),
                            yM: snapM(drag.origYM + dy, snapToGrid),
                          }
                        : el
                    )
                  );
                } else {
                  if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
                    if (!didDragPushUndoRef.current) {
                      pushUndo();
                      didDragPushUndoRef.current = true;
                    }
                    didDragRef.current = true;
                  }
                  setRooms((prev) =>
                    prev.map((rm) =>
                      rm.id === drag.id
                        ? {
                            ...rm,
                            xM: snapM(drag.origXM + dx, snapToGrid),
                            yM: snapM(drag.origYM + dy, snapToGrid),
                          }
                        : rm
                    )
                  );
                }
              }}
              onPointerUp={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                didDragPushUndoRef.current = false;
                const drag = dragRef.current;
                if (drag?.kind === 'pipe_draw') {
                  const pts = pendingPipePtsRef.current;
                  pendingPipePtsRef.current = [];
                  setPendingPipePoints([]);
                  if (drag.dragged && pts.length >= 2) {
                    didDragRef.current = true;
                    const first = pts[0];
                    const last = pts[pts.length - 1];
                    const totalLen = Math.hypot(last.xM - first.xM, last.yM - first.yM);
                    const finalPts =
                      pipeRouteMode === 'straight' ? [first, last] : smoothPipePoints(pts);
                    const polyLen = computePolylineMeters(finalPts);
                    if (Math.max(totalLen, polyLen) >= 0.15) {
                      pushUndo();
                      const newPipe: PipePath = {
                        id: `pipe_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                        kind: drag.pipeKind,
                        pipeTypeId: drag.pipeTypeId,
                        color: drag.color,
                        points: finalPts,
                        routeMode: pipeRouteMode,
                        labelAr: drag.labelAr,
                      };
                      setPipes((prev) => [...prev, newPipe]);
                      setSelectedPipeId(newPipe.id);
                      setSelectedElementId(null);
                      setSelectedWallId(null);
                      setActiveTool({ kind: 'select' });
                    }
                  }
                }
                dragRef.current = null;
              }}
              onPointerCancel={() => {
                pendingPipePtsRef.current = [];
                setPendingPipePoints([]);
                dragRef.current = null;
              }}
              onWheel={(e) => {
                setZoom((z) =>
                  Math.max(0.45, Math.min(2.5, Number((z + (e.deltaY > 0 ? -0.1 : 0.1)).toFixed(2))))
                );
              }}
              className={`w-full h-full block touch-none select-none ${
                bgMoveMode
                  ? 'cursor-move'
                  : activeTool.kind === 'select'
                  ? 'cursor-grab active:cursor-grabbing'
                  : 'cursor-crosshair'
              }`}
            >
              <defs>
                <pattern
                  id="meterGridTheme"
                  width={PX_PER_METER}
                  height={PX_PER_METER}
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d={`M ${PX_PER_METER} 0 L 0 0 0 ${PX_PER_METER}`}
                    fill="none"
                    stroke={isDark ? '#1e293b' : '#cbd5e1'}
                    strokeWidth="1"
                  />
                </pattern>
                {bgLayers.map((bg) => {
                  const cp = bg.cropPct;
                  if (!cp || (cp.top === 0 && cp.right === 0 && cp.bottom === 0 && cp.left === 0)) return null;
                  const bx = bg.xM * PX_PER_METER;
                  const by = bg.yM * PX_PER_METER;
                  const bw = bg.widthM * PX_PER_METER;
                  const bh = bw * 0.72;
                  return (
                    <clipPath key={`clip_${bg.id}`} id={`bg_clip_${bg.id}`}>
                      <rect
                        x={bx + (bw * cp.left) / 100}
                        y={by + (bh * cp.top) / 100}
                        width={Math.max(4, (bw * (100 - cp.left - cp.right)) / 100)}
                        height={Math.max(4, (bh * (100 - cp.top - cp.bottom)) / 100)}
                      />
                    </clipPath>
                  );
                })}
              </defs>
              <rect
                x={vbX - 3000}
                y={vbY - 3000}
                width={vbW + 6000}
                height={vbH + 6000}
                fill={isDark ? '#0f172a' : '#f1f5f9'}
              />
              {showGrid && (
                <rect
                  x={vbX - 3000}
                  y={vbY - 3000}
                  width={vbW + 6000}
                  height={vbH + 6000}
                  fill="url(#meterGridTheme)"
                />
              )}

              {bgLayers.map((bg) => {
                const bx = bg.xM * PX_PER_METER;
                const by = bg.yM * PX_PER_METER;
                const bw = bg.widthM * PX_PER_METER;
                const bh = bw * 0.72;
                const cx = bx + bw / 2;
                const cy = by + bh / 2;
                const rot = bg.rotationDeg ?? 0;
                const hasCrop =
                  bg.cropPct &&
                  (bg.cropPct.top > 0 || bg.cropPct.right > 0 || bg.cropPct.bottom > 0 || bg.cropPct.left > 0);
                return (
                  <g
                    key={bg.id}
                    transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined}
                    clipPath={hasCrop ? `url(#bg_clip_${bg.id})` : undefined}
                  >
                    <image
                      href={bg.url}
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      opacity={bg.opacity}
                      preserveAspectRatio="xMidYMid meet"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedBgId(bg.id);
                        setShowBgPopover(true);
                      }}
                      onPointerDown={(e) => {
                        if (!bgMoveMode) return;
                        e.stopPropagation();
                        setSelectedBgId(bg.id);
                        setShowBgPopover(true);
                        const pos = clientToMeters(e.clientX, e.clientY);
                        dragRef.current = {
                          kind: 'bg',
                          id: bg.id,
                          startXM: pos.xM,
                          startYM: pos.yM,
                          origXM: bg.xM,
                          origYM: bg.yM,
                        };
                      }}
                      className={bgMoveMode ? 'cursor-move' : 'cursor-pointer'}
                    />
                  </g>
                );
              })}

              {/* Scale Bar (1m) */}
              <g transform={`translate(20, ${svgWorld.hPx - 28})`}>
                <line x1="0" y1="0" x2={PX_PER_METER} y2="0" stroke={isDark ? '#94a3b8' : '#334155'} strokeWidth="2.5" />
                <line x1="0" y1="-5" x2="0" y2="5" stroke={isDark ? '#94a3b8' : '#334155'} strokeWidth="2" />
                <line x1={PX_PER_METER} y1="-5" x2={PX_PER_METER} y2="5" stroke={isDark ? '#94a3b8' : '#334155'} strokeWidth="2" />
                <text
                  x={PX_PER_METER / 2}
                  y="-7"
                  textAnchor="middle"
                  direction="rtl"
                  unicodeBidi="plaintext"
                  className={`${isDark ? 'fill-slate-300' : 'fill-slate-700'} text-[10px] font-bold`}
                >
                  1 متر (مقياس الرسم)
                </text>
              </g>

              {/* Rooms + Resize Corner Handle */}
              {rooms.map((rm) => {
                const isSel = rm.id === selectedRoomId;
                const x = rm.xM * PX_PER_METER;
                const y = rm.yM * PX_PER_METER;
                const w = rm.widthM * PX_PER_METER;
                const h = rm.lengthM * PX_PER_METER;

                return (
                  <g
                    key={rm.id}
                    onClick={(e) => {
                      if (activeTool.kind !== 'select') return;
                      e.stopPropagation();
                      setSelectedRoomId(rm.id);
                      setSelectedPipeId(null);
                      setSelectedWallId(null);
                      setSelectedElementId(null);
                      setShowBgPopover(false);
                    }}
                    onPointerDown={(e) => {
                      if (activeTool.kind !== 'select') return;
                      e.stopPropagation();
                      didDragRef.current = false;
                      captureSvgPointer(e.pointerId);
                      setSelectedRoomId(rm.id);
                      setSelectedPipeId(null);
                      setSelectedWallId(null);
                      setSelectedElementId(null);
                      setShowBgPopover(false);
                      const pos = clientToMeters(e.clientX, e.clientY);
                      dragRef.current = {
                        kind: 'room',
                        id: rm.id,
                        startXM: pos.xM,
                        startYM: pos.yM,
                        origXM: rm.xM,
                        origYM: rm.yM,
                      };
                    }}
                    className={activeTool.kind === 'select' ? 'cursor-move' : ''}
                  >
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={h}
                      fill={
                        isSel
                          ? isDark
                            ? 'rgba(56, 189, 248, 0.10)'
                            : 'rgba(14, 165, 233, 0.12)'
                          : isDark
                          ? 'rgba(30, 41, 59, 0.5)'
                          : 'rgba(255, 255, 255, 0.85)'
                      }
                      stroke={isSel ? '#0284c7' : isDark ? '#64748b' : '#475569'}
                      strokeWidth={isSel ? 2.5 : 1.8}
                    />
                    <text
                      x={x + w / 2}
                      y={y + 18}
                      textAnchor="middle"
                      direction="rtl"
                      unicodeBidi="plaintext"
                      className={`${isDark ? 'fill-slate-100' : 'fill-slate-900'} text-[12px] font-extrabold pointer-events-none`}
                    >
                      {rm.nameAr} ({rm.widthM}×{rm.lengthM}م)
                    </text>

                    {/* Corner Resize Handle */}
                    {isSel && activeTool.kind === 'select' && (
                      <circle
                        cx={x + w}
                        cy={y + h}
                        r="8"
                        fill="#f59e0b"
                        stroke="#0f172a"
                        strokeWidth="2"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          dragRef.current = {
                            kind: 'resize_room',
                            id: rm.id,
                            origXM: rm.xM,
                            origYM: rm.yM,
                          };
                        }}
                        className="cursor-nwse-resize"
                      />
                    )}
                  </g>
                );
              })}

              {/* Custom Interior Partition Walls (Real 25cm architectural thickness) */}
              {walls.map((w) => {
                const isWallSel = selectedWallId === w.id;
                const wallPx = WALL_THICKNESS_M * PX_PER_METER;
                const wx1 = w.xM * PX_PER_METER;
                const wy1 = w.yM * PX_PER_METER;
                const wx2 =
                  w.orientation === 'horizontal'
                    ? (w.xM + w.lengthM) * PX_PER_METER
                    : wx1;
                const wy2 =
                  w.orientation === 'vertical'
                    ? (w.yM + w.lengthM) * PX_PER_METER
                    : wy1;
                return (
                  <g
                    key={w.id}
                    className="cursor-move"
                    onClick={(e) => {
                      if (activeTool.kind === 'pipe' && selectedWallId !== w.id) return;
                      e.stopPropagation();
                      setSelectedPipeId(null);
                      setSelectedElementId(null);
                      setSelectedWallId(w.id);
                    }}
                    onPointerDown={(e) => {
                      if (activeTool.kind === 'pipe' && selectedWallId !== w.id) return;
                      e.stopPropagation();
                      didDragRef.current = false;
                      captureSvgPointer(e.pointerId);
                      setSelectedPipeId(null);
                      setSelectedElementId(null);
                      setSelectedWallId(w.id);
                      pushUndo();
                      const pos = clientToMetersRaw(e.clientX, e.clientY);
                      dragRef.current = {
                        kind: 'wall_move',
                        id: w.id,
                        startXM: pos.xM,
                        startYM: pos.yM,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origXM: w.xM,
                        origYM: w.yM,
                      };
                    }}
                  >
                    {/* Wide touch target */}
                    <line
                      x1={wx1}
                      y1={wy1}
                      x2={wx2}
                      y2={wy2}
                      stroke="transparent"
                      strokeWidth={Math.max(24, wallPx + 10)}
                      strokeLinecap="butt"
                    />
                    {/* Real 25cm outer wall outline */}
                    <line
                      x1={wx1}
                      y1={wy1}
                      x2={wx2}
                      y2={wy2}
                      stroke={isWallSel ? '#38bdf8' : '#f59e0b'}
                      strokeWidth={wallPx + (isWallSel ? 4 : 2)}
                      strokeLinecap="butt"
                    />
                    {/* Real 25cm masonry core */}
                    <line
                      x1={wx1}
                      y1={wy1}
                      x2={wx2}
                      y2={wy2}
                      stroke={isWallSel ? '#0c4a6e' : '#334155'}
                      strokeWidth={Math.max(4, wallPx - 2)}
                      strokeLinecap="butt"
                    />
                    <text
                      x={(wx1 + wx2) / 2}
                      y={(wy1 + wy2) / 2 - wallPx / 2 - 6}
                      textAnchor="middle"
                      direction="rtl"
                      unicodeBidi="plaintext"
                      className={`${
                        isWallSel ? 'fill-sky-300' : 'fill-amber-300'
                      } text-[10px] font-bold pointer-events-none`}
                    >
                      {w.nameAr} ({w.lengthM}م · سمك 25سم)
                    </text>
                  </g>
                );
              })}

              {/* Selectable, Movable, Editable Pipe Paths with Wide Mobile Touch Area */}
              {pipes.map((pipe) => {
                if (pipe.kind === 'power' && !visibleTypes.pipe_power) return null;
                if (pipe.kind === 'signal' && !visibleTypes.pipe_signal) return null;
                const d = getPipeSvgPath(pipe);
                const lenM = computePipeLengthMeters(pipe);
                const mid = getPipeLabelPoint(pipe);
                const isPipeSel = selectedPipeId === pipe.id;
                const first = pipe.points[0];
                const last = pipe.points[pipe.points.length - 1];
                const cp =
                  pipe.routeMode === 'curved' && pipe.points.length === 2
                    ? getDefaultControlPoint(pipe)
                    : null;
                const appearance = getPipeAppearance(pipe);

                return (
                  <g key={pipe.id}>
                    {/* Wide invisible touch hit-area for mobile fingers */}
                    <path
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth="26"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={isPipeSel ? 'cursor-move' : 'cursor-pointer'}
                      onClick={(e) => {
                        if (activeTool.kind === 'pipe' && !isPipeSel) return;
                        e.stopPropagation();
                        setSelectedElementId(null);
                        setSelectedWallId(null);
                        setSelectedPipeId(pipe.id);
                      }}
                      onPointerDown={(e) => {
                        if (activeTool.kind === 'pipe' && !isPipeSel) return;
                        e.stopPropagation();
                        didDragRef.current = false;
                        captureSvgPointer(e.pointerId);
                        setSelectedElementId(null);
                        setSelectedWallId(null);
                        setSelectedPipeId(pipe.id);
                        pushUndo();
                        const pos = clientToMetersRaw(e.clientX, e.clientY);
                        dragRef.current = {
                          kind: 'pipe_move',
                          id: pipe.id,
                          startXM: pos.xM,
                          startYM: pos.yM,
                          startClientX: e.clientX,
                          startClientY: e.clientY,
                          origPts: pipe.points.map((pt) => ({ ...pt })),
                          origCp: pipe.controlPoint ? { ...pipe.controlPoint } : undefined,
                        };
                      }}
                    />
                    {isPipeSel && (
                      <path
                        d={d}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth={7.5}
                        strokeOpacity={0.35}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="pointer-events-none"
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      stroke={appearance.color}
                      strokeWidth={isPipeSel ? 5 : 3.6}
                      strokeDasharray={appearance.isDashed ? '8 5' : undefined}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="pointer-events-none"
                    />
                    {mid && (
                      <text
                        x={mid.xM * PX_PER_METER}
                        y={mid.yM * PX_PER_METER - 9}
                        textAnchor="middle"
                        direction="rtl"
                        unicodeBidi="plaintext"
                        fill={appearance.color}
                        className="text-[10px] font-bold pointer-events-none"
                      >
                        {appearance.nameAr} · {lenM}م
                      </text>
                    )}

                    {/* Draggable Endpoint & Curve Control Handles when Selected */}
                    {isPipeSel && first && last && (
                      <>
                        <circle
                          cx={first.xM * PX_PER_METER}
                          cy={first.yM * PX_PER_METER}
                          r={10}
                          fill="#38bdf8"
                          stroke="#ffffff"
                          strokeWidth={2.5}
                          className="cursor-grab"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            captureSvgPointer(e.pointerId);
                            pushUndo();
                            dragRef.current = { kind: 'pipe_end', id: pipe.id, end: 'start' };
                          }}
                        />
                        <circle
                          cx={last.xM * PX_PER_METER}
                          cy={last.yM * PX_PER_METER}
                          r={10}
                          fill="#10b981"
                          stroke="#ffffff"
                          strokeWidth={2.5}
                          className="cursor-grab"
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            captureSvgPointer(e.pointerId);
                            pushUndo();
                            dragRef.current = { kind: 'pipe_end', id: pipe.id, end: 'end' };
                          }}
                        />
                        {cp && (
                          <>
                            <line
                              x1={first.xM * PX_PER_METER}
                              y1={first.yM * PX_PER_METER}
                              x2={cp.xM * PX_PER_METER}
                              y2={cp.yM * PX_PER_METER}
                              stroke="#facc15"
                              strokeWidth={1}
                              strokeDasharray="3 3"
                              className="pointer-events-none opacity-60"
                            />
                            <circle
                              cx={cp.xM * PX_PER_METER}
                              cy={cp.yM * PX_PER_METER}
                              r={10}
                              fill="#facc15"
                              stroke="#0f172a"
                              strokeWidth={2}
                              className="cursor-grab"
                              onPointerDown={(e) => {
                                e.stopPropagation();
                                captureSvgPointer(e.pointerId);
                                pushUndo();
                                dragRef.current = { kind: 'pipe_cp', id: pipe.id };
                              }}
                            />
                          </>
                        )}
                        {/* Multi-Point Vertex Handles (edit multiple waypoints along straight/polyline conduits) */}
                        {pipeMultiVertexMode && (
                          <>
                            {pipe.points.map((pt, vIdx) => (
                              <circle
                                key={`v_${vIdx}`}
                                cx={pt.xM * PX_PER_METER}
                                cy={pt.yM * PX_PER_METER}
                                r={9}
                                fill="#f97316"
                                stroke="#ffffff"
                                strokeWidth={2.5}
                                className="cursor-grab"
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  captureSvgPointer(e.pointerId);
                                  didDragPushUndoRef.current = false;
                                  dragRef.current = { kind: 'pipe_vertex', id: pipe.id, index: vIdx };
                                }}
                              />
                            ))}
                            {pipe.points.slice(0, -1).map((pt, sIdx) => {
                              const nxt = pipe.points[sIdx + 1];
                              const mx = ((pt.xM + nxt.xM) / 2) * PX_PER_METER;
                              const my = ((pt.yM + nxt.yM) / 2) * PX_PER_METER;
                              return (
                                <g
                                  key={`mid_${sIdx}`}
                                  transform={`translate(${mx}, ${my})`}
                                  className="cursor-pointer"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    pushUndo();
                                    setPipes((prev) =>
                                      prev.map((px) => {
                                        if (px.id !== pipe.id) return px;
                                        const nextPts = [...px.points];
                                        nextPts.splice(sIdx + 1, 0, {
                                          xM: Number(((pt.xM + nxt.xM) / 2).toFixed(2)),
                                          yM: Number(((pt.yM + nxt.yM) / 2).toFixed(2)),
                                        });
                                        return { ...px, points: nextPts };
                                      })
                                    );
                                  }}
                                >
                                  <circle r={7} fill="#0ea5e9" stroke="#ffffff" strokeWidth={1.5} />
                                  <text y={3.5} textAnchor="middle" className="fill-white text-[10px] font-black pointer-events-none">+</text>
                                </g>
                              );
                            })}
                          </>
                        )}
                      </>
                    )}
                  </g>
                );
              })}

              {pendingPipePoints.length >= 2 && activeTool.kind === 'pipe' && (
                <path
                  d={
                    pipeRouteMode === 'straight'
                      ? `M ${pendingPipePoints[0].xM * PX_PER_METER} ${pendingPipePoints[0].yM * PX_PER_METER} L ${pendingPipePoints[pendingPipePoints.length - 1].xM * PX_PER_METER} ${pendingPipePoints[pendingPipePoints.length - 1].yM * PX_PER_METER}`
                      : buildSmoothFreehandPath(pendingPipePoints)
                  }
                  fill="none"
                  stroke={activeTool.color}
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={activeTool.pipeKind === 'signal' ? '6 4' : '5 4'}
                />
              )}

              {/* Placed Ceiling / Wall Finishing / Closure Elements */}
              {elements.map((el) => {
                if (visibleTypes[el.type] === false) return null;
                const def = resolveCeilingElementDef(el, customElements);
                const cx = el.xM * PX_PER_METER;
                const cy = el.yM * PX_PER_METER;
                const isSel = selectedElementId === el.id || (multiSelectMode && selectedElementIds.includes(el.id));
                const isWallSquare = def.stage === 'finishing';

                return (
                  <g
                    key={el.id}
                    transform={`translate(${cx}, ${cy})`}
                    onClick={(e) => {
                      if (activeTool.kind === 'pipe' && !isSel) return;
                      e.stopPropagation();
                      setSelectedPipeId(null);
                      setSelectedWallId(null);
                      setShowBgPopover(false);
                      if (multiSelectMode) {
                        setSelectedElementIds((prev) =>
                          prev.includes(el.id) ? prev.filter((id) => id !== el.id) : [...prev, el.id]
                        );
                        setSelectedElementId(el.id);
                      } else {
                        setSelectedElementId(el.id);
                      }
                    }}
                    onPointerDown={(e) => {
                      if (activeTool.kind === 'pipe' && !isSel) {
                        return;
                      }
                      e.stopPropagation();
                      didDragRef.current = false;
                      captureSvgPointer(e.pointerId);
                      setSelectedPipeId(null);
                      setSelectedWallId(null);
                      setShowBgPopover(false);
                      if (!multiSelectMode) {
                        setSelectedElementId(el.id);
                      }
                      const pos = clientToMeters(e.clientX, e.clientY);
                      dragRef.current = {
                        kind: 'element',
                        id: el.id,
                        startXM: pos.xM,
                        startYM: pos.yM,
                        origXM: el.xM,
                        origYM: el.yM,
                        moved: false,
                      };
                    }}
                    className={activeTool.kind === 'pipe' && !isSel ? 'cursor-crosshair' : 'cursor-move'}
                  >
                    {isSel && (
                      <circle r="20" fill="none" stroke={multiSelectMode ? '#10b981' : '#38bdf8'} strokeWidth="2.5" strokeDasharray={multiSelectMode ? '4 2' : undefined} />
                    )}
                    {isWallSquare ? (
                      <rect
                        x="-13"
                        y="-13"
                        width="26"
                        height="26"
                        rx="5"
                        fill={def.color}
                        stroke={isDark ? '#0f172a' : '#1e293b'}
                        strokeWidth="2"
                      />
                    ) : (
                      <circle r="14" fill={def.color} stroke={isDark ? '#0f172a' : '#1e293b'} strokeWidth="2" />
                    )}
                    <text
                      y="3.5"
                      textAnchor="middle"
                      className="fill-white text-[8px] font-extrabold pointer-events-none"
                    >
                      {def.shortCode}
                    </text>
                    <text
                      y="24"
                      textAnchor="middle"
                      direction="rtl"
                      unicodeBidi="plaintext"
                      className={`${isDark ? 'fill-slate-200' : 'fill-slate-800'} text-[9px] font-bold pointer-events-none`}
                    >
                      {el.label}
                      {el.type === 'profile_led'
                        ? ` (${el.lengthM ?? 3}م)`
                        : def.stage === 'finishing'
                        ? ` (${(el.mountHeightM ?? def.defaultHeightM ?? 1.2).toFixed(2)}م)`
                        : ''}
                    </text>
                  </g>
                );
              })}
            </svg>
              );
            })()}
          </div>

          {/* Floating Selected Element Quick Move / Duplicate / Delete Bar — anchored near selected element */}
          {selectedElementId && (() => {
            const selEl = elements.find((x) => x.id === selectedElementId);
            if (!selEl) return null;
            const selDef = resolveCeilingElementDef(selEl, customElements);
            const popW = 248;
            const popH = 92;
            const sx = selEl.xM * PX_PER_METER * zoom + pan.x;
            const sy = selEl.yM * PX_PER_METER * zoom + pan.y;
            const maxX = Math.max(8, (viewportSize.w || 360) - popW - 8);
            const maxY = Math.max(8, (viewportSize.h || 480) - popH - 8);
            const clampedLeft = Math.min(maxX, Math.max(8, sx - popW / 2));
            const aboveY = sy - popH - 28;
            const clampedTop = Math.min(maxY, Math.max(8, aboveY >= 8 ? aboveY : sy + 28));
            return (
              <div
                style={{ left: clampedLeft, top: clampedTop }}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-25 bg-white/95 dark:bg-[#121215]/95 border border-blue-300 dark:border-blue-500/70 rounded-2xl p-2.5 shadow-xl backdrop-blur-sm space-y-2 w-[248px] print:hidden"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      style={{ backgroundColor: selDef.color }}
                      className="w-6 h-6 rounded-lg text-white font-mono-tech text-[9px] font-extrabold flex items-center justify-center shrink-0"
                    >
                      {selDef.shortCode}
                    </span>
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {selEl.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {elements.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            const idx = elements.findIndex((x) => x.id === selEl.id);
                            const prevEl = elements[(idx - 1 + elements.length) % elements.length];
                            if (prevEl) setSelectedElementId(prevEl.id);
                          }}
                          title="العنصر السابق"
                          className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-200 hover:bg-blue-600 hover:text-white cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const idx = elements.findIndex((x) => x.id === selEl.id);
                            const nextEl = elements[(idx + 1) % elements.length];
                            if (nextEl) setSelectedElementId(nextEl.id);
                          }}
                          title="العنصر التالي"
                          className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-200 hover:bg-blue-600 hover:text-white cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const copyId = `el_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
                        setElements((prev) => [
                          ...prev,
                          {
                            ...selEl,
                            id: copyId,
                            xM: Number((selEl.xM + 0.5).toFixed(2)),
                            yM: Number((selEl.yM + 0.5).toFixed(2)),
                            label: `${selDef.shortCode}${elements.filter((x) => x.type === selEl.type).length + 1}`,
                          },
                        ]);
                        setSelectedElementId(copyId);
                      }}
                      title="نسخ العنصر"
                      className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setElements((prev) => prev.filter((x) => x.id !== selEl.id));
                        setSelectedElementId(null);
                      }}
                      title="إزالة العنصر"
                      className="p-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedElementId(null)}
                      title="إغلاق"
                      className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Directional Move Nudges */}
                <div className="grid grid-cols-4 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setElements((prev) =>
                        prev.map((x) =>
                          x.id === selEl.id
                            ? { ...x, xM: Number(Math.max(0.25, x.xM - 0.25).toFixed(2)) }
                            : x
                        )
                      )
                    }
                    title="تحريك يسار"
                    className="py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setElements((prev) =>
                        prev.map((x) =>
                          x.id === selEl.id
                            ? { ...x, yM: Number(Math.max(0.25, x.yM - 0.25).toFixed(2)) }
                            : x
                        )
                      )
                    }
                    title="تحريك للأعلى"
                    className="py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setElements((prev) =>
                        prev.map((x) =>
                          x.id === selEl.id ? { ...x, yM: Number((x.yM + 0.25).toFixed(2)) } : x
                        )
                      )
                    }
                    title="تحريك للأسفل"
                    className="py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setElements((prev) =>
                        prev.map((x) =>
                          x.id === selEl.id ? { ...x, xM: Number((x.xM + 0.25).toFixed(2)) } : x
                        )
                      )
                    }
                    title="تحريك يمين"
                    className="py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Floating Selected Wall Bar — anchored near the wall */}
          {selectedWallId && !selectedElementId && !selectedPipeId && (() => {
            const selWall = walls.find((w) => w.id === selectedWallId);
            if (!selWall) return null;
            const wMidX =
              selWall.orientation === 'horizontal'
                ? (selWall.xM + selWall.lengthM / 2) * PX_PER_METER * zoom + pan.x
                : selWall.xM * PX_PER_METER * zoom + pan.x;
            const wMidY =
              selWall.orientation === 'vertical'
                ? (selWall.yM + selWall.lengthM / 2) * PX_PER_METER * zoom + pan.y
                : selWall.yM * PX_PER_METER * zoom + pan.y;
            const popW = 240;
            const clampedLeft = Math.min(Math.max(8, (viewportSize.w || 360) - popW - 8), Math.max(8, wMidX - popW / 2));
            const clampedTop = Math.min(Math.max(8, (viewportSize.h || 480) - 68), Math.max(8, wMidY - 62));
            return (
              <div
                style={{ left: clampedLeft, top: clampedTop }}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-25 bg-white/95 dark:bg-[#121215]/95 border border-amber-300 dark:border-amber-500/70 rounded-2xl p-2.5 shadow-xl backdrop-blur-sm flex items-center gap-2.5 max-w-[260px] print:hidden"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {selWall.nameAr}
                  </div>
                  <div className="text-[10px] font-bold text-amber-600 dark:text-amber-300">
                    الطول: {selWall.lengthM}م · السمك: 25 سم
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    pushUndo();
                    handleDeleteWall(selWall.id);
                    setSelectedWallId(null);
                  }}
                  title="حذف الجدار"
                  aria-label="حذف الجدار"
                  className="p-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedWallId(null)}
                  title="إغلاق"
                  aria-label="إغلاق"
                  className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })()}

          {/* Floating Selected Room Bar — anchored near the selected room */}
          {selectedRoomId && !selectedElementId && !selectedPipeId && !selectedWallId && !multiSelectMode && (() => {
            const selRm = rooms.find((r) => r.id === selectedRoomId);
            if (!selRm) return null;
            const rCx = (selRm.xM + selRm.widthM / 2) * PX_PER_METER * zoom + pan.x;
            const rTop = selRm.yM * PX_PER_METER * zoom + pan.y;
            const popW = 228;
            const clampedLeft = Math.min(Math.max(8, (viewportSize.w || 360) - popW - 8), Math.max(8, rCx - popW / 2));
            const clampedTop = Math.min(Math.max(8, (viewportSize.h || 480) - 68), Math.max(8, rTop - 54));
            return (
              <div
                style={{ left: clampedLeft, top: clampedTop }}
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-20 bg-white/95 dark:bg-[#121215]/95 border border-sky-200 dark:border-sky-500/50 rounded-2xl p-2 shadow-lg backdrop-blur-sm flex items-center gap-2 max-w-[240px] print:hidden"
              >
                <div className="min-w-0 px-1">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {selRm.nameAr}
                  </div>
                  <div className="text-[10px] font-bold text-sky-600 dark:text-sky-300 font-mono-tech">
                    {selRm.widthM} × {selRm.lengthM} م
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    pushUndo();
                    setRooms((prev) => {
                      const next = prev.filter((r) => r.id !== selRm.id);
                      setSelectedRoomId(null);
                      return next;
                    });
                  }}
                  title="حذف الغرفة"
                  aria-label="حذف الغرفة"
                  className="p-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedRoomId(null)}
                  title="إلغاء تحديد الغرفة"
                  aria-label="إلغاء تحديد الغرفة"
                  className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })()}

          {/* Multi-Select Floating Action Bar */}
          {multiSelectMode && selectedElementIds.length > 0 && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute bottom-16 left-1/2 -translate-x-1/2 z-30 bg-white/95 dark:bg-[#121215]/95 border border-emerald-400 dark:border-emerald-500/70 rounded-2xl px-3 py-2 shadow-2xl flex items-center gap-2 print:hidden"
            >
              <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                تم تحديد {selectedElementIds.length} عنصر
              </span>
              <button
                type="button"
                onClick={() => {
                  pushUndo();
                  const clones = elements
                    .filter((el) => selectedElementIds.includes(el.id))
                    .map((el) => ({
                      ...el,
                      id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                      xM: Number((el.xM + 0.5).toFixed(2)),
                      yM: Number((el.yM + 0.5).toFixed(2)),
                    }));
                  setElements((prev) => [...prev, ...clones]);
                  setSelectedElementIds(clones.map((c) => c.id));
                }}
                title="نسخ المحدد"
                className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  pushUndo();
                  const setDel = new Set(selectedElementIds);
                  setElements((prev) => prev.filter((el) => !setDel.has(el.id)));
                  setSelectedElementIds([]);
                  setSelectedElementId(null);
                }}
                title="حذف المحدد"
                className="p-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedElementIds([])}
                title="إلغاء التحديد"
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </main>

        {/* Left Column (RTL): Auto Inventory, Selected Item, & Pre-Pour Checklist */}
        {showSummaryDrawer && (
          <aside className="fixed inset-0 top-12 lg:static lg:inset-auto z-40 lg:z-auto w-full lg:w-80 shrink-0 h-full bg-white dark:bg-[#121215] border-r border-blue-200/80 dark:border-[#26262b] overflow-y-auto p-4 space-y-5 print:block print:w-full print:border-0 print:bg-white print:text-slate-900">
            <div className="flex lg:hidden items-center justify-between pb-2 border-b border-blue-200/80 dark:border-[#26262b] print:hidden">
              <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">الجرد وقائمة الفحص</span>
              <button
                type="button"
                onClick={() => setShowSummaryDrawer(false)}
                className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-bold cursor-pointer"
              >
                إغلاق ✕
              </button>
            </div>
          {selectedElementId && (
            <div className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-300 dark:border-blue-500/50 space-y-2.5 print:hidden">
              {(() => {
                const el = elements.find((x) => x.id === selectedElementId);
                if (!el) return null;
                const def = resolveCeilingElementDef(el, customElements);
                return (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs sm:text-sm font-extrabold text-blue-700 dark:text-blue-300">
                        {def.nameAr} ({el.label})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setElements((prev) => prev.filter((x) => x.id !== el.id));
                          setSelectedElementId(null);
                        }}
                        className="text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        حذف
                      </button>
                    </div>
                    {el.type === 'profile_led' && (
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        طول البروفايل (متر):
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={el.lengthM ?? 3}
                          onChange={(e) =>
                            setElements((prev) =>
                              prev.map((x) =>
                                x.id === el.id ? { ...x, lengthM: Number(e.target.value) } : x
                              )
                            )
                          }
                          className="w-full mt-1 px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 font-mono-tech"
                        />
                      </label>
                    )}
                    {(def.stage === 'finishing' || def.stage === 'closure') && (
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                        ارتفاع التثبيت عن الأرض (متر):
                        <input
                          type="number"
                          min={0.15}
                          max={6}
                          step={0.05}
                          value={el.mountHeightM ?? def.defaultHeightM ?? 1.2}
                          onChange={(e) =>
                            setElements((prev) =>
                              prev.map((x) =>
                                x.id === el.id
                                  ? { ...x, mountHeightM: Math.max(0.15, Number(e.target.value)) }
                                  : x
                              )
                            )
                          }
                          className="w-full mt-1 px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#26262b] bg-white dark:bg-[#121215] text-slate-900 dark:text-slate-100 font-mono-tech"
                        />
                      </label>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* Auto Inventory */}
          <section className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b] space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 print:text-slate-900">
                الجرد التلقائي للسقف
              </h3>
              {(elements.length > 0 || pipes.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setElements([]);
                    setPipes([]);
                  }}
                  className="text-xs font-bold text-red-600 dark:text-red-400 hover:underline cursor-pointer print:hidden"
                >
                  مسح العناصر
                </button>
              )}
            </div>

            <div className="space-y-1.5 text-xs sm:text-sm bg-white dark:bg-[#121215] border border-blue-200/80 dark:border-[#26262b] rounded-xl p-3 print:bg-slate-50 print:border-slate-300">
              {allElementDefs.map((def) => (
                <div key={def.type} className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 print:text-slate-700">
                    <span
                      style={{ backgroundColor: def.color }}
                      className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                    />
                    <span className="truncate">{def.nameAr}</span>
                  </span>
                  <span className="font-mono-tech font-extrabold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {def.type === 'profile_led'
                      ? `${inventory.counts[def.type] || 0} (${inventory.profileMeters}م)`
                      : inventory.counts[def.type] || 0}
                  </span>
                </div>
              ))}
              {inventory.pipeBreakdown.length > 0 && (
                <div className="pt-2 border-t border-blue-100 dark:border-[#26262b] space-y-1">
                  {inventory.pipeBreakdown.map((grp) => (
                    <div key={grp.key} className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 min-w-0">
                        <span
                          className="w-3 h-1.5 rounded-full inline-block shrink-0"
                          style={{ backgroundColor: grp.color }}
                        />
                        <span className="truncate">{grp.nameAr}</span>
                      </span>
                      <span className="font-mono-tech whitespace-nowrap" style={{ color: grp.color }}>
                        {grp.meters} م
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <div className="pt-2 border-t border-blue-100 dark:border-[#26262b] flex justify-between font-bold text-red-600 dark:text-red-400">
                <span className="whitespace-nowrap">أنابيب القدرة:</span>
                <span className="font-mono-tech whitespace-nowrap">{inventory.powerPipeMeters} م</span>
              </div>
              <div className="flex justify-between font-bold text-blue-700 dark:text-blue-400">
                <span className="whitespace-nowrap">أنابيب الإشارة:</span>
                <span className="font-mono-tech whitespace-nowrap">{inventory.signalPipeMeters} م</span>
              </div>
              <div className="flex justify-between font-extrabold text-emerald-700 dark:text-emerald-300 pt-1 border-t border-blue-100/70 dark:border-[#26262b]">
                <span className="whitespace-nowrap">المجموع الكلي للأنابيب:</span>
                <span className="font-mono-tech whitespace-nowrap">
                  {(inventory.powerPipeMeters + inventory.signalPipeMeters).toFixed(1)} م
                </span>
              </div>
              <div className="pt-2 flex items-center justify-between gap-2 print:hidden">
                <span className="text-xs font-extrabold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  نقل إلى الجرد التلقائي
                </span>
                <IconActionButton
                  icon={<PackagePlus className="w-5 h-5" />}
                  label="نقل جرد السقف والأنابيب إلى قسم جرد المواد"
                  variant="save"
                  disabled={elements.length === 0 && pipes.length === 0}
                  onClick={handleTransferCeilingToInventory}
                />
              </div>
            </div>
          </section>

          {/* Pre-Pour Checklist */}
          <section className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b] space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 print:text-slate-900 flex items-center gap-1.5">
                <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>قائمة الفحص قبل الصب</span>
              </h3>
              <span className="text-xs font-mono-tech font-bold text-emerald-700 dark:text-emerald-400">
                {checkedCount} / {checklist.length}
              </span>
            </div>

            <div className="space-y-1.5">
              {checklist.map((item) => (
                <label
                  key={item.id}
                  className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs sm:text-sm cursor-pointer transition-colors ${
                    item.checked
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100'
                      : 'bg-white dark:bg-[#121215] border-blue-200/80 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={() =>
                      setChecklist((prev) =>
                        prev.map((c) =>
                          c.id === item.id ? { ...c, checked: !c.checked } : c
                        )
                      )
                    }
                    className="mt-0.5 accent-emerald-600 w-4 h-4 shrink-0"
                  />
                  <span className="leading-relaxed">{item.textAr}</span>
                </label>
              ))}
            </div>
          </section>

          <div className="hidden print:block text-center text-xs font-extrabold text-slate-900 pt-4 border-t border-slate-300">
            {getBrandingFooterText()}
          </div>
        </aside>
        )}
      </div>

      {/* On-Demand Add Room / Wall Modal */}
      {addModalTab && (
        <div
          onClick={() => setAddModalTab(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">إضافة إلى مخطط السقف</h3>
              <button
                type="button"
                onClick={() => setAddModalTab(null)}
                className="p-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-[#f4f8ff] dark:bg-[#0c0c0f] p-1 rounded-xl border border-blue-200/80 dark:border-[#26262b] text-xs sm:text-sm font-bold">
              <button
                type="button"
                onClick={() => setAddModalTab('room')}
                className={`py-2 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer ${
                  addModalTab === 'room' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Square className="w-4 h-4" />
                <span>إضافة غرفة</span>
              </button>
              <button
                type="button"
                onClick={() => setAddModalTab('wall')}
                className={`py-2 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer ${
                  addModalTab === 'wall' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <span>إضافة جدار بالأرقام</span>
              </button>
            </div>

            {addModalTab === 'room' ? (
              <form
                onSubmit={(e) => {
                  handleAddRoom(e);
                  setAddModalTab(null);
                }}
                className="space-y-3"
              >
                <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                  اسم الغرفة
                  <input
                    type="text"
                    value={newRoomName}
                    onChange={(e) => setNewRoomName(e.target.value)}
                    placeholder="صالة، مطبخ، غرفة نوم..."
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white text-sm font-bold"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                    العرض (متر)
                    <input
                      type="number"
                      min={0.5}
                      max={100}
                      step="any"
                      value={newRoomW}
                      onChange={(e) => setNewRoomW(Math.max(0.5, Number(e.target.value)))}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech"
                    />
                  </label>
                  <label className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                    الطول (متر)
                    <input
                      type="number"
                      min={0.5}
                      max={100}
                      step="any"
                      value={newRoomL}
                      onChange={(e) => setNewRoomL(Math.max(0.5, Number(e.target.value)))}
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold cursor-pointer"
                >
                  إضافة الغرفة للمخطط
                </button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  handleAddWallFromSidebar(e);
                  setAddModalTab(null);
                }}
                className="space-y-3"
              >
                <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                  اسم الجدار الفاصل
                  <input
                    type="text"
                    value={newWallName}
                    onChange={(e) => setNewWallName(e.target.value)}
                    placeholder="حائط فاصل"
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white text-sm font-bold"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm font-bold">
                  <label className="text-slate-700 dark:text-slate-300">
                    طول الجدار (م)
                    <input
                      type="number"
                      min={0.5}
                      max={50}
                      step="any"
                      value={newWallLen}
                      onChange={(e) => setNewWallLen(Math.max(0.5, Number(e.target.value)))}
                      className="w-full mt-0.5 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech"
                    />
                  </label>
                  <label className="text-slate-700 dark:text-slate-300">
                    الارتفاع (م)
                    <input
                      type="number"
                      min={1}
                      max={12}
                      step={0.1}
                      value={newWallHeight}
                      onChange={(e) => setNewWallHeight(Math.max(1, Number(e.target.value)))}
                      className="w-full mt-0.5 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-900 dark:text-white font-mono-tech"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm">
                  <button
                    type="button"
                    onClick={() => setNewWallOri('horizontal')}
                    className={`py-2 rounded-xl font-bold cursor-pointer ${
                      newWallOri === 'horizontal' ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    أفقي
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewWallOri('vertical')}
                    className={`py-2 rounded-xl font-bold cursor-pointer ${
                      newWallOri === 'vertical' ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    عمودي
                  </button>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold cursor-pointer"
                >
                  إضافة الجدار للمخطط
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Interactive 360° Viewer Modal */}
      {show360 && (
        <Ceiling360Viewer
          room={roomFor360}
          walls={walls}
          elements={elements}
          pipes={pipes}
          onUpdateRoomDimensions={(roomId, patch) =>
            setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, ...patch } : r)))
          }
          onAddWall={handleAddWall}
          onDeleteWall={handleDeleteWall}
          onAddElement={(el) => {
            setElements((prev) => [...prev, el]);
            setSelectedElementId(el.id);
          }}
          onUpdateElement={(elId, patch) =>
            setElements((prev) => prev.map((e) => (e.id === elId ? { ...e, ...patch } : e)))
          }
          onDeleteElement={(elId) => {
            setElements((prev) => prev.filter((e) => e.id !== elId));
            if (selectedElementId === elId) setSelectedElementId(null);
          }}
          onClose={() => setShow360(false)}
        />
      )}

      {/* Inline Transfer to Points Modal (Saves directly without leaving Ceiling Plan!) */}
      {transferModalItems && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-3 backdrop-blur-[2px]"
          onClick={() => setTransferModalItems(null)}
        >
          <div
            className="w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] shadow-2xl overflow-hidden text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-blue-100 dark:border-[#26262b]">
              <h3 className="font-display text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                تحويل وحفظ في حاسبة النقاط
              </h3>
              <button
                type="button"
                onClick={() => setTransferModalItems(null)}
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">اسم الكشف</label>
                <input
                  type="text"
                  value={transferProjectTitle}
                  onChange={(e) => setTransferProjectTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] font-bold"
                />
              </div>

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-300">
                  اسم الزبون (اختر أو اكتب اسماً جديداً)
                </label>
                <input
                  type="text"
                  value={transferCustomerName}
                  onChange={(e) => setTransferCustomerName(e.target.value)}
                  placeholder="مثال: أبو محمد"
                  className="w-full px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] font-bold"
                />
                {savedClientNames.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <select
                      value={savedClientNames.includes(transferCustomerName) ? transferCustomerName : ''}
                      onChange={(e) => {
                        if (e.target.value) setTransferCustomerName(e.target.value);
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] font-bold text-slate-800 dark:text-slate-100"
                    >
                      <option value="">-- اختر من قائمة الزبائن المحفوظة --</option>
                      {savedClientNames.map((cn) => (
                        <option key={cn} value={cn}>
                          {cn}
                        </option>
                      ))}
                    </select>
                    <div className="flex flex-wrap gap-1">
                      {savedClientNames.map((cn) => (
                        <button
                          key={cn}
                          type="button"
                          onClick={() => setTransferCustomerName(cn)}
                          className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                            transferCustomerName === cn
                              ? 'bg-blue-600 border-blue-500 text-white'
                              : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {cn}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="font-extrabold text-slate-800 dark:text-slate-200">
                  تعديل النقاط قبل الحفظ ({transferModalItems.length} بند)
                </div>
                {transferModalItems.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b]"
                  >
                    <div className="min-w-0 flex-1 font-bold text-slate-800 dark:text-slate-100 truncate">
                      {entry.nameAr}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={entry.quantity}
                        onChange={(e) => {
                          const q = Math.max(0.5, Number(e.target.value) || 0.5);
                          setTransferModalItems((prev) =>
                            prev
                              ? prev.map((it, i) => (i === idx ? { ...it, quantity: q } : it))
                              : null
                          );
                        }}
                        title="الكمية"
                        className="w-14 px-1.5 py-1 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] text-center font-mono-tech font-bold"
                      />
                      <span className="text-[10px] text-slate-500">×</span>
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={entry.selectedPointsPerUnit}
                        onChange={(e) => {
                          const pts = Math.max(0, Number(e.target.value) || 0);
                          setTransferModalItems((prev) =>
                            prev
                              ? prev.map((it, i) =>
                                  i === idx ? { ...it, selectedPointsPerUnit: pts } : it
                                )
                              : null
                          );
                        }}
                        title="النقاط"
                        className="w-14 px-1.5 py-1 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] text-center font-mono-tech font-bold text-blue-600 dark:text-blue-400"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 border-t border-blue-100 dark:border-[#26262b] flex gap-2">
              <button
                type="button"
                onClick={handleConfirmInlineTransfer}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-extrabold cursor-pointer"
              >
                حفظ في ملفات النقاط
              </button>
              <button
                type="button"
                onClick={() => setTransferModalItems(null)}
                className="px-4 py-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Selected Pipe Editor Bar — anchored near selected pipe */}
      {selectedPipeId && (() => {
        const p = pipes.find((x) => x.id === selectedPipeId);
        if (!p) return null;
        const app = getPipeAppearance(p);
        const midPt = getPipeLabelPoint(p);
        const vpRect = viewportRef.current?.getBoundingClientRect();
        const pxX = (vpRect?.left ?? 0) + midPt.xM * PX_PER_METER * zoom + pan.x;
        const pxY = (vpRect?.top ?? 80) + midPt.yM * PX_PER_METER * zoom + pan.y;
        const barW = Math.min(360, (typeof window !== 'undefined' ? window.innerWidth : 400) - 20);
        const barLeft = Math.min(
          Math.max(10, (typeof window !== 'undefined' ? window.innerWidth : 400) - barW - 10),
          Math.max(10, pxX - barW / 2)
        );
        const barTop = Math.min(
          Math.max(64, (typeof window !== 'undefined' ? window.innerHeight : 700) - 165),
          Math.max(64, pxY + 26)
        );
        return (
          <div
            style={{ left: barLeft, top: barTop, width: barW }}
            className="fixed z-[120] bg-white/95 dark:bg-[#121215]/95 border border-yellow-400/80 rounded-2xl p-2.5 shadow-2xl space-y-2 backdrop-blur-md print:hidden"
          >
            <div className="flex items-center gap-1.5">
              <span
                className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/20"
                style={{ backgroundColor: app.color }}
              />
              <input
                type="text"
                value={p.labelAr}
                onChange={(e) =>
                  setPipes((prev) =>
                    prev.map((x) => (x.id === p.id ? { ...x, labelAr: e.target.value } : x))
                  )
                }
                placeholder="اسم الخط"
                className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-slate-100"
              />
              <span className="text-[11px] font-mono-tech font-extrabold text-amber-600 dark:text-yellow-300 px-1 whitespace-nowrap">
                {computePipeLengthMeters(p)}م
              </span>
              <IconActionButton
                size="sm"
                icon={<Plus className="w-4 h-4" />}
                label="رسم خط آخر بنفس النوع"
                variant="save"
                onClick={() => {
                  pendingPipePtsRef.current = [];
                  setPendingPipePoints([]);
                  setSelectedPipeId(null);
                  setActiveTool({
                    kind: 'pipe',
                    pipeKind: p.kind,
                    pipeTypeId: app.pipeTypeId,
                    color: app.color,
                    labelAr: p.labelAr || app.nameAr,
                  });
                }}
              />
              <IconActionButton
                size="sm"
                icon={<Trash2 className="w-4 h-4" />}
                label="حذف الأنبوب المحدد"
                variant="delete"
                onClick={() => {
                  pushUndo();
                  setPipes((prev) => prev.filter((x) => x.id !== p.id));
                  setSelectedPipeId(null);
                }}
              />
              <IconActionButton
                size="sm"
                icon={<X className="w-4 h-4" />}
                label="إلغاء تحديد الأنبوب"
                variant="ghost"
                onClick={() => setSelectedPipeId(null)}
              />
            </div>

            {/* Quick Pipe Type / Color Picker */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {PIPE_TYPE_DEFS.map((pt) => {
                const active = app.pipeTypeId === pt.id;
                return (
                  <button
                    key={pt.id}
                    type="button"
                    title={pt.nameAr}
                    aria-label={pt.nameAr}
                    onClick={() => {
                      pushUndo();
                      setPipes((prev) =>
                        prev.map((x) =>
                          x.id === p.id
                            ? {
                                ...x,
                                kind: pt.kind,
                                pipeTypeId: pt.id,
                                color: pt.color,
                                labelAr: pt.nameAr,
                              }
                            : x
                        )
                      );
                    }}
                    className={`shrink-0 px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white border-white/80'
                        : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: pt.color }}
                    />
                    <span>{pt.shortAr}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 justify-center">
              {(['straight', 'curved'] as PipeRouteMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-label={mode === 'straight' ? 'مستقيم' : 'حر (منحنيات متعددة)'}
                  title={mode === 'straight' ? 'مستقيم' : 'حر (منحنيات متعددة)'}
                  onClick={() => {
                    pushUndo();
                    setPipes((prev) =>
                      prev.map((x) =>
                        x.id === p.id
                          ? {
                              ...x,
                              routeMode: mode,
                              points:
                                mode === 'straight' && x.points.length > 2
                                  ? [x.points[0], x.points[x.points.length - 1]]
                                  : mode === 'curved' && x.points.length > 4
                                  ? smoothPipePoints(x.points)
                                  : x.points,
                              controlPoint:
                                mode === 'curved' && x.points.length === 2
                                  ? getDefaultControlPoint(x)
                                  : x.controlPoint,
                            }
                          : x
                      )
                    );
                  }}
                  className={`flex-1 min-h-[34px] px-2 rounded-xl text-[11px] font-extrabold border cursor-pointer whitespace-nowrap ${
                    (p.routeMode ?? 'straight') === mode
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {mode === 'straight' ? '╱ مستقيم' : '〰 حر / منحنيات'}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (!pipeMultiVertexMode && p.points.length === 2) {
                    const a = p.points[0];
                    const b = p.points[1];
                    pushUndo();
                    setPipes((prev) =>
                      prev.map((x) =>
                        x.id === p.id
                          ? {
                              ...x,
                              points: [
                                a,
                                {
                                  xM: Number(((a.xM + b.xM) / 2).toFixed(2)),
                                  yM: Number(((a.yM + b.yM) / 2).toFixed(2)),
                                },
                                b,
                              ],
                            }
                          : x
                      )
                    );
                  }
                  setPipeMultiVertexMode((v) => !v);
                }}
                className={`flex-1 min-h-[34px] px-2 rounded-xl text-[11px] font-extrabold border cursor-pointer whitespace-nowrap ${
                  pipeMultiVertexMode
                    ? 'bg-orange-500 border-orange-400 text-white'
                    : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                }`}
              >
                تحرير نقاط متعدد
              </button>
            </div>
          </div>
        );
      })()}

      {/* Compact Dropdown "إضافة" List anchored directly below the + button with narrower width */}
      {showAddDrawer && (
        <div
          className="fixed inset-0 z-[150] bg-slate-950/35 backdrop-blur-[1px] print:hidden"
          onClick={() => setShowAddDrawer(false)}
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="fixed top-[88px] right-2 w-[min(60vw,216px)] max-h-[68vh] rounded-2xl bg-white dark:bg-[#121215] border border-blue-300 dark:border-[#3b4759] p-2.5 overflow-y-auto space-y-3 shadow-2xl animate-popover-in"
          >
            <div className="flex items-center justify-between pb-2 border-b border-blue-100 dark:border-[#26262b]">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                إضافة إلى المخطط
              </h3>
              <IconActionButton
                icon={<X className="w-5 h-5" />}
                label="إغلاق القائمة"
                variant="ghost"
                onClick={() => setShowAddDrawer(false)}
              />
            </div>

            {/* Rooms & Walls */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-blue-600 dark:text-blue-400">الغرف والجدران</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddDrawer(false);
                    setAddModalTab('room');
                  }}
                  className="min-h-[44px] rounded-xl bg-blue-50 dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-extrabold text-blue-700 dark:text-blue-300 cursor-pointer whitespace-nowrap px-2"
                >
                  + غرفة
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddDrawer(false);
                    setAddModalTab('wall');
                  }}
                  className="min-h-[44px] rounded-xl bg-slate-50 dark:bg-[#0c0c0f] border border-slate-200 dark:border-[#26262b] text-xs font-extrabold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap px-2"
                >
                  + جدار
                </button>
              </div>
            </div>

            {/* Conduits / Color-Coded Pipes */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
                مسارات الأنابيب (حسب اللون والوظيفة)
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                اختر نوع الخط ثم اسحب بالإصبع على المخطط للرسم (اللمس لمرة واحدة لا يرسم).
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['straight', 'curved'] as PipeRouteMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPipeRouteMode(m)}
                    className={`min-h-[38px] rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                      pipeRouteMode === m
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] border-blue-200 dark:border-[#26262b] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {m === 'straight' ? 'مستقيم' : 'حر (منحنيات متعددة)'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PIPE_TYPE_DEFS.map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => {
                      setPendingPipePoints([]);
                      setActiveTool({
                        kind: 'pipe',
                        pipeKind: pt.kind,
                        pipeTypeId: pt.id,
                        color: pt.color,
                        labelAr: pt.nameAr,
                      });
                      setShowAddDrawer(false);
                    }}
                    className="min-h-[42px] px-2.5 py-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b] hover:border-blue-500 flex items-center gap-2 text-right cursor-pointer min-w-0"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/20"
                      style={{ backgroundColor: pt.color }}
                    />
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                      {pt.nameAr}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Electrical Elements (Built-in + Custom) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                  العناصر (إنارة / مفاتيح / مخصصة...)
                </div>
                <IconActionButton
                  size="sm"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  label="إضافة عنصر مخصص غير موجود"
                  variant={showCustomElForm ? 'primary' : 'save'}
                  onClick={() => setShowCustomElForm((v) => !v)}
                />
              </div>

              {showCustomElForm && (
                <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-[#0c0c0f] border border-emerald-300/70 dark:border-emerald-700/60 space-y-2">
                  <div className="text-[11px] font-extrabold text-emerald-800 dark:text-emerald-300">
                    إنشاء عنصر مخصص جديد
                  </div>
                  <input
                    type="text"
                    value={customElName}
                    onChange={(e) => setCustomElName(e.target.value)}
                    placeholder="اسم العنصر (مثلاً: كاشف دخان)"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] text-xs font-bold text-slate-900 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      maxLength={4}
                      value={customElCode}
                      onChange={(e) => setCustomElCode(e.target.value)}
                      placeholder="رمز مختصر (SMK)"
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] text-xs font-mono-tech font-bold text-slate-900 dark:text-slate-100"
                    />
                    <select
                      value={customElStage}
                      onChange={(e) => setCustomElStage(e.target.value as CeilingWorkflowStage)}
                      className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] text-[11px] font-bold text-slate-900 dark:text-slate-100"
                    >
                      <option value="ceiling">سقف قبل الصب</option>
                      <option value="finishing">تشطيب جداري</option>
                      <option value="closure">تقفيل نهائي</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    {CUSTOM_ELEMENT_COLOR_PRESETS.map((clr) => (
                      <button
                        key={clr}
                        type="button"
                        aria-label={`لون ${clr}`}
                        onClick={() => setCustomElColor(clr)}
                        style={{ backgroundColor: clr }}
                        className={`w-6 h-6 rounded-full cursor-pointer border-2 transition-transform ${
                          customElColor === clr
                            ? 'border-slate-900 dark:border-white scale-110'
                            : 'border-transparent'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <IconActionButton
                      size="sm"
                      icon={<X className="w-3.5 h-3.5" />}
                      label="إلغاء"
                      variant="ghost"
                      onClick={() => setShowCustomElForm(false)}
                    />
                    <IconActionButton
                      size="sm"
                      icon={<Check className="w-3.5 h-3.5" />}
                      label="حفظ العنصر المخصص"
                      variant="save"
                      onClick={handleCreateCustomElement}
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                {allElementDefs.map((def) => (
                  <div
                    key={def.type}
                    className="flex items-center gap-1 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200/80 dark:border-[#26262b] hover:border-blue-500 min-w-0 pr-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTool({ kind: 'element', type: def.type });
                        setShowAddDrawer(false);
                      }}
                      className="flex-1 min-h-[42px] py-1.5 flex items-center gap-1.5 text-right cursor-pointer min-w-0"
                    >
                      <span
                        style={{ backgroundColor: def.color }}
                        className="w-3 h-3 rounded-full shrink-0"
                      />
                      <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                        {def.nameAr}
                      </span>
                    </button>
                    {def.isCustom && (
                      <button
                        type="button"
                        aria-label={`حذف ${def.nameAr}`}
                        title={`حذف ${def.nameAr}`}
                        onClick={() => handleDeleteCustomElement(def.type)}
                        className="p-1.5 text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Symbol Legend Modal */}
      {showLegend && (
        <div
          className="fixed inset-0 z-[155] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4 print:hidden"
          onClick={() => setShowLegend(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[80vh] bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 flex flex-col space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-2 border-b border-blue-100 dark:border-[#26262b]">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                دليل الرموز وألوان الأنابيب
              </h3>
              <IconActionButton
                icon={<X className="w-5 h-5" />}
                label="إغلاق الدليل"
                variant="ghost"
                onClick={() => setShowLegend(false)}
              />
            </div>
            <div className="flex-1 overflow-y-auto space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {PIPE_TYPE_DEFS.map((pt) => (
                  <div
                    key={pt.id}
                    className="flex items-center gap-2 p-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-100 dark:border-[#26262b]"
                  >
                    <span
                      className="w-6 shrink-0"
                      style={{
                        borderTopWidth: '3px',
                        borderTopStyle: pt.dashed ? 'dashed' : 'solid',
                        borderTopColor: pt.color,
                      }}
                    />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {pt.nameAr}
                    </span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {allElementDefs.map((def) => (
                  <div
                    key={def.type}
                    className="flex items-center gap-2.5 p-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-100 dark:border-[#26262b]"
                  >
                    <span
                      style={{ backgroundColor: def.color }}
                      className="w-6 h-6 rounded-full text-white text-[9px] font-mono-tech font-extrabold flex items-center justify-center shrink-0"
                    >
                      {def.shortCode}
                    </span>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {def.nameAr}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Unsaved Changes Exit Confirmation Modal (حفظ / حذف / بقاء) */}
      {showExitConfirm && (
        <div
          onClick={() => setShowExitConfirm(false)}
          className="fixed inset-0 z-[170] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 space-y-3 shadow-2xl text-right"
          >
            <div className="space-y-1">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                تغييرات غير محفوظة
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                لديك تعديلات غير محفوظة في مخطط السقف. ماذا تريد أن تفعل؟
              </p>
            </div>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={handleConfirmExitSave}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold cursor-pointer"
              >
                حفظ
              </button>
              <button
                type="button"
                onClick={handleConfirmExitDiscard}
                className="w-full py-2.5 rounded-xl bg-red-600/90 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
              >
                حذف
              </button>
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-[#0c0c0f] hover:bg-slate-200 dark:hover:bg-[#2a3340] text-slate-800 dark:text-slate-200 text-xs font-extrabold cursor-pointer"
              >
                بقاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
