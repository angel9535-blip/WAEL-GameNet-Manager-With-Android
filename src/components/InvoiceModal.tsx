import React, { useState } from 'react';
import {
  X,
  Receipt,
  Printer,
  CreditCard,
  Banknote,
  BookOpen,
  Coffee,
  CheckCircle2,
  Tag,
  Clock,
  User,
  Gamepad,
  Swords,
  Trophy,
  AlertTriangle,
} from 'lucide-react';
import { Station, CustomerAccount } from '../types';
import { calculateCurrentStationBill } from '../utils/billing';
import { formatCurrency, formatDuration, toPersianDigits, formatPersianDateTime } from '../utils/formatters';

interface InvoiceModalProps {
  station: Station;
  customers: CustomerAccount[];
  currentTime: number;
  onClose: () => void;
  onConfirmCheckout: (paymentData: {
    stationId: string;
    discount: number;
    paymentMethod: 'pos' | 'cash' | 'debt';
    customerId?: string;
    customerName?: string;
    note?: string;
    stationCost?: number;
    overtimeCost?: number;
    overtimeIncluded?: boolean;
  }) => void;
  shopName: string;
  lang: 'fa' | 'en';
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  station,
  customers,
  currentTime,
  onClose,
  onConfirmCheckout,
  shopName,
  lang,
}) => {
  const isFa = lang === 'fa';
  const bill = calculateCurrentStationBill(station, currentTime);
  const match = station.matchInfo;
  const hasPrepaidOvertime = station.mode === 'prepaid' && bill.overtimeCost > 0;

  // Determine loser with most losses if in match mode
  let defaultCustomer = station.customerName || (isFa ? 'مشتری آزاد' : 'Guest');
  let matchLoserNote = '';
  let matchWinnerName = '';
  let matchLoserName = '';

  if (match) {
    const lossesP1 = match.score2 || 0; // Player 2 wins = Player 1 losses
    const lossesP2 = match.score1 || 0; // Player 1 wins = Player 2 losses

    if (lossesP1 > lossesP2) {
      matchLoserName = match.player1;
      matchWinnerName = match.player2;
      defaultCustomer = match.player1;
      matchLoserNote = isFa
        ? `بازنده اصلی با بیشترین باخت: ${match.player1} (${toPersianDigits(lossesP1)} باخت از ${toPersianDigits(lossesP1 + lossesP2)} بازی)`
        : `Main loser: ${match.player1} (${lossesP1} losses)`;
    } else if (lossesP2 > lossesP1) {
      matchLoserName = match.player2;
      matchWinnerName = match.player1;
      defaultCustomer = match.player2;
      matchLoserNote = isFa
        ? `بازنده اصلی با بیشترین باخت: ${match.player2} (${toPersianDigits(lossesP2)} باخت از ${toPersianDigits(lossesP1 + lossesP2)} بازی)`
        : `Main loser: ${match.player2} (${lossesP2} losses)`;
    } else {
      defaultCustomer = `${match.player1} و ${match.player2}`;
      matchLoserNote = isFa
        ? `تعداد باخت‌ها برابر است (${toPersianDigits(lossesP1)} - ${toPersianDigits(lossesP2)})`
        : `Tied losses (${lossesP1} - ${lossesP2})`;
    }
  }

  const [activeCustomerName, setActiveCustomerName] = useState<string>(defaultCustomer);
  const [discount, setDiscount] = useState<number>(0);
  const [includeOvertime, setIncludeOvertime] = useState<boolean>(false);
  const [paymentMethod, setPaymentMethod] = useState<'pos' | 'cash' | 'debt'>('pos');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(() => {
    const existing = customers.find(
      (c) => c.name.toLowerCase() === defaultCustomer.toLowerCase()
    );
    return existing ? existing.id : customers[0]?.id || '';
  });
  const [note, setNote] = useState(matchLoserNote ? matchLoserNote : '');

  const billedStationCost = hasPrepaidOvertime
    ? includeOvertime
      ? bill.totalStationCost
      : bill.initialPrepaidAmount
    : bill.totalStationCost;

  // Discount calculation
  const safeDiscount = Math.max(0, discount || 0);
  const finalPayable = Math.max(0, billedStationCost + bill.totalBuffetCost - safeDiscount);

  const handlePrint = () => {
    window.print();
  };

  const handleCheckout = () => {
    onConfirmCheckout({
      stationId: station.id,
      discount: safeDiscount,
      paymentMethod,
      customerId: paymentMethod === 'debt' ? selectedCustomerId : undefined,
      customerName: activeCustomerName,
      note: note.trim() || (matchLoserNote ? matchLoserNote : undefined),
      stationCost: billedStationCost,
      overtimeCost: hasPrepaidOvertime ? bill.overtimeCost : undefined,
      overtimeIncluded: hasPrepaidOvertime ? includeOvertime : undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/85 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-slate-50 dark:bg-[var(--app-sidebar)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/15 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {isFa ? `فاکتور نهایی و تسویه: ${station.name}` : `Invoice: ${station.name}`}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFa ? 'محاسبه دقیق زمان، دسته‌ها و بوفه' : 'Itemized billing & checkout'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body / Scrollable */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Match Loser Notification Banner */}
          {match && (
            <div className="p-3.5 bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-950/40 dark:to-indigo-950/30 border border-purple-300 dark:border-purple-500/50 rounded-xl space-y-1.5 animate-in fade-in">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                  <Trophy className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                  <span>{isFa ? 'نتیجه باخت‌حساب مسابقه:' : 'Tournament Loser:'}</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {match.player1} ({toPersianDigits(match.score1 || 0)}) VS ({toPersianDigits(match.score2 || 0)}) {match.player2}
                </span>
              </div>
              <div className="text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-1">
                <span>{isFa ? 'حساب به نام بازنده با بیشترین باخت زده شد:' : 'Billed to Loser with Most Losses:'}</span>
                <strong className="text-rose-900 dark:text-white bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 rounded border border-rose-300 dark:border-rose-800/80">
                  {matchLoserName || defaultCustomer}
                </strong>
              </div>
            </div>
          )}

          {/* Prepaid Overtime Prompt (Default: Exclude Overtime) */}
          {hasPrepaidOvertime && (
            <div className="p-3.5 bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700/60 rounded-xl space-y-2.5 animate-in fade-in">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 text-xs font-bold text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div>
                      {isFa
                        ? 'ایستگاه پس از پایان زمان پیش‌پرداخت ادامه داشته است'
                        : 'Session continued past prepaid time'}
                    </div>
                    <p className="text-[11px] font-normal text-amber-700 dark:text-amber-300/90 mt-0.5 tabular-nums">
                      {isFa
                        ? `مبلغ پیش‌پرداخت اولیه: ${formatCurrency(bill.initialPrepaidAmount, lang)} · مبلغ اضافه‌حساب خارج از تایم: ${formatCurrency(bill.overtimeCost, lang)}`
                        : `Initial Prepaid: ${formatCurrency(bill.initialPrepaidAmount, lang)} · Overtime: ${formatCurrency(bill.overtimeCost, lang)}`}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIncludeOvertime(false)}
                  className={`p-2 rounded-xl text-xs font-semibold border text-start transition-all ${
                    !includeOvertime
                      ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-amber-200 dark:border-slate-700 hover:border-emerald-400'
                  }`}
                >
                  <div>{isFa ? 'عدم لحاظ اضافه‌حساب (پیش‌فرض)' : 'Exclude Overtime (Default)'}</div>
                  <div className={`text-[10px] font-mono tabular-nums mt-0.5 ${!includeOvertime ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'}`}>
                    {formatCurrency(bill.initialPrepaidAmount, lang)}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIncludeOvertime(true)}
                  className={`p-2 rounded-xl text-xs font-semibold border text-start transition-all ${
                    includeOvertime
                      ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-amber-200 dark:border-slate-700 hover:border-rose-400'
                  }`}
                >
                  <div>{isFa ? 'لحاظ کردن اضافه‌حساب' : 'Include Overtime Charge'}</div>
                  <div className={`text-[10px] font-mono tabular-nums mt-0.5 ${includeOvertime ? 'text-rose-100' : 'text-slate-500 dark:text-slate-400'}`}>
                    {formatCurrency(bill.totalStationCost, lang)} (+{formatCurrency(bill.overtimeCost, lang)})
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Printable Area Target */}
          <div id="printable-receipt" className="bg-slate-50 dark:bg-[var(--app-inset)] p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            {/* Header / Receipt Info */}
            <div className="text-center border-b border-dashed border-slate-300 dark:border-slate-700/80 pb-3">
              <h4 className="font-black text-base text-slate-900 dark:text-white tracking-wide">
                {shopName.trim() || (isFa ? 'مدیریت گیم‌نت' : 'GameNet Manager')}
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {isFa ? 'رسید خدمات ایستگاه و بوفه' : 'Service & Buffet Receipt'}
              </p>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-1">
                {formatPersianDateTime(Date.now())}
              </div>
            </div>

            {/* Customer & Station Details */}
            <div className="grid grid-cols-2 gap-2 text-xs py-1">
              <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                <User className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-slate-500 dark:text-slate-400">{isFa ? 'طرف حساب:' : 'Customer:'}</span>
                <span className="font-semibold text-slate-900 dark:text-white">{activeCustomerName}</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 justify-end font-mono tabular-nums">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-slate-500 dark:text-slate-400">{isFa ? 'مدت بازی:' : 'Duration:'}</span>
                <span className="font-bold text-indigo-600 dark:text-indigo-400">{formatDuration(bill.elapsedSeconds, lang)}</span>
              </div>
            </div>

            {/* Station Gamepad Rounds Breakdown */}
            <div className="border-t border-dashed border-slate-200 dark:border-slate-800 pt-2.5 space-y-1.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Gamepad className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                <span>{isFa ? 'ریز هزینه زمان و دسته‌ها:' : 'Station Time Breakdown:'}</span>
              </div>
              <div className="space-y-1 text-xs">
                {bill.roundsBreakdown.map((round, idx) => (
                  <div key={idx} className="flex items-center justify-between text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900/50 border border-slate-200/70 dark:border-transparent p-1.5 rounded-lg">
                    <span className="text-[11px] tabular-nums">
                      {isFa
                        ? `${toPersianDigits(round.pads)} دسته (${formatDuration(round.durationSec, lang)})`
                        : `${round.pads} Pads (${formatDuration(round.durationSec, lang)})`}
                    </span>
                    <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-200">
                      {formatCurrency(round.cost, lang)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Buffet Orders Breakdown (if any) */}
            {station.sessionBuffetOrders && station.sessionBuffetOrders.length > 0 && (
              <div className="border-t border-dashed border-slate-200 dark:border-slate-800 pt-2.5 space-y-1.5">
                <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                  <Coffee className="w-3.5 h-3.5" />
                  <span>{isFa ? 'سفارشات بوفه و بار:' : 'Buffet Orders:'}</span>
                </div>
                <div className="space-y-1 text-xs">
                  {station.sessionBuffetOrders.map((item) => (
                    <div key={item.id} className="flex items-center justify-between text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900/50 border border-slate-200/70 dark:border-transparent p-1.5 rounded-lg">
                      <span className="text-[11px] tabular-nums">
                        {item.name} × {isFa ? toPersianDigits(item.quantity) : item.quantity}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                        {formatCurrency(item.price * item.quantity, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Match info & per-round breakdown on invoice & print */}
            {match && (
              <div className="border-t border-dashed border-slate-200 dark:border-slate-800 pt-2.5 space-y-2">
                <div className="text-xs text-purple-800 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-800/40 p-2.5 rounded-lg space-y-1.5">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                      <span>{isFa ? 'مسابقه باخت‌حساب:' : 'Match:'} {match.player1} VS {match.player2}</span>
                    </span>
                    <span className="font-mono tabular-nums font-bold">
                      ({toPersianDigits(match.score1 || 0)} - {toPersianDigits(match.score2 || 0)})
                    </span>
                  </div>

                  {/* Per-Round Breakdown Table */}
                  {match.rounds && match.rounds.length > 0 && (
                    <div className="pt-1.5 border-t border-purple-200 dark:border-purple-800/40 space-y-1">
                      <div className="text-[11px] text-purple-700 dark:text-purple-200/90 font-semibold">
                        {isFa ? 'جزئیات راند به راند (مدت، هزینه و بازنده):' : 'Round-by-Round Details:'}
                      </div>
                      <div className="space-y-1">
                        {match.rounds.map((r) => {
                          const loserName = r.loser === 'player1' ? match.player1 : match.player2;
                          const roundSec =
                            r.durationSec ??
                            (match.rounds.length > 0 ? Math.round(bill.elapsedSeconds / match.rounds.length) : 0);
                          const roundCost =
                            r.cost ??
                            (match.rounds.length > 0 ? Math.round(bill.totalStationCost / match.rounds.length) : 0);
                          return (
                            <div
                              key={r.roundNumber}
                              className="flex items-center justify-between text-[11px] bg-white dark:bg-slate-950/60 px-2 py-1.5 rounded-md border border-purple-200 dark:border-purple-900/30"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono tabular-nums font-bold text-purple-700 dark:text-purple-300">
                                  {isFa ? `راند ${toPersianDigits(r.roundNumber)}` : `R${r.roundNumber}`}
                                </span>
                                <span className="text-rose-600 dark:text-rose-300 font-medium">
                                  {isFa ? `بازنده: ${loserName}` : `Loser: ${loserName}`}
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5 font-mono tabular-nums">
                                <span className="text-slate-500 dark:text-slate-400">{formatDuration(roundSec, lang)}</span>
                                <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                                  {formatCurrency(roundCost, lang)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Remaining uncounted time if final round was skipped */}
                      {(() => {
                        const accountedSec = match.rounds.reduce((sum, r) => sum + (r.durationSec ?? 0), 0);
                        const accountedCost = match.rounds.reduce((sum, r) => sum + (r.cost ?? 0), 0);
                        const hasExact = match.rounds.every((r) => typeof r.durationSec === 'number');
                        const extraSec = hasExact ? Math.max(0, bill.elapsedSeconds - accountedSec) : 0;
                        const extraCost = hasExact ? Math.max(0, bill.totalStationCost - accountedCost) : 0;
                        if (extraSec > 5 || extraCost > 0) {
                          return (
                            <div className="flex items-center justify-between text-[11px] bg-white/80 dark:bg-slate-900/50 px-2 py-1 rounded-md text-slate-600 dark:text-slate-400">
                              <span>{isFa ? 'دست ناتمام پایانی (محاسبه نشده در باخت):' : 'Incomplete Final Hand:'}</span>
                              <div className="flex items-center gap-2.5 font-mono tabular-nums">
                                <span>{formatDuration(extraSec, lang)}</span>
                                <span className="text-slate-800 dark:text-slate-300">{formatCurrency(extraCost, lang)}</span>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      })()}
                    </div>
                  )}

                  {matchLoserName && (
                    <div className="text-[11px] text-rose-700 dark:text-rose-300 pt-1 border-t border-purple-200 dark:border-purple-800/40">
                      {isFa ? `طرف حساب بر اساس بیشترین باخت: ${matchLoserName}` : `Billed to loser: ${matchLoserName}`}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Calculations & Totals */}
            <div className="border-t border-slate-200 dark:border-slate-700 pt-2 space-y-1.5 text-xs">
              {hasPrepaidOvertime && (
                <>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>{isFa ? 'پیش‌پرداخت اولیه:' : 'Initial Prepaid:'}</span>
                    <span className="font-mono tabular-nums">{formatCurrency(bill.initialPrepaidAmount, lang)}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>
                      {isFa
                        ? `اضافه‌حساب پس از پایان تایم (${includeOvertime ? 'لحاظ شده' : 'عدم لحاظ'}):`
                        : `Overtime (${includeOvertime ? 'Included' : 'Waived'}):`}
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        includeOvertime ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'line-through text-slate-400'
                      }`}
                    >
                      {formatCurrency(bill.overtimeCost, lang)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>{isFa ? 'جمع هزینه بازی:' : 'Station Subtotal:'}</span>
                <span className="font-mono tabular-nums">{formatCurrency(billedStationCost, lang)}</span>
              </div>
              {bill.totalBuffetCost > 0 && (
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>{isFa ? 'جمع سفارش بوفه:' : 'Buffet Subtotal:'}</span>
                  <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">{formatCurrency(bill.totalBuffetCost, lang)}</span>
                </div>
              )}
              {safeDiscount > 0 && (
                <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                  <span>{isFa ? 'تخفیف اعمال شده:' : 'Discount:'}</span>
                  <span className="font-mono tabular-nums">- {formatCurrency(safeDiscount, lang)}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-sm font-bold text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-700">
                <span>{isFa ? 'مبلغ نهایی قابل پرداخت:' : 'Grand Total Due:'}</span>
                <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400 text-lg">
                  {formatCurrency(finalPayable, lang)}
                </span>
              </div>
            </div>
          </div>

          {/* Discount Input & Payment Selection */}
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Customer Name field */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                    <span>{isFa ? 'نام طرف حساب / پرداخت‌کننده:' : 'Debtor / Payer Name:'}</span>
                  </label>
                  {customers.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        const picked = customers.find((c) => c.id === e.target.value);
                        if (picked) {
                          setActiveCustomerName(picked.name);
                          setSelectedCustomerId(picked.id);
                        }
                      }}
                      className="px-2 py-0.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-[10px] text-indigo-700 dark:text-indigo-300 focus:outline-none max-w-[130px]"
                    >
                      <option value="">{isFa ? 'از دفتر مشتریان...' : 'From ledger...'}</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <input
                  type="text"
                  value={activeCustomerName}
                  onChange={(e) => setActiveCustomerName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              {/* Discount Field */}
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1">
                  <Tag className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400" />
                  <span>{isFa ? 'تخفیف دستی (تومان):' : 'Discount (Tomans):'}</span>
                </label>
                <input
                  type="number"
                  value={discount || ''}
                  onChange={(e) => setDiscount(Number(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Note Field */}
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 mb-1">
                <span>{isFa ? 'یادداشت یا توضیحات فاکتور:' : 'Notes / Remarks:'}</span>
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={isFa ? 'مثال: شماره پیگیری، باخت فیفا...' : 'Optional notes'}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {isFa ? 'روش دریافت و پرداخت:' : 'Payment Method:'}
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('pos')}
                  className={`p-2.5 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition-all ${
                    paymentMethod === 'pos'
                      ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-900/20 dark:shadow-indigo-900/40'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>{isFa ? 'کارتخوان (POS)' : 'Card (POS)'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`p-2.5 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition-all ${
                    paymentMethod === 'cash'
                      ? 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-900/20 dark:shadow-emerald-900/40'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Banknote className="w-4 h-4" />
                  <span>{isFa ? 'نقد' : 'Cash'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentMethod('debt')}
                  className={`p-2.5 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition-all ${
                    paymentMethod === 'debt'
                      ? 'bg-rose-600 text-white border-rose-500 shadow-md shadow-rose-900/20 dark:shadow-rose-900/40'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{isFa ? 'حساب دفتری (نسیه)' : 'Debt Ledger'}</span>
                </button>
              </div>

              {/* If Debt Ledger selected, pick customer account */}
              {paymentMethod === 'debt' && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-xl space-y-2 mt-2 animate-in fade-in">
                  <div className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                    {isFa ? 'انتخاب حساب دفتری مشتری جهت ثبت بدهی:' : 'Select Customer Account to bill debt:'}
                  </div>
                  <select
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800/50 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone}) - {isFa ? `بدهی فعلی: ${formatCurrency(c.balance, lang)}` : `Debt: ${formatCurrency(c.balance, lang)}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 dark:bg-[var(--app-sidebar)] border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handlePrint}
            className="py-2.5 px-4 rounded-xl text-xs font-medium bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 flex items-center gap-2 transition-colors"
          >
            <Printer className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            <span>{isFa ? 'چاپ فیش حرارتی' : 'Print Thermal Receipt'}</span>
          </button>

          <button
            type="button"
            onClick={handleCheckout}
            className="flex-1 py-2.5 px-4 rounded-xl font-bold text-sm bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-950/20 dark:shadow-emerald-950/40 flex items-center justify-center gap-2 transition-all"
          >
            <CheckCircle2 className="w-4 h-4 ml-0.5" />
            <span>{isFa ? 'ثبت قطعی تسویه و آزادسازی ایستگاه' : 'Confirm Payment & Free Station'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
