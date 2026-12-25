import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AppErrorBoundary } from './components/AppErrorBoundary.tsx';
import { NativeAuthBridge } from './components/NativeAuthBridge.tsx';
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

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    {isNativeAuthBridgeRoute() ? <NativeAuthBridge /> : <App />}
  </AppErrorBoundary>
);
