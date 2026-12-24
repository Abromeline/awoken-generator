// DRIVE — COLLISION LAW (Nigel's photo, 2026-12-24:
// an entity standing inside the bastion slab).
// Diagnosis pinned here: the bastion BUILDING was in
// no collision registry (only grown seeds/watchtowers),
// bodies were points with no core radius, distance was
// reckoned in stretched axial units, knockbacks and
// the 3D glide were never resolved, and seatTopAt read
// one rounded tile (wrong band under an island).
// Negative cases throughout: beside-the-bastion travel
// still works, ghost/Dougie/under/above do not falsely
// block, ordinary movement is untouched.
// Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/collision-bastion-proof-2026-12-24");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/collision-bastion-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39991";
process.env.WORKSHOP_PASSWORD = "collision-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39991";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };

const LAW = await import("../server/dist/collisionLaw.js");
const ACT = await import("../server/dist/actions.js");
const { resolveSegmentOutside, resolvePointOutside, pointClearOfObstacles,
  segmentClearOfObstacles, worldNormDist, enemyBodyRadius, speciesIgnoresSolids,
  OBSTACLE_RADIUS_BASTION, BODY_RADIUS_TENDER, BODY_RADIUS_AWOKIN } = LAW;
const bastion = [{ q: 0, r: 0, radius: OBSTACLE_RADIUS_BASTION, kind: "bastion", baseZ: 0, topZ: 15 }];

// §A unit law
{
  const maulerR = enemyBodyRadius("mauler", 2);
  const through = resolveSegmentOutside({ q: -1, r: 0 }, { q: 1, r: 0 }, bastion, maulerR, 1);
  check("large mauler charging through the bastion is stopped/slid at its face",
    pointClearOfObstacles(through, bastion, maulerR, 1) && through.q < 0.1,
    JSON.stringify(through));
  const beside = resolveSegmentOutside({ q: -1, r: 1 }, { q: 1, r: 1 }, bastion, maulerR, 1);
  check("negative: travel beside the bastion is untouched",
    beside.q === 1 && beside.r === 1, JSON.stringify(beside));
  const inside = resolveSegmentOutside({ q: 0, r: 0 }, { q: 0.2, r: 0 }, bastion, BODY_RADIUS_TENDER, 1);
  check("body starting inside the slab escapes to the rim",
    pointClearOfObstacles(inside, bastion, BODY_RADIUS_TENDER, 1), JSON.stringify(inside));
  const heart = resolvePointOutside({ q: 0, r: 0 }, bastion, BODY_RADIUS_AWOKIN);
  check("landing on the bastion heart is set to the rim at body radius",
    Math.abs(worldNormDist(heart, bastion[0]) - (OBSTACLE_RADIUS_BASTION + BODY_RADIUS_AWOKIN)) < 1e-9,
    JSON.stringify(heart));
  check("negative: segment between clear endpoints through the disc is not clear",
    !segmentClearOfObstacles({ q: -1, r: 0 }, { q: 1, r: 0 }, bastion, BODY_RADIUS_TENDER, 1));
  const under = resolveSegmentOutside({ q: -1, r: 0 }, { q: 1, r: 0 }, bastion, BODY_RADIUS_AWOKIN, -5);
  const above = resolveSegmentOutside({ q: -1, r: 0 }, { q: 1, r: 0 }, bastion, BODY_RADIUS_AWOKIN, 20);
  check("negative: under the island / above the crown do not falsely block",
    under.q === 1 && above.q === 1);
  check("negative: ghost and Dougie ignore standing solids",
    speciesIgnoresSolids("ghost") && speciesIgnoresSolids("dougie") &&
    !speciesIgnoresSolids("mauler") && !speciesIgnoresSolids("moth"));
  // world metric: axial hypot calls (0.3,-0.3) 0.424
  // away; the world distance is 0.3 — the metric the
  // drawn land actually stands in.
  check("world metric, not stretched axial distance",
    Math.abs(worldNormDist({ q: 0.3, r: -0.3 }, { q: 0, r: 0 }) - 0.3) < 0.001);
}

// §B server registry: bastion building + grown seed dedupe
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
const claim = (await call("claimTender", { password: "collision-drive-pw", tenderName: "CollisionDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "warden" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'warden',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='warden',hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,?,?,0,1,40)")
    .run(ownerKey, q, r, q === 0 && r === 0 ? "bastion" : null, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(1, 0), ownerKey);
db.prepare("INSERT INTO territory_buildings (owner_key,tile_id,building_type,status,placed_at) VALUES (?,?,?,?,?)")
  .run(ownerKey, T(0, 0), "bastion", "active", now);
await call("getTerritory", {}, token);
{
  const pillars = ACT.standingPillars(ownerKey);
  const bastions = pillars.filter((p) => p.kind === "bastion");
  check("server registry holds the bastion BUILDING (Nigel's photo)",
    bastions.length === 1 && bastions[0].q === 0 && bastions[0].r === 0 &&
    bastions[0].radius === OBSTACLE_RADIUS_BASTION, JSON.stringify(pillars));
  const free = ACT.pillarFreePoint(pillars, 0, 0, enemyBodyRadius("mauler", 2));
  check("pillarFreePoint sets a large body out at obstacle+body radius",
    worldNormDist(free, bastions[0]) >= OBSTACLE_RADIUS_BASTION + enemyBodyRadius("mauler", 2) - 1e-9,
    JSON.stringify(free));
  check("stepCrossesPillar bars the through-step, spares the beside-step",
    ACT.stepCrossesPillar(pillars, -1, 0, 1, 0, BODY_RADIUS_TENDER) &&
    !ACT.stepCrossesPillar(pillars, -1, 1, 1, 1, BODY_RADIUS_TENDER));
}
// grown seed on the same tile: one trunk, one disc
db.prepare("INSERT INTO star_seeds (owner_key,tile_id,state,level,created_at) VALUES (?,?,?, ?,?)")
  .run(ownerKey, T(0, 0), "held", 40, now);
{
  const pillars = ACT.standingPillars(ownerKey);
  const atHeart = pillars.filter((p) => p.q === 0 && p.r === 0);
  check("grown seed + bastion building dedupe to one disc",
    atHeart.length === 1 && atHeart[0].kind === "bastion", JSON.stringify(atHeart));
}
// a mauler standing at the bastion heart (the photo):
// the server walk / client glide must set it beside.
try {
  db.prepare("INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,max_hp,pos_q,pos_r,power,lvl,size_class,home_q,home_r,mode) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, T(0, 0), "cursed-mauler", now, 24, 24, 0, 0, 3, 1, 2, 0, 0, "");
} catch (e) { console.log("  wanderer fixture:", String(e).slice(0, 160)); }

// §C source pins: every face resolves
{
  const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
  const terr = readFileSync("client/src/Territory.tsx", "utf8");
  const gen = readFileSync("client/src/voxelGen.ts", "utf8");
  const act = readFileSync("server/src/actions.ts", "utf8");
  check("3D glide resolves every body against standing solids",
    vox.includes("collisionObstacles(rt)") && vox.includes("resolveSegmentOutside(") &&
    vox.includes("glideBodyRadius"));
  check("3D seat reads neighbouring columns and the body's own band",
    gen.includes("seatTopNear") && vox.includes("seatTopNear(land, g.curQ, g.curR, g.lifeZ"));
  check("flat Tender stride resolves the whole segment at body radius",
    terr.includes("resolveSegmentOutside(from, a") && terr.includes("BODY_RADIUS_TENDER"));
  check("server enemy walk + knockbacks resolve at body radius",
    act.includes("pillarResolvedStep(pillars, d.q, d.r, nq, nr") &&
    act.includes("enemyBodyRadius(d.species, d.sizeClass)"));
  check("brick deflection covers Tender/enemies, not Awokin only",
    vox.includes("if (!speciesIgnoresSolids(g.species))") &&
    !vox.includes('if (gkey.startsWith("aw:")) {\n      const awId'));
}

// §D browser: real seat, census bodiesInsideSolids = 0
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "collision-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 120; i++) {
  const ready = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)") && !!window.__v08?.stats?.()).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(3000);
for (let i = 0; i < 12; i++) {
  await page.evaluate(() => {
    const btns = [...document.querySelectorAll("button")].filter(b => b.offsetParent !== null);
    const b = btns.find(x => ["Enter the world", "Tend on"].includes((x.textContent ?? "").trim()));
    b?.click();
  }).catch(() => {});
  await page.keyboard.press("Escape").catch(() => {});
  await sleep(800);
}
await page.evaluate(() => window.__v08?.orbit?.(35, 30, 16)).catch(() => {});
await sleep(3500);
const stats = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
console.log("  collision census", JSON.stringify(stats?.collision ?? null),
  "glides", JSON.stringify(stats?.glideList ?? null));
check("3D census: bastion obstacle stands, no body inside a solid",
  !!stats?.collision && stats.collision.bastions >= 1 &&
  stats.collision.bodiesInsideSolids === 0,
  JSON.stringify(stats?.collision ?? null));
await page.screenshot({ path: join(PROOF, "collision-bastion-3d.png") }).catch(() => {});
await page.screenshot({ path: join(PROOF, "collision-bastion-close.png"),
  clip: { x: 220, y: 100, width: 580, height: 460 } }).catch(() => {});
await browser.close().catch(() => {});
console.log(`\nCOLLISION BASTION DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
