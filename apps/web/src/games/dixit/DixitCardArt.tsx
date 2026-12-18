import React, { useState } from 'react';
import { Maximize2, RotateCw, Sparkles } from 'lucide-react';

export interface DixitCardData {
  id: string;
  num: number;
  title: string;
  sky: string;
  motif: string;
  palette: [string, string, string];
  accent: string;
  seed: number;
}

const SKY_WASH: Record<string, string> = {
  twilight: 'from-black/15 via-transparent to-black/25',
  aurora: 'from-teal-950/15 via-transparent to-black/25',
  solar: 'from-amber-950/15 via-transparent to-black/25',
  storm: 'from-slate-950/20 via-transparent to-black/25',
  starfield: 'from-indigo-950/15 via-transparent to-black/25',
  dawn: 'from-rose-950/15 via-transparent to-black/25',
};

export function DixitCardArt({
  card,
  slotBadge,
  statusTag,
  selected = false,
  storytellerHalo = false,
  hintsEnabled = true,
  flippable = true,
  onClick,
  onZoom,
  disabled = false,
  className = '',
}: {
  card: DixitCardData;
  slotBadge?: string;
  statusTag?: string;
  selected?: boolean;
  storytellerHalo?: boolean;
  hintsEnabled?: boolean;
  flippable?: boolean;
  onClick?: () => void;
  onZoom?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const [flipped, setFlipped] = useState(false);

  const skyOverlay = SKY_WASH[card.sky] ?? SKY_WASH.twilight;
  const artSrc = /^dix-\d+$/.test(card.id)
    ? `/art/dixit/cards/${card.id}.webp`
    : `/art/dixit/motif-${card.motif}.webp`;

  const ringClass = storytellerHalo
    ? 'border-[#d4b982] ring-1 ring-[#f2ede2]/75 shadow-xl'
    : selected
      ? 'border-[#f2ede2] ring-1 ring-[#d4b982]/80 -translate-y-1.5 scale-[1.02] shadow-xl'
      : 'border-white/[0.16] hover:border-white/40';

  const cardFront = (
    <div
      className={`card-3d-face rounded-2xl overflow-hidden border bg-[#141519] ${ringClass} transition-all duration-200 shadow-lg`}
    >
      <button
        type="button"
        disabled={!onClick || disabled}
        onClick={onClick}
        className={`w-full h-full relative block text-left ${
          onClick && !disabled ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <img
          src={artSrc}
          alt={`Dreamscape card ${card.num}`}
          className="w-full h-full object-cover object-center pointer-events-none"
         loading="lazy" decoding="async"/>
        <div className={`absolute inset-0 bg-gradient-to-b ${skyOverlay} pointer-events-none`} />
        {/* Delicate archival inner frame */}
        <div className="absolute inset-[5px] rounded-xl border border-white/15 pointer-events-none" />

        {slotBadge && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/75 backdrop-blur-sm border border-white/20 text-[10px] font-semibold text-[#f2ede2] shadow">
            {slotBadge}
          </span>
        )}

        {statusTag && (
          <span className="absolute bottom-2 left-2 right-2 text-center px-2 py-0.5 rounded-full bg-black/80 backdrop-blur-sm border border-white/20 text-[10px] font-semibold text-[#f2ede2] shadow truncate">
            {statusTag}
          </span>
        )}
      </button>

      {/* Sibling action icons in top-right (never nested inside card button) */}
      <div className="absolute top-1.5 right-1.5 z-20 flex items-center gap-1">
        {onZoom && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onZoom();
            }}
            aria-label={`Inspect card ${card.num}`}
            title="Inspect full artwork"
            className="w-6 h-6 rounded-full bg-black/70 hover:bg-[#f2ede2] hover:text-[#121316] text-zinc-200 border border-white/20 flex items-center justify-center transition cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
        )}
        {flippable && hintsEnabled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFlipped(true);
            }}
            aria-label={`Flip Dixit card ${card.num} scoring guide`}
            title="Flip for scoring & clue sweet-spot tips"
            className="w-6 h-6 rounded-full bg-black/70 hover:bg-[#f2ede2] hover:text-[#121316] text-zinc-200 border border-white/20 flex items-center justify-center transition cursor-pointer"
          >
            <RotateCw className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );

  if (!flippable) {
    return (
      <div className={`relative aspect-[3/4] w-full ${className}`}>
        {cardFront}
      </div>
    );
  }

  return (
    <div className={`card-3d-scene relative aspect-[3/4] w-full select-none ${className}`}>
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {cardFront}

        {/* BACK FACE: Storyteller & Voting Scoring Guide */}
        <div
          onClick={() => setFlipped(false)}
          className="card-3d-face card-3d-back rounded-2xl border border-white/[0.16] bg-[#16181d] p-2.5 flex flex-col justify-between overflow-hidden shadow-xl cursor-pointer"
        >
          <div className="min-h-0">
            <div className="flex items-center justify-between gap-1 border-b border-white/[0.10] pb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#d4b982] flex items-center gap-1 truncate">
                <Sparkles className="w-3 h-3 shrink-0" />
                Dixit Rules
              </span>
              <RotateCw className="w-3 h-3 text-zinc-400 shrink-0" />
            </div>
            <ul className="mt-1.5 space-y-1 text-[9.5px] leading-snug text-zinc-300">
              <li>
                • <strong className="text-[#e6d2a2]">Sweet Spot (+3):</strong> Storyteller &amp;
                right guessers score +3 when SOME find it.
              </li>
              <li>
                • <strong className="text-[#e8c6ca]">All / None (0):</strong> Too easy or vague gives
                Storyteller 0 &amp; others +2.
              </li>
              <li>
                • <strong className="text-[#c2dce8]">Decoy (+1):</strong> Earn +1 per vote your decoy
                lures!
              </li>
            </ul>
          </div>
          <div className="text-[8.5px] text-center uppercase tracking-widest text-zinc-500 border-t border-white/[0.08] pt-1 shrink-0">
            Tap to return
          </div>
        </div>
      </div>
    </div>
  );
}
