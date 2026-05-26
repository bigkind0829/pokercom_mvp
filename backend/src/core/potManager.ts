export type SidePot = {
  /** 0 = 메인 팟, 1+ = 사이드 팟 */
  index: number;
  amount: number;
  eligibleSeats: number[];
};

export type PotStructure = {
  pots: SidePot[];
  total: number;
};

/** @deprecated 로거 호환용 */
export type PotBreakdown = {
  mainPot: number;
  sidePot1: number;
};

export class PotManager {
  /**
   * 핸드 전체 베팅액을 메인/사이드 팟으로 분리합니다.
   * 올인 등으로 기여 금액이 다를 때 레벨별로 팟을 쌓습니다.
   */
  public buildSidePots(
    bets: Record<number, number>,
    foldedSeats: ReadonlySet<number>,
  ): PotStructure {
    const entries = Object.entries(bets)
      .map(([seat, amount]) => ({ seat: Number(seat), amount }))
      .filter((e) => e.amount > 0);

    if (entries.length === 0) {
      return { pots: [], total: 0 };
    }

    const levels = [...new Set(entries.map((e) => e.amount))].sort(
      (a, b) => a - b,
    );

    const pots: SidePot[] = [];
    let previousLevel = 0;

    for (const level of levels) {
      const layer = level - previousLevel;
      if (layer <= 0) continue;

      const contributors = entries.filter((e) => e.amount >= level);
      const eligibleSeats = contributors
        .map((e) => e.seat)
        .filter((seat) => !foldedSeats.has(seat));

      const amount = layer * contributors.length;
      if (amount > 0) {
        pots.push({
          index: pots.length,
          amount,
          eligibleSeats,
        });
      }

      previousLevel = level;
    }

    const total = pots.reduce((sum, p) => sum + p.amount, 0);
    return { pots, total };
  }

  /** 로거/레거시 호환 */
  public calculatePots(
    bets: Record<number, number>,
    foldedSeats: ReadonlySet<number> = new Set(),
  ): PotBreakdown {
    const structure = this.buildSidePots(bets, foldedSeats);
    return {
      mainPot: structure.pots[0]?.amount ?? 0,
      sidePot1: structure.pots[1]?.amount ?? 0,
    };
  }
}
