// Drive: ORDERS TO PURIFIED GROUND (Nigel, 2026-12-23:
// "all of the orders im making are telling me that it
// crosses cursed ground even if im clicking purified
// territory"). The march road was curse-blind shortest-
// path, then refused if THAT road touched cursed ground —
// so a purified destination beside a cursed shortcut was
// refused for a crossing nobody needed to make. The road
// is now chosen sheltered-aware: purified/kept first.
// Proves on a scratch fixture:
//   §1 purified destination with a cursed shortcut and a
//      longer purified road: order accepted, road walked
//      is the purified one, no cursed tile on it.
//   §2 purified destination ringed wholly by cursed
//      ground: accepted — Awokin never refuse cursed
//      land (Nigel, 2026-12-23).
//   §3 cursed destination, warding down: accepted.
//   §4 single step onto cursed ground: accepted.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-crossed-"));
process.env.PORT = "39993";
process.env.MASTER_CLOCK_TICK_MS = "3000";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

const BASE = "http://127.0.0.1:39993";
let failures = 0, checks = 0;
function check(name, cond, extra = "") {
  checks++;
  if (cond) console.log(`  PASS ${name}`);
  else { failures++; console.log(`  FAIL ${name} ${extra}`); }
}
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

await import("../server/dist/index.js");
let up = false;
for (let i = 0; i < 90 && !up; i++) {
  try { const r = await fetch(BASE + "/api/health"); up = r.ok; } catch {}
  if (!up) await sleep(1000);
}
if (!up) { console.log("SERVER DID NOT BOOT"); process.exit(2); }
console.log("server up");

let token = null;
async function callRaw(action, params = {}) {
  const r = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(params),
  });
  const raw = await r.json().catch(() => ({}));
  return { status: r.status, body: raw, data: raw?.data ?? raw };
}
async function callOk(action, params = {}, note = "") {
  const { status, body, data } = await callRaw(action, params);
  if (status !== 200) throw new Error(`${action} ${note} -> ${status} ${JSON.stringify(body).slice(0, 220)}`);
  return data;
}

const claim = await callOk("claimTender", { password: "crossed-drive-password", tenderName: "Crossed Tender" });
token = claim.token ?? claim.tender?.token;
const req = createRequire(join(process.cwd(), "package.json"));
const Database = req("better-sqlite3");
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
db.pragma("busy_timeout = 5000");
const now0 = Date.now();
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, updated_at) VALUES (?, 3800, 3, 'warden', 'arrow', 100, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now0);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 900, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 900").run(ownerKey, now0);
const heartbeat = () => db.prepare("UPDATE tender_resources SET last_seen_at = ? WHERE owner_key = ?").run(Date.now(), ownerKey);

// Fixture land: cursed sea to ring 6, with one purified
// road: (0,0) -> (0,1) -> (1,1) -> (2,0 destination).
// The shortcut (0,0) -> (1,0) -> (2,0) crosses cursed
// (1,0). A second purified tile (2,2) stands ringed
// wholly by cursed ground.
await callOk("ensureFirstSeed", {}, "first seed");
db.prepare("UPDATE first_seed_events SET state = 'done', rising_live = 0 WHERE owner_key = ?").run(ownerKey);
const ringOf = (t) => Math.max(Math.abs(t.q), Math.abs(t.r), Math.abs(t.q + t.r));
{
  const rows = db.prepare("SELECT * FROM territory_tiles WHERE owner_key = ?").all(ownerKey);
  const sample = rows[0];
  const present = new Set(rows.map(t => `${t.q},${t.r},${t.z}`));
  const cols = Object.keys(sample).filter(c => c !== "id");
  const ins = db.prepare(`INSERT INTO territory_tiles (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`);
  for (let q = -6; q <= 6; q++) for (let r = -6; r <= 6; r++) {
    if (ringOf({ q, r }) > 6 || present.has(`${q},${r},${sample.z}`)) continue;
    ins.run(...cols.map(c => c === "q" ? q : c === "r" ? r : sample[c]));
  }
  const pure = new Set(["0,0", "0,1", "1,1", "2,0", "2,2"]);
  for (const t of db.prepare("SELECT id, q, r FROM territory_tiles WHERE owner_key = ?").all(ownerKey)) {
    if (pure.has(`${t.q},${t.r}`))
      db.prepare("UPDATE territory_tiles SET cursed = 0, curse_hp = NULL, curse_max_hp = NULL WHERE id = ?").run(t.id);
    else {
      const hp = 4 + 6 * ringOf(t);
      db.prepare("UPDATE territory_tiles SET cursed = 1, curse_hp = ?, curse_max_hp = ? WHERE id = ?").run(hp, hp, t.id);
    }
  }
}
const tileAt = (q, r) => db.prepare("SELECT id, q, r, z, cursed FROM territory_tiles WHERE owner_key = ? AND q = ? AND r = ? ORDER BY z LIMIT 1").get(ownerKey, q, r);
const heart = tileAt(0, 0), shortcut = tileAt(1, 0), dest = tileAt(2, 0), island = tileAt(2, 2), cursedDest = tileAt(4, 0);
db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(heart.id, ownerKey);
heartbeat();
await callOk("getTerritory", {}, "settle-in read");
check("fixture stands: destination purified, shortcut cursed", dest.cursed === 0 && shortcut.cursed === 1 && island.cursed === 0);

function makeAwoken(name) {
  const insA = db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', 5, 5, 'root', ?, 'image/png', ?)");
  const parts = ["body", "arms", "head"].map(cat => {
    const id = Number(insA.run(`${name}-${cat}`, cat, `crossed-drive/${name}-${cat}.png`, now0).lastInsertRowid);
    return { id, name: `${name}-${cat}`, category: cat, element: "root" };
  });
  const composition = JSON.stringify(parts.map(p => ({ source_id: `db:${p.id}`, name: p.name, category: p.category, rarity: "common", power: 5, toughness: 5, element: "root" })));
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, 'crossed-drive/one.png', ?, 'tender', 'Crossed Tender', ?, ?)").run(name, name, composition, ownerKey, now0).lastInsertRowid);
}
function placeAwoken(awId, tile) {
  db.prepare("DELETE FROM field_placements WHERE owner_key = ? AND awakened_id = ?").run(ownerKey, awId);
  const pid = Number(db.prepare(`INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at, stance, follow, hp, pos_q, pos_r)
    VALUES (?, ?, ?, ?, ?, 'defense', 0, 99, ?, ?)`).run(ownerKey, awId, tile.id, Date.now(), Date.now(), tile.q, tile.r).lastInsertRowid);
  db.prepare("UPDATE field_placements SET grass_paid_at = ?, press_paid_at = ?, bind_paid_at = ? WHERE id = ?")
    .run(Date.now(), Date.now(), Date.now(), pid);
  return pid;
}
const walker = makeAwoken("Road Walker");
placeAwoken(walker, heart);

console.log("§1 purified destination beside a cursed shortcut");
heartbeat();
const march = await callRaw("setMarch", { awakenedId: walker, tileId: dest.id });
check("order to purified territory is accepted, no false cursed warning",
  march.status === 200, `status=${march.status} body=${JSON.stringify(march.body).slice(0, 200)}`);
{
  const row = db.prepare("SELECT march_path AS p FROM field_placements WHERE owner_key = ? AND awakened_id = ?").get(ownerKey, walker);
  const road = JSON.parse(row.p ?? "[]");
  const cursedIds = new Set(db.prepare("SELECT id FROM territory_tiles WHERE owner_key = ? AND cursed = 1").all(ownerKey).map(t => t.id));
  check("the road walked is the purified road, no cursed tile on it",
    road.length === 4 && road[road.length - 1] === dest.id && !road.some(id => cursedIds.has(id)),
    `road=${JSON.stringify(road)}`);
}

console.log("§2 purified destination ringed by curse — never refused");
placeAwoken(walker, heart);
heartbeat();
const ringed = await callRaw("setMarch", { awakenedId: walker, tileId: island.id });
check("a road that must cross cursed ground is accepted unwarded",
  ringed.status === 200,
  `status=${ringed.status} body=${JSON.stringify(ringed.body).slice(0, 200)}`);

console.log("§3 cursed destination, warding down");
placeAwoken(walker, heart);
heartbeat();
const intoCurse = await callRaw("setMarch", { awakenedId: walker, tileId: cursedDest.id });
check("marching into cursed ground is accepted unwarded",
  intoCurse.status === 200,
  `status=${intoCurse.status} body=${JSON.stringify(intoCurse.body).slice(0, 200)}`);

console.log("§4 single step onto cursed ground, warding down");
placeAwoken(walker, heart);
heartbeat();
const step = await callRaw("moveAwoken", { awakenedId: walker, tileId: shortcut.id });
check("a step onto cursed ground is accepted unwarded",
  step.status === 200,
  `status=${step.status} body=${JSON.stringify(step.body).slice(0, 200)}`);

console.log(`\n${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
