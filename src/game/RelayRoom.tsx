import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { metalGroan, radioCarrier, softChime } from "./audio";
import { CHANNEL_CHOICES, OTHER_CHANNEL, RELAY_LINES, R_CHANNEL, WATER_START, channelAftermath, relayStep, type RelayChannel } from "./relay-flow";

type Phase = "solder" | "channels" | "held";

// Relay room: hold the iron (mouse / Space) on the joint under the lamp while the water climbs.
// The scene stays open after the channel choice; the ending is added later.
export default function RelayRoom({ onChoose }: { onChoose?: (c: RelayChannel) => void }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const holding = useRef(false);
  const state = useRef({ progress: 0, water: WATER_START });
  const [phase, setPhase] = useState<Phase>("solder");
  const [progress, setProgress] = useState(0);
  const [line, setLine] = useState(0);
  const [rShown, setRShown] = useState(0);
  const [other, setOther] = useState(false);
  const [held, setHeld] = useState<RelayChannel | null>(null);

  useEffect(() => { const t = [4000, 9000].map((ms, i) => window.setTimeout(() => setLine(i + 1), ms)); return () => t.forEach(clearTimeout); }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === "Space") { e.preventDefault(); holding.current = true; } };
    const up = (e: KeyboardEvent) => { if (e.code === "Space") holding.current = false; };
    const mup = () => { holding.current = false; };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("mouseup", mup);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("mouseup", mup); };
  }, []);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now(); let groanAt = 6;
    const W = 320, H = 200;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; const t = now / 1000;
      const s = state.current;
      if (phase === "solder") {
        const n = relayStep(s.progress, s.water, holding.current, dt);
        s.progress = n.progress; s.water = n.water; setProgress(n.progress);
        if (n.connected) { setPhase("channels"); softChime(); }
      } else s.water = relayStep(1, s.water, false, dt).water;
      if (t > groanAt) { metalGroan(); groanAt = t + 9 + Math.random() * 6; }
      // room: grey panels, same corridor palette
      ctx.fillStyle = "#0b0b0c"; ctx.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 40) { ctx.fillStyle = x % 80 ? "#161617" : "#1a1a1b"; ctx.fillRect(x, 0, 39, H); ctx.fillStyle = "#2a2a2b"; ctx.fillRect(x + 3, 6, 1, 1); ctx.fillRect(x + 35, 6, 1, 1); }
      // lamp cone
      const flick = 0.85 + Math.sin(t * 23) * 0.05 + (Math.random() < 0.02 ? -0.4 : 0);
      const g = ctx.createRadialGradient(160, 30, 4, 160, 120, 130);
      g.addColorStop(0, `rgba(230,170,90,${0.55 * flick})`); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(150, 22); ctx.lineTo(170, 22); ctx.lineTo(250, 150); ctx.lineTo(70, 150); ctx.fill();
      ctx.fillStyle = "#3a3330"; ctx.fillRect(148, 14, 24, 8);
      // bench + relay box
      ctx.fillStyle = "#2b2622"; ctx.fillRect(60, 130, 200, 8);
      ctx.fillStyle = "#24282a"; ctx.fillRect(110, 96, 100, 34); ctx.fillStyle = "#101214"; ctx.fillRect(116, 102, 88, 22);
      ctx.fillStyle = phase === "solder" ? "#5a1a1a" : "#c08a3a"; ctx.fillRect(196, 104, 4, 4);
      if (phase !== "solder") { ctx.fillStyle = other ? "#a85a60" : "#3a2a2a"; ctx.fillRect(196, 112, 4, 4); }
      // wire ends
      const gap = (1 - s.progress) * 18;
      ctx.strokeStyle = "#b06a3a"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(70, 126); ctx.quadraticCurveTo(110, 112, 158 - gap, 116); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(162 + gap, 116); ctx.lineTo(210, 116); ctx.stroke();
      if (holding.current && phase === "solder") { ctx.fillStyle = Math.random() < 0.5 ? "#ffd27a" : "#fff2c0"; ctx.fillRect(158 + Math.random() * 4 - 2, 113 + Math.random() * 4 - 2, 3, 3); ctx.fillStyle = "rgba(200,200,200,0.15)"; ctx.fillRect(156, 90 - (t * 20) % 20, 6, 10); }
      // water
      const wy = H - s.water * H;
      ctx.fillStyle = "rgba(8,14,16,0.88)"; ctx.fillRect(0, wy, W, H - wy);
      ctx.fillStyle = "rgba(200,150,80,0.18)"; for (let x = 0; x < W; x += 6) ctx.fillRect(x, wy + Math.sin(x * 0.2 + t * 2) * 1.2, 4, 1);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [phase, other]);

  useEffect(() => {
    if (phase !== "channels") return;
    const t: number[] = [];
    t.push(window.setTimeout(() => { radioCarrier(1.6); setRShown(1); }, 600));
    t.push(window.setTimeout(() => { radioCarrier(1.2); setRShown(2); }, 3200));
    t.push(window.setTimeout(() => { setOther(true); }, 5600));
    return () => t.forEach(clearTimeout);
  }, [phase]);

  const choose = (c: RelayChannel) => { setHeld(c); setPhase("held"); radioCarrier(0.6); onChoose?.(c); };

  return <div className="sy-screen sy-dive" aria-label="Relay room">
    <canvas ref={canvas} width={320} height={200} onMouseDown={() => { holding.current = true; }}
      style={{ width: "min(100vw, 160vh)", aspectRatio: "16/10", imageRendering: "pixelated", cursor: "crosshair" }} />
    <div className="sy-hud" style={{ top: 0, bottom: "auto" }}>
      <div className="sy-hud-row"><span>T-77 · RELAY ROOM</span><span>{phase === "solder" ? `JOINT ${Math.round(progress * 100)}%` : "RELAY LIVE"}</span></div>
    </div>
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 70, textAlign: "center", fontFamily: "Georgia, serif", fontStyle: "italic", color: "#a8988a", textShadow: "0 0 6px #000", padding: "0 16px" }}>
      {phase === "solder" && <><div>{RELAY_LINES[line]}</div><div className="sy-hud-hint" style={{ fontStyle: "normal" }}>Hold mouse or Space — solder · release and the joint cools</div></>}
      {phase !== "solder" && <div style={{ display: "grid", gap: 8, justifyItems: "center" }}>
        {R_CHANNEL.slice(0, rShown).map(l => <div key={l} style={{ fontFamily: "ui-monospace, monospace", fontStyle: "normal", color: "#6aa898" }}>{l}</div>)}
        {other && <div style={{ fontFamily: "ui-monospace, monospace", fontStyle: "normal", color: "#c46a78" }}>[ 2nd FREQ ] {OTHER_CHANNEL}</div>}
        {phase === "channels" && other && <div style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap", justifyContent: "center" }}>
          {CHANNEL_CHOICES.map(c => <Button key={c.id} className="pg-btn" onClick={() => choose(c.id)}>{c.label}</Button>)}
        </div>}
        {held && <><div>{channelAftermath(held)}</div><div className="sy-hud-hint" style={{ fontStyle: "normal" }}>DEV · Ending not built yet.</div></>}
      </div>}
    </div>
  </div>;
}
