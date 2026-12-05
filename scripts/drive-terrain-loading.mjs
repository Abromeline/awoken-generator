// drive-terrain-loading — THE TERRAIN CURTAIN (Nigel,
// 2026-12-05: "create a loading screen for awokin that shows
// my little meteor animation traveling across a loading bar
// as the terrain loads behind. this will give the map time
// to load the heavier screen without the player seeing it").
//
// Proves in a real browser, against the real server, with the
// load deliberately slowed (request interception holds the
// territory read ~2s and the mix layer textures ~3.6s, so the
// steps land one by one and can be watched):
//   §1 the curtain stands on entry, covering the WHOLE
//      screen — Nigel amended the same day: "dont show
//      anything but the loading bar and the awokin title on
//      the loading screen." So the curtain's rect is the
//      viewport itself, the frame furniture (top bar, bag,
//      music pill, whispers) is covered — the element at each
//      one's seat is the curtain, so none of them shows or
//      takes a tap — and over the void stand only the Awokin
//      title (the title face's own treatment) above the bar,
//      with his meteor at the bar's start.
//   §2 the world's data lands BEHIND the standing curtain
//      (the world frame's census shows the tiles while the
//      curtain still covers them) and the meteor has crossed
//      to the data's share of the bar.
//   §3 the meteor completes its crossing as the faces land
//      and the first frame paints; the curtain then lifts,
//      and only then is the terrain revealed.
//   §4 after the lift the map works: right-click opens the
//      action wheel and a tap on an Awokin's disc casts its
//      summon — it stands on the field.
//   §5 a return visit in the same session does NOT raise the
//      curtain again (it is a curtain for a load, not a toll),
//      even with the read slowed again; the land still loads.
// Screenshots land in ~/workspace/terrain-loading-proof/.
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-terrain-loading.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-terrain-loading-"));
process.env.PORT = "39982";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39982";
const PW = "terrain-loading-drive-password";
const PROOF = join(process.env.HOME, "workspace/terrain-loading-proof");
mkdirSync(PROOF, { recursive: true });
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
try { db.exec("ALTER TABLE awakened ADD COLUMN greeter INTEGER NOT NULL DEFAULT 0"); } catch { /* fresh-DB stand-up, as the other drives do */ }
const now = Date.now();

/* ══ THE WORLD: a fresh Tender with a small deck ═══════ */
const claim = await call("claimTender", { password: PW, tenderName: "Terrain Loading Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 0, 3, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500").run(ownerKey, now);

function seedAwokin(name, partPower = 2) {
  const nowT = Date.now();
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', ?, ?, 'root', ?, 'image/png', ?)").run(`${name} ${cat}`, cat, partPower, partPower, `terrainloading/${name}-${cat}.png`, nowT).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat}`, category: cat, rarity: "common", power: partPower, toughness: partPower, element: "root" });
  }
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', ?, ?, ?)").run(name, name, `terrainloading/${name}.png`, JSON.stringify(parts), "Terrain Loading Tender", ownerKey, nowT).lastInsertRowid);
}
const firstAwokinId = seedAwokin("First of the Drive", 1);
seedAwokin("Second of the Drive", 1);
await call("getTerritory", {}, token);

/* ══ OPEN THE FACE, WITH THE LOAD SLOWED ═══════════════ */
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 950, deviceScaleFactor: 1 });
const pageErrors = [];
page.on("pageerror", (e) => { pageErrors.push(String(e)); console.log("[pageerror]", String(e).slice(0, 200)); });

// The slowed load: the territory read is held ~2s, the mix
// layer textures ~3.6s, so the curtain's three steps land one
// by one. `delaysOn` is lifted for the wheel proof (the map's
// own refresh reads must fly there) and restored for the
// return-visit proof.
let delaysOn = true;
await page.setRequestInterception(true);
page.on("request", (req) => {
  const url = req.url();
  let delay = 0;
  if (delaysOn && url.includes("/api/getTerritory")) delay = 2000;
  else if (delaysOn && url.includes("terrain-layer-")) delay = 3600;
  if (delay > 0) setTimeout(() => { req.continue().catch(() => {}); }, delay);
  else req.continue().catch(() => {});
});

await page.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 });
await page.waitForSelector(".deck-button", { timeout: 30000 });
await sleep(800);

const curtainProbe = () => page.evaluate(() => {
  const c = document.querySelector(".terrain-curtain");
  const wrap = document.querySelector(".terrain-curtain-barwrap");
  const meteor = document.querySelector(".terrain-curtain-meteor");
  const fill = document.querySelector(".terrain-curtain-fill");
  const wr = wrap?.getBoundingClientRect();
  const mr = meteor?.getBoundingClientRect();
  const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
  const atCentre = document.elementFromPoint(cx, cy);
  // The amendment's shape: the curtain's rect IS the viewport;
  // the title stands on it, above the bar; every piece of
  // frame furniture that is standing is covered (the element
  // at its seat is the curtain, so it neither shows nor takes
  // a tap); and nothing visible stands on the curtain outside
  // the title and the bar.
  const cr = c?.getBoundingClientRect();
  const title = c?.querySelector(".front-title");
  const tr = title?.getBoundingClientRect();
  const furniture = [];
  for (const sel of [".tender-tools", ".bag-btn", ".ode-toggle", ".acorn-btn", ".margin-guide", ".homeland-whisper"]) {
    for (const el of document.querySelectorAll(sel)) {
      if (c && c.contains(el)) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width <= 0 || r.height <= 0 || cs.visibility === "hidden" || cs.display === "none") continue;
      if (cs.pointerEvents === "none") continue; // takes no tap by its own dress; the paint order is the screenshot's to prove
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      furniture.push({ sel, covered: !!at && (at === c || !!at.closest(".terrain-curtain")) });
    }
  }
  const strays = [];
  if (c) {
    for (const el of c.querySelectorAll("*")) {
      if (el.closest(".front-title") || el.closest(".terrain-curtain-barwrap")) continue;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none") strays.push(el.className && typeof el.className === "string" ? el.className : el.tagName);
    }
  }
  return {
    curtain: !!c,
    lifting: !!c?.classList.contains("lifting"),
    meteorFrac: wr && mr ? (mr.left + mr.width / 2 - wr.left) / wr.width : null,
    fillFrac: wr && fill ? fill.getBoundingClientRect().width / wr.width : null,
    centreIsCurtain: !!atCentre && (atCentre === c || !!atCentre.closest(".terrain-curtain")),
    coversViewport: !!cr && cr.left <= 0 && cr.top <= 0 && cr.width >= window.innerWidth && cr.height >= window.innerHeight,
    titleText: title ? title.textContent.replace(/\s+/g, "") : null,
    titleAboveBar: !!tr && !!wr && tr.height > 0 && tr.bottom <= wr.top + 1,
    furniture,
    strays,
    frame: (window).__awokenWorldFrame ?? null,
  };
});

console.log("§1 the curtain stands on entry — full-screen, title and bar only");
const entryAt = Date.now();
await page.click(".deck-button");
await page.waitForSelector(".terrain-curtain", { timeout: 15000 });
await sleep(900);
const p1 = await curtainProbe();
console.log("   probe:", JSON.stringify(p1));
ok("the curtain stands on entry to the terrain map", p1.curtain);
ok("the curtain covers the screen (the centre element is the curtain)", p1.centreIsCurtain);
ok("the curtain covers the WHOLE screen (its rect is the viewport)", p1.coversViewport);
ok("the Awokin title stands on the curtain, in the game's own treatment", p1.titleText === "AWOKIN", `title=${p1.titleText}`);
ok("the title stands above the bar, as the composed pair", p1.titleAboveBar);
ok("the frame furniture stood to be probed (top bar and bag among them)", p1.furniture.some((f) => f.sel === ".tender-tools") && p1.furniture.some((f) => f.sel === ".bag-btn"), JSON.stringify(p1.furniture));
ok("every piece of frame furniture is covered — none shows through or takes a tap at its seat", p1.furniture.length > 0 && p1.furniture.every((f) => f.covered), JSON.stringify(p1.furniture));
ok("nothing but the title and the bar stand over the void", p1.strays.length === 0, JSON.stringify(p1.strays));
ok("his meteor stands at the bar's start early in the crossing", p1.meteorFrac !== null && p1.meteorFrac < 0.25, `frac=${p1.meteorFrac}`);
await page.screenshot({ path: join(PROOF, "06-curtain-full-early.png") });

console.log("§2 the land loads behind the standing curtain");
// The honest order on this rig: the curtain primes the layer
// textures at once (held ~3.6s), while the data road runs
// TWO held reads — a brand-new Tender's first snapshot comes
// back empty and the client sows the first seed and reads
// again (held ~2s each). So the faces' share lands first and
// the data's share last; the meteor must never claim a share
// before its step lands, and the curtain must stand the
// whole while. Poll the crossing as it happens.
const samples = [];
let frameFirstSeenAt = 0;
for (let i = 0; i < 100; i++) {
  const p = await curtainProbe();
  samples.push(p);
  if ((p.frame?.tiles ?? 0) > 0) { frameFirstSeenAt = Date.now() - entryAt; break; }
  await sleep(250);
}
const beforeFrame = samples.slice(0, -1);
console.log("   samples before the frame:", beforeFrame.map((s) => `frac=${s.meteorFrac?.toFixed(2)} curtain=${s.curtain}`).join(" · "));
ok("the curtain stood at every moment before the world's data landed", beforeFrame.every((s) => s.curtain && !s.lifting));
ok("the meteor never claimed the data's share before the data landed (faces alone cap it at 0.3)", beforeFrame.every((s) => (s.meteorFrac ?? 0) <= 0.35), JSON.stringify(beforeFrame.map((s) => s.meteorFrac)));
const p2 = samples[samples.length - 1];
console.log("   probe at the frame's landing:", JSON.stringify(p2));
ok("the world's data landed while the curtain still stands (tiles painted behind it)", p2.curtain && (p2.frame?.tiles ?? 0) > 0, `tiles=${p2.frame?.tiles}`);
// With the data in, the crossing runs to the faces' combined
// share and beyond — watched while the curtain still stands.
let pMid = p2;
for (let i = 0; i < 24 && (pMid.meteorFrac ?? 0) < 0.75; i++) { await sleep(150); pMid = await curtainProbe(); }
console.log("   probe mid-crossing:", JSON.stringify(pMid));
ok("the meteor crossed past the data + faces shares (≥0.75) behind the standing curtain", pMid.curtain && (pMid.meteorFrac ?? 0) >= 0.75, `frac=${pMid.meteorFrac}`);

console.log("§3 the meteor completes its crossing; the curtain lifts");
// Poll for the meteor near the bar's end, and catch the late
// picture before the lift finishes.
let p3 = null;
for (let i = 0; i < 40; i++) {
  p3 = await curtainProbe();
  if ((p3.meteorFrac ?? 0) >= 0.9) break;
  if (!p3.curtain) break;
  await sleep(150);
}
console.log("   probe:", JSON.stringify(p3));
ok("the meteor reached the bar's end before the curtain lifted", (p3?.meteorFrac ?? 0) >= 0.9, `frac=${p3?.meteorFrac}`);
await page.screenshot({ path: join(PROOF, "07-curtain-full-lift.png") });
await page.waitForFunction(() => !document.querySelector(".terrain-curtain"), { timeout: 20000 });
const liftMs = Date.now() - entryAt;
console.log(`   the curtain lifted ${(liftMs / 1000).toFixed(1)}s after entry; the world's frame first stood at ${(frameFirstSeenAt / 1000).toFixed(1)}s (reads held 2.0s, faces held 3.6s)`);
ok("the curtain lifted only after the world's frame stood (never before the data)", frameFirstSeenAt > 0 && liftMs > frameFirstSeenAt, `frameAt=${frameFirstSeenAt} liftAt=${liftMs}`);
await sleep(900);
await page.screenshot({ path: join(PROOF, "08-terrain-revealed-full.png") });

/* ══ THE MAP WORKS BEHIND THE LIFTED CURTAIN ═══════════ */
delaysOn = false;
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Skip");
  if (b) b.click();
});
await sleep(1200);

const clickDisc = async (sel, txt, waitMs = 6000) => {
  // Poll for the disc — under a busy main thread the fan can
  // take a while to render; a disc that never comes is a
  // failed attempt, not a crashed drive.
  const deadline = Date.now() + waitMs;
  for (;;) {
    const handle = await page.evaluateHandle((q, t) => [...document.querySelectorAll(q)].find((d) => ((d.getAttribute("aria-label") || "") + " " + (d.textContent || "")).includes(t)), sel, txt);
    const el = handle.asElement();
    if (el) {
      const box = await el.boundingBox();
      if (box) {
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        return true;
      }
    }
    if (Date.now() > deadline) return false;
    await sleep(300);
  }
};

console.log("§4 the action wheel — the Awoken branch summons");
// A fresh Tender's entry raises the First Seed ceremony card
// over the map (and a field Awokin's return report can stand
// the same way); both dismiss on an overlay click, as a
// player dismisses them. Clear them before and during §4 —
// they are the game's own furniture, not the curtain's.
const dismissOverlays = async () => {
  for (let i = 0; i < 3; i++) {
    const standing = await page.evaluate(() => !!document.querySelector(".return-report-overlay"));
    if (!standing) return;
    await page.mouse.click(30, 30);
    await sleep(700);
  }
};
await dismissOverlays();
let summoned = false;
let wheelOpened = false;
const wheelPoints = [[700, 420], [700, 420], [700, 420], [700, 420], [520, 340], [880, 520], [640, 560], [700, 420]];
for (let attempt = 1; attempt <= 8 && !summoned; attempt++) {
  const [wx, wy] = wheelPoints[attempt - 1];
  await page.keyboard.press("Escape").catch(() => {});
  await dismissOverlays();
  await sleep(600);
  await page.mouse.click(wx, wy, { button: "right" });
  const opened = await page.waitForSelector(".gw-wheel", { timeout: 9000 }).then(() => true).catch(() => false);
  if (!opened) {
    const atPoint = await page.evaluate((x, y) => {
      const el = document.elementFromPoint(x, y);
      const chain = [];
      let n = el;
      while (n && chain.length < 5) { chain.push(n.className && typeof n.className === "string" ? n.className : n.tagName); n = n.parentElement; }
      return chain.join(" < ");
    }, wx, wy).catch(() => "?");
    console.log(`   attempt ${attempt}: the wheel did not open at ${wx},${wy} — rolling on (at point: ${atPoint})`);
    continue;
  }
  wheelOpened = true;
  const fanned = await page.evaluate(() => [...document.querySelectorAll(".gw-disc")].some((d) => (d.getAttribute("aria-label") || "") === "First of the Drive"));
  if (!fanned) {
    const catClicked = await clickDisc(".gw-disc.cat", "Awoken");
    if (!catClicked) { console.log(`   attempt ${attempt}: the Awoken branch disc never rendered — rolling on`); continue; }
    await sleep(700);
  }
  const discClicked = await clickDisc(".gw-disc", "First of the Drive");
  if (!discClicked) { console.log(`   attempt ${attempt}: the Awokin's disc never rendered — rolling on`); continue; }
  await sleep(2200);
  const terrTry = await call("getTerritory", {}, token);
  summoned = (terrTry.placements ?? []).some((p) => p.awakenedId === firstAwokinId);
}
ok("right-click opens the action wheel on the revealed terrain", wheelOpened);
ok("a tap on the Awokin's disc cast its summon — it stands on the field", summoned);
await page.screenshot({ path: join(PROOF, "09-after-summon.png") });

/* ══ THE RETURN VISIT: NO SECOND CURTAIN ═══════════════ */
console.log("§5 the return visit — the curtain does not stand again");
delaysOn = true;
await page.click(".deck-button"); // RETURN to the ritual face
await sleep(1500);
// The frame census is written per Territory mount and its
// number restarts with each mount, so ids cannot be compared
// across the two visits. The honest witness for the return
// load: clear the census while the map is away — only a
// snapshot truly applied by the new mount writes it again.
await page.evaluate(() => { window.__awokenWorldFrame = null; });
await page.click(".deck-button"); // Terrain Map again
let curtainSeen = false;
for (const wait of [300, 600, 700, 900]) {
  await sleep(wait);
  const seen = await page.evaluate(() => !!document.querySelector(".terrain-curtain"));
  if (seen) curtainSeen = true;
}
ok("no curtain on the return visit, though the read is slowed again", !curtainSeen);
await page.waitForFunction(() => !!window.__awokenWorldFrame && window.__awokenWorldFrame.tiles > 0, { timeout: 25000 }).catch(() => {});
const frameAfter = await page.evaluate(() => window.__awokenWorldFrame ?? null);
ok("the land still loads on the return visit (the new mount painted a fresh frame, the summoned Awokin still standing on it)", !!frameAfter && frameAfter.tiles > 0 && frameAfter.placements >= 1, JSON.stringify(frameAfter));
await sleep(600);
await page.screenshot({ path: join(PROOF, "10-return-visit.png") });

ok("no page errors across the whole drive", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 300));

await browser.close();
console.log(`\nTERRAIN-LOADING DRIVE: ${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
