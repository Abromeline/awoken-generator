// CURSED SHADOW drive (Nigel, 2026-12-16): a shadow over
// the cursed lands for atmosphere, fading at the edge of
// purified land. Fabricates a clean heart with two cursed
// rings carrying relief columns, runs the client's own
// generateLand, and measures cursedShadowAt on the emitted
// cursed column centres: bright at the purified edge,
// deepening monotonically across the first cursed
// territory, full shadow beyond — plus the build-time cost
// at Nigel-scale. Picture: the emitted columns, isometric,
// cursed fill multiplied by the same shadow the mesh bakes
// into vertex colours. Honest grading: measured emitted
// geometry + rendered picture, not a live seat screenshot.
import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const vg = await import("../client/src/voxelGen.ts");
const PROOF = join(process.env.HOME, "workspace/cursed-shadow-proof-2026-12-16");
mkdirSync(PROOF, { recursive: true });
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); };
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;

// clean heart ring <=1, cursed rings 2..3 with relief
const tiles = [];
let id = 1;
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  const ring = hd(q, r);
  if (ring > 3) continue;
  const cursed = ring >= 2 ? 1 : 0;
  const columns = [];
  if (cursed) {
    for (let di = -17; di <= 17; di++) for (let dj = -17; dj <= 17; dj++) {
      // the owned patch: nearer this tile's centre than any
      // neighbour's (289 columns, the full cell)
      let owned = true;
      for (const [dq, dr] of [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]) {
        const dn = hd(di - 17 * dq, dj - 17 * dr), d0 = hd(di, dj);
        if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) { owned = false; break; }
      }
      if (!owned) continue;
      const i = 17 * q + di, j = 17 * r + dj;
      const off = Math.max(-2, Math.min(3, Math.round(2.2 * Math.sin(i * 0.11) * Math.cos(j * 0.09))));
      columns.push({ i, j, offset: off, ready: true });
    }
  }
  tiles.push({
    id: id++, q, r, cursed, spark: 0, building: null,
    element: cursed ? "stone" : "root", height: 1,
    columns: cursed ? columns : null, frontierRelief: cursed ? 1 : 0,
  });
}
const land = vg.generateLand(tiles);
const clean = land.tiles.filter(gt => !gt.tile.cursed);
const cursedTiles = land.tiles.filter(gt => gt.tile.cursed);
const cleanCentres = clean.map(gt => ({ x: gt.cx, y: gt.cy }));
check("land stands: clean heart, cursed rings with columns",
  clean.length === 7 && cursedTiles.length === 30 && cursedTiles.every(gt => gt.columns.length > 0),
  `clean=${clean.length} cursed=${cursedTiles.length} cursedCols=${cursedTiles.reduce((s, gt) => s + gt.columns.length, 0)}`);

// shadow measured on emitted cursed column centres, by
// depth past the purified edge
const depthOf = (x, y) => Math.min(...cleanCentres.map(c => Math.hypot(x - c.x, y - c.y))) - vg.TILE_CENTRE_SPACING / 2;
const samples = cursedTiles.flatMap(gt => gt.columns.map(c => ({
  x: c.x, y: c.y, top: c.top, offset: c.offset,
  depth: depthOf(c.x, c.y), shadow: vg.cursedShadowAt(c.x, c.y, cleanCentres),
})));
const lum = s => (s[0] + s[1] + s[2]) / 3;
const edge = samples.filter(s => s.depth < vg.TILE_CENTRE_SPACING * 0.12);
const deep = samples.filter(s => s.depth >= vg.TILE_CENTRE_SPACING);
check("shadow fades out at the purified edge",
  edge.length > 0 && Math.min(...edge.map(s => lum(s.shadow))) > 0.9,
  `edgeCols=${edge.length} minLum=${Math.min(...edge.map(s => lum(s.shadow))).toFixed(3)}`);
check("full shadow one territory into the curse",
  deep.length > 0 && deep.every(s => Math.abs(lum(s.shadow) - lum(vg.cursedShadowAt(1e6, 1e6, cleanCentres))) < 1e-9),
  `deepCols=${deep.length} lum=${lum(deep[0].shadow).toFixed(3)} depth=${vg.CURSED_SHADOW_DEPTH}`);
// monotonic along depth: bucket by depth, mean luminance falls
const buckets = new Map();
for (const s of samples) {
  const b = Math.floor(Math.max(0, s.depth) / (vg.TILE_CENTRE_SPACING / 6));
  const a = buckets.get(b) ?? []; a.push(lum(s.shadow)); buckets.set(b, a);
}
const means = [...buckets.entries()].sort((a, b) => a[0] - b[0]).map(([, a]) => a.reduce((x, y) => x + y, 0) / a.length);
check("fade deepens monotonically, no seam or step",
  means.every((m, i) => i === 0 || m <= means[i - 1] + 1e-9),
  `bucketMeans=${means.map(m => m.toFixed(3)).join(" -> ")}`);
check("no purified land near: full shadow, never NaN",
  vg.cursedShadowAt(0, 0, []).every(v => Number.isFinite(v) && v <= 0.4),
  vg.cursedShadowAt(0, 0, []).map(v => v.toFixed(3)).join(","));

// perf: build-time only. Nigel-scale near tile = 289 cols,
// ~6 layers, ~13 verts a prism-layer under the shell rule;
// shadow evaluated per vertex against prefiltered centres.
{
  const near = cleanCentres.slice(0, 7);
  const t0 = performance.now();
  let acc = 0;
  const N = 289 * 6 * 13 * 20; // twenty near cursed tiles rebuilt whole
  for (let k = 0; k < N; k++) acc += vg.cursedShadowAt(Math.sin(k) * 8, Math.cos(k) * 8, near)[0];
  const ms = performance.now() - t0;
  check("shadow cost is build-time trivial (zero per frame)",
    ms < 250, `${N} vertex evals in ${ms.toFixed(1)}ms (${(ms / 20).toFixed(2)}ms per near tile) acc=${acc.toFixed(0)}`);
}

// picture from the emitted columns, shadow applied
const all = land.tiles.flatMap(gt => gt.columns.map(c => ({ ...c, cursed: !!gt.tile.cursed })));
const SC = 17, lift = vg.HEX_HEIGHT * SC * 3.6;
const proj = c => [c.x * SC - c.y * SC * 0.45, c.y * SC * 0.42 - c.top * lift];
let mnX = 1e9, mxX = -1e9, mnY = 1e9, mxY = -1e9;
for (const c of all) { const [x, y] = proj(c); mnX = Math.min(mnX, x); mxX = Math.max(mxX, x); mnY = Math.min(mnY, y); mxY = Math.max(mxY, y); }
const rad = vg.HEX_EDGE * SC * 1.9;
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const polys = [...all].sort((a, b) => (a.y - b.y) || (a.top - b.top)).map(c => {
  const [cx0, cy0] = proj(c);
  const cx = cx0 - mnX + 24, cy = cy0 - mnY + 24;
  const corners = Array.from({ length: 6 }, (_, k) => {
    const a = (30 + 60 * k) * Math.PI / 180;
    return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * 0.55 * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  const lvl = Math.max(-2, Math.min(3, c.offset));
  let rgb = hexRgb(c.cursed
    ? ["#04302c", "#064a42", "#0a6b5e", "#14917d", "#25b39a", "#4fc4a8"][lvl + 2]
    : ["#2e5d3a", "#3a7a4a", "#4c9a5e", "#6fbf7f", "#a8e6b0", "#e8ffd8"][lvl + 2]);
  if (c.cursed) {
    const s = vg.cursedShadowAt(c.x, c.y, cleanCentres);
    rgb = rgb.map((v, i) => Math.round(v * s[i]));
  }
  return `<polygon points="${corners}" fill="rgb(${rgb.join(",")})" stroke="rgba(0,0,0,0.25)" stroke-width="0.4"/>`;
}).join("");
const W = Math.ceil(mxX - mnX + 48), H = Math.ceil(mxY - mnY + 76);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="#0b0e1a"/>${polys}<text x="16" y="${H - 16}" fill="#e8e4d8" font-family="sans-serif" font-size="15">Shadow over the cursed lands — deep blue-green relief darkening away from the purified heart, fading out at its edge</text></svg>`;
writeFileSync(join(PROOF, "cursed-shadow.svg"), svg);
try {
  const sharp = createRequire(join(process.cwd(), "package.json"))("sharp");
  await sharp(Buffer.from(svg)).png().toFile(join(PROOF, "cursed-shadow.png"));
  console.log("picture:", join(PROOF, "cursed-shadow.png"));
} catch (e) { console.log("png note", String(e).slice(0, 160)); }

writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify(results, null, 2));
const failed = results.filter(r => !r.ok);
console.log(failed.length ? `DRIVE FAILED ${failed.length}/${results.length}` : `DRIVE ${results.length}/${results.length} PASS`);
process.exit(failed.length ? 1 : 0);
