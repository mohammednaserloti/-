/**
 * Resolves backend API URLs for both web hosting (relative `/api/*`)
 * and Capacitor Android/iOS builds (which load assets from localhost inside WebView).
 */
const DEFAULT_PUBLISHED_ORIGIN =
  'https://ais-pre-qiajsfotmhhwkh5q4yis6u-818938679502.europe-west2.run.app';

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const envBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envBase) {
    return `${envBase.replace(/\/+$/, '')}${normalizedPath}`;
  }

  if (typeof window !== 'undefined') {
    const { protocol, hostname } = window.location;
    const isCapacitorNative =
      Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()) ||
      protocol === 'capacitor:' ||
      protocol === 'ionic:' ||
      (protocol === 'https:' && hostname === 'localhost');

    if (isCapacitorNative) {
      return `${DEFAULT_PUBLISHED_ORIGIN}${normalizedPath}`;
    }
  }

  return normalizedPath;
}
