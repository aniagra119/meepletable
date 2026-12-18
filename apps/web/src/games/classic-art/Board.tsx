import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GameBoardProps } from '../types';
import {
  BET_SLOTS,
  EX_META,
  MuseumArtworkCard,
  type BetSlotId,
  type ClassicArtAction,
  type ClassicArtView,
  type ExhibitionId,
} from './ClassicArtCards';
import { playChipPlace, playFrameHang, playGavelChime } from '../../lib/sound';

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

  const me = (viewerId ? view.players.find((p) => p.id === viewerId) : null) ?? view.players[0]!;
  const hand = me.hand ?? [];
  const needCards = Math.min(2, hand.length);

  // Audio feedback when season finishes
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

  // Clear local draft selection on season / turn changes
  useEffect(() => {
    setSelectedCards([]);
    setSelectedBet(null);
  }, [view.seasonNumber, view.phase, view.currentPlayerId]);

  const handNetSummary = useMemo(
    () =>
      EX_META.map((ex) => {
        const pos = hand.filter((c) => c.exhibition === ex.id && c.value > 0).length;
        const neg = hand.filter((c) => c.exhibition === ex.id && c.value < 0).length;
        if (pos === 0 && neg === 0) return null;
        return `${ex.name}: ${pos > 0 ? `+${pos}` : ''}${neg > 0 ? ` −${neg}` : ''}`;
      })
        .filter(Boolean)
        .join(' · '),
    [hand],
  );

  // Projected exhibition net change from currently selected cards in hand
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

  const selectedBetExName = selectedBet
    ? EX_META.find((e) => e.id === selectedBet.exhibition)?.name
    : '';
  const selectedBetSlot = selectedBet
    ? BET_SLOTS.find((s) => s.id === selectedBet.slotId)
    : null;

  return (
    <div className="max-w-[1220px] mx-auto px-2.5 sm:px-4 pt-2.5 pb-28 space-y-2.5 text-amber-50">
      {/* 1. ADAPTIVE 2-5 PLAYER CURATOR TURN MANAGER */}
      <section aria-label="Curator Turn Manager">
        <div
          className={`flex gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:grid lg:overflow-visible ${curatorGridClass}`}
        >
          {view.players.map((p) => {
            const isActive = view.activePlayerIds.includes(p.id) && view.phase !== 'GAME_OVER';
            const statusText =
              view.phase === 'HIGH_RISK_BET'
                ? p.hasResolvedHighRisk
                  ? '2× Decided ✓'
                  : '2× Pending…'
                : view.phase === 'SEASON_PLAY'
                  ? p.id === view.currentPlayerId
                    ? 'Curating…'
                    : 'Standby'
                  : view.phase === 'SEASON_SUMMARY'
                    ? `+${p.lastSeasonDelta}★ Season`
                    : `${p.prestige}★ Final`;

            return (
              <div
                key={p.id}
                className={`min-w-[172px] lg:min-w-0 shrink-0 rounded-2xl px-2.5 py-2 border-2 transition ${
                  isActive
                    ? 'bg-[#2a1220]/95 border-amber-300 ring-2 ring-amber-400/45 shadow-lg animate-turn-pulse'
                    : 'bg-[#1a0b15]/90 border-[#572d43] text-amber-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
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
                  {/* Tactile Gold Chip Pips (up to 6) */}
                  <div className="flex items-center gap-0.5" title={`${p.tokensRemaining} betting chips left`}>
                    {Array.from({ length: 6 }, (_, ci) => (
                      <span
                        key={ci}
                        className={`w-2.5 h-2.5 rounded-full border ${
                          ci < p.tokensRemaining
                            ? 'bg-amber-400 border-amber-200 shadow-xs'
                            : 'bg-black/40 border-white/15'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[10px] font-mono text-pink-200/85">
                    {statusText} · 🃏{p.handCount}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. SLIM SEASON & HAND INTEL BAR */}
      <section className="rounded-2xl bg-[#190a14]/92 border border-[#61344b] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow">
        <div className="flex items-center gap-2">
          <span className="font-display font-bold text-amber-300">
            Season {view.seasonNumber}/{view.totalSeasons}
          </span>
          <span className="text-[11px] text-pink-200/75 font-mono">
            {view.hiddenRemovedCount} hidden out of play
          </span>
        </div>
        {hintsEnabled && handNetSummary && (
          <span className="text-[11px] text-amber-100/90 truncate max-w-full">
            Your Hand: <strong className="text-amber-300">{handNetSummary}</strong>
          </span>
        )}
      </section>

      {/* 3. HIGH-RISK 2X OPENING PHASE BANNER */}
      {view.phase === 'HIGH_RISK_BET' && (
        <section className="rounded-2xl bg-[#27121b]/95 border-2 border-amber-400/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xl">
          <div className="text-xs">
            <span className="font-display font-bold text-amber-300 mr-1.5">
              Opening 2× High-Risk Prediction:
            </span>
            <span className="text-amber-100/90">
              {!me.hasResolvedHighRisk && isYourTurn
                ? 'Tap any open gallery slot below to wager for Double Prestige (2×), or skip.'
                : 'Waiting for curators to lock or skip their 2× opening predictions…'}
            </span>
          </div>
          {!me.hasResolvedHighRisk && isYourTurn && (
            <button
              type="button"
              onClick={() => {
                setSelectedBet(null);
                sendAction({ type: 'SKIP_HIGH_RISK' }, 'chip');
              }}
              className="h-8 px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#221405] font-extrabold text-xs shadow shrink-0 cursor-pointer"
            >
              Skip 2× Bet
            </button>
          )}
        </section>
      )}

      {/* 4. THE 5 GILDED EXHIBITION WALLS */}
      <section className="space-y-2" aria-label="Museum Exhibition Walls">
        {EX_META.map((ex) => {
          const g = view.gallery[ex.id];
          const delta = projectedDeltaByEx[ex.id];
          const projectedNet = Math.max(0, g.positive - g.negative + delta);
          const isExpanded = expandedEx === ex.id;

          return (
            <div
              key={ex.id}
              className={`rounded-2xl bg-[#180a13]/92 border-2 ${ex.accentBorder} p-2.5 sm:p-3 space-y-2 shadow-xl`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
                {/* Left Exhibition Banner + Live Counter */}
                <div className="lg:w-[238px] shrink-0 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedEx(isExpanded ? null : ex.id)}
                    title="Tap to inspect exhibited artworks in this gallery"
                    className="flex items-center gap-2.5 text-left group cursor-pointer"
                  >
                    <img
                      src={ex.artUrl}
                      alt={ex.name}
                      className="w-11 h-9 rounded-lg object-cover border border-[#c99e56]/70 shadow-sm shrink-0"
                    />
                    <div>
                      <div className="font-display font-bold text-sm text-amber-100 group-hover:text-amber-300 transition leading-tight">
                        {ex.name}
                      </div>
                      <div className="text-[10px] text-amber-200/70">
                        {g.cards.length} hung {isExpanded ? '▾' : '▸'}
                      </div>
                    </div>
                  </button>

                  <div className="text-right font-mono text-xs shrink-0">
                    <div>
                      <span className="text-emerald-300 font-bold">+{g.positive}</span>{' '}
                      <span className="text-rose-300 font-bold">−{g.negative}</span>
                    </div>
                    <div className="text-amber-200 font-extrabold text-[11px]">
                      Net {g.net}
                      {delta !== 0 && (
                        <span className="ml-1 text-pink-300">→ {projectedNet}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right 7 Gilded Prediction Slots */}
                <div className="flex-1 grid grid-cols-7 gap-1 sm:gap-1.5">
                  {BET_SLOTS.map((sl) => {
                    const occupant = view.bets.find(
                      (b) => b.exhibition === ex.id && b.slotId === sl.id,
                    );
                    const owner = occupant
                      ? view.players.find((p) => p.id === occupant.playerId)
                      : null;
                    const isPicked =
                      selectedBet?.exhibition === ex.id && selectedBet.slotId === sl.id;
                    const matchesNet = hintsEnabled && sl.matches(delta !== 0 ? projectedNet : g.net);
                    const canTap =
                      !occupant &&
                      isYourTurn &&
                      me.tokensRemaining > 0 &&
                      ((view.phase === 'HIGH_RISK_BET' && !me.hasResolvedHighRisk) ||
                        view.phase === 'SEASON_PLAY');

                    return (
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
                              },
                              'chip',
                            );
                          } else {
                            playChipPlace();
                            setSelectedBet(isPicked ? null : { exhibition: ex.id, slotId: sl.id });
                          }
                        }}
                        className={`h-13 rounded-xl border-2 flex flex-col items-center justify-center transition ${
                          occupant
                            ? matchesNet
                              ? 'bg-emerald-950/75 border-emerald-400 shadow-md'
                              : 'bg-[#2c1522] border-amber-400/60'
                            : isPicked
                              ? 'bg-amber-400 text-[#221405] border-white font-black ring-2 ring-amber-300/60 shadow-lg cursor-pointer'
                              : canTap
                                ? matchesNet
                                  ? 'bg-[#13261d] border-emerald-400/80 hover:border-amber-300 cursor-pointer'
                                  : 'bg-[#12070e] border-[#593347] hover:border-amber-300 cursor-pointer'
                                : 'bg-black/35 border-white/10 opacity-55 cursor-default'
                        }`}
                      >
                        {occupant ? (
                          <>
                            <span className="text-xs sm:text-sm leading-none">{owner?.avatar}</span>
                            <span className="text-[8.5px] sm:text-[9px] font-mono font-extrabold text-amber-200 mt-0.5">
                              {occupant.isHighRisk ? `${sl.label}·2×` : sl.label}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="font-mono font-extrabold text-[11px] sm:text-xs leading-none">
                              {sl.label}
                            </span>
                            <span className="text-[8.5px] sm:text-[9px] font-mono opacity-80 mt-0.5">
                              {sl.pts}★
                            </span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Optional Expandable List of Hung Works in this Exhibition */}
              {isExpanded && (
                <div className="pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
                  {g.cards.length === 0 ? (
                    <span className="text-[11px] text-amber-100/60 italic">No works hung yet.</span>
                  ) : (
                    g.cards.map((c) => (
                      <span
                        key={c.id}
                        className={`px-2 py-0.5 rounded-lg text-[10.5px] font-mono border ${
                          c.value > 0
                            ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-200'
                            : 'bg-rose-950/70 border-rose-400/45 text-rose-200'
                        }`}
                      >
                        {c.value > 0 ? '+1' : '−1'} {c.title}
                      </span>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* 5. SEASON SUMMARY GALA PANEL */}
      {view.phase === 'SEASON_SUMMARY' && (
        <section className="rounded-2xl bg-[#27121b]/95 border-2 border-amber-400/75 p-4 space-y-3 shadow-2xl">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="font-display font-bold text-base text-amber-300">
                Season {view.seasonNumber} Exhibition Closed
              </div>
              <p className="text-xs text-amber-100/80">
                Correct bets scored Prestige & refunded chips (curators below 2 chips auto-restored to 6).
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
                <span className="font-semibold">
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

      {/* 6. YOUR FRAMED ARTWORK HAND */}
      {me.hand && (
        <section className="rounded-2xl bg-[#180a13]/92 border-2 border-[#64364e] p-3 space-y-2 shadow-xl">
          <div className="flex items-center justify-between gap-2 text-xs flex-wrap">
            <span className="font-bold uppercase tracking-wider text-amber-200">
              Your Artwork Collection ({hand.length})
            </span>
            <span className="text-[11px] text-pink-200/80">
              {view.phase === 'SEASON_PLAY' && isYourTurn
                ? `Pick ${needCards} artwork(s) · Tap any open gallery slot to bet · ↻ for catalog counts`
                : 'Tap ↻ on any framed work to count unseen exhibition cards'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
            {hand.map((card) => (
              <MuseumArtworkCard
                key={card.id}
                card={card}
                selected={selectedCards.includes(card.id)}
                disabled={!isYourTurn || view.phase !== 'SEASON_PLAY'}
                exhibitedCards={view.gallery[card.exhibition].cards}
                handCards={hand}
                hiddenCount={view.hiddenRemovedCount}
                onClick={() => toggleCard(card.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* 7. FLOATING ZERO-LAYOUT-SHIFT ACTION DOCK */}
      {view.phase === 'SEASON_PLAY' && isYourTurn && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-xl rounded-2xl bg-[#190a14]/95 text-amber-50 border-2 border-amber-400/75 px-4 py-2.5 shadow-2xl backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="text-xs space-y-0.5 min-w-0">
            <div className="font-bold text-amber-300">
              Curator Turn: Selected {selectedCards.length}/{needCards} Artwork(s)
            </div>
            <div className="text-amber-100/85 truncate flex items-center gap-2">
              {selectedBet && selectedBetSlot ? (
                <>
                  <span>
                    Bet: <strong>{selectedBetExName}</strong> on <strong>{selectedBetSlot.label}</strong> ({selectedBetSlot.pts}★)
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedBet(null)}
                    className="text-pink-300 hover:text-white underline text-[11px] shrink-0"
                  >
                    Clear Bet
                  </button>
                </>
              ) : (
                <span>Optional: tap an open gallery slot above to wager a chip</span>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={selectedCards.length !== needCards}
            onClick={() => {
              sendAction(
                {
                  type: 'PLAY_TURN',
                  cardIds: selectedCards,
                  ...(selectedBet ? { bet: selectedBet } : {}),
                },
                'hang',
              );
              setSelectedCards([]);
              setSelectedBet(null);
            }}
            className="h-10 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#221405] font-extrabold text-xs shadow-md shrink-0 cursor-pointer disabled:cursor-default"
          >
            {selectedBet ? 'Hang Art & Lock Bet' : `Hang ${selectedCards.length}/${needCards} Works`}
          </button>
        </div>
      )}
    </div>
  );
}
