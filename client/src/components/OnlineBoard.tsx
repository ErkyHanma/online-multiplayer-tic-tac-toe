import { X_PLAYER, O_PLAYER, playAudio } from "@/constants";
import Square from "./Square";
import { useEffect, useRef, useState } from "react";
import { socket } from "@/socket";
import { useLocation, useNavigate } from "react-router";
import Chat from "./Chat";
import { GameState, OnlineBoardProps, playerProps } from "@/lib/types";
import GameOptions from "./GameOptions";
import Counter from "./Counter";
import { useToast } from "@/hooks/use-toast";
import PlayAgainBtn from "./PlayAgainBtn";
import ThemeSwitcher from "./ThemeSwitcher";
import { playSound } from "@/lib/utils";

const OnlineBoard = ({ playersData }: OnlineBoardProps) => {
  const [boardData, setBoardData] = useState<(string | null)[]>(
    () => playersData.board,
  );
  const [isYourTurn, setIsYourTurn] = useState(
    () => playersData.currentTurnPlayerId === playersData.you.id,
  );
  const [winner, setWinner] = useState<string | null>(
    () => playersData.winner,
  );
  const [turnDeadline, setTurnDeadline] = useState<number | null>(() =>
    playersData.turnTimeLeftMs === null
      ? null
      : Date.now() + playersData.turnTimeLeftMs,
  );
  const [isMovePending, setIsMovePending] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { toast, dismiss } = useToast();
  const roomCode = location.pathname.split("/")[2];
  const playAgainToastIdRef = useRef<string | null>(null);
  const dismissToastRef = useRef(dismiss);
  dismissToastRef.current = dismiss;

  useEffect(() => {
    return () => {
      if (playAgainToastIdRef.current === null) return;
      dismissToastRef.current(playAgainToastIdRef.current);
      playAgainToastIdRef.current = null;
    };
  }, []);

  useEffect(() => {
    const applyGameState = ({
      board,
      currentTurnPlayerId,
      winner,
      turnTimeLeftMs,
    }: GameState) => {
      setBoardData(board);
      setIsYourTurn(currentTurnPlayerId === playersData.you.id);
      setWinner(winner);
      setTurnDeadline(
        turnTimeLeftMs === null ? null : Date.now() + turnTimeLeftMs,
      );
      setIsMovePending(false);
    };

    const handlePlayAgainRequest = (player: playerProps) => {
      const { id } = toast({
        title: `${player.name} wants to play again?`,
        duration: Infinity,
        description: (
          <button
            onClick={() => {
              socket.emit("play-again", roomCode);
              dismiss(id);
              playAgainToastIdRef.current = null;
            }}
            className="rounded-lg border bg-gray-900 p-1 px-3 font-semibold hover:bg-gray-800"
          >
            Accept
          </button>
        ),
      });
      playAgainToastIdRef.current = id;
    };

    const handlePlayAgain = (gameState: GameState) => {
      if (playAgainToastIdRef.current !== null) {
        dismiss(playAgainToastIdRef.current);
        playAgainToastIdRef.current = null;
      }
      applyGameState(gameState);
    };

    const handlePlayerDiscconect = (value: playerProps) => {
      if (playAgainToastIdRef.current !== null) {
        dismiss(playAgainToastIdRef.current);
        playAgainToastIdRef.current = null;
      }

      toast({
        title: `Player ${value.name} left the room`,
        description: `Returning to the lobby ...`,
      });

      setTimeout(() => {
        navigate("/online");
      }, 5000);
    };

    socket.on("board-update", applyGameState);
    socket.on("play-again-request", handlePlayAgainRequest);
    socket.on("play-again", handlePlayAgain);
    socket.on("player-disconnect", handlePlayerDiscconect);

    return () => {
      socket.off("board-update", applyGameState);
      socket.off("play-again-request", handlePlayAgainRequest);
      socket.off("play-again", handlePlayAgain);
      socket.off("player-disconnect", handlePlayerDiscconect);
    };
  }, [playersData, roomCode, navigate, toast, dismiss]);

  const handleClick = (index: number) => {
    const canPlaceMark =
      boardData[index] === null && isYourTurn && !winner && !isMovePending;

    if (!canPlaceMark) return;

    playSound(playAudio);
    setIsMovePending(true);

    socket.emit("player-move", {
      roomCode: roomCode,
      index: index,
    });
  };

  return (
    <div className="flex w-full flex-col items-center gap-6 border-gray-900 bg-inherit p-8 dark:border-gray-700 md:rounded-lg md:border-2 lg:w-[1000px]">
      <div className="flex w-full flex-col gap-1">
        <div className="flex items-end justify-between border-b-2 border-gray-900 pb-2 dark:border-gray-700">
          <p className="text-lg font-medium">
            {winner
              ? winner === "Draw"
                ? "Draw"
                : winner === (playersData?.you.isPlayerX ? X_PLAYER : O_PLAYER)
                  ? "You Win"
                  : "You Lose"
              : isYourTurn
                ? `Your turn (${playersData?.you.isPlayerX ? X_PLAYER : O_PLAYER})`
                : `Player (${playersData?.enemy.isPlayerX ? X_PLAYER : O_PLAYER}) is picking`}
          </p>

          {!winner ? (
            <Counter turnDeadline={turnDeadline} />
          ) : (
            <PlayAgainBtn roomCode={roomCode} playersData={playersData} />
          )}
        </div>
      </div>

      <div className="flex w-full flex-col justify-center gap-8 md:flex-row">
        <div className="w-full">
          <div
            className={`grid grid-cols-3 ${!isYourTurn && "bg-gray-300 dark:bg-gray-900"} h-[300px] sm:h-[350px]`}
          >
            {boardData.map((item, idx) => (
              <Square
                key={idx}
                value={item}
                isYourTurn={isYourTurn && !isMovePending}
                OnClick={() => handleClick(idx)}
              />
            ))}
          </div>
        </div>
        <Chat roomCode={roomCode} playerData={playersData.you} />
      </div>

      <div className="mt-2 flex w-full flex-col gap-2">
        <div className="flex justify-between border-t-2 border-gray-900 pt-2 dark:border-gray-700">
          <p className="font-semibold">
            <span>{` ${playersData?.you.name} (You)`} </span> vs
            <span>{` ${playersData?.enemy.name}`}</span>
          </p>
          <div className="flex items-center justify-center gap-2">
            <ThemeSwitcher />
            <GameOptions />
          </div>
        </div>
      </div>
    </div>
  );
};

export default OnlineBoard;
