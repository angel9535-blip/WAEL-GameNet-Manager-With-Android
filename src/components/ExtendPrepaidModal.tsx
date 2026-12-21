import React, { useState } from 'react';
import { X, Coins, Clock, AlertTriangle, PlusCircle, CheckCircle2 } from 'lucide-react';
import { Station } from '../types';
import { calculateCurrentStationBill, getStationHourlyRate } from '../utils/billing';
import {
  formatCurrency,
  formatDuration,
  formatMinutesToText,
  toPersianDigits,
} from '../utils/formatters';

interface ExtendPrepaidModalProps {
  station: Station;
  currentTime: number;
  onClose: () => void;
  onConfirmExtend: (stationId: string, addedAmount: number, addedMinutes: number) => void;
  lang: 'fa' | 'en';
}

export const ExtendPrepaidModal: React.FC<ExtendPrepaidModalProps> = ({
  station,
  currentTime,
  onClose,
  onConfirmExtend,
  lang,
}) => {
  const isFa = lang === 'fa';
  const hourlyRate = getStationHourlyRate(station, station.controllersCount || 1);
  const bill = calculateCurrentStationBill(station, currentTime);

  const [inputMode, setInputMode] = useState<'amount' | 'time'>('amount');
  const [addedAmountInput, setAddedAmountInput] = useState<number>(50000);
  const [addedMinutesInput, setAddedMinutesInput] = useState<number>(30);

  const parseLooseDigits = (raw: string): number => {
    const normalized = raw
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .replace(/[^\d]/g, '');
    return normalized ? Number(normalized) : 0;
  };

  const safeAddedAmount =
    inputMode === 'amount'
      ? Math.max(0, Math.round(addedAmountInput || 0))
      : Math.max(0, Math.round(((addedMinutesInput || 0) / 60) * hourlyRate));

  const safeAddedMinutes =
    inputMode === 'time'
      ? Math.max(0, Math.round(addedMinutesInput || 0))
      : hourlyRate > 0
      ? Math.max(0, Math.round((safeAddedAmount / hourlyRate) * 60))
      : 0;

  const overtimeCost = bill.overtimeCost || 0;
  const totalNewPrepaid = bill.initialPrepaidAmount + safeAddedAmount;
  const newRemainingBalance = Math.max(0, totalNewPrepaid - bill.totalStationCost);
  const remainingOvertimeDebt = Math.max(0, overtimeCost - safeAddedAmount);
  const netAddedSeconds =
    hourlyRate > 0 ? Math.max(0, Math.floor((newRemainingBalance / hourlyRate) * 3600)) : 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (safeAddedAmount <= 0) return;
    onConfirmExtend(station.id, safeAddedAmount, safeAddedMinutes);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-slate-50 dark:bg-[var(--app-sidebar)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <PlusCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {isFa ? `افزایش پیش‌پرداخت / تمدید زمان: ${station.name}` : `Top Up Prepaid: ${station.name}`}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFa
                  ? 'افزودن مبلغ یا زمان جدید به اعتبار پیش‌پرداخت سانس فعال'
                  : 'Add extra prepaid balance or minutes to this active session'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Current Prepaid Status */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-[var(--app-inset)] border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                {isFa ? 'پیش‌پرداخت ثبت‌شده تا این لحظه:' : 'Current Prepaid Total:'}
              </span>
              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                {formatCurrency(bill.initialPrepaidAmount, lang)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                {isFa ? 'کارکرد واقعی زمان بازی:' : 'Actual Time Cost Used:'}
              </span>
              <span className="font-mono tabular-nums font-semibold text-indigo-600 dark:text-indigo-300">
                {formatCurrency(bill.totalStationCost, lang)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800">
              <span className="text-slate-500 dark:text-slate-400">
                {isFa ? 'مانده اعتبار فعلی:' : 'Current Remaining Balance:'}
              </span>
              <span
                className={`font-mono tabular-nums font-bold ${
                  bill.remainingBalance > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {bill.remainingBalance > 0
                  ? `${formatCurrency(bill.remainingBalance, lang)} (${formatDuration(bill.remainingSeconds, lang)})`
                  : isFa
                  ? 'تمام شده (۰ تومان)'
                  : 'Depleted (0)'}
              </span>
            </div>
          </div>

          {/* Overtime Deduction Warning Banner (when initial time already expired) */}
          {overtimeCost > 0 && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-300 dark:border-rose-700/60 space-y-1.5 text-xs">
              <div className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-300">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {isFa
                    ? 'این ایستگاه وارد زمان اضافه‌حساب (خارج از تایم اولیه) شده است'
                    : 'This station is currently running in overtime'}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-rose-700/90 dark:text-rose-200/90 tabular-nums">
                {isFa
                  ? `مبلغ اضافه‌حساب انباشته‌شده تا این لحظه برابر ${formatCurrency(overtimeCost, lang)} است که هنگام افزایش پیش‌پرداخت به‌صورت خودکار از مبلغ اضافی جدید کسر می‌شود.`
                  : `Accumulated overtime of ${formatCurrency(overtimeCost, lang)} will automatically be deducted from the top-up amount.`}
              </p>
            </div>
          )}

          {/* Input Mode Switcher */}
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setInputMode('amount')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                inputMode === 'amount'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزایش بر اساس مبلغ (تومان)' : 'Add by Amount'}</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('time')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                inputMode === 'time'
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{isFa ? 'افزایش بر اساس زمان (دقیقه)' : 'Add by Minutes'}</span>
            </button>
          </div>

          {inputMode === 'amount' ? (
            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {isFa ? 'مبلغ اضافه پیش‌پرداخت (تومان):' : 'Top-Up Amount (Tomans):'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={addedAmountInput ? String(addedAmountInput) : ''}
                onChange={(e) => setAddedAmountInput(parseLooseDigits(e.target.value))}
                placeholder={isFa ? 'مبلغ دلخواه به تومان (مثال: ۱۵۰۰۰)' : 'Any amount in Tomans'}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {[30000, 50000, 100000, 150000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAddedAmountInput(preset)}
                    className={`py-1.5 rounded-lg text-[11px] font-mono tabular-nums font-semibold border transition-colors ${
                      addedAmountInput === preset
                        ? 'bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-amber-400'
                    }`}
                  >
                    +{isFa ? toPersianDigits(preset.toLocaleString('en-US')) : preset.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {isFa ? 'مدت زمان اضافه (دقیقه):' : 'Additional Time (Minutes):'}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={addedMinutesInput ? String(addedMinutesInput) : ''}
                onChange={(e) => setAddedMinutesInput(parseLooseDigits(e.target.value))}
                placeholder={isFa ? 'مدت دلخواه به دقیقه (مثال: ۲۰)' : 'Any minutes'}
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              />
              <div className="grid grid-cols-4 gap-1.5">
                {[15, 30, 60, 120].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAddedMinutesInput(preset)}
                    className={`py-1.5 rounded-lg text-[11px] font-mono tabular-nums font-semibold border transition-colors ${
                      addedMinutesInput === preset
                        ? 'bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-amber-400'
                    }`}
                  >
                    +{isFa ? formatMinutesToText(preset, lang) : `${preset}m`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Live Calculation Preview */}
          <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50 space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">
                {isFa ? 'مبلغ افزایش انتخاب‌شده:' : 'Gross Top-Up Amount:'}
              </span>
              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                +{formatCurrency(safeAddedAmount, lang)}
              </span>
            </div>

            {overtimeCost > 0 && (
              <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                <span>{isFa ? 'کسر اضافه‌حساب خارج از تایم:' : 'Overtime Deducted:'}</span>
                <span className="font-mono tabular-nums font-bold">
                  - {formatCurrency(Math.min(safeAddedAmount, overtimeCost), lang)}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between pt-1.5 border-t border-amber-200/80 dark:border-amber-800/40 font-bold">
              <span className="text-slate-800 dark:text-slate-200">
                {isFa ? 'اعتبار باقیمانده پس از کسر:' : 'Net Remaining Credit:'}
              </span>
              <span
                className={`font-mono tabular-nums ${
                  newRemainingBalance > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {newRemainingBalance > 0
                  ? `${formatCurrency(newRemainingBalance, lang)} (${formatDuration(netAddedSeconds, lang)})`
                  : remainingOvertimeDebt > 0
                  ? isFa
                    ? `هنوز ${formatCurrency(remainingOvertimeDebt, lang)} اضافه‌حساب باقی است`
                    : `Still ${formatCurrency(remainingOvertimeDebt, lang)} overtime`
                  : formatCurrency(0, lang)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
            >
              {isFa ? 'انصراف' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={safeAddedAmount <= 0}
              className="flex-1 py-2.5 px-4 rounded-xl font-bold text-sm bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-50 text-slate-950 shadow-lg flex items-center justify-center gap-2 transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isFa ? 'ثبت افزایش پیش‌پرداخت' : 'Confirm Top-Up'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
