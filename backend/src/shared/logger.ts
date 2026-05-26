import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

/** 프로젝트 루트 기준 핸드 히스토리 파일 */
const HISTORY_FILE = path.join(process.cwd(), "hand_history.json");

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

/**
 * 핸드 히스토리를 프로젝트 루트 `hand_history.json` 배열에 누적 저장합니다.
 * (게임 코어 로직과 분리 — 플러그인은 이 파일만 읽으면 됩니다.)
 */
export async function saveHandHistory(handData: any): Promise<void> {
  let history: HandHistory[] = [];

  if (existsSync(HISTORY_FILE)) {
    try {
      const raw = await readFile(HISTORY_FILE, "utf-8");
      if (raw.trim().length > 0) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          history = parsed as HandHistory[];
        }
      }
    } catch {
      history = [];
    }
  }

  history.push(handData);
  await writeFile(HISTORY_FILE, JSON.stringify(history, null, 2), "utf-8");
}

export function getHandHistoryFilePath(): string {
  return HISTORY_FILE;
}
