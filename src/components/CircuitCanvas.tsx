import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Info,
  Maximize2,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  CATALOG_ITEMS_BY_ID,
  getCatalogImageMeta,
  getCatalogItemImageFile,
  getCatalogItemImageUrl,
  mapLegacyCanvasTypeToCatalogId,
} from '../data/assets';
import { type CatalogItem } from '../data/catalogManifest';
import { COMPONENT_CATALOG } from '../data/componentCatalog';
import { soundEngine } from '../utils/soundEngine';
import {
  ComponentType,
  PlacedComponent,
  SchematicTitleBlock,
  SimulationResult,
  TextAnnotation,
  Wire,
  WireColor,
} from '../types/circuit';
import { PAPER_DIMENSIONS } from '../utils/exportHelpers';
import { usePinchZoomToPoint } from '../utils/usePinchZoom';
import { type ElementFullInfo } from '../data/elementNames';
import { buildCatalogElementInfo } from './ComponentPalette';
import { IecSymbolSvg } from './IecSymbolSvg';
import {
  ElementDetailsModal,
  LongPressTooltip,
  type ActiveTooltipState,
} from './LongPressTooltip';
import { RealisticDeviceSvg } from './RealisticDeviceSvg';
import { HomeDeviceSimulator } from './HomeDeviceSimulator';
import { HOME_DEVICE_TERMINALS, getFittedImageBox } from '../data/homeTerminalMap';

import { DEVELOPER_NAME, getBrandingFooterText } from '../config/branding';

const QUICK_COLORS = ['#facc15', '#ef4444', '#22c55e', '#38bdf8', '#f97316', '#f8fafc'];
const WIRE_COLOR_OPTIONS: { hex: WireColor; label: string }[] = [
  { hex: '#dc2626', label: 'أحمر (L)' },
  { hex: '#0284c7', label: 'أزرق (N)' },
  { hex: '#92400e', label: 'بني (L1)' },
  { hex: '#1e293b', label: 'أسود (L2)' },
  { hex: '#64748b', label: 'رمادي (L3)' },
  { hex: '#d97706', label: 'برتقالي (تحكم)' },
];
const WIRE_THICKNESS_OPTIONS: { width: number; label: string }[] = [
  { width: 2, label: 'رفيع' },
  { width: 3.5, label: 'وسط' },
  { width: 5.5, label: 'سميك' },
];
const FRAME_PAD = 24;

function rotatePoint(dx: number, dy: number, w: number, h: number, rot: 0 | 90 | 180 | 270 = 0) {
  const cx = w / 2;
  const cy = h / 2;
  const rx = dx - cx;
  const ry = dy - cy;
  switch (rot) {
    case 90:
      return { dx: cx - ry, dy: cy + rx };
    case 180:
      return { dx: cx - rx, dy: cy - ry };
    case 270:
      return { dx: cx + ry, dy: cy - rx };
    default:
      return { dx, dy };
  }
}

interface CircuitCanvasProps {
  sheetRef?: React.RefObject<HTMLDivElement | null>;
  components: PlacedComponent[];
  wires: Wire[];
  annotations: TextAnnotation[];
  titleBlock: SchematicTitleBlock;
  simulation: SimulationResult;
  viewMode: 'iec' | 'realistic';
  selectedComponentId: string | null;
  selectedComponentIds: string[];
  selectedWireId: string | null;
  selectedAnnotationId: string | null;
  activeWireColor: WireColor;
  onSelectComponent: (id: string | null) => void;
  onSelectComponents: (ids: string[]) => void;
  onSelectWire: (id: string | null) => void;
  onSelectAnnotation: (id: string | null) => void;
  onMoveComponent: (id: string, x: number, y: number) => void;
  onMoveMultipleComponents: (positions: { id: string; x: number; y: number }[]) => void;
  onMoveAnnotation: (id: string, x: number, y: number) => void;
  onUpdateAnnotation: (id: string, patch: Partial<TextAnnotation>) => void;
  onDeleteAnnotation: (id: string) => void;
  onDropNewComponent: (type: ComponentType, x: number, y: number, catalogId?: string) => void;
  onAddWire: (
    fromCompId: string,
    fromTermId: string,
    toCompId: string,
    toTermId: string
  ) => void;
  onDeleteWire: (wireId: string) => void;
  onUpdateWire?: (wireId: string, patch: Partial<Wire>) => void;
  onUpdateComponent: (id: string, patch: Partial<PlacedComponent>) => void;
  onDeleteComponent: (id: string) => void;
  onDeleteMultipleComponents: (ids: string[]) => void;
  onDuplicateComponent: (id: string) => void;
  onDuplicateMultipleComponents: (ids: string[]) => void;
  onComponentInteractiveAction: (
    compId: string,
    action: 'toggle' | 'press' | 'release' | 'press_down' | 'press_up' | 'reset' | 'test_trip' | 'gang' | 'fan_up' | 'fan_down' | 'flip',
    gangIndex?: number
  ) => void;
  onOpenTitleBlockSettings?: () => void;
  onDismissOverlays?: () => void;
  fitTrigger?: number;
  isResidential?: boolean;
  viewportCenterRef?: React.MutableRefObject<{ x: number; y: number }>;
}

interface PendingWireStart {
  componentId: string;
  terminalId: string;
  label: string;
  x: number;
  y: number;
  nx: number;
  ny: number;
}

function getSmoothScrewWirePath(
  x1: number,
  y1: number,
  nx1: number,
  ny1: number,
  x2: number,
  y2: number,
  nx2: number,
  ny2: number,
  idxSeed: number
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return `M ${x1} ${y1} L ${x2} ${y2}`;

  const stagger = ((idxSeed % 5) - 2) * 6;
  const handleLen = Math.min(135, Math.max(38, dist * 0.42)) + Math.abs(stagger);
  // Subtle natural sag perpendicular to chord so parallel wires never collapse
  const c1x = x1 + nx1 * handleLen + (ny1 !== 0 ? stagger : 0);
  const c1y = y1 + ny1 * handleLen + (nx1 !== 0 ? stagger : 0);
  const c2x = x2 + nx2 * handleLen + (ny2 !== 0 ? stagger : 0);
  const c2y = y2 + ny2 * handleLen + (nx2 !== 0 ? stagger : 0);
  return `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`;
}

function getLocalExitNormal(
  dx: number,
  dy: number,
  w: number,
  h: number
): { nx: number; ny: number } {
  const rx = dx / Math.max(1, w);
  const ry = dy / Math.max(1, h);
  if (ry <= 0.28) return { nx: 0, ny: -1 };
  if (ry >= 0.72) return { nx: 0, ny: 1 };
  if (rx <= 0.22) return { nx: -1, ny: 0 };
  if (rx >= 0.78) return { nx: 1, ny: 0 };
  // Fall back to dominant direction from center
  const cx = rx - 0.5;
  const cy = ry - 0.5;
  if (Math.abs(cy) >= Math.abs(cx)) return { nx: 0, ny: cy < 0 ? -1 : 1 };
  return { nx: cx < 0 ? -1 : 1, ny: 0 };
}

function rotateNormalVector(
  nx: number,
  ny: number,
  rotationDeg: number
): { nx: number; ny: number } {
  const r = (((rotationDeg % 360) + 360) % 360);
  if (r === 90) return { nx: -ny, ny: nx };
  if (r === 180) return { nx: -nx, ny: -ny };
  if (r === 270) return { nx: ny, ny: -nx };
  return { nx, ny };
}

function getCompCatalogItem(comp: PlacedComponent): CatalogItem | undefined {
  const cid = comp.catalogId ?? mapLegacyCanvasTypeToCatalogId(comp.type);
  return cid ? CATALOG_ITEMS_BY_ID[cid] : undefined;
}

function hasPhotoSimulator(comp: PlacedComponent): boolean {
  const catItem = getCompCatalogItem(comp);
  return Boolean(catItem && getCatalogItemImageUrl(catItem, 'front'));
}

function getCompBoxSize(
  comp: PlacedComponent,
  defWidth: number,
  defHeight: number
): { width: number; height: number; baseWidth: number; baseHeight: number } {
  const s = comp.scale ?? 1;
  const catItem = getCompCatalogItem(comp);
  if (catItem && getCatalogItemImageUrl(catItem, 'front')) {
    const view: 'front' | 'rear' =
      catItem.images.length > 1 && comp.state.showBack ? 'rear' : 'front';
    const meta = getCatalogImageMeta(getCatalogItemImageFile(catItem, view));
    if (meta && meta.aspectRatio > 0) {
      const targetMax = Math.max(122, Math.min(148, Math.max(defWidth, defHeight) * 1.15));
      const baseWidth = meta.aspectRatio >= 1 ? targetMax : targetMax * meta.aspectRatio;
      const baseHeight = meta.aspectRatio >= 1 ? targetMax / meta.aspectRatio : targetMax;
      return { width: baseWidth * s, height: baseHeight * s, baseWidth, baseHeight };
    }
  }
  return { width: defWidth * s, height: defHeight * s, baseWidth: defWidth, baseHeight: defHeight };
}

function buildCatalogItemFullInfo(comp: PlacedComponent): ElementFullInfo {
  const catalogItem = getCompCatalogItem(comp);
  if (!catalogItem) return buildCatalogElementInfo(comp.type);
  const imgUrl = getCatalogItemImageUrl(catalogItem, 'front');
  return {
    id: catalogItem.id,
    shortCode: catalogItem.spec.slice(0, 12),
    fullNameAr: catalogItem.titleAr,
    enName: catalogItem.titleEn,
    categoryAr: catalogItem.categoryLabel,
    functionAr: catalogItem.purposeAr,
    howItWorksAr: catalogItem.workingAr,
    extraSpecAr: catalogItem.spec,
    wiringAr: catalogItem.wiringAr,
    wiringNotesAr: catalogItem.wiringAr,
    safetyTipAr: 'تأكد من فصل القاطع الرئيسي والتحقق من عدم وجود جهد قبل لمس أو تعديل أي توصيل.',
    artworkKind: comp.type,
    imageUrl: imgUrl,
    pins: catalogItem.terminals.map((t) => ({ pin: t, desc: 'طرف توصيل كهربائي' })),
  };
}

export const CircuitCanvas: React.FC<CircuitCanvasProps> = ({
  sheetRef,
  components,
  wires,
  annotations,
  titleBlock,
  simulation,
  viewMode,
  selectedComponentId,
  selectedComponentIds,
  selectedWireId,
  selectedAnnotationId,
  activeWireColor,
  onSelectComponent,
  onSelectComponents,
  onSelectWire,
  onSelectAnnotation,
  onMoveComponent,
  onMoveMultipleComponents,
  onMoveAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onDropNewComponent,
  onAddWire,
  onDeleteWire,
  onUpdateWire,
  onUpdateComponent,
  onDeleteComponent,
  onDeleteMultipleComponents,
  onDuplicateComponent,
  onDuplicateMultipleComponents,
  onComponentInteractiveAction,
  onOpenTitleBlockSettings,
  onDismissOverlays,
  fitTrigger = 0,
  isResidential = false,
  viewportCenterRef,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(isResidential ? 0.85 : 0.62);
  const [pan, setPan] = useState({ x: 24, y: 18 });
  const [pendingWire, setPendingWire] = useState<PendingWireStart | null>(null);
  const [pointerWorld, setPointerWorld] = useState<{ x: number; y: number } | null>(null);
  const [longPressTooltip, setLongPressTooltip] = useState<ActiveTooltipState | null>(null);
  const [detailsInfo, setDetailsInfo] = useState<ElementFullInfo | null>(null);
  const [popoverExpanded, setPopoverExpanded] = useState(false);
  const [popoverTab, setPopoverTab] = useState<'control' | 'details'>('control');
  const [wireTapAnchor, setWireTapAnchor] = useState<{ wireId: string; worldX: number; worldY: number } | null>(null);
  const [wireDetailsOpen, setWireDetailsOpen] = useState(false);
  const [motorSoundMuted, setMotorSoundMuted] = useState(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const motorAudioNodesRef = useRef<{
    osc1: OscillatorNode;
    osc2: OscillatorNode;
    gain: GainNode;
  } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  useEffect(() => () => clearLongPress(), [clearLongPress]);

  // Clear wire details popover when wire is deselected or deleted
  useEffect(() => {
    if (!selectedWireId) {
      setWireTapAnchor(null);
      setWireDetailsOpen(false);
    } else if (wireTapAnchor && wireTapAnchor.wireId !== selectedWireId) {
      setWireTapAnchor(null);
      setWireDetailsOpen(false);
    }
  }, [selectedWireId, wireTapAnchor]);

  // Realistic Web Audio motor hum while simulation is running and any motor (lp_36/lp_37) is running
  const hasMotorComponent = useMemo(
    () =>
      components.some(
        (c) =>
          c.type === 'lp_36' ||
          c.type === 'lp_37' ||
          c.catalogId === 'motor-1ph-pump' ||
          c.catalogId === 'motor-3ph-motor'
      ),
    [components]
  );
  const anyMotorRunning = useMemo(() => {
    if (!simulation.isRunning || motorSoundMuted) return false;
    return components.some((c) => {
      if (
        c.type !== 'lp_36' &&
        c.type !== 'lp_37' &&
        c.catalogId !== 'motor-1ph-pump' &&
        c.catalogId !== 'motor-3ph-motor'
      ) {
        return false;
      }
      return Boolean(simulation.motorStates[c.id]?.running);
    });
  }, [simulation.isRunning, simulation.motorStates, components, motorSoundMuted]);

  useEffect(() => {
    const stopNodes = () => {
      const nodes = motorAudioNodesRef.current;
      if (nodes) {
        try {
          const ctx = audioCtxRef.current;
          if (ctx) {
            nodes.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
          }
          setTimeout(() => {
            try { nodes.osc1.stop(); } catch { /* ignore */ }
            try { nodes.osc2.stop(); } catch { /* ignore */ }
            try { nodes.osc1.disconnect(); } catch { /* ignore */ }
            try { nodes.osc2.disconnect(); } catch { /* ignore */ }
            try { nodes.gain.disconnect(); } catch { /* ignore */ }
          }, 120);
        } catch {
          // ignore
        }
        motorAudioNodesRef.current = null;
      }
    };

    if (!anyMotorRunning) {
      stopNodes();
      return;
    }

    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtor();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      if (!motorAudioNodesRef.current) {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc1.type = 'sawtooth';
        osc1.frequency.setValueAtTime(52, ctx.currentTime);
        osc2.type = 'triangle';
        osc2.frequency.setValueAtTime(104, ctx.currentTime);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(220, ctx.currentTime);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc1.start();
        osc2.start();
        gain.gain.setTargetAtTime(0.06, ctx.currentTime, 0.18);
        motorAudioNodesRef.current = { osc1, osc2, gain };
      }
    } catch {
      // Audio playback may be blocked on restricted environments
    }

    return () => {
      // Only stop when effect tears down on unmount or dependency turns false
    };
  }, [anyMotorRunning]);

  useEffect(() => {
    return () => {
      const nodes = motorAudioNodesRef.current;
      if (nodes) {
        try { nodes.osc1.stop(); } catch { /* ignore */ }
        try { nodes.osc2.stop(); } catch { /* ignore */ }
        motorAudioNodesRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        try { void audioCtxRef.current.close(); } catch { /* ignore */ }
      }
    };
  }, []);

  const paperSize = titleBlock.paperSize ?? 'A4';
  const paperDims = PAPER_DIMENSIONS[paperSize];
  const innerW = paperDims.widthPx - FRAME_PAD * 2;
  const innerH = paperDims.heightPx - FRAME_PAD * 2;

  useEffect(() => {
    if (!viewportCenterRef) return;
    const rect = containerRef.current?.getBoundingClientRect();
    const viewW = rect?.width ?? 600;
    const viewH = rect?.height ?? 450;
    const safeZoom = Math.max(0.25, zoom);
    const rawX = Math.round((viewW / 2 - pan.x) / safeZoom - FRAME_PAD);
    const rawY = Math.round((viewH / 2 - pan.y) / safeZoom - FRAME_PAD);
    const centerX = isResidential ? rawX : Math.max(24, Math.min(innerW - 140, rawX));
    const centerY = isResidential ? rawY : Math.max(24, Math.min(innerH - 60, rawY));
    viewportCenterRef.current = { x: centerX, y: centerY };
  }, [pan, zoom, innerW, innerH, isResidential, viewportCenterRef]);

  const pinchHandlers = usePinchZoomToPoint(containerRef, zoom, setZoom, pan, setPan, 0.25, 2.2);

  const selectedComp = useMemo(
    () =>
      selectedComponentIds.length <= 1
        ? components.find((c) => c.id === selectedComponentId) ?? null
        : null,
    [components, selectedComponentId, selectedComponentIds.length]
  );

  const selectedAnn = useMemo(
    () => annotations.find((a) => a.id === selectedAnnotationId) ?? null,
    [annotations, selectedAnnotationId]
  );

  const selectedSet = useMemo(() => {
    const s = new Set(selectedComponentIds);
    if (selectedComponentId) s.add(selectedComponentId);
    return s;
  }, [selectedComponentIds, selectedComponentId]);

  const didDragRef = useRef(false);
  const dragStateRef = useRef<
    | {
        mode: 'component';
        id: string;
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
      }
    | {
        mode: 'multi_component';
        startClientX: number;
        startClientY: number;
        items: { id: string; origX: number; origY: number }[];
      }
    | {
        mode: 'annotation';
        id: string;
        startClientX: number;
        startClientY: number;
        origX: number;
        origY: number;
      }
    | {
        mode: 'resize_component';
        id: string;
        startClientX: number;
        startClientY: number;
        origScale: number;
        baseDiag: number;
      }
    | {
        mode: 'pan';
        startClientX: number;
        startClientY: number;
        origPanX: number;
        origPanY: number;
      }
    | null
  >(null);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      const worldX = (clientX - rect.left - pan.x) / zoom - FRAME_PAD;
      const worldY = (clientY - rect.top - pan.y) / zoom - FRAME_PAD;
      return { x: worldX, y: worldY };
    },
    [pan, zoom]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingWire(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'INPUT' && activeTag !== 'SELECT' && activeTag !== 'TEXTAREA') {
          if (selectedWireId) onDeleteWire(selectedWireId);
          else if (selectedAnnotationId) onDeleteAnnotation(selectedAnnotationId);
          else if (selectedComponentIds.length > 1) onDeleteMultipleComponents(selectedComponentIds);
          else if (selectedComponentId) onDeleteComponent(selectedComponentId);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedWireId,
    selectedAnnotationId,
    selectedComponentId,
    selectedComponentIds,
    onDeleteWire,
    onDeleteAnnotation,
    onDeleteComponent,
    onDeleteMultipleComponents,
  ]);

  const handleFitToScreen = useCallback(() => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    if (isResidential) {
      if (components.length === 0) {
        const defaultZoom = Math.max(0.65, Math.min(1.05, rect.width / 640));
        setZoom(Number(defaultZoom.toFixed(2)));
        setPan({ x: Math.round(rect.width * 0.04), y: Math.round(rect.height * 0.06) });
        return;
      }

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const c of components) {
        const def = COMPONENT_CATALOG[c.type];
        const s = c.scale ?? 1;
        minX = Math.min(minX, c.x);
        minY = Math.min(minY, c.y);
        maxX = Math.max(maxX, c.x + def.width * s);
        maxY = Math.max(maxY, c.y + def.height * s);
      }

      const contentW = Math.max(260, maxX - minX + 120);
      const contentH = Math.max(240, maxY - minY + 120);
      const scaleX = (rect.width - 20) / contentW;
      const scaleY = (rect.height - 20) / contentH;
      const nextZoom = Math.max(0.42, Math.min(1.45, Math.min(scaleX, scaleY)));
      const contentCenterX = (minX + maxX) / 2 + FRAME_PAD;
      const contentCenterY = (minY + maxY) / 2 + FRAME_PAD;

      setZoom(Number(nextZoom.toFixed(2)));
      setPan({
        x: Math.round(rect.width / 2 - contentCenterX * nextZoom),
        y: Math.round(rect.height / 2 - contentCenterY * nextZoom),
      });
      return;
    }

    const padX = 4;
    const padY = 4;
    const scaleX = (rect.width - padX) / paperDims.widthPx;
    const scaleY = (rect.height - padY) / paperDims.heightPx;
    const nextZoom = Math.max(0.25, Math.min(1.8, Math.min(scaleX, scaleY)));
    const centeredX = (rect.width - paperDims.widthPx * nextZoom) / 2;
    const centeredY = Math.max(4, (rect.height - paperDims.heightPx * nextZoom) / 2);

    setZoom(Number(nextZoom.toFixed(2)));
    setPan({ x: Math.round(centeredX), y: Math.round(centeredY) });
  }, [isResidential, components, paperDims.widthPx, paperDims.heightPx]);

  useEffect(() => {
    const timer = setTimeout(() => handleFitToScreen(), 70);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paperSize, fitTrigger, isResidential]);

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.deltaY === 0) return;
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    setZoom((z) => {
      const next = Math.max(0.25, Math.min(2.2, Number((z * factor).toFixed(3))));
      return next;
    });
  };

  const getTerminalAbsPos = (comp: PlacedComponent, terminalId: string) => {
    const def = COMPONENT_CATALOG[comp.type];
    const s = comp.scale ?? 1;
    const { width: w, height: h, baseWidth, baseHeight } = getCompBoxSize(comp, def.width, def.height);

    const catItem = getCompCatalogItem(comp);
    if (hasPhotoSimulator(comp) && catItem) {
      const pins = HOME_DEVICE_TERMINALS[catItem.id];
      const imgFile = getCatalogItemImageFile(catItem, comp.state.showBack ? 'rear' : 'front');
      const meta = getCatalogImageMeta(imgFile);
      if (pins && pins.length > 0 && meta) {
        const directPin = pins.find((p) => p.id === terminalId);
        const idx = directPin ? -1 : def.terminals.findIndex((term) => term.id === terminalId);
        const mappedPin = directPin ?? (idx >= 0 ? pins[idx % pins.length] : pins[0]);
        const fit = getFittedImageBox(w, h, meta.aspectRatio);
        const localX = fit.left + (mappedPin.xPct / 100) * fit.width;
        const localY = fit.top + (mappedPin.yPct / 100) * fit.height;
        const localN = getLocalExitNormal(localX / s, localY / s, baseWidth, baseHeight);
        const r = rotatePoint(localX, localY, w, h, comp.rotation ?? 0);
        const rotN = rotateNormalVector(localN.nx, localN.ny, comp.rotation ?? 0);
        return { x: comp.x + r.dx, y: comp.y + r.dy, dy: r.dy, nx: rotN.nx, ny: rotN.ny };
      }
    }

    const tIdx = def.terminals.findIndex((term) => term.id === terminalId);
    const t = tIdx >= 0 ? def.terminals[tIdx] : undefined;
    if (!t) return { x: comp.x, y: comp.y, dy: 0, nx: 0, ny: -1 };

    const localX = t.dx * s;
    const localY = t.dy * s;
    const localN = getLocalExitNormal(t.dx, t.dy, def.width, def.height);

    const r = rotatePoint(localX, localY, w, h, comp.rotation ?? 0);
    const rotN = rotateNormalVector(localN.nx, localN.ny, comp.rotation ?? 0);
    return { x: comp.x + r.dx, y: comp.y + r.dy, dy: r.dy, nx: rotN.nx, ny: rotN.ny };
  };

  const handleTerminalClick = (
    e: React.MouseEvent | React.PointerEvent,
    comp: PlacedComponent,
    terminalId: string,
    termLabel: string,
    absX: number,
    absY: number,
    nx = 0,
    ny = -1
  ) => {
    e.stopPropagation();
    if (!pendingWire) {
      setPendingWire({
        componentId: comp.id,
        terminalId,
        label: `${comp.label} (${termLabel})`,
        x: absX,
        y: absY,
        nx,
        ny,
      });
      setPointerWorld({ x: absX, y: absY });
      return;
    }

    if (pendingWire.componentId === comp.id && pendingWire.terminalId === terminalId) {
      // Keep selection alive so user cancels explicitly with the X button
      return;
    }

    onAddWire(pendingWire.componentId, pendingWire.terminalId, comp.id, terminalId);
    setPendingWire(null);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    clearLongPress();
    setLongPressTooltip(null);
    try {
      containerRef.current?.setPointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    // Keep pendingWire active when tapping/panning elsewhere in the workspace;
    // user cancels wiring explicitly via the X button in the top bar.
    if (!pendingWire) {
      onSelectComponent(null);
      onSelectComponents([]);
      onSelectWire(null);
      setWireTapAnchor(null);
      setWireDetailsOpen(false);
      onSelectAnnotation(null);
      onDismissOverlays?.();
    }
    didDragRef.current = false;
    dragStateRef.current = {
      mode: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (longPressOriginRef.current) {
      const ldx = e.clientX - longPressOriginRef.current.x;
      const ldy = e.clientY - longPressOriginRef.current.y;
      if (ldx * ldx + ldy * ldy > 100) {
        clearLongPress();
      }
    }
    if (pendingWire) {
      setPointerWorld(clientToWorld(e.clientX, e.clientY));
    }
    const drag = dragStateRef.current;
    if (!drag) return;

    if (drag.mode === 'component') {
      const dist = Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY);
      if (dist > 3) {
        didDragRef.current = true;
        clearLongPress();
      }
      const dx = (e.clientX - drag.startClientX) / zoom;
      const dy = (e.clientY - drag.startClientY) / zoom;
      if (isResidential) {
        onMoveComponent(drag.id, Math.round(drag.origX + dx), Math.round(drag.origY + dy));
      } else {
        const snappedX = Math.max(10, Math.min(innerW - 120, Math.round((drag.origX + dx) / 10) * 10));
        const snappedY = Math.max(10, Math.min(innerH - 120, Math.round((drag.origY + dy) / 10) * 10));
        onMoveComponent(drag.id, snappedX, snappedY);
      }
    } else if (drag.mode === 'multi_component') {
      if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) > 3) {
        didDragRef.current = true;
        clearLongPress();
      }
      if (isResidential) {
        const dx = Math.round((e.clientX - drag.startClientX) / zoom);
        const dy = Math.round((e.clientY - drag.startClientY) / zoom);
        onMoveMultipleComponents(
          drag.items.map((item) => ({
            id: item.id,
            x: item.origX + dx,
            y: item.origY + dy,
          }))
        );
      } else {
        const dx = Math.round((e.clientX - drag.startClientX) / zoom / 10) * 10;
        const dy = Math.round((e.clientY - drag.startClientY) / zoom / 10) * 10;
        onMoveMultipleComponents(
          drag.items.map((item) => ({
            id: item.id,
            x: Math.max(10, Math.min(innerW - 120, item.origX + dx)),
            y: Math.max(10, Math.min(innerH - 120, item.origY + dy)),
          }))
        );
      }
    } else if (drag.mode === 'annotation') {
      const dx = (e.clientX - drag.startClientX) / zoom;
      const dy = (e.clientY - drag.startClientY) / zoom;
      if (isResidential) {
        onMoveAnnotation(drag.id, Math.round(drag.origX + dx), Math.round(drag.origY + dy));
      } else {
        const snappedX = Math.max(10, Math.min(innerW - 80, Math.round((drag.origX + dx) / 10) * 10));
        const snappedY = Math.max(10, Math.min(innerH - 50, Math.round((drag.origY + dy) / 10) * 10));
        onMoveAnnotation(drag.id, snappedX, snappedY);
      }
    } else if (drag.mode === 'resize_component') {
      didDragRef.current = true;
      clearLongPress();
      const dx = (e.clientX - drag.startClientX) / zoom;
      const dy = (e.clientY - drag.startClientY) / zoom;
      const delta = (-dx + dy) * 0.7;
      const nextScale = Math.max(
        0.45,
        Math.min(2.8, Number((drag.origScale * (1 + delta / Math.max(60, drag.baseDiag))).toFixed(2)))
      );
      onUpdateComponent(drag.id, { scale: nextScale });
    } else if (drag.mode === 'pan') {
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      setPan({ x: drag.origPanX + dx, y: drag.origPanY + dy });
    }
  };

  const handleCanvasPointerUp = (e?: React.PointerEvent) => {
    clearLongPress();
    if (e) {
      try {
        containerRef.current?.releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
    }
    dragStateRef.current = null;
  };

  const faultCompIds = new Set(simulation.faults.flatMap((f) => f.componentIds));
  const faultWireIds = new Set(simulation.faults.flatMap((f) => f.wireIds));
  const compMap = new Map(components.map((c) => [c.id, c]));

  const colLabels = useMemo(
    () => Array.from({ length: paperDims.cols }, (_, i) => String(i + 1)),
    [paperDims.cols]
  );
  const rowLabels = useMemo(
    () => Array.from({ length: paperDims.rows }, (_, i) => String.fromCharCode(65 + i)),
    [paperDims.rows]
  );

  const revisions = titleBlock.revisions ?? [];
  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div
      ref={containerRef}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={handleCanvasPointerUp}
      onPointerCancel={handleCanvasPointerUp}
      onLostPointerCapture={handleCanvasPointerUp}
      onTouchStart={(e) => {
        if (e.touches.length === 2) {
          dragStateRef.current = null;
        }
        pinchHandlers.onTouchStart(e);
      }}
      onTouchMove={pinchHandlers.onTouchMove}
      onTouchEnd={pinchHandlers.onTouchEnd}
      onWheel={handleWheelZoom}
      onDragOver={(e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(e) => {
        e.preventDefault();
        const type = e.dataTransfer.getData('application/x-electric-component') as ComponentType;
        const catalogId = e.dataTransfer.getData('application/x-catalog-id') || undefined;
        if (type && COMPONENT_CATALOG[type]) {
          const pos = clientToWorld(e.clientX, e.clientY);
          const def = COMPONENT_CATALOG[type];
          const dropX = isResidential
            ? Math.round(pos.x - def.width / 2)
            : Math.max(20, Math.min(innerW - def.width - 20, pos.x - def.width / 2));
          const dropY = isResidential
            ? Math.round(pos.y - def.height / 2)
            : Math.max(20, Math.min(innerH - def.height - 20, pos.y - def.height / 2));
          onDropNewComponent(type, dropX, dropY, catalogId);
        }
      }}
      className={`relative w-full h-full overflow-hidden touch-none select-none cursor-grab active:cursor-grabbing ${
        isResidential
          ? 'bg-[#eef5ff] dark:bg-[#000000]'
          : 'bg-[#e4ecf8] dark:bg-[#14181f]'
      } print:bg-white`}
    >
      {/* Pending terminal cancel popover is rendered in screen-space right next to the selected terminal */}

      {/* Selected Wire Floating Bar is now rendered in screen-space directly beside the tapped wire */}

      {/* Selected Text Annotation Floating Bar (Icon-only Delete) */}
      {selectedAnn && !pendingWire && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="export-exclude print:hidden absolute top-3 right-3 left-3 sm:left-auto z-30 flex flex-wrap items-center gap-2 bg-white/95 dark:bg-[#121215]/95 backdrop-blur-sm border border-blue-300 dark:border-[#26262b] px-3 py-2 rounded-xl shadow-xl"
        >
          <input
            type="text"
            value={selectedAnn.text}
            onChange={(e) => onUpdateAnnotation(selectedAnn.id, { text: e.target.value })}
            placeholder="اكتب ملاحظة..."
            className="px-2.5 py-1 rounded-lg border border-blue-200 dark:border-[#26262b] bg-[#f4f8ff] dark:bg-[#0c0c0f] text-xs font-bold text-slate-900 dark:text-white min-w-[140px]"
          />
          <div className="flex items-center gap-1">
            {['#1e293b', '#dc2626', '#0284c7', '#15803d', '#d97706', '#f8fafc'].map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onUpdateAnnotation(selectedAnn.id, { color: hex })}
                style={{ backgroundColor: hex }}
                className={`w-4 h-4 rounded-full border cursor-pointer ${
                  selectedAnn.color === hex ? 'ring-2 ring-blue-500 scale-110' : 'border-slate-400'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-1 bg-[#f4f8ff] dark:bg-[#0c0c0f] border border-blue-200 dark:border-[#26262b] rounded-lg px-1.5 py-0.5 text-xs">
            <button
              type="button"
              onClick={() =>
                onUpdateAnnotation(selectedAnn.id, {
                  fontSize: Math.max(11, (selectedAnn.fontSize ?? 14) - 2),
                })
              }
              className="px-1.5 font-bold cursor-pointer"
            >
              A-
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateAnnotation(selectedAnn.id, {
                  fontSize: Math.min(28, (selectedAnn.fontSize ?? 14) + 2),
                })
              }
              className="px-1.5 font-bold cursor-pointer"
            >
              A+
            </button>
          </div>
          <button
            type="button"
            onClick={() => onDeleteAnnotation(selectedAnn.id)}
            title="حذف النص"
            aria-label="حذف النص"
            className="flex items-center justify-center p-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectAnnotation(null)}
            title="إلغاء التحديد"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Multi-Component Selection Floating Bar (Icon-only Duplicate & Delete) */}
      {selectedComponentIds.length > 1 && !pendingWire && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="export-exclude print:hidden absolute top-3 right-3 z-30 flex items-center gap-2 bg-white/95 dark:bg-[#121215]/95 backdrop-blur-sm border border-blue-300 dark:border-[#26262b] px-3 py-1.5 rounded-xl shadow-xl"
        >
          <span className="text-xs font-extrabold text-blue-700 dark:text-blue-300">
            تم تحديد {selectedComponentIds.length} عناصر
          </span>
          <button
            type="button"
            onClick={() => onDuplicateMultipleComponents(selectedComponentIds)}
            title="نسخ العناصر المحددة"
            aria-label="نسخ العناصر المحددة"
            className="flex items-center justify-center p-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg cursor-pointer"
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteMultipleComponents(selectedComponentIds)}
            title="حذف العناصر المحددة"
            aria-label="حذف العناصر المحددة"
            className="flex items-center justify-center p-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectComponents([]);
              onSelectComponent(null);
            }}
            title="إلغاء تحديد الكل"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#0c0c0f] text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Single component options popover is rendered directly above the component inside the transformed sheet so it moves with it while dragging */}

      {/* Zoom & Paper Size Badge */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="export-exclude print:hidden absolute bottom-3 left-3 z-30 flex items-center gap-1 bg-white/95 dark:bg-[#121215]/95 border border-blue-200 dark:border-[#2c2c32] rounded-xl p-1 shadow-lg"
      >
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.12).toFixed(2))))}
          title="تكبير"
          className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2b3340] text-slate-800 dark:text-slate-200 cursor-pointer"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <span className="px-1.5 text-xs font-mono-tech font-bold text-slate-900 dark:text-slate-200">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.12).toFixed(2))))}
          title="تصغير"
          className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2b3340] text-slate-800 dark:text-slate-200 cursor-pointer"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleFitToScreen}
          title="ملاءمة ورقة الرسم للشاشة"
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-[#2b3340] text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        {hasMotorComponent && (
          <button
            type="button"
            onClick={() => setMotorSoundMuted((m) => !m)}
            title={motorSoundMuted ? 'تشغيل صوت المحرك' : 'كتم صوت المحرك'}
            aria-label={motorSoundMuted ? 'تشغيل صوت المحرك' : 'كتم صوت المحرك'}
            className={`p-1.5 rounded-lg cursor-pointer ${
              motorSoundMuted
                ? 'bg-slate-200 dark:bg-[#2b3340] text-slate-500'
                : anyMotorRunning
                ? 'bg-emerald-600 text-white'
                : 'hover:bg-blue-50 dark:hover:bg-[#2b3340] text-slate-800 dark:text-slate-200'
            }`}
          >
            {motorSoundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        )}
        {!isResidential && (
          <button
            type="button"
            onClick={onOpenTitleBlockSettings}
            title="تغيير مقاس الورقة A4 / A3 وتعديل جدول المعلومات"
            className="px-2 py-1 rounded-lg bg-blue-600/10 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[11px] font-mono-tech font-extrabold cursor-pointer"
          >
            {paperSize}
          </button>
        )}
      </div>

      {/* Empty Canvas Prompt */}
      {components.length === 0 && (
        <div className="export-exclude print:hidden absolute inset-0 flex items-center justify-center pointer-events-none p-6 z-20">
          <div className="bg-white/95 dark:bg-[#121215]/95 border border-blue-200 dark:border-[#2c2c32] rounded-2xl p-5 max-w-sm text-center shadow-lg">
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {isResidential
                ? 'مساحة الكهرباء المنزلية جاهزة'
                : `ورقة الرسم الهندسي (${paperSize} أفقي) جاهزة`}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
              {isResidential
                ? 'اضغط على أيقونة الأدوات لإضافة القطع الكهربائية، ثم صل الأطراف بحرية.'
                : 'اضغط على أيقونة الأدوات لإضافة القطع الكهربائية، ثم صل الأطراف. اضغط على جدول المعلومات أسفل اليمين لتعديل بيانات المخطط.'}
            </p>
          </div>
        </div>
      )}

      {/* Landscape Engineering Drawing Sheet (True Aspect A4 / A3) */}
      <div
        ref={sheetRef}
        dir="ltr"
        style={{
          width: paperDims.widthPx,
          height: paperDims.heightPx,
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
        }}
        className={`absolute top-0 left-0 ${
          isResidential
            ? 'bg-transparent border-0 shadow-none data-[exporting=true]:bg-[#fcfaf5]'
            : 'bg-[#fcfaf5] dark:bg-[#121720] border-[3px] border-blue-950 dark:border-blue-300/70 shadow-2xl'
        } print:static print:transform-none print:shadow-none print:mx-auto print:bg-white`}
      >
        {/* Top Coordinate Margin Strip (1 .. N) */}
        {!isResidential && (
          <>
            <div
              style={{ left: FRAME_PAD, right: FRAME_PAD, height: FRAME_PAD }}
              className="pointer-events-none absolute top-0 flex border-b border-blue-950/60 dark:border-blue-300/40 text-[11px] font-mono-tech font-bold text-blue-950/80 dark:text-blue-200/80"
            >
              {colLabels.map((lbl, i) => (
                <div
                  key={lbl}
                  className={`flex-1 flex items-center justify-center ${
                    i > 0 ? 'border-l border-blue-950/40 dark:border-blue-300/30' : ''
                  }`}
                >
                  {lbl}
                </div>
              ))}
            </div>

            {/* Bottom Coordinate Margin Strip (1 .. N) */}
            <div
              style={{ left: FRAME_PAD, right: FRAME_PAD, height: FRAME_PAD }}
              className="pointer-events-none absolute bottom-0 flex border-t border-blue-950/60 dark:border-blue-300/40 text-[11px] font-mono-tech font-bold text-blue-950/80 dark:text-blue-200/80"
            >
              {colLabels.map((lbl, i) => (
                <div
                  key={lbl}
                  className={`flex-1 flex items-center justify-center ${
                    i > 0 ? 'border-l border-blue-950/40 dark:border-blue-300/30' : ''
                  }`}
                >
                  {lbl}
                </div>
              ))}
            </div>

            {/* Left Coordinate Margin Strip (A .. F/H) */}
            <div
              style={{ top: FRAME_PAD, bottom: FRAME_PAD, width: FRAME_PAD }}
              className="pointer-events-none absolute left-0 flex flex-col border-r border-blue-950/60 dark:border-blue-300/40 text-[11px] font-mono-tech font-bold text-blue-950/80 dark:text-blue-200/80"
            >
              {rowLabels.map((lbl, i) => (
                <div
                  key={lbl}
                  className={`flex-1 flex items-center justify-center ${
                    i > 0 ? 'border-t border-blue-950/40 dark:border-blue-300/30' : ''
                  }`}
                >
                  {lbl}
                </div>
              ))}
            </div>

            {/* Right Coordinate Margin Strip (A .. F/H) */}
            <div
              style={{ top: FRAME_PAD, bottom: FRAME_PAD, width: FRAME_PAD }}
              className="pointer-events-none absolute right-0 flex flex-col border-l border-blue-950/60 dark:border-blue-300/40 text-[11px] font-mono-tech font-bold text-blue-950/80 dark:text-blue-200/80"
            >
              {rowLabels.map((lbl, i) => (
                <div
                  key={lbl}
                  className={`flex-1 flex items-center justify-center ${
                    i > 0 ? 'border-t border-blue-950/40 dark:border-blue-300/30' : ''
                  }`}
                >
                  {lbl}
                </div>
              ))}
            </div>
          </>
        )}

        {/* Inner Drawing Workspace Area */}
        <div
          style={{
            left: FRAME_PAD,
            top: FRAME_PAD,
            width: innerW,
            height: innerH,
          }}
          className={`absolute overflow-visible border ${
            isResidential
              ? 'border-transparent bg-transparent'
              : `border-blue-950 dark:border-blue-300/60 overflow-hidden ${
                  viewMode === 'iec' ? 'circuit-schematic-sheet' : 'circuit-grid-bg'
                }`
          }`}
        >
          {(() => {
            const renderWireItem = (w: Wire, idx: number, isUnderlay: boolean) => {
              const fromComp = compMap.get(w.fromComponentId);
              const toComp = compMap.get(w.toComponentId);
              if (!fromComp || !toComp) return null;

              const fromDef = COMPONENT_CATALOG[fromComp.type];
              const toDef = COMPONENT_CATALOG[toComp.type];
              const fromCat = getCompCatalogItem(fromComp);
              const toCat = getCompCatalogItem(toComp);
              const fromHiddenFront =
                hasPhotoSimulator(fromComp) && fromCat
                  ? fromCat.images.length > 1 && !fromComp.state.showBack
                  : Boolean(fromDef?.backImageUrl && !fromComp.state.showBack);
              const toHiddenFront =
                hasPhotoSimulator(toComp) && toCat
                  ? toCat.images.length > 1 && !toComp.state.showBack
                  : Boolean(toDef?.backImageUrl && !toComp.state.showBack);
              const belongsUnderlay = fromHiddenFront || toHiddenFront;
              if (belongsUnderlay !== isUnderlay) return null;

              const p1 = getTerminalAbsPos(fromComp, w.fromTerminalId);
              const p2 = getTerminalAbsPos(toComp, w.toTerminalId);
              const d = getSmoothScrewWirePath(
                p1.x,
                p1.y,
                p1.nx,
                p1.ny,
                p2.x,
                p2.y,
                p2.nx,
                p2.ny,
                idx
              );

              const wireSim = simulation.energizedWires[w.id];
              const isFaulted = faultWireIds.has(w.id);
              const isSelectedWire = selectedWireId === w.id;
              const isFlowing = simulation.isRunning && wireSim?.carryingCurrent && !isFaulted;
              const isEnergizedOnly = simulation.isRunning && wireSim?.energized && !isFlowing && !isFaulted;
              const baseStroke = isFaulted
                ? '#ef4444'
                : w.color === '#1e293b'
                ? '#64748b'
                : w.color;
              const strokeW = w.strokeWidth ?? (viewMode === 'iec' ? 2.6 : 3.2);

              return (
                <g key={w.id}>
                  {/* Wide invisible hit target so tapping any wire opens its popover */}
                  {!pendingWire && (
                    <path
                      d={d}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={Math.max(22, strokeW + 16)}
                      strokeLinecap="round"
                      style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        const pt = clientToWorld(e.clientX, e.clientY);
                        onSelectComponent(null);
                        onSelectComponents([]);
                        onSelectAnnotation(null);
                        setPopoverExpanded(false);
                        onSelectWire(w.id);
                        setWireTapAnchor({ wireId: w.id, worldX: pt.x, worldY: pt.y });
                        setWireDetailsOpen(false);
                      }}
                    />
                  )}
                  {isSelectedWire && (
                    <path
                      d={d}
                      fill="none"
                      stroke="#3b82f6"
                      strokeWidth={strokeW + 6}
                      strokeLinecap="round"
                      opacity="0.45"
                      className="pointer-events-none"
                    />
                  )}
                  {isFaulted && (
                    <path
                      d={d}
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth="9"
                      strokeLinecap="round"
                      opacity="0.35"
                      className="pointer-events-none"
                    />
                  )}
                  <path
                    d={d}
                    fill="none"
                    stroke={baseStroke}
                    strokeWidth={strokeW}
                    strokeLinecap="round"
                    className="pointer-events-none"
                  />
                  {isEnergizedOnly && (
                    <path
                      d={d}
                      fill="none"
                      stroke={wireSim?.phaseTag === 'N' ? '#0284c7' : '#f59e0b'}
                      strokeWidth="5"
                      strokeLinecap="round"
                      opacity="0.32"
                      className="pointer-events-none"
                    />
                  )}
                  {isFlowing && (
                    <path
                      d={d}
                      fill="none"
                      stroke={wireSim?.phaseTag === 'N' ? '#38bdf8' : '#facc15'}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      className={`pointer-events-none ${wireSim?.phaseTag === 'N' ? 'wire-flow-neutral' : 'wire-flow-active'}`}
                    />
                  )}
                  {/* Tiny lug point right on the real screw center */}
                  <circle cx={p1.x} cy={p1.y} r="3.2" fill={baseStroke} opacity="0.92" className="pointer-events-none" />
                  <circle cx={p2.x} cy={p2.y} r="3.2" fill={baseStroke} opacity="0.92" className="pointer-events-none" />
                </g>
              );
            };

            return (
              <>
                {/* Underlay SVG Wire Layer: wires behind front-facing switches (only the part behind the switch is occluded) */}
                <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-[5]">
                  {wires.map((w, idx) => renderWireItem(w, idx, true))}
                </svg>

                {/* Overlay SVG Wire Layer: smooth real-world wires connecting directly to screw centers */}
                <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none z-[15]">
                  {wires.map((w, idx) => renderWireItem(w, idx, false))}

                  {pendingWire && pointerWorld && (
                    <path
                      d={getSmoothScrewWirePath(
                        pendingWire.x,
                        pendingWire.y,
                        pendingWire.nx,
                        pendingWire.ny,
                        pointerWorld.x,
                        pointerWorld.y,
                        -pendingWire.nx,
                        -pendingWire.ny,
                        0
                      )}
                      fill="none"
                      stroke={activeWireColor}
                      strokeWidth="3"
                      strokeDasharray="6 4"
                      opacity="0.85"
                    />
                  )}
                </svg>
              </>
            );
          })()}

          {/* Component Nodes */}
          {components.map((comp) => {
            const def = COMPONENT_CATALOG[comp.type];
            const elScale = comp.scale ?? 1;
            const { width: compW, height: compH, baseWidth, baseHeight } = getCompBoxSize(
              comp,
              def.width,
              def.height
            );
            const usePhotoSim = hasPhotoSimulator(comp);
            const isSelected = selectedSet.has(comp.id);
            const isFaulted = faultCompIds.has(comp.id);
            const coilEnergized = simulation.energizedCoils[comp.id] ?? false;
            const lampState = simulation.lampStates[comp.id];
            const motorState = simulation.motorStates[comp.id];
            const showSubtleScrewRing =
              Boolean(pendingWire) ||
              comp.type === 'lp_36' ||
              comp.type === 'lp_37' ||
              comp.type === 'lp_49';

            return (
              <div
                key={comp.id}
                dir="rtl"
                style={{
                  left: comp.x,
                  top: comp.y,
                  width: compW,
                  height: compH,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setPendingWire(null);
                  didDragRef.current = false;
                  onSelectWire(null);
                  setWireTapAnchor(null);
                  setWireDetailsOpen(false);
                  onSelectAnnotation(null);
                  setLongPressTooltip(null);
                  clearLongPress();
                  try {
                    containerRef.current?.setPointerCapture?.(e.pointerId);
                  } catch {
                    // ignore
                  }

                  const lpX = e.clientX;
                  const lpY = e.clientY;
                  longPressOriginRef.current = { x: lpX, y: lpY };
                  longPressTimerRef.current = window.setTimeout(() => {
                    try {
                      navigator.vibrate?.(22);
                    } catch {
                      // ignore
                    }
                    setLongPressTooltip({
                      info: buildCatalogItemFullInfo(comp),
                      clientX: lpX,
                      clientY: lpY,
                    });
                    longPressTimerRef.current = null;
                  }, 500);

                  if (selectedComponentIds.length > 1 && selectedSet.has(comp.id)) {
                    const selectedItems = components
                      .filter((c) => selectedSet.has(c.id))
                      .map((c) => ({ id: c.id, origX: c.x, origY: c.y }));
                    dragStateRef.current = {
                      mode: 'multi_component',
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      items: selectedItems,
                    };
                  } else {
                    onSelectComponent(comp.id);
                    onSelectComponents([comp.id]);
                    dragStateRef.current = {
                      mode: 'component',
                      id: comp.id,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      origX: comp.x,
                      origY: comp.y,
                    };
                  }
                }}
                onContextMenu={(e) => e.preventDefault()}
                className={`absolute z-[12] cursor-move transition-shadow rounded-xl ${
                  isFaulted
                    ? 'ring-3 ring-red-500 shadow-lg shadow-red-900/40'
                    : isSelected
                    ? viewMode === 'iec'
                      ? 'ring-2 ring-blue-500/80'
                      : 'ring-2 ring-blue-500 shadow-lg shadow-blue-900/30'
                    : viewMode === 'iec'
                    ? ''
                    : 'hover:ring-1 hover:ring-blue-400/70'
                }`}
              >
                {isFaulted && (
                  <div className="absolute -top-6 right-1 flex items-center pointer-events-none">
                    <span className="flex items-center gap-0.5 text-[11px] font-bold text-white bg-red-600 px-1.5 py-0.5 rounded fault-pulse-ring">
                      <AlertTriangle className="w-3 h-3" />
                      عطل
                    </span>
                  </div>
                )}

                {/* Independent Per-Element Resize Corner Handle (only selected element scales) */}
                {isSelected && selectedComponentIds.length <= 1 && !pendingWire && (
                  <button
                    type="button"
                    aria-label="سحب لتكبير أو تصغير هذا العنصر"
                    title="اسحب لتكبير أو تصغير هذا العنصر فقط"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      didDragRef.current = true;
                      clearLongPress();
                      try {
                        containerRef.current?.setPointerCapture?.(e.pointerId);
                      } catch {
                        // ignore
                      }
                      dragStateRef.current = {
                        mode: 'resize_component',
                        id: comp.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origScale: elScale,
                        baseDiag: Math.hypot(baseWidth, baseHeight),
                      };
                    }}
                    className="export-exclude print:hidden absolute -bottom-2.5 -left-2.5 z-30 w-6 h-6 rounded-full bg-blue-600 hover:bg-blue-500 text-white border-2 border-white shadow-lg flex items-center justify-center cursor-nesw-resize"
                  >
                    <Maximize2 className="w-3 h-3 rotate-90" />
                  </button>
                )}

                <div
                  className="w-full h-full transition-transform duration-150"
                  style={{ transform: `rotate(${comp.rotation ?? 0}deg)` }}
                >
                  {usePhotoSim ? (
                    (() => {
                      const catItem = getCompCatalogItem(comp)!;
                      const imgView: 'front' | 'rear' =
                        catItem.images.length > 1 && comp.state.showBack ? 'rear' : 'front';
                      const meterState = simulation.meterStates[comp.id];
                      const socketState = simulation.socketStates[comp.id];
                      const isLivePowered =
                        simulation.isRunning &&
                        Boolean(
                          lampState?.lit ||
                            motorState?.running ||
                            coilEnergized ||
                            simulation.protectorStates[comp.id]?.active ||
                            simulation.buzzerStates[comp.id]?.ringing ||
                            meterState?.powered ||
                            socketState?.powered
                        );
                      return (
                        <div className="w-full h-full flex items-center justify-center">
                          <HomeDeviceSimulator
                            catalogId={catItem.id}
                            view={imgView}
                            powered={isLivePowered}
                            onStateChange={(st) => {
                              if (didDragRef.current) {
                                didDragRef.current = false;
                                return;
                              }
                              if (typeof st.isOn === 'boolean') {
                                onUpdateComponent(comp.id, {
                                  state: {
                                    ...comp.state,
                                    closed: st.isOn,
                                    ...(typeof st.tripped === 'boolean' ? { tripped: st.tripped } : {}),
                                  },
                                });
                              }
                            }}
                            className="w-full h-full"
                          />
                        </div>
                      );
                    })()
                  ) : viewMode === 'realistic' ? (
                    (() => {
                      return (
                        <RealisticDeviceSvg
                          component={comp}
                          coilEnergized={coilEnergized}
                          lampState={lampState}
                          motorState={motorState}
                          protectorState={simulation.protectorStates[comp.id]}
                          phaseRelayState={simulation.phaseRelayStates[comp.id]}
                          buzzerState={simulation.buzzerStates[comp.id]}
                          socketState={simulation.socketStates[comp.id]}
                          indSocketState={simulation.indSocketStates[comp.id]}
                          meterState={simulation.meterStates[comp.id]}
                          isSimRunning={simulation.isRunning}
                          onInteractiveAction={(_, action, gangIndex) => {
                            if (didDragRef.current && (action === 'toggle' || action === 'reset' || action === 'test_trip' || action === 'gang')) {
                              didDragRef.current = false;
                              return;
                            }
                            if (action === 'trip_test') {
                              onComponentInteractiveAction(comp.id, 'test_trip', gangIndex);
                            } else {
                              onComponentInteractiveAction(comp.id, action, gangIndex);
                            }
                          }}
                          onUpdateSettings={(id, patch) => {
                            const target = compMap.get(id);
                            if (!target) return;
                            onUpdateComponent(id, { settings: { ...target.settings, ...patch } });
                          }}
                        />
                      );
                    })()
                  ) : (
                    <IecSymbolSvg
                      component={comp}
                      coilEnergized={coilEnergized}
                      lampState={lampState}
                      motorState={motorState}
                      protectorState={simulation.protectorStates[comp.id]}
                      phaseRelayState={simulation.phaseRelayStates[comp.id]}
                      buzzerState={simulation.buzzerStates[comp.id]}
                      socketState={simulation.socketStates[comp.id]}
                      indSocketState={simulation.indSocketStates[comp.id]}
                      meterState={simulation.meterStates[comp.id]}
                      isSimRunning={simulation.isRunning}
                      onInteractiveAction={(_, action, gangIndex) => {
                        if (didDragRef.current && (action === 'toggle' || action === 'reset' || action === 'test_trip' || action === 'gang')) {
                          didDragRef.current = false;
                          return;
                        }
                        if (action === 'trip_test') {
                          onComponentInteractiveAction(comp.id, 'test_trip', gangIndex);
                        } else {
                          onComponentInteractiveAction(comp.id, action, gangIndex);
                        }
                      }}
                    />
                  )}
                </div>

                {/* Screw-center hit targets aligned strictly with real device brass screws */}
                {(() => {
                  const catItem = getCompCatalogItem(comp);
                  const hasRear =
                    usePhotoSim && catItem
                      ? catItem.images.length > 1
                      : Boolean(def.backImageUrl);
                  const view: 'front' | 'rear' = hasRear && comp.state.showBack ? 'rear' : 'front';
                  if (hasRear && !comp.state.showBack) return null;
                  if (usePhotoSim && catItem?.viewNote === 'front-only') return null;

                  const measuredPins =
                    usePhotoSim && catItem
                      ? HOME_DEVICE_TERMINALS[catItem.id]
                      : undefined;
                  const imgMeta =
                    usePhotoSim && catItem
                      ? getCatalogImageMeta(getCatalogItemImageFile(catItem, view))
                      : undefined;
                  const fitBox =
                    measuredPins && imgMeta
                      ? getFittedImageBox(compW, compH, imgMeta.aspectRatio)
                      : undefined;

                  const renderTermList =
                    usePhotoSim && measuredPins && measuredPins.length > 0 && fitBox
                      ? measuredPins.map((pin) => ({
                          id: pin.id,
                          label: pin.label,
                          hintAr: pin.label,
                          role: pin.role,
                          localX: fitBox.left + (pin.xPct / 100) * fitBox.width,
                          localY: fitBox.top + (pin.yPct / 100) * fitBox.height,
                        }))
                      : usePhotoSim && catItem
                      ? []
                      : def.terminals.map((term) => ({
                          id: term.id,
                          label: term.label,
                          hintAr: term.hintAr,
                          role: term.role,
                          localX: term.dx * elScale,
                          localY: term.dy * elScale,
                        }));

                  return renderTermList.map((term) => {
                    const localN = getLocalExitNormal(
                      term.localX / elScale,
                      term.localY / elScale,
                      baseWidth,
                      baseHeight
                    );

                    const rotPt = rotatePoint(term.localX, term.localY, compW, compH, comp.rotation ?? 0);
                    const rotN = rotateNormalVector(localN.nx, localN.ny, comp.rotation ?? 0);
                    const isPendingStart =
                      pendingWire?.componentId === comp.id && pendingWire?.terminalId === term.id;

                    const roleRingColor =
                      term.role === 'neutral'
                        ? 'border-sky-400/80 bg-sky-400/15'
                        : term.role === 'earth'
                        ? 'border-emerald-400/80 bg-emerald-400/15'
                        : term.role === 'coil'
                        ? 'border-amber-400/80 bg-amber-400/15'
                        : 'border-rose-400/80 bg-rose-400/15';

                    return (
                      <button
                        key={term.id}
                        type="button"
                        title={`${term.label}: ${term.hintAr}`}
                        aria-label={`نقطة توصيل ${term.label}`}
                        style={{ left: rotPt.dx, top: rotPt.dy }}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) =>
                          handleTerminalClick(
                            e,
                            comp,
                            term.id,
                            term.label,
                            comp.x + rotPt.dx,
                            comp.y + rotPt.dy,
                            rotN.nx,
                            rotN.ny
                          )
                        }
                        className="group absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center cursor-crosshair z-[25] rounded-full bg-transparent"
                      >
                        {isPendingStart ? (
                          <span className="absolute flex items-center justify-center pointer-events-none">
                            <span className="absolute w-6 h-6 rounded-full bg-red-500/40 animate-ping" />
                            <span className="w-3.5 h-3.5 rounded-full bg-red-500 border-2 border-red-200 shadow-[0_0_12px_rgba(239,68,68,0.95)]" />
                          </span>
                        ) : showSubtleScrewRing ? (
                          <span
                            className={`absolute w-3.5 h-3.5 rounded-full border ${roleRingColor} opacity-85 group-hover:scale-125 group-hover:opacity-100 transition-transform pointer-events-none`}
                          />
                        ) : (
                          <span className="absolute w-3 h-3 rounded-full border border-transparent group-hover:border-red-400/90 group-hover:bg-red-400/20 pointer-events-none" />
                        )}
                      </button>
                    );
                  });
                })()}
              </div>
            );
          })}

          {/* Single-component popover moved to screen-space below so it stays at natural 1× size while tracking the element */}

          {/* Canvas Text Annotations */}
          {annotations.map((ann) => {
            const isSel = selectedAnnotationId === ann.id;
            return (
              <div
                key={ann.id}
                dir="rtl"
                style={{
                  left: ann.x,
                  top: ann.y,
                  color: ann.color || '#1e293b',
                  fontSize: ann.fontSize ?? 14,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectAnnotation(ann.id);
                  onSelectComponent(null);
                  onSelectComponents([]);
                  onSelectWire(null);
                  dragStateRef.current = {
                    mode: 'annotation',
                    id: ann.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origX: ann.x,
                    origY: ann.y,
                  };
                }}
                className={`absolute px-2.5 py-1 rounded-lg bg-white/95 dark:bg-[#121215]/95 border font-extrabold cursor-move select-none shadow-xs ${
                  isSel
                    ? 'border-blue-500 ring-2 ring-blue-400/60'
                    : 'border-blue-200/80 dark:border-[#26262b]'
                }`}
              >
                {ann.text}
              </div>
            );
          })}

          {/* Bottom-Right Architectural Title Block + Optional Revision Table (Hidden in Residential mode) */}
          {!isResidential && (
            <div
              dir="rtl"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={onOpenTitleBlockSettings}
              title="اضغط لتعديل بيانات جدول المعلومات والمراجعات"
              className="absolute bottom-0 right-0 z-20 w-[560px] bg-white/95 dark:bg-[#141a24]/95 border-t-2 border-l-2 border-blue-950 dark:border-blue-300/70 text-[10px] text-slate-900 dark:text-slate-100 cursor-pointer hover:border-blue-600 transition-colors"
            >
              {/* Optional Revision Table Directly Above Title Block */}
              {titleBlock.showRevisionTable && (
                <div className="border-b-2 border-blue-950 dark:border-blue-300/70">
                  <div className="bg-blue-950/10 dark:bg-blue-900/30 px-2 py-0.5 text-[10px] font-extrabold text-blue-950 dark:text-blue-200 border-b border-blue-950/40 dark:border-blue-300/40">
                    جدول المراجعات (Revisions)
                  </div>
                  <table className="w-full border-collapse text-right text-[9.5px]">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800/70 divide-x divide-x-reverse divide-blue-950/30 dark:divide-blue-300/30 border-b border-blue-950/30 dark:border-blue-300/30 font-bold">
                        <th className="px-1.5 py-0.5 w-12">م</th>
                        <th className="px-1.5 py-0.5 w-20">التاريخ</th>
                        <th className="px-1.5 py-0.5">وصف التعديل</th>
                        <th className="px-1.5 py-0.5 w-24">بواسطة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(revisions.length > 0
                        ? revisions
                        : [{ rev: '00', date: titleBlock.date || todayStr, description: 'إصدار أولي للتنفيذ', by: titleBlock.engineerName || 'المصمم' }]
                      ).map((r, i) => (
                        <tr
                          key={i}
                          className="divide-x divide-x-reverse divide-blue-950/30 dark:divide-blue-300/30 border-b border-blue-950/20 dark:border-blue-300/20 last:border-b-0"
                        >
                          <td className="px-1.5 py-0.5 font-mono-tech font-bold">{r.rev}</td>
                          <td className="px-1.5 py-0.5 font-mono-tech">{r.date}</td>
                          <td className="px-1.5 py-0.5 truncate max-w-[230px]">{r.description}</td>
                          <td className="px-1.5 py-0.5 truncate">{r.by}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 11-Field Engineering Title Block */}
              <table className="w-full border-collapse text-right">
                <tbody>
                  <tr className="divide-x divide-x-reverse divide-blue-950/35 dark:divide-blue-300/35 border-b border-blue-950/35 dark:border-blue-300/35">
                    <td colSpan={2} className="px-2 py-1">
                      <span className="block text-[9px] text-slate-500 dark:text-slate-400">اسم المشروع</span>
                      <span className="font-extrabold text-[11px] text-slate-950 dark:text-white">
                        {titleBlock.projectName || 'مخطط تحكم كهربائي'}
                      </span>
                    </td>
                    <td colSpan={2} className="px-2 py-1">
                      <span className="block text-[9px] text-slate-500 dark:text-slate-400">اسم المخطط</span>
                      <span className="font-extrabold text-[11px] text-blue-950 dark:text-blue-200">
                        {titleBlock.drawingName || titleBlock.projectName || 'دائرة القوى والتحكم'}
                      </span>
                    </td>
                  </tr>

                  <tr className="divide-x divide-x-reverse divide-blue-950/35 dark:divide-blue-300/35 border-b border-blue-950/35 dark:border-blue-300/35">
                    <td className="px-2 py-1">
                      <span className="block text-[9px] text-slate-500 dark:text-slate-400">رقم المخطط</span>
                      <span className="font-mono-tech font-bold">{titleBlock.drawingNo || 'EL-01'}</span>
                    </td>
                    <td className="px-2 py-1">
                      <span className="block text-[9px] text-slate-500 dark:text-slate-400">رقم الورقة</span>
                      <span className="font-mono-tech font-bold">{titleBlock.sheetNo || '1 / 1'}</span>
                    </td>
                    <td className="px-2 py-1">
                      <span className="block text-[9px] text-slate-500 dark:text-slate-400">التاريخ</span>
                      <span className="font-mono-tech font-bold">{titleBlock.date || todayStr}</span>
                    </td>
                    <td className="px-2 py-1">
                      <span className="block text-[9px] text-slate-500 dark:text-slate-400">رقم المراجعة</span>
                      <span className="font-mono-tech font-bold">{titleBlock.revisionNo || '00'}</span>
                    </td>
                  </tr>

                  <tr className="divide-x divide-x-reverse divide-blue-950/35 dark:divide-blue-300/35 border-b border-blue-950/35 dark:border-blue-300/35">
                    <td className="px-2 py-1">
                      <span className="block text-[9px] text-slate-500 dark:text-slate-400">المصمم</span>
                      <span className="font-bold text-blue-700 dark:text-blue-300">
                        {titleBlock.engineerName || DEVELOPER_NAME}
                      </span>
                    </td>
                    <td className="px-2 py-1">
                      <span className="block text-[9px] text-slate-500 dark:text-slate-400">المدقق</span>
                      <span className="font-bold">{titleBlock.checkedBy || 'قسم الهندسة الكهربائية'}</span>
                    </td>
                    <td className="px-2 py-1">
                      <span className="block text-[9px] text-slate-500 dark:text-slate-400">مقياس الرسم</span>
                      <span className="font-mono-tech font-bold">{titleBlock.scale || '1:1'} ({paperSize})</span>
                    </td>
                    <td className="px-2 py-1">
                      <span className="block text-[9px] text-slate-500 dark:text-slate-400">الجهد والتردد</span>
                      <span className="font-mono-tech font-bold">
                        {titleBlock.voltageFreq || `${simulation.dominantVoltage}V / 50Hz`}
                      </span>
                    </td>
                  </tr>

                  <tr className="border-b border-blue-950/35 dark:border-blue-300/35">
                    <td colSpan={4} className="px-2 py-1 flex items-center justify-between gap-2">
                      <div className="truncate">
                        <span className="text-[9px] text-slate-500 dark:text-slate-400">ملاحظات: </span>
                        <span className="font-semibold">{titleBlock.notes || 'مطابق لمعيار IEC 60617'}</span>
                      </div>
                      <Edit3 className="export-exclude print:hidden w-3.5 h-3.5 text-blue-600 shrink-0" />
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Designer Attribution Footer */}
              <div className="bg-blue-950 dark:bg-slate-900 text-white px-2.5 py-1 text-center font-bold text-[10px] tracking-wide">
                {getBrandingFooterText()}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Screen-space Wire Tap Popover — anchored near tapped wire with Delete + Arrow showing From/To details */}
      {selectedWireId && wireTapAnchor && !pendingWire && (() => {
        const selWire = wires.find((w) => w.id === selectedWireId);
        if (!selWire) return null;
        const fromComp = compMap.get(selWire.fromComponentId);
        const toComp = compMap.get(selWire.toComponentId);
        const fromDef = fromComp ? COMPONENT_CATALOG[fromComp.type] : undefined;
        const toDef = toComp ? COMPONENT_CATALOG[toComp.type] : undefined;
        const fromCat = fromComp ? getCompCatalogItem(fromComp) : undefined;
        const toCat = toComp ? getCompCatalogItem(toComp) : undefined;
        const fromTerm =
          (fromCat && HOME_DEVICE_TERMINALS[fromCat.id]?.find((t) => t.id === selWire.fromTerminalId)) ??
          fromDef?.terminals.find((t) => t.id === selWire.fromTerminalId);
        const toTerm =
          (toCat && HOME_DEVICE_TERMINALS[toCat.id]?.find((t) => t.id === selWire.toTerminalId)) ??
          toDef?.terminals.find((t) => t.id === selWire.toTerminalId);
        const curW = selWire.strokeWidth ?? (viewMode === 'iec' ? 2.6 : 3.2);
        const contW = containerRef.current?.clientWidth ?? 420;
        const contH = containerRef.current?.clientHeight ?? 680;
        const sx = Math.max(124, Math.min(contW - 124, pan.x + (wireTapAnchor.worldX + FRAME_PAD) * zoom));
        const sy = Math.max(66, Math.min(contH - (wireDetailsOpen ? 190 : 70), pan.y + (wireTapAnchor.worldY + FRAME_PAD) * zoom - 12));

        return (
          <div
            dir="rtl"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: sx,
              top: sy,
              transform: 'translate(-50%, -100%)',
            }}
            className="export-exclude print:hidden absolute z-45 flex flex-col bg-white/98 dark:bg-[#121215]/98 backdrop-blur-md border border-blue-400 dark:border-blue-500/70 rounded-2xl shadow-2xl overflow-hidden min-w-[148px] max-w-[270px]"
          >
            <div className="flex items-center justify-between gap-1 px-2 py-1.5">
              <button
                type="button"
                onClick={() => {
                  onDeleteWire(selWire.id);
                  setWireTapAnchor(null);
                  setWireDetailsOpen(false);
                }}
                title="حذف السلك"
                aria-label="حذف السلك"
                className="flex items-center gap-1 px-2 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>حذف</span>
              </button>
              <button
                type="button"
                onClick={() => setWireDetailsOpen((o) => !o)}
                title="تفاصيل السلك (من أين إلى أين)"
                aria-label="تفاصيل السلك"
                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                  wireDetailsOpen
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-[#1e242e] text-slate-800 dark:text-slate-200 hover:bg-blue-100'
                }`}
              >
                {wireDetailsOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectWire(null);
                  setWireTapAnchor(null);
                  setWireDetailsOpen(false);
                }}
                title="إغلاق"
                aria-label="إغلاق"
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {wireDetailsOpen && (
              <div className="border-t border-slate-200 dark:border-[#242c38] px-2.5 py-2 space-y-2 text-[11px]">
                <div className="space-y-1 bg-slate-50 dark:bg-[#181e29] rounded-lg p-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-bold shrink-0">من:</span>
                    <span className="font-extrabold text-slate-900 dark:text-white truncate">
                      {fromComp?.label ?? '—'}
                    </span>
                    <span className="font-mono-tech text-[10px] font-bold text-blue-600 dark:text-blue-400 shrink-0">
                      ({fromTerm?.label ?? selWire.fromTerminalId})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500 font-bold shrink-0">إلى:</span>
                    <span className="font-extrabold text-slate-900 dark:text-white truncate">
                      {toComp?.label ?? '—'}
                    </span>
                    <span className="font-mono-tech text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                      ({toTerm?.label ?? selWire.toTerminalId})
                    </span>
                  </div>
                </div>

                {/* Color swatches */}
                <div className="flex items-center justify-between gap-1">
                  {WIRE_COLOR_OPTIONS.map((wc) => (
                    <button
                      key={wc.hex}
                      type="button"
                      title={wc.label}
                      onClick={() => onUpdateWire?.(selWire.id, { color: wc.hex })}
                      style={{ backgroundColor: wc.hex }}
                      className={`w-4.5 h-4.5 rounded-full border cursor-pointer transition-transform ${
                        selWire.color === wc.hex
                          ? 'border-slate-900 dark:border-white scale-115 ring-2 ring-blue-500'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    />
                  ))}
                </div>

                {/* Thickness selector */}
                <div className="flex items-center gap-1">
                  {WIRE_THICKNESS_OPTIONS.map((opt) => {
                    const active = Math.abs(curW - opt.width) < 0.6;
                    return (
                      <button
                        key={opt.width}
                        type="button"
                        title={`سمك السلك: ${opt.label}`}
                        onClick={() => onUpdateWire?.(selWire.id, { strokeWidth: opt.width })}
                        className={`flex-1 flex items-center justify-center py-1 rounded-lg border cursor-pointer ${
                          active
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-slate-50 dark:bg-[#0c0c0f] border-slate-200 dark:border-[#2c2c32] text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span
                          className="inline-block w-4 rounded-full bg-current"
                          style={{ height: opt.width }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Screen-space Cancel Terminal X button — offset cleanly away from the blinking red dot */}
      {pendingWire && (() => {
        const contW = containerRef.current?.clientWidth ?? 420;
        const contH = containerRef.current?.clientHeight ?? 680;
        const rawX = pan.x + (pendingWire.x + FRAME_PAD) * zoom;
        const rawY = pan.y + (pendingWire.y + FRAME_PAD) * zoom;
        const offsetDist = 42;
        let popX = rawX + (pendingWire.nx || 0) * offsetDist;
        let popY = rawY + (pendingWire.ny || -1) * offsetDist;
        // Fallback offset if normal is tiny
        if (Math.hypot(popX - rawX, popY - rawY) < 28) {
          popY = rawY < 76 ? rawY + offsetDist : rawY - offsetDist;
        }
        popX = Math.max(24, Math.min(contW - 24, popX));
        popY = Math.max(24, Math.min(contH - 24, popY));

        return (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setPendingWire(null)}
            title="إلغاء تحديد النقطة"
            aria-label="إلغاء تحديد النقطة"
            style={{
              left: popX,
              top: popY,
              transform: 'translate(-50%, -50%)',
            }}
            className="export-exclude print:hidden absolute z-50 w-7 h-7 rounded-full bg-red-600 hover:bg-red-700 text-white border-2 border-white shadow-xl flex items-center justify-center cursor-pointer transition-colors animate-popover-in"
          >
            <X className="w-4 h-4 stroke-[2.6]" />
          </button>
        );
      })()}

      {/* Screen-space Selected Component Toolbar + Attached Compact Dropdown directly under the Arrow */}
      {selectedComp && !pendingWire && (() => {
        const def = COMPONENT_CATALOG[selectedComp.type];
        const catItem = getCompCatalogItem(selectedComp);
        const st = selectedComp.state;
        const kind = def.interactiveKind;
        const elInfo = buildCatalogItemFullInfo(selectedComp);
        const hasRear =
          hasPhotoSimulator(selectedComp) && catItem
            ? catItem.images.length > 1
            : Boolean(def.backImageUrl);
        const { width: compW } = getCompBoxSize(selectedComp, def.width, def.height);
        const nextRot = ((((selectedComp.rotation ?? 0) + 90) % 360) as 0 | 90 | 180 | 270);
        const contW = containerRef.current?.clientWidth ?? 420;
        const contH = containerRef.current?.clientHeight ?? 680;
        const dropW = Math.min(contW - 16, 276);
        const rawLeft = pan.x + (selectedComp.x + compW / 2 + FRAME_PAD) * zoom;
        const rawTop = pan.y + (selectedComp.y + FRAME_PAD) * zoom - 24;
        const halfAnchor = popoverExpanded ? dropW / 2 + 8 : 96;
        const sx = Math.max(halfAnchor, Math.min(contW - halfAnchor, rawLeft));
        const sy = Math.max(46, Math.min(contH - (popoverExpanded ? 290 : 72), rawTop));

        return (
          <div
            dir="rtl"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: sx,
              top: sy,
              transform: popoverExpanded ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
            }}
            className="export-exclude print:hidden absolute z-40 flex flex-col items-center gap-1.5"
          >
            {/* Compact Action Bar (NO zoom buttons — resize via corner handle on element itself) */}
            <div className="flex items-center gap-1 bg-white/98 dark:bg-[#121215]/98 backdrop-blur-sm border border-blue-400 dark:border-blue-500/70 rounded-2xl shadow-2xl px-2 py-1.5 whitespace-nowrap">
              <button
                type="button"
                onClick={() => onUpdateComponent(selectedComp.id, { rotation: nextRot })}
                title="تدوير 90°"
                aria-label="تدوير"
                className="p-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDuplicateComponent(selectedComp.id)}
                title="نسخ"
                aria-label="نسخ"
                className="p-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteComponent(selectedComp.id)}
                title="حذف"
                aria-label="حذف"
                className="p-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPopoverExpanded((p) => !p)}
                title={popoverExpanded ? 'إخفاء القائمة' : 'التحكم والتفاصيل'}
                aria-label="التحكم والتفاصيل"
                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                  popoverExpanded
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-100 dark:bg-[#1e242e] text-slate-800 dark:text-slate-200 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                }`}
              >
                {popoverExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopoverExpanded(false);
                  onSelectComponent(null);
                  onSelectComponents([]);
                }}
                title="إغلاق"
                className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#0c0c0f] text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Compact Vertically-Scrollable Control & Details Dropdown RIGHT UNDER THE ARROW */}
            {popoverExpanded && (
              <div
                style={{ width: dropW }}
                className="max-h-[250px] flex flex-col rounded-2xl border border-blue-400/80 dark:border-blue-500/70 bg-white/98 dark:bg-[#121215]/98 backdrop-blur-md shadow-2xl overflow-hidden animate-popover-in"
              >
                <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 border-b border-slate-200 dark:border-[#242c38] bg-slate-50 dark:bg-[#0b0f16] shrink-0">
                  <span className="text-[11px] font-extrabold text-blue-700 dark:text-blue-300 truncate">
                    {selectedComp.label}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPopoverTab('control')}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold cursor-pointer ${
                        popoverTab === 'control'
                          ? 'bg-blue-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                      }`}
                    >
                      <SlidersHorizontal className="w-3 h-3" />
                      <span>التحكم</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPopoverTab('details')}
                      className={`flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold cursor-pointer ${
                        popoverTab === 'details'
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
                      }`}
                    >
                      <Info className="w-3 h-3" />
                      <span>التفاصيل</span>
                    </button>
                  </div>
                </div>

                {popoverTab === 'control' ? (
                  <div className="p-2.5 space-y-2 overflow-y-auto overscroll-contain text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10.5px] font-bold text-slate-500 shrink-0">الاسم:</span>
                      <input
                        type="text"
                        value={selectedComp.label}
                        onChange={(e) => onUpdateComponent(selectedComp.id, { label: e.target.value })}
                        className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#181e29] border border-slate-200 dark:border-[#2a3340] text-[11px] font-bold text-slate-900 dark:text-white"
                      />
                    </div>

                    {hasRear && (
                      <button
                        type="button"
                        onClick={() => onComponentInteractiveAction(selectedComp.id, 'flip')}
                        className="w-full py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold cursor-pointer"
                      >
                        {st.showBack ? 'إظهار الوجه الأمامي' : 'قلب للخلف (البراغي)'}
                      </button>
                    )}

                    {(kind === 'breaker' || kind === 'rcd') && (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => onComponentInteractiveAction(selectedComp.id, st.tripped ? 'reset' : 'toggle')}
                          className={`flex-1 py-1.5 px-2 rounded-lg font-extrabold cursor-pointer ${
                            st.tripped
                              ? 'bg-amber-500 text-slate-950'
                              : st.closed !== false
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-700 text-white'
                          }`}
                        >
                          {st.tripped ? 'إعادة ضبط' : st.closed !== false ? 'شغال (ON)' : 'مطفي (OFF)'}
                        </button>
                        {kind === 'rcd' && (
                          <button
                            type="button"
                            onClick={() => onComponentInteractiveAction(selectedComp.id, 'test_trip')}
                            className="py-1.5 px-2.5 rounded-lg bg-rose-600 text-white font-extrabold cursor-pointer"
                          >
                            TEST
                          </button>
                        )}
                      </div>
                    )}

                    {(kind === 'gang_1w' || kind === 'gang_2w') && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {Array.from({ length: def.gangCount ?? 1 }).map((_, gi) => {
                          const gOn = Boolean(st.gangs?.[gi] ?? st.closed);
                          return (
                            <button
                              key={gi}
                              type="button"
                              onClick={() => onComponentInteractiveAction(selectedComp.id, 'gang', gi)}
                              className={`py-1.5 px-2 rounded-lg font-extrabold border cursor-pointer ${
                                gOn
                                  ? 'bg-emerald-600 border-emerald-400 text-white'
                                  : 'bg-slate-50 dark:bg-[#141923] border-slate-300 dark:border-[#344052] text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              مفتاح {gi + 1}: {gOn ? 'ON' : 'OFF'}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {kind === 'fan_reg' && (
                      <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#141923] border border-slate-200 dark:border-[#2a3340] rounded-lg p-1">
                        <button
                          type="button"
                          onClick={() => onComponentInteractiveAction(selectedComp.id, 'fan_down')}
                          className="w-7 h-7 rounded bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white font-black cursor-pointer"
                        >
                          -
                        </button>
                        <span className="font-extrabold text-blue-700 dark:text-blue-300">
                          السرعة: {st.fanSpeed ?? 0} / 5
                        </span>
                        <button
                          type="button"
                          onClick={() => onComponentInteractiveAction(selectedComp.id, 'fan_up')}
                          className="w-7 h-7 rounded bg-blue-600 text-white font-black cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    )}

                    {(kind === 'socket_sw' || kind === 'dp_switch' || kind === 'power_supply_ac' || kind === 'power_supply_dc') && (
                      <button
                        type="button"
                        onClick={() => onComponentInteractiveAction(selectedComp.id, 'toggle')}
                        className={`w-full py-1.5 rounded-lg font-extrabold cursor-pointer ${
                          st.closed !== false ? 'bg-emerald-600 text-white' : 'bg-slate-700 text-white'
                        }`}
                      >
                        {st.closed !== false ? 'الحالة: شغال (ON)' : 'الحالة: مطفي (OFF)'}
                      </button>
                    )}

                    {(kind === 'push_no' || kind === 'push_nc' || kind === 'e_stop') && (
                      <button
                        type="button"
                        onClick={() => onComponentInteractiveAction(selectedComp.id, 'toggle')}
                        className={`w-full py-1.5 rounded-lg font-extrabold cursor-pointer ${
                          st.pressed ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {st.pressed ? 'مضغوط (تحرير)' : 'اضغط للتجربة'}
                      </button>
                    )}

                    {(kind === 'contactor' || kind === 'relay' || kind === 'timer' || kind === 'overload') && (
                      <button
                        type="button"
                        onClick={() =>
                          onComponentInteractiveAction(
                            selectedComp.id,
                            kind === 'overload' && st.tripped ? 'reset' : 'toggle'
                          )
                        }
                        className={`w-full py-1.5 rounded-lg font-extrabold cursor-pointer ${
                          kind === 'overload'
                            ? st.tripped
                              ? 'bg-red-600 text-white'
                              : 'bg-emerald-600 text-white'
                            : st.energized
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-700 text-white'
                        }`}
                      >
                        {kind === 'overload'
                          ? st.tripped
                            ? 'مفصول Overload — Reset'
                            : 'سليم — محاكاة فصل'
                          : st.energized
                          ? 'مفعّل — إيقاف'
                          : 'تفعيل يدوي'}
                      </button>
                    )}

                    {def.category === 'sources' && (
                      <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#141923] border border-slate-200 dark:border-[#2a3340] rounded-lg px-2 py-1">
                        <span className="font-bold text-slate-700 dark:text-slate-300">الجهد</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateComponent(selectedComp.id, {
                                settings: {
                                  ...selectedComp.settings,
                                  gridVoltage: Math.max(12, (selectedComp.settings.gridVoltage ?? (def.sourceKind === 'dc' ? 24 : 220)) - (def.sourceKind === 'dc' ? 3 : 10)),
                                },
                              })
                            }
                            className="w-6 h-6 rounded bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white font-black cursor-pointer"
                          >
                            -
                          </button>
                          <span className="font-mono-tech font-extrabold text-blue-600 dark:text-blue-400">
                            {selectedComp.settings.gridVoltage ?? (def.sourceKind === 'dc' ? 24 : 220)}V
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateComponent(selectedComp.id, {
                                settings: {
                                  ...selectedComp.settings,
                                  gridVoltage: Math.min(def.sourceKind === 'dc' ? 30 : 400, (selectedComp.settings.gridVoltage ?? (def.sourceKind === 'dc' ? 24 : 220)) + (def.sourceKind === 'dc' ? 3 : 10)),
                                },
                              })
                            }
                            className="w-6 h-6 rounded bg-blue-600 text-white font-black cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}

                    {def.isLoad && (
                      <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#141923] border border-slate-200 dark:border-[#2a3340] rounded-lg px-2 py-1">
                        <span className="font-bold text-slate-700 dark:text-slate-300">القدرة</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateComponent(selectedComp.id, {
                                settings: {
                                  ...selectedComp.settings,
                                  powerWatts: Math.max(20, (selectedComp.settings.powerWatts ?? 500) - 50),
                                },
                              })
                            }
                            className="w-6 h-6 rounded bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white font-black cursor-pointer"
                          >
                            -
                          </button>
                          <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white">
                            {selectedComp.settings.powerWatts ?? 500}W
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateComponent(selectedComp.id, {
                                settings: {
                                  ...selectedComp.settings,
                                  powerWatts: Math.min(15000, (selectedComp.settings.powerWatts ?? 500) + 50),
                                },
                              })
                            }
                            className="w-6 h-6 rounded bg-blue-600 text-white font-black cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-2.5 space-y-2 overflow-y-auto overscroll-contain text-[11px] leading-relaxed">
                    <div className="font-extrabold text-slate-900 dark:text-white">{elInfo.fullNameAr}</div>
                    {elInfo.enName && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono-tech" dir="ltr">
                        {elInfo.enName}
                      </div>
                    )}
                    <p className="text-slate-700 dark:text-slate-200">{elInfo.functionAr}</p>
                    {elInfo.howItWorksAr && (
                      <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/35 text-indigo-950 dark:text-indigo-100">
                        <span className="font-extrabold block text-[10px] text-indigo-700 dark:text-indigo-300">طريقة العمل:</span>
                        {elInfo.howItWorksAr}
                      </div>
                    )}
                    {elInfo.wiringNotesAr && (
                      <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/35 text-sky-950 dark:text-sky-100">
                        <span className="font-extrabold block text-[10px] text-sky-700 dark:text-sky-300">طريقة الربط:</span>
                        {elInfo.wiringNotesAr}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setDetailsInfo(elInfo)}
                      className="w-full py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-extrabold cursor-pointer"
                    >
                      فتح الشرح الكامل والأطراف
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      <LongPressTooltip
        tooltip={longPressTooltip}
        onDismiss={() => setLongPressTooltip(null)}
        onOpenDetails={(info) => setDetailsInfo(info)}
      />
      <ElementDetailsModal info={detailsInfo} onClose={() => setDetailsInfo(null)} />
    </div>
  );
};
