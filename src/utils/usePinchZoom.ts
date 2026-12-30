import React, { useRef } from 'react';

interface PinchState {
  startDist: number;
  startZoom: number;
}

export function usePinchZoom(
  zoom: number,
  setZoom: React.Dispatch<React.SetStateAction<number>>,
  minZoom = 0.4,
  maxZoom = 2.2
) {
  const pinchRef = useRef<PinchState | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = {
        startDist: Math.max(10, Math.hypot(dx, dy)),
        startZoom: zoom,
      };
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / pinchRef.current.startDist;
      const next = Math.max(minZoom, Math.min(maxZoom, pinchRef.current.startZoom * ratio));
      setZoom(Number(next.toFixed(3)));
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      pinchRef.current = null;
    }
  };

  return { onTouchStart, onTouchMove, onTouchEnd };
}

interface PinchToPointState {
  startDist: number;
  startZoom: number;
  worldX: number;
  worldY: number;
  rectLeft: number;
  rectTop: number;
}

/**
 * True zoom-to-point 2-finger pinch zoom & pan:
 * keeps the exact world point that started between the two fingers pinned directly
 * under the moving midpoint throughout the entire pinch gesture.
 */
export function usePinchZoomToPoint(
  containerRef: React.RefObject<HTMLElement | null>,
  zoom: number,
  setZoom: React.Dispatch<React.SetStateAction<number>>,
  pan: { x: number; y: number },
  setPan: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>,
  minZoom = 0.25,
  maxZoom = 2.4
) {
  const stateRef = useRef<PinchToPointState | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const rect = containerRef.current?.getBoundingClientRect();
      const rectLeft = rect?.left ?? 0;
      const rectTop = rect?.top ?? 0;
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dx = t0.clientX - t1.clientX;
      const dy = t0.clientY - t1.clientY;
      const midX = (t0.clientX + t1.clientX) / 2 - rectLeft;
      const midY = (t0.clientY + t1.clientY) / 2 - rectTop;
      const safeZoom = Math.max(0.05, zoom);

      stateRef.current = {
        startDist: Math.max(10, Math.hypot(dx, dy)),
        startZoom: zoom,
        worldX: (midX - pan.x) / safeZoom,
        worldY: (midY - pan.y) / safeZoom,
        rectLeft,
        rectTop,
      };
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const s = stateRef.current;
    if (e.touches.length === 2 && s) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dx = t0.clientX - t1.clientX;
      const dy = t0.clientY - t1.clientY;
      const dist = Math.hypot(dx, dy);
      const midX = (t0.clientX + t1.clientX) / 2 - s.rectLeft;
      const midY = (t0.clientY + t1.clientY) / 2 - s.rectTop;

      const ratio = dist / s.startDist;
      const nextZoom = Math.max(minZoom, Math.min(maxZoom, s.startZoom * ratio));
      const nextPanX = midX - s.worldX * nextZoom;
      const nextPanY = midY - s.worldY * nextZoom;

      setZoom(Number(nextZoom.toFixed(3)));
      setPan({ x: Math.round(nextPanX), y: Math.round(nextPanY) });
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      stateRef.current = null;
    }
  };

  return { onTouchStart, onTouchMove, onTouchEnd };
}

interface PinchPanState {
  startDist: number;
  startZoom: number;
  startMidX: number;
  startMidY: number;
  startPanX: number;
  startPanY: number;
}

/** Supports simultaneous 2-finger pinch-to-zoom AND 2-finger pan in all directions (X/Y) */
export function usePinchPanZoom(
  zoom: number,
  setZoom: React.Dispatch<React.SetStateAction<number>>,
  pan: { x: number; y: number },
  setPan: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>,
  minZoom = 0.5,
  maxZoom = 2.4
) {
  const stateRef = useRef<PinchPanState | null>(null);

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dx = t0.clientX - t1.clientX;
      const dy = t0.clientY - t1.clientY;
      stateRef.current = {
        startDist: Math.max(10, Math.hypot(dx, dy)),
        startZoom: zoom,
        startMidX: (t0.clientX + t1.clientX) / 2,
        startMidY: (t0.clientY + t1.clientY) / 2,
        startPanX: pan.x,
        startPanY: pan.y,
      };
    }
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && stateRef.current) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dx = t0.clientX - t1.clientX;
      const dy = t0.clientY - t1.clientY;
      const dist = Math.hypot(dx, dy);
      const midX = (t0.clientX + t1.clientX) / 2;
      const midY = (t0.clientY + t1.clientY) / 2;

      const ratio = dist / stateRef.current.startDist;
      const nextZoom = Math.max(minZoom, Math.min(maxZoom, stateRef.current.startZoom * ratio));
      const worldX = (stateRef.current.startMidX - stateRef.current.startPanX) / stateRef.current.startZoom;
      const worldY = (stateRef.current.startMidY - stateRef.current.startPanY) / stateRef.current.startZoom;
      setZoom(Number(nextZoom.toFixed(3)));
      setPan({
        x: Math.round(midX - worldX * nextZoom),
        y: Math.round(midY - worldY * nextZoom),
      });
    }
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      stateRef.current = null;
    }
  };

  return { onTouchStart, onTouchMove, onTouchEnd };
}
