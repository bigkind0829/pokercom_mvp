import type { LobbyPlayer } from "../core/engine.js";
import type { PlayerAction } from "../core/types.js";
import { GameSession } from "./GameSession.js";
import { parseClientMessage, serializeServerMessage } from "./protocol.js";

const TABLE_SIZE = 6;
const QUEUE_WAIT_MS = 15_000;

const BOT_POOL = [
  "bot_tight_1",
  "bot_casual_1",
  "bot_whale_1",
  "bot_tight_2",
  "bot_casual_2",
  "bot_whale_2",
] as const;

type ConnectionState = {
  ws: WebSocket;
  inGame: boolean;
  gameId?: string;
  seat?: number;
};

export class PokerHub implements DurableObject {
  private connections = new Map<string, ConnectionState>();
  private matchQueue: string[] = [];
  private activeGames = new Map<string, GameSession>();
  private queueTimer: ReturnType<typeof setTimeout> | null = null;
  private botNameCursor = 0;

  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Poker MVP WebSocket — connect to /ws", {
        status: 200,
      });
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    if (!client || !server) {
      return new Response("WebSocket pair failed", { status: 500 });
    }

    this.attachConnection(server);

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }

  private attachConnection(ws: WebSocket): void {
    ws.accept();
    const connectionId = crypto.randomUUID();
    this.connections.set(connectionId, { ws, inGame: false });

    console.log(`[연결] ${connectionId}`);

    ws.addEventListener("message", (event) => {
      const raw =
        typeof event.data === "string"
          ? event.data
          : event.data instanceof ArrayBuffer
            ? new TextDecoder().decode(event.data)
            : "";
      void this.onMessage(connectionId, raw);
    });

    ws.addEventListener("close", () => {
      this.removeFromQueue(connectionId);
      this.connections.delete(connectionId);
      console.log(`[연결 해제] ${connectionId}`);
    });

    ws.addEventListener("error", () => {
      this.removeFromQueue(connectionId);
      this.connections.delete(connectionId);
    });
  }

  private send(connectionId: string, type: string, payload: unknown): void {
    const conn = this.connections.get(connectionId);
    if (!conn || conn.ws.readyState !== WebSocket.OPEN) return;
    conn.ws.send(serializeServerMessage(type, payload));
  }

  private onMessage(connectionId: string, raw: string): void {
    const message = parseClientMessage(raw);
    if (!message) {
      this.send(connectionId, "action_error", {
        message: "잘못된 메시지 형식입니다.",
      });
      return;
    }

    switch (message.type) {
      case "joinQueue":
        this.handleJoinQueue(connectionId);
        break;
      case "leaveQueue":
        this.handleLeaveQueue(connectionId);
        break;
      case "player_action":
        this.handlePlayerAction(connectionId, message.payload);
        break;
    }
  }

  private isInQueue(connectionId: string): boolean {
    return this.matchQueue.includes(connectionId);
  }

  private clearQueueTimer(): void {
    if (this.queueTimer) {
      clearTimeout(this.queueTimer);
      this.queueTimer = null;
    }
  }

  private scheduleQueueTimeout(): void {
    this.clearQueueTimer();
    this.queueTimer = setTimeout(() => {
      this.queueTimer = null;
      this.tryStartMatch(true);
    }, QUEUE_WAIT_MS);
  }

  private nextBotId(): string {
    const id = BOT_POOL[this.botNameCursor % BOT_POOL.length]!;
    this.botNameCursor += 1;
    return id;
  }

  private buildLobby(humanConnectionIds: string[]): LobbyPlayer[] {
    const participants: LobbyPlayer[] = humanConnectionIds.map(
      (connectionId, index) => ({
        seat: index + 1,
        id: connectionId,
        isBot: false,
        socketId: connectionId,
      }),
    );

    while (participants.length < TABLE_SIZE) {
      const seat = participants.length + 1;
      participants.push({ seat, id: this.nextBotId(), isBot: true });
    }

    return participants;
  }

  private tryStartMatch(fillWithBots: boolean): void {
    if (this.matchQueue.length === 0) return;
    if (!fillWithBots && this.matchQueue.length < TABLE_SIZE) return;

    this.clearQueueTimer();

    const humanConnectionIds = this.matchQueue.splice(0, TABLE_SIZE);
    const lobby = this.buildLobby(humanConnectionIds);
    const gameId = crypto.randomUUID();

    console.log(
      `\n[매치 시작] gameId=${gameId} | 유저 ${humanConnectionIds.length}명 + 봇 ${TABLE_SIZE - humanConnectionIds.length}명`,
    );

    const session = new GameSession(
      gameId,
      lobby,
      (connId, type, payload) => this.send(connId, type, payload),
      (endedGameId) => {
        this.activeGames.delete(endedGameId);
        for (const conn of this.connections.values()) {
          if (conn.gameId === endedGameId) {
            conn.inGame = false;
            conn.gameId = undefined;
            conn.seat = undefined;
          }
        }
      },
    );

    this.activeGames.set(gameId, session);

    for (const player of lobby) {
      if (player.isBot || !player.socketId) continue;
      const conn = this.connections.get(player.socketId);
      if (conn) {
        conn.inGame = true;
        conn.gameId = gameId;
        conn.seat = player.seat;
      }
    }

    session.emitGameStarted();
    void session.start();
  }

  private handleJoinQueue(connectionId: string): void {
    const conn = this.connections.get(connectionId);
    if (!conn) return;

    if (conn.inGame) {
      this.send(connectionId, "queue_error", {
        message: "이미 게임에 참여 중입니다.",
      });
      return;
    }

    if (this.isInQueue(connectionId)) {
      this.send(connectionId, "queue_joined", {
        position: this.matchQueue.indexOf(connectionId) + 1,
        queueSize: this.matchQueue.length,
        waitMs: QUEUE_WAIT_MS,
      });
      return;
    }

    this.matchQueue.push(connectionId);
    const queueSize = this.matchQueue.length;

    console.log(`[대기열] ${connectionId} 입장 (${queueSize}/${TABLE_SIZE})`);

    this.send(connectionId, "queue_joined", {
      position: queueSize,
      queueSize,
      waitMs: QUEUE_WAIT_MS,
    });

    if (queueSize >= TABLE_SIZE) {
      this.tryStartMatch(false);
      return;
    }

    this.scheduleQueueTimeout();
  }

  private handleLeaveQueue(connectionId: string): void {
    const index = this.matchQueue.indexOf(connectionId);
    if (index === -1) return;

    this.matchQueue.splice(index, 1);
    this.send(connectionId, "queue_left", { queueSize: this.matchQueue.length });

    if (this.matchQueue.length === 0) this.clearQueueTimer();
    else this.scheduleQueueTimeout();
  }

  private removeFromQueue(connectionId: string): void {
    const index = this.matchQueue.indexOf(connectionId);
    if (index === -1) return;
    this.matchQueue.splice(index, 1);
    if (this.matchQueue.length === 0) this.clearQueueTimer();
  }

  private handlePlayerAction(
    connectionId: string,
    action: PlayerAction,
  ): void {
    const conn = this.connections.get(connectionId);
    const gameId = conn?.gameId;
    if (!gameId) {
      this.send(connectionId, "action_error", {
        message: "진행 중인 게임이 없습니다.",
      });
      return;
    }

    if (
      action.action !== "FOLD" &&
      action.action !== "CALL" &&
      action.action !== "RAISE"
    ) {
      this.send(connectionId, "action_error", {
        message: "유효하지 않은 액션입니다.",
      });
      return;
    }

    const session = this.activeGames.get(gameId);
    if (!session) {
      this.send(connectionId, "action_error", {
        message: "게임 세션을 찾을 수 없습니다.",
      });
      return;
    }

    const result = session.submitPlayerAction(connectionId, action);
    if (!result.ok) {
      this.send(connectionId, "action_error", { message: result.message });
    }
  }
}
