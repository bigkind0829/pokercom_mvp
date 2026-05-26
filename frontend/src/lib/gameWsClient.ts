import type { PlayerAction } from "../types/game";

export type ServerEventHandler = (payload: unknown) => void;

export type GameWsClient = {
  connected: boolean;
  connect: () => void;
  disconnect: () => void;
  on: (event: string, handler: ServerEventHandler) => void;
  off: (event: string, handler: ServerEventHandler) => void;
  emitJoinQueue: () => void;
  emitPlayerAction: (action: PlayerAction) => void;
};

type ServerMessage = { type: string; payload: unknown };

export function createGameWsClient(wsUrl: string): GameWsClient {
  let ws: WebSocket | null = null;
  let connected = false;
  const handlers = new Map<string, Set<ServerEventHandler>>();

  const notify = (event: string, payload: unknown) => {
    handlers.get(event)?.forEach((handler) => handler(payload));
  };

  const connect = () => {
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    ws = new WebSocket(wsUrl);

    ws.addEventListener("open", () => {
      connected = true;
      notify("connect", undefined);
    });

    ws.addEventListener("close", () => {
      connected = false;
      notify("disconnect", undefined);
    });

    ws.addEventListener("message", (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as ServerMessage;
        if (msg?.type) notify(msg.type, msg.payload);
      } catch {
        notify("action_error", { message: "서버 메시지 파싱 실패" });
      }
    });

    ws.addEventListener("error", () => {
      notify("action_error", { message: "WebSocket 연결 오류" });
    });
  };

  const disconnect = () => {
    ws?.close();
    ws = null;
    connected = false;
  };

  const send = (message: object) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(message));
  };

  return {
    get connected() {
      return connected;
    },
    connect,
    disconnect,
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, new Set());
      handlers.get(event)!.add(handler);
    },
    off(event, handler) {
      handlers.get(event)?.delete(handler);
    },
    emitJoinQueue() {
      send({ type: "joinQueue" });
    },
    emitPlayerAction(action) {
      send({ type: "player_action", payload: action });
    },
  };
}
