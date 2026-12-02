// THE AWOKIN BETA FREE ACCESS — THE DRIVE (Nigel, ruled
// 2026-12-02). A button in the workshop opens a free-access
// event: the next 5 Tenders who join the beta join free. The
// event ends itself when the last seat is taken; turning it
// off early closes the remaining seats; turning it on again
// opens a fresh 5. The payment wall is otherwise untouched.
//
//   §A WALL UP: with the event off, a free claim is refused and
//      the status shows no opening. The toggle itself is
//      workshop-gated: no workshop token → 401, on read and
//      flip alike.
//   §B OPENING: the workshop flips it on → 5 seats; a Tender's
//      status now shows the opening with all 5 seats.
//   §C NO WASTED SEATS: an owner (granted by the Stripe webhook
//      road) is refused a free claim BEFORE a seat is touched —
//      the count does not move.
//   §D FIVE CLAIM: five distinct Tenders claim free; each gains
//      the entitlement naming its road (free:<event>:<tender>),
//      the seats count down 4·3·2·1·0, the first claimant's
//      play door opens — and the fifth claim ends the event
//      itself: the state reads off, the wall is back up.
//   §E THE SIXTH: refused a free claim, and offered the payment
//      wall instead — the mock-Stripe checkout opens as ever.
//   §F OFF AND ON AGAIN: a fresh opening's seats are closed by
//      an early off (claims refused), and the next on opens a
//      fresh 5 under a new event — not the leftover seats.
//   §G RESTART: an open event's state survives a server restart
//      (settings table, not memory) — seats intact, claims
//      still land.
//   §H THE LAST-SEAT RACE: two claims fired together at one
//      remaining seat grant exactly one; the loser meets the
//      wall, and exactly 5 free entitlements stand for the event.
// Run AFTER `npm run build`:
//   node scripts/drive-beta-free-access.mjs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { join } from "node:path";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-betafree-"));
const PLAY_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-betafree-play-"));
writeFileSync(join(PLAY_DIR, "index.html"), "<!doctype html><title>Awokin</title>AWOKIN-BETA-PLAY-MARKER");
const PORT = "39983";
const STRIPE_PORT = 39984;
const BASE = `http://127.0.0.1:${PORT}`;
const WEBHOOK_SECRET = "whsec_drive_beta_free_secret";
const WORKSHOP_PW = "drive-workshop-word";
const PW = "beta-free-drive-password";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};

/* ── THE MOCK STRIPE API ──────────────────────────────── */
const mockStripe = createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", () => {
    if (req.url.startsWith("/v1/checkout/sessions")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "cs_test_beta_free_1", object: "checkout.session", url: "https://checkout.stripe.test/pay/cs_test_beta_free_1" }));
    } else {
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "mock: not here" } }));
    }
  });
});
await new Promise((r) => mockStripe.listen(STRIPE_PORT, "127.0.0.1", r));

/* ── BOOT THE WORLD (twice — §G reboots on the same data) ── */
function boot() {
  const child = spawn("node", ["server/dist/index.js"], {
    cwd: new URL("..", import.meta.url).pathname,
    env: {
      ...process.env, DATA_DIR, PORT,
      STRIPE_SECRET_KEY: "sk_test_drive_beta_free",
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
      STRIPE_API_BASE: `http://127.0.0.1:${STRIPE_PORT}`,
      BETA_PLAY_DIR: PLAY_DIR,
      WORKSHOP_PASSWORD: WORKSHOP_PW,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  return { child, log: () => log };
}
async function waitUp(handle) {
  for (let i = 0; i < 60; i++) {
    if (handle.child.exitCode !== null) { console.error("server exited:\n", handle.log()); process.exit(1); }
    try { const r = await fetch(`${BASE}/api/health`); if (r.ok) return; } catch { /* not up */ }
    await sleep(500);
  }
  console.error("server never came up:\n", handle.log());
  process.exit(1);
}
let server = boot();
await waitUp(server);

const db = new Database(join(DATA_DIR, "app.db"), { readonly: true });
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
async function betaStatus(token) {
  const res = await fetch(`${BASE}/api/beta/status`, { headers: token ? { "x-tender-token": token } : {} });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
async function freeClaim(token) {
  const res = await fetch(`${BASE}/api/beta/free-claim`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: "{}",
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
async function freeState(workshopToken) {
  const res = await fetch(`${BASE}/api/beta/free-access`, {
    headers: workshopToken ? { "x-workshop-token": workshopToken } : {},
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
async function freeToggle(workshopToken, on) {
  const res = await fetch(`${BASE}/api/beta/free-access`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(workshopToken ? { "x-workshop-token": workshopToken } : {}) },
    body: JSON.stringify({ on }),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
function signWebhook(payload, secret = WEBHOOK_SECRET) {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return `t=${t},v1=${v1}`;
}
async function deliverWebhook(event) {
  const payload = JSON.stringify(event);
  const res = await fetch(`${BASE}/api/stripe/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": signWebhook(payload) },
    body: payload,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const tenderId = (t) => db.prepare("SELECT id FROM tenders WHERE code = ?").get(t.tender.code).id;
async function newTender(name) {
  const t = await call("claimTender", { password: PW, tenderName: name });
  return { ...t, id: tenderId(t) };
}

/* ── THE WORKSHOP KEY ─────────────────────────────────── */
// Workshop tokens live in server memory and die at a restart
// (the faded-word law) — the drive re-unlocks after §G's reboot
// and asserts on the EVENT's state, which must not fade.
async function unlockWorkshop() {
  const res = await fetch(`${BASE}/api/workshop/unlock`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: WORKSHOP_PW }),
  });
  return { status: res.status, token: (await res.json().catch(() => ({}))).token };
}
const unlock = await unlockWorkshop();
let WS = unlock.token;
ok("the workshop unlocks with its word", unlock.status === 200 && typeof WS === "string" && WS.length > 0, String(unlock.status));

/* ── §A WALL UP ───────────────────────────────────────── */
console.log("§A wall up");
const first = await newTender("Free First");
{
  const st = await betaStatus(first.token);
  ok("§A status shows no opening while the event is off",
    st.status === 200 && st.data.freeAccess && st.data.freeAccess.open === false && st.data.freeAccess.seatsLeft === 0,
    JSON.stringify(st.data));
  const claim = await freeClaim(first.token);
  ok("§A a free claim is refused while the wall is up (400)", claim.status === 400, String(claim.status));
  const anon = await freeClaim(null);
  ok("§A a signed-out claim is refused (403)", anon.status === 403, String(anon.status));
  const readNoKey = await freeState(null);
  ok("§A reading the event without the workshop key is refused (401)", readNoKey.status === 401, String(readNoKey.status));
  const flipNoKey = await freeToggle(null, true);
  ok("§A flipping the event without the workshop key is refused (401)", flipNoKey.status === 401, String(flipNoKey.status));
  const after = await freeState(WS);
  ok("§A the refused flip opened nothing", after.status === 200 && after.data.on === false, JSON.stringify(after.data));
}

/* ── §B OPENING ───────────────────────────────────────── */
console.log("§B opening");
let eventOne = 0;
{
  const on = await freeToggle(WS, true);
  ok("§B the workshop turns free access on — 5 seats",
    on.status === 200 && on.data.on === true && on.data.seatsLeft === 5 && on.data.seatsTotal === 5, JSON.stringify(on.data));
  eventOne = on.data.event;
  ok("§B the opening carries an event number", Number.isInteger(eventOne) && eventOne > 0, String(eventOne));
  const st = await betaStatus(first.token);
  ok("§B a Tender's status shows the opening, 5 seats",
    st.data.freeAccess.open === true && st.data.freeAccess.seatsLeft === 5, JSON.stringify(st.data.freeAccess));
}

/* ── §C NO WASTED SEATS ───────────────────────────────── */
console.log("§C no wasted seats");
{
  const owner = await newTender("Free Owner");
  const event = {
    id: "evt_betafree_owner", object: "event", type: "checkout.session.completed",
    data: { object: {
      id: "cs_test_betafree_owner", object: "checkout.session",
      payment_status: "paid", client_reference_id: `tender:${owner.id}`,
      metadata: { kind: "awokin_beta", tender_id: String(owner.id) },
    } },
  };
  const wh = await deliverWebhook(event);
  ok("§C the Stripe road still grants the owner (200)", wh.status === 200, JSON.stringify(wh));
  const claim = await freeClaim(owner.token);
  ok("§C an owner is refused a free seat (409)", claim.status === 409, String(claim.status));
  const st = await freeState(WS);
  ok("§C the refusal spent no seat — still 5", st.data.seatsLeft === 5 && st.data.on === true, JSON.stringify(st.data));
}

/* ── §D FIVE CLAIM ────────────────────────────────────── */
console.log("§D five claim");
const claimants = [];
{
  for (let i = 1; i <= 5; i++) {
    const t = await newTender(`Free Claimant ${i}`);
    claimants.push(t);
    const claim = await freeClaim(t.token);
    ok(`§D claimant ${i} joins free (200, ${5 - i} seats left)`,
      claim.status === 200 && claim.data.owned === true && claim.data.seatsLeft === 5 - i, JSON.stringify(claim));
    const ent = db.prepare("SELECT stripe_session_id AS s FROM beta_entitlements WHERE tender_id = ?").get(t.id);
    ok(`§D claimant ${i}'s entitlement names its road (free:${eventOne}:…)`,
      !!ent && ent.s === `free:${eventOne}:${t.id}`, JSON.stringify(ent));
  }
  const st = await freeState(WS);
  ok("§D the fifth claim ended the event itself — off, 0 seats",
    st.data.on === false && st.data.seatsLeft === 0, JSON.stringify(st.data));
  const door = await betaStatus(claimants[0].token);
  ok("§D the status wall is back up after the last seat", door.data.freeAccess.open === false, JSON.stringify(door.data.freeAccess));
  const enter = await fetch(`${BASE}/api/beta/enter`, {
    method: "POST", headers: { "content-type": "application/json", "x-tender-token": claimants[0].token }, body: "{}",
  });
  ok("§D a free claimant's play door opens (enter 200)", enter.status === 200, String(enter.status));
}

/* ── §E THE SIXTH ─────────────────────────────────────── */
console.log("§E the sixth");
{
  const sixth = await newTender("Free Sixth");
  const claim = await freeClaim(sixth.token);
  ok("§E the sixth free claim is refused (400)", claim.status === 400, String(claim.status));
  const res = await fetch(`${BASE}/api/beta/checkout`, {
    method: "POST", headers: { "content-type": "application/json", "x-tender-token": sixth.token }, body: "{}",
  });
  const data = await res.json().catch(() => ({}));
  ok("§E the payment wall offers the sixth its checkout (200)",
    res.status === 200 && data.url === "https://checkout.stripe.test/pay/cs_test_beta_free_1", JSON.stringify(data));
}

/* ── §F OFF AND ON AGAIN ──────────────────────────────── */
console.log("§F off and on again");
{
  const on = await freeToggle(WS, true);
  ok("§F a new opening starts fresh at 5 under a new event",
    on.data.on === true && on.data.seatsLeft === 5 && on.data.event !== eventOne, JSON.stringify(on.data));
  const t = await newTender("Free Early Bird");
  const claim = await freeClaim(t.token);
  ok("§F one claim lands (4 left)", claim.status === 200 && claim.data.seatsLeft === 4, JSON.stringify(claim.data));
  const off = await freeToggle(WS, false);
  ok("§F turning it off closes the opening at once", off.data.on === false && off.data.seatsLeft === 0, JSON.stringify(off.data));
  const late = await newTender("Free Too Late");
  const refused = await freeClaim(late.token);
  ok("§F claims are refused after the early off (400)", refused.status === 400, String(refused.status));
  const onAgain = await freeToggle(WS, true);
  ok("§F on again opens a fresh 5 — not the 4 leftovers",
    onAgain.data.on === true && onAgain.data.seatsLeft === 5, JSON.stringify(onAgain.data));
}

/* ── §G RESTART ───────────────────────────────────────── */
console.log("§G restart");
{
  const before = await freeState(WS);
  server.child.kill("SIGTERM");
  await sleep(500);
  server = boot();
  await waitUp(server);
  const faded = await freeState(WS);
  ok("§G the old workshop token faded at the restart (401)", faded.status === 401, String(faded.status));
  WS = (await unlockWorkshop()).token;
  const after = await freeState(WS);
  ok("§G the open event survives the restart, seats intact",
    after.status === 200 && after.data.on === true && after.data.seatsLeft === before.data.seatsLeft
      && after.data.event === before.data.event,
    `before=${JSON.stringify(before.data)} after=${JSON.stringify(after.data)}`);
  const t = await newTender("Free After Restart");
  const claim = await freeClaim(t.token);
  ok("§G a claim still lands after the restart", claim.status === 200 && claim.data.seatsLeft === 4, JSON.stringify(claim.data));
  const off = await freeToggle(WS, false);
  ok("§G the event closes for the race", off.data.on === false, JSON.stringify(off.data));
}

/* ── §H THE LAST-SEAT RACE ────────────────────────────── */
console.log("§H the last-seat race");
{
  const on = await freeToggle(WS, true);
  const raceEvent = on.data.event;
  for (let i = 1; i <= 4; i++) {
    const t = await newTender(`Free Racer Seat ${i}`);
    const claim = await freeClaim(t.token);
    if (claim.status !== 200) ok(`§H seat ${i} of the race opening claims`, false, JSON.stringify(claim));
  }
  const a = await newTender("Free Racer A");
  const b = await newTender("Free Racer B");
  const [ra, rb] = await Promise.all([freeClaim(a.token), freeClaim(b.token)]);
  const wins = [ra, rb].filter((r) => r.status === 200).length;
  const losses = [ra, rb].filter((r) => r.status === 400).length;
  ok("§H two racers, one last seat: exactly one grant", wins === 1 && losses === 1, `a=${ra.status} b=${rb.status}`);
  const rows = db.prepare("SELECT COUNT(*) AS n FROM beta_entitlements WHERE stripe_session_id LIKE ?").get(`free:${raceEvent}:%`);
  ok("§H exactly 5 free entitlements stand for the event", rows.n === 5, JSON.stringify(rows));
  const st = await freeState(WS);
  ok("§H the race's last seat ended the event", st.data.on === false && st.data.seatsLeft === 0, JSON.stringify(st.data));
}

server.child.kill("SIGTERM");
mockStripe.close();
await sleep(300);
console.log(`\ndrive-beta-free-access: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
