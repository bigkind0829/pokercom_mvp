export type PersonalityType = "Human" | "Tight" | "Casual" | "Whale";

export type HandHistoryPlayer = {
  seat: number;
  player_id: string;
  personality: PersonalityType;
};

export type HandHistoryAction = {
  seat: number;
  player_id: string;
  round: string;
  action: string;
  amount: number;
  pot_after: number;
};

export type HandHistoryPot = {
  main_pot: number;
  side_pot_1: number;
};

export type HandHistoryShowdown = {
  board: {
    flop: string[];
    turn: string;
    river: string;
  } | null;
  hole_cards: Record<number, string[]>;
  pot_distribution: {
    main_pot: number;
    side_pot_1: number;
    winner_seat: number;
    winner_id: string;
    total_awarded: number;
  };
  ended_by_fold: boolean;
};

/** GTO / 통계 플러그인용 표준 핸드 히스토리 스키마 */
export type HandHistory = {
  hand_id: string;
  blind_level: {
    level: number;
    sb: number;
    bb: number;
  };
  players: HandHistoryPlayer[];
  stack_before: Record<number, number>;
  current_pot: HandHistoryPot;
  actions: HandHistoryAction[];
  showdown_results: HandHistoryShowdown | null;
};

export function resolvePersonality(player: {
  id: string;
  isBot: boolean;
}): PersonalityType {
  if (!player.isBot) return "Human";
  if (player.id.toLowerCase().includes("tight")) return "Tight";
  if (player.id.toLowerCase().includes("whale")) return "Whale";
  return "Casual";
}

/** Workers/Node 공통 — 콘솔 로그 (파일 저장은 추후 R2 등으로 확장) */
export async function saveHandHistory(handData: HandHistory): Promise<void> {
  console.log(`[hand_history] ${handData.hand_id}`);
}
