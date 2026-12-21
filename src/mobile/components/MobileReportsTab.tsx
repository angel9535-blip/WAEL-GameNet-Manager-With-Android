import React, { useMemo, useState } from 'react';
import { Trash2, BarChart3, Receipt as ReceiptIcon, Calendar, Trophy } from 'lucide-react';
import { SessionReceipt } from '../../types';
import { formatCurrency, formatDuration, toPersianDigits } from '../../utils/formatters';
import {
  formatAmountCompact,
  formatShortPersianDay,
  getCategoryLabel,
  getLastNDaysKeys,
  getReceiptDayKey,
  RETENTION_DAYS,
} from '../utils/mobileHelpers';
import { BottomSheet } from './BottomSheet';

interface MobileReportsTabProps {
  receipts: SessionReceipt[];
  lang: 'fa' | 'en';
  now: number;
  onDeleteReceipt: (receiptId: string) => void;
  onDeleteDay: (dayKey: string) => void;
}

type RevenueBucket = 'console' | 'billiards' | 'vr' | 'pc' | 'buffet';

const BUCKET_META: Record<RevenueBucket, { barClass: string; textClass: string }> = {
  console: { barClass: 'bg-indigo-500', textClass: 'text-indigo-600 dark:text-indigo-400' },
  billiards: { barClass: 'bg-emerald-500', textClass: 'text-emerald-600 dark:text-emerald-400' },
  vr: { barClass: 'bg-fuchsia-500', textClass: 'text-fuchsia-600 dark:text-fuchsia-400' },
  pc: { barClass: 'bg-cyan-500', textClass: 'text-cyan-600 dark:text-cyan-400' },
  buffet: { barClass: 'bg-amber-500', textClass: 'text-amber-600 dark:text-amber-400' },
};

export const MobileReportsTab: React.FC<MobileReportsTabProps> = ({
  receipts,
  lang,
  now,
  onDeleteReceipt,
  onDeleteDay,
}) => {
  const [subTab, setSubTab] = useState<'stats' | 'receipts'>('stats');
  const [selectedBucket, setSelectedBucket] = useState<RevenueBucket>('console');
  const [confirmDeleteDay, setConfirmDeleteDay] = useState<string | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<SessionReceipt | null>(null);

  const dayKeys = useMemo(() => getLastNDaysKeys(RETENTION_DAYS, now), [now]);
  const todayKey = dayKeys[dayKeys.length - 1];

  const stats = useMemo(() => {
    const byDayBucket: Record<string, Record<RevenueBucket, number>> = {};
    for (const k of dayKeys) {
      byDayBucket[k] = { console: 0, billiards: 0, vr: 0, pc: 0, buffet: 0 };
    }
    const bucketTotals: Record<RevenueBucket, number> = {
      console: 0,
      billiards: 0,
      vr: 0,
      pc: 0,
      buffet: 0,
    };

    let todayTotal = 0;
    let total10Days = 0;

    for (const r of receipts) {
      const k = getReceiptDayKey(r);
      if (!byDayBucket[k]) continue;

      const stationNet = Math.max(0, r.stationCost - (r.discount > 0 && r.buffetCost === 0 ? r.discount : 0));
      const buffetNet = r.buffetCost || 0;
      const receiptFinal = r.finalAmount || 0;

      total10Days += receiptFinal;
      if (k === todayKey) todayTotal += receiptFinal;

      const catKey: RevenueBucket =
        r.category === 'billiards'
          ? 'billiards'
          : r.category === 'vr'
            ? 'vr'
            : r.category === 'pc'
              ? 'pc'
              : 'console';

      if (r.stationCost > 0) {
        const portion = Math.max(0, Math.min(receiptFinal, stationNet));
        byDayBucket[k][catKey] += portion;
        bucketTotals[catKey] += portion;
      }
      if (buffetNet > 0) {
        const rem = Math.max(0, receiptFinal - (r.stationCost > 0 ? Math.min(receiptFinal, stationNet) : 0));
        byDayBucket[k].buffet += rem;
        bucketTotals.buffet += rem;
      }
      if (r.stationCost <= 0 && buffetNet <= 0 && receiptFinal > 0) {
        byDayBucket[k][catKey] += receiptFinal;
        bucketTotals[catKey] += receiptFinal;
      }
    }

    return { byDayBucket, bucketTotals, todayTotal, total10Days };
  }, [receipts, dayKeys, todayKey]);

  const groupedReceipts = useMemo(() => {
    const map = new Map<string, SessionReceipt[]>();
    for (const r of receipts) {
      const k = getReceiptDayKey(r);
      const arr = map.get(k) || [];
      arr.push(r);
      map.set(k, arr);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([dayKey, items]) => ({
        dayKey,
        items: items.sort((a, b) => b.endTime - a.endTime),
        total: items.reduce((s, r) => s + r.finalAmount, 0),
      }));
  }, [receipts]);

  const selectedDayValues = dayKeys.map((k) => ({
    dayKey: k,
    amount: stats.byDayBucket[k]?.[selectedBucket] || 0,
  }));
  const maxVal = Math.max(1, ...selectedDayValues.map((d) => d.amount));

  const buckets: RevenueBucket[] = ['console', 'billiards', 'vr', 'pc', 'buffet'];

  return (
    <div className="space-y-4">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'fa' ? 'درآمد امروز' : 'Today'}
          </div>
          <div className="mt-1 text-base font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatCurrency(stats.todayTotal, lang)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] p-3.5">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'fa' ? 'جمع ۱۰ روز اخیر' : '10-Day Total'}
          </div>
          <div className="mt-1 text-base font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums">
            {formatCurrency(stats.total10Days, lang)}
          </div>
        </div>
      </div>

      {/* Sub-tab switch */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-200/70 dark:bg-slate-900 p-1">
        <button
          type="button"
          onClick={() => setSubTab('stats')}
          className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
            subTab === 'stats'
              ? 'bg-white dark:bg-[#0f1424] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>{lang === 'fa' ? 'نمودار ۱۰ روزه' : '10-Day Chart'}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('receipts')}
          className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors ${
            subTab === 'receipts'
              ? 'bg-white dark:bg-[#0f1424] text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <ReceiptIcon className="h-4 w-4" />
          <span>
            {lang === 'fa' ? `فاکتورها (${toPersianDigits(receipts.length)})` : `Invoices (${receipts.length})`}
          </span>
        </button>
      </div>

      {subTab === 'stats' ? (
        <div className="space-y-4">
          {/* Category selector */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {buckets.map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setSelectedBucket(b)}
                className={`min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-bold border transition-colors ${
                  selectedBucket === b
                    ? 'border-transparent bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1424] text-slate-600 dark:text-slate-300'
                }`}
              >
                {getCategoryLabel(b, lang)}
              </button>
            ))}
          </div>

          {/* 10-Day Bar Chart */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] p-4">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {getCategoryLabel(selectedBucket, lang)}
              </h3>
              <span className={`text-xs font-extrabold tabular-nums ${BUCKET_META[selectedBucket].textClass}`}>
                {formatCurrency(stats.bucketTotals[selectedBucket], lang)}
              </span>
            </div>

            <div className="flex h-44 items-end justify-between gap-1.5">
              {selectedDayValues.map((d) => {
                const pct = d.amount > 0 ? Math.max(6, Math.round((d.amount / maxVal) * 100)) : 2;
                return (
                  <div key={d.dayKey} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                      {d.amount > 0 ? formatAmountCompact(d.amount, lang) : ''}
                    </span>
                    <div
                      className={`w-full max-w-[26px] rounded-t-md transition-all duration-300 ${
                        d.amount > 0 ? BUCKET_META[selectedBucket].barClass : 'bg-slate-200 dark:bg-slate-800'
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                    <span className="text-[9px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatShortPersianDay(d.dayKey, lang)}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Compact Table per Station Type */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424]">
            <div className="border-b border-slate-200 dark:border-slate-800 px-4 py-3 text-xs font-bold text-slate-700 dark:text-slate-300">
              {lang === 'fa'
                ? `جدول تفکیکی ${getCategoryLabel(selectedBucket, lang)} (۱۰ روز)`
                : `${getCategoryLabel(selectedBucket, lang)} 10-Day Table`}
            </div>
            <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
              {[...selectedDayValues].reverse().map((row) => (
                <div key={row.dayKey} className="flex items-center justify-between px-4 py-2.5 text-xs">
                  <span className="text-slate-600 dark:text-slate-300">
                    {formatShortPersianDay(row.dayKey, lang)}
                    {row.dayKey === todayKey && (
                      <span className="ms-1.5 text-[10px] font-bold text-emerald-500">
                        {lang === 'fa' ? '(امروز)' : '(Today)'}
                      </span>
                    )}
                  </span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(row.amount, lang)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="text-xs text-slate-500 dark:text-slate-400 px-1">
            {lang === 'fa'
              ? 'فاکتورها حداکثر ۱۰ روز نگهداری می‌شوند. حذف فاکتور هیچ تغییری در حساب دفتری مشتریان ایجاد نمی‌کند.'
              : 'Invoices are retained for up to 10 days. Deleting invoices never alters customer ledger balances.'}
          </div>

          {groupedReceipts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 py-10 text-center text-sm text-slate-500">
              {lang === 'fa' ? 'هنوز فاکتوری ثبت نشده است.' : 'No invoices yet.'}
            </div>
          ) : (
            groupedReceipts.map((group) => (
              <section
                key={group.dayKey}
                className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424]"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{formatShortPersianDay(group.dayKey, lang)}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {formatCurrency(group.total, lang)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteDay(group.dayKey)}
                    className="flex h-9 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{lang === 'fa' ? 'حذف کل روز' : 'Delete Day'}</span>
                  </button>
                </div>

                <div className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {group.items.map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 px-3.5 py-3 text-xs">
                      <button
                        type="button"
                        onClick={() => r.matchDetails && setSelectedReceipt(r)}
                        className={`min-w-0 text-start ${r.matchDetails ? 'cursor-pointer' : 'cursor-default'}`}
                      >
                        <div className="truncate font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <span>{r.stationName}</span>
                          {r.matchDetails && (
                            <span className="inline-flex items-center gap-1 rounded bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-bold text-purple-700 dark:text-purple-300">
                              <Trophy className="h-3 w-3" />
                              {lang === 'fa' ? 'باخت‌حساب' : 'Match'}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {r.customerName} ·{' '}
                          {r.paymentMethod === 'debt'
                            ? lang === 'fa'
                              ? 'دفتری'
                              : 'Ledger'
                            : r.paymentMethod === 'cash'
                              ? lang === 'fa'
                                ? 'نقدی'
                                : 'Cash'
                              : lang === 'fa'
                                ? 'کارت‌خوان'
                                : 'Card'}
                        </div>
                        {r.matchDetails && (
                          <div className="mt-0.5 text-[10px] text-purple-600 dark:text-purple-400 truncate">
                            {r.matchSummary} · {lang === 'fa' ? `بازنده: ${r.matchDetails.loserName}` : `Loser: ${r.matchDetails.loserName}`}
                          </div>
                        )}
                      </button>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(r.finalAmount, lang)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteReceipt(r.id)}
                          aria-label="حذف فاکتور"
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {/* Confirm Delete Full Day Sheet */}
      <BottomSheet
        open={Boolean(confirmDeleteDay)}
        onClose={() => setConfirmDeleteDay(null)}
        title={lang === 'fa' ? 'حذف فاکتورهای یک روز کامل' : 'Delete Full Day Invoices'}
        subtitle={confirmDeleteDay ? formatShortPersianDay(confirmDeleteDay, lang) : ''}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteDay(null)}
              className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200"
            >
              {lang === 'fa' ? 'انصراف' : 'Cancel'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmDeleteDay) onDeleteDay(confirmDeleteDay);
                setConfirmDeleteDay(null);
              }}
              className="h-11 rounded-xl bg-rose-600 hover:bg-rose-500 text-sm font-bold text-white"
            >
              {lang === 'fa' ? 'حذف کامل' : 'Delete All'}
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {lang === 'fa'
            ? 'آیا مطمئن هستید که تمام فاکتورهای این روز حذف شوند؟ حساب دفتری مشتریان بدون تغییر باقی می‌ماند.'
            : 'Are you sure you want to delete all invoices for this day? Customer ledger balances will not be affected.'}
        </p>
      </BottomSheet>

      {/* Match Receipt Details Sheet */}
      <BottomSheet
        open={Boolean(selectedReceipt && selectedReceipt.matchDetails)}
        onClose={() => setSelectedReceipt(null)}
        title={lang === 'fa' ? 'جزئیات فاکتور باخت‌حساب' : 'Match Invoice Details'}
        subtitle={selectedReceipt ? `${selectedReceipt.stationName} · ${selectedReceipt.receiptNumber}` : ''}
      >
        {selectedReceipt?.matchDetails && (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-purple-500/40 bg-purple-500/10 p-3 space-y-1.5">
              <div className="font-bold text-purple-700 dark:text-purple-300">
                {selectedReceipt.matchDetails.player1} ({lang === 'fa' ? toPersianDigits(selectedReceipt.matchDetails.score1) : selectedReceipt.matchDetails.score1}) – ({lang === 'fa' ? toPersianDigits(selectedReceipt.matchDetails.score2) : selectedReceipt.matchDetails.score2}) {selectedReceipt.matchDetails.player2}
              </div>
              <div className="text-[11px] text-rose-600 dark:text-rose-400 font-bold">
                {lang === 'fa' ? `بازنده نهایی: ${selectedReceipt.matchDetails.loserName}` : `Main loser: ${selectedReceipt.matchDetails.loserName}`}
              </div>
              {selectedReceipt.note && (
                <div className="text-[11px] text-slate-600 dark:text-slate-300">{selectedReceipt.note}</div>
              )}
            </div>

            {selectedReceipt.matchDetails.rounds.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {selectedReceipt.matchDetails.rounds.map((round) => (
                  <div key={round.roundNumber} className="flex items-center justify-between px-3 py-2 text-[11px] tabular-nums">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">
                        {lang === 'fa' ? `راند ${toPersianDigits(round.roundNumber)}` : `Round ${round.roundNumber}`}
                      </span>
                      <span className="ms-2 text-rose-600 dark:text-rose-400 font-semibold">
                        {lang === 'fa' ? `بازنده: ${round.loserName}` : `Loser: ${round.loserName}`}
                      </span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {formatDuration(round.durationSec, lang)} · {formatCurrency(round.cost, lang)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-900 px-3 py-2.5 font-extrabold">
              <span>{lang === 'fa' ? 'مبلغ نهایی فاکتور:' : 'Total Amount:'}</span>
              <span className="text-indigo-600 dark:text-indigo-400 tabular-nums">
                {formatCurrency(selectedReceipt.finalAmount, lang)}
              </span>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
