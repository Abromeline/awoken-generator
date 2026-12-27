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

export const CELL = 6; // column units, mirrors server CELL_COLUMNS
const CELL_W = CELL * LATTICE_S;
const LEVEL_H = 1.5;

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
    const bh = 21, bw = 52;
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
    const ch = 30, tw = 42;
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
function mat(skin: string, kind: "brick" | "shingle" | "flag" | "timber" | "glow" | "door" | "stone"): THREE.Material {
  const key = `${skin}:${kind}`;
  const hit = matCache.get(key); if (hit) return hit;
  const pal = SKIN_PALETTES[skin] ?? SKIN_PALETTES["dark-gothic"];
  let m: THREE.Material;
  if (kind === "brick" || kind === "shingle" || kind === "flag")
    m = new THREE.MeshStandardMaterial({ map: patternTexture(skin, kind), roughness: 0.92 });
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
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false });
    const m = new THREE.Mesh(geo, mat(p.skin, "flag"));
    m.position.set(x, y, datumZ); m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  } else {
    g.add(box(CELL_W, CELL_W, 0.16, mat(p.skin, "flag"), x, y, datumZ + 0.08));
  }
  return g;
}

function wallGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8) + 0.16 + (p.level - 1) * LEVEL_H;
  const horiz = p.rot === 0 || p.rot === 2;
  const ex = x + (p.rot === 1 ? CELL_W / 2 : p.rot === 3 ? -CELL_W / 2 : 0);
  const ey = y + (p.rot === 0 ? CELL_W / 2 : p.rot === 2 ? -CELL_W / 2 : 0);
  const t = 0.18;
  const wallMat = mat(p.skin, "brick");
  if (p.kind === "wall") {
    g.add(box(horiz ? CELL_W : t, horiz ? t : CELL_W, LEVEL_H, wallMat, ex, ey, baseZ + LEVEL_H / 2));
  } else if (p.kind === "window") {
    // Sill, lintel and side cheeks around a glowing arch window.
    const seg = (w: number, d: number, h: number, ox: number, oy: number, oz: number, material = wallMat) =>
      g.add(box(w, d, h, material, ex + ox, ey + oy, baseZ + oz));
    if (horiz) {
      seg(CELL_W, t, 0.45, 0, 0, 0.225); seg(CELL_W, t, 0.35, 0, 0, LEVEL_H - 0.175);
      seg(0.8, t, LEVEL_H - 0.8, -CELL_W / 2 + 0.4, 0, LEVEL_H / 2); seg(0.8, t, LEVEL_H - 0.8, CELL_W / 2 - 0.4, 0, LEVEL_H / 2);
      seg(CELL_W - 1.6, 0.06, LEVEL_H - 0.8, 0, 0, LEVEL_H / 2, mat(p.skin, "glow"));
      seg(0.07, 0.09, LEVEL_H - 0.8, 0, 0, LEVEL_H / 2, mat(p.skin, "timber"));
    } else {
      seg(t, CELL_W, 0.45, 0, 0, 0.225); seg(t, CELL_W, 0.35, 0, 0, LEVEL_H - 0.175);
      seg(t, 0.8, LEVEL_H - 0.8, 0, -CELL_W / 2 + 0.4, LEVEL_H / 2); seg(t, 0.8, LEVEL_H - 0.8, 0, CELL_W / 2 - 0.4, LEVEL_H / 2);
      seg(0.06, CELL_W - 1.6, LEVEL_H - 0.8, 0, 0, LEVEL_H / 2, mat(p.skin, "glow"));
      seg(0.09, 0.07, LEVEL_H - 0.8, 0, 0, LEVEL_H / 2, mat(p.skin, "timber"));
    }
  } else if (p.kind === "door") {
    const seg = (w: number, d: number, h: number, ox: number, oy: number, oz: number, material = wallMat) =>
      g.add(box(w, d, h, material, ex + ox, ey + oy, baseZ + oz));
    if (horiz) {
      seg(CELL_W, t, 0.3, 0, 0, LEVEL_H - 0.15);
      seg(0.85, t, LEVEL_H, -CELL_W / 2 + 0.425, 0, LEVEL_H / 2); seg(0.85, t, LEVEL_H, CELL_W / 2 - 0.425, 0, LEVEL_H / 2);
    } else {
      seg(t, CELL_W, 0.3, 0, 0, LEVEL_H - 0.15);
      seg(t, 0.85, LEVEL_H, 0, -CELL_W / 2 + 0.425, LEVEL_H / 2); seg(t, 0.85, LEVEL_H, 0, CELL_W / 2 - 0.425, LEVEL_H / 2);
    }
    // The door leaf itself, hinged: shut in its frame, open swung in.
    const leafW = CELL_W - 1.7;
    const hinge = new THREE.Group();
    const leaf = box(horiz ? leafW : 0.09, horiz ? 0.09 : leafW, LEVEL_H - 0.3, mat(p.skin, "door"),
      horiz ? leafW / 2 : 0, horiz ? 0 : leafW / 2, (LEVEL_H - 0.3) / 2);
    hinge.add(leaf);
    hinge.position.set(horiz ? ex - leafW / 2 : ex, horiz ? ey : ey - leafW / 2, baseZ);
    if (p.doorOpen) hinge.rotation.z = horiz ? -1.9 : 1.9;
    g.add(hinge);
  }
  // Timber band along the top of every wall piece.
  g.add(box(horiz ? CELL_W : 0.24, horiz ? 0.24 : CELL_W, 0.14, mat(p.skin, "timber"), ex, ey, baseZ + LEVEL_H - 0.02));
  return g;
}

function roofGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8) + 0.16 + p.level * LEVEL_H;
  const material = mat(p.skin, p.kind.includes("stone") ? "flag" : "shingle");
  const rise = 1.1, over = 0.25;
  if (p.kind.includes("triangle")) {
    // Triangle roof piece: a sloped triangular panel whose outer
    // edge follows the hip/wall line it meets exactly.
    const hw = CELL_W / 2 + over;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hw); shape.lineTo(hw, -hw); shape.lineTo(0, hw); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, baseZ); m.rotation.z = p.rot * Math.PI / 2;
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    return g;
  }
  const slopeLen = Math.hypot(CELL_W / 2 + over, rise);
  const angle = Math.atan2(rise, CELL_W / 2 + over);
  for (const side of [-1, 1]) {
    const panel = box(CELL_W + over * 2, slopeLen, 0.09, material, 0, 0, 0);
    const holder = new THREE.Group();
    panel.position.set(0, side * (CELL_W / 4 + over / 2), rise / 2);
    panel.rotation.x = -side * angle;
    holder.add(panel);
    holder.position.set(x, y, baseZ);
    holder.rotation.z = p.rot * Math.PI / 2;
    g.add(holder);
  }
  const ridge = box(CELL_W + over * 2, 0.22, 0.16, mat(p.skin, "timber"), x, y, baseZ + rise + 0.04);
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
    const h = 1.5 + (k % 3) * 0.35;
    const m = box(0.34, 0.26, h, stone, x + Math.cos(a) * 1.15, y + Math.sin(a) * 1.15, baseZ + h / 2);
    m.rotation.z = a; m.rotation.y = (k % 2 ? 1 : -1) * 0.06;
    g.add(m);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.05, 8, 40), mat(p.skin, "glow"));
  ring.position.set(x, y, baseZ + 0.12); g.add(ring);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.4, 0.5, 6), stone);
  basin.rotation.x = Math.PI / 2; basin.position.set(x, y, baseZ + 0.25); basin.castShadow = true;
  g.add(basin);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 14), mat(p.skin, "glow"));
  orb.position.set(x, y, baseZ + 1.25); g.add(orb);
  const light = new THREE.PointLight(0xffc37a, 14, 7, 1.9);
  light.position.set(x, y, baseZ + 1.4); g.add(light);
  return g;
}

export function buildSnapGroup(state: SnapBuildState | undefined): THREE.Group {
  const g = new THREE.Group();
  if (!state) return g;
  const pieces = [...state.buildings.flatMap((b) => b.pieces), ...state.loosePieces];
  for (const p of pieces) {
    let piece: THREE.Group | null = null;
    if (p.kind.startsWith("foundation")) piece = foundationGroup(p);
    else if (["wall", "door", "window"].includes(p.kind)) piece = wallGroup(p);
    else if (p.kind.startsWith("roof")) piece = roofGroup(p);
    else if (p.kind === "alchemy-shrine") piece = shrineGroup(p);
    else if (p.kind === "floor") {
      const { x, y } = cellCentre(p.gx, p.gy);
      piece = new THREE.Group();
      piece.add(box(CELL_W, CELL_W, 0.14, mat(p.skin, "timber"), x, y,
        hexZ(p.datumEighths / 8) + 0.16 + p.level * LEVEL_H));
    } else if (p.kind === "corner-post") {
      const { x, y } = cellCentre(p.gx, p.gy);
      const cx = x + (p.rot === 1 || p.rot === 2 ? CELL_W / 2 : -CELL_W / 2);
      const cy = y + (p.rot === 0 || p.rot === 1 ? CELL_W / 2 : -CELL_W / 2);
      piece = new THREE.Group();
      piece.add(box(0.26, 0.26, LEVEL_H, mat(p.skin, "timber"), cx, cy,
        hexZ(p.datumEighths / 8) + 0.16 + (p.level - 1) * LEVEL_H + LEVEL_H / 2));
    } else if (p.kind === "nest") {
      const { x, y } = cellCentre(p.gx, p.gy);
      piece = new THREE.Group();
      const nest = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.16, 8, 18),
        new THREE.MeshStandardMaterial({ color: "#8a6b42", roughness: 1 }));
      nest.position.set(x, y, hexZ(p.datumEighths / 8) + 0.35); nest.castShadow = true;
      piece.add(nest);
    }
    if (!piece) continue;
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
    }
    g.add(piece);
  }
  for (const t of state.trees) {
    const x = (t.i + t.j / 2) * LATTICE_S, y = (Math.sqrt(3) / 2) * t.j * LATTICE_S;
    const s = 0.18 + 0.5 * t.growth;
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
    tree.position.set(x, y, 0.55);
    g.add(tree);
  }
  return g;
}
export function snapSignature(state: SnapBuildState | undefined): string {
  if (!state) return "";
  const pieces = [...state.buildings.flatMap((b) => b.pieces), ...state.loosePieces];
  return pieces.map((p) => `${p.id}:${p.state}:${p.doorOpen ? 1 : 0}:${p.progress.toFixed(2)}`).join(",")
    + "|" + state.trees.map((t) => `${t.id}:${t.growth.toFixed(2)}:${t.state}`).join(",");
}
