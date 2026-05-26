export type PlayerActionType = "FOLD" | "CALL" | "RAISE";

export type PlayerAction = {
  action: PlayerActionType;
  amount?: number;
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
  /** 현재 액션 차례인 시트 */
  currentTurnSeat: number;
  /** true면 턴 하이라이트만 (실제 액션 아님) */
  pendingTurn?: boolean;
  /** true면 베팅 라운드 종료(칩 수거·스트리트 베팅 리셋) */
  roundClosed?: boolean;
  /** 시트별 현재 스트리트 테이블 베팅액 */
  streetBets?: Record<number, number>;
  /** 현재 스트리트 최고 베팅(레이즈 기준) */
  highestBet?: number;
  /** 딜러 버튼 시트 */
  buttonSeat: number;
  /** 스몰 블라인드 시트 */
  sbSeat: number;
  /** 빅 블라인드 시트 */
  bbSeat: number;
  /** 현재 블라인드 금액 */
  blinds: { sb: number; bb: number };
  /** 핸드 종료·팟 수령 (쇼다운 또는 폴드 승) */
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
  /** 쇼다운 시 공개된 전체 홀 카드 (시트 → 카드) */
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
  buttonSeat: number;
  sbSeat: number;
  bbSeat: number;
  blinds: { sb: number; bb: number };
  /** 이번 핸드에 카드·베팅에 참여하는 시트 */
  seatsInHand: number[];
};

export interface EngineIO {
  requestAction: (payload: RequestActionPayload) => Promise<PlayerAction>;
  broadcastAction: (payload: ActionBroadcast) => void;
  onHandStarted?: (payload: HandStartedPayload) => void;
}
