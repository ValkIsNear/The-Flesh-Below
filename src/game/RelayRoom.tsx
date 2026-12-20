import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { createTunnelSurfaces } from "./tunnel-surfaces";
import { drawHeldRifle } from "./held-rifle";
import { clang, dryClick, heavySplash, metalGroan, pressureWhine, radioCarrier, softChime, unlockAudio, wetStep } from "./audio";
import { signalMovement } from "./signal-flow";
import { CHANNEL_CHOICES, OTHER_CHANNEL, RELAY_LINES, R_CHANNEL, TUNE_LOCK_SECONDS, TUNE_START, TUNE_TARGET, WATER_START, channelAftermath, inTolerance, lockStep, tuneMatch, turnDials, waterStep, type RelayChannel } from "./relay-flow";

type Phase = "walk" | "tune" | "channels" | "held";
const W = 480, H = 270, F = 255;
const RX = 2, FLOOR = -1.25, CEIL = 0.95, BACK = 0, FRONT = 5.5;
const BENCH_Z = 4.2, BENCH_Y = -0.45, LAMP: [number, number, number] = [0, 0.8, 4.3];

// First-person Relay room in the same software projection and grey materials as the Signal corridor.
// Walk to the bench, open the relay oscilloscope (E / click) and tune three dials onto R.'s carrier while the water climbs.
export default function RelayRoom({ onChoose }: { onChoose?: (c: RelayChannel) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>("walk");
  const otherRef = useRef(false);
  const [phase, setPhase] = useState<Phase>("walk");
  const [match, setMatch] = useState(0);
  const [locking, setLocking] = useState(0);
  const [near, setNear] = useState(false);
  const [line, setLine] = useState(0);
  const [rShown, setRShown] = useState(0);
  const [other, setOther] = useState(false);
  const [held, setHeld] = useState<RelayChannel | null>(null);
  phaseRef.current = phase; otherRef.current = other;

  useEffect(() => { const t = [5000, 11000].map((ms, i) => window.setTimeout(() => setLine(i + 1), ms)); return () => t.forEach(clearTimeout); }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const g = canvas.getContext("2d"); if (!g) return;
    g.imageSmoothingEnabled = false;
    const surfaces = createTunnelSurfaces(true);
    const keys = new Set<string>();
    const cam = { x: 0, z: 1, yaw: 0, bob: 0 };
    const s = { tune: { ...TUNE_START }, held: 0, water: WATER_START, blackout: 0 };
    let nearRef = false, raf = 0, last = performance.now(), groan = 3, burst = 6, stepAcc = 0, shownMatch = -1, wasIn = false;
    const openScope = () => { if (phaseRef.current === "walk" && nearRef) { phaseRef.current = "tune"; setPhase("tune"); clang("hydraulic"); } };
    const down = (e: KeyboardEvent) => { unlockAudio(); if (e.code === "Space") e.preventDefault(); if (e.code === "KeyE" && phaseRef.current === "walk") openScope(); keys.add(e.code); };
    const up = (e: KeyboardEvent) => { keys.delete(e.code); };
    const mdown = (e: MouseEvent) => { if (e.target !== canvas && document.pointerLockElement !== canvas) return; unlockAudio(); canvas.requestPointerLock?.(); if (e.button === 0) openScope(); };
    const mup = () => {};
    const move = (e: MouseEvent) => { if (document.pointerLockElement === canvas && phaseRef.current !== "tune") cam.yaw += e.movementX * 0.0022; };
    const blur = () => { keys.clear(); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", blur);
    window.addEventListener("mousedown", mdown); window.addEventListener("mouseup", mup); window.addEventListener("mousemove", move);

    type P = readonly [number, number, number];
    const proj = (x: number, y: number, z: number): P => {
      const dx = x - cam.x, dz = z - cam.z, yaw = cam.yaw;
      return [dx * Math.cos(yaw) - dz * Math.sin(yaw), y - Math.sin(cam.bob) * 0.03, dx * Math.sin(yaw) + dz * Math.cos(yaw)];
    };
    const screen = (p: P) => [W / 2 + p[0] / p[2] * F, H / 2 - p[1] / p[2] * F] as const;
    type V = { p: P; u: number; v: number };
    const clip = (vs: V[]) => { const r: V[] = []; for (let i = 0; i < vs.length; i++) { const a = vs[i]!, b = vs[(i + 1) % vs.length]!; if (a.p[2] >= 0.06) r.push(a); if ((a.p[2] >= 0.06) !== (b.p[2] >= 0.06)) { const k = (0.06 - a.p[2]) / (b.p[2] - a.p[2]); r.push({ p: [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k, 0.06], u: a.u + (b.u - a.u) * k, v: a.v + (b.v - a.v) * k }); } } return r; };
    const quad = (pts: P[], fill: string) => { const poly = clip(pts.map(p => ({ p, u: 0, v: 0 }))); if (poly.length < 3) return; g.beginPath(); poly.forEach((v, i) => { const q = screen(v.p); if (i) g.lineTo(...q); else g.moveTo(...q); }); g.closePath(); g.fillStyle = fill; g.fill(); };
    // Light comes from the lamp over the bench, not from the camera.
    const lit = (x: number, y: number, z: number, flick: number) => Math.min(1, 0.12 + 1.5 * flick / (1 + ((x - LAMP[0]) ** 2 + (y - LAMP[1]) ** 2 * 0.6 + (z - LAMP[2]) ** 2) * 0.55));
    const textured = (pts: P[], tex: HTMLCanvasElement, light: number) => {
      const uv = [[0, 0], [64, 0], [64, 64], [0, 64]] as const;
      for (const idx of [[0, 1, 2], [0, 2, 3]] as const) {
        const poly = clip(idx.map(i => ({ p: pts[i]!, u: uv[i][0], v: uv[i][1] })));
        for (let j = 1; j + 1 < poly.length; j++) {
          const u = poly[0]!, v = poly[j]!, w = poly[j + 1]!;
          const a = screen(u.p), b = screen(v.p), c = screen(w.p);
          const du1 = v.u - u.u, dv1 = v.v - u.v, du2 = w.u - u.u, dv2 = w.v - u.v, det = du1 * dv2 - du2 * dv1;
          if (Math.abs(det) < 1e-8) continue;
          const m11 = ((b[0] - a[0]) * dv2 - (c[0] - a[0]) * dv1) / det, m12 = ((b[1] - a[1]) * dv2 - (c[1] - a[1]) * dv1) / det;
          const m21 = ((c[0] - a[0]) * du1 - (b[0] - a[0]) * du2) / det, m22 = ((c[1] - a[1]) * du1 - (b[1] - a[1]) * du2) / det;
          g.save(); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); g.clip();
          g.transform(m11, m12, m21, m22, a[0] - m11 * u.u - m21 * u.v, a[1] - m12 * u.u - m22 * u.v); g.drawImage(tex, 0, 0); g.restore();
        }
      }
      quad(pts, `rgba(0,0,0,${1 - light})`);
      quad(pts, `rgba(230,150,60,${Math.max(0, light - 0.35) * 0.18})`);
    };
    const rgb = (c: [number, number, number], k: number) => `rgb(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0})`;
    const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: [number, number, number], flick: number) => {
      const k = (x: number, y: number, z: number, m: number) => rgb(c, lit(x, y, z, flick) * m);
      quad([proj(x0, y1, z0), proj(x1, y1, z0), proj(x1, y1, z1), proj(x0, y1, z1)], k((x0 + x1) / 2, y1, (z0 + z1) / 2, 1.1));
      quad([proj(x0, y1, z0), proj(x1, y1, z0), proj(x1, y0, z0), proj(x0, y0, z0)], k((x0 + x1) / 2, (y0 + y1) / 2, z0, 0.8));
      if (cam.x < x0) quad([proj(x0, y1, z0), proj(x0, y1, z1), proj(x0, y0, z1), proj(x0, y0, z0)], k(x0, y1, z0, 0.6));
      if (cam.x > x1) quad([proj(x1, y1, z0), proj(x1, y1, z1), proj(x1, y0, z1), proj(x1, y0, z0)], k(x1, y1, z0, 0.6));
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
      const ph = phaseRef.current;
      const tuning = ph === "tune";
      const fwd = tuning ? 0 : (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
      const side = tuning ? 0 : (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
      if (!tuning && keys.has("ArrowLeft")) cam.yaw -= dt; if (!tuning && keys.has("ArrowRight")) cam.yaw += dt;
      const m = signalMovement(cam.yaw, fwd, side * 0.7, 1.2 * (1 - s.water * 0.5), dt);
      cam.x = Math.max(-RX + 0.3, Math.min(RX - 0.3, cam.x + m.x)); cam.z = Math.max(BACK + 0.4, Math.min(BENCH_Z - 0.75, cam.z + m.z));
      if (fwd || side) { cam.bob += dt * 6; stepAcc += Math.hypot(m.x, m.z); if (stepAcc > 0.9) { stepAcc = 0; clang("step"); wetStep(0.4); } }
      const isNear = Math.hypot(cam.x, BENCH_Z - cam.z) < 1.3 && Math.cos(cam.yaw) > 0.7;
      if (isNear !== nearRef) { nearRef = isNear; setNear(isNear); }
      if (tuning) {
        const k = (p: string, n: string) => (keys.has(p) ? 1 : 0) - (keys.has(n) ? 1 : 0);
        s.tune = turnDials(s.tune, k("KeyD", "KeyA"), k("KeyW", "KeyS"), k("KeyE", "KeyQ"), dt);
        const l = lockStep(s.held, s.tune, dt); s.held = l.held;
        const inT = inTolerance(s.tune); if (inT && !wasIn) radioCarrier(0.4); if (!inT && wasIn) dryClick(); wasIn = inT;
        const mm = Math.round(tuneMatch(s.tune) * 100); if (mm !== shownMatch) { shownMatch = mm; setMatch(mm / 100); }
        setLocking(Math.min(1, s.held / TUNE_LOCK_SECONDS));
        if (l.locked) { phaseRef.current = "channels"; setPhase("channels"); softChime(); }
      }
      s.water = waterStep(s.water, dt);
      // pressure events: valves burst, the lamp browns out — more often the further off the carrier is
      if ((burst -= dt) <= 0) { burst = 4 + Math.random() * 5; if (ph === "walk" || ph === "tune") { heavySplash(); if (Math.random() < 0.6) { const w = pressureWhine(); w.update(0.5); window.setTimeout(w.stop, 1400); } s.blackout = 0.25 + Math.random() * 0.4; } }
      if (tuning && Math.random() < dt * (1 - tuneMatch(s.tune)) * 0.8) s.blackout = Math.max(s.blackout, 0.12);
      s.blackout = Math.max(0, s.blackout - dt);
      canvas.dataset.match = tuneMatch(s.tune).toFixed(2);
      canvas.dataset.freq = s.tune.freq.toFixed(2);
      canvas.dataset.amp = s.tune.amp.toFixed(2);
      canvas.dataset.phase = s.tune.phase.toFixed(2);

      const flick = s.blackout > 0 ? 0.04 : (Math.sin(t * 17) > -0.9 ? 1 : 0.35) * (0.9 + Math.sin(t * 23) * 0.05);
      const water = FLOOR + s.water * (CEIL - FLOOR);
      g.fillStyle = "#020303"; g.fillRect(0, 0, W, H);
      // room shell: ceiling, back/front walls, side walls — far tiles first
      const tiles: { d: number; draw: () => void }[] = [];
      for (let z = BACK; z < FRONT; z++) for (let x = -RX; x < RX; x++) {
        const cx = x + 0.5, cz = z + 0.5, d = (cx - cam.x) ** 2 + (cz - cam.z) ** 2;
        tiles.push({ d: d + 4, draw: () => textured([proj(x, CEIL, z), proj(x + 1, CEIL, z), proj(x + 1, CEIL, z + 1), proj(x, CEIL, z + 1)], surfaces.ceiling, lit(cx, CEIL, cz, flick) * 0.8) });
      }
      for (let z = BACK; z < FRONT; z++) for (const x of [-RX, RX]) {
        const cz = z + 0.5;
        tiles.push({ d: (x - cam.x) ** 2 + (cz - cam.z) ** 2, draw: () => textured([proj(x, CEIL, z), proj(x, CEIL, z + 1), proj(x, water, z + 1), proj(x, water, z)], surfaces.wall, lit(x, 0, cz, flick)) });
      }
      for (let x = -RX; x < RX; x++) for (const z of [BACK, FRONT]) {
        const cx = x + 0.5;
        tiles.push({ d: (cx - cam.x) ** 2 + (z - cam.z) ** 2, draw: () => textured([proj(x, CEIL, z), proj(x + 1, CEIL, z), proj(x + 1, water, z), proj(x, water, z)], surfaces.wall, lit(cx, 0, z, flick) * (z === FRONT ? 1 : 0.8)) });
      }
      tiles.sort((a, b) => b.d - a.d).forEach(tl => tl.draw());
      // cable trays and conduit along the front wall
      for (const y of [0.55, 0.35]) quad([proj(-RX, y, FRONT - 0.02), proj(RX, y, FRONT - 0.02), proj(RX, y - 0.05, FRONT - 0.02), proj(-RX, y - 0.05, FRONT - 0.02)], rgb([50, 52, 52], lit(0, y, FRONT, flick)));
      // relay cabinet on the wall
      box(-0.55, 0.55, -0.4, 0.45, FRONT - 0.35, FRONT - 0.02, [46, 50, 52], flick);
      quad([proj(-0.45, 0.35, FRONT - 0.36), proj(0.45, 0.35, FRONT - 0.36), proj(0.45, -0.3, FRONT - 0.36), proj(-0.45, -0.3, FRONT - 0.36)], rgb([12, 14, 15], 1));
      const led = (x: number, y: number, c: [number, number, number]) => quad([proj(x, y, FRONT - 0.37), proj(x + 0.05, y, FRONT - 0.37), proj(x + 0.05, y - 0.05, FRONT - 0.37), proj(x, y - 0.05, FRONT - 0.37)], rgb(c, 0.6 + 0.4 * Math.sin(t * 5)));
      led(0.3, 0.28, ph === "walk" || ph === "tune" ? [140, 30, 25] : [230, 160, 60]);
      if (ph === "channels" || ph === "held") led(0.3, 0.18, otherRef.current ? [210, 90, 110] : [50, 30, 30]);
      // bench
      box(-1.1, 1.1, BENCH_Y - 0.06, BENCH_Y, BENCH_Z - 0.45, BENCH_Z + 0.45, [58, 50, 44], flick);
      for (const x of [-1, 1]) box(x - 0.05, x + 0.05, water, BENCH_Y - 0.06, BENCH_Z - 0.05, BENCH_Z + 0.05, [36, 34, 32], flick);
      // wire: two ends meeting under the lamp, gap closes with the joint
      const gap = ph === "walk" || ph === "tune" ? 0.06 : 0, wy = BENCH_Y + 0.02;
      g.lineWidth = 2; g.strokeStyle = rgb([190, 110, 60], lit(0, wy, BENCH_Z, flick));
      const line3 = (pts: [number, number, number][]) => { const ps = pts.map(p => proj(...p)); if (ps.some(p => p[2] < 0.06)) return; g.beginPath(); ps.forEach((p, i) => { const q = screen(p); if (i) g.lineTo(...q); else g.moveTo(...q); }); g.stroke(); };
      line3([[-0.95, wy, BENCH_Z + 0.2], [-0.6, wy + 0.04, BENCH_Z], [-0.02 - gap, wy, BENCH_Z - 0.1]]);
      line3([[0.02 + gap, wy, BENCH_Z - 0.1], [0.4, wy, BENCH_Z + 0.1], [0.3, -0.3, FRONT - 0.36]]);
      // hanging lamp + light cone
      line3([[0, CEIL, LAMP[2]], [0, LAMP[1] + 0.08, LAMP[2]]]);
      box(-0.15, 0.15, LAMP[1] - 0.04, LAMP[1] + 0.08, LAMP[2] - 0.12, LAMP[2] + 0.12, [80, 70, 55], 1);
      quad([proj(-0.12, LAMP[1] - 0.04, LAMP[2]), proj(0.12, LAMP[1] - 0.04, LAMP[2]), proj(0.75, BENCH_Y, LAMP[2]), proj(-0.75, BENCH_Y, LAMP[2])], `rgba(235,170,90,${0.09 * flick})`);
      // water surface over everything below it
      quad([proj(-RX, water, BACK), proj(RX, water, BACK), proj(RX, water, FRONT), proj(-RX, water, FRONT)], "rgba(8,18,20,0.93)");
      for (let i = 0; i < 14; i++) { const z = BACK + 0.3 + i * 0.37, x = Math.sin(t * 0.8 + i * 2.1) * 1.4; const p = proj(x, water, z); if (p[2] > 0.06) { const [sx, sy] = screen(p); g.fillStyle = rgb([150, 110, 60], lit(x, water, z, flick) * 0.7); g.fillRect(sx, sy, Math.max(1, 14 / p[2]), 1); } }
      if (!tuning) drawHeldRifle(g, W, H, cam.bob, t, 0);
      if (tuning) {
        // relay oscilloscope, close-up: phosphor CRT with the buried carrier and Tamara's trace
        const X = 70, Y = 28, SW = 340, SH = 180, m = tuneMatch(s.tune);
        g.fillStyle = "rgba(4,10,8,0.96)"; g.fillRect(X, Y, SW, SH); g.strokeStyle = "#2c3a33"; g.lineWidth = 3; g.strokeRect(X, Y, SW, SH);
        g.strokeStyle = "rgba(90,140,110,0.12)"; g.lineWidth = 1; for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo(X + i * SW / 10, Y); g.lineTo(X + i * SW / 10, Y + SH); g.stroke(); } for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(X, Y + i * SH / 6); g.lineTo(X + SW, Y + i * SH / 6); g.stroke(); }
        const wave = (f: number, a: number, ph0: number, noise: number, col: string, w: number) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let i = 0; i <= SW; i += 2) { const u = i / SW; const y = Y + SH / 2 - Math.sin((u * (2 + f * 8) + ph0 * 2) * Math.PI * 2 + t * 0.6) * a * SH * 0.42 + (Math.random() - 0.5) * noise; if (i) g.lineTo(X + i, y); else g.moveTo(X + i, y); } g.stroke(); };
        wave(TUNE_TARGET.freq, TUNE_TARGET.amp, TUNE_TARGET.phase, 26 * (1 - m) + 4, "rgba(120,200,150,0.35)", 1);
        wave(s.tune.freq, s.tune.amp, s.tune.phase, 6 * (1 - m), inTolerance(s.tune) ? "#ffd27a" : "#e0903c", 2);
        for (let i = 0; i < 260 * (1 - m); i++) { g.fillStyle = `rgba(150,200,170,${Math.random() * 0.35})`; g.fillRect(X + Math.random() * SW, Y + Math.random() * SH, 1, 1); }
        g.fillStyle = "#8fbf9f"; g.font = "8px monospace";
        g.fillText(`FREQ ${(s.tune.freq * 99).toFixed(1)}  AMP ${(s.tune.amp * 99).toFixed(1)}  PHASE ${(s.tune.phase * 360).toFixed(0)}°`, X + 6, Y + SH - 6);
        g.fillText(s.held > 0 ? "CARRIER LOCK " + "█".repeat(Math.ceil(s.held / TUNE_LOCK_SECONDS * 10)) : "NO CARRIER", X + 6, Y + 11);
      }
      g.fillStyle = "rgba(0,0,0,0.25)"; for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    canvas.dataset.sceneReady = "1";
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur);
      window.removeEventListener("mousedown", mdown); window.removeEventListener("mouseup", mup); window.removeEventListener("mousemove", move);
      document.exitPointerLock?.();
    };
  }, []);

  useEffect(() => {
    if (phase !== "channels") return;
    const timers = R_CHANNEL.map((_, i) => window.setTimeout(() => {
      radioCarrier(i === 0 ? 1.6 : 1.2);
      setRShown(i + 1);
    }, 600 + i * 2200));
    timers.push(window.setTimeout(() => setOther(true), 600 + R_CHANNEL.length * 2200));
    return () => timers.forEach(clearTimeout);
  }, [phase]);

  const choose = (c: RelayChannel) => { document.exitPointerLock?.(); setHeld(c); setPhase("held"); radioCarrier(0.6); onChoose?.(c); };
  const transmission = R_CHANNEL[rShown - 1];
  const speakerEnd = transmission?.indexOf(":") ?? -1;

  return <div className="pg-root">
    <canvas ref={canvasRef} width={W} height={H} className="sg-canvas" aria-label="Relay room" />
    <div className="pg-status">T-77 · RELAY ROOM<br />{phase === "walk" ? "RELAY DEAD" : phase === "tune" ? `CARRIER MATCH ${Math.round(match * 100)}%${locking > 0 ? " · LOCKING" : ""}` : "RELAY LIVE"}</div>
    {phase === "walk" && <div className="sg-hint">{near ? "E / click — open the relay oscilloscope" : "W/S move · A/D sidestep · click to look · walk to the bench"}</div>}
    {phase === "tune" && <div className="sg-hint">A/D frequency · W/S amplitude · Q/E phase · match the buried carrier and hold it</div>}
    {phase === "walk" && <div className="pg-panel"><div className="pg-speaker">T-77 / INTERNAL</div><div className="pg-narration pg-line">{RELAY_LINES[line]}</div></div>}
    {(phase === "channels" || phase === "held") && <section className="pg-panel" aria-label="Relay conversation" aria-live="polite">
      {phase === "channels" && !other && <>
        <div className="pg-speaker">{transmission ? transmission.slice(0, speakerEnd) : "R."}{transmission?.startsWith("T-77:") ? "" : " · RX / SIGNAL LOSS"}</div>
        <div className="pg-line">{transmission ? transmission.slice(speakerEnd + 1).trim() : "…"}</div>
      </>}
      {phase === "channels" && other && <>
        <div className="pg-speaker">2nd FREQ · NO CALLSIGN</div>
        <div className="pg-line pg-echo">{OTHER_CHANNEL}</div>
        <div className="pg-options">
        {CHANNEL_CHOICES.map(c => <Button key={c.id} className="pg-btn" onClick={() => choose(c.id)}>{c.label}</Button>)}
        </div>
      </>}
      {held && <><div className="pg-speaker">{held === "r" ? "R. · CHANNEL HELD" : "2nd FREQ · CHANNEL HELD"}</div><div className="pg-narration pg-line">{channelAftermath(held)}</div><div className="pg-speaker">DEV · Ending not built yet.</div></>}
    </section>}
  </div>;
}
