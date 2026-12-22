// DRIVE — BLUEPRINTS (Nigel, 2026-12-20): behaviour and
// spell graphs first, drag nodes and connect them.
// In the real workshop seat, with simulated pointer drags:
// palette -> canvas, wire road to road, save, reopen,
// give to a walker (which then CHASES instead of holding),
// give a spell graph to Heal (cost + heal change in a real
// cast), take both away (standing behaviour returns).
// Refusals: loop wire, wrong-kind node, over-limit graph,
// unauthenticated shelf.
// Run (after npm run build): node scripts/drive-blueprints.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/blueprint-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39995";
process.env.WORKSHOP_PASSWORD = "blueprint-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39995";
const PROOF = join(process.env.HOME, "workspace/world-events-proof-2026-12-22");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token, workshop) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}),
      ...(workshop ? { "x-workshop-token": workshop } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data?.data ?? data, raw: data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: "blueprint-drive-pw", tenderName: "BlueprintDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100,lighthouse_lit=0").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
db.prepare("INSERT INTO spell_unlocks (owner_key,spell_key,unlocked_at) VALUES (?,?,?) ON CONFLICT DO NOTHING").run(ownerKey, "heal", now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) {
  if (hd(q, r) > 4) continue;
  const clean = hd(q, r) === 0;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp,sprigs) VALUES (?,?,?,?,?,0,NULL,?,?,?,?,?,?)")
    .run(ownerKey, q, r, "root", clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 20, clean ? null : 20, 10).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
// One standing Awokin at (1,0), wounded for Heal later.
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?, 'common',3,10,'root',?,'image/png',?)")
    .run(`Bp ${cat}`, cat, `bp/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Bp ${cat}`, category: cat, rarity: "common", power: 3, toughness: 10, element: "root" });
}
const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('BpOne','BpOne','bp/one.png',?,'tender','BlueprintDrive',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,500,1,0,0,0,0)")
  .run(ownerKey, awakenedId, T(1, 0), now, now);
// A walker on cursed ground at (4,0): standing law holds it still.
const walkerId = Number(db.prepare("INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,pos_q,pos_r,power,lvl,size_class,max_hp,mode,mode_until,home_q,home_r) VALUES (?,?, 'walker',?,300,4,0,1,1,0,300,'',0,4,0)")
  .run(ownerKey, T(4, 0), now).lastInsertRowid);
const walkerPos = () => db.prepare("SELECT pos_q AS q, pos_r AS r FROM homeland_wanderers WHERE id=?").get(walkerId);


const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "blueprint-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
check("workshop unlocks", !!wtoken);
const node = (id, type, values = {}, x = 0, y = 0) => ({ id, type, x, y, values });
const wire = (f, t) => ({ id: `${f}-${t}`, fromNode: f, fromPort: "then", toNode: t });
// World graph: star falls -> gold burst; beacon unlit -> summon ghost walkers; tile purified -> launch from tile.
const wg = await call("saveBlueprintGraph", { name: "World answers", kind: "world", doc: { nodes: [
  node("sf", "when_star_falls"), node("eb", "ember_burst", { count: 50, colour: "gold" }),
  node("bu", "when_beacon_unlit"), node("sm", "summon", { kind: "walker", ghost: true, size: "small", count: 2, cap: 4, cooldown: 1 }),
  node("tp", "when_tile_purified"), node("ln", "launch", { projectile: "fire", count: 1, range: 6, harm: 2, cooldown: 1, fxStyle: "cluster", fxTrail: 3, fxBurst: 14 }),
], wires: [wire("sf", "eb"), wire("bu", "sm"), wire("tp", "ln")] } }, null, wtoken);
check("world graph saves", !!wg.data?.id, JSON.stringify(wg.raw).slice(0, 160));
const att = await call("attachBlueprintGraph", { target: "world", graphId: wg.data.id }, null, wtoken);
check("world graph given to the world", att.status < 400, JSON.stringify(att.raw).slice(0, 120));
const badWorld = await call("saveBlueprintGraph", { name: "Bad world", kind: "world",
  doc: { nodes: [node("s", "start")], wires: [] } }, null, wtoken);
check("behaviour beginning refused in world graph", badWorld.status >= 400);

// Starfall: wind the anchor back a day of online hours until a star falls.
let terr = null, fell = null;
for (let i = 0; i < 8 && !fell; i++) {
  db.prepare("INSERT INTO tender_attention (owner_key, eye, updated_at, break_until, total_spent, starfall_anchor_at, starfall_seen_at) VALUES (?,0,?,0,0,?,?) ON CONFLICT(owner_key) DO UPDATE SET starfall_anchor_at=excluded.starfall_anchor_at, starfall_seen_at=excluded.starfall_seen_at")
    .run(ownerKey, Date.now(), Date.now() - 24 * 3600000, Date.now());
  terr = (await call("getTerritory", {}, token)).data;
  fell = db.prepare("SELECT tile_id AS tileId FROM star_seeds WHERE owner_key=? AND state='fallen'").get(ownerKey);
}
check("star falls (served event road)", !!fell);
const starEv = (terr.worldEvents ?? []).find(e => e.kind === "star_falls");
check("starfall served as world event with gold burst road", !!starEv && (terr.worldEvents ?? []).some(e => e.kind === "burst" && e.colour === "gold"),
  JSON.stringify(terr.worldEvents));
check("glowing hex stands on cursed landing", (terr.starHexes ?? []).length === 1, JSON.stringify(terr.starHexes));

// Glowing hex purifies column by column over time.
const hexTile = terr.starHexes[0].tileId;
db.prepare("UPDATE tender_resources SET last_seen_at=? WHERE owner_key=?").run(Date.now(), ownerKey);
db.prepare("UPDATE star_hexes SET settled_at = ? WHERE owner_key=?").run(Date.now() - 10 * 20000, ownerKey);
terr = (await call("getTerritory", {}, token)).data;
const cols = db.prepare("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND tile_id=? AND purified=1").get(ownerKey, hexTile).n;
check("star hex purifies columns over time (10 cols)", cols >= 10, `cols=${cols}`);

// Completion: purify all but a few columns, let the hex finish -> claim + gold burst + launch from tile.
const tileRow = db.prepare("SELECT q, r FROM territory_tiles WHERE id=?").get(hexTile);
// move placement near the tile so the launch road finds it
db.prepare("UPDATE field_placements SET pos_q=?, pos_r=?, tile_id=? WHERE awakened_id=?").run(tileRow.q, tileRow.r, hexTile, awakenedId);
db.prepare("UPDATE tender_resources SET last_seen_at=? WHERE owner_key=?").run(Date.now(), ownerKey);
db.prepare("UPDATE star_hexes SET settled_at = ? WHERE owner_key=?").run(Date.now() - 400 * 20000, ownerKey);
terr = (await call("getTerritory", {}, token)).data;
const claimed = db.prepare("SELECT cursed FROM territory_tiles WHERE id=?").get(hexTile).cursed === 0;
check("territory completes and claims at 289 columns", claimed);
check("gold ember burst on completion + tile_purified event",
  (terr.worldEvents ?? []).some(e => e.kind === "burst" && e.colour === "gold" && e.burst === 60) &&
  (terr.worldEvents ?? []).some(e => e.kind === "tile_purified"), JSON.stringify(terr.worldEvents?.slice(-4)));
check("launch aimed from event place (strike witness from tile)",
  (terr.strikes ?? []).some(st => st.fromTileId === hexTile && st.element === "fire"), JSON.stringify((terr.strikes ?? []).slice(-2)));

// Beacon unlit -> ghost walkers summoned at the beacon.
db.prepare("UPDATE tender_progress SET lighthouse_lit=1, protection_bank_ms=1800000 WHERE owner_key=?").run(ownerKey);
await call("setLighthouse", { lit: false }, token);
terr = (await call("getTerritory", {}, token)).data;
const ghosts = db.prepare("SELECT COUNT(*) AS n FROM homeland_wanderers WHERE owner_key=? AND parent_id=-1 AND mode='ghost'").get(ownerKey).n;
check("beacon unlit summons ghost walkers at event place", ghosts >= 2, `ghosts=${ghosts}`);
check("beacon_unlit served", (terr.worldEvents ?? []).some(e => e.kind === "beacon_unlit"));

// Editor: World graphs tab, beginnings + ember burst in palette, give-to-world row.
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 1000 });
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 }).catch(() => {});
await page.evaluate((t, w) => { localStorage.setItem("awoken-tender-token", t); localStorage.setItem("awoken-workshop-token", w); }, token, wtoken);
await page.reload({ waitUntil: "networkidle2", timeout: 60000 }).catch(() => {});
await sleep(1500);
const clickText = async (text) => { const ok = await page.evaluate((t) => {
  const el = [...document.querySelectorAll("button")].find(b => b.textContent.trim().includes(t));
  if (!el) return false; el.scrollIntoView(); el.click(); return true; }, text); await sleep(700); return ok; };
await clickText("Workshop"); await clickText("UI Workspace"); await clickText("Blueprints");
await page.waitForSelector("[data-bp-canvas]", { timeout: 15000 }); await sleep(600);
await clickText("World graphs"); await sleep(600);
const palette = await page.evaluate(() => [...document.querySelectorAll("[data-bp=\"palette\"]")].map(e => e.getAttribute("data-type")));
check("world palette: 3 beginnings + ember burst + summon/launch/attack",
  ["when_star_falls", "when_tile_purified", "when_beacon_unlit", "ember_burst", "summon", "launch", "attack"].every(t => palette.includes(t)), palette.join(","));
const bodyText = await page.evaluate(() => document.body.textContent);
check("give-to-the-world row stands", bodyText.includes("Give a graph to the world") && bodyText.includes("The world"));
await page.screenshot({ path: join(PROOF, "world-graphs-editor.png") });
await browser.close();
console.log(`\nWORLD EVENTS DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
