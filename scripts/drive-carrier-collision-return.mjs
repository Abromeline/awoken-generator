// drive-carrier-collision-return — Nigel 2026-12-14 23:39:
// Awokin grab bricks, fly to the edge of the map, down a
// bit, come back and mesh through terrain — no collision.
// Plus 23:40: speed up Awokin movement 2x.
//
// Fixture: a large island (disc radius 3 + an east arm, so
// the land is non-convex), crown 3, a mountain column
// (+6 offset / +6 bottom) between source and target, the
// raise target at the island's deep centre columns. Every
// served leg and telekinetic flight segment is sampled
// densely against the TRUE column mass — top face and
// bottom face from the approved underside law (straight 2
// + joined taper to 9 at the island centre, raise pushes
// the bottom down, cliff closure to a lower neighbour's
// top) — INCLUDING the toUnder / riseOut / under legs the
// old drive-carrier-around-rim exempted. Zero through-mass
// samples is the pass. The brick's own prism interval
// [z, z+1] is sampled for flights (the levitation segment
// out of its own column is named and excluded: the brick
// is pulled out of the mass by design).
// Run after npm run build:server:
//   node scripts/drive-carrier-collision-return.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const SCRATCH = join(process.env.HOME, "workspace/voxel-carrier-collision-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "carrier-collision-drive";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; const T0 = Date.now();
const lap = (m) => console.log(`[t+${((Date.now() - T0) / 1000).toFixed(1)}s] ${m}`);
const check = (n, ok, d = "") => { results.push({ n, ok: !!ok }); lap(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); };
await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Carrier Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
for (const el of ["root", "stone", "tide", "sky", "fire"])
  db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,lifetime_gains) VALUES (?,?,500,500)").run(ownerKey, el);

const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const CROWN = 3; // sealed_trays 2 -> tray stack height 3
const tileIds = new Map(); const tiles = [];
const addTile = (q, r) => {
  if (tileIds.has(`${q},${r}`)) return;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,created_at,sealed_trays) VALUES (?,?,?,'root',0,0,?,2)").run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id); tiles.push({ id, q, r });
};
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) if (hd(q, r) <= 3) addTile(q, r);
for (const [q, r] of [[4, 0], [5, 0], [5, -1], [5, -2]]) addTile(q, r); // the east arm: non-convex land
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
// the mountain between source and target: +6 top, +6 bottom
db.prepare("INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset) VALUES (?,?,?,0,6,6)")
  .run(ownerKey, T(-1, 0), -17);

/* ── the true mass, voxelGen's law restated ── */
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
const owned = [];
for (let di = -17; di <= 17; di++) for (let dj = -17; dj <= 17; dj++) {
  const d0 = hd(di, dj); let ok = true;
  for (const [dq, dr] of DIRS) {
    const dn = hd(di - 17 * dq, dj - 17 * dr);
    if (dn < d0 || (dn === d0 && dq * dj - dr * di <= 0)) ok = false;
  }
  if (ok) owned.push([di, dj]);
}
const ownerOf = new Map(); // "i,j" -> tile
for (const t of tiles) for (const [di, dj] of owned) ownerOf.set(`${17 * t.q + di},${17 * t.r + dj}`, t);
// island centre column: owned column nearest the columns' centroid
let si = 0, sj = 0, n = 0;
for (const t of tiles) for (const [di, dj] of owned) { si += 17 * t.q + di; sj += 17 * t.r + dj; n++; }
let centre = null, bestD = Infinity;
for (const t of tiles) for (const [di, dj] of owned) {
  const i = 17 * t.q + di, j = 17 * t.r + dj;
  const d = (i - si / n) ** 2 + (j - sj / n) ** 2;
  if (d < bestD) { bestD = d; centre = { i, j }; }
}
let maxDist = 0;
for (const t of tiles) for (const [di, dj] of owned)
  maxDist = Math.max(maxDist, hd(17 * t.q + di - centre.i, 17 * t.r + dj - centre.j));
const taperDepth = (dist) => {
  let depth = 2;
  for (let t = 1; t <= 7; t++) {
    const thresh = maxDist - Math.ceil((t * maxDist) / 7);
    if (dist <= thresh) depth = 2 + t;
  }
  return depth;
};
const shaped = new Map([["-17,0", { offset: 6, bottom: 6 }]]);
const massAt = (i, j) => {
  const tile = ownerOf.get(`${i},${j}`);
  if (!tile) return null;
  const s = shaped.get(`${i},${j}`);
  const offset = s?.offset ?? 0;
  const raise = s ? s.bottom : Math.max(0, offset);
  const top = CROWN + offset;
  const depth = taperDepth(hd(i - centre.i, j - centre.j));
  let bottomFace = Math.min(CROWN - depth - raise, top - 2);
  for (const [di, dj] of DIRS) { // cliff closure
    const nt = ownerOf.get(`${i + di},${j + dj}`);
    if (nt) {
      const ns = shaped.get(`${i + di},${j + dj}`);
      bottomFace = Math.min(bottomFace, CROWN + (ns?.offset ?? 0));
    }
  }
  return { top, bottomFace };
};
lap(`island: ${tiles.length} tiles, centre column ${centre.i},${centre.j}, maxDist ${maxDist}, centre bottomFace ${massAt(centre.i, centre.j).bottomFace} (crown ${CROWN})`);

// one strong Sky hand, real art, in telepathic range of both marks
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
blobs.put("carrier/aw0.png", readFileSync(join(ART, "host-azmodundus.png")), "image/png");
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const key = `carrier/aw0-${cat}.png`;
  blobs.put(key, readFileSync(join(ART, "pieces", `az-${cat}.png`)), "image/png");
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',6,2,'sky',?,'image/png',?)").run(`Carrier ${cat}`, cat, key, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Carrier ${cat}`, category: cat, rarity: "common", power: 6, toughness: 2, element: "sky" });
}
const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES ('Azmodundus','Azmodundus','carrier/aw0.png',?,'tender','Carrier Tender',?,?,3800)").run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r) VALUES (?,?,?,?,?,?,?,?)").run(ownerKey, ownerKey, awId, T(-2, 0), now, now, -2, 0);

// source: west edge column; target: the deep centre column
const srcCol = { tileId: T(-3, 0), i: -51, j: 0 };
const tgtCol = { tileId: ownerOf.get(`${centre.i},${centre.j}`).id, i: centre.i, j: centre.j };
await call("terraformMark", { mark: "mine", columns: [srcCol] }, token);
await call("terraformMark", { mark: "raise", columns: [tgtCol] }, token);

/* dense sampling of a polyline against the mass.
 * interval: [zLo, zHi] offsets from the road z (brick
 * prism [0,1], figure point [0,0]). Through = intervals
 * strictly overlap. */
const sampleRoad = (pts, zLo, zHi, skipFirstSegment = false) => {
  let through = 0, samples = 0, worst = null;
  for (let k = 1; k < pts.length; k++) {
    if (skipFirstSegment && k === 1) continue;
    if (skipFirstSegment && pts[k - 1].q === pts[0].q && pts[k - 1].r === pts[0].r &&
        pts[k].q === pts[0].q && pts[k].r === pts[0].r) continue; // levitating out of its own column
    const a = pts[k - 1], b = pts[k];
    const len = Math.hypot(b.q - a.q, b.r - a.r);
    const steps = Math.max(2, Math.ceil(len * 17 * 4)); // quarter-column grain
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const q = a.q + (b.q - a.q) * u, r = a.r + (b.r - a.r) * u, z = a.z + (b.z - a.z) * u;
      const m = massAt(Math.round(q * 17), Math.round(r * 17));
      samples++;
      if (m && z + zHi > m.bottomFace + 1e-9 && z + zLo < m.top - 1e-9) {
        through++;
        if (!worst) worst = { seg: k, q: +q.toFixed(2), r: +r.toFixed(2), z: +z.toFixed(2), top: m.top, bottomFace: m.bottomFace };
      }
    }
  }
  return { through, samples, worst };
};

const tick = () => call("passiveLivesTick", {}, token);
let t = await tick();
lap(`lives ${JSON.stringify(t.lives.map((l) => [l.name, l.element, l.intent, l.phase]))}`);
lap(`flights ${JSON.stringify((t.telekineticFlights ?? []).map((f) => [f.destKind, f.waypoints.length]))}`);

let flightThrough = 0, flightSamples = 0, flightWorst = null, flightSeen = 0;
let legThrough = 0, legSamples = 0, legWorst = null;
const phases = [];
const seenFlights = new Set();
let speedEvidence = null;
for (let k = 0; k < 40; k++) {
  for (const f of t.telekineticFlights ?? []) {
    if (seenFlights.has(f.id)) continue;
    seenFlights.add(f.id); flightSeen++;
    const s = sampleRoad(f.waypoints, 0, 1, true);
    flightThrough += s.through; flightSamples += s.samples;
    if (s.worst && !flightWorst) flightWorst = { destKind: f.destKind, ...s.worst };
    lap(`flight ${f.id} ${f.destKind} pts=${f.waypoints.map((p) => `(${p.q.toFixed(2)},${p.r.toFixed(2)},${p.z.toFixed(2)})`).join(" ")} through=${s.through}/${s.samples}`);
    if (f.destKind === "bottom" && !speedEvidence) {
      let dist = 0;
      for (let m = 1; m < f.waypoints.length; m++)
        dist += Math.hypot(f.waypoints[m].q - f.waypoints[m - 1].q, f.waypoints[m].r - f.waypoints[m - 1].r) +
          Math.abs(f.waypoints[m].z - f.waypoints[m - 1].z) / 17;
      speedEvidence = { dist, ms: f.endsAt - f.startedAt };
    }
    // descent column: the waypoint the under leg departs from
    if (f.destKind === "bottom") {
      const pts = f.waypoints;
      const rim = pts[pts.length - 3] ?? pts[pts.length - 2];
      const m = massAt(Math.round(rim.q * 17), Math.round(rim.r * 17));
      check("descent column stands clear of all mass (not over another arm)",
        !m, `rim=(${rim.q.toFixed(2)},${rim.r.toFixed(2)}) mass=${JSON.stringify(m)}`);
    }
  }
  for (const l of t.lives) {
    if (phases[phases.length - 1] !== l.phase) phases.push(l.phase);
    const pts = l.waypoints?.length >= 2 ? l.waypoints
      : [{ q: l.fromQ, r: l.fromR, z: l.fromZ },
         ...(l.viaQ != null ? [{ q: l.viaQ, r: l.viaR, z: l.viaZ }] : []),
         { q: l.toQ, r: l.toR, z: l.toZ }];
    const s = sampleRoad(pts, 0, 0);
    legThrough += s.through; legSamples += s.samples;
    if (s.worst && !legWorst) legWorst = { phase: l.phase, ...s.worst };
  }
  const bottomDone = db.prepare("SELECT bottom_offset AS b FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=? AND col_j=?")
    .get(ownerKey, tgtCol.tileId, tgtCol.i, tgtCol.j);
  if (flightSeen >= 2 && (bottomDone?.b ?? 0) >= 1) break; // bottom + top streams both flown
  db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  db.prepare("UPDATE telekinetic_flights SET ends_at=?, started_at=? WHERE owner_key=?").run(Date.now() - 1, Date.now() - 2000, ownerKey);
  t = await tick(); await sleep(100);
}
/* The carrier road itself (pre-149 phases still complete
 * for a life already on them at deploy, and the same road
 * shape Nigel filmed): inject a life standing at toMine
 * and walk it diveOut -> diveDown -> toUnder -> riseOut
 * -> riseUp -> toMine2 -> toTop, sampling EVERY leg. */
{
  const src2 = { tileId: T(-3, 0), i: -51, j: 1 };
  db.prepare("DELETE FROM telekinetic_flights WHERE owner_key=?").run(ownerKey);
  db.prepare(`UPDATE passive_lives SET intent='raise', phase='toMine', carried=0, carried_brick_id=NULL,
    source_tile_id=?, source_i=?, source_j=?, target_tile_id=?, target_i=?, target_j=?,
    from_q=?, from_r=?, from_z=5, to_q=?, to_r=?, to_z=5, via_q=NULL, via_r=NULL, via_z=NULL,
    started_at=?, ends_at=? WHERE owner_key=?`)
    .run(src2.tileId, src2.i, src2.j, tgtCol.tileId, tgtCol.i, tgtCol.j,
      src2.i / 17, src2.j / 17, src2.i / 17, src2.j / 17, Date.now() - 2000, Date.now() - 1, ownerKey);
  const carrierPhases = [];
  let underBodyClear = true, underSeen = 0;
  for (let k = 0; k < 16; k++) {
    t = await tick(); await sleep(80);
    for (const l of t.lives) {
      if (carrierPhases[carrierPhases.length - 1] !== l.phase) carrierPhases.push(l.phase);
      const pts = l.waypoints?.length >= 2 ? l.waypoints
        : [{ q: l.fromQ, r: l.fromR, z: l.fromZ },
           ...(l.viaQ != null ? [{ q: l.viaQ, r: l.viaR, z: l.viaZ }] : []),
           { q: l.toQ, r: l.toR, z: l.toZ }];
      const s = sampleRoad(pts, 0, 0);
      legThrough += s.through; legSamples += s.samples;
      if (s.worst && !legWorst) legWorst = { phase: l.phase, ...s.worst };
      lap(`carrier leg ${l.phase} pts=${pts.map((p) => `(${p.q.toFixed(2)},${p.r.toFixed(2)},${p.z.toFixed(2)})`).join(" ")} through=${s.through}/${s.samples}`);
      if (["toUnder", "riseOut", "diveDown"].includes(l.phase)) {
        // the hanging figure's body occupies [z-15.4, z]:
        // its top (the road point) must stand at or below
        // every bottom face it passes under
        underSeen++;
        for (let m = 1; m < pts.length; m++) {
          const a = pts[m - 1], b = pts[m];
          const steps = Math.max(2, Math.ceil(Math.hypot(b.q - a.q, b.r - a.r) * 17 * 4));
          for (let u2 = 0; u2 <= steps; u2++) {
            const u = u2 / steps;
            const q = a.q + (b.q - a.q) * u, r = a.r + (b.r - a.r) * u, z = a.z + (b.z - a.z) * u;
            const mass = massAt(Math.round(q * 17), Math.round(r * 17));
            if (mass && z > mass.bottomFace + 1e-9) underBodyClear = false;
          }
        }
      }
    }
    if (carrierPhases.includes("toTop") || carrierPhases.includes("telekinetic") || carrierPhases.includes("wander")) break;
    db.prepare("UPDATE passive_lives SET ends_at=? WHERE owner_key=?").run(Date.now() - 1, ownerKey);
  }
  lap(`carrier phases ${carrierPhases.join(" -> ")}`);
  check("carrier road walks out, down, under, out, up (no phase skipped)",
    ["diveOut", "diveDown", "toUnder", "riseOut", "riseUp"].every((p) => carrierPhases.includes(p)),
    carrierPhases.join(","));
  check("under-leg road point stands at/below every bottom face (hanging body clears)",
    underSeen > 0 && underBodyClear, `underLegs=${underSeen}`);
}
lap(`phases ${phases.join(" -> ")}`);
check("telekinetic flights sampled (bottom + top)", flightSeen >= 2, `flights=${flightSeen}`);
check("ZERO through-mass samples on flight roads (brick prism, all legs incl. under)",
  flightThrough === 0, `through=${flightThrough}/${flightSamples} worst=${JSON.stringify(flightWorst)}`);
check("ZERO through-mass samples on Awokin legs (all phases, none exempted)",
  legThrough === 0, `through=${legThrough}/${legSamples} worst=${JSON.stringify(legWorst)}`);

// speed: Sky pure, level 6 (exp 3800), lumber sqrt(1.0848077^5).
// Old workSpeed 0.34/3; Nigel 23:40 doubles Awokin movement,
// element ratios preserved: paceSpeed = workSpeed*4.5/(1.6*lumber),
// brick flight pace = paceSpeed x telekineticSpeedMult (10).
if (speedEvidence) {
  const lumber = Math.sqrt(Math.pow(1.0848077, 5));
  const paceOld = (0.34 / 3) * 4.5 / (1.6 * lumber);
  const msOld = (speedEvidence.dist / (paceOld * 10)) * 1000;
  const msNew = msOld / 2;
  lap(`flight speed evidence: dist=${speedEvidence.dist.toFixed(2)} tiles, flight=${speedEvidence.ms}ms, old-pace would be ${Math.round(msOld)}ms, doubled-pace ${Math.round(msNew)}ms`);
  check("brick flight flies at the doubled Awokin pace (element ratio kept)",
    speedEvidence.ms <= msNew * 1.2 + 60 && speedEvidence.ms >= Math.min(350, msNew) * 0.8,
    `flight=${speedEvidence.ms}ms expected~${Math.round(msNew)}ms (old ${Math.round(msOld)}ms)`);
} else check("brick flight flies at the doubled Awokin pace", false, "no bottom flight seen");

const src = readFileSync(join(process.cwd(), "client/src/VoxelLand3D.tsx"), "utf8");
check("figure hangs below the road point on under legs (top-anchor, carried brick follows)",
  /lifePhase/.test(src) && /center\.set\(0\.5, 1\)|hangBelow/.test(src),
  "VoxelLand3D carries phase and top-anchors the sprite under the island");
const api = readFileSync(join(process.cwd(), "client/src/api.ts"), "utf8");
check("PassiveLife phase reaches the seat", /phase: string/.test(api), "api.ts PassiveLife.phase");

lap(`RESULT ${results.filter((r) => r.ok).length}/${results.length}`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
