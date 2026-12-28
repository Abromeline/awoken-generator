// drive-building-textures — textured snap pieces at Scale B.
// Real server + browser, scratch DB.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const Database = createRequire(import.meta.url)("better-sqlite3");
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-tex-"));
process.env.PORT = "39979";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39979";
const PROOF = join(process.env.HOME, "workspace/building-textures-proof-2026-12-28");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("  ok -", name); } else { fail++; console.log("  FAIL -", name, extra); } };
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const claim = await call("claimTender", { password: "texture-pw", tenderName: "Texture Tender" });
const tok = claim.token;
await call("getTerritory", {}, tok); await call("getBuildState", {}, tok);
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const tenderId = db.prepare("SELECT id FROM tenders WHERE tender_name='Texture Tender'").get().id;
const owner = `tender:${tenderId}`, now0 = Date.now();
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  db.prepare(`INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs)
    VALUES (?,?,?,'root',0,0,NULL,?,0,1,20)`).run(owner, q, r, now0);
}
db.prepare("UPDATE territory_tiles SET cursed=0, founding=0 WHERE owner_key=?").run(owner);
const tiles = db.prepare("SELECT * FROM territory_tiles WHERE owner_key=? AND z=0").all(owner);
const tile0 = tiles.find((t) => t.q === 0 && t.r === 0);
db.prepare("UPDATE tender_progress SET tender_tile_id=?, shadow_matter=100 WHERE owner_key=?").run(tile0.id, owner);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(owner, now0);
db.prepare("INSERT INTO build_resources (owner_key,wood,stone) VALUES (?,999,999) ON CONFLICT(owner_key) DO UPDATE SET wood=999,stone=999").run(owner);
const awId = Number(db.prepare(`INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience)
  VALUES ('Texture Awokin','Texture Awokin','build/aw.png','[]','tender','Texture Tender',?,?,0)`).run(owner, now0).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,hp) VALUES (?,?,?,?,?,10)")
  .run(owner, awId, tile0.id, now0, now0);
db.prepare(`INSERT INTO homeland_wanderers (owner_key,tile_id,kind,spawned_at,hp,pos_q,pos_r,power,lvl,size_class,max_hp,mode,mode_until,home_q,home_r)
  VALUES (?,?, 'walker',?,300,2,0,1,1,0,300,'',0,2,0)`).run(owner, tile0.id, now0);
const settle = async () => {
  // Build/flatten timers struck (Push 249): pieces stand by a
  // named hand's work — scratch drive completes that work.
  db.prepare("UPDATE snap_pieces SET work_done=999, state='standing' WHERE owner_key=? AND state='ordered'").run(owner);
  return call("getBuildState", {}, tok);
};
// 6-cell house 3x2 (Scale B typical footprint one territory edge wide)
let bid = null;
const foundKinds = ["foundation-square", "foundation-square-brick", "foundation-square-plank"];
for (let gx = 0; gx < 3; gx++) for (let gy = 0; gy < 2; gy++) {
  const r = await call("placeSnapPiece", { kind: foundKinds[gx], skin: "dark-gothic", gx, gy, level: 0, rot: 0, ...(bid ? { buildingId: bid } : {}) }, tok);
  bid = r.buildingId; await settle();
}
ok("6 foundation cells one building", !!bid);
const walls = [];
for (let gx = 0; gx < 3; gx++) {
  walls.push([gx === 1 ? "door" : "window", gx, 0, 2]);
  walls.push(["window", gx, 1, 0]);
}
for (let gy = 0; gy < 2; gy++) { walls.push(["wall", 0, gy, 3]); walls.push(["wall", 2, gy, 1]); }
let doorId = null;
for (const [kind, gx, gy, rot] of walls) {
  const r = await call("placeSnapPiece", { kind, skin: "dark-gothic", gx, gy, level: 1, rot, buildingId: bid }, tok);
  if (kind === "door") doorId = r.pieceId ?? r.id;
  await settle();
}
for (let gx = 0; gx < 3; gx++) for (let gy = 0; gy < 2; gy++) {
  await call("placeSnapPiece", { kind: "roof-shingle", skin: "dark-gothic", gx, gy, level: 1, rot: 0, buildingId: bid }, tok).catch((e) => console.log("roof", gx, gy, String(e).slice(0, 120)));
  await settle();
}
for (const [kind, gx, gy, rot] of [["corner-post", 0, 0, 2], ["corner-post", 2, 0, 3], ["storage-chest", 0, 0, 0], ["mailbox", 2, 0, 2]]) {
  const r = await call("placeSnapPiece", { kind, skin: "dark-gothic", gx, gy, level: 1, rot, buildingId: bid }, tok).catch((e) => ({ err: String(e) }));
  console.log("extra", kind, JSON.stringify(r).slice(0, 100)); await settle();
}
await call("placeSnapPiece", { kind: "nest", skin: "dark-gothic", gx: 0, gy: 1, level: 1, rot: 0, buildingId: bid }, tok).catch(() => null);
// Hall furniture inside the walk rooms (merged atop Push 250)
for (const [kind, gx, gy, rot] of [["hearth", 0, 1, 0], ["attunement-shrine", 1, 1, 0], ["awokin-forge", 2, 1, 0]]) {
  const r = await call("placeSnapPiece", { kind, skin: "dark-gothic", gx, gy, level: 1, rot, buildingId: bid }, tok).catch((e) => ({ err: String(e) }));
  console.log("furniture", kind, JSON.stringify(r).slice(0, 120));
  await settle();
}
// Both triangle types + equilateral combined plans: hexagon of
// six eq sectors (stone/brick/plank), eq walls on outer AND
// radial edges, eq floor + roof facet, half-square beside.
let bid2 = null;
const eqKinds = ["foundation-eq-triangle", "foundation-eq-triangle-brick", "foundation-eq-triangle-plank"];
for (let rot = 0; rot < 6; rot++) {
  const r = await call("placeSnapPiece", { kind: eqKinds[rot % 3], skin: "dark-gothic", gx: 5, gy: 0, level: 0, rot, ...(bid2 ? { buildingId: bid2 } : {}) }, tok);
  bid2 = r.buildingId; await settle();
}
for (const [kind, rot] of [["wall-eq-triangle", 4], ["window-eq-triangle", 5], ["door-eq-triangle", 3], ["wall-eq-triangle", 9]]) {
  const r = await call("placeSnapPiece", { kind, skin: "dark-gothic", gx: 5, gy: 0, level: 1, rot, buildingId: bid2 }, tok).catch((e) => ({ err: String(e) }));
  console.log("eq wall", kind, rot, JSON.stringify(r).slice(0, 100)); await settle();
}
for (const [kind, rot] of [["floor-eq-triangle", 4], ["roof-eq-triangle-shingle", 5]]) {
  const r = await call("placeSnapPiece", { kind, skin: "dark-gothic", gx: 5, gy: 0, level: 1, rot, buildingId: bid2 }, tok).catch((e) => ({ err: String(e) }));
  console.log("eq cap", kind, JSON.stringify(r).slice(0, 100)); await settle();
}
for (const [kind, gx, gy, rot] of [["foundation-triangle", 5, 2, 0], ["foundation-triangle-brick", 5, 2, 2], ["foundation-triangle-plank", 6, 2, 1]]) {
  const r = await call("placeSnapPiece", { kind, skin: "dark-gothic", gx, gy, level: 0, rot, buildingId: bid2 }, tok).catch((e) => ({ err: String(e) }));
  console.log("half-square", kind, JSON.stringify(r).slice(0, 100)); await settle();
}
const state = await call("getBuildState", {}, tok);
const house = state.buildings.find((b) => b.id === bid);
ok("house pieces standing", house && house.pieces.filter((p) => p.state === "standing").length >= 16,
  JSON.stringify(house?.pieces?.map((p) => `${p.kind}:${p.state}`)));
// open door through server door if action exists
const doorPiece = house.pieces.find((p) => p.kind === "door");
console.log("door piece", JSON.stringify(doorPiece));

const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"),
  protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1100, height: 760 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((t) => {
  window.localStorage.setItem("awoken-tender-token", t);
  window.sessionStorage.setItem("awokin-construction-disclaimer-seen", "1");
}, tok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 60000 });
for (let n = 0; n < 60; n++) {
  const ready = await page.evaluate(() => !!window.__v08?.scaleB).catch(() => false);
  if (ready) break;
  await sleep(3000);
}
await sleep(4000);
await page.evaluate(() => {
  document.querySelector(".return-report-overlay")?.click();
  document.querySelector(".return-report-overlay")?.click();
  const c = document.querySelector(".terrain-curtain"); if (c) c.style.display = "none";
});
const shot = async (name) => {
  await page.evaluate(() => { const c = document.querySelector(".terrain-curtain"); if (c) c.style.display = "none"; }).catch(() => null);
  await sleep(500);
  await page.screenshot({ path: join(PROOF, name) });
};
const census = await page.evaluate(() => window.__v08?.scaleB?.() ?? null);
console.log("census", JSON.stringify(census));
ok("Awokin 1.40 Tender 1.27", census && Math.abs(census.awokinFigureH - 1.4) < 1e-9 && Math.abs(census.tenderFigureH - 3.8 / 3) < 1e-9);
ok("wall 1.95 door 1.56 headroom 0.16", census && census.wallH === 1.95 && census.doorH === 1.56 && Math.abs(census.doorH - census.awokinH - 0.16) < 1e-9);
ok("foundation edge x3 = territory edge", census?.foundationEdge && Math.abs(3 * census.foundationEdge - census.territoryEdge) < 1e-6,
  JSON.stringify(census));
ok("foundation slab thick 0.34, not a sheet", census && Math.abs(census.foundationThickness - 0.34) < 1e-6, JSON.stringify(census));
ok("foundation fill hex corners 30+60k", JSON.stringify(census?.foundationHexCorners) === JSON.stringify([-150, -90, -30, 30, 90, 150]),
  JSON.stringify(census?.foundationHexCorners));
ok("invader rescaled 6.8/3", census && Math.abs(census.invaderFigureH - 6.8 / 3) < 1e-9);
const snap = await page.evaluate(() => window.__awokinSnapCensus ?? null);
console.log("snap census", JSON.stringify(snap));
ok("glass panes transparent single plane opacity<=0.15", snap && snap.glassPanes >= 5 && snap.glassOpacity <= 0.15, JSON.stringify(snap));
ok("ceilings+gables+fascia close roof, junction gap ~0", snap && snap.ceilings >= 6 && snap.gables >= 4 && snap.fascia >= 6 && snap.ceilingGapMax < 1e-9, JSON.stringify(snap));
await sleep(6000); // lazy texture sets arrive
const texSets = await page.evaluate(() => window.__awokinTexSets ?? null);
console.log("tex sets requested", JSON.stringify(texSets));
ok("dark-gothic house lazy-loads only its sets (no clay/pagoda/frost walls)",
  texSets && texSets.includes("mixed_brick_wall") && texSets.includes("castle_wall_slates") && texSets.includes("roof_slates_03")
  && !texSets.includes("clay_roof_tiles") && !texSets.includes("weathered_plank_siding")
  && !texSets.includes("medieval_red_brick") && texSets.length <= 12, JSON.stringify(texSets));
const tri = await page.evaluate(() => window.__awokinSnapTriangles ?? null);
console.log("triangles", JSON.stringify(tri));
ok("triangle census emitted per kind, wall 24 / roof 88 (no geometry growth)",
  tri && tri.wall?.tris === 24 * tri.wall.pieces && tri["roof-shingle"]?.tris <= 88 * tri["roof-shingle"].pieces,
  JSON.stringify(tri));
// orbit to house: goal target near house centre (gx1.5,gy1 cells -> world approx)
await page.evaluate(() => {
  const v = window.__v08;
  v.orbit(300, 22, 15, 2.1, 0.7);
});
await sleep(2500);
await page.evaluate(() => {
  document.querySelector(".return-report-overlay")?.click();
  const st = document.createElement("style"); st.id = "proof-hide-ui";
  st.textContent = "button, [class*=party], [class*=whisper], [class*=toast] { display:none !important; }";
  document.head.appendChild(st);
});
await shot("01-house-door-play-zoom.png");
await page.evaluate(() => window.__v08.orbit(300, 20, 15, 2.1, 0.7));
await sleep(2000);
await shot("02-house-whole.png");
// foundation corner close: low orbit at the slab edge so
// thickness, material and angle against the hex land read
await page.evaluate(() => window.__v08.orbit(305, 10, 14, 2.1, 0.2));
await sleep(2500);
await shot("09-foundation-corner-close.png");
await page.evaluate(() => window.__v08.orbit(315, 14, 7.5, 2.1, 0.7));
await sleep(2500);
await shot("10-pillar-sill-close.png");
// build menu: foundation examples textured, no green ground scrap
await page.evaluate(() => {
  document.getElementById("proof-hide-ui")?.remove();
  document.querySelector(".return-report-overlay")?.click();
  [...document.querySelectorAll("button")].find((x) => /🏠 Build/.test(x.textContent))?.click();
});
await sleep(5000);
const menu = await page.evaluate(() => ({
  cards: document.querySelectorAll(".build-piece-card").length,
  thumbs: [...document.querySelectorAll(".build-piece-card img")].filter((i) => i.src.startsWith("data:image")).length,
  foundations: [...document.querySelectorAll(".build-piece-card")].filter((c) => /foundation/i.test(c.textContent)).length,
}));
console.log("menu", JSON.stringify(menu));
ok("build menu foundation examples stand with model thumbnails", menu.foundations >= 6 && menu.thumbs >= 20, JSON.stringify(menu));
await page.screenshot({ path: join(PROOF, "11-build-menu-foundations.png") });
const labels = await page.evaluate(() => [...document.querySelectorAll(".build-piece-card")].map((c) => c.textContent));
ok("menu offers both triangle types plainly labelled",
  labels.some((t) => /Half-square triangle foundation/.test(t)) && labels.some((t) => /Equilateral triangle foundation/.test(t)),
  JSON.stringify(labels.slice(0, 12)));
await page.evaluate(() => [...document.querySelectorAll(".build-menu button")].find((x) => x.textContent.trim() === "✕")?.click());
await page.keyboard.press("Escape");
await sleep(1500);
await page.evaluate(() => {
  const st = document.createElement("style"); st.id = "proof-hide-ui";
  st.textContent = "button, [class*=party], [class*=whisper], [class*=toast] { display:none !important; }";
  document.head.appendChild(st);
  window.__v08.orbit(300, 38, 16, 7.8, 0.7);
});
await sleep(3000);
await page.screenshot({ path: join(PROOF, "12-equilateral-combined-plan.png") });
await page.evaluate(() => { document.getElementById("proof-hide-ui")?.remove(); window.__v08.orbit(300, 22, 15, 2.1, 0.7); });
await sleep(1500);
await page.evaluate(() => document.getElementById("proof-hide-ui")?.remove());
let btn = false;
for (let n = 0; n < 30 && !btn; n++) { btn = await page.evaluate(() => !!document.querySelector("[data-walk-inside]")); if (!btn) await sleep(2000); }
ok("Step inside button stands", btn);
await page.evaluate(() => document.querySelector("[data-walk-inside]")?.click());
await sleep(1500);
let walk = await page.evaluate(() => window.__v08.walkInside());
console.log("walk", JSON.stringify(walk));
ok("walk inside active at eye height", walk?.active && walk.z > 0.8 && walk.z < 2.2, JSON.stringify(walk));
await shot("03-inside-room.png");
// clean frame: hide panels/buttons so window/ceiling form reads
await page.evaluate(() => {
  document.querySelector(".return-report-overlay")?.click();
  const st = document.createElement("style"); st.id = "proof-hide-ui";
  st.textContent = "button, .party-panel, [class*=party], [class*=whisper], [class*=toast] { display:none !important; }";
  document.head.appendChild(st);
});
await sleep(600);
await shot("06-inside-window-through.png");
// pitch eye up to ceiling corner
await page.mouse.move(550, 500); await page.mouse.down(); await page.mouse.move(550, 260, { steps: 10 }); await page.mouse.up();
await sleep(600);
await shot("07-ceiling-corner.png");
await page.mouse.move(550, 260); await page.mouse.down(); await page.mouse.move(550, 500, { steps: 10 }); await page.mouse.up();
// drag look + WASD move
const before = walk;
await page.mouse.move(550, 380); await page.mouse.down(); await page.mouse.move(700, 340, { steps: 8 }); await page.mouse.up();
await sleep(400);
walk = await page.evaluate(() => window.__v08.walkInside());
ok("drag look turns eye", Math.abs(walk.yaw - before.yaw) > 0.2, JSON.stringify({ before, walk }));
await page.keyboard.down("w"); await sleep(900); await page.keyboard.up("w");
await sleep(400);
walk = await page.evaluate(() => window.__v08.walkInside());
ok("WASD moves eye inside", Math.hypot(walk.x - before.x, walk.y - before.y) > 0.15, JSON.stringify({ before, walk }));
await shot("04-inside-after-walk.png");
await page.keyboard.press("Escape");
await sleep(800);
walk = await page.evaluate(() => window.__v08.walkInside());
ok("Esc steps out", walk && !walk.active);
await shot("05-outside-again.png");
await page.evaluate(() => { document.getElementById("proof-hide-ui")?.remove(); window.__v08.orbit(300, 16, 14, 2.1, 0.7); });
await sleep(2500);
await page.evaluate(() => {
  document.querySelector(".return-report-overlay")?.click();
  const st = document.createElement("style"); st.id = "proof-hide-ui";
  st.textContent = "button, [class*=party], [class*=whisper], [class*=toast] { display:none !important; }";
  document.head.appendChild(st);
});
await sleep(500);
await shot("08-outside-looking-in.png");
writeFileSync(join(PROOF, "census.json"), JSON.stringify({ census, snap, walk, texSets, tri }, null, 2));
await browser.close();
console.log(`\ndrive-building-textures: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
