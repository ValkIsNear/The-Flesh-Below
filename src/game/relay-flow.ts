// Pure rules for the Relay room: tuning the relay oscilloscope to R.'s carrier while water rises.
export const WATER_START = 0.12;
export const WATER_RATE = 0.012; // water height (0..1 of the room) per second
export const WATER_MAX = 0.34; // water stops at the bench edge — pressure, not drowning

export type Tune = { freq: number; amp: number; phase: number };
export const TUNE_START: Tune = { freq: 0.2, amp: 0.25, phase: 0.85 };
export const TUNE_TARGET: Tune = { freq: 0.62, amp: 0.78, phase: 0.31 };
export const TUNE_TOLERANCE = 0.05; // each dial must sit this close to the carrier
export const TUNE_LOCK_SECONDS = 1.5; // hold every dial in tolerance this long to lock
export const TUNE_SPEED = 0.22; // dial travel per second

export function waterStep(water: number, dt: number) {
  return Math.min(WATER_MAX, water + WATER_RATE * dt);
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
export function turnDials(t: Tune, dFreq: number, dAmp: number, dPhase: number, dt: number): Tune {
  return { freq: clamp(t.freq + dFreq * TUNE_SPEED * dt), amp: clamp(t.amp + dAmp * TUNE_SPEED * dt), phase: clamp(t.phase + dPhase * TUNE_SPEED * dt) };
}

/** 1 = perfect carrier match, 0 = far off. Driven by the worst dial. */
export function tuneMatch(t: Tune, target: Tune = TUNE_TARGET) {
  const worst = Math.max(Math.abs(t.freq - target.freq), Math.abs(t.amp - target.amp), Math.abs(t.phase - target.phase));
  return clamp(1 - worst / 0.5);
}
export function inTolerance(t: Tune, target: Tune = TUNE_TARGET) {
  return [t.freq - target.freq, t.amp - target.amp, t.phase - target.phase].every(d => Math.abs(d) <= TUNE_TOLERANCE);
}
/** Lock timer: fills while all dials are in tolerance, resets the moment one drifts out. */
export function lockStep(held: number, t: Tune, dt: number) {
  const next = inTolerance(t) ? held + dt : 0;
  return { held: next, locked: next >= TUNE_LOCK_SECONDS };
}

export const RELAY_LINES = [
  "Emergency lamp. One dry bench. Water still rising.",
  "R.'s carrier is buried under the station noise.",
  "Live terminals. Wet gloves. I keep my hands steady.",
];

export type RelayChannel = "r" | "other";
export const R_CHANNEL = [
  "R.: T-77. Relay current is stable. You can leave the box.",
  "T-77: Your carrier is still breaking up.",
  "R.: It will hold long enough. Get out of the water.",
  "T-77: R., there is another carrier on this band.",
];
export const OTHER_CHANNEL = "Come home.";
export const CHANNEL_CHOICES: { id: RelayChannel; label: string }[] = [
  { id: "r", label: "Hold R.'s channel" },
  { id: "other", label: "Hold the other frequency" },
];
export function channelAftermath(id: RelayChannel) {
  return id === "r"
    ? "I hold R.'s carrier open. His breathing returns between bursts of static. The second trace stays on the glass: no callsign, no origin."
    : "I open the second frequency. R.'s carrier drops into noise. The voice says nothing else. The trace remains steady.";
}
