// DISCORD JOIN BY CODE — THE DRIVE (2026-12-20).
// Nigel: "people deciding to open their world on discord
// to just allow other with their code to join in the
// discord ap window" — host shares a code, anyone entering
// it in the Table joins that world, any channel/server.
//   §A host opens homeland in a named room; beacon popup
//      shows her join code (host's payload alone).
//   §B guest at the door in another room enters the code
//      through the UI and lands on the host's homeland;
//      host sees the guest arrive.
//   §C wrong code: one plain refusal, no world revealed.
//   §D word-kept land: code arrival still asked the word;
//      speaking it seats her.
//   §E strike the code: it dies; mint anew: seated guest
//      switches rooms by the new code through the banner.
//   §F fold the land: the code dies with the open world.
// Run AFTER `npm run build`:
//   node scripts/drive-discord-join-code.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import Database from "../node_modules/better-sqlite3/lib/index.js";
import { WebSocket } from "ws";

process.env.PUPPETEER_CACHE_DIR = "/home/hatch/workspace/tools-chrome/.cache";
const require2 = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require2("puppeteer");

const OUT = "/home/hatch/workspace/discord-join-code-proof-2026-12-20";
mkdirSync(OUT, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-join-code-"));
process.env.PORT = "3967";
process.env.DISCORD_CLIENT_ID = "join-code-drive-dummy";
process.env.DISCORD_CLIENT_SECRET = "join-code-drive-dummy";
delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:3967";
const PW = "join-code-drive-password";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};
async function waitFor(what, cond, ms = 20000) {
  const s = Date.now();
  while (Date.now() - s < ms) { let v = false; try { v = cond(); } catch { v = false; } if (v) return true; await sleep(150); }
  console.log("  .. waited out:", what);
  return false;
}

await import("../server/dist/index.js");
await sleep(2500);

async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
try { db.exec("ALTER TABLE awakened ADD COLUMN greeter INTEGER NOT NULL DEFAULT 0"); } catch { /* fresh-DB stand-up */ }
const partEl = (name, category, power, toughness, element) => Number(db.prepare(
  "INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, 'common', ?, ?, ?, ?, 'image/png', ?)")
  .run(name, category, power, toughness, element, `joincode/${name}.png`, Date.now()).lastInsertRowid);
const mkKin = (ownerKey, ownerName, name, parts) => {
  const comp = JSON.stringify(parts.map(([category, element, power, toughness]) => ({
    source_id: `db:${partEl(`${name} ${category}`, category, power, toughness, element)}`,
    name: `${name} ${category}`, category, rarity: "common", power, toughness, element,
  })));
  return Number(db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, created_at) VALUES (?, ?, ?, ?, 'tender', ?, ?, ?)")
    .run(name, name, "joincode/awokin.png", comp, ownerName, ownerKey, Date.now()).lastInsertRowid);
};
const stdParts = (el, power, toughness) => [["body", el, power, toughness], ["arms", el, power, toughness], ["head", el, power, toughness]];
const ringOf = (q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
async function makeTender(name) {
  const claim = await call("claimTender", { password: PW, tenderName: name });
  const tenderId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(claim.tender.code).id;
  const ownerKey = `tender:${tenderId}`;
  db.prepare("INSERT INTO tender_progress (owner_key, total_exp, lifetime_wakes, class_key, hp, updated_at) VALUES (?, 3800, 12, 'warden', 100, ?)")
    .run(ownerKey, Date.now());
  db.prepare("INSERT INTO tender_resources (owner_key, energy, updated_at) VALUES (?, 500, ?) ON CONFLICT(owner_key) DO UPDATE SET energy = 500")
    .run(ownerKey, Date.now());
  const kinIds = [];
  for (const w of ["Wake One", "Wake Two", "Wake Three"]) kinIds.push(mkKin(ownerKey, name, `${name} ${w}`, stdParts("sky", 2, 2)));
  await call("addToParty", { awakenedId: kinIds[0] }, claim.token);
  await call("ensureFirstSeed", {}, claim.token);
  await call("getTerritory", {}, claim.token);
  const have = new Set(db.prepare("SELECT q, r FROM territory_tiles WHERE owner_key = ? AND COALESCE(z, 0) = 0").all(ownerKey).map(t => `${t.q},${t.r}`));
  const ins = db.prepare("INSERT INTO territory_tiles (owner_key, q, r, element, cursed, curse_hp, curse_max_hp, created_at) VALUES (?, ?, ?, ?, 1, ?, ?, ?)");
  const els = ["root", "tide", "sky", "stone", "fire"];
  for (let q = -6; q <= 6; q++) for (let r = -6; r <= 6; r++) {
    if (ringOf(q, r) > 6 || have.has(`${q},${r}`)) continue;
    const hp = 10 + ringOf(q, r) * 2;
    ins.run(ownerKey, q, r, els[Math.abs(q * 7 + r * 3) % 5], hp, hp, Date.now());
  }
  db.prepare("UPDATE territory_tiles SET cursed = 0, element = 'sky', curse_hp = NULL, curse_max_hp = NULL WHERE owner_key = ? AND q = 0 AND r = 0 AND COALESCE(z, 0) = 0").run(ownerKey);
  const seed = db.prepare("SELECT s.id FROM star_seeds s JOIN first_seed_events e ON e.seed_id = s.id WHERE e.owner_key = ?").get(ownerKey);
  db.prepare("UPDATE star_seeds SET level = 3, fed_energy = 47 WHERE id = ?").run(seed.id);
  db.prepare("UPDATE first_seed_events SET state = 'done' WHERE owner_key = ?").run(ownerKey);
  return { token: claim.token, tenderId, ownerKey, name };
}
const HOST = await makeTender("Code Host");
const GUEST = await makeTender("Code Guest");
const SECOND = await makeTender("Second Guest");
const THIRD = await makeTender("Third Guest");

class Actor {
  constructor() { this.state = null; this.you = null; this.errors = []; this.joinErrors = []; }
  async join(join, room) {
    this.ws = new WebSocket("ws://127.0.0.1:3967/table/ws");
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (ev) => {
      try {
        const m = JSON.parse(String(ev.data));
        if (m.type === "state") { this.state = m.state; if (m.you) this.you = m.you; }
        else if (m.type === "error") this.errors.push(String(m.message ?? ""));
        else if (m.type === "joinError") this.joinErrors.push(m);
      } catch { /* torn frame */ }
    };
    this.ws.send(JSON.stringify({ type: "join", room, ...join }));
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  close() { try { this.ws.close(); } catch { /* gone */ } }
}
async function watchRoom(roomId) {
  const w = new Actor();
  await w.join({ watch: true, name: "Code Watcher" }, roomId);
  await waitFor(`watcher sees ${roomId}`, () => !!w.state);
  return w;
}

async function openPage(browser, token, url) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 950, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.log("[pageerror:join-code]", String(e).slice(0, 200)));
  if (token) await page.evaluateOnNewDocument((tok) => { window.localStorage.setItem("awoken-tender-token", tok); }, token);
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  return page;
}
async function clickButtonWithText(page, text, ms = 25000) {
  const found = await page.waitForFunction(
    (t) => [...document.querySelectorAll("button")].some((b) => (b.textContent || "").includes(t)),
    { timeout: ms }, text).then(() => true).catch(() => false);
  if (!found) return false;
  return page.evaluate((t) => {
    const b = [...document.querySelectorAll("button")].find((x) => (x.textContent || "").includes(t));
    if (b) { b.click(); return true; }
    return false;
  }, text);
}
const pageText = (page) => page.evaluate(() => document.body.innerText);
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio"] });

console.log("§A the host opens her homeland in the Room seat; her code stands in the furniture");
const hostPage = await openPage(browser, HOST.token, `${BASE}/table?land=homeland`);
const codeShown = await hostPage.waitForSelector(".join-code-shown", { timeout: 40000 }).then(() => true).catch(() => false);
const code1 = codeShown ? await hostPage.evaluate(() => document.querySelector(".join-code-shown")?.textContent?.trim() ?? "") : "";
ok("§A join code shown to host, six unambiguous letters", /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/.test(code1), code1);
ok("§A furniture names the host's homeland", (await pageText(hostPage)).includes(`${HOST.name}'s homeland`));
await hostPage.screenshot({ path: `${OUT}/a-host-join-code.png` });

console.log("§B guest enters the code at the door");
const guestPage = await openPage(browser, GUEST.token, `${BASE}/table`);
await guestPage.waitForSelector("#room-join-code", { timeout: 30000 });
await guestPage.screenshot({ path: `${OUT}/b-join-with-a-code-door.png` });
await guestPage.type("#room-join-code", code1.toLowerCase());
ok("§B guest taps Join that world", await clickButtonWithText(guestPage, "Join that world"));
const guestLanded = await guestPage.waitForFunction(
  (hostName) => document.body.innerText.includes(`${hostName}'s homeland`),
  { timeout: 30000 }, HOST.name).then(() => true).catch(() => false);
ok("§B guest lands in the host's world", guestLanded, (await pageText(guestPage)).slice(0, 300));
await hostPage.bringToFront();
const hostSeesGuest = await hostPage.waitForFunction(
  (guestName) => document.body.innerText.includes(guestName),
  { timeout: 20000 }, GUEST.name).then(() => true).catch(() => false);
ok("§B host sees the guest arrive in the party", hostSeesGuest);
ok("§B guest furniture carries no join code",
  await guestPage.evaluate(() => !document.querySelector(".join-code-shown")));
await guestPage.screenshot({ path: `${OUT}/b-guest-landed.png` });

console.log("§C wrong code refused plainly; invite link road unchanged");
{
  const page = await openPage(browser, SECOND.token, `${BASE}/table`);
  await page.waitForSelector("#room-join-code", { timeout: 30000 });
  await page.type("#room-join-code", "ZZZZZZ");
  await clickButtonWithText(page, "Join that world");
  const refused = await page.waitForFunction(
    () => document.body.innerText.includes("No open world answers to that code"),
    { timeout: 25000 }).then(() => true).catch(() => false);
  const text = await pageText(page);
  ok("§C wrong code: plain refusal, host/world not revealed", refused && !text.includes(HOST.name), text.slice(0, 300));
  await page.close();
  const linkPage = await openPage(browser, SECOND.token, `${BASE}/table?room=homeland-${HOST.tenderId}`);
  const viaLink = await linkPage.waitForFunction(
    (hostName) => document.body.innerText.includes(`${hostName}'s homeland`),
    { timeout: 30000 }, HOST.name).then(() => true).catch(() => false);
  ok("§C invite-link room road still seats in the host's room", viaLink);
  await linkPage.close();
}

console.log("§D word-kept land still asks its word");
await hostPage.evaluate(() => {
  const input = [...document.querySelectorAll("input")].find(i => i.placeholder === "Set a word");
  if (input) { input.focus(); }
});
await hostPage.keyboard.type("code-word");
ok("§D host sets the door's word", await clickButtonWithText(hostPage, "Set the word", 10000));
await sleep(800);
{
  const page = await openPage(browser, THIRD.token, `${BASE}/table`);
  await page.waitForSelector("#room-join-code", { timeout: 30000 });
  await page.type("#room-join-code", code1);
  await clickButtonWithText(page, "Join that world");
  const asked = await page.waitForFunction(
    () => document.body.innerText.includes("A word keeps this homeland"),
    { timeout: 25000 }).then(() => true).catch(() => false);
  ok("§D code arrival asked for the word (code unlocked nothing)", asked);
  await page.type(".door-input", "code-word");
  await clickButtonWithText(page, "Speak it, and sit");
  const landed = await page.waitForFunction(
    (hostName) => document.body.innerText.includes(`${hostName}'s homeland`),
    { timeout: 30000 }, HOST.name).then(() => true).catch(() => false);
  ok("§D speaking the word seats her in the host's world", landed);
  await page.close();
}

console.log("§E strike, mint anew; Test Ground seated switch by code");
ok("§E host strikes the code", await clickButtonWithText(hostPage, "Strike the code", 10000));
await sleep(800);
{
  const res = await fetch(`${BASE}/api/room/enter`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-tender-token": SECOND.token },
    body: JSON.stringify({ door: "code", joinCode: code1, password: "code-word" }),
  });
  const data = await res.json().catch(() => ({}));
  ok("§E struck code is dead", res.status === 404 && String(data.error).includes("No open world answers"), JSON.stringify(data));
}
ok("§E host mints a new code", await clickButtonWithText(hostPage, "Mint a join code", 10000));
await sleep(800);
const code2 = await hostPage.evaluate(() => document.querySelector(".join-code-shown")?.textContent?.trim() ?? "");
ok("§E new code stands, different from struck", /^[A-Z0-9]{6}$/.test(code2) && code2 !== code1, `${code1} -> ${code2}`);
{
  // The old Table (Test Ground) road: host opens a land there,
  // a seated guest switches rooms by its code.
  const h = new Actor();
  await h.join({ tenderToken: HOST.token }, "code-den");
  await waitFor("host seated at Test Ground", () => !!h.you);
  h.send({ type: "beaconOpen", privacy: "password", password: "table-word" });
  ok("§E Test Ground host code minted on open",
    await waitFor("table join code", () => /^[A-Z0-9]{6}$/.test(h.you?.joinCode?.code ?? "")),
    JSON.stringify(h.you?.joinCode));
  const tableCode = h.you.joinCode.code;
  const a = new Actor();
  await a.join({ tenderToken: SECOND.token }, "the-table");
  await waitFor("second seated in the-table", () => !!a.you);
  a.send({ type: "switchRoom", joinCode: tableCode });
  ok("§E switch without word refused, word asked",
    await waitFor("needs word", () => a.errors.some(e => e.includes("kept by a word"))));
  a.send({ type: "switchRoom", joinCode: tableCode, tablePassword: "table-word" });
  ok("§E switch with code + word lands on host land",
    await waitFor("switched", () => a.state?.hosted?.hostName === HOST.name));
  ok("§E guest payload carries no join code", a.you?.joinCode == null, JSON.stringify(a.you?.joinCode));
  a.close(); h.close();
}

console.log("§F host leaves: the code dies with the open world");
ok("§F host leaves the Table", await clickButtonWithText(hostPage, "Leave the Table", 10000));
await sleep(1000);
{
  const res = await fetch(`${BASE}/api/room/enter`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-tender-token": GUEST.token },
    body: JSON.stringify({ door: "code", joinCode: code2, password: "code-word" }),
  });
  const data = await res.json().catch(() => ({}));
  ok("§F closed world's code is dead", res.status === 404 && String(data.error).includes("No open world answers"), JSON.stringify(data));
}

await guestPage.close().catch(() => {});
await hostPage.close().catch(() => {});
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
