// Fresh home-map entry: login token stands, open /, click Terrain Map
// (the entry click only), then WASD with NO map click, then click Tender.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import Database from "../../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/tender-movement-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "home-"));
process.env.PORT = "39996";
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD || "drive-home";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39996";
const PROOF = join(process.env.HOME, "workspace/tender-movement-proof-2026-12-15");
mkdirSync(PROOF, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail="") => { results.push({name, ok:!!ok, detail}); console.log(`${ok?"PASS":"FAIL"} ${name} ${detail}`); };
await import("../server/dist/index.js");
await sleep(1500);
async function call(action,args,token){const r=await fetch(`${BASE}/api/${action}`,{method:"POST",headers:{"content-type":"application/json",...(token?{"x-tender-token":token}:{})},body:JSON.stringify(args)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(`${action} ${r.status} ${JSON.stringify(d)}`);return d?.data??d;}
const db = new Database(join(process.env.DATA_DIR,"app.db"));
const now=Date.now();
const claim=await call("claimTender",{password:process.env.WORKSHOP_PASSWORD,tenderName:"Home Map Tender"});
const tenderId=db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey=`tender:${tenderId}`, token=claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',NULL,100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',lighthouse_lit=1,protection_bank_ms=1800000").run(ownerKey,now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey,now);
const hd=(q,r)=>(Math.abs(q)+Math.abs(r)+Math.abs(q+r))/2; const ids=new Map();
for(let q=-4;q<=4;q++)for(let r=-4;r<=4;r++){if(hd(q,r)>4)continue;const id=Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays) VALUES (?,?,?,'root',0,0,NULL,?,1)").run(ownerKey,q,r,now).lastInsertRowid);ids.set(`${q},${r}`,id);}
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(ids.get("0,0"),ownerKey);

const browser=await puppeteer.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage","--mute-audio"]});
const page=await browser.newPage();
await page.setViewport({width:1180,height:820,deviceScaleFactor:1});
page.on("pageerror",e=>console.log("[pageerror]",String(e).slice(0,200)));
await page.evaluateOnNewDocument(tok=>{localStorage.setItem("awoken-tender-token",tok);},token);
await page.goto(BASE+"/",{waitUntil:"domcontentloaded",timeout:60000});
await sleep(3000);
const entry=await page.evaluate(()=>({active:document.activeElement?.tagName+"."+document.activeElement?.className,buttons:[...document.querySelectorAll("button")].map(b=>b.textContent.trim()).slice(0,12),inputs:[...document.querySelectorAll("input")].map(i=>i.type+":"+(i.placeholder||""))}));
console.log("entry",JSON.stringify(entry));
// click Terrain Map button (entry only)
const btn=await page.evaluate(()=>{const b=[...document.querySelectorAll("button")].find(x=>/Terrain Map/.test(x.textContent));if(!b)return null;const r=b.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};});
check("Terrain Map door stands",!!btn,JSON.stringify(btn));
// Nigel's entry: a text field (gift code / login) holds focus
// when the map opens — programmatic door click leaves it held.
await page.evaluate(()=>{document.querySelector('input')?.focus();});
console.log("field held before map",await page.evaluate(()=>document.activeElement.tagName));
await page.evaluate(()=>{[...document.querySelectorAll("button")].find(x=>/Terrain Map/.test(x.textContent))?.click();});
// wait map + tender stand, NO further clicks
let st=null;
for(let i=0;i<60;i++){st=await page.evaluate(()=>({svg:!!document.querySelector(".territory-svg"),pos:window.__tenderJump?.pos?.()??null,anchor:window.__tenderJump?.anchor?.()??null,active:document.activeElement?document.activeElement.tagName+"."+document.activeElement.className:null,notice:document.querySelector(".hex-notice")?.textContent??null}));if(st.pos)break;await sleep(500);}
console.log("map open",JSON.stringify(st));
check("Tender stands on home map",!!st.pos,JSON.stringify(st));
await sleep(1500);
const before=await page.evaluate(()=>({pos:window.__tenderJump.pos(),anchor:window.__tenderJump.anchor(),active:document.activeElement.tagName+"."+document.activeElement.className}));
console.log("before WASD (no map click)",JSON.stringify(before));
await page.keyboard.down("w"); await sleep(2500);
const mid=await page.evaluate(()=>({pos:window.__tenderJump.pos(),anchor:window.__tenderJump.anchor(),active:document.activeElement.tagName+"."+document.activeElement.className,notice:document.querySelector(".hex-notice")?.textContent??null}));
await page.keyboard.up("w"); await sleep(800);
const after=await page.evaluate(()=>({pos:window.__tenderJump.pos(),anchor:window.__tenderJump.anchor()}));
const moved=Math.hypot(mid.pos.x-before.pos.x,mid.pos.y-before.pos.y);
console.log("mid W",JSON.stringify(mid),"moved",moved,"after",JSON.stringify(after));
check("WASD default on home map open, no click",moved>8,`moved=${moved.toFixed(1)} active=${before.active}->${mid.active}`);
check("no snap-back",Math.hypot(after.pos.x-mid.pos.x,after.pos.y-mid.pos.y)<6,JSON.stringify(after));
// walk back south so the figure is clear of the header, then
// click Tender figure (mouse)
await page.keyboard.down("s"); await sleep(1800); await page.keyboard.up("s"); await sleep(600);
const pt=await page.evaluate(()=>{const p=window.__tenderJump.pos();const svg=document.querySelector(".territory-svg");const r=svg.getBoundingClientRect();const x=r.left+p.x/500*r.width;const y=r.top+(p.y-20)/340*r.height;const el=document.elementFromPoint(x,y);return{x,y,pos:p,hit:el?el.tagName+"."+(el.className?.baseVal??el.className):"none"};});
console.log("tender click point",JSON.stringify(pt));
await page.mouse.click(pt.x,pt.y); await sleep(900);
const ctl=await page.evaluate(()=>({pad:!!document.querySelector(".tender-pad"),wheel:!!document.querySelector(".gw-wheel"),notice:document.querySelector(".hex-notice")?.textContent??null}));
console.log("after tender click",JSON.stringify(ctl));
check("click Tender opens controller",ctl.pad,JSON.stringify(ctl));
await page.screenshot({path:join(PROOF,"home-map-tender-movement.png")});
writeFileSync(join(PROOF,"home-drive-results.json"),JSON.stringify(results,null,2));
await browser.close();
const fails=results.filter(r=>!r.ok);
console.log(`\n${results.length-fails.length}/${results.length} pass`);
process.exit(fails.length?1:0);
