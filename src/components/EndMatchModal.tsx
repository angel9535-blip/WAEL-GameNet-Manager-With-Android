import React, { useState } from 'react';
import { X, Trophy, Swords, CheckCircle2, AlertCircle, Ban } from 'lucide-react';
import { Station } from '../types';
import { toPersianDigits } from '../utils/formatters';

interface EndMatchModalProps {
  station: Station;
  onClose: () => void;
  onConfirmEndMatch: (stationId: string, finalRoundOutcome: 'player1_loss' | 'player2_loss' | 'skip') => void;
  lang: 'fa' | 'en';
}

export const EndMatchModal: React.FC<EndMatchModalProps> = ({
  station,
  onClose,
  onConfirmEndMatch,
  lang,
}) => {
  const isFa = lang === 'fa';
  const match = station.matchInfo;
  if (!match) return null;

  const player1 = match.player1 || (isFa ? 'بازیکن ۱' : 'Player 1');
  const player2 = match.player2 || (isFa ? 'بازیکن ۲' : 'Player 2');
  const currentRound = match.currentRound || 1;

  // Selected outcome for the final ongoing round
  const [outcome, setOutcome] = useState<'player1_loss' | 'player2_loss' | 'skip'>('player1_loss');

  // Preview final scores based on selected outcome
  const previewScore1 = outcome === 'player2_loss' ? (match.score1 || 0) + 1 : (match.score1 || 0); // P1 wins
  const previewScore2 = outcome === 'player1_loss' ? (match.score2 || 0) + 1 : (match.score2 || 0); // P2 wins

  const lossesP1 = previewScore2;
  const lossesP2 = previewScore1;

  let projectedLoser = '';
  if (lossesP1 > lossesP2) {
    projectedLoser = player1;
  } else if (lossesP2 > lossesP1) {
    projectedLoser = player2;
  } else {
    projectedLoser = isFa ? 'تساوی در باخت‌ها' : 'Tied';
  }

  const handleConfirm = () => {
    onConfirmEndMatch(station.id, outcome);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 dark:bg-black/85 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white dark:bg-[var(--app-surface)] border border-purple-300 dark:border-purple-500/50 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-[var(--app-sidebar)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-purple-500/15 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Trophy className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {isFa ? 'پایان بازی و تعیین بازنده مسابقه' : 'End Match & Determine Loser'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isFa ? `ثبت نتیجه آخرین دست (راند ${toPersianDigits(currentRound)}) و صدور فاکتور` : `Finalize round ${currentRound} and bill loser`}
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

        {/* Content */}
        <div className="p-5 space-y-4">
          <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-center">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">
              {isFa ? 'امتیازات ثبت‌شده قبل از راند آخر:' : 'Current Standings:'}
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
              {isFa ? `نتیجه آخرین بازی (راند ${toPersianDigits(currentRound)}) چه شد؟` : `Outcome of final Round ${currentRound}:`}
            </label>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setOutcome('player1_loss')}
                className={`p-3 rounded-xl border text-start flex items-center justify-between transition-all ${
                  outcome === 'player1_loss'
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-950 dark:text-white ring-2 ring-rose-500/30 font-bold'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <span className="text-xs">{isFa ? `«${player1}» در این دست باخت` : `${player1} lost this round`}</span>
                </div>
                <span className="text-[10px] text-rose-600 dark:text-rose-400 font-mono">
                  {isFa ? `(+۱ باخت برای ${player1})` : `(+1 Loss)`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOutcome('player2_loss')}
                className={`p-3 rounded-xl border text-start flex items-center justify-between transition-all ${
                  outcome === 'player2_loss'
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-950 dark:text-white ring-2 ring-rose-500/30 font-bold'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <span className="text-xs">{isFa ? `«${player2}» در این دست باخت` : `${player2} lost this round`}</span>
                </div>
                <span className="text-[10px] text-rose-600 dark:text-rose-400 font-mono">
                  {isFa ? `(+۱ باخت برای ${player2})` : `(+1 Loss)`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOutcome('skip')}
                className={`p-3 rounded-xl border text-start flex items-center justify-between transition-all ${
                  outcome === 'skip'
                    ? 'bg-slate-200 dark:bg-slate-800 border-slate-400 dark:border-slate-500 text-slate-900 dark:text-white ring-2 ring-slate-400/30 font-bold'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Ban className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-xs">{isFa ? 'این دست ناتمام ماند (محاسبه نشود)' : 'Incomplete round (Do not count)'}</span>
                </div>
                <span className="text-[10px] text-slate-500">{isFa ? 'فقط راندهای ثبت‌شده' : 'Previous only'}</span>
              </button>
            </div>
          </div>

          <div className="p-3 bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/40 rounded-xl space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-purple-700 dark:text-purple-300 font-medium">{isFa ? 'بازنده نهایی با بیشترین باخت:' : 'Final Payer (Most Losses):'}</span>
              <strong className="text-rose-700 dark:text-rose-300 font-bold text-sm bg-rose-100 dark:bg-rose-950/60 px-2.5 py-0.5 rounded border border-rose-300 dark:border-rose-800/60">
                {projectedLoser}
              </strong>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums pt-1 border-t border-purple-200 dark:border-purple-900/40 flex justify-between">
              <span>{player1}: {toPersianDigits(lossesP1)} باخت</span>
              <span>{player2}: {toPersianDigits(lossesP2)} باخت</span>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={handleConfirm}
              className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-lg shadow-purple-950/20 flex items-center justify-center gap-2 transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isFa ? 'تایید بازنده و مشاهده فاکتور نهایی' : 'Confirm Loser & View Invoice'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
