import React, { useState, useRef, useEffect } from 'react';
import {
  Coffee,
  Plus,
  Minus,
  ShoppingCart,
  Trash2,
  CreditCard,
  Banknote,
  BookOpen,
  ChevronDown,
  Check,
  User,
  Search,
  CheckCircle2,
  Pencil,
  AlertTriangle,
  X,
} from 'lucide-react';
import { BuffetItem, CustomerAccount, SessionReceipt } from '../types';
import { formatCurrency, toPersianDigits, formatPersianDateTime } from '../utils/formatters';

interface BuffetModalProps {
  buffetItems: BuffetItem[];
  customers: CustomerAccount[];
  onUpdateBuffetItems: (items: BuffetItem[]) => void;
  onConfirmBuffetCheckout: (data: {
    receipt: SessionReceipt;
    customerId?: string;
  }) => void;
  lang: 'fa' | 'en';
}

export const BuffetModal: React.FC<BuffetModalProps> = ({
  buffetItems,
  customers,
  onUpdateBuffetItems,
  onConfirmBuffetCheckout,
  lang,
}) => {
  const isFa = lang === 'fa';
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | 'drink' | 'hot' | 'snack'>('all');
  const [cart, setCart] = useState<{ [itemId: string]: number }>({});
  const [paymentMethod, setPaymentMethod] = useState<'pos' | 'cash' | 'debt'>('pos');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [dropdownMode, setDropdownMode] = useState<'closed' | 'search' | 'all'>('closed');
  const [checkoutSuccessMsg, setCheckoutSuccessMsg] = useState<string | null>(null);
  const [showAddItem, setShowAddItem] = useState(false);

  const customerPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (customerPickerRef.current && !customerPickerRef.current.contains(e.target as Node)) {
        setDropdownMode('closed');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!checkoutSuccessMsg) return;
    const t = window.setTimeout(() => setCheckoutSuccessMsg(null), 3500);
    return () => window.clearTimeout(t);
  }, [checkoutSuccessMsg]);

  // New item inputs
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState<number>(35000);
  const [newItemCategory, setNewItemCategory] = useState<'drink' | 'hot' | 'snack'>('drink');

  // Edit & Delete item states
  const [editingItem, setEditingItem] = useState<BuffetItem | null>(null);
  const [editItemName, setEditItemName] = useState('');
  const [editItemPrice, setEditItemPrice] = useState<number>(0);
  const [editItemCategory, setEditItemCategory] = useState<'drink' | 'hot' | 'snack'>('drink');
  const [itemToDelete, setItemToDelete] = useState<BuffetItem | null>(null);

  const handleQtyChange = (itemId: string, delta: number) => {
    setCart((prev) => {
      const current = prev[itemId] || 0;
      const next = Math.max(0, current + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      }
      return { ...prev, [itemId]: next };
    });
  };

  const handleClearCart = () => setCart({});

  const filteredItems = buffetItems.filter((item) => {
    const matchesCat = activeCategory === 'all' || item.category === activeCategory;
    const matchesSearch =
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.nameEn.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const cartItemsList = Object.entries(cart).map(([itemId, qty]) => {
    const item = buffetItems.find((i) => i.id === itemId)!;
    return { item, qty, total: (item?.price || 0) * qty };
  }).filter((c) => c.item !== undefined);

  const cartTotal = cartItemsList.reduce((sum, c) => sum + c.total, 0);

  const customerMatches = customers.filter(
    (c) =>
      customerName.trim() &&
      (c.name.toLowerCase().includes(customerName.toLowerCase().trim()) ||
        (c.phone || '').includes(customerName.trim()))
  );
  const visibleCustomers = dropdownMode === 'all' ? customers : customerMatches;

  const selectCustomer = (c: CustomerAccount) => {
    setCustomerName(c.name);
    setCustomerPhone(c.phone || '');
    setSelectedCustomerId(c.id);
    setDropdownMode('closed');
  };

  const resolvedDebtCustomerId =
    selectedCustomerId ||
    customers.find(
      (c) => customerName.trim() && c.name.trim().toLowerCase() === customerName.trim().toLowerCase()
    )?.id ||
    (customers[0]?.id || '');

  const isDebtMissingCustomer = paymentMethod === 'debt' && !resolvedDebtCustomerId;

  const handleDirectCheckout = () => {
    if (cartItemsList.length === 0) return;
    if (paymentMethod === 'debt' && !resolvedDebtCustomerId) return;

    const now = Date.now();
    const debtAccount =
      paymentMethod === 'debt'
        ? customers.find((c) => c.id === resolvedDebtCustomerId)
        : undefined;

    const finalCustomerName =
      debtAccount?.name ||
      customerName.trim() ||
      (isFa ? 'مشتری آزاد بوفه' : 'Buffet Customer');

    const receipt: SessionReceipt = {
      id: `rec-buf-${now}-${Math.random().toString(36).slice(2, 5)}`,
      receiptNumber: String(Math.floor(100000 + Math.random() * 900000)),
      stationId: 'buffet-direct',
      stationName: isFa ? 'صندوق مستقیم بوفه' : 'Direct Buffet POS',
      category: 'ps5',
      customerName: finalCustomerName,
      customerPhone: debtAccount?.phone || customerPhone.trim() || undefined,
      startTime: now,
      endTime: now,
      durationMinutes: 0,
      controllersCount: 0,
      stationCost: 0,
      buffetOrders: cartItemsList.map((c) => ({
        id: `ord-${now}-${c.item.id}`,
        buffetItemId: c.item.id,
        name: isFa ? c.item.name : c.item.nameEn || c.item.name,
        price: c.item.price,
        quantity: c.qty,
        timestamp: now,
      })),
      buffetCost: cartTotal,
      discount: 0,
      finalAmount: cartTotal,
      paymentMethod,
      customerId: paymentMethod === 'debt' ? resolvedDebtCustomerId : undefined,
      date: formatPersianDateTime(now),
    };

    onConfirmBuffetCheckout({
      receipt,
      customerId: paymentMethod === 'debt' ? resolvedDebtCustomerId : undefined,
    });
    setCart({});
    setCustomerName('');
    setCustomerPhone('');
    setSelectedCustomerId('');
    setDropdownMode('closed');
    setCheckoutSuccessMsg(
      paymentMethod === 'debt'
        ? isFa
          ? `فیش بوفه به حساب دفتری «${finalCustomerName}» ثبت شد`
          : `Buffet order added to ${finalCustomerName}'s debt`
        : isFa
        ? `فروش بوفه (${formatCurrency(cartTotal, lang)}) با موفقیت ثبت شد`
        : 'Buffet checkout recorded'
    );
  };

  const handleAddNewItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim() || newItemPrice < 0) return;

    const newItem: BuffetItem = {
      id: `buf-${Date.now()}`,
      name: newItemName.trim(),
      nameEn: newItemName.trim(),
      price: newItemPrice,
      category: newItemCategory,
    };

    onUpdateBuffetItems([...buffetItems, newItem]);
    setNewItemName('');
    setShowAddItem(false);
  };

  const openEditItemModal = (item: BuffetItem) => {
    setEditingItem(item);
    setEditItemName(item.name);
    setEditItemPrice(item.price);
    setEditItemCategory(item.category);
  };

  const handleSaveEditItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editItemName.trim() || editItemPrice < 0) return;

    const updated = buffetItems.map((item) => {
      if (item.id === editingItem.id) {
        return {
          ...item,
          name: editItemName.trim(),
          nameEn: editItemName.trim(),
          price: editItemPrice,
          category: editItemCategory,
        };
      }
      return item;
    });

    onUpdateBuffetItems(updated);
    setEditingItem(null);
  };

  const handleConfirmDeleteItem = () => {
    if (!itemToDelete) return;
    const updated = buffetItems.filter((item) => item.id !== itemToDelete.id);
    onUpdateBuffetItems(updated);
    setCart((prev) => {
      if (!prev[itemToDelete.id]) return prev;
      const copy = { ...prev };
      delete copy[itemToDelete.id];
      return copy;
    });
    setItemToDelete(null);
  };

  const getCategoryLabel = (category: BuffetItem['category']) => {
    if (!isFa) return category;
    switch (category) {
      case 'drink':
        return 'نوشیدنی سرد';
      case 'hot':
        return 'بار گرم';
      case 'snack':
        return 'تنقلات';
      default:
        return category;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 shadow-sm dark:shadow-none">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Coffee className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isFa ? 'صندوق فروش مستقیم بوفه و کافه گیم‌نت' : 'GameNet Buffet & Cafe POS'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isFa ? 'فروش سریع نوشیدنی، خوراکی و قهوه با صدور فیش و محاسبه موجودی' : 'Quick drink & snack sales'}
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowAddItem(true)}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 transition-colors self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isFa ? 'افزودن خوراکی جدید به منو' : 'Add New Item to Menu'}</span>
        </button>
      </div>

      {/* Main Split Grid: Catalog on Left, POS Cart on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Catalog (2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          {/* Search & Category Filter */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={isFa ? 'جستجو در منو (ردبول، چیپس، اسپرسو...)' : 'Search menu...'}
                className="w-full pr-9 pl-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'all', labelFa: 'همه', labelEn: 'All' },
                { id: 'drink', labelFa: 'سرد', labelEn: 'Cold' },
                { id: 'hot', labelFa: 'گرم', labelEn: 'Hot' },
                { id: 'snack', labelFa: 'تنقلات', labelEn: 'Snacks' },
              ].map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActiveCategory(c.id as typeof activeCategory)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                    activeCategory === c.id
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isFa ? c.labelFa : c.labelEn}
                </button>
              ))}
            </div>
          </div>

          {/* Items Grid */}
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-slate-500 text-xs rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-dashed border-slate-300 dark:border-slate-800">
              {isFa ? 'محصولی در این بخش یافت نشد.' : 'No items found.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {filteredItems.map((item) => {
                const qty = cart[item.id] || 0;
                return (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 flex flex-col justify-between transition-all shadow-sm dark:shadow-none"
                  >
                    <div className="mb-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                          {getCategoryLabel(item.category)}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditItemModal(item)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-indigo-100 dark:hover:bg-indigo-600/30 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
                            title={isFa ? 'ویرایش محصول' : 'Edit Item'}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setItemToDelete(item)}
                            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-rose-100 dark:hover:bg-rose-950/80 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                            title={isFa ? 'حذف محصول' : 'Delete Item'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <h4 className="font-semibold text-xs text-slate-900 dark:text-white mt-2">{item.name}</h4>
                      <p className="text-[11px] font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                        {formatCurrency(item.price, lang)}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
                      {qty > 0 ? (
                        <div className="flex items-center gap-1.5 w-full justify-between">
                          <button
                            onClick={() => handleQtyChange(item.id, -1)}
                            className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono tabular-nums font-bold text-xs text-slate-900 dark:text-white">
                            {isFa ? toPersianDigits(qty) : qty}
                          </span>
                          <button
                            onClick={() => handleQtyChange(item.id, 1)}
                            className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 flex items-center justify-center shadow-sm"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => handleQtyChange(item.id, 1)}
                          className="w-full py-1.5 px-3 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-700 dark:text-slate-300 transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{isFa ? 'افزودن به سبد' : 'Add to Cart'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* POS Cart Summary (1 col) */}
        <div className="p-4 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 shadow-md flex flex-col justify-between h-fit sticky top-20">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  {isFa ? 'سبد فروش نقدی بوفه' : 'Buffet Cart'}
                </h3>
              </div>
              {cartItemsList.length > 0 && (
                <button
                  onClick={handleClearCart}
                  className="text-slate-500 hover:text-rose-500 dark:hover:text-rose-400 text-xs flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isFa ? 'خالی کردن' : 'Clear'}</span>
                </button>
              )}
            </div>

            {/* Cart Items List */}
            {cartItemsList.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-xs">
                {isFa ? 'هنوز خوراکی یا نوشیدنی انتخاب نشده است.' : 'Cart is empty. Select items from the menu.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800/80 my-3 max-h-64 overflow-y-auto space-y-1">
                {cartItemsList.map(({ item, qty, total }) => (
                  <div key={item.id} className="py-2 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-white">{item.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {isFa ? toPersianDigits(qty) : qty} × {formatCurrency(item.price, lang)}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-200">
                      {formatCurrency(total, lang)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Customer Name + Ledger Autocomplete & Payment Selector */}
            <div ref={customerPickerRef} className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
                  <span>{isFa ? 'مشتری / طرف حساب:' : 'Customer:'}</span>
                </label>
                {customers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDropdownMode((prev) => (prev === 'all' ? 'closed' : 'all'))}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 border transition-colors ${
                      dropdownMode === 'all'
                        ? 'bg-indigo-600 text-white border-indigo-500'
                        : 'bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-800 text-indigo-600 dark:text-indigo-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <BookOpen className="w-3 h-3" />
                    <span className="tabular-nums">
                      {isFa
                        ? `دفتر مشتریان (${toPersianDigits(customers.length)})`
                        : `Ledger (${customers.length})`}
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
                    setSelectedCustomerId('');
                    setCustomerPhone('');
                    setDropdownMode(val.trim() ? 'search' : 'closed');
                  }}
                  onFocus={() => {
                    if (!customerName.trim() && customers.length > 0) {
                      setDropdownMode('all');
                    } else if (customerMatches.length > 0) {
                      setDropdownMode('search');
                    }
                  }}
                  placeholder={isFa ? 'تایپ نام یا انتخاب از دفتر مشتریان...' : 'Type name or pick from ledger...'}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />

                {dropdownMode !== 'closed' && customers.length > 0 && (
                  <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-[#0d1222] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-30 overflow-hidden max-h-48 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800/80">
                    {visibleCustomers.length === 0 ? (
                      <div className="p-2.5 text-center text-[11px] text-slate-500">
                        {isFa
                          ? 'مشتری‌ای با این نام در دفتر یافت نشد (مشتری آزاد)'
                          : 'No matching customer in ledger'}
                      </div>
                    ) : (
                      visibleCustomers.map((c) => {
                        const isPicked = selectedCustomerId === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => selectCustomer(c)}
                            className={`w-full p-2 text-start text-xs hover:bg-slate-100 dark:hover:bg-slate-800/90 flex items-center justify-between gap-2 transition-colors ${
                              isPicked
                                ? 'bg-indigo-50 dark:bg-indigo-600/20 text-indigo-900 dark:text-white'
                                : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {isPicked && <Check className="w-3.5 h-3.5 text-indigo-500 shrink-0" />}
                              <span className="font-semibold truncate">{c.name}</span>
                              {c.phone && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums shrink-0">
                                  {c.phone}
                                </span>
                              )}
                            </div>
                            <span
                              className={`text-[10px] font-mono tabular-nums shrink-0 ${
                                c.balance > 0
                                  ? 'text-rose-600 dark:text-rose-300 font-semibold'
                                  : 'text-emerald-600 dark:text-emerald-400'
                              }`}
                            >
                              {c.balance > 0
                                ? formatCurrency(c.balance, lang)
                                : isFa
                                ? 'حساب صاف'
                                : 'Clear'}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('pos')}
                  className={`py-2 px-1.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                    paymentMethod === 'pos'
                      ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <CreditCard className="w-3.5 h-3.5 shrink-0" />
                  <span>{isFa ? 'کارتخوان' : 'Card'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`py-2 px-1.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                    paymentMethod === 'cash'
                      ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Banknote className="w-3.5 h-3.5 shrink-0" />
                  <span>{isFa ? 'نقدی' : 'Cash'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPaymentMethod('debt');
                    if (!selectedCustomerId && resolvedDebtCustomerId) {
                      const picked = customers.find((c) => c.id === resolvedDebtCustomerId);
                      if (picked) {
                        setSelectedCustomerId(picked.id);
                        setCustomerName(picked.name);
                        setCustomerPhone(picked.phone || '');
                      }
                    }
                  }}
                  className={`py-2 px-1.5 rounded-lg text-[11px] font-medium border flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                    paymentMethod === 'debt'
                      ? 'bg-rose-600 text-white border-rose-500 shadow-sm'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>{isFa ? 'حساب دفتری' : 'Debt'}</span>
                </button>
              </div>

              {paymentMethod === 'debt' && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800/40 space-y-1.5">
                  <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                    {isFa ? 'انتخاب حساب مشتری برای ثبت نسیه:' : 'Select customer ledger account:'}
                  </div>
                  {customers.length === 0 ? (
                    <div className="text-[11px] text-rose-600 dark:text-rose-400">
                      {isFa
                        ? 'ابتدا در بخش «دفتر حساب مشتریان» حداقل یک مشتری تعریف کنید.'
                        : 'Add a customer in Customer Ledger first.'}
                    </div>
                  ) : (
                    <select
                      value={resolvedDebtCustomerId}
                      onChange={(e) => {
                        const c = customers.find((item) => item.id === e.target.value);
                        if (c) {
                          setSelectedCustomerId(c.id);
                          setCustomerName(c.name);
                          setCustomerPhone(c.phone || '');
                        }
                      }}
                      className="w-full px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-800/50 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-none"
                    >
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.phone ? ` (${c.phone})` : ''} —{' '}
                          {isFa
                            ? `بدهی فعلی: ${formatCurrency(c.balance, lang)}`
                            : `Debt: ${formatCurrency(c.balance, lang)}`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>
          </div>

          {checkoutSuccessMsg && (
            <div className="mt-3 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-700/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{checkoutSuccessMsg}</span>
            </div>
          )}

          {/* Cart Total & Checkout Button */}
          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-white">
              <span>{isFa ? 'جمع کل پرداختی:' : 'Grand Total:'}</span>
              <span className="font-mono tabular-nums text-base text-emerald-600 dark:text-emerald-400">
                {formatCurrency(cartTotal, lang)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleDirectCheckout}
              disabled={cartItemsList.length === 0 || isDebtMissingCustomer}
              className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all ${
                cartItemsList.length > 0 && !isDebtMissingCustomer
                  ? paymentMethod === 'debt'
                    ? 'bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 text-white shadow-md shadow-rose-950/20'
                    : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 shadow-md shadow-amber-950/15 dark:shadow-amber-950/30'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {paymentMethod === 'debt'
                  ? isFa
                    ? 'ثبت در حساب دفتری و صدور فیش'
                    : 'Charge to Ledger & Save'
                  : isFa
                  ? 'ثبت فروش و صدور فیش بوفه'
                  : 'Checkout & Print'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Add New Item Modal */}
      {showAddItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {isFa ? 'افزودن خوراکی جدید به بوفه' : 'Add Item to Menu'}
              </h3>
              <button onClick={() => setShowAddItem(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">
                ✕
              </button>
            </div>

            <form onSubmit={handleAddNewItem} className="space-y-3">
              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'نام خوراکی یا نوشیدنی:' : 'Name:'}</label>
                <input
                  type="text"
                  required
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                  placeholder={isFa ? 'مثال: آبمیوه انبه، سان‌استار...' : 'e.g. Mango Juice'}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'قیمت فروش (تومان):' : 'Price (Tomans):'}</label>
                <input
                  type="number"
                  required
                  value={newItemPrice}
                  onChange={(e) => setNewItemPrice(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'دسته‌بندی:' : 'Category:'}</label>
                <select
                  value={newItemCategory}
                  onChange={(e) => setNewItemCategory(e.target.value as typeof newItemCategory)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="drink">{isFa ? 'نوشیدنی خنک' : 'Cold Drink'}</option>
                  <option value="hot">{isFa ? 'بار گرم و قهوه' : 'Hot Coffee'}</option>
                  <option value="snack">{isFa ? 'تنقلات و چیپس و کیک' : 'Snacks'}</option>
                </select>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl font-bold text-xs bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
                >
                  {isFa ? 'ثبت در منوی بوفه' : 'Save to Menu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Edit Item Modal */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setEditingItem(null)}
        >
          <div
            className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />
                <span>{isFa ? 'ویرایش محصول بوفه' : 'Edit Buffet Item'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditItem} className="space-y-3">
              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'نام خوراکی یا نوشیدنی:' : 'Name:'}
                </label>
                <input
                  type="text"
                  required
                  value={editItemName}
                  onChange={(e) => setEditItemName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                  {isFa ? 'قیمت فروش (تومان):' : 'Price (Tomans):'}
                </label>
                <input
                  type="number"
                  required
                  value={editItemPrice}
                  onChange={(e) => setEditItemPrice(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'دسته‌بندی:' : 'Category:'}</label>
                <select
                  value={editItemCategory}
                  onChange={(e) => setEditItemCategory(e.target.value as typeof editItemCategory)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="drink">{isFa ? 'نوشیدنی خنک' : 'Cold Drink'}</option>
                  <option value="hot">{isFa ? 'بار گرم و قهوه' : 'Hot Coffee'}</option>
                  <option value="snack">{isFa ? 'تنقلات و چیپس و کیک' : 'Snacks'}</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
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

      {/* Delete Item Confirmation Modal */}
      {itemToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in"
          onClick={() => setItemToDelete(null)}
        >
          <div
            className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-rose-600 dark:text-rose-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                <span>{isFa ? 'حذف محصول از منوی بوفه' : 'Delete Buffet Item'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {isFa ? (
                <>
                  آیا از حذف محصول <strong className="text-slate-900 dark:text-white">{itemToDelete.name}</strong> از منوی بوفه مطمئن هستید؟
                </>
              ) : (
                <>
                  Are you sure you want to remove <strong className="text-slate-900 dark:text-white">{itemToDelete.name}</strong> from the buffet menu?
                </>
              )}
            </p>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="flex-1 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                {isFa ? 'انصراف' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteItem}
                className="flex-1 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
              >
                {isFa ? 'تأیید و حذف' : 'Delete Item'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
