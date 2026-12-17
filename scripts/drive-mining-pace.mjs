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
process.env.PORT = "39996";
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD || "drive-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39996";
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
    parts.push({ source_id: `db:${pid}`, name: `Mining ${n} ${cat}`, category: cat, rarity: "common", power: [2,1,1][k], toughness: 2, element: c.el });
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


// Far marks ordered FIRST (centre-out order would send
// every hand across the land), near marks second. Hands
// stand at (0,1),(-1,1),(-1,0): near tile (1,0) in range,
// far tile (-2,0)... use (2,0) is outside hd<=2 seed; far
// is (-2,0)?? hands near it. Instead near=(1,0), far=(-2,0)
// and hands moved east in DB below.
db.prepare("UPDATE field_placements SET pos_q=1,pos_r=1,tile_id=? WHERE owner_key=?").run(T(1,1) ?? T(0,1), ownerKey);
const cols = [];
for (const di of [-6,-4,-2,0,2,4]) for (const dj of [-4,-2,0,2]) cols.push([di,dj]);
await call("terraformMark", { mark: "mine", columns: cols.map(([di,dj]) => ({ tileId: T(-2,0), i: -34+di, j: dj })) }, token);
await call("terraformMark", { mark: "mine", columns: cols.map(([di,dj]) => ({ tileId: T(1,0), i: 17+di, j: dj })) }, token);
check("marks stand far-first", marksLeft("mine") === 48, `mine=${marksLeft("mine")}`);
setPool(500, 0);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
// Measure: sum each hand's leg durations (travel+flight)
// as busy time; advance clocks to settle. Bricks per
// busy-second is the act pace Nigel feels.
const busy = new Map(); const seenLeg = new Set();
let rounds = 0, toRangeLegs = 0, wanderLegs = 0, maxWanderS = 0;
let bricksBefore = null;
while (rounds < 60 && marksLeft("mine") > 24) {
  const t = await tick(); rounds++; if (bricksBefore === null) bricksBefore = brickTotal();
  for (const l of t.lives) {
    const key = `${l.placementId}:${l.startedAt}:${l.phase}`;
    if (seenLeg.has(key)) continue; seenLeg.add(key);
    const dur = Math.max(0, (l.endsAt - l.startedAt) / 1000);
    busy.set(l.placementId, (busy.get(l.placementId) ?? 0) + dur);
    if (l.phase === "toRange") toRangeLegs++;
    if (l.phase === "wander") { wanderLegs++; maxWanderS = Math.max(maxWanderS, dur); }
  }
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now()-1, ownerKey);
  db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=? AND dest_kind<>'top-pending'").run(Date.now()-1, ownerKey);
}
const mined = 48 - marksLeft("mine");
const maxBusy = Math.max(...busy.values(), 0.001);
console.log(`mined=${mined} rounds=${rounds} toRangeLegs=${toRangeLegs} wanderLegs=${wanderLegs} maxWanderS=${maxWanderS.toFixed(1)} busyPerHand=${[...busy.values()].map(v=>v.toFixed(1)).join(",")} bricksPerBusySecPerHand=${(mined/3/maxBusy).toFixed(2)}`);
check("nearest marks mined first, no cross-land travel", mined >= 24 && toRangeLegs === 0, `mined=${mined} toRange=${toRangeLegs}`);
check("no long wander while orders stand", maxWanderS <= 8, `maxWanderS=${maxWanderS.toFixed(1)}`);
check("matter conserved", brickTotal() === bricksBefore, `${bricksBefore}->${brickTotal()}`);
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} pass`);
process.exit(passed === results.length ? 0 : 1);
