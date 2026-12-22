// drive-cursed-matter-tiles — Nigel, 2026-12-22: stranded
// matter bits on cursed land become full cursed hex tiles
// merged into the map, obstacles invaders navigate.
// Run (after npm run build): node scripts/drive-cursed-matter-tiles.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-cursed-matter-"));
process.env.PORT = "39993"; process.env.MASTER_CLOCK_TICK_MS = "3600000";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/cursed-matter-proof-2026-12-22");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); };
await import("../server/dist/index.js"); await sleep(1200);
async function call(action, args, token) {
  const r = await fetch(`${BASE}/api/${action}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) }, body: JSON.stringify(args) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${action} ${r.status} ${JSON.stringify(d)}`);
  return d?.data ?? d;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: "drive-password-123", tenderName: "Cursed Matter Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays,height,z,curse_hp,curse_max_hp) VALUES (?,?,?,?,?,0,?,?,?,?,?,?)")
    .run(ownerKey, q, r, clean ? "root" : "neutral", clean ? 0 : 1, now, clean ? 1 : 0, clean ? 2 : 0, 0, clean ? null : 20, clean ? null : 20).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
db.prepare("UPDATE tender_progress SET lighthouse_lit=0 WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(tileIds.get("0,0"), ownerKey);
const old = now - 10 * 60_000;
const insDark = (bits, state, q, r, created) => Number(db.prepare(
  `INSERT INTO dark_matter (owner_key,bits,state,angle,radius,z_hexes,from_q,from_r,fall_ends_at,updated_at,created_at) VALUES (?,?,?,0,0,1,?,?,0,?,?)`)
  .run(ownerKey, bits, state, q, r, created, created).lastInsertRowid);
// Aged scattered piles on cursed tile (3,0): 20+20+25 = 65 -> two columns, 5 rest.
insDark(20, "settled", 2.8, 0.2, old); insDark(20, "settled", 3.3, -0.2, old); insDark(25, "settled", 3.0, 0.35, old);
// Young pile on same tile: untouched. Aged pile on clean land: untouched.
const youngId = insDark(12, "settled", -3, 0, now);
const cleanId = insDark(25, "settled", 0, 1, old);
const tick = () => call("passiveLivesTick", {}, token);
let t = await tick();
const cursedTile = tileIds.get("3,0");
const darkBricks = db.prepare("SELECT * FROM brick_entities WHERE owner_key=? AND element='dark' AND state='placed'").all(ownerKey);
check("aged piles gather: 65 bits raise two cursed columns", darkBricks.length === 2, JSON.stringify(darkBricks.map(b=>`${b.col_i},${b.col_j} L${b.level}`)));
const cols = darkBricks.map(b => db.prepare("SELECT * FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?").get(ownerKey, cursedTile, b.col_i, b.col_j));
check("columns merged into map: offset +1, unpurified (purifiable)", cols.every(c => c && c.offset_cubes === 1 && c.purified === 0), JSON.stringify(cols));
const rest = db.prepare("SELECT COALESCE(SUM(bits),0) s FROM dark_matter WHERE owner_key=? AND from_q>2.5").get(ownerKey).s;
check("5 aged bits remain settled on the tile", rest === 5, `rest=${rest}`);
check("young pile untouched", db.prepare("SELECT bits FROM dark_matter WHERE id=?").get(youngId)?.bits === 12);
check("aged pile on clean land untouched (no merge)", db.prepare("SELECT bits,state FROM dark_matter WHERE id=?").get(cleanId)?.bits === 25);
check("event spoken", (t.events ?? []).some(e => e.includes("merges into the cursed land")), JSON.stringify(t.events));
// Served on the territory read (every face reads columns).
const read = await call("getTerritory", {}, token);
const servedTile = (read.tiles ?? []).find(x => x.id === cursedTile);
check("raised columns served in territory snapshot", !!servedTile && (servedTile.columns ?? []).filter(c => c.offset >= 1).length >= 2,
  JSON.stringify(servedTile?.columns?.filter(c=>c.offset>=1)));
// Invader steering: wanderer east of a raised column, goal clean heart west.
const col = darkBricks[0];
const cq = col.col_i / 17, cr = col.col_j / 17;
const wid = Number(db.prepare(`INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,pos_q,pos_r,power,lvl,last_strike_at,home_q,home_r) VALUES (?,?, 'fray', ?, 50, ?, ?, 2, 1, ?, ?, ?)`)
  .run(ownerKey, cursedTile, now, cq + 0.35, cr, now, 3, 0).lastInsertRowid);
await call("getTerritory", {}, token); // prime watermark
let minD = Infinity, moved = false;
for (let k = 0; k < 14; k++) {
  await sleep(700);
  await call("getTerritory", {}, token);
  const w = db.prepare("SELECT pos_q q, pos_r r FROM homeland_wanderers WHERE id=?").get(wid);
  if (!w) break;
  minD = Math.min(minD, Math.hypot(w.q - cq, w.r - cr));
  if (Math.hypot(w.q - (cq + 0.35), w.r - cr) > 0.05) moved = true;
}
check("invader moves but never enters the raised cursed column", moved && minD > 0.035, `moved=${moved} minDist=${minD.toFixed(3)}`);
// Picture: served rows scene (honest: render from rows, not live seat).
writeFileSync(join(PROOF, "cursed-matter-scene.json"), JSON.stringify({ darkBricks, cols }, null, 2));
writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify(results, null, 2));
const failed = results.filter(r => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
