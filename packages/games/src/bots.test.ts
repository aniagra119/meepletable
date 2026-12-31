import { GameRunner, SeededRNG, type PlayerSeat } from '@meepletable/engine';
import { describe, expect, it } from 'vitest';
import { centurySpiceRoadGame } from './century-spice-road/index.js';
import { classicArtGame } from './classic-art/index.js';
import { decryptoGame } from './decrypto/index.js';
import { WORD_CLUES } from './decrypto/clues.js';
import { DECRYPTO_WORDS } from './decrypto/data.js';
import { dixitGame } from './dixit/index.js';
import { farawayGame } from './faraway/index.js';
import { flip7Game } from './flip-7/index.js';
import { flip7VengeanceGame } from './flip-7-vengeance/index.js';
import { ALL_GAMES } from './index.js';
import { jungoGame } from './jungo/index.js';
import { skullKingGame } from './skull-king/index.js';
import { splendorGame } from './splendor/index.js';
import { wingspanGame } from './wingspan/index.js';
import { BIRD_DECK, BONUS_CARDS } from './wingspan/data.js';

function seats(count: number): PlayerSeat[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Bot ${i + 1}`,
    avatar: '🎲',
    color: '#d4b982',
    isBot: true,
    connected: true,
    ...(count >= 4 ? { team: i % 2 === 0 ? 'white' : 'black' } : {}),
  }));
}

describe('Upgraded Tactical & Chill Bot AI across all 8 games', () => {
  it('Skull King: bids 0 on weak hand, avoids SK into Mermaid, plays Mermaid onto SK, and ducks when bid met', () => {
    const rng = new SeededRNG(42);
    const base = skullKingGame.setup(seats(4), skullKingGame.defaultOptions, rng);

    // 1. Weak hand -> bids 0
    const weakState = {
      ...base,
      phase: 'BIDDING' as const,
      players: base.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              hand: [
                { id: 'p2', kind: 'number' as const, suit: 'parrot' as const, value: 2, label: 'Parrot 2' },
                { id: 'c4', kind: 'number' as const, suit: 'chest' as const, value: 4, label: 'Chest 4' },
                { id: 'e1', kind: 'escape' as const, label: 'Escape' },
              ],
            }
          : p,
      ),
    };
    const bidAct = skullKingGame.botAction(weakState, 'p1', rng, 'tactical');
    expect(bidAct).toEqual({ type: 'SUBMIT_BID', bid: 0 });

    // 2. Mermaid already in trick + wantWin -> avoids throwing Skull King into Mermaid
    const skVsMermaid = {
      ...base,
      phase: 'TRICK_PLAY' as const,
      ledSuit: null,
      suitLockedNone: true,
      trick: [
        { playerId: 'p2', card: { id: 'm1', kind: 'mermaid' as const, label: 'Sirena' } },
      ],
      players: base.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              bid: 2,
              tricksWon: 0,
              hand: [
                { id: 'sk', kind: 'skull_king' as const, label: 'Skull King' },
                { id: 'pr', kind: 'pirate' as const, label: 'Rosie' },
              ],
            }
          : p,
      ),
    };
    expect(skullKingGame.botAction(skVsMermaid, 'p1', rng, 'tactical')).toEqual({
      type: 'PLAY_CARD',
      cardId: 'pr',
    });

    // 3. Skull King in trick + wantWin -> plays Mermaid to lure SK for +40 bonus!
    const mermaidVsSk = {
      ...skVsMermaid,
      trick: [
        { playerId: 'p2', card: { id: 'sk0', kind: 'skull_king' as const, label: 'Skull King' } },
      ],
      players: base.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              bid: 2,
              tricksWon: 0,
              hand: [
                { id: 'mm', kind: 'mermaid' as const, label: 'Alyra' },
                { id: 'jr14', kind: 'number' as const, suit: 'jolly_roger' as const, value: 14, label: 'JR 14' },
              ],
            }
          : p,
      ),
    };
    expect(skullKingGame.botAction(mermaidVsSk, 'p1', rng, 'tactical')).toEqual({
      type: 'PLAY_CARD',
      cardId: 'mm',
    });

    // 4. Bid already met -> ducks using non-winning card (sluffs high parrot safely, saves escape)
    const duckState = {
      ...base,
      phase: 'TRICK_PLAY' as const,
      ledSuit: 'parrot' as const,
      suitLockedNone: false,
      trick: [
        { playerId: 'p2', card: { id: 'p13', kind: 'number' as const, suit: 'parrot' as const, value: 13, label: 'Parrot 13' } },
      ],
      players: base.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              bid: 1,
              tricksWon: 1,
              hand: [
                { id: 'p12', kind: 'number' as const, suit: 'parrot' as const, value: 12, label: 'Parrot 12' },
                { id: 'e2', kind: 'escape' as const, label: 'Escape' },
              ],
            }
          : p,
      ),
    };
    expect(skullKingGame.botAction(duckState, 'p1', rng, 'tactical')).toEqual({
      type: 'PLAY_CARD',
      cardId: 'p12',
    });
  });

  it('Century: uses multi-repeat trade to reach point card and prefers Gold coin slot effective VP', () => {
    const rng = new SeededRNG(7);
    const base = centurySpiceRoadGame.setup(seats(2), centurySpiceRoadGame.defaultOptions, rng);

    // Claim slot 0 (12 + 3 gold = 15) over slot 1 (13 + 1 silver = 14)
    const claimState = {
      ...base,
      goldCoinsRemaining: 4,
      silverCoinsRemaining: 4,
      pointRow: [
        { id: 'pt0', points: 12, cost: { yellow: 1, red: 0, green: 0, brown: 0 } },
        { id: 'pt1', points: 13, cost: { yellow: 1, red: 0, green: 0, brown: 0 } },
      ],
      players: base.players.map((p, i) =>
        i === 0 ? { ...p, caravan: { yellow: 2, red: 0, green: 0, brown: 0 } } : p,
      ),
    };
    expect(centurySpiceRoadGame.botAction(claimState, 'p1', rng, 'tactical')).toEqual({
      type: 'CLAIM_POINT',
      rowIndex: 0,
    });

    // Multi-repeat trade unlocks target point card immediately
    const tradeState = {
      ...base,
      pointRow: [{ id: 'target', points: 14, cost: { yellow: 0, red: 2, green: 0, brown: 0 } }],
      players: base.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              caravan: { yellow: 2, red: 0, green: 0, brown: 0 },
              hand: [
                {
                  id: 't1',
                  kind: 'trade' as const,
                  label: '1Y->1R',
                  give: { yellow: 1 },
                  receive: { red: 1 },
                },
              ],
              discard: [],
            }
          : p,
      ),
    };
    expect(centurySpiceRoadGame.botAction(tradeState, 'p1', rng, 'tactical')).toEqual({
      type: 'PLAY_MERCHANT',
      cardId: 't1',
      repeat: 2,
    });
  });

  it('Wingspan: opening draft discards unneeded food, feeder picks needed die, and optional tuck activates', () => {
    const rng = new SeededRNG(12);
    const base = wingspanGame.setup(seats(2), wingspanGame.defaultOptions, rng);
    const seedBird = BIRD_DECK.find((b) => b.foodCost.includes('seed'))!;
    const rodentBird = BIRD_DECK.find((b) => b.foodCost.includes('rodent'))!;

    const draftState = {
      ...base,
      phase: 'OPENING_DRAFT' as const,
      players: base.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              draftPool: [seedBird, rodentBird],
              bonusDraftPool: [BONUS_CARDS[0]!],
            }
          : p,
      ),
    };
    const draftAct = wingspanGame.botAction(draftState, 'p1', rng, 'tactical');
    expect(draftAct?.type).toBe('SUBMIT_OPENING_DRAFT');
    if (draftAct?.type === 'SUBMIT_OPENING_DRAFT') {
      const keptBirds = draftState.players[0]!.draftPool!.filter((b) =>
        draftAct.keepBirdIds.includes(b.id),
      );
      const neededFoods = new Set(
        keptBirds.flatMap((b) => b.foodCost.filter((f) => f !== 'wild')),
      );
      // Every discarded food should be unneeded when there are enough unneeded food types
      if (5 - neededFoods.size >= draftAct.keepBirdIds.length) {
        for (const df of draftAct.discardFoods) {
          expect(neededFoods.has(df)).toBe(false);
        }
      }
    }

    // Optional tuck picks worst card when hand >= 2
    const tuckState = {
      ...base,
      phase: 'RESOLVING' as const,
      pendingStep: {
        kind: 'OPTIONAL_TUCK' as const,
        playerId: 'p1',
        habitat: 'forest' as const,
        slotIndex: 0,
        reward: 'egg' as const,
        rewardCount: 1,
        sourceLabel: 'Test',
      },
      players: base.players.map((p, i) =>
        i === 0 ? { ...p, hand: [BIRD_DECK[0]!, BIRD_DECK[1]!] } : p,
      ),
    };
    expect(wingspanGame.botAction(tuckState, 'p1', rng, 'tactical')?.type).toBe('TUCK_CARD');

    // Feeder picks die needed by top bird in hand
    const feederState = {
      ...base,
      phase: 'RESOLVING' as const,
      birdfeeder: ['fish', 'seed', 'fruit'] as const as typeof base.birdfeeder,
      pendingStep: {
        kind: 'PICK_FEEDER_DICE' as const,
        playerId: 'p1',
        remaining: 1,
        sourceLabel: 'Forest',
      },
      players: base.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              food: { invertebrate: 0, seed: 0, fish: 0, fruit: 0, rodent: 0 },
              hand: [
                {
                  ...seedBird,
                  points: 9,
                  foodCost: ['seed' as const],
                },
              ],
            }
          : p,
      ),
    };
    expect(wingspanGame.botAction(feederState, 'p1', rng, 'tactical')).toEqual({
      type: 'TAKE_FEEDER_DIE',
      dieIndex: 1,
    });
  });

  it('Classic Art: protects active bet and skips risky opening bet on weak hands', () => {
    const rng = new SeededRNG(55);
    const base = classicArtGame.setup(seats(3), classicArtGame.defaultOptions, rng);

    // Protect existing Portraits le3 bet (net currently 3) instead of breaking it
    const protectState = {
      ...base,
      phase: 'FINAL_ROUND' as const,
      gallery: {
        ...base.gallery,
        portraits: [
          { id: 'g1', exhibition: 'portraits' as const, value: 1 as const, title: 'G1' },
          { id: 'g2', exhibition: 'portraits' as const, value: 1 as const, title: 'G2' },
          { id: 'g3', exhibition: 'portraits' as const, value: 1 as const, title: 'G3' },
        ],
      },
      bets: [
        { playerId: 'p1', exhibition: 'portraits' as const, slotId: 'le3' as const, isHighRisk: true, tokenCount: 2 as const, multiplier: 3 as const },
      ],
      players: base.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              tokensRemaining: 0,
              hand: [
                { id: 'bad1', exhibition: 'portraits' as const, value: 1 as const, title: 'B1' },
                { id: 'safe1', exhibition: 'landscapes' as const, value: 1 as const, title: 'S1' },
                { id: 'safe2', exhibition: 'mythology' as const, value: 1 as const, title: 'S2' },
              ],
            }
          : p,
      ),
    };
    const playAct = classicArtGame.botAction(protectState, 'p1', rng, 'tactical');
    expect(playAct?.type).toBe('PLAY_TURN');
    if (playAct?.type === 'PLAY_TURN') {
      expect(playAct.cardIds.sort()).toEqual(['safe1', 'safe2']);
      expect(playAct.discardCardId).toBe('bad1');
    }
  });

  it('Faraway: chooses highest-scoring sanctuary via exact reverse scoring (not index 0)', () => {
    const rng = new SeededRNG(19);
    const base = farawayGame.setup(seats(2), farawayGame.defaultOptions, rng);
    const sancState = {
      ...base,
      phase: 'SANCTUARY_AND_DRAFT' as const,
      players: base.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              needsSanctuaryPick: true,
              tableau: [
                {
                  id: 't1',
                  duration: 20,
                  biome: 'red' as const,
                  night: false,
                  clue: false,
                  wonders: { stone: 0, chimera: 0, thistle: 0 },
                  prerequisites: { chimera: 2 },
                  quest: { type: 'flat' as const, points: 15, label: '+15' },
                },
              ],
              sanctuaries: [],
              sanctuaryChoices: [
                {
                  id: 'weak',
                  biome: 'blue' as const,
                  night: false,
                  clue: false,
                  wonders: { stone: 0, chimera: 0, thistle: 0 },
                  quest: { type: 'none' as const, label: '' },
                },
                {
                  id: 'winner',
                  biome: 'red' as const,
                  night: false,
                  clue: true,
                  wonders: { stone: 0, chimera: 2, thistle: 0 },
                  quest: { type: 'flat' as const, points: 4, label: '+4' },
                },
              ],
            }
          : p,
      ),
    };
    expect(farawayGame.botAction(sancState, 'p1', rng, 'tactical')).toEqual({
      type: 'PICK_SANCTUARY',
      sanctuaryId: 'winner',
    });
  });

  it('Jungo: prefers combo that stitches adjacent matching cards together', () => {
    const rng = new SeededRNG(3);
    const base = jungoGame.setup(seats(2), jungoGame.defaultOptions, rng);
    const state = {
      ...base,
      phase: 'TURN' as const,
      table: null,
      players: base.players.map((p, i) =>
        i === 0
          ? {
              ...p,
              // Playing middle "2" merges the two "7"s into a contiguous pair!
              hand: [
                { id: 'c1', values: [7] as const },
                { id: 'c2', values: [2] as const },
                { id: 'c3', values: [7] as const },
                { id: 'c4', values: [3] as const },
              ],
            }
          : p,
      ),
    };
    expect(jungoGame.botAction(state, 'p1', rng, 'tactical')).toEqual({
      type: 'PLAY_COMBO',
      startIndex: 1,
      endIndex: 1,
      declaredValue: 2,
    });
  });

  it('Decrypto: covers every word with 4 non-leaking clues, decrypts own clues, and intercepts from history only', () => {
    for (const word of DECRYPTO_WORDS) {
      const bank = WORD_CLUES[word];
      expect(bank, `Missing clues for ${word}`).toBeDefined();
      expect(bank!.length).toBe(4);
      const unique = new Set(bank!.map((c) => c.toLowerCase()));
      expect(unique.size, `Duplicate clues for ${word}`).toBe(4);
      for (const c of bank!) {
        expect(c.toLowerCase()).not.toContain('cue-');
        expect(c.toLowerCase()).not.toBe(word.toLowerCase());
      }
    }

    const rng = new SeededRNG(99);
    const base = decryptoGame.setup(seats(4), decryptoGame.defaultOptions, rng);
    const wTeam = base.teams.white;
    const bTeam = base.teams.black;
    const wCode = [1, 2, 3] as [number, number, number];
    const bCode = [4, 2, 1] as [number, number, number];

    const encState = {
      ...base,
      roundNumber: 2,
      phase: 'ENCRYPT' as const,
      teams: {
        white: {
          ...wTeam,
          keywords: ['ANCHOR', 'APPLE', 'ARCH', 'ARMOR'] as [string, string, string, string],
          currentCode: wCode,
          pendingClues: null,
        },
        black: {
          ...bTeam,
          keywords: ['BANANA', 'BARN', 'BAT', 'BEACH'] as [string, string, string, string],
          currentCode: bCode,
          pendingClues: ['Towel', 'Hay', 'Peel'] as [string, string, string],
          history: [
            {
              round: 1,
              encryptorId: bTeam.playerIds[0]!,
              clues: ['Yellow', 'Red', 'Shore'] as [string, string, string],
              code: [1, 2, 4] as [number, number, number],
              decryptGuess: [1, 2, 4] as [number, number, number],
              decryptCorrect: true,
              interceptGuess: null,
              interceptCorrect: null,
            },
          ],
        },
      },
    };
    const encAct = decryptoGame.botAction(encState, wTeam.playerIds[0]!, rng, 'tactical');
    expect(encAct?.type).toBe('SUBMIT_CLUES');
    if (encAct?.type === 'SUBMIT_CLUES') {
      for (const c of encAct.clues) {
        expect(c.startsWith('Cue-')).toBe(false);
      }
    }

    // Own team decrypts its clues accurately
    const guessState = {
      ...encState,
      phase: 'GUESS' as const,
      teams: {
        ...encState.teams,
        white: {
          ...encState.teams.white,
          pendingClues: ['Harbor', 'Orchard', 'Keystone'] as [string, string, string],
          pendingDecrypt: null,
          pendingIntercept: null,
        },
      },
    };
    expect(decryptoGame.botAction(guessState, wTeam.playerIds[1]!, rng, 'tactical')).toEqual({
      type: 'SUBMIT_DECRYPT',
      guess: [1, 2, 3],
    });

    // Interception uses history ONLY (verify identical result even if opponent keywords were scrubbed!)
    const interceptState = {
      ...guessState,
      teams: {
        ...guessState.teams,
        white: { ...guessState.teams.white, pendingDecrypt: [1, 2, 3] as [number, number, number] },
        black: {
          ...guessState.teams.black,
          // Deliberately fake keywords to prove interception never cheats
          keywords: ['ZZZZ1', 'ZZZZ2', 'ZZZZ3', 'ZZZZ4'] as [string, string, string, string],
        },
      },
    };
    expect(decryptoGame.botAction(interceptState, wTeam.playerIds[1]!, rng, 'tactical')).toEqual({
      type: 'SUBMIT_INTERCEPT',
      guess: [4, 2, 1],
    });
  });

  it('Dixit: chooses motif-aligned card when voting and submitting decoys', () => {
    const rng = new SeededRNG(21);
    const base = dixitGame.setup(seats(4), dixitGame.defaultOptions, rng);
    const targetCard = {
      id: 'd-owl',
      num: 1,
      title: 'Clockwork Owl',
      sky: 'starfield' as const,
      motif: 'clockwork_owl' as const,
      palette: ['#000', '#111', '#222'] as [string, string, string],
      accent: '#fff',
      seed: 1,
    };
    const unrelatedCard = {
      id: 'd-boat',
      num: 2,
      title: 'Paper Boat',
      sky: 'solar' as const,
      motif: 'paper_boat' as const,
      palette: ['#000', '#111', '#222'] as [string, string, string],
      accent: '#fff',
      seed: 2,
    };

    const voteState = {
      ...base,
      phase: 'VOTE' as const,
      clue: 'Gears behind wide eyes',
      pool: [
        { ownerId: 'p2', card: unrelatedCard, slotIndex: 0, voterIds: [] },
        { ownerId: 'p3', card: targetCard, slotIndex: 1, voterIds: [] },
      ],
    };
    expect(dixitGame.botAction(voteState, 'p1', rng, 'tactical')).toEqual({
      type: 'SUBMIT_VOTE',
      slotIndex: 1,
    });
  });

  it('Splendor: prefers buying an affordable high-VP card over taking gems', () => {
    const rng = new SeededRNG(41);
    const base = splendorGame.setup(seats(2), splendorGame.defaultOptions, rng);
    const winningCard = {
      id: 'sp-win',
      tier: 3 as const,
      bonus: 'blue' as const,
      points: 5,
      cost: { white: 2, blue: 0, green: 0, red: 0, black: 0 },
    };
    const state = {
      ...base,
      turnIndex: 0,
      phase: 'PLAY' as const,
      market: { ...base.market, 3: [winningCard, null, null, null] },
      players: [
        { ...base.players[0]!, tokens: { white: 2, blue: 0, green: 0, red: 0, black: 0, gold: 0 } },
        base.players[1]!,
      ],
    };
    const act = splendorGame.botAction(state, 'p1', rng, 'tactical');
    expect(act).toEqual({ type: 'BUY_CARD', source: 'market', tier: 3, cardId: 'sp-win' });
  });

  it('Flip 7: stays when holding high score with high bust risk and hits when shielded', () => {
    const rng = new SeededRNG(42);
    const base = flip7Game.setup(seats(2), flip7Game.defaultOptions, rng);
    const riskyNums = [12, 11, 10, 9].map((v) => ({
      id: `n-${v}`,
      kind: 'number' as const,
      value: v,
      label: String(v),
    }));
    const state = {
      ...base,
      phase: 'TURN' as const,
      turnIndex: 0,
      pendingActions: [],
      dealingQueue: [],
      players: [
        { ...base.players[0]!, status: 'active' as const, numbers: riskyNums, modifiers: [], hasSecondChance: false, secondChanceCard: null },
        { ...base.players[1]!, status: 'active' as const, numbers: [], modifiers: [], hasSecondChance: false, secondChanceCard: null },
      ],
    };
    expect(flip7Game.botAction(state, 'p1', rng, 'tactical')).toEqual({ type: 'STAY' });
    const shielded = {
      ...state,
      players: [{ ...state.players[0]!, hasSecondChance: true }, state.players[1]!],
    };
    expect(flip7Game.botAction(shielded, 'p1', rng, 'tactical')).toEqual({ type: 'HIT' });
  });

  it('Flip 7 Vengeance: targets leader with red penalty and picks safe high steal', () => {
    const rng = new SeededRNG(43);
    const base = flip7VengeanceGame.setup(seats(3), flip7VengeanceGame.defaultOptions, rng);
    const modState = {
      ...base,
      phase: 'RESOLVE_MODIFIER' as const,
      dealingQueue: [],
      pendingQueue: [
        {
          kind: 'modifier' as const,
          ownerId: 'p1',
          card: { id: 'm-div', kind: 'modifier' as const, mod: 'div_2' as const, label: '÷2', amount: 2 },
        },
      ],
      players: [
        { ...base.players[0]!, status: 'active' as const, score: 20, numbers: [{ id: 'a1', kind: 'number' as const, value: 4, label: '4' }], modifiers: [] },
        { ...base.players[1]!, status: 'stayed' as const, score: 110, numbers: [{ id: 'b1', kind: 'number' as const, value: 13, label: '13' }], modifiers: [] },
        { ...base.players[2]!, status: 'active' as const, score: 40, numbers: [{ id: 'c1', kind: 'number' as const, value: 3, label: '3' }], modifiers: [] },
      ],
    };
    expect(flip7VengeanceGame.botAction(modState, 'p1', rng, 'tactical')).toEqual({
      type: 'ASSIGN_MODIFIER',
      targetPlayerId: 'p2',
    });

    const stealState = {
      ...base,
      phase: 'RESOLVE_ACTION' as const,
      dealingQueue: [],
      pendingQueue: [
        {
          kind: 'action' as const,
          ownerId: 'p1',
          card: { id: 'st-1', kind: 'action' as const, action: 'steal' as const, label: 'Steal' },
        },
      ],
      players: [
        { ...base.players[0]!, status: 'active' as const, numbers: [{ id: 'a8', kind: 'number' as const, value: 8, label: '8' }], modifiers: [] },
        { ...base.players[1]!, status: 'stayed' as const, numbers: [{ id: 'b8', kind: 'number' as const, value: 8, label: '8' }, { id: 'b12', kind: 'number' as const, value: 12, label: '12' }], modifiers: [] },
        { ...base.players[2]!, status: 'active' as const, numbers: [{ id: 'c4', kind: 'number' as const, value: 4, label: '4' }], modifiers: [] },
      ],
    };
    expect(flip7VengeanceGame.botAction(stealState, 'p1', rng, 'tactical')).toEqual({
      type: 'RESOLVE_ACTION',
      targetPlayerId: 'p2',
      cardId: 'b12',
    });
  });

  it('GameRunner.suggestBotAction supports both chill and tactical across all games', () => {
    for (const game of ALL_GAMES) {
      const runner = new GameRunner(game);
      const count = Math.max(game.meta.minPlayers, game.meta.supportsTeams ? 4 : 2);
      const snap = runner.init(seats(count), game.defaultOptions, 123);
      const active = runner.getActivePlayers(snap)[0]!;
      const tactical = runner.suggestBotAction(snap, active, 1, 'tactical');
      const chill = runner.suggestBotAction(snap, active, 1, 'chill');
      expect(tactical, `${game.meta.id} tactical null`).not.toBeNull();
      expect(chill, `${game.meta.id} chill null`).not.toBeNull();
      expect(runner.dispatch(snap, active, tactical!, true).ok).toBe(true);
      expect(runner.dispatch(snap, active, chill!, true).ok).toBe(true);
    }
  });
});
