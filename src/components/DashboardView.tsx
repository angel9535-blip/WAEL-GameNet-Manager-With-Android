import React, { useMemo } from 'react';
import {
  TrendingUp,
  Gamepad2,
  Coffee,
  Users,
  ArrowUpRight,
  Activity,
  Disc3,
  Glasses,
  Monitor,
  BarChart3,
} from 'lucide-react';
import { Station, SessionReceipt, CustomerAccount } from '../types';
import { formatCurrency, toPersianDigits, formatMinutesToText } from '../utils/formatters';

interface DashboardViewProps {
  stations: Station[];
  receipts: SessionReceipt[];
  customers: CustomerAccount[];
  currentTime: number;
  onNavigateToTab: (tab: string) => void;
  lang: 'fa' | 'en';
}

interface DayBucket {
  dayKey: string;
  shortLabel: string;
  isToday: boolean;
  isYesterday: boolean;
  revenue: number;
  sessions: number;
  durationMinutes: number;
}

interface StationTypeConfig {
  key: 'console' | 'billiards' | 'vr' | 'pc' | 'buffet';
  titleFa: string;
  titleEn: string;
  accentBar: string;
  accentBarBg: string;
  accentText: string;
  accentIconWrap: string;
  accentBorder: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function getLocalDayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDayLabel(ts: number, isFa: boolean): string {
  try {
    return new Intl.DateTimeFormat(isFa ? 'fa-IR' : 'en-US', {
      month: 'short',
      day: 'numeric',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleDateString(isFa ? 'fa-IR' : 'en-US');
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  stations,
  receipts,
  customers,
  currentTime,
  onNavigateToTab,
  lang,
}) => {
  const isFa = lang === 'fa';
  const todayDayKey = getLocalDayKey(currentTime);
  const yesterdayDayKey = getLocalDayKey(currentTime - DAY_MS);

  const todayReceipts = useMemo(
    () =>
      receipts.filter((r) => {
        const ts = r.endTime || r.startTime || 0;
        if (ts > 0) {
          return getLocalDayKey(ts) === todayDayKey;
        }
        return false;
      }),
    [receipts, todayDayKey]
  );

  const todayStationIncome = todayReceipts.reduce((sum, r) => sum + (r.stationCost || 0), 0);
  const todayBuffetIncome = todayReceipts.reduce((sum, r) => sum + (r.buffetCost || 0), 0);
  const todayTotalRevenue = todayStationIncome + todayBuffetIncome;

  const totalDebtBalance = customers.reduce((sum, c) => sum + Math.max(0, c.balance), 0);
  const activeStations = stations.filter((s) => s.status !== 'free');
  const occupancyPercent =
    stations.length > 0 ? Math.round((activeStations.length / stations.length) * 100) : 0;
  const totalActivePads = activeStations.reduce((sum, s) => sum + (s.controllersCount || 1), 0);

  const stationTypeConfigs: StationTypeConfig[] = useMemo(
    () => [
      {
        key: 'console',
        titleFa: 'کنسول‌های بازی (PS5 / Xbox)',
        titleEn: 'Gaming Consoles (PS5 / Xbox)',
        accentBar: 'bg-indigo-500 dark:bg-indigo-400',
        accentBarBg: 'bg-indigo-500/15 dark:bg-indigo-500/20',
        accentText: 'text-indigo-600 dark:text-indigo-400',
        accentIconWrap:
          'bg-indigo-500/15 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400',
        accentBorder: 'border-indigo-200/80 dark:border-indigo-500/30',
        Icon: Gamepad2,
      },
      {
        key: 'billiards',
        titleFa: 'میزهای بیلیارد و اسنوکر',
        titleEn: 'Billiards & 8-Ball Tables',
        accentBar: 'bg-emerald-500 dark:bg-emerald-400',
        accentBarBg: 'bg-emerald-500/15 dark:bg-emerald-500/20',
        accentText: 'text-emerald-600 dark:text-emerald-400',
        accentIconWrap:
          'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400',
        accentBorder: 'border-emerald-200/80 dark:border-emerald-500/30',
        Icon: Disc3,
      },
      {
        key: 'vr',
        titleFa: 'واقعیت مجازی (VR)',
        titleEn: 'Virtual Reality (VR)',
        accentBar: 'bg-purple-500 dark:bg-purple-400',
        accentBarBg: 'bg-purple-500/15 dark:bg-purple-500/20',
        accentText: 'text-purple-600 dark:text-purple-400',
        accentIconWrap:
          'bg-purple-500/15 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400',
        accentBorder: 'border-purple-200/80 dark:border-purple-500/30',
        Icon: Glasses,
      },
      {
        key: 'pc',
        titleFa: 'سیستم‌های گیمینگ (PC)',
        titleEn: 'Gaming PCs',
        accentBar: 'bg-cyan-500 dark:bg-cyan-400',
        accentBarBg: 'bg-cyan-500/15 dark:bg-cyan-500/20',
        accentText: 'text-cyan-600 dark:text-cyan-400',
        accentIconWrap: 'bg-cyan-500/15 dark:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400',
        accentBorder: 'border-cyan-200/80 dark:border-cyan-500/30',
        Icon: Monitor,
      },
      {
        key: 'buffet',
        titleFa: 'بوفه و بار (فروش کل)',
        titleEn: 'Buffet & Cafe Sales',
        accentBar: 'bg-amber-500 dark:bg-amber-400',
        accentBarBg: 'bg-amber-500/15 dark:bg-amber-500/20',
        accentText: 'text-amber-600 dark:text-amber-400',
        accentIconWrap: 'bg-amber-500/15 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400',
        accentBorder: 'border-amber-200/80 dark:border-amber-500/30',
        Icon: Coffee,
      },
    ],
    []
  );

  // Build 10-day bucket data per station type (oldest -> newest for chart, reversed in table for newest first)
  const tenDayAnalytics = useMemo(() => {
    const anchorDate = new Date(currentTime);
    anchorDate.setHours(12, 0, 0, 0);
    const anchorMidTs = anchorDate.getTime();

    const baseDays: Array<{
      dayKey: string;
      shortLabel: string;
      isToday: boolean;
      isYesterday: boolean;
    }> = [];

    for (let offset = 9; offset >= 0; offset--) {
      const ts = anchorMidTs - offset * DAY_MS;
      const dayKey = getLocalDayKey(ts);
      baseDays.push({
        dayKey,
        shortLabel: formatShortDayLabel(ts, isFa),
        isToday: dayKey === todayDayKey,
        isYesterday: dayKey === yesterdayDayKey,
      });
    }

    const createEmptySeries = (): DayBucket[] =>
      baseDays.map((d) => ({
        ...d,
        revenue: 0,
        sessions: 0,
        durationMinutes: 0,
      }));

    const seriesMap: Record<StationTypeConfig['key'], DayBucket[]> = {
      console: createEmptySeries(),
      billiards: createEmptySeries(),
      vr: createEmptySeries(),
      pc: createEmptySeries(),
      buffet: createEmptySeries(),
    };

    const dayIndexByKey = new Map<string, number>();
    baseDays.forEach((d, idx) => dayIndexByKey.set(d.dayKey, idx));

    receipts.forEach((rec) => {
      const ts = rec.endTime || rec.startTime || 0;
      if (ts <= 0) return;
      const dayKey = getLocalDayKey(ts);
      const dayIdx = dayIndexByKey.get(dayKey);
      if (dayIdx === undefined) return;

      const isDirectBuffet = rec.stationId === 'buffet-direct';
      if (!isDirectBuffet) {
        const normalizedCat: 'console' | 'billiards' | 'vr' | 'pc' =
          rec.category === 'ps5' || rec.category === 'console'
            ? 'console'
            : rec.category === 'billiards'
            ? 'billiards'
            : rec.category === 'vr'
            ? 'vr'
            : 'pc';
        const bucket = seriesMap[normalizedCat][dayIdx];
        bucket.revenue += rec.stationCost || 0;
        bucket.sessions += 1;
        bucket.durationMinutes += rec.durationMinutes || 0;
      }

      if ((rec.buffetCost || 0) > 0) {
        const buffetBucket = seriesMap.buffet[dayIdx];
        buffetBucket.revenue += rec.buffetCost || 0;
        buffetBucket.sessions += 1;
      }
    });

    const stationCounts: Record<StationTypeConfig['key'], { active: number; total: number }> = {
      console: { active: 0, total: 0 },
      billiards: { active: 0, total: 0 },
      vr: { active: 0, total: 0 },
      pc: { active: 0, total: 0 },
      buffet: { active: 0, total: 0 },
    };

    stations.forEach((st) => {
      const key: 'console' | 'billiards' | 'vr' | 'pc' =
        st.category === 'ps5' || st.category === 'console'
          ? 'console'
          : st.category === 'billiards'
          ? 'billiards'
          : st.category === 'vr'
          ? 'vr'
          : 'pc';
      stationCounts[key].total += 1;
      if (st.status !== 'free') stationCounts[key].active += 1;
    });

    return { seriesMap, stationCounts };
  }, [receipts, stations, currentTime, todayDayKey, yesterdayDayKey, isFa]);

  return (
    <div className="space-y-6">
      {/* Top Banner KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Today's Revenue */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-50 to-white dark:from-[#121c38] dark:to-[#0f152a] border border-indigo-200 dark:border-indigo-500/30 shadow-sm dark:shadow-lg dark:shadow-indigo-950/20">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              {isFa ? 'درآمد ناخالص امروز' : "Today's Gross Revenue"}
            </span>
            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-mono tabular-nums font-black text-slate-900 dark:text-white">
            {formatCurrency(todayTotalRevenue, lang)}
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mt-2 pt-2 border-t border-indigo-100 dark:border-slate-800 tabular-nums">
            <span>
              {isFa ? 'بازی:' : 'Stations:'} {formatCurrency(todayStationIncome, lang)}
            </span>
            <span className="text-amber-600 dark:text-amber-400">
              {isFa ? 'بوفه:' : 'Buffet:'} {formatCurrency(todayBuffetIncome, lang)}
            </span>
          </div>
        </div>

        {/* Live Occupancy */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-white dark:from-[#112423] dark:to-[#0d1a1b] border border-emerald-200 dark:border-emerald-500/30 shadow-sm dark:shadow-lg dark:shadow-emerald-950/20">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              {isFa ? 'میزان اشغال و فعال بودن' : 'Occupancy Rate'}
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-mono tabular-nums font-black text-emerald-600 dark:text-emerald-400">
              {isFa ? `%${toPersianDigits(occupancyPercent)}` : `${occupancyPercent}%`}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              (
              {isFa
                ? `${toPersianDigits(activeStations.length)} از ${toPersianDigits(stations.length)} ایستگاه`
                : `${activeStations.length}/${stations.length}`}
              )
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-900 h-2 rounded-full overflow-hidden mt-3">
            <div
              className="bg-emerald-500 dark:bg-emerald-400 h-full rounded-full transition-all duration-500"
              style={{ width: `${occupancyPercent}%` }}
            />
          </div>
        </div>

        {/* Active Controllers & Gamers */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-purple-50 to-white dark:from-[#1d1430] dark:to-[#120f24] border border-purple-200 dark:border-purple-500/30 shadow-sm dark:shadow-lg dark:shadow-purple-950/20">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-purple-700 dark:text-purple-300">
              {isFa ? 'دسته‌ها و بازیکنان فعال' : 'Active Players & Gamepads'}
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/15 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Gamepad2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-mono tabular-nums font-black text-purple-700 dark:text-purple-300">
            {isFa ? `${toPersianDigits(totalActivePads)} دسته در گردش` : `${totalActivePads} Active Gamepads`}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 tabular-nums">
            {isFa
              ? `${toPersianDigits(activeStations.length)} میز یا سیستم در حال استفاده`
              : `${activeStations.length} Stations in play`}
          </p>
        </div>

        {/* Outstanding Customer Debt */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-rose-50 to-white dark:from-[#27151b] dark:to-[#190d14] border border-rose-200 dark:border-rose-500/30 shadow-sm dark:shadow-lg dark:shadow-rose-950/20">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              {isFa ? 'مانده نسیه و بدهی دفتری' : 'Customer Ledger Debt'}
            </span>
            <div className="w-8 h-8 rounded-xl bg-rose-500/15 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-mono tabular-nums font-black text-rose-600 dark:text-rose-400">
            {formatCurrency(totalDebtBalance, lang)}
          </div>
          <button
            type="button"
            onClick={() => onNavigateToTab('customers')}
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1 mt-2 transition-colors"
          >
            <span>{isFa ? 'مشاهده و تسویه در دفتر مشتریان' : 'View customer balances'}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Section Title + Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              {isFa
                ? 'نمودار و جدول درآمد ۱۰ روز اخیر به تفکیک هر نوع ایستگاه'
                : '10-Day Revenue Charts & Tables by Station Type'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isFa
                ? 'مقایسه درآمد روزانه، تعداد سانس و زمان بازی در ۱۰ روز گذشته برای هر دسته‌بندی به‌صورت جداگانه'
                : 'Daily revenue, session counts, and duration over the last 10 days per category'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateToTab('buffet')}
            className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-slate-800/70 hover:bg-amber-100 dark:hover:bg-slate-800 text-xs font-semibold text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-slate-700/60 flex items-center gap-1.5 transition-colors"
          >
            <Coffee className="w-3.5 h-3.5" />
            <span>{isFa ? 'فروش بوفه' : 'Buffet POS'}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateToTab('reports')}
            className="px-3 py-2 rounded-xl bg-indigo-50 dark:bg-slate-800/70 hover:bg-indigo-100 dark:hover:bg-slate-800 text-xs font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-slate-700/60 flex items-center gap-1.5 transition-colors"
          >
            <span>{isFa ? 'سوابق فاکتورها' : 'All Receipts'}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Separate 10-Day Revenue Chart + Table Card for Each Station Type (+ Buffet) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {stationTypeConfigs.map((cfg) => {
          const days = tenDayAnalytics.seriesMap[cfg.key];
          const countInfo = tenDayAnalytics.stationCounts[cfg.key];
          const maxRevenue = Math.max(1, ...days.map((d) => d.revenue));
          const total10dRevenue = days.reduce((s, d) => s + d.revenue, 0);
          const total10dSessions = days.reduce((s, d) => s + d.sessions, 0);
          const total10dMinutes = days.reduce((s, d) => s + d.durationMinutes, 0);
          const IconComponent = cfg.Icon;
          const isBuffetCard = cfg.key === 'buffet';
          const tableRows = [...days].reverse();

          return (
            <div
              key={cfg.key}
              className={`p-5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border ${cfg.accentBorder} shadow-sm dark:shadow-md flex flex-col gap-4 ${
                isBuffetCard ? 'xl:col-span-2' : ''
              }`}
            >
              {/* Card Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${cfg.accentIconWrap}`}>
                    <IconComponent className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      {isFa ? cfg.titleFa : cfg.titleEn}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {isBuffetCard
                        ? isFa
                          ? `${toPersianDigits(total10dSessions)} سفارش / فاکتور دارای بوفه در ۱۰ روز اخیر`
                          : `${total10dSessions} buffet orders in last 10 days`
                        : isFa
                        ? `${toPersianDigits(countInfo.total)} ایستگاه (${toPersianDigits(countInfo.active)} فعال) · ${toPersianDigits(total10dSessions)} سانس`
                        : `${countInfo.total} stations (${countInfo.active} active) · ${total10dSessions} sessions`}
                    </p>
                  </div>
                </div>

                <div className="text-end">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    {isFa ? 'جمع ۱۰ روز اخیر' : '10-Day Total'}
                  </span>
                  <span className={`text-base font-mono tabular-nums font-black ${cfg.accentText}`}>
                    {formatCurrency(total10dRevenue, lang)}
                  </span>
                </div>
              </div>

              {/* 10-Day Bar Chart */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[var(--app-inset)] border border-slate-200/80 dark:border-slate-800/80">
                <div className="h-36 flex items-end justify-between gap-1.5 sm:gap-2">
                  {days.map((day) => {
                    const ratio = day.revenue > 0 ? Math.max(8, Math.round((day.revenue / maxRevenue) * 100)) : 4;
                    return (
                      <div
                        key={day.dayKey}
                        className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group min-w-0"
                        title={`${day.shortLabel}: ${formatCurrency(day.revenue, lang)} (${toPersianDigits(day.sessions)} ${isFa ? 'مورد' : 'items'})`}
                      >
                        {/* Value Label Above Bar */}
                        <span className="text-[9px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate max-w-full">
                          {day.revenue > 0
                            ? isFa
                              ? toPersianDigits(Math.round(day.revenue / 1000)) + 'هـ'
                              : Math.round(day.revenue / 1000) + 'k'
                            : '۰'}
                        </span>

                        {/* Bar Column */}
                        <div className="w-full flex-1 flex items-end">
                          <div
                            className={`w-full rounded-t-md transition-all duration-300 ${
                              day.revenue > 0
                                ? `${cfg.accentBar} group-hover:opacity-90`
                                : 'bg-slate-200 dark:bg-slate-800/80'
                            }`}
                            style={{ height: `${ratio}%` }}
                          />
                        </div>

                        {/* X-Axis Day Label */}
                        <span
                          className={`text-[10px] font-mono tabular-nums truncate max-w-full ${
                            day.isToday
                              ? `font-bold ${cfg.accentText}`
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {day.isToday ? (isFa ? 'امروز' : 'Today') : day.shortLabel}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Dedicated 10-Day Table for This Station Type */}
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800/80 rounded-xl">
                <table className="w-full text-start text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-[var(--app-inset)] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 px-3 font-semibold text-start">{isFa ? 'تاریخ' : 'Date'}</th>
                      <th className="py-2 px-3 font-semibold text-center">
                        {isBuffetCard ? (isFa ? 'تعداد سفارش' : 'Orders') : isFa ? 'تعداد سانس' : 'Sessions'}
                      </th>
                      {!isBuffetCard && (
                        <th className="py-2 px-3 font-semibold text-center">
                          {isFa ? 'مدت کل بازی' : 'Play Time'}
                        </th>
                      )}
                      <th className="py-2 px-3 font-semibold text-end">{isFa ? 'درآمد روز' : 'Revenue'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                    {tableRows.map((row) => (
                      <tr
                        key={row.dayKey}
                        className={`transition-colors ${
                          row.isToday
                            ? 'bg-slate-50/90 dark:bg-slate-800/35'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/25'
                        }`}
                      >
                        <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          <span className="tabular-nums">{row.shortLabel}</span>
                          {row.isToday && (
                            <span className={`ms-1.5 text-[10px] font-bold ${cfg.accentText}`}>
                              · {isFa ? 'امروز' : 'Today'}
                            </span>
                          )}
                          {row.isYesterday && (
                            <span className="ms-1.5 text-[10px] text-slate-400">
                              · {isFa ? 'دیروز' : 'Yesterday'}
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {isFa ? toPersianDigits(row.sessions) : row.sessions}
                        </td>
                        {!isBuffetCard && (
                          <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {row.durationMinutes > 0
                              ? formatMinutesToText(row.durationMinutes, lang)
                              : '—'}
                          </td>
                        )}
                        <td
                          className={`py-2 px-3 text-end font-mono tabular-nums font-bold ${
                            row.revenue > 0
                              ? 'text-slate-900 dark:text-white'
                              : 'text-slate-400 dark:text-slate-600'
                          }`}
                        >
                          {row.revenue > 0 ? formatCurrency(row.revenue, lang) : '۰'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 dark:bg-[var(--app-inset)] border-t border-slate-200 dark:border-slate-800 font-bold">
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-300">
                        {isFa ? 'مجموع ۱۰ روز' : '10-Day Total'}
                      </td>
                      <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {isFa ? toPersianDigits(total10dSessions) : total10dSessions}
                      </td>
                      {!isBuffetCard && (
                        <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {total10dMinutes > 0 ? formatMinutesToText(total10dMinutes, lang) : '—'}
                        </td>
                      )}
                      <td className={`py-2 px-3 text-end font-mono tabular-nums ${cfg.accentText}`}>
                        {formatCurrency(total10dRevenue, lang)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
