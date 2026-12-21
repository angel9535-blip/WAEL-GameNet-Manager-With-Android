import React, { useState } from 'react';
import { X, Coffee, Plus, Minus, Check, ShoppingBag } from 'lucide-react';
import { Station, BuffetItem, SessionBuffetOrder } from '../types';
import { formatCurrency, toPersianDigits } from '../utils/formatters';

interface SessionBuffetModalProps {
  station: Station;
  buffetItems: BuffetItem[];
  onClose: () => void;
  onConfirmOrder: (stationId: string, orders: SessionBuffetOrder[]) => void;
  lang: 'fa' | 'en';
}

export const SessionBuffetModal: React.FC<SessionBuffetModalProps> = ({
  station,
  buffetItems,
  onClose,
  onConfirmOrder,
  lang,
}) => {
  const isFa = lang === 'fa';
  const [cart, setCart] = useState<{ [itemId: string]: number }>({});
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'drink' | 'hot' | 'snack'>('all');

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

  const filteredItems = selectedCategory === 'all'
    ? buffetItems
    : buffetItems.filter((i) => i.category === selectedCategory);

  const cartTotal = Object.entries(cart).reduce((sum, [itemId, qty]) => {
    const item = buffetItems.find((i) => i.id === itemId);
    return sum + (item ? item.price * qty : 0);
  }, 0);

  const totalItemsCount = Object.values(cart).reduce((a, b) => a + b, 0);

  const handleSave = () => {
    const orders: SessionBuffetOrder[] = Object.entries(cart).map(([itemId, qty]) => {
      const item = buffetItems.find((i) => i.id === itemId)!;
      return {
        id: `ord-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        buffetItemId: item.id,
        name: isFa ? item.name : item.nameEn || item.name,
        price: item.price,
        quantity: qty,
        timestamp: Date.now(),
      };
    });

    onConfirmOrder(station.id, orders);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-slate-50 dark:bg-[var(--app-sidebar)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Coffee className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {isFa ? `ثبت سفارش بوفه: ${station.name}` : `Add Snacks to ${station.name}`}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFa ? 'اقلام به صورت مستقیم به فاکتور این ایستگاه اضافه خواهند شد' : 'Items will be billed to station tab'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Categories */}
        <div className="p-3 border-b border-slate-200 dark:border-slate-800/60 bg-slate-50/60 dark:bg-[#0e1322] flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'all', labelFa: 'همه خوراکی‌ها', labelEn: 'All' },
            { id: 'drink', labelFa: 'نوشیدنی سرد', labelEn: 'Cold Drinks' },
            { id: 'hot', labelFa: 'قهوه و بار گرم', labelEn: 'Hot Drinks' },
            { id: 'snack', labelFa: 'تنقلات و کیک', labelEn: 'Snacks' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id as typeof selectedCategory)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-amber-500 text-slate-950 font-bold'
                  : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isFa ? cat.labelFa : cat.labelEn}
            </button>
          ))}
        </div>

        {/* Items List */}
        <div className="p-4 overflow-y-auto flex-1 space-y-2">
          {filteredItems.map((item) => {
            const qty = cart[item.id] || 0;
            return (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800/80 flex items-center justify-between"
              >
                <div>
                  <div className="font-semibold text-xs text-slate-900 dark:text-white">
                    {isFa ? item.name : item.nameEn || item.name}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                    {formatCurrency(item.price, lang)}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {qty > 0 && (
                    <>
                      <button
                        onClick={() => handleQtyChange(item.id, -1)}
                        className="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 flex items-center justify-center transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono tabular-nums font-bold text-xs text-slate-900 dark:text-white min-w-[20px] text-center">
                        {isFa ? toPersianDigits(qty) : qty}
                      </span>
                    </>
                  )}
                  <button
                    onClick={() => handleQtyChange(item.id, 1)}
                    className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 flex items-center justify-center shadow-sm transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer with Cart Total */}
        <div className="p-4 bg-slate-50 dark:bg-[var(--app-sidebar)] border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
              {isFa ? 'جمع اقلام انتخابی:' : 'Selected Total:'}
            </span>
            <span className="font-mono tabular-nums font-bold text-sm text-emerald-600 dark:text-emerald-400">
              {formatCurrency(cartTotal, lang)}
            </span>
          </div>

          <button
            onClick={handleSave}
            disabled={totalItemsCount === 0}
            className={`py-2 px-4 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              totalItemsCount > 0
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{isFa ? 'ثبت روی فاکتور این ایستگاه' : 'Add to Station Tab'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
