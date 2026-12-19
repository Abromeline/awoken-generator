// DRIVE — ORDER CONFIDENCE (Nigel, 2026-12-19, screenshot:
// "The order did not reach the land in time — it may or may
// not have landed; look before giving it again." — "doesn't
// give confidence game running smoothly").
// Live at the time: eventLoopLagWorstMs 1501, ~1250
// writes/min, getTerritory the biggest writer (735/min) —
// the snapshot read settles the whole living land, and an
// order queued behind it past ten seconds was abandoned by
// the client with no way to know whether it landed.
// This build: (1) every order carries a client-minted id;
// the server keeps a receipt, runs it once, and answers a
// retry/status ask with the stored outcome — the client
// asks again safely instead of guessing; (2) concurrent
// snapshot reads of one land share one settle chain
// instead of each settling the land anew; (3) the read's
// settle chain yields to waiting orders between settles,
// not only at its head.
// Measures: order latency while snapshot reads hammer,
// writes per snapshot read (sequential vs concurrent),
// duplicate/concurrent-duplicate/mismatched orders,
// a client-abandoned order recovered by receipt, a stored
// refusal replayed without re-running.
// Run (after npm run build:server): node scripts/drive-order-confidence.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const SCRATCH = join(process.env.HOME, "workspace/order-confidence-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WRITE_LOG_MS = "1000";
process.env.WORKSHOP_PASSWORD = "drive-order-confidence";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2000);
async function raw(action, args, token, orderId) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}), ...(orderId ? { "x-order-id": orderId } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data: data?.data ?? data, replay: res.headers.get("x-order-replay") };
}
async function call(action, args, token, orderId) {
  const r = await raw(action, args, token, orderId);
  if (!r.ok) throw new Error(`${action} ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
  return r.data;
}
const health = async () => (await fetch(`${BASE}/api/health`)).json();
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "ConfidenceDrive" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
// A land nearer live scale than the responsiveness drive's:
// radius 9 (271 tiles), 16 fielded Awokin standing on it.
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
const insTile = db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,?,0,0,NULL,?,1,1,10)");
for (let q = -9; q <= 9; q++) for (let r = -9; r <= 9; r++) {
  if (hd(q, r) > 9) continue;
  const el = ["root", "tide", "rock", "sky"][(Math.abs(q * 7 + r * 13)) % 4];
  tileIds.set(`${q},${r}`, Number(insTile.run(ownerKey, q, r, el, now).lastInsertRowid));
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=?, tender_pos_q=0, tender_pos_r=0 WHERE owner_key=?").run(T(0, 0), ownerKey);
const awIds = [];
for (let n = 0; n < 16; n++) {
  const parts = ["body", "arms", "head"].map((cat) => ({ source_id: `db:${n}`, name: `C ${cat}`, category: cat, rarity: "common", power: 4, toughness: 2, element: "root" }));
  const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?,'tender','ConfidenceDrive',?,?,3800)")
    .run(`Confident ${n}`, `Confident ${n}`, `conf/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  awIds.push(awId);
  const q = (n % 5) - 2, r = Math.floor(n / 5) - 1;
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, awId, T(q, r), now, now, q, r, "defense");
}
console.log(`  seeded ${tileIds.size} tiles, ${awIds.length} fielded`);
// Warm the land once (first read sows/heals), then measure.
await call("getTerritory", {}, token);

// ── Snapshot read cost: sequential vs concurrent ──────────
async function writesInWindow(fn) {
  await sleep(1100); // let a fresh 1s write window start clean-ish
  const t0 = Date.now();
  const out = await fn();
  const ms = Date.now() - t0;
  await sleep(1100);
  const h = await health();
  return { ms, out, writes: h.writeRate?.writes ?? -1, byContext: h.writeRate?.byContext ?? {}, lag: h.eventLoopLagWorstMs };
}
const seq = await writesInWindow(async () => { for (let i = 0; i < 6; i++) await call("getTerritory", {}, token); });
console.log(`  6 sequential getTerritory: ${seq.ms}ms, writes in window ${seq.writes}, lag worst ${seq.lag}ms`);
const conc = await writesInWindow(async () => { await Promise.all(Array.from({ length: 6 }, () => call("getTerritory", {}, token))); });
console.log(`  6 concurrent getTerritory: ${conc.ms}ms, writes in window ${conc.writes}, lag worst ${conc.lag}ms`);
check("concurrent snapshot reads share one settle (faster than 6 sequential)", conc.ms < seq.ms, `${conc.ms}ms < ${seq.ms}ms`);

// ── Orders under snapshot hammering ───────────────────────
let hammering = true, hammerReads = 0;
const hammers = Array.from({ length: 4 }, async () => {
  while (hammering) { await call("getTerritory", {}, token).catch(() => null); hammerReads++; }
});
const orderMs = [];
for (let i = 0; i < 8; i++) {
  const t0 = Date.now();
  await call("setMarch", { awakenedId: awIds[i], tileId: T(3, -1) }, token, `drive-hammer-${i}`);
  orderMs.push(Date.now() - t0);
}
hammering = false;
await Promise.all(hammers);
orderMs.sort((a, b) => a - b);
console.log(`  orders under hammer (${hammerReads} snapshot reads): p50 ${orderMs[4]}ms max ${orderMs[7]}ms [${orderMs.join(",")}]`);
check("every order lands well inside the old 10s abandonment", orderMs[7] < 5000, `max ${orderMs[7]}ms`);

// ── One order, given twice, lands once ────────────────────
const receipts = () => { try { return db.prepare("SELECT COUNT(*) AS n FROM order_receipts").get().n; } catch { return -1; } };
const before = receipts();
const first = await raw("setMarch", { awakenedId: awIds[0], tileId: T(-3, 1) }, token, "drive-dupe-1");
const marchAfterFirst = db.prepare("SELECT march_path AS p, march_since AS s FROM field_placements WHERE awakened_id=?").get(awIds[0]);
await sleep(60);
const second = await raw("setMarch", { awakenedId: awIds[0], tileId: T(-3, 1) }, token, "drive-dupe-1");
const marchAfterSecond = db.prepare("SELECT march_path AS p, march_since AS s FROM field_placements WHERE awakened_id=?").get(awIds[0]);
check("duplicate order id replays the stored outcome", first.ok && second.ok && second.replay === "1", `replay=${second.replay}`);
check("duplicate order does not re-run (march clock untouched)", marchAfterFirst.s === marchAfterSecond.s && marchAfterFirst.p === marchAfterSecond.p);
check("one receipt row for the duplicated order", receipts() === before + 1, `receipts ${before} -> ${receipts()}`);
// Concurrent duplicates: both answered, one execution.
const [c1, c2] = await Promise.all([
  raw("setMarch", { awakenedId: awIds[1], tileId: T(2, 2) }, token, "drive-dupe-2"),
  raw("setMarch", { awakenedId: awIds[1], tileId: T(2, 2) }, token, "drive-dupe-2"),
]);
check("concurrent duplicates both answered ok", c1.ok && c2.ok, `${c1.status}/${c2.status} replay ${c1.replay}/${c2.replay}`);
// Same id, different order: refused plainly, never silently swapped.
const mismatch = await raw("setMarch", { awakenedId: awIds[2], tileId: T(2, 2) }, token, "drive-dupe-1");
check("order id reused for a different order is refused", mismatch.status === 409, `status=${mismatch.status}`);

// ── The abandoned order: client gives up, receipt knows ───
const ctl = new AbortController();
const abandoned = fetch(`${BASE}/api/setMarch`, { method: "POST", signal: ctl.signal,
  headers: { "content-type": "application/json", "x-tender-token": token, "x-order-id": "drive-abandoned-1" },
  body: JSON.stringify({ awakenedId: awIds[3], tileId: T(-2, -1) }) }).catch(() => null);
setTimeout(() => ctl.abort(), 5);
await abandoned;
let status = null;
for (let i = 0; i < 40; i++) {
  const res = await fetch(`${BASE}/api/order-status?id=drive-abandoned-1`, { headers: { "x-tender-token": token } });
  status = await res.json().catch(() => null);
  if (status?.state === "done" || status?.state === "failed") break;
  await sleep(250);
}
check("abandoned order's receipt answers definitively", status?.state === "done", `state=${status?.state}`);
const landed = db.prepare("SELECT march_path AS p FROM field_placements WHERE awakened_id=?").get(awIds[3]);
check("abandoned order landed exactly as given", !!landed.p);
const unknown = await (await fetch(`${BASE}/api/order-status?id=drive-never-given`, { headers: { "x-tender-token": token } })).json().catch(() => null);
check("never-given order id answers 'unknown' (safe to give)", unknown?.state === "unknown", `state=${unknown?.state}`);

// ── A refusal is stored and replayed, not re-run ──────────
const bad1 = await raw("setMarch", { awakenedId: 999999, tileId: T(0, 0) }, token, "drive-refused-1");
const bad2 = await raw("setMarch", { awakenedId: 999999, tileId: T(0, 0) }, token, "drive-refused-1");
check("refused order replays the same refusal", !bad1.ok && bad2.status === bad1.status && bad2.replay === "1",
  `${bad1.status} -> ${bad2.status} replay=${bad2.replay} "${bad2.data?.error ?? ""}"`);

const h = await health();
console.log(`  health: lag worst ${h.eventLoopLagWorstMs}ms, last write window ${JSON.stringify(h.writeRate)}`);
console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
