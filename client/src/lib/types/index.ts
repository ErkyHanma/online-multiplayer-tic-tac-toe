export type playerProps = {
  name: string;
  id: string;
  isPlayerX
  : boolean;
};

export type playersProps = {
  enemy: {
    name: string;
    id: string;
    isPlayerX
    : boolean;
  };
  you: {
    name: string;
    id: string;
    isPlayerX
    : boolean;
  };
};

export type GameState = {
  board: (string | null)[];
  currentTurnPlayerId: string | null;
  winner: string | null;
  turnTimeLeftMs: number | null;
};

export type initialGameProps = playersProps & GameState;

export type OnlineBoardProps = {
  playersData: initialGameProps;
};
