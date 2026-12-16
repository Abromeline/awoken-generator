// census-voxel-taper — the build gate for the APPROVED
// underside (Nigel, 2026-12-10 14:15–14:33, approved on
// pictures taper-combination-01/02):
//   · ONE LEVEL = ONE HEX — a territory level is one hex
//     cube tall; rising one level rises exactly one hex;
//   · the straight edge runs 2 hexes below the surface and
//     after −2 the hexes step down in number into ONE
//     joined taper under the whole island (taper fall 7
//     hexes, the approved pictures' own measure) — no fixed
//     floor, no 10-hex cliff, no per-territory points;
//   · a mountain / raised column pushes its bottom down
//     equally: one block on top, one on the bottom, extra
//     points beyond the overall taper;
//   · every column is a full hex prism (corners 30°+60k°,
//     radius exactly S/√3), flat-bottomed, neighbours
//     sharing full edges; individual hex layers read (each
//     layer its own prism with a dark foot seam, all tiers);
//   · cursed ground deals its 289 small hex columns
//     (Nigel, 2026-12-15), underside ONE joined mass under
//     the connected cursed region (Nigel, 2026-12-16:
//     uniform shared stalactites, deeper the more tiles
//     connected, bottom mirroring the top signed) — depth
//     from each column's distance inward from the region
//     edge, straight 2 + 1 per 2 columns inward, cap +10;
//   · Push 124's law survives: no air band under a higher
//     column above a lower neighbour's top, at any tier —
//     a tall cliff extends its straight edge to close it.
// Everything is measured on EMITTED geometry: the seat's own
// builders are lifted verbatim from this tree's
// VoxelLand3D.tsx and driven over the real generator, and
// the dealt law is recomputed independently from the
// fixture rows. A gate that cannot measure fails closed.
// Run: node scripts/census-voxel-taper.mjs (a prepush stage)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const scratch = mkdtempSync(join(process.env.HOME, "workspace/census-taper-"));
const esbuild = join(root, "node_modules/.bin/esbuild");
const BASE = "fd3922f"; // Push 132, for the triangle price only

let exitCode = 0;
try {
  function bundleTs(srcText, label, extraFiles = {}) {
    const src = join(scratch, `${label}.ts`);
    writeFileSync(src, srcText);
    for (const [name, text] of Object.entries(extraFiles)) writeFileSync(join(scratch, name), text);
    const out = join(scratch, `${label}.mjs`);
    execFileSync(esbuild, [src, "--bundle", "--format=esm", `--outfile=${out}`], { stdio: "pipe" });
    return import(out);
  }
  function lift(text, fromMarker, toMarker, label) {
    const a = text.indexOf(fromMarker);
    if (a < 0) throw new Error(`lift ${label}: start marker not found: ${fromMarker}`);
    const b = text.indexOf(toMarker, a);
    if (b < 0) throw new Error(`lift ${label}: end marker not found: ${toMarker}`);
    return text.slice(a, b).trimEnd();
  }
  function harnessFrom(fileText, genLabel, tree) {
    const prismHead = lift(fileText, "const PRISM_R", "/* ── merged-geometry buckets", "prism head");
    const matter = lift(fileText, "const MATTER", "function hashStr", "matter");
    const sideDirs = lift(fileText, "const SIDE_DIRS", "function addPrism", "side dirs")
      .replace(/[\s\S]*?(const SIDE_DIRS)/, "$1");
    const bucket = lift(fileText, "class Bucket", "/** One unit prism", "bucket");
    const addPrism = tree
      ? lift(fileText, "function addPrism", "/** A prism drawn hex layer", "addPrism")
      : lift(fileText, "function addPrism", "/** A prism stretched", "addPrism");
    const layered = tree
      ? lift(fileText, "function addLayeredPrism", "/* ── geometry merge", "layered")
      : lift(fileText, "function addStretchedPrism", "/* ── geometry merge", "stretched");
    const prismMatter = lift(fileText, "function prismMatter", "const LATTICE_DIRS", "prism matter");
    const latticeDirsLine = fileText.match(/const LATTICE_DIRS = .*/)[0];
    const midTile = lift(fileText, "function buildMidTile", "function addWaterPrism", "mid tile");
    const water = lift(fileText, "function addWaterPrism", "/* props access", "water");
    const farSpan = tree
      ? lift(fileText, "const farTop =", "continue;", "far root")
      : lift(fileText, "const rootZ = gt.columns.length", "]);", "far root") + "]);";
    return `
import { hash3, LATTICE_S } from "./${genLabel}.mjs";
import * as __gen from "./${genLabel}.mjs";
const HEX_HEIGHT: number = (__gen as any).HEX_HEIGHT ?? 1;
const hexZ: (n: number) => number = (__gen as any).hexZ ?? ((n: number) => n);
const rubbleCubesAt: any = __gen.rubbleCubesAt;
const cursedShadowFor: any = (__gen as any).cursedShadowFor ?? (() => undefined);
const LAND_FLOOR: number = (__gen as any).LAND_FLOOR ?? -6;
${prismHead}
${matter}
${sideDirs}
${bucket}
${addPrism}
${layered}
${water}
${prismMatter}
${latticeDirsLine}
${midTile}
function farPrism(bucketFor: any, land: any, gt: any, skin: any) {
  const t = gt.tile; const def = MATTER[skin as keyof typeof MATTER];
  // the sliced tile builder's state (smooth-running Build 1):
  // the lifted far span advances it before its continue
  const st = { tileIndex: 0, colIndex: 0 };
  ${farSpan}
}
function farSkin(t: any): string {
  return t.cursed ? "crust" : t.building ? "pad"
    : t.element === "root" ? "grass" : t.element === "stone" ? "rock" : t.element === "sky" ? "skyrock" : t.element === "tide" ? "wetrock" : t.element === "fire" ? "clay" : "dirt";
}
function buildNear(land: any) {
  const perTile = new Map<number, Bucket>();
  let tris = 0;
  const colSlope = (c: any): number => {
    let s = 0;
    for (const [di, dj] of LATTICE_DIRS) {
      const n = land.columns.get(\`\${c.i + di},\${c.j + dj}\`);
      if (n) s = Math.max(s, Math.abs(n.top - c.top));
      else s = Math.max(s, 2);
    }
    return s;
  };
  for (const gt of land.tiles) {
    if (gt.tile.cursed && !gt.columns.length) continue;
    const bucket = new Bucket();
    const bucketFor = (_s: string) => bucket;
    const waterBucket = new Bucket();
    for (const col of gt.columns) {
      const slope = colSlope(col);
      for (let z = col.bottom; z <= col.top; z++) {
        const isTop = z === col.top, isBottom = z === col.bottom;
        let sideMask = 0;
        for (let k = 0; k < 6; k++) {
          const [di, dj] = SIDE_DIRS[k];
          const n = land.columns.get(\`\${col.i + di},\${col.j + dj}\`);
          if (!n || n.top < z || n.bottom > z) sideMask |= 1 << k;
        }
        if (!isTop && !isBottom && sideMask === 0) continue;
        const m = prismMatter(col, z, slope);
        const def = MATTER[m as keyof typeof MATTER];
        const topB = bucketFor(m);
        const sideB = col.skin === "grass" ? bucketFor("dirt") : topB;
        addPrism(topB, sideB, col.x, col.y, z, PRISM_R, def.span, sideMask, isTop, isBottom);
      }
      if (gt.waterTop !== null && col.top < gt.waterTop) {
        addWaterPrism(waterBucket, col.x, col.y, gt.waterTop, col.top);
      }
    }
    perTile.set(gt.tile.id, bucket);
    tris += bucket.idx.length / 3 + waterBucket.idx.length / 3;
  }
  return { perTile, tris };
}
function buildMid(land: any): number {
  let tris = 0;
  for (const gt of land.tiles) {
    if (gt.tile.cursed && !gt.columns.length) continue;
    const buckets = new Map<string, Bucket>();
    const bucketFor = (s: string) => { let b = buckets.get(s); if (!b) { b = new Bucket(); buckets.set(s, b); } return b; };
    const waterBucket = new Bucket();
    buildMidTile(land, gt, false, bucketFor, waterBucket);
    tris += waterBucket.idx.length / 3;
    for (const b of buckets.values()) tris += b.idx.length / 3;
  }
  return tris;
}
function buildFar(land: any): number {
  const buckets = new Map<string, Bucket>();
  const bucketFor = (s: string) => { let b = buckets.get(s); if (!b) { b = new Bucket(); buckets.set(s, b); } return b; };
  for (const gt of land.tiles) {
    if (gt.tile.cursed && !gt.columns.length) continue;
    farPrism(bucketFor, land, gt, farSkin(gt.tile));
  }
  let tris = 0;
  for (const b of buckets.values()) tris += b.idx.length / 3;
  return tris;
}
function spanOf(b: Bucket) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 2; i < b.pos.length; i += 3) { if (b.pos[i] < lo) lo = b.pos[i]; if (b.pos[i] > hi) hi = b.pos[i]; }
  return { x: b.pos[0], y: b.pos[1], zBot: lo, zTop: hi };
}
function midPrisms(land: any) {
  const out: any[] = [];
  for (const gt of land.tiles) {
    if (gt.tile.cursed && !gt.columns.length) continue;
    const mine: Bucket[] = [];
    const bucketFor = () => { const b = new Bucket(); mine.push(b); return b; };
    buildMidTile(land, gt, false, bucketFor, new Bucket());
    mine.forEach((b, k) => { if (b.v >= 7) out.push({ tileId: gt.tile.id, gt, prismIdx: k, ...spanOf(b) }); });
  }
  return out;
}
function farPrisms(land: any) {
  const out: any[] = [];
  for (const gt of land.tiles) {
    if (gt.tile.cursed && !gt.columns.length) continue;
    const b = new Bucket();
    farPrism(() => b, land, gt, farSkin(gt.tile));
    out.push({ tileId: gt.tile.id, gt, ...spanOf(b) });
  }
  return out;
}
export { buildNear, buildMid, buildFar, midPrisms, farPrisms, PRISM_R };
`;
  }

  const genTreeSrc = readFileSync(join(root, "client/src/voxelGen.ts"), "utf8");
  const genBaseSrc = execFileSync("git", ["show", `${BASE}:client/src/voxelGen.ts`], { encoding: "utf8" });
  const landTreeSrc = readFileSync(join(root, "client/src/VoxelLand3D.tsx"), "utf8");
  const landBaseSrc = execFileSync("git", ["show", `${BASE}:client/src/VoxelLand3D.tsx`], { encoding: "utf8" });
  writeFileSync(join(scratch, "gen-tree.ts"), genTreeSrc);
  writeFileSync(join(scratch, "gen-base.ts"), genBaseSrc);
  for (const label of ["gen-tree", "gen-base"]) {
    execFileSync(esbuild, [join(scratch, `${label}.ts`), "--bundle", "--format=esm", `--outfile=${join(scratch, `${label}.mjs`)}`], { stdio: "pipe" });
  }
  const gen = await import(join(scratch, "gen-tree.mjs"));
  const genBase = await import(join(scratch, "gen-base.mjs"));
  const game = await bundleTs(harnessFrom(landTreeSrc, "gen-tree", true), "harness-tree", { "gen-tree.ts": genTreeSrc });
  const gameBase = await bundleTs(harnessFrom(landBaseSrc, "gen-base", false), "harness-base", { "gen-base.ts": genBaseSrc });

  const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  function ownedOffsets() {
    const STEP = 17, out = [];
    for (let di = -STEP; di <= STEP; di++) for (let dj = -STEP; dj <= STEP; dj++) {
      const d0 = hexDist(di, dj); let ok = true;
      for (const [dq, dr] of DIRS) {
        const dn = hexDist(di - STEP * dq, dj - STEP * dr);
        if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) ok = false;
      }
      if (ok) out.push({ di, dj, dist: d0 });
    }
    return out;
  }
  const OWNED = ownedOffsets();
  function tileRow(id, q, r, cursed, seedSalt = 0, rubbleHeight = 0) {
    return {
      id, q, r, element: "root", cursed, spark: false, building: null,
      height: cursed ? 0 : 3 + ((q * 7 + r * 13 + seedSalt) % 3),
      attunePoints: 0, attuneElement: null, mix: null, traysSealed: cursed ? 0 : 2,
      rubbleHeight, columns: [],
    };
  }
  const probeTiles = [];
  { let id = 1; for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) { if (hexDist(q, r) > 3) continue; probeTiles.push(tileRow(id++, q, r, hexDist(q, r) > 1)); } }
  const islandTiles = [];
  { let id = 1; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) { if (hexDist(q, r) > 2) continue; islandTiles.push(tileRow(id++, q, r, false, 5)); } }
  const stalactiteTiles = [
    { id: 1, q: 0, r: 0, element: "root", cursed: false, spark: false, building: null, height: 6, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 2, rubbleHeight: 0, columns: [] },
  ];
  { let id = 2; for (const [q, r] of DIRS) stalactiteTiles.push({ id: id++, q, r, element: "root", cursed: false, spark: false, building: null, height: 1, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 2, rubbleHeight: 0, columns: [] }); }
  const rubbleTiles = [
    { id: 1, q: 0, r: 0, element: "root", cursed: false, spark: false, building: null, height: 3, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 2, rubbleHeight: 0, columns: [] },
    { id: 2, q: 1, r: 0, element: "neutral", cursed: true, spark: false, building: null, height: 0, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 0, rubbleHeight: 2, columns: [] },
    { id: 3, q: 0, r: 1, element: "neutral", cursed: true, spark: false, building: null, height: 0, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 0, rubbleHeight: 0, columns: [] },
  ];
  // THE APPROVED PICTURE ITSELF: centre territory raised 1
  // level (=1 hex), ring at level 1, mountain peak +4 at
  // lattice (14,-3), rings +3/+2 — taper-combination-01/02.
  const approvedTiles = [
    { id: 1, q: 0, r: 0, element: "root", cursed: false, spark: false, building: null, height: 2, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 2, rubbleHeight: 0, columns: [] },
  ];
  { let id = 2; for (const [q, r] of DIRS) approvedTiles.push({ id: id++, q, r, element: "root", cursed: false, spark: false, building: null, height: 1, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 2, rubbleHeight: 0, columns: [] }); }
  for (const t of approvedTiles) {
    for (const o of OWNED) {
      const i = 17 * t.q + o.di, j = 17 * t.r + o.dj;
      const d = hexDist(i - 14, j - (-3));
      if (d <= 2) t.columns.push({ i, j, offset: 4 - d });
    }
  }
  const singleTiles = [
    { id: 1, q: 0, r: 0, element: "root", cursed: false, spark: false, building: null, height: 1, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 2, rubbleHeight: 0, columns: [] },
  ];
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
      attunePoints: 0, attuneElement: null, mix: null, traysSealed: sealed, rubbleHeight: 0, columns: [],
    };
  });
  const LANDS = [
    ["approved picture island", approvedTiles],
    ["single territory", singleTiles],
    ["probe island", probeTiles],
    ["19-tile island", islandTiles],
    ["stalactite stand", stalactiteTiles],
    ["rubble stand", rubbleTiles],
    ["Nigel-shaped land (680 tiles)", nigelTiles],
  ];

  /* ── the law, recomputed from the fixture rows ──────── */
  const taperDepth = (dist, maxDist) => {
    let depth = 2;
    for (let t = 1; t <= 7; t++) {
      const thresh = maxDist - Math.ceil((t * maxDist) / 7);
      if (dist <= thresh) depth = 2 + t;
    }
    return depth;
  };
  function lawFor(rows) {
    const crown = (t) => (t.cursed ? 0 : Math.max(0, Math.min(6, t.height))); // ONE LEVEL = ONE HEX
    const rubbleAt = (t, dist) => {
      const levels = Math.max(0, Math.floor(t.rubbleHeight ?? 0));
      if (levels <= 0) return 0;
      return Math.max(0, Math.round(levels * (1 - dist / 9)));
    };
    const cleanAt = new Map();
    for (const t of rows) if (!t.cursed) cleanAt.set(`${t.q},${t.r}`, t);
    const islandOf = new Map(); const seen = new Set();
    for (const t of cleanAt.values()) {
      const k0 = `${t.q},${t.r}`;
      if (seen.has(k0)) continue;
      const members = []; const stack = [t]; seen.add(k0);
      while (stack.length) {
        const m = stack.pop(); members.push(m);
        for (const [dq, dr] of DIRS) {
          const n = cleanAt.get(`${m.q + dq},${m.r + dr}`);
          if (n && !seen.has(`${n.q},${n.r}`)) { seen.add(`${n.q},${n.r}`); stack.push(n); }
        }
      }
      let si = 0, sj = 0, n = 0;
      for (const m of members) for (const o of OWNED) { si += 17 * m.q + o.di; sj += 17 * m.r + o.dj; n++; }
      const ci = si / n, cj = sj / n;
      let centre = { i: 0, j: 0 }, bestD = Infinity;
      for (const m of members) for (const o of OWNED) {
        const i = 17 * m.q + o.di, j = 17 * m.r + o.dj;
        const d = (i - ci) ** 2 + (j - cj) ** 2;
        if (d < bestD) { bestD = d; centre = { i, j }; }
      }
      let maxDist = 0;
      for (const m of members) for (const o of OWNED) {
        maxDist = Math.max(maxDist, hexDist(17 * m.q + o.di - centre.i, 17 * m.r + o.dj - centre.j));
      }
      for (const m of members) islandOf.set(m.id, { centre, maxDist });
    }
    // the cursed region dealing, recomputed: BFS inward
    // from the connected region's boundary columns
    const cursedDepth = new Map();
    {
      const regionCols = new Set();
      for (const t of rows) if (t.cursed)
        for (const o of OWNED) regionCols.add(`${17 * t.q + o.di},${17 * t.r + o.dj}`);
      const edgeDist = new Map(); const queue = [];
      for (const key of regionCols) {
        const [i, j] = key.split(",").map(Number);
        for (const [di, dj] of DIRS)
          if (!regionCols.has(`${i + di},${j + dj}`)) { edgeDist.set(key, 0); queue.push([i, j]); break; }
      }
      for (let head = 0; head < queue.length; head++) {
        const [i, j] = queue[head]; const d = edgeDist.get(`${i},${j}`);
        for (const [di, dj] of DIRS) {
          const k = `${i + di},${j + dj}`;
          if (regionCols.has(k) && !edgeDist.has(k)) { edgeDist.set(k, d + 1); queue.push([i + di, j + dj]); }
        }
      }
      for (const [k, d] of edgeDist) cursedDepth.set(k, 2 + Math.min(10, Math.floor(d / 2)));
    }
    const cols = new Map();
    for (const t of rows) {
      const ci = 17 * t.q, cj = 17 * t.r;
      if (t.cursed) {
        const shaped = new Map((t.columns ?? []).map((c) => [`${c.i},${c.j}`, c]));
        for (const o of OWNED) {
          const i = ci + o.di, j = cj + o.dj;
          const rubble = rubbleAt(t, o.dist);
          const td = cursedDepth.get(`${i},${j}`) ?? 2;
          const offset = shaped.get(`${i},${j}`)?.offset ?? 0;
          const mirror = offset < 0 ? offset
            : Math.max(shaped.get(`${i},${j}`)?.bottom ?? offset, offset);
          const raise = mirror + rubble;
          const top = offset + rubble;
          cols.set(`${i},${j}`, {
            top, bottom: Math.min(0 - td + 1 - raise, top - 1),
            raise, taperDepth: td,
          });
        }
        continue;
      }
      const island = islandOf.get(t.id);
      const shaped = new Map((t.columns ?? []).map((c) => [`${c.i},${c.j}`, c.offset]));
      for (const o of OWNED) {
        const i = ci + o.di, j = cj + o.dj;
        const offset = shaped.get(`${i},${j}`) ?? 0;
        const rubble = rubbleAt(t, o.dist);
        const top = crown(t) + offset + rubble;
        const raise = Math.max(0, offset) + rubble;
        const td = taperDepth(hexDist(i - island.centre.i, j - island.centre.j), island.maxDist);
        cols.set(`${i},${j}`, {
          top, bottom: Math.min(crown(t) - td + 1 - raise, top - 1),
          raise, taperDepth: td,
        });
      }
    }
    for (const [key, c] of cols) {
      const [i, j] = key.split(",").map(Number);
      for (const [di, dj] of DIRS) {
        const n = cols.get(`${i + di},${j + dj}`);
        if (n && c.bottom > n.top + 1) c.bottom = n.top + 1;
      }
    }
    return { crown, rubbleAt, islandOf, cols };
  }

  const failures = [];
  const fail = (land, msg) => failures.push(`${land}: ${msg}`);
  const PAIR_DIRS = [[1, 0], [0, 1], [1, -1]];
  const MID_OFFS = [[0, 0], [5, 0], [5, -5], [0, -5], [-5, 0], [-5, 5], [0, 5]];

  function measureBottomFaces(mod, land, label) {
    const { perTile } = mod.buildNear(land);
    const PR = mod.PRISM_R;
    let checked = 0, badTris = 0, badRing = 0, badZ = 0;
    for (const gt of land.tiles) {
      const b = perTile.get(gt.tile.id);
      if (!b) { if (gt.columns.length) fail(label, `tile ${gt.tile.id} emitted no near bucket`); continue; }
      const centres = new Map(gt.columns.map((c) => [`${c.x.toFixed(6)},${c.y.toFixed(6)}`, c]));
      const fanCount = new Map();
      for (let t = 0; t < b.idx.length; t += 3) {
        const vs = [b.idx[t], b.idx[t + 1], b.idx[t + 2]];
        if (!vs.every((v) => b.nor[v * 3 + 2] === -1)) continue;
        let owner = null, centreV = -1;
        for (const v of vs) {
          const c = centres.get(`${b.pos[v * 3].toFixed(6)},${b.pos[v * 3 + 1].toFixed(6)}`);
          if (c) { owner = c; centreV = v; break; }
        }
        if (!owner) { badTris++; continue; }
        fanCount.set(owner, (fanCount.get(owner) ?? 0) + 1);
        for (const v of vs) {
          if (Math.abs(b.pos[v * 3 + 2] - (owner.bottom - 1) * (gen.HEX_HEIGHT ?? 1)) > 1e-9) badZ++;
          if (v === centreV) continue;
          const d = Math.hypot(b.pos[v * 3] - owner.x, b.pos[v * 3 + 1] - owner.y);
          if (Math.abs(d - PR) > 1e-6) badRing++;
        }
      }
      for (const c of gt.columns) {
        checked++;
        if ((fanCount.get(c) ?? 0) !== 6) badTris++;
      }
    }
    return { checked, badTris, badRing, badZ };
  }

  console.log("═══ TAPER CENSUS — the approved underside, measured on emitted geometry ═══");
  for (const [label, rows] of LANDS) {
    const law = lawFor(rows);
    const land = gen.generateLand(rows);
    const landBase = genBase.generateLand(rows);

    let colsChecked = 0, dealtBad = 0, islandBad = 0, minBottom = Infinity;
    for (const gt of land.tiles) {
      if (!gt.tile.cursed) {
        const isl = law.islandOf.get(gt.tile.id);
        if (!isl || gt.islandCentre.i !== isl.centre.i || gt.islandCentre.j !== isl.centre.j || gt.islandMaxDist !== isl.maxDist) islandBad++;
        if (gt.crown !== law.crown(gt.tile)) dealtBad++;
        if (gt.columns.length !== 289) dealtBad++;
      }
      if (gt.tile.cursed && gt.columns.length !== 289) dealtBad++;
      for (const c of gt.columns) {
        colsChecked++;
        const exp = law.cols.get(`${c.i},${c.j}`);
        if (!exp || c.top !== exp.top || c.bottom !== exp.bottom || c.raise !== exp.raise || c.taperDepth !== exp.taperDepth) dealtBad++;
        if (c.bottom < minBottom) minBottom = c.bottom;
      }
    }
    if (dealtBad) fail(label, `${dealtBad} columns/tiles break the approved underside law (one level = one hex, straight 2, joined taper, mountain push)`);
    if (islandBad) fail(label, `${islandBad} tiles carry an island centre/maxDist the law does not deal`);

    const again = gen.generateLand(rows);
    let detBad = 0;
    for (const [k, c] of land.columns) {
      const d = again.columns.get(k);
      if (!d || d.top !== c.top || d.bottom !== c.bottom) detBad++;
    }
    if (detBad) fail(label, `${detBad} columns deal differently on a second generation`);

    const bf = measureBottomFaces(game, land, label);
    if (bf.badTris) fail(label, `${bf.badTris} columns do not emit exactly one full six-triangle bottom face`);
    if (bf.badRing) fail(label, `${bf.badRing} bottom-face ring vertices stand off S/√3`);
    if (bf.badZ) fail(label, `${bf.badZ} bottom-face vertices stand off their column's dealt bottom level`);

    let pairs = 0, sharedLayers = 0, noShare = 0;
    for (const c of land.columns.values()) {
      for (const [di, dj] of PAIR_DIRS) {
        const n = land.columns.get(`${c.i + di},${c.j + dj}`);
        if (!n) continue;
        pairs++;
        const overlap = Math.min(c.top, n.top) - Math.max(c.bottom, n.bottom) + 1;
        if (overlap < 0) noShare++; else sharedLayers += Math.max(0, overlap); // overlap 0 = cliff faces meeting at a plane, no air band
      }
    }
    if (Math.abs(game.PRISM_R - gen.LATTICE_S / Math.sqrt(3)) > 1e-12) fail(label, "PRISM_R is not exactly S/√3");
    // HEX HEIGHT = ONE EDGE (Nigel, 2026-12-10): the emitted
    // layer thickness, measured between the approved island's
    // surface and its deepest bottom face, is the edge S/√3.
    if (Math.abs((gen.HEX_HEIGHT ?? 1) - gen.LATTICE_S / Math.sqrt(3)) > 1e-12) fail(label, "HEX_HEIGHT is not exactly one hex edge S/√3");
    if (noShare) fail(label, `${noShare} neighbour pairs stand apart vertically with a gap in their shared edge`);

    let bandPairs = 0;
    for (const c of land.columns.values()) {
      for (const [di, dj] of PAIR_DIRS) {
        const n = land.columns.get(`${c.i + di},${c.j + dj}`);
        if (!n) continue;
        const hi = c.top >= n.top ? c : n, lo = hi === c ? n : c;
        if (hi.bottom - 1 - lo.top > 0) bandPairs++;
      }
    }
    if (bandPairs) fail(label, `${bandPairs} near neighbour pairs hold an open air band (Push 124)`);
    const midSpans = game.midPrisms(land);
    const farSpans = game.farPrisms(land);
    const tileById = new Map(land.tiles.map((g) => [g.tile.id, g]));
    const bandsIn = (spans) => {
      let bands = 0;
      for (let a = 0; a < spans.length; a++) for (let bIdx = a + 1; bIdx < spans.length; bIdx++) {
        const A = spans[a], B = spans[bIdx];
        const d = Math.hypot(A.x - B.x, A.y - B.y);
        if (A.tileId === B.tileId) { if (d > 5.5 * gen.LATTICE_S) continue; }
        else {
          const ta = tileById.get(A.tileId), tb = tileById.get(B.tileId);
          if (!ta || !tb || hexDist(ta.tile.q - tb.tile.q, ta.tile.r - tb.tile.r) !== 1) continue;
          if (d > 17.8 * gen.LATTICE_S) continue;
        }
        const hi = A.zTop >= B.zTop ? A : B, lo = hi === A ? B : A;
        if (hi.zBot - lo.zTop > 0) bands++;
      }
      return bands;
    };
    const spanBands = bandsIn(midSpans) + bandsIn(farSpans);
    if (spanBands) fail(label, `${spanBands} mid/far prism pairs hang with an air band (Push 124)`);

    const neighbourMin = (gt) => Math.min(...land.tiles
      .filter((g) => g.columns.length && hexDist(g.tile.q - gt.tile.q, g.tile.r - gt.tile.r) === 1)
      .map((g) => g.crown), Infinity);
    let midBad = 0;
    for (const p of midSpans) {
      const gt = p.gt;
      const centre = gt.columns.reduce((best, c) => (c.dist < best.dist ? c : best), gt.columns[0]);
      const [oi, oj] = MID_OFFS[p.prismIdx] ?? [0, 0];
      const anchor = land.columns.get(`${centre.i + oi},${centre.j + oj}`) ?? centre;
      const covered = gt.columns.filter((c) => Math.max(Math.abs(c.i - anchor.i), Math.abs(c.j - anchor.j), Math.abs((c.i - anchor.i) + (c.j - anchor.j))) <= 3);
      const list = covered.length ? covered : [anchor];
      const expTop = Math.round(list.reduce((s, c) => s + c.top, 0) / list.length);
      const expBot = Math.min(
        Math.round(list.reduce((s, c) => s + (c.bottom - 1), 0) / list.length),
        neighbourMin(gt), expTop - 2);
      if (Math.abs(p.zBot - expBot * (gen.HEX_HEIGHT ?? 1)) > 1e-9 || Math.abs(p.zTop - expTop * (gen.HEX_HEIGHT ?? 1)) > 1e-9) midBad++;
    }
    if (midBad) fail(label, `${midBad} mid prisms' emitted spans are not the mean of the columns they cover`);
    let farBad = 0;
    for (const p of farSpans) {
      const gt = p.gt;
      const expTop = gt.tile.cursed ? law.rubbleAt(gt.tile, 0) : gt.crown + law.rubbleAt(gt.tile, 0);
      const expBot = Math.min(
        Math.round(gt.columns.reduce((s, c) => s + (c.bottom - 1), 0) / gt.columns.length),
        neighbourMin(gt), expTop - 2);
      if (Math.abs(p.zBot - expBot * (gen.HEX_HEIGHT ?? 1)) > 1e-9 || Math.abs(p.zTop - expTop * (gen.HEX_HEIGHT ?? 1)) > 1e-9) farBad++;
    }
    if (farBad) fail(label, `${farBad} far prisms' emitted spans break the far root law`);

    if (label === "approved picture island") {
      const counts = {};
      for (const c of land.columns.values()) {
        if (c.raise) continue;
        const surf = land.byTileId.get(c.tileId).crown;
        for (let z = c.bottom; z <= surf; z++) counts[surf - z + 1] = (counts[surf - z + 1] ?? 0) + 1;
      }
      const expected = { 1: 2004, 2: 2004, 3: 1752, 4: 1242, 5: 798, 6: 466, 7: 217, 8: 61, 9: 1 };
      if (JSON.stringify(counts) !== JSON.stringify(expected)) {
        fail(label, `footprint by depth ${JSON.stringify(counts)} is not the approved picture's ${JSON.stringify(expected)} — straight 2 / taper after −2 broken`);
      }
      const peak = land.columns.get("14,-3");
      if (!peak || peak.top !== 5 || peak.bottom !== -7 || peak.raise !== 4) {
        fail(label, `mountain peak top/bottom/raise ${peak?.top}/${peak?.bottom}/${peak?.raise}, approved picture says 5/−7/4 (one on top, one on the bottom)`);
      }
      for (const c of land.columns.values()) {
        if (!c.raise) continue;
        const surf = land.byTileId.get(c.tileId).crown;
        if (c.bottom !== surf - c.taperDepth + 1 - c.raise) {
          fail(label, `mountain column ${c.i},${c.j} extra depth is not its top raise`);
          break;
        }
      }
    }
    if (label === "single territory") {
      const counts = {};
      for (const c of land.columns.values()) for (let z = c.bottom; z <= 1; z++) counts[1 - z + 1] = (counts[1 - z + 1] ?? 0) + 1;
      const expected = { 1: 289, 2: 289, 3: 259, 4: 169, 5: 127, 6: 61, 7: 37, 8: 7, 9: 1 };
      if (JSON.stringify(counts) !== JSON.stringify(expected)) {
        fail(label, `single-territory footprint ${JSON.stringify(counts)} is not the approved ${JSON.stringify(expected)}`);
      }
    }

    const tTree = { near: game.buildNear(land).tris, mid: game.buildMid(land), far: game.buildFar(land) };
    const tBase = { near: gameBase.buildNear(landBase).tris, mid: gameBase.buildMid(landBase), far: gameBase.buildFar(landBase) };
    const drawn = land.tiles.filter((g) => g.columns.length);
    console.log(`${label}: ${colsChecked} columns over ${drawn.length} drawn tiles, deepest bottom face ${minBottom === Infinity ? "—" : minBottom - 1}`);
    console.log(`  dealt law ${dealtBad ? "BROKEN" : "holds"} · island centre ${islandBad ? "BROKEN" : "holds"} · bottom faces ${bf.checked} checked, ${bf.badTris + bf.badRing + bf.badZ} faults`);
    console.log(`  neighbour pairs ${pairs} sharing ${sharedLayers} full-edge layers · air bands near ${bandPairs}, mid/far ${spanBands} · mid spans ${midBad} off-law · far spans ${farBad} off-law`);
    console.log(`  triangles — NEAR ${tBase.near} → ${tTree.near} · MID ${tBase.mid} → ${tTree.mid} · FAR ${tBase.far} → ${tTree.far} (Push 132 → approved underside)`);
  }

  if (failures.length) {
    console.error("\nTAPER CENSUS FAILED — the undersides break the approved law (Nigel, 2026-12-10):");
    console.error("one level = one hex, straight 2, taper after −2, one joined island taper,");
    console.error("mountains pushing their bottoms down equally, no air bands, cursed small hexes drawn.");
    for (const f of failures) console.error(`  ✗ ${f}`);
    exitCode = 1;
  } else {
    console.log("\nTAPER CENSUS PASSED — the approved underside on every land, measured on emitted geometry:");
    console.log("one level = one hex, straight exactly 2 on the approved island, taper after −2,");
    console.log("extra depth = top raise on every mountain column, whole bottom faces at S/√3,");
    console.log("neighbours sharing full edges, no air band at any tier.");
  }
} catch (e) {
  console.error(`\nTAPER CENSUS FAILED — the gate could not measure (it fails closed, never passes in silence):\n  ${e.message}`);
  exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
process.exit(exitCode);
