import type { CSSProperties } from "react";

const SEAT_ANGLES = [90, 30, -30, -90, -150, 150] as const;

function seatCoords(index: number): { left: number; top: number } {
  const angle = (SEAT_ANGLES[index]! * Math.PI) / 180;
  const rx = 42;
  const ry = 38;
  return {
    left: 50 + rx * Math.cos(angle),
    top: 50 + ry * Math.sin(angle),
  };
}

export function seatPosition(index: number): CSSProperties {
  const { left, top } = seatCoords(index);
  return {
    position: "absolute",
    left: `${left}%`,
    top: `${top}%`,
    transform: "translate(-50%, -50%)",
  };
}

/** 플레이어와 테이블 중앙 사이 — 현재 스트리트 베팅 칩 */
export function betPosition(index: number, towardCenter = 0.38): CSSProperties {
  const { left, top } = seatCoords(index);
  return {
    position: "absolute",
    left: `${left + (50 - left) * towardCenter}%`,
    top: `${top + (50 - top) * towardCenter}%`,
    transform: "translate(-50%, -50%)",
    zIndex: 4,
  };
}
