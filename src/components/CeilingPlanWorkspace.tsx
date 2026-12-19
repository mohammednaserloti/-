import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  ImagePlus,
  Layers,
  Lightbulb,
  Maximize2,
  Move,
  Plus,
  RotateCcw,
  Route,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Star,
  Trash2,
  Undo2,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CEILING_ELEMENTS,
  computePolylineMeters,
  DEFAULT_CEILING_ROOMS,
  DEFAULT_PRE_POUR_CHECKLIST,
  findPowerSignalProximityCm,
} from '../data/ceilingCatalog';
import { jsPDF } from 'jspdf';
import { buildApiUrl } from '../utils/apiUrl';
import {
  downloadPdfBlob,
  shareOrDownloadPdf,
} from '../utils/exportHelpers';
import {
  CeilingElement,
  CeilingElementType,
  CeilingRoom,
  CeilingWall,
  CeilingWorkflowStage,
  PipePath,
  PrePourCheckItem,
} from '../types/ceiling';
import { ATTRIBUTION_TEXT, ProjectPointEntry } from '../types/points';
import {
  loadClientProfiles,
  loadSavedProjects,
  saveProjectToStore,
  SavedProjectMeta,
} from '../utils/projectStore';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { usePinchZoom } from '../utils/usePinchZoom';
import { Ceiling360Viewer } from './Ceiling360Viewer';

const CEILING_STORAGE_KEY = 'electrician_ceiling_plan_v1';
const PX_PER_METER = 56;

export interface BackgroundImageLayer {
  id: string;
  url: string;
  xM: number;
  yM: number;
  widthM: number;
  opacity: number;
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

  const [screenMode, setScreenMode] = useState<'saved_list' | 'editor'>(() =>
    externalSeed ? 'editor' : 'saved_list'
  );
  const [undoStack, setUndoStack] = useState<
    { rooms: CeilingRoom[]; walls: CeilingWall[]; elements: CeilingElement[]; pipes: PipePath[] }[]
  >([]);
  const pushUndo = () => {
    setUndoStack((prev) => [
      ...prev.slice(-14),
      {
        rooms: rooms.map((r) => ({ ...r })),
        walls: walls.map((w) => ({ ...w })),
        elements: elements.map((e) => ({ ...e })),
        pipes: pipes.map((p) => ({ ...p, points: p.points.map((pt) => ({ ...pt })) })),
      },
    ]);
  };
  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRooms(prev.rooms);
    setWalls(prev.walls);
    setElements(prev.elements);
    setPipes(prev.pipes);
    setSelectedElementId(null);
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
      setScreenMode('editor');
    }
  }, [externalSeed]);

  // Smooth Pan + 2-finger Pinch-Zoom on Blueprint
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const pinchHandlers = usePinchZoom(zoom, setZoom, 0.45, 2.5);

  // 360° Viewer Modal & Lighting feedback
  const [show360, setShow360] = useState(false);
  const [lightToast, setLightToast] = useState<string | null>(null);
  const showNotice = (msg: string) => {
    setLightToast(msg);
    window.setTimeout(() => {
      setLightToast((cur) => (cur === msg ? null : cur));
    }, 3000);
  };

  const [visibleTypes, setVisibleTypes] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = { pipe_power: true, pipe_signal: true };
    Object.keys(CEILING_ELEMENTS).forEach((k) => {
      map[k] = true;
    });
    return map;
  });

  const [activeTool, setActiveTool] = useState<
    | { kind: 'select' }
    | { kind: 'element'; type: CeilingElementType }
    | { kind: 'pipe'; pipeKind: 'power' | 'signal' }
  >({ kind: 'select' });

  const [pendingPipePoints, setPendingPipePoints] = useState<{ xM: number; yM: number }[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(rooms[0]?.id ?? null);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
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
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 20 && rect.height > 20) {
        setViewportSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const dragRef = useRef<
    | { kind: 'element'; id: string; startXM: number; startYM: number; origXM: number; origYM: number; moved?: boolean }
    | { kind: 'room'; id: string; startXM: number; startYM: number; origXM: number; origYM: number }
    | { kind: 'resize_room'; id: string; origXM: number; origYM: number }
    | { kind: 'bg'; id: string; startXM: number; startYM: number; origXM: number; origYM: number }
    | { kind: 'pipe_draw'; pipeKind: 'power' | 'signal' }
    | { kind: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
    | null
  >(null);

  useSubBackHandler(
    Boolean(transferModalItems) ||
      Boolean(addModalTab) ||
      showBgPopover ||
      show360 ||
      (showToolsDrawer && typeof window !== 'undefined' && window.innerWidth < 1024) ||
      (showSummaryDrawer && typeof window !== 'undefined' && window.innerWidth < 1280) ||
      screenMode === 'editor',
    () => {
      if (transferModalItems) {
        setTransferModalItems(null);
        return;
      }
      if (addModalTab) {
        setAddModalTab(null);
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
        setScreenMode('saved_list');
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
    onStateSnapshot?.(payload);
    try {
      localStorage.setItem(CEILING_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }, [rooms, walls, activeStage, elements, pipes, checklist, bgLayers, onStateSnapshot]);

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
    try {
      const res = await fetch(buildApiUrl('/api/ceiling-analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: activeBgLayer.url }),
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || 'unavailable');
      }
      const data = (await res.json()) as {
        rooms?: CeilingRoom[];
        elements?: CeilingElement[];
      };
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
      const msg =
        err instanceof Error && err.message && err.message !== 'unavailable'
          ? err.message
          : 'الذكاء الاصطناعي غير متوفر حالياً';
      showNotice(`${msg} — تم الإبقاء على الصورة للرسم اليدوي فوقها`);
    } finally {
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
      const kind = activeTool.pipeKind;
      const newPipe: PipePath = {
        id: `pipe_${Date.now()}`,
        kind,
        points: pendingPipePoints,
        labelAr: kind === 'power' ? 'مسار قدرة' : 'مسار إشارة',
      };
      setPipes((prev) => [...prev, newPipe]);
    }
    setPendingPipePoints([]);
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
    const pos = clientToMeters(e.clientX, e.clientY);

    if (activeTool.kind === 'element') {
      pushUndo();
      const def = CEILING_ELEMENTS[activeTool.type];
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
        },
      ]);
      setSelectedElementId(newId);
    } else if (activeTool.kind === 'pipe') {
      // Pipe drawing handled via smooth finger drag onPointerDown/Move/Up
      setSelectedElementId(null);
    } else {
      setSelectedElementId(null);
    }
  };

  const handleSvgDrop = (e: React.DragEvent<SVGSVGElement>) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('application/x-ceiling-el') as CeilingElementType;
    if (!type || !CEILING_ELEMENTS[type]) return;
    const pos = clientToMeters(e.clientX, e.clientY);
    const def = CEILING_ELEMENTS[type];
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
      },
    ]);
    setSelectedElementId(newId);
  };

  const inventory = useMemo(() => {
    const counts = Object.keys(CEILING_ELEMENTS).reduce((acc, k) => {
      acc[k as CeilingElementType] = 0;
      return acc;
    }, {} as Record<CeilingElementType, number>);
    let profileMeters = 0;

    for (const el of elements) {
      if (counts[el.type] !== undefined) {
        counts[el.type]++;
      }
      if (el.type === 'profile_led') {
        profileMeters += el.lengthM ?? 3;
      }
    }

    const powerPipes = pipes.filter((p) => p.kind === 'power');
    const signalPipes = pipes.filter((p) => p.kind === 'signal');
    const powerPipeMeters = Number(
      powerPipes.reduce((sum, p) => sum + computePolylineMeters(p.points), 0).toFixed(1)
    );
    const signalPipeMeters = Number(
      signalPipes.reduce((sum, p) => sum + computePolylineMeters(p.points), 0).toFixed(1)
    );

    const minSeparationCm = findPowerSignalProximityCm(powerPipes, signalPipes);

    return {
      counts,
      profileMeters: Number(profileMeters.toFixed(1)),
      powerPipeMeters,
      signalPipeMeters,
      minSeparationCm,
    };
  }, [elements, pipes]);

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

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, w, 64);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px Cairo, Tahoma, Arial';
      ctx.textAlign = 'right';
      ctx.fillText('مخطط السقف قبل الصب — الجرد الهندسي ومسارات الأنابيب', w - 28, 40);

      ctx.drawImage(img, 80, 80, 960, 640);
      ctx.strokeStyle = '#334155';
      ctx.strokeRect(80, 80, 960, 640);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 14px Cairo, Tahoma, Arial';
      ctx.fillText(
        `الجرد: جكشن إنارة (${inventory.counts.lighting_junction}) · مروحة (${inventory.counts.fan_junction}) · سبلت (${inventory.counts.ac_pipe}) · ستلايت (${inventory.counts.satellite_pipe}) · كاميرات (${inventory.counts.camera_pipe}) · أنابيب قدرة (${inventory.powerPipeMeters}م) · أنابيب إشارة (${inventory.signalPipeMeters}م)`,
        w - 30,
        758
      );

      ctx.fillStyle = '#020617';
      ctx.fillRect(0, h - 48, w, 48);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px Cairo, Tahoma, Arial';
      ctx.textAlign = 'center';
      ctx.fillText(ATTRIBUTION_TEXT, w / 2, h - 19);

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
          `مخطط السقف قبل الصب — ${ATTRIBUTION_TEXT}`
        );
      } else {
        downloadPdfBlob(pdf, fileName);
        showNotice('تم تنزيل مخطط السقف بصيغة PDF بنجاح');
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
    }
    setUndoStack([]);
    setSelectedElementId(null);
    onSelectSavedProject?.(proj);
    setScreenMode('editor');
  };

  if (screenMode === 'saved_list') {
    return (
      <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100 overflow-y-auto">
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
              className="flex items-center gap-1.5 px-4 h-11 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-extrabold shadow-md cursor-pointer shrink-0 active:scale-95 transition-transform"
            >
              <Plus className="w-5 h-5" />
              <span>جديد</span>
            </button>
          </div>

          {ceilingSavedList.length === 0 ? (
            <div className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-8 text-center space-y-3 shadow-sm">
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
              {ceilingSavedList.map((proj) => {
                const isFav = favoriteProjectIds.includes(proj.id);
                return (
                  <div
                    key={proj.id}
                    onClick={() => handleOpenSavedCeiling(proj)}
                    className="bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] hover:border-blue-500/80 rounded-2xl p-3.5 flex items-center justify-between gap-2 cursor-pointer shadow-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {proj.nameAr}
                        </span>
                        {isFav && <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {proj.customerName ? `${proj.customerName} · ` : ''}
                        {new Date(proj.updatedAt).toLocaleDateString('ar-IQ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavoriteProject?.(proj.id);
                        }}
                        className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-blue-50 dark:hover:bg-[#2a3340] cursor-pointer"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            isFav ? 'text-amber-400 fill-amber-400' : 'text-slate-400'
                          }`}
                        />
                      </button>
                      {onDeleteSavedProject && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSavedProject(proj);
                          }}
                          className="w-9 h-9 rounded-xl flex items-center justify-center text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#eef5ff] dark:bg-[#181c22] text-slate-900 dark:text-slate-100">
      {/* Compact Icon-Only Top Action Toolbar */}
      <div className="relative flex items-center justify-between gap-2 px-3 py-1.5 bg-white/95 dark:bg-[#222831] border-b border-blue-200/80 dark:border-[#303947] shrink-0 print:hidden">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScreenMode('saved_list')}
            title="رجوع إلى قائمة المخططات"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            title="تراجع خطوة"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowToolsDrawer((s) => !s)}
            title={showToolsDrawer ? 'إخفاء الأدوات والغرف' : 'إظهار الأدوات والغرف'}
            className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
              showToolsDrawer
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300'
            }`}
          >
            <Wrench className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setAddModalTab('room')}
            title="إضافة غرفة أو جدار"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          <label
            title={bgLayers.length > 0 ? 'إضافة صورة خارطة أخرى' : 'رفع صورة خارطة البيت'}
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-50 dark:hover:bg-[#2a323e] border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 cursor-pointer"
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
              <button
                type="button"
                onClick={() => setBgMoveMode((m) => !m)}
                title={bgMoveMode ? 'إيقاف تحريك الصورة' : 'تحريك الصورة باللمس'}
                className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                  bgMoveMode
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-200'
                }`}
              >
                <Move className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateActiveBgLayer({
                    widthM: Math.min(60, Number((activeBgLayer.widthM + 1.5).toFixed(1))),
                  })
                }
                title="تكبير صورة الخلفية"
                className="flex items-center justify-center w-8 h-8 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateActiveBgLayer({
                    widthM: Math.max(2, Number((activeBgLayer.widthM - 1.5).toFixed(1))),
                  })
                }
                title="تصغير صورة الخلفية"
                className="flex items-center justify-center w-8 h-8 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleDuplicateActiveBgLayer}
                title="نسخ صورة الخلفية"
                className="flex items-center justify-center w-8 h-8 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-blue-700 dark:text-blue-300 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleDeleteActiveBgLayer}
                title="حذف صورة الخلفية"
                className="flex items-center justify-center w-8 h-8 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleAnalyzeBgWithAi}
                disabled={isAiConverting}
                title="تحويل الصورة إلى مخطط بالذكاء الاصطناعي (أو الرسم اليدوي بدون إنترنت)"
                className="flex items-center justify-center w-8 h-8 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white cursor-pointer"
              >
                <Sparkles className={`w-4 h-4 ${isAiConverting ? 'animate-pulse' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => setShowBgPopover((p) => !p)}
                title="تعديل حجم وشفافية وموقع الصورة"
                className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                  showBgPopover
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleAutoDistributeLighting}
            title="حساب وتوزيع الإضاءة المناسبة تلقائياً حسب مساحة الغرفة"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-amber-500 hover:bg-amber-400 text-white cursor-pointer"
          >
            <Lightbulb className="w-4 h-4" />
          </button>

          {activeTool.kind === 'pipe' && (
            <div className="flex items-center gap-1.5 bg-blue-600 text-white px-2.5 py-1 rounded-xl text-xs font-bold">
              <span>({pendingPipePoints.length})</span>
              <button
                type="button"
                onClick={finishPipePath}
                className="px-2 py-0.5 rounded bg-white text-blue-700 font-extrabold cursor-pointer"
              >
                إنهاء
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShow360(true)}
            title="معاينة 360° للسقف"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
          >
            <Compass className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleTransferInventoryToCalculator}
            disabled={elements.length === 0 && pipes.length === 0}
            title="ترحيل الجرد لحاسبة النقاط"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleExportCeilingPng('download')}
            title="تنزيل المخطط PDF"
            aria-label="تنزيل المخطط PDF"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleExportCeilingPng('share')}
            title="مشاركة المخطط PDF"
            aria-label="مشاركة المخطط PDF"
            className="flex items-center justify-center w-8 h-8 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-blue-700 dark:text-blue-400 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowSummaryDrawer((s) => !s)}
            title={showSummaryDrawer ? 'إخفاء الجرد والفحص' : 'إظهار الجرد والفحص'}
            className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
              showSummaryDrawer
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <CheckSquare className="w-4 h-4" />
          </button>
        </div>

        {/* Floating Background Image Controls Popover */}
        {activeBgLayer && showBgPopover && (
          <div className="absolute top-12 right-3 z-50 w-76 rounded-2xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] shadow-2xl p-3.5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-slate-900 dark:text-white">
                التحكم بصورة الخلفية ({bgLayers.length})
              </span>
              <button
                type="button"
                onClick={() => setShowBgPopover(false)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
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
                        : 'bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    صورة {idx + 1}
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-300">
                <span>التكبير والتصغير (متر)</span>
                <span className="font-mono-tech text-blue-600 dark:text-blue-400">
                  {activeBgLayer.widthM} م
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateActiveBgLayer({
                      widthM: Math.max(2, Number((activeBgLayer.widthM - 1).toFixed(1))),
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-bold cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min={2}
                  max={60}
                  step={0.5}
                  value={activeBgLayer.widthM}
                  onChange={(e) => updateActiveBgLayer({ widthM: Number(e.target.value) })}
                  className="flex-1 accent-blue-600 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateActiveBgLayer({
                      widthM: Math.min(60, Number((activeBgLayer.widthM + 1).toFixed(1))),
                    })
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-bold cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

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

            <div className="grid grid-cols-2 gap-2 font-bold">
              <label className="text-slate-700 dark:text-slate-300">
                أفقي X (م)
                <input
                  type="number"
                  step={0.25}
                  value={activeBgLayer.xM}
                  onChange={(e) => updateActiveBgLayer({ xM: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-mono-tech"
                />
              </label>
              <label className="text-slate-700 dark:text-slate-300">
                عمودي Y (م)
                <input
                  type="number"
                  step={0.25}
                  value={activeBgLayer.yM}
                  onChange={(e) => updateActiveBgLayer({ yM: Number(e.target.value) })}
                  className="w-full mt-0.5 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-mono-tech"
                />
              </label>
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setBgMoveMode((m) => !m)}
                className={`flex-1 py-1.5 rounded-xl font-bold flex items-center justify-center gap-1 cursor-pointer ${
                  bgMoveMode
                    ? 'bg-blue-600 text-white'
                    : 'bg-[#f4f8ff] dark:bg-[#191f28] text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-[#303947]'
                }`}
              >
                <Move className="w-3.5 h-3.5" />
                <span>{bgMoveMode ? 'جاري التحريك' : 'تحريك'}</span>
              </button>
              <button
                type="button"
                onClick={handleDuplicateActiveBgLayer}
                title="نسخ الصورة"
                className="p-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-[#303947] cursor-pointer"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => updateActiveBgLayer({ xM: 0, yM: 0 })}
                title="تصفير الموقع"
                className="p-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-300 border border-blue-200 dark:border-[#303947] cursor-pointer"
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
        )}
      </div>

      {/* Main Split: Icon-Toggled Drawers + Maximized Canvas */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden print:block print:overflow-visible">
        {/* Right Column (RTL): Stage Switcher, Tools, Layers, Rooms & Walls */}
        {showToolsDrawer && (
          <aside className="fixed inset-0 top-12 lg:static lg:inset-auto z-40 lg:z-auto w-full lg:w-76 shrink-0 h-full bg-white dark:bg-[#222831] border-l border-blue-200/80 dark:border-[#303947] overflow-y-auto p-3.5 space-y-4 print:hidden">
            <div className="flex lg:hidden items-center justify-between pb-2 border-b border-blue-200/80 dark:border-[#303947]">
              <span className="text-xs font-extrabold text-blue-950 dark:text-blue-200">العناصر والغرف</span>
              <button
                type="button"
                onClick={() => setShowToolsDrawer(false)}
                className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold cursor-pointer"
              >
                إغلاق ✕
              </button>
            </div>
          {/* Distinct Color-Coded 3-Stage Workflow Stepper */}
          <div className="p-2.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] space-y-2">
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
                    : 'bg-white dark:bg-[#222831] text-slate-700 dark:text-slate-300 border border-blue-200/80 dark:border-[#303947]'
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
                    : 'bg-white dark:bg-[#222831] text-slate-700 dark:text-slate-300 border border-blue-200/80 dark:border-[#303947]'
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
                    : 'bg-white dark:bg-[#222831] text-slate-700 dark:text-slate-300 border border-blue-200/80 dark:border-[#303947]'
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
                className="w-full py-2 rounded-xl bg-white dark:bg-[#222831] hover:bg-blue-50 dark:hover:bg-[#2a323e] border border-blue-200 dark:border-[#303947] text-xs font-bold text-blue-700 dark:text-blue-300 cursor-pointer"
              >
                {activeStage === 'ceiling'
                  ? 'أكملت نشر السقف؟ انتقل للتشطيب ←'
                  : 'أكملت التشطيب؟ انتقل للتقفيل النهائي ←'}
              </button>
            )}
          </div>

          {/* Mode Select + Pipe Tools */}
          <div className="p-2.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] space-y-2">
            <button
              type="button"
              onClick={() => {
                setActiveTool({ kind: 'select' });
                setPendingPipePoints([]);
              }}
              className={`w-full py-2 px-3 rounded-xl text-xs sm:text-sm font-bold border cursor-pointer ${
                activeTool.kind === 'select'
                  ? 'bg-blue-600 text-white border-blue-500 shadow-xs'
                  : 'bg-white dark:bg-[#222831] text-slate-800 dark:text-slate-200 border-blue-200/80 dark:border-[#303947]'
              }`}
            >
              وضع التحريك والتحديد (السهم)
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPendingPipePoints([]);
                  setActiveTool({ kind: 'pipe', pipeKind: 'power' });
                  if (window.innerWidth < 1024) setShowToolsDrawer(false);
                }}
                className={`flex items-center justify-center gap-1 py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                  activeTool.kind === 'pipe' && activeTool.pipeKind === 'power'
                    ? 'bg-red-600 text-white border-red-500'
                    : 'bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-200 border-red-300 dark:border-red-800'
                }`}
              >
                <Route className="w-3.5 h-3.5" />
                <span>أنبوب قدرة</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingPipePoints([]);
                  setActiveTool({ kind: 'pipe', pipeKind: 'signal' });
                  if (window.innerWidth < 1024) setShowToolsDrawer(false);
                }}
                className={`flex items-center justify-center gap-1 py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                  activeTool.kind === 'pipe' && activeTool.pipeKind === 'signal'
                    ? 'bg-purple-700 text-white border-purple-600'
                    : 'bg-purple-50 dark:bg-purple-950/50 text-purple-800 dark:text-purple-200 border-purple-300 dark:border-purple-800'
                }`}
              >
                <Route className="w-3.5 h-3.5" />
                <span>أنبوب إشارة</span>
              </button>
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
              {Object.values(CEILING_ELEMENTS)
                .filter((def) => def.stage === activeStage)
                .map((def) => {
                  const isSelected =
                    activeTool.kind === 'element' && activeTool.type === def.type;
                  const isVisible = visibleTypes[def.type];

                  return (
                    <div
                      key={def.type}
                      className={`flex items-center gap-1.5 rounded-xl border p-2 ${
                        isSelected
                          ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 ring-1 ring-blue-400/50'
                          : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200/80 dark:border-[#303947]'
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
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-blue-100 dark:hover:bg-[#2a323e] cursor-pointer"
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
          <section className="pt-3 border-t border-blue-200/80 dark:border-[#303947] space-y-2.5">
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setAddModalTab('room')}
                className="py-2 px-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-50 dark:hover:bg-[#2a323e] border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة غرفة</span>
              </button>
              <button
                type="button"
                onClick={() => setAddModalTab('wall')}
                className="py-2 px-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-50 dark:hover:bg-[#2a323e] border border-blue-200 dark:border-[#303947] text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة جدار</span>
              </button>
            </div>

            {/* Live Selected Room Custom Size Editor */}
            {selectedRoom && (
              <div className="p-3 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] space-y-2.5">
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
                  className="w-full px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] text-slate-900 dark:text-slate-100 text-xs sm:text-sm font-bold"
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
                      className="w-full mt-0.5 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] text-slate-900 dark:text-slate-100 font-mono-tech"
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
                      className="w-full mt-0.5 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] text-slate-900 dark:text-slate-100 font-mono-tech"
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
                      className="w-full mt-0.5 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] text-slate-900 dark:text-slate-100 font-mono-tech"
                    />
                  </label>
                </div>

                <div className="pt-2 border-t border-blue-200/80 dark:border-[#303947] space-y-2">
                  <div className="text-xs font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>توزيع إنارة متناسق</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1 bg-white dark:bg-[#222831] p-1 rounded-xl border border-blue-200 dark:border-[#303947]">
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
              <div className="space-y-1.5 pt-2 border-t border-blue-200/80 dark:border-[#303947]">
                <div className="text-xs font-extrabold text-blue-700 dark:text-blue-300">الجدران المضافة ({walls.length})</div>
                {walls.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between text-xs bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] px-2.5 py-1.5 rounded-lg"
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
              pinchHandlers.onTouchStart(e);
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length === 2) {
              pinchHandlers.onTouchMove(e);
            }
          }}
          onTouchEnd={pinchHandlers.onTouchEnd}
          className="relative flex flex-1 flex-col w-full h-full min-h-0 bg-[#0f172a] p-0 overflow-hidden items-center justify-center print:block print:p-2 print:bg-white"
        >
          {lightToast && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-xl bg-amber-600 text-white text-xs font-extrabold shadow-lg flex items-center gap-1.5">
              <Lightbulb className="w-4 h-4" />
              <span>{lightToast}</span>
            </div>
          )}

          {inventory.minSeparationCm !== null && inventory.minSeparationCm < 30 && (
            <div className="absolute top-3 right-3 left-3 sm:left-auto sm:max-w-md z-20 p-2.5 rounded-xl bg-amber-100/95 dark:bg-amber-950/90 border border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-100 flex items-center gap-2 text-xs font-bold shadow-md">
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                فصل مسارات الإشارة ({inventory.minSeparationCm} سم &lt; 30 سم)
              </span>
            </div>
          )}

          {/* Compact Floating Zoom Controls */}
          <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#303947] rounded-xl p-1 shadow-md backdrop-blur-sm print:hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.15).toFixed(2))))}
              className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2a323e] text-slate-800 dark:text-slate-200 cursor-pointer"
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
              className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2a323e] text-slate-800 dark:text-slate-200 cursor-pointer"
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
            className="w-full h-full flex-1 bg-[#0f172a] overflow-hidden"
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
              preserveAspectRatio="none"
              onClick={handleCanvasClick}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleSvgDrop}
              onPointerDown={(e) => {
                if (activeTool.kind === 'pipe') {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setSelectedElementId(null);
                  const pos = clientToMeters(e.clientX, e.clientY);
                  setPendingPipePoints([pos]);
                  dragRef.current = { kind: 'pipe_draw', pipeKind: activeTool.pipeKind };
                  return;
                }
                if (activeTool.kind === 'select') {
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
                  const pos = clientToMeters(e.clientX, e.clientY);
                  setPendingPipePoints((prev) => {
                    const last = prev[prev.length - 1];
                    if (!last || Math.hypot(pos.xM - last.xM, pos.yM - last.yM) >= 0.2) {
                      return [...prev, pos];
                    }
                    return prev;
                  });
                  return;
                }
                if (drag.kind === 'pan') {
                  setPan({
                    x: drag.origPanX + (e.clientX - drag.startClientX),
                    y: drag.origPanY + (e.clientY - drag.startClientY),
                  });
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
                if (drag.kind === 'resize_room') {
                  setRooms((prev) =>
                    prev.map((rm) =>
                      rm.id === drag.id
                        ? {
                            ...rm,
                            widthM: Math.max(1, Number((pos.xM - drag.origXM).toFixed(2))),
                            lengthM: Math.max(1, Number((pos.yM - drag.origYM).toFixed(2))),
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
                    drag.moved = true;
                  }
                  setElements((prev) =>
                    prev.map((el) =>
                      el.id === drag.id
                        ? {
                            ...el,
                            xM: Number((drag.origXM + dx).toFixed(2)),
                            yM: Number((drag.origYM + dy).toFixed(2)),
                          }
                        : el
                    )
                  );
                } else {
                  setRooms((prev) =>
                    prev.map((rm) =>
                      rm.id === drag.id
                        ? {
                            ...rm,
                            xM: Number((drag.origXM + dx).toFixed(2)),
                            yM: Number((drag.origYM + dy).toFixed(2)),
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
                const drag = dragRef.current;
                if (drag?.kind === 'pipe_draw') {
                  setPendingPipePoints((pts) => {
                    if (pts.length >= 2) {
                      pushUndo();
                      const newPipe: PipePath = {
                        id: `pipe_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                        kind: drag.pipeKind,
                        points: pts,
                        labelAr: drag.pipeKind === 'power' ? 'مسار قدرة' : 'مسار إشارة',
                      };
                      setPipes((prev) => [...prev, newPipe]);
                    }
                    return [];
                  });
                }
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
                  id="meterGridDark"
                  width={PX_PER_METER}
                  height={PX_PER_METER}
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d={`M ${PX_PER_METER} 0 L 0 0 0 ${PX_PER_METER}`}
                    fill="none"
                    stroke="#1e293b"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect x={vbX - 3000} y={vbY - 3000} width={vbW + 6000} height={vbH + 6000} fill="#0f172a" />
              <rect x={vbX - 3000} y={vbY - 3000} width={vbW + 6000} height={vbH + 6000} fill="url(#meterGridDark)" />

              {bgLayers.map((bg) => (
                <image
                  key={bg.id}
                  href={bg.url}
                  x={bg.xM * PX_PER_METER}
                  y={bg.yM * PX_PER_METER}
                  width={bg.widthM * PX_PER_METER}
                  height={bg.widthM * PX_PER_METER * 0.72}
                  opacity={bg.opacity}
                  preserveAspectRatio="xMinYMin meet"
                  onClick={(e) => {
                    if (!bgMoveMode) return;
                    e.stopPropagation();
                    setSelectedBgId(bg.id);
                  }}
                  onPointerDown={(e) => {
                    if (!bgMoveMode) return;
                    e.stopPropagation();
                    setSelectedBgId(bg.id);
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
                  className={bgMoveMode ? 'cursor-move' : 'pointer-events-none'}
                />
              ))}

              {/* Scale Bar (1m) */}
              <g transform={`translate(20, ${svgWorld.hPx - 28})`}>
                <line x1="0" y1="0" x2={PX_PER_METER} y2="0" stroke="#94a3b8" strokeWidth="2.5" />
                <line x1="0" y1="-5" x2="0" y2="5" stroke="#94a3b8" strokeWidth="2" />
                <line x1={PX_PER_METER} y1="-5" x2={PX_PER_METER} y2="5" stroke="#94a3b8" strokeWidth="2" />
                <text x={PX_PER_METER / 2} y="-7" textAnchor="middle" className="fill-slate-300 text-[10px] font-bold">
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
                    onPointerDown={(e) => {
                      if (activeTool.kind !== 'select') return;
                      e.stopPropagation();
                      setSelectedRoomId(rm.id);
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
                      fill={isSel ? 'rgba(56, 189, 248, 0.08)' : 'rgba(30, 41, 59, 0.5)'}
                      stroke={isSel ? '#38bdf8' : '#64748b'}
                      strokeWidth={isSel ? 2.5 : 1.8}
                    />
                    <text
                      x={x + w / 2}
                      y={y + 18}
                      textAnchor="middle"
                      className="fill-slate-100 text-[12px] font-extrabold pointer-events-none"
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

              {/* Custom Interior Partition Walls */}
              {walls.map((w) => {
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
                  <g key={w.id}>
                    <line
                      x1={wx1}
                      y1={wy1}
                      x2={wx2}
                      y2={wy2}
                      stroke="#f59e0b"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                    <text
                      x={(wx1 + wx2) / 2}
                      y={(wy1 + wy2) / 2 - 7}
                      textAnchor="middle"
                      className="fill-amber-300 text-[10px] font-bold pointer-events-none"
                    >
                      {w.nameAr} ({w.lengthM}م)
                    </text>
                  </g>
                );
              })}

              {/* Pipe Paths */}
              {pipes.map((pipe) => {
                if (pipe.kind === 'power' && !visibleTypes.pipe_power) return null;
                if (pipe.kind === 'signal' && !visibleTypes.pipe_signal) return null;
                const ptsStr = pipe.points
                  .map((p) => `${p.xM * PX_PER_METER},${p.yM * PX_PER_METER}`)
                  .join(' ');
                const lenM = computePolylineMeters(pipe.points);
                const mid = pipe.points[Math.floor(pipe.points.length / 2)];

                return (
                  <g key={pipe.id}>
                    <polyline
                      points={ptsStr}
                      fill="none"
                      stroke={pipe.kind === 'power' ? '#ef4444' : '#a855f7'}
                      strokeWidth="3.2"
                      strokeDasharray={pipe.kind === 'signal' ? '8 5' : undefined}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {mid && (
                      <text
                        x={mid.xM * PX_PER_METER}
                        y={mid.yM * PX_PER_METER - 6}
                        textAnchor="middle"
                        className={`text-[10px] font-bold ${
                          pipe.kind === 'power' ? 'fill-red-400' : 'fill-purple-400'
                        }`}
                      >
                        {lenM}م
                      </text>
                    )}
                  </g>
                );
              })}

              {pendingPipePoints.length > 0 && activeTool.kind === 'pipe' && (
                <polyline
                  points={pendingPipePoints
                    .map((p) => `${p.xM * PX_PER_METER},${p.yM * PX_PER_METER}`)
                    .join(' ')}
                  fill="none"
                  stroke={activeTool.pipeKind === 'power' ? '#ef4444' : '#a855f7'}
                  strokeWidth="3"
                  strokeDasharray="4 4"
                />
              )}

              {/* Placed Ceiling / Wall Finishing / Closure Elements */}
              {elements.map((el) => {
                if (!visibleTypes[el.type]) return null;
                const def = CEILING_ELEMENTS[el.type];
                const cx = el.xM * PX_PER_METER;
                const cy = el.yM * PX_PER_METER;
                const isSel = selectedElementId === el.id;
                const isWallSquare = def.stage === 'finishing';

                return (
                  <g
                    key={el.id}
                    transform={`translate(${cx}, ${cy})`}
                    onClick={(e) => {
                      if (activeTool.kind === 'pipe') return;
                      e.stopPropagation();
                      setSelectedElementId((cur) => (cur === el.id ? null : el.id));
                    }}
                    onPointerDown={(e) => {
                      if (activeTool.kind === 'pipe') {
                        // Let pipe finger-drag start right on top of lamps/elements!
                        return;
                      }
                      e.stopPropagation();
                      setSelectedElementId(el.id);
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
                    className={activeTool.kind === 'pipe' ? 'cursor-crosshair' : 'cursor-move'}
                  >
                    {isSel && (
                      <circle r="20" fill="none" stroke="#38bdf8" strokeWidth="2.5" />
                    )}
                    {isWallSquare ? (
                      <rect
                        x="-13"
                        y="-13"
                        width="26"
                        height="26"
                        rx="5"
                        fill={def.color}
                        stroke="#0f172a"
                        strokeWidth="2"
                      />
                    ) : (
                      <circle r="14" fill={def.color} stroke="#0f172a" strokeWidth="2" />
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
                      className="fill-slate-200 text-[9px] font-bold pointer-events-none"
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

          {/* Floating Selected Element Quick Move / Duplicate / Delete Bar */}
          {selectedElementId && (() => {
            const selEl = elements.find((x) => x.id === selectedElementId);
            if (!selEl) return null;
            const selDef = CEILING_ELEMENTS[selEl.type];
            return (
              <div className="absolute bottom-4 right-3 z-25 bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#303947] rounded-2xl p-2.5 shadow-xl backdrop-blur-sm space-y-2 max-w-[250px] print:hidden">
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
                      className="p-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 cursor-pointer"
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
                    className="py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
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
                    className="py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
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
                    className="py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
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
                    className="py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] hover:bg-blue-600 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })()}
        </main>

        {/* Left Column (RTL): Auto Inventory, Selected Item, & Pre-Pour Checklist */}
        {showSummaryDrawer && (
          <aside className="fixed inset-0 top-12 lg:static lg:inset-auto z-40 lg:z-auto w-full lg:w-80 shrink-0 h-full bg-white dark:bg-[#222831] border-r border-blue-200/80 dark:border-[#303947] overflow-y-auto p-4 space-y-5 print:block print:w-full print:border-0 print:bg-white print:text-slate-900">
            <div className="flex lg:hidden items-center justify-between pb-2 border-b border-blue-200/80 dark:border-[#303947] print:hidden">
              <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">الجرد وقائمة الفحص</span>
              <button
                type="button"
                onClick={() => setShowSummaryDrawer(false)}
                className="px-2.5 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold cursor-pointer"
              >
                إغلاق ✕
              </button>
            </div>
          {selectedElementId && (
            <div className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-300 dark:border-blue-500/50 space-y-2.5 print:hidden">
              {(() => {
                const el = elements.find((x) => x.id === selectedElementId);
                if (!el) return null;
                const def = CEILING_ELEMENTS[el.type];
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
                          className="w-full mt-1 px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] text-slate-900 dark:text-slate-100 font-mono-tech"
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
                          className="w-full mt-1 px-2.5 py-1.5 rounded-xl border border-blue-200 dark:border-[#303947] bg-white dark:bg-[#222831] text-slate-900 dark:text-slate-100 font-mono-tech"
                        />
                      </label>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* Auto Inventory */}
          <section className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] space-y-2.5">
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

            <div className="space-y-1.5 text-xs sm:text-sm bg-white dark:bg-[#222831] border border-blue-200/80 dark:border-[#303947] rounded-xl p-3 print:bg-slate-50 print:border-slate-300">
              {Object.values(CEILING_ELEMENTS).map((def) => (
                <div key={def.type} className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 print:text-slate-700">
                    <span
                      style={{ backgroundColor: def.color }}
                      className="w-2.5 h-2.5 rounded-full inline-block"
                    />
                    {def.nameAr}
                  </span>
                  <span className="font-mono-tech font-extrabold text-slate-900 dark:text-slate-100 print:text-slate-900">
                    {def.type === 'profile_led'
                      ? `${inventory.counts[def.type]} (${inventory.profileMeters}م)`
                      : inventory.counts[def.type]}
                  </span>
                </div>
              ))}
              <div className="pt-2 border-t border-blue-100 dark:border-[#303947] flex justify-between font-bold text-red-600 dark:text-red-400">
                <span>أمتار أنابيب القدرة:</span>
                <span className="font-mono-tech">{inventory.powerPipeMeters} م</span>
              </div>
              <div className="flex justify-between font-bold text-blue-700 dark:text-blue-400">
                <span>أمتار أنابيب الإشارة:</span>
                <span className="font-mono-tech">{inventory.signalPipeMeters} م</span>
              </div>
            </div>
          </section>

          {/* Pre-Pour Checklist */}
          <section className="p-3.5 rounded-2xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947] space-y-2.5">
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
                      : 'bg-white dark:bg-[#222831] border-blue-200/80 dark:border-[#303947] text-slate-700 dark:text-slate-300'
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
            {ATTRIBUTION_TEXT}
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
            className="w-full max-w-md bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">إضافة إلى مخطط السقف</h3>
              <button
                type="button"
                onClick={() => setAddModalTab(null)}
                className="p-1.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-[#f4f8ff] dark:bg-[#191f28] p-1 rounded-xl border border-blue-200/80 dark:border-[#303947] text-xs sm:text-sm font-bold">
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
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white text-sm font-bold"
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
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech"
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
                      className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech"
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
                    className="w-full mt-1 px-3 py-2 rounded-xl border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white text-sm font-bold"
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
                      className="w-full mt-0.5 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech"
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
                      className="w-full mt-0.5 px-2 py-1 rounded-lg border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-slate-900 dark:text-white font-mono-tech"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs sm:text-sm">
                  <button
                    type="button"
                    onClick={() => setNewWallOri('horizontal')}
                    className={`py-2 rounded-xl font-bold cursor-pointer ${
                      newWallOri === 'horizontal' ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    أفقي
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewWallOri('vertical')}
                    className={`py-2 rounded-xl font-bold cursor-pointer ${
                      newWallOri === 'vertical' ? 'bg-blue-600 text-white' : 'bg-[#f4f8ff] dark:bg-[#191f28] text-slate-700 dark:text-slate-300'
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
            className="w-full max-w-md max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] shadow-2xl overflow-hidden text-right"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-blue-100 dark:border-[#303947]">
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
                  className="w-full px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-bold"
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
                  className="w-full px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] font-bold"
                />
                {savedClientNames.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {savedClientNames.map((cn) => (
                      <button
                        key={cn}
                        type="button"
                        onClick={() => setTransferCustomerName(cn)}
                        className={`px-2.5 py-1 rounded-lg border font-bold cursor-pointer ${
                          transferCustomerName === cn
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-[#f4f8ff] dark:bg-[#191f28] border-blue-200 dark:border-[#303947] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {cn}
                      </button>
                    ))}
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
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200/80 dark:border-[#303947]"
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
                        className="w-14 px-1.5 py-1 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-center font-mono-tech font-bold"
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
                        className="w-14 px-1.5 py-1 rounded-lg bg-white dark:bg-[#222831] border border-blue-200 dark:border-[#303947] text-center font-mono-tech font-bold text-blue-600 dark:text-blue-400"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3 border-t border-blue-100 dark:border-[#303947] flex gap-2">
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
                className="px-4 py-2.5 rounded-xl bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
