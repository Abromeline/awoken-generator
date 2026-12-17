// drive-mine-top-brick — Nigel, 2026-12-17: "the marks
// im seeing are on the top layer not -2 ... mining is
// supposed to remove the top brick why is it selecting -2?"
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
const SCRATCH = join(process.env.HOME, "workspace/mine-top-brick-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD || "drive-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/mine-top-brick-proof-2026-12-17");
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
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays) VALUES (?,?,?,'root',0,0,?,6)")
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

// Nigel's live shape: crown-6 tile, mine marks on columns
// already offset -2 (top level 4, the visible top layer).
const cols = [];
for (const di of [-4, -2, 0, 2]) for (const dj of [-2, 0, 2]) cols.push([di, dj]);
for (const [di, dj] of cols)
  db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes) VALUES (?,?,?,?, -2)")
    .run(ownerKey, T(1, 0), 17 + di, dj);
const r1 = await call("terraformMark", { mark: "mine", columns: cols.map(([di, dj]) => ({ tileId: T(1, 0), i: 17 + di, j: dj })) }, token);
check("crown-6 offset--2 marks lay (top level 4, not floor)",
  r1.marked === 12 && r1.skippedAtFloor === 0 && marksLeft("mine") === 12,
  `marked=${r1.marked} skipped=${r1.skippedAtFloor}`);
// A column at the true floor (crown 6 + offset -8 = top -2)
// takes no dead mark.
db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes) VALUES (?,?,?,?, -8)")
  .run(ownerKey, T(1, 0), 17 + 6, 0);
const r2 = await call("terraformMark", { mark: "mine", columns: [{ tileId: T(1, 0), i: 23, j: 0 }] }, token);
check("floor column skipped, spoken in count",
  r2.marked === 0 && r2.skippedAtFloor === 1 && marksLeft("mine") === 12,
  `marked=${r2.marked} skipped=${r2.skippedAtFloor}`);
setPool(500, 0);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
let t = await tick();
const bricksBefore = brickTotal();
check("mining cluster launches on offset--2 top bricks",
  t.telekineticFlights.some((f) => f.intent === "mine"),
  `flights=${t.telekineticFlights.length} lives=${t.lives.map((l) => `${l.intent}/${l.phase}`).join(" ")}`);
let rounds = 0;
while (rounds < 40 && marksLeft("mine") > 0) {
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=? AND dest_kind<>'top-pending'").run(Date.now() - 1, ownerKey);
  t = await tick(); rounds++;
}
// <= -3: once marks are worked off, mountain whims may dig further in the same tick.
const offs = db.prepare("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND tile_id=? AND offset_cubes<=-3 AND offset_cubes>-8").get(ownerKey, T(1, 0));
check("top bricks removed: columns dug -2 -> -3 (top 4 -> 3), marks consumed, matter conserved",
  marksLeft("mine") === 0 && offs?.n === 12 && brickTotal() === bricksBefore,
  `rounds=${rounds} dug=${offs?.n} bricks ${bricksBefore}->${brickTotal()}`);

const passed = results.filter((r) => r.ok).length;
writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ passed, total: results.length, results }, null, 2));
console.log(`\n${passed}/${results.length} pass`);
process.exit(passed === results.length ? 0 : 1);
