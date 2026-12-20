import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Landmark, Lock, Sparkles } from 'lucide-react';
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
  if (m.kind === 'FINAL_REVEAL') {
    const housePart =
      m.houseCardsPlayed && m.houseCardsPlayed.length > 0
        ? ` + ${m.houseCardsPlayed.length} House`
        : '';
    return `Revealed ${m.cardsPlayed.length} final works${housePart}`;
  }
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
  const housePart =
    m.houseCardsPlayed && m.houseCardsPlayed.length > 0
      ? ` · House: ${m.houseCardsPlayed
          .map((c) => {
            const ex = EX_META.find((e) => e.id === c.exhibition);
            return `${c.value > 0 ? '+1' : '−1'} ${ex?.short ?? c.exhibition}`;
          })
          .join(', ')}`
      : '';
  const discardPart = m.discardedHidden ? ' · Discarded 1' : '';
  const betPart = m.betPlaced
    ? (() => {
        const ex = EX_META.find((e) => e.id === m.betPlaced!.exhibition);
        const sl = BET_SLOTS.find((s) => s.id === m.betPlaced!.slotId);
        const mult = m.betPlaced.multiplier ?? 1;
        return ` · ${mult === 2 ? '2× DD ' : ''}Bet ${ex?.short ?? m.betPlaced.exhibition} [${sl?.label ?? m.betPlaced.slotId}]`;
      })()
    : '';
  return `${cardParts.join(', ')}${housePart}${discardPart}${betPart}`;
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
  const isFinalRound = view.phase === 'FINAL_ROUND';
  const myFinalSubmitted = isFinalRound && Boolean(me.hasSubmittedFinal);
  const ddAvailable = Boolean(me.doubleDownAvailable ?? me.doubleChipAvailable);
  const isOfficialMode = (view.mode ?? 'official') === 'official';
  const seasonLabel = view.totalSeasons
    ? `Season ${view.seasonNumber}/${view.totalSeasons}`
    : `Season ${view.seasonNumber}`;
  const qualifiedTracks = view.categoriesQualifiedCount ?? 0;
  const activeOpeningPlayer =
    view.phase === 'HIGH_RISK_BET' && view.currentPlayerId
      ? view.players.find((p) => p.id === view.currentPlayerId)
      : null;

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
    if (!ddAvailable) {
      setHighRiskUseDouble(false);
      setBetUseDouble(false);
    }
  }, [ddAvailable]);

  useEffect(() => {
    if (isFinalRound) {
      setSelectedBet(null);
      setBetUseDouble(false);
    }
  }, [isFinalRound]);

  const seatColors = useMemo(() => buildSeatColorMap(view.players), [view.players]);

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
      for (const c of m.houseCardsPlayed ?? []) cardsSet.add(c.id);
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
        return `${ex.short} ${pos > 0 ? `+${pos}` : ''}${neg > 0 ? ` −${neg}` : ''}`;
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
    <div className="max-w-[1260px] mx-auto px-2.5 sm:px-4 pt-3 pb-28 space-y-3 text-zinc-100">
      {/* 1. CLEAN 2-5 PLAYER CURATOR STRIP */}
      <section aria-label="Curator Turn Manager">
        <div
          className={`flex gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:grid lg:overflow-visible ${curatorGridClass}`}
        >
          {view.players.map((p) => {
            const isActive = view.activePlayerIds.includes(p.id) && view.phase !== 'GAME_OVER';
            const chipColor = seatColors.get(p.id) ?? '#d46a74';
            const lastMove = lastMoveByPlayer.get(p.id);
            const statusText =
              view.phase === 'HIGH_RISK_BET'
                ? p.hasResolvedHighRisk
                  ? 'Ready'
                  : p.id === view.currentPlayerId
                    ? 'Active'
                    : 'Waiting'
                : view.phase === 'SEASON_PLAY'
                  ? p.id === view.currentPlayerId
                    ? 'Active'
                    : 'Waiting'
                  : view.phase === 'FINAL_ROUND'
                    ? p.hasSubmittedFinal
                      ? 'Locked ✓'
                      : 'Choosing…'
                    : view.phase === 'SEASON_SUMMARY'
                      ? `+${p.lastSeasonDelta} pts`
                      : `${p.prestige} pts`;
            const rawTotal = p.rawPrestige ?? p.prestige;
            const pCanDD = Boolean(p.doubleDownAvailable ?? p.doubleChipAvailable);

            return (
              <div
                key={p.id}
                className={`min-w-[200px] lg:min-w-0 shrink-0 rounded-2xl px-3 py-2.5 border transition ${
                  isActive
                    ? 'bg-[#1b1c21] border-[#e5dcc8]/65 shadow-lg'
                    : 'bg-[#15161a]/90 border-white/[0.08] text-zinc-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      style={{ backgroundColor: chipColor }}
                      title={`${p.name}'s chip color`}
                      className="w-2.5 h-2.5 rounded-full border border-white/50 shrink-0"
                    />
                    <span className="text-sm shrink-0">{p.avatar}</span>
                    <span className="font-semibold text-xs text-zinc-100 truncate">
                      {p.name}
                      {p.id === viewerId && <span className="text-zinc-400 font-normal ml-1">(You)</span>}
                    </span>
                  </div>
                  <span
                    title={
                      isOfficialMode && rawTotal > p.prestige
                        ? `${p.prestige} qualified pts (5–10 tracks only) · ${rawTotal} raw across all 5 tracks`
                        : `${p.prestige} Prestige`
                    }
                    className="font-mono font-semibold text-xs text-[#d4b982] shrink-0"
                  >
                    {p.prestige} pts
                    {isOfficialMode && rawTotal > p.prestige && (
                      <span className="text-[9.5px] font-normal text-zinc-500 ml-1">
                        ({rawTotal})
                      </span>
                    )}
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1" title={`${p.tokensRemaining}/6 Prediction tokens remaining`}>
                    {Array.from({ length: 6 }, (_, ci) => (
                      <span
                        key={ci}
                        style={ci < p.tokensRemaining ? { backgroundColor: chipColor } : undefined}
                        className={`w-2 h-2 rounded-full ${
                          ci < p.tokensRemaining
                            ? 'opacity-90'
                            : 'bg-white/[0.08]'
                        }`}
                      />
                    ))}
                    {pCanDD && (
                      <span
                        title="Double Down available (stack 2 tokens: 2× regular, or 3× Opening with High-Risk)"
                        className="ml-1 px-1 py-px rounded bg-white/[0.07] border border-white/[0.12] font-mono font-semibold text-[8.5px] text-zinc-200"
                      >
                        DD
                      </span>
                    )}
                  </div>
                  <span className="text-[10.5px] text-zinc-400 font-medium">
                    {statusText} · {p.handCount} cards
                  </span>
                </div>

                {lastMove && (
                  <div className="mt-1.5 pt-1.5 border-t border-white/[0.06] text-[10.5px] text-zinc-400 truncate">
                    Last: <span className="text-zinc-200 font-mono">{formatCompactMove(lastMove)}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. QUIET RECENT ACTIVITY STRIP */}
      <section
        aria-label="Recent Table Moves"
        className="rounded-xl bg-[#141519]/85 border border-white/[0.07] px-3 py-2 space-y-1.5"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 text-[11px] text-zinc-400 min-w-0">
            <span className="font-medium uppercase tracking-[0.12em] text-zinc-500 shrink-0">
              Activity
            </span>
            {highlightMoves.length === 0 ? (
              <span className="truncate">
                Season {view.seasonNumber} opened with 2 starter artworks. Place an opening High-Risk wager clockwise or skip to begin.
              </span>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {highlightMoves.map((m) => {
                  const cColor = seatColors.get(m.playerId) ?? m.playerColor;
                  return (
                    <span
                      key={m.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] border border-white/[0.08] px-2.5 py-0.5 text-[11px] text-zinc-300"
                    >
                      <span
                        style={{ backgroundColor: cColor }}
                        className="w-2 h-2 rounded-full shrink-0"
                      />
                      <span className="font-medium text-zinc-100">{m.playerName}:</span>
                      <span className="font-mono text-zinc-300">{formatCompactMove(m)}</span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {recentMoves.length > 0 && (
            <button
              type="button"
              onClick={() => setShowMoveTrail((s) => !s)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-100 transition cursor-pointer shrink-0"
            >
              <span>Log ({recentMoves.length})</span>
              {showMoveTrail ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
        </div>

        {showMoveTrail && recentMoves.length > 0 && (
          <div className="pt-1.5 border-t border-white/[0.06] max-h-36 overflow-y-auto space-y-1 text-[11px] font-mono">
            {[...recentMoves].reverse().map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2 text-zinc-400">
                <span>
                  #{m.id} {m.playerAvatar} <span className="text-zinc-200">{m.playerName}</span>
                </span>
                <span className="text-zinc-300">{formatCompactMove(m)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. OPENING HIGH-RISK / TRIPLE 3X WAGER BAR (CLOCKWISE) */}
      {view.phase === 'HIGH_RISK_BET' && (
        <section className="rounded-2xl bg-[#18191e]/95 border border-[#d4b982]/35 px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 shadow-lg">
          <div className="text-xs space-y-0.5">
            <div className="font-semibold text-zinc-100 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#d4b982]" />
              Opening High-Risk Wager · {seasonLabel}
            </div>
            <div className="text-zinc-400">
              {!me.hasResolvedHighRisk && isYourTurn
                ? `Your turn: choose ${highRiskUseDouble ? 'Double Down (2 tokens + High-Risk = 3×)' : '1 token + High-Risk (2×)'}, then tap an open slot below — or skip.`
                : `Waiting for ${activeOpeningPlayer?.name ?? 'next curator'}’s opening wager (clockwise).`}
            </div>
          </div>

          {!me.hasResolvedHighRisk && isYourTurn && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex rounded-xl bg-black/35 border border-white/[0.09] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    playChipPlace();
                    setHighRiskUseDouble(false);
                  }}
                  className={`h-8 px-3 rounded-lg font-semibold text-xs transition cursor-pointer ${
                    !highRiskUseDouble
                      ? 'bg-[#f2ede2] text-[#141518] shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  1 Token + HR (2×)
                </button>

                {ddAvailable && (
                  <button
                    type="button"
                    onClick={() => {
                      playChipPlace();
                      setHighRiskUseDouble(true);
                    }}
                    className={`h-8 px-3 rounded-lg font-semibold text-xs transition cursor-pointer ${
                      highRiskUseDouble
                        ? 'bg-[#f2ede2] text-[#141518] shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    2 Tokens + HR (3×)
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedBet(null);
                  sendAction({ type: 'SKIP_HIGH_RISK' }, 'chip');
                }}
                className="h-9 px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] text-zinc-300 font-medium text-xs border border-white/[0.09] transition cursor-pointer"
              >
                Skip
              </button>
            </div>
          )}
        </section>
      )}

      {/* FINAL ROUND BANNER (SIMULTANEOUS SECRET PLAY) */}
      {isFinalRound && (
        <section className="rounded-2xl bg-[#1a1618]/95 border border-rose-400/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-rose-300 shrink-0" />
            <span className="font-semibold text-zinc-100">
              Final Simultaneous Round · {seasonLabel}
            </span>
            <span className="text-zinc-400">
              {myFinalSubmitted
                ? 'Locked ✓ — waiting for remaining curators to reveal together.'
                : `Secretly pick 2 works to hang; your last card is discarded facedown${(view.houseDeckCount ?? 0) > 0 ? ` (+${view.houseDeckCount} House cards reveal too)` : ''}.`}
            </span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-400/30 text-[10.5px] font-medium text-rose-200">
            Betting Closed
          </span>
        </section>
      )}

      {/* 4. SEASON SUMMARY PANEL */}
      {view.phase === 'SEASON_SUMMARY' && (
        <section className="rounded-2xl bg-[#18191e]/95 border border-white/[0.12] p-4 space-y-3 shadow-xl">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="font-display font-bold text-base text-zinc-100">
                Season {view.seasonNumber} Exhibition Closed
                {isOfficialMode && (
                  <span className="ml-2 text-xs font-mono font-semibold text-[#d4b982]">
                    {qualifiedTracks}/5 Tracks ≥5
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-400">
                {isOfficialMode
                  ? 'Tracks cap at 10; game ends once every Category has a curator at 5+. Only 5–10 tracks count at endgame (≤1 token left recovers all 6).'
                  : 'Winning tokens returned; curators with ≤1 token left automatically recover all 6.'}
              </p>
            </div>
            {isYourTurn && (
              <button
                type="button"
                onClick={() => sendAction({ type: 'NEXT_SEASON' }, 'gavel')}
                className="h-9 px-4 rounded-xl bg-[#f2ede2] hover:bg-white text-[#141518] font-semibold text-xs shadow cursor-pointer"
              >
                Start Season {view.seasonNumber + 1}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
            {view.players.map((p) => {
              const rawTotal = p.rawPrestige ?? p.prestige;
              return (
                <div
                  key={p.id}
                  className="rounded-xl bg-black/25 border border-white/[0.08] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="font-medium text-zinc-100 flex items-center gap-2 min-w-0 truncate">
                    <span
                      style={{ backgroundColor: seatColors.get(p.id) ?? '#d46a74' }}
                      className="w-2 h-2 rounded-full inline-block shrink-0"
                    />
                    {p.avatar} {p.name}
                  </span>
                  <span className="font-mono text-zinc-300 shrink-0">
                    <span className="text-emerald-300">+{p.lastSeasonDelta}</span> →{' '}
                    <span className="text-[#d4b982] font-semibold">{p.prestige}</span>
                    {isOfficialMode && rawTotal > p.prestige && (
                      <span className="text-zinc-500 text-[10px]">/{rawTotal}</span>
                    )}{' '}
                    ({p.tokensRemaining} tok)
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. THE 5-COLUMN MUSEUM GALLERY BOARD */}
      <section aria-label="Museum Exhibition Gallery Board" className="classic-art-board-frame rounded-2xl p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.07] text-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center gap-1.5 font-display font-bold text-sm text-zinc-100">
              <Landmark className="w-4 h-4 text-[#d4b982]" />
              The Grand Gallery
            </span>
            <span className="text-zinc-500">·</span>
            <span className="text-zinc-400">{seasonLabel}</span>
            {isOfficialMode && (
              <span
                title="Official Rules: game ends after a Season where all 5 Categories have at least 1 curator at 5+ Prestige"
                className="px-2 py-0.5 rounded-full bg-[#d4b982]/12 border border-[#d4b982]/35 font-mono text-[10.5px] text-[#e6d2a2]"
              >
                {qualifiedTracks}/5 Tracks ≥5
              </span>
            )}
            {(view.houseDeckCount ?? 0) > 0 && (
              <span
                title="Official 2-player variant: 1 House card reveals every regular turn, last 2 on the final round"
                className="px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-300/35 font-mono text-[10.5px] text-indigo-200"
              >
                House Deck: {view.houseDeckCount}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-full bg-white/[0.04] border border-white/[0.08] font-mono text-[10.5px] text-zinc-400">
              {view.hiddenRemovedCount} hidden
            </span>
            <span className="lg:hidden text-[10.5px] text-zinc-500">
              ⇄ Swipe galleries
            </span>
          </div>

          {hintsEnabled && handNetSummary && (
            <span className="text-[11px] font-mono text-zinc-400">
              Hand: <span className="text-zinc-200">{handNetSummary}</span>
            </span>
          )}
        </div>

        {/* 5 Side-by-Side Gallery Columns */}
        <div className="overflow-x-auto pb-1">
          <div className="grid grid-cols-5 gap-2.5 min-w-[820px] lg:min-w-0">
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
                  className={`rounded-xl border flex flex-col overflow-hidden transition ${
                    isColHighlighted
                      ? 'border-[#e5dcc8]/55 ring-1 ring-[#e5dcc8]/30 shadow-lg'
                      : ex.accentBorder
                  } ${ex.columnTint}`}
                >
                  {/* Thin 3px muted pigment accent bar */}
                  <div className="h-[3px] w-full shrink-0" style={{ backgroundColor: ex.hex }} />

                  {/* Column Header */}
                  <div className={`bg-gradient-to-b ${ex.headerBg} p-2.5 border-b border-white/[0.07] space-y-2.5`}>
                    <button
                      type="button"
                      onClick={() => setExpandedEx(isExpanded ? null : ex.id)}
                      title="View all works hung in this gallery"
                      className="w-full text-left flex items-center gap-2.5 group cursor-pointer"
                    >
                      <img
                        src={ex.artUrl}
                        alt={ex.name}
                        loading="lazy"
                        decoding="async"
                        className="w-9 h-9 rounded-lg object-cover border border-white/[0.12] shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-display font-semibold text-sm text-zinc-100 group-hover:text-white truncate leading-tight">
                          {ex.name}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5 font-mono text-[10px]">
                          <span className="text-emerald-300/90">+{g.positive}</span>
                          <span className="text-rose-300/90">−{g.negative}</span>
                          <span className="text-zinc-500">({g.cards.length})</span>
                        </div>
                      </div>
                    </button>

                    {/* Compact Category Prestige Track (0-10; 5+ qualifies!) */}
                    <div
                      title="Category Prestige Track (max 10; 5+ counts toward final score and triggers endgame once all 5 categories qualify)"
                      className="rounded-lg bg-black/30 border border-white/[0.06] px-1.5 py-1 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[8.5px] font-mono uppercase tracking-wider">
                        <span className="text-zinc-500">Track (5+ scores)</span>
                        {view.players.some((p) => (p.categoryPrestige?.[ex.id] ?? 0) >= 5) && (
                          <span className="text-emerald-300 font-bold">✓ 5+</span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {view.players.map((p) => {
                          const val = p.categoryPrestige?.[ex.id] ?? 0;
                          const qualified = val >= 5;
                          return (
                            <span
                              key={p.id}
                              title={`${p.name}: ${val}/10 in ${ex.name}${qualified ? ' (Qualified!)' : ' (Need 5+ to score)'}`}
                              className={`inline-flex items-center gap-1 px-1 py-px rounded font-mono text-[9px] border ${
                                qualified
                                  ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200 font-bold'
                                  : 'bg-white/[0.03] border-white/[0.07] text-zinc-400'
                              }`}
                            >
                              <span
                                style={{ backgroundColor: seatColors.get(p.id) ?? '#d46a74' }}
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                              />
                              {val}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    {/* Clean Net Art Line */}
                    <div className="flex items-baseline justify-between px-0.5 font-mono">
                      <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500">
                        Net Art
                      </span>
                      <span className="font-semibold text-zinc-100 text-sm">
                        {g.net}
                        {delta !== 0 && (
                          <span className="ml-1.5 text-xs text-[#d4b982]">→ {projectedNet}</span>
                        )}
                      </span>
                    </div>

                    {/* Hung Artworks Wall */}
                    <MiniGalleryWall
                      cards={g.cards}
                      newCardIds={newCardIds}
                      exhibition={ex}
                      onInspect={setInspectedCard}
                    />

                    {isExpanded && (
                      <div className="pt-1.5 border-t border-white/[0.07] flex flex-col gap-1 max-h-36 overflow-y-auto">
                        {g.cards.length === 0 ? (
                          <span className="text-[10px] text-zinc-500">Empty gallery.</span>
                        ) : (
                          g.cards.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setInspectedCard(c)}
                              className="w-full text-left flex items-center gap-2 px-1.5 py-1 rounded-md bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.06] text-[10px] cursor-pointer transition"
                            >
                              <img
                                src={getCardArtUrl(c, ex)}
                                alt={c.title}
                                loading="lazy"
                                decoding="async"
                                className={`w-5 h-6 rounded-sm object-cover shrink-0 ${getCardFocalClass(c)} ${
                                  c.value < 0 ? 'sepia-[0.5]' : ''
                                }`}
                              />
                              <span className="truncate text-zinc-200">
                                <span className={c.value > 0 ? 'text-emerald-300 font-mono' : 'text-rose-300 font-mono'}>
                                  {c.value > 0 ? '+1' : '−1'}
                                </span>{' '}
                                {c.title}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Minimalist Vertical Betting Ladder */}
                  <div className="flex-1 p-2 space-y-1 flex flex-col justify-between bg-[#131418]">
                    {BET_SLOTS.map((sl, slotIdx) => {
                      const occupant = view.bets.find(
                        (b) => b.exhibition === ex.id && b.slotId === sl.id,
                      );
                      const owner = occupant
                        ? view.players.find((p) => p.id === occupant.playerId)
                        : null;
                      const ownerColor = occupant
                        ? seatColors.get(occupant.playerId) ?? '#d46a74'
                        : '#d46a74';
                      const isPicked =
                        selectedBet?.exhibition === ex.id && selectedBet.slotId === sl.id;
                      const isCurrentNet = sl.matches(g.net);
                      const isProjectedNet = delta !== 0 && sl.matches(projectedNet);
                      const isNewBet = newBetKeys.has(`${ex.id}:${sl.id}`);
                      const canTap =
                        !occupant &&
                        isYourTurn &&
                        me.tokensRemaining > 0 &&
                        ((view.phase === 'HIGH_RISK_BET' &&
                          !me.hasResolvedHighRisk &&
                          me.tokensRemaining >= (highRiskUseDouble ? 2 : 1)) ||
                          (view.phase === 'SEASON_PLAY' &&
                            me.tokensRemaining >= (betUseDouble ? 2 : 1)));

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
                          {slotIdx === 4 && (
                            <div className="flex items-center gap-1.5 py-1 px-1">
                              <span className="text-[8px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                                Rarity ≤4
                              </span>
                              <div className="flex-1 h-px bg-white/[0.08]" />
                              <span className="text-[8px] font-medium uppercase tracking-[0.12em] text-zinc-500">
                                Grand ≥5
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
                            className={`w-full min-h-[42px] rounded-lg border px-2 py-1 flex items-center justify-between gap-1.5 transition ${
                              occupant
                                ? isCurrentNet
                                  ? 'bg-emerald-500/[0.12] border-emerald-400/45'
                                  : isSeasonScored
                                    ? 'bg-white/[0.02] border-rose-400/25'
                                    : 'bg-white/[0.04] border-white/[0.14]'
                                : isPicked
                                  ? 'bg-[#f2ede2] text-[#141518] border-[#f2ede2] shadow cursor-pointer'
                                  : canTap
                                    ? isProjectedNet && hintsEnabled
                                      ? 'bg-[#d4b982]/[0.12] border-[#d4b982]/45 hover:bg-[#d4b982]/[0.18] cursor-pointer'
                                      : isCurrentNet && hintsEnabled
                                        ? 'bg-emerald-500/[0.09] border-emerald-400/35 hover:border-white/30 cursor-pointer'
                                        : 'bg-white/[0.025] border-white/[0.07] hover:bg-white/[0.06] hover:border-white/[0.18] cursor-pointer'
                                    : isCurrentNet
                                      ? 'bg-emerald-500/[0.07] border-emerald-400/25 cursor-default'
                                      : 'bg-black/15 border-white/[0.04] opacity-55 cursor-default'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`font-mono font-semibold text-xs w-6 text-center rounded py-0.5 ${
                                  isPicked
                                    ? 'bg-black/10 text-[#141518]'
                                    : isCurrentNet
                                      ? 'text-emerald-300'
                                      : 'text-zinc-200'
                                }`}
                              >
                                {sl.label}
                              </span>

                              <div className="flex flex-col items-start leading-tight">
                                <span
                                  className={`font-mono font-medium text-[10.5px] ${
                                    isPicked ? 'text-[#141518]' : 'text-[#d4b982]'
                                  }`}
                                >
                                  {effectivePts}
                                  {view.phase === 'HIGH_RISK_BET' && (
                                    <span className="ml-1 text-[9px] opacity-75">
                                      ({openMult}×)
                                    </span>
                                  )}
                                </span>
                                {isProjectedNet && hintsEnabled ? (
                                  <span
                                    className={`text-[8px] font-medium uppercase tracking-wide ${
                                      isPicked ? 'text-[#141518]/80' : 'text-[#d4b982]'
                                    }`}
                                  >
                                    After play
                                  </span>
                                ) : isCurrentNet ? (
                                  <span
                                    className={`text-[8px] font-medium uppercase tracking-wide ${
                                      isPicked ? 'text-[#141518]/80' : 'text-emerald-300/85'
                                    }`}
                                  >
                                    Current
                                  </span>
                                ) : null}
                              </div>
                            </div>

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
                                style={{ backgroundColor: seatColors.get(me.id) ?? '#d46a74' }}
                                className="prediction-chip w-7 h-7 rounded-full border border-white flex items-center justify-center text-xs"
                              >
                                {me.avatar}
                              </div>
                            ) : (
                              <span
                                className={`w-6 h-6 rounded-full border border-dashed ${
                                  canTap ? 'border-white/25' : 'border-white/[0.08]'
                                }`}
                              />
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

      {/* 6. HAND TRAY */}
      {me.hand && (
        <section className="rounded-2xl bg-[#131418]/92 border border-white/[0.08] p-3.5 space-y-2.5 shadow-lg">
          <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
            <span className="font-semibold uppercase tracking-[0.12em] text-zinc-300">
              Your Collection ({hand.length})
            </span>
            <span className="text-[11px] text-zinc-500">
              {view.phase === 'FINAL_ROUND'
                ? myFinalSubmitted
                  ? 'Final artworks locked — awaiting remaining curators'
                  : 'Select 2 artworks to hang; your last card will be discarded hidden.'
                : view.phase === 'SEASON_PLAY' && isYourTurn
                  ? `Select ${needCards} artwork(s)${(view.houseDeckCount ?? 0) > 0 ? ' (+1 House card auto-reveals)' : ''} · Tap any open slot above to bet · Flip for deck counts`
                  : 'Hover a card to highlight its gallery wing · Click expand to inspect full painting'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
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
                disabled={
                  !isYourTurn ||
                  (view.phase !== 'SEASON_PLAY' && view.phase !== 'FINAL_ROUND') ||
                  myFinalSubmitted
                }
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

      {/* 7. FLOATING ACTION DOCK */}
      {(view.phase === 'SEASON_PLAY' || (view.phase === 'FINAL_ROUND' && !myFinalSubmitted)) &&
        isYourTurn && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl bg-[#141519]/95 text-zinc-100 border border-white/[0.14] px-4 py-2.5 shadow-2xl backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap font-semibold text-zinc-100">
              <span>Hang {selectedCards.length}/{needCards}:</span>
              {selectedCards.map((cid) => {
                const c = hand.find((x) => x.id === cid);
                if (!c) return null;
                const ex = EX_META.find((e) => e.id === c.exhibition)!;
                return (
                  <span
                    key={cid}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.07] border border-white/[0.10] font-mono text-[10px] text-zinc-200"
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: ex.hex }} />
                    {c.value > 0 ? '+1' : '−1'} {ex.short}
                  </span>
                );
              })}
              {isFinalRound && selectedCards.length === needCards && hand.length === 3 && (
                <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/30 font-mono text-[10px] text-rose-200">
                  +1 Hidden Discard
                </span>
              )}
            </div>
            <div className="text-zinc-400 flex flex-wrap items-center gap-2">
              {isFinalRound ? (
                <span className="text-rose-200/90">
                  Final simultaneous round — betting closed
                </span>
              ) : selectedBet && selectedBetEx && selectedBetSlot ? (
                <>
                  <span>
                    Bet: <strong className="text-zinc-200">{selectedBetEx.name}</strong> [{selectedBetSlot.label}] (
                    {selectedBetSlot.pts * (betUseDouble ? 2 : 1)} pts)
                  </span>
                  {ddAvailable && (
                    <button
                      type="button"
                      onClick={() => {
                        playChipPlace();
                        setBetUseDouble((d) => !d);
                      }}
                      className={`px-2 py-0.5 rounded font-mono font-semibold text-[10.5px] border cursor-pointer transition ${
                        betUseDouble
                          ? 'bg-[#f2ede2] text-[#141518] border-[#f2ede2]'
                          : 'bg-white/[0.06] text-zinc-200 border-white/[0.12]'
                      }`}
                    >
                      {betUseDouble ? '2× Double Down (2 tok)' : 'Double Down (2 tok)'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBet(null);
                      setBetUseDouble(false);
                    }}
                    className="text-zinc-400 hover:text-zinc-100 underline text-[11px] shrink-0 cursor-pointer"
                  >
                    Clear
                  </button>
                </>
              ) : (
                <span>
                  Optional: tap an open slot above to place a prediction token
                  {(view.houseDeckCount ?? 0) > 0 ? ' · +1 House card auto-reveals' : ''}
                </span>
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
            className="h-9 px-4 rounded-xl bg-[#f2ede2] hover:bg-white disabled:opacity-35 text-[#141518] font-semibold text-xs shadow shrink-0 cursor-pointer disabled:cursor-default transition"
          >
            {isFinalRound && hand.length === 3
              ? 'Lock Final 2 & Discard 1'
              : selectedBet
                ? betUseDouble
                  ? 'Hang & Double Down'
                  : 'Hang & Lock Bet'
                : `Hang ${selectedCards.length}/${needCards} Works`}
          </button>
        </div>
      )}

      <MuseumArtworkLightbox card={inspectedCard} onClose={() => setInspectedCard(null)} />
    </div>
  );
}
