// drive-beacon-stays-lit — Nigel, 2026-12-23: beacons
// were going out; the same day he ruled "remove the dark
// matter cost from keeping beacons lit until we
// rebalance the system." This drive proves, real server:
//   §A lighting with bank but NO Shadow Matter LIGHTS —
//      no refusal, nothing drinks.
//   §B the battle view's remaining burn is the banked
//      minutes alone, whatever the hoard holds.
//   §C the beacon lights and stays lit across a long
//      absence, burning nothing away (offline-held law),
//      hoard untouched.
//   §D the burn line stands beside the switch on both
//      faces and names banked minutes, never Shadow
//      Matter (source pins).
// Run after `npm run build`.
import { readFileSync, mkdtempSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-beacon-lit-"));
process.env.PORT = "39973";
const PW = "beacon-lit-drive-password";
process.env.WORKSHOP_PASSWORD = PW;
delete process.env.DISCORD_CLIENT_ID;
delete process.env.DISCORD_CLIENT_SECRET;
delete process.env.RESEND_API_KEY;
process.chdir(root);
const BASE = "http://127.0.0.1:39973";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => { if (cond) { pass++; console.log("  ok -", name); } else { fail++; console.log("  FAIL -", name, extra); } };

await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST", headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) }, body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
const c = (await call("claimTender", { password: PW, tenderName: "Beacon Keeper" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(c.tender.code).id;
const ownerKey = `tender:${tenderId}`;
db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, updated_at) VALUES (?, 3800, 0, ?) ON CONFLICT(owner_key) DO UPDATE SET total_exp = 3800").run(ownerKey, Date.now());
db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 5000, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 5000").run(ownerKey, Date.now());
for (const name of ["Lamp One", "Lamp Two", "Lamp Three"]) {
  const nowT = Date.now(); const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const pid = Number(db.prepare("INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', 3, 3, 'root', ?, 'image/png', ?)").run(`${name} ${cat}`, cat, `beacon/${name}-${cat}.png`, nowT).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${name} ${cat}`, category: cat, rarity: "common", power: 3, toughness: 3, element: "root" });
  }
  db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', 'Beacon Keeper', ?, ?)").run(name, name, `beacon/${name}.png`, JSON.stringify(parts), ownerKey, nowT);
}
await call("chooseClass", { classKey: "warden" }, c.token);
db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, created_at) VALUES (?, 0, 0, 'root', 0, ?)").run(ownerKey, Date.now());
await call("getTerritory", {}, c.token);
const prog = () => db.prepare("SELECT * FROM tender_progress WHERE owner_key = ?").get(ownerKey);

console.log("§A empty Shadow Matter hoard — lights anyway, no dark matter cost");
db.prepare("UPDATE tender_progress SET protection_bank_ms = 3600000, shadow_matter = 0, lighthouse_lit = 0 WHERE owner_key = ?").run(ownerKey);
{
  const r = await call("setLighthouse", { lit: true }, c.token);
  ok("lighting accepted on an empty hoard", r.status === 200 && r.data.battle?.lighthouseLit === true, `${r.status} ${JSON.stringify(r.data)}`);
  ok("the switch stands lit", prog().lighthouse_lit === 1);
  ok("burn is the full banked hour", r.data.battle?.beaconBurnMs === 3600000, JSON.stringify(r.data.battle));
  await call("setLighthouse", { lit: false }, c.token);
}

console.log("§B remaining burn is the banked minutes alone");
{
  // Bank 60 min, hoard 5: the hoard does not shorten the burn.
  db.prepare("UPDATE tender_progress SET protection_bank_ms = 3600000, shadow_matter = 5 WHERE owner_key = ?").run(ownerKey);
  const t = (await call("getTerritory", {}, c.token)).data;
  ok("burn = 60 min (bank alone, hoard ignored)", t.battle?.beaconBurnMs === 60 * 60000, JSON.stringify(t.battle));
  ok("limit named bank", t.battle?.beaconBurnLimit === "bank", JSON.stringify(t.battle));
  // Bank 10 min, hoard plenty: still the bank.
  db.prepare("UPDATE tender_progress SET protection_bank_ms = 600000, shadow_matter = 50 WHERE owner_key = ?").run(ownerKey);
  const t2 = (await call("getTerritory", {}, c.token)).data;
  ok("burn = 10 min (bank-bound)", t2.battle?.beaconBurnMs === 600000, JSON.stringify(t2.battle));
  ok("limit named bank", t2.battle?.beaconBurnLimit === "bank", JSON.stringify(t2.battle));
}

console.log("§C lights, absence burns nothing, stays lit, hoard untouched");
{
  db.prepare("UPDATE tender_progress SET protection_bank_ms = 3600000, shadow_matter = 10 WHERE owner_key = ?").run(ownerKey);
  const r = await call("setLighthouse", { lit: true }, c.token);
  ok("lights", r.status === 200 && r.data.battle?.lighthouseLit === true, JSON.stringify(r.data));
  ok("answer carries burn (60 min bank)", r.data.battle?.beaconBurnMs === 60 * 60000, JSON.stringify(r.data.battle));
  const before = prog();
  db.prepare("UPDATE tender_progress SET lighthouse_settled_at = ? WHERE owner_key = ?").run(Date.now() - 60 * 60000, ownerKey);
  await call("getTerritory", {}, c.token);
  const after = prog();
  ok("hour absence burned no Shadow Matter (beyond the present breath before it)", before.shadow_matter - after.shadow_matter < 0.01, `${before.shadow_matter} -> ${after.shadow_matter}`);
  ok("hour absence burned no bank (beyond the present breath before it)", before.protection_bank_ms - after.protection_bank_ms < 5000, `${before.protection_bank_ms} -> ${after.protection_bank_ms}`);
  ok("still lit after absence", after.lighthouse_lit === 1);
}

console.log("§D burn line beside the switch, both faces");
{
  const app = readFileSync("client/src/App.tsx", "utf8");
  const seat = readFileSync("client/src/VoxelSeat.tsx", "utf8");
  const api = readFileSync("client/src/api.ts", "utf8");
  ok("flat face shows burn line", app.includes("beaconBurnLine(patrolTerritoryQ.data.battle)"));
  ok("3D seat shows burn line", seat.includes("beaconBurnLine(beaconBattle)"));
  ok("line names banked minutes, never Shadow Matter", api.includes("banked minutes") && !api.includes("Shadow Matter ends first") && !api.includes("Shadow Matter stands empty"));
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
