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
    <div className={`min-h-screen ${surfaceClass} text-zinc-100 pb-safe`}>
      {/* Compact Sticky Lobby Header */}
      <header className="sticky top-0 z-20 bg-[#0f1013]/88 backdrop-blur-xl border-b border-white/[0.08] px-4 py-2.5">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 -ml-1.5 rounded-xl text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] flex items-center gap-1.5 text-xs sm:text-sm font-medium transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Shelf
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <GameEmblem gameId={room.game.id} className="w-7 h-7 shrink-0" />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-zinc-100 leading-tight truncate">
                {room.game.name}
              </div>
              <div className="text-[11px] text-zinc-400">
                {room.game.minPlayers}–{room.game.maxPlayers} players · ~{room.game.estimatedMinutes}m
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            title="Copy room code"
            className="font-mono text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.10] text-zinc-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5 shrink-0 transition cursor-pointer"
          >
            <span>{room.code}</span>
            {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-zinc-400" />}
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-5 space-y-5">
        {error && (
          <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        {/* Game Hero Banner */}
        <section className="rounded-3xl bg-[#16181d]/92 border border-white/[0.08] overflow-hidden shadow-xl">
          <div className="relative h-36 sm:h-40">
            <GameCoverBanner gameId={room.game.id} className="w-full h-36 sm:h-40 block" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#16181d] via-[#16181d]/50 to-transparent" />
            <div className="absolute bottom-3 left-5 right-5 flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <GameEmblem
                  gameId={room.game.id}
                  className="w-12 h-12 shrink-0 shadow-xl ring-1 ring-white/10 rounded-xl"
                />
                <div className="min-w-0">
                  <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-400">
                    Waiting Lounge · Live Table
                  </div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-50 truncate">
                    {room.game.name}
                  </h1>
                  <p className="text-xs text-zinc-400 hidden sm:block truncate max-w-lg">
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
                    className="h-9 px-4 rounded-xl bg-emerald-500/90 hover:bg-emerald-400 text-white font-semibold text-xs shadow cursor-pointer"
                  >
                    Take a Seat
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleShare}
                  className="h-9 px-4 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs flex items-center gap-1.5 shadow transition cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  {copiedLink ? 'Invite Copied' : 'Share Invite'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Two-Column Setup Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Invite Code + Roster (7 cols) */}
          <div className="lg:col-span-7 space-y-4">
            <section className="rounded-3xl bg-[#141519]/92 backdrop-blur-md border border-white/[0.08] p-4 sm:p-5 space-y-4 shadow-xl">
              {/* Invite Code Box */}
              <div className="rounded-2xl bg-black/30 border border-white/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-400">
                    Table Invite Code
                  </div>
                  <div className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.22em] text-zinc-100">
                    {room.code}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="h-9 px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.10] text-zinc-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-zinc-400" />}
                  {copiedCode ? 'Copied Code' : 'Copy Code'}
                </button>
              </div>

              {/* Players Header + Bot Fill */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-zinc-400" />
                  Seated Players ({room.players.length}/{room.game.maxPlayers})
                </h2>

                {isHost && room.players.length < room.game.maxPlayers && (
                  <div className="flex items-center gap-1.5">
                    {!canStart && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleFillBots}
                        className="h-8 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-zinc-100 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Bot className="w-3.5 h-3.5 text-zinc-300" /> Fill to Min ({room.game.minPlayers}p)
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => api.addBot(token, room.code))}
                      className="h-8 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.09] text-zinc-200 text-xs font-medium flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5 text-zinc-400" /> Add Bot
                    </button>
                  </div>
                )}
              </div>

              {/* Seat List */}
              <div className="space-y-2">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-2xl bg-black/25 border border-white/[0.07] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-1 h-6 rounded-full shrink-0 opacity-85"
                        style={{ backgroundColor: p.color }}
                      />
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          p.connected ? 'bg-emerald-400' : 'bg-zinc-600'
                        }`}
                      />
                      <span className="text-xl shrink-0">{p.avatar}</span>
                      <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-sm text-zinc-100 truncate">{p.name}</span>
                        {p.id === room.hostId && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/[0.08] border border-white/[0.12] text-[#d4b982]">
                            <Crown className="w-2.5 h-2.5" /> Host
                          </span>
                        )}
                        {p.isBot && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.09] text-zinc-400">
                            Bot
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
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                            p.team === 'white'
                              ? 'bg-[#f2ede2] text-[#121316] border-[#f2ede2]'
                              : 'bg-zinc-800 text-zinc-200 border-zinc-600'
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
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-white/[0.05] transition cursor-pointer"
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
                    className="rounded-2xl border border-dashed border-white/[0.10] bg-black/15 px-3.5 py-2.5 text-xs text-zinc-500 flex items-center justify-between"
                  >
                    <span>Open seat — share invite code or add a Bot</span>
                    <span className="font-mono text-zinc-600">
                      Seat #{room.players.length + idx + 1}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* RIGHT: Settings, Rules & Start (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <section className="rounded-3xl bg-[#141519]/92 backdrop-blur-md border border-white/[0.08] p-4 sm:p-5 space-y-4 shadow-xl">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-zinc-400" />
                Table Settings
              </h2>

              <label className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                <span className="text-sm text-zinc-200 flex items-center gap-2">
                  <Undo2 className="w-4 h-4 text-zinc-400" />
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
                  className="w-4 h-4 accent-[#d4b982]"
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
                  <div key={field.key} className="space-y-1.5 pt-2 border-t border-white/[0.07]">
                    <div className="text-xs font-medium text-zinc-400">{field.label}</div>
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
                              className={`px-3 py-2 rounded-xl border text-xs font-semibold text-left transition cursor-pointer ${
                                active
                                  ? 'bg-[#f2ede2] text-[#121316] border-[#f2ede2]'
                                  : 'bg-black/25 border-white/[0.08] text-zinc-300 hover:border-white/[0.18] disabled:opacity-60'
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
                        className="w-full h-10 rounded-xl bg-black/35 border border-white/[0.10] px-3 text-xs text-zinc-100"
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
                    className="w-full h-11 rounded-xl bg-[#f2ede2] hover:bg-white disabled:bg-white/[0.08] disabled:text-zinc-500 text-[#121316] font-semibold text-sm flex items-center justify-center gap-2 shadow transition cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {canStart
                      ? `Start ${room.game.name}`
                      : `Need ${room.game.minPlayers - room.players.length} more player(s) or Bot`}
                  </button>
                ) : (
                  <div className="rounded-xl bg-black/25 border border-white/[0.08] py-3 text-center text-xs font-medium text-zinc-400">
                    Waiting for host to deal &amp; start…
                  </div>
                )}
              </div>
            </section>

            {/* Collapsible How to Play */}
            <section className="rounded-3xl bg-[#141519]/92 backdrop-blur-md border border-white/[0.08] p-4 shadow-xl">
              <button
                type="button"
                onClick={() => setShowHowToPlay((s) => !s)}
                className="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-300 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-zinc-400" />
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
