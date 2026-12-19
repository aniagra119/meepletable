import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  History,
  Lightbulb,
  MessageSquare,
  Send,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { GameMeta, RoomDetail } from '@meepletable/engine';
import type { FloatingReaction, TurnNudgeEvent } from '../lib/useRoomSocket';
import { GameOverSheet } from './GameOverSheet';
import { getGameBoard } from '../games/registry';
import { api } from '../lib/api';
import { GameEmblem, TABLE_SURFACE_CLASS } from './GameIcons';
import { RichRulesBody } from './TurnCoach';
import {
  isSoundEnabled,
  playCardSnap,
  playTurnChime,
  playVictoryFanfare,
  setSoundEnabled,
} from '../lib/sound';

interface GameShellProps {
  room: RoomDetail;
  viewerId: string;
  token: string;
  connected: boolean;
  restarting?: boolean;
  socketError: string | null;
  reactions?: FloatingReaction[];
  lastNudge?: TurnNudgeEvent | null;
  availableGames?: GameMeta[];
  onClearError: () => void;
  onClearNudge?: () => void;
  onAction: (action: unknown) => void;
  onUndo: () => void;
  onChat: (text: string, channel: string) => void;
  onReaction?: (emoji: string) => void;
  onNudge?: (targetPlayerId: string) => void;
  onBack: () => void;
  onRoomUpdated: (room: RoomDetail) => void;
}

const HINTS_KEY = 'meepletable_hints_v1';
const IMMERSIVE_TABLE_GAMES = new Set([
  'century-spice-road',
  'wingspan',
  'decrypto',
  'faraway',
  'classic-art',
  'skull-king',
  'jungo',
  'dixit',
]);

export function GameShell({
  room,
  viewerId,
  token,
  connected,
  restarting = false,
  socketError,
  reactions = [],
  lastNudge = null,
  availableGames = [],
  onClearError,
  onClearNudge,
  onAction,
  onUndo,
  onChat,
  onReaction,
  onNudge,
  onBack,
  onRoomUpdated,
}: GameShellProps) {
  const [showRules, setShowRules] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [chatTab, setChatTab] = useState<'public' | 'team'>('public');
  const [chatInput, setChatInput] = useState('');
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());
  const [toastText, setToastText] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [seatActionBusy, setSeatActionBusy] = useState(false);
  const [seatActionError, setSeatActionError] = useState<string | null>(null);
  const [hintsEnabled, setHintsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(HINTS_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const viewerSeat = room.players.find((p) => p.id === viewerId);
  const isYourTurn = room.activePlayerIds.includes(viewerId);
  const canActNow = isYourTurn && !actionPending;
  const activeNames = room.activePlayerIds
    .map((id) => room.players.find((p) => p.id === id)?.name ?? id)
    .join(', ');
  const latestLog = room.log[room.log.length - 1];
  const viewMeta = room.view as {
    phase?: string;
    endTriggeredBy?: string | null;
    roundNumber?: number;
    totalRounds?: number;
    maxRounds?: number;
    seasonNumber?: number;
    totalSeasons?: number;
    pendingStep?: { kind?: string; sourceLabel?: string } | null;
  } | null;
  const isDiscardPhase = viewMeta?.phase === 'DISCARD_EXCESS';
  const isDraftPhase = viewMeta?.phase === 'OPENING_DRAFT';
  const isEncryptPhase = viewMeta?.phase === 'ENCRYPT';
  const isGuessPhase = viewMeta?.phase === 'GUESS';
  const isRoundResultPhase = viewMeta?.phase === 'ROUND_RESULT';
  const isSelectRegionPhase = viewMeta?.phase === 'SELECT_REGION';
  const isSanctuaryDraftPhase = viewMeta?.phase === 'SANCTUARY_AND_DRAFT';
  const isHighRiskBetPhase = viewMeta?.phase === 'HIGH_RISK_BET';
  const isSeasonPlayPhase = viewMeta?.phase === 'SEASON_PLAY';
  const isSeasonSummaryPhase = viewMeta?.phase === 'SEASON_SUMMARY';
  const isBiddingPhase = viewMeta?.phase === 'BIDDING';
  const isTrickPlayPhase = viewMeta?.phase === 'TRICK_PLAY';
  const isRoundSummaryPhase = viewMeta?.phase === 'ROUND_SUMMARY';
  const isResolveBeatenPhase = viewMeta?.phase === 'RESOLVE_BEATEN';
  const isResolveDrawnPhase = viewMeta?.phase === 'RESOLVE_DRAWN';
  const isRoundEndPhase = viewMeta?.phase === 'ROUND_END';
  const isStorytellerCluePhase = viewMeta?.phase === 'STORYTELLER_CLUE';
  const isSubmitDecoysPhase = viewMeta?.phase === 'SUBMIT_DECOYS';
  const isVotePhase = viewMeta?.phase === 'VOTE';
  const isRoundRevealPhase = viewMeta?.phase === 'ROUND_REVEAL';
  const roundCap = viewMeta?.totalRounds ?? viewMeta?.maxRounds;
  const seasonCap = viewMeta?.totalSeasons;
  const isFinalRound = Boolean(viewMeta?.endTriggeredBy) && room.status === 'playing';

  const prevTurnRef = useRef(isYourTurn);
  const prevStatusRef = useRef(room.status);
  const prevLogSeqRef = useRef<number>(latestLog?.seq ?? 0);

  useEffect(() => {
    if (isYourTurn && !prevTurnRef.current && room.status === 'playing') {
      playTurnChime();
    }
    prevTurnRef.current = isYourTurn;
  }, [isYourTurn, room.status]);

  useEffect(() => {
    if (room.status === 'finished' && prevStatusRef.current !== 'finished') {
      playVictoryFanfare();
    }
    prevStatusRef.current = room.status;
  }, [room.status]);

  useEffect(() => {
    if (latestLog && latestLog.seq > prevLogSeqRef.current) {
      prevLogSeqRef.current = latestLog.seq;
      setToastText(latestLog.summary);
      const timer = window.setTimeout(() => setToastText(null), 2800);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [latestLog?.seq]);

  useEffect(() => {
    setActionPending(false);
  }, [room.version, socketError, connected]);

  useEffect(() => {
    if (!actionPending) return undefined;
    const timer = window.setTimeout(() => setActionPending(false), 4000);
    return () => window.clearTimeout(timer);
  }, [actionPending]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowRules(false);
        setShowDrawer(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleHints = () => {
    const next = !hintsEnabled;
    setHintsEnabled(next);
    try {
      localStorage.setItem(HINTS_KEY, String(next));
    } catch {
      // ignore storage failure
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) playCardSnap();
  };

  const BoardComponent = getGameBoard(room.game.id);
  const surfaceClass = TABLE_SURFACE_CLASS[room.game.id] ?? 'bg-slate-950';
  const isImmersive = IMMERSIVE_TABLE_GAMES.has(room.game.id);

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const channel =
      chatTab === 'team' && viewerSeat?.team ? `team:${viewerSeat.team}` : 'public';
    onChat(chatInput.trim(), channel);
    setChatInput('');
  };

  useEffect(() => {
    if (lastNudge && lastNudge.targetPlayerId === viewerId) {
      playTurnChime();
    }
  }, [lastNudge?.id, lastNudge?.targetPlayerId, viewerId]);

  const handleRematch = async () => {
    const res = await api.rematch(token, room.code);
    onRoomUpdated(res.room);
  };

  const handleSwitchGame = async (gameId: string) => {
    const res = await api.switchGame(token, room.code, gameId);
    onRoomUpdated(res.room);
  };

  const runSeatAction = async (fn: () => Promise<{ room: RoomDetail }>) => {
    setSeatActionBusy(true);
    setSeatActionError(null);
    try {
      const res = await fn();
      onRoomUpdated(res.room);
    } catch (err) {
      setSeatActionError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setSeatActionBusy(false);
    }
  };

  const isHost = room.hostId === viewerId;
  const hostSeat = room.players.find((p) => p.id === room.hostId);
  const hostOffline = Boolean(hostSeat && !hostSeat.isBot && !hostSeat.connected);
  const activeKickVote = room.kickVote ?? null;
  const kickVoteTarget = activeKickVote
    ? room.players.find((p) => p.id === activeKickVote.targetPlayerId)
    : null;
  const canClaimHost = Boolean(
    !isHost && hostOffline && viewerSeat && !viewerSeat.isBot && !viewerSeat.kicked,
  );

  const dispatchWithSound = (action: unknown) => {
    if (!canActNow) return;
    setActionPending(true);
    if (!IMMERSIVE_TABLE_GAMES.has(room.game.id)) {
      playCardSnap();
    }
    onAction(action);
  };

  const renderSidebarPanel = () => (
    <div className="flex flex-col h-full gap-3">
      {/* BGA Live Players Card */}
      <div className="rounded-2xl bg-slate-900/85 border border-slate-800/90 p-3 space-y-2 shadow-lg">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
          <span className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-400" /> Table Seats ({room.players.length})
          </span>
          <span className="font-mono text-slate-500">{room.code}</span>
        </div>
        <div className="space-y-1.5">
          {room.players.map((p) => {
            const active = room.activePlayerIds.includes(p.id) && room.status === 'playing';
            const isMe = p.id === viewerId;
            const isSeatHost = p.id === room.hostId;
            const canVoteOut =
              room.status === 'playing' &&
              !isMe &&
              !p.isBot &&
              !p.kicked &&
              Boolean(viewerSeat && !viewerSeat.isBot && !viewerSeat.kicked);
            const canStandIn =
              room.status === 'playing' && isHost && !isMe && !p.kicked && ((!p.isBot && !p.connected) || p.botTakeover);
            const canTransferHost = isHost && !isMe && !p.isBot && !p.kicked;
            return (
              <div
                key={p.id}
                className={`rounded-xl px-2.5 py-2 border transition space-y-1.5 ${
                  active
                    ? 'bg-amber-500/15 border-amber-400/60'
                    : 'bg-slate-950/60 border-slate-800/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-1 h-5 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="text-base shrink-0">{p.avatar}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate flex items-center gap-1">
                        <span className="truncate">{p.name}</span>
                        {isMe && <span className="text-amber-300 shrink-0">(You)</span>}
                        {isSeatHost && (
                          <span className="text-[9px] font-bold px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 shrink-0">
                            HOST
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            p.connected ? 'bg-emerald-400' : 'bg-slate-600'
                          }`}
                        />
                        <span>
                          {p.kicked
                            ? 'Voted out (Bot)'
                            : p.botTakeover
                              ? 'Bot stand-in'
                              : p.isBot
                                ? 'Bot'
                                : p.connected
                                  ? 'Online'
                                  : 'Offline'}
                        </span>
                        {p.team && (
                          <span className="uppercase font-bold text-violet-300">• {p.team}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  {active && (
                    <div className="flex items-center gap-1 shrink-0">
                      {!isMe && !p.isBot && onNudge && (
                        <button
                          type="button"
                          onClick={() => onNudge(p.id)}
                          title={`Nudge ${p.name}`}
                          className="px-1.5 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.12] text-[10px] text-amber-200 cursor-pointer"
                        >
                          🔔
                        </button>
                      )}
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500 text-slate-950">
                        ACTIVE
                      </span>
                    </div>
                  )}
                </div>

                {/* Seat control actions */}
                {(room.status === 'playing' || canTransferHost || (canClaimHost && isMe)) && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {isMe && room.status === 'playing' && !p.isBot && !p.kicked && (
                      <button
                        type="button"
                        disabled={seatActionBusy}
                        onClick={() => void runSeatAction(() => api.stepOutToBot(token, room.code))}
                        className="px-2 py-0.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-[10px] font-medium text-zinc-200 cursor-pointer"
                      >
                        Step Out → Bot
                      </button>
                    )}
                    {isMe && p.botTakeover && !p.kicked && (
                      <button
                        type="button"
                        disabled={seatActionBusy}
                        onClick={() => void runSeatAction(() => api.reclaimSeat(token, room.code))}
                        className="px-2 py-0.5 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[10px] font-semibold text-emerald-200 cursor-pointer"
                      >
                        Reclaim Seat
                      </button>
                    )}
                    {canStandIn && (
                      <button
                        type="button"
                        disabled={seatActionBusy}
                        onClick={() =>
                          void runSeatAction(() =>
                            api.setBotStandIn(token, room.code, p.id, !p.botTakeover),
                          )
                        }
                        className="px-2 py-0.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-[10px] font-medium text-sky-200 cursor-pointer"
                      >
                        {p.botTakeover ? 'Restore Human' : 'Bot Stand-In'}
                      </button>
                    )}
                    {canVoteOut && (
                      <button
                        type="button"
                        disabled={seatActionBusy}
                        onClick={() => void runSeatAction(() => api.voteKick(token, room.code, p.id))}
                        className="px-2 py-0.5 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-[10px] font-medium text-rose-200 cursor-pointer"
                      >
                        Vote Out
                      </button>
                    )}
                    {canTransferHost && (
                      <button
                        type="button"
                        disabled={seatActionBusy}
                        onClick={() =>
                          void runSeatAction(() => api.transferHost(token, room.code, p.id))
                        }
                        className="px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-[10px] font-medium text-amber-200 cursor-pointer"
                      >
                        Make Host
                      </button>
                    )}
                    {isMe && canClaimHost && (
                      <button
                        type="button"
                        disabled={seatActionBusy}
                        onClick={() =>
                          void runSeatAction(() => api.transferHost(token, room.code, viewerId))
                        }
                        className="px-2 py-0.5 rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-[10px] font-semibold text-amber-200 cursor-pointer"
                      >
                        Claim Host
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {seatActionError && (
          <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2 py-1">
            {seatActionError}
          </div>
        )}
      </div>

      {/* Live Move History */}
      <div className="rounded-2xl bg-slate-900/85 border border-slate-800/90 p-3 space-y-2 shadow-lg">
        <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-sky-400" /> Move Log ({room.log.length})
        </h4>
        <div className="space-y-1 text-xs text-slate-300 max-h-44 overflow-y-auto bg-slate-950/65 rounded-xl p-2.5 border border-slate-800/80">
          {room.log.length === 0 ? (
            <span className="text-slate-500">No moves yet.</span>
          ) : (
            room.log.slice(-25).map((entry) => (
              <div key={entry.seq} className="leading-snug">
                <span className="text-slate-500 font-mono mr-1.5">#{entry.seq}</span>
                <span>{entry.summary}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Inline Chat */}
      <div className="rounded-2xl bg-slate-900/85 border border-slate-800/90 p-3 flex-1 flex flex-col min-h-[210px] shadow-lg">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Table Chat
          </h4>
          {viewerSeat?.team && (
            <div className="flex gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
              <button
                type="button"
                onClick={() => setChatTab('public')}
                className={`px-2 py-0.5 rounded text-[11px] ${
                  chatTab === 'public' ? 'bg-slate-800 text-white' : 'text-slate-400'
                }`}
              >
                Table
              </button>
              <button
                type="button"
                onClick={() => setChatTab('team')}
                className={`px-2 py-0.5 rounded text-[11px] ${
                  chatTab === 'team' ? 'bg-violet-500/30 text-violet-200' : 'text-slate-400'
                }`}
              >
                {viewerSeat.team} Team
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 max-h-44 lg:max-h-60 mb-2">
          {room.chat
            .filter((m) =>
              chatTab === 'team' && viewerSeat?.team
                ? m.channel === `team:${viewerSeat.team}`
                : m.channel === 'public',
            )
            .map((m) => (
              <div key={m.id} className="rounded-xl bg-slate-950/70 px-2.5 py-1.5 text-xs">
                <span className="font-bold text-amber-300 mr-1.5">{m.playerName}:</span>
                <span className="text-slate-200">{m.text}</span>
              </div>
            ))}
          {room.chat.length === 0 && (
            <div className="text-xs text-slate-500 py-3 text-center">Say hi to the table!</div>
          )}
        </div>

        <form onSubmit={sendChat} className="flex gap-1.5 mt-auto">
          <input
            type="text"
            placeholder={
              chatTab === 'team' ? 'Message your team privately...' : 'Message the table...'
            }
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            className="flex-1 min-w-0 h-10 rounded-xl bg-slate-950 border border-slate-700 px-3 text-xs text-white"
          />
          <button
            type="submit"
            className="w-10 h-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center shrink-0"
            aria-label="Send chat"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
        {onReaction && (
          <div className="flex items-center justify-between gap-1 pt-2 mt-2 border-t border-white/[0.07]">
            <span className="text-[10px] text-zinc-500 uppercase tracking-wider">React</span>
            <div className="flex items-center gap-1">
              {['🔥', '💀', '🤯', '😂', '👏'].map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => onReaction(em)}
                  aria-label={`React ${em}`}
                  className="w-7 h-7 rounded-lg bg-white/[0.05] hover:bg-white/[0.14] border border-white/[0.08] flex items-center justify-center text-sm transition cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className={`min-h-screen ${surfaceClass} text-slate-100 flex flex-col pb-safe`}>
      {/* Compact Sticky BGA Header */}
      {isImmersive ? (
        <header className="sticky top-0 z-30 h-12 bg-[#0f1013]/88 backdrop-blur-xl border-b border-white/[0.08] px-3 flex items-center">
          <div className="max-w-[1260px] w-full mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 shrink">
              <button
                type="button"
                onClick={onBack}
                className="p-1.5 -ml-1 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition shrink-0 cursor-pointer"
                aria-label="Back to shelf"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <GameEmblem gameId={room.game.id} className="w-6 h-6 shrink-0" />
              <span className="hidden sm:inline font-display font-semibold text-sm text-zinc-100 truncate">
                {room.game.name}
              </span>
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  connected ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                title={connected ? 'Connected' : 'Reconnecting'}
              />
            </div>

            <div className="flex items-center justify-center gap-2 min-w-0 flex-1">
              {(() => {
                if (room.status === 'finished') {
                  return (
                    <span className="px-2.5 py-0.5 rounded-full bg-white/[0.07] border border-white/[0.12] text-zinc-200 text-[11px] font-medium">
                      Game Complete
                    </span>
                  );
                }
                if (!isYourTurn) {
                  return (
                    <span className="px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08] text-zinc-400 text-[11px] font-medium truncate">
                      Waiting for {activeNames || '—'}
                    </span>
                  );
                }
                if (isDiscardPhase) {
                  return (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/90 text-white text-[11px] font-semibold shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      Discard Excess Spices
                    </span>
                  );
                }
                const label = isDraftPhase
                  ? 'Opening Draft'
                  : isEncryptPhase
                    ? 'Write 3 Clues'
                    : isGuessPhase
                      ? 'Submit Code Guess'
                      : isRoundResultPhase
                        ? 'Start Next Round'
                        : isSelectRegionPhase
                          ? 'Pick Region'
                          : isSanctuaryDraftPhase
                            ? 'Sanctuary / Draft'
                            : isHighRiskBetPhase
                              ? 'Opening Wager'
                              : isSeasonPlayPhase
                                ? 'Play Artworks'
                                : isSeasonSummaryPhase
                                  ? 'Start Next Season'
                                  : isBiddingPhase
                                    ? 'Lock Secret Bid'
                                    : isTrickPlayPhase
                                      ? 'Play a Card'
                                      : isRoundSummaryPhase
                                        ? 'Deal Next Round'
                                        : isResolveBeatenPhase
                                          ? 'Keep or Discard Beaten'
                                          : isResolveDrawnPhase
                                            ? 'Resolve Drawn / JUNGO'
                                            : isRoundEndPhase
                                              ? 'Deal Next Round'
                                              : isStorytellerCluePhase
                                                ? 'Give Storyteller Clue'
                                                : isSubmitDecoysPhase
                                                  ? 'Submit Decoy Card'
                                                  : isVotePhase
                                                    ? 'Cast Your Vote'
                                                    : isRoundRevealPhase
                                                      ? 'Start Next Round'
                                                      : viewMeta?.pendingStep?.sourceLabel
                                                        ? actionPending
                                                          ? 'Sending…'
                                                          : viewMeta.pendingStep.sourceLabel
                                                        : actionPending
                                                          ? 'Sending…'
                                                          : 'Your Turn';
                return (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#f2ede2] text-[#141518] text-[11px] font-semibold tracking-tight shadow-sm truncate max-w-[220px] shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                );
              })()}
              {typeof viewMeta?.roundNumber === 'number' && typeof roundCap === 'number' && room.status === 'playing' && (
                <span className="hidden sm:inline px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.09] text-zinc-300 text-[10px] font-medium shrink-0">
                  Rd {viewMeta.roundNumber}/{roundCap}
                </span>
              )}
              {typeof viewMeta?.seasonNumber === 'number' && typeof seasonCap === 'number' && room.status === 'playing' && (
                <span className="hidden sm:inline px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.09] text-zinc-300 text-[10px] font-medium shrink-0">
                  Season {viewMeta.seasonNumber}/{seasonCap}
                </span>
              )}
              {isFinalRound && (
                <span className="hidden sm:inline px-2 py-0.5 rounded-full bg-white/[0.08] border border-white/[0.14] text-zinc-200 text-[10px] font-medium shrink-0">
                  Final Round
                </span>
              )}
              {latestLog && (
                <span className="hidden md:inline text-[11px] text-zinc-500 truncate max-w-[240px]">
                  {latestLog.summary}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {room.canUndo && room.status === 'playing' && (
                <button
                  type="button"
                  onClick={onUndo}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.09] text-xs font-medium text-zinc-200 flex items-center gap-1 transition cursor-pointer"
                  title="Undo last move"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Undo</span>
                </button>
              )}
              <button
                type="button"
                onClick={toggleSound}
                className={`w-8 h-8 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                  soundOn
                    ? 'bg-white/[0.05] hover:bg-white/[0.10] border-white/[0.09] text-zinc-200'
                    : 'bg-white/[0.02] border-white/[0.06] text-zinc-500'
                }`}
                title={soundOn ? 'Mute tabletop sounds' : 'Enable tabletop sounds'}
                aria-label="Toggle sound"
              >
                {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setShowRules(true)}
                className="h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.09] flex items-center gap-1.5 text-xs font-medium text-zinc-200 transition cursor-pointer"
                aria-label="Rules"
              >
                <BookOpen className="w-3.5 h-3.5 text-zinc-400" />
                <span className="hidden sm:inline">Rules</span>
              </button>
              <button
                type="button"
                onClick={() => setShowDrawer(true)}
                className="h-8 px-2.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.09] flex items-center gap-1.5 text-xs font-medium text-zinc-200 relative transition cursor-pointer"
                aria-label="Chat & Log"
              >
                <MessageSquare className="w-3.5 h-3.5 text-zinc-400" />
                <span className="hidden sm:inline">Chat &amp; Log</span>
                {room.chat.length > 0 && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#d4b982]" />
                )}
              </button>
            </div>
          </div>
        </header>
      ) : (
        <header className="sticky top-0 z-30 bg-slate-950/85 backdrop-blur-md border-b border-white/10 px-3 py-2">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onBack}
                className="p-2 -ml-1 rounded-xl text-slate-400 hover:text-white"
                aria-label="Back to shelf"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <GameEmblem gameId={room.game.id} className="w-8 h-8 shrink-0 shadow" />
              <div className="min-w-0">
                <div className="font-display font-bold text-sm sm:text-base truncate flex items-center gap-1.5">
                  <span>{room.game.name}</span>
                  {connected ? (
                    <Wifi className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : (
                    <WifiOff className="w-3 h-3 text-amber-400 shrink-0" />
                  )}
                </div>
                <div className="text-[11px] truncate">
                  {room.status === 'finished' ? (
                    <span className="text-amber-300 font-semibold">Game Complete</span>
                  ) : isYourTurn ? (
                    <span className="text-amber-400 font-bold">● YOUR TURN</span>
                  ) : (
                    <span className="text-slate-400">Waiting: {activeNames || '—'}</span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {room.canUndo && room.status === 'playing' && (
                <button
                  type="button"
                  onClick={onUndo}
                  className="h-9 px-2.5 rounded-xl bg-slate-900/90 border border-slate-700 text-xs font-medium text-slate-200 hover:border-amber-400 flex items-center gap-1"
                  title="Undo last move"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Undo</span>
                </button>
              )}
              <button
                type="button"
                onClick={toggleSound}
                className={`w-9 h-9 rounded-xl border flex items-center justify-center transition ${
                  soundOn
                    ? 'bg-slate-900/90 border-slate-700 text-slate-200 hover:border-slate-500'
                    : 'bg-slate-950/80 border-slate-800 text-slate-500'
                }`}
                title={soundOn ? 'Mute tabletop sounds' : 'Enable tabletop sounds'}
                aria-label="Toggle sound"
              >
                {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={toggleHints}
                className={`h-9 px-2.5 rounded-xl border text-xs font-medium flex items-center gap-1 transition ${
                  hintsEnabled
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                    : 'bg-slate-900/90 border-slate-800 text-slate-400'
                }`}
                title="Toggle helpful hints"
                aria-label="Toggle hints"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Hints</span>
              </button>
              <button
                type="button"
                onClick={() => setShowRules(true)}
                className="h-9 px-2.5 rounded-xl bg-slate-900/90 border border-slate-700 hover:border-amber-400 flex items-center gap-1 text-xs font-medium text-slate-200"
                aria-label="Rules"
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Rules</span>
              </button>
              <button
                type="button"
                onClick={() => setShowDrawer(true)}
                className="lg:hidden w-9 h-9 rounded-xl bg-slate-900/90 border border-slate-700 flex items-center justify-center text-slate-300 hover:text-white relative"
                aria-label="Chat & Log"
              >
                <MessageSquare className="w-4 h-4" />
                {room.chat.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400" />
                )}
              </button>
            </div>
          </div>

          {/* Mobile Last Move Ticker */}
          {latestLog && (
            <div className="lg:hidden max-w-7xl mx-auto mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-400">
              <span className="truncate flex items-center gap-1.5">
                <History className="w-3 h-3 text-slate-500 shrink-0" />
                <span className="text-slate-500">Latest:</span>
                <span className="text-slate-200 truncate">{latestLog.summary}</span>
              </span>
              <button
                type="button"
                onClick={() => setShowDrawer(true)}
                className="text-amber-400 hover:text-amber-300 shrink-0 ml-2"
              >
                Log ({room.log.length})
              </button>
            </div>
          )}
        </header>
      )}

      {/* Non-blocking Floating Move Toast on Desktop (non-immersive only; immersive shows it in top bar) */}
      {!isImmersive && toastText && (
        <div className="hidden lg:block fixed bottom-5 left-5 z-30 pointer-events-none">
          <div className="animate-toast-in rounded-2xl bg-slate-900/95 border border-amber-400/40 px-4 py-2 text-xs text-slate-100 shadow-2xl flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>{toastText}</span>
          </div>
        </div>
      )}

      {restarting && (
        <div className="max-w-7xl mx-auto w-full px-3 pt-2">
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/40 px-3 py-2 text-xs text-amber-100 text-center">
            Server updating — reconnecting automatically…
          </div>
        </div>
      )}

      {lastNudge && lastNudge.targetPlayerId === viewerId && (
        <div className="max-w-7xl mx-auto w-full px-3 pt-2">
          <div className="rounded-xl bg-amber-500/20 border border-amber-400/45 px-3 py-2 text-xs text-amber-100 flex items-center justify-between gap-2">
            <span>
              🔔 <strong>{lastNudge.fromPlayerName}</strong> nudged you — it&apos;s your turn!
            </span>
            {onClearNudge && (
              <button type="button" onClick={onClearNudge} className="p-0.5 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {reactions.length > 0 && (
        <div className="fixed bottom-16 right-4 z-40 flex flex-col items-end gap-1.5 pointer-events-none">
          {reactions.slice(-4).map((r) => (
            <div
              key={r.id}
              className="animate-toast-in rounded-full bg-[#141519]/92 border border-white/[0.14] px-3 py-1 text-xs text-zinc-100 shadow-xl flex items-center gap-1.5"
            >
              <span className="text-base leading-none">{r.emoji}</span>
              <span className="font-medium text-zinc-300">{r.playerName}</span>
            </div>
          ))}
        </div>
      )}

      {(socketError || seatActionError) && (
        <div className="max-w-7xl mx-auto w-full px-3 pt-2">
          <div className="rounded-xl bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{socketError ?? seatActionError}</span>
            <button
              type="button"
              onClick={() => {
                onClearError();
                setSeatActionError(null);
              }}
              className="p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {viewerSeat?.botTakeover && !viewerSeat.kicked && room.status === 'playing' && (
        <div className="max-w-7xl mx-auto w-full px-3 pt-2">
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-3 py-2 text-xs text-emerald-100 flex flex-wrap items-center justify-between gap-2">
            <span>A bot is currently playing your seat.</span>
            <button
              type="button"
              disabled={seatActionBusy}
              onClick={() => void runSeatAction(() => api.reclaimSeat(token, room.code))}
              className="px-3 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              Tap to Reclaim Seat
            </button>
          </div>
        </div>
      )}

      {activeKickVote && kickVoteTarget && (
        <div className="max-w-7xl mx-auto w-full px-3 pt-2">
          <div className="rounded-xl bg-rose-950/75 border border-rose-400/45 px-3 py-2 text-xs text-rose-100 flex flex-wrap items-center justify-between gap-2">
            <span>
              Vote to replace <strong>{kickVoteTarget.name}</strong> with a bot:{' '}
              <strong className="font-mono">
                {activeKickVote.voterIds.length}/{activeKickVote.requiredVotes}
              </strong>
            </span>
            <div className="flex items-center gap-1.5">
              {viewerSeat &&
                !viewerSeat.isBot &&
                !viewerSeat.kicked &&
                viewerId !== activeKickVote.targetPlayerId &&
                !activeKickVote.voterIds.includes(viewerId) && (
                  <button
                    type="button"
                    disabled={seatActionBusy}
                    onClick={() =>
                      void runSeatAction(() =>
                        api.voteKick(token, room.code, activeKickVote.targetPlayerId),
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-rose-400 hover:bg-rose-300 text-slate-950 font-semibold text-xs cursor-pointer"
                  >
                    Vote to Replace with Bot
                  </button>
                )}
              {(viewerId === activeKickVote.initiatedBy || isHost) && (
                <button
                  type="button"
                  disabled={seatActionBusy}
                  onClick={() => void runSeatAction(() => api.cancelKickVote(token, room.code))}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-zinc-200 font-medium text-xs cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BGA Two-Column Responsive Arena (or Full-Canvas Immersive Mode) */}
      <main
        className={
          isImmersive
            ? 'flex-1 max-w-[1240px] w-full mx-auto px-3 py-2.5'
            : 'flex-1 max-w-7xl w-full mx-auto px-3 py-3 lg:grid lg:grid-cols-[1fr_320px] lg:gap-4 lg:items-start'
        }
      >
        <div className="min-w-0 space-y-4">
          {room.status === 'finished' && room.scores && (
            <GameOverSheet
              gameName={room.game.name}
              scores={room.scores}
              players={room.players}
              sessionStandings={room.sessionStandings}
              availableGames={availableGames}
              currentGameId={room.game.id}
              isHost={room.hostId === viewerId}
              onRematch={handleRematch}
              onSwitchGame={(gid) => void handleSwitchGame(gid)}
              onBackHome={onBack}
            />
          )}

          {room.view && BoardComponent ? (
            <React.Suspense
              fallback={
                <div className="min-h-[45vh] flex items-center justify-center text-sm text-amber-200/80 font-mono">
                  Loading game table…
                </div>
              }
            >
              <BoardComponent
                view={room.view}
                viewerId={viewerId}
                players={room.players}
                activePlayerIds={room.activePlayerIds}
                isYourTurn={canActNow}
                game={room.game}
                hintsEnabled={hintsEnabled}
                onOpenRules={() => setShowRules(true)}
                onAction={dispatchWithSound}
              />
            </React.Suspense>
          ) : (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center text-sm text-slate-400">
              Loading game table...
            </div>
          )}
        </div>

        {/* Always-on BGA Desktop Sidebar (non-immersive games) */}
        {!isImmersive && (
          <aside className="hidden lg:block sticky top-16">
            {renderSidebarPanel()}
          </aside>
        )}
      </main>

      {/* Rich Tabbed Rules & Icons Modal */}
      {showRules && (
        <div
          onClick={() => setShowRules(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-slate-900 border border-slate-700 p-5 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <GameEmblem gameId={room.game.id} className="w-9 h-9" />
                <div>
                  <h3 className="font-display font-bold text-base text-white">{room.game.name}</h3>
                  <div className="text-[11px] text-slate-400">Rules, Icons & Strategy</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <RichRulesBody gameId={room.game.id} fallbackSummary={room.game.rulesSummary} />
          </div>
        </div>
      )}

      {/* Slide-over Drawer (Mobile always, All viewports in immersive mode) */}
      {showDrawer && (
        <div
          onClick={() => setShowDrawer(false)}
          className={`fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end ${
            isImmersive ? '' : 'lg:hidden'
          }`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-slate-950 border-l border-slate-800 h-full flex flex-col p-4 overflow-y-auto"
          >
            <div className="pb-3 mb-3 border-b border-slate-800 flex items-center justify-between">
              <span className="font-bold text-sm">Table Seats, Log & Chat</span>
              <button
                type="button"
                onClick={() => setShowDrawer(false)}
                className="p-1.5 rounded-xl bg-slate-800 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderSidebarPanel()}
          </div>
        </div>
      )}
    </div>
  );
}
