import React, { useState } from 'react';
import { RotateCw } from 'lucide-react';
import type { SpiceType } from '../../components/GameIcons';

export type SpiceBag = Record<SpiceType, number>;

export interface CenturyMerchantCardData {
  id: string;
  isStarter?: boolean;
  kind: 'produce' | 'upgrade' | 'trade';
  label: string;
  produce?: Partial<SpiceBag>;
  upgradeSteps?: number;
  give?: Partial<SpiceBag>;
  receive?: Partial<SpiceBag>;
}

export interface CenturyPointCardData {
  id: string;
  points: number;
  cost: SpiceBag;
}

const CUBE_COLORS: Record<
  SpiceType,
  { top: string; front: string; side: string; stroke: string; label: string; short: string }
> = {
  yellow: {
    top: '#fde047',
    front: '#eab308',
    side: '#b45309',
    stroke: '#fef9c3',
    label: 'Turmeric (Tier 1)',
    short: 'Turmeric',
  },
  red: {
    top: '#fb7185',
    front: '#e11d48',
    side: '#9f1239',
    stroke: '#ffe4e6',
    label: 'Saffron (Tier 2)',
    short: 'Saffron',
  },
  green: {
    top: '#6ee7b7',
    front: '#10b981',
    side: '#047857',
    stroke: '#d1fae5',
    label: 'Cardamom (Tier 3)',
    short: 'Cardamom',
  },
  brown: {
    top: '#d97706',
    front: '#92400e',
    side: '#451a03',
    stroke: '#fed7aa',
    label: 'Cinnamon (Tier 4)',
    short: 'Cinnamon',
  },
};

export const SPICE_DISPLAY_ORDER: readonly SpiceType[] = ['brown', 'green', 'red', 'yellow'];

function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) >>> 0;
  }
  return h;
}

function getMissingBag(owned: SpiceBag, req: Partial<SpiceBag>): SpiceBag {
  return {
    yellow: Math.max(0, (req.yellow ?? 0) - owned.yellow),
    red: Math.max(0, (req.red ?? 0) - owned.red),
    green: Math.max(0, (req.green ?? 0) - owned.green),
    brown: Math.max(0, (req.brown ?? 0) - owned.brown),
  };
}

function formatBagPhrase(bag: Partial<SpiceBag>): string {
  const parts: string[] = [];
  for (const s of SPICE_DISPLAY_ORDER) {
    const n = bag[s] ?? 0;
    if (n > 0) parts.push(`${n} ${CUBE_COLORS[s].short}`);
  }
  return parts.join(', ');
}

export function SpiceCube3D({
  spice,
  size = 20,
  dimmed = false,
  selected = false,
  upgraded = false,
  className = '',
  title,
}: {
  spice: SpiceType;
  size?: number;
  dimmed?: boolean;
  selected?: boolean;
  upgraded?: boolean;
  className?: string;
  title?: string;
}) {
  const c = CUBE_COLORS[spice];
  return (
    <span
      title={title ?? c.label}
      className={`inline-flex items-center justify-center shrink-0 transition-transform duration-150 ${
        dimmed ? 'opacity-65' : ''
      } ${selected ? 'scale-110 ring-2 ring-amber-300 rounded-md' : ''} ${
        upgraded ? 'scale-105 animate-cube-pop drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]' : ''
      } ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className="drop-shadow-[0_2px_3px_rgba(0,0,0,0.4)]"
      >
        <polygon points="12,2.5 21,7.3 12,12.1 3,7.3" fill={c.top} />
        <polygon points="3,7.3 12,12.1 12,21.5 3,16.7" fill={c.front} />
        <polygon points="12,12.1 21,7.3 21,16.7 12,21.5" fill={c.side} />
        <polyline
          points="3,7.3 12,12.1 21,7.3"
          fill="none"
          stroke={c.stroke}
          strokeWidth="0.95"
          strokeOpacity="0.72"
        />
        <line
          x1="12"
          y1="12.1"
          x2="12"
          y2="21.5"
          stroke="#000"
          strokeWidth="0.65"
          strokeOpacity="0.24"
        />
      </svg>
    </span>
  );
}

/**
 * Renders crisp individual 3D cubes on Point Card recipes.
 * All cubes remain readable on light parchment; cubes already owned get a green indicator dot underneath.
 */
export function SpiceCubeCluster({
  bag,
  cubeSize = 16,
  ownedCaravan,
  className = '',
}: {
  bag: Partial<SpiceBag>;
  cubeSize?: number;
  ownedCaravan?: SpiceBag;
  className?: string;
}) {
  const remaining = ownedCaravan ? { ...ownedCaravan } : null;
  const cubes: Array<{ spice: SpiceType; owned: boolean }> = [];

  for (const s of SPICE_DISPLAY_ORDER) {
    const count = bag[s] ?? 0;
    for (let i = 0; i < count; i++) {
      let owned = false;
      if (remaining && remaining[s] > 0) {
        remaining[s] -= 1;
        owned = true;
      }
      cubes.push({ spice: s, owned });
    }
  }

  return (
    <div className={`flex flex-wrap items-center justify-center gap-1 ${className}`}>
      {cubes.map((item, idx) => (
        <div key={`${item.spice}-${idx}`} className="flex flex-col items-center gap-0.5">
          <SpiceCube3D
            spice={item.spice}
            size={cubeSize}
            dimmed={Boolean(remaining) && !item.owned}
          />
          {remaining && (
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                item.owned ? 'bg-emerald-600' : 'bg-amber-900/20'
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export function MetalCoinStack({
  type,
  count,
}: {
  type: 'gold' | 'silver';
  count: number;
}) {
  const isGold = type === 'gold';
  return (
    <div className="group relative inline-flex">
      <div
        className="inline-flex items-center gap-1 rounded-full pl-0.5 pr-2 py-0.5 bg-[#1b1008]/95 border border-amber-200/35 shadow-lg cursor-help"
      >
        <div
          className={`w-6 h-6 rounded-full overflow-hidden border shrink-0 relative ${
            isGold ? 'border-amber-300/80' : 'border-slate-300/80'
          }`}
        >
          <img
            src={isGold ? '/art/century/coin-gold.webp' : '/art/century/coin-silver.webp'}
            alt=""
            loading="lazy"
            draggable={false}
            className="w-full h-full object-cover scale-[1.34]"
           decoding="async"/>
        </div>
        <span
          className={`font-mono text-[10px] font-extrabold leading-none ${
            isGold ? 'text-amber-300' : 'text-slate-200'
          }`}
        >
          +{isGold ? '3' : '1'}
        </span>
        <span className="font-mono text-[9px] text-amber-100/70 leading-none">×{count}</span>
      </div>

      {/* Hover Tooltip */}
      <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute top-full right-0 mt-1.5 w-48 rounded-xl bg-[#160d07]/98 border border-amber-300/35 px-2.5 py-1.5 text-[10px] text-amber-100 shadow-2xl z-40 leading-snug">
        {isGold
          ? `Gold Coin (+3 VP): Free bonus when claiming the 1st Point card (${count} left).`
          : `Silver Coin (+1 VP): Free bonus on slot #2 — shifts to slot #1 once Gold runs out (${count} left).`}
      </div>
    </div>
  );
}

export function DeckStack({
  kind,
  count,
}: {
  kind: 'point' | 'merchant';
  count: number;
}) {
  const isPoint = kind === 'point';
  return (
    <div
      title={
        isPoint
          ? `${count} Point goal card(s) left in draw deck`
          : `${count} Merchant card(s) left in draw deck`
      }
      className={`relative shrink-0 rounded-2xl overflow-hidden border select-none ${
        isPoint
          ? 'w-[72px] sm:w-[80px] h-[164px] sm:h-[172px] border-amber-400/40 shadow-[4px_4px_0_rgba(67,20,7,0.9),7px_7px_14px_rgba(0,0,0,0.58)]'
          : 'w-[72px] sm:w-[80px] h-[156px] sm:h-[164px] border-violet-300/35 shadow-[4px_4px_0_rgba(30,13,51,0.9),7px_7px_14px_rgba(0,0,0,0.58)]'
      }`}
    >
      <img
        src={isPoint ? '/art/century/back-point.webp' : '/art/century/back-merchant.webp'}
        alt=""
        loading="lazy"
        draggable={false}
        className="w-full h-full object-cover"
       decoding="async"/>
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/25" />
      <div className="absolute inset-x-0 bottom-2.5 flex flex-col items-center">
        <div className="px-2 py-0.5 rounded-full bg-black/70 border border-amber-200/30 font-mono text-sm font-extrabold text-amber-50 leading-none shadow">
          {count}
        </div>
        <div className="text-[9px] uppercase tracking-wider text-amber-100/80 font-semibold mt-1 drop-shadow">
          {isPoint ? 'Goals' : 'Deck'}
        </div>
      </div>
    </div>
  );
}

export function PointCardTile({
  card,
  affordable,
  bonusCoin,
  ownedCaravan,
  onClaim,
}: {
  card: CenturyPointCardData;
  affordable: boolean;
  bonusCoin?: { type: 'gold' | 'silver'; count: number } | null;
  ownedCaravan: SpiceBag;
  onClaim: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const artIdx = (hashId(card.id) % 12) + 1;
  const missing = getMissingBag(ownedCaravan, card.cost);
  const missingTotal = missing.yellow + missing.red + missing.green + missing.brown;

  return (
    <div
      className="relative pt-2.5 shrink-0"
      onContextMenu={(e) => {
        e.preventDefault();
        setFlipped((f) => !f);
      }}
    >
      {bonusCoin && !flipped && (
        <div className="absolute top-0 right-1.5 z-30">
          <MetalCoinStack type={bonusCoin.type} count={bonusCoin.count} />
        </div>
      )}

      <div className="w-[132px] sm:w-[144px] h-[164px] sm:h-[172px] card-3d-scene">
        <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
          {/* FRONT FACE */}
          <div className="card-3d-face">
            <button
              type="button"
              disabled={!affordable}
              onClick={onClaim}
              title={
                affordable
                  ? `Claim ${card.points} VP card (click ↻ to inspect breakdown)`
                  : `Requires ${formatBagPhrase(card.cost)} (click ↻ to inspect what you're missing)`
              }
              className={`group relative w-full h-full rounded-2xl overflow-hidden flex flex-col text-left border-2 transition-all duration-150 ${
                affordable
                  ? 'border-amber-400 ring-2 ring-amber-400/55 shadow-[0_0_24px_rgba(251,191,36,0.34)] hover:-translate-y-1 cursor-pointer'
                  : 'border-[#d2ba92]/80 shadow-[0_8px_20px_-6px_rgba(0,0,0,0.68)] cursor-default'
              }`}
            >
              <div className="relative flex-1 w-full overflow-hidden bg-[#2b180c]">
                <img
                  src={`/art/century/point-${artIdx}.webp`}
                  alt=""
                  loading="lazy"
                  draggable={false}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                 decoding="async"/>
                <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/15" />

                <div className="absolute top-2 left-2 w-9 h-9 rounded-full bg-gradient-to-br from-amber-200 via-amber-500 to-amber-800 border-2 border-[#fff7ed] shadow-lg flex items-center justify-center">
                  <span className="font-display font-black text-sm text-[#241003] leading-none">
                    {card.points}
                  </span>
                </div>

                {affordable && (
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-amber-400 text-[#1d1006] text-[10px] font-extrabold uppercase tracking-wider shadow-lg group-hover:scale-105 transition">
                    Claim
                  </div>
                )}
              </div>

              <div className="bg-[#f7edd9] border-t-2 border-amber-900/30 px-2 py-1.5 min-h-[42px] flex items-center justify-center">
                <SpiceCubeCluster bag={card.cost} cubeSize={15} ownedCaravan={ownedCaravan} />
              </div>
            </button>

            {/* Unobtrusive Card-Flip Trigger */}
            <button
              type="button"
              aria-label={`Flip ${card.points} VP card`}
              title="Turn card to inspect cost & missing spices"
              onClick={(e) => {
                e.stopPropagation();
                setFlipped(true);
              }}
              className="absolute bottom-[46px] right-1.5 z-20 w-6 h-6 rounded-full bg-black/65 hover:bg-amber-400 hover:text-[#1b1008] text-amber-100 border border-amber-200/35 flex items-center justify-center shadow transition cursor-pointer"
            >
              <RotateCw className="w-3 h-3" />
            </button>
          </div>

          {/* BACK FACE (Turn Card & See Reference) */}
          <div className="card-3d-back">
            <button
              type="button"
              aria-label={`Flip ${card.points} VP card back`}
              onClick={() => setFlipped(false)}
              className="w-full h-full rounded-2xl bg-gradient-to-b from-[#fbf2e2] to-[#ead8b8] border-2 border-amber-700/65 text-[#261407] p-2.5 flex flex-col justify-between text-left shadow-xl cursor-pointer"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-display font-black text-base text-amber-900 leading-none">
                  {card.points} VP
                </span>
                <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-amber-800/80">
                  <RotateCw className="w-2.5 h-2.5" /> Back
                </span>
              </div>

              {bonusCoin && (
                <div className="text-[10px] font-bold text-amber-900 bg-amber-500/20 border border-amber-700/25 rounded-lg px-1.5 py-0.5">
                  +{bonusCoin.type === 'gold' ? '3 Gold' : '1 Silver'} VP Bonus
                </div>
              )}

              <div className="space-y-1 my-auto">
                {missingTotal === 0 ? (
                  <div className="rounded-lg bg-emerald-600/15 border border-emerald-700/30 px-2 py-1 text-[11px] font-extrabold text-emerald-900">
                    ✓ Ready to claim!
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-amber-900/75">
                      Missing {missingTotal}:
                    </div>
                    <SpiceCubeCluster bag={missing} cubeSize={14} className="justify-start" />
                  </div>
                )}
              </div>

              <div className="text-[9px] text-amber-900/60 font-medium text-center border-t border-amber-900/15 pt-1">
                Tap to flip front
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MerchantCardTile({
  card,
  mode,
  enabled,
  selected = false,
  restingSpices,
  previewTaxSpices,
  marketCostIndex = 0,
  ownedCaravan,
  isTaxPreviewTarget = false,
  onHoverStart,
  onHoverEnd,
  onClick,
}: {
  card: CenturyMerchantCardData;
  mode: 'market' | 'hand';
  enabled: boolean;
  selected?: boolean;
  restingSpices?: SpiceBag;
  previewTaxSpices?: SpiceType[];
  marketCostIndex?: number;
  ownedCaravan?: SpiceBag;
  isTaxPreviewTarget?: boolean;
  onHoverStart?: () => void;
  onHoverEnd?: () => void;
  onClick: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const artIdx = (hashId(card.id) % 12) + 1;

  const restingList: SpiceType[] = [];
  if (restingSpices) {
    for (const s of SPICE_DISPLAY_ORDER) {
      for (let i = 0; i < restingSpices[s]; i++) restingList.push(s);
    }
  }
  const hasResting = restingList.length > 0 || (previewTaxSpices && previewTaxSpices.length > 0);
  const hoverLabel =
    mode === 'market'
      ? marketCostIndex === 0
        ? 'Take Free'
        : `Pay ${marketCostIndex}`
      : card.kind === 'upgrade'
        ? 'Upgrade'
        : card.kind === 'trade'
          ? 'Trade'
          : 'Play';

  // Compute live trade summary for back of card
  let tradeNote = '';
  if (card.kind === 'trade' && card.give && ownedCaravan) {
    let maxR = 0;
    while (
      ownedCaravan.yellow >= (card.give.yellow ?? 0) * (maxR + 1) &&
      ownedCaravan.red >= (card.give.red ?? 0) * (maxR + 1) &&
      ownedCaravan.green >= (card.give.green ?? 0) * (maxR + 1) &&
      ownedCaravan.brown >= (card.give.brown ?? 0) * (maxR + 1) &&
      maxR < 5
    ) {
      maxR += 1;
    }
    tradeNote =
      maxR > 0
        ? `Can run up to ${maxR}× now`
        : `Need ${formatBagPhrase(getMissingBag(ownedCaravan, card.give))}`;
  }

  return (
    <div
      className={`relative w-[124px] sm:w-[134px] h-[156px] sm:h-[164px] shrink-0 card-3d-scene ${
        mode === 'hand' && !flipped ? 'hand-card-lift' : ''
      }`}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      onContextMenu={(e) => {
        e.preventDefault();
        setFlipped((f) => !f);
      }}
    >
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT FACE */}
        <div className="card-3d-face">
          <button
            type="button"
            disabled={!enabled}
            onClick={onClick}
            title={`${card.label} (click ↻ to flip & read effect)`}
            className={`group relative w-full h-full rounded-2xl overflow-hidden flex text-left border-2 select-none bg-[#23140b] transition-all duration-150 ${
              isTaxPreviewTarget
                ? 'border-sky-300 ring-2 ring-sky-400/75 shadow-[0_0_20px_rgba(56,189,248,0.45)]'
                : selected
                  ? 'border-amber-400 ring-2 ring-amber-400/75 -translate-y-1.5 shadow-[0_12px_28px_rgba(251,191,36,0.35)]'
                  : card.isStarter
                    ? 'border-violet-400/85 shadow-[0_8px_20px_-6px_rgba(0,0,0,0.68)]'
                    : 'border-[#d3bd98] shadow-[0_8px_20px_-6px_rgba(0,0,0,0.68)]'
            } ${
              !enabled
                ? mode === 'hand'
                  ? 'opacity-45 cursor-not-allowed'
                  : 'opacity-80 cursor-default'
                : 'cursor-pointer hover:border-amber-400'
            }`}
          >
            <img
              src={`/art/century/merchant-${artIdx}.webp`}
              alt=""
              loading="lazy"
              draggable={false}
              className="absolute inset-0 w-full h-full object-cover object-right"
             decoding="async"/>
            <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15 pointer-events-none" />

            {/* Left Vertical Action Icon Banner */}
            <div className="relative z-10 w-[44px] sm:w-[48px] bg-[#fbf3e4]/92 backdrop-blur-[2px] border-r border-amber-900/20 py-1.5 px-1 flex flex-col items-center justify-center gap-1 shrink-0">
              {card.kind === 'produce' && card.produce && (
                <div className="flex flex-col items-center gap-1">
                  {SPICE_DISPLAY_ORDER.flatMap((s) =>
                    Array.from({ length: card.produce?.[s] ?? 0 }, (_, idx) => (
                      <SpiceCube3D key={`${s}-${idx}`} spice={s} size={16} />
                    )),
                  )}
                </div>
              )}

              {card.kind === 'upgrade' && (
                <div className="flex flex-col items-center gap-1">
                  {Array.from({ length: card.upgradeSteps ?? 2 }, (_, idx) => (
                    <div
                      key={idx}
                      className="w-6 h-4.5 rounded-md bg-gradient-to-b from-amber-200 to-amber-400 border border-amber-700/45 flex items-center justify-center shadow-xs"
                    >
                      <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                        <path d="M8 2.5 L13 8 H9.8 V13.5 H6.2 V8 H3 Z" fill="#78350f" />
                      </svg>
                    </div>
                  ))}
                </div>
              )}

              {card.kind === 'trade' &&
                (() => {
                  const giveTotal = SPICE_DISPLAY_ORDER.reduce(
                    (acc, s) => acc + (card.give?.[s] ?? 0),
                    0,
                  );
                  const recTotal = SPICE_DISPLAY_ORDER.reduce(
                    (acc, s) => acc + (card.receive?.[s] ?? 0),
                    0,
                  );
                  const tradeCubeSize = giveTotal + recTotal >= 6 ? 11 : 13;
                  return (
                    <div className="flex flex-col items-center gap-0.5">
                      <div
                        className={
                          giveTotal >= 4
                            ? 'grid grid-cols-2 gap-0.5 place-items-center'
                            : 'flex flex-col items-center gap-0.5'
                        }
                      >
                        {card.give &&
                          SPICE_DISPLAY_ORDER.flatMap((s) =>
                            Array.from({ length: card.give?.[s] ?? 0 }, (_, idx) => (
                              <SpiceCube3D key={`g-${s}-${idx}`} spice={s} size={tradeCubeSize} />
                            )),
                          )}
                      </div>
                      <div className="w-4 h-4 rounded-full bg-amber-900/15 flex items-center justify-center text-amber-900">
                        <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                          <path
                            d="M8 2 V12.5 M4 9 L8 13.2 L12 9"
                            stroke="currentColor"
                            strokeWidth="2.2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </div>
                      <div
                        className={
                          recTotal >= 4
                            ? 'grid grid-cols-2 gap-0.5 place-items-center'
                            : 'flex flex-col items-center gap-0.5'
                        }
                      >
                        {card.receive &&
                          SPICE_DISPLAY_ORDER.flatMap((s) =>
                            Array.from({ length: card.receive?.[s] ?? 0 }, (_, idx) => (
                              <SpiceCube3D key={`r-${s}-${idx}`} spice={s} size={tradeCubeSize} />
                            )),
                          )}
                      </div>
                    </div>
                  );
                })()}
            </div>

            {/* Right Artwork Overlays */}
            <div className="relative flex-1 z-10 pointer-events-none">
              {card.isStarter && (
                <span
                  title="Starter Card"
                  className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-violet-600/95 border border-violet-200 text-white text-[9px] font-bold flex items-center justify-center shadow"
                >
                  ★
                </span>
              )}

              {mode === 'market' && (
                <span
                  className={`absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-extrabold shadow ${
                    marketCostIndex === 0
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#1e1209]/88 text-amber-200 border border-amber-300/35'
                  }`}
                >
                  {marketCostIndex === 0 ? 'FREE' : `Pay ${marketCostIndex}`}
                </span>
              )}

              {isTaxPreviewTarget && (
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-sky-500 text-slate-950 text-[9px] font-extrabold shadow animate-pulse">
                  +1 tax
                </span>
              )}

              {enabled && !hasResting && (
                <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-amber-400 text-[#1d1006] text-[9px] font-extrabold uppercase tracking-wider shadow">
                  {hoverLabel}
                </span>
              )}

              {hasResting && (
                <div className="absolute bottom-1.5 right-1.5 max-w-[calc(100%-8px)] rounded-lg bg-[#1b1008]/85 backdrop-blur-xs border border-amber-200/25 px-1.5 py-1 flex flex-wrap items-center justify-end gap-0.5 shadow-lg">
                  {restingList.map((s, idx) => (
                    <SpiceCube3D key={`rest-${s}-${idx}`} spice={s} size={12} />
                  ))}
                  {previewTaxSpices?.map((s, idx) => (
                    <SpiceCube3D key={`prev-${s}-${idx}`} spice={s} size={12} selected />
                  ))}
                </div>
              )}
            </div>
          </button>

          {/* Corner Card-Flip Trigger */}
          <button
            type="button"
            aria-label={`Flip ${card.label} card`}
            title="Turn card to inspect plain-English effect"
            onClick={(e) => {
              e.stopPropagation();
              setFlipped(true);
            }}
            className="absolute bottom-1.5 left-[50px] sm:left-[54px] z-20 w-5 h-5 rounded-full bg-black/65 hover:bg-amber-400 hover:text-[#1b1008] text-amber-100 border border-amber-200/35 flex items-center justify-center shadow transition cursor-pointer"
          >
            <RotateCw className="w-2.5 h-2.5" />
          </button>
        </div>

        {/* BACK FACE (Turn Card & See Reference) */}
        <div className="card-3d-back">
          <button
            type="button"
            aria-label={`Flip ${card.label} card back`}
            onClick={() => setFlipped(false)}
            className="w-full h-full rounded-2xl bg-gradient-to-b from-[#fbf2e2] to-[#ead8b8] border-2 border-amber-700/65 text-[#261407] p-2.5 flex flex-col justify-between text-left shadow-xl cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-800/15 text-amber-900">
                {card.kind}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-amber-800/80">
                <RotateCw className="w-2.5 h-2.5" /> Back
              </span>
            </div>

            <div className="space-y-1 my-auto text-[11px] leading-snug">
              {card.kind === 'produce' && card.produce && (
                <>
                  <div className="font-bold text-emerald-950">
                    Gain {formatBagPhrase(card.produce)}
                  </div>
                  <div className="text-[10px] text-amber-900/75">
                    Max 10 cubes in caravan.
                  </div>
                </>
              )}

              {card.kind === 'upgrade' && (
                <>
                  <div className="font-bold text-amber-950">
                    Upgrade {card.upgradeSteps ?? 2} steps
                  </div>
                  <div className="flex items-center gap-0.5 py-0.5">
                    <SpiceCube3D spice="yellow" size={11} />
                    <span className="text-[9px]">›</span>
                    <SpiceCube3D spice="red" size={11} />
                    <span className="text-[9px]">›</span>
                    <SpiceCube3D spice="green" size={11} />
                    <span className="text-[9px]">›</span>
                    <SpiceCube3D spice="brown" size={11} />
                  </div>
                  <div className="text-[10px] text-amber-900/75">
                    Same cube can advance multiple tiers.
                  </div>
                </>
              )}

              {card.kind === 'trade' && card.give && card.receive && (
                <>
                  <div className="font-bold text-slate-900">
                    Give {formatBagPhrase(card.give)} → Get {formatBagPhrase(card.receive)}
                  </div>
                  {tradeNote && (
                    <div className="text-[10px] font-semibold text-violet-900">
                      {tradeNote}
                    </div>
                  )}
                </>
              )}

              {mode === 'market' && (
                <div className="text-[9.5px] font-semibold text-sky-900 bg-sky-500/12 border border-sky-700/20 rounded-md px-1.5 py-0.5 mt-1">
                  {marketCostIndex === 0
                    ? 'Slot #1: Free to take!'
                    : `Place 1 cube on each of ${marketCostIndex} skipped card(s)`}
                  {restingList.length > 0 ? ` (+${restingList.length} bonus)` : ''}
                </div>
              )}
            </div>

            <div className="text-[9px] text-amber-900/60 font-medium text-center border-t border-amber-900/15 pt-1">
              Tap to flip front
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}

const BOWL_ORDER: Array<{ spice: SpiceType; name: string; tip: string }> = [
  { spice: 'yellow', name: 'Turmeric', tip: 'Tier 1 (Starter cube) — worth 0 VP at end of game.' },
  { spice: 'red', name: 'Saffron', tip: 'Tier 2 — worth +1 VP if left in Caravan at end.' },
  { spice: 'green', name: 'Cardamom', tip: 'Tier 3 — worth +1 VP if left in Caravan at end.' },
  { spice: 'brown', name: 'Cinnamon', tip: 'Tier 4 (Highest) — worth +1 VP if left in Caravan at end.' },
];

/**
 * Official 4 central spice pinch bowls arranged in ascending value order:
 * Yellow (Turmeric) → Red (Saffron) → Green (Cardamom) → Brown (Cinnamon).
 */
export function SpiceSupplyBowls() {
  return (
    <div className="flex items-center justify-center gap-2 sm:gap-3 pt-0.5 flex-wrap">
      <span className="text-[10px] uppercase tracking-wider text-amber-200/55 font-bold hidden sm:inline">
        Spice Supply
      </span>
      <div className="flex items-center gap-1.5 sm:gap-2">
        {BOWL_ORDER.map((item, idx) => (
          <React.Fragment key={item.spice}>
            <div className="group relative">
              <div className="flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#3c180f] to-[#230c07] border border-amber-300/25 px-2.5 py-1 shadow-[inset_0_2px_4px_rgba(0,0,0,0.6),0_3px_8px_rgba(0,0,0,0.4)] cursor-help">
                <div className="flex items-center -space-x-1">
                  <SpiceCube3D spice={item.spice} size={13} />
                  <SpiceCube3D spice={item.spice} size={13} />
                </div>
                <span className="text-[10px] font-semibold text-amber-100/85 hidden xs:inline sm:inline">
                  {item.name}
                </span>
              </div>

              <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-44 rounded-xl bg-[#160d07]/98 border border-amber-300/35 px-2.5 py-1.5 text-[10px] text-amber-100 shadow-2xl z-40 leading-snug text-center">
                {item.tip}
              </div>
            </div>
            {idx < BOWL_ORDER.length - 1 && (
              <span className="text-[11px] text-amber-300/45 font-bold" aria-hidden="true">
                ›
              </span>
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}
