// DISCLAIMER + DONATE — THE DRIVE (Nigel, 2026-12-22).
// On entering: heavy-under-construction disclaimer, one-man
// team, bear with me. Donate link: any amount even $0.00
// grants dimension access (dimensionUnlocked).
// Run AFTER `npm run build`: node scripts/drive-disclaimer-donate.mjs
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createHmac } from "node:crypto";
import { join } from "node:path";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import Database from "../node_modules/better-sqlite3/lib/index.js";

const DATA_DIR = mkdtempSync(join(tmpdir(), "awoken-drive-donate-"));
const PORT = "39991", STRIPE_PORT = 39992, BASE = `http://127.0.0.1:${PORT}`;
const WEBHOOK_SECRET = "whsec_drive_donate_secret";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ok -", n); } else { fail++; console.log("  FAIL -", n, x); } };

let lastBody = "";
const mock = createServer((req, res) => {
  let body = ""; req.on("data", (d) => (body += d));
  req.on("end", () => {
    lastBody = body;
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ id: "cs_test_donate_1", object: "checkout.session", url: "https://checkout.stripe.test/pay/cs_test_donate_1" }));
  });
});
await new Promise((r) => mock.listen(STRIPE_PORT, "127.0.0.1", r));

const child = spawn("node", ["server/dist/index.js"], {
  cwd: new URL("..", import.meta.url).pathname,
  env: { ...process.env, DATA_DIR, PORT, STRIPE_SECRET_KEY: "sk_test_drive_donate",
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET, STRIPE_API_BASE: `http://127.0.0.1:${STRIPE_PORT}` },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = ""; child.stdout.on("data", (d) => (log += d)); child.stderr.on("data", (d) => (log += d));
for (let i = 0; i < 60; i++) {
  if (child.exitCode !== null) { console.error(log); process.exit(1); }
  try { const r = await fetch(`${BASE}/api/health`); if (r.ok) break; } catch {}
  await sleep(500);
}
const db = new Database(join(DATA_DIR, "app.db"), { readonly: true });
async function call(action, args, token) {
  const res = await fetch(`${BASE}/api/${action}`, { method: "POST",
    headers: { "content-type": "application/json", ...(token ? { "x-tender-token": token } : {}) },
    body: JSON.stringify(args ?? {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${action} ${res.status} ${JSON.stringify(data)}`);
  return data?.data ?? data;
}
const status = async (token) => {
  const res = await fetch(`${BASE}/api/donate/status`, { headers: token ? { "x-tender-token": token } : {} });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};
const checkout = async (token, amountCents) => {
  const res = await fetch(`${BASE}/api/donate/checkout`, { method: "POST",
    headers: { "content-type": "application/json", "x-tender-token": token },
    body: JSON.stringify({ amountCents }) });
  return { status: res.status, data: await res.json().catch(() => ({})) };
};
function deliver(event, secret = WEBHOOK_SECRET) {
  const payload = JSON.stringify(event);
  const t = Math.floor(Date.now() / 1000);
  const sig = `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex")}`;
  return fetch(`${BASE}/api/stripe/webhook`, { method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": sig }, body: payload })
    .then(async (r) => ({ status: r.status, data: await r.json().catch(() => ({})) }));
}

const giver = await call("claimTender", { password: "donate-drive-pw", tenderName: "Donate Giver" });
const giverId = db.prepare("SELECT id FROM tenders WHERE code = ?").get(giver.tender.code).id;

console.log("§A status + gate before gift");
ok("§A anon refused 403", (await status(null)).status === 403);
ok("§A fresh not granted", (await status(giver.token)).data.granted === false);
const before = await call("getTenderExp", {}, giver.token);
ok("§A dimension locked before gift (level<3)", before.level < 3 && before.dimensionUnlocked === false, JSON.stringify({ level: before.level, d: before.dimensionUnlocked }));

console.log("§B checkout amounts");
const zero = await checkout(giver.token, 0);
ok("§B $0.00 checkout opens", zero.status === 200 && !!zero.data.url, JSON.stringify(zero));
let form = new URLSearchParams(lastBody);
ok("§B $0 session unit_amount=0, donation metadata", form.get("line_items[0][price_data][unit_amount]") === "0"
  && form.get("metadata[kind]") === "gamemaker_donation" && form.get("metadata[tender_id]") === String(giverId), lastBody.slice(0, 300));
ok("§B 25c refused plainly (Stripe minimum)", (await checkout(giver.token, 25)).status === 400);
const five = await checkout(giver.token, 500);
form = new URLSearchParams(lastBody);
ok("§B $5 checkout unit_amount=500", five.status === 200 && form.get("line_items[0][price_data][unit_amount]") === "500");

console.log("§C webhook grant — $0.00 opens the dimension");
const event = { id: "evt_donate_1", object: "event", type: "checkout.session.completed",
  data: { object: { id: "cs_test_donate_1", object: "checkout.session",
    payment_status: "no_payment_required", amount_total: 0,
    client_reference_id: `tender:${giverId}`,
    metadata: { kind: "gamemaker_donation", tender_id: String(giverId), amount_cents: "0" } } } };
ok("§C forged refused 400", (await deliver(event, "whsec_wrong")).status === 400);
ok("§C forged granted nothing", (await status(giver.token)).data.granted === false);
ok("§C signed $0 accepted 200", (await deliver(event)).status === 200);
ok("§C granted after $0.00", (await status(giver.token)).data.granted === true);
const after = await call("getTenderExp", {}, giver.token);
ok("§C dimensionUnlocked true below level 3", after.level < 3 && after.dimensionUnlocked === true, JSON.stringify({ level: after.level, d: after.dimensionUnlocked }));
await deliver(event);
const rows = db.prepare("SELECT tender_id t, amount_cents a FROM dimension_donations").all();
ok("§C redelivery one row, amount 0", rows.length === 1 && rows[0].t === giverId && rows[0].a === 0, JSON.stringify(rows));

console.log("§D disclaimer + link on entry (source pins)");
const src = readFileSync(new URL("../client/src/ConstructionDisclaimer.tsx", import.meta.url), "utf8");
ok("§D heavy under construction", src.includes("heavy under construction"));
ok("§D one-man team + bear with me + together", src.includes("one-man team") && src.includes("bear with me as we build these worlds"));
ok("§D donate link + even $0.00 + dimension", src.includes("Donate to the gamemaker") && src.includes("even $0.00") && src.includes("next dimension"));
const app = readFileSync(new URL("../client/src/App.tsx", import.meta.url), "utf8");
ok("§D mounted on tender face entry", app.includes("<ConstructionDisclaimer />"));
const seat = readFileSync(new URL("../client/src/VoxelSeat.tsx", import.meta.url), "utf8");
ok("§D 3D seat reads dimensionUnlocked", seat.includes("dimensionUnlocked") && seat.includes("unlocked || dimensionUnlocked") && seat.includes("if (!dimensionOpen)"));

console.log(`\ndrive-disclaimer-donate: ${pass}/${pass + fail}`);
child.kill(); mock.close(); db.close();
process.exit(fail ? 1 : 0);
