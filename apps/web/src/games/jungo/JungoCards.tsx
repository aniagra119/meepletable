import React, { useState } from 'react';
import { Layers, RotateCw, Sparkles } from 'lucide-react';

export interface JungoCard {
  id: string;
  values: readonly number[];
}

export interface TableCombo {
  cards: JungoCard[];
  declaredValue: number;
  ownerId: string;
}

export interface JungoEvent {
  kind: 'play' | 'jungo' | 'clear' | 'draw' | 'take_beaten' | 'round_win';
  text: string;
}

export interface JungoPlayerView {
  id: string;
  name: string;
  avatar: string;
  color: string;
  handCount: number;
  hand: JungoCard[] | null;
  roundWins: number;
}

export interface JungoView {
  players: JungoPlayerView[];
  turnIndex: number;
  currentPlayerId: string;
  roundNumber: number;
  phase: 'TURN' | 'RESOLVE_BEATEN' | 'RESOLVE_DRAWN' | 'ROUND_END' | 'GAME_OVER';
  deckCount: number;
  discardCount: number;
  table: TableCombo | null;
  pendingBeaten: JungoCard[] | null;
  drawnCard: JungoCard | null;
  roundWinnerId: string | null;
  targetWins: number;
  lastEvent: JungoEvent | null;
}

export const VALUE_TIER_META: Record<
  number,
  {
    creature: string;
    art: string;
    border: string;
    pillBg: string;
    tint: string;
  }
> = {
  1: {
    creature: 'Dart Frog',
    art: '/art/jungo/animal-1.webp',
    border: 'border-white/[0.16]',
    pillBg: 'bg-[#6da4bd] text-[#0e1417]',
    tint: 'from-black/35 via-black/10 to-black/70',
  },
  2: {
    creature: 'Toucan',
    art: '/art/jungo/animal-2.webp',
    border: 'border-white/[0.16]',
    pillBg: 'bg-[#739db0] text-[#0e1417]',
    tint: 'from-black/35 via-black/10 to-black/70',
  },
  3: {
    creature: 'Chameleon',
    art: '/art/jungo/animal-3.webp',
    border: 'border-white/[0.16]',
    pillBg: 'bg-[#6fa88b] text-[#0f1713]',
    tint: 'from-black/35 via-black/10 to-black/70',
  },
  4: {
    creature: 'Emerald Macaw',
    art: '/art/jungo/animal-4.webp',
    border: 'border-white/[0.16]',
    pillBg: 'bg-[#94b078] text-[#12160f]',
    tint: 'from-black/35 via-black/10 to-black/70',
  },
  5: {
    creature: 'Scarlet Ibis',
    art: '/art/jungo/animal-5.webp',
    border: 'border-white/[0.16]',
    pillBg: 'bg-[#cfa25e] text-[#17130d]',
    tint: 'from-black/35 via-black/10 to-black/70',
  },
  6: {
    creature: 'Bengal Tiger',
    art: '/art/jungo/animal-6.webp',
    border: 'border-white/[0.16]',
    pillBg: 'bg-[#c98d66] text-[#18120e]',
    tint: 'from-black/35 via-black/10 to-black/70',
  },
  7: {
    creature: 'Crowned Jaguar',
    art: '/art/jungo/animal-7.webp',
    border: 'border-white/[0.16]',
    pillBg: 'bg-[#9a84bd] text-[#14111a]',
    tint: 'from-black/35 via-black/10 to-black/70',
  },
  8: {
    creature: 'Black Panther',
    art: '/art/jungo/animal-8.webp',
    border: 'border-white/[0.18]',
    pillBg: 'bg-[#c97b84] text-[#171112]',
    tint: 'from-black/35 via-black/10 to-black/75',
  },
};

export function JungoCardTile({
  card,
  selected = false,
  highlighted = false,
  hintsEnabled = true,
  size = 'hand',
  badge,
  onClick,
}: {
  card: JungoCard;
  selected?: boolean;
  highlighted?: boolean;
  hintsEnabled?: boolean;
  size?: 'hand' | 'arena' | 'compact';
  badge?: string;
  onClick?: () => void;
}) {
  const [flipped, setFlipped] = useState(false);

  const isDual = card.values.length === 2;
  const primaryVal = card.values[card.values.length - 1] ?? 1;
  const tier = VALUE_TIER_META[primaryVal] ?? VALUE_TIER_META[1]!;

  const dims =
    size === 'arena'
      ? 'w-[84px] sm:w-[96px] h-[120px] sm:h-[138px]'
      : size === 'compact'
        ? 'w-[72px] h-[102px]'
        : 'w-[78px] sm:w-[92px] h-[116px] sm:h-[134px]';

  const borderClass = selected
    ? 'border-[#f2ede2] ring-1 ring-[#d4b982]/80 -translate-y-2 scale-[1.03] shadow-xl'
    : highlighted
      ? 'border-[#d4b982]/75 ring-1 ring-[#d4b982]/45'
      : isDual
        ? 'border-[#d4b982]/60 hover:-translate-y-1 hover:border-[#f2ede2]/80'
        : `${tier.border} ${onClick ? 'hover:-translate-y-1 hover:border-white/50' : ''}`;

  return (
    <div className={`card-3d-scene relative shrink-0 select-none ${dims}`}>
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT FACE */}
        <div
          className={`card-3d-face rounded-xl overflow-hidden border bg-[#14161a] ${borderClass} transition-all duration-150 shadow-lg`}
        >
          <button
            type="button"
            disabled={!onClick}
            onClick={onClick}
            className={`w-full h-full flex flex-col justify-between p-1.5 relative text-left ${
              onClick ? 'cursor-pointer' : 'cursor-default'
            }`}
          >
            <img
              src={tier.art}
              alt={isDual ? `${card.values[0]}/${card.values[1]} Dual` : tier.creature}
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none opacity-92"
             loading="lazy" decoding="async"/>
            <div
              className={`absolute inset-0 bg-gradient-to-b ${
                isDual
                  ? 'from-black/45 via-black/15 to-black/78'
                  : tier.tint
              } pointer-events-none`}
            />

            {/* Top Value Badge */}
            <div className="relative z-10 flex items-center justify-between pr-5">
              <span
                className={`px-1.5 py-0.5 rounded-md font-display font-bold text-xs sm:text-sm leading-none shadow ${
                  isDual
                    ? 'bg-[#f2ede2] text-[#121316]'
                    : tier.pillBg
                }`}
              >
                {isDual ? `${card.values[0]}/${card.values[1]}` : card.values[0]}
              </span>
            </div>

            {badge && (
              <span className="relative z-10 self-start mt-0.5 px-1.5 py-0.5 rounded-full bg-[#f2ede2] text-[#121316] text-[8px] font-bold uppercase tracking-wider shadow">
                {badge}
              </span>
            )}

            {/* Center Emblem Number */}
            <div className="relative z-10 flex-1 flex items-center justify-center">
              <span
                className={`font-display font-bold tracking-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] ${
                  isDual
                    ? 'text-xl sm:text-2xl text-[#f2ede2]'
                    : 'text-3xl sm:text-4xl text-white'
                }`}
              >
                {isDual ? `${card.values[0]}/${card.values[1]}` : card.values[0]}
              </span>
            </div>

            {/* Bottom Creature Label */}
            <div className="relative z-10 rounded-md bg-black/72 backdrop-blur-sm border border-white/[0.10] px-1.5 py-0.5 flex items-center justify-between gap-1">
              <span className="text-[9px] sm:text-[10px] font-semibold text-zinc-100 truncate">
                {isDual ? 'Dual Flex' : tier.creature}
              </span>
              {isDual && <Sparkles className="w-2.5 h-2.5 text-[#d4b982] shrink-0" />}
            </div>
          </button>

          {hintsEnabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFlipped(true);
              }}
              aria-label={`Flip card ${isDual ? `${card.values[0]}/${card.values[1]}` : card.values[0]} guide`}
              title="Flip for combo & hand-order guide"
              className="absolute top-1.5 right-1.5 z-20 w-5 h-5 rounded-full bg-black/70 hover:bg-[#f2ede2] hover:text-[#121316] text-zinc-200 border border-white/20 flex items-center justify-center transition cursor-pointer"
            >
              <RotateCw className="w-2.5 h-2.5" />
            </button>
          )}
        </div>

        {/* BACK FACE */}
        <div
          onClick={() => setFlipped(false)}
          className="card-3d-face card-3d-back rounded-xl border border-white/[0.16] bg-[#16181d] p-1.5 flex flex-col justify-between overflow-hidden shadow-xl cursor-pointer"
        >
          <div className="min-h-0">
            <div className="flex items-center justify-between gap-1 border-b border-white/[0.10] pb-0.5">
              <span className="text-[9px] font-bold uppercase text-[#d4b982] truncate">
                {isDual ? `Dual ${card.values[0]}/${card.values[1]}` : `${tier.creature} ${primaryVal}`}
              </span>
              <RotateCw className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
            </div>
            <ul className="mt-1 space-y-1 text-[8.5px] leading-tight text-zinc-300">
              <li>
                • {isDual
                  ? `Play as ${card.values[0]} or ${card.values[1]} in combos.`
                  : `Pair adjacent ${primaryVal}s to beat sets.`}
              </li>
              <li>• Tuck drawn/beaten cards to bridge.</li>
            </ul>
          </div>
          <div className="text-[8px] text-center uppercase tracking-wider text-zinc-500 border-t border-white/[0.08] pt-0.5 shrink-0">
            Tap to return
          </div>
        </div>
      </div>
    </div>
  );
}

export function JungoDeckStack({
  deckCount,
  discardCount,
  canDraw,
  onDraw,
  onPass,
}: {
  deckCount: number;
  discardCount: number;
  canDraw: boolean;
  onDraw: () => void;
  onPass: () => void;
}) {
  const totalDrawPool = deckCount + discardCount;

  if (totalDrawPool === 0) {
    return (
      <button
        type="button"
        disabled={!canDraw}
        onClick={onPass}
        className={`w-[86px] h-[120px] rounded-xl border border-dashed flex flex-col items-center justify-center gap-1 text-xs font-semibold transition ${
          canDraw
            ? 'border-[#d4b982]/60 bg-white/[0.06] text-zinc-100 hover:bg-white/[0.12] cursor-pointer'
            : 'border-white/[0.12] bg-black/30 text-zinc-500 cursor-default'
        }`}
      >
        <Layers className="w-5 h-5" />
        <span>Pass</span>
        <span className="text-[9px] opacity-75">(Empty Deck)</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={!canDraw}
      onClick={onDraw}
      title={canDraw ? 'Draw 1 card (Keep, Discard, or JUNGO!)' : 'Play on clear table or wait for your turn'}
      className={`group relative w-[86px] h-[120px] rounded-xl overflow-hidden border shadow-xl transition ${
        canDraw
          ? 'border-[#d4b982]/70 hover:-translate-y-1 cursor-pointer'
          : 'border-white/[0.14] opacity-75 cursor-default'
      }`}
    >
      <img
        src="/art/jungo/card-back.webp"
        alt="Jungo Draw Pile"
        className="absolute inset-0 w-full h-full object-cover"
       loading="lazy" decoding="async"/>
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/65" />
      <div className="relative z-10 h-full flex flex-col items-center justify-between p-2 text-center">
        <span className="px-1.5 py-0.5 rounded-full bg-black/75 border border-white/[0.16] text-[9px] font-semibold text-zinc-200 tabular-nums">
          {deckCount} left
        </span>
        <span className="px-2 py-1 rounded-lg bg-[#f2ede2] text-[#121316] font-bold text-[11px] shadow group-hover:bg-white transition">
          {canDraw ? 'Draw 1' : 'Deck'}
        </span>
        <span className="text-[9px] font-medium text-zinc-400">
          {discardCount} discard
        </span>
      </div>
    </button>
  );
}
