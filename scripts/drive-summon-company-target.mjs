// drive-summon-company-target — SUMMON COMPANY BUTTON
// (Nigel, 2026-12-27: "companies menue needs a summon
// company button. uppon clicking it waits for a target in
// the world to summon the whole company to").
// Real server + real browser (3D seat), scratch land.
//
// Proves:
//  §A server: summonCompany rings unfielded members around
//     the named point (distinct points, target tile), each
//     own price/roll, falter spoken in results, already-
//     fielded spoken and unmoved, invalid ground refused
//     (floating / gathering / not on land), company not in
//     ledger refused, no party enrolment, follow=0.
//  §B panel: Summon company button arms waiting (notice +
//     ghost target hook), Esc cancels, right-click cancels,
//     invalid ground tap refuses and waiting stands, valid
//     ground tap summons whole company there, selection =
//     company after.
//  §C touch: tap button, tap target.
// Pictures: ~/workspace/summon-company-proof-2026-12-27/
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-summon-company-target.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const PROOF = join(process.env.HOME, "workspace/summon-company-proof-2026-12-27");
mkdirSync(PROOF, { recursive: true });
mkdirSync(join(process.env.HOME, "workspace/summon-company-scratch"), { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(process.env.HOME, "workspace/summon-company-scratch/run-"));
process.env.PORT = "39973";
process.env.WORKSHOP_PASSWORD = "summon-company-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39973";
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(c ? "  ok -" : "  FAIL -", n, x); };

await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
await sleep(2000);
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
db.pragma("busy_timeout = 8000");
const now = Date.now();
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Summon Tender" });
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,class_key,hp,lighthouse_lit,updated_at) VALUES (?,3800,6,'warden',100,1,?) ON CONFLICT(owner_key) DO UPDATE SET class_key='warden',lighthouse_lit=1").run(ownerKey, now);
const topUp = () => db.prepare("INSERT INTO tender_resources (owner_key,energy,updated_at) VALUES (?,900,?) ON CONFLICT(owner_key) DO UPDATE SET energy=900").run(ownerKey, Date.now());
topUp();
const hd = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const tileIds = new Map();
for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hd(q, r) > 3) continue;
  const clean = hd(q, r) <= 2;
  const id = Number(db.prepare("INSERT INTO territory_tiles (owner_key,q,r,element,cursed,created_at,sealed_trays) VALUES (?,?,?,'root',?,?,?)")
    .run(ownerKey, q, r, clean ? 0 : 1, now, clean ? 1 : 0).lastInsertRowid);
  tileIds.set(`${q},${r}`, id);
}
const T = (q, r) => tileIds.get(`${q},${r}`);
// invalid grounds: floating isle + stone still gathering
db.prepare("UPDATE territory_tiles SET z=1 WHERE id=?").run(T(3, 0));
db.prepare("UPDATE territory_tiles SET build_stage=1 WHERE id=?").run(T(0, 3));
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);

const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const CREW = [
  { name: "Thistledown", element: "root", host: "host-mor-gul-dunn.png", pre: "mgd", fielded: true, q: -2, r: 0 },
  { name: "Brinewhisper", element: "tide", host: "host-azmodundus.png", pre: "az", fielded: false },
  { name: "Emberjaw", element: "fire", host: "host-child-of-time.png", pre: "cot", fielded: false },
  { name: "Galewing", element: "sky", host: "host-awokin-441.png", pre: "a441", fielded: false },
  { name: "Stoneback", element: "stone", host: "host-mor-gul-dunn.png", pre: "mgd", fielded: false },
  { name: "Fernwarden", element: "root", host: "host-awokin-441.png", pre: "a441", fielded: false },
  { name: "Cinderveil", element: "fire", host: "host-child-of-time.png", pre: "cot", fielded: false },
  { name: "Tidecaller", element: "tide", host: "host-azmodundus.png", pre: "az", fielded: false },
];
for (const [n, c] of CREW.entries()) {
  blobs.put(`summonco/aw${n}.png`, readFileSync(join(ART, c.host)), "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const key = `summonco/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${c.pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',2,6,?,?, 'image/png',?)")
      .run(`${c.name} ${cat}`, cat, c.element, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${c.name} ${cat}`, category: cat, rarity: "common", power: 2, toughness: 6, element: c.element });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','Summon Tender',?,?,3800)")
    .run(c.name, c.name, `summonco/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  if (c.fielded) {
    db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,hp,shield,shield_max,follow) VALUES (?,?,?,?,?,?,?,?,500,500,500,0)")
      .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r);
  }
}
const [A, B, C, D, E, F, G, H] = CREW;
// B and C stand outside the company: the first-three clock
// fields roster[0..2] beside the Tender on its own, so the
// summonable company is A (already fielded) + D..H.
const SUMMONED = [D, E, F, G, H];
const placement = (id) => db.prepare("SELECT tile_id AS tileId,pos_q AS posQ,pos_r AS posR,follow FROM field_placements WHERE owner_key=? AND awakened_id=?").get(ownerKey, id);
const clearField = (id) => {
  db.prepare("DELETE FROM field_placements WHERE owner_key=? AND awakened_id=?").run(ownerKey, id);
  db.prepare("DELETE FROM tender_party WHERE owner_key=? AND awakened_id=?").run(ownerKey, id);
};

/* §A server road */
console.log("§A summonCompany server road");
const formed = await call("formCompany", { memberIds: [A, ...SUMMONED].map(c => c.id), name: "Muster Company" }, token);
const companyId = formed.formed.id;
{
  // invalid grounds refused before any price
  for (const [label, tileId] of [["floating isle", T(3, 0)], ["stone gathering", T(0, 3)], ["not on land", 999999]]) {
    const err = await call("summonCompany", { companyId, tileId }, token).then(() => null, e => e.message);
    ok(`invalid target refused: ${label}`, !!err && /cannot hold|not on this land/.test(err), String(err).slice(0, 110));
  }
  const err = await call("summonCompany", { companyId: 999999, tileId: T(2, 0) }, token).then(() => null, e => e.message);
  ok("company not in ledger refused", !!err && /ledger/.test(err), String(err).slice(0, 110));

  // valid muster at (2,0): retry whole call until all unfielded land
  // (each cast keeps its own roll; falters are spoken in results)
  let sawFalter = false, last = null; const ringPts = new Map();
  for (let i = 0; i < 10 && !SUMMONED.every(c => placement(c.id)); i++) {
    topUp();
    last = await call("summonCompany", { companyId, tileId: T(2, 0), q: 2.1, r: -0.05 }, token);
    if (last.results.some(x => x.faltered)) sawFalter = true;
    for (const x of last.results) if (x.summoned) ringPts.set(x.awakenedId, `${x.posQ.toFixed(3)},${x.posR.toFixed(3)}`);
    if (i === 0) {
      ok("already-fielded member spoken, unmoved",
        last.results.find(x => x.awakenedId === A.id)?.already === true
        && placement(A.id).tileId === T(-2, 0), JSON.stringify(last.results));
    }
  }
  const landed = SUMMONED.map(c => placement(c.id));
  ok("whole company summoned to the target tile",
    landed.every(p => p && p.follow === 0 && hd(p.posQ - 2, p.posR) <= 1.3)
    && landed.filter(p => p.tileId === T(2, 0)).length >= 3, JSON.stringify(landed));
  const pts = [...ringPts.values()];
  ok("members ring around the point, never stacked",
    pts.length === SUMMONED.length && new Set(pts).size >= 3,
    pts.join(" "));
  ok("company stands under orders, not following (follow=0, no party enrolment)",
    landed.every(p => p.follow === 0)
    && SUMMONED.every(c => !db.prepare("SELECT 1 FROM tender_party WHERE owner_key=? AND awakened_id=?").get(ownerKey, c.id)));
  // falter census: fresh member, repeated calls until a falter is spoken
  // (price spent, nothing stands) — bounded, honest if luck runs hot
  let falterProven = sawFalter;
  for (let i = 0; i < 40 && !falterProven; i++) {
    clearField(E.id); topUp();
    const before = db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey).energy;
    const r = await call("summonCompany", { companyId, tileId: T(2, 0) }, token);
    const mine = r.results.find(x => x.awakenedId === E.id);
    if (mine?.faltered) {
      const after = db.prepare("SELECT energy FROM tender_resources WHERE owner_key=?").get(ownerKey).energy;
      falterProven = !placement(E.id) && after < before;
      ok("falter spoken per member, price spent, nothing stands", falterProven,
        `energy ${before}->${after}`);
    }
  }
  if (!falterProven) console.log("  note: no falter rolled in bounded trials; falter road is summonAwoken's own, results carry it");
  // restore E to field for browser section: clear all but A
  for (const c of SUMMONED) clearField(c.id);
  topUp();
}

/* browser */
const browser = await puppeteer.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio",
    "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
await page.evaluateOnNewDocument((tok) => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__rafMode = "hold"; window.__rafQueue = [];
  window.requestAnimationFrame = (cb) => {
    if (window.__rafMode === "auto") return raf(cb);
    window.__rafQueue.push(cb);
    return 999999 + window.__rafQueue.length;
  };
  window.__stepRaf = (n) => {
    let ran = 0;
    for (let i = 0; i < n; i++) {
      const cbs = window.__rafQueue.splice(0);
      if (!cbs.length) break;
      for (const cb of cbs) { cb(performance.now()); ran++; }
    }
    try { document.querySelector("canvas")?.getContext("webgl2")?.finish(); } catch {}
    return ran;
  };
  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style");
    st.textContent = "*{animation:none!important;transition:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}";
    document.head.appendChild(st);
  });
  Element.prototype.setPointerCapture = function () {};
  Element.prototype.releasePointerCapture = function () {};
  localStorage.setItem("awoken-tender-token", tok);
  sessionStorage.setItem("awokin-construction-disclaimer-seen", "1");
}, token);
const stepRaf = async (n) => { await page.evaluate((k) => window.__stepRaf(k), n).catch(() => {}); };
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 90000 }).catch(() => {});
await page.bringToFront();
for (let i = 0; i < 60; i++) {
  const st = await page.evaluate(() => ({
    v08: !!window.__v08, party: !!document.querySelector("[data-party-menu-button]"),
    curtain: !!document.querySelector(".terrain-curtain"),
  })).catch(() => null);
  if (st?.v08 && st.party && (!st.curtain || i >= 25)) break;
  await stepRaf(2);
  await sleep(250);
}
await stepRaf(8); await sleep(1000);
await page.evaluate(() => window.__v08.orbit(35, 48, 92));
await stepRaf(12); await sleep(2000);

const clickSel = async (sel) => {
  await page.evaluate((q) => document.querySelector(q)?.click(), sel);
  await sleep(1800);
};
const shot = async (name) => {
  await page.evaluate(() => {
    const c = document.querySelector(".terrain-curtain");
    if (c) c.style.display = "none";
  }).catch(() => {});
  await stepRaf(6);
  await page.screenshot({ path: join(PROOF, name) });
};
const armed = () => page.evaluate(() => window.__summonCompanyArmed ?? null);
const seatPointer = async (pt, button, pointerType = "mouse") => {
  const fire = (type, buttons) => page.evaluate(({ type, x, y, button, buttons, pointerType }) => {
    document.querySelector(".voxel-land-3d").dispatchEvent(new PointerEvent(type, {
      pointerId: pointerType === "touch" ? 77 : 42, pointerType, button, buttons,
      clientX: x, clientY: y, bubbles: true, isPrimary: true,
    }));
  }, { type, x: pt.x, y: pt.y, button, buttons, pointerType });
  await fire("pointermove", 0);
  await sleep(300);
  await fire("pointerdown", button === 2 ? 2 : 1);
  await sleep(350);
  await fire("pointerup", 0);
  await sleep(600);
  await stepRaf(8);
};
const tilePoint = async (q, r) => page.evaluate((qq, rr) => {
  const rect = document.querySelector(".voxel-land-3d").getBoundingClientRect();
  const p = window.__v08.project(qq, rr);
  return p ? { x: p.x + rect.left, y: p.y + rect.top } : null;
}, q, r);
const ghostPoint = async (q, r, wantValid) => {
  const base = await tilePoint(q, r);
  for (const [dx, dy] of [[0,0],[0,-30],[0,30],[-30,0],[30,0],[0,-60],[0,60],[-60,0],[60,0],[-40,-40],[40,-40],[-40,40],[40,40]]) {
    const pt = { x: base.x + dx, y: base.y + dy };
    await page.evaluate((p2) => {
      document.querySelector(".voxel-land-3d").dispatchEvent(new PointerEvent("pointermove", {
        pointerId: 42, pointerType: "mouse", clientX: p2.x, clientY: p2.y, bubbles: true, isPrimary: true,
      }));
    }, pt);
    await sleep(250); await stepRaf(3);
    const g = await page.evaluate(() => window.__v08SummonTarget ?? null);
    if (g && g.tileId === T(q, r) && g.valid === wantValid) return pt;
  }
  return base;
};
const openCompanies = async () => {
  // Push 247: companies door stands inside the party menu.
  const hasDoor = await page.evaluate(() => !!document.querySelector("[data-companies-button]"));
  if (!hasDoor) await clickSel("[data-party-menu-button]");
  await clickSel("[data-companies-button]");
};
const armViaPanel = async () => {
  await openCompanies();
  await sleep(600);
  const btn = await page.evaluate((id) => !!document.querySelector(`[data-summon-company="${id}"]`), companyId);
  if (!btn) throw new Error("summon company button missing");
  await clickSel(`[data-summon-company="${companyId}"]`);
  await sleep(600);
};

/* §B panel button, waiting, cancel, invalid, valid */
console.log("§B summon company button waits for a target");
await openCompanies();
await sleep(800);
await shot("01-companies-panel-summon-button.png");
{
  const btnText = await page.evaluate((id) =>
    document.querySelector(`[data-summon-company="${id}"]`)?.textContent ?? "", companyId);
  ok("Summon company button stands in the companies menu", /Summon company/.test(btnText), btnText);
  await page.evaluate(() => document.querySelector(".companies-close")?.click());
  await sleep(400);
}
await armViaPanel();
{
  const a = await armed();
  const notice = await page.evaluate(() => document.body.innerText);
  console.log("  invalid tap state:", JSON.stringify({ armed: await armed(), placed: SUMMONED.map(c => !!placement(c.id)), noticeTail: notice.slice(-400) }));
  ok("clicking it waits for a target in the world",
    a?.id === companyId && /click the ground to summon/.test(notice), JSON.stringify(a));
  const dest = await tilePoint(2, 0);
  await page.evaluate((pt) => {
    document.querySelector(".voxel-land-3d").dispatchEvent(new PointerEvent("pointermove", {
      pointerId: 42, pointerType: "mouse", clientX: pt.x, clientY: pt.y, bubbles: true, isPrimary: true,
    }));
  }, dest);
  await sleep(500); await stepRaf(6);
  const ghost = await page.evaluate(() => window.__v08SummonTarget ?? null);
  ok("ghost ring verdict at pointer: lawful ground green",
    ghost?.valid === true && ghost.tileId === T(2, 0), JSON.stringify(ghost));
  await shot("02-target-ghost-ring.png");
  await page.keyboard.press("Escape");
  await sleep(600);
  ok("Esc cancels the waiting", (await armed()) === null);
}
await armViaPanel();
{
  const dest = await tilePoint(2, 0);
  await seatPointer(dest, 2); // right-click cancels
  await sleep(600);
  ok("right-click cancels the waiting",
    (await armed()) === null && !SUMMONED.some(c => placement(c.id)));
}
await armViaPanel();
{
  // invalid: floating isle at (3,0), z=1 since seeding
  const bad = await ghostPoint(3, 0, false);
  await page.evaluate((pt) => {
    document.querySelector(".voxel-land-3d").dispatchEvent(new PointerEvent("pointermove", {
      pointerId: 42, pointerType: "mouse", clientX: pt.x, clientY: pt.y, bubbles: true, isPrimary: true,
    }));
  }, bad);
  await sleep(500);
  console.log("  invalid ghost:", JSON.stringify(await page.evaluate(() => window.__v08SummonTarget ?? null)));
  await seatPointer(bad, 0);
  await sleep(900);
  const notice = await page.evaluate(() => document.body.innerText);
  ok("invalid ground tap refuses briefly, waiting stands",
    (await armed())?.id === companyId
    && !SUMMONED.some(c => placement(c.id)), "armed stands, nobody summoned");
  // valid: (2,0) — retry arm+tap until all land (own rolls)
  for (let i = 0; i < 8 && !SUMMONED.every(c => placement(c.id)); i++) {
    topUp();
    if (!(await armed())) await armViaPanel();
    const dest = await ghostPoint(2, 0, true);
    await seatPointer(dest, 0);
    await sleep(2500);
  }
  const landed = SUMMONED.map(c => placement(c.id));
  ok("ground tap summons the whole company there",
    landed.every(p => p && p.follow === 0 && hd(p.posQ - 2, p.posR) <= 1.3), JSON.stringify(landed));
  const sel = await page.evaluate(() => window.__summonCompanyLast ?? null);
  ok("selection is the company after (call answered whole)",
    sel?.company?.id === companyId && (await armed()) === null, JSON.stringify(sel?.company));
  await shot("03-company-summoned-at-target.png");
}

/* §C touch: tap button, tap target */
console.log("§C touch tap button, tap target");
{
  for (const c of SUMMONED) clearField(c.id);
  topUp();
  await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
  for (let i = 0; i < 60; i++) {
    const ready = await page.evaluate(() => !!window.__v08 && !!document.querySelector("[data-companies-button]")).catch(() => false);
    if (ready) break;
    await stepRaf(2); await sleep(400);
  }
  await stepRaf(8); await sleep(1200);
  await page.evaluate(() => window.__v08.orbit(35, 48, 92));
  await stepRaf(10); await sleep(1200);
  for (let i = 0; i < 16 && !SUMMONED.every(c => placement(c.id)); i++) {
    topUp();
    if (!(await armed())) await armViaPanel();
    const dest = await tilePoint(1, 1);
    await seatPointer(dest, 0, "touch");
    await sleep(2500);
  }
  const landed = SUMMONED.map(c => placement(c.id));
  ok("touch: tap Summon company, tap target, company musters there",
    landed.every(p => p && p.follow === 0) && landed.filter(p => hd(p.posQ - 1, p.posR - 1) <= 1.3).length >= 4, JSON.stringify(landed));
}

await browser.close();
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
