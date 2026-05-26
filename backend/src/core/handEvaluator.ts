/** 포커 카드 문자열 (예: As, Td) → 최강 5장 족보 평가 */

const RANK_VALUE: Record<string, number> = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

export type ParsedCard = { rank: number; suit: string };

export type EvaluatedHand = {
  category: number;
  tiebreak: number[];
  label: string;
};

export function parsePokerCard(code: string): ParsedCard | null {
  if (!code || code.length < 2) return null;
  const rankKey = code.slice(0, -1).toUpperCase();
  const rank = RANK_VALUE[rankKey];
  if (!rank) return null;
  return { rank, suit: code.slice(-1).toLowerCase() };
}

function compareEval(a: EvaluatedHand, b: EvaluatedHand): number {
  if (a.category !== b.category) return a.category - b.category;
  for (let i = 0; i < Math.max(a.tiebreak.length, b.tiebreak.length); i++) {
    const diff = (a.tiebreak[i] ?? 0) - (b.tiebreak[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function combinations<T>(arr: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (arr.length < k) return [];
  const [head, ...tail] = arr;
  const withHead = combinations(tail, k - 1).map((c) => [head!, ...c]);
  const withoutHead = combinations(tail, k);
  return [...withHead, ...withoutHead];
}

function evaluateFive(cards: ParsedCard[]): EvaluatedHand {
  const ranks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const rankCounts = new Map<number, number>();
  for (const r of ranks) {
    rankCounts.set(r, (rankCounts.get(r) ?? 0) + 1);
  }

  const suits = cards.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);

  const unique = [...new Set(ranks)].sort((a, b) => b - a);
  let isStraight = false;
  let straightHigh = 0;

  if (unique.length === 5) {
    if (unique[0]! - unique[4]! === 4) {
      isStraight = true;
      straightHigh = unique[0]!;
    } else if (
      unique[0] === 14 &&
      unique[1] === 5 &&
      unique[2] === 4 &&
      unique[3] === 3 &&
      unique[4] === 2
    ) {
      isStraight = true;
      straightHigh = 5;
    }
  }

  const groups = [...rankCounts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  const kickers = groups.flatMap(([rank, count]) =>
    Array.from({ length: count }, () => rank),
  );

  if (isFlush && isStraight) {
    const label =
      straightHigh === 14 ? "Royal Flush" : "Straight Flush";
    return { category: 8, tiebreak: [straightHigh], label };
  }

  if (groups[0]![1] === 4) {
    return {
      category: 7,
      tiebreak: [groups[0]![0], groups[1]![0]],
      label: "Four of a Kind",
    };
  }

  if (groups[0]![1] === 3 && groups[1]![1] === 2) {
    return {
      category: 6,
      tiebreak: [groups[0]![0], groups[1]![0]],
      label: "Full House",
    };
  }

  if (isFlush) {
    return { category: 5, tiebreak: ranks, label: "Flush" };
  }

  if (isStraight) {
    return { category: 4, tiebreak: [straightHigh], label: "Straight" };
  }

  if (groups[0]![1] === 3) {
    return {
      category: 3,
      tiebreak: kickers,
      label: "Three of a Kind",
    };
  }

  if (groups[0]![1] === 2 && groups[1]![1] === 2) {
    const highPair = Math.max(groups[0]![0], groups[1]![0]);
    const lowPair = Math.min(groups[0]![0], groups[1]![0]);
    const kicker = groups[2]![0];
    return {
      category: 2,
      tiebreak: [highPair, lowPair, kicker],
      label: "Two Pair",
    };
  }

  if (groups[0]![1] === 2) {
    return { category: 1, tiebreak: kickers, label: "One Pair" };
  }

  return { category: 0, tiebreak: ranks, label: "High Card" };
}

export function evaluateBestHand(cards: string[]): EvaluatedHand {
  const parsed = cards
    .map(parsePokerCard)
    .filter((c): c is ParsedCard => c !== null);

  if (parsed.length < 5) {
    return { category: -1, tiebreak: [], label: "Invalid" };
  }

  let best: EvaluatedHand | null = null;
  for (const combo of combinations(parsed, 5)) {
    const evalHand = evaluateFive(combo);
    if (!best || compareEval(evalHand, best) > 0) {
      best = evalHand;
    }
  }
  return best!;
}

export type ShowdownEntry = {
  seat: number;
  id: string;
  holeCards: string[];
};

export type ShowdownResult = {
  winners: ShowdownEntry[];
  evaluations: Map<number, EvaluatedHand>;
  best: EvaluatedHand;
};

export function resolveShowdownWinners(
  players: ShowdownEntry[],
  board: string[],
): ShowdownResult {
  const evaluations = new Map<number, EvaluatedHand>();
  let best: EvaluatedHand | null = null;
  let winners: ShowdownEntry[] = [];

  for (const player of players) {
    const allCards = [...player.holeCards, ...board];
    const evalHand = evaluateBestHand(allCards);
    evaluations.set(player.seat, evalHand);

    if (!best || compareEval(evalHand, best) > 0) {
      best = evalHand;
      winners = [player];
    } else if (best && compareEval(evalHand, best) === 0) {
      winners.push(player);
    }
  }

  return {
    winners,
    evaluations,
    best: best ?? { category: -1, tiebreak: [], label: "None" },
  };
}

export function formatEvaluatedHand(evalHand: EvaluatedHand): string {
  const rankName = (r: number | undefined): string => {
    if (!r) return "";
    const names: Record<number, string> = {
      14: "Ace",
      13: "King",
      12: "Queen",
      11: "Jack",
      10: "Ten",
      9: "Nine",
      8: "Eight",
      7: "Seven",
      6: "Six",
      5: "Five",
      4: "Four",
      3: "Three",
      2: "Two",
    };
    return names[r] ?? String(r);
  };

  const top = evalHand.tiebreak[0];

  switch (evalHand.category) {
    case 8:
      return evalHand.label;
    case 7:
      return top ? `Four of a Kind, ${rankName(top)}s` : evalHand.label;
    case 6:
      return top
        ? `Full House, ${rankName(top)}s full`
        : evalHand.label;
    case 5:
      return top ? `${rankName(top)} High Flush` : "Flush";
    case 4:
      return top ? `${rankName(top)} High Straight` : "Straight";
    case 3:
      return top ? `Three of a Kind, ${rankName(top)}s` : evalHand.label;
    case 2:
      return evalHand.label;
    case 1:
      return top ? `Pair of ${rankName(top)}s` : "One Pair";
    case 0:
      return top ? `${rankName(top)} High` : "High Card";
    default:
      return evalHand.label;
  }
}
