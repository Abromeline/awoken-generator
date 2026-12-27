// drive-3d-default-terrain — THE 2D GAMEFIELD ARCHIVED,
// 3D IS THE TERRAIN (Nigel, 2026-12-26): "2d will still be
// the title screen, awokin gg stays the same. just the
// terrain button leads to 3d world rather than 2d."
//
// Proves in a real browser against the real server:
//   §A a brand-new level-1 Tender: dimensionUnlocked true,
//      no level/donation gate anywhere in the seat's copy
//   §B the title screen stands (Terrain Map button present),
//      and clicking it lands in the 3D world at /3d — canvas
//      up, no gate box, no flat terrain
//   §C Return to the Tender page brings the title back
//   §D door census: no setShowDeck(true) anywhere (no player
//      door opens the archived 2D terrain), all three title
//      doors lead to /3d, donate copy promises no dimension
// Screenshots land in ~/workspace/3d-default-terrain-proof/.
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-3d-default-terrain.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-3d-default-"));
process.env.PORT = "39976";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39976";
const PROOF = join(process.env.HOME, "workspace/3d-default-terrain-proof");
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

/* §A a brand-new Tender, level 1, no donation */
const claim = await call("claimTender", { password: "3d-default-drive-pw", tenderName: "First Day Tender" });
const token = claim.token;
const exp = await call("getTenderExp", {}, token);
console.log("§A the gate is retired");
ok("fresh Tender stands at level 1", exp.level === 1, `level=${exp.level}`);
ok("dimensionUnlocked true at level 1, no donation", exp.dimensionUnlocked === true);
await call("getTerritory", {}, token); // land dealt, safe ground stands

const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1100, height: 760, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log("[console]", m.type(), m.text().slice(0, 200)); });
await page.evaluateOnNewDocument((tok) => {
  window.localStorage.setItem("awoken-tender-token", tok);
  window.sessionStorage.setItem("awokin-construction-disclaimer-seen", "1");
  window.__errs = []; window.addEventListener("error", (e) => window.__errs.push(String(e.message || e.error).slice(0, 300)));
}, token);

/* §B title screen, then the Terrain button */
console.log("§B title screen → Terrain button → 3D world");
await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForSelector(".deck-button", { timeout: 30000 });
await sleep(1500);
const title = await page.evaluate(() => ({
  path: window.location.pathname,
  terrainLabel: document.querySelector(".deck-button span")?.textContent ?? null,
  hasWake: !!document.querySelector(".wake-ritual, .wake-button, [class*=wake]"),
  bodyHasTitle: /Awokin/i.test(document.body.innerText),
}));
ok("title screen stands at /", title.path === "/" && title.bodyHasTitle, JSON.stringify(title));
ok("Terrain Map button stands on the title screen", title.terrainLabel === "Terrain Map", title.terrainLabel ?? "none");
await page.screenshot({ path: join(PROOF, "01-title-screen-terrain-button.png") });

await page.setViewport({ width: 640, height: 440, deviceScaleFactor: 1 }); // SwiftShader rig: small seat, same land
await Promise.all([
  page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => null),
  page.click(".deck-button"),
]);
await page.bringToFront();
await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent === "Far")?.click());
await page.waitForFunction(() => !document.querySelector(".terrain-curtain"), { timeout: 180000 }).catch(() => null);
await sleep(2500);
const seat = await page.evaluate(() => ({
  curtain: !!document.querySelector(".terrain-curtain"),
  path: window.location.pathname,
  seat: !!document.querySelector(".voxel-seat"),
  canvas: !!document.querySelector(".voxel-seat canvas"),
  gateBox: !!document.querySelector(".voxel-seat-gatebox"),
  gateText: /gains its depth at Tender level|next dimension opens/.test(document.body.innerText),
  returnBtn: [...document.querySelectorAll("button")].some((b) => /Return to the Tender page/.test(b.textContent)),
  stats: window.__v08Stats ?? null, v08: !!window.__v08, liveStats: (() => { try { const s = window.__v08?.stats(); return s ? { tiles: s.tiles, chunks: s.chunks, queued: s.queued } : null; } catch (e) { return String(e); } })(), fill: document.querySelector(".terrain-curtain-fill")?.style.width ?? null,
  canvases: [...document.querySelectorAll("canvas")].map((c) => c.parentElement?.className ?? ""),
  text: document.body.innerText.slice(0, 200), errs: window.__errs ?? [],
}));
ok("Terrain button lands at /3d", seat.path === "/3d", seat.path);
ok("3D seat stands with its canvas, curtain lifted", seat.seat && seat.canvas && !seat.curtain, JSON.stringify(seat));
ok("no dimension gate box or gate copy for a level-1 Tender", !seat.gateBox && !seat.gateText);
ok("Return to the Tender page stands in the seat", seat.returnBtn);
await page.screenshot({ path: join(PROOF, "02-3d-landing-level1.png") });

/* §C the way back */
console.log("§C return to the title screen");
await Promise.all([
  page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 60000 }).catch(() => null),
  page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /Return to the Tender page/.test(b.textContent))?.click()),
]);
await page.waitForSelector(".deck-button", { timeout: 30000 });
await sleep(1000);
const back = await page.evaluate(() => ({
  path: window.location.pathname,
  terrainLabel: document.querySelector(".deck-button span")?.textContent ?? null,
}));
ok("return lands back on the title screen", back.path === "/" && back.terrainLabel === "Terrain Map", JSON.stringify(back));
await page.screenshot({ path: join(PROOF, "03-returned-title-screen.png") });
await browser.close();

/* §D door census, from source */
console.log("§D door census");
const root = new URL("..", import.meta.url).pathname;
const src = (f) => readFileSync(join(root, f), "utf8");
const app = src("client/src/App.tsx");
const clientAll = readdirSync(join(root, "client/src"))
  .filter((f) => /\.(ts|tsx)$/.test(f))
  .map((f) => src(`client/src/${f}`)).join("\n");
ok("no player door opens the archived 2D terrain (no setShowDeck(true) in the client)",
  !clientAll.includes("setShowDeck(true)"));
ok("all three title doors lead to /3d (Terrain button, patrol Send, entrance finish)",
  (app.match(/window\.location\.href = "\/3d"/g) ?? []).length === 3,
  `found ${(app.match(/window\.location\.href = "\/3d"/g) ?? []).length}`);
ok("patrol ids ride to the 3D seat", app.includes("awokin-patrol-ids") && src("client/src/VoxelSeat.tsx").includes("initialPatrolIds={initialPatrolIds}"));
ok("seat carries no gate (no dimensionOpen, no level-3 copy)",
  !src("client/src/VoxelSeat.tsx").includes("dimensionOpen")
  && !src("client/src/VoxelSeat.tsx").includes("gains its depth"));
ok("donate copy promises no dimension (client + Stripe description)",
  !src("client/src/ConstructionDisclaimer.tsx").includes("next dimension stands open")
  && !src("client/src/ConstructionDisclaimer.tsx").includes("grants you access")
  && !src("server/src/stripe.ts").includes("opens the next dimension"));
ok("server dimensionUnlocked is always true, gate level gone",
  src("server/src/tenderExp.ts").includes("dimensionUnlocked: true")
  && !src("server/src/tenderExp.ts").includes("DIMENSION_GATE_LEVEL"));
ok("2D terrain code archived, not deleted (Territory flat face + Table seat stand)",
  src("client/src/Territory.tsx").length > 100000
  && src("client/src/RoomSeat.tsx").includes("<Territory"));

console.log(`\ndrive-3d-default-terrain: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
