import React, { useEffect, useState } from 'react';
import { playChipPlace } from '../../lib/sound';

export type ExhibitionId = 'portraits' | 'landscapes' | 'still_life' | 'sculptures' | 'mythology';
export type BetSlotId = 'le2' | 'eq3' | 'eq4' | 'eq5' | 'eq6' | 'eq7' | 'ge8';

export interface ArtCard {
  id: string;
  exhibition: ExhibitionId;
  value: 1 | -1;
  title: string;
  artist?: string;
  year?: string;
  artUrl?: string;
  focal?: 'top' | 'center';
}

export interface PlacedBet {
  playerId: string;
  exhibition: ExhibitionId;
  slotId: BetSlotId;
  isHighRisk: boolean;
  multiplier?: 1 | 2 | 3;
}

export interface ClassicArtMoveRecord {
  id: number;
  seasonNumber: number;
  playerId: string;
  playerName: string;
  playerAvatar: string;
  playerColor: string;
  kind: 'PLACE_HIGH_RISK' | 'SKIP_HIGH_RISK' | 'PLAY_TURN' | 'NEXT_SEASON';
  cardsPlayed: Array<{ id: string; exhibition: ExhibitionId; value: 1 | -1; title: string }>;
  betPlaced: {
    exhibition: ExhibitionId;
    slotId: BetSlotId;
    isHighRisk: boolean;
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
  prestige: number;
  lastSeasonDelta: number;
}

export interface ClassicArtView {
  players: ClassicArtPlayerView[];
  seasonNumber: number;
  totalSeasons: number;
  turnIndex: number;
  currentPlayerId: string | null;
  activePlayerIds: string[];
  phase: 'HIGH_RISK_BET' | 'SEASON_PLAY' | 'SEASON_SUMMARY' | 'GAME_OVER';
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
    hex: '#f43f5e',
    artUrl: '/art/classic-art/art-portraits.webp',
    pillClass: 'bg-rose-950/85 border-rose-400/60 text-rose-100',
    accentBorder: 'border-rose-400/50',
    columnTint: 'bg-rose-950/20',
    headerBg: 'from-rose-950/90 via-rose-900/45 to-[#1b0c15]',
  },
  {
    id: 'landscapes',
    name: 'Landscapes',
    short: 'LAN',
    hex: '#10b981',
    artUrl: '/art/classic-art/art-landscapes.webp',
    pillClass: 'bg-emerald-950/85 border-emerald-400/60 text-emerald-100',
    accentBorder: 'border-emerald-400/50',
    columnTint: 'bg-emerald-950/20',
    headerBg: 'from-emerald-950/90 via-emerald-900/45 to-[#121917]',
  },
  {
    id: 'still_life',
    name: 'Still Life',
    short: 'STL',
    hex: '#f59e0b',
    artUrl: '/art/classic-art/art-still-life.webp',
    pillClass: 'bg-amber-950/85 border-amber-400/60 text-amber-100',
    accentBorder: 'border-amber-400/50',
    columnTint: 'bg-amber-950/20',
    headerBg: 'from-amber-950/90 via-amber-900/45 to-[#1c140c]',
  },
  {
    id: 'sculptures',
    name: 'Sculptures',
    short: 'SCU',
    hex: '#06b6d4',
    artUrl: '/art/classic-art/art-sculptures.webp',
    pillClass: 'bg-cyan-950/85 border-cyan-400/60 text-cyan-100',
    accentBorder: 'border-cyan-400/50',
    columnTint: 'bg-cyan-950/20',
    headerBg: 'from-cyan-950/90 via-cyan-900/45 to-[#0d1920]',
  },
  {
    id: 'mythology',
    name: 'Mythology',
    short: 'MYT',
    hex: '#8b5cf6',
    artUrl: '/art/classic-art/art-mythology.webp',
    pillClass: 'bg-violet-950/85 border-violet-400/60 text-violet-100',
    accentBorder: 'border-violet-400/50',
    columnTint: 'bg-violet-950/20',
    headerBg: 'from-violet-950/90 via-violet-900/45 to-[#160f24]',
  },
];

export const BET_SLOTS: Array<{
  id: BetSlotId;
  label: string;
  pts: number;
  zone: 'rare' | 'plentiful';
  matches: (n: number) => boolean;
}> = [
  { id: 'le2', label: '≤2', pts: 6, zone: 'rare', matches: (n) => n <= 2 },
  { id: 'eq3', label: '3', pts: 4, zone: 'rare', matches: (n) => n === 3 },
  { id: 'eq4', label: '4', pts: 2, zone: 'rare', matches: (n) => n === 4 },
  { id: 'eq5', label: '5', pts: 2, zone: 'plentiful', matches: (n) => n === 5 },
  { id: 'eq6', label: '6', pts: 3, zone: 'plentiful', matches: (n) => n === 6 },
  { id: 'eq7', label: '7', pts: 5, zone: 'plentiful', matches: (n) => n === 7 },
  { id: 'ge8', label: '≥8', pts: 7, zone: 'plentiful', matches: (n) => n >= 8 },
];

export const CHIP_PALETTE = ['#e11d48', '#0284c7', '#10b981', '#f59e0b', '#8b5cf6'];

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
          ? ' (3× Triple Bet)'
          : effectiveMult === 2
            ? isHighRisk
              ? ' (2× High-Risk)'
              : ' (2× Double Chip)'
            : ''
      }${
        outcomePts !== undefined && outcomePts !== null
          ? outcomePts > 0
            ? ` · Won +${outcomePts}★`
            : ' · Missed'
          : ''
      }`}
      style={{ backgroundColor: color }}
      className={`prediction-chip relative w-8 h-8 rounded-full border-2 border-dashed border-white/85 flex items-center justify-center shrink-0 transition-transform ${
        isNew ? 'ring-2 ring-amber-300 animate-move-highlight scale-105' : ''
      } ${outcomePts === 0 ? 'opacity-45 grayscale-[35%]' : ''}`}
    >
      <span className="text-sm leading-none drop-shadow">{avatar}</span>

      {effectiveMult > 1 && (
        <span
          className={`absolute -top-1.5 -right-1.5 px-1 py-0.2 rounded-full border border-amber-950 font-mono font-black text-[8px] leading-tight shadow ${
            effectiveMult === 3
              ? 'bg-gradient-to-r from-amber-300 to-yellow-200 text-[#221405] ring-1 ring-amber-200'
              : 'bg-amber-300 text-[#221405]'
          }`}
        >
          {effectiveMult}×
        </span>
      )}

      {isNew && (
        <span className="absolute -bottom-1.5 -left-1.5 px-1 rounded bg-amber-400 text-[#221405] font-mono font-black text-[7.5px] leading-tight shadow">
          NEW
        </span>
      )}

      {outcomePts !== undefined && outcomePts !== null && (
        <span
          className={`absolute -bottom-1.5 -right-1.5 px-1 rounded font-mono font-black text-[8px] leading-tight border shadow ${
            outcomePts > 0
              ? 'bg-emerald-500 text-white border-emerald-200'
              : 'bg-rose-700 text-white border-rose-300'
          }`}
        >
          {outcomePts > 0 ? `+${outcomePts}` : '✗'}
        </span>
      )}
    </div>
  );
}

export function getCardArtUrl(card: ArtCard, exhibition: (typeof EX_META)[number]): string {
  return card.artUrl ?? (card.value < 0 ? '/art/classic-art/art-critique.webp' : exhibition.artUrl);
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
      <div className="min-h-[48px] rounded-xl border border-dashed border-white/15 bg-black/25 flex items-center justify-center px-2">
        <span className="text-[10px] text-amber-100/45 italic">No art hung yet</span>
      </div>
    );
  }

  return (
    <div className="min-h-[48px] rounded-xl bg-black/30 border border-white/10 p-1.5 space-y-1">
      <div className="flex flex-wrap items-center gap-1.5">
        {positives.map((c, idx) => {
          const isCancelled = idx < cancelledPairs;
          const isNew = newCardIds.has(c.id);
          const tooltip = `${c.title}${c.artist ? ` — ${c.artist}` : ''}${c.year ? ` (${c.year})` : ''} (+1)${
            isCancelled ? ' — Cancelled by Critique' : ''
          }${isNew ? ' — Newly hung!' : ''}`;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onInspect?.(c)}
              title={tooltip}
              className={`relative w-8 h-10 rounded overflow-hidden border transition cursor-pointer hover:scale-110 hover:z-20 ${
                isNew
                  ? 'border-amber-300 ring-2 ring-amber-300/80 animate-move-highlight z-10'
                  : isCancelled
                    ? 'border-rose-400/50 opacity-50'
                    : 'border-[#d3b37a]/90 shadow-sm'
              }`}
            >
              <img
                src={getCardArtUrl(c, exhibition)}
                alt={c.title}
                loading="lazy"
                className={`w-full h-full object-cover ${getCardFocalClass(c)}`}
               decoding="async"/>
              {isCancelled && (
                <div className="absolute inset-0 bg-rose-950/65 flex items-center justify-center text-[11px] font-black text-rose-200">
                  ✕
                </div>
              )}
              {isNew && (
                <span className="absolute inset-x-0 bottom-0 bg-amber-400 text-[#221405] text-[6.5px] font-black text-center leading-tight">
                  NEW
                </span>
              )}
            </button>
          );
        })}

        {negatives.map((c) => {
          const isNew = newCardIds.has(c.id);
          const tooltip = `${c.title}${c.artist ? ` — ${c.artist}` : ''}${c.year ? ` (${c.year})` : ''} (Critique −1)`;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onInspect?.(c)}
              title={tooltip}
              className={`relative w-8 h-10 rounded overflow-hidden border flex items-center justify-center bg-[#2a0c14] transition cursor-pointer hover:scale-110 hover:z-20 ${
                isNew
                  ? 'border-amber-300 ring-2 ring-amber-300/80 animate-move-highlight z-10'
                  : 'border-rose-400/85 shadow-sm'
              }`}
            >
              <img
                src={getCardArtUrl(c, exhibition)}
                alt={c.title}
                loading="lazy"
                className={`w-full h-full object-cover ${getCardFocalClass(c)} sepia-[0.55] contrast-110 brightness-90`}
               decoding="async"/>
              <div className="absolute inset-0 bg-rose-950/35 pointer-events-none" />
              <span className="absolute top-0.5 right-0.5 px-0.5 rounded bg-rose-600 text-white font-mono font-black text-[7.5px] leading-none shadow">
                −1
              </span>
              {isNew && (
                <span className="absolute inset-x-0 bottom-0 bg-amber-400 text-[#221405] text-[6.5px] font-black text-center leading-tight">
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
      className={`card-3d-scene relative h-[224px] select-none ${
        !disabled ? 'hand-card-lift' : ''
      }`}
    >
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT: Framed Classical Masterpiece */}
        <div
          className={`card-3d-face rounded-2xl overflow-hidden border-2 flex flex-col shadow-lg ${
            selected
              ? 'bg-[#2a1520] border-amber-300 ring-3 ring-amber-400/65'
              : willBeDiscarded
                ? 'bg-[#1c1018] border-rose-400/60 text-rose-100 opacity-70 grayscale-[30%]'
                : isCritique
                  ? 'bg-[#260e16] border-rose-400/80 text-rose-50'
                  : 'bg-[#f6eedb] border-[#d3b37a] text-[#21170e]'
          }`}
        >
          <button
            type="button"
            disabled={disabled || !onClick}
            onClick={onClick}
            onFocus={() => onHover?.(card.exhibition)}
            onBlur={() => onHover?.(null)}
            className="w-full h-full text-left flex flex-col justify-between overflow-hidden disabled:opacity-75 cursor-pointer disabled:cursor-default focus:outline-none"
          >
            {/* Gilded Painting Window */}
            <div className="relative h-[136px] w-full overflow-hidden shrink-0 border-b border-[#c29b59]/60 bg-[#160c10]">
              <img
                src={getCardArtUrl(card, meta)}
                alt={card.title}
                loading="lazy"
                className={`w-full h-full object-cover ${getCardFocalClass(card)} ${
                  isCritique ? 'sepia-[0.55] contrast-110 brightness-90' : ''
                }`}
               decoding="async"/>
              {/* Inset gilded gallery frame line */}
              <div
                className={`absolute inset-1 rounded-lg border pointer-events-none ${
                  isCritique ? 'border-rose-400/45' : 'border-amber-200/45'
                }`}
              />
              {isCritique && (
                <div className="absolute inset-0 bg-gradient-to-b from-rose-950/35 via-rose-900/15 to-rose-950/55 pointer-events-none" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/20 pointer-events-none" />

              <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1">
                <span
                  className={`px-1.5 py-0.5 rounded text-[8.5px] font-bold border shadow ${meta.pillClass}`}
                >
                  {meta.name}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono font-black text-[10.5px] shadow ${
                    isCritique
                      ? 'bg-rose-600 text-white border border-rose-300'
                      : 'bg-emerald-700 text-white border border-emerald-300'
                  }`}
                >
                  {isCritique ? '−1' : '+1'}
                </span>
              </div>

              {isCritique && !selected && !willBeDiscarded && (
                <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-rose-900/95 border border-rose-300/70 text-[8.5px] font-mono font-black tracking-wider text-rose-100 shadow">
                  CRITIQUE
                </span>
              )}
              {selected && (
                <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-amber-300 text-[#221405] text-[9.5px] font-extrabold shadow">
                  Hang Card ✓
                </span>
              )}
              {!selected && willBeDiscarded && (
                <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-rose-900/95 text-rose-100 border border-rose-300/60 text-[9px] font-extrabold shadow">
                  DISCARDED (HIDDEN)
                </span>
              )}
            </div>

            {/* Frame Brass Plaque Footer */}
            <div className="flex-1 px-2.5 py-1.5 flex flex-col justify-between pr-12 min-h-0">
              <div className="min-w-0">
                <div
                  className={`font-display font-bold text-[11.5px] leading-snug line-clamp-2 ${
                    selected || isCritique ? 'text-amber-50' : 'text-[#21170e]'
                  }`}
                >
                  {card.title}
                </div>
                <div
                  className={`text-[9.5px] mt-0.5 truncate ${
                    selected || isCritique ? 'text-rose-200/85' : 'text-[#6c5840]'
                  }`}
                >
                  {card.artist
                    ? `${card.artist}${card.year ? ` · ${card.year}` : ''}`
                    : isCritique
                      ? 'Critique (−1 Net)'
                      : 'Exhibition Work (+1 Net)'}
                </div>
              </div>
              <div
                className={`text-[9px] font-mono ${
                  selected || isCritique ? 'text-amber-200/75' : 'text-[#876f53]'
                }`}
              >
                Gallery Net: {exhibitedPos - exhibitedNeg < 0 ? 0 : exhibitedPos - exhibitedNeg}
              </div>
            </div>
          </button>

          {/* Sibling card utility buttons (Inspect + Flip) */}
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
                className="w-5 h-5 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center text-[10px] transition cursor-pointer"
              >
                🔍
              </button>
            )}
            <button
              type="button"
              onClick={handleFlip}
              title="Flip card for deck composition intel"
              aria-label={`Flip ${card.title}`}
              className="w-5 h-5 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center text-[10px] font-bold transition cursor-pointer"
            >
              ↻
            </button>
          </div>
        </div>

        {/* BACK: Curator Catalog Card Counting Intel */}
        <div
          onClick={handleFlip}
          className="card-3d-back rounded-2xl bg-[#1a0d16] text-[#f6eedb] border-2 border-[#c99e56] p-2.5 flex flex-col justify-between shadow-xl cursor-pointer overflow-hidden"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between border-b border-amber-300/20 pb-1">
              <span className="font-display font-bold text-[11px] text-amber-300 truncate">
                {meta.name} Catalog
              </span>
              <span className="font-mono text-[9.5px] text-amber-100/70">11+ / 2−</span>
            </div>

            <div className="space-y-1 text-[10px]">
              <div className="flex justify-between">
                <span className="text-amber-100/75">In Gallery:</span>
                <span className="font-mono font-bold text-emerald-300">
                  +{exhibitedPos} / −{exhibitedNeg}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-amber-100/75">In Your Hand:</span>
                <span className="font-mono font-bold text-amber-200">
                  +{handPos} / −{handNeg}
                </span>
              </div>
              <div className="flex justify-between border-t border-amber-300/15 pt-1">
                <span className="text-amber-100/75">Unseen (Rivals+{hiddenCount}):</span>
                <span className="font-mono font-bold text-pink-200">
                  {unseenPos}+ / {unseenNeg}−
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[9px] text-amber-200/75 pt-1 border-t border-amber-300/20">
            <span>Net min is 0</span>
            <span className="font-bold text-amber-200">Front ↻</span>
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
  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, onClose]);

  if (!card) return null;
  const meta = EX_META.find((e) => e.id === card.exhibition)!;
  const isCritique = card.value < 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={card.title}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-[#160b12] border-2 border-[#d3b37a] shadow-2xl overflow-hidden text-amber-50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative bg-[#0c0609] p-3 flex items-center justify-center max-h-[65vh]">
          <img
            src={getCardArtUrl(card, meta)}
            alt={card.title}
            className={`max-h-[58vh] w-auto max-w-full rounded-lg border-2 ${
              isCritique ? 'border-rose-400/70 sepia-[0.4]' : 'border-[#d3b37a]/85'
            } object-contain shadow-xl`}
           decoding="async"/>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close artwork viewer"
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/70 hover:bg-amber-300 hover:text-[#221405] text-amber-100 border border-amber-200/40 font-bold text-sm flex items-center justify-center transition cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="px-5 py-4 bg-gradient-to-b from-[#23111c] to-[#160b12] border-t border-amber-300/25 space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${meta.pillClass}`}>
              {meta.name}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full font-mono font-black text-[10.5px] border ${
                isCritique
                  ? 'bg-rose-700/90 border-rose-300/70 text-white'
                  : 'bg-emerald-700/90 border-emerald-300/70 text-white'
              }`}
            >
              {isCritique ? '−1 Critique' : '+1 Masterpiece'}
            </span>
          </div>
          <h3 className="font-display font-bold text-lg text-amber-50 leading-snug">
            {card.title}
          </h3>
          {(card.artist || card.year) && (
            <p className="text-sm text-amber-200/85">
              {card.artist ?? 'Unknown Artist'}
              {card.year ? ` · ${card.year}` : ''}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
