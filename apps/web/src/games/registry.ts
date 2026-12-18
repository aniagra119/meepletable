import type React from 'react';
import type { GameBoardProps } from './types';
import { CenturyBoard } from './century-spice-road/Board';
import { JungoBoard } from './jungo/Board';
import { SkullKingBoard } from './skull-king/Board';
import { FarawayBoard } from './faraway/Board';
import { DecryptoBoard } from './decrypto/Board';
import { ClassicArtBoard } from './classic-art/Board';
import { DixitBoard } from './dixit/Board';
import { WingspanBoard } from './wingspan/Board';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const BOARD_REGISTRY: Record<string, React.ComponentType<GameBoardProps<any>>> = {
  'century-spice-road': CenturyBoard,
  jungo: JungoBoard,
  'skull-king': SkullKingBoard,
  faraway: FarawayBoard,
  decrypto: DecryptoBoard,
  'classic-art': ClassicArtBoard,
  dixit: DixitBoard,
  wingspan: WingspanBoard,
};

export function getGameBoard(gameId: string) {
  return BOARD_REGISTRY[gameId] ?? null;
}
