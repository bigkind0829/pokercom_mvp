import type { PlayerAction } from "../core/types.js";

/** Client → server */
export type ClientMessage =
  | { type: "joinQueue" }
  | { type: "leaveQueue" }
  | { type: "player_action"; payload: PlayerAction };

export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    const data = JSON.parse(raw) as ClientMessage;
    if (!data || typeof data !== "object" || !("type" in data)) return null;
    return data;
  } catch {
    return null;
  }
}

/** Server → client (Socket.IO event names preserved for frontend) */
export function serializeServerMessage(type: string, payload: unknown): string {
  return JSON.stringify({ type, payload });
}
