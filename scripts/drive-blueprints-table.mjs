// DRIVE — BLUEPRINTS AT THE DISCORD TABLE (Nigel,
// 2026-12-20 19:46: "disord is supposed to be the same
// game it should also be effected by the blueprint
// system"). In the real Table seat (WebSocket rooms, the
// real referee): a behaviour graph given to a kind steers
// that kind at the Table — hold stops it, flee+pace runs
// it, mend mends it, bite multiplies its claw — for a
// cursed species, a sized species body, and the Table's
// own dealt kind (tangle). Taking the graph away restores
// standing steering. A Heal spell graph's reach, roll,
// cost and mend all bite at the Table cast door.
// Graph saving/attaching rides the workshop doors (the
// editor itself is proven in drive-blueprints.mjs);
// positions/hp are white-box staged, behaviour asserted
// is always the server's, read off the wire.
// Run (after npm run build): node scripts/drive-blueprints-table.mjs
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";
import { WebSocket } from "ws";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-bp-table-"));
process.env.PORT = "39994";
process.env.WORKSHOP_PASSWORD = "bp-table-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39994";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };

await import("../server/dist/index.js");
await sleep(2500);
async function call(action, args, token, workshop) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}),
      ...(workshop ? { "x-workshop-token": workshop } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data?.data ?? data, raw: data };
}
const db = new Database(join(process.env.DATA_DIR, "app.db"));
try { db.exec("ALTER TABLE awakened ADD COLUMN greeter INTEGER NOT NULL DEFAULT 0"); } catch { /* fresh stand-up */ }
const now = Date.now();
const claim = (await call("claimTender", { password: "bp-table-drive-pw", tenderName: "BpTable" })).data;
const tenderId = db.prepare("SELECT id FROM tenders WHERE code=?").get(claim.tender.code).id;
const ownerKey = `tender:${tenderId}`, token = claim.token;
const partEl = (name, category, power, toughness, element) => Number(db.prepare(
  "INSERT INTO layer_assets (name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?,?, 'common',?,?,?,?,'image/png',?)")
  .run(name, category, power, toughness, element, `bpt/${name}.png`, now).lastInsertRowid);
const mkKin = (name, parts) => Number(db.prepare(
  "INSERT INTO awakened (name,minted_name,image_blob_key,composition_json,collection,owner_name,owner_key,created_at) VALUES (?,?, 'bpt/one.png',?,'tender','BpTable',?,?)")
  .run(name, name, JSON.stringify(parts.map(([category, element, power, toughness]) => ({
    source_id: `db:${partEl(`${name} ${category}`, category, power, toughness, element)}`,
    name: `${name} ${category}`, category, rarity: "common", power, toughness, element }))), ownerKey, now).lastInsertRowid);
for (const w of ["Wake One", "Wake Two", "Wake Three"]) mkKin(w, [["body", "sky", 2, 2], ["arms", "sky", 2, 2], ["head", "sky", 2, 2]]);
db.prepare("INSERT INTO tender_progress (owner_key,total_exp,lifetime_wakes,hp,updated_at) VALUES (?,38000,3,100,?) ON CONFLICT(owner_key) DO UPDATE SET total_exp=38000").run(ownerKey, now);
await call("chooseClass", { classKey: "warden" }, token);
db.prepare("INSERT INTO spell_unlocks (owner_key,spell_key,unlocked_at) VALUES (?,?,?) ON CONFLICT DO NOTHING").run(ownerKey, "heal", now);
const heroId = mkKin("BpHero", [["body", "root", 1, 30], ["arms", "root", 1, 30], ["head", "root", 1, 30]]);
for (let i = 0; i < 8; i++) mkKin(`Bench ${i}`, [["body", "sky", 2, 2], ["arms", "sky", 0, 2], ["head", "sky", 0, 2]]);

const unlock = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ password: "bp-table-drive-pw" }) }).then(r => r.json());
const wtoken = unlock.token ?? unlock.data?.token;
check("workshop unlocks", !!wtoken);
const shelf0 = (await call("getBlueprintShelf", {}, null, wtoken)).data;
check("shelf offers Table's own kinds too", ["walker", "hollow", "unraveler", "tangle"].every(k =>
  shelf0.targets.behaviour.some(t => t.target === `enemy:${k}`)), JSON.stringify(shelf0.targets.behaviour.map(t => t.target)));
check("no node text says homeland-only", !JSON.stringify(shelf0.nodes).includes("homeland-only")
  && shelf0.nodes.find(n => n.type === "reach").plain.includes("both grounds")
  && shelf0.nodes.find(n => n.type === "roll").plain.includes("both grounds"));

async function saveGraph(name, kind, nodes, wires) {
  const out = await call("saveBlueprintGraph", { name, kind, doc: { nodes, wires } }, null, wtoken);
  if (!out.data?.id) throw new Error(`save ${name}: ${JSON.stringify(out.raw)}`);
  return out.data.id;
}
const node = (id, type, values = {}) => ({ id, type, x: 0, y: 0, values });
const wire = (f, t, port = "then") => ({ id: `${f}-${t}`, fromNode: f, fromPort: port, toNode: t });
const holdG = await saveGraph("Hold still", "behaviour", [node("s", "start"), node("h", "hold")], [wire("s", "h")]);
const fleeG = await saveGraph("Run fast", "behaviour",
  [node("s", "start"), node("p", "pace", { mult: 3 }), node("f", "flee")], [wire("s", "p"), wire("p", "f")]);
const mendG = await saveGraph("Mend when hurt", "behaviour",
  [node("s", "start"), node("q", "if_hurt", { pct: 95 }), node("m", "mend", { perSec: 5 }), node("h", "hold"), node("c", "chase")],
  [wire("s", "q"), wire("q", "m"), wire("m", "h"), wire("q", "c", "otherwise")]);
const biteG = await saveGraph("Bite thrice", "behaviour",
  [node("s", "start"), node("b", "bite", { mult: 3 }), node("h", "hold")], [wire("s", "b"), wire("b", "h")]);
const healG = await saveGraph("Heal far, sure, dear, deep", "spell",
  [node("s", "cast_start"), node("c", "cost", { delta: 3 }), node("r", "reach", { bonus: 3 }),
   node("o", "roll", { bonus: 10 }), node("h", "heal_more", { bonus: 5 })],
  [wire("s", "c"), wire("c", "r"), wire("r", "o"), wire("o", "h")]);
const wildG = await saveGraph("Heal wild", "spell",
  [node("s", "cast_start"), node("r", "reach", { bonus: 3 }), node("o", "roll", { bonus: -5 })],
  [wire("s", "r"), wire("r", "o")]);
const attach = (target, graphId) => call("attachBlueprintGraph", { target, graphId }, null, wtoken);

const { issueTableToken, partyBattleSeatFor } = await import("../server/dist/table.js");
const tt = issueTableToken({ id: "bp-discord-1", name: "BpTable" });
const bindOut = await call("getTableBindCode", {}, token); const bindCode = bindOut.data?.code ?? bindOut.code;
const bindRes = await fetch(`${BASE}/api/table/bind`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: tt, code: bindCode }) });
check("table seat binds to the Tender", bindRes.ok, `status=${bindRes.status} code=${bindCode}`);

function client(label) {
  const ws = new WebSocket("ws://127.0.0.1:39994/table/ws");
  const c = { label, ws, state: null, you: null, errors: [] };
  ws.on("message", (raw) => { try { const m = JSON.parse(String(raw));
    if (m.type === "state") { c.state = m.state; if (m.you) c.you = m.you; }
    else if (m.type === "error" || m.type === "joinError") c.errors.push(String(m.message ?? ""));
  } catch { /* torn */ } });
  c.send = (o) => ws.send(JSON.stringify(o));
  c.join = (msg) => new Promise((resolve, reject) => {
    const to = setTimeout(() => reject(new Error(`${label} join timeout ${c.errors.join("|")}`)), 15000);
    ws.on("open", () => { c.send({ type: "join", ...msg });
      const iv = setInterval(() => { if (c.state) { clearInterval(iv); clearTimeout(to); resolve(); } }, 100); });
  });
  c.waitFor = async (fn, what, ms = 20000) => { const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { if (c.state && fn(c)) return true; } catch { /* retry */ } await sleep(150); }
    throw new Error(`${label} wait ${what}; errors=${c.errors.slice(-3).join("|")}`); };
  return c;
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ── Campaign room: behaviour graphs steer Table dark ──
const st = client("ST"); await st.join({ devName: "Story", room: "campaign-bp" });
st.send({ type: "claimStoryteller" });
await st.waitFor(c => c.state.campaign?.storytellerKey === c.you.key, "claim");
const me = client("ME"); await me.join({ authToken: tt, room: "campaign-bp" });
await me.waitFor(c => !!c.you, "seat");
for (let i = 0; i < 15 && !(me.state.field ?? []).some(u => u.name === "BpHero"); i++) {
  me.send({ type: "summonCast", awakenedId: heroId }); await sleep(900);
}
await me.waitFor(c => (c.state.field ?? []).some(u => u.name === "BpHero"), "hero stands");
// Control: a walker with no graph steers (moves) at the Table.
st.send({ type: "stPlaceFoe", kind: "walker", hex: "4,0" });
await me.waitFor(c => (c.state.dark ?? []).some(e => e.kind === "walker"), "walker placed");
const room = partyBattleSeatFor(ownerKey).room;
const hero = () => [...room.field.values()].find(u => u.card.name === "BpHero");
hero().hp = hero().maxHp = 500; hero().shield = 0; hero().maxShield = 0; hero().target = null;
const darkOf = (kind) => [...room.dark.values()].find(e => e.kind === kind);
darkOf("walker").hp = darkOf("walker").maxHp = 300;
await sleep(600);
const w0 = { ...darkOf("walker").pos };
await sleep(2200);
const w1 = { ...darkOf("walker").pos };
check("control: ungraphed walker moves at the Table", dist(w0, w1) > 8, `${JSON.stringify(w0)} -> ${JSON.stringify(w1)}`);

// Hold graph: it stops.
await attach("enemy:walker", holdG);
await sleep(600);
const h0 = { ...darkOf("walker").pos };
await sleep(2200);
check("hold graph stops the Table walker", dist(h0, darkOf("walker").pos) < 1.5,
  `${JSON.stringify(h0)} -> ${JSON.stringify(darkOf("walker").pos)}`);

// Sized body wears the species graph.
st.send({ type: "stPlaceFoe", kind: "walker_m", hex: "0,4" });
await me.waitFor(c => (c.state.dark ?? []).some(e => e.kind === "walker_m"), "walker_m placed");
darkOf("walker_m").hp = darkOf("walker_m").maxHp = 300;
await sleep(500);
const m0 = { ...darkOf("walker_m").pos };
await sleep(2000);
check("walker_m wears the walker graph (holds)", dist(m0, darkOf("walker_m").pos) < 1.5,
  `${JSON.stringify(m0)} -> ${JSON.stringify(darkOf("walker_m").pos)}`);

// The Table's own dealt kind wears its own graph.
st.send({ type: "stPlaceFoe", kind: "tangle", hex: "-4,0" });
await me.waitFor(c => (c.state.dark ?? []).some(e => e.kind === "tangle"), "tangle placed");
darkOf("tangle").hp = darkOf("tangle").maxHp = 300;
await attach("enemy:tangle", holdG);
await sleep(500);
const t0 = { ...darkOf("tangle").pos };
await sleep(2000);
check("hold graph stops the Table tangle", dist(t0, darkOf("tangle").pos) < 1.5,
  `${JSON.stringify(t0)} -> ${JSON.stringify(darkOf("tangle").pos)}`);

// Flee + pace: distance from the hero grows, fast.
await attach("enemy:walker", fleeG);
const f0 = dist(darkOf("walker").pos, hero().pos);
await sleep(2000);
const f1 = dist(darkOf("walker").pos, hero().pos);
check("flee+pace graph runs the walker from the Awokin", f1 > f0 + 40, `dist ${f0.toFixed(0)} -> ${f1.toFixed(0)}`);

// Mend when hurt.
const wk = darkOf("walker");
wk.hp = 2; wk.maxHp = 300;
await attach("enemy:walker", mendG);
await sleep(2200);
check("mend graph mends the Table walker", wk.hp > 6, `hp=${wk.hp.toFixed(1)}`);

// Bite: pinned dice, control claw vs graphed claw.
const realRandom = Math.random;
async function clawLoss() {
  room.workings = [];
  hero().card.element = "sky"; hero().follow = false; hero().stance = undefined;
  hero().hp = hero().maxHp = 500; hero().shield = 0; hero().target = null;
  wk.pos = { x: hero().pos.x + 40, y: hero().pos.y }; wk.target = null; wk.hp = wk.maxHp = 300;
  wk.nextStrike = 0; wk.pinnedUntil = 0;
  Math.random = () => 0.99;
  const before = hero().hp;
  await sleep(1600);
  Math.random = realRandom;
  return before - hero().hp;
}
await attach("enemy:walker", holdG);
const controlLoss = await clawLoss();
await attach("enemy:walker", biteG);
const graphedLoss = await clawLoss();
check("bite graph migrates to Attack and multiplies the Table claw", controlLoss > 0 && graphedLoss > controlLoss * 2,
  `control=${controlLoss.toFixed(1)} graphed=${graphedLoss.toFixed(1)}`);


// ACTION NODES at the Table: summon / launch / attack.
const summonG = await saveGraph("Summon ghost creepers", "behaviour",
  [node("s","start"), node("x","summon",{kind:"creeper",ghost:true,size:"medium",count:2,cap:3,cooldown:1}), node("h","hold")],
  [wire("s","x"), wire("x","h")]);
await attach("enemy:walker", summonG);
await sleep(2500);
let kids = [...room.dark.values()].filter(e=>e.bpParent===wk.id);
check("summon calls ghost medium creepers at the Table", kids.length>=2 && kids.every(k=>k.kind==="creeper_m"&&k.bpGhost), JSON.stringify(kids.map(k=>k.kind)));
const launchG = await saveGraph("Launch stone", "behaviour",
  [node("s","start"), node("x","launch",{projectile:"stone",count:3,range:6,harm:2,cooldown:60}), node("h","hold")],
  [wire("s","x"), wire("x","h")]);
hero().hp = hero().maxHp = 500; hero().shield = 0; hero().target = null;
wk.pos = { x: hero().pos.x + 3*69, y: hero().pos.y }; wk.target = null;
await attach("enemy:walker", launchG);
await sleep(3000);
check("launch volley lands harm at the Table", hero().hp <= 500-6, `hp=${hero().hp}`);
// Attack reach: 2 hexes out, standing claw cannot reach; Attack reach 2.5 can.
const attackG = await saveGraph("Attack far", "behaviour",
  [node("s","start"), node("a","attack",{mult:3,reach:2.5,cooldown:1}), node("h","hold")],
  [wire("s","a"), wire("a","h")]);
for (const k of [...room.dark.values()]) if (k!==wk) room.dark.delete(k.id);
hero().hp = hero().maxHp = 500; hero().shield = 0; hero().target = null;
wk.pos = { x: hero().pos.x + 2*69, y: hero().pos.y }; wk.target = null; wk.nextStrike = 0;
await attach("enemy:walker", holdG);
await sleep(2000);
const holdLoss = 500 - hero().hp;
hero().hp = 500; wk.pos = { x: hero().pos.x + 2*69, y: hero().pos.y }; wk.nextStrike = 0;
Math.random = () => 0.99;
await attach("enemy:walker", attackG);
await sleep(2500);
Math.random = realRandom;
check("attack node strikes at its reach at the Table", (500-hero().hp) > holdLoss + 5, `holdLoss=${holdLoss} hp=${hero().hp}`);

// Detach: standing steering returns.
await attach("enemy:walker", null);
wk.pos = { ...wk.homePos }; wk.target = null;
await sleep(500);
const d0 = { ...wk.pos };
await sleep(2200);
check("taking graph away restores Table steering", dist(d0, wk.pos) > 8,
  `${JSON.stringify(d0)} -> ${JSON.stringify(wk.pos)}`);
await attach("enemy:tangle", null);

// EVENT NODES at the Table: hurt reaction, death-spawn + volley.
const eventG = await saveGraph("Hurt and death", "behaviour", [
  node("hu","when_hurt"), node("hs","summon",{kind:"creeper",ghost:true,size:"small",count:1,cap:2,cooldown:1}),
  node("di","when_dies"), node("ds","summon",{kind:"fray",ghost:false,size:"small",count:1,cap:2,cooldown:1}),
  node("dl","launch",{projectile:"shard",count:2,range:6,harm:3,cooldown:1})],
  [wire("hu","hs"), wire("di","ds"), wire("ds","dl")]);
for (const k of [...room.dark.values()]) if (k!==wk) room.dark.delete(k.id);
wk.hp = wk.maxHp = 300; wk.bpHpSeen = 300;
wk.pos = { x: hero().pos.x + 2*69, y: hero().pos.y }; wk.target = null;
await attach("enemy:walker", eventG);
await sleep(600);
wk.hp -= 5; // a blow lands; referee beat runs the hurt road
await sleep(1500);
kids = [...room.dark.values()].filter(e=>e.bpParent===wk.id);
check("when hurt at the Table: ghost creeper summoned in reaction",
  kids.some(k=>k.kind==="creeper"&&k.bpGhost), JSON.stringify(kids.map(k=>k.kind)));
hero().hp = hero().maxHp = 500; hero().shield = 0; hero().target = null;
wk.hp = 1; wk.bpHpSeen = 1;
wk.pos = { x: hero().pos.x + 40, y: hero().pos.y }; wk.target = null; wk.nextStrike = 0;
Math.random = () => 0.99;
for (let i=0;i<16 && room.dark.has(wk.id);i++) await sleep(700);
Math.random = realRandom;
await sleep(1800);
kids = [...room.dark.values()].filter(e=>e.bpParent===wk.id);
check("when dies at the Table: death-spawn fray stands", kids.some(k=>k.kind==="fray"),
  JSON.stringify(kids.map(k=>k.kind)));
check("when dies at the Table: dying volley lands harm", hero().hp <= 500-6, `hp=${hero().hp}`);
await attach("enemy:walker", null);



// ── Same Table seat: Heal graph reach/roll/cost/mend ──
const me2 = me;
const room2 = room;
const seat2 = partyBattleSeatFor(ownerKey).player;
const hero2 = hero();
seat2.healTier = 1;
const stageFar = () => {
  hero2.hp = 400; hero2.maxHp = 500; hero2.shield = 0; hero2.maxShield = 0; hero2.target = null;
  hero2.follow = false; hero2.stance = undefined; seat2.target = null;
  hero2.pos = { x: seat2.pos.x + 14 * 69, y: seat2.pos.y };
  seat2.energy = 100;
};
// Control: 14 hexes is beyond standing Heal reach (ring 12).
stageFar();
const errBefore = me2.errors.length;
me2.send({ type: "castHeal", point: { ...hero2.pos } });
await sleep(900);
check("control: Heal refused beyond 12 hexes at the Table",
  me2.errors.slice(errBefore).some(e => /Heal reaches 12 hexes/.test(e)),
  `${me2.errors.slice(errBefore).join("|")} class=${seat2.classKey} seatPos=${JSON.stringify(seat2.pos)} heroPos=${JSON.stringify(hero2.pos)} tale=${(me2.state.tale ?? []).slice(-2).map(t => t.text ?? t).join("|")}`);
// Graphed: reach +3 lands it, cost 5, mend carries +5.
await attach("spell:heal", healG);
stageFar();
const taleBefore = (me2.state.tale ?? []).length;
me2.send({ type: "castHeal", point: { ...hero2.pos } });
await me2.waitFor(c => (c.state.tale ?? []).slice(taleBefore).some(t => /mends BpHero/.test(t.text ?? t)), "graphed heal lands", 8000)
  .catch(() => {});
const tale = (me2.state.tale ?? []).slice(taleBefore).map(t => t.text ?? t).join(" | ");
const restored = Number(/— (\d+) restored/.exec(tale)?.[1] ?? 0);
check("reach+roll graph lands Heal at 14 hexes, mend +5 rides", restored >= 6, tale.slice(0, 200));
check("cost graph charges 5 at the Table", seat2.energy <= 95 && seat2.energy > 90, `energy=${seat2.energy}`);
// Roll node the other way: tale names the graphed modifier.
await attach("spell:heal", wildG);
let wildTale = "";
for (let i = 0; i < 8 && !/unravels/.test(wildTale); i++) {
  stageFar();
  const tb = (me2.state.tale ?? []).length;
  me2.send({ type: "castHeal", point: { ...hero2.pos } });
  await sleep(900);
  wildTale = (me2.state.tale ?? []).slice(tb).map(t => t.text ?? t).join(" | ");
}
check("roll graph bites at the Table (modifier in the tale)", /unravels — rolled \d+ −8 against DC/.test(wildTale), wildTale.slice(0, 200));
await attach("spell:heal", null);

console.log(`\nBLUEPRINT TABLE DRIVE: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
