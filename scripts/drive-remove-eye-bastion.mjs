// drive-remove-eye-bastion — THE EYE AND BASTION BUTTONS
// REMOVED (Nigel, 2026-12-05: "the eye button and the bastion
// button are both old code and need removed").
// The homeland's battle row carried two buttons in a pale
// bar (the .territory-battle-trigger): an eye-glyph button
// opening the Curse's Eye panel, and a "🏯 The Bastion"
// button opening the staging-hall panel. Both buttons, their
// toggle state, the two panels they alone gated, and the
// helpers/queries/styles that served only them are removed.
// The bastion BUILDING system is untouched, and the bastion
// ledger read (bastionQ) stays — the hand still reads it.
//
// Proves in a real browser, against the real server:
//   §B (MODE=before, unmodified tree) the bar stands with
//      both buttons in it, side by side.
//   §A (MODE=after, this tree) the bar and both buttons are
//      gone, no Curse's Eye / Bastion panel can be raised,
//      the action wheel still opens, its Awoken branch still
//      fans, and a tap on an Awokin's disc still casts its
//      summon — it stands on the field. No page errors.
// Screenshots land in ~/workspace/eye-bastion-proof/.
// Run after `npm run build` in each tree:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache MODE=before node scripts/drive-remove-eye-bastion.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

const MODE = process.env.MODE || "after";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-eye-bastion-"));
process.env.PORT = "39981";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39981";
const PW = "eye-bastion-drive-password";
const PROOF = join(process.env.HOME, "workspace/eye-bastion-proof");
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
const claim = await call("claimTender", { password: PW, tenderName: "Eye Bastion Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 0, 3, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500").run(ownerKey, now);

function seedAwokin(name, partPower = 2) {
  const nowT = Date.now();
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', ?, ?, 'root', ?, 'image/png', ?)").run(`${name} ${cat}`, cat, partPower, partPower, `eyebastion/${name}-${cat}.png`, nowT).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat}`, category: cat, rarity: "common", power: partPower, toughness: partPower, element: "root" });
  }
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', ?, ?, ?)").run(name, name, `eyebastion/${name}.png`, JSON.stringify(parts), "Eye Bastion Tender", ownerKey, nowT).lastInsertRowid);
}
// Part power 1: the summon's DC is 10 + the Awokin's whole
// power, so a slight Awokin (power 3, DC 13) gives the call
// its fairest dice — the wheel road is on trial, not luck.
const firstAwokinId = seedAwokin("First of the Drive", 1);
seedAwokin("Second of the Drive", 1);
await call("getTerritory", {}, token);

/* ══ OPEN THE FACE ═════════════════════════════════════ */
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 950, deviceScaleFactor: 1 });
const pageErrors = [];
page.on("pageerror", (e) => { pageErrors.push(String(e)); console.log("[pageerror]", String(e).slice(0, 200)); });
await page.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 });
await page.waitForSelector(".deck-button", { timeout: 30000 });
await sleep(1200);
await page.click(".deck-button");
await page.waitForFunction(() => !!window.__tenderJump && !!window.__tenderJump.pos(), { timeout: 30000 }).catch(() => {});
await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Skip");
  if (b) b.click();
});
await sleep(2500);

const probe = () => page.evaluate(() => {
  const bar = document.querySelector(".territory-battle-trigger");
  const btns = [...document.querySelectorAll("button")];
  const eyeBtn = btns.find((b) => (b.getAttribute("title") || "").startsWith("The Curse's Eye"));
  const bastionBtn = btns.find((b) => (b.getAttribute("title") || "").startsWith("The Bastion — stage"));
  const r = bar?.getBoundingClientRect();
  return {
    bar: !!bar,
    barRect: r ? { x: r.x, y: r.y, width: r.width, height: r.height } : null,
    eyeBtn: !!eyeBtn,
    bastionBtn: !!bastionBtn,
    panels: document.querySelectorAll(".curse-eye-panel").length,
  };
});

console.log(`§ the homeland's battle row (${MODE})`);
const p0 = await probe();
console.log("   probe:", JSON.stringify(p0));
if (MODE === "before") {
  ok("the pale bar (.territory-battle-trigger) stands on the homeland", p0.bar);
  ok("the eye button stands in it", p0.eyeBtn);
  ok("the bastion button stands beside it", p0.bastionBtn);
  if (p0.barRect) writeFileSync(join(PROOF, "bar-rect.json"), JSON.stringify(p0.barRect));
  // open both panels for the before picture of what is being removed
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")];
    btns.find((b) => (b.getAttribute("title") || "").startsWith("The Curse's Eye"))?.click();
    btns.find((b) => (b.getAttribute("title") || "").startsWith("The Bastion — stage"))?.click();
  });
  await sleep(1200);
  const p1 = await probe();
  ok("both panels open from the two buttons (before)", p1.panels === 2, `panels=${p1.panels}`);
  await page.screenshot({ path: join(PROOF, "before-panels-open.png") });
  // close them again — the wheel proof below needs the map bare
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")];
    btns.find((b) => (b.getAttribute("title") || "").startsWith("The Curse's Eye"))?.click();
    btns.find((b) => (b.getAttribute("title") || "").startsWith("The Bastion — stage"))?.click();
  });
  await sleep(800);
} else {
  ok("the pale bar is GONE from the homeland", !p0.bar);
  ok("the eye button is GONE", !p0.eyeBtn);
  ok("the bastion button is GONE", !p0.bastionBtn);
  ok("no Curse's Eye / Bastion panel stands or can be raised", p0.panels === 0, `panels=${p0.panels}`);
}
await page.screenshot({ path: join(PROOF, `${MODE}-homeland.png`) });
const rect = MODE === "before" ? p0.barRect : (existsSync(join(PROOF, "bar-rect.json")) ? JSON.parse(readFileSync(join(PROOF, "bar-rect.json"), "utf8")) : null);
if (rect) {
  const clip = { x: Math.max(0, rect.x - 260), y: Math.max(0, rect.y - 130), width: Math.min(1400, rect.width + 520), height: rect.height + 300 };
  await page.screenshot({ path: join(PROOF, `${MODE}-bar-area.png`), clip });
}

/* ══ THE WHEEL STILL WORKS — summon through it ═════════ */
const clickDisc = async (sel, txt) => {
  const handle = await page.evaluateHandle((q, t) => [...document.querySelectorAll(q)].find((d) => ((d.getAttribute("aria-label") || "") + " " + (d.textContent || "")).includes(t)), sel, txt);
  const el = handle.asElement();
  if (!el) throw new Error("wheel disc not found: " + txt);
  const box = await el.boundingBox();
  if (!box) throw new Error("wheel disc has no box: " + txt);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};

console.log("§ the action wheel — the Awoken branch summons");
const terrBefore = await call("getTerritory", {}, token);
const placedBefore = (terrBefore.placements ?? []).length;
// The summon is a rolled cast (the call can fizzle on the
// dice), so the drive taps the disc until the call lands —
// what is on trial is the wheel road, not the dice.
let summoned = false;
let wheelOpened = false;
const wheelPoints = [[700, 420], [700, 420], [700, 420], [700, 420], [520, 340], [880, 520], [640, 560], [700, 420]];
for (let attempt = 1; attempt <= 8 && !summoned; attempt++) {
  const [wx, wy] = wheelPoints[attempt - 1];
  await page.keyboard.press("Escape").catch(() => {});
  await sleep(600);
  await page.mouse.click(wx, wy, { button: "right" });
  const opened = await page.waitForSelector(".gw-wheel", { timeout: 9000 }).then(() => true).catch(() => false);
  if (!opened) { console.log(`   attempt ${attempt}: the wheel did not open at ${wx},${wy} — rolling on`); continue; }
  wheelOpened = true;
  const fanned = await page.evaluate(() => [...document.querySelectorAll(".gw-disc")].some((d) => (d.getAttribute("aria-label") || "") === "First of the Drive"));
  if (!fanned) {
    await clickDisc(".gw-disc.cat", "Awoken");
    await sleep(700);
  }
  if (attempt === 1) await page.screenshot({ path: join(PROOF, `${MODE}-wheel-awoken.png`) });
  await clickDisc(".gw-disc", "First of the Drive");
  await sleep(2200);
  const terrTry = await call("getTerritory", {}, token);
  summoned = (terrTry.placements ?? []).some((p) => p.awakenedId === firstAwokinId);
}
ok("right-click still opens the action wheel", wheelOpened);
const terrAfter = await call("getTerritory", {}, token);
const placedAfter = terrAfter.placements ?? [];
ok("a tap on the Awokin's disc cast its summon — it stands on the field", summoned,
  `placements ${placedBefore} -> ${placedAfter.length}`);
await page.screenshot({ path: join(PROOF, `${MODE}-after-summon.png`) });

ok("no page errors across the whole drive", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 300));

await browser.close();
console.log(`\nREMOVE-EYE-BASTION DRIVE (${MODE}): ${pass} passed, ${fail} failed.`);
process.exit(fail ? 1 : 0);
