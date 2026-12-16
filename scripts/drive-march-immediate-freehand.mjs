// DRIVE — MARCH ORDERS ANSWER AT ONCE (Nigel, 2026-12-16):
// 1. a march order cancels every other job; a marcher
//    re-orders from the hex it has reached.
// 2. march is the default movement: left-select, then
//    left-order (tap marches; drag free-draws).
// 3. the line is drawn freely, not straight — blips even
//    along the drawn path's true length.
// Run after build:server: node scripts/drive-march-immediate-freehand.mjs
import { join } from "node:path";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

console.log("§A census — left orders, freehand line, both faces");
{
  const terr = readFileSync("client/src/Territory.tsx", "utf8");
  const voxel = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
  const actions = readFileSync("server/src/actions.ts", "utf8");
  ok("Territory: march default on plain ground tap with a company chosen",
    terr.includes("MARCH IS THE DEFAULT MOVEMENT (Nigel, 2026-12-16)"));
  ok("Territory: freehand march spreads by drawn length",
    terr.includes("fireFreehandMarch") && terr.includes("segLens"));
  ok("Territory: 2D left press on open ground begins freehand line",
    terr.includes("linePathRef.current = { pts: [p]") && terr.includes("marchDefaultIds"));
  ok("Territory: selection kept after line order (re-order at once)",
    !terr.includes("void fireLineMarch(ids, { x: ld.x0"));
  ok("Voxel: left press marchline gesture + freehand overlay blips",
    voxel.includes('"marchline"') && voxel.includes("marchpath") && voxel.includes("onMarchFreehand"));
  ok("Voxel: press on an Awokin still bands (reselect)",
    voxel.includes("!onAwokin"));
  ok("server: no already-marching refusal remains",
    !actions.includes("already on the march — recall it, or let it arrive.\""));
  ok("server: march cancels passive life + owed top stream",
    actions.includes("cancelOtherJobs") && actions.includes("dest_kind='top-pending'"));
}

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-march-"));
process.env.PORT = "39942";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39942";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const c = await call("claimTender", { password: "drive-march-pw", tenderName: "March Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(c.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const now = Date.now();
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at, last_seen_at) VALUES (?, 5000, ?, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 5000, last_seen_at = ?")
  .run(ownerKey, now, now, now);
const tiles = [];
for (let q = 0; q <= 4; q++)
  tiles.push(Number(db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, created_at) VALUES (?, ?, 0, 'root', 0, ?)")
    .run(ownerKey, q, now).lastInsertRowid));
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', 9, 9, 'root', ?, 'image/png', ?)")
    .run(`Marcher ${cat}`, cat, `march/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Marcher ${cat}`, category: cat, rarity: "common", power: 9, toughness: 9, element: "root" });
}
const awId = Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES ('Marcher', 'Marcher', 'march/x.png', ?, 'tender', 'March Tender', ?, ?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
const placementId = Number(db.prepare(`INSERT INTO field_placements
  (owner_key, awakened_id, tile_id, placed_at, last_moved_at, stance, follow, hp, pos_q, pos_r, stance_ordered, patrol_path, patrol_since)
  VALUES (?, ?, ?, ?, ?, 'standing', 1, 99, 0, 0, 0, ?, ?)`)
  .run(ownerKey, awId, tiles[0], now, now, JSON.stringify([tiles[0], tiles[1], tiles[0]]), now).lastInsertRowid);
// a whim job + an owed top stream stand against the order
db.prepare(`INSERT INTO passive_lives (owner_key, placement_id, awakened_id, intent, phase, carried,
  from_q, from_r, from_z, to_q, to_r, to_z, started_at, ends_at)
  VALUES (?, ?, ?, 'raise', 'telekinetic', 3, 0, 0, 3, 1, 0, 3, ?, ?)`)
  .run(ownerKey, placementId, awId, now, now + 60000);
db.prepare(`INSERT INTO telekinetic_flights (owner_key, placement_id, awakened_id, brick_id, intent, dest_kind, seq, waypoints, started_at, ends_at, created_at)
  VALUES (?, ?, ?, NULL, 'raise', 'top-pending', 0, '[]', ?, ?, ?)`)
  .run(ownerKey, placementId, awId, now, now, now);

console.log("§B the order cancels every other job, at once");
{
  const r = await call("setMarch", { awakenedId: awId, tileId: tiles[4] }, c.token);
  const p = db.prepare("SELECT * FROM field_placements WHERE id = ?").get(placementId);
  ok("march laid to the far hex", r.steps === 4 && !!p.march_path, JSON.stringify(r));
  ok("whim job cancelled (passive life gone)",
    !db.prepare("SELECT id FROM passive_lives WHERE placement_id = ?").get(placementId));
  ok("owed top stream struck",
    !db.prepare("SELECT id FROM telekinetic_flights WHERE placement_id = ? AND dest_kind = 'top-pending'").get(placementId));
  ok("patrol and follow ended", !p.patrol_path && p.follow === 0);
}

console.log("§C a marcher turns at once from the hex it has reached");
{
  // half the road walked: reached tile index 2
  const p0 = db.prepare("SELECT * FROM field_placements WHERE id = ?").get(placementId);
  const span = p0.march_ends - p0.march_since;
  db.prepare("UPDATE field_placements SET march_since = ?, march_ends = ? WHERE id = ?")
    .run(Date.now() - span / 2, Date.now() + span / 2, placementId);
  const r = await call("setMarch", { awakenedId: awId, tileId: tiles[0] }, c.token);
  const p = db.prepare("SELECT * FROM field_placements WHERE id = ?").get(placementId);
  const road = JSON.parse(p.march_path);
  ok("re-order accepted mid-march, road home from reached hex",
    r.steps === 2 && road[0] === tiles[2] && road[road.length - 1] === tiles[0],
    JSON.stringify({ r, road }));
  // order to the hex it stands on stops it there, free
  const p1 = db.prepare("SELECT * FROM field_placements WHERE id = ?").get(placementId);
  const span1 = p1.march_ends - p1.march_since;
  db.prepare("UPDATE field_placements SET march_since = ?, march_ends = ? WHERE id = ?")
    .run(Date.now() - span1 * 0.6, Date.now() + span1 * 0.4, placementId);
  const r2 = await call("setMarch", { awakenedId: awId, tileId: tiles[1] }, c.token);
  const p2 = db.prepare("SELECT * FROM field_placements WHERE id = ?").get(placementId);
  ok("ordered to its reached hex: stops there, no charge",
    r2.steps === 0 && r2.energy === 0 && !p2.march_path && p2.tile_id === tiles[1],
    JSON.stringify({ r2, tile: p2.tile_id }));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
