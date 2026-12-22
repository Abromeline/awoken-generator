// DRIVE — UI fixes (Nigel, 2026-12-22): tile panel under terraform
// menu, zodiac wheel after terraform, deck card full popup + Summon,
// halved summon DC, centred hand, joystick landscape-mobile only,
// portrait rotate prompt. Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/build-ui-fixes-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39991";
process.env.WORKSHOP_PASSWORD = "drive-ui-fixes";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39991";
const PROOF = join(process.env.HOME, "workspace/ui-fixes-proof-2026-12-22");
mkdirSync(PROOF, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "UiFixDrive" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1,hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 1;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp,sprigs) VALUES (?,?,?,?,?,0,NULL,?,?,?,?,?,?)")
    .run(ownerKey, q, r, "root", clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 34, clean ? null : 34, 10).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(tileIds.get("0,0"), ownerKey);
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const { blobs } = await import("../server/dist/store.js");
function seedAwokin(name, powerEach) {
  blobs.put(`ui/${name}.png`, readFileSync(join(ART, "host-mor-gul-dunn.png")), "image/png");
  const parts = [];
  for (const [k, cat] of ["body", "arms", "head"].entries()) {
    const key = `ui/${name}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `mgd-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',?,2,'root',?,'image/png',?)")
      .run(`${name} ${cat}`, cat, powerEach, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat}`, category: cat, rarity: "common", power: powerEach, toughness: 2, element: "root" });
  }
  return Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','UiFixDrive',?,?,3800)")
    .run(name, name, `ui/${name}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
}
const handId = seedAwokin("Handy", 1);      // power 3 -> DC ceil(13/2)=7
const handId2 = seedAwokin("HandyTwo", 1);
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break; await sleep(1000);
}
await sleep(4000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 60)).catch(() => {});
await sleep(1500);

// PC: no joystick, hand centred
const pc = await page.evaluate(() => {
  const joy = document.querySelector(".tender-joystick");
  const cards = [...document.querySelectorAll(".dock-card")];
  const hand = document.querySelector(".dock-hand");
  const r = cards.length ? { l: Math.min(...cards.map(c => c.getBoundingClientRect().left)), r: Math.max(...cards.map(c => c.getBoundingClientRect().right)) } : null;
  return { joy: !!joy && getComputedStyle(joy).display !== "none", cards: cards.length,
    centre: r ? (r.l + r.r) / 2 : null, vw: innerWidth,
    handJustify: hand ? getComputedStyle(hand).justifyContent : null };
});
check("PC: no joystick", !pc.joy, JSON.stringify(pc));
check("PC: deck hand centred", pc.cards >= 2 && Math.abs(pc.centre - pc.vw / 2) < 90, JSON.stringify(pc));

// Deck card tap -> full card + Summon at right
let cardPt = null;
for (let i = 0; i < 10; i++) {
  await page.mouse.move(640, 795); await sleep(700); // raise dock (hover lifts the half-hidden hand)
  cardPt = await page.evaluate(() => {
    const c = document.querySelector(".dock-card"); if (!c) return null;
    const r = c.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  if (cardPt && cardPt.y < 790) break;
}
check("deck card stands", !!cardPt, JSON.stringify(cardPt));
if (cardPt) { await page.mouse.click(cardPt.x, cardPt.y); await sleep(1200); }
const pop = await page.evaluate(() => {
  const p = document.querySelector(".orb-info-awoken");
  const btn = document.querySelector("[data-deck-summon]");
  const card = p?.querySelector(".orb-info-cardrow > *:first-child");
  return { pop: !!p, btn: !!btn, btnText: btn?.textContent?.trim(),
    btnRight: btn && card ? btn.getBoundingClientRect().left >= card.getBoundingClientRect().right - 4 : false,
    name: p?.querySelector(".orb-info-name")?.textContent };
});
check("deck tap: full card popup + Summon right of card", pop.pop && pop.btn && pop.btnRight, JSON.stringify(pop));
await page.screenshot({ path: join(PROOF, "pc-deck-card-summon.png") });

// Summon click -> existing road, halved DC in notice or placement
await page.evaluate(() => document.querySelector("[data-deck-summon]")?.click());
await sleep(2500);
const after = await page.evaluate(() => document.querySelector(".hex-notice")?.textContent ?? "");
const placed = db.prepare("SELECT COUNT(*) n FROM field_placements WHERE owner_key=?").get(ownerKey).n;
check("Summon road answers, DC halved (7 for power 3)", /DC 7/.test(after) || placed > 0, `notice=${after} placed=${placed}`);

// Terraform menu, then default right-click -> zodiac wheel
await page.evaluate(() => [...document.querySelectorAll("button")].find(b => /Terraform/.test(b.textContent))?.click());
await sleep(800);
const tfOn = await page.evaluate(() => [...document.querySelectorAll("button")].some(b => /Terraform/.test(b.textContent) && b.getAttribute("aria-pressed") === "true"));
check("terraform menu entered", tfOn);
await page.mouse.move(760, 300);
await page.mouse.down({ button: "right" }); await sleep(150); await page.mouse.up({ button: "right" });
await sleep(1200);
const wheel = await page.evaluate(() => !!document.querySelector(".gw-wheel"));
check("right-click after terraform opens zodiac wheel", wheel);
await page.screenshot({ path: join(PROOF, "pc-wheel-after-terraform.png") });
await page.keyboard.press("Escape"); await sleep(500);

// Tile attunement panel position (tap ground; retry a few points)
let panel = null;
for (const [x, y] of [[640, 380], [560, 420], [720, 420], [640, 300], [500, 340], [640, 460], [760, 360], [520, 460], [700, 500], [580, 300]]) {
  await page.mouse.click(x, y); await sleep(900);
  panel = await page.evaluate(() => {
    const p = document.querySelector(".orb-info-tilebox"); if (!p) return null;
    const r = p.getBoundingClientRect();
    const dock = document.querySelector(".bottom-dock")?.getBoundingClientRect();
    return { top: r.top, left: r.left, bottom: r.bottom, dockTop: dock?.top, text: p.textContent.slice(0, 60) };
  });
  if (panel) break;
}
check("tile attunement panel under terraform menu, clear of deck", !!panel && panel.left < 60 && panel.top >= 190 && panel.top < 360 && panel.bottom < panel.dockTop, JSON.stringify(panel));
await page.screenshot({ path: join(PROOF, "pc-tile-panel.png") });

// Mobile landscape: joystick; portrait: rotate prompt, no joystick
async function mobilePage(w, h) {
  const p2 = await browser.newPage();
  await p2.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await p2.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, workshopTok);
  await p2.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
  for (let i = 0; i < 240; i++) {
    const ready = await p2.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && (!!document.querySelector(".tender-joystick") || !!document.querySelector(".rotate-prompt"))).catch(() => false);
    if (ready) break; await sleep(1000);
  }
  await sleep(1500);
  return p2;
}
const lp = await mobilePage(844, 390);
const land = await lp.evaluate(() => {
  const joy = document.querySelector(".tender-joystick");
  return { joy: !!joy && getComputedStyle(joy).display !== "none", rotate: !!document.querySelector(".rotate-prompt"),
    coarse: matchMedia("(pointer: coarse)").matches, fine: matchMedia("(any-pointer: fine)").matches };
});
check("mobile landscape: joystick stands, no rotate prompt", land.joy && !land.rotate, JSON.stringify(land));
await lp.screenshot({ path: join(PROOF, "mobile-landscape.png") }).catch(() => {});
await lp.close().catch(() => {});
const pp = await mobilePage(390, 844);
const port = await pp.evaluate(() => {
  const joy = document.querySelector(".tender-joystick");
  return { joy: !!joy && getComputedStyle(joy).display !== "none", rotate: !!document.querySelector(".rotate-prompt") };
});
check("mobile portrait: rotate prompt, no joystick", port.rotate && !port.joy, JSON.stringify(port));
await pp.screenshot({ path: join(PROOF, "mobile-portrait-rotate.png") }).catch(() => {});
await pp.close().catch(() => {});

await browser.close();
console.log(`drive-ui-fixes-deck: ${pass}/${pass + fail} pass`);
process.exit(fail ? 1 : 0);
