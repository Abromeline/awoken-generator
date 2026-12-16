// census-voxel-chunked-land — smooth-running Build 1
// (2026-12-11, from the audit of Push 142): the chunked land
// mesh, reframed. The audit measured two faults together:
// (1) the dirty check omitted a tile's shaped columns,
// founding flag, lake level, plane and address, so a brick
// dug or placed, an erosion fall, a founding column, a lake
// change and a floating isle's move queued NO mesh rebuild
// and the land stood stale; (2) had it fired, the six-hex
// chunk span would have rebuilt 60 of Nigel's 69 clean
// tiles (284k triangles) for one brick. This census proves
// the fix on emitted geometry, before against after:
// BEFORE is Push 142 (e4bcd82) lifted verbatim, AFTER is
// this tree — tileStructKey sees every change the mesh
// reads, updateLand regenerates only the changed tile and
// its neighbours and lands on exactly generateLand's
// columns, only the tiles whose emitted matter moved
// rebuild (one tile for an interior brick, that tile and
// the neighbour it touches for a rim brick), the whole
// land's emitted triangles are unchanged, a tile build
// slices against its deadline with the standing mesh up
// until the swap, and the tap hit-mesh rewrites a changed
// tile's block in place instead of rebuilding whole.
// Fixture: the Nigel-shaped 680 (census-voxel-tiers' recipe:
// 680 tiles, 69 clean, 611 cursed, sealed-tray heights).
// Milliseconds are this throttled VM's; ratios transfer,
// absolutes are a floor, not a promise about a real iPad.
// Run: node scripts/census-voxel-chunked-land.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const scratch = mkdtempSync(join(tmpdir(), "census-chunked-land-"));
const esbuild = join(root, "node_modules/.bin/esbuild");
const BEFORE_REF = "e4bcd82"; // Push 142, the audited land

function bundleTs(srcText, label) {
  const src = join(scratch, `${label}.ts`);
  writeFileSync(src, srcText);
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

/* The real generator, before and after. */
const beforeGenText = execFileSync("git", ["show", `${BEFORE_REF}:client/src/voxelGen.ts`], { encoding: "utf8" });
const afterGenText = readFileSync(join(root, "client/src/voxelGen.ts"), "utf8");
writeFileSync(join(scratch, "voxelGen-before.ts"), beforeGenText);
writeFileSync(join(scratch, "voxelGen-after.ts"), afterGenText);
for (const label of ["voxelGen-before", "voxelGen-after"])
  execFileSync(esbuild, [join(scratch, `${label}.ts`), "--bundle", "--format=esm", `--outfile=${join(scratch, `${label}.mjs`)}`], { stdio: "pipe" });
const genBefore = await import(join(scratch, "voxelGen-before.mjs"));
const genAfter = await import(join(scratch, "voxelGen-after.mjs"));

/* The real tile builder, before and after, lifted verbatim. */
function harnessFrom(fileText, genLabel) {
  const matter = lift(fileText, "const MATTER", "function hashStr", "matter");
  const hashStr = lift(fileText, "function hashStr", "const PRISM_R", "hashStr");
  const prismHead = lift(fileText, "const PRISM_R", "/* ── merged-geometry buckets", "prism head");
  const bucket = lift(fileText, "class Bucket", "/** One unit prism", "bucket");
  const sideDirs = lift(fileText, "const SIDE_DIRS", "function addPrism", "side dirs")
    .replace(/[\s\S]*?(const SIDE_DIRS)/, "$1");
  const addPrism = lift(fileText, "function addPrism", "/** A prism drawn hex layer", "addPrism");
  const layered = lift(fileText, "function addLayeredPrism", "/* ── geometry merge", "layered");
  const merge = lift(fileText, "function mergeGeoms", "function whiteColors", "merge");
  const white = lift(fileText, "function whiteColors", "/* ── grass is grass", "white");
  const tuft = lift(fileText, "function bladeGeometry", "/* ── a tree is a tree", "tuft");
  const treeIface = lift(fileText, "interface TreeOut", "function growTree", "tree iface");
  const growTree = lift(fileText, "function growTree", "/* ── HIS ARTWORK ONLY", "growTree");
  const prismMatter = lift(fileText, "function prismMatter", "const LATTICE_DIRS", "prism matter");
  const latticeDirs = lift(fileText, "const LATTICE_DIRS", "function buildChunk", "lattice dirs")
    .replace(/[\s\S]*?(const LATTICE_DIRS)/, "$1");
  const disposeGroup = lift(fileText, "function disposeGroup", fileText.includes("/* ── tile building") ? "/* ── tile building" : "/* ── chunk building", "dispose group")
    .replace(/[\s\S]*?(function disposeGroup)/, "$1");
  const buildChunk = lift(fileText, "function buildChunk", "/** The mid grain", "buildChunk");
  const buildMid = lift(fileText, "function buildMidTile", "function addWaterPrism", "mid tile");
  const water = lift(fileText, "function addWaterPrism", "/* props access", "water");
  const hit = fileText.includes("function updateHitMesh")
    ? lift(fileText, "const HIT_VERTS_PER_TILE", "/** The tap itself", "hit mesh")
    : lift(fileText, "function buildHitMesh", "/** The tap itself", "hit mesh");
  return `
import * as THREE from ${JSON.stringify(join(root, "node_modules/three/build/three.module.js"))};
import { hash3, mulberry32, hexZ, HEX_HEIGHT, LATTICE_S, PATCH_RADIUS, tileDeal, rubbleCubesAt } from "./${genLabel}.mjs";
import * as __genShadow from "./${genLabel}.mjs";
const cursedShadowFor: any = (__genShadow as any).cursedShadowFor ?? (() => undefined);
const TIER_NEAR = 0, TIER_MID = 1, TIER_FAR = 2;
${matter}
${hashStr}
${prismHead}
${bucket}
${sideDirs}
${addPrism}
${layered}
${merge}
${white}
${tuft}
${treeIface}
${growTree}
${prismMatter}
${latticeDirs}
${disposeGroup}
function propsRefDarkTiles() { return []; }
${buildChunk}
${buildMid}
${water}
${hit}
const updateHitMeshOrNull = typeof updateHitMesh !== "undefined" ? updateHitMesh : null;
export { buildChunk, buildHitMesh, tuftGeometry, THREE, updateHitMeshOrNull as updateHitMesh };
`;
}
const beforeText = execFileSync("git", ["show", `${BEFORE_REF}:client/src/VoxelLand3D.tsx`], { encoding: "utf8" });
const afterText = readFileSync(join(root, "client/src/VoxelLand3D.tsx"), "utf8");
const HBefore = await bundleTs(harnessFrom(beforeText, "voxelGen-before"), "harness-before");
const HAfter = await bundleTs(harnessFrom(afterText, "voxelGen-after"), "harness-after");

/* ── the Nigel-shaped fixture (census-voxel-tiers' recipe) ── */
const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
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
const baseTiles = full.map((t) => {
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
const centreTile = baseTiles.find((t) => t.q === 0 && t.r === 0);
const shapedCol = (i, j, offset, bottom) => ({
  i, j, offset, bank: { root: 0, tide: 0, sky: 0, stone: 0 }, ready: false,
  ...(bottom !== undefined ? { bottom } : {}),
});
const cloneTiles = (tiles) => tiles.map((t) => ({ ...t, columns: t.columns ? [...t.columns] : t.columns }));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log(`  ok - ${name}`); }
  else { fail++; console.log(`  FAIL - ${name} ${extra}`); }
};
const median = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
function timeit(fn, n = 7) {
  fn(); // warm
  const ts = []; let out;
  for (let i = 0; i < n; i++) { const t0 = performance.now(); out = fn(); ts.push(performance.now() - t0); }
  return { ms: median(ts), out };
}
function landSig(land) {
  const tiles = land.tiles.map((g) => [g.tile.id, g.cx, g.cy, g.crown, g.waterTop,
    g.islandCentre.i, g.islandCentre.j, g.islandMaxDist,
    g.columns.map((c) => [c.i, c.j, c.x, c.y, c.top, c.bottom, c.offset, c.skin, c.tileId, c.dist, c.rubble, c.raise, c.taperDepth].join("/")).join(";"),
  ].join(":")).join("|");
  const cols = [...land.columns.entries()].map(([k, c]) => `${k}=${c.tileId}:${c.top}/${c.bottom}`).sort().join(";");
  return `${tiles}#${cols}#${land.centre.x},${land.centre.y},${land.radius}`;
}

console.log("═══ CHUNKED-LAND CENSUS — one brick rebuilds one tile, measured on emitted geometry ═══");
console.log(`fixture: ${baseTiles.length} tiles, ${baseTiles.filter((t) => !t.cursed).length} clean`);

/* ── 1. the dirty check ── */
console.log("\n[1] the dirty check sees what the mesh reads");
// BEFORE: the structKey line itself, lifted and run
const beforeKeyMatch = beforeText.match(/const structKey = \(t: TerritoryTile\) => (.+);/);
ok("before structKey line found in Push 142", !!beforeKeyMatch);
const darkSet = new Set();
const beforeKey = eval(`(t) => ${beforeKeyMatch[1]}`);
const variants = {
  "brick dug (column offset)": { ...centreTile, columns: [shapedCol(0, 0, -1)] },
  "brick placed (offset + stored bottom)": { ...centreTile, columns: [shapedCol(0, 0, 1, 1)] },
  "erosion fall (bottom only)": { ...centreTile, columns: [shapedCol(0, 0, 0, 2)] },
  "founding column placed": { ...centreTile, founding: 1, columns: [shapedCol(0, 0, 0)] },
  "lake level": { ...centreTile, waterLevel: 2 },
  "plane z": { ...centreTile, z: 3 },
  "floating move (new hex)": { ...centreTile, q: 9, r: -9 },
};
for (const [name, v] of Object.entries(variants)) {
  ok(`before: ${name} queued NO rebuild (the stale-mesh defect)`, beforeKey(centreTile) === beforeKey(v));
  ok(`after: ${name} is a dirty change`, genAfter.tileStructKey(centreTile) !== genAfter.tileStructKey(v));
}
ok("after: bank/mark movement alone rebuilds nothing (the mesh never reads them)",
  genAfter.tileStructKey({ ...centreTile, columns: [{ ...shapedCol(0, 0, 0), bank: { root: 9, tide: 0, sky: 0, stone: 0 }, mark: "raise" }] })
  === genAfter.tileStructKey({ ...centreTile, columns: [shapedCol(0, 0, 0)] }));
ok("after: fractional attunePoints movement rebuilds nothing (rounded)",
  genAfter.tileStructKey({ ...centreTile, attuneElement: "root", attunePoints: 3.4 })
  === genAfter.tileStructKey({ ...centreTile, attuneElement: "root", attunePoints: 3.49 }));

/* ── 2. generation equivalence + the dirty-column update ── */
console.log("\n[2] updateLand lands on exactly generateLand's columns");
const landBefore = genBefore.generateLand(baseTiles);
const landAfter = genAfter.generateLand(baseTiles);
ok("generateLand after == before, column for column", landSig(landBefore) === landSig(landAfter),
  `${landAfter.columns.size} columns`);

const mutations = {
  "dig interior": (ts) => { ts.find((t) => t.id === centreTile.id).columns = [shapedCol(0, 0, -1)]; },
  "place interior": (ts) => { ts.find((t) => t.id === centreTile.id).columns = [shapedCol(0, 0, 1, 1)]; },
  "dig rim": (ts) => { ts.find((t) => t.id === centreTile.id).columns = [shapedCol(8, 0, -2)]; },
  "place rim from underneath": (ts) => { ts.find((t) => t.id === centreTile.id).columns = [shapedCol(8, 0, 0, 3)]; },
  "lake rises": (ts) => { ts.find((t) => t.id === centreTile.id).waterLevel = 2; },
  "floating plane z": (ts) => { ts.find((t) => t.q === 3 && t.r === 0).z = 4; },
  "tile rises + neighbour falls": (ts) => {
    ts.find((t) => t.id === centreTile.id).height = 6;
    ts.find((t) => t.q === 1 && t.r === 0).height = 1;
  },
  "element converts": (ts) => { ts.find((t) => t.id === centreTile.id).element = "tide"; },
  "rubble on cursed ground": (ts) => { const t = ts.find((x) => x.q === 8 && x.r === 0); if (t) t.rubbleHeight = 2; },
  "tile cursed (membership moves)": (ts) => { const t = ts.find((x) => x.q === 1 && x.r === 0); t.cursed = 1; t.height = 0; },
  "floating isle moves hex (membership moves)": (ts) => { const t = ts.find((x) => x.q === 3 && x.r === 0); t.q = 10; t.r = -10; t.z = 3; },
};
function changedIds(prevTiles, nextTiles) {
  const pk = new Map(prevTiles.map((t) => [t.id, genAfter.tileStructKey(t)]));
  const changed = new Set();
  for (const t of nextTiles) if (pk.get(t.id) !== genAfter.tileStructKey(t)) changed.add(t.id);
  for (const id of pk.keys()) if (!nextTiles.some((t) => t.id === id)) changed.add(id);
  return changed;
}
const updByName = {};
for (const [name, mut] of Object.entries(mutations)) {
  const tiles = cloneTiles(baseTiles); mut(tiles);
  // updateLand consumes its standing land, so each
  // mutation starts from a freshly dealt one
  const upd = genAfter.updateLand(genAfter.generateLand(baseTiles), tiles, changedIds(baseTiles, tiles));
  updByName[name] = { tiles, upd };
  ok(`updateLand == generateLand whole: ${name}`,
    landSig(upd.land) === landSig(genAfter.generateLand(tiles)),
    `regen=${upd.regeneratedIds.size} dirty=${upd.meshDirtyIds.size} wholeGen=${upd.wholeGenerate}`);
  console.log(`      ${name}: regenerated ${upd.regeneratedIds.size} tiles, mesh-dirty ${upd.meshDirtyIds.size}, dirty columns ${upd.dirtyColumns.length}, wholeGenerate ${upd.wholeGenerate}`);
}
ok("interior dig rebuilds exactly 1 tile", updByName["dig interior"].upd.meshDirtyIds.size === 1);
ok("interior dig regenerates exactly 1 tile", updByName["dig interior"].upd.regeneratedIds.size === 1,
  `got ${updByName["dig interior"].upd.regeneratedIds.size}`);
ok("rim dig regenerates the tile + its rim neighbour (2)", updByName["dig rim"].upd.regeneratedIds.size === 2,
  `got ${updByName["dig rim"].upd.regeneratedIds.size}`);
ok("interior place rebuilds exactly 1 tile", updByName["place interior"].upd.meshDirtyIds.size === 1);
ok("rim dig rebuilds the tile + the one neighbour it touches (2)",
  updByName["dig rim"].upd.meshDirtyIds.size === 2, `got ${updByName["dig rim"].upd.meshDirtyIds.size}`);
ok("lake rise rebuilds exactly 1 tile", updByName["lake rises"].upd.meshDirtyIds.size === 1);
ok("brick moves never regenerate whole",
  !updByName["dig interior"].upd.wholeGenerate && !updByName["place rim from underneath"].upd.wholeGenerate);
// a founding column placed on an already-founding tile
{
  const foundingBase = cloneTiles(baseTiles);
  const ft = foundingBase.find((t) => t.q === 2 && t.r === 0);
  ft.founding = 1; ft.columns = [shapedCol(34, 0, 0), shapedCol(35, 0, 0), shapedCol(34, 1, 0)];
  const prev = genAfter.generateLand(foundingBase);
  const next = cloneTiles(foundingBase);
  next.find((t) => t.id === ft.id).columns = [...ft.columns, shapedCol(33, 0, 0)];
  const upd = genAfter.updateLand(prev, next, changedIds(foundingBase, next));
  ok("founding column placed: updateLand == whole", landSig(upd.land) === landSig(genAfter.generateLand(next)));
  ok("founding column placed rebuilds exactly 1 tile", upd.meshDirtyIds.size === 1, `got ${upd.meshDirtyIds.size}`);
}
// ownership inverse + rubble beside clean ground (the
// column map's entry can be the heap's, the rim is the
// clean tile's — both must rebuild)
{
  let inverseOk = true;
  for (const [q, r] of [[0, 0], [3, -2], [-5, 4]]) {
    const ci = 17 * q, cj = 17 * r;
    for (const off of genAfter.OWNED_OFFSETS) {
      const owner = genAfter.columnOwnerQR(ci + off.di, cj + off.dj);
      if (owner.q !== q || owner.r !== r) inverseOk = false;
    }
  }
  ok("columnOwnerQR inverts the owned partition (289 points x 3 tiles)", inverseOk);
  const rubbleBase = cloneTiles(baseTiles);
  const heap = rubbleBase.find((t) => t.cursed
    && [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]].some(([dq, dr]) =>
      rubbleBase.some((x) => !x.cursed && x.q === t.q + dq && x.r === t.r + dr)));
  heap.rubbleHeight = 2;
  const next = cloneTiles(rubbleBase);
  next.find((t) => t.id === heap.id).rubbleHeight = 3;
  const upd = genAfter.updateLand(genAfter.generateLand(rubbleBase), next, changedIds(rubbleBase, next));
  ok("rubble heap grows beside clean ground: updateLand == whole",
    landSig(upd.land) === landSig(genAfter.generateLand(next)));
  // the mound's rim tops stand (rubble deals 0 there), so
  // the clean neighbours' matter truly does not move
  ok("rubble heap growth rebuilds only the heap tile", upd.meshDirtyIds.size === 1,
    `meshDirty=${upd.meshDirtyIds.size}`);
  // and a brick dug on the clean rim against the heap
  // rebuilds the heap tile too — its shell reads across
  const heapLand = genAfter.generateLand(rubbleBase);
  const cleanNeighbour = rubbleBase.find((x) => !x.cursed
    && [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]].some(([dq, dr]) => x.q + dq === heap.q && x.r + dr === heap.r));
  const rimCol = heapLand.byTileId.get(cleanNeighbour.id).columns.find((c) =>
    [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]].some(([di, dj]) => {
      const o = genAfter.columnOwnerQR(c.i + di, c.j + dj);
      return o.q === heap.q && o.r === heap.r;
    }));
  const dug = cloneTiles(rubbleBase);
  dug.find((t) => t.id === cleanNeighbour.id).columns = [shapedCol(rimCol.i, rimCol.j, -2)];
  const upd2 = genAfter.updateLand(genAfter.generateLand(rubbleBase), dug, changedIds(rubbleBase, dug));
  ok("clean rim dig beside heap: updateLand == whole",
    landSig(upd2.land) === landSig(genAfter.generateLand(dug)));
  ok("clean rim dig beside heap rebuilds clean tile + heap tile",
    upd2.meshDirtyIds.has(cleanNeighbour.id) && upd2.meshDirtyIds.has(heap.id),
    `meshDirty=${[...upd2.meshDirtyIds]}`);
}
// sequential brick moves chaining the standing land
{
  let cur = cloneTiles(baseTiles), land = genAfter.generateLand(cur), allEq = true;
  for (const mut of [mutations["dig interior"], mutations["place interior"], mutations["dig rim"], mutations["lake rises"]]) {
    const next = cloneTiles(cur); mut(next);
    const upd = genAfter.updateLand(land, next, changedIds(cur, next));
    if (landSig(upd.land) !== landSig(genAfter.generateLand(next))) allEq = false;
    cur = next; land = upd.land;
  }
  ok("sequential updates chain exactly", allEq);
}

/* ── 3. emitted geometry: whole land, and one brick ── */
console.log("\n[3] emitted triangles — whole land unchanged, one brick bounded");
function makeRt(H, land) {
  const mats = {};
  for (const s of ["rock", "rockFace", "rockDark", "wetrock", "skyrock", "crust", "darkgrowth", "scree", "pad", "dirt", "clay", "grass"])
    mats[s] = new H.THREE.MeshStandardMaterial();
  return {
    land, chunks: new Map(), worldGroup: new H.THREE.Group(), mats,
    waterMat: new H.THREE.MeshStandardMaterial(), tuftGeo: H.tuftGeometry(),
    tuftMat: new H.THREE.MeshStandardMaterial(), barkMat: new H.THREE.MeshStandardMaterial(),
    leafMat: new H.THREE.MeshStandardMaterial(), hitTileIndex: new Map(), hitMesh: null,
  };
}
function groupStats(group) {
  let tris = 0, objs = 0, tufts = 0;
  group.traverse((o) => {
    if (o.isMesh || o.isInstancedMesh) {
      objs++;
      const idx = o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
      tris += (idx / 3) * (o.isInstancedMesh ? o.count : 1);
      if (o.isInstancedMesh) tufts += o.count;
    }
  });
  return { tris, objs, tufts };
}
function buildJobs(H, land, jobs) {
  const rt = makeRt(H, land);
  let tris = 0, objs = 0, tufts = 0;
  for (const job of jobs) {
    // after-builds slice; drive them to completion
    let guard = 0;
    while (H.buildChunk(rt, job, performance.now() + 7) === false && ++guard < 10000) { /* next frame */ }
    const s = groupStats(rt.chunks.get(job.key).group);
    tris += s.tris; objs += s.objs; tufts += s.tufts;
  }
  return { tris, objs, tufts, rt };
}
const drawn = (gt) => !gt.tile.cursed || gt.columns.length > 0;
// BEFORE whole: six-hex chunks
const CHUNK_SPAN = 6;
const chunkKeyOf = (q, r) => `${Math.floor(q / CHUNK_SPAN)},${Math.floor(r / CHUNK_SPAN)}`;
const chunkMap = new Map();
for (const gt of landBefore.tiles) {
  if (!drawn(gt)) continue;
  const k = chunkKeyOf(gt.tile.q, gt.tile.r);
  if (!chunkMap.has(k)) chunkMap.set(k, []);
  chunkMap.get(k).push(gt);
}
const beforeWholeJobs = [...chunkMap.entries()].map(([key, tiles]) => ({ key, tiles, tier: 0, cx: 0, cy: 0 }));
const beforeWhole = timeit(() => buildJobs(HBefore, landBefore, beforeWholeJobs), 5);
// AFTER whole: one job per drawn tile
const afterWholeJobs = landAfter.tiles.filter(drawn)
  .map((gt) => ({ key: `tile:${gt.tile.id}`, tiles: [gt], tier: 0, cx: gt.cx, cy: gt.cy }));
const afterWhole = timeit(() => buildJobs(HAfter, landAfter,
  afterWholeJobs.map((j) => ({ ...j, state: undefined }))), 5);
console.log(`  whole near land: before ${beforeWhole.out.tris} tris / ${beforeWhole.out.objs} objects / ${beforeWhole.ms.toFixed(0)} ms`
  + ` · after ${afterWhole.out.tris} tris / ${afterWhole.out.objs} objects / ${afterWhole.ms.toFixed(0)} ms`
  + ` · tufts ${beforeWhole.out.tufts} -> ${afterWhole.out.tufts}`);
ok("whole-land emitted triangles unchanged", beforeWhole.out.tris === afterWhole.out.tris,
  `${beforeWhole.out.tris} vs ${afterWhole.out.tris}`);
ok("whole-land tufts unchanged", beforeWhole.out.tufts === afterWhole.out.tufts);

// BEFORE one brick (had the dirty check fired): centre tile
// + neighbours gather their whole chunks
const centreGt = landBefore.byTileId.get(centreTile.id);
const byQR = new Map(landBefore.tiles.map((gt) => [`${gt.tile.q},${gt.tile.r}`, gt]));
const affected = new Set([centreGt]);
for (const [dq, dr] of [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]) {
  const n = byQR.get(`${dq},${dr}`); if (n) affected.add(n);
}
const affChunkKeys = new Set([...affected].map((gt) => chunkKeyOf(gt.tile.q, gt.tile.r)));
const beforeBrickJobs = beforeWholeJobs.filter((j) => affChunkKeys.has(j.key));
const beforeBrickTiles = beforeBrickJobs.reduce((s, j) => s + j.tiles.length, 0);
const beforeBrick = timeit(() => buildJobs(HBefore, landBefore, beforeBrickJobs), 7);
console.log(`  one brick BEFORE (dirty check fired): ${beforeBrickTiles} tiles in ${beforeBrickJobs.length} chunks,`
  + ` ${beforeBrick.out.tris} tris rebuilt, ${beforeBrick.ms.toFixed(1)} ms median`);
ok("before: one brick gathers most of the clean land (the audit's 60/69)", beforeBrickTiles >= 50,
  `got ${beforeBrickTiles}`);

// AFTER one brick: only the mesh-dirty tiles, from the updated land
for (const name of ["dig interior", "dig rim", "place interior"]) {
  const { upd } = updByName[name];
  const jobs = [...upd.meshDirtyIds]
    .map((id) => upd.land.byTileId.get(id)).filter((gt) => gt && drawn(gt))
    .map((gt) => ({ key: `tile:${gt.tile.id}`, tiles: [gt], tier: 0, cx: gt.cx, cy: gt.cy }));
  const r = timeit(() => buildJobs(HAfter, upd.land, jobs.map((j) => ({ ...j, state: undefined }))), 15);
  console.log(`  one brick AFTER (${name}): ${jobs.length} tile(s), ${r.out.tris} tris rebuilt, ${r.ms.toFixed(2)} ms median`
    + ` — ${(beforeBrick.out.tris / r.out.tris).toFixed(0)}x fewer tris, ${(beforeBrick.ms / Math.max(r.ms, 0.01)).toFixed(0)}x faster`);
  ok(`after (${name}): rebuilt tris under 1/20th of before`, r.out.tris * 20 < beforeBrick.out.tris);
  ok(`after (${name}): rebuild ms under 1/5th of before`, r.ms * 5 < beforeBrick.ms, `${r.ms.toFixed(2)} vs ${beforeBrick.ms.toFixed(1)}`);
}
// generation cost of one brick
const genWhole = timeit(() => genAfter.generateLand(baseTiles), 9);
const digTiles = updByName["dig interior"].tiles;
const digChanged = changedIds(baseTiles, digTiles);
const genBrickPrevs = Array.from({ length: 16 }, () => genAfter.generateLand(baseTiles));
let genBrickIdx = 0;
const genBrick = timeit(() => genAfter.updateLand(genBrickPrevs[genBrickIdx++ % genBrickPrevs.length], digTiles, digChanged), 15);
const keyAll = timeit(() => baseTiles.map((t) => genAfter.tileStructKey(t)), 15);
console.log(`  dirty keys for all ${baseTiles.length} tiles: ${keyAll.ms.toFixed(2)} ms median`);
console.log(`  generation: whole land ${genWhole.ms.toFixed(1)} ms median · one-brick updateLand ${genBrick.ms.toFixed(2)} ms median`);
ok("one-brick generation under 1/5th of whole-land", genBrick.ms * 5 < genWhole.ms,
  `${genBrick.ms.toFixed(2)} vs ${genWhole.ms.toFixed(1)}`);

/* ── 4. the sliced build honours its deadline ── */
console.log("\n[4] a tile build slices against the frame deadline");
{
  // a tile with a dealt tree if the fixture deals one, else the centre
  const gt = landAfter.tiles.filter(drawn)
    .find((g) => (g.tile.element === "root" || g.tile.element === "neutral") && genAfter.tileDeal(g.tile, 77) < 0.09)
    ?? landAfter.byTileId.get(centreTile.id);
  const unsliced = buildJobs(HAfter, landAfter, [{ key: `tile:${gt.tile.id}`, tiles: [gt], tier: 0, cx: gt.cx, cy: gt.cy }]);
  const rt = makeRt(HAfter, landAfter);
  // a standing mesh that must stay up until the swap
  const standing = new HAfter.THREE.Group();
  rt.chunks.set(`tile:${gt.tile.id}`, { group: standing, tier: 0 });
  rt.worldGroup.add(standing);
  const job = { key: `tile:${gt.tile.id}`, tiles: [gt], tier: 0, cx: gt.cx, cy: gt.cy };
  const budget = 0.5; // ms a slice — far under the frame's 7
  let slices = 0, maxSlice = 0, stoodThroughout = true;
  for (;;) {
    const t0 = performance.now();
    const done = HAfter.buildChunk(rt, job, t0 + budget);
    maxSlice = Math.max(maxSlice, performance.now() - t0);
    slices++;
    if (!done && rt.chunks.get(job.key).group !== standing) stoodThroughout = false;
    if (done) break;
    if (slices > 10000) break;
  }
  const sliced = groupStats(rt.chunks.get(job.key).group);
  console.log(`  tile ${gt.tile.id} (${gt.tile.element}): ${slices} slices at ${budget} ms budget,`
    + ` slowest slice ${maxSlice.toFixed(2)} ms, ${sliced.tris} tris`);
  ok("build sliced into more than one frame's work", slices > 1, `slices=${slices}`);
  ok("every slice inside the 7 ms frame budget", maxSlice < 7, `max=${maxSlice.toFixed(2)} ms`);
  ok("standing mesh stayed up until the swap", stoodThroughout);
  ok("sliced geometry == unsliced geometry", sliced.tris === unsliced.tris,
    `${sliced.tris} vs ${unsliced.tris}`);
}

/* ── 5. the tap hit-mesh rewrites in place ── */
console.log("\n[5] the hit-mesh: one tile's block, not the whole mesh");
{
  const rt = makeRt(HAfter, landAfter);
  rt.hitMesh = HAfter.buildHitMesh(rt, landAfter);
  const wholeHit = timeit(() => HAfter.buildHitMesh(makeRt(HAfter, landAfter), landAfter), 9);
  // place a brick two above the centre crown: the tap prism lifts
  const tiles = cloneTiles(baseTiles);
  tiles.find((t) => t.id === centreTile.id).columns = [shapedCol(0, 0, 2, 2)];
  // updateLand consumes its standing land, so each
  // mutation starts from a freshly dealt one
  const upd = genAfter.updateLand(genAfter.generateLand(baseTiles), tiles, changedIds(baseTiles, tiles));
  const inPlace = timeit(() => HAfter.updateHitMesh(rt, upd.land, new Set([centreTile.id])), 25);
  const fresh = HAfter.buildHitMesh(makeRt(HAfter, upd.land), upd.land);
  const a = rt.hitMesh.geometry.getAttribute("position").array;
  const b = fresh.geometry.getAttribute("position").array;
  let same = a.length === b.length;
  if (same) for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-6) { same = false; break; }
  console.log(`  hit-mesh whole rebuild ${wholeHit.ms.toFixed(2)} ms (${wholeHit.out.geometry.index.count / 3} tris)`
    + ` · one tile in place ${inPlace.ms.toFixed(3)} ms`);
  ok("in-place hit block == fresh whole hit-mesh, vertex for vertex", same);
  ok("in-place hit update faster than whole rebuild", inPlace.ms < wholeHit.ms);
}

console.log(`\n${fail === 0 ? "CHUNKED-LAND CENSUS PASSED" : "CHUNKED-LAND CENSUS FAILED"} — ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
