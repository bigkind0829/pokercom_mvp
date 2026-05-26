/**
 * 테이블 좌석은 1→2→…→6→1 순으로 시계 방향입니다.
 * @see https://riverodds.app/texas-holdem-rules/
 */

/** 시계 방향 좌석 순서 (숫자 좌석 번호 기준) */
export function orderSeatsClockwise(seats: readonly number[]): number[] {
  return [...seats].sort((a, b) => a - b);
}

/** 시계 방향 다음 좌석 (seats = 현재 핸드 생존 좌석 목록) */
export function nextSeatClockwise(
  current: number,
  seats: readonly number[],
): number {
  const ordered = orderSeatsClockwise(seats);
  if (ordered.length === 0) return current;
  if (ordered.length === 1) return ordered[0]!;

  const idx = ordered.indexOf(current);
  if (idx !== -1) {
    return ordered[(idx + 1) % ordered.length]!;
  }

  // 폴드 등으로 current가 목록에서 빠진 경우: 좌석 번호 기준 시계방향 다음 생존자
  for (const seat of ordered) {
    if (seat > current) return seat;
  }
  return ordered[0]!;
}

/** 버튼이 sit-out 등으로 핸드에 없을 때, in-hand 좌석 기준 블라인드용 버튼 */
export function resolveButtonForBlinds(
  buttonSeat: number,
  handSeats: readonly number[],
): number {
  const ordered = orderSeatsClockwise(handSeats);
  if (ordered.length === 0) return buttonSeat;
  if (ordered.includes(buttonSeat)) return buttonSeat;
  for (const seat of ordered) {
    if (seat > buttonSeat) return seat;
  }
  return ordered[0]!;
}

/**
 * 블라인드 배치
 * - 3인 이상: SB = 버튼 왼쪽, BB = SB 왼쪽
 * - 헤즈업(테이블 2인): 버튼 = SB, 상대 = BB
 */
export function assignBlinds(
  buttonSeat: number,
  handSeats: readonly number[],
  playersAtTable: number,
): { sbSeat: number; bbSeat: number } {
  const ordered = orderSeatsClockwise(handSeats);
  if (ordered.length < 2) {
    throw new Error("블라인드를 포스팅하려면 최소 2명이 필요합니다.");
  }

  if (playersAtTable === 2) {
    const bbSeat = ordered.find((s) => s !== buttonSeat)!;
    return { sbSeat: buttonSeat, bbSeat };
  }

  const sbSeat = nextSeatClockwise(buttonSeat, ordered);
  const bbSeat = nextSeatClockwise(sbSeat, ordered);
  return { sbSeat, bbSeat };
}

/** 프리플랍: BB 바로 왼쪽(UTG)부터 시계 방향. HU에서는 SB(버튼)가 선행. */
export function anchorSeatForPreflopFirstAct(bbSeat: number): number {
  return bbSeat;
}

/** 포스트플랍: 버튼 바로 왼쪽 첫 생존 플레이어부터. HU에서는 BB(비버튼) 선행. */
export function anchorSeatForPostflopFirstAct(buttonSeat: number): number {
  return buttonSeat;
}
