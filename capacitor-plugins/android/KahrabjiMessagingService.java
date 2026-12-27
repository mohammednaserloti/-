package com.lightplus.kahrabji;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

public class KahrabjiMessagingService extends FirebaseMessagingService {

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        NativePushPlugin.notifyTokenRefresh(token);
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        NativePushPlugin.ensureNotificationChannel(this);

        Map<String, String> data = remoteMessage.getData();
        String title = "كهربجي";
        String body = "لديك إشعار جديد";

        RemoteMessage.Notification notif = remoteMessage.getNotification();
        if (notif != null) {
            if (notif.getTitle() != null && !notif.getTitle().trim().isEmpty()) {
                title = notif.getTitle().trim();
            }
            if (notif.getBody() != null && !notif.getBody().trim().isEmpty()) {
                body = notif.getBody().trim();
            }
        }
        if (data != null) {
            if ((notif == null || notif.getTitle() == null) && data.containsKey("title")) {
                String dt = data.get("title");
                if (dt != null && !dt.trim().isEmpty()) title = dt.trim();
            }
            if ((notif == null || notif.getBody() == null) && data.containsKey("body")) {
                String db = data.get("body");
                if (db != null && !db.trim().isEmpty()) body = db.trim();
            }
        }

        Intent intent = new Intent(this, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pendingIntent = PendingIntent.getActivity(this, (int) System.currentTimeMillis(), intent, flags);

        int statIconId = getResources().getIdentifier("ic_stat_kahrabji", "drawable", getPackageName());
        int smallIcon = statIconId != 0 ? statIconId : getApplicationInfo().icon;
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, NativePushPlugin.CHANNEL_ID)
            .setSmallIcon(smallIcon != 0 ? smallIcon : android.R.drawable.ic_dialog_info)
            .setColor(Color.parseColor("#06b6d4"))
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent);

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify((int) (System.currentTimeMillis() & 0x7fffffff), builder.build());
        }
    }
}
