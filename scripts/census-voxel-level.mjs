// census-voxel-level — the NO BIRTH-RELIEF measurement
// (Amendment 23, Nigel, 2026-12-06: "a world is born level —
// every step in the world traces to an attunement act").
//
// Amendment 20 settled that steps are attunement's record;
// Amendment 23 strikes the generator's own dealt relief:
// the per-column crown variation and hash jitter, the
// Amendment 1 peak dealing, the border-negotiation lean,
// and the land-edge fall-away. This census measures the
// generator's EMITTED columns (voxelGen.generateLand, the
// real module) on the tiers census's own two lands — the
// probe island (37 tiles, the 7 clean at its heart) and the
// Nigel-shaped 680-tile land — and asserts the three things
// the law requires:
//   1. within-tile top variance is 0 for every tile — all
//      of a tile's columns stand at one height;
//   2. every column's top equals its tile's served crown —
//      the height the record serves, counted by crownOf;
//   3. every height step between lattice-neighbour columns
//      sits exactly at a tile boundary — no step ever runs
//      inside a tile, so every step traces to the tiles'
//      served heights, which is to say to attunement.
// Run: node scripts/census-voxel-level.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const scratch = mkdtempSync(join(process.env.HOME, "workspace/census-level-"));
const esbuild = join(root, "node_modules/.bin/esbuild");

const src = join(scratch, "voxelGen.ts");
writeFileSync(src, readFileSync(join(root, "client/src/voxelGen.ts"), "utf8"));
const out = join(scratch, "voxelGen.mjs");
execFileSync(esbuild, [src, "--bundle", "--format=esm", `--outfile=${out}`], { stdio: "pipe" });
const gen = await import(out);

/* ── lands — the tiers census's own recipes, verbatim ─────── */
const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
function tileRow(id, q, r, cursed, seedSalt = 0) {
  return {
    id, q, r, element: "root", cursed, spark: false, building: null,
    height: cursed ? 0 : 3 + ((q * 7 + r * 13 + seedSalt) % 3),
    attunePoints: 0, attuneElement: null, mix: null, traysSealed: cursed ? 0 : 2,
  };
}
const probeTiles = [];
{ let id = 1; for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) { if (hexDist(q, r) > 3) continue; probeTiles.push(tileRow(id++, q, r, hexDist(q, r) > 1)); } }
const probeLand = gen.generateLand(probeTiles);
const hash2 = (a, b) => { let h = 2166136261; for (const n of [a, b]) { h ^= n & 0xffff; h = Math.imul(h, 16777619); h ^= (n >> 16) & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const ELEMENTS = ["root", "stone", "tide", "sky", "fire", "neutral"];
const spiral = [];
for (let q = -15; q <= 15; q++) for (let r = -15; r <= 15; r++) if (hexDist(q, r) <= 15) spiral.push({ q, r, d: hexDist(q, r) });
spiral.sort((a, b) => a.d - b.d || a.q - b.q || a.r - b.r);
const full = spiral.slice(0, 680);
const cleanSet = new Set();
for (const t of full) if (t.d <= 3) cleanSet.add(`${t.q},${t.r}`);
for (const t of full) { if (cleanSet.size >= 69) break; if (t.d >= 4 && t.d <= 6 && hash2(t.q * 3, t.r * 7) < 0.5) cleanSet.add(`${t.q},${t.r}`); }
let fid = 1;
const nigelTiles = full.map((t) => {
  const clean = cleanSet.has(`${t.q},${t.r}`);
  const sealed = clean ? Math.max(0, Math.min(5, Math.round(4.5 - t.d * 0.55) + (hash2(t.q, t.r) < 0.5 ? 0 : 1))) : 0;
  return {
    id: fid++, q: t.q, r: t.r,
    element: ELEMENTS[Math.floor(hash2(t.q * 13, t.r * 29) * ELEMENTS.length) % ELEMENTS.length],
    cursed: !clean, spark: false, building: null,
    height: clean ? sealed + (sealed >= 6 ? 0 : 1) : 0,
    attunePoints: 0, attuneElement: null, mix: null, traysSealed: sealed,
  };
});
const nigelLand = gen.generateLand(nigelTiles);

/* ── the measurement ───────────────────────────────────────── */
const SIDE_DIRS = [[1, 0], [0, 1], [1, -1]]; // each unordered lattice pair once
function measure(land, label) {
  let tilesWithColumns = 0, columns = 0;
  let tilesVarying = 0, worstVariance = 0, offCrown = 0;
  for (const gt of land.tiles) {
    if (gt.columns.length === 0) continue;
    tilesWithColumns++;
    let mn = Infinity, mx = -Infinity;
    for (const c of gt.columns) {
      columns++;
      if (c.top < mn) mn = c.top;
      if (c.top > mx) mx = c.top;
      if (c.top !== gt.crown) offCrown++;
    }
    const variance = mx - mn;
    if (variance > 0) tilesVarying++;
    if (variance > worstVariance) worstVariance = variance;
  }
  // height steps between lattice neighbours: inside a tile
  // (a dealt step — forbidden) vs at a tile boundary (the
  // only steps the law allows)
  let pairs = 0, steps = 0, stepsInside = 0, stepsAtBorder = 0, worstStep = 0;
  for (const c of land.columns.values()) {
    for (const [di, dj] of SIDE_DIRS) {
      const n = land.columns.get(`${c.i + di},${c.j + dj}`);
      if (!n) continue;
      pairs++;
      const d = Math.abs(n.top - c.top);
      if (d === 0) continue;
      steps++;
      if (d > worstStep) worstStep = d;
      if (n.tileId === c.tileId) stepsInside++; else stepsAtBorder++;
    }
  }
  console.log(`${label}: ${tilesWithColumns} tiles dealing ${columns} columns`);
  console.log(`  within-tile top variance: ${tilesVarying} tiles vary (worst spread ${worstVariance} cubes); ${offCrown} columns off their tile's served crown`);
  console.log(`  neighbour column pairs ${pairs}: height steps ${steps} — inside a tile ${stepsInside} (dealt relief), at a tile boundary ${stepsAtBorder} (attunement's record), tallest step ${worstStep} cubes`);
  return { tilesVarying, worstVariance, offCrown, stepsInside, stepsAtBorder };
}

const p = measure(probeLand, "PROBE ISLAND (37 tiles, 7 clean at its heart)");
const n = measure(nigelLand, "NIGEL-SHAPED LAND (680 tiles, 69 clean)");
const level = p.tilesVarying === 0 && n.tilesVarying === 0 && p.offCrown === 0 && n.offCrown === 0 && p.stepsInside === 0 && n.stepsInside === 0;
console.log(level
  ? "LEVEL: every tile stands at its one served height; every step in the land sits at a tile boundary"
  : "NOT LEVEL: the generator still deals relief of its own (the counts above are the measure of it)");
process.exit(level ? 0 : 1);
