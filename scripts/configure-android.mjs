import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const androidDir = path.join(root, 'android');

if (!fs.existsSync(androidDir)) {
  console.error('android/ folder not found. Run "npx cap add android" first.');
  process.exit(1);
}

// 1. Add network_security_config.xml allowing LAN HTTP/WS (192.168.x.x, 10.x.x.x, etc.)
const xmlDir = path.join(androidDir, 'app', 'src', 'main', 'res', 'xml');
fs.mkdirSync(xmlDir, { recursive: true });
const netSecPath = path.join(xmlDir, 'network_security_config.xml');
fs.writeFileSync(
  netSecPath,
  `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
</network-security-config>
`,
  'utf8'
);

// 2. Patch AndroidManifest.xml for LAN cleartext, alerts, 3s vibration, and background ForegroundService
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  if (!manifest.includes('android:usesCleartextTraffic=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:usesCleartextTraffic="true"\n        android:networkSecurityConfig="@xml/network_security_config"'
    );
  } else if (!manifest.includes('android:networkSecurityConfig=')) {
    manifest = manifest.replace(
      'android:usesCleartextTraffic="true"',
      'android:usesCleartextTraffic="true"\n        android:networkSecurityConfig="@xml/network_security_config"'
    );
  }

  const extraPerms = [
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.ACCESS_WIFI_STATE',
    'android.permission.VIBRATE',
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.WAKE_LOCK',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.USE_EXACT_ALARM',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
    'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
  ];
  for (const perm of extraPerms) {
    if (!manifest.includes(perm)) {
      manifest = manifest.replace(
        '</manifest>',
        `    <uses-permission android:name="${perm}" />\n</manifest>`
      );
    }
  }

  if (!manifest.includes('android:name=".LanSyncService"')) {
    manifest = manifest.replace(
      '</application>',
      `        <service\n            android:name=".LanSyncService"\n            android:exported="false"\n            android:foregroundServiceType="dataSync" />\n\n        <receiver\n            android:name=".ExpiryAlarmReceiver"\n            android:exported="false" />\n    </application>`
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Patched AndroidManifest.xml (LAN, alerts, ForegroundService, Receiver).');
}

// 3. Add OkHttp dependency to android/app/build.gradle for reliable native background WebSocket sync
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  const okhttpLine = '    implementation "com.squareup.okhttp3:okhttp:4.12.0"';
  if (!gradle.includes('com.squareup.okhttp3:okhttp')) {
    gradle = gradle.replace(
      'dependencies {',
      `dependencies {\n${okhttpLine}`
    );
    fs.writeFileSync(appGradlePath, gradle, 'utf8');
    console.log('Added OkHttp 4.12.0 to android/app/build.gradle.');
  }
}

// 4. Patch strings.xml for Persian app label
const stringsPath = path.join(androidDir, 'app', 'src', 'main', 'res', 'values', 'strings.xml');
if (fs.existsSync(stringsPath)) {
  let stringsXml = fs.readFileSync(stringsPath, 'utf8');
  stringsXml = stringsXml.replace(
    /<string name="app_name">[^<]*<\/string>/,
    '<string name="app_name">گیم‌نت موبایل</string>'
  );
  stringsXml = stringsXml.replace(
    /<string name="title_activity_main">[^<]*<\/string>/,
    '<string name="title_activity_main">گیم‌نت موبایل</string>'
  );
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
  console.log('Updated strings.xml app_name.');
}

// 5. Update ic_launcher_background.xml dark background (avoid duplicate resource in colors.xml)
const icBgPath = path.join(androidDir, 'app', 'src', 'main', 'res', 'values', 'ic_launcher_background.xml');
fs.writeFileSync(
  icBgPath,
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#080c17</color>
</resources>
`,
  'utf8'
);

// 6. Copy WAEL launcher icons into mipmap-* folders
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
const srcIcon = path.join(root, 'public', 'icon.png');
const sizes = [
  { folder: 'mipmap-mdpi', px: 48, fg: 108 },
  { folder: 'mipmap-hdpi', px: 72, fg: 162 },
  { folder: 'mipmap-xhdpi', px: 96, fg: 216 },
  { folder: 'mipmap-xxhdpi', px: 144, fg: 324 },
  { folder: 'mipmap-xxxhdpi', px: 192, fg: 432 },
];

if (fs.existsSync(srcIcon)) {
  let hasConvert = false;
  try {
    execSync('which convert', { stdio: 'ignore' });
    hasConvert = true;
  } catch {
    hasConvert = false;
  }

  for (const s of sizes) {
    const dir = path.join(resDir, s.folder);
    fs.mkdirSync(dir, { recursive: true });
    if (hasConvert) {
      execSync(
        `convert "${srcIcon}" -resize ${s.px}x${s.px} -background "#080c17" -gravity center -extent ${s.px}x${s.px} "${path.join(dir, 'ic_launcher.png')}"`
      );
      execSync(
        `convert "${srcIcon}" -resize ${s.px}x${s.px} -background "#080c17" -gravity center -extent ${s.px}x${s.px} "${path.join(dir, 'ic_launcher_round.png')}"`
      );
      const inner = Math.round(s.fg * 0.66);
      execSync(
        `convert "${srcIcon}" -resize ${inner}x${inner} -background "#080c17" -gravity center -extent ${s.fg}x${s.fg} "${path.join(dir, 'ic_launcher_foreground.png')}"`
      );
    } else {
      fs.copyFileSync(srcIcon, path.join(dir, 'ic_launcher.png'));
      fs.copyFileSync(srcIcon, path.join(dir, 'ic_launcher_round.png'));
      fs.copyFileSync(srcIcon, path.join(dir, 'ic_launcher_foreground.png'));
    }
  }
  console.log('Generated Android launcher icons from public/icon.png.');
}

// 7. Write native Android classes: ExpiryAlarmReceiver.java, LanSyncService.java, AlertSoundPlugin.java, MainActivity.java
const javaPkgDir = path.join(androidDir, 'app', 'src', 'main', 'java', 'com', 'wael', 'gamenet', 'mobile');
fs.mkdirSync(javaPkgDir, { recursive: true });

const expiryReceiverJava = `package com.wael.gamenet.mobile;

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
`;

fs.writeFileSync(path.join(javaPkgDir, 'ExpiryAlarmReceiver.java'), expiryReceiverJava, 'utf8');

const lanSyncServiceJava = `package com.wael.gamenet.mobile;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;
import org.json.JSONArray;
import org.json.JSONObject;

public class LanSyncService extends Service {
    public static final String SYNC_CHANNEL_ID = "gamenet_bg_sync_channel_v1";
    public static final int FOREGROUND_NOTIF_ID = 88001;
    public static final String BG_PREFS = "wael_bg_sync_prefs";
    public static final String KEY_RUNNING = "running";
    public static final String KEY_HOST = "host";
    public static final String KEY_PORT = "port";
    public static final String KEY_PIN = "pin";
    public static final String KEY_NAME = "name";
    public static final String KEY_BG_CLIENT_ID = "bg_client_id";
    public static final String KEY_LAST_SNAPSHOT = "last_snapshot";
    public static final String KEY_LAST_SYNC_AT = "last_sync_at";
    public static final String KEY_CONNECTED = "is_connected";
    public static final String ACTION_STOP = "com.wael.gamenet.mobile.STOP_BG_SYNC";

    private static final long[] BACKOFF_MS = new long[]{4000L, 8000L, 15000L, 30000L};

    private OkHttpClient httpClient;
    private final Object socketLock = new Object();
    private WebSocket activeSocket;
    private volatile boolean isConnected = false;
    private volatile boolean isConnecting = false;
    private volatile long connectStartedAtMs = 0L;
    private int retryAttempt = 0;
    private String lastNotifText = "";

    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private volatile boolean destroyed = false;
    private volatile long serverClockOffsetMs = 0;

    private String host = "";
    private int port = 4545;
    private String pin = "";
    private String deviceName = "موبایل مدیر";
    private String bgClientId = "";

    private final Map<Integer, Long> scheduledAlarms = new HashMap<>();
    private final Set<String> alertedExpiredKeys = new HashSet<>();
    private final Runnable reconnectTask = () -> {
        if (!destroyed && !isConnected && !isConnecting && !host.isEmpty()) {
            connectWebSocket();
        }
    };
    private final Runnable pingTask = new Runnable() {
        @Override
        public void run() {
            if (destroyed) return;
            WebSocket ws;
            synchronized (socketLock) {
                ws = activeSocket;
            }
            if (ws != null && isConnected) {
                try {
                    JSONObject ping = new JSONObject();
                    ping.put("type", "sync:ping");
                    ping.put("clientSentAt", System.currentTimeMillis());
                    ws.send(ping.toString());
                } catch (Exception ignored) {}
                handler.postDelayed(this, 25000L);
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createSyncChannel();
        httpClient = new OkHttpClient.Builder()
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(0, TimeUnit.MILLISECONDS)
                .writeTimeout(15, TimeUnit.SECONDS)
                .pingInterval(30, TimeUnit.SECONDS)
                .retryOnConnectionFailure(true)
                .build();

        SharedPreferences sp = getSharedPreferences(BG_PREFS, Context.MODE_PRIVATE);
        bgClientId = safeStr(sp.getString(KEY_BG_CLIENT_ID, ""));
        if (bgClientId.isEmpty()) {
            bgClientId = "android-bg-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10);
            sp.edit().putString(KEY_BG_CLIENT_ID, bgClientId).apply();
        }

        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "wael:lan_bg_sync");
                wakeLock.setReferenceCounted(false);
                if (!wakeLock.isHeld()) wakeLock.acquire();
            }
        } catch (Exception ignored) {}

        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                int lockType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                        : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                wifiLock = wm.createWifiLock(lockType, "wael:lan_bg_wifi");
                wifiLock.setReferenceCounted(false);
                if (!wifiLock.isHeld()) wifiLock.acquire();
            }
        } catch (Exception ignored) {}

        registerWifiCallback();
    }

    private void registerWifiCallback() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return;
        try {
            connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (connectivityManager == null) return;
            NetworkRequest request = new NetworkRequest.Builder()
                    .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                    .addTransportType(NetworkCapabilities.TRANSPORT_ETHERNET)
                    .build();
            networkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    if (destroyed || host.isEmpty()) return;
                    handler.post(() -> {
                        if (destroyed || host.isEmpty()) return;
                        boolean staleConnecting = isConnecting && (System.currentTimeMillis() - connectStartedAtMs > 20000L);
                        if (!isConnected && (!isConnecting || staleConnecting)) {
                            retryAttempt = 0;
                            connectWebSocket();
                        }
                    });
                }
            };
            connectivityManager.registerNetworkCallback(request, networkCallback);
        } catch (Exception ignored) {}
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            destroyed = true;
            setRunningFlag(false);
            setConnectedFlag(false);
            handler.removeCallbacksAndMessages(null);
            closeActiveSocketSilently("Service stopped");
            cancelAllScheduledAlarms();
            stopSelf();
            return START_NOT_STICKY;
        }

        SharedPreferences sp = getSharedPreferences(BG_PREFS, Context.MODE_PRIVATE);
        String nextHost;
        int nextPort;
        String nextPin;
        String nextName;

        if (intent != null && intent.hasExtra(KEY_HOST)) {
            nextHost = safeStr(intent.getStringExtra(KEY_HOST));
            nextPort = intent.getIntExtra(KEY_PORT, 4545);
            nextPin = safeStr(intent.getStringExtra(KEY_PIN));
            nextName = safeStr(intent.getStringExtra(KEY_NAME));
            if (nextName.isEmpty()) nextName = "موبایل مدیر";
            sp.edit()
                    .putString(KEY_HOST, nextHost)
                    .putInt(KEY_PORT, nextPort)
                    .putString(KEY_PIN, nextPin)
                    .putString(KEY_NAME, nextName)
                    .putBoolean(KEY_RUNNING, true)
                    .apply();
        } else {
            if (!sp.getBoolean(KEY_RUNNING, false)) {
                stopSelf();
                return START_NOT_STICKY;
            }
            nextHost = safeStr(sp.getString(KEY_HOST, ""));
            nextPort = sp.getInt(KEY_PORT, 4545);
            nextPin = safeStr(sp.getString(KEY_PIN, ""));
            nextName = safeStr(sp.getString(KEY_NAME, "موبایل مدیر"));
        }

        boolean configChanged = !nextHost.equals(host)
                || nextPort != port
                || !nextPin.equals(pin)
                || !nextName.equals(deviceName);

        host = nextHost;
        port = nextPort;
        pin = nextPin;
        deviceName = nextName;

        String initialNotif = isConnected
                ? "متصل به سرور " + host + ":" + port + " (همگام‌سازی زنده)"
                : "در حال همگام‌سازی زنده با سرور...";
        startForegroundSafely(initialNotif);

        if (host.isEmpty()) {
            stopSelf();
            return START_NOT_STICKY;
        }

        destroyed = false;

        boolean hasLiveOrPendingSocket;
        synchronized (socketLock) {
            boolean staleConnecting = isConnecting && (System.currentTimeMillis() - connectStartedAtMs > 25000L);
            hasLiveOrPendingSocket = activeSocket != null && (isConnected || (isConnecting && !staleConnecting));
        }

        if (!configChanged && hasLiveOrPendingSocket) {
            return START_STICKY;
        }

        retryAttempt = 0;
        connectWebSocket();
        return START_STICKY;
    }

    private void startForegroundSafely(String statusText) {
        lastNotifText = statusText;
        Notification notification = buildServiceNotification(statusText);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(FOREGROUND_NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(FOREGROUND_NOTIF_ID, notification);
        }
    }

    private void updateServiceNotification(String statusText) {
        if (statusText.equals(lastNotifText)) return;
        lastNotifText = statusText;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(FOREGROUND_NOTIF_ID, buildServiceNotification(statusText));
            }
        } catch (Exception ignored) {}
    }

    private Notification buildServiceNotification(String text) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(this, FOREGROUND_NOTIF_ID, openIntent, piFlags);

        return new NotificationCompat.Builder(this, SYNC_CHANNEL_ID)
                .setSmallIcon(getApplicationInfo().icon)
                .setContentTitle("گیم‌نت موبایل")
                .setContentText(text)
                .setOngoing(true)
                .setSilent(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setContentIntent(contentIntent)
                .build();
    }

    private void createSyncChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(SYNC_CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(
                        SYNC_CHANNEL_ID,
                        "همگام‌سازی زنده پس‌زمینه",
                        NotificationManager.IMPORTANCE_LOW
                );
                ch.setDescription("اتصال مداوم به سرور گیم‌نت در حالت قفل صفحه");
                ch.setSound(null, null);
                ch.enableVibration(false);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
        }
    }

    private boolean isActiveSocket(WebSocket ws) {
        synchronized (socketLock) {
            return !destroyed && ws != null && ws == activeSocket;
        }
    }

    private void closeActiveSocketSilently(String reason) {
        WebSocket old;
        synchronized (socketLock) {
            old = activeSocket;
            activeSocket = null;
            isConnected = false;
            isConnecting = false;
        }
        if (old != null) {
            try {
                old.close(1000, reason);
            } catch (Exception ignored) {
                try {
                    old.cancel();
                } catch (Exception ignored2) {}
            }
        }
    }

    private void connectWebSocket() {
        if (destroyed || host.isEmpty()) return;
        handler.removeCallbacks(reconnectTask);
        handler.removeCallbacks(pingTask);

        // Detach old socket BEFORE closing so its async callbacks cannot trigger a reconnect loop
        closeActiveSocketSilently("Reconnect");

        try {
            String encId = URLEncoder.encode(bgClientId, StandardCharsets.UTF_8.name());
            String encName = URLEncoder.encode(deviceName + " (پس‌زمینه)", StandardCharsets.UTF_8.name());
            String encPin = URLEncoder.encode(pin, StandardCharsets.UTF_8.name());
            String url = "ws://" + host + ":" + port + "/ws/sync?clientId=" + encId + "&clientName=" + encName + "&pin=" + encPin;
            Request req = new Request.Builder().url(url).build();

            synchronized (socketLock) {
                if (destroyed) return;
                isConnecting = true;
                isConnected = false;
                connectStartedAtMs = System.currentTimeMillis();
                activeSocket = httpClient.newWebSocket(req, new WebSocketListener() {
                    @Override
                    public void onOpen(WebSocket ws, Response response) {
                        if (!isActiveSocket(ws)) {
                            try { ws.close(1000, "Stale"); } catch (Exception ignored) {}
                            return;
                        }
                        synchronized (socketLock) {
                            isConnecting = false;
                            isConnected = true;
                        }
                        retryAttempt = 0;
                        setConnectedFlag(true);
                        updateServiceNotification("متصل به سرور " + host + ":" + port + " (همگام‌سازی زنده)");
                        handler.removeCallbacks(reconnectTask);
                        handler.removeCallbacks(pingTask);
                        handler.postDelayed(pingTask, 20000L);
                    }

                    @Override
                    public void onMessage(WebSocket ws, String text) {
                        if (!isActiveSocket(ws)) return;
                        handleServerMessage(text);
                    }

                    @Override
                    public void onClosing(WebSocket ws, int code, String reason) {
                        try { ws.close(1000, null); } catch (Exception ignored) {}
                    }

                    @Override
                    public void onClosed(WebSocket ws, int code, String reason) {
                        if (!isActiveSocket(ws)) return;
                        synchronized (socketLock) {
                            activeSocket = null;
                            isConnecting = false;
                            isConnected = false;
                        }
                        setConnectedFlag(false);
                        handler.removeCallbacks(pingTask);
                        if (!destroyed) {
                            updateServiceNotification(code == 4001
                                    ? "خطای پین اتصال — تنظیمات شبکه را بررسی کنید"
                                    : "قطع موقت — تلاش مجدد برای اتصال...");
                            scheduleReconnect(code == 4001 ? 30000L : nextBackoffMs());
                        }
                    }

                    @Override
                    public void onFailure(WebSocket ws, Throwable t, Response response) {
                        if (!isActiveSocket(ws)) return;
                        int httpCode = response != null ? response.code() : 0;
                        synchronized (socketLock) {
                            activeSocket = null;
                            isConnecting = false;
                            isConnected = false;
                        }
                        setConnectedFlag(false);
                        handler.removeCallbacks(pingTask);
                        if (!destroyed) {
                            if (httpCode == 401) {
                                updateServiceNotification("پین اشتباه است — تنظیمات شبکه را بررسی کنید");
                                scheduleReconnect(30000L);
                            } else {
                                updateServiceNotification("در انتظار پاسخ سرور " + host + ":" + port + "...");
                                scheduleReconnect(nextBackoffMs());
                            }
                        }
                    }
                });
            }
        } catch (Exception e) {
            synchronized (socketLock) {
                activeSocket = null;
                isConnecting = false;
                isConnected = false;
            }
            setConnectedFlag(false);
            scheduleReconnect(nextBackoffMs());
        }
    }

    private long nextBackoffMs() {
        int idx = Math.min(retryAttempt, BACKOFF_MS.length - 1);
        retryAttempt++;
        return BACKOFF_MS[idx];
    }

    private void scheduleReconnect(long delayMs) {
        if (destroyed) return;
        handler.removeCallbacks(reconnectTask);
        handler.postDelayed(reconnectTask, delayMs);
    }

    private void handleServerMessage(String text) {
        try {
            JSONObject msg = new JSONObject(text);
            String type = msg.optString("type", "");
            long serverTime = msg.optLong("serverTime", 0);
            if (serverTime > 0) {
                long clientSentAt = msg.optLong("clientSentAt", 0);
                if ("sync:pong".equals(type) && clientSentAt > 0) {
                    long rtt = Math.max(0, System.currentTimeMillis() - clientSentAt);
                    serverClockOffsetMs = (serverTime + rtt / 2) - System.currentTimeMillis();
                } else {
                    serverClockOffsetMs = serverTime - System.currentTimeMillis();
                }
            }

            if (("sync:init".equals(type) || "sync:state".equals(type)) && msg.has("state")) {
                JSONObject state = msg.getJSONObject("state");
                SharedPreferences sp = getSharedPreferences(BG_PREFS, Context.MODE_PRIVATE);
                sp.edit()
                        .putString(KEY_LAST_SNAPSHOT, state.toString())
                        .putLong(KEY_LAST_SYNC_AT, System.currentTimeMillis())
                        .apply();
                if (state.has("stations")) {
                    rescheduleAlarmsFromStations(state.getJSONArray("stations"), "sync:init".equals(type));
                }
            }
        } catch (Exception ignored) {}
    }

    private void rescheduleAlarmsFromStations(JSONArray stations, boolean isInit) {
        SharedPreferences alertPrefs = getSharedPreferences(AlertSoundPlugin.PREFS_NAME, Context.MODE_PRIVATE);
        boolean alertsEnabled = alertPrefs.getBoolean(AlertSoundPlugin.KEY_ALERTS_ENABLED, true);
        if (!alertsEnabled) {
            cancelAllScheduledAlarms();
            return;
        }

        long nowServer = System.currentTimeMillis() + serverClockOffsetMs;
        Set<Integer> keepIds = new HashSet<>();
        Set<String> currentExpiredKeys = new HashSet<>();

        for (int i = 0; i < stations.length(); i++) {
            try {
                JSONObject st = stations.getJSONObject(i);
                String status = st.optString("status", "free");
                String mode = st.optString("mode", "incremental");
                long startTime = st.optLong("startTime", 0);
                if (!"busy".equals(status) || !"prepaid".equals(mode) || startTime <= 0) {
                    continue;
                }

                String stationId = st.optString("id", "");
                String stationName = st.optString("name", "ایستگاه");
                String customerName = st.optString("customerName", "");
                int pads = Math.max(1, st.optInt("controllersCount", 1));
                double hourlyRate = getHourlyRate(st, pads);
                double prepaidAmount = st.optDouble("prepaidAmount", 0);
                double targetMinutes = st.optDouble("targetMinutes", 0);
                double initialAmount = prepaidAmount > 0
                        ? prepaidAmount
                        : (targetMinutes > 0 ? Math.round((targetMinutes / 60.0) * hourlyRate) : 0);

                double activeElapsedSec = Math.max(0, (nowServer - startTime) / 1000.0);
                double totalStationCost = computeStationCost(st, activeElapsedSec, hourlyRate, pads);

                int notifId = stationIdToNotifId(stationId);
                String expiredKey = stationId + ":" + startTime + ":" + (long) initialAmount;

                if (initialAmount > 0) {
                    double remainingBalance = Math.max(0, initialAmount - totalStationCost);
                    long remainingSec = hourlyRate > 0 ? (long) Math.floor((remainingBalance / hourlyRate) * 3600.0) : 0;

                    if (totalStationCost >= initialAmount || remainingSec <= 1) {
                        currentExpiredKeys.add(expiredKey);
                        if (!isInit && !alertedExpiredKeys.contains(expiredKey)) {
                            alertedExpiredKeys.add(expiredKey);
                            fireImmediateAlarm(notifId, stationName, customerName);
                        }
                        cancelAlarm(notifId);
                    } else {
                        keepIds.add(notifId);
                        long triggerAtWallMs = System.currentTimeMillis() + remainingSec * 1000L;
                        Long prevTrigger = scheduledAlarms.get(notifId);
                        if (prevTrigger == null || Math.abs(prevTrigger - triggerAtWallMs) > 4000L) {
                            scheduleExactAlarm(notifId, triggerAtWallMs, stationName, customerName);
                            scheduledAlarms.put(notifId, triggerAtWallMs);
                        }
                    }
                } else if (targetMinutes > 0) {
                    long targetSec = (long) (targetMinutes * 60.0);
                    long remainingSec = Math.max(0, targetSec - (long) activeElapsedSec);
                    if (remainingSec <= 1) {
                        currentExpiredKeys.add(expiredKey);
                        if (!isInit && !alertedExpiredKeys.contains(expiredKey)) {
                            alertedExpiredKeys.add(expiredKey);
                            fireImmediateAlarm(notifId, stationName, customerName);
                        }
                        cancelAlarm(notifId);
                    } else {
                        keepIds.add(notifId);
                        long triggerAtWallMs = System.currentTimeMillis() + remainingSec * 1000L;
                        Long prevTrigger = scheduledAlarms.get(notifId);
                        if (prevTrigger == null || Math.abs(prevTrigger - triggerAtWallMs) > 4000L) {
                            scheduleExactAlarm(notifId, triggerAtWallMs, stationName, customerName);
                            scheduledAlarms.put(notifId, triggerAtWallMs);
                        }
                    }
                }
            } catch (Exception ignored) {}
        }

        // Cancel alarms for stations that were paused, transferred, or checked out
        Set<Integer> toRemove = new HashSet<>();
        for (Integer existingId : scheduledAlarms.keySet()) {
            if (!keepIds.contains(existingId)) {
                cancelAlarm(existingId);
                toRemove.add(existingId);
            }
        }
        for (Integer id : toRemove) {
            scheduledAlarms.remove(id);
        }

        alertedExpiredKeys.retainAll(currentExpiredKeys);
    }

    private double getHourlyRate(JSONObject st, int pads) {
        String cat = st.optString("category", "console");
        double r1 = st.optDouble("rate1", 0);
        double flat = st.optDouble("rate", 0);
        if ("console".equals(cat) || "ps5".equals(cat)) {
            if (pads == 1) return r1 > 0 ? r1 : (flat > 0 ? flat : 90000);
            if (pads == 2) return st.optDouble("rate2", r1 > 0 ? r1 * 1.3 : 120000);
            if (pads == 3) return st.optDouble("rate3", r1 > 0 ? r1 * 1.6 : 150000);
            if (pads == 4) return st.optDouble("rate4", r1 > 0 ? r1 * 1.9 : 180000);
            return r1 > 0 ? r1 : 90000;
        }
        return flat > 0 ? flat : (r1 > 0 ? r1 : 120000);
    }

    private double computeStationCost(JSONObject st, double activeElapsedSec, double fallbackRate, int fallbackPads) {
        JSONArray rounds = st.optJSONArray("gamepadRounds");
        if (rounds == null || rounds.length() == 0) {
            return Math.round((activeElapsedSec / 3600.0) * fallbackRate);
        }
        double accumulated = 0;
        double total = 0;
        for (int i = 0; i < rounds.length(); i++) {
            JSONObject r = rounds.optJSONObject(i);
            if (r == null) continue;
            boolean isLast = (i == rounds.length() - 1);
            long rStart = r.optLong("startTime", 0);
            long rEnd = r.optLong("endTime", 0);
            double roundSec = 0;
            if (rEnd > 0) {
                roundSec = Math.max(0, (rEnd - rStart) / 1000.0);
            } else if (isLast) {
                roundSec = Math.max(0, activeElapsedSec - accumulated);
            }
            accumulated += roundSec;
            int rPads = Math.max(1, r.optInt("pads", fallbackPads));
            double rRate = r.optDouble("hourlyRate", 0);
            if (rRate <= 0) rRate = getHourlyRate(st, rPads);
            total += Math.round((roundSec / 3600.0) * rRate);
        }
        return total;
    }

    private int stationIdToNotifId(String stationId) {
        int hash = 0;
        for (int i = 0; i < stationId.length(); i++) {
            hash = (hash * 31 + stationId.charAt(i));
        }
        int positive = (hash & 0x7fffffff) % 900000;
        return 10000 + positive;
    }

    private void scheduleExactAlarm(int notifId, long triggerAtMs, String stationName, String customerName) {
        try {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            PendingIntent pi = buildAlarmPendingIntent(notifId, stationName, customerName);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (Exception ignored) {}
    }

    private void fireImmediateAlarm(int notifId, String stationName, String customerName) {
        Intent i = new Intent(this, ExpiryAlarmReceiver.class);
        i.putExtra("notifId", notifId);
        i.putExtra("title", "پایان زمان " + stationName);
        String cPart = (customerName != null && !customerName.trim().isEmpty()) ? " (" + customerName.trim() + ")" : "";
        i.putExtra("body", "زمان پیش‌پرداخت" + cPart + " به پایان رسید.");
        sendBroadcast(i);
    }

    private void cancelAlarm(int notifId) {
        try {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            PendingIntent pi = buildAlarmPendingIntent(notifId, "", "");
            am.cancel(pi);
        } catch (Exception ignored) {}
    }

    private void cancelAllScheduledAlarms() {
        for (Integer id : new HashSet<>(scheduledAlarms.keySet())) {
            cancelAlarm(id);
        }
        scheduledAlarms.clear();
    }

    private PendingIntent buildAlarmPendingIntent(int notifId, String stationName, String customerName) {
        Intent i = new Intent(this, ExpiryAlarmReceiver.class);
        i.putExtra("notifId", notifId);
        i.putExtra("title", "پایان زمان " + stationName);
        String cPart = (customerName != null && !customerName.trim().isEmpty()) ? " (" + customerName.trim() + ")" : "";
        i.putExtra("body", "زمان پیش‌پرداخت" + cPart + " به پایان رسید.");
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(this, notifId, i, flags);
    }

    private void setRunningFlag(boolean running) {
        getSharedPreferences(BG_PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_RUNNING, running).apply();
    }

    private void setConnectedFlag(boolean connected) {
        getSharedPreferences(BG_PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_CONNECTED, connected).apply();
    }

    private static String safeStr(String s) {
        return s == null ? "" : s.trim();
    }

    @Override
    public void onDestroy() {
        destroyed = true;
        handler.removeCallbacksAndMessages(null);
        setConnectedFlag(false);
        if (connectivityManager != null && networkCallback != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            } catch (Exception ignored) {}
            networkCallback = null;
        }
        closeActiveSocketSilently("Service stopped");
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {}
        }
        if (wifiLock != null && wifiLock.isHeld()) {
            try {
                wifiLock.release();
            } catch (Exception ignored) {}
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
`;

fs.writeFileSync(path.join(javaPkgDir, 'LanSyncService.java'), lanSyncServiceJava, 'utf8');

const alertPluginJava = `package com.wael.gamenet.mobile;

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
`;

fs.writeFileSync(path.join(javaPkgDir, 'AlertSoundPlugin.java'), alertPluginJava, 'utf8');

const mainActivityJava = `package com.wael.gamenet.mobile;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AlertSoundPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;

fs.writeFileSync(path.join(javaPkgDir, 'MainActivity.java'), mainActivityJava, 'utf8');
console.log('Generated ExpiryAlarmReceiver.java, LanSyncService.java, AlertSoundPlugin.java, and MainActivity.java.');
