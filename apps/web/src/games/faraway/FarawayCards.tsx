import React, { useState } from 'react';
import { FarawayBiomeIcon, FarawayWonderIcon } from '../../components/GameIcons';
import { playScoreFlip } from '../../lib/sound';

export type Biome = 'red' | 'green' | 'blue' | 'yellow';
export type WonderType = 'stone' | 'chimera' | 'thistle';

export interface WonderCount {
  stone: number;
  chimera: number;
  thistle: number;
}

export type QuestRule =
  | { type: 'none'; label: string }
  | { type: 'flat'; points: number; label: string }
  | { type: 'per_wonder'; wonder: WonderType; points: number; label: string }
  | { type: 'per_biome'; biome: Biome; points: number; label: string }
  | { type: 'per_biomes_any'; biomes: readonly Biome[]; points: number; label: string }
  | { type: 'per_night'; points: number; label: string }
  | { type: 'per_clue'; points: number; label: string }
  | { type: 'per_all_four_biomes'; points: number; label: string };

export interface RegionCard {
  id: string;
  duration: number;
  biome: Biome;
  night: boolean;
  clue: boolean;
  wonders: WonderCount;
  prerequisites: Partial<WonderCount>;
  quest: QuestRule;
}

export interface SanctuaryCard {
  id: string;
  biome: Biome | null;
  night: boolean;
  clue: boolean;
  wonders: WonderCount;
  quest: QuestRule;
}

export interface ReverseScoreStep {
  slotIndex: number;
  regionId: string;
  duration: number;
  metPrerequisites: boolean;
  points: number;
  runningTotal: number;
}

export interface FarawayPlayerView {
  id: string;
  name: string;
  avatar: string;
  color: string;
  handCount: number;
  hand: RegionCard[] | null;
  tableau: RegionCard[];
  sanctuaries: SanctuaryCard[];
  hasSelected: boolean;
  pendingPlayDuration: number | null;
  sanctuaryChoices: SanctuaryCard[] | null;
  needsSanctuaryPick: boolean;
  needsDraftPick: boolean;
  reverseSteps: ReverseScoreStep[] | null;
  sanctuaryPoints: number;
  totalScore: number;
}

export interface FarawayView {
  players: FarawayPlayerView[];
  roundNumber: number;
  totalRounds: number;
  phase: 'SELECT_REGION' | 'SANCTUARY_AND_DRAFT' | 'GAME_OVER';
  regionDeckCount: number;
  sanctuaryDeckCount: number;
  centerMarket: RegionCard[];
  resolutionOrder: string[];
  activePlayerIds: string[];
}

export type FarawayAction =
  | { type: 'PLAY_REGION'; cardId: string }
  | { type: 'PICK_SANCTUARY'; sanctuaryId: string }
  | { type: 'DRAFT_REGION'; cardId: string };

export function tallyAlulaCards(
  regions: readonly RegionCard[],
  sanctuaries: readonly SanctuaryCard[],
) {
  const wonders: WonderCount = { stone: 0, chimera: 0, thistle: 0 };
  const biomes: Record<Biome, number> = { red: 0, green: 0, blue: 0, yellow: 0 };
  let nights = 0;
  let clues = 0;

  for (const r of regions) {
    wonders.stone += r.wonders.stone;
    wonders.chimera += r.wonders.chimera;
    wonders.thistle += r.wonders.thistle;
    biomes[r.biome] += 1;
    if (r.night) nights += 1;
    if (r.clue) clues += 1;
  }
  for (const s of sanctuaries) {
    wonders.stone += s.wonders.stone;
    wonders.chimera += s.wonders.chimera;
    wonders.thistle += s.wonders.thistle;
    if (s.biome) biomes[s.biome] += 1;
    if (s.night) nights += 1;
    if (s.clue) clues += 1;
  }
  return { wonders, biomes, nights, clues };
}

function evalQuest(quest: QuestRule, tally: ReturnType<typeof tallyAlulaCards>): number {
  switch (quest.type) {
    case 'none':
      return 0;
    case 'flat':
      return quest.points;
    case 'per_wonder':
      return tally.wonders[quest.wonder] * quest.points;
    case 'per_biome':
      return tally.biomes[quest.biome] * quest.points;
    case 'per_biomes_any':
      return quest.biomes.reduce((sum, b) => sum + tally.biomes[b], 0) * quest.points;
    case 'per_night':
      return tally.nights * quest.points;
    case 'per_clue':
      return tally.clues * quest.points;
    case 'per_all_four_biomes':
      return Math.min(tally.biomes.red, tally.biomes.green, tally.biomes.blue, tally.biomes.yellow) * quest.points;
  }
}

export function previewReverseScore(
  tableau: readonly RegionCard[],
  sanctuaries: readonly SanctuaryCard[],
): { stepsByIndex: Map<number, ReverseScoreStep>; sanctuaryPoints: number; totalScore: number } {
  const stepsByIndex = new Map<number, ReverseScoreStep>();
  let runningTotal = 0;

  for (let i = tableau.length - 1; i >= 0; i--) {
    const card = tableau[i]!;
    const visible = tableau.slice(i);
    const tally = tallyAlulaCards(visible, sanctuaries);
    const met =
      tally.wonders.stone >= (card.prerequisites.stone ?? 0) &&
      tally.wonders.chimera >= (card.prerequisites.chimera ?? 0) &&
      tally.wonders.thistle >= (card.prerequisites.thistle ?? 0);
    const pts = met ? evalQuest(card.quest, tally) : 0;
    runningTotal += pts;
    stepsByIndex.set(i, {
      slotIndex: i,
      regionId: card.id,
      duration: card.duration,
      metPrerequisites: met,
      points: pts,
      runningTotal,
    });
  }

  const fullTally = tallyAlulaCards(tableau, sanctuaries);
  let sanctuaryPoints = 0;
  for (const s of sanctuaries) {
    sanctuaryPoints += evalQuest(s.quest, fullTally);
  }

  return { stepsByIndex, sanctuaryPoints, totalScore: runningTotal + sanctuaryPoints };
}

const BIOME_BORDER: Record<Biome, string> = {
  red: 'border-[#c97b84]/55',
  green: 'border-[#6fa88b]/55',
  blue: 'border-[#6da4bd]/55',
  yellow: 'border-[#cfa25e]/55',
};

const BIOME_ART: Record<Biome, string> = {
  red: '/art/faraway/biome-red.webp',
  green: '/art/faraway/biome-green.webp',
  blue: '/art/faraway/biome-blue.webp',
  yellow: '/art/faraway/biome-yellow.webp',
};

function getRegionArtUrl(card: RegionCard): string {
  const idx = ((Math.max(1, card.duration) - 1) % 6) + 1;
  return `/art/faraway/regions/${card.biome}-${idx}.webp`;
}

function getSanctuaryArtUrl(sanctuary: SanctuaryCard): string {
  const m = /(\d+)$/.exec(sanctuary.id);
  const idx = m ? ((Number(m[1]) - 1) % 4) + 1 : 1;
  return `/art/faraway/regions/shrine-${idx}.webp`;
}

export function WondersBadge({ w }: { w: { stone?: number; chimera?: number; thistle?: number } }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <FarawayWonderIcon wonder="stone" count={w.stone ?? 0} />
      <FarawayWonderIcon wonder="chimera" count={w.chimera ?? 0} />
      <FarawayWonderIcon wonder="thistle" count={w.thistle ?? 0} />
    </span>
  );
}

export function FarawayRegionCard({
  card,
  onClick,
  disabled,
  highlighted,
  sanctuaryHint,
  actionLabel,
  reverseStep,
  reverseHintNote,
  compact,
  className = '',
}: {
  card: RegionCard;
  onClick?: () => void;
  disabled?: boolean;
  highlighted?: boolean;
  sanctuaryHint?: boolean;
  actionLabel?: string;
  reverseStep?: ReverseScoreStep;
  reverseHintNote?: string;
  compact?: boolean;
  className?: string;
}) {
  const [flipped, setFlipped] = useState(false);
  const hasPrereq =
    (card.prerequisites.stone ?? 0) +
      (card.prerequisites.chimera ?? 0) +
      (card.prerequisites.thistle ?? 0) >
    0;

  const handleFlip = (e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    playScoreFlip();
    setFlipped((f) => !f);
  };

  return (
    <div
      onContextMenu={handleFlip}
      className={`card-3d-scene relative ${compact ? 'h-[164px]' : 'h-[186px]'} select-none ${
        highlighted && !disabled ? 'hand-card-lift' : ''
      } ${className}`}
    >
      <div className={`card-3d-inner ${flipped ? 'is-flipped' : ''}`}>
        {/* FRONT: Gouache Region Landscape + Parchment Quest */}
        <div
          className={`card-3d-face rounded-2xl bg-[#f5f1e8] text-[#1c1a17] overflow-hidden border flex flex-col shadow-lg ${
            highlighted && !disabled
              ? 'border-[#d4b982] ring-1 ring-[#f2ede2]/65'
              : BIOME_BORDER[card.biome]
          }`}
        >
          <button
            type="button"
            disabled={!onClick || disabled}
            onClick={onClick}
            className="w-full h-full text-left flex flex-col justify-between overflow-hidden disabled:opacity-80 cursor-pointer disabled:cursor-default focus:outline-none"
          >
            {/* Scenic Biome Art Window */}
            <div className={`relative ${compact ? 'h-[84px]' : 'h-[98px]'} w-full overflow-hidden shrink-0`}>
              <img
                src={getRegionArtUrl(card) || BIOME_ART[card.biome]}
                alt={`${card.biome} region`}
                loading="lazy"
                className="w-full h-full object-cover object-center"
               decoding="async"/>
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/30" />

              {/* Top row: Duration seal + biome/night/clue */}
              <div className="absolute top-1.5 left-1.5 right-1.5 flex items-start justify-between gap-1">
                <span className="w-7 h-7 rounded-full bg-[#f5f1e8] text-[#1c1a17] border border-black/15 font-mono font-bold text-xs flex items-center justify-center shadow-md shrink-0">
                  {card.duration}
                </span>
                <div className="flex items-center gap-1">
                  {card.night && (
                    <span
                      title="Nighttime"
                      className="w-5 h-5 rounded-full bg-[#16181d]/90 border border-white/20 flex items-center justify-center text-[10px]"
                    >
                      🌙
                    </span>
                  )}
                  {card.clue && (
                    <span
                      title="Clue (+1 Sanctuary card drawn)"
                      className="w-5 h-5 rounded-full bg-[#16181d]/90 border border-white/20 flex items-center justify-center text-[10px]"
                    >
                      🧭
                    </span>
                  )}
                  <FarawayBiomeIcon biome={card.biome} />
                </div>
              </div>

              {/* Bottom overlay inside landscape: Sanctuary bonus badge + Wonders */}
              <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-end justify-between gap-1">
                <div className="flex items-center gap-1 flex-wrap">
                  <WondersBadge w={card.wonders} />
                </div>
                {sanctuaryHint && (
                  <span className="px-1.5 py-0.5 rounded-md bg-[#f2ede2] text-[#121316] text-[9px] font-bold shadow shrink-0">
                    +Sanctuary
                  </span>
                )}
              </div>
            </div>

            {/* Parchment Quest Footer */}
            <div className="flex-1 px-2 py-1.5 bg-[#f5f1e8] flex flex-col justify-between min-h-0 pr-6">
              <div>
                {hasPrereq ? (
                  <div className="text-[9.5px] text-stone-600 font-semibold flex items-center gap-1 flex-wrap leading-tight mb-0.5">
                    <span>Req:</span>
                    <WondersBadge w={card.prerequisites} />
                  </div>
                ) : (
                  <div className="text-[9px] text-emerald-900 font-semibold mb-0.5">No prerequisites</div>
                )}
                <div className="text-[11px] font-bold text-[#1c1a17] leading-tight line-clamp-2">
                  {card.quest.label}
                </div>
              </div>

              <div className="flex items-center justify-between gap-1 pt-0.5">
                {reverseStep ? (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-bold ${
                      reverseStep.metPrerequisites
                        ? 'bg-[#2a5440] text-[#f5f1e8]'
                        : 'bg-rose-100 text-rose-900 border border-rose-300'
                    }`}
                  >
                    {reverseStep.metPrerequisites ? `+${reverseStep.points} Fame` : '0 (Prereq ✗)'}
                  </span>
                ) : actionLabel ? (
                  <span className="text-[9.5px] font-bold uppercase tracking-wide text-stone-800">
                    {actionLabel}
                  </span>
                ) : (
                  <span className="text-[9px] text-stone-500 font-mono capitalize">
                    {card.biome}
                  </span>
                )}
              </div>
            </div>
          </button>

          {/* Sibling 3D Flip Trigger */}
          <button
            type="button"
            onClick={handleFlip}
            title="Flip card to inspect reverse-scoring hint"
            aria-label={`Flip Region #${card.duration}`}
            className="absolute bottom-1 right-1 z-10 w-5 h-5 rounded-full bg-stone-900/10 hover:bg-stone-900/25 text-stone-700 flex items-center justify-center text-[10px] font-bold transition cursor-pointer"
          >
            ↻
          </button>
        </div>

        {/* BACK: Reverse-Scoring Field-Guide Analysis */}
        <div
          onClick={handleFlip}
          className="card-3d-back rounded-2xl bg-[#16181d] text-zinc-200 border border-white/[0.16] p-2.5 flex flex-col shadow-xl cursor-pointer overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-white/[0.10] pb-1 shrink-0">
            <span className="font-mono font-bold text-xs text-[#d4b982]">
              Region #{card.duration}
            </span>
            <span className="text-[10px] capitalize text-zinc-400 font-medium">{card.biome}</span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto card-back-scroll space-y-1 py-1 pr-0.5">
            <div className="text-[10.5px] font-semibold text-zinc-100 leading-snug">{card.quest.label}</div>

            {hasPrereq && (
              <div className="text-[9.5px] text-zinc-400 flex items-center gap-1 flex-wrap">
                <span>Needs Right/Sanctuary:</span>
                <WondersBadge w={card.prerequisites} />
              </div>
            )}

            {reverseHintNote && (
              <div className="rounded-lg bg-black/35 border border-white/[0.08] px-2 py-1 text-[9.5px] text-zinc-300 leading-snug">
                {reverseHintNote}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-[9px] text-zinc-500 pt-1 border-t border-white/[0.08] shrink-0">
            <span>{card.night ? 'Night' : 'Day'}{card.clue ? ' · +1 Clue' : ''}</span>
            <span className="font-semibold text-[#d4b982]">Front ↻</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function FarawaySanctuaryCard({
  sanctuary,
  onClick,
  selectable,
}: {
  sanctuary: SanctuaryCard;
  onClick?: () => void;
  selectable?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={!onClick || !selectable}
      onClick={onClick}
      className={`min-w-[136px] shrink-0 rounded-2xl overflow-hidden border text-left flex flex-col justify-between bg-[#f5f1e8] text-[#1c1a17] shadow-md transition ${
        selectable
          ? 'border-[#d4b982] ring-1 ring-[#f2ede2]/65 hover:-translate-y-0.5 cursor-pointer'
          : 'border-white/[0.16] cursor-default'
      }`}
    >
      <div className="relative h-14 w-full overflow-hidden">
        <img
          src={getSanctuaryArtUrl(sanctuary)}
          alt="Alula Sanctuary"
          loading="lazy"
          className="w-full h-full object-cover object-center"
         decoding="async"/>
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
        <div className="absolute top-1 left-1.5 right-1.5 flex items-center justify-between">
          {sanctuary.biome ? (
            <FarawayBiomeIcon biome={sanctuary.biome} />
          ) : (
            <span className="px-1.5 py-0.5 rounded-full bg-[#f2ede2] text-[#121316] text-[9px] font-bold">
              Shrine
            </span>
          )}
          <div className="flex items-center gap-0.5 text-[10px]">
            {sanctuary.night && (
              <span className="w-4 h-4 rounded-full bg-[#16181d]/90 flex items-center justify-center">🌙</span>
            )}
            {sanctuary.clue && (
              <span className="w-4 h-4 rounded-full bg-[#16181d]/90 flex items-center justify-center">🧭</span>
            )}
          </div>
        </div>
        <div className="absolute bottom-1 left-1.5">
          <WondersBadge w={sanctuary.wonders} />
        </div>
      </div>

      <div className="px-2 py-1.5 bg-[#f5f1e8]">
        <div className="text-[11px] font-bold text-[#1c1a17] leading-tight">
          {sanctuary.quest.label}
        </div>
        {selectable && (
          <div className="text-[9.5px] font-bold text-stone-700 uppercase mt-0.5">
            Claim Sanctuary
          </div>
        )}
      </div>
    </button>
  );
}
