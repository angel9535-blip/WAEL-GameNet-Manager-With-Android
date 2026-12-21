import React, { useState } from 'react';
import { X, ArrowRightLeft, AlertCircle, CheckCircle2, Gamepad2, Disc3, Glasses, Monitor } from 'lucide-react';
import { Station } from '../types';
import { formatCurrency } from '../utils/formatters';
import { calculateCurrentStationBill, getStationHourlyRate } from '../utils/billing';

interface TransferModalProps {
  sourceStation: Station;
  availableStations: Station[];
  currentTime: number;
  onClose: () => void;
  onConfirmTransfer: (sourceId: string, targetId: string) => void;
  lang: 'fa' | 'en';
}

export const TransferModal: React.FC<TransferModalProps> = ({
  sourceStation,
  availableStations,
  currentTime,
  onClose,
  onConfirmTransfer,
  lang,
}) => {
  const isFa = lang === 'fa';
  const bill = calculateCurrentStationBill(sourceStation, currentTime);

  const normalizeCat = (cat: string) => (cat === 'ps5' ? 'console' : cat);
  const sourceCat = normalizeCat(sourceStation.category);

  // Prioritize same-category free stations first, then other free stations
  const freeTargetStations = availableStations
    .filter((s) => s.id !== sourceStation.id && s.status === 'free')
    .sort((a, b) => {
      const aSame = normalizeCat(a.category) === sourceCat ? 0 : 1;
      const bSame = normalizeCat(b.category) === sourceCat ? 0 : 1;
      return aSame - bSame;
    });

  const [targetId, setTargetId] = useState<string>(freeTargetStations[0]?.id || '');

  const effectiveTargetId =
    freeTargetStations.some((s) => s.id === targetId)
      ? targetId
      : (freeTargetStations[0]?.id || '');

  const selectedTarget = freeTargetStations.find((s) => s.id === effectiveTargetId);

  const handleTransfer = () => {
    if (!effectiveTargetId || effectiveTargetId === sourceStation.id) return;
    onConfirmTransfer(sourceStation.id, effectiveTargetId);
  };

  const getCategoryIcon = (cat: string) => {
    const normalized = normalizeCat(cat);
    if (normalized === 'billiards') return <Disc3 className="w-3.5 h-3.5 text-emerald-400" />;
    if (normalized === 'vr') return <Glasses className="w-3.5 h-3.5 text-purple-400" />;
    if (normalized === 'pc') return <Monitor className="w-3.5 h-3.5 text-amber-400" />;
    return <Gamepad2 className="w-3.5 h-3.5 text-indigo-400" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-slate-50 dark:bg-[var(--app-sidebar)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/15 dark:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
              <ArrowRightLeft className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {isFa ? `انتقال بازی: ${sourceStation.name}` : `Transfer Session: ${sourceStation.name}`}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFa ? 'انتقال تایم، حساب و سفارشات به ایستگاهی دیگر' : 'Relocate session to another station'}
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

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>{isFa ? 'ایستگاه مبدأ:' : 'Current Station:'}</span>
              <span className="font-bold text-slate-900 dark:text-white">{sourceStation.name}</span>
            </div>
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>{isFa ? 'نام مشتری:' : 'Customer:'}</span>
              <span>{sourceStation.customerName || (isFa ? 'مشتری آزاد' : 'Guest')}</span>
            </div>
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>{isFa ? 'هزینه کارکرد تا این لحظه:' : 'Accrued Cost:'}</span>
              <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">{formatCurrency(bill.grandTotal, lang)}</span>
            </div>
          </div>

          {freeTargetStations.length === 0 ? (
            <div className="p-4 bg-rose-50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/40 rounded-xl text-center space-y-2">
              <AlertCircle className="w-6 h-6 text-rose-500 dark:text-rose-400 mx-auto" />
              <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                {isFa ? 'در حال حاضر هیچ ایستگاه خالی دیگری جهت انتقال وجود ندارد!' : 'No other stations are currently free!'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                {isFa ? 'انتخاب ایستگاه مقصد (آزاد):' : 'Select Destination Station:'}
              </label>

              <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
                {freeTargetStations.map((s) => {
                  const isSelected = s.id === effectiveTargetId;
                  const targetRate = getStationHourlyRate(s, sourceStation.controllersCount || 1);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setTargetId(s.id)}
                      className={`w-full p-2.5 rounded-xl border text-xs flex items-center justify-between transition-all ${
                        isSelected
                          ? 'bg-cyan-50 dark:bg-cyan-950/50 border-cyan-500 text-cyan-950 dark:text-white ring-1 ring-cyan-500/40'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {getCategoryIcon(s.category)}
                        <span className="font-bold">{s.name}</span>
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatCurrency(targetRate, lang)}/{isFa ? 'ساعت' : 'hr'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                {isFa
                  ? 'با تایید انتقال، ایستگاه مبدأ آزاد می‌شود و تمام زمان، حساب و سفارشات بوفه با حفظ نرخ قبلی به ایستگاه مقصد منتقل خواهد شد.'
                  : 'Source station will become free and all session data will transfer to the destination station.'}
              </p>
            </div>
          )}

          {freeTargetStations.length > 0 && (
            <div className="pt-2">
              <button
                type="button"
                onClick={handleTransfer}
                disabled={!effectiveTargetId}
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white shadow-lg shadow-cyan-950/20 flex items-center justify-center gap-2 transition-all"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isFa
                    ? `تایید و انتقال به ${selectedTarget?.name || 'ایستگاه مقصد'}`
                    : `Transfer to ${selectedTarget?.name || 'Target'}`}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
