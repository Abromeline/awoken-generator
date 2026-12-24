// DRIVE — RAIN SOUNDS (Nigel, 2026-12-24): his two
// uploaded rain recordings play when it is raining.
// lebaston100 main loop, FlatHill thunder storm layer.
// Run after npm run build.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, statSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const SCRATCH = join(process.env.HOME, "workspace/rain-sounds-scratch");
mkdirSync(SCRATCH, { recursive: true });
process.env.DATA_DIR = mkdtempSync(join(SCRATCH, "run-"));
process.env.PORT = "39987";
process.env.WORKSHOP_PASSWORD = "rain-drive-pw";
delete process.env.DISCORD_CLIENT_ID; delete process.env.DISCORD_CLIENT_SECRET; delete process.env.RESEND_API_KEY;
process.chdir(new URL("..", import.meta.url).pathname);
const BASE = "http://127.0.0.1:39987";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? (pass++, console.log("  PASS", n, d)) : (fail++, console.log("  FAIL", n, d)); };

// Assets: compressed excerpts, never the 50 MB raw WAV.
for (const f of ["rain-main-lebaston100.mp3", "rain-storm-flathill.mp3"]) {
  const sz = statSync(`client/src/assets/sounds/${f}`).size;
  check(`${f} ships small`, sz > 10000 && sz < 300000, `${sz} bytes`);
}
const credits = readFileSync("client/src/assets/sounds/CREDITS.md", "utf8");
check("credits: lebaston100 CC BY + FlatHill CC0 recorded",
  credits.includes("lebaston100") && credits.includes("CC BY 4.0") && credits.includes("FlatHill"));
const app = readFileSync("client/src/App.tsx", "utf8");
check("in-app About credit for lebaston100", app.includes("Rain without thunder") && app.includes("lebaston100"));
const terr = readFileSync("client/src/Territory.tsx", "utf8");
const table = readFileSync("client/src/Table.tsx", "utf8");
check("both faces feed served rain to the one module",
  terr.includes("setRainAudio") && terr.includes("water.rain.filter") &&
  table.includes("setRainAudio") && table.includes("water?.rain"));

await import("../server/dist/index.js");
await sleep(2500);
const browser = await puppeteer.launch({ headless: true,
  executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), protocolTimeout: 300000,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage();
page.on("pageerror", e => console.log("[pageerror]", String(e).slice(0, 200)));
await page.goto(BASE, { waitUntil: "networkidle2", timeout: 60000 }).catch(() => {});
await sleep(3000);
const probe0 = await page.evaluate(() => (window).__awokenRainAudio ?? null);
check("rain audio probe stands, silent with no rain", !!probe0 && probe0.mainGain === 0, JSON.stringify(probe0 && { ...probe0, set: undefined }));
await page.evaluate(() => (window).__awokenRainAudio.set({ rainingTiles: 6, storm: false }));
await sleep(4000);
const probe1 = await page.evaluate(() => { const p = (window).__awokenRainAudio; return { ...p, set: undefined }; });
check("raining: main loop decoded, playing, gain up; storm silent",
  probe1.ready.includes("main") && probe1.playing && probe1.mainGain > 0.2 && probe1.stormGain === 0, JSON.stringify(probe1));
await page.evaluate(() => (window).__awokenRainAudio.set({ rainingTiles: 6, storm: true }));
await sleep(4000);
const probe2 = await page.evaluate(() => { const p = (window).__awokenRainAudio; return { ...p, set: undefined }; });
check("storm: thunder layer decoded and sounding under main",
  probe2.ready.includes("storm") && probe2.stormGain > 0.08 && probe2.mainGain > probe2.stormGain, JSON.stringify(probe2));
await page.evaluate(() => (window).__awokenRainAudio.set({ rainingTiles: 0, storm: false }));
await sleep(7000);
const probe3 = await page.evaluate(() => { const p = (window).__awokenRainAudio; return { ...p, set: undefined }; });
check("rain ends: both layers fade to silence", probe3.mainGain < 0.01 && probe3.stormGain < 0.01, JSON.stringify(probe3));
await browser.close();
console.log(`drive-rain-sounds: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
