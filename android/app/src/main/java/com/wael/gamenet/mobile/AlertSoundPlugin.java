package com.wael.gamenet.mobile;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AlertSound")
public class AlertSoundPlugin extends Plugin {
    public static final String PREFS_NAME = "wael_alert_sound_prefs";
    public static final String KEY_CHANNEL_ID = "channel_id";
    public static final String KEY_SOUND_URI = "sound_uri";
    public static final String KEY_SOUND_TITLE = "sound_title";
    public static final String KEY_ALERTS_ENABLED = "alerts_enabled";
    public static final String KEY_SOUND_ENABLED = "sound_enabled";
    public static final String KEY_VIBRATE_ENABLED = "vibrate_enabled";
    private static final String CHANNEL_PREFIX = "gamenet_expiry_";
    // Total vibration duration: 900 + 150 + 900 + 150 + 900 = 3000ms (3 seconds)
    private static final long[] VIBRATION_PATTERN_3S = new long[]{0, 900, 150, 900, 150, 900};

    private Ringtone activeRingtone = null;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void pickSound(PluginCall call) {
        String currentUriStr = call.getString("currentUri", "");
        Intent intent = new Intent(RingtoneManager.ACTION_RINGTONE_PICKER);
        intent.putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, RingtoneManager.TYPE_ALL);
        intent.putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, "انتخاب صدای هشدار");
        intent.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, true);
        intent.putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false);
        intent.putExtra(RingtoneManager.EXTRA_RINGTONE_DEFAULT_URI, Settings.System.DEFAULT_NOTIFICATION_URI);

        Uri existingUri = null;
        if (currentUriStr != null && !currentUriStr.isEmpty()) {
            try {
                existingUri = Uri.parse(currentUriStr);
            } catch (Exception ignored) {}
        }
        if (existingUri == null) {
            existingUri = Settings.System.DEFAULT_NOTIFICATION_URI;
        }
        intent.putExtra(RingtoneManager.EXTRA_RINGTONE_EXISTING_URI, existingUri);

        startActivityForResult(call, intent, "onSoundPicked");
    }

    @ActivityCallback
    private void onSoundPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject ret = new JSObject();
            ret.put("cancelled", true);
            call.resolve(ret);
            return;
        }

        Intent data = result.getData();
        Uri pickedUri;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            pickedUri = data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI, Uri.class);
        } else {
            pickedUri = data.getParcelableExtra(RingtoneManager.EXTRA_RINGTONE_PICKED_URI);
        }

        Context ctx = getContext();
        String uriStr = pickedUri != null ? pickedUri.toString() : "";
        String title = "صدای پیش‌فرض گوشی";
        if (pickedUri != null) {
            try {
                Ringtone rt = RingtoneManager.getRingtone(ctx, pickedUri);
                if (rt != null) {
                    String t = rt.getTitle(ctx);
                    if (t != null && !t.trim().isEmpty()) {
                        title = t.trim();
                    }
                }
            } catch (Exception ignored) {}
        }

        boolean soundEnabled = call.getBoolean("sound", true);
        boolean vibrateEnabled = call.getBoolean("vibrate", true);

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
                .putString(KEY_SOUND_URI, uriStr)
                .putString(KEY_SOUND_TITLE, title)
                .putBoolean(KEY_SOUND_ENABLED, soundEnabled)
                .putBoolean(KEY_VIBRATE_ENABLED, vibrateEnabled)
                .apply();

        String channelId = ensureChannelStatic(ctx, uriStr, soundEnabled, vibrateEnabled);

        JSObject ret = new JSObject();
        ret.put("cancelled", false);
        ret.put("uri", uriStr);
        ret.put("title", title);
        ret.put("channelId", channelId);
        call.resolve(ret);
    }

    @PluginMethod
    public void ensureAlertChannel(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String soundUriStr = call.getString("soundUri", prefs.getString(KEY_SOUND_URI, ""));
        boolean alertsEnabled = call.getBoolean("enabled", prefs.getBoolean(KEY_ALERTS_ENABLED, true));
        boolean soundEnabled = call.getBoolean("sound", true);
        boolean vibrateEnabled = call.getBoolean("vibrate", true);

        prefs.edit()
                .putString(KEY_SOUND_URI, soundUriStr == null ? "" : soundUriStr)
                .putBoolean(KEY_ALERTS_ENABLED, alertsEnabled)
                .putBoolean(KEY_SOUND_ENABLED, soundEnabled)
                .putBoolean(KEY_VIBRATE_ENABLED, vibrateEnabled)
                .apply();

        String channelId = ensureChannelStatic(ctx, soundUriStr, soundEnabled, vibrateEnabled);

        JSObject ret = new JSObject();
        ret.put("channelId", channelId);
        ret.put("soundUri", soundUriStr == null ? "" : soundUriStr);
        ret.put("soundTitle", prefs.getString(KEY_SOUND_TITLE, "صدای پیش‌فرض گوشی"));
        call.resolve(ret);
    }

    @PluginMethod
    public void playSound(PluginCall call) {
        Context ctx = getContext();
        String uriStr = call.getString("soundUri", "");
        stopActiveRingtone();

        try {
            Uri soundUri = (uriStr != null && !uriStr.isEmpty())
                    ? Uri.parse(uriStr)
                    : Settings.System.DEFAULT_NOTIFICATION_URI;
            Ringtone rt = RingtoneManager.getRingtone(ctx, soundUri);
            if (rt != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    rt.setLooping(false);
                }
                activeRingtone = rt;
                rt.play();
                mainHandler.postDelayed(this::stopActiveRingtone, 5000);
            }
        } catch (Exception ignored) {}

        call.resolve();
    }

    @PluginMethod
    public void stopSound(PluginCall call) {
        stopActiveRingtone();
        call.resolve();
    }

    @PluginMethod
    public void vibrate3s(PluginCall call) {
        ExpiryAlarmReceiver.vibrate3s(getContext());
        call.resolve();
    }

    @PluginMethod
    public void startBackgroundSync(PluginCall call) {
        Context ctx = getContext();
        String host = call.getString("host", "");
        int port = call.getInt("port", 4545);
        String pin = call.getString("pin", "");
        String deviceName = call.getString("deviceName", "موبایل مدیر");

        if (host == null || host.trim().isEmpty()) {
            call.resolve();
            return;
        }

        Intent svcIntent = new Intent(ctx, LanSyncService.class);
        svcIntent.putExtra(LanSyncService.KEY_HOST, host.trim());
        svcIntent.putExtra(LanSyncService.KEY_PORT, port);
        svcIntent.putExtra(LanSyncService.KEY_PIN, pin == null ? "" : pin.trim());
        svcIntent.putExtra(LanSyncService.KEY_NAME, deviceName == null ? "موبایل مدیر" : deviceName.trim());

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(svcIntent);
            } else {
                ctx.startService(svcIntent);
            }
        } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void stopBackgroundSync(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent stopIntent = new Intent(ctx, LanSyncService.class);
            stopIntent.setAction(LanSyncService.ACTION_STOP);
            ctx.startService(stopIntent);
        } catch (Exception ignored) {
            try {
                ctx.stopService(new Intent(ctx, LanSyncService.class));
            } catch (Exception ignored2) {}
        }
        call.resolve();
    }

    @PluginMethod
    public void getLastBackgroundSnapshot(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences sp = ctx.getSharedPreferences(LanSyncService.BG_PREFS, Context.MODE_PRIVATE);
        JSObject ret = new JSObject();
        ret.put("snapshot", sp.getString(LanSyncService.KEY_LAST_SNAPSHOT, ""));
        ret.put("lastSyncAt", sp.getLong(LanSyncService.KEY_LAST_SYNC_AT, 0));
        ret.put("connected", sp.getBoolean(LanSyncService.KEY_CONNECTED, false));
        call.resolve(ret);
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        Context ctx = getContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                String pkg = ctx.getPackageName();
                if (pm != null && !pm.isIgnoringBatteryOptimizations(pkg)) {
                    Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    intent.setData(Uri.parse("package:" + pkg));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(intent);
                    JSObject ret = new JSObject();
                    ret.put("alreadyIgnoring", false);
                    call.resolve(ret);
                    return;
                }
                JSObject ret = new JSObject();
                ret.put("alreadyIgnoring", true);
                call.resolve(ret);
                return;
            }
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("alreadyIgnoring", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void isIgnoringBatteryOptimizations(PluginCall call) {
        boolean ignoring = true;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
                ignoring = pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
            }
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("ignoring", ignoring);
        call.resolve(ret);
    }

    private void stopActiveRingtone() {
        try {
            if (activeRingtone != null && activeRingtone.isPlaying()) {
                activeRingtone.stop();
            }
            activeRingtone = null;
        } catch (Exception ignored) {}
    }

    public static String ensureChannelStatic(Context ctx, String soundUriStr, boolean soundEnabled, boolean vibrateEnabled) {
        String key = (soundEnabled ? (soundUriStr == null || soundUriStr.isEmpty() ? "default" : soundUriStr) : "silent")
                + "|v=" + (vibrateEnabled ? "1" : "0") + "|p=3s";
        String channelId = CHANNEL_PREFIX + Integer.toHexString(key.hashCode());

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                String prevId = prefs.getString(KEY_CHANNEL_ID, null);
                if (prevId != null && !prevId.equals(channelId)) {
                    try {
                        nm.deleteNotificationChannel(prevId);
                    } catch (Exception ignored) {}
                }

                if (nm.getNotificationChannel(channelId) == null) {
                    NotificationChannel ch = new NotificationChannel(
                            channelId,
                            "هشدار پایان زمان ایستگاه‌ها",
                            NotificationManager.IMPORTANCE_HIGH
                    );
                    ch.setDescription("اعلان صوتی انتخابی و ویبره ۳ ثانیه‌ای هنگام پایان زمان پیش‌پرداخت");
                    ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
                    ch.enableLights(true);
                    ch.setLightColor(Color.parseColor("#f43f5e"));
                    ch.enableVibration(vibrateEnabled);
                    if (vibrateEnabled) {
                        ch.setVibrationPattern(VIBRATION_PATTERN_3S);
                    }
                    if (soundEnabled) {
                        Uri soundUri = (soundUriStr != null && !soundUriStr.isEmpty())
                                ? Uri.parse(soundUriStr)
                                : Settings.System.DEFAULT_NOTIFICATION_URI;
                        AudioAttributes attrs = new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build();
                        ch.setSound(soundUri, attrs);
                    } else {
                        ch.setSound(null, null);
                    }
                    nm.createNotificationChannel(ch);
                }

                prefs.edit().putString(KEY_CHANNEL_ID, channelId).apply();
            }
        }
        return channelId;
    }
}
