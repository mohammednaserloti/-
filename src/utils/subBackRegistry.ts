import { useEffect, useRef } from 'react';

type BackHandler = () => boolean;
type LayerActivateListener = () => void;

const handlers: BackHandler[] = [];
let layerActivateListener: LayerActivateListener | null = null;

export function setSubBackActivateListener(listener: LayerActivateListener | null): void {
  layerActivateListener = listener;
}

export function pushSubBackHandler(handler: BackHandler): () => void {
  handlers.push(handler);
  return () => {
    const idx = handlers.lastIndexOf(handler);
    if (idx !== -1) handlers.splice(idx, 1);
  };
}

/**
 * Runs the top-most active internal back handler.
 * Returns true if the back gesture was consumed internally (do NOT exit app/workspace).
 */
export function runTopSubBackHandler(): boolean {
  for (let i = handlers.length - 1; i >= 0; i--) {
    const fn = handlers[i];
    try {
      if (fn()) return true;
    } catch {
      // ignore
    }
  }
  return false;
}

/**
 * Register a conditional internal back handler while `active` is true.
 * Pressing mobile hardware/gesture Back will call `onBack()` instead of exiting the app/section.
 */
export function useSubBackHandler(active: boolean, onBack: () => void): void {
  const ref = useRef(onBack);
  ref.current = onBack;

  useEffect(() => {
    if (!active) return;
    if (layerActivateListener) {
      try {
        layerActivateListener();
      } catch {
        // ignore
      }
    }
    return pushSubBackHandler(() => {
      ref.current();
      return true;
    });
  }, [active]);
}
