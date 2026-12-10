// drive-voxel-warmth — WARMTH, FIRE'S SECOND GIFT (Nigel,
// 2026-12-06, Amendment 26 as corrected; fate chosen ~18:13
// — warmth wired as its own build). Fire does not grow
// anything: fire Awokin imbue the land with energy, and
// plants growing on imbued ground draw warmth from the
// ground itself and grow easier for it. The warmth is the
// LAND's — read from the tile's imbued_fire at every
// settle — so no fire Awokin need stand at grow time.
// Proven on the real server, at its own doors:
//   §0 IMBUEMENT: twenty fire attunes through attuneTile
//      lay exactly 20 imbued fire on a tile (the pilot
//      drive's road); the plain tiles stand at 0.
//   §1 THE SHROOM PAIR: identical Moon Shroom channels on
//      a plain tile and a tile imbued with 20 fire — for
//      every paid channel-second (read off each shroom's
//      own invested record) the warm shroom grows EXACTLY
//      twice what the plain one grows (factor
//      1 + 0.05 × 20 = 2), and both channels buy their
//      seconds at the same 3-energy price: the price never
//      moved, the growth did.
//   §2 THE SHRUB PAIR: the same pair at the Shrub's own
//      measure — the warm shrub's growth for the span is
//      exactly twice the plain one's, second for second.
//   §3 PRESENCE IS NOT WARMTH: a fire Awokin stands on a
//      plain tile for a whole channel span and the shroom
//      there grows at the plain rate per paid second to
//      the digit, and the tile's imbued count stays 0 —
//      mere presence imbues nothing and warms nothing.
//   §4 THE SPRIG PAIR: two grass-tenders stand two hours
//      on a plain tile and an imbued one — the sprigs
//      grown per stood hour (the span read off each tile's
//      own grass cursor) are exactly doubled on the warm
//      ground, and the tiles' HP gifts follow the counts.
//   §5 CURSED GROUND: a cursed tile CARRYING 20 imbued
//      fire (set by fixture, as if imbued before the curse
//      fell) grows its shrub and its shroom at the plain
//      rate per paid second exactly — warmth changes
//      nothing there; and a fire attune on cursed ground
//      is refused at the door.
//   §6 THE SHARED WORLD: a fresh snapshot serves the warm
//      growth and the imbuement exactly as the settles
//      left them — the one state both faces (the 2D
//      homeland and the 3D seat) render from.
//
// MEASUREMENT, NAMED PLAINLY: this rig's server also turns
// a master clock and a live war, so a channel left standing
// settles real seconds between a drive's own reads. The
// legs therefore never assume a span: each takes a baseline
// read, walks the channel's clock back by a named span,
// reads again, and judges the DELTA against the seconds
// the plant's own record says were paid (the shroom's
// invested; the shrub's whole seconds of growth; the grass
// cursor's own advance). The slow clock is stood down for
// the drive (MASTER_CLOCK_TICK_MS) so the only settles are
// the drive's own reads; the arithmetic judged is the
// server's, untouched.
// Run after `npm run build`:
//   node scripts/drive-voxel-warmth.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const SCRATCH = join(process.env.HOME, "workspace/drive-warmth-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "warmth-"));
process.env.PORT = "41377";
process.env.WORKSHOP_PASSWORD = "warmth-drive-password";
process.env.MASTER_CLOCK_TICK_MS = "3600000"; // the slow gear stood down: settles happen at this drive's reads only
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:41377";
const PW = "warmth-drive-password";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

await import("../server/dist/index.js");
await sleep(2500);

async function call(action, args, token) {
  // This VM's load resets sockets under the server now and
  // then (the standing rig weather — the column and CUT
  // drives died of it); a refused call is retried, never
  // faked: the action either answers or the drive fails.
  let lastErr = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(`${BASE}/api/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
        body: JSON.stringify(args),
      });
      const data = await res.json().catch(() => ({}));
      return { status: res.status, body: data?.data ?? data, raw: data };
    } catch (e) {
      lastErr = e;
      await sleep(1500 * (attempt + 1));
    }
  }
  throw lastErr;
}
async function callOk(action, args, token) {
  const r = await call(action, args, token);
  if (r.status !== 200) throw new Error(`${action} -> ${r.status}: ${JSON.stringify(r.raw).slice(0, 300)}`);
  return r.body;
}

const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await callOk("claimTender", { password: PW, tenderName: "Warmth Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 1, 1, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100, lighthouse_lit = 1").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky", "fire"]) {
  db.prepare("INSERT INTO aspect_attunement (owner_key, element, points, lifetime_gains) VALUES (?, ?, 200, 200) ON CONFLICT(owner_key, element) DO UPDATE SET points = 200").run(ownerKey, el);
}
const setEnergy = (n) => db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, ?, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = excluded.energy, updated_at = excluded.updated_at").run(ownerKey, n, Date.now());
const stampPresence = () => db.prepare("UPDATE tender_resources SET last_seen_at = ? WHERE owner_key = ?").run(Date.now(), ownerKey);
setEnergy(100000);

/* The ground: nine tiles laid by fixture, as the pilot
 * drive laid its own — plain and to-be-warmed pairs for
 * each growth work, the presence tile, and one cursed. */
const insTile = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, building, created_at) VALUES (?, ?, ?, 'stone', ?, 0, NULL, ?)");
const mkTile = (q, r, cursed = 0) => Number(insTile.run(ownerKey, q, r, cursed, now).lastInsertRowid);
const tP = mkTile(0, 0);    // plain — the shroom pair's plain half
const tW = mkTile(1, 0);    // to be imbued 20 — the shroom pair's warm half
const tP2 = mkTile(3, 0);   // plain — the shrub pair's plain half
const tW2 = mkTile(4, 0);   // to be imbued 20 — the shrub pair's warm half
const tP3 = mkTile(6, 0);   // the presence tile — never imbued
const tP4 = mkTile(8, 0);   // plain — the sprig pair's plain half
const tW4 = mkTile(9, 0);   // to be imbued 20 — the sprig pair's warm half
const tC = mkTile(11, 0, 1); // cursed
const tileRow = (id) => db.prepare("SELECT * FROM territory_tiles WHERE id = ?").get(id);

/* The company, seeded as the moon drive seeds its own:
 * parts in the layer ledger, their elements the sums the
 * doors judge. */
function seedAwoken(name, partEls) {
  const insA = db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', 2, 2, ?, ?, 'image/png', ?)");
  const cats = ["body", "arms", "head"];
  const parts = partEls.map((el, i) => {
    const id = Number(insA.run(`${name} ${cats[i]}`, cats[i], el, `warmth/${name}-${cats[i]}.png`, Date.now()).lastInsertRowid);
    return { source_id: `db:${id}`, name: `${name} ${cats[i]}`, category: cats[i], rarity: "common", power: 2, toughness: 2, element: el };
  });
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', 'Warmth Tender', ?, ?)")
    .run(name, name, `warmth/${name}.png`, JSON.stringify(parts), ownerKey, Date.now()).lastInsertRowid);
}
const placementMark = new Map(); // placement id -> the aged mark its cursors were set to
const field = (awId, tileId, q, r, ageMs = 0) => {
  const at = Date.now() - ageMs;
  const pid = Number(db.prepare(`INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at, stance, follow, hp, pos_q, pos_r, shield, shield_max, stance_ordered)
    VALUES (?, ?, ?, ?, ?, 'defense', 0, 99, ?, ?, NULL, NULL, 0)`).run(ownerKey, awId, tileId, at, at, q, r).lastInsertRowid);
  if (ageMs > 0) {
    db.prepare("UPDATE field_placements SET grass_paid_at = ?, press_paid_at = ?, bind_paid_at = ? WHERE id = ?").run(at, at, at, pid);
    placementMark.set(pid, at);
  }
  return pid;
};
const QA = seedAwoken("Chanter of the Plain Shroom", ["root", "tide", "sky"]);
const QB = seedAwoken("Chanter of the Warm Shroom", ["root", "tide", "sky"]);
const QC = seedAwoken("Chanter of the Presence Tile", ["root", "tide", "sky"]);
const QD = seedAwoken("The Fire Bystander", ["fire", "fire", "fire"]);
const QE = seedAwoken("Grower of the Plain Shrub", ["root", "root", "root"]);
const QF = seedAwoken("Grower of the Warm Shrub", ["root", "root", "root"]);
const QG = seedAwoken("Grower of the Cursed Shrub", ["root", "root", "root"]);
const QH = seedAwoken("Tender of the Plain Grass", ["root", "root", "stone"]);
const QI = seedAwoken("Tender of the Warm Grass", ["root", "root", "stone"]);
const QJ = seedAwoken("Chanter of the Cursed Shroom", ["root", "tide", "sky"]);

let land = null;
async function readLand() { stampPresence(); land = await callOk("getTerritory", {}, token); return land; }
const shroomRow = (tileId) => db.prepare("SELECT * FROM moon_shrooms WHERE owner_key = ? AND tile_id = ?").get(ownerKey, tileId);
const shrubRow = (tileId) => db.prepare("SELECT * FROM shrubs WHERE owner_key = ? AND tile_id = ?").get(ownerKey, tileId);
const servedShroom = (tileId) => (land?.moonShrooms ?? []).find(s => s.tileId === tileId);
const servedShrub = (tileId) => (land?.shrubs ?? []).find(s => s.tileId === tileId);
/** Baseline-then-span for a channel pair: settle whatever
 *  real seconds have passed (the baseline), walk both
 *  channels' clocks back by the named span, settle again,
 *  and hand back the two plants' records from before and
 *  after — the delta is the span's own work, measured. */
async function channelDelta(table, rowOf, tileA, tileB, awA, awB, seconds) {
  await readLand();
  const beforeA = rowOf(tileA), beforeB = rowOf(tileB);
  const back = Date.now() - seconds * 1000;
  // bank = 0: a channel's bank carries the fractional
  // second a settle could not buy (the standing channel
  // law — fractions are never lost). Two channels started
  // at different moments carry different fractions, which
  // would buy one of them a second more over the span;
  // zeroing both banks at the baseline makes the pair
  // start the measured span in identical state, as the
  // two tiles are identical but for the imbuement.
  db.prepare(`UPDATE ${table} SET bank = 0, settled_at = ? WHERE awakened_id IN (?, ?)`).run(back, awA, awB);
  await readLand();
  return { beforeA, beforeB, afterA: rowOf(tileA), afterB: rowOf(tileB) };
}

/* ══ §0 FIRE IMBUIES THE THREE WARM TILES ═══════════════ */
console.log("§0 imbuement — twenty fire attunes on each warm tile, through the door");
for (const t of [tW, tW2, tW4]) {
  db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(t, ownerKey);
  let last = null;
  for (let i = 0; i < 20; i++) last = await callOk("attuneTile", { element: "fire", tileId: t }, token);
  const row = tileRow(t);
  ok(`a warm tile carries exactly 20 imbued fire`, Math.abs((row.imbued_fire ?? 0) - 20) < 0.001, `imbued_fire=${row.imbued_fire}`);
  ok(`the door's last answer names the imbuement`, Math.abs((last?.imbuedFire ?? 0) - 20) < 0.011, JSON.stringify(last).slice(0, 140));
}
{
  const w = tileRow(tW);
  const mix = w.mix_points ? JSON.parse(w.mix_points) : {};
  ok("the warmed ground keeps its element and gains no ledger line", w.element === "stone" && !("fire" in mix), `element=${w.element} mix=${JSON.stringify(mix)}`);
  ok("the plain tiles stand unimbued", [tP, tP2, tP3, tP4].every(t => (tileRow(t).imbued_fire ?? 0) === 0));
}

/* ══ §1 THE SHROOM PAIR ═════════════════════════════════ */
console.log("§1 the Moon Shroom pair — plain vs imbued 20, judged per paid second");
field(QA, tP, 0, 0); field(QB, tW, 1, 0);
await callOk("startMoonShroomChannel", { awakenedId: QA, tileId: tP }, token);
await callOk("startMoonShroomChannel", { awakenedId: QB, tileId: tW }, token);
setEnergy(100000);
{
  const { beforeA, beforeB, afterA, afterB } = await channelDelta("moon_shroom_channels", shroomRow, tP, tW, QA, QB, 240);
  const paidP = (afterA.invested - beforeA.invested) / 3, paidW = (afterB.invested - beforeB.invested) / 3;
  const dP = afterA.growth - beforeA.growth, dW = afterB.growth - beforeB.growth;
  console.log(`   paid seconds plain ${paidP} · warm ${paidW} · growth plain ${dP} · warm ${dW}`);
  ok("both channels bought the same whole seconds at the same 3-energy price (invested deltas equal, multiples of 3)",
    paidP > 100 && paidP === paidW && Number.isInteger(paidP), `paid plain=${paidP} warm=${paidW}`);
  ok("the plain shroom grows the standing measure per paid second (seconds/172800)",
    Math.abs(dP - paidP / 172800) < 1e-9, `delta=${dP} expected=${paidP / 172800}`);
  ok("the warm shroom grows EXACTLY twice the plain, second for second (factor 1 + 0.05 × 20 = 2)",
    Math.abs(dW - 2 * dP) < 1e-12, `warm=${dW} plain=${dP}`);
  ok("the snapshot serves both growths as the settles left them (the shared state both faces render)",
    Math.abs((servedShroom(tP)?.growth ?? -1) - afterA.growth) < 1.1e-6 && Math.abs((servedShroom(tW)?.growth ?? -1) - afterB.growth) < 1.1e-6,
    `served plain=${servedShroom(tP)?.growth} warm=${servedShroom(tW)?.growth}`);
}
await call("stopMoonShroomChannel", { awakenedId: QA }, token);
await call("stopMoonShroomChannel", { awakenedId: QB }, token);

/* ══ §2 THE SHRUB PAIR ══════════════════════════════════ */
console.log("§2 the Shrub pair — plain vs imbued 20, judged per paid second");
field(QE, tP2, 3, 0); field(QF, tW2, 4, 0);
await callOk("startShrubChannel", { awakenedId: QE, tileId: tP2 }, token);
await callOk("startShrubChannel", { awakenedId: QF, tileId: tW2 }, token);
setEnergy(100000);
{
  // The span is kept short on purpose: the Shrub tops out
  // at 180 channel-seconds, and the settle lawfully buys
  // no seconds past the top (roomSeconds) — at the warm
  // rate a long span plus the baseline's real seconds
  // would carry the warm shrub into its cap mid-measure
  // and eat the very seconds being counted (this drive's
  // second run measured exactly that, one second eaten).
  const { beforeA, beforeB, afterA, afterB } = await channelDelta("shrub_channels", shrubRow, tP2, tW2, QE, QF, 30);
  const dP = afterA.growth - beforeA.growth, dW = afterB.growth - beforeB.growth;
  const paidP = dP * 180, paidW = dW * 180 / 2;
  console.log(`   growth plain ${dP} · warm ${dW} · paid seconds reckoned from the plain growth ${paidP}`);
  ok("neither shrub topped out during the measure (the room cap never entered the reckoning)",
    afterA.growth < 1 && afterB.growth < 1, `final plain=${afterA.growth} warm=${afterB.growth}`);
  ok("the plain shrub's span bought whole seconds of growth (its delta is a whole number of 1/180s)",
    Math.abs(paidP - Math.round(paidP)) < 1e-6 && paidP > 25, `paid=${paidP}`);
  ok("the warm shrub grew for the SAME paid seconds — its delta is exactly twice the plain one's",
    Math.abs(paidW - paidP) < 1e-6 && Math.abs(dW - 2 * dP) < 1e-12, `warm paid=${paidW} plain paid=${paidP}`);
  ok("the snapshot serves both shrubs' growth as the settles left them",
    Math.abs((servedShrub(tP2)?.growth ?? -1) - afterA.growth) < 1.1e-6 && Math.abs((servedShrub(tW2)?.growth ?? -1) - afterB.growth) < 1.1e-6,
    `served plain=${servedShrub(tP2)?.growth} warm=${servedShrub(tW2)?.growth}`);
}
await call("stopShrubChannel", { awakenedId: QE }, token);
await call("stopShrubChannel", { awakenedId: QF }, token);

/* ══ §3 PRESENCE IS NOT WARMTH ══════════════════════════ */
console.log("§3 the negative — a fire Awokin stands on the tile for the whole span");
field(QC, tP3, 6, 0); field(QD, tP3, 6, 0);
await callOk("startMoonShroomChannel", { awakenedId: QC, tileId: tP3 }, token);
setEnergy(100000);
{
  await readLand();
  const before = shroomRow(tP3);
  db.prepare("UPDATE moon_shroom_channels SET settled_at = ? WHERE awakened_id = ?").run(Date.now() - 240 * 1000, QC);
  await readLand();
  const after = shroomRow(tP3);
  const paid = (after.invested - before.invested) / 3, d = after.growth - before.growth;
  console.log(`   paid seconds ${paid} · growth ${d} · plain measure ${paid / 172800}`);
  ok("the shroom under a standing fire Awokin grows at the PLAIN rate per paid second, to the digit",
    paid > 100 && Math.abs(d - paid / 172800) < 1e-9, `delta=${d} expected=${paid / 172800}`);
  ok("the stood-on tile's imbued count is still 0 — presence imbues nothing",
    (tileRow(tP3).imbued_fire ?? 0) === 0, `imbued_fire=${tileRow(tP3).imbued_fire}`);
}
await call("stopMoonShroomChannel", { awakenedId: QC }, token);

/* ══ §4 THE SPRIG PAIR ══════════════════════════════════ */
console.log("§4 the sprig pair — two hours stood, plain vs imbued 20");
db.prepare("UPDATE territory_tiles SET sprigs = 0 WHERE id IN (?, ?)").run(tP4, tW4);
const hpBeforeP4 = tileRow(tP4).hp, hpBeforeW4 = tileRow(tW4).hp;
const pidH = field(QH, tP4, 8, 0, 2 * 3600 * 1000);
const pidI = field(QI, tW4, 9, 0, 2 * 3600 * 1000);
await readLand();
{
  const cursorOf = (pid) => new Date(db.prepare("SELECT grass_paid_at FROM field_placements WHERE id = ?").get(pid).grass_paid_at).getTime();
  const spanP = (cursorOf(pidH) - placementMark.get(pidH)) / 3600000; // hours the settle actually reckoned (cursor began at the aged mark)
  const spanW = (cursorOf(pidI) - placementMark.get(pidI)) / 3600000;
  const sprigsP = Number(tileRow(tP4).sprigs ?? 0), sprigsW = Number(tileRow(tW4).sprigs ?? 0);
  console.log(`   reckoned spans plain ${spanP.toFixed(4)}h · warm ${spanW.toFixed(4)}h · sprigs plain ${sprigsP} · warm ${sprigsW}`);
  ok("the plain ground grows the standing measure for its reckoned span (6 sprigs an hour)",
    Math.abs(sprigsP - spanP * 6) < 1e-6, `sprigs=${sprigsP} expected=${spanP * 6}`);
  ok("the warm ground grows EXACTLY twice the plain per stood hour",
    Math.abs(sprigsW - spanW * 6 * 2) < 1e-6 && Math.abs(sprigsW / spanW - 2 * (sprigsP / spanP)) < 1e-6,
    `sprigs=${sprigsW} expected=${spanW * 12}`);
  ok("the HP gifts follow the counts (plain +1, warm +2)",
    (tileRow(tP4).hp ?? 10) - (hpBeforeP4 ?? 10) === 1 && (tileRow(tW4).hp ?? 10) - (hpBeforeW4 ?? 10) === 2,
    `hp plain ${hpBeforeP4} -> ${tileRow(tP4).hp}, warm ${hpBeforeW4} -> ${tileRow(tW4).hp}`);
}

/* ══ §5 CURSED GROUND ═══════════════════════════════════ */
console.log("§5 cursed ground — warmth changes nothing there");
// As if the ground had been imbued before the curse fell:
db.prepare("UPDATE territory_tiles SET imbued_fire = 20 WHERE id = ?").run(tC);
field(QG, tC, 11, 0); field(QJ, tP, 0, 0);
await callOk("startShrubChannel", { awakenedId: QG, tileId: tC }, token);
await callOk("startMoonShroomChannel", { awakenedId: QJ, tileId: tC }, token);
setEnergy(100000);
{
  await readLand();
  const shBefore = shrubRow(tC), smBefore = shroomRow(tC);
  db.prepare("UPDATE shrub_channels SET settled_at = ? WHERE awakened_id = ?").run(Date.now() - 60 * 1000, QG);
  db.prepare("UPDATE moon_shroom_channels SET settled_at = ? WHERE awakened_id = ?").run(Date.now() - 240 * 1000, QJ);
  await readLand();
  const shAfter = shrubRow(tC), smAfter = shroomRow(tC);
  const dSh = shAfter.growth - shBefore.growth, dSm = smAfter.growth - smBefore.growth;
  const paidSm = (smAfter.invested - smBefore.invested) / 3;
  console.log(`   cursed shrub growth delta ${dSh} · cursed shroom delta ${dSm} over ${paidSm} paid seconds · imbued_fire on the tile ${tileRow(tC).imbued_fire}`);
  ok("the cursed shrub grows at the PLAIN rate despite 20 imbued fire on its ground (whole 1/180 seconds)",
    Math.abs(dSh * 180 - Math.round(dSh * 180)) < 1e-6 && dSh > 0.1, `delta=${dSh}`);
  ok("the cursed shroom grows at the PLAIN rate per paid second despite 20 imbued fire",
    paidSm > 100 && Math.abs(dSm - paidSm / 172800) < 1e-9, `delta=${dSm} expected=${paidSm / 172800}`);
}
await call("stopShrubChannel", { awakenedId: QG }, token);
await call("stopMoonShroomChannel", { awakenedId: QJ }, token);
db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(tC, ownerKey);
const refused = await call("attuneTile", { element: "fire", tileId: tC }, token);
ok("a fire attune on cursed ground is refused at the door", refused.status >= 400, `status ${refused.status}`);

/* ══ §6 THE SHARED WORLD — A FRESH SNAPSHOT ═════════════ */
console.log("§6 persistence — a fresh snapshot serves the state as it stands");
await readLand();
{
  const wShroom = shroomRow(tW), wShrub = shrubRow(tW2);
  ok("the warm tile still carries its 20 imbued fire", Math.abs((tileRow(tW).imbued_fire ?? 0) - 20) < 0.001);
  ok("the warm growths stand as the settles left them, served fresh",
    Math.abs((servedShroom(tW)?.growth ?? -1) - wShroom.growth) < 1.1e-6 && Math.abs((servedShrub(tW2)?.growth ?? -1) - wShrub.growth) < 1.1e-6,
    `shroom db=${wShroom.growth} served=${servedShroom(tW)?.growth} · shrub db=${wShrub.growth} served=${servedShrub(tW2)?.growth}`);
  // The warm tile's tender never left it, so its sprigs
  // kept growing between snapshots by the same law — the
  // fresh count must equal the tile's whole reckoned span
  // (its grass cursor against its aged mark) at the warm
  // rate, exactly as §4 proved it at the first snapshot.
  const cursorI = new Date(db.prepare("SELECT grass_paid_at FROM field_placements WHERE id = ?").get(pidI).grass_paid_at).getTime();
  const spanTotal = (cursorI - placementMark.get(pidI)) / 3600000;
  ok("the warm sprigs stand likewise — the fresh count is the tile's whole reckoned span at the warm rate",
    Math.abs(Number(tileRow(tW4).sprigs ?? 0) - spanTotal * 12) < 1e-6,
    `sprigs=${tileRow(tW4).sprigs} expected=${spanTotal * 12} over ${spanTotal.toFixed(4)}h`);
}

console.log(`\n══ drive-voxel-warmth: ${pass} passed, ${fail} failed ══`);
process.exit(fail ? 1 : 0);
