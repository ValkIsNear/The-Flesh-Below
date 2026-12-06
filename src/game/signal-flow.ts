// Browser-safe rules for the "Signal" corridor: length, monologue triggers, exit door.
export const SIGNAL_LENGTH = 60;
export const SIGNAL_DOOR_Z = 57;
export const SIGNAL_DOOR_RANGE = 2.2;

/** Camera-relative movement uses the same clockwise yaw as the projection. */
export function signalMovement(yaw: number, forward: number, side: number, speed: number, dt: number) {
  if (forward === 0 && side === 0) return { x: 0, z: 0 };
  return {
    x: (Math.sin(yaw) * forward + Math.cos(yaw) * side) * speed * dt,
    z: (Math.cos(yaw) * forward - Math.sin(yaw) * side) * speed * dt,
  };
}

export const SIGNAL_MONOLOGUE = [
  { id: "cold", z: 9, text: "The water is colder than it was thirty minutes ago." },
  { id: "bulkhead", z: 26, text: "This bulkhead isn't on the station schematics." },
  { id: "static", z: 43, text: "Static is chewing through his channel." },
] as const;

/** Index of the next monologue beat reached at z, given how many already played. */
export function monologueDue(z: number, played: number): number | null {
  const beat = SIGNAL_MONOLOGUE[played];
  return beat && z >= beat.z ? played : null;
}

export function canOpenSignalDoor(z: number) {
  return z >= SIGNAL_DOOR_Z - SIGNAL_DOOR_RANGE;
}

/** Water level as a fraction of corridor height; rises slowly toward the door. */
export function waterLevel(z: number) {
  return 0.06 + Math.min(1, Math.max(0, z / SIGNAL_LENGTH)) * 0.08;
}

// ---- Stalker & sidearm rules (pure, tested) ----
export const SIGNAL_AMMO = 6;
export const STALKER_SPAWN_Z = SIGNAL_LENGTH / 3;
export const STALKER_SPAWN_GAP = 9;
export const STALKER_VANISH_RANGE = 1.5;
export const STALKER_SPEED = 0.55;
const VIEW_COS = Math.cos(0.8);

/** Left click only fires while aiming; an empty gun only clicks. */
export function pullTrigger(ammo: number, aiming: boolean): { result: "none" | "shot" | "dry"; ammo: number } {
  if (!aiming) return { result: "none", ammo };
  if (ammo <= 0) return { result: "dry", ammo: 0 };
  return { result: "shot", ammo: ammo - 1 };
}

/** True when the stalker is inside the camera's view cone (same yaw as signalMovement). */
export function stalkerInView(camX: number, camZ: number, yaw: number, sx: number, sz: number) {
  const dx = sx - camX, dz = sz - camZ, len = Math.hypot(dx, dz);
  if (len < 1e-6) return true;
  return (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / len > VIEW_COS;
}

/** Unseen it drifts toward her; seen it freezes. Too close while unseen → vanish & respawn farther back. */
export function stalkerStep(camZ: number, sz: number, seen: boolean, dt: number): { z: number; vanished: boolean } {
  if (seen) return { z: sz, vanished: false };
  const dir = Math.sign(camZ - sz) || 1;
  const z = sz + dir * STALKER_SPEED * dt;
  if (Math.abs(camZ - z) <= STALKER_VANISH_RANGE) return { z: Math.max(0.6, camZ - STALKER_SPAWN_GAP), vanished: true };
  return { z, vanished: false };
}

export const STALKER_SANK_LINE = "It sank like it already knew how.";

/** Crosshair intersection with the same suit dimensions used in the renderer. */
export function stalkerHit(cameraX: number, depth: number, waterY: number) {
  return depth > 0.06 && Math.abs(cameraX) < 0.34 && waterY <= 0 && waterY + 1.9 >= 0;
}

/** Proximity drives the suit's pressure whine; holding it under the crosshair adds strain. */
export function stalkerPressure(camZ: number, stalkerZ: number, active: boolean, targeted: boolean) {
  if (!active) return 0;
  const distance = Math.abs(camZ - stalkerZ);
  const proximity = Math.max(0, Math.min(1, (18 - distance) / (18 - STALKER_VANISH_RANGE)));
  return Math.min(1, proximity * 0.75 + (targeted ? 0.35 : 0));
}
