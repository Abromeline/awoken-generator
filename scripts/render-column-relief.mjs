// render-column-relief — the CLOSE PICTURES for column-grain
// attunement (Amendment 24, Nigel, 2026-12-06): a tile with
// attunement-made relief, and the same tile after its rise,
// the relief carried up whole.
//
// The harness pattern of render-close-harness.mjs (the
// border-patch proof pattern): VoxelLand3D.tsx is lifted
// whole (the React component cut out by a string-aware brace
// scan, the figure/still-only imports stubbed), bundled with
// esbuild, and its own buildChunk builds the near tier over
// the real generator's land — the census's probe island —
// under the seat's own light box, materials, and sky, at
// close range. The island's centre tile carries a served
// difference list, exactly as getTerritory serves one after
// column attune acts (scripts/drive-voxel-columns.mjs proves
// the server writes and serves these rows): a cluster of
// columns raised one and two cubes above the crown. The
// second frame serves the same island with the centre
// tile's height +1 and the difference list byte-identical —
// the Amendment 21 rise. It is a HARNESS render of the
// game's own chunk code, not the seat in its shell, and the
// report must say so.
//
// Run: PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache node scripts/render-column-relief.mjs
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { join } from "node:path";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const require = createRequire("/home/hatch/workspace/tools-chrome/package.json");
const puppeteer = require("puppeteer");
const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const OUT = join(process.env.HOME, "workspace/voxel-starfield-proof");
const SCRATCH = join(process.env.HOME, "workspace/close-harness-scratch");
mkdirSync(SCRATCH, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const lap = (m) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${m}`);

/* ── lift the seat's renderer, minus its React shell ─────── */
let src = readFileSync(join(root, "client/src/VoxelLand3D.tsx"), "utf8");
function cutLine(text, marker, replacement) {
  const i = text.indexOf(marker);
  if (i < 0) throw new Error(`marker not found: ${marker}`);
  const j = text.indexOf("\n", i);
  return text.slice(0, i) + replacement + text.slice(j);
}
src = cutLine(src, 'import { useEffect, useMemo, useRef } from "react";', "");
src = cutLine(src, 'import { loadImage } from "./wakeShared";',
  'const loadImage = (_s: string) => Promise.resolve(new Image());');
src = cutLine(src, 'import { TENDER_CLASSES',
  'const TENDER_CLASSES: Record<string, any> = {}; const tenderPose = (_c: any) => ""; type TenderClassId = string;');
src = cutLine(src, 'import { enemyImgFor',
  'const useEnemyArt = () => ({ data: null as any }); const enemyImgFor = (_a: any, _k: string) => null as string | null; const FRAY_WALK_FRAMES: string[] = []; const frayWalkFrameAt = (_t: number) => 0;');
src = cutLine(src, 'import { buildingImage',
  'const buildingImage = (_b: any) => null as string | null; const wheatStageImage = (_b: any) => null as string | null; const dreamWeedStageImage = (_b: any) => null as string | null;');
src = cutLine(src, 'import { detailDistance',
  'const detailDistance = () => 210; const getDetailLevel = () => "far"; const onDetailChange = (_f: () => void) => () => {}; const setDetailLevel = (_l: string) => {};');
src = cutLine(src, 'import shrubArt from', 'const shrubArt = "";');
src = cutLine(src, 'import seedBeaconArt from', 'const seedBeaconArt = "";');
// cut the component itself: string/comment-aware brace scan
{
  const start = src.indexOf("export default function VoxelLand3D");
  if (start < 0) throw new Error("component start not found");
  let i = src.indexOf("{", start), depth = 0, mode = "code";
  const stack = [];
  for (; i < src.length; i++) {
    const ch = src[i], nx = src[i + 1] ?? "";
    if (mode === "code") {
      if (ch === "/" && nx === "/") { mode = "line"; i++; }
      else if (ch === "/" && nx === "*") { mode = "block"; i++; }
      else if (ch === "'") mode = "sq";
      else if (ch === '"') mode = "dq";
      else if (ch === "`") mode = "tpl";
      else if (ch === "{") depth++;
      else if (ch === "}") {
        depth--;
        if (stack.length && depth === stack[stack.length - 1]) { stack.pop(); mode = "tpl"; }
        else if (depth === 0) { i++; break; }
      }
    } else if (mode === "line") { if (ch === "\n") mode = "code"; }
    else if (mode === "block") { if (ch === "*" && nx === "/") { mode = "code"; i++; } }
    else if (mode === "sq") { if (ch === "\\") i++; else if (ch === "'") mode = "code"; }
    else if (mode === "dq") { if (ch === "\\") i++; else if (ch === '"') mode = "code"; }
    else if (mode === "tpl") {
      if (ch === "\\") i++;
      else if (ch === "`") mode = "code";
      else if (ch === "$" && nx === "{") { stack.push(depth); depth++; mode = "code"; i++; }
    }
  }
  const after = src.slice(i);
  if (!/^\s*function clamp\(/.test(after)) throw new Error(`component cut landed wrong; next text: ${after.slice(0, 80)}`);
  src = src.slice(0, start) + after;
}
if (src.includes("useEffect(")) throw new Error("React hook survived the cut — refusing to bundle a partial lift");

/* ── the driver: the seat's own scene values, close camera ── */
src += `
/* ══ CLOSE-RENDER HARNESS DRIVER (evidence only) ══ */
const hcManager = new THREE.LoadingManager();
const hcTexLoader = new THREE.TextureLoader(hcManager);
function hcLoadTex(file: string, srgb: boolean) {
  const t = hcTexLoader.load(file);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const hcHexDist = (q: number, r: number) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
const hcTiles: any[] = [];
{ let id = 1; for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) {
  if (hcHexDist(q, r) > 3) continue;
  const cursed = hcHexDist(q, r) > 1;
  /* every clean tile at ONE served height (4) — a level
     plateau, so the shaped tile's relief and its rise are
     read against an even ring, not against dealt height
     differences between tiles (the census proves the law
     on the varied land; the picture's work is to show the
     relief and its carriage, plainly) */
  hcTiles.push({ id: id++, q, r, element: "root", cursed, spark: false, building: null,
    height: cursed ? 0 : 4, attunePoints: 0, attuneElement: null, mix: null,
    traysSealed: cursed ? 0 : 3 });
} }
/* THE SHAPED TILE (Amendment 24): the island's centre tile
   (q 0, r 0 — lattice centre 0,0) carries the difference
   list attunement wrote: a knoll of columns at the tile's
   heart, raised one and two cubes above its crown, exactly
   as the server serves them (i, j, offset, bank). */
const HC_RELIEF = [
  { i: 0, j: 0, offset: 2, bank: 0 },
  { i: 1, j: 0, offset: 2, bank: 0 }, { i: 0, j: 1, offset: 2, bank: 0 }, { i: -1, j: 1, offset: 1, bank: 0 },
  { i: -1, j: 0, offset: 1, bank: 0 }, { i: 0, j: -1, offset: 1, bank: 0 }, { i: 1, j: -1, offset: 1, bank: 0 },
  { i: 2, j: 0, offset: 1, bank: 0 }, { i: 0, j: 2, offset: 1, bank: 0 }, { i: -2, j: 2, offset: 1, bank: 0 },
  { i: 2, j: -1, offset: 1, bank: 0 }, { i: 1, j: 1, offset: 1, bank: 0 }, { i: -1, j: 2, offset: 1, bank: 0 },
];
const hcCentre = hcTiles.find((t) => t.q === 0 && t.r === 0) as any;
hcCentre.columns = HC_RELIEF;
const hcLand = generateLand(hcTiles);
/* THE RISEN LAND: the same island, the centre tile's served
   height +1 (its rise), the difference list untouched — the
   second frame is built from this land. */
const hcRisenTiles = hcTiles.map((t) => t === hcCentre ? { ...t, height: (t.height ?? 0) + 1, columns: HC_RELIEF } : t);
const hcRisenLand = generateLand(hcRisenTiles);
const hcScene = new THREE.Scene();
hcScene.background = new THREE.Color(0x0c1f13);
hcScene.fog = new THREE.Fog(0x0c1f13, 300, 700);
const hcCamera = new THREE.PerspectiveCamera(42, 1180 / 820, 0.5, 1200);
hcCamera.up.set(0, 0, 1);
hcScene.add(new THREE.HemisphereLight(0xbccbe8, 0x2a2019, 1.6));
const hcKey = new THREE.DirectionalLight(0xfff0da, 1.9); hcKey.position.set(60, 30, 90); hcScene.add(hcKey);
const hcFill = new THREE.DirectionalLight(0x8fa5cc, 0.35); hcFill.position.set(-70, -50, 30); hcScene.add(hcFill);
const hcCamFill = new THREE.DirectionalLight(0xdfe8f5, 0.75); hcCamFill.position.set(40, 80, 60); hcScene.add(hcCamFill);
/* the sky, the seat's own construction and values */
const hcSky = new THREE.Group(); hcScene.add(hcSky);
{
  const skyTex = hcTexLoader.load(nebulaSky);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyTex.wrapS = THREE.MirroredRepeatWrapping;
  const backdrop = new THREE.Mesh(new THREE.SphereGeometry(880, 40, 24),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  (backdrop.material as THREE.MeshBasicMaterial).color.setRGB(1.2, 1.3, 1.14);
  backdrop.renderOrder = -10; hcSky.add(backdrop);
  const washTex = skyTex.clone();
  washTex.wrapS = THREE.MirroredRepeatWrapping; washTex.wrapT = THREE.MirroredRepeatWrapping;
  washTex.repeat.set(1.7, 1.7); washTex.offset.set(0.37, 0.11); washTex.needsUpdate = true;
  const wash = new THREE.Mesh(new THREE.SphereGeometry(845, 40, 24),
    new THREE.MeshBasicMaterial({ map: washTex, side: THREE.BackSide, fog: false, depthWrite: false, transparent: true, opacity: 0.38 }));
  (wash.material as THREE.MeshBasicMaterial).color.setRGB(1.08, 1.18, 1.06);
  wash.rotation.z = 2.1; wash.renderOrder = -9; hcSky.add(wash);
  const starShell = (n: number, radius: number, size: number, opacity: number, seed: number) => {
    const pos = new Float32Array(n * 3);
    const rng = mulberry32(seed);
    for (let i = 0; i < n; i++) {
      const u = rng() * 2 - 1, th = rng() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      pos[i * 3] = radius * s * Math.cos(th); pos[i * 3 + 1] = radius * s * Math.sin(th); pos[i * 3 + 2] = radius * u;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size, sizeAttenuation: true, transparent: true, opacity, fog: false, depthWrite: false }));
    pts.renderOrder = -8; hcSky.add(pts);
  };
  starShell(900, 800, 2.4, 0.95, 7101);
  starShell(1700, 755, 1.4, 0.75, 7207);
}
/* the seat's own materials, built its way */
const hcMats = {} as Record<string, THREE.MeshStandardMaterial>;
for (const [name, def] of Object.entries(MATTER) as [string, (typeof MATTER)[string]][]) {
  const p = (PACKS as any)[def.pack];
  hcMats[name] = new THREE.MeshStandardMaterial({
    map: hcLoadTex(p.c, true), normalMap: hcLoadTex(p.n, false), normalScale: new THREE.Vector2(0.5, 0.5),
    color: new THREE.Color(def.tint[0], def.tint[1], def.tint[2]),
    roughness: 0.95, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
  });
}
const hcBarkMat = new THREE.MeshStandardMaterial({
  map: hcLoadTex(PACKS.bark.c, true), normalMap: hcLoadTex(PACKS.bark.n, false), normalScale: new THREE.Vector2(0.8, 0.8),
  color: new THREE.Color(1.95, 1.85, 1.65), roughness: 1, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
});
const hcLeafMat = new THREE.MeshStandardMaterial({
  map: leafTexture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, metalness: 0,
  color: new THREE.Color(0.85, 0.9, 0.8), vertexColors: true,
});
const hcTuftMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
const hcWaterMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color("#bcd9ee"), side: THREE.DoubleSide, transparent: true, opacity: 0.84,
  roughness: 0.16, metalness: 0.05, emissive: new THREE.Color("#16283a"), emissiveIntensity: 0.55, depthWrite: false,
});
const hcWorld = new THREE.Group(); hcScene.add(hcWorld);
const hcRt: any = { land: hcLand, chunks: new Map(), worldGroup: hcWorld, mats: hcMats,
  waterMat: hcWaterMat, tuftGeo: tuftGeometry(), tuftMat: hcTuftMat, barkMat: hcBarkMat, leafMat: hcLeafMat };
for (const gt of hcLand.tiles) buildChunk(hcRt, { key: "hc" + gt.tile.id, tiles: [gt], tier: TIER_NEAR, cx: gt.cx, cy: gt.cy });
/* the risen land stands in its own world group; a shot
   shows one world at a time */
const hcWorldRisen = new THREE.Group(); hcScene.add(hcWorldRisen); hcWorldRisen.visible = false;
const hcRtRisen: any = { land: hcRisenLand, chunks: new Map(), worldGroup: hcWorldRisen, mats: hcMats,
  waterMat: hcWaterMat, tuftGeo: tuftGeometry(), tuftMat: hcTuftMat, barkMat: hcBarkMat, leafMat: hcLeafMat };
for (const gt of hcRisenLand.tiles) buildChunk(hcRtRisen, { key: "hcr" + gt.tile.id, tiles: [gt], tier: TIER_NEAR, cx: gt.cx, cy: gt.cy });
let hcTopZ = 0, hcBest = Infinity;
for (const col of hcLand.columns.values()) { const d = Math.abs(col.dist); if (d < hcBest) { hcBest = d; hcTopZ = col.top; } }
const hcRenderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
hcRenderer.setPixelRatio(1);
hcRenderer.setSize(1180, 820);
hcRenderer.toneMapping = THREE.ACESFilmicToneMapping;
hcRenderer.toneMappingExposure = 1.3;
hcRenderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(hcRenderer.domElement);
(window as any).__hcInfo = { tiles: hcLand.tiles.length, columns: hcLand.columns.size, topZ: hcTopZ, centre: hcLand.centre };
(window as any).__hcShot = (azDeg: number, elDeg: number, radius: number, risen: boolean) => {
  hcWorld.visible = !risen; hcWorldRisen.visible = !!risen;
  /* ONE FIXED CAMERA for both frames — aimed at the shaped
     tile's crown AS IT STANDS IN THE RELIEF LAND — so the
     only difference between the two frames is the world:
     in the second, the tile and its relief stand one level
     higher in the same frame. */
  const gt = hcLand.tiles.find((t) => t.tile.q === 0 && t.tile.r === 0) as any;
  const topZ = gt ? gt.crown : hcTopZ;
  const cx = gt ? gt.cx : hcLand.centre.x, cy = gt ? gt.cy : hcLand.centre.y;
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180;
  const ce = Math.cos(el), se = Math.sin(el);
  hcCamera.position.set(
    cx + radius * ce * Math.cos(az),
    cy + radius * ce * Math.sin(az),
    topZ + radius * se,
  );
  hcCamera.lookAt(cx, cy, topZ);
  hcSky.position.copy(hcCamera.position);
  hcRenderer.render(hcScene, hcCamera);
  return hcRenderer.domElement.toDataURL("image/png");
};
hcManager.onLoad = () => { (window as any).__hcReady = true; };
`;

const entryPath = join(root, "client/src/__closeHarness.ts");
writeFileSync(entryPath, src);
try {
  execFileSync(join(root, "node_modules/.bin/esbuild"),
    [entryPath, "--bundle", "--format=iife", "--platform=browser",
     "--loader:.png=dataurl", "--loader:.jpg=dataurl",
     `--outfile=${join(SCRATCH, "bundle.js")}`], { stdio: "pipe" });
} finally {
  execFileSync("rm", ["-f", entryPath]);
}
lap("harness bundled");
writeFileSync(join(SCRATCH, "harness.html"),
  `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#0c1f13}</style></head><body><script src="bundle.js"></script></body></html>`);

const server = createServer((req, res) => {
  const name = req.url === "/" ? "harness.html" : req.url.slice(1);
  try {
    const data = readFileSync(join(SCRATCH, name));
    res.writeHead(200, { "content-type": name.endsWith(".js") ? "text/javascript" : "text/html" });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(41343, r));
lap("harness server on :41343");

const browser = await puppeteer.launch({ headless: true, protocolTimeout: 120000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
const page = await browser.newPage();
await page.setViewport({ width: 1180, height: 820 });
page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 300)));
page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text().slice(0, 200)); });
await page.goto("http://127.0.0.1:41343/harness.html", { waitUntil: "load", timeout: 120000 });
let ready = false;
for (let i = 0; i < 90; i++) {
  ready = await page.evaluate(() => window.__hcReady === true).catch(() => false);
  if (ready) break;
  await sleep(2000);
}
const info = await page.evaluate(() => window.__hcInfo ?? null).catch(() => null);
lap(`ready=${ready} info=${JSON.stringify(info)}`);
if (!ready) { console.log("HARNESS TEXTURES NEVER LOADED"); await browser.close(); server.close(); process.exit(1); }

async function shot(name, az, el, radius, risen) {
  const url = await page.evaluate((a, e, r, ri) => window.__hcShot(a, e, r, ri), az, el, radius, risen);
  writeFileSync(join(OUT, name), Buffer.from(url.split(",")[1], "base64"));
  lap(`wrote ${name} (az=${az} el=${el} radius=${radius} risen=${risen})`);
}
/* the same camera for both frames — only the tile's crown
   moves between them, so the relief's ride up is read
   against the island around it */
await shot("probe-column-relief.png", 45, 38, 16, false);
await shot("probe-column-risen.png", 45, 38, 16, true);
await shot("probe-column-relief-topdown.png", 45, 85, 13, false);
await shot("probe-column-risen-topdown.png", 45, 85, 13, true);
await browser.close();
server.close();
process.exit(0);
