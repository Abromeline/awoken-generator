// DRIVE — 3D ENEMIES ONLY on the homeland (Nigel, 2026-12-16:
// "remove current 2D enemies from the 3D game, replace with
// 3D additions"). Proves:
//   §A census: no old-kind spawn road remains in actions.ts
//      (no kindPool, no 'fray' insert, roster is species);
//      VoxelLand3D carries no enemy sprite path at all
//      (no enemyImgFor / FRAY_WALK / enemyArt), non-species
//      wanderers are never drawn; the 2D face wears an
//      honest species marker, not an empty image.
//   §B species pick: walker-weighted, never large off the
//      old roads, medium only as intensity deepens.
//   §C conversion: standing fray/hollow/unraveler/tangle
//      rows become walker/moth/mauler/walker in place —
//      hp, point, defend + seed-rising marks preserved —
//      and every served wanderer carries a species.
//   §D purify defence births a cursed species defender.
//   §E first-seed rising births cursed species, counted by
//      its seed_rising mark, and clears when they fall.
//   §F depth pressure births cursed species.
// Run after build:server: node scripts/drive-3d-enemies-only.mjs
import { join } from "node:path";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";
import {
  pickHomelandCursedKind, parseCursedKind, isOldDarkKind, OLD_KIND_REPLACEMENT,
} from "../server/dist/cursedEnemies.js";

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};
const SPECIES = /^(walker|mauler|worm|moth|fray|creeper)(_m|_l)?$|^ghostwalker$/;

console.log("§A census — no 2D enemy road remains");
{
  const actions = readFileSync("server/src/actions.ts", "utf8");
  const voxel = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
  const face = readFileSync("client/src/EnemyFace.tsx", "utf8");
  ok("actions: no kindPool anywhere", !actions.includes("kindPool"));
  ok("actions: no wanderer insert hard-codes an old kind",
    !/INSERT INTO homeland_wanderers[^;]*'(hollow|unraveler|tangle)'/.test(actions));
  ok("actions: incursion roster is species (walker leads, Fray itself in column)",
    actions.includes('{ kind: "walker", share: 0.38') && actions.includes('{ kind: "fray", share: 0.18') && actions.includes('{ kind: "creeper", share: 0.14'));
  const roads = (actions.match(/pickHomelandCursedKind\(/g) ?? []).length;
  ok(`actions: purify/seed/root/depth roads pick species (${roads} call sites)`, roads >= 4);
  ok("actions: conversion runs at wanderer/battle/weapon heads",
    (actions.match(/convertOldDarkRows\(ownerKey\)/g) ?? []).length >= 3);
  ok("VoxelLand3D: no enemyImgFor / FRAY_WALK / enemyArt / useEnemyArt",
    !/enemyImgFor|FRAY_WALK|enemyArt|useEnemyArt/.test(voxel));
  ok("VoxelLand3D: non-species wanderer never drawn (belt)",
    voxel.includes("if (!wd.species) continue;"));
  ok("VoxelLand3D: species wear cursedEnemyRigs (ghost rig included)",
    voxel.includes("buildCursedRig(wd.species"));
  ok("EnemyFace (2D): species wear the dark marker, not an empty image",
    face.includes("THE CURSED SPECIES ON THE 2D FACE") && face.includes("ghostwalker"));
}

console.log("§B the homeland pick — walker-weighted, no large");
{
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const tally = {};
  let large = 0, mediumAt1 = 0;
  for (let i = 0; i < 20000; i++) {
    const k = pickHomelandCursedKind(1, rnd);
    tally[k] = (tally[k] ?? 0) + 1;
    if (k.endsWith("_l")) large++;
    if (k.endsWith("_m")) mediumAt1++;
  }
  ok(`walker ~half and most frequent, Fray second at intensity 1 (${JSON.stringify(tally)})`,
    tally.walker > 9000 && tally.walker < 11000 && tally.fray > 2000 && tally.fray < 3600 &&
    tally.walker > tally.fray * 2 && tally.fray > (tally.creeper ?? 0) && tally.creeper > (tally.mauler ?? 0));
  ok("no large, no medium at intensity 1", large === 0 && mediumAt1 === 0);
  let mediumAt4 = 0, largeAt4 = 0;
  for (let i = 0; i < 20000; i++) {
    const k = pickHomelandCursedKind(4, rnd);
    if (k.endsWith("_m")) mediumAt4++;
    if (k.endsWith("_l")) largeAt4++;
  }
  ok(`medium ~1/4 at intensity 4 (${mediumAt4}/20000), still never large`, mediumAt4 > 4000 && mediumAt4 < 6000 && largeAt4 === 0);
  ok("replacement hollow->moth unraveler->mauler tangle->walker; fray is itself, never converted",
    OLD_KIND_REPLACEMENT.hollow === "moth" &&
    OLD_KIND_REPLACEMENT.unraveler === "mauler" && OLD_KIND_REPLACEMENT.tangle === "walker" &&
    !isOldDarkKind("fray") && !isOldDarkKind("walker") &&
    parseCursedKind("fray")?.species === "fray" && parseCursedKind("fray_l")?.size === 2);
}

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-3d-enemies-"));
process.env.PORT = "39941";
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39941";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data).slice(0, 300)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
async function claim(name) {
  const c = await call("claimTender", { password: "drive-3d-enemies-pw", tenderName: name });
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
const rowsOf = (ownerKey) => db.prepare("SELECT * FROM homeland_wanderers WHERE owner_key = ? ORDER BY id").all(ownerKey);
const stamp = (ownerKey) => db.prepare("UPDATE tender_resources SET last_seen_at = ? WHERE owner_key = ?").run(Date.now(), ownerKey);
function seedAwokin(ownerKey, tenderName, name) {
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', 9, 9, 'root', ?, 'image/png', ?)")
      .run(`${name} ${cat}`, cat, `3d/${name}-${cat}.png`, Date.now()).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat}`, category: cat, rarity: "common", power: 9, toughness: 9, element: "root" });
  }
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', ?, ?, ?)")
    .run(name, name, `3d/${name}.png`, JSON.stringify(parts), tenderName, ownerKey, Date.now()).lastInsertRowid);
}
function placeAwokin(ownerKey, awakenedId, tileId, q, r) {
  db.prepare(`INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at, stance, follow, hp, pos_q, pos_r, stance_ordered)
    VALUES (?, ?, ?, ?, ?, 'standing', 0, 99, ?, ?, 0)`).run(ownerKey, awakenedId, tileId, Date.now(), Date.now(), q, r);
}

console.log("§C conversion — standing 2D rows become species in place");
{
  const G = await claim("Convert Tender");
  seedTile(G.ownerKey, 0, 0, 0);
  const c1 = seedTile(G.ownerKey, 3, 0, 1, "neutral");
  const c2 = seedTile(G.ownerKey, 4, 0, 1, "neutral");
  const ins = db.prepare(`INSERT INTO homeland_wanderers
    (owner_key, tile_id, kind, spawned_at, hp, pos_q, pos_r, power, lvl, seed_rising, defend_tile_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const now = Date.now();
  const frayId = Number(ins.run(G.ownerKey, c1, "fray", now, 2, 3.2, 0.1, 1, 1, 1, null).lastInsertRowid);
  const hollowId = Number(ins.run(G.ownerKey, c2, "hollow", now, 4, 4, 0, 1, 2, 0, c1).lastInsertRowid);
  const unravId = Number(ins.run(G.ownerKey, c2, "unraveler", now, 5, 4.3, -0.2, 2, 1, 0, null).lastInsertRowid);
  const tangleId = Number(ins.run(G.ownerKey, c1, "tangle", now, 6, 2.8, 0.3, 2, 3, 0, null).lastInsertRowid);
  const purifier = seedAwokin(G.ownerKey, "Convert Tender", "Convert Purifier");
  const adj = seedTile(G.ownerKey, 2, 0, 0);
  placeAwokin(G.ownerKey, purifier, adj, 2, 0);
  db.prepare("UPDATE territory_tiles SET curse_hp = 16, curse_max_hp = 16 WHERE id = ?").run(c1);
  db.prepare("INSERT INTO purifies (owner_key, tile_id, awakened_id, purse_key, started_at, settled_at, bank) VALUES (?, ?, ?, ?, ?, ?, 0)")
    .run(G.ownerKey, c1, purifier, G.ownerKey, Date.now(), Date.now());
  stamp(G.ownerKey);
  const land = await call("getTerritory", {}, G.token);
  const byId = new Map(rowsOf(G.ownerKey).map(r => [r.id, r]));
  ok("fray stands as itself (3D body), hp 2 kept, seed-rising mark kept, point kept",
    byId.get(frayId)?.kind === "fray" && byId.get(frayId)?.hp === 2 &&
    byId.get(frayId)?.seed_rising === 1 && Math.abs(byId.get(frayId)?.pos_q - 3.2) < 0.6,
    JSON.stringify(byId.get(frayId)));
  ok("hollow -> moth, defend mark kept, level-deepened max_hp",
    byId.get(hollowId)?.kind === "moth" && byId.get(hollowId)?.defend_tile_id === c1 &&
    byId.get(hollowId)?.max_hp === 5, JSON.stringify(byId.get(hollowId)));
  ok("unraveler -> mauler, tangle -> walker",
    byId.get(unravId)?.kind === "mauler" && byId.get(tangleId)?.kind === "walker");
  ok("no old kind remains standing",
    rowsOf(G.ownerKey).every(r => SPECIES.test(r.kind)),
    JSON.stringify(rowsOf(G.ownerKey).map(r => r.kind)));
  ok("every served wanderer carries a species (3D body)",
    (land.wanderers ?? []).length >= 4 && land.wanderers.every(w => w.species),
    JSON.stringify((land.wanderers ?? []).map(w => [w.kind, w.species])));
}

console.log("§D purify defence births a cursed species");
{
  const G = await claim("Purify Defender");
  seedTile(G.ownerKey, 0, 0, 0);
  const adj = seedTile(G.ownerKey, 2, 0, 0);
  const target = seedTile(G.ownerKey, 3, 0, 1, "neutral");
  seedTile(G.ownerKey, 4, 0, 1, "neutral");
  seedTile(G.ownerKey, 3, 1, 1, "neutral");
  seedTile(G.ownerKey, 2, 1, 1, "neutral");
  db.prepare("UPDATE territory_tiles SET curse_hp = 16, curse_max_hp = 16 WHERE id = ?").run(target);
  const purifier = seedAwokin(G.ownerKey, "Purify Defender", "Defence Purifier");
  placeAwokin(G.ownerKey, purifier, adj, 2, 0);
  db.prepare("INSERT INTO purifies (owner_key, tile_id, awakened_id, purse_key, started_at, settled_at, bank) VALUES (?, ?, ?, ?, ?, ?, 0)")
    .run(G.ownerKey, target, purifier, G.ownerKey, Date.now(), Date.now());
  stamp(G.ownerKey);
  await call("getTerritory", {}, G.token); // prime: anchor laid
  db.prepare("UPDATE tender_progress SET wanderer_anchor_at = ?, wanderer_settled_beats = 0 WHERE owner_key = ?")
    .run(Date.now() - 50000, G.ownerKey); // one beat due
  stamp(G.ownerKey);
  await call("getTerritory", {}, G.token);
  const defenders = rowsOf(G.ownerKey).filter(r => r.defend_tile_id === target);
  ok("a defender was born to the purify", defenders.length >= 1, `defenders=${defenders.length}`);
  ok("the defender is a cursed species with its species body",
    defenders.every(r => SPECIES.test(r.kind) && r.max_hp > 0 && r.home_q != null),
    JSON.stringify(defenders.map(r => [r.kind, r.hp, r.max_hp])));
  ok("no old kind anywhere on the land", rowsOf(G.ownerKey).every(r => SPECIES.test(r.kind)));
}

console.log("§E first-seed rising — species, counted, clears");
{
  const G = await claim("Rising Species");
  await call("chooseClass", { classKey: "warden" }, G.token).catch(() => {});
  const seedRes = await call("ensureFirstSeed", {}, G.token);
  ok("first seed sown", !!seedRes, JSON.stringify(seedRes).slice(0, 120));
  // Company: four guards via direct rows is heavy; use the
  // event ledger directly — holding, wave 2 due — the spawn
  // pass reads the event + seed, the judgement counts marks.
  const ev = db.prepare("SELECT * FROM first_seed_events WHERE owner_key = ?").get(G.ownerKey);
  ok("first-seed event stands", !!ev, JSON.stringify(ev));
  if (ev) {
    db.prepare("UPDATE first_seed_events SET state = 'holding', waves_cleared = 1, rising_live = 0, next_wave_at = 1 WHERE owner_key = ?").run(G.ownerKey);
    db.prepare("UPDATE tender_progress SET lighthouse_lit = 0 WHERE owner_key = ?").run(G.ownerKey);
    stamp(G.ownerKey);
    const land = await call("getTerritory", {}, G.token);
    const rising = rowsOf(G.ownerKey).filter(r => r.seed_rising === 2);
    ok("rising 2 lands two bodies, marked seed_rising=2", rising.length === 2,
      JSON.stringify(rising.map(r => [r.kind, r.seed_rising])));
    ok("rising bodies are cursed species, served with species",
      rising.every(r => SPECIES.test(r.kind)) &&
      rising.every(r => (land.wanderers ?? []).some(w => w.id === r.id && w.species)),
      JSON.stringify(rising.map(r => r.kind)));
    // They fall: the judgement clears the wave by the mark.
    db.prepare("DELETE FROM homeland_wanderers WHERE owner_key = ? AND seed_rising = 2").run(G.ownerKey);
    stamp(G.ownerKey);
    await call("getTerritory", {}, G.token);
    const ev2 = db.prepare("SELECT * FROM first_seed_events WHERE owner_key = ?").get(G.ownerKey);
    ok("wave counted cleared when its marked bodies fall",
      Number(ev2.waves_cleared) === 2 && Number(ev2.rising_live) === 0,
      JSON.stringify({ cleared: ev2.waves_cleared, live: ev2.rising_live }));
  }
}

console.log("§F depth pressure births cursed species");
{
  const G = await claim("Depth Species");
  seedTile(G.ownerKey, 0, 0, 0);
  // A deep cursed field; the Tender's stand is derived by
  // the read — place a fighter deep instead (party tile).
  const tiles = new Map();
  for (let q = 1; q <= 6; q++) for (let r = -2; r <= 2; r++)
    tiles.set(`${q},${r}`, seedTile(G.ownerKey, q, r, 1, "neutral"));
  const awId = (() => {
    const parts = [];
    for (const cat of ["body", "arms", "head"]) {
      const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', 9, 9, 'root', ?, 'image/png', ?)")
        .run(`Depth ${cat}`, cat, `depth/${cat}.png`, Date.now()).lastInsertRowid);
      parts.push({ source_id: `db:${pid}`, name: `Depth ${cat}`, category: cat, rarity: "common", power: 9, toughness: 9, element: "root" });
    }
    return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES ('Depth Guard','Depth Guard','depth/g.png',?,'tender','Depth Species',?,?)")
      .run(JSON.stringify(parts), G.ownerKey, Date.now()).lastInsertRowid);
  })();
  const deepTile = tiles.get("5,0");
  db.prepare(`INSERT INTO field_placements (owner_key, awakened_id, tile_id, placed_at, last_moved_at, stance, follow, hp, pos_q, pos_r, stance_ordered)
    VALUES (?, ?, ?, ?, ?, 'standing', 0, 99, 5, 0, 0)`).run(G.ownerKey, awId, deepTile, Date.now(), Date.now());
  stamp(G.ownerKey);
  await call("getTerritory", {}, G.token); // prime anchors
  // Depth-pressure beat due: anchor far back.
  try {
    db.prepare("INSERT INTO depth_pressure_state (owner_key, anchor_at, settled_beats) VALUES (?, ?, 0) ON CONFLICT(owner_key) DO UPDATE SET anchor_at = excluded.anchor_at, settled_beats = 0")
      .run(G.ownerKey, Date.now() - 10 * 60 * 1000);
  } catch (e) { console.log("  depth state seed:", e.message); }
  stamp(G.ownerKey);
  await call("getTerritory", {}, G.token);
  const all = rowsOf(G.ownerKey);
  ok("depth pressure birthed bodies near the deep party", all.length >= 1, `rows=${all.length}`);
  ok("every depth-born body is a cursed species", all.every(r => SPECIES.test(r.kind)),
    JSON.stringify(all.map(r => r.kind)));
}

console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
