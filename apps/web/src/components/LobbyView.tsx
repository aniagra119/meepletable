import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Play,
  Share2,
  SlidersHorizontal,
  Trash2,
  Undo2,
  Users,
} from 'lucide-react';
import type { RoomDetail } from '@meepletable/engine';
import { api } from '../lib/api';
import { GameCoverBanner, GameEmblem, TABLE_SURFACE_CLASS } from './GameIcons';
import { RichRulesBody } from './TurnCoach';

interface LobbyViewProps {
  room: RoomDetail;
  viewerId: string;
  token: string;
  onBack: () => void;
  onRoomUpdated: (room: RoomDetail) => void;
}

export function LobbyView({
  room,
  viewerId,
  token,
  onBack,
  onRoomUpdated,
}: LobbyViewProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isHost = room.hostId === viewerId;
  const isSeated = room.players.some((p) => p.id === viewerId);
  const canStart = room.players.length >= room.game.minPlayers;
  const shareUrl = `${window.location.origin}/room/${room.code}`;
  const surfaceClass = TABLE_SURFACE_CLASS[room.game.id] ?? 'table-club-lounge';
  const openSeats = Math.max(0, room.game.minPlayers - room.players.length);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${room.game.name} on MeepleTable`,
          text: `Tap to join my ${room.game.name} table (${room.code})`,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const run = async (fn: () => Promise<{ room: RoomDetail }>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      onRoomUpdated(res.room);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const handleFillBots = async () => {
    setBusy(true);
    setError(null);
    try {
      let latest = room;
      const needed = Math.max(1, room.game.minPlayers - room.players.length);
      for (let i = 0; i < needed; i++) {
        const res = await api.addBot(token, room.code);
        latest = res.room;
      }
      onRoomUpdated(latest);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add bots');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`min-h-screen ${surfaceClass} text-slate-100 pb-safe`}>
      {/* Compact Sticky Lobby Header */}
      <header className="sticky top-0 z-20 bg-[#120b07]/88 backdrop-blur-md border-b border-amber-200/10 px-4 py-2.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 -ml-1.5 rounded-xl text-amber-200/75 hover:text-white hover:bg-white/5 flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition"
          >
            <ArrowLeft className="w-4 h-4" /> Shelf
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <GameEmblem gameId={room.game.id} className="w-7 h-7 shrink-0" />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-amber-50 leading-tight truncate">
                {room.game.name}
              </div>
              <div className="text-[11px] text-amber-200/70">
                {room.game.minPlayers}–{room.game.maxPlayers} players • ~{room.game.estimatedMinutes}m
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            title="Copy room code"
            className="font-mono text-xs font-black bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-amber-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5 shrink-0 transition"
          >
            <span>{room.code}</span>
            {copiedCode ? <Check className="w-3 h-3 text-emerald-300" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-5 space-y-5">
        {error && (
          <div className="rounded-2xl bg-rose-500/15 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {/* Painterly Game Hero Banner */}
        <section className="rounded-3xl bg-[#150d08]/92 border border-amber-200/15 overflow-hidden shadow-2xl">
          <div className="relative h-36 sm:h-40">
            <GameCoverBanner gameId={room.game.id} className="w-full h-36 sm:h-40 block" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#150d08] via-[#150d08]/55 to-transparent" />
            <div className="absolute bottom-3 left-5 right-5 flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <GameEmblem
                  gameId={room.game.id}
                  className="w-12 h-12 shrink-0 shadow-xl ring-2 ring-[#150d08] rounded-xl"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                    Waiting Lounge • Live Table
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-black text-amber-50 truncate">
                    {room.game.name}
                  </h1>
                  <p className="text-xs text-amber-100/75 hidden sm:block truncate max-w-lg">
                    {room.game.tagline}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!isSeated && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => run(() => api.joinRoom(token, room.code))}
                    className="h-10 px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs shadow-lg"
                  >
                    Take a Seat
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleShare}
                  className="h-10 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg transition"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Invite Copied!' : 'Share Invite'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Two-Column Setup Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Invite Code + Roster (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <section className="rounded-3xl bg-[#140c08]/88 backdrop-blur-md border border-amber-200/15 p-4 sm:p-5 space-y-4 shadow-xl">
              {/* Invite Code Box */}
              <div className="rounded-2xl bg-black/40 border border-amber-300/20 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300/75">
                    Table Invite Code
                  </div>
                  <div className="font-mono text-2xl sm:text-3xl font-black tracking-[0.25em] text-amber-300">
                    {room.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="h-9 px-3.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 text-amber-200 text-xs font-bold flex items-center gap-1.5"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? 'Copied Code' : 'Copy Code'}
                </button>
              </div>

              {/* Players Header + Bot Fill */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-xs font-black uppercase tracking-wider text-amber-200/75 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-amber-300" />
                  Seated Players ({room.players.length}/{room.game.maxPlayers})
                </h2>

                {isHost && room.players.length < room.game.maxPlayers && (
                  <div className="flex items-center gap-1.5">
                    {!canStart && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleFillBots}
                        className="h-8 px-3 rounded-xl bg-sky-500/20 border border-sky-400/45 hover:bg-sky-500/30 text-sky-200 text-xs font-bold flex items-center gap-1.5 transition"
                      >
                        <Bot className="w-3.5 h-3.5" /> Fill to Min ({room.game.minPlayers}p)
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => api.addBot(token, room.code))}
                      className="h-8 px-3 rounded-xl bg-white/8 hover:bg-white/15 border border-white/15 text-amber-100 text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <Bot className="w-3.5 h-3.5 text-sky-300" /> Add Bot
                    </button>
                  </div>
                )}
              </div>

              {/* Seat List */}
              <div className="space-y-2">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-2xl bg-black/35 border border-white/10 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-1.5 h-6 rounded-full shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          p.connected ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.7)]' : 'bg-slate-600'
                        }`}
                      />
                      <span className="text-xl shrink-0">{p.avatar}</span>
                      <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm text-amber-50 truncate">{p.name}</span>
                        {p.id === room.hostId && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/35 text-amber-200">
                            <Crown className="w-2.5 h-2.5" /> HOST
                          </span>
                        )}
                        {p.isBot && (
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/35 text-sky-200">
                            BOT
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {room.game.supportsTeams && (
                        <button
                          type="button"
                          disabled={busy || p.id !== viewerId}
                          onClick={() =>
                            run(() =>
                              api.switchTeam(
                                token,
                                room.code,
                                p.team === 'white' ? 'black' : 'white',
                              ),
                            )
                          }
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition ${
                            p.team === 'white'
                              ? 'bg-slate-100 text-slate-950 border-white'
                              : 'bg-slate-800 text-slate-200 border-slate-600'
                          }`}
                        >
                          {p.team === 'white' ? 'White Team' : 'Black Team'}
                        </button>
                      )}

                      {isHost && p.id !== room.hostId && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => run(() => api.removePlayer(token, room.code, p.id))}
                          className="p-1.5 rounded-lg text-amber-200/40 hover:text-rose-400 hover:bg-white/5 transition"
                          aria-label={`Remove ${p.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {Array.from({ length: openSeats }, (_, idx) => (
                  <div
                    key={`open-${idx}`}
                    className="rounded-2xl border border-dashed border-amber-200/20 bg-black/20 px-3.5 py-2.5 text-xs text-amber-100/55 flex items-center justify-between"
                  >
                    <span>Open seat — share invite code or add a Bot</span>
                    <span className="font-mono text-amber-200/45">
                      Seat #{room.players.length + idx + 1}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* RIGHT: Settings, Rules & Start (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <section className="rounded-3xl bg-[#140c08]/88 backdrop-blur-md border border-amber-200/15 p-4 sm:p-5 space-y-4 shadow-xl">
              <h2 className="text-xs font-black uppercase tracking-wider text-amber-200/75 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
                Table Settings
              </h2>

              <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                <span className="text-sm text-amber-50 flex items-center gap-2">
                  <Undo2 className="w-4 h-4 text-amber-300/80" />
                  Allow Undo (before hidden reveals)
                </span>
                <input
                  type="checkbox"
                  disabled={!isHost || busy}
                  checked={room.allowUndo}
                  onChange={(e) =>
                    run(() =>
                      api.updateSettings(token, room.code, { allowUndo: e.target.checked }),
                    )
                  }
                  className="w-5 h-5 accent-amber-400"
                />
              </label>

              {room.optionFields.map((field) => {
                const opts = field.options ?? [];
                const curVal = String(room.options[field.key] ?? '');
                const parseOpt = (raw: string) => {
                  const sample = opts[0]?.value;
                  return typeof sample === 'number'
                    ? Number(raw)
                    : typeof sample === 'boolean'
                      ? raw === 'true'
                      : raw;
                };

                return (
                  <div key={field.key} className="space-y-1.5 pt-1 border-t border-white/10">
                    <div className="text-xs font-bold text-amber-200/80">{field.label}</div>
                    {opts.length > 0 && opts.length <= 4 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {opts.map((opt) => {
                          const active = curVal === String(opt.value);
                          return (
                            <button
                              key={String(opt.value)}
                              type="button"
                              disabled={!isHost || busy}
                              onClick={() =>
                                void run(() =>
                                  api.updateSettings(token, room.code, {
                                    options: { [field.key]: parseOpt(String(opt.value)) },
                                  }),
                                )
                              }
                              className={`px-3 py-2 rounded-xl border text-xs font-bold text-left transition ${
                                active
                                  ? 'bg-amber-400 text-slate-950 border-amber-300 shadow'
                                  : 'bg-black/35 border-white/10 text-amber-100/80 hover:border-amber-200/35 disabled:opacity-60'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <select
                        disabled={!isHost || busy}
                        value={curVal}
                        onChange={(e) =>
                          void run(() =>
                            api.updateSettings(token, room.code, {
                              options: { [field.key]: parseOpt(e.target.value) },
                            }),
                          )
                        }
                        className="w-full h-10 rounded-xl bg-black/45 border border-white/15 px-3 text-xs text-white"
                      >
                        {opts.map((opt) => (
                          <option key={String(opt.value)} value={String(opt.value)}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })}

              {/* Primary Start Action */}
              <div className="pt-2">
                {isHost ? (
                  <button
                    type="button"
                    disabled={!canStart || busy}
                    onClick={() => run(() => api.startGame(token, room.code))}
                    className="w-full h-12 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-xl transition"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {canStart
                      ? `Start ${room.game.name}`
                      : `Need ${room.game.minPlayers - room.players.length} more player(s) or Bot`}
                  </button>
                ) : (
                  <div className="rounded-xl bg-black/30 border border-white/10 py-3 text-center text-xs font-semibold text-amber-200/80">
                    Waiting for host to deal &amp; start…
                  </div>
                )}
              </div>
            </section>

            {/* Collapsible How to Play */}
            <section className="rounded-3xl bg-[#140c08]/88 backdrop-blur-md border border-amber-200/15 p-4 shadow-xl">
              <button
                type="button"
                onClick={() => setShowHowToPlay((s) => !s)}
                className="w-full flex items-center justify-between text-xs font-black uppercase tracking-wider text-amber-100"
              >
                <span className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-amber-400" />
                  Learn {room.game.name} While Waiting
                </span>
                {showHowToPlay ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showHowToPlay && (
                <div className="pt-3.5">
                  <RichRulesBody gameId={room.game.id} fallbackSummary={room.game.rulesSummary} />
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
