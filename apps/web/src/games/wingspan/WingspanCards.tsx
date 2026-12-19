import React, { useState } from 'react';
import {
  EGG_COST_BY_COL,
  FOOD_TYPES,
  type BirdCard,
  type DieFace,
  type FoodCostSlot,
  type FoodSupply,
  type FoodType,
  type Habitat,
  type NestType,
  type PlacedBird,
  type PowerColor,
} from './wingspanHelpers';

export const FOOD_LABEL: Record<FoodType, string> = {
  invertebrate: 'Invertebrate',
  seed: 'Seed',
  fish: 'Fish',
  fruit: 'Fruit',
  rodent: 'Rodent',
};

const FOOD_COLOR: Record<FoodType, string> = {
  invertebrate: 'bg-[#e6f0ea] text-[#1f3b2c] border-[#8eb39e]',
  seed: 'bg-[#f4eee0] text-[#4a3a18] border-[#c8b384]',
  fish: 'bg-[#e4edf1] text-[#1b3a47] border-[#8cb0bf]',
  fruit: 'bg-[#f2e7e8] text-[#4e2127] border-[#c49298]',
  rodent: 'bg-stone-200 text-stone-800 border-stone-400/60',
};

const POWER_STYLES: Record<PowerColor, { bar: string; label: string; border: string; darkBar: boolean }> = {
  brown: {
    bar: 'bg-[#5c432d] text-[#fbf8f1] border-t border-[#473322]',
    label: 'When Activated',
    border: 'border-[#b9a58c]',
    darkBar: true,
  },
  white: {
    bar: 'bg-[#e8e1d3] text-[#2c251d] border-t border-[#cfc4b0]',
    label: 'When Played',
    border: 'border-[#cfc4b0]',
    darkBar: false,
  },
  pink: {
    bar: 'bg-[#7d495b] text-[#fbf8f1] border-t border-[#613847]',
    label: 'Once Between Turns',
    border: 'border-[#b68f9c]',
    darkBar: true,
  },
};

export function getBirdArtUrl(card: BirdCard): string {
  if (/^ws-bird-\d+$/.test(card.id)) {
    return `/art/wingspan/birds/${card.id}.webp`;
  }
  const n = card.name.toLowerCase();
  if (
    n.includes('woodpecker') ||
    n.includes('flicker') ||
    n.includes('sapsucker') ||
    n.includes('jay') ||
    n.includes('chickadee') ||
    n.includes('titmouse')
  ) {
    return '/art/wingspan/bird-woodpecker.webp';
  }
  if (n.includes('owl')) {
    return '/art/wingspan/bird-owl.webp';
  }
  if (n.includes('hawk') || n.includes('falcon') || n.includes('kestrel') || n.includes('eagle') || n.includes('osprey')) {
    return '/art/wingspan/bird-hawk.webp';
  }
  if (n.includes('hummingbird') || n.includes('swift') || n.includes('martin') || n.includes('swallow') || n.includes('gnatcatcher')) {
    return '/art/wingspan/bird-hummingbird.webp';
  }
  if (n.includes('heron') || n.includes('egret') || n.includes('crane') || n.includes('spoonbill') || n.includes('avocet') || n.includes('stilt')) {
    return '/art/wingspan/bird-heron.webp';
  }
  if (n.includes('duck') || n.includes('mallard') || n.includes('grebe') || n.includes('canvasback') || n.includes('loon') || n.includes('kingfisher')) {
    return '/art/wingspan/bird-duck.webp';
  }
  if (n.includes('pelican') || n.includes('goose') || n.includes('swan') || n.includes('gull') || n.includes('puffin') || n.includes('anhinga')) {
    return '/art/wingspan/bird-pelican.webp';
  }
  if (
    n.includes('meadowlark') ||
    n.includes('sparrow') ||
    n.includes('bobolink') ||
    n.includes('killdeer') ||
    n.includes('dove') ||
    n.includes('quail') ||
    n.includes('bobwhite') ||
    n.includes('lark') ||
    n.includes('roadrunner') ||
    n.includes('turkey') ||
    n.includes('prairie-chicken') ||
    n.includes('shrike')
  ) {
    return '/art/wingspan/bird-meadow.webp';
  }
  return '/art/wingspan/bird-songbird.webp';
}

export function autoBuildFoodPayment(
  supply: FoodSupply,
  costSlots: readonly FoodCostSlot[],
): { spent: FoodType[]; usedWildSub: boolean } | null {
  const temp = { ...supply };
  const spent: FoodType[] = [];
  let unmatchedSpecific = 0;
  let wildSlots = 0;

  for (const slot of costSlots) {
    if (slot === 'wild') {
      wildSlots += 1;
    } else if (temp[slot] > 0) {
      temp[slot] -= 1;
      spent.push(slot);
    } else {
      unmatchedSpecific += 1;
    }
  }

  let usedWildSub = false;
  for (let i = 0; i < wildSlots; i++) {
    const avail = FOOD_TYPES.find((f) => temp[f] > 0);
    if (!avail) return null;
    temp[avail] -= 1;
    spent.push(avail);
  }
  for (let i = 0; i < unmatchedSpecific; i++) {
    usedWildSub = true;
    for (let k = 0; k < 2; k++) {
      const avail = FOOD_TYPES.find((f) => temp[f] > 0);
      if (!avail) return null;
      temp[avail] -= 1;
      spent.push(avail);
    }
  }

  return { spent, usedWildSub };
}

export function describeFoodStatus(
  supply: FoodSupply,
  costSlots: readonly FoodCostSlot[],
): { affordable: boolean; label: string } {
  if (costSlots.length === 0) return { affordable: true, label: 'Free to play (0 food)' };
  const plan = autoBuildFoodPayment(supply, costSlots);
  if (plan) {
    return {
      affordable: true,
      label: plan.usedWildSub ? 'Affordable (uses 2-for-1 food swap)' : 'Affordable now',
    };
  }
  const missing: string[] = [];
  const temp = { ...supply };
  let wildNeed = 0;
  for (const slot of costSlots) {
    if (slot === 'wild') {
      wildNeed++;
    } else if (temp[slot] > 0) {
      temp[slot]--;
    } else {
      missing.push(FOOD_LABEL[slot]);
    }
  }
  const leftover = FOOD_TYPES.reduce((s, f) => s + temp[f], 0);
  if (wildNeed > leftover) missing.push(`${wildNeed - leftover} Any`);
  return {
    affordable: false,
    label: missing.length > 0 ? `Needs: ${missing.join(', ')}` : 'Not enough food tokens',
  };
}

export function WingspanFoodIcon({
  food,
  size = 15,
}: {
  food: DieFace | FoodCostSlot;
  size?: number;
}) {
  if (food === 'wild') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-label="Wild food">
        <circle cx="12" cy="12" r="10" fill="#fef3c7" stroke="#d97706" strokeWidth="2" />
        <path d="M12 4.5 L14.1 9.4 L19.4 9.8 L15.3 13.3 L16.6 18.6 L12 15.7 L7.4 18.6 L8.7 13.3 L4.6 9.8 L9.9 9.4 Z" fill="#d97706" />
      </svg>
    );
  }
  if (food === 'invertebrate_or_seed') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-label="Invertebrate or Seed">
        <circle cx="12" cy="12" r="10.5" fill="#fdf8ec" stroke="#78716c" strokeWidth="1.6" />
        <path d="M4.5 19 L19.5 5" stroke="#a8a29e" strokeWidth="1.4" />
        <path d="M6.5 12 C6.5 8.5 10.5 8 11 11" fill="none" stroke="#15803d" strokeWidth="2.3" strokeLinecap="round" />
        <ellipse cx="16.2" cy="15.4" rx="2.6" ry="3.8" transform="rotate(-25 16.2 15.4)" fill="#d97706" />
      </svg>
    );
  }
  if (food === 'invertebrate') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-label="Invertebrate">
        <circle cx="12" cy="12" r="10" fill="#dcfce7" stroke="#15803d" strokeWidth="1.6" />
        <path d="M6.5 14.5 C8 8.5, 11.5 16.5, 13.8 10 C15.2 7.2, 17.5 8.5, 18 11" fill="none" stroke="#15803d" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (food === 'seed') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-label="Seed">
        <circle cx="12" cy="12" r="10" fill="#fef3c7" stroke="#b45309" strokeWidth="1.6" />
        <ellipse cx="12" cy="12" rx="4.2" ry="6.4" transform="rotate(-22 12 12)" fill="#d97706" />
        <path d="M10.2 8.2 L13.8 15.8" stroke="#fef3c7" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (food === 'fish') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-label="Fish">
        <circle cx="12" cy="12" r="10" fill="#e0f2fe" stroke="#0369a1" strokeWidth="1.6" />
        <path d="M6.5 12 Q11.5 7 16.5 12 Q11.5 17 6.5 12 Z M16 12 L19.2 9.2 L19.2 14.8 Z" fill="#0284c7" />
        <circle cx="9.6" cy="11.4" r="1" fill="#f0f9ff" />
      </svg>
    );
  }
  if (food === 'fruit') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-label="Fruit">
        <circle cx="12" cy="12" r="10" fill="#ffe4e6" stroke="#be123c" strokeWidth="1.6" />
        <circle cx="10.2" cy="13.8" r="3.6" fill="#e11d48" />
        <circle cx="14.5" cy="13.8" r="3.4" fill="#be123c" />
        <path d="M12.2 10.5 Q12.8 6.5 15.6 5.8" fill="none" stroke="#15803d" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className="shrink-0" aria-label="Rodent">
      <circle cx="12" cy="12" r="10" fill="#e7e5e4" stroke="#57534e" strokeWidth="1.6" />
      <ellipse cx="12.5" cy="13.6" rx="5" ry="3.6" fill="#78716c" />
      <circle cx="8.6" cy="10.2" r="2" fill="#78716c" />
      <path d="M17.2 13.8 Q20.2 14.5 19.6 11" fill="none" stroke="#57534e" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function HabitatIcon({ habitat, size = 14 }: { habitat: Habitat; size?: number }) {
  if (habitat === 'forest') {
    return (
      <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0" aria-label="Forest">
        <circle cx="10" cy="10" r="9.2" fill="#1b4332" stroke="#74c69d" strokeWidth="1.2" />
        <path d="M10 3.8 L14.8 11.2 L12.2 11.2 L15 15 L5 15 L7.8 11.2 L5.2 11.2 Z" fill="#95d5b2" />
      </svg>
    );
  }
  if (habitat === 'grassland') {
    return (
      <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0" aria-label="Grassland">
        <circle cx="10" cy="10" r="9.2" fill="#6b4f12" stroke="#facc15" strokeWidth="1.2" />
        <path d="M6.5 15.5 Q6.5 9.5 4.8 6 M10 15.5 V5 M13.5 15.5 Q13.5 9.5 15.2 6" fill="none" stroke="#fde047" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0" aria-label="Wetland">
      <circle cx="10" cy="10" r="9.2" fill="#0f3d4c" stroke="#38bdf8" strokeWidth="1.2" />
      <path d="M4.2 11.5 Q7.2 9.5 10 11.5 T15.8 11.5 M4.8 14.5 Q7.6 12.8 10.2 14.5 T15.2 14.5" fill="none" stroke="#7dd3fc" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function NestIcon({ nest, size = 13 }: { nest: NestType; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" className="shrink-0" aria-label={`${nest} nest`}>
      {nest === 'bowl' && (
        <path d="M3 8.5 Q10 16.5 17 8.5 Z" fill="#a16207" stroke="#713f12" strokeWidth="1.3" />
      )}
      {nest === 'cavity' && (
        <>
          <rect x="4" y="3" width="12" height="14" rx="3" fill="#92400e" />
          <circle cx="10" cy="9.5" r="3" fill="#1c1917" />
        </>
      )}
      {nest === 'ground' && (
        <path d="M3 14.5 Q10 10.5 17 14.5" fill="none" stroke="#a16207" strokeWidth="2.8" strokeLinecap="round" />
      )}
      {nest === 'platform' && (
        <>
          <path d="M3 10.5 H17" stroke="#78350f" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M5 13.5 H15" stroke="#a16207" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {nest === 'star' && (
        <path d="M10 2.5 L12.2 7.5 L17.6 8 L13.5 11.6 L14.8 17 L10 14.1 L5.2 17 L6.5 11.6 L2.4 8 L7.8 7.5 Z" fill="#d97706" />
      )}
    </svg>
  );
}

export function EggPip({
  filled,
  pending,
  paid,
  size = 12,
}: {
  filled: boolean;
  pending?: boolean;
  paid?: boolean;
  size?: number;
}) {
  const fill = paid
    ? '#fca5a5'
    : pending
      ? '#fde047'
      : filled
        ? '#e9d8a6'
        : 'rgba(120,113,108,0.16)';
  const stroke = paid
    ? '#dc2626'
    : pending
      ? '#ca8a04'
      : filled
        ? '#7c5d28'
        : 'rgba(120,113,108,0.45)';
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 12 15" className="shrink-0">
      <path
        d="M6 1 C9 1, 11 6.5, 11 9.5 C11 12.6, 8.8 14, 6 14 C3.2 14, 1 12.6, 1 9.5 C1 6.5, 3 1, 6 1 Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function WingspanBirdCard({
  card,
  supply,
  matHabitats,
  onClick,
  selected,
  highlighted,
  disabled,
  variant = 'hand',
  className = '',
}: {
  card: BirdCard;
  supply?: FoodSupply;
  matHabitats?: Record<Habitat, PlacedBird[]>;
  onClick?: () => void;
  selected?: boolean;
  highlighted?: boolean;
  disabled?: boolean;
  variant?: 'compact' | 'hand';
  className?: string;
}) {
  const [flipped, setFlipped] = useState(false);
  const artUrl = getBirdArtUrl(card);
  const pStyle = card.powerColor ? POWER_STYLES[card.powerColor] : null;
  const foodStatus = supply ? describeFoodStatus(supply, card.foodCost) : null;
  const heightCls = variant === 'compact' ? 'h-[164px]' : 'h-[208px]';

  const handleFlip = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setFlipped((f) => !f);
  };

  return (
    <div
      onContextMenu={handleFlip}
      className={`card-3d-scene relative ${heightCls} select-none ${
        highlighted && !disabled ? 'hand-card-lift' : ''
      } ${className}`}
    >
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT */}
        <div
          className={`card-3d-face rounded-2xl bg-[#fbf8f1] text-[#26211b] overflow-hidden border flex flex-col shadow-md ${
            selected
              ? 'border-[#2b5668] ring-2 ring-[#2b5668]/40'
              : highlighted && !disabled
                ? 'border-[#2a5440] ring-1 ring-[#2a5440]/40'
                : pStyle?.border ?? 'border-[#d5cab6]'
          }`}
        >
          <button
            type="button"
            disabled={disabled || !onClick}
            onClick={onClick}
            className="flex-1 w-full text-left flex flex-col overflow-hidden disabled:opacity-65 cursor-pointer disabled:cursor-default focus:outline-none"
          >
            {/* Header strip */}
            <div className="px-2 pt-1.5 pb-1 flex items-center justify-between gap-1 bg-[#f2ece0] border-b border-[#dfd6c5]">
              <div className="flex items-center gap-0.5 shrink-0">
                {card.habitats.map((h) => (
                  <HabitatIcon key={h} habitat={h} size={13} />
                ))}
              </div>
              <div className="flex items-center gap-0.5 flex-wrap justify-center">
                {card.foodCost.length === 0 ? (
                  <span className="text-[9px] font-bold text-[#2a5440] px-1">Free</span>
                ) : (
                  card.foodCost.map((fc, i) => <WingspanFoodIcon key={i} food={fc} size={13} />)
                )}
              </div>
              <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded-md bg-stone-900/10 text-[#26211b] shrink-0">
                {card.points}
              </span>
            </div>

            {/* Watercolor portrait window */}
            <div className={`relative ${variant === 'compact' ? 'h-[58px]' : 'h-[78px]'} w-full overflow-hidden bg-[#efe8da] shrink-0`}>
              <img
                src={artUrl}
                alt={card.name}
                loading="lazy"
                className="w-full h-full object-cover object-center"
               decoding="async"/>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[#fbf8f1] to-transparent" />
              {highlighted && !disabled && (
                <span className="absolute top-1 left-1.5 px-1.5 py-0.5 rounded-full bg-[#2a5440] text-[#f5f2ea] text-[9px] font-bold shadow">
                  Ready
                </span>
              )}
              {foodStatus && !foodStatus.affordable && (
                <span className="absolute top-1 left-1.5 px-1.5 py-0.5 rounded-full bg-stone-800/75 text-stone-100 text-[8px] font-semibold">
                  Need food
                </span>
              )}
            </div>

            {/* Species info + Nest/Eggs/Wingspan */}
            <div className="px-2 pt-0.5 pb-1 flex-1 flex flex-col justify-between min-h-0">
              <div>
                <div className="font-display font-bold text-[12px] text-[#241b12] leading-tight truncate">
                  {card.name}
                </div>
                {variant === 'hand' && (
                  <div className="text-[9px] italic text-[#6d5c48] truncate leading-tight">
                    {card.scientificName}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between text-[9px] text-[#5c4c39] py-0.5 pr-6">
                <span className="flex items-center gap-1">
                  <NestIcon nest={card.nest} size={11} />
                  <span className="flex items-center gap-[1px]">
                    {Array.from({ length: Math.min(card.eggLimit, 6) }, (_, ei) => (
                      <EggPip key={ei} filled={false} size={7} />
                    ))}
                  </span>
                </span>
                <span className="font-mono text-[9px]">{card.wingspanCm}cm</span>
              </div>
            </div>

            {/* Power bar */}
            <div
              className={`px-2 py-1 text-[9.5px] leading-snug shrink-0 pr-7 ${
                pStyle?.bar ?? 'bg-[#efe6d4] text-[#5c4c39] border-t border-[#ded2ba]'
              }`}
            >
              <span className="line-clamp-2 font-medium">{card.powerText}</span>
            </div>
          </button>

          {/* Sibling 3D Flip button (never nested inside card click button) */}
          <button
            type="button"
            onClick={handleFlip}
            title="Flip card to inspect cost & eligibility"
            aria-label={`Flip ${card.name}`}
            className={`absolute bottom-1 right-1 z-10 w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold transition cursor-pointer ${
              pStyle?.darkBar
                ? 'bg-white/20 hover:bg-white/35 text-[#fbf8f1]'
                : 'bg-black/15 hover:bg-black/28 text-[#26211b]'
            }`}
          >
            ↻
          </button>
        </div>

        {/* BACK: Field-guide reference & eligibility hints */}
        <div
          onClick={handleFlip}
          className="card-3d-back rounded-2xl bg-[#1c1b18] text-[#f5f1e8] border border-[#b9a58c]/60 p-2.5 flex flex-col shadow-xl cursor-pointer overflow-hidden"
        >
          <div className="flex items-center justify-between gap-1 border-b border-white/[0.12] pb-1 shrink-0">
            <span className="font-display font-bold text-[11px] text-[#e6d2a2] truncate">
              {card.name}
            </span>
            <span className="font-mono text-[10px] font-bold text-[#d4b982] shrink-0">
              {card.points} VP
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto card-back-scroll space-y-1.5 py-1 pr-0.5">
            <div className="text-[10px] leading-snug text-zinc-200">
              <span className="text-[9px] uppercase tracking-wider text-zinc-400 font-bold block">
                {pStyle?.label ?? 'Passive Bird'}
              </span>
              {card.powerText}
            </div>

            {foodStatus && (
              <div
                className={`text-[9.5px] font-semibold px-2 py-0.5 rounded-lg border ${
                  foodStatus.affordable
                    ? 'bg-[#17211c] border-[#6fa88b]/40 text-[#b7dac7]'
                    : 'bg-[#26181a] border-[#c97b84]/40 text-[#e8c6ca]'
                }`}
              >
                {foodStatus.label}
              </div>
            )}

            {matHabitats && (
              <div className="text-[9px] text-zinc-300 space-y-0.5">
                {card.habitats.map((h) => {
                  const col = matHabitats[h].length;
                  const eggCost = col >= 5 ? null : (EGG_COST_BY_COL[col] ?? 0);
                  return (
                    <div key={h} className="flex items-center justify-between capitalize">
                      <span>{h}: slot {Math.min(col + 1, 5)}/5</span>
                      <span className="font-mono">
                        {eggCost === null ? 'Full' : `${eggCost} egg`}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-[9px] text-zinc-400 pt-1 border-t border-white/[0.10] shrink-0">
            <span className="truncate">{card.nest} nest · max {card.eggLimit} eggs · {card.wingspanCm}cm</span>
            <button
              type="button"
              onClick={handleFlip}
              className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-zinc-200 font-semibold cursor-pointer shrink-0 ml-1"
            >
              Front ↻
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PlacedBirdSlot({
  placed,
  pendingLaid = 0,
  pendingPaid = 0,
  highlightLay,
  highlightPay,
  onClick,
}: {
  placed: PlacedBird;
  pendingLaid?: number;
  pendingPaid?: number;
  highlightLay?: boolean;
  highlightPay?: boolean;
  onClick: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const pStyle = placed.card.powerColor ? POWER_STYLES[placed.card.powerColor] : null;
  const artUrl = getBirdArtUrl(placed.card);
  const effectiveEggs = placed.eggs + pendingLaid - pendingPaid;

  const handleFlip = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setFlipped((f) => !f);
  };

  return (
    <div
      onContextMenu={handleFlip}
      className="card-3d-scene relative min-w-[122px] sm:min-w-0 shrink-0 h-[108px] select-none"
    >
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT */}
        <div
          className={`card-3d-face rounded-xl bg-[#fbf8f1] text-[#26211b] overflow-hidden border shadow-sm flex flex-col ${
            highlightLay
              ? 'border-[#8a6c30] ring-2 ring-[#8a6c30]/45'
              : highlightPay
                ? 'border-[#7f2f38] ring-2 ring-[#7f2f38]/40'
                : pStyle?.border ?? 'border-[#d5cab6]'
          }`}
        >
          <button
            type="button"
            onClick={onClick}
            className="flex-1 w-full text-left flex flex-col justify-between overflow-hidden cursor-pointer focus:outline-none"
          >
            {/* Tiny watercolor strip + name & VP */}
            <div className="relative h-[42px] w-full overflow-hidden bg-[#efe6d2] shrink-0">
              <img
                src={artUrl}
                alt={placed.card.name}
                loading="lazy"
                className="w-full h-full object-cover object-center opacity-90"
               decoding="async"/>
              <div className="absolute inset-0 bg-gradient-to-t from-[#fbf6ea] via-[#fbf6ea]/35 to-black/25" />
              <div className="absolute top-1 left-1.5 right-1.5 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#fbf6ea]/90 shadow-sm">
                  <NestIcon nest={placed.card.nest} size={10} />
                </span>
                <span className="px-1.5 py-0.5 rounded bg-amber-950/85 text-amber-100 font-mono font-extrabold text-[10px] shadow-sm">
                  {placed.card.points}
                </span>
              </div>
            </div>

            <div className="px-1.5 pt-0.5 pb-1 space-y-1 flex-1 flex flex-col justify-between">
              <div className="font-display font-bold text-[10.5px] leading-tight truncate text-[#241b12]">
                {placed.card.name}
              </div>

              {/* Live egg nests */}
              <div className="flex items-center gap-[3px] flex-wrap pr-4">
                {Array.from({ length: placed.card.eggLimit }, (_, ei) => {
                  const isPaid = ei >= effectiveEggs && ei < placed.eggs;
                  const isPending = ei >= placed.eggs && ei < placed.eggs + pendingLaid;
                  const isFilled = ei < effectiveEggs;
                  return (
                    <EggPip
                      key={ei}
                      filled={isFilled}
                      pending={isPending}
                      paid={isPaid}
                      size={9}
                    />
                  );
                })}
              </div>
            </div>

            {/* Power bar + cached/tucked */}
            <div
              className={`px-1.5 py-0.5 text-[8.5px] font-bold flex items-center justify-between pr-6 ${
                pStyle?.bar ?? 'bg-[#ece3cf] text-[#5c4c39]'
              }`}
            >
              <span className="truncate">{pStyle?.label ?? 'No power'}</span>
              <span className="font-mono shrink-0">
                {placed.cachedFood > 0 ? `F:${placed.cachedFood}` : ''}
                {placed.cachedFood > 0 && placed.tuckedCards > 0 ? ' ' : ''}
                {placed.tuckedCards > 0 ? `T:${placed.tuckedCards}` : ''}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={handleFlip}
            title="Flip bird for full power & stats"
            aria-label={`Inspect ${placed.card.name}`}
            className={`absolute bottom-0.5 right-0.5 z-10 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold transition cursor-pointer ${
              pStyle?.darkBar
                ? 'bg-white/20 hover:bg-white/35 text-[#fbf8f1]'
                : 'bg-black/15 hover:bg-black/28 text-[#26211b]'
            }`}
          >
            ↻
          </button>
        </div>

        {/* BACK */}
        <div
          onClick={handleFlip}
          className="card-3d-back rounded-xl bg-[#1c1b18] text-[#f5f1e8] border border-[#b9a58c]/60 p-2 flex flex-col overflow-hidden cursor-pointer shadow-lg"
        >
          <div className="font-display font-bold text-[10px] text-[#e6d2a2] truncate shrink-0">
            {placed.card.name}
          </div>
          <p className="flex-1 min-h-0 overflow-y-auto card-back-scroll py-0.5 pr-0.5 text-[9px] leading-snug text-zinc-200">
            {placed.card.powerText}
          </p>
          <div className="flex items-center justify-between text-[8.5px] font-mono text-zinc-400 border-t border-white/[0.10] pt-1 shrink-0">
            <span>E:{placed.eggs}/{placed.card.eggLimit} C:{placed.cachedFood} T:{placed.tuckedCards}</span>
            <span className="font-sans font-bold text-zinc-200">↻</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function foodChipClass(f: FoodType): string {
  return FOOD_COLOR[f] ?? '';
}
