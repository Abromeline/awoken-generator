#!/usr/bin/env node
/* Erosion-scan benchmark + equivalence proof (smooth-running
 * Build 2, server spatial grid / column map).
 *
 * The audit (2026-12-11) measured the passive tick's erosion
 * scan superlinear: every shaped column did 6 neighbour
 * lookups, each a linear clean.find for the owning tile and
 * a linear find over that tile's shaped-column list —
 * 13.9 ms @690 shaped, 67 @3,450, 404 @19,941 on the audit
 * CPU. This script lifts BOTH scans faithfully (the old
 * find-based one and the indexed one now in
 * passiveLivesTick) and proves:
 *   1. identical outcomes — same falls, same order, same
 *      final offsets — on random fixtures, including a
 *      floating tile sharing a ground tile's hex (the owner
 *      lookup must keep clean.find's first-match answer);
 *   2. the indexed scan's time at the audit's fixture scales
 *      (69 clean tiles; 10 / 50 / 289 shaped columns each).
 * Run: node scripts/bench-erosion-scan.mjs
 */
const STEP = 17;
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const hexDist = (i, j) => (Math.abs(i) + Math.abs(j) + Math.abs(i + j)) / 2;
const OWNED = (() => {
  const owns = (di, dj) => {
    const d0 = hexDist(di, dj);
    for (const [dq, dr] of DIRS) {
      const dn = hexDist(di - STEP * dq, dj - STEP * dr);
      if (dn < d0) return false;
      if (dn === d0 && dq * dj - dr * di <= 0) return false;
    }
    return true;
  };
  const out = [];
  for (let di = -STEP; di <= STEP; di++)
    for (let dj = -STEP; dj <= STEP; dj++)
      if (owns(di, dj)) out.push({ di, dj });
  return out;
})();
const OWNED_KEYS = new Set(OWNED.map((o) => `${o.di},${o.dj}`));
const ownedBy = (tile, i, j) => OWNED_KEYS.has(`${i - STEP * tile.q},${j - STEP * tile.r}`);
/* Numeric keys for the indexed scan: string keys cost more
 * than the finds they replaced at 19,941 columns. Column
 * coords stay within ±4096 on any served land (17 per tile
 * hex; 4096/17 ≈ 240 hexes from the heart). */
const colKey = (i, j) => (i + 4096) * 8192 + (j + 4096);
const tileKey = (q, r) => (q + 512) * 1024 + (r + 512);
const OWNED_NUM = new Set(OWNED.map((o) => (o.di + 32) * 64 + (o.dj + 32)));
const ownedByNum = (tile, i, j) =>
  OWNED_NUM.has((i - STEP * tile.q + 32) * 64 + (j - STEP * tile.r + 32));
const crown = (tile) => tile.crown;
const EROSION_OVER = 3;

/* Fixture: 69 clean tiles (disc r4 = 61, plus 8 of ring 5,
 * bastion at 0,0 first as in the served order's spirit),
 * `perTile` shaped columns on each. */
function fixture(perTile, offsetOf) {
  const coords = [];
  for (let q = -5; q <= 5; q++)
    for (let r = -5; r <= 5; r++)
      if (hexDist(q, r) <= 4) coords.push({ q, r });
  for (let q = -5; q <= 5 && coords.length < 69; q++)
    for (let r = -5; r <= 5 && coords.length < 69; r++)
      if (hexDist(q, r) === 5) coords.push({ q, r });
  coords.sort((a, b) => hexDist(a.q, a.r) - hexDist(b.q, b.r) || a.q - b.q || a.r - b.r);
  const clean = coords.map((c, idx) => ({ id: idx + 1, q: c.q, r: c.r, crown: 2, z: 0 }));
  const colsByTile = new Map();
  for (const tile of clean) {
    const list = OWNED.slice(0, perTile).map((o) => {
      const i = STEP * tile.q + o.di, j = STEP * tile.r + o.dj;
      return { i, j, offset: offsetOf(i, j, tile), bottom: 0, placerPower: null, placerAwakenedId: null };
    });
    colsByTile.set(tile.id, list);
  }
  return { clean, colsByTile };
}
const clone = (f) => ({
  clean: f.clean.map((t) => ({ ...t })),
  colsByTile: new Map([...f.colsByTile].map(([k, v]) => [k, v.map((c) => ({ ...c }))])),
});

/* OLD scan: verbatim shape of the pre-Build-2 erode(). */
function erodeOld(clean, colsByTile) {
  const falls = [];
  const colOf = (tileId, i, j) => {
    const list = colsByTile.get(tileId) ?? [];
    let c = list.find((x) => x.i === i && x.j === j);
    if (!c) { c = { i, j, offset: 0, bottom: 0, placerPower: null, placerAwakenedId: null }; list.push(c); colsByTile.set(tileId, list); }
    return c;
  };
  const topOf = (tile, i, j) =>
    crown(tile) + (colsByTile.get(tile.id)?.find((c) => c.i === i && c.j === j)?.offset ?? 0);
  const ownerTileOfColumn = (i, j) => clean.find((t) => ownedBy(t, i, j)) ?? null;
  for (let guard = 0; guard < 24; guard++) {
    let fell = false;
    for (const tile of clean) {
      if (tile.q === 0 && tile.r === 0) continue;
      for (const c of colsByTile.get(tile.id) ?? []) {
        const top = crown(tile) + c.offset;
        let highestNeighbour = -Infinity, lowest = null;
        for (const [di, dj] of DIRS) {
          const nt = ownerTileOfColumn(c.i + di, c.j + dj);
          if (!nt) continue;
          const ntTop = topOf(nt, c.i + di, c.j + dj);
          highestNeighbour = Math.max(highestNeighbour, ntTop);
          if (!lowest || ntTop < lowest.top) lowest = { tile: nt, i: c.i + di, j: c.j + dj, top: ntTop };
        }
        if (!lowest || highestNeighbour === -Infinity) continue;
        if (top - highestNeighbour > EROSION_OVER) {
          const dest = colOf(lowest.tile.id, lowest.i, lowest.j);
          c.offset -= 1; dest.offset += 1;
          dest.bottom = Math.max(dest.bottom, Math.max(dest.offset, 0));
          dest.placerPower = c.placerPower; dest.placerAwakenedId = c.placerAwakenedId;
          falls.push(`${tile.id}:${c.i},${c.j}->${lowest.tile.id}:${lowest.i},${lowest.j}`);
          fell = true;
        }
      }
    }
    if (!fell) break;
  }
  return falls;
}

/* NEW scan: the indexed form now in passiveLivesTick —
 * column map per tile, tile map by hex, arithmetic owner
 * candidates, earliest-in-clean-order wins (clean.find's
 * answer, floaters sharing a hex included). */
function erodeNew(clean, colsByTile) {
  const falls = [];
  const colIndex = new Map();
  for (const [tileId, list] of colsByTile)
    for (const c of list) colIndex.set(tileId * 134217728 + colKey(c.i, c.j), c);
  /* Owner map: every clean tile's 289 owned columns point
   * at their tile; earliest in clean order wins a shared
   * hex (clean.find's answer). One map read per neighbour
   * instead of a scan, however old the land. */
  const ownerByColumn = new Map();
  for (const t of clean)
    for (const o of OWNED) {
      const key = colKey(STEP * t.q + o.di, STEP * t.r + o.dj);
      if (!ownerByColumn.has(key)) ownerByColumn.set(key, t);
    }
  const colOf = (tileId, i, j) => {
    const key = tileId * 134217728 + colKey(i, j);
    let c = colIndex.get(key);
    if (!c) {
      c = { i, j, offset: 0, bottom: 0, placerPower: null, placerAwakenedId: null };
      const list = colsByTile.get(tileId) ?? [];
      list.push(c); colsByTile.set(tileId, list);
      colIndex.set(key, c);
    }
    return c;
  };
  const topOf = (tile, i, j) =>
    crown(tile) + (colIndex.get(tile.id * 134217728 + colKey(i, j))?.offset ?? 0);
  const ownerTileOfColumn = (i, j) => ownerByColumn.get(colKey(i, j)) ?? null;
  for (let guard = 0; guard < 24; guard++) {
    let fell = false;
    for (const tile of clean) {
      if (tile.q === 0 && tile.r === 0) continue;
      for (const c of colsByTile.get(tile.id) ?? []) {
        const top = crown(tile) + c.offset;
        let highestNeighbour = -Infinity, lowest = null;
        for (const [di, dj] of DIRS) {
          const nt = ownerTileOfColumn(c.i + di, c.j + dj);
          if (!nt) continue;
          const ntTop = topOf(nt, c.i + di, c.j + dj);
          highestNeighbour = Math.max(highestNeighbour, ntTop);
          if (!lowest || ntTop < lowest.top) lowest = { tile: nt, i: c.i + di, j: c.j + dj, top: ntTop };
        }
        if (!lowest || highestNeighbour === -Infinity) continue;
        if (top - highestNeighbour > EROSION_OVER) {
          const dest = colOf(lowest.tile.id, lowest.i, lowest.j);
          c.offset -= 1; dest.offset += 1;
          dest.bottom = Math.max(dest.bottom, Math.max(dest.offset, 0));
          dest.placerPower = c.placerPower; dest.placerAwakenedId = c.placerAwakenedId;
          falls.push(`${tile.id}:${c.i},${c.j}->${lowest.tile.id}:${lowest.i},${lowest.j}`);
          fell = true;
        }
      }
    }
    if (!fell) break;
  }
  return falls;
}

const stateOf = (f) => JSON.stringify(
  [...f.colsByTile].sort((a, b) => a[0] - b[0])
    .map(([id, list]) => [id, list.map((c) => [c.i, c.j, c.offset, c.bottom])]));

/* ── equivalence: random relief, falls, a floater sharing
 * a hex, varied crowns ── */
let seed = 1234567;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
let equivFail = 0;
for (let trial = 0; trial < 12; trial++) {
  const perTile = [10, 50, 120, 289][trial % 4];
  const base = fixture(perTile, () => Math.floor(rnd() * 9) - 1);
  for (const t of base.clean) t.crown = 1 + Math.floor(rnd() * 4);
  // a floating tile over an existing hex, later in clean order
  const host = base.clean[10];
  const floater = { id: 900 + trial, q: host.q, r: host.r, crown: 5, z: 6 };
  base.clean.push(floater);
  base.colsByTile.set(floater.id, OWNED.slice(0, 30).map((o) => ({
    i: STEP * floater.q + o.di, j: STEP * floater.r + o.dj,
    offset: Math.floor(rnd() * 8), bottom: 0, placerPower: null, placerAwakenedId: null,
  })));
  const a = clone(base), b = clone(base);
  const fallsA = erodeOld(a.clean, a.colsByTile);
  const fallsB = erodeNew(b.clean, b.colsByTile);
  const same = JSON.stringify(fallsA) === JSON.stringify(fallsB) && stateOf(a) === stateOf(b);
  console.log(`equivalence trial ${trial} (perTile=${perTile}, falls=${fallsA.length}): ${same ? "IDENTICAL" : "DIFFERS"}`);
  if (!same) equivFail++;
}

/* ── timing at the audit's scales, no falls (audit shape) ── */
const median = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
console.log("\nshaped columns | old scan ms | indexed scan ms (median of 7, index build included)");
for (const perTile of [10, 50, 289]) {
  const base = fixture(perTile, (i, j) => ((i * 7 + j * 13) % 3 + 3) % 3);
  const shaped = perTile * base.clean.length;
  const time = (fn) => {
    const runs = [];
    for (let k = 0; k < 7; k++) {
      const f = clone(base);
      const t0 = performance.now();
      fn(f.clean, f.colsByTile);
      runs.push(performance.now() - t0);
    }
    return median(runs);
  };
  console.log(`${shaped} | ${time(erodeOld).toFixed(2)} | ${time(erodeNew).toFixed(2)}`);
}
if (equivFail) { console.error(`\n${equivFail} equivalence trials DIFFER`); process.exit(1); }
console.log("\nAll equivalence trials identical.");
