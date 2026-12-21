package com.mohammedalkhafaji.workshop;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Intercepts Android hardware/gesture Back (including Android 13-16 Predictive Back)
 * so the web app can step back one screen/modal at a time instead of exiting immediately.
 */
@CapacitorPlugin(name = "NativeBackButton")
public class NativeBackButtonPlugin extends Plugin {
    private OnBackPressedCallback backCallback;

    @Override
    public void load() {
        super.load();
        if (getActivity() == null) {
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (backCallback != null) {
                backCallback.remove();
            }
            backCallback = new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    if (getBridge() == null || getBridge().getWebView() == null) {
                        finishHostActivity();
                        return;
                    }
                    getBridge().getWebView().evaluateJavascript(
                        "(function(){if(typeof window.__kahrabjiOnNativeBack==='function'){window.__kahrabjiOnNativeBack();return 'handled';}return 'unhandled';})()",
                        result -> {
                            if (!"\"handled\"".equals(result)) {
                                finishHostActivity();
                            }
                        }
                    );
                }
            };
            getActivity().getOnBackPressedDispatcher().addCallback(getActivity(), backCallback);
        });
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
        super.handleOnDestroy();
    }
}
