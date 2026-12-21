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
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "blueprint-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/blueprint-proof-2026-12-20");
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
  const clean = hd(q, r) <= 2;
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
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,1,1,0,NULL,NULL,0)")
  .run(ownerKey, awakenedId, T(1, 0), now, now);
// A walker on cursed ground at (4,0): standing law holds it still.
const walkerId = Number(db.prepare("INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,pos_q,pos_r,power,lvl,size_class,max_hp,mode,mode_until,home_q,home_r) VALUES (?,?, 'walker',?,300,4,0,1,1,0,300,'',0,4,0)")
  .run(ownerKey, T(4, 0), now).lastInsertRowid);
const walkerPos = () => db.prepare("SELECT pos_q AS q, pos_r AS r FROM homeland_wanderers WHERE id=?").get(walkerId);

// Workshop token for API refusals + browser seat.
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "blueprint-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
check("workshop unlocks", !!wtoken);
const noAuth = await call("getBlueprintShelf", {});
check("shelf refused without workshop word", noAuth.status >= 400, `status ${noAuth.status}`);
const loop = await call("saveBlueprintGraph", { name: "Loop", kind: "behaviour", doc: {
  nodes: [{ id: "a", type: "start", x: 0, y: 0, values: {} }, { id: "b", type: "chase", x: 9, y: 0, values: {} }, { id: "c", type: "pace", x: 9, y: 9, values: { mult: 2 } }],
  wires: [{ id: "1", fromNode: "a", fromPort: "then", toNode: "b" }, { id: "2", fromNode: "b", fromPort: "then", toNode: "c" }, { id: "3", fromNode: "c", fromPort: "then", toNode: "b" }] } }, null, wtoken);
check("loop graph refused plainly", loop.status >= 400 && /loop/i.test(JSON.stringify(loop.raw)), JSON.stringify(loop.raw).slice(0, 120));
const wrongKind = await call("saveBlueprintGraph", { name: "Wrong", kind: "spell", doc: {
  nodes: [{ id: "a", type: "cast_start", x: 0, y: 0, values: {} }, { id: "b", type: "chase", x: 9, y: 0, values: {} }],
  wires: [{ id: "1", fromNode: "a", fromPort: "then", toNode: "b" }] } }, null, wtoken);
check("behaviour node in spell graph refused", wrongKind.status >= 400, JSON.stringify(wrongKind.raw).slice(0, 120));
const many = Array.from({ length: 70 }, (_, i) => ({ id: `n${i}`, type: i === 0 ? "start" : "hold", x: i, y: 0, values: {} }));
const over = await call("saveBlueprintGraph", { name: "Many", kind: "behaviour", doc: { nodes: many, wires: [] } }, null, wtoken);
check("over-limit graph refused", over.status >= 400 && /at most/i.test(JSON.stringify(over.raw)));

// Baseline: walker holds still under standing law.
await call("getTerritory", {}, token); await sleep(1200); await call("getTerritory", {}, token);
const base = walkerPos();
check("walker holds still with no graph", Math.abs(base.q - 4) < 0.01 && Math.abs(base.r) < 0.01, JSON.stringify(base));

// ── Browser: the real workshop seat ──
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000, args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 1500, height: 950 });
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 }).catch(() => {});
await page.evaluate((t, w) => { localStorage.setItem("awoken-tender-token", t); localStorage.setItem("awoken-workshop-token", w); }, token, wtoken);
await page.reload({ waitUntil: "networkidle2", timeout: 60000 }).catch(() => {});
await sleep(1500);
const clickText = async (text) => {
  const okClick = await page.evaluate((t) => {
    const el = [...document.querySelectorAll("button")].find(b => b.textContent.trim().includes(t));
    if (!el) return false; el.scrollIntoView(); el.click(); return true;
  }, text);
  await sleep(700); return okClick;
};
check("Workshop door opens", await clickText("Workshop"));
check("UI Workspace opens", await clickText("UI Workspace"));
check("Blueprints tab opens", await clickText("Blueprints"));
await page.waitForSelector("[data-bp-canvas]", { timeout: 15000 });
await sleep(800);

async function dragPaletteToCanvas(type, dx, dy) {
  const from = await page.evaluate((t) => {
    const el = document.querySelector(`[data-bp="palette"][data-type="${t}"]`); el.scrollIntoView({block:"center"});
    const r = el.getBoundingClientRect(); return { x: r.left + 40, y: r.top + 14 };
  }, type);
  const canvas = await page.evaluate(() => { const r = document.querySelector("[data-bp-canvas]").getBoundingClientRect(); return { x: r.left, y: r.top }; });
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  await page.mouse.move(canvas.x + dx, canvas.y + dy, { steps: 12 }); await page.mouse.up();
  await sleep(350);
  console.log("    drag", type, await page.evaluate(() => [...document.querySelectorAll("[data-bp-node]")].map(e=>e.textContent.slice(0,30)).join(" | ")));
}
async function nodeIds() {
  return page.evaluate(() => [...document.querySelectorAll("[data-bp-node]")].map(el => el.getAttribute("data-bp-node")));
}
async function dragWire(fromIdx, port, toIdx) {
  const pts = await page.evaluate((fi, p, ti) => {
    const nodes = [...document.querySelectorAll("[data-bp-node]")];
    const out = nodes[fi].querySelector(`[data-bp="out"][data-port="${p}"]`).getBoundingClientRect();
    const inn = nodes[ti].querySelector("[data-bp-in]").getBoundingClientRect();
    return { x1: out.left + 8, y1: out.top + 8, x2: inn.left + 8, y2: inn.top + 8 };
  }, fromIdx, port, toIdx);
  await page.mouse.move(pts.x1, pts.y1); await page.mouse.down();
  await page.mouse.move(pts.x2, pts.y2, { steps: 12 }); await page.mouse.up();
  await sleep(350);
}
const wireCount = () => page.evaluate(() => document.querySelectorAll("[data-bp-wire]").length);

// Behaviour graph: When it acts -> If near (then) -> Chase; otherwise -> Wander. Plus pace on chase road.
await dragPaletteToCanvas("if_near", 430, 120);
await dragPaletteToCanvas("chase", 740, 90);
await dragPaletteToCanvas("wander", 740, 300);
let ids = await nodeIds();
check("nodes dragged onto canvas", ids.length === 4, `nodes=${ids.length}`);
await dragWire(0, "then", 1);
await dragWire(1, "then", 2);
await dragWire(1, "otherwise", 3);
check("three wires drawn", (await wireCount()) === 3, `wires=${await wireCount()}`);
await page.evaluate(() => { const i = document.querySelector('input[aria-label="Graph name"]'); i.focus(); i.select(); });
await page.keyboard.type("Walker hunts the near");
await page.screenshot({ path: join(PROOF, "blueprint-behaviour-wired.png") });
await clickText("Save graph");
await sleep(600);
let shelf = (await call("getBlueprintShelf", {}, null, wtoken)).data;
const beh = shelf.graphs.find(g => g.name === "Walker hunts the near");
check("behaviour graph saved from editor", !!beh && beh.doc.nodes.length === 4 && beh.doc.wires.length === 3);
// Reopen it.
await clickText("New graph");
await clickText("Open “Walker hunts the near”");
ids = await nodeIds();
check("graph reopens with its nodes", ids.length === 4 && (await wireCount()) === 3);
// Give it to the Walker.
await page.evaluate(() => {
  const row = [...document.querySelectorAll("div")].find(d => d.textContent.startsWith("Walker") && d.querySelector("button"));
  row.querySelectorAll("button")[0].click();
});
await sleep(800);
shelf = (await call("getBlueprintShelf", {}, null, wtoken)).data;
check("graph given to walker", shelf.attachments.some(a => a.target === "enemy:walker" && a.graphId === beh.id));
// It chases: distance to Awokin at (1,0) shrinks across settles.
const dist0 = Math.abs(walkerPos().q - 1);
for (let i = 0; i < 6; i++) { await call("getTerritory", {}, token); await sleep(900); }
const dist1 = Math.abs(walkerPos().q - 1);
check("walker now chases the Awokin", dist1 < dist0 - 0.3, `dist ${dist0.toFixed(2)} -> ${dist1.toFixed(2)} pos=${JSON.stringify(walkerPos())}`);
// Take it away: standing law returns (holds still).
await call("attachBlueprintGraph", { target: "enemy:walker", graphId: null }, null, wtoken);
const hold0 = walkerPos();
for (let i = 0; i < 3; i++) { await call("getTerritory", {}, token); await sleep(900); }
const hold1 = walkerPos();
check("taking graph away restores standing law (settles home, away from Awokin)", hold1.q > hold0.q - 0.01, `${JSON.stringify(hold0)} -> ${JSON.stringify(hold1)}`);

// Spell graph: When cast -> cost +3 -> heal more +5, given to Heal.
await clickText("Spell graphs");
await sleep(500);
await dragPaletteToCanvas("cost", 430, 120);
await dragPaletteToCanvas("heal_more", 740, 120);
ids = await nodeIds();
check("spell nodes dragged", ids.length === 3, `nodes=${ids.length}`);
await dragWire(0, "then", 1);
await dragWire(1, "then", 2);
check("spell wires drawn", (await wireCount()) === 2);
await page.evaluate(() => {
  const cost = document.querySelector('input[aria-label^="Change its energy cost"]');
  const heal = document.querySelector('input[aria-label^="Mend more health"]');
  const set = (el, v) => { const s = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set; s.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); };
  set(cost, "3"); set(heal, "5");
});
await sleep(300);
await page.evaluate(() => { const i = document.querySelector('input[aria-label="Graph name"]'); i.focus(); i.select(); });
await page.keyboard.type("Heal costs more, mends more");
await page.screenshot({ path: join(PROOF, "blueprint-spell-wired.png") });
await clickText("Save graph");
await sleep(600);
shelf = (await call("getBlueprintShelf", {}, null, wtoken)).data;
const spellG = shelf.graphs.find(g => g.name === "Heal costs more, mends more");
check("spell graph saved with values", !!spellG && JSON.stringify(spellG.doc).includes('"delta":3') && JSON.stringify(spellG.doc).includes('"bonus":5'),
  JSON.stringify(spellG?.doc ?? {}).slice(0, 200));
// Give to Heal (first spell row matching Heal label).
await page.evaluate(() => {
  const rows = [...document.querySelectorAll("div")].filter(d => d.textContent.startsWith("Heal") && [...d.querySelectorAll("button")].some(b => b.textContent.includes("Give this graph")));
  rows[0].querySelectorAll("button")[0].click();
});
await sleep(800);
shelf = (await call("getBlueprintShelf", {}, null, wtoken)).data;
check("graph given to Heal", shelf.attachments.some(a => a.target === "spell:heal" && a.graphId === spellG.id));
// Real cast: energy 4 (standing cost 2 would pass; graphed cost 5 refuses naming 5).
db.prepare("UPDATE tender_resources SET energy=4 WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE field_placements SET hp=1 WHERE owner_key=?").run(ownerKey);
const refused = await call("castMapWorking", { spellKey: "heal", awakenedId }, token);
check("graphed Heal costs 5, refused at 4 energy", refused.status >= 400 && /costs 5/.test(JSON.stringify(refused.raw)), JSON.stringify(refused.raw).slice(0, 160));
// Cast for real until it lands; healed must beat standing tier alone.
let healed = 0, cost = 0;
for (let i = 0; i < 12 && !healed; i++) {
  db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
  db.prepare("UPDATE field_placements SET hp=1 WHERE owner_key=?").run(ownerKey);
  const r = await call("castMapWorking", { spellKey: "heal", awakenedId }, token);
  if (r.data?.healed) { healed = r.data.healed; cost = r.data.cost; }
}
check("graphed Heal lands, mends tier+5, costs 5", healed >= 10 && cost === 5, `healed=${healed} cost=${cost}`);
// Revert: standing cost returns.
await call("attachBlueprintGraph", { target: "spell:heal", graphId: null }, null, wtoken);
db.prepare("UPDATE tender_resources SET energy=4 WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE field_placements SET hp=1 WHERE owner_key=?").run(ownerKey);
let backCost = 0;
for (let i = 0; i < 12 && !backCost; i++) {
  db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
  db.prepare("UPDATE field_placements SET hp=1 WHERE owner_key=?").run(ownerKey);
  const r = await call("castMapWorking", { spellKey: "heal", awakenedId }, token);
  if (r.data?.cost) backCost = r.data.cost;
}
check("taking spell graph away restores cost 2", backCost === 2, `cost=${backCost}`);
// Version restore: save v2 then bring back v1.
const v2 = await call("saveBlueprintGraph", { id: beh.id, name: beh.name, kind: "behaviour",
  doc: { nodes: [{ id: "s", type: "start", x: 0, y: 0, values: {} }], wires: [] } }, null, wtoken);
check("second save versions", v2.data?.version === 2, JSON.stringify(v2.data));
await call("restoreBlueprintGraph", { id: beh.id, version: 1 }, null, wtoken);
shelf = (await call("getBlueprintShelf", {}, null, wtoken)).data;
const restored = shelf.graphs.find(g => g.id === beh.id);
check("version 1 brought back", restored.doc.nodes.length === 4 && restored.version === 3);

await browser.close();
console.log(`\nBLUEPRINT DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
