// census-voxel-undersides — the see-through measurement for
// the v0.8 3D seat's voxel land (Nigel, 2026-12-06, over the
// close top-down render: "empty spaces... triangle made out
// of hexs that have no columns at all" — and, on the Keeper's
// reading of the same frame, light slots between the terrace
// slabs and plates floating at the rim).
//
// Two mechanisms are measured on the land DATA and on the
// game's own mask test, before (git 67ccf45, the edge-to-edge
// tip) and after (the working tree):
//
//  (a) AIR BANDS — a column's depth is dealt shallow
//      (voxelGen: bottom = top − depth, depth ≈ 3–9), so
//      where a neighbour's top sits below this column's
//      bottom − 1, the band of levels between the lower top
//      and the higher underside holds no prism on either
//      footprint: open air you can see through at every big
//      step, and under every plate at the land's rim.
//  (b) PHANTOM SUPPRESSIONS — side faces of a drawn column
//      that the NEAR mask test (VoxelLand3D buildChunk)
//      suppresses because a CURSED tile's column "covers"
//      them, although cursed tiles are never drawn. Counted
//      by running the mask test itself over every column,
//      level and side, and naming the suppressor's tile.
//  (c) ORPHAN POINTS (supplementary) — lattice points at
//      tile junctions that no tile's patch owns (patch =
//      hexDist ≤ 5, centres 11 steps apart): positions with
//      no column at all, ringed by drawn columns of two or
//      more tiles. Measured, not fixed here — ownership
//      completion is the border-patch line's build.
//
// Triangle counts per tier come from the game's own builders
// lifted verbatim (Bucket, addPrism, addStretchedPrism,
// buildMidTile, addWaterPrism, prismMatter, and the FAR
// tier's own addStretchedPrism line), run over the same
// lands the tiers census uses: the probe island (37 tiles,
// the 7 clean at its heart), a 19-tile all-clean island, and
// the Nigel-shaped 680-tile land (69 clean).
// Run: node scripts/census-voxel-undersides.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const scratch = mkdtempSync(join(process.env.HOME, "workspace/census-undersides-"));
const esbuild = join(root, "node_modules/.bin/esbuild");
const BASE = "67ccf45";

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
function harnessFrom(fileText, genLabel) {
  const prismHead = lift(fileText, "const PRISM_R", "/* ── merged-geometry buckets", "prism head");
  const matter = lift(fileText, "const MATTER", "function hashStr", "matter");
  const sideDirs = lift(fileText, "const SIDE_DIRS", "function addPrism", "side dirs")
    .replace(/[\s\S]*?(const SIDE_DIRS)/, "$1");
  const bucket = lift(fileText, "class Bucket", "/** One unit prism", "bucket");
  const addPrism = lift(fileText, "function addPrism", "/** A prism stretched", "addPrism");
  const stretched = lift(fileText, "function addStretchedPrism", "/* ── geometry merge", "stretched");
  const prismMatter = lift(fileText, "function prismMatter", "const LATTICE_DIRS", "prism matter");
  const latticeDirsLine = fileText.match(/const LATTICE_DIRS = .*/)[0];
  const midTile = lift(fileText, "function buildMidTile", "function addWaterPrism", "mid tile");
  const water = lift(fileText, "function addWaterPrism", "/* props access", "water");
  const farStart = fileText.indexOf("addStretchedPrism(bucketFor(skin), gt.cx");
  if (farStart < 0) throw new Error("lift far line: marker not found");
  const farEnd = fileText.indexOf("]);", farStart);
  const farStmt = fileText.slice(farStart, farEnd + 3);
  return `
import { hash3, LATTICE_S } from "./${genLabel}.mjs";
import * as __gen from "./${genLabel}.mjs";
const LAND_FLOOR: number = (__gen as any).LAND_FLOOR ?? -6;
const cursedShadowFor: any = (__gen as any).cursedShadowFor ?? (() => undefined);
${prismHead}
${matter}
${sideDirs}
${bucket}
${addPrism}
${stretched}
${water}
${prismMatter}
${latticeDirsLine}
${midTile}
function farPrism(bucketFor: any, gt: any, skin: any) {
  const def = MATTER[skin as keyof typeof MATTER];
  ${farStmt}
}
function farSkin(t: any): string {
  return t.building ? "pad"
    : t.element === "root" ? "grass" : t.element === "stone" ? "rock" : t.element === "sky" ? "skyrock" : t.element === "tide" ? "wetrock" : t.element === "fire" ? "clay" : "dirt";
}
/* buildChunk's NEAR loop, prisms and water only, isDark=false —
   the same shell rule, the same mask, the same buckets */
function buildNear(land: any): number {
  const buckets = new Map<string, Bucket>();
  const bucketFor = (s: string) => { let b = buckets.get(s); if (!b) { b = new Bucket(); buckets.set(s, b); } return b; };
  const waterBucket = new Bucket();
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
    if (gt.tile.cursed) continue;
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
  }
  let tris = waterBucket.idx.length / 3;
  for (const b of buckets.values()) tris += b.idx.length / 3;
  return tris;
}
function buildMid(land: any): number {
  let tris = 0;
  for (const gt of land.tiles) {
    if (gt.tile.cursed) continue;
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
    if (gt.tile.cursed) continue;
    farPrism(bucketFor, gt, farSkin(gt.tile));
  }
  let tris = 0;
  for (const b of buckets.values()) tris += b.idx.length / 3;
  return tris;
}
/* the emitted spans of the stretched tiers, read back out of
   the game's own buckets: one fresh bucket per prism, the
   centre from its first vertex, the span from its z range.
   A stretched prism's material fills [zBot, zTop] exactly. */
function spanOf(b: Bucket) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 2; i < b.pos.length; i += 3) { if (b.pos[i] < lo) lo = b.pos[i]; if (b.pos[i] > hi) hi = b.pos[i]; }
  return { x: b.pos[0], y: b.pos[1], zBot: lo, zTop: hi };
}
function midSpansRec(land: any) {
  const out: any[] = [];
  for (const gt of land.tiles) {
    if (gt.tile.cursed) continue;
    const mine: Bucket[] = [];
    const bucketFor = () => { const b = new Bucket(); mine.push(b); return b; };
    buildMidTile(land, gt, false, bucketFor, new Bucket());
    for (const b of mine) if (b.v >= 7) out.push({ tile: gt.tile.id, q: gt.tile.q, r: gt.tile.r, ...spanOf(b) });
  }
  return out;
}
function farSpans(land: any) {
  const out: any[] = [];
  for (const gt of land.tiles) {
    if (gt.tile.cursed) continue;
    const b = new Bucket();
    farPrism(() => b, gt, farSkin(gt.tile));
    out.push({ tile: gt.tile.id, q: gt.tile.q, r: gt.tile.r, ...spanOf(b) });
  }
  return out;
}
export { buildNear, buildMid, buildFar, midSpansRec, farSpans, PRISM_R };
`;
}

const genBeforeSrc = execFileSync("git", ["show", `${BASE}:client/src/voxelGen.ts`], { encoding: "utf8" });
const genAfterSrc = readFileSync(join(root, "client/src/voxelGen.ts"), "utf8");
const landBeforeSrc = execFileSync("git", ["show", `${BASE}:client/src/VoxelLand3D.tsx`], { encoding: "utf8" });
const landAfterSrc = readFileSync(join(root, "client/src/VoxelLand3D.tsx"), "utf8");

writeFileSync(join(scratch, "gen-before.ts"), genBeforeSrc);
writeFileSync(join(scratch, "gen-after.ts"), genAfterSrc);
execFileSync(esbuild, [join(scratch, "gen-before.ts"), "--bundle", "--format=esm", `--outfile=${join(scratch, "gen-before.mjs")}`], { stdio: "pipe" });
execFileSync(esbuild, [join(scratch, "gen-after.ts"), "--bundle", "--format=esm", `--outfile=${join(scratch, "gen-after.mjs")}`], { stdio: "pipe" });
const genBefore = await import(join(scratch, "gen-before.mjs"));
const genAfter = await import(join(scratch, "gen-after.mjs"));
const hBefore = await bundleTs(harnessFrom(landBeforeSrc, "gen-before"), "harness-before");
const hAfter = await bundleTs(harnessFrom(landAfterSrc, "gen-after"), "harness-after");

/* ── lands (the tiers census's own fixtures) ───────────────── */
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
const islandTiles = [];
{ let id = 1; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) { if (hexDist(q, r) > 2) continue; islandTiles.push(tileRow(id++, q, r, false, 5)); } }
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

/* ── the underside census, on the land data + the mask test ── */
const PAIR_DIRS = [[1, 0], [0, 1], [1, -1]]; // each unordered pair once
const SIDE_DIRS = [[0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0]];
const ALL_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
function underside(land, PRISM_R) {
  const cols = land.columns;
  let minBottom = Infinity, maxTop = -Infinity;
  for (const c of cols.values()) { if (c.bottom < minBottom) minBottom = c.bottom; if (c.top > maxTop) maxTop = c.top; }
  // (a) air bands between drawn neighbours
  let pairs = 0, bandPairs = 0, bandLevels = 0, bandArea = 0, maxBand = 0;
  for (const c of cols.values()) {
    for (const [di, dj] of PAIR_DIRS) {
      const n = cols.get(`${c.i + di},${c.j + dj}`);
      if (!n) continue;
      pairs++;
      const hi = c.top >= n.top ? c : n, lo = hi === c ? n : c;
      const band = hi.bottom - 1 - lo.top; // levels of open air under the higher column, above the lower top
      if (band > 0) { bandPairs++; bandLevels += band; bandArea += band * PRISM_R; if (band > maxBand) maxBand = band; }
    }
  }
  // (b) the mask test itself, naming the suppressor
  const cursedIds = new Set(land.tiles.filter((g) => g.tile.cursed).map((g) => g.tile.id));
  let suppressed = 0, phantom = 0, drawnFacingAbsent = 0;
  for (const c of cols.values()) {
    for (let z = c.bottom; z <= c.top; z++) {
      for (let k = 0; k < 6; k++) {
        const [di, dj] = SIDE_DIRS[k];
        const n = cols.get(`${c.i + di},${c.j + dj}`);
        if (!n) { drawnFacingAbsent++; continue; }
        if (n.top < z || n.bottom > z) continue; // face drawn
        suppressed++;
        if (cursedIds.has(n.tileId)) phantom++;
      }
    }
  }
  // (c) orphan junction points: no column, no owning patch
  // (nearest tile centre more than PATCH_RADIUS steps away),
  // yet ringed by drawn columns of at least two tiles
  const centres = land.tiles.map((g) => [11 * g.tile.q, 11 * g.tile.r]);
  const seen = new Set();
  let orphans = 0;
  for (const c of cols.values()) {
    for (const [di, dj] of ALL_DIRS) {
      const pi = c.i + di, pj = c.j + dj, key = `${pi},${pj}`;
      if (cols.has(key) || seen.has(key)) continue;
      seen.add(key);
      let minD = Infinity;
      for (const [ci, cj] of centres) {
        const d = (Math.abs(pi - ci) + Math.abs(pj - cj) + Math.abs((pi - ci) + (pj - cj))) / 2;
        if (d < minD) minD = d;
      }
      if (minD <= 5) continue; // inside some tile's patch (a cursed tile's, if columnless)
      const tilesTouching = new Set();
      for (const [ei, ej] of ALL_DIRS) {
        const m = cols.get(`${pi + ei},${pj + ej}`);
        if (m) tilesTouching.add(m.tileId);
      }
      if (tilesTouching.size >= 2) orphans++;
    }
  }
  const bottomValues = new Set();
  for (const c of cols.values()) bottomValues.add(c.bottom);
  return { columns: cols.size, minBottom, maxTop, pairs, bandPairs, bandLevels, bandArea, maxBand, suppressed, phantom, drawnFacingAbsent, orphans, distinctBottoms: bottomValues.size };
}

/* air bands between the stretched tiers' emitted prisms:
   a stretched prism fills [zBot, zTop] exactly, so the band
   over a lower neighbour is the higher prism's zBot minus
   the lower prism's zTop, wherever that is positive */
function stretchedBands(spans, sideWidth, S, farMode) {
  let pairs = 0, bandPairs = 0, bandArea = 0, worst = 0;
  for (let a = 0; a < spans.length; a++) for (let b = a + 1; b < spans.length; b++) {
    const A = spans[a], B = spans[b];
    const d = Math.hypot(A.x - B.x, A.y - B.y);
    if (A.tile === B.tile) { if (farMode || d > 3.5 * S) continue; }
    else {
      if (hexDist(A.q - B.q, A.r - B.r) !== 1) continue;
      if (!farMode && d > 5.5 * S) continue;
    }
    pairs++;
    const hi = A.zTop >= B.zTop ? A : B, lo = hi === A ? B : A;
    const band = hi.zBot - lo.zTop;
    if (band > 0) { bandPairs++; bandArea += band * sideWidth; if (band > worst) worst = band; }
  }
  return { pairs, bandPairs, bandArea, worst };
}

function report(gen, harness, label) {
  const probe = gen.generateLand(probeTiles);
  const island = gen.generateLand(islandTiles);
  const nigel = gen.generateLand(nigelTiles);
  console.log(`── ${label} ──`);
  for (const [name, land] of [["probe island", probe], ["Nigel-shaped land", nigel]]) {
    const u = underside(land, harness.PRISM_R);
    console.log(`${name}: ${u.columns} columns, bottoms reach ${u.minBottom} (${u.distinctBottoms === 1 ? "one shared floor" : `${u.distinctBottoms} distinct bottom levels — a ragged underside`}), tops to ${u.maxTop}`);
    console.log(`  (a) NEAR neighbour pairs ${u.pairs}: with an open air band under the higher column ${u.bandPairs} — ${u.bandLevels} band-levels, ${u.bandArea.toFixed(2)} wu² of open band, worst band ${u.maxBand} levels`);
    console.log(`  (b) side faces suppressed by the mask ${u.suppressed}: of those, suppressed by a CURSED tile's phantom column ${u.phantom} (faces drawn toward absent neighbours: ${u.drawnFacingAbsent})`);
    console.log(`  (c) orphan junction points with no column at all: ${u.orphans}`);
  }
  const S = gen.LATTICE_S;
  for (const [name, land] of [["19-tile island", island], ["Nigel-shaped land", nigel]]) {
    const mid = stretchedBands(harness.midSpansRec(land), harness.PRISM_R * 3.05, S, false);
    const far = stretchedBands(harness.farSpans(land), harness.PRISM_R * 5.9, S, true);
    console.log(`${name}: MID prism pairs ${mid.pairs}: hanging with an air band ${mid.bandPairs} (${mid.bandArea.toFixed(2)} wu², worst ${mid.worst.toFixed(2)} levels) · FAR tile pairs ${far.pairs}: hanging ${far.bandPairs} (${far.bandArea.toFixed(2)} wu², worst ${far.worst.toFixed(2)} levels)`);
  }
  const tProbeNear = harness.buildNear(probe);
  const tNigelNear = harness.buildNear(nigel);
  const tIslandMid = harness.buildMid(island), tIslandFar = harness.buildFar(island);
  const tNigelMid = harness.buildMid(nigel), tNigelFar = harness.buildFar(nigel);
  console.log(`  triangles — NEAR: probe ${tProbeNear}, Nigel land ${tNigelNear} · MID: island ${tIslandMid}, Nigel land ${tNigelMid} · FAR: island ${tIslandFar}, Nigel land ${tNigelFar}`);
  return { probe, nigel };
}

console.log(`═══ BEFORE — ${BASE} (the edge-to-edge tip) ═══`);
report(genBefore, hBefore, "before");
console.log(`═══ AFTER — the working tree ═══`);
report(genAfter, hAfter, "after");
