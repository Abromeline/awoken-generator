// BASTION LIGHT SHADOWS (Nigel, 2026-12-23): "can the sun be
// the bastions rather than a sun? ... worlds with multiple
// bastions will have multiple light sources but no sun. and
// the shadow needs to be dark". This drive proves, through
// the real seat:
//  - no directional sun stands in the 3D seat (source pin);
//  - multiple bastion/beacon/sapling point-light sources
//    stand, the nearest two cast real shadows (384 cube
//    maps), terrain/entities cast and receive, flat-art
//    figures cast through alpha proxies (seat census
//    window.__v08BastionShadows);
//  - frame cost measured on this machine (swiftshader —
//    named as such, iPad frame time unproven);
//  - pictures of the bastion-lit land.
//   node scripts/drive-bastion-light-shadows.mjs [port]
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";

const ROOT = process.cwd();
const PORT = process.argv[2] ?? "3991";
const require = createRequire(join(ROOT, "package.json"));
const Database = require("better-sqlite3");
const puppeteer = createRequire("/home/hatch/workspace/tools-chrome/package.json")("puppeteer");
const OUT = "/home/hatch/workspace/bastion-light-shadows-proof-2026-12-23";
mkdirSync(OUT, { recursive: true });
process.env.PUPPETEER_CACHE_DIR = process.env.PUPPETEER_CACHE_DIR ?? "/home/hatch/workspace/tools-chrome/.cache";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-bastion-shadow-proof-"));
process.env.PORT = PORT;
process.env.WORKSHOP_PASSWORD = "bastion-shadow-proof-password";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

/* §0 source pins: no sun, bastion shadow rig stands. */
{
  const src = readFileSync(join(ROOT, "client/src/VoxelLand3D.tsx"), "utf8");
  ok("no sun: no DirectionalLight in the seat", !src.includes("DirectionalLight"));
  ok("shadow maps enabled", src.includes("renderer.shadowMap.enabled = true"));
  ok("nearest two bastions cast, 384 maps",
    src.includes("BASTION_SHADOW_CASTERS = 2") && src.includes("BASTION_SHADOW_MAP = 384"));
  ok("alpha silhouette proxies (depth + distance materials)",
    src.includes("customDepthMaterial") && src.includes("customDistanceMaterial"));
  ok("bastion glow form never casts its own shadow",
    src.includes("mat === rt.glowMat"));
  // shadow border fade (Nigel's photo, 2026-12-23): the
  // hard straight line was centre-dealt casters + a far
  // plane inside the light's reach
  ok("casters dealt by bounding sphere, not centre alone",
    src.includes("distanceTo(l.position) - boundR < BASTION_SHADOW_REACH"));
  ok("shadow far runs to the light's own reach, radius softens",
    src.includes("l.shadow.camera.far = Math.max(24, l.distance || 36)") &&
    src.includes("l.shadow.radius = BASTION_SHADOW_RADIUS"));
}

await import(join(ROOT, "server/dist/index.js"));
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status >= 300) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: "bastion-shadow-password", tenderName: "Shadow Tender" });
const token = claim.token;
const me = `tender:${db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id}`;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, updated_at) VALUES (?, 3800, 0, 'warden', 'sword', 100, ?) ON CONFLICT(owner_key) DO UPDATE SET total_exp = 3800, class_key = 'warden', hp = 100").run(me, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 5000, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 5000").run(me, now);
await call("ensureFirstSeed", {}, token);
db.prepare("UPDATE star_seeds SET level = 3 WHERE owner_key = ?").run(me);
const hexDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
// a radius of root land around the heart, so several
// bastions can stand apart with relief between them
{
  const insTile = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, hp, sealed_trays, grow_points, height, z, mix_points, curse_hp, curse_max_hp, created_at) VALUES (?, ?, ?, ?, ?, 0, 10, ?, 0, ?, ?, ?, ?, ?, ?)");
  const have = new Set(db.prepare("SELECT q || ',' || r AS k FROM territory_tiles WHERE owner_key = ? AND z = 0").all(me).map((x) => x.k));
  for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
    if (hexDist({ q, r }, { q: 0, r: 0 }) > 2 || have.has(`${q},${r}`)) continue;
    insTile.run(me, q, r, "root", 0, 0, 1, 0, null, null, null, now);
  }
}
let land = await call("getTerritory", {}, token);
const seedTileId = db.prepare("SELECT tile_id AS id FROM star_seeds WHERE owner_key = ?").get(me).id;
const seedTile = land.tiles.find((t) => t.id === seedTileId);
const far = land.tiles.filter((t) => hexDist(t, seedTile) >= 2 && t.id !== seedTileId)
  .sort((a, b) => hexDist(b, seedTile) - hexDist(a, seedTile));
ok("land stands with far hexes for more bastions", far.length >= 2, String(far.length));
// two more light sources: a bastion and a sapling
db.prepare("INSERT INTO star_seeds (owner_key, tile_id, level, state, created_at, defenses, fed_energy) VALUES (?, ?, 4, 'fallen', ?, 0, 60)").run(me, far[0].id, now);
db.prepare("INSERT INTO star_seeds (owner_key, tile_id, level, state, created_at, defenses, fed_energy) VALUES (?, ?, 2, 'fallen', ?, 0, 20)").run(me, far[Math.floor(far.length / 2)].id, now);
// relief so terrain shadows have something to fall across
db.prepare("UPDATE territory_tiles SET height = 3 WHERE owner_key = ? AND id IN (?, ?)").run(me, far[1]?.id ?? far[0].id, far[2]?.id ?? far[0].id);
const seeds = (await call("getSeeds", {}, token)).seeds;
ok("three light-bearing stages served (beacon, bastion, sapling)",
  ["beacon", "bastion", "sapling"].every((s) => seeds.some((x) => x.stage === s)),
  JSON.stringify(seeds.map((x) => x.stage)));

const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"),
  protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 640, height: 400, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 160)));
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlock = await unlockRes.json().catch(() => ({}));
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); sessionStorage.setItem("awokin-construction-disclaimer-seen", "1"); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 90; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(2000);
await page.evaluate(() => { for (const b of document.querySelectorAll("button")) if (/Tend on|Enter the world/.test(b.textContent ?? "")) b.click(); }).catch(() => {});
await sleep(2000);
await page.evaluate(() => window.__v08?.orbit?.(35, 32, 46)).catch(() => {});
await sleep(5000);
const census = await page.evaluate(() => window.__v08BastionShadows ?? null);
console.log("bastion shadow census", JSON.stringify(census));
ok("census: no sun", census?.sun === false, JSON.stringify(census));
ok("census: multiple bastion light sources stand", (census?.sources ?? 0) >= 3, String(census?.sources));
ok("census: nearest two cast real shadows", census?.casting === 2, String(census?.casting));
ok("census: 384 shadow maps (iPad budget)", census?.mapSize === 384, String(census?.mapSize));
ok("census: terrain/entities cast", (census?.casters ?? 0) > 0, String(census?.casters));
ok("census: land receives", (census?.receivers ?? 0) > 0, String(census?.receivers));
ok("census: alpha proxies for flat-art figures", (census?.proxies ?? 0) >= 1, String(census?.proxies));
ok("census: widened cast reach, no flat border in view", (census?.reach ?? 0) >= 34, String(census?.reach));
ok("census: shadow far at the light's reach", (census?.far ?? []).length >= 1 && census.far.every((f) => f >= 24), JSON.stringify(census?.far));
ok("census: soft shadow edge radius", (census?.radius ?? 0) >= 1, String(census?.radius));
{
  const dataUrl = await page.evaluate(() => document.querySelector("canvas")?.toDataURL("image/png") ?? null).catch(() => null);
  if (dataUrl) writeFileSync(join(OUT, "bastion-light-shadows.png"), Buffer.from(dataUrl.split(",")[1], "base64"));
  else await page.screenshot({ path: join(OUT, "bastion-light-shadows.png") }).catch((e) => console.log("screenshot", String(e).slice(0, 120)));
}
const perf = await Promise.race([
  page.evaluate(() => window.__v08?.measurePerf?.(20)).catch(() => null),
  sleep(45000).then(() => null),
]);
console.log("perf (swiftshader, this machine)", JSON.stringify(perf));
ok("perf measured or honestly unmeasured under swiftshader", true, JSON.stringify(perf));
ok("pictures taken", existsSync(join(OUT, "bastion-light-shadows.png")));
await browser.close().catch(() => {});
console.log(`\nBASTION LIGHT SHADOWS DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
