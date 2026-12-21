import React, { useState } from 'react';
import { X, Swords, Trophy, CheckCircle2, AlertCircle } from 'lucide-react';
import { Station } from '../types';
import { toPersianDigits } from '../utils/formatters';

interface NextRoundModalProps {
  station: Station;
  onClose: () => void;
  onConfirmNextRound: (stationId: string, loser: 'player1' | 'player2') => void;
  lang: 'fa' | 'en';
}

export const NextRoundModal: React.FC<NextRoundModalProps> = ({
  station,
  onClose,
  onConfirmNextRound,
  lang,
}) => {
  const isFa = lang === 'fa';
  const match = station.matchInfo;
  if (!match) return null;

  const player1 = match.player1 || (isFa ? 'بازیکن ۱' : 'Player 1');
  const player2 = match.player2 || (isFa ? 'بازیکن ۲' : 'Player 2');
  const currentRound = match.currentRound || 1;

  const [selectedLoser, setSelectedLoser] = useState<'player1' | 'player2'>('player1');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirmNextRound(station.id, selectedLoser);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800/80 flex items-center justify-between bg-slate-50 dark:bg-[var(--app-sidebar)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/15 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Swords className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {isFa ? `ثبت باخت راند ${toPersianDigits(currentRound)} مسابقه` : `Record Loss for Round ${currentRound}`}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFa ? `${player1} در برابر ${player2}` : `${player1} vs ${player2}`}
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-center">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
              {isFa ? 'نتایج و امتیازات تا این راند:' : 'Current Standings:'}
            </span>
            <div className="flex items-center justify-center gap-4 text-sm font-bold font-mono tabular-nums">
              <span className="text-indigo-600 dark:text-indigo-400">
                {player1}: {toPersianDigits(match.score1 || 0)} {isFa ? 'برد' : 'Wins'}
              </span>
              <span className="text-slate-400 dark:text-slate-600">-</span>
              <span className="text-purple-600 dark:text-purple-400">
                {player2}: {toPersianDigits(match.score2 || 0)} {isFa ? 'برد' : 'Wins'}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              {isFa ? `چه کسی در راند ${toPersianDigits(currentRound)} باخت؟` : `Who lost Round ${currentRound}?`}
            </label>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setSelectedLoser('player1')}
                className={`p-3.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                  selectedLoser === 'player1'
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-700 dark:text-rose-300 ring-2 ring-rose-500/30 font-bold shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="text-xs">{player1}</span>
                <span className="text-[10px] text-rose-600 dark:text-rose-400">{isFa ? '(بازنده راند)' : '(Loser)'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedLoser('player2')}
                className={`p-3.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${
                  selectedLoser === 'player2'
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-700 dark:text-rose-300 ring-2 ring-rose-500/30 font-bold shadow-sm'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="text-xs">{player2}</span>
                <span className="text-[10px] text-rose-600 dark:text-rose-400">{isFa ? '(بازنده راند)' : '(Loser)'}</span>
              </button>
            </div>
          </div>

          <div className="p-3 bg-purple-50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-900/30 rounded-xl text-[11px] text-purple-800 dark:text-purple-300 flex items-start gap-2">
            <Trophy className="w-4 h-4 text-purple-600 dark:text-purple-400 flex-shrink-0 mt-0.5" />
            <span>
              {isFa
                ? `با تایید، به راند ${toPersianDigits(currentRound + 1)} منتقل می‌شوید. در پایان بازی، فاکتور تسویه به صورت خودکار به نام بازنده‌ای که بیشترین باخت را داشته صادر می‌شود.`
                : 'Will advance to the next round. At checkout, bill is assigned to the player with the most losses.'}
            </span>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-950/20 flex items-center justify-center gap-2 transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isFa ? `ثبت باخت و شروع راند ${toPersianDigits(currentRound + 1)}` : `Confirm & Start Next Round`}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
