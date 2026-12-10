// pictures-voxel-columns — actual /3d seat, scratch land.
// The Awokin figure is the existing drive stand-in, not Nigel's
// art; geometry, camera and tile card are the game's own.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/pictures-columns-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "column-picture-" + Date.now();
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/voxel-column-proof-2026-12-10");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
function figurePng(r, g, b) {
  const W = 150, H = 194;
  const px = new Uint8Array(W * H * 4);
  const plot = (x, y, a) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = Math.max(px[i + 3], a);
  };
  const disc = (cx, cy, rad, a) => { for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad) plot(cx + x, cy + y, a); };
  const capsule = (x0, y0, x1, y1, rad, a) => {
    const steps = 60;
    for (let s = 0; s <= steps; s++) disc(Math.round(x0 + (x1 - x0) * s / steps), Math.round(y0 + (y1 - y0) * s / steps), rad, a);
  };
  disc(75, 34, 17, 255);              // head
  capsule(75, 52, 75, 128, 21, 255);  // body
  capsule(56, 66, 34, 108, 8, 255);   // arm
  capsule(94, 66, 116, 108, 8, 255);  // arm
  capsule(64, 126, 58, 182, 9, 255);  // leg
  capsule(86, 126, 94, 182, 9, 255);  // leg
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    let crc = 0xffffffff;
    for (const byte of td) { crc ^= byte; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
    const crcB = Buffer.alloc(4); crcB.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, td, crcB]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Column Picture Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden','sword',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,500,?) ON CONFLICT(owner_key) DO UPDATE SET energy=500").run(ownerKey, now);
for (const el of ["root","stone","tide","sky","fire"]) db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,lifetime_gains) VALUES (?,?,500,500)").run(ownerKey, el);
const hd=(q,r)=>(Math.abs(q)+Math.abs(r)+Math.abs(q+r))/2;
const ids=new Map();
for(let q=-2;q<=2;q++)for(let r=-2;r<=2;r++){ if(hd(q,r)>2)continue;
  const clean=hd(q,r)<=1;
  const id=Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays) VALUES (?,?,?,'root',?,0,NULL,?,?)").run(ownerKey,q,r,clean?0:1,now,clean?1:0).lastInsertRowid);
  ids.set(`${q},${r}`,id);
}
const T=ids.get("0,0");
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(ids.get("1,0"),ownerKey); // Tender beside, not hiding the Awokin
blobs.put("colpic/awokin.png", figurePng(232,196,120), "image/png");
const parts=[];
for(const cat of ["body","arms","head"]){
  const key=`colpic/${cat}.png`; blobs.put(key, figurePng(232,196,120), "image/png");
  const pid=Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?, 'common',2,2,'root',?,'image/png',?)").run(`Picture ${cat}`,cat,key,now).lastInsertRowid);
  parts.push({source_id:`db:${pid}`,name:`Picture ${cat}`,category:cat,rarity:"common",power:2,toughness:2,element:"root"});
}
const aw=Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('Picture Awokin','Picture Awokin','colpic/awokin.png',?,'tender','Column Picture Tender',?,?)").run(JSON.stringify(parts),ownerKey,now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,0,0)").run(ownerKey,ownerKey,aw,T,now,now);

const browser=await puppeteer.launch({headless:true,protocolTimeout:900000,args:["--no-sandbox","--disable-dev-shm-usage","--mute-audio","--enable-unsafe-swiftshader","--use-angle=swiftshader"]});
const page=await browser.newPage();
await page.setViewport({width:960,height:680,deviceScaleFactor:1});
page.on("pageerror",e=>console.log("[pageerror]",String(e).slice(0,240)));
await page.evaluateOnNewDocument(tok=>localStorage.setItem("awoken-tender-token",tok),token);
async function openSeat(){
  await page.goto(`${BASE}/3d`,{waitUntil:"domcontentloaded",timeout:180000});
  const gate=await page.$(".voxel-seat-gatebox input");
  if(gate){ await page.type(".voxel-seat-gatebox input",process.env.WORKSHOP_PASSWORD); await page.click(".voxel-seat-gatebox button"); }
  for(let i=0;i<120;i++){
    const s=await page.evaluate(()=>window.__v08?.stats?.()??null).catch(()=>null);
    if(s?.columns>0 && s.queued===0 && s.triangles>10000) { console.log("stats",JSON.stringify(s)); break; }
    await sleep(1000);
  }
  await page.evaluate(()=>{window.__v08.orbit(35,36,19);});
  await sleep(3500);
}
async function shot(name,az=35,el=36,radius=19){
  await page.evaluate((a,e,r)=>window.__v08.orbit(a,e,r),az,el,radius);
  await sleep(3000);
  await page.screenshot({path:join(PROOF,name)});
  console.log("wrote",name);
}
const setCols=(rows)=>{ db.prepare("DELETE FROM territory_column_state WHERE owner_key=? AND tile_id=?").run(ownerKey,T);
  for(const [i,j,o,b] of rows) db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bank_root,bank_tide,bank_sky,bank_stone) VALUES (?,?,?,?,?,?,?,?,?)").run(ownerKey,T,i,j,o,b,b,b,b);
};
const restoreLand=(centerSealed=1)=>{
  for(const [k,id] of ids){ const [q,r]=k.split(",").map(Number); const clean=hd(q,r)<=1;
    db.prepare("UPDATE territory_tiles SET cursed=?,sealed_trays=? WHERE id=?").run(clean?0:1,id===T?centerSealed:(clean?1:0),id); }
  for(const t of ["homeland_wanderers","incursion_columns"]) { try{db.prepare(`DELETE FROM ${t} WHERE owner_key=?`).run(ownerKey);}catch{} }
};
restoreLand();
await openSeat();
await shot("columns-17-flat-newborn-final-20261210.png",35,42,34);
restoreLand(); setCols([[0,0,1,0],[-1,0,1,0],[-1,1,1,0]]);
await openSeat();
await shot("columns-17-three-raised-under-awokin-final-20261210.png",35,36,19);
restoreLand(); setCols([[0,0,0,10],[-1,0,0,10],[-1,1,0,10]]);
await openSeat();
await page.evaluate(()=>window.__v08.orbit(35,42,34)); await sleep(3000);
console.log("tap",await page.evaluate(()=>window.__v08.tapAt(0,0)), await page.evaluate(()=>window.__v08LastTap));
await sleep(1500);
console.log("card",await page.evaluate(()=>document.querySelector(".orb-info-popup")?.textContent??null));
await page.screenshot({path:join(PROOF,"columns-17-ready-choice-final-20261210.png")});
restoreLand(2); setCols([[0,0,1,0],[-1,0,2,0],[-1,1,1,0]]);
await openSeat();
await shot("columns-17-banked-tile-risen-final-20261210.png",35,42,34);
await shot("columns-17-taper-underside-final-20261210.png",35,-18,46);
await browser.close();
process.exit(0);
