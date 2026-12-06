/** Pixel suit artwork in the corridor's own software-3D projection. No identity markings. */
export function drawSignalStalker(g: CanvasRenderingContext2D, x: number, floorY: number, scale: number, light: number, sinking: number, time = 0, aimed = 0) {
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

  // No readable arms or legs: the suit is only a denser patch inside a ragged dark mass.
  const tremor = aimed * Math.sin(time * 19) * 1.2;
  const breathe = Math.sin(time * 1.7) * 2;
  g.save();
  g.translate(tremor, 0);
  g.scale(1 - aimed * 0.12, 1);
  poly([[-42, 7], [-38, -35], [-31, -62], [-37, -91], [-27, -122], [-31, -151], [-15, -177], [9, -181], [29, -157], [25, -130], [36, -103], [28, -77], [39, -45], [32, -12], [43, 8]], color(1, 3, 4));
  poly([[-31 - breathe, 4], [-23, -37], [-29, -70], [-18, -96], [-22, -133], [-8, -162], [13, -157], [24 + breathe, -125], [18, -93], [28, -65], [17, -31], [25, 3]], color(3, 6, 7));
  poly([[-48, -18], [-29, -31], [-22, -18], [-7, -26], [9, -14], [26, -29], [47, -13], [34, 9], [-37, 12]], color(0, 2, 3));
  g.restore();

  // A collapsed torso, its lower half swallowed by the same darkness as the water.
  poly([[-19, -153], [14, -158], [21, -126], [13, -91], [7, -71], [-9, -78], [-20, -119]], color(10, 15, 15));
  poly([[-17, -149], [-12, -142], [-10, -102], [-15, -109]], color(21, 27, 25));
  poly([[10, -148], [14, -146], [12, -111], [7, -99]], color(18, 24, 22));

  // Aiming produces only a tiny, wrong head movement; the body remains completely frozen.
  g.save();
  g.translate(0, -155);
  g.rotate(aimed * (0.055 + Math.sin(time * 1.3) * 0.018));
  g.translate(0, 155);
  poly([[-16, -175], [-12, -188], [9, -190], [19, -176], [17, -157], [-12, -154], [-19, -164]], color(23, 29, 28));
  poly([[-13, -177], [-8, -184], [10, -184], [14, -175], [12, -164], [-12, -163]], color(2, 5, 7));
  g.strokeStyle = color(70, 78, 73); g.lineWidth = 1;
  g.beginPath(); g.moveTo(4, -183); g.lineTo(-2, -175); g.lineTo(3, -171); g.lineTo(-8, -164);
  g.moveTo(-2, -175); g.lineTo(-10, -178); g.moveTo(3, -171); g.lineTo(11, -173); g.stroke();
  g.restore();

  // Small fibrous growths remain at the seams; nothing resolves into a human limb.
  poly([[-25, -151], [-26, -162], [-21, -158], [-17, -164], [-12, -153], [-17, -146]], color(62, 35, 34));
  poly([[15, -155], [20, -163], [24, -157], [28, -160], [30, -148], [22, -145]], color(53, 30, 29));
  g.strokeStyle = color(88, 49, 44); g.beginPath(); g.moveTo(-23, -157); g.lineTo(-20, -149); g.moveTo(21, -158); g.lineTo(24, -149); g.stroke();
  g.restore();
}
