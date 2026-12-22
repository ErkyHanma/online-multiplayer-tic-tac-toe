import type { Socket, Server } from "socket.io";
import determineWinner, {
  O_PLAYER,
  TURN_DURATION_MS,
  X_PLAYER,
} from "./utils/index.js";
import {
  SocketEvents,
  type Board,
  type GameState,
  type Player,
  type RoomData,
  type Rooms,
} from "./utils/types.js";

const rooms: Rooms = {};

export const socketHandler = async (io: Server) => {
  function clearTurnTimer(room: RoomData) {
    if (!room.turnTimer) return;

    clearTimeout(room.turnTimer);
    room.turnTimer = null;
  }

  function getGameState(room: RoomData): GameState {
    return {
      board: room.board,
      currentTurnPlayerId: room.currentTurnPlayer?.id ?? null,
      winner: room.winner,
      turnTimeLeftMs:
        room.turnDeadline === null
          ? null
          : Math.max(0, room.turnDeadline - Date.now()),
    };
  }

  function sendGameState(socket: Socket, room: RoomData) {
    socket.emit(SocketEvents.BOARD_UPDATE, getGameState(room));
  }

  function broadcastGameState(roomCode: string) {
    const room = rooms[roomCode];
    if (!room) return;

    io.to(roomCode).emit(SocketEvents.BOARD_UPDATE, getGameState(room));
  }

  function handleTurnTimeout(roomCode: string, expectedPlayerId: string) {
    const room = rooms[roomCode];
    if (!room || room.winner !== null) return;
    if (room.currentTurnPlayer?.id !== expectedPlayerId) return;

    const nextPlayer = room.players.find(
      (player) => player.id !== expectedPlayerId
    );

    if (!nextPlayer) {
      clearTurnTimer(room);
      room.currentTurnPlayer = null;
      room.turnDeadline = null;
      return;
    }

    startTurn(roomCode, nextPlayer);
    broadcastGameState(roomCode);
  }

  function startTurn(roomCode: string, player: Player) {
    const room = rooms[roomCode];
    if (!room) return;

    clearTurnTimer(room);
    room.currentTurnPlayer = player;
    room.turnDeadline = Date.now() + TURN_DURATION_MS;
    room.turnTimer = setTimeout(
      () => handleTurnTimeout(roomCode, player.id),
      TURN_DURATION_MS
    );
  }

  io.on("connection", (socket) => {
    console.log(`New connection: ${socket.id}`);

    socket.on(SocketEvents.CREATE_ROOM, ({ name, roomCode }) => {
      if (rooms[roomCode]) return;

      rooms[roomCode] = {
        players: [{ name: name, id: socket.id, isPlayerX: true }],
        board: Array(9).fill(null) as Board,
        currentTurnPlayer: null,
        winner: null,
        turnDeadline: null,
        turnTimer: null,
      };

      socket.join(roomCode);

      console.log(`${name} created room ${roomCode}`);
      console.log(rooms);
    });

    socket.on(SocketEvents.JOIN_ROOM_REQUEST, ({ name, roomCode }) => {
      if (!rooms[roomCode]) {
        socket.emit("error", { message: "Room does not exist" });
        return;
      }

      if (rooms[roomCode].players.length === 2) {
        socket.emit("error", { message: "Room is full" });
        return;
      }

      rooms[roomCode].players.push({
        name: name,
        id: socket.id,
        isPlayerX: false,
      });

      socket.join(roomCode);

      io.to(roomCode).emit(SocketEvents.JOIN_ROOM, {
        name: name,
        roomCode: roomCode,
      });
      console.log(`${name} joined room ${roomCode}`);
    });

    socket.on(SocketEvents.GAME_STARTED, ({ roomCode }) => {
      const room = rooms[roomCode];
      if (!room) return;

      const isPlayerInRoom = room.players.some(
        (player) => player.id === socket.id
      );
      if (!isPlayerInRoom) return;

      if (room.players.length !== 2) return;

      const [playerX, playerO] = room.players;
      if (!playerX || !playerO) return;

      const hasGameStarted =
        room.currentTurnPlayer !== null || room.winner !== null;

      if (!hasGameStarted) {
        room.winner = null;
        startTurn(roomCode, playerX);
      }

      const gameData = getGameState(room);

      io.to(playerX.id).emit(SocketEvents.PLAYER_DATA, {
        ...gameData,
        you: playerX,
        enemy: playerO,
      });

      io.to(playerO.id).emit(SocketEvents.PLAYER_DATA, {
        ...gameData,
        you: playerO,
        enemy: playerX,
      });
    });

    socket.on(SocketEvents.PLAYER_MOVE, ({ roomCode, index }) => {
      const room = rooms[roomCode];
      if (!room) return;

      const player = room.players.find((player) => player.id === socket.id);
      if (!player) return;

      const isPlayersTurn = room.currentTurnPlayer?.id === socket.id;
      const isValidCell =
        Number.isInteger(index) &&
        index >= 0 &&
        index < room.board.length &&
        room.board[index] === null;
      const isMoveAllowed =
        room.players.length === 2 &&
        room.winner === null &&
        isPlayersTurn &&
        isValidCell;

      if (!isMoveAllowed) {
        sendGameState(socket, room);
        return;
      }

      const newBoard = [...room.board] as Board;
      newBoard[index] = player.isPlayerX ? X_PLAYER : O_PLAYER;
      room.board = newBoard;

      const winner = determineWinner(room.board);

      if (winner) {
        room.winner = winner;
        room.currentTurnPlayer = null;
        room.turnDeadline = null;
        clearTurnTimer(room);
      } else {
        const nextPlayer = room.players.find(
          (player) => player.id !== socket.id
        );
        if (!nextPlayer) {
          sendGameState(socket, room);
          return;
        }

        startTurn(roomCode, nextPlayer);
      }

      broadcastGameState(roomCode);
    });

    socket.on(SocketEvents.PLAY_AGAIN_REQUEST, ({ roomCode }) => {
      const room = rooms[roomCode];
      if (!room || room.winner === null) return;

      const player = room.players.find((player) => player.id === socket.id);
      if (!player) return;

      socket.to(roomCode).emit(SocketEvents.PLAY_AGAIN_REQUEST, player);
    });

    socket.on(SocketEvents.PLAY_AGAIN, (roomCode) => {
      const room = rooms[roomCode];
      if (!room) return;

      const player = room.players.find((player) => player.id === socket.id);
      if (!player) return;
      if (room.winner === null || room.players.length < 2) return;

      room.board = Array(9).fill(null) as Board;
      room.winner = null;

      // Randomly choose who moves first. Player symbols stay the same.
      const startingPlayer =
        room.players[Math.floor(Math.random() * room.players.length)];
      startTurn(roomCode, startingPlayer);

      io.to(roomCode).emit(SocketEvents.PLAY_AGAIN, getGameState(room));
    });

    // Handle user messages
    socket.on(
      SocketEvents.CHAT_MESSAGE,
      ({ message, roomCode, playerName, playerId }) => {
        socket.to(roomCode).emit(SocketEvents.CHAT_MESSAGE_RECEIVED, {
          message: message,
          playerName: playerName,
          playerId: playerId,
        });
      }
    );

    // handle when the user leaves the room
    async function handlePlayerLeave(
      socket: Socket,
      playerId: string,
      roomCode: string
    ) {
      const room = rooms[roomCode];
      if (!room) return;

      const player = room.players.find((player) => player.id === playerId);
      if (!player) return;

      clearTurnTimer(room);
      room.turnDeadline = null;

      // Leave the player for the room
      await socket.leave(roomCode);

      // Delete the player from the room object
      room.players = room.players.filter((player) => player.id !== playerId);

      delete rooms[roomCode];

      if (room.players.length > 0) {
        socket.to(roomCode).emit(SocketEvents.PLAYER_DISCONNECT, player);
      }

      console.log(`User ${player.name} left room ${roomCode}`);
    }

    socket.on(SocketEvents.LEAVE_ROOM, ({ playerId, roomCode }) => {
      handlePlayerLeave(socket, playerId, roomCode);
    });

    // handle when the user disconnect
    socket.on(SocketEvents.DISCONNECT, () => {
      console.log(`User ${socket.id} disconnected`);

      // Find the room where the user was.
      for (const roomCode in rooms) {
        const room = rooms[roomCode];
        const player = room.players.find((player) => player.id === socket.id);

        if (player) {
          handlePlayerLeave(socket, socket.id, roomCode);
        }
      }
    });
  });
};

export default socketHandler;

//Todo:
//Fix time (Fixed)
//fix first player turn (Fixed)
//add sounds
