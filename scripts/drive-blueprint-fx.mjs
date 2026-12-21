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
process.env.PORT = "39996";
process.env.WORKSHOP_PASSWORD = "blueprint-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39996";
const PROOF = join(process.env.HOME, "workspace/blueprint-fx-proof-2026-12-21");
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
const node = (id, type, values = {}) => ({ id, type, x: 0, y: 0, values });
const wire = (f, t) => ({ id: `${f}-${t}`, fromNode: f, fromPort: "then", toNode: t });
async function saveGraph(name, nodes, wires) {
  const out = await call("saveBlueprintGraph", { name, kind: "behaviour", doc: { nodes, wires } }, null, wtoken);
  if (!out.data?.id) throw new Error(`save ${name}: ${JSON.stringify(out.raw)}`);
  return out.data.id;
}
const attach = (target, graphId) => call("attachBlueprintGraph", { target, graphId }, null, wtoken);
const settle = async (n=3) => { for (let i=0;i<n;i++){ await call("getTerritory", {}, token); await sleep(700);} };
const fighterHp = () => db.prepare("SELECT hp, shield FROM field_placements WHERE awakened_id=?").get(awakenedId);


// FX pickers are a whitelist; out-of-range burst refused.
const badFx = await call("saveBlueprintGraph", { name:"Bad fx", kind:"behaviour",
  doc:{ nodes:[node("s","start"),node("x","launch",{projectile:"shard",count:1,range:6,harm:1,cooldown:1,fxStyle:"comet",fxTrail:3,fxBurst:14})], wires:[wire("s","x")] } }, null, wtoken);
check("effect style picker is a whitelist", badFx.status>=400, JSON.stringify(badFx.raw).slice(0,140));
const badBurst = await call("saveBlueprintGraph", { name:"Bad burst", kind:"behaviour",
  doc:{ nodes:[node("s","start"),node("x","launch",{projectile:"shard",count:1,range:6,harm:1,cooldown:1,fxStyle:"meteor",fxTrail:3,fxBurst:500})], wires:[wire("s","x")] } }, null, wtoken);
check("burst size is clamped by validation range", badBurst.status>=400, JSON.stringify(badBurst.raw).slice(0,140));

async function launchAndReadFx(name, fx) {
  const g = await saveGraph(name, [node("s","start"),
    node("x","launch",{projectile:"shard",count:1,range:6,harm:1,cooldown:1,...fx}), node("h","hold")],
    [wire("s","x"), wire("x","h")]);
  await attach("enemy:walker", g);
  let seen = null;
  for (let i=0;i<12 && !seen;i++){
    const terr = (await call("getTerritory",{},token)).data;
    seen = (terr.strikes ?? []).filter(st=>st.fx).at(-1)?.fx ?? null;
    if (!seen) await sleep(700);
  }
  await attach("enemy:walker", null);
  await sleep(1200);
  return seen;
}
const meteorFx = await launchAndReadFx("Meteor launch", {fxStyle:"meteor",fxTrail:9,fxBurst:40});
check("graphed meteor launch carries style/trail/burst on witness",
  meteorFx?.style==="meteor" && meteorFx.trail===9 && meteorFx.burst===40, JSON.stringify(meteorFx));
const shardFx = await launchAndReadFx("Shard launch", {fxStyle:"cluster",fxTrail:1,fxBurst:5});
check("graphed shard launch differs visibly (trail 1, burst 5)",
  shardFx?.style==="cluster" && shardFx.trail===1 && shardFx.burst===5, JSON.stringify(shardFx));
check("meteor burst >> shard burst (particle counts differ)", (meteorFx?.burst??0) > (shardFx?.burst??0)*4);
const plainFx = await launchAndReadFx("Plain launch", {fxStyle:"plain",fxTrail:0,fxBurst:0});
check("plain launch carries no trail/burst", plainFx?.style==="plain" && plainFx.trail===0 && plainFx.burst===0, JSON.stringify(plainFx));

// Editor screenshot: Launch + Attack effect pickers.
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
await page.waitForSelector("[data-bp-canvas]", { timeout: 15000 }); await sleep(800);
async function dragPalette(type, dx, dy) {
  const from = await page.evaluate((t) => { const el = document.querySelector(`[data-bp="palette"][data-type="${t}"]`);
    el.scrollIntoView({block:"center"}); const r = el.getBoundingClientRect(); return { x: r.left+40, y: r.top+14 }; }, type);
  const canvas = await page.evaluate(() => { const r = document.querySelector("[data-bp-canvas]").getBoundingClientRect(); return { x: r.left, y: r.top }; });
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  await page.mouse.move(canvas.x+dx, canvas.y+dy, { steps: 12 }); await page.mouse.up(); await sleep(350);
}
await dragPalette("launch", 420, 80);
await dragPalette("attack", 420, 430);
const labels = await page.evaluate(() => [...document.querySelectorAll("[data-bp-node]")].map(e=>e.textContent));
check("editor Launch shows effect style/trail/burst pickers; Attack burst",
  labels.some(t=>t.includes("Launch")&&t.includes("effect style")&&t.includes("trail shards")&&t.includes("burst")) &&
  labels.some(t=>t.includes("Attack")&&t.includes("burst")), labels.join(" | ").slice(0,400));
await page.screenshot({ path: join(PROOF, "blueprint-fx-pickers.png") });
await browser.close();
console.log(`\nBLUEPRINT FX DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
