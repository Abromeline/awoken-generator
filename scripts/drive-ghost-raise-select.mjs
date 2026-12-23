// DRIVE — PHANTOM BRICKS + GLASS HIGHLIGHT (Nigel, 2026-12-23):
// orders highlight the brick itself wrapped in glass of the
// order's colour, not small hex rings; a Raise order stands
// as phantom bricks, further Raise orders stack on them, so
// a whole mountain can be ordered at once and built layer
// by layer. Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/ghost-raise-select-proof-2026-12-23");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/ghost-raise-select-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "phantom-" + randomBytes(6).toString("hex");
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data?.data ?? data, raw: data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "GhostSelectDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,0,1,0)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = tileIds.get("0,0");
// No hands on the land: the phantom mountain must stand
// unbuilt for the census (a guide Awokin would start work).
db.prepare("DELETE FROM field_placements WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T, ownerKey);
const cols = (rad) => {
  const out = [];
  for (let di = -rad; di <= rad; di++) for (let dj = -rad; dj <= rad; dj++)
    if (hd(di, dj) <= rad) out.push({ tileId: T, i: di, j: dj });
  return out;
};
const phantomAt = (i, j) => db.prepare(
  "SELECT terraform_mark AS mark, phantom_bricks AS phantom FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?")
  .get(ownerKey, T, i, j);

// Order a mountain: wide base, then narrower, then peak.
let r = await call("terraformMark", { mark: "raise", element: "stone", columns: cols(6) }, token);
check("base layer ordered", r.data?.marked === cols(6).length, JSON.stringify(r.raw).slice(0, 120));
r = await call("terraformMark", { mark: "raise", element: "stone", columns: cols(4) }, token);
r = await call("terraformMark", { mark: "raise", element: "stone", columns: cols(2) }, token);
r = await call("terraformMark", { mark: "raise", element: "stone", columns: cols(0) }, token);
check("peak column stacks 4 phantom bricks", phantomAt(0, 0)?.phantom === 4, JSON.stringify(phantomAt(0, 0)));
check("ring-3 column stands 1 phantom", phantomAt(6, 0)?.phantom === 1, JSON.stringify(phantomAt(6, 0)));
check("ring-1 column stacks 3 phantoms", phantomAt(2, 0)?.phantom === 3, JSON.stringify(phantomAt(2, 0)));

// Snapshot serves the phantom count.
let terr = (await call("getTerritory", {}, token)).data;
const snapCol = (terr.tiles ?? []).find(t => t.id === T)?.columns?.find(c => c.i === 0 && c.j === 0);
check("snapshot serves phantom=4 on the peak", snapCol?.phantom === 4 && snapCol?.mark === "raise", JSON.stringify(snapCol));

// Source pins: ghost stacks pick solid, lasso samples the
// phantom top, selection glass wraps the topmost ghost.
const seat = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
check("ghost raise tiles selectable in seat", seat.includes("GHOST RAISE TILES ARE SELECTABLE") && seat.includes("phantomTop(c)"));
check("selection glass on topmost phantom", seat.includes("TOPMOST phantom brick"));
check("lasso samples phantom top", seat.includes("topSamples({ ...c, top: effTop })"));

// Picture: real 3D seat, Terraform mode on, phantom mountain.
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 800, height: 520, deviceScaleFactor: 0.6 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) }).then(r2 => r2.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(2500);
const clicked = await page.evaluate(() => {
  const btns = [...document.querySelectorAll("button")];
  const btn = btns.find((b) => b.textContent?.includes("Terraform"));
  btn?.click();
  return { found: !!btn, labels: btns.map(b => b.textContent?.trim()).filter(Boolean).slice(0, 40),
    body: document.body.innerText.slice(0, 400) };
}).catch((e) => ({ error: String(e) }));
console.log("[terraform click]", JSON.stringify(clicked).slice(0, 800));
for (let i = 0; i < 60; i++) {
  const n = await page.evaluate(() => window.__v08PhantomBricks ?? 0).catch(() => 0);
  if (n > 0) break;
  await sleep(1000);
}
await page.evaluate(() => window.__v08?.orbit?.(35, 48, 4.2)).catch(() => {});
await sleep(1500);
const proj = await page.evaluate((tid) => window.__v08?.projectColumn?.(tid, 0, 0), T).catch((e) => ({ error: String(e) }));
console.log("[peak projection]", JSON.stringify(proj));
check("peak projection names 4 phantom layers", proj?.phantom === 4 && !!proj?.pt, JSON.stringify(proj));
// Click the topmost ghost brick itself (screen point of the
// phantom top face centre) — a real pointer tap on the seat.
const hostBox = await page.evaluate(() => {
  const c = document.querySelector("canvas");
  const r = c?.getBoundingClientRect();
  return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
});
console.log("[canvas]", JSON.stringify(hostBox));
if (proj?.pt && hostBox) await page.mouse.click(hostBox.x + proj.pt.x, hostBox.y + proj.pt.y);
for (let i = 0; i < 40; i++) {
  const g = await page.evaluate(() => window.__v08GhostRaiseSelected ?? 0).catch(() => 0);
  if (g >= 1) break;
  await sleep(500);
}
const afterTap = await page.evaluate(() => ({
  lastTap: window.__v08LastTap ?? null,
  ghostSelected: window.__v08GhostRaiseSelected ?? null,
  phantom: window.__v08PhantomBricks ?? null,
  body: document.body.innerText.slice(0, 500),
})).catch((e) => ({ error: String(e).slice(0, 200) }));
console.log("[after ghost tap]", JSON.stringify(afterTap).slice(0, 900));
check("tap on ghost brick names its column", afterTap.lastTap?.colI === 0 && afterTap.lastTap?.colJ === 0, JSON.stringify(afterTap.lastTap));
check("tap met the phantom stack, not ground behind", (afterTap.lastTap?.phantom ?? 0) >= 1, JSON.stringify(afterTap.lastTap));
check("selection glass stands on a ghost stack", (afterTap.ghostSelected ?? 0) >= 1, JSON.stringify(afterTap.ghostSelected));
await page.screenshot({ path: join(PROOF, "ghost-raise-selected.png"), timeout: 60000 }).catch((e) => console.log("[screenshot]", String(e).slice(0,160)));
// Raise on the chosen ghost: another layer must stack.
const before = phantomAt(0, 0)?.phantom ?? 0;
await page.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("▲ Raise"));
  btn?.click();
});
for (let i = 0; i < 30; i++) { if ((phantomAt(0, 0)?.phantom ?? 0) > before) break; await sleep(500); }
check("Raise on selected ghost stacks another layer", phantomAt(0, 0)?.phantom === before + 1,
  `before=${before} after=${phantomAt(0, 0)?.phantom}`);
await sleep(1500);
await page.screenshot({ path: join(PROOF, "ghost-raise-stacked.png"), timeout: 60000 }).catch((e) => console.log("[screenshot]", String(e).slice(0,160)));
await browser.close().catch(() => {});
console.log(`\nGHOST-RAISE-SELECT DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
