// drive-tender-terraform — Nigel, 2026-12-15: Tender
// telekinesis on the zodiac wheel (Ability → Terraform).
// Hold a point: nearest top bricks pull out and orbit it;
// release: they fall where let go. Count 5 + Tender level,
// 1 energy per brick, own clean land, matter conserved.
// Server phase asserts lift/drop/stranded-return; browser
// phase arms Terraform on the wheel, holds on the land,
// pictures the orbiting bricks, releases.
// Run (after npm run build):
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/drive-tender-terraform.mjs
//   TENDER_TERRAFORM_SERVER_ONLY=1 node scripts/drive-tender-terraform.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/tender-terraform-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD || "drive-workshop";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const PROOF = join(process.env.HOME, "workspace/tender-terraform-proof-2026-12-15");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const T0 = Date.now();
const lap = (m) => console.log(`[t+${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);
const check = (n, ok, d = "") => { results.push({ n, ok: !!ok, d }); lap(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); return !!ok; };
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Terraform Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
// Level: exp for a known level — read it back from the lift.
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=3800,lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,500,?) ON CONFLICT(owner_key) DO UPDATE SET energy=500").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays) VALUES (?,?,?,'root',0,0,?,1)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(tileIds.get("0,0"), ownerKey);
const energy = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey).energy;
const brickTotal = () => db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
const held = () => db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=? AND state='tender-held'").get(ownerKey).n;
const offsetSum = () => db.prepare("SELECT COALESCE(SUM(offset_cubes),0) AS s FROM territory_column_state WHERE owner_key=?").get(ownerKey).s;
// Seed brick entities via a passive tick-less road: lift
// ensures tile bricks itself (digBrick → ensureTileBricks).
const e0 = energy();
const lift = await call("tenderTerraformLift", { i: 0, j: 0 }, token);
lap(`lift level=${lift.level} cap=${lift.cap} bricks=${lift.bricks.length} energy ${e0}->${energy()}`);
check("lift count = 5 + Tender level", lift.bricks.length === 5 + lift.level && lift.cap === 5 + lift.level,
  `level=${lift.level} lifted=${lift.bricks.length}`);
check("lift free (Nigel 2026-12-17)", energy() === e0 && lift.energySpent === 0, `${e0}->${energy()}`);
check("held bricks stored tender-held", held() === lift.bricks.length, `held=${held()}`);
const totalAfterLift = brickTotal(), sumAfterLift = offsetSum();
check("columns dug by exactly the lifted count", sumAfterLift === -lift.bricks.length, `offsetSum=${sumAfterLift}`);
// Nearest-first: every lifted column within radius 6 of point.
check("nearest top bricks within radius", lift.bricks.every((b) => Math.hypot(b.i + b.j / 2, (Math.sqrt(3) / 2) * b.j) <= 6.01),
  JSON.stringify(lift.bricks.map((b) => [b.i, b.j])));
const drop = await call("tenderTerraformDrop", { brickIds: lift.bricks.map((b) => b.id), i: 17, j: 0 }, token);
check("release settles every brick", drop.landed.length === lift.bricks.length && held() === 0,
  `landed=${drop.landed.length} held=${held()}`);
check("matter conserved: brick entities + offset sum",
  brickTotal() === totalAfterLift && offsetSum() === 0,
  `bricks=${brickTotal()} offsetSum=${offsetSum()}`);
check("bricks fell where released (near drop point)", drop.landed.every((l) =>
  Math.hypot(l.i - 17 + l.j / 2, (Math.sqrt(3) / 2) * l.j) <= 4),
  JSON.stringify(drop.landed.map((l) => [l.i, l.j])));
// Stranded hold returns home on next lift.
const lift2 = await call("tenderTerraformLift", { i: 0, j: 0 }, token);
const lift3 = await call("tenderTerraformLift", { i: 17, j: 0 }, token);
check("stranded hold settled home, new lift stands",
  held() === lift3.bricks.length && offsetSum() === -lift3.bricks.length,
  `held=${held()} offsetSum=${offsetSum()}`);
await call("tenderTerraformDrop", { brickIds: lift3.bricks.map((b) => b.id), i: 17, j: 0 }, token);
check("conserved after stranded cycle", offsetSum() === 0 && held() === 0, `offsetSum=${offsetSum()}`);
// THE LINE over hexes: bricks settle evenly along drawn line.
const liftLine = await call("tenderTerraformLift", { i: 0, j: 0 }, token);
const nLine = liftLine.bricks.length;
const linePts = liftLine.bricks.map((_, k) => ({ i: -17 + (34 * k) / Math.max(1, nLine - 1), j: 0 }));
const lineRes = await call("tenderTerraformLine", { brickIds: liftLine.bricks.map((b) => b.id), points: linePts }, token);
check("line over hexes settles all, throws none", lineRes.settled === nLine && lineRes.thrown === 0 && held() === 0,
  `settled=${lineRes.settled} thrown=${lineRes.thrown} held=${held()}`);
check("line settle conserved", offsetSum() === 0, `offsetSum=${offsetSum()}`);
// THE LINE in air/outside: shotgun throw, 1d6 per brick hit.
db.prepare("INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,pos_q,pos_r,power,lvl) VALUES (?,?,?, ?,200,8,0,1,1)")
  .run(ownerKey, tileIds.get("0,0"), "tangle", now);
const foeId = db.prepare("SELECT id FROM homeland_wanderers WHERE owner_key=?").get(ownerKey).id;
const liftThrow = await call("tenderTerraformLift", { i: 0, j: 0 }, token);
const throwPts = liftThrow.bricks.map(() => ({ i: 8 * 17, j: 0 }));
const throwRes = await call("tenderTerraformLine", { brickIds: liftThrow.bricks.map((b) => b.id), points: throwPts }, token);
const foeHp = db.prepare("SELECT hp FROM homeland_wanderers WHERE id=?").get(foeId)?.hp;
check("line outside territory throws all", throwRes.thrown === liftThrow.bricks.length && throwRes.settled === 0,
  `thrown=${throwRes.thrown} settled=${throwRes.settled}`);
check("each thrown brick hits for 1d6", throwRes.hits.length === liftThrow.bricks.length &&
  throwRes.hits.every((h) => h.damage >= 1 && h.damage <= 6) &&
  foeHp === 200 - throwRes.hits.reduce((n, h) => n + h.damage, 0),
  `hits=${JSON.stringify(throwRes.hits.map((h) => h.damage))} foeHp=${foeHp}`);
check("thrown bricks conserved on nearest clean ground", held() === 0 && offsetSum() === 0,
  `held=${held()} offsetSum=${offsetSum()}`);
db.prepare("DELETE FROM homeland_wanderers WHERE owner_key=?").run(ownerKey);
// Free lift: empty pool still lifts (Nigel, 2026-12-17).
db.prepare("UPDATE tender_resources SET energy=0 WHERE owner_key=?").run(ownerKey);
const freeLift = await call("tenderTerraformLift", { i: 0, j: 0 }, token);
check("empty pool still lifts free", freeLift.bricks.length > 0 && energy() === 0, `bricks=${freeLift.bricks.length} energy=${energy()}`);
await call("tenderTerraformDrop", { brickIds: freeLift.bricks.map((b) => b.id), i: 0, j: 0 }, token);
db.prepare("UPDATE tender_resources SET energy=500 WHERE owner_key=?").run(ownerKey);

if (process.env.TENDER_TERRAFORM_SERVER_ONLY) {
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ results, at: new Date().toISOString() }, null, 2));
  lap(`SERVER-ONLY DONE ${results.length - failed.length}/${results.length} pass`);
  process.exit(failed.length ? 1 : 0);
}

// ── Browser: arm on the wheel, hold, picture, release ──
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--num-raster-threads=1", "--disable-threaded-animation", "--disable-background-timer-throttling"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 240)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok);
  if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 })
  .catch((e) => lap(`goto slow: ${String(e).slice(0, 90)}`));
let st = null;
for (let i = 0; i < 180; i++) {
  st = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
  if (st?.tiles > 0 && st.queued === 0) break;
  await sleep(1000);
}
check("3d seat stands", !!st?.tiles, JSON.stringify(st)?.slice(0, 160));
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 14));
await sleep(3000);
// Right-click ground opens the zodiac wheel; Ability → Terraform.
await page.mouse.click(512, 340, { button: "right" });
await sleep(800);
const clickDisc = async (label) => page.evaluate((l) => {
  const el = [...document.querySelectorAll(".gw-disc")].find((d) => d.getAttribute("aria-label") === l);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
  window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
  el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  return true;
}, label);
const ability = await clickDisc("Ability");
await sleep(600);
const armed = await clickDisc("Terraform");
await sleep(600);
lap(`wheel ability=${ability} terraform=${armed}`);
check("Terraform stands on the zodiac wheel Ability branch", ability && armed);
// Hold on the land: bricks pull out and orbit the point.
await page.mouse.move(512, 340);
await page.mouse.down({ button: "left" });
let heldCount = 0;
for (let i = 0; i < 30; i++) {
  heldCount = await page.evaluate(() => window.__v08TenderTerraform?.held ?? 0).catch(() => 0);
  if (heldCount > 0) break;
  await sleep(500);
}
check("hold lifts bricks into orbit", heldCount > 0, `held=${heldCount}`);
await page.mouse.move(600, 300, { steps: 10 });
await sleep(1200);
await page.screenshot({ path: join(PROOF, "tender-terraform-hold.png"), timeout: 180000 });
lap("wrote tender-terraform-hold.png");
await page.mouse.up({ button: "left" });
await sleep(2500);
check("release settles held bricks server-side", held() === 0, `held=${held()} offsetSum=${offsetSum()}`);
await page.screenshot({ path: join(PROOF, "tender-terraform-released.png"), timeout: 180000 });
// THE LINE in the seat: hold left, right-drag a line, loose it.
db.prepare("UPDATE tender_resources SET energy=500 WHERE owner_key=?").run(ownerKey);
await page.mouse.move(512, 340);
await page.mouse.down({ button: "left" });
let held2 = 0;
for (let i = 0; i < 30; i++) {
  held2 = await page.evaluate(() => window.__v08TenderTerraform?.held ?? 0).catch(() => 0);
  if (held2 > 0) break;
  await sleep(500);
}
check("second hold lifts for the line", held2 > 0, `held=${held2}`);
await page.mouse.down({ button: "right" });
await page.mouse.move(700, 260, { steps: 12 });
await sleep(800);
await page.screenshot({ path: join(PROOF, "tender-terraform-line.png"), timeout: 180000 });
await page.mouse.up({ button: "right" });
await sleep(2000);
await page.mouse.up({ button: "left" });
await sleep(2000);
check("line loosed in seat, bricks settled/thrown server-side", held() === 0 && offsetSum() === 0,
  `held=${held()} offsetSum=${offsetSum()}`);
await browser.close().catch(() => {});
const failed = results.filter((r) => !r.ok);
writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ results, at: new Date().toISOString() }, null, 2));
lap(`DONE ${results.length - failed.length}/${results.length} pass; proof in ${PROOF}`);
process.exit(failed.length ? 1 : 0);
