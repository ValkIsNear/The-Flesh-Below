// Pure rules for the Relay room: soldering the relay wire under the lamp while water rises.
export const SOLDER_RATE = 0.16; // progress per second while the iron is held on the joint
export const SOLDER_DECAY = 0.03; // joint cools and loosens when released
export const WATER_START = 0.12;
export const WATER_RATE = 0.018; // water height (0..1 of the room) per second
export const WATER_MAX = 0.62; // water stops at the bench edge — pressure, not drowning

export function relayStep(progress: number, water: number, holding: boolean, dt: number) {
  const next = holding ? progress + SOLDER_RATE * dt * (1 - water * 0.6) : progress - SOLDER_DECAY * dt;
  return {
    progress: Math.max(0, Math.min(1, next)),
    water: Math.min(WATER_MAX, water + WATER_RATE * dt),
    connected: next >= 1,
  };
}

export const RELAY_LINES = [
  "The lamp is the only dry thing in here.",
  "The wire he asked for. Two ends. One joint.",
  "Hold the iron still. Breathe through it.",
];

export type RelayChannel = "r" | "other";
export const R_CHANNEL = ["R.: —ou there? T-77, I'm getting— relay's live—", "R.: Junction box. Stay on this. Stay on m—"];
export const OTHER_CHANNEL = "Come home.";
export const CHANNEL_CHOICES: { id: RelayChannel; label: string }[] = [
  { id: "r", label: "Hold R.'s channel" },
  { id: "other", label: "Hold the other frequency" },
];
export function channelAftermath(id: RelayChannel) {
  return id === "r"
    ? "I turn the dial until it's only him and static. The other frequency keeps glowing on the panel."
    : "I let his voice break apart. The other frequency stays clean. It doesn't say anything else.";
}
