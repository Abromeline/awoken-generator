// drive-erosion-towers — Nigel, 2026-12-15 screenshot:
// tall towers built, erosion not controlling thickness.
// Old law shed only above EVERY neighbour, so clustered
// towers mutually supported; mountain whim always topped
// the tallest column. Now slope law vs lowest neighbour +
// supported building. Server drive, scratch DB.
// Run (after npm run build:server): node scripts/drive-erosion-towers.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-erosion-"));
process.env.PORT = "39996";
process.env.WORKSHOP_PASSWORD = process.env.WORKSHOP_PASSWORD || "erosion-drive";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39996";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`  ${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); };
await import("../server/dist/index.js");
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Erosion Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,200,?) ON CONFLICT(owner_key) DO UPDATE SET energy=200").run(ownerKey, now);
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) {
  if (hd(q, r) > 2) continue;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,spark,building,created_at,sealed_trays) VALUES (?,?,?,'stone',0,0,NULL,?,1)").run(ownerKey, q, r, now).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,updated_at,tender_tile_id) VALUES (?,3800,3,'warden',100,?,?) ON CONFLICT(owner_key) DO UPDATE SET tender_tile_id=excluded.tender_tile_id").run(ownerKey, now, T(0,0));
const insCol = db.prepare(`INSERT INTO territory_column_state (owner_key,tile_id,col_i,col_j,offset_cubes,bottom_offset,terraform_mark,terraform_order) VALUES (?,?,?,?,?,0,NULL,NULL)`);
// Clustered tower on (1,0): centre 14, ring 12 — old law: mutually supported, stands forever.
insCol.run(ownerKey, T(1,0), 17, 0, 14);
for (const [di,dj] of [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]]) insCol.run(ownerKey, T(1,0), 17+di, dj, 12);
// Lone spire on (2,0) centre 15.
insCol.run(ownerKey, T(2,0), 34, 0, 15);
// Bastion stack exempt.
insCol.run(ownerKey, T(0,0), 0, 0, 9);
const offsets = () => db.prepare("SELECT tile_id,col_i,col_j,offset_cubes o FROM territory_column_state WHERE owner_key=?").all(ownerKey);
const maxOff = (tile) => Math.max(0, ...offsets().filter(c=>c.tile_id===tile).map(c=>c.o));
const sumOff = () => offsets().reduce((a,c)=>a+c.o,0);
const brickTotal = () => db.prepare("SELECT COUNT(*) n FROM brick_entities WHERE owner_key=?").get(ownerKey).n;
const before = { tower: maxOff(T(1,0)), spire: maxOff(T(2,0)), bastion: maxOff(T(0,0)), sum: sumOff() };
console.log("before", before);
for (let k=0;k<4;k++){ await call("passiveLivesTick",{},token); await sleep(200); }
const after = { tower: maxOff(T(1,0)), spire: maxOff(T(2,0)), bastion: maxOff(T(0,0)), sum: sumOff(), bricks: brickTotal() };
console.log("after", after);
// Max step between neighbouring stored columns (slope check on tower tile ring vs outside 0)
check("clustered tower shed to slope (14 -> <=8, base widened)", after.tower <= 8, `tower max ${before.tower}->${after.tower}`);
check("lone spire shed (15 -> <=5)", after.spire <= 5, `spire ${before.spire}->${after.spire}`);
check("bastion exempt (9 stands)", after.bastion === 9);
check("offset sum conserved (matter slides, never vanishes)", after.sum === before.sum, `${before.sum}->${after.sum}`);
// Stability: more ticks, no oscillation/fight loop (sum + max steady)
for (let k=0;k<3;k++){ await call("passiveLivesTick",{},token); await sleep(200); }
const stable = { tower: maxOff(T(1,0)), sum: sumOff() };
check("stable after settling (no fight loop)", stable.sum === after.sum && stable.tower <= after.tower, JSON.stringify(stable));
const proof = join(process.env.HOME, "workspace/erosion-towers-proof-2026-12-15");
mkdirSync(proof, { recursive: true });
writeFileSync(join(proof, "drive-results.json"), JSON.stringify({ before, after, stable, pass, fail }, null, 2));
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
