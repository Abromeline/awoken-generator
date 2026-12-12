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
 {name:"Child of Time",q:0,r:0,host:"host-child-of-time.png",pre:"cot",el:"root",extra:6},
 {name:"Azmodundus",q:1,r:0,host:"host-azmodundus.png",pre:"az",el:"sky",extra:0},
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
await call("terraformMark",{mark:"mine",columns:[{tileId:T(0,0),i:8,j:0}]},token).catch(e=>lap("mark mine "+e));
await call("terraformMark",{mark:"raise",columns:[{tileId:T(0,0),i:0,j:0}]},token).catch(e=>lap("mark raise "+e));
const tick=()=>call("passiveLivesTick",{},token);
let t=await tick();
lap(`lives ${JSON.stringify(t.lives.map(l=>[l.name,l.element,l.intent,l.phase]))}`);
const sky=t.lives.find(l=>l.element==="sky"), root=t.lives.find(l=>l.element==="root");
check("Air takes the bottom work first (Root stronger but defers)", sky?.intent==="raise" && root?.intent!=="raise",
  `sky=${sky?.intent} root=${root?.intent}`);
const phases=[]; let through=0, samples=0;
for(let k=0;k<60;k++){
  for(const l of t.lives){
    if(l.intent!=="raise") continue;
    if(phases[phases.length-1]!==l.phase) phases.push(l.phase);
    for(let f=0;f<=20;f++){ const u=f/20;
      const q=l.fromQ+(l.toQ-l.fromQ)*u, r=l.fromR+(l.toR-l.fromR)*u, z=l.fromZ+(l.toZ-l.fromZ)*u;
      samples++;
      const inside=Math.hypot(q,r)<2.0;
      if(inside && z>-4 && z<0.5 && !["toUnder","riseOut"].includes(l.phase)){ through++; lap(`through ${l.phase} q=${q.toFixed(2)} r=${r.toFixed(2)} z=${z.toFixed(2)}`); }
    }
  }
  if(phases.includes("toTop")||phases.includes("riseUp")) break;
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now()-1,ownerKey);
  t=await tick(); await sleep(120);
}
lap(`carrier phases ${phases.join(" -> ")}`);
check("carrier flies out, down outside, under (diveOut<diveDown<toUnder)",
  phases.indexOf("diveOut")>=0 && phases.indexOf("diveOut")<phases.indexOf("diveDown") && phases.indexOf("diveDown")<phases.indexOf("toUnder"), phases.join(","));
check("no leg samples through island mass", through===0, `through=${through}/${samples}`);
check("rise returns around rim (riseOut<riseUp) or job completed",
  phases.indexOf("riseOut")>=0 && (phases.indexOf("riseUp")>phases.indexOf("riseOut")), phases.join(","));
lap(`RESULT ${results.filter(r=>r.ok).length}/${results.length}`);
process.exit(results.every(r=>r.ok)?0:1);
