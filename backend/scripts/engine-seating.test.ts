import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assignBlinds,
  nextSeatClockwise,
  orderSeatsClockwise,
  resolveButtonForBlinds,
} from "../src/core/engineSeating.js";

describe("engineSeating", () => {
  it("orders seats clockwise by seat number", () => {
    assert.deepEqual(orderSeatsClockwise([5, 1, 3]), [1, 3, 5]);
  });

  it("assigns SB/BB to the left of the button in 6-max", () => {
    const handSeats = [1, 2, 3, 4, 5, 6];
    assert.deepEqual(assignBlinds(3, handSeats, 6), { sbSeat: 4, bbSeat: 5 });
  });

  it("assigns button as SB in heads-up", () => {
    assert.deepEqual(assignBlinds(1, [1, 2], 2), { sbSeat: 1, bbSeat: 2 });
    assert.deepEqual(assignBlinds(2, [1, 2], 2), { sbSeat: 2, bbSeat: 1 });
  });

  it("preflop first actor is left of BB (UTG)", () => {
    const handSeats = [1, 2, 3, 4, 5, 6];
    const { bbSeat } = assignBlinds(3, handSeats, 6);
    assert.equal(nextSeatClockwise(bbSeat, handSeats), 6);
  });

  it("postflop first actor is left of button", () => {
    const handSeats = [1, 2, 3, 4, 5, 6];
    assert.equal(nextSeatClockwise(3, handSeats), 4);
  });

  it("heads-up postflop first actor is the big blind", () => {
    const { bbSeat } = assignBlinds(1, [1, 2], 2);
    assert.equal(nextSeatClockwise(1, [1, 2]), bbSeat);
  });

  it("after fold, next actor is clockwise successor not first seat", () => {
    const inHand = [1, 3, 4, 5, 6];
    assert.equal(nextSeatClockwise(2, inHand), 3);
    assert.equal(nextSeatClockwise(6, inHand), 1);
  });

  it("resolves blind button when dealer is sit-out", () => {
    const handSeats = [1, 3, 4, 5, 6];
    assert.equal(resolveButtonForBlinds(2, handSeats), 3);
    assert.equal(resolveButtonForBlinds(6, [1, 3, 4, 5]), 1);
  });
});
