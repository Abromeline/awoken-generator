// DOUGIE'S GHOST-RAISING FLIGHT — DRIVE (Nigel, 2026-12-16).
// "As he flies over the columns he turn enemy matter into
// the ghost skeletons." Boots the real server, seeds enemy
// matter, arms the flight clock, and proves: Dougie enters
// over the cursed rim heading through the richest pile,
// bits under his flight become small ghost walkers in mass
// (bits consumed, remainder kept, hex bricks untouched),
// ghosts rush (mode rush, parent Dougie), and he leaves
// when the flight ends. Run after build:server.
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
import { DOUGIE_STATS, DOUGIE_BITS_PER_GHOST, DOUGIE_GHOST_CAP_PER_LAND } from "../server/dist/cursedEnemies.js";

const OUT = "/tmp/dougie-proof";
mkdirSync(OUT, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(OUT, "data-"));
process.env.PORT = "3994";
process.env.WORKSHOP_PASSWORD = "dougie-drive";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:3994";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("  ok -", name); } else { fail++; console.log("  FAIL -", name, extra); } };

ok("Dougie gargantuan body 60hp AC+4, 3 bits a ghost, cap 30",
  DOUGIE_STATS.hp === 60 && DOUGIE_STATS.acBonus === 4 && DOUGIE_BITS_PER_GHOST === 3 && DOUGIE_GHOST_CAP_PER_LAND === 30);

await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const c = await call("claimTender", { password: "dougie-drive-password", tenderName: "Dougie Drive" });
const id = db.prepare("SELECT id FROM tenders WHERE code = ?").get(c.tender.code).id;
const ownerKey = `tender:${id}`, token = c.token, now = Date.now();
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, updated_at) VALUES (?, 3800, 3, 'warden', ?) ON CONFLICT(owner_key) DO UPDATE SET total_exp = 3800, class_key = 'warden'").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at, last_seen_at) VALUES (?, 5000, ?, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 5000, last_seen_at = ?").run(ownerKey, now, now, now);
const tile = (q, r, cursed) => Number(db.prepare(
  "INSERT INTO territory_tiles (owner_key, q, r, element, cursed, created_at) VALUES (?, ?, ?, ?, ?, ?)")
  .run(ownerKey, q, r, cursed ? "neutral" : "root", cursed, Date.now()).lastInsertRowid);
tile(0, 0, 0); tile(1, 0, 0); tile(2, 0, 0);
const rim = tile(3, 0, 1); tile(4, 0, 1); tile(5, 0, 1);
async function advance(ms) {
  db.prepare("UPDATE tender_progress SET battle_watermark = ? WHERE owner_key = ?").run(Date.now() - ms, ownerKey);
  db.prepare("UPDATE homeland_wanderers SET mode_until = mode_until - ? WHERE owner_key = ? AND mode_until > 0 AND kind != 'dougie'").run(ms, ownerKey);
  db.prepare("UPDATE tender_resources SET last_seen_at = ? WHERE owner_key = ?").run(Date.now(), ownerKey);
  return call("getTerritory", {}, token);
}
await advance(0);
// Enemy matter: a rich pile on clean ground, a small pile,
// and a coalesced hex brick that must NOT be raised.
const pile = (bits, state, q, r) => Number(db.prepare(
  "INSERT INTO dark_matter (owner_key, bits, state, angle, radius, z_hexes, from_q, from_r, fall_ends_at, updated_at, created_at) VALUES (?, ?, ?, 0, 0, 1, ?, ?, 0, ?, ?)")
  .run(ownerKey, bits, state, q, r, Date.now(), Date.now()).lastInsertRowid);
const rich = pile(31, "settled", 1, 0);
const hexBrick = pile(30, "hex", 1.4, 0.3);
db.prepare("UPDATE tender_progress SET dougie_next_flight_at = ? WHERE owner_key = ?").run(Date.now() - 1000, ownerKey);
let st = await advance(1000);
let dougie = db.prepare("SELECT * FROM homeland_wanderers WHERE owner_key = ? AND kind = 'dougie'").get(ownerKey);
ok("Dougie entered on his flight", !!dougie && dougie.mode === "flying", JSON.stringify(dougie));
ok("served to the client as species dougie", st.wanderers.some(w => w.kind === "dougie" && w.species === "dougie"));
ok("entered over the cursed rim heading through the pile",
  dougie && dougie.pos_q >= 3 && dougie.dir_q < 0, JSON.stringify(dougie && [dougie.pos_q, dougie.dir_q]));
// Fly him over the pile: seat him above it, settle lived time.
db.prepare("UPDATE homeland_wanderers SET pos_q = 1.2, pos_r = 0 WHERE id = ?").run(dougie.id);
for (let i = 0; i < 6; i++) { await advance(4000); db.prepare("UPDATE homeland_wanderers SET pos_q = 1.2, pos_r = 0 WHERE id = ? AND kind = 'dougie'").run(dougie.id); }
const ghosts = db.prepare("SELECT * FROM homeland_wanderers WHERE owner_key = ? AND kind = 'ghostwalker'").all(ownerKey);
ok("ghost skeleton walkers rose in mass", ghosts.length >= 8, `ghosts=${ghosts.length}`);
ok("ghosts are Dougie's, rushing, small", ghosts.every(g => g.parent_id === dougie.id && g.mode === "rush" && g.hp <= 3));
const richRow = db.prepare("SELECT * FROM dark_matter WHERE id = ?").get(rich);
ok("bits consumed (31 -> remainder under 3 or gone)", !richRow || richRow.bits < 3, JSON.stringify(richRow));
const hexRow = db.prepare("SELECT * FROM dark_matter WHERE id = ?").get(hexBrick);
ok("coalesced hex brick untouched", hexRow && hexRow.bits === 30 && hexRow.state === "hex");
// Flight ends: he leaves, nothing paid, ghosts remain.
db.prepare("UPDATE homeland_wanderers SET mode_until = ? WHERE id = ?").run(Date.now() - 1000, dougie.id);
await advance(2000);
ok("flight over: Dougie gone over the rim",
  !db.prepare("SELECT id FROM homeland_wanderers WHERE id = ?").get(dougie.id));
console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
