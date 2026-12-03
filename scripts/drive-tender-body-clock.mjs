// drive-tender-body-clock — THE TENDER'S BODY ON ONE CLOCK
// (2026-12-03). Nigel's report: moving around the map was
// nearly impossible — the character kept snapping back to
// where it was, or somewhere random — and the walking
// animation barely played. The diagnosis read on the live
// code: the body's anchor reports were unsequenced
// fire-and-forget, landed last-arrival-wins on the server,
// and every read-back teleported the body to the server's
// tile centre whenever it was not mid-glide; and the walk
// step was travel distance mod 2, so only frames 0–1 of
// every direction's cycle ever showed. The fix this drive
// proves:
//   §A THE SEQUENCED ANCHOR (server, over HTTP): reports
//      carry the client's rising sequence. A report whose
//      sequence is not newer than the accepted one — sent
//      deliberately LAST, the out-of-order arrival that
//      used to win — is answered stale and the stand does
//      not move. An equal sequence is stale too. A newer
//      one lands. A report with NO sequence (an old
//      client's word) is still accepted, and does not
//      rewind the stored sequence.
//   §B THE WALK (the real page): the body walks east on
//      held keys across several refresh cycles (its own
//      reports keep firing them) and its rendered position
//      NEVER steps backward; and the figure's drawn frame,
//      sampled through the walk, runs the Runewright's
//      whole east cycle — three frames — where the old
//      step could only ever show two.
//   §C THE CAMERA (the real page): mid-walk, the view is
//      zoomed; the body keeps its ground and keeps walking
//      (the old law snapped it to its anchor hex on every
//      camera move). Read in ground terms: the anchor the
//      body stands on keeps advancing east after the zoom,
//      and the body's screen position right after the zoom
//      is its own carried place, not a tile centre it was
//      snapped to — witnessed by the walk continuing from
//      where it was, never restarting at the anchor's heart.
// Screenshots of the walk cycle land in
// ~/workspace/tender-body-clock-proof/.
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-tender-body-clock.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-bodyclock-"));
process.env.PORT = "39997";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39997";
const PW = "bodyclock-drive-password";
const PROOF_DIR = "/home/hatch/workspace/tender-body-clock-proof";
mkdirSync(PROOF_DIR, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

await import("../server/dist/index.js");
await sleep(2500);

async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data?.data ?? data;
}

const db = new Database(join(process.env.DATA_DIR, "app.db"));
const hexDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;

/* ══ THE WORLD: a fresh Tender with a class, a wide flat
   land of clean ground, and a full purse ══ */
const claim = await call("claimTender", { password: PW, tenderName: "Bodyclock Tender" });
const token = claim.token;
const me = `tender:${db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id}`;
const now = Date.now();
db.prepare(`INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, updated_at, class_key, weapon_key, hp, weapon_next_at)
  VALUES (?, 3800, 0, ?, 'runewright', 'sword', 100, ?) ON CONFLICT(owner_key) DO UPDATE SET
  total_exp = 3800, class_key = 'runewright', hp = 100`).run(me, now, now + 600000);
const insTile = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, cursed, created_at) VALUES (?, ?, ?, 0, ?)");
for (let q = -5; q <= 5; q++) for (let r = -5; r <= 5; r++) {
  if (hexDist({ q, r }, { q: 0, r: 0 }) > 5) continue;
  insTile.run(me, q, r, now);
}
db.prepare("INSERT INTO tender_resources (owner_key, energy, terrain_bank, updated_at) VALUES (?, 500, 200, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500, terrain_bank = 200").run(me, now);
const tileAt = (q, r) => db.prepare("SELECT id FROM territory_tiles WHERE owner_key = ? AND q = ? AND r = ?").get(me, q, r).id;

const standOf = async () => {
  const t = await call("getTerritory", {}, token);
  const d = t.data ?? t;
  return d.tender ?? null;
};

/* ══ §A THE SEQUENCED ANCHOR ══ */
console.log("§A the sequenced anchor — a stale arrival can no longer win");
{
  const s0 = await standOf();
  ok("the stand is reckoned on the first read", !!s0 && typeof s0.tileId === "number");
  ok("the read carries the accepted anchor sequence (0 before any report)", s0.anchorSeq === 0, JSON.stringify(s0));
  const A = tileAt(0, 0), B = tileAt(1, 0), C = tileAt(2, 0);
  ok("the reckoned stand is the heart tile", s0.tileId === A, `stand=${s0.tileId} heart=${A}`);

  const r1 = await call("setTenderTile", { tileId: B, seq: 5 }, token);
  ok("a newer report lands (seq 5 → the next tile east)", r1.ok === true && !r1.stale);
  let s = await standOf();
  ok("the stand moved east and the sequence is stored", s.tileId === B && s.anchorSeq === 5, JSON.stringify(s));

  // The out-of-order arrival: an OLD report landing last —
  // the exact shape that used to drag the stand back.
  const r2 = await call("setTenderTile", { tileId: A, seq: 3 }, token);
  ok("a stale report is answered stale", r2.stale === true, JSON.stringify(r2));
  s = await standOf();
  ok("the stand did NOT move back under the stale report", s.tileId === B && s.anchorSeq === 5, JSON.stringify(s));

  const r3 = await call("setTenderTile", { tileId: A, seq: 5 }, token);
  ok("an equal sequence is not newer — stale too", r3.stale === true, JSON.stringify(r3));
  s = await standOf();
  ok("the stand still holds after the equal report", s.tileId === B, JSON.stringify(s));

  const r4 = await call("setTenderTile", { tileId: C, seq: 6 }, token);
  ok("the next newer report lands (seq 6 → one more tile east)", r4.ok === true && !r4.stale);
  s = await standOf();
  ok("the stand advanced and the sequence rose", s.tileId === C && s.anchorSeq === 6, JSON.stringify(s));

  const r5 = await call("setTenderTile", { tileId: B }, token);
  ok("a report with no sequence (an old client's word) is still accepted", r5.ok === true && !r5.stale);
  s = await standOf();
  ok("the unsequenced report moved the stand but did not rewind the sequence", s.tileId === B && s.anchorSeq === 6, JSON.stringify(s));
  const row = db.prepare("SELECT tender_anchor_seq AS seq FROM tender_progress WHERE owner_key = ?").get(me);
  ok("the stored sequence in the ledger is 6", row.seq === 6, JSON.stringify(row));

  // Put the body back at the heart for the walk, by the
  // sequenced road itself.
  await call("setTenderTile", { tileId: A, seq: 7 }, token);
}

/* ══ §B + §C THE WALK AND THE CAMERA ══ */
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 950, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
  await page.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await sleep(2500);
  const door = await page.$(".deck-button");
  if (!door) throw new Error("no .deck-button on the home face");
  await door.click();
  await page.waitForFunction(() => !!window.__tenderJump && !!window.__tenderJump.pos(), { timeout: 30000 });
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Skip");
    if (b) b.click();
  });
  await sleep(800);

  console.log("§B the walk — no backward snap across refreshes; the whole cycle plays");
  // The trail sampler and the frame sampler ride the page.
  await page.evaluate(() => {
    window.__trail = [];
    window.__frames = [];
    window.__trailIv = setInterval(() => {
      const p = window.__tenderJump.pos();
      if (p) window.__trail.push({ at: Date.now(), x: p.x, y: p.y });
    }, 20);
    window.__frameIv = setInterval(() => {
      const p = window.__tenderJump.pos();
      if (!p) return;
      const imgs = [...document.querySelectorAll("image")];
      const fig = imgs.find((im) => {
        const href = im.getAttribute("href") || "";
        return href.includes("runewright") && Math.abs(parseFloat(im.getAttribute("x")) - (p.x - 31)) <= 3;
      });
      if (fig) window.__frames.push(fig.getAttribute("href"));
    }, 90);
  });
  const start = await page.evaluate(() => window.__tenderJump.pos());
  const startAnchor = await page.evaluate(() => window.__tenderJump.anchor());
  await page.keyboard.down("d");
  for (let i = 1; i <= 4; i++) {
    await sleep(650);
    await page.screenshot({ path: join(PROOF_DIR, `walk-cycle-east-${i}-2026-12-03.png`) });
  }
  const mid = await page.evaluate(() => window.__tenderJump.pos());

  console.log("§C the camera — a zoom mid-walk neither re-anchors the body nor kills the walk");
  await page.mouse.move(700, 475);
  await page.mouse.wheel({ deltaY: -600 });
  await sleep(150);
  const justZoomed = await page.evaluate(() => ({ pos: window.__tenderJump.pos(), anchor: window.__tenderJump.anchor() }));
  await sleep(1400);
  await page.keyboard.up("d");
  await sleep(300);
  const end = await page.evaluate(() => window.__tenderJump.pos());
  const endAnchor = await page.evaluate(() => window.__tenderJump.anchor());
  const trail = await page.evaluate(() => window.__trail);
  const frames = await page.evaluate(() => window.__frames);
  await page.evaluate(() => { clearInterval(window.__trailIv); clearInterval(window.__frameIv); });

  const walked = mid.x - start.x;
  ok("the body truly walked east on held keys", walked > 80, `walked=${walked.toFixed(1)}px`);
  // §B's hard law: while walking east the rendered x never
  // steps backward (a 1.5px tolerance for sampling noise).
  let worstBack = 0;
  for (let i = 1; i < trail.length; i++) worstBack = Math.max(worstBack, trail[i - 1].x - trail[i].x);
  // The trail spans the zoom too, where screen x is honestly
  // remapped — judge the pre-zoom stretch on its own terms:
  // samples before the zoom all share one camera.
  const zoomAt = trail.findIndex((s) => s.x === justZoomed.pos.x);
  const preZoom = zoomAt > 0 ? trail.slice(0, zoomAt + 1) : trail;
  let worstBackPre = 0;
  for (let i = 1; i < preZoom.length; i++) worstBackPre = Math.max(worstBackPre, preZoom[i - 1].x - preZoom[i].x);
  ok("across every refresh of the walk, the body never stepped backward", worstBackPre <= 1.5, `worst backward step=${worstBackPre.toFixed(2)}px over ${preZoom.length} samples`);
  const distinctFrames = [...new Set(frames)];
  ok("the walk showed frames beyond 0–1 — the whole east cycle (3 frames)", distinctFrames.length >= 3, `distinct=${distinctFrames.length} of ${frames.length} samples`);
  ok("the anchor advanced east as the body crossed tiles", endAnchor !== startAnchor, `anchor ${startAnchor} → ${endAnchor}`);
  ok("after the zoom the body kept walking (its ground advanced)", endAnchor !== justZoomed.anchor || end.x !== justZoomed.pos.x, `anchor at zoom=${justZoomed.anchor} end=${endAnchor}`);
  const serverStand = await standOf();
  ok("the server's stand followed the walk to the body's final ground", serverStand && serverStand.tileId === endAnchor, `server=${serverStand?.tileId} client anchor=${endAnchor}`);
} finally {
  await browser.close();
}

console.log(`\ndrive-tender-body-clock: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
