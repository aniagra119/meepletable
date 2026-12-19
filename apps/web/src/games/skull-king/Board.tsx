import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Check,
  Crown,
  Eye,
  Flag,
  History,
  Lock,
  ShieldAlert,
  Sparkles,
  Swords,
  X,
} from 'lucide-react';
import type { GameBoardProps } from '../types';
import {
  playCardSnap,
  playShipBell,
  playSwordClash,
  playTrickSweep,
} from '../../lib/sound';
import {
  previewLiveTrickWinner,
  SkullCardTile,
  SkullSuitPill,
  SUIT_META,
  type SkullCard,
  type SkullKingView,
} from './SkullKingCards';

export function SkullKingBoard({
  view: rawView,
  viewerId,
  isYourTurn,
  hintsEnabled,
  onAction,
}: GameBoardProps) {
  const view = rawView as SkullKingView;
  const viewer = view.players.find((p) => p.id === viewerId);

  const [pendingBid, setPendingBid] = useState<number>(0);
  const [tigressCardId, setTigressCardId] = useState<string | null>(null);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [showHierarchy, setShowHierarchy] = useState(false);

  const prevRoundRef = useRef(view.roundNumber);
  const prevPhaseRef = useRef(view.phase);
  const prevTrickLenRef = useRef(view.trick.length);
  const prevLastTrickRef = useRef(view.lastTrickSummary);

  useEffect(() => {
    setPendingBid(0);
    setTigressCardId(null);
    setShowLastTrick(false);
  }, [view.roundNumber, view.phase]);

  // Contextual galleon foley
  useEffect(() => {
    if (view.roundNumber !== prevRoundRef.current) {
      playShipBell();
    } else if (view.phase !== prevPhaseRef.current && view.phase === 'TRICK_PLAY') {
      playShipBell();
    } else if (
      view.lastTrickSummary &&
      view.lastTrickSummary !== prevLastTrickRef.current
    ) {
      playTrickSweep();
    } else if (view.trick.length > prevTrickLenRef.current) {
      const latest = view.trick[view.trick.length - 1];
      if (
        latest &&
        (latest.card.kind === 'skull_king' ||
          latest.card.kind === 'pirate' ||
          latest.card.kind === 'mermaid' ||
          (latest.card.kind === 'tigress' && latest.tigressAs === 'pirate'))
      ) {
        playSwordClash();
      } else {
        playCardSnap();
      }
    }

    prevRoundRef.current = view.roundNumber;
    prevPhaseRef.current = view.phase;
    prevTrickLenRef.current = view.trick.length;
    prevLastTrickRef.current = view.lastTrickSummary;
  }, [view.roundNumber, view.phase, view.trick, view.lastTrickSummary]);

  const legalSet = useMemo(() => new Set(view.legalCardIds), [view.legalCardIds]);
  const liveLeader = useMemo(
    () => previewLiveTrickWinner(view.trick, view.ledSuit),
    [view.trick, view.ledSuit],
  );

  const isMyPlayTurn = isYourTurn && view.phase === 'TRICK_PLAY';
  const lockedBidsCount = view.players.filter((p) => p.hasBid).length;
  const currentActor = view.players.find((p) => p.id === view.currentPlayerId);

  const handleCardClick = (card: SkullCard) => {
    if (!isMyPlayTurn || !legalSet.has(card.id)) return;
    if (card.kind === 'tigress') {
      setTigressCardId(card.id);
      return;
    }
    setTigressCardId(null);
    onAction({ type: 'PLAY_CARD', cardId: card.id });
  };

  // Adaptive Turn Manager column sizing for 2 to 8 seats
  const crewGridCols =
    view.players.length <= 2
      ? 'grid-cols-2 max-w-xl mx-auto'
      : view.players.length === 3
        ? 'grid-cols-1 sm:grid-cols-3'
        : view.players.length === 4
          ? 'grid-cols-2 sm:grid-cols-4'
          : view.players.length <= 6
            ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-6'
            : 'grid-cols-2 sm:grid-cols-4 xl:grid-cols-8';

  const strongEstimate = useMemo(() => {
    if (!viewer?.hand) return 0;
    return viewer.hand.filter(
      (c) =>
        c.kind === 'skull_king' ||
        c.kind === 'pirate' ||
        c.kind === 'mermaid' ||
        (c.kind === 'number' && (c.suit === 'jolly_roger' || c.value >= 12)),
    ).length;
  }, [viewer?.hand]);

  return (
    <div className="max-w-[1240px] mx-auto px-2.5 sm:px-4 py-3 space-y-3 select-none">
      {/* 1. Adaptive 2-8 Seat Corsair Crew Turn Manager */}
      <div className={`grid gap-1.5 sm:gap-2 ${crewGridCols}`}>
        {view.players.map((p) => {
          const isMe = p.id === viewerId;
          const isActive =
            (view.phase === 'BIDDING' && !p.hasBid) ||
            (view.phase !== 'BIDDING' &&
              view.phase !== 'GAME_OVER' &&
              view.currentPlayerId === p.id);
          const onTarget = p.bid !== null && p.tricksWon === p.bid;
          const bust = p.bid !== null && p.tricksWon > p.bid;

          return (
            <div
              key={p.id}
              className={`relative rounded-xl border px-2.5 py-2 transition backdrop-blur-sm ${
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
                <span className="text-xs font-bold text-[#e6d2a2] tabular-nums shrink-0">
                  {p.score}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                {view.phase === 'BIDDING' ? (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold px-1.5 py-0.5 rounded-md ${
                      p.hasBid
                        ? 'bg-white/[0.06] text-[#8ec3a6] border border-[#6fa88b]/30'
                        : 'bg-white/[0.05] text-zinc-300 border border-white/[0.10]'
                    }`}
                  >
                    {p.hasBid ? (
                      <>
                        <Lock className="w-2.5 h-2.5" />
                        {isMe && p.bid !== null ? `Bid ${p.bid}` : 'Locked'}
                      </>
                    ) : (
                      'Bidding…'
                    )}
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold px-1.5 py-0.5 rounded-md border tabular-nums ${
                      onTarget
                        ? 'bg-[#17211c] border-[#6fa88b]/40 text-[#b7dac7]'
                        : bust
                          ? 'bg-[#26181a] border-[#c97b84]/40 text-[#e8c6ca]'
                          : 'bg-white/[0.05] border-white/[0.10] text-zinc-200'
                    }`}
                  >
                    Won {p.tricksWon}/{p.bid ?? 0}
                  </span>
                )}

                <div className="flex items-center gap-1.5 text-zinc-400 font-medium shrink-0">
                  {p.bonusPoints > 0 && (
                    <span
                      className={`font-semibold ${
                        bust || (view.phase === 'ROUND_SUMMARY' && p.tricksWon !== p.bid)
                          ? 'text-[#c97b84]/70 line-through'
                          : 'text-[#d4b982]'
                      }`}
                      title={
                        bust || (view.phase === 'ROUND_SUMMARY' && p.tricksWon !== p.bid)
                          ? 'Bonus forfeited unless exact bid is met'
                          : 'Accumulated bonus points'
                      }
                    >
                      +{p.bonusPoints}
                    </span>
                  )}
                  <span>{p.handCount}🃏</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 2. Central Pirate Deck Arena */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#141519]/92 backdrop-blur-md shadow-xl p-3 sm:p-4 space-y-3">
        {/* Arena Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/[0.12] px-2.5 py-1 text-[11px] font-semibold text-zinc-100">
              <Anchor className="w-3.5 h-3.5 text-[#d4b982]" />
              Round {view.roundNumber}/{view.totalRounds}
              <span className="text-zinc-400 font-normal">
                • {view.cardsThisRound} {view.cardsThisRound === 1 ? 'card' : 'cards'}
              </span>
            </span>

            {view.phase === 'TRICK_PLAY' && (
              view.ledSuit ? (
                <SkullSuitPill suit={view.ledSuit} />
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] border border-white/[0.10] px-2.5 py-1 text-[11px] font-medium text-zinc-300">
                  {view.trick.length === 0
                    ? 'Lead any card'
                    : view.suitLockedNone
                      ? 'No led suit (Character lead)'
                      : 'Escape led — next numbered card sets suit'}
                </span>
              )
            )}

            {view.phase === 'BIDDING' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] border border-white/[0.10] px-2.5 py-1 text-[11px] font-medium text-[#e6d2a2]">
                Simultaneous Bid • {lockedBidsCount}/{view.players.length} locked
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {view.lastTrick && view.lastTrick.length > 0 && (
              <button
                type="button"
                onClick={() => setShowLastTrick((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                  showLastTrick
                    ? 'bg-[#f2ede2] text-[#121316] border-[#f2ede2]'
                    : 'bg-white/[0.05] border-white/[0.10] text-zinc-300 hover:bg-white/[0.10]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Last Trick
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHierarchy((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                showHierarchy
                  ? 'bg-[#f2ede2] text-[#121316] border-[#f2ede2]'
                  : 'bg-white/[0.05] border-white/[0.10] text-zinc-300 hover:bg-white/[0.10]'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              Hierarchy
            </button>
          </div>
        </div>

        {/* Collapsible Hierarchy & Bonus Legend */}
        {showHierarchy && (
          <div className="rounded-xl bg-black/35 border border-white/[0.08] p-2.5 text-[11px] text-zinc-300 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-[#6da4bd] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-zinc-100">Triangle Clash</div>
                <div className="text-zinc-400">
                  Mermaid &gt; Skull King (+40) &gt; Pirate (+30) &gt; Mermaid (+20)
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Swords className="w-4 h-4 text-[#c97b84] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-zinc-100">Suits &amp; Trump</div>
                <div className="text-zinc-400">
                  Follow led suit if able. Jolly Roger beats Parrot, Treasure &amp; Sea Map.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Crown className="w-4 h-4 text-[#d4b982] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-zinc-100">14s &amp; 0-Bid Scoring</div>
                <div className="text-zinc-400">
                  Suit 14 = +10, Black 14 = +20. Exact 0 bid = ±10 × cards dealt.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Last Trick Drawer */}
        {showLastTrick && view.lastTrick && (
          <div className="rounded-xl bg-black/35 border border-white/[0.08] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#d4b982]" />
                {view.lastTrickSummary ?? 'Previous Trick'}
              </span>
              <button
                type="button"
                onClick={() => setShowLastTrick(false)}
                className="text-zinc-500 hover:text-zinc-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
              {view.lastTrick.map((t) => {
                const owner = view.players.find((p) => p.id === t.playerId);
                const wonLast = t.playerId === view.lastTrickWinnerId;
                return (
                  <div key={`${t.playerId}-${t.card.id}`} className="flex flex-col items-center gap-1">
                    <SkullCardTile
                      card={t.card}
                      tigressAs={t.tigressAs}
                      size="compact"
                      winningGlow={wonLast}
                      hintsEnabled={false}
                      footerTag={owner?.name}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* BIDDING STAGE */}
        {view.phase === 'BIDDING' && (
          <div className="py-2 sm:py-4 flex flex-col items-center text-center gap-3">
            {viewer && !viewer.hasBid ? (
              <>
                <div className="space-y-1">
                  <div className="font-display text-lg sm:text-xl font-bold text-zinc-100">
                    Call Your Tricks for Round {view.roundNumber}
                  </div>
                  {hintsEnabled && (
                    <p className="text-xs text-zinc-400 max-w-md">
                      Exact bid pays 20 pts/trick + bonuses (or +{view.cardsThisRound * 10} for 0
                      tricks). You hold ~{strongEstimate} strong trump/character card
                      {strongEstimate === 1 ? '' : 's'}.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2 max-w-lg">
                  {Array.from({ length: view.cardsThisRound + 1 }, (_, n) => {
                    const active = pendingBid === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setPendingBid(n)}
                        className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full font-display font-bold text-base transition border cursor-pointer ${
                          active
                            ? 'bg-[#f2ede2] text-[#121316] border-[#f2ede2] scale-105'
                            : 'bg-black/35 text-zinc-200 border-white/[0.12] hover:border-white/30'
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => onAction({ type: 'SUBMIT_BID', bid: pendingBid })}
                  className="px-6 py-2.5 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-sm shadow transition active:scale-[0.99] flex items-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  Lock Secret Bid: {pendingBid} {pendingBid === 1 ? 'Trick' : 'Tricks'}
                </button>
              </>
            ) : (
              <div className="rounded-xl bg-black/30 border border-white/[0.10] px-4 py-3 text-sm text-zinc-200 flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#6fa88b] shrink-0" />
                <span>
                  Your secret bid of <strong>{viewer?.bid ?? 0}</strong> is sealed — waiting for{' '}
                  {view.players.length - lockedBidsCount} more crewmate
                  {view.players.length - lockedBidsCount === 1 ? '' : 's'}…
                </span>
              </div>
            )}
          </div>
        )}

        {/* TRICK PLAY STAGE */}
        {view.phase === 'TRICK_PLAY' && (
          <div className="min-h-[188px] flex flex-col items-center justify-center gap-3 py-1">
            {view.trick.length === 0 ? (
              <div className="text-center space-y-1.5 py-6">
                <div className="inline-flex items-center gap-1.5 text-zinc-500 text-xs font-semibold uppercase tracking-widest">
                  <Flag className="w-3.5 h-3.5" />
                  Clean Horizon
                </div>
                <div className="text-sm sm:text-base font-semibold text-zinc-100">
                  {isMyPlayTurn
                    ? 'You lead this trick — play any card from your hand'
                    : `Waiting for ${currentActor?.name ?? 'Captain'} to lead…`}
                </div>
                {view.lastTrickSummary && (
                  <div className="text-xs text-zinc-400">{view.lastTrickSummary}</div>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3.5">
                  {view.trick.map((play, idx) => {
                    const owner = view.players.find((p) => p.id === play.playerId);
                    const isLeading = liveLeader?.winnerId === play.playerId;
                    return (
                      <div key={play.card.id} className="flex flex-col items-center gap-1">
                        <div className="flex items-center gap-1 text-[10px] font-semibold">
                          <span className="text-zinc-500">#{idx + 1}</span>
                          <span
                            className={`truncate max-w-[90px] ${
                              isLeading ? 'text-[#d4b982]' : 'text-zinc-300'
                            }`}
                          >
                            {owner?.name}
                          </span>
                          {isLeading && <Crown className="w-3 h-3 text-[#d4b982] shrink-0" />}
                        </div>
                        <SkullCardTile
                          card={play.card}
                          tigressAs={play.tigressAs}
                          size="arena"
                          winningGlow={isLeading}
                          hintsEnabled={hintsEnabled}
                          footerTag={isLeading ? 'Winning' : undefined}
                        />
                      </div>
                    );
                  })}
                </div>

                {liveLeader && (
                  <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-white/[0.06] border border-white/[0.12] px-3 py-1 text-xs font-medium text-zinc-200">
                    <Crown className="w-3.5 h-3.5 text-[#d4b982]" />
                    <span>
                      Winning:{' '}
                      <strong className="text-[#f2ede2]">
                        {view.players.find((p) => p.id === liveLeader.winnerId)?.name}
                      </strong>{' '}
                      ({liveLeader.reason}
                      {liveLeader.bonusPoints > 0 ? ` • +${liveLeader.bonusPoints} bonus` : ''})
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ROUND SUMMARY LEDGER */}
        {view.phase === 'ROUND_SUMMARY' && (
          <div className="space-y-3 py-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold text-zinc-100">
                  Round {view.roundNumber} Plunder Ledger
                </h3>
                {view.lastTrickSummary && (
                  <p className="text-xs text-zinc-400">{view.lastTrickSummary}</p>
                )}
              </div>
              {view.currentPlayerId === viewerId ? (
                <button
                  type="button"
                  onClick={() => onAction({ type: 'NEXT_ROUND' })}
                  className="px-4 py-2 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs sm:text-sm shadow transition cursor-pointer"
                >
                  Deal Round {view.roundNumber + 1} →
                </button>
              ) : (
                <span className="px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.10] text-xs text-zinc-300">
                  Waiting for {currentActor?.name ?? 'Captain'} to deal Round {view.roundNumber + 1}…
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-black/30">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-zinc-400 border-b border-white/[0.08]">
                    <th className="py-2 px-3">Corsair</th>
                    <th className="py-2 px-2 text-center">Bid</th>
                    <th className="py-2 px-2 text-center">Won</th>
                    <th className="py-2 px-2 text-right">Base</th>
                    <th className="py-2 px-2 text-right">Bonus</th>
                    <th className="py-2 px-2 text-right">Round</th>
                    <th className="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {view.players.map((p) => {
                    const last = p.history[p.history.length - 1];
                    const hit = last && last.bid === last.won;
                    return (
                      <tr key={p.id} className="border-b border-white/[0.05] last:border-0">
                        <td className="py-2 px-3 font-semibold text-zinc-100 flex items-center gap-1.5">
                          <span>{p.avatar}</span>
                          <span>{p.name}</span>
                        </td>
                        <td className="py-2 px-2 text-center tabular-nums text-zinc-300">{last?.bid ?? 0}</td>
                        <td className="py-2 px-2 text-center tabular-nums">
                          <span
                            className={`px-1.5 py-0.5 rounded font-semibold ${
                              hit
                                ? 'bg-[#17211c] text-[#b7dac7]'
                                : 'bg-[#26181a] text-[#e8c6ca]'
                            }`}
                          >
                            {last?.won ?? 0}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums text-zinc-300">{last?.basePoints ?? 0}</td>
                        <td className="py-2 px-2 text-right tabular-nums text-[#d4b982]">
                          {last?.bonusPoints ? `+${last.bonusPoints}` : '—'}
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-semibold tabular-nums ${
                            (last?.roundTotal ?? 0) >= 0 ? 'text-[#8ec3a6]' : 'text-[#d9a0a8]'
                          }`}
                        >
                          {(last?.roundTotal ?? 0) >= 0
                            ? `+${last?.roundTotal ?? 0}`
                            : last?.roundTotal}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-[#f2ede2] tabular-nums">
                          {p.score}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* 3. Tigress Pirate/Escape Inline Choice Dock */}
      {tigressCardId && isMyPlayTurn && (
        <div className="rounded-2xl border border-[#cfa25e]/50 bg-[#16181d]/96 p-3 shadow-2xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Swords className="w-5 h-5 text-[#cfa25e] shrink-0" />
            <div>
              <div className="text-xs sm:text-sm font-semibold text-zinc-100">
                Declare Tigress Side
              </div>
              <div className="text-[11px] text-zinc-400">
                Fight as a full Pirate (+20 per Mermaid) or retreat safely as an Escape.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onAction({ type: 'PLAY_CARD', cardId: tigressCardId, tigressAs: 'pirate' });
                setTigressCardId(null);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#8f3f4a] hover:bg-[#a24a56] text-zinc-100 font-semibold text-xs flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Swords className="w-3.5 h-3.5" />
              Play as Pirate
            </button>
            <button
              type="button"
              onClick={() => {
                onAction({ type: 'PLAY_CARD', cardId: tigressCardId, tigressAs: 'escape' });
                setTigressCardId(null);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Anchor className="w-3.5 h-3.5" />
              Play as Escape
            </button>
            <button
              type="button"
              onClick={() => setTigressCardId(null)}
              className="p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 cursor-pointer"
              aria-label="Cancel Tigress choice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 4. Private Cabin Hand Tray */}
      {viewer?.hand && (
        <div className="rounded-2xl border border-white/[0.08] bg-[#141519]/92 backdrop-blur-md p-3 sm:p-4 space-y-2.5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                Your Hand ({viewer.hand.length})
              </span>
              {viewer.bid !== null && (
                <span className="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.10] text-[11px] font-medium text-[#e6d2a2]">
                  Target: {viewer.tricksWon} / {viewer.bid}
                </span>
              )}
            </div>

            {isMyPlayTurn ? (
              <span className="text-xs font-medium text-[#d9a0a8] flex items-center gap-1">
                {view.ledSuit && legalSet.size < viewer.hand.length ? (
                  <>
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Follow {SUIT_META[view.ledSuit].name} or play a character/escape
                  </>
                ) : (
                  'Tap any highlighted card to play'
                )}
              </span>
            ) : (
              <span className="text-[11px] text-zinc-500">
                {hintsEnabled ? 'Tap ↻ on any card to inspect rules & bonuses' : ''}
              </span>
            )}
          </div>

          <div className="flex flex-wrap justify-center sm:justify-start gap-2 sm:gap-2.5">
            {viewer.hand.map((card) => {
              const isLegal = isMyPlayTurn && legalSet.has(card.id);
              const isMuted = isMyPlayTurn && !isLegal;
              const isSelected = tigressCardId === card.id;
              return (
                <SkullCardTile
                  key={card.id}
                  card={card}
                  size="hand"
                  playable={isLegal}
                  muted={isMuted}
                  selected={isSelected}
                  hintsEnabled={hintsEnabled}
                  footerTag={
                    isMuted && hintsEnabled
                      ? 'Follow Suit'
                      : isLegal && card.kind === 'tigress'
                        ? 'Choose Side'
                        : undefined
                  }
                  onClick={isLegal ? () => handleCardClick(card) : undefined}
                />
              );
            })}
            {viewer.hand.length === 0 && (
              <div className="w-full py-4 text-center text-xs text-amber-200/60">
                Hand empty for this round.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
