import React, { useEffect, useState } from 'react';
import { ArrowLeft, Crown, Medal, Trophy } from 'lucide-react';
import type { ArchivedMatch } from '@meepletable/engine';
import { api } from '../lib/api';

interface MatchArchiveViewProps {
  matchId: string;
  onGoHome: () => void;
}

export function MatchArchiveView({ matchId, onGoHome }: MatchArchiveViewProps) {
  const [match, setMatch] = useState<ArchivedMatch | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    void api
      .getArchivedMatch(matchId)
      .then((res) => {
        if (!cancelled) setMatch(res.match);
      })
      .catch(() => {
        if (!cancelled) setError('Archived match not found.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  return (
    <div className="min-h-screen table-club-lounge text-zinc-100 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-3xl bg-[#141519]/95 border border-white/[0.10] p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#d4b982]">
            Permanent Match Record
          </div>
          <span className="font-mono text-[11px] text-zinc-400 bg-black/40 border border-white/[0.08] px-2.5 py-0.5 rounded-lg">
            {matchId}
          </span>
        </div>

        {loading && (
          <div className="py-10 text-center text-sm text-zinc-400">Loading match archive…</div>
        )}

        {!loading && error && (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 text-sm text-rose-200 text-center">
            {error}
          </div>
        )}

        {!loading && match && (
          <>
            <div className="text-center space-y-1.5">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.06] border border-[#d4b982]/40 flex items-center justify-center text-[#d4b982]">
                <Trophy className="w-6 h-6" />
              </div>
              <h1 className="font-display text-2xl font-bold text-zinc-100">{match.gameName}</h1>
              <p className="text-xs text-zinc-400">
                Winner: <strong className="text-zinc-100">{match.winnerName}</strong> ·{' '}
                {new Date(match.finishedAt).toLocaleString()}
              </p>
            </div>

            <div className="space-y-2">
              {match.scores.map((s) => {
                const seat = match.players.find((p) => p.id === s.playerId);
                const isFirst = s.rank === 1;
                return (
                  <div
                    key={s.playerId}
                    className={`rounded-2xl border p-3.5 ${
                      isFirst
                        ? 'bg-[#d4b982]/10 border-[#d4b982]/40'
                        : 'bg-black/30 border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs font-bold text-zinc-400 w-5 text-center shrink-0">
                          {isFirst ? <Medal className="w-4 h-4 text-[#d4b982] inline" /> : `#${s.rank}`}
                        </span>
                        <span className="text-lg shrink-0">{seat?.avatar ?? '🎲'}</span>
                        <span className="text-sm font-semibold text-zinc-100 truncate">
                          {seat?.name ?? s.playerId}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-base text-zinc-100 tabular-nums shrink-0">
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

            {match.sessionStandings.length > 0 && (
              <div className="rounded-2xl bg-black/25 border border-white/[0.08] p-3.5 space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#d4b982] flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5" /> Game Night Standings
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {match.sessionStandings.slice(0, 6).map((st, idx) => (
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
          </>
        )}

        <button
          type="button"
          onClick={onGoHome}
          className="w-full h-11 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Play on MeepleTable
        </button>
      </div>
    </div>
  );
}
