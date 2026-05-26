import { GameEngine, type LobbyPlayer } from "../core/engine.js";
import type {
  ActionBroadcast,
  EngineIO,
  HandStartedPayload,
  PlayerAction,
  RequestActionPayload,
} from "../core/types.js";

type SendFn = (connectionId: string, type: string, payload: unknown) => void;

type PendingAction = {
  resolve: (action: PlayerAction) => void;
  timer: ReturnType<typeof setTimeout>;
};

export type GameStartedPayload = {
  gameId: string;
  seat: number;
  table: Array<{ seat: number; id: string; isBot: boolean }>;
  holeCards: string[];
  board: string[];
};

export class GameSession {
  readonly gameId: string;
  readonly lobby: LobbyPlayer[];
  readonly engine: GameEngine;
  private readonly humanConnectionIds: string[];
  private readonly connectionToSeat = new Map<string, number>();
  private readonly seatToLobby = new Map<number, LobbyPlayer>();
  private readonly pendingActions = new Map<string, PendingAction>();
  private readonly send: SendFn;
  private readonly onEnd: (gameId: string) => void;

  constructor(
    gameId: string,
    lobby: LobbyPlayer[],
    send: SendFn,
    onEnd: (gameId: string) => void,
  ) {
    this.gameId = gameId;
    this.lobby = lobby;
    this.send = send;
    this.onEnd = onEnd;
    this.humanConnectionIds = lobby
      .filter((p) => !p.isBot && p.socketId)
      .map((p) => p.socketId!);

    for (const p of lobby) {
      this.seatToLobby.set(p.seat, p);
      if (p.socketId) {
        this.connectionToSeat.set(p.socketId, p.seat);
      }
    }

    this.engine = new GameEngine(lobby, this.createEngineIO(), gameId);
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
    for (const connectionId of this.humanConnectionIds) {
      const seat = this.connectionToSeat.get(connectionId);
      if (seat === undefined) continue;

      this.send(connectionId, "hand_started", {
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
        new Error(`시트 ${payload.seat}에 연결된 유저가 없습니다.`),
      );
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

      this.send(lobbyPlayer.socketId!, "request_action", payload);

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
    connectionId: string,
    action: PlayerAction,
  ): { ok: boolean; message?: string } {
    const seat = this.connectionToSeat.get(connectionId);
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
    for (const connectionId of this.humanConnectionIds) {
      const seat = this.connectionToSeat.get(connectionId);
      const holeCards =
        seat !== undefined
          ? this.engine.getHoleCardsForHumanSeat(seat)
          : [];

      this.send(connectionId, "player_action_broadcast", {
        ...payload,
        holeCards,
      });
    }
  }

  public emitGameStarted(): void {
    const table = this.lobby.map(({ seat, id, isBot }) => ({ seat, id, isBot }));

    for (const player of this.lobby) {
      if (player.isBot || !player.socketId) continue;

      const payload: GameStartedPayload = {
        gameId: this.gameId,
        seat: player.seat,
        table,
        holeCards: [],
        board: [],
      };
      this.send(player.socketId, "game_started", payload);
    }
  }

  public async start(): Promise<void> {
    try {
      await this.engine.runGame();
    } finally {
      this.onEnd(this.gameId);
      console.log(`[세션 종료] gameId=${this.gameId}`);
    }
  }
}
