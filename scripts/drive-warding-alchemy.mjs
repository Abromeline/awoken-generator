// Drive: THE WARDING, KEPT ROADS, DEPTH PRESSURE AND
// ALCHEMY (Dark Builds, Build 2 — Nigel 2026-11-20).
// Proves the build end to end on a scratch fixture DB:
//   §1 the road rule — march, single step and the Tender's
//      own travel all refuse cursed ground while the
//      warding is down; the warding raises by one tap; a
//      march crosses cursed ground under it; the purse
//      drains at the thickest band under the party (an
//      exact 3/s on thick ground); the crossed road is
//      KEPT and served.
//   §2 a second company crosses the kept road with the
//      warding DOWN (kept ground is free to cross); the
//      keeping expires and the road is ordinary cursed
//      ground again (the return march is refused).
//   §3 a road-keeper — an Awokin under an ordered Defence
//      (the fixture writes the order's own record,
//      stance + stance_ordered, as setStance stamps them) —
//      holds its tile kept past its span and takes no harm
//      there with the warding down.
//   §4 the purse empties, the warding falls on its own,
//      and the harm begins on an unkept tile: the shield
//      burns before HP, at the tile's band per second.
//   §5 a tendril grown by the away-settle severs a kept
//      road: kept tiles it grows onto and everything
//      farther from purified ground lose their keeping.
//   §6 depth pressure: a party deep in the curse draws
//      more births around it than a party at the edge —
//      counted on ground the standing cradle never births
//      on (it births only on the outermost ring), with the
//      Tender weaponless by fixture so his referee cannot
//      thin the count.
//   §7 alchemy: every family brews at every strength
//      consuming EXACTLY its recipe (the table below is
//      written out in full, independent of the server's —
//      including the Bright Keeper-candidate line and the
//      Grand catalyst), and every effect lands: mends of
//      10 / 25 / full, the Vigor ladder and its cap, the
//      Veil's levels and its harm-halving and drain-
//      halving, sprig counts, a shrub, a bramble and a
//      Moon Shroom standing in the world, Bright light at
//      FAINT / FIGHTING / FIGHTING+spill read off the
//      served tiles' own light, and the reach refusal.
// Fixture hands (placements, stands, watermarks, reagent
// stock) only shorten or stage what play would do slowly;
// every behaviour asserted is the server's own machinery
// answering real API calls. Server-side behaviour — the
// face's drawing is proven by the client build, the served
// warding/alchemy state is asserted here; this rig
// produces no screenshot.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-warding-"));
process.env.PORT = "39992";
process.env.MASTER_CLOCK_TICK_MS = "3000";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

const BASE = "http://127.0.0.1:39992";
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
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const { status, body, data } = await callRaw(action, params);
      if (status === 200) return data;
      const msg = JSON.stringify(body).slice(0, 220);
      if (!/SQLITE_IOERR|ECONNRESET/.test(msg) || attempt === 5) throw new Error(`${action} ${note} -> ${status} ${msg}`);
    } catch (e) {
      if (!/ECONNRESET|fetch failed/.test(String(e)) || attempt === 5) throw e;
    }
    await sleep(700);
  }
}

const claim = await callOk("claimTender", { password: "warding-drive-password", tenderName: "Warding Tender" });
token = claim.token;
const req = createRequire(join(process.cwd(), "package.json"));
const Database = req("better-sqlite3");
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
db.pragma("busy_timeout = 5000");
const now0 = Date.now();
// A WARDEN tender: the Runewright's curse relief reads 0
// for him (no study stars stand), so the harm reckonings
// below are exact.
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, updated_at) VALUES (?, 3800, 3, 'warden', 'arrow', 100, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now0);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 900, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 900").run(ownerKey, now0);
const heartbeat = () => db.prepare("UPDATE tender_resources SET last_seen_at = ? WHERE owner_key = ?").run(Date.now(), ownerKey);
const energy = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key = ?").get(ownerKey).energy;
const setEnergy = (n) => db.prepare("UPDATE tender_resources SET energy = ? WHERE owner_key = ?").run(n, ownerKey);

// ── §0 The fixture land: a purified heart (ring ≤ 1) in a
// cursed sea reaching ring 6, every cursed tile at its
// full standing thickness (4 + 6·ring).
await callOk("ensureFirstSeed", {}, "first seed");
db.prepare("UPDATE first_seed_events SET state = 'done', rising_live = 0 WHERE owner_key = ?").run(ownerKey);
const ringOf = (t) => Math.max(Math.abs(t.q), Math.abs(t.r), Math.abs(t.q + t.r));
const hexDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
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
  const setCursed = db.prepare("UPDATE territory_tiles SET cursed = 1, curse_hp = ?, curse_max_hp = ? WHERE id = ?");
  const setPure = db.prepare("UPDATE territory_tiles SET cursed = 0, curse_hp = NULL, curse_max_hp = NULL WHERE id = ?");
  for (const t of db.prepare("SELECT id, q, r FROM territory_tiles WHERE owner_key = ?").all(ownerKey)) {
    const rg = ringOf(t);
    if (rg <= 1) setPure.run(t.id);
    else setCursed.run(4 + 6 * rg, 4 + 6 * rg, t.id);
  }
}
const tileAt = (q, r) => db.prepare("SELECT id, q, r, z, cursed, curse_hp AS curseHp, curse_max_hp AS curseMaxHp, sprigs FROM territory_tiles WHERE owner_key = ? AND q = ? AND r = ? ORDER BY z LIMIT 1").get(ownerKey, q, r);
const tileRow = (id) => db.prepare("SELECT id, q, r, z, cursed, curse_hp AS curseHp, curse_max_hp AS curseMaxHp, sprigs FROM territory_tiles WHERE id = ?").get(id);
const allTiles = () => db.prepare("SELECT id, q, r, z, cursed FROM territory_tiles WHERE owner_key = ?").all(ownerKey);
const heart = tileAt(0, 0);
db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(heart.id, ownerKey);
try { db.prepare("UPDATE tender_attention SET starfall_anchor_at = ?, starfall_seen_at = ? WHERE owner_key = ?").run(Date.now(), Date.now(), ownerKey); } catch {}
heartbeat();
await callOk("getTerritory", {}, "settle-in read");
check("the fixture land stands whole", allTiles().length >= 120, `tiles=${allTiles().length}`);

function makeAwoken(name, element, power, toughness = power) {
  const insA = db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', ?, ?, ?, ?, 'image/png', ?)");
  const parts = ["body", "arms", "head"].map(cat => {
    const id = Number(insA.run(`${name}-${cat}`, cat, power, toughness, element, `warding-drive/${name}-${cat}.png`, now0).lastInsertRowid);
    return { id, name: `${name}-${cat}`, category: cat, element };
  });
  const composition = JSON.stringify(parts.map(p => ({ source_id: `db:${p.id}`, name: p.name, category: p.category, rarity: "common", power, toughness, element: p.element })));
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, 'warding-drive/one.png', ?, 'tender', 'Warding Tender', ?, ?)").run(name, name, composition, ownerKey, now0).lastInsertRowid);
}
function placeAwoken(awId, tile, opts = {}) {
  db.prepare("DELETE FROM field_placements WHERE owner_key = ? AND awakened_id = ?").run(ownerKey, awId);
  const pid = Number(db.prepare(`INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at, stance, follow, hp, pos_q, pos_r, shield, shield_max, stance_ordered)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`).run(ownerKey, awId, tile.id, Date.now(), Date.now(), opts.stance ?? "defense", opts.hp ?? 99, tile.q, tile.r, opts.shield ?? null, opts.shieldMax ?? null, opts.stanceOrdered ?? 0).lastInsertRowid);
  db.prepare("UPDATE field_placements SET grass_paid_at = ?, press_paid_at = ?, bind_paid_at = ? WHERE id = ?")
    .run(Date.now(), Date.now(), Date.now(), pid);
  return pid;
}
const placementOf = (awId) => db.prepare("SELECT id, tile_id AS tileId, hp, shield, shield_max AS shieldMax, curse_since AS curseSince FROM field_placements WHERE owner_key = ? AND awakened_id = ?").get(ownerKey, awId);
const keptIds = () => new Set(db.prepare("SELECT tile_id AS tileId FROM kept_tiles WHERE owner_key = ? AND kept_until > ?").all(ownerKey, Date.now()).map(r => r.tileId));
const clearWanderers = () => db.prepare("DELETE FROM homeland_wanderers WHERE owner_key = ?").run(ownerKey);

const T10 = tileAt(1, 0), T20 = tileAt(2, 0), T30 = tileAt(3, 0), T40 = tileAt(4, 0);
check("the road tiles stand cursed at their bands", T20.curseMaxHp === 16 && T30.curseMaxHp === 22 && T40.curseMaxHp === 28,
  `t20=${T20.curseMaxHp} t30=${T30.curseMaxHp} t40=${T40.curseMaxHp}`);

// ── §1 The road rule, the raise, the march, the drain,
// the kept road.
console.log("§1 the warding and the road");
const walker = makeAwoken("Road Walker", "root", 5);
placeAwoken(walker, T10);
{
  // Nigel, 2026-12-23: Awokin never refuse orders into
  // cursed land — warding is protection, not permission.
  const marchTry = await callRaw("setMarch", { awakenedId: walker, tileId: T30.id });
  check("a march into the curse is accepted while the warding is down",
    marchTry.status === 200, `status=${marchTry.status} body=${JSON.stringify(marchTry.body).slice(0, 140)}`);
  placeAwoken(walker, T10);
  const stepTry = await callRaw("moveAwoken", { awakenedId: walker, tileId: T20.id });
  check("a single step into the curse is accepted while the warding is down", stepTry.status === 200, `status=${stepTry.status}`);
  placeAwoken(walker, T10);
  const travelTry = await callRaw("setTenderTile", { tileId: T20.id });
  check("the Tender's own travel into the curse is accepted while the warding is down",
    travelTry.status === 200, `status=${travelTry.status}`);
  await callOk("setTenderTile", { tileId: heart.id }, "the Tender returns before the raise");
}
const raised = await callOk("setWarding", { raised: true }, "raise the warding");
check("one tap raises the warding", raised.ok === true && raised.raised === true && raised.warding.raised === true);
setEnergy(500);
heartbeat();
await callOk("setMarch", { awakenedId: walker, tileId: T30.id }, "the warded march");
let arrived = false;
for (let i = 0; i < 45 && !arrived; i++) {
  heartbeat();
  await callOk("getTerritory", {}, "march polling");
  arrived = placementOf(walker)?.tileId === T30.id;
  if (!arrived) await sleep(2000);
}
check("the warded march crossed the cursed road and arrived", arrived);
check("the crossing cost the purse (march price and the warding's drain)", energy() < 500, `energy=${energy()}`);
{
  const kept = keptIds();
  check("the crossed road is kept — both cursed tiles of it", kept.has(T20.id) && kept.has(T30.id), `kept=${[...kept].join(",")}`);
  const served = await callOk("getTerritory", {}, "kept serving");
  check("the kept road is served to the face", (served.warding?.keptTileIds ?? []).includes(T20.id) && (served.warding?.keptTileIds ?? []).includes(T30.id));
  check("the warding stands served raised", served.warding?.raised === true);
}
// THE EXACT DRAIN: the Tender stands alone on thick
// unkept ground (4,0) — band 3 — with the company's tile
// kept behind him. Ten aged seconds must cost exactly 30.
db.prepare("DELETE FROM kept_tiles WHERE owner_key = ? AND tile_id = ?").run(ownerKey, T40.id);
await callOk("setTenderTile", { tileId: T40.id }, "the Tender walks in under the warding");
setEnergy(500);
db.prepare("UPDATE warding_state SET settled_at = ? WHERE owner_key = ?").run(Date.now() - 10000, ownerKey);
heartbeat();
await callOk("getTerritory", {}, "the drain read");
check("the drain is exact: ten seconds on thick ground at 3/s", energy() === 470, `energy=${energy()}`);
await callOk("setTenderTile", { tileId: heart.id, posQ: heart.q, posR: heart.r }, "the Tender returns");

// ── §2 A kept road crossed free, and its expiry.
console.log("§2 kept roads");
await callOk("setWarding", { raised: false }, "drop the warding");
const second = makeAwoken("Second Company", "root", 5);
placeAwoken(second, T10);
await callOk("setMarch", { awakenedId: second, tileId: T30.id }, "the free crossing");
let arrived2 = false;
for (let i = 0; i < 45 && !arrived2; i++) {
  heartbeat();
  await callOk("getTerritory", {}, "crossing polling");
  arrived2 = placementOf(second)?.tileId === T30.id;
  if (!arrived2) await sleep(2000);
}
check("a second company crossed the kept road with the warding down", arrived2);
db.prepare("UPDATE kept_tiles SET kept_until = 1000 WHERE owner_key = ?").run(ownerKey);
heartbeat();
const afterExpiry = await callOk("getTerritory", {}, "expiry read");
check("expired keeping lapses — no kept tiles are served", (afterExpiry.warding?.keptTileIds ?? []).length === 0,
  `kept=${JSON.stringify(afterExpiry.warding?.keptTileIds)}`);
{
  const backTry = await callRaw("setMarch", { awakenedId: second, tileId: T10.id });
  check("the lapsed road is ordinary cursed ground — the return march is still accepted unwarded (never refuse cursed land)", backTry.status === 200, `status=${backTry.status}`);
  // Stand the company back down: a standing march road
  // under a later-raised warding would keep its tiles
  // (§4 needs T30 ordinary cursed ground).
  placeAwoken(second, T30);
}

// ── §3 The road-keeper.
console.log("§3 the road-keeper");
clearWanderers();
const keeper = makeAwoken("Road Keeper", "root", 5);
const keeperPid = placeAwoken(keeper, T20, { stance: "defense", stanceOrdered: 1, hp: 50, shield: 12, shieldMax: 12 });
heartbeat();
await callOk("getTerritory", {}, "keeper read");
check("the keeper's tile is kept while it stands there", keptIds().has(T20.id));
db.prepare("UPDATE kept_tiles SET kept_until = ? WHERE owner_key = ? AND tile_id = ?").run(Date.now() + 5000, ownerKey, T20.id);
heartbeat();
await callOk("getTerritory", {}, "keeper hold read");
{
  const row = db.prepare("SELECT kept_until AS keptUntil FROM kept_tiles WHERE owner_key = ? AND tile_id = ?").get(ownerKey, T20.id);
  check("the keeper holds the tile open — its keeping is renewed past its span", !!row && row.keptUntil > Date.now() + 50 * 60 * 1000,
    `keptUntil=${row?.keptUntil} now=${Date.now()}`);
}
db.prepare("UPDATE field_placements SET curse_since = ? WHERE id = ?").run(Date.now() - 30000, keeperPid);
heartbeat();
await callOk("getTerritory", {}, "keeper harm read");
{
  const p = placementOf(keeper);
  check("the keeper takes no harm on its kept tile, warding down", p.hp === 50 && p.shield === 12, `hp=${p.hp} shield=${p.shield}`);
}

// ── §4 The purse empties, the warding falls, the harm
// begins.
console.log("§4 the fall and the harm");
clearWanderers();
const subject = makeAwoken("Deep Subject", "root", 5);
const subjectPid = placeAwoken(subject, T30, { hp: 99, shield: 20, shieldMax: 20 });
db.prepare("DELETE FROM kept_tiles WHERE owner_key = ? AND tile_id = ?").run(ownerKey, T30.id);
await callOk("setWarding", { raised: true }, "raise for the fall");
db.prepare("UPDATE field_placements SET curse_since = ? WHERE id = ?").run(Date.now() - 30000, subjectPid);
heartbeat();
await callOk("getTerritory", {}, "sheltered read");
{
  const p = placementOf(subject);
  check("while the warding stands, the standing company takes no curse harm", p.shield === 20 && p.hp === 99, `hp=${p.hp} shield=${p.shield}`);
}
setEnergy(3);
db.prepare("UPDATE warding_state SET settled_at = ? WHERE owner_key = ?").run(Date.now() - 10000, ownerKey);
heartbeat();
const fallRead = await callOk("getTerritory", {}, "the fall read");
check("the purse emptied and the warding fell on its own", fallRead.warding?.raised === false && energy() === 0,
  `raised=${fallRead.warding?.raised} energy=${energy()}`);
db.prepare("UPDATE field_placements SET curse_since = ? WHERE id = ?").run(Date.now() - 10000, subjectPid);
heartbeat();
await callOk("getTerritory", {}, "first harm read");
{
  const p = placementOf(subject);
  // The aged window is ten seconds plus the real
  // milliseconds between the fixture and the settle — the
  // rate is proven to a twentieth of a point, not to the
  // millisecond.
  check("the harm begins — ten seconds at mid band (2/s) burns the shield first", p.shield === 0 && p.hp <= 99 && p.hp > 98.5, `hp=${p.hp} shield=${p.shield}`);
}
db.prepare("UPDATE field_placements SET curse_since = ? WHERE id = ?").run(Date.now() - 10000, subjectPid);
heartbeat();
await callOk("getTerritory", {}, "second harm read");
{
  const p = placementOf(subject);
  check("with the shield spent, the harm reaches HP at the same rate", p.hp <= 79 && p.hp > 78.5, `hp=${p.hp}`);
}

// ── §5 The tendril severs a kept road.
console.log("§5 the sever");
db.prepare("DELETE FROM field_placements WHERE owner_key = ? AND awakened_id = ?").run(ownerKey, keeper);
{
  const now = Date.now();
  const insKept = db.prepare("INSERT INTO kept_tiles (owner_key, tile_id, kept_until) VALUES (?, ?, ?) ON CONFLICT(owner_key, tile_id) DO UPDATE SET kept_until = excluded.kept_until");
  for (const t of allTiles()) {
    const rg = ringOf(t);
    if (t.cursed && rg >= 2 && rg <= 3) insKept.run(ownerKey, t.id, now + 3600 * 1000);
  }
}
const keptBefore = keptIds();
check("a kept region stands on rings 2–3", keptBefore.size >= 20, `kept=${keptBefore.size}`);
// The plane distance of every tile, the sever's own
// measure, mirrored for the assertions.
const planeDist = (() => {
  const present = new Map(allTiles().map(t => [`${t.q},${t.r}`, t]));
  const dist = new Map();
  const queue = [];
  for (const t of allTiles()) if (!t.cursed && !dist.has(t.id)) { dist.set(t.id, 0); queue.push(t); }
  while (queue.length) {
    const cur = queue.shift();
    const d = dist.get(cur.id);
    for (const [dq, dr] of [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]) {
      const n = present.get(`${cur.q + dq},${cur.r + dr}`);
      if (n && !dist.has(n.id)) { dist.set(n.id, d + 1); queue.push(n); }
    }
  }
  return dist;
})();
db.prepare("UPDATE away_change_state SET seen_at = seen_at - ? WHERE owner_key = ?").run(5 * 3600 * 1000, ownerKey);
heartbeat();
await callOk("getTerritory", {}, "the return that grows the tendril");
const tendrilTiles = db.prepare("SELECT tile_id AS tileId FROM dark_tendrils WHERE owner_key = ?").all(ownerKey).map(r => r.tileId);
check("the absence raised a Root and grew its tendril", db.prepare("SELECT COUNT(*) AS n FROM dark_roots WHERE owner_key = ?").get(ownerKey).n === 1 && tendrilTiles.length >= 3,
  `tendrils=${tendrilTiles.length}`);
{
  const keptAfter = keptIds();
  check("the sever cut the kept region down", keptAfter.size < keptBefore.size, `before=${keptBefore.size} after=${keptAfter.size}`);
  const severedTendrilTiles = tendrilTiles.filter(id => keptBefore.has(id));
  check("every tendril tile that stood kept lost its keeping", severedTendrilTiles.length >= 1 && severedTendrilTiles.every(id => !keptAfter.has(id)),
    `severed=${severedTendrilTiles.join(",")}`);
  const nearSurvivors = [...keptAfter].filter(id => (planeDist.get(id) ?? 99) <= 1 && !tendrilTiles.includes(id));
  check("kept tiles nearer purified ground than the cut still stand", nearSurvivors.length >= 1, `survivors=${nearSurvivors.length}`);
  check("no purified tile was re-cursed by the growth", allTiles().filter(t => ringOf(t) <= 1).every(t => !t.cursed));
}

// ── §6 Depth pressure.
console.log("§6 depth pressure");
db.prepare("DELETE FROM field_placements WHERE owner_key = ?").run(ownerKey);
db.prepare("UPDATE tender_progress SET weapon_key = NULL WHERE owner_key = ?").run(ownerKey);
const zoneCount = (stand) => {
  const zone = allTiles().filter(t => t.cursed && ringOf(t) <= 5 && hexDist(t, stand) <= 2).map(t => t.id);
  if (!zone.length) return 0;
  return db.prepare(`SELECT COUNT(*) AS n FROM homeland_wanderers WHERE owner_key = ? AND tile_id IN (${zone.map(() => "?").join(",")})`).get(ownerKey, ...zone).n;
};
async function pressurePhase(standTile, label) {
  clearWanderers();
  db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(standTile.id, ownerKey);
  db.prepare("INSERT INTO depth_pressure_state (owner_key, anchor_at, settled_beats) VALUES (?, ?, 0) ON CONFLICT(owner_key) DO UPDATE SET anchor_at = excluded.anchor_at, settled_beats = 0")
    .run(ownerKey, Date.now() - 40 * 45000);
  for (let i = 0; i < 6; i++) {
    db.prepare("UPDATE depth_pressure_state SET anchor_at = ?, settled_beats = 0 WHERE owner_key = ?").run(Date.now() - 40 * 45000, ownerKey);
    heartbeat();
    await callOk("getTerritory", {}, `${label} pressure read`);
  }
  return zoneCount(standTile);
}
const shallowCount = await pressurePhase(T20, "shallow");
const deepCount = await pressurePhase(T40, "deep");
check("depth pressure births more around a deep party than a shallow one", deepCount > shallowCount && deepCount >= 8,
  `shallow=${shallowCount} deep=${deepCount}`);
db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(heart.id, ownerKey);

// ── §7 Alchemy.
console.log("§7 alchemy");
const REAGENT_KEYS = ["dream-shroom", "ember-ash", "fray-ash", "hollow-silk", "moon-petal", "root-sap", "rune-shard", "shadow-matter", "sky-salt", "star-seed", "stone-dust", "tidewater"];
const invKeyOf = (rk) => rk === "rune-shard" ? "rune-shard" : `reagent:${rk}`;
for (const rk of REAGENT_KEYS) {
  db.prepare("INSERT INTO tender_inventory (owner_key, item_key, qty, updated_at) VALUES (?, ?, 60, ?) ON CONFLICT(owner_key, item_key) DO UPDATE SET qty = 60")
    .run(ownerKey, invKeyOf(rk), now0);
}
const invQty = (key) => db.prepare("SELECT qty FROM tender_inventory WHERE owner_key = ? AND item_key = ?").get(ownerKey, key)?.qty ?? 0;
const reagentQtys = () => Object.fromEntries(REAGENT_KEYS.map(rk => [rk, invQty(invKeyOf(rk))]));
// The recipes, written out in full — the design's table
// with the Bright line on the Keeper candidate (Sky Salt
// + Star Seed at the base; Ember Ash joins at Strong) and
// every Grand carrying the Shadow Matter catalyst.
const RECIPES = {
  mending: { lesser: { "moon-petal": 1, "tidewater": 1 }, strong: { "moon-petal": 1, "tidewater": 1, "root-sap": 1 }, grand: { "moon-petal": 1, "tidewater": 1, "root-sap": 1, "shadow-matter": 1 } },
  veil: { lesser: { "hollow-silk": 1 }, strong: { "hollow-silk": 1, "rune-shard": 1 }, grand: { "hollow-silk": 1, "rune-shard": 1, "shadow-matter": 1 } },
  vigor: { lesser: { "ember-ash": 1, "sky-salt": 1 }, strong: { "ember-ash": 1, "sky-salt": 1, "star-seed": 1 }, grand: { "ember-ash": 1, "sky-salt": 1, "star-seed": 1, "shadow-matter": 1 } },
  sprig: { lesser: { "root-sap": 1 }, strong: { "root-sap": 1, "tidewater": 1 }, grand: { "root-sap": 1, "tidewater": 1, "shadow-matter": 1 } },
  shrub: { lesser: { "root-sap": 2 }, strong: { "root-sap": 2, "stone-dust": 1 }, grand: { "root-sap": 2, "stone-dust": 1, "shadow-matter": 1 } },
  bramble: { lesser: { "root-sap": 1, "fray-ash": 1 }, strong: { "root-sap": 1, "fray-ash": 1, "stone-dust": 1 }, grand: { "root-sap": 1, "fray-ash": 1, "stone-dust": 1, "shadow-matter": 1 } },
  dream: { lesser: { "dream-shroom": 2 }, strong: { "dream-shroom": 2, "tidewater": 1 }, grand: { "dream-shroom": 2, "tidewater": 1, "shadow-matter": 1 } },
  bright: { lesser: { "sky-salt": 1, "star-seed": 1 }, strong: { "sky-salt": 1, "star-seed": 1, "ember-ash": 1 }, grand: { "sky-salt": 1, "star-seed": 1, "ember-ash": 1, "shadow-matter": 1 } },
};
{
  const served = await callOk("getTerritory", {}, "the brewing shelf");
  check("the brewing shelf is served — eight families, three strengths each",
    (served.alchemy?.families ?? []).length === 8 && served.alchemy.families.every(f => f.strengths.length === 3));
  const brightLesser = served.alchemy.families.find(f => f.key === "bright")?.strengths.find(s => s.key === "lesser");
  check("the served Bright line is the Keeper candidate (Sky Salt + Star Seed)",
    !!brightLesser && brightLesser.lines.length === 2 && brightLesser.lines.every(l => ["sky-salt", "star-seed"].includes(l.reagent)),
    `lines=${JSON.stringify(brightLesser?.lines)}`);
}
// Brew one family at all three strengths, proving each
// recipe's exact consumption — brewed and used family by
// family, so the bag's thirty stacks are never crowded.
async function brewFamily(family) {
  for (const [strength, lines] of Object.entries(RECIPES[family])) {
    const before = reagentQtys();
    const potionBefore = invQty(`potion:${family}:${strength}`);
    const brewed = await callOk("brewPotion", { family, strength }, `brew ${family} ${strength}`);
    const after = reagentQtys();
    const exact = REAGENT_KEYS.every(rk => after[rk] === before[rk] - (lines[rk] ?? 0));
    check(`brew ${family} ${strength} consumes exactly its recipe`, exact && brewed.itemKey === `potion:${family}:${strength}`,
      `before=${JSON.stringify(before)} after=${JSON.stringify(after)}`);
    check(`the brewed ${family} ${strength} rests in the bag as its own stack`, invQty(`potion:${family}:${strength}`) === potionBefore + 1);
  }
}
await brewFamily("mending");
// Mending: 10 / 25 / full, on a purified tile where no
// curse can nibble the numbers between fixture and pour.
const patient = makeAwoken("Patient", "root", 5, 40);
const patientPid = placeAwoken(patient, T10, { hp: 5 });
await callOk("usePotion", { itemKey: "potion:mending:lesser", awakenedId: patient }, "lesser mend");
check("the Lesser Mending heals 10", placementOf(patient).hp === 15, `hp=${placementOf(patient).hp}`);
db.prepare("UPDATE field_placements SET hp = 5 WHERE id = ?").run(patientPid);
await callOk("usePotion", { itemKey: "potion:mending:strong", awakenedId: patient }, "strong mend");
check("the Strong Mending heals 25", placementOf(patient).hp === 30, `hp=${placementOf(patient).hp}`);
db.prepare("UPDATE field_placements SET hp = 5 WHERE id = ?").run(patientPid);
await callOk("usePotion", { itemKey: "potion:mending:grand", awakenedId: patient }, "grand mend");
const fullHp = placementOf(patient).hp;
db.prepare("UPDATE field_placements SET hp = 1 WHERE id = ?").run(patientPid);
await callOk("brewPotion", { family: "mending", strength: "grand" }, "a second grand mend");
await callOk("usePotion", { itemKey: "potion:mending:grand", awakenedId: patient }, "grand mend again");
check("the Grand Mending heals full — the same whole measure from any wound", fullHp >= 40 && placementOf(patient).hp === fullHp,
  `full=${fullHp} again=${placementOf(patient).hp}`);
// Vigor: the ladder, then the cap found by drinking to it.
// The purse's max is 10 + a power-scaled bonus per Awoken
// held (calculateMaxEnergy's own law) — a company of
// bearers is minted by fixture so the cap stands above
// the ladder's whole 600 and every rung lands exact.
for (let i = 0; i < 80; i++) makeAwoken(`Purse Bearer ${i}`, "root", 5);
await brewFamily("vigor");
setEnergy(0);
await callOk("usePotion", { itemKey: "potion:vigor:lesser" }, "lesser vigor");
check("the Lesser Vigor gives 50", energy() === 50, `energy=${energy()}`);
await callOk("usePotion", { itemKey: "potion:vigor:strong" }, "strong vigor");
check("the Strong Vigor gives 150 more", energy() === 200, `energy=${energy()}`);
await callOk("usePotion", { itemKey: "potion:vigor:grand" }, "grand vigor");
const afterGrand = energy();
let purseMax = afterGrand;
for (let i = 0; i < 8; i++) {
  await callOk("brewPotion", { family: "vigor", strength: "grand" }, "cap hunting brews");
  await callOk("usePotion", { itemKey: "potion:vigor:grand" }, "cap hunting drinks");
  if (energy() === purseMax) break;
  purseMax = energy();
}
check("the Grand Vigor lands at the ladder's 400 or the purse's cap, whichever is lower — and the cap then holds",
  afterGrand === Math.min(600, purseMax) && energy() === purseMax,
  `afterGrand=${afterGrand} max=${purseMax} energy=${energy()}`);
// The Veil: its levels served, its harm halved, and the
// Grand's drain halved.
await brewFamily("veil");
await callOk("usePotion", { itemKey: "potion:veil:lesser" }, "lesser veil");
{
  const served = await callOk("getTerritory", {}, "veil serving");
  check("the Lesser Veil stands served at level 1 for five minutes",
    served.warding?.veil?.level === 1 && Math.abs(served.warding.veil.until - (Date.now() + 5 * 60 * 1000)) < 60000,
    `veil=${JSON.stringify(served.warding?.veil)}`);
}
clearWanderers();
const veiled = makeAwoken("Veiled Subject", "root", 5);
const veiledPid = placeAwoken(veiled, T30, { hp: 200, shield: 0, shieldMax: 0 });
db.prepare("DELETE FROM kept_tiles WHERE owner_key = ? AND tile_id = ?").run(ownerKey, T30.id);
db.prepare("UPDATE field_placements SET curse_since = ? WHERE id = ?").run(Date.now() - 10000, veiledPid);
heartbeat();
await callOk("getTerritory", {}, "veiled harm read");
check("under a Lesser Veil the curse harm is halved — ten seconds at mid band lands 10", placementOf(veiled).hp <= 190 && placementOf(veiled).hp > 189.5,
  `hp=${placementOf(veiled).hp}`);
await callOk("usePotion", { itemKey: "potion:veil:grand" }, "grand veil");
db.prepare("DELETE FROM kept_tiles WHERE owner_key = ? AND tile_id = ?").run(ownerKey, T40.id);
await callOk("setWarding", { raised: true }, "raise under the Grand Veil");
await callOk("setTenderTile", { tileId: T40.id }, "the Tender stands thick under the Grand Veil");
setEnergy(500);
db.prepare("UPDATE warding_state SET settled_at = ? WHERE owner_key = ?").run(Date.now() - 10000, ownerKey);
heartbeat();
await callOk("getTerritory", {}, "halved drain read");
check("under a Grand Veil the warding drains at half rate — ten thick seconds cost 15", energy() === 485, `energy=${energy()}`);
await callOk("setTenderTile", { tileId: heart.id, posQ: heart.q, posR: heart.r }, "the Tender returns");
await callOk("setWarding", { raised: false }, "drop the warding");
// Sprig: counts on the tile and, at Grand, its purified
// neighbours.
await brewFamily("sprig");
const sprigsOf = (id) => tileRow(id).sprigs ?? 0;
{
  const b10 = sprigsOf(T10.id), b01 = sprigsOf(tileAt(0, 1).id), b00 = sprigsOf(heart.id), b1m1 = sprigsOf(tileAt(1, -1).id);
  await callOk("usePotion", { itemKey: "potion:sprig:lesser", tileId: T10.id }, "lesser sprig");
  check("the Lesser Sprig lays 5 sprigs", sprigsOf(T10.id) === b10 + 5, `sprigs=${sprigsOf(T10.id)} was=${b10}`);
  await callOk("usePotion", { itemKey: "potion:sprig:strong", tileId: tileAt(0, 1).id }, "strong sprig");
  check("the Strong Sprig lays 10 — a full stage", sprigsOf(tileAt(0, 1).id) === b01 + 10, `sprigs=${sprigsOf(tileAt(0, 1).id)} was=${b01}`);
  await callOk("usePotion", { itemKey: "potion:sprig:grand", tileId: T10.id }, "grand sprig");
  check("the Grand Sprig lays 10 and 5 on every purified neighbour",
    sprigsOf(T10.id) === b10 + 15 && sprigsOf(heart.id) === b00 + 5 && sprigsOf(tileAt(1, -1).id) === b1m1 + 5 && sprigsOf(tileAt(0, 1).id) === b01 + 15,
    `t10=${sprigsOf(T10.id)} heart=${sprigsOf(heart.id)} t1m1=${sprigsOf(tileAt(1, -1).id)} t01=${sprigsOf(tileAt(0, 1).id)}`);
}
// Shrub: the standing machinery's own rows.
await brewFamily("shrub");
await callOk("usePotion", { itemKey: "potion:shrub:lesser", tileId: T20.id }, "lesser shrub");
{
  const s = db.prepare("SELECT growth, hp FROM shrubs WHERE owner_key = ? AND tile_id = ?").get(ownerKey, T20.id);
  check("the Lesser Shrub stands young at half growth", !!s && Math.abs(s.growth - 0.5) < 0.06 && s.hp >= 7 && s.hp <= 8, `shrub=${JSON.stringify(s)}`);
}
await callOk("usePotion", { itemKey: "potion:shrub:strong", tileId: T30.id }, "strong shrub");
{
  const s = db.prepare("SELECT growth, hp FROM shrubs WHERE owner_key = ? AND tile_id = ?").get(ownerKey, T30.id);
  check("the Strong Shrub stands full through the standing machinery", !!s && Math.abs(s.growth - 1) < 0.06 && s.hp >= 14 && s.hp <= 15, `shrub=${JSON.stringify(s)}`);
}
await callOk("usePotion", { itemKey: "potion:shrub:grand", tileId: tileAt(2, -1).id }, "grand shrub");
{
  const s = db.prepare("SELECT growth, hp, water_bank AS bank, watered_until AS wateredUntil FROM shrubs WHERE owner_key = ? AND tile_id = ?").get(ownerKey, tileAt(2, -1).id);
  check("the Grand Shrub stands full and watered, banked toward bramble",
    !!s && Math.abs(s.growth - 1) < 0.06 && s.bank === 5 && s.wateredUntil > Date.now(), `shrub=${JSON.stringify(s)}`);
}
// Bramble: defence works with no raising figure.
await brewFamily("bramble");
const brambleOn = (tileId) => {
  const row = db.prepare("SELECT nodes FROM defence_works WHERE owner_key = ? AND kind = 'bramble' AND placement_id = 0 AND anchor_q = ? AND anchor_r = ?").get(ownerKey, tileRow(tileId).q, tileRow(tileId).r);
  return row ? JSON.parse(row.nodes) : null;
};
clearWanderers();
await callOk("usePotion", { itemKey: "potion:bramble:lesser", tileId: tileAt(3, -1).id }, "lesser bramble");
{
  const nodes = brambleOn(tileAt(3, -1).id);
  check("the Lesser Bramble stands as one mote", !!nodes && nodes.length === 1 && nodes[0].mote === 1 && nodes[0].hp === 5, `nodes=${JSON.stringify(nodes)}`);
}
await callOk("usePotion", { itemKey: "potion:bramble:strong", tileId: tileAt(2, 1).id }, "strong bramble");
{
  const nodes = brambleOn(tileAt(2, 1).id);
  check("the Strong Bramble stands a full node wearing its three motes",
    !!nodes && nodes.length === 4 && nodes.filter(n => !n.mote).length === 1 && nodes.every(n => n.hp === 15), `nodes=${JSON.stringify(nodes)}`);
}
await callOk("usePotion", { itemKey: "potion:bramble:grand", tileId: tileAt(3, 1).id }, "grand bramble");
{
  const nodes = brambleOn(tileAt(3, 1).id);
  check("the Grand Bramble stands at double strength", !!nodes && nodes.length === 4 && nodes.every(n => n.hp === 30), `nodes=${JSON.stringify(nodes)}`);
}
// Dream: Moon Shrooms through the standing ledger.
await brewFamily("dream");
const shroomOn = (tileId) => db.prepare("SELECT growth, invested FROM moon_shrooms WHERE owner_key = ? AND tile_id = ?").get(ownerKey, tileId);
await callOk("usePotion", { itemKey: "potion:dream:lesser", tileId: T10.id }, "lesser dream");
check("the Lesser Dream stands a Moon Shroom at first growth", !!shroomOn(T10.id) && Math.abs(shroomOn(T10.id).growth - 0.25) < 0.03, `shroom=${JSON.stringify(shroomOn(T10.id))}`);
await callOk("usePotion", { itemKey: "potion:dream:strong", tileId: tileAt(0, 1).id }, "strong dream");
check("the Strong Dream stands a Moon Shroom at half growth", !!shroomOn(tileAt(0, 1).id) && Math.abs(shroomOn(tileAt(0, 1).id).growth - 0.5) < 0.03, `shroom=${JSON.stringify(shroomOn(tileAt(0, 1).id))}`);
await callOk("usePotion", { itemKey: "potion:dream:grand", tileId: tileAt(1, -1).id }, "grand dream");
{
  const s = shroomOn(tileAt(1, -1).id);
  check("the Grand Dream stands a Moon Shroom full-grown, its investment reckoned as the channel's",
    !!s && Math.abs(s.growth - 1) < 0.03 && Math.abs(s.invested - 172800 * 3) < 1, `shroom=${JSON.stringify(s)}`);
}
// Bright: the reach refusal first, then the light itself,
// read off the served tiles' own light.
await brewFamily("bright");
db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(T30.id, ownerKey);
{
  const far = await callRaw("usePotion", { itemKey: "potion:bright:lesser", tileId: tileAt(-4, 0).id });
  check("a pour beyond the Tender's reach is refused and the bottle is kept",
    far.status !== 200 && invQty("potion:bright:lesser") === 1, `status=${far.status} qty=${invQty("potion:bright:lesser")}`);
}
await callOk("usePotion", { itemKey: "potion:bright:lesser", tileId: T30.id }, "lesser bright");
db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(heart.id, ownerKey);
await callOk("usePotion", { itemKey: "potion:bright:strong", tileId: T40.id }, "strong bright");
await callOk("usePotion", { itemKey: "potion:bright:grand", tileId: tileAt(5, 0).id }, "grand bright");
{
  const served = await callOk("getTerritory", {}, "bright serving");
  const lightOf = (id) => served.tiles.find(t => t.id === id)?.light;
  check("the Lesser Bright holds its tile FAINT", lightOf(T30.id) === 1, `light=${lightOf(T30.id)}`);
  check("the Strong Bright holds its tile FIGHTING", lightOf(T40.id) === 2, `light=${lightOf(T40.id)}`);
  check("the Grand Bright holds its tile FIGHTING and spills FAINT on its neighbours",
    lightOf(tileAt(5, 0).id) === 2 && lightOf(tileAt(5, 1).id) === 1, `grand=${lightOf(tileAt(5, 0).id)} neighbour=${lightOf(tileAt(5, 1).id)}`);
}

console.log(`\nWARDING + ALCHEMY DRIVE: ${checks - failures}/${checks} checks passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
