// DRIVE — RIGHT-CLICK ZODIAC WHEEL (Nigel, 2026-12-19:
// right-click not bringing up the zodiac wheel to cast
// spells in 3D). In the real 3D seat: an unmoved
// right-click on open ground with nothing chosen opens the
// Tender's zodiac wheel on its Spell branch and it STAYS open; a second
// right-click on the wheel's catch closes it; a left band
// still chooses and raises the orders wheel; with one
// chosen, a right-click marches it (no wheel); with March
// armed from the orders wheel, a right-drag draws the line
// and the march is ordered on release.
// Run (after npm run build): node scripts/drive-right-click-wheel.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/build-right-click-wheel-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39992";
process.env.WORKSHOP_PASSWORD = "wheel-drive";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39992";
const PROOF = join(process.env.HOME, "workspace/right-click-wheel-proof-2026-12-19");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "WheelDrive" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1,hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const ELEMS = { "0,0": "root", "1,0": "root", "0,1": "neutral", "-1,1": "stone", "-1,0": "tide", "0,-1": "sky", "1,-1": "fire" };
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 1;
  const el = ELEMS[`${q},${r}`] ?? "root";
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp,sprigs) VALUES (?,?,?,?,?,0,NULL,?,?,?,?,?,?)")
    .run(ownerKey, q, r, el, clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 20, clean ? null : 20, 10).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);

// one Awokin standing on the home tile (Nigel's own art, as
// every drive seats them)
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const { blobs } = await import("../server/dist/store.js");
blobs.put("wheel/aw0.png", readFileSync(join(ART, "host-mor-gul-dunn.png")), "image/png");
const parts = [];
for (const [k, cat] of ["body", "arms", "head"].entries()) {
  const key = `wheel/aw0-${cat}.png`;
  blobs.put(key, readFileSync(join(ART, "pieces", `mgd-${cat}.png`)), "image/png");
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',4,2,'root',?,'image/png',?)")
    .run(`Wheel 0 ${cat}`, cat, key, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Wheel 0 ${cat}`, category: cat, rarity: "common", power: 4, toughness: 2, element: "root" });
}
const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','WheelDrive',?,?,3800)")
  .run("Wheeler", "Wheeler", "wheel/aw0.png", JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
  .run(ownerKey, ownerKey, awId, T(0, 0), now, now, 0, 0, "defense");
const placement = () => db.prepare("SELECT tile_id, march_path FROM field_placements WHERE owner_key=? AND awakened_id=?").get(ownerKey, awId);

const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
  // the event road, recorded whole: what each press lands on
  window.__wheelEvents = [];
  for (const t of ["pointerdown", "pointerup", "mousedown", "mouseup", "contextmenu", "click"]) {
    window.addEventListener(t, (e) => {
      window.__wheelEvents.push({ t, button: e.button ?? null,
        target: (e.target?.className?.baseVal ?? e.target?.className ?? e.target?.tagName ?? "?").toString().slice(0, 60),
        wheel: !!document.querySelector(".gw-wheel") });
    }, true);
  }
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => {
    const curtain = !!document.querySelector(".terrain-curtain:not(.lifting)");
    const stats = window.__v08?.stats?.() ?? null;
    return !curtain && !!stats;
  }).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(4000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 60)).catch(() => {});
await sleep(2000);
const wheelOpen = () => page.evaluate(() => !!document.querySelector(".gw-wheel"));
const wheelCaption = () => page.evaluate(() => document.querySelector(".gw-caption")?.textContent ?? null);

// 1. Right-click open ground, nothing chosen: the Tender's
// zodiac wheel (Spell branch — cast spells) opens, stays open.
await page.mouse.move(512, 340);
await page.mouse.down({ button: "right" });
await sleep(120);
await page.mouse.up({ button: "right" });
await sleep(700);
const cap1 = await wheelCaption() ?? "no wheel";
check("right-click opens the zodiac wheel in 3D", await wheelOpen(), cap1);
check("zodiac wheel stands on its Spell branch", cap1.startsWith("Spell —"), cap1);
await page.screenshot({ path: join(PROOF, "right-click-wheel-open-3d.png") }).catch(() => {});
console.log("  events:", JSON.stringify(await page.evaluate(() => window.__wheelEvents.slice(-8))));
// 1b. THE WINDOWS ORDER: where contextmenu fires AFTER the
// right release, it lands on the just-mounted catch — the
// opening click's own tail must not close the wheel it
// opened (this headless Chrome fires contextmenu on the
// press, so the tail is dealt by hand, at the click point,
// in the first breath after the wheel stands).
let tailSurvived = false;
for (let attempt = 0; attempt < 3 && !tailSurvived; attempt++) {
  await page.keyboard.press("Escape");
  await sleep(500);
  await page.mouse.move(512, 340);
  await page.mouse.down({ button: "right" });
  await sleep(120);
  await page.mouse.up({ button: "right" });
  // no sleep: the tail follows the release within
  // milliseconds where the browser deals it after — wait
  // in-page for the catch to stand, then deal the tail in
  // the same breath
  tailSurvived = await page.evaluate(async () => {
    for (let i = 0; i < 120 && !document.querySelector(".gw-catch"); i++)
      await new Promise((r) => requestAnimationFrame(r));
    const catchEl = document.querySelector(".gw-catch");
    if (!catchEl) return false;
    catchEl.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 512, clientY: 340, button: 2 }));
    return !!document.querySelector(".gw-wheel");
  });
}
await sleep(400);
check("opening click's trailing contextmenu does not close the wheel", tailSurvived && await wheelOpen());

// 2. A second right-click (on the wheel's catch) closes it —
// the right-click cancel.
await sleep(600);
await page.mouse.move(200, 150);
await page.mouse.down({ button: "right" });
await sleep(120);
await page.mouse.up({ button: "right" });
await sleep(500);
check("second right-click closes the wheel", !(await wheelOpen()));

// 3. Left band around the standing Awokin chooses it and
// raises the orders wheel.
await page.mouse.move(400, 230);
await page.mouse.down();
await page.mouse.move(624, 450, { steps: 8 });
await sleep(300);
await page.mouse.up();
await sleep(700);
const band = await page.evaluate(() => window.__v08LastBand ?? null);
check("left band chooses the Awokin", !!band && band.ids.includes(awId), JSON.stringify(band));
check("band raises the orders wheel", await wheelOpen(), await wheelCaption() ?? "no wheel");
await page.screenshot({ path: join(PROOF, "band-orders-wheel-3d.png") }).catch(() => {});

// 4. Close the orders wheel with Esc (the choosing stands),
// then right-click other ground: the chosen one marches,
// no wheel opens.
await page.keyboard.press("Escape");
await sleep(400);
check("Esc closes the orders wheel", !(await wheelOpen()));
const before = placement();
await page.mouse.move(700, 300);
await page.mouse.down({ button: "right" });
await sleep(120);
await page.mouse.up({ button: "right" });
await sleep(1500);
const afterMarch = placement();
check("right-click with one chosen marches it (no wheel)",
  !(await wheelOpen()) && (!!afterMarch.march_path || afterMarch.tile_id !== before.tile_id),
  `tile ${before.tile_id} -> ${afterMarch.tile_id}, march_path=${afterMarch.march_path ? "set" : "null"}`);

// 5. March armed from the orders wheel: right-drag draws
// the line; release orders the march along it. Wait for the
// march above to settle first so the orders wheel offers
// March again.
for (let i = 0; i < 90 && placement().march_path; i++) await sleep(1000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 60)).catch(() => {});
await sleep(1500);
const bandAgain = async () => {
  // the choosing still stands, so a plain left drag would
  // be the march line — Shift keeps the band a band
  await page.keyboard.down("Shift");
  await page.mouse.move(360, 200);
  await page.mouse.down();
  await page.mouse.move(664, 480, { steps: 8 });
  await sleep(300);
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await sleep(700);
};
await bandAgain();
// still on the road: the orders wheel offers Halt where
// March stands — halt it, then choose again
const haltDisc = await page.evaluate(() => {
  const d = [...document.querySelectorAll(".gw-disc")].find((el) => el.querySelector("small")?.textContent?.startsWith("Halt"));
  if (!d) return null;
  const r = d.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
if (haltDisc) {
  await page.mouse.move(haltDisc.x, haltDisc.y);
  await page.mouse.down(); await sleep(120); await page.mouse.up();
  for (let i = 0; i < 30 && placement().march_path; i++) await sleep(1000);
  await sleep(1000);
  await bandAgain();
}
const marchDisc = await page.evaluate(() => {
  const d = [...document.querySelectorAll(".gw-disc")].find((el) => el.querySelector("small")?.textContent?.startsWith("March"));
  if (!d) return null;
  const r = d.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
});
check("orders wheel offers March", !!marchDisc, JSON.stringify(marchDisc));
if (marchDisc) {
  await page.mouse.move(marchDisc.x, marchDisc.y);
  await page.mouse.down();
  await sleep(120);
  await page.mouse.up();
  await sleep(600);
  check("March entry arms and closes the wheel", !(await wheelOpen()));
  await page.mouse.move(430, 300);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(520, 330, { steps: 6 });
  await page.mouse.move(610, 360, { steps: 6 });
  await sleep(400);
  const blips = await page.evaluate(() => document.querySelectorAll(".voxel-blip").length);
  check("right-drag draws the march line with blips", blips > 0, `blips=${blips}`);
  await page.screenshot({ path: join(PROOF, "right-drag-march-line-3d.png") }).catch(() => {});
  await page.mouse.up({ button: "right" });
  await sleep(2000);
  const afterLine = placement();
  check("line release orders the march", !!afterLine.march_path || afterLine.tile_id !== T(0, 0),
    `tile=${afterLine.tile_id} march_path=${afterLine.march_path ? "set" : "null"}`);
}
await browser.close().catch(() => {});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
