// DRIVE — BENDING LASTING (Nigel, 2026-12-26): sprites
// following were the only evidence; now every element
// moves real eighths/water and it stands. No orbit bodies.
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
let pass=0,fail=0; const check=(n,ok,d="")=>{ok?(pass++,console.log("  PASS",n,d)):(fail++,console.log("  FAIL",n,d));};
const vox=readFileSync("client/src/VoxelLand3D.tsx","utf8");
const flat=readFileSync("client/src/Territory.tsx","utf8");
check("no orbiting bodies follow Awokin in 3D", vox.includes("NO SPRITES FOLLOWING") && !vox.includes("bendOrbitAt"));
check("no orbiting dots on flat face", !flat.includes("data-elemental-bending") && !flat.includes("bendOrbitAt"));
// Tide idle ribbons struck (Nigel, 2026-12-26): no hoops,
// no square droplets, either face; orb/wave work stands.
check("tide idle ribbons struck in 3D seat", !vox.includes("syncTideIdle") && !vox.includes("tideIdle") && vox.includes("syncTideBending"));
check("tide idle ribbons struck on flat/Table face", !flat.includes("data-tide-idle") && flat.includes("data-tide-bending"));
const rigs=readFileSync("client/src/cursedEnemyRigs.ts","utf8");
const pm=[...vox.matchAll(/PointsMaterial\(\{([^}]*)\}\)/gs),...rigs.matchAll(/PointsMaterial\(\{([^}]*)\}\)/gs)];
check("no untextured PointsMaterial (square points) anywhere", pm.length>=4 && pm.every(m=>m[1].includes("map:")), `systems=${pm.length} mapped=${pm.filter(m=>m[1].includes("map:")).length}`);
const PROOF=join(process.env.HOME,"workspace/bending-lasting-proof-2026-12-26"); mkdirSync(PROOF,{recursive:true});
const SCRATCH=join(process.env.HOME,"workspace/bending-lasting-scratch"); mkdirSync(SCRATCH,{recursive:true});
process.env.DATA_DIR=mkdtempSync(join(SCRATCH,"run-")); process.env.PORT="39993";
process.env.WORKSHOP_PASSWORD="bending-lasting-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..",import.meta.url).pathname);
const BASE="http://127.0.0.1:39993"; const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await import("../server/dist/index.js");
const actions=await import("../server/dist/actions.js");
await sleep(2500);
async function call(a,args,token){const res=await fetch(`${BASE}/api/${a}`,{method:"POST",headers:{"content-type":"application/json",...(token?{"x-tender-token":token}:{})},body:JSON.stringify(args??{})});const d=await res.json().catch(()=>({}));return{status:res.status,data:d?.data??d};}
const db=new Database(join(process.env.DATA_DIR,"app.db")); const now=Date.now();
const claim=(await call("claimTender",{password:"bending-lasting-pw",tenderName:"BendingLastingDrive"})).data;
const tenderId=db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey=`tender:${tenderId}`, token=claim.token;
await call("chooseClass",{classKey:"binder"},token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey,now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey,now);
const hd=(q,r)=>(Math.abs(q)+Math.abs(r)+Math.abs(q+r))/2; const tileIds=new Map();
for(let q=-3;q<=3;q++)for(let r=-3;r<=3;r++){if(hd(q,r)>3)continue;
 const id=Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'stone',0,0,NULL,?,0,1,10)").run(ownerKey,q,r,now).lastInsertRowid);
 tileIds.set(`${q},${r}`,id);}
const T=(q,r)=>tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0,0),ownerKey);
await call("getTerritory",{},token);
const census=()=>db.prepare("SELECT COALESCE(SUM(offset_cubes*8+surface_eighths),0) AS total, COUNT(*) AS n FROM territory_column_state WHERE owner_key=?").get(ownerKey);
const at=(i,j)=>db.prepare("SELECT offset_cubes*8+surface_eighths AS v FROM territory_column_state WHERE owner_key=? AND col_i=? AND col_j=?").get(ownerKey,i,j)?.v ?? 0;
// each element at a distinct centre, lasting + net zero
const centres={stone:[0,0],root:[17,0],sky:[-17,0],fire:[0,17]};
for(const [el,[ci,cj]] of Object.entries(centres)){
  const before=census().total, centreBefore=at(ci,cj);
  const res=actions.bendTerrainLasting(ownerKey,el,ci,cj,Date.now(),3,1);
  const after=census().total, centreAfter=at(ci,cj);
  check(`${el} bending moves lasting eighths, volume conserved`,
    !!res && res.movedEighths>=3 && after===before && centreAfter!==centreBefore,
    `moved=${res?.movedEighths} centre ${centreBefore}->${centreAfter} net=${after-before}`);
  // stands: re-read after a territory read
  await call("getTerritory",{},token);
  check(`${el} change stands after re-read`, at(ci,cj)===centreAfter);
}
// defend sky/fire also lasting
const t0=Date.now();
const sky=actions.bendElementDefend(ownerKey,{awakenedId:901,dominant:"sky",tileId:T(0,0),q:0,r:0},{heldUntil:0,dead:false},t0);
check("sky defend lifts terrain (not just bank)", sky?.laid>=4, JSON.stringify(sky));
const fire=actions.bendElementDefend(ownerKey,{awakenedId:902,dominant:"fire",tileId:T(0,0),q:1,r:0},{heldUntil:0,dead:false},t0);
check("fire defend cracks crater + imbued", fire?.laid>=4, JSON.stringify(fire));
const root=actions.bendElementDefend(ownerKey,{awakenedId:903,dominant:"root",tileId:T(0,0),q:0,r:0},{heldUntil:0,dead:false},t0);
check("root defend wave lasting", root?.laid>=3, JSON.stringify(root));
const stone=actions.bendElementDefend(ownerKey,{awakenedId:904,dominant:"stone",tileId:T(0,0),q:0,r:0},{heldUntil:0,dead:false},t0);
check("stone defend wall lasting", stone?.wall?.raised>=3, JSON.stringify(stone?.wall?.raised));
// tide permanent shift: seed pool, bend whim, return row contains shifted cells
try{
  db.exec("CREATE TABLE IF NOT EXISTS water_cells (owner_key TEXT NOT NULL, col_i INTEGER NOT NULL, col_j INTEGER NOT NULL, tile_id INTEGER NOT NULL, level REAL NOT NULL, source INTEGER NOT NULL DEFAULT 0, lake INTEGER NOT NULL DEFAULT 0, ground INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (owner_key, col_i, col_j))");
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)
    db.prepare("INSERT OR REPLACE INTO water_cells VALUES (?,?,?,?,4,0,0,0,?)").run(ownerKey,i,j,T(0,0),now);
  const ev=actions.bendTideWater(ownerKey,{awakenedId:905,q:0,r:0,elSum:{tide:3}},{q:1,r:0,tileId:T(1,0)},Date.now(),true);
  const ret=db.prepare("SELECT cells_json AS c FROM tide_bending_returns WHERE owner_key=? ORDER BY id DESC").get(ownerKey);
  const cells=ret?JSON.parse(ret.c):[];
  const shifted=cells.filter(c=>c.i>2||c.i<-2||c.j>2||c.j<-2);
  check("tide bending shifts water to new ground permanently", !!ev && shifted.length>0,
    `ev=${ev?.kind} shiftedCells=${shifted.length}`);
}catch(e){check("tide bending shifts water",false,String(e).slice(0,200));}
// picture seat, census bodies 0
const browser=await puppeteer.launch({headless:true,executablePath:join(process.env.HOME,"workspace/tools-chrome/cft-156/chrome-linux64/chrome"),protocolTimeout:45000,args:["--no-sandbox","--disable-dev-shm-usage","--mute-audio","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
const page=await browser.newPage(); await page.setViewport({width:800,height:520,deviceScaleFactor:0.5});
page.setDefaultTimeout(60000);
page.on("pageerror",e=>console.log("[pageerror]",String(e).slice(0,300)));
page.on("framenavigated",f=>{if(f===page.mainFrame())console.log("[nav]",f.url());});
page.on("error",e=>console.log("[crash]",String(e).slice(0,200)));
page.on("close",()=>console.log("[page close]"));
page.on("console",m=>{if(m.type()==="error")console.log("[console]",m.text().slice(0,300));});
const unlock=await fetch(`${BASE}/api/workshop/unlock`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({password:"bending-lasting-pw"})}).then(r=>r.json());
await page.evaluateOnNewDocument((tok,wt)=>{localStorage.setItem("awoken-tender-token",tok);if(wt)localStorage.setItem("awoken-workshop-token",wt);},token,unlock.token??unlock.data?.token);
await page.goto(`${BASE}/3d`,{waitUntil:"domcontentloaded",timeout:120000}).catch(()=>{});
for(let i=0;i<40;i++){const ready=await page.evaluate(()=>!document.querySelector(".terrain-curtain:not(.lifting)")&&!!window.__v08?.stats?.()).catch(()=>false);if(ready)break;await sleep(1000);}
for(let i=0;i<4;i++){await page.evaluate(()=>{const b=[...document.querySelectorAll("button")].find(x=>["Enter the world","Tend on"].includes((x.textContent??"").trim()));b?.click();}).catch(()=>{});await page.keyboard.press("Escape").catch(()=>{});await sleep(700);}
await page.evaluate(()=>window.__v08?.orbit?.(35,28,15)).catch(()=>{});
await sleep(3000);
let cen=null; for(let i=0;i<40&&!cen;i++){cen=await page.evaluate(()=>window.__v08Bending??null).catch(()=>null); if(!cen)await sleep(1500);}
check("seat census: zero following bodies", !!cen && cen.bodies===0, JSON.stringify(cen));
let idleCen=null; for(let i=0;i<20&&!idleCen;i++){idleCen=await page.evaluate(()=>({hook:window.__v08TideIdle??null,dom:document.querySelectorAll("[data-tide-idle]").length})).catch(()=>null); if(!idleCen)await sleep(1000);}
check("seat census: tide idle ribbons/rings/points = 0 by pool", !!idleCen && idleCen.hook===null && idleCen.dom===0, JSON.stringify(idleCen));
await page.screenshot({path:join(PROOF,"tide-pool-no-idle-ribbons.png")}).catch(()=>{});
actions.bendTideWater(ownerKey,{awakenedId:906,q:0,r:0,elSum:{tide:9}},{q:1,r:0,tileId:T(1,0)},Date.now());
await sleep(2500);
let bendCen=null; for(let i=0;i<30&&!bendCen;i++){bendCen=await page.evaluate(()=>window.__v08TideBending??null).catch(()=>null); if(!bendCen)await sleep(1000);}
check("tide orb/wave work still draws in seat", !!bendCen && ["orb","wave"].includes(bendCen.lastKind), JSON.stringify(bendCen));
await page.screenshot({path:join(PROOF,"bending-lasting-terrain.png")}).catch(()=>{});
await browser.close().catch(()=>{});
console.log(`\n${pass}/${pass+fail} bending-lasting checks`);
process.exit(fail?1:0);
