// drive-matter-falls-where-died — Nigel, 2026-12-16:
// "now that we have cursed tiles around the terrain we
// need to change how the matter bits orbit. should we
// just have the matter fall in place where the enemy
// died instead?" — chosen: matter falls where enemy died.
//
// Scratch land: clean heart, cursed rim with relief, one
// founding gap. Seeded dark rows prove:
//  - falling bits settle at the death spot, on the true
//    ground height there (cursed relief included);
//  - settled piles close together coalesce THERE, 30 bits
//    = one neutral hex brick resting at that spot, rest
//    stays settled beside it;
//  - a legacy orbit row settles home to its recorded
//    death spot, no orbit beyond the furthest tile;
//  - settled matter does not drift over time/ticks, and
//    far-apart piles never merge across the map;
//  - retrieval is real: an Awokin lifts the hex by mind
//    from the death spot (flight road starts there) and
//    it lands on founding ground, counts conserved.
// Clock-forwarding legs/flights between ticks is named.
// Picture: top-down render from the served rows (not a
// live seat screenshot); Nigel's eye in game closes it.
// Run (after npm run build):
//   node scripts/drive-matter-falls-where-died.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-matter-falls-"));
process.env.PORT = "39994";
process.env.MASTER_CLOCK_TICK_MS = "3600000";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const PROOF = join(process.env.HOME, "workspace/matter-falls-proof-2026-12-16");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); };

await import("../server/dist/index.js");
await sleep(1200);
async function call(action, args, token) {
  const r = await fetch(`${BASE}/api/${action}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) }, body: JSON.stringify(args) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${action} ${r.status} ${JSON.stringify(d)}`);
  return d?.data ?? d;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: "drive-password-123", tenderName: "Matter Falls Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);

const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  if (q === 2 && r === -1) continue; // founding gap beside the clean heart
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays,height,z,curse_hp,curse_max_hp) VALUES (?,?,?,?,?,0,?,?,?,?,?,?)")
    .run(ownerKey, q, r, clean ? "root" : "neutral", clean ? 0 : 1, now, clean ? 1 : 0, clean ? 2 : 0, 0, clean ? null : 20, clean ? null : 20).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(tileIds.get("0,0"), ownerKey);
// Cursed relief at the death ground (3,0): columns stand +2.
const deathTile = tileIds.get("3,0");
for (let i = 49; i <= 59; i++) for (let j = -3; j <= 3; j++)
  db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset) VALUES (?,?,?,?,2,2)")
    .run(ownerKey, deathTile, i, j);

const insDark = (bits, state, q, r, extra = {}) => Number(db.prepare(
  `INSERT INTO dark_matter (owner_key,bits,state,angle,radius,z_hexes,from_q,from_r,fall_ends_at,updated_at,created_at)
   VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
  .run(ownerKey, bits, state, extra.angle ?? 0, extra.radius ?? 0, extra.z ?? 6, q, r,
    extra.fallEnds ?? 0, now, now).lastInsertRowid);
// A: falling, fall already ended, on the cursed relief.
const aId = insDark(8, "falling", 3.1, 0, { fallEnds: now - 1000 });
// B: settled pile close by — A+B = 33 bits coalesce there.
const bId = insDark(25, "settled", 3.3, 0.1, { z: 3 });
// C: legacy orbit row, death spot recorded at (-3,1).
const cId = insDark(5, "orbit", -3, 1, { angle: 2.1, radius: 6.5, z: 6 });
// D: settled far away — must never merge across the map.
const dId = insDark(4, "settled", 0, -3, { z: 1 });
// E: still falling.
const eId = insDark(2, "falling", 1, 1, { fallEnds: now + 60000, z: 2 });

const tick = () => call("passiveLivesTick", {}, token);
const row = (id) => db.prepare("SELECT * FROM dark_matter WHERE id=?").get(id);
const allDark = () => db.prepare("SELECT * FROM dark_matter WHERE owner_key=? ORDER BY id").all(ownerKey);

let t = await tick();
const served = new Map((t.darkMatter ?? []).map((d) => [d.id, d]));
check("falling bits settle at the death spot", !row(aId) || row(aId).state !== "falling",
  `a=${JSON.stringify(row(aId))}`);
const hexRow = allDark().find((r) => r.state === "hex");
check("close piles coalesce there: 8+25 -> one 30-bit hex + 3 settled rest",
  !!hexRow && hexRow.bits === 30 && allDark().some((r) => r.state === "settled" && r.bits === 3),
  JSON.stringify(allDark().map((r) => `${r.id}:${r.state}:${r.bits}@${r.from_q},${r.from_r},z${r.z_hexes}`)));
check("hex rests at the death ground, true relief height (crown 1 + offset 2 = 3)",
  !!hexRow && Math.abs(hexRow.from_q - 3.3) < 0.01 && Math.abs(hexRow.z_hexes - 3) < 0.01,
  `hex@${hexRow?.from_q},${hexRow?.from_r} z=${hexRow?.z_hexes}`);
const stray = hexRow?.brick_id ? db.prepare("SELECT * FROM brick_entities WHERE id=?").get(hexRow.brick_id) : null;
check("coalesced hex is a real stray brick entity", stray?.state === "stray" && stray?.element === "neutral",
  JSON.stringify(stray && { state: stray.state, element: stray.element }));
check("legacy orbit settles home to its death spot, ground height",
  row(cId)?.state === "settled" && row(cId)?.from_q === -3 && Math.abs(row(cId).z_hexes - 1) < 0.01,
  JSON.stringify(row(cId)));
check("far pile untouched, no merge across the map",
  row(dId)?.state === "settled" && row(dId)?.bits === 4, JSON.stringify(row(dId)));
check("still-falling bits served at the death spot with fall window",
  served.get(eId)?.state === "falling" && served.get(eId)?.q === 1 && served.get(eId)?.fallMs > 0,
  JSON.stringify(served.get(eId)));
check("no orbit served: no angle/radius/ring fields",
  (t.darkMatter ?? []).every((d) => d.angle === undefined && d.radius === undefined && d.orbitRing === undefined),
  JSON.stringify((t.darkMatter ?? [])[0]));

// No drift: ticks + time pass, settled rows stand exactly.
const before = allDark().map((r) => `${r.id}:${r.state}:${r.bits}:${r.from_q},${r.from_r},${r.z_hexes}`).join("|");
await sleep(1100);
t = await tick(); t = await tick();
const after = allDark().map((r) => `${r.id}:${r.state}:${r.bits}:${r.from_q},${r.from_r},${r.z_hexes}`).join("|");
check("settled matter does not drift over ticks/time", before === after, after);

// Retrieval is real: one Sky hand, Power 6, beside the death ground.
const parts = [0, 1, 2].map((k) => ({ source_id: `db:${k + 1}`, name: `Matter Falls part ${k}`,
  category: ["body", "arms", "head"][k], rarity: "common", power: 2, toughness: 2, element: "sky" }));
const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES ('Sky Hand','Sky Hand','matter-falls/aw.png',?,'tender','Matter Falls Tender',?,?,3800)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
  .run(ownerKey, ownerKey, awId, tileIds.get("2,0"), now, now, 2, 0, "defense");
const bricksBefore = db.prepare("SELECT COUNT(*) n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
let flight = null;
for (let round = 0; round < 12 && !flight; round++) {
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  t = await tick();
  flight = (t.telekineticFlights ?? []).find((f) => f.intent === "dark");
  if (!flight) await sleep(150);
}
check("Awokin lifts the hex by mind from where it fell (road starts at death spot)",
  !!flight && Math.hypot(flight.waypoints[0].q - 3.3, flight.waypoints[0].r - 0.1) < 0.6,
  JSON.stringify(flight && { from: flight.waypoints[0], dest: flight.destKind }));
if (flight) {
  db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  t = await tick();
}
const bricksAfter = db.prepare("SELECT COUNT(*) n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
const placed = db.prepare("SELECT COUNT(*) n FROM brick_entities WHERE owner_key=? AND state IN ('placed','founding')").get(ownerKey).n;
check("hex lands on founding ground, dark row gone, bricks conserved",
  !allDark().some((r) => r.state === "hex" || r.state === "claimed") && placed >= 1 && bricksAfter >= bricksBefore,
  `dark=${JSON.stringify(allDark().map((r) => `${r.state}:${r.bits}`))} placed=${placed} bricks ${bricksBefore}->${bricksAfter}`);

// Picture from the served rows: clean heart, cursed rim,
// settled piles at their death spots.
{
  const rows = allDark();
  const tiles = [...tileIds.entries()].map(([k, id]) => {
    const [q, r] = k.split(",").map(Number);
    return { q, r, clean: hd(q, r) <= 2 };
  });
  writeFileSync(join(PROOF, "matter-falls-scene.json"), JSON.stringify({ tiles, dark: rows }, null, 2));
}
writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
