import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Eye,
  Feather,
  Lock,
  Sparkles,
  Vote,
} from 'lucide-react';
import { CardLightbox } from '../../components/ui/Modal';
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

  const isReveal = view.phase === 'ROUND_REVEAL' || view.phase === 'GAME_OVER';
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
                  ? 'bg-[#1d1f26] border-[#d4b982]/60'
                  : isSt
                    ? 'bg-[#1a1820]/92 border-[#9a84bd]/45'
                    : isMe
                      ? 'bg-[#17191e]/92 border-white/[0.14]'
                      : 'bg-[#141519]/88 border-white/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-1 h-4 rounded-full shrink-0 opacity-85"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-sm shrink-0">{p.avatar}</span>
                  <span className="text-xs font-semibold text-zinc-100 truncate">
                    {p.name}
                    {isMe && <span className="text-zinc-400 ml-1">(You)</span>}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {isReveal && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full font-semibold text-[10px] tabular-nums ${
                        p.lastDelta > 0
                          ? 'bg-[#17211c] text-[#8ec3a6]'
                          : 'bg-white/[0.06] text-zinc-400'
                      }`}
                    >
                      +{p.lastDelta}
                    </span>
                  )}
                  <span className="text-xs font-bold text-[#e6d2a2] tabular-nums">
                    {p.score}/{view.targetScore}
                  </span>
                </div>
              </div>

              <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#d4b982] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                <span
                  className={`font-medium truncate ${
                    isReveal
                      ? isSt
                        ? 'text-[#e6d2a2]'
                        : 'text-zinc-300'
                      : isSt
                        ? 'text-[#d4b982] flex items-center gap-1'
                        : 'text-zinc-400'
                  }`}
                >
                  {isReveal ? (
                    p.lastBreakdown?.reason ?? `+${p.lastDelta} pts`
                  ) : isSt ? (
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
                  ) : (
                    `${p.handCount} cards`
                  )}
                </span>
                {isReveal && isSt && (
                  <span
                    className="inline-flex items-center gap-0.5 text-[9px] font-semibold uppercase tracking-wider text-[#d4b982] shrink-0"
                    title="Storyteller"
                  >
                    <Feather className="w-2.5 h-2.5" />
                    ST
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Dream Stage: Illuminated Clue Banner + Gallery Pool */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#141519]/92 backdrop-blur-md shadow-xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/[0.12] px-2.5 py-1 text-[11px] font-semibold text-zinc-100">
              <Sparkles className="w-3.5 h-3.5 text-[#d4b982]" />
              Round {view.roundNumber}
              <span className="text-zinc-400 font-normal">• {view.deckCount} deck</span>
            </span>
            <span className="text-xs font-medium text-zinc-300">
              Storyteller: {storyteller?.avatar} {storyteller?.name}
            </span>
          </div>

          {view.phase === 'SUBMIT_DECOYS' && (
            <span className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-[#9a84bd]/40 text-[#d4c8e6] text-[11px] font-medium">
              Decoys Locked: {submittedCount}/{nonStCount} ({view.decoysRequired} each)
            </span>
          )}
          {view.phase === 'VOTE' && (
            <span className="px-2.5 py-1 rounded-full bg-white/[0.06] border border-[#d4b982]/40 text-[#e6d2a2] text-[11px] font-medium">
              Secret Votes: {votedCount}/{nonStCount}
            </span>
          )}
        </div>

        {/* Poetic Clue Callout */}
        <div className="rounded-xl border border-white/[0.08] bg-black/30 px-4 py-3 text-center">
          {view.clue ? (
            <div className="space-y-0.5">
              <div className="text-[10px] font-semibold uppercase tracking-widest text-[#d4b982]">
                Storyteller’s Clue
              </div>
              <div className="font-display text-lg sm:text-2xl font-bold text-[#f2ede2]">
                “{view.clue}”
              </div>
            </div>
          ) : (
            <div className="text-sm font-medium text-zinc-400 py-1">
              {isStoryteller
                ? 'Choose a dreamscape below and compose a clue that some—not all—will guess.'
                : `${storyteller?.name ?? 'Storyteller'} is dreaming up a clue…`}
            </div>
          )}
        </div>

        {/* Round Reveal Summary, Breakdown & Next Round */}
        {isReveal && (
          <div className="rounded-xl bg-[#1a1820] border border-[#d4b982]/45 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Crown className="w-5 h-5 text-[#d4b982] shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-zinc-100">
                  {view.roundSummary}
                </span>
              </div>
              {view.phase === 'ROUND_REVEAL' &&
                (isStoryteller && isYourTurn ? (
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'NEXT_ROUND' })}
                    className="px-4 py-2 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs sm:text-sm shadow cursor-pointer shrink-0"
                  >
                    Deal Round {view.roundNumber + 1} →
                  </button>
                ) : (
                  <span className="text-xs text-zinc-400 font-medium shrink-0">
                    Waiting for {storyteller?.name} to deal Round {view.roundNumber + 1}…
                  </span>
                ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 pt-2 border-t border-white/[0.08]">
              {view.players.map((p) => {
                const isSt = p.id === view.storytellerId;
                const b = p.lastBreakdown;
                return (
                  <div
                    key={p.id}
                    className="rounded-lg bg-black/30 border border-white/[0.07] px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-0"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-zinc-100 flex items-center gap-1 truncate">
                        <span className="shrink-0">{p.avatar}</span>
                        <span className="truncate">{p.name}</span>
                        {isSt && (
                          <span className="text-[9px] font-bold uppercase text-[#d4b982] shrink-0">
                            ST
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-zinc-400 truncate">
                        {b
                          ? `${b.reason}`
                          : 'No round points'}
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div
                        className={`text-xs font-bold ${
                          p.lastDelta > 0 ? 'text-[#8ec3a6]' : 'text-zinc-400'
                        }`}
                      >
                        +{p.lastDelta}
                      </div>
                      {b && b.decoyBonus > 0 && (
                        <div className="text-[9px] text-[#c2dce8]">
                          {b.base} + {b.decoyBonus} decoy
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Voting / Revealed Gallery Stage */}
        {view.pool.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#d4b982]" />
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
                        ? 'bg-[#1f1c18] border-[#d4b982]/65'
                        : myPickedVote
                          ? 'bg-[#1c1a22] border-[#9a84bd]/55'
                          : 'bg-black/30 border-white/[0.08]'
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
                        className="w-full h-9 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer"
                      >
                        <Vote className="w-3.5 h-3.5" />
                        Vote #{entry.slotIndex + 1}
                      </button>
                    ) : entry.isYours && view.phase === 'VOTE' ? (
                      <div className="h-9 rounded-xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center gap-1 text-[11px] font-medium text-zinc-400">
                        <Lock className="w-3 h-3" /> Cannot vote own card
                      </div>
                    ) : null}

                    {owner && (
                      <div className="px-1 space-y-1 text-[11px]">
                        <div className="font-semibold text-zinc-100 flex items-center justify-between gap-1">
                          <span className="truncate">
                            {owner.avatar} {owner.name}
                          </span>
                          {isStCard ? (
                            <Crown className="w-3.5 h-3.5 text-[#d4b982] shrink-0" />
                          ) : entry.voterIds.length > 0 ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#1a2430] border border-[#7fa9c4]/40 text-[#c2dce8] text-[9.5px] font-semibold shrink-0 tabular-nums">
                              +{entry.voterIds.length} decoy
                            </span>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap gap-1 min-h-[20px]">
                          {entry.voterIds.length > 0 ? (
                            entry.voterIds.map((vid) => {
                              const vPlayer = view.players.find((p) => p.id === vid);
                              return (
                                <span
                                  key={vid}
                                  className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] border border-white/[0.12] px-1.5 py-0.5 text-[10px] font-medium text-zinc-200"
                                >
                                  {vPlayer?.avatar} {vPlayer?.name}
                                </span>
                              );
                            })
                          ) : (
                            <span className="text-[10px] text-zinc-500">No votes</span>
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
        <div className="rounded-2xl border border-white/[0.08] bg-[#141519]/92 backdrop-blur-md p-3 sm:p-4 space-y-3 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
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
              <span className="text-[11px] text-zinc-500">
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
                  <span className="text-[10px] font-semibold uppercase text-zinc-500">
                    Clue Sparks:
                  </span>
                  {MOOD_SUGGESTIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setClueInput(m)}
                      className="px-2.5 py-0.5 rounded-full bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.10] text-[11px] text-zinc-300 transition cursor-pointer"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                <input
                  type="text"
                  maxLength={120}
                  placeholder="Write a poetic clue, song lyric, or riddle (1–120 chars)…"
                  value={clueInput}
                  onChange={(e) => setClueInput(e.target.value)}
                  className="flex-1 min-w-0 h-11 rounded-xl bg-[#0b0c0f] border border-white/[0.12] px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-white/30"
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
                  className="h-11 px-5 rounded-xl bg-[#f2ede2] hover:bg-white disabled:bg-white/[0.07] disabled:text-zinc-500 text-[#121316] font-semibold text-sm shadow transition flex items-center justify-center gap-2 cursor-pointer"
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
              className="w-full h-11 rounded-xl bg-[#f2ede2] hover:bg-white disabled:bg-white/[0.07] disabled:text-zinc-500 text-[#121316] font-semibold text-sm shadow transition cursor-pointer"
            >
              Submit {selectedIds.length}/{view.decoysRequired} Matching Decoy
              {view.decoysRequired === 1 ? '' : 's'}
            </button>
          )}
        </div>
      )}

      {/* 4. Full-Screen Artwork Lightbox (with quick Vote action when applicable) */}
      <CardLightbox
        open={Boolean(zoomEntry)}
        onClose={() => setZoomEntry(null)}
        ariaLabel={
          zoomEntry && 'slotIndex' in zoomEntry
            ? `Gallery Card #${zoomEntry.slotIndex + 1}`
            : 'Dreamscape Inspection'
        }
        maxWidthClass="max-w-[300px] sm:max-w-[340px]"
        title={
          zoomEntry && 'slotIndex' in zoomEntry
            ? `Gallery Card #${zoomEntry.slotIndex + 1}`
            : 'Dreamscape Inspection'
        }
        footerHint="Tap backdrop or press Esc to close"
      >
        {zoomEntry && (
          <>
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
                  className="w-full h-11 rounded-xl bg-ink hover:bg-white text-obsidian font-semibold text-sm shadow-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Vote className="w-4 h-4" />
                  Vote for Card #{zoomEntry.slotIndex + 1}
                </button>
              )}
          </>
        )}
      </CardLightbox>
    </div>
  );
}

export default DixitBoard;
