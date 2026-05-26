import type { Card } from "./dealer.js";

export type GameStatus =
  | "WAITING"
  | "PREFLOP"
  | "FLOP"
  | "TURN"
  | "RIVER"
  | "SHOWDOWN"
  | "FINISHED";

export type LobbyPlayer = {
  seat: number;
  id: string;
  isBot: boolean;
  socketId?: string;
};

export type PlayerState = {
  seat: number;
  id: string;
  isBot: boolean;
  socketId?: string;
  chips: number;
  inHand: boolean;
  eliminated: boolean;
  folded: boolean;
  allIn: boolean;
  sitOut: boolean;
  holeCards: Card[];
};

export type ShowdownEntry = {
  seat: number;
  id: string;
  holeCards: string[];
};
