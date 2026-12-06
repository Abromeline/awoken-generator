// census-voxel-starfield — the before/after count for the
// starfield build (Nigel, 2026-12-06): removing the cursed
// tiles from the 3D seat should cut the land's geometry to
// the clean heartland alone, and the saving is what the
// re-dealt detail tiers spend. This counts the FULL
// 680-tile land shaped like Nigel's own (611 cursed / 69
// clean, the ledger's census) through the real generator —
// Push 115's voxelGen (from a2975fb) against this build's —
// in Node: columns dealt, generation time, and the near
// tier's triangle ceiling under the build's own shell-rule
// arithmetic. The geometry evidence transfers to any
// machine; the milliseconds are this rig's.
// Run: node scripts/census-voxel-starfield.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const scratch = mkdtempSync(join(process.env.HOME, "workspace/census-starfield-"));
const esbuild = join(root, "node_modules/.bin/esbuild");

function bundleFrom(source, label) {
  const src = join(scratch, `${label}.ts`);
  const out = join(scratch, `${label}.mjs`);
  writeFileSync(src, source);
  execFileSync(esbuild, [src, "--bundle", "--format=esm", `--outfile=${out}`], { stdio: "pipe" });
  return import(out);
}

const beforeSrc = execFileSync("git", ["show", "a2975fb:client/src/voxelGen.ts"], { encoding: "utf8" });
const { readFileSync } = await import("node:fs");
const before = await bundleFrom(beforeSrc, "before");
const after = await bundleFrom(readFileSync(join(root, "client/src/voxelGen.ts"), "utf8"), "after");

/* the land, shaped like Nigel's: a hex spiral of 680, the
   clean heartland dealt by the Push 115 drive's own recipe
   (the centre plus a hashed ring — 69 clean of 680) */
const hash2 = (a, b) => { let h = 2166136261; for (const n of [a, b]) { h ^= n & 0xffff; h = Math.imul(h, 16777619); h ^= (n >> 16) & 0xffff; h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const ELEMENTS = ["root", "stone", "tide", "sky", "fire", "neutral"];
const spiral = [];
for (let q = -15; q <= 15; q++) for (let r = -15; r <= 15; r++) if (hexDist(q, r) <= 15) spiral.push({ q, r, d: hexDist(q, r) });
spiral.sort((a, b) => a.d - b.d || a.q - b.q || a.r - b.r);
const full = spiral.slice(0, 680);
const cleanSet = new Set();
for (const t of full) if (t.d <= 3) cleanSet.add(`${t.q},${t.r}`);
for (const t of full) { if (cleanSet.size >= 69) break; if (t.d >= 4 && t.d <= 6 && hash2(t.q * 3, t.r * 7) < 0.5) cleanSet.add(`${t.q},${t.r}`); }
let fid = 1;
const tiles = full.map((t) => {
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
console.log(`land: ${tiles.length} tiles, ${tiles.filter((t) => !t.cursed).length} clean, ${tiles.filter((t) => t.cursed).length} cursed`);

const SIDE_DIRS = [[0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0]];
function measure(gen, label) {
  const times = [];
  let land = null;
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    land = gen.generateLand(tiles);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const genMs = Math.round(times[2]);
  let columns = 0;
  for (const gt of land.tiles) columns += gt.columns.length;
  // the near tier's triangle ceiling, the build's own shell
  // arithmetic: top at the crown, bottom at the root, two
  // triangles for each side a neighbour leaves exposed
  let nearTris = 0;
  for (const col of land.columns.values()) {
    for (let z = col.bottom; z <= col.top; z++) {
      if (z === col.top) nearTris += 6;
      if (z === col.bottom) nearTris += 6;
      for (const [di, dj] of SIDE_DIRS) {
        const n = land.columns.get(`${col.i + di},${col.j + dj}`);
        if (!n || n.top < z || n.bottom > z) nearTris += 2;
      }
    }
  }
  console.log(`${label}: ${columns} columns, generation ${genMs}ms (median of 5), near-tier ceiling ${nearTris} tris`);
  return { columns, genMs, nearTris };
}

const b = measure(before, "BEFORE (Push 115, a2975fb)");
const a = measure(after, "AFTER  (this build)         ");
console.log(`columns: ${b.columns} → ${a.columns} (${(100 * a.columns / b.columns).toFixed(1)}% of before — the clean heartland alone)`);
console.log(`generation: ${b.genMs}ms → ${a.genMs}ms`);
console.log(`near-tier ceiling: ${b.nearTris} → ${a.nearTris} tris (the AFTER ceiling is the whole clean island at full grain — the Full setting's whole cost)`);
const okAll = b.columns === 61880 && a.columns === 6279;
console.log(okAll ? "CENSUS OK: before 61,880 columns (680×91), after 6,279 (69×91)" : "CENSUS MISMATCH — investigate before reporting");
process.exit(okAll ? 0 : 1);
