import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  FlipVertical2,
  Info,
  Maximize2,
  Minimize2,
  Plus,
  Redo2,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Unplug,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { getClassicElementDetailsAr } from './elementDetails';
import {
  CC_CATALOG,
  CC_CATEGORIES,
  getAbsolutePinPos,
  getAutoTag,
  getCatalogItem,
} from './catalog';
import {
  createInitialSimMemory,
  SimMemory,
  stepClassicControlSim,
} from './engine';
import { LadderPanel } from './LadderPanel';
import { CLASSIC_CONTROL_PRESETS } from './presets';
import { CCSymbolSvg } from './symbols';
import {
  CCCategory,
  CCComponentType,
  CCLadderRung,
  CCNode,
  CCProcessType,
  CCProjectData,
  CCSimResult,
  CCStandard,
  CCWire,
} from './types';

interface ClassicControlWorkspaceProps {
  externalSeed?: CCProjectData | null;
  isDarkTheme?: boolean;
  isSimRunning?: boolean;
  onStateSnapshot?: (data: CCProjectData) => void;
  onNotify?: (msg: string) => void;
}

const WIRE_PALETTE = [
  '#ffffff', // Off White
  '#ef4444', // L1 Red
  '#f59e0b', // L2 Amber
  '#3b82f6', // L3 Blue
  '#0ea5e9', // N Sky
  '#10b981', // PE Green
  '#ec4899', // DC+ Pink
  '#64748b', // Slate
];

const DEFAULT_LADDER: CCLadderRung[] = [
  {
    id: 'r_def_1',
    commentAr: 'تشغيل Q0.0 عند تغذية المدخل I0.0',
    inputs: [{ id: 'r_def_1_i0', kind: 'NO', address: 'I0.0' }],
    output: { id: 'r_def_1_o', kind: 'COIL', address: 'Q0.0' },
  },
];

function computeOrthoPath(
  p1: { x: number; y: number },
  p2: { x: number; y: number }
): string {
  const midY = (p1.y + p2.y) / 2;
  if (Math.abs(p1.x - p2.x) < 6) {
    return `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
  }
  return `M ${p1.x} ${p1.y} L ${p1.x} ${midY} L ${p2.x} ${midY} L ${p2.x} ${p2.y}`;
}

export const ClassicControlWorkspace: React.FC<ClassicControlWorkspaceProps> = ({
  externalSeed,
  isDarkTheme = true,
  isSimRunning: controlledSimRunning,
  onStateSnapshot,
  onNotify,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const initialPreset = CLASSIC_CONTROL_PRESETS[0];

  const [standard, setStandard] = useState<CCStandard>(externalSeed?.standard ?? 'IEC');
  const [nodes, setNodes] = useState<CCNode[]>(
    externalSeed?.nodes ??
      initialPreset.nodes.map((n) => ({
        ...n,
        state: { ...n.state },
        settings: { ...n.settings },
      }))
  );
  // Default all wires to pure white when off
  const [wires, setWires] = useState<CCWire[]>(
    (externalSeed?.wires ?? initialPreset.wires).map((w) => ({
      ...w,
      color: '#ffffff',
    }))
  );
  const [ladderRungs, setLadderRungs] = useState<CCLadderRung[]>(
    externalSeed?.ladderRungs ?? DEFAULT_LADDER
  );
  const [linkedProcess, setLinkedProcess] = useState<CCProcessType>(
    externalSeed?.linkedProcess ?? 'water_tank'
  );
  const [activePresetId, setActivePresetId] = useState<string | null>(
    externalSeed?.presetId ?? initialPreset.id
  );
  const [projectTitle, setProjectTitle] = useState<string>(
    externalSeed?.projectTitle ?? initialPreset.titleAr
  );

  // History stacks for Undo / Redo
  const [undoStack, setUndoStack] = useState<Array<{ nodes: CCNode[]; wires: CCWire[] }>>([]);
  const [redoStack, setRedoStack] = useState<Array<{ nodes: CCNode[]; wires: CCWire[] }>>([]);
  const cloneSnapshot = useCallback(
    () => ({
      nodes: nodes.map((n) => ({ ...n, state: { ...n.state }, settings: { ...n.settings } })),
      wires: wires.map((w) => ({ ...w })),
    }),
    [nodes, wires]
  );
  const pushUndo = useCallback(() => {
    setUndoStack((prev) => [...prev.slice(-19), cloneSnapshot()]);
    setRedoStack([]);
  }, [cloneSnapshot]);
  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r.slice(-19), cloneSnapshot()]);
    setNodes(last.nodes);
    setWires(last.wires);
    setUndoStack((prev) => prev.slice(0, -1));
  }, [undoStack, cloneSnapshot]);
  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u.slice(-19), cloneSnapshot()]);
    setNodes(next.nodes);
    setWires(next.wires);
    setRedoStack((prev) => prev.slice(0, -1));
  }, [redoStack, cloneSnapshot]);

  // View & UI state (palette hidden until user taps + icon)
  const [activeTab, setActiveTab] = useState<'schematic' | 'plc'>('schematic');
  const [showPalette, setShowPalette] = useState(false);
  const [paletteCat, setPaletteCat] = useState<CCCategory | 'all'>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [pendingPin, setPendingPin] = useState<{ nodeId: string; pinId: string } | null>(null);
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [paletteTooltip, setPaletteTooltip] = useState<{ label: string; x: number; y: number } | null>(null);
  const [elementMenuTab, setElementMenuTab] = useState<'control' | 'details' | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const canvasContainerRef = useRef<HTMLDivElement | null>(null);

  // Simulation runtime (controlled by the single master top header Play button when provided)
  const [internalSimRunning, setIsSimRunning] = useState(false);
  const isSimRunning = controlledSimRunning !== undefined ? controlledSimRunning : internalSimRunning;
  const [simResult, setSimResult] = useState<CCSimResult | null>(null);
  const simMemRef = useRef<SimMemory>(createInitialSimMemory());
  const audioCtxRef = useRef<AudioContext | null>(null);

  // Viewport transform (pan & pinch zoom-to-point)
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [view, setView] = useState<{ x: number; y: number; scale: number }>({
    x: 20,
    y: 12,
    scale: 0.9,
  });

  // Pointer/drag refs
  const dragRef = useRef<
    | { kind: 'pan'; startX: number; startY: number; origX: number; origY: number }
    | { kind: 'node'; nodeId: string; startWorldX: number; startWorldY: number; origX: number; origY: number; moved: boolean }
    | null
  >(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; midX: number; midY: number; origScale: number; origX: number; origY: number } | null>(null);

  // Latest refs for sim loop
  const nodesRef = useRef(nodes);
  const wiresRef = useRef(wires);
  const rungsRef = useRef(ladderRungs);
  nodesRef.current = nodes;
  wiresRef.current = wires;
  rungsRef.current = ladderRungs;

  // Clear selection/pending wires whenever simulation starts from the master Play button
  useEffect(() => {
    if (isSimRunning) {
      setSelectedNodeId(null);
      setSelectedWireId(null);
      setPendingPin(null);
      setElementMenuTab(null);
      unlockAndPlayTone(660, 0.06, 0.04);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSimRunning]);

  useEffect(() => {
    setElementMenuTab(null);
  }, [selectedNodeId]);

  // Unlock & play a short feedback tone using Web Audio API
  const unlockAndPlayTone = useCallback((freq = 740, dur = 0.08, vol = 0.06) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.value = vol;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
      return true;
    } catch {
      return false;
    }
  }, []);

  // Track real fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Fit circuit to screen
  const fitToScreen = useCallback(() => {
    const svg = svgRef.current;
    if (!svg || nodesRef.current.length === 0) {
      setView({ x: 20, y: 20, scale: 0.9 });
      return;
    }
    const rect = svg.getBoundingClientRect();
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const n of nodesRef.current) {
      const it = getCatalogItem(n.type);
      minX = Math.min(minX, n.x - 36);
      minY = Math.min(minY, n.y - 20);
      maxX = Math.max(maxX, n.x + it.width + 24);
      maxY = Math.max(maxY, n.y + it.height + 24);
    }
    const bw = Math.max(200, maxX - minX);
    const bh = Math.max(200, maxY - minY);
    const scale = Math.max(
      0.4,
      Math.min(1.25, Math.min((rect.width - 24) / bw, (rect.height - 24) / bh))
    );
    const x = (rect.width - bw * scale) / 2 - minX * scale;
    const y = (rect.height - bh * scale) / 2 - minY * scale;
    setView({ x, y, scale });
  }, []);

  // Fullscreen + Fit toggle handler (works both inside normal browsers and iframes)
  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && rootRef.current?.requestFullscreen) {
        await rootRef.current.requestFullscreen();
        setIsFullscreen(true);
        window.setTimeout(fitToScreen, 120);
        return;
      }
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
        window.setTimeout(fitToScreen, 120);
        return;
      }
    } catch {
      // Fallback gracefully inside iframes / webviews
    }
    // Toggle expanded view by hiding palette and fitting canvas
    setShowPalette((prev) => {
      const next = !prev;
      setIsFullscreen(!next);
      return next;
    });
    window.setTimeout(fitToScreen, 120);
    onNotify?.('تم ضبط حجم عرض المخطط ليملأ الشاشة');
  }, [fitToScreen, onNotify]);

  // Toggle sound with immediate confirmation chime
  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        unlockAndPlayTone(880, 0.09, 0.05);
        onNotify?.('تم تفعيل صوت الصفارة والتنبيهات');
      } else {
        onNotify?.('تم كتم الصوت');
      }
      return next;
    });
  }, [unlockAndPlayTone, onNotify]);

  // Apply external seed when user selects a preset or saved project from App.tsx
  const seedKeyRef = useRef<string>('');
  useEffect(() => {
    if (!externalSeed) return;
    const key = JSON.stringify({
      id: externalSeed.presetId,
      title: externalSeed.projectTitle,
      nc: externalSeed.nodes.length,
      wc: externalSeed.wires.length,
    });
    if (key === seedKeyRef.current) return;
    seedKeyRef.current = key;
    setStandard(externalSeed.standard ?? 'IEC');
    setNodes(
      externalSeed.nodes.map((n) => ({
        ...n,
        state: { ...n.state },
        settings: { ...n.settings },
      }))
    );
    setWires(externalSeed.wires.map((w) => ({ ...w, color: '#ffffff' })));
    setLadderRungs(externalSeed.ladderRungs ?? DEFAULT_LADDER);
    setLinkedProcess(externalSeed.linkedProcess ?? 'water_tank');
    setActivePresetId(externalSeed.presetId ?? null);
    setProjectTitle(externalSeed.projectTitle ?? 'مخطط Classic Control');
    setIsSimRunning(false);
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setPendingPin(null);
    simMemRef.current = createInitialSimMemory();
  }, [externalSeed]);

  // Emit snapshots for App.tsx Save
  useEffect(() => {
    onStateSnapshot?.({
      version: 2,
      standard,
      nodes,
      wires,
      ladderRungs,
      linkedProcess,
      presetId: activePresetId,
      projectTitle,
    });
  }, [standard, nodes, wires, ladderRungs, linkedProcess, activePresetId, projectTitle, onStateSnapshot]);

  // Real-time simulation loop (unified for Schematic, PLC, and Processes)
  useEffect(() => {
    if (!isSimRunning) {
      setSimResult(null);
      simMemRef.current = createInitialSimMemory();
      return;
    }
    const tick = () => {
      const res = stepClassicControlSim(
        nodesRef.current,
        wiresRef.current,
        rungsRef.current,
        simMemRef.current,
        0.1,
        true
      );
      setSimResult(res);
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [isSimRunning]);

  // Live buzzer beep when active
  useEffect(() => {
    if (!isSimRunning || !simResult?.buzzerActive || !soundEnabled) return;
    unlockAndPlayTone(880, 0.14, 0.055);
    const id = window.setInterval(() => unlockAndPlayTone(880, 0.14, 0.055), 550);
    return () => window.clearInterval(id);
  }, [isSimRunning, simResult?.buzzerActive, soundEnabled, unlockAndPlayTone]);

  useEffect(() => {
    const t = window.setTimeout(fitToScreen, 80);
    return () => window.clearTimeout(t);
  }, [activePresetId, fitToScreen]);

  const clientToWorld = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - view.x) / view.scale,
      y: (clientY - rect.top - view.y) / view.scale,
    };
  };

  const addComponent = (type: CCComponentType) => {
    pushUndo();
    const item = getCatalogItem(type);
    const rect = svgRef.current?.getBoundingClientRect();
    const center = rect
      ? clientToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2)
      : { x: 260, y: 260 };
    const newNode: CCNode = {
      id: `n_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      type,
      tag: getAutoTag(type, nodes),
      x: Math.round((center.x - item.width / 2) / 10) * 10,
      y: Math.round((center.y - item.height / 2) / 10) * 10,
      rotation: 0,
      state:
        type.startsWith('mcb') ||
        type === 'mccb_3p' ||
        type.startsWith('rccb') ||
        type === 'switch_fuse'
          ? { closed: true }
          : type === 'phase_failure'
          ? { phaseLost: 'none' }
          : type === 'selector_3' || type === 'cam_changeover'
          ? { pos: 1 }
          : type === 'toggle_spdt'
          ? { pos: 0 }
          : {},
      settings:
        type === 'timer_ton' || type === 'timer_tof' || type === 'timer_interval'
          ? { presetSec: 3 }
          : type === 'timer_star_delta'
          ? { presetSec: 4 }
          : type === 'timer_flash'
          ? { presetSec: 1 }
          : type === 'counter_up' || type === 'counter_down' || type === 'counter_up_down'
          ? { presetCount: 5 }
          : type === 'temp_controller'
          ? { tempSetC: 60 }
          : type === 'rccb_2p' || type === 'rccb_4p'
          ? { rcdMa: 30 }
          : type === 'ammeter'
          ? { ratedAmps: 4.5 }
          : type === 'lamp'
          ? { lampColor: 'green' }
          : type === 'flashing_lamp'
          ? { lampColor: 'amber' }
          : type === 'vfd'
          ? { vfdHz: 50 }
          : {},
    };
    setNodes((prev) => [...prev, newNode]);
    if (!isSimRunning) setSelectedNodeId(newNode.id);
    setPaletteTooltip(null);
  };

  const updateNode = (id: string, fn: (n: CCNode) => CCNode) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? fn(n) : n)));
  };

  const rotateNode = (id: string, deltaDeg: number) => {
    pushUndo();
    updateNode(id, (n) => ({
      ...n,
      rotation: (((n.rotation ?? 0) + deltaDeg) % 360 + 360) % 360,
    }));
  };

  const deleteNode = (id: string) => {
    pushUndo();
    setNodes((prev) => prev.filter((n) => n.id !== id));
    setWires((prev) => prev.filter((w) => w.fromNodeId !== id && w.toNodeId !== id));
    setSelectedNodeId(null);
  };

  const duplicateNode = (node: CCNode) => {
    pushUndo();
    const copy: CCNode = {
      ...node,
      id: `n_${Date.now()}`,
      tag: getAutoTag(node.type, nodes),
      x: node.x + 40,
      y: node.y + 40,
      state: { ...node.state },
      settings: { ...node.settings },
    };
    setNodes((prev) => [...prev, copy]);
    setSelectedNodeId(copy.id);
  };

  // Show PLC tab only when at least one PLC element exists in the circuit
  const hasPlcNode = useMemo(() => nodes.some((n) => n.type === 'plc_unit'), [nodes]);
  useEffect(() => {
    if (!hasPlcNode && activeTab === 'plc') {
      setActiveTab('schematic');
    }
  }, [hasPlcNode, activeTab]);

  // Interactive tap handler inside simulation mode (never selects the element!)
  const handleSimTap = (node: CCNode) => {
    if (!isSimRunning) return;
    if (
      node.type === 'mcb_1p' ||
      node.type === 'mcb_2p' ||
      node.type === 'mcb_3p' ||
      node.type === 'mcb_4p' ||
      node.type === 'mccb_3p' ||
      node.type === 'rccb_2p' ||
      node.type === 'rccb_4p' ||
      node.type === 'switch_fuse'
    ) {
      updateNode(node.id, (n) => ({
        ...n,
        state: { ...n.state, closed: !(n.state.closed !== false), tripped: false },
      }));
    } else if (
      node.type === 'selector_2' ||
      node.type === 'selector_key' ||
      node.type === 'toggle_spdt'
    ) {
      updateNode(node.id, (n) => ({
        ...n,
        state: { ...n.state, pos: (n.state.pos ?? 0) === 1 ? 0 : 1 },
      }));
    } else if (node.type === 'selector_3' || node.type === 'cam_changeover') {
      updateNode(node.id, (n) => ({
        ...n,
        state: { ...n.state, pos: ((n.state.pos ?? 1) + 1) % 3 },
      }));
    } else if (node.type === 'estop') {
      updateNode(node.id, (n) => ({
        ...n,
        state: { ...n.state, latched: !n.state.latched },
      }));
    } else if (node.type === 'overload') {
      updateNode(node.id, (n) => ({
        ...n,
        state: { ...n.state, tripped: !n.state.tripped },
      }));
    } else if (node.type === 'voltage_relay') {
      updateNode(node.id, (n) => ({
        ...n,
        state: { ...n.state, voltageFault: !n.state.voltageFault },
      }));
    } else if (node.type === 'level_relay') {
      updateNode(node.id, (n) => ({
        ...n,
        state: { ...n.state, levelFull: !n.state.levelFull },
      }));
    } else if (node.type === 'phase_failure') {
      const order: Array<'none' | 'L1' | 'L2' | 'L3'> = ['none', 'L1', 'L2', 'L3'];
      const idx = order.indexOf(node.state.phaseLost ?? 'none');
      const nextLost = order[(idx + 1) % order.length];
      updateNode(node.id, (n) => ({
        ...n,
        state: { ...n.state, phaseLost: nextLost },
      }));
      onNotify?.(
        nextLost === 'none'
          ? `${node.tag}: جميع الفازات سليمة`
          : `${node.tag}: محاكاة سقوط فيز ${nextLost}`
      );
    } else if (
      node.type === 'limit_switch' ||
      node.type === 'float_switch' ||
      node.type === 'pressure_switch' ||
      node.type === 'thermostat' ||
      node.type === 'flow_switch' ||
      node.type === 'proximity_no' ||
      node.type === 'proximity_nc' ||
      node.type === 'capacitive_sensor' ||
      node.type === 'reed_switch' ||
      node.type === 'photo_sensor' ||
      node.type === 'motion_pir' ||
      node.type === 'time_switch_24h' ||
      node.type === 'temp_controller'
    ) {
      updateNode(node.id, (n) => ({
        ...n,
        state: { ...n.state, triggered: !n.state.triggered },
      }));
    }
  };

  // Pin click to connect wires (defaults to pure white when off)
  const handlePinPointerDown = (e: React.PointerEvent, nodeId: string, pinId: string) => {
    e.stopPropagation();
    if (isSimRunning) return;
    setSelectedNodeId(null);
    setSelectedWireId(null);
    if (!pendingPin) {
      setPendingPin({ nodeId, pinId });
      return;
    }
    if (pendingPin.nodeId === nodeId && pendingPin.pinId === pinId) {
      setPendingPin(null);
      return;
    }
    const exists = wires.some(
      (w) =>
        (w.fromNodeId === pendingPin.nodeId &&
          w.fromPinId === pendingPin.pinId &&
          w.toNodeId === nodeId &&
          w.toPinId === pinId) ||
        (w.toNodeId === pendingPin.nodeId &&
          w.toPinId === pendingPin.pinId &&
          w.fromNodeId === nodeId &&
          w.fromPinId === pinId)
    );
    if (!exists) {
      pushUndo();
      setWires((prev) => [
        ...prev,
        {
          id: `w_${Date.now()}_${Math.floor(Math.random() * 999)}`,
          fromNodeId: pendingPin.nodeId,
          fromPinId: pendingPin.pinId,
          toNodeId: nodeId,
          toPinId: pinId,
          color: '#ffffff',
          thickness: 2.0,
        },
      ]);
    }
    setPendingPin(null);
  };

  // Canvas pointer handling (pan + zoom-to-point pinch)
  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchRef.current = {
        dist: Math.max(10, dist),
        midX: (pts[0].x + pts[1].x) / 2,
        midY: (pts[0].y + pts[1].y) / 2,
        origScale: view.scale,
        origX: view.x,
        origY: view.y,
      };
      dragRef.current = null;
      return;
    }
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setPendingPin(null);
    setPaletteTooltip(null);
    dragRef.current = {
      kind: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origX: view.x,
      origY: view.y,
    };
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pendingPin) {
      setCursorWorld(clientToWorld(e.clientX, e.clientY));
    }
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const rect = svgRef.current?.getBoundingClientRect();
      if (!rect) return;
      const ratio = dist / pinchRef.current.dist;
      const nextScale = Math.max(0.35, Math.min(2.6, pinchRef.current.origScale * ratio));
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      const anchorX =
        (pinchRef.current.midX - rect.left - pinchRef.current.origX) / pinchRef.current.origScale;
      const anchorY =
        (pinchRef.current.midY - rect.top - pinchRef.current.origY) / pinchRef.current.origScale;
      setView({
        scale: nextScale,
        x: midX - anchorX * nextScale,
        y: midY - anchorY * nextScale,
      });
      return;
    }
    const d = dragRef.current;
    if (!d) return;
    if (d.kind === 'pan') {
      setView((v) => ({
        ...v,
        x: d.origX + (e.clientX - d.startX),
        y: d.origY + (e.clientY - d.startY),
      }));
    } else if (d.kind === 'node') {
      const wPos = clientToWorld(e.clientX, e.clientY);
      const dx = wPos.x - d.startWorldX;
      const dy = wPos.y - d.startWorldY;
      if (Math.hypot(dx, dy) > 3) d.moved = true;
      updateNode(d.nodeId, (n) => ({
        ...n,
        x: d.origX + dx,
        y: d.origY + dy,
      }));
    }
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    dragRef.current = null;
    if (isSimRunning) {
      setNodes((prev) =>
        prev.some((n) => n.state.pressed)
          ? prev.map((n) => (n.state.pressed ? { ...n, state: { ...n.state, pressed: false } } : n))
          : prev
      );
    }
  };

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    const nextScale = Math.max(0.35, Math.min(2.6, view.scale * factor));
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const wx = (px - view.x) / view.scale;
    const wy = (py - view.y) / view.scale;
    setView({
      scale: nextScale,
      x: px - wx * nextScale,
      y: py - wy * nextScale,
    });
  };

  const filteredCatalog = useMemo(
    () =>
      paletteCat === 'all'
        ? CC_CATALOG
        : CC_CATALOG.filter((item) => item.category === paletteCat),
    [paletteCat]
  );

  const selectedNode = !isSimRunning ? nodes.find((n) => n.id === selectedNodeId) ?? null : null;
  const selectedWire = !isSimRunning ? wires.find((w) => w.id === selectedWireId) ?? null : null;

  // Unified adaptive toolbar buttons; ONLY Add Elements (+) uses the orange section accent
  const toolBtn = (active: boolean) =>
    `shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors text-slate-800 dark:text-white ${
      active
        ? 'bg-slate-200 dark:bg-[#22222a] border-slate-400 dark:border-white/60'
        : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
    }`;

  return (
    <div
      ref={rootRef}
      className="flex flex-col flex-1 min-h-0 bg-[#f1f5f9] dark:bg-[#000000] text-slate-900 dark:text-slate-100 select-none overflow-hidden"
    >
      {/* ================= TOP COMPACT TOOLBAR ================= */}
      <div className="shrink-0 z-30 bg-white dark:bg-[#070709] border-b border-slate-200 dark:border-zinc-800 px-2 py-1.5">
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar" dir="rtl">
          {/* 1. Add Elements Toggle (Section Color: Orange) */}
          <button
            type="button"
            onClick={() => setShowPalette((s) => !s)}
            title="إضافة العناصر"
            aria-label="إضافة العناصر"
            className={`shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors text-white ${
              showPalette
                ? 'bg-orange-500 border-orange-400'
                : 'bg-orange-600 hover:bg-orange-500 border-orange-500'
            }`}
          >
            <Plus className="w-4 h-4" />
          </button>

          {/* 2. Cancel Wire / Pin Selection (X button shown when a pin or wire is selected) */}
          {(pendingPin || selectedWireId) && !isSimRunning && (
            <button
              type="button"
              onClick={() => {
                setPendingPin(null);
                setCursorWorld(null);
                setSelectedWireId(null);
                onNotify?.('تم إلغاء تحديد السلك');
              }}
              title="إلغاء تحديد السلك"
              aria-label="إلغاء تحديد السلك"
              className="shrink-0 flex items-center justify-center w-8 h-8 rounded-xl border border-rose-400 bg-rose-600 hover:bg-rose-500 text-white cursor-pointer transition-colors animate-pulse"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* 3. Cut / Clear All Wires (moved right next to Add Elements) */}
          <button
            type="button"
            onClick={() => {
              if (wires.length === 0) return;
              pushUndo();
              setWires([]);
              onNotify?.('تم مسح جميع الأسلاك');
            }}
            title="حذف جميع الأسلاك"
            aria-label="حذف جميع الأسلاك"
            className={toolBtn(false)}
          >
            <Unplug className="w-4 h-4" />
          </button>

          {/* 3. Undo Step */}
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            title="تراجع خطوة"
            aria-label="تراجع خطوة"
            className={`${toolBtn(false)} disabled:opacity-35`}
          >
            <Undo2 className="w-4 h-4" />
          </button>

          {/* 4. Redo Step */}
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            title="تقدم خطوة"
            aria-label="تقدم خطوة"
            className={`${toolBtn(false)} disabled:opacity-35`}
          >
            <Redo2 className="w-4 h-4" />
          </button>

          {/* 5. Fullscreen / Fit (working!) */}
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            title={isFullscreen ? 'إنهاء ملء الشاشة' : 'تكبير الشاشة'}
            aria-label="تكبير الشاشة"
            className={toolBtn(isFullscreen)}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* 6. Sound Toggle (working Web Audio unlock!) */}
          <button
            type="button"
            onClick={handleToggleSound}
            title={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
            aria-label="تشغيل الصوت"
            className={toolBtn(soundEnabled)}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <span className="shrink-0 w-px h-5 bg-slate-200 dark:bg-zinc-800 mx-0.5" />

          {/* 7. IEC / NEMA Switch */}
          <div className="shrink-0 flex items-center rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-[#0d0d10] p-0.5 text-[10px] font-extrabold">
            {(['IEC', 'NEMA'] as CCStandard[]).map((std) => (
              <button
                key={std}
                type="button"
                onClick={() => setStandard(std)}
                className={`px-2 py-1 rounded-lg cursor-pointer ${
                  standard === std ? 'bg-orange-500 text-white' : 'text-slate-600 dark:text-white/75'
                }`}
              >
                {std}
              </button>
            ))}
          </div>

          {/* 8. Mode Tabs: Schematic | PLC (only shown when a PLC element is in the circuit) */}
          {hasPlcNode && (
            <div className="shrink-0 flex items-center rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-[#0d0d10] p-0.5 text-[10.5px] font-extrabold">
              <button
                type="button"
                onClick={() => setActiveTab('schematic')}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer ${
                  activeTab === 'schematic' ? 'bg-orange-500 text-white' : 'text-slate-600 dark:text-white/80'
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>المخطط</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('plc')}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg cursor-pointer ${
                  activeTab === 'plc' ? 'bg-orange-500 text-white' : 'text-slate-600 dark:text-white/80'
                }`}
              >
                <Cpu className="w-3 h-3" />
                <span>PLC</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ================= HORIZONTAL SYMBOL-ONLY COMPONENT STRIP ================= */}
      {showPalette && activeTab === 'schematic' && (
        <div
          className="shrink-0 z-20 bg-white dark:bg-[#0e0e11] border-b border-slate-200 dark:border-slate-800 px-2 py-1.5 space-y-1.5"
          dir="rtl"
        >
          {/* Category Filter Pills */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setPaletteCat('all')}
              className={`shrink-0 px-2.5 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer border ${
                paletteCat === 'all'
                  ? 'bg-orange-500 border-orange-400 text-white'
                  : 'bg-slate-50 dark:bg-transparent border-slate-300 dark:border-slate-700 text-slate-700 dark:text-white/80'
              }`}
            >
              الكل
            </button>
            {CC_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setPaletteCat(c.id)}
                className={`shrink-0 px-2.5 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer border ${
                  paletteCat === c.id
                    ? 'bg-orange-500 border-orange-400 text-white'
                    : 'bg-slate-50 dark:bg-transparent border-slate-300 dark:border-slate-700 text-slate-700 dark:text-white/80'
                }`}
              >
                {c.shortAr}
              </button>
            ))}
          </div>

          {/* Horizontal Scrollable Symbol-Only Items (long press shows Arabic name!) */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {filteredCatalog.map((item) => {
              const previewNode: CCNode = {
                id: `preview_${item.type}`,
                type: item.type,
                tag: item.iecCode,
                x: 0,
                y: 0,
                state:
                  item.type.startsWith('mcb') ||
                  item.type === 'mccb_3p' ||
                  item.type.startsWith('rccb') ||
                  item.type === 'switch_fuse'
                    ? { closed: true }
                    : {},
                settings:
                  item.type === 'lamp'
                    ? { lampColor: 'green' }
                    : item.type === 'flashing_lamp'
                    ? { lampColor: 'amber' }
                    : {},
              };
              const pad = 12;
              return (
                <button
                  key={item.type}
                  type="button"
                  title={item.nameAr}
                  aria-label={item.nameAr}
                  onPointerDown={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
                    longPressTimerRef.current = window.setTimeout(() => {
                      setPaletteTooltip({
                        label: item.nameAr,
                        x: rect.left + rect.width / 2,
                        y: rect.bottom + 6,
                      });
                    }, 380);
                  }}
                  onPointerUp={() => {
                    if (longPressTimerRef.current) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onPointerLeave={() => {
                    if (longPressTimerRef.current) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                    setPaletteTooltip(null);
                  }}
                  onClick={() => addComponent(item.type)}
                  className="shrink-0 w-12 h-12 rounded-xl bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-slate-700/90 hover:border-orange-400 active:bg-orange-500/20 flex items-center justify-center p-1 cursor-pointer transition-colors"
                >
                  <svg
                    viewBox={`${-pad} ${-pad / 2} ${item.width + pad * 2} ${item.height + pad}`}
                    className="w-full h-full pointer-events-none"
                  >
                    <CCSymbolSvg
                      node={previewNode}
                      standard={standard}
                      sim={null}
                      isDark={isDarkTheme}
                    />
                  </svg>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Long-Press Floating Name Tooltip */}
      {paletteTooltip && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(window.innerWidth - 90, Math.max(90, paletteTooltip.x)),
            top: paletteTooltip.y,
            transform: 'translateX(-50%)',
          }}
          className="z-[150] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-orange-400/70 text-slate-900 dark:text-white text-[11px] font-bold shadow-xl pointer-events-none whitespace-nowrap"
        >
          {paletteTooltip.label}
        </div>
      )}

      {/* ================= MAIN CONTENT AREA ================= */}
      {activeTab === 'plc' && hasPlcNode ? (
        <LadderPanel
          rungs={ladderRungs}
          onChangeRungs={setLadderRungs}
          sim={simResult}
          isSimRunning={isSimRunning}
          onToggleSim={() => setIsSimRunning((r) => !r)}
        />
      ) : (
        <div ref={canvasContainerRef} className="relative flex-1 min-h-0 overflow-hidden">
          {/* SVG Schematic Canvas */}
          <svg
            ref={svgRef}
            className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
            style={{
              backgroundColor: isDarkTheme ? '#000000' : '#f8fafc',
              backgroundImage: isDarkTheme
                ? 'radial-gradient(circle, rgba(148,163,184,0.14) 1px, transparent 1px)'
                : 'radial-gradient(circle, rgba(100,116,139,0.22) 1px, transparent 1px)',
              backgroundSize: `${22 * view.scale}px ${22 * view.scale}px`,
              backgroundPosition: `${view.x}px ${view.y}px`,
            }}
            onPointerDown={handleSvgPointerDown}
            onPointerMove={handleSvgPointerMove}
            onPointerUp={handleSvgPointerUp}
            onPointerCancel={handleSvgPointerUp}
            onWheel={handleWheel}
          >
            <g transform={`translate(${view.x}, ${view.y}) scale(${view.scale})`}>
              {/* Wires — dark slate in Light Mode, pure white in Dark Mode when OFF, source color when LIVE */}
              {wires.map((wire) => {
                const fromNode = nodes.find((n) => n.id === wire.fromNodeId);
                const toNode = nodes.find((n) => n.id === wire.toNodeId);
                if (!fromNode || !toNode) return null;
                const p1 = getAbsolutePinPos(fromNode, wire.fromPinId);
                const p2 = getAbsolutePinPos(toNode, wire.toPinId);
                const d = computeOrthoPath(p1, p2);
                const wState = simResult?.wireState[wire.id];
                const isLive = Boolean(isSimRunning && wState?.energized);
                const strokeColor = isLive ? wState!.color : isDarkTheme ? '#f8fafc' : '#1e293b';
                const isSel = !isSimRunning && selectedWireId === wire.id;
                return (
                  <g
                    key={wire.id}
                    onPointerDown={(e) => {
                      if (isSimRunning) return;
                      e.stopPropagation();
                      setPendingPin(null);
                      setSelectedNodeId(null);
                      setSelectedWireId(wire.id);
                    }}
                    className={isSimRunning ? '' : 'cursor-pointer'}
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                    {isLive && (
                      <path
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={(wire.thickness ?? 2.0) + 4}
                        opacity={0.3}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                    <path
                      d={d}
                      fill="none"
                      stroke={isSel ? '#f97316' : strokeColor}
                      strokeWidth={(wire.thickness ?? 2.0) + (isSel ? 1.2 : isLive ? 0.5 : 0)}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={isLive ? 1 : 0.9}
                    />
                  </g>
                );
              })}

              {/* Pending Wire Preview */}
              {pendingPin && cursorWorld && (() => {
                const src = nodes.find((n) => n.id === pendingPin.nodeId);
                if (!src) return null;
                const p1 = getAbsolutePinPos(src, pendingPin.pinId);
                return (
                  <path
                    d={computeOrthoPath(p1, cursorWorld)}
                    fill="none"
                    stroke="#f97316"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    pointerEvents="none"
                  />
                );
              })()}

              {/* Components */}
              {nodes.map((node) => {
                const item = getCatalogItem(node.type);
                const isSel = !isSimRunning && selectedNodeId === node.id;
                const rot = node.rotation ?? 0;
                const cx = item.width / 2;
                const cy = item.height / 2;
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setPendingPin(null);
                      setSelectedWireId(null);
                      if (isSimRunning) {
                        // NEVER select in simulation mode — only operate!
                        setSelectedNodeId(null);
                        if (
                          node.type === 'pb_no' ||
                          node.type === 'pb_nc' ||
                          node.type === 'pb_double' ||
                          node.type === 'pb_illuminated' ||
                          node.type === 'foot_switch'
                        ) {
                          updateNode(node.id, (n) => ({
                            ...n,
                            state: { ...n.state, pressed: true },
                          }));
                        }
                        return;
                      }
                      setSelectedNodeId(node.id);
                      const wp = clientToWorld(e.clientX, e.clientY);
                      dragRef.current = {
                        kind: 'node',
                        nodeId: node.id,
                        startWorldX: wp.x,
                        startWorldY: wp.y,
                        origX: node.x,
                        origY: node.y,
                        moved: false,
                      };
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isSimRunning) handleSimTap(node);
                    }}
                    className="cursor-pointer"
                  >
                    <g transform={rot ? `rotate(${rot} ${cx} ${cy})` : undefined}>
                      {/* Transparent hitbox for easy mobile tapping */}
                      <rect
                        x={-2}
                        y={-2}
                        width={item.width + 4}
                        height={item.height + 4}
                        fill="transparent"
                      />
                      <CCSymbolSvg
                        node={node}
                        standard={standard}
                        sim={simResult}
                        selected={isSel}
                        isDark={isDarkTheme}
                      />
                      {/* Connection Pins */}
                      {item.pins.map((pin) => {
                        const isPending =
                          pendingPin?.nodeId === node.id && pendingPin.pinId === pin.id;
                        const pinLive =
                          isSimRunning &&
                          Boolean(simResult?.pinPotential[`${node.id}:${pin.id}`]?.size);
                        return (
                          <g
                            key={pin.id}
                            onPointerDown={(e) => handlePinPointerDown(e, node.id, pin.id)}
                          >
                            <circle cx={pin.x} cy={pin.y} r={10} fill="transparent" />
                            {isPending && (
                              <circle
                                cx={pin.x}
                                cy={pin.y}
                                r={6}
                                fill="none"
                                stroke="#f97316"
                                strokeWidth={2.4}
                              >
                                <animate
                                  attributeName="r"
                                  values="5;14;5"
                                  dur="1.05s"
                                  repeatCount="indefinite"
                                />
                                <animate
                                  attributeName="opacity"
                                  values="1;0.05;1"
                                  dur="1.05s"
                                  repeatCount="indefinite"
                                />
                              </circle>
                            )}
                            <circle
                              cx={pin.x}
                              cy={pin.y}
                              r={isPending ? 5.2 : 3.4}
                              fill={
                                isPending
                                  ? '#f97316'
                                  : pinLive
                                  ? '#22c55e'
                                  : isDarkTheme
                                  ? '#000000'
                                  : '#ffffff'
                              }
                              stroke={
                                isPending ? '#fff' : pinLive ? '#86efac' : isDarkTheme ? '#cbd5e1' : '#334155'
                              }
                              strokeWidth={1.4}
                            />
                          </g>
                        );
                      })}
                    </g>
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Compact Floating Element Options Popover — Anchored Directly Near the Selected Element */}
          {selectedNode && !isSimRunning && (() => {
            const item = getCatalogItem(selectedNode.type);
            const details = getClassicElementDetailsAr(item);
            const cw = canvasContainerRef.current?.clientWidth ?? 380;
            const ch = canvasContainerRef.current?.clientHeight ?? 600;
            const centerScreenX = view.x + (selectedNode.x + item.width / 2) * view.scale;
            const topScreenY = view.y + selectedNode.y * view.scale;
            const bottomScreenY = view.y + (selectedNode.y + item.height) * view.scale;
            const popW = elementMenuTab ? Math.min(280, cw - 16) : 230;
            const clampedLeft = Math.max(8, Math.min(cw - popW - 8, centerScreenX - popW / 2));
            const placeBelow = topScreenY < (elementMenuTab ? 290 : 72);
            const anchorTop = placeBelow
              ? Math.min(ch - 56, Math.max(8, bottomScreenY + 12))
              : Math.max(8, Math.min(ch - 56, topScreenY - 12));

            const isBreaker =
              selectedNode.type === 'mcb_1p' ||
              selectedNode.type === 'mcb_2p' ||
              selectedNode.type === 'mcb_3p' ||
              selectedNode.type === 'mcb_4p' ||
              selectedNode.type === 'mccb_3p' ||
              selectedNode.type === 'rccb_2p' ||
              selectedNode.type === 'rccb_4p' ||
              selectedNode.type === 'switch_fuse';
            const isPushBtn =
              selectedNode.type === 'pb_no' ||
              selectedNode.type === 'pb_nc' ||
              selectedNode.type === 'pb_double' ||
              selectedNode.type === 'pb_illuminated' ||
              selectedNode.type === 'foot_switch';
            const isToggle2 =
              selectedNode.type === 'selector_2' ||
              selectedNode.type === 'selector_key' ||
              selectedNode.type === 'toggle_spdt';
            const isToggle3 =
              selectedNode.type === 'selector_3' || selectedNode.type === 'cam_changeover';
            const isSensorToggle =
              selectedNode.type === 'limit_switch' ||
              selectedNode.type === 'float_switch' ||
              selectedNode.type === 'pressure_switch' ||
              selectedNode.type === 'thermostat' ||
              selectedNode.type === 'flow_switch' ||
              selectedNode.type === 'proximity_no' ||
              selectedNode.type === 'proximity_nc' ||
              selectedNode.type === 'capacitive_sensor' ||
              selectedNode.type === 'reed_switch' ||
              selectedNode.type === 'photo_sensor' ||
              selectedNode.type === 'motion_pir' ||
              selectedNode.type === 'time_switch_24h' ||
              selectedNode.type === 'temp_controller';

            return (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                style={{
                  left: clampedLeft,
                  top: anchorTop,
                  width: popW,
                  transform: placeBelow ? 'translateY(0)' : 'translateY(-100%)',
                }}
                className="absolute z-30 flex flex-col gap-1.5 pointer-events-auto"
                dir="rtl"
              >
                {/* Main compact icon bar: Delete · Copy · Rotate 90° · Rotate 180° · Expand Arrow */}
                <div className="flex items-center justify-between gap-1 bg-white/95 dark:bg-[#0e0e11]/95 backdrop-blur border border-orange-400/75 rounded-2xl px-1.5 py-1.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => deleteNode(selectedNode.id)}
                    title="حذف"
                    aria-label="حذف العنصر"
                    className="w-8 h-8 rounded-xl bg-rose-500/15 dark:bg-rose-500/20 border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateNode(selectedNode)}
                    title="نسخ"
                    aria-label="نسخ العنصر"
                    className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white hover:border-orange-400 flex items-center justify-center cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => rotateNode(selectedNode.id, 90)}
                    title="تدوير 90°"
                    aria-label="تدوير 90 درجة"
                    className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white hover:border-orange-400 hover:text-orange-500 flex items-center justify-center cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => rotateNode(selectedNode.id, 180)}
                    title="تدوير 180°"
                    aria-label="تدوير 180 درجة"
                    className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white hover:border-orange-400 hover:text-orange-500 flex items-center justify-center cursor-pointer"
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setElementMenuTab((t) => (t ? null : 'control'))
                    }
                    title={elementMenuTab ? 'إغلاق القوائم' : 'فتح قائمتي التحكم والتفاصيل'}
                    aria-label={elementMenuTab ? 'إغلاق القوائم' : 'فتح قائمتي التحكم والتفاصيل'}
                    className={`w-8 h-8 rounded-xl border flex items-center justify-center cursor-pointer ${
                      elementMenuTab
                        ? 'bg-orange-500 border-orange-400 text-white'
                        : 'bg-slate-100 dark:bg-[#000000] border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white hover:border-orange-400'
                    }`}
                  >
                    {elementMenuTab ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Expanded Control & Details Menus */}
                {elementMenuTab && (
                  <div className="bg-white/98 dark:bg-[#0e0e11]/98 backdrop-blur border border-orange-400/60 rounded-2xl p-2.5 shadow-2xl space-y-2 max-h-[min(52vh,260px)] overflow-y-auto text-[11px] text-slate-900 dark:text-white">
                    <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-[#000000] p-0.5 rounded-xl border border-slate-200 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => setElementMenuTab('control')}
                        className={`flex items-center justify-center gap-1 py-1.5 rounded-lg font-extrabold cursor-pointer ${
                          elementMenuTab === 'control'
                            ? 'bg-orange-500 text-white'
                            : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <SlidersHorizontal className="w-3 h-3" />
                        <span>التحكم</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setElementMenuTab('details')}
                        className={`flex items-center justify-center gap-1 py-1.5 rounded-lg font-extrabold cursor-pointer ${
                          elementMenuTab === 'details'
                            ? 'bg-orange-500 text-white'
                            : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Info className="w-3 h-3" />
                        <span>التفاصيل</span>
                      </button>
                    </div>

                    {elementMenuTab === 'control' ? (
                      <div className="space-y-2">
                        <label className="flex items-center justify-between gap-2 font-bold text-slate-800 dark:text-white/85">
                          <span>الاسم / التاج:</span>
                          <input
                            type="text"
                            value={selectedNode.tag}
                            onChange={(e) =>
                              updateNode(selectedNode.id, (n) => ({ ...n, tag: e.target.value }))
                            }
                            className="w-24 px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 font-mono font-bold text-center text-slate-900 dark:text-white"
                          />
                        </label>

                        {/* Interactive Direct State Controls from Options Menu */}
                        {isBreaker && (
                          <button
                            type="button"
                            onClick={() =>
                              updateNode(selectedNode.id, (n) => ({
                                ...n,
                                state: {
                                  ...n.state,
                                  closed: !(n.state.closed !== false),
                                  tripped: false,
                                },
                              }))
                            }
                            className={`w-full py-1.5 rounded-xl font-extrabold border cursor-pointer ${
                              selectedNode.state.closed !== false
                                ? 'bg-emerald-600/25 border-emerald-500/60 text-emerald-300'
                                : 'bg-rose-600/25 border-rose-500/60 text-rose-300'
                            }`}
                          >
                            {selectedNode.state.closed !== false
                              ? 'الحالة: مغلق (ON) — اضغط للفتح'
                              : 'الحالة: مفتوح (OFF) — اضغط للإغلاق'}
                          </button>
                        )}
                        {isPushBtn && (
                          <button
                            type="button"
                            onClick={() =>
                              updateNode(selectedNode.id, (n) => ({
                                ...n,
                                state: { ...n.state, pressed: !n.state.pressed },
                              }))
                            }
                            className={`w-full py-1.5 rounded-xl font-extrabold border cursor-pointer ${
                              selectedNode.state.pressed
                                ? 'bg-orange-500 border-orange-400 text-white'
                                : 'bg-slate-100 dark:bg-[#000000] border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-white'
                            }`}
                          >
                            {selectedNode.state.pressed ? 'تحرير الزر' : 'كبس الزر'}
                          </button>
                        )}
                        {isToggle2 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateNode(selectedNode.id, (n) => ({
                                ...n,
                                state: { ...n.state, pos: (n.state.pos ?? 0) === 1 ? 0 : 1 },
                              }))
                            }
                            className="w-full py-1.5 rounded-xl font-extrabold border bg-sky-600/20 border-sky-500/50 text-sky-200 cursor-pointer"
                          >
                            الوضعية الحالية: {(selectedNode.state.pos ?? 0) === 1 ? '1 (ON)' : '0 (OFF)'} — تبديل
                          </button>
                        )}
                        {isToggle3 && (
                          <div className="grid grid-cols-3 gap-1">
                            {[0, 1, 2].map((p) => (
                              <button
                                key={p}
                                type="button"
                                onClick={() =>
                                  updateNode(selectedNode.id, (n) => ({
                                    ...n,
                                    state: { ...n.state, pos: p },
                                  }))
                                }
                                className={`py-1.5 rounded-lg font-extrabold border cursor-pointer ${
                                  (selectedNode.state.pos ?? 1) === p
                                    ? 'bg-orange-500 border-orange-400 text-white'
                                    : 'bg-slate-100 dark:bg-[#000000] border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-zinc-300'
                                }`}
                              >
                                {p === 0 ? 'I' : p === 1 ? '0' : 'II'}
                              </button>
                            ))}
                          </div>
                        )}
                        {selectedNode.type === 'estop' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateNode(selectedNode.id, (n) => ({
                                ...n,
                                state: { ...n.state, latched: !n.state.latched },
                              }))
                            }
                            className={`w-full py-1.5 rounded-xl font-extrabold border cursor-pointer ${
                              selectedNode.state.latched
                                ? 'bg-rose-600 border-rose-400 text-white'
                                : 'bg-slate-100 dark:bg-[#000000] border-slate-300 dark:border-zinc-700 text-slate-800 dark:text-zinc-200'
                            }`}
                          >
                            {selectedNode.state.latched ? 'مقفول طوارئ — تحرير' : 'تفعيل قفل الطوارئ'}
                          </button>
                        )}
                        {selectedNode.type === 'overload' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateNode(selectedNode.id, (n) => ({
                                ...n,
                                state: { ...n.state, tripped: !n.state.tripped },
                              }))
                            }
                            className={`w-full py-1.5 rounded-xl font-extrabold border cursor-pointer ${
                              selectedNode.state.tripped
                                ? 'bg-rose-600 border-rose-400 text-white'
                                : 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300'
                            }`}
                          >
                            {selectedNode.state.tripped ? 'مفصول حرارياً — إعادة ضبط' : 'محاكاة فصل حراري (Trip)'}
                          </button>
                        )}
                        {selectedNode.type === 'voltage_relay' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateNode(selectedNode.id, (n) => ({
                                ...n,
                                state: { ...n.state, voltageFault: !n.state.voltageFault },
                              }))
                            }
                            className="w-full py-1.5 rounded-xl font-extrabold border bg-amber-600/20 border-amber-500/50 text-amber-200 cursor-pointer"
                          >
                            {selectedNode.state.voltageFault ? 'إلغاء عطل الجهد' : 'محاكاة عطل جهد'}
                          </button>
                        )}
                        {selectedNode.type === 'level_relay' && (
                          <button
                            type="button"
                            onClick={() =>
                              updateNode(selectedNode.id, (n) => ({
                                ...n,
                                state: { ...n.state, levelFull: !n.state.levelFull },
                              }))
                            }
                            className="w-full py-1.5 rounded-xl font-extrabold border bg-sky-600/20 border-sky-500/50 text-sky-200 cursor-pointer"
                          >
                            {selectedNode.state.levelFull ? 'الخزان: ممتلئ — تفريغ' : 'الخزان: فارغ — ملء'}
                          </button>
                        )}
                        {selectedNode.type === 'phase_failure' && (
                          <div className="grid grid-cols-4 gap-1">
                            {(['none', 'L1', 'L2', 'L3'] as const).map((ph) => (
                              <button
                                key={ph}
                                type="button"
                                onClick={() =>
                                  updateNode(selectedNode.id, (n) => ({
                                    ...n,
                                    state: { ...n.state, phaseLost: ph },
                                  }))
                                }
                                className={`py-1 rounded-lg font-bold border cursor-pointer text-[10px] ${
                                  (selectedNode.state.phaseLost ?? 'none') === ph
                                    ? 'bg-orange-500 border-orange-400 text-white'
                                    : 'bg-[#000000] border-zinc-700 text-zinc-300'
                                }`}
                              >
                                {ph === 'none' ? 'سليم' : ph}
                              </button>
                            ))}
                          </div>
                        )}
                        {isSensorToggle && (
                          <button
                            type="button"
                            onClick={() =>
                              updateNode(selectedNode.id, (n) => ({
                                ...n,
                                state: { ...n.state, triggered: !n.state.triggered },
                              }))
                            }
                            className={`w-full py-1.5 rounded-xl font-extrabold border cursor-pointer ${
                              selectedNode.state.triggered
                                ? 'bg-emerald-600 border-emerald-400 text-white'
                                : 'bg-[#000000] border-zinc-700 text-zinc-200'
                            }`}
                          >
                            {selectedNode.state.triggered ? 'الحساس: مفعّل — إلغاء' : 'تفعيل الحساس'}
                          </button>
                        )}

                        {(selectedNode.type === 'timer_ton' ||
                          selectedNode.type === 'timer_tof' ||
                          selectedNode.type === 'timer_flash' ||
                          selectedNode.type === 'timer_interval' ||
                          selectedNode.type === 'timer_star_delta') && (
                          <label className="flex items-center justify-between gap-2 font-bold text-slate-800 dark:text-white/85">
                            <span>الزمن (ثانية):</span>
                            <input
                              type="number"
                              min={0.5}
                              max={60}
                              step={0.5}
                              value={selectedNode.settings.presetSec ?? 3}
                              onChange={(e) =>
                                updateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  settings: { ...n.settings, presetSec: Number(e.target.value) },
                                }))
                              }
                              className="w-16 px-1.5 py-1 rounded-lg bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 font-mono text-center text-slate-900 dark:text-white"
                            />
                          </label>
                        )}
                        {(selectedNode.type === 'counter_up' ||
                          selectedNode.type === 'counter_down' ||
                          selectedNode.type === 'counter_up_down') && (
                          <label className="flex items-center justify-between gap-2 font-bold text-white/85">
                            <span>العدد المضبوط:</span>
                            <input
                              type="number"
                              min={1}
                              max={999}
                              step={1}
                              value={selectedNode.settings.presetCount ?? 5}
                              onChange={(e) =>
                                updateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  settings: {
                                    ...n.settings,
                                    presetCount: Math.max(1, Number(e.target.value)),
                                  },
                                }))
                              }
                              className="w-16 px-1.5 py-1 rounded-lg bg-[#000000] border border-zinc-700 font-mono text-center text-white"
                            />
                          </label>
                        )}
                        {selectedNode.type === 'temp_controller' && (
                          <label className="flex items-center justify-between gap-2 font-bold text-white/85">
                            <span>الحرارة (°C):</span>
                            <input
                              type="number"
                              min={-40}
                              max={400}
                              step={5}
                              value={selectedNode.settings.tempSetC ?? 60}
                              onChange={(e) =>
                                updateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  settings: { ...n.settings, tempSetC: Number(e.target.value) },
                                }))
                              }
                              className="w-16 px-1.5 py-1 rounded-lg bg-[#000000] border border-zinc-700 font-mono text-center text-white"
                            />
                          </label>
                        )}
                        {(selectedNode.type === 'rccb_2p' || selectedNode.type === 'rccb_4p') && (
                          <label className="flex items-center justify-between gap-2 font-bold text-white/85">
                            <span>حساسية التسريب:</span>
                            <select
                              value={selectedNode.settings.rcdMa ?? 30}
                              onChange={(e) =>
                                updateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  settings: { ...n.settings, rcdMa: Number(e.target.value) },
                                }))
                              }
                              className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#000000] border border-slate-300 dark:border-zinc-700 font-mono text-[10px] font-bold text-slate-900 dark:text-white"
                            >
                              <option value={30}>30mA</option>
                              <option value={100}>100mA</option>
                              <option value={300}>300mA</option>
                            </select>
                          </label>
                        )}
                        {selectedNode.type === 'ammeter' && (
                          <label className="flex items-center justify-between gap-2 font-bold text-white/85">
                            <span>الأمبير (A):</span>
                            <input
                              type="number"
                              min={0.1}
                              max={500}
                              step={0.5}
                              value={selectedNode.settings.ratedAmps ?? 4.5}
                              onChange={(e) =>
                                updateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  settings: {
                                    ...n.settings,
                                    ratedAmps: Math.max(0.1, Number(e.target.value)),
                                  },
                                }))
                              }
                              className="w-16 px-1.5 py-1 rounded-lg bg-[#000000] border border-zinc-700 font-mono text-center text-white"
                            />
                          </label>
                        )}
                        {(selectedNode.type === 'lamp' || selectedNode.type === 'flashing_lamp') && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white/85">لون المؤشر:</span>
                            <div className="flex items-center gap-1.5">
                              {(['green', 'red', 'amber', 'blue'] as const).map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() =>
                                    updateNode(selectedNode.id, (n) => ({
                                      ...n,
                                      settings: { ...n.settings, lampColor: c },
                                    }))
                                  }
                                  className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                                    selectedNode.settings.lampColor === c
                                      ? 'border-white scale-110'
                                      : 'border-transparent'
                                  }`}
                                  style={{
                                    backgroundColor:
                                      c === 'green'
                                        ? '#22c55e'
                                        : c === 'red'
                                        ? '#ef4444'
                                        : c === 'amber'
                                        ? '#f59e0b'
                                        : '#3b82f6',
                                  }}
                                />
                              ))}
                            </div>
                          </div>
                        )}
                        {selectedNode.type === 'vfd' && (
                          <label className="flex items-center justify-between gap-2 font-bold text-white/85">
                            <span>التردد (Hz):</span>
                            <input
                              type="number"
                              min={5}
                              max={60}
                              value={selectedNode.settings.vfdHz ?? 50}
                              onChange={(e) =>
                                updateNode(selectedNode.id, (n) => ({
                                  ...n,
                                  settings: { ...n.settings, vfdHz: Number(e.target.value) },
                                }))
                              }
                              className="w-16 px-1.5 py-1 rounded-lg bg-[#000000] border border-zinc-700 font-mono text-center text-white"
                            />
                          </label>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2 text-right leading-5">
                        <div className="border-b border-slate-200 dark:border-zinc-800 pb-1.5">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white">{item.nameAr}</div>
                          <div className="text-[10px] text-orange-700 dark:text-orange-300 font-bold mt-0.5">
                            {details.categoryLabelAr} · IEC: {item.iecCode} · NEMA: {item.nemaCode}
                          </div>
                        </div>
                        <div>
                          <div className="font-extrabold text-amber-700 dark:text-amber-400">الوظيفة:</div>
                          <p className="text-slate-700 dark:text-zinc-200">{details.functionAr}</p>
                        </div>
                        <div>
                          <div className="font-extrabold text-sky-700 dark:text-sky-400">طريقة العمل:</div>
                          <p className="text-slate-700 dark:text-zinc-200">{details.howItWorksAr}</p>
                        </div>
                        <div>
                          <div className="font-extrabold text-emerald-700 dark:text-emerald-400">طريقة الربط:</div>
                          <p className="text-slate-700 dark:text-zinc-200">{details.wiringGuideAr}</p>
                          <div className="mt-1 space-y-0.5">
                            {details.pinList.map((pin) => (
                              <div
                                key={pin.label}
                                className="flex items-center justify-between gap-2 px-1.5 py-0.5 rounded bg-slate-50 dark:bg-[#000000] border border-slate-200 dark:border-zinc-800 text-[10px]"
                              >
                                <span className="font-mono font-extrabold text-orange-700 dark:text-orange-300">
                                  {pin.label}
                                </span>
                                <span className="text-slate-600 dark:text-zinc-300 truncate">{pin.roleAr}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                        <div className="rounded-lg bg-rose-50 dark:bg-rose-950/35 border border-rose-300/70 dark:border-rose-500/30 p-1.5 text-[10px] text-rose-800 dark:text-rose-200">
                          ⚠️ {details.safetyTipAr}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Wire Inspector — Anchored Directly Near the Selected Wire Midpoint */}
          {selectedWire && !isSimRunning && (() => {
            const fromNode = nodes.find((n) => n.id === selectedWire.fromNodeId);
            const toNode = nodes.find((n) => n.id === selectedWire.toNodeId);
            const p1 = fromNode ? getAbsolutePinPos(fromNode, selectedWire.fromPinId) : { x: 0, y: 0 };
            const p2 = toNode ? getAbsolutePinPos(toNode, selectedWire.toPinId) : { x: 0, y: 0 };
            const cw = canvasContainerRef.current?.clientWidth ?? 380;
            const ch = canvasContainerRef.current?.clientHeight ?? 600;
            const midX = view.x + ((p1.x + p2.x) / 2) * view.scale;
            const midY = view.y + ((p1.y + p2.y) / 2) * view.scale;
            const wPop = Math.min(280, cw - 16);
            const left = Math.max(8, Math.min(cw - wPop - 8, midX - wPop / 2));
            const top = Math.max(8, Math.min(ch - 56, midY - 46));
            return (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{ left, top, width: wPop }}
                className="absolute z-30 flex items-center justify-between gap-1.5 bg-white/95 dark:bg-[#0e0e11]/95 backdrop-blur border border-orange-400/70 rounded-2xl px-2.5 py-2 shadow-2xl"
                dir="rtl"
              >
                <div className="flex items-center gap-1 flex-wrap">
                  {WIRE_PALETTE.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() =>
                        setWires((prev) =>
                          prev.map((w) => (w.id === selectedWire.id ? { ...w, color: col } : w))
                        )
                      }
                      className={`w-4 h-4 rounded-full border-2 cursor-pointer ${
                        selectedWire.color === col ? 'border-orange-400 scale-110' : 'border-slate-400 dark:border-zinc-600'
                      }`}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
                <select
                  value={selectedWire.thickness ?? 2.0}
                  onChange={(e) =>
                    setWires((prev) =>
                      prev.map((w) =>
                        w.id === selectedWire.id ? { ...w, thickness: Number(e.target.value) } : w
                      )
                    )
                  }
                  className="px-1 py-1 rounded-lg bg-slate-100 dark:bg-[#000000] text-slate-900 dark:text-white text-[10px] font-bold border border-slate-300 dark:border-zinc-700"
                >
                  <option value={1.4}>رفيع</option>
                  <option value={2.0}>وسط</option>
                  <option value={3.0}>سميك</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    pushUndo();
                    setWires((prev) => prev.filter((w) => w.id !== selectedWire.id));
                    setSelectedWireId(null);
                  }}
                  title="حذف السلك"
                  aria-label="حذف السلك"
                  className="p-1.5 rounded-lg bg-rose-500/15 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })()}

          {/* Live Alerts Banner */}
          {isSimRunning && simResult && simResult.alerts.length > 0 && (
            <div
              className="absolute top-2 left-2 z-20 max-w-xs bg-rose-600/95 text-white px-3 py-2 rounded-xl text-[11px] font-extrabold shadow-lg"
              dir="rtl"
            >
              ⚠️ {simResult.alerts[0]}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
