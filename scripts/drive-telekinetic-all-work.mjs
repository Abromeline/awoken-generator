// drive-telekinetic-all-work — Nigel, 2026-12-15:
// "Awokin still moving one brick, not telekinesis."
// Diagnosis on his land: 718 raise marks, 3 mine marks,
// 18 coalesced dark hexes, 441 loot waiting, Power 4-6
// hands, legacy pre-149 carrier lives — and chooseNext
// sent EVERY free hand down the single-carrier dark/loot
// road before founding/mountain, so the backlogs starved
// all telekinetic brick work indefinitely.
//
// This drive reproduces that shape at scratch scale
// (36 raise / 3 mine / 18 dark / 44 loot / 9 hands of
// Power 4-6 / one legacy toUnder carrier) and asserts:
//   - brick work, dark retrieval and loot retrieval all
//     fly in clusters >1 per Awokin (1 per 2 Power);
//   - retrieval hands are capped (1 in 3) so brick-work
//     hands cluster in the same ticks as the backlog;
//   - no carrier phase ever stands; the legacy brick
//     flies to its named destination and lands whole;
//   - counts conserve (brick entities, dark hexes into
//     founding ground, loot into inventory/Pack);
//   - standing per-piece prices, legacy prepaid once.
// Legs/flights are clock-forwarded in DB between ticks
// (named). The browser phase pictures the real /3d seat
// with Nigel's real art, clusters in the air.
// Run (after npm run build):
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/drive-telekinetic-all-work.mjs
//   TELEKINETIC_ALL_SERVER_ONLY=1 node scripts/drive-telekinetic-all-work.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/telekinetic-all-work-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39995";
process.env.WORKSHOP_PASSWORD = "telekinetic-all-drive-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39995";
const PROOF = join(process.env.HOME, "workspace/telekinetic-all-work-proof-2026-12-15");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const T0 = Date.now();
const lap = (m) => console.log(`[t+${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);
const check = (n, ok, d = "") => { results.push({ n, ok: !!ok, d }); lap(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); return !!ok; };

// ── Migration: a pre-151 database (brick_id/target NOT
// NULL, no job_ref) with a stored flight must rebuild
// whole, the flight preserved, loot flights admitted.
{
  const old = new Database(join(process.env.DATA_DIR, "app.db"));
  old.exec(`CREATE TABLE telekinetic_flights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_key TEXT NOT NULL, placement_id INTEGER NOT NULL,
    awakened_id INTEGER NOT NULL, brick_id INTEGER NOT NULL,
    intent TEXT NOT NULL, dest_kind TEXT NOT NULL,
    seq INTEGER NOT NULL DEFAULT 0,
    source_tile_id INTEGER, source_i INTEGER, source_j INTEGER,
    target_tile_id INTEGER NOT NULL, target_i INTEGER NOT NULL, target_j INTEGER NOT NULL,
    waypoints TEXT NOT NULL, placer_power REAL,
    started_at INTEGER NOT NULL DEFAULT 0, ends_at INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT 0,
    focus_q REAL, focus_r REAL, focus_z REAL)`);
  old.prepare(`INSERT INTO telekinetic_flights
    (owner_key,placement_id,awakened_id,brick_id,intent,dest_kind,seq,
     source_tile_id,source_i,source_j,target_tile_id,target_i,target_j,
     waypoints,placer_power,started_at,ends_at,created_at,focus_q,focus_r,focus_z)
    VALUES ('tender:999',1,1,42,'raise','bottom',0,1,0,0,2,0,0,'[]',3,1,2,1,0,0,3)`).run();
  old.close();
}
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
{
  const cols = db.prepare("PRAGMA table_info(telekinetic_flights)").all();
  const kept = db.prepare("SELECT brick_id, job_ref FROM telekinetic_flights WHERE owner_key='tender:999'").get();
  check("migration: old flight preserved, brick_id nullable, job_ref stands",
    kept?.brick_id === 42 && kept?.job_ref === null &&
    cols.find((c) => c.name === "brick_id")?.notnull === 0 &&
    cols.some((c) => c.name === "job_ref"),
    JSON.stringify({ kept, cols: cols.map((c) => `${c.name}:${c.notnull}`) }));
  db.prepare("DELETE FROM telekinetic_flights WHERE owner_key='tender:999'").run();
}
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Telekinetic All Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,5000,?) ON CONFLICT(owner_key) DO UPDATE SET energy=5000").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky", "fire"])
  db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,lifetime_gains) VALUES (?,?,500,500)").run(ownerKey, el);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  // clean land only, open sky beside it: founding ground
  // must have somewhere to start, as on Nigel's land
  if (hd(q, r) > 2) continue;
  const clean = true;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays) VALUES (?,?,?,'root',?,0,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const HOSTS = [
  { host: "host-mor-gul-dunn.png", pre: "mgd" },
  { host: "host-child-of-time.png", pre: "cot" },
  { host: "host-azmodundus.png", pre: "az" },
  { host: "host-awokin-441.png", pre: "a441" },
];
// Nine hands, Power 4-6 (Nigel's hands), every element.
const COMPANY = [
  { name: "Sky Six", el: "sky", q: 0, r: 1, parts: [2, 2, 2] },     // Power 6 -> 3
  { name: "Sky Four", el: "sky", q: 1, r: -1, parts: [2, 2] },      // Power 4 -> 2
  { name: "Stone Six", el: "stone", q: -1, r: 1, parts: [2, 2, 2] },
  { name: "Stone Four", el: "stone", q: 1, r: 0, parts: [2, 2] },
  { name: "Root Six", el: "root", q: -1, r: 0, parts: [2, 2, 2] },
  { name: "Root Four", el: "root", q: 0, r: -1, parts: [2, 2] },
  { name: "Tide Four", el: "tide", q: 2, r: -1, parts: [2, 2] },
  { name: "Fire Four", el: "fire", q: -2, r: 1, parts: [2, 2] },
  { name: "Legacy Stone", el: "stone", q: 2, r: 0, parts: [2, 2, 2] }, // pre-149 carrier
];
const CATS = ["body", "arms", "head"];
for (const [n, c] of COMPANY.entries()) {
  const art = HOSTS[n % HOSTS.length];
  blobs.put(`telekinetic-all/aw${n}.png`, readFileSync(join(ART, art.host)), "image/png");
  const parts = [];
  for (const [k, power] of c.parts.entries()) {
    const cat = CATS[k % CATS.length];
    const key = `telekinetic-all/aw${n}-${cat}-${k}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${art.pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',?,2,?,?,'image/png',?)")
      .run(`Telekinetic All ${n} ${cat} ${k}`, cat, power, c.el, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Telekinetic All ${n} ${cat} ${k}`, category: cat, rarity: "common", power, toughness: 2, element: c.el });
  }
  c.power = c.parts.reduce((a, b) => a + b, 0);
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','Telekinetic All Tender',?,?,3800)")
    .run(c.name, c.name, `telekinetic-all/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  c.placementId = Number(db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r, "defense").lastInsertRowid);
}
const tick = () => call("passiveLivesTick", {}, token);
const energy = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey).energy;
const brickTotal = () => db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
const darkLeft = () => db.prepare("SELECT COUNT(*) AS n FROM dark_matter WHERE owner_key=? AND state IN ('hex','claimed')").get(ownerKey).n;
const lootLeft = () => db.prepare("SELECT COUNT(*) AS n FROM loot_retrievals WHERE owner_key=?").get(ownerKey).n;
const CARRIER = new Set(["toMine", "toMine2", "diveOut", "diveDown", "dive", "toUnder",
  "riseOut", "riseUp", "rise", "toTop", "toFound", "toLoot", "toTender", "toDark", "toDarkHome"]);

// Nigel's shape, scaled: many raise marks, 3 mine marks.
const offsets = [[-4, 0], [-2, 0], [0, 0], [2, 0], [4, 0], [0, 3]];
const raiseCols = [];
for (const [q, r] of [[-1, 0], [0, -1], [-1, 1], [1, -2], [-2, 0], [0, 2]])
  for (const [di, dj] of offsets)
    raiseCols.push({ tileId: T(q, r), i: 17 * q + di, j: 17 * r + dj });
const mineCols = [[-2, 0], [0, 0], [2, 0]].map(([di, dj]) => ({ tileId: T(1, 0), i: 17 + di, j: dj }));
await call("terraformMark", { mark: "raise", columns: raiseCols }, token);
await call("terraformMark", { mark: "mine", columns: mineCols }, token);
// 18 coalesced dark hexes in orbit, each a stray brick entity.
const darkBrickIds = [];
for (let k = 0; k < 18; k++) {
  const brickId = Number(db.prepare(`INSERT INTO brick_entities
    (owner_key,tile_id,col_i,col_j,level,side,element,state,created_at,updated_at)
    VALUES (?,NULL,NULL,NULL,0,'top','neutral','stray',?,?)`).run(ownerKey, now, now).lastInsertRowid);
  darkBrickIds.push(brickId);
  db.prepare(`INSERT INTO dark_matter (owner_key,bits,state,angle,radius,z_hexes,from_q,from_r,fall_ends_at,updated_at,created_at,brick_id)
    VALUES (?,30,'hex',?,4.2,6,0,0,0,?,?,?)`).run(ownerKey, (k / 18) * Math.PI * 2, now, now, brickId);
}
// 44 loot pieces waiting where they fell.
for (let k = 0; k < 44; k++)
  db.prepare(`INSERT INTO loot_retrievals (owner_key,kind,item_key,element,qty,q,r,state,created_at)
    VALUES (?,'item','reagent:root-sap',NULL,1,?,?, 'waiting',?)`)
    .run(ownerKey, 2 + (k % 5) * 0.18, -1 + Math.floor(k / 5) * 0.18, now);
const invBefore = db.prepare("SELECT qty FROM tender_inventory WHERE owner_key=? AND item_key='reagent:root-sap'").get(ownerKey)?.qty ?? 0;
// The legacy carrier: pre-149 life mid-toUnder, one brick
// in hand, clock still running — conversion must not wait.
const legacy = COMPANY[8];
const legacyBrickId = Number(db.prepare(`INSERT INTO brick_entities
  (owner_key,tile_id,col_i,col_j,level,side,element,state,carrier_placement_id,created_at,updated_at)
  VALUES (?,NULL,NULL,NULL,1,'top','stone','carried',?,?,?)`).run(ownerKey, legacy.placementId, now, now).lastInsertRowid);
db.prepare(`INSERT INTO passive_lives
  (owner_key,placement_id,awakened_id,intent,phase,carried,
   source_tile_id,source_i,source_j,target_tile_id,target_i,target_j,
   from_q,from_r,from_z,to_q,to_r,to_z,started_at,ends_at,note,carried_brick_id)
  VALUES (?,?,?,'raise','toUnder',1,?,?,0,?,0,3, 2,0,-8, -1,0,-8, ?, ?, 'one at a time', ?)`)
  .run(ownerKey, legacy.placementId, legacy.id, T(1, 0), 17, T(-1, 0), now - 1000, now + 600000, legacyBrickId);

// ── Phase A: the backlog ticks ──
lap(`energy before first tick=${energy()}`);
let t = await tick();
lap(`tick energy=${t.energy} max=${t.maxEnergy} dbEnergy=${energy()}`);
const bricksAfterSeed = brickTotal();
lap(`phaseA first tick lives=${t.lives.map((l) => `${l.name}:${l.intent}/${l.phase}/c${l.carried}`).join(" ")} flights=${t.telekineticFlights.length} bricks=${bricksAfterSeed}`);
const legacyLife = t.lives.find((l) => l.awakenedId === legacy.id);
const legacyFlight = t.telekineticFlights.find((f) => f.brickId === legacyBrickId);
check("legacy carrier converted on tick: brick flying by mind to its named bottom, no waiting out the leg",
  legacyLife?.phase === "telekinetic" && !!legacyFlight && legacyFlight.destKind === "bottom",
  `life=${legacyLife?.intent}/${legacyLife?.phase} flight=${JSON.stringify(legacyFlight && { destKind: legacyFlight.destKind, intent: legacyFlight.intent })}`);
const maxAirborne = { brick: 0, dark: 0, loot: 0 };
let maxRetrievalHands = 0, maxBrickHands = 0, sawCarrier = false, rounds = 0;
const observe = (tt) => {
  const byPlacement = new Map();
  for (const f of tt.telekineticFlights) {
    const cat = f.intent === "dark" ? "dark" : f.intent === "loot" ? "loot" : "brick";
    const key = `${f.placementId}:${cat}`;
    byPlacement.set(key, (byPlacement.get(key) ?? 0) + 1);
  }
  for (const [key, n] of byPlacement) {
    const cat = key.split(":")[1];
    if (n > maxAirborne[cat]) maxAirborne[cat] = n;
  }
  const brickHands = new Set(tt.telekineticFlights
    .filter((f) => f.intent !== "dark" && f.intent !== "loot").map((f) => f.placementId)).size;
  maxBrickHands = Math.max(maxBrickHands, brickHands);
  const retrievalHands = tt.lives.filter((l) =>
    (l.intent === "dark" || l.intent === "loot") &&
    (l.phase === "telekinetic" || l.phase === "toRange")).length;
  maxRetrievalHands = Math.max(maxRetrievalHands, retrievalHands);
  if (tt.lives.some((l) => CARRIER.has(l.phase))) sawCarrier = true;
};
observe(t);
for (rounds = 0; rounds < 60 && (darkLeft() > 0 || lootLeft() > 0); rounds++) {
  // clock-forward every leg and flight (named): the next
  // tick settles landings and hands re-choose at once
  db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  t = await tick();
  observe(t);
  if (rounds % 8 === 0)
    lap(`round ${rounds} dark=${darkLeft()} loot=${lootLeft()} flights=${t.telekineticFlights.length} lives=${t.lives.map((l) => `${l.intent}/${l.phase}`).join(" ")} energy=${energy()}`);
}
lap(`phaseA drained in ${rounds} rounds: dark=${darkLeft()} loot=${lootLeft()} maxAirborne=${JSON.stringify(maxAirborne)} maxRetrievalHands=${maxRetrievalHands} maxBrickHands=${maxBrickHands} energy=${energy()}`);
check("brick work clusters: >1 brick airborne for one Awokin", maxAirborne.brick > 1,
  `max brick airborne per Awokin=${maxAirborne.brick}`);
check("dark retrieval clusters: >1 dark hex airborne for one Awokin", maxAirborne.dark > 1,
  `max dark airborne per Awokin=${maxAirborne.dark}`);
check("loot retrieval clusters: >1 loot piece airborne for one Awokin", maxAirborne.loot > 1,
  `max loot airborne per Awokin=${maxAirborne.loot}`);
check("retrieval capped at 1 hand in 3 (9 hands -> at most 3), brick hands cluster alongside the backlog",
  maxRetrievalHands <= 3 && maxBrickHands >= 2,
  `maxRetrievalHands=${maxRetrievalHands} maxBrickHandsInOneTick=${maxBrickHands}`);
check("no carrier phase ever stood", !sawCarrier);
check("backlog drained: 18 dark hexes and 44 loot pieces all retrieved",
  darkLeft() === 0 && lootLeft() === 0, `dark=${darkLeft()} loot=${lootLeft()} rounds=${rounds}`);
const legacyBrick = db.prepare("SELECT state, side FROM brick_entities WHERE id=?").get(legacyBrickId);
check("legacy brick landed whole underneath (same entity, placed bottom)",
  legacyBrick?.state === "placed" && legacyBrick?.side === "bottom", JSON.stringify(legacyBrick));
const darkPlaced = darkBrickIds.filter((id) => {
  const r = db.prepare("SELECT state, side FROM brick_entities WHERE id=?").get(id);
  return r.state === "founding" && r.side === "founding";
}).length;
check("every dark hex stands on founding ground (same brick entities)", darkPlaced === 18,
  `${darkPlaced}/18 founding`);
const invAfter = db.prepare("SELECT qty FROM tender_inventory WHERE owner_key=? AND item_key='reagent:root-sap'").get(ownerKey)?.qty ?? 0;
const packAfter = db.prepare("SELECT COALESCE(SUM(qty),0) AS n FROM tender_pack WHERE owner_key=? AND item_key='reagent:root-sap'").get(ownerKey).n;
check("loot conserved: 44 pieces in inventory + Pack, none lost, none conjured",
  (invAfter - invBefore) + packAfter === 44,
  `inventory +${invAfter - invBefore}, pack ${packAfter}`);
// A tile joining the clean land mid-drive seeds its
// visible shell (289 columns x 3) — the only honest
// increase; every moved brick above is the same entity.
check("brick entities conserved (growth only by whole shell seedings)",
  brickTotal() >= bricksAfterSeed && (brickTotal() - bricksAfterSeed) % 867 === 0,
  `${bricksAfterSeed} -> ${brickTotal()}`);

// ── Phase B: standing prices, exact, one hand ──
// Legacy outbound loot leg (empty hands, already paid):
// conversion re-chooses a cluster, prepaid once.
for (const c of COMPANY) db.prepare("UPDATE field_placements SET stance='binding' WHERE id=?").run(c.placementId);
const sky = COMPANY[0];
db.prepare("UPDATE field_placements SET stance='defense' WHERE id=?").run(sky.placementId);
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE territory_column_state SET terraform_mark=NULL WHERE owner_key=?").run(ownerKey);
const lootIds = [];
for (let k = 0; k < 3; k++)
  lootIds.push(Number(db.prepare(`INSERT INTO loot_retrievals (owner_key,kind,item_key,element,qty,q,r,state,created_at)
    VALUES (?,'item','reagent:root-sap',NULL,1,?,?, 'waiting',?)`)
    .run(ownerKey, 0.2 + k * 0.15, 0.8, Date.now()).lastInsertRowid));
db.prepare(`INSERT INTO passive_lives
  (owner_key,placement_id,awakened_id,intent,phase,carried,
   from_q,from_r,from_z,to_q,to_r,to_z,started_at,ends_at,note,job_ref)
  VALUES (?,?,?,'loot','toLoot',0, 0,1,4, 0.2,0.8,3, ?, ?, 'one at a time', ?)`)
  .run(ownerKey, sky.placementId, sky.id, Date.now() - 1000, Date.now() + 600000, lootIds[0]);
db.prepare("UPDATE tender_resources SET energy=100 WHERE owner_key=?").run(ownerKey);
t = await tick();
lap(`phaseB loot lives=${JSON.stringify(t.lives)} flights=${t.telekineticFlights.length} energy=${energy()}`);
check("legacy outbound loot leg converts to a cluster of 3 (Power 6), prepaid piece charged once (100 -> 98)",
  t.telekineticFlights.filter((f) => f.intent === "loot").length === 3 && energy() === 98,
  `lootFlights=${t.telekineticFlights.filter((f) => f.intent === "loot").length} energy=${energy()}`);
db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
t = await tick();
check("loot cluster landed with the Tender (rows spent into inventory/Pack)",
  lootLeft() === 0, `lootLeft=${lootLeft()}`);
// Dark cluster price: 3 hexes x 2 energy.
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
for (let k = 0; k < 3; k++) {
  const brickId = Number(db.prepare(`INSERT INTO brick_entities
    (owner_key,tile_id,col_i,col_j,level,side,element,state,created_at,updated_at)
    VALUES (?,NULL,NULL,NULL,0,'top','neutral','stray',?,?)`).run(ownerKey, Date.now(), Date.now()).lastInsertRowid);
  db.prepare(`INSERT INTO dark_matter (owner_key,bits,state,angle,radius,z_hexes,from_q,from_r,fall_ends_at,updated_at,created_at,brick_id)
    VALUES (?,30,'hex',0,?,?,0,0,0,?,?,?)`).run(ownerKey, 1.1 + k * 0.1, 6, Date.now(), Date.now(), brickId);
}
db.prepare("UPDATE tender_resources SET energy=100 WHERE owner_key=?").run(ownerKey);
t = await tick();
lap(`phaseB dark lives=${JSON.stringify(t.lives)} flights=${t.telekineticFlights.length} energy=${energy()}`);
check("dark cluster of 3 at standing price (3 x 2: 100 -> 94)",
  t.telekineticFlights.filter((f) => f.intent === "dark").length === 3 && energy() === 94,
  `darkFlights=${t.telekineticFlights.filter((f) => f.intent === "dark").length} energy=${energy()}`);
db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
t = await tick();
check("dark cluster landed on founding ground", darkLeft() === 0, `dark=${darkLeft()}`);

if (process.env.TELEKINETIC_ALL_SERVER_ONLY) {
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ results, at: new Date().toISOString() }, null, 2));
  lap(`SERVER-ONLY DONE ${results.length - failed.length}/${results.length} pass`);
  process.exit(failed.length ? 1 : 0);
}

// ── Phase C: the seat picture, real art, clusters up ──
for (const c of COMPANY.slice(0, 6))
  db.prepare("UPDATE field_placements SET stance='defense' WHERE id=?").run(c.placementId);
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE tender_resources SET energy=5000 WHERE owner_key=?").run(ownerKey);
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--num-raster-threads=1", "--disable-threaded-animation", "--disable-background-timer-throttling"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 240)));
await page.evaluateOnNewDocument((tok, wt) => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__rafDone = 0; window.__rafMode = "hold"; window.__rafQueue = [];
  window.requestAnimationFrame = (cb) => {
    if (window.__rafMode === "auto") return raf((t) => { cb(t); window.__rafDone++; });
    window.__rafQueue.push(cb);
    return 999999 + window.__rafQueue.length;
  };
  window.__stepRaf = (n) => {
    let ran = 0;
    for (let i = 0; i < n; i++) {
      const cbs = window.__rafQueue.splice(0);
      if (!cbs.length) break;
      for (const cb of cbs) { cb(performance.now()); ran++; window.__rafDone++; }
    }
    try { document.querySelector("canvas")?.getContext("webgl2")?.finish(); } catch {}
    return { ran, queued: window.__rafQueue.length, done: window.__rafDone };
  };
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "*{animation:none!important;transition:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}";
    document.head.appendChild(st);
  });
  localStorage.setItem("awoken-tender-token", tok);
  if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
const stepRaf = async (n) => page.evaluate((k) => window.__stepRaf(k), n);
const stats = () => page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 })
  .catch((e) => lap(`goto slow: ${String(e).slice(0, 90)}`));
let st = null;
for (let i = 0; i < 240; i++) {
  st = await stats();
  if (st?.tiles > 0) break;
  await stepRaf(2).catch(() => {});
  await sleep(1000);
}
check("3d seat stands", !!st?.tiles, JSON.stringify(st)?.slice(0, 160));
for (let i = 0; i < 40; i++) {
  st = await stats();
  if (st?.columns > 0 && st.queued === 0) break;
  await stepRaf(10); await sleep(700);
}
await page.evaluate(() => window.__v08.orbit(35, 42, 14));
for (let i = 0; i < 6; i++) await stepRaf(10);
// Seed the work only now the seat stands: under
// SwiftShader the load takes minutes of real time and
// the seat's own ticks would drain the backlog before
// the picture (the telekinetic drive's own lesson).
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE tender_resources SET energy=5000 WHERE owner_key=?").run(ownerKey);
await call("terraformMark", { mark: "mine", columns: mineCols }, token);
await call("terraformMark", { mark: "raise", columns: raiseCols.slice(0, 12) }, token);
for (let k = 0; k < 6; k++) {
  const brickId = Number(db.prepare(`INSERT INTO brick_entities
    (owner_key,tile_id,col_i,col_j,level,side,element,state,created_at,updated_at)
    VALUES (?,NULL,NULL,NULL,0,'top','neutral','stray',?,?)`).run(ownerKey, Date.now(), Date.now()).lastInsertRowid);
  db.prepare(`INSERT INTO dark_matter (owner_key,bits,state,angle,radius,z_hexes,from_q,from_r,fall_ends_at,updated_at,created_at,brick_id)
    VALUES (?,30,'hex',?,1.6,6,0,0,0,?,?,?)`).run(ownerKey, k * 0.5, Date.now(), Date.now(), brickId);
}
for (let k = 0; k < 9; k++)
  db.prepare(`INSERT INTO loot_retrievals (owner_key,kind,item_key,element,qty,q,r,state,created_at)
    VALUES (?,'item','reagent:root-sap',NULL,1,?,?, 'waiting',?)`)
    .run(ownerKey, 0.4 + (k % 3) * 0.2, 0.6 + Math.floor(k / 3) * 0.2, Date.now());
let shotStats = null;
for (let i = 0; i < 120; i++) {
  shotStats = await stats();
  if ((shotStats?.telekineticBricksVisible ?? 0) >= 6) break;
  await stepRaf(2);
  await sleep(500);
}
lap(`seat cluster stats ${JSON.stringify(shotStats)?.slice(0, 500)}`);
check("clusters visible in the seat (bricks, dark hexes and loot in the air together)",
  (shotStats?.telekineticBricksVisible ?? 0) >= 6,
  `visible=${shotStats?.telekineticBricksVisible}`);
await stepRaf(2);
await page.screenshot({ path: join(PROOF, "telekinetic-all-work-clusters.png"), timeout: 180000 });
lap("wrote telekinetic-all-work-clusters.png");
await sleep(3000);
await stepRaf(2);
await page.screenshot({ path: join(PROOF, "telekinetic-all-work-clusters-2.png"), timeout: 180000 });
lap("wrote telekinetic-all-work-clusters-2.png");
await browser.close().catch(() => {});
const failed = results.filter((r) => !r.ok);
writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ results, at: new Date().toISOString() }, null, 2));
lap(`DONE ${results.length - failed.length}/${results.length} pass; proof in ${PROOF}`);
process.exit(failed.length ? 1 : 0);
