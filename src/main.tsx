import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import { NativeAuthBridge } from './components/NativeAuthBridge.tsx';
import { PublicDownloadPage, type PublicPageMode } from './components/PublicDownloadPage.tsx';
import './index.css';

function isNativeAuthBridgeRoute(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('nativeAuth') === '1') return true;
    return Boolean(sessionStorage.getItem('kahrabji_auth_bridge_nonce_v1'));
  } catch {
    return false;
  }
}

function getPublicPageMode(): PublicPageMode | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (path === '/download') return 'download';
  if (path === '/privacy') return 'privacy';
  if (path === '/terms') return 'terms';
  return null;
}

const publicPageMode = getPublicPageMode();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    {isNativeAuthBridgeRoute() ? (
      <NativeAuthBridge />
    ) : publicPageMode ? (
      <PublicDownloadPage initialMode={publicPageMode} />
    ) : (
      <App />
    )}
  </AppErrorBoundary>
);
