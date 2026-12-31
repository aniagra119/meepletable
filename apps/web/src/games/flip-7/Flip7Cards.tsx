import React, { useState } from 'react';
import { RotateCw, Shield, Snowflake, Sparkles, Zap } from 'lucide-react';

export type Flip7ActionKind = 'freeze' | 'flip_three' | 'second_chance';
export type Flip7ModifierKind = 'plus_2' | 'plus_4' | 'plus_6' | 'plus_8' | 'plus_10' | 'times_2';

export type Flip7Card =
  | { id: string; kind: 'number'; value: number; label: string }
  | { id: string; kind: 'modifier'; mod: Flip7ModifierKind; label: string; amount: number }
  | { id: string; kind: 'action'; action: Flip7ActionKind; label: string };

const NUMBER_COLORS: Record<number, string> = {
  0: 'from-zinc-700 to-zinc-900 border-zinc-400/50 text-zinc-100',
  1: 'from-slate-600 to-slate-800 border-slate-300/50 text-white',
  2: 'from-cyan-700 to-cyan-950 border-cyan-300/50 text-cyan-50',
  3: 'from-sky-700 to-sky-950 border-sky-300/50 text-sky-50',
  4: 'from-teal-700 to-teal-950 border-teal-300/50 text-teal-50',
  5: 'from-emerald-700 to-emerald-950 border-emerald-300/50 text-emerald-50',
  6: 'from-lime-700 to-emerald-950 border-lime-300/50 text-lime-50',
  7: 'from-amber-600 to-amber-950 border-amber-300/60 text-amber-50',
  8: 'from-orange-600 to-orange-950 border-orange-300/60 text-orange-50',
  9: 'from-rose-600 to-rose-950 border-rose-300/60 text-rose-50',
  10: 'from-pink-600 to-pink-950 border-pink-300/60 text-pink-50',
  11: 'from-purple-600 to-purple-950 border-purple-300/60 text-purple-50',
  12: 'from-indigo-600 to-violet-950 border-indigo-200/70 text-indigo-50',
};

export function Flip7CardTile({
  card,
  flippable = true,
  compact = false,
}: {
  card: Flip7Card;
  flippable?: boolean;
  compact?: boolean;
}) {
  const [flipped, setFlipped] = useState(false);
  const dims = compact ? 'w-[54px] h-[74px]' : 'w-[72px] h-[98px] sm:w-[82px] sm:h-[112px]';

  const colorCls =
    card.kind === 'number'
      ? (NUMBER_COLORS[card.value] ?? NUMBER_COLORS[0]!)
      : card.kind === 'modifier'
        ? 'from-amber-400/25 via-amber-700/30 to-stone-950 border-amber-300/70 text-amber-100'
        : card.action === 'freeze'
          ? 'from-sky-400/30 to-slate-950 border-sky-300/70 text-sky-100'
          : card.action === 'second_chance'
            ? 'from-emerald-400/30 to-slate-950 border-emerald-300/70 text-emerald-100'
            : 'from-rose-500/30 to-slate-950 border-rose-300/70 text-rose-100';

  const front = (
    <div
      className={`card-3d-face rounded-xl border bg-gradient-to-b ${colorCls} shadow-lg flex flex-col items-center justify-center p-1.5 relative overflow-hidden`}
    >
      {flippable && !compact && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setFlipped(true);
          }}
          aria-label={`Flip ${card.label} rules`}
          className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/50 hover:bg-[#f2ede2] hover:text-[#121316] text-zinc-200 border border-white/20 flex items-center justify-center cursor-pointer"
        >
          <RotateCw className="w-2.5 h-2.5" />
        </button>
      )}
      {card.kind === 'number' ? (
        <>
          <span className={`font-display font-black leading-none ${compact ? 'text-2xl' : 'text-3xl sm:text-4xl'}`}>
            {card.value}
          </span>
          {!compact && (
            <span className="text-[8px] font-bold uppercase tracking-wider opacity-75 mt-1">
              {card.value === 0 ? '1 in deck' : `${card.value} in deck`}
            </span>
          )}
        </>
      ) : card.kind === 'modifier' ? (
        <>
          <Sparkles className={`${compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} text-amber-300 mb-0.5`} />
          <span className={`font-display font-black leading-none ${compact ? 'text-base' : 'text-xl'}`}>
            {card.label}
          </span>
        </>
      ) : (
        <>
          {card.action === 'freeze' ? (
            <Snowflake className="w-5 h-5 text-sky-200 mb-0.5" />
          ) : card.action === 'second_chance' ? (
            <Shield className="w-5 h-5 text-emerald-200 mb-0.5" />
          ) : (
            <Zap className="w-5 h-5 text-rose-200 mb-0.5" />
          )}
          <span className="text-[9px] font-black uppercase text-center leading-tight">
            {card.label}
          </span>
        </>
      )}
    </div>
  );

  if (!flippable || compact) {
    return <div className={`relative shrink-0 ${dims}`}>{front}</div>;
  }

  return (
    <div className={`card-3d-scene relative shrink-0 select-none ${dims}`}>
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {front}
        <div
          onClick={() => setFlipped(false)}
          className="card-3d-face card-3d-back rounded-xl border border-white/[0.16] bg-[#16181d] p-1.5 flex flex-col overflow-hidden shadow-xl cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1 border-b border-white/[0.10] pb-0.5 shrink-0">
            <span className="text-[8.5px] font-bold uppercase text-sky-300 truncate">
              {card.label}
            </span>
            <RotateCw className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto card-back-scroll py-1 text-[8px] leading-snug text-zinc-300">
            {card.kind === 'number'
              ? `Duplicate ${card.value} busts you unless saved by Second Chance. Reach 7 unique numbers for +15!`
              : card.kind === 'modifier'
                ? card.mod === 'times_2'
                  ? 'Doubles your number sum only (not flat bonuses or +15).'
                  : `Adds ${card.label} to your round total if you don't bust.`
                : card.action === 'freeze'
                  ? 'Target active player immediately stays & banks points.'
                  : card.action === 'flip_three'
                    ? 'Target draws 3 cards in a row (stops on bust or Flip 7).'
                    : 'Saves you once from a duplicate bust!'}
          </div>
          <div className="text-[7px] text-center uppercase tracking-wider text-zinc-500 border-t border-white/[0.08] pt-0.5 shrink-0">
            Tap to return
          </div>
        </div>
      </div>
    </div>
  );
}
