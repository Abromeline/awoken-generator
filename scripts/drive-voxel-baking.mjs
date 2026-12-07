// drive-voxel-baking — BAKING, FIRE'S THIRD GIFT (Nigel,
// 2026-12-06, Amendment 26; fate chosen ~18:13 — baking
// wired as its own build). Fire does not defend anything
// itself: fire Awokin imbue the land with energy, and rock
// standing on imbued ground is baked — it takes less harm.
// The baking is the LAND's, read from the ground under the
// rock at the moment the blow lands, so no fire Awokin
// need stand anywhere near.
//
// WHAT ROCK'S DEFENCE WAS FOUND TO BE (the finding this
// drive proves against): the game's buildings carry no HP
// and are never harmed; bare terrain takes no damage (the
// stack-erosion road was retired by the mixing law of
// 2026-10-25 and its damageTopTray stands uncalled; the
// chew gathers progress on the dark, wearing no rock; the
// peak landing harms figures only). The rock that IS harmed
// is the WALLS: a dark hacking a rock wall or a Black Gate
// at WALL_HACK_DMG a strike (settleHomelandBattle). Baking
// is wired there and only there: the hack deals
// WALL_HACK_DMG / (1 + 0.05 × the imbued fire of the ground
// under the node) — BAKING_IMBUED_FIRE_PER_POINT, the same
// per-point figure as the levitate and warmth constants.
//
// Proven on the real server, at its own doors:
//   §0 THE FACTOR, READ DIRECTLY: bakedHarmFactor(0) = 1,
//      bakedHarmFactor(20) = 0.5 — and twenty fire attunes
//      through attuneTile lay exactly 20 imbued fire on
//      each baked ground (the warmth drive's road).
//   §1 THE GATE PAIR: two Black Gates (placement_id 0 —
//      they stand by HP alone), one on plain ground, one
//      on ground imbued with 20 fire; a dark stands on its
//      own goal tile 0.6 from each gate (the bulwark
//      drive's §C staging — it does not walk; it can only
//      strike) and hacks it through real settles. The
//      plain gate's node loses whole points;
//      the baked gate's node loses EXACTLY half as much,
//      strike for strike (the mirrored staging walks both
//      darks the same road in the same window).
//   §2 THE ROCK WALL PAIR: the same pair at the walls a
//      Stone defender raises — seeded works standing by
//      their defenders' placements, hacked the same way:
//      plain loses whole points, baked loses exactly half.
//   §3 PRESENCE IS NOT BAKING: a fire Awokin stands on the
//      plain gate's ground for a measured strike — the
//      gate loses exactly one whole point more, and the
//      ground's imbued count stays 0. Mere presence imbues
//      nothing and bakes nothing.
//   §4 NOTHING IS SPENT, AND IT PERSISTS: after every
//      hack, the baked grounds still carry their 20 imbued
//      fire (baking reads the count, it does not burn it),
//      and a fresh snapshot serves the nodes' HP exactly
//      as the settles left them — the one state both faces
//      render from.
//
// MEASUREMENT, NAMED PLAINLY: the settle caps one read at
// a minute of world and walks it in half-second steps; the
// drive advances the battle watermark by a named span so
// each measured read walks its darks in, and judges the
// DELTAS of the nodes' HP in the defence-works ledger —
// never an assumed strike count. The two darks of a pair
// are staged mirror-symmetric (same kind, same power, the
// same road mirrored), so they land the same number of
// hacks in the same window; the plain loss must be a whole
// number of points and the baked loss exactly half of it.
// The slow clock is stood down (MASTER_CLOCK_TICK_MS) so
// the only settles are the drive's own reads.
// Run after `npm run build`:
//   node scripts/drive-voxel-baking.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const SCRATCH = join(process.env.HOME, "workspace/drive-baking-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "baking-"));
process.env.PORT = "41383";
process.env.WORKSHOP_PASSWORD = "baking-drive-password";
process.env.MASTER_CLOCK_TICK_MS = "3600000"; // the slow gear stood down: settles happen at this drive's reads only
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;

process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:41383";
const PW = "baking-drive-password";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

await import("../server/dist/index.js");
await sleep(2500);

async function call(action, args, token) {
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
const claim = await callOk("claimTender", { password: PW, tenderName: "Baking Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`;
const token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, weapon_key, hp, protection_bank_ms, shadow_matter, lighthouse_lit, wave_intensity, updated_at) VALUES (?, 3800, 3, 'warden', 'sword', 100, 1800000, 10, 0, 1, ?) ON CONFLICT(owner_key) DO UPDATE SET class_key = 'warden', total_exp = 3800, hp = 100, lighthouse_lit = 0").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky", "fire"]) {
  db.prepare("INSERT INTO aspect_attunement (owner_key, element, points, lifetime_gains) VALUES (?, ?, 200, 200) ON CONFLICT(owner_key, element) DO UPDATE SET points = 200").run(ownerKey, el);
}
const setEnergy = (n) => db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, ?, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = excluded.energy, updated_at = excluded.updated_at").run(ownerKey, n, Date.now());
const stampPresence = () => db.prepare("UPDATE tender_resources SET last_seen_at = ? WHERE owner_key = ?").run(Date.now(), ownerKey);
setEnergy(100000);

/* The ground: a stone disc of radius 6, laid by fixture as
 * the bulwark drive lays its own. The measured grounds:
 * (3,0) plain under the plain rock wall · (-3,0) baked
 * under the baked rock wall · (0,3) plain under the plain
 * gate · (0,-3) baked under the baked gate. */
const tileIds = new Map();
{
  const ins = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, spark, building, created_at) VALUES (?, ?, ?, 'stone', 0, 0, NULL, ?)");
  for (let q = -6; q <= 6; q++) for (let r = -6; r <= 6; r++) {
    if ((Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2 > 6) continue;
    tileIds.set(`${q},${r}`, Number(ins.run(ownerKey, q, r, now).lastInsertRowid));
  }
}
const tileRow = (id) => db.prepare("SELECT * FROM territory_tiles WHERE id = ?").get(id);
const T = (q, r) => tileIds.get(`${q},${r}`);
const PLAIN_WALL_GROUND = T(3, 0), BAKED_WALL_GROUND = T(-3, 0);
const PLAIN_GATE_GROUND = T(0, 3), BAKED_GATE_GROUND = T(0, -3);

let land = null;
async function readLand() { stampPresence(); land = await callOk("getTerritory", {}, token); return land; }
/** Walk the battle watermark back by the span and read:
 *  the settle walks that much world, no more (its own cap
 *  is a minute). */
async function advance(spanMs) {
  db.prepare("UPDATE tender_progress SET battle_watermark = ? WHERE owner_key = ?").run(Date.now() - spanMs, ownerKey);
  return readLand();
}

/* ══ §0 THE FACTOR, AND FIRE INTO THE BAKED GROUNDS ═════ */
console.log("§0 the factor read directly; twenty fire attunes on each baked ground, through the door");
{
  const acts = await import("../server/dist/actions.js");
  ok("BAKING_IMBUED_FIRE_PER_POINT stands at 0.05 — the one figure for fire's imbuement (levitate, warmth, baking)",
    acts.BAKING_IMBUED_FIRE_PER_POINT === 0.05, `got ${acts.BAKING_IMBUED_FIRE_PER_POINT}`);
  ok("the factor: no imbuement → 1 (the plain hack); 20 points → 0.5 (half the harm)",
    acts.bakedHarmFactor(0) === 1 && Math.abs(acts.bakedHarmFactor(20) - 0.5) < 1e-12,
    `f(0)=${acts.bakedHarmFactor(0)} f(20)=${acts.bakedHarmFactor(20)}`);
}
for (const t of [BAKED_WALL_GROUND, BAKED_GATE_GROUND]) {
  db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(t, ownerKey);
  let last = null;
  for (let i = 0; i < 20; i++) last = await callOk("attuneTile", { element: "fire", tileId: t }, token);
  const row = tileRow(t);
  ok("a baked ground carries exactly 20 imbued fire", Math.abs((row.imbued_fire ?? 0) - 20) < 0.001, `imbued_fire=${row.imbued_fire}`);
  ok("the door's last answer names the imbuement", Math.abs((last?.imbuedFire ?? 0) - 20) < 0.011, JSON.stringify(last).slice(0, 140));
}
ok("the plain grounds stand unimbued", [PLAIN_WALL_GROUND, PLAIN_GATE_GROUND].every(t => (tileRow(t).imbued_fire ?? 0) === 0));
db.prepare("UPDATE tender_progress SET tender_tile_id = ? WHERE owner_key = ?").run(T(0, 0), ownerKey);

/* §0 runs BEFORE any of the war's furniture is seeded:
 * an attune call settles the world like any act, and a
 * dark seeded early would walk and chew through the
 * imbuement loop — run 2 of this drive watched a chewed
 * tile turn cursed mid-loop, at 6 imbued of 20. So the
 * company, the works and the darks are all seeded after
 * the fire is in the ground. */
function seedAwoken(name, partEls) {
  const insA = db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', 2, 6, ?, ?, 'image/png', ?)");
  const cats = ["body", "arms", "head"];
  const parts = partEls.map((el, i) => {
    const id = Number(insA.run(`${name} ${cats[i]}`, cats[i], el, `baking/${name}-${cats[i]}.png`, Date.now()).lastInsertRowid);
    return { source_id: `db:${id}`, name: `${name} ${cats[i]}`, category: cats[i], rarity: "common", power: 2, toughness: 6, element: el };
  });
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', 'Baking Tender', ?, ?)")
    .run(name, name, `baking/${name}.png`, JSON.stringify(parts), ownerKey, Date.now()).lastInsertRowid);
}
const field = (awId, tileId, q, r) => Number(db.prepare(`INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at, stance, follow, hp, pos_q, pos_r, shield, shield_max, stance_ordered)
  VALUES (?, ?, ?, ?, ?, 'defense', 0, 9999, ?, ?, NULL, NULL, 1)`).run(ownerKey, awId, tileId, now, now, q, r).lastInsertRowid);

const stonePlain = seedAwoken("Warden of the Plain Wall", ["stone", "stone", "stone"]);
const stoneBaked = seedAwoken("Warden of the Baked Wall", ["stone", "stone", "stone"]);
const fireBystander = seedAwoken("The Fire Bystander", ["fire", "fire", "fire"]);
/* The wall wardens stand at the far corners: the sustain
 * pass asks only that a rock wall's defender exists, lives
 * and holds the Defence stance — her ground is not the
 * wall's ground (the nodes carry the wall's place). Far
 * corners keep every figure out of the darks' country:
 * a dark's walk goal is never a fighter in this build
 * (nearF is computed in the settle and never used — its
 * goal is the nearest clean tile), so a figure near a
 * dark only feeds it answering strikes. */
const pPlainWall = field(stonePlain, T(6, -6), 6, -6);
const pBakedWall = field(stoneBaked, T(-6, 6), -6, 6);
/* Every fighter's strike clock is held ten minutes out
 * (the bulwark drive's staging): in the measured window
 * the figures are goals and goalkeepers only — the darks
 * must live to hack, and no answering strike may fell one
 * mid-measure (run 3's unfrozen keepers farmed the gate
 * darks out of the world entirely). */
db.prepare("UPDATE field_placements SET battle_next_at = ? WHERE owner_key = ?").run(now + 600000, ownerKey);

/* The works, seeded in the ledger the settle reads: the
 * gates stand by HP alone (placement_id 0, the Black
 * Gate's own law); the walls stand by their defenders'
 * placements. One node each, HP 100 so no node falls
 * inside the measured window — the measure is the bite,
 * not the fall. */
const insWork = db.prepare("INSERT INTO defence_works (owner_key, placement_id, kind, anchor_q, anchor_r, nodes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
const mkWork = (placementId, kind, aq, ar, nq, nr) => Number(insWork.run(ownerKey, placementId, kind, aq, ar, JSON.stringify([{ q: nq, r: nr, hp: 100, maxHp: 100 }]), now).lastInsertRowid);
const gatePlain = mkWork(0, "blackgate", 0, 3, 0, 3);
const gateBaked = mkWork(0, "blackgate", 0, -3, 0, -3);
const wallPlain = mkWork(pPlainWall, "rockwall", 6, -6, 3, 0);
const wallBaked = mkWork(pBakedWall, "rockwall", -6, 6, -3, 0);
const workNodeHp = (id) => {
  const row = db.prepare("SELECT nodes FROM defence_works WHERE id = ?").get(id);
  return row ? JSON.parse(row.nodes)[0].hp : null;
};

/* The darks: one per work, staged mirror-symmetric outside
 * its wall on the road to the centre, strike clock aged so
 * the measured settle's first steps can strike. HP high —
 * the defenders' answers must not fell them mid-measure. */
/* HP is set beyond any harm the land can deal inside the
 * window: run 11's ledger showed the q-axis wall darks
 * farmed by the land's own standing defences (the plain
 * wall's dark died at its 32nd strike; the baked wall's
 * lost 174) while the gate darks lost 5 apiece — the
 * measure is the nodes' loss, never the darks' survival,
 * so their bodies are staged out of the question. */
const insDark = db.prepare(`INSERT INTO homeland_wanderers (owner_key, tile_id, kind, spawned_at, hp, pos_q, pos_r, power, lvl, last_strike_at)
  VALUES (?, ?, 'fray', ?, 100000, ?, ?, 1, 1, 0)`);
const seedDark = (tileId, q, r) => Number(insDark.run(ownerKey, tileId, now, q, r).lastInsertRowid);
/* The bulwark drive's §C staging: a dark standing on its
 * own goal tile does not walk — the nearest clean tile to
 * its position is the tile it stands on, already inside
 * its hold — so it can only strike. Each dark stands 0.6
 * from its node, inside the 0.75 hack reach, on the tile
 * its position rounds to. */
const darkIds = [
  seedDark(T(4, 0), 3.6, 0),    // stands on (4,0), 0.6 from the plain wall's node at (3,0)
  seedDark(T(-4, 0), -3.6, 0),  // stands on (-4,0), 0.6 from the baked wall's node at (-3,0)
  seedDark(T(0, 4), 0, 3.6),    // stands on (0,4), 0.6 from the plain gate's node at (0,3)
  seedDark(T(0, -4), 0, -3.6),  // stands on (0,-4), 0.6 from the baked gate's node at (0,-3)
];

/* The battlefield is quieted by fixture before the
 * measured window: every other wanderer §0's settles
 * birthed is lifted, and every cursed tile is cleansed.
 * The cradle births only on the furthest cursed ring —
 * with no cursed ground there are no births and no
 * walk-ins, so no measured dark's tile is ever crowded
 * and the crowd tax never stretches a cadence. What is
 * staged is the battlefield, never the harm road: the
 * hacks, the factors and the write-backs are the real
 * settle's own. */
db.prepare(`DELETE FROM homeland_wanderers WHERE owner_key = ? AND id NOT IN (${darkIds.join(",")})`).run(ownerKey);
db.prepare("UPDATE territory_tiles SET cursed = 0 WHERE owner_key = ?").run(ownerKey);

/* No prime read: §0's attune settles already wound the
 * battle watermark, and the nodes' whole state is read
 * from the ledger directly — an extra read would settle
 * real seconds with the darks already walking, and its
 * hacks would land inside the baseline. */
ok("all four nodes stand whole in the ledger before the window", [gatePlain, gateBaked, wallPlain, wallBaked].every(id => workNodeHp(id) === 100),
  JSON.stringify([gatePlain, gateBaked, wallPlain, wallBaked].map(workNodeHp)));

/* ══ §1 + §2 THE PAIRS, HACKED THROUGH REAL SETTLES ═════
 * One measured window inside a single settle call, on the
 * quieted battlefield above: four darks of one kind, one
 * per work, mirrored geometry, no other being on the
 * land — identical harm by construction, so the counts
 * must agree and each baked loss must be exactly half
 * its plain pair's. (Runs 5–7, before the quieting, are
 * the control history: the gate pair came out exactly
 * half every time — 46/23, 46/23, 50/25 — while the wall
 * pair's counts wandered with the living war's traffic,
 * 45/46, 40/46, 35/50, the crowd tax stretching a
 * crowded dark's cadence. Run 8's attempt to count
 * strikes across separate calls failed the other way:
 * each call settled the real seconds between calls too,
 * and the war flooded the measure.) */
console.log("§1 the gate pair · §2 the rock wall pair — one measured window, mirrored darks, quieted land");
{
  const before = { gp: workNodeHp(gatePlain), gb: workNodeHp(gateBaked), wp: workNodeHp(wallPlain), wb: workNodeHp(wallBaked) };
  await advance(30000);
  const after = { gp: workNodeHp(gatePlain), gb: workNodeHp(gateBaked), wp: workNodeHp(wallPlain), wb: workNodeHp(wallBaked) };
  const loss = { gp: before.gp - after.gp, gb: before.gb - after.gb, wp: before.wp - after.wp, wb: before.wb - after.wb };
  console.log(`   losses — gate plain ${loss.gp} · gate baked ${loss.gb} · wall plain ${loss.wp} · wall baked ${loss.wb}`);
  for (const id of darkIds) {
    const d = db.prepare("SELECT round(hp) AS hp, round(pos_q, 2) AS q, round(pos_r, 2) AS r, pinned_beats AS pin, held_until AS held, chew_progress AS chew FROM homeland_wanderers WHERE id = ?").get(id);
    console.log(d ? `   dark ${id}: hp ${d.hp} at (${d.q}, ${d.r}) pinned ${d.pin} held ${d.held} chew ${d.chew}` : `   dark ${id}: GONE from the land`);
  }
  ok("the plain gate was hacked (whole points lost)", loss.gp >= 20 && Number.isInteger(loss.gp), `loss=${loss.gp}`);
  ok("the baked gate lost EXACTLY half the plain gate's loss, strike for strike (factor 1/(1 + 0.05 × 20) = 0.5)",
    loss.gb * 2 === loss.gp, `plain=${loss.gp} baked=${loss.gb}`);
  ok("the plain rock wall was hacked (whole points lost)", loss.wp >= 20 && Number.isInteger(loss.wp), `loss=${loss.wp}`);
  ok("the baked rock wall lost EXACTLY half the plain wall's loss, strike for strike",
    loss.wb * 2 === loss.wp, `plain=${loss.wp} baked=${loss.wb}`);
  ok("identical harm by construction: the two plain works lost the same whole count",
    loss.gp === loss.wp, `gate=${loss.gp} wall=${loss.wp}`);
}

/* ══ §3 PRESENCE IS NOT BAKING ══════════════════════════ */
console.log("§3 presence — a fire Awokin stands on the plain gate's ground; one more measured strike");
{
  field(fireBystander, PLAIN_GATE_GROUND, 0, 3);
  const before = workNodeHp(gatePlain);
  // Age the plain-gate dark's strike clock and walk a
  // short window: exactly the cadence's next strike lands.
  db.prepare("UPDATE homeland_wanderers SET last_strike_at = ? WHERE owner_key = ?").run(Date.now() - 60000, ownerKey);
  await advance(8000);
  const after = workNodeHp(gatePlain);
  console.log(`   plain gate node: ${before} -> ${after}`);
  ok("with a fire Awokin standing on its ground, the plain gate's node still loses whole points only (no fraction shaved)",
    Number.isInteger(before - after) && before - after >= 1, `loss=${before - after}`);
  ok("the bystander's presence imbued nothing: the ground still carries 0 imbued fire",
    (tileRow(PLAIN_GATE_GROUND).imbued_fire ?? 0) === 0, `imbued_fire=${tileRow(PLAIN_GATE_GROUND).imbued_fire}`);
}

/* ══ §4 NOTHING SPENT; THE SNAPSHOT SERVES IT ═══════════ */
console.log("§4 persistence — imbuement unspent, the fresh snapshot serves the nodes as settled");
{
  ok("the baked grounds still carry their 20 imbued fire — baking read the count and burned none of it",
    [BAKED_WALL_GROUND, BAKED_GATE_GROUND].every(t => Math.abs((tileRow(t).imbued_fire ?? 0) - 20) < 0.001),
    JSON.stringify([BAKED_WALL_GROUND, BAKED_GATE_GROUND].map(t => tileRow(t).imbued_fire)));
  /* The war reconciles live between reads, so a snapshot
   * taken among living darks is chased by the next settle
   * before the ledger can be compared. The darks are
   * lifted by fixture; the read that follows settles a
   * quiet world, and served and ledger must agree to the
   * digit. */
  db.prepare("DELETE FROM homeland_wanderers WHERE owner_key = ?").run(ownerKey);
  await readLand();
  const served = new Map((land?.defenceWorks ?? []).map(w => [w.id, w]));
  for (const [id, label] of [[gatePlain, "plain gate"], [gateBaked, "baked gate"], [wallPlain, "plain wall"], [wallBaked, "baked wall"]]) {
    const w = served.get(id);
    ok(`the snapshot serves the ${label}'s node as the settles left it`,
      !!w && Math.abs(w.nodes[0].hp - workNodeHp(id)) < 1e-9, `served=${w?.nodes?.[0]?.hp} ledger=${workNodeHp(id)}`);
  }
  const servedTiles = new Map((land?.tiles ?? []).map(t => [t.id, t]));
  ok("the snapshot serves the baked grounds' imbuement (the shared state both faces render from)",
    [BAKED_WALL_GROUND, BAKED_GATE_GROUND].every(t => Math.abs((servedTiles.get(t)?.imbuedFire ?? 0) - 20) < 0.011),
    JSON.stringify([BAKED_WALL_GROUND, BAKED_GATE_GROUND].map(t => servedTiles.get(t)?.imbuedFire)));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
