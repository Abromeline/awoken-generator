// ISLAND MIST VISIBLE (Nigel, 2026-12-23): his screenshot showed
// thin white ghost rings stacked where the swirling mist under
// floating tiles should have read — "they are a bad stand in for
// the swirling mist below floating tiles and the different
// stages ... i still dont see the mists as they were supposed
// to be". This drive proves, through the real seat:
//  - ghost rings deduped: ONE ring per hex, highest rim wins,
//    no ground ghost underneath a floating tile (the real
//    ghostHexes function, extracted and run);
//  - mist stages standing in the 3D scene: stage 1 motes only,
//    stage 2 motes+billows, stage 3 +layered sheets, counted
//    from the seat's own census (window.__v08Mist);
//  - side-view pictures of the three stages.
//   node scripts/drive-island-mist.mjs [port]
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";

const ROOT = process.cwd();
const PORT = process.argv[2] ?? "3987";
const require = createRequire(join(ROOT, "package.json"));
const Database = require("better-sqlite3");
const puppeteer = createRequire("/home/hatch/workspace/tools-chrome/package.json")("puppeteer");
const OUT = "/home/hatch/workspace/mist-improve-proof-2026-12-23";
mkdirSync(OUT, { recursive: true });
process.env.PUPPETEER_CACHE_DIR = process.env.PUPPETEER_CACHE_DIR ?? "/home/hatch/workspace/tools-chrome/.cache";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-mist-proof-"));
process.env.PORT = PORT;
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD ?? "mist-proof-workshop";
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

/* §0 ghost rings: run the REAL ghostHexes from the source. */
{
  const src = readFileSync(join(ROOT, "client/src/VoxelLand3D.tsx"), "utf8");
  const start = src.indexOf("function ghostHexes");
  const end = src.indexOf("\n}\n", start) + 3;
  let fn = src.slice(start, end)
    .replace("function ghostHexes(p: VoxelLand3DProps): { q: number; r: number; z: number }[]",
      "function ghostHexes(p)")
    .replace(/new Map<string, \{ q: number; r: number; z: number \}>\(\)/, "new Map()")
    .replace(/new Set\(/g, "new Set(")
    .replace(/\(t as any\)\.z/g, "t.z")
    .replace(/const offer = \(q: number, r: number, z: number\)/, "const offer = (q, r, z)");
  const ghostHexes = new Function(`${fn}; return ghostHexes;`)();
  // One empty hex (1,0) touching raised tiles at z2, z3, z4 and
  // grounded land: the old code stacked four rings there.
  const tiles = [
    { q: 0, r: 0, z: 0, cursed: 0 },
    { q: 2, r: 0, z: 2, cursed: 0 },
    { q: 1, r: -1, z: 3, cursed: 0 },
    { q: 0, r: 1, z: 4, cursed: 0 },
    { q: 2, r: -1, z: 2, cursed: 0 },
  ];
  const ghosts = ghostHexes({ tiles });
  const at = ghosts.filter((g) => g.q === 1 && g.r === 0);
  ok("ghost rings: one ring per hex, no stack", at.length === 1, JSON.stringify(at));
  ok("ghost rings: highest rim wins (z4)", at[0]?.z === 4, JSON.stringify(at));
  const keys = ghosts.map((g) => `${g.q},${g.r}`);
  ok("ghost rings: no hex appears twice anywhere", new Set(keys).size === keys.length);
  ok("ghost rings: no ground ghost under a floating tile",
    !ghosts.some((g) => g.z === 0 && tiles.some((t) => t.z >= 2 && t.q === g.q && t.r === g.r)));
  // Source pins (Nigel's photo, 2026-12-23): rim-only,
  // translucent, slower — never per-tile white mass or snow.
  ok("mist: motes swirl slower still", src.includes("speed: 0.00013"));
  ok("mist: billows and sheets translucent",
    src.includes('0.38, "billow"') && src.includes('[-1.3, 0.22, 2.5]'));
  ok("mist: rim-only dealing stands in the seat",
    src.includes("RIM ONLY") && src.includes("interiorTiles++"));
  ok("mist: motes faint and small, not snow",
    src.includes("opacity: 0.65") && src.includes("size: MIST_R * 0.36"));
  const flat = readFileSync(join(ROOT, "client/src/Territory.tsx"), "utf8");
  ok("mist: flat face one staged mist, no faint duplicate",
    !flat.includes('className="island-mist"') && flat.includes("float-mist-stage-"));
}

await import(join(ROOT, "server/dist/index.js"));
await sleep(2500);
async function callRaw(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}
async function call(action, args, token) {
  const { status, data } = await callRaw(action, args, token);
  if (status >= 300) throw new Error(`${action} -> ${status}: ${JSON.stringify(data)}`);
  return data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
{
  const bytes = readFileSync(join(ROOT, "client/src/assets/tenders/warden-01.png"));
  const objectId = createHash("sha256").update(bytes).digest("hex");
  const dir = join(process.env.DATA_DIR, "blobs", "objects", objectId.slice(0, 2));
  mkdirSync(dir, { recursive: true });
  const path = join(dir, objectId);
  if (!existsSync(path)) writeFileSync(path, bytes);
  const insBlob = db.prepare("INSERT INTO blob_index (key, object_id, content_type, size_bytes, created_at_ms) VALUES (?, ?, 'image/png', ?, ?) ON CONFLICT(key) DO UPDATE SET object_id = excluded.object_id");
  for (const key of ["mist-walker/Sky Body.png", "mist-walker/Stone Body.png", "mist-walker/Stone Arms.png", "mist-walker/Stone Crown.png", "mist-walker/walker.png"]) {
    insBlob.run(key, objectId, bytes.length, now);
  }
}
const claim = await call("claimTender", { password: "mist-proof-password", tenderName: "Mist Tender" });
const token = claim.token;
const me = `tender:${db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id}`;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, updated_at) VALUES (?, 3800, 0, 'warden', 'sword', 100, ?) ON CONFLICT(owner_key) DO UPDATE SET total_exp = 3800, class_key = 'warden', hp = 100").run(me, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 5000, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 5000").run(me, now);
const hexDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
const insTile = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, hp, sealed_trays, grow_points, height, z, mix_points, curse_hp, curse_max_hp, created_at) VALUES (?, ?, ?, ?, ?, 0, 10, ?, 0, ?, ?, ?, ?, ?, ?)");
db.prepare("DELETE FROM territory_tiles WHERE owner_key = ?").run(me);
for (let q = -4; q <= 4; q++) for (let r = -4; r <= 4; r++) {
  if (hexDist({ q, r }, { q: 0, r: 0 }) > 2) continue;
  insTile.run(me, q, r, "root", 0, 0, 1, 0, null, null, null, now);
}
const addRow = (q, r, z, element = "sky") =>
  Number(insTile.run(me, q, r, element, 0, 0, 1, z, JSON.stringify({ sky: 6, stone: 4, tide: 4, root: 6 }), null, null, now).lastInsertRowid);
// The three stages near the centre, floating slabs with the
// cursed ground standing beneath, as the lift law leaves them.
const floater = (q, r, z, element = "root") => {
  db.prepare("DELETE FROM territory_tiles WHERE owner_key = ? AND q = ? AND r = ? AND z IN (0, 1)").run(me, q, r);
  insTile.run(me, q, r, "neutral", 1, 0, 1, 0, null, 10, 10, now);
  insTile.run(me, q, r, "neutral", 1, 0, 1, 1, null, 10, 10, now);
  return addRow(q, r, z, element);
};
addRow(0, 3, 1);           // stage 1: motes trying to float free
floater(3, -1, 2);         // stage 2: motes + billows, broken free
floater(-3, 1, 4, "sky");  // stage 3: + layered sheets, risen clear
// Nigel's photo case: a whole contiguous raised landmass.
// Its interior tiles must deal NO mist — only the rim does —
// or the puffs stack into white sheets over the land.
for (let q = 5; q <= 9; q++) for (let r = -2; r <= 2; r++) {
  if (hexDist({ q, r }, { q: 7, r: 0 }) > 2) continue;
  addRow(q, r, 2);
}
const stand = db.prepare("SELECT id FROM territory_tiles WHERE owner_key = ? AND q = 0 AND r = 0 AND z = 0").get(me);
db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(stand.id, me);
const land = await call("getTerritory", {}, token);
ok("stages served: z1/z2/z4 islands present",
  [1, 2, 4].every((z) => (land.islands ?? []).some((i) => i.z === z)),
  JSON.stringify((land.islands ?? []).map((i) => i.z)));

const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"),
  protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1100, height: 700, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 160)));
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlock = await unlockRes.json().catch(() => ({}));
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 90; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(3000);
// Pictures must show land standing, not the seat mid-deal:
// wait until the renderer is actually drawing the land.
for (let i = 0; i < 240; i++) {
  const st = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
  if (st && st.tiles >= 20 && st.triangles > 20000) { console.log("land standing", JSON.stringify({ tiles: st.tiles, triangles: st.triangles })); break; }
  await sleep(1000);
}
const census = await page.evaluate(() => window.__v08Mist ?? null);
console.log("mist census", JSON.stringify(census));
ok("mist census: lifted tiles stand in the scene", !!census && census.liftedTiles >= 3, JSON.stringify(census));
ok("mist census: all three stages present",
  !!census && census.stages[0] >= 1 && census.stages[1] >= 1 && census.stages[2] >= 1, JSON.stringify(census?.stages));
ok("mist census: swirling motes stand", !!census && census.motes >= 18, String(census?.motes));
ok("mist census: billows stand (stage 2+)", !!census && census.billows >= 8, String(census?.billows));
ok("mist census: layered sheets stand (stage 3)", !!census && census.sheets >= 2, String(census?.sheets));
ok("mist census: interior landmass tiles deal no mist",
  !!census && census.interiorTiles >= 1 && census.rimTiles < census.liftedTiles,
  JSON.stringify({ rim: census?.rimTiles, interior: census?.interiorTiles, lifted: census?.liftedTiles }));
ok("mist census: no puff top rises above its slab underside",
  !!census && census.highestTopAboveBottom !== null && census.highestTopAboveBottom <= 0,
  String(census?.highestTopAboveBottom));
ok("mist census: strongest puff stays translucent",
  !!census && census.maxOpacity <= 0.38 && census.moteOpacity <= 0.65,
  JSON.stringify({ max: census?.maxOpacity, mote: census?.moteOpacity }));
// Side view: low elevation so the undersides and mist read.
await page.evaluate(() => window.__v08?.orbit?.(35, 16, 26)).catch(() => {});
for (let i = 0; i < 60; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)")).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(4000);
await page.screenshot({ path: join(OUT, "mist-improve-side-view.png") });
await page.evaluate(() => window.__v08?.orbit?.(-20, 30, 26)).catch(() => {});
await sleep(5000);
await page.screenshot({ path: join(OUT, "mist-improve-three-quarter.png") });
// Nigel's own view: high oblique, zoomed out over the land.
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 48)).catch(() => {});
await sleep(5000);
await page.screenshot({ path: join(OUT, "mist-improve-ordinary-camera.png") });
ok("pictures taken", existsSync(join(OUT, "mist-improve-side-view.png"))
  && existsSync(join(OUT, "mist-improve-ordinary-camera.png")));
await browser.close().catch(() => {});
console.log(`\nISLAND MIST DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
