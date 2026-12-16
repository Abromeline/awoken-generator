// hex-census — the build gate for the Awokin hex law
// (Nigel, 2026-12-06): on the Awokin lattice (neighbour
// bearings 0°+60k°), every hex prism is drawn with corners
// at 30°+60k° and radius exactly S/√3, so neighbours share
// FULL EDGES — never point-to-point, never jittered. And the
// proof law that rides with it: hex work is proven by
// measuring the EMITTED geometry, never the construction
// constants. This gate is that proof, wired into prepush so
// a mis-drawn hex fails the build itself.
//
// What it does: lifts the prism head (PRISM_R and the corner
// table), the geometry bucket, addPrism, addLayeredPrism,
// the near tier's own seat/radius lines, buildMidTile and
// addWaterPrism VERBATIM out of this tree's
// client/src/VoxelLand3D.tsx, runs them over lands from the
// real generator (voxelGen.generateLand), and measures the
// emitted top-face geometry: for every pair of neighbouring
// prisms, the signed face gap along the line joining their
// centres (negative = overlap, zero = one shared face plane:
// edge-to-edge, positive = void), and whether the common
// corner of each triple of columns is covered by the three
// emitted hexagons or stands in a void (the "triangles
// between hexes").
//
// What it ASSERTS (the law as ruled): the NEAR tier — every
// neighbour pair shares a full edge and every triple-junction
// corner is covered, on both the probe island and a full
// Nigel-shaped land. Any violation exits non-zero.
//
// What it only REPORTS: the MID tier (a measured cross-border
// trench) and the FAR tier (prisms standing apart) — both
// stand as measured and await Nigel's ruling. The gate
// encodes the law as ruled, not as wished, so it never fails
// on them.
//
// A gate that cannot measure must fail closed: if a lift
// marker is missing or the harness will not build, this
// script exits non-zero rather than pass in silence.
//
// Run: node scripts/hex-census.mjs   (also a prepush stage)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const scratch = mkdtempSync(join(process.env.HOME, "workspace/hex-census-"));
const esbuild = join(root, "node_modules/.bin/esbuild");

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

  const gen = await bundleTs(readFileSync(join(root, "client/src/voxelGen.ts"), "utf8"), "voxelGen");

  /* ── verbatim lifts out of this tree's VoxelLand3D.tsx ── */
  function lift(text, fromMarker, toMarker, label) {
    const a = text.indexOf(fromMarker);
    if (a < 0) throw new Error(`lift ${label}: start marker not found: ${fromMarker}`);
    const b = text.indexOf(toMarker, a);
    if (b < 0) throw new Error(`lift ${label}: end marker not found: ${toMarker}`);
    return text.slice(a, b).trimEnd();
  }
  function harnessFrom(fileText) {
    const prismHead = lift(fileText, "const PRISM_R", "/* ── merged-geometry buckets", "prism head");
    const matter = lift(fileText, "const MATTER", "function hashStr", "matter");
    const sideDirs = lift(fileText, "const SIDE_DIRS", "function addPrism", "side dirs")
      .replace(/[\s\S]*?(const SIDE_DIRS)/, "$1");
    const bucket = lift(fileText, "class Bucket", "/** One unit prism", "bucket");
    const addPrism = lift(fileText, "function addPrism", "/** A prism drawn hex layer", "addPrism");
    const stretched = lift(fileText, "function addLayeredPrism", "/* ── geometry merge", "layered");
    const seatSpan = lift(fileText, "const drawCol", "for (let z = col.bottom", "seat span");
    const midTile = lift(fileText, "function buildMidTile", "function addWaterPrism", "mid tile");
    const water = lift(fileText, "function addWaterPrism", "/* props access", "water");
    return `
import { hash3, LATTICE_S, HEX_HEIGHT, hexZ, cursedShadowFor } from "./voxelGen.mjs";
${prismHead}
${matter}
${sideDirs}
${bucket}
${addPrism}
${stretched}
${water}
function seatOf(col: any, isDark: boolean, colSlope: (c: any) => number) {
${seatSpan}
  return { cx, cy, rad };
}
${midTile}
export { seatOf, addPrism, addLayeredPrism, buildMidTile, Bucket, PRISM_R, TILE_PRISM_R, MID_PRISM_R, MATTER };
`;
  }

  const treeText = readFileSync(join(root, "client/src/VoxelLand3D.tsx"), "utf8");
  writeFileSync(join(scratch, "voxelGen.ts"), readFileSync(join(root, "client/src/voxelGen.ts"), "utf8"));
  execFileSync(esbuild, [join(scratch, "voxelGen.ts"), "--bundle", "--format=esm", `--outfile=${join(scratch, "voxelGen.mjs")}`], { stdio: "pipe" });
  const game = await bundleTs(harnessFrom(treeText), "harness");

  /* ── lands ────────────────────────────────────────────── */
  const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
  function tileRow(id, q, r, cursed, seedSalt = 0) {
    return {
      id, q, r, element: "root", cursed, spark: false, building: null,
      height: cursed ? 0 : 3 + ((q * 7 + r * 13 + seedSalt) % 3),
      attunePoints: 0, attuneElement: null, mix: null, traysSealed: cursed ? 0 : 2,
    };
  }
  // the probe's island: hex radius 3, the 7 at its heart clean
  const probeTiles = [];
  { let id = 1; for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) { if (hexDist(q, r) > 3) continue; probeTiles.push(tileRow(id++, q, r, hexDist(q, r) > 1)); } }
  const probeLand = gen.generateLand(probeTiles);
  // a 19-tile all-clean island for the mid and far grains
  const islandTiles = [];
  { let id = 1; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) { if (hexDist(q, r) > 2) continue; islandTiles.push(tileRow(id++, q, r, false, 5)); } }
  const islandLand = gen.generateLand(islandTiles);
  // the Nigel-shaped land (the starfield census's own recipe):
  // a 680-tile spiral, 69 clean at and around the heart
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

  /* ── geometry instruments ─────────────────────────────── */
  function ringOf(bucket) {
    const p = bucket.pos; // vert 0 = centre, verts 1..6 = the ring
    const ring = [];
    for (let k = 1; k <= 6; k++) ring.push([p[k * 3], p[k * 3 + 1]]);
    return { c: [p[0], p[1]], ring };
  }
  function support(ring, c, ux, uy) {
    let m = -Infinity;
    for (const [x, y] of ring) m = Math.max(m, (x - c[0]) * ux + (y - c[1]) * uy);
    return m;
  }
  function segDist(p1, p2, p3, p4) {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const ptSeg = (p, a, b) => {
      const vx = b[0] - a[0], vy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy || 1)));
      return d(p, [a[0] + t * vx, a[1] + t * vy]);
    };
    const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const inter = (a, b, c, dd) => {
      const o1 = orient(a, b, c), o2 = orient(a, b, dd), o3 = orient(c, dd, a), o4 = orient(c, dd, b);
      return (o1 > 0) !== (o2 > 0) && (o3 > 0) !== (o4 > 0);
    };
    if (inter(p1, p2, p3, p4)) return 0;
    return Math.min(ptSeg(p1, p3, p4), ptSeg(p2, p3, p4), ptSeg(p3, p1, p2), ptSeg(p4, p1, p2));
  }
  function polyDist(A, B) {
    let m = Infinity;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
      m = Math.min(m, segDist(A[i], A[(i + 1) % 6], B[j], B[(j + 1) % 6]));
      if (m === 0) return 0;
    }
    return m;
  }
  function pointInPoly(pt, ring) {
    // convex hexagon: the point is inside iff it is on the same
    // side of every edge as the centroid
    let cx = 0, cy = 0;
    for (const [x, y] of ring) { cx += x / 6; cy += y / 6; }
    for (let k = 0; k < 6; k++) {
      const a = ring[k], b = ring[(k + 1) % 6];
      const sP = (b[0] - a[0]) * (pt[1] - a[1]) - (b[1] - a[1]) * (pt[0] - a[0]);
      const sC = (b[0] - a[0]) * (cy - a[1]) - (b[1] - a[1]) * (cx - a[0]);
      if (sP * sC < 0) return false;
    }
    return true;
  }
  function pointPolyDist(pt, ring) {
    if (pointInPoly(pt, ring)) return 0;
    let m = Infinity;
    for (let k = 0; k < 6; k++) {
      const a = ring[k], b = ring[(k + 1) % 6];
      const vx = b[0] - a[0], vy = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((pt[0] - a[0]) * vx + (pt[1] - a[1]) * vy) / (vx * vx + vy * vy || 1)));
      m = Math.min(m, Math.hypot(pt[0] - (a[0] + t * vx), pt[1] - (a[1] + t * vy)));
    }
    return m;
  }
  // the signed face gap along the line joining two prisms'
  // centres, from their emitted rings: <0 overlap, 0 shared
  // face plane, >0 void
  function faceGap(A, B) {
    const dx = B.c[0] - A.c[0], dy = B.c[1] - A.c[1];
    const dist = Math.hypot(dx, dy);
    const ux = dx / dist, uy = dy / dist;
    return { dist, gap: dist - (support(A.ring, A.c, ux, uy) + support(B.ring, B.c, -ux, -uy)) };
  }

  /* ── NEAR: every column's own seat/radius lines feed the
        game's own prism builder; neighbours are the lattice's ── */
  function measureNear(mod, land, label) {
    const { seatOf, addPrism, Bucket, PRISM_R } = mod;
    const emitted = new Map(); // "i,j" -> {c, ring, seat}
    let duplicates = 0, badCounts = 0;
    for (const gt of land.tiles) {
      if (!gt.tile.cursed && gt.columns.length !== 289) badCounts++;
      for (const col of gt.columns) {
        if (emitted.has(`${col.i},${col.j}`)) duplicates++;
        const { cx, cy, rad } = seatOf(col, false, () => 0);
        const topB = new Bucket(), sideB = new Bucket();
        addPrism(topB, sideB, cx, cy, col.top, rad, 3.0, 0, true, false);
        emitted.set(`${col.i},${col.j}`, { ...ringOf(topB), seat: [col.x, col.y] });
      }
    }
    let pairs = 0, shared = 0, overlap = 0, voidPairs = 0;
    let worstGap = -Infinity, worstOverlap = 0, gapSum = 0;
    for (const [key, A] of emitted) {
      const [i, j] = key.split(",").map(Number);
      for (const [di, dj] of [[1, 0], [0, 1], [1, -1]]) { // each unordered pair once
        const B = emitted.get(`${i + di},${j + dj}`);
        if (!B) continue;
        pairs++;
        const { gap } = faceGap(A, B);
        gapSum += gap;
        if (Math.abs(gap) < 1e-9) shared++;
        else if (gap < 0) { overlap++; if (-gap > worstOverlap) worstOverlap = -gap; }
        else { voidPairs++; if (gap > worstGap) worstGap = gap; }
      }
    }
    // triple junctions: the common corner of three mutually
    // neighbouring columns (the circumcentre of their lattice
    // seats = their centroid) — covered, or standing in a void?
    let triples = 0, uncovered = 0, worstVoid = 0;
    for (const [key, A] of emitted) {
      const [i, j] = key.split(",").map(Number);
      for (const [[d1x, d1y], [d2x, d2y]] of [[[1, 0], [1, -1]], [[1, -1], [0, -1]], [[0, -1], [-1, 0]], [[-1, 0], [-1, 1]], [[-1, 1], [0, 1]], [[0, 1], [1, 0]]]) {
        const B = emitted.get(`${i + d1x},${j + d1y}`);
        const C = emitted.get(`${i + d2x},${j + d2y}`);
        if (!B || !C) continue;
        triples++;
        const V = [(A.seat[0] + B.seat[0] + C.seat[0]) / 3, (A.seat[1] + B.seat[1] + C.seat[1]) / 3];
        const dMin = Math.min(pointPolyDist(V, A.ring), pointPolyDist(V, B.ring), pointPolyDist(V, C.ring));
        if (dMin > 1e-9) { uncovered++; if (dMin > worstVoid) worstVoid = dMin; }
      }
    }
    console.log(`${label}: ${emitted.size} columns emitted (PRISM_R = S/√3 = ${PRISM_R})`);
    console.log(`  neighbour pairs ${pairs}: edge-to-edge ${shared}, overlapping ${overlap} (worst ${worstOverlap.toFixed(4)} wu), void ${voidPairs} (worst gap ${worstGap === -Infinity ? "—" : worstGap.toFixed(4)} wu), mean gap ${(gapSum / pairs).toFixed(4)} wu`);
    console.log(`  triple junctions ${triples}: corner covered ${triples - uncovered}, corner standing in a void ${uncovered} (worst void reach ${worstVoid.toFixed(4)} wu)`);
    return { cols: emitted.size, duplicates, badCounts, pairs, shared, overlap, voidPairs, worstGap, worstOverlap, triples, uncovered, worstVoid };
  }

  /* ── MID: the game's own buildMidTile, one fresh bucket per
        prism so each emitted top ring can be measured ── */
  function measureMid(mod, land, label) {
    const { buildMidTile, Bucket } = mod;
    const S = gen.LATTICE_S;
    const prisms = []; // {tileId, q, r, c, ring}
    for (const gt of land.tiles) {
      const mine = [];
      const bucketFor = () => { const b = new Bucket(); mine.push(b); return b; };
      buildMidTile(land, gt, false, bucketFor, new Bucket());
      for (const b of mine) if (b.v >= 7) prisms.push({ tile: gt.tile.id, q: gt.tile.q, r: gt.tile.r, ...ringOf(b) });
    }
    // within a tile, the anchors stand 5 lattice steps apart;
    // only those pairs are neighbours at this grain
    let within = 0, withinShared = 0, withinOverlap = 0, withinVoid = 0, withinWorstGap = 0, withinWorstOverlap = 0;
    for (let a = 0; a < prisms.length; a++) for (let b = a + 1; b < prisms.length; b++) {
      const A = prisms[a], B = prisms[b];
      if (A.tile !== B.tile) continue;
      const { dist, gap } = faceGap(A, B);
      if (dist > 5.5 * S) continue;
      within++;
      if (Math.abs(gap) < 1e-9) withinShared++; else if (gap < 0) { withinOverlap++; withinWorstOverlap = Math.max(withinWorstOverlap, -gap); }
      else { withinVoid++; withinWorstGap = Math.max(withinWorstGap, gap); }
    }
    // across a border: for each pair of neighbouring tiles, the
    // narrowest true surface-to-surface distance between their
    // prisms — the trench's width, where one stands open
    const trench = new Map(); // "tileA|tileB" -> min polyDist
    for (let a = 0; a < prisms.length; a++) for (let b = a + 1; b < prisms.length; b++) {
      const A = prisms[a], B = prisms[b];
      if (A.tile === B.tile || hexDist(A.q - B.q, A.r - B.r) !== 1) continue;
      const { dist } = faceGap(A, B);
      if (dist > 8.5 * S) continue;
      const key = `${Math.min(A.tile, B.tile)}|${Math.max(A.tile, B.tile)}`;
      const pd = polyDist(A.ring, B.ring);
      if (!trench.has(key) || pd < trench.get(key)) trench.set(key, pd);
    }
    let openTrenches = 0, trenchMin = Infinity, trenchMax = 0;
    for (const pd of trench.values()) {
      if (pd > 1e-9) { openTrenches++; trenchMin = Math.min(trenchMin, pd); trenchMax = Math.max(trenchMax, pd); }
    }
    console.log(`${label}: ${prisms.length} mid prisms over ${land.tiles.length} tiles (same slight overlap; anchors 5 fine steps apart)`);
    console.log(`  within a tile: ${within} neighbour pairs — edge-to-edge ${withinShared}, overlapping ${withinOverlap} (worst ${withinWorstOverlap.toFixed(4)} wu), void ${withinVoid} (worst ${withinWorstGap.toFixed(4)} wu)`);
    console.log(`  across tile borders: ${trench.size} tile adjacencies — trench open on ${openTrenches} (narrowest ${openTrenches ? trenchMin.toFixed(4) : "—"} wu, widest ${openTrenches ? trenchMax.toFixed(4) : "—"} wu), closed on ${trench.size - openTrenches}`);
    return { prisms: prisms.length, within, withinOverlap, adjacencies: trench.size, openTrenches, trenchMax };
  }

  /* ── FAR: the game's own far line — one layered prism per
        tile at the tile's centre ── */
  function measureFar(mod, land, label) {
    const { addLayeredPrism, Bucket, PRISM_R, TILE_PRISM_R } = mod;
    const prisms = [];
    for (const gt of land.tiles) {
      const b = new Bucket();
      addLayeredPrism(b, gt.cx, gt.cy, gt.crown, gt.crown - (4 + Math.round(gt.crown / 3)), TILE_PRISM_R, 3.0, [1, 1, 1], [0.8, 0.8, 0.8]);
      prisms.push({ tile: gt.tile.id, q: gt.tile.q, r: gt.tile.r, ...ringOf(b) });
    }
    let pairs = 0, shared = 0, overlap = 0, voidPairs = 0, worstGap = 0;
    for (let a = 0; a < prisms.length; a++) for (let b = a + 1; b < prisms.length; b++) {
      const A = prisms[a], B = prisms[b];
      if (hexDist(A.q - B.q, A.r - B.r) !== 1) continue;
      pairs++;
      const { gap } = faceGap(A, B);
      if (Math.abs(gap) < 1e-9) shared++; else if (gap < 0) overlap++; else { voidPairs++; worstGap = Math.max(worstGap, gap); }
    }
    console.log(`${label}: ${prisms.length} far prisms (old world radius ${TILE_PRISM_R.toFixed(4)} wu; exact tiling at the tile spacing would be PRISM_R × 17 = ${(PRISM_R * 17).toFixed(4)} wu)`);
    console.log(`  neighbouring tiles: ${pairs} pairs — edge-to-edge ${shared}, overlapping ${overlap}, standing apart ${voidPairs} (face-to-face gap ${worstGap.toFixed(4)} wu)`);
    return { pairs, shared, voidPairs, worstGap };
  }

  /* ── the gate ─────────────────────────────────────────── */
  console.log("═══ HEX CENSUS — the near tier's law, measured on emitted geometry ═══");
  const nProbe = measureNear(game, probeLand, "NEAR · probe island");
  const nFull = measureNear(game, nigelLand, "NEAR · Nigel-shaped land (680 tiles)");
  console.log("─── reported, not asserted (rulings pending) ───");
  measureMid(game, islandLand, "MID · 19-tile clean island");
  measureFar(game, islandLand, "FAR · 19-tile clean island");
  console.log("  MID's cross-border trench and FAR's stand-apart stand as measured;");
  console.log("  both await Nigel's ruling, so this gate does not fail on them.");

  const failures = [];
  for (const [label, res] of [["NEAR · probe island", nProbe], ["NEAR · Nigel-shaped land", nFull]]) {
    if (res.duplicates) failures.push(`${label}: ${res.duplicates} lattice points emitted more than once`);
    if (res.badCounts) failures.push(`${label}: ${res.badCounts} clean tiles do not own exactly 289 columns`);
    if (res.pairs === 0) failures.push(`${label}: no neighbour pairs measured — the gate measured nothing`);
    if (res.shared !== res.pairs) {
      failures.push(`${label}: ${res.pairs - res.shared} of ${res.pairs} neighbour pairs do NOT share a full edge ` +
        `(void ${res.voidPairs}, worst gap ${res.worstGap === -Infinity ? "—" : res.worstGap.toFixed(4)} wu; ` +
        `overlapping ${res.overlap}, worst ${res.worstOverlap.toFixed(4)} wu)`);
    }
    if (res.uncovered !== 0) {
      failures.push(`${label}: ${res.uncovered} of ${res.triples} triple-junction corners stand uncovered ` +
        `(worst void reach ${res.worstVoid.toFixed(4)} wu) — the triangles between hexes`);
    }
  }
  if (failures.length) {
    console.error("\nHEX CENSUS FAILED — the near tier's emitted hexes break the tiling law (Nigel, 2026-12-06):");
    console.error("hexes are drawn corners at 30°+60k°, radius exactly S/√3, neighbours sharing full edges.");
    for (const f of failures) console.error(`  ✗ ${f}`);
    exitCode = 1;
  } else {
    console.log("\nHEX CENSUS PASSED — every near-tier neighbour pair shares a full edge and every");
    console.log("triple-junction corner is covered, on both lands, measured on emitted geometry.");
  }
} catch (e) {
  console.error(`\nHEX CENSUS FAILED — the gate could not measure (it fails closed, never passes in silence):\n  ${e.message}`);
  exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
process.exit(exitCode);
