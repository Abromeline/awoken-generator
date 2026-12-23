// Water hex rotation proof (Nigel, 2026-12-22 screenshot:
// "water tiles dont have the correct rotation").
//
// Measures the EMITTED geometry, not the constants: builds
// the same 6-sided cylinder syncWater builds, reads its
// ring vertices back, and checks the hex law on them —
// corners at 30+60k degrees, radius S/sqrt(3), and full
// edges shared with all six neighbours at bearings 0+60k
// one lattice step S away. Also pins the flat/Table faces
// to hex polygons (no water ellipses) and renders a
// before/after picture from the measured vertices.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import sharp from "sharp";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) { pass++; console.log(`ok   ${name}`); }
  else { fail++; console.log(`FAIL ${name} ${detail}`); }
};

// Lattice measures as voxelGen deals them.
const TILE_CENTRE_SPACING = 1.15 * 7;
const S = TILE_CENTRE_SPACING / 17;          // LATTICE_S
const PRISM_R = S / Math.sqrt(3);

function ringOf(geo) {
  const pos = geo.getAttribute("position");
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (Math.hypot(x, y) < PRISM_R * 0.5) continue; // cap centres
    if (![...seen.values()].some(p => Math.hypot(p.x - x, p.y - y) < 1e-4))
      seen.set(seen.size, { x, y, z });
  }
  return [...seen.values()].sort((a, b) =>
    Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));
}

function measure(label, geo) {
  const ring = ringOf(geo);
  check(`${label}: six ring corners`, ring.length === 6, `got ${ring.length}`);
  const angles = ring.map(p => (Math.atan2(p.y, p.x) * 180 / Math.PI + 360) % 360)
    .sort((a, b) => a - b);
  const want = [30, 90, 150, 210, 270, 330];
  check(`${label}: corners at 30+60k`,
    angles.every((a, i) => Math.abs(a - want[i]) < 0.01),
    `angles=${angles.map(a => a.toFixed(1)).join(",")}`);
  check(`${label}: radius S/sqrt(3)`,
    ring.every(p => Math.abs(Math.hypot(p.x, p.y) - PRISM_R) < 1e-6),
    `r=${ring.map(p => Math.hypot(p.x, p.y).toFixed(4)).join(",")} want ${PRISM_R.toFixed(4)}`);
  // Neighbours at bearings 0+60k, one step S: the two
  // corners of the facing edge must coincide with two of
  // the neighbour's corners (a shared FULL edge).
  let shared = 0;
  for (let k = 0; k < 6; k++) {
    const th = k * Math.PI / 3;
    const nx = Math.cos(th) * S, ny = Math.sin(th) * S;
    const coincident = ring.filter(p =>
      ring.some(q => Math.hypot(q.x - (p.x - nx), q.y - (p.y - ny)) < 1e-4)).length;
    if (coincident === 2) shared++;
  }
  check(`${label}: full edges shared with all 6 neighbours`, shared === 6,
    `shared=${shared}/6`);
  return ring;
}

// The geometry exactly as syncWater now builds it.
const geo = new THREE.CylinderGeometry(PRISM_R, PRISM_R, 1, 6);
geo.rotateX(Math.PI / 2);
const ring = measure("3D water cell", geo);

// The old geometry, for the picture's "before" and to prove
// the drive can tell the fault from the fix.
const oldGeo = new THREE.CylinderGeometry(PRISM_R * 0.98, PRISM_R * 0.98, 1, 6);
oldGeo.rotateX(Math.PI / 2); oldGeo.rotateZ(Math.PI / 6);
const oldRing = ringOf(oldGeo);
const oldAngles = oldRing.map(p => (Math.atan2(p.y, p.x) * 180 / Math.PI + 360) % 360);
check("old rotation really was 0+60k (fault reproduced)",
  oldAngles.every(a => { const m = ((a % 60) + 60) % 60; return m < 0.01 || m > 59.99; }),
  `angles=${oldAngles.map(a => a.toFixed(1)).join(",")}`);

// Source pins: every face wears the hex, none the ellipse,
// and the stray rotateZ is gone from the water road.
const voxel = readFileSync("client/src/VoxelLand3D.tsx", "utf8");
const sync = voxel.slice(voxel.indexOf("function syncWater("));
check("syncWater builds radius PRISM_R, no rotateZ",
  sync.includes("CylinderGeometry(PRISM_R, PRISM_R, 1, 6)") &&
  !sync.slice(0, sync.indexOf("lastWaterCells")).includes("geo.rotateZ"));
check("addWaterPrism defaults to PRISM_R edge-to-edge",
  voxel.includes("rad = PRISM_R)"));
for (const [file, grain] of [["client/src/Territory.tsx", "size / 17"],
                             ["client/src/Table.tsx", "TILE_SIZE / 17"]]) {
  const src = readFileSync(file, "utf8");
  const at = src.indexOf("data-water-cell");
  const around = src.slice(Math.max(0, at - 400), at + 200);
  check(`${file}: water cell is a hex polygon at column grain`,
    around.includes("<polygon") && around.includes(`hexCellPoints(`) &&
    around.includes(grain) && !around.includes("<ellipse"));
}

// Picture: measured rings tiled over a patch, before/after.
const proofDir = join(process.env.HOME, "workspace/water-hex-rotation-proof-2026-12-22");
mkdirSync(proofDir, { recursive: true });
function patch(r, cx, cy, scale, fill, stroke) {
  let out = "";
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const wx = S * (i + j / 2), wy = S * (Math.sqrt(3) / 2) * j;
    const pts = r.map(p =>
      `${(cx + (wx + p.x) * scale).toFixed(1)},${(cy - (wy + p.y) * scale).toFixed(1)}`).join(" ");
    out += `<polygon points="${pts}" fill="${fill}" fill-opacity="0.55" stroke="${stroke}" stroke-width="1.5"/>`;
  }
  return out;
}
const scale = 150;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="560">
<rect width="1100" height="560" fill="#20301f"/>
<text x="275" y="40" fill="#f2e8d5" font-size="21" text-anchor="middle" font-family="sans-serif">BEFORE — corners 0+60k, pointing at neighbours</text>
<text x="825" y="40" fill="#f2e8d5" font-size="21" text-anchor="middle" font-family="sans-serif">AFTER — corners 30+60k, full edges shared</text>
${patch(oldRing, 275, 300, scale, "#2e9fd8", "#bfe2f2")}
${patch(ring, 825, 300, scale, "#2e9fd8", "#bfe2f2")}
</svg>`;
writeFileSync(join(proofDir, "water-hex-rotation.svg"), svg);
await sharp(Buffer.from(svg)).png().toFile(join(proofDir, "water-hex-rotation.png"));
console.log(`picture: ${join(proofDir, "water-hex-rotation.png")}`);

console.log(`\ndrive-water-hex-rotation: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
