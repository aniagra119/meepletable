import React, { useState } from 'react';
import { Crown, RotateCw } from 'lucide-react';

export type GemColor = 'white' | 'blue' | 'green' | 'red' | 'black';
export type TokenColor = GemColor | 'gold';
export type CardTier = 1 | 2 | 3;

export const GEM_COLORS: readonly GemColor[] = ['white', 'blue', 'green', 'red', 'black'];
export const TOKEN_COLORS: readonly TokenColor[] = [
  'white',
  'blue',
  'green',
  'red',
  'black',
  'gold',
];

export type GemCost = Record<GemColor, number>;
export type TokenBank = Record<TokenColor, number>;

export interface SplendorCard {
  id: string;
  tier: CardTier;
  bonus: GemColor;
  points: number;
  cost: GemCost;
}

export interface SplendorNoble {
  id: string;
  name: string;
  points: number;
  req: GemCost;
}

export const GEM_META: Record<
  TokenColor,
  {
    name: string;
    short: string;
    chip: string;
    dot: string;
    text: string;
    ring: string;
    cardGrad: string;
    border: string;
  }
> = {
  white: {
    name: 'Diamond',
    short: 'Dia',
    chip: 'bg-gradient-to-br from-slate-50 via-zinc-200 to-slate-400 text-zinc-900 border-white/80',
    dot: 'bg-zinc-100 text-zinc-900 border-white/70',
    text: 'text-zinc-100',
    ring: 'ring-white/60',
    cardGrad: 'from-[#282b33] via-[#1c1f26] to-[#121419]',
    border: 'border-zinc-200/45',
  },
  blue: {
    name: 'Sapphire',
    short: 'Sap',
    chip: 'bg-gradient-to-br from-sky-300 via-blue-500 to-blue-800 text-white border-sky-300/70',
    dot: 'bg-blue-500 text-white border-sky-300/70',
    text: 'text-sky-300',
    ring: 'ring-sky-400/70',
    cardGrad: 'from-[#162742] via-[#131e33] to-[#0e1522]',
    border: 'border-sky-400/45',
  },
  green: {
    name: 'Emerald',
    short: 'Eme',
    chip: 'bg-gradient-to-br from-emerald-300 via-emerald-600 to-emerald-900 text-white border-emerald-300/70',
    dot: 'bg-emerald-500 text-white border-emerald-300/70',
    text: 'text-emerald-300',
    ring: 'ring-emerald-400/70',
    cardGrad: 'from-[#142c24] via-[#11211c] to-[#0d1714]',
    border: 'border-emerald-400/45',
  },
  red: {
    name: 'Ruby',
    short: 'Rub',
    chip: 'bg-gradient-to-br from-rose-300 via-rose-600 to-red-900 text-white border-rose-300/70',
    dot: 'bg-rose-600 text-white border-rose-300/70',
    text: 'text-rose-300',
    ring: 'ring-rose-400/70',
    cardGrad: 'from-[#34181e] via-[#241317] to-[#170e10]',
    border: 'border-rose-400/45',
  },
  black: {
    name: 'Onyx',
    short: 'Ony',
    chip: 'bg-gradient-to-br from-zinc-500 via-zinc-800 to-black text-zinc-100 border-zinc-400/60',
    dot: 'bg-zinc-800 text-zinc-100 border-zinc-400/70',
    text: 'text-zinc-300',
    ring: 'ring-zinc-300/60',
    cardGrad: 'from-[#222226] via-[#17171a] to-[#0f0f11]',
    border: 'border-zinc-500/50',
  },
  gold: {
    name: 'Gold',
    short: 'Wild',
    chip: 'bg-gradient-to-br from-amber-200 via-amber-400 to-yellow-700 text-zinc-950 border-amber-200/80',
    dot: 'bg-amber-400 text-zinc-950 border-amber-200/80',
    text: 'text-amber-300',
    ring: 'ring-amber-300/70',
    cardGrad: 'from-[#332711] via-[#221a0d] to-[#151109]',
    border: 'border-amber-300/55',
  },
};

export function GemIcon({
  color,
  className = 'w-4 h-4',
}: {
  color: TokenColor;
  className?: string;
}) {
  const fill =
    color === 'white'
      ? '#f4f4f5'
      : color === 'blue'
        ? '#3b82f6'
        : color === 'green'
          ? '#10b981'
          : color === 'red'
            ? '#e11d48'
            : color === 'black'
              ? '#3f3f46'
              : '#fbbf24';
  const stroke = color === 'black' ? '#d4d4d8' : 'rgba(255,255,255,0.65)';

  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {color === 'gold' ? (
        <circle cx="12" cy="12" r="9" fill={fill} stroke={stroke} strokeWidth="1.6" />
      ) : (
        <polygon
          points="12,2 21,9 17,21 7,21 3,9"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function SplendorGemChip({
  color,
  count,
  selectedCount = 0,
  disabled = false,
  onClick,
}: {
  color: TokenColor;
  count: number;
  selectedCount?: number;
  disabled?: boolean;
  onClick?: () => void;
}) {
  const m = GEM_META[color];
  return (
    <button
      type="button"
      disabled={disabled || !onClick}
      onClick={onClick}
      className={`relative flex flex-col items-center justify-center rounded-full border-2 shadow-lg transition w-11 h-11 sm:w-12 sm:h-12 shrink-0 ${m.chip} ${
        selectedCount > 0 ? `ring-2 ring-offset-2 ring-offset-[#101417] ${m.ring} -translate-y-0.5` : ''
      } ${disabled || !onClick ? 'opacity-45 cursor-default' : 'cursor-pointer hover:-translate-y-0.5 active:scale-95'}`}
      aria-label={`${m.name} (${count} left)`}
      title={`${m.name} — ${count} left`}
    >
      <span className="font-display font-black text-sm leading-none drop-shadow-sm">{count}</span>
      <span className="text-[8px] font-bold uppercase tracking-tight leading-none mt-0.5 opacity-90">
        {m.short}
      </span>
      {selectedCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#f2ede2] text-[#121316] border border-black/30 text-[10px] font-black flex items-center justify-center shadow">
          +{selectedCount}
        </span>
      )}
    </button>
  );
}

export function SplendorCardTile({
  card,
  canAfford,
  goldNeeded,
  bonuses,
  canAct,
  canReserve,
  compact = false,
  onBuy,
  onReserve,
}: {
  card: SplendorCard;
  canAfford: boolean;
  goldNeeded: number;
  bonuses: GemCost;
  canAct: boolean;
  canReserve: boolean;
  compact?: boolean;
  onBuy: () => void;
  onReserve?: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const m = GEM_META[card.bonus];
  const costEntries = GEM_COLORS.filter((c) => card.cost[c] > 0);
  const hCls = compact ? 'h-[116px]' : 'h-[132px] sm:h-[144px]';

  return (
    <div className={`card-3d-scene relative w-full min-w-0 select-none ${hCls}`}>
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT */}
        <div
          className={`card-3d-face rounded-xl border bg-gradient-to-b ${m.cardGrad} ${
            canAfford && canAct
              ? 'border-[#d4b982] ring-1 ring-[#d4b982]/60 shadow-lg shadow-amber-950/30'
              : m.border
          } p-1.5 sm:p-2 flex flex-col justify-between overflow-hidden shadow-md`}
        >
          {/* Header: VP + Bonus Gem + Flip */}
          <div className="flex items-start justify-between gap-1">
            <div className="flex items-center gap-1 min-w-0">
              <span
                className={`font-display font-black text-base sm:text-lg leading-none ${
                  card.points > 0 ? 'text-[#f2ede2]' : 'text-zinc-500'
                }`}
              >
                {card.points > 0 ? card.points : '·'}
              </span>
              <GemIcon color={card.bonus} className="w-4 h-4 shrink-0" />
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFlipped(true);
              }}
              aria-label={`Flip ${m.name} Tier ${card.tier} card rules`}
              title="Card rules & discount"
              className="w-5 h-5 shrink-0 rounded-full bg-black/55 hover:bg-[#f2ede2] hover:text-[#121316] text-zinc-300 border border-white/15 flex items-center justify-center transition cursor-pointer"
            >
              <RotateCw className="w-2.5 h-2.5" />
            </button>
          </div>

          {/* Cost dots */}
          <div className="flex flex-wrap gap-1 mt-auto mb-1">
            {costEntries.map((c) => {
              const raw = card.cost[c];
              const net = Math.max(0, raw - bonuses[c]);
              return (
                <span
                  key={c}
                  className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full border text-[10px] font-black leading-none ${
                    GEM_META[c].dot
                  } ${net === 0 ? 'opacity-45 line-through' : ''}`}
                  title={`${raw} ${GEM_META[c].name} (${net} after discount)`}
                >
                  {raw}
                </span>
              );
            })}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canAct || !canAfford}
              onClick={onBuy}
              className={`flex-1 min-w-0 h-6 rounded-md text-[10px] font-bold transition truncate px-1 ${
                canAct && canAfford
                  ? 'bg-[#f2ede2] hover:bg-white text-[#121316] cursor-pointer shadow-sm'
                  : 'bg-white/[0.06] text-zinc-500 cursor-default'
              }`}
            >
              {canAfford && goldNeeded > 0 ? `Buy (${goldNeeded}★)` : 'Buy'}
            </button>
            {onReserve && (
              <button
                type="button"
                disabled={!canAct || !canReserve}
                onClick={onReserve}
                title="Reserve card (+1 Gold)"
                className={`h-6 px-1.5 rounded-md text-[9px] font-bold border transition shrink-0 ${
                  canAct && canReserve
                    ? 'bg-amber-500/15 hover:bg-amber-500/30 border-amber-300/40 text-amber-200 cursor-pointer'
                    : 'bg-white/[0.03] border-white/[0.06] text-zinc-600 cursor-default'
                }`}
              >
                Rsv
              </button>
            )}
          </div>
        </div>

        {/* BACK */}
        <div
          onClick={() => setFlipped(false)}
          className="card-3d-face card-3d-back rounded-xl border border-white/[0.16] bg-[#16181d] p-2 flex flex-col overflow-hidden shadow-xl cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1 border-b border-white/[0.10] pb-1 shrink-0">
            <span className="text-[9px] font-bold uppercase tracking-wider text-[#d4b982] truncate">
              Tier {card.tier} · {m.name}
            </span>
            <RotateCw className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto card-back-scroll py-1 pr-0.5 space-y-1 text-[8.5px] leading-snug text-zinc-300">
            <div>
              <strong className="text-zinc-100">Permanent Bonus:</strong> -1 {m.name} cost on all future buys.
            </div>
            <div>
              <strong className="text-zinc-100">VP:</strong> {card.points} Prestige Points.
            </div>
            <div>
              <strong className="text-zinc-100">Reserve:</strong> Saves card to hand (+1 Gold if left, max 3).
            </div>
          </div>
          <div className="text-[7.5px] text-center uppercase tracking-widest text-zinc-500 border-t border-white/[0.08] pt-1 shrink-0">
            Tap to return
          </div>
        </div>
      </div>
    </div>
  );
}

export function NobleTile({
  noble,
  eligible = false,
  onPick,
}: {
  noble: SplendorNoble;
  eligible?: boolean;
  onPick?: () => void;
}) {
  const reqs = GEM_COLORS.filter((c) => noble.req[c] > 0);
  return (
    <button
      type="button"
      disabled={!eligible || !onPick}
      onClick={onPick}
      className={`rounded-xl border px-2 py-1.5 min-w-[78px] shrink-0 flex flex-col gap-1 text-left transition ${
        eligible
          ? 'bg-gradient-to-br from-[#362c18] to-[#1e1a12] border-amber-300 ring-1 ring-amber-300/70 cursor-pointer shadow-lg'
          : 'bg-[#17191e]/90 border-white/[0.12] cursor-default'
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-display font-black text-xs text-amber-200 leading-none">
          +{noble.points}
        </span>
        <Crown className="w-3 h-3 text-amber-300/80 shrink-0" />
      </div>
      <div className="flex items-center gap-1 flex-wrap">
        {reqs.map((c) => (
          <span
            key={c}
            className={`inline-flex items-center justify-center w-4 h-4 rounded-sm border text-[9px] font-black leading-none ${GEM_META[c].dot}`}
            title={`${noble.req[c]} ${GEM_META[c].name} cards`}
          >
            {noble.req[c]}
          </span>
        ))}
      </div>
    </button>
  );
}
