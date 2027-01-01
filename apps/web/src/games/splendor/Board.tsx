import React, { useMemo, useState } from 'react';
import { Crown, Lock, Sparkles, X } from 'lucide-react';
import type { GameBoardProps } from '../types';
import { playCardAcquire, playCardSnap, playCoinClink, playCubeClick } from '../../lib/sound';
import {
  GEM_COLORS,
  GEM_META,
  GemIcon,
  NobleTile,
  SplendorCardTile,
  SplendorGemChip,
  TOKEN_COLORS,
  type CardTier,
  type GemColor,
  type GemCost,
  type SplendorCard,
  type SplendorNoble,
  type TokenBank,
  type TokenColor,
} from './SplendorCards';

interface ReservedView {
  id?: string;
  tier: CardTier;
  bonus?: GemColor;
  points?: number;
  cost?: GemCost;
  isBlind: boolean;
  hidden: boolean;
}

interface PlayerView {
  id: string;
  name: string;
  avatar: string;
  color: string;
  tokens: TokenBank;
  tokenCount: number;
  bonuses: GemCost;
  purchasedCount: number;
  purchased: SplendorCard[];
  reservedCount: number;
  reserved: ReservedView[];
  nobles: SplendorNoble[];
  points: number;
}

interface SplendorView {
  players: PlayerView[];
  currentPlayerId: string;
  roundNumber: number;
  phase: 'PLAY' | 'RETURN_TOKENS' | 'CHOOSE_NOBLE' | 'GAME_OVER';
  supply: TokenBank;
  deckCounts: Record<CardTier, number>;
  market: Record<CardTier, Array<SplendorCard | null>>;
  nobles: SplendorNoble[];
  eligibleNobleIds: string[];
  targetPoints: number;
  endTriggeredBy: string | null;
  lastActionSummary: string | null;
}

function affordCheck(card: { cost: GemCost }, bonuses: GemCost, tokens: TokenBank) {
  let goldNeeded = 0;
  for (const c of GEM_COLORS) {
    const net = Math.max(0, card.cost[c] - bonuses[c]);
    goldNeeded += Math.max(0, net - tokens[c]);
  }
  return { canAfford: tokens.gold >= goldNeeded, goldNeeded };
}

export function SplendorBoard({ view, viewerId, isYourTurn, onAction }: GameBoardProps<SplendorView>) {
  const [selectedGems, setSelectedGems] = useState<GemColor[]>([]);
  const [returnSelection, setReturnSelection] = useState<Partial<TokenBank>>({});

  const me = useMemo(
    () => view.players.find((p) => p.id === viewerId) ?? null,
    [view.players, viewerId],
  );
  const canActPlay = isYourTurn && view.phase === 'PLAY';
  const myBonuses: GemCost = me?.bonuses ?? { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  const myTokens: TokenBank = me?.tokens ?? { white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 };

  const gemCountsSelected = (color: GemColor) =>
    selectedGems.filter((g) => g === color).length;

  const nonEmptyColors = GEM_COLORS.filter((c) => view.supply[c] > 0);
  const maxTakeable = Math.min(3, nonEmptyColors.length);

  const hasAnyStandardMove = useMemo(() => {
    if (nonEmptyColors.length > 0) return true;
    if (!me) return false;
    const anyCardAvailable = ([1, 2, 3] as CardTier[]).some(
      (t) => view.market[t].some((c) => c !== null) || view.deckCounts[t] > 0,
    );
    if (me.reservedCount < 3 && anyCardAvailable) return true;
    if (
      me.reserved.some(
        (r) => !r.hidden && r.cost && affordCheck({ cost: r.cost }, myBonuses, myTokens).canAfford,
      )
    ) {
      return true;
    }
    return ([1, 2, 3] as CardTier[]).some((t) =>
      view.market[t].some(
        (c) => c !== null && affordCheck(c, myBonuses, myTokens).canAfford,
      ),
    );
  }, [me, myBonuses, myTokens, nonEmptyColors.length, view.deckCounts, view.market]);

  const isTakeValid =
    (selectedGems.length === 2 &&
      selectedGems[0] === selectedGems[1] &&
      view.supply[selectedGems[0]!] >= 4) ||
    (selectedGems.length === maxTakeable &&
      new Set(selectedGems).size === selectedGems.length &&
      selectedGems.length > 0);

  const toggleGem = (color: GemColor) => {
    if (!canActPlay || view.supply[color] <= 0) return;
    playCubeClick();
    const count = gemCountsSelected(color);
    const hasPair = selectedGems.length === 2 && selectedGems[0] === selectedGems[1];
    if (hasPair) {
      setSelectedGems(color === selectedGems[0] ? [] : [color]);
      return;
    }
    if (count === 1 && selectedGems.length === 1 && view.supply[color] >= 4) {
      setSelectedGems([color, color]);
      return;
    }
    if (count >= 1) {
      setSelectedGems((prev) => prev.filter((g) => g !== color));
      return;
    }
    if (selectedGems.length < 3) {
      setSelectedGems((prev) => [...prev, color]);
    }
  };

  const confirmTakeGems = () => {
    if (!isTakeValid) return;
    playCoinClink();
    onAction({ type: 'TAKE_GEMS', gems: selectedGems });
    setSelectedGems([]);
  };

  const excessToReturn = me ? Math.max(0, me.tokenCount - 10) : 0;
  const returningTotal = TOKEN_COLORS.reduce((s, c) => s + (returnSelection[c] ?? 0), 0);

  const bumpReturn = (c: TokenColor, delta: 1 | -1) => {
    if (!me) return;
    playCubeClick();
    setReturnSelection((prev) => {
      const cur = prev[c] ?? 0;
      const next = cur + delta;
      if (next < 0 || next > me.tokens[c]) return prev;
      if (delta === 1 && returningTotal >= excessToReturn) return prev;
      return { ...prev, [c]: next };
    });
  };

  const submitReturn = () => {
    if (returningTotal !== excessToReturn) return;
    onAction({ type: 'RETURN_TOKENS', tokens: returnSelection });
    setReturnSelection({});
  };

  return (
    <div className="max-w-6xl mx-auto px-2.5 sm:px-4 py-3 space-y-3 pb-24">
      {/* Status Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#111716]/85 border border-white/[0.10] px-3 py-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-emerald-300">Round {view.roundNumber}</span>
          <span className="text-zinc-500">·</span>
          <span className="text-zinc-300">First to {view.targetPoints} VP</span>
          {view.endTriggeredBy && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-300/40 text-amber-200 font-bold text-[10px]">
              Final Round
            </span>
          )}
        </div>
        {view.lastActionSummary && (
          <span className="text-[11px] text-zinc-400 truncate max-w-full sm:max-w-md">
            {view.lastActionSummary}
          </span>
        )}
      </div>

      {/* Return Excess Tokens Prompt */}
      {view.phase === 'RETURN_TOKENS' && isYourTurn && me && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-300/50 p-3 space-y-2.5 shadow-xl">
          <div className="text-xs font-bold text-amber-100">
            Token Limit (10) — Return {excessToReturn} token(s) ({returningTotal}/{excessToReturn} selected)
          </div>
          <div className="flex flex-wrap gap-2">
            {TOKEN_COLORS.filter((c) => me.tokens[c] > 0).map((c) => {
              const sel = returnSelection[c] ?? 0;
              return (
                <div
                  key={c}
                  className="flex items-center gap-1.5 rounded-xl bg-black/40 border border-white/15 px-2 py-1"
                >
                  <GemIcon color={c} className="w-4 h-4" />
                  <span className="text-xs font-bold text-zinc-100">
                    {me.tokens[c] - sel}
                  </span>
                  <button
                    type="button"
                    disabled={sel <= 0}
                    onClick={() => bumpReturn(c, -1)}
                    className="w-6 h-6 rounded-md bg-white/10 hover:bg-white/20 text-xs font-black disabled:opacity-30 cursor-pointer"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    disabled={sel >= me.tokens[c] || returningTotal >= excessToReturn}
                    onClick={() => bumpReturn(c, 1)}
                    className="w-6 h-6 rounded-md bg-amber-400/25 hover:bg-amber-400/40 text-amber-100 text-xs font-black disabled:opacity-30 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              );
            })}
          </div>
          <button
            type="button"
            disabled={returningTotal !== excessToReturn}
            onClick={submitReturn}
            className="h-9 px-4 rounded-xl bg-[#f2ede2] text-[#121316] font-bold text-xs disabled:opacity-40 cursor-pointer"
          >
            Confirm Return
          </button>
        </div>
      )}

      {/* Noble Choice Prompt */}
      {view.phase === 'CHOOSE_NOBLE' && isYourTurn && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-300/50 p-3 space-y-2 shadow-xl">
          <div className="text-xs font-bold text-amber-100 flex items-center gap-1.5">
            <Crown className="w-4 h-4 text-amber-300" />
            Multiple Nobles Visit — Choose 1 (+3 VP)
          </div>
          <div className="flex flex-wrap gap-2">
            {view.nobles
              .filter((n) => view.eligibleNobleIds.includes(n.id))
              .map((n) => (
                <NobleTile
                  key={n.id}
                  noble={n}
                  eligible
                  onPick={() => {
                    playCoinClink();
                    onAction({ type: 'CHOOSE_NOBLE', nobleId: n.id });
                  }}
                />
              ))}
          </div>
        </div>
      )}

      {/* Nobles Row + Gem Bank */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-3">
        <div className="rounded-2xl bg-[#111514]/80 border border-white/[0.09] p-2.5 flex items-center gap-2 overflow-x-auto">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80 shrink-0 px-1 flex items-center gap-1">
            <Crown className="w-3.5 h-3.5" />
            <span>Nobles</span>
          </div>
          {view.nobles.length === 0 ? (
            <span className="text-xs text-zinc-500">All nobles claimed</span>
          ) : (
            view.nobles.map((n) => (
              <NobleTile
                key={n.id}
                noble={n}
                eligible={isYourTurn && view.phase === 'PLAY' ? false : view.eligibleNobleIds.includes(n.id)}
              />
            ))
          )}
        </div>

        <div className="rounded-2xl bg-[#111514]/85 border border-white/[0.09] p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2 w-full sm:w-auto flex-nowrap">
              {GEM_COLORS.map((c) => (
                <SplendorGemChip
                  key={c}
                  color={c}
                  count={view.supply[c]}
                  selectedCount={gemCountsSelected(c)}
                  disabled={!canActPlay || view.supply[c] <= 0}
                  onClick={() => toggleGem(c)}
                />
              ))}
              <SplendorGemChip color="gold" count={view.supply.gold} disabled />
            </div>
            {canActPlay && !hasAnyStandardMove && (
              <button
                type="button"
                onClick={() => onAction({ type: 'PASS' })}
                className="h-8 px-3 rounded-lg bg-amber-500/20 border border-amber-300/45 text-amber-100 font-bold text-[11px] hover:bg-amber-500/30 transition cursor-pointer shrink-0"
              >
                Pass Turn (No Legal Moves)
              </button>
            )}
          </div>

          {selectedGems.length > 0 && canActPlay && (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-black/45 border border-white/10 px-2.5 py-1.5 text-xs">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <span className="text-zinc-400">Taking:</span>
                {selectedGems.map((g, i) => (
                  <span key={`${g}-${i}`} className="inline-flex items-center gap-1 text-zinc-100 font-semibold">
                    <GemIcon color={g} className="w-3.5 h-3.5" />
                    {GEM_META[g].short}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedGems([])}
                  className="p-1 rounded-md hover:bg-white/10 text-zinc-400 cursor-pointer"
                  aria-label="Clear gems"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!isTakeValid}
                  onClick={confirmTakeGems}
                  className="h-7 px-3 rounded-lg bg-[#f2ede2] text-[#121316] font-bold text-[11px] disabled:opacity-40 cursor-pointer"
                >
                  Take Gems
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3-Tier Market Grid (Tier 3 -> Tier 1) */}
      <div className="space-y-2.5">
        {([3, 2, 1] as CardTier[]).map((tier) => {
          const deckTheme =
            tier === 3
              ? {
                  outer: 'from-[#1e3562] via-[#17284a] to-[#0f1a33] border-[#7aa2ea]/55 text-sky-100',
                  frame: 'border-[#9ec0ff]/35',
                  roman: 'III',
                  pips: 3,
                  pipColor: 'bg-sky-200',
                }
              : tier === 2
                ? {
                    outer: 'from-[#6b4d1b] via-[#4a3412] to-[#2e200b] border-[#e6be73]/55 text-amber-100',
                    frame: 'border-[#f0cf8e]/35',
                    roman: 'II',
                    pips: 2,
                    pipColor: 'bg-amber-200',
                  }
                : {
                    outer: 'from-[#144a38] via-[#0f3629] to-[#0a231b] border-[#66cfa8]/55 text-emerald-100',
                    frame: 'border-[#8be0bf]/35',
                    roman: 'I',
                    pips: 1,
                    pipColor: 'bg-emerald-200',
                  };
          const canBlindReserve =
            canActPlay && (me?.reservedCount ?? 3) < 3 && view.deckCounts[tier] > 0;
          return (
            <div key={tier} className="grid grid-cols-[54px_1fr] sm:grid-cols-[74px_1fr] gap-2 items-stretch">
              <button
                type="button"
                disabled={!canBlindReserve}
                onClick={() => {
                  playCardSnap();
                  onAction({ type: 'RESERVE_CARD', tier });
                }}
                title="Blind-reserve top card (+1 Gold)"
                className={`relative h-[168px] sm:h-[192px] rounded-2xl border bg-gradient-to-b ${deckTheme.outer} p-1.5 flex flex-col items-center justify-between text-center shadow-[4px_5px_0_rgba(10,12,15,0.85),0_10px_18px_-4px_rgba(0,0,0,0.75)] transition ${
                  canBlindReserve
                    ? 'cursor-pointer hover:-translate-y-0.5 hover:brightness-115'
                    : 'opacity-75 cursor-default'
                }`}
              >
                <span className={`w-full h-full rounded-xl border ${deckTheme.frame} flex flex-col items-center justify-between py-2.5 px-1 bg-black/15`}>
                  <span className="flex items-center gap-0.5" aria-hidden="true">
                    {Array.from({ length: deckTheme.pips }).map((_, idx) => (
                      <span key={idx} className={`w-1.5 h-1.5 rounded-full ${deckTheme.pipColor} opacity-90 shadow`} />
                    ))}
                  </span>

                  <span className="font-display font-black text-xl sm:text-2xl tracking-wider leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]">
                    {deckTheme.roman}
                  </span>

                  <span className="flex flex-col items-center gap-0.5">
                    <span className="px-1.5 py-0.5 rounded-full bg-black/55 border border-white/20 font-mono text-[11px] font-black leading-none text-[#f5efe0]">
                      {view.deckCounts[tier]}
                    </span>
                    <span className="text-[7.5px] font-bold uppercase tracking-widest opacity-80">
                      Blind
                    </span>
                  </span>
                </span>
              </button>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2 min-w-0">
                {view.market[tier].map((card, slot) => {
                  if (!card) {
                    return (
                      <div
                        key={`empty-${tier}-${slot}`}
                        className="h-[168px] sm:h-[192px] rounded-2xl border border-dashed border-white/[0.10] bg-black/25"
                      />
                    );
                  }
                  const { canAfford, goldNeeded } = affordCheck(card, myBonuses, myTokens);
                  return (
                    <SplendorCardTile
                      key={card.id}
                      card={card}
                      canAfford={canAfford}
                      goldNeeded={goldNeeded}
                      bonuses={myBonuses}
                      canAct={canActPlay}
                      canReserve={(me?.reservedCount ?? 3) < 3}
                      onBuy={() => {
                        playCardAcquire();
                        onAction({ type: 'BUY_CARD', source: 'market', tier, cardId: card.id });
                      }}
                      onReserve={() => {
                        playCardSnap();
                        onAction({ type: 'RESERVE_CARD', tier, cardId: card.id });
                      }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Your Reserved Hand */}
      {me && me.reserved.length > 0 && (
        <div className="rounded-2xl bg-[#111514]/85 border border-amber-300/25 p-3 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Your Reserved Cards ({me.reserved.length}/3)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {me.reserved.map((r, idx) => {
              if (!r.id || !r.bonus || !r.cost) return null;
              const fullCard: SplendorCard = {
                id: r.id,
                tier: r.tier,
                bonus: r.bonus,
                points: r.points ?? 0,
                cost: r.cost,
              };
              const { canAfford, goldNeeded } = affordCheck(fullCard, myBonuses, myTokens);
              return (
                <SplendorCardTile
                  key={`${r.id}-${idx}`}
                  card={fullCard}
                  canAfford={canAfford}
                  goldNeeded={goldNeeded}
                  bonuses={myBonuses}
                  canAct={canActPlay}
                  canReserve={false}
                  compact
                  onBuy={() => {
                    playCardAcquire();
                    onAction({ type: 'BUY_CARD', source: 'reserved', cardId: r.id });
                  }}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* Player Tableaux */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {view.players.map((p) => {
          const isCurrent = p.id === view.currentPlayerId && view.phase !== 'GAME_OVER';
          const isMe = p.id === viewerId;
          return (
            <div
              key={p.id}
              className={`rounded-2xl border p-2.5 space-y-2 ${
                isCurrent
                  ? 'bg-[#17211d]/95 border-emerald-400/55 shadow-lg'
                  : 'bg-[#111514]/80 border-white/[0.08]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-base">{p.avatar}</span>
                  <span className="text-xs font-bold text-zinc-100 truncate">
                    {p.name}
                    {isMe ? ' (You)' : ''}
                  </span>
                  {isCurrent && (
                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 text-[9px] font-bold uppercase shrink-0">
                      Turn
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0 text-xs">
                  <span className="text-zinc-400">{p.purchasedCount} cards</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#f2ede2] text-[#121316] font-black">
                    {p.points} VP
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                {GEM_COLORS.map((c) => (
                  <span
                    key={c}
                    className="inline-flex items-center gap-0.5 rounded-md bg-black/35 border border-white/10 px-1.5 py-0.5"
                    title={`${GEM_META[c].name}: ${p.bonuses[c]} mine bonus + ${p.tokens[c]} token(s)`}
                  >
                    <GemIcon color={c} className="w-3 h-3" />
                    <span className="font-black text-zinc-100">{p.bonuses[c]}</span>
                    <span className="text-zinc-500">/</span>
                    <span className="text-zinc-300">{p.tokens[c]}</span>
                  </span>
                ))}
                <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/15 border border-amber-300/30 px-1.5 py-0.5 text-amber-200 font-bold">
                  <GemIcon color="gold" className="w-3 h-3" />
                  {p.tokens.gold}
                </span>
                <span className="text-zinc-500 ml-auto">{p.tokenCount}/10</span>
              </div>

              {(p.reserved.length > 0 || p.nobles.length > 0) && (
                <div className="flex items-center gap-2 text-[10px] text-zinc-400 flex-wrap">
                  {p.nobles.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                      <Crown className="w-3 h-3" /> {p.nobles.length} Noble(s)
                    </span>
                  )}
                  {p.reserved.length > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <Lock className="w-3 h-3" /> {p.reserved.length} Reserved
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
