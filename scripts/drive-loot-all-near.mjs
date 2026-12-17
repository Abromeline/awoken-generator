// drive-loot-all-near — Nigel, 2026-12-17: "allow
// awokin to collect all loot near then not just one
// thing at a time". Loot was Power-capped (1 per
// 2 Power) and only the one designated porter retrieved.
// Asserts: a Power-4 hand (old cap 2) with 12 pieces
// inside telepathic range lifts all 12 in one act;
// far loot is not swept up; pieces land with the Tender
// into inventory, conserved.
// Run (after npm run build:server):
//   node scripts/drive-loot-all-near.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const SCRATCH = join(process.env.HOME, "workspace/loot-all-near-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD || "drive-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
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
  return j?.data ?? j;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Loot Near Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,500,?) ON CONFLICT(owner_key) DO UPDATE SET energy=500").run(ownerKey, now);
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
  { name: "Near Hand", el: "stone", q: 0, r: 1 },
  { name: "West Hand", el: "root", q: -2, r: 0 },
  { name: "South Hand", el: "tide", q: 0, r: -2 },
];
for (const [n, c] of HANDS.entries()) {
  blobs.put(`loot-near/aw${n}.png`, readFileSync(join(ART, "host-mor-gul-dunn.png")), "image/png");
  const parts = [];
  for (const [k, cat] of ["body", "arms", "head"].entries()) {
    const key = `loot-near/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `mgd-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',2,2,?,?,'image/png',?)")
      .run(`Loot Near ${n} ${cat}`, cat, c.el, key, now).lastInsertRowid);
    // Power 4 total: old loot cap was 2 pieces at once.
    parts.push({ source_id: `db:${pid}`, name: `Loot Near ${n} ${cat}`, category: cat, rarity: "common", power: [2, 1, 1][k], toughness: 2, element: c.el });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','Loot Near Tender',?,?,3800)")
    .run(c.name, c.name, `loot-near/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  c.placementId = Number(db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r, "defense").lastInsertRowid);
}
const tick = () => call("passiveLivesTick", {}, token);
const lootLeft = () => db.prepare("SELECT COUNT(*) AS n FROM loot_retrievals WHERE owner_key=?").get(ownerKey).n;
const inv = () => db.prepare("SELECT qty FROM tender_inventory WHERE owner_key=? AND item_key='reagent:root-sap'").get(ownerKey)?.qty ?? 0;

// 12 pieces near the Near Hand (inside range 1.78),
// 5 far east, beyond every hand's range.
for (let k = 0; k < 12; k++)
  db.prepare(`INSERT INTO loot_retrievals (owner_key,kind,item_key,element,qty,q,r,state,created_at)
    VALUES (?,'item','reagent:root-sap',NULL,1,?,?, 'waiting',?)`)
    .run(ownerKey, 0.2 + (k % 4) * 0.15, 0.8 + Math.floor(k / 4) * 0.15, now);
for (let k = 0; k < 5; k++)
  db.prepare(`INSERT INTO loot_retrievals (owner_key,kind,item_key,element,qty,q,r,state,created_at)
    VALUES (?,'item','reagent:root-sap',NULL,1,5,?, 'waiting',?)`)
    .run(ownerKey, k * 0.1, now); // beyond drift radii too (2026-12-17)
const invBefore = inv();
let t = await tick();
const nearFlights = t.telekineticFlights.filter((f) =>
  f.intent === "loot" && f.placementId === HANDS[0].placementId);
console.log(`lives=${t.lives.map((l) => `${l.name}:${l.intent}/${l.phase}/c${l.carried}`).join(" ")} lootFlights=${t.telekineticFlights.filter((f) => f.intent === "loot").length}`);
// Drift (2026-12-17) may pick up the closest pieces before
// the lift; lifted + already-in-inventory must total 12.
check("all 12 near pieces lift or drift-pick in one act (Power 4, old cap 2)",
  nearFlights.length + (inv() - invBefore) === 12,
  `nearFlights=${nearFlights.length} driftPicked=${inv() - invBefore}`);
check("far loot not swept up by the near hand",
  db.prepare("SELECT COUNT(*) AS n FROM loot_retrievals WHERE owner_key=? AND state='waiting' AND q>=5").get(ownerKey).n === 5);
// Settle flights; pieces land with the Tender.
for (let round = 0; round < 10 && lootLeft() > 5; round++) {
  db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=? AND intent='loot'").run(Date.now() - 1, ownerKey);
  t = await tick();
}
check("12 pieces landed into inventory, conserved",
  inv() - invBefore === 12 && lootLeft() === 5,
  `inv +${inv() - invBefore}, lootLeft=${lootLeft()}`);
const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} pass`);
process.exit(passed === results.length ? 0 : 1);
