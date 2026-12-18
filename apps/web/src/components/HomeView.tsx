import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  Copy,
  Dices,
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
  onOpenRoom: (code: string) => void;
  onRefreshTables: () => void;
  onSignOut: () => void;
}

type ShelfFilter = 'all' | 'two_player' | 'engine' | 'cards' | 'party' | 'quick';

export function HomeView({
  profile,
  token,
  games,
  tables,
  onOpenRoom,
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
    <div className="min-h-screen table-club-lounge text-slate-100 pb-safe">
      {/* Top Brass Bar */}
      <header className="sticky top-0 z-20 backdrop-blur-md bg-[#120b07]/88 border-b border-amber-200/10">
        <div className="max-w-7xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400/25 to-amber-600/15 border border-amber-400/45 flex items-center justify-center text-amber-300 shadow">
              <Dices className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display font-black text-lg leading-tight tracking-tight text-amber-50">
                MeepleTable
              </div>
              <div className="text-[11px] text-amber-200/65">Private Friend Arena</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleSound}
              title={soundOn ? 'Sound On' : 'Muted'}
              aria-label="Toggle sound"
              className="w-9 h-9 rounded-full bg-black/35 border border-amber-200/15 text-amber-100/80 hover:text-white flex items-center justify-center transition"
            >
              {soundOn ? <Volume2 className="w-4 h-4 text-amber-300" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShowPin((s) => !s)}
              title="View recovery PIN"
              className="flex items-center gap-2 rounded-full bg-black/40 border border-amber-200/20 px-3 py-1.5 text-sm hover:border-amber-400/60 transition"
            >
              <span>{profile.avatar}</span>
              <span className="font-semibold text-amber-50 max-w-[92px] sm:max-w-[140px] truncate">
                {profile.name}
              </span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              title="Switch player"
              aria-label="Switch player"
              className="w-9 h-9 rounded-full bg-black/35 border border-amber-200/15 text-amber-100/75 hover:text-white flex items-center justify-center transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showPin && (
          <div className="max-w-7xl mx-auto px-4 pb-3">
            <div className="rounded-2xl bg-[#1a100a]/95 border border-amber-400/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-lg">
              <span className="text-amber-100/85 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                Recovery PIN (restore this profile on another device):
              </span>
              <div className="flex items-center gap-2">
                <code className="font-mono font-black text-amber-300 tracking-widest text-sm bg-black/40 px-2.5 py-0.5 rounded-lg border border-amber-300/25">
                  {profile.recoveryCode}
                </code>
                <button
                  type="button"
                  onClick={handleCopyPin}
                  className="px-2.5 py-1 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-amber-200 font-bold flex items-center gap-1"
                >
                  {copiedPin ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedPin ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="max-w-7xl mx-auto px-4 py-5 space-y-6">
        {error && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {/* Hero Lounge Strip */}
        <section className="rounded-3xl bg-gradient-to-br from-[#1b110b]/92 via-[#150d08]/92 to-[#2a1809]/85 border border-amber-200/15 p-4 sm:p-6 shadow-2xl backdrop-blur-md">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-300/30 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
                8 Tabletop Classics • Live Multiplayer &amp; Bots
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-black text-amber-50 tracking-tight">
                Ready for game night, {profile.name}?
              </h1>
              <p className="text-xs sm:text-sm text-amber-100/75 max-w-2xl">
                Pick a box below to open a private table, launch a quick match against bots, or
                enter a 6-letter code from a friend.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              {yourTurnTables.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenRoom(yourTurnTables[0]!.code)}
                  className="h-11 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 animate-turn-pulse shadow-lg"
                >
                  Jump to Your Turn ({yourTurnTables.length}) <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <form onSubmit={handleJoin} className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  placeholder="6-letter code..."
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  className="w-36 sm:w-44 h-11 rounded-2xl bg-[#0b0604] border border-amber-200/20 px-3.5 font-mono uppercase tracking-widest text-sm text-white placeholder:font-sans placeholder:tracking-normal placeholder:text-amber-100/35 focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="h-11 px-4 rounded-2xl bg-white/10 hover:bg-amber-400 hover:text-slate-950 border border-white/15 font-bold text-sm flex items-center gap-1.5 transition shrink-0"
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
              <h2 className="text-xs font-black uppercase tracking-wider text-amber-200/75">
                Your Active Tables ({tables.length})
              </h2>
              <button
                type="button"
                onClick={onRefreshTables}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200"
              >
                <RefreshCw className="w-3 h-3" /> Refresh
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {tables.map((t) => (
                <button
                  key={t.code}
                  type="button"
                  onClick={() => onOpenRoom(t.code)}
                  className={`min-w-[250px] text-left rounded-2xl overflow-hidden border card-elevated shrink-0 bg-[#140c08]/92 ${
                    t.isYourTurn
                      ? 'border-amber-400/80 ring-1 ring-amber-400/40'
                      : 'border-white/12 hover:border-amber-300/45'
                  }`}
                >
                  <div className="relative h-12">
                    <GameCoverBanner gameId={t.gameId} hideFan className="w-full h-12 block" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#140c08] via-[#140c08]/40 to-transparent" />
                    <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between">
                      <span className="font-mono text-[11px] font-black text-amber-100 bg-black/70 border border-white/15 px-2 py-0.5 rounded-md">
                        {t.code}
                      </span>
                      {t.isYourTurn ? (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 shadow">
                          YOUR TURN
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-black/65 text-amber-100/80 capitalize">
                          {t.status}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <GameEmblem gameId={t.gameId} className="w-8 h-8 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-amber-50 truncate">{t.gameName}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-amber-200/70">
                          <Users className="w-3 h-3" /> {t.playerCount}/{t.maxPlayers} seated
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-amber-300/70 shrink-0" />
                  </div>
                </button>
              ))}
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
                  className={`h-8 px-3.5 rounded-full text-xs font-bold shrink-0 border transition ${
                    filter === f.id
                      ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                      : 'bg-[#170f0a]/85 border-white/10 text-amber-100/80 hover:border-amber-300/40'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative w-full lg:w-72 shrink-0">
              <Search className="w-4 h-4 text-amber-200/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search games or mechanics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 rounded-xl bg-[#120b07]/90 border border-white/15 pl-10 pr-3 text-xs text-white placeholder:text-amber-100/40 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          {/* 8 Painterly Game Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredGames.map((g) => {
              const isBusy = creatingGameId === g.id || soloGameId === g.id;
              return (
                <div
                  key={g.id}
                  className="rounded-3xl bg-[#150d08]/92 backdrop-blur-sm border border-amber-200/15 overflow-hidden flex flex-col justify-between card-elevated shadow-xl"
                >
                  <div>
                    <div className="relative h-[136px]">
                      <GameCoverBanner gameId={g.id} className="w-full h-[136px] block" />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#150d08] via-[#150d08]/35 to-transparent" />

                      <button
                        type="button"
                        onClick={() => setRulesGame(g)}
                        className="absolute top-2.5 left-3 h-7 px-2.5 rounded-full bg-black/65 backdrop-blur-sm border border-amber-200/25 hover:border-amber-300 text-[11px] font-bold text-amber-100 flex items-center gap-1 transition"
                        title={`View ${g.name} rules`}
                      >
                        <BookOpen className="w-3 h-3 text-amber-300" /> Rules
                      </button>

                      <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-end gap-2.5">
                        <GameEmblem
                          gameId={g.id}
                          className="w-10 h-10 shrink-0 shadow-lg ring-2 ring-[#150d08] rounded-xl"
                        />
                        <div className="min-w-0">
                          <h3 className="font-display font-black text-base text-amber-50 leading-tight truncate drop-shadow">
                            {g.name}
                          </h3>
                          <div className="flex items-center gap-1.5 text-[11px] text-amber-200/85 font-semibold">
                            <span>
                              {g.minPlayers}–{g.maxPlayers}p
                            </span>
                            <span>•</span>
                            <span>~{g.estimatedMinutes}m</span>
                            <span>•</span>
                            <span>{g.complexity}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="px-4 pt-3 pb-2 space-y-2.5">
                      <p className="text-xs text-amber-100/80 leading-relaxed line-clamp-2">
                        {g.tagline}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {g.categories.map((cat) => (
                          <span
                            key={cat}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-black/35 border border-white/10 text-amber-200/75"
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
                      className="flex-1 h-10 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition shadow disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {creatingGameId === g.id ? 'Creating…' : 'Create Table'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickSolo(g)}
                      title={`Instant match vs ${Math.max(1, g.minPlayers - 1)} bot(s)`}
                      className="h-10 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-amber-100 font-bold text-xs flex items-center justify-center gap-1 transition disabled:opacity-50 shrink-0"
                    >
                      <Bot className="w-3.5 h-3.5 text-sky-300" />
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
            className="w-full max-w-lg rounded-3xl bg-[#160e09] border border-amber-200/20 p-5 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <GameEmblem gameId={rulesGame.id} className="w-9 h-9" />
                <div>
                  <h3 className="font-display font-bold text-base text-amber-50">
                    {rulesGame.name}
                  </h3>
                  <div className="text-[11px] text-amber-200/70">
                    {rulesGame.minPlayers}–{rulesGame.maxPlayers} players • ~
                    {rulesGame.estimatedMinutes} min
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRulesGame(null)}
                className="p-2 rounded-xl bg-white/10 text-amber-100 hover:bg-white/20"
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
                className="flex-1 h-11 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm"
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
                className="h-11 px-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-amber-100 font-bold text-sm flex items-center gap-1.5"
              >
                <Bot className="w-4 h-4 text-sky-300" /> Solo Bots
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
