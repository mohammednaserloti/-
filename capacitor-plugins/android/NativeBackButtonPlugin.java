package com.mohammedalkhafaji.workshop;

import android.os.SystemClock;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.lang.ref.WeakReference;

/**
 * Intercepts Android hardware/gesture Back (including Android 13-17 Predictive Back)
 * so the web app can step back one screen/modal at a time instead of exiting immediately.
 */
@CapacitorPlugin(name = "NativeBackButton")
public class NativeBackButtonPlugin extends Plugin {
    private static volatile WeakReference<NativeBackButtonPlugin> activeInstance = new WeakReference<>(null);
    private static final long UNHANDLED_DOUBLE_BACK_WINDOW_MS = 1500L;

    private OnBackPressedCallback backCallback;
    private long lastUnhandledBackMs = 0L;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
        registerBackCallback();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        activeInstance = new WeakReference<>(this);
        // Re-register on resume so our callback stays at the top of the LIFO dispatcher stack
        registerBackCallback();
    }

    private void registerBackCallback() {
        if (getActivity() == null) {
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (getActivity() == null || getActivity().isFinishing()) {
                return;
            }
            if (backCallback != null) {
                backCallback.remove();
            }
            backCallback = new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    dispatchBackToWeb();
                }
            };
            getActivity().getOnBackPressedDispatcher().addCallback(getActivity(), backCallback);
        });
    }

    public static boolean dispatchBack() {
        NativeBackButtonPlugin instance = activeInstance.get();
        if (instance == null || instance.getActivity() == null || instance.getActivity().isFinishing()) {
            return false;
        }
        instance.dispatchBackToWeb();
        return true;
    }

    private void dispatchBackToWeb() {
        if (getActivity() == null || getActivity().isFinishing()) {
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (getBridge() == null || getBridge().getWebView() == null) {
                handleUnhandledBack(null);
                return;
            }
            final WebView webView = getBridge().getWebView();
            webView.evaluateJavascript(
                "(function(){try{if(typeof window.__kahrabjiOnNativeBack==='function'){window.__kahrabjiOnNativeBack();return 'handled';}return 'no_handler';}catch(e){return 'js_error';}})()",
                result -> {
                    if ("\"handled\"".equals(result)) {
                        lastUnhandledBackMs = 0L;
                        return;
                    }
                    if ("\"js_error\"".equals(result)) {
                        // Never exit the app because of a transient JS error
                        return;
                    }
                    handleUnhandledBack(webView);
                }
            );
        });
    }

    private void handleUnhandledBack(WebView webView) {
        if (webView != null && webView.canGoBack()) {
            lastUnhandledBackMs = 0L;
            webView.goBack();
            return;
        }
        // Only exit if the JS handler is genuinely absent across two rapid presses
        long now = SystemClock.elapsedRealtime();
        if (lastUnhandledBackMs > 0L && (now - lastUnhandledBackMs) <= UNHANDLED_DOUBLE_BACK_WINDOW_MS) {
            lastUnhandledBackMs = 0L;
            finishHostActivity();
        } else {
            lastUnhandledBackMs = now;
        }
    }

    @PluginMethod
    public void exitApp(PluginCall call) {
        JSObject res = new JSObject();
        res.put("exiting", true);
        call.resolve(res);
        finishHostActivity();
    }

    private void finishHostActivity() {
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().finish();
                } catch (Exception ignored) {
                    // ignore
                }
            });
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (backCallback != null) {
            backCallback.remove();
            backCallback = null;
        }
        NativeBackButtonPlugin current = activeInstance.get();
        if (current == this) {
            activeInstance = new WeakReference<>(null);
        }
        super.handleOnDestroy();
    }
}

