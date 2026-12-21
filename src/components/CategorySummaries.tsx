import React from 'react';
import { Gamepad2, Disc3, Glasses, Monitor, Layers } from 'lucide-react';
import { Station } from '../types';
import { toPersianDigits } from '../utils/formatters';

interface CategorySummariesProps {
  stations: Station[];
  selectedCategory: string; // 'all' | 'console' | 'billiards' | 'vr' | 'pc'
  onSelectCategory: (cat: string) => void;
  lang: 'fa' | 'en';
}

export const CategorySummaries: React.FC<CategorySummariesProps> = ({
  stations,
  selectedCategory,
  onSelectCategory,
  lang,
}) => {
  const isFa = lang === 'fa';

  const getStats = (cat: string) => {
    let list: Station[] = [];
    if (cat === 'console') {
      list = stations.filter((s) => s.category === 'console' || s.category === 'ps5');
    } else {
      list = stations.filter((s) => s.category === cat);
    }
    const active = list.filter((s) => s.status !== 'free').length;
    return { active, total: list.length };
  };

  const consoleStats = getStats('console');
  const billiardsStats = getStats('billiards');
  const vrStats = getStats('vr');
  const pcStats = getStats('pc');
  const totalActive = stations.filter((s) => s.status !== 'free').length;
  const totalStations = stations.length;

  const categories = [
    {
      id: 'all',
      title: isFa ? 'همه ایستگاه‌ها' : 'All Stations',
      icon: Layers,
      active: totalActive,
      total: totalStations,
      borderColor: 'border-indigo-500 dark:border-indigo-500/60',
      activeBg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300',
    },
    {
      id: 'console',
      title: isFa ? 'کنسول‌های بازی' : 'Gaming Consoles',
      icon: Gamepad2,
      active: consoleStats.active,
      total: consoleStats.total,
      borderColor: 'border-blue-500 dark:border-blue-500/60',
      activeBg: 'bg-blue-500/15 text-blue-600 dark:text-blue-300',
    },
    {
      id: 'billiards',
      title: isFa ? 'میزهای بیلیارد' : '8-Ball Tables',
      icon: Disc3,
      active: billiardsStats.active,
      total: billiardsStats.total,
      borderColor: 'border-emerald-500 dark:border-emerald-500/60',
      activeBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
    },
    {
      id: 'vr',
      title: isFa ? 'واقعیت مجازی' : 'VR Gaming',
      icon: Glasses,
      active: vrStats.active,
      total: vrStats.total,
      borderColor: 'border-purple-500 dark:border-purple-500/60',
      activeBg: 'bg-purple-500/15 text-purple-600 dark:text-purple-300',
    },
    {
      id: 'pc',
      title: isFa ? 'کامپیوتر گیمینگ' : 'PC Gaming',
      icon: Monitor,
      active: pcStats.active,
      total: pcStats.total,
      borderColor: 'border-amber-500 dark:border-amber-500/60',
      activeBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      {categories.map((cat) => {
        const isSelected = selectedCategory === cat.id;
        const Icon = cat.icon;
        const percent = cat.total > 0 ? Math.round((cat.active / cat.total) * 100) : 0;

        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelectCategory(cat.id)}
            className={`p-3.5 rounded-2xl flex flex-col justify-between transition-all duration-200 border text-start ${
              isSelected
                ? `bg-white dark:bg-slate-800/90 ${cat.borderColor} shadow-md ring-1 ring-indigo-500/15 dark:ring-white/10`
                : 'bg-white/90 dark:bg-[var(--app-surface)] border-slate-200 dark:border-slate-800/80 hover:bg-white dark:hover:bg-slate-800/60 hover:border-slate-300 dark:hover:border-slate-700/60'
            }`}
          >
            <div className="flex items-center justify-between w-full mb-2">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                  isSelected
                    ? cat.activeBg
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700/50">
                {isFa
                  ? `${toPersianDigits(cat.active)} از ${toPersianDigits(cat.total)}`
                  : `${cat.active}/${cat.total}`}
              </span>
            </div>

            <div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                {cat.title}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                <span>{isFa ? 'میزان اشغال:' : 'Occupancy:'}</span>
                <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                  {isFa ? `%${toPersianDigits(percent)}` : `${percent}%`}
                </span>
              </div>
            </div>

            {/* Mini Progress Bar */}
            <div className="w-full bg-slate-200 dark:bg-slate-900/80 h-1.5 rounded-full overflow-hidden mt-2.5">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  percent > 80
                    ? 'bg-rose-500'
                    : percent > 40
                    ? 'bg-amber-400'
                    : 'bg-emerald-500 dark:bg-emerald-400'
                }`}
                style={{ width: `${percent}%` }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
};
