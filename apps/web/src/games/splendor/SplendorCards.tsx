import React, { useState } from 'react';
import { Check, Crown, RotateCw } from 'lucide-react';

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
    chipRim: string;
    chipDash: string;
    chipCountBg: string;
    dot: string;
    reqCard: string;
    text: string;
    ring: string;
    cardGrad: string;
    tint: string;
    accentBar: string;
    border: string;
  }
> = {
  white: {
    name: 'Diamond',
    short: 'Dia',
    chip: 'bg-gradient-to-br from-[#f8fafc] via-[#d7dee8] to-[#8a96a8] text-zinc-950 border-white/90',
    chipRim: 'from-[#ffffff] via-[#cbd5e1] to-[#64748b]',
    chipDash: 'border-white/85',
    chipCountBg: 'bg-[#f4f6f9] text-[#111318] border-zinc-400/70',
    dot: 'bg-gradient-to-br from-white via-slate-100 to-slate-300 text-zinc-950 border-white/90 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_2px_4px_rgba(0,0,0,0.65)]',
    reqCard: 'bg-gradient-to-b from-white to-slate-300 text-zinc-950 border-white/90',
    text: 'text-zinc-100',
    ring: 'ring-white/80',
    cardGrad: 'from-[#282b33] via-[#1c1f26] to-[#121419]',
    tint: 'bg-slate-200/[0.08]',
    accentBar: 'bg-gradient-to-r from-white/90 via-slate-200/70 to-transparent',
    border: 'border-slate-200/50',
  },
  blue: {
    name: 'Sapphire',
    short: 'Sap',
    chip: 'bg-gradient-to-br from-sky-300 via-blue-600 to-indigo-950 text-white border-sky-200/80',
    chipRim: 'from-[#93c5fd] via-[#2563eb] to-[#1e3a8a]',
    chipDash: 'border-sky-100/80',
    chipCountBg: 'bg-[#102b63] text-sky-50 border-sky-300/75',
    dot: 'bg-gradient-to-br from-sky-400 via-blue-600 to-blue-900 text-white border-sky-200/85 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_2px_4px_rgba(0,0,0,0.7)]',
    reqCard: 'bg-gradient-to-b from-sky-400 to-blue-800 text-white border-sky-200/85',
    text: 'text-sky-300',
    ring: 'ring-sky-300/85',
    cardGrad: 'from-[#162742] via-[#131e33] to-[#0e1522]',
    tint: 'bg-blue-500/[0.12]',
    accentBar: 'bg-gradient-to-r from-sky-400 via-blue-500/75 to-transparent',
    border: 'border-sky-400/50',
  },
  green: {
    name: 'Emerald',
    short: 'Eme',
    chip: 'bg-gradient-to-br from-emerald-300 via-emerald-600 to-emerald-950 text-white border-emerald-200/80',
    chipRim: 'from-[#6ee7b7] via-[#059669] to-[#064e3b]',
    chipDash: 'border-emerald-100/80',
    chipCountBg: 'bg-[#083f2e] text-emerald-50 border-emerald-300/75',
    dot: 'bg-gradient-to-br from-emerald-400 via-emerald-600 to-emerald-950 text-white border-emerald-200/85 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_2px_4px_rgba(0,0,0,0.7)]',
    reqCard: 'bg-gradient-to-b from-emerald-400 to-emerald-800 text-white border-emerald-200/85',
    text: 'text-emerald-300',
    ring: 'ring-emerald-300/85',
    cardGrad: 'from-[#142c24] via-[#11211c] to-[#0d1714]',
    tint: 'bg-emerald-500/[0.11]',
    accentBar: 'bg-gradient-to-r from-emerald-400 via-emerald-500/75 to-transparent',
    border: 'border-emerald-400/50',
  },
  red: {
    name: 'Ruby',
    short: 'Rub',
    chip: 'bg-gradient-to-br from-rose-300 via-rose-600 to-red-950 text-white border-rose-200/80',
    chipRim: 'from-[#fda4af] via-[#e11d48] to-[#881337]',
    chipDash: 'border-rose-100/80',
    chipCountBg: 'bg-[#5c0d23] text-rose-50 border-rose-300/75',
    dot: 'bg-gradient-to-br from-rose-400 via-rose-600 to-red-950 text-white border-rose-200/85 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_2px_4px_rgba(0,0,0,0.7)]',
    reqCard: 'bg-gradient-to-b from-rose-400 to-red-900 text-white border-rose-200/85',
    text: 'text-rose-300',
    ring: 'ring-rose-300/85',
    cardGrad: 'from-[#34181e] via-[#241317] to-[#170e10]',
    tint: 'bg-rose-500/[0.12]',
    accentBar: 'bg-gradient-to-r from-rose-400 via-rose-500/75 to-transparent',
    border: 'border-rose-400/50',
  },
  black: {
    name: 'Onyx',
    short: 'Ony',
    chip: 'bg-gradient-to-br from-zinc-400 via-zinc-700 to-zinc-950 text-zinc-100 border-zinc-300/75',
    chipRim: 'from-[#a1a1aa] via-[#3f3f46] to-[#09090b]',
    chipDash: 'border-zinc-200/70',
    chipCountBg: 'bg-[#18181b] text-zinc-100 border-zinc-400/75',
    dot: 'bg-gradient-to-br from-zinc-500 via-zinc-800 to-black text-zinc-50 border-zinc-300/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_2px_4px_rgba(0,0,0,0.75)]',
    reqCard: 'bg-gradient-to-b from-zinc-600 to-zinc-950 text-zinc-50 border-zinc-300/80',
    text: 'text-zinc-300',
    ring: 'ring-zinc-300/80',
    cardGrad: 'from-[#222226] via-[#17171a] to-[#0f0f11]',
    tint: 'bg-zinc-950/[0.28]',
    accentBar: 'bg-gradient-to-r from-zinc-300/80 via-zinc-500/70 to-transparent',
    border: 'border-zinc-400/55',
  },
  gold: {
    name: 'Gold',
    short: 'Wild',
    chip: 'bg-gradient-to-br from-amber-100 via-amber-400 to-yellow-800 text-zinc-950 border-amber-100/90',
    chipRim: 'from-[#fef08a] via-[#d97706] to-[#78350f]',
    chipDash: 'border-amber-50/85',
    chipCountBg: 'bg-[#4f2804] text-amber-100 border-amber-300/80',
    dot: 'bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 text-zinc-950 border-amber-100/90 shadow-[inset_0_1px_1px_rgba(255,255,255,0.75),0_2px_4px_rgba(0,0,0,0.7)]',
    reqCard: 'bg-gradient-to-b from-amber-300 to-amber-700 text-zinc-950 border-amber-100/90',
    text: 'text-amber-300',
    ring: 'ring-amber-300/85',
    cardGrad: 'from-[#332711] via-[#221a0d] to-[#151109]',
    tint: 'bg-amber-500/[0.12]',
    accentBar: 'bg-gradient-to-r from-amber-300 via-amber-500/75 to-transparent',
    border: 'border-amber-300/55',
  },
};

const TIER_ROMAN: Record<CardTier, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
};

function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) >>> 0;
  }
  return h;
}

function getCardArtPath(card: SplendorCard): string {
  const bonusIdx = GEM_COLORS.indexOf(card.bonus);
  const variant = ((hashId(card.id) + Math.max(0, bonusIdx)) % 3) + 1;
  return `/art/splendor/tier${card.tier}-${variant}.webp`;
}

const NOBLE_ART_MAP: Record<string, 1 | 2 | 3> = {
  'sp-n1': 3, // Anne of Brittany (queen)
  'sp-n2': 1, // Catherine de Medici (emerald noblewoman)
  'sp-n3': 2, // Charles Quint (prince)
  'sp-n4': 1, // Elizabeth of Austria (emerald noblewoman)
  'sp-n5': 2, // Francis I (prince)
  'sp-n6': 2, // Henry VIII (prince)
  'sp-n7': 3, // Isabella of Castile (queen)
  'sp-n8': 1, // Mary Stuart (emerald noblewoman)
  'sp-n9': 2, // Niccolo Machiavelli (prince)
  'sp-n10': 2, // Suleiman the Magnificent (prince)
};

function getNobleArtPath(noble: SplendorNoble): string {
  const variant = NOBLE_ART_MAP[noble.id] ?? ((hashId(noble.id) % 3) + 1);
  return `/art/splendor/noble-${variant}.webp`;
}

/**
 * Bespoke multi-faceted jewel & florin coin SVG icons using direct layered polygon fills
 * (no global <defs> gradient IDs, so icons never collide across DOM portals or flips).
 */
export function GemIcon({
  color,
  className = 'w-4 h-4',
}: {
  color: TokenColor;
  className?: string;
}) {
  if (color === 'white') {
    // Brilliant-cut diamond
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <polygon points="7,3 17,3 22,9 12,21 2,9" fill="#cbd5e1" stroke="#f8fafc" strokeWidth="1" strokeLinejoin="round" />
        <polygon points="7,3 17,3 15,9 9,9" fill="#f8fafc" />
        <polygon points="7,3 9,9 2,9" fill="#e2e8f0" />
        <polygon points="17,3 22,9 15,9" fill="#dbeafe" />
        <polygon points="2,9 9,9 12,21" fill="#94a3b8" />
        <polygon points="9,9 15,9 12,21" fill="#e2e8f0" />
        <polygon points="15,9 22,9 12,21" fill="#64748b" />
        <polygon points="8.2,4.5 11.4,4.5 10.2,7.8" fill="#ffffff" fillOpacity="0.92" />
      </svg>
    );
  }
  if (color === 'blue') {
    // Faceted royal cushion sapphire
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <polygon points="8,2.5 16,2.5 21,8 21,16 16,21.5 8,21.5 3,16 3,8" fill="#1d4ed8" stroke="#bfdbfe" strokeWidth="1" strokeLinejoin="round" />
        <polygon points="8,2.5 16,2.5 14.5,7 9.5,7" fill="#60a5fa" />
        <polygon points="8,2.5 9.5,7 7,9.5 3,8" fill="#3b82f6" />
        <polygon points="16,2.5 21,8 17,9.5 14.5,7" fill="#2563eb" />
        <polygon points="9.5,7 14.5,7 17,9.5 17,14.5 14.5,17 9.5,17 7,14.5 7,9.5" fill="#1e40af" />
        <polygon points="9.5,7 14.5,7 15.8,10.5 8.2,10.5" fill="#38bdf8" fillOpacity="0.65" />
        <polygon points="7,14.5 9.5,17 8,21.5 3,16" fill="#172554" />
        <polygon points="17,14.5 21,16 16,21.5 14.5,17" fill="#1e3a8a" />
        <polygon points="9.8,8 12.8,8 11.4,10.2 9,10.2" fill="#e0f2fe" fillOpacity="0.88" />
      </svg>
    );
  }
  if (color === 'green') {
    // Authentic rectangular step-cut emerald
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <polygon points="6.5,2 17.5,2 20,4.5 20,19.5 17.5,22 6.5,22 4,19.5 4,4.5" fill="#047857" stroke="#a7f3d0" strokeWidth="1" strokeLinejoin="round" />
        <polygon points="6.5,2 17.5,2 15.5,5.2 8.5,5.2" fill="#34d399" />
        <polygon points="4,4.5 6.5,2 8.5,5.2 7,7" fill="#6ee7b7" />
        <polygon points="17.5,2 20,4.5 17,7 15.5,5.2" fill="#10b981" />
        <polygon points="4,4.5 7,7 7,17 4,19.5" fill="#059669" />
        <polygon points="17,7 20,4.5 20,19.5 17,17" fill="#065f46" />
        <polygon points="7,17 17,17 17.5,22 6.5,22" fill="#022c22" />
        <rect x="7" y="5.5" width="10" height="11.5" rx="0.6" fill="#059669" />
        <polygon points="7.5,6 15.5,6 11,12.5 7.5,11" fill="#6ee7b7" fillOpacity="0.58" />
        <polygon points="8.2,6.5 11.8,6.5 10.2,9.2" fill="#ecfdf5" fillOpacity="0.88" />
      </svg>
    );
  }
  if (color === 'red') {
    // Faceted cushion crimson ruby
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <polygon points="12,2 20.5,8.2 17.5,21 6.5,21 3.5,8.2" fill="#be123c" stroke="#fecdd3" strokeWidth="1" strokeLinejoin="round" />
        <polygon points="12,2 20.5,8.2 16,10 12,6.8" fill="#fb7185" />
        <polygon points="12,2 12,6.8 8,10 3.5,8.2" fill="#f43f5e" />
        <polygon points="8,10 12,6.8 16,10 14.5,16.5 9.5,16.5" fill="#9f1239" />
        <polygon points="3.5,8.2 8,10 9.5,16.5 6.5,21" fill="#e11d48" />
        <polygon points="20.5,8.2 17.5,21 14.5,16.5 16,10" fill="#881337" />
        <polygon points="9.5,16.5 14.5,16.5 17.5,21 6.5,21" fill="#4c0519" />
        <polygon points="10,8.2 13,8.2 11.5,11.6" fill="#ffe4e6" fillOpacity="0.88" />
      </svg>
    );
  }
  if (color === 'black') {
    // Beveled obsidian cabochon onyx
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <polygon points="8,2 16,2 21.5,8 21.5,16 16,22 8,22 2.5,16 2.5,8" fill="#18181b" stroke="#a1a1aa" strokeWidth="1.1" strokeLinejoin="round" />
        <polygon points="8,2 16,2 14.5,6.5 9.5,6.5" fill="#52525b" />
        <polygon points="2.5,8 8,2 9.5,6.5 6.5,9.5" fill="#71717a" />
        <polygon points="16,2 21.5,8 17.5,9.5 14.5,6.5" fill="#3f3f46" />
        <polygon points="9.5,6.5 14.5,6.5 17.5,9.5 17.5,14.5 14.5,17.5 9.5,17.5 6.5,14.5 6.5,9.5" fill="#09090b" />
        <polygon points="9.2,7.2 13.8,7.2 9.2,14.2" fill="#e4e4e7" fillOpacity="0.28" />
        <polygon points="9.6,7.6 12,7.6 10.2,10.2" fill="#f4f4f5" fillOpacity="0.65" />
      </svg>
    );
  }
  // Embossed gold florin wild coin
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#d97706" stroke="#fef3c7" strokeWidth="1.2" />
      <circle cx="12" cy="12" r="7.7" fill="#fbbf24" stroke="#92400e" strokeWidth="0.9" strokeDasharray="2 1.2" />
      <path d="M12 6.2 L13.4 10.6 L17.8 12 L13.4 13.4 L12 17.8 L10.6 13.4 L6.2 12 L10.6 10.6 Z" fill="#fef9c3" stroke="#92400e" strokeWidth="0.5" />
      <circle cx="9.2" cy="7.5" r="1.1" fill="#ffffff" fillOpacity="0.65" />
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
      className={`group relative flex items-center justify-center rounded-full p-[3.5px] sm:p-[4px] bg-gradient-to-br ${m.chipRim} border border-white/40 shadow-[0_6px_14px_-3px_rgba(0,0,0,0.8),inset_0_1px_2px_rgba(255,255,255,0.45)] transition w-[46px] h-[46px] sm:w-[54px] sm:h-[54px] shrink-0 ${
        selectedCount > 0 ? `ring-2 ring-offset-2 ring-offset-[#101417] ring-[#e7c97a] -translate-y-1 shadow-[0_10px_20px_-4px_rgba(231,201,122,0.5)]` : ''
      } ${disabled || !onClick ? 'opacity-45 cursor-default' : 'cursor-pointer hover:-translate-y-0.5 active:scale-95'}`}
      aria-label={`${m.name} (${count} left)`}
      title={`${m.name} — ${count} left`}
    >
      {/* Casino poker-chip dashed inlay ring */}
      <span
        className={`w-full h-full rounded-full border-[2.5px] border-dashed ${m.chipDash} flex items-center justify-center bg-[#0f1116]/90 shadow-[inset_0_2px_6px_rgba(0,0,0,0.85)]`}
      >
        <GemIcon color={color} className="w-5 h-5 sm:w-6 sm:h-6 -mt-1.5 drop-shadow-[0_2px_4px_rgba(0,0,0,0.75)]" />
      </span>

      {/* Crisp bottom count pill */}
      <span
        className={`absolute -bottom-1 left-1/2 -translate-x-1/2 min-w-[20px] h-[17px] px-1 rounded-full border font-mono text-[10px] font-black leading-none flex items-center justify-center shadow-md ${m.chipCountBg}`}
      >
        {count}
      </span>

      {selectedCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-gradient-to-b from-[#faf2dc] to-[#dfc896] text-[#14120e] border border-amber-900/40 text-[10px] font-black flex items-center justify-center shadow-lg">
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
  const hCls = compact ? 'h-[144px] sm:h-[158px]' : 'h-[168px] sm:h-[192px]';
  const artSrc = getCardArtPath(card);

  return (
    <div className={`card-3d-scene relative w-full min-w-0 select-none ${hCls}`}>
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT */}
        <div
          className={`card-3d-face group rounded-2xl border overflow-hidden flex flex-col justify-between bg-[#14161a] transition-all duration-150 ${
            canAfford && canAct
              ? 'border-[#e7c97a] ring-1 ring-[#e7c97a]/75 shadow-[0_10px_24px_-4px_rgba(231,201,122,0.42)] hover:-translate-y-0.5'
              : `${m.border} shadow-[0_8px_18px_-6px_rgba(0,0,0,0.75)]`
          }`}
        >
          {/* Full-bleed painterly Renaissance background */}
          <img
            src={artSrc}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
          />
          {/* Atmospheric gem tint + readability vignette */}
          <div className={`pointer-events-none absolute inset-0 ${m.tint}`} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
          {/* Crisp top accent edge for instant gem-color scanning */}
          <div className={`pointer-events-none absolute top-0 inset-x-0 h-[3px] z-20 ${m.accentBar}`} />

          {/* Signature translucent parchment header band */}
          <div className="relative z-10 flex items-center justify-between gap-1 px-2 py-1 bg-gradient-to-b from-[#fbf6eb]/92 via-[#f2e8d4]/86 to-[#e6d7ba]/80 backdrop-blur-[2px] border-b border-black/25 shadow-sm">
            <div className="flex items-center gap-1 min-w-0">
              {card.points > 0 ? (
                <span className="font-display font-black text-lg sm:text-2xl leading-none text-[#171512] drop-shadow-[0_1px_0_rgba(255,255,255,0.7)]">
                  {card.points}
                </span>
              ) : (
                <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded bg-black/10 border border-black/15 font-display text-[9px] font-bold tracking-widest text-[#3b3326] leading-none">
                  {TIER_ROMAN[card.tier]}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#15171c]/90 border border-white/25 shadow-[inset_0_1px_3px_rgba(0,0,0,0.8),0_1px_3px_rgba(0,0,0,0.35)] flex items-center justify-center"
                title={`Permanent ${m.name} mine bonus`}
              >
                <GemIcon color={card.bonus} className="w-[17px] h-[17px] sm:w-[20px] sm:h-[20px]" />
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFlipped(true);
                }}
                aria-label={`Flip ${m.name} Tier ${card.tier} card rules`}
                title="Card rules & cost breakdown"
                className="w-5 h-5 shrink-0 rounded-full bg-[#1a1815]/75 hover:bg-[#1a1815] text-[#f5efe0] border border-black/25 flex items-center justify-center transition cursor-pointer"
              >
                <RotateCw className="w-2.5 h-2.5" />
              </button>
            </div>
          </div>

          {/* Middle spacer + bottom-left authentic stacked cost tokens */}
          <div className="relative z-10 flex-1 min-h-0 flex items-end justify-start px-1.5 pb-1.5">
            <div
              className={
                costEntries.length >= 4
                  ? 'grid grid-cols-2 gap-1'
                  : 'flex flex-col gap-1'
              }
            >
              {costEntries.map((c) => {
                const raw = card.cost[c];
                const net = Math.max(0, raw - bonuses[c]);
                const covered = net === 0;
                return (
                  <span
                    key={c}
                    className={`relative inline-flex items-center justify-center w-[22px] h-[22px] sm:w-[25px] sm:h-[25px] rounded-full border-[1.5px] font-mono text-[11px] sm:text-xs font-black leading-none ${
                      GEM_META[c].dot
                    } ${covered ? 'opacity-65 ring-1 ring-emerald-300/90' : ''}`}
                    title={`${raw} ${GEM_META[c].name} (${net} left after ${bonuses[c]} mine bonus)`}
                  >
                    <span>{raw}</span>
                    {covered && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 text-zinc-950 flex items-center justify-center border border-black/40">
                        <Check className="w-1.5 h-1.5 stroke-[3.5]" />
                      </span>
                    )}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Frosted bottom action bar */}
          <div className="relative z-10 flex items-center gap-1 bg-[#0d1013]/82 backdrop-blur-sm border-t border-white/15 px-1.5 py-1">
            <button
              type="button"
              disabled={!canAct || !canAfford}
              onClick={onBuy}
              className={`flex-1 min-w-0 h-6 rounded-lg text-[10px] font-bold transition truncate px-1.5 ${
                canAct && canAfford
                  ? 'bg-gradient-to-b from-[#f8f1e0] to-[#dfd0ae] hover:from-white hover:to-[#ebdec0] text-[#14120e] cursor-pointer shadow-sm'
                  : 'bg-white/[0.08] text-zinc-400 cursor-default'
              }`}
            >
              {canAfford && goldNeeded > 0 ? `Buy (+${goldNeeded}★)` : 'Buy'}
            </button>
            {onReserve && (
              <button
                type="button"
                disabled={!canAct || !canReserve}
                onClick={onReserve}
                title="Reserve card (+1 Gold)"
                className={`h-6 px-2 rounded-lg text-[9.5px] font-bold border transition shrink-0 ${
                  canAct && canReserve
                    ? 'bg-amber-500/20 hover:bg-amber-500/35 border-amber-300/45 text-amber-100 cursor-pointer'
                    : 'bg-white/[0.04] border-white/[0.08] text-zinc-500 cursor-default'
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
          className="card-3d-face card-3d-back rounded-2xl border border-[#d4b982]/45 bg-[#14161b] p-2.5 flex flex-col overflow-hidden shadow-xl cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1 border-b border-white/[0.12] pb-1 shrink-0">
            <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider text-[#e6c982] truncate">
              <GemIcon color={card.bonus} className="w-3.5 h-3.5 shrink-0" />
              T{card.tier} · {m.name}
            </span>
            <RotateCw className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto card-back-scroll py-1.5 pr-0.5 space-y-1.5 text-[9px] leading-snug text-zinc-300">
            <div className="flex items-center justify-between text-[9.5px]">
              <span className="text-zinc-400">Prestige</span>
              <span className="font-bold text-[#f5efe0]">{card.points} VP</span>
            </div>
            <div className="flex items-center justify-between text-[9.5px]">
              <span className="text-zinc-400">Discount</span>
              <span className={`font-bold ${m.text}`}>-1 {m.name}</span>
            </div>

            <div className="border-t border-white/[0.08] pt-1 space-y-1">
              <div className="text-[8px] font-bold uppercase tracking-wider text-zinc-500">
                Cost Breakdown
              </div>
              {costEntries.map((c) => {
                const raw = card.cost[c];
                const disc = bonuses[c];
                const net = Math.max(0, raw - disc);
                return (
                  <div key={c} className="flex items-center justify-between gap-1 text-[8.5px]">
                    <span className="inline-flex items-center gap-1 text-zinc-200">
                      <GemIcon color={c} className="w-2.5 h-2.5 shrink-0" />
                      {GEM_META[c].short}
                    </span>
                    <span className="font-mono text-zinc-300">
                      {raw}
                      {disc > 0 ? <span className="text-emerald-300"> −{Math.min(raw, disc)}</span> : ''}
                      {' = '}
                      <strong className={net === 0 ? 'text-emerald-300' : 'text-zinc-100'}>{net}</strong>
                    </span>
                  </div>
                );
              })}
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
  const portraitSrc = getNobleArtPath(noble);
  const shortName = noble.name.split(' ')[0] ?? noble.name;

  return (
    <button
      type="button"
      disabled={!eligible || !onPick}
      onClick={onPick}
      title={`${noble.name} (+${noble.points} VP)`}
      className={`group relative w-[92px] h-[92px] sm:w-[104px] sm:h-[104px] rounded-xl overflow-hidden shrink-0 border text-left transition-all duration-150 ${
        eligible
          ? 'border-[#f3d47c] ring-2 ring-[#f3d47c]/80 shadow-[0_8px_20px_-4px_rgba(243,212,124,0.5)] cursor-pointer hover:-translate-y-0.5'
          : 'border-[#d4b982]/40 shadow-[0_6px_14px_-4px_rgba(0,0,0,0.8)] cursor-default'
      }`}
    >
      {/* Full-bleed Renaissance portrait */}
      <img
        src={portraitSrc}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/10" />

      {/* Authentic frosted parchment left sidebar */}
      <div className="relative z-10 h-full w-[30px] sm:w-[34px] bg-gradient-to-b from-[#fbf6ea]/92 via-[#f0e5ce]/86 to-[#e1d1b1]/84 backdrop-blur-[2px] border-r border-black/25 flex flex-col items-center justify-between py-1.5 px-1">
        <div className="flex flex-col items-center leading-none">
          <span className="font-display font-black text-base sm:text-lg text-[#171512] leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]">
            {noble.points}
          </span>
          <Crown className="w-2.5 h-2.5 text-amber-700 mt-0.5" />
        </div>

        <div className="flex flex-col items-center gap-0.5">
          {reqs.map((c) => (
            <span
              key={c}
              className={`inline-flex items-center justify-center w-[17px] h-[18px] sm:w-[19px] sm:h-[20px] rounded-[3px] border font-mono text-[9.5px] font-black leading-none shadow-sm ${GEM_META[c].reqCard}`}
              title={`${noble.req[c]} ${GEM_META[c].name} card bonus`}
            >
              {noble.req[c]}
            </span>
          ))}
        </div>
      </div>

      {/* Subtle gilded bottom nameplate */}
      <div className="absolute bottom-0 right-0 left-[30px] sm:left-[34px] z-10 px-1.5 py-0.5 bg-gradient-to-r from-black/80 to-black/45 border-t border-white/10">
        <span className="block truncate font-display text-[8.5px] font-bold tracking-wide text-[#f2e4bd] leading-tight">
          {shortName}
        </span>
      </div>
    </button>
  );
}
