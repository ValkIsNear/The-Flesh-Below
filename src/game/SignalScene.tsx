import { useEffect, useRef, useState } from "react";
import { createTunnelSurfaces } from "./tunnel-surfaces";
import { drawHeldRifle } from "./held-rifle";
import { Button } from "@/components/ui/button";
import { clang, metalGroan, startDrone, unlockAudio, stopMusic, gunshot, dryClick, heavySplash, wetStep, signalBreathing, pressureWhine, radioCarrier } from "./audio";
import { SIGNAL_DOOR_Z, SIGNAL_MONOLOGUE, canOpenSignalDoor, monologueDue, waterLevel, signalMovement, SIGNAL_AMMO, STALKER_SPAWN_Z, STALKER_SPAWN_GAP, pullTrigger, stalkerInView, stalkerStep, stalkerHit, stalkerPressure, STALKER_SANK_LINE } from "./signal-flow";
import { drawSignalStalker } from "./signal-stalker";

const W = 480, H = 270, F = 255;
const HALF = 0.9, FLOOR = -1.25, CEIL = 0.75;
const WALK = 1.6, SPRINT = 2.8;

export default function SignalScene({ onDone }: { onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [line, setLine] = useState<string | null>(null);
  const [atDoor, setAtDoor] = useState(false);
  const [ammo, setAmmo] = useState(SIGNAL_AMMO);
  const doneRef = useRef(false);
  const atDoorRef = useRef(false);

  const finishRef = useRef<() => void>(() => {});
  const exit = () => { if (atDoorRef.current && !doneRef.current) { doneRef.current = true; clang("hydraulic"); finishRef.current(); } };
  const exitRef = useRef(exit); exitRef.current = exit;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const g = canvas.getContext("2d");
    if (!g) return;
    g.imageSmoothingEnabled = false;
    const surfaces = createTunnelSurfaces(true);
    stopMusic();
    startDrone(0.9);
    const breathing = signalBreathing();
    const pressure = pressureWhine();
    const keys = new Set<string>();
    let lastW = 0, sprint = false;
    const cam = { x: 0, z: 0.5, yaw: 0, bob: 0 };
    let aiming = false, aimK = 0;
    let rounds = SIGNAL_AMMO, recoil = 0, flash = false, flicker = 0;
    let stalkerZ = 0, spawned = false, dead = false, sinking = 0, sankTimer = -1, stalkerSteps = 0, closing = 0;
    let stalkerAim = 0, pressureLevel = 0;
    let burstStop: (() => void) | undefined;
    const mdown = (e: MouseEvent) => {
      if (e.target !== canvas && document.pointerLockElement !== canvas) return;
      if (doneRef.current) return;
      unlockAudio();
      if (e.button === 2) { aiming = true; canvas.requestPointerLock?.(); }
      if (e.button === 0 && !doneRef.current) {
        const shot = pullTrigger(rounds, aiming);
        if (shot.result === "dry") { dryClick(); return; }
        if (shot.result !== "shot") return;
        rounds = shot.ammo; setAmmo(rounds); gunshot(); flash = true;
        // Hit the projected suit, not the whole field of view.
        const p = proj(0, FLOOR + waterLevel(cam.z) * (CEIL - FLOOR), stalkerZ - cam.z);
        if (spawned && !dead && stalkerHit(p[0], p[2], p[1])) {
          dead = true; sankTimer = 3.5; heavySplash();
        }
        recoil = 0.075;
      }
    };
    const mup = (e: MouseEvent) => { if (e.button === 2) aiming = false; };
    const ctx = (e: Event) => e.preventDefault();
    const clearInput = () => { keys.clear(); sprint = false; aiming = false; };
    let played = 0, lineTimer = 0, groanTimer = 3, stepAcc = 0, raf = 0, last = performance.now();
    finishRef.current = () => {
      closing = 0.001; clearInput(); document.exitPointerLock?.();
      atDoorRef.current = false; setAtDoor(false);
      if (spawned && !dead) stalkerZ = 0.8;
      cam.yaw = Math.PI;
    };
    const down = (e: KeyboardEvent) => {
      if (doneRef.current) return;
      unlockAudio();
      if (e.code.startsWith("Arrow")) e.preventDefault();
      if (e.code === "KeyW" && !e.repeat) { const now = performance.now(); sprint = now - lastW < 280; lastW = now; }
      if (e.code === "KeyE") exitRef.current();
      keys.add(e.code);
    };
    const up = (e: KeyboardEvent) => { keys.delete(e.code); if (e.code === "KeyW") sprint = false; };
    const move = (e: MouseEvent) => { if (!doneRef.current && document.pointerLockElement === canvas) cam.yaw += e.movementX * 0.0022; };
    const click = () => { unlockAudio(); canvas.requestPointerLock?.(); };
    window.addEventListener("blur", clearInput);
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    window.addEventListener("mousemove", move); canvas.addEventListener("click", click);
    window.addEventListener("mousedown", mdown); window.addEventListener("mouseup", mup); window.addEventListener("contextmenu", ctx);

    type Point = readonly [number, number, number];
    const proj = (x: number, y: number, dz: number): Point => {
      const yaw = cam.yaw;
      const dx = x - cam.x;
      return [dx * Math.cos(yaw) - dz * Math.sin(yaw), y - Math.sin(cam.bob) * 0.03 - recoil, dx * Math.sin(yaw) + dz * Math.cos(yaw)];
    };
    const screen = (p: Point) => [W / 2 + p[0] / p[2] * F, H / 2 - p[1] / p[2] * F] as const;
    type Vertex = { p: Point; u: number; v: number };
    const clip = (vertices: Vertex[]) => {
      const result: Vertex[] = [];
      for (let i = 0; i < vertices.length; i++) {
        const a = vertices[i], b = vertices[(i + 1) % vertices.length];
        if (a.p[2] >= 0.06) result.push(a);
        if ((a.p[2] >= 0.06) !== (b.p[2] >= 0.06)) {
          const k = (0.06 - a.p[2]) / (b.p[2] - a.p[2]);
          result.push({ p: [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k, 0.06], u: a.u + (b.u - a.u) * k, v: a.v + (b.v - a.v) * k });
        }
      }
      return result;
    };
    const quad = (pts: Point[], fill: string) => {
      const polygon = clip(pts.map(p => ({ p, u: 0, v: 0 })));
      if (polygon.length < 3) return;
      g.beginPath(); polygon.forEach((v, i) => { const p = screen(v.p); if (i === 0) g.moveTo(...p); else g.lineTo(...p); });
      g.closePath(); g.fillStyle = fill; g.fill();
    };
    const shade = (base: [number, number, number], dz: number, flick = 1) => {
      const k = Math.max(0, 1 - dz / 18) * flick;
      return `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`;
    };

    const textured = (pts: Point[], tex: HTMLCanvasElement, distance: number, light = 1) => {
      const uv = [[0, 0], [64, 0], [64, 64], [0, 64]];
      for (const indices of [[0, 1, 2], [0, 2, 3]]) {
        const polygon = clip(indices.map(i => ({ p: pts[i], u: uv[i][0], v: uv[i][1] })));
        for (let j = 1; j + 1 < polygon.length; j++) {
          const vertices = [polygon[0], polygon[j], polygon[j + 1]];
          const [a, b, c] = vertices.map(v => screen(v.p));
          const [u, v, w] = vertices;
          const du1 = v.u - u.u, dv1 = v.v - u.v, du2 = w.u - u.u, dv2 = w.v - u.v;
          const det = du1 * dv2 - du2 * dv1;
          if (Math.abs(det) < 1e-8) continue;
          const m11 = ((b[0] - a[0]) * dv2 - (c[0] - a[0]) * dv1) / det;
          const m12 = ((b[1] - a[1]) * dv2 - (c[1] - a[1]) * dv1) / det;
          const m21 = ((c[0] - a[0]) * du1 - (b[0] - a[0]) * du2) / det;
          const m22 = ((c[1] - a[1]) * du1 - (b[1] - a[1]) * du2) / det;
          g.save(); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); g.clip();
          g.transform(m11, m12, m21, m22, a[0] - m11 * u.u - m21 * u.v, a[1] - m12 * u.u - m22 * u.v);
          g.drawImage(tex, 0, 0); g.restore();
        }
      }
      quad(pts, `rgba(0,0,0,${1 - Math.max(0, 1 - distance / 18) * light})`);
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const t = now / 1000;
      if (closing > 0) { closing += dt; if (closing >= 2.2) { onDone(); return; } }
      recoil *= Math.exp(-dt * 16);
      const fwd = (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) - (keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0);
      const side = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
      if (keys.has("ArrowLeft")) cam.yaw -= dt;
      if (keys.has("ArrowRight")) cam.yaw += dt;
      const speed = (sprint && fwd > 0 && !aiming ? SPRINT : WALK) * (aiming ? 0.5 : 0.8); // water drags at the shins
      const movement = signalMovement(cam.yaw, fwd, side * 0.7, speed, dt);
      cam.z = Math.max(0.5, Math.min(SIGNAL_DOOR_Z, cam.z + movement.z));
      cam.x = Math.max(-HALF + 0.25, Math.min(HALF - 0.25, cam.x + movement.x));
      if (fwd || side) { cam.bob += dt * (sprint ? 11 : 7); stepAcc += Math.hypot(movement.x, movement.z); if (stepAcc > 0.9) { stepAcc = 0; clang("step"); wetStep(0.45); } }

      if (!spawned && cam.z >= STALKER_SPAWN_Z) { spawned = true; stalkerZ = cam.z - STALKER_SPAWN_GAP; }
      const seen = spawned && stalkerInView(cam.x, cam.z, cam.yaw, 0, stalkerZ);
      const targeted = seen && aiming && Math.abs(Math.sin(cam.yaw) * (stalkerZ - cam.z) + cam.x * Math.cos(cam.yaw)) < 0.34;
      if (spawned && !dead && !closing) {
        const step = stalkerStep(cam.z, stalkerZ, seen, dt);
        if (!seen) {
          stalkerSteps += Math.abs(step.z - stalkerZ);
          if (stalkerSteps > 0.7) { wetStep(0.65); stalkerSteps = 0; }
        }
        stalkerZ = step.z;
        if (step.vanished) { flicker = 0.45; burstStop?.(); burstStop = radioCarrier(0.5); }
      }
      breathing.update(spawned && !dead && !closing, targeted);
      stalkerAim += ((targeted ? 1 : 0) - stalkerAim) * Math.min(1, dt * 5);
      pressureLevel = stalkerPressure(cam.z, stalkerZ, spawned && !dead && !closing, targeted);
      pressure.update(pressureLevel);
      if (dead) sinking = Math.min(1.2, sinking + dt * 0.55);
      if (sankTimer > 0 && (sankTimer -= dt) <= 0) { setLine(STALKER_SANK_LINE); lineTimer = 6; }
      canvas.dataset.stalker = dead ? "sunk" : spawned ? seen ? "visible" : "unseen" : "waiting";
      canvas.dataset.position = cam.z.toFixed(2);
      canvas.dataset.stalkerPosition = spawned ? stalkerZ.toFixed(2) : "";
      canvas.dataset.pressure = pressureLevel.toFixed(2);
      canvas.dataset.aimReaction = stalkerAim.toFixed(2);

      const due = monologueDue(cam.z, played);
      if (due !== null) { setLine(SIGNAL_MONOLOGUE[due].text); played++; lineTimer = 5; }
      if (lineTimer > 0 && (lineTimer -= dt) <= 0) setLine(null);
      if ((groanTimer -= dt) <= 0) { metalGroan(); groanTimer = 6 + Math.random() * 7; }
      const near = !closing && canOpenSignalDoor(cam.z);
      if (near !== atDoorRef.current) { atDoorRef.current = near; setAtDoor(near); }

      // draw
      g.fillStyle = "#020303"; g.fillRect(0, 0, W, H);
      const water = FLOOR + waterLevel(cam.z) * (CEIL - FLOOR);
      const doorZ = SIGNAL_DOOR_Z + 1.2;
      const seg = (z: number, a: number, b: number) => {
        const za = a;
        const distance = Math.abs(z + 0.5 - cam.z);
        const flick = (Math.sin(t * 13 + z * 7.3) > -0.85 ? 1 : 0.25) * (0.75 + 0.25 * Math.sin(t * 3 + z));
        const rib = z % 4 === 0;
        // ceiling & walls
        textured([proj(-HALF, CEIL, za), proj(HALF, CEIL, za), proj(HALF, CEIL, b), proj(-HALF, CEIL, b)], surfaces.ceiling, distance, 0.85);
        textured([proj(-HALF, CEIL, za), proj(-HALF, water, za), proj(-HALF, water, b), proj(-HALF, CEIL, b)], surfaces.wall, distance, rib ? 0.85 : 1);
        textured([proj(HALF, CEIL, za), proj(HALF, water, za), proj(HALF, water, b), proj(HALF, CEIL, b)], surfaces.wall, distance, rib ? 0.8 : 0.95);
        // amber emergency strips
        if (z % 2 === 0) {
          const amber = shade([230, 150, 40], distance * 0.7, flick);
          quad([proj(-HALF, -0.32, za), proj(-HALF, -0.38, za), proj(-HALF, -0.38, b - 0.3), proj(-HALF, -0.32, b - 0.3)], amber);
          quad([proj(HALF, -0.32, za), proj(HALF, -0.38, za), proj(HALF, -0.38, b - 0.3), proj(HALF, -0.32, b - 0.3)], amber);
        }
        // dark water
        quad([proj(-HALF, water, za), proj(HALF, water, za), proj(HALF, water, b), proj(-HALF, water, b)], shade([10, 22, 26], distance * 0.8));
        const ripple = Math.sin(t * 2 + z * 1.7) * 0.5;
        const r1 = proj(-HALF * 0.8 + ripple * 0.4, water, za + 0.5), r2 = proj(HALF * 0.6 + ripple * 0.3, water, za + 0.5);
        if (r1[2] > 0.06 && r2[2] > 0.06) {
          const [r1x, r1y] = screen(r1), [r2x] = screen(r2);
          g.fillStyle = shade([80, 70, 40], distance, flick * 0.6); g.fillRect(Math.min(r1x, r2x), r1y, Math.abs(r2x - r1x) * 0.3, 1);
        }
      };
      // Both end walls and every segment share the same unrestricted camera transform.
      for (const z of [-0.3, doorZ]) {
        const d = z - cam.z;
        textured([proj(-HALF, CEIL, d), proj(HALF, CEIL, d), proj(HALF, water, d), proj(-HALF, water, d)], surfaces.wall, Math.abs(d), 0.75);
      }
      const segments = Array.from({ length: Math.ceil(doorZ) }, (_, z) => z)
        .sort((a, b) => Math.abs(b + 0.5 - cam.z) - Math.abs(a + 0.5 - cam.z));
      for (const z of segments) seg(z, z - cam.z, z - cam.z + 1);
      const dd = doorZ - cam.z;
      if (spawned && sinking < 1.2) {
        const p = proj(0, water, stalkerZ - cam.z);
        if (p[2] > 0.06) {
          const [sx, sy] = screen(p), size = F / p[2];
          g.save();
          // Clip the sinking figure at the waterline.
          g.beginPath(); g.rect(0, 0, W, Math.max(0, sy)); g.clip();
          drawSignalStalker(g, sx, sy, size, Math.max(0.4, 1 - p[2] / 22), sinking, t, stalkerAim);
          g.restore();
          if (dead) {
            g.strokeStyle = shade([62, 75, 70], p[2]);
            g.beginPath(); g.ellipse(sx, sy, size * (0.4 + sinking), size * 0.09, 0, 0, Math.PI * 2); g.stroke();
          }
        }
      }
      const pulse = 0.6 + 0.4 * Math.sin(t * 4);
      // Door outline stays in world space when looking sideways or behind.
      for (const x of [-0.5, 0.5]) quad([proj(x - 0.008, 0.45, dd - 0.01), proj(x + 0.008, 0.45, dd - 0.01), proj(x + 0.008, water, dd - 0.01), proj(x - 0.008, water, dd - 0.01)], shade([240, 160, 50], Math.abs(dd) * 0.5, pulse));
      quad([proj(-0.5, 0.45, dd - 0.01), proj(0.5, 0.45, dd - 0.01), proj(0.5, 0.43, dd - 0.01), proj(-0.5, 0.43, dd - 0.01)], shade([240, 160, 50], Math.abs(dd) * 0.5, pulse));
      quad([proj(-0.015, 0.12, dd - 0.02), proj(0.015, 0.12, dd - 0.02), proj(0.015, 0.09, dd - 0.02), proj(-0.015, 0.09, dd - 0.02)], shade([255, 60, 30], Math.abs(dd) * 0.4, pulse));
      aimK += ((aiming ? 1 : 0) - aimK) * Math.min(1, dt * 12);
      drawHeldRifle(g, W, H, cam.bob, t, aimK);
      if (flash) {
        g.fillStyle = "#ed8634"; g.beginPath();
        g.moveTo(W / 2 - 4, H / 2 + 12); g.lineTo(W / 2 - 13, H / 2 - 4);
        g.lineTo(W / 2, H / 2 + 1); g.lineTo(W / 2 + 7, H / 2 - 8);
        g.lineTo(W / 2 + 5, H / 2 + 13); g.fill(); flash = false;
      }
      if (flicker > 0) { flicker -= dt; g.fillStyle = Math.sin(t * 83) > 0 ? "rgba(170,185,172,0.12)" : "rgba(0,0,0,0.45)"; g.fillRect(0, 0, W, H); }
      if (stalkerAim > 0.02) {
        const edge = Math.round(stalkerAim * pressureLevel * 15);
        g.fillStyle = `rgba(0,0,0,${stalkerAim * 0.28})`;
        g.fillRect(0, 0, edge, H); g.fillRect(W - edge, 0, edge, H);
        g.fillRect(0, 0, W, edge * 0.55); g.fillRect(0, H - edge * 0.55, W, edge * 0.55);
      }
      if (closing > 0) {
        const edge = Math.min(0.5, closing / 4.4) * W;
        g.fillStyle = "#080b0b"; g.fillRect(0, 0, edge, H); g.fillRect(W - edge, 0, edge, H);
      }
      g.fillStyle = "rgba(0,0,0,0.25)"; for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    canvas.dataset.sceneReady = "1";
    return () => {
      cancelAnimationFrame(raf);
      breathing.stop(); pressure.stop(); burstStop?.();
      window.removeEventListener("blur", clearInput);
      window.removeEventListener("keydown", down); window.removeEventListener("keyup", up);
      window.removeEventListener("mousemove", move); canvas.removeEventListener("click", click);
      window.removeEventListener("mousedown", mdown); window.removeEventListener("mouseup", mup); window.removeEventListener("contextmenu", ctx);
      document.exitPointerLock?.();
    };
  }, []);

  return <div className="pg-root">
    <canvas ref={canvasRef} width={W} height={H} className="sg-canvas" aria-label="Submerged corridor" />
    <div className="pg-status">T-77 · SECTOR UNLISTED<br />RELAY 01 / SIGNAL DEGRADING<br /><span aria-label="Ammunition">{ammo} / 6</span></div>
    <div className="sg-hint">W/S move · double-W sprint · A/D sidestep · click to look · hold right click — aim</div>
    {line && <div className="pg-panel"><div className="pg-speaker">T-77 / INTERNAL</div><div className="pg-narration pg-line">{line}</div></div>}
    {atDoor && <Button className="pg-btn pg-start" onClick={exit}>E · Open bulkhead</Button>}
  </div>;
}
