// drive-voxel-columns — COLUMN-GRAIN ATTUNEMENT, end to end
// (Amendment 24, Nigel, 2026-12-06), driven through the real
// server's own API on a seeded land — no browser: the seat's
// road is the API road, and the generator leg is measured on
// the served tiles with the real voxelGen module.
//
//   §1 attune individual columns: 30 root acts on one column
//      of the stand tile seal it (offset 1); 30 stone acts
//      seal a second column; every other column and tile
//      stands untouched.
//   §2 persistence: two fresh getTerritory snapshots serve
//      the same difference list — the offsets are stored,
//      not session weather.
//   §3 the bank fills: tide and sky to their lines, fire to
//      9 of 10 — no rise yet (the threshold is EVERY element
//      at 10), height and element unchanged, offsets as §1.
//   §4 the rise: one more fire act completes the bank — the
//      tile rises a tray (height 3 → 4), the bank reads all
//      zero, the element is unchanged, and EVERY column's
//      offset is identical to before the rise. The before /
//      after offset table is printed.
//   §5 the generator carries it: generateLand over the §3
//      and §4 served tile sets shows every column of the
//      tile exactly one level (2 cubes) higher after the
//      rise, with every within-tile difference preserved.
// Run after `npm run build:server`:
//   node scripts/drive-voxel-columns.mjs
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const SCRATCH = join(process.env.HOME, "workspace/drive-columns-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39992";
process.env.WORKSHOP_PASSWORD = "<MASKED_SECRET_001>";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

const BASE = "http://127.0.0.1:39992";
const PW = "voxel-columns-drive-password";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

await import("../server/dist/index.js");
await sleep(2500);

async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data?.data ?? data;
}

const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();

/* ══ THE WORLD: a warden Tender on a small clean land ══════ */
const claim = await call("claimTender", { password: PW, tenderName: "Column Drive Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
// The lighthouse stands LIT: the lit lighthouse shuts the
// wanderer cradle whole (settleWanderers' own law), so no
// dark is born on this land and the war's settles leave its
// trays alone for the drive's duration — an unlit seed lets
// the homeland battle chew the stand tile's trays mid-drive
// (measured: sealed 2 → 0 within a minute), which is the
// game's standing behaviour toward any land, not this
// build's concern.
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 1, 3, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky", "fire"]) {
  db.prepare("INSERT INTO aspect_attunement (owner_key, element, points, lifetime_gains) VALUES (?, ?, 500, 500)").run(ownerKey, el);
}

const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const insTile = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, building, created_at) VALUES (?, ?, ?, ?, ?, 0, NULL, ?)");
const tileIdAt = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hexDist(q, r) > 2) continue;
  const clean = hexDist(q, r) <= 1;
  const id = Number(insTile.run(ownerKey, q, r, "root", clean ? 0 : 1, now).lastInsertRowid);
  tileIdAt.set(`${q},${r}`, id);
}
const T = tileIdAt.get("0,0");
db.prepare("UPDATE territory_tiles SET sealed_trays = 2 WHERE id = ?").run(T);
db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(T, ownerKey);

const territory = async () => (await call("getTerritory", {}, token)).tiles;
const tileOf = (tiles, id) => tiles.find((t) => t.id === id);
const offsetsOf = (tile) => {
  const m = new Map();
  for (const c of tile?.columns ?? []) m.set(`${c.i},${c.j}`, c.offset);
  return m;
};
const attune = (element, colI, colJ) => call("attuneColumn", { element, tileId: T, colI, colJ }, token);

// the stand tile's own columns: its centre and two patch columns
const C1 = { i: 0, j: 0 }, C2 = { i: 1, j: 0 }, C3 = { i: 2, j: 0 };

console.log("§0 the land at birth");
{
  const tiles = await territory();
  const t = tileOf(tiles, T);
  ok("stand tile served clean, height 3, element root", t && !t.cursed && t.height === 3 && t.element === "root", JSON.stringify(t && { h: t.height, el: t.element }));
  ok("no tile carries column state at birth", tiles.every((x) => !x.columns || x.columns.length === 0));
  ok("rise bank reads zero at birth", t && t.riseBank && ["root", "tide", "sky", "stone", "fire"].every((el) => (t.riseBank[el] ?? 0) === 0), JSON.stringify(t?.riseBank));
}

console.log("§1 attune individual columns");
{
  let first;
  for (let n = 0; n < 30; n++) { const r = await attune("root", C1.i, C1.j); if (n === 0) first = r; if (n === 29) var seal1 = r; }
  ok("a warden's act lays exactly 1 point", first.laid === 1, `laid=${first.laid}`);
  ok("the 30th root act seals the column (offset 1, bank 0)", seal1.colSeals === 1 && seal1.colOffset === 1 && seal1.colBank === 0, JSON.stringify(seal1));
  let seal2;
  for (let n = 0; n < 30; n++) { const r = await attune("stone", C2.i, C2.j); if (n === 29) seal2 = r; }
  ok("30 stone acts seal the second column", seal2.colSeals === 1 && seal2.colOffset === 1, JSON.stringify(seal2));
  ok("no rise yet — the bank holds root and stone only", seal2.rose === false && seal2.riseBank.root === 30 && seal2.riseBank.stone === 30 && seal2.riseBank.tide === 0, JSON.stringify(seal2.riseBank));
}

console.log("§2 persistence across fresh snapshots");
let snapMid;
{
  const s1 = await territory();
  const s2 = await territory();
  const o1 = offsetsOf(tileOf(s1, T)), o2 = offsetsOf(tileOf(s2, T));
  ok("snapshot 1: exactly the two shaped columns, each offset 1", o1.size === 2 && o1.get("0,0") === 1 && o1.get("1,0") === 1, JSON.stringify([...o1]));
  ok("snapshot 2 identical — the offsets are stored", JSON.stringify([...o1]) === JSON.stringify([...o2]));
  ok("no other tile carries column state", s1.every((x) => x.id === T || !x.columns || x.columns.length === 0));
  snapMid = s1;
}

console.log("§3 the bank fills — no rise until every element stands at 10");
{
  for (let n = 0; n < 10; n++) await attune("tide", C3.i, C3.j);
  for (let n = 0; n < 10; n++) await attune("sky", C3.i, C3.j);
  let last;
  for (let n = 0; n < 9; n++) last = await attune("fire", C3.i, C3.j);
  ok("fire at 9 of 10 — still no rise", last.rose === false, JSON.stringify(last.riseBank));
  const t = tileOf(await territory(), T);
  ok("bank reads root 30 / stone 30 / tide 10 / sky 10 / fire 9", t.riseBank.root === 30 && t.riseBank.stone === 30 && t.riseBank.tide === 10 && t.riseBank.sky === 10 && t.riseBank.fire === 9, JSON.stringify(t.riseBank));
  ok("height still 3, element still root", t.height === 3 && t.element === "root", JSON.stringify({ height: t.height, element: t.element, sealed: t.traysSealed, grow: t.growPoints }));
  const o = offsetsOf(t);
  // the third column's row is served too — it carries its
  // banked fill (29 points) at offset 0: a column in the
  // making, not yet risen. The law is in the OFFSETS: the
  // two sealed columns stand at 1, nothing else has risen.
  ok("offsets unchanged: the two sealed columns stand at 1, the filling column still at 0", o.get("0,0") === 1 && o.get("1,0") === 1 && (o.get("2,0") ?? 0) === 0 && [...o.values()].every((v) => v === 0 || v === 1), JSON.stringify([...o]));
  snapMid = await territory();
}

console.log("§4 the rise — the bank completes, the tile lifts, the relief rides whole");
let snapAfter;
{
  const res = await attune("fire", C1.i, C1.j);
  ok("the completing act reports the rise", res.rose === true, JSON.stringify(res));
  snapAfter = await territory();
  const t = tileOf(snapAfter, T);
  ok("height 4 — the whole tile rose one tray", t.height === 4, `height=${t.height}`);
  ok("the bank stands spent — every line zero", ["root", "tide", "sky", "stone", "fire"].every((el) => t.riseBank[el] === 0), JSON.stringify(t.riseBank));
  ok("the element did not change", t.element === "root", `element=${t.element}`);
  const before = offsetsOf(tileOf(snapMid, T)), after = offsetsOf(t);
  console.log("  OFFSET TABLE — tile " + T + " (lattice i,j → offset in cubes)");
  console.log("    column      before   after");
  const keys = [...new Set([...before.keys(), ...after.keys()])].sort();
  for (const k of keys) console.log(`    ${k.padEnd(10)}  ${String(before.get(k) ?? 0).padStart(5)}   ${String(after.get(k) ?? 0).padStart(5)}`);
  ok("every column's offset identical before and after the rise", keys.every((k) => (before.get(k) ?? 0) === (after.get(k) ?? 0)));
  ok("the risen columns still stand at 1 and the filling column still at 0 — no column gained or lost shape in the rise", after.get("0,0") === 1 && after.get("1,0") === 1 && (after.get("2,0") ?? 0) === 0);
}

console.log("§5 the generator carries the rise — served tiles through the real voxelGen");
{
  const scratch = mkdtempSync(join(SCRATCH, "gen-"));
  const src = join(scratch, "voxelGen.ts");
  writeFileSync(src, readFileSync(join(root, "client/src/voxelGen.ts"), "utf8"));
  const out = join(scratch, "voxelGen.mjs");
  execFileSync(join(root, "node_modules/.bin/esbuild"), [src, "--bundle", "--format=esm", `--outfile=${out}`], { stdio: "pipe" });
  const gen = await import(out);
  const landBefore = gen.generateLand(snapMid);
  const landAfter = gen.generateLand(snapAfter);
  const gtBefore = landBefore.tiles.find((t) => t.tile.id === T);
  const gtAfter = landAfter.tiles.find((t) => t.tile.id === T);
  let wrong = 0;
  for (const c of gtAfter.columns) {
    const b = landBefore.columns.get(`${c.i},${c.j}`);
    if (!b || c.top !== b.top + 2) wrong++;
  }
  const diffs = (gt) => { const d = []; for (let x = 0; x < gt.columns.length; x++) for (let y = x + 1; y < gt.columns.length; y++) d.push(gt.columns[y].top - gt.columns[x].top); return d; };
  const dB = diffs(gtBefore), dA = diffs(gtAfter);
  ok(`every column of the tile exactly +2 cubes after the rise (${gtAfter.columns.length} columns)`, wrong === 0, `wrong=${wrong}`);
  ok(`all ${dB.length} within-tile differences preserved`, dB.every((v, i) => v === dA[i]));
  const shaped = gtAfter.columns.filter((c) => c.offset > 0);
  ok("the generated land shows the two attunement-raised columns standing above the risen crown", shaped.length === 2 && shaped.every((c) => c.top === gtAfter.crown + c.offset), JSON.stringify(shaped.map((c) => ({ k: `${c.i},${c.j}`, top: c.top, off: c.offset }))));
}

console.log(`\nDRIVE ${fail === 0 ? "PASS" : "FAIL"} — ${pass} ok, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
