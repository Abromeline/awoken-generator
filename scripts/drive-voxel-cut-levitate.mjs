// drive-voxel-cut-levitate — the Cut and Levitate build
// (Nigel, commissioned 2026-12-06; the voxel design's
// Amendments 2, 15, 19 and 22): a raised stack's peak is
// severed by an Awokin whose POWER and ASPECT both pass the
// gate, held aloft on energy upkeep at the Power-discounted
// rate, thrown onto the dark — damage, burial, a hill of
// real terrain that persists, and the shatter's particles
// crediting their landing tiles at 0.05 of value.
//
// Proves, against the real server on a seeded land:
//   §1 the gate refuses, in the server's own words: an
//      Awokin short on POWER, and one strong but aspect-poor.
//   §2 the cut: the stack's top half severs clean across; the
//      lower stack stands at its remaining height; the rock
//      is served held above its holder.
//   §3 the upkeep arithmetic: the charged whole points plus
//      the banked fraction equal the Power-discounted rate
//      (3 hex-worths, Power 12 → 3 × 1 × 10/22 per minute)
//      over the unsettled span — ten backdated minutes plus
//      this rig's own slow seconds inside the read.
//   §4 the throw's reckoning: harm 6 across the area; the
//      Fray, Hollow and Unraveler felled; the Tangle buried —
//      held_until and buried_until set, unmoved by later
//      reads; the hill standing as rubble_height rows and
//      still standing after a fresh snapshot; the particles'
//      grants (18 × 0.25 stone) credited to the area's banks.
//   §5 the fall: with the purse empty and upkeep owing, the
//      next read drops the second peak where it hangs — a
//      landing on the holder's own tile, kind "fall".
//   §6 the pictures, in the seat: the held rock; the throw
//      in flight; the settled hill. (Run last and on a
//      re-raised fixture stack: the seat's page polls the
//      land for minutes, and the living war eats standing
//      figures over that span — the server legs above walk
//      in seconds, before the war can move. The first run of
//      this drive learned that the hard way, and also that
//      the client bundle must be built — `npm run build` —
//      before the seat exists to open.)
// Screenshots land in ~/workspace/voxel-cut-levitate-proof/.
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-voxel-cut-levitate.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");

const SCRATCH = join(process.env.HOME, "workspace/drive-cutlev-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "41341";
process.env.WORKSHOP_PASSWORD = "cutlev-drive-password";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:41341";
const PW = "cutlev-drive-password";
const PROOF = join(process.env.HOME, "workspace/voxel-cut-levitate-proof");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2500);

async function callRaw(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, body: data?.data ?? data, raw: data };
}
async function call(action, args, token) {
  const r = await callRaw(action, args, token);
  if (r.status >= 400) throw new Error(`${action} -> ${r.status}: ${JSON.stringify(r.raw)}`);
  return r.body;
}

/* a small drawn figure as a real PNG — the drive's own
   stand-in art for the seeded Awokin (the shape proves the
   road, not the art) */
function figurePng(r, g, b) {
  const W = 150, H = 194;
  const px = new Uint8Array(W * H * 4);
  const plot = (x, y, a) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = Math.max(px[i + 3], a);
  };
  const disc = (cx, cy, rad, a) => { for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad) plot(cx + x, cy + y, a); };
  const capsule = (x0, y0, x1, y1, rad, a) => {
    const steps = 60;
    for (let s = 0; s <= steps; s++) disc(Math.round(x0 + (x1 - x0) * s / steps), Math.round(y0 + (y1 - y0) * s / steps), rad, a);
  };
  disc(75, 34, 17, 255);
  capsule(75, 52, 75, 128, 21, 255);
  capsule(56, 66, 34, 108, 8, 255);
  capsule(94, 66, 116, 108, 8, 255);
  capsule(64, 126, 58, 182, 9, 255);
  capsule(86, 126, 94, 182, 9, 255);
  const raw = Buffer.alloc((W * 4 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 4 + 1)] = 0;
    Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (W * 4 + 1) + 1);
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
    let crc = 0xffffffff;
    for (const byte of td) { crc ^= byte; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
    const crcB = Buffer.alloc(4); crcB.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, td, crcB]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const db = new Database(join(process.env.DATA_DIR, "app.db"));
try { db.exec("ALTER TABLE awakened ADD COLUMN greeter INTEGER NOT NULL DEFAULT 0"); } catch { /* fresh-DB stand-up, as the other drives do */ }
const now = Date.now();

/* ══ THE WORLD ═════════════════════════════════════════ */
const claim = await call("claimTender", { password: PW, tenderName: "Cut Levitate Drive Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 0, 1, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky"]) {
  db.prepare("INSERT INTO aspect_attunement (owner_key, element, points, lifetime_gains) VALUES (?, ?, 60, 60)").run(ownerKey, el);
}

const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const spiral = [];
for (let q = -6; q <= 6; q++) for (let r = -6; r <= 6; r++) if (hexDist(q, r) <= 4) spiral.push({ q, r, d: hexDist(q, r) });
spiral.sort((a, b) => a.d - b.d || a.q - b.q || a.r - b.r);
const insTile = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, building, created_at) VALUES (?, ?, ?, ?, ?, 0, NULL, ?)");
const tileIdAt = new Map();
for (const t of spiral) {
  const cursed = t.d >= 4 ? 1 : 0;
  const id = Number(insTile.run(ownerKey, t.q, t.r, "stone", cursed, now).lastInsertRowid);
  tileIdAt.set(`${t.q},${t.r}`, id);
}
const tileAt = (q, r) => tileIdAt.get(`${q},${r}`);
// THE MOUNTAIN: the tile at (1,0) — a full attunement-built
// stack, five sealed trays standing at height 6 (Amendment
// 23: a mountain is what attunement raised)
db.prepare("UPDATE territory_tiles SET sealed_trays = 5, height = 6 WHERE id = ?").run(tileAt(1, 0));

function seedAwokin(name, rr, gg, bb, partPowers, aspectLevel) {
  blobs.put(`cldrive/${name}.png`, figurePng(rr, gg, bb), "image/png");
  const parts = [];
  const cats = ["body", "arms", "head"];
  for (let i = 0; i < partPowers.length; i++) {
    const cat = cats[i % cats.length];
    const key = `cldrive/${name}-${cat}-${i}.png`;
    blobs.put(key, figurePng(rr, gg, bb), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', ?, 4, 'stone', ?, 'image/png', ?)").run(`${name} ${cat} ${i}`, cat, partPowers[i], key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat} ${i}`, category: cat, rarity: "common", power: partPowers[i], toughness: 4, element: "stone" });
  }
  if (aspectLevel != null) {
    const key = `cldrive/${name}-aspect.png`;
    blobs.put(key, figurePng(rr, gg, bb), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, 'aspect', 'rare', 0, 0, 'stone', ?, 'image/png', ?)").run(`${name} aspect`, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} aspect`, category: "aspect", rarity: "rare", power: 0, toughness: 0, element: "stone", aspectLevel, aspectElement: "stone" });
  }
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', ?, ?, ?)")
    .run(name, name, `cldrive/${name}.png`, JSON.stringify(parts), "Cut Levitate Drive Tender", ownerKey, now).lastInsertRowid);
}
// the cutter: Power 5+4+3 = 12, Aspect III — passes the gate
const cutter = seedAwokin("Peakhand of the Drive", 232, 196, 120, [5, 4, 3], 3);
// the weak: Power 3, Aspect III — refused on POWER
const weak = seedAwokin("Smallhand of the Drive", 150, 190, 235, [1, 1, 1], 3);
// the aspect-poor: Power 12, no aspect worn — refused on ASPECT
const bare = seedAwokin("Barehand of the Drive", 190, 150, 220, [5, 4, 3], null);
const insPlacement = db.prepare("INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at) VALUES (?, ?, ?, ?, ?)");
insPlacement.run(ownerKey, cutter, tileAt(0, 0), now, now);
insPlacement.run(ownerKey, weak, tileAt(0, 1), now, now);
insPlacement.run(ownerKey, bare, tileAt(1, 1), now, now);

/* the dark standing where the peak will fall is seeded in
   §4, seconds before the throw — NOT here. On this rig each
   leg takes minutes of wall-clock, and the living war moves
   in that time: wanderers seeded at the start marched, fought
   and cursed the ground under them long before the throw
   (this drive's second run watched exactly that happen).
   Seeded at the throw's doorstep, they stand where they were
   placed when it lands. */
const insWanderer = db.prepare("INSERT INTO homeland_wanderers (owner_key, tile_id, kind, spawned_at, hp, pos_q, pos_r, power, lvl, seed_rising) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 0)");
let wFray, wHollow, wUnraveler, wTangle, wFar;

const energyOf = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key = ?").get(ownerKey).energy;
const rockRows = () => db.prepare("SELECT * FROM levitated_rocks WHERE owner_key = ? ORDER BY id").all(ownerKey);
const tileRow = (id) => db.prepare("SELECT * FROM territory_tiles WHERE id = ?").get(id);
const stoneBankOf = (snap, tileId) => {
  const t = (snap.tiles ?? []).find((x) => x.id === tileId);
  return t?.mix?.stone ?? 0;
};

/* ══ §1 THE GATE REFUSES, IN THE SERVER'S OWN WORDS ════ */
console.log("§1 the gate refuses");
{
  const r1 = await callRaw("cutPeak", { awakenedId: weak, tileId: tileAt(1, 0) }, token);
  const msg1 = String(r1.raw?.error ?? r1.raw?.message ?? JSON.stringify(r1.raw));
  console.log("   weak:", r1.status, msg1);
  ok("an Awokin short on Power is refused, in plain words naming both numbers", r1.status >= 400 && msg1.includes("Power 10") && msg1.includes("holds 3"), msg1);
  const r2 = await callRaw("cutPeak", { awakenedId: bare, tileId: tileAt(1, 0) }, token);
  const msg2 = String(r2.raw?.error ?? r2.raw?.message ?? JSON.stringify(r2.raw));
  console.log("   bare:", r2.status, msg2);
  ok("an Awokin with no aspect is refused, in plain words naming the aspect gate", r2.status >= 400 && msg2.includes("aspect") && msg2.includes("level 3"), msg2);
  ok("the stack stands whole after both refusals", tileRow(tileAt(1, 0)).sealed_trays === 5 && rockRows().length === 0);
}

/* ══ §2 THE CUT ════════════════════════════════════════ */
console.log("§2 the cut");
let rockId = null;
{
  const r = await call("cutPeak", { awakenedId: cutter, tileId: tileAt(1, 0) }, token);
  console.log("   cut:", JSON.stringify(r));
  rockId = r.rock?.id ?? null;
  ok("the cut severs the top half of the 6-high stack — 3 hex-worths", r.severed === 3 && r.rock?.hexWorths === 3, JSON.stringify(r));
  ok("the lower stack stands at its remaining height (3)", r.sourceHeight === 3 && tileRow(tileAt(1, 0)).sealed_trays === 2, `sealed=${tileRow(tileAt(1, 0)).sealed_trays}`);
  const snap = await call("getTerritory", {}, token);
  const lev = (snap.levitations ?? []).find((l) => l.awakenedId === cutter);
  ok("the snapshot serves the rock held by its cutter, over its standing tile", !!lev && lev.holderTileId === tileAt(0, 0) && lev.sourceTileId === tileAt(1, 0), JSON.stringify(snap.levitations));
  const served = (snap.placements ?? []).find((p) => p.awakenedId === cutter);
  ok("the placement serves the gate's own numbers (power 12, aspect 3)", served?.power === 12 && served?.aspectLevel === 3, JSON.stringify({ power: served?.power, aspectLevel: served?.aspectLevel }));
}

/* ══ §3 THE UPKEEP ARITHMETIC ══════════════════════════ */
console.log("§3 the upkeep — ten minutes at the Power-discounted rate");
{
  // rate = hexWorths × 1 × 10/(10+Power) per minute
  //      = 3 × 10/22 ≈ 1.3636/min → 10 minutes bank 13.63 →
  // 13 whole energy points charged, the fraction (0.63 plus
  // the real seconds this leg itself takes, still under one
  // whole point) banking on the rock's own clock
  db.prepare("UPDATE levitated_rocks SET settled_at = ? WHERE id = ?").run(Date.now() - 10 * 60 * 1000, rockId);
  const before = energyOf();
  await call("getTerritory", {}, token);
  const after = energyOf();
  console.log(`   energy ${before} -> ${after}`);
  // the arithmetic, read off the rock's own record: the
  // charged whole points plus the banked fraction must equal
  // the rate (3 × 10/22 per minute) times the minutes the
  // rock stood unsettled — the ten backdated minutes plus
  // this rig's own slow seconds inside the read, never more
  // than a minute of them. A wrong rate, a missing discount
  // or a whole-point rounding breaks one of these two.
  const charged = before - after;
  const bank = rockRows().find((r) => r.id === rockId)?.upkeep_bank ?? 0;
  const accrued = charged + bank;
  const minutes = accrued / (30 / 22);
  ok("the upkeep charges whole points only, the fraction banking (charged = floor of the accrual)", charged === Math.floor(accrued) && bank > 0 && bank < 1, `charged=${charged} bank=${bank}`);
  ok("the accrual is the Power-discounted rate over the unsettled span (10 min + the read's own seconds, < 11 min)", minutes >= 10 && minutes < 11, `accrued=${accrued} minutes=${minutes}`);
}

/* ══ §3b FIRE AT THE HELM LIFTS NOTHING ════════════════ */
console.log("§3b fire at the helm lifts nothing — the same hold, a fire holder, unimbued ground");
{
  // FIRE'S SUPPORT, AS CORRECTED (Nigel, 2026-12-06 ~17:41,
  // Amendment 26): fire does not lift — not itself, not
  // anything. The day's first pilot reading (a discount for
  // the holder's own fire aspect) was struck the same day
  // and never shipped; the discount rides on the fire
  // IMBUIED INTO the source ground (proven in
  // drive-pilot-law.mjs). Here the negative leg: the
  // cutter's aspect is turned to FIRE III in its own record,
  // its rock's source tile (1,0) holds no imbued fire, and
  // the same ten backdated minutes must accrue at the PLAIN
  // Power-discounted rate of §3 — 3 × 10/22 ≈ 1.3636/min —
  // and plainly NOT at the struck pilot rate. The aspect
  // stays fire for the drive's remainder — nothing
  // downstream reads its element.
  const row = db.prepare("SELECT composition_json FROM awakened WHERE id = ?").get(cutter);
  const layers = JSON.parse(row.composition_json);
  for (const l of layers) if (l && l.category === "aspect") l.aspectElement = "fire";
  db.prepare("UPDATE awakened SET composition_json = ? WHERE id = ?").run(JSON.stringify(layers), cutter);
  const bankRowBefore = rockRows().find((r) => r.id === rockId);
  db.prepare("UPDATE levitated_rocks SET settled_at = ? WHERE id = ?").run(Date.now() - 10 * 60 * 1000, rockId);
  const before = energyOf();
  await call("getTerritory", {}, token);
  const after = energyOf();
  const charged = before - after;
  const bankAfter = rockRows().find((r) => r.id === rockId)?.upkeep_bank ?? 0;
  const accrued = charged + (bankAfter - (bankRowBefore?.upkeep_bank ?? 0));
  const minutes = accrued / (30 / 22);
  console.log(`   energy ${before} -> ${after}; plain rate ${(30 / 22).toFixed(4)}/min; accrued ${accrued.toFixed(3)} over ${minutes.toFixed(2)} min`);
  ok("the fire holder's hold accrues at the PLAIN rate (its own fire buys nothing)", minutes >= 10 && minutes < 11, `accrued=${accrued} minutes=${minutes}`);
  ok("and plainly not at the struck pilot rate (the hold did NOT get cheaper)", accrued > 10 * (3 * (10 / 22) * (1 / (1 + 0.25 * 3))) + 2, `accrued=${accrued} vs struck-pilot 7.79`);
}

/* ══ §4 THE THROW'S RECKONING ══════════════════════════ */
console.log("§4 the throw's reckoning");
{
  const bankBefore = new Map();
  {
    const snap = await call("getTerritory", {}, token);
    for (const id of [tileAt(2, 0), tileAt(1, 0), tileAt(2, -1), tileAt(3, -1), tileAt(3, 0), tileAt(2, 1), tileAt(1, 1)]) bankBefore.set(id, stoneBankOf(snap, id));
  }
  // the dark, seeded at the throw's doorstep (see the world
  // section's note): Fray (3 hp), Hollow (4), Unraveler (5)
  // inside the harm's reach of a 3-hex-worth peak (harm 6);
  // the Tangle (7 hp) survives it, buried; a second Fray
  // stands outside the area at (4,0), untouched
  const wNow = Date.now();
  wFray = Number(insWanderer.run(ownerKey, tileAt(2, 0), "fray", wNow, 3, 2, 0, 1).lastInsertRowid);
  wHollow = Number(insWanderer.run(ownerKey, tileAt(2, -1), "hollow", wNow, 4, 2, -1, 1).lastInsertRowid);
  wUnraveler = Number(insWanderer.run(ownerKey, tileAt(3, 0), "unraveler", wNow, 5, 3, 0, 2).lastInsertRowid);
  wTangle = Number(insWanderer.run(ownerKey, tileAt(2, 1), "tangle", wNow, 7, 2, 1, 2).lastInsertRowid);
  wFar = Number(insWanderer.run(ownerKey, tileAt(4, 0), "fray", wNow, 3, 4, 0, 1).lastInsertRowid);
  const r = await call("throwPeak", { awakenedId: cutter, tileId: tileAt(2, 0) }, token);
  console.log("   throw:", JSON.stringify(r).slice(0, 400));
  ok("the landing's harm is the piece's weight reckoned whole: 3 hex-worths × 2 = 6", r.harm === 6, JSON.stringify(r).slice(0, 200));
  const felled = new Set(r.felled ?? []);
  ok("the Fray, the Hollow and the Unraveler are felled by it", felled.has(wFray) && felled.has(wHollow) && felled.has(wUnraveler), `felled=${[...felled]}`);
  ok("the Tangle survives, buried", (r.buried ?? []).includes(wTangle), `buried=${JSON.stringify(r.buried)}`);
  const tangle = db.prepare("SELECT * FROM homeland_wanderers WHERE id = ?").get(wTangle);
  const tLeft = Date.now();
  ok("the buried Tangle's stores are set: buried_until and held_until ~30 s out", !!tangle && tangle.buried_until > tLeft && tangle.buried_until - tLeft <= 30000 && tangle.held_until >= tangle.buried_until, JSON.stringify(tangle && { buried_until: tangle.buried_until, held_until: tangle.held_until, hp: tangle.hp }));
  // the peak left it at 1 (7 − 6 — it stands in `buried`,
  // not `felled`); the live war reconciles every 500 ms on
  // the server's own clock and may shave it further in the
  // seconds before this read, so the proof is: alive, and
  // at no more than the 1 the peak left
  ok("the buried Tangle stands alive at no more than 1 hp (7 − 6 from the peak)", !!tangle && tangle.hp > 0 && tangle.hp <= 1, `hp=${tangle?.hp}`);
  ok("the far Fray outside the area is untouched", db.prepare("SELECT hp FROM homeland_wanderers WHERE id = ?").get(wFar)?.hp === 3);
  const areaIds = [tileAt(2, 0), tileAt(1, 0), tileAt(2, -1), tileAt(3, -1), tileAt(3, 0), tileAt(2, 1), tileAt(1, 1)];
  const rubbleSum = areaIds.reduce((s, id) => s + (tileRow(id).rubble_height ?? 0), 0);
  ok("the hill stands as rubble rows: the piece's 3 hex-worths across the area", rubbleSum === 3, `sum=${rubbleSum}`);
  ok("the landing tile carries the greater share (2 of 3)", tileRow(tileAt(2, 0)).rubble_height === 2, `centre=${tileRow(tileAt(2, 0)).rubble_height}`);
  const grantSum = (r.grants ?? []).reduce((s, g) => s + g.points, 0);
  ok("the shatter's particles credit 0.05 of value: 18 particles × 0.25 = 4.5 stone across the area's banks", Math.abs(grantSum - 4.5) < 0.011, `grants=${JSON.stringify(r.grants)}`);
  // a fresh snapshot: the hill persists, the rock is gone
  // from the sky, the flight is served, the buried Tangle
  // has not moved, and the banks gained exactly the grants
  const snap = await call("getTerritory", {}, token);
  const servedCentre = (snap.tiles ?? []).find((t) => t.id === tileAt(2, 0));
  ok("a fresh snapshot still serves the hill (rubbleHeight 2 on the landing tile)", servedCentre?.rubbleHeight === 2, `served=${servedCentre?.rubbleHeight}`);
  ok("no rock is held after the throw", (snap.levitations ?? []).length === 0);
  ok("the flight is served back, kind 'throw', holder's tile to landing tile", snap.peakFlight?.kind === "throw" && snap.peakFlight?.fromTileId === tileAt(0, 0) && snap.peakFlight?.toTileId === tileAt(2, 0), JSON.stringify(snap.peakFlight));
  const servedTangle = (snap.wanderers ?? []).find((w) => w.id === wTangle);
  ok("the buried Tangle is served unmoved, its burial on its face", !!servedTangle && servedTangle.posQ === 2 && servedTangle.posR === 1 && (servedTangle.buriedUntil ?? 0) > Date.now(), JSON.stringify(servedTangle));
  const gained = areaIds.reduce((s, id) => s + (stoneBankOf(snap, id) - (bankBefore.get(id) ?? 0)), 0);
  ok("the area tiles' stone banks gained the particles' grants (4.5 in all, the standing press's seconds of noise inside the tolerance)", Math.abs(gained - 4.5) < 0.05, `gained=${gained}`);
}

/* ══ §5 THE FALL ═══════════════════════════════════════ */
console.log("§5 the fall — upkeep unpaid, the rock drops where it hangs");
{
  // the stack at (1,0) stands at 3 now — cut it again:
  // 2 hex-worths severed, 1 left standing. (If the war's
  // curse took the stack tile during the long legs above,
  // the fixture restores its clean state — the fall leg
  // proves the fall, not the tile's history; run 2 watched
  // the curse eat it.)
  if (tileRow(tileAt(1, 0)).cursed) {
    console.log("   note: the war cursed the stack tile during the earlier legs; the fixture restores it clean for the fall");
    db.prepare("UPDATE territory_tiles SET cursed = 0 WHERE id = ?").run(tileAt(1, 0));
  }
  const r = await call("cutPeak", { awakenedId: cutter, tileId: tileAt(1, 0) }, token);
  ok("the second cut severs 2 hex-worths from the remaining stack", r.severed === 2, JSON.stringify(r));
  const rock2 = r.rock.id;
  db.prepare("UPDATE tender_resources SET energy = 0 WHERE owner_key = ?").run(ownerKey);
  db.prepare("UPDATE levitated_rocks SET settled_at = ? WHERE id = ?").run(Date.now() - 10 * 60 * 1000, rock2);
  const snap = await call("getTerritory", {}, token);
  ok("the unpaid rock is no longer held after the read", !(snap.levitations ?? []).some((l) => l.id === rock2));
  ok("the fall is served as a flight of kind 'fall', onto the holder's own tile", snap.peakFlight?.kind === "fall" && snap.peakFlight?.toTileId === tileAt(0, 0), JSON.stringify(snap.peakFlight));
  const centre = tileRow(tileAt(0, 0)).rubble_height ?? 0;
  ok("the fall leaves its hill on the holder's ground (centre share 1 of 2)", centre === 1, `centre=${centre}`);
  ok("the purse was not charged past empty", energyOf() === 0, `energy=${energyOf()}`);
}

/* ══ §6 THE PICTURES, IN THE SEAT ══════════════════════ */
console.log("§6 the pictures — the seat");
async function workshopUnlock(pw) {
  const res = await fetch(`${BASE}/api/workshop/unlock`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, token: data?.token ?? data?.data?.token ?? null };
}
const workshopTok = (await workshopUnlock(process.env.WORKSHOP_PASSWORD)).token;
ok("the workshop key mints its token for the seat", !!workshopTok);
{
  // the picture fixture: a fresh stack raised beside the
  // cutter (the drive's own seeded land, re-dealt for the
  // camera), the cutter standing if the war took it in the
  // legs above, the purse refilled — then the cut walks the
  // real door, and the seat draws what the server holds
  db.prepare("UPDATE territory_tiles SET sealed_trays = 5, height = 6, rubble_height = 0, cursed = 0 WHERE id = ?").run(tileAt(0, 1));
  const standing = db.prepare("SELECT id FROM field_placements WHERE owner_key = ? AND awakened_id = ?").get(ownerKey, cutter);
  if (!standing) insPlacement.run(ownerKey, cutter, tileAt(0, 0), Date.now(), Date.now());
  db.prepare("UPDATE awakened SET dispersed_until = NULL WHERE id = ?").run(cutter);
  db.prepare("UPDATE tender_resources SET energy = 500 WHERE owner_key = ?").run(ownerKey);
  const cutPic = await call("cutPeak", { awakenedId: cutter, tileId: tileAt(0, 1) }, token);
  ok("the picture leg's cut severs its 3 hex-worths through the real door", cutPic.severed === 3, JSON.stringify(cutPic).slice(0, 160));
}
const LAUNCH = { headless: true, protocolTimeout: 120000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] };
let browser = null, page = null;
try {
  browser = await puppeteer.launch(LAUNCH);
  page = await browser.newPage();
  await page.setViewport({ width: 1024, height: 720, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 240)));
  await page.evaluateOnNewDocument((tt, wt) => {
    window.localStorage.setItem("awoken-tender-token", tt);
    if (wt) window.localStorage.setItem("awoken-workshop-token", wt);
  }, token, workshopTok);
  await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
  let canvasUp = false;
  for (let i = 0; i < 72 && !canvasUp; i++) {
    canvasUp = await page.evaluate(() => !!document.querySelector(".voxel-land-3d canvas")).catch(() => false);
    if (!canvasUp) await sleep(2500);
  }
  ok("the seat's canvas stands", canvasUp);
  for (let i = 0; i < 120; i++) {
    const s = await page.evaluate(() => window.__v08Stats ?? null).catch(() => null);
    if (s && s.queued === 0 && s.chunks > 0) break;
    await sleep(2000);
  }
  // draw in toward the heartland, where the cutter stands
  const box = await page.evaluate(() => {
    const c = document.querySelector(".voxel-land-3d canvas");
    const r = c.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.mouse.move(box.x, box.y);
  for (let i = 0; i < 7; i++) { await page.mouse.wheel({ deltaY: -600 }); await sleep(350); }
  await sleep(2500);
  await page.screenshot({ path: join(PROOF, "01-held-rock.png") });
  ok("picture taken: the held rock", true);
  // the throw, fired from inside the page so the seat's own
  // next snapshot carries the flight — frames are captured
  // through the flight and the shatter, and the flight frame
  // is chosen from the burst afterwards
  const thrown = await page.evaluate(async (args) => {
    const res = await fetch("/api/throwPeak", {
      method: "POST",
      headers: { "content-type": "application/json", "x-tender-token": window.localStorage.getItem("awoken-tender-token") },
      body: JSON.stringify(args),
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, body: data?.data ?? data };
  }, { awakenedId: cutter, tileId: tileAt(2, 0) });
  console.log("   picture throw:", thrown.status, JSON.stringify(thrown.body).slice(0, 200));
  ok("the picture throw answers from inside the seat", thrown.status < 400, `status=${thrown.status}`);
  const frames = [];
  for (let i = 0; i < 26; i++) {
    const p = join(PROOF, `flight-${String(i).padStart(2, "0")}.png`);
    await page.screenshot({ path: p });
    frames.push(p);
    await sleep(120);
  }
  ok("picture burst taken through the flight and shatter", frames.length === 26);
  await sleep(3500);
  await page.screenshot({ path: join(PROOF, "03-settled-hill.png") });
  ok("picture taken: the settled hill", true);
} catch (e) {
  ok("the seat legs — NOT CARRIED BY THIS RIG", false, String(e).slice(0, 200));
} finally {
  if (browser) await browser.close().catch(() => {});
}

console.log(`\n══ drive-voxel-cut-levitate: ${pass} passed, ${fail} failed ══`);
process.exit(fail ? 1 : 0);
