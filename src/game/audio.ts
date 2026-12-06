// Minimal procedural audio: deep drone, footstep clangs, and a slow Duster-like
// ambient music bed (slow detuned chord pad in a minor key with a soft pulse).

let ctx: AudioContext | null = null;
let droneGain: GainNode | null = null;
let droneNodes: { osc: OscillatorNode; noise: AudioBufferSourceNode; filter: BiquadFilterNode } | null = null;
let musicGain: GainNode | null = null;
let musicNodes: { oscs: OscillatorNode[]; lfo: OscillatorNode; lfoGain: GainNode; timer: number } | null = null;
let masterVolume = 0.6;


function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

export function unlockAudio() {
  const c = getCtx();
  if (c && c.state === "suspended") void c.resume();
}

// Band-limited, broken carrier. Every node is stopped on scene/line change.
export function radioCarrier(seconds = 1.3) {
  const c = getCtx();
  if (!c) return () => {};
  const source = c.createBufferSource();
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const t = i / c.sampleRate;
    samples[i] = (Math.random() * 2 - 1) * (Math.sin(t * 39) > 0.35 ? 0.08 : 0.28);
  }
  source.buffer = buffer;
  const filter = c.createBiquadFilter(); filter.type = "bandpass"; filter.frequency.value = 1350; filter.Q.value = 0.8;
  const gain = c.createGain(); gain.gain.value = 0.25 * masterVolume;
  source.connect(filter).connect(gain).connect(c.destination); source.start();
  const stop = () => { try { source.stop(); } catch { /* already stopped */ } source.disconnect(); filter.disconnect(); gain.disconnect(); };
  source.onended = stop;
  return stop;
}

export function setMasterVolume(v: number) {
  masterVolume = Math.max(0, Math.min(1, v));
  if (droneGain) droneGain.gain.value = 0.18 * masterVolume;
  if (musicGain) musicGain.gain.value = 0.14 * masterVolume;
}


export function startDrone(intensity = 0.5) {
  const c = getCtx();
  if (!c) return;
  stopDrone();
  const osc = c.createOscillator();
  osc.type = "sine";
  osc.frequency.value = 42 + intensity * 12;

  const noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.4;
  const noise = c.createBufferSource();
  noise.buffer = noiseBuf;
  noise.loop = true;

  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 220 + intensity * 200;

  const g = c.createGain();
  g.gain.value = 0.18 * masterVolume;

  osc.connect(g);
  noise.connect(filter).connect(g);
  g.connect(c.destination);

  osc.start();
  noise.start();
  droneGain = g;
  droneNodes = { osc, noise, filter };
}

export function stopDrone() {
  if (droneNodes && droneGain && ctx) {
    try {
      droneNodes.osc.stop();
      droneNodes.noise.stop();
    } catch {
      // ignore
    }
    droneGain.disconnect();
    droneGain = null;
    droneNodes = null;
  }
}

// Simple, retro "klang" — square-wave decay reminiscent of early survival-horror
// footsteps. The "hydraulic" variant is a softer, lower thunk used for airlocks.
export function clang(kind: "step" | "hydraulic" = "step") {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "square";
  const baseFreq = kind === "hydraulic" ? 110 : 180;
  const endFreq = kind === "hydraulic" ? 55 : 90;
  o.frequency.setValueAtTime(baseFreq, now);
  o.frequency.exponentialRampToValueAtTime(endFreq, now + 0.14);
  // airlock noticeably softer than before; steps a clean klang
  const amp = (kind === "hydraulic" ? 0.10 : 0.22) * masterVolume;
  const dur = kind === "hydraulic" ? 0.28 : 0.22;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(amp, now + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g).connect(c.destination);
  o.start(now);
  o.stop(now + dur + 0.02);
}

// Soft, non-intrusive notification chime: two quiet sine tones, slow attack,
// long tail — closer to a distant sonar blip than an alert.
export function softChime() {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1500;
  lp.connect(c.destination);
  // Kin to the hull-tap of the footsteps, but higher, softer and ringing.
  [
    { f: 392, t: 0, amp: 0.045, type: "triangle" as OscillatorType },
    { f: 587, t: 0.11, amp: 0.03, type: "sine" as OscillatorType },
    { f: 1174, t: 0.11, amp: 0.012, type: "sine" as OscillatorType },
  ].forEach(({ f, t, amp, type }) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    const s = now + t;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp * masterVolume), s + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 1.5);
    o.connect(g).connect(lp);
    o.start(s);
    o.stop(s + 1.6);
  });
}


export function heartbeat() {
  const c = getCtx();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = "sine";
  o.frequency.value = 60;
  const now = c.currentTime;
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.4 * masterVolume, now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
  o.connect(g).connect(c.destination);
  o.start(now);
  o.stop(now + 0.4);
}

// ---- Ambient music (Duster "Letting Go" vibe: slow, low, melancholic) ----
// A drifting chord progression in F# minor: F#m – D – A – E (vi – IV – I – V).
// Each chord sustains ~9s. Detuned sines + soft noise bed + slow LFO swell.

const CHORDS: number[][] = [
  // F#m: F#2 A2 C#3 F#3
  [92.5, 110.0, 138.59, 185.0],
  // D:   D2  A2  F#3 D3
  [73.42, 110.0, 185.0, 146.83],
  // A:   A2  C#3 E3  A3
  [110.0, 138.59, 164.81, 220.0],
  // E:   E2  B2  G#3 E3
  [82.41, 123.47, 207.65, 164.81],
];

const CHORD_SECONDS = 9;

export function startMusic() {
  const c = getCtx();
  if (!c) return;
  stopMusic();

  const master = c.createGain();
  master.gain.value = 0.14 * masterVolume;
  master.connect(c.destination);

  // soft tape-hiss bed
  const noiseBuf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * 0.06;
  const noise = c.createBufferSource();
  noise.buffer = noiseBuf;
  noise.loop = true;
  const nf = c.createBiquadFilter();
  nf.type = "lowpass";
  nf.frequency.value = 1200;
  const ng = c.createGain();
  ng.gain.value = 0.5;
  noise.connect(nf).connect(ng).connect(master);
  noise.start();

  // slow LFO swelling the bus
  const lfo = c.createOscillator();
  lfo.frequency.value = 0.06;
  const lfoGain = c.createGain();
  lfoGain.gain.value = 0.06 * masterVolume;
  lfo.connect(lfoGain).connect(master.gain);
  lfo.start();

  // 4 voices, kept alive and re-tuned per chord change
  const oscs: OscillatorNode[] = [];
  const voiceGains: GainNode[] = [];
  for (let i = 0; i < 4; i++) {
    const o = c.createOscillator();
    o.type = i === 0 ? "triangle" : "sine";
    o.detune.value = (i - 1.5) * 6; // slight chorus
    const g = c.createGain();
    g.gain.value = 0;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 900;
    o.connect(f).connect(g).connect(master);
    o.start();
    oscs.push(o);
    voiceGains.push(g);
  }

  let chordIdx = 0;
  const setChord = (idx: number) => {
    const chord = CHORDS[idx % CHORDS.length];
    const now = c.currentTime;
    chord.forEach((freq, i) => {
      oscs[i].frequency.cancelScheduledValues(now);
      oscs[i].frequency.linearRampToValueAtTime(freq, now + 2.0);
      voiceGains[i].gain.cancelScheduledValues(now);
      // fade in, hold, fade out within chord window
      voiceGains[i].gain.linearRampToValueAtTime(0.22, now + 2.5);
      voiceGains[i].gain.linearRampToValueAtTime(0.18, now + CHORD_SECONDS - 1);
    });
  };
  setChord(chordIdx);
  const timer = window.setInterval(() => {
    chordIdx++;
    setChord(chordIdx);
  }, CHORD_SECONDS * 1000);

  musicGain = master;
  musicNodes = { oscs: [...oscs, noise as unknown as OscillatorNode], lfo, lfoGain, timer };
}

export function stopMusic() {
  if (musicNodes && musicGain && ctx) {
    window.clearInterval(musicNodes.timer);
    const now = ctx.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.linearRampToValueAtTime(0, now + 1.2);
    const oscs = musicNodes.oscs;
    const lfo = musicNodes.lfo;
    const g = musicGain;
    window.setTimeout(() => {
      oscs.forEach((o) => { try { o.stop(); } catch { /* noop */ } });
      try { lfo.stop(); } catch { /* noop */ }
      try { g.disconnect(); } catch { /* noop */ }
    }, 1400);
    musicGain = null;
    musicNodes = null;
  }
}

// Distant metallic groan: a slow pitch-bent, filtered sawtooth.
export function metalGroan() {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator(); osc.type = "sawtooth";
  osc.frequency.setValueAtTime(70 + Math.random() * 30, t);
  osc.frequency.linearRampToValueAtTime(38 + Math.random() * 12, t + 2.6);
  const filter = c.createBiquadFilter(); filter.type = "lowpass"; filter.frequency.value = 320; filter.Q.value = 6;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.09 * masterVolume, t + 0.8);
  gain.gain.linearRampToValueAtTime(0, t + 2.8);
  osc.connect(filter).connect(gain).connect(c.destination);
  osc.start(t); osc.stop(t + 3);
  osc.onended = () => { osc.disconnect(); filter.disconnect(); gain.disconnect(); };
}

function noiseBurst(seconds: number, freq: number, q: number, amp: number, type: BiquadFilterType = "bandpass", delay = 0) {
  const c = getCtx();
  if (!c) return;
  const t = c.currentTime + delay;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * seconds), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / d.length);
  const s = c.createBufferSource(); s.buffer = buf;
  const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = c.createGain(); g.gain.value = amp * masterVolume;
  s.connect(f).connect(g).connect(c.destination); s.start(t);
  s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
}

export function wetStep(volume = 1) {
  noiseBurst(0.35, 260, 2, 0.12 * volume, "lowpass");
  noiseBurst(0.2, 900, 3, 0.03 * volume, "bandpass", 0.08);
}

export function gunshot() {
  const c = getCtx();
  if (!c) return;
  noiseBurst(0.18, 1800, 0.7, 0.5, "lowpass");
  const t = c.currentTime;
  const o = c.createOscillator(); o.type = "square";
  o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
  const g = c.createGain(); g.gain.setValueAtTime(0.25 * masterVolume, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.3);
  // wet underwater echo
  [0.22, 0.5, 0.85].forEach((d, i) => noiseBurst(0.5, 320 - i * 60, 1.5, 0.12 / (i + 1), "lowpass", d));
}

export function dryClick() { noiseBurst(0.04, 3200, 6, 0.15); noiseBurst(0.03, 2200, 6, 0.08, "bandpass", 0.06); }

export function heavySplash() {
  noiseBurst(1.2, 220, 0.8, 0.35, "lowpass");
  noiseBurst(0.8, 600, 1, 0.1, "bandpass", 0.15);
  noiseBurst(1.6, 140, 1, 0.12, "lowpass", 0.6);
}

/** Continuous, cancellable scene ambience: silence the second breath immediately on aim/death. */
export function signalBreathing() {
  const c = getCtx();
  if (!c) return { update: (_active: boolean, _aimed: boolean) => {}, stop: () => {} };
  const buffer = c.createBuffer(1, c.sampleRate * 4, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const sources: AudioBufferSourceNode[] = [];
  const nodes: AudioNode[] = [];
  const layer = (frequency: number) => {
    const source = c.createBufferSource(); source.buffer = buffer; source.loop = true;
    const filter = c.createBiquadFilter(); filter.type = "bandpass"; filter.frequency.value = frequency;
    const gain = c.createGain(); gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(c.destination); source.start();
    sources.push(source); nodes.push(source, filter, gain); return gain;
  };
  const own = layer(650), other = layer(330), staticGain = layer(1450);
  return {
    update: (active: boolean, aimed: boolean) => {
      const t = c.currentTime;
      own.gain.value = aimed ? 0 : (0.012 + Math.max(0, Math.sin(t * 2.1)) * 0.04) * masterVolume;
      other.gain.value = active && !aimed ? (0.012 + Math.max(0, Math.sin(t * 1.1)) * 0.06) * masterVolume : 0;
      staticGain.gain.value = active && aimed ? 0.025 * masterVolume : 0;
    },
    stop: () => { for (const s of sources) { try { s.stop(); } catch { /* ended */ } } for (const n of nodes) n.disconnect(); },
  };
}

/** A failing pressure suit: thin whining metal, leaking air and a low chest-load rumble. */
export function pressureWhine() {
  const c = getCtx();
  if (!c) return { update: (_intensity: number) => {}, stop: () => {} };
  const output = c.createGain(); output.gain.value = 0; output.connect(c.destination);
  const nodes: AudioNode[] = [output];
  const sources: AudioScheduledSourceNode[] = [];

  const whine = c.createOscillator(); whine.type = "triangle"; whine.frequency.value = 760;
  const whineGain = c.createGain(); whineGain.gain.value = 0.12;
  whine.connect(whineGain).connect(output); whine.start();
  sources.push(whine); nodes.push(whine, whineGain);

  const overtone = c.createOscillator(); overtone.type = "sine"; overtone.frequency.value = 1190;
  const overtoneGain = c.createGain(); overtoneGain.gain.value = 0.045;
  overtone.connect(overtoneGain).connect(output); overtone.start();
  sources.push(overtone); nodes.push(overtone, overtoneGain);

  const buffer = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const air = c.createBufferSource(); air.buffer = buffer; air.loop = true;
  const airFilter = c.createBiquadFilter(); airFilter.type = "bandpass"; airFilter.frequency.value = 1850; airFilter.Q.value = 2.8;
  const airGain = c.createGain(); airGain.gain.value = 0.16;
  air.connect(airFilter).connect(airGain).connect(output); air.start();
  sources.push(air); nodes.push(air, airFilter, airGain);

  const pressure = c.createOscillator(); pressure.type = "sine"; pressure.frequency.value = 43;
  const pressureGain = c.createGain(); pressureGain.gain.value = 0.2;
  pressure.connect(pressureGain).connect(output); pressure.start();
  sources.push(pressure); nodes.push(pressure, pressureGain);

  return {
    update: (intensity: number) => {
      const amount = Math.max(0, Math.min(1, intensity));
      const t = c.currentTime;
      // Uneven pitch and leaking breath keep it organic rather than a steady alarm.
      const strain = 0.55 + Math.max(0, Math.sin(t * 1.37)) * 0.45;
      output.gain.setTargetAtTime(amount * strain * 0.16 * masterVolume, t, 0.06);
      whine.frequency.setTargetAtTime(690 + amount * 260 + Math.sin(t * 0.91) * 85, t, 0.08);
      overtone.frequency.setTargetAtTime(1100 + amount * 370 + Math.sin(t * 1.13) * 60, t, 0.08);
      airFilter.frequency.setTargetAtTime(1550 + Math.sin(t * 0.73) * 500, t, 0.1);
    },
    stop: () => {
      for (const source of sources) { try { source.stop(); } catch { /* already stopped */ } }
      for (const node of nodes) node.disconnect();
    },
  };
}
