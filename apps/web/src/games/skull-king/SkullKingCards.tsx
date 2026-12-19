import React, { useState } from 'react';
import {
  Anchor,
  Compass,
  Crown,
  Feather,
  Flag,
  Gem,
  RotateCw,
  Skull,
  Sparkles,
  Swords,
} from 'lucide-react';

export type SkullSuit = 'parrot' | 'chest' | 'map' | 'jolly_roger';
export type SpecialCardKind = 'escape' | 'pirate' | 'mermaid' | 'skull_king' | 'tigress';

export type SkullCard =
  | { id: string; kind: 'number'; suit: SkullSuit; value: number; label: string }
  | { id: string; kind: SpecialCardKind; label: string };

export interface PlayedTrickCard {
  playerId: string;
  card: SkullCard;
  tigressAs?: 'pirate' | 'escape';
}

export interface SkullRoundScore {
  round: number;
  bid: number;
  won: number;
  basePoints: number;
  bonusPoints: number;
  roundTotal: number;
  cumulative: number;
}

export interface SkullPlayerView {
  id: string;
  name: string;
  avatar: string;
  color: string;
  handCount: number;
  hand: SkullCard[] | null;
  bid: number | null;
  hasBid: boolean;
  tricksWon: number;
  bonusPoints: number;
  score: number;
  history: SkullRoundScore[];
}

export interface SkullKingView {
  players: SkullPlayerView[];
  roundNumber: number;
  totalRounds: number;
  cardsThisRound: number;
  turnIndex: number;
  currentPlayerId: string | null;
  phase: 'BIDDING' | 'TRICK_PLAY' | 'ROUND_SUMMARY' | 'GAME_OVER';
  trick: PlayedTrickCard[];
  ledSuit: SkullSuit | null;
  suitLockedNone?: boolean;
  lastTrickWinnerId: string | null;
  lastTrickSummary: string | null;
  lastTrick: PlayedTrickCard[] | null;
  legalCardIds: string[];
}

export const SUIT_META: Record<
  SkullSuit,
  {
    name: string;
    short: string;
    textColor: string;
    badgeBg: string;
    border: string;
    frameGradient: string;
    accentGlow: string;
  }
> = {
  parrot: {
    name: 'Parrot',
    short: 'Green',
    textColor: 'text-emerald-200',
    badgeBg: 'bg-emerald-950/90 border-emerald-400/50 text-emerald-200',
    border: 'border-emerald-400/60',
    frameGradient: 'from-[#0d3b2b] via-[#134e38] to-[#08251a]',
    accentGlow: 'shadow-emerald-500/20',
  },
  chest: {
    name: 'Treasure',
    short: 'Gold',
    textColor: 'text-amber-200',
    badgeBg: 'bg-amber-950/90 border-amber-400/55 text-amber-200',
    border: 'border-amber-400/65',
    frameGradient: 'from-[#422808] via-[#693f0b] to-[#261604]',
    accentGlow: 'shadow-amber-500/25',
  },
  map: {
    name: 'Sea Map',
    short: 'Purple',
    textColor: 'text-violet-200',
    badgeBg: 'bg-violet-950/90 border-violet-400/50 text-violet-200',
    border: 'border-violet-400/60',
    frameGradient: 'from-[#281548] via-[#3c1e6e] to-[#170b2b]',
    accentGlow: 'shadow-violet-500/25',
  },
  jolly_roger: {
    name: 'Jolly Roger',
    short: 'Trump',
    textColor: 'text-rose-200',
    badgeBg: 'bg-zinc-950/95 border-rose-400/60 text-rose-200',
    border: 'border-rose-400/60',
    frameGradient: 'from-[#18181b] via-[#271015] to-[#09090b]',
    accentGlow: 'shadow-rose-500/30',
  },
};

export function SuitIcon({ suit, className = 'w-4 h-4' }: { suit: SkullSuit; className?: string }) {
  if (suit === 'parrot') return <Feather className={className} />;
  if (suit === 'chest') return <Gem className={className} />;
  if (suit === 'map') return <Compass className={className} />;
  return <Flag className={className} />;
}

export function SkullSuitPill({ suit, compact = false }: { suit: SkullSuit; compact?: boolean }) {
  const m = SUIT_META[suit];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-bold ${m.badgeBg} ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      }`}
    >
      <SuitIcon suit={suit} className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
      <span>{m.name}</span>
      {suit === 'jolly_roger' && <span className="text-[9px] uppercase text-rose-300">(Trump)</span>}
    </span>
  );
}

function getSpecialArtPath(card: SkullCard, tigressAs?: 'pirate' | 'escape'): string | null {
  if (card.kind === 'skull_king') return '/art/skull-king/card-skull-king.webp';
  if (card.kind === 'pirate') {
    const m = /^sk-pirate-(\d+)$/.exec(card.id);
    const idx = m ? ((Number(m[1]) - 1) % 5) + 1 : 1;
    return `/art/skull-king/card-pirate-${idx}.webp`;
  }
  if (card.kind === 'mermaid') {
    const m = /^sk-mermaid-(\d+)$/.exec(card.id);
    const idx = m ? ((Number(m[1]) - 1) % 2) + 1 : 1;
    return `/art/skull-king/card-mermaid-${idx}.webp`;
  }
  if (card.kind === 'escape') return '/art/skull-king/card-escape.webp';
  if (card.kind === 'tigress') {
    if (tigressAs === 'escape') return '/art/skull-king/card-escape.webp';
    return '/art/skull-king/card-tigress.webp';
  }
  if (card.kind === 'number') {
    if (card.suit === 'parrot') return '/art/skull-king/suit-parrot.webp';
    if (card.suit === 'chest') return '/art/skull-king/suit-chest.webp';
    if (card.suit === 'map') return '/art/skull-king/suit-map.webp';
    return '/art/skull-king/card-jolly-roger.webp';
  }
  return null;
}

function getCardRuleSummary(card: SkullCard): {
  title: string;
  tier: string;
  rules: string[];
} {
  if (card.kind === 'skull_king') {
    return {
      title: 'The Skull King',
      tier: 'Apex Captain (+30 / Pirate)',
      rules: [
        'Defeats all suits, Trump & Pirates (+30 bonus per Pirate caught).',
        'Weakness: Lured and captured by any Mermaid (+40 to Mermaid!).',
        'Play anytime — ignores led suit.',
      ],
    };
  }
  if (card.kind === 'pirate') {
    return {
      title: card.label,
      tier: 'Pirate (+20 / Mermaid)',
      rules: [
        'Beats all numbered cards (including Jolly Roger Trump) & Mermaids.',
        'First Pirate played beats later Pirates.',
        'Loses to the Skull King.',
      ],
    };
  }
  if (card.kind === 'mermaid') {
    return {
      title: card.label,
      tier: 'Siren (+40 vs Skull King)',
      rules: [
        'Beats all numbered cards & captures Skull King (+40 bonus!).',
        'Loses to Pirates.',
        'First Mermaid played beats a second Mermaid.',
      ],
    };
  }
  if (card.kind === 'tigress') {
    return {
      title: 'Tigress (Scary Mary)',
      tier: 'Dual Choice: Pirate OR Escape',
      rules: [
        'Play as a Pirate to raid the trick & beat Mermaids/suits.',
        'Play as an Escape to dodge winning a trick.',
      ],
    };
  }
  if (card.kind === 'escape') {
    return {
      title: 'White Flag Escape',
      tier: 'Dodge Trick (Value 0)',
      rules: [
        'Always playable regardless of led suit.',
        'Loses to every numbered & character card.',
        'If ALL players play Escape, the FIRST Escape wins!',
      ],
    };
  }
  if (card.kind === 'number') {
    const m = SUIT_META[card.suit];
    const is14 = card.value === 14;
    return {
      title: `${m.name} ${card.value}`,
      tier: card.suit === 'jolly_roger' ? 'Black Trump Suit' : `${m.name} Suit`,
      rules: [
        card.suit === 'jolly_roger'
          ? 'Beats Parrot, Treasure & Sea Map unless trumped by characters.'
          : 'Must follow led suit if holding that suit.',
        is14
          ? card.suit === 'jolly_roger'
            ? 'Black 14 Trophy: trick winner scores +20 bonus (if bid hit)!'
            : 'Suit 14 Trophy: trick winner scores +10 bonus (if bid hit)!'
          : 'Characters (Pirate, Mermaid, Skull King) & Escapes can always be played.',
      ],
    };
  }
  return {
    title: card.label,
    tier: 'Special Card',
    rules: ['Playable on any trick regardless of led suit.'],
  };
}

export function previewLiveTrickWinner(
  trick: PlayedTrickCard[],
  ledSuit: SkullSuit | null,
): { winnerId: string; bonusPoints: number; reason: string } | null {
  if (trick.length === 0) return null;
  const roleOf = (p: PlayedTrickCard) =>
    p.card.kind === 'tigress' ? (p.tigressAs === 'escape' ? 'escape' : 'pirate') : p.card.kind;

  const roles = trick.map((play) => ({ play, role: roleOf(play) }));
  const hasSk = roles.some((r) => r.role === 'skull_king');
  const firstMermaid = roles.find((r) => r.role === 'mermaid');
  const firstPirate = roles.find((r) => r.role === 'pirate');
  const skPlay = roles.find((r) => r.role === 'skull_king');

  let winnerPlay: PlayedTrickCard;
  let reason: string;

  if (roles.every((r) => r.role === 'escape')) {
    winnerPlay = roles[0]!.play;
    reason = 'First Escape leads';
  } else if (hasSk && firstMermaid) {
    winnerPlay = firstMermaid.play;
    reason = 'Mermaid lures Skull King';
  } else if (skPlay) {
    winnerPlay = skPlay.play;
    reason = 'Skull King leads';
  } else if (firstPirate) {
    winnerPlay = firstPirate.play;
    reason = 'Pirate leads';
  } else if (firstMermaid) {
    winnerPlay = firstMermaid.play;
    reason = 'Mermaid leads';
  } else {
    const numbered = trick.filter(
      (t): t is PlayedTrickCard & { card: Extract<SkullCard, { kind: 'number' }> } =>
        t.card.kind === 'number',
    );
    const trumps = numbered.filter((t) => t.card.suit === 'jolly_roger');
    const candidates =
      trumps.length > 0
        ? trumps
        : numbered.filter((t) => t.card.suit === (ledSuit ?? numbered[0]?.card.suit));
    winnerPlay = candidates.reduce((best, cur) => (cur.card.value > best.card.value ? cur : best));
    reason = `${winnerPlay.card.label} high`;
  }

  let bonusPoints = 0;
  const winnerRole = roleOf(winnerPlay);
  for (const { play, role } of roles) {
    if (play.card.kind === 'number' && play.card.value === 14) {
      bonusPoints += play.card.suit === 'jolly_roger' ? 20 : 10;
    }
    if (winnerRole === 'mermaid' && role === 'skull_king') bonusPoints += 40;
    else if (winnerRole === 'skull_king' && role === 'pirate') bonusPoints += 30;
    else if (winnerRole === 'pirate' && role === 'mermaid') bonusPoints += 20;
  }

  return { winnerId: winnerPlay.playerId, bonusPoints, reason };
}

interface SkullCardTileProps {
  card: SkullCard;
  tigressAs?: 'pirate' | 'escape';
  size?: 'arena' | 'hand' | 'compact';
  playable?: boolean;
  muted?: boolean;
  selected?: boolean;
  winningGlow?: boolean;
  hintsEnabled?: boolean;
  onClick?: () => void;
  footerTag?: string;
}

export function SkullCardTile({
  card,
  tigressAs,
  size = 'hand',
  playable = false,
  muted = false,
  selected = false,
  winningGlow = false,
  hintsEnabled = true,
  onClick,
  footerTag,
}: SkullCardTileProps) {
  const [flipped, setFlipped] = useState(false);

  const dims =
    size === 'arena'
      ? 'w-[96px] sm:w-[112px] h-[138px] sm:h-[158px]'
      : size === 'compact'
        ? 'w-[82px] h-[116px]'
        : 'w-[98px] sm:w-[112px] h-[142px] sm:h-[160px]';

  const artPath = getSpecialArtPath(card, tigressAs);
  const summary = getCardRuleSummary(card);

  const isSpecial = card.kind !== 'number';
  const suitMeta = card.kind === 'number' ? SUIT_META[card.suit] : null;
  const isBonus14 = card.kind === 'number' && card.value === 14;

  const specialPalette: Record<SpecialCardKind, { ring: string; bg: string; badge: string; text: string }> = {
    skull_king: {
      ring: 'border-amber-400/80',
      bg: 'from-zinc-950 via-red-950/85 to-zinc-950',
      badge: 'bg-amber-400 text-zinc-950',
      text: 'text-amber-200',
    },
    pirate: {
      ring: 'border-rose-400/75',
      bg: 'from-[#2a0c10] via-[#4a121a] to-[#1a0709]',
      badge: 'bg-rose-500 text-white',
      text: 'text-rose-100',
    },
    mermaid: {
      ring: 'border-cyan-300/75',
      bg: 'from-[#072631] via-[#0d4a5a] to-[#04171f]',
      badge: 'bg-cyan-300 text-slate-950',
      text: 'text-cyan-100',
    },
    tigress: {
      ring: 'border-orange-400/80',
      bg: 'from-[#2c1208] via-[#5c2510] to-[#1b0a04]',
      badge: 'bg-orange-400 text-slate-950',
      text: 'text-orange-100',
    },
    escape: {
      ring: 'border-slate-300/55',
      bg: 'from-slate-800 via-slate-900 to-slate-950',
      badge: 'bg-slate-200 text-slate-900',
      text: 'text-slate-100',
    },
  };

  const borderClass = winningGlow
    ? 'border-amber-300 ring-2 ring-amber-300/80 shadow-[0_0_24px_rgba(251,191,36,0.45)]'
    : selected
      ? 'border-amber-300 ring-2 ring-amber-400 shadow-[0_0_22px_rgba(245,158,11,0.5)]'
      : playable
        ? `${suitMeta ? suitMeta.border : specialPalette[card.kind as SpecialCardKind].ring} hover:-translate-y-1.5 hover:border-amber-300 hover:shadow-[0_14px_26px_rgba(0,0,0,0.65)]`
        : muted
          ? 'border-white/10 opacity-45 saturate-50'
          : suitMeta
            ? suitMeta.border
            : specialPalette[card.kind as SpecialCardKind].ring;

  const frontIcon =
    card.kind === 'skull_king' ? (
      <Crown className="w-4 h-4 text-amber-300" />
    ) : card.kind === 'pirate' ? (
      <Swords className="w-4 h-4 text-rose-300" />
    ) : card.kind === 'mermaid' ? (
      <Sparkles className="w-4 h-4 text-cyan-300" />
    ) : card.kind === 'tigress' ? (
      <Skull className="w-4 h-4 text-orange-300" />
    ) : card.kind === 'escape' ? (
      <Anchor className="w-4 h-4 text-slate-300" />
    ) : card.kind === 'number' ? (
      <SuitIcon suit={card.suit} className={`w-4 h-4 ${suitMeta?.textColor}`} />
    ) : null;

  return (
    <div className={`card-3d-scene relative shrink-0 select-none ${dims}`}>
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT FACE */}
        <div
          className={`card-3d-face rounded-xl overflow-hidden border-2 bg-gradient-to-b ${
            suitMeta
              ? suitMeta.frameGradient
              : specialPalette[card.kind as SpecialCardKind].bg
          } ${borderClass} transition-all duration-200 shadow-xl`}
        >
          {/* Clickable action area */}
          <button
            type="button"
            disabled={!onClick || !playable}
            onClick={onClick}
            className={`w-full h-full flex flex-col justify-between text-left p-1.5 relative ${
              playable && onClick ? 'cursor-pointer' : 'cursor-default'
            }`}
          >
            {/* Full-bleed painterly portrait artwork when available */}
            {artPath && (
              <>
                <img
                  src={artPath}
                  alt={card.label}
                  className={`absolute inset-0 w-full h-full object-cover ${
                    card.kind === 'number' && card.suit === 'parrot'
                      ? 'object-center bg-[#f4ebd8]'
                      : 'object-top'
                  } pointer-events-none opacity-88`}
                 loading="lazy" decoding="async"/>
                <div
                  className={`absolute inset-0 pointer-events-none ${
                    card.kind === 'number'
                      ? 'bg-gradient-to-t from-black/85 via-black/30 to-black/70'
                      : 'bg-gradient-to-t from-black/90 via-black/25 to-black/70'
                  }`}
                />
              </>
            )}

            {/* Top corner crest / rank */}
            <div className="relative z-10 flex items-start justify-between gap-1 pr-5">
              {card.kind === 'number' ? (
                <div className="flex items-center gap-1 rounded-md bg-black/55 backdrop-blur-sm px-1.5 py-0.5 border border-white/15">
                  <span className="font-display font-black text-base sm:text-lg leading-none text-white">
                    {card.value}
                  </span>
                  <SuitIcon suit={card.suit} className={`w-3.5 h-3.5 ${suitMeta?.textColor}`} />
                </div>
              ) : (
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider shadow ${
                    specialPalette[card.kind].badge
                  }`}
                >
                  {card.kind === 'tigress' && tigressAs
                    ? `Tigress • ${tigressAs}`
                    : card.kind === 'skull_king'
                      ? 'Skull King'
                      : card.kind === 'pirate'
                        ? 'Pirate'
                        : card.kind === 'mermaid'
                          ? 'Mermaid'
                          : 'Escape'}
                </span>
              )}

              {isBonus14 && (
                <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-zinc-950 font-black text-[9px] shadow">
                  +{card.suit === 'jolly_roger' ? '20' : '10'}
                </span>
              )}
            </div>

            {/* Center Suit Crest for non-photo number cards */}
            {card.kind === 'number' && !artPath && (
              <div className="relative z-10 flex-1 flex flex-col items-center justify-center">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/35 border border-white/15 flex items-center justify-center shadow-inner">
                  <SuitIcon suit={card.suit} className={`w-6 h-6 sm:w-7 sm:h-7 ${suitMeta?.textColor}`} />
                </div>
                <span className="mt-1 font-display font-black text-xl sm:text-2xl text-white/95 drop-shadow">
                  {card.value}
                </span>
              </div>
            )}

            {/* Bottom Title Plate */}
            <div className="relative z-10 mt-auto rounded-lg bg-black/65 backdrop-blur-sm border border-white/10 px-1.5 py-1 flex items-center justify-between gap-1">
              <div className="min-w-0">
                <div className="text-[10px] sm:text-[11px] font-bold text-amber-50 truncate leading-tight">
                  {card.kind === 'number'
                    ? `${SUIT_META[card.suit].name} ${card.value}`
                    : card.label}
                </div>
                {footerTag && (
                  <div className="text-[9px] text-amber-300/90 font-semibold truncate">
                    {footerTag}
                  </div>
                )}
              </div>
              {!isSpecial ? null : <span className="shrink-0">{frontIcon}</span>}
            </div>
          </button>

          {/* Sibling 3D flip toggle button (never nested inside action button) */}
          {hintsEnabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFlipped(true);
              }}
              aria-label={`Flip ${card.label} rules`}
              title="Flip for hierarchy & bonus rules"
              className="absolute top-1.5 right-1.5 z-20 w-5 h-5 rounded-full bg-black/70 hover:bg-amber-400 hover:text-slate-950 text-amber-200/90 border border-white/20 flex items-center justify-center transition"
            >
              <RotateCw className="w-2.5 h-2.5" />
            </button>
          )}
        </div>

        {/* BACK FACE (Tactical Hierarchy & Bonus Cheat Sheet) */}
        <div
          onClick={() => setFlipped(false)}
          className="card-3d-face card-3d-back rounded-xl border-2 border-amber-400/70 bg-gradient-to-b from-[#1f130d] via-[#150c08] to-[#0b0604] p-2 flex flex-col justify-between shadow-xl cursor-pointer"
        >
          <div>
            <div className="flex items-center justify-between gap-1 border-b border-amber-200/15 pb-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-amber-300 truncate">
                {summary.title}
              </span>
              <RotateCw className="w-3 h-3 text-amber-300/80 shrink-0" />
            </div>
            <div className="mt-1 text-[9px] font-bold text-rose-300">{summary.tier}</div>
            <ul className="mt-1.5 space-y-1 text-[9px] leading-snug text-amber-100/90">
              {summary.rules.map((r, i) => (
                <li key={i} className="flex gap-1">
                  <span className="text-amber-400 shrink-0">•</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="text-[8px] text-center uppercase tracking-widest text-amber-300/60 border-t border-white/10 pt-1">
            Tap to return
          </div>
        </div>
      </div>
    </div>
  );
}
