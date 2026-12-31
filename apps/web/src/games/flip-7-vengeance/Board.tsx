import React, { useMemo, useState } from 'react';
import { Flame, Skull, Sparkles } from 'lucide-react';
import type { GameBoardProps } from '../types';
import { playCardSnap, playCoinClink } from '../../lib/sound';
import { VengeanceCardTile, type VengeanceCard } from './VengeanceCards';

interface PlayerView {
  id: string;
  name: string;
  avatar: string;
  color: string;
  status: 'active' | 'stayed' | 'busted';
  numbers: Extract<VengeanceCard, { kind: 'number' }>[];
  modifiers: Extract<VengeanceCard, { kind: 'modifier' }>[];
  hasZeroCurse: boolean;
  liveRoundScore: number;
  lastRoundScore: number;
  score: number;
}

interface VengeanceView {
  players: PlayerView[];
  dealerId: string;
  roundStarterId: string;
  currentPlayerId: string | null;
  roundNumber: number;
  phase: 'TURN' | 'RESOLVE_MODIFIER' | 'RESOLVE_ACTION' | 'ROUND_SUMMARY' | 'GAME_OVER';
  deckCount: number;
  discardCount: number;
  pendingItem:
    | {
        kind: 'modifier';
        ownerId: string;
        card: Extract<VengeanceCard, { kind: 'modifier' }>;
        validTargetIds: string[];
      }
    | {
        kind: 'action';
        ownerId: string;
        card: Extract<VengeanceCard, { kind: 'action' }>;
        validTargetIds: string[];
      }
    | null;
  targetScore: number;
  lastEvent: string | null;
}

function tableCardsOf(p: PlayerView): Array<Extract<VengeanceCard, { kind: 'number' | 'modifier' }>> {
  return [...p.numbers, ...p.modifiers];
}

export function Flip7VengeanceBoard({
  view,
  viewerId,
  isYourTurn,
  onAction,
}: GameBoardProps<VengeanceView>) {
  const [swapA, setSwapA] = useState<{ playerId: string; cardId: string } | null>(null);
  const [swapB, setSwapB] = useState<{ playerId: string; cardId: string } | null>(null);

  const me = useMemo(
    () => view.players.find((p) => p.id === viewerId) ?? null,
    [view.players, viewerId],
  );

  const canStay =
    me !== null &&
    (!me.hasZeroCurse || me.numbers.length >= 7) &&
    (me.numbers.length > 0 || me.modifiers.length > 0);

  const pickSwapCard = (playerId: string, cardId: string) => {
    playCardSnap();
    if (!swapA || (swapA.playerId === playerId && swapA.cardId === cardId)) {
      setSwapA(swapA?.cardId === cardId ? null : { playerId, cardId });
      return;
    }
    if (swapA.playerId === playerId) {
      setSwapA({ playerId, cardId });
      return;
    }
    setSwapB({ playerId, cardId });
  };

  const confirmSwap = () => {
    if (!swapA || !swapB) return;
    playCoinClink();
    onAction({
      type: 'RESOLVE_ACTION',
      playerAId: swapA.playerId,
      cardAId: swapA.cardId,
      playerBId: swapB.playerId,
      cardBId: swapB.cardId,
    });
    setSwapA(null);
    setSwapB(null);
  };

  const pending = view.pendingItem;

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-4 py-3 space-y-3 pb-28">
      {/* Status Strip */}
      <div className="rounded-2xl bg-[#1b0f14]/90 border border-rose-300/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-rose-300 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5" /> Round {view.roundNumber}
          </span>
          <span className="text-zinc-500">·</span>
          <span className="text-zinc-300">First to {view.targetScore}</span>
          <span className="text-zinc-500">·</span>
          <span className="text-amber-200/85 font-semibold">Stayed players stay targetable!</span>
          <span className="text-zinc-500">·</span>
          <span className="text-zinc-400">Deck: {view.deckCount}</span>
        </div>
        {view.lastEvent && (
          <span className="text-[11px] text-rose-100/80 truncate max-w-full sm:max-w-md">
            {view.lastEvent}
          </span>
        )}
      </div>

      {/* Pending Modifier Assignment */}
      {view.phase === 'RESOLVE_MODIFIER' && pending?.kind === 'modifier' && (
        <div className="rounded-2xl bg-red-600/20 border border-red-400/60 p-3 space-y-2.5 shadow-xl">
          <div className="text-xs font-bold text-red-100 flex items-center gap-2">
            <Skull className="w-4 h-4 text-red-300" />
            <span>
              {isYourTurn
                ? `Slap ${pending.card.label} on any non-busted player (even Stayed!):`
                : `${view.players.find((p) => p.id === pending.ownerId)?.name ?? 'Player'} is assigning ${pending.card.label}…`}
            </span>
          </div>
          {isYourTurn && (
            <div className="flex flex-wrap gap-2">
              {pending.validTargetIds.map((tid) => {
                const t = view.players.find((p) => p.id === tid)!;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => {
                      playCardSnap();
                      onAction({ type: 'ASSIGN_MODIFIER', targetPlayerId: tid });
                    }}
                    className="h-9 px-3 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow"
                  >
                    <span>{t.avatar}</span>
                    <span>{t.name}{tid === viewerId ? ' (You)' : ''}</span>
                    <span className="text-[10px] opacity-70">
                      ({t.status}, {t.liveRoundScore} pts)
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Pending Vengeance Action */}
      {view.phase === 'RESOLVE_ACTION' && pending?.kind === 'action' && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-300/55 p-3 space-y-2.5 shadow-xl">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-amber-100">
              {isYourTurn
                ? pending.card.action === 'swap'
                  ? 'Swap: tap 1 card from TWO different non-busted players'
                  : pending.card.action === 'steal'
                    ? 'Steal: tap a card from another non-busted player'
                    : pending.card.action === 'discard'
                      ? 'Discard: tap any card to destroy it'
                      : `Choose a target for ${pending.card.label}`
                : `${view.players.find((p) => p.id === pending.ownerId)?.name ?? 'Player'} is resolving ${pending.card.label}…`}
            </span>
            {isYourTurn && pending.card.action === 'swap' && swapA && swapB && (
              <button
                type="button"
                onClick={confirmSwap}
                className="h-8 px-3 rounded-xl bg-amber-300 text-zinc-950 font-black text-xs cursor-pointer shadow"
              >
                Confirm Swap
              </button>
            )}
          </div>

          {isYourTurn && (pending.card.action === 'flip_four' || pending.card.action === 'just_one_more') && (
            <div className="flex flex-wrap gap-2">
              {pending.validTargetIds.map((tid) => {
                const t = view.players.find((p) => p.id === tid)!;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => {
                      playCardSnap();
                      onAction({ type: 'RESOLVE_ACTION', targetPlayerId: tid });
                    }}
                    className="h-9 px-3 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow"
                  >
                    <span>{t.avatar}</span>
                    <span>{t.name}{tid === viewerId ? ' (You)' : ''}</span>
                    <span className="text-[10px] opacity-70">({t.status}, {t.numbers.length} cards)</span>
                  </button>
                );
              })}
            </div>
          )}

          {isYourTurn &&
            (pending.card.action === 'steal' ||
              pending.card.action === 'discard' ||
              pending.card.action === 'swap') && (
              <div className="space-y-2">
                {pending.validTargetIds.map((tid) => {
                  const t = view.players.find((p) => p.id === tid)!;
                  const cards = tableCardsOf(t);
                  return (
                    <div key={tid} className="rounded-xl bg-black/35 border border-white/10 p-2 space-y-1.5">
                      <div className="text-[11px] font-bold text-zinc-200">
                        {t.avatar} {t.name}{tid === viewerId ? ' (You)' : ''}{' '}
                        <span className="text-zinc-400 font-normal">({t.status})</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {cards.map((c) => {
                          const isSelected =
                            pending.card.action === 'swap' &&
                            ((swapA?.playerId === tid && swapA.cardId === c.id) ||
                              (swapB?.playerId === tid && swapB.cardId === c.id));
                          return (
                            <VengeanceCardTile
                              key={c.id}
                              card={c}
                              compact
                              flippable={false}
                              selected={isSelected}
                              onClick={() => {
                                if (pending.card.action === 'swap') {
                                  pickSwapCard(tid, c.id);
                                } else {
                                  playCardSnap();
                                  onAction({
                                    type: 'RESOLVE_ACTION',
                                    targetPlayerId: tid,
                                    cardId: c.id,
                                  });
                                }
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
        </div>
      )}

      {/* Round Summary */}
      {view.phase === 'ROUND_SUMMARY' && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-300/45 p-3.5 space-y-2.5 shadow-xl">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-sm font-display font-bold text-rose-100 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-300" />
              Round {view.roundNumber} Complete
            </div>
            {isYourTurn ? (
              <button
                type="button"
                onClick={() => {
                  playCoinClink();
                  onAction({ type: 'NEXT_ROUND' });
                }}
                className="h-9 px-4 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-bold text-xs cursor-pointer shadow"
              >
                Deal Round {view.roundNumber + 1}
              </button>
            ) : (
              <span className="text-xs text-rose-200/80">
                Waiting for {view.players.find((p) => p.id === view.roundStarterId)?.name ?? 'dealer'}…
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {view.players.map((p) => (
              <div key={p.id} className="rounded-xl bg-black/35 border border-white/10 p-2">
                <div className="font-bold text-zinc-100 truncate">
                  {p.avatar} {p.name}
                </div>
                <div className="text-amber-300 font-black">+{p.lastRoundScore} pts</div>
                <div className="text-[10px] text-zinc-400">Total: {p.score}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Your Featured Row */}
      {me && (
        <div className="rounded-3xl bg-[#1a0d13]/88 border border-rose-400/35 p-3 sm:p-4 space-y-2.5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-lg">{me.avatar}</span>
              <div>
                <div className="text-sm font-bold text-zinc-100 flex items-center gap-1.5 flex-wrap">
                  Your Row
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-zinc-200">
                    {me.numbers.length}/7 cards
                  </span>
                  {me.hasZeroCurse && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-red-600/35 border border-red-400/60 text-red-100 font-bold">
                      0 Curse — Must HIT
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-zinc-400">
                  Live round: <strong className="text-rose-200">{me.liveRoundScore} pts</strong> · Total:{' '}
                  <strong className="text-zinc-100">{me.score}</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 items-center min-h-[102px]">
            {me.numbers.length === 0 && me.modifiers.length === 0 ? (
              <VengeanceCardTile
                card={{ id: 'demo-v-guide', kind: 'number', value: 7, label: 'Unlucky 7', special: 'unlucky_7' }}
                flippable
              />
            ) : (
              <>
                {me.numbers.map((c) => (
                  <VengeanceCardTile key={c.id} card={c} />
                ))}
                {me.modifiers.map((m) => (
                  <VengeanceCardTile key={m.id} card={m} />
                ))}
              </>
            )}
          </div>
        </div>
      )}

      {/* All Players Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {view.players.map((p) => {
          const active = p.id === view.currentPlayerId;
          const badgeCls =
            p.status === 'busted'
              ? 'bg-zinc-700/40 text-zinc-300 border-zinc-500/40'
              : p.status === 'stayed'
                ? 'bg-amber-500/20 text-amber-200 border-amber-300/35'
                : 'bg-rose-500/20 text-rose-200 border-rose-400/40';
          return (
            <div
              key={p.id}
              className={`rounded-2xl border p-2.5 space-y-2 ${
                active ? 'bg-[#2a121b]/95 border-rose-400/65 shadow-lg' : 'bg-[#170d12]/80 border-white/[0.08]'
              } ${p.status === 'busted' ? 'opacity-60' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span>{p.avatar}</span>
                  <span className="text-xs font-bold text-zinc-100 truncate">
                    {p.name}{p.id === viewerId ? ' (You)' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`px-1.5 py-0.5 rounded-full border text-[9px] font-bold uppercase ${badgeCls}`}>
                    {p.status}
                  </span>
                  <span className="text-xs font-black text-zinc-100">{p.score}</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {p.numbers.map((c) => (
                  <VengeanceCardTile key={c.id} card={c} compact flippable={false} />
                ))}
                {p.modifiers.map((m) => (
                  <VengeanceCardTile key={m.id} card={m} compact flippable={false} />
                ))}
              </div>
              <div className="text-[10px] text-zinc-400 flex items-center justify-between">
                <span>{p.numbers.length}/7 cards</span>
                <span className="font-semibold text-rose-200">
                  {p.status === 'busted' ? '0 pts' : `+${p.liveRoundScore} live`}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sticky Thumb-Zone Action Bar */}
      {view.phase === 'TURN' && isYourTurn && me && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-md rounded-2xl bg-[#160b10]/95 border border-rose-400/40 backdrop-blur-xl p-2 flex items-center gap-2 shadow-2xl">
          <button
            type="button"
            onClick={() => {
              playCardSnap();
              onAction({ type: 'HIT' });
            }}
            className="flex-1 h-11 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-sm tracking-wide cursor-pointer transition shadow"
          >
            HIT (Risk It)
          </button>
          <button
            type="button"
            disabled={!canStay}
            onClick={() => {
              playCoinClink();
              onAction({ type: 'STAY' });
            }}
            className="flex-1 h-11 rounded-xl bg-[#f2ede2] hover:bg-white text-[#121316] font-black text-sm tracking-wide disabled:opacity-40 cursor-pointer transition shadow"
          >
            {me.hasZeroCurse && me.numbers.length < 7 ? '0 Curse!' : `STAY (+${me.liveRoundScore})`}
          </button>
        </div>
      )}
    </div>
  );
}
