// pictures-voxel-taper — the picture leg of the tapered
// underside proof (Amendment 27, in the form Nigel
// approved on the hex-stepping pictures, 2026-12-09).
//
// Three pictures, rendered from the REAL generator
// through the game's own geometry builders (Bucket,
// addPrism, prismMatter — lifted verbatim from the tree
// under test), in a small standalone three.js page: the
// full seat's screenshot path starves on this shared rig,
// and the underside is a geometry claim — the game's own
// emitted triangles, lit plainly, are the honest proof.
//
//   taper-hexstep-game-island.png — the 19-tile island
//     from below-side, framed like the approved proof
//     picture (taper-hexstep-island.png): every tile's
//     hexes stepping down in number, the whole underside
//     gathering toward the island's heart.
//   taper-hexstep-game-single-tile.png — one tile from a
//     low side angle, the approved proof's single-tile
//     framing: the rim ending at the plane, the centre
//     hex deepest, nothing but full hex columns.
//   taper-tops-before-after.png — the SAME island from
//     directly above, rendered with the current
//     origin/main code (git ba8f712, the flat build) and
//     with this build, side by side: the tops must be
//     indistinguishable (Nigel's second verdict on the
//     proof pictures was "THE TOPS SEEM DISTORTED" — the
//     game build takes its tops from the served data,
//     and this picture is the proof it moved none). The
//     script also counts differing pixels between the
//     two top renders and prints the count.
// Run: PUPPETEER_CACHE_DIR=~/workspace/tools-chrome/.cache \
//   node scripts/pictures-voxel-taper.mjs
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
process.chdir(root);
const HOME = process.env.HOME;
const scratch = mkdtempSync(join(root, ".pictures-taper-"));
const esbuild = join(root, "node_modules/.bin/esbuild");
const PROOF = join(HOME, "workspace/voxel-taper-proof");
mkdirSync(PROOF, { recursive: true });
const BASE = "ba8f712";

const require = createRequire(join(HOME, "workspace/tools-chrome/package.json"));
const puppeteer = require("puppeteer");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function lift(text, fromMarker, toMarker, label) {
  const a = text.indexOf(fromMarker);
  if (a < 0) throw new Error(`lift ${label}: start marker not found: ${fromMarker}`);
  const b = text.indexOf(toMarker, a);
  if (b < 0) throw new Error(`lift ${label}: end marker not found: ${toMarker}`);
  return text.slice(a, b).trimEnd();
}
function harnessFrom(fileText, genLabel) {
  const prismHead = lift(fileText, "const PRISM_R", "/* ── merged-geometry buckets", "prism head");
  const matter = lift(fileText, "const MATTER", "function hashStr", "matter");
  const sideDirs = lift(fileText, "const SIDE_DIRS", "function addPrism", "side dirs")
    .replace(/[\s\S]*?(const SIDE_DIRS)/, "$1");
  const bucket = lift(fileText, "class Bucket", "/** One unit prism", "bucket");
  const addPrism = lift(fileText, "function addPrism", "/** A prism stretched", "addPrism");
  const prismMatter = lift(fileText, "function prismMatter", "const LATTICE_DIRS", "prism matter");
  const latticeDirsLine = fileText.match(/const LATTICE_DIRS = .*/)[0];
  const water = lift(fileText, "function addWaterPrism", "/* props access", "water");
  return `
import * as THREE from "three";
import { hash3, LATTICE_S } from "./${genLabel}.ts";
${prismHead}
${matter}
${sideDirs}
${bucket}
${addPrism}
${water}
${prismMatter}
${latticeDirsLine}
/* buildChunk's NEAR loop, prisms and water only, isDark=false —
   the same shell rule, the same mask, the same bottom faces */
function buildNearBuckets(land: any) {
  const buckets = new Map<string, Bucket>();
  const bucketFor = (s: string) => { let b = buckets.get(s); if (!b) { b = new Bucket(); buckets.set(s, b); } return b; };
  const waterBucket = new Bucket();
  const colSlope = (c: any): number => {
    let s = 0;
    for (const [di, dj] of LATTICE_DIRS) {
      const n = land.columns.get(\`\${c.i + di},\${c.j + dj}\`);
      if (n) s = Math.max(s, Math.abs(n.top - c.top));
      else s = Math.max(s, 2);
    }
    return s;
  };
  for (const gt of land.tiles) {
    if (gt.tile.cursed && !gt.columns.length) continue;
    for (const col of gt.columns) {
      const slope = colSlope(col);
      for (let z = col.bottom; z <= col.top; z++) {
        const isTop = z === col.top, isBottom = z === col.bottom;
        let sideMask = 0;
        for (let k = 0; k < 6; k++) {
          const [di, dj] = SIDE_DIRS[k];
          const n = land.columns.get(\`\${col.i + di},\${col.j + dj}\`);
          if (!n || n.top < z || n.bottom > z) sideMask |= 1 << k;
        }
        if (!isTop && !isBottom && sideMask === 0) continue;
        const m = prismMatter(col, z, slope);
        const def = MATTER[m as keyof typeof MATTER];
        const topB = bucketFor(m);
        const sideB = col.skin === "grass" ? bucketFor("dirt") : topB;
        addPrism(topB, sideB, col.x, col.y, z, PRISM_R, def.span, sideMask, isTop, isBottom);
      }
      if (gt.waterTop !== null && col.top < gt.waterTop) {
        addWaterPrism(waterBucket, col.x, col.y, gt.waterTop, col.top);
      }
    }
  }
  let tris = waterBucket.idx.length / 3;
  for (const b of buckets.values()) tris += b.idx.length / 3;
  return { buckets, waterBucket, tris };
}
export { buildNearBuckets, PRISM_R, MATTER };
`;
}

const PAGE = `
import * as THREE from "three";
import { generateLand } from "./GENFILE";
import { buildNearBuckets } from "./HARNESSFILE";

const params = new URLSearchParams(location.hash.slice(1));
const landKind = params.get("land") || "island";
const camPos = (params.get("cam") || "0,-30,-20").split(",").map(Number);
const camTgt = (params.get("tgt") || "0,0,-4").split(",").map(Number);
const camUp = (params.get("up") || "0,0,1").split(",").map(Number);

const hexDist = (q: number, r: number) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
function tileRow(id: number, q: number, r: number, cursed: boolean, height: number) {
  return {
    id, q, r, element: "root", cursed, spark: false, building: null,
    height, attunePoints: 0, attuneElement: null, mix: null, traysSealed: cursed ? 0 : 2, rubbleHeight: 0,
  };
}
const islandTiles: any[] = [];
{ let id = 1; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) { if (hexDist(q, r) > 2) continue; islandTiles.push(tileRow(id++, q, r, false, 3 + ((q * 7 + r * 13 + 5) % 3))); } }
const singleTiles: any[] = [tileRow(1, 0, 0, false, 3)];
const land = generateLand(landKind === "tile" ? singleTiles : islandTiles);

const SKIN_COLOR: Record<string, string> = {
  rock: "#8d8175", rockFace: "#847768", rockDark: "#655c50", wetrock: "#6d6a63",
  skyrock: "#9aa3b5", scree: "#98907f", dirt: "#7d5f42", grass: "#69984c",
  clay: "#a06a4a", pad: "#8f8a7c", crust: "#4a4258", darkgrowth: "#33323d",
};
const canvas = document.getElementById("c") as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070d);
const { buckets, waterBucket, tris } = buildNearBuckets(land);
for (const [skin, b] of buckets) {
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(SKIN_COLOR[skin] || "#888888"), roughness: 0.95, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  const mesh = b.build(mat);
  if (mesh) scene.add(mesh);
}
const waterMesh = waterBucket.build(new THREE.MeshStandardMaterial({ color: new THREE.Color(0x3f7f9e), roughness: 0.35, metalness: 0, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
if (waterMesh) scene.add(waterMesh);
scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x33261a, 0.85));
const key = new THREE.DirectionalLight(0xfff2dd, 1.6); key.position.set(30, -20, 60); scene.add(key);
const under = new THREE.DirectionalLight(0xbfd4ff, 0.6); under.position.set(10, 30, -40); scene.add(under);
{
  const n = 500, pos = new Float32Array(n * 3);
  let s = 1234567;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let i = 0; i < n; i++) {
    const th = rnd() * Math.PI * 2, ph = Math.acos(2 * rnd() - 1), rr = 380;
    pos[i * 3] = rr * Math.sin(ph) * Math.cos(th); pos[i * 3 + 1] = rr * Math.sin(ph) * Math.sin(th); pos[i * 3 + 2] = rr * Math.cos(ph);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcdd8ff, size: 1.4, sizeAttenuation: false, fog: false })));
}
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 1200);
camera.up.set(camUp[0], camUp[1], camUp[2]);
camera.position.set(camPos[0], camPos[1], camPos[2]);
camera.lookAt(camTgt[0], camTgt[1], camTgt[2]);
let frames = 0;
renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
  frames++;
  if (frames === 12) { document.title = "DONE tris=" + tris; (window as any).__done = true; }
});
`;

async function buildVariant(label, genSrc, landSrc) {
  writeFileSync(join(scratch, `gen-${label}.ts`), genSrc);
  execFileSync(esbuild, [join(scratch, `gen-${label}.ts`), "--bundle", "--format=esm", `--outfile=${join(scratch, `gen-${label}.mjs`)}`], { stdio: "pipe" });
  writeFileSync(join(scratch, `harness-${label}.ts`), harnessFrom(landSrc, `gen-${label}`));
  const page = PAGE.replaceAll("GENFILE", `gen-${label}.ts`).replaceAll("HARNESSFILE", `harness-${label}.ts`);
  writeFileSync(join(scratch, `page-${label}.ts`), page);
  execFileSync(esbuild, [join(scratch, `page-${label}.ts`), "--bundle", "--format=iife", `--outfile=${join(scratch, `page-${label}.js`)}`], { stdio: "pipe" });
  writeFileSync(join(scratch, `page-${label}.html`),
    `<!doctype html><meta charset="utf8"><style>html,body{margin:0;height:100%;overflow:hidden;background:#05070d}canvas{display:block}</style><canvas id="c"></canvas><script src="page-${label}.js"></script>`);
  return import(join(scratch, `gen-${label}.mjs`));
}

const genTreeSrc = readFileSync(join(root, "client/src/voxelGen.ts"), "utf8");
const landTreeSrc = readFileSync(join(root, "client/src/VoxelLand3D.tsx"), "utf8");
const genBaseSrc = execFileSync("git", ["show", `${BASE}:client/src/voxelGen.ts`], { encoding: "utf8" });
const landBaseSrc = execFileSync("git", ["show", `${BASE}:client/src/VoxelLand3D.tsx`], { encoding: "utf8" });
const genTaper = await buildVariant("taper", genTreeSrc, landTreeSrc);
await buildVariant("flat", genBaseSrc, landBaseSrc);

/* framing, from the tapered land itself */
const hexDist = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
function tileRow(id, q, r, cursed, height) {
  return { id, q, r, element: "root", cursed, spark: false, building: null, height, attunePoints: 0, attuneElement: null, mix: null, traysSealed: cursed ? 0 : 2, rubbleHeight: 0 };
}
const islandTiles = [];
{ let id = 1; for (let q = -2; q <= 2; q++) for (let r = -2; r <= 2; r++) { if (hexDist(q, r) > 2) continue; islandTiles.push(tileRow(id++, q, r, false, 3 + ((q * 7 + r * 13 + 5) % 3))); } }
const island = genTaper.generateLand(islandTiles);
let minZ = Infinity;
for (const c of island.columns.values()) minZ = Math.min(minZ, c.bottom - 1);
const { x: ix, y: iy } = island.centre, R = island.radius;

const shots = [
  // [variant, land, cam, tgt, up, outfile]
  ["taper", "island", [ix + R * 1.0, iy - R * 1.8, minZ - 18], [ix, iy, -5], [0, 0, 1], join(PROOF, "taper-hexstep-game-island.png")],
  ["taper", "tile", [11, -28, -1], [0, 0, -3.5], [0, 0, 1], join(PROOF, "taper-hexstep-game-single-tile.png")],
  ["flat", "island", [ix, iy - 0.01, 58], [ix, iy, 0], [0, 1, 0], join(scratch, "top-flat.png")],
  ["taper", "island", [ix, iy - 0.01, 58], [ix, iy, 0], [0, 1, 0], join(scratch, "top-taper.png")],
];

const LAUNCH = { headless: true, protocolTimeout: 300000, args: ["--no-sandbox", "--disable-dev-shm-usage", "--mute-audio", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--allow-file-access-from-files"] };
let browser = null;
try {
  browser = await puppeteer.launch(LAUNCH);
  const page = await browser.newPage();
  await page.setViewport({ width: 1150, height: 880, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => console.log("[pageerror]", String(e).slice(0, 240)));
  let shotNo = 0;
  for (const [variant, landKind, cam, tgt, up, path] of shots) {
    shotNo++;
    const hash = `land=${landKind}&cam=${cam.map((n) => n.toFixed(2)).join(",")}&tgt=${tgt.map((n) => n.toFixed(2)).join(",")}&up=${up.join(",")}`;
    await page.goto(`file://${join(scratch, `page-${variant}.html`)}?shot=${shotNo}#${hash}`, { waitUntil: "load", timeout: 120000 });
    await sleep(7000);
    let title = "";
    try { title = await page.title(); } catch { /* the frame matters, not the title */ }
    for (let i = 0; i < 3; i++) {
      try { await page.screenshot({ path }); break; }
      catch (e) { if (i === 2) throw e; await sleep(4000); }
    }
    console.log(`  shot ${path.split("/").pop()} (${title || "title unread"})`);
  }
  /* stitch the two top views side by side, with labels,
     and count the differing pixels between them */
  const stitchHtml = `<!doctype html><meta charset="utf8"><style>html,body{margin:0;background:#05070d}</style>
<canvas id="c" width="2300" height="880"></canvas>
<script>
const a = new Image(), b = new Image();
let loaded = 0;
function go() {
  if (++loaded < 2) return;
  const cv = document.getElementById("c"), ctx = cv.getContext("2d");
  ctx.drawImage(a, 0, 0); ctx.drawImage(b, 1150, 0);
  // the honest count: pixels that differ at all between
  // the flat build's tops and this build's tops
  const off = document.createElement("canvas"); off.width = 1150; off.height = 880;
  const octx = off.getContext("2d");
  octx.drawImage(a, 0, 0); const da = octx.getImageData(0, 0, 1150, 880).data;
  octx.drawImage(b, 0, 0); const db = octx.getImageData(0, 0, 1150, 880).data;
  let diff = 0, maxDelta = 0;
  for (let i = 0; i < da.length; i += 4) {
    const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
    if (d > 0) { diff++; if (d > maxDelta) maxDelta = d; }
  }
  ctx.fillStyle = "rgba(5,7,13,0.82)"; ctx.fillRect(18, 18, 520, 44); ctx.fillRect(1168, 18, 520, 44);
  ctx.font = "24px sans-serif"; ctx.fillStyle = "#e8e2d4";
  ctx.fillText("BEFORE — flat floor (Push 131, origin/main)", 34, 48);
  ctx.fillText("AFTER — tapered bottoms (this build)", 1184, 48);
  document.title = "DIFF pixels=" + diff + " maxDelta=" + maxDelta + " of " + (1150 * 880);
}
a.onload = go; b.onload = go;
a.src = "file://${join(scratch, "top-flat.png")}";
b.src = "file://${join(scratch, "top-taper.png")}";
</script>`;
  writeFileSync(join(scratch, "stitch.html"), stitchHtml);
  await page.setViewport({ width: 2300, height: 880, deviceScaleFactor: 1 });
  await page.goto(`file://${join(scratch, "stitch.html")}`, { waitUntil: "load", timeout: 60000 });
  await sleep(3000);
  const diffTitle = await page.title();
  await page.screenshot({ path: join(PROOF, "taper-tops-before-after.png") });
  console.log(`  shot taper-tops-before-after.png (${diffTitle})`);
} finally {
  if (browser) await browser.close();
  rmSync(scratch, { recursive: true, force: true });
}
console.log(`pictures in ${PROOF}`);
