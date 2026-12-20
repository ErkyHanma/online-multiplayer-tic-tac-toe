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

export type initialGameProps = playersProps & {
  board: (string | null)[];
  currentTurnPlayerId: string;
};

export type OnlineBoardProps = {
  playersData: initialGameProps;
};

export type boardUpdated = {
  newBoard: (string | null)[];
  nextPlayer: playerProps;
  winner: string | undefined;
};
