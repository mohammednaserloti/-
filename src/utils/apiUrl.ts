import { Capacitor } from '@capacitor/core';

/**
 * Resolves backend API URLs for both web hosting (relative `/api/*`)
 * and Capacitor Android/iOS builds (which load assets from localhost inside WebView).
 */
const DEFAULT_PUBLISHED_ORIGIN = 'https://kahrabji-app.ai.studio';

function normalizeOrigin(raw: string | undefined): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

function isPreviewDevOrigin(origin: string): boolean {
  try {
    return new URL(origin).hostname.startsWith('ais-dev-');
  } catch {
    return false;
  }
}

function isCapacitorNativeRuntime(): boolean {
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // Fallback to location/global inspection below
  }
  if (typeof window === 'undefined') return false;
  const { protocol, hostname } = window.location;
  return (
    Boolean(
      (
        window as unknown as {
          Capacitor?: { isNativePlatform?: () => boolean };
        }
      ).Capacitor?.isNativePlatform?.()
    ) ||
    protocol === 'capacitor:' ||
    protocol === 'ionic:' ||
    (protocol === 'https:' && hostname === 'localhost')
  );
}

export function getApiBaseOrigin(): string {
  const envBase = normalizeOrigin(import.meta.env.VITE_API_BASE_URL as string | undefined);
  if (envBase && (!isCapacitorNativeRuntime() || !isPreviewDevOrigin(envBase))) {
    return envBase;
  }
  if (isCapacitorNativeRuntime()) {
    return DEFAULT_PUBLISHED_ORIGIN;
  }
  return '';
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const baseOrigin = getApiBaseOrigin();
  if (baseOrigin) {
    return `${baseOrigin}${normalizedPath}`;
  }
  return normalizedPath;
}

/**
 * Resolves the browser OAuth bridge URL for Android APK fallback sign-in.
 * Always prefers a deployed/published origin (VITE_AUTH_BRIDGE_URL -> VITE_API_BASE_URL ->
 * DEFAULT_PUBLISHED_ORIGIN) and explicitly rejects ais-dev-* preview hosts.
 */
export function buildAuthBridgeUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const bridgeEnv = normalizeOrigin(import.meta.env.VITE_AUTH_BRIDGE_URL as string | undefined);
  if (bridgeEnv && !isPreviewDevOrigin(bridgeEnv)) {
    return `${bridgeEnv}${normalizedPath}`;
  }

  const apiEnv = normalizeOrigin(import.meta.env.VITE_API_BASE_URL as string | undefined);
  if (apiEnv && !isPreviewDevOrigin(apiEnv)) {
    return `${apiEnv}${normalizedPath}`;
  }

  return `${DEFAULT_PUBLISHED_ORIGIN}${normalizedPath}`;
}

