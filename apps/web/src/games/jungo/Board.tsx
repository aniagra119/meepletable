import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Flame,
  Hand,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import type { GameBoardProps } from '../types';
import {
  playBambooPlay,
  playJungoShout,
  playLeafSlot,
} from '../../lib/sound';
import {
  JungoCardTile,
  JungoDeckStack,
  type JungoCard,
  type JungoView,
} from './JungoCards';

function beatsTable(len: number, val: number, table: JungoView['table']): boolean {
  if (!table) return len >= 1;
  if (len > table.cards.length) return true;
  if (len === table.cards.length && val > table.declaredValue) return true;
  return false;
}

export function JungoBoard({
  view: rawView,
  viewerId,
  isYourTurn,
  hintsEnabled,
  onAction,
}: GameBoardProps) {
  const view = rawView as JungoView;
  const me = view.players.find((p) => p.id === viewerId);
  const hand = me?.hand ?? [];

  const [rangeStart, setRangeStart] = useState<number | null>(null);
  const [rangeEnd, setRangeEnd] = useState<number | null>(null);
  const [chosenDualVal, setChosenDualVal] = useState<number | null>(null);
  const [beatenInsertPos, setBeatenInsertPos] = useState<number[]>([]);
  const [jungoInsertIdx, setJungoInsertIdx] = useState<number | null>(null);

  const prevEventTextRef = useRef<string | null>(view.lastEvent?.text ?? null);
  const prevPhaseRef = useRef(view.phase);

  // Reset transient selection whenever round, phase, or active player shifts
  useEffect(() => {
    setRangeStart(null);
    setRangeEnd(null);
    setChosenDualVal(null);
    setBeatenInsertPos([]);
    setJungoInsertIdx(null);
  }, [view.roundNumber, view.phase, view.currentPlayerId]);

  // Contextual jungle foley
  useEffect(() => {
    const ev = view.lastEvent;
    if (ev && ev.text !== prevEventTextRef.current) {
      if (ev.kind === 'jungo' || ev.kind === 'clear' || ev.kind === 'round_win') {
        playJungoShout();
      } else if (ev.kind === 'take_beaten' || ev.kind === 'draw') {
        playLeafSlot();
      } else {
        playBambooPlay();
      }
      prevEventTextRef.current = ev.text;
    } else if (view.phase !== prevPhaseRef.current && view.phase === 'RESOLVE_DRAWN') {
      playLeafSlot();
    }
    prevPhaseRef.current = view.phase;
  }, [view.lastEvent, view.phase]);

  const sIdx = rangeStart !== null && rangeEnd !== null ? Math.min(rangeStart, rangeEnd) : null;
  const eIdx = rangeStart !== null && rangeEnd !== null ? Math.max(rangeStart, rangeEnd) : null;
  const slice = sIdx !== null && eIdx !== null ? hand.slice(sIdx, eIdx + 1) : [];

  const commonValues = useMemo(() => {
    if (slice.length === 0) return [];
    return [1, 2, 3, 4, 5, 6, 7, 8].filter((v) => slice.every((c) => c.values.includes(v)));
  }, [slice]);

  const activeDeclared =
    chosenDualVal !== null && commonValues.includes(chosenDualVal)
      ? chosenDualVal
      : (commonValues.find((v) => beatsTable(slice.length, v, view.table)) ??
        commonValues[0] ??
        null);

  const canBeat =
    activeDeclared !== null && beatsTable(slice.length, activeDeclared, view.table);

  // Best playable adjacent combo hint for active hand
  const playableHint = useMemo(() => {
    for (let s = 0; s < hand.length; s++) {
      for (const v of hand[s]!.values) {
        let e = s;
        while (e + 1 < hand.length && hand[e + 1]!.values.includes(v)) e++;
        const len = e - s + 1;
        if (beatsTable(len, v, view.table)) {
          return { start: s, end: e, len, val: v };
        }
      }
    }
    return null;
  }, [hand, view.table]);

  // Smart fixed-order range selection: extending onto non-matching card starts fresh selection cleanly
  const tapHandIndex = (idx: number) => {
    if (view.phase !== 'TURN' || !isYourTurn) return;
    setChosenDualVal(null);

    if (rangeStart === null || rangeEnd === null) {
      setRangeStart(idx);
      setRangeEnd(idx);
      return;
    }
    if (idx === rangeStart && idx === rangeEnd) {
      setRangeStart(null);
      setRangeEnd(null);
      return;
    }

    const lo = Math.min(rangeStart, idx);
    const hi = Math.max(rangeStart, idx);
    const testSlice = hand.slice(lo, hi + 1);
    const sharesVal = [1, 2, 3, 4, 5, 6, 7, 8].some((v) =>
      testSlice.every((c) => c.values.includes(v)),
    );
    if (sharesVal) {
      setRangeStart(lo);
      setRangeEnd(hi);
    } else {
      // Shift cleanly to newly tapped card so user never gets stuck on an incompatible span
      setRangeStart(idx);
      setRangeEnd(idx);
    }
  };

  // Previews for slot insertions
  const beatenRemaining = view.pendingBeaten
    ? view.pendingBeaten.slice(beatenInsertPos.length)
    : [];

  const previewHandWithBeaten = useMemo(() => {
    if (!view.pendingBeaten) return hand;
    const copy = hand.slice();
    for (let i = 0; i < beatenInsertPos.length; i++) {
      copy.splice(beatenInsertPos[i]!, 0, view.pendingBeaten[i]!);
    }
    return copy;
  }, [hand, view.pendingBeaten, beatenInsertPos]);

  const previewWithDrawn = useMemo(() => {
    if (!view.drawnCard || jungoInsertIdx === null) return hand;
    const copy = hand.slice();
    copy.splice(jungoInsertIdx, 0, view.drawnCard);
    return copy;
  }, [hand, view.drawnCard, jungoInsertIdx]);

  // All valid JUNGO combos (including legal subsets) when placing drawn card at a given slot
  const getJungoCombosAt = (insertIdx: number) => {
    if (!view.drawnCard) return [];
    const temp = hand.slice();
    temp.splice(insertIdx, 0, view.drawnCard);
    const seen = new Set<string>();
    const options: Array<{
      insertDrawnAt: number;
      startIndex: number;
      endIndex: number;
      declaredValue: number;
      len: number;
    }> = [];

    for (const v of view.drawnCard.values) {
      let l = insertIdx;
      while (l > 0 && temp[l - 1]!.values.includes(v)) l--;
      let r = insertIdx;
      while (r + 1 < temp.length && temp[r + 1]!.values.includes(v)) r++;
      for (let s = l; s <= insertIdx; s++) {
        for (let e = r; e >= insertIdx; e--) {
          const cnt = e - s + 1;
          if (!beatsTable(cnt, v, view.table)) continue;
          const key = `${s}:${e}:${v}`;
          if (seen.has(key)) continue;
          seen.add(key);
          options.push({
            insertDrawnAt: insertIdx,
            startIndex: s,
            endIndex: e,
            declaredValue: v,
            len: cnt,
          });
        }
      }
    }
    return options.sort((a, b) => b.len - a.len || b.declaredValue - a.declaredValue);
  };

  // Precompute whether inserting drawn card at each slot yields a match or instant JUNGO!
  const drawnSlotBadges = useMemo(() => {
    if (!view.drawnCard || view.phase !== 'RESOLVE_DRAWN' || !isYourTurn) return [];
    return Array.from({ length: hand.length + 1 }, (_, idx) => {
      const combos = getJungoCombosAt(idx);
      if (combos.length > 0) return 'JUNGO';
      const leftMatch =
        idx > 0 && hand[idx - 1]!.values.some((v) => view.drawnCard!.values.includes(v));
      const rightMatch =
        idx < hand.length && hand[idx]!.values.some((v) => view.drawnCard!.values.includes(v));
      return leftMatch || rightMatch ? 'MATCH' : null;
    });
  }, [view.drawnCard, view.phase, isYourTurn, hand, view.table]);

  const soloJungoValues = view.drawnCard
    ? view.drawnCard.values.filter((v) => beatsTable(1, v, view.table))
    : [];

  const activeSeat = view.players.find((p) => p.id === view.currentPlayerId);
  const tableOwner = view.table
    ? view.players.find((p) => p.id === view.table!.ownerId)
    : null;

  const seatGridCols =
    view.players.length <= 2
      ? 'grid-cols-2 max-w-xl mx-auto'
      : view.players.length === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : view.players.length === 4
          ? 'grid-cols-2 sm:grid-cols-4'
          : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5';

  return (
    <div className="max-w-[1240px] mx-auto px-2.5 sm:px-4 py-3 space-y-3 select-none">
      {/* 1. Adaptive 2–5 Seat Canopy Turn Manager */}
      <div className={`grid gap-1.5 sm:gap-2 ${seatGridCols}`}>
        {view.players.map((p) => {
          const isMe = p.id === viewerId;
          const isActive = p.id === view.currentPlayerId && view.phase !== 'GAME_OVER';
          const isTableOwner = view.table?.ownerId === p.id;
          return (
            <div
              key={p.id}
              className={`rounded-xl border px-2.5 py-2 transition backdrop-blur-sm ${
                isActive
                  ? 'bg-[#1d1f26] border-[#d4b982]/60'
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
                  {Array.from({ length: view.targetWins }, (_, i) => (
                    <Trophy
                      key={i}
                      className={`w-3.5 h-3.5 ${
                        i < p.roundWins
                          ? 'text-[#d4b982] fill-[#d4b982]/70'
                          : 'text-white/15'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                <span className="font-medium text-zinc-400">
                  {p.handCount} {p.handCount === 1 ? 'card' : 'cards'}
                </span>
                {isTableOwner && (
                  <span className="px-1.5 py-0.5 rounded bg-white/[0.07] border border-[#d4b982]/35 text-[#e6d2a2] font-semibold">
                    Holds Table
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Center Rainforest Clearing Arena */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#141519]/92 backdrop-blur-md shadow-xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/[0.12] px-2.5 py-1 text-[11px] font-semibold text-zinc-100">
              <Sparkles className="w-3.5 h-3.5 text-[#6fa88b]" />
              Round {view.roundNumber}
              <span className="text-zinc-400 font-normal">
                • First to {view.targetWins}
              </span>
            </span>

            {view.lastEvent && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold border ${
                  view.lastEvent.kind === 'jungo'
                    ? 'bg-[#f2ede2] text-[#121316] border-[#f2ede2]'
                    : view.lastEvent.kind === 'clear'
                      ? 'bg-white/[0.07] text-[#c2dce8] border-[#6da4bd]/40'
                      : 'bg-white/[0.05] text-zinc-300 border-white/[0.10]'
                }`}
              >
                {view.lastEvent.kind === 'jungo' && <Zap className="w-3.5 h-3.5" />}
                {view.lastEvent.text}
              </span>
            )}
          </div>

          {view.table ? (
            <span className="text-xs font-medium text-[#e6d2a2] bg-white/[0.05] border border-[#d4b982]/30 px-2.5 py-1 rounded-full">
              Beat with {view.table.cards.length + 1}+ cards OR {view.table.cards.length}× &gt;{' '}
              {view.table.declaredValue}
            </span>
          ) : (
            <span className="text-xs font-medium text-zinc-400">
              Clearing Open — Lead Any Adjacent Set
            </span>
          )}
        </div>

        {/* Main Clearing: Deck Stack + Table Combo Arena */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8 py-2">
          <JungoDeckStack
            deckCount={view.deckCount}
            discardCount={view.discardCount}
            canDraw={isYourTurn && view.phase === 'TURN' && view.table !== null}
            onDraw={() => onAction({ type: 'DRAW_CARD' })}
            onPass={() => onAction({ type: 'PASS_EMPTY_DECK' })}
          />

          <div className="flex-1 w-full rounded-xl border border-white/[0.08] bg-black/30 p-3 sm:p-4 min-h-[146px] flex flex-col items-center justify-center gap-2">
            {view.table ? (
              <>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-zinc-400">
                    Led by <strong className="text-zinc-100">{tableOwner?.name}</strong>:
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#f2ede2] text-[#121316] font-bold">
                    {view.table.cards.length}× Value {view.table.declaredValue}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {view.table.cards.map((c) => (
                    <JungoCardTile
                      key={c.id}
                      card={c}
                      size="arena"
                      hintsEnabled={hintsEnabled}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="text-center space-y-1 py-4">
                <div className="text-sm font-semibold text-zinc-100">
                  {isYourTurn
                    ? 'Table is clear! Select any adjacent matching card(s) below to lead.'
                    : `Waiting for ${activeSeat?.name ?? 'Leader'} to open with a set…`}
                </div>
                {hintsEnabled && (
                  <div className="text-[11px] text-zinc-400">
                    Tip: Lead weak low sets or long multi-card combos to empty your fixed hand faster!
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Contextual Action Docks (Resolve Beaten / Resolve Drawn / Round End) */}
      {view.phase === 'ROUND_END' && (
        <div className="rounded-2xl border border-[#d4b982]/45 bg-[#16181d]/96 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xl">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-[#d4b982] shrink-0" />
            <div>
              <div className="font-display font-bold text-base text-zinc-100">
                {view.players.find((p) => p.id === view.roundWinnerId)?.name} Emptied Their Hand!
              </div>
              <div className="text-xs text-zinc-400">
                Round {view.roundNumber} complete — first to {view.targetWins} wins takes the match.
              </div>
            </div>
          </div>
          {isYourTurn ? (
            <button
              type="button"
              onClick={() => onAction({ type: 'START_NEXT_ROUND' })}
              className="px-5 py-2.5 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-sm shadow cursor-pointer"
            >
              Deal Round {view.roundNumber + 1} →
            </button>
          ) : (
            <span className="text-xs text-zinc-400 font-medium">
              Waiting for {activeSeat?.name} to deal next round…
            </span>
          )}
        </div>
      )}

      {view.phase === 'RESOLVE_BEATEN' && isYourTurn && view.pendingBeaten && (
        <div className="rounded-2xl border border-[#6da4bd]/45 bg-[#16181d]/96 p-3.5 sm:p-4 space-y-3 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-zinc-100 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#6da4bd]" />
                You Overplayed the Table! What Should Happen to the Beaten Cards?
              </div>
              <div className="text-xs text-zinc-400">
                Discard them cleanly, or click <strong>+</strong> slots in your hand below to tuck
                them next to matching numbers.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onAction({ type: 'DISCARD_BEATEN' })}
                className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-100 font-semibold text-xs flex items-center gap-1.5 border border-white/[0.12] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Discard Beaten
              </button>
              {beatenInsertPos.length === view.pendingBeaten.length && (
                <button
                  type="button"
                  onClick={() => onAction({ type: 'TAKE_BEATEN', insertPositions: beatenInsertPos })}
                  className="px-4 py-2 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  Confirm {beatenInsertPos.length} Insertions
                </button>
              )}
              {beatenInsertPos.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBeatenInsertPos([])}
                  className="px-2.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {beatenRemaining.map((c, idx) => (
              <JungoCardTile
                key={c.id}
                card={c}
                size="compact"
                badge={idx === 0 ? 'NEXT SLOT' : undefined}
                hintsEnabled={false}
              />
            ))}
            {beatenRemaining.length === 0 && (
              <span className="text-xs font-semibold text-[#8ec3a6]">
                All beaten cards staged — press &ldquo;Confirm Insertions&rdquo; above!
              </span>
            )}
          </div>
        </div>
      )}

      {view.phase === 'RESOLVE_DRAWN' && isYourTurn && view.drawnCard && (
        <div className="rounded-2xl border border-[#d4b982]/45 bg-[#16181d]/96 p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xl">
          <div className="flex items-center gap-3">
            <JungoCardTile card={view.drawnCard} size="compact" badge="DRAWN" hintsEnabled={hintsEnabled} />
            <div className="space-y-1">
              <div className="text-sm font-semibold text-zinc-100">
                Drawn Card — Keep, Discard, or Call JUNGO!
              </div>
              <div className="text-xs text-zinc-400">
                Tap a highlighted <strong>+</strong> slot in your hand below to preview inserting it, or
                discard straight away.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onAction({ type: 'DISCARD_DRAWN' })}
              className="px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-100 font-semibold text-xs flex items-center gap-1.5 border border-white/[0.12] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Discard Drawn
            </button>

            {soloJungoValues.map((v) => (
              <button
                key={`solo-${v}`}
                type="button"
                onClick={() =>
                  onAction({
                    type: 'PLAY_JUNGO',
                    insertDrawnAt: -1,
                    startIndex: 0,
                    endIndex: 0,
                    declaredValue: v,
                  })
                }
                className="px-4 py-2 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs flex items-center gap-1.5 shadow cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" />
                JUNGO! Solo {v}
              </button>
            ))}

            {jungoInsertIdx !== null && (
              <>
                <button
                  type="button"
                  onClick={() => onAction({ type: 'INSERT_DRAWN', index: jungoInsertIdx })}
                  className="px-4 py-2 rounded-xl bg-[#2a5440] hover:bg-[#33664e] text-[#f5f1e8] font-semibold text-xs flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Hand className="w-3.5 h-3.5" />
                  Keep at Slot #{jungoInsertIdx + 1}
                </button>
                {getJungoCombosAt(jungoInsertIdx).map((j) => (
                  <button
                    key={`jungo-${j.declaredValue}-${j.startIndex}-${j.endIndex}`}
                    type="button"
                    onClick={() =>
                      onAction({
                        type: 'PLAY_JUNGO',
                        insertDrawnAt: j.insertDrawnAt,
                        startIndex: j.startIndex,
                        endIndex: j.endIndex,
                        declaredValue: j.declaredValue,
                      })
                    }
                    className="px-4 py-2 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs flex items-center gap-1.5 shadow cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    JUNGO! {j.len}× {j.declaredValue}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setJungoInsertIdx(null)}
                  className="px-2.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Pick Another Slot
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 4. Fixed-Order Hand Dock */}
      {me && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#141519]/92 backdrop-blur-md p-3 sm:p-4 space-y-2.5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Your Hand ({hand.length}) — Order Locked
              </span>
              {sIdx !== null && eIdx !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setRangeStart(null);
                    setRangeEnd(null);
                    setChosenDualVal(null);
                  }}
                  className="text-[11px] font-medium text-zinc-400 hover:text-zinc-100 underline cursor-pointer"
                >
                  Clear Selection
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {hintsEnabled && isYourTurn && view.phase === 'TURN' && playableHint && (
                <button
                  type="button"
                  onClick={() => {
                    setRangeStart(playableHint.start);
                    setRangeEnd(playableHint.end);
                    setChosenDualVal(playableHint.val);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/[0.12] text-[11px] font-medium text-zinc-200 hover:bg-white/[0.12] transition cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[#d4b982]" />
                  Spot {playableHint.len}× {playableHint.val}
                </button>
              )}
              <span className="text-[11px] text-zinc-500">
                {hintsEnabled ? 'Tap adjacent matching cards or ↻ for tips' : ''}
              </span>
            </div>
          </div>

          {/* Horizontal Hand Strip (scrollable when 10+ cards cleanly without breaking page overflow) */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto py-2 px-1">
            {(view.phase === 'RESOLVE_BEATEN'
              ? previewHandWithBeaten
              : jungoInsertIdx !== null
                ? previewWithDrawn
                : hand
            ).map((card: JungoCard, idx: number) => {
              const showInsertBefore =
                isYourTurn &&
                ((view.phase === 'RESOLVE_BEATEN' && beatenRemaining.length > 0) ||
                  (view.phase === 'RESOLVE_DRAWN' && jungoInsertIdx === null));
              const slotHint =
                view.phase === 'RESOLVE_DRAWN' ? drawnSlotBadges[idx] ?? null : null;

              const isSelected =
                view.phase === 'TURN' &&
                sIdx !== null &&
                eIdx !== null &&
                idx >= sIdx &&
                idx <= eIdx;
              const isHinted =
                hintsEnabled &&
                isYourTurn &&
                view.phase === 'TURN' &&
                playableHint !== null &&
                idx >= playableHint.start &&
                idx <= playableHint.end;

              return (
                <React.Fragment key={`${card.id}-${idx}`}>
                  {showInsertBefore && (
                    <button
                      type="button"
                      onClick={() => {
                        if (view.phase === 'RESOLVE_BEATEN') {
                          setBeatenInsertPos([...beatenInsertPos, idx]);
                        } else {
                          setJungoInsertIdx(idx);
                        }
                      }}
                      title={`Insert at position #${idx + 1}`}
                      className={`w-8 h-[106px] sm:h-[120px] rounded-xl border border-dashed flex flex-col items-center justify-center shrink-0 transition cursor-pointer ${
                        slotHint === 'JUNGO'
                          ? 'border-[#d4b982] bg-white/[0.08] text-[#e6d2a2] hover:bg-white/[0.14]'
                          : slotHint === 'MATCH'
                            ? 'border-[#6fa88b] bg-white/[0.06] text-[#8ec3a6] hover:bg-white/[0.12]'
                            : 'border-white/[0.18] bg-white/[0.03] text-zinc-400 hover:border-white/35 hover:text-zinc-200'
                      }`}
                    >
                      <span className="font-black text-base leading-none">+</span>
                      {hintsEnabled && slotHint && (
                        <span className="mt-1 text-[8px] font-black uppercase tracking-tighter">
                          {slotHint === 'JUNGO' ? '⚡' : '★'}
                        </span>
                      )}
                    </button>
                  )}

                  <JungoCardTile
                    card={card}
                    size="hand"
                    selected={isSelected}
                    highlighted={isHinted && !isSelected}
                    hintsEnabled={hintsEnabled}
                    badge={
                      jungoInsertIdx === idx && view.phase === 'RESOLVE_DRAWN'
                        ? 'STAGED'
                        : undefined
                    }
                    onClick={
                      view.phase === 'TURN' && isYourTurn
                        ? () => tapHandIndex(idx)
                        : undefined
                    }
                  />
                </React.Fragment>
              );
            })}

            {isYourTurn &&
              ((view.phase === 'RESOLVE_BEATEN' && beatenRemaining.length > 0) ||
                (view.phase === 'RESOLVE_DRAWN' && jungoInsertIdx === null)) && (
                <button
                  type="button"
                  onClick={() => {
                    if (view.phase === 'RESOLVE_BEATEN') {
                      setBeatenInsertPos([...beatenInsertPos, previewHandWithBeaten.length]);
                    } else {
                      setJungoInsertIdx(hand.length);
                    }
                  }}
                  title="Insert at end of hand"
                  className={`w-8 h-[106px] sm:h-[120px] rounded-xl border border-dashed flex flex-col items-center justify-center shrink-0 transition cursor-pointer ${
                    drawnSlotBadges[hand.length] === 'JUNGO'
                      ? 'border-[#d4b982] bg-white/[0.08] text-[#e6d2a2]'
                      : drawnSlotBadges[hand.length] === 'MATCH'
                        ? 'border-[#6fa88b] bg-white/[0.06] text-[#8ec3a6]'
                        : 'border-white/[0.18] bg-white/[0.03] text-zinc-400 hover:border-white/35 hover:text-zinc-200'
                  }`}
                >
                  <span className="font-black text-base leading-none">+</span>
                  {hintsEnabled && drawnSlotBadges[hand.length] && (
                    <span className="mt-1 text-[8px] font-black">
                      {drawnSlotBadges[hand.length] === 'JUNGO' ? '⚡' : '★'}
                    </span>
                  )}
                </button>
              )}
          </div>

          {/* TURN Action Controls */}
          {view.phase === 'TURN' && isYourTurn && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {commonValues.length > 1 && (
                <div className="flex items-center gap-1.5 mr-1">
                  <span className="text-xs font-medium text-zinc-400">Declare Value:</span>
                  {commonValues.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setChosenDualVal(v)}
                      className={`h-9 px-3 rounded-xl font-display font-bold text-sm transition cursor-pointer ${
                        activeDeclared === v
                          ? 'bg-[#f2ede2] text-[#121316] shadow'
                          : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                      }`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                disabled={!canBeat || sIdx === null || eIdx === null || activeDeclared === null}
                onClick={() => {
                  if (sIdx !== null && eIdx !== null && activeDeclared !== null) {
                    onAction({
                      type: 'PLAY_COMBO',
                      startIndex: sIdx,
                      endIndex: eIdx,
                      declaredValue: activeDeclared,
                    });
                  }
                }}
                className="flex-1 min-w-[180px] h-11 px-4 rounded-xl bg-[#f2ede2] hover:bg-white disabled:bg-white/[0.07] disabled:text-zinc-500 text-[#121316] font-semibold text-sm shadow transition cursor-pointer"
              >
                {canBeat && activeDeclared !== null
                  ? `Play ${slice.length}× Value ${activeDeclared}`
                  : sIdx !== null
                    ? 'Selection Cannot Beat Table'
                    : 'Tap Adjacent Matching Cards to Play'}
              </button>

              {view.table !== null &&
                (view.deckCount + view.discardCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'DRAW_CARD' })}
                    className="h-11 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-zinc-200 font-semibold text-sm transition cursor-pointer"
                  >
                    Pass &amp; Draw
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'PASS_EMPTY_DECK' })}
                    className="h-11 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-zinc-200 font-semibold text-sm cursor-pointer"
                  >
                    Pass (Empty Deck)
                  </button>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default JungoBoard;
