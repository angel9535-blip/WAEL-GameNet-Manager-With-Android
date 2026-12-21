import React, { useMemo, useState } from 'react';
import {
  Gamepad2,
  Monitor,
  Glasses,
  CircleDot,
  Play,
  Pause,
  Coffee,
  Receipt,
  ArrowLeftRight,
  PlusCircle,
  Trophy,
  Search,
  Clock,
  X,
} from 'lucide-react';
import { Station, StationCategory } from '../../types';
import { calculateCurrentStationBill, getStationHourlyRate } from '../../utils/billing';
import { formatCurrency, formatDuration, toPersianDigits } from '../../utils/formatters';

interface MobileStationsTabProps {
  stations: Station[];
  now: number;
  lang: 'fa' | 'en';
  todayRevenue: number;
  onOpenStart: (station: Station) => void;
  onTogglePause: (station: Station) => void;
  onChangePads: (station: Station, pads: number) => void;
  onOpenBuffet: (station: Station) => void;
  onOpenExtend: (station: Station) => void;
  onOpenTransfer: (station: Station) => void;
  onOpenMatch: (station: Station) => void;
  onOpenCheckout: (station: Station) => void;
}

type CategoryFilter = 'all' | 'console' | 'billiards' | 'vr' | 'pc';
type StatusFilter = 'all' | 'active' | 'free' | 'expired';

function StationIcon({ category, className }: { category: StationCategory; className?: string }) {
  switch (category) {
    case 'billiards':
      return <CircleDot className={className} />;
    case 'vr':
      return <Glasses className={className} />;
    case 'pc':
      return <Monitor className={className} />;
    default:
      return <Gamepad2 className={className} />;
  }
}

export const MobileStationsTab: React.FC<MobileStationsTabProps> = ({
  stations,
  now,
  lang,
  todayRevenue,
  onOpenStart,
  onTogglePause,
  onChangePads,
  onOpenBuffet,
  onOpenExtend,
  onOpenTransfer,
  onOpenMatch,
  onOpenCheckout,
}) => {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');

  const enriched = useMemo(() => {
    return stations.map((station) => ({
      station,
      bill: calculateCurrentStationBill(station, now),
    }));
  }, [stations, now]);

  const counts = useMemo(() => {
    let active = 0;
    let free = 0;
    let expired = 0;
    let liveTotal = 0;
    for (const { station, bill } of enriched) {
      if (station.status === 'free') {
        free++;
      } else {
        active++;
        liveTotal += bill.grandTotal;
        if (bill.isExpired) expired++;
      }
    }
    return { active, free, expired, liveTotal };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter(({ station, bill }) => {
      if (category !== 'all') {
        if (category === 'console') {
          if (station.category !== 'console' && station.category !== 'ps5') return false;
        } else if (station.category !== category) {
          return false;
        }
      }
      if (statusFilter === 'free' && station.status !== 'free') return false;
      if (statusFilter === 'active' && station.status === 'free') return false;
      if (statusFilter === 'expired' && !(station.status !== 'free' && bill.isExpired)) return false;
      if (q) {
        const hay = `${station.name} ${station.customerName || ''} ${station.matchInfo?.player1 || ''} ${station.matchInfo?.player2 || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enriched, category, statusFilter, search]);

  const categoryOptions: Array<{ id: CategoryFilter; label: string }> =
    lang === 'fa'
      ? [
          { id: 'all', label: 'همه' },
          { id: 'console', label: 'کنسول' },
          { id: 'billiards', label: 'بیلیارد' },
          { id: 'vr', label: 'VR' },
          { id: 'pc', label: 'PC' },
        ]
      : [
          { id: 'all', label: 'All' },
          { id: 'console', label: 'Console' },
          { id: 'billiards', label: 'Billiards' },
          { id: 'vr', label: 'VR' },
          { id: 'pc', label: 'PC' },
        ];

  const statusOptions: Array<{ id: StatusFilter; label: string }> =
    lang === 'fa'
      ? [
          { id: 'all', label: `همه (${toPersianDigits(stations.length)})` },
          { id: 'active', label: `فعال (${toPersianDigits(counts.active)})` },
          { id: 'free', label: `آزاد (${toPersianDigits(counts.free)})` },
          ...(counts.expired > 0 ? [{ id: 'expired' as StatusFilter, label: `پایان وقت (${toPersianDigits(counts.expired)})` }] : []),
        ]
      : [
          { id: 'all', label: `All (${stations.length})` },
          { id: 'active', label: `Active (${counts.active})` },
          { id: 'free', label: `Free (${counts.free})` },
          ...(counts.expired > 0 ? [{ id: 'expired' as StatusFilter, label: `Expired (${counts.expired})` }] : []),
        ];

  return (
    <div className="space-y-4">
      {/* Compact Shift Summary Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'fa' ? 'درآمد امروز' : "Today's Revenue"}
          </div>
          <div className="mt-1 text-base font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
            {formatCurrency(todayRevenue, lang)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] px-3.5 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'fa' ? 'ایستگاه فعال · آزاد' : 'Active · Free'}
          </div>
          <div className="mt-1 flex items-baseline gap-1.5 text-base font-extrabold tabular-nums">
            <span className="text-indigo-600 dark:text-indigo-400">
              {lang === 'fa' ? toPersianDigits(counts.active) : counts.active}
            </span>
            <span className="text-slate-400 text-xs font-normal">/</span>
            <span className="text-emerald-600 dark:text-emerald-400">
              {lang === 'fa' ? toPersianDigits(counts.free) : counts.free}
            </span>
            {counts.expired > 0 && (
              <span className="ms-1 text-xs font-bold text-rose-500">
                · {lang === 'fa' ? `${toPersianDigits(counts.expired)} پایان` : `${counts.expired} exp`}
              </span>
            )}
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] px-3.5 py-3 flex sm:block items-center justify-between">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'fa' ? 'جمع کارکرد باز (لحظه‌ای)' : 'Open Sessions Total'}
          </div>
          <div className="sm:mt-1 text-base font-extrabold text-cyan-600 dark:text-cyan-400 tabular-nums">
            {formatCurrency(counts.liveTotal, lang)}
          </div>
        </div>
      </section>

      {/* Search & Filters */}
      <section className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'fa' ? 'جستجوی ایستگاه یا مشتری...' : 'Search station or customer...'}
            className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1424] ps-10 pe-10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="پاک کردن"
              className="absolute end-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Category horizontal scroll */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {categoryOptions.map((opt) => {
            const selected = category === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategory(opt.id)}
                className={`min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                  selected
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1424] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Status text filter line */}
        <div className="flex items-center gap-3 overflow-x-auto border-b border-slate-200/80 dark:border-slate-800/80 pb-2 text-xs">
          {statusOptions.map((opt) => {
            const active = statusFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`shrink-0 py-1 font-semibold transition-colors border-b-2 ${
                  active
                    ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Station Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-[#0f1424]/60 px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {lang === 'fa' ? 'ایستگاهی با این فیلتر پیدا نشد.' : 'No stations match this filter.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(({ station, bill }) => {
            const isFree = station.status === 'free';
            const isPaused = station.status === 'paused';
            const isExpired = !isFree && bill.isExpired;
            const isConsole = station.category === 'console' || station.category === 'ps5';
            const hourlyRate = getStationHourlyRate(station, station.controllersCount || 1);
            const buffetCount = (station.sessionBuffetOrders || []).reduce((s, o) => s + o.quantity, 0);

            const statusColor = isExpired
              ? 'text-rose-500'
              : isPaused
                ? 'text-amber-500'
                : isFree
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-indigo-600 dark:text-indigo-400';

            const statusLabel = isExpired
              ? lang === 'fa'
                ? 'پایان اعتبار'
                : 'Expired'
              : isPaused
                ? lang === 'fa'
                  ? 'متوقف'
                  : 'Paused'
                : isFree
                  ? lang === 'fa'
                    ? 'آزاد'
                    : 'Free'
                  : station.mode === 'prepaid'
                    ? lang === 'fa'
                      ? 'پیش‌پرداخت'
                      : 'Prepaid'
                    : lang === 'fa'
                      ? 'در حال بازی'
                      : 'Active';

            const cardBorder = isExpired
              ? 'border-rose-500/60'
              : isPaused
                ? 'border-amber-500/50'
                : isFree
                  ? 'border-slate-200 dark:border-slate-800/80'
                  : 'border-indigo-500/40';

            return (
              <article
                key={station.id}
                className={`rounded-2xl border ${cardBorder} bg-white dark:bg-[#0f1424] p-3.5 transition-colors`}
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        isExpired
                          ? 'bg-rose-500/12 text-rose-500'
                          : isPaused
                            ? 'bg-amber-500/12 text-amber-500'
                            : isFree
                              ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400'
                              : 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      <StationIcon category={station.category} className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {station.name}
                      </h3>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className={`font-semibold ${statusColor}`}>{statusLabel}</span>
                        <span>·</span>
                        <span className="tabular-nums truncate">
                          {formatCurrency(hourlyRate, lang)}/{lang === 'fa' ? 'س' : 'h'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {!isFree && isConsole && (
                    <div className="flex shrink-0 items-center rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/70 p-0.5">
                      {[1, 2, 3, 4].map((pad) => (
                        <button
                          key={pad}
                          type="button"
                          onClick={() => onChangePads(station, pad)}
                          className={`h-8 w-7 rounded-md text-xs font-bold tabular-nums transition-colors ${
                            (station.controllersCount || 1) === pad
                              ? 'bg-indigo-600 text-white'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {lang === 'fa' ? toPersianDigits(pad) : pad}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Body */}
                {isFree ? (
                  <button
                    type="button"
                    onClick={() => onOpenStart(station)}
                    className="mt-3.5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-sm font-bold text-white transition-colors"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>{lang === 'fa' ? 'شروع بازی' : 'Start Session'}</span>
                  </button>
                ) : (
                  <div className="mt-3 space-y-2.5">
                    {/* Customer / Match line */}
                    {(station.customerName || station.matchInfo) && (
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                        <span className="truncate font-medium">
                          {station.matchInfo
                            ? `${station.matchInfo.player1} (${lang === 'fa' ? toPersianDigits(station.matchInfo.score1) : station.matchInfo.score1}) – ${station.matchInfo.player2} (${lang === 'fa' ? toPersianDigits(station.matchInfo.score2) : station.matchInfo.score2})`
                            : station.customerName}
                        </span>
                        {buffetCount > 0 && (
                          <span className="shrink-0 text-amber-600 dark:text-amber-400 font-semibold tabular-nums">
                            {lang === 'fa' ? `بوفه: ${toPersianDigits(buffetCount)}` : `Buffet: ${buffetCount}`}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Timer + Amount Row */}
                    <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-[#090d18] px-3 py-2.5 border border-slate-200/70 dark:border-slate-800/80">
                      <div className="flex items-center gap-1.5">
                        <Clock className={`h-4 w-4 ${isExpired ? 'text-rose-500' : 'text-slate-400'}`} />
                        <span
                          dir="ltr"
                          className={`font-mono text-base font-bold tabular-nums ${
                            isExpired ? 'text-rose-500' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {formatDuration(bill.elapsedSeconds, lang)}
                        </span>
                      </div>
                      <div className="text-end">
                        <div className="text-sm font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums">
                          {formatCurrency(bill.grandTotal, lang)}
                        </div>
                        {station.mode === 'prepaid' && (
                          <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                            {isExpired
                              ? lang === 'fa'
                                ? `اضافه: ${formatCurrency(bill.overtimeCost, lang)}`
                                : `Overtime: ${formatCurrency(bill.overtimeCost, lang)}`
                              : lang === 'fa'
                                ? `مانده: ${formatCurrency(bill.remainingBalance, lang)}`
                                : `Left: ${formatCurrency(bill.remainingBalance, lang)}`}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Prepaid bar */}
                    {station.mode === 'prepaid' && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div
                          className={`h-full transition-all duration-300 ${
                            isExpired
                              ? 'bg-rose-500'
                              : bill.prepaidPercentLeft < 20
                                ? 'bg-amber-500'
                                : 'bg-cyan-500'
                          }`}
                          style={{ width: `${isExpired ? 100 : bill.prepaidPercentLeft}%` }}
                        />
                      </div>
                    )}

                    {/* Action Row (44px touch targets) */}
                    <div
                      className={`grid gap-1.5 pt-0.5 ${
                        station.mode === 'prepaid' || station.matchInfo ? 'grid-cols-5' : 'grid-cols-4'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onTogglePause(station)}
                        aria-label={isPaused ? 'ادامه' : 'توقف'}
                        className={`flex h-11 items-center justify-center rounded-xl border text-xs font-semibold transition-colors ${
                          isPaused
                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenBuffet(station)}
                        aria-label="بوفه"
                        className="relative flex h-11 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-amber-600 dark:text-amber-400"
                      >
                        <Coffee className="h-4 w-4" />
                        {buffetCount > 0 && (
                          <span className="absolute -top-1 -end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-slate-950 tabular-nums">
                            {lang === 'fa' ? toPersianDigits(buffetCount) : buffetCount}
                          </span>
                        )}
                      </button>

                      {station.mode === 'prepaid' && (
                        <button
                          type="button"
                          onClick={() => onOpenExtend(station)}
                          aria-label="افزایش شارژ"
                          className="flex h-11 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400"
                        >
                          <PlusCircle className="h-4 w-4" />
                        </button>
                      )}

                      {station.mode !== 'prepaid' && station.matchInfo && (
                        <button
                          type="button"
                          onClick={() => onOpenMatch(station)}
                          aria-label="راند بعد"
                          className="flex h-11 items-center justify-center rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400"
                        >
                          <Trophy className="h-4 w-4" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenTransfer(station)}
                        aria-label="انتقال ایستگاه"
                        className="flex h-11 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300"
                      >
                        <ArrowLeftRight className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenCheckout(station)}
                        aria-label="تسویه"
                        className="flex h-11 items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white"
                      >
                        <Receipt className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
