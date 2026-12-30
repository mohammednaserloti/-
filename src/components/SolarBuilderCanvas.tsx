import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BoxSelect,
  Cloud,
  Copy,
  Eraser,
  Moon,
  Plus,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { SOLAR_BUILDER_EXAMPLES, SolarBuilderExample } from '../data/solarPresets';
import {
  SolarBuilderComponentType,
  SolarBuilderNode,
  SolarBuilderTerminal,
  SolarBuilderWire,
} from '../types/solar';
import { useSubBackHandler } from '../utils/subBackRegistry';
import { usePinchPanZoom } from '../utils/usePinchZoom';
import { SolarWeatherMode } from './SolarDiagramSvg';

interface SolarCatalogItem {
  type: SolarBuilderComponentType;
  nameAr: string;
  categoryAr: string;
  width: number;
  height: number;
  defaultLabel: string;
  defaultVolts?: number;
  defaultWatts?: number;
  defaultAmps?: number;
  terminals: SolarBuilderTerminal[];
}

export const SOLAR_BUILDER_CATALOG: Record<SolarBuilderComponentType, SolarCatalogItem> = {
  pv_panel: {
    type: 'pv_panel',
    nameAr: 'لوح شمسي PV',
    categoryAr: 'التوليد والتخزين',
    width: 112,
    height: 92,
    defaultLabel: 'لوح شمسي',
    defaultVolts: 48,
    defaultWatts: 550,
    terminals: [
      { id: 'PV+', label: 'PV+', dx: 34, dy: 92, polarity: 'dc_pos' },
      { id: 'PV-', label: 'PV-', dx: 78, dy: 92, polarity: 'dc_neg' },
    ],
  },
  battery: {
    type: 'battery',
    nameAr: 'بطارية شمسية',
    categoryAr: 'التوليد والتخزين',
    width: 112,
    height: 82,
    defaultLabel: 'بطارية',
    defaultVolts: 24,
    defaultAmps: 200,
    terminals: [
      { id: 'B+', label: '+', dx: 30, dy: 0, polarity: 'dc_pos' },
      { id: 'B-', label: '-', dx: 82, dy: 0, polarity: 'dc_neg' },
    ],
  },
  dc_breaker: {
    type: 'dc_breaker',
    nameAr: 'قاطع DC للألواح',
    categoryAr: 'الحماية والقواطع',
    width: 78,
    height: 86,
    defaultLabel: 'قاطع DC',
    defaultAmps: 32,
    terminals: [
      { id: 'IN+', label: '+دخول', dx: 22, dy: 0, polarity: 'dc_pos' },
      { id: 'IN-', label: '-دخول', dx: 56, dy: 0, polarity: 'dc_neg' },
      { id: 'OUT+', label: '+خروج', dx: 22, dy: 86, polarity: 'dc_pos' },
      { id: 'OUT-', label: '-خروج', dx: 56, dy: 86, polarity: 'dc_neg' },
    ],
  },
  dc_spd: {
    type: 'dc_spd',
    nameAr: 'مانع صواعق SPD',
    categoryAr: 'الحماية والقواطع',
    width: 78,
    height: 74,
    defaultLabel: 'SPD DC',
    defaultVolts: 600,
    terminals: [
      { id: '+', label: '+', dx: 22, dy: 0, polarity: 'dc_pos' },
      { id: '-', label: '-', dx: 56, dy: 0, polarity: 'dc_neg' },
      { id: 'PE', label: 'أرضي', dx: 39, dy: 74, polarity: 'pe' },
    ],
  },
  dc_fuse: {
    type: 'dc_fuse',
    nameAr: 'فيوز بطارية DC',
    categoryAr: 'الحماية والقواطع',
    width: 74,
    height: 60,
    defaultLabel: 'فيوز DC',
    defaultAmps: 150,
    terminals: [
      { id: 'IN', label: 'دخول', dx: 0, dy: 30, polarity: 'dc_pos' },
      { id: 'OUT', label: 'خروج', dx: 74, dy: 30, polarity: 'dc_pos' },
    ],
  },
  mppt: {
    type: 'mppt',
    nameAr: 'منظم شحن MPPT',
    categoryAr: 'التحويل والتحكم',
    width: 124,
    height: 92,
    defaultLabel: 'منظم MPPT',
    defaultVolts: 24,
    defaultAmps: 60,
    terminals: [
      { id: 'PV+', label: 'PV+', dx: 22, dy: 0, polarity: 'dc_pos' },
      { id: 'PV-', label: 'PV-', dx: 46, dy: 0, polarity: 'dc_neg' },
      { id: 'B+', label: 'B+', dx: 78, dy: 0, polarity: 'dc_pos' },
      { id: 'B-', label: 'B-', dx: 102, dy: 0, polarity: 'dc_neg' },
      { id: 'L+', label: 'DC+', dx: 36, dy: 92, polarity: 'dc_pos' },
      { id: 'L-', label: 'DC-', dx: 88, dy: 92, polarity: 'dc_neg' },
    ],
  },
  hybrid_inverter: {
    type: 'hybrid_inverter',
    nameAr: 'إنفرتر هجين MPPT',
    categoryAr: 'التحويل والتحكم',
    width: 144,
    height: 112,
    defaultLabel: 'إنفرتر هجين',
    defaultWatts: 5000,
    defaultVolts: 48,
    terminals: [
      { id: 'PV+', label: 'PV+', dx: 26, dy: 0, polarity: 'dc_pos' },
      { id: 'PV-', label: 'PV-', dx: 54, dy: 0, polarity: 'dc_neg' },
      { id: 'B+', label: 'B+', dx: 90, dy: 0, polarity: 'dc_pos' },
      { id: 'B-', label: 'B-', dx: 118, dy: 0, polarity: 'dc_neg' },
      { id: 'AC_L', label: 'AC L', dx: 40, dy: 112, polarity: 'ac_l' },
      { id: 'AC_N', label: 'AC N', dx: 104, dy: 112, polarity: 'ac_n' },
    ],
  },
  inverter_dc_ac: {
    type: 'inverter_dc_ac',
    nameAr: 'إنفرتر عادي DC-AC',
    categoryAr: 'التحويل والتحكم',
    width: 120,
    height: 90,
    defaultLabel: 'إنفرتر',
    defaultWatts: 3000,
    defaultVolts: 24,
    terminals: [
      { id: 'B+', label: 'B+', dx: 34, dy: 0, polarity: 'dc_pos' },
      { id: 'B-', label: 'B-', dx: 86, dy: 0, polarity: 'dc_neg' },
      { id: 'AC_L', label: 'AC L', dx: 34, dy: 90, polarity: 'ac_l' },
      { id: 'AC_N', label: 'AC N', dx: 86, dy: 90, polarity: 'ac_n' },
    ],
  },
  ac_breaker: {
    type: 'ac_breaker',
    nameAr: 'قاطع AC ثنائي',
    categoryAr: 'الحماية والقواطع',
    width: 78,
    height: 86,
    defaultLabel: 'قاطع AC',
    defaultAmps: 25,
    terminals: [
      { id: 'L_IN', label: 'L دخول', dx: 22, dy: 0, polarity: 'ac_l' },
      { id: 'N_IN', label: 'N دخول', dx: 56, dy: 0, polarity: 'ac_n' },
      { id: 'L_OUT', label: 'L خروج', dx: 22, dy: 86, polarity: 'ac_l' },
      { id: 'N_OUT', label: 'N خروج', dx: 56, dy: 86, polarity: 'ac_n' },
    ],
  },
  ats: {
    type: 'ats',
    nameAr: 'محول تلقائي ATS',
    categoryAr: 'التحويل والتحكم',
    width: 118,
    height: 84,
    defaultLabel: 'ATS تلقائي',
    defaultAmps: 63,
    terminals: [
      { id: 'S_L', label: 'شمس L', dx: 22, dy: 0, polarity: 'ac_l' },
      { id: 'S_N', label: 'شمس N', dx: 50, dy: 0, polarity: 'ac_n' },
      { id: 'OUT_L', label: 'خرج L', dx: 34, dy: 84, polarity: 'ac_l' },
      { id: 'OUT_N', label: 'خرج N', dx: 84, dy: 84, polarity: 'ac_n' },
    ],
  },
  ac_load: {
    type: 'ac_load',
    nameAr: 'حمل منزلي 230V AC',
    categoryAr: 'الأحمال',
    width: 96,
    height: 76,
    defaultLabel: 'أحمال المنزل',
    defaultWatts: 1200,
    defaultVolts: 230,
    terminals: [
      { id: 'L', label: 'L', dx: 28, dy: 0, polarity: 'ac_l' },
      { id: 'N', label: 'N', dx: 68, dy: 0, polarity: 'ac_n' },
    ],
  },
  dc_load: {
    type: 'dc_load',
    nameAr: 'حمل DC مباشر (إنارة)',
    categoryAr: 'الأحمال',
    width: 96,
    height: 76,
    defaultLabel: 'حمل DC',
    defaultWatts: 120,
    defaultVolts: 24,
    terminals: [
      { id: '+', label: '+', dx: 28, dy: 0, polarity: 'dc_pos' },
      { id: '-', label: '-', dx: 68, dy: 0, polarity: 'dc_neg' },
    ],
  },
};

function solveSolarBuilder(
  nodes: SolarBuilderNode[],
  wires: SolarBuilderWire[],
  isRunning: boolean,
  weather: SolarWeatherMode
) {
  const energizedTerms = new Set<string>();
  const energizedWires = new Set<string>();
  const activeNodes = new Set<string>();
  const faults: string[] = [];

  if (!isRunning) {
    return { energizedTerms, energizedWires, activeNodes, faults };
  }

  const keyOf = (nId: string, tId: string) => `${nId}:${tId}`;

  // Build adjacency of connected terminal keys via wires + internal pass-throughs
  const adj = new Map<string, { target: string; wireId?: string }[]>();
  const link = (a: string, b: string, wireId?: string) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a)!.push({ target: b, wireId });
    adj.get(b)!.push({ target: a, wireId });
  };

  for (const w of wires) {
    link(keyOf(w.fromNodeId, w.fromTermId), keyOf(w.toNodeId, w.toTermId), w.id);
  }

  for (const n of nodes) {
    if (n.type === 'dc_breaker' && n.closed !== false) {
      link(keyOf(n.id, 'IN+'), keyOf(n.id, 'OUT+'));
      link(keyOf(n.id, 'IN-'), keyOf(n.id, 'OUT-'));
    } else if (n.type === 'ac_breaker' && n.closed !== false) {
      link(keyOf(n.id, 'L_IN'), keyOf(n.id, 'L_OUT'));
      link(keyOf(n.id, 'N_IN'), keyOf(n.id, 'N_OUT'));
    } else if (n.type === 'dc_fuse' && n.closed !== false) {
      link(keyOf(n.id, 'IN'), keyOf(n.id, 'OUT'));
    } else if (n.type === 'ats') {
      link(keyOf(n.id, 'S_L'), keyOf(n.id, 'OUT_L'));
      link(keyOf(n.id, 'S_N'), keyOf(n.id, 'OUT_N'));
    }
  }

  const bfsFrom = (starts: string[]) => {
    const visited = new Set<string>(starts);
    const q = [...starts];
    while (q.length > 0) {
      const cur = q.shift()!;
      for (const edge of adj.get(cur) ?? []) {
        if (edge.wireId) energizedWires.add(edge.wireId);
        if (!visited.has(edge.target)) {
          visited.add(edge.target);
          q.push(edge.target);
        }
      }
    }
    return visited;
  };

  // Seed DC sources (PV if not night, plus Batteries)
  const posStarts: string[] = [];
  const negStarts: string[] = [];
  for (const n of nodes) {
    if (n.type === 'pv_panel' && weather !== 'night') {
      posStarts.push(keyOf(n.id, 'PV+'));
      negStarts.push(keyOf(n.id, 'PV-'));
      activeNodes.add(n.id);
    } else if (n.type === 'battery') {
      posStarts.push(keyOf(n.id, 'B+'));
      negStarts.push(keyOf(n.id, 'B-'));
      activeNodes.add(n.id);
    }
  }

  const dcPosReach = bfsFrom(posStarts);
  const dcNegReach = bfsFrom(negStarts);

  // Check direct DC short circuit
  for (const k of dcPosReach) {
    if (dcNegReach.has(k)) {
      faults.push('قصر مباشر بين القطب الموجب (+) والسالب (-) في دائرة الـ DC!');
      break;
    }
  }

  // Check MPPT / Inverters powered by DC
  const acLStarts: string[] = [];
  const acNStarts: string[] = [];
  const mpptDcPos: string[] = [];
  const mpptDcNeg: string[] = [];

  for (const n of nodes) {
    if (n.type === 'mppt') {
      const pvReady = dcPosReach.has(keyOf(n.id, 'PV+')) && dcNegReach.has(keyOf(n.id, 'PV-'));
      const batReady = dcPosReach.has(keyOf(n.id, 'B+')) && dcNegReach.has(keyOf(n.id, 'B-'));
      if (pvReady || batReady) {
        activeNodes.add(n.id);
        mpptDcPos.push(keyOf(n.id, 'L+'));
        mpptDcNeg.push(keyOf(n.id, 'L-'));
      }
    } else if (n.type === 'hybrid_inverter') {
      const pvReady = dcPosReach.has(keyOf(n.id, 'PV+')) && dcNegReach.has(keyOf(n.id, 'PV-'));
      const batReady = dcPosReach.has(keyOf(n.id, 'B+')) && dcNegReach.has(keyOf(n.id, 'B-'));
      if (pvReady || batReady) {
        activeNodes.add(n.id);
        acLStarts.push(keyOf(n.id, 'AC_L'));
        acNStarts.push(keyOf(n.id, 'AC_N'));
      }
    } else if (n.type === 'inverter_dc_ac') {
      const batReady = dcPosReach.has(keyOf(n.id, 'B+')) && dcNegReach.has(keyOf(n.id, 'B-'));
      if (batReady) {
        activeNodes.add(n.id);
        acLStarts.push(keyOf(n.id, 'AC_L'));
        acNStarts.push(keyOf(n.id, 'AC_N'));
      }
    }
  }

  const dcLoadPosReach = mpptDcPos.length > 0 ? bfsFrom(mpptDcPos) : new Set<string>();
  const dcLoadNegReach = mpptDcNeg.length > 0 ? bfsFrom(mpptDcNeg) : new Set<string>();
  const acLReach = bfsFrom(acLStarts);
  const acNReach = bfsFrom(acNStarts);

  for (const k of acLReach) {
    if (acNReach.has(k)) {
      faults.push('قصر كهربائي بين الحار (L) والبارد (N) في خرج الإنفرتر AC!');
      break;
    }
  }

  for (const n of nodes) {
    if (n.type === 'ac_load') {
      if (acLReach.has(keyOf(n.id, 'L')) && acNReach.has(keyOf(n.id, 'N'))) {
        activeNodes.add(n.id);
      }
    } else if (n.type === 'dc_load') {
      const direct = dcPosReach.has(keyOf(n.id, '+')) && dcNegReach.has(keyOf(n.id, '-'));
      const viaMppt = dcLoadPosReach.has(keyOf(n.id, '+')) && dcLoadNegReach.has(keyOf(n.id, '-'));
      if (direct || viaMppt) activeNodes.add(n.id);
    } else if (n.type === 'dc_breaker' || n.type === 'dc_fuse' || n.type === 'dc_spd') {
      if (dcPosReach.has(keyOf(n.id, 'IN+')) || dcPosReach.has(keyOf(n.id, 'IN')) || dcPosReach.has(keyOf(n.id, '+'))) {
        activeNodes.add(n.id);
      }
    } else if (n.type === 'ac_breaker' || n.type === 'ats') {
      if (acLReach.has(keyOf(n.id, 'L_IN')) || acLReach.has(keyOf(n.id, 'S_L'))) {
        activeNodes.add(n.id);
      }
    }
  }

  [dcPosReach, dcNegReach, dcLoadPosReach, dcLoadNegReach, acLReach, acNReach].forEach((set) =>
    set.forEach((k) => energizedTerms.add(k))
  );

  return { energizedTerms, energizedWires, activeNodes, faults };
}

interface SolarBuilderCanvasProps {
  nodes: SolarBuilderNode[];
  wires: SolarBuilderWire[];
  weather: SolarWeatherMode;
  isRunning: boolean;
  onChangeWeather: (w: SolarWeatherMode) => void;
  onChangeNodes: React.Dispatch<React.SetStateAction<SolarBuilderNode[]>>;
  onChangeWires: React.Dispatch<React.SetStateAction<SolarBuilderWire[]>>;
}

export const SolarBuilderCanvas: React.FC<SolarBuilderCanvasProps> = ({
  nodes,
  wires,
  weather,
  isRunning,
  onChangeWeather,
  onChangeNodes,
  onChangeWires,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const pinchPanHandlers = usePinchPanZoom(zoom, setZoom, pan, setPan, 0.5, 2.4);

  const [showCatalog, setShowCatalog] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [allSelected, setAllSelected] = useState(false);
  const [showNodeSettings, setShowNodeSettings] = useState(false);
  const [wiringFrom, setWiringFrom] = useState<{ nodeId: string; termId: string } | null>(null);
  const [showExamplesMenu, setShowExamplesMenu] = useState(false);
  const [confirmCanvasAction, setConfirmCanvasAction] = useState<'clear_wires' | 'reset_all' | null>(
    null
  );

  // 1-step Undo / Redo snapshot history
  const [undoSnapshot, setUndoSnapshot] = useState<{
    nodes: SolarBuilderNode[];
    wires: SolarBuilderWire[];
  } | null>(null);
  const [redoSnapshot, setRedoSnapshot] = useState<{
    nodes: SolarBuilderNode[];
    wires: SolarBuilderWire[];
  } | null>(null);

  const pushUndoSnapshot = () => {
    setUndoSnapshot({
      nodes: nodes.map((n) => ({ ...n })),
      wires: wires.map((w) => ({ ...w })),
    });
    setRedoSnapshot(null);
  };

  const handleUndo = () => {
    if (!undoSnapshot) return;
    setRedoSnapshot({
      nodes: nodes.map((n) => ({ ...n })),
      wires: wires.map((w) => ({ ...w })),
    });
    onChangeNodes(undoSnapshot.nodes.map((n) => ({ ...n })));
    onChangeWires(undoSnapshot.wires.map((w) => ({ ...w })));
    setUndoSnapshot(null);
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setAllSelected(false);
    setShowNodeSettings(false);
  };

  const handleRedo = () => {
    if (!redoSnapshot) return;
    setUndoSnapshot({
      nodes: nodes.map((n) => ({ ...n })),
      wires: wires.map((w) => ({ ...w })),
    });
    onChangeNodes(redoSnapshot.nodes.map((n) => ({ ...n })));
    onChangeWires(redoSnapshot.wires.map((w) => ({ ...w })));
    setRedoSnapshot(null);
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setAllSelected(false);
    setShowNodeSettings(false);
  };

  useSubBackHandler(
    Boolean(
      confirmCanvasAction ||
        showCatalog ||
        showExamplesMenu ||
        showNodeSettings ||
        selectedNodeId ||
        selectedWireId ||
        allSelected
    ),
    () => {
      if (confirmCanvasAction) {
        setConfirmCanvasAction(null);
        return true;
      }
      if (showCatalog) {
        setShowCatalog(false);
        return true;
      }
      if (showExamplesMenu) {
        setShowExamplesMenu(false);
        return true;
      }
      if (showNodeSettings) {
        setShowNodeSettings(false);
        return true;
      }
      if (selectedNodeId || selectedWireId || allSelected) {
        setSelectedNodeId(null);
        setSelectedWireId(null);
        setAllSelected(false);
        setWiringFrom(null);
        return true;
      }
      return false;
    }
  );

  const dragNodeRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    groupOrig?: { id: string; x: number; y: number }[];
    snapshotSaved?: boolean;
  } | null>(null);

  const panDragRef = useRef<{
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const live = useMemo(
    () => solveSolarBuilder(nodes, wires, isRunning, weather),
    [nodes, wires, isRunning, weather]
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );

  const handleAddCatalogNode = (type: SolarBuilderComponentType) => {
    pushUndoSnapshot();
    const meta = SOLAR_BUILDER_CATALOG[type];
    const count = nodes.filter((n) => n.type === type).length;
    const offset = (nodes.length % 5) * 32;
    const newNode: SolarBuilderNode = {
      id: `sb_${type}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      type,
      x: 110 + offset,
      y: 70 + offset,
      label: count > 0 ? `${meta.defaultLabel} ${count + 1}` : meta.defaultLabel,
      watts: meta.defaultWatts,
      volts: meta.defaultVolts,
      amps: meta.defaultAmps,
      closed: type === 'dc_breaker' || type === 'ac_breaker' || type === 'dc_fuse' ? true : undefined,
    };
    onChangeNodes((prev) => [...prev, newNode]);
    setSelectedNodeId(newNode.id);
    setSelectedWireId(null);
    setAllSelected(false);
    setShowNodeSettings(false);
    setShowCatalog(false);
  };

  const handleLoadSolarExample = (ex: SolarBuilderExample) => {
    pushUndoSnapshot();
    onChangeNodes(ex.nodes.map((n) => ({ ...n })));
    onChangeWires(ex.wires.map((w) => ({ ...w })));
    setSelectedNodeId(null);
    setSelectedWireId(null);
    setAllSelected(false);
    setShowNodeSettings(false);
    setWiringFrom(null);
    setShowCatalog(false);
    setShowExamplesMenu(false);
  };

  const handleTerminalTap = (
    e: React.MouseEvent | React.PointerEvent,
    nodeId: string,
    term: SolarBuilderTerminal
  ) => {
    e.stopPropagation();
    if (!wiringFrom) {
      setWiringFrom({ nodeId, termId: term.id });
      setSelectedWireId(null);
      return;
    }
    if (wiringFrom.nodeId === nodeId && wiringFrom.termId === term.id) {
      setWiringFrom(null);
      return;
    }
    if (wiringFrom.nodeId === nodeId) {
      setWiringFrom({ nodeId, termId: term.id });
      return;
    }

    const exists = wires.some(
      (w) =>
        (w.fromNodeId === wiringFrom.nodeId &&
          w.fromTermId === wiringFrom.termId &&
          w.toNodeId === nodeId &&
          w.toTermId === term.id) ||
        (w.fromNodeId === nodeId &&
          w.fromTermId === term.id &&
          w.toNodeId === wiringFrom.nodeId &&
          w.toTermId === wiringFrom.termId)
    );

    if (!exists) {
      pushUndoSnapshot();
      const color =
        term.polarity === 'dc_pos'
          ? '#dc2626'
          : term.polarity === 'dc_neg'
          ? '#1e293b'
          : term.polarity === 'ac_l'
          ? '#d97706'
          : term.polarity === 'ac_n'
          ? '#0284c7'
          : term.polarity === 'pe'
          ? '#16a34a'
          : '#6366f1';

      onChangeWires((prev) => [
        ...prev,
        {
          id: `sw_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          fromNodeId: wiringFrom.nodeId,
          fromTermId: wiringFrom.termId,
          toNodeId: nodeId,
          toTermId: term.id,
          color,
        },
      ]);
    }
    setWiringFrom(null);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    const viewScale = rect ? 760 / Math.max(200, rect.width) : 1;

    if (dragNodeRef.current) {
      const d = dragNodeRef.current;
      const scale = viewScale / zoom;
      const dx = (e.clientX - d.startClientX) * scale;
      const dy = (e.clientY - d.startClientY) * scale;
      if (!d.snapshotSaved && Math.hypot(dx, dy) > 4) {
        pushUndoSnapshot();
        d.snapshotSaved = true;
      }
      if (d.groupOrig && d.groupOrig.length > 0) {
        const origMap = new Map(d.groupOrig.map((o) => [o.id, o]));
        onChangeNodes((prev) =>
          prev.map((n) => {
            const orig = origMap.get(n.id);
            if (!orig) return n;
            return {
              ...n,
              x: Math.round((orig.x + dx) / 8) * 8,
              y: Math.round((orig.y + dy) / 8) * 8,
            };
          })
        );
        return;
      }
      const nx = Math.round((d.origX + dx) / 8) * 8;
      const ny = Math.round((d.origY + dy) / 8) * 8;
      onChangeNodes((prev) => prev.map((n) => (n.id === d.id ? { ...n, x: nx, y: ny } : n)));
      return;
    }
    if (panDragRef.current) {
      const p = panDragRef.current;
      setPan({
        x: p.origX + (e.clientX - p.startClientX) * viewScale,
        y: p.origY + (e.clientY - p.startClientY) * viewScale,
      });
    }
  };

  const handlePointerUp = (e?: React.PointerEvent<SVGSVGElement>) => {
    dragNodeRef.current = null;
    panDragRef.current = null;
    if (e) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore pointer capture error
      }
    }
  };

  const getTermPos = (nodeId: string, termId: string) => {
    const n = nodes.find((x) => x.id === nodeId);
    if (!n) return { x: 0, y: 0 };
    const t = SOLAR_BUILDER_CATALOG[n.type].terminals.find((x) => x.id === termId);
    if (!t) return { x: n.x, y: n.y };
    return { x: n.x + t.dx, y: n.y + t.dy };
  };

  return (
    <div className="relative flex flex-col flex-1 min-h-0 bg-white dark:bg-[#121215] overflow-hidden">
      {/* Compact Builder Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1.5 bg-white dark:bg-[#121215] border-b border-blue-200 dark:border-[#26262b] shrink-0 z-20">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setShowCatalog((s) => !s);
              setShowExamplesMenu(false);
            }}
            title="إضافة العناصر الشمسية"
            aria-label="إضافة العناصر الشمسية"
            className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer transition-colors text-white ${
              showCatalog
                ? 'bg-amber-500 border-amber-400'
                : 'bg-amber-600 hover:bg-amber-500 border-amber-500'
            }`}
          >
            <Plus className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowExamplesMenu((s) => !s);
                setShowCatalog(false);
              }}
              title="أمثلة الطاقة الشمسية الجاهزة"
              aria-label="أمثلة الطاقة الشمسية الجاهزة"
              className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                showExamplesMenu
                  ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                  : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>

            {showExamplesMenu && (
              <>
                <div
                  onClick={() => setShowExamplesMenu(false)}
                  className="fixed inset-0 z-40"
                />
                <div className="absolute right-0 top-10 z-50 w-60 bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-2 shadow-2xl space-y-1">
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-900 dark:text-white pb-1 border-b border-blue-100 dark:border-[#26262b]">
                    <span>أمثلة شمسية جاهزة</span>
                    <button
                      type="button"
                      onClick={() => setShowExamplesMenu(false)}
                      className="p-0.5 text-slate-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {SOLAR_BUILDER_EXAMPLES.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => handleLoadSolarExample(ex)}
                      className="w-full text-right px-2.5 py-1.5 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-50 dark:hover:bg-[#2a3340] text-xs font-bold text-slate-900 dark:text-slate-100 cursor-pointer"
                    >
                      {ex.titleAr}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Undo 1 step */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={!undoSnapshot}
            title="تراجع خطوة"
            aria-label="تراجع خطوة"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          {/* Redo 1 step */}
          <button
            type="button"
            onClick={handleRedo}
            disabled={!redoSnapshot}
            title="إعادة خطوة"
            aria-label="إعادة خطوة"
            className="flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          {/* Select All Elements */}
          {nodes.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setAllSelected((prev) => {
                  const next = !prev;
                  if (next) {
                    setSelectedNodeId(null);
                    setSelectedWireId(null);
                    setShowNodeSettings(false);
                  }
                  return next;
                });
              }}
              title="التحديد الكلي"
              aria-label="التحديد الكلي"
              className={`flex items-center justify-center w-8 h-8 rounded-xl border cursor-pointer ${
                allSelected
                  ? 'bg-slate-100 dark:bg-[#22222a] border-slate-400 dark:border-white/60 text-slate-900 dark:text-white'
                  : 'bg-white dark:bg-[#121215] border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24]'
              }`}
            >
              <BoxSelect className="w-4 h-4" />
            </button>
          )}

          {wires.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmCanvasAction('clear_wires')}
              title="فك الأسلاك"
              aria-label="فك الأسلاك"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] cursor-pointer"
            >
              <Eraser className="w-4 h-4" />
            </button>
          )}

          {(nodes.length > 0 || wires.length > 0) && (
            <button
              type="button"
              onClick={() => setConfirmCanvasAction('reset_all')}
              title="مسح اللوحة بالكامل"
              aria-label="مسح اللوحة بالكامل"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#1e1e24] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          {(wiringFrom || selectedWireId) && (
            <button
              type="button"
              onClick={() => {
                setWiringFrom(null);
                setSelectedWireId(null);
              }}
              title="إلغاء تحديد السلك"
              aria-label="إلغاء تحديد السلك"
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-red-600 hover:bg-red-500 text-white border border-red-400 shadow-sm cursor-pointer animate-pulse"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Weather Controls (Zoom/Fit removed — pinch-zoom with two fingers works directly on canvas) */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 bg-white dark:bg-[#121215] border border-slate-200 dark:border-zinc-700/80 p-0.5 rounded-xl">
            <button
              type="button"
              onClick={() => onChangeWeather('sunny')}
              title="مشمس"
              className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                weather === 'sunny' ? 'bg-slate-200 dark:bg-[#22222a] text-slate-900 dark:text-white' : 'text-slate-600 dark:text-white/70'
              }`}
            >
              <Sun className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangeWeather('cloudy')}
              title="غائم"
              className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                weather === 'cloudy' ? 'bg-slate-200 dark:bg-[#22222a] text-slate-900 dark:text-white' : 'text-slate-600 dark:text-white/70'
              }`}
            >
              <Cloud className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangeWeather('night')}
              title="ليل (بطارية)"
              className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                weather === 'night' ? 'bg-slate-200 dark:bg-[#22222a] text-slate-900 dark:text-white' : 'text-slate-600 dark:text-white/70'
              }`}
            >
              <Moon className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Fault Banner (only if short-circuit detected) */}
      {live.faults.length > 0 && (
        <div className="mx-2 mt-1.5 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-extrabold shrink-0">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{live.faults[0]}</span>
        </div>
      )}

      {/* Main Interactive SVG Canvas */}
      <div
        onTouchStart={(e) => {
          if (e.touches.length >= 2) {
            panDragRef.current = null;
            dragNodeRef.current = null;
          }
          pinchPanHandlers.onTouchStart(e);
        }}
        onTouchMove={pinchPanHandlers.onTouchMove}
        onTouchEnd={pinchPanHandlers.onTouchEnd}
        onPointerDown={(e) => {
          const target = e.target as HTMLElement;
          if (!target.closest('button, input, select, [data-solar-card="true"], [data-solar-node="true"], [data-solar-wire="true"]')) {
            setSelectedNodeId(null);
            setSelectedWireId(null);
            setAllSelected(false);
            setShowNodeSettings(false);
            setWiringFrom(null);
          }
        }}
        className="relative flex-1 min-h-0 bg-[#f8fbff] dark:bg-[#050507] overflow-hidden touch-none"
      >
        {nodes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-4 text-center z-10 pointer-events-none">
            <button
              type="button"
              onClick={() => setShowCatalog(true)}
              className="pointer-events-auto flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-extrabold shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>أضف أول عنصر شمسي</span>
            </button>
          </div>
        )}

        <svg
          ref={svgRef}
          viewBox="0 0 760 680"
          className="w-full h-full select-none cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            const el = e.target as Element | null;
            const isBg =
              e.target === e.currentTarget || el?.getAttribute('data-solar-bg') === 'true';
            if (isBg) {
              setSelectedNodeId(null);
              setSelectedWireId(null);
              setAllSelected(false);
              setShowNodeSettings(false);
              setWiringFrom(null);
              panDragRef.current = {
                startClientX: e.clientX,
                startClientY: e.clientY,
                origX: pan.x,
                origY: pan.y,
              };
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            }
          }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <defs>
            <pattern id="solarBuilderGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="#d97706"
                strokeOpacity="0.1"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
            <rect
              data-solar-bg="true"
              x="-2400"
              y="-2400"
              width="5600"
              height="5600"
              fill="url(#solarBuilderGrid)"
            />

            {/* Wires */}
            {wires.map((w) => {
              const p1 = getTermPos(w.fromNodeId, w.fromTermId);
              const p2 = getTermPos(w.toNodeId, w.toTermId);
              const midY = (p1.y + p2.y) / 2;
              const d = `M ${p1.x} ${p1.y} L ${p1.x} ${midY} L ${p2.x} ${midY} L ${p2.x} ${p2.y}`;
              const isSelected = selectedWireId === w.id;
              const isLive = live.energizedWires.has(w.id);

              return (
                <g
                  key={w.id}
                  data-solar-wire="true"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setWiringFrom(null);
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setWiringFrom(null);
                    setSelectedWireId(w.id);
                    setSelectedNodeId(null);
                  }}
                  className="cursor-pointer"
                >
                  <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                  {isSelected && (
                    <path d={d} fill="none" stroke="#f59e0b" strokeWidth={7} strokeOpacity={0.45} />
                  )}
                  <path
                    d={d}
                    fill="none"
                    stroke={w.color}
                    strokeWidth={3}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {isLive && (
                    <path
                      d={d}
                      fill="none"
                      stroke="#fde047"
                      strokeWidth={2}
                      strokeDasharray="6 8"
                      className="animate-[dash_1s_linear_infinite]"
                    />
                  )}
                </g>
              );
            })}

            {/* Solar Hardware Nodes */}
            {nodes.map((node) => {
              const meta = SOLAR_BUILDER_CATALOG[node.type];
              const isSelected = selectedNodeId === node.id || allSelected;
              const isActive = live.activeNodes.has(node.id);

              return (
                <g
                  key={node.id}
                  data-solar-node="true"
                  transform={`translate(${node.x}, ${node.y})`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setWiringFrom(null);
                    if (allSelected) {
                      dragNodeRef.current = {
                        id: node.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origX: node.x,
                        origY: node.y,
                        groupOrig: nodes.map((n) => ({ id: n.id, x: n.x, y: n.y })),
                      };
                      return;
                    }
                    setSelectedNodeId(node.id);
                    setSelectedWireId(null);
                    setShowNodeSettings(false);
                    dragNodeRef.current = {
                      id: node.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: node.x,
                      origY: node.y,
                    };
                  }}
                  className="cursor-grab active:cursor-grabbing"
                >
                  {isSelected && (
                    <rect
                      x={-6}
                      y={-6}
                      width={meta.width + 12}
                      height={meta.height + 12}
                      rx={12}
                      fill="none"
                      stroke={allSelected ? '#06b6d4' : '#f59e0b'}
                      strokeWidth={2.5}
                      strokeDasharray="5 3"
                    />
                  )}

                  {/* Realistic Component Bodies */}
                  {node.type === 'pv_panel' && (
                    <>
                      <rect
                        width={meta.width}
                        height={meta.height}
                        rx={8}
                        fill="#cbd5e1"
                        stroke="#475569"
                        strokeWidth={2}
                      />
                      <rect
                        x={6}
                        y={6}
                        width={meta.width - 12}
                        height={meta.height - 20}
                        rx={4}
                        fill={weather === 'night' ? '#0f172a' : '#1e3a8a'}
                      />
                      <line x1={38} y1={6} x2={38} y2={78} stroke="#93c5fd" strokeOpacity={0.35} />
                      <line x1={74} y1={6} x2={74} y2={78} stroke="#93c5fd" strokeOpacity={0.35} />
                      <line x1={6} y1={30} x2={106} y2={30} stroke="#93c5fd" strokeOpacity={0.35} />
                      <line x1={6} y1={54} x2={106} y2={54} stroke="#93c5fd" strokeOpacity={0.35} />
                      <text
                        x={meta.width / 2}
                        y={meta.height - 4}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={800}
                        fill="#0f172a"
                      >
                        {node.watts ?? 550}W · {node.volts ?? 48}V
                      </text>
                    </>
                  )}

                  {node.type === 'battery' && (
                    <>
                      <rect
                        width={meta.width}
                        height={meta.height}
                        rx={8}
                        fill="#1e293b"
                        stroke="#334155"
                        strokeWidth={2}
                      />
                      <rect x={6} y={10} width={meta.width - 12} height={14} rx={3} fill="#059669" />
                      <text
                        x={meta.width / 2}
                        y={48}
                        textAnchor="middle"
                        fontSize={11}
                        fontWeight={800}
                        fill="#f8fafc"
                      >
                        {node.volts ?? 24}V {node.amps ?? 200}Ah
                      </text>
                      <text
                        x={meta.width / 2}
                        y={68}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={700}
                        fill="#6ee7b7"
                      >
                        {node.label}
                      </text>
                    </>
                  )}

                  {(node.type === 'hybrid_inverter' || node.type === 'inverter_dc_ac' || node.type === 'mppt') && (
                    <>
                      <rect
                        width={meta.width}
                        height={meta.height}
                        rx={10}
                        fill={node.type === 'mppt' ? '#312e81' : '#f8fafc'}
                        stroke={isActive ? '#10b981' : '#64748b'}
                        strokeWidth={2.5}
                      />
                      <rect
                        x={14}
                        y={16}
                        width={meta.width - 28}
                        height={34}
                        rx={5}
                        fill={isActive ? '#065f46' : '#1e293b'}
                      />
                      <text
                        x={meta.width / 2}
                        y={37}
                        textAnchor="middle"
                        fontSize={11}
                        fontWeight={800}
                        fill={isActive ? '#fde047' : '#94a3b8'}
                      >
                        {isActive ? 'ON · 230V' : 'OFF'}
                      </text>
                      <text
                        x={meta.width / 2}
                        y={meta.height - 16}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={800}
                        fill={node.type === 'mppt' ? '#e0e7ff' : '#0f172a'}
                      >
                        {node.label}
                      </text>
                    </>
                  )}

                  {(node.type === 'dc_breaker' || node.type === 'ac_breaker') && (
                    <>
                      <rect
                        width={meta.width}
                        height={meta.height}
                        rx={8}
                        fill="#f1f5f9"
                        stroke="#475569"
                        strokeWidth={2}
                      />
                      <rect
                        x={16}
                        y={24}
                        width={46}
                        height={34}
                        rx={4}
                        fill={node.closed !== false ? '#dc2626' : '#0f172a'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onChangeNodes((prev) =>
                            prev.map((x) =>
                              x.id === node.id ? { ...x, closed: x.closed === false } : x
                            )
                          );
                        }}
                        className="cursor-pointer"
                      />
                      <text
                        x={meta.width / 2}
                        y={45}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={800}
                        fill="#ffffff"
                        pointerEvents="none"
                      >
                        {node.closed !== false ? 'I ON' : 'O OFF'}
                      </text>
                      <text
                        x={meta.width / 2}
                        y={74}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={800}
                        fill="#0f172a"
                      >
                        {node.amps ?? 32}A
                      </text>
                    </>
                  )}

                  {(node.type === 'dc_spd' || node.type === 'dc_fuse' || node.type === 'ats') && (
                    <>
                      <rect
                        width={meta.width}
                        height={meta.height}
                        rx={8}
                        fill={node.type === 'dc_spd' ? '#fff7ed' : '#e2e8f0'}
                        stroke="#64748b"
                        strokeWidth={2}
                      />
                      <text
                        x={meta.width / 2}
                        y={meta.height / 2 + 4}
                        textAnchor="middle"
                        fontSize={10}
                        fontWeight={800}
                        fill="#0f172a"
                      >
                        {node.label}
                      </text>
                    </>
                  )}

                  {(node.type === 'ac_load' || node.type === 'dc_load') && (
                    <>
                      <rect
                        width={meta.width}
                        height={meta.height}
                        rx={10}
                        fill={isActive ? '#fef3c7' : '#f8fafc'}
                        stroke={isActive ? '#f59e0b' : '#64748b'}
                        strokeWidth={2.5}
                      />
                      <circle
                        cx={meta.width / 2}
                        cy={28}
                        r={12}
                        fill={isActive ? '#facc15' : '#cbd5e1'}
                        stroke="#78350f"
                        strokeWidth={1.5}
                      />
                      <text
                        x={meta.width / 2}
                        y={58}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={800}
                        fill="#0f172a"
                      >
                        {node.label} ({node.watts ?? 100}W)
                      </text>
                    </>
                  )}

                  {/* Interactive Connection Terminals */}
                  {meta.terminals.map((term) => {
                    const isStart =
                      wiringFrom?.nodeId === node.id && wiringFrom?.termId === term.id;
                    const isEnergized = live.energizedTerms.has(`${node.id}:${term.id}`);
                    const baseFill =
                      term.polarity === 'dc_pos'
                        ? '#dc2626'
                        : term.polarity === 'dc_neg'
                        ? '#0f172a'
                        : term.polarity === 'ac_l'
                        ? '#d97706'
                        : term.polarity === 'ac_n'
                        ? '#0284c7'
                        : '#16a34a';

                    return (
                      <g
                        key={term.id}
                        transform={`translate(${term.dx}, ${term.dy})`}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => handleTerminalTap(e, node.id, term)}
                        className="cursor-crosshair"
                      >
                        <circle r={11} fill="transparent" />
                        {isStart && (
                          <circle
                            r={8}
                            fill="rgba(250,204,21,0.22)"
                            stroke="#facc15"
                            strokeWidth={2}
                            pointerEvents="none"
                          >
                            <animate
                              attributeName="r"
                              values="6;16;6"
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
                          r={isStart ? 7 : 5.5}
                          fill={isEnergized ? '#fde047' : baseFill}
                          stroke={isStart ? '#facc15' : '#ffffff'}
                          strokeWidth={isStart ? 2.5 : 1.5}
                        />
                        <text
                          y={term.dy === 0 ? -9 : 15}
                          textAnchor="middle"
                          fontSize={7.5}
                          fontWeight={800}
                          fill="#64748b"
                        >
                          {term.label}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
            {/* Floating Action Popover Anchored Next to Selected Element */}
            {selectedNode && !allSelected && (() => {
              const meta = SOLAR_BUILDER_CATALOG[selectedNode.type];
              const popW = 132;
              const popH = 40;
              const popX = Math.max(8, selectedNode.x + meta.width / 2 - popW / 2);
              const popY = selectedNode.y - popH - 18;
              return (
                <foreignObject x={popX} y={popY} width={popW} height={popH} style={{ overflow: 'visible' }}>
                  <div
                    data-solar-card="true"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-center gap-1 px-1.5 py-1 rounded-xl bg-white/95 dark:bg-[#121215]/95 border border-blue-300 dark:border-blue-500/70 shadow-xl"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        pushUndoSnapshot();
                        onChangeNodes((prev) => prev.filter((n) => n.id !== selectedNode.id));
                        onChangeWires((prev) =>
                          prev.filter(
                            (w) => w.fromNodeId !== selectedNode.id && w.toNodeId !== selectedNode.id
                          )
                        );
                        setSelectedNodeId(null);
                        setShowNodeSettings(false);
                      }}
                      title="حذف العنصر"
                      className="flex items-center justify-center w-8 h-7 rounded-lg bg-red-100 dark:bg-red-950/70 text-red-600 dark:text-red-300 hover:bg-red-600 hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        pushUndoSnapshot();
                        const dup: SolarBuilderNode = {
                          ...selectedNode,
                          id: `sb_${selectedNode.type}_${Date.now()}`,
                          x: selectedNode.x + 28,
                          y: selectedNode.y + 28,
                          label: `${selectedNode.label} (نسخة)`,
                        };
                        onChangeNodes((prev) => [...prev, dup]);
                        setSelectedNodeId(dup.id);
                      }}
                      title="نسخ العنصر"
                      className="flex items-center justify-center w-8 h-7 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-blue-600 dark:text-blue-400 hover:bg-blue-600 hover:text-white cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNodeSettings((v) => !v)}
                      title="إعدادات العنصر"
                      className={`flex items-center justify-center w-8 h-7 rounded-lg cursor-pointer ${
                        showNodeSettings
                          ? 'bg-blue-600 text-white'
                          : 'bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-200 hover:bg-blue-600 hover:text-white'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </foreignObject>
              );
            })()}
            {/* Selected Wire Delete Pill Anchored Near Wire Midpoint */}
            {selectedWireId && !allSelected && (() => {
              const selW = wires.find((w) => w.id === selectedWireId);
              if (!selW) return null;
              const p1 = getTermPos(selW.fromNodeId, selW.fromTermId);
              const p2 = getTermPos(selW.toNodeId, selW.toTermId);
              const midX = (p1.x + p2.x) / 2;
              const midY = (p1.y + p2.y) / 2;
              return (
                <foreignObject x={midX - 66} y={midY - 46} width={132} height={42} style={{ overflow: 'visible' }}>
                  <div
                    data-solar-card="true"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-center gap-2 bg-white/95 dark:bg-[#121215]/95 border border-red-400 rounded-xl px-2.5 py-1.5 shadow-lg whitespace-nowrap"
                  >
                    <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">
                      سلك محدد
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        pushUndoSnapshot();
                        onChangeWires((prev) => prev.filter((w) => w.id !== selectedWireId));
                        setSelectedWireId(null);
                      }}
                      title="حذف السلك"
                      aria-label="حذف السلك"
                      className="flex items-center justify-center w-7 h-7 rounded-lg bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </foreignObject>
              );
            })()}
            {/* Selected Node Settings Panel Anchored Next to Selected Element */}
            {selectedNode && showNodeSettings && !allSelected && (() => {
              const meta = SOLAR_BUILDER_CATALOG[selectedNode.type];
              const panelW = 248;
              const panelX = selectedNode.x + meta.width / 2 - panelW / 2;
              const panelY = selectedNode.y + meta.height + 18;
              return (
                <foreignObject x={panelX} y={panelY} width={panelW} height={240} style={{ overflow: 'visible' }}>
                  <div
                    data-solar-card="true"
                    dir="rtl"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="w-[248px] bg-white/98 dark:bg-[#121215]/98 backdrop-blur-xs border border-blue-300 dark:border-blue-500/70 rounded-2xl p-2.5 shadow-2xl space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-blue-700 dark:text-blue-300 truncate">
                        إعدادات {meta.nameAr}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowNodeSettings(false)}
                        className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      <label className="col-span-2 font-bold text-slate-700 dark:text-slate-300">
                        الاسم
                        <input
                          type="text"
                          value={selectedNode.label}
                          onChange={(e) =>
                            onChangeNodes((prev) =>
                              prev.map((n) =>
                                n.id === selectedNode.id ? { ...n, label: e.target.value } : n
                              )
                            )
                          }
                          className="w-full mt-0.5 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-900 dark:text-white text-xs font-bold"
                        />
                      </label>

                      {selectedNode.watts !== undefined && (
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          القدرة (W)
                          <input
                            type="number"
                            min={1}
                            value={selectedNode.watts}
                            onChange={(e) =>
                              onChangeNodes((prev) =>
                                prev.map((n) =>
                                  n.id === selectedNode.id
                                    ? { ...n, watts: Math.max(1, Number(e.target.value)) }
                                    : n
                                )
                              )
                            }
                            className="w-full mt-0.5 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech font-bold"
                          />
                        </label>
                      )}

                      {selectedNode.volts !== undefined && (
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          الجهد (V)
                          <input
                            type="number"
                            min={1}
                            value={selectedNode.volts}
                            onChange={(e) =>
                              onChangeNodes((prev) =>
                                prev.map((n) =>
                                  n.id === selectedNode.id
                                    ? { ...n, volts: Math.max(1, Number(e.target.value)) }
                                    : n
                                )
                              )
                            }
                            className="w-full mt-0.5 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech font-bold"
                          />
                        </label>
                      )}

                      {selectedNode.amps !== undefined && (
                        <label className="font-bold text-slate-700 dark:text-slate-300">
                          الأمبير / السعة
                          <input
                            type="number"
                            min={1}
                            value={selectedNode.amps}
                            onChange={(e) =>
                              onChangeNodes((prev) =>
                                prev.map((n) =>
                                  n.id === selectedNode.id
                                    ? { ...n, amps: Math.max(1, Number(e.target.value)) }
                                    : n
                                )
                              )
                            }
                            className="w-full mt-0.5 px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-slate-900 dark:text-white font-mono-tech font-bold"
                          />
                        </label>
                      )}
                    </div>
                  </div>
                </foreignObject>
              );
            })()}
          </g>
        </svg>

        {/* Select-All Bulk Action Bar */}
        {allSelected && nodes.length > 0 && (
          <div
            data-solar-card="true"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-white/95 dark:bg-[#121215]/95 border border-cyan-400 rounded-xl px-3 py-1.5 shadow-xl"
          >
            <span className="text-xs font-extrabold text-cyan-700 dark:text-cyan-300">
              تم تحديد الكل ({nodes.length})
            </span>
            <button
              type="button"
              onClick={() => setConfirmCanvasAction('reset_all')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>حذف الكل</span>
            </button>
            <button
              type="button"
              onClick={() => setAllSelected(false)}
              className="px-2 py-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        )}



        {/* Solar Hardware Catalog Drawer */}
        {showCatalog && (
          <div
            onClick={() => setShowCatalog(false)}
            className="absolute inset-0 z-30 bg-slate-950/40 backdrop-blur-[1px] flex justify-start"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-72 max-w-[85%] h-full bg-white dark:bg-[#121215] border-l border-blue-200 dark:border-[#26262b] p-3 flex flex-col gap-2.5 shadow-2xl overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-1.5 border-b border-blue-100 dark:border-[#26262b]">
                <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                  عناصر الطاقة الشمسية
                </span>
                <button
                  type="button"
                  onClick={() => setShowCatalog(false)}
                  className="p-1 rounded-lg bg-[#f4f8ff] dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {['التوليد والتخزين', 'الحماية والقواطع', 'التحويل والتحكم', 'الأحمال'].map((cat) => (
                <div key={cat} className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-blue-700 dark:text-blue-400">
                    {cat}
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {Object.values(SOLAR_BUILDER_CATALOG)
                      .filter((c) => c.categoryAr === cat)
                      .map((item) => (
                        <button
                          key={item.type}
                          type="button"
                          onClick={() => handleAddCatalogNode(item.type)}
                          className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] hover:bg-blue-600 hover:text-white border border-blue-200 dark:border-[#26262b] text-xs font-extrabold text-slate-900 dark:text-slate-100 cursor-pointer transition-colors"
                        >
                          <span>{item.nameAr}</span>
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Modal for Delete Wires / Clear All */}
      {confirmCanvasAction && (
        <div
          onClick={() => setConfirmCanvasAction(null)}
          className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-white dark:bg-[#121215] border border-blue-200 dark:border-[#26262b] rounded-2xl p-4 shadow-2xl space-y-3 text-right"
          >
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {confirmCanvasAction === 'clear_wires'
                ? 'فك جميع الأسلاك؟'
                : 'مسح اللوحة بالكامل؟'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {confirmCanvasAction === 'clear_wires'
                ? 'سيتم حذف جميع التوصيلات مع إبقاء العناصر في مكانها. يمكنك التراجع خطوة واحدة.'
                : 'سيتم حذف جميع العناصر والأسلاك من اللوحة. يمكنك التراجع خطوة واحدة بعدها.'}
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmCanvasAction(null)}
                className="px-3.5 py-2 rounded-xl bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => {
                  pushUndoSnapshot();
                  if (confirmCanvasAction === 'clear_wires') {
                    onChangeWires([]);
                    setWiringFrom(null);
                    setSelectedWireId(null);
                  } else {
                    onChangeNodes([]);
                    onChangeWires([]);
                    setSelectedNodeId(null);
                    setSelectedWireId(null);
                    setAllSelected(false);
                    setShowNodeSettings(false);
                    setWiringFrom(null);
                  }
                  setConfirmCanvasAction(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold cursor-pointer"
              >
                تأكيد
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
