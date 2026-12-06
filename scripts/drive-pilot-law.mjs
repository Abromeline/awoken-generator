// drive-pilot-law — the standalone proof of FIRE'S SUPPORT
// (Nigel, 2026-12-06, Amendment 26 AS CORRECTED ~17:41):
// fire does not lift — not itself, not anything. Fire
// Awokin imbue the land with energy so it floats easier,
// and the flotation discount rides on the floating thing's
// ground: the fire imbued into a held rock's SOURCE tile.
// (The first reading of the day's pilot law — a discount
// for the HOLDER's own fire aspect — was struck by Nigel
// the same day and never shipped; this drive proves the
// corrected shape, and its third leg proves the negative:
// a fire holder over unimbued ground pays the plain rate.)
// Split from drive-voxel-cut-levitate.mjs so the law's
// arithmetic can be proven on its own when the shared rig
// starves the full drive. Server legs only, real doors
// throughout: fire is imbued through attuneTile itself,
// peaks are cut and thrown through their doors, and each
// hold is settled by a getTerritory read over ten backdated
// minutes. Run after `npm run build`:
//   node scripts/drive-pilot-law.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const SCRATCH = join(process.env.HOME, "workspace/drive-cutlev-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "pilot-"));
process.env.PORT = "41351";
process.env.WORKSHOP_PASSWORD = "pilot-law-password";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:41351";
const PW = "pilot-law-password";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2500);

async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data?.data ?? data;
}

function figurePng(r, g, b) {
  const W = 150, H = 194;
  const px = new Uint8Array(W * H * 4);
  const plot = (x, y, a) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = Math.max(px[i + 3], a);
  };
  const disc = (cx, cy, rad, a) => { for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad) plot(cx + x, cy + y, a); };
  disc(75, 60, 30, 255);
  disc(75, 130, 36, 255);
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
try { db.exec("ALTER TABLE awakened ADD COLUMN greeter INTEGER NOT NULL DEFAULT 0"); } catch { /* fresh-DB stand-up */ }
const now = Date.now();
const claim = await call("claimTender", { password: PW, tenderName: "Imbuement Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 1, 1, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky", "fire"]) {
  db.prepare("INSERT INTO aspect_attunement (owner_key, element, points, lifetime_gains) VALUES (?, ?, 60, 60)").run(ownerKey, el);
}
const insTile = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, building, created_at) VALUES (?, ?, ?, 'stone', 0, 0, NULL, ?)");
const tS = Number(insTile.run(ownerKey, 0, 0, now).lastInsertRowid);   // the holder's stand
const tA = Number(insTile.run(ownerKey, 1, 0, now).lastInsertRowid);   // source A — never imbued
const tB = Number(insTile.run(ownerKey, 0, 1, now).lastInsertRowid);   // source B — fire worked into it below
const tC = Number(insTile.run(ownerKey, 2, 0, now).lastInsertRowid);   // the throw's landing ground
const tD = Number(insTile.run(ownerKey, 0, -1, now).lastInsertRowid);  // source D — never imbued (the fire-holder leg)
for (const t of [tA, tB, tD]) db.prepare("UPDATE territory_tiles SET sealed_trays = 5, height = 6 WHERE id = ?").run(t);

function seedAwokin(name, partPowers, aspectLevel, aspectElement) {
  blobs.put(`pilot/${name}.png`, figurePng(232, 196, 120), "image/png");
  const parts = [];
  const cats = ["body", "arms", "head"];
  for (let i = 0; i < partPowers.length; i++) {
    const cat = cats[i % cats.length];
    const key = `pilot/${name}-${cat}-${i}.png`;
    blobs.put(key, figurePng(232, 196, 120), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', ?, 4, 'stone', ?, 'image/png', ?)").run(`${name} ${cat} ${i}`, cat, partPowers[i], key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat} ${i}`, category: cat, rarity: "common", power: partPowers[i], toughness: 4, element: "stone" });
  }
  if (aspectLevel != null) {
    const key = `pilot/${name}-aspect.png`;
    blobs.put(key, figurePng(232, 196, 120), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, 'aspect', 'rare', 0, 0, ?, ?, 'image/png', ?)").run(`${name} aspect`, aspectElement, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} aspect`, category: "aspect", rarity: "rare", power: 0, toughness: 0, element: aspectElement, aspectLevel, aspectElement });
  }
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', ?, ?, ?)")
    .run(name, name, `pilot/${name}.png`, JSON.stringify(parts), "Imbuement Tender", ownerKey, now).lastInsertRowid);
}
const cutter = seedAwokin("Holder of the Proof", [5, 4, 3], 3, "stone");
db.prepare("INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at) VALUES (?, ?, ?, ?, ?)").run(ownerKey, cutter, tS, now, now);

const energyOf = () => db.prepare("SELECT energy FROM tender_resources WHERE owner_key = ?").get(ownerKey).energy;
const rockRow = () => db.prepare("SELECT id, upkeep_bank FROM levitated_rocks WHERE owner_key = ? AND state = 'held'").get(ownerKey);
const tileRow = (id) => db.prepare("SELECT * FROM territory_tiles WHERE id = ?").get(id);
const PLAIN_RATE = 3 * (10 / 22); // 3 hex-worths × 1/hex-worth/min × the Power discount (power 12), ≈ 1.3636/min

/* settle the currently held rock over ten backdated minutes
   and return the accrual (whole points charged + the change
   in the banked fraction). */
async function settleTenMinutes(rockId) {
  const bankBefore = rockRow()?.upkeep_bank ?? 0;
  db.prepare("UPDATE levitated_rocks SET settled_at = ? WHERE id = ?").run(Date.now() - 10 * 60 * 1000, rockId);
  const before = energyOf();
  await call("getTerritory", {}, token);
  const after = energyOf();
  const bankAfter = rockRow()?.upkeep_bank ?? 0;
  return (before - after) + (bankAfter - bankBefore);
}

/* ══ §0 FIRE IMBUIES THE LAND, THROUGH THE ATTUNE DOOR ══ */
console.log("§0 fire imbues tile B through attuneTile");
let imbuedB = 0;
{
  db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(tB, ownerKey);
  let last = null;
  for (let i = 0; i < 12; i++) last = await call("attuneTile", { element: "fire", tileId: tB }, token);
  imbuedB = tileRow(tB).imbued_fire ?? 0;
  console.log(`   twelve fire attunes -> imbued_fire ${imbuedB}; last answer: ${JSON.stringify(last).slice(0, 160)}`);
  ok("the fire attune is taken whole at the door (no refusal) and names the imbuement", !!last && last.attuneElement === "fire" && Math.abs((last.imbuedFire ?? 0) - imbuedB) < 0.011, JSON.stringify(last).slice(0, 160));
  ok("the imbued fire stands on the tile's own record", imbuedB > 0, `imbued_fire=${imbuedB}`);
  const mix = tileRow(tB).mix_points ? JSON.parse(tileRow(tB).mix_points) : {};
  ok("the terrain ledger gains NO fire line (fire holds no ledger line, turns nothing, grows no tray)", !("fire" in mix) && tileRow(tB).element === "stone" && tileRow(tB).sealed_trays === 5, `mix=${JSON.stringify(mix)} element=${tileRow(tB).element} trays=${tileRow(tB).sealed_trays}`);
  ok("the untouched sources stand unimbued", (tileRow(tA).imbued_fire ?? 0) === 0 && (tileRow(tD).imbued_fire ?? 0) === 0);
}

/* ══ §1 THE PLAIN HOLD — UNIMBUED GROUND ════════════════ */
console.log("§1 the plain hold — a rock cut from unimbued ground");
let accruedPlain = 0;
{
  const cut = await call("cutPeak", { awakenedId: cutter, tileId: tA }, token);
  ok("the cut severs 3 hex-worths from source A", cut.severed === 3, JSON.stringify(cut).slice(0, 160));
  accruedPlain = await settleTenMinutes(rockRow().id);
  const minutes = accruedPlain / PLAIN_RATE;
  console.log(`   accrued ${accruedPlain.toFixed(3)} over ${minutes.toFixed(2)} min at the plain rate ${PLAIN_RATE.toFixed(4)}/min`);
  ok("the unimbued hold accrues at the plain Power-discounted rate", minutes >= 10 && minutes < 11, `accrued=${accruedPlain} minutes=${minutes}`);
  await call("throwPeak", { awakenedId: cutter, tileId: tC }, token);
}

/* ══ §2 THE IMBUED HOLD — THE SAME HOLDER, IMBUED GROUND ═ */
console.log("§2 the imbued hold — the same holder, ground with fire worked in");
{
  const cut = await call("cutPeak", { awakenedId: cutter, tileId: tB }, token);
  ok("the cut severs 3 hex-worths from source B", cut.severed === 3, JSON.stringify(cut).slice(0, 160));
  const accrued = await settleTenMinutes(rockRow().id);
  const imbueRate = PLAIN_RATE / (1 + 0.05 * imbuedB);
  const minutes = accrued / imbueRate;
  console.log(`   imbued_fire ${imbuedB} -> rate ${imbueRate.toFixed(4)}/min; accrued ${accrued.toFixed(3)} over ${minutes.toFixed(2)} min`);
  ok("the imbued hold accrues at the imbuement-discounted rate (the discount read the source tile)", minutes >= 10 && minutes < 11, `accrued=${accrued} minutes=${minutes}`);
  ok("the imbued hold is truly cheaper than the plain hold", accrued < accruedPlain - 2, `imbued=${accrued} plain=${accruedPlain}`);
  await call("throwPeak", { awakenedId: cutter, tileId: tC }, token);
}

/* ══ §3 FIRE AT THE HELM LIFTS NOTHING ══════════════════ */
console.log("§3 the negative leg — a fire holder over unimbued ground pays the plain rate");
{
  const row = db.prepare("SELECT composition_json FROM awakened WHERE id = ?").get(cutter);
  const layers = JSON.parse(row.composition_json);
  for (const l of layers) if (l && l.category === "aspect") l.aspectElement = "fire";
  db.prepare("UPDATE awakened SET composition_json = ? WHERE id = ?").run(JSON.stringify(layers), cutter);
  const cut = await call("cutPeak", { awakenedId: cutter, tileId: tD }, token);
  ok("the fire-aspect holder still cuts (the gate reads aspect level, not element)", cut.severed === 3, JSON.stringify(cut).slice(0, 160));
  const accrued = await settleTenMinutes(rockRow().id);
  const minutes = accrued / PLAIN_RATE;
  console.log(`   accrued ${accrued.toFixed(3)} over ${minutes.toFixed(2)} min at the plain rate ${PLAIN_RATE.toFixed(4)}/min`);
  ok("the fire holder's hold accrues at the PLAIN rate (its own fire buys nothing)", minutes >= 10 && minutes < 11, `accrued=${accrued} minutes=${minutes}`);
  ok("and it is no cheaper than the stone holder's plain hold was", accrued > accruedPlain - 1.5, `fire-holder=${accrued} plain=${accruedPlain}`);
}

console.log(`\n══ drive-pilot-law: ${pass} passed, ${fail} failed ══`);
process.exit(fail ? 1 : 0);
