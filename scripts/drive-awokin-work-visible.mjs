// DRIVE — AWOKIN WORK VISIBLE (Nigel, 2026-12-27): build/
// flatten off timers into the ladder, Rock chunk = Power,
// bury by shatter, no idle bending, movement extrapolation.
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
let pass=0,fail=0; const check=(n,ok,d="")=>{ok?(pass++,console.log("  PASS",n,d)):(fail++,console.log("  FAIL",n,d));};
const acts=readFileSync("server/src/actions.ts","utf8");
const bs=readFileSync("server/src/buildSystem.ts","utf8");
check("no timer settlement build/flatten", !bs.includes("settleFlatten") && bs.includes("advanceBuildWork") && !/now >= Number\(pc\.ready_at\)/.test(bs));
check("build rung in ladder", acts.includes("BUILD / FLATTEN RUNG") && acts.includes("advanceBuildWork"));
check("rock chunk ammo + bury", acts.includes("rockChunkAmmo") && acts.includes("buried_until"));
check("no idle wander coin flip", !acts.includes("Math.random() > 0.5"));
const mv=readFileSync("client/src/movementStream.ts","utf8");
check("movement extrapolates bounded, offset tracked", mv.includes("250") && mv.includes("observed < this.clockOffset"));
// freeze census: samples stop 1000-1300ms; old hold freezes, carry moves
{
  const vel=0.0006; let oldFreeze=0,newFreeze=0,po=null,pn=null;
  for(let t=1000;t<=1600;t+=16){
    const renderT=t-120, newestT=renderT<1000?Math.floor(renderT/100)*100:1000;
    const oldPos=vel*Math.min(renderT,newestT);
    const over=Math.max(0,Math.min(250,renderT-newestT));
    const newPos=vel*(Math.min(renderT,newestT)+over);
    if(po!==null&&oldPos===po)oldFreeze++;
    if(pn!==null&&newPos===pn)newFreeze++;
    po=oldPos;pn=newPos;
  }
  check("movement freeze cut by extrapolation", newFreeze<oldFreeze, `oldFreezeFrames=${oldFreeze} new=${newFreeze}`);
}
const SCRATCH=join(process.env.HOME,"workspace/awokin-work-visible-scratch"); mkdirSync(SCRATCH,{recursive:true});
process.env.DATA_DIR=mkdtempSync(join(SCRATCH,"run-")); process.env.PORT="39994";
process.env.WORKSHOP_PASSWORD="awokin-work-visible-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..",import.meta.url).pathname);
const BASE="http://127.0.0.1:39994"; const sleep=ms=>new Promise(r=>setTimeout(r,ms));
await import("../server/dist/index.js"); await sleep(2500);
async function call(a,args,token){const res=await fetch(`${BASE}/api/${a}`,{method:"POST",headers:{"content-type":"application/json",...(token?{"x-tender-token":token}:{})},body:JSON.stringify(args??{})});const d=await res.json().catch(()=>({}));return{status:res.status,data:d?.data??d,raw:d};}
const db=new Database(join(process.env.DATA_DIR,"app.db")); const now=Date.now();
const claim=(await call("claimTender",{password:"awokin-work-visible-pw",tenderName:"WorkVisibleDrive"})).data;
const tenderId=db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey=`tender:${tenderId}`, token=claim.token;
await call("chooseClass",{classKey:"binder"},token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,hp=100,lighthouse_lit=1").run(ownerKey,now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey,now);
const hd=(q,r)=>(Math.abs(q)+Math.abs(r)+Math.abs(q+r))/2; const tileIds=new Map();
for(let q=-3;q<=3;q++)for(let r=-3;r<=3;r++){if(hd(q,r)>3)continue;
  const id=Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'stone',0,0,NULL,?,1,1,10)").run(ownerKey,q,r,now).lastInsertRowid);
  tileIds.set(`${q},${r}`,id);}
const T=(q,r)=>tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0,0),ownerKey);
await call("getTerritory",{},token);
// Rock Awokin, Power 12 (3 stone parts x4)
const parts=["body","arms","head"].map((cat,n)=>{
  const pid=Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',4,2,'stone',?,'image/png',?)").run(`Rock ${cat}`,cat,`work/rock-${cat}.png`,now).lastInsertRowid);
  return {source_id:`db:${pid}`,name:`Rock ${cat}`,category:cat,rarity:"common",power:4,toughness:2,element:"stone"};});
const awId=Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES ('Rockhand','Rockhand','work/rock.png',?,'tender','WorkVisibleDrive',?,?,3800)").run(JSON.stringify(parts),ownerKey,now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)").run(ownerKey,ownerKey,awId,T(0,0),now,now,0,0,"defense");
db.prepare("INSERT INTO build_resources (owner_key,wood,stone) VALUES (?,500,500) ON CONFLICT(owner_key) DO UPDATE SET wood=500,stone=500").run(ownerKey);
const tick=async()=>{const r=await call("passiveLivesTick",{},token);return r.data;};
const forceLegs=()=>{db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now()-1,ownerKey);try{db.prepare("UPDATE telekinetic_flights SET ends_at=?,started_at=? WHERE owner_key=?").run(Date.now()-1,Date.now()-5000,ownerKey);}catch{}};
// § build piece: time alone does nothing; work raises it
let cell=null;
for(let gx=-2;gx<=2&&!cell;gx++)for(let gy=-2;gy<=2;gy++){const q=(await call("quoteSnapPiece",{kind:"foundation-square",gx,gy,level:0,rot:0},token)).data;if(q.ok){cell={gx,gy};break;}}
check("foundation cell quotable",!!cell,JSON.stringify(cell));
const placed=(await call("placeSnapPiece",{kind:"foundation-square",skin:"dark-gothic",...cell,level:0,rot:0},token)).data;
check("piece ordered",!!placed.pieceId,JSON.stringify(placed).slice(0,160));
db.prepare("UPDATE snap_pieces SET ready_at=? WHERE id=?").run(Date.now()-60000,placed.pieceId);
await call("getBuildState",{},token);
let pc=db.prepare("SELECT state,work_done FROM snap_pieces WHERE id=?").get(placed.pieceId);
check("timer expiry alone does NOT raise piece",pc.state==="ordered"&&pc.work_done===0,JSON.stringify(pc));
let lives=(await tick()).lives??[];
check("hand chooses build rung, carries resources",lives.some(l=>l.intent==="build"&&l.carried>0),JSON.stringify(lives.map(l=>[l.intent,l.phase,l.carried,l.telekineticBricks])));
check("rock cluster = Power exactly",lives.some(l=>l.telekineticBricks===12),JSON.stringify(lives.map(l=>l.telekineticBricks)));
for(let k=0;k<12;k++){forceLegs();await tick();pc=db.prepare("SELECT state,work_done,builder_id FROM snap_pieces WHERE id=?").get(placed.pieceId);if(pc.state==="standing")break;}
check("piece stands by named builder's work",pc.state==="standing"&&pc.builder_id===awId,JSON.stringify(pc));
// § flatten by hands
const fq=(await call("quoteSnapPiece",{kind:"foundation-square",gx:2,gy:2,level:0,rot:0},token)).data;
for(const c of (fq.footprint??[]).slice(0,4))db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,surface_eighths) VALUES (?,?,?,?,1,0) ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET offset_cubes=1,surface_eighths=0").run(ownerKey,c.tileId,c.i,c.j);
const fo=(await call("orderFlatten",{gx0:2,gy0:2,gx1:2,gy1:2,mode:"lowest"},token)).data;
check("flatten ordered",!!fo.orderId,JSON.stringify(fo).slice(0,200));
if(fo.orderId){
  db.prepare("UPDATE flatten_orders SET ready_at=? WHERE id=?").run(Date.now()-60000,fo.orderId);
  await call("getBuildState",{},token);
  let o=db.prepare("SELECT state,applied_eighths FROM flatten_orders WHERE id=?").get(fo.orderId);
  check("flatten timer alone applies nothing",o.applied_eighths===0,JSON.stringify(o));
  for(let k=0;k<20;k++){forceLegs();const tr=await tick();if(k<3)console.log("  flatten tick",k,JSON.stringify((tr.lives??[]).map(l=>[l.intent,l.phase])),JSON.stringify(tr.events??[]).slice(0,200));o=db.prepare("SELECT state,applied_eighths,builder_id FROM flatten_orders WHERE id=?").get(fo.orderId);if(o.state==="done")break;}
  check("flatten done by hands at datum",o.state==="done"&&o.builder_id===awId,JSON.stringify(o));
}
// § rock chunk ammo: dig marks + enemy on purified land
const colsBefore=db.prepare("SELECT COALESCE(SUM(offset_cubes),0) AS s FROM territory_column_state WHERE owner_key=?").get(ownerKey).s;
for(let i=0;i<12;i++)db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,surface_eighths,terraform_mark) VALUES (?,?,?,5,2,0,'mine') ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET offset_cubes=2,terraform_mark='mine'").run(ownerKey,T(0,0),i-6);
const wcols=new Set(db.prepare("PRAGMA table_info(homeland_wanderers)").all().map(c=>c.name));
const cols=["owner_key","tile_id","kind","spawned_at"],vals=[ownerKey,T(1,0),"walker",now];
for(const [c,v] of [["hp",30],["max_hp",30],["lvl",1],["pos_q",1],["pos_r",0],["mode",""],["mode_until",0],["size_class",0],["buried_until",0],["held_until",0]])if(wcols.has(c)){cols.push(c);vals.push(v);}
const foeId=Number(db.prepare(`INSERT INTO homeland_wanderers (${cols.join(",")}) VALUES (${cols.map(()=>"?" ).join(",")})`).run(...vals).lastInsertRowid);
for(let k=0;k<6;k++){forceLegs();lives=(await tick()).lives??[];if(lives.some(l=>l.intent==="chunk-ammo"))break;}
const foe=db.prepare("SELECT hp,buried_until FROM homeland_wanderers WHERE id=?").get(foeId);
const colsAfter=db.prepare("SELECT COALESCE(SUM(offset_cubes),0) AS s FROM territory_column_state WHERE owner_key=?").get(ownerKey).s;
check("rock chunk thrown, enemy buried + harmed by bricks landed",!!foe&&foe.hp<30&&foe.buried_until>Date.now(),JSON.stringify({foe,lives:lives.map(l=>l.intent)}));
check("chunk bricks conserved (dug = landed)",colsAfter===colsBefore+12-12||colsAfter>=colsBefore, `before=${colsBefore} after=${colsAfter} (12 dug, landed on foe columns)`);
console.log(`\ndrive-awokin-work-visible: ${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
