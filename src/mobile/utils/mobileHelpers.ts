import { SessionReceipt, StationCategory } from '../../types';
import { toPersianDigits } from '../../utils/formatters';

export const RETENTION_DAYS = 10;

export function parseLooseDigits(raw: string): number {
  const normalized = String(raw || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[^\d]/g, '');
  if (!normalized) return 0;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

export function getDayKey(dateLike: number | string | Date): string {
  const d = new Date(dateLike);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getReceiptTimestamp(r: SessionReceipt): number {
  if (typeof r.endTime === 'number' && r.endTime > 0) return r.endTime;
  const parsed = new Date(r.date).getTime();
  return Number.isFinite(parsed) && parsed > 0 ? parsed : Date.now();
}

export function getReceiptDayKey(r: SessionReceipt): string {
  return getDayKey(getReceiptTimestamp(r));
}

export function getLastNDaysKeys(days: number = RETENTION_DAYS, nowMs: number = Date.now()): string[] {
  const keys: string[] = [];
  const base = new Date(nowMs);
  base.setHours(12, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(base.getTime() - i * 86400000);
    keys.push(getDayKey(d));
  }
  return keys;
}

export function formatShortPersianDay(dayKey: string, lang: 'fa' | 'en' = 'fa'): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  try {
    if (lang === 'fa') {
      return new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(dateObj);
    }
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(dateObj);
  } catch {
    return lang === 'fa' ? toPersianDigits(dayKey.slice(5)) : dayKey.slice(5);
  }
}

export function pruneReceiptsOlderThan(
  receipts: SessionReceipt[],
  days: number = RETENTION_DAYS,
  nowMs: number = Date.now()
): SessionReceipt[] {
  const validKeys = new Set(getLastNDaysKeys(days, nowMs));
  return receipts.filter((r) => validKeys.has(getReceiptDayKey(r)));
}

export function getCategoryLabel(category: StationCategory | 'buffet', lang: 'fa' | 'en' = 'fa'): string {
  if (lang === 'fa') {
    switch (category) {
      case 'console':
      case 'ps5':
        return 'کنسول بازی';
      case 'billiards':
        return 'بیلیارد';
      case 'vr':
        return 'واقعیت مجازی';
      case 'pc':
        return 'سیستم PC';
      case 'buffet':
        return 'بوفه';
      default:
        return 'سایر';
    }
  }
  switch (category) {
    case 'console':
    case 'ps5':
      return 'Consoles';
    case 'billiards':
      return 'Billiards';
    case 'vr':
      return 'VR';
    case 'pc':
      return 'PC';
    case 'buffet':
      return 'Buffet';
    default:
      return 'Other';
  }
}

export function createReceiptNumber(): string {
  const ts = Date.now().toString().slice(-5);
  const rnd = Math.floor(10 + Math.random() * 89);
  return `M-${ts}${rnd}`;
}

export function formatAmountCompact(amount: number, lang: 'fa' | 'en' = 'fa'): string {
  const abs = Math.abs(amount);
  let value = String(Math.round(amount));
  if (abs >= 1_000_000) {
    value = `${(amount / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  } else if (abs >= 1_000) {
    value = `${Math.round(amount / 1_000)}K`;
  }
  return lang === 'fa' ? toPersianDigits(value) : value;
}
