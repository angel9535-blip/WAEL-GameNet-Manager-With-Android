import React, { useState } from 'react';
import {
  Trophy,
  Plus,
  Swords,
  Trash2,
  Receipt,
  User,
  Shield,
  Award,
} from 'lucide-react';
import { MatchRound, Station } from '../types';
import { formatCurrency, toPersianDigits } from '../utils/formatters';

interface TournamentModalProps {
  stations: Station[];
  lang: 'fa' | 'en';
}

export const TournamentModal: React.FC<TournamentModalProps> = ({
  stations,
  lang,
}) => {
  const isFa = lang === 'fa';

  const [rounds, setRounds] = useState<MatchRound[]>(() => {
    try {
      const saved = localStorage.getItem('gamenet_tournaments_v3');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      {
        id: 'mr-1',
        gameTitle: 'FC 25 (FIFA)',
        player1: 'احسان',
        player2: 'سینا',
        score1: 2,
        score2: 3,
        loser: 'player1',
        cost: 30000,
        stationId: 'ps5-1',
        timestamp: Date.now() - 3600000,
      },
      {
        id: 'mr-2',
        gameTitle: 'FC 25 (FIFA)',
        player1: 'احسان',
        player2: 'سینا',
        score1: 4,
        score2: 1,
        loser: 'player2',
        cost: 30000,
        stationId: 'ps5-1',
        timestamp: Date.now() - 1800000,
      },
    ];
  });

  // New match form
  const [showAddRound, setShowAddRound] = useState(false);
  const [gameTitle, setGameTitle] = useState('EA FC 25');
  const [player1, setPlayer1] = useState('');
  const [player2, setPlayer2] = useState('');
  const [score1, setScore1] = useState(0);
  const [score2, setScore2] = useState(0);
  const [loser, setLoser] = useState<'player1' | 'player2'>('player1');
  const [cost, setCost] = useState<number>(30000);
  const [selectedStationId, setSelectedStationId] = useState<string>(stations[0]?.id || 'ps5-1');

  const saveRounds = (newRounds: MatchRound[]) => {
    setRounds(newRounds);
    try {
      localStorage.setItem('gamenet_tournaments_v3', JSON.stringify(newRounds));
    } catch {}
  };

  const handleAddRound = (e: React.FormEvent) => {
    e.preventDefault();
    if (!player1.trim() || !player2.trim()) return;

    const newRound: MatchRound = {
      id: `mr-${Date.now()}`,
      gameTitle,
      player1: player1.trim(),
      player2: player2.trim(),
      score1,
      score2,
      loser: score1 > score2 ? 'player2' : score2 > score1 ? 'player1' : loser,
      cost,
      stationId: selectedStationId,
      timestamp: Date.now(),
    };

    saveRounds([newRound, ...rounds]);
    setShowAddRound(false);
    setScore1(0);
    setScore2(0);
  };

  const handleDeleteRound = (id: string) => {
    saveRounds(rounds.filter((r) => r.id !== id));
  };

  // Calculate totals by player
  const playerStats: { [name: string]: { wins: number; losses: number; owes: number } } = {};

  rounds.forEach((r) => {
    if (!playerStats[r.player1]) playerStats[r.player1] = { wins: 0, losses: 0, owes: 0 };
    if (!playerStats[r.player2]) playerStats[r.player2] = { wins: 0, losses: 0, owes: 0 };

    if (r.loser === 'player1') {
      playerStats[r.player1].losses += 1;
      playerStats[r.player1].owes += r.cost;
      playerStats[r.player2].wins += 1;
    } else {
      playerStats[r.player2].losses += 1;
      playerStats[r.player2].owes += r.cost;
      playerStats[r.player1].wins += 1;
    }
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 shadow-sm dark:shadow-none">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/15 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isFa ? 'مسابقات دوستانه و باخت‌حساب راند به راند' : 'Tournaments & Match Loser Manager'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isFa ? 'ثبت نتایج بازی‌های تن به تن (FIFA/PES/بیلیارد) و تخصیص کرایه به بازنده' : 'Track round results and allocate costs to losers'}
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowAddRound(true)}
          className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white flex items-center gap-1.5 transition-colors self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{isFa ? 'ثبت راند بازی جدید' : 'Record New Match Round'}</span>
        </button>
      </div>

      {/* Leaderboard & Standings */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Object.entries(playerStats).map(([playerName, stats]) => (
          <div
            key={playerName}
            className="p-4 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 flex items-center justify-between shadow-sm dark:shadow-none"
          >
            <div>
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{playerName}</h4>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {isFa
                  ? `${toPersianDigits(stats.wins)} برد | ${toPersianDigits(stats.losses)} باخت`
                  : `${stats.wins} Wins | ${stats.losses} Losses`}
              </div>
            </div>

            <div className="text-end">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">{isFa ? 'سهم باخت کل:' : 'Owes Total:'}</span>
              <span className="text-sm font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                {formatCurrency(stats.owes, lang)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Rounds Feed */}
      <div className="p-5 rounded-2xl bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800/80 space-y-3 shadow-sm dark:shadow-none">
        <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
          <Swords className="w-4 h-4 text-purple-600 dark:text-purple-400" />
          <span>{isFa ? 'تاریخچه راندهای مسابقه ثبت شده' : 'Match Rounds Log'}</span>
        </h3>

        {rounds.length === 0 ? (
          <div className="py-12 text-center text-slate-500 text-xs">
            {isFa ? 'هنوز راندی ثبت نشده است.' : 'No rounds recorded yet.'}
          </div>
        ) : (
          <div className="space-y-2">
            {rounds.map((round) => {
              const loserName = round.loser === 'player1' ? round.player1 : round.player2;
              return (
                <div
                  key={round.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="px-2 py-0.5 rounded bg-purple-100 dark:bg-slate-800 text-[10px] font-mono text-purple-700 dark:text-purple-300">
                      {round.gameTitle}
                    </span>
                    <div className="font-medium text-slate-900 dark:text-white flex items-center gap-2 tabular-nums">
                      <span className={round.loser === 'player1' ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400 font-bold'}>
                        {round.player1} ({toPersianDigits(round.score1)})
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 font-mono">VS</span>
                      <span className={round.loser === 'player2' ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400 font-bold'}>
                        {round.player2} ({toPersianDigits(round.score2)})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="text-end">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                        {isFa ? `بازنده حساب: ${loserName}` : `Payer: ${loserName}`}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                        {formatCurrency(round.cost, lang)}
                      </span>
                    </div>

                    <button
                      onClick={() => handleDeleteRound(round.id)}
                      className="text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Add Round */}
      {showAddRound && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 dark:bg-black/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-[var(--app-surface)] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                {isFa ? 'ثبت نتیجه راند مسابقه' : 'Record Match Result'}
              </h3>
              <button onClick={() => setShowAddRound(false)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white">✕</button>
            </div>

            <form onSubmit={handleAddRound} className="space-y-3">
              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'عنوان بازی:' : 'Game Title:'}</label>
                <select
                  value={gameTitle}
                  onChange={(e) => setGameTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                >
                  <option value="EA FC 25">EA FC 25 (FIFA)</option>
                  <option value="eFootball (PES)">eFootball (PES)</option>
                  <option value="Mortal Kombat 1">Mortal Kombat 1</option>
                  <option value="Tekken 8">Tekken 8</option>
                  <option value="8-Ball Billiards">8-Ball Billiards</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'نام بازیکن ۱:' : 'Player 1:'}</label>
                  <input
                    type="text"
                    required
                    value={player1}
                    onChange={(e) => setPlayer1(e.target.value)}
                    placeholder={isFa ? 'مثال: رضا' : 'Player 1'}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                  />
                  <input
                    type="number"
                    min="0"
                    value={score1}
                    onChange={(e) => setScore1(Number(e.target.value) || 0)}
                    placeholder="گل / امتیاز"
                    className="w-full mt-1 px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white text-center focus:outline-none focus:border-purple-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'نام بازیکن ۲:' : 'Player 2:'}</label>
                  <input
                    type="text"
                    required
                    value={player2}
                    onChange={(e) => setPlayer2(e.target.value)}
                    placeholder={isFa ? 'مثال: سجاد' : 'Player 2'}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                  />
                  <input
                    type="number"
                    min="0"
                    value={score2}
                    onChange={(e) => setScore2(Number(e.target.value) || 0)}
                    placeholder="گل / امتیاز"
                    className="w-full mt-1 px-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white text-center focus:outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-600 dark:text-slate-400 block mb-1">{isFa ? 'مبلغ سهم باخت این بازی:' : 'Round Fee:'}</label>
                <input
                  type="number"
                  value={cost}
                  onChange={(e) => setCost(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-purple-500"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl font-bold text-xs bg-purple-600 hover:bg-purple-500 text-white transition-colors"
                >
                  {isFa ? 'ثبت و محاسبه باخت' : 'Confirm Round'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
