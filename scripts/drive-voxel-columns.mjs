// drive-voxel-columns — stored tiny columns, the 40-point
// Tender's-choice rise, banked columns lifting the whole
// tile, the three-column standing footprint, and complete
// hexes only. Real server API on a scratch DB, then the real
// generator over served tiles. Run after npm run build:server.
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

{
  const legacy = new Database(join(process.env.DATA_DIR, "app.db"));
  legacy.exec(`CREATE TABLE territory_column_state (
    id INTEGER PRIMARY KEY AUTOINCREMENT, owner_key TEXT NOT NULL,
    tile_id INTEGER NOT NULL, col_i INTEGER NOT NULL, col_j INTEGER NOT NULL,
    offset_cubes INTEGER NOT NULL DEFAULT 0, bank REAL NOT NULL DEFAULT 0,
    UNIQUE (owner_key, tile_id, col_i, col_j))`);
  legacy.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bank) VALUES ('legacy',999,1,2,3,4)").run();
  legacy.close();
}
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

const INCOMPLETE = tileIdAt.get("1,0");
const CURSED = tileIdAt.get("2,0");
db.prepare("UPDATE territory_tiles SET build_stage = 2, rise_bank = ? WHERE id = ?")
  .run(JSON.stringify({ root: 10, tide: 10, sky: 10, stone: 10 }), INCOMPLETE);
db.prepare(`INSERT INTO territory_column_state
  (owner_key,tile_id,col_i,col_j,offset_cubes,bank_root,bank_tide,bank_sky,bank_stone)
  VALUES (?,?,17,0,0,10,10,10,10)`).run(ownerKey, INCOMPLETE);
db.prepare(`INSERT INTO territory_column_state
  (owner_key,tile_id,col_i,col_j,offset_cubes,bank_root,bank_tide,bank_sky,bank_stone)
  VALUES (?,?,34,0,2,10,10,10,10)`).run(ownerKey, CURSED);
const awakenedId = Number(db.prepare(`INSERT INTO awakened
  (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at)
  VALUES ('Column Drive Awokin','Column Drive Awokin','drive/awokin.png','[]','tender','Column Drive Tender',?,?)`)
  .run(ownerKey, now).lastInsertRowid);
db.prepare(`INSERT INTO field_placements
  (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r)
  VALUES (?,?,?,?,?,?,0,0)`).run(ownerKey, ownerKey, awakenedId, T, now, now);

const territory = async () => (await call("getTerritory", {}, token)).tiles;
const tileOf = (tiles, id) => tiles.find((t) => t.id === id);
const offsetsOf = (tile) => {
  const m = new Map();
  for (const c of tile?.columns ?? []) m.set(`${c.i},${c.j}`, c.offset);
  return m;
};
const attune = (element, colI, colJ) => call("attuneColumn", { element, tileId: T, colI, colJ }, token);

const refused = async (name, fn, pattern) => {
  try { await fn(); ok(name, false, "was accepted"); }
  catch (e) { ok(name, pattern.test(String(e.message)), String(e.message)); }
};
const colOf = (t, i, j) => (t.columns ?? []).find((c) => c.i === i && c.j === j);

console.log("§0 birth, migration and eligibility");
{
  const tiles = await territory();
  const t = tileOf(tiles, T);
  ok("existing served height and element kept", t.height === 3 && t.element === "root");
  ok("no column state at birth on the stand tile", !t.columns?.length);
  ok("rise bank has four lines only", JSON.stringify(Object.keys(t.riseBank).sort()) === JSON.stringify(["root","sky","stone","tide"]));
  const legacy = db.prepare("SELECT * FROM territory_column_state WHERE owner_key='legacy'").get();
  ok("migration keeps an old row and adds four bank lines", legacy.offset_cubes === 3 && legacy.bank === 4 && legacy.bank_root === 0 && legacy.bank_stone === 0);
  const inc = tileOf(tiles, INCOMPLETE);
  ok("incomplete hex serves no ready column or bank", !inc.columns?.length && Object.values(inc.riseBank).every((n) => n === 0));
  const cursed = tileOf(tiles, CURSED);
  ok("cursed hex serves no columns", !cursed.columns?.length);
  await refused("incomplete attune refused", () => call("attuneColumn", { element: "root", tileId: INCOMPLETE, colI: 17, colJ: 0 }, token), /not complete/);
  await refused("incomplete column raise refused", () => call("raiseColumn", { tileId: INCOMPLETE, colI: 17, colJ: 0 }, token), /not complete/);
  await refused("incomplete bank refused", () => call("bankColumnAttunement", { tileId: INCOMPLETE, colI: 17, colJ: 0 }, token), /not complete/);
  await refused("incomplete hex raise refused", () => call("raiseHexFromBank", { tileId: INCOMPLETE }, token), /not complete/);
  await refused("cursed attune refused", () => call("attuneColumn", { element: "root", tileId: CURSED, colI: 34, colJ: 0 }, token), /cursed|beyond/);
  await refused("out-of-footprint attune refused", () => attune("root", 2, 0), /standing on those columns/);
  await refused("unclaimed attune refused", () => call("attuneColumn", { element: "root", tileId: T, colI: 0, colJ: 0 }), /403|secret/);
  await refused("another land's hex refused", () => call("raiseHexFromBank", { tileId: 999999 }, token), /not yours/);
}

console.log("§1 three columns, 39 points, fire, then ready");
let footprint;
{
  let last;
  for (const [el, n] of [["root",10],["tide",10],["sky",10],["stone",9]])
    for (let k = 0; k < n; k++) last = await attune(el, 0, 0);
  footprint = last.footprint.map((c) => ({ i: c.i, j: c.j }));
  ok("exactly three standing columns affected", footprint.length === 3, JSON.stringify(footprint));
  ok("39 points is not ready and nothing rose", last.footprint.every((c) => !c.ready && c.offset === 0));
  const fire = await attune("fire", 0, 0);
  ok("fire imbues but does not count for rise", fire.imbuedFire > 0 && fire.footprint.every((c) => !c.ready && c.bank.stone === 9));
  last = await attune("stone", 0, 0);
  ok("10/10/10/10 ready but NOT risen", last.footprint.every((c) => c.ready && c.offset === 0));
  const t = tileOf(await territory(), T);
  ok("only the footprint has rows", t.columns.length === 3 && t.height === 3);
  await refused("full element is not spent again", () => attune("root", 0, 0), /already hold/);
}

console.log("§2 Tender raises one, banks one, then raises the hex");
let snapBeforeHex, snapAfter;
{
  const [a, b, c] = footprint;
  const raised = await call("raiseColumn", { tileId: T, colI: a.i, colJ: a.j }, token);
  ok("raise grows one column only", raised.column.offset === 1 && !raised.column.ready);
  let t = tileOf(await territory(), T);
  ok("the other two stay ready at offset 0", [b,c].every((x) => colOf(t,x.i,x.j).ready && colOf(t,x.i,x.j).offset === 0));
  const banked = await call("bankColumnAttunement", { tileId: T, colI: b.i, colJ: b.j }, token);
  ok("ten complete sets bank into the whole tile", banked.sets === 10 && banked.tileReady);
  snapBeforeHex = await territory();
  t = tileOf(snapBeforeHex, T);
  ok("tile ready at 40 but not auto-risen", t.height === 3 && Object.values(t.riseBank).every((n) => n === 10));
  const beforeOffsets = offsetsOf(t);
  const hex = await call("raiseHexFromBank", { tileId: T }, token);
  snapAfter = await territory();
  t = tileOf(snapAfter, T);
  ok("Tender hex rise: height +1, bank zero, element held", hex.height === 4 && t.height === 4 && t.element === "root" && Object.values(t.riseBank).every((n) => n === 0));
  ok("every offset preserved", JSON.stringify([...offsetsOf(t)]) === JSON.stringify([...beforeOffsets]));
  ok("third ready column still ready", colOf(t,c.i,c.j).ready);
}

console.log("§3 generator carries served state");
{
  const scratch = mkdtempSync(join(SCRATCH, "gen-"));
  const src = join(scratch, "voxelGen.ts");
  writeFileSync(src, readFileSync(join(root, "client/src/voxelGen.ts"), "utf8"));
  const out = join(scratch, "voxelGen.mjs");
  execFileSync(join(root, "node_modules/.bin/esbuild"), [src, "--bundle", "--format=esm", `--outfile=${out}`], { stdio: "pipe" });
  const gen = await import(out);
  const before = gen.generateLand(snapBeforeHex).tiles.find((t) => t.tile.id === T);
  const afterLand = gen.generateLand(snapAfter);
  const after = afterLand.tiles.find((t) => t.tile.id === T);
  ok("289 owned columns", after.columns.length === 289);
  ok("every column exactly +1 hex after tile rise (one level = one hex)", after.columns.every((c, n) => c.top === before.columns[n].top + 1 && c.offset === before.columns[n].offset));
  ok("tops are crown + stored offset only", after.columns.every((c) => c.top === after.crown + c.offset));
  ok("cursed tiles draw no normal columns", afterLand.tiles.filter((t) => t.tile.cursed && !(t.tile.rubbleHeight > 0)).every((t) => t.columns.length === 0));
}

console.log(`\nDRIVE ${fail === 0 ? "PASS" : "FAIL"} — ${pass} ok, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
