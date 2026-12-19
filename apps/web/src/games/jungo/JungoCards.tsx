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
    border: 'border-cyan-300/65',
    pillBg: 'bg-cyan-400 text-slate-950',
    tint: 'from-cyan-950/75 via-teal-900/20 to-black/85',
  },
  2: {
    creature: 'Toucan',
    art: '/art/jungo/animal-2.webp',
    border: 'border-sky-300/65',
    pillBg: 'bg-sky-400 text-slate-950',
    tint: 'from-sky-950/75 via-cyan-900/20 to-black/85',
  },
  3: {
    creature: 'Chameleon',
    art: '/art/jungo/animal-3.webp',
    border: 'border-emerald-300/70',
    pillBg: 'bg-emerald-400 text-slate-950',
    tint: 'from-emerald-950/75 via-green-900/20 to-black/85',
  },
  4: {
    creature: 'Emerald Macaw',
    art: '/art/jungo/animal-4.webp',
    border: 'border-lime-300/70',
    pillBg: 'bg-lime-300 text-slate-950',
    tint: 'from-lime-950/75 via-emerald-900/20 to-black/85',
  },
  5: {
    creature: 'Scarlet Ibis',
    art: '/art/jungo/animal-5.webp',
    border: 'border-amber-300/75',
    pillBg: 'bg-amber-400 text-slate-950',
    tint: 'from-amber-950/75 via-orange-900/25 to-black/85',
  },
  6: {
    creature: 'Bengal Tiger',
    art: '/art/jungo/animal-6.webp',
    border: 'border-orange-300/75',
    pillBg: 'bg-orange-400 text-slate-950',
    tint: 'from-orange-950/75 via-rose-900/25 to-black/85',
  },
  7: {
    creature: 'Crowned Jaguar',
    art: '/art/jungo/animal-7.webp',
    border: 'border-purple-300/80',
    pillBg: 'bg-purple-400 text-slate-950',
    tint: 'from-purple-950/80 via-fuchsia-950/25 to-black/90',
  },
  8: {
    creature: 'Black Panther',
    art: '/art/jungo/animal-8.webp',
    border: 'border-rose-300/85',
    pillBg: 'bg-rose-400 text-slate-950',
    tint: 'from-rose-950/80 via-violet-950/25 to-black/90',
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
    ? 'border-white ring-2 ring-emerald-300 -translate-y-2 scale-[1.04] shadow-[0_14px_28px_rgba(16,185,129,0.4)]'
    : highlighted
      ? 'border-emerald-300 ring-2 ring-emerald-400/75 shadow-[0_0_18px_rgba(52,211,153,0.35)]'
      : isDual
        ? 'border-amber-300/85 hover:-translate-y-1 hover:border-amber-200'
        : `${tier.border} ${onClick ? 'hover:-translate-y-1 hover:border-white/80' : ''}`;

  return (
    <div className={`card-3d-scene relative shrink-0 select-none ${dims}`}>
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT FACE */}
        <div
          className={`card-3d-face rounded-xl overflow-hidden border-2 bg-[#0c1a14] ${borderClass} transition-all duration-150 shadow-xl`}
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
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none opacity-85"
             loading="lazy" decoding="async"/>
            <div
              className={`absolute inset-0 bg-gradient-to-b ${
                isDual
                  ? 'from-amber-950/75 via-black/25 to-violet-950/90'
                  : tier.tint
              } pointer-events-none`}
            />

            {/* Top Value Badge */}
            <div className="relative z-10 flex items-center justify-between pr-5">
              <span
                className={`px-1.5 py-0.5 rounded-md font-display font-black text-xs sm:text-sm leading-none shadow ${
                  isDual
                    ? 'bg-gradient-to-r from-amber-300 to-rose-300 text-slate-950'
                    : tier.pillBg
                }`}
              >
                {isDual ? `${card.values[0]}/${card.values[1]}` : card.values[0]}
              </span>
            </div>

            {badge && (
              <span className="relative z-10 self-start mt-0.5 px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[8px] font-black uppercase tracking-wider shadow">
                {badge}
              </span>
            )}

            {/* Center Emblem Number */}
            <div className="relative z-10 flex-1 flex items-center justify-center">
              <span
                className={`font-display font-black tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] ${
                  isDual
                    ? 'text-xl sm:text-2xl text-amber-200'
                    : 'text-3xl sm:text-4xl text-white'
                }`}
              >
                {isDual ? `${card.values[0]}/${card.values[1]}` : card.values[0]}
              </span>
            </div>

            {/* Bottom Creature Label */}
            <div className="relative z-10 rounded-md bg-black/65 backdrop-blur-sm border border-white/10 px-1.5 py-0.5 flex items-center justify-between gap-1">
              <span className="text-[9px] sm:text-[10px] font-bold text-emerald-50 truncate">
                {isDual ? 'Dual Flex' : tier.creature}
              </span>
              {isDual && <Sparkles className="w-2.5 h-2.5 text-amber-300 shrink-0" />}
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
              className="absolute top-1.5 right-1.5 z-20 w-5 h-5 rounded-full bg-black/70 hover:bg-emerald-400 hover:text-slate-950 text-emerald-100 border border-white/20 flex items-center justify-center transition"
            >
              <RotateCw className="w-2.5 h-2.5" />
            </button>
          )}
        </div>

        {/* BACK FACE */}
        <div
          onClick={() => setFlipped(false)}
          className="card-3d-face card-3d-back rounded-xl border-2 border-emerald-400/75 bg-gradient-to-b from-[#0f291e] via-[#091a13] to-[#050e0a] p-1.5 flex flex-col justify-between overflow-hidden shadow-xl cursor-pointer"
        >
          <div className="min-h-0">
            <div className="flex items-center justify-between gap-1 border-b border-emerald-300/20 pb-0.5">
              <span className="text-[9px] font-black uppercase text-emerald-300 truncate">
                {isDual ? `Dual ${card.values[0]}/${card.values[1]}` : `${tier.creature} ${primaryVal}`}
              </span>
              <RotateCw className="w-2.5 h-2.5 text-emerald-300/80 shrink-0" />
            </div>
            <ul className="mt-1 space-y-1 text-[8.5px] leading-tight text-emerald-100/90">
              <li>
                • {isDual
                  ? `Play as ${card.values[0]} or ${card.values[1]} in combos.`
                  : `Pair adjacent ${primaryVal}s to beat sets.`}
              </li>
              <li>• Tuck drawn/beaten cards to bridge.</li>
            </ul>
          </div>
          <div className="text-[8px] text-center uppercase tracking-wider text-emerald-300/70 border-t border-white/10 pt-0.5 shrink-0">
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
        className={`w-[86px] h-[120px] rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1 text-xs font-bold transition ${
          canDraw
            ? 'border-amber-300/70 bg-amber-950/40 text-amber-100 hover:bg-amber-900/50 cursor-pointer'
            : 'border-white/15 bg-black/30 text-emerald-100/50 cursor-default'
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
      className={`group relative w-[86px] h-[120px] rounded-xl overflow-hidden border-2 shadow-2xl transition ${
        canDraw
          ? 'border-amber-300/80 hover:-translate-y-1 hover:shadow-emerald-400/30 cursor-pointer'
          : 'border-white/20 opacity-75 cursor-default'
      }`}
    >
      <img
        src="/art/jungo/card-back.webp"
        alt="Jungo Draw Pile"
        className="absolute inset-0 w-full h-full object-cover"
       loading="lazy" decoding="async"/>
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/65" />
      <div className="relative z-10 h-full flex flex-col items-center justify-between p-2 text-center">
        <span className="px-1.5 py-0.5 rounded-full bg-black/75 border border-amber-300/40 text-[9px] font-black text-amber-200 tabular-nums">
          {deckCount} left
        </span>
        <span className="px-2 py-1 rounded-lg bg-emerald-500/95 text-slate-950 font-black text-[11px] shadow group-hover:bg-amber-400 transition">
          {canDraw ? 'Draw 1' : 'Deck'}
        </span>
        <span className="text-[9px] font-semibold text-emerald-100/80">
          {discardCount} discard
        </span>
      </div>
    </button>
  );
}
