import { describe, expect, it } from "bun:test";
import { relayStep, WATER_MAX, channelAftermath } from "./relay-flow";

describe("relay soldering", () => {
  it("only connects while the iron is held", () => {
    let s = { progress: 0, water: 0.12, connected: false };
    for (let i = 0; i < 200; i++) s = relayStep(s.progress, s.water, false, 0.1);
    expect(s.connected).toBe(false);
    for (let i = 0; i < 200 && !s.connected; i++) s = relayStep(s.progress, s.water, true, 0.1);
    expect(s.connected).toBe(true);
  });
  it("releasing loosens the joint and water never passes the bench", () => {
    const s = relayStep(0.5, 0.6, false, 10);
    expect(s.progress).toBeLessThan(0.5);
    expect(s.water).toBe(WATER_MAX);
  });
  it("each channel choice has its own aftermath", () => {
    expect(channelAftermath("r")).not.toBe(channelAftermath("other"));
  });
});
