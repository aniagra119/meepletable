import type { GameMeta, PlayerSeat } from '@meepletable/engine';

export interface GameBoardProps<TView = unknown> {
  view: TView;
  viewerId: string | null;
  players: PlayerSeat[];
  activePlayerIds: string[];
  isYourTurn: boolean;
  game: GameMeta;
  hintsEnabled: boolean;
  onOpenRules: () => void;
  onAction: (action: unknown) => void;
}
