import React, { useState } from 'react';
import {
  Users,
  Search,
  UserPlus,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Phone,
  FileText,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  Trash2,
  AlertTriangle,
  X,
  Pencil,
} from 'lucide-react';
import { CustomerAccount, LedgerHistoryItem } from '../types';
import { formatCurrency, toPersianDigits, formatPersianDateTime } from '../utils/formatters';

interface LedgerModalProps {
  customers: CustomerAccount[];
  onUpdateCustomers: (customers: CustomerAccount[]) => void;
  lang: 'fa' | 'en';
}

export const LedgerModal: React.FC<LedgerModalProps> = ({
  customers,
  onUpdateCustomers,
  lang,
}) => {
  const isFa = lang === 'fa';
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(customers[0]?.id || '');

  // Add customer modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Transaction state (settle or add debt)
  const [showTransactionModal, setShowTransactionModal] = useState(false);
  const [txType, setTxType] = useState<'payment' | 'debt'>('payment');
  const [txAmount, setTxAmount] = useState<number>(0);
  const [txDescription, setTxDescription] = useState('');

  // Edit customer modal state
  const [editingCustomer, setEditingCustomer] = useState<CustomerAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Delete customer confirmation modal state
  const [customerToDelete, setCustomerToDelete] = useState<CustomerAccount | null>(null);

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.phone.includes(searchTerm)
  );

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || customers[0];

  const totalOutstandingDebt = customers.reduce((sum, c) => sum + Math.max(0, c.balance), 0);

  const handleCreateCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const newCustomer: CustomerAccount = {
      id: `cust-${Date.now()}`,
      name: newName.trim(),
      phone: newPhone.trim(),
      balance: 0,
      notes: newNotes.trim() || undefined,
      history: [],
      createdAt: new Date().toISOString(),
    };

    const updated = [newCustomer, ...customers];
    onUpdateCustomers(updated);
    setSelectedCustomerId(newCustomer.id);
    setNewName('');
    setNewPhone('');
    setNewNotes('');
    setShowAddModal(false);
  };

  const handleApplyTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer || txAmount < 0 || Number.isNaN(txAmount)) return;

    const newTx: LedgerHistoryItem = {
      id: `tx-${Date.now()}`,
      date: formatPersianDateTime(Date.now()),
      amount: txAmount,
      description: txDescription.trim() || (txType === 'payment' ? (isFa ? 'تسویه و پرداخت نسیه' : 'Debt Payment') : (isFa ? 'ثبت بدهی جدید' : 'Debt Charge')),
      type: txType,
    };

    const newBalance =
      txType === 'payment'
        ? selectedCustomer.balance - txAmount
        : selectedCustomer.balance + txAmount;

    const updated = customers.map((c) => {
      if (c.id === selectedCustomer.id) {
        return {
          ...c,
          balance: newBalance,
          history: [newTx, ...c.history],
        };
      }
      return c;
    });

    onUpdateCustomers(updated);
    setTxAmount(0);
    setTxDescription('');
    setShowTransactionModal(false);
  };

  const openEditCustomerModal = (cust: CustomerAccount) => {
    setEditingCustomer(cust);
    setEditName(cust.name);
    setEditPhone(cust.phone || '');
    setEditNotes(cust.notes || '');
  };

  const handleSaveEditCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer || !editName.trim()) return;

    const updated = customers.map((c) => {
      if (c.id === editingCustomer.id) {
        return {
          ...c,
          name: editName.trim(),
          phone: editPhone.trim(),
          notes: editNotes.trim() || undefined,
        };
      }
      return c;
    });

    onUpdateCustomers(updated);
    setEditingCustomer(null);
  };

  const handleConfirmDeleteCustomer = () => {
    if (!customerToDelete) return;
    const updated = customers.filter((c) => c.id !== customerToDelete.id);
    onUpdateCustomers(updated);
    if (selectedCustomerId === customerToDelete.id) {
      setSelectedCustomerId(updated[0]?.id || '');
    }
    setCustomerToDelete(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Ledger Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 shadow-sm dark:shadow-none">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/15 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isFa ? 'دفتر حساب دفتری، نسیه و مشتریان ثابت' : 'Customer Debt Ledger'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isFa ? 'مدیریت مانده حساب مشتریان، تسویه حساب‌ها و ثبت تراکنش‌ها' : 'Track customer balances and settlements'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-end">
            <span className="text-[10px] text-rose-700 dark:text-rose-300 block">
              {isFa ? 'کل مانده طلب گیم‌نت:' : 'Total Outstanding Debt:'}
            </span>
            <span className="text-sm font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
              {formatCurrency(totalOutstandingDebt, lang)}
            </span>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            <span>{isFa ? 'تعریف مشتری جدید' : 'New Customer'}</span>
          </button>
        </div>
      </div>

      {/* Main Split View: Customer List on Left, Detail & History on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Customer Directory (1 Col) */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 space-y-3 shadow-sm dark:shadow-none">
          {/* Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isFa ? 'جستجو نام یا شماره موبایل...' : 'Search name or phone...'}
              className="w-full pr-9 pl-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* List */}
          <div className="space-y-1.5 max-h-[600px] overflow-y-auto">
            {filteredCustomers.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-xs border border-dashed border-slate-300 dark:border-slate-800 rounded-xl">
                {isFa ? 'مشتری‌ای یافت نشد.' : 'No customers found.'}
              </div>
            ) : (
              filteredCustomers.map((cust) => {
                const isSelected = cust.id === selectedCustomer?.id;
                const hasDebt = cust.balance > 0;
                return (
                  <button
                    key={cust.id}
                    onClick={() => setSelectedCustomerId(cust.id)}
                    className={`w-full p-3 rounded-xl text-start transition-all border flex items-center justify-between ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-slate-800/90 border-indigo-400 dark:border-indigo-500/50 shadow-sm ring-1 ring-indigo-500/20 dark:ring-indigo-500/30'
                        : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div>
                      <h4 className="font-semibold text-xs text-slate-900 dark:text-white">{cust.name}</h4>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">{cust.phone || '--'}</p>
                    </div>

                    <div className="text-end">
                      <span
                        className={`text-xs font-mono tabular-nums font-bold block ${
                          hasDebt ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {formatCurrency(cust.balance, lang)}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        {hasDebt ? (isFa ? 'بدهکار' : 'Owes') : (isFa ? 'تسویه' : 'Settled')}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Customer Card & Ledger Statement (2 Cols) */}
        {selectedCustomer ? (
          <div className="lg:col-span-2 space-y-4">
            {/* Customer Header Info */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm dark:shadow-none">
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <span>{selectedCustomer.name}</span>
                  {selectedCustomer.balance > 0 && (
                    <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-full bg-rose-500/15 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-300 dark:border-rose-500/40">
                      {isFa ? 'دارای مانده بدهی' : 'Has Debt'}
                    </span>
                  )}
                </h3>
                <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 mt-1">
                  <span className="flex items-center gap-1 font-mono tabular-nums">
                    <Phone className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    <span>{selectedCustomer.phone || (isFa ? 'بدون شماره' : 'No phone')}</span>
                  </span>
                  {selectedCustomer.notes && (
                    <span className="text-slate-600 dark:text-slate-300">({selectedCustomer.notes})</span>
                  )}
                </div>
              </div>

              {/* Balance Box & Action */}
              <div className="flex items-center gap-3">
                <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-end">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">{isFa ? 'مانده کل حساب:' : 'Balance:'}</span>
                  <span
                    className={`text-lg font-mono tabular-nums font-black ${
                      selectedCustomer.balance > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatCurrency(selectedCustomer.balance, lang)}
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  <button
                    onClick={() => {
                      setTxType('payment');
                      setTxAmount(selectedCustomer.balance > 0 ? selectedCustomer.balance : 0);
                      setShowTransactionModal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center gap-1 transition-colors"
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    <span>{isFa ? 'ثبت پرداخت / تسویه' : 'Record Payment'}</span>
                  </button>

                  <button
                    onClick={() => {
                      setTxType('debt');
                      setTxAmount(0);
                      setShowTransactionModal(true);
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 dark:bg-rose-700/80 hover:bg-rose-500 dark:hover:bg-rose-600 text-white flex items-center justify-center gap-1 transition-colors"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>{isFa ? 'افزودن نسیه' : 'Add Debt'}</span>
                  </button>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditCustomerModal(selectedCustomer)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-600/30 text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500/40 flex items-center justify-center gap-1 transition-colors"
                      title={isFa ? 'ویرایش مشخصات مشتری' : 'Edit Customer'}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{isFa ? 'ویرایش' : 'Edit'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCustomerToDelete(selectedCustomer)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-slate-700 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 hover:border-rose-400 dark:hover:border-rose-500/40 flex items-center justify-center gap-1 transition-colors"
                      title={isFa ? 'حذف پرونده مشتری' : 'Delete Customer'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isFa ? 'حذف' : 'Delete'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Transaction History Log */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 shadow-sm dark:shadow-none">
              <h4 className="font-bold text-xs text-slate-900 dark:text-white mb-3 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
                <span>{isFa ? 'گردش حساب و تراکنش‌های ثبت شده' : 'Statement History'}</span>
              </h4>

              {selectedCustomer.history.length === 0 ? (
                <div className="py-8 text-center text-slate-500 text-xs border border-dashed border-slate-300 dark:border-slate-800 rounded-xl">
                  {isFa ? 'هیچ تراکنشی برای این مشتری ثبت نشده است.' : 'No transactions recorded yet.'}
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedCustomer.history.map((tx) => (
                    <div
                      key={tx.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/60 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                            tx.type === 'payment'
                              ? 'bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                              : 'bg-rose-500/15 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {tx.type === 'payment' ? (
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div>
                          <div className="font-medium text-slate-900 dark:text-white">{tx.description}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">{tx.date}</div>
                        </div>
                      </div>

                      <div
                        className={`font-mono tabular-nums font-bold text-sm ${
                          tx.type === 'payment' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {tx.type === 'payment' ? '-' : '+'} {formatCurrency(tx.amount, lang)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="lg:col-span-2 p-10 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-dashed border-slate-300 dark:border-slate-800 flex flex-col items-center justify-center text-center text-slate-500 text-xs">
            <Users className="w-8 h-8 mb-2 opacity-40" />
            <span>{isFa ? 'مشتری‌ای برای نمایش انتخاب نشده است.' : 'No customer selected.'}</span>
          </div>
        )}
      </div>

      {/* Modal: Add Customer */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {isFa ? 'تعریف پرونده مشتری جدید' : 'New Customer Account'}
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">✕</button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'نام و نام خانوادگی:' : 'Full Name:'}</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={isFa ? 'مثال: سهراب سپهری' : 'e.g. John Doe'}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'شماره تماس:' : 'Phone Number:'}</label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="09..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'توضیحات و بازی‌های مورد علاقه:' : 'Notes:'}</label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder={isFa ? 'مثال: فیفاباز، دوست علی' : 'Notes'}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                >
                  {isFa ? 'ثبت مشتری در سیستم' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Transaction (Payment / Debt) */}
      {showTransactionModal && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {txType === 'payment'
                  ? isFa ? `تسویه حساب: ${selectedCustomer.name}` : `Record Payment: ${selectedCustomer.name}`
                  : isFa ? `ثبت بدهی جدید: ${selectedCustomer.name}` : `Add Debt: ${selectedCustomer.name}`}
              </h3>
              <button onClick={() => setShowTransactionModal(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">✕</button>
            </div>

            <form onSubmit={handleApplyTransaction} className="space-y-3">
              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'مبلغ تراکنش (تومان):' : 'Amount (Tomans):'}
                </label>
                <input
                  type="number"
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'بابت / توضیحات سند:' : 'Description:'}
                </label>
                <input
                  type="text"
                  value={txDescription}
                  onChange={(e) => setTxDescription(e.target.value)}
                  placeholder={txType === 'payment' ? (isFa ? 'واریز کارت به کارت یا نقد' : 'Cash/Card settlement') : (isFa ? 'بوفه یا مانده بازی' : 'Snacks or game session')}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className={`w-full py-2.5 rounded-xl font-bold text-xs text-white transition-colors ${
                    txType === 'payment' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
                  }`}
                >
                  {isFa ? 'ثبت سند در حساب دفتری' : 'Record Transaction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal: Delete Customer Confirmation */}
      {customerToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setCustomerToDelete(null)}
        >
          <div
            className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span>{isFa ? 'حذف پرونده مشتری' : 'Delete Customer Account'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCustomerToDelete(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <p>
                {isFa ? (
                  <>
                    آیا از حذف مشتری <strong className="text-slate-900 dark:text-white">{customerToDelete.name}</strong> و تمام تاریخچه گردش حساب او مطمئن هستید؟ این عمل قابل بازگشت نیست.
                  </>
                ) : (
                  <>
                    Are you sure you want to delete <strong className="text-slate-900 dark:text-white">{customerToDelete.name}</strong> and all of their ledger history? This cannot be undone.
                  </>
                )}
              </p>

              {customerToDelete.balance !== 0 && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <span className="tabular-nums">
                    {customerToDelete.balance > 0
                      ? isFa
                        ? `توجه: این مشتری دارای ${formatCurrency(customerToDelete.balance, lang)} مانده بدهی تسویه‌نشده است.`
                        : `Warning: This customer still owes ${formatCurrency(customerToDelete.balance, lang)}.`
                      : isFa
                      ? `توجه: این مشتری دارای ${formatCurrency(Math.abs(customerToDelete.balance), lang)} بستانکاری است.`
                      : `Warning: This customer has a credit of ${formatCurrency(Math.abs(customerToDelete.balance), lang)}.`}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCustomerToDelete(null)}
                className="flex-1 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteCustomer}
                className="flex-1 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
              >
                {isFa ? 'تأیید و حذف' : 'Delete Customer'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal: Edit Customer */}
      {editingCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setEditingCustomer(null)}
        >
          <div
            className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
                <span>{isFa ? 'ویرایش مشخصات مشتری' : 'Edit Customer Account'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditCustomer} className="space-y-3">
              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'نام و نام خانوادگی:' : 'Full Name:'}</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'شماره تماس:' : 'Phone Number:'}</label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="09..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'توضیحات و بازی‌های مورد علاقه:' : 'Notes:'}</label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder={isFa ? 'مثال: فیفاباز، دوست علی' : 'Notes'}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCustomer(null)}
                  className="flex-1 py-2.5 rounded-xl font-semibold text-xs bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
                >
                  {isFa ? 'انصراف' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                >
                  {isFa ? 'ذخیره تغییرات' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
