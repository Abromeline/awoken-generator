// census-voxel-columns — the COLUMN-GRAIN ATTUNEMENT
// measurement (Amendment 24, Nigel, 2026-12-06: "Attune is
// more detailed, affecting the tinier [columns] in each
// large hex individually", and "when a tile's attunement
// reaches 10 points of each ELEMENT attunement, the whole
// tile raises up, and the different heights of the separate
// columns within stay the same").
//
// The generator's EMITTED columns are measured (voxelGen
// .generateLand, the real module) on the level census's own
// two lands — the probe island and the Nigel-shaped land —
// in three states:
//   (a) AT BIRTH: no tile carries column state — every
//       column's offset is 0, within-tile variance is 0,
//       and every step sits at a tile boundary (Amendment
//       23's level census still passes, untouched).
//   (b) SHAPED: one clean tile carries a difference list
//       (a few columns raised 1 and 2 cubes) — exactly those
//       columns stand crown + offset, every other column of
//       every tile stands exactly as it stood at birth.
//   (c) RISEN: the same rows with that tile's served height
//       +1 (the Amendment 21 rise, crown +1 level) and the
//       difference list UNCHANGED — every column of the
//       tile stands exactly 1 hex (one level = one hex, Nigel 2026-12-10) higher than
//       in (b), and every within-tile height difference is
//       identical before and after: the rise carries the
//       relief whole.
// Run: node scripts/census-voxel-columns.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const scratch = mkdtempSync(join(process.env.HOME, "workspace/census-columns-"));
const esbuild = join(root, "node_modules/.bin/esbuild");

const src = join(scratch, "voxelGen.ts");
writeFileSync(src, readFileSync(join(root, "client/src/voxelGen.ts"), "utf8"));
const out = join(scratch, "voxelGen.mjs");
execFileSync(esbuild, [src, "--bundle", "--format=esm", `--outfile=${out}`], { stdio: "pipe" });
const gen = await import(out);

/* ── lands — the level census's own recipes, verbatim ─────── */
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

/* ── (a) the level measure, over the emitted columns ──────── */
const SIDE_DIRS = [[1, 0], [0, 1], [1, -1]];
function measureLevel(land, label) {
  let columns = 0, offOffset = 0, tilesVarying = 0, worstVariance = 0, stepsInside = 0;
  for (const gt of land.tiles) {
    if (gt.columns.length === 0) continue;
    let mn = Infinity, mx = -Infinity;
    for (const c of gt.columns) {
      columns++;
      if (c.top !== gt.crown + c.offset) offOffset++;
      if (c.top < mn) mn = c.top;
      if (c.top > mx) mx = c.top;
    }
    if (mx - mn > 0) tilesVarying++;
    if (mx - mn > worstVariance) worstVariance = mx - mn;
  }
  for (const c of land.columns.values()) {
    for (const [di, dj] of SIDE_DIRS) {
      const n = land.columns.get(`${c.i + di},${c.j + dj}`);
      if (!n || n.top === c.top) continue;
      if (n.tileId === c.tileId && c.offset === 0 && n.offset === 0) stepsInside++;
    }
  }
  console.log(`${label}: ${columns} columns; ${offOffset} off crown+offset; within-tile variance on ${tilesVarying} tiles (worst ${worstVariance}); unshaped inside-tile steps ${stepsInside}`);
  return { offOffset, stepsInside };
}

/* ── one land, three states ───────────────────────────────── */
function runLand(tiles, shapedTileId, label) {
  let ok = true;
  const birth = gen.generateLand(tiles);
  const a = measureLevel(birth, `${label} — AT BIRTH`);
  if (a.offOffset !== 0) { ok = false; console.log("  FAIL: a column stands off its crown + offset at birth"); }
  let birthNonZero = 0;
  for (const c of birth.columns.values()) if (c.offset !== 0) birthNonZero++;
  console.log(`  offsets at birth: ${birthNonZero} non-zero of ${birth.columns.size} columns`);
  if (birthNonZero !== 0) { ok = false; console.log("  FAIL: an offset exists at birth — relief was dealt, not made"); }

  // (b) shape a few columns of the chosen tile: its centre
  // column and two of its patch columns, +1 and +2 cubes.
  const gt = birth.tiles.find((t) => t.tile.id === shapedTileId);
  if (!gt || gt.columns.length === 0) { console.log(`  FAIL: tile ${shapedTileId} dealt no columns`); return false; }
  const picks = [gt.columns[0], gt.columns[Math.floor(gt.columns.length / 2)], gt.columns[gt.columns.length - 1]];
  const diffList = [
    { i: picks[0].i, j: picks[0].j, offset: 1, bank: { root: 0, tide: 0, sky: 0, stone: 0 }, ready: false },
    { i: picks[1].i, j: picks[1].j, offset: 2, bank: { root: 0, tide: 0, sky: 0, stone: 0 }, ready: false },
    { i: picks[2].i, j: picks[2].j, offset: 1, bank: { root: 0, tide: 0, sky: 0, stone: 0 }, ready: false },
  ];
  const shapedRows = tiles.map((t) => t.id === shapedTileId ? { ...t, columns: diffList } : t);
  const shaped = gen.generateLand(shapedRows);
  let moved = 0, unmovedWrong = 0, neighboursTouched = 0;
  for (const [key, c] of shaped.columns) {
    const before = birth.columns.get(key);
    const want = diffList.find((d) => d.i === c.i && d.j === c.j);
    if (want) { if (c.top === before.top + want.offset && c.offset === want.offset) moved++; else unmovedWrong++; }
    else if (c.top !== before.top) { if (c.tileId === shapedTileId) unmovedWrong++; else neighboursTouched++; }
  }
  console.log(`  SHAPED: ${moved}/${diffList.length} listed columns stand at crown + offset; ${unmovedWrong} wrong; ${neighboursTouched} columns of other tiles moved`);
  if (moved !== diffList.length || unmovedWrong !== 0 || neighboursTouched !== 0) { ok = false; console.log("  FAIL: the difference list did not land exactly where it was written"); }

  // (c) the rise: same rows, the tile's served height +1,
  // the difference list byte-identical — every column of
  // the tile +1 hex, every within-tile difference held.
  const risenRows = shapedRows.map((t) => t.id === shapedTileId ? { ...t, height: (t.height ?? 0) + 1 } : t);
  const risen = gen.generateLand(risenRows);
  const beforeByKey = new Map([...shaped.columns].map(([k, c]) => [k, c]));
  let roseWrong = 0, othersMoved = 0;
  for (const [key, c] of risen.columns) {
    const before = beforeByKey.get(key);
    if (c.tileId === shapedTileId) { if (c.top !== before.top + 1) roseWrong++; }
    else if (c.top !== before.top) othersMoved++;
  }
  // within-tile pairwise differences, before vs after
  const diffsOf = (land) => {
    const cols = land.tiles.find((t) => t.tile.id === shapedTileId).columns;
    const d = [];
    for (let x = 0; x < cols.length; x++) for (let y = x + 1; y < cols.length; y++) d.push(cols[y].top - cols[x].top);
    return d;
  };
  const dBefore = diffsOf(shaped), dAfter = diffsOf(risen);
  const diffsHeld = dBefore.length === dAfter.length && dBefore.every((v, i) => v === dAfter[i]);
  console.log(`  RISEN: ${roseWrong} columns of the tile off +1 hex; ${othersMoved} columns of other tiles moved; ${dBefore.length} within-tile differences ${diffsHeld ? "all identical" : "CHANGED"}`);
  if (roseWrong !== 0 || othersMoved !== 0 || !diffsHeld) { ok = false; console.log("  FAIL: the rise did not carry the relief whole"); }
  return ok;
}

const probeCentre = probeTiles.find((t) => t.q === 0 && t.r === 0);
// the risen tile must stand below the crown cap (6 levels) —
// a tile at the cap cannot rise, by the game's own tray law,
// so the rise leg is measured on a tile with room to rise.
const nigelClean = nigelTiles.find((t) => !t.cursed && (t.height ?? 0) < 6);
const okProbe = runLand(probeTiles, probeCentre.id, "PROBE ISLAND (37 tiles, 7 clean)");
const okNigel = runLand(nigelTiles, nigelClean.id, "NIGEL-SHAPED LAND (680 tiles, 69 clean)");
const ok = okProbe && okNigel;
console.log(ok
  ? "COLUMN LAW HOLDS: born level, relief only where the difference list writes it, and the rise carries every difference up whole"
  : "COLUMN LAW BROKEN: the counts above are the measure of it");
process.exit(ok ? 0 : 1);
