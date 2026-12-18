import React from 'react';
import { Award, Crown, Medal, RotateCcw, Trophy } from 'lucide-react';
import type { GameScore, PlayerSeat } from '@meepletable/engine';

interface GameOverSheetProps {
  scores: GameScore[];
  players: PlayerSeat[];
  isHost: boolean;
  onRematch: () => void;
  onBackHome: () => void;
}

export function GameOverSheet({
  scores,
  players,
  isHost,
  onRematch,
  onBackHome,
}: GameOverSheetProps) {
  const winnerScore = scores.find((s) => s.rank === 1) ?? scores[0];
  const winnerSeat = winnerScore ? players.find((p) => p.id === winnerScore.playerId) : null;

  return (
    <div className="rounded-3xl bg-gradient-to-b from-[#2a1a0a]/95 via-[#160e09]/95 to-[#120b07]/95 border border-amber-400/45 p-5 sm:p-6 shadow-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/15 pb-3.5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400/30 to-amber-600/20 border border-amber-300/50 flex items-center justify-center text-amber-300 shadow">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-black text-lg sm:text-xl text-amber-50">
              Game Complete!
            </h2>
            {winnerSeat && winnerScore ? (
              <p className="text-xs text-amber-200/80">
                Champion: <strong className="text-amber-300">{winnerSeat.avatar} {winnerSeat.name}</strong> ({winnerScore.score} pts)
              </p>
            ) : (
              <p className="text-xs text-amber-200/75">Final Standings &amp; Breakdown</p>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {scores.map((s) => {
          const seat = players.find((p) => p.id === s.playerId);
          const isFirst = s.rank === 1;
          const rankIcon =
            s.rank === 1 ? (
              <Crown className="w-4 h-4 text-amber-300" />
            ) : s.rank === 2 ? (
              <Medal className="w-4 h-4 text-slate-300" />
            ) : s.rank === 3 ? (
              <Award className="w-4 h-4 text-amber-600" />
            ) : (
              <span className="font-mono font-bold text-xs text-amber-200/60">#{s.rank}</span>
            );

          return (
            <div
              key={s.playerId}
              className={`rounded-2xl p-3 border transition ${
                isFirst
                  ? 'bg-amber-400/12 border-amber-300/60 shadow-[0_0_20px_rgba(251,191,36,0.18)]'
                  : 'bg-black/35 border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 flex items-center justify-center shrink-0">{rankIcon}</span>
                  <span className="text-lg shrink-0">{seat?.avatar ?? '🎲'}</span>
                  <span className="font-bold text-sm text-amber-50 truncate">
                    {seat?.name ?? s.playerId}
                  </span>
                </div>
                <span className="font-mono font-black text-base text-amber-300 tabular-nums shrink-0">
                  {s.score} pts
                </span>
              </div>
              {s.breakdown && (
                <div className="mt-2 flex flex-wrap gap-1.5 pl-8">
                  {Object.entries(s.breakdown).map(([k, v]) => (
                    <span
                      key={k}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-black/40 border border-white/10 text-amber-100/80"
                    >
                      {k}: <strong className="text-amber-200">{v}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row gap-2 pt-1">
        {isHost && (
          <button
            type="button"
            onClick={onRematch}
            className="flex-1 h-11 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg transition"
          >
            <RotateCcw className="w-4 h-4" /> Rematch
          </button>
        )}
        <button
          type="button"
          onClick={onBackHome}
          className="flex-1 h-11 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-amber-50 font-bold text-sm transition"
        >
          Back to Shelf
        </button>
      </div>
    </div>
  );
}
