import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { GameBoardProps } from '../types';
import { FarawayWonderIcon } from '../../components/GameIcons';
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
                className={`min-w-[172px] lg:min-w-0 shrink-0 rounded-2xl px-2.5 py-2 text-left border-2 transition cursor-pointer ${
                  isActive
                    ? 'bg-[#0e2a38]/95 border-cyan-300 ring-2 ring-cyan-400/45 shadow-lg animate-turn-pulse'
                    : isViewed
                      ? 'bg-[#122e3e]/95 border-amber-300/80 shadow'
                      : 'bg-[#091c26]/90 border-cyan-200/20 hover:border-cyan-200/45'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm shrink-0">{p.avatar}</span>
                    <span className="font-bold text-xs text-white truncate">
                      {p.name}
                      {p.id === viewerId && <span className="text-cyan-300 ml-0.5">(You)</span>}
                    </span>
                  </div>
                  {view.phase === 'SANCTUARY_AND_DRAFT' && resRank >= 0 && (
                    <span
                      title="Ascending Duration resolution order"
                      className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-300/50 text-amber-200 font-mono text-[9.5px] font-bold shrink-0"
                    >
                      Order #{resRank + 1}
                    </span>
                  )}
                </div>

                <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                  <span
                    className={`font-semibold truncate ${
                      isActive ? 'text-cyan-200' : p.hasSelected ? 'text-emerald-300' : 'text-slate-300'
                    }`}
                  >
                    {statusText}
                  </span>
                  <span className="font-mono text-amber-200/90 shrink-0">
                    🗺️{p.tableau.length}/{view.totalRounds} · ⛩️{p.sanctuaries.length} · 🧭{pTally.clues}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. SANCTUARY PICKER (WHEN ACTIVE EXPLORER EARNED SANCTUARY) */}
      {canPickSanctuary && me?.sanctuaryChoices && (
        <section className="rounded-2xl bg-[#241b0b]/95 border-2 border-amber-400 p-3.5 space-y-2.5 shadow-2xl">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <div className="font-display font-bold text-sm sm:text-base text-amber-200">
                Duration Climbed — Choose 1 Sanctuary to Keep!
              </div>
              <p className="text-xs text-amber-100/80">
                Drew {me.sanctuaryChoices.length} card(s) (1 base + your visible Clues). Sanctuaries boost ALL reverse-scoring checks!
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
          className={`rounded-2xl bg-[#091c26]/90 border-2 p-3 space-y-2 shadow-xl transition ${
            canDraft ? 'border-cyan-300 ring-2 ring-cyan-400/35' : 'border-cyan-200/20'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-cyan-200">
              Center Region Market
            </span>
            <span className="text-[11px] text-cyan-100/80">
              {canDraft
                ? 'Your turn in ascending order — Tap 1 Region to draft into your hand!'
                : view.roundNumber < view.totalRounds
                  ? `Drafts lowest → highest Duration after reveal · Tap ↻ to inspect`
                  : 'Final round — no drafting after explore'}
            </span>
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-1 items-stretch">
            {/* Face-down Region + Sanctuary deck status */}
            <div className="w-[106px] shrink-0 h-[164px] rounded-2xl overflow-hidden border-2 border-cyan-300/35 relative flex flex-col items-center justify-end p-2 shadow-md">
              <img
                src="/art/faraway/back-region.webp"
                alt="Region Deck"
                className="absolute inset-0 w-full h-full object-cover"
               loading="lazy" decoding="async"/>
              <div className="relative z-10 w-full rounded-lg bg-[#08151d]/88 border border-cyan-200/25 px-1.5 py-1 text-center">
                <div className="font-mono font-extrabold text-xs text-amber-200">
                  {view.regionDeckCount}
                </div>
                <div className="text-[9px] text-cyan-100">Regions Left</div>
                <div className="text-[8.5px] text-amber-200/80 mt-0.5">
                  ⛩️ {view.sanctuaryDeckCount} Sanc.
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
      <section className="rounded-2xl bg-[#091c26]/92 border-2 border-cyan-200/25 p-3 space-y-2.5 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold uppercase tracking-wider text-cyan-200">
              {isViewingOwn ? 'Your Expedition Journey' : `${matOwner.avatar} ${matOwner.name}’s Journey`}
            </span>
            <span className="text-[10px] font-mono text-amber-200/90 bg-black/30 px-2 py-0.5 rounded-full border border-white/10">
              Played L → R · Scored R ← L
            </span>
            {!isViewingOwn && viewerId && (
              <button
                type="button"
                onClick={() => setInspectPlayerId(viewerId)}
                className="px-2.5 py-0.5 rounded-full bg-cyan-500 hover:bg-cyan-400 text-[#051d26] text-[11px] font-extrabold"
              >
                ← Return to Yours
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap text-[11px]">
            <span className="inline-flex items-center gap-1">
              <FarawayWonderIcon wonder="stone" count={matTotals.wonders.stone} />
              <FarawayWonderIcon wonder="chimera" count={matTotals.wonders.chimera} />
              <FarawayWonderIcon wonder="thistle" count={matTotals.wonders.thistle} />
            </span>
            <span className="text-slate-200 font-mono">
              🌙{matTotals.nights} · 🧭{matTotals.clues}
            </span>
            {hintsEnabled && matOwner.tableau.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 font-mono font-bold">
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
                  className="min-w-[134px] xl:min-w-0 shrink-0 h-[186px] rounded-2xl border-2 border-dashed border-cyan-200/20 bg-black/20 flex flex-col items-center justify-center gap-1 text-slate-400"
                >
                  <span className="font-mono font-bold text-xs text-cyan-200/60">Slot #{idx + 1}</span>
                  <span className="text-[10px] opacity-65">Unexplored</span>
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
                <div className="text-[10px] font-mono text-center text-cyan-200/75 font-bold">
                  Step #{idx + 1}
                </div>
                <FarawayRegionCard
                  card={card}
                  reverseStep={officialStep}
                  reverseHintNote={hintNote}
                />
              </div>
            );
          })}
        </div>

        {/* Sanctuaries Row */}
        {matOwner.sanctuaries.length > 0 && (
          <div className="pt-1 border-t border-white/10 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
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
        <section className="rounded-2xl bg-[#091c26]/92 border-2 border-cyan-200/25 p-3 space-y-2 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold uppercase tracking-wider text-cyan-200">
              Your Hand ({me.hand.length})
            </span>
            <span className="text-[11px] text-amber-200">
              {view.phase === 'SELECT_REGION'
                ? me.hasSelected
                  ? `Locked Region #${me.pendingPlayDuration ?? '?'} — awaiting remaining explorers`
                  : prevDuration !== null && view.roundNumber >= 2
                    ? `Tap 1 Region to play · Above #${prevDuration} earns 1 Sanctuary (${1 + tallyAlulaCards(me.tableau, me.sanctuaries).clues} choices, +1 if card has 🧭)`
                    : 'Round 1: Tap 1 Region to begin your timeline (lowest Duration drafts 1st!)'
                : 'Tap ↻ on any Region card for reverse-scoring notes'}
            </span>
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-1.5 pt-1.5 px-0.5">
            {me.hand.length === 0 ? (
              <div className="w-full py-6 text-center text-xs text-slate-400">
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
        <section className="rounded-2xl bg-[#091c26]/95 border-2 border-amber-400/60 p-3.5 space-y-2 shadow-2xl">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="font-display font-bold text-sm text-amber-200">
              {matOwner.name}’s Reverse Scoring Breakdown (Right → Left)
            </span>
            <span className="font-mono text-xs font-bold text-emerald-300">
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
                    ? 'bg-emerald-950/50 border-emerald-400/40 text-emerald-100'
                    : 'bg-rose-950/40 border-rose-400/40 text-rose-200'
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
            <div className="rounded-xl border border-amber-400/50 bg-amber-950/40 px-2.5 py-2 flex items-center justify-between gap-2 text-amber-200">
              <span>Sanctuaries</span>
              <span className="font-mono font-bold">+{matOwner.sanctuaryPoints}</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
