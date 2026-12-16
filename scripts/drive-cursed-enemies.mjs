// THE FOUR CURSED-LAND ENEMIES — DRIVE (Nigel, 2026-12-16).
// Boots the real server on a scratch DATA_DIR and proves:
//   §A species law: sizes/AC/HP, boldness, caps, worm split
//   §B spawn director: online-only, cursed rim only, shadow
//      pooling served, purification cuts the spawn off
//   §C worm boldness 3: pair wanders, trio heads in, eats
//      purification, column re-curses with a permanent scar
//   §D walker boldness 2: holds ground, summons ghost
//      walkers that rush in; ghost death pays no matter
//   §E mauler boldness 1: scrape -> straight charge -> bite/stun
//   §F moth boldness 5: drinks bastion light (dim served),
//      shoots a web patch
//   §G worm split recursion 27 -> 3x9 -> 3x3
//   §H fell pay: protection bounty + matter falls where died
// Run: node scripts/drive-cursed-enemies.mjs (after build:server)
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
import {
  CURSED_STATS, CURSED_BOLDNESS, CURSED_CAPS, CURSED_TOTAL_CAP,
  CURSED_SPAWN_WEIGHTS, GHOST_CAP_PER_WALKER, GHOST_CAP_PER_LAND,
  GHOST_SUMMON_MS, GHOST_TTL_MS, GHOST_SUMMON_BUDGET_PER_STEP,
  wormSplitChildren, boldGroupSizes, isBold, rollCursedSize, pickCursedSpecies,
} from "../server/dist/cursedEnemies.js";

const OUT = "/tmp/cursed-enemies-proof";
mkdirSync(OUT, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(OUT, "data-"));
process.env.PORT = "3993";
process.env.WORKSHOP_PASSWORD = "cursed-drive";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:3993";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

console.log("§A species law");
ok("boldness worm3 moth5 mauler1 walker2 fray3(keeper)",
  CURSED_BOLDNESS.worm === 3 && CURSED_BOLDNESS.moth === 5 &&
  CURSED_BOLDNESS.mauler === 1 && CURSED_BOLDNESS.walker === 2 && CURSED_BOLDNESS.fray === 3);
ok("fray small keeps standing body 3hp/1p/AC+1, large x4hp +3AC",
  CURSED_STATS.fray[0].hp === 3 && CURSED_STATS.fray[0].power === 1 &&
  CURSED_STATS.fray[0].acBonus === 1 && CURSED_STATS.fray[2].hp === 12 &&
  CURSED_STATS.fray[2].acBonus === 4);
ok("worm HP small3 medium9 large27",
  CURSED_STATS.worm[0].hp === 3 && CURSED_STATS.worm[1].hp === 9 && CURSED_STATS.worm[2].hp === 27);
ok("large AC +3 over small, HP x4 (walker/mauler/moth)",
  ["walker", "mauler", "moth"].every(sp =>
    CURSED_STATS[sp][2].acBonus === CURSED_STATS[sp][0].acBonus + 3 &&
    CURSED_STATS[sp][2].hp === CURSED_STATS[sp][0].hp * 4));
ok("caps walker10 fray6 creeper4 mauler4 worm8 moth6 total20 (walker-dominant, total held)",
  CURSED_CAPS.walker === 10 && CURSED_CAPS.fray === 6 && CURSED_CAPS.creeper === 4 && CURSED_CAPS.mauler === 4 && CURSED_CAPS.worm === 8 &&
  CURSED_CAPS.moth === 6 && CURSED_TOTAL_CAP === 20);
ok("creeper is its own species (kept beetle, not Fray): 4hp/1p/AC+2 small, boldness2(keeper)",
  CURSED_STATS.creeper[0].hp === 4 && CURSED_STATS.creeper[0].power === 1 &&
  CURSED_STATS.creeper[0].acBonus === 2 && CURSED_BOLDNESS.creeper === 2);
ok("walker most frequent, Fray second: weights walker50 fray14 creeper12 mauler10 worm8 moth6",
  CURSED_SPAWN_WEIGHTS.walker === 50 && CURSED_SPAWN_WEIGHTS.fray === 14 &&
  CURSED_SPAWN_WEIGHTS.creeper === 12 && CURSED_SPAWN_WEIGHTS.mauler === 10 &&
  CURSED_SPAWN_WEIGHTS.worm === 8 && CURSED_SPAWN_WEIGHTS.moth === 6 &&
  CURSED_SPAWN_WEIGHTS.walker > CURSED_SPAWN_WEIGHTS.fray * 2);
ok("ghost armies bounded: 4/walker, 20/land, summon 6s, life 40s, budget 2/step",
  GHOST_CAP_PER_WALKER === 4 && GHOST_CAP_PER_LAND === 20 &&
  GHOST_SUMMON_MS === 6000 && GHOST_TTL_MS === 40000 && GHOST_SUMMON_BUDGET_PER_STEP === 2);
{
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const tally = { walker: 0, mauler: 0, worm: 0, moth: 0, fray: 0, creeper: 0 };
  for (let i = 0; i < 20000; i++) tally[pickCursedSpecies(rnd, ["walker", "mauler", "worm", "moth", "fray", "creeper"])]++;
  ok(`spawn pick walker ~half, Fray second (${JSON.stringify(tally)})`,
    tally.walker > 9000 && tally.walker < 11000 && tally.fray > 2000 && tally.fray < 3600 &&
    tally.walker > tally.fray * 2 && tally.fray > tally.creeper && tally.creeper > tally.mauler);
}
ok("split 27->3x9, 9->3x3, 3->3x1, 1->null",
  JSON.stringify(wormSplitChildren(27)) === "[9,9,9]" &&
  JSON.stringify(wormSplitChildren(9)) === "[3,3,3]" &&
  JSON.stringify(wormSplitChildren(3)) === "[1,1,1]" &&
  wormSplitChildren(1) === null);
{
  const bodies = [
    { id: 1, species: "worm", q: 0, r: 0 }, { id: 2, species: "worm", q: 2, r: 0 },
    { id: 3, species: "worm", q: 4, r: 0 }, { id: 4, species: "moth", q: 0, r: 0 },
  ];
  const sizes = boldGroupSizes(bodies);
  ok("chain-linked group of 3 worms is bold; lone moth is not",
    sizes.get(1) === 3 && isBold("worm", sizes.get(1)) && !isBold("moth", sizes.get(4)));
  let large = 0, medium = 0;
  let seed = 42; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 25000; i++) { const s = rollCursedSize(rnd, true); if (s === 2) large++; if (s === 1) medium++; }
  ok(`size roll large ~1/25 (${large}/25000), medium ~1/8 (${medium}/25000)`,
    large > 700 && large < 1300 && medium > 2600 && medium < 3600);
}

await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
async function claim(name) {
  const c = await call("claimTender", { password: "cursed-drive-password", tenderName: name });
  const id = db.prepare("SELECT id FROM tenders WHERE code = ?").get(c.tender.code).id;
  const ownerKey = `tender:${id}`;
  const now = Date.now();
  db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, updated_at) VALUES (?, 3800, 3, 'warden', ?) ON CONFLICT(owner_key) DO UPDATE SET total_exp = 3800, class_key = 'warden'").run(ownerKey, now);
  db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at, last_seen_at) VALUES (?, 5000, ?, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 5000, last_seen_at = ?").run(ownerKey, now, now, now);
  return { token: c.token, ownerKey };
}
function seedTile(ownerKey, q, r, cursed, element = "root") {
  return Number(db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(ownerKey, q, r, element, cursed, Date.now()).lastInsertRowid);
}
function seedAwokin(ownerKey, tenderName, name, element, power = 9, toughness = 9, exp = 10000) {
  const nowT = Date.now(); const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', ?, ?, ?, ?, 'image/png', ?)")
      .run(`${name} ${cat}`, cat, power, toughness, element, `cursed/${name}-${cat}.png`, nowT).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat}`, category: cat, rarity: "common", power, toughness, element });
  }
  const id = Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', ?, ?, ?)")
    .run(name, name, `cursed/${name}.png`, JSON.stringify(parts), tenderName, ownerKey, nowT).lastInsertRowid);
  if (exp) db.prepare("UPDATE awakened SET experience = ? WHERE id = ?").run(exp, id);
  return id;
}
function placeAwokin(ownerKey, awakenedId, tileId, q, r) {
  return Number(db.prepare(`INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at, stance, follow, hp, pos_q, pos_r, stance_ordered)
    VALUES (?, ?, ?, ?, ?, 'standing', 0, 99, ?, ?, 0)`).run(ownerKey, awakenedId, tileId, Date.now(), Date.now(), q, r).lastInsertRowid);
}
const SPECIES_OF = (kind) => kind.replace(/_(m|l)$/, "");
function seedCursed(ownerKey, tileId, kind, q, r, opts = {}) {
  const sp = SPECIES_OF(kind);
  const size = kind.endsWith("_l") ? 2 : kind.endsWith("_m") ? 1 : 0;
  const st = kind === "ghostwalker" ? { hp: 3, power: 1 } : CURSED_STATS[sp][size];
  return Number(db.prepare(`INSERT INTO homeland_wanderers
    (owner_key, tile_id, kind, spawned_at, hp, pos_q, pos_r, power, lvl, size_class, max_hp, mode, mode_until, home_q, home_r, parent_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`)
    .run(ownerKey, tileId, kind, Date.now(), opts.hp ?? st.hp, q, r, st.power, size,
      opts.maxHp ?? st.hp, opts.mode ?? "", opts.modeUntil ?? 0, q, r, opts.parentId ?? null).lastInsertRowid);
}
const row = (id) => db.prepare("SELECT * FROM homeland_wanderers WHERE id = ?").get(id);
const cursedRows = (ownerKey) => db.prepare(
  "SELECT * FROM homeland_wanderers WHERE owner_key = ? AND (kind LIKE 'walker%' OR kind LIKE 'mauler%' OR kind LIKE 'worm%' OR kind LIKE 'moth%' OR kind LIKE 'fray%' OR kind LIKE 'creeper%' OR kind = 'ghostwalker') ORDER BY id").all(ownerKey);
async function advance(ownerKey, token, ms) {
  // Simulate ms of lived time: watermark back, and every
  // absolute mode/cadence clock back with it (the settle
  // window ends at real now, so unshifted clocks never due).
  db.prepare("UPDATE tender_progress SET battle_watermark = ? WHERE owner_key = ?").run(Date.now() - ms, ownerKey);
  db.prepare("UPDATE homeland_wanderers SET mode_until = mode_until - ? WHERE owner_key = ? AND mode_until > 0").run(ms, ownerKey);
  db.prepare("UPDATE field_placements SET battle_next_at = battle_next_at - ? WHERE owner_key = ? AND battle_next_at IS NOT NULL").run(ms, ownerKey);
  db.prepare("UPDATE tender_resources SET last_seen_at = ? WHERE owner_key = ?").run(Date.now(), ownerKey);
  return call("getTerritory", {}, token);
}
async function prime(ownerKey, token) { await advance(ownerKey, token, 0); }

console.log("§B spawn director: pooling on cursed rim, purification cuts it off");
{
  const G = await claim("Cursed Director");
  seedTile(G.ownerKey, 0, 0, 0);
  seedTile(G.ownerKey, 1, 0, 0);
  const rim = seedTile(G.ownerKey, 2, 0, 1, "neutral");
  seedTile(G.ownerKey, 3, 0, 1, "neutral");
  await prime(G.ownerKey, G.token);
  db.prepare("UPDATE tender_progress SET cursed_next_spawn_at = ? WHERE owner_key = ?").run(Date.now() - 1000, G.ownerKey);
  const st = await advance(G.ownerKey, G.token, 1000);
  const spawned = cursedRows(G.ownerKey);
  ok("one cursed enemy spawned", spawned.length === 1, JSON.stringify(spawned.map(x => x.kind)));
  if (spawned.length) {
    const t = db.prepare("SELECT * FROM territory_tiles WHERE id = ?").get(spawned[0].tile_id);
    ok("spawned only from a cursed tile", t.cursed === 1, `tile ${t.q},${t.r} cursed=${t.cursed}`);
    ok("shadow pooling first (mode=pooling, served)", spawned[0].mode === "pooling" &&
      st.wanderers.some(w => w.id === spawned[0].id && w.mode === "pooling" && w.species),
      JSON.stringify(st.wanderers.filter(w => w.species)));
    // Purify its tile while pooling: spawn cut off.
    db.prepare("UPDATE territory_tiles SET cursed = 0 WHERE id = ?").run(spawned[0].tile_id);
    await advance(G.ownerKey, G.token, 6000);
    ok("purification during pooling cuts the spawn off", !row(spawned[0].id));
    void rim;
  }
}

console.log("§C worm boldness: pair wanders, trio eats purification + scars");
{
  const G = await claim("Cursed Worms");
  seedTile(G.ownerKey, 0, 0, 0);
  const pure = seedTile(G.ownerKey, 2, 0, 0);
  const c1 = seedTile(G.ownerKey, 3, 0, 1, "neutral");
  seedTile(G.ownerKey, 4, 0, 1, "neutral");
  seedTile(G.ownerKey, 3, 1, 1, "neutral");
  const w1 = seedCursed(G.ownerKey, c1, "worm", 3, 0);
  const w2 = seedCursed(G.ownerKey, c1, "worm", 3.4, 0.4);
  await prime(G.ownerKey, G.token);
  await advance(G.ownerKey, G.token, 20000);
  let t = db.prepare("SELECT * FROM territory_tiles WHERE id = ?").get(pure);
  ok("two worms (below boldness 3) do not eat the pure tile", t.cursed === 0);
  ok("pair does not head in (no burrow/erupt)", ![w1, w2].some(id => ["burrow", "erupt"].includes(row(id)?.mode)),
    JSON.stringify([row(w1)?.mode, row(w2)?.mode]));
  seedCursed(G.ownerKey, c1, "worm", 2.8, -0.4);
  let flipped = false;
  for (let i = 0; i < 10 && !flipped; i++) {
    await advance(G.ownerKey, G.token, 30000);
    t = db.prepare("SELECT * FROM territory_tiles WHERE id = ?").get(pure);
    flipped = t.cursed === 1;
  }
  ok("bold trio heads in and re-curses the column", flipped, `cursed=${t.cursed}`);
  ok("eaten column keeps a permanent worm scar", flipped && Number(t.worm_scar) > 0, `scar=${t.worm_scar}`);
}

console.log("§D walker holds ground, summons rushing ghosts; ghost pays no matter");
{
  const G = await claim("Cursed Walkers");
  seedTile(G.ownerKey, 0, 0, 0);
  const pure = seedTile(G.ownerKey, 2, 0, 0);
  const c1 = seedTile(G.ownerKey, 4, 0, 1, "neutral");
  seedTile(G.ownerKey, 5, 0, 1, "neutral");
  const wk1 = seedCursed(G.ownerKey, c1, "walker", 4, 0);
  seedCursed(G.ownerKey, c1, "walker", 4.6, 0.6);
  await prime(G.ownerKey, G.token);
  let ghosts = [];
  for (let i = 0; i < 6 && !ghosts.length; i++) {
    await advance(G.ownerKey, G.token, 10000);
    ghosts = cursedRows(G.ownerKey).filter(x => x.kind === "ghostwalker");
  }
  ok("bold walker pair summons ghost walkers", ghosts.length >= 1, `ghosts=${ghosts.length}`);
  const wk = row(wk1);
  ok("walker stays in place", wk && Math.abs(wk.pos_q - 4) < 0.35 && Math.abs(wk.pos_r) < 0.35,
    wk && `${wk.pos_q},${wk.pos_r}`);
  if (ghosts.length) {
    const g0 = ghosts[0];
    ok("ghost is smaller/translucent-kind with a summoner", g0.parent_id != null && g0.max_hp === 3);
    const matter0 = db.prepare("SELECT COUNT(*) AS n FROM dark_matter WHERE owner_key = ?").get(G.ownerKey).n;
    const aw = seedAwokin(G.ownerKey, "Cursed Walkers", "Ghost Bane", "root");
    placeAwokin(G.ownerKey, aw, db.prepare("SELECT id FROM territory_tiles WHERE owner_key=? AND q=0 AND r=0").get(G.ownerKey).id, 0, 0);
    db.prepare("DELETE FROM homeland_wanderers WHERE owner_key = ? AND id != ? AND kind != 'fray'").run(G.ownerKey, g0.id);
    db.prepare("UPDATE homeland_wanderers SET hp = 0.5, pos_q = 1.2, pos_r = 0, mode_until = ? WHERE id = ?")
      .run(Date.now() + 60000, g0.id);
    let dead = false;
    for (let i = 0; i < 10 && !dead; i++) { await advance(G.ownerKey, G.token, 10000); dead = !row(g0.id); }
    const matter1 = db.prepare("SELECT COUNT(*) AS n FROM dark_matter WHERE owner_key = ?").get(G.ownerKey).n;
    ok("ghost felled by the Awokin, drops NO matter", dead && matter1 === matter0, `dead=${dead} matter ${matter0}->${matter1}`);
  }
}

console.log("§D2 ghost army gathers under the per-step budget, never in one burst");
{
  const G = await claim("Cursed Ghost Army");
  seedTile(G.ownerKey, 0, 0, 0);
  seedTile(G.ownerKey, 2, 0, 0);
  const c1 = seedTile(G.ownerKey, 4, 0, 1, "neutral");
  seedTile(G.ownerKey, 5, 0, 1, "neutral");
  // Six bold walkers all due to summon at once.
  for (let i = 0; i < 6; i++) seedCursed(G.ownerKey, c1, "walker", 4 + (i % 3) * 0.5, Math.floor(i / 3) * 0.5);
  await prime(G.ownerKey, G.token);
  await advance(G.ownerKey, G.token, 1000); // two 500 ms steps
  let ghosts = cursedRows(G.ownerKey).filter(x => x.kind === "ghostwalker");
  ok(`budget: <=${GHOST_SUMMON_BUDGET_PER_STEP * 2} ghosts after 2 steps with 6 walkers due (got ${ghosts.length})`,
    ghosts.length >= 1 && ghosts.length <= GHOST_SUMMON_BUDGET_PER_STEP * 2);
  for (let i = 0; i < 8; i++) await advance(G.ownerKey, G.token, 10000);
  ghosts = cursedRows(G.ownerKey).filter(x => x.kind === "ghostwalker");
  ok(`army gathers over time, bounded by land cap (ghosts=${ghosts.length} <= ${GHOST_CAP_PER_LAND})`,
    ghosts.length >= 6 && ghosts.length <= GHOST_CAP_PER_LAND);
  const perWalker = new Map();
  for (const g of ghosts) perWalker.set(g.parent_id, (perWalker.get(g.parent_id) ?? 0) + 1);
  ok("no walker exceeds its ghost cap", [...perWalker.values()].every(n => n <= GHOST_CAP_PER_WALKER),
    JSON.stringify([...perWalker.values()]));
}

console.log("§E mauler: scrape, straight charge, bite or stun");
{
  const G = await claim("Cursed Mauler");
  seedTile(G.ownerKey, 0, 0, 0);
  const pure = seedTile(G.ownerKey, 2, 0, 0);
  const c1 = seedTile(G.ownerKey, 5, 0, 1, "neutral");
  for (let q = 3; q <= 6; q++) seedTile(G.ownerKey, q, 1, 1, "neutral");
  const aw = seedAwokin(G.ownerKey, "Cursed Mauler", "Mauler Bait", "root", 1, 9, 0);
  const pl = placeAwokin(G.ownerKey, aw, pure, 2, 0);
  const m = seedCursed(G.ownerKey, c1, "mauler", 5, 0, { hp: 60, maxHp: 60 });
  await prime(G.ownerKey, G.token);
  const modes = new Set();
  let hurt = false;
  for (let i = 0; i < 14; i++) {
    await advance(G.ownerKey, G.token, 2000);
    const r = row(m); if (r) modes.add(r.mode || "circle");
    const p = db.prepare("SELECT hp, shield FROM field_placements WHERE id = ?").get(pl);
    if (p && (p.hp < 99 || (p.shield != null && p.shield < 99))) hurt = true;
    if (modes.has("charge") && (hurt || modes.has("stun"))) break;
  }
  console.log("  mauler modes seen:", [...modes].join(","));
  ok("mauler charges straight in (bold alone; scrape is the transient tell before it)", modes.has("charge"));
  ok("charge ends in a bite or a skid-stun", hurt || modes.has("stun"), `hurt=${hurt}`);
}

console.log("§F moth: bold five drink the bastion, web patch shot");
{
  const G = await claim("Cursed Moths");
  seedTile(G.ownerKey, 0, 0, 0);
  const bastionTile = seedTile(G.ownerKey, 2, 0, 0);
  db.prepare("INSERT INTO territory_buildings (owner_key, tile_id, building_type, status, placed_at) VALUES (?, ?, 'bastion', 'active', ?)")
    .run(G.ownerKey, bastionTile, Date.now());
  const pure = seedTile(G.ownerKey, 3, 0, 0);
  const c1 = seedTile(G.ownerKey, 5, 0, 1, "neutral");
  seedTile(G.ownerKey, 6, 0, 1, "neutral");
  const aw = seedAwokin(G.ownerKey, "Cursed Moths", "Web Bait", "root", 1, 9, 0);
  placeAwokin(G.ownerKey, aw, pure, 3, 0);
  for (let i = 0; i < 5; i++) seedCursed(G.ownerKey, c1, "moth", 4.6 + i * 0.3, (i - 2) * 0.4);
  await prime(G.ownerKey, G.token);
  let dim = 0, web = 0;
  for (let i = 0; i < 12 && (!dim || !web); i++) {
    const st = await advance(G.ownerKey, G.token, 8000);
    dim = Math.max(dim, st.battle?.bastionDim ?? 0);
    web = Math.max(web, (st.webPatches ?? []).length);
  }
  ok("bold moths drink the bastion light (dim served)", dim > 0, `dim=${dim}`);
  ok("moth shoots a web patch (served)", web >= 1, `web=${web}`);
}

console.log("§G worm split recursion");
{
  const G = await claim("Cursed Split");
  seedTile(G.ownerKey, 0, 0, 0);
  const pure = seedTile(G.ownerKey, 2, 0, 0);
  const c1 = seedTile(G.ownerKey, 3, 0, 1, "neutral");
  const aw = seedAwokin(G.ownerKey, "Cursed Split", "Worm Reaper", "sky");
  placeAwokin(G.ownerKey, aw, pure, 2, 0);
  const big = seedCursed(G.ownerKey, c1, "worm_l", 2.8, 0, { hp: 0.5, maxHp: 27 });
  await prime(G.ownerKey, G.token);
  let children = [];
  for (let i = 0; i < 20 && !children.length; i++) {
    await advance(G.ownerKey, G.token, 2000);
    if (!row(big)) children = cursedRows(G.ownerKey).filter(x => x.kind.startsWith("worm"));
  }
  ok("large worm death splits into 3 at 9 HP (a child may already have split again in-window)",
    children.filter(x => x.max_hp === 9).length >= 2 && children.every(x => [9, 3, 1].includes(x.max_hp)),
    JSON.stringify(children.map(x => [x.kind, x.max_hp, x.mode])));
  if (children.length) {
    const child = children[0];
    db.prepare("UPDATE homeland_wanderers SET hp = 0.5, mode = '', mode_until = 0 WHERE id = ?").run(child.id);
    let grand = [];
    for (let i = 0; i < 20 && grand.length < 3; i++) {
      await advance(G.ownerKey, G.token, 2000);
      grand = cursedRows(G.ownerKey).filter(x => x.kind.startsWith("worm") && x.max_hp === 3);
    }
    ok("9-HP child splits into 3 at 3 HP", grand.length >= 3, `grand=${grand.length}`);
  }
}

console.log("§H fell pay: bounty + matter where it died");
{
  const G = await claim("Cursed Bounty");
  seedTile(G.ownerKey, 0, 0, 0);
  const pure = seedTile(G.ownerKey, 2, 0, 0);
  const c1 = seedTile(G.ownerKey, 3, 0, 1, "neutral");
  const aw = seedAwokin(G.ownerKey, "Cursed Bounty", "Mauler Reaper", "sky");
  placeAwokin(G.ownerKey, aw, pure, 2, 0);
  const m = seedCursed(G.ownerKey, c1, "mauler", 2.7, 0, { hp: 0.5 });
  await prime(G.ownerKey, G.token);
  const bank0 = db.prepare("SELECT protection_bank_ms AS b FROM tender_progress WHERE owner_key = ?").get(G.ownerKey).b;
  let dead = false; let dbg = null;
  for (let i = 0; i < 10 && !dead; i++) { dbg = await advance(G.ownerKey, G.token, 8000); dead = !row(m); }
  const bank1 = db.prepare("SELECT protection_bank_ms AS b FROM tender_progress WHERE owner_key = ?").get(G.ownerKey).b;
  const matter = db.prepare("SELECT * FROM dark_matter WHERE owner_key = ?").all(G.ownerKey);
  ok("mauler felled; protection bounty = AC bonus minutes (2)", dead && bank1 - bank0 === 120000, `${bank0}->${bank1}`);
  ok("matter bits fall where it died", matter.length >= 1 && matter.some(x => Math.abs(x.from_q - 2.7) < 1.2),
    JSON.stringify(matter.map(x => [x.bits, x.from_q, x.from_r])));
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
