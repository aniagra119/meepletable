import React, { useState } from 'react';
import {
  Award,
  Check,
  Crown,
  Link2,
  Medal,
  RotateCcw,
  Share2,
  Shuffle,
  Trophy,
} from 'lucide-react';
import type { GameMeta, GameScore, PlayerSeat, SessionStanding } from '@meepletable/engine';
import { PlayerBadge } from './ui/PlayerBadge';

interface GameOverSheetProps {
  gameName: string;
  scores: GameScore[];
  players: PlayerSeat[];
  sessionStandings?: SessionStanding[];
  availableGames?: GameMeta[];
  currentGameId?: string;
  archiveMatchId?: string;
  isHost: boolean;
  onRematch: () => void;
  onSwitchGame?: (gameId: string) => void;
  onCloseTable?: () => void;
  onBackHome: () => void;
}

export function GameOverSheet({
  gameName,
  scores,
  players,
  sessionStandings = [],
  availableGames = [],
  currentGameId,
  archiveMatchId,
  isHost,
  onRematch,
  onSwitchGame,
  onCloseTable,
  onBackHome,
}: GameOverSheetProps) {
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [showSwitchMenu, setShowSwitchMenu] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const winnerScore = scores.find((s) => s.rank === 1) ?? scores[0];
  const winnerSeat = winnerScore ? players.find((p) => p.id === winnerScore.playerId) : null;
  const archiveUrl = archiveMatchId
    ? `${window.location.origin}/match/${archiveMatchId}`
    : null;

  const handleCopyLink = async () => {
    if (!archiveUrl) return;
    try {
      await navigator.clipboard.writeText(archiveUrl);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleShareResults = async () => {
    const medalFor = (rank: number) =>
      rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
    const lines = scores.map((s) => {
      const seat = players.find((p) => p.id === s.playerId);
      return `${medalFor(s.rank)} ${seat?.avatar ?? '🎲'} ${seat?.name ?? s.playerId} — ${s.score} pts`;
    });
    const text = [
      `🎲 ${gameName} on MeepleTable`,
      ...lines,
      archiveUrl ? `Scoreboard: ${archiveUrl}` : `Play live: ${window.location.origin}`,
    ].join('\n');

    if (navigator.share) {
      try {
        await navigator.share({ title: `${gameName} Results`, text });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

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
                Champion:{' '}
                <strong className="text-[#d4b982]">
                  {winnerSeat.avatar} {winnerSeat.name}
                </strong>{' '}
                ({winnerScore.score} pts)
              </p>
            ) : (
              <p className="text-xs text-zinc-400">Final Standings &amp; Breakdown</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {archiveUrl && (
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-zinc-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
            >
              {linkCopied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              {linkCopied ? 'Link Copied!' : 'Copy Match Link'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleShareResults()}
            className="h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-zinc-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            {copied ? 'Copied!' : 'Share Results'}
          </button>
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

      {sessionStandings.length > 0 && (
        <div className="rounded-2xl bg-black/25 border border-white/[0.08] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#d4b982]">
            <span className="flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5" /> Tonight&apos;s Crown Standings
            </span>
            <span className="font-mono text-zinc-500">
              {Math.max(...sessionStandings.map((s) => s.gamesPlayed))} match
              {Math.max(...sessionStandings.map((s) => s.gamesPlayed)) === 1 ? '' : 'es'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {sessionStandings.slice(0, 6).map((st, idx) => (
              <div
                key={st.playerId}
                className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] border border-white/[0.06] px-2.5 py-1.5 text-xs"
              >
                <span className="truncate text-zinc-200">
                  <span className="text-zinc-500 font-mono mr-1.5">#{idx + 1}</span>
                  {st.avatar} {st.name}
                </span>
                <span className="font-mono text-[11px] text-[#d4b982] shrink-0">
                  {st.wins}W · {st.totalScore}pt
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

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
        {isHost && onSwitchGame && availableGames.length > 1 && (
          <button
            type="button"
            onClick={() => setShowSwitchMenu((v) => !v)}
            className="flex-1 h-11 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Shuffle className="w-4 h-4" /> Play Another Game
          </button>
        )}
        <button
          type="button"
          onClick={onBackHome}
          className="flex-1 h-11 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.10] text-zinc-200 font-semibold text-sm transition cursor-pointer"
        >
          Back to Shelf
        </button>
        {onCloseTable && (
          <button
            type="button"
            onClick={() => {
              if (!confirmClose) {
                setConfirmClose(true);
                return;
              }
              onCloseTable();
            }}
            className={`h-11 px-4 rounded-xl border text-sm font-semibold transition cursor-pointer shrink-0 ${
              confirmClose
                ? 'bg-rose-500/25 border-rose-400/60 text-rose-100'
                : 'bg-rose-500/10 hover:bg-rose-500/20 border-rose-400/30 text-rose-200'
            }`}
          >
            {confirmClose ? 'Confirm Close?' : 'Close Table'}
          </button>
        )}
      </div>

      {isHost && onSwitchGame && showSwitchMenu && (
        <div className="rounded-2xl bg-black/35 border border-white/[0.09] p-3 space-y-2">
          <div className="text-[11px] font-medium text-zinc-400">
            Keep this crew &amp; tonight&apos;s standings — pick the next game:
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {availableGames
              .filter((g) => g.id !== currentGameId)
              .map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onSwitchGame(g.id)}
                  className="rounded-xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.10] px-2.5 py-2 text-left text-xs text-zinc-100 transition cursor-pointer"
                >
                  <div className="font-semibold truncate">{g.name}</div>
                  <div className="text-[10px] text-zinc-400">
                    {g.minPlayers}–{g.maxPlayers}p · {g.estimatedMinutes}m
                  </div>
                </button>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
