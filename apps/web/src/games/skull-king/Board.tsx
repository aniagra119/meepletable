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
                  ? 'bg-gradient-to-br from-rose-950/90 via-[#2a1010]/90 to-[#160a08]/95 border-amber-400/80 shadow-[0_0_16px_rgba(245,158,11,0.22)]'
                  : isMe
                    ? 'bg-[#1f120c]/88 border-amber-300/35'
                    : 'bg-[#140b08]/82 border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-1 h-4 rounded-full shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-sm shrink-0">{p.avatar}</span>
                  <span className="text-xs font-bold text-amber-50 truncate">
                    {p.name}
                    {isMe && <span className="text-amber-300/90 ml-1">(You)</span>}
                  </span>
                </div>
                <span className="text-xs font-black text-amber-300 tabular-nums shrink-0">
                  {p.score}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1 text-[10px]">
                {view.phase === 'BIDDING' ? (
                  <span
                    className={`inline-flex items-center gap-1 font-bold px-1.5 py-0.5 rounded-md ${
                      p.hasBid
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30'
                        : 'bg-amber-500/15 text-amber-200 border border-amber-400/30'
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
                    className={`inline-flex items-center gap-1 font-extrabold px-1.5 py-0.5 rounded-md border tabular-nums ${
                      onTarget
                        ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                        : bust
                          ? 'bg-rose-500/20 border-rose-400/45 text-rose-200'
                          : 'bg-white/5 border-white/15 text-amber-100'
                    }`}
                  >
                    Won {p.tricksWon}/{p.bid ?? 0}
                  </span>
                )}

                <div className="flex items-center gap-1.5 text-amber-200/75 font-semibold shrink-0">
                  {p.bonusPoints > 0 && (
                    <span
                      className={`font-black ${
                        bust || (view.phase === 'ROUND_SUMMARY' && p.tricksWon !== p.bid)
                          ? 'text-rose-300/60 line-through'
                          : 'text-amber-300'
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
      <div className="rounded-2xl border border-amber-200/15 bg-[#120907]/82 backdrop-blur-md shadow-2xl p-3 sm:p-4 space-y-3">
        {/* Arena Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/10 pb-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-950/90 border border-rose-400/40 px-2.5 py-1 text-[11px] font-black text-rose-200">
              <Anchor className="w-3.5 h-3.5 text-rose-300" />
              Round {view.roundNumber}/{view.totalRounds}
              <span className="text-rose-200/70 font-semibold">
                • {view.cardsThisRound} {view.cardsThisRound === 1 ? 'card' : 'cards'}
              </span>
            </span>

            {view.phase === 'TRICK_PLAY' && (
              view.ledSuit ? (
                <SkullSuitPill suit={view.ledSuit} />
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100/80">
                  {view.trick.length === 0
                    ? 'Lead any card'
                    : view.suitLockedNone
                      ? 'No led suit (Character lead)'
                      : 'Escape led — next numbered card sets suit'}
                </span>
              )
            )}

            {view.phase === 'BIDDING' && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/35 px-2.5 py-1 text-[11px] font-bold text-amber-200">
                Simultaneous Bid • {lockedBidsCount}/{view.players.length} locked
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {view.lastTrick && view.lastTrick.length > 0 && (
              <button
                type="button"
                onClick={() => setShowLastTrick((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  showLastTrick
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-white/5 border-white/15 text-amber-100 hover:bg-white/10'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Last Trick
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHierarchy((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                showHierarchy
                  ? 'bg-rose-400 text-slate-950 border-rose-300'
                  : 'bg-white/5 border-white/15 text-amber-100 hover:bg-white/10'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              Hierarchy
            </button>
          </div>
        </div>

        {/* Collapsible Hierarchy & Bonus Legend */}
        {showHierarchy && (
          <div className="rounded-xl bg-[#1b0f0b]/95 border border-amber-400/30 p-2.5 text-[11px] text-amber-100 grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-amber-200">Triangle Clash</div>
                <div className="text-amber-100/80">
                  Mermaid &gt; Skull King (+40) &gt; Pirate (+30) &gt; Mermaid (+20)
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Swords className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-amber-200">Suits &amp; Trump</div>
                <div className="text-amber-100/80">
                  Follow led suit if able. Jolly Roger beats Parrot, Treasure &amp; Sea Map.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Crown className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-amber-200">14s &amp; 0-Bid Scoring</div>
                <div className="text-amber-100/80">
                  Suit 14 = +10, Black 14 = +20. Exact 0 bid = ±10 × cards dealt.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Last Trick Drawer */}
        {showLastTrick && view.lastTrick && (
          <div className="rounded-xl bg-black/45 border border-amber-300/25 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-200 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" />
                {view.lastTrickSummary ?? 'Previous Trick'}
              </span>
              <button
                type="button"
                onClick={() => setShowLastTrick(false)}
                className="text-amber-200/70 hover:text-white"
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
                  <div className="font-display text-lg sm:text-xl font-black text-amber-50">
                    Call Your Tricks for Round {view.roundNumber}
                  </div>
                  {hintsEnabled && (
                    <p className="text-xs text-amber-200/80 max-w-md">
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
                        className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full font-display font-black text-base transition border-2 ${
                          active
                            ? 'bg-amber-400 text-slate-950 border-amber-200 scale-110 shadow-[0_0_16px_rgba(251,191,36,0.5)]'
                            : 'bg-[#22120d] text-amber-100 border-amber-200/20 hover:border-amber-300/60'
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
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-sm shadow-lg transition active:scale-95 flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  Lock Secret Bid: {pendingBid} {pendingBid === 1 ? 'Trick' : 'Tricks'}
                </button>
              </>
            ) : (
              <div className="rounded-xl bg-emerald-950/50 border border-emerald-400/35 px-4 py-3 text-sm text-emerald-100 flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-300 shrink-0" />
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
                <div className="inline-flex items-center gap-1.5 text-amber-300/80 text-xs font-bold uppercase tracking-widest">
                  <Flag className="w-3.5 h-3.5" />
                  Clean Horizon
                </div>
                <div className="text-sm sm:text-base font-bold text-amber-50">
                  {isMyPlayTurn
                    ? 'You lead this trick — play any card from your hand'
                    : `Waiting for ${currentActor?.name ?? 'Captain'} to lead…`}
                </div>
                {view.lastTrickSummary && (
                  <div className="text-xs text-amber-200/75">{view.lastTrickSummary}</div>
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
                        <div className="flex items-center gap-1 text-[10px] font-bold">
                          <span className="text-amber-300/60">#{idx + 1}</span>
                          <span
                            className={`truncate max-w-[90px] ${
                              isLeading ? 'text-amber-300' : 'text-amber-100/80'
                            }`}
                          >
                            {owner?.name}
                          </span>
                          {isLeading && <Crown className="w-3 h-3 text-amber-300 shrink-0" />}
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
                  <div className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-300/35 px-3 py-1 text-xs font-bold text-amber-100">
                    <Crown className="w-3.5 h-3.5 text-amber-300" />
                    <span>
                      Winning:{' '}
                      <strong className="text-amber-200">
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
                <h3 className="font-display text-base sm:text-lg font-black text-amber-200">
                  Round {view.roundNumber} Plunder Ledger
                </h3>
                {view.lastTrickSummary && (
                  <p className="text-xs text-amber-100/75">{view.lastTrickSummary}</p>
                )}
              </div>
              {view.currentPlayerId === viewerId ? (
                <button
                  type="button"
                  onClick={() => onAction({ type: 'NEXT_ROUND' })}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs sm:text-sm shadow-lg transition"
                >
                  Deal Round {view.roundNumber + 1} →
                </button>
              ) : (
                <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/15 text-xs text-amber-200">
                  Waiting for {currentActor?.name ?? 'Captain'} to deal Round {view.roundNumber + 1}…
                </span>
              )}
            </div>

            <div className="overflow-x-auto rounded-xl border border-white/10 bg-black/35">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-amber-200/70 border-b border-white/10">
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
                      <tr key={p.id} className="border-b border-white/5 last:border-0">
                        <td className="py-2 px-3 font-bold text-amber-50 flex items-center gap-1.5">
                          <span>{p.avatar}</span>
                          <span>{p.name}</span>
                        </td>
                        <td className="py-2 px-2 text-center tabular-nums">{last?.bid ?? 0}</td>
                        <td className="py-2 px-2 text-center tabular-nums">
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold ${
                              hit
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {last?.won ?? 0}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-right tabular-nums">{last?.basePoints ?? 0}</td>
                        <td className="py-2 px-2 text-right tabular-nums text-amber-300">
                          {last?.bonusPoints ? `+${last.bonusPoints}` : '—'}
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-bold tabular-nums ${
                            (last?.roundTotal ?? 0) >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {(last?.roundTotal ?? 0) >= 0
                            ? `+${last?.roundTotal ?? 0}`
                            : last?.roundTotal}
                        </td>
                        <td className="py-2 px-3 text-right font-black text-amber-200 tabular-nums">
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
        <div className="rounded-2xl border-2 border-orange-400/75 bg-[#2a1208]/95 p-3 shadow-2xl flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-2">
            <Swords className="w-5 h-5 text-orange-300 shrink-0" />
            <div>
              <div className="text-xs sm:text-sm font-black text-orange-100">
                Declare Tigress Side
              </div>
              <div className="text-[11px] text-orange-200/80">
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
              className="px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-xs flex items-center gap-1.5 shadow"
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
              className="px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-white text-slate-950 font-black text-xs flex items-center gap-1.5 shadow"
            >
              <Anchor className="w-3.5 h-3.5" />
              Play as Escape
            </button>
            <button
              type="button"
              onClick={() => setTigressCardId(null)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-100"
              aria-label="Cancel Tigress choice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 4. Private Cabin Hand Tray */}
      {viewer?.hand && (
        <div className="rounded-2xl border border-amber-200/15 bg-[#110806]/88 backdrop-blur-md p-3 sm:p-4 space-y-2.5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                Your Hand ({viewer.hand.length})
              </span>
              {viewer.bid !== null && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-300/30 text-[11px] font-bold text-amber-200">
                  Target: {viewer.tricksWon} / {viewer.bid}
                </span>
              )}
            </div>

            {isMyPlayTurn ? (
              <span className="text-xs font-bold text-rose-300 flex items-center gap-1">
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
              <span className="text-[11px] text-amber-200/65">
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
