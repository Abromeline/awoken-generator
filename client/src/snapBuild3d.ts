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
// SCALE B (Nigel pick, 2026-12-27): figures 1/3, houses grow
// by cells/rooms/detail — never bigger bricks. Wall level
// 1.95 (more courses), door leaf 1.56, brick grain finer x1.5.
export const LEVEL_H = 1.95;
export const DOOR_H = 1.56;
export const SCALE_B = { awokinH: 1.4, tenderH: 3.8 / 3, wallH: LEVEL_H, doorH: DOOR_H, grain: 1.5, cellW: CELL_W };
// Foundations are THICK slabs (Nigel, 2026-12-28: "Foundations
// should be thick and make of stone or brick. Or planks") —
// 0.34 world units of stone/brick/plank standing proud of the
// datum, walls and furniture standing on its top face. The old
// 0.08 plane read as a sheet laid on the ground.
export const FOUND_H = 0.34;

export const SKIN_PALETTES: Record<string, { wall: string; mortar: string; timber: string; roof: string; stone: string; glow: string; door: string }> = {
  "dark-gothic": { wall: "#3f3b4e", mortar: "#1f1c2a", timber: "#33261c", roof: "#33415e", stone: "#555262", glow: "#ffd98a", door: "#4c3524" },
  "mossy-rootbound": { wall: "#5c6650", mortar: "#33402e", timber: "#4a3826", roof: "#5d4a33", stone: "#6b7560", glow: "#b6ff9e", door: "#543d28" },
  "sunbaked-terracotta": { wall: "#c08a5e", mortar: "#8a5f3d", timber: "#7a5230", roof: "#b45f3c", stone: "#cbb59a", glow: "#ffe6b0", door: "#6e4526" },
  "pagoda-lacquer": { wall: "#e8dcc4", mortar: "#b8a888", timber: "#9e2b25", roof: "#1f6f6b", stone: "#a89a80", glow: "#ffd98a", door: "#7e1f1a" },
  "frost-pale": { wall: "#b9c6d4", mortar: "#7e93a8", timber: "#5d6b7a", roof: "#8fb6cc", stone: "#cdd9e4", glow: "#cfeeff", door: "#4d5d6e" },
  "ember-obsidian": { wall: "#1d1a22", mortar: "#ff6a2a", timber: "#2b2126", roof: "#5c1f24", stone: "#332e3a", glow: "#ffb37a", door: "#241a20" },
};

/* ── BUILDING-PIECE TEXTURES (Nigel, 2026-12-28: "these brick
   textures are pretty low quality and i know more are available
   ... textures for planks, pillars, floors window sills, all of
   the building pieces lowest triangle count possible with
   highest texture detail"). Poly Haven CC0 full map sets —
   diffuse + OpenGL normal + ARM packed (R=AO, G=roughness,
   B=metalness, one texture serving ao/roughness/metalness) —
   served from /build-tex and loaded LAZILY: a set is fetched
   only when a placed piece first asks for its material, so a
   single-skin house pulls ~4-6 sets (~3-5 MB), never all 19.
   Repeat is set from each texture's published real-world width
   (1 world unit = 1 m, the scale Nigel approved in the nine
   examples) — brick and shingle grain size stays locked as
   live; quality rises, grain never grows. Skin palettes ride
   as tints multiplied over the diffuse. Glass/glow/cyan/gold/
   flame stay material-only: they are light and glass, not
   surfaces. Credits: ~/workspace/artist-credits/CREDITS.md. */
const TEX_SETS: Record<string, { res: string; realW: number }> = {
  medieval_red_brick: { res: "2k", realW: 2.0 }, brick_wall_07: { res: "2k", realW: 1.7 },
  mixed_brick_wall: { res: "2k", realW: 1.7 }, brown_planks_03: { res: "2k", realW: 1.0 },
  weathered_plank_siding: { res: "2k", realW: 1.6 }, raw_plank_wall: { res: "2k", realW: 1.9 },
  stone_brick_wall_001: { res: "2k", realW: 2.5 }, rock_wall_08: { res: "2k", realW: 1.8 },
  castle_wall_slates: { res: "2k", realW: 2.5 }, roof_slates_03: { res: "2k", realW: 2.0 },
  clay_roof_tiles: { res: "2k", realW: 2.0 }, plank_flooring: { res: "2k", realW: 2.0 },
  slate_floor: { res: "2k", realW: 2.0 }, medieval_wood: { res: "1k", realW: 1.0 },
  bark_brown_01: { res: "1k", realW: 1.0 }, rough_pine_door: { res: "1k", realW: 1.0 },
  metal_plate: { res: "1k", realW: 1.0 }, cobblestone_floor_01: { res: "1k", realW: 2.0 },
  beam_wall_01: { res: "1k", realW: 2.0 },
};
// Which set each skin wears on its walls — the nine examples
// Nigel called good, spread across skins and foundation kinds
// so every set is reachable and none loads unplaced.
const SKIN_WALL_SET: Record<string, string> = {
  "dark-gothic": "castle_wall_slates", "mossy-rootbound": "rock_wall_08",
  "sunbaked-terracotta": "medieval_red_brick", "pagoda-lacquer": "weathered_plank_siding",
  "frost-pale": "stone_brick_wall_001", "ember-obsidian": "brick_wall_07",
};
export type MatKind = "brick" | "foundBrick" | "shingle" | "flag" | "plank" | "timber" | "beam" | "floor" |
  "glow" | "door" | "stone" | "glass" | "slate" | "slate2" | "roofStone" | "root" | "root2" |
  "iron" | "cyan" | "gold";
function setFor(skin: string, kind: MatKind): string {
  switch (kind) {
    case "brick": return SKIN_WALL_SET[skin] ?? "castle_wall_slates";
    case "foundBrick": return skin === "sunbaked-terracotta" ? "medieval_red_brick" : "mixed_brick_wall";
    case "plank": return skin === "pagoda-lacquer" || skin === "mossy-rootbound" ? "raw_plank_wall" : "brown_planks_03";
    case "flag": return "cobblestone_floor_01";
    case "stone": return "stone_brick_wall_001";
    case "shingle": case "slate": case "slate2":
      return skin === "sunbaked-terracotta" ? "clay_roof_tiles" : "roof_slates_03";
    case "roofStone": return "slate_floor";
    case "timber": return "medieval_wood";
    case "beam": return "beam_wall_01";
    case "floor": return "plank_flooring";
    case "door": return "rough_pine_door";
    case "root": case "root2": return "bark_brown_01";
    case "iron": return "metal_plate";
    default: return "castle_wall_slates";
  }
}
function tintFor(skin: string, kind: MatKind): THREE.Color {
  const pal = SKIN_PALETTES[skin] ?? SKIN_PALETTES["dark-gothic"];
  const lift = (hex: string, f: number) => new THREE.Color(hex).lerp(new THREE.Color("#ffffff"), f);
  switch (kind) {
    case "brick": case "foundBrick": return lift(pal.wall,
      skin === "dark-gothic" ? 0.22 : skin === "ember-obsidian" ? 0.3 : skin === "mossy-rootbound" ? 0.35 : 0.62);
    case "stone": case "flag": case "roofStone": return lift(pal.stone, 0.55);
    case "shingle": return lift(pal.roof, 0.5);
    case "slate": return lift(pal.roof, 0.62);
    case "slate2": return lift(pal.roof, 0.38);
    case "plank": return lift(pal.door, 0.45);
    case "timber": case "beam": case "floor": return lift(pal.timber, 0.42);
    case "door": return lift(pal.door, 0.35);
    case "root": return new THREE.Color("#d8c4ac");
    case "root2": return new THREE.Color("#a98a6c");
    case "iron": return new THREE.Color("#c8ccd4");
    default: return new THREE.Color("#ffffff");
  }
}
// Lazy texture registry: one fetch per file, clones share the
// image source; clones made before load are woken on arrival.
const texLoader = new THREE.TextureLoader();
const texRegistry = new Map<string, { base: THREE.Texture; clones: THREE.Texture[]; loaded: boolean }>();
export const requestedTexSets = new Set<string>();
let texPending = 0;
const texLoadListeners = new Set<() => void>();
/** Menu thumbnails re-render once lazy texture sets land, so
 *  the selection menu wears the same maps as placed pieces
 *  (Nigel, 2026-12-28) instead of flat tint. */
export function onTexLoad(cb: () => void): () => void {
  texLoadListeners.add(cb);
  return () => texLoadListeners.delete(cb);
}
function loadTex(file: string, srgb: boolean, rx: number, ry: number): THREE.Texture {
  let entry = texRegistry.get(file);
  if (!entry) {
    texPending++;
    const base = texLoader.load(`/build-tex/${file}`, () => {
      texPending--;
      entry!.loaded = true;
      for (const c of entry!.clones) c.needsUpdate = true;
      if (texPending === 0) for (const cb of texLoadListeners) cb();
    }, undefined, () => { texPending--; });
    entry = { base, clones: [], loaded: false };
    texRegistry.set(file, entry);
  }
  const t = entry.base.clone();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  entry.clones.push(t);
  return t;
}
function shade(hex: string, v: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * v), g = Math.min(255, ((n >> 8) & 255) * v), b = Math.min(255, (n & 255) * v);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
const matCache = new Map<string, THREE.Material>();
/** Material for a snap piece kind. w/h are the world size of
 *  the face the texture dresses, so repeat lands at true grain
 *  on every piece — wall, sill, pillar, floor alike. Extruded
 *  pieces carry world-coordinate UVs, so they pass w=h=1. */
function mat(skin: string, kind: MatKind, w = CELL_W, h = LEVEL_H): THREE.Material {
  const pal = SKIN_PALETTES[skin] ?? SKIN_PALETTES["dark-gothic"];
  if (kind === "glass" || kind === "glow" || kind === "cyan" || kind === "gold") {
    const key = `${skin}:${kind}`;
    const hit = matCache.get(key); if (hit) return hit;
    let m: THREE.Material;
    if (kind === "glass")
      // Truly transparent pane (Nigel, 2026-12-28): a single plane
      // at low opacity, skin glow only as a faint warm tint — the
      // land, sky and figures outside read through it both ways.
      // depthWrite off so sorting never hides what stands behind.
      m = new THREE.MeshStandardMaterial({ color: new THREE.Color(pal.glow).lerp(new THREE.Color("#bfe3f2"), 0.72),
        emissive: pal.glow, emissiveIntensity: 0.03, roughness: 0.06, metalness: 0,
        transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide });
    else if (kind === "cyan")
      m = new THREE.MeshStandardMaterial({ color: "#19e6f2", emissive: "#19e6f2", emissiveIntensity: 1.8, roughness: 0.4 });
    else if (kind === "gold")
      m = new THREE.MeshStandardMaterial({ color: "#a87c2a", roughness: 0.45, metalness: 0.6 });
    else
      m = new THREE.MeshStandardMaterial({ color: pal.glow, emissive: pal.glow, emissiveIntensity: 0.55, roughness: 0.15, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
    matCache.set(key, m);
    return m;
  }
  const set = setFor(skin, kind);
  const info = TEX_SETS[set];
  const rx = Math.max(0.02, Math.round((w / info.realW) * 20) / 20);
  const ry = Math.max(0.02, Math.round((h / info.realW) * 20) / 20);
  const key = `${skin}:${kind}:${rx}:${ry}`;
  const hit = matCache.get(key); if (hit) return hit;
  requestedTexSets.add(set);
  const arm = loadTex(`${set}_arm_${info.res}.webp`, false, rx, ry);
  const m = new THREE.MeshStandardMaterial({
    color: tintFor(skin, kind),
    map: loadTex(`${set}_diff_${info.res}.webp`, true, rx, ry),
    normalMap: loadTex(`${set}_nor_gl_${info.res}.webp`, false, rx, ry),
    aoMap: arm, roughnessMap: arm, metalnessMap: arm,
    roughness: 1, metalness: 1,
  });
  m.userData.texSet = set;
  matCache.set(key, m);
  return m;
}
const boxGeoCache = new Map<string, THREE.BoxGeometry>();
function box(w: number, d: number, h: number, material: THREE.Material | THREE.Material[], x: number, y: number, z: number): THREE.Mesh {
  const gk = `${w.toFixed(3)}:${d.toFixed(3)}:${h.toFixed(3)}`;
  let geo = boxGeoCache.get(gk);
  if (!geo) { geo = new THREE.BoxGeometry(w, d, h); boxGeoCache.set(gk, geo); }
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
const cellCentre = (gx: number, gy: number) => ({ x: (gx * CELL + CELL / 2) * LATTICE_S, y: (gy * CELL + CELL / 2) * LATTICE_S });

/* ── ROUND ROOMS FROM 6 TRIANGLES (Nigel, 2026-12-27: "we can
   make 'round' rooms with 6 triangles"). Six equilateral
   triangle cells meet at a centre hub; their outer edges are
   the 6 walls of a hexagonal room. Hub = build-cell centre,
   corners one cell out at 60-degree steps, rot 0..5 names the
   sector / outer edge / corner. One piece library: the Hall's
   towers and a player's round room are the same pieces. ── */
export const DRUM_RADIUS_CELLS = 2.3;
export function rotCountFor(kind: string): number {
  if (kind.endsWith("-eq-triangle") && /^(wall|door|window)-/.test(kind)) return 12; // outer 0..5 + radial 6..11
  if (kind.endsWith("-triangle-round") || kind.includes("-eq-triangle")) return 6;
  if (kind === "root-tendril") return 8;
  return 4;
}
const roundCornerXY = (k: number): [number, number] => {
  const a = (((k % 6) + 6) % 6) * Math.PI / 3;
  return [Math.cos(a) * CELL_W, Math.sin(a) * CELL_W];
};
function sectorShape(rot: number): THREE.Shape {
  const [ax, ay] = roundCornerXY(rot), [bx, by] = roundCornerXY(rot + 1);
  const shape = new THREE.Shape();
  shape.moveTo(0, 0); shape.lineTo(ax, ay); shape.lineTo(bx, by); shape.closePath();
  return shape;
}
/** A tapered limb between two points — root segments, toes,
 *  corbel timbers. Cylinder axis turned onto the point pair, so
 *  segments truly join end to end (the old tendril placed loose
 *  stubs and the roots read messed up). */
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number,
  material: THREE.Material, role = ""): THREE.Mesh {
  const dir = b.clone().sub(a), len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 7, 1, true), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true; m.receiveShadow = true;
  if (role) m.userData.role = role;
  return m;
}
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function drumGroup(p: SnapPiece): THREE.Group {
  // The traction-city drum: dark brick courses, teal-lit lower
  // band, iron rim with cyan rivet orbs, flat flag top the
  // building stands on. Body hangs below the datum plane, top
  // disc at wall-base height, so walls stand on it true.
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const datumZ = hexZ(p.datumEighths / 8);
  const R = DRUM_RADIUS_CELLS * CELL_W, H = 0.78;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R * 1.02, H, 24, 1, true),
    mat(p.skin, "brick", 2 * Math.PI * R, H));
  body.rotation.x = Math.PI / 2; body.position.set(x, y, datumZ - H / 2);
  body.castShadow = true; body.receiveShadow = true; g.add(body);
  const teal = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.005, R * 1.025, H * 0.42, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: "#17454e", emissive: "#0d6e7d", emissiveIntensity: 0.38, roughness: 0.85 }));
  teal.rotation.x = Math.PI / 2; teal.position.set(x, y, datumZ - H + H * 0.21);
  teal.receiveShadow = true; g.add(teal);
  for (const f of [0.42, 0.98]) { // iron course bands
    const band = new THREE.Mesh(new THREE.TorusGeometry(R * (f > 0.5 ? 1.0 : 1.012), 0.035, 5, 32),
      mat(p.skin, "iron", 2 * Math.PI * R, 0.2));
    band.position.set(x, y, datumZ - H + H * f); band.castShadow = true; g.add(band);
  }
  const top = new THREE.Mesh(new THREE.CylinderGeometry(R, R, FOUND_H, 24),
    [mat(p.skin, "brick", 2 * Math.PI * R, FOUND_H), mat(p.skin, "flag", 2 * R, 2 * R), mat(p.skin, "stone", 2 * R, 2 * R)]);
  top.rotation.x = Math.PI / 2; top.position.set(x, y, datumZ + FOUND_H / 2); top.userData.snapPart = "foundation-slab";
  top.castShadow = true; top.receiveShadow = true; g.add(top);
  for (let i = 0; i < 16; i++) { // cyan rivet orbs on the rim
    const a = (i / 16) * Math.PI * 2;
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mat(p.skin, "cyan"));
    orb.position.set(x + Math.cos(a) * R * 1.01, y + Math.sin(a) * R * 1.01, datumZ - 0.07);
    g.add(orb);
  }
  return g;
}

function foundationGroup(p: SnapPiece): THREE.Group {
  if (p.kind === "foundation-drum-round") return drumGroup(p);
  const g = new THREE.Group();
  const datumZ = hexZ(p.datumEighths / 8);
  // Stepped fill: one hex prism per footprint column, from its own
  // top exactly to the datum — no air underneath.
  const foundKind: MatKind = p.kind.endsWith("-brick") ? "foundBrick" : p.kind.endsWith("-plank") ? "plank" : "stone";
  const foundSide = mat(p.skin, foundKind, CELL_W, FOUND_H);
  const foundTop = mat(p.skin, foundKind === "stone" ? "flag" : foundKind, CELL_W, CELL_W);
  const foundExtrude: THREE.Material[] = [mat(p.skin, foundKind === "stone" ? "flag" : foundKind, 1, 1), mat(p.skin, foundKind, 1, 1)];
  const fillMat = mat(p.skin, p.kind.endsWith("-plank") ? "timber" : "stone", 0.55, 0.55);
  const raised = p.kind === "foundation-pillar" || p.kind === "foundation-dock";
  for (const c of raised ? [] : p.footprint) {
    const topZ = hexZ(c.top / 8);
    const h = Math.max(0.02, datumZ - topZ);
    const geo = new THREE.CylinderGeometry(HEX_EDGE, HEX_EDGE, h, 6);
    const m = new THREE.Mesh(geo, fillMat);
    // Corners 30+60k: CylinderGeometry's own vertices already
    // land there once laid flat — an extra rotation.y turned
    // every fill hex 30 degrees off the lattice (Nigel,
    // 2026-12-28: "the hexes of the houses foundation are at
    // the wrong angle"), measured from emitted vertices.
    m.rotation.x = Math.PI / 2;
    m.userData.snapPart = "foundation-fill-hex";
    m.position.set((c.i + c.j / 2) * LATTICE_S, (Math.sqrt(3) / 2) * c.j * LATTICE_S, topZ + h / 2);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
  const { x, y } = cellCentre(p.gx, p.gy);
  if (p.kind === "foundation-triangle-round" || p.kind.startsWith("foundation-eq-triangle")) {
    // One equilateral sixth: hub to two corners, every edge one
    // wall panel long. Round-room sector and standalone
    // equilateral piece are the same form, combinable.
    const geo = new THREE.ExtrudeGeometry(sectorShape(p.rot), { depth: FOUND_H, bevelEnabled: false });
    const m = new THREE.Mesh(geo, foundExtrude); m.userData.snapPart = "foundation-slab";
    m.position.set(x, y, datumZ); m.castShadow = true; m.receiveShadow = true;
    m.userData.role = "round-triangle";
    m.userData.hub = [x, y];
    m.userData.corners = [roundCornerXY(p.rot), roundCornerXY(p.rot + 1)];
    g.add(m);
    // Radial seam stones hub->corner, so the 6 triangles read
    // in plan and the hub junction is visible, not implied.
    for (const k of [p.rot, p.rot + 1]) {
      const [cx2, cy2] = roundCornerXY(k);
      const seam = box(CELL_W, 0.055, 0.035, mat(p.skin, "stone", CELL_W, 0.1),
        x + cx2 / 2, y + cy2 / 2, datumZ + FOUND_H + 0.017);
      seam.rotation.z = Math.atan2(cy2, cx2);
      g.add(seam);
    }
    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.05, 6), mat(p.skin, "stone", 0.55, 0.1));
    hubCap.rotation.x = Math.PI / 2; hubCap.position.set(x, y, datumZ + FOUND_H + 0.025);
    hubCap.castShadow = true; g.add(hubCap);
  } else if (p.kind.startsWith("foundation-triangle")) {
    const shape = new THREE.Shape();
    const hw = CELL_W / 2;
    const corners: [number, number][][] = [
      [[-hw, -hw], [hw, -hw], [-hw, hw]], [[-hw, -hw], [hw, -hw], [hw, hw]],
      [[hw, hw], [-hw, hw], [hw, -hw]], [[hw, hw], [-hw, hw], [-hw, -hw]],
    ];
    const pts = corners[p.rot];
    shape.moveTo(pts[0][0], pts[0][1]); shape.lineTo(pts[1][0], pts[1][1]); shape.lineTo(pts[2][0], pts[2][1]); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: FOUND_H, bevelEnabled: false });
    const m = new THREE.Mesh(geo, foundExtrude);
    m.position.set(x, y, datumZ); m.castShadow = true; m.receiveShadow = true;
    m.userData.snapPart = "foundation-slab";
    g.add(m);
  } else if (raised) {
    // Raised pillar / dock foundation: the same thick slab
    // top at the same plane (walls stand true), carried on
    // pillars or pier posts with air underneath — no stepped
    // fill. Dock wears plank decking and pier rails.
    const dock = p.kind === "foundation-dock";
    const slab = box(CELL_W, CELL_W, FOUND_H,
      [foundSide, foundSide, foundSide, foundSide,
       dock ? mat(p.skin, "floor", CELL_W, CELL_W) : foundTop,
       mat(p.skin, "stone", CELL_W, CELL_W)],
      x, y, datumZ + FOUND_H / 2);
    slab.userData.snapPart = "foundation-slab";
    g.add(slab);
    const legM = dock ? mat(p.skin, "timber", 0.2, 1.4) : mat(p.skin, "stone", 0.3, 1.4);
    for (const [lx, ly] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      const leg = box(dock ? 0.16 : 0.3, dock ? 0.16 : 0.3, 1.5, legM,
        x + lx * (CELL_W / 2 - 0.22), y + ly * (CELL_W / 2 - 0.22), datumZ - 0.72);
      leg.userData.snapPart = dock ? "dock-pier" : "foundation-pillar-leg";
      g.add(leg);
    }
    if (dock) {
      for (const side of [-1]) {
        const rail = box(CELL_W, 0.07, 0.07, mat(p.skin, "beam", CELL_W, 0.1), x, y + side * (CELL_W / 2 - 0.05), datumZ + FOUND_H + 0.72);
        g.add(rail);
        for (const lx of [-1, 1]) g.add(box(0.08, 0.08, 0.75, mat(p.skin, "timber", 0.1, 0.75),
          x + lx * (CELL_W / 2 - 0.08), y + side * (CELL_W / 2 - 0.05), datumZ + FOUND_H + 0.37));
      }
    } else {
      const brace = box(CELL_W - 0.3, 0.12, 0.16, mat(p.skin, "beam", CELL_W, 0.16), x, y, datumZ - 0.28);
      g.add(brace);
    }
  } else {
    const slab = box(CELL_W, CELL_W, FOUND_H,
      [foundSide, foundSide, foundSide, foundSide, foundTop, mat(p.skin, "stone", CELL_W, CELL_W)],
      x, y, datumZ + FOUND_H / 2);
    slab.userData.snapPart = "foundation-slab";
    g.add(slab);
    // Stepped skirt course under the slab edge, same material,
    // so the thickness reads from ground level at play zoom.
    const skirt = box(CELL_W * 1.04, CELL_W * 1.04, FOUND_H * 0.38, fillMat, x, y, datumZ + FOUND_H * 0.19);
    skirt.userData.snapPart = "foundation-skirt";
    g.add(skirt);
  }
  return g;
}

/** One wall panel in local frame: x along the wall, +y outward,
 *  z up from the floor. Square edges and round-triangle outer
 *  edges share this panel — same window, same door, one library.
 *  Windows are pointed-arch, see-through glass with the interior
 *  glow behind it and mullions in front — never a yellow block.
 *  The door is a real arched doorway with a plank leaf. */
function wallPanel(kind: string, skin: string, doorOpen: boolean): THREE.Group {
  const g = new THREE.Group();
  const W = CELL_W, H = LEVEL_H, t = 0.2 * U;
  const wallMat = mat(skin, "brick");
  const archPath = (aw: number, sill: number, spring: number, apex: number, PathClass: typeof THREE.Path) => {
    const path = new PathClass();
    path.moveTo(-aw / 2, sill); path.lineTo(-aw / 2, spring);
    path.quadraticCurveTo(-aw / 2, apex - 0.03, 0, apex);
    path.quadraticCurveTo(aw / 2, apex - 0.03, aw / 2, spring);
    path.lineTo(aw / 2, sill); path.closePath();
    return path;
  };
  if (kind === "wall" || kind === "wall-triangle-round" || kind === "wall-eq-triangle") {
    g.add(box(W, t, H, wallMat, 0, 0, H / 2));
  } else {
    const isDoor = kind.includes("door");
    const aw = isDoor ? 0.85 : 0.72, sill = isDoor ? 0 : 0.65;
    const spring = isDoor ? 1.18 : 1.25, apex = isDoor ? DOOR_H : 1.62;
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, H); shape.lineTo(-W / 2, H); shape.closePath();
    shape.holes.push(archPath(aw, sill, spring, apex, THREE.Path));
    const panel = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 6 }), mat(skin, "brick", 1, 1));
    panel.rotation.x = Math.PI / 2; // shape y -> world z, extrude -> -y
    panel.position.y = t / 2;
    panel.castShadow = true; panel.receiveShadow = true;
    g.add(panel);
    if (!isDoor) {
      // One glass plane, truly transparent (opacity 0.13),
      // never a solid yellow block:
      // land and figures read through it both ways, no glow
      // slab behind it compounding into an opaque block.
      const glassShape = archPath(aw - 0.02, sill + 0.01, spring, apex - 0.015, THREE.Shape) as THREE.Shape;
      const glass = new THREE.Mesh(new THREE.ShapeGeometry(glassShape, 6), mat(skin, "glass"));
      glass.rotation.x = Math.PI / 2; glass.position.y = 0;
      glass.renderOrder = 4; glass.userData.snapPart = "glass";
      g.add(glass);
      g.add(box(0.045, 0.05, apex - sill - 0.04, mat(skin, "timber", 0.1, apex - sill), 0, t / 2 + 0.005, (sill + apex) / 2)); // mullions
      g.add(box(aw - 0.04, 0.05, 0.045, mat(skin, "timber", aw, 0.1), 0, t / 2 + 0.005, sill + (spring - sill) * 0.55));
      g.add(box(aw + 0.18, t + 0.1, 0.07, mat(skin, "stone", aw + 0.18, 0.15), 0, 0.02, sill - 0.035)); // sill ledge
    } else {
      // Plank leaf on its hinge, swung open into the room when
      // the door stands open — a real doorway you can see through.
      const hinge = new THREE.Group();
      hinge.position.set(-aw / 2, 0, 0);
      const leafShape = new THREE.Shape();
      leafShape.moveTo(0, 0); leafShape.lineTo(aw, 0); leafShape.lineTo(aw, spring);
      leafShape.quadraticCurveTo(aw, apex - 0.03, aw / 2, apex);
      leafShape.quadraticCurveTo(0, apex - 0.03, 0, spring); leafShape.closePath();
      const leaf = new THREE.Mesh(new THREE.ExtrudeGeometry(leafShape, { depth: 0.055, bevelEnabled: false, curveSegments: 6 }), mat(skin, "door", 1, 1));
      leaf.rotation.x = Math.PI / 2; leaf.position.y = 0.028;
      leaf.castShadow = true; hinge.add(leaf);
      for (let i = 1; i < 4; i++) // plank grooves
        hinge.add(box(0.018, 0.02, spring + 0.08, mat(skin, "timber", 0.05, spring), (i * aw) / 4, 0.04, (spring + 0.08) / 2));
      for (const bz of [0.35, 1.05]) // iron bands
        hinge.add(box(aw - 0.04, 0.025, 0.055, mat(skin, "iron", aw, 0.1), aw / 2, 0.045, bz));
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), mat(skin, "gold"));
      knob.position.set(aw - 0.1, 0.07, 0.78); hinge.add(knob);
      if (doorOpen) hinge.rotation.z = -1.85;
      g.add(hinge);
      g.add(box(aw + 0.3, t + 0.16, 0.08, mat(skin, "stone", aw + 0.3, 0.2), 0, 0.03, -0.04)); // threshold step
    }
  }
  // Timber band along the top of every wall piece.
  g.add(box(W, 0.24 * U, 0.14 * U, mat(skin, "beam", W, 0.15), 0, 0, H - 0.02 * U));
  return g;
}

function wallGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8) + FOUND_H + (p.level - 1) * LEVEL_H;
  if (p.kind.endsWith("-eq-triangle")) {
    // Walls on ANY equilateral edge: rot 0..5 outer edge,
    // rot 6..11 radial edge hub -> corner rot-6.
    const panel = wallPanel(p.kind, p.skin, p.doorOpen);
    if (p.rot < 6) {
      const phi = (30 + 60 * p.rot) * Math.PI / 180;
      const apothem = CELL_W * Math.cos(Math.PI / 6);
      panel.position.set(x + Math.cos(phi) * apothem, y + Math.sin(phi) * apothem, baseZ);
      panel.rotation.z = phi - Math.PI / 2;
    } else {
      const [cx2, cy2] = roundCornerXY(p.rot - 6);
      panel.position.set(x + cx2 / 2, y + cy2 / 2, baseZ);
      panel.rotation.z = Math.atan2(cy2, cx2);
    }
    g.add(panel);
    return g;
  }
  if (p.kind.endsWith("-triangle-round")) {
    // Outer edge rot of the hexagonal room: midpoint one apothem
    // from the hub, panel turned so +y faces outward.
    const phi = (30 + 60 * p.rot) * Math.PI / 180;
    const apothem = CELL_W * Math.cos(Math.PI / 6);
    const panel = wallPanel(p.kind, p.skin, p.doorOpen);
    panel.position.set(x + Math.cos(phi) * apothem, y + Math.sin(phi) * apothem, baseZ);
    panel.rotation.z = phi - Math.PI / 2;
    g.add(panel);
    return g;
  }
  const ex = x + (p.rot === 1 ? CELL_W / 2 : p.rot === 3 ? -CELL_W / 2 : 0);
  const ey = y + (p.rot === 0 ? CELL_W / 2 : p.rot === 2 ? -CELL_W / 2 : 0);
  const panel = wallPanel(p.kind, p.skin, p.doorOpen);
  panel.position.set(ex, ey, baseZ);
  panel.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.rot];
  g.add(panel);
  return g;
}

function stepsGroup(p: SnapPiece): THREE.Group {
  // Stone steps descending outward from the cell edge, drum
  // height in three treads. rot faces outward like a wall.
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8);
  const local = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const top = 0.78 - i * 0.26;
    local.add(box(0.95, 0.3, top, mat(p.skin, "stone", 0.95, 0.8), 0, 0.15 + i * 0.29, top / 2));
  }
  local.position.set(x, y, baseZ);
  local.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.rot];
  g.add(local);
  return g;
}
function corbelGroup(p: SnapPiece): THREE.Group {
  // Diagonal corbel timber: bites the wall low, carries the
  // overhanging floor edge high and outward. rot faces outward.
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8) + FOUND_H + (p.level - 1) * LEVEL_H;
  const ex = x + (p.rot === 1 ? CELL_W / 2 : p.rot === 3 ? -CELL_W / 2 : 0);
  const ey = y + (p.rot === 0 ? CELL_W / 2 : p.rot === 2 ? -CELL_W / 2 : 0);
  const local = new THREE.Group();
  local.add(limb(V3(0, -0.05, 0.02), V3(0, 0.52, 0.62), 0.075, 0.06, mat(p.skin, "timber", 0.45, 0.85)));
  local.add(box(0.16, 0.14, 0.2, mat(p.skin, "timber", 0.2, 0.2), 0, -0.02, 0.08));
  local.add(box(0.18, 0.5, 0.09, mat(p.skin, "beam", 0.5, 0.15), 0, 0.3, 0.66));
  local.position.set(ex, ey, baseZ);
  local.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.rot];
  g.add(local);
  return g;
}

export interface SnapContext { roofNeighbours?: Set<string>; chimneySmoke?: boolean }
function roofGroup(p: SnapPiece, ctx?: SnapContext): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8) + FOUND_H + p.level * LEVEL_H;
  const roofKind: MatKind = p.kind.includes("stone") ? "roofStone" : "shingle";
  if (p.kind.startsWith("roof-eq-triangle")) {
    // Pyramid facet over one equilateral sector: apex above
    // the hub, slope down to the outer edge; six facets make
    // a hexagonal pyramid roof, one facet caps one triangle.
    const riseEq = 0.85;
    const ceilGeo = new THREE.ExtrudeGeometry(sectorShape(p.rot), { depth: 0.12 * U, bevelEnabled: false });
    const ceil = new THREE.Mesh(ceilGeo, [mat(p.skin, "beam", 1, 1), mat(p.skin, "beam", 1, 1)]);
    ceil.position.set(x, y, baseZ - 0.12 * U); ceil.userData.snapPart = "ceiling";
    ceil.castShadow = true; ceil.receiveShadow = true; g.add(ceil);
    const [ax, ay] = roundCornerXY(p.rot), [bx, by] = roundCornerXY(p.rot + 1);
    const hub: [number, number, number] = [0, 0, 0], A: [number, number, number] = [ax, ay, 0],
      B: [number, number, number] = [bx, by, 0], apex: [number, number, number] = [0, 0, riseEq];
    const faces: [number, number, number][][] = [[hub, B, A], [A, B, apex], [hub, A, apex], [B, hub, apex]];
    const pos: number[] = [], uv: number[] = [];
    for (const f of faces) for (const v of f) { pos.push(v[0], v[1], v[2]); uv.push(v[0] / CELL_W + 0.5, v[1] / CELL_W + 0.5); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const facet = new THREE.Mesh(geo, mat(p.skin, roofKind, CELL_W, CELL_W));
    facet.position.set(x, y, baseZ);
    facet.castShadow = true; facet.receiveShadow = true;
    g.add(facet);
    return g;
  }
  const rise = 1.1, over = 0.25 * U;
  // Solid ceiling underside at wall-top height (Nigel,
  // 2026-12-28): the room below never sees sky between wall
  // top and roof, whatever the roof form above it.
  const ceiling = box(CELL_W, CELL_W, 0.12 * U, mat(p.skin, "beam", CELL_W, CELL_W), x, y, baseZ - 0.06 * U);
  ceiling.userData.snapPart = "ceiling";
  g.add(ceiling);
  if (p.kind.includes("triangle")) {
    // Triangle roof piece: a sloped triangular panel whose outer
    // edge follows the hip/wall line it meets exactly.
    const hw = CELL_W / 2 + over;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, -hw); shape.lineTo(hw, -hw); shape.lineTo(0, hw); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1 * U, bevelEnabled: false });
    const m = new THREE.Mesh(geo, mat(p.skin, roofKind, 1, 1));
    m.position.set(x, y, baseZ); m.rotation.z = p.rot * Math.PI / 2;
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    return g;
  }
  const slopeLen = Math.hypot(CELL_W / 2 + over, rise);
  const angle = Math.atan2(rise, CELL_W / 2 + over);
  // Neighbouring roof cells share the junction: gable infill and
  // eave fascia stand only on exposed ends, never as partitions
  // between cells of one roof.
  const rotA = p.rot * Math.PI / 2;
  const hasNeighbour = (lx: number, ly: number) => {
    if (!ctx?.roofNeighbours) return false;
    const wx = Math.round(lx * Math.cos(rotA) - ly * Math.sin(rotA));
    const wy = Math.round(lx * Math.sin(rotA) + ly * Math.cos(rotA));
    return ctx.roofNeighbours.has(`${p.gx + wx},${p.gy + wy},${p.level}`);
  };
  const holder = new THREE.Group();
  holder.position.set(x, y, baseZ);
  holder.rotation.z = rotA;
  for (const side of [-1, 1]) {
    const panel = box(CELL_W + over * 2, slopeLen, 0.09 * U, mat(p.skin, roofKind, CELL_W + over * 2, slopeLen), 0, 0, 0);
    panel.position.set(0, side * (CELL_W / 4 + over / 2), rise / 2);
    panel.rotation.x = -side * angle;
    holder.add(panel);
    if (!hasNeighbour(0, side)) {
      // Eave fascia: closes panel underside down to the ceiling
      // plane at the overhang, no sky slit at eye level.
      const fascia = box(CELL_W + over * 2, 0.08 * U, 0.34 * U, mat(p.skin, "beam", CELL_W, 0.2),
        0, side * (CELL_W / 2 + over - 0.04 * U), -0.05 * U);
      fascia.userData.snapPart = "fascia";
      holder.add(fascia);
    }
  }
  for (const end of [-1, 1]) {
    if (hasNeighbour(end, 0)) continue;
    // Gable infill: brick triangle from wall top to ridge,
    // base exactly the cell width, apex exactly the rise —
    // the open triangle that showed sky from inside is closed.
    const shape = new THREE.Shape();
    shape.moveTo(-CELL_W / 2, 0); shape.lineTo(CELL_W / 2, 0); shape.lineTo(0, rise); shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.18 * U, bevelEnabled: false });
    // Shape x -> local y, shape y -> local z, extrude -> local x.
    geo.applyMatrix4(new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)));
    const gable = new THREE.Mesh(geo, mat(p.skin, "brick", 1, 1));
    gable.position.set(end * (CELL_W / 2) - 0.09 * U, 0, -0.12 * U);
    gable.castShadow = true; gable.receiveShadow = true;
    gable.userData.snapPart = "gable";
    holder.add(gable);
  }
  g.add(holder);
  const ridge = box(CELL_W + over * 2, 0.22 * U, 0.16 * U, mat(p.skin, "beam", CELL_W, 0.15), x, y, baseZ + rise + 0.04 * U);
  ridge.rotation.z = rotA;
  g.add(ridge);
  return g;
}

function shrineGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8);
  for (let k = 0; k < 6; k++) {
    const a = (30 + 60 * k) * Math.PI / 180; // standing stones on the hex corners
    const h = (1.5 + (k % 3) * 0.35) * U;
    const m = box(0.34 * U, 0.26 * U, h, mat(p.skin, "stone", 0.2, h), x + Math.cos(a) * 1.15 * U, y + Math.sin(a) * 1.15 * U, baseZ + h / 2);
    m.rotation.z = a; m.rotation.y = (k % 2 ? 1 : -1) * 0.06;
    g.add(m);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85 * U, 0.05 * U, 6, 24), mat(p.skin, "glow"));
  ring.position.set(x, y, baseZ + 0.12 * U); g.add(ring);
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.55 * U, 0.4 * U, 0.5 * U, 6), mat(p.skin, "stone", 1.0, 0.3));
  basin.rotation.x = Math.PI / 2; basin.position.set(x, y, baseZ + 0.25 * U); basin.castShadow = true;
  g.add(basin);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.3 * U, 12, 9), mat(p.skin, "glow"));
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
  const baseZ = hexZ(p.datumEighths / 8) + FOUND_H + p.level * LEVEL_H;
  const R = CELL_W * 0.87, H = 3.2; // to the hex apothem, centred on the hub
  // crenellated crown ring the spire stands in
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const m = box(0.16, 0.09, 0.24, mat(p.skin, "stone", 0.2, 0.25), x + Math.cos(a) * R * 0.98, y + Math.sin(a) * R * 0.98, baseZ + 0.1);
    m.rotation.z = a + Math.PI / 2; g.add(m);
  }
  const cone = new THREE.Mesh(new THREE.ConeGeometry(R, H, 12), mat(p.skin, "slate2", Math.PI * R, H));
  cone.rotation.x = Math.PI / 2; cone.position.set(x, y, baseZ + H / 2);
  cone.castShadow = true; cone.receiveShadow = true; g.add(cone);
  // Shingles flat on the cone, courses overlapping downhill,
  // staggered, width following circumference (Blender law):
  // tile length axis up-slope, thickness on the surface normal,
  // length 1.55x course spacing, slight kick bottom-edge proud.
  const slopeLen = Math.hypot(R, H), rows = 12, tileLen = (slopeLen / rows) * 1.55, KICK = 0.055;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < rows; row++) {
    const t = (row + 0.5) / rows, rr = R * (1 - t), zc = baseZ + t * H;
    const around = Math.max(6, Math.round((2 * Math.PI * Math.max(rr, 0.05)) / 0.26));
    const len = Math.min(tileLen, (slopeLen * (1 - t) + 0.04) * 1.35);
    for (let i = 0; i < around; i++) {
      const a = ((i + (row % 2) * 0.5) / around) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const tangent = new THREE.Vector3(-sa, ca, 0);
      const upslope = new THREE.Vector3(-R * ca / slopeLen, -R * sa / slopeLen, H / slopeLen);
      const normal = new THREE.Vector3(H * ca / slopeLen, H * sa / slopeLen, R / slopeLen);
      const width = (2 * Math.PI * Math.max(rr, 0.05)) / around * 0.94;
      const tile = new THREE.Mesh(new THREE.BoxGeometry(width, len, 0.035),
        mat(p.skin, rnd() > 0.5 ? "slate" : "slate2", 0.26, 0.42));
      const basis = new THREE.Matrix4().makeBasis(tangent, upslope, normal);
      tile.quaternion.setFromRotationMatrix(basis);
      tile.rotateX(-KICK);
      const off = 0.035;
      tile.position.set(x + ca * (rr + off * H / slopeLen), y + sa * (rr + off * H / slopeLen), zc + off * R / slopeLen);
      tile.castShadow = true; tile.receiveShadow = true;
      g.add(tile);
    }
  }
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(p.skin, "gold"));
  finial.position.set(x, y, baseZ + H + 0.08); g.add(finial);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mat(p.skin, "cyan"));
  orb.position.set(x, y, baseZ + H + 0.24); g.add(orb);
  return g;
}
/* THE ROOT TENDRIL, repaired to the Blender form (Nigel,
   2026-12-27: "the tree roots got messed up"). The fault: loose
   stub segments placed inside the foundation rim, disconnected,
   toes floating short of the ground, nothing to emerge from.
   Now one chained leg: hip embedded in the drum/base rim,
   leaning outward-down through knee and ankle with a segmented
   taper thick at the hip to thin at the ankle, four toes
   splaying fanwise from the ankle with tips on the ground,
   cyan orbs at the toes. rot 0..7 faces outward in 45-degree
   steps (rot 0 = front, -y), so eight legs ring a drum. The
   player piece and the Hall's legs are this same piece. */
export const TENDRIL_FORM = {
  hip: [-0.42, 0, 0.8], knee: [-0.05, 0.03, 0.58],
  mid: [0.22, -0.02, 0.34], ankle: [0.42, 0, 0.15],
  radii: [0.28, 0.215, 0.155, 0.105], // hip -> ankle taper
  toeAngles: [-0.42, -0.14, 0.14, 0.42], toeReach: 0.72, toeTipZ: 0.015,
};
function tendrilGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8);
  const local = new THREE.Group();
  const root = mat(p.skin, "root", 0.9, 0.9);
  const root2 = mat(p.skin, "root2", 0.9, 0.9);
  const F = TENDRIL_FORM;
  const pts = [F.hip, F.knee, F.mid, F.ankle].map((q) => V3(q[0], q[1], q[2]));
  // Root crown the leg emerges from — buried in the drum wall
  // on the Hall, a root flare mound when a player plants one.
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), root);
  crown.scale.set(1.15, 0.95, 1.45); crown.position.set(-0.3, 0, 0.46);
  crown.castShadow = true; crown.receiveShadow = true; local.add(crown);
  for (let i = 0; i < 3; i++) {
    local.add(limb(pts[i], pts[i + 1], F.radii[i], F.radii[i + 1], i % 2 ? root2 : root,
      i === 0 ? "root-hip" : ""));
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(F.radii[i + 1] * 1.04, 8, 6), i % 2 ? root : root2);
    knuckle.position.copy(pts[i + 1]); knuckle.castShadow = true; local.add(knuckle);
  }
  const ankle = pts[3];
  F.toeAngles.forEach((ta, ti) => {
    const dir = V3(Math.cos(ta), Math.sin(ta), 0);
    const toeMid = ankle.clone().add(dir.clone().multiplyScalar(0.28)); toeMid.z = 0.07;
    const tip = ankle.clone().add(dir.clone().multiplyScalar(F.toeReach)); tip.z = F.toeTipZ;
    local.add(limb(ankle, toeMid, 0.085, 0.055, ti % 2 ? root2 : root));
    const tipMesh = limb(toeMid, tip, 0.055, 0.02, ti % 2 ? root : root2, "root-toe-tip");
    tipMesh.userData.tip = [tip.x, tip.y, tip.z];
    local.add(tipMesh);
    if (ti === 1 || ti === 2) { // cyan orbs nestled at the toes
      const orb = new THREE.Mesh(new THREE.SphereGeometry(ti === 1 ? 0.058 : 0.042, 8, 6), mat(p.skin, "cyan"));
      orb.position.copy(tip).add(V3(0.05, ti === 1 ? -0.09 : 0.09, 0.075));
      local.add(orb);
    }
  });
  local.position.set(x, y, baseZ);
  local.rotation.z = -Math.PI / 2 + p.rot * Math.PI / 4;
  g.add(local);
  return g;
}

/* ── THE CHAMPIONS HALL, composed of build-system snap pieces
   (Nigel, 2026-12-27). Round towers of 6 triangle cells with
   walls/windows on the 6 outer edges and shingle spires centred
   on the hub; rectangular overhanging room tiers where the form
   wants square; the whole standing in a round drum base 90% of
   its territory, eight root-tendril legs emerging from the drum
   rim, toes gripping the ground, stone steps to the open plank
   door. Dark gothic skin, height reveal while rising. ── */
export function championsHallGroup(cx: number, cy: number, crown: number, level = 4, buildFrac = 1): THREE.Group {
  const skin = "dark-gothic";
  const groundEighths = Math.round(crown * 8);
  const drumEighths = groundEighths + 23; // drum top plane, 0.78 above ground
  const pieces: SnapPiece[] = [];
  let id = -1000;
  const add = (kind: string, gx: number, gy: number, lvl: number, rot = 0, doorOpen = false, datum = drumEighths) =>
    pieces.push({ id: id--, buildingId: null, kind, skin, gx, gy, level: lvl, rot, state: "standing",
      progress: 1, costWood: 0, costStone: 0, fillEighths: 0, datumEighths: datum, footprint: [],
      territories: [], builderId: null, doorOpen });
  add("foundation-drum-round", 0, 0, 0);
  // Eight root legs ring the drum, flanking the front steps:
  // origins on the rim so each hip is embedded in the drum wall.
  const drumR = DRUM_RADIUS_CELLS * CELL_W;
  for (let k = 0; k < 8; k++) {
    const theta = (22.5 + 45 * k) * Math.PI / 180;
    const ox = Math.cos(theta) * (drumR - 0.12), oy = Math.sin(theta) * (drumR - 0.12);
    const rot = ((Math.round((theta + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8;
    add("root-tendril", ox / CELL_W, oy / CELL_W, 0, rot, false, groundEighths);
  }
  add("steps", 0, -2.02, 0, 2, false, groundEighths);
  const tiers = Math.min(4, 2 + Math.floor(Math.max(1, Math.min(10, level)) / 2));
  // A round tower: 6 triangle foundations at the hub, each
  // storey a ring of 6 outer-edge pieces, corner posts on the
  // front corners, triangle floors capping it, spire on the hub.
  const roundTower = (gx: number, gy: number, topLevel: number, windowEdges: number[]) => {
    for (let rot = 0; rot < 6; rot++) add("foundation-triangle-round", gx, gy, 0, rot);
    for (let lvl = 1; lvl <= topLevel; lvl++) {
      for (let rot = 0; rot < 6; rot++)
        add(windowEdges.includes(rot) ? "window-triangle-round" : "wall-triangle-round", gx, gy, lvl, rot);
      if (lvl % 2 === 1) for (const rot of [3, 4, 5, 0]) add("corner-post-triangle-round", gx, gy, lvl, rot);
    }
    for (let rot = 0; rot < 6; rot++) add("floor-triangle-round", gx, gy, topLevel, rot);
    add("roof-spire-shingle", gx, gy, topLevel);
  };
  const mainTop = 6 + Math.floor(level / 4);   // east, tallest
  const secondTop = 5 + Math.floor(level / 4); // behind, west
  roundTower(1, 0, mainTop, [3, 4, 5]);
  roundTower(-1, 1, secondTop, [4, 5]);
  // Ground floor front: open plank door centre, window beside.
  add("door", 0, -1, 1, 2, true);
  add("window", -1, -1, 1, 2);
  add("wall", -1, -1, 1, 3); add("wall", -1, -1, 1, 0); add("wall", 0, -1, 1, 0);
  // West stack between second tower and tiers.
  for (let lvl = 1; lvl <= 4; lvl++) {
    add("window", -1, 0, lvl, 3);
    add("wall", -1, 0, lvl, 2); add("wall", -1, 0, lvl, 0); add("wall", -1, 0, lvl, 1);
  }
  add("roof-shingle", -1, 0, 4, 1);
  // Overhanging rectangular room tiers up the front, corbels
  // under each floor, balcony slabs at the middle tiers.
  for (let t = 0; t < tiers; t++) {
    const lvl = 2 + t;
    for (const gx of [-1, 0]) {
      add("floor", gx, -1, lvl - 1);
      add("window", gx, -1, lvl, 2);
      add("wall", gx, -1, lvl, 0);
      add("corbel", gx - 0.3, -1, lvl - 1, 2);
      add("corbel", gx + 0.3, -1, lvl - 1, 2);
      if (t === 1 || t === 2) {
        add("floor", gx, -2, lvl - 1); // balcony slab
        add("corner-post", gx, -2, lvl, 2);
        add("corner-post", gx, -2, lvl, 3);
        add("corbel", gx - 0.3, -2, lvl - 1, 2);
        add("corbel", gx + 0.3, -2, lvl - 1, 2);
      }
    }
    add("wall", -1, -1, lvl, 3); add("wall", 0, -1, lvl, 1);
    add("corner-post", -1, -1, lvl, 2); add("corner-post", 0, -1, lvl, 3);
    if (t === tiers - 1) {
      for (const gx of [-1, 0]) add("roof-shingle", gx, -1, lvl);
      add("roof-triangle-shingle", -1, -1, lvl, 3);
      add("roof-triangle-shingle", 0, -1, lvl, 1);
    }
  }
  // Side rooms jutting at odd heights, shingle roofs, corbels.
  add("window", 2, 0, 5, 1); add("window", 2, 0, 5, 2);
  add("wall", 2, 0, 5, 0); add("wall", 2, 0, 5, 3);
  add("roof-shingle", 2, 0, 5, 1);
  add("corbel", 2, -0.3, 4, 1); add("corbel", 2, 0.3, 4, 1); add("corbel", 1.7, 0, 4, 2);
  add("window", -2, -1, 5, 2); add("window", -2, -1, 5, 3);
  add("wall", -2, -1, 5, 0); add("wall", -2, -1, 5, 1);
  add("roof-shingle", -2, -1, 5);
  add("corbel", -2.3, -1, 4, 2); add("corbel", -1.7, -1, 4, 2);
  const maxLevel = Math.max(...pieces.map((p) => p.level));
  const shown = buildFrac >= 1 ? pieces : pieces.filter((p) => p.level <= Math.max(1, maxLevel * buildFrac));
  const g = new THREE.Group();
  let meshes = 0;
  for (const p of shown) {
    const piece = snapPieceGroup(p);
    if (piece) { piece.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; }); g.add(piece); }
  }
  const centre = cellCentre(0, 0);
  const baseDiameter = 2 * drumR;
  const scale = (8.05 * 0.90) / baseDiameter; // drum base = 90% of territory
  g.scale.set(scale, scale, 1);
  g.position.set(cx - centre.x * scale, cy - centre.y * scale, 0);
  const light = new THREE.PointLight(0xffb84d, 38, 20, 1.8);
  light.position.set(cx, cy - 4, hexZ(crown) + 4.2);
  g.add(light);
  const cyanLight = new THREE.PointLight(0x19c8d8, 16, 10, 1.9);
  cyanLight.position.set(cx + 3.4, cy - 3.6, hexZ(crown) + 0.8);
  g.add(cyanLight);
  // Census measured from the emitted geometry, not the constants.
  g.updateMatrixWorld(true);
  const kinds: Record<string, number> = {};
  for (const p of shown) kinds[p.kind] = (kinds[p.kind] ?? 0) + 1;
  const hubs = new Map<string, number>();
  for (const p of shown) if (p.kind === "foundation-triangle-round")
    hubs.set(p.gx + "," + p.gy, (hubs.get(p.gx + "," + p.gy) ?? 0) + 1);
  let hubDeviation = 0, toeGroundDeviation = 0, toeCount = 0, hipEmbedded = Infinity;
  const groundZ = hexZ(crown), tmp = new THREE.Vector3();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.userData.role === "round-triangle") {
      const [hx, hy] = m.userData.hub as number[];
      for (const [ox, oy] of m.userData.corners as number[][]) {
        tmp.set(hx + ox, hy + oy, 0).applyMatrix4(g.matrixWorld);
        const ex = cx + (hx + ox - centre.x) * scale, ey = cy + (hy + oy - centre.y) * scale;
        hubDeviation = Math.max(hubDeviation, Math.hypot(tmp.x - ex, tmp.y - ey));
      }
    }
    if (m.userData.role === "root-toe-tip") {
      const [tx, ty, tz] = m.userData.tip as number[];
      tmp.set(tx, ty, tz).applyMatrix4(m.parent!.matrixWorld);
      toeGroundDeviation = Math.max(toeGroundDeviation, Math.abs(tmp.z - groundZ - TENDRIL_FORM.toeTipZ));
      toeCount++;
    }
    if (m.userData.role === "root-hip") {
      tmp.set(TENDRIL_FORM.hip[0], TENDRIL_FORM.hip[1], TENDRIL_FORM.hip[2]).applyMatrix4(m.parent!.matrixWorld);
      const radial = Math.hypot(tmp.x - cx, tmp.y - cy);
      hipEmbedded = Math.min(hipEmbedded, drumR * scale - radial);
    }
  });
  const ringAt = (gx: number, gy: number, lvl: number) => shown.filter((p) =>
    (p.kind === "wall-triangle-round" || p.kind === "window-triangle-round" || p.kind === "door-triangle-round")
    && p.gx === gx && p.gy === gy && p.level === lvl).length;
  (window as unknown as Record<string, unknown>).__v08ChampionsHall = {
    form: "snap-pieces", pieces: shown.length, meshes, kinds,
    baseDiameter: baseDiameter * scale, territoryWidth: 8.05, ratio: 0.90, sprite: false,
    spires: kinds["roof-spire-shingle"] ?? 0, tendrils: kinds["root-tendril"] ?? 0,
    windows: (kinds["window"] ?? 0) + (kinds["window-triangle-round"] ?? 0), doors: kinds["door"] ?? 0, tiers,
    roundRooms: [...hubs.values()].filter((n) => n === 6).length,
    triangleCellsPerRoom: [...hubs.values()],
    outerEdgePiecesMainStorey: ringAt(1, 0, 1), outerEdgePiecesSecondStorey: ringAt(-1, 1, 1),
    hubDeviation, toeCount, toeGroundDeviation,
    hipEmbeddedInDrum: hipEmbedded === Infinity ? 0 : hipEmbedded,
    taperRatio: TENDRIL_FORM.radii[0] / TENDRIL_FORM.radii[3],
  };
  return g;
}

/* ── FURNITURE & CRAFTING TABLES (Nigel, 2026-12-27): a house's
   functions come from what stands inside it. Real forms, no
   yellow blocks: hearth with living fire and smoke, attunement
   shrine with element orbs on a rune ring (distinct from the
   alchemy shrine's standing stones), Awokin forge with anvil
   and bellows, storage chest, mailbox. ── */
function flameGroup(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const cols = ["#ff7a26", "#ffb03a", "#ffe08a"];
  for (let i = 0; i < 3; i++) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry((0.16 - i * 0.04) * scale, (0.52 - i * 0.1) * scale, 7),
      new THREE.MeshStandardMaterial({ color: cols[i], emissive: cols[i], emissiveIntensity: 1.7 - i * 0.3, roughness: 0.6 }));
    cone.rotation.x = Math.PI / 2;
    cone.position.set((i - 1) * 0.07 * scale, (i % 2 ? 0.05 : -0.04) * scale, (0.26 - i * 0.03) * scale);
    cone.rotation.z = (i - 1) * 0.16;
    g.add(cone);
  }
  const light = new THREE.PointLight(0xff9a3d, 7, 4.5, 1.9);
  light.position.z = 0.45 * scale; g.add(light);
  return g;
}
function smokeGroup(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.09 + i * 0.045, 8, 6),
      new THREE.MeshStandardMaterial({ color: "#cfd4de", transparent: true, opacity: 0.34 - i * 0.06, roughness: 1, depthWrite: false }));
    puff.position.set(x + i * 0.07, y - i * 0.03, z + i * 0.22);
    g.add(puff);
  }
  return g;
}
function furnitureGroup(p: SnapPiece): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const baseZ = hexZ(p.datumEighths / 8) + FOUND_H + (p.level - 1) * LEVEL_H;
  const local = new THREE.Group();
  const stone = mat(p.skin, "flag", 1.05, 0.62);
  if (p.kind === "hearth") {
    local.add(box(1.05, 0.62, 0.12, stone, 0, 0, 0.06)); // hearth stone
    local.add(box(0.18, 0.55, 0.85, mat(p.skin, "brick", 0.55, 0.85), -0.44, 0, 0.48));
    local.add(box(0.18, 0.55, 0.85, mat(p.skin, "brick", 0.55, 0.85), 0.44, 0, 0.48));
    local.add(box(1.06, 0.58, 0.16, mat(p.skin, "brick", 1.06, 0.2), 0, 0, 0.93)); // lintel
    local.add(box(1.16, 0.68, 0.09, mat(p.skin, "beam", 1.16, 0.68), 0, 0, 1.05)); // mantel shelf
    local.add(box(0.5, 0.42, 0.75, mat(p.skin, "brick", 0.5, 0.75), 0, -0.04, 1.45)); // chimney breast
    local.add(box(0.72, 0.1, 0.8, mat(p.skin, "brick", 0.72, 0.8), 0, -0.24, 0.46)); // fireback
    for (let i = 0; i < 3; i++) { // logs
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.52, 7), mat(p.skin, "root", 0.4, 0.52));
      log.rotation.z = Math.PI / 2; log.rotation.y = (i - 1) * 0.35;
      log.position.set(0, (i - 1) * 0.09, 0.17 + (i === 1 ? 0.07 : 0));
      log.castShadow = true; local.add(log);
    }
    const fire = flameGroup(1); fire.position.set(0, 0, 0.14); local.add(fire);
    local.add(smokeGroup(0, -0.04, 1.95));
    const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), mat(p.skin, "iron", 0.7, 0.35));
    kettle.scale.z = 0.85; kettle.position.set(0.34, 0.18, 0.2); local.add(kettle);
  } else if (p.kind === "attunement-shrine") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 6, 24),
      new THREE.MeshStandardMaterial({ color: "#8a7a4a", emissive: "#c9a227", emissiveIntensity: 0.55, roughness: 0.5, metalness: 0.5 }));
    ring.position.z = 0.1; local.add(ring);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.3, 6), mat(p.skin, "stone", 2.2, 0.3));
    plinth.rotation.x = Math.PI / 2; plinth.position.z = 0.15; plinth.castShadow = true; local.add(plinth);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24),
      new THREE.MeshStandardMaterial({ color: "#bfefff", emissive: "#57c8e8", emissiveIntensity: 1.15, roughness: 0.2, transparent: true, opacity: 0.92 }));
    crystal.scale.z = 1.7; crystal.position.z = 0.72; crystal.castShadow = true; local.add(crystal);
    const elementCols = ["#6a8a4e", "#4e8a9b", "#8d9fd6", "#9c7c4c", "#b8542e"]; // root tide sky stone fire
    elementCols.forEach((c, i) => {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6),
        new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.25, roughness: 0.35 }));
      orb.position.set(Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.34);
      local.add(orb);
      const post = box(0.07, 0.07, 0.26, mat(p.skin, "stone", 0.1, 0.26), Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0.13);
      local.add(post);
    });
    const light = new THREE.PointLight(0x57c8e8, 6, 4, 1.9);
    light.position.z = 0.85; local.add(light);
  } else if (p.kind === "awokin-forge") {
    local.add(box(1.1, 0.8, 0.5, mat(p.skin, "brick", 1.1, 0.5), -0.12, -0.08, 0.25)); // forge body
    local.add(box(0.9, 0.62, 0.14, mat(p.skin, "flag", 0.9, 0.62), -0.12, -0.08, 0.57)); // forge table
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.75, 4), mat(p.skin, "iron", 4.5, 1.7));
    hood.rotation.x = Math.PI / 2; hood.rotation.y = Math.PI / 4;
    hood.position.set(-0.12, -0.08, 1.15); hood.castShadow = true; local.add(hood);
    local.add(box(0.3, 0.3, 0.6, mat(p.skin, "brick", 0.3, 0.6), -0.12, -0.08, 1.75)); // chimney
    const coals = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6),
      new THREE.MeshStandardMaterial({ color: "#3a1408", emissive: "#ff5a1a", emissiveIntensity: 1.5, roughness: 1 }));
    coals.scale.set(1.25, 0.95, 0.42); coals.position.set(-0.12, -0.08, 0.66); local.add(coals);
    const fire = flameGroup(0.8); fire.position.set(-0.12, -0.08, 0.68); local.add(fire);
    local.add(smokeGroup(-0.12, -0.08, 2.15));
    // anvil on its stump, horn pointing out
    const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.34, 8), mat(p.skin, "root", 1.1, 0.34));
    stump.rotation.x = Math.PI / 2; stump.position.set(0.52, 0.34, 0.17); stump.castShadow = true; local.add(stump);
    const iron = mat(p.skin, "iron", 0.4, 0.2);
    local.add(box(0.34, 0.16, 0.12, iron, 0.52, 0.34, 0.42));
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.3, 8), iron);
    horn.rotation.z = -Math.PI / 2; horn.position.set(0.82, 0.34, 0.42); local.add(horn);
    const work = box(0.3, 0.05, 0.035,
      new THREE.MeshStandardMaterial({ color: "#ff8a3a", emissive: "#ff6a1a", emissiveIntensity: 1.6, roughness: 0.5 }),
      0.52, 0.34, 0.5);
    work.rotation.z = 0.3; local.add(work); // glowing workpiece
    // bellows beside the forge
    const bellows = box(0.5, 0.16, 0.3, mat(p.skin, "door", 0.5, 0.3), -0.62, 0.36, 0.42);
    bellows.rotation.y = 0.18; local.add(bellows);
    local.add(box(0.54, 0.05, 0.34, mat(p.skin, "timber", 0.54, 0.34), -0.62, 0.36, 0.6));
    local.add(limb(V3(-0.4, 0.3, 0.42), V3(-0.24, 0.05, 0.55), 0.035, 0.025, iron));
  } else if (p.kind === "storage-chest") {
    local.add(box(0.95, 0.55, 0.5, mat(p.skin, "door", 0.95, 0.5), 0, 0, 0.25));
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.95, 9, 1, false, 0, Math.PI), mat(p.skin, "beam", 0.95, 0.9));
    lid.rotation.z = Math.PI / 2; lid.rotation.y = Math.PI / 2;
    lid.position.z = 0.5; lid.castShadow = true; local.add(lid);
    for (const bx of [-0.32, 0.32]) local.add(box(0.09, 0.58, 0.56, mat(p.skin, "iron", 0.6, 0.56), bx, 0, 0.28));
    local.add(box(0.16, 0.06, 0.2, mat(p.skin, "gold"), 0, 0.3, 0.42)); // lock plate
    const seam = box(0.9, 0.02, 0.03, mat(p.skin, "glow"), 0, 0.285, 0.5);
    local.add(seam);
  } else if (p.kind === "mailbox") {
    local.add(box(0.12, 0.12, 0.85, mat(p.skin, "timber", 0.15, 0.85), 0, 0, 0.42));
    local.add(box(0.62, 0.42, 0.42, mat(p.skin, "door", 0.62, 0.42), 0, 0, 1.05));
    const roof = box(0.72, 0.52, 0.08, mat(p.skin, "shingle", 0.72, 0.52), 0, 0, 1.3);
    roof.rotation.x = 0.0; local.add(roof);
    local.add(box(0.4, 0.03, 0.07, mat(p.skin, "gold"), 0, 0.22, 1.14)); // letter slot
    const flag = box(0.04, 0.04, 0.34, new THREE.MeshStandardMaterial({ color: "#c23b2e", roughness: 0.6 }), 0.36, 0, 1.28);
    local.add(flag);
    local.add(box(0.2, 0.03, 0.12, new THREE.MeshStandardMaterial({ color: "#c23b2e", roughness: 0.6 }), 0.44, 0, 1.42));
    const letter = box(0.3, 0.02, 0.2, new THREE.MeshStandardMaterial({ color: "#e8dcc4", roughness: 0.9 }), -0.08, 0.24, 1.02);
    letter.rotation.x = -0.25; local.add(letter);
  }
  local.position.set(x, y, baseZ);
  local.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.rot] ?? 0;
  g.add(local);
  return g;
}

/* ── GAP PIECES (Nigel, 2026-12-28 11:31: "fill the gaps in
   our system with what we are missing from that list") —
   the modern survival-crafter pieces the kit lacked. Same
   grammar as the standing kit: edge pieces on cell edges,
   cell pieces in the cell, hatch/glass cap like a floor,
   roof trim caps a roof. Texture carries the detail (full
   Poly Haven map sets via mat()); geometry is silhouette
   and openings only, census in buildSnapGroup. Local frame:
   x across, +y outward/rise direction, z up from floor. ── */
export const GAP_EDGE_KINDS = ["half-wall", "low-wall", "arch-wall", "gable-end",
  "gate", "double-door", "palisade-wall", "spike-wall", "barricade",
  "crenellated-wall", "portcullis", "ladder", "awning", "balcony", "dormer"];
export const GAP_CELL_KINDS = ["stairs", "spiral-stairs", "ramp", "chimney",
  "beam-horizontal", "beam-diagonal", "watchtower-platform"];
export const GAP_CEILING_KINDS = ["floor-hatch", "glass-floor",
  "roof-ridge-cap", "roof-valley", "roof-corner"];
const GAP_KINDS = [...GAP_EDGE_KINDS, ...GAP_CELL_KINDS, ...GAP_CEILING_KINDS, "beam-vertical"];

function gapPieceGroup(p: SnapPiece, ctx?: SnapContext): THREE.Group {
  const g = new THREE.Group();
  const { x, y } = cellCentre(p.gx, p.gy);
  const W = CELL_W, H = LEVEL_H, t = 0.2 * U;
  const skin = p.skin;
  const brick = mat(skin, "brick"), stone = mat(skin, "stone", W, H),
    timber = mat(skin, "timber", 0.18, H), beam = mat(skin, "beam", W, 0.16),
    plank = mat(skin, "plank", W, H), doorM = mat(skin, "door", W, H),
    iron = mat(skin, "iron", W, 0.14), shingle = mat(skin, "shingle", W, 0.8);
  const local = new THREE.Group();
  const baseZ = hexZ(p.datumEighths / 8) + FOUND_H + (p.level - 1) * H;
  const ceilZ = hexZ(p.datumEighths / 8) + FOUND_H + p.level * H;
  const B = (w: number, d: number, h: number, m: THREE.Material | THREE.Material[], bx: number, by: number, bz: number) => {
    const mesh = box(w, d, h, m, bx, by, bz); local.add(mesh); return mesh;
  };
  const cone = (r: number, h: number, m: THREE.Material, bx: number, by: number, bz: number, seg = 6) => {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg, 1, true), m);
    mesh.rotation.x = Math.PI / 2; mesh.position.set(bx, by, bz);
    mesh.castShadow = true; mesh.receiveShadow = true; local.add(mesh); return mesh;
  };
  const cyl = (r: number, h: number, m: THREE.Material, bx: number, by: number, bz: number, seg = 7) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg, 1, true), m);
    mesh.rotation.x = Math.PI / 2; mesh.position.set(bx, by, bz);
    mesh.castShadow = true; mesh.receiveShadow = true; local.add(mesh); return mesh;
  };

  if (GAP_EDGE_KINDS.includes(p.kind)) {
    const ex = x + (p.rot === 1 ? W / 2 : p.rot === 3 ? -W / 2 : 0);
    const ey = y + (p.rot === 0 ? W / 2 : p.rot === 2 ? -W / 2 : 0);
    local.position.set(ex, ey, p.kind === "dormer" ? ceilZ : baseZ);
    local.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.rot];
    switch (p.kind) {
      case "half-wall":
        B(W, t, H / 2, brick, 0, 0, H / 4);
        B(W, t + 0.08, 0.07, beam, 0, 0, H / 2 + 0.035);
        break;
      case "low-wall": // railing: posts, two rails, balusters
        for (const px of [-W / 2 + 0.06, W / 2 - 0.06]) B(0.09, 0.09, 0.92, timber, px, 0, 0.46);
        B(W, 0.07, 0.07, beam, 0, 0, 0.9); B(W, 0.06, 0.06, beam, 0, 0, 0.45);
        for (let i = 0; i < 5; i++) B(0.045, 0.045, 0.82, timber, -W / 2 + 0.24 + i * (W - 0.48) / 4, 0, 0.45);
        break;
      case "arch-wall": { // wall panel with open arch, no leaf
        const shape = new THREE.Shape();
        shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(W / 2, H); shape.lineTo(-W / 2, H); shape.closePath();
        const hole = new THREE.Path();
        const aw = 0.85;
        hole.moveTo(-aw / 2, 0); hole.lineTo(-aw / 2, 1.18);
        hole.quadraticCurveTo(-aw / 2, DOOR_H - 0.03, 0, DOOR_H);
        hole.quadraticCurveTo(aw / 2, DOOR_H - 0.03, aw / 2, 1.18);
        hole.lineTo(aw / 2, 0); hole.closePath();
        shape.holes.push(hole);
        const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 6 }), mat(skin, "brick", 1, 1));
        mesh.rotation.x = Math.PI / 2; mesh.position.y = t / 2;
        mesh.castShadow = true; mesh.receiveShadow = true; local.add(mesh);
        B(W, 0.24 * U, 0.14 * U, beam, 0, 0, H - 0.02 * U);
        break;
      }
      case "gable-end": { // triangle cap closing the roof gable
        const shape = new THREE.Shape();
        shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(0, 1.1); shape.closePath();
        const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }), mat(skin, "brick", 1, 1));
        mesh.rotation.x = Math.PI / 2; mesh.position.y = t / 2;
        mesh.castShadow = true; mesh.receiveShadow = true; local.add(mesh);
        break;
      }
      case "gate": case "double-door": {
        for (const px of [-W / 2 + 0.07, W / 2 - 0.07]) B(0.14, 0.16, H, timber, px, 0, H / 2);
        B(W, 0.14, 0.14, beam, 0, 0, H - 0.07);
        const leafW = p.kind === "gate" ? W - 0.28 : (W - 0.28) / 2;
        const mkLeaf = (hingeX: number, dir: number) => {
          const hinge = new THREE.Group(); hinge.position.set(hingeX, 0, 0);
          const leaf = box(leafW, 0.06, DOOR_H, doorM, dir * leafW / 2, 0, DOOR_H / 2);
          hinge.add(leaf);
          for (const bz of p.kind === "gate" ? [0.35, 1.05] : [0.7])
            hinge.add(box(leafW - 0.04, 0.03, 0.06, iron, dir * leafW / 2, 0.05, bz));
          hinge.add(box(0.07, 0.07, 0.07, mat(skin, "gold"), dir * (leafW - 0.12), 0.07, 0.8));
          if (p.doorOpen) hinge.rotation.z = dir * -1.7;
          local.add(hinge);
        };
        if (p.kind === "gate") mkLeaf(-W / 2 + 0.14, 1);
        else { mkLeaf(-W / 2 + 0.14, 1); mkLeaf(W / 2 - 0.14, -1); }
        break;
      }
      case "palisade-wall": {
        const logM = mat(skin, "root", 0.5, H);
        for (let i = 0; i < 5; i++) {
          const lx = -W / 2 + 0.15 + i * (W - 0.3) / 4;
          cyl(0.13, H, logM, lx, 0, H / 2, 6);
          cone(0.13, 0.3, logM, lx, 0, H + 0.15, 6);
        }
        B(W, 0.07, 0.09, beam, 0, -0.14, H * 0.62); B(W, 0.07, 0.09, beam, 0, -0.14, H * 0.25);
        break;
      }
      case "spike-wall": {
        B(W, t, H * 0.42, brick, 0, 0, H * 0.21);
        B(W, 0.08, 0.08, beam, 0, 0.1, H * 0.46);
        for (let i = 0; i < 6; i++) {
          const sx = -W / 2 + 0.13 + i * (W - 0.26) / 5;
          const spike = cone(0.055, 0.55, timber, sx, 0.22, H * 0.52, 6);
          spike.rotation.x = Math.PI / 2 - 0.7; // angled outward
        }
        break;
      }
      case "barricade": {
        for (const [bx, tilt] of [[-W / 4, 0.5], [W / 4, -0.5]] as const) {
          const cross = B(0.12, 0.07, 1.5, plank, bx, 0, 0.62); cross.rotation.y = tilt;
          const cross2 = B(0.12, 0.07, 1.5, plank, bx, 0.02, 0.62); cross2.rotation.y = -tilt;
        }
        B(W, 0.07, 0.16, plank, 0, -0.05, 0.95); B(W, 0.07, 0.16, plank, 0, -0.05, 0.4);
        break;
      }
      case "crenellated-wall": {
        B(W, t + 0.06, H * 0.72, brick, 0, 0, H * 0.36);
        B(W, t + 0.22, 0.08, stone, 0, -0.05, H * 0.72 + 0.04); // walk ledge
        for (let i = 0; i < 4; i++)
          B(0.2, t + 0.04, 0.34, brick, -W / 2 + 0.18 + i * (W - 0.36) / 3, 0.03, H * 0.72 + 0.25);
        break;
      }
      case "portcullis": {
        for (const px of [-W / 2 + 0.08, W / 2 - 0.08]) B(0.16, 0.2, H, stone, px, 0, H / 2);
        B(W, 0.2, 0.2, stone, 0, 0, H - 0.1);
        const lift = p.doorOpen ? H * 0.62 : 0;
        for (let i = 0; i < 5; i++)
          B(0.05, 0.05, DOOR_H, iron, -W / 2 + 0.28 + i * (W - 0.56) / 4, 0, DOOR_H / 2 + lift);
        for (const bz of [0.3, 0.95]) B(W - 0.3, 0.05, 0.06, iron, 0, 0.02, bz + lift);
        break;
      }
      case "ladder": {
        for (const px of [-0.24, 0.24]) {
          const rail = B(0.07, 0.07, H + 0.3, timber, px, 0, (H + 0.3) / 2);
          rail.rotation.x = 0.1;
        }
        for (let i = 0; i < 6; i++) B(0.52, 0.05, 0.05, beam, 0, -0.02 - i * 0.012, 0.28 + i * (H - 0.3) / 5);
        break;
      }
      case "awning": {
        const slope = B(W, 0.85, 0.06, shingle, 0, 0.42, H - 0.28);
        slope.rotation.x = 0.42;
        for (const px of [-W / 2 + 0.15, W / 2 - 0.15])
          local.add(limb(V3(px, 0.02, H - 0.85), V3(px, 0.72, H - 0.42), 0.04, 0.035, timber));
        break;
      }
      case "balcony": {
        B(W, 0.62, 0.09, mat(skin, "floor", W, 0.62), 0, 0.34, -0.045); // deck at floor level
        B(W, 0.06, 0.06, beam, 0, 0.62, 0.88);
        for (const px of [-W / 2 + 0.05, 0, W / 2 - 0.05]) B(0.07, 0.07, 0.9, timber, px, 0.62, 0.45);
        for (const px of [-W / 2 + 0.03, W / 2 - 0.03]) B(0.06, 0.62, 0.06, beam, px, 0.34, 0.88);
        for (const px of [-W / 3, W / 3])
          local.add(limb(V3(px, 0.02, -0.75), V3(px, 0.58, -0.1), 0.055, 0.045, timber));
        break;
      }
      case "dormer": {
        // Cheeks, glazed front and mini gable standing in the
        // roof face at the cell edge, sill at ceiling plane.
        for (const px of [-0.34, 0.34]) B(0.07, 0.62, 0.78, brick, px, -0.2, 0.39);
        B(0.75, 0.08, 0.78, brick, 0, 0.12, 0.39);
        const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.52), mat(skin, "glass"));
        glass.rotation.x = Math.PI / 2; glass.position.set(0, 0.165, 0.44);
        glass.renderOrder = 4; glass.userData.snapPart = "glass"; local.add(glass);
        B(0.05, 0.04, 0.52, timber, 0, 0.17, 0.44);
        B(0.62, 0.16, 0.07, stone, 0, 0.14, 0.14); // sill
        for (const side of [-1, 1]) {
          const panel = B(0.55, 0.78, 0.06, shingle, side * 0.2, -0.16, 0.92);
          panel.rotation.y = side * 0.62;
        }
        break;
      }
    }
  } else if (p.kind === "beam-vertical") {
    const cx = x + (p.rot === 1 || p.rot === 2 ? W / 2 : -W / 2);
    const cy = y + (p.rot === 0 || p.rot === 1 ? W / 2 : -W / 2);
    local.position.set(cx, cy, baseZ);
    B(0.2, 0.2, H, mat(skin, "beam", 0.22, H), 0, 0, H / 2);
    B(0.34, 0.34, 0.16, stone, 0, 0, 0.08);
    B(0.3, 0.3, 0.14, timber, 0, 0, H - 0.07); // capital
  } else if (GAP_CEILING_KINDS.includes(p.kind)) {
    local.position.set(x, y, ceilZ);
    local.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.rot];
    if (p.kind === "floor-hatch") {
      const frameM = mat(skin, "beam", W, 0.14);
      B(W, 0.14, 0.1, frameM, 0, W / 2 - 0.07, 0); B(W, 0.14, 0.1, frameM, 0, -W / 2 + 0.07, 0);
      B(0.14, W - 0.28, 0.1, frameM, W / 2 - 0.07, 0, 0); B(0.14, W - 0.28, 0.1, frameM, -W / 2 + 0.07, 0, 0);
      const hinge = new THREE.Group(); hinge.position.set(0, -W / 2 + 0.14, 0.02);
      const leaf = box(W - 0.3, W - 0.3, 0.07, mat(skin, "floor", W, W), 0, (W - 0.3) / 2, 0);
      hinge.add(leaf);
      hinge.add(box(0.3, 0.05, 0.05, iron, 0, W - 0.55, 0.06));
      if (p.doorOpen) hinge.rotation.x = -1.85; // trapdoor swung up
      local.add(hinge);
    } else if (p.kind === "glass-floor") {
      const frameM = mat(skin, "beam", W, 0.14);
      B(W, 0.14, 0.1, frameM, 0, W / 2 - 0.07, 0); B(W, 0.14, 0.1, frameM, 0, -W / 2 + 0.07, 0);
      B(0.14, W - 0.28, 0.1, frameM, W / 2 - 0.07, 0, 0); B(0.14, W - 0.28, 0.1, frameM, -W / 2 + 0.07, 0, 0);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.24, W - 0.24), mat(skin, "glass"));
      pane.position.z = 0.01; pane.renderOrder = 4; pane.userData.snapPart = "glass";
      local.add(pane);
      B(W - 0.24, 0.06, 0.05, timber, 0, 0, 0.02);
    } else if (p.kind === "roof-ridge-cap") {
      for (const side of [-1, 1]) {
        const cap = B(W + 0.12, 0.42, 0.07, shingle, 0, side * 0.16, 1.1 + 0.1);
        cap.rotation.x = -side * 0.72;
      }
    } else if (p.kind === "roof-valley") {
      for (const side of [-1, 1]) {
        const cap = B(W + 0.12, 0.42, 0.07, mat(skin, "roofStone", W, 0.42), 0, side * 0.16, 0.32);
        cap.rotation.x = side * 0.72; // inverted pair, the valley channel
      }
    } else if (p.kind === "roof-corner") {
      cone(0.42, 0.55, shingle, W / 2 - 0.1, 0, 1.1 + 0.24, 4);
      B(0.3, 0.3, 0.12, stone, W / 2 - 0.1, 0, 1.08);
    }
  } else { // cell pieces
    local.position.set(x, y, baseZ);
    local.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][p.rot];
    switch (p.kind) {
      case "stairs": {
        const steps = 7;
        for (let i = 0; i < steps; i++) {
          const tz = (i + 1) * H / steps, ty = -W / 2 + (i + 0.5) * W / steps;
          B(W * 0.72, W / steps + 0.03, 0.09, mat(skin, "floor", W * 0.72, 0.24), 0, ty, tz - 0.045);
        }
        for (const px of [-W * 0.38, W * 0.38])
          local.add(limb(V3(px, -W / 2, 0.06), V3(px, W / 2, H - 0.12), 0.055, 0.055, timber));
        break;
      }
      case "spiral-stairs": {
        cyl(0.09, H + 0.5, timber, 0, 0, (H + 0.5) / 2, 7);
        const treads = 10;
        for (let i = 0; i < treads; i++) {
          const a0 = (i / treads) * Math.PI * 2, a1 = ((i + 1.15) / treads) * Math.PI * 2;
          const shape = new THREE.Shape();
          shape.moveTo(0, 0);
          shape.lineTo(Math.cos(a0) * W * 0.46, Math.sin(a0) * W * 0.46);
          shape.lineTo(Math.cos(a1) * W * 0.46, Math.sin(a1) * W * 0.46);
          shape.closePath();
          const tread = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false }),
            mat(skin, "floor", 1, 1));
          tread.position.z = (i + 1) * H / treads - 0.07;
          tread.castShadow = true; tread.receiveShadow = true; local.add(tread);
        }
        break;
      }
      case "ramp": {
        const slopeLen = Math.hypot(W, H);
        const deck = B(W * 0.72, slopeLen, 0.08, plank, 0, 0, H / 2);
        deck.rotation.x = Math.atan2(H, W);
        for (const px of [-W * 0.38, W * 0.38])
          local.add(limb(V3(px, -W / 2, 0.5), V3(px, W / 2, H + 0.35), 0.045, 0.045, timber));
        break;
      }
      case "chimney": {
        B(0.46, 0.46, H * 1.7, brick, 0, 0, H * 0.85);
        B(0.62, 0.62, 0.14, stone, 0, 0, H * 1.7 + 0.07);
        cyl(0.14, 0.34, mat(skin, "foundBrick", 0.9, 0.34), 0, 0, H * 1.7 + 0.3, 8);
        if (ctx?.chimneySmoke) {
          // Smoke only when a hearth stands in the building —
          // a cold chimney draws nothing (spoken in the card).
          for (let i = 0; i < 3; i++) {
            const puff = cone(0.13 + i * 0.07, 0.34, new THREE.MeshStandardMaterial({
              color: "#cfd4de", transparent: true, opacity: 0.32 - i * 0.07, roughness: 1, depthWrite: false }),
              i * 0.09, -i * 0.04, H * 1.7 + 0.62 + i * 0.3, 7);
            puff.userData.snapPart = "chimney-smoke";
          }
        }
        break;
      }
      case "beam-horizontal":
        B(W, 0.2, 0.24, beam, 0, 0, H - 0.12);
        for (const px of [-W / 2 + 0.12, W / 2 - 0.12]) B(0.16, 0.26, 0.3, timber, px, 0, H - 0.36);
        break;
      case "beam-diagonal": {
        const brace = limb(V3(-W / 2 + 0.1, -W / 2 + 0.1, 0.1), V3(W / 2 - 0.1, W / 2 - 0.1, H - 0.1), 0.09, 0.09, beam);
        local.add(brace);
        B(0.24, 0.24, 0.18, timber, -W / 2 + 0.12, -W / 2 + 0.12, 0.09);
        B(0.24, 0.24, 0.18, timber, W / 2 - 0.12, W / 2 - 0.12, H - 0.2);
        break;
      }
      case "watchtower-platform": {
        B(W, W, 0.1, mat(skin, "floor", W, W), 0, 0, H - 0.05);
        for (const [px, py] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
          B(0.14, 0.14, H + 0.85, timber, px * (W / 2 - 0.1), py * (W / 2 - 0.1), (H + 0.85) / 2);
        }
        B(W, 0.06, 0.06, beam, 0, W / 2 - 0.06, H + 0.82);
        B(W, 0.06, 0.06, beam, 0, -W / 2 + 0.06, H + 0.82);
        B(0.06, W, 0.06, beam, W / 2 - 0.06, 0, H + 0.82);
        B(0.06, W, 0.06, beam, -W / 2 + 0.06, 0, H + 0.82);
        break;
      }
    }
  }
  g.add(local);
  return g;
}

export function snapPieceGroup(p: SnapPiece, ctx?: SnapContext): THREE.Group | null {
  let piece: THREE.Group | null = null;
  if (GAP_KINDS.includes(p.kind)) piece = gapPieceGroup(p, ctx);
  else if (p.kind.startsWith("foundation")) piece = foundationGroup(p);
  else if (["wall", "door", "window", "wall-triangle-round", "door-triangle-round", "window-triangle-round",
    "wall-eq-triangle", "door-eq-triangle", "window-eq-triangle"].includes(p.kind)) piece = wallGroup(p);
  else if (["hearth", "attunement-shrine", "awokin-forge", "storage-chest", "mailbox"].includes(p.kind)) piece = furnitureGroup(p);
  else if (p.kind === "steps") piece = stepsGroup(p);
  else if (p.kind === "corbel") piece = corbelGroup(p);
  else if (p.kind === "roof-spire-shingle") piece = spireGroup(p);
  else if (p.kind.startsWith("roof")) piece = roofGroup(p, ctx);
  else if (p.kind === "alchemy-shrine") piece = shrineGroup(p);
  else if (p.kind === "root-tendril") piece = tendrilGroup(p);
  else if (p.kind === "floor") {
    const { x, y } = cellCentre(p.gx, p.gy);
    piece = new THREE.Group();
    // Floor/ceiling slab overlaps the wall thickness on every
    // side, so its underside meets the walls below with no slit.
    const floorSide = mat(p.skin, "beam", CELL_W, 0.15);
    const slab = box(CELL_W + 0.18 * U, CELL_W + 0.18 * U, 0.14 * U,
      [floorSide, floorSide, floorSide, floorSide,
       mat(p.skin, "floor", CELL_W, CELL_W), mat(p.skin, "beam", CELL_W, CELL_W)], x, y,
      hexZ(p.datumEighths / 8) + FOUND_H + p.level * LEVEL_H);
    slab.userData.snapPart = "ceiling";
    piece.add(slab);
  } else if (p.kind === "floor-triangle-round" || p.kind === "floor-eq-triangle") {
    const { x, y } = cellCentre(p.gx, p.gy);
    piece = new THREE.Group();
    const geo = new THREE.ExtrudeGeometry(sectorShape(p.rot), { depth: 0.14 * U, bevelEnabled: false });
    const m = new THREE.Mesh(geo, [mat(p.skin, "floor", 1, 1), mat(p.skin, "beam", 1, 1)]);
    m.position.set(x, y, hexZ(p.datumEighths / 8) + FOUND_H + p.level * LEVEL_H - 0.07 * U);
    m.castShadow = true; m.receiveShadow = true;
    piece.add(m);
  } else if (p.kind === "corner-post-triangle-round") {
    const { x, y } = cellCentre(p.gx, p.gy);
    const [ox, oy] = roundCornerXY(p.rot);
    piece = new THREE.Group();
    const post = box(0.2 * U, 0.2 * U, LEVEL_H, mat(p.skin, "timber", 0.15, LEVEL_H), x + ox, y + oy,
      hexZ(p.datumEighths / 8) + FOUND_H + (p.level - 1) * LEVEL_H + LEVEL_H / 2);
    post.rotation.z = p.rot * Math.PI / 3;
    piece.add(post);
    piece.add(box(0.34 * U, 0.34 * U, 0.16 * U, mat(p.skin, "stone", 0.2, 0.1), x + ox, y + oy,
      hexZ(p.datumEighths / 8) + FOUND_H + (p.level - 1) * LEVEL_H + 0.08 * U));
  } else if (p.kind === "corner-post") {
    const { x, y } = cellCentre(p.gx, p.gy);
    const cx = x + (p.rot === 1 || p.rot === 2 ? CELL_W / 2 : -CELL_W / 2);
    const cy = y + (p.rot === 0 || p.rot === 1 ? CELL_W / 2 : -CELL_W / 2);
    piece = new THREE.Group();
    piece.add(box(0.26 * U, 0.26 * U, LEVEL_H, mat(p.skin, "timber", 0.15, LEVEL_H), cx, cy,
      hexZ(p.datumEighths / 8) + FOUND_H + (p.level - 1) * LEVEL_H + LEVEL_H / 2));
    piece.add(box(0.4 * U, 0.4 * U, 0.18 * U, mat(p.skin, "stone", 0.2, 0.1), cx, cy,
      hexZ(p.datumEighths / 8) + FOUND_H + (p.level - 1) * LEVEL_H + 0.09 * U));
  } else if (p.kind === "nest") {
    const { x, y } = cellCentre(p.gx, p.gy);
    piece = new THREE.Group();
    const nest = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.16, 7, 14),
      mat(p.skin, "root2", 2.6, 1.0));
    nest.position.set(x, y, hexZ(p.datumEighths / 8) + 0.35 + (p.level - 1) * LEVEL_H); nest.castShadow = true;
    piece.add(nest);
  }
  return piece;
}
export function treeGroup(growth: number): THREE.Group {
  const s = 0.18 + 0.5 * growth;
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.14 * s, 1.1 * s, 7),
    mat("mossy-rootbound", "root", 0.5, 0.8));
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
      const tintOne = (src: THREE.Material) => {
        const m = (src as THREE.MeshStandardMaterial).clone();
        if ("color" in m) m.color = new THREE.Color(hex);
        if ("emissive" in m) { m.emissive = new THREE.Color(hex); m.emissiveIntensity = 0.55; }
        m.transparent = true; m.opacity = opacity; m.depthWrite = false;
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(tintOne) : tintOne(o.material);
      o.castShadow = false; o.receiveShadow = false;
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
  const roundKind = kind.endsWith("-triangle-round") || kind === "foundation-drum-round";
  const mkRing = (inner: number, outer: number, thetaStart = 0, thetaLength = Math.PI * 2) => {
    const r = new THREE.Mesh(new THREE.RingGeometry(inner, outer, roundKind ? 6 : 4, 1, thetaStart, thetaLength), ringMat);
    r.rotation.z = roundKind ? 0 : Math.PI / 4;
    r.position.set(x, y, ringZ);
    r.renderOrder = 10;
    g.add(r);
  };
  if (colour === "yellow") {
    for (let k = 0; k < 4; k++) mkRing(CELL_W * (roundKind ? 0.94 : 0.52), CELL_W * (roundKind ? 1.0 : 0.58), k * Math.PI / 2 + 0.18, Math.PI / 2 - 0.36);
  } else if (colour === "blocked") {
    mkRing(CELL_W * (roundKind ? 0.96 : 0.54), CELL_W * (roundKind ? 0.99 : 0.57));
    const slash = new THREE.Mesh(new THREE.BoxGeometry(CELL_W * 1.05, 0.05 * U, 0.02), ringMat);
    slash.rotation.z = Math.PI / 4; slash.position.set(x, y, ringZ); slash.renderOrder = 10; g.add(slash);
  } else {
    mkRing(CELL_W * (roundKind ? 0.94 : 0.52), CELL_W * (roundKind ? 1.0 : 0.58));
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
      const lvl = kind.startsWith("foundation") || kind === "alchemy-shrine" || kind === "root-tendril" || kind === "steps" ? 0 : 1;
      obj = snapPieceGroup(fakePiece(kind, skin, 0, 0, lvl,
        ["wall", "door", "window", ...GAP_EDGE_KINDS].includes(kind) ? 2 : 0, 8),
        { chimneySmoke: kind === "chimney" });
      // No ground scrap under foundation models (Nigel,
      // 2026-12-28): the menu example is the piece itself,
      // textured stone/brick/plank, nothing extra.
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
    if (texPending === 0) thumbCache.set(key, url);
    return url;
  } catch { return ""; }
}
export function buildSnapGroup(state: SnapBuildState | undefined, showStability = false): THREE.Group {
  const g = new THREE.Group();
  if (!state) return g;
  const pieces = [...state.buildings.flatMap((b) => b.pieces), ...state.loosePieces];
  const roofNeighbours = new Set(pieces.filter((p) => p.kind.startsWith("roof") && p.state === "standing")
    .map((p) => `${p.gx},${p.gy},${p.level}`));
  const hearthBuildings = new Set(state.buildings
    .filter((b) => b.pieces.some((q) => q.kind === "hearth" && q.state === "standing"))
    .map((b) => b.id));
  for (const p of pieces) {
    const piece = snapPieceGroup(p, { roofNeighbours,
      chimneySmoke: p.buildingId != null && hearthBuildings.has(p.buildingId) });
    if (!piece) continue;
    piece.userData.snapKind = p.kind; piece.userData.buildingId = p.buildingId; piece.userData.level = p.level;
    if (p.kind.startsWith("foundation")) {
      // Emitted-geometry census: slab thickness and the fill
      // hexes' corner bearings, measured from the vertices.
      const w = window as unknown as Record<string, unknown>;
      piece.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (m.userData.snapPart === "foundation-slab") {
          const bb = new THREE.Box3().setFromObject(m);
          w.__awokinFoundationEdge = bb.max.x - bb.min.x;
          w.__awokinFoundationThickness = bb.max.z - bb.min.z;
        }
        if (m.userData.snapPart === "foundation-fill-hex") {
          m.updateWorldMatrix(true, false);
          const pos = m.geometry.attributes.position, angs: number[] = [];
          const c = new THREE.Vector3().setFromMatrixPosition(m.matrixWorld);
          for (let i = 0; i < pos.count; i++) {
            const v = new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
            if (Math.hypot(v.x - c.x, v.y - c.y) > HEX_EDGE * 0.99)
              angs.push(Math.round(Math.atan2(v.y - c.y, v.x - c.x) * 180 / Math.PI));
          }
          w.__awokinFoundationHexCorners = [...new Set(angs)].sort((a, b) => a - b);
        }
      });
    }
    if (p.state !== "standing") {
      // Ghost order: translucent, rising by carried-in progress.
      piece.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const ghostOne = (src: THREE.Material) => {
            const m = src.clone() as THREE.MeshStandardMaterial;
            m.transparent = true; m.opacity = 0.35 + 0.4 * p.progress;
            return m;
          };
          o.material = Array.isArray(o.material) ? o.material.map(ghostOne) : ghostOne(o.material);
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
        const washOne = (src: THREE.Material) => {
          const m = (src as THREE.MeshStandardMaterial).clone();
          if ("emissive" in m) { m.emissive = new THREE.Color(hex); m.emissiveIntensity = 0.18; }
          return m;
        };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(washOne) : washOne(mesh.material);
      });
    }
    g.add(piece);
  }
  // Emitted-geometry census for ceiling/window form: counts of
  // glass panes, ceilings, gables, fascia, and the measured
  // ceiling-to-cell width deviation (junction gap).
  {
    const census = { glassPanes: 0, glassOpacity: 0, ceilings: 0, gables: 0, fascia: 0, ceilingGapMax: 0, chimneySmoke: 0 };
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const part = mesh.userData.snapPart as string | undefined;
      if (part === "glass") { census.glassPanes++; census.glassOpacity = (mesh.material as THREE.MeshStandardMaterial).opacity; }
      else if (part === "ceiling") {
        census.ceilings++;
        const bb = new THREE.Box3().setFromObject(mesh);
        const w = Math.max(bb.max.x - bb.min.x, bb.max.y - bb.min.y);
        census.ceilingGapMax = Math.max(census.ceilingGapMax, Math.max(0, CELL_W - w));
      }
      else if (part === "gable") census.gables++;
      else if (part === "chimney-smoke") census.chimneySmoke++;
      else if (part === "fascia") census.fascia++;
    });
    (window as unknown as Record<string, unknown>).__awokinSnapCensus = census;
    // Texture + triangle census from emitted geometry: which
    // sets lazy-loaded for what stands, triangles per piece kind.
    const triByKind: Record<string, { tris: number; meshes: number; pieces: number }> = {};
    for (const child of g.children) {
      const kind = child.userData.snapKind as string | undefined;
      if (!kind) continue;
      const row = triByKind[kind] ?? (triByKind[kind] = { tris: 0, meshes: 0, pieces: 0 });
      row.pieces++;
      child.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        row.meshes++;
        const geo = mesh.geometry;
        row.tris += Math.round((geo.index ? geo.index.count : geo.attributes.position.count) / 3);
      });
    }
    (window as unknown as Record<string, unknown>).__awokinSnapTriangles = triByKind;
    (window as unknown as Record<string, unknown>).__awokinTexSets = [...requestedTexSets].sort();
  }
  // Warm interior light per standing building with windows, so
  // the room reads through the glass from outside and the pane
  // carries a subtle glow instead of an opaque cream slab.
  for (const b of state.buildings) {
    const wins = b.pieces.filter((p) => p.kind === "window" && p.state === "standing");
    if (!wins.length) continue;
    const cx = wins.reduce((a, p) => a + cellCentre(p.gx, p.gy).x, 0) / wins.length;
    const cy = wins.reduce((a, p) => a + cellCentre(p.gx, p.gy).y, 0) / wins.length;
    const light = new THREE.PointLight(0xffc37a, 7, 7, 1.8);
    light.position.set(cx, cy, hexZ(wins[0].datumEighths / 8) + FOUND_H + LEVEL_H * 0.62);
    g.add(light);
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
