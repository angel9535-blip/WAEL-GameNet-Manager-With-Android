package com.wael.gamenet.mobile;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import androidx.core.app.NotificationCompat;

public class ExpiryAlarmReceiver extends BroadcastReceiver {
    private static final long[] VIBRATION_PATTERN_3S = new long[]{0, 900, 150, 900, 150, 900};

    @Override
    public void onReceive(Context context, Intent intent) {
        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wl = null;
        if (pm != null) {
            wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "wael:expiry_alarm");
            try {
                wl.acquire(6000);
            } catch (Exception ignored) {}
        }

        try {
            int notifId = intent.getIntExtra("notifId", 990001);
            String title = intent.getStringExtra("title");
            String body = intent.getStringExtra("body");
            if (title == null) title = "پایان زمان ایستگاه";
            if (body == null) body = "زمان پیش‌پرداخت به پایان رسید.";

            SharedPreferences prefs = context.getSharedPreferences(AlertSoundPlugin.PREFS_NAME, Context.MODE_PRIVATE);
            boolean soundEnabled = prefs.getBoolean(AlertSoundPlugin.KEY_SOUND_ENABLED, true);
            boolean vibrateEnabled = prefs.getBoolean(AlertSoundPlugin.KEY_VIBRATE_ENABLED, true);
            String soundUriStr = prefs.getString(AlertSoundPlugin.KEY_SOUND_URI, "");
            String channelId = AlertSoundPlugin.ensureChannelStatic(context, soundUriStr, soundEnabled, vibrateEnabled);

            Intent openIntent = new Intent(context, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent contentIntent = PendingIntent.getActivity(context, notifId, openIntent, piFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channelId)
                    .setSmallIcon(context.getApplicationInfo().icon)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setPriority(NotificationCompat.PRIORITY_MAX)
                    .setCategory(NotificationCompat.CATEGORY_ALARM)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setAutoCancel(true)
                    .setContentIntent(contentIntent);

            if (soundEnabled) {
                Uri soundUri = (soundUriStr != null && !soundUriStr.isEmpty())
                        ? Uri.parse(soundUriStr)
                        : Settings.System.DEFAULT_NOTIFICATION_URI;
                builder.setSound(soundUri);
            } else {
                builder.setSilent(true);
            }

            if (vibrateEnabled) {
                builder.setVibrate(VIBRATION_PATTERN_3S);
                vibrate3s(context);
            }

            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                Notification notification = builder.build();
                nm.notify(notifId, notification);
            }
        } catch (Exception ignored) {
        } finally {
            if (wl != null && wl.isHeld()) {
                try {
                    wl.release();
                } catch (Exception ignored) {}
            }
        }
    }

    public static void vibrate3s(Context ctx) {
        try {
            Vibrator vibrator = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) vibrator = vm.getDefaultVibrator();
            } else {
                vibrator = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(VIBRATION_PATTERN_3S, -1));
                } else {
                    vibrator.vibrate(VIBRATION_PATTERN_3S, -1);
                }
            }
        } catch (Exception ignored) {}
    }
}
