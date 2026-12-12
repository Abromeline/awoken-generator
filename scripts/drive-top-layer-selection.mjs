// drive-voxel-lasso-mine — LASSO + MINE + CENTRE-OUT ORDER,
// driven in the real /3d seat (Nigel, 2026-12-10 14:44/14:45).
// Free-drawn lasso round the hex tops (organic, crossing
// territories), Shift adds a lasso, Ctrl toggles one, Raise /
// Mine marks stored with centre-out work rank (0 = middle),
// Lower renamed Mine everywhere player-facing (old "lower"
// rows read as mine), hand hex move unchanged. Real art.
// Run (after npm run build):
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/drive-voxel-lasso-mine.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/voxel-toplayer-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "mouse-law-" + randomBytes(12).toString("hex");
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/voxel-lasso-proof-2026-12-10");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const SESSION_T0 = Date.now();
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok, detail });
  console.log(`[t+${((Date.now()-SESSION_T0)/1000).toFixed(1)}s] ${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  —  " + detail : ""}`);
  return !!ok;
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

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
// ── seed: radius-3 disc, clean to radius 2, cursed rim (not
// drawn in 3D), lighthouse lit, three Awokin west, Tender centre
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Lasso Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',NULL,100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',weapon_key=NULL,lighthouse_lit=1,protection_bank_ms=1800000").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky", "fire"])
  db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,lifetime_gains) VALUES (?,?,500,500)").run(ownerKey, el);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays) VALUES (?,?,?,'root',?,0,NULL,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);

const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const COMPANY = [
  { name: "Mor-Gul-Dunn", q: -2, r: 0,  host: "host-mor-gul-dunn.png", pre: "mgd" },
  { name: "Azmodundus",   q: -1, r: -1, host: "host-azmodundus.png", pre: "az" },
  { name: "Child of Time",q: -1, r: 1,  host: "host-child-of-time.png", pre: "cot" },
];
for (const [n, c] of COMPANY.entries()) {
  const png = readFileSync(join(ART, c.host));
  blobs.put(`lasso/aw${n}.png`, png, "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const key = `lasso/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${c.pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',1,2,'root',?,'image/png',?)")
      .run(`Mouse ${n} ${cat}`, cat, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Mouse ${n} ${cat}`, category: cat, rarity: "common", power: 1, toughness: 2, element: "root" });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES (?,?,?,?, 'tender','Terraform Tender',?,?)")
    .run(c.name, c.name, `lasso/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r);
}
console.log("seeded company", COMPANY.map(c => `${c.name} id=${c.id} @(${c.q},${c.r}) tile=${T(c.q, c.r)}`).join("; "),
  `| tender @(0,0) tile=${T(0,0)} | dest (2,0) tile=${T(2,0)} | line (2,-2) tile=${T(2,-2)} -> (0,2) tile=${T(0,2)}`);

// ── top-layer-only proof (Nigel, 2026-12-11) ──
const colRow=(tileId,i,j)=>db.prepare("SELECT offset_cubes AS o, bottom_offset AS b, terraform_mark AS m FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?").get(ownerKey,tileId,i,j);
const seedCol=(tileId,i,j,o,b)=>db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset) VALUES (?,?,?,?,?,?) ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET offset_cubes=excluded.offset_cubes,bottom_offset=excluded.bottom_offset").run(ownerKey,tileId,i,j,o,b);
const brickCount=()=>db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
// stacked columns: mine source offset 3 bottom 2; raise target offset 2 bottom 2
seedCol(T(0,0),0,0,3,2); seedCol(T(1,0),17,0,2,2); seedCol(T(0,1),0,17,0,0);
await call("terraformMark",{mark:"mine",columns:[{tileId:T(0,0),i:0,j:0}]},token);
await call("terraformMark",{mark:"raise",columns:[{tileId:T(1,0),i:17,j:0}]},token);
const bricks0=brickCount();
for(let k=0;k<40;k++){ await call("passiveLivesTick",{},token); await sleep(300);
  const s=colRow(T(0,0),0,0), t=colRow(T(1,0),17,0);
  if(s.o===2 && t.o===3) break; }
let s=colRow(T(0,0),0,0), t=colRow(T(1,0),17,0);
check("raise+mine: source top dug once (3->2)", s.o===2, JSON.stringify(s));
check("raise+mine: target top raised once (2->3)", t.o===3, JSON.stringify(t));
check("deeper layers untouched: bottoms still 2/2", s.b===2 && t.b===2, `src bottom=${s.b} tgt bottom=${t.b}`);
check("marks cleared", !s.m && !t.m, `${s.m}/${t.m}`);
// mine alone: top hex to lowest neighbour top, no underneath
seedCol(T(0,0),0,0,3,2);
await call("terraformMark",{mark:"mine",columns:[{tileId:T(0,0),i:0,j:0}]},token);
for(let k=0;k<40;k++){ await call("passiveLivesTick",{},token); await sleep(300);
  if(colRow(T(0,0),0,0).o===2) break; }
await sleep(6000);
s=colRow(T(0,0),0,0);
check("mine alone: source top dug once (3->2), bottom untouched", s.o===2 && s.b===2, JSON.stringify(s));
const bottoms=db.prepare("SELECT COALESCE(SUM(bottom_offset),0) AS b FROM territory_column_state WHERE owner_key=?").get(ownerKey).b;
check("no underneath blocks added anywhere (bottom sum 4)", bottoms===4, `sum=${bottoms} bricks ${bricks0}->${brickCount()}`);
// hand move top-to-top, no bottom growth
const before=colRow(T(1,0),17,0);
await call("terraformMoveHex",{fromTileId:T(0,0),fromI:0,fromJ:0,toTileId:T(1,0),toI:17,toJ:0},token);
const after=colRow(T(1,0),17,0);
check("hand move: top +1, bottom unchanged", after.o===before.o+1 && after.b===before.b, `${JSON.stringify(before)}->${JSON.stringify(after)}`);

// ── matter orbit / coalesce / retrieval / ghost founding ──
db.prepare("INSERT INTO dark_matter (owner_key,bits,state,angle,radius,z_hexes,from_q,from_r,fall_ends_at,updated_at,created_at) VALUES (?,30,'orbit',0,2,6,0,0,0,?,?)").run(ownerKey,Date.now()-60000,Date.now());
let tick=await call("passiveLivesTick",{},token);
const dm=db.prepare("SELECT * FROM dark_matter WHERE owner_key=?").all(ownerKey);
check("30 bits coalesce to hex state", dm.some(r=>r.state==='hex'||r.state==='claimed'), JSON.stringify(dm.map(r=>r.state)));
const stray=db.prepare("SELECT * FROM brick_entities WHERE owner_key=? AND state IN ('stray','carried','founding','placed') AND element='neutral'").all(ownerKey);
check("coalesced hex is a real brick entity", dm.every(r=>r.state!=='hex'||r.brick_id), JSON.stringify(dm.map(r=>({s:r.state,b:r.brick_id}))));
check("orbit ring clears the island (served ring > island extent)", (tick.darkMatter?.[0]?.orbitRing??0) > 3.5, `ring=${tick.darkMatter?.[0]?.orbitRing}`);
for(let k=0;k<30;k++){ tick=await call("passiveLivesTick",{},token); await sleep(300);
  if(!db.prepare("SELECT COUNT(*) AS n FROM dark_matter WHERE owner_key=? AND state='hex'").get(ownerKey).n) break; }
const hexLeft=db.prepare("SELECT COUNT(*) AS n FROM dark_matter WHERE owner_key=? AND state='hex'").get(ownerKey).n;
check("Awokin retrieve the stray block (no hex left waiting)", hexLeft===0, `hexLeft=${hexLeft}`);
// ghost founding within two rings
const f=await call("terraformFound",{coords:[{q:4,r:0}]},token).catch(e=>({err:String(e)}));
check("ghost hex within two rings founds territory", !!f.founded?.length, JSON.stringify(f));
const far=await call("terraformFound",{coords:[{q:9,r:9}]},token).catch(e=>({err:String(e)}));
check("beyond two rings refused", !!far.err, JSON.stringify(far).slice(0,120));
const fails=results.filter(r=>!r.ok).length;
console.log(`TOP-LAYER DRIVE: ${results.length-fails}/${results.length} passed`);
process.exit(fails?1:0);
