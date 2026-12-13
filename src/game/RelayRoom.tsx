import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { createTunnelSurfaces } from "./tunnel-surfaces";
import { drawHeldRifle } from "./held-rifle";
import { clang, metalGroan, radioCarrier, softChime, unlockAudio, wetStep } from "./audio";
import { signalMovement } from "./signal-flow";
import { CHANNEL_CHOICES, OTHER_CHANNEL, RELAY_LINES, R_CHANNEL, WATER_START, channelAftermath, relayStep, type RelayChannel } from "./relay-flow";

type Phase = "solder" | "channels" | "held";
const W = 480, H = 270, F = 255;
const RX = 2, FLOOR = -1.25, CEIL = 0.95, BACK = 0, FRONT = 5.5;
const BENCH_Z = 4.2, BENCH_Y = -0.45, LAMP: [number, number, number] = [0, 0.8, 4.3];

// First-person Relay room in the same software projection and grey materials as the Signal corridor.
// Walk to the bench and hold the iron (left mouse / Space) on the joint under the lamp while the water climbs.
export default function RelayRoom({ onChoose }: { onChoose?: (c: RelayChannel) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>("solder");
  const otherRef = useRef(false);
  const [phase, setPhase] = useState<Phase>("solder");
  const [progress, setProgress] = useState(0);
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
    const s = { progress: 0, water: WATER_START };
    let holding = false, nearRef = false, raf = 0, last = performance.now(), groan = 4, stepAcc = 0, shownProgress = -1;
    const down = (e: KeyboardEvent) => { unlockAudio(); if (e.code === "Space") { e.preventDefault(); holding = true; } keys.add(e.code); };
    const up = (e: KeyboardEvent) => { keys.delete(e.code); if (e.code === "Space") holding = false; };
    const mdown = (e: MouseEvent) => { if (e.target !== canvas && document.pointerLockElement !== canvas) return; unlockAudio(); canvas.requestPointerLock?.(); if (e.button === 0) holding = true; };
    const mup = () => { holding = false; };
    const move = (e: MouseEvent) => { if (document.pointerLockElement === canvas) cam.yaw += e.movementX * 0.0022; };
    const blur = () => { keys.clear(); holding = false; };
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
      const fwd = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
      const side = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
      if (keys.has("ArrowLeft")) cam.yaw -= dt; if (keys.has("ArrowRight")) cam.yaw += dt;
      const m = signalMovement(cam.yaw, fwd, side * 0.7, 1.2 * (1 - s.water * 0.5), dt);
      cam.x = Math.max(-RX + 0.3, Math.min(RX - 0.3, cam.x + m.x)); cam.z = Math.max(BACK + 0.4, Math.min(BENCH_Z - 0.75, cam.z + m.z));
      if (fwd || side) { cam.bob += dt * 6; stepAcc += Math.hypot(m.x, m.z); if (stepAcc > 0.9) { stepAcc = 0; clang("step"); wetStep(0.4); } }
      const isNear = Math.hypot(cam.x, BENCH_Z - cam.z) < 1.3 && Math.cos(cam.yaw) > 0.7;
      if (isNear !== nearRef) { nearRef = isNear; setNear(isNear); }
      if (ph === "solder") {
        const n = relayStep(s.progress, s.water, holding && isNear, dt); s.progress = n.progress; s.water = n.water;
        const pr = Math.round(n.progress * 100); if (pr !== shownProgress) { shownProgress = pr; setProgress(n.progress); }
        if (n.connected) { phaseRef.current = "channels"; setPhase("channels"); softChime(); }
      } else s.water = relayStep(1, s.water, false, dt).water;
      if ((groan -= dt) <= 0) { metalGroan(); groan = 8 + Math.random() * 6; }
      canvas.dataset.joint = s.progress.toFixed(2);

      const flick = (Math.sin(t * 17) > -0.9 ? 1 : 0.35) * (0.9 + Math.sin(t * 23) * 0.05);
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
      led(0.3, 0.28, ph === "solder" ? [140, 30, 25] : [230, 160, 60]);
      if (ph !== "solder") led(0.3, 0.18, otherRef.current ? [210, 90, 110] : [50, 30, 30]);
      // bench
      box(-1.1, 1.1, BENCH_Y - 0.06, BENCH_Y, BENCH_Z - 0.45, BENCH_Z + 0.45, [58, 50, 44], flick);
      for (const x of [-1, 1]) box(x - 0.05, x + 0.05, water, BENCH_Y - 0.06, BENCH_Z - 0.05, BENCH_Z + 0.05, [36, 34, 32], flick);
      // wire: two ends meeting under the lamp, gap closes with the joint
      const gap = (1 - s.progress) * 0.25, wy = BENCH_Y + 0.02;
      g.lineWidth = 2; g.strokeStyle = rgb([190, 110, 60], lit(0, wy, BENCH_Z, flick));
      const line3 = (pts: [number, number, number][]) => { const ps = pts.map(p => proj(...p)); if (ps.some(p => p[2] < 0.06)) return; g.beginPath(); ps.forEach((p, i) => { const q = screen(p); if (i) g.lineTo(...q); else g.moveTo(...q); }); g.stroke(); };
      line3([[-0.95, wy, BENCH_Z + 0.2], [-0.6, wy + 0.04, BENCH_Z], [-0.02 - gap, wy, BENCH_Z - 0.1]]);
      line3([[0.02 + gap, wy, BENCH_Z - 0.1], [0.4, wy, BENCH_Z + 0.1], [0.3, -0.3, FRONT - 0.36]]);
      if (holding && nearRef && ph === "solder") {
        const p = proj(0, wy, BENCH_Z - 0.1); if (p[2] > 0.06) { const [x, y] = screen(p); g.fillStyle = Math.random() < 0.5 ? "#ffd27a" : "#fff2c0"; g.fillRect(x - 2 + Math.random() * 4, y - 2 + Math.random() * 4, 3, 3); g.fillStyle = "rgba(190,190,180,0.12)"; g.fillRect(x - 3, y - 10 - (t * 30) % 16, 6, 8); }
      }
      // hanging lamp + light cone
      line3([[0, CEIL, LAMP[2]], [0, LAMP[1] + 0.08, LAMP[2]]]);
      box(-0.15, 0.15, LAMP[1] - 0.04, LAMP[1] + 0.08, LAMP[2] - 0.12, LAMP[2] + 0.12, [80, 70, 55], 1);
      quad([proj(-0.12, LAMP[1] - 0.04, LAMP[2]), proj(0.12, LAMP[1] - 0.04, LAMP[2]), proj(0.75, BENCH_Y, LAMP[2]), proj(-0.75, BENCH_Y, LAMP[2])], `rgba(235,170,90,${0.09 * flick})`);
      // water surface over everything below it
      quad([proj(-RX, water, BACK), proj(RX, water, BACK), proj(RX, water, FRONT), proj(-RX, water, FRONT)], "rgba(8,18,20,0.93)");
      for (let i = 0; i < 14; i++) { const z = BACK + 0.3 + i * 0.37, x = Math.sin(t * 0.8 + i * 2.1) * 1.4; const p = proj(x, water, z); if (p[2] > 0.06) { const [sx, sy] = screen(p); g.fillStyle = rgb([150, 110, 60], lit(x, water, z, flick) * 0.7); g.fillRect(sx, sy, Math.max(1, 14 / p[2]), 1); } }
      drawHeldRifle(g, W, H, cam.bob, t, 0);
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
    const t = [window.setTimeout(() => { radioCarrier(1.6); setRShown(1); }, 600), window.setTimeout(() => { radioCarrier(1.2); setRShown(2); }, 3200), window.setTimeout(() => setOther(true), 5600)];
    return () => t.forEach(clearTimeout);
  }, [phase]);

  const choose = (c: RelayChannel) => { document.exitPointerLock?.(); setHeld(c); setPhase("held"); radioCarrier(0.6); onChoose?.(c); };

  return <div className="pg-root">
    <canvas ref={canvasRef} width={W} height={H} className="sg-canvas" aria-label="Relay room" />
    <div className="pg-status">T-77 · RELAY ROOM<br />{phase === "solder" ? `JOINT ${Math.round(progress * 100)}%` : "RELAY LIVE"}</div>
    {phase === "solder" && <div className="sg-hint">{near ? "hold left click / Space — solder · release and the joint cools" : "W/S move · A/D sidestep · click to look · walk to the bench"}</div>}
    {phase === "solder" && <div className="pg-panel"><div className="pg-speaker">T-77 / INTERNAL</div><div className="pg-narration pg-line">{RELAY_LINES[line]}</div></div>}
    {phase !== "solder" && <div className="pg-panel">
      {R_CHANNEL.slice(0, rShown).map(l => <div key={l} className="pg-line">{l}</div>)}
      {other && <div className="pg-line" style={{ color: "#c46a78" }}>[ 2nd FREQ ] {OTHER_CHANNEL}</div>}
      {phase === "channels" && other && <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
        {CHANNEL_CHOICES.map(c => <Button key={c.id} className="pg-btn" onClick={() => choose(c.id)}>{c.label}</Button>)}
      </div>}
      {held && <><div className="pg-narration pg-line">{channelAftermath(held)}</div><div className="pg-speaker">DEV · Ending not built yet.</div></>}
    </div>}
  </div>;
}
