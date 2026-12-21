import React, { useMemo, useState } from 'react';
import { UserPlus, Search, Phone, ArrowDownLeft, ArrowUpRight, History, X } from 'lucide-react';
import { CustomerAccount } from '../../types';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import { BottomSheet } from './BottomSheet';
import { parseLooseDigits } from '../utils/mobileHelpers';

interface MobileCustomersTabProps {
  customers: CustomerAccount[];
  lang: 'fa' | 'en';
  onAddCustomer: (data: { name: string; phone: string; notes?: string }) => void;
  onAddTransaction: (customerId: string, type: 'debt' | 'payment', amount: number, description: string) => void;
}

export const MobileCustomersTab: React.FC<MobileCustomersTabProps> = ({
  customers,
  lang,
  onAddCustomer,
  onAddTransaction,
}) => {
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');

  const [selectedCustomer, setSelectedCustomer] = useState<CustomerAccount | null>(null);
  const [txType, setTxType] = useState<'payment' | 'debt'>('payment');
  const [txAmountRaw, setTxAmountRaw] = useState('');
  const [txDesc, setTxDesc] = useState('');

  const totalDebt = useMemo(() => {
    return customers.reduce((sum, c) => sum + (c.balance > 0 ? c.balance : 0), 0);
  }, [customers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q))
      .sort((a, b) => b.balance - a.balance);
  }, [customers, search]);

  const liveSelected = selectedCustomer
    ? customers.find((c) => c.id === selectedCustomer.id) || selectedCustomer
    : null;

  const handleCreateCustomer = () => {
    if (!newName.trim()) return;
    onAddCustomer({ name: newName.trim(), phone: newPhone.trim(), notes: newNotes.trim() || undefined });
    setNewName('');
    setNewPhone('');
    setNewNotes('');
    setShowAdd(false);
  };

  const handleSaveTx = () => {
    if (!liveSelected) return;
    const amount = parseLooseDigits(txAmountRaw);
    if (amount <= 0) return;
    onAddTransaction(
      liveSelected.id,
      txType,
      amount,
      txDesc.trim() || (txType === 'payment' ? (lang === 'fa' ? 'دریافت وجه / تسویه' : 'Payment received') : lang === 'fa' ? 'ثبت بدهی دستی' : 'Manual debt')
    );
    setTxAmountRaw('');
    setTxDesc('');
  };

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] p-4">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fa' ? 'مجموع مطالبات دفتری' : 'Total Outstanding'}
          </div>
          <div className="mt-1 text-lg font-extrabold text-rose-500 tabular-nums">
            {formatCurrency(totalDebt, lang)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="flex h-11 shrink-0 items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 text-xs font-bold text-white"
        >
          <UserPlus className="h-4 w-4" />
          <span>{lang === 'fa' ? 'مشتری جدید' : 'Add'}</span>
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={lang === 'fa' ? 'جستجو بر اساس نام یا موبایل...' : 'Search name or phone...'}
          className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1424] ps-10 pe-10 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute end-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Customer List */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {filtered.map((c) => {
          const owes = c.balance > 0;
          const credit = c.balance < 0;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedCustomer(c);
                setTxType('payment');
                setTxAmountRaw('');
                setTxDesc('');
              }}
              className="flex min-h-[68px] items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424] px-4 py-3 text-start hover:border-indigo-500/50 transition-colors"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-900 dark:text-white">{c.name}</div>
                <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {c.phone ? (
                    <>
                      <Phone className="h-3 w-3" />
                      <span dir="ltr">{lang === 'fa' ? toPersianDigits(c.phone) : c.phone}</span>
                    </>
                  ) : (
                    <span>{lang === 'fa' ? 'بدون شماره' : 'No phone'}</span>
                  )}
                </div>
              </div>
              <div className="shrink-0 text-end">
                <div
                  className={`text-sm font-extrabold tabular-nums ${
                    owes ? 'text-rose-500' : credit ? 'text-emerald-500' : 'text-slate-400'
                  }`}
                >
                  {formatCurrency(Math.abs(c.balance), lang)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {owes
                    ? lang === 'fa'
                      ? 'بدهکار'
                      : 'Owes'
                    : credit
                      ? lang === 'fa'
                        ? 'بستانکار'
                        : 'Credit'
                      : lang === 'fa'
                        ? 'تسویه'
                        : 'Settled'}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Add Customer Sheet */}
      <BottomSheet
        open={showAdd}
        onClose={() => setShowAdd(false)}
        title={lang === 'fa' ? 'افزودن مشتری جدید به دفتر' : 'New Ledger Customer'}
        footer={
          <button
            type="button"
            disabled={!newName.trim()}
            onClick={handleCreateCustomer}
            className="h-12 w-full rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-sm font-bold text-white"
          >
            {lang === 'fa' ? 'ذخیره مشتری' : 'Save Customer'}
          </button>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {lang === 'fa' ? 'نام و نام خانوادگی' : 'Full Name'}
            </label>
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={lang === 'fa' ? 'مثلاً مهدی کریمی' : 'e.g. Mahdi Karimi'}
              className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {lang === 'fa' ? 'شماره تماس (اختیاری)' : 'Phone (Optional)'}
            </label>
            <input
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="0912..."
              dir="ltr"
              className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {lang === 'fa' ? 'یادداشت' : 'Notes'}
            </label>
            <input
              type="text"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder={lang === 'fa' ? 'توضیحات اختیاری...' : 'Optional note...'}
              className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] px-3 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>
      </BottomSheet>

      {/* Customer Detail / Transaction Sheet */}
      <BottomSheet
        open={Boolean(liveSelected)}
        onClose={() => setSelectedCustomer(null)}
        title={liveSelected?.name || ''}
        subtitle={
          liveSelected
            ? `${lang === 'fa' ? 'مانده حساب:' : 'Balance:'} ${formatCurrency(Math.abs(liveSelected.balance), lang)} (${
                liveSelected.balance > 0
                  ? lang === 'fa'
                    ? 'بدهکار'
                    : 'Owes'
                  : liveSelected.balance < 0
                    ? lang === 'fa'
                      ? 'بستانکار'
                      : 'Credit'
                    : lang === 'fa'
                      ? 'تسویه'
                      : 'Settled'
              })`
            : ''
        }
      >
        {liveSelected && (
          <div className="space-y-4">
            {/* Transaction Form */}
            <div className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] p-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTxType('payment')}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-bold border ${
                    txType === 'payment'
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <ArrowDownLeft className="h-4 w-4" />
                  <span>{lang === 'fa' ? 'دریافت / تسویه' : 'Payment'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTxType('debt')}
                  className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-bold border ${
                    txType === 'debt'
                      ? 'border-rose-500 bg-rose-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <ArrowUpRight className="h-4 w-4" />
                  <span>{lang === 'fa' ? 'ثبت بدهی' : 'Add Debt'}</span>
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={txAmountRaw}
                onChange={(e) => setTxAmountRaw(e.target.value)}
                placeholder={lang === 'fa' ? 'مبلغ (تومان)' : 'Amount (Tomans)'}
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:border-indigo-500 focus:outline-none"
              />
              <input
                type="text"
                value={txDesc}
                onChange={(e) => setTxDesc(e.target.value)}
                placeholder={lang === 'fa' ? 'شرح تراکنش (اختیاری)' : 'Description (optional)'}
                className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:border-indigo-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={parseLooseDigits(txAmountRaw) <= 0}
                onClick={handleSaveTx}
                className={`h-11 w-full rounded-xl text-sm font-bold text-white disabled:opacity-40 ${
                  txType === 'payment' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {lang === 'fa' ? 'ثبت در دفتر' : 'Record'}
              </button>
            </div>

            {/* History */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-400">
                <History className="h-3.5 w-3.5" />
                <span>{lang === 'fa' ? 'تاریخچه تراکنش‌ها' : 'History'}</span>
              </div>
              {liveSelected.history.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-500">
                  {lang === 'fa' ? 'تراکنشی ثبت نشده است.' : 'No history yet.'}
                </div>
              ) : (
                <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090d18]">
                  {liveSelected.history.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {item.description}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">{item.date}</div>
                      </div>
                      <span
                        className={`shrink-0 font-bold tabular-nums ${
                          item.type === 'debt' ? 'text-rose-500' : 'text-emerald-500'
                        }`}
                      >
                        {item.type === 'debt' ? '+' : '−'}
                        {formatCurrency(item.amount, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
