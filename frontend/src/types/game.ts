export type PlayerActionType = "FOLD" | "CALL" | "RAISE";

export type PlayerAction = {
  action: PlayerActionType;
  amount?: number;
};

export type TableEntry = {
  seat: number;
  id: string;
  isBot: boolean;
};

export type ActionBroadcast = {
  gameId: string;
  seat: number;
  playerId: string;
  action: PlayerActionType;
  amount?: number;
  pot: number;
  chips: number;
  currentBet: number;
  street: string;
  handNumber: number;
  board: string[];
  holeCards?: string[];
  currentTurnSeat: number;
  pendingTurn?: boolean;
  roundClosed?: boolean;
  streetBets?: Record<number, number>;
  highestBet?: number;
  buttonSeat: number;
  sbSeat: number;
  bbSeat: number;
  blinds: { sb: number; bb: number };
  showdownResult?: ShowdownResultPayload;
};

export type ShowdownWinnerPayload = {
  seat: number;
  playerId: string;
  handLabel: string;
  amountWon: number;
  chips: number;
  holeCards: string[];
};

export type ShowdownResultPayload = {
  endedByFold: boolean;
  winners: ShowdownWinnerPayload[];
  revealedHoleCards: Record<number, string[]>;
};

export type RequestActionPayload = {
  gameId: string;
  seat: number;
  playerId: string;
  street: string;
  handNumber: number;
  toCall: number;
  minRaise: number;
  maxRaiseTo: number;
  currentStreetBet: number;
  pot: number;
  chips: number;
  timeoutMs: number;
  canCheck: boolean;
  canRaise: boolean;
  board: string[];
  holeCards: string[];
  currentTurnSeat: number;
};

export type HandStartedPayload = {
  gameId: string;
  handNumber: number;
  street: string;
  board: string[];
  holeCards: string[];
  buttonSeat: number;
  sbSeat: number;
  bbSeat: number;
  blinds: { sb: number; bb: number };
  seatsInHand: number[];
};

export type SeatView = {
  seat: number;
  id: string;
  isBot: boolean;
  chips: number;
  lastAction: string;
  folded: boolean;
  streetBet: number;
  isWinner?: boolean;
  inHand?: boolean;
  sittingOut?: boolean;
};

export const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ?? "http://localhost:3000";
export const STARTING_CHIPS = 1000;
