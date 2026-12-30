import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Cable,
  Check,
  Copy,
  DoorClosed,
  DoorOpen,
  Download,
  FileJson,
  Image as ImageIcon,
  Info,
  Layers,
  Lock,
  Maximize2,
  Minus,
  PackageCheck,
  Play,
  Plus,
  Power,
  Redo2,
  Rotate3d,
  RotateCcw,
  Save,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Undo2,
  Unlock,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  ATS_CATEGORIES,
  ATS_CATALOG,
  ATS_PANEL_SIZE_PRESETS,
  ATS_ROLE_COLORS,
  ATS_WIRE_SIZES,
  createAtsNode,
  getNodeTerminals,
  resolveWireRole,
} from '../data/atsCatalog';
import {
  ATS_TEMPLATES,
  DEFAULT_ATS_CONFIG,
  buildSmartAutoWires,
  migratePanelToAtsPayload,
} from '../data/atsPresets';
import { getElementFullInfo, type ElementFullInfo } from '../data/elementNames';
import { InlineCalcInput } from './InlineCalcInput';
import {
  advanceAtsStateMachine,
  runAtsSimulation,
  type AtsStateMachine,
} from '../engine/atsSimulator';
import type {
  AtsCameraView,
  AtsCategoryId,
  AtsElementType,
  AtsFaultInjectionType,
  AtsNode,
  AtsSavedPayload,
  AtsSimConfig,
  AtsWire,
  AtsWireMm2,
  AtsWireRouteMode,
} from '../types/ats';
import type { PanelSavedPayload } from '../types/panel';
import type { InventoryProjectLine, InventoryProjectList } from '../types/inventory';
import { useSubBackHandler } from '../utils/subBackRegistry';
import {
  shareOrDownloadDataUrl,
  emitExportFeedback,
} from '../utils/exportHelpers';
import { AtsDeviceArtwork } from './AtsDeviceArtwork';
import { AtsPart360Modal } from './AtsPart360Modal';
import { AtsScene3D, type AtsScene3DHandle } from './AtsScene3D';
import {
  ElementDetailsModal,
  LongPressTooltip,
  useLongPressInfo,
  type ActiveTooltipState,
} from './LongPressTooltip';

const ATS_STORAGE_KEY = 'electrician_ats_studio_v1';
const INVENTORY_PROJECTS_KEY = 'electrician_inventory_projects_v1';

const WIRE_COLOR_SWATCHES = [
  '#dc2626',
  '#eab308',
  '#0284c7',
  '#16a34a',
  '#f97316',
  '#78350f',
  '#a855f7',
  '#1e293b',
  '#cbd5e1',
];

function nodesOverlap2D(
  typeA: AtsElementType,
  ax: number,
  ay: number,
  typeB: AtsElementType,
  bx: number,
  by: number,
  pad = 0.03
): boolean {
  if (typeA === 'din_rail' || typeB === 'din_rail') return false;
  const defA = ATS_CATALOG[typeA];
  const defB = ATS_CATALOG[typeB];
  if (!defA || !defB) return false;
  const mountA = defA.mountZone === 'door' ? 'door' : 'plate';
  const mountB = defB.mountZone === 'door' ? 'door' : 'plate';
  if (mountA !== mountB) return false;
  return (
    Math.abs(ax - bx) < (defA.width + defB.width) / 2 + pad &&
    Math.abs(ay - by) < (defA.height + defB.height) / 2 + pad
  );
}

function resolveNonOverlappingPos(
  type: AtsElementType,
  desiredX: number,
  desiredY: number,
  existingNodes: AtsNode[],
  panelWidthCm: number,
  panelHeightCm: number,
  ignoreId?: string
): { x: number; y: number } {
  const halfW = Math.max(0.8, (panelWidthCm * 0.055) / 2 - 0.34);
  const halfH = Math.max(0.9, (panelHeightCm * 0.055) / 2 - 0.34);
  const clamp = (x: number, y: number) => ({
    x: Math.round(Math.max(-halfW, Math.min(halfW, x)) * 20) / 20,
    y: Math.round(Math.max(-halfH, Math.min(halfH, y)) * 20) / 20,
  });

  const start = clamp(desiredX, desiredY);
  if (type === 'din_rail') return start;

  const hitsAny = (x: number, y: number) =>
    existingNodes.some((n) => n.id !== ignoreId && nodesOverlap2D(type, x, y, n.type, n.x, n.y));

  if (!hitsAny(start.x, start.y)) return start;

  for (let ring = 1; ring <= 14; ring++) {
    const step = ring * 0.24;
    for (let dx = -step; dx <= step; dx += 0.24) {
      for (const dy of [-step, step]) {
        const cand = clamp(start.x + dx, start.y + dy);
        if (!hitsAny(cand.x, cand.y)) return cand;
      }
    }
    for (let dy = -step + 0.24; dy < step; dy += 0.24) {
      for (const dx of [-step, step]) {
        const cand = clamp(start.x + dx, start.y + dy);
        if (!hitsAny(cand.x, cand.y)) return cand;
      }
    }
  }
  return start;
}

interface AtsWorkspaceProps {
  externalSeed?: AtsSavedPayload | PanelSavedPayload | null;
  customerNames?: string[];
  isDarkTheme?: boolean;
  onBackHome: () => void;
  onStateSnapshot?: (snap: AtsSavedPayload) => void;
  onOpenInventory?: () => void;
}

function sanitizeAtsPayload(payload: AtsSavedPayload): AtsSavedPayload {
  const validNodes = payload.nodes.filter((n) => Boolean(ATS_CATALOG[n.type]));
  const validIds = new Set(validNodes.map((n) => n.id));
  const validWires = payload.wires.filter((w) => validIds.has(w.fromNodeId) && validIds.has(w.toNodeId));
  return { ...payload, nodes: validNodes, wires: validWires };
}

function isAtsPayload(val: unknown): val is AtsSavedPayload {
  return Boolean(
    val &&
      typeof val === 'object' &&
      (val as AtsSavedPayload).version === 2 &&
      Array.isArray((val as AtsSavedPayload).nodes)
  );
}

function isLegacyPanelPayload(val: unknown): val is PanelSavedPayload {
  return Boolean(
    val &&
      typeof val === 'object' &&
      Array.isArray((val as PanelSavedPayload).modules) &&
      typeof (val as PanelSavedPayload).totalSlots === 'number'
  );
}

function loadInitialPayload(seed?: AtsSavedPayload | PanelSavedPayload | null): AtsSavedPayload {
  if (isAtsPayload(seed)) return sanitizeAtsPayload(JSON.parse(JSON.stringify(seed)) as AtsSavedPayload);
  if (isLegacyPanelPayload(seed)) return sanitizeAtsPayload(migratePanelToAtsPayload(seed));

  try {
    const raw = localStorage.getItem(ATS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isAtsPayload(parsed)) return sanitizeAtsPayload(parsed);
    }
  } catch {
    // ignore
  }

  // Auto-migrate legacy active panel board if present (read-only: never delete old key!)
  try {
    const legacyRaw = localStorage.getItem('electrician_panel_board_v1');
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (isLegacyPanelPayload(legacy) && legacy.modules.length > 0) {
        return sanitizeAtsPayload(migratePanelToAtsPayload(legacy));
      }
    }
  } catch {
    // ignore
  }

  return sanitizeAtsPayload(JSON.parse(JSON.stringify(ATS_TEMPLATES[0].payload)) as AtsSavedPayload);
}

export const AtsWorkspace: React.FC<AtsWorkspaceProps> = ({
  externalSeed,
  isDarkTheme = true,
  onBackHome,
  onStateSnapshot,
  onOpenInventory,
}) => {
  const initial = useMemo(() => loadInitialPayload(externalSeed), [externalSeed]);

  const sceneRef = useRef<AtsScene3DHandle>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const [titleAr, setTitleAr] = useState(initial.titleAr);
  const [customerName, setCustomerName] = useState(initial.customerName ?? '');
  const [panelWidthCm, setPanelWidthCm] = useState(initial.panelWidthCm ?? 60);
  const [panelHeightCm, setPanelHeightCm] = useState(initial.panelHeightCm ?? 70);
  const [showDinRails, setShowDinRails] = useState(initial.showDinRails ?? false);
  const [showWiringDucts, setShowWiringDucts] = useState(initial.showWiringDucts ?? false);
  const [nodes, setNodes] = useState<AtsNode[]>(initial.nodes);
  const [wires, setWires] = useState<AtsWire[]>(initial.wires);
  const [config, setConfig] = useState<AtsSimConfig>({ ...DEFAULT_ATS_CONFIG, ...initial.config });
  const [quizMeta, setQuizMeta] = useState(initial.quizMeta);

  const [historyPast, setHistoryPast] = useState<{ nodes: AtsNode[]; wires: AtsWire[] }[]>([]);
  const [historyFuture, setHistoryFuture] = useState<{ nodes: AtsNode[]; wires: AtsWire[] }[]>([]);

  const [cameraView] = useState<AtsCameraView>('orbit360');
  const [isRunning, setIsRunning] = useState(false);
  const [smState, setSmState] = useState<AtsStateMachine>({
    stage: 'idle',
    stageElapsedSec: 0,
    stageDurationSec: 0,
    atsPosition: 'OFF',
  });

  const [pendingWireFrom, setPendingWireFrom] = useState<{ nodeId: string; terminalId: string } | null>(null);
  const wireMode = Boolean(pendingWireFrom);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [selectedNodeScreenPos, setSelectedNodeScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [selectedWireScreenPos, setSelectedWireScreenPos] = useState<{ x: number; y: number } | null>(null);

  const [showLibrary, setShowLibrary] = useState(false);
  const [libCategory, setLibCategory] = useState<'all' | AtsCategoryId>('all');
  const libScrollRef = useRef<HTMLDivElement | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [showShareMenu, setShowShareMenu] = useState(false);
  const [showFaultMenu, setShowFaultMenu] = useState(false);
  const prevFaultRef = useRef<AtsFaultInjectionType>(initial.config?.injectedFault ?? 'none');
  const removedFaultWiresRef = useRef<AtsWire[]>([]);
  const origLoadWattsRef = useRef<Record<string, number>>({});
  const [showBomModal, setShowBomModal] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showSizeModal, setShowSizeModal] = useState(false);
  const [showNodeSettings, setShowNodeSettings] = useState(false);
  const [showClearWiresConfirm, setShowClearWiresConfirm] = useState(false);
  const [doorOpen, setDoorOpen] = useState(true);
  const [orbitLocked, setOrbitLocked] = useState(false);
  const [inspect360Type, setInspect360Type] = useState<AtsElementType | null>(null);
  const [showGhostCompare, setShowGhostCompare] = useState(false);
  const [showCompareBanner, setShowCompareBanner] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [tooltip, setTooltip] = useState<ActiveTooltipState | null>(null);
  const [detailsInfo, setDetailsInfo] = useState<ElementFullInfo | null>(null);

  const pushHistory = useCallback(() => {
    const snap = {
      nodes: JSON.parse(JSON.stringify(nodes)) as AtsNode[],
      wires: JSON.parse(JSON.stringify(wires)) as AtsWire[],
    };
    setHistoryPast((prev) => [...prev.slice(-29), snap]);
    setHistoryFuture([]);
  }, [nodes, wires]);

  const handleUndo = useCallback(() => {
    if (historyPast.length === 0) return;
    const prevSnap = historyPast[historyPast.length - 1];
    const currentSnap = {
      nodes: JSON.parse(JSON.stringify(nodes)) as AtsNode[],
      wires: JSON.parse(JSON.stringify(wires)) as AtsWire[],
    };
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [currentSnap, ...f.slice(0, 29)]);
    setNodes(prevSnap.nodes);
    setWires(prevSnap.wires);
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setPendingWireFrom(null);
  }, [historyPast, nodes, wires]);

  const handleRedo = useCallback(() => {
    if (historyFuture.length === 0) return;
    const nextSnap = historyFuture[0];
    const currentSnap = {
      nodes: JSON.parse(JSON.stringify(nodes)) as AtsNode[],
      wires: JSON.parse(JSON.stringify(wires)) as AtsWire[],
    };
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p.slice(-29), currentSnap]);
    setNodes(nextSnap.nodes);
    setWires(nextSnap.wires);
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setPendingWireFrom(null);
  }, [historyFuture, nodes, wires]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 2400);
  }, []);

  useEffect(() => {
    if (!selectedNodeId) setShowNodeSettings(false);
  }, [selectedNodeId]);

  useEffect(() => {
    if (!showGhostCompare) {
      setShowCompareBanner(false);
      return;
    }
    setShowCompareBanner(true);
    const t = window.setTimeout(() => {
      setShowCompareBanner(false);
    }, 3500);
    return () => window.clearTimeout(t);
  }, [showGhostCompare]);

  // Re-sync when an external project/template/legacy panel is opened
  useEffect(() => {
    if (!externalSeed) return;
    const next = loadInitialPayload(externalSeed);
    setTitleAr(next.titleAr);
    setCustomerName(next.customerName ?? '');
    setPanelWidthCm(next.panelWidthCm ?? 60);
    setPanelHeightCm(next.panelHeightCm ?? 70);
    setShowDinRails(next.showDinRails ?? false);
    setShowWiringDucts(next.showWiringDucts ?? false);
    setNodes(next.nodes);
    setWires(next.wires);
    setConfig({ ...DEFAULT_ATS_CONFIG, ...next.config });
    setQuizMeta(next.quizMeta);
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setPendingWireFrom(null);
  }, [externalSeed]);

  const onStateSnapshotRef = useRef(onStateSnapshot);
  useEffect(() => {
    onStateSnapshotRef.current = onStateSnapshot;
  }, [onStateSnapshot]);

  // Persist local ATS state & emit snapshot up to App.tsx
  useEffect(() => {
    const payload: AtsSavedPayload = {
      version: 2,
      titleAr,
      customerName: customerName.trim() || undefined,
      panelWidthCm,
      panelHeightCm,
      showDinRails,
      showWiringDucts,
      nodes,
      wires,
      config,
      quizMeta,
      migratedFromPanel: initial.migratedFromPanel,
    };
    try {
      localStorage.setItem(ATS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
    onStateSnapshotRef.current?.(payload);
  }, [titleAr, customerName, panelWidthCm, panelHeightCm, showDinRails, showWiringDucts, nodes, wires, config, quizMeta, initial.migratedFromPanel]);

  // Back-button support for all open drawers/modals inside ATS Studio
  useSubBackHandler(
    Boolean(
      detailsInfo ||
        tooltip ||
        showBomModal ||
        showTemplates ||
        showLibrary ||
        showErrors ||
        showShareMenu ||
        showFaultMenu ||
        showSizeModal ||
        showNodeSettings ||
        showClearWiresConfirm ||
        inspect360Type ||
        selectedWireId ||
        selectedNodeId ||
        pendingWireFrom
    ),
    () => {
      if (inspect360Type) return setInspect360Type(null);
      if (showClearWiresConfirm) return setShowClearWiresConfirm(false);
      if (showNodeSettings) return setShowNodeSettings(false);
      if (detailsInfo) return setDetailsInfo(null);
      if (tooltip) return setTooltip(null);
      if (showShareMenu) return setShowShareMenu(false);
      if (showBomModal) return setShowBomModal(false);
      if (showTemplates) return setShowTemplates(false);
      if (showLibrary) return setShowLibrary(false);
      if (showErrors) return setShowErrors(false);
      if (showFaultMenu) return setShowFaultMenu(false);
      if (showSizeModal) return setShowSizeModal(false);
      if (pendingWireFrom) return setPendingWireFrom(null);
      if (selectedWireId) return setSelectedWireId(null);
      if (selectedNodeId) return setSelectedNodeId(null);
    }
  );

  // Advance ATS state machine smoothly while running
  useEffect(() => {
    if (!isRunning) {
      setSmState({ stage: 'idle', stageElapsedSec: 0, stageDurationSec: 0, atsPosition: 'OFF' });
      return;
    }
    setSmState((prev) => advanceAtsStateMachine(prev, config, 0.25, true));
    const timer = window.setInterval(() => {
      setSmState((prev) => advanceAtsStateMachine(prev, config, 0.25, true));
    }, 250);
    return () => window.clearInterval(timer);
  }, [isRunning, config]);

  const simResult = useMemo(
    () => runAtsSimulation(nodes, wires, config, smState, isRunning, quizMeta?.expectedIssueCode),
    [nodes, wires, config, smState, isRunning, quizMeta]
  );

  const smartSuggestedWires = useMemo(() => buildSmartAutoWires(nodes), [nodes]);

  const compareDiffCount = useMemo(() => {
    const userSet = new Set(
      wires.map((w) => [
        `${w.fromNodeId}:${w.fromTerminalId}`,
        `${w.toNodeId}:${w.toTerminalId}`,
      ].sort().join('__'))
    );
    let missing = 0;
    for (const sw of smartSuggestedWires) {
      const key = [`${sw.fromNodeId}:${sw.fromTerminalId}`, `${sw.toNodeId}:${sw.toTerminalId}`]
        .sort()
        .join('__');
      if (!userSet.has(key)) missing++;
    }
    return missing;
  }, [wires, smartSuggestedWires]);

  const bomItems = useMemo(() => {
    const nodeCounts = new Map<string, { nameAr: string; unitAr: string; qty: number; cat: 'panels' | 'breakers' | 'wires' }>();
    nodes.forEach((n) => {
      const def = ATS_CATALOG[n.type];
      if (def.category === 'sources' || def.category === 'loads') return;
      const key = `${n.type}_${n.ratedAmps ?? ''}`;
      const label = n.ratedAmps ? `${def.nameAr} ${n.ratedAmps}A` : def.nameAr;
      const prev = nodeCounts.get(key);
      if (prev) prev.qty += 1;
      else
        nodeCounts.set(key, {
          nameAr: label,
          unitAr: def.bomUnitAr ?? 'قطعة',
          qty: 1,
          cat: def.category === 'protection' ? 'breakers' : 'panels',
        });
    });

    const wireMeters = new Map<number, number>();
    wires.forEach((w) => {
      wireMeters.set(w.mm2, (wireMeters.get(w.mm2) ?? 0) + Math.max(1, w.lengthM));
    });

    const rows: { nameAr: string; unitAr: string; qty: number; cat: 'panels' | 'breakers' | 'wires'; size?: string }[] = [
      ...Array.from(nodeCounts.values()),
    ];
    Array.from(wireMeters.entries())
      .sort((a, b) => a[0] - b[0])
      .forEach(([mm2, m]) => {
        rows.push({
          nameAr: `سلك نحاس ${mm2} ملم²`,
          unitAr: 'متر',
          qty: Math.ceil(m),
          cat: 'wires',
          size: `${mm2}mm²`,
        });
      });
    return rows;
  }, [nodes, wires]);

  const handleTriggerTooltip = useCallback((info: ElementFullInfo, cx: number, cy: number) => {
    setTooltip({ info, clientX: cx, clientY: cy });
  }, []);

  const { makeHandlers, wasLongPressed } = useLongPressInfo(handleTriggerTooltip);

  const handleAddElement = (type: AtsNode['type']) => {
    const def = ATS_CATALOG[type];
    if (def.mountZone === 'door' && doorOpen) {
      showToast('أغلق باب اللوحة أولاً لإضافة عناصر الباب');
      return;
    }
    const plateHalfW = Math.max(0.85, (panelWidthCm * 0.055) / 2 - 0.42);
    const plateHalfH = Math.max(0.95, (panelHeightCm * 0.055) / 2 - 0.42);
    const count = nodes.filter((n) => n.type === type).length;
    const rawX = (Math.random() - 0.5) * Math.min(1.4, plateHalfW * 1.2);
    const yRatio =
      def.mountZone === 'door'
        ? 0.25
        : def.mountZone === 'source_side'
        ? 0.72
        : def.mountZone === 'busbar_zone'
        ? -0.25
        : def.mountZone === 'load_side'
        ? -0.72
        : 0.22;
    const rawY = plateHalfH * yRatio;
    const pos = resolveNonOverlappingPos(type, rawX, rawY, nodes, panelWidthCm, panelHeightCm);
    const node = createAtsNode(type, pos.x, pos.y, def.mountZone === 'door' ? 0.06 : 0.08, count);
    pushHistory();
    setNodes((prev) => [...prev, node]);
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setShowNodeSettings(false);
    setShowLibrary(false);
  };

  const handleTapTerminal = useCallback(
    (nodeId: string, terminalId: string) => {
      if (!pendingWireFrom) {
        setPendingWireFrom({ nodeId, terminalId });
        setSelectedWireId(null);
        setSelectedNodeId(null);
        showToast('اختار الطرف الثاني للربط');
        return;
      }
      if (pendingWireFrom.nodeId === nodeId && pendingWireFrom.terminalId === terminalId) {
        setPendingWireFrom(null);
        return;
      }
      const fromNode = nodes.find((n) => n.id === pendingWireFrom.nodeId);
      const toNode = nodes.find((n) => n.id === nodeId);
      if (!fromNode || !toNode) {
        setPendingWireFrom(null);
        return;
      }
      const fDef = getNodeTerminals(fromNode).find((t) => t.id === pendingWireFrom.terminalId);
      const tDef = getNodeTerminals(toNode).find((t) => t.id === terminalId);
      if (!fDef || !tDef) {
        setPendingWireFrom(null);
        return;
      }

      const exists = wires.some(
        (w) =>
          (w.fromNodeId === fromNode.id &&
            w.fromTerminalId === fDef.id &&
            w.toNodeId === toNode.id &&
            w.toTerminalId === tDef.id) ||
          (w.fromNodeId === toNode.id &&
            w.fromTerminalId === tDef.id &&
            w.toNodeId === fromNode.id &&
            w.toTerminalId === fDef.id)
      );
      if (!exists) {
        const role = resolveWireRole(fDef.role, tDef.role);
        const mm2: AtsWireMm2 = role === 'control' ? 1.5 : role === 'PE' ? 4 : 6;
        const dist = Math.hypot(fromNode.x - toNode.x, fromNode.y - toNode.y);
        const newWire: AtsWire = {
          id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          fromNodeId: fromNode.id,
          fromTerminalId: fDef.id,
          toNodeId: toNode.id,
          toTerminalId: tDef.id,
          mm2,
          lengthM: Math.max(1, Math.round(dist * 1.4)),
          role,
        };
        pushHistory();
        setWires((prev) => [...prev, newWire]);
        showToast('تم توصيل السلك');
      }
      setPendingWireFrom(null);
    },
    [pendingWireFrom, nodes, wires, showToast, pushHistory]
  );

  const handleLongPressNode3D = useCallback(
    (nodeId: string, clientX: number, clientY: number) => {
      const node = nodes.find((n) => n.id === nodeId);
      if (!node) return;
      const info = getElementFullInfo(node.type, {
        ratedAmps: node.ratedAmps,
        voltage: node.voltage,
        powerWatts: node.powerWatts,
        sensitivityMa: node.sensitivityMa,
        delaySec: node.delaySec,
        label: node.label,
      });
      setTooltip({ info, clientX, clientY });
    },
    [nodes]
  );

  const handleMoveNode = useCallback(
    (nodeId: string, x: number, y: number) => {
      const target = nodes.find((n) => n.id === nodeId);
      if (!target) return;
      const safe = resolveNonOverlappingPos(
        target.type,
        x,
        y,
        nodes,
        panelWidthCm,
        panelHeightCm,
        nodeId
      );
      pushHistory();
      setNodes((prev) => prev.map((n) => (n.id === nodeId ? { ...n, x: safe.x, y: safe.y } : n)));
    },
    [nodes, panelWidthCm, panelHeightCm, pushHistory]
  );

  const handleToggleBreaker = useCallback((nodeId: string) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, closed: n.closed === false ? true : false, tripped: false } : n))
    );
  }, []);

  const handleDuplicateNode = useCallback(
    (nodeId: string) => {
      const orig = nodes.find((n) => n.id === nodeId);
      if (!orig) return;
      const def = ATS_CATALOG[orig.type];
      const offsetX = orig.type === 'din_rail' ? 0 : def ? def.width + 0.14 : 0.45;
      const offsetY = orig.type === 'din_rail' ? -0.35 : 0;
      const safe = resolveNonOverlappingPos(
        orig.type,
        orig.x + offsetX,
        orig.y + offsetY,
        nodes,
        panelWidthCm,
        panelHeightCm
      );
      const copyNode: AtsNode = {
        ...JSON.parse(JSON.stringify(orig)),
        id: `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        x: safe.x,
        y: safe.y,
      };
      pushHistory();
      setNodes((prev) => [...prev, copyNode]);
      setSelectedNodeId(null);
      setShowNodeSettings(false);
    },
    [nodes, panelWidthCm, panelHeightCm, pushHistory]
  );

  const handleTransferBomToInventory = () => {
    try {
      const raw = localStorage.getItem(INVENTORY_PROJECTS_KEY);
      const list = raw ? (JSON.parse(raw) as InventoryProjectList[]) : [];
      const lines: InventoryProjectLine[] = bomItems.map((item, idx) => ({
        id: `ats_bom_${Date.now()}_${idx}`,
        name: item.nameAr,
        category: item.cat,
        unit: item.unitAr === 'متر' ? 'متر' : 'قطعة',
        sizeOrGauge: item.size,
        baseQty: item.qty,
        wastePercentApplied: item.cat === 'wires' ? 10 : 0,
        finalQty: item.cat === 'wires' ? Math.ceil(item.qty * 1.1) : item.qty,
        disbursedQty: 0,
        source: 'manual',
      }));
      const nextProj: InventoryProjectList = {
        id: `inv_ats_${Date.now()}`,
        projectName: `مواد ${titleAr}`,
        customerName: customerName.trim() || undefined,
        wastePercent: 10,
        lines,
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(INVENTORY_PROJECTS_KEY, JSON.stringify([nextProj, ...list]));
      setShowBomModal(false);
      showToast('تم نقل المواد إلى جرد المواد');
      if (onOpenInventory) onOpenInventory();
    } catch {
      showToast('ما گدرت أنقل المواد');
    }
  };

  const handleExportPng = async (share: boolean) => {
    const dataUrl = sceneRef.current?.capturePngDataUrl();
    if (!dataUrl) {
      showToast('تعذّر التقاط الصورة');
      return;
    }
    await shareOrDownloadDataUrl(
      dataUrl,
      `ATS_${Date.now()}.png`,
      `مخطط ATS: ${titleAr}`,
      share ? 'share' : 'download'
    );
    showToast(share ? 'تم تجهيز الصورة للمشاركة' : 'تم حفظ صورة المشروع بنجاح');
  };

  const handleShareProjectFile = async () => {
    const payload: AtsSavedPayload = {
      version: 2,
      titleAr,
      customerName: customerName.trim() || undefined,
      nodes,
      wires,
      config,
      quizMeta,
      panelWidthCm,
      panelHeightCm,
      showDinRails,
      showWiringDucts,
    };
    const fileName = `kahrabji_ats_${Date.now()}.json`;
    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const file = new File([blob], fileName, { type: 'application/json' });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          files: [file],
          title: `مشروع ATS: ${titleAr}`,
        });
        showToast('تمت مشاركة ملف المشروع');
        return;
      } catch {
        // User cancelled or share failed; fall back to download
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    emitExportFeedback({ phase: 'done', message: 'تم حفظ ملف المشروع للمشاركة' });
    showToast('تم تنزيل ملف المشروع (JSON)');
  };

  const handleInjectFault = useCallback(
    (nextFault: AtsFaultInjectionType) => {
      const prevFault = prevFaultRef.current;
      prevFaultRef.current = nextFault;
      pushHistory();

      // Step 1: Undo previous structural mutation before applying next fault
      setWires((prev) => {
        let updated = prev.filter((w) => w.id !== 'fault_short_wire');
        if (removedFaultWiresRef.current.length > 0) {
          const existingIds = new Set(updated.map((w) => w.id));
          const toRestore = removedFaultWiresRef.current.filter((w) => !existingIds.has(w.id));
          updated = [...updated, ...toRestore];
          removedFaultWiresRef.current = [];
        }

        if (nextFault === 'short_circuit') {
          const target = nodes.find(
            (n) =>
              ATS_CATALOG[n.type]?.category === 'ats' ||
              n.type === 'rccb_4p' ||
              n.type === 'rccb_2p' ||
              n.type === 'mcb_2p'
          );
          if (target) {
            const terms = getNodeTerminals(target);
            const tL = terms.find((t) => t.role === 'L1');
            const tN = terms.find((t) => t.role === 'N');
            if (tL && tN) {
              updated.push({
                id: 'fault_short_wire',
                fromNodeId: target.id,
                fromTerminalId: tL.id,
                toNodeId: target.id,
                toTerminalId: tN.id,
                mm2: 2.5,
                lengthM: 0.5,
                role: 'L1',
                colorHex: '#ef4444',
                routeMode: 'direct',
              });
            }
          }
        } else if (nextFault === 'phase_loss') {
          const gridNode = nodes.find((n) => n.type === 'grid_source');
          if (gridNode) {
            const removed = updated.filter(
              (w) =>
                (w.fromNodeId === gridNode.id && w.fromTerminalId === 'L1') ||
                (w.toNodeId === gridNode.id && w.toTerminalId === 'L1')
            );
            if (removed.length > 0) {
              removedFaultWiresRef.current = removed;
              updated = updated.filter((w) => !removed.some((r) => r.id === w.id));
            }
          }
        }
        return updated;
      });

      setNodes((prev) =>
        prev.map((n) => {
          const next = { ...n };
          if (origLoadWattsRef.current[n.id] !== undefined) {
            next.powerWatts = origLoadWattsRef.current[n.id];
            delete origLoadWattsRef.current[n.id];
          }
          if (ATS_CATALOG[n.type]?.category === 'ats') {
            if (prevFault === 'ats_fault' || prevFault === 'interlock_fail') {
              next.closed = true;
              next.tripped = false;
              next.interlockEnabled = true;
            }
            if (nextFault === 'ats_fault') {
              next.closed = false;
              next.tripped = true;
            } else if (nextFault === 'interlock_fail') {
              next.interlockEnabled = false;
            }
          }
          if (nextFault === 'overload' && ATS_CATALOG[n.type]?.category === 'loads' && typeof n.powerWatts === 'number') {
            origLoadWattsRef.current[n.id] = n.powerWatts;
            next.powerWatts = Math.round(n.powerWatts * 1.85);
          }
          return next;
        })
      );

      setConfig((c) => ({ ...c, injectedFault: nextFault }));
      if (nextFault !== 'none') {
        setIsRunning(true);
        const labels: Record<Exclude<AtsFaultInjectionType, 'none'>, string> = {
          short_circuit: 'تم حقن سلك قصر فعلي بين L1 و N',
          phase_loss: 'تم فصل سلك الطور L1 فعلياً من الوطنية',
          overload: 'تم رفع سحب الحمل فعلياً إلى 185%',
          ats_fault: 'تم تعطيل وفصل مفتاح التحويل ATS فعلياً',
          interlock_fail: 'تم تعطيل التعشيق الميكانيكي (Interlock)',
        };
        showToast(labels[nextFault]);
      } else if (prevFault !== 'none') {
        showToast('تم إصلاح وإلغاء العطل المحقون');
      }
      setShowFaultMenu(false);
    },
    [nodes, pushHistory, showToast]
  );

  const handleBackupRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const next = loadInitialPayload(parsed);
        setTitleAr(next.titleAr);
        setCustomerName(next.customerName ?? '');
        setNodes(next.nodes);
        setWires(next.wires);
        setConfig({ ...DEFAULT_ATS_CONFIG, ...next.config });
        setQuizMeta(next.quizMeta);
        setPanelWidthCm(next.panelWidthCm ?? 60);
        setPanelHeightCm(next.panelHeightCm ?? 70);
        setShowDinRails(next.showDinRails ?? false);
        setShowWiringDucts(next.showWiringDucts ?? false);
        setHistoryPast([]);
        setHistoryFuture([]);
        showToast('تم استرجاع المشروع');
      } catch {
        showToast('ملف النسخة الاحتياطية غير صالح');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedWire = wires.find((w) => w.id === selectedWireId) ?? null;
  const criticalCount = simResult.issues.filter((i) => i.severity === 'critical').length;

  return (
    <div
      dir="rtl"
      className="relative flex-1 min-h-0 flex flex-col w-full bg-slate-100 text-slate-900 dark:bg-[#131821] dark:text-white overflow-hidden select-none"
      onPointerDown={() => {
        if (tooltip) setTooltip(null);
      }}
    >
      {/* Hidden backup restore file input */}
      <input
        ref={backupInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleBackupRestore}
      />

      {/* Single-Row RTL Icon Toolbar — Ordered right-to-left by importance & frequency */}
      <header
        dir="rtl"
        className="relative z-20 shrink-0 flex flex-nowrap items-center justify-start gap-1 px-2 py-1.5 bg-white dark:bg-[#0a0a0c] border-b border-slate-200 dark:border-zinc-800 shadow-md overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* 1. Back */}
        <button
          type="button"
          onClick={onBackHome}
          title="رجوع"
          aria-label="رجوع"
          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border border-slate-300 dark:border-zinc-700/80 text-slate-800 dark:text-white flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
        </button>

        {/* 2. Elements Drawer (Section Color: Orange) */}
        <button
          type="button"
          onClick={() => setShowLibrary((v) => !v)}
          title="العناصر"
          aria-label="العناصر"
          className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer ${
            showLibrary
              ? 'bg-orange-500 border-orange-400 text-white'
              : 'bg-orange-600 hover:bg-orange-500 border-orange-500 text-white'
          }`}
        >
          <Plus className="w-4 h-4" />
        </button>

        {/* 3. Undo */}
        <button
          type="button"
          onClick={handleUndo}
          disabled={historyPast.length === 0}
          title="تراجع"
          aria-label="تراجع"
          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border border-slate-300 dark:border-zinc-700/80 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center shrink-0 cursor-pointer text-slate-800 dark:text-white"
        >
          <Undo2 className="w-4 h-4" />
        </button>

        {/* 4. Redo */}
        <button
          type="button"
          onClick={handleRedo}
          disabled={historyFuture.length === 0}
          title="تقدم"
          aria-label="تقدم"
          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border border-slate-300 dark:border-zinc-700/80 disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center shrink-0 cursor-pointer text-slate-800 dark:text-white"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        {/* 5. Lock / Unlock 360° Orbit Rotation */}
        <button
          type="button"
          onClick={() => {
            setOrbitLocked((v) => {
              const next = !v;
              showToast(next ? 'تم إيقاف دوران 360° لسهولة التحكم' : 'تم تشغيل دوران 360°');
              return next;
            });
          }}
          title={orbitLocked ? 'تشغيل دوران 360°' : 'إيقاف دوران 360°'}
          aria-label={orbitLocked ? 'تشغيل دوران 360°' : 'إيقاف دوران 360°'}
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer border ${
            orbitLocked
              ? 'bg-orange-500 text-white border-orange-400'
              : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border-slate-300 dark:border-zinc-700/80 text-slate-800 dark:text-white'
          }`}
        >
          {orbitLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
        </button>

        {/* 6. Play / Stop Simulation */}
        <button
          type="button"
          onClick={() => setIsRunning((r) => !r)}
          title={isRunning ? 'إيقاف المحاكاة' : 'تشغيل المحاكاة'}
          aria-label={isRunning ? 'إيقاف المحاكاة' : 'تشغيل المحاكاة'}
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer border ${
            isRunning
              ? 'bg-emerald-600 text-white border-emerald-400'
              : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border-slate-300 dark:border-zinc-700/80 text-slate-800 dark:text-white'
          }`}
        >
          {isRunning ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>

        {/* 7. Smart Auto-Wire / Compare */}
        <button
          type="button"
          onClick={() => setShowGhostCompare((v) => !v)}
          title="توصيل تلقائي ذكي ومقارنة"
          aria-label="توصيل تلقائي ذكي ومقارنة"
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer border ${
            showGhostCompare
              ? 'bg-sky-600 text-white border-sky-400'
              : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border-slate-300 dark:border-zinc-700/80 text-slate-800 dark:text-white'
          }`}
        >
          <Sparkles className="w-4 h-4" />
        </button>

        {/* 8. Diagnostics / Errors */}
        <button
          type="button"
          onClick={() => setShowErrors((v) => !v)}
          title="الأخطاء والتشخيص"
          aria-label="الأخطاء والتشخيص"
          className={`relative w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer border ${
            criticalCount > 0
              ? 'bg-rose-600 text-white border-rose-400'
              : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border-slate-300 dark:border-zinc-700/80 text-slate-800 dark:text-white'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          {simResult.issues.length > 0 && (
            <span className="absolute -top-1 -start-1 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[9px] font-extrabold flex items-center justify-center">
              {simResult.issues.length}
            </span>
          )}
        </button>

        {/* 9. Templates */}
        <button
          type="button"
          onClick={() => setShowTemplates(true)}
          title="القوالب"
          aria-label="القوالب"
          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border border-slate-300 dark:border-zinc-700/80 flex items-center justify-center shrink-0 cursor-pointer text-slate-800 dark:text-white"
        >
          <Layers className="w-4 h-4" />
        </button>

        {/* 10. BOM / Inventory */}
        <button
          type="button"
          onClick={() => setShowBomModal(true)}
          title="الجرد والمواد"
          aria-label="الجرد والمواد"
          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border border-slate-300 dark:border-zinc-700/80 flex items-center justify-center shrink-0 cursor-pointer text-slate-800 dark:text-white"
        >
          <PackageCheck className="w-4 h-4" />
        </button>

        {/* 11. Panel Size (icon only) */}
        <button
          type="button"
          onClick={() => setShowSizeModal(true)}
          title="حجم اللوحة"
          aria-label="حجم اللوحة"
          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border border-slate-300 dark:border-zinc-700/80 flex items-center justify-center shrink-0 cursor-pointer text-slate-800 dark:text-white"
        >
          <Maximize2 className="w-4 h-4" />
        </button>

        {/* 12. Enclosure Door Open / Close */}
        <button
          type="button"
          onClick={() => setDoorOpen((v) => !v)}
          title={doorOpen ? 'إغلاق باب البورد' : 'فتح باب البورد'}
          aria-label={doorOpen ? 'إغلاق باب البورد' : 'فتح باب البورد'}
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer border ${
            doorOpen
              ? 'bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border-slate-300 dark:border-zinc-700/80 text-slate-800 dark:text-white'
              : 'bg-amber-500 text-slate-950 border-amber-400'
          }`}
        >
          {doorOpen ? <DoorOpen className="w-4 h-4" /> : <DoorClosed className="w-4 h-4" />}
        </button>

        {/* 13. Clear All Wires (with confirmation) */}
        <button
          type="button"
          onClick={() => {
            if (wires.length === 0) {
              showToast('ماكو أسلاك للحذف');
              return;
            }
            setShowClearWiresConfirm(true);
          }}
          title="حذف الأسلاك"
          aria-label="حذف الأسلاك"
          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border border-slate-300 dark:border-zinc-700/80 flex items-center justify-center shrink-0 cursor-pointer text-slate-800 dark:text-white"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        {/* 14. Fault Injection */}
        <button
          type="button"
          onClick={() => setShowFaultMenu((v) => !v)}
          title="حقن أعطال للتدريب"
          aria-label="حقن أعطال للتدريب"
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer border ${
            config.injectedFault !== 'none'
              ? 'bg-amber-500 text-slate-950 border-amber-400'
              : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border-slate-300 dark:border-zinc-700/80 text-slate-800 dark:text-white'
          }`}
        >
          <Zap className="w-4 h-4" />
        </button>

        {/* 15. Share Project (actual files + Download PNG inside) */}
        <button
          type="button"
          onClick={() => setShowShareMenu((v) => !v)}
          title="مشاركة وتنزيل المشروع"
          aria-label="مشاركة وتنزيل المشروع"
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer border ${
            showShareMenu
              ? 'bg-blue-600 text-white border-blue-400'
              : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border-slate-300 dark:border-zinc-700/80 text-slate-800 dark:text-white'
          }`}
        >
          <Share2 className="w-4 h-4" />
        </button>

        {/* 17. Restore Backup */}
        <button
          type="button"
          onClick={() => backupInputRef.current?.click()}
          title="استرجاع المشروع"
          aria-label="استرجاع المشروع"
          className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#121215] dark:hover:bg-[#1e1e24] border border-slate-300 dark:border-zinc-700/80 flex items-center justify-center shrink-0 cursor-pointer text-slate-800 dark:text-white"
        >
          <Upload className="w-4 h-4" />
        </button>
      </header>

      {/* Main 3D Viewport Container — NEVER overlaps top toolbar or bottom dock */}
      <div ref={viewportRef} className="relative flex-1 min-h-0 w-full overflow-hidden">
        <AtsScene3D
          ref={sceneRef}
          nodes={nodes}
          wires={wires}
          ghostWires={smartSuggestedWires}
          showGhostComparison={showGhostCompare}
          panelWidthCm={panelWidthCm}
          panelHeightCm={panelHeightCm}
          showDinRails={showDinRails}
          showWiringDucts={showWiringDucts}
          doorOpen={doorOpen}
          orbitLocked={orbitLocked}
          simResult={simResult}
          isSimRunning={isRunning}
          cameraView={cameraView}
          wireMode={wireMode}
          selectedNodeId={selectedNodeId}
          selectedWireId={selectedWireId}
          pendingWireFrom={pendingWireFrom}
          isDarkTheme={isDarkTheme}
          onSelectNode={(id) => {
            setSelectedNodeId(id);
            if (id) {
              setSelectedWireId(null);
              setSelectedWireScreenPos(null);
            } else {
              setSelectedNodeScreenPos(null);
            }
          }}
          onSelectWire={(id) => {
            setSelectedWireId(id);
            if (id) {
              setSelectedNodeId(null);
              setSelectedNodeScreenPos(null);
            } else {
              setSelectedWireScreenPos(null);
            }
          }}
          onMoveNode={handleMoveNode}
          onTapTerminal={handleTapTerminal}
          onLongPressNode={handleLongPressNode3D}
          onToggleBreaker={handleToggleBreaker}
          onSelectedNodeScreenPos={setSelectedNodeScreenPos}
          onSelectedWireScreenPos={setSelectedWireScreenPos}
        />

        {/* Active Toast */}
        {toastMsg && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-orange-500/70 text-xs font-extrabold text-orange-700 dark:text-orange-200 shadow-xl whitespace-nowrap">
            {toastMsg}
          </div>
        )}

        {/* Quiz Banner */}
        {quizMeta && (
          <div className="absolute top-3 inset-x-3 z-20 mx-auto max-w-md rounded-2xl bg-amber-950/95 border border-amber-500/80 px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-extrabold text-amber-300 truncate">{quizMeta.titleAr}</div>
              <div className="text-[11px] text-amber-100/90 truncate">{quizMeta.hintAr}</div>
            </div>
            {simResult.quizSolved && (
              <Check className="w-5 h-5 text-emerald-400 shrink-0" />
            )}
          </div>
        )}

        {/* Smart Auto-Wire Compare Action Strip (auto-dismisses after a few seconds) */}
        {showGhostCompare && showCompareBanner && (
          <div className="absolute top-3 right-3 z-20 rounded-2xl bg-indigo-950/95 border border-indigo-400/70 p-2.5 flex items-center gap-2 text-xs shadow-xl">
            <span className="font-bold text-indigo-200">
              {compareDiffCount === 0 ? 'توصيلك مطابق 100%!' : `ناقص ${compareDiffCount} سلك`}
            </span>
            <button
              type="button"
              onClick={() => {
                pushHistory();
                setWires(smartSuggestedWires);
                setShowGhostCompare(false);
                showToast('تم تطبيق التوصيل الذكي الصحيح');
              }}
              title="تطبيق التوصيل الصحيح"
              aria-label="تطبيق التوصيل الصحيح"
              className="w-8 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center cursor-pointer"
            >
              <Check className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowCompareBanner(false)}
              title="إغلاق الرسالة"
              aria-label="إغلاق الرسالة"
              className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Selected Wire Compact Floating Popup — positioned next to the tapped wire */}
        {selectedWire && (() => {
          const fromNode = nodes.find((n) => n.id === selectedWire.fromNodeId);
          const toNode = nodes.find((n) => n.id === selectedWire.toNodeId);
          const fromTerm = fromNode
            ? getNodeTerminals(fromNode).find((t) => t.id === selectedWire.fromTerminalId)
            : undefined;
          const toTerm = toNode
            ? getNodeTerminals(toNode).find((t) => t.id === selectedWire.toTerminalId)
            : undefined;
          const fromLabel = `${fromNode?.label || fromNode?.type || 'غير معروف'} (${fromTerm?.label || selectedWire.fromTerminalId})`;
          const toLabel = `${toNode?.label || toNode?.type || 'غير معروف'} (${toTerm?.label || selectedWire.toTerminalId})`;

          const vw = viewportRef.current?.clientWidth || 360;
          const vh = viewportRef.current?.clientHeight || 520;
          const cardW = 204;
          const cardH = 186;
          const anchorX = selectedWireScreenPos?.x ?? vw / 2;
          const anchorY = selectedWireScreenPos?.y ?? vh / 2;
          const placeAbove = anchorY > cardH + 24;
          const topPx = placeAbove
            ? Math.max(8, Math.min(vh - cardH - 8, anchorY - 12))
            : Math.max(8, Math.min(vh - cardH - 8, anchorY + 12));
          const leftPx = Math.max(8, Math.min(vw - cardW - 8, anchorX - cardW / 2));

          return (
            <div
              style={{
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${cardW}px`,
                transform: placeAbove ? 'translateY(-100%)' : 'none',
              }}
              className="absolute z-30 rounded-xl bg-white/95 dark:bg-[#0b0b0e]/95 border border-slate-300 dark:border-zinc-600/90 p-2 space-y-1.5 shadow-2xl text-[10px]"
            >
              {/* Header: Wire specs + close */}
              <div className="flex items-center justify-between gap-1">
                <span className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-full inline-block border border-slate-400 dark:border-white/40 shrink-0"
                    style={{ backgroundColor: selectedWire.colorHex ?? ATS_ROLE_COLORS[selectedWire.role] }}
                  />
                  {selectedWire.mm2} ملم² · {selectedWire.lengthM}م
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWireId(null);
                    setSelectedWireScreenPos(null);
                  }}
                  title="إغلاق"
                  aria-label="إغلاق"
                  className="w-5 h-5 rounded-md bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-800 dark:text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>

              {/* Connection Details: From -> To */}
              <div className="rounded-lg bg-slate-100 dark:bg-zinc-900/95 border border-slate-200 dark:border-zinc-800 px-2 py-1 space-y-0.5 text-[9.5px] leading-tight">
                <div className="flex items-center gap-1 text-slate-600 dark:text-zinc-300 truncate">
                  <span className="text-slate-400 dark:text-zinc-500 shrink-0">من:</span>
                  <span className="font-bold text-slate-900 dark:text-white truncate">{fromLabel}</span>
                </div>
                <div className="flex items-center gap-1 text-slate-600 dark:text-zinc-300 truncate">
                  <span className="text-slate-400 dark:text-zinc-500 shrink-0">إلى:</span>
                  <span className="font-bold text-slate-900 dark:text-white truncate">{toLabel}</span>
                </div>
              </div>

              {/* Compact Wire Color Swatches */}
              <div className="flex flex-wrap items-center gap-1">
                {WIRE_COLOR_SWATCHES.map((hex) => {
                  const active = (selectedWire.colorHex ?? ATS_ROLE_COLORS[selectedWire.role]) === hex;
                  return (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      aria-label={`لون السلك ${hex}`}
                      onClick={() => {
                        pushHistory();
                        setWires((prev) =>
                          prev.map((w) => (w.id === selectedWire.id ? { ...w, colorHex: hex } : w))
                        );
                      }}
                      style={{ backgroundColor: hex }}
                      className={`w-4 h-4 rounded-full cursor-pointer border transition-transform ${
                        active ? 'border-slate-900 dark:border-white scale-115 shadow' : 'border-slate-300 dark:border-zinc-700 hover:scale-105'
                      }`}
                    />
                  );
                })}
              </div>

              {/* Compact Wire Sizes */}
              <div className="flex flex-wrap gap-0.5">
                {ATS_WIRE_SIZES.map((ws) => (
                  <button
                    key={ws.mm2}
                    type="button"
                    onClick={() => {
                      pushHistory();
                      setWires((prev) =>
                        prev.map((w) => (w.id === selectedWire.id ? { ...w, mm2: ws.mm2 } : w))
                      );
                    }}
                    className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-mono-tech font-bold cursor-pointer ${
                      selectedWire.mm2 === ws.mm2
                        ? 'bg-orange-600 text-white'
                        : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {ws.mm2}
                  </button>
                ))}
              </div>

              {/* Compact Route Mode + Actions */}
              <div className="grid grid-cols-3 gap-0.5">
                {(
                  [
                    { id: 'auto', label: 'تلقائي' },
                    { id: 'right', label: 'يمين' },
                    { id: 'left', label: 'يسار' },
                    { id: 'top', label: 'أعلى' },
                    { id: 'bottom', label: 'أسفل' },
                    { id: 'direct', label: 'مباشر' },
                  ] as { id: AtsWireRouteMode; label: string }[]
                ).map((rm) => {
                  const active = (selectedWire.routeMode ?? 'auto') === rm.id;
                  return (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => {
                        pushHistory();
                        setWires((prev) =>
                          prev.map((w) => (w.id === selectedWire.id ? { ...w, routeMode: rm.id } : w))
                        );
                      }}
                      className={`py-0.5 rounded-md text-[9px] font-bold cursor-pointer ${
                        active
                          ? 'bg-orange-600 text-white'
                          : 'bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700'
                      }`}
                    >
                      {rm.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-end gap-1 pt-0.5">
                <button
                  type="button"
                  title="فصل أحد الطرفين لإعادة الربط"
                  aria-label="فصل أحد الطرفين"
                  onClick={() => {
                    const startNode = selectedWire.fromNodeId;
                    const startTerm = selectedWire.fromTerminalId;
                    pushHistory();
                    setWires((prev) => prev.filter((w) => w.id !== selectedWire.id));
                    setSelectedWireId(null);
                    setSelectedWireScreenPos(null);
                    setPendingWireFrom({ nodeId: startNode, terminalId: startTerm });
                  }}
                  className="w-6 h-6 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-zinc-800 dark:hover:bg-zinc-700 border border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white flex items-center justify-center cursor-pointer"
                >
                  <Cable className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title="حذف السلك"
                  aria-label="حذف السلك"
                  onClick={() => {
                    pushHistory();
                    setWires((prev) => prev.filter((w) => w.id !== selectedWire.id));
                    setSelectedWireId(null);
                    setSelectedWireScreenPos(null);
                  }}
                  className="w-6 h-6 rounded-lg bg-slate-200 hover:bg-red-600 hover:text-white dark:bg-zinc-800 dark:hover:bg-red-600 border border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })()}

        {/* Selected Element Compact Floating Icon Bar — positioned directly ABOVE the element */}
        {selectedNode && !selectedWire && (() => {
          const vw = viewportRef.current?.clientWidth || 360;
          const vh = viewportRef.current?.clientHeight || 520;
          const barHalfW = 68;
          const rawX = selectedNodeScreenPos?.x ?? vw / 2;
          const rawY = selectedNodeScreenPos?.y ?? vh - 56;
          const clampedX = Math.max(barHalfW + 8, Math.min(vw - barHalfW - 8, rawX));
          const clampedY = Math.max(44, Math.min(vh - 16, rawY - 12));
          return (
            <div
              style={{ left: `${clampedX}px`, top: `${clampedY}px`, transform: 'translate(-50%, -100%)' }}
              className="absolute z-30 rounded-xl bg-white/95 dark:bg-[#111827]/95 border border-orange-500/80 p-1 flex items-center gap-1 shadow-xl"
            >
              <button
                type="button"
                title="حذف"
                aria-label="حذف"
                onClick={() => {
                  pushHistory();
                  setWires((prev) =>
                    prev.filter(
                      (w) => w.fromNodeId !== selectedNode.id && w.toNodeId !== selectedNode.id
                    )
                  );
                  setNodes((prev) => prev.filter((n) => n.id !== selectedNode.id));
                  setSelectedNodeId(null);
                  setSelectedNodeScreenPos(null);
                }}
                className="w-7 h-7 rounded-lg bg-red-600/90 hover:bg-red-500 flex items-center justify-center cursor-pointer text-white"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="نسخ"
                aria-label="نسخ"
                onClick={() => handleDuplicateNode(selectedNode.id)}
                className="w-7 h-7 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 flex items-center justify-center cursor-pointer text-white"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="إعدادات"
                aria-label="إعدادات"
                onClick={() => setShowNodeSettings(true)}
                className="w-7 h-7 rounded-lg bg-orange-600/90 hover:bg-orange-500 flex items-center justify-center cursor-pointer text-white"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                title="تفاصيل"
                aria-label="تفاصيل"
                onClick={() =>
                  setDetailsInfo(
                    getElementFullInfo(selectedNode.type, {
                      ratedAmps: selectedNode.ratedAmps,
                      voltage: selectedNode.voltage,
                      powerWatts: selectedNode.powerWatts,
                      sensitivityMa: selectedNode.sensitivityMa,
                    })
                  )
                }
                className="w-7 h-7 rounded-lg bg-sky-600/90 hover:bg-sky-500 flex items-center justify-center cursor-pointer text-white"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })()}
      </div>

      {/* Narrow Dropdown Element Library anchored directly below the + button */}
      {showLibrary && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/25"
          onClick={() => setShowLibrary(false)}
        >
          <aside
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
            className="absolute top-12 right-2 w-56 sm:w-60 max-h-[70vh] h-[64vh] bg-white dark:bg-[#141a24] border border-orange-500/70 rounded-2xl flex flex-col min-h-0 shadow-2xl overflow-hidden animate-popover-in text-slate-900 dark:text-white"
          >
            <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between shrink-0">
              <span className="text-xs font-extrabold text-orange-700 dark:text-orange-300">
                العناصر ({Object.values(ATS_CATALOG).filter((item) => libCategory === 'all' || item.category === libCategory).length})
              </span>
              <button
                type="button"
                onClick={() => setShowLibrary(false)}
                title="إغلاق"
                aria-label="إغلاق"
                className="w-6 h-6 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="shrink-0 flex flex-nowrap overflow-x-auto no-scrollbar gap-1 px-2 py-1.5 border-b border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setLibCategory('all');
                  if (libScrollRef.current) libScrollRef.current.scrollTop = 0;
                }}
                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold shrink-0 cursor-pointer ${
                  libCategory === 'all'
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                الكل
              </button>
              {ATS_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setLibCategory(cat.id);
                    if (libScrollRef.current) libScrollRef.current.scrollTop = 0;
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold shrink-0 cursor-pointer ${
                    libCategory === cat.id
                      ? 'bg-orange-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {cat.labelAr}
                </button>
              ))}
            </div>
            {libCategory === 'door' && doorOpen && (
              <div className="shrink-0 mx-2 mt-2 rounded-2xl border border-amber-400/70 bg-amber-50 dark:bg-amber-500/15 p-2.5 text-center space-y-1.5">
                <p className="text-[10.5px] font-bold text-amber-900 dark:text-amber-200 leading-relaxed">
                  تُضاف عناصر باب اللوحة عند إغلاقه فقط.
                </p>
                <button
                  type="button"
                  onClick={() => setDoorOpen(false)}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-sky-600 hover:bg-sky-500 px-2.5 py-1 text-[10.5px] font-extrabold text-white cursor-pointer"
                >
                  <DoorClosed className="w-3 h-3" />
                  <span>إغلاق باب اللوحة الآن</span>
                </button>
              </div>
            )}
            <div
              ref={libScrollRef}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-2 grid grid-cols-2 gap-1.5 content-start"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {Object.values(ATS_CATALOG)
                .filter((item) => libCategory === 'all' || item.category === libCategory)
                .map((item) => {
                  const lockedDoorItem = item.mountZone === 'door' && doorOpen;
                  const lp = makeHandlers(() =>
                    getElementFullInfo(item.type, {
                      ratedAmps: item.defaultAmps,
                      voltage: item.defaultVoltage,
                      powerWatts: item.defaultWatts,
                    })
                  );
                  return (
                    <div
                      key={item.type}
                      className={`relative flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-slate-50 dark:bg-slate-900 border text-center ${
                        lockedDoorItem
                          ? 'border-slate-300 dark:border-slate-800 opacity-50'
                          : 'border-slate-200 dark:border-slate-700/80 hover:border-orange-500'
                      }`}
                    >
                      <button
                        type="button"
                        title="فحص 360° مجسم"
                        aria-label="فحص 360° مجسم"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspect360Type(item.type);
                        }}
                        className="absolute top-2 left-2 z-10 w-6 h-6 rounded-lg bg-slate-900/90 hover:bg-orange-500 text-orange-300 hover:text-white border border-orange-500/50 flex items-center justify-center cursor-pointer shadow"
                      >
                        <Rotate3d className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={lockedDoorItem}
                        {...lp}
                        onClick={() => {
                          if (wasLongPressed()) return;
                          handleAddElement(item.type);
                        }}
                        className={`w-full flex flex-col items-center gap-1 ${
                          lockedDoorItem ? 'cursor-not-allowed' : 'cursor-pointer active:scale-[0.98]'
                        }`}
                      >
                        <div className="w-full h-16 rounded-xl bg-white p-1 overflow-hidden">
                          <AtsDeviceArtwork
                            kind={item.type}
                            photoUrl={item.photoUrl}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="w-full min-w-0">
                          <div className="text-[10.5px] font-extrabold text-slate-900 dark:text-white truncate">{item.nameAr}</div>
                          <div className="text-[9.5px] font-mono-tech text-orange-600 dark:text-orange-300 truncate">{item.shortCode}</div>
                        </div>
                      </button>
                    </div>
                  );
                })}
            </div>
          </aside>
        </div>
      )}

      {/* Selected Element Settings Modal */}
      {showNodeSettings && selectedNode && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setShowNodeSettings(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl bg-white dark:bg-[#1a2230] border border-orange-500/70 p-4 space-y-3 text-xs text-slate-900 dark:text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-orange-600 dark:text-orange-300 truncate">{selectedNode.label}</span>
              <button
                type="button"
                onClick={() => setShowNodeSettings(false)}
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(ATS_CATALOG[selectedNode.type].category === 'protection' ||
              (ATS_CATALOG[selectedNode.type].category === 'control' &&
                selectedNode.type !== 'pilot_lamps')) && (
              <button
                type="button"
                onClick={() => handleToggleBreaker(selectedNode.id)}
                className={`w-full py-2 rounded-xl font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                  selectedNode.closed === false ? 'bg-red-600/90' : 'bg-emerald-600/90'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{selectedNode.closed === false ? 'مفصول (اضغط للتشغيل)' : 'موصول (اضغط للإطفاء)'}</span>
              </button>
            )}

            {ATS_CATALOG[selectedNode.type].category === 'ats' && (
              <button
                type="button"
                onClick={() =>
                  setNodes((prev) =>
                    prev.map((n) =>
                      n.id === selectedNode.id
                        ? { ...n, interlockEnabled: n.interlockEnabled === false ? true : false }
                        : n
                    )
                  )
                }
                className={`w-full py-2 rounded-xl font-extrabold flex items-center justify-center gap-1.5 cursor-pointer ${
                  selectedNode.interlockEnabled === false ? 'bg-red-600' : 'bg-emerald-700'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>
                  {selectedNode.interlockEnabled === false ? 'Interlock معطّل' : 'Interlock فعّال'}
                </span>
              </button>
            )}

            {selectedNode.ratedAmps !== undefined && (
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-300">الأمبير</span>
                <div className="flex items-center gap-1" dir="ltr">
                  <button
                    type="button"
                    onClick={() =>
                      setNodes((prev) =>
                        prev.map((n) => {
                          if (n.id !== selectedNode.id) return n;
                          const cur = n.ratedAmps ?? 16;
                          const step = cur <= 16 ? 2 : 5;
                          return { ...n, ratedAmps: Math.max(2, cur - step) };
                        })
                      )
                    }
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-12 text-center font-mono-tech font-extrabold text-orange-300">
                    {selectedNode.ratedAmps}A
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setNodes((prev) =>
                        prev.map((n) => {
                          if (n.id !== selectedNode.id) return n;
                          const cur = n.ratedAmps ?? 16;
                          const step = cur < 16 ? 2 : 5;
                          return { ...n, ratedAmps: Math.min(250, cur + step) };
                        })
                      )
                    }
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {selectedNode.powerWatts !== undefined && (
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-300">القدرة</span>
                <div className="flex items-center gap-1" dir="ltr">
                  <button
                    type="button"
                    onClick={() =>
                      setNodes((prev) =>
                        prev.map((n) =>
                          n.id === selectedNode.id
                            ? { ...n, powerWatts: Math.max(50, (n.powerWatts ?? 500) - 250) }
                            : n
                        )
                      )
                    }
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-14 text-center font-mono-tech font-extrabold text-amber-300">
                    {selectedNode.powerWatts}W
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setNodes((prev) =>
                        prev.map((n) =>
                          n.id === selectedNode.id
                            ? { ...n, powerWatts: Math.min(25000, (n.powerWatts ?? 500) + 250) }
                            : n
                        )
                      )
                    }
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {(selectedNode.type === 'voltage_protector' ||
              selectedNode.type === 'phase_monitor' ||
              selectedNode.type === 'ats_home_elec') && (
              <div className="space-y-2 rounded-2xl bg-slate-900/70 border border-slate-700/80 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-300">أقل فولتية (فصل)</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    <button
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, minVoltage: Math.max(130, (n.minVoltage ?? 175) - 5) }
                              : n
                          )
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-12 text-center font-mono-tech font-extrabold text-amber-300">
                      {selectedNode.minVoltage ?? 175}V
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, minVoltage: Math.min(210, (n.minVoltage ?? 175) + 5) }
                              : n
                          )
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-300">أعلى فولتية (فصل)</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    <button
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, maxVoltage: Math.max(230, (n.maxVoltage ?? 250) - 5) }
                              : n
                          )
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-12 text-center font-mono-tech font-extrabold text-red-300">
                      {selectedNode.maxVoltage ?? 250}V
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, maxVoltage: Math.min(300, (n.maxVoltage ?? 250) + 5) }
                              : n
                          )
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {(selectedNode.type === 'grid_source' || selectedNode.type === 'solar_inverter') && (
              <div className="space-y-2 rounded-2xl bg-slate-900/70 border border-slate-700/80 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-300">فولتية المصدر</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    <button
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, voltage: Math.max(150, (n.voltage ?? 230) - 5) }
                              : n
                          )
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="w-12 text-center font-mono-tech font-extrabold text-sky-300">
                      {selectedNode.voltage ?? 230}V
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) =>
                            n.id === selectedNode.id
                              ? { ...n, voltage: Math.min(290, (n.voltage ?? 230) + 5) }
                              : n
                          )
                        )
                      }
                      className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1" dir="ltr">
                  {[165, 220, 265].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) => (n.id === selectedNode.id ? { ...n, voltage: v } : n))
                        )
                      }
                      className={`py-1 rounded-lg font-mono-tech text-[10px] font-bold cursor-pointer ${
                        (selectedNode.voltage ?? 230) === v
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {v}V
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(selectedNode.type === 'mcb_1p' ||
              selectedNode.type === 'mcb_2p' ||
              selectedNode.type === 'mcb_3p' ||
              selectedNode.type === 'rcbo_1p') && (
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-300">منحنى الفصل</span>
                <div className="flex items-center gap-1" dir="ltr">
                  {(['B', 'C', 'D'] as const).map((cv) => (
                    <button
                      key={cv}
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) => (n.id === selectedNode.id ? { ...n, tripCurve: cv } : n))
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg font-mono-tech text-[10.5px] font-bold cursor-pointer ${
                        (selectedNode.tripCurve ?? 'C') === cv
                          ? 'bg-orange-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {cv}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(selectedNode.type === 'rccb_2p' ||
              selectedNode.type === 'rccb_4p' ||
              selectedNode.type === 'rcbo_1p') && (
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-300">النوع</span>
                <div className="flex items-center gap-1" dir="ltr">
                  {(['AC', 'A'] as const).map((bt) => (
                    <button
                      key={bt}
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) => (n.id === selectedNode.id ? { ...n, breakerType: bt } : n))
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg font-mono-tech text-[10.5px] font-bold cursor-pointer ${
                        (selectedNode.breakerType ?? 'AC') === bt
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Type {bt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(selectedNode.type === 'contactor' ||
              selectedNode.type === 'relay' ||
              selectedNode.type === 'delay_timer') && (
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-300">فولتية الملف</span>
                <div className="flex items-center gap-1" dir="ltr">
                  {([24, 110, 220, 380] as const).map((cv) => (
                    <button
                      key={cv}
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) => (n.id === selectedNode.id ? { ...n, coilVoltage: cv } : n))
                        )
                      }
                      className={`px-1.5 py-1 rounded-lg font-mono-tech text-[10px] font-bold cursor-pointer ${
                        (selectedNode.coilVoltage ?? 220) === cv
                          ? 'bg-orange-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {cv}V
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedNode.type === 'relay' && (
              <div className="space-y-1.5 rounded-2xl bg-slate-900/70 border border-slate-700/80 p-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] text-slate-300">عدد الأرجل (Pin)</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    {([5, 8, 11] as const).map((pc) => (
                      <button
                        key={pc}
                        type="button"
                        onClick={() => {
                          const nextNode = { ...selectedNode, relayPins: pc };
                          const validIds = new Set(getNodeTerminals(nextNode).map((t) => t.id));
                          pushHistory();
                          setNodes((prev) =>
                            prev.map((n) => (n.id === selectedNode.id ? { ...n, relayPins: pc } : n))
                          );
                          setWires((prev) =>
                            prev.filter(
                              (w) =>
                                (w.fromNodeId !== selectedNode.id || validIds.has(w.fromTerminalId)) &&
                                (w.toNodeId !== selectedNode.id || validIds.has(w.toTerminalId))
                            )
                          );
                        }}
                        className={`px-2 py-1 rounded-lg font-mono-tech text-[10.5px] font-bold cursor-pointer ${
                          (selectedNode.relayPins ?? 5) === pc
                            ? 'bg-violet-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {pc} Pin
                      </button>
                    ))}
                  </div>
                </div>
                <div className="text-[10px] text-slate-400 leading-relaxed">
                  A1 و A2 للتغذية، وكل 3 نقاط إضافية = COM + NO + NC (5: مجموعة · 8: مجموعتين · 11: 3 مجموعات).
                </div>
              </div>
            )}

            {selectedNode.type === 'spd_2p' && (
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-300">جهد الحماية Uc</span>
                <div className="flex items-center gap-1" dir="ltr">
                  {[275, 320, 385].map((uc) => (
                    <button
                      key={uc}
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) => (n.id === selectedNode.id ? { ...n, voltage: uc } : n))
                        )
                      }
                      className={`px-2 py-1 rounded-lg font-mono-tech text-[10px] font-bold cursor-pointer ${
                        (selectedNode.voltage ?? 275) === uc
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {uc}V
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedNode.type === 'pilot_lamps' && (
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-300">لون المصباح</span>
                <div className="flex items-center gap-1.5">
                  {(
                    [
                      { id: 'green', label: 'أخضر', cls: 'bg-emerald-500' },
                      { id: 'red', label: 'أحمر', cls: 'bg-red-500' },
                      { id: 'yellow', label: 'أصفر', cls: 'bg-amber-400' },
                      { id: 'blue', label: 'أزرق', cls: 'bg-sky-400' },
                    ] as const
                  ).map((lc) => (
                    <button
                      key={lc.id}
                      type="button"
                      title={lc.label}
                      aria-label={lc.label}
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) => (n.id === selectedNode.id ? { ...n, lampColor: lc.id } : n))
                        )
                      }
                      className={`w-6 h-6 rounded-full cursor-pointer border-2 ${lc.cls} ${
                        (selectedNode.lampColor ?? 'green') === lc.id
                          ? 'border-white scale-110'
                          : 'border-slate-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {(selectedNode.delaySec !== undefined ||
              selectedNode.type === 'voltage_protector' ||
              selectedNode.type === 'delay_timer' ||
              ATS_CATALOG[selectedNode.type].category === 'ats') && (
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-300">
                  {selectedNode.type === 'voltage_protector'
                    ? 'تأخير التوصيل'
                    : ATS_CATALOG[selectedNode.type].category === 'ats'
                    ? 'تأخير التحويل'
                    : 'التأخير'}
                </span>
                <div className="flex items-center gap-1" dir="ltr">
                  <button
                    type="button"
                    onClick={() =>
                      setNodes((prev) =>
                        prev.map((n) => {
                          if (n.id !== selectedNode.id) return n;
                          const defD = ATS_CATALOG[n.type].category === 'ats' ? 3 : 5;
                          return { ...n, delaySec: Math.max(1, (n.delaySec ?? defD) - 1) };
                        })
                      )
                    }
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-12 text-center font-mono-tech font-extrabold text-sky-300">
                    {selectedNode.delaySec ?? (ATS_CATALOG[selectedNode.type].category === 'ats' ? 3 : 5)}s
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setNodes((prev) =>
                        prev.map((n) => {
                          if (n.id !== selectedNode.id) return n;
                          const defD = ATS_CATALOG[n.type].category === 'ats' ? 3 : 5;
                          return { ...n, delaySec: Math.min(60, (n.delaySec ?? defD) + 1) };
                        })
                      )
                    }
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {selectedNode.sensitivityMa !== undefined && (
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] text-slate-300">الحساسية</span>
                <div className="flex items-center gap-1" dir="ltr">
                  {[30, 100, 300].map((ma) => (
                    <button
                      key={ma}
                      type="button"
                      onClick={() =>
                        setNodes((prev) =>
                          prev.map((n) => (n.id === selectedNode.id ? { ...n, sensitivityMa: ma } : n))
                        )
                      }
                      className={`px-2 py-1 rounded-lg font-mono-tech text-[10.5px] font-bold cursor-pointer ${
                        selectedNode.sensitivityMa === ma ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {ma}mA
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedNode.powerWatts !== undefined && !ATS_CATALOG[selectedNode.type].isThreePhase && (
              <div className="grid grid-cols-3 gap-1">
                {(['L1', 'L2', 'L3'] as const).map((ph) => (
                  <button
                    key={ph}
                    type="button"
                    onClick={() =>
                      setNodes((prev) =>
                        prev.map((n) => (n.id === selectedNode.id ? { ...n, phase: ph } : n))
                      )
                    }
                    className={`py-1.5 rounded-lg font-mono-tech text-[10.5px] font-extrabold cursor-pointer ${
                      (selectedNode.phase ?? 'L1') === ph
                        ? 'bg-orange-600 text-white'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {ph}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Share Popover (actual files + Download PNG merged inside — no PDF or Copy) */}
      {showShareMenu && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setShowShareMenu(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl bg-white dark:bg-[#1a2230] border border-emerald-500/60 p-4 space-y-2.5 text-slate-900 dark:text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-300">مشاركة المشروع وتنزيله</span>
              <button
                type="button"
                onClick={() => setShowShareMenu(false)}
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowShareMenu(false);
                  void handleShareProjectFile();
                }}
                className="w-full py-2.5 px-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileJson className="w-4 h-4" />
                <span>مشاركة المشروع كملف (JSON)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowShareMenu(false);
                  void handleExportPng(true);
                }}
                className="w-full py-2.5 px-3 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>مشاركة اللوحة كصورة (PNG)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowShareMenu(false);
                  void handleExportPng(false);
                }}
                className="w-full py-2.5 px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4 text-sky-500 dark:text-sky-400" />
                <span>تنزيل المشروع كصورة</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Panel Size & Rails/Ducts Selector Modal */}
      {showSizeModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          onClick={() => setShowSizeModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#1a2230] border border-orange-500/70 p-4 space-y-3.5 text-xs text-slate-900 dark:text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-orange-600 dark:text-orange-300">أبعاد اللوحة والبليتة البرتقالية</span>
              <button
                type="button"
                onClick={() => setShowSizeModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {ATS_PANEL_SIZE_PRESETS.map((p) => {
                const active = panelWidthCm === p.widthCm && panelHeightCm === p.heightCm;
                return (
                  <button
                    key={p.labelAr}
                    type="button"
                    onClick={() => {
                      setPanelWidthCm(p.widthCm);
                      setPanelHeightCm(p.heightCm);
                    }}
                    className={`py-2.5 px-2 rounded-2xl font-extrabold border cursor-pointer ${
                      active
                        ? 'bg-orange-600 border-orange-400 text-white'
                        : 'bg-slate-100 border-slate-300 text-slate-800 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-200 hover:border-orange-500/70'
                    }`}
                  >
                    {p.labelAr}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">العرض (سم)</span>
                <InlineCalcInput
                  min={40}
                  max={110}
                  value={panelWidthCm}
                  onChangeValue={(v) => setPanelWidthCm(Math.max(40, Math.min(110, Number(v) || 60)))}
                  inputClassName="rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 pr-2.5 py-1.5 text-center font-mono-tech font-bold text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">الارتفاع (سم)</span>
                <InlineCalcInput
                  min={50}
                  max={120}
                  value={panelHeightCm}
                  onChangeValue={(v) => setPanelHeightCm(Math.max(50, Math.min(120, Number(v) || 70)))}
                  inputClassName="rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 pr-2.5 py-1.5 text-center font-mono-tech font-bold text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setShowDinRails((v) => !v)}
                className={`w-full py-2 px-3 rounded-xl flex items-center justify-between font-bold cursor-pointer border ${
                  showDinRails
                    ? 'bg-emerald-50 border-emerald-500/60 text-emerald-700 dark:bg-emerald-700/30 dark:text-emerald-200'
                    : 'bg-slate-100 border-slate-300 text-slate-500 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400'
                }`}
              >
                <span>سكك الجوزات (DIN Rails)</span>
                <span>{showDinRails ? 'مفعّل' : 'مخفي'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowWiringDucts((v) => !v)}
                className={`w-full py-2 px-3 rounded-xl flex items-center justify-between font-bold cursor-pointer border ${
                  showWiringDucts
                    ? 'bg-sky-50 border-sky-500/60 text-sky-700 dark:bg-sky-700/30 dark:text-sky-200'
                    : 'bg-slate-100 border-slate-300 text-slate-500 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-400'
                }`}
              >
                <span>دكتات تنظيم الأسلاك (Trunking)</span>
                <span>{showWiringDucts ? 'مفعّل' : 'مخفي'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fault Injection Drawer */}
      {showFaultMenu && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setShowFaultMenu(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl bg-white dark:bg-[#1a2230] border border-red-500/70 p-4 space-y-2.5 text-slate-900 dark:text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-red-600 dark:text-red-300">حقن أعطال للتدريب</span>
              <button
                type="button"
                onClick={() => setShowFaultMenu(false)}
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {(
              [
                { id: 'none', label: 'طبيعي (بدون عطل)' },
                { id: 'short_circuit', label: 'قصر كهربائي (شورت)' },
                { id: 'phase_loss', label: 'فقدان طور L1' },
                { id: 'overload', label: 'حمل زائد (180%)' },
                { id: 'ats_fault', label: 'تلف مفتاح ATS' },
                { id: 'interlock_fail', label: 'تعطّل الـ Interlock' },
              ] as { id: AtsFaultInjectionType; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => handleInjectFault(f.id)}
                className={`w-full py-2.5 px-3 rounded-xl text-xs font-extrabold text-right cursor-pointer ${
                  config.injectedFault === f.id
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-100 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Diagnostics / Errors List */}
      {showErrors && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setShowErrors(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[80vh] rounded-3xl bg-white dark:bg-[#1a2230] border border-orange-500/60 flex flex-col overflow-hidden text-slate-900 dark:text-white shadow-2xl"
          >
            <div className="p-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-sm font-extrabold text-orange-600 dark:text-orange-300">
                فحص الأخطاء ({simResult.issues.length})
              </span>
              <button
                type="button"
                onClick={() => setShowErrors(false)}
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y space-y-2">
              {simResult.issues.length === 0 ? (
                <div className="text-center py-6 text-emerald-600 dark:text-emerald-400 text-sm font-extrabold">
                  عاشت ايدك! الدائرة سليمة وما بيها أي خطأ.
                </div>
              ) : (
                simResult.issues.map((issue) => (
                  <button
                    key={issue.id}
                    type="button"
                    onClick={() => {
                      setShowErrors(false);
                      if (issue.targetNodeId) {
                        setSelectedNodeId(issue.targetNodeId);
                        sceneRef.current?.focusNode(issue.targetNodeId);
                      } else if (issue.targetWireId) {
                        setSelectedWireId(issue.targetWireId);
                        sceneRef.current?.focusWire(issue.targetWireId);
                      }
                    }}
                    className={`w-full text-right p-3 rounded-2xl border space-y-1 cursor-pointer ${
                      issue.severity === 'critical'
                        ? 'bg-red-50 dark:bg-red-950/50 border-red-400 dark:border-red-500/70'
                        : issue.severity === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-500/60'
                        : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">{issue.titleAr}</div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">{issue.reasonAr}</div>
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">الحل: {issue.fixAr}</div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Clear All Wires Confirmation Modal */}
      {showClearWiresConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          onClick={() => setShowClearWiresConfirm(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-3xl bg-white dark:bg-[#1a2230] border border-red-500/70 p-4 space-y-3 text-center text-slate-900 dark:text-white shadow-2xl"
          >
            <div className="w-11 h-11 rounded-2xl bg-red-100 dark:bg-red-600/20 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div className="text-sm font-extrabold text-slate-900 dark:text-white">هل تريد حذف جميع الأسلاك؟</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">سيتم حذف ({wires.length}) سلك من اللوحة ويمكنك التراجع لاحقاً.</div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  pushHistory();
                  setWires([]);
                  setSelectedWireId(null);
                  setPendingWireFrom(null);
                  setShowClearWiresConfirm(false);
                  showToast('تم حذف الأسلاك');
                }}
                className="py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-xs cursor-pointer"
              >
                حذف
              </button>
              <button
                type="button"
                onClick={() => setShowClearWiresConfirm(false)}
                className="py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-extrabold text-xs cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Templates & Quiz Selector */}
      {showTemplates && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setShowTemplates(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white dark:bg-[#1a2230] border border-orange-500/60 p-4 space-y-2.5 max-h-[82vh] min-h-0 overflow-y-auto overscroll-contain touch-pan-y text-slate-900 dark:text-white shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-orange-600 dark:text-orange-300">القوالب الجاهزة واختبار الكهربائي</span>
              <button
                type="button"
                onClick={() => setShowTemplates(false)}
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {ATS_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  const p = JSON.parse(JSON.stringify(tpl.payload)) as AtsSavedPayload;
                  pushHistory();
                  setTitleAr(p.titleAr);
                  setPanelWidthCm(p.panelWidthCm ?? 60);
                  setPanelHeightCm(p.panelHeightCm ?? 70);
                  setShowDinRails(p.showDinRails ?? false);
                  setShowWiringDucts(p.showWiringDucts ?? false);
                  setNodes(p.nodes);
                  setWires(p.wires);
                  setConfig({ ...DEFAULT_ATS_CONFIG, ...p.config });
                  setQuizMeta(p.quizMeta);
                  setShowTemplates(false);
                  showToast(`تم فتح ${tpl.titleAr}`);
                }}
                className="w-full text-right p-3 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-orange-500 cursor-pointer space-y-0.5"
              >
                <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  {tpl.isQuiz && <Trophy className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />}
                  <span>{tpl.titleAr}</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{tpl.subtitleAr}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* BOM / Materials Modal */}
      {showBomModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setShowBomModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[80vh] rounded-3xl bg-white dark:bg-[#1a2230] border border-emerald-500/60 flex flex-col overflow-hidden text-slate-900 dark:text-white shadow-2xl"
          >
            <div className="p-3 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-300">قائمة المواد التلقائية</span>
              <button
                type="button"
                onClick={() => setShowBomModal(false)}
                className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y space-y-1.5 text-xs">
              {bomItems.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                >
                  <span className="font-bold text-slate-900 dark:text-white">{item.nameAr}</span>
                  <span className="font-mono-tech font-extrabold text-emerald-600 dark:text-emerald-400">
                    {item.qty} {item.unitAr}
                  </span>
                </div>
              ))}
            </div>
            <div className="p-3 border-t border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={handleTransferBomToInventory}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-xs cursor-pointer"
              >
                نقل إلى جرد المواد
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Long-Press Tooltip + Full Details Modal (Section 8) */}
      <LongPressTooltip
        tooltip={tooltip}
        onDismiss={() => setTooltip(null)}
        onOpenDetails={(info) => setDetailsInfo(info)}
      />
      <ElementDetailsModal info={detailsInfo} onClose={() => setDetailsInfo(null)} />

      {/* Interactive 360° Component Turntable Inspector */}
      {inspect360Type && (
        <AtsPart360Modal
          type={inspect360Type}
          isDarkTheme={isDarkTheme}
          onClose={() => setInspect360Type(null)}
          onAddToPanel={(t) => handleAddElement(t)}
        />
      )}
    </div>
  );
};
