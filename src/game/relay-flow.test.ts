import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { WATER_MAX, waterStep, channelAftermath, TUNE_START, TUNE_TARGET, TUNE_LOCK_SECONDS, inTolerance, lockStep, tuneMatch, turnDials } from "./relay-flow";

describe("relay oscilloscope", () => {
  it("starts out of tune", () => {
    assert.equal(inTolerance(TUNE_START), false);
    assert.ok(tuneMatch(TUNE_START) < tuneMatch(TUNE_TARGET));
  });
  it("locks only after every dial holds in tolerance long enough", () => {
    let s = { held: 0, locked: false };
    for (let i = 0; i < 100; i++) s = lockStep(s.held, TUNE_START, 0.1);
    assert.equal(s.locked, false);
    s = lockStep(0, TUNE_TARGET, TUNE_LOCK_SECONDS * 0.5);
    assert.equal(s.locked, false);
    s = lockStep(s.held, TUNE_TARGET, TUNE_LOCK_SECONDS * 0.6);
    assert.equal(s.locked, true);
  });
  it("one dial drifting out resets the lock", () => {
    const s = lockStep(1.4, { ...TUNE_TARGET, phase: TUNE_TARGET.phase + 0.2 }, 0.1);
    assert.equal(s.held, 0);
  });
  it("dials stay within range", () => {
    const t = turnDials({ freq: 1, amp: 0, phase: 0.5 }, 1, -1, 0, 10);
    assert.equal(t.freq, 1); assert.equal(t.amp, 0);
  });
  it("water never passes the bench", () => {
    assert.equal(waterStep(0.3, 100), WATER_MAX);
  });
  it("each channel choice has its own aftermath", () => {
    assert.notEqual(channelAftermath("r"), channelAftermath("other"));
  });
});
