import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { Server, type Socket } from "socket.io";
import { GameEngine, type LobbyPlayer } from "./core/engine.js";
import type {
  ActionBroadcast,
  EngineIO,
  HandStartedPayload,
  PlayerAction,
  RequestActionPayload,
} from "./core/types.js";

const PORT = Number(process.env.PORT ?? 3000);
const FRONTEND_URL = process.env.FRONTEND_URL ?? "*";
const QUEUE_WAIT_MS = 15_000;
const TABLE_SIZE = 6;

const matchQueue: string[] = [];
const activeGames = new Map<string, GameSession>();

const BOT_POOL = [
  "bot_tight_1",
  "bot_casual_1",
  "bot_whale_1",
  "bot_tight_2",
  "bot_casual_2",
  "bot_whale_2",
] as const;

let queueTimer: ReturnType<typeof setTimeout> | null = null;
let botNameCursor = 0;

const httpServer = createServer();
const io = new Server(httpServer, {
  cors: { origin: FRONTEND_URL === "*" ? "*" : FRONTEND_URL.split(",") },
});

type PendingAction = {
  resolve: (action: PlayerAction) => void;
  timer: ReturnType<typeof setTimeout>;
};

class GameSession {
  readonly gameId: string;
  readonly lobby: LobbyPlayer[];
  readonly engine: GameEngine;
  private readonly humanSocketIds: string[];
  private readonly socketToSeat = new Map<string, number>();
  private readonly seatToLobby = new Map<number, LobbyPlayer>();
  private readonly pendingActions = new Map<string, PendingAction>();

  constructor(gameId: string, lobby: LobbyPlayer[]) {
    this.gameId = gameId;
    this.lobby = lobby;
    this.humanSocketIds = lobby
      .filter((p) => !p.isBot && p.socketId)
      .map((p) => p.socketId!);

    for (const p of lobby) {
      this.seatToLobby.set(p.seat, p);
      if (p.socketId) {
        this.socketToSeat.set(p.socketId, p.seat);
      }
    }

    const ioAdapter = this.createEngineIO();
    this.engine = new GameEngine(lobby, ioAdapter, gameId);
  }

  private actionKey(seat: number): string {
    return `${this.gameId}:${seat}`;
  }

  private createEngineIO(): EngineIO {
    return {
      requestAction: (payload) => this.requestPlayerAction(payload),
      broadcastAction: (payload) => this.broadcastAction(payload),
      onHandStarted: (payload) => this.emitHandStarted(payload),
    };
  }

  private emitHandStarted(payload: HandStartedPayload): void {
    for (const socketId of this.humanSocketIds) {
      const seat = this.socketToSeat.get(socketId);
      if (seat === undefined) continue;

      io.to(socketId).emit("hand_started", {
        ...payload,
        holeCards: this.engine.getHoleCardsForHumanSeat(seat),
      });
    }
  }

  private requestPlayerAction(
    payload: RequestActionPayload,
  ): Promise<PlayerAction> {
    const lobbyPlayer = this.seatToLobby.get(payload.seat);
    if (!lobbyPlayer?.socketId) {
      return Promise.reject(
        new Error(`시트 ${payload.seat}에 연결된 유저 소켓이 없습니다.`),
      );
    }

    const socket = io.sockets.sockets.get(lobbyPlayer.socketId);
    if (!socket) {
      return Promise.reject(new Error("유저 소켓이 오프라인입니다."));
    }

    return new Promise<PlayerAction>((resolve) => {
      const key = this.actionKey(payload.seat);

      const existing = this.pendingActions.get(key);
      if (existing) {
        clearTimeout(existing.timer);
        this.pendingActions.delete(key);
      }

      console.log(
        `[액션 요청] game=${this.gameId} 시트 ${payload.seat} | ${payload.street} | toCall=${payload.toCall}`,
      );

      socket.emit("request_action", payload);

      const timer = setTimeout(() => {
        this.pendingActions.delete(key);
        this.engine.markSitOut(payload.seat);
        const fallback: PlayerAction =
          payload.toCall === 0 ? { action: "CALL" } : { action: "FOLD" };
        console.log(
          `[타임아웃] 시트 ${payload.seat} → ${fallback.action} + Sit-out`,
        );
        resolve(fallback);
      }, payload.timeoutMs);

      this.pendingActions.set(key, { resolve, timer });
    });
  }

  public submitPlayerAction(
    socketId: string,
    action: PlayerAction,
  ): { ok: boolean; message?: string } {
    const seat = this.socketToSeat.get(socketId);
    if (seat === undefined) {
      return { ok: false, message: "게임에 참여 중이 아닙니다." };
    }

    const key = this.actionKey(seat);
    const pending = this.pendingActions.get(key);
    if (!pending) {
      return { ok: false, message: "현재 당신의 턴이 아닙니다." };
    }

    clearTimeout(pending.timer);
    this.pendingActions.delete(key);
    console.log(
      `[액션 수신] game=${this.gameId} 시트 ${seat} → ${action.action}` +
        (action.amount !== undefined ? ` ${action.amount}` : ""),
    );
    pending.resolve(action);
    return { ok: true };
  }

  private broadcastAction(payload: ActionBroadcast): void {
    for (const socketId of this.humanSocketIds) {
      const seat = this.socketToSeat.get(socketId);
      const holeCards =
        seat !== undefined
          ? this.engine.getHoleCardsForHumanSeat(seat)
          : [];

      io.to(socketId).emit("player_action_broadcast", {
        ...payload,
        holeCards,
      });
    }
  }

  public async start(): Promise<void> {
    try {
      await this.engine.runGame();
    } finally {
      for (const socketId of this.humanSocketIds) {
        const socket = io.sockets.sockets.get(socketId);
        if (socket) {
          socket.data.inGame = false;
          socket.data.gameId = undefined;
          socket.data.seat = undefined;
        }
      }
      activeGames.delete(this.gameId);
      console.log(`[세션 종료] gameId=${this.gameId}`);
    }
  }
}

type GameStartedPayload = {
  gameId: string;
  seat: number;
  table: Array<{ seat: number; id: string; isBot: boolean }>;
  holeCards: string[];
  board: string[];
};

function isInQueue(socketId: string): boolean {
  return matchQueue.includes(socketId);
}

function clearQueueTimer(): void {
  if (queueTimer) {
    clearTimeout(queueTimer);
    queueTimer = null;
  }
}

function scheduleQueueTimeout(): void {
  clearQueueTimer();
  queueTimer = setTimeout(() => {
    queueTimer = null;
    tryStartMatch(true);
  }, QUEUE_WAIT_MS);
}

function nextBotId(): string {
  const id = BOT_POOL[botNameCursor % BOT_POOL.length]!;
  botNameCursor += 1;
  return id;
}

function buildLobby(humanSocketIds: string[]): LobbyPlayer[] {
  const participants: LobbyPlayer[] = humanSocketIds.map((socketId, index) => ({
    seat: index + 1,
    id: socketId,
    isBot: false,
    socketId,
  }));

  while (participants.length < TABLE_SIZE) {
    const seat = participants.length + 1;
    participants.push({ seat, id: nextBotId(), isBot: true });
  }

  return participants;
}

function emitGameStarted(lobby: LobbyPlayer[], gameId: string): void {
  const table = lobby.map(({ seat, id, isBot }) => ({ seat, id, isBot }));

  for (const player of lobby) {
    if (player.isBot || !player.socketId) continue;

    const socket = io.sockets.sockets.get(player.socketId);
    if (!socket) continue;

    const payload: GameStartedPayload = {
      gameId,
      seat: player.seat,
      table,
      holeCards: [],
      board: [],
    };
    socket.emit("game_started", payload);
    socket.data.inGame = true;
    socket.data.gameId = gameId;
    socket.data.seat = player.seat;
  }
}

function tryStartMatch(fillWithBots: boolean): void {
  if (matchQueue.length === 0) return;
  if (!fillWithBots && matchQueue.length < TABLE_SIZE) return;

  clearQueueTimer();

  const humanSocketIds = matchQueue.splice(0, TABLE_SIZE);
  const lobby = buildLobby(humanSocketIds);
  const gameId = randomUUID();

  console.log(
    `\n[매치 시작] gameId=${gameId} | 유저 ${humanSocketIds.length}명 + 봇 ${TABLE_SIZE - humanSocketIds.length}명`,
  );

  emitGameStarted(lobby, gameId);

  const session = new GameSession(gameId, lobby);
  activeGames.set(gameId, session);

  void session.start();
}

function handleJoinQueue(socket: Socket): void {
  if (socket.data.inGame) {
    socket.emit("queue_error", { message: "이미 게임에 참여 중입니다." });
    return;
  }

  if (isInQueue(socket.id)) {
    socket.emit("queue_joined", {
      position: matchQueue.indexOf(socket.id) + 1,
      queueSize: matchQueue.length,
      waitMs: QUEUE_WAIT_MS,
    });
    return;
  }

  matchQueue.push(socket.id);
  const queueSize = matchQueue.length;

  console.log(`[대기열] ${socket.id} 입장 (${queueSize}/${TABLE_SIZE})`);

  socket.emit("queue_joined", {
    position: queueSize,
    queueSize,
    waitMs: QUEUE_WAIT_MS,
  });

  if (queueSize >= TABLE_SIZE) {
    tryStartMatch(false);
    return;
  }

  scheduleQueueTimeout();
}

function handleLeaveQueue(socket: Socket): void {
  const index = matchQueue.indexOf(socket.id);
  if (index === -1) return;

  matchQueue.splice(index, 1);
  socket.emit("queue_left", { queueSize: matchQueue.length });

  if (matchQueue.length === 0) clearQueueTimer();
  else scheduleQueueTimeout();
}

function removeFromQueue(socketId: string): void {
  const index = matchQueue.indexOf(socketId);
  if (index === -1) return;
  matchQueue.splice(index, 1);
  if (matchQueue.length === 0) clearQueueTimer();
}

function handlePlayerAction(
  socket: Socket,
  action: PlayerAction,
): void {
  const gameId = socket.data.gameId;
  if (!gameId) {
    socket.emit("action_error", { message: "진행 중인 게임이 없습니다." });
    return;
  }

  if (
    action.action !== "FOLD" &&
    action.action !== "CALL" &&
    action.action !== "RAISE"
  ) {
    socket.emit("action_error", { message: "유효하지 않은 액션입니다." });
    return;
  }

  const session = activeGames.get(gameId);
  if (!session) {
    socket.emit("action_error", { message: "게임 세션을 찾을 수 없습니다." });
    return;
  }

  const result = session.submitPlayerAction(socket.id, action);
  if (!result.ok) {
    socket.emit("action_error", { message: result.message });
  }
}

io.on("connection", (socket) => {
  socket.data.inGame = false;

  console.log(`[연결] ${socket.id}`);

  socket.on("joinQueue", () => handleJoinQueue(socket));
  socket.on("leaveQueue", () => handleLeaveQueue(socket));

  socket.on("player_action", (action: PlayerAction) => {
    handlePlayerAction(socket, action);
  });

  socket.on("disconnect", () => {
    removeFromQueue(socket.id);
    console.log(`[연결 해제] ${socket.id}`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`\n🃏 Poker MVP WebSocket 서버 → http://localhost:${PORT}`);
  console.log(`   대기열: joinQueue | leaveQueue`);
  console.log(`   게임: player_action (FOLD | CALL | RAISE)`);
  console.log(`   수신: request_action | player_action_broadcast | game_started | hand_started`);
  console.log(`   유저 턴 타임아웃: 15초 (미응답 시 FOLD/CHECK + Sit-out)\n`);
});
