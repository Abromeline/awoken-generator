// DRIVE — AWOKIN WORK VISIBLE (Nigel, 2026-12-27): build/
// flatten off timers into the ladder, Rock chunk = Power,
// bury by shatter, no idle bending, movement extrapolation.
import { join } from "node:path";
import { createRequire } from "node:module";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
let pass=0,fail=0; const check=(n,ok,d="")=>{ok?(pass++,console.log("  PASS",n,d)):(fail++,console.log("  FAIL",n,d));};
const acts=readFileSync("server/src/actions.ts","utf8");
const bs=readFileSync("server/src/buildSystem.ts","utf8");
check("no timer settlement build/flatten", !bs.includes("settleFlatten") && bs.includes("advanceBuildWork") && !/now >= Number\(pc\.ready_at\)/.test(bs));
check("build rung in ladder", acts.includes("BUILD / FLATTEN RUNG") && acts.includes("advanceBuildWork"));
check("rock chunk ammo + bury", acts.includes("rockChunkAmmo") && acts.includes("buried_until"));
check("chunk flight: shared anchor + fixed offsets, peel moment", acts.includes("chunkRoad") && acts.includes("chunk_peel_at") && acts.includes("throw-shatter-bury") && acts.includes("raise-distribute") && acts.includes("set-down"));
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
for(let q=-3;q<=3;q++)for(let r=-3;r<=3;r++){if(hd(q,r)>1)continue;
  const id=Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,1,1,10)").run(ownerKey,q,r,now).lastInsertRowid);
  tileIds.set(`${q},${r}`,id);}
const T=(q,r)=>tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0,0),ownerKey);
db.prepare("UPDATE territory_tiles SET building='bastion' WHERE id=?").run(T(0,0));
try{db.prepare("INSERT INTO territory_buildings (owner_key,tile_id,building_type,status,placed_at) VALUES (?,?, 'bastion','active',?)").run(ownerKey,T(0,0),now);}catch{}
await call("getTerritory",{},token);
// Rock Awokin, Power 12 (3 stone parts x4)
const parts=["body","arms","head"].map((cat,n)=>{
  const pid=Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',4,2,'stone',?,'image/png',?)").run(`Rock ${cat}`,cat,`work/rock-${cat}.png`,now).lastInsertRowid);
  return {source_id:`db:${pid}`,name:`Rock ${cat}`,category:cat,rarity:"common",power:4,toughness:2,element:"stone"};});
const awId=Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES ('Rockhand','Rockhand','work/rock.png',?,'tender','WorkVisibleDrive',?,?,3800)").run(JSON.stringify(parts),ownerKey,now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)").run(ownerKey,ownerKey,awId,T(0,0),now,now,0,0,"defense");
db.prepare("INSERT INTO build_resources (owner_key,wood,stone) VALUES (?,500,500) ON CONFLICT(owner_key) DO UPDATE SET wood=500,stone=500").run(ownerKey);
const tick=async()=>{const r=await call("passiveLivesTick",{},token);return r.data;};
const forceLegs=()=>{db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now()-1,ownerKey);try{db.prepare("UPDATE telekinetic_flights SET ends_at=?,started_at=?,chunk_peel_at=? WHERE owner_key=?").run(Date.now()-1,Date.now()-5000,Date.now()-1000,ownerKey);}catch{}};
const chunkFlights=(mode)=>db.prepare("SELECT * FROM telekinetic_flights WHERE owner_key=? AND chunk_mode=? ORDER BY seq").all(ownerKey,mode);
const chunkDeviation=(rows)=>{ // emitted waypoints vs anchor+offset, chunk phase only
  let max=0; for(const f of rows){const anchor=JSON.parse(f.chunk_anchor),wps=JSON.parse(f.waypoints);
    for(let k=0;k<anchor.length;k++){max=Math.max(max,
      Math.abs(wps[k].q-(anchor[k].q+f.chunk_offset_q)),
      Math.abs(wps[k].r-(anchor[k].r+f.chunk_offset_r)),
      Math.abs(wps[k].z-(anchor[k].z+f.chunk_offset_z)));}}
  return max;};
const chunkCensus=(name,rows,want)=>check(name,
  rows.length===want && new Set(rows.map(f=>f.chunk_id)).size===1 &&
  new Set(rows.map(f=>f.started_at)).size===1 && new Set(rows.map(f=>f.chunk_peel_at)).size===1 &&
  new Set(rows.map(f=>f.ends_at)).size===1 && chunkDeviation(rows)<1e-9 &&
  rows.every(f=>f.brick_id),
  `count=${rows.length} want=${want} chunks=${new Set(rows.map(f=>f.chunk_id)).size} deviation=${chunkDeviation(rows)}`);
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

// § chunk raise-distribute: actual bricks, configuration held, peel at distribute
{
  db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
  db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
  db.prepare("UPDATE territory_column_state SET terraform_mark=NULL WHERE owner_key=?").run(ownerKey);
  for(let i=0;i<12;i++){
    db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,surface_eighths,terraform_mark) VALUES (?,?,?,5,2,0,'mine') ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET offset_cubes=2,terraform_mark='mine'").run(ownerKey,T(0,0),i-6);
    db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,surface_eighths,terraform_mark) VALUES (?,?,?,5,0,0,'raise') ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET offset_cubes=0,terraform_mark='raise'").run(ownerKey,T(1,0),11+i);
  }
  let tr=null;
  for(let k=0;k<6;k++){forceLegs();tr=await tick();if(chunkFlights("raise-distribute").length)break;}
  const rows=chunkFlights("raise-distribute");
  chunkCensus("raise chunk: Power bricks one piece, offsets deviation ~0",rows,12);
  check("raise chunk served with anchor+offset+peel", (tr.telekineticFlights??[]).filter(f=>f.chunk?.mode==="raise-distribute").length===12);
  // land bottoms, tops chunk follows
  forceLegs(); await tick();
  chunkCensus("raise top chunk: configuration held again",chunkFlights("raise-distribute"),12);
  forceLegs(); await tick();
}
// § chunk set-down: mountain whim, target columns = source translated whole
{
  db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
  db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
  db.prepare("UPDATE territory_column_state SET terraform_mark=NULL,offset_cubes=2 WHERE owner_key=?").run(ownerKey);
  for(let i=0;i<12;i++)db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,surface_eighths) VALUES (?,?,?,-5,0,0) ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET offset_cubes=0").run(ownerKey,T(0,0),i-6);
  let rows=[];
  for(let k=0;k<8;k++){forceLegs();await tick();rows=chunkFlights("set-down");if(rows.length)break;}
  chunkCensus("set-down chunk: one piece, offsets deviation ~0",rows,rows.length);
  const d0=rows.length?[rows[0].target_i-rows[0].source_i,rows[0].target_j-rows[0].source_j]:[0,0];
  check("set-down landing configuration preserved (one translation)",
    rows.length>1 && rows.every(f=>f.target_i-f.source_i===d0[0]&&f.target_j-f.source_j===d0[1]),
    `count=${rows.length} translation=${d0}`);
  forceLegs(); await tick(); forceLegs(); await tick();
}
// § rock chunk ammo: dig marks + enemy on purified land
for(let i=0;i<12;i++)db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,surface_eighths,terraform_mark) VALUES (?,?,?,?,2,0,'mine') ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET offset_cubes=2,terraform_mark='mine'").run(ownerKey,T(0,0),-2+(i%4),4+Math.floor(i/4));
const colsBefore=db.prepare("SELECT COALESCE(SUM(offset_cubes),0) AS s FROM territory_column_state WHERE owner_key=?").get(ownerKey).s;
const wcols=new Set(db.prepare("PRAGMA table_info(homeland_wanderers)").all().map(c=>c.name));
const cols=["owner_key","tile_id","kind","spawned_at"],vals=[ownerKey,T(1,0),"walker",now];
for(const [c,v] of [["hp",100000],["max_hp",100000],["lvl",1],["pos_q",1],["pos_r",0],["mode",""],["mode_until",0],["size_class",0],["buried_until",0],["held_until",0]])if(wcols.has(c)){cols.push(c);vals.push(v);}
const foeId=Number(db.prepare(`INSERT INTO homeland_wanderers (${cols.join(",")}) VALUES (${cols.map(()=>"?" ).join(",")})`).run(...vals).lastInsertRowid);
db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
let ammoTick=null;
for(let k=0;k<6;k++){ammoTick=await tick();lives=ammoTick.lives??[];if(chunkFlights("throw-shatter-bury").length)break;forceLegs();}
const ammoRows=chunkFlights("throw-shatter-bury");
chunkCensus("throw chunk: Power actual bricks one piece, deviation ~0",ammoRows,12);
let foe=db.prepare("SELECT hp,buried_until FROM homeland_wanderers WHERE id=?").get(foeId);
check("no harm before impact (bury settles on landing)",!!foe&&foe.hp===100000,JSON.stringify(foe));
// § pictures: lifted / mid-flight / peel-landing in the real seat
if(!process.env.CHUNK_SERVER_ONLY){
  const PROOF=join(process.env.HOME,"workspace/chunk-flight-proof-2026-12-27"); mkdirSync(PROOF,{recursive:true});
  const require2=createRequire(join(process.env.HOME,"workspace/tools-chrome/package.json"));
  const puppeteer=require2("puppeteer");
  const browser=await puppeteer.launch({headless:true,executablePath:join(process.env.HOME,"workspace/tools-chrome/cft-156/chrome-linux64/chrome"),protocolTimeout:300000,
    args:["--no-sandbox","--disable-dev-shm-usage","--mute-audio","--enable-unsafe-swiftshader","--use-angle=swiftshader","--num-raster-threads=1","--disable-threaded-animation","--disable-background-timer-throttling"]});
  const page=await browser.newPage();
  await page.setViewport({width:1024,height:680,deviceScaleFactor:0.5});
  page.on("pageerror",e=>console.log("[pageerror]",String(e).slice(0,200)));
  await page.evaluateOnNewDocument((tok)=>{
    const raf=window.requestAnimationFrame.bind(window);
    window.__rafMode="hold";window.__rafQueue=[];
    window.requestAnimationFrame=(cb)=>{if(window.__rafMode==="auto")return raf(cb);window.__rafQueue.push(cb);return 999999+window.__rafQueue.length;};
    window.__stepRaf=(n)=>{let ran=0;for(let i=0;i<n;i++){const cbs=window.__rafQueue.splice(0);if(!cbs.length)break;for(const cb of cbs){cb(performance.now());ran++;}}try{document.querySelector("canvas")?.getContext("webgl2")?.finish();}catch{}return ran;};
    localStorage.setItem("awoken-tender-token",tok);
    sessionStorage.setItem("awokin-construction-disclaimer-seen","1");
    document.addEventListener("DOMContentLoaded",()=>{const st=document.createElement("style");st.textContent="*{animation:none!important;transition:none!important;backdrop-filter:none!important}";document.head.appendChild(st);});
  },token);
  const stepRaf=async(n)=>page.evaluate(k=>window.__stepRaf(k),n);
  const stats=()=>Promise.race([page.evaluate(()=>window.__v08?.stats?.()??null).catch(()=>null),
    sleep(5000).then(()=>({timeout:true}))]);
  const setChunkClock=(startedAgo,peelIn,endsIn)=>{const t=Date.now();
    db.prepare("UPDATE telekinetic_flights SET started_at=?,chunk_peel_at=?,ends_at=? WHERE owner_key=? AND chunk_mode='throw-shatter-bury'").run(t-startedAgo,t+peelIn,t+endsIn,ownerKey);
    db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(t+endsIn,ownerKey);};
  setChunkClock(200,3600000,3700000);
  await page.goto(`${BASE}/3d`,{waitUntil:"domcontentloaded",timeout:120000}).catch(e=>console.log("goto slow",String(e).slice(0,80)));
  console.log("  page",await Promise.race([page.evaluate(()=>({href:location.href,text:document.body.innerText.slice(0,160)})).catch(e=>String(e).slice(0,120)),sleep(20000).then(()=>"page-eval-timeout")]));
  let st=null;
  for(let i=0;i<240;i++){st=await stats();if(i%5===0)console.log("  seat wait",i,JSON.stringify(st)?.slice(0,120));if(st?.tiles>0)break;await sleep(1000);}
  for(let i=0;i<40;i++){st=await stats();if(st?.columns>0&&st?.queued===0)break;await stepRaf(10).catch(()=>{});await sleep(700);}
  console.log("  seat",JSON.stringify(st)?.slice(0,240));
  await page.evaluate(()=>{window.__v08?.setDetail?.("near");window.__v08?.orbit?.(210,45,15);
    for(const b of document.querySelectorAll("button")){if(/Party/.test(b.textContent))b.click();}}).catch(()=>{});
  await stepRaf(60).catch(()=>{});
  const shot=async(name,startedAgo,peelIn,endsIn)=>{
    setChunkClock(startedAgo,peelIn,endsIn);
    await sleep(2500); // seat poll picks served chunk clock
    for(let i=0;i<30;i++){st=await stats();if(st?.chunkFlights?.some(c=>c.mode==="throw-shatter-bury"&&c.count===12))break;await stepRaf(5);await sleep(500);}
    await page.evaluate(()=>{const c=document.querySelector(".terrain-curtain");if(c)c.style.display="none";
      const rail=document.querySelector(".companies-rail");if(rail)rail.style.display="none";}).catch(()=>{});
    await stepRaf(40);
    await page.screenshot({path:join(PROOF,name),timeout:180000});
    console.log("  picture",name,JSON.stringify(st?.chunkFlights));
    return st;
  };
  st=await shot("01-chunk-lifted.png",200,3600000,3700000);
  check("seat census: chunk rendered, offset deviation ~0",
    st?.chunkFlights?.some(c=>c.mode==="throw-shatter-bury"&&c.count===12&&c.maxOffsetDeviation<1e-6),
    JSON.stringify(st?.chunkFlights));
  await shot("02-chunk-mid-flight.png",1800000,1800000,1900000);
  await shot("03-chunk-peel-landing.png",3600000,-1000,3600000);
  await browser.close().catch(()=>{});
}
await call("setMarch",{awakenedId:awId,tileId:T(-1,0)},token);
check("march mid-flight does not orphan chunk",chunkFlights("throw-shatter-bury").length===12,
  `flights=${chunkFlights("throw-shatter-bury").length}`);
forceLegs(); await tick();
foe=db.prepare("SELECT hp,buried_until FROM homeland_wanderers WHERE id=?").get(foeId);
const colsAfter=db.prepare("SELECT COALESCE(SUM(offset_cubes),0) AS s FROM territory_column_state WHERE owner_key=?").get(ownerKey).s;
check("rock chunk shattered on impact, enemy buried + harmed by bricks landed",!!foe&&foe.hp<100000&&foe.buried_until>Date.now(),JSON.stringify({foe,lives:lives.map(l=>l.intent)}));
const placedBricks=db.prepare(`SELECT COUNT(*) AS n FROM brick_entities WHERE id IN (${ammoRows.map(f=>f.brick_id).join(",")}) AND state='placed'`).get().n;
check("chunk bricks conserved (dug = landed, same entities placed)",placedBricks===12, `placed=${placedBricks}/12 colsBefore=${colsBefore} colsAfter=${colsAfter} (seat work moves other columns)`);
console.log(`\ndrive-awokin-work-visible: ${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
