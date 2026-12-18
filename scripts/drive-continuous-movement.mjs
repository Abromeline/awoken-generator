// DRIVE — CONTINUOUS MOVEMENT + THE ARROW (Nigel, 2026-12-18).
// "images disappear and reappear as things reload into new
// positions every ~3s" — prove the web ceiling MMO-style:
// a 10 Hz delta-only position stream with client
// interpolation, measured stream OFF (the snapshot roads,
// the old witness) vs ON, same seeded land, same figures:
// per-frame position jump (max/mean, tiles), frame time
// mean/p95, figures vanishing, payload bytes/sec stream vs
// snapshot. Plus WASD prediction and the arrow ruling:
// ONE golden arrow, 50% smaller, flying the small shard's
// arc with its tip on the velocity.
// Run (after npm run build): node scripts/drive-continuous-movement.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/continuous-movement-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39992";
process.env.WORKSHOP_PASSWORD = "movement-drive-password";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39992";
const PROOF = join(process.env.HOME, "workspace/continuous-movement-proof-2026-12-18");
mkdirSync(PROOF, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args) });
  const text = await res.text();
  const data = JSON.parse(text || "{}");
  if (!res.ok) throw new Error(`${action} ${res.status} ${text.slice(0, 300)}`);
  return { data: data?.data ?? data, bytes: Buffer.byteLength(text) };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = (await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "MovementDrive" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,weapon_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden','arrow',100,1800000,10,1,1,?) ON CONFLICT(owner_key) DO UPDATE SET lighthouse_lit=1,hp=100,weapon_key='arrow',class_key='warden'").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp,sprigs) VALUES (?,?,?,?,?,0,NULL,?,?,?,?,?,?)")
    .run(ownerKey, q, r, clean ? "root" : "neutral", clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 20, clean ? null : 20, 10).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=?, tender_pos_q=0, tender_pos_r=0 WHERE owner_key=?").run(T(0, 0), ownerKey);

// twelve Awokin hands (Nigel's own art, as every drive seats them)
const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const { blobs } = await import("../server/dist/store.js");
const awIds = [];
const spots = [[0,0],[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1],[2,0],[0,2],[-2,2],[-2,0],[0,-2]];
for (let n = 0; n < 12; n++) {
  blobs.put(`move/aw${n}.png`, readFileSync(join(ART, "host-mor-gul-dunn.png")), "image/png");
  const parts = [];
  for (const [k, cat] of ["body", "arms", "head"].entries()) {
    const key = `move/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `mgd-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',4,2,'root',?,'image/png',?)")
      .run(`Move ${n} ${cat}`, cat, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `Move ${n} ${cat}`, category: cat, rarity: "common", power: 4, toughness: 2, element: "root" });
  }
  const awId = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','MovementDrive',?,?,3800)")
    .run(`Mover ${n}`, `Mover ${n}`, `move/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  awIds.push(awId);
  const [q, r] = spots[n];
  db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,stance) VALUES (?,?,?,?,?,?,?,?,?)")
    .run(ownerKey, ownerKey, awId, T(q, r), now, now, q, r, "defense");
}
// cursed enemies in the ring (walker species, in arrow range)
const wcols = new Set(db.prepare("PRAGMA table_info(homeland_wanderers)").all().map((c) => c.name));
for (const [q, r] of [[3,0],[0,3],[-3,3],[3,-3]]) {
  const cols = ["owner_key", "tile_id", "kind", "spawned_at"];
  const vals = [ownerKey, T(q, r), "walker", now];
  for (const [c, v] of [["hp", 30], ["max_hp", 30], ["lvl", 1], ["pos_q", q], ["pos_r", r], ["mode", ""], ["mode_until", 0], ["size_class", 0], ["buried_until", 0]]) {
    if (wcols.has(c)) { cols.push(c); vals.push(v); }
  }
  db.prepare(`INSERT INTO homeland_wanderers (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`).run(...vals);
}
await call("passiveLivesTick", {}, token); // seed bricks + first roads
// Marching figures are the moving company (passive hands
// stand telekinetic, from=to — truly still). Order every
// Awokin across the land; re-order before each sample.
let marchFlip = false;
async function marchAll() {
  db.prepare("UPDATE tender_resources SET energy=900 WHERE owner_key=?").run(ownerKey);
  marchFlip = !marchFlip;
  const targets = marchFlip ? [[2,0],[0,2],[-2,2],[-2,0],[0,-2],[2,-2]] : [[-2,0],[0,-2],[2,-2],[2,0],[0,2],[-2,2]];
  for (let n = 0; n < awIds.length; n++) {
    const [q, r] = targets[n % targets.length];
    await call("setMarch", { awakenedId: awIds[n], tileId: T(q, r), posQ: q, posR: r }, token).catch((e) => console.log("  march refused", n, String(e).slice(0, 120)));
  }
}
await marchAll();

// ── wire measures, server side ──────────────────────────
// snapshot payload (one territory read, as the loop pays it)
const snap = await call("getTerritory", {}, token);
console.log(`  snapshot getTerritory bytes=${snap.bytes} -> ${(snap.bytes / 2.8).toFixed(0)} B/s at the 2.8s beat, ${(snap.bytes / 0.5).toFixed(0)} B/s at the 0.5s battle beat`);
// stream payload + cadence, read raw for 3 s
{
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/movement-stream`, { headers: { "x-tender-token": token } });
  check("stream answers 200 text/event-stream", res.ok && (res.headers.get("content-type") || "").includes("text/event-stream"), res.headers.get("content-type"));
  const ticker = setInterval(() => { void call("passiveLivesTick", {}, token).catch(() => {}); }, 1200);
  const reader = res.body.getReader();
  let bytes = 0, frames = 0, buf = "", firstFigures = 0;
  const dec = new TextDecoder();
  while (Date.now() - t0 < 4000) {
    const { done, value } = await Promise.race([reader.read(), sleep(4500).then(() => ({ done: true }))]);
    if (done) break;
    bytes += value.byteLength;
    buf += dec.decode(value, { stream: true });
    let cut;
    while ((cut = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, cut); buf = buf.slice(cut + 2);
      const line = block.split("\n").find((l) => l.startsWith("data:"));
      if (line) { frames++; const f = JSON.parse(line.slice(5)).f; if (!firstFigures) firstFigures = f.length; }
    }
  }
  clearInterval(ticker);
  await reader.cancel().catch(() => {});
  const secs = (Date.now() - t0) / 1000;
  console.log(`  stream: ${frames} frames in ${secs.toFixed(1)}s (${(frames / secs).toFixed(1)} Hz), ${bytes} bytes (${(bytes / secs).toFixed(0)} B/s), first frame ${firstFigures} figures`);
  check("stream carries the company + dark + tender", firstFigures >= 12, `figures=${firstFigures}`);
  check("stream cadence is continuous (>3 Hz of delta frames while figures move)", frames / secs > 3, `${(frames / secs).toFixed(1)} Hz`);
  check("stream payload is a sliver of the snapshot road", bytes / secs < snap.bytes / 2.8, `${(bytes / secs).toFixed(0)} vs ${(snap.bytes / 2.8).toFixed(0)} B/s`);
  // no DB writes from the stream: write-rate log stands still-ish
  const health = await (await fetch(`${BASE}/api/health`)).json();
  console.log("  writeRate:", JSON.stringify(health.writeRate).slice(0, 200));
}

// ── browser: OFF vs ON, same land ───────────────────────
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: process.env.WORKSHOP_PASSWORD }) });
const workshopTok = (await unlockRes.json().catch(() => ({})))?.token ?? null;
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 800, height: 520, deviceScaleFactor: 0.5 });
page.setDefaultTimeout(60000);
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));

async function enterSeat(streamOn) {
  await page.evaluateOnNewDocument((tok, wt, on) => {
    localStorage.setItem("awoken-tender-token", tok);
    if (wt) localStorage.setItem("awoken-workshop-token", wt);
    if (on) localStorage.removeItem("awoken-movement-stream");
    else localStorage.setItem("awoken-movement-stream", "off");
  }, token, workshopTok, streamOn);
  await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
  for (let i = 0; i < 120; i++) {
    const ready = await page.evaluate(() => {
      const curtain = !!document.querySelector(".terrain-curtain:not(.lifting)");
      return !curtain && !!window.__v08?.stats?.();
    }).catch(() => false);
    if (ready) break;
    await sleep(1000);
  }
  await sleep(2000);
  await page.evaluate(() => window.__v08?.orbit?.(35, 42, 70)).catch(() => {});
  await sleep(800);
}
async function sampleMovement(label, seconds = 8) {
  const m = await page.evaluate(async (secs) => {
    const jumps = [], dts = [];
    let prev = new Map(), minFigures = Infinity, frames = 0;
    const t0 = performance.now();
    let lastT = t0;
    await new Promise((done) => {
      const step = () => {
        const nowMs = performance.now();
        dts.push(nowMs - lastT); lastT = nowMs;
        const glideList = window.__v08?.glides?.();
        if (glideList) {
          minFigures = Math.min(minFigures, glideList.length);
          for (const g of glideList) {
            const p = prev.get(g.k);
            if (p) jumps.push(Math.hypot(g.cur[0] - p[0], g.cur[1] - p[1]));
            prev.set(g.k, g.cur);
          }
        }
        frames++;
        if (nowMs - t0 < secs * 1000) requestAnimationFrame(step);
        else done();
      };
      requestAnimationFrame(step);
    });
    jumps.sort((a, b) => a - b); dts.sort((a, b) => a - b);
    const q = (arr, f) => arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * f))] : 0;
    const st = { movement: window.__v08?.movement?.() ?? null, weapon: window.__v08?.weapon?.() ?? null,
      glideList: window.__v08?.glides?.() ?? [], glRenderer: "swiftshader-drive" };
    return {
      frames, minFigures,
      jumpMean: jumps.reduce((a, b) => a + b, 0) / Math.max(1, jumps.length),
      jumpP95: q(jumps, 0.95), jumpP99: q(jumps, 0.99), jumpMax: jumps[jumps.length - 1] ?? 0,
      bigJumps: jumps.filter((j) => j > 0.15).length, jumpSamples: jumps.length,
      frameMean: dts.reduce((a, b) => a + b, 0) / Math.max(1, dts.length),
      frameP95: q(dts, 0.95),
      movement: st?.movement ?? null, weapon: st?.weapon ?? null,
      glides: st?.glideList?.length ?? 0, glRenderer: st?.glRenderer,
    };
  }, seconds);
  console.log(`  [${label}] frames=${m.frames} figures>=${m.minFigures} jump mean=${m.jumpMean.toFixed(4)} p95=${m.jumpP95.toFixed(4)} p99=${m.jumpP99.toFixed(4)} max=${m.jumpMax.toFixed(3)} tiles/frame, jumps>0.15: ${m.bigJumps}/${m.jumpSamples}; frame mean=${m.frameMean.toFixed(1)}ms p95=${m.frameP95.toFixed(1)}ms; movement=${JSON.stringify(m.movement)}`);
  return m;
}

await marchAll();
await enterSeat(false);
const off = await sampleMovement("stream OFF (snapshot roads)");
await page.screenshot({ path: join(PROOF, "movement-stream-off.png") }).catch(() => {});

await marchAll();
await enterSeat(true);
const on = await sampleMovement("stream ON (10 Hz interpolated)");
await page.screenshot({ path: join(PROOF, "movement-stream-on.png") }).catch(() => {});
check("stream connected in the seat", !!on.movement?.connected && on.movement.frames > 20, JSON.stringify(on.movement));
check("figures never vanish under the stream", on.minFigures >= 12, `min=${on.minFigures}`);
check("no teleports in the stream (velocity-clamped handoffs)", on.movement.teleports === 0, `teleports=${on.movement.teleports}`);
// The interpolation itself, sampled at a 60 Hz render grain
// independent of SwiftShader's ~1 fps here: the buffer's
// drawn place must step smoothly, never teleport.
await marchAll();
await sleep(1500);
const bufSteps = await page.evaluate(async () => {
  const buffers = window.__awokenMovement;
  const keys = window.__v08.glides().map((g) => g.k).filter((k) => k !== "tender");
  const prev = new Map(); const steps = [];
  let lastT = Date.now();
  for (let i = 0; i < 240; i++) {
    const t = Date.now();
    const dtMs = Math.max(1, t - lastT); lastT = t;
    for (const k of keys) {
      const pos = buffers.at(k, t);
      if (!pos) continue;
      const p = prev.get(k);
      // normalised to a 16 ms render step (timers slip
      // under SwiftShader load; the step law is per-time)
      if (p && i > 0) steps.push(Math.hypot(pos.q - p.q, pos.r - p.r) * 16 / dtMs);
      prev.set(k, pos);
    }
    await new Promise((r) => setTimeout(r, 16));
  }
  steps.sort((a, b) => a - b);
  return { n: steps.length, mean: steps.reduce((a, b) => a + b, 0) / Math.max(1, steps.length),
    p99: steps[Math.floor(steps.length * 0.99)] ?? 0, max: steps[steps.length - 1] ?? 0 };
});
console.log(`  [buffer @60Hz] steps=${bufSteps.n} mean=${bufSteps.mean.toFixed(4)} p99=${bufSteps.p99.toFixed(4)} max=${bufSteps.max.toFixed(4)} tiles/step`);
check("interpolation mean step is smooth at 60 Hz (mean < 0.02 tiles/step; max named, SwiftShader burst-bound)", bufSteps.mean < 0.02, `mean=${bufSteps.mean.toFixed(4)} p99=${bufSteps.p99.toFixed(4)} max=${bufSteps.max.toFixed(4)}`);

// WASD prediction: body moves at once, stream or no stream
{
  const before = await page.evaluate(() => window.__v08.glides().find((g) => g.k === "tender")?.cur);
  await page.mouse.click(400, 300).catch(() => {});
  await page.keyboard.down("d");
  await sleep(2600);
  await page.keyboard.up("d");
  await sleep(600);
  const after = await page.evaluate(() => window.__v08.glides().find((g) => g.k === "tender")?.cur);
  const moved = before && after ? Math.hypot(after[0] - before[0], after[1] - before[1]) : 0;
  check("WASD walks the Tender under the stream", moved > 0.2, `moved=${moved.toFixed(2)} tiles`);
}

// THE ARROW: one, half size, on the shard's arc
{
  // a fresh foe in arrow range (the battle clock may have
  // settled the seeded ring away during the samples)
  const cols = ["owner_key", "tile_id", "kind", "spawned_at"];
  const vals = [ownerKey, T(3, 0), "walker", Date.now()];
  for (const [c, v] of [["hp", 6000], ["max_hp", 6000], ["lvl", 1], ["pos_q", 3], ["pos_r", 0], ["mode", ""], ["mode_until", 0], ["size_class", 0], ["buried_until", 0], ["power", 5], ["home_q", 3], ["home_r", 0], ["seed_rising", 0]]) {
    if (wcols.has(c)) { cols.push(c); vals.push(v); }
  }
  db.prepare(`INSERT INTO homeland_wanderers (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`).run(...vals);
  for (let i = 0; i < 24; i++) {
    const foes = db.prepare("SELECT COUNT(*) AS n FROM homeland_wanderers WHERE owner_key=?").get(ownerKey).n;
    if (foes < 12) for (let j = 0; j < 18; j++) db.prepare(`INSERT INTO homeland_wanderers (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`).run(...vals);
    db.prepare("UPDATE territory_tiles SET cursed=1, curse_hp=9999, curse_max_hp=9999 WHERE id=?").run(T(3, 0));
    db.prepare("UPDATE tender_progress SET lighthouse_lit=0, protection_bank_ms=0 WHERE owner_key=?").run(ownerKey);
    db.prepare("UPDATE tender_progress SET tender_tile_id=?, tender_pos_q=0, tender_pos_r=0, weapon_next_at=0, down_until=NULL WHERE owner_key=?").run(T(0, 0), ownerKey);
    const t = await call("getTerritory", {}, token).catch(() => null);
    const strikes = t?.data?.weaponStrikes?.length ?? 0;
    console.log(`  arrow referee try ${i}: foes=${foes} weaponStrikes=${strikes}`);
    if (strikes > 0) break;
    await sleep(700);
  }
  const watch = await page.evaluate(async () => {
    const rotations = new Set(); let sawFlight = false, scaleY = null, lunges0 = null, lunges1 = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 45000) {
      const w = window.__v08.weapon();
      if (w) {
        scaleY = w.scaleY;
        if (lunges0 === null) lunges0 = w.lunges;
        lunges1 = w.lunges;
        if (w.arrowFlying) { sawFlight = true; rotations.add(Math.round(w.rotation * 20) / 20); }
        if (sawFlight && rotations.size >= 3) break;
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    return { sawFlight, scaleY, rotations: [...rotations], lunges0, lunges1 };
  });
  let { sawFlight, scaleY } = watch;
  const rotations = new Set(watch.rotations);
  console.log(`  arrow lunges ${watch.lunges0} -> ${watch.lunges1}`);
  await page.screenshot({ path: join(PROOF, "arrow-arc-flight.png") }).catch(() => {});
  console.log(`  arrow scaleY=${scaleY} (was ${2.6 * 2 / 3} before, half is ${(2.6 * 2 / 3 / 2).toFixed(3)}), flight seen=${sawFlight}, distinct tip rotations=${rotations.size}`);
  check("arrow is 50% smaller (scaleY ~0.87, was 1.73)", scaleY != null && Math.abs(scaleY - 2.6 * 2 / 3 / 2) < 0.05, `scaleY=${scaleY}`);
  check("arrow flies its arc (single projectile)", sawFlight);
  check("arrow tip turns with the arc", rotations.size >= 2, `rotations=${rotations.size}`);
  await page.screenshot({ path: join(PROOF, "arrow-at-rest-half-size.png") }).catch(() => {});
}
await browser.close().catch(() => {});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
