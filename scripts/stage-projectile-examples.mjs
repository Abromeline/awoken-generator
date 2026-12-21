// Close-up projectile examples for Nigel's eye: same ember
// reckoning (matterFx burstSpecs/orbit) drawn large per type.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const PROOF = join(process.env.HOME, "workspace/blueprint-fx-proof-2026-12-21");
mkdirSync(PROOF, { recursive: true });
const rng = (seed) => { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
function embers(seed, n, color, cx, cy, spread, size) {
  const r = rng(seed); let out = "";
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = spread * (0.3 + r() * 0.9), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.6 - r() * 30, s = size * (0.5 + r());
    out += `<circle cx="${x}" cy="${y}" r="${s * 2.1}" fill="${color}" opacity="0.28"/><circle cx="${x}" cy="${y}" r="${s}" fill="${color}" opacity="0.95"/>`;
  } return out;
}
function chunks(seed, n, cx, cy) {
  const r = rng(seed); let out = "";
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = 40 + r() * 90, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.55, s = 7 + r() * 9;
    out += `<polygon points="${[0,1,2,3,4,5].map(k=>`${x+Math.cos(k*1.047+0.52)*s},${y+Math.sin(k*1.047+0.52)*s}`).join(" ")}" fill="#9a7d5a" opacity="0.95"/>`;
  } return out;
}
const cell = (title, inner) => `<div style="background:#10201c;border-radius:14px;padding:14px;color:#e8e2d2;font:600 20px sans-serif;text-align:center">
<svg viewBox="0 0 360 220" width="360" height="220">${inner}</svg><div>${title}</div></div>`;
const core = (color, s=26) => `<polygon points="230,110 150,92 118,110 150,128" fill="${color}"/>`;
const html = `<body style="margin:0;background:#0a1512;display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:16px">` +
cell("Dark shard — violet-black, ember trail", embers(11, 26, "#8a3ffc", 180, 110, 95, 4) + core("#2a1038")) +
cell("Web — pale strands", Array.from({length:9},(_,i)=>`<line x1="215" y1="110" x2="${40+i*9}" y2="${55+i*14}" stroke="#e8f2f0" stroke-width="2" opacity="0.6"/>`).join("") + core("#cfe4e2")) +
cell("Stone — heavy chunks + dust", chunks(23, 16, 180, 110) + embers(29, 18, "#c9b18c", 180, 130, 80, 2.4) + core("#6e5a42")) +
cell("Fire — embers + flame trail", embers(37, 34, "#ff7a2a", 150, 110, 105, 4.6) + `<ellipse cx="150" cy="110" rx="85" ry="26" fill="#ff7a2a" opacity="0.35"/>` + core("#ffb347")) +
cell("Matter meteor — big burst (40)", embers(41, 60, "#ff9a3c", 180, 110, 130, 5.4) + `<ellipse cx="180" cy="150" rx="120" ry="34" fill="none" stroke="#ff9a3c" stroke-width="5" opacity="0.7"/>` + core("#7a4a22")) +
cell("Plain — no trail, no burst", core("#d8d2c2")) +
`</body>`;
writeFileSync(join(PROOF, "projectile-examples.html"), html);
const browser = await puppeteer.launch({ headless: true, executablePath: join(process.env.HOME, "workspace/tools-chrome/cft-156/chrome-linux64/chrome"), args: ["--no-sandbox"] });
const page = await browser.newPage();
await page.setViewport({ width: 820, height: 980 });
await page.setContent(html, { waitUntil: "load" });
await page.screenshot({ path: join(PROOF, "projectile-examples.png") });
await browser.close();
console.log("examples staged");
