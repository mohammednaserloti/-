import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  Edit3,
  Maximize2,
  MousePointerClick,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/componentCatalog';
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
import { usePinchZoom } from '../utils/usePinchZoom';
import { getElementFullInfo, type ElementFullInfo } from '../data/elementNames';
import { IecSymbolSvg } from './IecSymbolSvg';
import {
  ElementDetailsModal,
  LongPressTooltip,
  type ActiveTooltipState,
} from './LongPressTooltip';
import { RealisticDeviceSvg } from './RealisticDeviceSvg';

import { DEVELOPER_NAME, getBrandingFooterText } from '../config/branding';

const QUICK_COLORS = ['#facc15', '#ef4444', '#22c55e', '#38bdf8', '#f97316', '#f8fafc'];
const COLORABLE_TYPES = new Set(['lamp', 'buzzer', 'pb_start', 'pb_stop', 'switch_spst']);
const DESIGNER_ATTRIBUTION_BAR = getBrandingFooterText();
const FRAME_PAD = 24;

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
  onDropNewComponent: (type: ComponentType, x: number, y: number) => void;
  onAddWire: (
    fromCompId: string,
    fromTermId: string,
    toCompId: string,
    toTermId: string
  ) => void;
  onDeleteWire: (wireId: string) => void;
  onUpdateComponent: (id: string, patch: Partial<PlacedComponent>) => void;
  onDeleteComponent: (id: string) => void;
  onDeleteMultipleComponents: (ids: string[]) => void;
  onDuplicateComponent: (id: string) => void;
  onDuplicateMultipleComponents: (ids: string[]) => void;
  onComponentInteractiveAction: (
    compId: string,
    action: 'toggle' | 'press_down' | 'press_up' | 'reset' | 'test_trip'
  ) => void;
  onOpenTitleBlockSettings?: () => void;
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
}

function getCurvedWirePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  idxSeed: number
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);

  if (dist < 4) return `M ${x1} ${y1} L ${x2} ${y2}`;

  const offset = ((idxSeed % 5) - 2) * 6;
  const verticalBias = Math.max(36, Math.abs(dy) * 0.45);

  if (Math.abs(dy) > 24) {
    const cy1 = y1 + (dy >= 0 ? verticalBias : -verticalBias) + offset;
    const cy2 = y2 - (dy >= 0 ? verticalBias : -verticalBias) + offset;
    return `M ${x1} ${y1} C ${x1} ${cy1}, ${x2} ${cy2}, ${x2} ${y2}`;
  }

  const arcOffset = (dy >= 0 ? 34 : -34) + offset;
  const mx = (x1 + x2) / 2;
  return `M ${x1} ${y1} Q ${mx} ${y1 + arcOffset} ${x2} ${y2}`;
}

function getOrthogonalWirePath(
  x1: number,
  y1: number,
  dy1: number,
  x2: number,
  y2: number,
  dy2: number,
  idxSeed: number
): string {
  const exit1Dir = dy1 === 0 ? -1 : 1;
  const exit2Dir = dy2 === 0 ? -1 : 1;
  const laneShift = ((idxSeed % 5) - 2) * 8;
  const stubDist = 24 + Math.abs(laneShift);
  const sy1 = y1 + exit1Dir * stubDist;
  const sy2 = y2 + exit2Dir * stubDist;

  if (Math.abs(x1 - x2) < 4 && exit1Dir === 1 && exit2Dir === -1 && y2 > y1 + 10) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }

  if (
    (exit1Dir === 1 && exit2Dir === -1 && sy1 <= sy2) ||
    (exit1Dir === -1 && exit2Dir === 1 && sy1 >= sy2)
  ) {
    const midY = Math.round(((sy1 + sy2) / 2 + laneShift) / 10) * 10;
    return `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
  }

  if (exit1Dir === exit2Dir && Math.abs(x2 - x1) >= 20) {
    const busY =
      exit1Dir === 1
        ? Math.max(sy1, sy2) + Math.abs(laneShift)
        : Math.min(sy1, sy2) - Math.abs(laneShift);
    return `M ${x1} ${y1} L ${x1} ${busY} L ${x2} ${busY} L ${x2} ${y2}`;
  }

  const midX =
    Math.abs(x2 - x1) >= 48
      ? Math.round(((x1 + x2) / 2 + laneShift) / 10) * 10
      : x1 + (idxSeed % 2 === 0 ? 54 : -54) + laneShift;

  return `M ${x1} ${y1} L ${x1} ${sy1} L ${midX} ${sy1} L ${midX} ${sy2} L ${x2} ${sy2} L ${x2} ${y2}`;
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
  onUpdateComponent,
  onDeleteComponent,
  onDeleteMultipleComponents,
  onDuplicateComponent,
  onDuplicateMultipleComponents,
  onComponentInteractiveAction,
  onOpenTitleBlockSettings,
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
    const centerX = Math.max(24, Math.min(innerW - 140, Math.round((viewW / 2 - pan.x) / safeZoom)));
    const centerY = Math.max(24, Math.min(innerH - 60, Math.round((viewH / 2 - pan.y) / safeZoom)));
    viewportCenterRef.current = { x: centerX, y: centerY };
  }, [pan, zoom, innerW, innerH, viewportCenterRef]);

  const pinchHandlers = usePinchZoom(zoom, setZoom, 0.25, 2.2);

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
        minX = Math.min(minX, c.x);
        minY = Math.min(minY, c.y);
        maxX = Math.max(maxX, c.x + def.width);
        maxY = Math.max(maxY, c.y + def.height);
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
    const t = def.terminals.find((term) => term.id === terminalId);
    if (!t) return { x: comp.x, y: comp.y, dy: 0 };
    return { x: comp.x + t.dx, y: comp.y + t.dy, dy: t.dy };
  };

  const handleTerminalClick = (
    e: React.MouseEvent | React.PointerEvent,
    comp: PlacedComponent,
    terminalId: string,
    termLabel: string,
    absX: number,
    absY: number
  ) => {
    e.stopPropagation();
    if (!pendingWire) {
      setPendingWire({
        componentId: comp.id,
        terminalId,
        label: `${comp.label} (${termLabel})`,
        x: absX,
        y: absY,
      });
      setPointerWorld({ x: absX, y: absY });
      return;
    }

    if (pendingWire.componentId === comp.id && pendingWire.terminalId === terminalId) {
      setPendingWire(null);
      return;
    }

    onAddWire(pendingWire.componentId, pendingWire.terminalId, comp.id, terminalId);
    setPendingWire(null);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    clearLongPress();
    setLongPressTooltip(null);
    onSelectComponent(null);
    onSelectComponents([]);
    onSelectWire(null);
    onSelectAnnotation(null);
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
      const dx = (e.clientX - drag.startClientX) / zoom;
      const dy = (e.clientY - drag.startClientY) / zoom;
      if (Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) <= 6 && longPressTimerRef.current !== null) {
        return;
      }
      const snappedX = Math.max(10, Math.min(innerW - 120, Math.round((drag.origX + dx) / 20) * 20));
      const snappedY = Math.max(10, Math.min(innerH - 120, Math.round((drag.origY + dy) / 20) * 20));
      onMoveComponent(drag.id, snappedX, snappedY);
    } else if (drag.mode === 'multi_component') {
      const dx = Math.round((e.clientX - drag.startClientX) / zoom / 20) * 20;
      const dy = Math.round((e.clientY - drag.startClientY) / zoom / 20) * 20;
      onMoveMultipleComponents(
        drag.items.map((item) => ({
          id: item.id,
          x: Math.max(10, Math.min(innerW - 120, item.origX + dx)),
          y: Math.max(10, Math.min(innerH - 120, item.origY + dy)),
        }))
      );
    } else if (drag.mode === 'annotation') {
      const dx = (e.clientX - drag.startClientX) / zoom;
      const dy = (e.clientY - drag.startClientY) / zoom;
      const snappedX = Math.max(10, Math.min(innerW - 80, Math.round((drag.origX + dx) / 10) * 10));
      const snappedY = Math.max(10, Math.min(innerH - 50, Math.round((drag.origY + dy) / 10) * 10));
      onMoveAnnotation(drag.id, snappedX, snappedY);
    } else if (drag.mode === 'pan') {
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      setPan({ x: drag.origPanX + dx, y: drag.origPanY + dy });
    }
  };

  const handleCanvasPointerUp = () => {
    clearLongPress();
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
        if (type && COMPONENT_CATALOG[type]) {
          const pos = clientToWorld(e.clientX, e.clientY);
          const def = COMPONENT_CATALOG[type];
          onDropNewComponent(
            type,
            Math.max(20, Math.min(innerW - def.width - 20, pos.x - def.width / 2)),
            Math.max(20, Math.min(innerH - def.height - 20, pos.y - def.height / 2))
          );
        }
      }}
      className={`relative w-full h-full overflow-hidden touch-none select-none cursor-grab active:cursor-grabbing ${
        isResidential
          ? 'bg-[#eef5ff] dark:bg-[#181c22]'
          : 'bg-[#e4ecf8] dark:bg-[#14181f]'
      } print:bg-white`}
    >
      {/* Top-center floating guidance banner when wiring */}
      {pendingWire && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="export-exclude print:hidden absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 bg-blue-600 text-white px-4 py-2 rounded-xl shadow-lg text-xs sm:text-sm font-bold"
        >
          <MousePointerClick className="w-4 h-4 shrink-0" />
          <span>اختر الطرف الثاني لتوصيل السلك من {pendingWire.label}</span>
          <button
            type="button"
            onClick={() => setPendingWire(null)}
            className="bg-white/20 hover:bg-white/30 px-2.5 py-1 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Selected Wire Floating Bar (Icon-only Delete) */}
      {selectedWireId && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="export-exclude print:hidden absolute top-3 right-3 z-30 flex items-center gap-2 bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#303947] px-3 py-1.5 rounded-xl shadow-lg"
        >
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            تم تحديد السلك
          </span>
          <button
            type="button"
            onClick={() => onDeleteWire(selectedWireId)}
            title="حذف السلك"
            aria-label="حذف السلك"
            className="flex items-center justify-center p-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectWire(null)}
            title="إلغاء التحديد"
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Selected Text Annotation Floating Bar (Icon-only Delete) */}
      {selectedAnn && !pendingWire && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="export-exclude print:hidden absolute top-3 right-3 left-3 sm:left-auto z-30 flex flex-wrap items-center gap-2 bg-white/95 dark:bg-[#222831]/95 backdrop-blur-sm border border-blue-300 dark:border-[#303947] px-3 py-2 rounded-xl shadow-xl"
        >
          <input
            type="text"
            value={selectedAnn.text}
            onChange={(e) => onUpdateAnnotation(selectedAnn.id, { text: e.target.value })}
            placeholder="اكتب ملاحظة..."
            className="px-2.5 py-1 rounded-lg border border-blue-200 dark:border-[#303947] bg-[#f4f8ff] dark:bg-[#191f28] text-xs font-bold text-slate-900 dark:text-white min-w-[140px]"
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
          <div className="flex items-center gap-1 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] rounded-lg px-1.5 py-0.5 text-xs">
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
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Multi-Component Selection Floating Bar (Icon-only Duplicate & Delete) */}
      {selectedComponentIds.length > 1 && !pendingWire && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="export-exclude print:hidden absolute top-3 right-3 z-30 flex items-center gap-2 bg-white/95 dark:bg-[#222831]/95 backdrop-blur-sm border border-blue-300 dark:border-[#303947] px-3 py-1.5 rounded-xl shadow-xl"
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
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#191f28] text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Contextual Floating Bar for Single Selected Component (Icon-only Duplicate & Delete) */}
      {selectedComp && !pendingWire && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="export-exclude print:hidden absolute top-3 right-3 left-3 sm:left-auto z-30 flex flex-wrap items-center gap-2 bg-white/95 dark:bg-[#222831]/95 backdrop-blur-sm border border-blue-300 dark:border-[#303947] px-3 py-1.5 rounded-xl shadow-xl"
        >
          <span className="text-xs font-extrabold text-blue-700 dark:text-blue-300">
            {COMPONENT_CATALOG[selectedComp.type].nameAr} ({selectedComp.label})
          </span>

          {['mcb_1p', 'mcb_2p', 'mcb_3p', 'mccb_3p', 'rccb', 'rcbo_1p', 'voltage_protector', 'fuse', 'overload'].includes(selectedComp.type) && (
            <div className="flex items-center gap-1 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] rounded-lg px-1.5 py-0.5 text-xs">
              <button
                type="button"
                onClick={() =>
                  onUpdateComponent(selectedComp.id, {
                    settings: {
                      ...selectedComp.settings,
                      ratedAmps: Math.max(2, (selectedComp.settings.ratedAmps ?? 16) - (selectedComp.type === 'mccb_3p' ? 10 : 2)),
                    },
                  })
                }
                className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-[#2a3340] font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                -
              </button>
              <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white px-1">
                {selectedComp.settings.ratedAmps ?? 16}A
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateComponent(selectedComp.id, {
                    settings: {
                      ...selectedComp.settings,
                      ratedAmps: Math.min(selectedComp.type === 'mccb_3p' ? 250 : 100, (selectedComp.settings.ratedAmps ?? 16) + (selectedComp.type === 'mccb_3p' ? 10 : 2)),
                    },
                  })
                }
                className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-[#2a3340] font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                +
              </button>
            </div>
          )}

          {(selectedComp.type === 'lamp' || selectedComp.type === 'socket_outlet') && (
            <div className="flex items-center gap-1 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] rounded-lg px-1.5 py-0.5 text-xs">
              <button
                type="button"
                onClick={() =>
                  onUpdateComponent(selectedComp.id, {
                    settings: {
                      ...selectedComp.settings,
                      powerWatts: Math.max(
                        15,
                        (selectedComp.settings.powerWatts ?? (selectedComp.type === 'socket_outlet' ? 1200 : 100)) -
                          (selectedComp.type === 'socket_outlet' ? 100 : 25)
                      ),
                    },
                  })
                }
                className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-[#2a3340] font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                -
              </button>
              <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white px-1">
                {selectedComp.settings.powerWatts ?? (selectedComp.type === 'socket_outlet' ? 1200 : 100)}W
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateComponent(selectedComp.id, {
                    settings: {
                      ...selectedComp.settings,
                      powerWatts: Math.min(
                        3500,
                        (selectedComp.settings.powerWatts ?? (selectedComp.type === 'socket_outlet' ? 1200 : 100)) +
                          (selectedComp.type === 'socket_outlet' ? 100 : 25)
                      ),
                    },
                  })
                }
                className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-[#2a3340] font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                +
              </button>
            </div>
          )}

          {(selectedComp.type === 'motor_1ph' ||
            selectedComp.type === 'motor_3ph' ||
            selectedComp.type === 'ind_socket_3ph') && (
            <div className="flex items-center gap-1 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] rounded-lg px-1.5 py-0.5 text-xs">
              <button
                type="button"
                onClick={() =>
                  onUpdateComponent(selectedComp.id, {
                    settings: {
                      ...selectedComp.settings,
                      powerKw: Math.max(0.5, Number(((selectedComp.settings.powerKw ?? 4) - 0.5).toFixed(1))),
                    },
                  })
                }
                className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-[#2a3340] font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                -
              </button>
              <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white px-1">
                {selectedComp.settings.powerKw ?? 4} kW
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateComponent(selectedComp.id, {
                    settings: {
                      ...selectedComp.settings,
                      powerKw: Math.min(22, Number(((selectedComp.settings.powerKw ?? 4) + 0.5).toFixed(1))),
                    },
                  })
                }
                className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-[#2a3340] font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                +
              </button>
            </div>
          )}

          {selectedComp.type === 'timer' && (
            <div className="flex items-center gap-1 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] rounded-lg px-1.5 py-0.5 text-xs">
              <button
                type="button"
                onClick={() =>
                  onUpdateComponent(selectedComp.id, {
                    settings: {
                      ...selectedComp.settings,
                      timerSec: Math.max(1, (selectedComp.settings.timerSec ?? 3) - 1),
                    },
                  })
                }
                className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-[#2a3340] font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                -
              </button>
              <span className="font-mono-tech font-extrabold text-slate-900 dark:text-white px-1">
                {selectedComp.settings.timerSec ?? 3}s
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateComponent(selectedComp.id, {
                    settings: {
                      ...selectedComp.settings,
                      timerSec: Math.min(15, (selectedComp.settings.timerSec ?? 3) + 1),
                    },
                  })
                }
                className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-[#2a3340] font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                +
              </button>
            </div>
          )}

          {selectedComp.type === 'source_1ph' && (
            <div className="flex items-center gap-1 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] rounded-lg px-1.5 py-0.5 text-xs">
              <button
                type="button"
                onClick={() =>
                  onUpdateComponent(selectedComp.id, {
                    settings: {
                      ...selectedComp.settings,
                      gridVoltage: Math.max(150, (selectedComp.settings.gridVoltage ?? 230) - 10),
                    },
                  })
                }
                className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-[#2a3340] font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                -
              </button>
              <span className="font-mono-tech font-extrabold text-blue-700 dark:text-blue-300 px-1">
                {selectedComp.settings.gridVoltage ?? 230}V
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateComponent(selectedComp.id, {
                    settings: {
                      ...selectedComp.settings,
                      gridVoltage: Math.min(275, (selectedComp.settings.gridVoltage ?? 230) + 10),
                    },
                  })
                }
                className="px-1.5 py-0.5 rounded hover:bg-blue-100 dark:hover:bg-[#2a3340] font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                +
              </button>
            </div>
          )}

          {COLORABLE_TYPES.has(selectedComp.type) && (
            <div className="flex items-center gap-1 bg-[#f4f8ff] dark:bg-[#191f28] border border-blue-200 dark:border-[#303947] rounded-lg px-1.5 py-1">
              {QUICK_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title="تغيير اللون"
                  onClick={() =>
                    onUpdateComponent(selectedComp.id, {
                      settings: { ...selectedComp.settings, color: hex },
                    })
                  }
                  style={{ backgroundColor: hex }}
                  className={`w-4 h-4 rounded-full border cursor-pointer ${
                    selectedComp.settings.color === hex
                      ? 'border-slate-900 dark:border-white scale-115 ring-2 ring-blue-500'
                      : 'border-slate-400 dark:border-slate-600'
                  }`}
                />
              ))}
            </div>
          )}

          <div className="flex items-center gap-1.5 mr-auto">
            <button
              type="button"
              onClick={() => onDuplicateComponent(selectedComp.id)}
              title="نسخ القطعة"
              aria-label="نسخ القطعة"
              className="flex items-center justify-center p-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg cursor-pointer"
            >
              <Copy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onDeleteComponent(selectedComp.id)}
              title="حذف القطعة"
              aria-label="حذف القطعة"
              className="flex items-center justify-center p-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectComponent(null);
                onSelectComponents([]);
              }}
              title="إلغاء التحديد"
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-[#191f28] hover:bg-slate-200 dark:hover:bg-[#2a3340] text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Zoom & Paper Size Badge */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="export-exclude print:hidden absolute bottom-3 left-3 z-30 flex items-center gap-1 bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#343e4d] rounded-xl p-1 shadow-lg"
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
          <div className="bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#343e4d] rounded-2xl p-5 max-w-sm text-center shadow-lg">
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
          {/* SVG Wire Layer */}
          <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-none">
            {wires.map((w, idx) => {
              const fromComp = compMap.get(w.fromComponentId);
              const toComp = compMap.get(w.toComponentId);
              if (!fromComp || !toComp) return null;

              const p1 = getTerminalAbsPos(fromComp, w.fromTerminalId);
              const p2 = getTerminalAbsPos(toComp, w.toTerminalId);
              const d =
                viewMode === 'iec'
                  ? getOrthogonalWirePath(p1.x, p1.y, p1.dy, p2.x, p2.y, p2.dy, idx)
                  : getCurvedWirePath(p1.x, p1.y, p2.x, p2.y, idx);

              const wireSim = simulation.energizedWires[w.id];
              const isSelected = selectedWireId === w.id;
              const isFaulted = faultWireIds.has(w.id);
              const isFlowing = simulation.isRunning && wireSim?.carryingCurrent && !isFaulted;
              const isEnergizedOnly = simulation.isRunning && wireSim?.energized && !isFlowing && !isFaulted;
              const baseStroke = isFaulted
                ? '#ef4444'
                : w.color === '#1e293b'
                ? '#64748b'
                : w.color;

              return (
                <g key={w.id} className="pointer-events-auto cursor-pointer">
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="18"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectWire(w.id);
                      onSelectComponent(null);
                      onSelectComponents([]);
                      onSelectAnnotation(null);
                    }}
                  />
                  {(isSelected || isFaulted) && (
                    <path
                      d={d}
                      fill="none"
                      stroke={isFaulted ? '#ef4444' : '#ea580c'}
                      strokeWidth="9"
                      strokeLinecap={viewMode === 'iec' ? 'square' : 'round'}
                      strokeLinejoin={viewMode === 'iec' ? 'miter' : 'round'}
                      opacity="0.35"
                    />
                  )}
                  <path
                    d={d}
                    fill="none"
                    stroke={baseStroke}
                    strokeWidth={isSelected ? 4.5 : viewMode === 'iec' ? 2.8 : 3.2}
                    strokeLinecap={viewMode === 'iec' ? 'square' : 'round'}
                    strokeLinejoin={viewMode === 'iec' ? 'miter' : 'round'}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onSelectWire(w.id);
                      onSelectComponent(null);
                      onSelectComponents([]);
                      onSelectAnnotation(null);
                    }}
                  />
                  {isEnergizedOnly && (
                    <path
                      d={d}
                      fill="none"
                      stroke={wireSim?.phaseTag === 'N' ? '#0284c7' : '#f59e0b'}
                      strokeWidth="5"
                      strokeLinecap={viewMode === 'iec' ? 'square' : 'round'}
                      opacity="0.35"
                    />
                  )}
                  {isFlowing && (
                    <path
                      d={d}
                      fill="none"
                      stroke={wireSim?.phaseTag === 'N' ? '#38bdf8' : '#facc15'}
                      strokeWidth="3.2"
                      strokeLinecap={viewMode === 'iec' ? 'square' : 'round'}
                      className={wireSim?.phaseTag === 'N' ? 'wire-flow-neutral' : 'wire-flow-active'}
                    />
                  )}
                </g>
              );
            })}

            {pendingWire && pointerWorld && (
              <path
                d={
                  viewMode === 'iec'
                    ? `M ${pendingWire.x} ${pendingWire.y} L ${pendingWire.x} ${pointerWorld.y} L ${pointerWorld.x} ${pointerWorld.y}`
                    : getCurvedWirePath(pendingWire.x, pendingWire.y, pointerWorld.x, pointerWorld.y, 0)
                }
                fill="none"
                stroke={activeWireColor}
                strokeWidth="3"
                strokeDasharray="6 4"
                opacity="0.85"
              />
            )}
          </svg>

          {/* Component Nodes */}
          {components.map((comp) => {
            const def = COMPONENT_CATALOG[comp.type];
            const isSelected = selectedSet.has(comp.id);
            const isFaulted = faultCompIds.has(comp.id);
            const coilEnergized = simulation.energizedCoils[comp.id] ?? false;
            const lampState = simulation.lampStates[comp.id];
            const motorState = simulation.motorStates[comp.id];

            return (
              <div
                key={comp.id}
                dir="rtl"
                style={{
                  left: comp.x,
                  top: comp.y,
                  width: def.width,
                  height: def.height,
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSelectWire(null);
                  onSelectAnnotation(null);
                  setLongPressTooltip(null);
                  clearLongPress();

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
                      info: getElementFullInfo(comp.type, {
                        ratedAmps: comp.settings?.ratedAmps,
                        voltage: comp.settings?.gridVoltage,
                        powerWatts: comp.settings?.powerWatts,
                        delaySec: comp.settings?.timerSec,
                      }),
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
                className={`absolute cursor-move transition-shadow rounded-xl ${
                  isFaulted
                    ? 'ring-3 ring-red-500 shadow-lg shadow-red-900/40'
                    : isSelected
                    ? 'ring-2 ring-blue-500 shadow-lg shadow-blue-900/30'
                    : 'hover:ring-1 hover:ring-blue-400/70'
                }`}
              >
                <div className="absolute -top-6 right-1 left-1 flex items-center justify-between pointer-events-none">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 bg-white/95 dark:bg-[#222831]/95 border border-blue-200 dark:border-[#303947] px-2 py-0.5 rounded shadow-xs truncate">
                    {comp.label}
                  </span>
                  {isFaulted && (
                    <span className="flex items-center gap-0.5 text-[11px] font-bold text-white bg-red-600 px-1.5 py-0.5 rounded fault-pulse-ring">
                      <AlertTriangle className="w-3 h-3" />
                      عطل
                    </span>
                  )}
                </div>

                {viewMode === 'realistic' ? (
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
                    onInteractiveAction={(_, action) => onComponentInteractiveAction(comp.id, action)}
                  />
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
                    onInteractiveAction={(_, action) => onComponentInteractiveAction(comp.id, action)}
                  />
                )}

                {/* Interactive Terminal Pins */}
                {def.terminals.map((term) => {
                  const isPendingStart =
                    pendingWire?.componentId === comp.id && pendingWire?.terminalId === term.id;
                  const pots = simulation.netPotentials[`${comp.id}:${term.id}`] ?? [];
                  const isLiveTerm = simulation.isRunning && pots.length > 0;
                  const phaseColor =
                    pots[0]?.phaseTag === 'N'
                      ? 'bg-sky-500 border-sky-300'
                      : isLiveTerm
                      ? 'bg-amber-400 border-red-500'
                      : term.role === 'neutral'
                      ? 'bg-sky-800 border-sky-400'
                      : 'bg-slate-700 border-slate-300';

                  return (
                    <button
                      key={term.id}
                      type="button"
                      title={`${term.label}: ${term.hintAr}`}
                      style={{ left: term.dx, top: term.dy }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) =>
                        handleTerminalClick(
                          e,
                          comp,
                          term.id,
                          term.label,
                          comp.x + term.dx,
                          comp.y + term.dy
                        )
                      }
                      className="group absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center cursor-crosshair z-20"
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full border-2 transition-transform group-hover:scale-125 ${
                          isPendingStart
                            ? 'bg-blue-500 border-white ring-4 ring-blue-400/60 scale-125'
                            : phaseColor
                        }`}
                      />
                      <span
                        className={`absolute pointer-events-none text-[10px] font-mono-tech font-bold px-1 rounded bg-white/95 dark:bg-[#222831]/95 text-slate-900 dark:text-slate-200 border border-blue-200 dark:border-[#303947] ${
                          term.dy === 0 ? '-top-3.5' : 'top-4'
                        }`}
                      >
                        {term.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}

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
                className={`absolute px-2.5 py-1 rounded-lg bg-white/95 dark:bg-[#222831]/95 border font-extrabold cursor-move select-none shadow-xs ${
                  isSel
                    ? 'border-blue-500 ring-2 ring-blue-400/60'
                    : 'border-blue-200/80 dark:border-[#303947]'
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
                {DESIGNER_ATTRIBUTION_BAR}
              </div>
            </div>
          )}
        </div>
      </div>

      <LongPressTooltip
        tooltip={longPressTooltip}
        onDismiss={() => setLongPressTooltip(null)}
        onOpenDetails={(info) => setDetailsInfo(info)}
      />
      <ElementDetailsModal info={detailsInfo} onClose={() => setDetailsInfo(null)} />
    </div>
  );
};
