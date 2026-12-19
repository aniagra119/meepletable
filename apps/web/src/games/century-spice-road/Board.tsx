import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Flag,
  Lock,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import type { GameBoardProps } from '../types';
import type { SpiceType } from '../../components/GameIcons';
import {
  playCardAcquire,
  playCardRest,
  playCardSnap,
  playCoinClink,
  playCubeClick,
} from '../../lib/sound';
import {
  DeckStack,
  MerchantCardTile,
  MetalCoinStack,
  PointCardTile,
  SPICE_DISPLAY_ORDER,
  SpiceCube3D,
  SpiceCubeCluster,
  SpiceSupplyBowls,
  type CenturyMerchantCardData,
  type CenturyPointCardData,
  type SpiceBag,
} from './CenturyCards';

interface CenturyView {
  players: Array<{
    id: string;
    name: string;
    avatar: string;
    color: string;
    caravan: SpiceBag;
    handCount?: number;
    hand: CenturyMerchantCardData[] | null;
    discardCount: number;
    discard: CenturyMerchantCardData[];
    claimedCount: number;
    claimedPoints?: CenturyPointCardData[] | null;
    claimedPointsTotal: number | null;
    goldCoins: number;
    silverCoins: number;
  }>;
  firstPlayerId?: string;
  currentPlayerId: string;
  roundNumber: number;
  phase: 'PLAY' | 'DISCARD_EXCESS' | 'GAME_OVER';
  endTriggeredBy: string | null;
  merchantDeckCount: number;
  merchantRow: Array<{ card: CenturyMerchantCardData; spices: SpiceBag }>;
  pointDeckCount: number;
  pointRow: CenturyPointCardData[];
  goldCoinsRemaining: number;
  silverCoinsRemaining: number;
  targetPointCards: number;
}

const UPGRADE_NEXT: Partial<Record<SpiceType, SpiceType>> = {
  yellow: 'red',
  red: 'green',
  green: 'brown',
};

const canAfford = (c: SpiceBag, cost: Partial<SpiceBag>, mult = 1) =>
  c.yellow >= (cost.yellow ?? 0) * mult &&
  c.red >= (cost.red ?? 0) * mult &&
  c.green >= (cost.green ?? 0) * mult &&
  c.brown >= (cost.brown ?? 0) * mult;

function bagToSlots(bag: SpiceBag): SpiceType[] {
  const out: SpiceType[] = [];
  for (const s of SPICE_DISPLAY_ORDER) {
    for (let i = 0; i < bag[s]; i++) out.push(s);
  }
  return out;
}

function getPrivateLiveScore(p: CenturyView['players'][number]): number | null {
  if (p.claimedPointsTotal === null) return null;
  const coinVp = p.goldCoins * 3 + p.silverCoins;
  const nonYellowVp = p.caravan.red + p.caravan.green + p.caravan.brown;
  return p.claimedPointsTotal + coinVp + nonYellowVp;
}

function getTurnManagerGridClass(count: number): string {
  if (count <= 2) return 'lg:grid lg:grid-cols-2 lg:gap-2';
  if (count === 3) return 'lg:grid lg:grid-cols-3 lg:gap-2';
  if (count === 4) return 'lg:grid lg:grid-cols-4 lg:gap-2';
  return 'lg:grid lg:grid-cols-5 lg:gap-2';
}

export function CenturyBoard({
  view,
  viewerId,
  isYourTurn,
  onAction,
}: GameBoardProps<CenturyView>) {
  const [acquiringIdx, setAcquiringIdx] = useState<number | null>(null);
  const [paidSlotIndices, setPaidSlotIndices] = useState<number[]>([]);
  const [upgradingCard, setUpgradingCard] = useState<CenturyMerchantCardData | null>(null);
  const [upgradeHistory, setUpgradeHistory] = useState<
    Array<{ slotIdx: number; prevSpice: SpiceType }>
  >([]);
  const [simSlots, setSimSlots] = useState<SpiceType[]>([]);
  const [upgradedSlotCounts, setUpgradedSlotCounts] = useState<number[]>([]);
  const [tradingCard, setTradingCard] = useState<CenturyMerchantCardData | null>(null);
  const [tradeRepeat, setTradeRepeat] = useState(1);
  const [discardSlotIndices, setDiscardSlotIndices] = useState<number[]>([]);
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [showPlayedPile, setShowPlayedPile] = useState(false);
  const [showMyGoals, setShowMyGoals] = useState(false);
  const [hoveredMarketIdx, setHoveredMarketIdx] = useState<number | null>(null);
  const handScrollRef = useRef<HTMLDivElement | null>(null);

  const me = view.players.find((p) => p.id === viewerId) ?? null;
  const firstPlayerId = view.firstPlayerId ?? view.players[0]?.id;
  const firstPlayerName = view.players.find((p) => p.id === firstPlayerId)?.name ?? 'Player 1';
  const baseSlots = me ? bagToSlots(me.caravan) : [];
  const myTotal = baseSlots.length;
  const excessNeeded = Math.max(0, myTotal - 10);
  const myHand = me?.hand ?? [];
  const myHandCount = me ? (me.handCount ?? myHand.length) : 0;

  // Compute live clockwise turn distance to viewer
  const currentSeatIdx = Math.max(
    0,
    view.players.findIndex((p) => p.id === view.currentPlayerId),
  );
  const mySeatIdx = me ? view.players.findIndex((p) => p.id === me.id) : -1;
  const turnsUntilMe =
    mySeatIdx >= 0
      ? (mySeatIdx - currentSeatIdx + view.players.length) % view.players.length
      : null;

  useEffect(() => {
    setAcquiringIdx(null);
    setPaidSlotIndices([]);
    setUpgradingCard(null);
    setUpgradeHistory([]);
    setSimSlots([]);
    setUpgradedSlotCounts([]);
    setTradingCard(null);
    setTradeRepeat(1);
    setDiscardSlotIndices([]);
    setHoveredMarketIdx(null);
  }, [view.currentPlayerId, view.roundNumber, view.phase, isYourTurn]);

  const clearModes = () => {
    setAcquiringIdx(null);
    setPaidSlotIndices([]);
    setUpgradingCard(null);
    setUpgradeHistory([]);
    setSimSlots([]);
    setUpgradedSlotCounts([]);
    setTradingCard(null);
    setTradeRepeat(1);
  };

  const startUpgradeMode = (card: CenturyMerchantCardData) => {
    if (!isYourTurn || view.phase !== 'PLAY') return;
    if (upgradingCard?.id === card.id) {
      clearModes();
      return;
    }
    clearModes();
    setUpgradingCard(card);
    setUpgradeHistory([]);
    setSimSlots([...baseSlots]);
    setUpgradedSlotCounts(baseSlots.map(() => 0));
  };

  const startAcquireMode = (idx: number) => {
    if (!me || !isYourTurn || view.phase !== 'PLAY' || myTotal < idx) return;
    if (idx === 0) {
      clearModes();
      playCardAcquire();
      onAction({ type: 'ACQUIRE_MERCHANT', rowIndex: 0, paymentSpices: [] });
      return;
    }
    if (acquiringIdx === idx) {
      clearModes();
      return;
    }
    clearModes();
    setAcquiringIdx(idx);
    setPaidSlotIndices([]);
  };

  const handleCardPlay = (card: CenturyMerchantCardData) => {
    if (!me || !isYourTurn || view.phase !== 'PLAY') return;
    if (card.kind === 'produce') {
      clearModes();
      playCardSnap();
      onAction({ type: 'PLAY_MERCHANT', cardId: card.id });
      return;
    }
    if (card.kind === 'upgrade') {
      startUpgradeMode(card);
      return;
    }
    let maxRepeat = 0;
    while (card.give && canAfford(me.caravan, card.give, maxRepeat + 1) && maxRepeat < 10) {
      maxRepeat += 1;
    }
    if (maxRepeat <= 1) {
      clearModes();
      playCardSnap();
      onAction({ type: 'PLAY_MERCHANT', cardId: card.id, repeat: 1 });
      return;
    }
    if (tradingCard?.id === card.id) {
      clearModes();
      return;
    }
    clearModes();
    setTradingCard(card);
    setTradeRepeat(1);
  };

  const handleSocketClick = (slotIdx: number) => {
    if (!me || !isYourTurn) return;

    if (view.phase === 'DISCARD_EXCESS') {
      if (slotIdx >= baseSlots.length) return;
      playCubeClick();
      if (discardSlotIndices.includes(slotIdx)) {
        setDiscardSlotIndices(discardSlotIndices.filter((i) => i !== slotIdx));
      } else if (discardSlotIndices.length < excessNeeded) {
        setDiscardSlotIndices([...discardSlotIndices, slotIdx]);
      }
      return;
    }

    if (acquiringIdx !== null) {
      if (slotIdx >= baseSlots.length) return;
      playCubeClick();
      if (paidSlotIndices.includes(slotIdx)) {
        setPaidSlotIndices(paidSlotIndices.filter((i) => i !== slotIdx));
      } else if (paidSlotIndices.length < acquiringIdx) {
        setPaidSlotIndices([...paidSlotIndices, slotIdx]);
      }
      return;
    }

    if (upgradingCard) {
      if (slotIdx >= simSlots.length) return;
      const maxSteps = upgradingCard.upgradeSteps ?? 2;
      if (upgradeHistory.length >= maxSteps) return;
      const currentSpice = simSlots[slotIdx]!;
      const nextSpice = UPGRADE_NEXT[currentSpice];
      if (!nextSpice) return;

      playCubeClick();
      const nextSim = [...simSlots];
      nextSim[slotIdx] = nextSpice;
      const nextCounts = [...upgradedSlotCounts];
      nextCounts[slotIdx] = (nextCounts[slotIdx] ?? 0) + 1;

      setSimSlots(nextSim);
      setUpgradedSlotCounts(nextCounts);
      setUpgradeHistory([...upgradeHistory, { slotIdx, prevSpice: currentSpice }]);
    }
  };

  const undoLastUpgradeStep = () => {
    if (upgradeHistory.length === 0) return;
    const last = upgradeHistory[upgradeHistory.length - 1]!;
    playCubeClick();
    const nextSim = [...simSlots];
    nextSim[last.slotIdx] = last.prevSpice;
    const nextCounts = [...upgradedSlotCounts];
    nextCounts[last.slotIdx] = Math.max(0, (nextCounts[last.slotIdx] ?? 1) - 1);
    setSimSlots(nextSim);
    setUpgradedSlotCounts(nextCounts);
    setUpgradeHistory(upgradeHistory.slice(0, -1));
  };

  const getCheapestSlotIndices = (count: number): number[] => {
    const out: number[] = [];
    for (let i = baseSlots.length - 1; i >= 0 && out.length < count; i--) {
      out.push(i);
    }
    return out;
  };

  const autoPickCheapestTax = () => {
    if (acquiringIdx === null) return;
    playCubeClick();
    setPaidSlotIndices(getCheapestSlotIndices(acquiringIdx));
  };

  const payCheapestAndTake = () => {
    if (acquiringIdx === null) return;
    const cheapest = getCheapestSlotIndices(acquiringIdx).map((idx) => baseSlots[idx]!);
    if (cheapest.length !== acquiringIdx) return;
    playCardAcquire();
    onAction({
      type: 'ACQUIRE_MERCHANT',
      rowIndex: acquiringIdx,
      paymentSpices: cheapest,
    });
    clearModes();
  };

  const discardCheapestExcess = () => {
    if (!isYourTurn || view.phase !== 'DISCARD_EXCESS' || excessNeeded <= 0) return;
    const cheapest = getCheapestSlotIndices(excessNeeded).map((idx) => baseSlots[idx]!);
    if (cheapest.length !== excessNeeded) return;
    playCubeClick();
    onAction({ type: 'DISCARD_EXCESS', spices: cheapest });
    setDiscardSlotIndices([]);
  };

  const scrollHandBy = (delta: number) => {
    handScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const isInteractingWithCaravan =
    Boolean(me) &&
    isYourTurn &&
    (view.phase === 'DISCARD_EXCESS' || acquiringIdx !== null || upgradingCard !== null);

  const displaySlots = upgradingCard ? simSlots : baseSlots;
  const totalSockets = Math.max(10, displaySlots.length);
  const paymentSpices = paidSlotIndices.map((idx) => baseSlots[idx]!);
  const upgradeSteps = upgradeHistory.map((h) => h.prevSpice);
  const inspectedPlayer = view.players.find((p) => p.id === inspectedPlayerId) ?? null;
  const myLiveScore = me ? getPrivateLiveScore(me) : null;
  const latestPlayedCard = me && me.discard.length > 0 ? me.discard[me.discard.length - 1]! : null;
  const claimablePointCount = me
    ? view.pointRow.filter((c) => canAfford(me.caravan, c.cost)).length
    : 0;

  let maxTradeRepeat = 1;
  if (me && tradingCard?.give) {
    maxTradeRepeat = 0;
    while (canAfford(me.caravan, tradingCard.give, maxTradeRepeat + 1) && maxTradeRepeat < 10) {
      maxTradeRepeat += 1;
    }
  }

  const hasFloatingDock =
    Boolean(me) &&
    isYourTurn &&
    (view.phase === 'DISCARD_EXCESS' ||
      acquiringIdx !== null ||
      upgradingCard !== null ||
      tradingCard !== null);

  const smartHandWhisper = !me
    ? null
    : view.phase === 'DISCARD_EXCESS' && isYourTurn
      ? null
      : isYourTurn && claimablePointCount > 0
        ? {
            tone: 'amber',
            text: `✨ ${claimablePointCount} Point card(s) ready to claim!`,
          }
        : isYourTurn && myHand.length === 0 && me.discardCount > 0
          ? {
              tone: 'emerald',
              text: 'Tip: Tap Rest on the right to pick up your cards',
            }
          : {
              tone: 'muted',
              text: 'Tip: Tap ↻ on any card to flip & inspect',
            };

  return (
    <div className={`space-y-2.5 ${hasFloatingDock ? 'pb-20 sm:pb-16' : ''}`}>
      {/* Zone 1: Full-Width Adaptive 2-5 Player Turn Manager */}
      <section className="rounded-2xl bg-[#160d07]/85 border border-amber-200/18 p-2 backdrop-blur-md shadow-lg">
        <div className="flex items-center justify-between gap-2 px-1 mb-1.5 text-[11px] flex-wrap">
          <div className="flex items-center gap-2 text-amber-100/75">
            <span className="font-bold text-amber-200">Round {view.roundNumber}</span>
            <span className="text-amber-100/35">•</span>
            <span>Turn Order (Clockwise)</span>
            <span className="hidden sm:inline text-amber-100/35">•</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-amber-200/80">
              <Sun className="w-3 h-3 text-amber-300" /> Start: {firstPlayerName}
            </span>
          </div>

          {view.phase !== 'GAME_OVER' && (
            <div className="flex items-center gap-1.5">
              {isYourTurn ? (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    view.phase === 'DISCARD_EXCESS'
                      ? 'bg-rose-500 text-white'
                      : 'bg-amber-400/20 border border-amber-300/45 text-amber-200'
                  }`}
                >
                  {view.phase === 'DISCARD_EXCESS'
                    ? `Discard ${excessNeeded} excess cube(s)`
                    : 'Your turn — pick 1 action'}
                </span>
              ) : turnsUntilMe !== null && turnsUntilMe > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-semibold text-amber-100/80">
                  <Clock className="w-2.5 h-2.5 text-amber-300" />
                  {turnsUntilMe === 1
                    ? 'Your turn next!'
                    : `Next up in ${turnsUntilMe} turns`}
                </span>
              ) : null}
            </div>
          )}
        </div>

        {/* Adaptive Equal-Width Desktop Grid (2-5 Players) / Horizontal Strip on Mobile */}
        <div
          className={`flex gap-2 overflow-x-auto no-scrollbar ${getTurnManagerGridClass(
            view.players.length,
          )}`}
        >
          {view.players.map((p, idx) => {
            const active = p.id === view.currentPlayerId && view.phase !== 'GAME_OVER';
            const isMe = me?.id === p.id;
            const isFirst = p.id === firstPlayerId;
            const inspected = inspectedPlayerId === p.id;
            const handCount = p.handCount ?? p.hand?.length ?? 0;

            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setInspectedPlayerId(inspected ? null : p.id)}
                title={
                  isMe
                    ? 'Click to inspect your tableau & private goals'
                    : 'Click to inspect open played cards & public counts'
                }
                className={`relative min-w-[184px] lg:min-w-0 rounded-xl px-2.5 py-2 border text-left transition overflow-hidden shrink-0 ${
                  active
                    ? 'bg-amber-500/18 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.22)]'
                    : inspected
                      ? 'bg-black/60 border-amber-300/60'
                      : 'bg-[#22140c]/85 border-amber-200/12 hover:border-amber-200/35'
                }`}
              >
                {/* Top Active Accent Bar */}
                {active && (
                  <span className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-amber-300 via-amber-400 to-amber-300" />
                )}

                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`px-1.5 py-0.2 rounded-md font-mono text-[9px] font-bold shrink-0 ${
                        isFirst
                          ? 'bg-amber-400/20 text-amber-200 border border-amber-300/35'
                          : 'bg-black/35 text-amber-100/60'
                      }`}
                    >
                      #{idx + 1}
                      {isFirst ? '☀' : ''}
                    </span>
                    <span className="text-sm leading-none shrink-0">{p.avatar}</span>
                    <span className="text-xs font-bold text-amber-50 truncate">
                      {p.name}
                      {isMe ? ' (You)' : ''}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {active && !isMe && (
                      <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-[#1b1008] text-[8.5px] font-extrabold uppercase animate-pulse">
                        PLAYING
                      </span>
                    )}
                    {view.phase === 'GAME_OVER' ? (
                      <span className="font-mono text-[10.5px] font-extrabold text-emerald-300">
                        {getPrivateLiveScore(p) ?? 0} VP
                      </span>
                    ) : (
                      <span
                        title="Face-down claimed Point cards"
                        className="font-mono text-[10.5px] font-bold text-amber-300"
                      >
                        {p.claimedCount}/{view.targetPointCards}★
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-1.5 mt-1.5 text-[10px] text-amber-100/75">
                  <div className="flex items-center gap-1.5">
                    {(['yellow', 'red', 'green', 'brown'] as SpiceType[]).map((s) => (
                      <span key={s} className="inline-flex items-center gap-0.5 font-mono">
                        <SpiceCube3D spice={s} size={11} />
                        <span>{p.caravan[s]}</span>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5 font-mono shrink-0">
                    <span title="Unplayed cards in hand">{handCount}h</span>
                    <span className="text-amber-100/55" title="Face-up played cards">
                      {p.discardCount}p
                    </span>
                    {(p.goldCoins > 0 || p.silverCoins > 0) && (
                      <span className="text-amber-300 font-bold">
                        {p.goldCoins > 0 ? `${p.goldCoins}G` : ''}
                        {p.silverCoins > 0 ? `${p.silverCoins}S` : ''}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Final Round Equal-Turns Notice */}
      {view.endTriggeredBy && view.phase !== 'GAME_OVER' && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-400/45 px-3.5 py-1.5 text-xs text-amber-100 flex items-center gap-2">
          <Flag className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>
            <strong>Final Round!</strong> Game ends cleanly after everyone completes equal turns (right before <strong>{firstPlayerName}</strong>).
          </span>
        </div>
      )}

      {/* Public Tableau Peek Popover */}
      {inspectedPlayer && (() => {
        const isSelf = me?.id === inspectedPlayer.id;
        const secretVisible = isSelf || view.phase === 'GAME_OVER';
        const score = getPrivateLiveScore(inspectedPlayer);
        const handCount = inspectedPlayer.handCount ?? inspectedPlayer.hand?.length ?? 0;

        return (
          <div className="rounded-2xl bg-[#1a1009]/95 border border-amber-300/30 px-3.5 py-2 flex items-center justify-between gap-3 flex-wrap shadow-xl animate-card-in">
            <div className="flex items-center gap-2 text-xs text-amber-100 flex-wrap">
              <Eye className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="font-bold">{inspectedPlayer.name}</span>

              {secretVisible && score !== null ? (
                <span className="text-amber-200 font-semibold">
                  • {score} VP ({inspectedPlayer.claimedPointsTotal} cards +{' '}
                  {inspectedPlayer.goldCoins * 3 + inspectedPlayer.silverCoins} coins +{' '}
                  {inspectedPlayer.caravan.red +
                    inspectedPlayer.caravan.green +
                    inspectedPlayer.caravan.brown}{' '}
                  spices)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-100/65">
                  <Lock className="w-3 h-3 text-amber-300/70" />
                  {handCount} card(s) hidden in hand • {inspectedPlayer.claimedCount} face-down Point
                  card(s)
                </span>
              )}

              <span className="text-amber-100/75">
                • Open played ({inspectedPlayer.discardCount}):{' '}
                <strong className="text-amber-200 font-medium">
                  {inspectedPlayer.discard.map((c) => c.label).join(', ') || 'None'}
                </strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setInspectedPlayerId(null)}
              className="p-1 rounded-lg text-amber-200/60 hover:text-white"
              aria-label="Close player peek"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Zone 2: Official Century Market Layout */}
      <section className="spice-table-runner rounded-3xl p-2.5 sm:p-3.5 space-y-2.5">
        <div className="flex items-start lg:justify-center gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
          {view.pointRow.map((card, idx) => {
            const affordable =
              Boolean(me) && isYourTurn && view.phase === 'PLAY' && canAfford(me!.caravan, card.cost);
            const bonusCoin =
              idx === 0 && view.goldCoinsRemaining > 0
                ? ({ type: 'gold', count: view.goldCoinsRemaining } as const)
                : idx === 0 && view.goldCoinsRemaining === 0 && view.silverCoinsRemaining > 0
                  ? ({ type: 'silver', count: view.silverCoinsRemaining } as const)
                  : idx === 1 && view.goldCoinsRemaining > 0 && view.silverCoinsRemaining > 0
                    ? ({ type: 'silver', count: view.silverCoinsRemaining } as const)
                    : null;

            return (
              <PointCardTile
                key={card.id}
                card={card}
                affordable={affordable}
                bonusCoin={bonusCoin}
                ownedCaravan={me?.caravan ?? { yellow: 0, red: 0, green: 0, brown: 0 }}
                onClaim={() => {
                  if (!isYourTurn || view.phase !== 'PLAY') return;
                  clearModes();
                  playCoinClink();
                  onAction({ type: 'CLAIM_POINT', rowIndex: idx });
                }}
              />
            );
          })}

          <div
            title="Cards slide left; new Goal cards deal from the right deck"
            className="hidden sm:flex pt-2.5 self-center text-amber-300/45 font-bold text-lg select-none shrink-0"
            aria-hidden="true"
          >
            ‹
          </div>

          <div className="pt-2.5 shrink-0">
            <DeckStack kind="point" count={view.pointDeckCount} />
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-transparent via-amber-200/20 to-transparent" />

        <div className="flex items-start lg:justify-center gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
          {view.merchantRow.map((slot, idx) => {
            const canBuy = Boolean(me) && isYourTurn && view.phase === 'PLAY' && myTotal >= idx;
            const previewSpice =
              acquiringIdx !== null && idx < acquiringIdx ? paymentSpices[idx] : undefined;
            const isHoverTaxTarget =
              canBuy &&
              acquiringIdx === null &&
              hoveredMarketIdx !== null &&
              hoveredMarketIdx > 0 &&
              idx < hoveredMarketIdx;

            return (
              <MerchantCardTile
                key={slot.card.id}
                card={slot.card}
                mode="market"
                enabled={canBuy}
                selected={acquiringIdx === idx}
                restingSpices={slot.spices}
                previewTaxSpices={previewSpice ? [previewSpice] : undefined}
                marketCostIndex={idx}
                ownedCaravan={me?.caravan}
                isTaxPreviewTarget={isHoverTaxTarget}
                onHoverStart={() => {
                  if (canBuy && idx > 0) setHoveredMarketIdx(idx);
                }}
                onHoverEnd={() =>
                  setHoveredMarketIdx((prev) => (prev === idx ? null : prev))
                }
                onClick={() => startAcquireMode(idx)}
              />
            );
          })}

          <div
            title="Cards slide left toward Free slot; new Merchant cards deal from the right deck"
            className="hidden sm:flex self-center text-amber-300/45 font-bold text-lg select-none shrink-0"
            aria-hidden="true"
          >
            ‹
          </div>

          <DeckStack kind="merchant" count={view.merchantDeckCount} />
        </div>

        <SpiceSupplyBowls />
      </section>

      {/* Floating Glass-Walnut Contextual Action Dock (0px layout shift) */}
      {me && isYourTurn && view.phase === 'DISCARD_EXCESS' && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,700px)] rounded-2xl bg-[#340d13]/95 backdrop-blur-md border-2 border-rose-400/75 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xl animate-card-in">
          <div className="text-xs font-semibold text-rose-100">
            Caravan limit 10 ({myTotal}/10) — tap <strong>{excessNeeded}</strong> cube(s) to discard ({discardSlotIndices.length}/{excessNeeded})
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={discardCheapestExcess}
              className="h-8 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1b1008] font-extrabold text-xs flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Discard Cheapest
            </button>
            <button
              type="button"
              disabled={discardSlotIndices.length !== excessNeeded}
              onClick={() => {
                playCubeClick();
                onAction({
                  type: 'DISCARD_EXCESS',
                  spices: discardSlotIndices.map((idx) => baseSlots[idx]!),
                });
                setDiscardSlotIndices([]);
              }}
              className="h-8 px-3.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white font-bold text-xs flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> Confirm Discard
            </button>
            <button
              type="button"
              onClick={() => setDiscardSlotIndices([])}
              className="h-8 px-2.5 rounded-xl bg-black/35 text-rose-200 text-xs hover:text-white"
            >
              Reset
            </button>
          </div>
        </div>
      )}

      {me && isYourTurn && acquiringIdx !== null && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,720px)] rounded-2xl bg-[#162230]/95 backdrop-blur-md border border-sky-400/55 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xl animate-card-in">
          <div className="text-xs text-sky-100">
            Tap <strong>{acquiringIdx}</strong> cube(s) in your caravan ({paymentSpices.length}/{acquiringIdx})
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={autoPickCheapestTax}
              className="h-8 px-2.5 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 hover:text-white text-xs font-semibold flex items-center gap-1"
            >
              <Sparkles className="w-3 h-3" /> Auto-pick cheapest
            </button>
            <button
              type="button"
              onClick={payCheapestAndTake}
              className="h-8 px-3 rounded-xl bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> Pay Cheapest &amp; Take
            </button>
            <button
              type="button"
              disabled={paymentSpices.length !== acquiringIdx}
              onClick={() => {
                playCardAcquire();
                onAction({
                  type: 'ACQUIRE_MERCHANT',
                  rowIndex: acquiringIdx,
                  paymentSpices,
                });
                clearModes();
              }}
              className="h-8 px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 font-bold text-xs flex items-center gap-1"
            >
              <Check className="w-3.5 h-3.5" /> Acquire Card
            </button>
            <button
              type="button"
              onClick={clearModes}
              className="h-8 px-2.5 rounded-xl bg-black/35 text-slate-300 text-xs hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {me && isYourTurn && upgradingCard && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,680px)] rounded-2xl bg-[#291a0a]/95 backdrop-blur-md border border-amber-400/65 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xl animate-card-in">
          <div className="text-xs text-amber-100">
            <strong>{upgradingCard.label}:</strong> Tap cubes in your caravan ({upgradeSteps.length}/{upgradingCard.upgradeSteps ?? 2})
          </div>
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            {upgradeHistory.length > 0 && (
              <button
                type="button"
                onClick={undoLastUpgradeStep}
                className="h-8 px-2.5 rounded-xl bg-black/35 border border-amber-300/30 text-amber-200 text-xs font-semibold hover:text-white flex items-center gap-1"
              >
                <Undo2 className="w-3 h-3" /> Undo step
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playCardSnap();
                onAction({
                  type: 'PLAY_MERCHANT',
                  cardId: upgradingCard.id,
                  upgradeSteps,
                });
                clearModes();
              }}
              className={`h-8 px-3.5 rounded-xl font-extrabold text-xs flex items-center gap-1 transition ${
                upgradeSteps.length === 0
                  ? 'bg-amber-500/30 border border-amber-300/40 text-amber-100 hover:bg-amber-400 hover:text-[#1b1008]'
                  : 'bg-amber-400 hover:bg-amber-300 text-[#1b1008]'
              }`}
            >
              <Check className="w-3.5 h-3.5" />{' '}
              {upgradeSteps.length === 0
                ? 'Play (0 upgrades)'
                : `Apply ${upgradeSteps.length} Upgrade(s)`}
            </button>
            <button
              type="button"
              onClick={() => {
                playCubeClick();
                setUpgradeHistory([]);
                setSimSlots([...baseSlots]);
                setUpgradedSlotCounts(baseSlots.map(() => 0));
              }}
              className="h-8 px-2.5 rounded-xl bg-black/35 text-amber-200 text-xs hover:text-white"
            >
              Reset
            </button>
            <button
              type="button"
              onClick={clearModes}
              className="h-8 px-2.5 rounded-xl bg-black/35 text-amber-100/75 text-xs hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {me && isYourTurn && tradingCard && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[min(94vw,640px)] rounded-2xl bg-[#241333]/95 backdrop-blur-md border border-violet-400/65 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-2xl animate-card-in">
          <div className="text-xs text-violet-100">
            <strong>{tradingCard.label}:</strong> Repeat trade how many times?
          </div>
          <div className="flex items-center gap-1.5 ml-auto">
            {Array.from({ length: maxTradeRepeat }, (_, i) => i + 1).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  playCubeClick();
                  setTradeRepeat(r);
                }}
                className={`h-8 px-3 rounded-xl text-xs font-bold border transition ${
                  tradeRepeat === r
                    ? 'bg-violet-500 border-violet-300 text-white'
                    : 'bg-black/35 border-violet-400/30 text-violet-200 hover:border-violet-300'
                }`}
              >
                {r}×
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                playCardSnap();
                onAction({ type: 'PLAY_MERCHANT', cardId: tradingCard.id, repeat: tradeRepeat });
                clearModes();
              }}
              className="h-8 px-3.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white font-bold text-xs flex items-center gap-1 ml-1"
            >
              <Check className="w-3.5 h-3.5" /> Confirm Trade
            </button>
            <button
              type="button"
              onClick={clearModes}
              className="h-8 px-2.5 rounded-xl bg-black/35 text-violet-200/75 text-xs hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Zone 3: Personal Tableau */}
      {me ? (
        <section className="flex flex-col lg:flex-row items-start gap-3.5">
          {/* Carved Cedarwood Caravan Mat */}
          <div
            className={`caravan-tray-wood self-start w-full lg:w-[304px] shrink-0 rounded-2xl p-2.5 space-y-2 transition ${
              view.phase === 'DISCARD_EXCESS' && isYourTurn
                ? 'ring-2 ring-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.35)]'
                : isInteractingWithCaravan
                  ? 'ring-2 ring-amber-400/80'
                  : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-display font-bold text-xs text-amber-100 drop-shadow truncate">
                  Your Caravan ({myTotal}/10)
                </span>
                {me.id === firstPlayerId && (
                  <span
                    title="First Player Caravan"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-amber-400/20 border border-amber-300/40 text-[9px] text-amber-200 font-extrabold shrink-0"
                  >
                    <Sun className="w-2.5 h-2.5 text-amber-300" />
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {me.goldCoins > 0 && <MetalCoinStack type="gold" count={me.goldCoins} />}
                {me.silverCoins > 0 && <MetalCoinStack type="silver" count={me.silverCoins} />}
                {myLiveScore !== null && (
                  <div className="group relative">
                    <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-black/55 border border-amber-300/35 text-amber-200 cursor-help inline-block">
                      {myLiveScore} VP
                    </span>
                    <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full right-0 mb-1.5 w-52 rounded-xl bg-[#160d07]/98 border border-amber-300/35 px-2.5 py-1.5 text-[10px] text-amber-100 shadow-2xl z-40 leading-snug">
                      Private Score: {me.claimedPointsTotal} card VP +{' '}
                      {me.goldCoins * 3 + me.silverCoins} coin VP +{' '}
                      {me.caravan.red + me.caravan.green + me.caravan.brown} non-yellow cube VP
                      (hidden from opponents).
                    </div>
                  </div>
                )}
              </div>
            </div>

            {isYourTurn && view.phase === 'DISCARD_EXCESS' && (
              <div className="rounded-xl bg-rose-950/90 border border-rose-400/70 px-2.5 py-1 text-[11px] font-bold text-rose-100 text-center">
                Over 10 limit — tap {excessNeeded} cube(s) below ({discardSlotIndices.length}/{excessNeeded})
              </div>
            )}

            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: totalSockets }, (_, idx) => {
                const spice = displaySlots[idx];
                const isOverflow = idx >= 10;
                const isPaid = paidSlotIndices.includes(idx);
                const isDiscarded = discardSlotIndices.includes(idx);
                const wasUpgraded = (upgradedSlotCounts[idx] ?? 0) > 0;
                const canClickSocket =
                  !!spice &&
                  isYourTurn &&
                  (view.phase === 'DISCARD_EXCESS' ||
                    acquiringIdx !== null ||
                    (upgradingCard !== null &&
                      spice !== 'brown' &&
                      upgradeSteps.length < (upgradingCard.upgradeSteps ?? 2)));

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!canClickSocket}
                    onClick={() => handleSocketClick(idx)}
                    className={`h-9 rounded-xl border flex items-center justify-center relative transition ${
                      spice
                        ? canClickSocket
                          ? 'bg-black/45 border-amber-400/75 hover:scale-105 hover:border-amber-200 cursor-pointer shadow-inner'
                          : 'bg-black/38 border-amber-200/25 shadow-inner'
                        : isOverflow
                          ? 'bg-rose-950/35 border-rose-500/45'
                          : 'bg-black/28 border-dashed border-amber-200/20'
                    } ${isPaid || isDiscarded ? 'opacity-35 ring-2 ring-rose-400/80' : ''}`}
                  >
                    {spice && (
                      <SpiceCube3D
                        spice={spice}
                        size={20}
                        upgraded={wasUpgraded}
                        selected={isPaid || isDiscarded}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-1 border-t border-amber-200/15">
              <button
                type="button"
                onClick={() => setShowMyGoals((s) => !s)}
                className="w-full flex items-center justify-between text-[11px] text-amber-100/80 hover:text-white transition"
              >
                <span className="flex items-center gap-2">
                  <img
                    src="/art/century/back-point.webp"
                    alt=""
                    draggable={false}
                    className="w-4 h-5 rounded object-cover border border-amber-300/40"
                   loading="lazy" decoding="async"/>
                  <span>
                    Face-Down Claimed Goals: <strong>{me.claimedCount}</strong>/{view.targetPointCards}
                  </span>
                </span>
                {me.claimedCount > 0 && (
                  <span className="text-amber-300 underline underline-offset-2">
                    {showMyGoals ? 'Hide' : 'Peek'}
                  </span>
                )}
              </button>

              {showMyGoals && me.claimedPoints && me.claimedPoints.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {me.claimedPoints.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg bg-[#f7edd9] text-[#241003] px-2 py-1 flex items-center gap-1.5 text-[11px] font-bold shadow"
                    >
                      <span>{c.points} VP</span>
                      <SpiceCubeCluster bag={c.cost} cubeSize={11} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Your Private Hand + Smart Hint + Pinned Played Pile / Rest */}
          <div className="flex-1 min-w-0 w-full flex flex-col gap-1">
            <div className="flex items-center justify-between px-1 gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200/75 flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-amber-300/75" />
                  Your Hand (Private • {myHandCount})
                </span>
                {myHand.length >= 6 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => scrollHandBy(-280)}
                      className="w-6 h-6 rounded-lg bg-white/5 border border-amber-200/20 text-amber-100 hover:border-amber-300 flex items-center justify-center"
                      aria-label="Scroll hand left"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollHandBy(280)}
                      className="w-6 h-6 rounded-lg bg-white/5 border border-amber-200/20 text-amber-100 hover:border-amber-300 flex items-center justify-center"
                      aria-label="Scroll hand right"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {smartHandWhisper && (
                  <span
                    className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      smartHandWhisper.tone === 'amber'
                        ? 'bg-amber-400/20 border border-amber-300/40 text-amber-200'
                        : smartHandWhisper.tone === 'emerald'
                          ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                          : 'text-amber-100/55'
                    }`}
                  >
                    {smartHandWhisper.text}
                  </span>
                )}
              </div>

              {me.discardCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowPlayedPile((s) => !s)}
                  className="text-[11px] text-amber-200/70 hover:text-amber-100 underline underline-offset-2"
                >
                  {showPlayedPile ? 'Hide' : 'View all'} Played ({me.discardCount})
                </button>
              )}
            </div>

            {showPlayedPile && me.discard.length > 0 && (
              <div className="rounded-2xl bg-[#1a1009]/90 border border-amber-200/20 px-3 py-1.5 flex flex-wrap gap-1.5 text-[11px] text-amber-100/85">
                <span className="text-amber-300/85 font-semibold">Face-up played cards:</span>
                {me.discard.map((c) => (
                  <span key={c.id} className="px-2 py-0.5 rounded-lg bg-white/5 border border-white/10">
                    {c.label}
                  </span>
                ))}
              </div>
            )}

            <div className="flex items-end gap-2.5 sm:gap-3">
              <div
                ref={handScrollRef}
                className="flex-1 min-w-0 flex items-end gap-2 overflow-x-auto no-scrollbar py-1.5 px-1"
              >
                {myHand.map((card) => {
                  const playable =
                    isYourTurn &&
                    view.phase === 'PLAY' &&
                    (card.kind !== 'trade' || (card.give ? canAfford(me.caravan, card.give, 1) : true));
                  const isSelected = upgradingCard?.id === card.id || tradingCard?.id === card.id;

                  return (
                    <MerchantCardTile
                      key={card.id}
                      card={card}
                      mode="hand"
                      enabled={playable}
                      selected={isSelected}
                      ownedCaravan={me.caravan}
                      onClick={() => handleCardPlay(card)}
                    />
                  );
                })}
              </div>

              {/* Pinned Face-Up Played Pile / Rest Slot */}
              <div className="py-1.5 shrink-0">
                {latestPlayedCard ? (
                  <div className="relative">
                    <MerchantCardTile
                      card={latestPlayedCard}
                      mode="hand"
                      enabled={isYourTurn && view.phase === 'PLAY'}
                      ownedCaravan={me.caravan}
                      onClick={() => {
                        if (!isYourTurn || view.phase !== 'PLAY') return;
                        clearModes();
                        playCardRest();
                        onAction({ type: 'REST' });
                      }}
                    />
                    <div className="pointer-events-none absolute top-1.5 left-12 right-1.5 flex justify-end">
                      <span className="px-1.5 py-0.5 rounded-full bg-black/80 border border-amber-200/30 text-[9px] font-bold text-amber-100">
                        Played ×{me.discardCount}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={!isYourTurn || view.phase !== 'PLAY'}
                      onClick={() => {
                        clearModes();
                        playCardRest();
                        onAction({ type: 'REST' });
                      }}
                      className="absolute bottom-2 right-2 left-[52px] h-7 rounded-xl bg-emerald-500/95 hover:bg-emerald-400 disabled:opacity-55 text-slate-950 font-extrabold text-[10px] flex items-center justify-center gap-1 shadow-lg transition cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Rest (+{me.discardCount})</span>
                    </button>
                  </div>
                ) : (
                  <div
                    title="Played cards appear face-up here until you Rest"
                    className="w-[104px] sm:w-[116px] h-[156px] sm:h-[164px] rounded-2xl border-2 border-dashed border-amber-200/18 bg-[#17111d]/55 flex flex-col items-center justify-center gap-1.5 p-2 opacity-60 select-none"
                  >
                    <RotateCcw className="w-5 h-5 text-amber-200/50" />
                    <div className="font-display font-bold text-xs text-amber-100/80 text-center">
                      Played Pile
                    </div>
                    <div className="text-[10px] text-amber-100/55 text-center leading-tight">
                      Face-up until Rest
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl bg-[#1a1009]/85 border border-amber-200/20 px-4 py-3 text-center text-xs text-amber-100/80 flex items-center justify-center gap-2">
          <Lock className="w-3.5 h-3.5 text-amber-300" />
          <span>Spectator view — unplayed player hands and face-down Point cards are hidden.</span>
        </section>
      )}
    </div>
  );
}
