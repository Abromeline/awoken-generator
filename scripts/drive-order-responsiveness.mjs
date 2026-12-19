// DRIVE — ORDER RESPONSIVENESS (Nigel, 2026-12-19: "they
// are not obeying immediately and often when selecting
// land tiles i get messages saying the land did not
// respond").
// Causes fixed: company march fired one POST at a time
// (client, parallel now — measured here at the server
// door), clock/read settle chains never yielded to
// incoming orders, spell-point ensure wrote a transaction
// on every read, posts carried no timeout.
// Measures: sequential vs parallel company march wall
// time, spell-point reads' write count, health lag field.
// Run (after npm run build:server): node scripts/drive-order-responsiveness.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const SCRATCH = join(process.env.HOME, "workspace/order-responsiveness-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "drive-scratch-" + Math.random().toString(36).slice(2);
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data).slice(0, 200)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "OrderDrive" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,?,0,0,NULL,?,1,1,10)")
    .run(ownerKey, q, r, "root", now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=?, tender_pos_q=0, tender_pos_r=0 WHERE owner_key=?").run(T(0, 0), ownerKey);
const awIds = [];
const spots = [[0,0],[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1],[2,0]];
for (let n = 0; n < 8; n++) {
  const parts = ["body","arms","head"].map((cat) => ({ source_id: `db:${n}`, name: `O ${cat}`, category: cat, rarity: "common", power: 4, toughness: 2, element: "root" }));
  const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?,'tender','OrderDrive',?,?,3800)")
    .run(`Orderer ${n}`, `Orderer ${n}`, `order/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  awIds.push(awId);
  const [q, r] = spots[n];
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, awId, T(q, r), now, now, q, r, "defense");
}
// spell-point reads write nothing once the row stands
await call("getSpellPoints", {}, token);
const h0 = await (await fetch(`${BASE}/api/health`)).json();
for (let i = 0; i < 30; i++) await call("getSpellPoints", {}, token);
const h1 = await (await fetch(`${BASE}/api/health`)).json();
const spellWrites = ((h1.writeRate?.byTable ?? {}).spell_point_state ?? 0) - ((h0.writeRate?.byTable ?? {}).spell_point_state ?? 0);
check("30 spell-point reads write 0 spell_point_state rows", spellWrites === 0, `writes=${spellWrites}`);
check("health serves eventLoopLagWorstMs", typeof h1.eventLoopLagWorstMs === "number", `lag=${h1.eventLoopLagWorstMs}ms`);
// sequential company march (the old road) vs parallel (the new)
let t0 = Date.now();
for (const id of awIds) await call("setMarch", { awakenedId: id, tileId: T(2, -1) }, token);
const seqMs = Date.now() - t0;
t0 = Date.now();
await Promise.all(awIds.map((id) => call("setMarch", { awakenedId: id, tileId: T(-2, 1) }, token)));
const parMs = Date.now() - t0;
console.log(`  sequential 8 marches ${seqMs}ms · parallel ${parMs}ms`);
check("parallel company march beats sequential", parMs < seqMs, `${parMs}ms < ${seqMs}ms`);
const marching = db.prepare("SELECT COUNT(*) AS n FROM field_placements WHERE owner_key=? AND march_path IS NOT NULL").get(ownerKey).n;
check("all 8 march orders landed", marching === 8, `marching=${marching}`);
// orders land while snapshot reads hammer the land
const reads = Array.from({ length: 6 }, () => call("getTerritory", {}, token).catch(() => null));
t0 = Date.now();
await call("setMarch", { awakenedId: awIds[0], tileId: T(0, 0) }, token);
const orderMs = Date.now() - t0;
await Promise.all(reads);
check("order lands under snapshot-read load", orderMs < 5000, `${orderMs}ms`);
console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
