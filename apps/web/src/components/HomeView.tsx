import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  Copy,
  Dices,
  History,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ActiveTableItem, GameMeta, GuestProfile } from '@meepletable/engine';
import { api } from '../lib/api';
import { isSoundEnabled, playCardSnap, setSoundEnabled } from '../lib/sound';
import { GameCoverBanner, GameEmblem } from './GameIcons';
import { RichRulesBody } from './TurnCoach';

interface HomeViewProps {
  profile: GuestProfile;
  token: string;
  games: GameMeta[];
  tables: ActiveTableItem[];
  notice?: string | null;
  onDismissNotice?: () => void;
  onOpenRoom: (code: string) => void;
  onOpenActivity?: () => void;
  onRefreshTables: () => void;
  onSignOut: () => void;
}

type ShelfFilter = 'all' | 'two_player' | 'engine' | 'cards' | 'party' | 'quick';

export function HomeView({
  profile,
  token,
  games,
  tables,
  notice = null,
  onDismissNotice,
  onOpenRoom,
  onOpenActivity,
  onRefreshTables,
  onSignOut,
}: HomeViewProps) {
  const [joinCode, setJoinCode] = useState('');
  const [creatingGameId, setCreatingGameId] = useState<string | null>(null);
  const [soloGameId, setSoloGameId] = useState<string | null>(null);
  const [rulesGame, setRulesGame] = useState<GameMeta | null>(null);
  const [showPin, setShowPin] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [filter, setFilter] = useState<ShelfFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmCloseCode, setConfirmCloseCode] = useState<string | null>(null);
  const [closingCode, setClosingCode] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRulesGame(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) playCardSnap();
  };

  const handleCopyPin = async () => {
    try {
      await navigator.clipboard.writeText(profile.recoveryCode);
      setCopiedPin(true);
      setTimeout(() => setCopiedPin(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCreate = async (gameId: string) => {
    setCreatingGameId(gameId);
    setError(null);
    try {
      const { room } = await api.createRoom(token, { gameId, mode: 'live' });
      onRefreshTables();
      onOpenRoom(room.code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create room');
    } finally {
      setCreatingGameId(null);
    }
  };

  const handleQuickSolo = async (g: GameMeta) => {
    setSoloGameId(g.id);
    setError(null);
    try {
      const { room } = await api.createRoom(token, { gameId: g.id, mode: 'live' });
      const neededBots = Math.max(1, g.minPlayers - 1);
      for (let i = 0; i < neededBots; i++) {
        await api.addBot(token, room.code);
      }
      await api.startGame(token, room.code);
      onRefreshTables();
      onOpenRoom(room.code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start solo table');
    } finally {
      setSoloGameId(null);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    setError(null);
    try {
      await api.joinRoom(token, clean);
      onOpenRoom(clean);
    } catch {
      try {
        await api.getRoom(clean, token);
        onOpenRoom(clean);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Table not found');
      }
    }
  };

  const filteredGames = games.filter((g) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      if (
        !g.name.toLowerCase().includes(q) &&
        !g.tagline.toLowerCase().includes(q) &&
        !g.categories.some((c) => c.toLowerCase().includes(q))
      ) {
        return false;
      }
    }
    switch (filter) {
      case 'two_player':
        return g.minPlayers <= 2;
      case 'engine':
        return g.categories.some((c) =>
          c.includes('Engine') || c.includes('Tableau') || c.includes('Drafting'),
        );
      case 'cards':
        return g.categories.some((c) =>
          c.includes('Trick') || c.includes('Shedding') || c.includes('Betting'),
        );
      case 'party':
        return g.categories.some((c) =>
          c.includes('Party') || c.includes('Deduction') || c.includes('Storytelling'),
        );
      case 'quick':
        return g.estimatedMinutes <= 30;
      default:
        return true;
    }
  });

  const yourTurnTables = tables.filter((t) => t.isYourTurn);

  return (
    <div className="min-h-screen table-club-lounge text-zinc-100 pb-safe">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 backdrop-blur-xl bg-[#0f1013]/88 border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-xl bg-white/[0.06] border border-white/[0.12] flex items-center justify-center text-[#d4b982]">
              <Dices className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="font-display font-bold text-base sm:text-lg leading-tight tracking-tight text-zinc-100 truncate">
                MeepleTable
              </div>
              <div className="text-[10px] sm:text-[11px] text-zinc-400 truncate">Private Friend Arena</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenActivity && (
              <button
                type="button"
                onClick={onOpenActivity}
                title="Who played & recent games"
                aria-label="Club Activity"
                className="h-8 sm:h-9 px-2 sm:px-3 shrink-0 rounded-full bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.09] text-zinc-300 hover:text-zinc-100 flex items-center justify-center gap-1.5 text-xs font-medium transition cursor-pointer"
              >
                <History className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Activity</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleSound}
              title={soundOn ? 'Sound On' : 'Muted'}
              aria-label="Toggle sound"
              className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-full bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.09] text-zinc-300 hover:text-zinc-100 flex items-center justify-center transition cursor-pointer"
            >
              {soundOn ? <Volume2 className="w-4 h-4 text-zinc-200" /> : <VolumeX className="w-4 h-4 text-zinc-500" />}
            </button>

            <button
              type="button"
              onClick={() => setShowPin((s) => !s)}
              title="View recovery PIN"
              className="flex items-center gap-1.5 sm:gap-2 rounded-full bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.09] px-2.5 sm:px-3 py-1.5 text-xs sm:text-sm transition cursor-pointer"
            >
              <span>{profile.avatar}</span>
              <span className="font-medium text-zinc-100 max-w-[68px] sm:max-w-[140px] truncate">
                {profile.name}
              </span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              title="Switch player"
              aria-label="Switch player"
              className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 rounded-full bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.09] text-zinc-400 hover:text-zinc-100 flex items-center justify-center transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showPin && (
          <div className="max-w-7xl mx-auto px-4 pb-3">
            <div className="rounded-2xl bg-[#16181d] border border-white/[0.10] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-lg">
              <span className="text-zinc-300 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#d4b982] shrink-0" />
                Recovery PIN (restore this profile on another device):
              </span>
              <div className="flex items-center gap-2">
                <code className="font-mono font-bold text-zinc-100 tracking-widest text-sm bg-black/40 px-2.5 py-0.5 rounded-lg border border-white/[0.12]">
                  {profile.recoveryCode}
                </code>
                <button
                  type="button"
                  onClick={handleCopyPin}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-zinc-100 font-medium flex items-center gap-1 cursor-pointer"
                >
                  {copiedPin ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copiedPin ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="max-w-7xl mx-auto px-4 py-5 space-y-6">
        {notice && (
          <div className="rounded-2xl bg-amber-500/12 border border-amber-400/35 px-4 py-2.5 text-sm text-amber-100 flex items-center justify-between gap-3">
            <span>{notice}</span>
            {onDismissNotice && (
              <button
                type="button"
                onClick={onDismissNotice}
                aria-label="Dismiss notice"
                className="p-1 rounded-lg hover:bg-white/[0.08] text-amber-200 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
        {error && (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {/* Editorial Welcome Strip */}
        <section className="rounded-3xl bg-[#141519]/88 border border-white/[0.08] p-5 sm:p-6 shadow-xl backdrop-blur-md">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
                8 Tabletop Classics · Live Multiplayer &amp; Bots
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-100 tracking-tight">
                Ready for game night, {profile.name}?
              </h1>
              <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
                Pick a box below to open a private table, launch a quick match against bots, or
                enter a 6-letter code from a friend.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              {yourTurnTables.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenRoom(yourTurnTables[0]!.code)}
                  className="h-11 px-4 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
                >
                  Jump to Your Turn ({yourTurnTables.length}) <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <form onSubmit={handleJoin} className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="6-letter code"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="w-36 sm:w-44 h-11 rounded-xl bg-[#0b0c0f] border border-white/[0.10] px-3.5 font-mono uppercase tracking-widest text-sm text-zinc-100 placeholder:font-sans placeholder:tracking-normal placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
                />
                <button
                  type="submit"
                  className="h-11 px-4 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-sm flex items-center gap-1.5 transition shrink-0 cursor-pointer"
                >
                  Join <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Active Tables */}
        {tables.length > 0 && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                Your Active Tables ({tables.length})
              </h2>
              <button
                type="button"
                onClick={onRefreshTables}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {tables.map((t) => {
                const canCloseDirect =
                  t.hostId === profile.id || t.status === 'finished' || t.playerCount <= 1;
                const isLobbyLeave = !canCloseDirect && t.status === 'lobby';
                const canDismiss = canCloseDirect || isLobbyLeave;
                const isConfirming = confirmCloseCode === t.code;
                const handleDismissTable = async (e: React.MouseEvent) => {
                  e.stopPropagation();
                  if (!isConfirming) {
                    setConfirmCloseCode(t.code);
                    return;
                  }
                  setClosingCode(t.code);
                  setError(null);
                  try {
                    if (canCloseDirect) {
                      await api.closeRoom(token, t.code);
                    } else {
                      await api.removePlayer(token, t.code, profile.id);
                    }
                    setConfirmCloseCode(null);
                    onRefreshTables();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to close table');
                  } finally {
                    setClosingCode(null);
                  }
                };
                return (
                <div
                  key={t.code}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenRoom(t.code)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenRoom(t.code);
                    }
                  }}
                  className={`min-w-[250px] text-left rounded-2xl overflow-hidden border card-elevated shrink-0 bg-[#16181d]/92 cursor-pointer ${
                    t.isYourTurn
                      ? 'border-[#d4b982]/60'
                      : 'border-white/[0.08] hover:border-white/[0.18]'
                  }`}
                >
                  <div className="relative h-12">
                    <GameCoverBanner gameId={t.gameId} hideFan className="w-full h-12 block" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#16181d] via-[#16181d]/45 to-transparent" />
                    <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-zinc-200 bg-black/60 border border-white/[0.12] px-2 py-0.5 rounded-md">
                        {t.code}
                      </span>
                      <div className="flex items-center gap-1">
                        {t.isYourTurn ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#f2ede2] text-[#121316] shadow">
                            Your Turn
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-black/55 text-zinc-300 capitalize">
                            {t.status}
                          </span>
                        )}
                        {canDismiss && (
                          <button
                            type="button"
                            disabled={closingCode === t.code}
                            onClick={(e) => void handleDismissTable(e)}
                            title={canCloseDirect ? 'Close table' : 'Leave lobby'}
                            aria-label={
                              isConfirming
                                ? `Confirm ${canCloseDirect ? 'close' : 'leave'} ${t.code}`
                                : `${canCloseDirect ? 'Close' : 'Leave'} table ${t.code}`
                            }
                            className={`h-5 rounded-full text-[10px] font-semibold flex items-center justify-center transition cursor-pointer border ${
                              isConfirming
                                ? 'px-2 bg-rose-500/85 border-rose-300 text-white'
                                : 'w-5 bg-black/60 hover:bg-rose-500/75 border-white/[0.15] text-zinc-200'
                            }`}
                          >
                            {isConfirming ? (canCloseDirect ? 'Close?' : 'Leave?') : <X className="w-3 h-3" />}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <GameEmblem gameId={t.gameId} className="w-8 h-8 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-zinc-100 truncate">{t.gameName}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                          <Users className="w-3 h-3" /> {t.playerCount}/{t.maxPlayers} seated
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-zinc-500 shrink-0" />
                  </div>
                </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Game Shelf Filter & Search */}
        <section className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(
                [
                  { id: 'all', label: `All Games (${games.length})` },
                  { id: 'two_player', label: '2p Ready' },
                  { id: 'engine', label: 'Engine & Tableau' },
                  { id: 'cards', label: 'Trick & Shedding' },
                  { id: 'party', label: 'Party & Bluff' },
                  { id: 'quick', label: 'Quick ≤30m' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`h-8 px-3.5 rounded-full text-xs font-medium shrink-0 border transition cursor-pointer ${
                    filter === f.id
                      ? 'bg-[#f2ede2] text-[#121316] border-[#f2ede2]'
                      : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-zinc-100 hover:border-white/[0.16]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72 shrink-0">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search games or mechanics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#111216] border border-white/[0.09] pl-10 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-white/25"
              />
            </div>
          </div>

          {/* 8 Game Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredGames.map((g) => {
              const isBusy = creatingGameId === g.id || soloGameId === g.id;
              return (
                <div
                  key={g.id}
                  className="rounded-2xl bg-[#16181d]/95 backdrop-blur-sm border border-white/[0.08] hover:border-white/[0.16] overflow-hidden flex flex-col justify-between card-elevated"
                >
                  <div>
                    <div className="relative h-[138px]">
                      <GameCoverBanner gameId={g.id} className="w-full h-[138px] block" />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#16181d] via-[#16181d]/30 to-transparent" />

                      <button
                        type="button"
                        onClick={() => setRulesGame(g)}
                        className="absolute top-2.5 left-3 h-7 px-2.5 rounded-full bg-black/55 backdrop-blur-sm border border-white/[0.15] hover:bg-black/75 text-[11px] font-medium text-zinc-100 flex items-center gap-1 transition cursor-pointer"
                        title={`View ${g.name} rules`}
                      >
                        <BookOpen className="w-3 h-3 text-zinc-300" /> Rules
                      </button>

                      <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end gap-2.5">
                        <GameEmblem
                          gameId={g.id}
                          className="w-10 h-10 shrink-0 shadow-lg ring-1 ring-white/10 rounded-xl"
                        />
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-base text-zinc-50 leading-tight truncate drop-shadow">
                            {g.name}
                          </h3>
                          <div className="flex items-center gap-1.5 text-[11px] text-zinc-300 font-medium">
                            <span>
                              {g.minPlayers}–{g.maxPlayers}p
                            </span>
                            <span className="text-zinc-500">·</span>
                            <span>~{g.estimatedMinutes}m</span>
                            <span className="text-zinc-500">·</span>
                            <span>{g.complexity}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 pt-3 pb-2 space-y-2.5">
                      <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">
                        {g.tagline}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {g.categories.map((cat) => (
                          <span
                            key={cat}
                            className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] text-zinc-400"
                          >
                            {cat}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleCreate(g.id)}
                      className="flex-1 h-9 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs flex items-center justify-center gap-1.5 transition disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {creatingGameId === g.id ? 'Creating…' : 'Create Table'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickSolo(g)}
                      title={`Instant match vs ${Math.max(1, g.minPlayers - 1)} bot(s)`}
                      className="h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.09] text-zinc-200 font-medium text-xs flex items-center justify-center gap-1 transition disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5 text-zinc-400" />
                      {soloGameId === g.id ? 'Starting…' : 'Solo Bots'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Shelf Rules Preview Modal */}
      {rulesGame && (
        <div
          onClick={() => setRulesGame(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-[#141519] border border-white/[0.12] p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <GameEmblem gameId={rulesGame.id} className="w-9 h-9" />
                <div>
                  <h3 className="font-display font-bold text-base text-zinc-100">
                    {rulesGame.name}
                  </h3>
                  <div className="text-[11px] text-zinc-400">
                    {rulesGame.minPlayers}–{rulesGame.maxPlayers} players · ~
                    {rulesGame.estimatedMinutes} min
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRulesGame(null)}
                className="p-2 rounded-xl bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <RichRulesBody gameId={rulesGame.id} fallbackSummary={rulesGame.rulesSummary} />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const g = rulesGame;
                  setRulesGame(null);
                  void handleCreate(g.id);
                }}
                className="flex-1 h-11 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-sm cursor-pointer"
              >
                Create {rulesGame.name} Table
              </button>
              <button
                type="button"
                onClick={() => {
                  const g = rulesGame;
                  setRulesGame(null);
                  void handleQuickSolo(g);
                }}
                className="h-11 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.09] text-zinc-200 font-medium text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Bot className="w-4 h-4 text-zinc-400" /> Solo Bots
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
