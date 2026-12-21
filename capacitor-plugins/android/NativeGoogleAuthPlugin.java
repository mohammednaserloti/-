package com.mohammedalkhafaji.workshop;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens Google sign-in in the device's real system browser (Chrome preferred)
 * so Google OAuth never blocks the app with 403 disallowed_useragent inside WebView,
 * then captures the kahrabji://auth deep link callback and forwards it to JS.
 */
@CapacitorPlugin(name = "NativeGoogleAuth")
public class NativeGoogleAuthPlugin extends Plugin {
    private static final String CALLBACK_SCHEME = "kahrabji";
    private static final String CALLBACK_HOST = "auth";

    private String pendingCallbackUrl = null;

    @Override
    public void load() {
        super.load();
        if (getActivity() != null) {
            captureCallbackIntent(getActivity().getIntent(), false);
        }
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        captureCallbackIntent(intent, true);
    }

    private void captureCallbackIntent(Intent intent, boolean notify) {
        if (intent == null) {
            return;
        }
        Uri data = intent.getData();
        if (data == null) {
            return;
        }
        String scheme = data.getScheme();
        String host = data.getHost();
        if (!CALLBACK_SCHEME.equalsIgnoreCase(scheme) || !CALLBACK_HOST.equalsIgnoreCase(host)) {
            return;
        }

        String fullUrl = data.toString();
        pendingCallbackUrl = fullUrl;

        // Prevent replaying the same intent on activity recreation.
        intent.setData(null);

        if (notify) {
            JSObject payload = new JSObject();
            payload.put("url", fullUrl);
            notifyListeners("authCallback", payload, true);
        }
    }

    @PluginMethod
    public void openAuthUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.startsWith("https://")) {
            call.reject("Invalid auth URL");
            return;
        }
        if (getContext() == null) {
            call.reject("Missing Android context");
            return;
        }

        try {
            Uri uri = Uri.parse(url);
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            if (isPackageInstalled("com.android.chrome")) {
                intent.setPackage("com.android.chrome");
            }

            try {
                getContext().startActivity(intent);
            } catch (Exception chromeErr) {
                // Fall back to default system browser if Chrome cannot handle it.
                intent.setPackage(null);
                getContext().startActivity(intent);
            }

            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception err) {
            call.reject("Could not open browser for Google sign-in", err);
        }
    }

    @PluginMethod
    public void getPendingCallback(PluginCall call) {
        JSObject res = new JSObject();
        res.put("url", pendingCallbackUrl);
        call.resolve(res);
    }

    @PluginMethod
    public void clearPendingCallback(PluginCall call) {
        pendingCallbackUrl = null;
        JSObject res = new JSObject();
        res.put("cleared", true);
        call.resolve(res);
    }

    private boolean isPackageInstalled(String packageName) {
        if (getContext() == null) {
            return false;
        }
        try {
            PackageManager pm = getContext().getPackageManager();
            pm.getPackageInfo(packageName, 0);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
