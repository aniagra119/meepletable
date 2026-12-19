import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GameBoardProps } from '../types';
import {
  BET_SLOTS,
  EX_META,
  MiniGalleryWall,
  MuseumArtworkCard,
  MuseumArtworkLightbox,
  PredictionChip,
  buildSeatColorMap,
  getCardArtUrl,
  getCardFocalClass,
  type ArtCard,
  type BetSlotId,
  type ClassicArtAction,
  type ClassicArtMoveRecord,
  type ClassicArtView,
  type ExhibitionId,
} from './ClassicArtCards';
import { playChipPlace, playFrameHang, playGavelChime } from '../../lib/sound';

const EX_ORDER: Record<ExhibitionId, number> = {
  portraits: 0,
  landscapes: 1,
  still_life: 2,
  sculptures: 3,
  mythology: 4,
};

function formatCompactMove(m: ClassicArtMoveRecord): string {
  if (m.kind === 'SKIP_HIGH_RISK') return 'Skipped opening bet';
  if (m.kind === 'PLACE_HIGH_RISK' && m.betPlaced) {
    const ex = EX_META.find((e) => e.id === m.betPlaced!.exhibition);
    const sl = BET_SLOTS.find((s) => s.id === m.betPlaced!.slotId);
    const mult = m.betPlaced.multiplier ?? 2;
    return `${mult}× ${ex?.short ?? m.betPlaced.exhibition} [${sl?.label ?? m.betPlaced.slotId}]`;
  }
  const cardParts = m.cardsPlayed.map((c) => {
    const ex = EX_META.find((e) => e.id === c.exhibition);
    return `${c.value > 0 ? '+1' : '−1'} ${ex?.short ?? c.exhibition}`;
  });
  const discardPart = m.discardedHidden ? ' · Discarded 1' : '';
  const betPart = m.betPlaced
    ? (() => {
        const ex = EX_META.find((e) => e.id === m.betPlaced!.exhibition);
        const sl = BET_SLOTS.find((s) => s.id === m.betPlaced!.slotId);
        const mult = m.betPlaced.multiplier ?? 1;
        return ` · ${mult === 2 ? '2× ' : ''}Bet ${ex?.short ?? m.betPlaced.exhibition} [${sl?.label ?? m.betPlaced.slotId}]`;
      })()
    : '';
  return `${cardParts.join(', ')}${discardPart}${betPart}`;
}

export function ClassicArtBoard({
  view,
  viewerId,
  isYourTurn,
  hintsEnabled,
  onAction,
}: GameBoardProps<ClassicArtView>) {
  const [selectedCards, setSelectedCards] = useState<string[]>([]);
  const [selectedBet, setSelectedBet] = useState<{
    exhibition: ExhibitionId;
    slotId: BetSlotId;
  } | null>(null);
  const [expandedEx, setExpandedEx] = useState<ExhibitionId | null>(null);
  const [hoveredEx, setHoveredEx] = useState<ExhibitionId | null>(null);
  const [showMoveTrail, setShowMoveTrail] = useState(false);
  const [highRiskUseDouble, setHighRiskUseDouble] = useState(false);
  const [betUseDouble, setBetUseDouble] = useState(false);
  const [inspectedCard, setInspectedCard] = useState<ArtCard | null>(null);

  const me = (viewerId ? view.players.find((p) => p.id === viewerId) : null) ?? view.players[0]!;
  const hand = me.hand ?? [];
  const needCards = Math.min(2, hand.length);
  const isFinalRound = view.phase === 'SEASON_PLAY' && hand.length <= 3;

  // Audio feedback when season closes
  const prevPhaseRef = useRef(view.phase);
  useEffect(() => {
    if (
      (view.phase === 'SEASON_SUMMARY' || view.phase === 'GAME_OVER') &&
      prevPhaseRef.current === 'SEASON_PLAY'
    ) {
      playGavelChime();
    }
    prevPhaseRef.current = view.phase;
  }, [view.phase]);

  // Clear draft selections across seasons/turns
  useEffect(() => {
    setSelectedCards([]);
    setSelectedBet(null);
    setBetUseDouble(false);
    setHighRiskUseDouble(false);
  }, [view.seasonNumber, view.phase, view.currentPlayerId]);

  useEffect(() => {
    if (!me.doubleChipAvailable) {
      setHighRiskUseDouble(false);
      setBetUseDouble(false);
    }
  }, [me.doubleChipAvailable]);

  useEffect(() => {
    if (isFinalRound) {
      setSelectedBet(null);
      setBetUseDouble(false);
    }
  }, [isFinalRound]);

  const seatColors = useMemo(() => buildSeatColorMap(view.players), [view.players]);

  // Track recent moves & highlight everything rivals did since viewer's last turn
  const recentMoves = view.recentMoves ?? [];
  const { highlightMoves, newCardIds, newBetKeys, lastMoveByPlayer } = useMemo(() => {
    const byPlayer = new Map<string, ClassicArtMoveRecord>();
    for (const m of recentMoves) {
      byPlayer.set(m.playerId, m);
    }

    let lastSelfIdx = -1;
    if (viewerId) {
      for (let i = recentMoves.length - 1; i >= 0; i--) {
        if (recentMoves[i]!.playerId === viewerId) {
          lastSelfIdx = i;
          break;
        }
      }
    }

    const since =
      lastSelfIdx >= 0
        ? recentMoves.slice(lastSelfIdx + 1)
        : recentMoves.slice(-Math.max(1, Math.min(3, view.players.length)));

    const cardsSet = new Set<string>();
    const betsSet = new Set<string>();
    for (const m of since) {
      for (const c of m.cardsPlayed) cardsSet.add(c.id);
      if (m.betPlaced) {
        betsSet.add(`${m.betPlaced.exhibition}:${m.betPlaced.slotId}`);
      }
    }

    return {
      highlightMoves: since.length > 0 ? since : recentMoves.slice(-2),
      newCardIds: cardsSet,
      newBetKeys: betsSet,
      lastMoveByPlayer: byPlayer,
    };
  }, [recentMoves, viewerId, view.players.length]);

  // Sort hand neatly by Exhibition order, then +1 works before -1 critiques
  const sortedHand = useMemo(() => {
    return [...hand].sort((a, b) => {
      const exDiff = EX_ORDER[a.exhibition] - EX_ORDER[b.exhibition];
      if (exDiff !== 0) return exDiff;
      if (a.value !== b.value) return b.value - a.value;
      return a.id.localeCompare(b.id);
    });
  }, [hand]);

  const handNetSummary = useMemo(
    () =>
      EX_META.map((ex) => {
        const pos = hand.filter((c) => c.exhibition === ex.id && c.value > 0).length;
        const neg = hand.filter((c) => c.exhibition === ex.id && c.value < 0).length;
        if (pos === 0 && neg === 0) return null;
        return `${ex.short}: ${pos > 0 ? `+${pos}` : ''}${neg > 0 ? ` −${neg}` : ''}`;
      })
        .filter(Boolean)
        .join(' · '),
    [hand],
  );

  const projectedDeltaByEx = useMemo(() => {
    const map: Record<ExhibitionId, number> = {
      portraits: 0,
      landscapes: 0,
      still_life: 0,
      sculptures: 0,
      mythology: 0,
    };
    for (const cid of selectedCards) {
      const c = hand.find((x) => x.id === cid);
      if (c) map[c.exhibition] += c.value;
    }
    return map;
  }, [selectedCards, hand]);

  const selectedExIds = useMemo(() => {
    const set = new Set<ExhibitionId>();
    for (const cid of selectedCards) {
      const c = hand.find((x) => x.id === cid);
      if (c) set.add(c.exhibition);
    }
    if (hoveredEx) set.add(hoveredEx);
    return set;
  }, [selectedCards, hand, hoveredEx]);

  const toggleCard = (id: string) => {
    playChipPlace();
    if (selectedCards.includes(id)) {
      setSelectedCards(selectedCards.filter((c) => c !== id));
    } else if (selectedCards.length < needCards) {
      setSelectedCards([...selectedCards, id]);
    }
  };

  const curatorGridClass =
    view.players.length <= 2
      ? 'lg:grid-cols-2'
      : view.players.length === 3
        ? 'lg:grid-cols-3'
        : view.players.length === 4
          ? 'lg:grid-cols-4'
          : 'lg:grid-cols-5';

  const sendAction = (action: ClassicArtAction, sfx: 'chip' | 'hang' | 'gavel') => {
    if (!isYourTurn) return;
    if (sfx === 'chip') playChipPlace();
    else if (sfx === 'hang') playFrameHang();
    else playGavelChime();
    onAction(action);
  };

  const selectedBetEx = selectedBet
    ? EX_META.find((e) => e.id === selectedBet.exhibition)
    : null;
  const selectedBetSlot = selectedBet
    ? BET_SLOTS.find((s) => s.id === selectedBet.slotId)
    : null;
  const isSeasonScored = view.phase === 'SEASON_SUMMARY' || view.phase === 'GAME_OVER';

  return (
    <div className="max-w-[1260px] mx-auto px-2.5 sm:px-4 pt-2.5 pb-28 space-y-2.5 text-amber-50">
      {/* 1. ADAPTIVE 2-5 PLAYER CURATOR TURN & CHIP COLOR STRIP */}
      <section aria-label="Curator Turn Manager">
        <div
          className={`flex gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:grid lg:overflow-visible ${curatorGridClass}`}
        >
          {view.players.map((p) => {
            const isActive = view.activePlayerIds.includes(p.id) && view.phase !== 'GAME_OVER';
            const chipColor = seatColors.get(p.id) ?? '#e11d48';
            const lastMove = lastMoveByPlayer.get(p.id);
            const statusText =
              view.phase === 'HIGH_RISK_BET'
                ? p.hasResolvedHighRisk
                  ? '2× Done ✓'
                  : '2× Choosing…'
                : view.phase === 'SEASON_PLAY'
                  ? p.id === view.currentPlayerId
                    ? 'Active Turn'
                    : 'Waiting'
                  : view.phase === 'SEASON_SUMMARY'
                    ? `+${p.lastSeasonDelta}★ Season`
                    : `${p.prestige}★ Final`;

            return (
              <div
                key={p.id}
                className={`min-w-[190px] lg:min-w-0 shrink-0 rounded-2xl px-2.5 py-2 border-2 transition ${
                  isActive
                    ? 'bg-[#2a1220]/95 border-amber-300 ring-2 ring-amber-400/45 shadow-lg animate-turn-pulse'
                    : 'bg-[#1a0b15]/92 border-[#572d43] text-amber-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      style={{ backgroundColor: chipColor }}
                      title={`${p.name}'s prediction chip color`}
                      className="w-3.5 h-3.5 rounded-full border border-dashed border-white/85 shrink-0 shadow"
                    />
                    <span className="text-sm shrink-0">{p.avatar}</span>
                    <span className="font-bold text-xs text-amber-50 truncate">
                      {p.name}
                      {p.id === viewerId && <span className="text-pink-300 ml-0.5">(You)</span>}
                    </span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/45 font-mono font-extrabold text-[10.5px] text-amber-200 shrink-0">
                    {p.prestige} ★
                  </span>
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-2">
                  {/* Tactile Color-Matched Chip Pips */}
                  <div className="flex items-center gap-0.5" title={`${p.tokensRemaining} betting chips remaining`}>
                    {Array.from({ length: 6 }, (_, ci) => (
                      <span
                        key={ci}
                        style={ci < p.tokensRemaining ? { backgroundColor: chipColor } : undefined}
                        className={`w-2.5 h-2.5 rounded-full border ${
                          ci < p.tokensRemaining
                            ? 'border-white/80 shadow-xs'
                            : 'bg-black/40 border-white/15'
                        }`}
                      />
                    ))}
                    {p.doubleChipAvailable && (
                      <span
                        title="Double Chip available (2× on regular bet, or 3× Triple on Opening Bet)"
                        className="ml-1 px-1 rounded bg-amber-400/25 border border-amber-300/60 font-mono font-black text-[8.5px] text-amber-200"
                      >
                        2×
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-mono text-pink-200/90">
                    {statusText} · 🃏{p.handCount}
                  </span>
                </div>

                {lastMove && (
                  <div className="mt-1.5 pt-1 border-t border-white/10 text-[10px] font-mono text-amber-100/80 truncate">
                    Last: <span className="text-amber-200">{formatCompactMove(lastMove)}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. LIVE TABLE ACTIVITY / RIVAL MOVES STRIP */}
      <section
        aria-label="Recent Table Moves"
        className="rounded-2xl bg-[#190a14]/95 border border-[#724059] px-3 py-2 space-y-1.5 shadow-lg"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-xs">
            <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/50 font-mono font-bold text-[10px] text-amber-200 uppercase tracking-wider">
              Latest Rival Moves
            </span>
            <span className="text-[11px] text-pink-200/75 hidden sm:inline">
              Highlighted with <strong className="text-amber-300">NEW</strong> directly on the board below
            </span>
          </div>

          {recentMoves.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMoveTrail((s) => !s)}
              className="text-[11px] font-mono text-amber-300 hover:text-amber-200 underline cursor-pointer"
            >
              {showMoveTrail ? 'Hide Trail ▴' : `Season Log (${recentMoves.length}) ▾`}
            </button>
          )}
        </div>

        {highlightMoves.length === 0 ? (
          <div className="text-[11px] text-amber-100/65">
            Season {view.seasonNumber} opened with 5 starter paintings hung on the walls. Make your High-Risk prediction or skip to begin!
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {highlightMoves.map((m) => {
              const cColor = seatColors.get(m.playerId) ?? m.playerColor;
              return (
                <div
                  key={m.id}
                  className="inline-flex flex-wrap items-center gap-1.5 rounded-xl bg-[#27111e] border border-[#7a4560] px-2.5 py-1 text-[11px] shadow-xs"
                >
                  <span
                    style={{ backgroundColor: cColor }}
                    className="w-2.5 h-2.5 rounded-full border border-white/80 shrink-0"
                  />
                  <span className="font-bold text-amber-50">
                    {m.playerAvatar} {m.playerName}:
                  </span>

                  {m.kind === 'SKIP_HIGH_RISK' && (
                    <span className="text-amber-200/75 font-mono">Skipped opening bet</span>
                  )}

                  {m.cardsPlayed.map((c) => {
                    const ex = EX_META.find((e) => e.id === c.exhibition)!;
                    return (
                      <span
                        key={c.id}
                        className={`px-1.5 py-0.5 rounded-md font-mono font-bold text-[10px] border ${ex.pillClass}`}
                      >
                        {c.value > 0 ? '+1' : '−1'} {ex.name}
                      </span>
                    );
                  })}

                  {m.discardedHidden && (
                    <span className="px-1.5 py-0.5 rounded-md bg-rose-950/80 border border-rose-400/50 font-mono font-bold text-[10px] text-rose-200">
                      1 hidden discard
                    </span>
                  )}

                  {m.betPlaced &&
                    (() => {
                      const ex = EX_META.find((e) => e.id === m.betPlaced!.exhibition)!;
                      const sl = BET_SLOTS.find((s) => s.id === m.betPlaced!.slotId)!;
                      const mult = m.betPlaced.multiplier ?? (m.betPlaced.isHighRisk ? 2 : 1);
                      return (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/60 font-mono font-bold text-[10px] text-amber-200">
                          {mult === 3 ? '3× Triple' : mult === 2 ? '2× Bet' : 'Bet'} {ex.short} [{sl.label}]
                        </span>
                      );
                    })()}
                </div>
              );
            })}
          </div>
        )}

        {showMoveTrail && recentMoves.length > 0 && (
          <div className="pt-1.5 border-t border-white/10 max-h-36 overflow-y-auto space-y-1 text-[11px] font-mono">
            {[...recentMoves].reverse().map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 text-amber-100/80">
                <span>
                  #{m.id} {m.playerAvatar} <strong>{m.playerName}</strong>
                </span>
                <span className="text-amber-200">{formatCompactMove(m)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. HIGH-RISK 2X / TRIPLE 3X OPENING PHASE BANNER */}
      {view.phase === 'HIGH_RISK_BET' && (
        <section className="rounded-2xl bg-[#27121b]/95 border-2 border-amber-400/75 px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 shadow-xl">
          <div className="text-xs space-y-0.5">
            <div>
              <span className="font-display font-bold text-amber-300 mr-1.5">
                Opening High-Risk Wager (Season {view.seasonNumber}/{view.totalSeasons}):
              </span>
              <span className="text-amber-100/90">
                {!me.hasResolvedHighRisk && isYourTurn
                  ? `Choose ${highRiskUseDouble ? '3× TRIPLE Bet (uses Double chip)' : '2× High-Risk (Standard chip)'}, then tap an open gallery slot below — or skip.`
                  : 'Waiting for other curators to place or skip their opening wager…'}
              </span>
            </div>
          </div>

          {!me.hasResolvedHighRisk && isYourTurn && (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  playChipPlace();
                  setHighRiskUseDouble(false);
                }}
                className={`h-8 px-3 rounded-xl font-bold text-xs border transition cursor-pointer ${
                  !highRiskUseDouble
                    ? 'bg-amber-300 text-[#221405] border-white shadow'
                    : 'bg-black/35 text-amber-100 border-amber-300/40 hover:border-amber-200'
                }`}
              >
                2× High-Risk (1× Chip)
              </button>

              {me.doubleChipAvailable && me.tokensRemaining > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playChipPlace();
                    setHighRiskUseDouble(true);
                  }}
                  className={`h-8 px-3 rounded-xl font-extrabold text-xs border transition cursor-pointer ${
                    highRiskUseDouble
                      ? 'bg-gradient-to-r from-amber-300 to-yellow-200 text-[#221405] border-white ring-2 ring-amber-200/70 shadow-md'
                      : 'bg-purple-950/75 text-amber-200 border-amber-300/60 hover:border-amber-200'
                  }`}
                >
                  3× TRIPLE BET ★ (Double Chip)
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSelectedBet(null);
                  sendAction({ type: 'SKIP_HIGH_RISK' }, 'chip');
                }}
                className="h-8 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-amber-100 font-bold text-xs border border-white/20 cursor-pointer"
              >
                Skip Opening Bet
              </button>
            </div>
          )}
        </section>
      )}

      {/* FINAL ROUND BANNER (3 cards left -> hang 2 + discard 1 hidden, no betting!) */}
      {isFinalRound && (
        <section className="rounded-2xl bg-[#2c101b]/95 border-2 border-rose-400/75 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 shadow-lg text-xs">
          <div>
            <span className="font-display font-bold text-rose-200 mr-1.5">
              🔒 Final Round (Season {view.seasonNumber}/{view.totalSeasons}) — Betting Closed!
            </span>
            <span className="text-amber-100/90">
              {isYourTurn
                ? 'Pick 2 artworks to hang into the gallery; your remaining 1 card will be discarded face-down.'
                : 'Curators are hanging their final 2 artworks and discarding 1 hidden.'}
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-300/50 font-mono text-[10.5px] text-rose-200">
            No Bets Allowed
          </span>
        </section>
      )}

      {/* 4. SEASON SUMMARY GALA PANEL */}
      {view.phase === 'SEASON_SUMMARY' && (
        <section className="rounded-2xl bg-[#27121b]/95 border-2 border-amber-400/75 p-4 space-y-3 shadow-2xl">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="font-display font-bold text-base text-amber-300">
                Season {view.seasonNumber} Exhibition Closed — Winning Chips Highlighted in Green
              </div>
              <p className="text-xs text-amber-100/80">
                Correct predictions award Prestige & return your chip (curators below 2 chips auto-restock to 6).
              </p>
            </div>
            {isYourTurn && (
              <button
                type="button"
                onClick={() => sendAction({ type: 'NEXT_SEASON' }, 'gavel')}
                className="h-10 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#221405] font-extrabold text-sm shadow-md cursor-pointer"
              >
                Start Season {view.seasonNumber + 1}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {view.players.map((p) => (
              <div
                key={p.id}
                className="rounded-xl bg-[#14080f] border border-[#5f354c] px-3 py-2 flex items-center justify-between"
              >
                <span className="font-semibold flex items-center gap-1.5">
                  <span
                    style={{ backgroundColor: seatColors.get(p.id) ?? '#e11d48' }}
                    className="w-2.5 h-2.5 rounded-full border border-white/80 inline-block"
                  />
                  {p.avatar} {p.name}
                </span>
                <span className="font-mono font-bold text-amber-300">
                  +{p.lastSeasonDelta}★ → {p.prestige}★ (🪙{p.tokensRemaining})
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 5. THE PHYSICAL 5-COLUMN MUSEUM GALLERY BOARD */}
      <section aria-label="Museum Exhibition Gallery Board" className="classic-art-board-frame rounded-3xl p-2.5 sm:p-3.5 space-y-2.5">
        {/* Top Gilded Museum Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1.5 border-b border-amber-300/25 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-display font-bold text-sm text-amber-300 tracking-wide">
              🏛️ The Grand Gallery · Season {view.seasonNumber}/{view.totalSeasons}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-black/40 border border-amber-300/30 font-mono text-[10.5px] text-amber-100/85">
              {view.hiddenRemovedCount} unseen out of play
            </span>
            <span className="lg:hidden text-[10.5px] font-mono text-amber-300/80">
              ⇄ Swipe 5 galleries
            </span>
          </div>

          {hintsEnabled && handNetSummary && (
            <span className="text-[11px] font-mono text-amber-100/90">
              Your Hand: <strong className="text-amber-300">{handNetSummary}</strong>
            </span>
          )}
        </div>

        {/* 5 Side-by-Side IRL Gallery Columns (preserving true 5-column layout on mobile via horizontal scroll) */}
        <div className="overflow-x-auto pb-1">
          <div className="grid grid-cols-5 gap-2 sm:gap-2.5 min-w-[820px] lg:min-w-0">
            {EX_META.map((ex) => {
              const g = view.gallery[ex.id];
              const delta = projectedDeltaByEx[ex.id];
              const projectedNet = Math.max(0, g.positive - g.negative + delta);
              const isColHighlighted = selectedExIds.has(ex.id);
              const isExpanded = expandedEx === ex.id;

              return (
                <div
                  key={ex.id}
                  data-exhibition-column={ex.id}
                  className={`rounded-2xl border-2 flex flex-col overflow-hidden transition ${
                    isColHighlighted
                      ? 'border-amber-300 ring-2 ring-amber-400/45 shadow-xl'
                      : ex.accentBorder
                  } ${ex.columnTint}`}
                >
                  {/* Column Header Banner + Live Net Plaque */}
                  <div className={`bg-gradient-to-b ${ex.headerBg} p-2 border-b border-amber-300/25 space-y-2`}>
                    <button
                      type="button"
                      onClick={() => setExpandedEx(isExpanded ? null : ex.id)}
                      title="Tap to view all card titles hung in this gallery"
                      className="w-full text-left flex items-center gap-2 group cursor-pointer"
                    >
                      <img
                        src={ex.artUrl}
                        alt={ex.name}
                        className="w-10 h-10 rounded-xl object-cover border-2 border-[#d3b37a]/80 shadow shrink-0"
                       loading="lazy" decoding="async"/>
                      <div className="min-w-0 flex-1">
                        <div className="font-display font-bold text-sm text-amber-50 group-hover:text-amber-300 truncate leading-tight">
                          {ex.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 font-mono text-[10px]">
                          <span className="text-emerald-300 font-bold">+{g.positive}</span>
                          <span className="text-rose-300 font-bold">−{g.negative}</span>
                          <span className="text-amber-100/55">({g.cards.length}) {isExpanded ? '▾' : '▸'}</span>
                        </div>
                      </div>
                    </button>

                    {/* Brass Net Plaque */}
                    <div className="rounded-xl bg-black/45 border border-amber-300/35 px-2 py-1 flex items-center justify-between font-mono text-xs">
                      <span className="text-[10px] uppercase tracking-wider text-amber-200/80">Net Art</span>
                      <span className="font-black text-amber-300 text-sm">
                        {g.net}
                        {delta !== 0 && (
                          <span className="ml-1 text-xs text-pink-300">→ {projectedNet}</span>
                        )}
                      </span>
                    </div>

                    {/* Miniature Hung Artworks Wall */}
                    <MiniGalleryWall
                      cards={g.cards}
                      newCardIds={newCardIds}
                      exhibition={ex}
                      onInspect={setInspectedCard}
                    />

                    {isExpanded && (
                      <div className="pt-1 border-t border-white/10 flex flex-col gap-1 max-h-36 overflow-y-auto">
                        {g.cards.length === 0 ? (
                          <span className="text-[10px] text-amber-100/60 italic">Empty gallery.</span>
                        ) : (
                          g.cards.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setInspectedCard(c)}
                              className={`w-full text-left flex items-center gap-1.5 px-1.5 py-1 rounded text-[9.5px] font-mono border cursor-pointer hover:brightness-110 transition ${
                                c.value > 0
                                  ? 'bg-emerald-950/75 border-emerald-400/45 text-emerald-100'
                                  : 'bg-rose-950/80 border-rose-400/50 text-rose-100'
                              }`}
                            >
                              <img
                                src={getCardArtUrl(c, ex)}
                                alt={c.title}
                                className={`w-5 h-6 rounded-sm object-cover shrink-0 ${getCardFocalClass(c)} ${
                                  c.value < 0 ? 'sepia-[0.5]' : ''
                                }`}
                               loading="lazy" decoding="async"/>
                              <span className="truncate">
                                {c.value > 0 ? '+1' : '−1'} {c.title}
                                {c.artist ? ` · ${c.artist}` : ''}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Vertical Betting Ladder (≤2 to ≥8, with Rare / Plentiful Divider) */}
                  <div className="flex-1 p-1.5 space-y-1 flex flex-col justify-between bg-[#13070e]/85">
                    {BET_SLOTS.map((sl, slotIdx) => {
                      const occupant = view.bets.find(
                        (b) => b.exhibition === ex.id && b.slotId === sl.id,
                      );
                      const owner = occupant
                        ? view.players.find((p) => p.id === occupant.playerId)
                        : null;
                      const ownerColor = occupant
                        ? seatColors.get(occupant.playerId) ?? '#e11d48'
                        : '#e11d48';
                      const isPicked =
                        selectedBet?.exhibition === ex.id && selectedBet.slotId === sl.id;
                      const isCurrentNet = sl.matches(g.net);
                      const isProjectedNet = delta !== 0 && sl.matches(projectedNet);
                      const isNewBet = newBetKeys.has(`${ex.id}:${sl.id}`);
                      const canTap =
                        !occupant &&
                        isYourTurn &&
                        me.tokensRemaining > 0 &&
                        ((view.phase === 'HIGH_RISK_BET' && !me.hasResolvedHighRisk) ||
                          (view.phase === 'SEASON_PLAY' && !isFinalRound));

                      const openMult =
                        view.phase === 'HIGH_RISK_BET' ? (highRiskUseDouble ? 3 : 2) : 1;
                      const effectivePts = sl.pts * openMult;
                      const occMult = occupant
                        ? (occupant.multiplier ?? (occupant.isHighRisk ? 2 : 1))
                        : 1;
                      const outcomePts =
                        isSeasonScored && occupant
                          ? isCurrentNet
                            ? sl.pts * occMult
                            : 0
                          : null;

                      return (
                        <React.Fragment key={sl.id}>
                          {slotIdx === 3 && (
                            <div className="flex items-center gap-1 py-0.5 px-1">
                              <span className="text-[8px] font-mono uppercase tracking-widest text-cyan-300/75">
                                ▲ Rare
                              </span>
                              <div className="flex-1 h-px bg-amber-300/30" />
                              <span className="text-[8px] font-mono uppercase tracking-widest text-amber-300/75">
                                Plentiful ▼
                              </span>
                            </div>
                          )}

                          <button
                            key={sl.id}
                            type="button"
                            disabled={!canTap}
                            onClick={() => {
                              if (view.phase === 'HIGH_RISK_BET') {
                                sendAction(
                                  {
                                    type: 'PLACE_HIGH_RISK',
                                    exhibition: ex.id,
                                    slotId: sl.id,
                                    ...(highRiskUseDouble ? { useDoubleChip: true } : {}),
                                  },
                                  'chip',
                                );
                              } else {
                                playChipPlace();
                                if (isPicked) {
                                  setSelectedBet(null);
                                  setBetUseDouble(false);
                                } else {
                                  setSelectedBet({ exhibition: ex.id, slotId: sl.id });
                                }
                              }
                            }}
                            className={`w-full min-h-[44px] rounded-xl border-2 px-2 py-1 flex items-center justify-between gap-1.5 transition ${
                              occupant
                                ? isCurrentNet
                                  ? 'bg-emerald-950/75 border-emerald-400 shadow-md'
                                  : isSeasonScored
                                    ? 'bg-[#21101a]/75 border-rose-500/40'
                                    : 'bg-[#26111e] border-amber-400/55'
                                : isPicked
                                  ? 'bg-amber-400 text-[#221405] border-white ring-2 ring-amber-200 shadow-lg cursor-pointer'
                                  : canTap
                                    ? isProjectedNet && hintsEnabled
                                      ? 'bg-amber-950/60 border-amber-300 hover:bg-amber-900/60 cursor-pointer'
                                      : isCurrentNet && hintsEnabled
                                        ? 'bg-emerald-950/45 border-emerald-400/75 hover:border-amber-300 cursor-pointer'
                                        : 'bg-[#1c0b15] border-[#593347] hover:border-amber-300 hover:bg-[#2a1220] cursor-pointer'
                                    : isCurrentNet
                                      ? 'bg-emerald-950/35 border-emerald-500/40 opacity-85 cursor-default'
                                      : 'bg-black/35 border-white/10 opacity-60 cursor-default'
                            }`}
                          >
                            {/* Left: Target Count & Current/Projected Marker */}
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`font-mono font-black text-xs w-6 text-center rounded py-0.5 ${
                                  isPicked
                                    ? 'bg-[#221405]/15 text-[#221405]'
                                    : isCurrentNet
                                      ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                                      : 'bg-white/5 text-amber-100'
                                }`}
                              >
                                {sl.label}
                              </span>

                              <div className="flex flex-col items-start leading-tight">
                                <span
                                  className={`font-mono font-bold text-[10px] ${
                                    isPicked ? 'text-[#221405]' : 'text-amber-300'
                                  }`}
                                >
                                  {effectivePts}★
                                  {view.phase === 'HIGH_RISK_BET' && (
                                    <span className="ml-0.5 text-[8.5px] opacity-85">
                                      ({openMult}×)
                                    </span>
                                  )}
                                </span>
                                {isProjectedNet && hintsEnabled ? (
                                  <span
                                    className={`text-[8px] font-mono font-extrabold uppercase ${
                                      isPicked ? 'text-[#221405]' : 'text-pink-300'
                                    }`}
                                  >
                                    After play
                                  </span>
                                ) : isCurrentNet ? (
                                  <span
                                    className={`text-[8px] font-mono font-extrabold uppercase ${
                                      isPicked ? 'text-[#221405]' : 'text-emerald-300'
                                    }`}
                                  >
                                    Current
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            {/* Right: Recessed Empty Chip Socket OR Sculpted Occupying Chip */}
                            {occupant && owner ? (
                              <PredictionChip
                                avatar={owner.avatar}
                                name={owner.name}
                                color={ownerColor}
                                isHighRisk={occupant.isHighRisk}
                                multiplier={occMult as 1 | 2 | 3}
                                isNew={isNewBet}
                                outcomePts={outcomePts}
                              />
                            ) : isPicked ? (
                              <div
                                style={{ backgroundColor: seatColors.get(me.id) ?? '#e11d48' }}
                                className="prediction-chip w-7 h-7 rounded-full border-2 border-dashed border-white flex items-center justify-center text-xs shadow"
                              >
                                {me.avatar}
                              </div>
                            ) : (
                              <span
                                className={`w-7 h-7 rounded-full border border-dashed flex items-center justify-center text-[9px] font-mono ${
                                  canTap
                                    ? 'border-amber-200/45 bg-black/35 text-amber-200/75'
                                    : 'border-white/15 bg-black/25 text-white/25'
                                }`}
                              >
                                ○
                              </span>
                            )}
                          </button>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 6. EXHIBITION-GROUPED FRAMED ARTWORK HAND */}
      {me.hand && (
        <section className="rounded-2xl bg-[#180a13]/92 border-2 border-[#64364e] p-3 space-y-2 shadow-xl">
          <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
            <span className="font-bold uppercase tracking-wider text-amber-200">
              Your Artwork Collection ({hand.length}) — Grouped by Exhibition
            </span>
            <span className="text-[11px] text-pink-200/80">
              {view.phase === 'SEASON_PLAY' && isYourTurn
                ? isFinalRound
                  ? 'Final Round: pick 2 artworks to hang; your last 1 card will be discarded hidden!'
                  : `Pick ${needCards} artwork(s) · Tap any open board slot above to place a chip · ↻ for catalog counts`
                : 'Hover a card to spotlight its gallery column · Tap ↻ for catalog counts'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
            {sortedHand.map((card) => (
              <MuseumArtworkCard
                key={card.id}
                card={card}
                selected={selectedCards.includes(card.id)}
                willBeDiscarded={
                  isFinalRound &&
                  selectedCards.length === needCards &&
                  !selectedCards.includes(card.id)
                }
                disabled={!isYourTurn || view.phase !== 'SEASON_PLAY'}
                exhibitedCards={view.gallery[card.exhibition].cards}
                handCards={hand}
                hiddenCount={view.hiddenRemovedCount}
                onClick={() => toggleCard(card.id)}
                onHover={setHoveredEx}
                onInspect={setInspectedCard}
              />
            ))}
          </div>
        </section>
      )}

      {/* 7. FLOATING ZERO-LAYOUT-SHIFT ACTION DOCK */}
      {view.phase === 'SEASON_PLAY' && isYourTurn && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl bg-[#190a14]/96 text-amber-50 border-2 border-amber-400/80 px-4 py-2.5 shadow-2xl backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap font-bold text-amber-300">
              <span>Hang {selectedCards.length}/{needCards} Works:</span>
              {selectedCards.map((cid) => {
                const c = hand.find((x) => x.id === cid);
                if (!c) return null;
                const ex = EX_META.find((e) => e.id === c.exhibition)!;
                return (
                  <span
                    key={cid}
                    className={`px-1.5 py-0.5 rounded font-mono text-[10px] border ${ex.pillClass}`}
                  >
                    {c.value > 0 ? '+1' : '−1'} {ex.short}
                  </span>
                );
              })}
              {isFinalRound && selectedCards.length === needCards && hand.length === 3 && (
                <span className="px-1.5 py-0.5 rounded bg-rose-950/90 border border-rose-400/60 font-mono text-[10px] text-rose-200">
                  + 1 Hidden Discard
                </span>
              )}
            </div>
            <div className="text-amber-100/85 flex flex-wrap items-center gap-2">
              {isFinalRound ? (
                <span className="text-rose-200">
                  🔒 Final round — betting closed (remaining card discarded face-down)
                </span>
              ) : selectedBet && selectedBetEx && selectedBetSlot ? (
                <>
                  <span>
                    Bet: <strong>{selectedBetEx.name}</strong> [{selectedBetSlot.label}] (
                    {selectedBetSlot.pts * (betUseDouble ? 2 : 1)}★)
                  </span>
                  {me.doubleChipAvailable && (
                    <button
                      type="button"
                      onClick={() => {
                        playChipPlace();
                        setBetUseDouble((d) => !d);
                      }}
                      className={`px-2 py-0.5 rounded-md font-mono font-extrabold text-[10.5px] border cursor-pointer ${
                        betUseDouble
                          ? 'bg-amber-300 text-[#221405] border-white'
                          : 'bg-white/10 text-amber-200 border-amber-300/50'
                      }`}
                    >
                      {betUseDouble ? '2× Double ON' : 'Use 2× Double'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBet(null);
                      setBetUseDouble(false);
                    }}
                    className="text-pink-300 hover:text-white underline text-[11px] shrink-0 cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              ) : (
                <span>Optional: tap an open ○ slot on any gallery column above to bet a chip</span>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={selectedCards.length !== needCards}
            onClick={() => {
              const discardCardId =
                isFinalRound && hand.length === 3
                  ? hand.find((c) => !selectedCards.includes(c.id))?.id
                  : undefined;
              sendAction(
                {
                  type: 'PLAY_TURN',
                  cardIds: selectedCards,
                  ...(discardCardId ? { discardCardId } : {}),
                  ...(!isFinalRound && selectedBet
                    ? { bet: { ...selectedBet, ...(betUseDouble ? { useDoubleChip: true } : {}) } }
                    : {}),
                },
                'hang',
              );
              setSelectedCards([]);
              setSelectedBet(null);
              setBetUseDouble(false);
            }}
            className="h-10 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#221405] font-extrabold text-xs shadow-md shrink-0 cursor-pointer disabled:cursor-default"
          >
            {isFinalRound && hand.length === 3
              ? 'Hang 2 & Discard 1 Hidden'
              : selectedBet
                ? 'Hang Art & Lock Bet'
                : `Hang ${selectedCards.length}/${needCards} Works`}
          </button>
        </div>
      )}

      <MuseumArtworkLightbox card={inspectedCard} onClose={() => setInspectedCard(null)} />
    </div>
  );
}
