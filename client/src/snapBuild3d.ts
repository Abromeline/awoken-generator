// THE BUILD SYSTEM in the 3D world (Nigel, 2026-12-26): snap
// pieces drawn from the served record — foundations flat on top
// with stepped hex-column fill underneath (corners 30+60k,
// radius S/sqrt3, full shared edges), walls/doors/windows on cell
// edges, shingle/stone roofs with triangle pieces at slanted
// ends, six skins as palette swaps over the same geometry,
// alchemy shrine as a nature top-model on the columns, planted
// trees growing. Ordered pieces stand ghosted, rising by their
// carried-in progress.
import * as THREE from "three";
import type { SnapBuildState, SnapPiece } from "./api";
import { LATTICE_S, HEX_EDGE, hexZ } from "./voxelGen";

// Nigel, 2026-12-26 22:54: 3 foundation edges = 1 territory
// edge (9 columns along the side of the 17-across patch), so
// one foundation edge is 3 columns exactly.
export const CELL = 3; // column units, mirrors server CELL_COLUMNS
const CELL_W = CELL * LATTICE_S;
const U = CELL / 6; // piece detail scale vs the first 6-column module
const LEVEL_H = 1.5 * U;

export const SKIN_PALETTES: Record<string, { wall: string; mortar: string; timber: string; roof: string; stone: string; glow: string; door: string }> = {
  "dark-gothic": { wall: "#4a4250", mortar: "#241f2b", timber: "#3a2c22", roof: "#39445c", stone: "#5a5566", glow: "#ffd98a", door: "#4c3524" },
  "mossy-rootbound": { wall: "#5c6650", mortar: "#33402e", timber: "#4a3826", roof: "#5d4a33", stone: "#6b7560", glow: "#b6ff9e", door: "#543d28" },
  "sunbaked-terracotta": { wall: "#c08a5e", mortar: "#8a5f3d", timber: "#7a5230", roof: "#b45f3c", stone: "#cbb59a", glow: "#ffe6b0", door: "#6e4526" },
  "pagoda-lacquer": { wall: "#e8dcc4", mortar: "#b8a888", timber: "#9e2b25", roof: "#1f6f6b", stone: "#a89a80", glow: "#ffd98a", door: "#7e1f1a" },
  "frost-pale": { wall: "#b9c6d4", mortar: "#7e93a8", timber: "#5d6b7a", roof: "#8fb6cc", stone: "#cdd9e4", glow: "#cfeeff", door: "#4d5d6e" },
  "ember-obsidian": { wall: "#1d1a22", mortar: "#ff6a2a", timber: "#2b2126", roof: "#5c1f24", stone: "#332e3a", glow: "#ffb37a", door: "#241a20" },
};

const texCache = new Map<string, THREE.Texture>();
function patternTexture(skin: string, kind: "brick" | "shingle" | "flag"): THREE.Texture {
  const key = `${skin}:${kind}`;
  const hit = texCache.get(key); if (hit) return hit;
  const pal = SKIN_PALETTES[skin] ?? SKIN_PALETTES["dark-gothic"];
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = kind === "shingle" ? pal.roof : kind === "flag" ? pal.stone : pal.wall;
  g.fillRect(0, 0, 256, 256);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (kind === "brick") {
    const bh = 16, bw = 26; // small bricks (Nigel, 2026-12-27)
    for (let row = 0; row * bh < 256; row++) {
      const off = row % 2 ? -bw / 2 : 0;
      for (let x = off; x < 256; x += bw) {
        const v = 0.82 + rnd() * 0.36;
        g.fillStyle = shade(pal.wall, v);
        g.fillRect(x + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }
    g.strokeStyle = pal.mortar; g.lineWidth = 2;
    for (let row = 0; row * bh <= 256; row++) { g.beginPath(); g.moveTo(0, row * bh); g.lineTo(256, row * bh); g.stroke(); }
  } else if (kind === "shingle") {
    // Courses overlap downhill, staggered; edge tiles are cut to
    // the panel by the geometry, so courses meet the hip smooth.
    const ch = 22, tw = 30;
    for (let row = 8; row >= 0; row--) {
      const off = row % 2 ? -tw / 2 : 0;
      for (let x = off; x < 256; x += tw) {
        g.fillStyle = shade(pal.roof, 0.8 + rnd() * 0.4);
        g.fillRect(x + 1, row * ch, tw - 2, ch + 8);
        g.fillStyle = "rgba(0,0,0,0.35)";
        g.fillRect(x + 1, row * ch + ch + 4, tw - 2, 4);
      }
    }
  } else {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      g.fillStyle = shade(pal.stone, 0.85 + rnd() * 0.3);
      g.fillRect(x * 64 + 3, y * 64 + 3, 58, 58);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, tex);
  return tex;
}
function shade(hex: string, v: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * v), g = Math.min(255, ((n >> 8) & 255) * v), b = Math.min(255, (n & 255) * v);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
const matCache = new Map<string, THREE.Material>();
function mat(skin: string, kind: "brick" | "shingle" | "flag" | "timber" | "glow" | "door" | "stone" | "glass" | "slate" | "slate2" | "root" | "cyan" | "gold"): THREE.Material {
  const key = `${skin}:${kind}`;
  const hit = matCache.get(key); if (hit) return hit;
  const pal = SKIN_PALETTES[skin] ?? SKIN_PALETTES["dark-gothic"];
  let m: THREE.Material;
  if (kind === "brick" || kind === "shingle" || kind === "flag")
    m = new THREE.MeshStandardMaterial({ map: patternTexture(skin, kind), roughness: 0.92 });
  else if (kind === "glass")
    // see-through pane (Nigel, 2026-12-27): never a solid yellow block
    m = new THREE.MeshStandardMaterial({ color: "#ffe2b0", transparent: true, opacity: 0.32, roughness: 0.15, depthWrite: false, emissive: pal.glow, emissiveIntensity: 0.25 });
  else if (kind === "slate" || kind === "slate2")
    m = new THREE.MeshStandardMaterial({ color: shade(pal.roof, kind === "slate" ? 1.15 : 0.85), roughness: 0.9 });
  else if (kind === "root")
    m = new THREE.MeshStandardMaterial({ color: "#2e2118", roughness: 1 });
  else if (kind === "cyan")
    m = new THREE.MeshStandardMaterial({ color: "#19e6f2", emissive: "#19e6f2", emissiveIntensity: 1.8, roughness: 0.4 });
  else if (kind === "gold")
    m = new THREE.MeshStandardMaterial({ color: "#a87c2a", roughness: 0.45, metalness: 0.6 });
  else if (kind === "glow")
    m = new THREE.MeshStandardMaterial({ color: pal.glow, emissive: pal.glow, emissiveIntensity: 1.6, roughness: 0.4 });
  else
    m = new THREE.MeshStandardMaterial({ color: kind === "timber" ? pal.timber : kind === "door" ? pal.door : pal.stone, roughness: 0.9 });
  matCache.set(key, m);
  return m;
}
function box(w: number, d: number, h: number, material: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, d, h), material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
const cellCentre = (gx: number, gy: number) => ({ x: (gx * CELL + CELL / 2) * LATTICE_S, y: (gy * CELL + CELL / 2) * LATTICE_S });

function foundationGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const datumZ = hexZ(p.datumEighths / 8);
  // Stepped fill: one hex prism per footprint column, from its own
  // top exactly to the datum — no air underneath.
  const fillMat = mat(p.skin, "stone");
  for (const c of p.footprint) {
    const topZ = hexZ(c.top / 8);
    const h = Math.max(0.02, datumZ - topZ);
    const geo = new THREE.CylinderGeometry(HEX_EDGE, HEX_EDGE, h, 6);
    const m = new THREE.Mesh(geo, fillMat);
    m.rotation.x = Math.PI / 2; m.rotation.y = Math.PI / 6; // corners 30+60k
    m.position.set((c.i + c.j / 2) * LATTICE_S, (Math.sqrt(3) / 2) * c.j * LATTICE_S, topZ + h / 2);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
  const { x, y } = cellCentre(p.gx, p.gy);
  if (p.kind === "foundation-triangle") {
    const shape = new THREE.Shape();
    const hw = CELL_W / 2;
    const corners: [number, number][][] = [
      [[-hw, -hw], [hw, -hw], [-hw, hw]], [[-hw, -hw], [hw, -hw], [hw, hw]],
      [[hw, hw], [-hw, hw], [hw, -hw]], [[hw, hw], [-hw, hw], [-hw, -hw]],
    ];
    const pts = corners[p.rot];
    shape.moveTo(pts[0][0], pts[0][1]); shape.lineTo(pts[1][0], pts[1][1]); shape.lineTo(pts[2][0], pts[2][1]); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16 * U, bevelEnabled: false });
    const m = new THREE.Mesh(geo, mat(p.skin, "flag"));
    m.position.set(x, y, datumZ); m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  } else {
    g.add(box(CELL_W, CELL_W, 0.16 * U, mat(p.skin, "flag"), x, y, datumZ + 0.08 * U));
  }
  return g;
}

function wallGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8) + 0.16 * U + (p.level - 1) * LEVEL_H;
  const horiz = p.rot === 0 || p.rot === 2;
  const ex = x + (p.rot === 1 ? CELL_W / 2 : p.rot === 3 ? -CELL_W / 2 : 0);
  const ey = y + (p.rot === 0 ? CELL_W / 2 : p.rot === 2 ? -CELL_W / 2 : 0);
  const t = 0.18 * U;
  const wallMat = mat(p.skin, "brick");
  if (p.kind === "wall") {
    g.add(box(horiz ? CELL_W : t, horiz ? t : CELL_W, LEVEL_H, wallMat, ex, ey, baseZ + LEVEL_H / 2));
  } else if (p.kind === "window") {
    // Sill, lintel and side cheeks around a glowing arch window.
    const seg = (w: number, d: number, h: number, ox: number, oy: number, oz: number, material = wallMat) =>
      g.add(box(w, d, h, material, ex + ox, ey + oy, baseZ + oz));
    if (horiz) {
      seg(CELL_W, t, 0.45 * U, 0, 0, 0.225 * U); seg(CELL_W, t, 0.35 * U, 0, 0, LEVEL_H - 0.175 * U);
      seg(0.8 * U, t, LEVEL_H - 0.8 * U, -CELL_W / 2 + 0.4 * U, 0, LEVEL_H / 2); seg(0.8 * U, t, LEVEL_H - 0.8 * U, CELL_W / 2 - 0.4 * U, 0, LEVEL_H / 2);
      seg(CELL_W - 2.1 * U, 0.03 * U, LEVEL_H - 1.05 * U, 0, 0.05 * U, LEVEL_H / 2, mat(p.skin, "glow")); // interior glow behind glass
      seg(CELL_W - 1.6 * U, 0.05 * U, LEVEL_H - 0.8 * U, 0, -0.02 * U, LEVEL_H / 2, mat(p.skin, "glass"));
      seg(0.07 * U, 0.1 * U, LEVEL_H - 0.8 * U, 0, -0.03 * U, LEVEL_H / 2, mat(p.skin, "timber")); // mullions
      seg(CELL_W - 1.6 * U, 0.1 * U, 0.07 * U, 0, -0.03 * U, LEVEL_H / 2, mat(p.skin, "timber"));
    } else {
      seg(t, CELL_W, 0.45 * U, 0, 0, 0.225 * U); seg(t, CELL_W, 0.35 * U, 0, 0, LEVEL_H - 0.175 * U);
      seg(t, 0.8 * U, LEVEL_H - 0.8 * U, 0, -CELL_W / 2 + 0.4 * U, LEVEL_H / 2); seg(t, 0.8 * U, LEVEL_H - 0.8 * U, 0, CELL_W / 2 - 0.4 * U, LEVEL_H / 2);
      seg(0.03 * U, CELL_W - 2.1 * U, LEVEL_H - 1.05 * U, 0.05 * U, 0, LEVEL_H / 2, mat(p.skin, "glow"));
      seg(0.05 * U, CELL_W - 1.6 * U, LEVEL_H - 0.8 * U, -0.02 * U, 0, LEVEL_H / 2, mat(p.skin, "glass"));
      seg(0.1 * U, 0.07 * U, LEVEL_H - 0.8 * U, -0.03 * U, 0, LEVEL_H / 2, mat(p.skin, "timber"));
      seg(0.1 * U, CELL_W - 1.6 * U, 0.07 * U, -0.03 * U, 0, LEVEL_H / 2, mat(p.skin, "timber"));
    }
  } else if (p.kind === "door") {
    const seg = (w: number, d: number, h: number, ox: number, oy: number, oz: number, material = wallMat) =>
      g.add(box(w, d, h, material, ex + ox, ey + oy, baseZ + oz));
    if (horiz) {
      seg(CELL_W, t, 0.3 * U, 0, 0, LEVEL_H - 0.15 * U);
      seg(0.85 * U, t, LEVEL_H, -CELL_W / 2 + 0.425 * U, 0, LEVEL_H / 2); seg(0.85 * U, t, LEVEL_H, CELL_W / 2 - 0.425 * U, 0, LEVEL_H / 2);
    } else {
      seg(t, CELL_W, 0.3 * U, 0, 0, LEVEL_H - 0.15 * U);
      seg(t, 0.85 * U, LEVEL_H, 0, -CELL_W / 2 + 0.425 * U, LEVEL_H / 2); seg(t, 0.85 * U, LEVEL_H, 0, CELL_W / 2 - 0.425 * U, LEVEL_H / 2);
    }
    // The door leaf itself, hinged: shut in its frame, open swung in.
    const leafW = CELL_W - 1.7 * U;
    const hinge = new THREE.Group();
    for (let i = 0; i < 4; i++) { // plank door, not a slab
      const at = (i + 0.5) * leafW / 4;
      hinge.add(box(horiz ? leafW / 4 - 0.015 : 0.09 * U, horiz ? 0.09 * U : leafW / 4 - 0.015,
        LEVEL_H - 0.3 * U, mat(p.skin, i % 2 ? "timber" : "door"),
        horiz ? at : 0, horiz ? 0 : at, (LEVEL_H - 0.3 * U) / 2));
    }
    for (const bz of [0.28, 0.72]) // iron bands
      hinge.add(box(horiz ? leafW : 0.12 * U, horiz ? 0.12 * U : leafW, 0.07 * U,
        new THREE.MeshStandardMaterial({ color: "#33333a", roughness: 0.6, metalness: 0.5 }),
        horiz ? leafW / 2 : 0, horiz ? 0 : leafW / 2, (LEVEL_H - 0.3 * U) * bz));
    hinge.position.set(horiz ? ex - leafW / 2 : ex, horiz ? ey : ey - leafW / 2, baseZ);
    if (p.doorOpen) hinge.rotation.z = horiz ? -1.9 : 1.9;
    g.add(hinge);
  }
  // Timber band along the top of every wall piece.
  g.add(box(horiz ? CELL_W : 0.24 * U, horiz ? 0.24 * U : CELL_W, 0.14 * U, mat(p.skin, "timber"), ex, ey, baseZ + LEVEL_H - 0.02 * U));
  return g;
}

function roofGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8) + 0.16 * U + p.level * LEVEL_H;
  const material = mat(p.skin, p.kind.includes("stone") ? "flag" : "shingle");
  const rise = 1.1 * U, over = 0.25 * U;
  if (p.kind.includes("triangle")) {
    // Triangle roof piece: a sloped triangular panel whose outer
    // edge follows the hip/wall line it meets exactly.
    const hw = CELL_W / 2 + over;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hw); shape.lineTo(hw, -hw); shape.lineTo(0, hw); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1 * U, bevelEnabled: false });
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, baseZ); m.rotation.z = p.rot * Math.PI / 2;
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    return g;
  }
  const slopeLen = Math.hypot(CELL_W / 2 + over, rise);
  const angle = Math.atan2(rise, CELL_W / 2 + over);
  for (const side of [-1, 1]) {
    const panel = box(CELL_W + over * 2, slopeLen, 0.09 * U, material, 0, 0, 0);
    const holder = new THREE.Group();
    panel.position.set(0, side * (CELL_W / 4 + over / 2), rise / 2);
    panel.rotation.x = -side * angle;
    holder.add(panel);
    holder.position.set(x, y, baseZ);
    holder.rotation.z = p.rot * Math.PI / 2;
    g.add(holder);
  }
  const ridge = box(CELL_W + over * 2, 0.22 * U, 0.16 * U, mat(p.skin, "timber"), x, y, baseZ + rise + 0.04 * U);
  ridge.rotation.z = p.rot * Math.PI / 2;
  g.add(ridge);
  return g;
}

function shrineGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8);
  const stone = mat(p.skin, "stone");
  for (let k = 0; k < 6; k++) {
    const a = (30 + 60 * k) * Math.PI / 180; // standing stones on the hex corners
    const h = (1.5 + (k % 3) * 0.35) * U;
    const m = box(0.34 * U, 0.26 * U, h, stone, x + Math.cos(a) * 1.15 * U, y + Math.sin(a) * 1.15 * U, baseZ + h / 2);
    m.rotation.z = a; m.rotation.y = (k % 2 ? 1 : -1) * 0.06;
    g.add(m);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85 * U, 0.05 * U, 8, 40), mat(p.skin, "glow"));
  ring.position.set(x, y, baseZ + 0.12 * U); g.add(ring);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * U, 0.4 * U, 0.5 * U, 6), stone);
  basin.rotation.x = Math.PI / 2; basin.position.set(x, y, baseZ + 0.25 * U); basin.castShadow = true;
  g.add(basin);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.3 * U, 18, 14), mat(p.skin, "glow"));
  orb.position.set(x, y, baseZ + 1.25 * U); g.add(orb);
  const light = new THREE.PointLight(0xffc37a, 14, 7, 1.9);
  light.position.set(x, y, baseZ + 1.4 * U); g.add(light);
  return g;
}


/* ── NEW BUILD-SYSTEM PIECES for the Champions Hall (Nigel,
   2026-12-27: build the Hall WITH our build system). Pieces the
   Hall needs that the kit lacked, added to the kit itself:
   roof-spire-shingle (Housing) and root-tendril (Nature). ── */
function spireGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8) + 0.16 * U + p.level * LEVEL_H;
  const R = CELL_W * 0.82, H = 3.2;
  // crenellated crown ring the spire stands in
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const m = box(0.16, 0.09, 0.24, mat(p.skin, "stone"), x + Math.cos(a) * R * 0.98, y + Math.sin(a) * R * 0.98, baseZ + 0.1);
    m.rotation.z = a + Math.PI / 2; g.add(m);
  }
  const cone = new THREE.Mesh(new THREE.ConeGeometry(R, H, 18), mat(p.skin, "slate2"));
  cone.rotation.x = Math.PI / 2; cone.position.set(x, y, baseZ + H / 2);
  cone.castShadow = true; cone.receiveShadow = true; g.add(cone);
  // Shingles flat on the cone, courses overlapping downhill,
  // staggered, width following circumference (Blender law):
  // tile length axis up-slope, thickness on the surface normal,
  // length 1.55x course spacing, slight kick bottom-edge proud.
  const slopeLen = Math.hypot(R, H), rows = 13, tileLen = (slopeLen / rows) * 1.55, KICK = 0.055;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < rows; row++) {
    const t = (row + 0.5) / rows, rr = R * (1 - t), zc = baseZ + t * H;
    const around = Math.max(6, Math.round((2 * Math.PI * Math.max(rr, 0.05)) / 0.21));
    const len = Math.min(tileLen, (slopeLen * (1 - t) + 0.04) * 1.35);
    for (let i = 0; i < around; i++) {
      const a = ((i + (row % 2) * 0.5) / around) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tangent = new THREE.Vector3(-sa, ca, 0);
      const upslope = new THREE.Vector3(-R * ca / slopeLen, -R * sa / slopeLen, H / slopeLen);
      const normal = new THREE.Vector3(H * ca / slopeLen, H * sa / slopeLen, R / slopeLen);
      const width = (2 * Math.PI * Math.max(rr, 0.05)) / around * 0.94;
      const tile = new THREE.Mesh(new THREE.BoxGeometry(width, len, 0.035),
        mat(p.skin, rnd() > 0.5 ? "slate" : "slate2"));
      const basis = new THREE.Matrix4().makeBasis(tangent, upslope, normal);
      tile.quaternion.setFromRotationMatrix(basis);
      tile.rotateX(-KICK);
      const off = 0.035;
      tile.position.set(x + ca * (rr + off * H / slopeLen), y + sa * (rr + off * H / slopeLen), zc + off * R / slopeLen);
      tile.castShadow = true; tile.receiveShadow = true;
      g.add(tile);
    }
  }
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mat(p.skin, "gold"));
  finial.position.set(x, y, baseZ + H + 0.08); g.add(finial);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mat(p.skin, "cyan"));
  orb.position.set(x, y, baseZ + H + 0.24); g.add(orb);
  return g;
}
function tendrilGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8);
  const a = p.rot * Math.PI / 2 - Math.PI / 2; // rot 0 faces +y, 1 +x, 2 -y, 3 -x
  const ca = Math.cos(a), sa = Math.sin(a);
  for (let sIdx = 0; sIdx < 4; sIdx++) {
    const f = sIdx / 3, r = -0.25 + f * 0.75, z = baseZ + 0.62 - f * 0.5;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.13 - f * 0.05, 0.16 - f * 0.05, 0.42, 7), mat(p.skin, "root"));
    seg.rotation.x = Math.PI / 2;
    const holder = new THREE.Group(); holder.add(seg);
    holder.rotation.y = 0; holder.rotation.z = a + Math.PI / 2;
    seg.position.set(0, 0, 0);
    holder.position.set(x + ca * r, y + sa * r, z);
    holder.rotateY(0.85); // lean outward-down
    seg.castShadow = true;
    g.add(holder);
  }
  for (let tIdx = -1; tIdx <= 1; tIdx++) {
    const ta = a + tIdx * 0.3;
    const toe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.42, 6), mat(p.skin, "root"));
    toe.rotation.x = Math.PI / 2;
    const holder = new THREE.Group(); holder.add(toe);
    holder.rotation.z = ta + Math.PI / 2; holder.rotateY(1.25);
    holder.position.set(x + Math.cos(ta) * 0.55, y + Math.sin(ta) * 0.55, baseZ + 0.06);
    g.add(holder);
  }
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), mat(p.skin, "cyan"));
  orb.position.set(x + ca * 0.62, y + sa * 0.62, baseZ + 0.16); g.add(orb);
  return g;
}

/* ── THE CHAMPIONS HALL, composed of build-system snap pieces
   (Nigel, 2026-12-27). One piece library: foundations, walls,
   window walls (see-through glass), door wall, corner posts,
   floors, shingle roofs + triangle pieces, spires, tendrils —
   dark gothic skin, base 90% of its territory, overhanging
   room tiers, level rooms, height reveal while rising. ── */
export function championsHallGroup(cx: number, cy: number, crown: number, level = 4, buildFrac = 1): THREE.Group {
  const skin = "dark-gothic", datumEighths = Math.round(crown * 8);
  const pieces: SnapPiece[] = [];
  let id = -1000;
  const add = (kind: string, gx: number, gy: number, lvl: number, rot = 0, doorOpen = false) =>
    pieces.push({ id: id--, buildingId: null, kind, skin, gx, gy, level: lvl, rot, state: "standing",
      progress: 1, costWood: 0, costStone: 0, fillEighths: 0, datumEighths, footprint: [],
      territories: [], builderId: null, doorOpen });
  // foundation disc: 5 cells across = 88% of territory, scaled to 90%
  for (let gy = -2; gy <= 2; gy++) {
    const half = Math.abs(gy) === 2 ? 1 : 2;
    for (let gx = -half; gx <= half; gx++) add("foundation-square", gx, gy, 0);
  }
  // root tendrils gripping the base rim
  for (const [gx, gy, rot] of [[-2, -1, 3], [2, -1, 1], [-2, 1, 3], [2, 1, 1], [-1, -2, 2], [1, -2, 2], [-1, 2, 0], [1, 2, 0]] as const)
    add("root-tendril", gx, gy, 0, rot);
  const tiers = Math.min(4, 1 + Math.floor(Math.max(1, Math.min(10, level)) / 3));
  const tower = (gx: number, gy: number, topLevel: number) => {
    for (let lvl = 1; lvl <= topLevel; lvl++) {
      add("window", gx, gy, lvl, 2);       // front
      add(lvl % 2 ? "wall" : "window", gx, gy, lvl, 1);       // east
      add("wall", gx, gy, lvl, 0); add("wall", gx, gy, lvl, 3);
      if (lvl % 2 === 1) for (let r = 0; r < 4; r++) add("corner-post", gx, gy, lvl, r);
    }
    add("roof-spire-shingle", gx, gy, topLevel);
  };
  tower(1, 1, 7 + Math.floor(level / 3));   // east, tallest
  tower(-1, 1, 6);                          // west
  tower(0, 1, 6);                           // keep between them
  // ground floor front: real door centre, windows beside
  add("door", 0, -1, 1, 2, true);
  add("window", -1, -1, 1, 2); add("window", 1, -1, 1, 2);
  add("wall", -1, -1, 1, 3); add("wall", 1, -1, 1, 1);
  add("wall", -1, -1, 1, 0); add("wall", 0, -1, 1, 0); add("wall", 1, -1, 1, 0);
  // overhanging room tiers up the front
  for (let t = 0; t < tiers; t++) {
    const lvl = 2 + t;
    for (const gx of [-1, 0, 1]) {
      add("floor", gx, -1, lvl - 1);
      add("window", gx, -1, lvl, 2);
      add("wall", gx, -1, lvl, 0);
    }
    add("wall", -1, -1, lvl, 3); add("wall", 1, -1, lvl, 1);
    add("corner-post", -1, -1, lvl, 2); add("corner-post", 1, -1, lvl, 3);
    if (t === tiers - 1) {
      for (const gx of [-1, 0, 1]) add("roof-shingle", gx, -1, lvl);
      add("roof-triangle-shingle", -1, -1, lvl, 3);
      add("roof-triangle-shingle", 1, -1, lvl, 1);
    }
  }
  // side rooms jutting at odd heights, shingle roofs
  add("window", 2, -1, 3, 2); add("wall", 2, -1, 3, 1); add("wall", 2, -1, 3, 0); add("wall", 2, -1, 3, 3);
  add("roof-shingle", 2, -1, 3);
  add("window", -2, 0, 4, 3); add("wall", -2, 0, 4, 2); add("wall", -2, 0, 4, 0); add("wall", -2, 0, 4, 1);
  add("roof-shingle", -2, 0, 4, 1);
  const maxLevel = Math.max(...pieces.map((p) => p.level));
  const shown = buildFrac >= 1 ? pieces : pieces.filter((p) => p.level <= Math.max(1, maxLevel * buildFrac));
  const g = new THREE.Group();
  let meshes = 0;
  for (const p of shown) {
    const piece = snapPieceGroup(p);
    if (piece) { piece.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; }); g.add(piece); }
  }
  const centre = cellCentre(0, 0);
  const baseDiameter = 5 * CELL_W;
  const scale = (8.05 * 0.90) / baseDiameter; // base = 90% of territory
  g.scale.set(scale, scale, 1);
  g.position.set(cx - centre.x * scale, cy - centre.y * scale, 0);
  const light = new THREE.PointLight(0xffb84d, 55, 20, 1.8);
  light.position.set(cx, cy - 4, hexZ(crown) + 4);
  g.add(light);
  const kinds: Record<string, number> = {};
  for (const p of shown) kinds[p.kind] = (kinds[p.kind] ?? 0) + 1;
  (window as unknown as Record<string, unknown>).__v08ChampionsHall = {
    form: "snap-pieces", pieces: shown.length, meshes, kinds,
    baseDiameter: baseDiameter * scale, territoryWidth: 8.05, ratio: 0.90, sprite: false,
    spires: kinds["roof-spire-shingle"] ?? 0, tendrils: kinds["root-tendril"] ?? 0,
    windows: kinds["window"] ?? 0, doors: kinds["door"] ?? 0, tiers,
  };
  return g;
}

export function snapPieceGroup(p: SnapPiece): THREE.Group | null {
  let piece: THREE.Group | null = null;
  if (p.kind.startsWith("foundation")) piece = foundationGroup(p);
  else if (["wall", "door", "window"].includes(p.kind)) piece = wallGroup(p);
  else if (p.kind === "roof-spire-shingle") piece = spireGroup(p);
  else if (p.kind.startsWith("roof")) piece = roofGroup(p);
  else if (p.kind === "alchemy-shrine") piece = shrineGroup(p);
  else if (p.kind === "root-tendril") piece = tendrilGroup(p);
  else if (p.kind === "floor") {
    const { x, y } = cellCentre(p.gx, p.gy);
    piece = new THREE.Group();
    piece.add(box(CELL_W, CELL_W, 0.14 * U, mat(p.skin, "timber"), x, y,
      hexZ(p.datumEighths / 8) + 0.16 * U + p.level * LEVEL_H));
  } else if (p.kind === "corner-post") {
    const { x, y } = cellCentre(p.gx, p.gy);
    const cx = x + (p.rot === 1 || p.rot === 2 ? CELL_W / 2 : -CELL_W / 2);
    const cy = y + (p.rot === 0 || p.rot === 1 ? CELL_W / 2 : -CELL_W / 2);
    piece = new THREE.Group();
    piece.add(box(0.26 * U, 0.26 * U, LEVEL_H, mat(p.skin, "timber"), cx, cy,
      hexZ(p.datumEighths / 8) + 0.16 * U + (p.level - 1) * LEVEL_H + LEVEL_H / 2));
    piece.add(box(0.4 * U, 0.4 * U, 0.18 * U, mat(p.skin, "stone"), cx, cy,
      hexZ(p.datumEighths / 8) + 0.16 * U + (p.level - 1) * LEVEL_H + 0.09 * U));
  } else if (p.kind === "nest") {
    const { x, y } = cellCentre(p.gx, p.gy);
    piece = new THREE.Group();
    const nest = new THREE.Mesh(new THREE.TorusGeometry(0.42 * U, 0.16 * U, 8, 18),
      new THREE.MeshStandardMaterial({ color: "#8a6b42", roughness: 1 }));
    nest.position.set(x, y, hexZ(p.datumEighths / 8) + 0.35 * U + (p.level - 1) * LEVEL_H); nest.castShadow = true;
    piece.add(nest);
  }
  return piece;
}
export function treeGroup(growth: number): THREE.Group {
  const s = 0.18 + 0.5 * growth;
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.14 * s, 1.1 * s, 7),
    new THREE.MeshStandardMaterial({ color: "#5d4230", roughness: 1 }));
  trunk.rotation.x = Math.PI / 2; trunk.position.z = 0.55 * s; trunk.castShadow = true;
  tree.add(trunk);
  const greens = ["#2e6b34", "#3a7d3e", "#275c2e"];
  for (let k = 0; k < 3; k++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry((0.85 - k * 0.2) * s, 1.15 * s, 9),
      new THREE.MeshStandardMaterial({ color: greens[k], roughness: 0.95 }));
    cone.rotation.x = Math.PI / 2;
    cone.position.z = (1.15 + k * 0.62) * s; cone.castShadow = true;
    tree.add(cone);
  }
  return tree;
}
export const STABILITY_HEX: Record<string, string> = { green: "#37d67a", yellow: "#f2c531", red: "#e5484d", blocked: "#9aa0a6" };
/** Tint a piece group to a stability colour: translucent colour
 *  wash over the skin, so the ghost reads green/yellow/red at a
 *  glance and blocked reads grey with a red edge ring. */
export function tintGroup(group: THREE.Group, colour: string, opacity = 0.55) {
  const hex = STABILITY_HEX[colour] ?? colour;
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const m = (o.material as THREE.MeshStandardMaterial).clone();
      if ("color" in m) m.color = new THREE.Color(hex);
      if ("emissive" in m) { m.emissive = new THREE.Color(hex); m.emissiveIntensity = 0.55; }
      m.transparent = true; m.opacity = opacity; m.depthWrite = false;
      o.material = m; o.castShadow = false; o.receiveShadow = false;
      o.renderOrder = 9;
    }
    if (o instanceof THREE.PointLight) o.intensity = 0;
  });
  return group;
}
function fakePiece(kind: string, skin: string, gx = 0, gy = 0, level = 1, rot = 0, datumEighths = 8): SnapPiece {
  return { id: -1, buildingId: null, kind, skin, gx, gy, level, rot, state: "standing", progress: 1,
    costWood: 0, costStone: 0, fillEighths: 0, datumEighths, footprint: [], territories: [],
    builderId: null, doorOpen: false };
}
/** The ghost that becomes the cursor: the real piece geometry,
 *  tinted by its stability colour (or grey when unplaceable). */
export function ghostGroup(kind: string, skin: string, gx: number, gy: number, level: number, rot: number,
  datumEighths: number, colour: string,
  brush?: { gx0: number; gy0: number; gx1: number; gy1: number } | null): THREE.Group {
  const g = new THREE.Group();
  if (kind.startsWith("flatten-")) {
    const x0 = Math.min(brush?.gx0 ?? gx, brush?.gx1 ?? gx), x1 = Math.max(brush?.gx0 ?? gx, brush?.gx1 ?? gx);
    const y0 = Math.min(brush?.gy0 ?? gy, brush?.gy1 ?? gy), y1 = Math.max(brush?.gy0 ?? gy, brush?.gy1 ?? gy);
    const c0 = cellCentre(x0, y0), c1 = cellCentre(x1, y1);
    const hex = STABILITY_HEX[colour] ?? STABILITY_HEX.green;
    const plane = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(c1.x - c0.x) + CELL * LATTICE_S, Math.abs(c1.y - c0.y) + CELL * LATTICE_S, 0.12),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.35, depthWrite: false }));
    plane.position.set((c0.x + c1.x) / 2, (c0.y + c1.y) / 2, hexZ(datumEighths / 8) + 0.1);
    g.add(plane);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 6),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.85 }));
    arrow.rotation.x = kind === "flatten-lowest" ? Math.PI / 2 : -Math.PI / 2;
    arrow.position.set(plane.position.x, plane.position.y, hexZ(datumEighths / 8) + 1.2);
    g.add(arrow);
    return g;
  }
  let piece: THREE.Group | null = null;
  if (kind === "plant-tree" || kind === "cut-tree") {
    piece = treeGroup(kind === "plant-tree" ? 0.55 : 1);
    const { x, y } = cellCentre(gx, gy);
    piece.position.set(x, y, hexZ(datumEighths / 8));
    piece.scale.setScalar(2.2);
  } else if (kind === "quarry-stone") {
    piece = new THREE.Group();
    const { x, y } = cellCentre(gx, gy);
    for (let k = 0; k < 5; k++) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42 - k * 0.05),
        new THREE.MeshStandardMaterial({ color: "#8d929e", roughness: 1 }));
      rock.position.set(x + Math.cos(k * 2.4) * 0.55, y + Math.sin(k * 2.4) * 0.55, hexZ(datumEighths / 8) + 0.3);
      piece.add(rock);
    }
  } else {
    piece = snapPieceGroup(fakePiece(kind, skin, gx, gy, level, rot, datumEighths));
  }
  if (piece) { tintGroup(piece, colour); g.add(piece); }
  // Edge ring on the cell: the verdict at ground level too.
  const { x, y } = cellCentre(gx, gy);
  // Colour-blind backup: the verdict ring carries shape too —
  // green solid, yellow broken arcs, red ring + cross, blocked
  // thin grey ring + slash. Brightness steps down with stability.
  const ringMat = new THREE.MeshBasicMaterial({ color: STABILITY_HEX[colour] ?? colour, transparent: true,
    opacity: colour === "green" ? 0.95 : colour === "yellow" ? 0.85 : colour === "red" ? 0.75 : 0.6,
    side: THREE.DoubleSide, depthWrite: false });
  const ringZ = hexZ(datumEighths / 8) + 0.22 * U + Math.max(0, level - 1) * LEVEL_H;
  const mkRing = (inner: number, outer: number, thetaStart = 0, thetaLength = Math.PI * 2) => {
    const r = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 4, 1, thetaStart, thetaLength), ringMat);
    r.rotation.z = Math.PI / 4;
    r.position.set(x, y, ringZ);
    r.renderOrder = 10;
    g.add(r);
  };
  if (colour === "yellow") {
    for (let k = 0; k < 4; k++) mkRing(CELL_W * 0.52, CELL_W * 0.58, k * Math.PI / 2 + 0.18, Math.PI / 2 - 0.36);
  } else if (colour === "blocked") {
    mkRing(CELL_W * 0.54, CELL_W * 0.57);
    const slash = new THREE.Mesh(new THREE.BoxGeometry(CELL_W * 1.05, 0.05 * U, 0.02), ringMat);
    slash.rotation.z = Math.PI / 4; slash.position.set(x, y, ringZ); slash.renderOrder = 10; g.add(slash);
  } else {
    mkRing(CELL_W * 0.52, CELL_W * 0.58);
    if (colour === "red") for (const a of [Math.PI / 4, -Math.PI / 4]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(CELL_W * 0.95, 0.06 * U, 0.02), ringMat);
      bar.rotation.z = a; bar.position.set(x, y, ringZ); bar.renderOrder = 10; g.add(bar);
    }
  }
  return g;
}
/* Model thumbnails for the build menu: the actual piece geometry
   rendered once per kind+skin on a small offscreen renderer. */
const thumbCache = new Map<string, string>();
let thumbRenderer: THREE.WebGLRenderer | null = null;
export function pieceThumbnail(kind: string, skin: string): string {
  const key = `${kind}:${skin}`;
  const hit = thumbCache.get(key); if (hit) return hit;
  try {
    if (!thumbRenderer) {
      thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      thumbRenderer.setSize(180, 140);
    }
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x2a2118, 1.5));
    const sun = new THREE.DirectionalLight(0xfff2d8, 2.2); sun.position.set(4, -3, 7); scene.add(sun);
    let obj: THREE.Group | null = null;
    if (kind === "plant-tree") { obj = treeGroup(0.7); obj.scale.setScalar(2.6); }
    else if (kind === "cut-tree") { obj = treeGroup(1); obj.scale.setScalar(2.2); }
    else if (kind === "quarry-stone" || kind.startsWith("flatten-")) obj = ghostGroup(kind, skin, 0, 0, 0, 0, 0, "green");
    else if (kind === "mail-resources") {
      obj = new THREE.Group();
      const env = box(2.6, 0.18, 1.7, new THREE.MeshStandardMaterial({ color: "#e8dcc4", roughness: 0.9 }), 0, 0, 0.9);
      const flap = box(2.6, 0.1, 0.9, new THREE.MeshStandardMaterial({ color: "#c9a227", roughness: 0.8 }), 0, 0.12, 1.45);
      flap.rotation.x = 0.5; obj.add(env, flap);
    } else {
      const lvl = kind.startsWith("foundation") || kind === "alchemy-shrine" ? 0 : 1;
      obj = snapPieceGroup(fakePiece(kind, skin, 0, 0, lvl, kind === "wall" || kind === "door" || kind === "window" ? 2 : 0, 8));
      if (kind.startsWith("foundation")) {
        // a scrap of ground under the slab so the model reads
        obj?.add(box(CELL_W * 1.15, CELL_W * 1.15, 0.3,
          new THREE.MeshStandardMaterial({ color: "#3d5a34", roughness: 1 }), CELL_W / 2, CELL_W / 2, hexZ(1) - 0.2));
      }
    }
    if (!obj) return "";
    // centre the model on the origin for the camera
    const bb = new THREE.Box3().setFromObject(obj);
    const c = bb.getCenter(new THREE.Vector3());
    obj.position.sub(c); obj.position.z -= bb.min.z - c.z - (bb.max.z - bb.min.z) / 2;
    const wrap = new THREE.Group(); wrap.add(obj); scene.add(wrap);
    const size = bb.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.y, size.z * 1.4, 1);
    const camera = new THREE.PerspectiveCamera(38, 180 / 140, 0.1, 100);
    camera.up.set(0, 0, 1);
    camera.position.set(span * 1.15, -span * 1.35, span * 1.05);
    camera.lookAt(0, 0, size.z * 0.18);
    thumbRenderer.render(scene, camera);
    const url = thumbRenderer.domElement.toDataURL("image/png");
    thumbCache.set(key, url);
    return url;
  } catch { return ""; }
}
export function buildSnapGroup(state: SnapBuildState | undefined, showStability = false): THREE.Group {
  const g = new THREE.Group();
  if (!state) return g;
  const pieces = [...state.buildings.flatMap((b) => b.pieces), ...state.loosePieces];
  for (const p of pieces) {
    const piece = snapPieceGroup(p);
    if (!piece) continue;
    if (p.kind === "foundation-square") {
      // Emitted-geometry census: measure the standing slab.
      piece.traverse((o) => {
        const m = o as THREE.Mesh;
        const w = (m.geometry as THREE.BoxGeometry)?.parameters?.width;
        if (m.isMesh && w) (window as unknown as Record<string, unknown>).__awokinFoundationEdge = w;
      });
    }
    if (p.state !== "standing") {
      // Ghost order: translucent, rising by carried-in progress.
      piece.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.material = (o.material as THREE.Material).clone();
          (o.material as THREE.MeshStandardMaterial).transparent = true;
          (o.material as THREE.MeshStandardMaterial).opacity = 0.35 + 0.4 * p.progress;
        }
      });
      piece.scale.z = Math.max(0.15, p.progress);
    } else if (showStability && p.stabilityColour) {
      // In build mode the standing structure reads its colours:
      // emissive wash, skin kept — colour is the verdict.
      const hex = STABILITY_HEX[p.stabilityColour] ?? STABILITY_HEX.green;
      piece.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const m = (mesh.material as THREE.MeshStandardMaterial).clone();
        if ("emissive" in m) { m.emissive = new THREE.Color(hex); m.emissiveIntensity = 0.18; }
        mesh.material = m;
      });
    }
    g.add(piece);
  }
  for (const t of state.trees) {
    const x = (t.i + t.j / 2) * LATTICE_S, y = (Math.sqrt(3) / 2) * t.j * LATTICE_S;
    const tree = treeGroup(t.growth);
    tree.position.set(x, y, 0.55);
    g.add(tree);
  }
  return g;
}
export function snapSignature(state: SnapBuildState | undefined): string {
  if (!state) return "";
  const pieces = [...state.buildings.flatMap((b) => b.pieces), ...state.loosePieces];
  return pieces.map((p) => `${p.id}:${p.state}:${p.doorOpen ? 1 : 0}:${p.progress.toFixed(2)}:${p.stabilityColour ?? ""}`).join(",")
    + "|" + state.trees.map((t) => `${t.id}:${t.growth.toFixed(2)}:${t.state}`).join(",");
}
