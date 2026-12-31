import React, { useState } from 'react';
import { ArrowLeftRight, Flame, PlusCircle, RotateCw, Skull, Trash2, Zap } from 'lucide-react';

export type VengeanceActionKind = 'flip_four' | 'just_one_more' | 'steal' | 'swap' | 'discard';
export type VengeanceModifierKind = 'div_2' | 'minus_2' | 'minus_4' | 'minus_6' | 'minus_8' | 'minus_10';
export type VengeanceNumberSpecial = 'zero_curse' | 'unlucky_7' | 'lucky_13';

export type VengeanceCard =
  | {
      id: string;
      kind: 'number';
      value: number;
      label: string;
      special?: VengeanceNumberSpecial;
    }
  | {
      id: string;
      kind: 'modifier';
      mod: VengeanceModifierKind;
      label: string;
      amount: number;
    }
  | {
      id: string;
      kind: 'action';
      action: VengeanceActionKind;
      label: string;
    };

export function VengeanceCardTile({
  card,
  flippable = true,
  compact = false,
  selected = false,
  onClick,
}: {
  card: VengeanceCard;
  flippable?: boolean;
  compact?: boolean;
  selected?: boolean;
  onClick?: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const dims = compact ? 'w-[54px] h-[74px]' : 'w-[74px] h-[100px] sm:w-[84px] sm:h-[114px]';

  const isSpecialNum = card.kind === 'number' && card.special;
  const colorCls =
    card.kind === 'modifier'
      ? 'from-red-600/45 via-rose-900/75 to-black border-red-400/80 text-red-100'
      : card.kind === 'action'
        ? 'from-amber-600/35 via-rose-950 to-black border-amber-300/70 text-amber-100'
        : card.special === 'zero_curse'
          ? 'from-zinc-900 via-red-950/60 to-black border-red-500/80 text-red-200'
          : card.special === 'unlucky_7'
            ? 'from-orange-600/50 via-red-950 to-black border-orange-300/80 text-orange-100'
            : card.special === 'lucky_13'
              ? 'from-amber-400/40 via-emerald-950 to-black border-amber-200/90 text-amber-100'
              : 'from-[#2e161d] via-[#1b1014] to-[#0e090b] border-rose-300/40 text-rose-50';

  const ringCls = selected ? 'ring-2 ring-amber-300 -translate-y-0.5' : '';

  const front = (
    <div
      onClick={onClick}
      className={`card-3d-face rounded-xl border bg-gradient-to-b ${colorCls} ${ringCls} shadow-lg flex flex-col items-center justify-center p-1.5 relative overflow-hidden ${
        onClick ? 'cursor-pointer hover:brightness-115' : ''
      }`}
    >
      {flippable && !compact && !onClick && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setFlipped(true);
          }}
          aria-label={`Flip ${card.label} rules`}
          className="absolute top-1 right-1 w-4 h-4 rounded-full bg-black/55 hover:bg-[#f2ede2] hover:text-[#121316] text-zinc-200 border border-white/20 flex items-center justify-center cursor-pointer"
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
            <span
              className={`text-[7.5px] font-black uppercase tracking-wider mt-1 text-center leading-tight ${
                isSpecialNum ? 'text-amber-200' : 'opacity-65'
              }`}
            >
              {card.special === 'zero_curse'
                ? 'Curse · Hit!'
                : card.special === 'unlucky_7'
                  ? 'Wipes Row'
                  : card.special === 'lucky_13'
                    ? 'Pair Safe'
                    : `${card.value} in deck`}
            </span>
          )}
        </>
      ) : card.kind === 'modifier' ? (
        <>
          <Skull className={`${compact ? 'w-3 h-3' : 'w-4 h-4'} text-red-300 mb-0.5`} />
          <span className={`font-display font-black leading-none ${compact ? 'text-base' : 'text-xl'}`}>
            {card.label}
          </span>
        </>
      ) : (
        <>
          {card.action === 'flip_four' ? (
            <Flame className="w-5 h-5 text-orange-300 mb-0.5" />
          ) : card.action === 'just_one_more' ? (
            <PlusCircle className="w-5 h-5 text-amber-200 mb-0.5" />
          ) : card.action === 'discard' ? (
            <Trash2 className="w-5 h-5 text-rose-300 mb-0.5" />
          ) : card.action === 'swap' ? (
            <ArrowLeftRight className="w-5 h-5 text-amber-300 mb-0.5" />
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

  if (!flippable || compact || onClick) {
    return <div className={`relative shrink-0 ${dims}`}>{front}</div>;
  }

  return (
    <div className={`card-3d-scene relative shrink-0 select-none ${dims}`}>
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {front}
        <div
          onClick={() => setFlipped(false)}
          className="card-3d-face card-3d-back rounded-xl border border-rose-300/35 bg-[#181014] p-1.5 flex flex-col overflow-hidden shadow-xl cursor-pointer"
        >
          <div className="flex items-center justify-between gap-1 border-b border-white/[0.10] pb-0.5 shrink-0">
            <span className="text-[8.5px] font-bold uppercase text-rose-300 truncate">
              {card.label}
            </span>
            <RotateCw className="w-2.5 h-2.5 text-zinc-400 shrink-0" />
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto card-back-scroll py-1 text-[8px] leading-snug text-zinc-300">
            {card.kind === 'number'
              ? card.special === 'zero_curse'
                ? 'Zeros your score unless Flip 7. Must keep hitting!'
                : card.special === 'unlucky_7'
                  ? 'Discards ALL other cards you hold (never busts!).'
                  : card.special === 'lucky_13'
                    ? 'Lets you hold TWO 13s safely. 3rd 13 busts!'
                    : `Duplicate ${card.value} busts you. 7 cards = Flip 7 (+15).`
              : card.kind === 'modifier'
                ? 'Red penalty: slap on any non-busted player (even Stayed!). ÷2 floors before subtractions.'
                : 'Take-that action! Targets ANY non-busted player (including Stayed).'}
          </div>
          <div className="text-[7px] text-center uppercase tracking-wider text-zinc-500 border-t border-white/[0.08] pt-0.5 shrink-0">
            Tap to return
          </div>
        </div>
      </div>
    </div>
  );
}
