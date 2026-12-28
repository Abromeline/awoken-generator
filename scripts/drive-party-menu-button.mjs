// drive-party-menu-button — War-Grounds removed, button is Party menu (Nigel, 2026-12-27)
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const PROOF = join(process.env.HOME, "workspace/party-menu-button-proof-2026-12-27");
mkdirSync(PROOF, { recursive: true });
mkdirSync(join(process.env.HOME, "workspace/party-menu-button-scratch"), { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(process.env.HOME, "workspace/party-menu-button-scratch/run-"));
process.env.PORT = "39987";
process.env.WORKSHOP_PASSWORD = "companies-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39987";
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(c ? "  ok -" : "  FAIL -", n, x); };

await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
const companiesMod = await import("../server/dist/companies.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
db.pragma("busy_timeout = 8000");
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Party Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,lighthouse_lit,updated_at) VALUES (?,3800,6,'warden',100,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',lighthouse_lit=1").run(ownerKey, now);
const topUp = () => db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, Date.now());
topUp();
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,created_at,sealed_trays) VALUES (?,?,?,'root',?,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);

const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const CREW = [
  { name: "Thistledown", element: "root", host: "host-mor-gul-dunn.png", pre: "mgd", q: -2, r: 0, fielded: true },
  { name: "Brinewhisper", element: "tide", host: "host-azmodundus.png", pre: "az", q: -2, r: 1, fielded: true },
  { name: "Emberjaw", element: "fire", host: "host-child-of-time.png", pre: "cot", q: -1, r: -1, fielded: true },
  { name: "Galewing", element: "sky", host: "host-awokin-441.png", pre: "a441", q: null, r: null, fielded: false },
  { name: "Stoneback", element: "stone", host: "host-mor-gul-dunn.png", pre: "mgd", q: null, r: null, fielded: false },
  { name: "Moonmoth", element: "sky", host: "host-azmodundus.png", pre: "az", q: 2, r: -2, fielded: true },
];
for (const [n, c] of CREW.entries()) {
  blobs.put(`companies/aw${n}.png`, readFileSync(join(ART, c.host)), "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const key = `companies/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${c.pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',2,6,?,?, 'image/png',?)")
      .run(`${c.name} ${cat}`, cat, c.element, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${c.name} ${cat}`, category: cat, rarity: "common", power: 2, toughness: 6, element: c.element });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','Party Tender',?,?,3800)")
    .run(c.name, c.name, `companies/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  if (c.fielded) {
    db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,hp,shield,shield_max) VALUES (?,?,?,?,?,?,?,?,500,500,500)")
      .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r);
  }
}

const [A, B, C, D, E, F] = CREW;
// party starts with D+E (not fielded)
await call("addToParty", { awakenedId: D.id }, token);
await call("addToParty", { awakenedId: E.id }, token);

const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox","--disable-dev-shm-usage","--mute-audio","--autoplay-policy=no-user-gesture-required","--enable-unsafe-swiftshader","--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 });
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0,200)));
await page.evaluateOnNewDocument((tok) => {
  localStorage.setItem("awoken-tender-token", tok);
  sessionStorage.setItem("awokin-construction-disclaimer-seen", "1");
}, token);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 90000 }).catch(()=>{});
await sleep(6000);
const census = () => page.evaluate(() => ({
  wgBtn: document.querySelectorAll(".wg-toggle").length,
  wgPanel: document.querySelectorAll(".wg-panel,.wg-dock").length,
  partyBtn: document.querySelectorAll("[data-party-menu-button]").length,
  partyBtnText: document.querySelector("[data-party-menu-button]")?.textContent?.trim() ?? "",
  partyBtnTitle: document.querySelector("[data-party-menu-button]")?.getAttribute("title") ?? "",
  partyPanel: document.querySelectorAll("[data-party-panel]").length,
  bodyHasWarGrounds: /War-Grounds/.test(document.body.innerText),
}));
let c = await census();
console.log("census before", JSON.stringify(c));
ok("no War-Grounds button/panel/label reachable", c.wgBtn===0 && c.wgPanel===0 && !c.bodyHasWarGrounds);
ok("party menu button stands in its seat, labelled Party", c.partyBtn===1 && /Party/.test(c.partyBtnText) && /Party/.test(c.partyBtnTitle), c.partyBtnText);
ok("party menu closed until tapped", c.partyPanel===0);
await page.screenshot({ path: join(PROOF, "01-party-button.png") });
await page.evaluate(() => document.querySelector("[data-party-menu-button]")?.click());
await sleep(2500);
c = await census();
ok("one tap opens party menu", c.partyPanel===1, JSON.stringify(c));
const panelTxt = await page.evaluate(() => document.querySelector("[data-party-panel]")?.innerText ?? "");
ok("party menu shows members + summon whole party + companies door",
  panelTxt.includes("Galewing") && panelTxt.includes("Stoneback") && panelTxt.includes("Summon whole party") && panelTxt.includes("COMPANIES"), panelTxt.slice(0,200));
await page.screenshot({ path: join(PROOF, "02-party-menu-open.png") });
// move out then in
await page.evaluate((id) => {
  const row = document.querySelector(`[data-party-member="${id}"]`);
  [...row.querySelectorAll("button")].find(b=>b.textContent.includes("Out"))?.click();
}, E.id);
await sleep(2500);
let party = await call("getParty", {}, token);
ok("move out of party works", !party.members.some(m=>m.awakenedId===E.id), JSON.stringify(party.members.map(m=>m.name)));
await page.evaluate(() => [...document.querySelectorAll("[data-party-panel] button")].find(b=>b.textContent.includes("Add to party"))?.click());
await sleep(1500);
await page.evaluate(() => {
  const list = document.querySelector("[data-party-add-list]");
  const row = [...list.querySelectorAll(".party-row")].find(r=>r.textContent.includes("Stoneback"));
  [...row.querySelectorAll("button")].find(b=>b.textContent.includes("Add"))?.click();
});
await sleep(2500);
party = await call("getParty", {}, token);
ok("move into party works", party.members.some(m=>m.awakenedId===E.id), JSON.stringify(party.members.map(m=>m.name)));
// summon whole party
topUp();
await page.evaluate(() => document.querySelector("[data-summon-party]")?.click());
await sleep(4000);
const placed = db.prepare("SELECT awakened_id FROM field_placements WHERE owner_key=?").all(ownerKey).map(r=>r.awakened_id);
ok("summon whole party fields its members (or falter spoken, price spent)",
  placed.includes(D.id) || placed.includes(E.id), `placed=${placed.join(",")}`);
// combat/enemy systems untouched: territory read + battleground source census
const terr = await call("getTerritory", {}, token).catch(e=>null);
ok("territory/combat read still serves", !!terr);
const terrSrc = readFileSync("client/src/Territory.tsx","utf8");
ok("Battleground + enemies kept (other doors use them)",
  terrSrc.includes("Battleground") && !terrSrc.includes("WarGrounds") && !terrSrc.includes("wg-toggle"));
const wgFile = (()=>{ try { readFileSync("client/src/WarGrounds.tsx","utf8"); return true; } catch { return false; } })();
ok("WarGrounds component file removed", !wgFile);
// toggle closed
await page.evaluate(() => document.querySelector("[data-party-menu-button]")?.click());
await sleep(1000);
c = await census();
ok("party button toggles menu shut", c.partyPanel===0);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
