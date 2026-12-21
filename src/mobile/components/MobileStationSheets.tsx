import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Plus,
  Minus,
  Trash2,
  ArrowLeftRight,
  Trophy,
  Banknote,
  CreditCard,
  BookOpen,
  AlertTriangle,
  Ban,
  CheckCircle2,
} from 'lucide-react';
import { BuffetItem, CustomerAccount, Station, StationMatchInfo } from '../../types';
import { calculateCurrentStationBill, getStationHourlyRate } from '../../utils/billing';
import { formatCurrency, formatDuration, toPersianDigits } from '../../utils/formatters';
import { BottomSheet } from './BottomSheet';
import { parseLooseDigits } from '../utils/mobileHelpers';

/* ───────────────────── 1. START SESSION SHEET ───────────────────── */
interface StartSessionSheetProps {
  station: Station | null;
  customers: CustomerAccount[];
  lang: 'fa' | 'en';
  onClose: () => void;
  onStart: (
    station: Station,
    options: {
      mode: 'incremental' | 'prepaid';
      customerName: string;
      customerPhone?: string;
      controllersCount: number;
      prepaidAmount: number;
      targetMinutes?: number;
      matchInfo?: StationMatchInfo;
    }
  ) => void;
}

export const StartSessionSheet: React.FC<StartSessionSheetProps> = ({
  station,
  customers,
  lang,
  onClose,
  onStart,
}) => {
  const [mode, setMode] = useState<'incremental' | 'prepaid'>('incremental');
  const [customerName, setCustomerName] = useState('');
  const [controllersCount, setControllersCount] = useState(1);
  const [prepaidRaw, setPrepaidRaw] = useState('');
  const [minutesRaw, setMinutesRaw] = useState('');
  const [isVersus, setIsVersus] = useState(false);
  const [player1, setPlayer1] = useState('');
  const [player2, setPlayer2] = useState('');

  useEffect(() => {
    if (station) {
      setMode('incremental');
      setCustomerName('');
      setControllersCount(1);
      setPrepaidRaw('');
      setMinutesRaw('');
      setIsVersus(false);
      setPlayer1('');
      setPlayer2('');
    }
  }, [station]);

  const isConsole = station ? station.category === 'console' || station.category === 'ps5' : false;
  const hourlyRate = station ? getStationHourlyRate(station, controllersCount) : 0;

  const prepaidAmountNum = parseLooseDigits(prepaidRaw);
  const minutesNum = parseLooseDigits(minutesRaw);

  const computedPrepaidAmount =
    prepaidAmountNum > 0
      ? prepaidAmountNum
      : minutesNum > 0 && hourlyRate > 0
        ? Math.round((minutesNum / 60) * hourlyRate)
        : 0;

  const matchingCustomers = useMemo(() => {
    const q = customerName.trim().toLowerCase();
    if (!q) return customers.slice(0, 5);
    return customers.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)).slice(0, 5);
  }, [customerName, customers]);

  const handleToggleVersus = () => {
    const next = !isVersus;
    setIsVersus(next);
    if (next && isConsole) {
      setControllersCount(2);
    } else if (!next && isConsole) {
      setControllersCount(1);
    }
  };

  const handleSubmit = () => {
    if (!station) return;
    if (mode === 'prepaid' && computedPrepaidAmount <= 0) return;

    const p1 = player1.trim() || (lang === 'fa' ? 'بازیکن ۱' : 'Player 1');
    const p2 = player2.trim() || (lang === 'fa' ? 'بازیکن ۲' : 'Player 2');
    const finalName = isVersus ? `${p1} vs ${p2}` : customerName.trim();
    const matchedCust = customers.find((c) => c.name.trim() === finalName);

    onStart(station, {
      mode,
      customerName: finalName,
      customerPhone: matchedCust?.phone,
      controllersCount: isConsole ? controllersCount : 1,
      prepaidAmount: mode === 'prepaid' ? computedPrepaidAmount : 0,
      targetMinutes: mode === 'prepaid' && minutesNum > 0 ? minutesNum : undefined,
      matchInfo: isVersus
        ? {
            player1: p1,
            player2: p2,
            score1: 0,
            score2: 0,
            currentRound: 1,
            rounds: [],
            loserPayer: 'player2',
          }
        : undefined,
    });
    onClose();
  };

  return (
    <BottomSheet
      open={Boolean(station)}
      onClose={onClose}
      title={station ? (lang === 'fa' ? `شروع ${station.name}` : `Start ${station.name}`) : ''}
      subtitle={station ? `${formatCurrency(hourlyRate, lang)} / ${lang === 'fa' ? 'ساعت' : 'hour'}` : ''}
      footer={
        <button
          type="button"
          disabled={mode === 'prepaid' && computedPrepaidAmount <= 0}
          onClick={handleSubmit}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-sm font-bold text-white transition-colors"
        >
          <Play className="h-4 w-4 fill-current" />
          <span>{lang === 'fa' ? 'شروع و فعال‌سازی تایمر' : 'Start Timer'}</span>
        </button>
      }
    >
      <div className="space-y-4">
        {/* Billing mode */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setMode('incremental')}
            className={`h-11 rounded-xl border text-xs font-bold transition-colors ${
              mode === 'incremental'
                ? 'border-indigo-500 bg-indigo-600 text-white'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300'
            }`}
          >
            {lang === 'fa' ? 'تایم آزاد (افزایشی)' : 'Open Time'}
          </button>
          <button
            type="button"
            onClick={() => setMode('prepaid')}
            className={`h-11 rounded-xl border text-xs font-bold transition-colors ${
              mode === 'prepaid'
                ? 'border-cyan-500 bg-cyan-600 text-white'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300'
            }`}
          >
            {lang === 'fa' ? 'پیش‌پرداخت (شارژی)' : 'Prepaid'}
          </button>
        </div>

        {/* Versus Match Toggle */}
        <button
          type="button"
          onClick={handleToggleVersus}
          className={`flex h-11 w-full items-center justify-between rounded-xl border px-3.5 text-xs font-bold transition-colors ${
            isVersus
              ? 'border-fuchsia-500/60 bg-fuchsia-500/12 text-fuchsia-600 dark:text-fuchsia-300'
              : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300'
          }`}
        >
          <span className="flex items-center gap-2">
            <Trophy className="h-4 w-4" />
            {lang === 'fa' ? 'حالت باخت‌حساب (مسابقه دو نفره)' : 'Versus Match Mode'}
          </span>
          <span>{isVersus ? (lang === 'fa' ? 'فعال' : 'ON') : lang === 'fa' ? 'خاموش' : 'OFF'}</span>
        </button>

        {/* Controllers count (Consoles) */}
        {isConsole && (
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {lang === 'fa' ? 'تعداد دسته' : 'Controllers'}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((pad) => (
                <button
                  key={pad}
                  type="button"
                  onClick={() => setControllersCount(pad)}
                  className={`h-11 rounded-xl border text-sm font-bold tabular-nums transition-colors ${
                    controllersCount === pad
                      ? 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {lang === 'fa' ? toPersianDigits(pad) : pad}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Versus players OR Customer name */}
        {isVersus ? (
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'fa' ? 'بازیکن ۱' : 'Player 1'}
              </label>
              <input
                type="text"
                value={player1}
                onChange={(e) => setPlayer1(e.target.value)}
                placeholder={lang === 'fa' ? 'مثلاً علی' : 'e.g. Ali'}
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                {lang === 'fa' ? 'بازیکن ۲' : 'Player 2'}
              </label>
              <input
                type="text"
                value={player2}
                onChange={(e) => setPlayer2(e.target.value)}
                placeholder={lang === 'fa' ? 'مثلاً رضا' : 'e.g. Reza'}
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        ) : (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {lang === 'fa' ? 'نام مشتری (اختیاری)' : 'Customer Name (Optional)'}
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={lang === 'fa' ? 'جستجو یا تایپ نام مشتری...' : 'Search or type customer...'}
              className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
            {matchingCustomers.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {matchingCustomers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCustomerName(c.name)}
                    className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Prepaid fields (unrestricted input) */}
        {mode === 'prepaid' && (
          <div className="space-y-3 rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                  {lang === 'fa' ? 'مبلغ پیش‌پرداخت (تومان)' : 'Amount (Tomans)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={prepaidRaw}
                  onChange={(e) => {
                    setPrepaidRaw(e.target.value);
                    if (e.target.value) setMinutesRaw('');
                  }}
                  placeholder={lang === 'fa' ? 'مثلاً ۵۰۰۰۰' : 'e.g. 50000'}
                  className="h-11 w-full rounded-xl border border-cyan-500/30 bg-white dark:bg-[#090d18] px-3 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:border-cyan-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                  {lang === 'fa' ? 'یا مدت (دقیقه)' : 'Or Minutes'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={minutesRaw}
                  onChange={(e) => {
                    setMinutesRaw(e.target.value);
                    if (e.target.value) setPrepaidRaw('');
                  }}
                  placeholder={lang === 'fa' ? 'مثلاً ۶۰' : 'e.g. 60'}
                  className="h-11 w-full rounded-xl border border-cyan-500/30 bg-white dark:bg-[#090d18] px-3 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:border-cyan-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[30000, 50000, 100000, 150000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setPrepaidRaw(String(amt));
                    setMinutesRaw('');
                  }}
                  className="h-9 rounded-lg border border-cyan-500/30 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300 tabular-nums"
                >
                  {formatCurrency(amt, lang)}
                </button>
              ))}
            </div>

            {computedPrepaidAmount > 0 && hourlyRate > 0 && (
              <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {lang === 'fa'
                  ? `معادل حدود ${toPersianDigits(Math.round((computedPrepaidAmount / hourlyRate) * 60))} دقیقه · ${formatCurrency(computedPrepaidAmount, lang)}`
                  : `≈ ${Math.round((computedPrepaidAmount / hourlyRate) * 60)} min · ${formatCurrency(computedPrepaidAmount, lang)}`}
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};

/* ───────────────────── 2. EXTEND PREPAID SHEET ───────────────────── */
interface ExtendPrepaidSheetProps {
  station: Station | null;
  now: number;
  lang: 'fa' | 'en';
  onClose: () => void;
  onExtend: (station: Station, addedAmount: number) => void;
}

export const ExtendPrepaidSheet: React.FC<ExtendPrepaidSheetProps> = ({
  station,
  now,
  lang,
  onClose,
  onExtend,
}) => {
  const [amountRaw, setAmountRaw] = useState('');
  const [minutesRaw, setMinutesRaw] = useState('');

  useEffect(() => {
    setAmountRaw('');
    setMinutesRaw('');
  }, [station]);

  const bill = useMemo(() => (station ? calculateCurrentStationBill(station, now) : null), [station, now]);
  const hourlyRate = station ? getStationHourlyRate(station, station.controllersCount || 1) : 0;

  const addedAmount =
    parseLooseDigits(amountRaw) > 0
      ? parseLooseDigits(amountRaw)
      : parseLooseDigits(minutesRaw) > 0 && hourlyRate > 0
        ? Math.round((parseLooseDigits(minutesRaw) / 60) * hourlyRate)
        : 0;

  const overtime = bill?.overtimeCost || 0;
  const netAfterOvertime = addedAmount - overtime;

  return (
    <BottomSheet
      open={Boolean(station)}
      onClose={onClose}
      title={lang === 'fa' ? 'افزایش شارژ / زمان' : 'Extend Prepaid'}
      subtitle={station?.name}
      footer={
        <button
          type="button"
          disabled={addedAmount <= 0}
          onClick={() => {
            if (!station || addedAmount <= 0) return;
            onExtend(station, addedAmount);
            onClose();
          }}
          className="h-12 w-full rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-sm font-bold text-white"
        >
          {lang === 'fa' ? 'اعمال افزایش شارژ' : 'Apply Top-Up'}
        </button>
      }
    >
      <div className="space-y-4">
        {bill && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] p-3 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{lang === 'fa' ? 'اعتبار اولیه:' : 'Initial:'}</span>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(bill.initialPrepaidAmount, lang)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{lang === 'fa' ? 'مصرف‌شده:' : 'Used:'}</span>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(bill.totalStationCost, lang)}
              </span>
            </div>
            {overtime > 0 && (
              <div className="flex justify-between text-rose-500 font-bold">
                <span>{lang === 'fa' ? 'مبلغ خارج از تایم (کسر می‌شود):' : 'Overtime (deducted):'}</span>
                <span className="tabular-nums">{formatCurrency(overtime, lang)}</span>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {lang === 'fa' ? 'مبلغ افزایش (دلخواه)' : 'Added Amount'}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={amountRaw}
              onChange={(e) => {
                setAmountRaw(e.target.value);
                if (e.target.value) setMinutesRaw('');
              }}
              placeholder={lang === 'fa' ? 'تومان' : 'Tomans'}
              className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090d18] px-3 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:border-cyan-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {lang === 'fa' ? 'یا دقیقه اضافی' : 'Or Added Min'}
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={minutesRaw}
              onChange={(e) => {
                setMinutesRaw(e.target.value);
                if (e.target.value) setAmountRaw('');
              }}
              placeholder={lang === 'fa' ? 'دقیقه' : 'Minutes'}
              className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090d18] px-3 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[20000, 50000, 100000].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                setAmountRaw(String(v));
                setMinutesRaw('');
              }}
              className="h-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 px-3 text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums"
            >
              +{formatCurrency(v, lang)}
            </button>
          ))}
        </div>

        {addedAmount > 0 && overtime > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="tabular-nums">
              {netAfterOvertime >= 0
                ? lang === 'fa'
                  ? `پس از کسر ${formatCurrency(overtime, lang)} اضافه تایم، اعتبار خالص باقی‌مانده: ${formatCurrency(netAfterOvertime, lang)}`
                  : `After deducting ${formatCurrency(overtime, lang)} overtime, net credit left: ${formatCurrency(netAfterOvertime, lang)}`
                : lang === 'fa'
                  ? `مبلغ اضافه‌شده از بدهی اضافه تایم کمتر است (${formatCurrency(Math.abs(netAfterOvertime), lang)} کسر).`
                  : `Top-up is less than overtime owed (${formatCurrency(Math.abs(netAfterOvertime), lang)} short).`}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};

/* ───────────────────── 3. STATION BUFFET SHEET ───────────────────── */
interface StationBuffetSheetProps {
  station: Station | null;
  buffetItems: BuffetItem[];
  lang: 'fa' | 'en';
  onClose: () => void;
  onAddOrder: (station: Station, item: BuffetItem, quantity: number) => void;
  onRemoveOrder: (station: Station, orderId: string) => void;
}

export const StationBuffetSheet: React.FC<StationBuffetSheetProps> = ({
  station,
  buffetItems,
  lang,
  onClose,
  onAddOrder,
  onRemoveOrder,
}) => {
  const orders = station?.sessionBuffetOrders || [];
  const total = orders.reduce((s, o) => s + o.price * o.quantity, 0);

  return (
    <BottomSheet
      open={Boolean(station)}
      onClose={onClose}
      title={lang === 'fa' ? 'سفارش بوفه ایستگاه' : 'Station Buffet'}
      subtitle={station?.name}
      footer={
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{lang === 'fa' ? 'جمع بوفه:' : 'Buffet Total:'}</div>
            <div className="text-sm font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
              {formatCurrency(total, lang)}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl bg-slate-900 dark:bg-white px-5 text-sm font-bold text-white dark:text-slate-900"
          >
            {lang === 'fa' ? 'تأیید و بستن' : 'Done'}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Current orders */}
        {orders.length > 0 && (
          <div className="space-y-2 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3">
            <div className="text-xs font-bold text-amber-700 dark:text-amber-300">
              {lang === 'fa' ? 'ثبت‌شده برای این ایستگاه' : 'Current Orders'}
            </div>
            {orders.map((order) => (
              <div key={order.id} className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0 flex-1 truncate text-slate-800 dark:text-slate-200">
                  {order.name} × {lang === 'fa' ? toPersianDigits(order.quantity) : order.quantity}
                </div>
                <span className="shrink-0 font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                  {formatCurrency(order.price * order.quantity, lang)}
                </span>
                <button
                  type="button"
                  onClick={() => station && onRemoveOrder(station, order.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Catalog */}
        <div className="grid grid-cols-1 gap-2">
          {buffetItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => station && onAddOrder(station, item, 1)}
              className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 py-2 text-start hover:border-amber-500/50 transition-colors"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                  {lang === 'fa' ? item.name : item.nameEn || item.name}
                </div>
                <div className="text-xs text-amber-600 dark:text-amber-400 font-bold tabular-nums">
                  {formatCurrency(item.price, lang)}
                </div>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950">
                <Plus className="h-4 w-4" />
              </span>
            </button>
          ))}
        </div>
      </div>
    </BottomSheet>
  );
};

/* ───────────────────── 4. TRANSFER SHEET ───────────────────── */
interface TransferSheetProps {
  station: Station | null;
  allStations: Station[];
  lang: 'fa' | 'en';
  onClose: () => void;
  onTransfer: (source: Station, target: Station) => void;
}

export const TransferSheet: React.FC<TransferSheetProps> = ({
  station,
  allStations,
  lang,
  onClose,
  onTransfer,
}) => {
  const freeTargets = allStations.filter((s) => s.status === 'free' && s.id !== station?.id);

  return (
    <BottomSheet
      open={Boolean(station)}
      onClose={onClose}
      title={lang === 'fa' ? 'انتقال به ایستگاه آزاد' : 'Transfer Session'}
      subtitle={station?.name}
    >
      {freeTargets.length === 0 ? (
        <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {lang === 'fa' ? 'در حال حاضر ایستگاه آزادی وجود ندارد.' : 'No free stations available.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {freeTargets.map((target) => (
            <button
              key={target.id}
              type="button"
              onClick={() => {
                if (!station) return;
                onTransfer(station, target);
                onClose();
              }}
              className="flex min-h-[52px] items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3.5 text-sm font-bold text-slate-900 dark:text-white hover:border-indigo-500"
            >
              <span>{target.name}</span>
              <ArrowLeftRight className="h-4 w-4 text-indigo-500" />
            </button>
          ))}
        </div>
      )}
    </BottomSheet>
  );
};

/* ───────────────────── 5. MATCH ROUND SHEET ───────────────────── */
interface MatchRoundSheetProps {
  station: Station | null;
  lang: 'fa' | 'en';
  onClose: () => void;
  onRecordRound: (station: Station, loser: 'player1' | 'player2') => void;
}

export const MatchRoundSheet: React.FC<MatchRoundSheetProps> = ({
  station,
  lang,
  onClose,
  onRecordRound,
}) => {
  const m = station?.matchInfo;

  return (
    <BottomSheet
      open={Boolean(station && m)}
      onClose={onClose}
      title={lang === 'fa' ? 'ثبت نتیجه راند (باخت‌حساب)' : 'Record Round'}
      subtitle={m ? `${m.player1} (${toPersianDigits(m.score1)}) — ${m.player2} (${toPersianDigits(m.score2)})` : ''}
    >
      {m && station && (
        <div className="space-y-3">
          <div className="text-center text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fa' ? 'چه کسی این راند را باخت؟' : 'Who lost this round?'}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                onRecordRound(station, 'player1');
                onClose();
              }}
              className="flex min-h-[72px] flex-col items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-rose-600 dark:text-rose-300"
            >
              <span className="text-sm font-bold">{m.player1}</span>
              <span className="mt-1 text-[11px] opacity-80">{lang === 'fa' ? 'باخت ثبت شود' : 'Mark loser'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRecordRound(station, 'player2');
                onClose();
              }}
              className="flex min-h-[72px] flex-col items-center justify-center rounded-2xl border border-rose-500/40 bg-rose-500/10 p-3 text-rose-600 dark:text-rose-300"
            >
              <span className="text-sm font-bold">{m.player2}</span>
              <span className="mt-1 text-[11px] opacity-80">{lang === 'fa' ? 'باخت ثبت شود' : 'Mark loser'}</span>
            </button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
};

/* ───────────────────── 5B. END MATCH (LOSER-PAYS) SHEET ───────────────────── */
interface EndMatchSheetProps {
  station: Station | null;
  lang: 'fa' | 'en';
  onClose: () => void;
  onConfirmEndMatch: (stationId: string, outcome: 'player1_loss' | 'player2_loss' | 'skip') => void;
}

export const EndMatchSheet: React.FC<EndMatchSheetProps> = ({
  station,
  lang,
  onClose,
  onConfirmEndMatch,
}) => {
  const isFa = lang === 'fa';
  const match = station?.matchInfo;
  const [outcome, setOutcome] = useState<'player1_loss' | 'player2_loss' | 'skip'>('player1_loss');

  useEffect(() => {
    if (station) {
      setOutcome('player1_loss');
    }
  }, [station?.id]);

  const player1 = match?.player1 || (isFa ? 'بازیکن ۱' : 'Player 1');
  const player2 = match?.player2 || (isFa ? 'بازیکن ۲' : 'Player 2');
  const currentRound = match?.currentRound || 1;
  const score1 = match?.score1 || 0;
  const score2 = match?.score2 || 0;

  const previewScore1 = outcome === 'player2_loss' ? score1 + 1 : score1;
  const previewScore2 = outcome === 'player1_loss' ? score2 + 1 : score2;
  const lossesP1 = previewScore2;
  const lossesP2 = previewScore1;

  const projectedLoser =
    lossesP1 > lossesP2
      ? player1
      : lossesP2 > lossesP1
        ? player2
        : isFa
          ? 'تساوی در باخت‌ها'
          : 'Tied';

  return (
    <BottomSheet
      open={Boolean(station && match)}
      onClose={onClose}
      title={isFa ? 'پایان بازی و تعیین بازنده (باخت‌حساب)' : 'End Match & Determine Loser'}
      subtitle={
        match
          ? isFa
            ? `ثبت نتیجه آخرین دست (راند ${toPersianDigits(currentRound)}) و صدور فاکتور`
            : `Finalize round ${currentRound} and bill loser`
          : ''
      }
      footer={
        <button
          type="button"
          onClick={() => {
            if (!station) return;
            onConfirmEndMatch(station.id, outcome);
          }}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-sm font-bold text-white"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>{isFa ? 'تایید بازنده و صدور فاکتور' : 'Confirm Loser & View Invoice'}</span>
        </button>
      }
    >
      {station && match && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] p-3 text-center">
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              {isFa ? 'امتیازات ثبت‌شده قبل از راند آخر:' : 'Current Standings:'}
            </div>
            <div className="flex items-center justify-center gap-3 text-sm font-bold tabular-nums">
              <span className="text-indigo-600 dark:text-indigo-400">
                {player1}: {isFa ? toPersianDigits(score1) : score1} {isFa ? 'برد' : 'W'}
              </span>
              <span className="text-slate-400">-</span>
              <span className="text-purple-600 dark:text-purple-400">
                {player2}: {isFa ? toPersianDigits(score2) : score2} {isFa ? 'برد' : 'W'}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {isFa
                ? `نتیجه آخرین بازی (راند ${toPersianDigits(currentRound)}) چه شد؟`
                : `Outcome of final Round ${currentRound}:`}
            </div>

            <button
              type="button"
              onClick={() => setOutcome('player1_loss')}
              className={`w-full rounded-xl border p-3.5 text-start flex items-center justify-between transition-colors ${
                outcome === 'player1_loss'
                  ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-200 font-bold ring-1 ring-rose-500/40'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300'
              }`}
            >
              <span className="flex items-center gap-2 text-xs">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                {isFa ? `«${player1}» این دست را باخت` : `${player1} lost this round`}
              </span>
              <span className="text-[10px] text-rose-600 dark:text-rose-400">
                {isFa ? `+۱ باخت برای ${player1}` : '+1 Loss'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setOutcome('player2_loss')}
              className={`w-full rounded-xl border p-3.5 text-start flex items-center justify-between transition-colors ${
                outcome === 'player2_loss'
                  ? 'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-200 font-bold ring-1 ring-rose-500/40'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300'
              }`}
            >
              <span className="flex items-center gap-2 text-xs">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                {isFa ? `«${player2}» این دست را باخت` : `${player2} lost this round`}
              </span>
              <span className="text-[10px] text-rose-600 dark:text-rose-400">
                {isFa ? `+۱ باخت برای ${player2}` : '+1 Loss'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setOutcome('skip')}
              className={`w-full rounded-xl border p-3.5 text-start flex items-center justify-between transition-colors ${
                outcome === 'skip'
                  ? 'border-slate-500 bg-slate-200/80 dark:bg-slate-800 text-slate-900 dark:text-white font-bold ring-1 ring-slate-400/40'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400'
              }`}
            >
              <span className="flex items-center gap-2 text-xs">
                <Ban className="h-4 w-4 text-slate-400" />
                {isFa ? 'این دست ناتمام ماند (محاسبه نشود)' : 'Incomplete round (skip)'}
              </span>
              <span className="text-[10px] text-slate-500">
                {isFa ? 'فقط راندهای قبلی' : 'Previous only'}
              </span>
            </button>
          </div>

          <div className="rounded-xl border border-purple-500/40 bg-purple-500/10 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-purple-700 dark:text-purple-300">
                {isFa ? 'بازنده نهایی (طرف حساب):' : 'Final Payer (Loser):'}
              </span>
              <span className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-xs font-extrabold text-rose-700 dark:text-rose-300">
                {projectedLoser}
              </span>
            </div>
            <div className="flex justify-between border-t border-purple-500/20 pt-1.5 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
              <span>
                {player1}: {isFa ? toPersianDigits(lossesP1) : lossesP1} {isFa ? 'باخت' : 'L'}
              </span>
              <span>
                {player2}: {isFa ? toPersianDigits(lossesP2) : lossesP2} {isFa ? 'باخت' : 'L'}
              </span>
            </div>
          </div>
        </div>
      )}
    </BottomSheet>
  );
};

/* ───────────────────── 6. INVOICE / CHECKOUT SHEET ───────────────────── */
interface InvoiceSheetProps {
  station: Station | null;
  now: number;
  customers: CustomerAccount[];
  lang: 'fa' | 'en';
  onClose: () => void;
  onConfirmCheckout: (params: {
    station: Station;
    paymentMethod: 'pos' | 'cash' | 'debt';
    discount: number;
    customerName: string;
    customerId?: string;
    includeOvertime: boolean;
  }) => void;
}

export const InvoiceSheet: React.FC<InvoiceSheetProps> = ({
  station,
  now,
  customers,
  lang,
  onClose,
  onConfirmCheckout,
}) => {
  const [paymentMethod, setPaymentMethod] = useState<'pos' | 'cash' | 'debt'>('pos');
  const [discountRaw, setDiscountRaw] = useState('');
  const [includeOvertime, setIncludeOvertime] = useState(false); // Default OFF per user requirement
  const [customerName, setCustomerName] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | undefined>(undefined);

  const match = station?.matchInfo;
  const matchLoserInfo = useMemo(() => {
    if (!match) return null;
    const lossesP1 = match.score2 || 0;
    const lossesP2 = match.score1 || 0;
    const loserName =
      lossesP1 > lossesP2
        ? match.player1
        : lossesP2 > lossesP1
          ? match.player2
          : `${match.player1} و ${match.player2}`;
    const note =
      lossesP1 > lossesP2
        ? lang === 'fa'
          ? `بازنده اصلی با بیشترین باخت: ${match.player1} (${toPersianDigits(lossesP1)} باخت از ${toPersianDigits(lossesP1 + lossesP2)} بازی)`
          : `Main loser: ${match.player1} (${lossesP1} losses)`
        : lossesP2 > lossesP1
          ? lang === 'fa'
            ? `بازنده اصلی با بیشترین باخت: ${match.player2} (${toPersianDigits(lossesP2)} باخت از ${toPersianDigits(lossesP1 + lossesP2)} بازی)`
            : `Main loser: ${match.player2} (${lossesP2} losses)`
          : lang === 'fa'
            ? `تعداد باخت‌ها برابر است (${toPersianDigits(lossesP1)} - ${toPersianDigits(lossesP2)})`
            : `Tied losses (${lossesP1} - ${lossesP2})`;
    return { lossesP1, lossesP2, loserName, note };
  }, [match, lang]);

  useEffect(() => {
    if (station) {
      setPaymentMethod('pos');
      setDiscountRaw('');
      setIncludeOvertime(false);
      const defaultCustomer = matchLoserInfo?.loserName || station.customerName || '';
      setCustomerName(defaultCustomer);
      const matched = customers.find((c) => c.name.trim().toLowerCase() === defaultCustomer.trim().toLowerCase());
      setSelectedCustomerId(matched?.id);
    }
  }, [station, customers, matchLoserInfo]);

  const bill = useMemo(() => (station ? calculateCurrentStationBill(station, now) : null), [station, now]);
  const hasOvertime = Boolean(station?.mode === 'prepaid' && (bill?.overtimeCost || 0) > 0);

  const effectiveStationCost = bill
    ? hasOvertime && !includeOvertime
      ? Math.max(0, bill.totalStationCost - bill.overtimeCost)
      : bill.totalStationCost
    : 0;

  const discount = parseLooseDigits(discountRaw);
  const buffetCost = bill?.totalBuffetCost || 0;
  const finalAmount = Math.max(0, effectiveStationCost + buffetCost - discount);

  const canSubmit =
    Boolean(station) && (paymentMethod !== 'debt' || Boolean(selectedCustomerId || customerName.trim()));

  return (
    <BottomSheet
      open={Boolean(station && bill)}
      onClose={onClose}
      title={lang === 'fa' ? 'صدور فاکتور و تسویه' : 'Invoice & Checkout'}
      subtitle={station ? `${station.name} · ${formatDuration(bill?.elapsedSeconds || 0, lang)}` : ''}
      footer={
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => {
            if (!station) return;
            onConfirmCheckout({
              station,
              paymentMethod,
              discount,
              customerName: customerName.trim() || (lang === 'fa' ? 'مشتری حضوری' : 'Walk-in'),
              customerId: selectedCustomerId,
              includeOvertime,
            });
            onClose();
          }}
          className="h-12 w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-sm font-bold text-white"
        >
          {lang === 'fa'
            ? `تسویه و ثبت ${formatCurrency(finalAmount, lang)}`
            : `Complete · ${formatCurrency(finalAmount, lang)}`}
        </button>
      }
    >
      {station && bill && (
        <div className="space-y-4">
          {/* Loser-Pays Match Summary */}
          {match && matchLoserInfo && (
            <div className="rounded-xl border border-purple-500/40 bg-purple-500/10 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-purple-700 dark:text-purple-300">
                  <Trophy className="h-4 w-4 shrink-0" />
                  <span>
                    {lang === 'fa' ? 'فاکتور باخت‌حساب:' : 'Match:'} {match.player1} ({lang === 'fa' ? toPersianDigits(match.score1 || 0) : match.score1 || 0}) – ({lang === 'fa' ? toPersianDigits(match.score2 || 0) : match.score2 || 0}) {match.player2}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-white/70 dark:bg-slate-900/60 px-2.5 py-1.5 text-[11px]">
                <span className="text-slate-600 dark:text-slate-300">{matchLoserInfo.note}</span>
                <span className="font-extrabold text-rose-600 dark:text-rose-400 shrink-0 ms-2">
                  {matchLoserInfo.loserName}
                </span>
              </div>
              {match.rounds && match.rounds.length > 0 && (
                <div className="space-y-1 border-t border-purple-500/20 pt-2">
                  {match.rounds.map((r) => {
                    const loserLabel = r.loser === 'player1' ? match.player1 : match.player2;
                    return (
                      <div key={r.roundNumber} className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        <span>
                          {lang === 'fa' ? `راند ${toPersianDigits(r.roundNumber)}` : `Round ${r.roundNumber}`} ·{' '}
                          <span className="font-semibold text-rose-600 dark:text-rose-400">
                            {lang === 'fa' ? `بازنده: ${loserLabel}` : `Loser: ${loserLabel}`}
                          </span>
                        </span>
                        <span>
                          {typeof r.durationSec === 'number' ? formatDuration(r.durationSec, lang) : ''}
                          {typeof r.cost === 'number' ? ` · ${formatCurrency(r.cost, lang)}` : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Overtime decision (default OFF) */}
          {hasOvertime && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-500" />
                <div>
                  {lang === 'fa'
                    ? `این ایستگاه ${formatCurrency(bill.overtimeCost, lang)} اضافه حساب (خارج از تایم پیش‌پرداخت) دارد. در فاکتور لحاظ شود؟`
                    : `Prepaid overtime of ${formatCurrency(bill.overtimeCost, lang)} accrued. Include in invoice?`}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setIncludeOvertime(false)}
                  className={`h-10 rounded-xl text-xs font-bold border ${
                    !includeOvertime
                      ? 'border-amber-600 bg-amber-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lang === 'fa' ? 'عدم لحاظ (پیش‌فرض)' : 'Exclude (Default)'}
                </button>
                <button
                  type="button"
                  onClick={() => setIncludeOvertime(true)}
                  className={`h-10 rounded-xl text-xs font-bold border ${
                    includeOvertime
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lang === 'fa' ? 'لحاظ شود' : 'Include'}
                </button>
              </div>
            </div>
          )}

          {/* Breakdown */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] p-3 text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{lang === 'fa' ? 'هزینه بازی:' : 'Game cost:'}</span>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(effectiveStationCost, lang)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">{lang === 'fa' ? 'هزینه بوفه:' : 'Buffet:'}</span>
              <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                {formatCurrency(buffetCost, lang)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">{lang === 'fa' ? 'تخفیف (تومان):' : 'Discount:'}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setDiscountRaw(String(Math.max(0, discount - 5000)))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <input
                  type="text"
                  inputMode="numeric"
                  value={discountRaw}
                  onChange={(e) => setDiscountRaw(e.target.value)}
                  placeholder="0"
                  className="h-8 w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-center text-xs font-bold tabular-nums text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setDiscountRaw(String(discount + 5000))}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex justify-between text-sm font-extrabold">
              <span className="text-slate-900 dark:text-white">{lang === 'fa' ? 'مبلغ قابل پرداخت:' : 'Total Due:'}</span>
              <span className="text-indigo-600 dark:text-indigo-400 tabular-nums">
                {formatCurrency(finalAmount, lang)}
              </span>
            </div>
          </div>

          {/* Payment method */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'pos' as const, label: lang === 'fa' ? 'کارت‌خوان' : 'Card', icon: CreditCard },
              { id: 'cash' as const, label: lang === 'fa' ? 'نقدی' : 'Cash', icon: Banknote },
              { id: 'debt' as const, label: lang === 'fa' ? 'حساب دفتری' : 'Ledger', icon: BookOpen },
            ].map((m) => {
              const Icon = m.icon;
              const active = paymentMethod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id)}
                  className={`flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-bold transition-colors ${
                    active
                      ? m.id === 'debt'
                        ? 'border-rose-500 bg-rose-600 text-white'
                        : 'border-indigo-500 bg-indigo-600 text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{m.label}</span>
                </button>
              );
            })}
          </div>

          {/* Customer picker for debt / ledger */}
          {paymentMethod === 'debt' && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-rose-500">
                {lang === 'fa' ? 'انتخاب مشتری دفتر (الزامی)' : 'Select Ledger Customer'}
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setSelectedCustomerId(undefined);
                }}
                placeholder={lang === 'fa' ? 'نام مشتری...' : 'Customer name...'}
                className="h-11 w-full rounded-xl border border-rose-500/40 bg-white dark:bg-[#090d18] px-3 text-sm text-slate-900 dark:text-white focus:border-rose-500 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {customers
                  .filter((c) => !customerName.trim() || c.name.toLowerCase().includes(customerName.trim().toLowerCase()))
                  .slice(0, 6)
                  .map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCustomerName(c.name);
                        setSelectedCustomerId(c.id);
                      }}
                      className={`h-9 rounded-lg border px-2.5 text-xs font-semibold ${
                        selectedCustomerId === c.id
                          ? 'border-rose-500 bg-rose-500 text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
    </BottomSheet>
  );
};
