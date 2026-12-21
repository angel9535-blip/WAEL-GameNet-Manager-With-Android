import React, { useMemo, useState } from 'react';
import { Coffee, CupSoda, Cookie, Plus, Minus, ShoppingBag, CreditCard, Banknote, BookOpen, Trash2 } from 'lucide-react';
import { BuffetItem, CustomerAccount } from '../../types';
import { formatCurrency, toPersianDigits } from '../../utils/formatters';
import { BottomSheet } from './BottomSheet';

interface MobileBuffetTabProps {
  buffetItems: BuffetItem[];
  customers: CustomerAccount[];
  lang: 'fa' | 'en';
  onCheckoutBuffet: (params: {
    items: Array<{ item: BuffetItem; quantity: number }>;
    paymentMethod: 'pos' | 'cash' | 'debt';
    customerName: string;
    customerId?: string;
  }) => void;
}

type BuffetFilter = 'all' | 'drink' | 'hot' | 'snack';

export const MobileBuffetTab: React.FC<MobileBuffetTabProps> = ({
  buffetItems,
  customers,
  lang,
  onCheckoutBuffet,
}) => {
  const [category, setCategory] = useState<BuffetFilter>('all');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'pos' | 'cash' | 'debt'>('pos');
  const [customerName, setCustomerName] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | undefined>(undefined);

  const filteredItems = useMemo(() => {
    if (category === 'all') return buffetItems;
    return buffetItems.filter((item) => item.category === category);
  }, [buffetItems, category]);

  const cartEntries = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const item = buffetItems.find((b) => b.id === id);
        return item ? { item, quantity: qty } : null;
      })
      .filter((x): x is { item: BuffetItem; quantity: number } => Boolean(x));
  }, [cart, buffetItems]);

  const cartCount = cartEntries.reduce((s, e) => s + e.quantity, 0);
  const cartTotal = cartEntries.reduce((s, e) => s + e.item.price * e.quantity, 0);

  const addOne = (id: string) => {
    setCart((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  };

  const removeOne = (id: string) => {
    setCart((prev) => {
      const next = (prev[id] || 0) - 1;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const matchingCustomers = useMemo(() => {
    const q = customerName.trim().toLowerCase();
    if (!q) return customers.slice(0, 6);
    return customers.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)).slice(0, 6);
  }, [customerName, customers]);

  const handleConfirm = () => {
    if (cartEntries.length === 0) return;
    if (paymentMethod === 'debt' && !selectedCustomerId && !customerName.trim()) return;
    onCheckoutBuffet({
      items: cartEntries,
      paymentMethod,
      customerName: customerName.trim() || (lang === 'fa' ? 'مشتری بوفه' : 'Buffet Guest'),
      customerId: selectedCustomerId,
    });
    setCart({});
    setCartOpen(false);
    setPaymentMethod('pos');
    setCustomerName('');
    setSelectedCustomerId(undefined);
  };

  const catIcon = (c: BuffetItem['category']) => {
    if (c === 'hot') return <Coffee className="h-4 w-4" />;
    if (c === 'snack') return <Cookie className="h-4 w-4" />;
    return <CupSoda className="h-4 w-4" />;
  };

  const filterOptions: Array<{ id: BuffetFilter; label: string }> =
    lang === 'fa'
      ? [
          { id: 'all', label: 'همه اقلام' },
          { id: 'drink', label: 'نوشیدنی سرد' },
          { id: 'hot', label: 'گرم' },
          { id: 'snack', label: 'خوراکی' },
        ]
      : [
          { id: 'all', label: 'All' },
          { id: 'drink', label: 'Cold Drinks' },
          { id: 'hot', label: 'Hot' },
          { id: 'snack', label: 'Snacks' },
        ];

  return (
    <div className="space-y-4 pb-20">
      {/* Category Filters */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {filterOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setCategory(opt.id)}
            className={`min-h-[42px] shrink-0 rounded-xl px-4 text-xs font-bold transition-colors ${
              category === opt.id
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1424] text-slate-600 dark:text-slate-300'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {filteredItems.map((item) => {
          const qty = cart[item.id] || 0;
          return (
            <div
              key={item.id}
              className={`flex flex-col justify-between rounded-2xl border p-3 transition-colors ${
                qty > 0
                  ? 'border-amber-500/60 bg-amber-500/5 dark:bg-amber-500/8'
                  : 'border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0f1424]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-amber-600 dark:text-amber-400">
                    {catIcon(item.category)}
                  </span>
                  {item.stock !== undefined && (
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      {lang === 'fa' ? `موجودی ${toPersianDigits(item.stock)}` : `Qty ${item.stock}`}
                    </span>
                  )}
                </div>
                <h3 className="mt-2.5 line-clamp-2 text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {lang === 'fa' ? item.name : item.nameEn || item.name}
                </h3>
                <div className="mt-1 text-xs font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                  {formatCurrency(item.price, lang)}
                </div>
              </div>

              <div className="mt-3">
                {qty === 0 ? (
                  <button
                    type="button"
                    onClick={() => addOne(item.id)}
                    className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-amber-500 hover:text-slate-950 dark:bg-slate-800 dark:hover:bg-amber-500 text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{lang === 'fa' ? 'افزودن' : 'Add'}</span>
                  </button>
                ) : (
                  <div className="flex h-11 items-center justify-between rounded-xl bg-amber-500 px-1 text-slate-950">
                    <button
                      type="button"
                      onClick={() => removeOne(item.id)}
                      aria-label="کم کردن"
                      className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-black/10"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <span className="text-sm font-extrabold tabular-nums">
                      {lang === 'fa' ? toPersianDigits(qty) : qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => addOne(item.id)}
                      aria-label="زیاد کردن"
                      className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-black/10"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating Cart Bar above bottom navigation */}
      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-6xl px-4">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex h-14 w-full items-center justify-between rounded-2xl bg-amber-500 hover:bg-amber-400 px-4 text-slate-950 shadow-lg transition-colors"
          >
            <div className="flex items-center gap-2.5 font-extrabold text-sm">
              <ShoppingBag className="h-5 w-5" />
              <span>
                {lang === 'fa'
                  ? `سبد خرید (${toPersianDigits(cartCount)} قلم)`
                  : `Cart (${cartCount})`}
              </span>
            </div>
            <span className="text-sm font-extrabold tabular-nums">
              {formatCurrency(cartTotal, lang)}
            </span>
          </button>
        </div>
      )}

      {/* Checkout Bottom Sheet */}
      <BottomSheet
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title={lang === 'fa' ? 'تکمیل سفارش بوفه' : 'Buffet Checkout'}
        subtitle={lang === 'fa' ? `${toPersianDigits(cartCount)} قلم` : `${cartCount} items`}
        footer={
          <button
            type="button"
            disabled={paymentMethod === 'debt' && !selectedCustomerId && !customerName.trim()}
            onClick={handleConfirm}
            className="h-12 w-full rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-sm font-extrabold text-slate-950"
          >
            {lang === 'fa'
              ? `ثبت فاکتور بوفه · ${formatCurrency(cartTotal, lang)}`
              : `Confirm · ${formatCurrency(cartTotal, lang)}`}
          </button>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090d18] p-3">
            {cartEntries.map(({ item, quantity }) => (
              <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex-1 truncate font-medium text-slate-800 dark:text-slate-200">
                  {lang === 'fa' ? item.name : item.nameEn || item.name} ×{' '}
                  {lang === 'fa' ? toPersianDigits(quantity) : quantity}
                </span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(item.price * quantity, lang)}
                </span>
                <button
                  type="button"
                  onClick={() => removeOne(item.id)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Customer Name Autocomplete */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              {paymentMethod === 'debt'
                ? lang === 'fa'
                  ? 'نام مشتری دفتر (الزامی)'
                  : 'Ledger Customer (Required)'
                : lang === 'fa'
                  ? 'نام مشتری (اختیاری)'
                  : 'Customer Name (Optional)'}
            </label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                setSelectedCustomerId(undefined);
              }}
              placeholder={lang === 'fa' ? 'انتخاب از دفتر یا تایپ نام...' : 'Pick from ledger or type...'}
              className="h-11 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#090d18] px-3 text-sm text-slate-900 dark:text-white focus:border-amber-500 focus:outline-none"
            />
            {matchingCustomers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {matchingCustomers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCustomerName(c.name);
                      setSelectedCustomerId(c.id);
                    }}
                    className={`h-9 rounded-lg border px-2.5 text-xs font-semibold ${
                      selectedCustomerId === c.id
                        ? 'border-amber-500 bg-amber-500 text-slate-950'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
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
        </div>
      </BottomSheet>
    </div>
  );
};
