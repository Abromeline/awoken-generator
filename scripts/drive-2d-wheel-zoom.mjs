// DRIVE — 2D WHEEL ZOOM (Nigel, 2026-12-18: "the mouse
// wheel is no longer zooming in and out on 2d and the ui
// has shrunk"). The flat face never wired the wheel; it
// fell to the browser (scroll / Ctrl-wheel browser zoom
// shrinking the UI). Now: wheel zooms the map to the
// pointer, preventDefault holds, UI size unmoved.
// Run (after npm run build): node scripts/drive-2d-wheel-zoom.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/2d-wheel-zoom-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "wheel-zoom-drive-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/2d-wheel-zoom-proof-2026-12-18");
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "WheelZoomDrive" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1,hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
let centreId = null;
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 1;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp,sprigs) VALUES (?,?,?,?,?,0,NULL,?,?,?,?,?,?)")
    .run(ownerKey, q, r, "root", clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 20, clean ? null : 20, 10).lastInsertRowid);
  if (q === 0 && r === 0) centreId = id;
}
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(centreId, ownerKey);

const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok) => { localStorage.setItem("awoken-tender-token", tok); }, token);
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
await sleep(2500);
const door = await page.$(".deck-button");
check("home face deck button stands", !!door);
await door.click();
await page.waitForFunction(() => !!document.querySelector(".territory-svg"), { timeout: 30000 });
await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Skip"); if (b) b.click(); });
await sleep(2500);
const measure = () => page.evaluate(() => {
  const compass = document.querySelector(".nav-compass")?.getBoundingClientRect();
  const svg = document.querySelector(".territory-svg")?.getBoundingClientRect();
  return {
    zoom: window.__awoken2dZoom?.zoom ?? 1,
    pan: window.__awoken2dZoom?.pan ?? { x: 0, y: 0 },
    compassW: compass?.width ?? 0, compassH: compass?.height ?? 0,
    scrollY: window.scrollY, dpr: window.devicePixelRatio,
    svgW: svg?.width ?? 0,
  };
});
const m0 = await measure();
await page.screenshot({ path: join(PROOF, "2d-before-wheel.png") }).catch(() => {});
// wheel up (zoom in) over the map centre, several notches
await page.mouse.move(640, 400);
for (let i = 0; i < 5; i++) { await page.mouse.wheel({ deltaY: -120 }); await sleep(120); }
await sleep(600);
const m1 = await measure();
check("wheel up zooms the 2D map in", m1.zoom > 1.3, `zoom 1 -> ${m1.zoom.toFixed(3)}`);
check("UI did not shrink on wheel in", Math.abs(m1.compassW - m0.compassW) < 1 && Math.abs(m1.compassH - m0.compassH) < 1,
  `compass ${m0.compassW}x${m0.compassH} -> ${m1.compassW}x${m1.compassH}`);
check("page did not scroll", m1.scrollY === m0.scrollY, `scrollY ${m0.scrollY} -> ${m1.scrollY}`);
await page.screenshot({ path: join(PROOF, "2d-wheel-zoomed-in.png") }).catch(() => {});
// Ctrl-wheel (the browser-zoom road that shrank his UI)
await page.keyboard.down("Control");
for (let i = 0; i < 5; i++) { await page.mouse.wheel({ deltaY: 120 }); await sleep(120); }
await page.keyboard.up("Control");
await sleep(600);
const m2 = await measure();
check("Ctrl-wheel zooms the map, not the browser", m2.zoom < m1.zoom, `zoom ${m1.zoom.toFixed(3)} -> ${m2.zoom.toFixed(3)}`);
check("UI still full size after Ctrl-wheel", Math.abs(m2.compassW - m0.compassW) < 1, `compassW ${m2.compassW}`);
await page.screenshot({ path: join(PROOF, "2d-wheel-zoomed-out.png") }).catch(() => {});
// bounds: many notches in never pass the compass ceiling 3
for (let i = 0; i < 30; i++) { await page.mouse.wheel({ deltaY: -240 }); await sleep(40); }
await sleep(600);
const m3 = await measure();
check("zoom clamps at compass ceiling 3", m3.zoom <= 3 && m3.zoom > 2.5, `zoom=${m3.zoom.toFixed(3)}`);

// ── 3D seat: UI shrank there too (Nigel, same day).
// Ctrl-wheel over the seat furniture must zoom the land,
// never the browser.
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
await page.close().catch(() => {});
const page3 = await browser.newPage();
await page3.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page3.on("pageerror", e => console.log("[pageerror:3d]", String(e).slice(0, 200)));
await page3.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page3.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 40; i++) {
  const ready = await page3.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(3000);
const measure3 = () => page3.evaluate(() => {
  const head = document.querySelector(".voxel-seat-head")?.getBoundingClientRect();
  const compass = document.querySelector(".nav-compass")?.getBoundingClientRect();
  return { headH: head?.height ?? 0, compassW: compass?.width ?? 0,
    radius: window.__v08LastZoom?.goal?.radius ?? null, zoomAt: window.__v08LastZoom?.at ?? 0 };
});
const n0 = await measure3();
await page3.screenshot({ path: join(PROOF, "3d-before-wheel.png") }).catch(() => {});
// Ctrl-wheel over the seat HEADER (outside the voxel host)
await page3.mouse.move(640, 24);
await page3.keyboard.down("Control");
for (let i = 0; i < 4; i++) { await page3.mouse.wheel({ deltaY: -120 }); await sleep(150); }
await page3.keyboard.up("Control");
await sleep(800);
const n1 = await measure3();
check("3D Ctrl-wheel over header zooms the land", n1.zoomAt > n0.zoomAt && n1.radius != null, `radius=${n1.radius}`);
check("3D UI did not shrink", Math.abs(n1.headH - n0.headH) < 1 && Math.abs(n1.compassW - n0.compassW) < 1,
  `head ${n0.headH}->${n1.headH} compassW ${n0.compassW}->${n1.compassW}`);
await page3.screenshot({ path: join(PROOF, "3d-ctrl-wheel-header.png") }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
