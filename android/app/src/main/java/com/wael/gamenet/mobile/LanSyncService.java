package com.wael.gamenet.mobile;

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
