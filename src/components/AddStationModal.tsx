import React, { useState } from 'react';
import {
  X,
  Plus,
  Gamepad2,
  Tv,
  Disc3,
  Glasses,
  Monitor,
  Upload,
} from 'lucide-react';
import { Station, StationCategory, StationIconType } from '../types';

interface AddStationModalProps {
  onClose: () => void;
  onAddStation: (station: Station) => void;
  existingCount: number;
  lang: 'fa' | 'en';
}

export const AddStationModal: React.FC<AddStationModalProps> = ({
  onClose,
  onAddStation,
  existingCount,
  lang,
}) => {
  const isFa = lang === 'fa';
  const [name, setName] = useState(`کنسول بازی #${existingCount + 1}`);
  const [category, setCategory] = useState<StationCategory>('console');
  const [iconType, setIconType] = useState<StationIconType>('playstation');
  const [customImage, setCustomImage] = useState<string>('');

  const [rate1, setRate1] = useState<number>(90000);
  const [rate2, setRate2] = useState<number>(120000);
  const [rate3, setRate3] = useState<number>(150000);
  const [rate4, setRate4] = useState<number>(180000);
  const [flatRate, setFlatRate] = useState<number>(140000);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setCustomImage(event.target.result as string);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const isConsole = category === 'console' || category === 'ps5';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newStation: Station = {
      id: `${category}-${Date.now()}`,
      name: name.trim() || `Station ${existingCount + 1}`,
      category,
      deviceType: isConsole ? 'console' : category === 'billiards' ? 'table' : category === 'vr' ? 'vr' : 'pc',
      iconType,
      customImage: customImage || undefined,
      status: 'free',
      startTime: 0,
      realStartTime: 0,
      pausedAt: 0,
      elapsedOnPause: 0,
      prepaidAmount: 0,
      targetMinutes: 0,
      mode: 'incremental',
      customerName: '',
      controllersCount: 1,
      isExpired: false,
      gamepadRounds: [],
      sessionBuffetOrders: [],
      rate1: isConsole ? rate1 : undefined,
      rate2: isConsole ? rate2 : undefined,
      rate3: isConsole ? rate3 : undefined,
      rate4: isConsole ? rate4 : undefined,
      rate: !isConsole ? flatRate : undefined,
    };

    onAddStation(newStation);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              {isFa ? 'افزودن کنسول یا میز بازی جدید' : 'Add New Gaming Station'}
            </h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">✕</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'نام یا شماره دستگاه:' : 'Station Name:'}</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'دسته‌بندی دستگاه:' : 'Category:'}</label>
            <select
              value={category}
              onChange={(e) => {
                const cat = e.target.value as StationCategory;
                setCategory(cat);
                if (cat === 'console') {
                  setName(`کنسول بازی #${existingCount + 1}`);
                  setIconType('playstation');
                } else if (cat === 'billiards') {
                  setName(`میز بیلیارد ${existingCount + 1}`);
                  setIconType('table');
                } else if (cat === 'vr') {
                  setName(`VR Gaming ${existingCount + 1}`);
                  setIconType('vr');
                } else {
                  setName(`Gaming PC #${existingCount + 1}`);
                  setIconType('pc');
                }
              }}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
            >
              <option value="console">کنسول بازی (PlayStation, Xbox, Switch, ...)</option>
              <option value="billiards">میز بیلیارد (8-Ball Tables)</option>
              <option value="vr">واقعیت مجازی (VR Gaming)</option>
              <option value="pc">سیستم کامپیوتر گیمینگ (PC)</option>
            </select>
          </div>

          {/* Icon or Photo Selector */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-2.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              {isFa ? 'انتخاب آیکون یا تصویر دلخواه:' : 'Station Icon or Photo:'}
            </label>

            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {[
                { id: 'playstation', label: 'PS', icon: Gamepad2, color: 'text-indigo-500 dark:text-indigo-400' },
                { id: 'xbox', label: 'Xbox', icon: Tv, color: 'text-emerald-500 dark:text-emerald-400' },
                { id: 'nintendo', label: 'Switch', icon: Gamepad2, color: 'text-rose-500 dark:text-rose-400' },
                { id: 'gamepad', label: 'دسته', icon: Gamepad2, color: 'text-cyan-500 dark:text-cyan-400' },
                { id: 'table', label: 'بیلیارد', icon: Disc3, color: 'text-teal-500 dark:text-teal-400' },
                { id: 'vr', label: 'VR', icon: Glasses, color: 'text-purple-500 dark:text-purple-400' },
                { id: 'pc', label: 'PC', icon: Monitor, color: 'text-amber-500 dark:text-amber-400' },
              ].map((item) => {
                const Icon = item.icon;
                const isSelected = iconType === item.id && !customImage;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setIconType(item.id as StationIconType);
                      setCustomImage('');
                    }}
                    className={`p-2 rounded-lg text-xs font-medium border flex flex-col items-center gap-1 transition-all ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-600/30 border-indigo-500 text-indigo-900 dark:text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/60 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${item.color}`} />
                    <span className="text-[10px]">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 cursor-pointer flex items-center gap-2 transition-colors">
                <Upload className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                <span>{isFa ? 'آپلود تصویر میز / کنسول...' : 'Upload Image...'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>

              {customImage && (
                <div className="flex items-center gap-2">
                  <img src={customImage} alt="preview" className="w-7 h-7 rounded-lg object-cover border border-slate-300 dark:border-slate-600" />
                  <button
                    type="button"
                    onClick={() => setCustomImage('')}
                    className="text-[11px] text-rose-600 dark:text-rose-400 hover:text-rose-500"
                  >
                    {isFa ? 'حذف تصویر' : 'Remove'}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Rates */}
          {isConsole ? (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 block">
                {isFa ? 'تعرفه ساعتی دسته‌های بازی (تومان):' : 'Hourly Rates by Gamepads (Tomans):'}
              </span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: isFa ? '۱ دسته:' : '1 Pad:', val: rate1, setter: setRate1 },
                  { label: isFa ? '۲ دسته:' : '2 Pads:', val: rate2, setter: setRate2 },
                  { label: isFa ? '۳ دسته:' : '3 Pads:', val: rate3, setter: setRate3 },
                  { label: isFa ? '۴ دسته:' : '4 Pads:', val: rate4, setter: setRate4 },
                ].map((r, i) => (
                  <div key={i}>
                    <label className="text-[11px] text-slate-600 dark:text-slate-400 block mb-0.5">{r.label}</label>
                    <input
                      type="number"
                      value={r.val}
                      onChange={(e) => r.setter(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-lg text-xs font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">
                {isFa ? 'تعرفه ساعتی (تومان):' : 'Hourly Rate (Tomans):'}
              </label>
              <input
                type="number"
                value={flatRate}
                onChange={(e) => setFlatRate(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
          )}

          <div className="pt-3">
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
            >
              {isFa ? 'ثبت و ایجاد ایستگاه' : 'Create Station'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
