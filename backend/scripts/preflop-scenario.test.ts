/**
 * SB=1, BB=2 (BTN=6) 프리플랍 시나리오 검증:
 * 3 raise → 4 fold → 5 call → 6 fold → 1 raise → 2 call → 3 fold → 5 call
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GameEngine } from "../src/core/engine.js";
import type { EngineIO, PlayerAction, RequestActionPayload } from "../src/core/types.js";
import type { LobbyPlayer } from "../src/core/engineTypes.js";

const lobby: LobbyPlayer[] = [1, 2, 3, 4, 5, 6].map((seat) => ({
  seat,
  id: `player-${seat}`,
  isBot: false,
}));

type Step = { seat: number; action: PlayerAction };

function runScenario(steps: Step[]) {
  const turnLog: number[] = [];
  let stepIndex = 0;

  const io: EngineIO = {
    requestAction: async (payload: RequestActionPayload) => {
      turnLog.push(payload.seat);
      if (stepIndex >= steps.length) {
        return { action: "FOLD" };
      }
      const expected = steps[stepIndex];
      assert.equal(
        payload.seat,
        expected.seat,
        `턴 순서 불일치 at step ${stepIndex + 1}`,
      );
      stepIndex += 1;
      return expected.action;
    },
    broadcastAction: () => {},
    onHandStarted: () => {},
  };

  const engine = new GameEngine(lobby, io, "scenario-test");
  (engine as unknown as { buttonSeat: number }).buttonSeat = 6;

  const playHand = (engine as unknown as { playHand: () => Promise<void> })
    .playHand;

  return playHand
    .call(engine)
    .then(() => ({ turnLog, stepIndex, flopStarted: true }))
    .catch((err: Error) => {
      err.message = `${err.message}\nTurn log: ${turnLog.join(" → ")}\nSteps done: ${stepIndex}/${steps.length}`;
      throw err;
    });
}

describe("preflop multi-way scenario", () => {
  it("SB=1 BB=2: 3 raise, 4 fold, 5 call, 6 fold, 1 raise, 2 call, 3 fold, 5 call", async () => {
    const steps: Step[] = [
      { seat: 3, action: { action: "RAISE", amount: 60 } },
      { seat: 4, action: { action: "FOLD" } },
      { seat: 5, action: { action: "CALL" } },
      { seat: 6, action: { action: "FOLD" } },
      { seat: 1, action: { action: "RAISE", amount: 120 } },
      { seat: 2, action: { action: "CALL" } },
      { seat: 3, action: { action: "FOLD" } },
      { seat: 5, action: { action: "CALL" } },
    ];

    const { turnLog, stepIndex } = await runScenario(steps);

    assert.equal(stepIndex, steps.length, "프리플랍 8액션 모두 실행");
    assert.deepEqual(turnLog.slice(0, 8), [3, 4, 5, 6, 1, 2, 3, 5]);

    // 9번째 턴(플랍)은 SB(1번) 선행 — 정상 포커 규칙
    if (turnLog.length > 8) {
      assert.equal(turnLog[8], 1, "플랍 첫 액터는 SB(1번)");
    }
  });
});
