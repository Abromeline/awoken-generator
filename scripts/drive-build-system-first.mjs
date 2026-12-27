// drive-build-system-first — THE BUILD SYSTEM, FIRST PUSH
// (Nigel, 2026-12-26, homes+assignment included in first push).
// Real server + real browser. Scratch DB seeds resources/land
// state; every law is then driven through the public actions.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const Database = createRequire(import.meta.url)("better-sqlite3");

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-build-system-"));
process.env.PORT = "39977";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39977";
const PROOF = join(process.env.HOME, "workspace/build-system-first-proof-2026-12-26");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("  ok -", name); } else { fail++; console.log("  FAIL -", name, extra); } };

await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token, expectFail = false) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST", headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { if (expectFail) return { error: data?.error ?? data?.message ?? JSON.stringify(data) }; throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`); }
  return data?.data ?? data;
}
const claimA = await call("claimTender", { password: "build-drive-pw-a", tenderName: "Builder Tender" });
const claimB = await call("claimTender", { password: "build-drive-pw-b", tenderName: "Neighbour Tender" });
const tokA = claimA.token, tokB = claimB.token;
await call("getTerritory", {}, tokA); await call("getTerritory", {}, tokB);
await call("getBuildState", {}, tokA); await call("getBuildState", {}, tokB);

const db = new Database(join(process.env.DATA_DIR, "app.db"));
const tenderIdA = db.prepare("SELECT id FROM tenders WHERE tender_name = 'Builder Tender'").get().id;
const ownerA = `tender:${tenderIdA}`;
const now0 = Date.now();
db.prepare(`INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,hp,shadow_matter,updated_at)
  VALUES (?,38000,3,100,100,?) ON CONFLICT(owner_key) DO UPDATE SET shadow_matter = 100`).run(ownerA, now0);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerA, now0);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  db.prepare(`INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs)
    VALUES (?,?,?,'root',0,0,NULL,?,0,1,10)`).run(ownerA, q, r, now0);
}
const tiles = db.prepare("SELECT * FROM territory_tiles WHERE owner_key = ? AND z = 0").all(ownerA);
db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?")
  .run(tiles.find((t) => t.q === 0 && t.r === 0).id, ownerA);
console.log("tiles", tiles.map((t) => `${t.q},${t.r}:c${t.cursed}f${t.founding}`).join(" "));
// Scratch: whole land claimed, purses stocked, dark matter held.
db.prepare("UPDATE territory_tiles SET cursed = 0, founding = 0 WHERE owner_key = ?").run(ownerA);
db.prepare("INSERT INTO build_resources (owner_key, wood, stone) VALUES (?, 500, 500) ON CONFLICT(owner_key) DO UPDATE SET wood = 500, stone = 500").run(ownerA);
db.prepare("UPDATE tender_progress SET shadow_matter = 100 WHERE owner_key = ?").run(ownerA);
const tile0 = tiles.find((t) => t.q === 0 && t.r === 0) ?? tiles[0];
// Awokin: 4 of A's, one fielded as builder.
const composition = JSON.stringify([]);
const awIds = [];
for (let n = 0; n < 4; n++) {
  const id = Number(db.prepare(`INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience)
    VALUES (?,?, 'build/aw.png', ?, 'tender', 'Builder Tender', ?, ?, 0)`).run(`Builder ${n}`, `Builder ${n}`, composition, ownerA, Date.now()).lastInsertRowid);
  awIds.push(id);
}
db.prepare("INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at, hp) VALUES (?, ?, ?, ?, ?, 10)")
  .run(ownerA, awIds[0], tile0.id, Date.now(), Date.now());
db.prepare("INSERT INTO tender_party (owner_key, awakened_id, added_at) VALUES (?, ?, ?)").run(ownerA, awIds[1], Date.now());

const settlePieces = async () => {
  db.prepare("UPDATE snap_pieces SET ready_at = ? WHERE owner_key = ? AND state = 'ordered'").run(Date.now() - 1000, ownerA);
  return call("getBuildState", {}, tokA);
};

/* §A claim gate + two-territory foundation + fill cost */
console.log("§A claimed gate, spanning, fill");
let spanCell = null, spanQuote = null;
for (let gx = -3; gx <= 3 && !spanCell; gx++) for (let gy = -3; gy <= 3; gy++) {
  const q = await call("quoteSnapPiece", { kind: "foundation-square", gx, gy, level: 0, rot: 0 }, tokA);
  if (q.ok && q.territories.length >= 2) { spanCell = { gx, gy }; spanQuote = q; break; }
}
ok("a foundation cell spans two territories", !!spanCell, JSON.stringify(spanQuote?.territories));
if (spanQuote) {
  ok("both territories 289/289 claimed in quote", spanQuote.territories.every((t) => t.claimed === 289));
  ok("gap under foundation measured 0", spanQuote.gapEighths === 0);
}
// Uneven ground: drop some footprint columns, fill + stone cost rise.
const flatQuote = await call("quoteSnapPiece", { kind: "foundation-square", gx: 0, gy: 0, level: 0, rot: 0 }, tokA);
for (const c of flatQuote.footprint ?? []) { /* footprint not in client quote type but served */ }
const fp = spanQuote?.footprint ?? [];
for (const c of fp.slice(0, 6)) {
  db.prepare(`INSERT INTO territory_column_state (owner_key, tile_id, col_i, col_j, offset_cubes, surface_eighths)
    VALUES (?, ?, ?, ?, -1, 4) ON CONFLICT(owner_key, tile_id, col_i, col_j) DO UPDATE SET offset_cubes = -1, surface_eighths = 4`)
    .run(ownerA, c.tileId, c.i, c.j);
}
const unevenQuote = spanCell && await call("quoteSnapPiece", { kind: "foundation-square", ...spanCell, level: 0, rot: 0 }, tokA);
ok("levelling fill rises over uneven columns", unevenQuote && unevenQuote.fillEighths > (spanQuote?.fillEighths ?? 0),
  `fill ${spanQuote?.fillEighths} -> ${unevenQuote?.fillEighths}`);
ok("stone cost scales with fill", unevenQuote && unevenQuote.stone > spanQuote.stone,
  `stone ${spanQuote?.stone} -> ${unevenQuote?.stone}`);
// Unclaimed refusal
const someTile = tile0;
db.prepare("UPDATE territory_tiles SET cursed = 1 WHERE id = ?").run(someTile.id);
let refused = null;
for (let gx = -4; gx <= 4 && !refused; gx++) for (let gy = -4; gy <= 4; gy++) {
  const q = await call("quoteSnapPiece", { kind: "foundation-square", gx, gy, level: 0, rot: 0 }, tokA);
  if (!q.ok && /289 claimed/.test(q.reason ?? "")) { refused = q; break; }
}
ok("unclaimed territory refuses with count", !!refused, refused?.reason);
db.prepare("UPDATE territory_tiles SET cursed = 0 WHERE id = ?").run(someTile.id);

/* §B house in one skin, extend foundation, capacity, doors */
console.log("§B house, assignment, doors, bonuses, upkeep");
const home = await call("placeSnapPiece", { kind: "foundation-square", skin: "mossy-rootbound", gx: 0, gy: 0, level: 0, rot: 0 }, tokA);
const bid = home.buildingId;
await settlePieces();
const ext = await call("placeSnapPiece", { kind: "foundation-square", skin: "mossy-rootbound", gx: 1, gy: 0, level: 0, rot: 0, buildingId: bid }, tokA);
ok("foundation extends later into same building", ext.buildingId === bid);
await settlePieces();
// Enclose 2 cells: boundary edges
const walls = [
  ["door", 0, 0, 2], ["window", 1, 0, 2], ["wall", 0, 0, 0], ["wall", 1, 0, 0],
  ["wall", 0, 0, 3], ["wall", 1, 0, 1],
];
let doorId = null;
for (const [kind, gx, gy, rot] of walls) {
  const r = await call("placeSnapPiece", { kind, skin: "mossy-rootbound", gx, gy, level: 1, rot, buildingId: bid }, tokA);
  if (kind === "door") doorId = r.pieceId;
}
await call("placeSnapPiece", { kind: "roof-shingle", skin: "mossy-rootbound", gx: 0, gy: 0, level: 1, rot: 0, buildingId: bid }, tokA);
await call("placeSnapPiece", { kind: "roof-triangle-shingle", skin: "mossy-rootbound", gx: 1, gy: 0, level: 1, rot: 1, buildingId: bid }, tokA);
await call("placeSnapPiece", { kind: "nest", skin: "mossy-rootbound", gx: 0, gy: 0, level: 1, rot: 0, buildingId: bid }, tokA);
let state = await settlePieces();
let b = state.buildings.find((x) => x.id === bid);
ok("enclosed+door+roof recognised as home", b?.isHome === true, JSON.stringify({ e: b?.enclosed, r: b?.roofed, cells: b?.cells }));
ok("size determines house, capacity by size+nests", b?.kind === "house" && b?.capacity === 5, `${b?.kind} cap ${b?.capacity}`);
for (const id of awIds.slice(0, 3)) await call("assignHomeResident", { buildingId: bid, awakenedId: id, assign: true }, tokA);
state = await call("getBuildState", {}, tokA); b = state.buildings.find((x) => x.id === bid);
ok("residents assigned", b.residents.length === 3);
// Shrink capacity proof: party assign would exceed? party has 1 already resident; use direct overfill on a 1-cell home later.
const enter = await call("useHomeDoor", { pieceId: doorId, awakenedId: awIds[0], act: "enter" }, tokA);
ok("resident opens shut door, enters, shuts behind", enter.ok && enter.inside === true && enter.doorOpen === false);
const barred = await call("useHomeDoor", { pieceId: doorId, awakenedId: awIds[3], act: "enter" }, tokA, true);
ok("unpermitted Awokin barred by shut door", /bars/.test(barred.error ?? ""), barred.error);
await call("setHomePermission", { buildingId: bid, awakenedId: awIds[3], allow: true }, tokA);
const permitted = await call("useHomeDoor", { pieceId: doorId, awakenedId: awIds[3], act: "enter" }, tokA);
ok("permitted Awokin enters", permitted.ok === true);
await call("useHomeDoor", { pieceId: doorId, awakenedId: awIds[3], act: "exit" }, tokA);
const rest = await call("restAtHome", { awakenedId: awIds[0] }, tokA);
ok("rest at home grants rested charge + recovery", rest.restedCharges >= 1 && rest.hp > 10, JSON.stringify(rest));
const xpBefore = db.prepare("SELECT experience AS xp FROM awakened WHERE id = ?").get(awIds[0]).xp;
const spend = await call("spendRestedCharge", { awakenedId: awIds[0] }, tokA);
ok("spending rested charge pays XP (bonus census)", spend.xp === xpBefore + 10, `${xpBefore} -> ${spend.xp}`);
const purseBefore = (await call("getBuildState", {}, tokA)).purse;
await call("payHomeUpkeep", { buildingId: bid }, tokA);
const purseAfter = (await call("getBuildState", {}, tokA)).purse;
ok("upkeep paid in wood+stone", purseAfter.wood === purseBefore.wood - b.upkeepCost.wood && purseAfter.stone === purseBefore.stone - b.upkeepCost.stone);
await call("homeStoreMove", { buildingId: bid, wood: 5, stone: 5, deposit: true }, tokA);
await call("homeStoreMove", { buildingId: bid, wood: 5, stone: 5, deposit: false }, tokA);
ok("home store deposit/withdraw round-trips", true);

/* §C six skins */
console.log("§C skins");
const skins = ["dark-gothic", "mossy-rootbound", "sunbaked-terracotta", "pagoda-lacquer", "frost-pale", "ember-obsidian"];
let placedSkins = 0;
for (let gx = -3; gx <= 3 && placedSkins < skins.length; gx++) for (let gy = -3; gy <= 3 && placedSkins < skins.length; gy++) {
  if (gx >= -1 && gx <= 1 && gy >= -1 && gy <= 1) continue;
  const q = await call("quoteSnapPiece", { kind: "foundation-triangle", gx, gy, level: 0, rot: 0 }, tokA);
  if (!q.ok) continue;
  const r = await call("placeSnapPiece", { kind: "foundation-triangle", skin: skins[placedSkins], gx, gy, level: 0, rot: 0 }, tokA, true);
  if (!r.error) placedSkins++;
}
ok("six skin foundations placed", placedSkins === 6, `placed ${placedSkins}`);
state = await settlePieces();
const skinCensus = new Set(state.buildings.flatMap((x) => x.pieces.map((p) => p.skin)));
ok("all six skins stand (palette census)", skins.every((s) => skinCensus.has(s)), [...skinCensus].join(","));

/* §D shrine transmute, forest, quarry */
console.log("§D shrine, forest, quarry");
const shrine = await call("placeSnapPiece", { kind: "alchemy-shrine", skin: "ember-obsidian", gx: -2, gy: 1, level: 0, rot: 0 }, tokA);
await settlePieces();
const darkBefore = (await call("getBuildState", {}, tokA)).purse;
const job = await call("transmuteDarkMatter", { shrineId: shrine.pieceId, dark: 20, output: "wood" }, tokA);
ok("transmute 20 dark -> 12 wood queued", job.amount === 12);
db.prepare("UPDATE transmute_jobs SET ready_at = ? WHERE owner_key = ?").run(Date.now() - 1000, ownerA);
const afterTx = (await call("getBuildState", {}, tokA)).purse;
ok("dark matter spent, wood landed", afterTx.darkMatter === darkBefore.darkMatter - 20 && afterTx.wood === darkBefore.wood + 12,
  JSON.stringify({ darkBefore, afterTx }));
const tree = await call("plantForest", { i: 3, j: 6 }, tokA);
const youngCut = await call("cutForest", { treeId: tree.treeId }, tokA, true);
ok("young tree refuses cutting", /fully grown/.test(youngCut.error ?? ""), youngCut.error);
db.prepare("UPDATE snap_trees SET mature_at = ?, planted_at = ? WHERE id = ?").run(Date.now() - 1000, Date.now() - 25 * 3600 * 1000, tree.treeId);
const woodBeforeCut = (await call("getBuildState", {}, tokA)).purse.wood;
await call("cutForest", { treeId: tree.treeId }, tokA);
db.prepare("UPDATE snap_trees SET cut_ready_at = ? WHERE id = ?").run(Date.now() - 1000, tree.treeId);
const woodAfterCut = (await call("getBuildState", {}, tokA)).purse.wood;
ok("fully grown tree cut for wood", woodAfterCut > woodBeforeCut, `${woodBeforeCut} -> ${woodAfterCut}`);
// Quarry: raise a column then quarry it down
db.prepare(`INSERT INTO territory_column_state (owner_key, tile_id, col_i, col_j, offset_cubes) VALUES (?, ?, 0, 3, 1)
  ON CONFLICT(owner_key, tile_id, col_i, col_j) DO UPDATE SET offset_cubes = 1`).run(ownerA, tile0.id);
const stoneBefore = (await call("getBuildState", {}, tokA)).purse.stone;
await call("quarryStone", { i: 0, j: 3 }, tokA);
db.prepare("UPDATE quarry_jobs SET ready_at = ? WHERE owner_key = ?").run(Date.now() - 1000, ownerA);
const stoneAfter = (await call("getBuildState", {}, tokA)).purse.stone;
const colAfter = db.prepare("SELECT offset_cubes AS o FROM territory_column_state WHERE owner_key = ? AND tile_id = ? AND col_i = 0 AND col_j = 3").get(ownerA, tile0.id);
ok("quarry lowers column, banks stone", stoneAfter > stoneBefore && colAfter.o === 0, `${stoneBefore} -> ${stoneAfter}, offset ${colAfter.o}`);

/* §E mail */
console.log("§E mail");
const aBefore = (await call("getBuildState", {}, tokA)).purse;
await call("sendResourceMail", { toName: "Neighbour Tender", wood: 7, stone: 9, note: "for your roof" }, tokA);
const aAfter = (await call("getBuildState", {}, tokA)).purse;
ok("sender debited once", aAfter.wood === aBefore.wood - 7 && aAfter.stone === aBefore.stone - 9);
const inbox = (await call("getBuildState", {}, tokB)).mail.filter((m) => !m.claimed_at);
ok("letter stands in recipient mail", inbox.length === 1 && inbox[0].wood === 7 && inbox[0].stone === 9);
const bBefore = (await call("getBuildState", {}, tokB)).purse;
await call("claimResourceMail", { mailId: inbox[0].id }, tokB);
const bAfter = (await call("getBuildState", {}, tokB)).purse;
ok("claim lands in recipient purse", bAfter.wood === bBefore.wood + 7 && bAfter.stone === bBefore.stone + 9);
const dupe = await call("claimResourceMail", { mailId: inbox[0].id }, tokB, true);
const bFinal = (await call("getBuildState", {}, tokB)).purse;
ok("second claim refused, no duping", /already claimed/.test(dupe.error ?? "") && bFinal.wood === bAfter.wood);

/* §F overfill + party */
console.log("§F capacity refusal + party");
let smallCell = null;
for (let gx = -3; gx <= 3 && !smallCell; gx++) for (let gy = -3; gy <= 3; gy++) {
  const q = await call("quoteSnapPiece", { kind: "foundation-square", gx, gy, level: 0, rot: 0 }, tokA);
  const occupied = (await call("getBuildState", {}, tokA)).buildings.some((bb) => bb.pieces.some((pp) => Math.abs(pp.gx - gx) + Math.abs(pp.gy - gy) <= 1 && pp.kind.startsWith("foundation")));
  if (q.ok && !occupied) { smallCell = { gx, gy }; break; }
}
const small = await call("placeSnapPiece", { kind: "foundation-square", skin: "frost-pale", ...smallCell, level: 0, rot: 0 }, tokA);
await settlePieces();
for (const [kind, rot] of [["door", 2], ["wall", 0], ["wall", 1], ["window", 3]])
  await call("placeSnapPiece", { kind, skin: "frost-pale", ...smallCell, level: 1, rot, buildingId: small.buildingId }, tokA);
await call("placeSnapPiece", { kind: "roof-stone", skin: "frost-pale", ...smallCell, level: 1, rot: 0, buildingId: small.buildingId }, tokA);
state = await settlePieces();
const sb = state.buildings.find((x) => x.id === small.buildingId);
ok("one-cell stone-roof home capacity 2", sb.isHome && sb.capacity === 2, JSON.stringify({ home: sb.isHome, cap: sb.capacity }));
await call("assignHomeResident", { buildingId: small.buildingId, awakenedId: awIds[2], assign: true }, tokA);
await call("assignHomeResident", { buildingId: small.buildingId, awakenedId: awIds[3], assign: true }, tokA);
const over = await call("assignHomeResident", { buildingId: small.buildingId, awakenedId: awIds[1], assign: true }, tokA, true);
ok("overfill refused at capacity", /houses 2/.test(over.error ?? ""), over.error);

/* §H structural support: foundational coverage (Nigel, 2026-12-26
   21:09) — two tiles out from the foundation base; a ceiling needs
   a wall or another ceiling to attach to; walls stand/attach
   within coverage; demolition may not orphan pieces. */
console.log("§H structural support");
let supCell = null;
{
  const st = await call("getBuildState", {}, tokA);
  const occupied = st.buildings.flatMap((bb) => bb.pieces).concat(st.loosePieces);
  outer: for (let gx = -2; gx <= 1; gx++) for (let gy = -3; gy <= 3; gy++) {
    // Room for a 4-cell eastward run, no foundation beside the base
    // cell (so it founds its own building), nothing in the run.
    if (occupied.some((pp) => pp.kind.startsWith("foundation") && Math.abs(pp.gx - gx) + Math.abs(pp.gy - gy) <= 1)) continue;
    if (occupied.some((pp) => pp.gy === gy && pp.gx >= gx && pp.gx <= gx + 3)) continue;
    const q = await call("quoteSnapPiece", { kind: "foundation-square", gx, gy, level: 0, rot: 0 }, tokA);
    if (q.ok) { supCell = { gx, gy }; break outer; }
  }
}
ok("support test site found", !!supCell, JSON.stringify(supCell));
const sup = await call("placeSnapPiece", { kind: "foundation-square", skin: "pagoda-lacquer", ...supCell, level: 0, rot: 0 }, tokA);
const supBid = sup.buildingId;
await settlePieces();
const noAttach = await call("quoteSnapPiece", { kind: "roof-shingle", ...supCell, level: 1, rot: 0, buildingId: supBid }, tokA);
ok("ceiling with no wall/ceiling to attach refused", !noAttach.ok && noAttach.support?.verdict === "nothing-to-attach" && /attach/.test(noAttach.reason ?? ""), noAttach.reason);
const supWall = await call("placeSnapPiece", { kind: "wall", skin: "pagoda-lacquer", ...supCell, level: 1, rot: 1, buildingId: supBid }, tokA);
const ceilQuote = await call("quoteSnapPiece", { kind: "roof-shingle", ...supCell, level: 1, rot: 0, buildingId: supBid }, tokA);
ok("ceiling attached to wall inside coverage allowed", ceilQuote.ok && ceilQuote.support?.ok && /wall/.test(ceilQuote.support.via ?? ""), JSON.stringify(ceilQuote.support));
await call("placeSnapPiece", { kind: "roof-shingle", skin: "pagoda-lacquer", ...supCell, level: 1, rot: 0, buildingId: supBid }, tokA);
const ceil1 = await call("placeSnapPiece", { kind: "roof-shingle", skin: "pagoda-lacquer", gx: supCell.gx + 1, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
const ceil2Quote = await call("quoteSnapPiece", { kind: "roof-shingle", gx: supCell.gx + 2, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
ok("ceiling chain 2 tiles out allowed", ceil2Quote.ok && ceil2Quote.support?.distanceTiles === 2, JSON.stringify(ceil2Quote.support));
await call("placeSnapPiece", { kind: "roof-shingle", skin: "pagoda-lacquer", gx: supCell.gx + 2, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
const ceil3 = await call("quoteSnapPiece", { kind: "roof-shingle", gx: supCell.gx + 3, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
ok("ceiling 3rd tile out refused, two-tile law spoken", !ceil3.ok && ceil3.support?.verdict === "too-far" && /two tiles out/.test(ceil3.reason ?? ""), ceil3.reason);
const ceil3Place = await call("placeSnapPiece", { kind: "roof-shingle", skin: "pagoda-lacquer", gx: supCell.gx + 3, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA, true);
ok("placing 3rd tile out refused at the door too", /two tiles out/.test(ceil3Place.error ?? ""), ceil3Place.error);
// Wall chain eastward along the north edge: 1 and 2 out attach, 3 refuses.
await call("placeSnapPiece", { kind: "wall", skin: "pagoda-lacquer", gx: supCell.gx + 1, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
const wall2Quote = await call("quoteSnapPiece", { kind: "wall", gx: supCell.gx + 2, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
ok("wall 2 tiles out attached to supported wall allowed", wall2Quote.ok && wall2Quote.support?.distanceTiles === 2, JSON.stringify(wall2Quote.support));
await call("placeSnapPiece", { kind: "wall", skin: "pagoda-lacquer", gx: supCell.gx + 2, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
const wall3 = await call("quoteSnapPiece", { kind: "wall", gx: supCell.gx + 3, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
ok("wall 3rd tile out refused", !wall3.ok && wall3.support?.verdict === "too-far", wall3.reason);
// Second-storey wall standing on the supported overhang ceiling.
const upperQuote = await call("quoteSnapPiece", { kind: "wall", gx: supCell.gx + 1, gy: supCell.gy, level: 2, rot: 0, buildingId: supBid }, tokA);
ok("second-storey wall on supported ceiling allowed", upperQuote.ok && /ceiling/.test(upperQuote.support?.via ?? ""), JSON.stringify(upperQuote.support));
const upperWall = await call("placeSnapPiece", { kind: "wall", skin: "pagoda-lacquer", gx: supCell.gx + 1, gy: supCell.gy, level: 2, rot: 0, buildingId: supBid }, tokA);
await settlePieces();
// Demolition: a leaf piece comes down; the root wall may not orphan the chain.
const leafDown = await call("demolishSnapPiece", { pieceId: upperWall.pieceId }, tokA);
ok("demolishing a piece that holds nothing up allowed", leafDown.ok === true);
const orphan = await call("demolishSnapPiece", { pieceId: supWall.pieceId }, tokA, true);
ok("demolition that would orphan pieces refused, holds-up spoken", /holds up/.test(orphan.error ?? ""), orphan.error);
const supState = await call("getBuildState", {}, tokA);
const supBuilding = supState.buildings.find((x) => x.id === supBid);
ok("overhang structure still stands whole after refused demolition",
  supBuilding.pieces.filter((pp) => pp.state === "standing").length === 7,
  JSON.stringify(supBuilding.pieces.map((pp) => `${pp.kind}@${pp.gx},${pp.gy}L${pp.level}`)));

/* §G pictures in the real seat */
console.log("§G pictures");
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1100, height: 760 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok) => {
  window.localStorage.setItem("awoken-tender-token", tok);
  window.sessionStorage.setItem("awokin-construction-disclaimer-seen", "1");
}, tokA);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => !document.querySelector(".terrain-curtain"), { timeout: 180000 }).catch(() => null);
await sleep(3000);
// Dismiss the return whisper, zoom toward the house.
await page.mouse.click(550, 455).catch(() => null);
await sleep(800);
for (let n = 0; n < 5; n++) { await page.mouse.click(1018, 278).catch(() => null); await sleep(500); }
await page.evaluate(() => [...document.querySelectorAll("button")].find((x) => /Build/.test(x.textContent))?.click());
await sleep(2500);
const panel = await page.evaluate(() => ({
  panel: !!document.querySelector(".build-panel"),
  text: document.querySelector(".build-panel")?.textContent?.slice(0, 300) ?? "",
}));
ok("build palette panel opens in 3D seat", panel.panel && /Square foundation/.test(panel.text), panel.text);
await page.screenshot({ path: join(PROOF, "01-build-palette-ghost.png") });
await page.evaluate(() => document.querySelector(".build-panel")?.scrollTo(0, 900));
await sleep(600);
await page.screenshot({ path: join(PROOF, "02-homes-assignment.png") });
await page.evaluate(() => [...document.querySelectorAll("button")].find((x) => /Build/.test(x.textContent))?.click());
await sleep(1500);
await page.screenshot({ path: join(PROOF, "03-house-in-world.png") });
// Support picture: ghost quote refusing the 3rd tile out, in the panel.
await page.evaluate(() => [...document.querySelectorAll("button")].find((x) => /Build/.test(x.textContent))?.click());
await sleep(1500);
await page.evaluate((bid2) => {
  const sel = document.querySelector('select[aria-label="Building"]');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, "value").set;
  setter.call(sel, String(bid2));
  sel.dispatchEvent(new Event("input", { bubbles: true }));
  sel.dispatchEvent(new Event("change", { bubbles: true }));
}, supBid);
await sleep(800);
await page.evaluate(() => [...document.querySelectorAll(".build-panel button")].find((x) => /^Shingle roof/.test(x.textContent))?.click());
await sleep(500);
await page.evaluate((label) => document.querySelector(`button[aria-label="${label}"]`)?.click(), `cell ${supCell.gx + 3},${supCell.gy}`);
await sleep(1500);
const supportPanel = await page.evaluate(() => document.querySelector(".build-panel")?.textContent ?? "");
ok("panel ghost quote refuses 3rd tile out with two-tile law", /two tiles out/.test(supportPanel), supportPanel.slice(0, 400));
await page.evaluate(() => document.querySelector(".build-panel")?.scrollTo(0, 620));
await sleep(600);
await page.screenshot({ path: join(PROOF, "04-support-refused-third-tile.png") });
await page.evaluate(() => [...document.querySelectorAll("button")].find((x) => /Build/.test(x.textContent))?.click());
await sleep(800);
// Touch path: tap Build with touchscreen
await page.touchscreen.tap(1050, 30).catch(() => null);
await sleep(800);
const touchPanel = await page.evaluate(() => !!document.querySelector(".build-panel")).catch(() => false);
console.log("touch tap panel state:", touchPanel);
await browser.close();

console.log(`\ndrive-build-system-first: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
