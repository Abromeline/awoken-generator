// SAFE PURIFIED GROUND GUARANTEE (Nigel, 2026-12-22):
// every Tender keeps at least one standable purified hex.
// Cases: fresh tender, groundless existing account, only
// floating purified tile, only still-gathering purified
// tile, beacon ring cursed, sole safe hex cannot fall to
// damage, audit sweep over all lands, progress untouched.
import { join } from "node:path";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-safe-ground-"));
process.env.PORT = "3997";
process.env.WORKSHOP_PASSWORD = "safe-ground-drive-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:3997", PW = process.env.WORKSHOP_PASSWORD;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(c ? "  ok -" : "  FAIL -", n, c ? "" : x); };
await import("../server/dist/index.js"); await sleep(2500);
async function call(a, args, token) {
  const res = await fetch(`${BASE}/api/${a}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) }, body: JSON.stringify(args ?? {}) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${a} ${res.status} ${JSON.stringify(d)}`);
  return d;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const tiles = k => db.prepare("SELECT * FROM territory_tiles WHERE owner_key=? ORDER BY id").all(k);
const safe = k => tiles(k).filter(t => !t.cursed && t.z === 0 && t.build_stage !== 1);
async function claim(name) {
  const c = await call("claimTender", { password: PW, tenderName: name });
  const id = db.prepare("SELECT id FROM tenders WHERE code=?").get(c.tender.code).id;
  const k = `tender:${id}`;
  db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,updated_at,class_key) VALUES (?,3800,0,?,'warden') ON CONFLICT(owner_key) DO UPDATE SET class_key='warden'").run(k, Date.now());
  return { token: c.token, k };
}
function cursedWorld(k) {
  const ins = db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,curse_hp,curse_max_hp,created_at) VALUES (?,?,?,'root',1,10,10,?)");
  const ids = {};
  for (const [q, r] of [[0,0],[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]) ids[`${q},${r}`] = Number(ins.run(k, q, r, Date.now()).lastInsertRowid);
  return ids;
}
// Fresh
{ const F = await claim("Fresh Safe"); await call("ensureFirstSeed", {}, F.token);
  ok("fresh tender starts with safe purified ground", safe(F.k).length === 1, JSON.stringify(tiles(F.k).map(t=>[t.q,t.r,t.cursed])));
  const cols = db.prepare("SELECT COUNT(*) n FROM territory_column_state WHERE owner_key=? AND tile_id=? AND purified=1").get(F.k, safe(F.k)[0].id).n;
  ok("safe hex columns all purified (289)", cols === 289, String(cols)); }
// Groundless existing + progress untouched
{ const G = await claim("Groundless Safe"); const ids = cursedWorld(G.k);
  db.prepare("UPDATE territory_tiles SET sprigs=12 WHERE id=?").run(ids["1,0"]);
  const before = JSON.stringify(tiles(G.k).filter(t => t.id !== ids["0,0"]));
  const terr = await call("getTerritory", {}, G.token);
  ok("groundless account given heart back on read", safe(G.k).length === 1 && safe(G.k)[0].id === ids["0,0"]);
  ok("tender stands on safe hex same read", terr.tender?.tileId === ids["0,0"], JSON.stringify(terr.tender));
  ok("other tiles progress untouched (sprigs kept)", tiles(G.k).find(t=>t.id===ids["1,0"]).sprigs===12 && tiles(G.k).filter(t=>t.cursed).length===6);
  // sole safe cannot fall
  db.prepare("UPDATE territory_tiles SET hp=5 WHERE id=?").run(ids["0,0"]);
  const dmg = await call("damageTileHp", { tileId: ids["0,0"], damage: 20 }, G.token);
  ok("sole safe hex cannot fall to damage", dmg.cursed === false && safe(G.k).length === 1, JSON.stringify(dmg)); }
// Only floating purified
{ const A = await claim("Floating Only"); const ids = cursedWorld(A.k);
  db.prepare("UPDATE territory_tiles SET cursed=0, curse_hp=NULL, curse_max_hp=NULL, z=2 WHERE id=?").run(ids["1,0"]);
  await call("getTerritory", {}, A.token);
  ok("floating-only clean tile does not satisfy guarantee; ground square given", safe(A.k).length === 1 && safe(A.k)[0].id === ids["0,0"], JSON.stringify(safe(A.k).map(t=>t.id)));
  ok("floating tile untouched", tiles(A.k).find(t=>t.id===ids["1,0"]).z === 2 && !tiles(A.k).find(t=>t.id===ids["1,0"]).cursed); }
// Only gathering purified
{ const B = await claim("Gathering Only"); const ids = cursedWorld(B.k);
  db.prepare("UPDATE territory_tiles SET cursed=0, curse_hp=NULL, curse_max_hp=NULL, build_stage=1 WHERE id=?").run(ids["1,0"]);
  await call("getTerritory", {}, B.token);
  ok("gathering-only clean tile does not satisfy guarantee", safe(B.k).length === 1); }
// Beacon ring
{ const C = await claim("Beacon Ring Safe"); const ids = cursedWorld(C.k);
  const bid = Number(db.prepare("INSERT INTO territory_buildings (owner_key,tile_id,building_type,status,placed_at) VALUES (?,?,'bastion','active',?)").run(C.k, ids["1,0"], Date.now()).lastInsertRowid);
  db.prepare("INSERT INTO star_seeds (owner_key,tile_id,level,state,bastion_building_id,created_at) VALUES (?, ?,4,'held',?,?)").run(C.k, ids["1,0"], bid, Date.now());
  await call("getTerritory", {}, C.token);
  ok("beacon/bastion ring purified incl. its hex", safe(C.k).length >= 1 && !tiles(C.k).find(t=>t.id===ids["1,0"]).cursed); }
// Audit sweep: seed a groundless land directly, no read
{ const D = await claim("Audit Safe"); cursedWorld(D.k);
  const { auditSafeGroundAllLands } = await import("../server/dist/actions.js");
  const r = await auditSafeGroundAllLands();
  ok("audit sweep backfills existing accounts without login read", safe(D.k).length === 1 && r.ensured >= 1, JSON.stringify(r));
  const r2 = await auditSafeGroundAllLands();
  ok("audit sweep idempotent", r2.ensured === 0, JSON.stringify(r2)); }
console.log(`\nSAFE GROUND DRIVE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
