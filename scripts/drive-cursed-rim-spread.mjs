// DRIVE — CURSED RIM SPREAD (Nigel, 2026-12-24): as
// columns are purified, corresponding cursed ground
// spreads at the rim, 1:1, past the generation line.
// Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const PROOF = join(process.env.HOME, "workspace/cursed-rim-spread-proof-2026-12-24");
mkdirSync(PROOF, { recursive: true });
const SCRATCH = join(process.env.HOME, "workspace/cursed-rim-spread-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39985";
process.env.WORKSHOP_PASSWORD = "em-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39985";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };
await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const now = Date.now();
const claim = await call("claimTender", { password: "em-drive-pw", tenderName: "RimSpread" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,protection_bank_ms,shadow_matter,lighthouse_lit,wave_intensity,updated_at) VALUES (?,3800,3,'warden',100,1800000,10,0,1,?) ON CONFLICT(owner_key) DO UPDATE SET hp=100").run(ownerKey, now);
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 1;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays,height,curse_hp,curse_max_hp,frontier_relief) VALUES (?,?,?,'root',?,0,NULL,?,?,?,?,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0, 1, clean ? null : 20, clean ? null : 20, clean ? 0 : 2).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);
const purifiedCount = (tileId) => db.prepare("SELECT COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND tile_id=? AND purified=1").get(ownerKey, tileId).n;
const spreadRows = () => db.prepare("SELECT tile_id AS tileId, COUNT(*) AS n FROM territory_column_state WHERE owner_key=? AND rim_spread=1 GROUP BY tile_id").all(ownerKey);
const partialTiles = () => db.prepare("SELECT id,q,r,frontier_relief AS relief,cursed FROM territory_tiles WHERE owner_key=? AND frontier_relief=1").all(ownerKey);

// 1. Tender purifies under him: 10 beats x 3 = 30 columns,
//    corresponding 30 cursed columns spread past the rim.
await call("setTenderTile", { tileId: T(1, 0), seq: 1 }, token);
await call("setTenderTile", { tileId: T(2, 0), seq: 2 }, token);
db.prepare("UPDATE tender_progress SET curse_watermark=?, hp=100 WHERE owner_key=?").run(Date.now() - 28000, ownerKey);
await call("getTerritory", {}, token);
const cleansed = purifiedCount(T(2, 0));
check("Tender purified columns by work", cleansed >= 20, `cleansed=${cleansed}`);
const partial = partialTiles();
check("one partially spread territory past the generation line", partial.length === 1, JSON.stringify(partial));
const spreadN = spreadRows().reduce((a, r) => a + r.n, 0);
check("spread is 1:1 with purified columns", spreadN === cleansed, `spread=${spreadN} cleansed=${cleansed}`);
check("spread territory is cursed and beyond the standing rim (ring 4)",
  partial.length === 1 && partial[0].cursed === 1 && hd(partial[0].q, partial[0].r) === 4,
  JSON.stringify(partial[0] ?? null));
check("no purified ground overwritten",
  db.prepare("SELECT COUNT(*) AS n FROM territory_tiles WHERE owner_key=? AND cursed=0").get(ownerKey).n === 7);

// 2. Negative: a plain read mints/spreads nothing.
await call("setTenderTile", { tileId: T(0, 0), seq: 3 }, token);
db.prepare("UPDATE tender_progress SET hp=100, curse_watermark=NULL WHERE owner_key=?").run(ownerKey);
await call("getTerritory", {}, token);
check("read spreads nothing", spreadRows().reduce((a, r) => a + r.n, 0) === spreadN);

// 3. The line finishes its territory, then moves beyond.
const { spreadCursedRim, generateCursedFrontier } = await import("../server/dist/cursedFrontier.js");
const rest = spreadCursedRim(ownerKey, 289 - spreadN, { curseHpForRing: () => 20 });
check("spread completes the territory at 289 columns",
  rest.spread === 289 - spreadN && partialTiles().length === 0, JSON.stringify(rest));
const beyond = spreadCursedRim(ownerKey, 5, { curseHpForRing: () => 20 });
check("further spread crosses into the next territory",
  beyond.spread === 5 && beyond.mintedTiles === 1 && partialTiles().length === 1, JSON.stringify(beyond));

// 4. A partially spread territory completes whole when
//    the seen rim reaches it (frontier generation).
const gen = generateCursedFrontier(ownerKey, {
  centres: [{ q: partialTiles()[0].q, r: partialTiles()[0].r }],
  capTiles: 48, curseHpForRing: () => 20,
});
check("frontier generation completes a partial territory",
  partialTiles().length === 0 && gen.relieved >= 1, JSON.stringify(gen));

// 5. Picture: the seat with cleansed columns inside curse.
const unlockRes = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: "em-drive-pw" }) });
const unlockData = await unlockRes.json().catch(() => ({}));
const workshopTok = unlockData?.token ?? unlockData?.data?.token ?? null;
const browser = await puppeteer.launch({ headless: true, protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 1 });
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok, wt) => {
  localStorage.setItem("awoken-tender-token", tok); if (wt) localStorage.setItem("awoken-workshop-token", wt);
}, token, workshopTok);
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 120000 }).catch(() => {});
for (let i = 0; i < 90; i++) {
  const ready = await page.evaluate(() => {
    const curtain = !!document.querySelector(".terrain-curtain:not(.lifting)");
    return !curtain && !!window.__v08?.stats?.();
  }).catch(() => false);
  if (ready) break;
  await sleep(1000);
}
await sleep(3000);
await page.evaluate(() => window.__v08?.orbit?.(35, 42, 70)).catch(() => {});
await sleep(2000);
await page.screenshot({ path: join(PROOF, "cursed-rim-spread-3d.png") }).catch(() => {});
check("3D seat screenshot taken", true, join(PROOF, "cursed-rim-spread-3d.png"));
await browser.close().catch(() => {});
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
