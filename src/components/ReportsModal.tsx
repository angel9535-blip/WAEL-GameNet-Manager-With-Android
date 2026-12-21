import React, { useMemo, useState } from 'react';
import {
  Receipt,
  Download,
  Search,
  Printer,
  Eye,
  X,
  User,
  Phone,
  Clock,
  Gamepad,
  Coffee,
  Tag,
  Trophy,
  FileText,
  Monitor,
  Swords,
  Trash2,
  Calendar,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
} from 'lucide-react';
import { SessionReceipt } from '../types';
import {
  formatCurrency,
  formatDuration,
  toPersianDigits,
  formatPersianTime,
} from '../utils/formatters';

interface ReportsModalProps {
  receipts: SessionReceipt[];
  shopName: string;
  onDeleteReceipt: (receiptId: string, revertCustomerDebt: boolean) => void;
  onDeleteDayReceipts: (receiptIds: string[], revertCustomerDebt: boolean) => void;
  onClearReceipts: () => void;
  lang: 'fa' | 'en';
}

function getReceiptTimestamp(rec: SessionReceipt): number {
  return rec.endTime || rec.startTime || Date.now();
}

function getLocalDayKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayHeader(
  dayKey: string,
  sampleTs: number,
  isFa: boolean
): { title: string; relativeLabel: string } {
  const todayKey = getLocalDayKey(Date.now());
  const yesterdayKey = getLocalDayKey(Date.now() - 24 * 60 * 60 * 1000);
  const relativeLabel =
    dayKey === todayKey
      ? isFa
        ? 'امروز'
        : 'Today'
      : dayKey === yesterdayKey
      ? isFa
        ? 'دیروز'
        : 'Yesterday'
      : '';

  const d = new Date(sampleTs);
  let title = dayKey;
  try {
    title = new Intl.DateTimeFormat(isFa ? 'fa-IR' : 'en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(d);
  } catch {
    title = d.toLocaleDateString(isFa ? 'fa-IR' : 'en-US');
  }

  return { title, relativeLabel };
}

export const ReportsModal: React.FC<ReportsModalProps> = ({
  receipts,
  shopName,
  onDeleteReceipt,
  onDeleteDayReceipts,
  onClearReceipts,
  lang,
}) => {
  const isFa = lang === 'fa';
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMethod, setSelectedMethod] = useState<'all' | 'pos' | 'cash' | 'debt'>('all');
  const [selectedDay, setSelectedDay] = useState<string>('all');
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>({});
  const [viewingReceipt, setViewingReceipt] = useState<SessionReceipt | null>(null);
  const [receiptToDelete, setReceiptToDelete] = useState<SessionReceipt | null>(null);
  const [revertDebtOnDelete, setRevertDebtOnDelete] = useState(true);
  const [dayToDelete, setDayToDelete] = useState<{
    dayKey: string;
    title: string;
    items: SessionReceipt[];
    totalAmount: number;
    debtTotal: number;
    debtCount: number;
  } | null>(null);
  const [revertDebtOnDayDelete, setRevertDebtOnDayDelete] = useState(false);
  const [showClearAllConfirm, setShowClearAllConfirm] = useState(false);

  const dayFilterOptions = useMemo(() => {
    const map = new Map<string, { dayKey: string; sampleTs: number; count: number }>();
    receipts.forEach((rec) => {
      const ts = getReceiptTimestamp(rec);
      const key = getLocalDayKey(ts);
      const prev = map.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(key, { dayKey: key, sampleTs: ts, count: 1 });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.dayKey.localeCompare(a.dayKey));
  }, [receipts]);

  const filteredReceipts = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return receipts.filter((r) => {
      const matchesMethod = selectedMethod === 'all' || r.paymentMethod === selectedMethod;
      const recDayKey = getLocalDayKey(getReceiptTimestamp(r));
      const matchesDay = selectedDay === 'all' || recDayKey === selectedDay;
      const matchesSearch =
        !query ||
        r.customerName.toLowerCase().includes(query) ||
        r.stationName.toLowerCase().includes(query) ||
        r.receiptNumber.toLowerCase().includes(query) ||
        r.date.toLowerCase().includes(query);
      return matchesMethod && matchesDay && matchesSearch;
    });
  }, [receipts, searchTerm, selectedMethod, selectedDay]);

  const groupedDays = useMemo(() => {
    const map = new Map<
      string,
      {
        dayKey: string;
        sampleTs: number;
        items: SessionReceipt[];
        totalAmount: number;
        posTotal: number;
        cashTotal: number;
        debtTotal: number;
      }
    >();

    filteredReceipts.forEach((rec) => {
      const ts = getReceiptTimestamp(rec);
      const key = getLocalDayKey(ts);
      let group = map.get(key);
      if (!group) {
        group = {
          dayKey: key,
          sampleTs: ts,
          items: [],
          totalAmount: 0,
          posTotal: 0,
          cashTotal: 0,
          debtTotal: 0,
        };
        map.set(key, group);
      }
      group.items.push(rec);
      group.totalAmount += rec.finalAmount || 0;
      if (rec.paymentMethod === 'pos') group.posTotal += rec.finalAmount || 0;
      else if (rec.paymentMethod === 'cash') group.cashTotal += rec.finalAmount || 0;
      else if (rec.paymentMethod === 'debt') group.debtTotal += rec.finalAmount || 0;
    });

    return Array.from(map.values())
      .map((group) => ({
        ...group,
        items: [...group.items].sort((a, b) => getReceiptTimestamp(b) - getReceiptTimestamp(a)),
      }))
      .sort((a, b) => b.dayKey.localeCompare(a.dayKey));
  }, [filteredReceipts]);

  const totalGross = filteredReceipts.reduce((sum, r) => sum + r.finalAmount, 0);
  const totalStationRev = filteredReceipts.reduce((sum, r) => sum + (r.stationCost || 0), 0);
  const totalBuffetRev = filteredReceipts.reduce((sum, r) => sum + (r.buffetCost || 0), 0);
  const totalDiscounts = filteredReceipts.reduce((sum, r) => sum + (r.discount || 0), 0);

  const posTotal = filteredReceipts
    .filter((r) => r.paymentMethod === 'pos')
    .reduce((s, r) => s + r.finalAmount, 0);
  const cashTotal = filteredReceipts
    .filter((r) => r.paymentMethod === 'cash')
    .reduce((s, r) => s + r.finalAmount, 0);
  const debtTotal = filteredReceipts
    .filter((r) => r.paymentMethod === 'debt')
    .reduce((s, r) => s + r.finalAmount, 0);

  const getPaymentMethodLabel = (method: 'pos' | 'cash' | 'debt') => {
    if (method === 'pos') return isFa ? 'کارتخوان (POS)' : 'Card (POS)';
    if (method === 'cash') return isFa ? 'نقدی' : 'Cash';
    return isFa ? 'حساب دفتری (نسیه)' : 'Debt Ledger';
  };

  const handleExportJSON = () => {
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(receipts, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute(
      'download',
      `gamenet_receipts_${new Date().toISOString().slice(0, 10)}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const openDeleteDialog = (rec: SessionReceipt) => {
    setReceiptToDelete(rec);
    setRevertDebtOnDelete(rec.paymentMethod === 'debt');
  };

  const handleConfirmDeleteReceipt = () => {
    if (!receiptToDelete) return;
    const id = receiptToDelete.id;
    onDeleteReceipt(id, receiptToDelete.paymentMethod === 'debt' ? revertDebtOnDelete : false);
    if (viewingReceipt?.id === id) {
      setViewingReceipt(null);
    }
    setReceiptToDelete(null);
  };

  const openDeleteDayDialog = (
    dayKey: string,
    title: string,
    items: SessionReceipt[],
    totalAmount: number
  ) => {
    const debtItems = items.filter((r) => r.paymentMethod === 'debt' && r.finalAmount > 0);
    const debtSum = debtItems.reduce((s, r) => s + r.finalAmount, 0);
    setDayToDelete({
      dayKey,
      title,
      items,
      totalAmount,
      debtTotal: debtSum,
      debtCount: debtItems.length,
    });
    setRevertDebtOnDayDelete(false);
  };

  const handleConfirmDeleteDay = () => {
    if (!dayToDelete) return;
    const ids = dayToDelete.items.map((r) => r.id);
    onDeleteDayReceipts(ids, revertDebtOnDayDelete);
    if (viewingReceipt && ids.includes(viewingReceipt.id)) {
      setViewingReceipt(null);
    }
    if (selectedDay === dayToDelete.dayKey) {
      setSelectedDay('all');
    }
    setDayToDelete(null);
  };

  const isDayExpanded = (dayKey: string, idx: number) => {
    if (searchTerm.trim() || selectedDay !== 'all') return true;
    if (collapsedDays[dayKey] !== undefined) return !collapsedDays[dayKey];
    return idx === 0;
  };

  const toggleDayExpand = (dayKey: string, currentlyExpanded: boolean) => {
    setCollapsedDays((prev) => ({
      ...prev,
      [dayKey]: currentlyExpanded,
    }));
  };

  const handleExpandCollapseAll = () => {
    const allExpanded = groupedDays.every((g, i) => isDayExpanded(g.dayKey, i));
    const nextState: Record<string, boolean> = {};
    groupedDays.forEach((g) => {
      nextState[g.dayKey] = allExpanded;
    });
    setCollapsedDays(nextState);
  };

  const displayBrandName = shopName.trim() || (isFa ? 'مدیریت گیم‌نت' : 'GameNet Manager');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 shadow-sm dark:shadow-none">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/15 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isFa ? 'گزارشات مالی، فاکتورها و صندوق' : 'Reports & Financial Invoices'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isFa
                ? 'دسته‌بندی روزانه فاکتورها · نگهداری خودکار تا ۱۰ روز (پاک‌سازی فاکتورهای قدیمی بدون کسر از حساب دفتری)'
                : 'Daily categorized invoices · Auto-retained for 10 days (older invoices expire without altering customer debt)'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportJSON}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>{isFa ? 'خروجی فایل JSON' : 'Export JSON'}</span>
          </button>

          {receipts.length > 0 && (
            <button
              type="button"
              onClick={() => setShowClearAllConfirm(true)}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-rose-50 dark:bg-rose-950/35 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isFa ? 'پاک‌سازی همه' : 'Clear All'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm dark:shadow-none">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
            {isFa ? 'درآمد کل فاکتورها:' : 'Total Turnover:'}
          </span>
          <span className="text-base font-mono tabular-nums font-black text-emerald-600 dark:text-emerald-400 mt-1 block">
            {formatCurrency(totalGross, lang)}
          </span>
          <span className="text-[10px] text-slate-500 tabular-nums block mt-0.5">
            {isFa
              ? `بازی: ${formatCurrency(totalStationRev, lang)} | بوفه: ${formatCurrency(totalBuffetRev, lang)}`
              : `Stations: ${formatCurrency(totalStationRev, lang)} | Buffet: ${formatCurrency(totalBuffetRev, lang)}`}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm dark:shadow-none">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
            {isFa ? 'واریزی کارتخوان (POS):' : 'POS Card:'}
          </span>
          <span className="text-base font-mono tabular-nums font-black text-indigo-600 dark:text-indigo-400 mt-1 block">
            {formatCurrency(posTotal, lang)}
          </span>
          {totalDiscounts > 0 && (
            <span className="text-[10px] text-rose-600 dark:text-rose-400 tabular-nums block mt-0.5">
              {isFa
                ? `تخفیفات: ${formatCurrency(totalDiscounts, lang)}`
                : `Discounts: ${formatCurrency(totalDiscounts, lang)}`}
            </span>
          )}
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm dark:shadow-none">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
            {isFa ? 'دریافتی نقدی:' : 'Cash:'}
          </span>
          <span className="text-base font-mono tabular-nums font-black text-teal-600 dark:text-teal-400 mt-1 block">
            {formatCurrency(cashTotal, lang)}
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 shadow-sm dark:shadow-none">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
            {isFa ? 'نسیه دفتری ثبت شده:' : 'Debt Ledger:'}
          </span>
          <span className="text-base font-mono tabular-nums font-black text-rose-600 dark:text-rose-400 mt-1 block">
            {formatCurrency(debtTotal, lang)}
          </span>
        </div>
      </div>

      {/* Filters & Daily Categorized Invoices */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 space-y-4 shadow-sm dark:shadow-none">
        {/* Filters Toolbar */}
        <div className="flex flex-col lg:flex-row gap-3 justify-between">
          <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={
                  isFa
                    ? 'جستجو نام مشتری، ایستگاه یا شماره فاکتور...'
                    : 'Search customer, station or #...'
                }
                className="w-full pr-9 pl-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500"
              />
            </div>

            {dayFilterOptions.length > 0 && (
              <div className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                <select
                  value={selectedDay}
                  onChange={(e) => setSelectedDay(e.target.value)}
                  className="px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-indigo-500"
                >
                  <option value="all">
                    {isFa
                      ? `همه روزها (${toPersianDigits(receipts.length)} فاکتور)`
                      : `All Days (${receipts.length})`}
                  </option>
                  {dayFilterOptions.map((opt) => {
                    const { title, relativeLabel } = formatDayHeader(
                      opt.dayKey,
                      opt.sampleTs,
                      isFa
                    );
                    const countLabel = isFa ? toPersianDigits(opt.count) : opt.count;
                    return (
                      <option key={opt.dayKey} value={opt.dayKey}>
                        {relativeLabel ? `${relativeLabel} — ${title}` : title} ({countLabel})
                      </option>
                    );
                  })}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', labelFa: 'همه', labelEn: 'All' },
              { id: 'pos', labelFa: 'کارتخوان', labelEn: 'POS' },
              { id: 'cash', labelFa: 'نقد', labelEn: 'Cash' },
              { id: 'debt', labelFa: 'نسیه', labelEn: 'Debt' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMethod(m.id as typeof selectedMethod)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedMethod === m.id
                    ? 'bg-indigo-600 text-white font-bold'
                    : 'bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isFa ? m.labelFa : m.labelEn}
              </button>
            ))}

            {groupedDays.length > 1 && selectedDay === 'all' && !searchTerm.trim() && (
              <button
                type="button"
                onClick={handleExpandCollapseAll}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
              >
                {groupedDays.every((g, i) => isDayExpanded(g.dayKey, i))
                  ? isFa
                    ? 'بستن همه روزها'
                    : 'Collapse All'
                  : isFa
                  ? 'باز کردن همه روزها'
                  : 'Expand All'}
              </button>
            )}
          </div>
        </div>

        {/* Daily Groups List */}
        {groupedDays.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            {isFa ? 'هیچ فاکتوری مطابق فیلتر یافت نشد.' : 'No receipts found.'}
          </div>
        ) : (
          <div className="space-y-4">
            {groupedDays.map((group, groupIndex) => {
              const { title, relativeLabel } = formatDayHeader(
                group.dayKey,
                group.sampleTs,
                isFa
              );
              const expanded = isDayExpanded(group.dayKey, groupIndex);

              return (
                <div
                  key={group.dayKey}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50/40 dark:bg-slate-900/40"
                >
                  {/* Day Header Bar */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => toggleDayExpand(group.dayKey, expanded)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleDayExpand(group.dayKey, expanded);
                      }
                    }}
                    className="w-full px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-100/80 dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors text-start cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {relativeLabel && (
                          <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400">
                            {relativeLabel} ·
                          </span>
                        )}
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {title}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          · {isFa ? `${toPersianDigits(group.items.length)} فاکتور` : `${group.items.length} invoices`}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(group.totalAmount, lang)}
                        </span>
                        <span className="text-slate-400 hidden md:inline">·</span>
                        <span className="text-slate-500 dark:text-slate-400 hidden md:inline">
                          {isFa
                            ? `کارتخوان ${formatCurrency(group.posTotal, lang)} · نقد ${formatCurrency(group.cashTotal, lang)}${
                                group.debtTotal > 0 ? ` · نسیه ${formatCurrency(group.debtTotal, lang)}` : ''
                              }`
                            : `POS ${formatCurrency(group.posTotal, lang)} · Cash ${formatCurrency(group.cashTotal, lang)}`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDeleteDayDialog(
                            group.dayKey,
                            relativeLabel ? `${relativeLabel} (${title})` : title,
                            group.items,
                            group.totalAmount
                          );
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 text-rose-600 dark:text-rose-300 hover:text-white border border-rose-200 dark:border-rose-500/30 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                        title={isFa ? 'حذف همه فاکتورهای این روز' : 'Delete all invoices for this day'}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{isFa ? 'حذف این روز' : 'Delete Day'}</span>
                      </button>

                      {expanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                    </div>
                  </div>

                  {/* Day Table */}
                  {expanded && (
                    <div className="overflow-x-auto bg-white dark:bg-[var(--app-surface)] border-t border-slate-200 dark:border-slate-800">
                      <table className="w-full text-right text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                            <th className="py-2.5 px-3 font-semibold">#</th>
                            <th className="py-2.5 px-3 font-semibold">{isFa ? 'ایستگاه' : 'Station'}</th>
                            <th className="py-2.5 px-3 font-semibold">{isFa ? 'مشتری' : 'Customer'}</th>
                            <th className="py-2.5 px-3 font-semibold">{isFa ? 'مدت زمان' : 'Duration'}</th>
                            <th className="py-2.5 px-3 font-semibold">{isFa ? 'روش پرداخت' : 'Method'}</th>
                            <th className="py-2.5 px-3 font-semibold text-end">{isFa ? 'مبلغ کل' : 'Total'}</th>
                            <th className="py-2.5 px-3 font-semibold text-end">{isFa ? 'ساعت ثبت' : 'Time'}</th>
                            <th className="py-2.5 px-3 font-semibold text-center">{isFa ? 'عملیات' : 'Actions'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/60">
                          {group.items.map((rec) => {
                            const totalSec = rec.durationSeconds ?? rec.durationMinutes * 60;
                            const timeLabel = formatPersianTime(getReceiptTimestamp(rec));
                            return (
                              <tr
                                key={rec.id}
                                onClick={() => setViewingReceipt(rec)}
                                className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                              >
                                <td className="py-3 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                  {isFa ? toPersianDigits(rec.receiptNumber) : rec.receiptNumber}
                                </td>
                                <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                                  <div>{rec.stationName}</div>
                                  <div className="flex items-center gap-2">
                                    {rec.matchDetails && (
                                      <span className="text-[10px] text-purple-600 dark:text-purple-400 font-normal">
                                        {isFa
                                          ? `باخت‌حساب (${toPersianDigits(rec.matchDetails.rounds.length)} راند)`
                                          : `${rec.matchDetails.rounds.length} rounds`}
                                      </span>
                                    )}
                                    {rec.buffetOrders && rec.buffetOrders.length > 0 && (
                                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-normal">
                                        {isFa
                                          ? `+ ${toPersianDigits(rec.buffetOrders.length)} بوفه`
                                          : `+ ${rec.buffetOrders.length} buffet`}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                                  {rec.customerName}
                                </td>
                                <td className="py-3 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                  {totalSec > 0 ? formatDuration(totalSec, lang) : '—'}
                                </td>
                                <td className="py-3 px-3">
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      rec.paymentMethod === 'pos'
                                        ? 'text-indigo-700 dark:text-indigo-300'
                                        : rec.paymentMethod === 'cash'
                                        ? 'text-emerald-700 dark:text-emerald-300'
                                        : 'text-rose-700 dark:text-rose-300'
                                    }`}
                                  >
                                    {getPaymentMethodLabel(rec.paymentMethod)}
                                  </span>
                                </td>
                                <td className="py-3 px-3 font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 text-end">
                                  {formatCurrency(rec.finalAmount, lang)}
                                </td>
                                <td
                                  className="py-3 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 text-end text-[11px]"
                                  title={rec.date}
                                >
                                  {isFa ? toPersianDigits(timeLabel) : timeLabel}
                                </td>
                                <td className="py-3 px-3 text-center">
                                  <div className="inline-flex items-center justify-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setViewingReceipt(rec);
                                      }}
                                      className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-600/20 hover:bg-indigo-600 text-indigo-600 dark:text-indigo-300 hover:text-white border border-indigo-200 dark:border-indigo-500/30 text-[11px] font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                                      title={isFa ? 'مشاهده جزئیات کامل فاکتور' : 'View Full Receipt'}
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>{isFa ? 'مشاهده' : 'View'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openDeleteDialog(rec);
                                      }}
                                      className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 text-rose-600 dark:text-rose-300 hover:text-white border border-rose-200 dark:border-rose-500/30 transition-colors"
                                      title={isFa ? 'حذف این فاکتور' : 'Delete Invoice'}
                                      aria-label={isFa ? 'حذف فاکتور' : 'Delete Invoice'}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delete Single Receipt Confirmation Modal */}
      {receiptToDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 dark:bg-black/85 backdrop-blur-sm animate-in fade-in"
          onClick={() => setReceiptToDelete(null)}
        >
          <div
            className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-rose-50/70 dark:bg-rose-950/30">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  {isFa
                    ? `حذف فاکتور #${toPersianDigits(receiptToDelete.receiptNumber)}`
                    : `Delete Invoice #${receiptToDelete.receiptNumber}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReceiptToDelete(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isFa
                  ? 'آیا از حذف دائمی این فاکتور اطمینان دارید؟ پس از حذف، این فاکتور از لیست گزارشات شما و سیستم‌های متصل پاک می‌شود.'
                  : 'Are you sure you want to permanently delete this invoice? This will sync across connected PCs.'}
              </p>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{isFa ? 'ایستگاه:' : 'Station:'}</span>
                  <span className="font-bold text-slate-900 dark:text-white">{receiptToDelete.stationName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{isFa ? 'مشتری:' : 'Customer:'}</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{receiptToDelete.customerName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{isFa ? 'مبلغ فاکتور:' : 'Amount:'}</span>
                  <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                    {formatCurrency(receiptToDelete.finalAmount, lang)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{isFa ? 'زمان ثبت:' : 'Date:'}</span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">{receiptToDelete.date}</span>
                </div>
              </div>

              {receiptToDelete.paymentMethod === 'debt' && receiptToDelete.finalAmount > 0 && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/40 cursor-pointer text-xs text-amber-900 dark:text-amber-200">
                  <input
                    type="checkbox"
                    checked={revertDebtOnDelete}
                    onChange={(e) => setRevertDebtOnDelete(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400 text-rose-600 focus:ring-rose-500"
                  />
                  <span className="leading-relaxed">
                    {isFa
                      ? `مبلغ ${formatCurrency(receiptToDelete.finalAmount, lang)} از بدهی ثبت‌شده «${receiptToDelete.customerName}» در دفتر حساب نیز کسر شود`
                      : `Also subtract ${formatCurrency(receiptToDelete.finalAmount, lang)} from ${receiptToDelete.customerName}'s ledger debt`}
                  </span>
                </label>
              )}
            </div>

            <div className="p-4 bg-slate-50 dark:bg-[var(--app-sidebar)] border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setReceiptToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition-colors"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteReceipt}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5 transition-colors shadow-md shadow-rose-950/20"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isFa ? 'بله، فاکتور حذف شود' : 'Delete Invoice'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Full Day Receipts Confirmation Modal */}
      {dayToDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 dark:bg-black/85 backdrop-blur-sm animate-in fade-in"
          onClick={() => setDayToDelete(null)}
        >
          <div
            className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-rose-50/70 dark:bg-rose-950/30">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  {isFa ? 'حذف فاکتورهای یک روز کامل' : 'Delete Full Day Invoices'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDayToDelete(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isFa
                  ? `آیا می‌خواهید تمامی ${toPersianDigits(dayToDelete.items.length)} فاکتور ثبت‌شده در «${dayToDelete.title}» حذف شوند؟`
                  : `Delete all ${dayToDelete.items.length} invoices recorded on ${dayToDelete.title}?`}
              </p>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{isFa ? 'تاریخ:' : 'Date:'}</span>
                  <span className="font-bold text-slate-900 dark:text-white">{dayToDelete.title}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{isFa ? 'تعداد فاکتورها:' : 'Count:'}</span>
                  <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                    {isFa ? `${toPersianDigits(dayToDelete.items.length)} فاکتور` : dayToDelete.items.length}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{isFa ? 'جمع مبلغ روز:' : 'Day Total:'}</span>
                  <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                    {formatCurrency(dayToDelete.totalAmount, lang)}
                  </span>
                </div>
              </div>

              {dayToDelete.debtCount > 0 ? (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700/40 cursor-pointer text-xs text-amber-900 dark:text-amber-200">
                  <input
                    type="checkbox"
                    checked={revertDebtOnDayDelete}
                    onChange={(e) => setRevertDebtOnDayDelete(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400 text-rose-600 focus:ring-rose-500"
                  />
                  <span className="leading-relaxed">
                    {isFa
                      ? `مبلغ ${formatCurrency(dayToDelete.debtTotal, lang)} مربوط به ${toPersianDigits(dayToDelete.debtCount)} فاکتور نسیه این روز از حساب دفتری مشتریان نیز کسر شود (در حالت پیش‌فرض بدهی مشتریان دست‌نخورده باقی می‌ماند)`
                      : `Also subtract ${formatCurrency(dayToDelete.debtTotal, lang)} from customer ledger debts (by default customer balances remain untouched)`}
                  </span>
                </label>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isFa
                    ? 'این حذف به حساب دفتری مشتریان آسیبی نمی‌زند و در شبکه داخلی همگام می‌شود.'
                    : 'Customer ledger balances remain untouched.'}
                </p>
              )}
            </div>

            <div className="p-4 bg-slate-50 dark:bg-[var(--app-sidebar)] border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDayToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition-colors"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteDay}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5 transition-colors shadow-md shadow-rose-950/20"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isFa ? 'بله، فاکتورهای این روز حذف شوند' : 'Delete Day'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Receipts Confirmation Modal */}
      {showClearAllConfirm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 dark:bg-black/85 backdrop-blur-sm animate-in fade-in"
          onClick={() => setShowClearAllConfirm(false)}
        >
          <div
            className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-rose-50/70 dark:bg-rose-950/30">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  {isFa ? 'پاک‌سازی کامل لیست فاکتورها' : 'Clear All Invoices'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowClearAllConfirm(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isFa
                  ? `آیا مطمئن هستید که می‌خواهید هر ${toPersianDigits(receipts.length)} فاکتور ثبت‌شده را پاک کنید؟ (توصیه می‌شود قبل از پاک‌سازی کامل از دکمه خروجی JSON بکاپ بگیرید؛ دفتر مشتریان دست‌نخورده باقی می‌ماند.)`
                  : `Are you sure you want to delete all ${receipts.length} stored invoices? Customer ledger balances remain intact.`}
              </p>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-[var(--app-sidebar)] border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setShowClearAllConfirm(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition-colors"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearReceipts();
                  setShowClearAllConfirm(false);
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isFa ? 'بله، همه پاک شوند' : 'Yes, Clear All'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Receipt Details Modal */}
      {viewingReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/85 backdrop-blur-sm animate-in fade-in"
          onClick={() => setViewingReceipt(null)}
        >
          <div
            className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-slate-50 dark:bg-[var(--app-sidebar)]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-500/15 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <Receipt className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                    {isFa
                      ? `جزئیات کامل فاکتور #${toPersianDigits(viewingReceipt.receiptNumber)}`
                      : `Invoice Details #${viewingReceipt.receiptNumber}`}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    {viewingReceipt.date}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingReceipt(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              <div
                id="printable-receipt"
                className="bg-slate-50 dark:bg-[var(--app-inset)] p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3.5"
              >
                {/* Store & Receipt Header */}
                <div className="text-center border-b border-dashed border-slate-300 dark:border-slate-700/80 pb-3">
                  <h4 className="font-black text-base text-slate-900 dark:text-white tracking-wide">
                    {displayBrandName}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    {isFa
                      ? `شماره فاکتور: #${toPersianDigits(viewingReceipt.receiptNumber)}`
                      : `Receipt #${viewingReceipt.receiptNumber}`}
                  </p>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-1">
                    {viewingReceipt.date}
                  </div>
                </div>

                {/* Station, Customer & Timing Info */}
                <div className="grid grid-cols-2 gap-2.5 text-xs bg-white dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-800/70">
                  <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                    <Monitor className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
                    <span className="text-slate-500 dark:text-slate-400">
                      {isFa ? 'ایستگاه:' : 'Station:'}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white truncate">
                      {viewingReceipt.stationName}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 justify-end">
                    <User className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    <span className="text-slate-500 dark:text-slate-400">
                      {isFa ? 'طرف حساب:' : 'Customer:'}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {viewingReceipt.customerName}
                    </span>
                  </div>

                  {viewingReceipt.customerPhone && (
                    <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{viewingReceipt.customerPhone}</span>
                    </div>
                  )}

                  {(viewingReceipt.durationSeconds ?? viewingReceipt.durationMinutes * 60) > 0 && (
                    <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-mono tabular-nums col-span-2 justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800/60">
                      <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                        <span>
                          {isFa
                            ? `شروع: ${formatPersianTime(viewingReceipt.startTime)} | پایان: ${formatPersianTime(viewingReceipt.endTime)}`
                            : `${formatPersianTime(viewingReceipt.startTime)} - ${formatPersianTime(viewingReceipt.endTime)}`}
                        </span>
                      </span>
                      <span className="font-bold text-indigo-600 dark:text-indigo-400">
                        {formatDuration(
                          viewingReceipt.durationSeconds ?? viewingReceipt.durationMinutes * 60,
                          lang
                        )}
                      </span>
                    </div>
                  )}
                </div>

                {/* Gamepad / Station Time Breakdown */}
                {(viewingReceipt.stationCost > 0 ||
                  (viewingReceipt.gamepadBreakdown && viewingReceipt.gamepadBreakdown.length > 0)) && (
                  <div className="border-t border-dashed border-slate-200 dark:border-slate-800 pt-3 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Gamepad className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                      <span>
                        {isFa
                          ? 'ریز هزینه زمان و دسته‌های بازی:'
                          : 'Game Time & Gamepads Breakdown:'}
                      </span>
                    </div>
                    {viewingReceipt.gamepadBreakdown && viewingReceipt.gamepadBreakdown.length > 0 ? (
                      <div className="space-y-1 text-xs">
                        {viewingReceipt.gamepadBreakdown.map((round, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900/50 border border-slate-200/70 dark:border-transparent p-2 rounded-lg"
                          >
                            <span className="text-[11px] tabular-nums">
                              {isFa
                                ? `${toPersianDigits(round.pads)} دسته (${formatDuration(round.durationSec ?? round.minutes * 60, lang)})`
                                : `${round.pads} Pads (${formatDuration(round.durationSec ?? round.minutes * 60, lang)})`}
                            </span>
                            <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-200">
                              {formatCurrency(round.cost, lang)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900/50 border border-slate-200/70 dark:border-transparent p-2 rounded-lg text-xs">
                        <span className="tabular-nums">
                          {isFa
                            ? `${toPersianDigits(viewingReceipt.controllersCount || 1)} دسته (${formatDuration(viewingReceipt.durationSeconds ?? viewingReceipt.durationMinutes * 60, lang)})`
                            : `${viewingReceipt.controllersCount || 1} Pads`}
                        </span>
                        <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-200">
                          {formatCurrency(viewingReceipt.stationCost, lang)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Match Rounds Breakdown */}
                {viewingReceipt.matchDetails ? (
                  <div className="border-t border-dashed border-slate-200 dark:border-slate-800 pt-3 space-y-2">
                    <div className="text-xs text-purple-800 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-800/40 p-2.5 rounded-lg space-y-1.5">
                      <div className="flex items-center justify-between font-semibold">
                        <span className="flex items-center gap-1.5">
                          <Swords className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                          <span>
                            {isFa ? 'مسابقه باخت‌حساب:' : 'Match:'}{' '}
                            {viewingReceipt.matchDetails.player1} VS{' '}
                            {viewingReceipt.matchDetails.player2}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums font-bold">
                          ({toPersianDigits(viewingReceipt.matchDetails.score1)} -{' '}
                          {toPersianDigits(viewingReceipt.matchDetails.score2)})
                        </span>
                      </div>

                      {viewingReceipt.matchDetails.rounds.length > 0 && (
                        <div className="pt-1.5 border-t border-purple-200 dark:border-purple-800/40 space-y-1">
                          <div className="text-[11px] text-purple-700 dark:text-purple-200/90 font-semibold">
                            {isFa
                              ? 'جزئیات کامل راندها (مدت، هزینه و بازنده):'
                              : 'Round-by-Round Details:'}
                          </div>
                          {viewingReceipt.matchDetails.rounds.map((r) => (
                            <div
                              key={r.roundNumber}
                              className="flex items-center justify-between text-[11px] bg-white dark:bg-slate-950/60 px-2 py-1.5 rounded-md border border-purple-200 dark:border-purple-900/30"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono tabular-nums font-bold text-purple-700 dark:text-purple-300">
                                  {isFa ? `راند ${toPersianDigits(r.roundNumber)}` : `R${r.roundNumber}`}
                                </span>
                                <span className="text-rose-600 dark:text-rose-300 font-medium">
                                  {isFa ? `بازنده: ${r.loserName}` : `Loser: ${r.loserName}`}
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5 font-mono tabular-nums">
                                <span className="text-slate-500 dark:text-slate-400">
                                  {formatDuration(r.durationSec, lang)}
                                </span>
                                <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                                  {formatCurrency(r.cost, lang)}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="text-[11px] text-rose-700 dark:text-rose-300 pt-1 border-t border-purple-200 dark:border-purple-800/40">
                        {isFa
                          ? `بازنده نهایی و طرف حساب: ${viewingReceipt.matchDetails.loserName}`
                          : `Billed to loser: ${viewingReceipt.matchDetails.loserName}`}
                      </div>
                    </div>
                  </div>
                ) : (
                  viewingReceipt.matchSummary && (
                    <div className="border-t border-dashed border-slate-200 dark:border-slate-800 pt-3">
                      <div className="p-2.5 rounded-lg bg-purple-50 dark:bg-purple-950/25 border border-purple-200 dark:border-purple-800/40 text-xs text-purple-800 dark:text-purple-200 flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-semibold">
                          <Trophy className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                          <span>{isFa ? 'نتیجه مسابقه:' : 'Match Result:'}</span>
                        </span>
                        <span className="font-mono tabular-nums font-bold">
                          {viewingReceipt.matchSummary}
                        </span>
                      </div>
                    </div>
                  )
                )}

                {/* Buffet Orders Breakdown */}
                {viewingReceipt.buffetOrders && viewingReceipt.buffetOrders.length > 0 && (
                  <div className="border-t border-dashed border-slate-200 dark:border-slate-800 pt-3 space-y-1.5">
                    <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                      <Coffee className="w-3.5 h-3.5" />
                      <span>{isFa ? 'ریز سفارشات بوفه و کافه:' : 'Buffet Orders:'}</span>
                    </div>
                    <div className="space-y-1 text-xs">
                      {viewingReceipt.buffetOrders.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900/50 border border-slate-200/70 dark:border-transparent p-2 rounded-lg"
                        >
                          <div className="flex flex-col">
                            <span className="text-[11px] font-medium text-slate-900 dark:text-slate-200 tabular-nums">
                              {item.name} × {isFa ? toPersianDigits(item.quantity) : item.quantity}
                            </span>
                            <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                              {isFa
                                ? `فی: ${formatCurrency(item.price, lang)}`
                                : `Unit: ${formatCurrency(item.price, lang)}`}
                            </span>
                          </div>
                          <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-200">
                            {formatCurrency(item.price * item.quantity, lang)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Notes */}
                {viewingReceipt.note && (
                  <div className="border-t border-dashed border-slate-200 dark:border-slate-800 pt-3">
                    <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2">
                      <FileText className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 font-medium">
                          {isFa ? 'توضیحات: ' : 'Note: '}
                        </span>
                        <span>{viewingReceipt.note}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Totals & Payment Method */}
                <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-1.5 text-xs">
                  {viewingReceipt.stationCost > 0 && (
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                      <span>{isFa ? 'جمع هزینه بازی:' : 'Station Subtotal:'}</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(viewingReceipt.stationCost, lang)}
                      </span>
                    </div>
                  )}
                  {viewingReceipt.buffetCost > 0 && (
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                      <span>{isFa ? 'جمع سفارش بوفه:' : 'Buffet Subtotal:'}</span>
                      <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        {formatCurrency(viewingReceipt.buffetCost, lang)}
                      </span>
                    </div>
                  )}
                  {viewingReceipt.discount > 0 && (
                    <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
                      <span className="flex items-center gap-1">
                        <Tag className="w-3 h-3" />
                        <span>{isFa ? 'تخفیف اعمال شده:' : 'Discount:'}</span>
                      </span>
                      <span className="font-mono tabular-nums">
                        - {formatCurrency(viewingReceipt.discount, lang)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>{isFa ? 'نحوه تسویه:' : 'Payment Method:'}</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-200">
                      {getPaymentMethodLabel(viewingReceipt.paymentMethod)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm font-bold text-slate-900 dark:text-white pt-2 border-t border-slate-200 dark:border-slate-700">
                    <span>{isFa ? 'مبلغ نهایی تسویه شده:' : 'Grand Total Paid:'}</span>
                    <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400 text-lg">
                      {formatCurrency(viewingReceipt.finalAmount, lang)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 dark:bg-[var(--app-sidebar)] border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="py-2.5 px-4 rounded-xl text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-2 transition-colors shadow-md shadow-indigo-950/20 dark:shadow-indigo-950/40"
                >
                  <Printer className="w-4 h-4" />
                  <span>{isFa ? 'چاپ فیش حرارتی' : 'Print Receipt'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openDeleteDialog(viewingReceipt)}
                  className="py-2.5 px-3.5 rounded-xl text-xs font-medium bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-600 text-rose-700 dark:text-rose-300 hover:text-white border border-rose-200 dark:border-rose-700/40 flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{isFa ? 'حذف فاکتور' : 'Delete'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setViewingReceipt(null)}
                className="py-2.5 px-5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 transition-colors"
              >
                {isFa ? 'بستن' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
