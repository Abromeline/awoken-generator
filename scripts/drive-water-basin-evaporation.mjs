// DRIVE — BASIN-SIZE EVAPORATION (Nigel,
// 2026-12-24): "i dont want each territory tracking its
// own springs. i want water hex blocks that spread
// combine and flow across the territory if enough are
// in one location they become a spring, pushing the
// flow of water to the point of least resistance.
// rivers then flow in those same directions until
// stopped by blocks they can not pass. if the water
// is running from a higher level, it can fill the
// basin and spill over at the point of least
// resistance. minecraft water physics in 6 directions"
// Keeper threshold: 7 joined full blocks (level 8).
// Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/water-basin-evaporation-proof-2026-12-24");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/water-basin-evaporation-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "basinevap-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data?.data ?? data, raw: data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: "basinevap-drive-pw", tenderName: "BasinEvapDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const DIRS = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,0,1,0)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const seedCell = (i, j, level, source = false, ground = 1) =>
  db.prepare("INSERT INTO water_cells (owner_key,col_i,col_j,tile_id,level,source,lake,ground,updated_at) VALUES (?,?,?,?,?, ?,0,?,?) ON CONFLICT(owner_key,col_i,col_j) DO UPDATE SET level=excluded.level,source=excluded.source,lake=0,ground=excluded.ground")
    .run(ownerKey, i, j, T(0, 0), level, source ? 1 : 0, ground, Date.now());
await call("getTerritory", {}, token);
const settleAgo = (sec) => db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'settle','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at").run(ownerKey, Date.now() - sec * 1000);
const clearAll = () => {
  db.prepare("DELETE FROM water_cells WHERE owner_key=?").run(ownerKey);
  db.prepare("DELETE FROM water_emitters WHERE owner_key=?").run(ownerKey);
  try { db.prepare("DELETE FROM territory_column_state WHERE owner_key=?").run(ownerKey); } catch {}
};
const setGround = (i, j, ground) => {
  // Column ownership is nearest tile centre; the drive
  // shapes only columns well inside tile (0,0) or (1,0).
  let tileId = T(0, 0), bestD = Infinity;
  for (const [k, id] of tileIds) { const [q, r] = k.split(",").map(Number);
    const d = hd(i - 17 * q, j - 17 * r); if (d < bestD) { bestD = d; tileId = id; } }
  db.prepare("DELETE FROM territory_column_state WHERE owner_key=? AND col_i=? AND col_j=?").run(ownerKey, i, j);
  if (ground !== 1)
    db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes) VALUES (?,?,?,?,?)")
      .run(ownerKey, tileId, i, j, ground - 1);
};
const cellsOf = (terr) => terr.water?.cells ?? [];
const sourcesOf = (cells) => cells.filter(c => c.source);
const disc = (ci, cj, rad, level, ground = 1) => {
  for (let di = -rad; di <= rad; di++) for (let dj = -rad; dj <= rad; dj++)
    if (hd(di, dj) <= rad) seedCell(ci + di, cj + dj, level, false, ground);
};


const setTidePool=(pts)=>db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,updated_at) VALUES (?,'tide',?,?) ON CONFLICT(owner_key,element) DO UPDATE SET points=excluded.points").run(ownerKey,pts,Date.now());
const setSprigs=(n)=>db.prepare("UPDATE territory_tiles SET sprigs=? WHERE owner_key=?").run(n,ownerKey);
const volume=(cells)=>cells.reduce((a,c)=>a+c.level,0);
const sheet=()=>{clearAll(); disc(0,0,8,2);}; // 217 flat open cells, level 2

// 1. Oversized flat sheet, no Tide: excess evaporates.
sheet(); setTidePool(0); setSprigs(0);
const before=217*2;
settleAgo(600);
let terr=(await call("getTerritory",{},token)).data; let cells=cellsOf(terr);
check("oversized flat sheet evaporates (volume falls hard)",
  volume(cells)<before*0.75,`vol ${before} -> ${volume(cells).toFixed(1)} cells=${cells.length}`);
check("sheet shrinks toward supported area, core remains",
  cells.length<217 && cells.length>=10,`cells=${cells.length}`);

// 2. Standing Tide pool supports a far larger basin.
sheet(); setTidePool(9); setSprigs(0);
for (let k = 0; k < 5; k++)
  db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,bank_tide) VALUES (?,?,?,?,10) ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET bank_tide=10")
    .run(ownerKey, T(0,0), k, 0);
settleAgo(600);
terr=(await call("getTerritory",{},token)).data; cells=cellsOf(terr);
check("Tide attunement energy supports the basin (no excess evaporation)",
  volume(cells)>before*0.9,`vol ${before} -> ${volume(cells).toFixed(1)} cells=${cells.length}`);

// 3. Root grass mitigation preserved: same oversized sheet
//    under a full stand loses far less.
sheet(); setTidePool(0); setSprigs(60);
settleAgo(600);
terr=(await call("getTerritory",{},token)).data; cells=cellsOf(terr);
check("Root grass mitigates basin evaporation",
  volume(cells)>before*0.75,`vol ${before} -> ${volume(cells).toFixed(1)} cells=${cells.length}`);
setSprigs(0);

// 4. Small supported body does not excess-evaporate.
clearAll();
for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){if(hd(i,j)>4)continue;setGround(i,j,hd(i,j)<=2?1:3);}
disc(0,0,2,2); setTidePool(0);
settleAgo(600);
terr=(await call("getTerritory",{},token)).data; cells=cellsOf(terr);
check("small body within support stands (large-body offset preserved)",
  volume(cells)>19*2*0.9,`vol=${volume(cells).toFixed(1)} cells=${cells.length}`);


// 5. Source spread decay: one source on flat land stands
//    smaller each block out and dissipates — limited reach.
clearAll(); seedCell(0,0,8,true); setTidePool(9);
for(let t=0;t<10;t++){settleAgo(10);terr=(await call("getTerritory",{},token)).data;}
cells=cellsOf(terr);
const maxDist=Math.max(0,...cells.map(c=>hd(c.i,c.j)));
const near=cells.filter(c=>hd(c.i,c.j)===2), far=cells.filter(c=>hd(c.i,c.j)>=5);
check("source spread is limited on flat land (dissipates)",
  maxDist<=9 && cells.length<220,`maxDist=${maxDist} cells=${cells.length}`);
check("each block from source stands smaller",
  near.length>0 && far.every(c=>c.level<Math.max(...near.map(x=>x.level))),
  `nearMax=${Math.max(0,...near.map(x=>x.level)).toFixed(2)} farMax=${Math.max(0,...far.map(x=>x.level)).toFixed(2)}`);

// 6. Within walls, many blocks combine and make spring:
//    contained deep water escapes decay.
clearAll();
for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){if(hd(i,j)>8)continue;setGround(i,j,hd(i,j)<=2?1:3);}
disc(0,0,1,8,1);
settleAgo(120);
terr=(await call("getTerritory",{},token)).data; cells=cellsOf(terr);
check("many full blocks within walls make a spring",
  sourcesOf(cells).length>=1,JSON.stringify(sourcesOf(cells)));
check("contained water stands deep past decay reach",
  cells.some(c=>c.level>=8),`maxLevel=${Math.max(0,...cells.map(c=>c.level))}`);


// 7. Three neighbouring sources make a source on
//    supported ground; two do not; a cliff face does not.
clearAll(); setTidePool(9);
seedCell(1,0,8,true); seedCell(0,1,8,true); seedCell(-1,1,8,true); seedCell(0,0,6,false);
settleAgo(60);
terr=(await call("getTerritory",{},token)).data; cells=cellsOf(terr);
check("three neighbouring sources make the wet centre a source",
  cells.some(c=>c.i===0&&c.j===0&&c.source),JSON.stringify(sourcesOf(cells)));
clearAll();
seedCell(1,0,8,true); seedCell(0,1,8,true);
settleAgo(60);
terr=(await call("getTerritory",{},token)).data; cells=cellsOf(terr);
check("two neighbouring sources make no source",
  !cells.some(c=>c.i===0&&c.j===0&&c.source),JSON.stringify(sourcesOf(cells)));
clearAll(); setGround(0,0,3);
seedCell(1,0,8,true); seedCell(0,1,8,true); seedCell(-1,1,8,true);
settleAgo(60);
terr=(await call("getTerritory",{},token)).data; cells=cellsOf(terr);
check("unsupported ground (cliff face) makes no source",
  !cells.some(c=>c.i===0&&c.j===0&&c.source),JSON.stringify(sourcesOf(cells)));


// 8. Visible propagation: frontier advances one ring per
//    settle tick, not the whole spread at once.
clearAll(); seedCell(0,0,8,true); setTidePool(9);
settleAgo(10);
terr=(await call("getTerritory",{},token)).data; cells=cellsOf(terr);
const ring1=Math.max(0,...cells.map(c=>hd(c.i,c.j)));
settleAgo(10);
terr=(await call("getTerritory",{},token)).data; cells=cellsOf(terr);
const ring2=Math.max(0,...cells.map(c=>hd(c.i,c.j)));
check("flow frontier advances tick by tick, visible spread",
  ring1<=2 && ring2>ring1 && ring2<=ring1+2,`ring1=${ring1} ring2=${ring2} cells=${cells.length}`);

// 9. Source pins.
const actions=readFileSync("server/src/actions.ts","utf8");
check("supported-area cap named, Keeper measures flagged",
  actions.includes("WATER_SUPPORTED_BASE_CELLS = 19")&&actions.includes("BASIN-SIZE EVAPORATION"));
check("excess evaporates edge-first, grass mitigation in rate",
  actions.includes("excessCells")&&actions.includes("WATER_EXCESS_EVAP_LEVELS_PER_MIN"));
check("visible propagation tick named",
  actions.includes("WATER_FRONTIER_RINGS_PER_TICK = 1"));
check("three-source rule named",
  actions.includes("WATER_SOURCE_NEIGHBOURS = 3"));
check("source decay named, contained water exempt",
  actions.includes("WATER_SOURCE_DECAY_PER_BLOCK = 1")&&actions.includes("isContained(c.i, c.j)"));

if(process.env.SKIP_BROWSER){console.log(`\nBASIN EVAPORATION DRIVE (server only): ${pass} pass, ${fail} fail`);process.exit(fail?1:0);}
// Picture: oversized flat sheet after evaporation in 3D seat.
sheet(); setTidePool(0); setSprigs(0); settleAgo(600);
await call("getTerritory",{},token);
const puppeteer=require("puppeteer");
const browser=await puppeteer.launch({headless:true,
  executablePath:join(process.env.HOME,"workspace/tools-chrome/cft-156/chrome-linux64/chrome"),protocolTimeout:300000,
  args:["--no-sandbox","--disable-dev-shm-usage","--mute-audio","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
const page=await browser.newPage();
await page.setViewport({width:1024,height:680,deviceScaleFactor:0.75});
page.setDefaultTimeout(60000);
page.on("pageerror",e=>console.log("[pageerror]",String(e).slice(0,200)));
const unlock=await fetch(`${BASE}/api/workshop/unlock`,{method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({password:"basinevap-drive-pw"})}).then(r=>r.json());
const wtoken=unlock.token??unlock.data?.token;
await page.evaluateOnNewDocument((tok,wt)=>{localStorage.setItem("awoken-tender-token",tok);if(wt)localStorage.setItem("awoken-workshop-token",wt);},token,wtoken);
await page.goto(`${BASE}/3d`,{waitUntil:"domcontentloaded",timeout:120000}).catch(()=>{});
for(let i=0;i<120;i++){const ready=await page.evaluate(()=>!document.querySelector(".terrain-curtain:not(.lifting)")&&!!window.__v08?.stats?.()).catch(()=>false);if(ready)break;await sleep(1000);}
await sleep(3000);
for(let i=0;i<12;i++){await page.evaluate(()=>{const btns=[...document.querySelectorAll("button")].filter(b=>b.offsetParent!==null);const b=btns.find(x=>["Enter the world","Tend on"].includes((x.textContent??"").trim()));b?.click();}).catch(()=>{});await page.keyboard.press("Escape").catch(()=>{});await sleep(800);}
await page.evaluate(()=>window.__v08?.orbit?.(35,28,15)).catch(()=>{});
await sleep(2500);
await page.screenshot({path:join(PROOF,"water-basin-evaporation-3d.png"),timeout:45000}).catch(()=>{});
await page.screenshot({path:join(PROOF,"water-basin-evaporation-close.png"),clip:{x:220,y:120,width:560,height:420},timeout:45000}).catch(()=>{});
await browser.close().catch(()=>{});
console.log(`\nBASIN EVAPORATION DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail?1:0);
