import React, { useState } from 'react';
import { Maximize2, RotateCw, X } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { playChipPlace } from '../../lib/sound';

export type ExhibitionId = 'portraits' | 'landscapes' | 'still_life' | 'sculptures' | 'mythology';
export type BetSlotId = 'le1' | 'le2' | 'le3' | 'le4' | 'ge5' | 'ge6' | 'ge7' | 'ge8';

export interface ArtCard {
  id: string;
  exhibition: ExhibitionId;
  value: 1 | -1;
  title: string;
  artist?: string;
  year?: string;
  artSlug?: string;
  artUrl?: string;
  focal?: 'top' | 'center';
}

export interface PlacedBet {
  playerId: string;
  exhibition: ExhibitionId;
  slotId: BetSlotId;
  isHighRisk: boolean;
  tokenCount?: 1 | 2;
  multiplier?: 1 | 2 | 3;
}

export interface ClassicArtMoveRecord {
  id: number;
  seasonNumber: number;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  playerColor: string;
  kind: 'PLACE_HIGH_RISK' | 'SKIP_HIGH_RISK' | 'PLAY_TURN' | 'FINAL_REVEAL' | 'NEXT_SEASON';
  cardsPlayed: Array<{ id: string; exhibition: ExhibitionId; value: 1 | -1; title: string }>;
  houseCardsPlayed?: Array<{ id: string; exhibition: ExhibitionId; value: 1 | -1; title: string }>;
  betPlaced: {
    exhibition: ExhibitionId;
    slotId: BetSlotId;
    isHighRisk: boolean;
    tokenCount?: 1 | 2;
    multiplier?: 1 | 2 | 3;
  } | null;
  discardedHidden?: boolean;
}

export interface ClassicArtPlayerView {
  id: string;
  name: string;
  avatar: string;
  color: string;
  handCount: number;
  hand: ArtCard[] | null;
  tokensRemaining: number;
  highRiskAvailable: boolean;
  hasResolvedHighRisk: boolean;
  hasDoubleChip?: boolean;
  doubleChipAvailable?: boolean;
  doubleDownAvailable?: boolean;
  hasSubmittedFinal?: boolean;
  categoryPrestige?: Record<ExhibitionId, number>;
  lastSeasonCategoryDeltas?: Record<ExhibitionId, number>;
  rawPrestige?: number;
  prestige: number;
  lastSeasonDelta: number;
}

export interface ClassicArtView {
  players: ClassicArtPlayerView[];
  mode?: 'official' | 'quick';
  seasonNumber: number;
  totalSeasons: number | null;
  categoriesQualifiedCount?: number;
  houseDeckCount?: number;
  turnIndex: number;
  currentPlayerId: string | null;
  activePlayerIds: string[];
  phase: 'HIGH_RISK_BET' | 'SEASON_PLAY' | 'FINAL_ROUND' | 'SEASON_SUMMARY' | 'GAME_OVER';
  gallery: Record<ExhibitionId, { positive: number; negative: number; net: number; cards: ArtCard[] }>;
  bets: PlacedBet[];
  hiddenRemovedCount: number;
  lastSeasonTotals: Record<ExhibitionId, number> | null;
  recentMoves?: ClassicArtMoveRecord[];
}

export type ClassicArtAction =
  | { type: 'PLACE_HIGH_RISK'; exhibition: ExhibitionId; slotId: BetSlotId; useDoubleChip?: boolean }
  | { type: 'SKIP_HIGH_RISK' }
  | {
      type: 'PLAY_TURN';
      cardIds: string[];
      discardCardId?: string;
      bet?: { exhibition: ExhibitionId; slotId: BetSlotId; useDoubleChip?: boolean };
    }
  | { type: 'NEXT_SEASON' };

export const EX_META: Array<{
  id: ExhibitionId;
  name: string;
  short: string;
  hex: string;
  artUrl: string;
  pillClass: string;
  accentBorder: string;
  columnTint: string;
  headerBg: string;
}> = [
  {
    id: 'portraits',
    name: 'Portraits',
    short: 'POR',
    hex: '#c97b84',
    artUrl: '/art/classic-art/art-portraits.webp',
    pillClass: 'bg-black/65 backdrop-blur-sm border-white/[0.14] text-zinc-100',
    accentBorder: 'border-white/[0.09]',
    columnTint: 'bg-[#17181c]',
    headerBg: 'from-[#1d1e23] to-[#17181c]',
  },
  {
    id: 'landscapes',
    name: 'Landscapes',
    short: 'LAN',
    hex: '#6fa88b',
    artUrl: '/art/classic-art/art-landscapes.webp',
    pillClass: 'bg-black/65 backdrop-blur-sm border-white/[0.14] text-zinc-100',
    accentBorder: 'border-white/[0.09]',
    columnTint: 'bg-[#17181c]',
    headerBg: 'from-[#1d1e23] to-[#17181c]',
  },
  {
    id: 'still_life',
    name: 'Still Life',
    short: 'STL',
    hex: '#cfa25e',
    artUrl: '/art/classic-art/art-still-life.webp',
    pillClass: 'bg-black/65 backdrop-blur-sm border-white/[0.14] text-zinc-100',
    accentBorder: 'border-white/[0.09]',
    columnTint: 'bg-[#17181c]',
    headerBg: 'from-[#1d1e23] to-[#17181c]',
  },
  {
    id: 'sculptures',
    name: 'Sculptures',
    short: 'SCU',
    hex: '#6da4bd',
    artUrl: '/art/classic-art/art-sculptures.webp',
    pillClass: 'bg-black/65 backdrop-blur-sm border-white/[0.14] text-zinc-100',
    accentBorder: 'border-white/[0.09]',
    columnTint: 'bg-[#17181c]',
    headerBg: 'from-[#1d1e23] to-[#17181c]',
  },
  {
    id: 'mythology',
    name: 'Mythology',
    short: 'MYT',
    hex: '#9a84bd',
    artUrl: '/art/classic-art/art-mythology.webp',
    pillClass: 'bg-black/65 backdrop-blur-sm border-white/[0.14] text-zinc-100',
    accentBorder: 'border-white/[0.09]',
    columnTint: 'bg-[#17181c]',
    headerBg: 'from-[#1d1e23] to-[#17181c]',
  },
];

export const BET_SLOTS: Array<{
  id: BetSlotId;
  label: string;
  pts: number;
  zone: 'rare' | 'plentiful';
  matches: (n: number) => boolean;
}> = [
  { id: 'le1', label: '1−', pts: 5, zone: 'rare', matches: (n) => n <= 1 },
  { id: 'le2', label: '2−', pts: 3, zone: 'rare', matches: (n) => n <= 2 },
  { id: 'le3', label: '3−', pts: 2, zone: 'rare', matches: (n) => n <= 3 },
  { id: 'le4', label: '4−', pts: 1, zone: 'rare', matches: (n) => n <= 4 },
  { id: 'ge5', label: '5+', pts: 1, zone: 'plentiful', matches: (n) => n >= 5 },
  { id: 'ge6', label: '6+', pts: 2, zone: 'plentiful', matches: (n) => n >= 6 },
  { id: 'ge7', label: '7+', pts: 3, zone: 'plentiful', matches: (n) => n >= 7 },
  { id: 'ge8', label: '8+', pts: 5, zone: 'plentiful', matches: (n) => n >= 8 },
];

export const CHIP_PALETTE = ['#d46a74', '#5a9bd4', '#5ea88a', '#d4a259', '#9c7fd4'];

/** Ensures every seated player has an unmistakable, consistent chip color on the board. */
export function buildSeatColorMap(players: ClassicArtPlayerView[]): Map<string, string> {
  const map = new Map<string, string>();
  const used = new Set<string>();
  players.forEach((p, idx) => {
    const candidate = p.color?.trim().toLowerCase();
    let chosen = CHIP_PALETTE[idx % CHIP_PALETTE.length]!;
    if (candidate && candidate.startsWith('#') && !used.has(candidate)) {
      chosen = p.color;
    } else {
      const free = CHIP_PALETTE.find((hex) => !used.has(hex.toLowerCase()));
      if (free) chosen = free;
    }
    used.add(chosen.toLowerCase());
    map.set(p.id, chosen);
  });
  return map;
}

export function PredictionChip({
  avatar,
  name,
  color,
  isHighRisk,
  multiplier,
  isNew,
  outcomePts,
}: {
  avatar: string;
  name: string;
  color: string;
  isHighRisk: boolean;
  multiplier?: 1 | 2 | 3;
  isNew?: boolean;
  outcomePts?: number | null; // null = pending, >0 = won, 0 = missed
}) {
  const effectiveMult = multiplier ?? (isHighRisk ? 2 : 1);
  return (
    <div
      title={`${name}${
        effectiveMult === 3
          ? ' (2 tokens + High-Risk · 3×)'
          : effectiveMult === 2
            ? isHighRisk
              ? ' (1 token + High-Risk · 2×)'
              : ' (2 tokens Double Down · 2×)'
            : ' (1 token · 1×)'
      }${
        outcomePts !== undefined && outcomePts !== null
          ? outcomePts > 0
            ? ` · Won +${outcomePts}`
            : ' · Missed'
          : ''
      }`}
      style={{ backgroundColor: color }}
      className={`prediction-chip relative w-7 h-7 rounded-full border border-white/80 flex items-center justify-center shrink-0 transition-transform ${
        isNew ? 'ring-2 ring-[#e5dcc8]/80 animate-move-highlight' : ''
      } ${outcomePts === 0 ? 'opacity-40 grayscale-[45%]' : ''}`}
    >
      <span className="text-xs leading-none drop-shadow">{avatar}</span>

      {effectiveMult > 1 && (
        <span className="absolute -top-1.5 -right-1.5 px-1 rounded-full bg-[#f2ede2] text-[#141518] border border-black/25 font-mono font-bold text-[8px] leading-tight shadow-sm">
          {effectiveMult}×
        </span>
      )}

      {isNew && (
        <span className="absolute -bottom-1.5 -left-1.5 px-1 rounded bg-[#f2ede2] text-[#141518] font-mono font-bold text-[7px] leading-tight shadow-sm">
          NEW
        </span>
      )}

      {outcomePts !== undefined && outcomePts !== null && (
        <span
          className={`absolute -bottom-1.5 -right-1.5 px-1 rounded font-mono font-bold text-[8px] leading-tight border shadow-sm ${
            outcomePts > 0
              ? 'bg-emerald-600 text-white border-emerald-300/60'
              : 'bg-zinc-800 text-zinc-300 border-white/20'
          }`}
        >
          {outcomePts > 0 ? `+${outcomePts}` : '×'}
        </span>
      )}
    </div>
  );
}

export function getCardArtUrl(card: ArtCard, exhibition: (typeof EX_META)[number]): string {
  const slug =
    card.artSlug ??
    card.artUrl?.match(/^\/art\/classic-art\/works\/([^/]+)\.webp$/)?.[1];
  if (slug) return `/art/classic-art/works/${slug}.webp`;
  return card.value < 0 ? '/art/classic-art/art-critique.webp' : exhibition.artUrl;
}

export function getCardFocalClass(card: ArtCard): string {
  return card.focal === 'top' || card.exhibition === 'portraits' || card.exhibition === 'sculptures'
    ? 'object-top'
    : 'object-center';
}

export function MiniGalleryWall({
  cards,
  newCardIds,
  exhibition,
  onInspect,
}: {
  cards: ArtCard[];
  newCardIds: Set<string>;
  exhibition: (typeof EX_META)[number];
  onInspect?: (card: ArtCard) => void;
}) {
  const positives = cards.filter((c) => c.value > 0);
  const negatives = cards.filter((c) => c.value < 0);
  const cancelledPairs = Math.min(positives.length, negatives.length);

  if (cards.length === 0) {
    return (
      <div className="min-h-[50px] rounded-xl border border-dashed border-white/[0.08] bg-black/20 flex items-center justify-center px-2">
        <span className="text-[10px] text-zinc-500">No works hung</span>
      </div>
    );
  }

  return (
    <div className="min-h-[50px] rounded-xl bg-black/25 border border-white/[0.07] p-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {positives.map((c, idx) => {
          const isCancelled = idx < cancelledPairs;
          const isNew = newCardIds.has(c.id);
          const tooltip = `${c.title}${c.artist ? ` — ${c.artist}` : ''}${c.year ? ` (${c.year})` : ''} (+1)${
            isCancelled ? ' — Cancelled by Art on Loan' : ''
          }${isNew ? ' — Newly hung' : ''}`;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onInspect?.(c)}
              title={tooltip}
              className={`relative w-8 h-10 rounded-sm overflow-hidden border transition cursor-pointer hover:scale-110 hover:z-20 ${
                isNew
                  ? 'border-[#e5dcc8] ring-1 ring-[#e5dcc8]/80 animate-move-highlight z-10'
                  : isCancelled
                    ? 'border-rose-400/35 opacity-45'
                    : 'border-[#d4c5a9]/55 shadow-sm'
              }`}
            >
              <img
                src={getCardArtUrl(c, exhibition)}
                alt={c.title}
                loading="lazy"
                decoding="async"
                className={`w-full h-full object-cover ${getCardFocalClass(c)}`}
              />
              {isCancelled && (
                <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-rose-200">
                  <X className="w-3 h-3" />
                </div>
              )}
              {isNew && (
                <span className="absolute inset-x-0 bottom-0 bg-[#f2ede2] text-[#141518] text-[6px] font-bold text-center leading-tight">
                  NEW
                </span>
              )}
            </button>
          );
        })}

        {negatives.map((c) => {
          const isNew = newCardIds.has(c.id);
          const tooltip = `${c.title}${c.artist ? ` — ${c.artist}` : ''}${c.year ? ` (${c.year})` : ''} (Art on Loan −1)`;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onInspect?.(c)}
              title={tooltip}
              className={`relative w-8 h-10 rounded-sm overflow-hidden border flex items-center justify-center bg-[#1e1a1d] transition cursor-pointer hover:scale-110 hover:z-20 ${
                isNew
                  ? 'border-[#e5dcc8] ring-1 ring-[#e5dcc8]/80 animate-move-highlight z-10'
                  : 'border-rose-400/45 shadow-sm'
              }`}
            >
              <img
                src={getCardArtUrl(c, exhibition)}
                alt={c.title}
                loading="lazy"
                decoding="async"
                className={`w-full h-full object-cover ${getCardFocalClass(c)} sepia-[0.5] contrast-105 brightness-85`}
              />
              <span className="absolute top-0.5 right-0.5 px-0.5 rounded-sm bg-rose-700/95 text-white font-mono font-bold text-[7.5px] leading-none shadow">
                −1
              </span>
              {isNew && (
                <span className="absolute inset-x-0 bottom-0 bg-[#f2ede2] text-[#141518] text-[6px] font-bold text-center leading-tight">
                  NEW
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MuseumArtworkCard({
  card,
  selected,
  willBeDiscarded,
  disabled,
  exhibitedCards,
  handCards,
  hiddenCount,
  onClick,
  onHover,
  onInspect,
}: {
  card: ArtCard;
  selected?: boolean;
  willBeDiscarded?: boolean;
  disabled?: boolean;
  exhibitedCards: ArtCard[];
  handCards: ArtCard[];
  hiddenCount: number;
  onClick?: () => void;
  onHover?: (ex: ExhibitionId | null) => void;
  onInspect?: (card: ArtCard) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const meta = EX_META.find((e) => e.id === card.exhibition)!;
  const isCritique = card.value < 0;

  const exhibitedPos = exhibitedCards.filter((c) => c.value > 0).length;
  const exhibitedNeg = exhibitedCards.filter((c) => c.value < 0).length;
  const handPos = handCards.filter((c) => c.exhibition === card.exhibition && c.value > 0).length;
  const handNeg = handCards.filter((c) => c.exhibition === card.exhibition && c.value < 0).length;
  const unseenPos = Math.max(0, 11 - exhibitedPos - handPos);
  const unseenNeg = Math.max(0, 2 - exhibitedNeg - handNeg);

  const handleFlip = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    playChipPlace();
    setFlipped((f) => !f);
  };

  return (
    <div
      onContextMenu={handleFlip}
      onMouseEnter={() => onHover?.(card.exhibition)}
      onMouseLeave={() => onHover?.(null)}
      className={`card-3d-scene relative h-[228px] select-none ${
        !disabled ? 'hand-card-lift' : ''
      }`}
    >
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT: Archival Gallery Card Stock */}
        <div
          className={`card-3d-face rounded-xl overflow-hidden border flex flex-col shadow-md transition-all ${
            selected
              ? 'bg-[#f5f1e8] text-[#1c1a17] border-[#e5dcc8] ring-2 ring-[#e5dcc8] -translate-y-1 shadow-xl'
              : willBeDiscarded
                ? 'bg-[#1a181a] border-rose-400/35 text-zinc-300 opacity-65 grayscale-[35%]'
                : isCritique
                  ? 'bg-[#1e1a1d] border-rose-400/35 text-zinc-100'
                  : 'bg-[#f5f1e8] border-black/15 text-[#1c1a17]'
          }`}
        >
          <button
            type="button"
            disabled={disabled || !onClick}
            onClick={onClick}
            onFocus={() => onHover?.(card.exhibition)}
            onBlur={() => onHover?.(null)}
            className="w-full h-full text-left flex flex-col justify-between overflow-hidden disabled:opacity-80 cursor-pointer disabled:cursor-default focus:outline-none"
          >
            {/* Painting Window */}
            <div className="relative h-[138px] w-full overflow-hidden shrink-0 bg-[#141416] border-b border-black/10">
              <img
                src={getCardArtUrl(card, meta)}
                alt={card.title}
                loading="lazy"
                decoding="async"
                className={`w-full h-full object-cover ${getCardFocalClass(card)} ${
                  isCritique ? 'sepia-[0.55] contrast-105 brightness-85' : ''
                }`}
              />
              {isCritique && (
                <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-rose-950/50 pointer-events-none" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/25 pointer-events-none" />

              <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/65 backdrop-blur-sm border border-white/[0.12] text-[8.5px] font-medium text-zinc-100">
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: meta.hex }}
                  />
                  {meta.name}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono font-bold text-[10px] shadow-sm ${
                    isCritique
                      ? 'bg-rose-700/95 text-white'
                      : 'bg-black/65 backdrop-blur-sm border border-white/[0.12] text-emerald-300'
                  }`}
                >
                  {isCritique ? '−1' : '+1'}
                </span>
              </div>

              {isCritique && !selected && !willBeDiscarded && (
                <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-rose-900/90 border border-rose-300/35 text-[7.5px] font-mono font-semibold tracking-wider text-rose-100">
                  ART ON LOAN
                </span>
              )}
              {selected && (
                <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-[#f2ede2] text-[#141518] text-[9px] font-semibold shadow">
                  Selected ✓
                </span>
              )}
              {!selected && willBeDiscarded && (
                <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded bg-black/80 text-rose-200 border border-rose-400/35 text-[8.5px] font-medium">
                  Hidden Discard
                </span>
              )}
            </div>

            {/* Archival Placard Footer */}
            <div className="flex-1 px-2.5 py-2 flex flex-col justify-between pr-12 min-h-0">
              <div className="min-w-0">
                <div
                  className={`font-display font-semibold text-[11.5px] leading-snug line-clamp-2 ${
                    isCritique || willBeDiscarded ? 'text-zinc-100' : 'text-[#1c1a17]'
                  }`}
                >
                  {card.title}
                </div>
                <div
                  className={`text-[9.5px] mt-0.5 truncate ${
                    isCritique || willBeDiscarded ? 'text-zinc-400' : 'text-[#6c655c]'
                  }`}
                >
                  {card.artist
                    ? `${card.artist}${card.year ? ` · ${card.year}` : ''}`
                    : isCritique
                      ? 'Art on Loan (−1)'
                      : 'Exhibition Work (+1)'}
                </div>
              </div>
              <div
                className={`text-[9px] font-mono ${
                  isCritique || willBeDiscarded ? 'text-zinc-500' : 'text-[#878077]'
                }`}
              >
                Net {exhibitedPos - exhibitedNeg < 0 ? 0 : exhibitedPos - exhibitedNeg}
              </div>
            </div>
          </button>

          {/* Sibling utility buttons (Inspect + Flip) */}
          <div className="absolute bottom-1.5 right-1.5 z-10 flex items-center gap-1">
            {onInspect && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  playChipPlace();
                  onInspect(card);
                }}
                title="Inspect full masterpiece"
                aria-label={`Inspect ${card.title}`}
                className={`w-5 h-5 rounded-full flex items-center justify-center transition cursor-pointer ${
                  isCritique || willBeDiscarded
                    ? 'bg-white/[0.08] hover:bg-white/[0.18] text-zinc-200'
                    : 'bg-black/[0.08] hover:bg-black/[0.18] text-[#3a352f]'
                }`}
              >
                <Maximize2 className="w-2.5 h-2.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleFlip}
              title="Flip card for deck composition intel"
              aria-label={`Flip ${card.title}`}
              className={`w-5 h-5 rounded-full flex items-center justify-center transition cursor-pointer ${
                isCritique || willBeDiscarded
                  ? 'bg-white/[0.08] hover:bg-white/[0.18] text-zinc-200'
                  : 'bg-black/[0.08] hover:bg-black/[0.18] text-[#3a352f]'
              }`}
            >
              <RotateCw className="w-2.5 h-2.5" />
            </button>
          </div>
        </div>

        {/* BACK: Curator Catalog Card Counting Intel */}
        <div
          onClick={handleFlip}
          className="card-3d-back rounded-xl bg-[#16171b] text-zinc-100 border border-white/[0.12] p-3 flex flex-col shadow-xl cursor-pointer overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-1.5 shrink-0">
            <span className="inline-flex items-center gap-1.5 font-display font-semibold text-[11px] text-zinc-100 truncate">
              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: meta.hex }} />
              {meta.name}
            </span>
            <span className="font-mono text-[9.5px] text-zinc-400 shrink-0">11+ / 2−</span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto card-back-scroll py-2 space-y-1.5 text-[10px]">
            <div className="flex justify-between">
              <span className="text-zinc-400">In Gallery</span>
              <span className="font-mono font-medium text-emerald-300">
                +{exhibitedPos} / −{exhibitedNeg}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-zinc-400">In Your Hand</span>
              <span className="font-mono font-medium text-zinc-100">
                +{handPos} / −{handNeg}
              </span>
            </div>
            <div className="flex justify-between border-t border-white/[0.07] pt-1.5">
              <span className="text-zinc-400">Unseen (+{hiddenCount})</span>
              <span className="font-mono font-medium text-[#d4b982]">
                {unseenPos}+ / {unseenNeg}−
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[9px] text-zinc-500 pt-1.5 border-t border-white/[0.07] shrink-0">
            <span>Net min is 0</span>
            <span className="text-zinc-300 inline-flex items-center gap-1">
              Front <RotateCw className="w-2.5 h-2.5" />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MuseumArtworkLightbox({
  card,
  onClose,
}: {
  card: ArtCard | null;
  onClose: () => void;
}) {
  if (!card) return null;
  const meta = EX_META.find((e) => e.id === card.exhibition)!;
  const isCritique = card.value < 0;

  return (
    <Modal
      open
      onClose={onClose}
      ariaLabel={card.title}
      maxWidthClass="max-w-lg"
      backdropClassName="bg-black/85 backdrop-blur-sm"
      panelClassName="rounded-2xl bg-surface border border-white/[0.12] shadow-2xl overflow-hidden text-zinc-100"
    >
      <div className="relative bg-obsidian p-4 flex items-center justify-center max-h-[65vh]">
        <img
          src={getCardArtUrl(card, meta)}
          alt={card.title}
          decoding="async"
          className={`max-h-[58vh] w-auto max-w-full rounded-md border ${
            isCritique ? 'border-rose-400/40 sepia-[0.4]' : 'border-white/[0.12]'
          } object-contain shadow-2xl`}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close artwork viewer"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/65 hover:bg-white/15 text-zinc-200 border border-white/[0.15] flex items-center justify-center transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-5 py-4 bg-surface-elevated border-t border-white/[0.08] space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-white/[0.06] border border-white/[0.10] text-zinc-200">
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: meta.hex }} />
            {meta.name}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full font-mono font-semibold text-[10px] border ${
              isCritique
                ? 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
            }`}
          >
            {isCritique ? '−1 Art on Loan' : '+1 Artwork'}
          </span>
        </div>
        <h3 className="font-display font-bold text-lg text-zinc-50 leading-snug">
          {card.title}
        </h3>
        {(card.artist || card.year) && (
          <p className="text-sm text-zinc-400">
            {card.artist ?? 'Unknown Artist'}
            {card.year ? ` · ${card.year}` : ''}
          </p>
        )}
      </div>
    </Modal>
  );
}
