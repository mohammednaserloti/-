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

/**
 * Lightweight companion helper for @capacitor/push-notifications.
 * Ensures the high-priority "كهربجي" notification channel exists at launch
 * and checks whether google-services.json generated Firebase resources
 * without taking a direct compile-time dependency on firebase-messaging in :app.
 */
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

    @Override
    public void load() {
        super.load();
        ensureNotificationChannel(getContext());
    }

    public static void ensureNotificationChannel(Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "كهربجي",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("تنبيهات الطلبات والتحديثات والإشعارات الفورية لتطبيق كهربجي");
        channel.enableVibration(true);
        nm.createNotificationChannel(channel);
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

    private boolean isFirebaseConfigured() {
        try {
            int resId = getContext()
                .getResources()
                .getIdentifier("google_app_id", "string", getContext().getPackageName());
            if (resId == 0) return false;
            String appId = getContext().getString(resId);
            return appId != null && !appId.trim().isEmpty();
        } catch (Throwable ignored) {
            return false;
        }
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("permission", hasNotificationPermission() ? "granted" : "prompt");
        ret.put("firebaseConfigured", isFirebaseConfigured());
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
    public void deleteToken(PluginCall call) {
        // Token unregistration is handled by @capacitor/push-notifications PushNotifications.unregister().
        JSObject ret = new JSObject();
        ret.put("deleted", true);
        call.resolve(ret);
    }
}
