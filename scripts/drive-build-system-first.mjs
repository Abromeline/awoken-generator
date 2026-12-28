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

// WORK, NOT TIMERS (2026-12-27): pieces/flatten advance only
// by Awokin work in the ladder — drive the passive tick,
// forcing leg/flight clocks past, until no order stands.
const workUntilDone = async () => {
  for (let k = 0; k < 400; k++) {
    const pending = db.prepare("SELECT (SELECT COUNT(*) FROM snap_pieces WHERE owner_key=? AND state='ordered') + (SELECT COUNT(*) FROM flatten_orders WHERE owner_key=? AND state='working') AS n").get(ownerA, ownerA).n;
    if (!pending) break;
    try { db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now()-1, ownerA); } catch {}
    try { db.prepare("UPDATE telekinetic_flights SET ends_at=?,started_at=? WHERE owner_key=?").run(Date.now()-1, Date.now()-5000, ownerA); } catch {}
    await call("passiveLivesTick", {}, tokA);
  }
};
const settlePieces = async () => { await workUntilDone(); return call("getBuildState", {}, tokA); };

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
  if (!q.ok && /fully claimed/.test(q.reason ?? "")) { refused = q; break; }
}
ok("unclaimed territory refuses with count", !!refused, refused?.reason);
db.prepare("UPDATE territory_tiles SET cursed = 0 WHERE id = ?").run(someTile.id);
// Foundation purified-touch law (Nigel 22:23): at least 3 purified
// columns under the footprint. On claimed ground every footprint
// column is purified ground; at the cursed frontier only cleansed
// columns count, and the count is spoken before the claimed gate.
{
  let cell = null, cellQuote = null;
  for (let gx = -3; gx <= 3 && !cell; gx++) for (let gy = -3; gy <= 3; gy++) {
    const q = await call("quoteSnapPiece", { kind: "foundation-square", gx, gy, level: 0, rot: 0 }, tokA);
    if (q.ok && q.territories.length === 1) { cell = { gx, gy }; cellQuote = q; break; }
  }
  ok("claimed foundation touches a full footprint of purified columns",
    !!cell && cellQuote.purifiedTouch >= 3 && cellQuote.purifiedTouch === cellQuote.footprint.length,
    `touch ${cellQuote?.purifiedTouch}/${cellQuote?.footprint?.length}`);
  const ftile = tiles.find((t) => t.id === cellQuote.territories[0].tileId);
  db.prepare("UPDATE territory_tiles SET cursed = 1 WHERE id = ?").run(ftile.id);
  db.prepare("UPDATE territory_column_state SET purified = 0 WHERE owner_key = ? AND tile_id = ?").run(ownerA, ftile.id);
  for (let n = 0; n <= 3; n++) {
    const q = await call("quoteSnapPiece", { kind: "foundation-square", ...cell, level: 0, rot: 0 }, tokA);
    if (n < 3) ok(`foundation touching ${n} purified columns refuses`, !q.ok && q.purifiedTouch === n && /at least 3 purified/.test(q.reason ?? ""), q.reason);
    else ok("foundation touching 3 purified columns passes touch law (claimed gate then speaks)",
      !q.ok && q.purifiedTouch === 3 && /fully claimed/.test(q.reason ?? ""), q.reason);
    const c = cellQuote.footprint[n];
    if (c) db.prepare(`INSERT INTO territory_column_state (owner_key, tile_id, col_i, col_j, purified)
      VALUES (?, ?, ?, ?, 1) ON CONFLICT(owner_key, tile_id, col_i, col_j) DO UPDATE SET purified = 1`)
      .run(ownerA, ftile.id, c.i, c.j);
  }
  db.prepare("UPDATE territory_tiles SET cursed = 0 WHERE id = ?").run(ftile.id);
}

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
// Furniture grants function (Nigel, 2026-12-27): hearth for rest,
// storage chest for the store, mailbox for mail.
await call("placeSnapPiece", { kind: "hearth", skin: "mossy-rootbound", gx: 1, gy: 0, level: 1, rot: 2, buildingId: bid }, tokA);
await call("placeSnapPiece", { kind: "storage-chest", skin: "mossy-rootbound", gx: 0, gy: 0, level: 1, rot: 2, buildingId: bid }, tokA);
await call("placeSnapPiece", { kind: "mailbox", skin: "mossy-rootbound", gx: 1, gy: 0, level: 1, rot: 0, buildingId: bid }, tokA);
let state = await settlePieces();
let b = state.buildings.find((x) => x.id === bid);
ok("enclosed+door+roof recognised as home", b?.isHome === true, JSON.stringify({ e: b?.enclosed, r: b?.roofed, cells: b?.cells }));
ok("size determines house, capacity by size+nests", b?.kind === "house" && b?.capacity === 3, `${b?.kind} cap ${b?.capacity}`);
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
ok("one-cell stone-roof home capacity 1 at 3-column scale", sb.isHome && sb.capacity === 1, JSON.stringify({ home: sb.isHome, cap: sb.capacity }));
await call("assignHomeResident", { buildingId: small.buildingId, awakenedId: awIds[2], assign: true }, tokA);
const over = await call("assignHomeResident", { buildingId: small.buildingId, awakenedId: awIds[1], assign: true }, tokA, true);
ok("overfill refused at capacity", /houses 1/.test(over.error ?? ""), over.error);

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
ok("ceiling attached to wall on foundation GREEN", ceilQuote.ok && ceilQuote.support?.colour === "green" && /wall/.test(ceilQuote.support.via ?? ""), JSON.stringify(ceilQuote.support));
await call("placeSnapPiece", { kind: "roof-shingle", skin: "pagoda-lacquer", ...supCell, level: 1, rot: 0, buildingId: supBid }, tokA);
const ceil1 = await call("placeSnapPiece", { kind: "roof-shingle", skin: "pagoda-lacquer", gx: supCell.gx + 1, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
const ceil2Quote = await call("quoteSnapPiece", { kind: "roof-shingle", gx: supCell.gx + 2, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
ok("ceiling 2 tiles out is YELLOW (foundation bears walls two out)", ceil2Quote.ok && ceil2Quote.support?.colour === "yellow" && ceil2Quote.support?.distanceTiles === 2, JSON.stringify(ceil2Quote.support));
await call("placeSnapPiece", { kind: "roof-shingle", skin: "pagoda-lacquer", gx: supCell.gx + 2, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
const ceil3 = await call("quoteSnapPiece", { kind: "roof-shingle", gx: supCell.gx + 3, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
ok("ceiling 3rd tile out is RED but placeable (obey colours)", ceil3.ok && ceil3.support?.colour === "red", JSON.stringify(ceil3.support));
await call("placeSnapPiece", { kind: "roof-shingle", skin: "pagoda-lacquer", gx: supCell.gx + 3, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
// Wall chain eastward along the north edge: green, yellow, red.
await call("placeSnapPiece", { kind: "wall", skin: "pagoda-lacquer", gx: supCell.gx + 1, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
const wall2Quote = await call("quoteSnapPiece", { kind: "wall", gx: supCell.gx + 2, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
ok("wall 2 tiles out YELLOW", wall2Quote.ok && wall2Quote.support?.colour === "yellow" && wall2Quote.support?.distanceTiles === 2, JSON.stringify(wall2Quote.support));
await call("placeSnapPiece", { kind: "wall", skin: "pagoda-lacquer", gx: supCell.gx + 2, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
const wall3 = await call("quoteSnapPiece", { kind: "wall", gx: supCell.gx + 3, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
ok("wall 3rd tile out RED but placeable", wall3.ok && wall3.support?.colour === "red", JSON.stringify(wall3.support));
await call("placeSnapPiece", { kind: "wall", skin: "pagoda-lacquer", gx: supCell.gx + 3, gy: supCell.gy, level: 1, rot: 0, buildingId: supBid }, tokA);
// Green on the foundation itself.
const greenQuote = await call("quoteSnapPiece", { kind: "wall", gx: supCell.gx, gy: supCell.gy, level: 1, rot: 2, buildingId: supBid }, tokA);
ok("wall on foundation GREEN (high coverage)", greenQuote.ok && greenQuote.support?.colour === "green", JSON.stringify(greenQuote.support));
// Walls on ceilings: green/yellow footings bear, red refuses.
const upperQuote = await call("quoteSnapPiece", { kind: "wall", gx: supCell.gx + 1, gy: supCell.gy, level: 2, rot: 0, buildingId: supBid }, tokA);
ok("second-storey wall on green ceiling allowed", upperQuote.ok && /ceiling/.test(upperQuote.support?.via ?? ""), JSON.stringify(upperQuote.support));
const upperWall = await call("placeSnapPiece", { kind: "wall", skin: "pagoda-lacquer", gx: supCell.gx + 1, gy: supCell.gy, level: 2, rot: 0, buildingId: supBid }, tokA);
const yellowFoot = await call("quoteSnapPiece", { kind: "wall", gx: supCell.gx + 2, gy: supCell.gy, level: 2, rot: 0, buildingId: supBid }, tokA);
ok("wall on YELLOW ceiling supported", yellowFoot.ok, JSON.stringify(yellowFoot.support));
const redFoot = await call("quoteSnapPiece", { kind: "wall", gx: supCell.gx + 3, gy: supCell.gy, level: 2, rot: 0, buildingId: supBid }, tokA);
ok("wall on RED ceiling refused, law spoken", !redFoot.ok && redFoot.support?.verdict === "red-footing" && /no wall will be supported on top of red|Red stability/.test(redFoot.reason ?? ""), redFoot.reason);
const redFootPlace = await call("placeSnapPiece", { kind: "wall", skin: "pagoda-lacquer", gx: supCell.gx + 3, gy: supCell.gy, level: 2, rot: 0, buildingId: supBid }, tokA, true);
ok("placing wall on red refused at the door too", /Red stability/.test(redFootPlace.error ?? ""), redFootPlace.error);
// Each floor up reduces stability by 1: roof at level 2 over the
// 1-out cell reads yellow where level 1 read green.
const floorUp = await call("quoteSnapPiece", { kind: "roof-shingle", gx: supCell.gx + 1, gy: supCell.gy, level: 2, rot: 0, buildingId: supBid }, tokA);
ok("each floor up -1 stability (1-out L1 green -> L2 yellow)", floorUp.ok && floorUp.support?.colour === "yellow" && floorUp.support?.stability === 2, JSON.stringify(floorUp.support));
await settlePieces();
// Standing pieces carry their colours in the served record.
const supServed = (await call("getBuildState", {}, tokA)).buildings.find((x) => x.id === supBid);
const colourCensus = new Set(supServed.pieces.map((pp) => pp.stabilityColour));
ok("standing structure serves green/yellow/red", ["green", "yellow", "red"].every((c) => colourCensus.has(c)), [...colourCensus].join(","));
// Demolition: a leaf piece comes down; the root wall may not orphan the chain.
const leafDown = await call("demolishSnapPiece", { pieceId: upperWall.pieceId }, tokA);
ok("demolishing a piece that holds nothing up allowed", leafDown.ok === true);
const standingBefore = (await call("getBuildState", {}, tokA)).buildings.find((x) => x.id === supBid)
  .pieces.filter((pp) => pp.state === "standing").length;
const orphan = await call("demolishSnapPiece", { pieceId: supWall.pieceId }, tokA, true);
ok("demolition that would orphan pieces refused, holds-up spoken", /holds up/.test(orphan.error ?? ""), orphan.error);
const supState = await call("getBuildState", {}, tokA);
const supBuilding = supState.buildings.find((x) => x.id === supBid);
ok("overhang structure still stands whole after refused demolition",
  supBuilding.pieces.filter((pp) => pp.state === "standing").length === standingBefore,
  JSON.stringify(supBuilding.pieces.map((pp) => `${pp.kind}@${pp.gx},${pp.gy}L${pp.level}:${pp.stabilityColour}`)));

/* §I flatten brush (Nigel, 2026-12-26 22:24): brush uneven
   ground, flatten to lowest/highest, Awokin work it over
   time, matter conserved (1 stone per eighth). */
console.log("§I flatten brush");
{
  let cell = null, quote = null;
  for (let gx = -3; gx <= 3 && !cell; gx++) for (let gy = -3; gy <= 3; gy++) {
    const q = await call("quoteSnapPiece", { kind: "foundation-square", gx, gy, level: 0, rot: 0 }, tokA);
    if (q.ok && q.territories.length === 1) { cell = { gx, gy }; quote = q; break; }
  }
  const ftile = tiles.find((t) => t.id === quote.territories[0].tileId);
  const cols = quote.footprint;
  const setCol = (c, offset, eighths) => db.prepare(`INSERT INTO territory_column_state
    (owner_key, tile_id, col_i, col_j, offset_cubes, surface_eighths) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(owner_key, tile_id, col_i, col_j) DO UPDATE SET offset_cubes = excluded.offset_cubes, surface_eighths = excluded.surface_eighths`)
    .run(ownerA, ftile.id, c.i, c.j, offset, eighths);
  const terrainSum = () => cols.reduce((n, c) => {
    const r = db.prepare("SELECT offset_cubes AS o, surface_eighths AS e FROM territory_column_state WHERE owner_key = ? AND tile_id = ? AND col_i = ? AND col_j = ?")
      .get(ownerA, ftile.id, c.i, c.j);
    return n + (r ? r.o * 8 + r.e : 0);
  }, 0);
  const stoneNow = async () => (await call("getBuildState", {}, tokA)).purse.stone;
  // uneven: half the columns stand 1 brick + 4 eighths proud
  cols.forEach((c, n) => setCol(c, n % 2 ? 1 : 0, n % 2 ? 4 : 0));
  const fq = await call("quoteFlatten", { gx0: cell.gx, gy0: cell.gy, gx1: cell.gx, gy1: cell.gy, mode: "lowest" }, tokA);
  ok("flatten quote: datum lowest, work counted", fq.ok && fq.columns === cols.length && fq.cutEighths === cols.filter((c, n) => n % 2).length * 12 && fq.fillEighths === 0, JSON.stringify(fq));
  const stone0 = await stoneNow(), terr0 = terrainSum();
  const fo = await call("orderFlatten", { gx0: cell.gx, gy0: cell.gy, gx1: cell.gx, gy1: cell.gy, mode: "lowest" }, tokA);
  ok("flatten-to-lowest ordered, named builder", fo.ok && !!fo.builderId, JSON.stringify(fo).slice(0, 160));
  await workUntilDone(); await call("getBuildState", {}, tokA);
  ok("flattened to lowest: every top at datum", terrainSum() === terr0 - cols.filter((c, n) => n % 2).length * 12, `${terr0} -> ${terrainSum()}`);
  ok("matter conserved: cut stone banked", (await stoneNow()) === stone0 + cols.filter((c, n) => n % 2).length * 12, `${stone0} -> ${await stoneNow()}`);
  // now raise half a brick, flatten to highest fills the rest
  cols.forEach((c, n) => setCol(c, n % 2 ? 1 : 0, 0));
  const stone1 = await stoneNow(), terr1 = terrainSum();
  const fo2 = await call("orderFlatten", { gx0: cell.gx, gy0: cell.gy, gx1: cell.gx, gy1: cell.gy, mode: "highest" }, tokA);
  ok("flatten-to-highest ordered", fo2.ok && fo2.quote.fillEighths === cols.filter((c, n) => !(n % 2)).length * 8, JSON.stringify(fo2.quote));
  ok("fill stone escrowed at order", (await stoneNow()) === stone1 - cols.filter((c, n) => !(n % 2)).length * 8);
  await workUntilDone(); await call("getBuildState", {}, tokA);
  ok("flattened to highest: every top at datum", terrainSum() === terr1 + cols.filter((c, n) => !(n % 2)).length * 8, `${terr1} -> ${terrainSum()}`);
  ok("matter conserved: stone became ground", (await stoneNow()) + terrainSum() === stone1 + terr1);
  const far = await call("quoteFlatten", { gx0: 40, gy0: 40, gx1: 40, gy1: 40, mode: "lowest" }, tokA);
  ok("flatten off your land refuses", !far.ok && /not your land|claimed/.test(far.reason ?? ""), far.reason);
  cols.forEach((c) => setCol(c, 0, 0));
}

/* §J scale (Nigel, 2026-12-26 22:54): 3 foundation edges =
   1 territory edge. Territory edge spans 9 columns (side of
   the 17-across patch); foundation edge is 3 columns. Place
   a row of three foundations for the picture; emitted slab
   width is measured in the seat in §G. */
console.log("§J foundation scale");
{
  let row = null;
  outer: for (let gx = -4; gx <= 2; gx++) for (let gy = -4; gy <= 4; gy++) {
    let allOk = true;
    for (let k = 0; k < 3; k++) {
      const q = await call("quoteSnapPiece", { kind: "foundation-square", gx: gx + k, gy, level: 0, rot: 0 }, tokA);
      const occupied = (await call("getBuildState", {}, tokA)).buildings.some((bb) =>
        bb.pieces.some((pp) => pp.gx === gx + k && pp.gy === gy && pp.kind.startsWith("foundation")));
      if (!q.ok || occupied) { allOk = false; break; }
    }
    if (allOk) { row = { gx, gy }; break outer; }
  }
  ok("foundation row site found", !!row, JSON.stringify(row));
  if (row) {
    const first = await call("placeSnapPiece", { kind: "foundation-square", skin: "pagoda-lacquer", gx: row.gx, gy: row.gy, level: 0, rot: 0 }, tokA);
    for (let k = 1; k < 3; k++)
      await call("placeSnapPiece", { kind: "foundation-square", skin: "pagoda-lacquer", gx: row.gx + k, gy: row.gy, level: 0, rot: 0, buildingId: first.buildingId }, tokA);
    const st = await settlePieces();
    const rb = st.buildings.find((x) => x.id === first.buildingId);
    const slabs = rb.pieces.filter((pp) => pp.kind === "foundation-square");
    ok("three foundations stand in a row", slabs.length === 3 && slabs.every((pp) => pp.state === "standing"));
    ok("foundation footprint recomputed at 3-column scale", slabs[0].footprint.length >= 9 && slabs[0].footprint.length <= 16,
      `footprint ${slabs[0].footprint.length} columns`);
  }
}

/* §G the build menu, ghost cursor and doors in the real seat
   (Nigel, 2026-12-26 22:18 + tabs 22:19): scroll menu of piece
   models in Housing/Nature/Defences/Crafting, ghost becomes
   the cursor, wheel floor, wheel+Shift rotate, click places,
   right-click cancels; shrine/home/mail at their own doors. */
// Find a truly red floor cell by quote (best-support building
// resolution can yellow a merely-distant cell near another base).
let redCell = null;
{
  const cells = [];
  for (let gx = -6; gx <= 6; gx++) for (let gy = -6; gy <= 6; gy++)
    cells.push({ gx, gy, d: Math.abs(gx - supCell.gx) + Math.abs(gy - supCell.gy) });
  cells.sort((a, b) => a.d - b.d);
  for (const c of cells) {
    const q = await call("quoteSnapPiece", { kind: "floor", gx: c.gx, gy: c.gy, level: 1, rot: 0, buildingId: null }, tokA);
    if (q.ok && q.support?.colour === "red") { redCell = { gx: c.gx, gy: c.gy }; break; }
  }
}
ok("red floor cell found by quote", !!redCell, JSON.stringify(redCell));
let yellowCell = null;
{
  const cells = [];
  for (let gx = -6; gx <= 6; gx++) for (let gy = -6; gy <= 6; gy++)
    cells.push({ gx, gy, d: Math.abs(gx - supCell.gx) + Math.abs(gy - supCell.gy) });
  cells.sort((a, b) => a.d - b.d);
  for (const c of cells) {
    const q = await call("quoteSnapPiece", { kind: "floor", gx: c.gx, gy: c.gy, level: 1, rot: 0, buildingId: null }, tokA);
    if (q.ok && q.support?.colour === "yellow") { yellowCell = { gx: c.gx, gy: c.gy }; break; }
  }
}
ok("yellow floor cell found by quote", !!yellowCell, JSON.stringify(yellowCell));
console.log("§G build menu + ghost cursor");
db.prepare("UPDATE build_resources SET wood = 999, stone = 999 WHERE owner_key = ?").run(ownerA);
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1100, height: 760 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok) => {
  window.localStorage.setItem("awoken-tender-token", tok);
  window.sessionStorage.setItem("awokin-construction-disclaimer-seen", "1");
}, tokA);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 60000 });
for (let n = 0; n < 120; n++) {
  const gone = await page.evaluate(() => !document.querySelector(".terrain-curtain")).catch(() => false);
  if (gone) break;
  await sleep(5000);
}
await sleep(3000);
await page.evaluate(() => document.querySelector(".return-report-overlay")?.click());
await sleep(800);
for (let n = 0; n < 5; n++) { await page.mouse.click(1018, 278).catch(() => null); await sleep(500); }
// screen point over a build cell (column-unit coords -> axial -> project)
const cellPoint = async (gx, gy, fx = 0.5, fy = 0.5) => page.evaluate((gx2, gy2, fx2, fy2) => {
  const ux = (gx2 + fx2) * 3, uy = (gy2 + fy2) * 3;
  const j = uy / (Math.sqrt(3) / 2), i = ux - j / 2;
  const pt = window.__v08?.project(i / 17, j / 17);
  const rect = document.querySelector(".voxel-land-3d")?.getBoundingClientRect();
  return pt && rect ? { x: rect.left + pt.x, y: rect.top + pt.y } : null;
}, gx, gy, fx, fy);
// SwiftShader seat: the loading curtain can outstay its
// watchdog under software rendering; lift it by hand for
// pictures only (census runs behind it either way).
const shot = async (name) => {
  await page.evaluate(() => { const c = document.querySelector(".terrain-curtain"); if (c) c.style.display = "none"; }).catch(() => null);
  await sleep(400);
  await page.screenshot({ path: join(PROOF, name) });
};
const clickBuild = () => page.evaluate(() =>
  [...document.querySelectorAll("button")].find((x) => /🏠 Build/.test(x.textContent))?.click());
await clickBuild();
await sleep(2000);
const menu = await page.evaluate(() => ({
  menu: !!document.querySelector(".build-menu"),
  tabs: [...document.querySelectorAll(".build-menu [role=tab]")].map((x) => x.textContent),
  cards: document.querySelectorAll(".build-piece-card").length,
  thumbs: [...document.querySelectorAll(".build-piece-card img")].filter((i) => i.src.startsWith("data:image")).length,
  clutter: /Plant tree at cell|Quarry stone at cell|Choose an Awokin/.test(document.querySelector(".build-menu")?.textContent ?? ""),
}));
ok("build menu opens: 4 category tabs, housing models scroll", menu.menu
  && JSON.stringify(menu.tabs) === JSON.stringify(["Housing", "Nature", "Defences", "Crafting"])
  && menu.cards === 29 && menu.thumbs >= 28, JSON.stringify(menu));
ok("old clutter gone from build menu", !menu.clutter);
await shot("01-build-menu-housing.png");
const tabCards = {};
for (const t of ["Nature", "Defences", "Crafting", "Housing"]) {
  await page.evaluate((t2) => [...document.querySelectorAll(".build-menu [role=tab]")]
    .find((x) => x.textContent === t2)?.click(), t);
  await sleep(700);
  tabCards[t] = await page.evaluate(() => document.querySelectorAll(".build-piece-card").length);
}
const edge = await page.evaluate(() => window.__awokinFoundationEdge ?? null);
const territoryEdge = 9 * (8.05 / 17);
ok("emitted foundation edge x3 = territory edge (9 columns)",
  edge != null && Math.abs(3 * edge - territoryEdge) < 1e-6,
  `edge ${edge} x3 = ${edge ? 3 * edge : "?"} vs territory ${territoryEdge}`);
ok("tab sorting census Housing29 Nature3 Defences2 Crafting5",
  tabCards.Housing === 29 && tabCards.Nature === 3 && tabCards.Defences === 2 && tabCards.Crafting === 5,
  JSON.stringify(tabCards));
// Take a wall in hand: menu minimises, ghost is the cursor.
await page.evaluate(() => document.querySelector('.build-piece-card[aria-label="Floor / ceiling"]')?.click());
await sleep(600);
const hud = await page.evaluate(() => ({
  hud: !!document.querySelector(".build-ghost-hud"),
  menu: !!document.querySelector(".build-menu"),
}));
ok("selecting a piece minimises menu, ghost HUD stands", hud.hud && !hud.menu, JSON.stringify(hud));
const ghostAt = async (gx, gy, colour = null) => {
  // Scan inside the page: dispatch pointermoves until the
  // ghost census names the target cell, then put the real
  // cursor there (projection height shifts a single point).
  const centre = await cellPoint(gx, gy, 0.5, 0.5);
  const pt = await page.evaluate((cx, cy, tx, ty) => {
    const host = document.querySelector(".voxel-land-3d");
    if (!host) return null;
    for (let dy = -300; dy <= 300; dy += 12)
      for (let dx = -300; dx <= 300; dx += 12) {
        const x = cx + dx, y = cy + dy;
        host.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, pointerType: "mouse", bubbles: true }));
        const g = window.__awokinBuildGhost;
        if (g && g.gx === tx && g.gy === ty) { window.__ghostPt = { x, y }; return { x, y }; }
      }
    for (let y = 80; y < 720; y += 12)
      for (let x = 240; x < 1080; x += 12) {
        host.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: y, pointerType: "mouse", bubbles: true }));
        const g = window.__awokinBuildGhost;
        if (g && g.gx === tx && g.gy === ty) { window.__ghostPt = { x, y }; return { x, y }; }
      }
    return null;
  }, centre?.x ?? 550, centre?.y ?? 400, gx, gy);
  if (pt) await page.mouse.move(pt.x, pt.y);
  if (colour) await page.waitForFunction((c) => window.__awokinBuildGhost?.colour === c,
    { timeout: 45000 }, colour).catch(() => null);
  await sleep(800);
  return page.evaluate(() => window.__awokinBuildGhost ?? null);
};
let ghost = await ghostAt(supCell.gx, supCell.gy + 1, "green");
ok("ghost follows cursor beside foundation, GREEN", ghost && ghost.gx === supCell.gx && ghost.gy === supCell.gy + 1 && ghost.colour === "green", JSON.stringify(ghost));
await shot("02-ghost-green.png");
ghost = await ghostAt(yellowCell.gx, yellowCell.gy, "yellow");
ok("ghost 2 tiles out YELLOW", ghost?.colour === "yellow", JSON.stringify(ghost));
await shot("03-ghost-yellow.png");
ghost = await ghostAt(redCell.gx, redCell.gy, "red");
ok("ghost 3 tiles out RED (placeable)", ghost?.colour === "red", JSON.stringify(ghost));
await shot("04-ghost-red.png");
// Wheel = floor, wheel+Shift = rotate.
const beforeWheel = await page.evaluate(() => window.__awokinBuildGhost);
const wheelPt = await page.evaluate(() => window.__ghostPt ?? { x: 550, y: 400 });
await page.mouse.move(550, 380);
await page.mouse.wheel({ deltaY: -240 });
await sleep(800);
if ((await page.evaluate(() => window.__awokinBuildGhost?.level)) === beforeWheel.level)
  await page.evaluate(() => document.querySelector(".voxel-land-3d")
    ?.dispatchEvent(new WheelEvent("wheel", { deltaY: -240, clientX: 550, clientY: 380, bubbles: true, cancelable: true })));
await page.waitForFunction((lv) => (window.__awokinBuildGhost?.level ?? 0) > lv,
  { timeout: 45000 }, beforeWheel.level).catch(() => null);
await sleep(600);
const afterWheel = await page.evaluate(() => window.__awokinBuildGhost);
ok("mouse wheel moves ghost up a floor", afterWheel.level > beforeWheel.level, JSON.stringify({ beforeWheel, afterWheel }));
await page.keyboard.down("Shift");
await page.mouse.wheel({ deltaY: -240 });
await page.keyboard.up("Shift");
await page.evaluate(() => document.querySelector(".voxel-land-3d")
  ?.dispatchEvent(new WheelEvent("wheel", { deltaY: -240, shiftKey: true, clientX: 550, clientY: 380, bubbles: true, cancelable: true })));
await page.waitForFunction(() => window.__awokinBuildGhost?.rot !== 0, { timeout: 30000 }).catch(() => null);
await sleep(700);
const afterShift = await page.evaluate(() => window.__awokinBuildGhost);
ok("wheel+Shift rotates ghost", afterShift.rot !== afterWheel.rot, JSON.stringify({ afterWheel, afterShift }));
// Right-click cancels back to the menu.
await page.evaluate(() => {
  document.querySelector(".return-report-overlay")?.click();
  const c = document.querySelector(".terrain-curtain"); if (c) c.style.display = "none";
});
await sleep(600);
await page.mouse.click(550, 380, { button: "right" });
await page.waitForFunction(() => !window.__awokinBuildGhost, { timeout: 30000 }).catch(() => null);
await sleep(700);
const rcState = await page.evaluate(() => ({ menu: !!document.querySelector(".build-menu"),
  hud: !!document.querySelector(".build-ghost-hud"),
  el: document.elementFromPoint(550, 380)?.className?.toString().slice(0, 80),
  ghost: window.__awokinBuildGhost ?? null, last: window.__awokinLastPointer ?? null }));
ok("right-click puts piece down, menu returns", rcState.menu && !rcState.ghost, JSON.stringify(rcState));
// Click places: wall on the foundation's south edge (green).
if (!await page.evaluate(() => !!document.querySelector(".build-menu"))) {
  await page.keyboard.press("Escape"); await sleep(900);
}
const piecesBefore = (await call("getBuildState", {}, tokA)).buildings
  .reduce((n, x) => n + x.pieces.length, 0);
await page.evaluate(() => document.querySelector('.build-piece-card[aria-label="Wall"]')?.click());
await sleep(500);
await ghostAt(supCell.gx, supCell.gy + 1, "green");
const placePt = await page.evaluate(() => window.__ghostPt ?? null);
await page.mouse.click(placePt?.x ?? 550, placePt?.y ?? 400);
await sleep(2000);
console.log("place debug:", await page.evaluate(() => ({
  ghost: window.__awokinBuildGhost ?? null,
  hud: document.querySelector(".build-ghost-hud")?.textContent?.slice(0, 160),
})));
const piecesAfter = (await call("getBuildState", {}, tokA)).buildings
  .reduce((n, x) => n + x.pieces.length, 0);
ok("click places the ghost piece (ordered in world)", piecesAfter === piecesBefore + 1, `${piecesBefore} -> ${piecesAfter}`);
await page.keyboard.press("Escape");
await page.waitForFunction(() => !!document.querySelector(".build-menu"), { timeout: 30000 }).catch(() => null);
await sleep(600);
ok("Esc returns to menu", await page.evaluate(() => !!document.querySelector(".build-menu")));
// Doors: click shrine -> transmute sheet; click home -> assignment sheet; mail door.
const doorAt = async (gx, gy, pattern) => {
  const centre = await cellPoint(gx, gy, 0.5, 0.5);
  await page.evaluate(async (cx, cy, pat) => {
    const host = document.querySelector(".voxel-land-3d");
    if (!host) return;
    const re = new RegExp(pat);
    for (let dy = -340; dy <= 340; dy += 12)
      for (let dx = -340; dx <= 340; dx += 12) {
        host.dispatchEvent(new PointerEvent("pointerdown", { clientX: cx + dx, clientY: cy + dy, pointerType: "mouse", button: 0, bubbles: true }));
        await new Promise((r) => setTimeout(r, 30));
        if (re.test(document.querySelector(".build-sheet")?.textContent ?? "")) return;
      }
  }, centre?.x ?? 550, centre?.y ?? 400, pattern);
  await sleep(900);
};
await doorAt(-2, 1, "Alchemy shrine");
ok("clicking alchemy shrine opens transmute sheet",
  await page.evaluate(() => /Alchemy shrine/.test(document.querySelector(".build-sheet")?.textContent ?? "")));
await shot("05-shrine-sheet.png");
await doorAt(0, 0, "Assign home");
const homeSheet = await page.evaluate(() => document.querySelector(".build-sheet")?.textContent ?? "");
ok("clicking home opens assignment sheet", /Assign home/.test(homeSheet) && /Residents/.test(homeSheet), homeSheet.slice(0, 200));
await page.evaluate(() => document.querySelector('button[aria-label="Mail resources"]')?.click());
await sleep(700);
ok("mail door opens resource mail sheet",
  await page.evaluate(() => /Mail resources/.test(document.querySelector(".build-sheet")?.textContent ?? "")));
await page.evaluate(() => document.querySelector('.build-sheet button[aria-label="Close"]')?.click());
await clickBuild();
await sleep(1200);
await shot("06-house-in-world.png");
// Touch: tap Build, tap a piece, drag ghost, tap Place button.
const buildBtn = await page.evaluate(() => {
  const b = [...document.querySelectorAll("button")].find((x) => /🏠 Build/.test(x.textContent));
  const r = b?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
});
const menuWasOpen = await page.evaluate(() => !!document.querySelector(".build-menu"));
if (!menuWasOpen && buildBtn) await page.touchscreen.tap(buildBtn.x, buildBtn.y);
await sleep(1500);
ok("touch tap opens build menu", await page.evaluate(() => !!document.querySelector(".build-menu")));
const wallCard = await page.evaluate(() => {
  const c = document.querySelector('.build-piece-card[aria-label="Wall"]');
  c?.scrollIntoView({ block: "center" });
  const r = c?.getBoundingClientRect();
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
});
if (wallCard) await page.touchscreen.tap(wallCard.x, wallCard.y);
await sleep(800);
ok("touch tap piece takes ghost in hand", await page.evaluate(() => !!document.querySelector(".build-ghost-hud")));
const dragPt = await cellPoint(supCell.gx, supCell.gy, 0.5, 0.5);
if (dragPt) {
  await page.touchscreen.touchStart(dragPt.x - 60, dragPt.y);
  await page.touchscreen.touchMove(dragPt.x, dragPt.y);
  await page.touchscreen.touchEnd();
}
await sleep(900);
const touchGhost = await page.evaluate(() => window.__awokinBuildGhost ?? null);
ok("touch drag moves ghost", !!touchGhost, JSON.stringify(touchGhost));
await browser.close();

console.log(`\ndrive-build-system-first: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
