import { memo } from "react";
import type { CSSProperties } from "react";
import { ChipStack } from "./ChipStack";

type PlayerBetProps = {
  amount: number;
  style: CSSProperties;
};

function PlayerBetComponent({ amount, style }: PlayerBetProps) {
  if (amount <= 0) return null;

  return (
    <div style={style}>
      <ChipStack amount={amount} size="sm" />
    </div>
  );
}

export const PlayerBet = memo(PlayerBetComponent);
