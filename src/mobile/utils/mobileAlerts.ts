import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Haptics } from '@capacitor/haptics';
import { Station } from '../../types';
import { calculateCurrentStationBill } from '../../utils/billing';

interface AlertSoundPluginInterface {
  pickSound(options: { currentUri?: string; sound: boolean; vibrate: boolean }): Promise<{
    cancelled: boolean;
    uri?: string;
    title?: string;
    channelId?: string;
  }>;
  ensureAlertChannel(options: { soundUri?: string; enabled?: boolean; sound: boolean; vibrate: boolean }): Promise<{
    channelId: string;
    soundUri: string;
    soundTitle: string;
  }>;
  playSound(options: { soundUri?: string }): Promise<void>;
  stopSound(): Promise<void>;
  vibrate3s(): Promise<void>;
  startBackgroundSync(options: { host: string; port: number; pin: string; deviceName: string }): Promise<void>;
  stopBackgroundSync(): Promise<void>;
  getLastBackgroundSnapshot(): Promise<{ snapshot: string; lastSyncAt: number; connected: boolean }>;
  requestIgnoreBatteryOptimizations(): Promise<{ alreadyIgnoring: boolean }>;
  isIgnoringBatteryOptimizations(): Promise<{ ignoring: boolean }>;
}

const AlertSound = registerPlugin<AlertSoundPluginInterface>('AlertSound');

export interface MobileAlertPreferences {
  enabled: boolean;
  sound: boolean;
  vibrate: boolean;
  soundUri?: string;
  soundTitle?: string;
}

export type AlertPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const FALLBACK_CHANNEL_ID = 'gamenet_expiry_alerts_3s_v1';
const TEST_NOTIFICATION_ID = 999901;
// Exact 3-second vibration pattern: 900 + 150 + 900 + 150 + 900 = 3000ms
const VIBRATION_PATTERN_3S = [900, 150, 900, 150, 900];

const scheduledMap = new Map<number, { atMs: number; channelId: string }>();
let activeChannelId = FALLBACK_CHANNEL_ID;
let audioCtx: AudioContext | null = null;

export function isNativeAndroidOrIOS(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function stationIdToNotifId(stationId: string): number {
  let hash = 0;
  for (let i = 0; i < stationId.length; i++) {
    hash = (hash * 31 + stationId.charCodeAt(i)) | 0;
  }
  const positive = Math.abs(hash) % 900000;
  return 10000 + positive;
}

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function playExpiryChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [
      { freq: 880, start: 0, dur: 0.16 },
      { freq: 1174.66, start: 0.2, dur: 0.16 },
      { freq: 880, start: 0.44, dur: 0.16 },
      { freq: 1318.51, start: 0.64, dur: 0.28 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.32, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
  } catch {
    // Audio playback blocked before user gesture
  }
}

export async function playSelectedAlertSound(prefs?: MobileAlertPreferences): Promise<void> {
  if (isNativeAndroidOrIOS() && Capacitor.getPlatform() === 'android') {
    try {
      await AlertSound.playSound({ soundUri: prefs?.soundUri || '' });
      return;
    } catch {
      // Fall back to Web Audio chime
    }
  }
  playExpiryChime();
}

export async function triggerAlertVibration(): Promise<void> {
  if (isNativeAndroidOrIOS() && Capacitor.getPlatform() === 'android') {
    try {
      await AlertSound.vibrate3s();
      return;
    } catch {
      // Fall back below
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(VIBRATION_PATTERN_3S);
    } catch {
      // Ignore WebView vibrate restrictions
    }
  }
  if (isNativeAndroidOrIOS()) {
    try {
      await Haptics.vibrate({ duration: 3000 });
    } catch {
      // Ignore if haptics plugin unavailable
    }
  }
}

export async function pickDeviceAlertSound(prefs: MobileAlertPreferences): Promise<{
  supported: boolean;
  cancelled: boolean;
  uri?: string;
  title?: string;
}> {
  if (!isNativeAndroidOrIOS() || Capacitor.getPlatform() !== 'android') {
    return { supported: false, cancelled: true };
  }
  try {
    const res = await AlertSound.pickSound({
      currentUri: prefs.soundUri || '',
      sound: prefs.sound,
      vibrate: prefs.vibrate,
    });
    if (res.cancelled) {
      return { supported: true, cancelled: true };
    }
    if (res.channelId) {
      activeChannelId = res.channelId;
      scheduledMap.clear();
    }
    return {
      supported: true,
      cancelled: false,
      uri: res.uri || '',
      title: res.title || 'صدای پیش‌فرض گوشی',
    };
  } catch {
    return { supported: false, cancelled: true };
  }
}

export async function ensureAlertChannel(prefs?: MobileAlertPreferences): Promise<string> {
  if (!isNativeAndroidOrIOS()) return FALLBACK_CHANNEL_ID;

  if (Capacitor.getPlatform() === 'android') {
    try {
      const res = await AlertSound.ensureAlertChannel({
        soundUri: prefs?.soundUri || '',
        enabled: prefs?.enabled ?? true,
        sound: prefs?.sound ?? true,
        vibrate: prefs?.vibrate ?? true,
      });
      if (res.channelId) {
        if (res.channelId !== activeChannelId) {
          scheduledMap.clear();
        }
        activeChannelId = res.channelId;
        return res.channelId;
      }
    } catch {
      // Fallback to Capacitor LocalNotifications channel below
    }
  }

  try {
    await LocalNotifications.createChannel({
      id: FALLBACK_CHANNEL_ID,
      name: 'هشدار پایان زمان ایستگاه‌ها',
      description: 'اعلان صوتی و ویبره ۳ ثانیه‌ای هنگام اتمام زمان پیش‌پرداخت',
      importance: 5,
      visibility: 1,
      sound: 'default',
      vibration: true,
      lights: true,
      lightColor: '#f43f5e',
    });
    activeChannelId = FALLBACK_CHANNEL_ID;
  } catch {
    // Ignore channel creation failures on older platforms
  }
  return activeChannelId;
}

export async function checkAlertPermission(): Promise<AlertPermissionState> {
  if (isNativeAndroidOrIOS()) {
    try {
      const res = await LocalNotifications.checkPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    return Notification.permission === 'default' ? 'prompt' : Notification.permission;
  }
  return 'unsupported';
}

export async function requestAlertPermission(prefs?: MobileAlertPreferences): Promise<AlertPermissionState> {
  if (isNativeAndroidOrIOS()) {
    try {
      await ensureAlertChannel(prefs);
      const res = await LocalNotifications.requestPermissions();
      if (res.display === 'granted') return 'granted';
      if (res.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'unsupported';
    }
  }
  if (typeof window !== 'undefined' && 'Notification' in window) {
    try {
      const p = await Notification.requestPermission();
      return p === 'default' ? 'prompt' : p;
    } catch {
      return 'denied';
    }
  }
  return 'unsupported';
}

export async function showInstantNotification(title: string, body: string, prefs: MobileAlertPreferences): Promise<void> {
  if (!prefs.enabled) return;

  if (prefs.sound) {
    await playSelectedAlertSound(prefs);
  }
  if (prefs.vibrate) {
    await triggerAlertVibration();
  }

  if (isNativeAndroidOrIOS()) {
    try {
      const channelId = await ensureAlertChannel(prefs);
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: TEST_NOTIFICATION_ID,
              title,
              body,
              channelId,
              schedule: { at: new Date(Date.now() + 250), allowWhileIdle: true },
              autoCancel: true,
            },
          ],
        });
      }
    } catch {
      // Ignore native scheduling error
    }
    return;
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: './pwa-192x192.png',
        badge: './pwa-192x192.png',
      });
    } catch {
      // Ignore browser notification failure
    }
  }
}

export async function scheduleTestLockScreenAlert(prefs: MobileAlertPreferences, lang: 'fa' | 'en'): Promise<void> {
  if (prefs.sound) await playSelectedAlertSound(prefs);
  if (prefs.vibrate) await triggerAlertVibration();

  const title = lang === 'fa' ? 'تست هشدار گیم‌نت موبایل' : 'GameNet Mobile Alert Test';
  const body =
    lang === 'fa'
      ? `صدای انتخابی و ویبره ۳ ثانیه‌ای فعال هستند.`
      : 'Selected sound and 3-second vibration are active.';

  if (isNativeAndroidOrIOS()) {
    const perm = await requestAlertPermission(prefs);
    if (perm === 'granted') {
      const channelId = await ensureAlertChannel(prefs);
      await LocalNotifications.cancel({ notifications: [{ id: TEST_NOTIFICATION_ID }] }).catch(() => {});
      await LocalNotifications.schedule({
        notifications: [
          {
            id: TEST_NOTIFICATION_ID,
            title,
            body,
            channelId,
            schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true },
            autoCancel: true,
          },
        ],
      });
    }
  } else if (typeof window !== 'undefined' && 'Notification' in window) {
    const perm = await requestAlertPermission(prefs);
    if (perm === 'granted') {
      new Notification(title, { body, icon: './pwa-192x192.png' });
    }
  }
}

/**
 * Syncs exact Android AlarmManager local notifications (allowWhileIdle: true)
 * using the user's chosen notification channel (custom phone sound + 3s vibration).
 */
export async function syncPrepaidExpiryNotifications(
  stations: Station[],
  now: number,
  prefs: MobileAlertPreferences,
  lang: 'fa' | 'en'
): Promise<void> {
  if (!isNativeAndroidOrIOS()) return;

  try {
    if (!prefs.enabled) {
      if (scheduledMap.size > 0) {
        const ids = Array.from(scheduledMap.keys()).map((id) => ({ id }));
        scheduledMap.clear();
        await LocalNotifications.cancel({ notifications: ids }).catch(() => {});
      }
      return;
    }

    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;

    const channelId = await ensureAlertChannel(prefs);

    const desired = new Map<number, { atMs: number; station: Station }>();

    for (const station of stations) {
      if (station.status !== 'busy' || station.mode !== 'prepaid') continue;
      const bill = calculateCurrentStationBill(station, now);
      if (bill.isExpired || bill.remainingSeconds <= 1) continue;
      const id = stationIdToNotifId(station.id);
      const atMs = now + bill.remainingSeconds * 1000;
      desired.set(id, { atMs, station });
    }

    const toCancel: Array<{ id: number }> = [];
    for (const [id] of scheduledMap.entries()) {
      if (!desired.has(id)) {
        toCancel.push({ id });
        scheduledMap.delete(id);
      }
    }
    if (toCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: toCancel }).catch(() => {});
    }

    const toSchedule: Array<{
      id: number;
      title: string;
      body: string;
      channelId: string;
      schedule: { at: Date; allowWhileIdle: true };
      autoCancel: boolean;
    }> = [];

    for (const [id, info] of desired.entries()) {
      const prev = scheduledMap.get(id);
      if (prev && prev.channelId === channelId && Math.abs(prev.atMs - info.atMs) < 4000) {
        continue;
      }
      const customerPart = info.station.customerName ? ` (${info.station.customerName})` : '';
      toSchedule.push({
        id,
        title:
          lang === 'fa'
            ? `پایان زمان ${info.station.name}`
            : `${info.station.name} time expired`,
        body:
          lang === 'fa'
            ? `زمان پیش‌پرداخت${customerPart} به پایان رسید.`
            : `Prepaid time${customerPart} has finished.`,
        channelId,
        schedule: { at: new Date(info.atMs), allowWhileIdle: true },
        autoCancel: true,
      });
      scheduledMap.set(id, { atMs: info.atMs, channelId });
    }

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: toSchedule });
    }
  } catch {
    // Ignore native scheduling failures gracefully
  }
}

export async function startNativeBackgroundSync(params: {
  host: string;
  port: number;
  pin: string;
  deviceName: string;
}): Promise<void> {
  if (!isNativeAndroidOrIOS() || Capacitor.getPlatform() !== 'android') return;
  try {
    await AlertSound.startBackgroundSync(params);
  } catch {
    // Ignore on unsupported runtime
  }
}

export async function stopNativeBackgroundSync(): Promise<void> {
  if (!isNativeAndroidOrIOS() || Capacitor.getPlatform() !== 'android') return;
  try {
    await AlertSound.stopBackgroundSync();
  } catch {
    // Ignore
  }
}

export async function getLastBackgroundSnapshot(): Promise<{
  snapshot: Record<string, unknown> | null;
  lastSyncAt: number;
  connected: boolean;
}> {
  if (!isNativeAndroidOrIOS() || Capacitor.getPlatform() !== 'android') {
    return { snapshot: null, lastSyncAt: 0, connected: false };
  }
  try {
    const res = await AlertSound.getLastBackgroundSnapshot();
    const parsed = res.snapshot ? (JSON.parse(res.snapshot) as Record<string, unknown>) : null;
    return {
      snapshot: parsed,
      lastSyncAt: res.lastSyncAt || 0,
      connected: Boolean(res.connected),
    };
  } catch {
    return { snapshot: null, lastSyncAt: 0, connected: false };
  }
}

export async function checkBatteryOptimizationExempt(): Promise<boolean> {
  if (!isNativeAndroidOrIOS() || Capacitor.getPlatform() !== 'android') return true;
  try {
    const res = await AlertSound.isIgnoringBatteryOptimizations();
    return Boolean(res.ignoring);
  } catch {
    return true;
  }
}

export async function requestBatteryOptimizationExemption(): Promise<boolean> {
  if (!isNativeAndroidOrIOS() || Capacitor.getPlatform() !== 'android') return true;
  try {
    const res = await AlertSound.requestIgnoreBatteryOptimizations();
    return Boolean(res.alreadyIgnoring);
  } catch {
    return false;
  }
}

