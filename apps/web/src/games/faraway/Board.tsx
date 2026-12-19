import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { GameBoardProps } from '../types';
import {
  FarawayBiomeIcon,
  FarawaySpecialIcon,
  FarawayWonderIcon,
} from '../../components/GameIcons';
import {
  FarawayRegionCard,
  FarawaySanctuaryCard,
  previewReverseScore,
  tallyAlulaCards,
  type FarawayAction,
  type FarawayView,
} from './FarawayCards';
import { playCardSnap, playCompassChime, playRevealSweep, playScoreFlip } from '../../lib/sound';

export function FarawayBoard({
  view,
  viewerId,
  isYourTurn,
  hintsEnabled,
  onAction,
}: GameBoardProps<FarawayView>) {
  const [inspectPlayerId, setInspectPlayerId] = useState<string>(
    viewerId ?? view.players[0]?.id ?? '',
  );
  const [showLegend, setShowLegend] = useState<boolean>(true);
  const me = viewerId ? view.players.find((p) => p.id === viewerId) : undefined;
  const matOwner = view.players.find((p) => p.id === inspectPlayerId) ?? me ?? view.players[0]!;
  const isViewingOwn = Boolean(viewerId && matOwner.id === viewerId);

  // Auto-snap back to own journey whenever a new simultaneous round or draft turn starts
  const prevPhaseRef = useRef(view.phase);
  useEffect(() => {
    if (view.phase === 'SANCTUARY_AND_DRAFT' && prevPhaseRef.current === 'SELECT_REGION') {
      playRevealSweep();
    }
    prevPhaseRef.current = view.phase;
  }, [view.phase]);

  useEffect(() => {
    if (isYourTurn && viewerId) {
      setInspectPlayerId(viewerId);
    }
  }, [isYourTurn, viewerId]);

  const submit = (action: FarawayAction, sfx: 'play' | 'sanctuary' | 'draft') => {
    if (!isYourTurn) return;
    if (sfx === 'sanctuary') playCompassChime();
    else if (sfx === 'draft') playScoreFlip();
    else playCardSnap();
    onAction(action);
  };

  const prevDuration = me && me.tableau.length > 0 ? me.tableau[me.tableau.length - 1]!.duration : null;
  const matTotals = useMemo(
    () => tallyAlulaCards(matOwner.tableau, matOwner.sanctuaries),
    [matOwner.tableau, matOwner.sanctuaries],
  );
  const matPreview = useMemo(
    () => previewReverseScore(matOwner.tableau, matOwner.sanctuaries),
    [matOwner.tableau, matOwner.sanctuaries],
  );

  const explorerGridClass =
    view.players.length <= 2
      ? 'lg:grid-cols-2'
      : view.players.length === 3
        ? 'lg:grid-cols-3'
        : view.players.length === 4
          ? 'lg:grid-cols-4'
          : view.players.length === 5
            ? 'lg:grid-cols-5'
            : 'lg:grid-cols-6';

  const canDraft = Boolean(
    isYourTurn && me?.needsDraftPick && view.phase === 'SANCTUARY_AND_DRAFT',
  );
  const canPickSanctuary = Boolean(
    isYourTurn &&
      !me?.needsDraftPick &&
      me?.needsSanctuaryPick &&
      me.sanctuaryChoices &&
      me.sanctuaryChoices.length > 0,
  );

  return (
    <div className="max-w-[1240px] mx-auto px-2.5 sm:px-4 pt-2.5 pb-8 space-y-3 text-slate-100">
      {/* 1. ADAPTIVE 2-6 PLAYER EXPLORER TURN MANAGER */}
      <section aria-label="Explorer Turn Manager">
        <div
          className={`flex gap-2 overflow-x-auto no-scrollbar pb-0.5 lg:grid lg:overflow-visible ${explorerGridClass}`}
        >
          {view.players.map((p) => {
            const isActive = view.activePlayerIds.includes(p.id) && view.phase !== 'GAME_OVER';
            const isViewed = matOwner.id === p.id;
            const resRank = view.resolutionOrder.indexOf(p.id);
            const pTally = tallyAlulaCards(p.tableau, p.sanctuaries);
            const statusText =
              view.phase === 'SELECT_REGION'
                ? p.hasSelected
                  ? p.pendingPlayDuration !== null
                    ? `Picked #${p.pendingPlayDuration} ✓`
                    : 'Locked ✓'
                  : 'Choosing…'
                : view.phase === 'SANCTUARY_AND_DRAFT'
                  ? p.needsDraftPick
                    ? 'Drafting Market…'
                    : p.needsSanctuaryPick
                      ? 'Picking Sanctuary…'
                      : 'Done ✓'
                  : `${p.totalScore} Fame`;

            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setInspectPlayerId(p.id)}
                className={`min-w-[172px] lg:min-w-0 shrink-0 rounded-2xl px-2.5 py-2 text-left border transition cursor-pointer ${
                  isActive
                    ? 'bg-[#1d1f26] border-[#d4b982]/60'
                    : isViewed
                      ? 'bg-[#17191e]/92 border-white/25'
                      : 'bg-[#141519]/88 border-white/[0.08] hover:border-white/[0.16]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm shrink-0">{p.avatar}</span>
                    <span className="font-semibold text-xs text-zinc-100 truncate">
                      {p.name}
                      {p.id === viewerId && <span className="text-zinc-400 ml-0.5">(You)</span>}
                    </span>
                  </div>
                  {view.phase === 'SANCTUARY_AND_DRAFT' && resRank >= 0 && (
                    <span
                      title="Ascending Duration resolution order"
                      className="px-1.5 py-0.5 rounded bg-white/[0.07] border border-[#d4b982]/35 text-[#e6d2a2] font-mono text-[9.5px] font-semibold shrink-0"
                    >
                      Order #{resRank + 1}
                    </span>
                  )}
                </div>

                <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                  <span
                    className={`font-medium truncate ${
                      isActive ? 'text-[#e6d2a2]' : p.hasSelected ? 'text-[#8ec3a6]' : 'text-zinc-400'
                    }`}
                  >
                    {statusText}
                  </span>
                  <span
                    title={`${p.tableau.length} Regions explored, ${p.sanctuaries.length} Sanctuaries claimed, ${pTally.clues} Clue icons`}
                    className="font-mono text-zinc-300 shrink-0 text-[9.5px]"
                  >
                    {p.tableau.length}/{view.totalRounds} Reg · {p.sanctuaries.length} Sanc · {pTally.clues} Clue
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 1B. COLLAPSIBLE SYMBOL KEY / NOTATION LEGEND */}
      <section aria-label="Symbol Key" className="rounded-xl bg-[#141519]/88 border border-white/[0.08] px-3 py-1.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowLegend((v) => !v)}
            className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#d4b982] hover:text-[#f2ede2] cursor-pointer transition"
          >
            <span>Symbol Key</span>
            {showLegend ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {!showLegend && (
            <span className="text-[10px] text-zinc-400 truncate">
              3 Wonders · 4 Biomes · Day (Sun) / Night (Moon) · Clue (+1 Sanctuary pick)
            </span>
          )}
        </div>
        {showLegend && (
          <div className="mt-1.5 pt-1.5 border-t border-white/[0.07] flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] text-zinc-300">
            <div className="inline-flex flex-wrap items-center gap-1">
              <span className="text-zinc-400 font-semibold mr-0.5">Wonders:</span>
              <FarawayWonderIcon wonder="stone" showLabel compact />
              <FarawayWonderIcon wonder="chimera" showLabel compact />
              <FarawayWonderIcon wonder="thistle" showLabel compact />
            </div>
            <div className="inline-flex flex-wrap items-center gap-1">
              <span className="text-zinc-400 font-semibold mr-0.5">Biomes:</span>
              <FarawayBiomeIcon biome="red" showLabel compact />
              <FarawayBiomeIcon biome="green" showLabel compact />
              <FarawayBiomeIcon biome="blue" showLabel compact />
              <FarawayBiomeIcon biome="yellow" showLabel compact />
            </div>
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <span className="text-zinc-400 font-semibold">Special:</span>
              <FarawaySpecialIcon kind="day" showLabel compact />
              <span className="inline-flex items-center gap-1">
                <FarawaySpecialIcon kind="night" showLabel compact />
                <span className="text-zinc-400">(scores Night quests)</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <FarawaySpecialIcon kind="clue" showLabel compact />
                <span className="text-zinc-400">(+1 Sanc. draw)</span>
              </span>
              <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.10] text-zinc-300 font-mono text-[9.5px]">
                Rd 2–8: Higher # → Sanctuary
              </span>
            </div>
          </div>
        )}
      </section>

      {/* 2. SANCTUARY PICKER (WHEN ACTIVE EXPLORER EARNED SANCTUARY) */}
      {canPickSanctuary && me?.sanctuaryChoices && (
        <section className="rounded-2xl bg-[#16181d]/96 border border-[#d4b982]/45 p-3.5 space-y-2.5 shadow-xl">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="font-display font-bold text-sm sm:text-base text-zinc-100">
                Duration Climbed — Choose 1 Sanctuary to Keep
              </div>
              <p className="text-xs text-zinc-400">
                Drew {me.sanctuaryChoices.length} card(s) (1 base + your visible Clue icons). Sanctuaries count for ALL reverse-scoring checks!
              </p>
            </div>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {me.sanctuaryChoices.map((s) => (
              <FarawaySanctuaryCard
                key={s.id}
                sanctuary={s}
                selectable
                onClick={() => submit({ type: 'PICK_SANCTUARY', sanctuaryId: s.id }, 'sanctuary')}
              />
            ))}
          </div>
        </section>
      )}

      {/* 3. CENTER REGION MARKET & DECKS */}
      {(view.roundNumber < view.totalRounds || view.centerMarket.length > 0) && (
        <section
          className={`rounded-2xl bg-[#141519]/92 border p-3 space-y-2 shadow-xl transition ${
            canDraft ? 'border-[#d4b982]/60' : 'border-white/[0.08]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider text-zinc-300">
              Center Region Market
            </span>
            <span className="text-[11px] text-zinc-400">
              {canDraft
                ? 'Your turn in ascending order — Tap 1 Region to draft into your hand!'
                : view.roundNumber < view.totalRounds
                  ? `Drafts lowest → highest Duration after reveal · Tap ↻ to inspect`
                  : 'Final round — no drafting after explore'}
            </span>
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-1 items-stretch">
            {/* Face-down Region + Sanctuary deck status */}
            <div className="w-[106px] shrink-0 h-[176px] rounded-2xl overflow-hidden border border-white/[0.14] relative flex flex-col items-center justify-end p-2 shadow-md">
              <img
                src="/art/faraway/back-region.webp"
                alt="Region Deck"
                className="absolute inset-0 w-full h-full object-cover"
                loading="lazy"
                decoding="async"
              />
              <div className="relative z-10 w-full rounded-lg bg-[#141519]/90 border border-white/[0.12] px-1.5 py-1 text-center">
                <div className="font-mono font-bold text-xs text-[#f2ede2]">
                  {view.regionDeckCount}
                </div>
                <div className="text-[9px] text-zinc-300">Regions Left</div>
                <div className="text-[8.5px] text-zinc-400 mt-0.5 font-mono">
                  {view.sanctuaryDeckCount} Sanctuaries
                </div>
              </div>
            </div>

            {view.centerMarket.map((card) => (
              <FarawayRegionCard
                key={card.id}
                card={card}
                compact
                highlighted={canDraft}
                disabled={!canDraft}
                actionLabel={canDraft ? 'Draft Region' : undefined}
                reverseHintNote={`Played later cards stay on right for R→L scoring.${card.clue ? ' Adds +1 Sanctuary draw!' : ''}`}
                onClick={canDraft ? () => submit({ type: 'DRAFT_REGION', cardId: card.id }, 'draft') : undefined}
                className="w-[144px] shrink-0"
              />
            ))}
          </div>
        </section>
      )}

      {/* 4. JOURNEY TIMELINE (PLAYED L->R, SCORED R->L) */}
      <section className="rounded-2xl bg-[#141519]/92 border border-white/[0.08] p-3 space-y-2.5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold uppercase tracking-wider text-zinc-200">
              {isViewingOwn ? 'Your Expedition Journey' : `${matOwner.avatar} ${matOwner.name}’s Journey`}
            </span>
            <span className="text-[10px] font-mono text-zinc-400 bg-black/30 px-2 py-0.5 rounded-full border border-white/[0.08]">
              Played L → R · Scored R ← L
            </span>
            {!isViewingOwn && viewerId && (
              <button
                type="button"
                onClick={() => setInspectPlayerId(viewerId)}
                className="px-2.5 py-0.5 rounded-full bg-[#f2ede2] hover:bg-white text-[#121316] text-[11px] font-semibold cursor-pointer"
              >
                ← Return to Yours
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="inline-flex items-center gap-1">
              <FarawayWonderIcon wonder="stone" count={matTotals.wonders.stone} showZero compact />
              <FarawayWonderIcon wonder="chimera" count={matTotals.wonders.chimera} showZero compact />
              <FarawayWonderIcon wonder="thistle" count={matTotals.wonders.thistle} showZero compact />
            </span>
            <span className="inline-flex items-center gap-1">
              <FarawayBiomeIcon biome="red" count={matTotals.biomes.red} compact />
              <FarawayBiomeIcon biome="green" count={matTotals.biomes.green} compact />
              <FarawayBiomeIcon biome="blue" count={matTotals.biomes.blue} compact />
              <FarawayBiomeIcon biome="yellow" count={matTotals.biomes.yellow} compact />
            </span>
            <span className="inline-flex items-center gap-1">
              <FarawaySpecialIcon kind="night" count={matTotals.nights} compact />
              <FarawaySpecialIcon kind="clue" count={matTotals.clues} compact />
            </span>
            {hintsEnabled && matOwner.tableau.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#17211c] border border-[#6fa88b]/40 text-[#b7dac7] font-mono font-semibold text-[10.5px]">
                {view.phase === 'GAME_OVER'
                  ? `Final: ${matOwner.totalScore} Fame`
                  : `R←L Preview: ${matPreview.totalScore} Fame`}
              </span>
            )}
          </div>
        </div>

        {/* Expedition Slots 1..totalRounds */}
        <div
          className={`flex gap-2 overflow-x-auto pb-1.5 xl:grid xl:overflow-visible ${
            view.totalRounds === 6 ? 'xl:grid-cols-6' : 'xl:grid-cols-8'
          }`}
        >
          {Array.from({ length: view.totalRounds }, (_, idx) => {
            const card = matOwner.tableau[idx];
            if (!card) {
              return (
                <div
                  key={idx}
                  className="min-w-[134px] xl:min-w-0 shrink-0 h-[200px] rounded-2xl border border-dashed border-white/[0.12] bg-black/20 flex flex-col items-center justify-center gap-1 text-zinc-500"
                >
                  <span className="font-mono font-semibold text-xs text-zinc-400">Slot #{idx + 1}</span>
                  <span className="text-[10px] opacity-70">Unexplored</span>
                </div>
              );
            }

            const officialStep = matOwner.reverseSteps?.find((s) => s.slotIndex === idx);
            const previewStep = matPreview.stepsByIndex.get(idx);
            const stepForHint = officialStep ?? previewStep;
            const hintNote = stepForHint
              ? stepForHint.metPrerequisites
                ? `Prereqs met right now (right + Sanctuaries) → scores +${stepForHint.points} Fame.`
                : `Waiting for right-side Wonders or Sanctuaries to unlock this quest.`
              : undefined;

            return (
              <div key={card.id} className="min-w-[138px] xl:min-w-0 shrink-0 space-y-1">
                <div className="text-[10px] font-mono text-center text-zinc-400 font-semibold">
                  Step #{idx + 1}
                </div>
                <FarawayRegionCard
                  card={card}
                  reverseStep={officialStep}
                  livePreviewStep={hintsEnabled && view.phase !== 'GAME_OVER' ? previewStep : undefined}
                  reverseHintNote={hintNote}
                />
              </div>
            );
          })}
        </div>

        {/* Sanctuaries Row */}
        {matOwner.sanctuaries.length > 0 && (
          <div className="pt-1 border-t border-white/[0.08] space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#d4b982]">
              Sanctuaries ({matOwner.sanctuaries.length} — Permanent Symbols Active for ALL Cards)
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {matOwner.sanctuaries.map((s) => (
                <FarawaySanctuaryCard key={s.id} sanctuary={s} />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 5. YOUR PRIVATE HAND */}
      {me?.hand && (
        <section className="rounded-2xl bg-[#141519]/92 border border-white/[0.08] p-3 space-y-2 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider text-zinc-200">
              Your Hand ({me.hand.length})
            </span>
            <span className="text-[11px] text-zinc-400">
              {view.phase === 'SELECT_REGION'
                ? me.hasSelected
                  ? `Locked Region #${me.pendingPlayDuration ?? '?'} — awaiting remaining explorers`
                  : prevDuration !== null && view.roundNumber >= 2
                    ? (() => {
                        const choices = 1 + tallyAlulaCards(me.tableau, me.sanctuaries).clues;
                        return `Tap 1 Region to play · Higher than #${prevDuration} earns 1 Sanctuary (choose from ${choices} ${choices === 1 ? 'card' : 'cards'}, +1 if card has Clue)`;
                      })()
                    : 'Round 1: Pick 1 Region to start your row — no Sanctuary on Round 1 (Sanctuaries start Round 2 when Duration rises). Lowest # drafts 1st!'
                : 'Tap ↻ on any Region card for reverse-scoring notes'}
            </span>
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-1.5 pt-1.5 px-0.5">
            {me.hand.length === 0 ? (
              <div className="w-full py-6 text-center text-xs text-zinc-500">
                Hand empty — {view.roundNumber < view.totalRounds ? 'draft a Region from the Market!' : 'journey complete!'}
              </div>
            ) : (
              me.hand.map((c) => {
                const canPlayCard = isYourTurn && view.phase === 'SELECT_REGION' && !me.hasSelected;
                const triggersSanctuary =
                  view.roundNumber >= 2 && prevDuration !== null && c.duration > prevDuration;
                const note =
                  view.roundNumber >= 2 && prevDuration !== null
                    ? triggersSanctuary
                      ? `Higher than #${prevDuration} → Triggers Sanctuary draw! Plays at Slot #${me.tableau.length + 1}.`
                      : `≤ #${prevDuration} → No Sanctuary, but earlier draft priority.`
                    : `Plays at Slot #1 (needs right-side cards/Sanctuaries for prereqs).`;

                return (
                  <FarawayRegionCard
                    key={c.id}
                    card={c}
                    highlighted={canPlayCard}
                    disabled={!canPlayCard}
                    sanctuaryHint={hintsEnabled && triggersSanctuary}
                    actionLabel={canPlayCard ? 'Explore Region' : undefined}
                    reverseHintNote={note}
                    onClick={canPlayCard ? () => submit({ type: 'PLAY_REGION', cardId: c.id }, 'play') : undefined}
                    className="w-[152px] shrink-0"
                  />
                );
              })
            )}
          </div>
        </section>
      )}

      {/* 6. GAME OVER REVERSE-SCORING STEPPER */}
      {view.phase === 'GAME_OVER' && matOwner.reverseSteps && (
        <section className="rounded-2xl bg-[#141519]/96 border border-[#d4b982]/45 p-3.5 space-y-2 shadow-xl">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="font-display font-bold text-sm text-zinc-100">
              {matOwner.name}’s Reverse Scoring Breakdown (Right → Left)
            </span>
            <span className="font-mono text-xs font-semibold text-[#8ec3a6]">
              Total: {matOwner.totalScore} Fame (Lowest Duration:{' '}
              {matOwner.tableau.length > 0 ? Math.min(...matOwner.tableau.map((c) => c.duration)) : '—'})
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-1.5 text-xs">
            {matOwner.reverseSteps.map((st) => (
              <div
                key={st.regionId}
                className={`rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 ${
                  st.metPrerequisites
                    ? 'bg-[#17211c] border-[#6fa88b]/40 text-[#b7dac7]'
                    : 'bg-[#26181a] border-[#c97b84]/40 text-[#e8c6ca]'
                }`}
              >
                <span className="truncate">
                  #{st.slotIndex + 1} (D{st.duration})
                </span>
                <span className="font-mono font-bold shrink-0">
                  +{st.points} ({st.runningTotal})
                </span>
              </div>
            ))}
            <div className="rounded-xl border border-[#d4b982]/40 bg-[#211d15] px-2.5 py-2 flex items-center justify-between gap-2 text-[#e6d2a2]">
              <span>Sanctuaries</span>
              <span className="font-mono font-bold">+{matOwner.sanctuaryPoints}</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
