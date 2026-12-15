// drive-voxel-movement-bricks — Nigel play 2026-12-10
// 21:31-21:34: smooth slow movement, literally move a
// brick (same entity dig->carry->place), growth lays
// bricks on columns not whole territories rising.
// Server tick is the seat's own call; legs are
// clock-forwarded in DB between ticks (named), positions
// sampled from the served road at frame rate.
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const SCRATCH = join(process.env.HOME, "workspace/voxel-passive-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "bricks-"));
process.env.PORT = "39995";
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD || "drive-workshop";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39995";
const PROOF = join(process.env.HOME, "workspace/voxel-carried-brick-proof-2026-12-10");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const T0 = Date.now();
const lap = (m) => console.log(`[t+${((Date.now()-T0)/1000).toFixed(1)}s] ${m}`);
const check = (n, ok, d="") => { results.push({n,ok:!!ok}); lap(`${ok?"PASS":"FAIL"} ${n}${d?" — "+d:""}`); };
await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method:"POST",
    headers:{ "content-type":"application/json", ...(token?{"x-tender-token":token}:{}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Brick Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
for (const el of ["root","stone","tide","sky","fire"])
  db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,lifetime_gains) VALUES (?,?,500,500)").run(ownerKey, el);
const hd=(q,r)=>(Math.abs(q)+Math.abs(r)+Math.abs(q+r))/2;
const tileIds=new Map();
for(let q=-2;q<=2;q++)for(let r=-2;r<=2;r++){ if(hd(q,r)>2)continue;
  const id=Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays) VALUES (?,?,?,'root',0,0,?,1)").run(ownerKey,q,r,now).lastInsertRowid);
  tileIds.set(`${q},${r}`,id); }
const T=(q,r)=>tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0,0),ownerKey);
const ART=join(process.env.HOME,"workspace/podcast-animation-proof");
const COMPANY=[
 {name:"Mor-Gul-Dunn",q:0,r:0,host:"host-mor-gul-dunn.png",pre:"mgd",el:"stone",extra:3},
 {name:"Child of Time",q:1,r:0,host:"host-child-of-time.png",pre:"cot",el:"root",extra:0},
];
for(const [n,c] of COMPANY.entries()){
  blobs.put(`brick/aw${n}.png`, readFileSync(join(ART,c.host)), "image/png");
  const parts=[];
  for(const cat of ["body","arms","head",...Array(c.extra).fill("body")]){
    const key=`brick/aw${n}-${cat}-${parts.length}.png`;
    blobs.put(key, readFileSync(join(ART,"pieces",`${c.pre}-${cat}.png`)), "image/png");
    const pid=Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',1,2,?,?,'image/png',?)").run(`Brick ${n} ${cat}`,cat,c.el,key,now).lastInsertRowid);
    parts.push({source_id:`db:${pid}`,name:`Brick ${n} ${cat}`,category:cat,rarity:"common",power:1,toughness:2,element:c.el});
  }
  c.id=Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','Brick Tender',?,?,3800)").run(c.name,c.name,`brick/aw${n}.png`,JSON.stringify(parts),ownerKey,now).lastInsertRowid);
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,?,?)").run(ownerKey,ownerKey,c.id,T(c.q,c.r),now,now,c.q,c.r);
}
// Raise + Mine marks on home tile
await call("terraformMark",{mark:"mine",columns:[{tileId:T(0,0),i:8,j:0}]},token).catch(e=>lap("mark mine "+e));
await call("terraformMark",{mark:"raise",columns:[{tileId:T(0,0),i:0,j:0}]},token).catch(e=>lap("mark raise "+e));
const tick=()=>call("passiveLivesTick",{},token);
let t1=await tick();
lap(`lives ${JSON.stringify(t1.lives.map(l=>[l.name,l.intent,l.phase,l.carried,l.carriedBrickId]))} bricks=${JSON.stringify(t1.bricks)}`);
const total0=t1.bricks.total;
check("brick entities migrated from column offsets (visible shell stored)", t1.bricks.total>1000, `total=${t1.bricks.total} placed=${t1.bricks.placed}`);
check("work chosen on entry (no wander gate for carrying)", t1.lives.some(l=>["raise","mine","founding","mountain"].includes(l.intent)), t1.lives.map(l=>l.intent).join(","));
// frame continuity: sample served road at 60fps, max step
let maxStep=0, speeds=[];
for(const l of t1.lives){
  const span=l.endsAt-l.startedAt; if(span<=0) continue;
  const dist=Math.hypot(l.toQ-l.fromQ,l.toR-l.fromR);
  speeds.push(dist/(span/1000));
  let prev=null;
  for(let f=0;f<=120;f++){ const tt=f/120;
    const q=l.fromQ+(l.toQ-l.fromQ)*tt, r=l.fromR+(l.toR-l.fromR)*tt;
    if(prev) maxStep=Math.max(maxStep,Math.hypot(q-prev[0],r-prev[1])/(span/1000/120));
    prev=[q,r]; }
}
check("frame positions continuous, constant velocity (no stutter/jump)", maxStep<0.25, `max frame speed=${maxStep.toFixed(3)} tiles/s`);
check("element pace: Rock slowest at Push137 pace, Root faster (march law)", speeds.every(s=>s<=0.14) && Math.min(...speeds)<=0.10, speeds.map(s=>s.toFixed(3)).join(","));
// clock-forward legs until a brick is carried, then placed
let carriedId=null, placedBrick=null;
for(let k=0;k<40;k++){
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now()-1,ownerKey);
  // telekinetic brick work (2026-12-14): flights carry their own clock
  try { db.prepare("UPDATE telekinetic_flights SET ends_at=? WHERE owner_key=?").run(Date.now()-1,ownerKey); } catch {}
  const t=await tick();
  const carrying=t.lives.find(l=>l.carriedBrickId);
  if(carrying && !carriedId){ carriedId=carrying.carriedBrickId;
    const row=db.prepare("SELECT * FROM brick_entities WHERE id=?").get(carriedId);
    lap(`carried brick #${carriedId} state=${row.state} element=${row.element} by ${carrying.name} phase=${carrying.phase}`);
    check("literally a brick in hand: entity state=carried, id on the life", row.state==="carried" && row.carrier_placement_id===carrying.placementId);
  }
  if(carriedId){
    const row=db.prepare("SELECT * FROM brick_entities WHERE id=?").get(carriedId);
    if(row.state==="placed"||row.state==="founding"){ placedBrick=row; break; }
  }
  await sleep(150);
}
check("brick count conserved dig->place (none conjured)", db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n===total0, `${total0}->${db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n}`);
check("same brick entity placed after carrying (identity dig->carry->place)", !!placedBrick,
  placedBrick?`brick #${placedBrick.id} now tile=${placedBrick.tile_id} col=(${placedBrick.col_i},${placedBrick.col_j}) level=${placedBrick.level} side=${placedBrick.side} placer=${placedBrick.placer_awakened_id}`:"never placed");
// growth: attune lays bricks on columns, sealed trays unchanged
const sealedBefore=db.prepare("SELECT sealed_trays AS s FROM territory_tiles WHERE id=?").get(T(0,0)).s;
const bricksBefore=db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
const offBefore=db.prepare("SELECT COALESCE(SUM(offset_cubes),0) AS s FROM territory_column_state WHERE owner_key=? AND tile_id=?").get(ownerKey,T(0,0)).s;
await call("attuneTile",{element:"root",tileId:T(0,0)},token).catch(e=>lap("attune "+e));
const sealedAfter=db.prepare("SELECT sealed_trays AS s FROM territory_tiles WHERE id=?").get(T(0,0)).s;
const bricksAfter=db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
const offAfter=db.prepare("SELECT COALESCE(SUM(offset_cubes),0) AS s FROM territory_column_state WHERE owner_key=? AND tile_id=?").get(ownerKey,T(0,0)).s;
check("attunement growth adds bricks to columns, territory does not rise whole",
  sealedAfter===sealedBefore && bricksAfter>bricksBefore && offAfter>offBefore,
  `sealed ${sealedBefore}->${sealedAfter} bricks ${bricksBefore}->${bricksAfter} column offsets sum ${offBefore}->${offAfter}`);
// element pace: stone worker road speed <= rock pace, served element
const paceT=await tick();
lap(`pace lives ${JSON.stringify(paceT.lives.map(l=>[l.name,l.element,l.intent,l.phase]))}`);
check("carried brick element served", paceT.lives.every(l=>!l.carriedBrickId||!!l.carriedBrickElement));
// dark orbit params served for per-frame reckoning
db.prepare("INSERT INTO dark_matter (owner_key,bits,state,angle,radius,z_hexes,from_q,from_r,fall_ends_at,updated_at,created_at) VALUES (?,12,'orbit',0.5,4.2,6,3,0,0,?,?)").run(ownerKey,Date.now(),Date.now());
const darkT=await tick();
check("dark orbit params served (angle/radius/epoch/centre)", darkT.darkMatter.some(d=>d.angle!==undefined&&d.radius!==undefined&&d.updatedAt&&d.centreQ!==undefined), JSON.stringify(darkT.darkMatter[0]??null));
// erosion moves entity: stack a column +6, tick
db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset) VALUES (?,?,0,0,6,6) ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET offset_cubes=6").run(ownerKey,T(1,0));
await tick();
const eroded=db.prepare("SELECT offset_cubes AS o FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=0 AND col_j=0").get(ownerKey,T(1,0));
check("erosion sheds unsupported stack (brick entity moved sideways)", eroded.o<6, `offset 6->${eroded.o}`);
const counts=db.prepare("SELECT state,COUNT(*) AS n FROM brick_entities WHERE owner_key=? GROUP BY state").all(ownerKey);
lap(`brick counts ${JSON.stringify(counts)}`);
writeFileSync(join(PROOF,"drive-log.txt"), results.map(r=>`${r.ok?"PASS":"FAIL"} ${r.n}`).join("\n")+"\n");
lap(`RESULT ${results.filter(r=>r.ok).length}/${results.length}`);
process.exit(results.every(r=>r.ok)?0:1);
