import React, { useState } from 'react';
import {
  Play,
  Pause,
  Receipt,
  Coffee,
  ArrowRightLeft,
  MoreVertical,
  Gamepad2,
  Disc3,
  Glasses,
  Monitor,
  Tv,
  Copy,
  Check,
  Trophy,
  AlertCircle,
  Coins,
} from 'lucide-react';
import { Station } from '../types';
import { calculateCurrentStationBill, getStationHourlyRate } from '../utils/billing';
import { formatCurrency, formatDuration, toPersianDigits, formatPersianTime } from '../utils/formatters';

interface CompactStationsTableProps {
  stations: Station[];
  onStart: (station: Station) => void;
  onPauseResume: (station: Station) => void;
  onCheckout: (station: Station) => void;
  onOpenBuffetOrder: (station: Station) => void;
  onTransfer: (station: Station) => void;
  onEdit: (station: Station) => void;
  onControllerChange: (station: Station, count: number) => void;
  onNextRound?: (station: Station) => void;
  onExtendPrepaid?: (station: Station) => void;
  currentTime: number;
  lang: 'fa' | 'en';
}

export const CompactStationsTable: React.FC<CompactStationsTableProps> = ({
  stations,
  onStart,
  onPauseResume,
  onCheckout,
  onOpenBuffetOrder,
  onTransfer,
  onEdit,
  onControllerChange,
  onNextRound,
  onExtendPrepaid,
  currentTime,
  lang,
}) => {
  const isFa = lang === 'fa';
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (e: React.MouseEvent, stationId: string, text: string) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(stationId);
      window.setTimeout(() => setCopiedId((prev) => (prev === stationId ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const renderIcon = (station: Station) => {
    if (station.customImage) {
      return (
        <img
          src={station.customImage}
          alt={station.name}
          className="w-7 h-7 rounded-lg object-cover border border-slate-200 dark:border-slate-700/60"
        />
      );
    }
    const isConsole = station.category === 'console' || station.category === 'ps5';
    const iconType = station.iconType || (isConsole ? 'gamepad' : station.category);
    switch (iconType) {
      case 'playstation':
      case 'gamepad':
        return <Gamepad2 className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />;
      case 'xbox':
        return <Tv className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />;
      case 'nintendo':
        return <Gamepad2 className="w-4 h-4 text-rose-500 dark:text-rose-400" />;
      case 'billiards':
      case 'table':
        return <Disc3 className="w-4 h-4 text-emerald-500 dark:text-emerald-400" />;
      case 'vr':
        return <Glasses className="w-4 h-4 text-purple-500 dark:text-purple-400" />;
      case 'pc':
        return <Monitor className="w-4 h-4 text-amber-500 dark:text-amber-400" />;
      default:
        return <Gamepad2 className="w-4 h-4 text-slate-400" />;
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 overflow-hidden shadow-sm dark:shadow-none">
      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-[var(--app-inset)] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-3 px-4 font-semibold text-start">{isFa ? 'ایستگاه' : 'Station'}</th>
              <th className="py-3 px-3 font-semibold text-start">{isFa ? 'وضعیت' : 'Status'}</th>
              <th className="py-3 px-3 font-semibold text-start">{isFa ? 'مشتری / شروع' : 'Customer / Start'}</th>
              <th className="py-3 px-3 font-semibold text-start">{isFa ? 'زمان / شارژ' : 'Timer / Balance'}</th>
              <th className="py-3 px-3 font-semibold text-start">{isFa ? 'دسته' : 'Pads'}</th>
              <th className="py-3 px-3 font-semibold text-end">{isFa ? 'مبلغ جاری' : 'Live Total'}</th>
              <th className="py-3 px-4 font-semibold text-end">{isFa ? 'عملیات سریع' : 'Quick Actions'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/70">
            {stations.map((station) => {
              const bill = calculateCurrentStationBill(station, currentTime);
              const isFree = station.status === 'free';
              const isBusy = station.status === 'busy';
              const isPaused = station.status === 'paused';
              const isExpired = station.isExpired || bill.isExpired;
              const isPrepaid = station.mode === 'prepaid';
              const isConsole = station.category === 'console' || station.category === 'ps5';
              const buffetCount = (station.sessionBuffetOrders || []).reduce((sum, o) => sum + o.quantity, 0);

              return (
                <tr
                  key={station.id}
                  onClick={() => {
                    if (isFree) onStart(station);
                  }}
                  className={`transition-colors ${
                    isFree ? 'cursor-pointer hover:bg-emerald-50/50 dark:hover:bg-slate-800/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                  } ${
                    isExpired
                      ? 'bg-rose-50/60 dark:bg-rose-950/20'
                      : isPaused
                      ? 'bg-amber-50/35 dark:bg-amber-950/10'
                      : ''
                  }`}
                >
                  {/* Station */}
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-2 h-8 rounded-full shrink-0 ${
                          isExpired
                            ? 'bg-rose-500 animate-pulse'
                            : isPaused
                            ? 'bg-amber-400'
                            : isBusy
                            ? 'bg-indigo-500'
                            : 'bg-emerald-500/70'
                        }`}
                      />
                      <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/50 shrink-0">
                        {renderIcon(station)}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">{station.name}</div>
                        <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatCurrency(
                            isConsole
                              ? getStationHourlyRate(station, station.controllersCount || 1)
                              : station.rate || 120000,
                            lang
                          )}
                          /{isFa ? 'ساعت' : 'hr'}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Status */}
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {isExpired ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 animate-pulse">
                        <AlertCircle className="w-3 h-3" />
                        <span>{isFa ? 'پایان شارژ' : 'Expired'}</span>
                      </span>
                    ) : isPaused ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                        {isFa ? 'متوقف' : 'Paused'}
                      </span>
                    ) : isBusy ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                        {isFa ? 'مشغول' : 'Active'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                        {isFa ? 'آماده' : 'Free'}
                      </span>
                    )}
                  </td>

                  {/* Customer / Start Time */}
                  <td className="py-2.5 px-3">
                    {isFree ? (
                      <span className="text-slate-400 dark:text-slate-500">—</span>
                    ) : (
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[130px]">
                            {station.customerName || (isFa ? 'مشتری آزاد' : 'Guest')}
                          </span>
                          {station.customerName && (
                            <button
                              type="button"
                              onClick={(e) => handleCopy(e, station.id, station.customerName)}
                              className="p-0.5 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300"
                              title={isFa ? 'کپی نام' : 'Copy'}
                            >
                              {copiedId === station.id ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                        <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatPersianTime(station.realStartTime || station.startTime)}
                          {station.matchInfo && (
                            <span className="text-purple-600 dark:text-purple-300 ms-1.5">
                              • {station.matchInfo.player1} ({toPersianDigits(station.matchInfo.score1 || 0)}-
                              {toPersianDigits(station.matchInfo.score2 || 0)}) {station.matchInfo.player2}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </td>

                  {/* Timer / Prepaid */}
                  <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap">
                    {isFree ? (
                      <span className="text-slate-400 dark:text-slate-500">—</span>
                    ) : isPrepaid ? (
                      <div className="space-y-1 min-w-[115px]">
                        <div className="flex items-center justify-between text-[11px]">
                          <strong className={isExpired ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-300'}>
                            {isExpired ? (isFa ? 'پایان شارژ' : '0') : formatCurrency(bill.remainingBalance, lang)}
                          </strong>
                          <span className="text-[10px] text-slate-500">
                            {bill.overtimeCost > 0
                              ? `+${formatCurrency(bill.overtimeCost, lang)}`
                              : formatDuration(bill.remainingSeconds, lang)}
                          </span>
                        </div>
                        <div className="w-full h-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isExpired ? 'bg-rose-500' : bill.prepaidPercentLeft < 25 ? 'bg-amber-400' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${bill.prepaidPercentLeft}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className={`font-bold text-sm ${isPaused ? 'text-amber-600 dark:text-amber-400' : 'text-indigo-600 dark:text-indigo-400'}`}>
                        {formatDuration(bill.elapsedSeconds, lang)}
                      </span>
                    )}
                  </td>

                  {/* Controller Switch */}
                  <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                    {!isFree && isConsole ? (
                      <div className="inline-flex items-center gap-0.5 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
                        {[1, 2, 3, 4].map((cnt) => (
                          <button
                            key={cnt}
                            type="button"
                            onClick={() => onControllerChange(station, cnt)}
                            className={`w-6 h-6 text-[11px] font-mono tabular-nums font-bold rounded-md transition-colors ${
                              (station.controllersCount || 1) === cnt
                                ? 'bg-indigo-600 text-white'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {isFa ? toPersianDigits(cnt) : cnt}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">—</span>
                    )}
                  </td>

                  {/* Live Total */}
                  <td className="py-2.5 px-3 text-end font-mono tabular-nums whitespace-nowrap">
                    {isFree ? (
                      <span className="text-slate-400 dark:text-slate-500">—</span>
                    ) : (
                      <div>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(bill.grandTotal, lang)}
                        </span>
                        {buffetCount > 0 && (
                          <div className="text-[10px] text-amber-600 dark:text-amber-300">
                            +{toPersianDigits(buffetCount)} {isFa ? 'بوفه' : 'buffet'}
                          </div>
                        )}
                      </div>
                    )}
                  </td>

                  {/* Quick Actions */}
                  <td className="py-2.5 px-4 text-end whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1.5">
                      {isFree ? (
                        <button
                          type="button"
                          onClick={() => onStart(station)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] inline-flex items-center gap-1 transition-colors"
                        >
                          <Play className="w-3 h-3" />
                          <span>{isFa ? 'شروع' : 'Start'}</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onPauseResume(station)}
                            className={`p-1.5 rounded-lg border transition-colors ${
                              isPaused
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800/60'
                                : 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-300 border-amber-300 dark:border-amber-800/50'
                            }`}
                            title={isPaused ? (isFa ? 'ادامه' : 'Resume') : (isFa ? 'توقف' : 'Pause')}
                          >
                            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                          </button>

                          {station.matchInfo && onNextRound && (
                            <button
                              type="button"
                              onClick={() => onNextRound(station)}
                              className="p-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white transition-colors"
                              title={isFa ? 'بازی بعدی (ثبت باخت)' : 'Next Round'}
                            >
                              <Trophy className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {isPrepaid && onExtendPrepaid && (
                            <button
                              type="button"
                              onClick={() => onExtendPrepaid(station)}
                              className={`p-1.5 rounded-lg border transition-colors ${
                                isExpired
                                  ? 'bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-400'
                                  : 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-300 border-amber-300 dark:border-amber-800/50 hover:bg-amber-100'
                              }`}
                              title={isFa ? 'افزایش پیش‌پرداخت / تمدید زمان' : 'Top Up Prepaid'}
                            >
                              <Coins className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onOpenBuffetOrder(station)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-amber-600 dark:text-amber-300 border border-slate-200 dark:border-slate-700 transition-colors"
                            title={isFa ? 'بوفه' : 'Buffet'}
                          >
                            <Coffee className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onTransfer(station)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-cyan-600 dark:text-cyan-300 border border-slate-200 dark:border-slate-700 transition-colors"
                            title={isFa ? 'انتقال' : 'Transfer'}
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onCheckout(station)}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] inline-flex items-center gap-1 transition-colors"
                            title={isFa ? 'تسویه و فاکتور' : 'Checkout'}
                          >
                            <Receipt className="w-3 h-3" />
                            <span>{isFa ? 'فاکتور' : 'Bill'}</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onEdit(station)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title={isFa ? 'ویرایش' : 'Edit'}
                      >
                        <MoreVertical className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
