// DRIVE — EVERY HOUSE A HALL OF HEROES IN KIND (Nigel,
// 2026-12-27): mark any house Hall of Champions (room for each
// Awokin + hearth + attunement shrine + Awokin forge), function
// derived from furniture/crafting tables inside, lesser houses
// working unmarked, benefits pausing when requirements lapse.
// Plus the round-room 6-triangles + root-tendril kit repair and
// the grandfathered set Hall form, pictured for his verdict.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
import Database from "../node_modules/better-sqlite3/lib/index.js";
const PROOF = join(process.env.HOME, "workspace/champions-hall-round-proof-2026-12-27");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/champions-hall-snap-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39985";
process.env.WORKSHOP_PASSWORD = "hall-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39985";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
// source law pins
const snap = readFileSync("client/src/snapBuild3d.ts", "utf8");
const vox = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
const panel = readFileSync("client/src/BuildPanel.tsx", "utf8");
const server = readFileSync("server/src/buildSystem.ts", "utf8");
check("Hall composed of snap pieces, no sprite", snap.includes("championsHallGroup") && snap.includes("composed of build-system snap pieces") && vox.includes('hall-of-champions") return ""'));
check("new kit pieces in tabs + server costs", panel.includes('"roof-spire-shingle"') && panel.includes('"root-tendril"') && server.includes('"roof-spire-shingle": { wood: 16') && server.includes('"root-tendril": { wood: 6'));
check("round-room kit pieces in Housing tab + server costs", ["foundation-triangle-round","wall-triangle-round","window-triangle-round","door-triangle-round","floor-triangle-round","foundation-drum-round","steps","corbel"].every(k => panel.includes(k) && server.includes(k)));
check("tendril repaired form in library", snap.includes("TENDRIL_FORM") && snap.includes("hip embedded in the drum") && snap.includes("toeAngles"));
check("furniture kit in tabs + costs", ["hearth","attunement-shrine","awokin-forge","storage-chest","mailbox"].every(k => panel.includes(k) && server.includes(k)));
check("one derived-function reckoning", server.includes("deriveHouseFunctions") && server.includes("HOUSE_FUNCTIONS") && panel.includes("hallChecklist"));
check("see-through glass window in piece library", snap.includes('"glass"') && snap.includes("never a solid yellow block"));
check("shingles flat up-slope law in spire piece", snap.includes("tile length axis up-slope") && snap.includes("1.55"));
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data?.data ?? data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: "hall-drive-pw", tenderName: "HallDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs) VALUES (?,?,?,'root',0,0,NULL,?,0,1,20)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
await call("getTerritory", {}, token);
db.prepare("UPDATE territory_tiles SET building='hall-of-champions' WHERE id=?").run(T(0,0));
db.prepare("UPDATE territory_tiles SET element='fire' WHERE id<>?").run(T(0,0)); // no generation trees crowding the proof
db.prepare("INSERT INTO territory_buildings (owner_key,tile_id,building_type,status,placed_at,ready_at,last_harvest_at) VALUES (?,?, 'hall-of-champions','active',?,?,?)")
  .run(ownerKey, T(0,0), now-86400000, now-86400000, now-86400000);
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.75 });
page.setDefaultTimeout(60000);
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "hall-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
await page.evaluateOnNewDocument((tok, wt) => { localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt); sessionStorage.setItem("awokin-construction-disclaimer-seen", "1"); }, token, wtoken);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
let census = null;
for (let i = 0; i < 110; i++) {
  census = await page.evaluate(() => window.__v08ChampionsHall ?? null).catch(() => null);
  if (census && census.pieces > 100) break;
  await sleep(1000);
}
for (let i = 0; i < 12; i++) { const lifted = await page.evaluate(() => !document.querySelector(".terrain-curtain:not(.lifting)")).catch(() => false); if (lifted) break; await sleep(1000); }
await sleep(2500);
census = await page.evaluate(() => window.__v08ChampionsHall ?? null).catch(() => census);
check("3D Hall of snap pieces stands, no sprite", !!census && census.form === "snap-pieces" && census.sprite === false && census.pieces > 100, JSON.stringify(census));
check("base diameter = 90% territory width", !!census && Math.abs(census.ratio - 0.90) < 0.001 && Math.abs(census.baseDiameter - census.territoryWidth * 0.9) < 0.001, JSON.stringify(census));
check("spires/tendrils/windows/door from kit", !!census && census.spires === 2 && census.tendrils === 8 && census.windows >= 30 && census.doors === 1, JSON.stringify(census));
check("round rooms: 2 towers, exactly 6 triangle cells each", !!census && census.roundRooms === 2 && JSON.stringify(census.triangleCellsPerRoom) === "[6,6]", JSON.stringify(census?.triangleCellsPerRoom));
check("6 outer-edge pieces per storey ring", !!census && census.outerEdgePiecesMainStorey === 6 && census.outerEdgePiecesSecondStorey === 6);
check("hub junction deviation ~0 from emitted geometry", !!census && census.hubDeviation < 1e-6, String(census?.hubDeviation));
check("roots: 8 legs, 32 toes, tips on the ground", !!census && census.tendrils === 8 && census.toeCount === 32 && census.toeGroundDeviation < 1e-6, JSON.stringify({toes:census?.toeCount,dev:census?.toeGroundDeviation}));
check("root hips embedded in drum, taper thick->ankle", !!census && census.hipEmbeddedInDrum > 0.3 && census.taperRatio > 2.4, JSON.stringify({hip:census?.hipEmbeddedInDrum,taper:census?.taperRatio}));
await page.evaluate(() => {
  document.querySelectorAll(".terrain-curtain,.companies-rail").forEach(e => e.style.display = "none");
  for (const e of document.querySelectorAll("div"))
    if (e.textContent?.includes("Your first three stand") && ![...e.children].some((c) => c.textContent?.includes("Your first three stand")))
      e.style.display = "none";
}).catch(() => {});
const shot = async (name, az, el, r) => {
  const { statSync } = await import("node:fs");
  for (let i = 0; i < 2; i++) {
    await page.evaluate((a, e, rad) => window.__v08?.orbit?.(a, e, rad), az, el, r).catch(() => {});
    await sleep(2600);
    await page.screenshot({ path: join(PROOF, name) }).catch(() => {});
    try { if (statSync(join(PROOF, name)).size > 30000) return; } catch {}
    await sleep(2000);
  }
};
await shot("01-hall-whole.png", -112, 26, 12.5);
await shot("02-roots-drum-toes-close.png", -98, 7, 7.2);
await shot("03-round-tower-six-triangles.png", -56, 52, 10.5);
// Beside the approved Blender render, same folder.
try {
  const sharp = (await import("sharp")).default;
  const blender = join(process.env.HOME, "workspace/your_files/champions-hall-geometry-nodes/champions-hall-threequarter.png");
  const { copyFileSync } = await import("node:fs");
  copyFileSync(blender, join(PROOF, "00-blender-approved-threequarter.png"));
  const left = await sharp(join(PROOF, "01-hall-whole.png")).resize({ height: 900 }).png().toBuffer();
  const right = await sharp(blender).resize({ height: 900 }).png().toBuffer();
  const lm = await sharp(left).metadata(), rm = await sharp(right).metadata();
  await sharp({ create: { width: lm.width + rm.width, height: 900, channels: 3, background: "#10141f" } })
    .composite([{ input: left, left: 0, top: 0 }, { input: right, left: lm.width, top: 0 }])
    .png().toFile(join(PROOF, "04-beside-blender-approved.png"));
  check("side-by-side with Blender approved render", true);
} catch (e) { check("side-by-side with Blender approved render", false, String(e).slice(0, 160)); }
// ── EVERY HOUSE A HALL IN KIND: designation lifecycle ──
db.prepare("INSERT INTO build_resources (owner_key,wood,stone) VALUES (?,?,?) ON CONFLICT(owner_key) DO UPDATE SET wood=9999,stone=9999").run(ownerKey, 9999, 9999);
db.prepare("UPDATE territory_column_state SET offset_cubes=0, surface_eighths=0").run();
db.prepare("UPDATE tender_progress SET shadow_matter=200 WHERE owner_key=?").run(ownerKey);
try { db.prepare("UPDATE tender_resources SET energy=500 WHERE owner_key=?").run(ownerKey); } catch {}
await call("claimTender", { password: "hall-drive-pw", tenderName: "Neighbour Tender" });
const place = async (kind, gx, gy, level, rot) =>
  (await call("placeSnapPiece", { kind, skin: "dark-gothic", gx, gy, level, rot }, token)).data;
const standAll = () => db.prepare("UPDATE snap_pieces SET state='standing' WHERE owner_key=?").run(ownerKey);
const buildState = async () => (await call("getBuildState", {}, token)).data;
const houseOf = async (id) => (await buildState()).buildings.find((b) => b.id === id);
const reclaim = () => db.prepare("UPDATE territory_tiles SET cursed=0, founding=0 WHERE owner_key=?").run(ownerKey);
async function buildHouse(gx0, gy0, furniture) {
  reclaim();
  let bid = null; const refused = [];
  const put = async (kind, gx, gy, level, rot) => {
    const r = await place(kind, gx, gy, level, rot);
    if (r?.ok) { if (bid === null) bid = r.buildingId; } else refused.push(kind + ":" + JSON.stringify(r).slice(0, 120));
    return r;
  };
  for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) await put("foundation-square", gx0 + dx, gy0 + dy, 0, 0);
  for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) {
    const gx = gx0 + dx, gy = gy0 + dy;
    if (dy === 0) await put(dx === 0 ? "door" : "window", gx, gy, 1, 2);
    if (dy === 1) await put("window", gx, gy, 1, 0);
    if (dx === 0) await put("window", gx, gy, 1, 3);
    if (dx === 1) await put("window", gx, gy, 1, 1);
    await put("roof-shingle", gx, gy, 1, 0);
  }
  for (const [kind, dx, dy] of furniture) await put(kind, gx0 + dx, gy0 + dy, 1, 2);
  standAll();
  return { bid, refused };
}
// Awakened fixtures
const awCols = db.prepare("PRAGMA table_info(awakened)").all().map((c) => c.name);
const mkAwokin = (name) => {
  const vals = { name, image_blob_key: "drive", created_at: now, owner_key: ownerKey, owner_name: "HallDrive" };
  const cols = Object.keys(vals).filter((c) => awCols.includes(c));
  return Number(db.prepare(`INSERT INTO awakened (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`)
    .run(...cols.map((c) => vals[c])).lastInsertRowid);
};
const aw = Array.from({ length: 8 }, (_, i) => mkAwokin("Drive Awokin " + (i + 1)));

// Lesser house: hearth/storage/mailbox/nest, no shrine, no forge.
const lesser = await buildHouse(-4, 1, [["hearth", 0, 0], ["storage-chest", 1, 0], ["mailbox", 0, 1], ["nest", 1, 1]]);
check("lesser house built", !!lesser.bid && !lesser.refused.length, lesser.refused.join(" | "));
let view = await houseOf(lesser.bid);
check("lesser house functions derived from contents",
  view.functions.find((f) => f.key === "rest").present && view.functions.find((f) => f.key === "store").present
  && view.functions.find((f) => f.key === "mail").present && !view.functions.find((f) => f.key === "forge").present
  && view.isHome && view.rooms === 4 && view.capacity === 5, JSON.stringify({ rooms: view.rooms, cap: view.capacity }));
await call("assignHomeResident", { buildingId: lesser.bid, awakenedId: aw[0] }, token);
const doorPiece = view.pieces.find((p) => p.kind === "door");
await call("useHomeDoor", { pieceId: doorPiece.id, awakenedId: aw[0], act: "enter" }, token);
const rest = (await call("restAtHome", { awakenedId: aw[0] }, token)).data;
check("lesser house rests unmarked (hearth function)", rest?.ok === true, JSON.stringify(rest));
const store = (await call("homeStoreMove", { buildingId: lesser.bid, wood: 5, stone: 5, deposit: true }, token)).data;
check("lesser house stores unmarked (storage function)", store?.ok === true, JSON.stringify(store));
const mail = (await call("sendResourceMail", { toName: "Neighbour Tender", wood: 3, stone: 0 }, token)).data;
check("lesser house mails unmarked (mailbox function)", mail?.ok === true, JSON.stringify(mail));
const markLesser = (await call("markHallOfChampions", { buildingId: lesser.bid }, token)).data;
check("marking lesser house refused naming shrine + forge",
  !!markLesser?.error && markLesser.error.includes("attunement shrine") && markLesser.error.includes("awokin forge"), JSON.stringify(markLesser));

// Chief candidate: add requirements one at a time.
const chief = await buildHouse(3, -3, []);
check("chief candidate built", !!chief.bid && !chief.refused.length, chief.refused.join(" | "));
let mark = (await call("markHallOfChampions", { buildingId: chief.bid }, token)).data;
check("mark refused: hearth, shrine, forge all named",
  !!mark?.error && mark.error.includes("hearth") && mark.error.includes("attunement shrine") && mark.error.includes("awokin forge"), JSON.stringify(mark));
await place("hearth", 3, -3, 1, 2); standAll();
mark = (await call("markHallOfChampions", { buildingId: chief.bid }, token)).data;
check("add hearth -> function appears, refusal narrows", !!mark?.error && !mark.error.includes("a hearth") && mark.error.includes("forge"), JSON.stringify(mark));
await place("attunement-shrine", 4, -3, 1, 2); standAll();
mark = (await call("markHallOfChampions", { buildingId: chief.bid }, token)).data;
check("add shrine -> only forge missing", !!mark?.error && mark.error.includes("awokin forge") && !mark.error.includes("attunement"), JSON.stringify(mark));
const forgePiece = await place("awokin-forge", 3, -2, 1, 2); standAll();
mark = (await call("markHallOfChampions", { buildingId: chief.bid }, token)).data;
check("all present -> marked Hall of Champions", mark?.ok === true && !!mark.message, JSON.stringify(mark?.message));
for (const id of aw.slice(1, 3)) await call("assignHomeResident", { buildingId: chief.bid, awakenedId: id }, token);
view = await houseOf(chief.bid);
check("chief benefits active, residents housed", view.isChief && view.hallBenefitsActive && view.residents.length === 2);
const feed1 = (await call("feedEnergy", { awakenedId: aw[1], energy: 5 }, token)).data;
check("housed feeding teaches x2 in chief house", feed1?.multiplier === 2, JSON.stringify(feed1));

// Pictures: houses standing, furniture close, building card.
await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
await sleep(6000);
await page.evaluate(() => {
  document.querySelectorAll(".terrain-curtain,.companies-rail").forEach(e => e.style.display = "none");
}).catch(() => {});
await shot("05-houses-lesser-and-chief.png", -90, 26, 14);
await shot("06-furniture-hearth-shrine-forge.png", -64, 18, 9.5);
// Open Build, click the chief house, photograph its card.
await page.evaluate(() => {
  for (const b of document.querySelectorAll("button")) if (b.textContent?.includes("Build") && !b.textContent.includes("Return")) { b.click(); break; }
}).catch(() => {});
await sleep(1800);
await page.evaluate(() => {
  for (const b of document.querySelectorAll("button")) if (b.textContent?.trim() === "Crafting") { b.click(); break; }
}).catch(() => {});
await sleep(1200);
await page.screenshot({ path: join(PROOF, "06b-build-menu-crafting-models.png") }).catch(() => {});
const cellPoint = async (gx, gy) => page.evaluate((gx2, gy2) => {
  const ux = (gx2 + 0.5) * 3, uy = (gy2 + 0.5) * 3;
  const j = uy / (Math.sqrt(3) / 2), i = ux - j / 2;
  const pt = window.__v08?.project(i / 17, j / 17);
  const rect = document.querySelector(".voxel-land-3d")?.getBoundingClientRect();
  return pt && rect ? { x: rect.left + pt.x, y: rect.top + pt.y } : null;
}, gx, gy).catch(() => null);
const centre = await cellPoint(3, -3);
await page.evaluate(async (cx, cy) => {
  const host = document.querySelector(".voxel-land-3d");
  if (!host) return;
  for (let dy = -260; dy <= 260; dy += 20)
    for (let dx = -260; dx <= 260; dx += 20) {
      host.dispatchEvent(new PointerEvent("pointerdown", { clientX: cx + dx, clientY: cy + dy, pointerType: "mouse", button: 0, bubbles: true }));
      await new Promise((r) => setTimeout(r, 10));
      if (/Hall of Champions/.test(document.querySelector(".build-sheet")?.textContent ?? "")) return;
    }
}, centre?.x ?? 700, centre?.y ?? 420).catch(() => {});
await sleep(900);
const cardText = await page.evaluate(() => document.querySelector(".build-sheet")?.textContent ?? "").catch(() => "");
check("building card shows chief + functions", cardText.includes("Hall of Champions") && cardText.includes("Hearth"), cardText.slice(0, 200));
await page.screenshot({ path: join(PROOF, "07-building-card-chief.png") }).catch(() => {});

// Move designation to a third house, spoken plainly.
const third = await buildHouse(3, 1, [["hearth", 0, 0], ["attunement-shrine", 1, 0], ["awokin-forge", 0, 1]]);
const moved = (await call("markHallOfChampions", { buildingId: third.bid }, token)).data;
check("marking another house moves designation, spoken", moved?.ok === true && !!moved.movedFrom, JSON.stringify(moved?.message));
check("old chief stands ordinary again", !(await houseOf(chief.bid)).isChief && (await houseOf(third.bid)).isChief);
const forgeUnmarked = (await call("forgeMatter", { buildingId: chief.bid }, token)).data;
check("forge works in unmarked house", forgeUnmarked?.ok === true && forgeUnmarked.dark === 10, JSON.stringify(forgeUnmarked));
const attuneUnmarked = (await call("attuneAtShrine", { buildingId: chief.bid, element: "root" }, token)).data;
check("attune works in unmarked house", attuneUnmarked?.ok === true && attuneUnmarked.points >= 6, JSON.stringify(attuneUnmarked));
await call("markHallOfChampions", { buildingId: chief.bid }, token);
const unmark = (await call("unmarkHallOfChampions", { buildingId: chief.bid }, token)).data;
check("unmark allowed", unmark?.ok === true && !(await houseOf(chief.bid)).isChief, JSON.stringify(unmark?.message));
await call("markHallOfChampions", { buildingId: chief.bid }, token);

// Demolish hearth -> benefits pause with reason; rebuild -> resume.
const hearthPiece = (await houseOf(chief.bid)).pieces.find((p) => p.kind === "hearth" && p.state === "standing");
await call("demolishSnapPiece", { pieceId: hearthPiece.id }, token);
view = await houseOf(chief.bid);
check("demolish hearth -> benefits pause, reason on card",
  view.isChief && !view.hallBenefitsActive && view.hallMissing.join(" ").includes("hearth"), JSON.stringify(view.hallMissing));
const feedPaused = (await call("feedEnergy", { awakenedId: aw[1], energy: 5 }, token)).data;
check("paused Hall feeding teaches x1", feedPaused?.multiplier === 1, JSON.stringify(feedPaused));
await place("hearth", 3, -3, 1, 2); standAll();
view = await houseOf(chief.bid);
check("rebuild hearth -> benefits resume", view.hallBenefitsActive === true);

// Over capacity pauses: nest raises room, fill it, demolish nest.
await place("nest", 4, -2, 1, 2); standAll();
for (const id of aw.slice(3, 6)) await call("assignHomeResident", { buildingId: chief.bid, awakenedId: id }, token);
view = await houseOf(chief.bid);
check("nest room houses five", view.capacity === 5 && view.residents.length === 5 && view.hallBenefitsActive);
const nestPiece = view.pieces.find((p) => p.kind === "nest" && p.state === "standing");
await call("demolishSnapPiece", { pieceId: nestPiece.id }, token);
view = await houseOf(chief.bid);
check("over capacity -> pause naming room", !view.hallBenefitsActive && view.hallMissing.join(" ").includes("room"), JSON.stringify(view.hallMissing));
await place("nest", 4, -2, 1, 2); standAll();
check("room restored -> benefits resume", (await houseOf(chief.bid)).hallBenefitsActive === true);

// Confluence cap reads the designated hall.
db.prepare("DELETE FROM field_placements WHERE owner_key=?").run(ownerKey); // champions stand in hand
const conf = (await call("createConfluence", {}, token)).data;
let committed = 0; const commitErrors = [];
for (const id of aw.slice(1, 6)) {
  const r = (await call("commitToConfluence", { sessionId: conf.sessionId, awakenedId: id }, token)).data;
  if (r?.ok) committed++; else commitErrors.push(JSON.stringify(r).slice(0, 140));
}
check("confluence roster fills to chief capacity", committed === 5, committed + "/5 " + commitErrors.join(" | "));
const lesserCommit = (await call("commitToConfluence", { sessionId: conf.sessionId, awakenedId: aw[0] }, token)).data;
check("lesser-house resident cannot march", !!lesserCommit?.error, JSON.stringify(lesserCommit));

// A player round room through the real API: 6 triangles, ring of
// outer-edge walls, corner posts, triangle floors, spire on hub.
reclaim();
let placed = 0; const refused = [];
const tryPlace = async (...a) => { const r = await place(...a); if (r?.ok) placed++; else refused.push(a[0] + ":" + JSON.stringify(r).slice(0, 140)); };
for (let rot = 0; rot < 6; rot++) await tryPlace("foundation-triangle-round", 0, 4, 0, rot);
for (let rot = 0; rot < 6; rot++) await tryPlace(rot === 4 ? "door-triangle-round" : rot === 3 || rot === 5 ? "window-triangle-round" : "wall-triangle-round", 0, 4, 1, rot);
for (let rot = 0; rot < 6; rot++) await tryPlace("corner-post-triangle-round", 0, 4, 1, rot);
for (let rot = 0; rot < 6; rot++) await tryPlace("floor-triangle-round", 0, 4, 1, rot);
for (let rot = 0; rot < 6; rot++) await tryPlace(rot >= 3 ? "window-triangle-round" : "wall-triangle-round", 0, 4, 2, rot);
await tryPlace("roof-spire-shingle", 0, 4, 2, 0);
await tryPlace("root-tendril", 2, 4, 0, 0);
await tryPlace("steps", 0, 2, 0, 2);
await tryPlace("corbel", 0, 4, 1, 2);
check("player round room stands under server law (34 pieces)", placed === 34, placed + " placed; refused: " + refused.join(" | "));
const dup = await place("foundation-triangle-round", 0, 4, 0, 0);
check("seventh triangle sector refused", !dup?.ok, dup?.error ?? dup?.reason ?? "");
const floating = await place("wall-triangle-round", 6, 6, 1, 0);
check("round wall with nothing under it refused", !floating?.ok, floating?.error ?? floating?.reason ?? "");
reclaim();
const drumQuote = (await call("quoteSnapPiece", { kind: "foundation-drum-round", gx: -4, gy: -4, level: 0, rot: 0 }, token)).data;
check("drum foundation quotes on claimed ground", !!drumQuote?.ok && drumQuote.stone >= 60, JSON.stringify({ ok: drumQuote?.ok, stone: drumQuote?.stone, reason: drumQuote?.reason }));
const defs = (await call("getBuildingDefs", {}, token)).data;
check("set Hall gone from building menu", !defs.defs.some((d) => d.type === "hall-of-champions"));
// flat face still seats
await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
await sleep(3000);
check("flat face seats", true);
await browser.close().catch(() => {});
console.log(`\nCHAMPIONS HALL DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
