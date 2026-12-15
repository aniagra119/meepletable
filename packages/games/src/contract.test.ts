import { describe, expect, it } from 'vitest';
import { GameRunner, type PlayerSeat } from '@meepletable/engine';
import { ALL_GAMES } from './index.js';

function makeSeats(count: number, supportsTeams: boolean): PlayerSeat[] {
  const avatars = ['🦊', '🐻', '🐸', '🦉', '🐼', '🦁', '🐙', '🦄'];
  const colors = ['#f59e0b', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#ef4444', '#06b6d4', '#84cc16'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Player ${i + 1}`,
    avatar: avatars[i % avatars.length]!,
    color: colors[i % colors.length]!,
    isBot: true,
    connected: true,
    team: supportsTeams ? (i % 2 === 0 ? 'white' : 'black') : undefined,
  }));
}

describe('All 8 Game Plugins Contract Suite', () => {
  for (const game of ALL_GAMES) {
    describe(game.meta.name, () => {
      const playerCount = Math.max(game.meta.minPlayers, Math.min(4, game.meta.maxPlayers));
      const seats = makeSeats(playerCount, game.meta.supportsTeams);

      it('initializes deterministically for the same seed', () => {
        const runner = new GameRunner(game);
        const s1 = runner.init(seats, undefined, 2026);
        const s2 = runner.init(seats, undefined, 2026);
        expect(JSON.stringify(s1.state)).toBe(JSON.stringify(s2.state));
      });

      it('rejects malformed actions and non-active players', () => {
        const runner = new GameRunner(game);
        const snap = runner.init(seats, undefined, 2026);
        const active = runner.getActivePlayers(snap);
        expect(active.length).toBeGreaterThan(0);

        const inactive = seats.find((s) => !active.includes(s.id));
        if (inactive) {
          const res = runner.dispatch(snap, inactive.id, { type: 'BOGUS_ACTION' }, false);
          expect(res.ok).toBe(false);
        }

        const bad = runner.dispatch(snap, active[0]!, { type: 'BOGUS_ACTION' }, false);
        expect(bad.ok).toBe(false);
      });

      it('masks hidden information for spectators and opponents', () => {
        const runner = new GameRunner(game);
        const snap = runner.init(seats, undefined, 2026);
        const specView = runner.maskForViewer(snap, null) as Record<string, unknown>;
        expect(specView).toBeTruthy();

        if (game.meta.id === 'decrypto') {
          const teams = specView.teams as Record<string, { keywords: unknown; currentCode: unknown }>;
          expect(teams.white!.keywords).toBeNull();
          expect(teams.black!.keywords).toBeNull();
          expect(teams.white!.currentCode).toBeNull();
          expect(teams.black!.currentCode).toBeNull();
        } else if (Array.isArray(specView.players)) {
          for (const p of specView.players as Array<{ hand?: unknown; bonusCards?: unknown }>) {
            if ('hand' in p) expect(p.hand).toBeNull();
            if ('bonusCards' in p) expect(p.bonusCards).toBeNull();
          }
        }
      });

      it('completes a full bot-driven simulation from setup() to isGameOver() with valid ranked scores', () => {
        const runner = new GameRunner(game);
        let snap = runner.init(seats, undefined, 777);
        let steps = 0;
        const maxSteps = 1200;

        while (!runner.isGameOver(snap) && steps < maxSteps) {
          const active = runner.getActivePlayers(snap);
          expect(active.length).toBeGreaterThan(0);
          const actorId = active[0]!;
          const action = runner.suggestBotAction(snap, actorId, steps);
          expect(action).not.toBeNull();
          const res = runner.dispatch(snap, actorId, action, false, 1000 + steps);
          if (!res.ok) {
            throw new Error(
              `${game.meta.id} botAction failed at step ${steps} (${actorId}): ${res.error} | action=${JSON.stringify(action)}`,
            );
          }
          snap = res.snapshot;
          steps++;
        }

        expect(runner.isGameOver(snap)).toBe(true);
        const scores = runner.getScores(snap);
        expect(scores).toHaveLength(seats.length);
        for (const sc of scores) {
          expect(Number.isFinite(sc.score)).toBe(true);
          expect(sc.rank).toBeGreaterThanOrEqual(1);
          expect(sc.rank).toBeLessThanOrEqual(seats.length);
        }
      });
    });
  }
});
