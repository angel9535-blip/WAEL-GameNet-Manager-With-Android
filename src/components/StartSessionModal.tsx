import React, { useState, useRef, useEffect } from 'react';
import { X, Play, Clock, User, Gamepad2, Award, Coins, BookOpen, ChevronDown, Check, Swords } from 'lucide-react';
import { Station, CustomerAccount, StationMatchInfo } from '../types';
import { formatCurrency, toPersianDigits, formatMinutesToText } from '../utils/formatters';
import { getStationHourlyRate } from '../utils/billing';

interface StartSessionModalProps {
  station: Station;
  customers: CustomerAccount[];
  onClose: () => void;
  onConfirmStart: (sessionConfig: {
    customerName: string;
    customerPhone?: string;
    controllersCount: number;
    mode: 'incremental' | 'prepaid';
    prepaidAmount: number;
    targetMinutes: number;
    matchInfo?: StationMatchInfo;
  }) => void;
  lang: 'fa' | 'en';
}

export const StartSessionModal: React.FC<StartSessionModalProps> = ({
  station,
  customers,
  onClose,
  onConfirmStart,
  lang,
}) => {
  const isFa = lang === 'fa';
  const isConsole = station.category === 'console' || station.category === 'ps5';

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [controllersCount, setControllersCount] = useState<number>(1);
  const [hasManualControllers, setHasManualControllers] = useState<boolean>(false);
  const [mode, setMode] = useState<'incremental' | 'prepaid'>('incremental');
  
  // Prepaid amount in Tomans
  const [prepaidAmount, setPrepaidAmount] = useState<number>(100000);
  const [targetMinutes, setTargetMinutes] = useState<number>(60);
  const [prepaidInputType, setPrepaidInputType] = useState<'amount' | 'time'>('amount');

  // Match / Versus mode (Player 1 comes from customerName at top; only opponent is entered below)
  const [isMatchMode, setIsMatchMode] = useState(false);
  const [opponentName, setOpponentName] = useState('');
  const [loserPayer] = useState<'player1' | 'player2' | 'split' | 'none'>('player1');

  // Customer ledger picker state (top field)
  const [dropdownMode, setDropdownMode] = useState<'closed' | 'search' | 'all'>('closed');
  const [selectedLedgerCustomerId, setSelectedLedgerCustomerId] = useState<string>('');

  // Opponent ledger picker state (versus mode field)
  const [opponentDropdownMode, setOpponentDropdownMode] = useState<'closed' | 'search' | 'all'>('closed');
  const [selectedOpponentLedgerId, setSelectedOpponentLedgerId] = useState<string>('');

  const customerPickerRef = useRef<HTMLDivElement | null>(null);
  const opponentPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (customerPickerRef.current && !customerPickerRef.current.contains(target)) {
        setDropdownMode('closed');
      }
      if (opponentPickerRef.current && !opponentPickerRef.current.contains(target)) {
        setOpponentDropdownMode('closed');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Customer autocomplete matches
  const customerMatches = customers.filter(
    (c) =>
      customerName.trim() &&
      (c.name.toLowerCase().includes(customerName.toLowerCase().trim()) ||
        c.phone.includes(customerName.trim()))
  );

  const visibleCustomers = dropdownMode === 'all' ? customers : customerMatches;

  const selectCustomer = (c: CustomerAccount) => {
    setCustomerName(c.name);
    setCustomerPhone(c.phone);
    setSelectedLedgerCustomerId(c.id);
    setDropdownMode('closed');
  };

  // Opponent autocomplete matches
  const opponentMatches = customers.filter(
    (c) =>
      opponentName.trim() &&
      (c.name.toLowerCase().includes(opponentName.toLowerCase().trim()) ||
        c.phone.includes(opponentName.trim()))
  );

  const visibleOpponents = opponentDropdownMode === 'all' ? customers : opponentMatches;

  const selectOpponent = (c: CustomerAccount) => {
    setOpponentName(c.name);
    setSelectedOpponentLedgerId(c.id);
    setOpponentDropdownMode('closed');
  };

  const hourlyRate = getStationHourlyRate(station, controllersCount);

  // Time calculated from prepaid amount
  const calculatedMinutesFromAmount = hourlyRate > 0 ? Math.max(0, Math.round((prepaidAmount / hourlyRate) * 60)) : 0;
  // Amount calculated from minutes
  const calculatedAmountFromMinutes = Math.round((targetMinutes / 60) * hourlyRate);

  const finalPrepaidAmount = prepaidInputType === 'amount' ? prepaidAmount : calculatedAmountFromMinutes;
  const finalTargetMinutes = prepaidInputType === 'amount' ? calculatedMinutesFromAmount : targetMinutes;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const primaryName = customerName.trim();
    const matchInfoData: StationMatchInfo | undefined = isMatchMode
      ? {
          player1: primaryName || (isFa ? 'بازیکن ۱' : 'Player 1'),
          player2: opponentName.trim() || (isFa ? 'بازیکن ۲' : 'Player 2'),
          score1: 0,
          score2: 0,
          currentRound: 1,
          rounds: [],
          loserPayer,
        }
      : undefined;

    onConfirmStart({
      customerName: primaryName || (isFa ? 'مشتری آزاد' : 'Guest'),
      customerPhone: customerPhone.trim() || undefined,
      controllersCount,
      mode,
      prepaidAmount: mode === 'prepaid' ? finalPrepaidAmount : 0,
      targetMinutes: mode === 'prepaid' ? finalTargetMinutes : 0,
      matchInfo: matchInfoData,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-slate-50 dark:bg-[var(--app-sidebar)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Play className="w-4 h-4 ml-0.5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">{station.name}</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFa ? 'تنظیمات و شروع بازی جدید' : 'Start new gaming session'}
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[82vh] overflow-y-auto">
          {/* Customer Name & Ledger Picker */}
          <div ref={customerPickerRef} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                <span>{isFa ? 'نام مشتری / بازیکن:' : 'Customer Name:'}</span>
              </label>

              {customers.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setOpponentDropdownMode('closed');
                    setDropdownMode((prev) => (prev === 'all' ? 'closed' : 'all'));
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
                    dropdownMode === 'all'
                      ? 'bg-indigo-600 text-white border-indigo-500'
                      : 'bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-300 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <BookOpen className="w-3 h-3" />
                  <span className="tabular-nums">
                    {isFa
                      ? `انتخاب از دفتر مشتریان (${toPersianDigits(customers.length)})`
                      : `From Ledger (${customers.length})`}
                  </span>
                  <ChevronDown className={`w-3 h-3 transition-transform ${dropdownMode === 'all' ? 'rotate-180' : ''}`} />
                </button>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                value={customerName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomerName(val);
                  setSelectedLedgerCustomerId('');
                  setCustomerPhone('');
                  setOpponentDropdownMode('closed');
                  setDropdownMode(val.trim() ? 'search' : 'closed');
                }}
                onFocus={() => {
                  setOpponentDropdownMode('closed');
                  if (!customerName.trim() && customers.length > 0) {
                    setDropdownMode('all');
                  } else if (customerMatches.length > 0) {
                    setDropdownMode('search');
                  }
                }}
                placeholder={isFa ? 'تایپ نام یا انتخاب از دفتر مشتریان...' : 'Type name or pick from ledger...'}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900/90 border border-slate-300 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
              />

              {/* Dropdown List (Search matches or Full Ledger list) */}
              {dropdownMode !== 'closed' && customers.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-[#0d1222] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-30 overflow-hidden max-h-52 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/80">
                  {visibleCustomers.length === 0 ? (
                    <div className="p-3 text-center text-[11px] text-slate-500">
                      {isFa ? 'مشتری‌ای با این نام در دفتر یافت نشد (به عنوان مشتری آزاد ثبت می‌شود)' : 'No match in ledger'}
                    </div>
                  ) : (
                    visibleCustomers.map((c) => {
                      const isPicked = selectedLedgerCustomerId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => selectCustomer(c)}
                          className={`w-full p-2.5 text-start text-xs hover:bg-slate-100 dark:hover:bg-slate-800/90 flex items-center justify-between transition-colors ${
                            isPicked
                              ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-900 dark:text-white'
                              : 'text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isPicked && <Check className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />}
                            <span className="font-semibold truncate">{c.name}</span>
                            {c.phone && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">{c.phone}</span>
                            )}
                          </div>
                          <span
                            className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded shrink-0 ${
                              c.balance > 0
                                ? 'bg-rose-500/15 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {c.balance > 0
                              ? isFa
                                ? `بدهی: ${formatCurrency(c.balance, lang)}`
                                : `Owes ${formatCurrency(c.balance, lang)}`
                              : isFa
                              ? 'تسویه'
                              : 'Settled'}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {selectedLedgerCustomerId && (
              <div className="flex items-center justify-between text-[11px] text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-500/30 px-2.5 py-1 rounded-lg">
                <span>
                  {isFa ? 'انتخاب‌شده از دفتر مشتریان' : 'Selected from ledger'}
                  {customerPhone ? ` (${customerPhone})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCustomerName('');
                    setCustomerPhone('');
                    setSelectedLedgerCustomerId('');
                  }}
                  className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  {isFa ? 'پاک کردن' : 'Clear'}
                </button>
              </div>
            )}
          </div>

          {/* Controllers Count (For Consoles) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Gamepad2 className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                <span>
                  {isConsole
                    ? isFa ? 'تعداد دسته‌های بازی (Controllers):' : 'Number of Gamepads:'
                    : isFa ? 'تعداد بازیکنان:' : 'Players Count:'}
                </span>
              </label>
              <span className="text-xs font-mono tabular-nums font-bold text-indigo-600 dark:text-indigo-400">
                {isFa
                  ? `تعرفه: ${formatCurrency(hourlyRate, lang)} / ساعت`
                  : `Rate: ${formatCurrency(hourlyRate, lang)}/hr`}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => {
                    setControllersCount(count);
                    setHasManualControllers(true);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-semibold font-mono tabular-nums transition-all border ${
                    controllersCount === count
                      ? 'bg-indigo-600 border-indigo-500 text-white shadow-md shadow-indigo-900/20 dark:shadow-indigo-900/40'
                      : 'bg-slate-50 dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {isFa ? `${toPersianDigits(count)} دسته` : `${count} Pads`}
                </button>
              ))}
            </div>
          </div>

          {/* Billing Mode (Incremental vs Prepaid/Time limit) */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800/80">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>{isFa ? 'نوع محاسبه تعرفه بازی:' : 'Billing Mode:'}</span>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('incremental')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all border ${
                  mode === 'incremental'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 border-emerald-500 text-white shadow-md'
                    : 'bg-slate-50 dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isFa ? 'زمان آزاد (بدون سقف)' : 'Open-Ended (Incremental)'}
              </button>

              <button
                type="button"
                onClick={() => setMode('prepaid')}
                className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all border ${
                  mode === 'prepaid'
                    ? 'bg-gradient-to-r from-amber-600 to-orange-600 border-amber-500 text-white shadow-md'
                    : 'bg-slate-50 dark:bg-slate-900/80 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isFa ? 'پیش‌پرداخت / شارژ اعتباری نزولی' : 'Prepaid (Decreasing)'}
              </button>
            </div>

            {/* Prepaid Mode Details */}
            {mode === 'prepaid' && (
              <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-slate-900/95 border border-amber-300 dark:border-amber-500/40 space-y-3 mt-2 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-amber-800 dark:text-amber-300 font-bold flex items-center gap-1">
                    <Coins className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>{isFa ? 'مبلغ پیش‌پرداخت (شارژ ریالی):' : 'Prepaid Amount:'}</span>
                  </span>
                  <div className="flex items-center gap-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPrepaidInputType('amount')}
                      className={`px-2 py-0.5 rounded ${prepaidInputType === 'amount' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-600 dark:text-slate-400'}`}
                    >
                      {isFa ? 'بر اساس مبلغ' : 'By Amount'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrepaidInputType('time')}
                      className={`px-2 py-0.5 rounded ${prepaidInputType === 'time' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-slate-600 dark:text-slate-400'}`}
                    >
                      {isFa ? 'بر اساس زمان' : 'By Time'}
                    </button>
                  </div>
                </div>

                {prepaidInputType === 'amount' ? (
                  <div className="space-y-2">
                    <input
                      type="number"
                      value={prepaidAmount || ''}
                      onChange={(e) => setPrepaidAmount(Number(e.target.value) || 0)}
                      placeholder="مثال: ۵۰,۰۰۰ تومان"
                      className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-amber-400 dark:border-amber-500/50 rounded-xl text-sm font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300 focus:outline-none"
                    />

                    {/* Quick Preset Buttons for Money */}
                    <div className="grid grid-cols-4 gap-1.5">
                      {[50000, 100000, 150000, 200000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setPrepaidAmount(amt)}
                          className={`py-1 text-xs font-mono tabular-nums font-medium rounded-lg border transition-all ${
                            prepaidAmount === amt
                              ? 'bg-amber-500 text-slate-950 font-bold border-amber-400'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          {isFa ? `${toPersianDigits(amt / 1000)}هزار` : `${amt / 1000}k`}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-1 border-t border-amber-200 dark:border-slate-800">
                      <span>{isFa ? 'معادل مدت زمان بازی:' : 'Calculated Duration:'}</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {formatMinutesToText(calculatedMinutesFromAmount, lang)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { labelFa: '۳۰ دقیقه', labelEn: '30m', mins: 30 },
                        { labelFa: '۱ ساعت', labelEn: '1h', mins: 60 },
                        { labelFa: '۱.۵ ساعت', labelEn: '1.5h', mins: 90 },
                        { labelFa: '۲ ساعت', labelEn: '2h', mins: 120 },
                      ].map((preset) => (
                        <button
                          key={preset.mins}
                          type="button"
                          onClick={() => setTargetMinutes(preset.mins)}
                          className={`py-1.5 text-xs font-medium rounded-lg border transition-all ${
                            targetMinutes === preset.mins
                              ? 'bg-amber-500 text-slate-950 font-bold border-amber-400'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {isFa ? preset.labelFa : preset.labelEn}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-1 border-t border-amber-200 dark:border-slate-800">
                      <span>{isFa ? 'مبلغ پیش‌پرداخت مورد نیاز:' : 'Required Prepaid Amount:'}</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {formatCurrency(calculatedAmountFromMinutes, lang)}
                      </span>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-amber-800/85 dark:text-amber-200/80 leading-relaxed">
                  {isFa
                    ? 'با شروع بازی، این مبلغ به صورت نزولی و ثانیه به ثانیه طبق تعرفه کم می‌شود و در صورت رسیدن به صفر، آلارم و نوتیفیکیشن دسکتاپ صادر خواهد شد.'
                    : 'Balance counts down second by second. When it reaches zero, desktop notification and audio alarm will alert.'}
                </p>
              </div>
            )}
          </div>

          {/* Versus Match / Tournament Loser Mode */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
            <button
              type="button"
              onClick={() => {
                const nextMatch = !isMatchMode;
                setIsMatchMode(nextMatch);
                if (!hasManualControllers) {
                  setControllersCount(nextMatch ? 2 : 1);
                }
              }}
              className="flex items-center justify-between w-full text-xs text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white py-1"
            >
              <span className="flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span className="font-medium">{isFa ? 'حالت مسابقه دو نفره (باخت‌حساب راند به راند):' : 'Versus Match Mode:'}</span>
              </span>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${isMatchMode ? 'bg-purple-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-500'}`}>
                {isMatchMode ? (isFa ? 'فعال' : 'ON') : (isFa ? 'غیرفعال' : 'OFF')}
              </span>
            </button>

            {isMatchMode && (
              <div className="p-3.5 rounded-xl bg-purple-50/70 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/40 space-y-3 animate-in fade-in">
                {/* Matchup Preview */}
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-purple-200/80 dark:border-purple-800/40 text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {customerName.trim() || (isFa ? 'بازیکن ۱ (بالا)' : 'Player 1 (Top)')}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 font-mono text-[10px] font-bold shrink-0">
                    <Swords className="w-3 h-3" />
                    VS
                  </span>
                  <span className="font-semibold text-purple-700 dark:text-purple-300 truncate text-end">
                    {opponentName.trim() || (isFa ? 'رقیب (انتخاب کنید)' : 'Opponent')}
                  </span>
                </div>

                {/* Single Opponent Input with Customer Ledger Picker */}
                <div ref={opponentPickerRef} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                      <span>{isFa ? 'نام رقیب / بازیکن دوم:' : 'Opponent Name:'}</span>
                    </label>

                    {customers.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setDropdownMode('closed');
                          setOpponentDropdownMode((prev) => (prev === 'all' ? 'closed' : 'all'));
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 border transition-colors ${
                          opponentDropdownMode === 'all'
                            ? 'bg-purple-600 text-white border-purple-500'
                            : 'bg-white dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-800 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-slate-700'
                        }`}
                      >
                        <BookOpen className="w-3 h-3" />
                        <span className="tabular-nums">
                          {isFa
                            ? `انتخاب از دفتر (${toPersianDigits(customers.length)})`
                            : `From Ledger (${customers.length})`}
                        </span>
                        <ChevronDown className={`w-3 h-3 transition-transform ${opponentDropdownMode === 'all' ? 'rotate-180' : ''}`} />
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <input
                      type="text"
                      value={opponentName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOpponentName(val);
                        setSelectedOpponentLedgerId('');
                        setDropdownMode('closed');
                        setOpponentDropdownMode(val.trim() ? 'search' : 'closed');
                      }}
                      onFocus={() => {
                        setDropdownMode('closed');
                        if (!opponentName.trim() && customers.length > 0) {
                          setOpponentDropdownMode('all');
                        } else if (opponentMatches.length > 0) {
                          setOpponentDropdownMode('search');
                        }
                      }}
                      placeholder={isFa ? 'تایپ نام رقیب یا کلیک برای انتخاب از دفتر مشتریان...' : 'Type opponent name or click to pick from ledger...'}
                      className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-colors"
                    />

                    {/* Dropdown List above input so it is never clipped near modal bottom */}
                    {opponentDropdownMode !== 'closed' && customers.length > 0 && (
                      <div className="absolute bottom-full left-0 right-0 mb-1 bg-white dark:bg-[#0d1222] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-30 overflow-hidden max-h-52 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/80">
                        {visibleOpponents.length === 0 ? (
                          <div className="p-3 text-center text-[11px] text-slate-500">
                            {isFa ? 'مشتری‌ای با این نام در دفتر یافت نشد (به عنوان رقیب آزاد ثبت می‌شود)' : 'No match in ledger'}
                          </div>
                        ) : (
                          visibleOpponents.map((c) => {
                            const isPicked = selectedOpponentLedgerId === c.id;
                            const isFirstPlayer = selectedLedgerCustomerId === c.id;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => selectOpponent(c)}
                                className={`w-full p-2.5 text-start text-xs hover:bg-slate-100 dark:hover:bg-slate-800/90 flex items-center justify-between transition-colors ${
                                  isPicked
                                    ? 'bg-purple-50 dark:bg-purple-600/20 text-purple-900 dark:text-white'
                                    : 'text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {isPicked && <Check className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />}
                                  <span className="font-semibold truncate">{c.name}</span>
                                  {isFirstPlayer && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 shrink-0">
                                      {isFa ? 'بازیکن ۱' : 'P1'}
                                    </span>
                                  )}
                                  {c.phone && (
                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">{c.phone}</span>
                                  )}
                                </div>
                                <span
                                  className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded shrink-0 ${
                                    c.balance > 0
                                      ? 'bg-rose-500/15 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                  }`}
                                >
                                  {c.balance > 0
                                    ? isFa
                                      ? `بدهی: ${formatCurrency(c.balance, lang)}`
                                      : `Owes ${formatCurrency(c.balance, lang)}`
                                    : isFa
                                    ? 'تسویه'
                                    : 'Settled'}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>

                  {selectedOpponentLedgerId && (
                    <div className="flex items-center justify-between text-[11px] text-purple-700 dark:text-purple-300 bg-purple-100/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-500/30 px-2.5 py-1 rounded-lg">
                      <span>{isFa ? 'رقیب از دفتر مشتریان انتخاب شد' : 'Opponent selected from ledger'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setOpponentName('');
                          setSelectedOpponentLedgerId('');
                        }}
                        className="text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      >
                        {isFa ? 'پاک کردن' : 'Clear'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-purple-800 dark:text-purple-300 leading-relaxed">
                  {isFa
                    ? 'نام بازیکن اول از بخش بالایی همین فرم خوانده می‌شود. پس از شروع، دکمه «بازی بعدی» روی میز فعال می‌شود تا بعد از هر بازی بازنده را مشخص کنید و در پایان فاکتور به نام بازنده اصلی صادر شود.'
                    : 'Player 1 is taken from the customer field above. The Next Game button lets you record round losses, and the final bill goes to the player with the most losses.'}
                </div>
              </div>
            )}
          </div>

          {/* Footer Submit */}
          <div className="pt-3">
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl font-bold text-sm bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-950/20 dark:shadow-emerald-950/40 flex items-center justify-center gap-2 transition-all"
            >
              <Play className="w-4 h-4 ml-0.5" />
              <span>{isFa ? 'شروع قطعی و آغاز تایمر' : 'Confirm & Start Timer'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
