// drive-mining-works — Nigel, 2026-12-15: "mining
// doesnt seem to be removing bricks. i dont see any
// awokin moving bricks in fact."
// Live diagnosis: 204 mine + 718 raise marks, pool 0,
// nine hands in toRange, zero flights. Regen accrued
// only in getEnergy, judged from updated_at, which every
// spend re-stamps — active play reset the regen clock
// forever, the pool drained and never refilled, hands
// looped moves-closer into launches they could not afford.
// Asserts: regen accrues on pool read from its own
// watermark; a spent pool wanders spoken, never toRange;
// marks -> cluster flights -> bricks removed, conserved;
// one cluster one price; reserve holds pool for marks.
// Run (after npm run build): node scripts/drive-mining-works.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const SCRATCH = join(process.env.HOME, "workspace/mining-works-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD || "drive-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const PROOF = join(process.env.HOME, "workspace/mining-works-proof-2026-12-15");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (n, ok, d = "") => { results.push({ n, ok: !!ok, d }); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); return !!ok; };
await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(j)}`);
  return j;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Mining Works Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays) VALUES (?,?,?,'root',0,0,?,1)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const HANDS = [
  { name: "Sky Six", el: "sky", q: 0, r: 1 }, { name: "Stone Six", el: "stone", q: -1, r: 1 },
  { name: "Root Six", el: "root", q: -1, r: 0 },
];
for (const [n, c] of HANDS.entries()) {
  blobs.put(`mining/aw${n}.png`, readFileSync(join(ART, "host-mor-gul-dunn.png")), "image/png");
  const parts = [];
  for (const [k, cat] of ["body", "arms", "head"].entries()) {
    const key = `mining/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `mgd-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',2,2,?,?,'image/png',?)")
      .run(`Mining ${n} ${cat}`, cat, c.el, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Mining ${n} ${cat}`, category: cat, rarity: "common", power: 2, toughness: 2, element: c.el });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','Mining Works Tender',?,?,3800)")
    .run(c.name, c.name, `mining/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  c.placementId = Number(db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r, "defense").lastInsertRowid);
}
const tick = () => call("passiveLivesTick", {}, token);
const energy = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey).energy;
const setPool = (e, regenAgoMs) => db.prepare(
  "INSERT INTO tender_resources (owner_key,energy,updated_at,last_seen_at,regen_at) VALUES (?,?,?,?,?) ON CONFLICT(owner_key) DO UPDATE SET energy=?,updated_at=?,last_seen_at=?,regen_at=?")
  .run(ownerKey, e, now, now, now - regenAgoMs, e, now, now, now - regenAgoMs);
const marksLeft = (m) => db.prepare("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND terraform_mark=?").get(ownerKey, m).n;
const brickTotal = () => db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;

// Marks: 12 mine on (1,0), 12 raise on (-1,0).
const cols = [];
for (const di of [-4, -2, 0, 2]) for (const dj of [-2, 0, 2]) cols.push([di, dj]);
await call("terraformMark", { mark: "mine", columns: cols.map(([di, dj]) => ({ tileId: T(1, 0), i: 17 + di, j: dj })) }, token);
await call("terraformMark", { mark: "raise", columns: cols.map(([di, dj]) => ({ tileId: T(-1, 0), i: -17 + di, j: dj })) }, token);
check("marks stand", marksLeft("mine") === 12 && marksLeft("raise") === 12,
  `mine=${marksLeft("mine")} raise=${marksLeft("raise")}`);

// Phase 1: spent pool, fresh watermark — no toRange loop.
setPool(0, 0);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
let t = await tick();
check("spent pool: no hand loops toRange, no flights, refusal spoken",
  !t.lives.some((l) => l.phase === "toRange") && t.telekineticFlights.length === 0 &&
  t.lives.some((l) => /pool is spent/i.test(l.note ?? "")),
  t.lives.map((l) => `${l.intent}/${l.phase}`).join(" "));

// Phase 2: spent pool, watermark 13 min old, online —
// regen accrues on read (3 intervals at 4 min), cluster flies.
setPool(0, 13 * 60 * 1000);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
const bricksBefore = brickTotal();
t = await tick();
const flights = t.telekineticFlights.filter((f) => f.intent === "raise" || f.intent === "mine");
check("regen accrued and mining cluster launched",
  flights.length >= 6 && energy() === 0,
  `flights=${flights.length} energy=${energy()} lives=${t.lives.map((l) => `${l.intent}/${l.phase}/c${l.carried}`).join(" ")}`);
check("one cluster one price (3 accrued, at most 3 acts spent)",
  energy() >= 0 && energy() <= 3, `energy=${energy()}`);

// Phase 3: settle rounds — bricks removed from mine
// columns, marks consumed, matter conserved.
setPool(500, 0);
let rounds = 0, maxAir = 0;
while (rounds < 40 && (marksLeft("mine") > 0 || marksLeft("raise") > 0)) {
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=? AND dest_kind<>'top-pending'").run(Date.now() - 1, ownerKey);
  t = await tick(); rounds++;
  maxAir = Math.max(maxAir, ...Object.values(t.telekineticFlights.reduce((a, f) => {
    a[f.placementId] = (a[f.placementId] ?? 0) + 1; return a;
  }, {})), 0);
}
check("marks worked off: bricks removed and settled, matter conserved",
  marksLeft("mine") === 0 && marksLeft("raise") === 0 && brickTotal() === bricksBefore,
  `rounds=${rounds} mine=${marksLeft("mine")} raise=${marksLeft("raise")} bricks ${bricksBefore}->${brickTotal()} maxAirborne=${maxAir}`);

// Phase 4: reserve — marks stand, pool under reserve,
// no whim/retrieval drain (mine sources dug to bound so
// marked work itself cannot launch this tick; crown 2 + offset -4 = top -2, the dig floor).
await call("terraformMark", { mark: "mine", columns: cols.map(([di, dj]) => ({ tileId: T(1, 0), i: 17 + di, j: dj })) }, token);
db.prepare("UPDATE territory_column_state SET offset_cubes=-4 WHERE owner_key=? AND terraform_mark='mine'").run(ownerKey);
setPool(10, 0);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
t = await tick();
check("reserve: whims do not drain pool held for marks",
  energy() === 10 && t.telekineticFlights.length === 0,
  `energy=${energy()} flights=${t.telekineticFlights.length} lives=${t.lives.map((l) => `${l.intent}/${l.phase}`).join(" ")}`);

const passed = results.filter((r) => r.ok).length;
writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ passed, total: results.length, results }, null, 2));
console.log(`\n${passed}/${results.length} pass`);
process.exit(passed === results.length ? 0 : 1);
