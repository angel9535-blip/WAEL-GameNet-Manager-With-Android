/**
 * Desktop Web Notifications for GameNet Station Alerts.
 * Alerts cashier when time expires even if the browser tab is minimized or in background.
 */

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission === 'granted') {
    return true;
  }
  if (Notification.permission !== 'denied') {
    try {
      const res = await Notification.requestPermission();
      return res === 'granted';
    } catch {
      return false;
    }
  }
  return false;
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermissionStatus(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function flashPageTitle(message: string, durationMs = 10000) {
  if (typeof document === 'undefined') return;
  const originalTitle = document.title;
  let isAlert = true;
  const interval = window.setInterval(() => {
    document.title = isAlert ? `⚠️ ${message}` : originalTitle;
    isAlert = !isAlert;
  }, 1000);

  window.setTimeout(() => {
    clearInterval(interval);
    document.title = originalTitle;
  }, durationMs);
}

export function showStationExpiredNotification(stationName: string, customerName?: string) {
  // Always flash tab title so browser tab draws attention when minimized/in background
  flashPageTitle(stationName);

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return;
  }
  
  if (Notification.permission === 'granted') {
    try {
      const title = `⚠️ پایان زمان یا شارژ: ${stationName}`;
      const body = customerName && customerName !== 'مشتری آزاد'
        ? `اعتبار بازی بازیکن «${customerName}» در ${stationName} به پایان رسید.`
        : `زمان یا مبلغ شارژ اعتباری ایستگاه «${stationName}» تمام شد.`;

      const notification = new Notification(title, {
        body,
        tag: `station-expired-${stationName}`,
        requireInteraction: true,
      });

      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    } catch (err) {
      console.warn('Desktop notification error:', err);
    }
  }
}
