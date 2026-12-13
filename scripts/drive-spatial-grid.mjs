#!/usr/bin/env node
/* drive-spatial-grid — smooth-running Build 2 behaviour
 * drive (server authority, no browser): boots the real
 * server on a scratch DB, seeds clean ground with an
 * unsupported stack, a bastion stack, and Raise/Mine marks,
 * then ticks passiveLivesTick exactly as the 3D seat does
 * and proves the indexed tick keeps the old outcomes:
 * erosion sheds the unsupported top (real brick moved,
 * count conserved), bastion ground never erodes, marked
 * work is taken, and a life mid-leg is left standing.
 * Timing/equivalence at scale: scripts/bench-erosion-scan.mjs.
 * Run (after npm run build:server): node scripts/drive-spatial-grid.mjs
 */
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-spatial-grid-"));
process.env.PORT = "39995";
process.env.WORKSHOP_PASSWORD = "spatial-grid-drive";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39995";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log(`  PASS ${name}`); }
  else { fail++; console.log(`  FAIL ${name} ${detail}`); }
};

await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}

const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Grid Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,200,?) ON CONFLICT(owner_key) DO UPDATE SET energy=200").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays) VALUES (?,?,?,'stone',0,0,NULL,?,1)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,updated_at,tender_tile_id) VALUES (?,3800,3,'warden',100,?,?) ON CONFLICT(owner_key) DO UPDATE SET tender_tile_id=excluded.tender_tile_id").run(ownerKey, now, T(0, 0));
// Unsupported stack: centre column of tile (1,0) at offset 6
// over neighbours at crown. Bastion stack: same at (0,0).
const insCol = db.prepare(`INSERT INTO territory_column_state
  (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset,terraform_mark,terraform_order)
  VALUES (?,?,?,?,?,0,?,?)`);
insCol.run(ownerKey, T(1, 0), 17, 0, 6, null, null);
insCol.run(ownerKey, T(0, 0), 0, 0, 6, null, null);
// Raise mark on (-1,0) centre, Mine mark on (-1,1) centre.
insCol.run(ownerKey, T(-1, 0), -17, 0, 0, "raise", 1);
insCol.run(ownerKey, T(-1, 1), -17, 17, 1, "mine", 1);
// One Stone hand standing on (2,0)... disc r2 has (2,0)? hd=2 yes.
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
blobs.put("grid/aw.png", readFileSync(join(ART, "host-mor-gul-dunn.png")), "image/png");
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const key = `grid/${cat}.png`;
  blobs.put(key, readFileSync(join(ART, "pieces", `mgd-${cat}.png`)), "image/png");
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',1,2,'stone',?,'image/png',?)")
    .run(`Grid ${cat}`, cat, key, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Grid ${cat}`, category: cat, rarity: "common", power: 1, toughness: 2, element: "stone" });
}
const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES ('Grid Stone','Grid Stone','grid/aw.png',?,'tender','Grid Tender',?,?,3800)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,2,0)")
  .run(ownerKey, ownerKey, awId, T(2, 0), now, now);

const offsetOf = (tileId, i, j) => db.prepare(
  "SELECT offset_cubes AS o FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?")
  .get(ownerKey, tileId, i, j)?.o ?? 0;
const brickTotal = () => db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;

const tick1 = await call("passiveLivesTick", {}, token);
check("tick answers with lives", tick1.ok && tick1.lives.length === 1, JSON.stringify(tick1).slice(0, 200));
check("erosion shed the unsupported stack (offset 6 -> lower)", offsetOf(T(1, 0), 17, 0) < 6,
  `offset=${offsetOf(T(1, 0), 17, 0)}`);
check("bastion ground exempt from erosion (offset stays 6)", offsetOf(T(0, 0), 0, 0) === 6,
  `offset=${offsetOf(T(0, 0), 0, 0)}`);
const bricksAfterSeed = brickTotal();
check("brick entities seeded for clean tiles", bricksAfterSeed > 0, `total=${bricksAfterSeed}`);

// More ticks: brick count conserved (erosion moves the same
// brick; work carries the same brick), marks get taken.
let sawWork = tick1.lives.some((l) => ["raise", "mine", "mountain"].includes(l.intent));
for (let k = 0; k < 6; k++) {
  const t = await call("passiveLivesTick", {}, token);
  if (t.lives.some((l) => ["raise", "mine", "mountain"].includes(l.intent))) sawWork = true;
  await sleep(300);
}
check("marked/whim work taken by the hand", sawWork);
check("brick count conserved across ticks", brickTotal() === bricksAfterSeed,
  `${bricksAfterSeed} -> ${brickTotal()}`);

// A life mid-leg (ends in the future) stands unchanged
// across a tick — the changed-only write leaves it be.
const lifeRow = () => JSON.stringify(db.prepare(
  "SELECT * FROM passive_lives WHERE owner_key=?").all(ownerKey));
db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() + 600000, ownerKey);
const before = lifeRow();
await call("passiveLivesTick", {}, token);
check("life mid-leg unchanged across a tick", lifeRow() === before);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
