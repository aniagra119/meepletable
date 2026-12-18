import React, { useState } from 'react';
import { playChipPlace } from '../../lib/sound';

export type ExhibitionId = 'portraits' | 'landscapes' | 'still_life' | 'sculptures' | 'mythology';
export type BetSlotId = 'le2' | 'eq3' | 'eq4' | 'eq5' | 'eq6' | 'eq7' | 'ge8';

export interface ArtCard {
  id: string;
  exhibition: ExhibitionId;
  value: 1 | -1;
  title: string;
}

export interface PlacedBet {
  playerId: string;
  exhibition: ExhibitionId;
  slotId: BetSlotId;
  isHighRisk: boolean;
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
}

export type ClassicArtAction =
  | { type: 'PLACE_HIGH_RISK'; exhibition: ExhibitionId; slotId: BetSlotId }
  | { type: 'SKIP_HIGH_RISK' }
  | { type: 'PLAY_TURN'; cardIds: string[]; bet?: { exhibition: ExhibitionId; slotId: BetSlotId } }
  | { type: 'NEXT_SEASON' };

export const EX_META: Array<{
  id: ExhibitionId;
  name: string;
  artUrl: string;
  pillClass: string;
  accentBorder: string;
}> = [
  {
    id: 'portraits',
    name: 'Portraits',
    artUrl: '/art/classic-art/art-portraits.webp',
    pillClass: 'bg-rose-950/75 border-rose-400/50 text-rose-100',
    accentBorder: 'border-rose-400/45',
  },
  {
    id: 'landscapes',
    name: 'Landscapes',
    artUrl: '/art/classic-art/art-landscapes.webp',
    pillClass: 'bg-emerald-950/75 border-emerald-400/50 text-emerald-100',
    accentBorder: 'border-emerald-400/45',
  },
  {
    id: 'still_life',
    name: 'Still Life',
    artUrl: '/art/classic-art/art-still-life.webp',
    pillClass: 'bg-amber-950/75 border-amber-400/50 text-amber-100',
    accentBorder: 'border-amber-400/45',
  },
  {
    id: 'sculptures',
    name: 'Sculptures',
    artUrl: '/art/classic-art/art-sculptures.webp',
    pillClass: 'bg-cyan-950/75 border-cyan-400/50 text-cyan-100',
    accentBorder: 'border-cyan-400/45',
  },
  {
    id: 'mythology',
    name: 'Mythology',
    artUrl: '/art/classic-art/art-mythology.webp',
    pillClass: 'bg-violet-950/75 border-violet-400/50 text-violet-100',
    accentBorder: 'border-violet-400/45',
  },
];

export const BET_SLOTS: Array<{
  id: BetSlotId;
  label: string;
  pts: number;
  matches: (n: number) => boolean;
}> = [
  { id: 'le2', label: '≤2', pts: 6, matches: (n) => n <= 2 },
  { id: 'eq3', label: '3', pts: 4, matches: (n) => n === 3 },
  { id: 'eq4', label: '4', pts: 2, matches: (n) => n === 4 },
  { id: 'eq5', label: '5', pts: 2, matches: (n) => n === 5 },
  { id: 'eq6', label: '6', pts: 3, matches: (n) => n === 6 },
  { id: 'eq7', label: '7', pts: 5, matches: (n) => n === 7 },
  { id: 'ge8', label: '≥8', pts: 7, matches: (n) => n >= 8 },
];

export function MuseumArtworkCard({
  card,
  selected,
  disabled,
  exhibitedCards,
  handCards,
  hiddenCount,
  onClick,
}: {
  card: ArtCard;
  selected?: boolean;
  disabled?: boolean;
  exhibitedCards: ArtCard[];
  handCards: ArtCard[];
  hiddenCount: number;
  onClick?: () => void;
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
      className={`card-3d-scene relative h-[168px] select-none ${
        !disabled ? 'hand-card-lift' : ''
      }`}
    >
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT: Framed Classical Oil Painting */}
        <div
          className={`card-3d-face rounded-2xl overflow-hidden border-2 flex flex-col shadow-lg ${
            selected
              ? 'bg-[#2a1520] border-amber-300 ring-3 ring-amber-400/60'
              : isCritique
                ? 'bg-[#260e16] border-rose-400/75 text-rose-50'
                : 'bg-[#f6eedb] border-[#d3b37a] text-[#21170e]'
          }`}
        >
          <button
            type="button"
            disabled={disabled || !onClick}
            onClick={onClick}
            className="w-full h-full text-left flex flex-col justify-between overflow-hidden disabled:opacity-75 cursor-pointer disabled:cursor-default focus:outline-none"
          >
            {/* Oil Painting Window */}
            <div className="relative h-[88px] w-full overflow-hidden shrink-0 border-b border-[#c29b59]/50">
              <img
                src={isCritique ? '/art/classic-art/art-critique.webp' : meta.artUrl}
                alt={card.title}
                loading="lazy"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />
              <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1">
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold border shadow ${meta.pillClass}`}
                >
                  {meta.name}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono font-black text-[11px] shadow ${
                    isCritique
                      ? 'bg-rose-600 text-white border border-rose-300'
                      : 'bg-emerald-700 text-white border border-emerald-300'
                  }`}
                >
                  {isCritique ? '−1' : '+1'}
                </span>
              </div>
              {selected && (
                <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-full bg-amber-300 text-[#221405] text-[9.5px] font-extrabold shadow">
                  Selected ✓
                </span>
              )}
            </div>

            {/* Frame Brass Plaque Footer */}
            <div className="flex-1 px-2.5 py-1.5 flex flex-col justify-between pr-7">
              <div>
                <div
                  className={`font-display font-bold text-xs leading-tight truncate ${
                    selected || isCritique ? 'text-amber-50' : 'text-[#21170e]'
                  }`}
                >
                  {card.title}
                </div>
                <div
                  className={`text-[10px] mt-0.5 ${
                    selected || isCritique ? 'text-rose-200/85' : 'text-[#6c5840]'
                  }`}
                >
                  {isCritique ? 'Critique (−1 Net)' : 'Exhibition Work (+1 Net)'}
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

          <button
            type="button"
            onClick={handleFlip}
            title="Flip card for deck composition intel"
            aria-label={`Flip ${card.title}`}
            className="absolute bottom-1.5 right-1.5 z-10 w-5 h-5 rounded-full bg-black/25 hover:bg-black/45 text-white flex items-center justify-center text-[10px] font-bold transition"
          >
            ↻
          </button>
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
