// drive-auth-remember — Nigel locked out of the 3D seat
// 2026-12-18: password not letting him in, sign-in not
// remembered. Asserts trimmed-autofill unlock, cookie
// remembering (no localStorage/header), tender cookie,
// lock forgetting.
import { join } from "node:path";
import { mkdtempSync, mkdirSync } from "node:fs";
const SCRATCH = join(process.env.HOME, "workspace/auth-remember-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39991";
process.env.WORKSHOP_PASSWORD = "scratch-word";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39991";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"} ${n}${d ? " — " + d : ""}`); };
await import("../server/dist/index.js");
await sleep(2000);
// 1. trailing-space autofill unlocks, sets cookie
let res = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: "scratch-word " }) });
let j = await res.json();
check("trailing-space password unlocks", res.ok && !!j.token, String(res.status));
const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0];
check("unlock sets remembering cookie", cookie.startsWith("awoken_workshop=") && (res.headers.get("set-cookie") ?? "").includes("HttpOnly"));
// 2. cookie alone remembers (localStorage wiped)
res = await fetch(`${BASE}/api/workshop/status`, { headers: { cookie } });
j = await res.json();
check("status remembered by cookie alone", j.locked && j.remembered === true, JSON.stringify(j));
// 3. wrong password still refused
res = await fetch(`${BASE}/api/workshop/unlock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: "wrong-word" }) });
check("wrong password refused", res.status === 401, String(res.status));
// 4. tender login trailing space + cookie session
res = await fetch(`${BASE}/api/claimTender`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: "tender-pass-1", tenderName: "Remember Tender" }) });
j = await res.json();
check("claim sets tender cookie", res.ok && (res.headers.get("set-cookie") ?? "").startsWith("awoken_tender="));
res = await fetch(`${BASE}/api/loginTender`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ identity: "Remember Tender", password: "tender-pass-1 " }) });
j = await res.json();
check("tender trailing-space login", res.ok && !!j.token, String(res.status));
const tcookie = (res.headers.get("set-cookie") ?? "").split(";")[0];
res = await fetch(`${BASE}/api/getStudio`, { method: "POST", headers: { "content-type": "application/json", cookie: tcookie }, body: "{}" });
j = await res.json();
check("tender remembered by cookie alone", !!j.tender, JSON.stringify(j.tender ?? null));
// 5. lock forgets
res = await fetch(`${BASE}/api/workshop/lock`, { method: "POST", headers: { "content-type": "application/json", cookie }, body: "{}" });
check("lock clears cookie", (res.headers.get("set-cookie") ?? "").includes("Max-Age=0"));
res = await fetch(`${BASE}/api/workshop/status`, { headers: { cookie } });
j = await res.json();
check("locked token no longer remembered", j.remembered === false);
console.log(`${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
