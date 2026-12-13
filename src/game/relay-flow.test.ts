import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { relayStep, WATER_MAX, channelAftermath } from "./relay-flow";

describe("relay soldering", () => {
  it("only connects while the iron is held", () => {
    let s = { progress: 0, water: 0.12, connected: false };
    for (let i = 0; i < 200; i++) s = relayStep(s.progress, s.water, false, 0.1);
    assert.equal(s.connected, false);
    for (let i = 0; i < 200 && !s.connected; i++) s = relayStep(s.progress, s.water, true, 0.1);
    assert.equal(s.connected, true);
  });
  it("releasing loosens the joint and water never passes the bench", () => {
    const s = relayStep(0.5, 0.6, false, 10);
    assert.ok(s.progress < 0.5);
    assert.equal(s.water, WATER_MAX);
  });
  it("each channel choice has its own aftermath", () => {
    assert.notEqual(channelAftermath("r"), channelAftermath("other"));
  });
});
