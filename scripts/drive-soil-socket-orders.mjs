// DRIVE — SOIL WRITES + SOCKET ORDERS (command delay fixes 1+3).
// Soil: one transaction, whole moisture points only when a column
// moved >=1, soil settles at most every ~10s outside live rain;
// moisture reckons exact in time, only the writing coarsens.
// Socket: the 10 Hz movement stream gains an order channel
// (terraform / loot / company) with instant ack under the standing
// order-receipt semantics; HTTP door + receipts remain the fallback.
// Run (after npm run build): node scripts/drive-soil-socket-orders.mjs
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";
import WebSocket from "../node_modules/ws/wrapper.mjs";
import ts from "../node_modules/typescript/lib/typescript.js";

const SCRATCH = join(process.env.HOME, "workspace/soil-socket-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39995";
process.env.WRITE_LOG_MS = "1000";
process.env.WORKSHOP_PASSWORD = "soil-socket-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39995";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
const measure = (n, v) => console.log(`  MEASURE ${n} ${v}`);

await import("../server/dist/index.js");
await sleep(2000);
async function call(action, args, token, orderId) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json",
      ...(token ? { "x-tender-token": token } : {}),
      ...(orderId ? { "x-order-id": orderId } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data?.data ?? data, ms: Date.now() - t0 };
}
const health = async () => (await fetch(`${BASE}/api/health`)).json();
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: "soil-socket-pw", tenderName: "SoilSocket" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
await call("chooseClass", { classKey: "binder" }, token);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,38000,3,'binder',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000,class_key='binder',hp=100,lighthouse_lit=0").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,sprigs,imbued_fire) VALUES (?,?,?,'root',0,0,NULL,?,0,1,0,0)")
    .run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
db.prepare("INSERT INTO aspect_attunement (owner_key,element,points,updated_at) VALUES (?,?,50,?) ON CONFLICT(owner_key,element) DO UPDATE SET points=50").run(ownerKey, "tide", now);
// One Tide/root hand standing at the centre (rain + march witness).
const parts = [];
for (const cat of ["body", "arms", "head"]) {
  const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?, 'common',3,10,'tide',?,'image/png',?)")
    .run(`Soil ${cat}`, cat, `soil/${cat}.png`, now).lastInsertRowid);
  parts.push({ source_id: `db:${pid}`, name: `Soil ${cat}`, category: cat, rarity: "common", power: 3, toughness: 10, element: "tide" });
}
const awakenedId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES ('RainHand','RainHand','soil/one.png',?,'tender','SoilSocket',?,?)")
  .run(JSON.stringify(parts), ownerKey, now).lastInsertRowid);
db.prepare("INSERT INTO field_placements (owner_key,awakened_id,tile_id,placed_at,last_moved_at,stance,follow,hp,pos_q,pos_r,shield,shield_max,stance_ordered) VALUES (?,?,?,?,?,'defense',0,500,0,0,0,0,0)")
  .run(ownerKey, awakenedId, T(0, 0), now, now);

// ── INVENTORY (no classes/systems lost) ──
const { handlers } = await import("../server/dist/actions.js");
const handlerNames = Object.keys(handlers);
measure("handlers", handlerNames.length);
check("inventory: handler census stands (278 at Push 202)", handlerNames.length >= 278, `${handlerNames.length}`);
for (const n of ["terraformMark", "terraformMoveHex", "terraformFound", "tenderTerraformLift",
  "tenderTerraformDrop", "tenderTerraformLine", "createWater", "claimPackDrop", "givePackDrop",
  "assignPackDrop", "setMarch", "setPatrol", "recallMarch", "setPlacementFollow", "summonAwoken",
  "getTerritory", "passiveLivesTick"])
  check(`inventory: ${n} stands`, handlerNames.includes(n));

// ── SOIL: a compressed minute of drying polls ──
// Seed every tile's soil at 20 whole points (289 columns each).
await call("getTerritory", {}, token); // creates water tables + watermarks
const COLS = 289;
const seedJson = JSON.stringify(new Array(COLS).fill(20));
const upSoil = db.prepare("INSERT INTO soil_moisture_tiles (owner_key,tile_id,moisture_json,updated_at) VALUES (?,?,?,?) ON CONFLICT(owner_key,tile_id) DO UPDATE SET moisture_json=excluded.moisture_json,updated_at=excluded.updated_at");
for (const id of tileIds.values()) upSoil.run(ownerKey, id, seedJson, now);
const soilRows = () => new Map(db.prepare("SELECT tile_id,moisture_json,updated_at FROM soil_moisture_tiles WHERE owner_key=?")
  .all(ownerKey).map((r) => [r.tile_id, `${r.updated_at}|${r.moisture_json}`]));
const backdate = (settleMs, moistureMs) => {
  const t = Date.now();
  db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'settle','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at").run(ownerKey, t - settleMs);
  if (moistureMs != null)
    db.prepare("INSERT INTO water_event_state (owner_key,kind,place_key,last_at) VALUES (?,'moisture','land',?) ON CONFLICT(owner_key,kind,place_key) DO UPDATE SET last_at=excluded.last_at").run(ownerKey, t - moistureMs);
};
const mood = (await call("getMood", {}, token)).data;
measure("mood", mood.mood ?? JSON.stringify(mood));
let prev = soilRows();
let rewrites = 0; const pollMs = [];
for (let k = 0; k < 10; k++) {
  // First poll stands 6s after the soil watermark; the
  // watermark then stands as the land leaves it, so the
  // soil gate (10s) and exact elapsed time do the work.
  backdate(6000, k === 0 ? 6000 : null);
  const r = await call("getTerritory", {}, token);
  pollMs.push(r.ms);
  const cur = soilRows();
  for (const [id, sig] of cur) if (prev.get(id) !== sig) rewrites++;
  prev = cur;
}
measure("soil rewrites in compressed drying minute (37 tiles x 10 polls)", rewrites);
measure("getTerritory poll ms avg/max", `${Math.round(pollMs.reduce((a, b) => a + b, 0) / pollMs.length)}/${Math.max(...pollMs)}`);
check("soil: sub-point drying writes nothing (whole points, changed>=1)", rewrites === 0, `${rewrites} rewrites`);
// Exact reckoning: two more minutes of drying/storm must cross a
// whole point and land whole — the fraction was carried, not lost.
backdate(6000, 120000);
await call("getTerritory", {}, token);
const after = soilRows();
let crossed = 0, whole = true, avgSum = 0;
for (const sig of after.values()) {
  const a = JSON.parse(sig.split("|")[1]);
  if (a.some((v) => !Number.isInteger(v))) whole = false;
  const avg = a.reduce((x, y) => x + y, 0) / a.length;
  avgSum += avg;
  if (Math.abs(avg - 20) >= 1) crossed++;
}
measure("soil avg after +2min", (avgSum / after.size).toFixed(2));
check("soil: persisted moisture is whole points only", whole);
check("soil: exact time reckoning crosses a whole point (fraction carried)", crossed >= 30, `${crossed}/37 tiles moved >=1pt`);
await sleep(1200);
let h = await health();
measure("health lag worst ms", h.eventLoopLagWorstMs);
measure("health writeRate", JSON.stringify(h.writeRate));
measure("health soil", JSON.stringify(h.soil ?? null));
check("health: soil write stats served", !!h.soil && typeof h.soil.tilesWritten === "number");
check("health: socket order stats served", !!h.socketOrders && typeof h.socketOrders.orders === "number");

// ── SOIL UNDER LIVE RAIN: writes batch, still whole ──
db.prepare("INSERT INTO rain_orders (owner_key,tile_id,active,raining,settled_at,cost_bank,columns_json) VALUES (?,?,1,1,?,0,NULL) ON CONFLICT(owner_key,tile_id) DO UPDATE SET active=1,raining=1,settled_at=excluded.settled_at")
  .run(ownerKey, T(0, 0), Date.now() - 30000);
prev = soilRows();
let rainRewrites = 0;
for (let k = 0; k < 3; k++) {
  db.prepare("UPDATE rain_orders SET settled_at=? WHERE owner_key=?").run(Date.now() - 30000, ownerKey);
  backdate(3000, 3000);
  await call("getTerritory", {}, token);
  const cur = soilRows();
  for (const [id, sig] of cur) if (prev.get(id) !== sig) rainRewrites++;
  prev = cur;
}
measure("soil rewrites across 3 live-rain settles", rainRewrites);
const centre = JSON.parse(db.prepare("SELECT moisture_json FROM soil_moisture_tiles WHERE owner_key=? AND tile_id=?").get(ownerKey, T(0, 0)).moisture_json);
check("rain: centre soil wetted whole points", centre.every((v) => Number.isInteger(v)) && centre[0] > 20, `first col ${centre[0]}`);
h = await health();
measure("health soil after rain", JSON.stringify(h.soil ?? null));
check("rain: soil writes rode transactions, not autocommit-per-tile",
  !!h.soil && h.soil.transactions >= 1 && h.soil.tilesWritten >= 1,
  JSON.stringify(h.soil ?? null));
db.prepare("UPDATE rain_orders SET active=0,raining=0 WHERE owner_key=?").run(ownerKey);

// ── SOCKET ORDERS ──
const wsUrl = `ws://127.0.0.1:39995/api/movement-socket`;
const frames = [];
let ws;
try {
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.on("open", res); ws.on("error", rej); setTimeout(() => rej(new Error("ws timeout")), 4000); });
} catch (e) {
  check("socket: movement socket opens", false, String(e?.message ?? e));
}
if (ws && ws.readyState === WebSocket.OPEN) {
  check("socket: movement socket opens", true);
  const waiters = [];
  ws.on("message", (raw) => {
    const f = JSON.parse(String(raw));
    frames.push(f);
    for (let i = waiters.length - 1; i >= 0; i--)
      if (waiters[i].pred(f)) { waiters[i].res(f); waiters.splice(i, 1); }
  });
  const waitFrame = (pred, ms = 8000, from = 0) => new Promise((res, rej) => {
    const hit = frames.slice(from).find(pred);
    if (hit) return res(hit);
    const w = { pred: (f) => frames.indexOf(f) >= from && pred(f), res }; waiters.push(w);
    setTimeout(() => rej(new Error("frame timeout")), ms);
  });
  ws.send(JSON.stringify({ type: "auth", tenderToken: token, visitorId: "drive-visitor" }));
  const hello = await waitFrame((f) => f.type === "hello").catch(() => null);
  check("socket: auth hello answers", !!hello, JSON.stringify(hello));
  const pos = await waitFrame((f) => f.type === "pos").catch(() => null);
  check("socket: 10Hz movement pos frames ride the same socket", !!pos && Array.isArray(pos.f), pos ? `${pos.f.length} figures` : "none");

  const order = async (orderId, action, args) => {
    const t0 = Date.now();
    const from = frames.length;
    const ackP = waitFrame((f) => f.type === "ack" && f.orderId === orderId, 8000, from);
    const resP = waitFrame((f) => f.type === "result" && f.orderId === orderId, 8000, from);
    ws.send(JSON.stringify({ type: "order", orderId, action, args }));
    const ack = await ackP;
    const ackMs = Date.now() - t0;
    const result = await resP;
    return { ack, ackMs, result, resultMs: Date.now() - t0 };
  };
  // terraform class
  const tfArgs = { mark: "raise", columns: [{ tileId: T(1, 0), i: 17, j: 0 }, { tileId: T(1, 0), i: 18, j: 0 }] };
  const tf = await order("drive-tf-order-0001", "terraformMark", tfArgs);
  measure("socket terraform ack/result ms", `${tf.ackMs}/${tf.resultMs}`);
  check("socket terraform: instant ack before result", tf.ackMs <= tf.resultMs && tf.ack.state === "received");
  check("socket terraform: result marked columns", tf.result.status === 200 && tf.result.body.marked >= 1, JSON.stringify(tf.result.body));
  const markRow = db.prepare("SELECT terraform_mark FROM territory_column_state WHERE owner_key=? AND tile_id=? AND col_i=17 AND col_j=0").get(ownerKey, T(1, 0));
  check("socket terraform: mark stands in the land", markRow?.terraform_mark === "raise", JSON.stringify(markRow));
  // receipt replay: same id + same body answers from receipt, never re-runs
  const replay = await order("drive-tf-order-0001", "terraformMark", tfArgs);
  check("socket receipt: replay answered, not re-run", replay.result.replay === true && replay.result.body.marked === tf.result.body.marked);
  const mismatch = await order("drive-tf-order-0001", "terraformMark", { mark: "mine", columns: tfArgs.columns });
  check("socket receipt: same id, different order refused 409", mismatch.result.status === 409, `${mismatch.result.status}`);
  // company class
  const march = await order("drive-march-order-01", "setMarch", { awakenedId, tileId: T(2, 0) });
  measure("socket march ack/result ms", `${march.ackMs}/${march.resultMs}`);
  check("socket company: march acked + landed", march.result.status === 200 && march.result.body.ok === true, JSON.stringify(march.result.body));
  // loot class (refusal still receipted + acked)
  const loot = await order("drive-loot-order-001", "claimPackDrop", { entryId: 999999 });
  check("socket loot: ack + receipted refusal", loot.ack.state === "received" && loot.result.status >= 400, `${loot.result.status} ${JSON.stringify(loot.result.body)}`);
  // outside the channel classes: refused, not run
  const outside = await order("drive-outside-ord-01", "adminSetEnergy", { ownerKey });
  check("socket: non-channel action refused on the socket", outside.result.status >= 400, `${outside.result.status}`);
  ws.close();
}
// HTTP door + receipts fallback standing
const httpTf = await call("terraformMark", { mark: "mine", columns: [{ tileId: T(-1, 0), i: -17, j: 0 }] }, token, "drive-http-order-001");
measure("http terraform ms", httpTf.ms);
check("http fallback: order door still lands terraform", httpTf.status === 200 && httpTf.data.marked >= 1, JSON.stringify(httpTf.data));
const statusRes = await fetch(`${BASE}/api/order-status?id=drive-http-order-001`, { headers: { "x-tender-token": token } });
const statusBody = await statusRes.json();
check("http fallback: receipt status ask answers done", statusBody.state === "done", JSON.stringify(statusBody.state));
const sse = await fetch(`${BASE}/api/movement-stream`, { headers: { "x-tender-token": token } });
check("sse fallback: movement stream door stands", sse.status === 200 && (sse.headers.get("content-type") ?? "").includes("text/event-stream"));
await sse.body?.cancel().catch(() => {});

// ── CLIENT PREDICTION (pure module, transpiled as shipped) ──
try {
  const src = readFileSync("client/src/orderPrediction.ts", "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  const tmp = join(tmpdir(), `orderPrediction-${Date.now()}.mjs`);
  writeFileSync(tmp, js);
  const pred = await import(tmp);
  const reg = new pred.OrderPrediction();
  reg.predictMark("7:17:0", "raise", "root", "ord-1");
  reg.predictMark("7:18:0", "raise", "root", "ord-1");
  check("prediction: tapped marks stand at once", reg.marks().length === 2);
  reg.reconcileMarks([{ key: "7:17:0", kind: "raise", element: "root" }]);
  check("prediction: server mark reconciles, unconfirmed mark holds", reg.marks().length === 1 && reg.marks()[0].key === "7:18:0");
  reg.rollbackOrder("ord-1");
  check("prediction: refusal rolls marks back", reg.marks().length === 0);
  reg.predictFigure("aw:5", { q: 0, r: 0 }, { q: 2, r: 0 }, 1000);
  const mid = reg.figureAt("aw:5", 3000);
  check("prediction: figure walks toward tapped ground", !!mid && mid.q > 0 && mid.q < 2, JSON.stringify(mid));
  reg.reconcileFigure("aw:5", { q: 1.9, r: 0 });
  check("prediction: streamed place reconciles the figure", reg.figureAt("aw:5", 4000) === null);
} catch (e) {
  check("prediction: module drives", false, String(e?.message ?? e));
}

h = await health();
measure("final health", JSON.stringify({ lag: h.eventLoopLagWorstMs, soil: h.soil, socketOrders: h.socketOrders, orders: h.orders }));
console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
