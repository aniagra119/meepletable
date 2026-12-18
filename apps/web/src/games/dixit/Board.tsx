import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Eye,
  Feather,
  Lock,
  Sparkles,
  Vote,
  X,
} from 'lucide-react';
import type { GameBoardProps } from '../types';
import {
  playCardSnap,
  playDreamReveal,
  playHarpClue,
  playVoteToken,
} from '../../lib/sound';
import { DixitCardArt, type DixitCardData } from './DixitCardArt';

interface DixitRoundBreakdown {
  base: number;
  decoyBonus: number;
  reason: string;
}

interface DixitPoolEntryView {
  slotIndex: number;
  card: DixitCardData;
  isYours: boolean;
  ownerId: string | null;
  voterIds: string[];
}

interface DixitView {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    handCount: number;
    hand: DixitCardData[] | null;
    score: number;
    lastDelta: number;
    lastBreakdown: DixitRoundBreakdown | null;
    hasSubmitted: boolean;
    hasVoted: boolean;
  }>;
  storytellerId: string;
  roundNumber: number;
  targetScore: number;
  phase: 'STORYTELLER_CLUE' | 'SUBMIT_DECOYS' | 'VOTE' | 'ROUND_REVEAL' | 'GAME_OVER';
  decoysRequired: number;
  deckCount: number;
  clue: string | null;
  mySubmittedIds: string[];
  myVotedSlot: number | null;
  pool: DixitPoolEntryView[];
  roundSummary: string | null;
}

const MOOD_SUGGESTIONS = [
  'A quiet promise',
  'Between two worlds',
  'Echoes of childhood',
  'Before the storm',
];

export function DixitBoard({
  view: rawView,
  viewerId,
  isYourTurn,
  hintsEnabled,
  onAction,
}: GameBoardProps) {
  const view = rawView as DixitView;
  const me = view.players.find((p) => p.id === viewerId);
  const storyteller = view.players.find((p) => p.id === view.storytellerId);
  const isStoryteller = viewerId === view.storytellerId;

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [clueInput, setClueInput] = useState('');
  const [zoomEntry, setZoomEntry] = useState<DixitPoolEntryView | { card: DixitCardData } | null>(
    null,
  );

  const prevPhaseRef = useRef(view.phase);
  const prevVoteRef = useRef<number | null>(view.myVotedSlot);

  useEffect(() => {
    setSelectedIds([]);
    setClueInput('');
    setZoomEntry(null);
  }, [view.roundNumber, view.phase]);

  // Contextual dream-theater foley
  useEffect(() => {
    if (view.phase !== prevPhaseRef.current) {
      if (view.phase === 'SUBMIT_DECOYS' && view.clue) {
        playHarpClue();
      } else if (view.phase === 'VOTE') {
        playCardSnap();
      } else if (view.phase === 'ROUND_REVEAL') {
        playDreamReveal();
      }
      prevPhaseRef.current = view.phase;
    }
    if (view.myVotedSlot !== null && view.myVotedSlot !== prevVoteRef.current) {
      playVoteToken();
    }
    prevVoteRef.current = view.myVotedSlot;
  }, [view.phase, view.clue, view.myVotedSlot]);

  const toggleHandCard = (id: string, limit: number) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((x) => x !== id));
    } else if (limit === 1) {
      setSelectedIds([id]);
    } else if (selectedIds.length < limit) {
      setSelectedIds([...selectedIds, id]);
    }
  };

  // Adaptive 3–8 Seat Scoring Track & Turn Manager
  const seatGridCols =
    view.players.length <= 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : view.players.length === 4
        ? 'grid-cols-2 sm:grid-cols-4'
        : view.players.length <= 6
          ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6'
          : 'grid-cols-2 sm:grid-cols-4 xl:grid-cols-8';

  const poolGridCols =
    view.pool.length <= 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : view.pool.length <= 6
        ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
        : 'grid-cols-2 sm:grid-cols-4';

  const submittedCount = view.players.filter(
    (p) => p.id !== view.storytellerId && p.hasSubmitted,
  ).length;
  const nonStCount = view.players.length - 1;
  const votedCount = view.players.filter(
    (p) => p.id !== view.storytellerId && p.hasVoted,
  ).length;

  return (
    <div className="max-w-[1240px] mx-auto px-2.5 sm:px-4 py-3 space-y-3 select-none">
      {/* 1. Adaptive 3–8 Seat Scoring Track & Turn Manager */}
      <div className={`grid gap-1.5 sm:gap-2 ${seatGridCols}`}>
        {view.players.map((p) => {
          const isSt = p.id === view.storytellerId;
          const isMe = p.id === viewerId;
          const isWaitingOn =
            view.phase === 'STORYTELLER_CLUE'
              ? isSt
              : view.phase === 'SUBMIT_DECOYS'
                ? !isSt && !p.hasSubmitted
                : view.phase === 'VOTE'
                  ? !isSt && !p.hasVoted
                  : view.phase === 'ROUND_REVEAL'
                    ? isSt
                    : false;
          const pct = Math.min(100, Math.round((p.score / view.targetScore) * 100));

          return (
            <div
              key={p.id}
              className={`rounded-xl border px-2.5 py-2 transition backdrop-blur-sm ${
                isWaitingOn
                  ? 'bg-gradient-to-br from-purple-950/90 via-[#2a124a]/90 to-[#130824]/95 border-amber-300/80 shadow-[0_0_16px_rgba(192,132,252,0.3)]'
                  : isSt
                    ? 'bg-[#24103e]/88 border-purple-400/50'
                    : isMe
                      ? 'bg-[#1a0d2e]/88 border-purple-300/35'
                      : 'bg-[#120820]/82 border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-1 h-4 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-sm shrink-0">{p.avatar}</span>
                  <span className="text-xs font-bold text-purple-50 truncate">
                    {p.name}
                    {isMe && <span className="text-amber-300/90 ml-1">(You)</span>}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {view.phase === 'ROUND_REVEAL' && p.lastDelta > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-300 font-black text-[10px]">
                      +{p.lastDelta}
                    </span>
                  )}
                  <span className="text-xs font-black text-amber-300 tabular-nums">
                    {p.score}/{view.targetScore}
                  </span>
                </div>
              </div>

              <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-purple-400 via-fuchsia-400 to-amber-300 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                <span
                  className={`font-bold ${
                    isSt ? 'text-amber-300 flex items-center gap-1' : 'text-purple-200/75'
                  }`}
                >
                  {isSt ? (
                    <>
                      <Feather className="w-2.5 h-2.5" />
                      Storyteller
                    </>
                  ) : view.phase === 'SUBMIT_DECOYS' ? (
                    p.hasSubmitted ? (
                      '✓ Decoy in'
                    ) : (
                      'Picking decoy…'
                    )
                  ) : view.phase === 'VOTE' ? (
                    p.hasVoted ? (
                      '✓ Voted'
                    ) : (
                      'Voting…'
                    )
                  ) : view.phase === 'ROUND_REVEAL' ? (
                    p.lastBreakdown?.reason ?? `+${p.lastDelta} pts`
                  ) : (
                    `${p.handCount} cards`
                  )}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Dream Stage: Illuminated Clue Banner + Gallery Pool */}
      <div className="rounded-2xl border border-purple-300/20 bg-[#110622]/84 backdrop-blur-md shadow-2xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-300/10 pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-950/90 border border-purple-400/45 px-2.5 py-1 text-[11px] font-black text-purple-200">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              Round {view.roundNumber}
              <span className="text-purple-200/70 font-semibold">• {view.deckCount} deck</span>
            </span>
            <span className="text-xs font-bold text-amber-200/90">
              Storyteller: {storyteller?.avatar} {storyteller?.name}
            </span>
          </div>

          {view.phase === 'SUBMIT_DECOYS' && (
            <span className="px-2.5 py-1 rounded-full bg-fuchsia-500/20 border border-fuchsia-300/40 text-fuchsia-200 text-[11px] font-bold">
              Decoys Locked: {submittedCount}/{nonStCount} ({view.decoysRequired} each)
            </span>
          )}
          {view.phase === 'VOTE' && (
            <span className="px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-200 text-[11px] font-bold">
              Secret Votes: {votedCount}/{nonStCount}
            </span>
          )}
        </div>

        {/* Poetic Clue Callout */}
        <div className="rounded-xl border border-amber-300/25 bg-gradient-to-r from-[#1d0b36]/90 via-[#2a104a]/90 to-[#1d0b36]/90 px-4 py-3 text-center">
          {view.clue ? (
            <div className="space-y-0.5">
              <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300/75">
                Storyteller’s Clue
              </div>
              <div className="font-display text-lg sm:text-2xl font-black text-amber-50">
                “{view.clue}”
              </div>
            </div>
          ) : (
            <div className="text-sm font-medium text-purple-200/80 py-1">
              {isStoryteller
                ? 'Choose a dreamscape below and compose a clue that some—not all—will guess.'
                : `${storyteller?.name ?? 'Storyteller'} is dreaming up a clue…`}
            </div>
          )}
        </div>

        {/* Round Reveal Summary & Next Round */}
        {view.phase === 'ROUND_REVEAL' && (
          <div className="rounded-xl bg-amber-400/15 border border-amber-300/50 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-amber-300 shrink-0" />
              <span className="text-xs sm:text-sm font-bold text-amber-100">
                {view.roundSummary}
              </span>
            </div>
            {isStoryteller && isYourTurn ? (
              <button
                type="button"
                onClick={() => onAction({ type: 'NEXT_ROUND' })}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm shadow-lg"
              >
                Deal Round {view.roundNumber + 1} →
              </button>
            ) : (
              <span className="text-xs text-amber-200/80 font-semibold">
                Waiting for {storyteller?.name} to deal Round {view.roundNumber + 1}…
              </span>
            )}
          </div>
        )}

        {/* Voting / Revealed Gallery Stage */}
        {view.pool.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wider text-purple-200/80 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-amber-300" />
                {view.phase === 'VOTE'
                  ? isStoryteller
                    ? 'Gallery Revealed — Players Are Voting Secretly'
                    : me?.hasVoted
                      ? `You voted for Card #${(view.myVotedSlot ?? 0) + 1} — waiting on others`
                      : 'Vote for the Storyteller’s Card (tap card to inspect)'
                  : 'Gallery Reveal & Votes'}
              </span>
            </div>

            <div className={`grid gap-3 ${poolGridCols}`}>
              {view.pool.map((entry) => {
                const canVote =
                  view.phase === 'VOTE' &&
                  isYourTurn &&
                  !isStoryteller &&
                  !me?.hasVoted &&
                  !entry.isYours;
                const myPickedVote = view.phase === 'VOTE' && view.myVotedSlot === entry.slotIndex;
                const owner = entry.ownerId
                  ? view.players.find((p) => p.id === entry.ownerId)
                  : null;
                const isStCard = entry.ownerId !== null && entry.ownerId === view.storytellerId;

                return (
                  <div
                    key={entry.slotIndex}
                    className={`rounded-2xl p-2 border space-y-2 transition ${
                      isStCard
                        ? 'bg-amber-400/15 border-amber-300/80 shadow-[0_0_22px_rgba(251,191,36,0.3)]'
                        : myPickedVote
                          ? 'bg-purple-500/20 border-purple-300'
                          : 'bg-black/35 border-white/10'
                    }`}
                  >
                    <DixitCardArt
                      card={entry.card}
                      slotBadge={`#${entry.slotIndex + 1}`}
                      storytellerHalo={isStCard}
                      statusTag={
                        isStCard
                          ? '★ Storyteller Card'
                          : myPickedVote
                            ? '✓ Your Vote'
                            : entry.isYours && view.phase === 'VOTE'
                              ? 'Your Card'
                              : undefined
                      }
                      hintsEnabled={hintsEnabled}
                      onClick={() => setZoomEntry(entry)}
                      onZoom={() => setZoomEntry(entry)}
                    />

                    {canVote ? (
                      <button
                        type="button"
                        onClick={() =>
                          onAction({ type: 'SUBMIT_VOTE', slotIndex: entry.slotIndex })
                        }
                        className="w-full h-9 rounded-xl bg-gradient-to-r from-purple-500 to-fuchsia-500 hover:from-purple-400 hover:to-fuchsia-400 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow"
                      >
                        <Vote className="w-3.5 h-3.5" />
                        Vote #{entry.slotIndex + 1}
                      </button>
                    ) : entry.isYours && view.phase === 'VOTE' ? (
                      <div className="h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center gap-1 text-[11px] font-semibold text-purple-200/70">
                        <Lock className="w-3 h-3" /> Cannot vote own card
                      </div>
                    ) : null}

                    {owner && (
                      <div className="px-1 space-y-1 text-[11px]">
                        <div className="font-bold text-purple-50 flex items-center justify-between gap-1">
                          <span className="truncate">
                            {owner.avatar} {owner.name}
                          </span>
                          {isStCard && (
                            <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1 min-h-[20px]">
                          {entry.voterIds.length > 0 ? (
                            entry.voterIds.map((vid) => {
                              const vPlayer = view.players.find((p) => p.id === vid);
                              return (
                                <span
                                  key={vid}
                                  className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-100"
                                >
                                  {vPlayer?.avatar} {vPlayer?.name}
                                </span>
                              );
                            })
                          ) : (
                            <span className="text-[10px] text-purple-200/50">No votes</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 3. Private Dreamer Hand Tray */}
      {me?.hand && (view.phase === 'STORYTELLER_CLUE' || view.phase === 'SUBMIT_DECOYS') && (
        <div className="rounded-2xl border border-purple-200/15 bg-[#0f051e]/88 backdrop-blur-md p-3 sm:p-4 space-y-3 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-black uppercase tracking-wider text-purple-200">
              {view.phase === 'STORYTELLER_CLUE'
                ? isStoryteller
                  ? `Select 1 Card & Write Your Clue (${me.hand.length} cards)`
                  : `Your Hand (${me.hand.length}) — Waiting for Storyteller`
                : isStoryteller
                  ? `Your Hand — Waiting for ${nonStCount - submittedCount} More Decoy${
                      nonStCount - submittedCount === 1 ? '' : 's'
                    }`
                  : me.hasSubmitted
                    ? `Decoys Locked! Waiting for ${nonStCount - submittedCount} More`
                    : `Select ${view.decoysRequired} Decoy Card${
                        view.decoysRequired === 1 ? '' : 's'
                      } Matching “${view.clue}”`}
            </span>
            {hintsEnabled && (
              <span className="text-[11px] text-purple-200/70">
                Tap ↻ for scoring rules • Tap expand icon to inspect closely
              </span>
            )}
          </div>

          <div
            className={`grid gap-2.5 ${
              me.hand.length === 7
                ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'
                : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
            }`}
          >
            {me.hand.map((card) => {
              const interactive =
                isYourTurn &&
                ((view.phase === 'STORYTELLER_CLUE' && isStoryteller) ||
                  (view.phase === 'SUBMIT_DECOYS' && !isStoryteller && !me.hasSubmitted));
              const limit = view.phase === 'SUBMIT_DECOYS' ? view.decoysRequired : 1;
              const isSelected = selectedIds.includes(card.id);
              const isSubmitted = view.mySubmittedIds.includes(card.id);

              return (
                <DixitCardArt
                  key={card.id}
                  card={card}
                  selected={isSelected}
                  statusTag={isSubmitted ? '✓ Submitted' : isSelected ? 'Selected' : undefined}
                  hintsEnabled={hintsEnabled}
                  disabled={!interactive}
                  onClick={interactive ? () => toggleHandCard(card.id, limit) : undefined}
                  onZoom={() => setZoomEntry({ card })}
                />
              );
            })}
          </div>

          {view.phase === 'STORYTELLER_CLUE' && isStoryteller && isYourTurn && (
            <div className="space-y-2 pt-1">
              {hintsEnabled && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase text-purple-300/75">
                    Clue Sparks:
                  </span>
                  {MOOD_SUGGESTIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setClueInput(m)}
                      className="px-2 py-0.5 rounded-full bg-white/5 hover:bg-purple-400/20 border border-white/15 text-[11px] text-purple-100 transition"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  maxLength={120}
                  placeholder="Write a poetic clue, song lyric, or riddle (1–120 chars)…"
                  value={clueInput}
                  onChange={(e) => setClueInput(e.target.value)}
                  className="flex-1 h-11 rounded-xl bg-[#090312] border border-purple-300/30 px-3 text-sm text-white placeholder:text-purple-200/40"
                />
                <button
                  type="button"
                  disabled={selectedIds.length !== 1 || !clueInput.trim()}
                  onClick={() => {
                    onAction({
                      type: 'SUBMIT_STORYTELLER_CLUE',
                      cardId: selectedIds[0],
                      clue: clueInput.trim(),
                    });
                  }}
                  className="h-11 px-5 rounded-xl bg-gradient-to-r from-amber-400 to-purple-400 hover:from-amber-300 hover:to-purple-300 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-black text-sm shadow-lg transition flex items-center justify-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  Submit Card &amp; Clue
                </button>
              </div>
            </div>
          )}

          {view.phase === 'SUBMIT_DECOYS' && !isStoryteller && !me.hasSubmitted && isYourTurn && (
            <button
              type="button"
              disabled={selectedIds.length !== view.decoysRequired}
              onClick={() => onAction({ type: 'SUBMIT_DECOYS', cardIds: selectedIds })}
              className="w-full h-11 rounded-xl bg-gradient-to-r from-fuchsia-500 to-purple-500 hover:from-fuchsia-400 hover:to-purple-400 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-white font-black text-sm shadow-lg transition"
            >
              Submit {selectedIds.length}/{view.decoysRequired} Matching Decoy
              {view.decoysRequired === 1 ? '' : 's'}
            </button>
          )}
        </div>
      )}

      {/* 4. Full-Screen Artwork Lightbox (with quick Vote action when applicable) */}
      {zoomEntry && (
        <div
          onClick={() => setZoomEntry(null)}
          className="fixed inset-0 z-50 bg-black/88 backdrop-blur-sm flex flex-col items-center justify-center p-4 sm:p-6 gap-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[300px] sm:max-w-[340px] space-y-3"
          >
            <div className="flex items-center justify-between text-xs text-amber-200 font-bold">
              {'slotIndex' in zoomEntry ? (
                <span>Gallery Card #{zoomEntry.slotIndex + 1}</span>
              ) : (
                <span>Dreamscape Inspection</span>
              )}
              <button
                type="button"
                onClick={() => setZoomEntry(null)}
                aria-label="Close inspection"
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <DixitCardArt
              card={zoomEntry.card}
              flippable={false}
              hintsEnabled={false}
              className="shadow-2xl"
            />

            {'slotIndex' in zoomEntry &&
              view.phase === 'VOTE' &&
              isYourTurn &&
              !isStoryteller &&
              !me?.hasVoted &&
              !zoomEntry.isYours && (
                <button
                  type="button"
                  onClick={() => {
                    onAction({ type: 'SUBMIT_VOTE', slotIndex: zoomEntry.slotIndex });
                    setZoomEntry(null);
                  }}
                  className="w-full h-11 rounded-xl bg-gradient-to-r from-purple-500 to-fuchsia-500 hover:from-purple-400 hover:to-fuchsia-400 text-white font-black text-sm shadow-xl flex items-center justify-center gap-2"
                >
                  <Vote className="w-4 h-4" />
                  Vote for Card #{zoomEntry.slotIndex + 1}
                </button>
              )}
          </div>
          <span className="text-xs text-purple-200/70">Tap backdrop to close</span>
        </div>
      )}
    </div>
  );
}

export default DixitBoard;
