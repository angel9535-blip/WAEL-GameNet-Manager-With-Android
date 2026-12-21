/**
 * Formatting utilities for GameNet cashier & station manager
 */

export function toPersianDigits(n: number | string): string {
  const persianDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(n).replace(/\d/g, (x) => persianDigits[parseInt(x, 10)]);
}

export function formatCurrency(amount: number, lang: 'fa' | 'en' = 'fa'): string {
  if (isNaN(amount) || amount === null || amount === undefined) {
    amount = 0;
  }
  const formatted = Math.round(amount).toLocaleString('en-US');
  if (lang === 'fa') {
    return `${toPersianDigits(formatted)} تومان`;
  }
  return `${formatted} Tomans`;
}

export function formatDuration(totalSeconds: number, lang: 'fa' | 'en' = 'fa'): string {
  if (!totalSeconds || totalSeconds < 0) totalSeconds = 0;
  totalSeconds = Math.floor(totalSeconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  const formatted = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;

  return lang === 'fa' ? toPersianDigits(formatted) : formatted;
}

export function formatMinutesToText(totalMinutes: number, lang: 'fa' | 'en' = 'fa'): string {
  const hours = Math.floor(totalMinutes / 60);
  const mins = Math.floor(totalMinutes % 60);
  if (lang === 'fa') {
    if (hours === 0) return `${toPersianDigits(mins)} دقیقه`;
    if (mins === 0) return `${toPersianDigits(hours)} ساعت`;
    return `${toPersianDigits(hours)} ساعت و ${toPersianDigits(mins)} دقیقه`;
  }
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatPersianTime(timestamp: number): string {
  if (!timestamp) return '--:--';
  const d = new Date(timestamp);
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function formatPersianDateTime(timestamp: number | string): string {
  const d = new Date(timestamp);
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  } catch {
    return d.toLocaleString('fa-IR');
  }
}
