import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  History,
  Radio,
  RefreshCw,
  Search,
  Trophy,
  Users,
} from 'lucide-react';
import { api, type ActivitySnapshot } from '../lib/api';

interface ActivityViewProps {
  adminKey: string;
  onGoHome: () => void;
  onOpenMatch: (matchId: string) => void;
}

function formatRelative(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function ActivityView({ adminKey, onGoHome, onOpenMatch }: ActivityViewProps) {
  const [data, setData] = useState<ActivitySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'players' | 'matches'>('players');
  const [query, setQuery] = useState('');

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const snap = await api.getActivity(adminKey);
      setData(snap);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load activity.';
      if (/not found|404|unauthorized|401|403/i.test(msg)) {
        onGoHome();
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [adminKey, onGoHome]);

  useEffect(() => {
    void load(false);
  }, [load]);

  const q = query.trim().toLowerCase();
  const filteredPlayers = (data?.recentPlayers ?? []).filter((p) => {
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.gamesPlayed.some((g) => g.toLowerCase().includes(q))
    );
  });

  const filteredMatches = (data?.recentMatches ?? []).filter((m) => {
    if (!q) return true;
    return (
      m.gameName.toLowerCase().includes(q) ||
      m.winnerName.toLowerCase().includes(q) ||
      m.players.some((p) => p.name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="min-h-screen table-club-lounge text-zinc-100 pb-safe">
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-[#0f1013]/88 border-b border-white/[0.08]">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onGoHome}
              aria-label="Back to Game Shelf"
              className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-full bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.09] text-zinc-200 flex items-center justify-center transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-base sm:text-lg leading-tight text-zinc-100 truncate">
                Club Activity
              </h1>
              <p className="text-[10px] sm:text-[11px] text-zinc-400 truncate">
                Players, live tables &amp; completed games
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={refreshing}
            onClick={() => void load(true)}
            className="h-8 sm:h-9 px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-4 py-5 space-y-5">
        {loading && (
          <div className="rounded-2xl bg-[#141519]/90 border border-white/[0.08] py-12 text-center text-sm text-zinc-400">
            Loading club activity…
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 text-sm text-rose-200 text-center">
            {error}
          </div>
        )}

        {!loading && data && (
          <>
            {/* KPI Strip */}
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-2xl bg-[#141519]/92 border border-white/[0.08] p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Radio className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">Online</span>
                </div>
                <div className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-zinc-100 tabular-nums">
                  {data.online.connectedSockets}
                </div>
                <div className="text-[10px] sm:text-[11px] text-zinc-500 truncate">
                  {data.online.activeRooms} live {data.online.activeRooms === 1 ? 'room' : 'rooms'}
                </div>
              </div>

              <div className="rounded-2xl bg-[#141519]/92 border border-white/[0.08] p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Users className="w-3.5 h-3.5 text-[#d4b982] shrink-0" />
                  <span className="truncate">Players</span>
                </div>
                <div className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-zinc-100 tabular-nums">
                  {data.totalPlayers}
                </div>
                <div className="text-[10px] sm:text-[11px] text-zinc-500 truncate">
                  Total seen
                </div>
              </div>

              <div className="rounded-2xl bg-[#141519]/92 border border-white/[0.08] p-3 sm:p-4">
                <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Trophy className="w-3.5 h-3.5 text-[#d4b982] shrink-0" />
                  <span className="truncate">Finished</span>
                </div>
                <div className="mt-1.5 font-display text-xl sm:text-2xl font-bold text-zinc-100 tabular-nums">
                  {data.totalArchivedMatches}
                </div>
                <div className="text-[10px] sm:text-[11px] text-zinc-500 truncate">
                  Archived games
                </div>
              </div>
            </div>

            {/* Active Live Tables Strip */}
            {data.activeTables.length > 0 && (
              <section className="rounded-2xl bg-[#141519]/92 border border-emerald-500/25 p-3.5 sm:p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Live Tables Right Now ({data.activeTables.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {data.activeTables.map((t, idx) => (
                    <div
                      key={`${t.gameId}-${t.updatedAt}-${idx}`}
                      className="rounded-xl bg-black/30 border border-white/[0.08] px-3 py-2.5 space-y-1.5 min-w-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-zinc-100 truncate">
                          {t.gameName}
                        </span>
                        <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.10] text-zinc-300 shrink-0">
                          {t.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-300">
                        {t.humanPlayers.map((hp, i) => (
                          <span
                            key={`${hp.name}-${i}`}
                            className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] border border-white/[0.09] px-2 py-0.5"
                          >
                            <span>{hp.avatar}</span>
                            <span className="truncate max-w-[140px]">{hp.name}</span>
                          </span>
                        ))}
                        {t.botCount > 0 && (
                          <span className="text-zinc-500 px-1">
                            +{t.botCount} {t.botCount === 1 ? 'bot' : 'bots'}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Tabs + Filter */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/35 border border-white/[0.08] w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setTab('players')}
                  className={`h-9 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    tab === 'players'
                      ? 'bg-[#f2ede2] text-[#121316]'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Who Played ({data.recentPlayers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('matches')}
                  className={`h-9 px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    tab === 'matches'
                      ? 'bg-[#f2ede2] text-[#121316]'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  Recent Matches ({data.recentMatches.length})
                </button>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tab === 'players' ? 'Filter players or games…' : 'Filter games or winners…'}
                  className="w-full min-w-0 h-10 rounded-xl bg-[#0b0c0f] border border-white/[0.10] pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
                />
              </div>
            </div>

            {/* Players List */}
            {tab === 'players' && (
              <div className="space-y-2">
                {filteredPlayers.length === 0 ? (
                  <div className="rounded-2xl bg-[#141519]/90 border border-white/[0.08] py-10 text-center text-sm text-zinc-400">
                    No matching players yet.
                  </div>
                ) : (
                  filteredPlayers.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl bg-[#141519]/92 border border-white/[0.08] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-1 h-9 rounded-full shrink-0 opacity-85"
                          style={{ backgroundColor: p.color }}
                        />
                        <span className="text-xl shrink-0">{p.avatar}</span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-semibold text-zinc-100 truncate">
                              {p.name}
                            </span>
                            {p.activeTables > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10px] font-semibold shrink-0">
                                At table
                              </span>
                            )}
                            {p.wins > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#d4b982]/15 border border-[#d4b982]/35 text-[#e6d2a2] text-[10px] font-semibold shrink-0 inline-flex items-center gap-0.5">
                                <Crown className="w-2.5 h-2.5" /> {p.wins}W
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>Last seen {formatRelative(p.lastActivityAt)}</span>
                            <span className="text-zinc-600">·</span>
                            <span>{new Date(p.lastActivityAt).toLocaleString()}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 sm:justify-end pl-11 sm:pl-0 shrink-0">
                        {p.matchesCompleted > 0 ? (
                          <span className="px-2 py-0.5 rounded-lg bg-white/[0.06] border border-white/[0.09] text-[11px] text-zinc-200 font-medium tabular-nums">
                            {p.matchesCompleted} {p.matchesCompleted === 1 ? 'game' : 'games'}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-lg bg-white/[0.03] border border-white/[0.07] text-[11px] text-zinc-500">
                            Signed in
                          </span>
                        )}
                        {p.gamesPlayed.map((g) => (
                          <span
                            key={g}
                            className="px-2 py-0.5 rounded-lg bg-black/35 border border-white/[0.08] text-[10.5px] text-zinc-300"
                          >
                            {g}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Recent Matches List */}
            {tab === 'matches' && (
              <div className="space-y-2.5">
                {filteredMatches.length === 0 ? (
                  <div className="rounded-2xl bg-[#141519]/90 border border-white/[0.08] py-10 text-center text-sm text-zinc-400">
                    No completed archived matches found.
                  </div>
                ) : (
                  filteredMatches.map((m) => {
                    const pById = new Map(m.players.map((p) => [p.id, p]));
                    return (
                      <div
                        key={m.matchId}
                        className="rounded-2xl bg-[#141519]/92 border border-white/[0.08] p-3.5 sm:p-4 space-y-2.5 min-w-0"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-display text-base font-bold text-zinc-100">
                                {m.gameName}
                              </span>
                              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#d4b982]/15 border border-[#d4b982]/35 text-[#e6d2a2] inline-flex items-center gap-1">
                                <Crown className="w-3 h-3" /> {m.winnerName}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400 mt-0.5">
                              {new Date(m.finishedAt).toLocaleString()} · {formatRelative(m.finishedAt)}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenMatch(m.matchId)}
                            className="h-8 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-xs font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            Scoreboard <ArrowRight className="w-3 h-3" />
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {m.scores.map((s) => {
                            const seat = pById.get(s.playerId);
                            return (
                              <span
                                key={s.playerId}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] ${
                                  s.rank === 1
                                    ? 'bg-[#d4b982]/10 border-[#d4b982]/35 text-zinc-100'
                                    : 'bg-black/30 border-white/[0.08] text-zinc-300'
                                }`}
                              >
                                <span className="font-mono text-[10px] text-zinc-500">
                                  #{s.rank}
                                </span>
                                <span>{seat?.avatar ?? '🎲'}</span>
                                <span className="font-medium truncate max-w-[140px]">
                                  {seat?.name ?? s.playerId}
                                </span>
                                {seat?.isBot && (
                                  <span className="text-[9.5px] uppercase text-zinc-500">bot</span>
                                )}
                                <span className="font-mono font-semibold text-[#e6d2a2] tabular-nums">
                                  {s.score}
                                </span>
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
