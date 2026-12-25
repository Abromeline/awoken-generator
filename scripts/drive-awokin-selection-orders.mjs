// Selection orders (Nigel, 2026-12-25): selection stands after
// an order; re-order turns from current fractional place, no
// snap back; left click on a new Awokin deselects the group.
// Server assertions on the real setMarch + source pins for the
// client click law; flat-face picture of the standing land.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const PROOF = join(process.env.HOME, "workspace/awokin-selection-orders-proof-2026-12-25");
mkdirSync(PROOF, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(process.env.HOME, "workspace/awokin-selection-scratch-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "selection-orders-drive";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(c ? "  ok -" : "  FAIL -", n, x); };
await import("../server/dist/index.js");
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
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Selection Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,lighthouse_lit,updated_at) VALUES (?,3800,3,'warden',100,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,created_at,sealed_trays) VALUES (?,?,?,'root',?,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',1,2,'root',?,'image/png',?)")
    .run(`Sel ${cat}`, cat, `sel/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Sel ${cat}`, category: cat, rarity: "common", power: 1, toughness: 2, element: "root" });
}
const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('Walker','Walker','sel/aw.png',?,'tender','Selection Tender',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,?,?)")
  .run(ownerKey, ownerKey, awId, T(-2, 0), now, now, -2, 0);
const row = () => db.prepare("SELECT tile_id AS tileId,pos_q AS posQ,pos_r AS posR,march_path AS marchPath,march_since AS marchSince,march_ends AS marchEnds FROM field_placements WHERE owner_key=? AND awakened_id=?").get(ownerKey, awId);

// Order east to (2,0), then age the march to 60% of its road.
await call("setMarch", { awakenedId: awId, tileId: T(2, 0) }, token);
let r0 = row();
ok("first order marches east", !!r0.marchPath && JSON.parse(r0.marchPath).at(-1) === T(2, 0), JSON.stringify(r0));
const span = r0.marchEnds - r0.marchSince;
db.prepare("UPDATE field_placements SET march_since=?, march_ends=? WHERE owner_key=? AND awakened_id=?")
  .run(Date.now() - span * 0.6, Date.now() + span * 0.4, ownerKey, awId);
// Current place at 60% of -2..2 road ≈ q=0.4. Re-order north.
await call("setMarch", { awakenedId: awId, tileId: T(0, -2) }, token);
let r1 = row();
ok("re-order starts from current fractional place, not origin", r1.posQ > 0.1 && r1.posQ < 0.9 && Math.abs(r1.posR) < 0.2, `pos=(${r1.posQ},${r1.posR})`);
ok("new road origin is the nearer hex, no backtrack", [T(0, 0), T(1, 0)].includes(JSON.parse(r1.marchPath)[0]), r1.marchPath);
ok("new road ends at the new target", JSON.parse(r1.marchPath).at(-1) === T(0, -2), r1.marchPath);
// Movement stream reckons from pos: import compiled module if exported.
try {
  const ms = await import("../server/dist/movementStream.js");
  const pos = ms.movementPositions(ownerKey).get(`aw:${awId}`);
  ok("stream place is at the turn point, no snap", pos && Math.hypot(pos.q - r1.posQ, pos.r - r1.posR) < 0.35, JSON.stringify(pos));
} catch (e) { ok("stream place is at the turn point, no snap", false, String(e)); }
// Source pins: client click law + prediction from drawn place.
const terr = readFileSync("client/src/Territory.tsx", "utf8");
ok("selection stands: ground tap on chosen member orders, not reselects", terr.includes("chosenIds.includes(occupant.awakenedId)"));
ok("new target deselects group (figure tap)", terr.includes("setSelectedAwoken(pl.awakenedId)") && terr.includes("setSelectedGroup([])"));
ok("prediction from streamed current place", terr.includes("movementRef.current.at(`aw:${awakenedId}`"));
ok("flat march starts at pos point", terr.includes("centers[0] = { cx: centers[0].cx + (dp0.px - dc0.px)"));
// Picture: flat face standing land.
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680 });
await page.evaluateOnNewDocument((tok) => localStorage.setItem("awoken-tender-token", tok), token);
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => {});
await sleep(6000);
await page.screenshot({ path: join(PROOF, "selection-orders-flat.png") }).catch(() => {});
await browser.close();
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
