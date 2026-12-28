// drive-build-gaps — gap pieces vs the modern survival-
// crafter list (Nigel, 2026-12-28 11:31: "fill the gaps in
// our system with what we are missing from that list").
// Real server + browser, scratch DB. A village using every
// new piece, negative quotes, door law on gate/hatch/
// portcullis, walk-inside climbing the stairs, triangle
// census per kind from emitted geometry.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const Database = createRequire(import.meta.url)("better-sqlite3");
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-gaps-"));
process.env.PORT = "39981";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39981";
const PROOF = join(process.env.HOME, "workspace/build-gaps-proof-2026-12-28");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("  ok -", name); } else { fail++; console.log("  FAIL -", name, extra); } };
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token, expectFail = false) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { if (expectFail) return { error: data?.error ?? data?.message ?? JSON.stringify(data) }; throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`); }
  return data?.data ?? data;
}
const claim = await call("claimTender", { password: "gaps-pw-123", tenderName: "Gap Tender" });
const tok = claim.token;
await call("getTerritory", {}, tok); await call("getBuildState", {}, tok);
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const tenderId = db.prepare("SELECT id FROM tenders WHERE tender_name='Gap Tender'").get().id;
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
db.prepare("INSERT INTO build_resources (owner_key,wood,stone) VALUES (?,9999,9999) ON CONFLICT(owner_key) DO UPDATE SET wood=9999,stone=9999").run(owner);
const awId = Number(db.prepare(`INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience)
  VALUES ('Gap Awokin','Gap Awokin','build/aw.png','[]','tender','Gap Tender',?,?,0)`).run(owner, now0).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,hp) VALUES (?,?,?,?,?,10)")
  .run(owner, awId, tile0.id, now0, now0);
const settle = async () => {
  // Pieces stand by a named hand's work (Push 249); the
  // scratch drive completes that work in the record.
  db.prepare("UPDATE snap_pieces SET work_done=999, state='standing' WHERE owner_key=? AND state='ordered'").run(owner);
  return call("getBuildState", {}, tok);
};
const place = async (kind, gx, gy, level, rot, buildingId) => {
  const r = await call("placeSnapPiece", { kind, skin: "dark-gothic", gx, gy, level, rot, ...(buildingId ? { buildingId } : {}) }, tok)
    .catch((e) => ({ err: String(e) }));
  if (r.err) console.log("place refused", kind, gx, gy, level, rot, r.err.slice(0, 160));
  await settle();
  return r;
};

/* House A: stairs + hatch + glass floor + chimney/hearth */
let bidA = null;
for (let gx = 0; gx < 3; gx++) for (let gy = 0; gy < 2; gy++) {
  const r = await place("foundation-square", gx, gy, 0, 0, bidA); bidA = r.buildingId ?? bidA;
}
for (const [kind, gx, gy, rot] of [
  ["door", 1, 0, 2], ["window", 0, 0, 2], ["window", 2, 0, 2],
  ["window", 0, 1, 0], ["window", 1, 1, 0], ["window", 2, 1, 0],
  ["wall", 0, 0, 3], ["wall", 0, 1, 3], ["wall", 2, 0, 1], ["wall", 2, 1, 1],
]) await place(kind, gx, gy, 1, rot, bidA);
await place("hearth", 0, 0, 1, 0, bidA);
await place("stairs", 1, 1, 1, 0, bidA);
await place("spiral-stairs", 0, 1, 1, 0, bidA);
await place("ramp", 2, 0, 1, 0, bidA);
await place("chimney", 2, 1, 1, 0, bidA);
await place("floor-hatch", 1, 1, 1, 0, bidA);
await place("glass-floor", 0, 1, 1, 0, bidA);
for (const [gx, gy] of [[0, 0], [2, 0], [2, 1]]) await place("floor", gx, gy, 1, 0, bidA);
// upper walls + roof over house A
for (const [kind, gx, gy, rot] of [
  ["wall", 1, 0, 2], ["window", 0, 0, 2], ["window", 2, 0, 2],
  ["wall", 0, 1, 0], ["wall", 1, 1, 0], ["wall", 2, 1, 0],
  ["wall", 0, 0, 3], ["wall", 2, 0, 1],
]) await place(kind, gx, gy, 2, rot, bidA);
for (let gx = 0; gx < 3; gx++) for (let gy = 0; gy < 2; gy++)
  await place("roof-shingle", gx, gy, 2, 0, bidA);

/* Village B: defences, beams, balcony, awning, dormer, trim */
let bidB = null;
for (let gx = 4; gx < 7; gx++) for (let gy = 0; gy < 2; gy++) {
  const r = await place("foundation-square", gx, gy, 0, 0, bidB); bidB = r.buildingId ?? bidB;
}
for (const [kind, gx, gy, level, rot] of [
  ["gate", 5, 0, 1, 2], ["double-door", 4, 0, 1, 2], ["arch-wall", 6, 0, 1, 2],
  ["half-wall", 4, 1, 1, 0], ["low-wall", 5, 1, 1, 0], ["crenellated-wall", 6, 1, 1, 0],
  ["palisade-wall", 4, 0, 1, 3], ["spike-wall", 6, 0, 1, 1], ["barricade", 4, 1, 1, 3],
  ["portcullis", 6, 1, 1, 1], ["ladder", 5, 0, 1, 0],
  ["beam-vertical", 4, 0, 1, 2], ["beam-horizontal", 5, 1, 1, 0], ["beam-diagonal", 6, 1, 1, 0],
  ["awning", 5, 0, 1, 2],
  ["wall", 4, 0, 2, 2], ["balcony", 4, 0, 2, 2],
  ["gable-end", 5, 1, 2, 0],
  ["floor", 6, 0, 1, 0], ["watchtower-platform", 6, 0, 2, 0],
  ["roof-shingle", 5, 1, 1, 0], ["dormer", 5, 1, 1, 0],
  ["roof-ridge-cap", 5, 1, 1, 0], ["roof-valley", 5, 1, 1, 1], ["roof-corner", 5, 1, 1, 0],
]) await place(kind, gx, gy, level, rot, bidB);
await place("foundation-pillar", 7, 0, 0, 0, bidB);
const dock = await place("foundation-dock", 7, 2, 0, 0, null);

const state = await call("getBuildState", {}, tok);
const standing = state.buildings.flatMap((b) => b.pieces).filter((p) => p.state === "standing");
const kinds = new Set(standing.map((p) => p.kind));
const GAP = ["stairs", "spiral-stairs", "ladder", "ramp", "half-wall", "low-wall",
  "beam-horizontal", "beam-vertical", "beam-diagonal", "gate", "double-door",
  "floor-hatch", "chimney", "balcony", "awning", "arch-wall", "gable-end",
  "roof-ridge-cap", "roof-valley", "roof-corner", "dormer", "palisade-wall",
  "spike-wall", "barricade", "crenellated-wall", "portcullis",
  "watchtower-platform", "foundation-pillar", "foundation-dock", "glass-floor"];
for (const k of GAP) ok(`gap piece standing: ${k}`, kinds.has(k));
const houseA = state.buildings.find((b) => b.id === bidA);
ok("chimney function reckoned from contents",
  houseA?.functions?.some((f) => f.key === "smoke" && f.present), JSON.stringify(houseA?.functions));
ok("upper rooms count hatch + glass floor", houseA && houseA.rooms >= 8, `rooms=${houseA?.rooms}`);

/* Negative quotes: nothing floats, slots hold */
const quote = (kind, gx, gy, level, rot, buildingId) =>
  call("quoteSnapPiece", { kind, gx, gy, level, rot, buildingId }, tok);
ok("stairs with nothing under refuse", !(await quote("stairs", 0, 5, 1, 0, bidA)).ok);
ok("wall on gate edge refuses (slot)", !(await quote("wall", 5, 0, 1, 2, bidB)).ok);
ok("floor over hatch cell refuses", !(await quote("floor", 1, 1, 1, 0, bidA)).ok);
ok("awning with no wall face refuses", !(await quote("awning", 1, 0, 1, 0, bidA)).ok);
ok("dormer with no roof refuses", !(await quote("dormer", 0, 0, 1, 2, bidA)).ok);
ok("ridge cap with no roof refuses", !(await quote("roof-ridge-cap", 0, 0, 1, 0, bidA)).ok);
ok("balcony with no wall refuses", !(await quote("balcony", 1, 0, 1, 0, bidA)).ok);
const goodQuote = await quote("half-wall", 4, 0, 2, 3, bidB);
ok("ghost verdict carries stability colour", goodQuote.ok && ["green", "yellow", "red"].includes(goodQuote.support?.colour),
  JSON.stringify(goodQuote.support));

/* Door law: gate, hatch, portcullis */
const pieceOf = (kind) => standing.find((p) => p.kind === kind);
const gate = pieceOf("gate"), hatch = pieceOf("floor-hatch"), port = pieceOf("portcullis");
const barred = await call("useHomeDoor", { pieceId: gate.id, awakenedId: awId, act: "enter" }, tok, true);
ok("shut gate bars unpermitted Awokin", !!barred.error, JSON.stringify(barred));
const opened = await call("useHomeDoor", { pieceId: gate.id, act: "open" }, tok);
ok("gate opens by Tender hand", opened.doorOpen === true, JSON.stringify(opened));
await call("useHomeDoor", { pieceId: gate.id, act: "shut" }, tok);
ok("hatch opens", (await call("useHomeDoor", { pieceId: hatch.id, act: "open" }, tok)).doorOpen === true);
await call("useHomeDoor", { pieceId: hatch.id, act: "shut" }, tok);
ok("portcullis raises", (await call("useHomeDoor", { pieceId: port.id, act: "open" }, tok)).doorOpen === true);

/* Browser: village, menu, inside stairs climb */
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
  if (await page.evaluate(() => !!window.__v08?.scaleB).catch(() => false)) break;
  await sleep(3000);
}
await sleep(6000);
await page.evaluate(() => {
  document.querySelector(".return-report-overlay")?.click();
  const c = document.querySelector(".terrain-curtain"); if (c) c.style.display = "none";
});
const shot = async (name) => {
  await page.evaluate(() => { const c = document.querySelector(".terrain-curtain"); if (c) c.style.display = "none"; }).catch(() => null);
  await sleep(500);
  await page.screenshot({ path: join(PROOF, name) });
};
const tri = await page.evaluate(() => window.__awokinSnapTriangles ?? null);
console.log("triangles", JSON.stringify(tri));
for (const k of GAP) {
  const row = tri?.[k];
  ok(`triangle census ${k}`, !!row && row.pieces >= 1, JSON.stringify(row));
  if (row) console.log(`  tri ${k}: ${Math.round(row.tris / row.pieces)}/piece, ${row.meshes} meshes`);
}
const snapCensus = await page.evaluate(() => window.__awokinSnapCensus ?? null);
console.log("snap census", JSON.stringify(snapCensus));
ok("chimney smoke rises over hearth house", snapCensus && snapCensus.chimneySmoke >= 3, JSON.stringify(snapCensus));
ok("glass floor + dormer panes transparent", snapCensus && snapCensus.glassPanes >= 8 && snapCensus.glassOpacity <= 0.15,
  JSON.stringify(snapCensus));
await page.evaluate(() => {
  const st = document.createElement("style"); st.id = "proof-hide-ui";
  st.textContent = "button, [class*=party], [class*=whisper], [class*=toast] { display:none !important; }";
  document.head.appendChild(st);
  window.__v08.orbit(300, 24, 19, 4.6, 1.1);
});
await sleep(3000);
await shot("01-village-gap-pieces.png");
await page.evaluate(() => window.__v08.orbit(315, 16, 13, 6.4, 0.8));
await sleep(2500);
await shot("02-defences-gate-palisade.png");
// build menu: Housing gap cards + Defences tab
await page.evaluate(() => {
  document.getElementById("proof-hide-ui")?.remove();
  document.querySelector(".return-report-overlay")?.click();
  [...document.querySelectorAll("button")].find((x) => /🏠 Build/.test(x.textContent))?.click();
});
await sleep(5000);
const menu = await page.evaluate(() => ({
  cards: [...document.querySelectorAll(".build-piece-card")].map((c) => c.textContent),
  thumbs: [...document.querySelectorAll(".build-piece-card img")].filter((i) => i.src.startsWith("data:image")).length,
}));
console.log("housing cards", menu.cards.length, "thumbs", menu.thumbs);
ok("menu offers stairs/hatch/chimney models",
  ["Stairs", "Floor hatch", "Chimney", "Spiral stairs"].every((l) => menu.cards.some((c) => c.includes(l))),
  JSON.stringify(menu.cards.slice(0, 8)));
await page.evaluate(() => { document.querySelector(".return-report-overlay")?.click(); });
await sleep(600);
await page.screenshot({ path: join(PROOF, "03-build-menu-housing.png") });
await page.evaluate(() => [...document.querySelectorAll(".build-menu button")].find((x) => x.textContent.trim() === "Defences")?.click());
await sleep(4000);
const defMenu = await page.evaluate(() => [...document.querySelectorAll(".build-piece-card")].map((c) => c.textContent));
console.log("defence cards", JSON.stringify(defMenu));
ok("defences tab carries palisade/spike/portcullis/watchtower",
  ["Palisade", "Spike", "Portcullis", "Watchtower", "Crenellated", "Barricade"]
    .every((l) => defMenu.some((c) => c.includes(l))), JSON.stringify(defMenu));
await page.screenshot({ path: join(PROOF, "04-build-menu-defences.png") });
await page.evaluate(() => [...document.querySelectorAll(".build-menu button")].find((x) => x.textContent.trim() === "✕")?.click());
await page.keyboard.press("Escape");
await sleep(1500);
// inside: enter house A door, walk north up the stairs
let btn = false;
for (let n = 0; n < 30 && !btn; n++) { btn = await page.evaluate(() => !!document.querySelector("[data-walk-inside]")); if (!btn) await sleep(2000); }
ok("Step inside button stands", btn);
await page.evaluate(() => document.querySelector("[data-walk-inside]")?.click());
await sleep(1500);
let walk = await page.evaluate(() => window.__v08.walkInside());
console.log("walk start", JSON.stringify(walk));
const z0 = walk?.z ?? 0;
await page.evaluate(() => {
  const st = document.createElement("style"); st.id = "proof-hide-ui";
  st.textContent = "button, .party-panel, [class*=party], [class*=whisper], [class*=toast] { display:none !important; }";
  document.head.appendChild(st);
});
await shot("05-inside-stairs-foot.png");
await page.keyboard.down("w"); await sleep(2600); await page.keyboard.up("w");
await sleep(600);
walk = await page.evaluate(() => window.__v08.walkInside());
console.log("walk after climb", JSON.stringify(walk));
ok("stairs climb eye height level to level", walk?.active && walk.z - z0 > 1.1,
  `z ${z0} -> ${walk?.z}`);
// turn at the top and look back down the stairs
await page.mouse.move(700, 380); await page.mouse.down();
await page.mouse.move(80, 420, { steps: 12 }); await page.mouse.up();
await sleep(600);
await shot("06-inside-stairs-top.png");
await page.keyboard.press("Escape");
await sleep(800);
walk = await page.evaluate(() => window.__v08.walkInside());
ok("Esc steps out", walk && !walk.active);
writeFileSync(join(PROOF, "census.json"), JSON.stringify({ tri, snapCensus, walk, kinds: [...kinds] }, null, 2));
await browser.close();
console.log(`\ndrive-build-gaps: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
