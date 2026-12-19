import React, { useEffect, useMemo, useState } from 'react';
import type { GameBoardProps } from '../types';
import { Modal } from '../../components/ui/Modal';
import {
  canPayBirdFood,
  EGG_COST_BY_COL,
  evaluateBonusCard,
  evaluateBonusCardCount,
  evaluateRoundGoalMetric,
  FOOD_TYPES,
  FOREST_YIELD,
  GRASSLAND_YIELD,
  WETLAND_YIELD,
  type BirdCard,
  type BonusCard,
  type FoodType,
  type Habitat,
  type PlacedBird,
  type WingspanAction,
  type WingspanView,
} from './wingspanHelpers';
import {
  autoBuildFoodPayment,
  EggPip,
  FOOD_LABEL,
  foodChipClass,
  HabitatIcon,
  PlacedBirdSlot,
  WingspanBirdCard,
  WingspanFoodIcon,
} from './WingspanCards';
import {
  playBirdPlay,
  playCardAcquire,
  playCardSnap,
  playCubeClick,
  playDiceRoll,
  playEggLay,
} from '../../lib/sound';

const HAB_META: Array<{
  id: Habitat;
  name: string;
  action: string;
  yieldUnit: string;
  yields: readonly number[];
  bannerClass: string;
  btnClass: string;
}> = [
  {
    id: 'forest',
    name: 'Forest',
    action: 'Gain Food',
    yieldUnit: 'Food',
    yields: FOREST_YIELD,
    bannerClass: 'wingspan-habitat-forest border-[#3c5c4b]',
    btnClass: 'bg-[#2a5440] hover:bg-[#34664f] text-[#f5f2ea] border border-white/15',
  },
  {
    id: 'grassland',
    name: 'Grassland',
    action: 'Lay Eggs',
    yieldUnit: 'Eggs',
    yields: GRASSLAND_YIELD,
    bannerClass: 'wingspan-habitat-grassland border-[#695a38]',
    btnClass: 'bg-[#8a6c30] hover:bg-[#9c7b38] text-[#fbf8f1] border border-white/15',
  },
  {
    id: 'wetland',
    name: 'Wetland',
    action: 'Draw Cards',
    yieldUnit: 'Cards',
    yields: WETLAND_YIELD,
    bannerClass: 'wingspan-habitat-wetland border-[#3b5763]',
    btnClass: 'bg-[#2b5668] hover:bg-[#35697e] text-[#f5f2ea] border border-white/15',
  },
];

type TradeDraft = {
  habitat: Habitat;
  tradeCardId?: string;
  tradeFood?: FoodType;
  tradeEggFrom?: { habitat: Habitat; slotIndex: number };
};

export function WingspanBoard({
  view,
  viewerId,
  isYourTurn,
  hintsEnabled,
  onAction,
}: GameBoardProps<WingspanView>) {
  const canActNow = isYourTurn;
  const me = viewerId ? view.players.find((p) => p.id === viewerId) : undefined;

  // Opening draft state
  const [keptBirdIds, setKeptBirdIds] = useState<string[]>([]);
  const [discardedFoods, setDiscardedFoods] = useState<FoodType[]>([]);
  const [selectedBonusId, setSelectedBonusId] = useState<string>('');

  // Gameplay inspection & docks
  const [inspectPlayerId, setInspectPlayerId] = useState<string>(
    viewerId ?? view.players[0]?.id ?? '',
  );
  const [activeHabTab, setActiveHabTab] = useState<Habitat>('forest');
  const [hoverGoalIdx, setHoverGoalIdx] = useState<number | null>(null);

  // Pending step selections
  const [dualDieIndex, setDualDieIndex] = useState<number | null>(null);
  const [layEggTargets, setLayEggTargets] = useState<Array<{ habitat: Habitat; slotIndex: number }>>([]);
  const [keepDrawnIds, setKeepDrawnIds] = useState<string[]>([]);

  // Play bird dock state
  const [playingBird, setPlayingBird] = useState<BirdCard | null>(null);
  const [playHab, setPlayHab] = useState<Habitat>('forest');
  const [eggPaySlots, setEggPaySlots] = useState<Array<{ habitat: Habitat; slotIndex: number }>>([]);
  const [customFoodMode, setCustomFoodMode] = useState(false);
  const [customFoodSpent, setCustomFoodSpent] = useState<FoodType[]>([]);

  // Row 1/3 Trade dock state
  const [tradeDraft, setTradeDraft] = useState<TradeDraft | null>(null);

  const step = view.pendingStep;
  const isMyPending = Boolean(step && step.playerId === viewerId);

  // Sync draft defaults cleanly
  useEffect(() => {
    if (view.phase === 'OPENING_DRAFT' && me?.bonusDraftPool?.[0] && !selectedBonusId) {
      setSelectedBonusId(me.bonusDraftPool[0].id);
    }
  }, [view.phase, me?.bonusDraftPool, selectedBonusId]);

  // Auto-snap back to player's own sanctuary when their turn/step begins
  useEffect(() => {
    if (isYourTurn && me) {
      setInspectPlayerId(me.id);
    }
  }, [isYourTurn, view.turnIndex, view.roundNumber, me?.id]);

  // Reset transient pending selections cleanly when pendingStep transitions
  const stepRemaining = step && 'remaining' in step ? step.remaining : 0;
  useEffect(() => {
    setDualDieIndex(null);
    setLayEggTargets([]);
    setKeepDrawnIds([]);
  }, [step?.kind, stepRemaining, step?.playerId]);

  const dispatch = (action: WingspanAction, sfx?: 'dice' | 'egg' | 'bird' | 'draw' | 'snap') => {
    if (!canActNow) return;
    if (sfx === 'dice') playDiceRoll();
    else if (sfx === 'egg') playEggLay();
    else if (sfx === 'bird') playBirdPlay();
    else if (sfx === 'draw') playCardAcquire();
    else playCardSnap();
    onAction(action);
  };

  // Adaptive turn-manager grid columns (1..5)
  const turnGridClass =
    view.players.length <= 2
      ? 'lg:grid-cols-2'
      : view.players.length === 3
        ? 'lg:grid-cols-3'
        : view.players.length === 4
          ? 'lg:grid-cols-4'
          : 'lg:grid-cols-5';

  // Compute remaining food after custom choices for Play Bird custom editor
  const remainingSupplyForCustom = useMemo(() => {
    if (!me) return null;
    const rem = { ...me.food };
    for (const f of customFoodSpent) {
      rem[f] = Math.max(0, rem[f] - 1);
    }
    return rem;
  }, [me, customFoodSpent]);

  // ======================== OPENING DRAFT SCREEN ========================
  if (view.phase === 'OPENING_DRAFT' && !me) {
    return (
      <div className="max-w-3xl mx-auto px-3 py-8">
        <div className="rounded-3xl bg-[#fbf8f1] text-[#26211b] border border-[#d5cab6] p-6 text-center space-y-3 shadow-lg">
          <div className="font-display font-bold text-xl">Opening Sanctuary Draft</div>
          <p className="text-sm text-[#615647]">
            Players are drafting their starting birds, food tokens, and secret bonus cards.
          </p>
        </div>
      </div>
    );
  }

  if (view.phase === 'OPENING_DRAFT' && me) {
    if (me.draftDone) {
      return (
        <div className="max-w-3xl mx-auto px-3 py-8">
          <div className="rounded-3xl bg-[#fbf8f1] text-[#26211b] border border-[#d5cab6] p-6 text-center space-y-4 shadow-lg">
            <div className="font-display font-bold text-xl">Starting Hand Confirmed</div>
            <p className="text-sm text-[#615647]">
              Waiting for the other players to select their starting birds, food, and secret bonus card.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-2">
              {view.players.map((p) => (
                <span
                  key={p.id}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    p.draftDone
                      ? 'bg-[#e6f0ea] text-[#1f3b2c] border-[#8eb39e]'
                      : 'bg-[#f4eee0] text-[#5c4a26] border-[#c8b384]'
                  }`}
                >
                  {p.avatar} {p.name} {p.draftDone ? '✓ Ready' : 'Drafting…'}
                </span>
              ))}
            </div>
          </div>
        </div>
      );
    }

    const totalKept = keptBirdIds.length + (5 - discardedFoods.length);
    const validDraft =
      keptBirdIds.length === discardedFoods.length &&
      Boolean(selectedBonusId) &&
      totalKept === 5;

    const toggleDraftBird = (birdId: string) => {
      if (keptBirdIds.includes(birdId)) {
        const nextBirds = keptBirdIds.filter((id) => id !== birdId);
        // Auto-trim discarded food to match kept birds (keeps total items = 5 cleanly)
        const nextDiscard = discardedFoods.slice(0, nextBirds.length);
        setKeptBirdIds(nextBirds);
        setDiscardedFoods(nextDiscard);
      } else if (keptBirdIds.length < 5) {
        const nextBirds = [...keptBirdIds, birdId];
        // Auto-mark an unselected food as discarded so total stays 5 automatically
        const nextDiscard = [...discardedFoods];
        if (nextDiscard.length < nextBirds.length) {
          const autoFood = FOOD_TYPES.find((f) => !nextDiscard.includes(f));
          if (autoFood) nextDiscard.push(autoFood);
        }
        setKeptBirdIds(nextBirds);
        setDiscardedFoods(nextDiscard);
      }
      playCubeClick();
    };

    const toggleKeepFood = (food: FoodType) => {
      const isKeeping = !discardedFoods.includes(food);
      if (isKeeping) {
        if (discardedFoods.length < keptBirdIds.length) {
          setDiscardedFoods([...discardedFoods, food]);
        }
      } else {
        setDiscardedFoods(discardedFoods.filter((f) => f !== food));
      }
      playCubeClick();
    };

    return (
      <div className="max-w-[1180px] mx-auto px-3 py-3 sm:py-5 space-y-4">
        {/* Draft Header */}
        <div className="rounded-2xl bg-[#fbf8f1] text-[#26211b] border border-[#d5cab6] p-3.5 sm:p-4 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display font-bold text-lg sm:text-xl text-[#1c1b18]">
                Opening Sanctuary Draft
              </h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                  validDraft
                    ? 'bg-[#e6f0ea] text-[#1f3b2c] border-[#8eb39e]'
                    : 'bg-[#f4eee0] text-[#5c4a26] border-[#c8b384]'
                }`}
              >
                {keptBirdIds.length} Birds + {5 - discardedFoods.length} Food = {totalKept}/5
              </span>
            </div>
            <p className="text-xs text-[#615647] mt-0.5">
              Keep any mix of Bird cards & starting Food totaling <strong>5</strong>, plus <strong>1</strong> private Bonus Card. Click <strong>↻</strong> on any card for field-guide notes.
            </p>
          </div>
          <button
            type="button"
            disabled={!canActNow || !validDraft}
            onClick={() =>
              dispatch(
                {
                  type: 'SUBMIT_OPENING_DRAFT',
                  keepBirdIds: keptBirdIds,
                  discardFoods: discardedFoods,
                  bonusCardId: selectedBonusId,
                },
                'bird',
              )
            }
            className="h-10 px-5 rounded-xl bg-[#1c1b18] hover:bg-[#2c2a25] text-[#f5f1e8] font-semibold text-sm shadow-sm disabled:opacity-40 transition shrink-0 cursor-pointer"
          >
            Confirm Starting Hand
          </button>
        </div>

        {/* 5 Birds */}
        <div className="rounded-2xl bg-[#f6f2e8] border border-[#d5cab6] p-3.5 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-[#5b5143]">
            <span>1. Select Birds to Keep ({keptBirdIds.length} kept · 1 food discarded per bird)</span>
            <span className="font-normal normal-case text-[#756a5a]">Tap card to toggle · ↻ to inspect</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {(me.draftPool ?? []).map((b) => (
              <WingspanBirdCard
                key={b.id}
                card={b}
                supply={me.food}
                selected={keptBirdIds.includes(b.id)}
                onClick={() => toggleDraftBird(b.id)}
              />
            ))}
          </div>
        </div>

        {/* Starting Food & Secret Bonus Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div className="lg:col-span-5 rounded-2xl bg-[#f6f2e8] border border-[#d5cab6] p-3.5 space-y-2.5 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#5b5143]">
              2. Starting Food Kept ({5 - discardedFoods.length} / {5 - keptBirdIds.length} allowed)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FOOD_TYPES.map((f) => {
                const kept = !discardedFoods.includes(f);
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => toggleKeepFood(f)}
                    className={`h-9 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                      kept
                        ? 'bg-[#e6f0ea] border-[#2a5440]/50 text-[#1f3b2c]'
                        : 'bg-[#ebe4d5] border-[#d0c5b0] text-[#847a6b] line-through opacity-75'
                    }`}
                  >
                    <WingspanFoodIcon food={f} size={15} />
                    <span>{FOOD_LABEL[f]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-[#f6f2e8] border border-[#d5cab6] p-3.5 space-y-2.5 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#5b5143]">
              3. Choose 1 Private Bonus Card (hidden until Game End)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(me.bonusDraftPool ?? []).map((bc) => {
                const sel = selectedBonusId === bc.id;
                return (
                  <button
                    key={bc.id}
                    type="button"
                    onClick={() => {
                      setSelectedBonusId(bc.id);
                      playCubeClick();
                    }}
                    className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                      sel
                        ? 'bg-[#fbf8f1] border-[#2a5440] ring-1 ring-[#2a5440]/40 text-[#1c1b18]'
                        : 'bg-[#efe9dc] border-[#d5cab6] text-[#4b4236] hover:border-[#8a6c30]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm">{bc.name}</span>
                      <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-stone-900/8 text-[#3c342a]">
                        {bc.tiers.map((t) => `${t.minCount}+→${t.points}`).join(' / ')} VP
                      </span>
                    </div>
                    <p className="text-xs text-[#615647] mt-0.5">{bc.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ======================== MAIN SANCTUARY TABLETOP ========================
  const matOwner = view.players.find((p) => p.id === inspectPlayerId) ?? me ?? view.players[0]!;
  const isViewingOwnMat = matOwner.id === viewerId;
  const myBonus: BonusCard | null = me?.bonusCards?.[0] ?? null;

  const isFeederPick = isMyPending && step?.kind === 'PICK_FEEDER_DICE';
  const isDrawingCards = isMyPending && step?.kind === 'DRAW_CARDS';
  const isLayingEggs = isMyPending && step?.kind === 'LAY_EGGS';
  const isTucking = isMyPending && step?.kind === 'OPTIONAL_TUCK';
  const isKeepModal = isMyPending && step?.kind === 'KEEP_DRAWN_CARDS';

  // Helper to get egg cost & trade ability
  const openPlayBirdDock = (card: BirdCard) => {
    if (!viewerId) return;
    setInspectPlayerId(viewerId);
    setTradeDraft(null);
    setPlayingBird(card);
    // Pick first eligible habitat that still has space
    const availHab = card.habitats.find((h) => (me?.habitats[h].length ?? 5) < 5) ?? card.habitats[0]!;
    setPlayHab(availHab);
    setEggPaySlots([]);
    setCustomFoodMode(false);
    setCustomFoodSpent(me ? (autoBuildFoodPayment(me.food, card.foodCost)?.spent ?? []) : []);
    playCubeClick();
  };

  return (
    <div className="max-w-[1240px] mx-auto px-2.5 sm:px-4 pt-2.5 pb-28 space-y-2.5 text-[#2a2117]">
      {/* 1. ADAPTIVE 1–5 PLAYER TURN MANAGER */}
      <section aria-label="Turn Manager">
        <div
          className={`flex gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:grid lg:overflow-visible ${turnGridClass}`}
        >
          {view.players.map((p, idx) => {
            const isCurrent = view.turnIndex === idx && view.phase !== 'GAME_OVER';
            const isViewed = inspectPlayerId === p.id;
            const allPlaced = [...p.habitats.forest, ...p.habitats.grassland, ...p.habitats.wetland];
            const totalEggs = allPlaced.reduce((s, b) => s + b.eggs, 0);
            const totalBirds = allPlaced.length;
            const isGameOver = view.phase === 'GAME_OVER';
            const finalVp = isGameOver
              ? allPlaced.reduce((s, b) => s + b.card.points + b.eggs + b.cachedFood + b.tuckedCards, 0) +
                p.roundGoalPoints.reduce((s, g) => s + g, 0) +
                (p.bonusCards ?? []).reduce((s, bc) => s + evaluateBonusCard(bc, p), 0)
              : null;

            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setInspectPlayerId(p.id)}
                className={`min-w-[196px] lg:min-w-0 shrink-0 rounded-2xl px-2.5 py-2 text-left border transition cursor-pointer ${
                  isCurrent
                    ? 'bg-[#fbf8f1] border-[#2a5440] ring-1 ring-[#2a5440]/35 shadow-sm'
                    : isViewed
                      ? 'bg-[#f6f2e8] border-[#2b5668]/70 shadow-xs'
                      : 'bg-[#f3eee3] border-[#d5cab6] hover:border-[#b5a68e]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono text-[10px] font-bold text-[#7c7161] shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="text-sm shrink-0">{p.avatar}</span>
                    <span className="font-semibold text-xs text-[#26211b] truncate">
                      {p.name}
                      {p.id === viewerId && <span className="text-[#2a5440] ml-0.5">(You)</span>}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {idx === view.firstPlayerIndex && (
                      <span
                        title="First Player this round"
                        className="px-1.5 py-0.5 rounded bg-stone-900/8 text-[#4a3e2e] text-[9px] font-bold"
                      >
                        1st
                      </span>
                    )}
                    {isCurrent && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#1c1b18] text-[#f5f1e8] text-[9px] font-semibold">
                        Active
                      </span>
                    )}
                    {finalVp !== null && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#2a5440] text-[#f5f1e8] text-[10px] font-mono font-bold">
                        {finalVp} VP
                      </span>
                    )}
                  </div>
                </div>

                {/* Action cubes & stats */}
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5" title={`${p.actionCubesRemaining} action cubes left`}>
                    {Array.from({ length: Math.min(8, Math.max(p.actionCubesRemaining, 0)) }, (_, ci) => (
                      <span
                        key={ci}
                        className="w-2.5 h-2.5 rounded-[3px] border border-black/20 shadow-xs"
                        style={{ backgroundColor: p.color || '#0ea5e9' }}
                      />
                    ))}
                    {p.actionCubesRemaining === 0 && (
                      <span className="text-[9px] text-[#7c6951] font-medium">0 cubes</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#564635]">
                    <span title="Played birds">🐦{totalBirds}</span>
                    <span title="Eggs on birds">🥚{totalEggs}</span>
                    <span title="Cards in hand">🃏{p.handCount}</span>
                  </div>
                </div>

                {/* Compact food inventory */}
                <div className="mt-1 flex items-center justify-between gap-1 pt-1 border-t border-[#e5d8bf]">
                  {FOOD_TYPES.map((f) => (
                    <span key={f} className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-[#3f3224]">
                      <WingspanFoodIcon food={f} size={11} />
                      <span>{p.food[f]}</span>
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. SLIM ROUND GOALS STRIP (WITH HOVER/CLICK LIVE STANDINGS) */}
      <section className="rounded-2xl bg-[#f6f2e8] border border-[#d5cab6] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shadow-xs relative">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5b5143]">
          <span>Round {view.roundNumber}/{view.totalRounds} Goals</span>
          <span className="hidden sm:inline font-normal normal-case text-[#7d7262]">(hover for live standings)</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {view.roundGoals.map((g, gi) => {
            const isCurrent = gi + 1 === view.roundNumber && view.phase !== 'GAME_OVER';
            const isPast = gi + 1 < view.roundNumber || view.phase === 'GAME_OVER';
            const isOpen = hoverGoalIdx === gi;
            const standings = [...view.players]
              .map((p) => ({
                id: p.id,
                name: p.name,
                val: evaluateRoundGoalMetric(g.metricId, p),
                pts: p.roundGoalPoints[gi],
              }))
              .sort((a, b) => b.val - a.val);

            return (
              <div
                key={g.id}
                className="relative"
                onMouseEnter={() => setHoverGoalIdx(gi)}
                onMouseLeave={() => setHoverGoalIdx(null)}
              >
                <button
                  type="button"
                  onClick={() => setHoverGoalIdx(isOpen ? null : gi)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition flex items-center gap-1.5 cursor-pointer ${
                    isCurrent
                      ? 'bg-[#2a5440] text-[#f5f2ea] border-[#2a5440]'
                      : isPast
                        ? 'bg-[#e6dfd1] text-[#635847] border-[#ccc0ac]'
                        : 'bg-[#fbf8f1] text-[#3c342a] border-[#d5cab6]'
                  }`}
                >
                  <span className="font-mono text-[10px] opacity-80">R{gi + 1}</span>
                  <span>{g.name}</span>
                </button>

                {isOpen && (
                  <div className="absolute right-0 sm:left-0 top-full mt-1.5 z-40 w-60 rounded-2xl bg-[#1c1b18] text-[#f5f1e8] border border-white/[0.14] p-3 shadow-2xl space-y-1.5">
                    <div className="font-display font-bold text-xs text-[#e6d2a2]">{g.name}</div>
                    <p className="text-[10px] text-zinc-400 leading-snug">{g.description}</p>
                    <div className="pt-1 border-t border-white/[0.10] space-y-1">
                      {standings.map((s) => (
                        <div key={s.id} className="flex items-center justify-between text-[11px]">
                          <span className="truncate">{s.name}</span>
                          <span className="font-mono font-semibold text-[#d4b982]">
                            {s.val}{s.pts !== undefined ? ` (${s.pts} VP)` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. SHARED PUBLIC TABLE: BIRDFEEDER + BIRD DECK & 3-CARD TRAY */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
        {/* Birdfeeder Tower */}
        <div
          className={`lg:col-span-4 rounded-2xl bg-[#fbf8f1] border p-3 flex flex-col justify-between gap-2 shadow-sm transition ${
            isFeederPick ? 'border-[#2a5440] ring-1 ring-[#2a5440]/40' : 'border-[#d5cab6]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5b4b38]">
              Birdfeeder ({view.birdfeeder.length}/5)
            </span>
            <button
              type="button"
              disabled={!canActNow || !isFeederPick || !view.canRerollFeeder}
              onClick={() => dispatch({ type: 'REROLL_FEEDER' }, 'dice')}
              title={
                view.canRerollFeeder
                  ? 'All dice match (or 1 left) — reroll all 5 dice!'
                  : 'Reroll unlocked only when all dice in feeder show the same face'
              }
              className="px-2.5 py-1 rounded-lg bg-[#e8dcc2] hover:bg-[#ddd0b0] text-[#3b2f21] border border-[#c3b18f] text-[10px] font-bold disabled:opacity-40 transition"
            >
              🎲 Reroll Feeder
            </button>
          </div>

          <div className="flex items-center gap-3">
            <img
              src="/art/wingspan/birdfeeder.webp"
              alt="Wooden Birdhouse Feeder"
              className="w-16 h-16 rounded-xl object-cover border border-[#cbb998] shadow-sm shrink-0"
             loading="lazy" decoding="async"/>
            <div className="flex-1 flex flex-wrap gap-1.5">
              {view.birdfeeder.map((die, idx) => {
                const allowed = !step || step.kind !== 'PICK_FEEDER_DICE' || !step.allowed
                  ? true
                  : die === 'invertebrate_or_seed'
                    ? step.allowed.includes('invertebrate') || step.allowed.includes('seed')
                    : step.allowed.includes(die);
                const pickable = canActNow && isFeederPick && allowed;
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!pickable}
                    onClick={() => {
                      if (die === 'invertebrate_or_seed') {
                        if (step?.kind === 'PICK_FEEDER_DICE' && step.allowed) {
                          const only =
                            step.allowed.includes('invertebrate') && !step.allowed.includes('seed')
                              ? 'invertebrate'
                              : !step.allowed.includes('invertebrate') && step.allowed.includes('seed')
                                ? 'seed'
                                : null;
                          if (only) {
                            dispatch({ type: 'TAKE_FEEDER_DIE', dieIndex: idx, asFood: only }, 'draw');
                            return;
                          }
                        }
                        setDualDieIndex(idx);
                      } else {
                        dispatch({ type: 'TAKE_FEEDER_DIE', dieIndex: idx }, 'draw');
                      }
                    }}
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shadow-xs transition ${
                      pickable
                        ? 'bg-white border-[#2a5440] ring-1 ring-[#2a5440]/35 hover:scale-105 cursor-pointer'
                        : 'bg-[#ede6d8] border-[#cfc3ad] opacity-80'
                    }`}
                  >
                    <WingspanFoodIcon food={die} size={22} />
                  </button>
                );
              })}
            </div>
          </div>

          {dualDieIndex !== null && (
            <div className="flex items-center gap-1.5 pt-1 text-xs bg-[#f2ece0] border border-[#cfc3ad] rounded-xl px-2.5 py-1.5">
              <span className="font-semibold text-[#26211b]">Take die as:</span>
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: 'TAKE_FEEDER_DIE', dieIndex: dualDieIndex, asFood: 'invertebrate' }, 'draw');
                  setDualDieIndex(null);
                }}
                className="px-2.5 py-0.5 rounded-lg bg-[#2a5440] text-[#f5f2ea] font-semibold cursor-pointer"
              >
                Invertebrate
              </button>
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: 'TAKE_FEEDER_DIE', dieIndex: dualDieIndex, asFood: 'seed' }, 'draw');
                  setDualDieIndex(null);
                }}
                className="px-2.5 py-0.5 rounded-lg bg-[#8a6c30] text-[#fbf8f1] font-semibold cursor-pointer"
              >
                Seed
              </button>
            </div>
          )}
        </div>

        {/* Face-Down Deck + 3-Card Bird Tray */}
        <div
          className={`lg:col-span-8 rounded-2xl bg-[#fbf8f1] border p-3 flex flex-col justify-between gap-2 shadow-sm transition ${
            isDrawingCards ? 'border-[#2b5668] ring-1 ring-[#2b5668]/40' : 'border-[#d5cab6]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-[#5b4b38]">
              Bird Tray & Deck
            </span>
            <span className="text-[11px] text-[#75624c]">
              {isDrawingCards
                ? `Draw ${step.remaining} bird card(s) from Tray or Deck (refills at end of turn)`
                : `${view.birdDeckCount} cards in deck · Click ↻ to flip`}
            </span>
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:grid lg:grid-cols-12 lg:items-stretch">
            {/* Deck stack */}
            <button
              type="button"
              disabled={!canActNow || !isDrawingCards || view.birdDeckCount + (view.birdDiscardCount ?? 0) === 0}
              onClick={() => dispatch({ type: 'DRAW_BIRD_CARD', source: 'deck' }, 'draw')}
              className={`min-w-[106px] lg:min-w-0 lg:col-span-2 h-[164px] rounded-2xl overflow-hidden border relative flex flex-col items-center justify-end p-2 shadow-sm transition ${
                isDrawingCards && canActNow && view.birdDeckCount + (view.birdDiscardCount ?? 0) > 0
                  ? 'border-[#2b5668] ring-2 ring-[#2b5668]/45 hover:scale-[1.02] cursor-pointer'
                  : 'border-[#c8bba4] opacity-90 cursor-default'
              }`}
            >
              <img
                src="/art/wingspan/back-bird.webp"
                alt="Bird Deck"
                className="absolute inset-0 w-full h-full object-cover"
               loading="lazy" decoding="async"/>
              <div className="relative z-10 w-full rounded-lg bg-[#1d1710]/85 text-amber-100 px-1.5 py-1 text-center border border-amber-200/20">
                <div className="font-mono font-extrabold text-xs">{view.birdDeckCount}</div>
                <div className="text-[9px] font-semibold leading-tight">
                  {isDrawingCards ? 'Draw Deck' : 'Deck'}
                </div>
              </div>
            </button>

            {/* 3 Face-Up Bird Tray slots */}
            <div className="flex gap-2 lg:col-span-10 lg:grid lg:grid-cols-3">
              {[0, 1, 2].map((idx) => {
                const trayCard = view.birdTray[idx];
                if (!trayCard) {
                  return (
                    <div
                      key={idx}
                      className="min-w-[152px] lg:min-w-0 h-[164px] rounded-2xl border-2 border-dashed border-[#c7b79a] bg-[#efe5d0]/60 flex flex-col items-center justify-center text-[11px] text-[#85725a] px-2 text-center"
                    >
                      <span className="font-semibold">Taken</span>
                      <span className="text-[10px] opacity-80">Refills end of turn</span>
                    </div>
                  );
                }
                return (
                  <WingspanBirdCard
                    key={trayCard.id}
                    card={trayCard}
                    variant="compact"
                    highlighted={canActNow && isDrawingCards}
                    disabled={!canActNow || !isDrawingCards}
                    onClick={() => dispatch({ type: 'DRAW_BIRD_CARD', source: 'tray', trayIndex: idx }, 'draw')}
                    className="min-w-[156px] lg:min-w-0"
                  />
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4. 3-HABITAT SANCTUARY MAT */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#4b3c2c]">
              {isViewingOwnMat
                ? 'Your Sanctuary Mat'
                : `Inspecting ${matOwner.avatar} ${matOwner.name}’s Sanctuary`}
            </span>
            {!isViewingOwnMat && viewerId && (
              <button
                type="button"
                onClick={() => setInspectPlayerId(viewerId)}
                className="px-2.5 py-0.5 rounded-full bg-[#1c1b18] hover:bg-[#2c2a25] text-[#f5f1e8] text-[11px] font-semibold cursor-pointer"
              >
                ← Return to Yours
              </button>
            )}
          </div>
          {view.lastEventText && (
            <span className="hidden md:inline text-[11px] text-[#5e5445] font-medium truncate max-w-md">
              {view.lastEventText}
            </span>
          )}
        </div>

        {/* Mobile Habitat Tabs */}
        <div className="grid grid-cols-3 gap-1.5 lg:hidden">
          {HAB_META.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => setActiveHabTab(h.id)}
              className={`h-9 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeHabTab === h.id
                  ? 'bg-[#1c1b18] text-[#f5f1e8] border-[#1c1b18]'
                  : 'bg-[#f6f2e8] border-[#d5cab6] text-[#4b4236]'
              }`}
            >
              <HabitatIcon habitat={h.id} size={14} />
              <span>{h.name} ({matOwner.habitats[h.id].length})</span>
            </button>
          ))}
        </div>

        <div className="space-y-2">
          {HAB_META.map((hab) => {
            const birds = matOwner.habitats[hab.id];
            const yieldVal = hab.yields[birds.length] ?? hab.yields[hab.yields.length - 1]!;
            const isHiddenMobile = activeHabTab !== hab.id;
            const canActivateRow =
              isViewingOwnMat && canActNow && view.phase === 'TURN' && !playingBird;
            const supportsTrade = birds.length === 1 || birds.length === 3 || birds.length === 5;
            const hasTradeResource =
              hab.id === 'forest'
                ? (me?.hand?.length ?? 0) > 0
                : hab.id === 'grassland'
                  ? FOOD_TYPES.some((f) => (me?.food[f] ?? 0) > 0)
                  : [...(me?.habitats.forest ?? []), ...(me?.habitats.grassland ?? []), ...(me?.habitats.wetland ?? [])].some(
                      (b) => b.eggs > 0,
                    );

            return (
              <div
                key={hab.id}
                className={`${isHiddenMobile ? 'hidden lg:flex' : 'flex'} flex-col lg:flex-row lg:items-center gap-2.5 rounded-2xl border p-2.5 shadow-md text-white ${hab.bannerClass}`}
              >
                {/* Left Habitat Action Column */}
                <div className="lg:w-[164px] shrink-0 flex lg:flex-col items-center lg:items-stretch justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HabitatIcon habitat={hab.id} size={18} />
                    <div>
                      <div className="font-display font-bold text-sm leading-tight">{hab.name}</div>
                      <div className="text-[11px] text-white/85">
                        +{yieldVal} {hab.yieldUnit}
                      </div>
                    </div>
                  </div>
                  {isViewingOwnMat && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={!canActivateRow}
                        onClick={() => dispatch({ type: 'ACTIVATE_HABITAT', habitat: hab.id }, 'snap')}
                        className={`flex-1 h-8 px-3 rounded-xl font-extrabold text-xs shadow-sm disabled:opacity-35 transition cursor-pointer disabled:cursor-default ${hab.btnClass}`}
                      >
                        {hab.action}
                      </button>
                      {supportsTrade && hasTradeResource && (
                        <button
                          type="button"
                          disabled={!canActivateRow}
                          title={`Spend 1 ${hab.id === 'forest' ? 'card' : hab.id === 'grassland' ? 'food' : 'egg'} for +1 ${hab.yieldUnit}`}
                          onClick={() => {
                            const init: TradeDraft = { habitat: hab.id };
                            if (hab.id === 'forest' && me?.hand?.[0]) {
                              init.tradeCardId = me.hand[0].id;
                            } else if (hab.id === 'grassland' && me) {
                              init.tradeFood = FOOD_TYPES.find((f) => me.food[f] > 0);
                            } else if (hab.id === 'wetland' && me) {
                              for (const h of ['forest', 'grassland', 'wetland'] as Habitat[]) {
                                const si = me.habitats[h].findIndex((b) => b.eggs > 0);
                                if (si >= 0) {
                                  init.tradeEggFrom = { habitat: h, slotIndex: si };
                                  break;
                                }
                              }
                            }
                            setTradeDraft(init);
                            playCubeClick();
                          }}
                          className="h-8 px-2 rounded-xl bg-black/45 hover:bg-black/65 border border-white/25 text-[10px] font-bold text-amber-200 disabled:opacity-35 shrink-0"
                        >
                          +1 Trade
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Right 5 Bird Columns */}
                <div className="flex-1 flex gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:grid lg:grid-cols-5 lg:overflow-visible">
                  {[0, 1, 2, 3, 4].map((slotIdx) => {
                    const placed: PlacedBird | undefined = birds[slotIdx];
                    const canLayHere =
                      isViewingOwnMat &&
                      canActNow &&
                      isLayingEggs &&
                      Boolean(placed) &&
                      (!step.nestFilter || placed!.card.nest === step.nestFilter || placed!.card.nest === 'star');
                    const canPayEggHere =
                      isViewingOwnMat &&
                      Boolean(playingBird) &&
                      Boolean(placed) &&
                      placed!.eggs > 0;
                    const laidCount = layEggTargets.filter(
                      (t) => t.habitat === hab.id && t.slotIndex === slotIdx,
                    ).length;
                    const paidCount = eggPaySlots.filter(
                      (t) => t.habitat === hab.id && t.slotIndex === slotIdx,
                    ).length;
                    const isNextPlayTarget =
                      isViewingOwnMat &&
                      playingBird !== null &&
                      playHab === hab.id &&
                      slotIdx === birds.length &&
                      playingBird.habitats.includes(hab.id);

                    if (!placed) {
                      const cost = EGG_COST_BY_COL[slotIdx] ?? 0;
                      const colYield = hab.yields[slotIdx] ?? 1;
                      return (
                        <div
                          key={slotIdx}
                          className={`min-w-[122px] lg:min-w-0 shrink-0 h-[108px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-1 transition ${
                            isNextPlayTarget
                              ? 'border-[#f2ede2] bg-white/15 ring-1 ring-[#f2ede2]/50'
                              : 'border-white/25 bg-black/20'
                          }`}
                        >
                          <div className="text-[10px] font-bold text-white/90">
                            {isNextPlayTarget ? `Play ${playingBird?.name}` : `Slot ${slotIdx + 1} · +${colYield}`}
                          </div>
                          <div className="flex items-center gap-1 text-[10px] text-amber-200 font-semibold">
                            {cost === 0 ? (
                              <span>Free</span>
                            ) : (
                              <>
                                <span>−{cost}</span>
                                <EggPip filled size={10} />
                              </>
                            )}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <PlacedBirdSlot
                        key={`${hab.id}-${slotIdx}-${placed.card.id}`}
                        placed={placed}
                        pendingLaid={laidCount}
                        pendingPaid={paidCount}
                        highlightLay={canLayHere}
                        highlightPay={canPayEggHere}
                        onClick={() => {
                          if (canLayHere && step.kind === 'LAY_EGGS') {
                            if (
                              layEggTargets.length < step.remaining &&
                              placed.eggs + laidCount < placed.card.eggLimit
                            ) {
                              setLayEggTargets([...layEggTargets, { habitat: hab.id, slotIndex: slotIdx }]);
                              playEggLay();
                            }
                          } else if (canPayEggHere && playingBird) {
                            const needed = EGG_COST_BY_COL[me?.habitats[playHab].length ?? 0] ?? 0;
                            if (paidCount < placed.eggs && eggPaySlots.length < needed) {
                              setEggPaySlots([...eggPaySlots, { habitat: hab.id, slotIndex: slotIdx }]);
                              playCubeClick();
                            } else if (paidCount > 0) {
                              const idxToRemove = eggPaySlots.findIndex(
                                (ep) => ep.habitat === hab.id && ep.slotIndex === slotIdx,
                              );
                              if (idxToRemove >= 0) {
                                setEggPaySlots(eggPaySlots.filter((_, i) => i !== idxToRemove));
                              }
                            }
                          }
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. YOUR HAND & PINNED PRIVATE BONUS CARD */}
      {me?.hand && (
        <section className="rounded-2xl bg-[#fbf8f1] border border-[#d5cab6] p-3 space-y-2 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[#5b5143]">
              Your Hand ({me.hand.length})
            </span>
            <span className="text-[11px] text-[#756a5a]">
              {isTucking
                ? `Tap any bird in hand to tuck under ${step.sourceLabel}`
                : canActNow && view.phase === 'TURN'
                  ? 'Tap any bird to play · ↻ to flip & see affordability'
                  : 'Click ↻ on any bird to inspect'}
            </span>
          </div>

          <div className="flex flex-col md:flex-row gap-2.5 items-stretch">
            {/* Pinned Secret Bonus Card */}
            {myBonus && (
              <div className="md:w-[224px] shrink-0 rounded-2xl bg-[#1c1b18] text-[#f5f1e8] border border-white/[0.12] p-3 flex flex-col justify-between shadow-md">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider text-[#d4b982] font-semibold">
                    <span>🔒 Private Bonus</span>
                    <span className="font-mono text-[#e6d2a2]">
                      {evaluateBonusCard(myBonus, me)} VP now
                    </span>
                  </div>
                  <div className="font-display font-bold text-sm text-[#f5f1e8]">{myBonus.name}</div>
                  <p className="text-[11px] text-zinc-400 leading-snug">{myBonus.description}</p>
                </div>
                <div className="pt-2 mt-2 border-t border-white/[0.10] flex items-center justify-between text-[10px] font-mono text-zinc-300">
                  <span>Matched: {evaluateBonusCardCount(myBonus, me)}</span>
                  <span>{myBonus.tiers.map((t) => `${t.minCount}+→${t.points}`).join(' | ')}</span>
                </div>
              </div>
            )}

            {/* Horizontal scrollable Bird Hand */}
            <div className="flex-1 flex gap-2.5 overflow-x-auto pb-1.5 pt-2 px-1">
              {me.hand.length === 0 ? (
                <div className="w-full py-10 text-center text-xs text-[#7c6951] border-2 border-dashed border-[#cbb998] rounded-2xl">
                  No bird cards in hand — activate <strong>Wetland</strong> to draw more!
                </div>
              ) : (
                me.hand.map((b) => {
                  const canPlay = canActNow && view.phase === 'TURN';
                  const affordableFood = autoBuildFoodPayment(me.food, b.foodCost) !== null;
                  const canFitRow = b.habitats.some((h) => me.habitats[h].length < 5);
                  const isPlayableHint = hintsEnabled && canPlay && affordableFood && canFitRow;
                  const isInteractive = isTucking ? canActNow : canPlay;

                  return (
                    <WingspanBirdCard
                      key={b.id}
                      card={b}
                      supply={me.food}
                      matHabitats={me.habitats}
                      selected={playingBird?.id === b.id}
                      highlighted={isPlayableHint || (isTucking && canActNow)}
                      disabled={!isInteractive}
                      onClick={() => {
                        if (isTucking && canActNow) {
                          dispatch({ type: 'TUCK_CARD', cardId: b.id }, 'snap');
                        } else if (canPlay) {
                          openPlayBirdDock(b);
                        }
                      }}
                      className="w-[178px] shrink-0"
                    />
                  );
                })
              )}
            </div>
          </div>
        </section>
      )}

      {/* 6. FLOATING ZERO-LAYOUT-SHIFT ACTION DOCK */}
      {isMyPending && step && !isKeepModal && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-xl rounded-2xl bg-[#16181d]/96 text-[#f5f1e8] border border-[#d4b982]/45 px-4 py-3 shadow-2xl backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs space-y-0.5">
            <div className="font-semibold text-[#e6d2a2]">{step.sourceLabel}</div>
            <div className="text-zinc-300">
              {step.kind === 'PICK_FEEDER_DICE' && `Pick ${step.remaining} die(s) from the Birdfeeder above.`}
              {step.kind === 'LAY_EGGS' &&
                `Tap ${step.remaining} bird(s) on your mat to lay eggs (${layEggTargets.length}/${step.remaining}).`}
              {step.kind === 'DRAW_CARDS' &&
                `Draw ${step.remaining} bird card(s) from Tray or Deck above.`}
              {step.kind === 'OPTIONAL_TUCK' &&
                `Tap any card in your hand to tuck under ${step.sourceLabel}, or Skip.`}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {step.kind === 'LAY_EGGS' && (
              <>
                {layEggTargets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setLayEggTargets([])}
                    className="h-9 px-3 rounded-xl bg-white/[0.08] text-xs font-medium text-zinc-200 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  disabled={!canActNow || layEggTargets.length !== step.remaining}
                  onClick={() => {
                    dispatch({ type: 'PLACE_EGGS', targets: layEggTargets }, 'egg');
                    setLayEggTargets([]);
                  }}
                  className="h-9 px-4 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs disabled:opacity-40 cursor-pointer"
                >
                  Confirm Eggs ({layEggTargets.length}/{step.remaining})
                </button>
              </>
            )}
            <button
              type="button"
              disabled={!canActNow}
              onClick={() => {
                dispatch({ type: 'SKIP_STEP' }, 'snap');
                setLayEggTargets([]);
              }}
              className="h-9 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-zinc-200 cursor-pointer"
            >
              Skip
            </button>
          </div>
        </div>
      )}

      {/* PLAY BIRD FLOATING DOCK */}
      {playingBird && me && !isMyPending && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-2xl rounded-2xl bg-[#16181d]/96 text-[#f5f1e8] border border-white/[0.14] px-4 py-3 shadow-2xl backdrop-blur-md space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="font-display font-bold text-sm text-[#f2ede2]">
              Play {playingBird.name} ({playingBird.points} VP)
            </div>
            <button
              type="button"
              onClick={() => {
                setPlayingBird(null);
                setEggPaySlots([]);
              }}
              className="text-xs text-zinc-400 hover:text-zinc-100 font-medium cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {/* Habitat choice */}
          <div className="flex flex-wrap gap-1.5">
            {playingBird.habitats.map((h) => {
              const col = me.habitats[h].length;
              const full = col >= 5;
              const cost = EGG_COST_BY_COL[col] ?? 0;
              return (
                <button
                  key={h}
                  type="button"
                  disabled={full}
                  onClick={() => {
                    setPlayHab(h);
                    setEggPaySlots([]);
                  }}
                  className={`h-8 px-2.5 rounded-xl text-xs font-semibold capitalize flex items-center gap-1.5 border cursor-pointer ${
                    playHab === h
                      ? 'bg-[#f2ede2] text-[#121316] border-[#f2ede2]'
                      : 'bg-white/[0.06] text-zinc-200 border-white/[0.12]'
                  } disabled:opacity-35`}
                >
                  <HabitatIcon habitat={h} size={13} />
                  <span>{full ? `${h} (Full)` : `${h} (${cost} egg)`}</span>
                </button>
              );
            })}
          </div>

          {/* Food + Eggs + Confirm */}
          {(() => {
            const eggCost = EGG_COST_BY_COL[me.habitats[playHab].length] ?? 0;
            const autoPlan = autoBuildFoodPayment(me.food, playingBird.foodCost);
            const activeSpent = customFoodMode ? customFoodSpent : (autoPlan?.spent ?? []);
            const foodValid = canPayBirdFood(me.food, playingBird.foodCost, activeSpent);

            const autoPickEggs = () => {
              const auto: Array<{ habitat: Habitat; slotIndex: number }> = [];
              for (const h of ['forest', 'grassland', 'wetland'] as Habitat[]) {
                me.habitats[h].forEach((b, idx) => {
                  let e = b.eggs;
                  while (e > 0 && auto.length < eggCost) {
                    auto.push({ habitat: h, slotIndex: idx });
                    e--;
                  }
                });
              }
              setEggPaySlots(auto);
              playCubeClick();
            };

            return (
              <div className="space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-amber-100/80">Food:</span>
                    {playingBird.foodCost.length === 0 ? (
                      <span className="text-emerald-300 font-bold">Free</span>
                    ) : activeSpent.length === 0 && !customFoodMode ? (
                      <span className="text-rose-300 font-semibold">Not enough food</span>
                    ) : (
                      activeSpent.map((f, i) => <WingspanFoodIcon key={i} food={f} size={15} />)
                    )}
                    {!customFoodMode && autoPlan?.usedWildSub && (
                      <span className="text-amber-300 text-[10px]">(2-for-1 swap)</span>
                    )}
                  </div>
                  {playingBird.foodCost.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!customFoodMode) {
                          setCustomFoodSpent(autoPlan?.spent ?? []);
                          setCustomFoodMode(true);
                        } else {
                          setCustomFoodMode(false);
                        }
                      }}
                      className="text-[11px] text-sky-300 hover:text-sky-200 underline"
                    >
                      {customFoodMode ? 'Use Auto Food' : 'Customize Food'}
                    </button>
                  )}
                </div>

                {customFoodMode && remainingSupplyForCustom && (
                  <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl bg-black/35 border border-white/10">
                    {FOOD_TYPES.map((f) => (
                      <button
                        key={f}
                        type="button"
                        disabled={remainingSupplyForCustom[f] <= 0}
                        onClick={() => setCustomFoodSpent([...customFoodSpent, f])}
                        className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 disabled:opacity-35 ${foodChipClass(f)}`}
                      >
                        <WingspanFoodIcon food={f} size={12} />
                        <span>+{remainingSupplyForCustom[f]}</span>
                      </button>
                    ))}
                    {customFoodSpent.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCustomFoodSpent(customFoodSpent.slice(0, -1))}
                        className="px-2 py-1 rounded-lg bg-white/10 text-[10px] text-amber-100"
                      >
                        Remove Last
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-2">
                    {eggCost > 0 && (
                      <>
                        <span className="text-amber-200">
                          Eggs: <strong>{eggPaySlots.length}/{eggCost}</strong> (tap birds above)
                        </span>
                        {eggPaySlots.length < eggCost && (
                          <button
                            type="button"
                            onClick={autoPickEggs}
                            className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-bold"
                          >
                            Auto-pick Eggs
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={
                      !canActNow ||
                      me.habitats[playHab].length >= 5 ||
                      !foodValid.ok ||
                      eggPaySlots.length !== eggCost
                    }
                    onClick={() => {
                      dispatch(
                        {
                          type: 'PLAY_BIRD',
                          cardId: playingBird.id,
                          habitat: playHab,
                          foodSpent: activeSpent,
                          eggPayments: eggPaySlots,
                        },
                        'bird',
                      );
                      setPlayingBird(null);
                      setEggPaySlots([]);
                    }}
                    className="h-9 px-4 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs disabled:opacity-40 shrink-0 cursor-pointer"
                  >
                    Confirm Play Bird
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ROW 1 / ROW 3 TRADE FLOATING DOCK */}
      {tradeDraft && me && !playingBird && !isMyPending && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-xl rounded-2xl bg-[#16181d]/96 text-[#f5f1e8] border border-[#d4b982]/45 px-4 py-3 shadow-2xl backdrop-blur-md space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#e6d2a2] capitalize">
              {tradeDraft.habitat} +1 Bonus Trade
            </span>
            <button
              type="button"
              onClick={() => setTradeDraft(null)}
              className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {tradeDraft.habitat === 'forest' && (
            <div className="flex flex-wrap gap-1.5">
              {(me.hand ?? []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setTradeDraft({ ...tradeDraft, tradeCardId: c.id })}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                    tradeDraft.tradeCardId === c.id
                      ? 'bg-[#2a5440] text-[#f5f2ea] border-[#6fa88b]'
                      : 'bg-white/[0.06] text-zinc-200 border-white/[0.12]'
                  }`}
                >
                  Discard {c.name}
                </button>
              ))}
            </div>
          )}

          {tradeDraft.habitat === 'grassland' && (
            <div className="flex flex-wrap gap-1.5">
              {FOOD_TYPES.filter((f) => me.food[f] > 0).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTradeDraft({ ...tradeDraft, tradeFood: f })}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    tradeDraft.tradeFood === f
                      ? 'bg-[#f2ede2] text-[#121316] border-[#f2ede2]'
                      : 'bg-white/[0.06] text-zinc-200 border-white/[0.12]'
                  }`}
                >
                  <WingspanFoodIcon food={f} size={13} />
                  <span>Spend {FOOD_LABEL[f]}</span>
                </button>
              ))}
            </div>
          )}

          {tradeDraft.habitat === 'wetland' && (
            <div className="flex flex-wrap gap-1.5">
              {(['forest', 'grassland', 'wetland'] as Habitat[]).flatMap((h) =>
                me.habitats[h].map((b, idx) =>
                  b.eggs > 0 ? (
                    <button
                      key={`${h}-${idx}`}
                      type="button"
                      onClick={() =>
                        setTradeDraft({ ...tradeDraft, tradeEggFrom: { habitat: h, slotIndex: idx } })
                      }
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                        tradeDraft.tradeEggFrom?.habitat === h &&
                        tradeDraft.tradeEggFrom?.slotIndex === idx
                          ? 'bg-[#2b5668] text-[#f5f2ea] border-[#6da4bd]'
                          : 'bg-white/[0.06] text-zinc-200 border-white/[0.12]'
                      }`}
                    >
                      Egg from {b.card.name}
                    </button>
                  ) : null,
                ),
              )}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!canActNow}
              onClick={() => {
                dispatch(
                  {
                    type: 'ACTIVATE_HABITAT',
                    habitat: tradeDraft.habitat,
                    tradeBonus: true,
                    ...(tradeDraft.tradeCardId ? { tradeCardId: tradeDraft.tradeCardId } : {}),
                    ...(tradeDraft.tradeFood ? { tradeFood: tradeDraft.tradeFood } : {}),
                    ...(tradeDraft.tradeEggFrom ? { tradeEggFrom: tradeDraft.tradeEggFrom } : {}),
                  },
                  'snap',
                );
                setTradeDraft(null);
              }}
              className="h-9 px-4 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-semibold text-xs cursor-pointer"
            >
              Activate {tradeDraft.habitat} (+1 Bonus)
            </button>
          </div>
        </div>
      )}

      {/* KEEP DRAWN CARDS MODAL */}
      {isKeepModal && step?.kind === 'KEEP_DRAWN_CARDS' && (
        <Modal
          open
          tone="linen"
          maxWidthClass="max-w-2xl"
          backdropClassName="bg-black/75 backdrop-blur-sm"
          ariaLabel={step.sourceLabel}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-display font-bold text-lg">{step.sourceLabel}</div>
                <p className="text-xs text-[#615647]">
                  Keep <strong>{step.keepCount}</strong> of {step.drawn.length} drawn birds ({keepDrawnIds.length}/{step.keepCount} selected)
                </p>
              </div>
              <button
                type="button"
                disabled={!canActNow || keepDrawnIds.length !== step.keepCount}
                onClick={() => {
                  dispatch({ type: 'KEEP_CARDS', keepIds: keepDrawnIds }, 'draw');
                  setKeepDrawnIds([]);
                }}
                className="h-10 px-4 rounded-xl bg-[#1c1b18] hover:bg-[#2c2a25] text-[#f5f1e8] font-semibold text-xs disabled:opacity-40 cursor-pointer"
              >
                Keep Selected
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {step.drawn.map((b) => (
                <WingspanBirdCard
                  key={b.id}
                  card={b}
                  supply={me?.food}
                  matHabitats={me?.habitats}
                  selected={keepDrawnIds.includes(b.id)}
                  onClick={() => {
                    setKeepDrawnIds(
                      keepDrawnIds.includes(b.id)
                        ? keepDrawnIds.filter((x) => x !== b.id)
                        : keepDrawnIds.length < step.keepCount
                          ? [...keepDrawnIds, b.id]
                          : keepDrawnIds,
                    );
                    playCubeClick();
                  }}
                />
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
