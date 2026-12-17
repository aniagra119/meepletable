import React from 'react';
import { Award, Crown, Medal, RotateCcw, Trophy } from 'lucide-react';
import type { GameScore, PlayerSeat } from '@meepletable/engine';
import { PlayerBadge } from './ui/PlayerBadge';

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
    <div className="rounded-3xl bg-[#141519]/96 border border-white/[0.10] p-5 sm:p-6 shadow-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3.5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center text-[#d4b982]">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl text-zinc-100">
              Game Complete
            </h2>
            {winnerSeat && winnerScore ? (
              <p className="text-xs text-zinc-400">
                Champion: <strong className="text-[#d4b982]">{winnerSeat.avatar} {winnerSeat.name}</strong> ({winnerScore.score} pts)
              </p>
            ) : (
              <p className="text-xs text-zinc-400">Final Standings &amp; Breakdown</p>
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
              <Crown className="w-4 h-4 text-[#d4b982]" />
            ) : s.rank === 2 ? (
              <Medal className="w-4 h-4 text-zinc-300" />
            ) : s.rank === 3 ? (
              <Award className="w-4 h-4 text-[#b38f62]" />
            ) : (
              <span className="font-mono font-semibold text-xs text-zinc-500">#{s.rank}</span>
            );

          return (
            <div
              key={s.playerId}
              className={`rounded-2xl p-3 border transition ${
                isFirst
                  ? 'bg-[#1c1e24] border-[#d4b982]/45'
                  : 'bg-black/30 border-white/[0.07]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="w-6 flex items-center justify-center shrink-0">{rankIcon}</span>
                  <PlayerBadge
                    name={seat?.name ?? s.playerId}
                    avatar={seat?.avatar ?? '🎲'}
                    color={seat?.color}
                    isActive={isFirst}
                    size="sm"
                  />
                </div>
                <span className="font-mono font-bold text-base text-ink tabular-nums shrink-0">
                  {s.score} pts
                </span>
              </div>
              {s.breakdown && (
                <div className="mt-2 flex flex-wrap gap-1.5 pl-8">
                  {Object.entries(s.breakdown).map(([k, v]) => (
                    <span
                      key={k}
                      className="text-[11px] px-2 py-0.5 rounded-lg bg-black/35 border border-white/[0.08] text-zinc-400"
                    >
                      {k}: <strong className="text-zinc-200">{v}</strong>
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
            className="flex-1 h-11 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-sm flex items-center justify-center gap-2 shadow transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Rematch
          </button>
        )}
        <button
          type="button"
          onClick={onBackHome}
          className="flex-1 h-11 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.10] text-zinc-200 font-semibold text-sm transition cursor-pointer"
        >
          Back to Shelf
        </button>
      </div>
    </div>
  );
}
