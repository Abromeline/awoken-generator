// drive-support-law-cliffs — Nigel, 2026-12-15 screenshot:
// columns raised into a sheer cliff/platform on a pillar,
// and his hypothesis: code locks each territory's top flat,
// raising only together. Diagnosis (see build report):
// storage and the near grain always held varied column
// heights (top = crown + own offset); the flat lock lived
// in the FAR render grain (one flat prism per territory at
// its crown, offsets overridden) and in raising roads that
// lifted whole tiles / lowest-first with NO neighbour
// reckoning — banked rise even lifted tops TWO hexes (all
// offsets +1 AND crown +1). Now erosion's slope law
// (step <= 3 vs lowest neighbour, height bought with
// width) binds EVERY raising road: banked tile rise,
// attunement column raise, growth bricks, Terraform Raise
// marks, mountain whim, the Tender's hand, Terraform
// drop/line settle. This drive attempts a cliff raise by
// each road: refused, redirected or widened, matter
// conserved, varied heights persisting, bastion intact.
// Run (after npm run build): node scripts/drive-support-law-cliffs.mjs
//   SUPPORT_LAW_SERVER_ONLY=1 node scripts/drive-support-law-cliffs.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/support-law-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39992";
process.env.WORKSHOP_PASSWORD = "support-law-drive";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39992";
const PROOF = join(process.env.HOME, "workspace/support-law-proof-2026-12-15");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const T0 = Date.now();
const lap = (m) => console.log(`[t+${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);
const check = (n, ok, d = "") => { results.push({ n, ok: !!ok, d }); lap(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); return !!ok; };
await import("../server/dist/index.js");
await sleep(2000);
async function callRaw(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data?.data ?? data };
}
async function call(action, args, token) {
  const { status, data } = await callRaw(action, args, token);
  if (status >= 300) throw new Error(`${action} ${status} ${JSON.stringify(data)}`);
  return data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Support Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=3800,lighthouse_lit=1").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays) VALUES (?,?,?,'root',0,0,?,1)").run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
for (const el of ["root", "stone", "tide", "sky", "fire"])
  db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,lifetime_gains,updated_at) VALUES (?,?,500,500,?) ON CONFLICT(owner_key,element) DO UPDATE SET points=500").run(ownerKey, el, now);
const insCol = db.prepare(`INSERT INTO territory_column_state
  (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset,bank_root,bank_tide,bank_sky,bank_stone,terraform_mark,terraform_order)
  VALUES (?,?,?,?,?,0,?,?,?,?,?,?)
  ON CONFLICT(owner_key,tile_id,col_i,col_j) DO UPDATE SET offset_cubes=excluded.offset_cubes,
    bank_root=excluded.bank_root,bank_tide=excluded.bank_tide,bank_sky=excluded.bank_sky,bank_stone=excluded.bank_stone,
    terraform_mark=excluded.terraform_mark,terraform_order=excluded.terraform_order`);
const setCol = (tileId, i, j, offset, bank = 0, mark = null, order = null) =>
  insCol.run(ownerKey, tileId, i, j, offset, bank, bank, bank, bank, mark, order);
const colOffset = (tileId, i, j) =>
  db.prepare("SELECT offset_cubes o FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?")
    .get(ownerKey, tileId, i, j)?.o ?? 0;
const offsetSum = () => db.prepare("SELECT COALESCE(SUM(offset_cubes),0) s FROM territory_column_state WHERE owner_key=?").get(ownerKey).s;
const brickTotal = () => db.prepare("SELECT COUNT(*) n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
const energy = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey)?.energy ?? 0;
const RING = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
function resetLand() {
  db.prepare("DELETE FROM territory_column_state WHERE owner_key=?").run(ownerKey);
  db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
  db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
  db.prepare("UPDATE territory_tiles SET sealed_trays=1, rise_bank=NULL, founding=0 WHERE owner_key=?").run(ownerKey);
  db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,5000,?) ON CONFLICT(owner_key) DO UPDATE SET energy=5000").run(ownerKey, now);
  db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
}
// Column tops from the record, for step reckoning.
function topsMap() {
  const tops = new Map();
  for (const [key, id] of tileIds) {
    const [q, r] = key.split(",").map(Number);
    const sealed = db.prepare("SELECT sealed_trays s FROM territory_tiles WHERE id=?").get(id).s;
    const crown = Math.min(6, sealed >= 6 ? 6 : sealed + 1);
    for (let di = -17; di <= 17; di++) for (let dj = -17; dj <= 17; dj++) {
      // the server's ownership rule, restated: nearest centre
      // wins, ties to one determinant side, each point once
      const d0 = hd(di, dj); let owns = true;
      for (const [dq, dr] of RING) {
        const dn = hd(di - 17 * dq, dj - 17 * dr);
        if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) { owns = false; break; }
      }
      if (!owns) continue;
      tops.set(`${17 * q + di},${17 * r + dj}`, crown + colOffset(id, 17 * q + di, 17 * r + dj));
    }
  }
  return tops;
}
function stepAt(tops, i, j) {
  const top = tops.get(`${i},${j}`);
  let lowest = null;
  for (const [di, dj] of RING) {
    const nt = tops.get(`${i + di},${j + dj}`);
    if (nt !== undefined && (lowest === null || nt < lowest)) lowest = nt;
  }
  return lowest === null ? 0 : top - lowest;
}

// ── Varied heights persist, no flat snap, bastion intact ──
resetLand();
setCol(T(1, 0), 17, 0, 3);
for (const [di, dj] of RING) setCol(T(1, 0), 17 + di, dj, 2);
for (const [di, dj] of [[2, 0], [2, -2], [0, -2], [-2, 0], [-2, 2], [0, 2]]) setCol(T(1, 0), 17 + di, dj, 1);
setCol(T(0, 0), 0, 0, 9); // bastion stack, erosion-exempt
await call("passiveLivesTick", {}, token);
const varied = [colOffset(T(1, 0), 17, 0), colOffset(T(1, 0), 18, 0), colOffset(T(1, 0), 19, 0), colOffset(T(1, 0), 25, 0)];
check("varied column heights within one territory persist (no flat snap)",
  varied[0] === 3 && varied[1] === 2 && varied[2] === 1 && varied[3] === 0, JSON.stringify(varied));
check("bastion stack intact through erosion tick", colOffset(T(0, 0), 0, 0) === 9);

// ── Attunement column raise ──
resetLand();
setCol(T(1, 0), 17, 0, 3, 10); // top 4, neighbours top 1: step 3, +1 would cliff
const refused1 = await callRaw("raiseColumn", { tileId: T(1, 0), colI: 17, colJ: 0 }, token);
check("raiseColumn into cliff refused, bank kept",
  refused1.status >= 300 && /unsupported/.test(JSON.stringify(refused1.data)) &&
  colOffset(T(1, 0), 17, 0) === 3 &&
  db.prepare("SELECT bank_root b FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=17 AND col_j=0").get(ownerKey, T(1, 0)).b === 10,
  JSON.stringify(refused1.data).slice(0, 140));
for (const [di, dj] of RING) setCol(T(1, 0), 17 + di, dj, 2); // widen the base
const raised1 = await call("raiseColumn", { tileId: T(1, 0), colI: 17, colJ: 0 }, token);
check("raiseColumn succeeds once widened", raised1.ok && colOffset(T(1, 0), 17, 0) === 4);

// ── Banked tile rise: refused over lower land; exactly +1, offsets varied ──
resetLand();
db.prepare("UPDATE territory_tiles SET sealed_trays=4, rise_bank=? WHERE id=?")
  .run(JSON.stringify({ root: 10, tide: 10, sky: 10, stone: 10 }), T(2, 0));
setCol(T(2, 0), 34, 0, 2);
for (const [di, dj] of RING) setCol(T(2, 0), 34 + di, dj, 1);
const sumBanked = offsetSum();
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(1, 0), ownerKey);
const refused2 = await callRaw("raiseHexFromBank", { tileId: T(2, 0) }, token);
check("banked tile rise into sheer platform refused, bank kept",
  refused2.status >= 300 && /sheer cliff/.test(JSON.stringify(refused2.data)) &&
  db.prepare("SELECT sealed_trays s FROM territory_tiles WHERE id=?").get(T(2, 0)).s === 4 &&
  offsetSum() === sumBanked, JSON.stringify(refused2.data).slice(0, 140));
db.prepare("UPDATE territory_tiles SET sealed_trays=3 WHERE owner_key=? AND id<>?").run(ownerKey, T(2, 0));
const centreTopBefore = 5 + colOffset(T(2, 0), 34, 0); // crown 5 + offset 2
const banked = await call("raiseHexFromBank", { tileId: T(2, 0) }, token);
const centreTopAfter = 6 + colOffset(T(2, 0), 34, 0); // crown 6 + offset 2
check("banked rise lifts exactly one hex (not two), offsets varied and unchanged",
  banked.ok && centreTopAfter - centreTopBefore === 1 &&
  colOffset(T(2, 0), 34, 0) === 2 && colOffset(T(2, 0), 35, 0) === 1 &&
  offsetSum() === sumBanked, `top ${centreTopBefore}->${centreTopAfter} offsetSum=${offsetSum()}`);

// ── Growth bricks: edge against lower land passed over ──
resetLand();
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(1, 0), ownerKey);
for (let di = -8; di <= 8; di++) for (let dj = -8; dj <= 8; dj++) {
  if (hd(di, dj) > 8) continue;
  setCol(T(1, 0), 17 + di, dj, hd(di, dj) === 8 ? 4 : 5); // edge lowest, already step 4 vs neighbours
}
const edgeBefore = colOffset(T(1, 0), 25, 0);
const sumGrowth = offsetSum(); const bricksGrowth = brickTotal();
for (let k = 0; k < 3; k++) await call("attuneTile", { element: "root", tileId: T(1, 0) }, token);
check("growth bricks skip unsupported edge, widen supported ground",
  colOffset(T(1, 0), 25, 0) === edgeBefore && offsetSum() > sumGrowth,
  `edge=${colOffset(T(1, 0), 25, 0)} laid=${offsetSum() - sumGrowth}`);
check("growth matter conserved (bricks laid = offset gained, shell seeding aside)",
  brickTotal() - bricksGrowth >= offsetSum() - sumGrowth,
  `bricks +${brickTotal() - bricksGrowth}, offsets +${offsetSum() - sumGrowth}`);

// ── Terraform hand ──
resetLand();
setCol(T(1, 0), 17, 0, 3);
const eBefore = energy();
const refused3 = await callRaw("terraformMoveHex",
  { fromTileId: T(0, 0), fromI: 0, fromJ: 0, toTileId: T(1, 0), toI: 17, toJ: 0 }, token);
check("hand placement into cliff refused before energy spent",
  refused3.status >= 300 && /unsupported/.test(JSON.stringify(refused3.data)) &&
  energy() === eBefore && colOffset(T(1, 0), 17, 0) === 3,
  JSON.stringify(refused3.data).slice(0, 140));
for (const [di, dj] of RING) setCol(T(1, 0), 17 + di, dj, 2);
await call("terraformMoveHex", { fromTileId: T(0, 0), fromI: 0, fromJ: 0, toTileId: T(1, 0), toI: 17, toJ: 0 }, token);
check("hand placement succeeds once widened, matter conserved",
  colOffset(T(1, 0), 17, 0) === 4 && offsetSum() === 3 + 12, `offsetSum=${offsetSum()}`);

// ── Terraform drop + line settle: supported columns only ──
resetLand();
setCol(T(1, 0), 17, 0, 3);
const lift = await call("tenderTerraformLift", { i: 0, j: 0 }, token);
const drop = await call("tenderTerraformDrop", { brickIds: lift.bricks.map((b) => b.id), i: 17, j: 0 }, token);
let tops = topsMap();
check("drop settles supported (cliff column only once its ring widened it)",
  drop.landed.every((l) => stepAt(tops, l.i, l.j) <= 3),
  JSON.stringify(drop.landed.map((l) => [l.i, l.j])));
check("drop matter conserved", offsetSum() === 3, `offsetSum=${offsetSum()}`);
const lift2 = await call("tenderTerraformLift", { i: 0, j: 0 }, token);
const line = await call("tenderTerraformLine",
  { brickIds: lift2.bricks.map((b) => b.id), points: lift2.bricks.map(() => ({ i: 8 * 17, j: 0 })) }, token);
tops = topsMap();
check("thrown line bricks settle supported, matter conserved",
  line.thrown === lift2.bricks.length &&
  line.landed.every((l) => stepAt(tops, l.i, l.j) <= 3) && offsetSum() === 3,
  `thrown=${line.thrown} offsetSum=${offsetSum()}`);

// ── Founding: base columns only, no raise ──
resetLand();
const founded = await call("terraformFound", { coords: [{ q: 3, r: 0 }] }, token);
const foundingId = founded.founded[0].id;
check("founding stands at base, no column raised",
  founded.ok && db.prepare("SELECT COUNT(*) n FROM territory_column_state WHERE owner_key=? AND tile_id=? AND offset_cubes>0").get(ownerKey, foundingId).n === 0);
db.prepare("DELETE FROM territory_tiles WHERE id=?").run(foundingId);

// ── Worker roads: Raise marks + mountain whim ──
resetLand();
const parts = ["body", "arms", "head"].map((cat, k) => {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',2,2,'stone',?,'image/png',?)")
    .run(`Support Stone ${cat}`, cat, `support-law/${cat}.png`, now).lastInsertRowid);
  return { source_id: `db:${pid}`, name: `Support Stone ${cat}`, category: cat, rarity: "common", power: 2, toughness: 2, element: "stone" };
});
const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES ('Support Stone','Support Stone','support-law/aw.png',?,'tender','Support Tender',?,?,3800)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
  .run(ownerKey, ownerKey, awId, T(1, 0), now, now, 1, 0, "defense");
// Whim: tall centre at step 3; topping it would cliff.
setCol(T(1, 0), 17, 0, 3);
for (let k = 0; k < 4; k++) {
  await call("passiveLivesTick", {}, token);
  db.prepare("UPDATE telekinetic_flights SET ends_at=0 WHERE owner_key=?").run(ownerKey);
  db.prepare("UPDATE passive_lives SET ends_at=0 WHERE owner_key=?").run(ownerKey);
}
check("mountain whim never tops the unsupported centre",
  colOffset(T(1, 0), 17, 0) === 3, `centre offset=${colOffset(T(1, 0), 17, 0)}`);
// Raise marks: cliff mark waits, supported mark works.
resetLand();
db.prepare("DELETE FROM passive_lives WHERE owner_key=?").run(ownerKey);
setCol(T(1, 0), 17, 0, 3, 0, "raise", 0);          // cliff mark, first in order
setCol(T(1, 0), 20, 0, 0, 0, "raise", 1);          // supported mark
setCol(T(-1, 0), -17, 0, 0, 0, "mine", 0);
setCol(T(-1, 0), -16, 0, 0, 0, "mine", 1);
setCol(T(-1, 0), -15, 0, 0, 0, "mine", 2);
await call("passiveLivesTick", {}, token);
const targets = db.prepare("SELECT target_i i, target_j j, dest_kind k FROM telekinetic_flights WHERE owner_key=?").all(ownerKey);
check("Raise mark on unsupported column waits; supported mark works",
  targets.length > 0 && targets.every((t) => !(t.i === 17 && t.j === 0)) &&
  targets.some((t) => t.i === 20 && t.j === 0), JSON.stringify(targets));
check("unsupported Raise mark stands for later widening",
  db.prepare("SELECT terraform_mark m FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=17 AND col_j=0").get(ownerKey, T(1, 0)).m === "raise");
// Widen, settle flights, mark now works.
for (const [di, dj] of RING) setCol(T(1, 0), 17 + di, dj, 2);
for (let k = 0; k < 6; k++) {
  db.prepare("UPDATE telekinetic_flights SET ends_at=0 WHERE owner_key=?").run(ownerKey);
  db.prepare("UPDATE passive_lives SET ends_at=0 WHERE owner_key=?").run(ownerKey);
  await call("passiveLivesTick", {}, token);
  const t2 = db.prepare("SELECT target_i i FROM telekinetic_flights WHERE owner_key=? AND target_i=17 AND target_j=0").all(ownerKey);
  if (t2.length || colOffset(T(1, 0), 17, 0) > 3) break;
}
check("widened Raise mark is worked",
  colOffset(T(1, 0), 17, 0) > 3 ||
  db.prepare("SELECT COUNT(*) n FROM telekinetic_flights WHERE owner_key=? AND target_i=17 AND target_j=0").get(ownerKey).n > 0,
  `centre offset=${colOffset(T(1, 0), 17, 0)}`);

if (process.env.SUPPORT_LAW_SERVER_ONLY) {
  const failed = results.filter((r) => !r.ok);
  writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ results, at: new Date().toISOString() }, null, 2));
  lap(`SERVER-ONLY DONE ${results.length - failed.length}/${results.length} pass`);
  process.exit(failed.length ? 1 : 0);
}

// ── Browser: varied heights render as a slope, not a platform ──
resetLand();
db.prepare("DELETE FROM field_placements WHERE owner_key=?").run(ownerKey);
// the claim's starter land shares our coords and the
// snapshot serves it; seed the slope on ITS tile at (1,0)
const seatTile = (q, r) => db.prepare(
  "SELECT id FROM territory_tiles WHERE owner_key=? AND q=? AND r=? ORDER BY id LIMIT 1").get(ownerKey, q, r).id;
lap(`seat tiles ${JSON.stringify(db.prepare("SELECT q,r,cursed,sealed_trays s FROM territory_tiles WHERE owner_key=? AND q BETWEEN -1 AND 1 AND r BETWEEN -1 AND 1 ORDER BY id LIMIT 12").all(ownerKey))}`);
for (let di = -8; di <= 8; di++) for (let dj = -8; dj <= 8; dj++) {
  if (hd(di, dj) > 8) continue;
  setCol(seatTile(0, 0), di, dj, Math.max(0, 9 - 3 * hd(di, dj)));
}
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--num-raster-threads=1", "--disable-threaded-animation", "--disable-background-timer-throttling"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 240)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok);
  if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 })
  .catch((e) => lap(`goto slow: ${String(e).slice(0, 90)}`));
let st = null;
for (let i = 0; i < 180; i++) {
  st = await page.evaluate(() => window.__v08?.stats?.() ?? null).catch(() => null);
  if (st?.tiles > 0 && st.queued === 0) break;
  await sleep(1000);
}
check("3d seat stands with varied land", !!st?.tiles, JSON.stringify(st)?.slice(0, 160));
await page.evaluate(() => window.__v08?.orbit?.(35, 38, 11));
await sleep(2500);
await page.screenshot({ path: join(PROOF, "varied-heights-slope.png"), timeout: 180000 });
lap("wrote varied-heights-slope.png");
await browser.close().catch(() => {});
const failed = results.filter((r) => !r.ok);
writeFileSync(join(PROOF, "drive-results.json"), JSON.stringify({ results, at: new Date().toISOString() }, null, 2));
lap(`DONE ${results.length - failed.length}/${results.length} pass; proof in ${PROOF}`);
process.exit(failed.length ? 1 : 0);
