// probe-seat-small — a minimal stand-up check for the
// starfield seat on a TINY land (30 tiles), used to tell a
// build stall from rig starvation: if the seat stands and
// answers its census here, the build is sound. Throwaway
// diagnostic; the drive remains the proof.
// Run: PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/probe-seat-small.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

const SCRATCH = join(process.env.HOME, "workspace/probe-seat-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "41338";
process.env.WORKSHOP_PASSWORD = "probe-workshop-password";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:41338";
const PW = "probe-tender-password";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const lap = (m) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${m}`);

await import("../server/dist/index.js");
await sleep(2000);
async function call(action, args, token, headers = {}) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}), ...headers },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const claim = await call("claimTender", { password: PW, tenderName: "Probe Tender" });
const token = claim.token;
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const now = Date.now();
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 100, 1, 'warden', 'sword', 100, 0, 0, 0, 1, ?)").run(ownerKey, now);
const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const insTile = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, building, created_at) VALUES (?, ?, ?, 'root', ?, 0, NULL, ?)");
let fid = 0;
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hexDist(q, r) > 3) continue;
  fid++;
  insTile.run(ownerKey, q, r, hexDist(q, r) <= 1 ? 0 : 1, now);
}
lap(`seeded ${fid} tiles (7 clean)`);
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
lap(`workshop unlock: status=${unlockRes.status} token=${!!workshopTok}`);

const browser = await puppeteer.launch({ headless: true, protocolTimeout: 120000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1180, height: 820 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 200)); });
await page.evaluateOnNewDocument((tt, wt) => {
  window.localStorage.setItem("awoken-tender-token", tt);
  window.localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch((e) => lap(`goto: ${String(e).slice(0, 80)}`));
lap("page loaded (domcontentloaded)");
let stats = null;
for (let i = 0; i < 120; i++) {
  stats = await page.evaluate(() => window.__v08Stats ?? null).catch(() => null);
  if (stats && stats.tiles > 0) break;
  if (i % 10 === 0) {
    const probe = await page.evaluate(() => ({ canvas: !!document.querySelector(".voxel-land-3d canvas"), gate: !!document.querySelector(".voxel-seat-gatebox"), curtain: !!document.querySelector(".terrain-curtain") })).catch(() => null);
    lap(`poll ${i}: stats=${JSON.stringify(stats)} dom=${JSON.stringify(probe)}`);
  }
  await sleep(2000);
}
lap(`final stats: ${JSON.stringify(stats)}`);
if (stats) {
  console.log(stats.columns === 7 * 91 ? "PROBE OK: 7 clean tiles × 91 = 637 columns — the seat stands and counts clean only" : `PROBE MISMATCH: columns=${stats.columns}, want 637`);
  await page.screenshot({ path: join(process.env.HOME, "workspace/voxel-starfield-proof/probe-small-land.png") });
}
await browser.close();
process.exit(stats && stats.columns === 637 ? 0 : 1);
