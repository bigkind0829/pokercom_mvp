import type { GameStatus } from "./engineTypes.js";

export const STARTING_CHIPS = 1000;
export const HANDS_PER_BLIND_LEVEL = 6;
export const ACTION_TIMEOUT_MS = 15_000;
export const BOT_ACTION_DELAY_MS = 800;
/** 쇼다운 승자·족보 UI 표시 시간 (다음 핸드 시작 전) */
export const SHOWDOWN_DISPLAY_MS = 2000;
export const BETTING_ROUND_GUARD = 200;
export const TABLE_SIZE = 6;

export const BLIND_TABLE: ReadonlyArray<{ sb: number; bb: number }> = [
  { sb: 10, bb: 20 },
  { sb: 15, bb: 30 },
  { sb: 20, bb: 40 },
];

export const POSTFLOP_STREETS: readonly GameStatus[] = ["FLOP", "TURN", "RIVER"];

export const NEXT_STREET: Partial<Record<GameStatus, GameStatus>> = {
  PREFLOP: "FLOP",
  FLOP: "TURN",
  TURN: "RIVER",
  RIVER: "SHOWDOWN",
};
