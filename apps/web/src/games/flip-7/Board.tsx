import React, { useMemo } from 'react';
import { Shield, Snowflake, Sparkles, Zap } from 'lucide-react';
import type { GameBoardProps } from '../types';
import { playCardSnap, playCoinClink } from '../../lib/sound';
import { Flip7CardTile, type Flip7Card } from './Flip7Cards';

const VALUE_COUNTS: Record<number, number> = {
  0: 1, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7, 8: 8, 9: 9, 10: 10, 11: 11, 12: 12,
};

interface PlayerView {
  id: string;
  name: string;
  avatar: string;
  color: string;
  status: 'active' | 'stayed' | 'busted';
  numbers: Extract<Flip7Card, { kind: 'number' }>[];
  modifiers: Extract<Flip7Card, { kind: 'modifier' }>[];
  hasSecondChance: boolean;
  liveRoundScore: number;
  lastRoundScore: number;
  score: number;
}

interface Flip7View {
  players: PlayerView[];
  dealerId: string;
  roundStarterId: string;
  currentPlayerId: string | null;
  roundNumber: number;
  phase: 'TURN' | 'RESOLVE_ACTION' | 'ROUND_SUMMARY' | 'GAME_OVER';
  deckCount: number;
  discardCount: number;
  discardCountsByValue: Record<string, number>;
  pendingAction: {
    ownerId: string;
    card: Extract<Flip7Card, { kind: 'action' }>;
    validTargetIds: string[];
  } | null;
  roundEndedByFlip7: string | null;
  targetScore: number;
  lastEvent: string | null;
}

export function Flip7Board({ view, viewerId, isYourTurn, onAction }: GameBoardProps<Flip7View>) {
  const me = useMemo(
    () => view.players.find((p) => p.id === viewerId) ?? null,
    [view.players, viewerId],
  );

  // Public bust probability estimate for the viewer
  const bustRiskPct = useMemo(() => {
    if (!me || me.hasSecondChance || me.numbers.length === 0) return 0;
    const seen: Record<number, number> = {};
    for (const p of view.players) {
      for (const c of p.numbers) seen[c.value] = (seen[c.value] ?? 0) + 1;
    }
    for (const [k, v] of Object.entries(view.discardCountsByValue)) {
      const n = Number(k);
      seen[n] = (seen[n] ?? 0) + v;
    }
    let bust = 0;
    let total = 0;
    for (let v = 0; v <= 12; v++) {
      const rem = Math.max(0, (VALUE_COUNTS[v] ?? 0) - (seen[v] ?? 0));
      total += rem;
      if (me.numbers.some((c) => c.value === v)) bust += rem;
    }
    return total > 0 ? Math.round((bust / (total + 8)) * 100) : 0;
  }, [me, view.discardCountsByValue, view.players]);

  const canStay =
    me !== null &&
    (me.numbers.length > 0 || me.modifiers.length > 0 || me.hasSecondChance);

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-4 py-3 space-y-3 pb-28">
      {/* Header strip */}
      <div className="rounded-2xl bg-[#111827]/85 border border-white/[0.10] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-bold text-sky-300">Round {view.roundNumber}</span>
          <span className="text-zinc-500">·</span>
          <span className="text-zinc-300">First to {view.targetScore}</span>
          <span className="text-zinc-500">·</span>
          <span className="text-zinc-400">Deck: {view.deckCount}</span>
        </div>
        {view.lastEvent && (
          <span className="text-[11px] text-zinc-300 truncate max-w-full sm:max-w-md">
            {view.lastEvent}
          </span>
        )}
      </div>

      {/* Pending Action Target Picker */}
      {view.phase === 'RESOLVE_ACTION' && view.pendingAction && (
        <div className="rounded-2xl bg-sky-500/15 border border-sky-300/50 p-3 space-y-2.5 shadow-xl">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-100">
            {view.pendingAction.card.action === 'freeze' ? (
              <Snowflake className="w-4 h-4 text-sky-300" />
            ) : view.pendingAction.card.action === 'second_chance' ? (
              <Shield className="w-4 h-4 text-emerald-300" />
            ) : (
              <Zap className="w-4 h-4 text-rose-300" />
            )}
            <span>
              {isYourTurn
                ? `Choose a target for ${view.pendingAction.card.label}`
                : `${view.players.find((p) => p.id === view.pendingAction!.ownerId)?.name ?? 'Player'} is assigning ${view.pendingAction.card.label}…`}
            </span>
          </div>
          {isYourTurn && (
            <div className="flex flex-wrap gap-2">
              {view.pendingAction.validTargetIds.map((tid) => {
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
                    <span className="text-[10px] opacity-70">({t.liveRoundScore} pts)</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Round Summary */}
      {view.phase === 'ROUND_SUMMARY' && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-300/45 p-3.5 space-y-2.5 shadow-xl">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="text-sm font-display font-bold text-amber-100 flex items-center gap-1.5">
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
              <span className="text-xs text-amber-200/80">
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
        <div className="rounded-3xl bg-[#0f172a]/85 border border-sky-300/30 p-3 sm:p-4 space-y-2.5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-lg">{me.avatar}</span>
              <div>
                <div className="text-sm font-bold text-zinc-100 flex items-center gap-1.5">
                  Your Row
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-zinc-200">
                    {me.numbers.length}/7 unique
                  </span>
                  {me.hasSecondChance && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-300/50 text-emerald-200 inline-flex items-center gap-0.5 font-bold">
                      <Shield className="w-3 h-3" /> Shield
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-zinc-400">
                  Live round: <strong className="text-sky-200">{me.liveRoundScore} pts</strong> · Total:{' '}
                  <strong className="text-zinc-100">{me.score}</strong>
                </div>
              </div>
            </div>
            {me.status === 'active' && (
              <span
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full border ${
                  me.hasSecondChance
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                    : bustRiskPct >= 30
                      ? 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                      : 'bg-sky-500/15 border-sky-400/35 text-sky-200'
                }`}
              >
                {me.hasSecondChance ? 'Protected (0% bust)' : `~${bustRiskPct}% bust risk`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2 items-center min-h-[100px]">
            {me.numbers.length === 0 && me.modifiers.length === 0 ? (
              <Flip7CardTile
                card={{ id: 'demo-guide', kind: 'action', action: 'second_chance', label: 'Flip Guide' }}
                flippable
              />
            ) : (
              <>
                {me.numbers.map((c) => (
                  <Flip7CardTile key={c.id} card={c} />
                ))}
                {me.modifiers.map((m) => (
                  <Flip7CardTile key={m.id} card={m} />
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
              ? 'bg-rose-500/20 text-rose-200 border-rose-400/35'
              : p.status === 'stayed'
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
                : 'bg-sky-500/20 text-sky-200 border-sky-400/35';
          return (
            <div
              key={p.id}
              className={`rounded-2xl border p-2.5 space-y-2 ${
                active ? 'bg-[#17233a]/95 border-sky-300/60 shadow-lg' : 'bg-[#0f1624]/80 border-white/[0.08]'
              } ${p.status === 'busted' ? 'opacity-65' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span>{p.avatar}</span>
                  <span className="text-xs font-bold text-zinc-100 truncate">
                    {p.name}{p.id === viewerId ? ' (You)' : ''}
                  </span>
                  {p.hasSecondChance && <Shield className="w-3 h-3 text-emerald-300 shrink-0" />}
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
                  <Flip7CardTile key={c.id} card={c} compact flippable={false} />
                ))}
                {p.modifiers.map((m) => (
                  <Flip7CardTile key={m.id} card={m} compact flippable={false} />
                ))}
              </div>
              <div className="text-[10px] text-zinc-400 flex items-center justify-between">
                <span>{p.numbers.length}/7 unique</span>
                <span className="font-semibold text-sky-200">
                  {p.status === 'busted' ? '0 pts' : `+${p.liveRoundScore} live`}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sticky Thumb-Zone Action Bar */}
      {view.phase === 'TURN' && isYourTurn && me && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-24px)] max-w-md rounded-2xl bg-[#0e1422]/95 border border-sky-300/35 backdrop-blur-xl p-2 flex items-center gap-2 shadow-2xl">
          <button
            type="button"
            onClick={() => {
              playCardSnap();
              onAction({ type: 'HIT' });
            }}
            className="flex-1 h-11 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-sm tracking-wide cursor-pointer transition shadow"
          >
            HIT (Flip Card)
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
            STAY (+{me.liveRoundScore})
          </button>
        </div>
      )}
    </div>
  );
}
