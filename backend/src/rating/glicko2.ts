/** Glicko-2 스케일 변환 상수 (Glickman, 2012) */
const SCALE = 173.7178;
const DEFAULT_RATING = 1500;
const DEFAULT_RD = 350;
const DEFAULT_SIGMA = 0.06;

/** 최종 레이팅 변동 스케일 다운 (인플레이션 방지) */
const K = 0.2;

/** Volatility 수렴용 τ (시스템 상수) */
const TAU = 0.5;

export interface PlayerRating {
  id: string;
  rating: number;
  rd: number;
  sigma: number;
}

export type SngResult = {
  id: string;
  rank: number;
  isBot: boolean;
};

type Glicko2Scale = {
  mu: number;
  phi: number;
  sigma: number;
};

type MatchOutcome = {
  opponent: Glicko2Scale;
  score: number;
};

/** 봇 성향별 가상 레이팅 (계산 참여용, 영구 저장하지 않음) */
const BOT_VIRTUAL_PROFILES: Record<
  string,
  { rating: number; rd: number; sigma: number }
> = {
  "bot-tight": { rating: 1650, rd: 80, sigma: 0.06 },
  "bot-casual": { rating: 1450, rd: 80, sigma: 0.06 },
  "bot-whale": { rating: 1250, rd: 80, sigma: 0.06 },
};

const DEFAULT_BOT_PROFILE = BOT_VIRTUAL_PROFILES["bot-casual"]!;

function toScale(rating: number, rd: number, sigma: number): Glicko2Scale {
  return {
    mu: (rating - DEFAULT_RATING) / SCALE,
    phi: rd / SCALE,
    sigma,
  };
}

function fromScale(mu: number, phi: number): { rating: number; rd: number } {
  return {
    rating: SCALE * mu + DEFAULT_RATING,
    rd: SCALE * phi,
  };
}

function g(phi: number): number {
  return 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
}

function expectedScore(mu: number, muJ: number, phiJ: number): number {
  return 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));
}

function resolveBotVirtual(id: string): PlayerRating {
  let profile = BOT_VIRTUAL_PROFILES[id];
  if (!profile) {
    if (id.includes("tight")) profile = BOT_VIRTUAL_PROFILES["bot-tight"];
    else if (id.includes("whale")) profile = BOT_VIRTUAL_PROFILES["bot-whale"];
    else profile = DEFAULT_BOT_PROFILE;
  }
  return {
    id,
    rating: profile.rating,
    rd: profile.rd,
    sigma: profile.sigma,
  };
}

function computeNewVolatility(
  sigma: number,
  phi: number,
  v: number,
  delta: number,
): number {
  const a = Math.log(sigma * sigma);
  const phi2 = phi * phi;
  const delta2 = delta * delta;

  const f = (x: number): number => {
    const ex = Math.exp(x);
    const num = ex * (delta2 - phi2 - v - ex);
    const denom = 2 * (phi2 + v + ex) ** 2;
    return num / denom - (x - a) / (TAU * TAU);
  };

  let A = a;
  let B: number;
  if (delta2 > phi2 + v) {
    B = Math.log(delta2 - phi2 - v);
  } else {
    let k = 1;
    while (f(a - k * TAU) < 0) {
      k += 1;
    }
    B = a - k * TAU;
  }

  let fA = f(A);
  let fB = f(B);

  while (Math.abs(B - A) > 1e-6) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA /= 2;
    }
    B = C;
    fB = fC;
  }

  return Math.exp(A / 2);
}

function updatePlayerFromMatches(
  player: Glicko2Scale,
  matches: MatchOutcome[],
): Glicko2Scale {
  if (matches.length === 0) {
    return player;
  }

  let vInverse = 0;
  let deltaSum = 0;

  for (const { opponent, score } of matches) {
    const gPhi = g(opponent.phi);
    const e = expectedScore(player.mu, opponent.mu, opponent.phi);
    vInverse += gPhi * gPhi * e * (1 - e);
    deltaSum += gPhi * (score - e);
  }

  const v = 1 / vInverse;
  const delta = v * deltaSum;

  const newSigma = computeNewVolatility(player.sigma, player.phi, v, delta);
  const phiStar = Math.sqrt(player.phi * player.phi + newSigma * newSigma);
  const newPhi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const newMu = player.mu + newPhi * newPhi * deltaSum;

  return { mu: newMu, phi: newPhi, sigma: newSigma };
}

/** 6인 SNG → 15개 1:1 대결 결과로 변환 (총 15경기) */
function buildPairwiseOutcomes(
  results: SngResult[],
  currentRatings: Map<string, PlayerRating>,
): Map<string, MatchOutcome[]> {
  const ratingById = new Map<string, PlayerRating>();

  for (const entry of results) {
    if (entry.isBot) {
      ratingById.set(entry.id, resolveBotVirtual(entry.id));
      continue;
    }
    ratingById.set(
      entry.id,
      currentRatings.get(entry.id) ?? {
        id: entry.id,
        rating: DEFAULT_RATING,
        rd: DEFAULT_RD,
        sigma: DEFAULT_SIGMA,
      },
    );
  }

  const matchMap = new Map<string, MatchOutcome[]>();
  for (const entry of results) {
    matchMap.set(entry.id, []);
  }

  for (let i = 0; i < results.length; i++) {
    for (let j = i + 1; j < results.length; j++) {
      const a = results[i]!;
      const b = results[j]!;

      const aWins = a.rank < b.rank ? 1 : 0;
      const bWins = 1 - aWins;

      const ratingA = ratingById.get(a.id)!;
      const ratingB = ratingById.get(b.id)!;

      matchMap.get(a.id)!.push({
        opponent: toScale(ratingB.rating, ratingB.rd, ratingB.sigma),
        score: aWins,
      });
      matchMap.get(b.id)!.push({
        opponent: toScale(ratingA.rating, ratingA.rd, ratingA.sigma),
        score: bWins,
      });
    }
  }

  return matchMap;
}

export class Glicko2RatingEngine {
  /**
   * SNG 종료 후 레이팅 정산.
   * @param results 1등~6등 순서의 결과 배열 (rank 1 = 우승)
   * @param currentRatings 유저 현재 레이팅 (미전달 시 기본값 1500/350/0.06)
   * @returns 갱신된 유저(비봇) 레이팅 목록
   */
  public updateSngRatings(
    results: SngResult[],
    currentRatings: Map<string, PlayerRating> = new Map(),
  ): PlayerRating[] {
    if (results.length !== 6) {
      throw new Error("6인 SNG는 정확히 6명의 결과가 필요합니다.");
    }

    const matchMap = buildPairwiseOutcomes(results, currentRatings);
    const updatedHumans: PlayerRating[] = [];

    for (const entry of results) {
      if (entry.isBot) continue;

      const before =
        currentRatings.get(entry.id) ??
        ({
          id: entry.id,
          rating: DEFAULT_RATING,
          rd: DEFAULT_RD,
          sigma: DEFAULT_SIGMA,
        } satisfies PlayerRating);

      const playerScale = toScale(before.rating, before.rd, before.sigma);
      const matches = matchMap.get(entry.id) ?? [];
      const afterScale = updatePlayerFromMatches(playerScale, matches);
      const { rating: rawRating, rd: newRd } = fromScale(
        afterScale.mu,
        afterScale.phi,
      );

      const deltaR = rawRating - before.rating;
      const actualRating = before.rating + deltaR * K;

      updatedHumans.push({
        id: entry.id,
        rating: Math.round(actualRating * 10) / 10,
        rd: Math.round(newRd * 10) / 10,
        sigma: afterScale.sigma,
      });
    }

    return updatedHumans;
  }
}

// --- 직접 실행 시에만 검증 (import 시에는 실행하지 않음) ---
import { pathToFileURL } from "node:url";

const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (!isDirectRun) {
  // engine 등에서 import 할 때는 테스트 스킵
} else {
const engine = new Glicko2RatingEngine();

const sngResults: SngResult[] = [
  { id: "user-champion", rank: 1, isBot: false },
  { id: "bot-tight", rank: 2, isBot: true },
  { id: "bot-casual", rank: 3, isBot: true },
  { id: "bot-whale", rank: 4, isBot: true },
  { id: "bot-casual-2", rank: 5, isBot: true },
  { id: "bot-whale-2", rank: 6, isBot: true },
];

const before = new Map<string, PlayerRating>([
  [
    "user-champion",
    {
      id: "user-champion",
      rating: 1500,
      rd: 350,
      sigma: 0.06,
    },
  ],
]);

console.log("\n========== Glicko-2 SNG 레이팅 정산 검증 ==========");
console.log("대진: 15경기 (6명 풀리그, 순위 기반 승/패)");
console.log("봇 가상 레이팅: Tight 1650 / Casual 1450 / Whale 1250");
console.log(`K 스케일: ${K} (Actual_Change = ΔR × ${K})\n`);

const updated = engine.updateSngRatings(sngResults, before);
const user = updated[0]!;
const delta = user.rating - 1500;

console.log("【우승 유저】");
console.log(`  정산 전: R=${before.get("user-champion")!.rating}  RD=${before.get("user-champion")!.rd}`);
console.log(`  정산 후: R=${user.rating}  RD=${user.rd}  σ=${user.sigma.toFixed(4)}`);
console.log(`  변동폭: ${delta >= 0 ? "+" : ""}${delta.toFixed(1)} 점`);
console.log(
  delta > 0 && delta < 200
    ? "  ✅ 인플레이션 없이 수십 점대 상승 범위"
    : "  ⚠️ 변동폭 확인 필요",
);
console.log("\n====================================================\n");
}
