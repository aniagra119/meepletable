import React from 'react';
import type { GameBoardProps } from './types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyBoardComponent = React.ComponentType<GameBoardProps<any>>;

const BOARD_REGISTRY: Record<string, React.LazyExoticComponent<AnyBoardComponent>> = {
  'century-spice-road': React.lazy(() =>
    import('./century-spice-road/Board').then((m) => ({ default: m.CenturyBoard as AnyBoardComponent })),
  ),
  jungo: React.lazy(() =>
    import('./jungo/Board').then((m) => ({ default: m.JungoBoard as AnyBoardComponent })),
  ),
  'skull-king': React.lazy(() =>
    import('./skull-king/Board').then((m) => ({ default: m.SkullKingBoard as AnyBoardComponent })),
  ),
  faraway: React.lazy(() =>
    import('./faraway/Board').then((m) => ({ default: m.FarawayBoard as AnyBoardComponent })),
  ),
  decrypto: React.lazy(() =>
    import('./decrypto/Board').then((m) => ({ default: m.DecryptoBoard as AnyBoardComponent })),
  ),
  'classic-art': React.lazy(() =>
    import('./classic-art/Board').then((m) => ({ default: m.ClassicArtBoard as AnyBoardComponent })),
  ),
  dixit: React.lazy(() =>
    import('./dixit/Board').then((m) => ({ default: m.DixitBoard as AnyBoardComponent })),
  ),
  wingspan: React.lazy(() =>
    import('./wingspan/Board').then((m) => ({ default: m.WingspanBoard as AnyBoardComponent })),
  ),
  splendor: React.lazy(() =>
    import('./splendor/Board').then((m) => ({ default: m.SplendorBoard as AnyBoardComponent })),
  ),
  'flip-7': React.lazy(() =>
    import('./flip-7/Board').then((m) => ({ default: m.Flip7Board as AnyBoardComponent })),
  ),
  'flip-7-vengeance': React.lazy(() =>
    import('./flip-7-vengeance/Board').then((m) => ({
      default: m.Flip7VengeanceBoard as AnyBoardComponent,
    })),
  ),
};

export function getGameBoard(gameId: string) {
  return BOARD_REGISTRY[gameId] ?? null;
}
