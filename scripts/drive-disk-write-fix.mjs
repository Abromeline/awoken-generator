/* Push 148 — the disk-write fix (Nigel, 2026-12-14).
 *
 * awokin.gg wedged fsync-bound: DELETE journal mode +
 * synchronous=FULL made every write statement its own
 * disk-flush commit (43–88/sec measured) on the single
 * thread. The fix: WAL + synchronous=NORMAL (commits
 * append to the write-ahead log; fsync at checkpoint —
 * power loss can lose the last transactions, never
 * corrupt), synchronous tick stretches batched into one
 * transaction, and write-rate instrumentation naming the
 * writing subsystem every minute.
 *
 * This drive boots the REAL server on a scratch database
 * and asserts, through the health door and the database
 * file itself:
 *   1. journal_mode is WAL and synchronous is NORMAL (1)
 *      on the live connection, and WAL persists in the
 *      file across a reopen;
 *   2. the write-rate window lands with named contexts
 *      after real writes;
 *   3. batchWrites commits a synchronous stretch once
 *      (batchedWrites, one transaction) and rolls the
 *      whole stretch back when it throws — no half-laid
 *      bricks;
 *   4. integrity_check is ok after all of it.
 * Run after `npm run build:server`.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const Database = require("better-sqlite3");
const PORT = 39948;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
};

const dataDir = mkdtempSync(join(tmpdir(), "awokin-disk-write-"));
const child = spawn(process.execPath, [join(root, "server/dist/index.js")], {
  cwd: root,
  env: { ...process.env, DATA_DIR: dataDir, PORT: String(PORT), WRITE_LOG_MS: "1000", MASTER_CLOCK_TICK_MS: "700" },
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
child.stdout.on("data", (d) => (log += d));
child.stderr.on("data", (d) => (log += d));

try {
  let health = null;
  for (let i = 0; i < 60 && !health; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) health = await r.json();
    } catch { /* not up yet */ }
    if (!health) await sleep(500);
  }
  check("server boots and answers health", !!health);
  check("journal_mode is WAL on the live connection", health?.journalMode === "wal", `journalMode=${health?.journalMode}`);
  check("synchronous is NORMAL (1) on the live connection", health?.synchronousMode === 1, `synchronousMode=${health?.synchronousMode}`);
  check("boot log names the WAL standing", log.includes("journal_mode=wal synchronous=NORMAL"));

  // Real writes through a real door, then the write-rate
  // window must land naming contexts (the window is 1 s
  // in this drive; an idle window honestly reads zero —
  // that is the point of the instrument — so write first,
  // then read the next window).
  const terr = await fetch(`${BASE}/api/getTerritory`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-visitor-id": "drive-disk-write-visitor" },
    body: "{}",
  });
  check("territory read answers", terr.ok, `status=${terr.status}`);
  // Poll windows while re-reading: the writing window is
  // the one the reads land in, whichever side of the 1 s
  // boundary that falls.
  let h2 = null;
  for (let i = 0; i < 12; i++) {
    await fetch(`${BASE}/api/getTerritory`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-visitor-id": "drive-disk-write-visitor" },
      body: "{}",
    }).catch(() => {});
    await sleep(400);
    const h = await (await fetch(`${BASE}/api/health`)).json();
    if ((h.writeRate?.writes ?? 0) > 0) { h2 = h; break; }
    h2 = h;
  }
  check("write-rate window lands", !!h2.writeRate, JSON.stringify(h2.writeRate));
  check("write-rate window counts writes", (h2.writeRate?.writes ?? 0) > 0, `writes=${h2.writeRate?.writes}`);
  check("write-rate log line names the writer", log.includes("[write-rate]") && log.includes("byContext="));
} finally {
  child.kill("SIGTERM");
  await sleep(600);
  if (child.exitCode === null) child.kill("SIGKILL");
}

// The file itself: WAL persists across reopen, integrity ok.
{
  const db = new Database(join(dataDir, "app.db"));
  const mode = db.pragma("journal_mode", { simple: true });
  check("WAL persists in the database file", mode === "wal", `journal_mode=${mode}`);
  const integrity = db.pragma("integrity_check", { simple: true });
  check("integrity_check ok", integrity === "ok", String(integrity));
  db.close();
}

// batchWrites + contexts, against the built store itself
// on its own scratch database: one transaction for the
// stretch, whole-stretch rollback on a throw, and the
// window naming the context that wrote.
{
  const dir2 = mkdtempSync(join(tmpdir(), "awokin-disk-write-store-"));
  process.env.DATA_DIR = dir2;
  process.env.WRITE_LOG_MS = "800";
  const store = await import(join(root, "server/dist/store.js"));
  check("store journalMode wal", store.journalMode === "wal", store.journalMode);
  check("store synchronousMode NORMAL", store.synchronousMode === 1, String(store.synchronousMode));
  store.sqlite.exec("CREATE TABLE drive_probe (n INTEGER)");
  store.withWriteContext("drive:batch", () =>
    store.batchWrites(() => {
      const ins = store.sqlite.prepare("INSERT INTO drive_probe (n) VALUES (?)");
      for (let i = 0; i < 50; i++) ins.run(i);
    }));
  const n = store.sqlite.prepare("SELECT COUNT(*) AS n FROM drive_probe").get().n;
  check("batched stretch landed whole", n === 50, `rows=${n}`);
  let threw = false;
  try {
    store.batchWrites(() => {
      store.sqlite.prepare("INSERT INTO drive_probe (n) VALUES (999)").run();
      throw new Error("drive rollback probe");
    });
  } catch { threw = true; }
  const n2 = store.sqlite.prepare("SELECT COUNT(*) AS n FROM drive_probe").get().n;
  check("a throwing stretch rolls back whole", threw && n2 === 50, `rows=${n2}`);
  await sleep(1000);
  const snap = store.writeRateSnapshot();
  check("window names the writing context", (snap?.byContext?.["drive:batch"] ?? 0) === 50, JSON.stringify(snap?.byContext));
  check("batched writes counted as batched, not autocommit",
    (snap?.batchedWrites ?? 0) >= 50, `batched=${snap?.batchedWrites} autocommit=${snap?.autocommitCommits}`);
  store.sqlite.close();
  rmSync(dir2, { recursive: true, force: true });
}

rmSync(dataDir, { recursive: true, force: true });
console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASS");
process.exit(failures ? 1 : 0);
