// drive-remember-devices — ALL SIGN-INS ALWAYS REMEMBER DEVICES
// (Nigel, 2026-12-03). Every sign-in surface of the game must
// remember the device it signed in on, across browser restarts AND
// server restarts/deploys, until the owner deliberately signs out
// or locks. The law this drive proves, over HTTP against a scratch
// server booted TWICE on one database:
//   §A THE TENDER SIGN-IN: claim → the returned token, carried
//      alone, authenticates. A wrong password is still refused —
//      the check did not weaken. At rest, the database holds only
//      `h1:` + sha256 of the token, never the token itself.
//   §B THE WORKSHOP UNLOCK: a wrong word is still refused (401);
//      the right word mints a token that opens a workshop-gated
//      read, and no token still gets 401. At rest, the database
//      holds only the token's sha256.
//   §C THE RESTART (the deploy shape): the server is killed and
//      booted again on the same database, with the surviving rows
//      aged by hand — one Tender session and one workshop token
//      last used 30 days ago, one of each idle 400 days, and the
//      Tender session's stored value reverted to the RAW token
//      the pre-fix code used to store. After the reboot:
//        - the 30-day Tender session still authenticates (its
//          life runs from last use), its stored value has been
//          converted to the hashed form in place (no signed-in
//          device is logged out by the change), and its renewal
//          stamp has advanced to now;
//        - the 400-day Tender session is forgotten (403);
//        - the 30-day workshop token still opens the workshop
//          and its last-seen stamp has advanced to now;
//        - the 400-day workshop token is refused (401).
//   §D THE DELIBERATE ENDINGS: Step away (logoutTender) kills the
//      Tender token at once; locking the workshop
//      (POST /api/workshop/lock) kills the workshop token at once.
// Run after `npm run build`:
//   node scripts/drive-remember-devices.mjs
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 39996;
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-remember-"));
const WORKSHOP_PW = "remember-drive-word";
const DAY = 24 * 60 * 60 * 1000;

let pass = 0, fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok -", name); }
  else { fail++; console.log("  FAIL -", name, extra); }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (s) => createHash("sha256").update(s, "utf8").digest("hex");

let child = null;
async function boot(label) {
  child = spawn("node", ["server/dist/index.js"], {
    cwd: root,
    env: {
      ...process.env,
      DATA_DIR,
      PORT: String(PORT),
      WORKSHOP_PASSWORD: WORKSHOP_PW,
      DISCORD_CLIENT_ID: "",
      DISCORD_CLIENT_SECRET: "",
      RESEND_API_KEY: "",
      STRIPE_SECRET_KEY: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 90; i++) {
    if (child.exitCode !== null) throw new Error(`server died during ${label}:\n${log}`);
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await sleep(500);
  }
  throw new Error(`server never became healthy during ${label}:\n${log}`);
}
async function stop() {
  if (!child) return;
  const done = new Promise((r) => child.once("exit", r));
  child.kill("SIGTERM");
  await Promise.race([done, sleep(4000).then(() => child.kill("SIGKILL"))]);
  await sleep(300);
  child = null;
}

async function call(action, args, headers = {}) {
  const res = await fetch(`${BASE}/api/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(args ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}
const tenderProbe = (token) =>
  call("setTenderName", { name: "Remember Drive Tender" }, token ? { "x-tender-token": token } : {});
const workshopProbe = (token) =>
  call("getWorkshopStudio", {}, token ? { "x-workshop-token": token } : {});

// ---------------------------------------------------------------- §A + §B
await boot("first boot");

console.log("§A the Tender sign-in");
const claim1 = await call("claimTender", { password: "remember-drive-password", tenderName: "Remember Drive Tender" });
ok("claim mints a session token", claim1.status === 200 && /^[a-f0-9]{64}$/.test(claim1.data.token ?? ""), JSON.stringify(claim1));
const T1 = claim1.data.token;
const code1 = claim1.data.tender?.code;
ok("the token alone authenticates", (await tenderProbe(T1)).status === 200);
ok("no token is refused", (await tenderProbe(null)).status === 403);
const badLogin = await call("loginTender", { identity: code1, password: "wrong-password-here" });
ok("a wrong password is still refused", badLogin.status === 401, JSON.stringify(badLogin));
const goodLogin = await call("loginTender", { identity: code1, password: "remember-drive-password" });
ok("the right password still signs in", goodLogin.status === 200 && /^[a-f0-9]{64}$/.test(goodLogin.data.token ?? ""));
const claim2 = await call("claimTender", { password: "remember-drive-password", tenderName: "Second Remember Tender" });
const T2 = claim2.data.token;
ok("a second Tender claims a session", claim2.status === 200 && !!T2);

console.log("§B the workshop unlock");
const badUnlock = await fetch(`${BASE}/api/workshop/unlock`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: "not-the-word" }),
});
ok("a wrong workshop word is still refused", badUnlock.status === 401);
const unlock1 = await fetch(`${BASE}/api/workshop/unlock`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: WORKSHOP_PW }),
});
const unlock1Data = await unlock1.json();
const W1 = unlock1Data.token;
ok("the right word mints a token", unlock1.status === 200 && /^[a-f0-9]{64}$/.test(W1 ?? ""));
const unlock2 = await fetch(`${BASE}/api/workshop/unlock`, {
  method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: WORKSHOP_PW }),
});
const W2 = (await unlock2.json()).token;
ok("the token opens a workshop-gated read", (await workshopProbe(W1)).status === 200);
ok("no token still gets 401", (await workshopProbe(null)).status === 401);

console.log("§B2 the tokens at rest");
{
  const db = new Database(join(DATA_DIR, "app.db"), { readonly: true });
  const tRows = db.prepare("SELECT token FROM tender_sessions").all();
  ok("no raw Tender token is stored", tRows.every((r) => r.token !== T1 && r.token !== T2));
  ok("the Tender session is stored hashed", tRows.some((r) => r.token === `h1:${sha256(T1)}`));
  const wRows = db.prepare("SELECT token_hash AS tokenHash FROM workshop_sessions").all();
  ok("no raw workshop token is stored", wRows.every((r) => r.tokenHash !== W1 && r.tokenHash !== W2));
  ok("the workshop token is stored hashed", wRows.some((r) => r.tokenHash === sha256(W1)));
  db.close();
}

// ------------------------------------------------------------- §C restart
console.log("§C the restart — aged rows and a legacy raw token");
await stop();
{
  const db = new Database(join(DATA_DIR, "app.db"));
  const now = Date.now();
  // T1 back to the raw form the pre-fix code stored, and aged 30 days.
  db.prepare("UPDATE tender_sessions SET token = ?, created_at = ? WHERE token = ?")
    .run(T1, now - 30 * DAY, `h1:${sha256(T1)}`);
  // T2 idle 400 days — past the twelve months, to be forgotten.
  db.prepare("UPDATE tender_sessions SET created_at = ? WHERE token = ?")
    .run(now - 400 * DAY, `h1:${sha256(T2)}`);
  db.prepare("UPDATE workshop_sessions SET last_seen_at = ? WHERE token_hash = ?")
    .run(now - 30 * DAY, sha256(W1));
  db.prepare("UPDATE workshop_sessions SET last_seen_at = ? WHERE token_hash = ?")
    .run(now - 400 * DAY, sha256(W2));
  db.close();
}
await boot("second boot — the restart");
ok("the 30-day Tender session survives the restart (legacy raw token converted)", (await tenderProbe(T1)).status === 200);
ok("the 400-day Tender session is forgotten", (await tenderProbe(T2)).status === 403);
ok("the 30-day workshop token survives the restart", (await workshopProbe(W1)).status === 200);
ok("the 400-day workshop token is forgotten", (await workshopProbe(W2)).status === 401);
{
  const db = new Database(join(DATA_DIR, "app.db"), { readonly: true });
  const t1 = db.prepare("SELECT token, created_at AS createdAt FROM tender_sessions WHERE token = ?").get(`h1:${sha256(T1)}`);
  ok("the legacy row was converted to the hashed form in place", !!t1);
  ok("the Tender session's renewal stamp advanced to now", !!t1 && Date.now() - t1.createdAt < 10 * 60 * 1000, t1 && String(t1.createdAt));
  const w1 = db.prepare("SELECT last_seen_at AS lastSeenAt FROM workshop_sessions WHERE token_hash = ?").get(sha256(W1));
  ok("the workshop token's last-seen stamp advanced to now", !!w1 && Date.now() - w1.lastSeenAt < 10 * 60 * 1000, w1 && String(w1.lastSeenAt));
  db.close();
}

// ------------------------------------------------------------------- §D
console.log("§D the deliberate endings");
const logout = await call("logoutTender", { token: T1 });
ok("Step away answers", logout.status === 200, JSON.stringify(logout));
ok("the stepped-away token no longer authenticates", (await tenderProbe(T1)).status === 403);
const lock = await fetch(`${BASE}/api/workshop/lock`, {
  method: "POST", headers: { "content-type": "application/json", "x-workshop-token": W1 }, body: "{}",
});
ok("locking the workshop answers", lock.status === 200);
ok("the locked-away workshop token no longer opens", (await workshopProbe(W1)).status === 401);

await stop();
console.log(`\ndrive-remember-devices: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
