// Walk refusal (Nigel, 2026-12-15: "no cursed tiles anymore
// why can't walk"): his live stand is the bastion stack's
// z7 tile (height 5) at (0,0), clean neighbours around it,
// cursed ground beyond the clean ring and one cursed tile
// buried under a clean z1 tile at (1,-1). The stride judged
// the hex under the figure's DRAWN centre — ~200px above
// the ground centre — and found the cursed hex at (0,-3):
// every WASD step refused as cursed, the anchor report
// naming that phantom hex to setTenderTile. This drive
// seeds that land shape on the home map and walks WASD in
// every direction: the body must cross onto the true clean
// neighbours (server stand follows, no cursed notice), and
// a long walk north must still stop at the TRUE cursed
// ring with the cursed refusal spoken.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/walk-refusal-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "home-"));
process.env.PORT = "39997";
process.env.WORKSHOP_PASSWORD = "walk-refusal-drive";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39997";
const PROOF = join(process.env.HOME, "workspace/walk-refusal-proof-2026-12-15");
mkdirSync(PROOF, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok: !!ok, detail }); console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); };
await import("../server/dist/index.js");
await sleep(1500);
async function call(action, args, token) { const r = await fetch(`${BASE}/api/${action}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) }, body: JSON.stringify(args) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${action} ${r.status} ${JSON.stringify(d)}`); return d?.data ?? d; }
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Walk Refusal Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'runewright',NULL,100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='runewright',lighthouse_lit=1,protection_bank_ms=1800000").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const ins = db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,z) VALUES (?,?,?,'root',?,0,NULL,?,?,?,?)");
const tile = (q, r, cursed, height, z) => Number(ins.run(ownerKey, q, r, cursed, now, Math.max(0, height - 1), height, z).lastInsertRowid);
for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) {
  if (hd(q, r) > 4) continue;
  if (q === 1 && r === -1) continue; // seeded below: cursed under clean
  if (hd(q, r) <= 2) tile(q, r, 0, 1, 0);
  else tile(q, r, 1, 0, 0);
}
// (1,-1): cursed z0 buried under clean z1 height 6 (live shape)
tile(1, -1, 1, 0, 0);
const cleanTopNE = tile(1, -1, 0, 6, 1);
// The bastion stack at (0,0): grounded layers, floating
// layers, and the z7 height-5 stand on top (live tile id 8).
tile(0, 0, 0, 1, 1);
for (const z of [2, 3, 4, 5, 6]) tile(0, 0, 0, 1, z);
const standId = tile(0, 0, 0, 5, 7);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(standId, ownerKey);
const cursedCount = db.prepare("SELECT count(*) c FROM territory_tiles WHERE owner_key=? AND cursed=1").get(ownerKey).c;
console.log("seeded stand", standId, "cursed", cursedCount);

const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio"] });
const page = await browser.newPage();
await page.setViewport({ width: 1180, height: 820, deviceScaleFactor: 1 });
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument(tok => { localStorage.setItem("awoken-tender-token", tok); }, token);
await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
await sleep(3000);
console.log("entry", JSON.stringify(await page.evaluate(() => ({ buttons: [...document.querySelectorAll("button")].map(b => b.textContent.trim()).slice(0, 16), text: document.body.innerText.slice(0, 300) }))));
await page.evaluate(() => { [...document.querySelectorAll("button")].find(x => /Terrain Map/.test(x.textContent))?.click(); });
let st = null;
for (let i = 0; i < 60; i++) {
  st = await page.evaluate(() => ({ pos: window.__tenderJump?.pos?.() ?? null, anchor: window.__tenderJump?.anchor?.() ?? null, notice: document.querySelector(".hex-notice")?.textContent ?? null }));
  if (st.pos) break;
  await sleep(500);
}
console.log("map open", JSON.stringify(st));
check("Tender stands on the z7 bastion tile", st.anchor === standId, JSON.stringify(st));
await sleep(1500);
const state = () => page.evaluate(() => ({ pos: window.__tenderJump.pos(), anchor: window.__tenderJump.anchor(), notice: document.querySelector(".hex-notice")?.textContent ?? null }));
const serverStand = () => db.prepare("SELECT tender_tile_id id FROM tender_progress WHERE owner_key=?").get(ownerKey).id;
const tileRow = id => db.prepare("SELECT q,r,cursed,height,z FROM territory_tiles WHERE id=?").get(id);

async function walk(key, ms, name) {
  const before = await state();
  await page.keyboard.down(key); await sleep(ms); await page.keyboard.up(key); await sleep(900);
  const after = await state();
  const moved = Math.hypot(after.pos.x - before.pos.x, after.pos.y - before.pos.y);
  console.log(name, JSON.stringify({ before, after, moved, server: serverStand() }));
  return { before, after, moved };
}

// East off the bastion stack onto the true clean neighbour.
let w = await walk("d", 2200, "D east");
check("WASD east walks off the z7 stand", w.moved > 30, `moved=${w.moved.toFixed(1)}`);
check("east anchor is a true clean tile, not the phantom cursed (0,-3)",
  w.after.anchor !== standId && tileRow(w.after.anchor).cursed === 0 && !(tileRow(w.after.anchor).q === 0 && tileRow(w.after.anchor).r === -3),
  JSON.stringify(tileRow(w.after.anchor)));
check("server stand followed east onto clean ground",
  serverStand() !== standId && tileRow(serverStand()).cursed === 0, JSON.stringify(tileRow(serverStand())));
check("no cursed refusal spoken walking east", !/Cursed ground/.test(w.after.notice ?? ""), w.after.notice ?? "");

// West back across home, south, then north: every direction walks.
w = await walk("a", 2200, "A west");
check("WASD west walks", w.moved > 30 && tileRow(w.after.anchor).cursed === 0, `moved=${w.moved.toFixed(1)} anchor=${JSON.stringify(tileRow(w.after.anchor))}`);
w = await walk("s", 1800, "S south");
check("WASD south walks", w.moved > 25 && tileRow(w.after.anchor).cursed === 0, `moved=${w.moved.toFixed(1)} anchor=${JSON.stringify(tileRow(w.after.anchor))}`);
check("no cursed refusal spoken south/west", !/Cursed ground/.test(w.after.notice ?? ""), w.after.notice ?? "");

// Long north: crosses the clean ring, then the TRUE cursed
// ring refuses — anchor stays clean, refusal spoken.
w = await walk("w", 6000, "W north long");
check("WASD north walks the clean ring", w.moved > 60, `moved=${w.moved.toFixed(1)}`);
check("true cursed ring still refuses: anchor and server stand stay clean",
  tileRow(w.after.anchor).cursed === 0 && tileRow(serverStand()).cursed === 0,
  `anchor=${JSON.stringify(tileRow(w.after.anchor))} server=${JSON.stringify(tileRow(serverStand()))}`);
check("cursed refusal spoken at the true ring", /Cursed ground/.test(w.after.notice ?? ""), w.after.notice ?? "");

await page.screenshot({ path: join(PROOF, "walk-refusal-home.png") });
writeFileSync(join(PROOF, "walk-refusal-results.json"), JSON.stringify(results, null, 2));
await browser.close();
const fails = results.filter(r => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} pass`);
process.exit(fails.length ? 1 : 0);
