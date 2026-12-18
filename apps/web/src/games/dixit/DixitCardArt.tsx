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
  twilight: 'from-indigo-950/35 via-transparent to-purple-950/45',
  aurora: 'from-teal-950/30 via-emerald-900/10 to-indigo-950/40',
  solar: 'from-amber-900/25 via-transparent to-orange-950/40',
  storm: 'from-slate-900/40 via-transparent to-rose-950/40',
  starfield: 'from-blue-950/35 via-transparent to-violet-950/45',
  dawn: 'from-rose-900/25 via-transparent to-amber-950/40',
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
  const mirrored = card.seed % 2 === 1;
  const artSrc = `/art/dixit/motif-${card.motif}.webp`;

  const ringClass = storytellerHalo
    ? 'border-amber-300 ring-2 ring-amber-300/85 shadow-[0_0_24px_rgba(251,191,36,0.5)]'
    : selected
      ? 'border-amber-300 ring-2 ring-amber-400 -translate-y-1.5 scale-[1.02] shadow-[0_14px_26px_rgba(168,85,247,0.45)]'
      : 'border-[#e8cc8c]/45 hover:border-[#f6dca0]/80';

  const cardFront = (
    <div
      className={`card-3d-face rounded-2xl overflow-hidden border-2 bg-[#120822] ${ringClass} transition-all duration-200 shadow-xl`}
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
          className={`w-full h-full object-cover object-center pointer-events-none ${
            mirrored ? '-scale-x-100' : ''
          }`}
        />
        <div className={`absolute inset-0 bg-gradient-to-b ${skyOverlay} pointer-events-none`} />
        {/* Delicate Art Nouveau inner gold border */}
        <div className="absolute inset-[5px] rounded-xl border border-[#f5d88f]/35 pointer-events-none" />

        {slotBadge && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur-sm border border-amber-300/45 text-[10px] font-black text-amber-200 shadow">
            {slotBadge}
          </span>
        )}

        {statusTag && (
          <span className="absolute bottom-2 left-2 right-2 text-center px-2 py-0.5 rounded-full bg-black/75 backdrop-blur-sm border border-amber-300/50 text-[10px] font-black text-amber-200 shadow truncate">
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
            className="w-6 h-6 rounded-full bg-black/70 hover:bg-purple-400 hover:text-slate-950 text-amber-100 border border-white/20 flex items-center justify-center transition"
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
            className="w-6 h-6 rounded-full bg-black/70 hover:bg-amber-400 hover:text-slate-950 text-amber-200 border border-white/20 flex items-center justify-center transition"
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
          className="card-3d-face card-3d-back rounded-2xl border-2 border-amber-300/75 bg-gradient-to-b from-[#23103c] via-[#150826] to-[#0a0414] p-2.5 flex flex-col justify-between overflow-hidden shadow-xl cursor-pointer"
        >
          <div className="min-h-0">
            <div className="flex items-center justify-between gap-1 border-b border-amber-200/20 pb-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1 truncate">
                <Sparkles className="w-3 h-3 shrink-0" />
                Dixit Rules
              </span>
              <RotateCw className="w-3 h-3 text-amber-300/80 shrink-0" />
            </div>
            <ul className="mt-1.5 space-y-1 text-[9.5px] leading-snug text-purple-100/90">
              <li>
                • <strong className="text-amber-200">Sweet Spot (+3):</strong> Storyteller &amp;
                right guessers score +3 when SOME find it.
              </li>
              <li>
                • <strong className="text-rose-200">All / None (0):</strong> Too easy or vague gives
                Storyteller 0 &amp; others +2.
              </li>
              <li>
                • <strong className="text-cyan-200">Decoy (+1):</strong> Earn +1 per vote your decoy
                lures!
              </li>
            </ul>
          </div>
          <div className="text-[8.5px] text-center uppercase tracking-widest text-amber-300/70 border-t border-white/10 pt-1 shrink-0">
            Tap to return
          </div>
        </div>
      </div>
    </div>
  );
}
