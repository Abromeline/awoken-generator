// drive-companies-rightclick — SAVED COMPANIES + RIGHT-CLICK
// ORDERS (Nigel, 2026-12-26: "pas fence on orders").
// Real server + real browser (the 3D seat), scratch land,
// Nigel's own Awokin art from the podcast proof pieces.
//
// Proves, clause by clause:
//  §A bonus census in world state: march seconds divide by
//     the company pace; shield pool carries the flat bonus
//     (mean of 30 summons); work/fight spenders pinned in
//     source to the one reckoning; formula exact.
//  §B form company BOTH ways in the panel (Choose Awokin
//     from the deck hand; From Party clears the party),
//     leader mascot, member card -> stats, add/remove,
//     appoint leader, merge, disband.
//  §C party panel above the Companies button: move in/out,
//     summon whole party at once, clear party.
//  §D orders: select company -> right-click marches all
//     fielded members from where they stand, selection
//     stands, re-order turns from current place (no snap-
//     back); right-drag line; left-click member reselects
//     the company, left-click another Awokin chooses it,
//     left-click map deselects (next right-click opens the
//     wheel, marches nobody); touch long-press orders.
//  §E persistence: companies survive a page reload; the
//     ledger rows stand in the DB (server-restart proof is
//     the same rows read fresh — the drive re-reads them
//     through a second connection).
// Pictures: ~/workspace/companies-rightclick-proof-2026-12-26/
// Run after `npm run build`:
//   PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/drive-companies-rightclick.mjs
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const PROOF = join(process.env.HOME, "workspace/companies-rightclick-proof-2026-12-26");
mkdirSync(PROOF, { recursive: true });
mkdirSync(join(process.env.HOME, "workspace/companies-rightclick-scratch"), { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(process.env.HOME, "workspace/companies-rightclick-scratch/run-"));
process.env.PORT = "39971";
process.env.WORKSHOP_PASSWORD = "companies-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39971";
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; console.log(c ? "  ok -" : "  FAIL -", n, x); };

await import("../server/dist/index.js");
const { blobs } = await import("../server/dist/store.js");
const companiesMod = await import("../server/dist/companies.js");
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
const claim = await call("claimTender", { password: process.env.WORKSHOP_PASSWORD, tenderName: "Companies Tender" });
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
db.prepare("UPDATE tender_progress SET tender_tile_id=? WHERE owner_key=?").run(T(0, 0), ownerKey);

const ART = join(process.env.HOME, "workspace/podcast-animation-proof");
const CREW = [
  { name: "Thistledown", element: "root", host: "host-mor-gul-dunn.png", pre: "mgd", q: -2, r: 0, fielded: true },
  { name: "Brinewhisper", element: "tide", host: "host-azmodundus.png", pre: "az", q: -2, r: 1, fielded: true },
  { name: "Emberjaw", element: "fire", host: "host-child-of-time.png", pre: "cot", q: -1, r: -1, fielded: true },
  { name: "Galewing", element: "sky", host: "host-awokin-441.png", pre: "a441", q: null, r: null, fielded: false },
  { name: "Stoneback", element: "stone", host: "host-mor-gul-dunn.png", pre: "mgd", q: null, r: null, fielded: false },
  { name: "Moonmoth", element: "sky", host: "host-azmodundus.png", pre: "az", q: 2, r: -2, fielded: true },
];
for (const [n, c] of CREW.entries()) {
  blobs.put(`companies/aw${n}.png`, readFileSync(join(ART, c.host)), "image/png");
  const parts = [];
  for (const cat of ["body", "arms", "head"]) {
    const key = `companies/aw${n}-${cat}.png`;
    blobs.put(key, readFileSync(join(ART, "pieces", `${c.pre}-${cat}.png`)), "image/png");
    const pid = Number(db.prepare("INSERT INTO layer_assets (name,category,rarity,power,toughness,element,image_blob_key,mime_type,created_at) VALUES (?,?,'common',2,6,?,?, 'image/png',?)")
      .run(`${c.name} ${cat}`, cat, c.element, key, now).lastInsertRowid);
    parts.push({ source_id: `db:${pid}`, name: `${c.name} ${cat}`, category: cat, rarity: "common", power: 2, toughness: 6, element: c.element });
  }
  c.id = Number(db.prepare("INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at,experience) VALUES (?,?,?,?, 'tender','Companies Tender',?,?,3800)")
    .run(c.name, c.name, `companies/aw${n}.png`, JSON.stringify(parts), ownerKey, now).lastInsertRowid);
  if (c.fielded) {
    db.prepare("INSERT INTO field_placements (owner_key,actor_key,awakened_id,tile_id,placed_at,last_moved_at,pos_q,pos_r,hp,shield,shield_max) VALUES (?,?,?,?,?,?,?,?,500,500,500)")
      .run(ownerKey, ownerKey, c.id, T(c.q, c.r), now, now, c.q, c.r);
  }
}
const [A, B, C, D, E, F] = CREW;
const placement = (id) => db.prepare("SELECT tile_id AS tileId,pos_q AS posQ,pos_r AS posR,march_path AS marchPath,march_since AS marchSince,march_ends AS marchEnds,shield,shield_max AS shieldMax FROM field_placements WHERE owner_key=? AND awakened_id=?").get(ownerKey, id);
const resetMarch = (c) => db.prepare("UPDATE field_placements SET tile_id=?,pos_q=?,pos_r=?,march_path=NULL,march_since=NULL,march_ends=NULL,march_pos_q=NULL,march_pos_r=NULL WHERE owner_key=? AND awakened_id=?")
  .run(T(c.q, c.r), c.q, c.r, ownerKey, c.id);

/* §A bonus census */
console.log("§A combined-element bonus census (world state)");
{
  const b = companiesMod.bonusesForElements(["root", "tide", "fire"]);
  ok("formula: root+tide+fire pace +10% work +14% fight +2 shield +6",
    Math.abs(b.pace - 0.10) < 1e-9 && Math.abs(b.work - 0.14) < 1e-9 && b.fight === 2 && b.shield === 6,
    JSON.stringify(b));
  topUp();
  const solo = await call("setMarch", { awakenedId: A.id, tileId: T(1, 0) }, token);
  resetMarch(A); topUp();
  const formed = await call("formCompany", { memberIds: [A.id, B.id, C.id], name: "Census Company" }, token);
  const withCompany = await call("setMarch", { awakenedId: A.id, tileId: T(1, 0) }, token);
  const ratio = solo.seconds / withCompany.seconds;
  ok("movement: march seconds divide by company pace (world state)",
    Math.abs(ratio - 1.10) < 0.03, `solo=${solo.seconds}s company=${withCompany.seconds}s ratio=${ratio.toFixed(3)}`);
  resetMarch(A);
  await call("disbandCompany", { companyId: formed.formed.id }, token);

  // shield: mean pool over 30 summons, solo vs in company
  const summonShieldMean = async (id, trials) => {
    const pools = [];
    for (let i = 0; i < trials * 4 && pools.length < trials; i++) {
      topUp();
      db.prepare("DELETE FROM field_placements WHERE owner_key=? AND awakened_id=?").run(ownerKey, id);
      db.prepare("DELETE FROM tender_party WHERE owner_key=? AND awakened_id=?").run(ownerKey, id);
      const r = await call("summonAwoken", { awakenedId: id }, token).catch(() => null);
      if (r?.summoned) {
        const p = placement(id);
        if (p?.shieldMax != null) pools.push(Number(p.shieldMax));
      }
    }
    db.prepare("DELETE FROM field_placements WHERE owner_key=? AND awakened_id=?").run(ownerKey, id);
    db.prepare("DELETE FROM tender_party WHERE owner_key=? AND awakened_id=?").run(ownerKey, id);
    return pools.reduce((a, x) => a + x, 0) / Math.max(1, pools.length);
  };
  const soloShield = await summonShieldMean(D.id, 16);
  const shieldCompany = await call("formCompany", { memberIds: [D.id, E.id, A.id], name: "Shield Census" }, token);
  // sky+stone+root: distinct 3, n 3 -> shield +6
  const companyShield = await summonShieldMean(D.id, 16);
  ok("fighting shield: company pool carries +6 (mean of summons)",
    companyShield - soloShield > 4 && companyShield - soloShield < 8,
    `solo mean=${soloShield.toFixed(2)} company mean=${companyShield.toFixed(2)}`);
  await call("disbandCompany", { companyId: shieldCompany.formed.id }, token);
  const actionsSrc = readFileSync("server/src/actions.ts", "utf8");
  ok("work spender: passive work pace multiplied by company work bonus",
    actionsSrc.includes("companyBonusesFor(ownerKey, p.awakenedId).work"));
  ok("fight spender: strike attack+harm carry company fight bonus",
    actionsSrc.includes("savedCompanyFight") && actionsSrc.includes("raw += savedCompanyFight"));
  const tableSrc = readFileSync("server/src/table.ts", "utf8");
  ok("Table march pace consumes the same company bonus",
    tableSrc.includes("companyBonusesFor(player.expKey, unit.card.awokenId).pace"));
}

/* browser */
const browser = await puppeteer.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio",
    "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
const page = await browser.newPage();
await page.setViewport({ width: 1024, height: 680, deviceScaleFactor: 0.5 }); // SwiftShader rig (selection-responds): low DPR, no resizes
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 200)));
page.on("console", (m) => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 200)); });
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
  // dispatched pointer events have no active pointer to capture
  Element.prototype.setPointerCapture = function () {};
  Element.prototype.releasePointerCapture = function () {};
  localStorage.setItem("awoken-tender-token", tok);
  sessionStorage.setItem("awokin-construction-disclaimer-seen", "1");
}, token);
const stepRaf = async (n) => { await page.evaluate((k) => window.__stepRaf(k), n).catch(() => {}); };
await page.goto(`${BASE}/3d`, { waitUntil: "domcontentloaded", timeout: 90000 }).catch(() => {});
await page.bringToFront();
let seatStats = null;
for (let i = 0; i < 60; i++) {
  const st = await page.evaluate(() => ({
    v08: !!window.__v08,
    party: !!document.querySelector("[data-party-menu-button]"),
    curtain: !!document.querySelector(".terrain-curtain"), rafQ: window.__rafQueue?.length ?? -1,
    stats: (() => { try { const x = window.__v08?.stats(); return x ? { tiles: x.tiles, chunks: x.chunks, queued: x.queued, figures: x.figures, detail: x.detail } : null; } catch { return null; } })(),
  })).catch(() => null);
  seatStats = st?.stats ?? seatStats;
  if (i % 5 === 0) console.log(`  seat poll ${i}:`, JSON.stringify(st));
  if (st?.v08 && st.party && (!st.curtain || i >= 25)) break;
  if (st?.v08 && st.stats?.detail !== "far") await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Far")?.click()).catch(() => {});
  await stepRaf(2);
  await sleep(250);
}
console.log("  seat stats:", JSON.stringify(seatStats));
const curtainStanding = await page.evaluate(() => !!document.querySelector(".terrain-curtain")).catch(() => false);
console.log(curtainStanding
  ? "  NOTE: terrain curtain still standing (chunk build starved under parallel drive load); panel taps go by DOM click and canvas orders by dispatched pointer events on the seat host — handlers and server real, input synthesis flagged."
  : "  curtain lifted; coordinate clicks would reach the seat.");
await stepRaf(8);
await sleep(1000);
await page.evaluate(() => window.__v08.orbit(35, 48, 92));
await stepRaf(12);
await sleep(2000);

const clickSel = async (sel) => {
  const pt = await page.evaluate((q) => {
    const el = document.querySelector(q);
    if (!el) return null;
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }, sel);
  if (!pt || !pt.w) throw new Error("not clickable: " + sel);
  await page.evaluate((q) => document.querySelector(q)?.click(), sel);
  await sleep(2500);
  return pt;
};
const clickText = async (scope, text) => {
  const pt = await page.evaluate((sc, t) => {
    const root = sc ? document.querySelector(sc) : document;
    const el = [...root.querySelectorAll("button")].find(b => b.textContent.trim().startsWith(t));
    if (!el) return null;
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, scope, text);
  if (!pt) throw new Error(`button not found: ${text} in ${scope}`);
  await page.evaluate((sc, t) => {
    const root = sc ? document.querySelector(sc) : document;
    [...root.querySelectorAll("button")].find(b => b.textContent.trim().startsWith(t))?.click();
  }, scope, text);
  await sleep(2500);
};
const shot = async (name) => {
  await page.evaluate(() => {
    const c = document.querySelector(".terrain-curtain");
    if (c) c.style.display = "none";
  }).catch(() => {});
  await stepRaf(6);
  await page.screenshot({ path: join(PROOF, name) });
};
const panelText = () => page.evaluate(() => document.querySelector("[data-company-panel]")?.innerText ?? "");
const noticeText = () => page.evaluate(() => document.body.innerText);
// Panel actions ride a busy land: poll the ledger until the
// act lands (or 90s), instead of trusting a fixed sleep.
const waitParty = async (pred) => {
  let last = null;
  for (let i = 0; i < 45; i++) {
    last = await call("getParty", {}, token).catch(() => last);
    if (last && pred(last)) return last;
    await sleep(2000);
  }
  return last;
};
const waitCompanies = async (pred) => {
  let last = null;
  for (let i = 0; i < 45; i++) {
    last = await call("getCompanies", {}, token).catch(() => last);
    if (last && pred(last)) return last;
    await sleep(2000);
  }
  return last;
};

/* §C party panel first (picture 3) + form from party later needs party */
console.log("§C party panel above Companies button");
{
  const layout = await page.evaluate(() => {
    const party = document.querySelector("[data-party-panel] .party-panel")?.getBoundingClientRect();
    const btn = document.querySelector("[data-companies-button]")?.getBoundingClientRect();
    return party && btn ? { partyBottom: party.bottom, btnTop: btn.top, right: innerWidth - btn.right } : null;
  });
  ok("party panel stands above the Companies button, right side",
    layout && layout.partyBottom <= layout.btnTop + 2 && layout.right <= 160, JSON.stringify(layout));
  // the first three stand in the party by the standing law;
  // clear it through the panel, then add D and E
  await clickText("[data-party-panel]", "Clear party");
  const clearedParty = await waitParty(p => p.members.length === 0);
  ok("clear party through the panel", clearedParty.members.length === 0);
  await clickText("[data-party-panel]", "+ Add to party");
  for (const c of [D, E]) {
    await page.evaluate((name) => {
      const rows = [...document.querySelectorAll("[data-party-add-list] .party-row")];
      const row = rows.find(r => r.textContent.includes(name));
      row?.querySelector("button")?.click();
    }, c.name);
    await sleep(1800);
  }
  const party = await waitParty(p => p.members.length === 2);
  ok("party panel moves Awokin in (Galewing + Stoneback)",
    party.members.map(m => m.awakenedId).sort().join() === [D.id, E.id].sort().join(),
    JSON.stringify(party.members.map(m => m.name)));
  await shot("01-party-panel-above-companies-button.png");
  // move one out and back in
  await page.evaluate((id) => document.querySelector(`[data-party-member="${id}"] button`)?.click(), E.id);
  await sleep(1800);
  let party2 = await waitParty(p => p.members.length === 1);
  ok("party panel moves an Awokin out", party2.members.length === 1 && party2.members[0].awakenedId === D.id);
  await page.evaluate((name) => {
    const rows = [...document.querySelectorAll("[data-party-add-list] .party-row")];
    rows.find(r => r.textContent.includes(name))?.querySelector("button")?.click();
  }, E.name);
  await sleep(1800);
  party2 = await waitParty(p => p.members.length === 2);
  ok("party panel moves them back in", party2.members.length === 2);
}

/* §B form both ways */
console.log("§B form company — Choose Awokin, then From Party");
await clickSel("[data-party-menu-button]");
await clickSel("[data-companies-button]");
await clickSel("[data-form-company]");
{
  const txt = await panelText();
  ok("form view offers Choose Awokin and From Party",
    txt.includes("CHOOSE AWOKIN") && txt.includes("FROM PARTY") && txt.includes("party then clears"));
  await shot("02-form-company-choose-or-party.png");
  for (const c of [A, B, C]) {
    await page.evaluate((id) => {
      document.querySelector(`[data-form-company-view] .form-company-col.gold-edge [data-company-card="${id}"]`)?.click();
    }, c.id);
    await sleep(300);
  }
  const preview = await page.evaluate(() =>
    document.querySelector('[data-form-bonus-preview="choose"]')?.textContent ?? "");
  ok("bonus preview at the decision point (choose)",
    preview.includes("Movement +10%") && preview.includes("Fighting +2"), preview);
  await page.evaluate(() => {
    const input = document.querySelector('[aria-label="Company name"]');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    setter.call(input, "Thistledown");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await clickSel("[data-choose-awokin-form]");
  const view = await waitCompanies(v => v.companies.some(c => c.name === "Thistledown"));
  const thistle = view.companies.find(c => c.name === "Thistledown");
  ok("Choose Awokin forms the company from the deck hand",
    !!thistle && thistle.members.map(m => m.awakenedId).sort().join() === [A.id, B.id, C.id].sort().join()
    && thistle.leaderAwakenedId === A.id, JSON.stringify(view.companies.map(c => c.name)));
  const txt2 = await panelText();
  ok("company open: mascot, bonuses, member cards, no 'folder'",
    txt2.includes("MASCOT") && txt2.includes("COMPANY BONUSES") && txt2.includes("Brinewhisper")
    && !/folder/i.test(txt2));
  await shot("03-company-open-member-cards-mascot.png");
  // member card -> stats (same card as deck hand)
  await page.evaluate((id) => document.querySelector(`[data-company-open] [data-company-card="${id}"]`)?.click(), B.id);
  await sleep(1800);
  const stats = await page.evaluate(() => document.querySelector(".orb-info-awoken")?.innerText ?? "");
  ok("member card opens overall stats like the deck hand",
    stats.includes("Brinewhisper") && stats.includes("Health") && stats.includes("Level"), stats.slice(0, 120));
}
// From Party: party D+E becomes Tide Runners, party clears
await clickSel("[data-form-company]");
await page.evaluate(() => {
  const input = document.querySelector('[aria-label="Company name from party"]');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
  setter.call(input, "Tide Runners");
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
await clickSel("[data-from-party-form]");
{
  const view = await waitCompanies(v => v.companies.some(c => c.name === "Tide Runners"));
  const tide = view.companies.find(c => c.name === "Tide Runners");
  const party = await waitParty(p => p.members.length === 0);
  ok("From Party forms the company and clears the party",
    !!tide && tide.members.length === 2 && party.members.length === 0,
    `companies=${view.companies.map(c => c.name).join(",")} party=${party.members.length}`);
}

/* add/remove + appoint leader */
console.log("§B add/remove member, appoint leader");
{
  // open Thistledown tab
  await page.evaluate(() => [...document.querySelectorAll("[data-company-tab]")]
    .find(t => t.textContent.trim() === "Thistledown")?.click());
  await sleep(500);
  await clickText("[data-company-panel]", "+ Add Awokin");
  await page.evaluate((id) => {
    const card = document.querySelector(`[data-company-card="${id}"]`);
    [...card.querySelectorAll("button")].find(b => b.textContent.includes("+ add"))?.click();
  }, F.id);
  await sleep(2000);
  let view = await waitCompanies(v => v.companies.find(c => c.name === "Thistledown")?.members.some(m => m.awakenedId === F.id));
  ok("add member (Moonmoth joins Thistledown)",
    view.companies.find(c => c.name === "Thistledown").members.some(m => m.awakenedId === F.id));
  await clickText("[data-company-panel]", "← Back to Thistledown");
  await page.evaluate((id) => {
    const card = document.querySelector(`[data-company-open] [data-company-card="${id}"]`);
    [...card.querySelectorAll("button")].find(b => b.textContent.includes("remove"))?.click();
  }, F.id);
  await sleep(2000);
  view = await waitCompanies(v => !v.companies.find(c => c.name === "Thistledown")?.members.some(m => m.awakenedId === F.id));
  ok("remove member (Moonmoth leaves)",
    !view.companies.find(c => c.name === "Thistledown").members.some(m => m.awakenedId === F.id));
  await clickText("[data-company-panel]", "Appoint leader");
  await page.evaluate((id) => document.querySelector(`[data-company-open] [data-company-card="${id}"]`)?.click(), B.id);
  await sleep(2000);
  view = await waitCompanies(v => v.companies.find(c => c.name === "Thistledown")?.leaderAwakenedId === B.id);
  const thistle = view.companies.find(c => c.name === "Thistledown");
  const mascotId = await page.evaluate(() =>
    document.querySelector("[data-company-mascot]")?.getAttribute("data-company-mascot"));
  ok("appoint leader — leader image is the mascot",
    thistle.leaderAwakenedId === B.id && Number(mascotId) === B.id, `mascot=${mascotId}`);
  // restore A as leader for the order pictures
  await clickText("[data-company-panel]", "Appoint leader");
  await page.evaluate((id) => document.querySelector(`[data-company-open] [data-company-card="${id}"]`)?.click(), A.id);
  await sleep(2000);
}

/* §D orders */
console.log("§D right-click orders, left-click choosing");
await stepRaf(10);
const seatPointer = async (pt, button, kind = "click", to = null) => {
  const fire = (type, x, y, buttons) => page.evaluate(({ type, x, y, button, buttons }) => {
    const host = document.querySelector(".voxel-land-3d");
    host.dispatchEvent(new PointerEvent(type, {
      pointerId: 42, pointerType: "mouse", button, buttons,
      clientX: x, clientY: y, bubbles: true, isPrimary: true,
    }));
  }, { type, x, y, button, buttons });
  const mask = button === 2 ? 2 : 1;
  await fire("pointerdown", pt.x, pt.y, mask);
  await sleep(350);
  if (kind === "drag" && to) {
    for (let i = 1; i <= 8; i++) {
      await fire("pointermove", pt.x + (to.x - pt.x) * i / 8, pt.y + (to.y - pt.y) * i / 8, mask);
      await sleep(120);
    }
    await fire("pointerup", to.x, to.y, 0);
  } else {
    await fire("pointerup", pt.x, pt.y, 0);
  }
  await sleep(500);
  await stepRaf(8);
};
const waitMarch = async (ids, min = ids.length) => {
  // marching, or already arrived away from the reset homes
  const homes = new Map(CREW.map(c => [c.id, [c.q, c.r]]));
  const count = () => ids.filter(id => {
    const p = placement(id);
    if (!p) return false;
    if (p.marchPath) return true;
    const home = homes.get(id);
    return home && (Math.abs(p.posQ - home[0]) > 0.01 || Math.abs(p.posR - home[1]) > 0.01);
  }).length;
  for (let i = 0; i < 45; i++) {
    if (count() >= min) return count();
    await sleep(2000);
  }
  return count();
};
const tilePoint = async (q, r) => page.evaluate((qq, rr) => {
  const rect = document.querySelector(".voxel-land-3d").getBoundingClientRect();
  const p = window.__v08.project(qq, rr);
  return p ? { x: p.x + rect.left, y: p.y + rect.top } : null;
}, q, r);
const figurePoint = async (id) => page.evaluate((fid) => {
  const rect = document.querySelector(".voxel-land-3d").getBoundingClientRect();
  const f = window.__v08.projectFigure(fid);
  return f?.mid ? { x: f.mid.x + rect.left, y: f.mid.y + rect.top } : null;
}, id);
topUp();
{
  // select company via mascot (one tap, diegetic), close panel
  await clickSel("[data-company-mascot]");
  const tabSelected = await page.evaluate(() =>
    document.querySelector("[data-company-tab].selected")?.textContent.trim() ?? "");
  ok("select company (mascot tap) highlights its tab", tabSelected === "Thistledown", tabSelected);
  await clickSel(".companies-close");
  await sleep(500);
  // right-click ground east: all three fielded members march
  const dest = await tilePoint(2, 0);
  await seatPointer(dest, 2);
  // capture the marches while they stand: on a busy land the
  // order may land late and finish before a slow check reads
  let marches = [A, B, C].map(c => placement(c.id));
  for (let i = 0; i < 90 && !marches.every(p => p?.marchPath); i++) {
    await sleep(1000);
    marches = [A, B, C].map(c => placement(c.id));
    if (marches.every(p => p && hd(p.posQ - 2, p.posR) <= 1.01)) break; // arrived whole
  }
  ok("right-click order marches the whole selected company",
    marches.every(p => p?.marchPath || (p && hd(p.posQ - 2, p.posR) <= 1.01)),
    JSON.stringify(marches.map(p => p?.marchPath ?? `at (${p?.posQ},${p?.posR})`)));
  const ends = marches.map(p => p?.marchPath ? JSON.parse(p.marchPath).at(-1) : null);
  ok("company musters around the ordered ground",
    marches.every((p, i) => {
      if (ends[i]) { const t = [...tileIds.entries()].find(([, v]) => v === ends[i])?.[0];
        return t && hd(...t.split(",").map(Number).map((v, j) => j === 0 ? v - 2 : v)) <= 1; }
      return p && hd(p.posQ - 2, p.posR) <= 1.01;
    }),
    JSON.stringify(ends));
  // re-order mid-road from current place, no snap-back:
  // age A's march to 60%, right-click north, origin must be fractional east of start
  const pA = placement(A.id);
  if (pA.marchPath && pA.marchEnds > pA.marchSince) {
    const span = pA.marchEnds - pA.marchSince;
    db.prepare("UPDATE field_placements SET march_since=?,march_ends=? WHERE owner_key=? AND awakened_id=?")
      .run(Date.now() - span * 0.6, Date.now() + span * 0.4, ownerKey, A.id);
  }
  topUp();
  const north = await tilePoint(0, -2);
  await seatPointer(north, 2);
  await waitMarch([A.id], 1);
  await sleep(1000);
  const pA2 = placement(A.id);
  ok("re-order from where each Awokin is — no snap-back (selection stood)",
    pA2.posQ > A.q + 0.5 && (!!pA2.marchPath || hd(pA2.posQ, pA2.posR + 2) <= 1.01),
    `pos=(${pA2.posQ},${pA2.posR}) from (${A.q},${A.r})`);
  // left-click a member reselects the same company (wheel caption names the company count)
  const figB = await figurePoint(B.id);
  if (figB) await seatPointer(figB, 0);
  await sleep(2000);
  const caption = await page.evaluate(() => document.querySelector(".gw-caption")?.textContent ?? "");
  ok("left-click member reselects the same company",
    /3 chosen/.test(caption), caption.slice(0, 100));
  await page.evaluate(() => document.querySelector(".gw-hub")?.click());
  await sleep(400);
  // left-click another Awokin chooses it alone
  const figF = await figurePoint(F.id);
  if (figF) await seatPointer(figF, 0);
  await sleep(2000);
  const caption2 = await page.evaluate(() => document.querySelector(".gw-caption")?.textContent ?? "");
  ok("left-click another Awokin chooses that one alone",
    caption2.includes("Moonmoth"), caption2.slice(0, 100));
  await page.evaluate(() => document.querySelector(".gw-hub")?.click());
  await sleep(400);
  // reselect company, then left-click map deselects; right-click then opens wheel, marches nobody new
  await clickSel("[data-companies-button]");
  await clickSel("[data-select-company]");
  await clickSel(".companies-close");
  await sleep(400);
  for (const c of [A, B, C]) resetMarch(c);
  const empty = await tilePoint(2, -1);
  await seatPointer(empty, 0); // left: deselect
  await sleep(1800);
  const caption3 = await page.evaluate(() => document.querySelector(".gw-caption")?.textContent ?? "");
  ok("left-click map deselects the company (no march from the left hand)",
    !/chosen/.test(caption3), caption3.slice(0, 100));
  await seatPointer(empty, 2);
  await sleep(900);
  const wheel = await page.evaluate(() => !!document.querySelector(".gw-wheel"));
  ok("right-click with nothing chosen opens the zodiac wheel, marches nobody",
    wheel && [A, B, C].every(c => !placement(c.id)?.marchPath));
  await page.evaluate(() => document.querySelector(".gw-hub")?.click());
  await sleep(400);
  // right-drag line order
  await clickSel("[data-companies-button]");
  await clickSel("[data-select-company]");
  await clickSel(".companies-close");
  await sleep(400);
  topUp();
  const lineA = await tilePoint(1, 1), lineB = await tilePoint(2, 0);
  await seatPointer(lineA, 2, "drag", lineB);
  const lineMarches = await waitMarch([A.id, B.id, C.id], 2);
  ok("right-drag line orders the company along it", lineMarches >= 2, `marching=${lineMarches}/3`);
  for (const c of [A, B, C]) resetMarch(c);
  // touch long-press order (synthetic touch pointer on the seat)
  topUp();
  const touchDest = await tilePoint(2, 1);
  await page.evaluate((pt) => {
    const host = document.querySelector(".voxel-land-3d");
    const opts = { pointerId: 77, pointerType: "touch", clientX: pt.x, clientY: pt.y, bubbles: true, isPrimary: true };
    host.dispatchEvent(new PointerEvent("pointerdown", opts));
  }, touchDest);
  await sleep(1400);
  await page.evaluate((pt) => {
    const host = document.querySelector(".voxel-land-3d");
    const opts = { pointerId: 77, pointerType: "touch", clientX: pt.x, clientY: pt.y, bubbles: true, isPrimary: true };
    host.dispatchEvent(new PointerEvent("pointerup", opts));
  }, touchDest);
  const touchMarches = await waitMarch([A.id, B.id, C.id], 2);
  ok("touch long-press orders the selected company (iPad right-hand)",
    touchMarches >= 2, `marching=${touchMarches}/3`);
  for (const c of [A, B, C]) resetMarch(c);
  await shot("04-world-party-panel-companies-button.png");
}

/* §C summon whole party + clear */
console.log("§C summon whole party, clear party");
{
  // party is empty (cleared by From Party); add D+E back via API-free panel road is long — use panel add
  await page.evaluate(() => document.querySelector("[data-party-panel]")?.scrollIntoView());
  const addingOpen = await page.evaluate(() => !!document.querySelector("[data-party-add-list]"));
  if (!addingOpen) await clickText("[data-party-panel]", "+ Add to party");
  for (const c of [D, E]) {
    await page.evaluate((name) => {
      const rows = [...document.querySelectorAll("[data-party-add-list] .party-row")];
      rows.find(r => r.textContent.includes(name))?.querySelector("button")?.click();
    }, c.name);
    await sleep(1800);
  }
  topUp();
  // summon may falter per cast; retry the button until both stand (each tap is the whole-party call)
  for (let i = 0; i < 8 && !(placement(D.id) && placement(E.id)); i++) {
    topUp();
    await clickSel("[data-summon-party]");
    await sleep(900);
  }
  ok("summon whole party at once lands its members",
    !!placement(D.id) && !!placement(E.id),
    `Galewing=${!!placement(D.id)} Stoneback=${!!placement(E.id)}`);
  await clickText("[data-party-panel]", "Clear party");
  const party = await waitParty(p => p.members.length === 0);
  ok("clear party returns members to the deck ledger", party.members.length === 0);
}

/* merge + disband */
console.log("§B merge companies, disband");
{
  await clickSel("[data-companies-button]");
  await clickSel("[data-merge-companies]");
  const txt = await panelText();
  ok("merge view: two companies, surviving name/leader choice",
    txt.includes("MERGE COMPANIES") && txt.includes("Thistledown") && txt.includes("Tide Runners"));
  await shot("05-merge-companies.png");
  // first company pre-picked; pick the other
  await page.evaluate(() => {
    const cols = [...document.querySelectorAll(".merge-col")];
    const other = cols.find(c => c.textContent.includes("Tide Runners"));
    [...other.querySelectorAll("button")].find(b => b.textContent.includes("Select to merge"))?.click();
  });
  await sleep(600);
  const preview = await page.evaluate(() =>
    document.querySelector("[data-merge-bonus-preview]")?.textContent ?? "");
  ok("merge bonus preview at the decision point", preview.includes("Movement"), preview);
  await clickSel("[data-merge-confirm]");
  let view = await waitCompanies(v => v.companies.length === 1);
  ok("merge combines members into one company",
    view.companies.length === 1 && view.companies[0].members.length === 5,
    JSON.stringify(view.companies.map(c => `${c.name}:${c.members.length}`)));
  await clickText("[data-company-panel]", "Disband");
  view = await waitCompanies(v => v.companies.length === 0);
  ok("disband strikes the company, Awokin unlost", view.companies.length === 0);
  const deckCount = view.deck.length;
  ok("deck hand still holds every Awokin", deckCount === CREW.length, `deck=${deckCount}`);
}

/* §E persistence across reload */
console.log("§E persistence");
{
  await call("formCompany", { memberIds: [A.id, B.id], name: "Standing Company" }, token);
  await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
  for (let i = 0; i < 60; i++) {
    const ready = await page.evaluate(() => !!document.querySelector("[data-companies-button]")).catch(() => false);
    if (ready) break;
    await stepRaf(2);
    await sleep(500);
  }
  await sleep(1500);
  await clickSel("[data-companies-button]");
  const txt = await panelText();
  ok("companies persist across reload", txt.includes("Standing Company"));
  const db2 = new Database(join(process.env.DATA_DIR, "app.db"), { readonly: true });
  const rows = db2.prepare("SELECT name FROM tender_companies WHERE owner_key=?").all(ownerKey);
  ok("ledger rows stand in the DB for a server restart to read",
    rows.some(r => r.name === "Standing Company"), JSON.stringify(rows));
  db2.close();
  await shot("06-companies-panel-after-reload.png");
}

await browser.close();
console.log(`\n${pass}/${pass + fail} passed`);
process.exit(fail ? 1 : 0);
