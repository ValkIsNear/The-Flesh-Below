/** Pixel suit artwork in the corridor's own software-3D projection. No identity markings. */
export function drawSignalStalker(g: CanvasRenderingContext2D, x: number, floorY: number, scale: number, light: number, sinking: number) {
  g.save();
  g.translate(Math.round(x), Math.round(floorY + sinking * scale * 1.8));
  g.scale(scale / 100, scale / 100);
  const color = (r: number, b: number, c: number) => `rgb(${Math.round(r * light)},${Math.round(b * light)},${Math.round(c * light)})`;
  const poly = (pts: number[][], fill: string) => {
    const first = pts[0]; if (!first) return;
    g.beginPath(); g.moveTo(first[0], first[1]);
    for (const p of pts.slice(1)) { const a = p[0], b = p[1]; if (a !== undefined && b !== undefined) g.lineTo(a, b); }
    g.closePath(); g.fillStyle = fill; g.fill();
  };
  // Long rigid legs, collapsed pressure suit, dangling arms.
  poly([[-15, -89], [-2, -87], [-4, -4], [-21, 0], [-19, -43]], color(10, 14, 14));
  poly([[3, -88], [16, -89], [21, -4], [7, 0], [4, -40]], color(12, 16, 16));
  poly([[-21, -157], [17, -160], [23, -126], [14, -82], [-13, -84], [-24, -123]], color(17, 22, 21));
  poly([[-23, -151], [-33, -141], [-36, -93], [-32, -67], [-24, -69], [-26, -119]], color(11, 16, 15));
  poly([[19, -153], [31, -141], [34, -100], [29, -64], [22, -67], [24, -119]], color(13, 18, 17));
  poly([[-20, -157], [-15, -151], [-13, -96], [-18, -103]], color(29, 34, 32));
  poly([[12, -151], [16, -151], [15, -103], [10, -92]], color(25, 30, 28));
  // A tilted helmet, no face behind the broken glass.
  poly([[-16, -175], [-12, -188], [9, -190], [19, -176], [17, -157], [-12, -154], [-19, -164]], color(26, 32, 31));
  poly([[-13, -177], [-8, -184], [10, -184], [14, -175], [12, -164], [-12, -163]], color(3, 7, 8));
  g.strokeStyle = color(78, 86, 80); g.lineWidth = 1;
  g.beginPath(); g.moveTo(4, -183); g.lineTo(-2, -175); g.lineTo(3, -171); g.lineTo(-8, -164);
  g.moveTo(-2, -175); g.lineTo(-10, -178); g.moveTo(3, -171); g.lineTo(11, -173); g.stroke();
  // Small fibrous growths erupt from the shoulder seams, not human faces.
  poly([[-28, -151], [-27, -162], [-22, -158], [-18, -163], [-13, -153], [-18, -146]], color(68, 39, 37));
  poly([[16, -155], [21, -163], [25, -157], [29, -159], [31, -148], [23, -145]], color(58, 34, 32));
  g.strokeStyle = color(96, 56, 48); g.beginPath(); g.moveTo(-25, -157); g.lineTo(-22, -149); g.moveTo(22, -158); g.lineTo(25, -149); g.stroke();
  g.restore();
}