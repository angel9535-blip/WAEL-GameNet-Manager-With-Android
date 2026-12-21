import React, { useState } from 'react';
import { Gamepad2, CheckCircle2 } from 'lucide-react';

interface WelcomeSetupModalProps {
  initialName?: string;
  onSaveName: (shopName: string) => void;
  onSkip: () => void;
  lang: 'fa' | 'en';
}

export const WelcomeSetupModal: React.FC<WelcomeSetupModalProps> = ({
  initialName = '',
  onSaveName,
  onSkip,
  lang,
}) => {
  const isFa = lang === 'fa';
  const [name, setName] = useState(initialName);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) return;
    onSaveName(cleaned);
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/75 dark:bg-black/90 backdrop-blur-md animate-in fade-in">
      <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800/80 flex items-center gap-3 bg-slate-50 dark:bg-[var(--app-sidebar)]">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 p-[1.5px] shrink-0">
            <div className="w-full h-full bg-white dark:bg-[#0d1222] rounded-[10px] flex items-center justify-center">
              <Gamepad2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            </div>
          </div>
          <div>
            <h3 className="font-black text-base text-slate-900 dark:text-white">
              {isFa ? 'راه‌اندازی اولیه و نام گیم‌نت' : 'Welcome — Set Your GameNet Name'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isFa
                ? 'نام مجموعه خود را وارد کنید تا در کل برنامه و فیش‌ها درج شود'
                : 'Enter your club name to display across the app and receipts'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              {isFa ? 'نام دلخواه گیم‌نت / مجموعه:' : 'GameNet / Club Name:'}
            </label>
            <input
              type="text"
              autoFocus
              required
              maxLength={64}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isFa ? 'مثلاً: گیم‌نت آلفا یا کلاب پارس' : 'e.g. Alpha GameNet'}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 rounded-xl text-sm font-bold text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {isFa
                ? 'این نام در نوار کناری، عنوان پنجره و بالای فاکتورهای چاپی نمایش داده می‌شود و هر زمان از بخش تنظیمات قابل ویرایش است.'
                : 'Displayed in the sidebar, window title, and printed receipts. Editable anytime in Settings.'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2.5 pt-2">
            <button
              type="button"
              onClick={onSkip}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-colors"
            >
              {isFa ? 'رد کردن فعلی' : 'Skip for Now'}
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow-md shadow-indigo-950/20 flex items-center justify-center gap-2 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isFa ? 'ثبت نام و ورود به برنامه' : 'Save & Continue'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
