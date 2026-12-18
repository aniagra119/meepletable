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
                  ? 'bg-gradient-to-br from-emerald-950/90 via-[#0d2b1f]/90 to-[#06150e]/95 border-emerald-400/80 shadow-[0_0_16px_rgba(16,185,129,0.28)]'
                  : isMe
                    ? 'bg-[#0b1f17]/88 border-emerald-300/35'
                    : 'bg-[#07140e]/82 border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-1 h-4 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-sm shrink-0">{p.avatar}</span>
                  <span className="text-xs font-bold text-emerald-50 truncate">
                    {p.name}
                    {isMe && <span className="text-emerald-300/90 ml-1">(You)</span>}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {Array.from({ length: view.targetWins }, (_, i) => (
                    <Trophy
                      key={i}
                      className={`w-3.5 h-3.5 ${
                        i < p.roundWins
                          ? 'text-amber-300 fill-amber-300/80'
                          : 'text-emerald-100/20'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                <span className="font-bold text-emerald-200/85">
                  {p.handCount} {p.handCount === 1 ? 'card' : 'cards'}
                </span>
                {isTableOwner && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/40 text-amber-200 font-bold">
                    Holds Table
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Center Rainforest Clearing Arena */}
      <div className="rounded-2xl border border-emerald-300/15 bg-[#07140e]/82 backdrop-blur-md shadow-2xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-300/10 pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/90 border border-emerald-400/40 px-2.5 py-1 text-[11px] font-black text-emerald-200">
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              Round {view.roundNumber}
              <span className="text-emerald-200/70 font-semibold">
                • First to {view.targetWins}
              </span>
            </span>

            {view.lastEvent && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
                  view.lastEvent.kind === 'jungo'
                    ? 'bg-amber-400 text-slate-950 border-amber-200 animate-pulse'
                    : view.lastEvent.kind === 'clear'
                      ? 'bg-sky-400/20 text-sky-200 border-sky-300/40'
                      : 'bg-white/5 text-emerald-100/85 border-white/10'
                }`}
              >
                {view.lastEvent.kind === 'jungo' && <Zap className="w-3.5 h-3.5" />}
                {view.lastEvent.text}
              </span>
            )}
          </div>

          {view.table ? (
            <span className="text-xs font-bold text-amber-200 bg-amber-500/15 border border-amber-300/35 px-2.5 py-1 rounded-full">
              Beat with {view.table.cards.length + 1}+ cards OR {view.table.cards.length}× &gt;{' '}
              {view.table.declaredValue}
            </span>
          ) : (
            <span className="text-xs font-semibold text-emerald-200/75">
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

          <div className="flex-1 w-full rounded-xl border border-emerald-200/10 bg-black/30 p-3 sm:p-4 min-h-[146px] flex flex-col items-center justify-center gap-2">
            {view.table ? (
              <>
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-bold text-emerald-200/80">
                    Led by <strong className="text-white">{tableOwner?.name}</strong>:
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-black">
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
                <div className="text-sm font-bold text-emerald-100">
                  {isYourTurn
                    ? 'Table is clear! Select any adjacent matching card(s) below to lead.'
                    : `Waiting for ${activeSeat?.name ?? 'Leader'} to open with a set…`}
                </div>
                {hintsEnabled && (
                  <div className="text-[11px] text-emerald-200/70">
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
        <div className="rounded-2xl border-2 border-amber-400/70 bg-[#1f1606]/95 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xl">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-amber-300 shrink-0" />
            <div>
              <div className="font-display font-black text-base text-amber-100">
                {view.players.find((p) => p.id === view.roundWinnerId)?.name} Emptied Their Hand!
              </div>
              <div className="text-xs text-amber-200/80">
                Round {view.roundNumber} complete — first to {view.targetWins} wins takes the match.
              </div>
            </div>
          </div>
          {isYourTurn ? (
            <button
              type="button"
              onClick={() => onAction({ type: 'START_NEXT_ROUND' })}
              className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm shadow-lg"
            >
              Deal Round {view.roundNumber + 1} →
            </button>
          ) : (
            <span className="text-xs text-amber-200/75 font-semibold">
              Waiting for {activeSeat?.name} to deal next round…
            </span>
          )}
        </div>
      )}

      {view.phase === 'RESOLVE_BEATEN' && isYourTurn && view.pendingBeaten && (
        <div className="rounded-2xl border-2 border-sky-400/70 bg-[#081d26]/95 p-3.5 sm:p-4 space-y-3 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-black text-sky-100 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-sky-300" />
                You Overplayed the Table! What Should Happen to the Beaten Cards?
              </div>
              <div className="text-xs text-sky-200/80">
                Discard them cleanly, or click <strong>+</strong> slots in your hand below to tuck
                them next to matching numbers.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onAction({ type: 'DISCARD_BEATEN' })}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 border border-white/15"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Discard Beaten
              </button>
              {beatenInsertPos.length === view.pendingBeaten.length && (
                <button
                  type="button"
                  onClick={() => onAction({ type: 'TAKE_BEATEN', insertPositions: beatenInsertPos })}
                  className="px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow"
                >
                  <Check className="w-3.5 h-3.5" />
                  Confirm {beatenInsertPos.length} Insertions
                </button>
              )}
              {beatenInsertPos.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBeatenInsertPos([])}
                  className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-sky-100 text-xs font-bold flex items-center gap-1"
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
              <span className="text-xs font-bold text-emerald-300">
                All beaten cards staged — press &ldquo;Confirm Insertions&rdquo; above!
              </span>
            )}
          </div>
        </div>
      )}

      {view.phase === 'RESOLVE_DRAWN' && isYourTurn && view.drawnCard && (
        <div className="rounded-2xl border-2 border-amber-400/75 bg-[#1e1506]/95 p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xl">
          <div className="flex items-center gap-3">
            <JungoCardTile card={view.drawnCard} size="compact" badge="DRAWN" hintsEnabled={hintsEnabled} />
            <div className="space-y-1">
              <div className="text-sm font-black text-amber-100">
                Drawn Card — Keep, Discard, or Call JUNGO!
              </div>
              <div className="text-xs text-amber-200/80">
                Tap a glowing <strong>+</strong> slot in your hand below to preview inserting it, or
                discard straight away.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onAction({ type: 'DISCARD_DRAWN' })}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center gap-1.5 border border-white/15"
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
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg"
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
                  className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow"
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
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-rose-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    JUNGO! {j.len}× {j.declaredValue}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setJungoInsertIdx(null)}
                  className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 text-xs font-bold"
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
        <div className="rounded-2xl border border-emerald-200/15 bg-[#06130d]/90 backdrop-blur-md p-3 sm:p-4 space-y-2.5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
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
                  className="text-[11px] font-bold text-emerald-200/80 hover:text-white underline"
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
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 transition"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
                  Spot {playableHint.len}× {playableHint.val}
                </button>
              )}
              <span className="text-[11px] text-emerald-100/65">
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
                      className={`w-8 h-[106px] sm:h-[120px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center shrink-0 transition ${
                        slotHint === 'JUNGO'
                          ? 'border-amber-300 bg-amber-400/20 text-amber-200 hover:bg-amber-400/35'
                          : slotHint === 'MATCH'
                            ? 'border-emerald-300 bg-emerald-400/20 text-emerald-200 hover:bg-emerald-400/35'
                            : 'border-white/25 bg-white/5 text-emerald-100 hover:border-amber-300/70 hover:text-amber-200'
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
                  className={`w-8 h-[106px] sm:h-[120px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center shrink-0 transition ${
                    drawnSlotBadges[hand.length] === 'JUNGO'
                      ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                      : drawnSlotBadges[hand.length] === 'MATCH'
                        ? 'border-emerald-300 bg-emerald-400/20 text-emerald-200'
                        : 'border-white/25 bg-white/5 text-emerald-100 hover:border-amber-300/70'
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
                  <span className="text-xs font-bold text-emerald-200/80">Declare Value:</span>
                  {commonValues.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setChosenDualVal(v)}
                      className={`h-9 px-3 rounded-xl font-display font-black text-sm transition ${
                        activeDeclared === v
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'bg-white/10 text-emerald-100 hover:bg-white/20'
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
                className="flex-1 min-w-[180px] h-11 px-4 rounded-xl bg-gradient-to-r from-emerald-400 to-emerald-500 hover:from-emerald-300 hover:to-emerald-400 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-black text-sm shadow-lg transition"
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
                    className="h-11 px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/50 text-amber-200 font-bold text-sm transition"
                  >
                    Pass &amp; Draw
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onAction({ type: 'PASS_EMPTY_DECK' })}
                    className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-emerald-100 font-bold text-sm"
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
