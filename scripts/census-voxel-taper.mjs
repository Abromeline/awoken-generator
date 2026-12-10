// census-voxel-taper — the build gate for the tapered
// undersides (Amendment 27, in the form Nigel approved on
// pictures, 2026-12-09: "THE TAPER AT THE BOTTOM IS
// GOOD"). Two earlier forms were rejected — a point on
// every small column ("a bundle of pencils") and whole-
// tile prisms stepping in ("a big ugly shape") — and this
// gate exists so neither can come back unnoticed: the
// approved mechanism is NO new shapes at all, only the
// game's ordinary full hex columns ending at staggered
// depths, fewer hexes at each deeper level, the centre
// hex deepest.
//
// The law, as approved:
//   · every column is a full hex prism (corners 30°+60k°,
//     radius exactly S/√3) with a FLAT bottom face — no
//     vertex of any column is narrowed, ever;
//   · a clean tile's underside plane sits at
//     LAND_FLOOR − rootDepth, where rootDepth is dealt
//     from the generated land alone: island depth (one
//     cube per tile-step inward from the nearest undrawn
//     ground, rim earns none, capped at 5) + tallness
//     (one cube per two cubes of top over the island's
//     lowest top, capped at 6);
//   · within a tile, a column's bottom is its tile's
//     plane less its ring extension grouped into Push 132 seven cubes: the
//     outermost owned ring ends at the plane, rings inward end
//     deeper in grouped steps, the centre deepest;
//   · a rubble heap on cursed ground steps by the same
//     law at the floor's plane (no island depth); cursed
//     tiles otherwise still deal nothing;
//   · Push 124's law survives: no air band opens under a
//     higher column above a lower neighbour's top, at any
//     tier — a deeper root only ever closes bands;
//   · TOPS ARE UNTOUCHED: tile centres, crowns and water
//     are identical to Push 132's, and unshaped fine columns
//     stand flat at the crown — Push 125's law, re-proven here
//     because Nigel's second verdict on the proof
//     pictures was "THE TOPS SEEM DISTORTED" (that was
//     the proof rig's own dealing; the game's tops come
//     from the served data, and this gate proves the
//     build did not move one of them).
//
// Everything is measured on EMITTED geometry (the hex
// law: proofs measure what is drawn): the seat's own
// builders are lifted verbatim from this tree's
// VoxelLand3D.tsx and driven over the real generator, and
// the dealt law is recomputed independently from the
// fixture rows — never read back out of the generator's
// own constants. A gate that cannot measure fails closed.
// Run: node scripts/census-voxel-taper.mjs (a prepush stage)
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const scratch = mkdtempSync(join(process.env.HOME, "workspace/census-taper-"));
const esbuild = join(root, "node_modules/.bin/esbuild");
const BASE = "fd3922f"; // Push 132: approved taper at 11 across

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

  /* ── the seat's builders, lifted per tree ───────────── */
  function harnessFrom(fileText, genLabel, tree) {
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
    // the FAR tier's own lines: on the flat build the prism
    // call itself (rooted at LAND_FLOOR); on this tree the
    // rootZ dealing that feeds it, lifted with the call so
    // the census measures the game's own root, not a copy
    const farSpan = tree
      ? lift(fileText, "const rootZ = gt.columns.length", "]);", "far root") + "]);"
      : lift(fileText, "addStretchedPrism(bucketFor(skin), gt.cx", "]);", "far line") + "]);";
    return `
import { hash3, LATTICE_S, LAND_FLOOR } from "./${genLabel}.mjs";
import * as __gen from "./${genLabel}.mjs";
const rubbleCubesAt: any = __gen.rubbleCubesAt;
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
  const t = gt.tile; const def = MATTER[skin as keyof typeof MATTER];
  ${farSpan}
}
function farSkin(t: any): string {
  return t.cursed ? "scree" : t.building ? "pad"
    : t.element === "root" ? "grass" : t.element === "stone" ? "rock" : t.element === "sky" ? "skyrock" : t.element === "tide" ? "wetrock" : t.element === "fire" ? "clay" : "dirt";
}
/* buildChunk's NEAR loop, prisms and water only, isDark=false —
   the same shell rule, the same mask, kept per tile so each
   tile's emitted bottom faces can be measured on their own */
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
    farPrism(bucketFor, gt, farSkin(gt.tile));
  }
  let tris = 0;
  for (const b of buckets.values()) tris += b.idx.length / 3;
  return tris;
}
/* the emitted spans of the stretched tiers, read back out
   of the game's own buckets (a stretched prism fills
   [zBot, zTop] exactly) */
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
    farPrism(() => b, gt, farSkin(gt.tile));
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
  const gameBase = await bundleTs(harnessFrom(landBaseSrc, "gen-base", true), "harness-base", { "gen-base.ts": genBaseSrc });

  /* ── fixtures (the hex census's own rows, plus two) ─── */
  const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
  function tileRow(id, q, r, cursed, seedSalt = 0, rubbleHeight = 0) {
    return {
      id, q, r, element: "root", cursed, spark: false, building: null,
      height: cursed ? 0 : 3 + ((q * 7 + r * 13 + seedSalt) % 3),
      attunePoints: 0, attuneElement: null, mix: null, traysSealed: cursed ? 0 : 2,
      rubbleHeight,
    };
  }
  const probeTiles = [];
  { let id = 1; for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) { if (hexDist(q, r) > 3) continue; probeTiles.push(tileRow(id++, q, r, hexDist(q, r) > 1)); } }
  const islandTiles = [];
  { let id = 1; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) { if (hexDist(q, r) > 2) continue; islandTiles.push(tileRow(id++, q, r, false, 5)); } }
  const stalactiteTiles = [
    { id: 1, q: 0, r: 0, element: "root", cursed: false, spark: false, building: null, height: 6, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 2, rubbleHeight: 0 },
  ];
  { let id = 2; for (const [q, r] of [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]) stalactiteTiles.push({ id: id++, q, r, element: "root", cursed: false, spark: false, building: null, height: 1, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 2, rubbleHeight: 0 }); }
  const rubbleTiles = [
    { id: 1, q: 0, r: 0, element: "root", cursed: false, spark: false, building: null, height: 3, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 2, rubbleHeight: 0 },
    { id: 2, q: 1, r: 0, element: "neutral", cursed: true, spark: false, building: null, height: 0, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 0, rubbleHeight: 2 },
    { id: 3, q: 0, r: 1, element: "neutral", cursed: true, spark: false, building: null, height: 0, attunePoints: 0, attuneElement: null, mix: null, traysSealed: 0, rubbleHeight: 0 },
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
      attunePoints: 0, attuneElement: null, mix: null, traysSealed: sealed, rubbleHeight: 0,
    };
  });
  const LANDS = [
    ["probe island", probeTiles],
    ["19-tile island", islandTiles],
    ["stalactite stand", stalactiteTiles],
    ["rubble stand", rubbleTiles],
    ["Nigel-shaped land (680 tiles)", nigelTiles],
  ];

  /* ── the law, recomputed from the fixture rows ──────── */
  const FLOOR = -6, RINGS = 11, TAPER_CUBES = 7, ISLAND_CAP = 5, TALLNESS_CAP = 6;
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  function lawFor(rows) {
    const crown = (t) => (t.cursed ? 0 : Math.max(0, Math.min(6, t.height)) * 2);
    const rubbleAt = (t, dist) => {
      const levels = Math.max(0, Math.floor(t.rubbleHeight ?? 0));
      if (levels <= 0) return 0;
      return Math.max(0, Math.round(levels * 2 * (1 - dist / 9)));
    };
    const topOf = (t) => crown(t) + rubbleAt(t, 0);
    const cleanAt = new Map();
    for (const t of rows) if (!t.cursed) cleanAt.set(`${t.q},${t.r}`, t);
    const exitSteps = new Map();
    const queue = [];
    for (const t of cleanAt.values()) {
      if (DIRS.some(([dq, dr]) => !cleanAt.has(`${t.q + dq},${t.r + dr}`))) { exitSteps.set(`${t.q},${t.r}`, 1); queue.push(t); }
    }
    for (let h = 0; h < queue.length; h++) {
      const t = queue[h], d = exitSteps.get(`${t.q},${t.r}`);
      for (const [dq, dr] of DIRS) {
        const n = cleanAt.get(`${t.q + dq},${t.r + dr}`);
        if (n && !exitSteps.has(`${n.q},${n.r}`)) { exitSteps.set(`${n.q},${n.r}`, d + 1); queue.push(n); }
      }
    }
    const islandOf = new Map(); const lowTopOf = new Map(); const seen = new Set();
    let islandCount = 0;
    for (const t of cleanAt.values()) {
      const k0 = `${t.q},${t.r}`;
      if (seen.has(k0)) continue;
      islandCount++;
      const members = []; const stack = [t]; seen.add(k0);
      while (stack.length) {
        const m = stack.pop(); members.push(m);
        for (const [dq, dr] of DIRS) {
          const n = cleanAt.get(`${m.q + dq},${m.r + dr}`);
          if (n && !seen.has(`${n.q},${n.r}`)) { seen.add(`${n.q},${n.r}`); stack.push(n); }
        }
      }
      const low = Math.min(...members.map(topOf));
      for (const m of members) { islandOf.set(m.id, islandCount); lowTopOf.set(m.id, low); }
    }
    const rootDepth = new Map();
    for (const t of rows) {
      if (t.cursed) { rootDepth.set(t.id, 0); continue; }
      const steps = exitSteps.get(`${t.q},${t.r}`) ?? 1;
      rootDepth.set(t.id, Math.min(ISLAND_CAP, steps - 1) + Math.min(TALLNESS_CAP, Math.floor(Math.max(0, topOf(t) - lowTopOf.get(t.id)) / 2)));
    }
    const bottomFor = (t, dist) => FLOOR - rootDepth.get(t.id) - Math.round(((RINGS - dist) * TAPER_CUBES) / RINGS);
    return { crown, rubbleAt, topOf, exitSteps, islandOf, rootDepth, bottomFor };
  }

  /* ── the measures ───────────────────────────────────── */
  const failures = [];
  const fail = (land, msg) => failures.push(`${land}: ${msg}`);
  const PAIR_DIRS = [[1, 0], [0, 1], [1, -1]];
  const MID_OFFS = [[0, 0], [5, 0], [5, -5], [0, -5], [-5, 0], [-5, 5], [0, 5]];

  /** (B) every column's emitted bottom face: exactly six
   *  fan triangles, centre on the column's own seat, every
   *  ring vertex at exactly PRISM_R — no narrowed vertex. */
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
        // the fan's centre vertex is one of the tile's own column seats
        let owner = null, centreV = -1;
        for (const v of vs) {
          const c = centres.get(`${b.pos[v * 3].toFixed(6)},${b.pos[v * 3 + 1].toFixed(6)}`);
          if (c) { owner = c; centreV = v; break; }
        }
        if (!owner) { badTris++; continue; }
        fanCount.set(owner, (fanCount.get(owner) ?? 0) + 1);
        for (const v of vs) {
          if (b.pos[v * 3 + 2] !== owner.bottom - 1) badZ++;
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

    /* (A) the dealt law, column by column */
    let colsChecked = 0, dealtBad = 0, depthBad = 0, minBottom = Infinity;
    for (const gt of land.tiles) {
      if (gt.rootDepth !== law.rootDepth.get(gt.tile.id)) depthBad++;
      for (const c of gt.columns) {
        colsChecked++;
        if (c.bottom !== law.bottomFor(gt.tile, c.dist)) dealtBad++;
        if (c.bottom < minBottom) minBottom = c.bottom;
      }
    }
    if (dealtBad) fail(label, `${dealtBad} of ${colsChecked} columns root at a depth the law does not deal`);
    if (depthBad) fail(label, `${depthBad} tiles carry a rootDepth the law does not deal`);

    /* (E) tile tops untouched by the finer division:
       centres, crowns and water identical to Push 132; every
       clean tile owns 289 columns and, unshaped, every one
       stands flat at its crown (rubble fixtures are cursed) */
    let topBad = 0;
    const baseByTile = new Map(landBase.tiles.map((g) => [g.tile.id, g]));
    for (const gt of land.tiles) {
      const gb = baseByTile.get(gt.tile.id);
      if (!gb || gb.crown !== gt.crown || gb.waterTop !== gt.waterTop || Math.abs(gb.cx-gt.cx)>1e-9 || Math.abs(gb.cy-gt.cy)>1e-9) { topBad++; continue; }
      if (!gt.tile.cursed) {
        if (gt.columns.length !== 289) topBad++;
        for (const c of gt.columns) if (c.top !== gt.crown + c.offset + c.rubble) topBad++;
      }
    }
    if (topBad) fail(label, `${topBad} columns/tiles move a tile centre, crown, count or unshaped top — TOPS MUST NOT MOVE`);

    /* (B) emitted bottom faces */
    const bf = measureBottomFaces(game, land, label);
    if (bf.badTris) fail(label, `${bf.badTris} columns do not emit exactly one full six-triangle bottom face`);
    if (bf.badRing) fail(label, `${bf.badRing} bottom-face ring vertices stand off S/√3 — a narrowed or widened hex`);
    if (bf.badZ) fail(label, `${bf.badZ} bottom-face vertices stand off their column's dealt bottom level`);

    /* (C) air bands — near, on the land data (Push 124's
       own formula), and the stretched tiers on emitted spans */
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
    if (spanBands) fail(label, `${spanBands} stretched-tier prism pairs hang with an air band (Push 124)`);

    /* (F) MID spans carry the law: each prism's emitted
       span is the rounded mean of the columns it covers */
    let midBad = 0;
    for (const p of midSpans) {
      const gt = p.gt;
      const centre = gt.columns.reduce((best, c) => (c.dist < best.dist ? c : best), gt.columns[0]);
      const [oi, oj] = MID_OFFS[p.prismIdx] ?? [0, 0];
      const anchor = land.columns.get(`${centre.i + oi},${centre.j + oj}`) ?? centre;
      const covered = gt.columns.filter((c) => Math.max(Math.abs(c.i - anchor.i), Math.abs(c.j - anchor.j), Math.abs((c.i - anchor.i) + (c.j - anchor.j))) <= 3);
      const list = covered.length ? covered : [anchor];
      const expBot = Math.round(list.reduce((s, c) => s + c.bottom, 0) / list.length);
      const expTop = Math.round(list.reduce((s, c) => s + c.top, 0) / list.length);
      if (p.zBot !== expBot || p.zTop !== expTop) midBad++;
    }
    if (midBad) fail(label, `${midBad} mid prisms' emitted spans are not the mean of the columns they cover`);

    /* (G) FAR spans carry the law: the prism roots at the
       mean of its tile's dealt bottoms, tops at the crown */
    let farBad = 0;
    for (const p of farSpans) {
      const gt = p.gt;
      const expBot = Math.round(gt.columns.reduce((s, c) => s + c.bottom, 0) / gt.columns.length);
      const expTop = gt.crown + law.rubbleAt(gt.tile, 0);
      if (p.zBot !== expBot || p.zTop !== expTop) farBad++;
    }
    if (farBad) fail(label, `${farBad} far prisms' emitted spans break the far root law`);

    /* (D) same stand, same profile */
    const stands = new Map();
    for (const gt of land.tiles) {
      if (gt.tile.cursed) continue;
      const key = `${law.islandOf.get(gt.tile.id)}|${law.topOf(gt.tile)}|${law.exitSteps.get(`${gt.tile.q},${gt.tile.r}`)}`;
      const profile = gt.columns.map((c) => c.bottom).sort((x, y) => x - y).join(",");
      if (!stands.has(key)) stands.set(key, { depth: gt.rootDepth, profile });
      else {
        const s = stands.get(key);
        if (s.depth !== gt.rootDepth || s.profile !== profile) fail(label, `tile ${gt.tile.id} shares a stand with another tile but not its underside profile`);
      }
    }

    /* the price, three tiers, this tree vs the flat build */
    const tTree = { near: game.buildNear(land).tris, mid: game.buildMid(land), far: game.buildFar(land) };
    const tBase = { near: gameBase.buildNear(landBase).tris, mid: gameBase.buildMid(landBase), far: gameBase.buildFar(landBase) };
    const drawn = land.tiles.filter((g) => g.columns.length);
    console.log(`${label}: ${colsChecked} columns over ${drawn.length} drawn tiles, rootDepth 0..${Math.max(0, ...land.tiles.map((g) => g.rootDepth))}, deepest bottom ${minBottom === Infinity ? "—" : minBottom}`);
    console.log(`  dealt law ${dealtBad ? "BROKEN" : "holds"} · rootDepth ${depthBad ? "BROKEN" : "holds"} · tops vs Push 132 ${topBad ? "MOVED" : "identical"} · bottom faces ${bf.checked} checked, ${bf.badTris + bf.badRing + bf.badZ} faults`);
    console.log(`  air bands: near ${bandPairs}, stretched tiers ${spanBands} · mid spans ${midBad} off-law · far spans ${farBad} off-law`);
    console.log(`  triangles — NEAR ${tBase.near} → ${tTree.near} · MID ${tBase.mid} → ${tTree.mid} · FAR ${tBase.far} → ${tTree.far} (Push 132 11-across → 17-across)`);
  }

  if (failures.length) {
    console.error("\nTAPER CENSUS FAILED — the undersides break the approved law (Amendment 27, Nigel, 2026-12-09):");
    console.error("full hex columns only, flat bottoms at S/√3, stepping down in number toward each tile's centre,");
    console.error("island heart and tall tiles deepest, no air bands, and not one top moved.");
    for (const f of failures) console.error(`  ✗ ${f}`);
    exitCode = 1;
  } else {
    console.log("\nTAPER CENSUS PASSED — every column a full hex with a flat bottom at its dealt depth,");
    console.log("every bottom face emitted whole at S/√3, no air band at any tier, and every top");
    console.log("at Push 132's crowns, on all five lands, measured on emitted geometry.");
  }
} catch (e) {
  console.error(`\nTAPER CENSUS FAILED — the gate could not measure (it fails closed, never passes in silence):\n  ${e.message}`);
  exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
process.exit(exitCode);
