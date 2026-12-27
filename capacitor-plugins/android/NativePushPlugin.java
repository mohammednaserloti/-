package com.lightplus.kahrabji;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

@CapacitorPlugin(
    name = "NativePush",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class NativePushPlugin extends Plugin {
    public static final String CHANNEL_ID = "kahrabji_alerts";
    private static volatile NativePushPlugin activeInstance = null;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
        ensureNotificationChannel(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void ensureNotificationChannel(Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "إشعارات كهربجي",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("تنبيهات الطلبات والتحديثات والإشعارات الفورية لتطبيق كهربجي");
        channel.enableVibration(true);
        nm.createNotificationChannel(channel);
    }

    public static void notifyTokenRefresh(String token) {
        NativePushPlugin inst = activeInstance;
        if (inst == null || token == null || token.trim().isEmpty()) return;
        JSObject payload = new JSObject();
        payload.put("token", token.trim());
        inst.notifyListeners("tokenRefresh", payload);
    }

    private boolean hasNotificationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isFirebaseInitialized() {
        try {
            return !FirebaseApp.getApps(getContext()).isEmpty();
        } catch (Throwable ignored) {
            return false;
        }
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("permission", hasNotificationPermission() ? "granted" : "prompt");
        ret.put("firebaseConfigured", isFirebaseInitialized());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        ensureNotificationChannel(getContext());
        if (hasNotificationPermission()) {
            JSObject ret = new JSObject();
            ret.put("permission", "granted");
            call.resolve(ret);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissionForAlias("notifications", call, "onNotificationPermissionResult");
        } else {
            JSObject ret = new JSObject();
            ret.put("permission", "granted");
            call.resolve(ret);
        }
    }

    @PermissionCallback
    private void onNotificationPermissionResult(PluginCall call) {
        PermissionState state = getPermissionState("notifications");
        JSObject ret = new JSObject();
        if (state == PermissionState.GRANTED || hasNotificationPermission()) {
            ret.put("permission", "granted");
        } else if (state == PermissionState.DENIED) {
            ret.put("permission", "denied");
        } else {
            ret.put("permission", "prompt");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void getToken(PluginCall call) {
        ensureNotificationChannel(getContext());
        if (!isFirebaseInitialized()) {
            call.reject("google-services.json غير مضاف في بناء APK — أضف تطبيق Android في Firebase Console وضع GOOGLE_SERVICES_JSON في GitHub Secrets.", "FIREBASE_NOT_CONFIGURED");
            return;
        }
        try {
            FirebaseMessaging.getInstance().getToken()
                .addOnSuccessListener(token -> {
                    if (token == null || token.trim().isEmpty()) {
                        call.reject("لم يتم استلام رمز الإشعارات من Firebase.", "EMPTY_TOKEN");
                        return;
                    }
                    JSObject ret = new JSObject();
                    ret.put("token", token.trim());
                    call.resolve(ret);
                })
                .addOnFailureListener(err -> {
                    String msg = err != null && err.getMessage() != null ? err.getMessage() : "FCM token error";
                    call.reject("تعذر الحصول على رمز الإشعارات: " + msg, "FCM_TOKEN_ERROR");
                });
        } catch (Throwable t) {
            call.reject("خدمة الإشعارات غير مهيأة في هذه النسخة: " + t.getMessage(), "FCM_INIT_ERROR");
        }
    }

    @PluginMethod
    public void deleteToken(PluginCall call) {
        if (!isFirebaseInitialized()) {
            JSObject ret = new JSObject();
            ret.put("deleted", false);
            call.resolve(ret);
            return;
        }
        try {
            FirebaseMessaging.getInstance().deleteToken()
                .addOnSuccessListener(v -> {
                    JSObject ret = new JSObject();
                    ret.put("deleted", true);
                    call.resolve(ret);
                })
                .addOnFailureListener(err -> {
                    JSObject ret = new JSObject();
                    ret.put("deleted", false);
                    call.resolve(ret);
                });
        } catch (Throwable ignored) {
            JSObject ret = new JSObject();
            ret.put("deleted", false);
            call.resolve(ret);
        }
    }
}
