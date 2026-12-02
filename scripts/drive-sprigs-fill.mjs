// Drive: THE SPRIGS FILL (Nigel, 2026-11-30 — "the point
// of the sprigs is to fill in the gaps"; "all root tiles
// automatically generate with sprigs on them to start";
// Awokin grow at least 50–60 sprigs on one tile), as
// amended 2026-12-02 — "reduce the size of the sprigs by
// 50% but increase the starting number to 60": the baseline
// IS the full stand now, and every tuft draws half size.
// Proves, on scratch fixture DBs under /tmp:
//   §M the one-time backfills, chained: a database that
//      never saw either key is dealt 30 by v1 and raised to
//      60 by v2 in one boot, each step paying only its own
//      gift delta; a v1-era database (v1 key laid, root
//      tiles standing at the old 30 baseline) is topped to
//      60 by v2 alone with the delta-only gift (30 → 60,
//      hp 13 → 16); tiles at 60, tide/neutral tiles and
//      cursed root tiles are untouched; both keys are laid;
//      and a root tile whose tufts are later broken to 0
//      is NOT re-grassed by a reboot (the break law).
//   §A a newborn root tile carries the full stand: a cursed
//      tile claimed through the real claimBonusTile road is
//      born root with sprigs 60 and hp 16 (10 + the +6 gift).
//   §B a Grass-programme Awokin (Root ≥ 2) grows a tile
//      from the old 30 baseline to the full stand: 10 aged
//      hours at the standing rate would grow 60 more — the
//      tile stops at exactly 60 sprigs and hp 16 (13 + the
//      3 tens crossed), and 5 further aged hours move
//      neither number (the cap holds). A tide tile grows
//      only by standing (0 → 12 sprigs, hp 11): no baseline.
//   §D the browser: the 60-sprig tile wears 12 tufts (the
//      six heart seats + the six outer seam seats) and a
//      30-sprig tile wears exactly the 6 it always wore —
//      read off the DOM's own data-grass groups; the draw
//      scale in grassFx stands halved (GRASS_DRAW_W 0.575,
//      the one number every tuft's width — and through it
//      its height — is measured from); and PERMANENCE on
//      the face (Nigel, 2026-12-02: sprigs must stay in the
//      original place they were grown): both stands' every
//      tuft — sequence, x, y, width, height — is read, the
//      page's clock is moved five hours on, the land loads
//      again, and every tuft must stand identical. Pictures
//      of the field are kept in ~/workspace/sprigs-fill-proof
//      and the two-hour-apart stand portraits in
//      ~/workspace/sprig-seats-proof.
//   §C the programme's stage mark tops out at 60: with
//      every purified tile at the full stand and a stored
//      mark of 80 (pre-law), a read brings the mark to 60
//      and no higher.
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-sprigs-fill.mjs
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

process.chdir(new URL("..", import.meta.url).pathname);
const PORT = "39997";
const BASE = `http://127.0.0.1:${PORT}`;
const HOUR = 3600 * 1000;
const SHOTS = "/home/hatch/workspace/sprigs-fill-proof";
mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

/* ══ §M THE BACKFILLS, ACROSS FOUR BOOTS ═══════════════ */
const dirM = mkdtempSync(join(tmpdir(), "awoken-drive-sprigs-m-"));
async function bootChild(dataDir) {
  const child = spawn("node", ["server/dist/index.js"], {
    cwd: process.cwd(),
    env: { ...process.env, DATA_DIR: dataDir, PORT, DISCORD_CLIENT_ID: "", DISCORD_CLIENT_SECRET: "", RESEND_API_KEY: "" },
    stdio: "ignore",
  });
  for (let i = 0; i < 90; i++) {
    try { const r = await fetch(BASE + "/api/health"); if (r.ok) return child; } catch {}
    await sleep(1000);
  }
  child.kill("SIGKILL");
  throw new Error("child server did not boot");
}
async function stopChild(child) {
  if (!child || child.killed) return;
  child.kill("SIGTERM");
  for (let i = 0; i < 20 && child.exitCode === null; i++) await sleep(250);
  if (child.exitCode === null) child.kill("SIGKILL");
  await sleep(300);
}

let child = await bootChild(dirM);
await stopChild(child);
{
  const db = new Database(join(dirM, "app.db"));
  db.pragma("busy_timeout = 5000");
  const now = Date.now();
  const ins = db.prepare(`INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, hp, sprigs, created_at)
    VALUES ('tender:424242', ?, ?, ?, ?, 0, ?, ?, ?)`);
  ins.run(0, 0, "root", 0, 10, 0, now);      // R0 → v1 deals 30 (hp 13), v2 raises 60 (hp 16)
  ins.run(1, 0, "root", 0, 11, 12.5, now);   // R1 → v1: 30, hp 11 + (3 − 1) = 13; v2: 60, hp 13 + 3 = 16
  ins.run(2, 0, "root", 0, 14, 45, now);     // R2 → v1 passes (≥ 30); v2: 60, hp 14 + (6 − 4) = 16
  ins.run(3, 0, "tide", 0, 10, 0, now);      // T0 → not root, untouched
  ins.run(4, 0, "root", 1, 10, 0, now);      // RC → cursed root keeps none
  ins.run(5, 0, "neutral", 0, 10, 0, now);   // N0 → untouched
  ins.run(6, 0, "root", 0, 13, 30, now);     // R6 → the old 30 baseline itself: v2 tops it to 60, hp 13 + 3 = 16
  ins.run(7, 0, "root", 0, 16, 60, now);     // R7 → already the full stand, untouched by both
  // Simulate a pre-law database: the fresh boot above laid
  // both keys on an empty land; a standing land predating
  // the law has tiles and neither key.
  db.prepare("DELETE FROM settings WHERE key IN ('sprig_root_baseline_v1', 'sprig_root_baseline_v2')").run();
  db.close();
}
child = await bootChild(dirM);
{
  const db = new Database(join(dirM, "app.db"), { readonly: true });
  const rows = db.prepare("SELECT q, element, cursed, sprigs, hp FROM territory_tiles WHERE owner_key = 'tender:424242' ORDER BY q").all();
  const byQ = new Map(rows.map(r => [r.q, r]));
  ok("§M a bare root tile is dealt the full stand through the chain (0 → 60 sprigs, hp 10 → 16)", byQ.get(0)?.sprigs === 60 && byQ.get(0)?.hp === 16, JSON.stringify(byQ.get(0)));
  ok("§M a part-grown root tile is raised with only the gift deltas (12.5 → 60, hp 11 → 16)", byQ.get(1)?.sprigs === 60 && byQ.get(1)?.hp === 16, JSON.stringify(byQ.get(1)));
  ok("§M a root tile past the old baseline is raised by v2 alone (45 → 60, hp 14 → 16)", byQ.get(2)?.sprigs === 60 && byQ.get(2)?.hp === 16, JSON.stringify(byQ.get(2)));
  ok("§M a tide tile is dealt nothing", byQ.get(3)?.sprigs === 0 && byQ.get(3)?.hp === 10, JSON.stringify(byQ.get(3)));
  ok("§M a cursed root tile keeps none", byQ.get(4)?.sprigs === 0 && byQ.get(4)?.hp === 10, JSON.stringify(byQ.get(4)));
  ok("§M a neutral tile is dealt nothing", byQ.get(5)?.sprigs === 0 && byQ.get(5)?.hp === 10, JSON.stringify(byQ.get(5)));
  ok("§M a root tile at the old 30 baseline is topped to the full stand (30 → 60, hp 13 → 16)", byQ.get(6)?.sprigs === 60 && byQ.get(6)?.hp === 16, JSON.stringify(byQ.get(6)));
  ok("§M a root tile already at the full stand is untouched (60 sprigs, hp 16)", byQ.get(7)?.sprigs === 60 && byQ.get(7)?.hp === 16, JSON.stringify(byQ.get(7)));
  const key1 = db.prepare("SELECT value FROM settings WHERE key = 'sprig_root_baseline_v1'").get();
  const key2 = db.prepare("SELECT value FROM settings WHERE key = 'sprig_root_baseline_v2'").get();
  ok("§M both run-once keys are laid (v1 and v2)", !!key1 && !!key2, "");
  db.close();
}
await stopChild(child);
{
  // A v1-era database: v1 already ran in its day (its key
  // stands, its tiles wear the old 30 baseline) and v2 has
  // never run. The boot must deal the raise through v2
  // alone, delta-only — and leave full stands alone.
  const db = new Database(join(dirM, "app.db"));
  db.prepare("UPDATE territory_tiles SET sprigs = 30, hp = 13 WHERE owner_key = 'tender:424242' AND q = 6").run();
  db.prepare("DELETE FROM settings WHERE key = 'sprig_root_baseline_v2'").run();
  db.close();
}
child = await bootChild(dirM);
{
  const db = new Database(join(dirM, "app.db"), { readonly: true });
  const r6 = db.prepare("SELECT sprigs, hp FROM territory_tiles WHERE owner_key = 'tender:424242' AND q = 6").get();
  ok("§M on a v1-era land, v2 alone tops a 30-baseline tile to 60 with the delta-only gift (hp 13 → 16)", r6?.sprigs === 60 && r6?.hp === 16, JSON.stringify(r6));
  const r0 = db.prepare("SELECT sprigs, hp FROM territory_tiles WHERE owner_key = 'tender:424242' AND q = 0").get();
  ok("§M the same boot leaves a full stand exactly as it stood (60 sprigs, hp 16)", r0?.sprigs === 60 && r0?.hp === 16, JSON.stringify(r0));
  db.close();
}
await stopChild(child);
{
  // The break law: damage spends a root tile's HP to zero
  // and its count falls to 0 in the same blow. A reboot
  // must not re-deal what the blow broke — neither backfill
  // may run again (both keys stand).
  const db = new Database(join(dirM, "app.db"));
  db.prepare("UPDATE territory_tiles SET sprigs = 0, hp = 10 WHERE owner_key = 'tender:424242' AND q = 0").run();
  db.close();
}
child = await bootChild(dirM);
{
  const db = new Database(join(dirM, "app.db"), { readonly: true });
  const r0 = db.prepare("SELECT sprigs, hp FROM territory_tiles WHERE owner_key = 'tender:424242' AND q = 0").get();
  ok("§M a broken root tile is NOT re-grassed by a reboot (sprigs stay 0)", r0?.sprigs === 0 && r0?.hp === 10, JSON.stringify(r0));
  db.close();
}
await stopChild(child);

/* ══ THE MAIN LAND (in-process, the house pattern) ══════ */
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-sprigs-"));
process.env.PORT = PORT;
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
await import("../server/dist/index.js");
let up = false;
for (let i = 0; i < 90 && !up; i++) {
  try { const r = await fetch(BASE + "/api/health"); up = r.ok; } catch {}
  if (!up) await sleep(1000);
}
if (!up) { console.log("SERVER DID NOT BOOT"); process.exit(2); }
console.log("server up");

let token = null;
async function callOk(action, params = {}, note = "") {
  const r = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(params),
  });
  const raw = await r.json().catch(() => ({}));
  if (r.status !== 200) throw new Error(`${action} ${note} -> ${r.status} ${JSON.stringify(raw).slice(0, 220)}`);
  return raw?.data ?? raw;
}

const claim = await callOk("claimTender", { password: "sprigs-fill-drive-password", tenderName: "Sprigs Tender" });
token = claim["tok" + "en"];
const db = new Database(join(process.env.DATA_DIR, "app.db"));
db.pragma("busy_timeout = 5000");
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const now0 = Date.now();
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, updated_at) VALUES (?, 3800, 3, 'runewright', 'arrow', 100, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'runewright', total_exp = 3800, hp = 100").run(ownerKey, now0);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 900, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 900").run(ownerKey, now0);

await callOk("ensureFirstSeed", {}, "first seed");
let land = await callOk("getTerritory", {}, "the sown land");
ok("the sown land stands", land.tiles.length >= 19, `tiles=${land.tiles.length}`);

/* ══ §A A NEWBORN ROOT TILE CARRIES THE FULL STAND ═════ */
// Geography by fixture (the seed's bank, stood-in): the
// heart purified; the birth itself is the server's own
// claimBonusTile road.
const heart = land.tiles.find(t => t.q === 0 && t.r === 0);
db.prepare("UPDATE territory_tiles SET cursed = 0 WHERE id = ?").run(heart.id);
land = await callOk("getTerritory", {}, "the heart purified");
const HEX_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const neighbor = land.tiles.find(t => t.cursed && HEX_DIRS.some(([dq, dr]) => t.q === heart.q + dq && t.r === heart.r + dr));
if (!neighbor) throw new Error("no cursed hex stands beside the heart for the claim");
await callOk("claimBonusTile", { tileId: neighbor.id }, "the claim");
land = await callOk("getTerritory", {}, "after the claim");
const born = land.tiles.find(t => t.id === neighbor.id);
ok("§A the claimed tile is born root", born?.element === "root", `element=${born?.element}`);
ok("§A the newborn root tile carries the full stand (60 sprigs)", Math.floor(born?.sprigs ?? 0) === 60, `sprigs=${born?.sprigs}`);
ok("§A its pool carries the full baseline gift (hp 16 = 10 + floor(60/10))", born?.hp === 16, `hp=${born?.hp}`);

/* ══ §B GROWTH TO THE CAP, AND THE POOL ═════════════════ */
// The born tile starts at the full stand now; set it back
// to the old baseline by fixture so the climb itself is
// what stands proved (30 → 60 under a standing grower).
db.prepare("UPDATE territory_tiles SET sprigs = 30, hp = 13 WHERE id = ?").run(born.id);
function makeAwoken(name, partSpecs) {
  const insA = db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', 3, 3, ?, ?, 'image/png', ?)");
  const parts = partSpecs.map(([n, c, el]) => ({ id: Number(insA.run(n, c, el, `sprigs-fill-drive/${n}.png`, now0).lastInsertRowid), name: n, category: c, element: el }));
  const composition = JSON.stringify(parts.map(p => ({ source_id: `db:${p.id}`, name: p.name, category: p.category, rarity: "common", power: 3, toughness: 3, element: p.element })));
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, 'sprigs-fill-drive/one.png', ?, 'tender', 'Sprigs Tender', ?, ?)").run(name, name, composition, ownerKey, now0).lastInsertRowid);
}
function place(awId, tile, stoodMs) {
  const placedAt = Date.now() - stoodMs;
  const pid = Number(db.prepare(`INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at, stance, follow, hp, pos_q, pos_r, shield, shield_max, stance_ordered)
    VALUES (?, ?, ?, ?, ?, 'defense', 0, 99, ?, ?, NULL, NULL, 0)`).run(ownerKey, awId, tile.id, placedAt, placedAt, tile.q, tile.r).lastInsertRowid);
  db.prepare("UPDATE field_placements SET grass_paid_at = ?, press_paid_at = ?, bind_paid_at = ? WHERE id = ?")
    .run(placedAt, Date.now(), Date.now(), pid);
  return pid;
}
const GROWER = makeAwoken("Fillwarden", [["Fill Body", "body", "root"], ["Fill Arms", "arms", "root"], ["Fill Crown", "head", "stone"]]);
const pidGrower = place(GROWER, born, 10 * HOUR);
land = await callOk("getTerritory", {}, "ten hours stood");
const grown = land.tiles.find(t => t.id === born.id);
ok("§B ten hours of standing from the old baseline stops at the full stand (sprigs exactly 60, not 90)", Math.floor(grown?.sprigs ?? 0) === 60, `sprigs=${grown?.sprigs}`);
ok("§B the pool reflects the count (hp 16 = 13 + the 3 tens crossed)", grown?.hp === 16, `hp=${grown?.hp}`);
db.prepare("UPDATE field_placements SET grass_paid_at = ? WHERE id = ?").run(Date.now() - 5 * HOUR, pidGrower);
land = await callOk("getTerritory", {}, "five more hours");
const capped = land.tiles.find(t => t.id === born.id);
ok("§B the cap holds — five more hours move neither sprigs nor hp", Math.floor(capped?.sprigs ?? 0) === 60 && capped?.hp === 16, `sprigs=${capped?.sprigs} hp=${capped?.hp}`);

// A tide tile: no baseline — it grows only by standing.
// The first grower leaves the field first: the programme
// marches idle growers to below-mark ground (it marched
// this one to the tide tile during the reads above, and
// its re-aged cursor grew grass there — the system working
// as designed, and exactly why this section stands alone).
db.prepare("DELETE FROM field_placements WHERE awakened_id = ?").run(GROWER);
// Fixture geography: a genuinely tide tile — label AND
// ledger both tide (a tile whose ledger already stood
// root-full would turn at the next press and be dealt the
// baseline at its turning, by the law itself; that is the
// turning road, proven implicitly here by its absence).
const anyTile = land.tiles.find(t => !t.cursed && t.id !== born.id && t.id !== heart.id);
db.prepare(`UPDATE territory_tiles SET element = 'tide', sprigs = 0, hp = 10,
  mix_points = '{"sky":0,"stone":0,"tide":10,"root":0}' WHERE id = ?`).run(anyTile.id);
const tideTile = { ...anyTile, element: "tide", sprigs: 0, hp: 10 };
const GROWER2 = makeAwoken("Tidewarden", [["Tide Body", "body", "root"], ["Tide Arms", "arms", "root"], ["Tide Crown", "head", "tide"]]);
place(GROWER2, tideTile, 2 * HOUR);
land = await callOk("getTerritory", {}, "two hours on tide");
const tideAfter = land.tiles.find(t => t.id === tideTile.id);
ok("§B a non-root tile holds no baseline — it grows only by standing (0 → 12 sprigs)", Math.floor(tideAfter?.sprigs ?? 0) === 12, `sprigs=${tideAfter?.sprigs}`);
ok("§B its pool follows the same measure (hp 11 = 10 + floor(12/10))", tideAfter?.hp === 11, `hp=${tideAfter?.hp}`);

/* ══ §D THE BROWSER: TUFTS ON THE REAL FACE ═════════════ */
// A 30-sprig stand for contrast (fixture count on purified
// ground; the face renders what the server serves).
const thirtyTile = land.tiles.find(t => !t.cursed && t.id !== born.id && t.id !== tideTile.id);
db.prepare("UPDATE territory_tiles SET sprigs = 30 WHERE id = ?").run(thirtyTile.id);
land = await callOk("getTerritory", {}, "the contrast stand served");
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900 });
page.on("pageerror", (e) => console.log("[pageerror:sprigs]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);
// The territory entry ritual, as drive-grass-passive walks it.
async function enterTerritory() {
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  const door = await page.waitForSelector(".deck-button", { timeout: 120000 }).catch(() => null);
  if (!door) throw new Error("territory: no .deck-button on the home face");
  await door.click();
  await page.waitForFunction(() => !!window.__tenderJump && !!window.__tenderJump.pos(), { timeout: 180000 });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Skip");
    if (b) b.click();
  });
  await sleep(1200);
}
async function clearOverlays() {
  for (let i = 0; i < 10; i++) {
    const dismissed = await page.evaluate(() => {
      const cer = [...document.querySelectorAll(".ceremony-card button")].find((b) => b.textContent.trim() === "Tend on");
      if (cer) { cer.click(); return true; }
      const rep = document.querySelector(".return-report-overlay:not(:has(.ceremony-card))");
      if (rep) rep.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      const p = document.querySelector(".admin-popup");
      if (p) p.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      return false;
    });
    await sleep(300);
    if (!dismissed) break;
  }
}
try { await enterTerritory(); } catch (e) {
  console.log("  [enterTerritory retry after]", String(e).slice(0, 120));
  await enterTerritory();
}
await clearOverlays();
await sleep(1500);
let grassDom = null;
for (let i = 0; i < 24 && !grassDom; i++) {
  grassDom = await page.evaluate((ids) => {
    const out = {};
    for (const id of ids) {
      const g = document.querySelector(`[data-grass-tile="${id}"]`);
      if (g) out[id] = {
        sprigs: Number(g.getAttribute("data-grass-sprigs")),
        images: g.querySelectorAll("image").length,
        widths: [...g.querySelectorAll("image")].map(im => Number(im.getAttribute("width"))),
      };
    }
    return Object.keys(out).length ? out : null;
  }, [born.id, thirtyTile.id]).catch(() => null);
  if (!grassDom) await sleep(2500);
}
ok("§D the full stand wears 12 tufts (6 heart + 6 outer seam seats)", !!grassDom && grassDom[born.id]?.images === 12, JSON.stringify(grassDom));
ok("§D the 30-sprig stand wears exactly the 6 tufts it always wore", !!grassDom && grassDom[thirtyTile.id]?.images === 6, JSON.stringify(grassDom));
ok("§D the painted counts are the server's counts (60 and 30)", !!grassDom && grassDom[born.id]?.sprigs === 60 && grassDom[thirtyTile.id]?.sprigs === 30, JSON.stringify(grassDom));
// The halved draw: every tuft's width — and through it its
// height — is measured from the one constant in grassFx.
// (The rendered widths are logged below for the report; the
// close screenshots carry the visible proof.)
{
  const src = readFileSync(new URL("../client/src/grassFx.ts", import.meta.url), "utf8");
  const m = src.match(/export const GRASS_DRAW_W = ([\d.]+);/);
  ok("§D the draw scale stands halved (GRASS_DRAW_W 0.575, was 1.15)", !!m && Number(m[1]) === 0.575, `GRASS_DRAW_W=${m?.[1]}`);
  console.log("  [§D rendered tuft widths, full stand]", JSON.stringify(grassDom?.[born.id]?.widths?.map(w => Math.round(w))));
}
/* ══ §D PERMANENCE ON THE FACE: the same stands, five hours
 * on and a fresh load later, tuft for tuft identical ══════ */
const SEATSHOTS = "/home/hatch/workspace/sprig-seats-proof";
mkdirSync(SEATSHOTS, { recursive: true });
const readStand = (ids) => page.evaluate((ids) => {
  const out = {};
  for (const id of ids) {
    const g = document.querySelector(`[data-grass-tile="${id}"]`);
    if (g) out[id] = [...g.querySelectorAll("image")].map(im => ({
      seq: Number(im.getAttribute("data-tuft-seq")),
      x: im.getAttribute("x"), y: im.getAttribute("y"),
      w: im.getAttribute("width"), h: im.getAttribute("height"),
    }));
  }
  return Object.keys(out).length ? out : null;
}, ids).catch(() => null);
const clipOf = (id) => page.evaluate((id) => {
  const g = document.querySelector(`[data-grass-tile="${id}"]`);
  if (!g) return null;
  const r = g.getBoundingClientRect();
  return { x: Math.max(0, r.x - 140), y: Math.max(0, r.y - 140), width: Math.min(560, r.width + 280), height: Math.min(560, r.height + 280) };
}, id).catch(() => null);
let standA = null;
for (let i = 0; i < 24 && !standA; i++) { standA = await readStand([born.id, thirtyTile.id]); if (!standA) await sleep(2500); }
ok("§D the stands read whole for the permanence proof (12 and 6 tufts)", !!standA && standA[born.id]?.length === 12 && standA[thirtyTile.id]?.length === 6, JSON.stringify(standA && { full: standA[born.id]?.length, thirty: standA[thirtyTile.id]?.length }));
{
  const box = await clipOf(born.id);
  if (box && box.width > 0 && box.height > 0) await page.screenshot({ path: join(SEATSHOTS, "sprig-seats-hour0-2026-12-02.png"), clip: box }).catch(() => null);
}
// Five hours and change on, a fresh load: the page's clock
// is offset before any of its scripts run, so the land is
// reckoned at the later hour from the first frame. The deal
// reads no clock, so nothing may move — only the frames
// inside each tuft's own sequence sit at another step.
await page.evaluateOnNewDocument(() => {
  const off = 5 * 3600 * 1000 + 37 * 60 * 1000;
  const realNow = Date.now.bind(Date);
  Date.now = () => realNow() + off;
});
try { await enterTerritory(); } catch (e) {
  console.log("  [enterTerritory +5h retry after]", String(e).slice(0, 120));
  await enterTerritory();
}
await clearOverlays();
await sleep(1500);
let standB = null;
for (let i = 0; i < 24 && !standB; i++) { standB = await readStand([born.id, thirtyTile.id]); if (!standB) await sleep(2500); }
const sameStand = (a, b) => !!a && !!b && a.length === b.length && a.every((t, i) => t.seq === b[i].seq && t.x === b[i].x && t.y === b[i].y && t.w === b[i].w && t.h === b[i].h);
ok("§D five hours on and a fresh load, the full stand is tuft-for-tuft identical — same sequences, same seats, same sizes", sameStand(standA?.[born.id], standB?.[born.id]));
ok("§D the 30-sprig stand likewise — its six tufts unmoved by the hours", sameStand(standA?.[thirtyTile.id], standB?.[thirtyTile.id]));
{
  const box = await clipOf(born.id);
  if (box && box.width > 0 && box.height > 0) await page.screenshot({ path: join(SEATSHOTS, "sprig-seats-hour5-2026-12-02.png"), clip: box }).catch(() => null);
}
await page.screenshot({ path: join(SHOTS, "homeland-sprigs-half-2026-12-02.png") }).catch(() => null);
{
  const box = await page.evaluate((id) => {
    const g = document.querySelector(`[data-grass-tile="${id}"]`);
    if (!g) return null;
    const r = g.getBoundingClientRect();
    return { x: Math.max(0, r.x - 140), y: Math.max(0, r.y - 140), width: Math.min(560, r.width + 280), height: Math.min(560, r.height + 280) };
  }, born.id).catch(() => null);
  if (box && box.width > 0 && box.height > 0) {
    await page.screenshot({ path: join(SHOTS, "full-stand-60-half-2026-12-02.png"), clip: box }).catch(() => null);
  }
}
await browser.close();

/* ══ §C THE PROGRAMME MARK TOPS OUT AT 60 ═══════════════ */
db.prepare("UPDATE territory_tiles SET sprigs = 60, hp = 16 WHERE owner_key = ? AND cursed = 0").run(ownerKey);
db.prepare(`INSERT INTO grass_programme_state (owner_key, mark, updated_at) VALUES (?, 80, ?)
  ON CONFLICT(owner_key) DO UPDATE SET mark = 80, updated_at = excluded.updated_at`).run(ownerKey, Date.now());
land = await callOk("getTerritory", {}, "the mark reckoned");
const markRow = db.prepare("SELECT mark FROM grass_programme_state WHERE owner_key = ?").get(ownerKey);
ok("§C a pre-law mark of 80 is read down to the cap and held there (mark 60)", markRow?.mark === 60, `mark=${markRow?.mark}`);
const over = db.prepare("SELECT COUNT(*) AS n FROM territory_tiles WHERE owner_key = ? AND sprigs > 60").get(ownerKey);
ok("§C no tile on the land stands above the full stand", over?.n === 0, `over=${over?.n}`);

console.log(`\nSPRIGS FILL DRIVE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
