// drive-falling-brick-gravity — Nigel, 2026-12-15:
// "Gravity for falling bricks only, land stays free."
// Terraform release drops, line shotgun-thrown bricks and
// erosion shed bricks fall under gravity: accelerating
// (fall time ~ sqrt(2h/g), not linear), tumbling, one
// small bounce, settling as the same real brick entities
// on the server's settled columns. Land, telekinesis,
// floating islands and fire levitation stay free.
// Server phase measures served timing against the sqrt
// law, the drawn cap + grouped remainder, and matter
// conservation; browser phase pictures bricks mid-fall.
// Run (after npm run build):
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//     node scripts/drive-falling-brick-gravity.mjs
//   FALLING_GRAVITY_SERVER_ONLY=1 node scripts/drive-falling-brick-gravity.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/falling-brick-gravity-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39993";
process.env.WORKSHOP_PASSWORD = "falling-gravity-drive";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39993";
const PROOF = join(process.env.HOME, "workspace/falling-brick-gravity-proof-2026-12-15");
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Gravity Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=3800,lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,5000,?) ON CONFLICT(owner_key) DO UPDATE SET energy=5000").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays) VALUES (?,?,?,'root',0,0,?,1)").run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const held = () => db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=? AND state='tender-held'").get(ownerKey).n;
const offsetSum = () => db.prepare("SELECT COALESCE(SUM(offset_cubes),0) AS s FROM territory_column_state WHERE owner_key=?").get(ownerKey).s;
const brickTotal = () => db.prepare("SELECT COUNT(*) AS n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
// The sqrt law every served fall must obey, and the
// acceleration shape: halfway through the fall TIME the
// brick has fallen only a quarter of the height (a
// constant-speed glide would be halfway down).
const timing = [];
function checkFlights(name, flights, kind) {
  check(`${name}: flights served`, flights?.length > 0, `n=${flights?.length}`);
  let sqrtOk = true, bounceOk = true, shapeOk = true;
  for (const f of flights ?? []) {
    const h = f.fromZ - f.toZ;
    const want = 1000 * Math.sqrt(2 * h / f.gravity);
    if (Math.abs(f.fallMs - want) > 2) sqrtOk = false;
    if (Math.abs(f.bounceMs - 2 * f.restitution * f.fallMs) > 2) bounceOk = false;
    const zHalf = f.fromZ - 0.5 * f.gravity * Math.pow(f.fallMs / 2000, 2);
    if (Math.abs((f.fromZ - zHalf) - h / 4) > 0.05) shapeOk = false;
    timing.push({ kind: f.kind, h, fallMs: f.fallMs, bounceMs: f.bounceMs, gravity: f.gravity, restitution: f.restitution });
  }
  check(`${name}: fall time = sqrt(2h/g)`, sqrtOk,
    (flights ?? []).map((f) => `h=${f.fromZ - f.toZ}->${f.fallMs}ms`).slice(0, 6).join(" "));
  check(`${name}: bounce keeps restitution share`, bounceOk);
  check(`${name}: accelerating shape (quarter height at half time)`, shapeOk);
  check(`${name}: kind is ${kind}`, (flights ?? []).every((f) => f.kind === kind));
}

// ── Terraform release drop ──
const lift = await call("tenderTerraformLift", { i: 0, j: 0 }, token);
const bricksBefore = brickTotal();
const drop = await call("tenderTerraformDrop", { brickIds: lift.bricks.map((b) => b.id), i: 17, j: 0 }, token);
checkFlights("drop", drop.fallingBricks, "drop");
check("drop: every landed brick has its fall, same ids",
  drop.fallingBricks.length === drop.landed.length &&
  drop.fallingBricks.every((f) => drop.landed.some((l) => l.id === f.brickId && l.i === f.toI && l.j === f.toJ && l.top - 1 === f.toZ)));
check("drop: matter conserved", held() === 0 && offsetSum() === 0 && brickTotal() === bricksBefore,
  `held=${held()} offsetSum=${offsetSum()} bricks=${brickTotal()}`);

// ── Line shotgun throw ──
const liftThrow = await call("tenderTerraformLift", { i: 0, j: 0 }, token);
const throwRes = await call("tenderTerraformLine",
  { brickIds: liftThrow.bricks.map((b) => b.id), points: liftThrow.bricks.map(() => ({ i: 8 * 17, j: 0 })) }, token);
checkFlights("thrown", throwRes.fallingBricks, "thrown");
check("thrown: projectile road from line point to settle column",
  throwRes.fallingBricks.every((f) => f.fromI === 8 * 17 && Math.abs(f.toI - f.fromI) > 40 && f.flips >= 1));
check("thrown: matter conserved", held() === 0 && offsetSum() === 0, `offsetSum=${offsetSum()}`);

// ── Erosion shed ──
const insCol = db.prepare(`INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset,terraform_mark,terraform_order)
  VALUES (?,?,?,?,?,0,NULL,NULL) ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET offset_cubes=excluded.offset_cubes`);
insCol.run(ownerKey, T(1, 0), 17, 0, 14);
for (const [di, dj] of [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]) insCol.run(ownerKey, T(1, 0), 17 + di, dj, 12);
insCol.run(ownerKey, T(2, 0), 34, 0, 15);
const sumBeforeErosion = offsetSum();
const tick1 = await call("passiveLivesTick", {}, token);
checkFlights("erosion", tick1.fallingBricks, "erosion");
check("erosion: shed falls one column sideways to the lowest neighbour",
  tick1.fallingBricks.every((f) => hd(f.toI - f.fromI, f.toJ - f.fromJ) === 1 && f.fromZ > f.toZ));
check("erosion: drawn cap respected", tick1.fallingBricks.length <= 96,
  `animated=${tick1.fallingBricks.length} grouped=${tick1.fallingGrouped}`);
check("erosion: matter conserved", offsetSum() === sumBeforeErosion,
  `${sumBeforeErosion}->${offsetSum()}`);
check("telekinesis stays free: no gravity on telekinetic flights",
  (tick1.telekineticFlights ?? []).every((f) => f.gravity === undefined && f.kind === undefined),
  `telekinetic=${(tick1.telekineticFlights ?? []).length}`);

// ── Cap + grouped: a field of towers sheds past the cap ──
for (const [key, id] of tileIds) {
  const [q, r] = key.split(",").map(Number);
  if (q === 0 && r === 0) continue;
  for (let di = -8; di <= 8; di += 3) for (let dj = -8; dj <= 8; dj += 3) {
    if (hd(di, dj) > 8) continue;
    insCol.run(ownerKey, id, 17 * q + di, 17 * r + dj, 12);
  }
}
const sumBeforeCap = offsetSum();
const tick2 = await call("passiveLivesTick", {}, token);
const shedEvent = (tick2.events ?? []).find((e) => /Erosion/.test(e)) ?? "";
const shedCount = Number((shedEvent.match(/shed (\d+)/) ?? [])[1] ?? 0);
lap(`cap tick: shed=${shedCount} animated=${tick2.fallingBricks?.length} grouped=${tick2.fallingGrouped} event="${shedEvent}"`);
check("cap: animated falls capped at 96", tick2.fallingBricks.length === 96,
  `animated=${tick2.fallingBricks.length}`);
check("cap: remainder grouped, animated+grouped = shed",
  tick2.fallingGrouped > 0 && tick2.fallingBricks.length + tick2.fallingGrouped === shedCount,
  `${tick2.fallingBricks.length}+${tick2.fallingGrouped}=${shedCount}`);
check("cap: matter conserved through grouped settle", offsetSum() === sumBeforeCap,
  `${sumBeforeCap}->${offsetSum()}`);
checkFlights("cap erosion", tick2.fallingBricks.slice(0, 12), "erosion");
// stagger: cascade spacing, never all at one instant
const starts = tick2.fallingBricks.map((f) => f.startedAt);
check("cap: sheds stagger as a cascade", Math.max(...starts) - Math.min(...starts) >= 300,
  `spread=${Math.max(...starts) - Math.min(...starts)}ms`);

// Heights table for the report: t vs h must bend (sqrt),
// doubling h must not double t.
const byH = [...new Map(timing.map((t) => [t.h, t])).values()].sort((a, b) => a.h - b.h);
lap(`timing by height: ${byH.map((t) => `h=${t.h}:${t.fallMs}ms`).join(" ")}`);
if (byH.length >= 2) {
  const lo = byH[0], hi = byH[byH.length - 1];
  check("taller falls take longer, sub-linearly (sqrt bend)",
    hi.fallMs > lo.fallMs && hi.fallMs / lo.fallMs < (hi.h / lo.h) * 0.85,
    `h ${lo.h}->${hi.h}, t ${lo.fallMs}->${hi.fallMs}ms`);
}

if (process.env.FALLING_GRAVITY_SERVER_ONLY) {
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ results, timing, byH, at: new Date().toISOString() }, null, 2));
  lap(`SERVER-ONLY DONE ${results.length - failed.length}/${results.length} pass`);
  process.exit(failed.length ? 1 : 0);
}

// ── Browser: hold, release, picture mid-fall ──
// Flatten the tower field first so the seat picture reads.
db.prepare("UPDATE territory_column_state SET offset_cubes=0 WHERE owner_key=?").run(ownerKey);
db.prepare("UPDATE tender_resources SET energy=5000 WHERE owner_key=?").run(ownerKey);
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
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 9));
await sleep(3000);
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
await clickDisc("Ability"); await sleep(600);
const armed = await clickDisc("Terraform"); await sleep(600);
check("Terraform armed on the wheel", armed);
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
await sleep(1000);
// In-page watcher: swiftshader frames are slow and node
// polling starves them; record the fall where it happens.
await page.evaluate(() => {
  window.__fallWatch = [];
  window.__fallWatchIv = setInterval(() => {
    const f = window.__v08Falling;
    if (f?.count > 0) window.__fallWatch.push({ count: f.count, sample: f.sample, at: f.at });
  }, 30);
});
await page.mouse.up({ button: "left" });
await sleep(450);
const shot = page.screenshot({ path: join(PROOF, "falling-bricks-mid-fall.png"), timeout: 180000 })
  .then(() => lap("wrote falling-bricks-mid-fall.png")).catch((e) => lap(`screenshot slow: ${String(e).slice(0, 80)}`));
await sleep(3500);
const watch = await page.evaluate(() => {
  clearInterval(window.__fallWatchIv);
  return { seen: window.__fallWatch ?? [], falling: window.__v08Falling ?? null };
}).catch(() => ({ seen: [], falling: null }));
lap(`fall watch ${watch.seen.length} samples, maxCount=${watch.falling?.maxCount} phases=${JSON.stringify(watch.falling?.phasesSeen)} first=${JSON.stringify(watch.seen[0])}`);
check("released bricks fall under gravity in the seat",
  (watch.falling?.maxCount ?? 0) > 0 &&
  (watch.falling?.phasesSeen ?? []).some((p) => p === "falling" || p === "bounce"),
  `maxCount=${watch.falling?.maxCount} phases=${JSON.stringify(watch.falling?.phasesSeen)} samples=${watch.seen.length}`);
await shot;
let settledCount = -1;
for (let i = 0; i < 60; i++) {
  const f = await page.evaluate(() => window.__v08Falling ?? null).catch(() => null);
  settledCount = f?.count ?? 0;
  if (settledCount === 0) break;
  await sleep(250);
}
check("fall settles and the air clears", settledCount === 0, `count=${settledCount}`);
check("release settled server-side, matter conserved", held() === 0 && offsetSum() === 0,
  `held=${held()} offsetSum=${offsetSum()}`);
await page.screenshot({ path: join(PROOF, "falling-bricks-settled.png"), timeout: 180000 });
await browser.close().catch(() => {});
const failed = results.filter((r) => !r.ok);
writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ results, timing, byH, at: new Date().toISOString() }, null, 2));
lap(`DONE ${results.length - failed.length}/${results.length} pass; proof in ${PROOF}`);
process.exit(failed.length ? 1 : 0);
