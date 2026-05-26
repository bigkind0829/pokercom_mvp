import type { PlayerAction } from "./types.js";

export type BotActionContext = {
  toCall: number;
  minRaise: number;
  maxRaiseTo: number;
  pot: number;
  chips: number;
  street: string;
};

/** 봇 성향별 액션 (amount = 스트리트 raise-to) */
export function botBrain(botId: string, ctx: BotActionContext): PlayerAction {
  const { toCall, minRaise, maxRaiseTo, chips, pot } = ctx;
  const canRaise = maxRaiseTo >= minRaise;

  if (toCall === 0) {
    if (
      canRaise &&
      botId.includes("whale") &&
      Math.random() < 0.35
    ) {
      return { action: "RAISE", amount: minRaise };
    }
    return { action: "CALL" };
  }

  if (botId.includes("tight")) {
    const callRatio = toCall / Math.max(pot, 1);
    if (callRatio > 0.4 || toCall > chips * 0.25) {
      return { action: "FOLD" };
    }
    return { action: "CALL" };
  }

  if (botId.includes("whale")) {
    if (canRaise && Math.random() < 0.4) {
      return { action: "RAISE", amount: minRaise };
    }
    return { action: "CALL" };
  }

  if (toCall >= chips) {
    return { action: "CALL" };
  }

  if (toCall > chips * 0.5 && Math.random() < 0.25) {
    return { action: "FOLD" };
  }

  return { action: "CALL" };
}
