import React, { useState } from 'react';
import {
  Play,
  Pause,
  Receipt,
  Coffee,
  ArrowRightLeft,
  Clock,
  User,
  AlertCircle,
  MoreVertical,
  CheckCircle2,
  Gamepad2,
  Disc3,
  Glasses,
  Monitor,
  Swords,
  Trophy,
  Coins,
  Tv,
  Copy,
  Check,
} from 'lucide-react';
import { Station } from '../types';
import { calculateCurrentStationBill, getStationHourlyRate } from '../utils/billing';
import { formatCurrency, formatDuration, toPersianDigits, formatPersianTime } from '../utils/formatters';

interface StationCardProps {
  station: Station;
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

export const StationCard: React.FC<StationCardProps> = ({
  station,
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
  const bill = calculateCurrentStationBill(station, currentTime);
  const [copiedCustomer, setCopiedCustomer] = useState(false);

  const isFree = station.status === 'free';
  const isBusy = station.status === 'busy';
  const isPaused = station.status === 'paused';
  const isExpired = station.isExpired || bill.isExpired;
  const isPrepaid = station.mode === 'prepaid';
  const isConsole = station.category === 'console' || station.category === 'ps5';

  const handleCopyCustomer = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const name = station.customerName?.trim();
    if (!name) return;
    try {
      await navigator.clipboard.writeText(name);
      setCopiedCustomer(true);
      window.setTimeout(() => setCopiedCustomer(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  // Category or Custom Icon
  const renderDeviceVisual = () => {
    if (station.customImage) {
      return (
        <img
          src={station.customImage}
          alt={station.name}
          className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700/60 shadow-sm"
        />
      );
    }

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
        return <Gamepad2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />;
    }
  };

  // Top Status Glow Strip
  const topStripClass = isExpired
    ? 'bg-gradient-to-r from-rose-500 via-red-500 to-rose-500 animate-pulse'
    : isPaused
    ? 'bg-gradient-to-r from-amber-500 to-orange-400'
    : isBusy
    ? 'bg-gradient-to-r from-indigo-500 via-cyan-400 to-indigo-500'
    : 'bg-gradient-to-r from-emerald-500/70 to-teal-400/70';

  // Status Tag
  const getStatusBadge = () => {
    if (isExpired) {
      return (
        <span className="flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-500/15 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/35 animate-pulse">
          <AlertCircle className="w-3 h-3" />
          <span>{isFa ? 'پایان زمان / شارژ' : 'Expired'}</span>
        </span>
      );
    }
    if (isPaused) {
      return (
        <span className="flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-amber-500/15 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/35">
          <Pause className="w-3 h-3" />
          <span>{isFa ? 'متوقف شده' : 'Paused'}</span>
        </span>
      );
    }
    if (isBusy) {
      return (
        <span className="flex items-center gap-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-indigo-500/15 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/35">
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-indigo-400" />
          <span>{isFa ? 'مشغول بازی' : 'Active'}</span>
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
        <CheckCircle2 className="w-3 h-3" />
        <span>{isFa ? 'آماده بازی' : 'Available'}</span>
      </span>
    );
  };

  const buffetCount = (station.sessionBuffetOrders || []).reduce((acc, cur) => acc + cur.quantity, 0);

  return (
    <div
      onClick={() => {
        if (isFree) onStart(station);
      }}
      className={`rounded-2xl transition-all duration-200 border flex flex-col justify-between overflow-hidden relative ${
        isFree ? 'cursor-pointer group' : ''
      } ${
        isExpired
          ? 'bg-rose-50/70 dark:bg-[#1a0f18] border-rose-400 dark:border-rose-600/70 shadow-lg shadow-rose-950/15 dark:shadow-rose-950/30 ring-1 ring-rose-500/30'
          : isBusy
          ? 'bg-white dark:bg-[var(--app-surface-elevated)] border-indigo-300 dark:border-indigo-500/50 shadow-md shadow-indigo-950/10 dark:shadow-indigo-950/30 ring-1 ring-indigo-500/15'
          : isPaused
          ? 'bg-amber-50/40 dark:bg-[#17161f] border-amber-300 dark:border-amber-500/50 shadow-sm'
          : 'bg-white dark:bg-[var(--app-surface)] border-slate-200 dark:border-slate-800/80 hover:border-emerald-400/70 dark:hover:border-emerald-500/40 hover:shadow-md dark:hover:shadow-emerald-950/20'
      }`}
    >
      {/* Top Status Accent Strip */}
      <div className={`h-1 w-full ${topStripClass}`} />

      {/* Top Header */}
      <div className="p-4 pb-3 border-b border-slate-200/80 dark:border-slate-800/60">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/50 flex items-center justify-center shrink-0">
              {renderDeviceVisual()}
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white tracking-wide truncate">
                {station.name}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                {isConsole
                  ? isFa
                    ? `کنسول | ساعتی ${formatCurrency(getStationHourlyRate(station, station.controllersCount || 1), lang)}`
                    : `Console | ${formatCurrency(getStationHourlyRate(station, station.controllersCount || 1), lang)}/hr`
                  : isFa
                  ? `ساعتی ${formatCurrency(station.rate || 120000, lang)}`
                  : `Hourly: ${formatCurrency(station.rate || 120000, lang)}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {getStatusBadge()}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit(station);
              }}
              className="text-slate-400 hover:text-slate-800 dark:text-slate-500 dark:hover:text-slate-300 p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title={isFa ? 'ویرایش تعرفه، آیکون و نام' : 'Edit Station'}
            >
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Customer & Start Time info */}
        {!isFree && (
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/40 text-xs">
            <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 min-w-0">
              <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-semibold truncate max-w-[120px]">
                {station.customerName || (isFa ? 'مشتری آزاد' : 'Guest Player')}
              </span>
              {station.customerName && (
                <button
                  type="button"
                  onClick={handleCopyCustomer}
                  className="p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                  title={isFa ? 'کپی نام مشتری' : 'Copy customer name'}
                >
                  {copiedCustomer ? (
                    <Check className="w-3 h-3 text-emerald-500" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
              <Clock className="w-3 h-3 text-slate-400 dark:text-slate-500" />
              <span>{isFa ? 'شروع:' : 'Start:'}</span>
              <span>{formatPersianTime(station.realStartTime || station.startTime)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Center Body: Timer, Decreasing Prepaid Balance & Controller Switcher */}
      <div className="p-4 flex-1 flex flex-col justify-center space-y-3">
        {isFree ? (
          <div className="py-5 flex flex-col items-center justify-center text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-slate-800/60 border border-emerald-200 dark:border-slate-700/50 flex items-center justify-center mb-2.5 group-hover:scale-105 group-hover:bg-emerald-100 dark:group-hover:bg-emerald-950/50 transition-all">
              <Play className="w-5 h-5 ml-0.5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <span className="text-xs text-slate-700 dark:text-slate-300 font-semibold">
              {isFa ? 'ایستگاه آزاد و آماده است' : 'Station is Available'}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {isFa ? 'روی کارت کلیک کنید تا بازی شروع شود' : 'Click card to start session'}
            </span>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Prepaid Mode: Decreasing Countdown Balance Box */}
            {isPrepaid ? (
              <div className="bg-slate-50 dark:bg-[var(--app-inset)] p-3 rounded-xl border border-slate-200 dark:border-slate-800/90 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-semibold">
                    <Coins className="w-3.5 h-3.5" />
                    <span>{isFa ? 'شارژ باقیمانده (نزولی):' : 'Prepaid Balance Left:'}</span>
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {isFa ? `از ${formatCurrency(station.prepaidAmount || 0, lang)}` : `of ${formatCurrency(station.prepaidAmount || 0, lang)}`}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <div
                    className={`text-xl font-mono tabular-nums font-black tracking-tight ${
                      isExpired
                        ? 'text-rose-600 dark:text-rose-400 animate-pulse'
                        : bill.prepaidPercentLeft < 20
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {isExpired
                      ? isFa
                        ? 'شارژ تمام شد (۰)'
                        : 'Balance Depleted'
                      : formatCurrency(bill.remainingBalance, lang)}
                  </div>
                  <div className="text-xs font-mono tabular-nums font-bold text-slate-500 dark:text-slate-400 shrink-0">
                    {isFa ? `%${toPersianDigits(bill.prepaidPercentLeft)} مانده` : `${bill.prepaidPercentLeft}% left`}
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-slate-200 dark:bg-slate-900 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      isExpired
                        ? 'bg-rose-500'
                        : bill.prepaidPercentLeft < 25
                        ? 'bg-amber-400'
                        : 'bg-emerald-500 dark:bg-emerald-400'
                    }`}
                    style={{ width: `${bill.prepaidPercentLeft}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200 dark:border-slate-800/60 font-mono tabular-nums">
                  <span>
                    {isFa ? 'زمان:' : 'Left:'}{' '}
                    <strong className={isExpired ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-200'}>
                      {formatDuration(bill.remainingSeconds, lang)}
                    </strong>
                  </span>
                  {bill.overtimeCost > 0 ? (
                    <span className="text-rose-600 dark:text-rose-400 font-bold">
                      {isFa ? 'اضافه‌حساب:' : 'Overtime:'} {formatCurrency(bill.overtimeCost, lang)}
                    </span>
                  ) : (
                    <span>
                      {isFa ? 'کل کارکرد:' : 'Used:'} {formatCurrency(bill.grandTotal, lang)}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              /* Incremental Mode Clock */
              <div className="bg-slate-50 dark:bg-[var(--app-inset)] p-3 rounded-xl border border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block mb-0.5">
                    {isFa ? 'مدت زمان بازی' : 'Elapsed Time'}
                  </span>
                  <div
                    className={`text-2xl font-mono tabular-nums font-black tracking-tight ${
                      isPaused ? 'text-amber-600 dark:text-amber-400' : 'text-indigo-600 dark:text-indigo-400'
                    }`}
                  >
                    {formatDuration(bill.elapsedSeconds, lang)}
                  </div>
                </div>

                {/* Current Cost */}
                <div className="text-end">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block mb-0.5">
                    {isFa ? 'مبلغ جاری کل' : 'Total Amount'}
                  </span>
                  <div className="text-sm font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(bill.grandTotal, lang)}
                  </div>
                  {buffetCount > 0 && (
                    <span className="text-[10px] text-amber-600 dark:text-amber-300 font-mono tabular-nums block">
                      {isFa
                        ? `(${toPersianDigits(buffetCount)} بوفه: ${formatCurrency(bill.totalBuffetCost, lang)})`
                        : `(${buffetCount} snacks)`}
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Versus Match Section & "بازی بعدی" Button */}
            {station.matchInfo && (
              <div className="bg-purple-50 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-800/50 p-2.5 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-1.5 text-purple-700 dark:text-purple-300 font-semibold shrink-0">
                    <Swords className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                    <span className="tabular-nums">
                      {isFa ? `راند ${toPersianDigits(station.matchInfo.currentRound || 1)}` : `Round ${station.matchInfo.currentRound || 1}`}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200 truncate">
                    {station.matchInfo.player1} ({toPersianDigits(station.matchInfo.score1 || 0)}) - ({toPersianDigits(station.matchInfo.score2 || 0)}) {station.matchInfo.player2}
                  </span>
                </div>

                {onNextRound && (
                  <button
                    type="button"
                    onClick={() => onNextRound(station)}
                    className="w-full py-1.5 px-3 rounded-lg text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-sm flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>{isFa ? 'بازی بعدی (ثبت باخت این راند)' : 'Next Game (Record Loss)'}</span>
                  </button>
                )}
              </div>
            )}

            {/* Controller Switcher (For Consoles) */}
            {isConsole && (
              <div className="bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl border border-slate-200 dark:border-slate-800/60">
                <div className="flex items-center justify-between mb-1.5 px-1">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isFa ? 'تعداد دسته بازی:' : 'Controllers:'}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-300">
                    {isFa ? `${toPersianDigits(station.controllersCount || 1)} دسته` : `${station.controllersCount} pads`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[1, 2, 3, 4].map((count) => {
                    const isSelected = (station.controllersCount || 1) === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => onControllerChange(station, count)}
                        className={`py-1 text-xs font-mono tabular-nums font-bold rounded-lg transition-all ${
                          isSelected
                            ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-700/40'
                            : 'bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-transparent hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700/80'
                        }`}
                      >
                        {isFa ? `${toPersianDigits(count)}دسته` : `${count}P`}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="p-3 bg-slate-50 dark:bg-[var(--app-inset)] border-t border-slate-200 dark:border-slate-800/80">
        {isFree ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStart(station);
            }}
            className="w-full py-2.5 px-3 rounded-xl font-bold text-xs bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md shadow-emerald-950/15 dark:shadow-emerald-950/40 flex items-center justify-center gap-2 transition-all"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{isFa ? 'شروع بازی و محاسبه زمان' : 'Start Session'}</span>
          </button>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1.5">
              {/* Pause / Resume */}
              <button
                type="button"
                onClick={() => onPauseResume(station)}
                className={`py-1.5 px-2 rounded-xl text-xs font-medium border flex items-center justify-center gap-1 transition-all ${
                  isPaused
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                    : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800/50 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                }`}
                title={isPaused ? (isFa ? 'ادامه زمان' : 'Resume') : (isFa ? 'توقف موقت زمان' : 'Pause')}
              >
                {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span className="text-[11px]">{isPaused ? (isFa ? 'ادامه' : 'Resume') : (isFa ? 'توقف' : 'Pause')}</span>
              </button>

              {/* Add Buffet Item */}
              <button
                type="button"
                onClick={() => onOpenBuffetOrder(station)}
                className="py-1.5 px-2 rounded-xl text-xs font-medium bg-white dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-amber-700 dark:text-amber-300 border border-slate-200 dark:border-slate-700/50 flex items-center justify-center gap-1 transition-all"
                title={isFa ? 'ثبت سفارش بوفه برای این میز' : 'Add Buffet Snack'}
              >
                <Coffee className="w-3.5 h-3.5" />
                <span className="text-[11px]">{isFa ? '+ بوفه' : '+ Buffet'}</span>
              </button>

              {/* Transfer Station */}
              <button
                type="button"
                onClick={() => onTransfer(station)}
                className="py-1.5 px-2 rounded-xl text-xs font-medium bg-white dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-700/80 text-cyan-700 dark:text-cyan-300 border border-slate-200 dark:border-slate-700/50 flex items-center justify-center gap-1 transition-all"
                title={isFa ? 'انتقال این بازی به میزی دیگر' : 'Transfer Station'}
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                <span className="text-[11px]">{isFa ? 'انتقال' : 'Transfer'}</span>
              </button>
            </div>

            {/* Top-Up Prepaid Action */}
            {isPrepaid && onExtendPrepaid && (
              <button
                type="button"
                onClick={() => onExtendPrepaid(station)}
                className={`w-full py-1.5 px-3 rounded-xl font-semibold text-xs border flex items-center justify-center gap-1.5 transition-all ${
                  isExpired
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-400 shadow-sm'
                    : 'bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-800/50'
                }`}
              >
                <Coins className="w-3.5 h-3.5" />
                <span>{isFa ? 'افزایش پیش‌پرداخت / تمدید زمان' : 'Top Up Prepaid / Time'}</span>
              </button>
            )}

            {/* Checkout & Bill Button */}
            <button
              type="button"
              onClick={() => onCheckout(station)}
              className="w-full py-2 px-3 rounded-xl font-bold text-xs bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white shadow-md shadow-indigo-950/20 dark:shadow-indigo-950/40 flex items-center justify-center gap-2 transition-all"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>{isFa ? 'پایان بازی و صدور فاکتور' : 'End Session & Invoice'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
