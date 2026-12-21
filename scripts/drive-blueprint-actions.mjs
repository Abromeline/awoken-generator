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
const PROOF = join(process.env.HOME, "workspace/blueprint-actions-proof-2026-12-21");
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

// Bite migrates to Attack; palette has no bite.
const biteG = await saveGraph("Old bite", [node("s","start"), node("b","bite",{mult:2}), node("h","hold")], [wire("s","b"), wire("b","h")]);
let shelf = (await call("getBlueprintShelf", {}, null, wtoken)).data;
const migrated = shelf.graphs.find(g=>g.id===biteG).doc.nodes.find(n=>n.id==="b");
check("old bite graph migrates to Attack", migrated.type==="attack" && migrated.values.mult===2, JSON.stringify(migrated));
check("palette: Attack/Summon/Launch, no Bite", ["attack","summon","launch"].every(t=>shelf.nodes.some(n=>n.type===t)) && !shelf.nodes.some(n=>n.type==="bite"));
const badSummon = await call("saveBlueprintGraph", { name:"Bad", kind:"behaviour", doc:{ nodes:[node("s","start"),node("x","summon",{kind:"dragon",ghost:true,size:"small",count:1,cap:1,cooldown:1})], wires:[wire("s","x")] } }, null, wtoken);
check("summon kind picker is a whitelist", badSummon.status>=400, JSON.stringify(badSummon.raw).slice(0,120));

// SUMMON: ghost medium maulers, 2 at once, cap 3.
const summonG = await saveGraph("Summon ghosts", [node("s","start"),
  node("x","summon",{kind:"mauler",ghost:true,size:"medium",count:2,cap:3,cooldown:1}), node("h","hold")],
  [wire("s","x"), wire("x","h")]);
await attach("enemy:walker", summonG);
await settle(4);
let kids = db.prepare("SELECT kind, mode, size_class AS sc, hp, max_hp AS mh FROM homeland_wanderers WHERE parent_id=?").all(walkerId);
check("summon calls ghost medium maulers", kids.length>=2 && kids.every(k=>k.kind==="mauler_m"&&k.mode==="ghost"&&k.sc===1), JSON.stringify(kids));
await sleep(1500); await settle(4);
kids = db.prepare("SELECT kind, mode FROM homeland_wanderers WHERE parent_id=?").all(walkerId);
check("summon cap holds at 3", kids.length<=3, `kids=${kids.length}`);
// Solid small creepers via a second graph on mauler? walker graph swap: solid, count1 cap5 -> new solid appears.
const solidG = await saveGraph("Summon solid", [node("s","start"),
  node("x","summon",{kind:"creeper",ghost:false,size:"small",count:1,cap:5,cooldown:1}), node("h","hold")],
  [wire("s","x"), wire("x","h")]);
await attach("enemy:walker", solidG); await settle(4);
kids = db.prepare("SELECT kind, mode FROM homeland_wanderers WHERE parent_id=?").all(walkerId);
check("solid summon stands solid", kids.some(k=>k.kind==="creeper"), JSON.stringify(kids));

// LAUNCH: fire volley 3 x harm2 at fighter (dist 3), travel + burn.
db.prepare("UPDATE field_placements SET hp=500, shield=0, shield_max=0 WHERE awakened_id=?").run(awakenedId);
const launchG = await saveGraph("Launch fire", [node("s","start"),
  node("x","launch",{projectile:"fire",count:3,range:6,harm:2,cooldown:60}), node("h","hold")],
  [wire("s","x"), wire("x","h")]);
await attach("enemy:walker", launchG);
await settle(3); await sleep(2600); await settle(3);
const afterLaunch = fighterHp();
check("launch volley lands harm on arrival (+burn)", afterLaunch.hp <= 500-6, JSON.stringify(afterLaunch));

// ATTACK replaces bite: a moth (never bites standing) wired to attack strikes.
db.prepare("INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,pos_q,pos_r,power,lvl,size_class,max_hp,mode,mode_until,home_q,home_r) VALUES (?,?, 'moth',?,300,2,0,2,90,0,300,'',0,2,0)")
  .run(ownerKey, T(2,0), Date.now());
db.prepare("UPDATE field_placements SET hp=500, shield=0, shield_max=0 WHERE awakened_id=?").run(awakenedId);
const attackG = await saveGraph("Moth attacks", [node("s","start"),
  node("a","attack",{mult:3,reach:2,cooldown:1}), node("h","hold")], [wire("s","a"), wire("a","h")]);
await attach("enemy:moth", attackG);
await attach("enemy:walker", null);
for (let i=0;i<8 && fighterHp().hp>=500;i++){ await call("getTerritory",{},token); await sleep(800); }
check("attack node makes the moth strike hard", fighterHp().hp < 500, JSON.stringify({f:fighterHp(), moth:db.prepare("SELECT kind,pos_q,pos_r,mode,last_strike_at,power,lvl FROM homeland_wanderers WHERE kind='moth'").get(), place:db.prepare("SELECT pos_q,pos_r,tile_id FROM field_placements WHERE awakened_id=?").get(awakenedId)}));
await attach("enemy:moth", null);


// EVENT NODES: When it is hurt / When it dies (event-only graph).
const badDeath = await call("saveBlueprintGraph", { name:"Bad death", kind:"behaviour",
  doc:{ nodes:[node("d","when_dies"),node("c","chase")], wires:[wire("d","c")] } }, null, wtoken);
check("movement on a death road is refused in plain words", badDeath.status>=400 && /death road/.test(JSON.stringify(badDeath.raw)), JSON.stringify(badDeath.raw).slice(0,160));
const dupHurt = await call("saveBlueprintGraph", { name:"Dup hurt", kind:"behaviour",
  doc:{ nodes:[node("a","when_hurt"),node("b","when_hurt")], wires:[] } }, null, wtoken);
check("two When-it-is-hurt beginnings refused", dupHurt.status>=400, JSON.stringify(dupHurt.raw).slice(0,120));
const eventG = await saveGraph("Hurt and death", [
  node("hu","when_hurt"), node("hs","summon",{kind:"creeper",ghost:true,size:"small",count:1,cap:2,cooldown:1}),
  node("di","when_dies"), node("ds","summon",{kind:"fray",ghost:false,size:"small",count:1,cap:2,cooldown:1}),
  node("dl","launch",{projectile:"shard",count:2,range:6,harm:3,cooldown:1})],
  [wire("hu","hs"), wire("di","ds"), wire("ds","dl")]);
await attach("enemy:walker", eventG);
db.prepare("DELETE FROM homeland_wanderers WHERE parent_id=? OR kind='moth'").run(walkerId);
db.prepare("UPDATE homeland_wanderers SET pos_q=2,pos_r=0,hp=200,max_hp=200,mode='',last_strike_at=0 WHERE id=?").run(walkerId);
db.prepare("UPDATE field_placements SET hp=500,shield=0,shield_max=0 WHERE awakened_id=?").run(awakenedId);
for (let i=0;i<10;i++){ await call("getTerritory",{},token); await sleep(700);
  if (db.prepare("SELECT COUNT(*) c FROM homeland_wanderers WHERE parent_id=? AND kind='creeper'").get(walkerId).c>0) break; }
kids = db.prepare("SELECT kind, mode FROM homeland_wanderers WHERE parent_id=?").all(walkerId);
check("when hurt: blow lands, ghost creeper summoned in reaction", kids.some(k=>k.kind==="creeper"&&k.mode==="ghost"), JSON.stringify(kids));
// Death: one hp left, fighter fells it; death-spawn + dying volley.
db.prepare("UPDATE homeland_wanderers SET hp=1 WHERE id=?").run(walkerId);
db.prepare("UPDATE field_placements SET hp=500,shield=0,shield_max=0 WHERE awakened_id=?").run(awakenedId);
for (let i=0;i<30;i++){ await call("getTerritory",{},token); await sleep(700);
  if (!db.prepare("SELECT id FROM homeland_wanderers WHERE id=?").get(walkerId)) break; }
kids = db.prepare("SELECT kind, mode FROM homeland_wanderers WHERE parent_id=?").all(walkerId);
check("when dies: death-spawn fray stands at the death spot", kids.some(k=>k.kind==="fray"), JSON.stringify(kids));
await sleep(1500); await settle(3);
check("when dies: dying volley lands harm", fighterHp().hp <= 500-6, JSON.stringify(fighterHp()));
await attach("enemy:walker", null);

// Editor screenshot with the three action nodes + pickers.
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
await dragPalette("when_hurt", 330, 60);
await dragPalette("when_dies", 620, 60);
await dragPalette("summon", 330, 300);
await dragPalette("launch", 620, 300);
await dragPalette("attack", 620, 540);
const labels = await page.evaluate(() => [...document.querySelectorAll("[data-bp-node]")].map(e=>e.textContent));
check("editor shows event starts + Summon/Launch/Attack with pickers",
  labels.some(t=>t.includes("When it is hurt")) && labels.some(t=>t.includes("When it dies")) &&
  labels.some(t=>t.includes("Summon")&&t.includes("which enemy")&&t.includes("ghost")) &&
  labels.some(t=>t.includes("Launch")&&t.includes("projectile type")&&t.includes("per volley")) &&
  labels.some(t=>t.includes("Attack")&&t.includes("reach")), labels.join(" | ").slice(0,300));
await page.screenshot({ path: join(PROOF, "blueprint-event-nodes.png") });
await browser.close();
console.log(`\nBLUEPRINT ACTIONS DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
