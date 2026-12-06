import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { monologueDue, canOpenSignalDoor, SIGNAL_MONOLOGUE, signalMovement, pullTrigger, stalkerInView, stalkerStep, stalkerHit, stalkerPressure, SIGNAL_AMMO, STALKER_SPAWN_Z } from "./signal-flow";

describe("signal corridor", () => {
  it("allows a full 360-degree turn without changing the movement position", () => {
    for (const yaw of [0, Math.PI / 2, Math.PI, Math.PI * 1.5, Math.PI * 2, Math.PI * 4]) {
      assert.deepEqual(signalMovement(yaw, 0, 0, 1, 1), { x: 0, z: 0 });
    }
    const fullTurn = signalMovement(Math.PI * 2, 1, 0, 1, 1);
    assert.ok(Math.abs(fullTurn.x) < 1e-10);
    assert.equal(fullTurn.z, 1);
  });
  it("walks and sidesteps relative to the direction being viewed", () => {
    const reverse = signalMovement(Math.PI, 1, 0, 1, 1);
    assert.ok(Math.abs(reverse.x) < 1e-10);
    assert.equal(reverse.z, -1);
    const right = signalMovement(Math.PI / 2, 0, 1, 1, 1);
    assert.ok(Math.abs(right.x) < 1e-10);
    assert.equal(right.z, -1);
    assert.equal(signalMovement(Math.PI / 2, 1, 0, 1, 1).x, 1);
  });
  it("plays the three monologue beats in order as Tamara moves forward", () => {
    assert.equal(SIGNAL_MONOLOGUE.length, 3);
    assert.equal(monologueDue(0, 0), null);
    assert.equal(monologueDue(10, 0), 0);
    assert.equal(monologueDue(30, 0), 0); // never skips ahead
    assert.equal(monologueDue(30, 1), 1);
    assert.equal(monologueDue(50, 2), 2);
    assert.equal(monologueDue(59, 3), null);
  });
  it("the far door only opens at the end of the corridor", () => {
    assert.equal(canOpenSignalDoor(5), false);
    assert.equal(canOpenSignalDoor(56), true);
  });
});

describe("signal stalker & sidearm", () => {
  it("has 6 rounds and fires only while aiming", () => {
    assert.equal(SIGNAL_AMMO, 6);
    assert.deepEqual(pullTrigger(6, false), { result: "none", ammo: 6 });
    assert.deepEqual(pullTrigger(6, true), { result: "shot", ammo: 5 });
    assert.deepEqual(pullTrigger(0, true), { result: "dry", ammo: 0 });
  });
  it("spawns after a third of the corridor", () => assert.equal(STALKER_SPAWN_Z, 20));
  it("six shots exhaust the magazine without a reload", () => {
    let ammo = SIGNAL_AMMO;
    for (let i = 0; i < 6; i++) { const shot = pullTrigger(ammo, true); assert.equal(shot.result, "shot"); ammo = shot.ammo; }
    assert.deepEqual(pullTrigger(ammo, true), { result: "dry", ammo: 0 });
  });
  it("only hits the visible suit under the crosshair", () => {
    assert.equal(stalkerHit(0, 8, -1), true);
    assert.equal(stalkerHit(0.5, 8, -1), false);
    assert.equal(stalkerHit(0, -8, -1), false);
    assert.equal(stalkerHit(0, 8, -2), false);
  });
  it("is out of view behind, in view after turning", () => {
    assert.equal(stalkerInView(0, 25, 0, 0, 15), false);
    assert.equal(stalkerInView(0, 25, Math.PI, 0, 15), true);
  });
  it("freezes when seen, approaches when unseen, vanishes within 1.5 m", () => {
    assert.equal(stalkerStep(25, 15, true, 1).z, 15);
    assert.ok(stalkerStep(25, 15, false, 1).z > 15);
    const r = stalkerStep(25, 23.6, false, 0.1);
    assert.equal(r.vanished, true);
    assert.equal(r.z, 16);
  });
  it("pressure grows nearby, intensifies under aim, and stops after sinking", () => {
    const far = stalkerPressure(25, 15, true, false);
    const near = stalkerPressure(25, 23.5, true, false);
    assert.ok(near > far);
    assert.ok(stalkerPressure(25, 15, true, true) > far);
    assert.equal(stalkerPressure(25, 23.5, true, true), 1);
    assert.equal(stalkerPressure(25, 15, false, true), 0);
  });
});
