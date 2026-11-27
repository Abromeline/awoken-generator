// MULTIPLAYER, BUILD 1 — THE DRIVE (Nigel, ruled 2026-11-27).
// Ranked bouts against another Tender's real team, fought
// anytime: the tenders list, the start that deals the defender's
// top twelve, and the one-use report that closes the match.
//
//   §A THE LIST: no session → 403; a buyer sees every buyer with
//      a 0–0 record on BOTH ranks (Nigel's two-ranks ruling,
//      2026-11-27: the AI rank and the player rank stand apart),
//      their own row marked; a Tender without the buy-in is not
//      on the list and cannot read it.
//   §B THE START: no session → 403; against a Tender without
//      the buy-in → refused; against oneself → refused; against
//      a buyer with a roster → a match, a token, and the
//      defender's top twelve in the roster door's own shape,
//      strongest first.
//   §C THE REPORT: a wrong token is refused and the match
//      stands open; the defender cannot report the challenger's
//      match; the challenger's 'win' lands exactly once — the
//      standings then read 1–0 and 0–1 — and a second report
//      is refused.
// Run AFTER `npm run build:server`:
//   node scripts/drive-mp-async.mjs
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-mp-"));
const PORT = "39993";
const BASE = `http://127.0.0.1:${PORT}`;
const PW = "mp-drive-password";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

function startServer() {
  const child = spawn("node", ["server/dist/index.js"], {
    cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, DATA_DIR, PORT },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  return { child, log: () => log };
}
async function waitUp(child, log) {
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) { console.error("server exited:\n", log()); process.exit(1); }
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) return; } catch { /* not up */ }
    await sleep(500);
  }
  console.error("server never came up:\n", log());
  process.exit(1);
}
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} -> ${res.status}: ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
async function mp(path, { method = "GET", token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

/* ── CLAIM THREE TENDERS ──────────────────────────────── */
let srv = startServer();
await waitUp(srv.child, srv.log);
const claimA = await call("claimTender", { password: PW, tenderName: "Mp Challenger" });
const claimB = await call("claimTender", { password: PW, tenderName: "Mp Defender" });
const claimC = await call("claimTender", { password: PW, tenderName: "Mp Outsider" });
srv.child.kill("SIGTERM");
await sleep(500);

/* ── SEED: buy-ins for A and B, rosters for both ──────── */
{
  const db = new Database(join(DATA_DIR, "app.db"));
  const idOf = (code) => db.prepare("SELECT id FROM tenders WHERE code = ?").get(code).id;
  var idA = idOf(claimA.tender.code);
  var idB = idOf(claimB.tender.code);
  var idC = idOf(claimC.tender.code);
  const now = Date.now();
  const insEnt = db.prepare("INSERT INTO beta_entitlements (tender_id, stripe_session_id, purchased_at) VALUES (?, ?, ?)");
  insEnt.run(idA, "drive:mp:a", now);
  insEnt.run(idB, "drive:mp:b", now);
  // Rosters composed from the game's own piece manifest, the
  // roster-door drive's pattern: real db: piece ids, real stats.
  const manifest = JSON.parse(readFileSync("/home/hatch/workspace/sphere-arena-godot/data/pieces.json", "utf8"));
  const pieces = manifest.pieces ?? manifest;
  const bySlot = {};
  for (const p of pieces) (bySlot[p.slot] ??= []).push(p);
  const STATS = { common: [1, 2], uncommon: [2, 3], rare: [3, 5], mythic: [5, 8] };
  const insAsset = db.prepare("INSERT OR IGNORE INTO layer_assets (id, name, category, rarity, power, toughness, element, image_blob_key, mime_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'image/png', ?)");
  const used = new Set();
  const ref = (p) => {
    const [pw, tg] = STATS[p.rarity];
    if (!used.has(p.id)) {
      used.add(p.id);
      insAsset.run(p.id, p.name, p.slot, p.rarity, pw, tg, p.element, `proof/${p.id}.png`, now);
    }
    return { source_id: `db:${p.id}`, name: p.name, category: p.slot, rarity: p.rarity, power: pw, toughness: tg, element: p.element };
  };
  const compose = (i) => {
    const layers = [ref(bySlot.background[i % bySlot.background.length])];
    if (i % 3 === 0) layers.push(ref(bySlot.aspect[i % bySlot.aspect.length]));
    layers.push(ref(bySlot.body[i % bySlot.body.length]));
    layers.push(ref(bySlot.arms[i % bySlot.arms.length]));
    layers.push(ref(bySlot.head[i % bySlot.head.length]));
    return layers;
  };
  const insAw = db.prepare("INSERT INTO awakened (name, minted_name, image_blob_key, composition_json, collection, owner_name, owner_key, identity_key, iteration, flavor_text, story_count, field_born, greeter, created_at, dispersed_until, experience, stat_points, spent_power, spent_toughness, bonus_power, bonus_toughness) VALUES (?, NULL, 'proof/flat.png', ?, 'tender', ?, ?, 'legacy', 0, 'Every form begins as scattered matter.', ?, 0, 0, ?, NULL, 0, 0, 0, 0, 0, 0)");
  // The defender fields FOURTEEN, each with its own story count,
  // so the top-twelve cut has something to prove.
  for (let i = 0; i < 14; i++) {
    insAw.run(`Defender Walker ${i + 1}`, JSON.stringify(compose(i)), "Mp Defender", `tender:${idB}`, i, now);
  }
  for (let i = 0; i < 3; i++) {
    insAw.run(`Challenger Walker ${i + 1}`, JSON.stringify(compose(i + 5)), "Mp Challenger", `tender:${idA}`, 0, now);
  }
  db.close();
  console.log(`seeded: A=${idA} B=${idB} C=${idC} (C holds no buy-in)`);
}

srv = startServer();
await waitUp(srv.child, srv.log);
const tokA = claimA.token, tokB = claimB.token, tokC = claimC.token;

/* ── §A THE LIST ──────────────────────────────────────── */
console.log("§A the list");
{
  const anon = await mp("/api/mp/tenders");
  ok("§A no session is refused (403)", anon.status === 403, String(anon.status));
  const outsider = await mp("/api/mp/tenders", { token: tokC });
  ok("§A a Tender without the buy-in is refused (403)", outsider.status === 403, String(outsider.status));
  const list = await mp("/api/mp/tenders", { token: tokA });
  ok("§A the challenger reads the list (200)", list.status === 200, JSON.stringify(list.data));
  const rows = list.data.tenders ?? [];
  const rowA = rows.find((r) => r.id === idA);
  const rowB = rows.find((r) => r.id === idB);
  ok("§A both buyers stand on the list, the outsider does not",
    !!rowA && !!rowB && !rows.some((r) => r.id === idC), JSON.stringify(rows));
  ok("§A the defender stands at 0–0 on both ranks",
    !!rowB && rowB.ai_wins === 0 && rowB.ai_losses === 0 && rowB.live_wins === 0 && rowB.live_losses === 0,
    JSON.stringify(rowB));
  ok("§A the caller's own row is marked, the defender's is not",
    !!rowA && rowA.you === true && !!rowB && rowB.you === false, JSON.stringify(rows));
}

/* ── §B THE START ─────────────────────────────────────── */
console.log("§B the start");
let matchId = 0, matchToken = "";
{
  const anon = await mp("/api/mp/start", { method: "POST", body: { defender_id: idB } });
  ok("§B no session is refused (403)", anon.status === 403, String(anon.status));
  const vsOutsider = await mp("/api/mp/start", { method: "POST", token: tokA, body: { defender_id: idC } });
  ok("§B a start against a Tender without the buy-in is refused (403)",
    vsOutsider.status === 403, String(vsOutsider.status));
  const vsSelf = await mp("/api/mp/start", { method: "POST", token: tokA, body: { defender_id: idA } });
  ok("§B a start against oneself is refused (400)", vsSelf.status === 400, String(vsSelf.status));
  // The expected top twelve, from the roster door's own read.
  const studio = await call("getStudio", {}, tokB);
  const all = studio.awakened ?? [];
  const expected = [...all]
    .sort((a, b) => (b.power + b.toughness) - (a.power + a.toughness))
    .slice(0, 12)
    .map((a) => a.id)
    .sort((x, y) => x - y);
  ok("§B the fixture defender's roster is fourteen strong", all.length === 14, String(all.length));
  const start = await mp("/api/mp/start", { method: "POST", token: tokA, body: { defender_id: idB } });
  ok("§B the start opens a match (200)", start.status === 200, JSON.stringify(start.data));
  matchId = start.data.match_id;
  matchToken = start.data.token;
  ok("§B the start deals a match id and a token",
    Number.isInteger(matchId) && matchId > 0 && typeof matchToken === "string" && matchToken.length >= 32,
    JSON.stringify(start.data).slice(0, 200));
  const roster = start.data.roster ?? [];
  ok("§B the roster is the defender's top twelve", roster.length === 12, String(roster.length));
  const gotIds = roster.map((a) => a.id).sort((x, y) => x - y);
  ok("§B the twelve are the strongest twelve of the fourteen",
    JSON.stringify(gotIds) === JSON.stringify(expected), `got ${gotIds} want ${expected}`);
  const measures = roster.map((a) => a.power + a.toughness);
  ok("§B the twelve arrive strongest first",
    measures.every((v, i) => i === 0 || measures[i - 1] >= v), measures.join(","));
  ok("§B the roster carries the studio shape (layers with db: pieces)",
    roster.every((a) => Array.isArray(a.layers) && a.layers.some((l) => String(l.source_id ?? "").startsWith("db:"))),
    JSON.stringify(roster[0]).slice(0, 200));
  const rdb = new Database(join(DATA_DIR, "app.db"), { readonly: true });
  const mrow = rdb.prepare("SELECT mode, kind, status FROM mp_matches WHERE id = ?").get(matchId);
  rdb.close();
  ok("§B the match stands open as mode 'async', kind 'ai'",
    !!mrow && mrow.mode === "async" && mrow.kind === "ai" && mrow.status === "open", JSON.stringify(mrow));
}

/* ── §C THE REPORT ────────────────────────────────────── */
console.log("§C the report");
{
  const anon = await mp("/api/mp/report", { method: "POST", body: { match_id: matchId, token: matchToken, result: "win" } });
  ok("§C no session is refused (403)", anon.status === 403, String(anon.status));
  const wrong = await mp("/api/mp/report", { method: "POST", token: tokA, body: { match_id: matchId, token: "deadbeef".repeat(8), result: "win" } });
  ok("§C a wrong token is refused (403)", wrong.status === 403, String(wrong.status));
  const byDefender = await mp("/api/mp/report", { method: "POST", token: tokB, body: { match_id: matchId, token: matchToken, result: "loss" } });
  ok("§C the defender cannot report the challenger's match (403)", byDefender.status === 403, String(byDefender.status));
  const midList = await mp("/api/mp/tenders", { token: tokA });
  const midB = (midList.data.tenders ?? []).find((r) => r.id === idB);
  ok("§C the refused reports decided nothing — the defender still stands 0–0",
    !!midB && midB.ai_wins === 0 && midB.ai_losses === 0, JSON.stringify(midB));
  const good = await mp("/api/mp/report", { method: "POST", token: tokA, body: { match_id: matchId, token: matchToken, result: "win" } });
  ok("§C the challenger's report of a win lands (200)", good.status === 200 && good.data.ok === true, JSON.stringify(good));
  const after = await mp("/api/mp/tenders", { token: tokA });
  const rows = after.data.tenders ?? [];
  const rowA = rows.find((r) => r.id === idA);
  const rowB = rows.find((r) => r.id === idB);
  ok("§C the async win writes to the AI rank only — challenger ai 1–0 / live 0–0, defender ai 0–1 / live 0–0",
    !!rowA && rowA.ai_wins === 1 && rowA.ai_losses === 0 && rowA.live_wins === 0 && rowA.live_losses === 0
    && !!rowB && rowB.ai_wins === 0 && rowB.ai_losses === 1 && rowB.live_wins === 0 && rowB.live_losses === 0,
    JSON.stringify(rows));
  ok("§C the winner stands first on the list", rows[0]?.id === idA, JSON.stringify(rows.map((r) => r.id)));
  const second = await mp("/api/mp/report", { method: "POST", token: tokA, body: { match_id: matchId, token: matchToken, result: "loss" } });
  ok("§C a second report is refused (409)", second.status === 409, String(second.status));
  const final = await mp("/api/mp/tenders", { token: tokA });
  const fA = (final.data.tenders ?? []).find((r) => r.id === idA);
  ok("§C the refused second report changed nothing — still ai 1–0",
    !!fA && fA.ai_wins === 1 && fA.ai_losses === 0, JSON.stringify(fA));
}

srv.child.kill("SIGTERM");
await sleep(300);
console.log(`\ndrive-mp-async: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
