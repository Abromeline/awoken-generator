// AWOKIN v0.8 3D — THE VOXEL LAND YOU CAN LOOK AT, AND TAP
// (Piece 1, Nigel 2026-12-05). A sibling renderer beside the
// flat homeland: it reads the same served record Territory
// holds (the tiles, the field, the growth rows) and draws it
// as the voxel land of the design of record — fine hex-prism
// matter wearing the pack textures, the growth layer standing
// on it as real things (grass blades, trees with limbs,
// dreamshrooms), the Awokin front-facing flat drawings, the
// Godot way. It stores nothing and reckons nothing: every tap
// walks back through Territory's own door (handleHexTap, by
// way of the onTileTap prop), so a tap here lands on exactly
// the outcome a tap on the flat face lands on.
//
// Performance is part of the piece's proof (the scope's
// warning: the study island's ~220k triangles scale naively
// to ~12M on a real land). The land is built TILE BY TILE,
// each tile drawn at the grain its distance from the camera's
// eye earns — full fine-column grain near, seven broad prisms
// mid-field, one prism per hex far — and the tiles build a
// few at a time across frames so the first frame never waits
// for the whole island. (Smooth-running Build 1, 2026-12-11:
// the old six-hex chunks gathered 60 of Nigel's 69 clean
// tiles behind one brick, and the dirty check that should
// have queued them never saw a brick at all — columns,
// founding, lake level, plane and address were missing from
// it, so the mesh stood stale. Now tileStructKey names
// everything the mesh reads, updateLand regenerates only
// the changed tile and the neighbours the change can reach,
// and only the tiles
// whose emitted matter moved rebuild — one tile for an
// interior brick, that tile and the neighbour it touches
// for a rim brick. A tile build itself is sliced against
// the frame's deadline, columns at a time, so no single
// build blows the frame budget the queue promises.) The
// window handle (window.__v08) reports the scene's true counts and a measured orbit pass
// for the drive.
//
// THE STARFIELD BUILD (Nigel, 2026-12-06), four rulings on
// this face, the first struck 2026-12-15: (1) cursed tiles
// STAND drawn as their multiple small hex columns in
// dark deep blue-green cursed rock (Nigel, 2026-12-15:
// "lets try a dark cursed deep blue green instead of red"),
// selectable so refusals speak — no longer
// invisible ground figures hover over.
// (2) The background is a living, swirling starfield built
// the EVE way: a full-sky nebula backdrop (layered over
// itself at a second scale and drift, the way EVE layers
// its nebula cube maps so the sky is never empty black),
// with star shells at two depths turning at their own
// rates — and the field is kept bright enough that the
// dark invader figures stay readable against it
// everywhere. THE MADE SKY (Nigel, 2026-12-09): the
// backdrop began as a real Hubble photograph, but its
// edges drew seams no darkening could hide ("the seams
// are still visible"), so the photograph RETIRES and the
// nebula is now MADE — generated from the view direction
// itself, seamless by construction, wearing the
// photograph's own greens. See the sky stand-up below.
// (3) The camera does NOT move for
// any of this: the seat's first-sight framing and distance
// are Push 115's own, untouched — only the cursed geometry
// vanishes and the void becomes the sky. (4) The detail
// tiers are re-dealt on the saving, and the boundary is the
// Tender's own graphics setting (voxelDetail.ts): Near is
// Push 115's boundary, Far (the default) deals the fine
// grain across the whole clean island at the default
// distance, and Full stands the tiers down entirely.
// His artwork only: the buildings and growth rows wear the
// same faces the flat face gives them — the stage art for
// the crops, his shrub — and the dreamshrooms stand in the
// voxel-bastion-study's form (his ruling, 2026-12-05,
// re-asked 2026-12-06): glowing white-blue, colours sampled
// from his own dream-shroom art, skinny long stems, a real
// light at each cluster, growing with their served growth.
// The one early-batch file whose provenance is unproven
// (the attunement shrine's) is out of this seat's
// selection, named for his ruling in the build report.
// The enemies wear his art by the homeland's own binding:
// the Fray walks its cycle, the other kinds resolve
// through the shared enemy-art resolver — his live uploads
// first (the seat once fed the resolver the wrong shape
// and silently fell back to the bundled stills forever).

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Awakened, DarkGrowth, DarkMatterView, FieldPlacement, HomelandStrike, LootView, MoonShroom, RuneStanding, Shrub, TerritoryTile, PassiveLife, TelekineticFlight, FallingBrickFlight } from "./api";
import { fallingPoseAt, fallingEndsAt } from "./fallingBrickLaw";
import {
  OBSTACLE_RADIUS_TOWER, OBSTACLE_RADIUS_SAPLING, OBSTACLE_RADIUS_BEACON,
  OBSTACLE_RADIUS_BASTION, BODY_RADIUS_TENDER, BODY_RADIUS_AWOKIN,
  enemyBodyRadius, speciesIgnoresSolids, resolveSegmentOutside,
  worldNormDist, type CollisionObstacle,
} from "./collisionLaw";
import {
  updateLand, tileStructKey, seatTopAt, seatTopNear, tileDeal, hash3, mulberry32, rubbleCubesAt, HEX_HEIGHT, hexZ, TILE_CENTRE_SPACING, cursedShadowFor, type CursedShadowFn,
  LATTICE_S, PATCH_RADIUS, type GenColumn, type GenLand, type GenTile, type Skin,
} from "./voxelGen";
import { loadImage } from "./wakeShared";
import { TENDER_CLASSES, tenderPose, tenderDirOf, type TenderClassId, type TenderDir } from "./tenderArt";
import { buildingImage, dreamWeedStageImage } from "./BuildingMenu";
import { championsHallParts, championsHallCensus, CHAMPIONS_HALL_BASE_FRACTION } from "./championsHall";
import { dreamshroomArray, dreamshroomGrowth, dreamshroomStemOffset, dreamshroomStemRadius, DREAMSHROOM_PROFILE, DREAMSHROOM_RIM, DREAMSHROOM_GILL_RINGS, DREAMSHROOM_HUB_Z_FRAC, type DreamshroomSpec } from "./dreamshroomArray";
import { faceForDrop, orbDiameter } from "./dropFaces";
import { buildCursedRig, makeShadowPool, makeWebPatch, CURSED_MODEL_SCALE, type CursedRig, type CursedSpeciesName } from "./cursedEnemyRigs";
import { detailDistance, getDetailLevel, onDetailChange, setDetailLevel } from "./voxelDetail";
import { beaconShadowCss, purifiedShadowBounds, BEACON_SHADOW_MAX } from "./shadowDarkness";
import { weaponImg, shieldImg, type WeaponKey } from "./weaponArt";
import { MATTER_SHARD_FRAMES } from "./matterShard";
import starfallMeteorSheet from "./assets/effects/starfall-meteor-sheet.png";
import { FX_POOL_3D, FX_BURST, FX_DISSOLVE, FX_METEOR, FX_ORBIT_SHARDS, ELEMENT_FX, burstSpecs, dissolveSpecs, purifySpecs, PURIFY_GLOW, fxAt, orbitShardAt, ringAt, clampFx, faceForElement, type FxSpec, webNodeAt, webLinks, ARC_TRACE_BACK } from "./matterFx";
import type { MovementBuffers } from "./movementStream";
import type { SnapBuildState } from "./api";
import { buildSnapGroup, ghostGroup, snapSignature, championsHallGroup, rotCountFor, CELL as BUILD_CELL, SCALE_B, FOUND_H, LEVEL_H as SNAP_LEVEL_H, GAP_EDGE_KINDS } from "./snapBuild3d";
import { buildGhost, buildHands, onBuildGhost } from "./buildGhost";
import { orderPrediction } from "./orderPrediction";
import shrubArt from "./assets/shrubs/shrub.png";
import { grassFrameAt, GRASS_SEQS } from "./grassFx";
import { BRAMBLE_FRAMES } from "./brambleFx";
import { windLeanDeg, bendDeg, grassThickness, seedMote } from "./rootGrowthFx";
import { bendSpecs, tideOrbRadius, tideWaveDims, type BendElement } from "./elementalBendingFx";
import seedBeaconArt from "./assets/starseed/beacon.png";
import rockColor from "./assets/voxel/rock-color.jpg";
import rockNormal from "./assets/voxel/rock-normalgl.jpg";
import grassColor from "./assets/voxel/grass-color.jpg";
import grassNormal from "./assets/voxel/grass-normalgl.jpg";
import dirtColor from "./assets/voxel/dirt-color.jpg";
import dirtNormal from "./assets/voxel/dirt-normalgl.jpg";
import barkColor from "./assets/voxel/bark-color.jpg";
import barkNormal from "./assets/voxel/bark-normalgl.jpg";
import gravelColor from "./assets/voxel/gravel-color.jpg";
import gravelNormal from "./assets/voxel/gravel-normalgl.jpg";

/* ── textures & matter (the texture study's packs, ambientCG
      CC0, at 512² for the wire; tints are the studies' own
      multipliers, lifting the pack photos back to the
      studies' screen values under the same lights) ─────── */
const PACKS: Record<string, { c: string; n: string }> = {
  rock: { c: rockColor, n: rockNormal },
  grass: { c: grassColor, n: grassNormal },
  dirt: { c: dirtColor, n: dirtNormal },
  bark: { c: barkColor, n: barkNormal },
  gravel: { c: gravelColor, n: gravelNormal },
};
const MATTER: Record<Skin, { pack: string; span: number; tint: [number, number, number] }> = {
  rock: { pack: "rock", span: 3.4, tint: [2.88, 2.69, 2.44] },
  rockFace: { pack: "rock", span: 3.4, tint: [2.69, 2.5, 2.25] },
  rockDark: { pack: "rock", span: 3.4, tint: [2.13, 2.0, 1.81] },
  wetrock: { pack: "rock", span: 3.2, tint: [2.25, 2.19, 2.06] },
  skyrock: { pack: "rock", span: 3.4, tint: [3.0, 3.05, 3.2] },
  // cursed rock: dark deep blue-green over rock (Nigel,
  // 2026-12-15, replacing the red) — mask/glow in deep
  // teal, three shades dealt per small hex column
  crust: { pack: "rock", span: 3.0, tint: [0.10, 0.55, 0.48] },
  crustDark: { pack: "rock", span: 3.0, tint: [0.05, 0.30, 0.27] },
  crustBright: { pack: "rock", span: 3.0, tint: [0.16, 0.82, 0.72] },
  darkgrowth: { pack: "rock", span: 2.6, tint: [0.34, 0.33, 0.4] },
  scree: { pack: "gravel", span: 2.1, tint: [2.13, 2.0, 1.75] },
  pad: { pack: "gravel", span: 2.4, tint: [1.9, 1.86, 1.8] },
  dirt: { pack: "dirt", span: 3.0, tint: [2.5, 2.31, 1.94] },
  clay: { pack: "dirt", span: 3.0, tint: [2.6, 1.62, 1.24] },
  grass: { pack: "grass", span: 2.8, tint: [2.38, 2.38, 2.13] },
};
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const PRISM_R = LATTICE_S / Math.sqrt(3);
/* World-size measures from the 11-across land. The finer
   column division must not shrink the far silhouette,
   the tap mesh, the bastion body, held peaks or shards:
   those keep their exact old world sizes, named here. */
const OLD_LATTICE_S = (1.15 * 7) / 11;
const OLD_PRISM_R = OLD_LATTICE_S / Math.sqrt(3);
const TILE_PRISM_R = OLD_PRISM_R * 5.9;
const MID_PRISM_R = PRISM_R * 5 * (3.05 / 3); // same slight overlap at the new 5-step anchors
const CORNERS: [number, number][] = [];
for (let k = 0; k < 6; k++) {
  const th = (Math.PI / 180) * (30 + 60 * k);
  CORNERS.push([Math.cos(th), Math.sin(th)]);
}

/* ── picking the drawn columns themselves (Nigel,
   2026-12-15: "your fix for unclickable top tiles did not
   work"). The old tap road raycast ONE invisible prism per
   territory, stretched to the tile's tallest column +0.6
   over its whole footprint: a tile with one tower stood as
   an invisible cliff, stealing taps from every low/sand top
   beside and behind it — the selection phased through the
   visible top to the taller ground, exactly as reported.
   The lasso had the same shape of fault: it tested only
   each column's centre, and its occlusion march counted a
   ray within PRISM_R·0.92 of a neighbour's centre as
   blocked — wider than the hex's own apothem, so rays
   passing BESIDE a tall neighbour were refused too.
   Now taps march the ray against the real column mass
   (exact hex footprint, top and bottom faces), and the
   lasso takes a column when any sampled point of its top
   face stands inside the shape and in the eye's sight. */
/** Is (dx,dy) inside the hex cell centred at the origin?
 *  The cell is the Voronoi hex of the lattice: bounded by
 *  the three neighbour bearings at half the spacing. */
function hexCellContains(dx: number, dy: number, scale = 1): boolean {
  const a = (LATTICE_S / 2) * scale;
  return Math.abs(dx) <= a
    && Math.abs(dx / 2 + (Math.sqrt(3) / 2) * dy) <= a
    && Math.abs(-dx / 2 + (Math.sqrt(3) / 2) * dy) <= a;
}
/** The first real column the ray meets, top or side —
 *  marched at a fifth of the lattice spacing (a column is
 *  wider than that in every direction, so no column is
 *  stepped over), then refined to the entry point. */
const _stackCache = new WeakMap<object, Map<string, GenColumn[]>>();
function columnStacks(land: GenLand): Map<string, GenColumn[]> {
  let m = _stackCache.get(land);
  if (!m) {
    m = new Map();
    for (const gt of land.tiles) for (const c of gt.columns) {
      const k = `${c.i},${c.j}`; const a = m.get(k) ?? []; a.push(c); m.set(k, a);
    }
    _stackCache.set(land, m);
  }
  return m;
}
/* ── GHOST RAISE TILES ARE SELECTABLE (Nigel, 2026-12-23:
   "we need to be able to select ghost raise tiles so that
   more ghost tiles can be raised on them"). A phantom
   stack is drawn solid glass, so in Terraform / palette
   hands it must also PICK solid: the ray meets the top
   phantom brick first and names its column, the lasso
   samples the phantom top face, and the selection glass
   wraps the topmost ghost — otherwise a click on a tall
   ghost stack phased through it to the ground behind and
   the next Raise layer could not be ordered on it. The
   served phantom count is the authority; a predicted
   Raise stands one ghost until the land answers. Outside
   the ordering hands phantoms are not drawn, so they do
   not pick either. */
const _phantomCache = new WeakMap<object, Map<string, number>>();
function phantomLayers(tileId: number, i: number, j: number): number {
  const p = _propsRef?.current;
  if (!p || (!p.terraformMode && !p.paletteArmed)) return 0;
  let m = _phantomCache.get(p.tiles);
  if (!m) {
    m = new Map();
    for (const t of p.tiles) for (const c of t.columns ?? [])
      if (c.mark === "raise")
        m.set(`${t.id}:${c.i}:${c.j}`, Math.max(1, Math.min(64, Math.floor(c.phantom ?? 1) || 1)));
    _phantomCache.set(p.tiles, m);
  }
  const key = `${tileId}:${i}:${j}`;
  const served = m.get(key) ?? 0;
  if (served) return served;
  return orderPrediction.marks().some((x) => x.key === key && x.kind === "raise") ? 1 : 0;
}
function phantomTop(c: { tileId: number; i: number; j: number; top: number }): number {
  return c.top + phantomLayers(c.tileId, c.i, c.j);
}
function pickColumn(rt: Runtime, ray: THREE.Raycaster):
  { col: GenColumn; point: THREE.Vector3; distance: number; phantom: number } | null {
  if (!rt.land) return null;
  const o = ray.ray.origin, d = ray.ray.direction;
  const centre = rt.land.centre;
  // 3D bound (2026-12-15, selection still failing): the
  // march is ray length, so bound it by 3D distance to the
  // land's sphere — horizontal distance stopped the march
  // short of far-rim/steep/zoomed-out tops, silently.
  const toCentre = Math.hypot(centre.x - o.x, centre.y - o.y, o.z);
  const reach = rt.land.radius + TILE_PRISM_R * 2 + 24;
  const t0 = Math.max(0, toCentre - reach), t1 = toCentre + reach;
  const step = LATTICE_S * 0.2;
  const solidAt = (t: number): GenColumn | null => {
    const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t;
    const lj = py / (LATTICE_S * (Math.sqrt(3) / 2));
    const li = px / LATTICE_S - lj / 2;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      // every tile at this address (a floater over ground
      // shares i,j — the map holds one, the land holds both)
      for (const c of columnStacks(rt.land!).get(`${Math.round(li) + di},${Math.round(lj) + dj}`) ?? []) {
        if (pz <= hexZ(phantomTop(c)) + 0.001 && pz >= hexZ(c.bottom - 1)
            && hexCellContains(px - c.x, py - c.y))
          return c;
      }
    }
    return null;
  };
  let prev = t0;
  for (let t = t0; t <= t1; t += step) {
    const col = solidAt(t);
    if (col) {
      let lo = prev, hi = t;
      for (let k = 0; k < 18; k++) {
        const mid = (lo + hi) / 2;
        if (solidAt(mid)) hi = mid; else lo = mid;
      }
      const point = new THREE.Vector3(o.x + d.x * hi, o.y + d.y * hi, o.z + d.z * hi);
      const met = solidAt(hi) ?? col;
      // the ray met a ghost brick when it entered above
      // the real column's top — that meeting names the
      // column for the next Raise layer on its stack
      const phantom = point.z > hexZ(met.top) + 0.001
        ? phantomLayers(met.tileId, met.i, met.j) : 0;
      return { col: met, point, distance: hi, phantom };
    }
    prev = t;
  }
  return null;
}

/* ── merged-geometry buckets (ported from the studies) ──── */
class Bucket {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = []; v = 0;
  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, r: number, g: number, b: number) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.uv.push(u, v); this.col.push(r, g, b);
    return this.v++;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }
  build(mat: THREE.Material): THREE.Mesh | null {
    if (!this.v) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    return m;
  }
}

/** One unit prism: top face into topBucket, sides+bottom into
 *  sideBucket (the studies' split, so a grass prism wears dirt
 *  sides). Columns draw at the exact tiling radius on their exact
 *  lattice seats (Nigel, 2026-12-06 — the studies' per-column
 *  seat/radius jitter was ruled out). */
// the lattice direction across each side of the prism
// (side k spans corners k→k+1; its outward normal stands at
// 60+60k degrees, and the lattice dirs land on the same six
// bearings) — the culling table
const SIDE_DIRS = [[0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1], [1, 0]] as const;
/** The cursed shadow (Nigel, 2026-12-16): a per-vertex
 *  colour multiplier over cursed ground, fading to nothing
 *  at the purified edge (voxelGen cursedShadowFor). Baked
 *  into the vertex colours the buckets already carry — no
 *  shadow mesh, no light, no extra draw call, and the
 *  relief still reads through it. The crust's teal emissive
 *  is NOT multiplied: the glow breathes through the shadow. */
const NO_SHADOW: [number, number, number] = [1, 1, 1];
function addPrism(topB: Bucket, sideB: Bucket, cx: number, cy: number, z: number, rad: number, span: number, sideMask = 0b111111, top = true, bottom = true, layerH = HEX_HEIGHT, shadow?: CursedShadowFn, heightFrac = 1) {
  // z counts hex layers; the world top face stands at z·layerH
  // and the foot one layer below — a terrain hex is one EDGE
  // tall (Nigel, 2026-12-10); bastion/held-peak prisms keep
  // their old world layer by passing layerH = 1.
  const zw = z * layerH, zb = (z - heightFrac) * layerH;
  const uOff = hash3(cx * 3.1, cy * 2.3, z) * 3.0, vOff = hash3(cx * 1.7, cy * 4.1, z) * 3.0;
  if (top) {
    const sc = shadow ? shadow(cx, cy) : NO_SHADOW;
    const cen = topB.vert(cx, cy, zw, 0, 0, 1, cx / span + uOff, cy / span + vOff, sc[0], sc[1], sc[2]);
    const ring: number[] = [];
    for (let k = 0; k < 6; k++) {
      const px = cx + CORNERS[k][0] * rad, py = cy + CORNERS[k][1] * rad;
      const sp = shadow ? shadow(px, py) : NO_SHADOW;
      ring.push(topB.vert(px, py, zw, 0, 0, 1, px / span + uOff, py / span + vOff, sp[0], sp[1], sp[2]));
    }
    for (let k = 0; k < 6; k++) topB.tri(cen, ring[k], ring[(k + 1) % 6]);
  }
  const shadeF = [0.94, 0.86, 0.99, 0.94, 0.86, 0.99];
  for (let k = 0; k < 6; k++) {
    if (!(sideMask & (1 << k))) continue;
    const k2 = (k + 1) % 6;
    const ax = cx + CORNERS[k][0] * rad, ay = cy + CORNERS[k][1] * rad;
    const bx = cx + CORNERS[k2][0] * rad, by = cy + CORNERS[k2][1] * rad;
    const mx = (ax + bx) / 2 - cx, my = (ay + by) / 2 - cy, ml = Math.hypot(mx, my) || 1;
    const nx = mx / ml, ny = my / ml;
    // individual hex layers READ (Nigel, 2026-12-10): each
    // cube layer carries its own slight tint and a dark seam
    // at its foot, so a column is a stack of hexes, never one
    // continuous prism
    const f = shadeF[k] * (0.92 + 0.16 * hash3(cx * 5.3, cy * 3.9, z * 1.7));
    const u1 = (ax + ay) / span + uOff, u2 = (bx + by) / span + uOff, vT = zw / span, vB = zb / span;
    const sa = shadow ? shadow(ax, ay) : NO_SHADOW, sb = shadow ? shadow(bx, by) : NO_SHADOW;
    const a1 = sideB.vert(ax, ay, zw, nx, ny, 0, u1, vT, f * sa[0], f * sa[1], f * sa[2]);
    const b1 = sideB.vert(bx, by, zw, nx, ny, 0, u2, vT, f * sb[0], f * sb[1], f * sb[2]);
    const b0 = sideB.vert(bx, by, zb, nx, ny, 0, u2, vB, f * 0.5 * sb[0], f * 0.5 * sb[1], f * 0.5 * sb[2]);
    const a0 = sideB.vert(ax, ay, zb, nx, ny, 0, u1, vB, f * 0.5 * sa[0], f * 0.5 * sa[1], f * 0.5 * sa[2]);
    sideB.quad(a1, b1, b0, a0);
  }
  if (bottom) {
    const scB = shadow ? shadow(cx, cy) : NO_SHADOW;
    const cenB = sideB.vert(cx, cy, zb, 0, 0, -1, cx / span + uOff, cy / span + vOff, 0.7 * scB[0], 0.7 * scB[1], 0.7 * scB[2]);
    const ringB: number[] = [];
    for (let k = 0; k < 6; k++) {
      const px = cx + CORNERS[k][0] * rad, py = cy + CORNERS[k][1] * rad;
      const sp = shadow ? shadow(px, py) : NO_SHADOW;
      ringB.push(sideB.vert(px, py, zb, 0, 0, -1, px / span + uOff, py / span + vOff, 0.7 * sp[0], 0.7 * sp[1], 0.7 * sp[2]));
    }
    for (let k = 0; k < 6; k++) sideB.tri(cenB, ringB[(k + 1) % 6], ringB[k]);
  }
}

/** A prism drawn hex layer by hex layer — the mid and far
 *  grains under the approved underside: the silhouette keeps
 *  the taper's mean depth, and every layer reads with its
 *  own tint and dark foot seam, as at the near grain.
 *  zBot is the bottom FACE; layers stand zBot+1 … zTop. */
function addLayeredPrism(b: Bucket, cx: number, cy: number, zTop: number, zBot: number, rad: number, span: number, topTint: [number, number, number], sideTint: [number, number, number], shadow?: CursedShadowFn) {
  const shadeF = [0.94, 0.86, 0.99, 0.94, 0.86, 0.99];
  for (let z = zTop; z > zBot; z--) {
    const uOff = hash3(cx * 3.1, cy * 2.3, z) * 3.0, vOff = hash3(cx * 1.7, cy * 4.1, z) * 3.0;
    if (z === zTop) {
      const sc = shadow ? shadow(cx, cy) : NO_SHADOW;
      const cen = b.vert(cx, cy, hexZ(z), 0, 0, 1, cx / span + uOff, cy / span + vOff, topTint[0] * sc[0], topTint[1] * sc[1], topTint[2] * sc[2]);
      const ring: number[] = [];
      for (let k = 0; k < 6; k++) {
        const px = cx + CORNERS[k][0] * rad, py = cy + CORNERS[k][1] * rad;
        const sp = shadow ? shadow(px, py) : NO_SHADOW;
        ring.push(b.vert(px, py, hexZ(z), 0, 0, 1, px / span + uOff, py / span + vOff, topTint[0] * sp[0], topTint[1] * sp[1], topTint[2] * sp[2]));
      }
      for (let k = 0; k < 6; k++) b.tri(cen, ring[k], ring[(k + 1) % 6]);
    }
    const layerTint = 0.92 + 0.16 * hash3(cx * 5.3, cy * 3.9, z * 1.7);
    for (let k = 0; k < 6; k++) {
      const k2 = (k + 1) % 6;
      const ax = cx + CORNERS[k][0] * rad, ay = cy + CORNERS[k][1] * rad;
      const bx = cx + CORNERS[k2][0] * rad, by = cy + CORNERS[k2][1] * rad;
      const mx = (ax + bx) / 2 - cx, my = (ay + by) / 2 - cy, ml = Math.hypot(mx, my) || 1;
      const f = shadeF[k] * layerTint;
      const sa = shadow ? shadow(ax, ay) : NO_SHADOW, sb = shadow ? shadow(bx, by) : NO_SHADOW;
      const a1 = b.vert(ax, ay, hexZ(z), mx / ml, my / ml, 0, (ax + ay) / span + uOff, hexZ(z) / span, sideTint[0] * f * sa[0], sideTint[1] * f * sa[1], sideTint[2] * f * sa[2]);
      const b1 = b.vert(bx, by, hexZ(z), mx / ml, my / ml, 0, (bx + by) / span + uOff, hexZ(z) / span, sideTint[0] * f * sb[0], sideTint[1] * f * sb[1], sideTint[2] * f * sb[2]);
      const b0 = b.vert(bx, by, hexZ(z - 1), mx / ml, my / ml, 0, (bx + by) / span + uOff, hexZ(z - 1) / span, sideTint[0] * f * 0.5 * sb[0], sideTint[1] * f * 0.5 * sb[1], sideTint[2] * f * 0.5 * sb[2]);
      const a0 = b.vert(ax, ay, hexZ(z - 1), mx / ml, my / ml, 0, (ax + ay) / span + uOff, hexZ(z - 1) / span, sideTint[0] * f * 0.5 * sa[0], sideTint[1] * f * 0.5 * sa[1], sideTint[2] * f * 0.5 * sa[2]);
      b.quad(a1, b1, b0, a0);
    }
    if (z === zBot + 1) {
      const scB = shadow ? shadow(cx, cy) : NO_SHADOW;
      const cenB = b.vert(cx, cy, hexZ(zBot), 0, 0, -1, cx / span + uOff, cy / span + vOff, sideTint[0] * 0.55 * scB[0], sideTint[1] * 0.55 * scB[1], sideTint[2] * 0.55 * scB[2]);
      const ringB: number[] = [];
      for (let k = 0; k < 6; k++) {
        const px = cx + CORNERS[k][0] * rad, py = cy + CORNERS[k][1] * rad;
        const sp = shadow ? shadow(px, py) : NO_SHADOW;
        ringB.push(b.vert(px, py, hexZ(zBot), 0, 0, -1, px / span + uOff, py / span + vOff, sideTint[0] * 0.55 * sp[0], sideTint[1] * 0.55 * sp[1], sideTint[2] * 0.55 * sp[2]));
      }
      for (let k = 0; k < 6; k++) b.tri(cenB, ringB[(k + 1) % 6], ringB[k]);
    }
  }
}

/* ── geometry merge (the studies' helper) ───────────────── */
function mergeGeoms(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vT = 0, iT = 0;
  for (const g of list) { vT += g.attributes.position.count; iT += g.index ? g.index.count : 0; }
  const pos = new Float32Array(vT * 3), nor = new Float32Array(vT * 3), uv = new Float32Array(vT * 2), col = new Float32Array(vT * 3);
  const idx = new Uint32Array(iT);
  let vo = 0, io = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array as ArrayLike<number>, vo * 3);
    nor.set(g.attributes.normal.array as ArrayLike<number>, vo * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array as ArrayLike<number>, vo * 2);
    if (g.attributes.color) col.set(g.attributes.color.array as ArrayLike<number>, vo * 3);
    else col.fill(1, vo * 3, (vo + g.attributes.position.count) * 3);
    const gi = g.index ? (g.index.array as ArrayLike<number>) : null;
    if (gi) { for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo; io += gi.length; }
    vo += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}
function whiteColors(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3); c.fill(1);
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}


/* Champions Hall GN mesh (Nigel, 2026-12-26): the Blender
   Geometry Nodes hall instanced as real geometry in the 3D
   seat — base diameter 90% of the territory it sits on. */
function buildChampionsHall(x: number, y: number, z: number, seed: number, level: number, buildFrac: number): THREE.Group {
  const baseDiameter = TILE_CENTRE_SPACING * CHAMPIONS_HALL_BASE_FRACTION;
  const solid: THREE.BufferGeometry[] = [], glow: THREE.BufferGeometry[] = [];
  for (const part of championsHallParts(seed, level, buildFrac)) {
    let g: THREE.BufferGeometry;
    const sx = part.sx * baseDiameter, sy = part.sy * baseDiameter, sz = part.sz * baseDiameter;
    if (part.kind === "cyl") { g = new THREE.CylinderGeometry(sx / 2, sx / 2, sz, 14); g.rotateX(Math.PI / 2); }
    else if (part.kind === "cone") { g = new THREE.ConeGeometry(sx / 2, sz, 14); g.rotateX(Math.PI / 2); }
    else if (part.kind === "orb") { g = new THREE.SphereGeometry(sx / 2, 8, 6); }
    else if (part.kind === "prism") { g = new THREE.ConeGeometry(0.72, 1, 4); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI / 4); g.scale(sx, sy, sz); }
    else if (part.kind === "arch") {
      const body = new THREE.BoxGeometry(sx, sy, sz * 0.72); body.translate(0, 0, -sz * 0.14);
      const point = new THREE.ConeGeometry(sx / 2, sz * 0.34, 4); point.rotateX(Math.PI / 2); point.rotateZ(Math.PI / 4);
      point.scale(1, sy / Math.max(sx, 0.001) * 0.72, 1); point.translate(0, 0, sz * 0.36);
      g = mergeGeoms([whiteColors(body), whiteColors(point)]);
    }
    else g = new THREE.BoxGeometry(sx, sy, sz);
    if (part.rotX) g.rotateX(part.rotX);
    if (part.rotY) g.rotateY(part.rotY);
    if (part.rotZ) g.rotateZ(part.rotZ);
    g.translate(x + part.x * baseDiameter, y + part.y * baseDiameter, z + part.z * baseDiameter);
    const col = new THREE.Color(part.color);
    const n = g.attributes.position.count, carr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { carr[i * 3] = col.r; carr[i * 3 + 1] = col.g; carr[i * 3 + 2] = col.b; }
    g.setAttribute("color", new THREE.BufferAttribute(carr, 3));
    (part.emissive ? glow : solid).push(g);
  }
  const grp = new THREE.Group();
  grp.add(new THREE.Mesh(mergeGeoms(solid),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.05, emissive: new THREE.Color("#241c2e"), emissiveIntensity: 0.55 })));
  if (glow.length) grp.add(new THREE.Mesh(mergeGeoms(glow),
    new THREE.MeshBasicMaterial({ vertexColors: true })));
  const hallLight = new THREE.PointLight(0xffb84d, 160, 20, 1.8);
  hallLight.position.set(x, y - baseDiameter * 0.55, z + baseDiameter * 0.55);
  grp.add(hallLight);
  const census = championsHallCensus(seed, level);
  (window as any).__v08ChampionsHall = { ...census, baseDiameter,
    territoryWidth: TILE_CENTRE_SPACING, ratio: baseDiameter / TILE_CENTRE_SPACING, sprite: false };
  return grp;
}

/* ── grass is grass: modelled blade tufts (the studies') ── */
function bladeGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(0.075, 0.62, 1, 2);
  const p = g.attributes.position, colors = new Float32Array(p.count * 3);
  const cBase = new THREE.Color("#223d1a"), cMid = new THREE.Color("#3f6a2b"), cTip = new THREE.Color("#79a855"), tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), y01 = (y + 0.31) / 0.62;
    p.setX(i, p.getX(i) * (1 - y01 * 0.92));
    p.setZ(i, Math.pow(y01, 2) * 0.16);
    p.setY(i, y + 0.31);
    tmp.copy(y01 < 0.5 ? cBase : cMid).lerp(y01 < 0.5 ? cMid : cTip, y01 < 0.5 ? y01 * 2 : (y01 - 0.5) * 2);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}
function tuftGeometry(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  const brng = mulberry32(hashStr("v08-tuft-shape"));
  for (let k = 0; k < 8; k++) {
    const b = bladeGeometry();
    const m = new THREE.Matrix4()
      .makeRotationY(k * (Math.PI / 4) + (brng() - 0.5) * 0.7)
      .multiply(new THREE.Matrix4().makeRotationX(0.14 + brng() * 0.22))
      .multiply(new THREE.Matrix4().makeTranslation((brng() - 0.5) * 0.05, (brng() - 0.5) * 0.05, 0));
    b.applyMatrix4(m);
    blades.push(b);
  }
  const tuft = mergeGeoms(blades);
  tuft.rotateX(Math.PI / 2); // local +Y up -> world +Z up
  return tuft;
}

/* ── a tree is a tree: procedural limbs + leaf-card canopy
      (the living study's grower, carried whole) ────────── */
function leafTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  const g = cv.getContext("2d")!;
  const r = mulberry32(hashStr("v08-leaf-cards"));
  for (let i = 0; i < 130; i++) {
    const cx = 20 + r() * 216, cy = 20 + r() * 216, len = 15 + r() * 17, ang = r() * Math.PI * 2, w = len * 0.42;
    const hue = 100 + r() * 28, li = 15 + r() * 15;
    g.save(); g.translate(cx, cy); g.rotate(ang);
    g.fillStyle = `hsl(${hue},42%,${li}%)`;
    g.beginPath();
    g.moveTo(-len / 2, 0);
    g.quadraticCurveTo(-len * 0.15, -w, len / 2, 0);
    g.quadraticCurveTo(-len * 0.15, w, -len / 2, 0);
    g.fill();
    g.strokeStyle = `hsla(${hue},45%,${li - 9}%,0.8)`; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(-len / 2, 0); g.lineTo(len / 2, 0); g.stroke();
    g.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/* Soft round point sprite (Nigel, 2026-12-26): an
   untextured PointsMaterial renders literal squares —
   the white squares in his Tide-ribbons photo. Every
   Points cloud in the seat carries this radial falloff
   so motes/stars read round, never square. */
let _softDotTex: THREE.Texture | null = null;
function softDotTexture(): THREE.Texture {
  if (_softDotTex) return _softDotTex;
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.4, "rgba(255,255,255,0.85)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  _softDotTex = new THREE.CanvasTexture(cv);
  return _softDotTex;
}
interface TreeOut { bark: THREE.BufferGeometry[]; leaf: THREE.BufferGeometry[] }
function growTree(x: number, y: number, z: number, seed: string, trunkLen: number, trunkRad: number, maxDepth: number, leafScale: number, out: TreeOut, bare = false) {
  const rng = mulberry32(hashStr(seed));
  const tips: THREE.Vector3[] = [];
  function grow(pos: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) {
    const end = pos.clone().addScaledVector(dir, len);
    const geo = new THREE.CylinderGeometry(rad * 0.64, rad, len, 6, 1, true);
    geo.translate(0, len / 2, 0);
    const uvA = geo.attributes.uv;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) * rad * 3.3, uvA.getY(i) * len / 1.9);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    geo.applyQuaternion(quat); geo.translate(pos.x, pos.y, pos.z);
    out.bark.push(whiteColors(geo));
    if (depth >= maxDepth || rad < 0.05) { tips.push(end); return; }
    if (depth >= 2 && rng() < 0.4) tips.push(end.clone());
    const n = depth === 0 ? 3 : rng() < 0.75 ? 2 : 3;
    for (let k = 0; k < n; k++) {
      const rv = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5);
      const axis = new THREE.Vector3().crossVectors(dir, rv);
      if (axis.lengthSq() < 0.1) axis.set(1, 0, 0); else axis.normalize();
      const nd = dir.clone().applyAxisAngle(axis, 0.35 + rng() * 0.3);
      nd.z += depth < 2 ? 0.06 : -0.02; nd.normalize();
      grow(end, nd, len * (0.68 + rng() * 0.1), rad * 0.62, depth + 1);
    }
  }
  grow(new THREE.Vector3(x, y, z), new THREE.Vector3(0.05, 0.03, 1).normalize(), trunkLen, trunkRad, 0);
  if (bare) return; // the bastion's second stage: trunk and limbs only, no leaves (Nigel, 2026-12-05)
  const cards: THREE.BufferGeometry[] = [];
  function card(cx: number, cy: number, cz: number, s: number) {
    for (const yaw of [0, Math.PI / 2]) {
      const p = new THREE.PlaneGeometry(1.3 * s, 1.3 * s);
      p.rotateX(Math.PI / 2);
      const m = new THREE.Matrix4().makeTranslation(cx, cy, cz)
        .multiply(new THREE.Matrix4().makeRotationZ(yaw + rng() * 0.8))
        .multiply(new THREE.Matrix4().makeRotationX((rng() - 0.5) * 0.6));
      p.applyMatrix4(m); cards.push(whiteColors(p));
    }
  }
  let cx = 0, cy = 0, cz = 0;
  for (const t of tips) { cx += t.x; cy += t.y; cz += t.z; }
  if (tips.length) { cx /= tips.length; cy /= tips.length; cz /= tips.length; }
  for (const t of tips) {
    const nC = 1 + (rng() < 0.6 ? 1 : 0);
    for (let k = 0; k < nC; k++) card(t.x + (rng() - 0.5) * 0.9, t.y + (rng() - 0.5) * 0.9, t.z + (rng() - 0.5) * 0.7, leafScale * (0.85 + rng() * 0.4));
  }
  const shellN = Math.round(20 * leafScale);
  for (let k = 0; k < shellN; k++) {
    const a = rng() * Math.PI * 2, b = Math.acos(2 * rng() - 1), rr = 0.75 + rng() * 0.45;
    card(cx + Math.sin(b) * Math.cos(a) * 2.1 * leafScale * rr, cy + Math.sin(b) * Math.sin(a) * 2.1 * leafScale * rr, cz + Math.cos(b) * 1.35 * leafScale * rr, leafScale * (0.9 + rng() * 0.35));
  }
  out.leaf.push(...cards);
}

/* ── HIS ARTWORK ONLY (Nigel, 2026-12-06): the seat wears
      the faces the flat face gives his drawn things — never
      a dreamed stand-in. The crops wear their growth stage
      art through the flat face's own stage functions; the
      dreamshrooms stand in the study's glowing form below,
      their colours sampled from his dream-shroom art. One
      file is OUT of this seat's selection: the attunement
      shrine's face (assets/buildings/attunement-shrine.png)
      is an early-batch file whose provenance no record
      proves is his — the seat draws no billboard for that
      building until he rules on it (the flat face, which
      shares the file, is untouched). ──── */

/** One dreamshroom from Nigel's Blender model (2026-12-25):
 *  cap lathe on the measured profile, pointed rim, ONE stem
 *  meeting the CENTRE of the cap underside, radii proportional
 *  to stem height (dreamshroomArray law). */
function growShroom(x: number, y: number, z: number, s: DreamshroomSpec, stems: THREE.BufferGeometry[], caps: THREE.BufferGeometry[], gills: THREE.BufferGeometry[]) {
  const seg = 24, pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  const topZ = s.stemHeight;
  for (const [r, h] of [DREAMSHROOM_RIM, ...DREAMSHROOM_PROFILE.slice(4)] as [number, number][]) { // cap top + rim ring; gill outer ring IS this rim ring (exact alignment)
    for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const rr = r * s.capRadius * (1 + 0.16 * Math.pow(Math.max(0, ca), 3)) * (1 - 0.05 * Math.max(0, -ca));
      const peak = h > 0.15 ? s.capPeak * Math.exp(-(((rr * ca * 1.02 + 0.18 * s.capRadius) ** 2 + (rr * sa * 0.92) ** 2) / (0.16 * s.capRadius * s.capRadius))) : 0;
      pos.push(rr * ca * 1.02, rr * sa * 0.92, topZ + h / 0.37 * s.capHeight + peak - 0.07 * Math.max(0, -ca) * r * s.capRadius);
      const tt = Math.pow(Math.min(1, r), 0.55) * (1 - 0.55 * (h / 0.37)); // white crown core
      const ao = 0.78 + 0.22 * (h / 0.37); col.push((0.45 - tt * 0.45) * ao, ao, ao); // white core -> saturated cyan, never blue-grey
      uv.push(i / seg, h / 0.37);
    }
  }
  for (let j = 0; j < DREAMSHROOM_PROFILE.length - 4; j++)
    for (let i = 0; i < seg; i++) {
      const a = j * seg + i, b = j * seg + (i + 1) % seg;
      idx.push(a, b, b + seg, a, b + seg, a + seg);
    }
  const cap = new THREE.BufferGeometry();
  cap.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  cap.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  cap.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  cap.setIndex(idx); cap.computeVertexNormals();
  // bioluminescent GILLS: conical underside with real radial
  // blade fins hanging below the cone, bright core to deep edge
  // — true 3D form, never a flat disc (Nigel, 2026-12-25)
  {
    const gp: number[] = [], gc: number[] = [], gu: number[] = [], gi: number[] = [];
    const blades = 40;
    for (const [rf, zf] of DREAMSHROOM_GILL_RINGS) { // outer ring = cap rim ring exactly
      for (let i = 0; i < blades; i++) {
        const a = i / blades * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const rr = rf * s.capRadius * (1 + 0.16 * Math.pow(Math.max(0, ca), 3)) * (1 - 0.05 * Math.max(0, -ca));
        const fin = i % 2 === 0 && rf > 0.1 && rf < 0.9;
        gp.push(rr * ca * 1.02, rr * sa * 0.92,
          topZ + zf * s.capHeight - (fin ? s.capHeight * 0.20 : 0) - 0.07 * Math.max(0, -ca) * rf * s.capRadius);
        const bright = (i % 2 ? 0.5 : 1) * s.gillGlow;
        gc.push(0, bright, bright);
        gu.push(rf, i / blades);
      }
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < blades; i++) {
      const a = j * blades + i, b = j * blades + (i + 1) % blades;
      gi.push(a, a + blades, b + blades, a, b + blades, b);
    }
    const gill = new THREE.BufferGeometry();
    gill.setAttribute("position", new THREE.Float32BufferAttribute(gp, 3));
    gill.setAttribute("color", new THREE.Float32BufferAttribute(gc, 3));
    gill.setAttribute("uv", new THREE.Float32BufferAttribute(gu, 2));
    gill.setIndex(gi); gill.computeVertexNormals();
    gill.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z + topZ + s.capHeight * DREAMSHROOM_HUB_Z_FRAC)
      .multiply(new THREE.Matrix4().makeRotationZ(s.yaw))
      .multiply(new THREE.Matrix4().makeRotationY(s.tilt))
      .multiply(new THREE.Matrix4().makeTranslation(0, 0, -(topZ + s.capHeight * DREAMSHROOM_HUB_Z_FRAC)))); // tilt pivots at attachment hub: cap centred on stem
    gills.push(gill);
  }
  // stem: rings along a real CURVE (Nigel, 2026-12-25), top
  // centre under cap -> bowed middle -> BULB at the bottom,
  // shared dreamshroomArray law with the flat face.
  const rings = 16, spos: number[] = [], scol: number[] = [], suv: number[] = [], sidx: number[] = [];
  for (let j = 0; j <= rings; j++) {
    const f = j / rings; // 0 top, 1 base
    const off = dreamshroomStemOffset(s, f);
    const cx = Math.cos(s.curveDir) * off, cy = Math.sin(s.curveDir) * off;
    const cz = (topZ + s.capHeight * DREAMSHROOM_HUB_Z_FRAC) * (1 - f); // stem top embeds to attachment hub
    const rad = dreamshroomStemRadius(s, f);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      spos.push(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, cz);
      const sao = f < 0.18 ? 0.55 + f * 2.2 : f > 0.82 ? 1 - (f - 0.82) * 1.9 : 1; scol.push(0.28 * sao, sao, sao); suv.push(i / 10, f); // AO cap shadow + bulb ground
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < 10; i++) {
    const a = j * 10 + i, b = j * 10 + (i + 1) % 10;
    sidx.push(a, b, b + 10, a, b + 10, a + 10);
  }
  const stem = new THREE.BufferGeometry();
  stem.setAttribute("position", new THREE.Float32BufferAttribute(spos, 3));
  stem.setAttribute("color", new THREE.Float32BufferAttribute(scol, 3));
  stem.setAttribute("uv", new THREE.Float32BufferAttribute(suv, 2));
  stem.setIndex(sidx); stem.computeVertexNormals();
  const m = new THREE.Matrix4().makeTranslation(x, y, z)
    .multiply(new THREE.Matrix4().makeRotationZ(s.yaw));
  stem.applyMatrix4(m);
  cap.applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z + topZ + s.capHeight * DREAMSHROOM_HUB_Z_FRAC)
    .multiply(new THREE.Matrix4().makeRotationZ(s.yaw))
    .multiply(new THREE.Matrix4().makeRotationY(s.tilt))
    .multiply(new THREE.Matrix4().makeTranslation(0, 0, -(topZ + s.capHeight * DREAMSHROOM_HUB_Z_FRAC)))); // tilt pivots at attachment hub: cap centred on stem
  stems.push(stem); caps.push(cap);
}
function growShroomArray(x: number, y: number, z: number, seed: number, growth: number, baseHeight: number, spread: number, stems: THREE.BufferGeometry[], caps: THREE.BufferGeometry[], gills: THREE.BufferGeometry[]) {
  for (const s of dreamshroomArray(seed, growth, baseHeight))
    growShroom(x + s.dx * spread, y + s.dy * spread, z, s, stems, caps, gills);
}
/** The seat's building face: the flat face's own treatment,
 *  resolved per building row where the flat face resolves it
 *  per row (the crops' stages), and the shared building face
 *  otherwise — minus the one unproven file named above. */
function seatBuildingArt(type: string, row: { status?: string; readyAt?: string | null; lastHarvestAt?: string | null; growHours?: number; buildingType?: string } | undefined): string {
  if (type === "dream-wheat") return ""; // 3D array stands, no 2D billboard
  if (type === "hall-of-champions") return ""; // GN mesh stands, no sprite (Nigel, 2026-12-26)
  if (type === "dream-weed") return dreamWeedStageImage(row ?? { status: "active" });
  if (type === "attunement-shrine") return "";
  if (type === "hall-of-champions") return ""; // composed of build-system snap pieces, no sprite
  return buildingImage(type);
}

/* ══ THE COMPONENT ═══════════════════════════════════════ */
export interface VoxelLand3DProps {
  tiles: TerritoryTile[];
  islandMarches?: { id: number; tileIds: number[]; anchorQ: number; anchorR: number; destQ: number; destR: number }[];
  /** The land's building rows (the same getBuildings record
   *  the flat face draws from — buildings live there, not on
   *  the tile record). The stage fields ride along because
   *  the seat resolves the crops' faces through the flat
   *  face's own stage functions, which read them. */
  snapBuild?: SnapBuildState;
  buildings: { id?: number; tileId: number; buildingType: string; status?: string; readyAt?: string | null; lastHarvestAt?: string | null; growHours?: number; wedge?: number }[];
  placements: FieldPlacement[];
  /** PASSIVE LIVES (step 4): server-stored roads the Awokin
   *  are travelling at their own whim — drawn, never decided
   *  here. z is in hexes; below the crown is under the island. */
  passiveLives?: PassiveLife[];
  /** TELEKINETIC BRICK WORK (Nigel, 2026-12-14): bricks in
   *  the air, moved by mind in clusters orbiting the Tender
   *  as nucleus — server-stored roads, drawn as served. */
  telekineticFlights?: TelekineticFlight[];
  /** FALLING-BRICK GRAVITY (Nigel, 2026-12-15): erosion's
   *  shed bricks as server-measured falls — drawn falling,
   *  tumbling and bouncing; land and telekinesis stay free. */
  fallingBricks?: FallingBrickFlight[];
  /** REMAINDER: dark matter orbiting/coalescing and loot
   *  lying where it fell — server rows, drawn as served. */
  darkMatter?: DarkMatterView[];
  lootWaiting?: LootView[];
  tenderItems: Awakened[];
  assets: { sourceId: string; name: string; imageUrl: string; category: string }[];
  moonShrooms: MoonShroom[];
  shrubs: Shrub[];
  runes: RuneStanding[];
  darkGrowth: DarkGrowth;
  wanderers: { id: number; tileId: number; kind: string; posQ: number; posR: number; buriedUntil?: number;
    species?: string | null; sizeClass?: number; mode?: string; modeUntil?: number }[];
  /** THE MOTH'S WEB patches + bastion dim (Nigel, 2026-12-16). */
  webPatches?: { id: number; q: number; r: number; radius: number; expiresAt: number }[];
  bastionDim?: number;
  /** CUT AND LEVITATE (2026-12-06): the peaks held aloft on
   *  this land, as getTerritory serves them — drawn hovering
   *  above their holders, following at the float law's terms. */
  levitations?: { id: number; awakenedId: number; holderTileId: number; sourceTileId: number; hexWorths: number; element: string; cutAt: number }[];
  /** The freshest landed peak's flight, served briefly —
   *  flown once as a body, shattered where it lands. */
  peakFlight?: { id: number; fromTileId: number; toTileId: number; at: number; hexWorths: number; kind: "throw" | "fall" } | null;
  tenderStand: { tileId: number; classKey: string; weaponKey?: string | null } | null;
  seeds: { tileId: number; stage: string; state: string; level?: number; fedEnergy?: number }[];
  /** THE BEACON'S SWITCH STATE (Nigel, 2026-12-06 — the
   *  beacon's light missing from the 3D world): whether the
   *  lighthouse — the first seed's light — stands lit by the
   *  Tender's hand, from the same battle view the seat's
   *  beacon switch reads. The land draws the beacon's light
   *  from this and from the first seed tile's own served
   *  light level (the server's reckoning, which also holds
   *  the light lit while the Tender is away): lit, the
   *  beacon throws a real light over its land; doused and
   *  present, the faint glow the server serves, and no more. */
  lighthouseLit: boolean;
  /** The day's weather, as the server reigns it. */
  mood: { mood: string; description: string; endsAt: string } | null;
  /** The fresh served strikes — the projectile feed. */
  strikes: HomelandStrike[];
  worldEvents?: { id: number; kind: string; tileId: number; q: number; r: number; at: number; burst?: number; colour?: string }[];
  /** Landed bending effects, served (Nigel, 2026-12-24). */
  bendWork?: { id: number; element: string; awakenedId: number; kind: "whim" | "defend";
    q: number; r: number; tileId: number; columns: { i: number; j: number }[]; laid: number; at: number }[];
  starHexes?: { tileId: number; q: number; r: number }[];
  /** WATER (Nigel, 2026-12-22): served cells/rain/falls. */
  water?: { cells: { i: number; j: number; tileId: number; level: number; source: boolean; lake: boolean; ground: number; purified?: boolean }[]; purifiedHits?: { id: number; at: number; wandererId: number | string; kind: string; i: number; j: number; q: number; r: number; dmg: number; felled: boolean }[]; rain: { tileId: number; raining: boolean; q: number; r: number; columns?: { i: number; j: number }[] }[]; falls: { id: number; i: number; j: number; tileId: number; at: number; edge: boolean }[]; moisture?: { tileId: number; avg: number }[]; bending?: { id: number; kind: "orb" | "wave"; awakenedId: number; fromQ: number; fromR: number; poolQ: number; poolR: number; toQ: number; toR: number; volume: number; cells: number; size: number; at: number }[]; emitters?: { i: number; j: number; tileId: number; kind: "spring" | "waterlogged" | "outlet"; dir: number }[]; passiveTide?: { bodies: number; pointsPerHour: number } };
  weaponStrikes: { tileId: number; at: number; felled: boolean }[];
  /** A tap on a fielded Awokin's tile, with the tap's client
   *  point — Territory opens the Awokin's own orders wheel
   *  there, exactly as a click on its figure does at home. */
  /** The land is STANDING: the whole-land build queue has
   *  drained and a frame of the standing land has rendered.
   *  Fired once per whole-land build (the first standing, and
   *  again if the land is ever rebuilt whole). The loading
   *  curtain in the seat is paced by THIS — the seat's own
   *  readiness — never by the flat face's art pipeline (the
   *  stall of 2026-12-06: the curtain waited on the flat
   *  face's mix-layer priming while the voxel build held the
   *  main thread, and the priming's callbacks queued behind
   *  the very load the curtain covered). */
  onLandStanding?: () => void;
  /** The tap point rides along (fractional axial + the tapped
   *  tiny column, when the ground point names one of the tile's
   *  own) for Attune at column grain (Amendment 24). */
  onFigureTap: (tile: TerritoryTile, clientX: number, clientY: number, tap?: { q: number; r: number; colI?: number; colJ?: number }, awakenedId?: number) => void;
  /** THE 3D MOUSE LAW (Nigel, 2026-12-10): the choosing and
   *  the armed March, read down from Territory so this face
   *  can draw the band, the line with its blips and the gold
   *  rings — and the raw gestures, spoken back up. Territory
   *  keeps every reckoning (the wheel, the march verbs, the
   *  refusals); this face only names what the hand did. */
  selectedIds?: number[];
  /** SUMMON COMPANY WAITS FOR A TARGET (Nigel, 2026-12-27):
   *  while armed, the ghost ring rides the pointer over the
   *  ground — green where the company can muster, red with
   *  a cross where the ground cannot hold a summoning. The
   *  tap itself is Territory's, through onTileTap as ever. */
  summonCompanyArmed?: boolean;
  pendingMarchIds?: number[] | null;
  /** Retired 2026-12-26 (left chooses, right orders):
   *  kept in the shape so the seat's wiring stands; the
   *  left hand never orders now. */
  marchDefaultIds?: number[] | null;
  onMarchFreehand?: (pts: { q: number; r: number }[]) => void;
  onBandSelect?: (ids: number[], clientX: number, clientY: number) => void;
  onRightClickGround?: (clientX: number, clientY: number, axial: { q: number; r: number }) => void;
  onMarchLine?: (a: { q: number; r: number }, b: { q: number; r: number }) => void;
  /** TERRAFORM (Nigel, 2026-12-10): while the mode stands,
   *  the left hand / finger chooses COLUMNS (hex = 1 block,
   *  column = all its hex blocks): a tap names one column
   *  with its Shift/Ctrl modifiers, and a drag FREE-DRAWS A
   *  LASSO round the hex tops (14:44 — no square; organic
   *  shapes, pieces of several territories at once).
   *  Territory keeps the selection and every reckoning;
   *  marks ride the tiles' served columns and are drawn
   *  here. Touch: in the mode a one-finger drag draws the
   *  lasso (two fingers still pinch/pan); out of the mode
   *  panning is untouched. Keeper reading, flagged. */
  terraformMode?: boolean;
  terraformSelection?: string[];
  /** TENDER TERRAFORM (Nigel, 2026-12-15): armed from the
   *  zodiac wheel's Ability branch — hold a point, bricks
   *  pull out and orbit it; release, they fall. Territory
   *  owns the server calls; this face owns the gesture and
   *  draws the held bricks orbiting the pointer point. */
  tenderTerraformArmed?: boolean;
  onTenderTerraformLift?: (i: number, j: number) => Promise<{ id: number; element: string; i: number; j: number; top: number }[]>;
  onTenderTerraformDrop?: (brickIds: number[], i: number, j: number) => Promise<FallingBrickFlight[]>;
  /** THE LINE (Nigel, 2026-12-15): while bricks are held, a
   *  right-drag draws the line they stand evenly across —
   *  settle on the drawn hexes, or thrown shotgun-fashion
   *  where the line runs through air/outside territory. */
  onTenderTerraformLine?: (brickIds: number[], points: { i: number; j: number }[]) => Promise<FallingBrickFlight[]>;
  onTerraformTap?: (tile: TerritoryTile, tap: { q: number; r: number; colI?: number; colJ?: number }, mods: { shift: boolean; ctrl: boolean }) => void;
  /** BUILD PALETTE (Nigel, 2026-12-18): the palette held in
   *  the hand. While a tool is in hand the left hand /
   *  finger PAINTS columns with the brush (radius in
   *  columns, Keeper measure) instead of choosing; the
   *  painted columns are spoken up whole on release and
   *  Territory lays the orders. Two fingers still pinch
   *  and pan; the middle hand still orbits. */
  paletteArmed?: boolean;
  paletteBrush?: number;
  onPalettePaint?: (cols: { tileId: number; i: number; j: number }[]) => void;
  onTerraformLasso?: (cols: { tileId: number; i: number; j: number }[], mods: { shift: boolean; ctrl: boolean }, refused?: string[]) => void;
  /** The compass's road to this camera (Territory's buttons). */
  cameraCtlRef?: { current: ((act: string) => void) | null };
  /** WASD walks the Tender (Nigel, 2026-12-11): this face
   *  reads the keys and the camera's azimuth, and writes the
   *  stride direction in Territory's screen reckoning here;
   *  Territory's stride engine walks the body, collides, and
   *  reports the anchor sequenced, exactly as on the flat
   *  face. Null at rest. */
  tenderStrideRef?: { current: { x: number; y: number } | null };
  /** THE BODY ITSELF (Nigel, 2026-12-17): Territory's stride
   *  engine publishes the Tender body's true fractional axial
   *  place every tick. The 3D figure stands THERE — not on
   *  the server's stand tile, which only changes after a
   *  whole-tile crossing and a snapshot, and never changes
   *  at all when the crossing refuses (his stand is ringed
   *  by height 4-6 and cursed neighbours, so W/A refused
   *  half a tile out and the figure read as WASD-dead). */
  tenderBodyRef?: { current: { q: number; r: number; walking: boolean; dir: TenderDir; jh: number } | null };
  /** CONTINUOUS MOVEMENT (Nigel, 2026-12-18): the 10 Hz
   *  delta stream's interpolation buffers. Remote figures
   *  are drawn from the buffer (~120 ms behind, lerped);
   *  a snapshot arrival updates records (carried brick,
   *  phase, membership) but never re-seats a figure the
   *  stream is carrying. Stale/absent stream = the old
   *  snapshot roads, whole. */
  movementRef?: { current: MovementBuffers };
  /** Mobile joystick screen vector (x right, y down), read
   *  camera-relative alongside WASD (Nigel, 2026-12-15). */
  tenderJoystickRef?: { current: { x: number; y: number } | null };
  /** A tap on the Tender's own tile — his wheel blooms at
   *  the point, as it does at home. */
  onTenderTap: (tile: TerritoryTile, clientX: number, clientY: number, tap?: { q: number; r: number; colI?: number; colJ?: number }) => void;
  onTileTap: (tile: TerritoryTile, pt: { q: number; r: number; colI?: number; colJ?: number }) => void;
  onEmptyTap: () => void;
}

interface Glide {
  spr: THREE.Sprite;
  /** wanderers only: the dark kind this glide carries, and
   *  the face (texture URL) it currently wears — the Fray's
   *  face changes with its walking cycle, and any kind's
   *  face changes when his live art does. */
  kind: string;
  faceUrl: string;
  curQ: number; curR: number; tgtQ: number; tgtR: number;
  /** tiles per second, in the figure's own pace */
  speed: number;
  /** wanderers only: how fast their rendered height may climb
   *  (world units per second) — each kind climbs as its type
   *  allows; Awokin float and ride the surface outright */
  climb: number;
  dispZ: number | null;
  floater: boolean;
  /** wanderers only (Cut and Levitate, 2026-12-06): buried
   *  under a thrown peak's rubble until this moment — the
   *  figure sinks into the ground and does not travel. */
  buriedUntil: number;
  /** passive lives: world z the figure is travelling at
   *  (under the island on the dive/under/rise legs), and
   *  the one hex it carries, drawn beside it. */
  lifeZ: number | null;
  /** the stored road itself, reckoned per frame — never a
   *  target chased between ticks (the stutter, 2026-12-10) */
  lifeRoad: { fromQ: number; fromR: number; fromZ: number; viaQ: number | null; viaR: number | null; viaZ: number | null; waypoints?: { q: number; r: number; z: number }[] | null; toQ: number; toR: number; toZ: number; startedAt: number; endsAt: number } | null;
  /** passive lives: the leg's phase, and how far the figure
   *  hangs below its road point (0 upright, 1 top-anchored
   *  under the island — carrier collision, Nigel 2026-12-14:
   *  a bottom-anchored sprite under the island extends its
   *  whole 4.2-world body UP through the terrain) */
  lifePhase: string | null;
  hangBelow: number;
  /** brick-collision deflection, world units, eased */
  collideOff?: { x: number; y: number };
  carriedMesh: THREE.Group | null;
  carriedSkin: string;
  species?: string | null;
  sizeClass?: number;
  tenderClass?: TenderClassId;
  tenderDir?: TenderDir;
  strideAccum?: number;
  velEase?: number;
}
interface Flight {
  spr: THREE.Sprite;
  fx: number; fy: number; fz: number; tx: number; ty: number; tz: number;
  t: number; dur: number;
  /** MATTER EFFECTS (2026-12-21): the cluster around the
   *  core — orbiting shards, shed trail, impact burst,
   *  death dissolve when the blow felled its mark. */
  tint: string; seed: number; felled: boolean; hit: boolean; meteor: boolean;
  /** BLUEPRINT EFFECTS: graphed trail/burst measures. */
  trail: number; burst: number | null;
  orbit: THREE.Sprite[]; shedAcc: number;
  /** Nigel corrections: web = glowing lines, meteor = hex brick mesh, arc afterimages */
  kind: string; hexMesh: THREE.Mesh | null; webLines: THREE.LineSegments | null;
  trace: THREE.Sprite[];
}
interface FxParticle { spec: FxSpec; x: number; y: number; z: number; floor: number; color: THREE.Color; t0: number; unit: number }
interface FxRing { mesh: THREE.Mesh; t0: number; maxR: number; life: number }
/** A peak in the air (Cut and Levitate, 2026-12-06): a held
 *  rock hovering over its holder, or a landed peak's flight —
 *  the rock body flown along its arc, then its shatter: hex-
 *  prism shards bursting, falling, and settling to rest on
 *  the ground the server's hill now stands on (Amendment 22's
 *  contract, drawn by the seat itself — the standalone
 *  shatter module had not landed when this was built). */
interface PeakAnim {
  group: THREE.Group;
  phase: "held" | "flight" | "shatter" | "rest";
  /** held: the Awokin whose glide this rock rides. */
  holderKey: string;
  hexWorths: number;
  fx: number; fy: number; fz: number; tx: number; ty: number; tz: number;
  t: number; dur: number;
  shards: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; rx: number; ry: number; floor: number; settled: boolean }[];
  restUntil: number;
}
/** One tile's mesh build, queued. Tiles build one to a job
 *  (the dirty-column reckoning names the tiles), and a job
 *  in flight carries its half-built buckets in `state` so
 *  the frame loop can stop it at the deadline mid-tile and
 *  resume it next frame — the standing mesh stays up until
 *  the new one is whole and swaps in. */
interface TileBuildJob {
  key: string; tiles: GenTile[]; tier: number; cx: number; cy: number;
  state?: {
    tileIndex: number; colIndex: number;
    buckets: Map<Skin, Bucket>; waterBucket: Bucket;
    tuftXforms: { x: number; y: number; z: number; s: number; rot: number; hue: number }[];
    treeOut: TreeOut; darkTiles: Set<number>;
  };
}
interface Runtime {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  worldGroup: THREE.Group;
  figureGroup: THREE.Group;
  stillGroup: THREE.Group;
  buildGhostGroup: THREE.Group;
  buildGhostSig: string;
  flightGroup: THREE.Group;
  /** CUT AND LEVITATE: the peaks' own group — held rocks,
   *  flights and shatters live here, apart from the figures
   *  and the projectile sprites. */
  rockGroup: THREE.Group;
  peaks: Map<number, PeakAnim>;
  /** The landed flights already flown, by rock id — a flight
   *  is flown once, never re-flown on the next snapshot. */
  flownPeaks: Set<number>;
  glides: Map<string, Glide>;
  remainderMeshes: Map<string, THREE.Object3D>;
  /** THE FOUR CURSED-LAND ENEMIES' rigs by wanderer id. */
  cursedRigs: Map<number, { rig: CursedRig; pool: THREE.Mesh; dist: number; lastQ: number; lastR: number; heading: number }>;
  webPatchMeshes: Map<number, THREE.Group>;
  scarMeshes: Map<number, THREE.Mesh>;
  /** telekinetic bricks in the air, by flight id */
  telekineticMeshes: Map<number, { grp: THREE.Group; skin: string; flight: TelekineticFlight; lens: number[]; total: number }>;
  /** TENDER TERRAFORM hold: bricks orbiting the pointer
   *  point (column coords), or falling after release. */
  tenderHold: { bricks: { id: number; grp: THREE.Group; phase: number }[]; i: number; j: number; loosed?: boolean } | null;
  /** THE TENDER'S RUNIC WEAPON in 3D (Nigel, 2026-12-17:
   *  "the tenders weapon is missing from the 3d version"):
   *  it floats at his side like an Awokin of its own (the
   *  choosing's law), shield opposite for sword & shield,
   *  and lunges at the foe the server's weapon referee
   *  struck — drawn from served weaponStrikes, never a
   *  second simulated fight. */
  weapon: { spr: THREE.Sprite; shieldSpr: THREE.Sprite | null; key: string;
    flight: { tx: number; ty: number; tz: number; t: number; dur: number } | null;
    /** THE ARROW'S ARC (Nigel, 2026-12-18: "arrow two
     *  projectiles large not following arch, 50% smaller,
     *  small follows correct replace with 50% smaller
     *  arrow"): ONE arrow, half its former size, flying the
     *  small shard projectile's own arc — straight lerp
     *  with a sin height bump (advanceFlights' law) out to
     *  the foe and back home, tip on the arc's velocity.
     *  The steered homing circuit (Push 174) is gone. */
    arrowFlight: { fx: number; fy: number; fz: number; tx: number; ty: number; tz: number;
      t: number; dur: number; phase: "out" | "home" } | null;
    trail: { x: number; y: number; z: number; t: number }[];
    trailLine: THREE.Line | null;
    queue: { tx: number; ty: number; tz: number }[]; lunges: number } | null;
  /** FALLING-BRICK GRAVITY: bricks falling under gravity
   *  from served flights, by brick+start. Fire-and-forget:
   *  a mesh lives until its own settle ends, whatever the
   *  next snapshot serves. Capped drawn (iPad): past the cap
   *  a shed settles grouped in the land refresh. */
  fallingMeshes: Map<string, { grp: THREE.Group; flight: FallingBrickFlight; axis: THREE.Vector3; offI: number; offJ: number; offZ: number }>;
  ringGroup: THREE.Group;
  rings: Map<number, THREE.Mesh>;
  flights: Flight[];
  /** MATTER EFFECTS: one instanced hex-shard pool + ring
   *  pool for every effect on this face (matterFx.ts). */
  fxMesh: THREE.InstancedMesh;
  /** ELEMENTAL BENDING bodies per Awokin (stone guard
   * bricks / root bramble / fire embers / sky vortex),
   * keyed awakenedId; rebuilt when element/mode/count
   * changes, disposed when bending ends. */
  bendBodies: Map<number, { key: string; group: THREE.Group; bodies: THREE.Object3D[]; lastEmit: number }>;
  webFx: { lines: THREE.LineSegments; t0: number; x: number; y: number; z: number; seed: number }[];
  fxParts: FxParticle[];
  fxRings: FxRing[];
  shardFrameTex: THREE.Texture[];
  purifyPoints: { x: number; y: number; z: number }[];
  lastPurifyFx: number;
  glowLights: THREE.PointLight[];
  walkLight: THREE.PointLight;
  /** The beacon's own light: one dedicated PointLight in
   *  the light box, standing over the first seed's seat —
   *  never counted in the glow registry's cap, so no crowd
   *  of bastions can starve the lighthouse of its light. */
  beaconLight: THREE.PointLight;
  glowMat: THREE.MeshStandardMaterial;
  glowBarkMat: THREE.MeshStandardMaterial;
  /** The dreamshrooms' own lights and materials — the
   *  study's form (see growShroom): the caps wear the
   *  gradient sampled from his art as map AND emissive map,
   *  and each cluster carries a small real light. */
  shroomLights: THREE.PointLight[];
  shroomStemMat: THREE.MeshStandardMaterial;
  shroomCapMat: THREE.MeshStandardMaterial;
  shroomGillMat: THREE.MeshStandardMaterial;
  shardTex: THREE.Texture;
  hemi: THREE.HemisphereLight;
  shadowProxies: Map<THREE.Sprite, THREE.Mesh>;
  shadowSyncAt: number;
  shadowRefreshAt: number;
  rain: THREE.Group | null;
  tileKeys: Map<number, string> | null;
  strikesInit: boolean;
  lastStrikeId: number;
  lastWeaponAt: number;
  hitMesh: THREE.Mesh | null;
  /** Each tile's vertex block in the hit-mesh, by tile id —
   *  a brick move rewrites its own tile's block in place
   *  instead of rebuilding the whole tap mesh. */
  hitTileIndex: Map<number, number>;
  /** The last terrain update's reckoning, for the drive's
   *  census: how many tiles changed, regenerated and
   *  rebuilt, and whether the land dealt whole. */
  lastLandUpdate: { changed: number; regenerated: number; meshDirty: number; dirtyColumns: number; wholeGenerate: boolean; wholeMesh: boolean; ms: number } | null;
  mats: Record<Skin, THREE.MeshStandardMaterial>;
  barkMat: THREE.MeshStandardMaterial;
  leafMat: THREE.MeshStandardMaterial;
  tuftMat: THREE.MeshStandardMaterial;
  tuftGeo: THREE.BufferGeometry;
  waterMat: THREE.MeshStandardMaterial;
  /** The sky: a group that rides on the camera, and the
   *  spin each of its layers turns at (radians a second) —
   *  the layers turning at different rates is what makes
   *  the field swirl rather than slide. */
  skyGroup: THREE.Group;
  skySpin: { obj: THREE.Object3D; rate: number }[];
  /** The made sky's shader materials, whose shared clock
   *  the frame loop advances — the nebula's slow inner
   *  drift rides on it, beside the layers' turning. */
  skyMats: THREE.ShaderMaterial[];
  /** The detail distance the tiers are currently dealt by
   *  (the Tender's graphics setting, voxelDetail.ts). */
  detailDist: number;
  cam: { az: number; el: number; radius: number; tx: number; ty: number; tz: number };
  goal: { az: number; el: number; radius: number; tx: number; ty: number; tz: number };
  /** The drawn land, one group per tile (keyed tile:<id>) —
   *  the per-tile rebuild unit. (Named chunks from the old
   *  span; the drive's census reads the count.) */
  chunks: Map<string, { group: THREE.Group; tier: number }>;
  buildQueue: TileBuildJob[];
  /** Whether onLandStanding has fired for the current
   *  whole-land build (reset when a whole-land build queues). */
  standingFired: boolean;
  /** Drawn tiles in the current land — the standing reckoning:
   *  the land stands when its chunks cover the drawn tiles,
   *  whatever rebuilds still queue behind living change. */
  drawnTileCount: number;
  land: GenLand | null;
  raf: number;
  settleTimer: number;
  disposed: boolean;
}

const TIER_NEAR = 0, TIER_MID = 1, TIER_FAR = 2;
/** Past the detail distance, the mid grain reaches this
 *  much farther before the far grain takes over. The detail
 *  distance itself is the Tender's setting (voxelDetail.ts)
 *  — Push 115 dealt it fixed at 55 with the wide view barred
 *  from the fine grain entirely; the cursed tiles' removal
 *  pays for the re-deal (Nigel, 2026-12-06). */
const MID_REACH = 170;

// Per-tile signature fragments cached on the tile object.
// PURIFY RESPONDS (Nigel, 2026-12-21: rings stood over
// columns that only showed purified once the whole job
// registered): the fragment must carry each column's
// purified flag — tileStructKey always did, but this
// signature gates the terrain effect, so a purify-only
// snapshot changed nothing here and the land never
// rebuilt until the claim flipped the tile's curse.
// itself: an unchanged tile (structural sharing keeps its
// object) never re-stringifies its columns on a snapshot.
const _tileSigCache = new WeakMap<object, string>();
function tileSigFragment(t: any): string {
  let v = _tileSigCache.get(t);
  if (v === undefined) {
    v = `${t.id}:${t.q},${t.r}:${t.cursed}:${t.height ?? ""}:${t.traysSealed ?? ""}:${t.rubbleHeight ?? 0}:${t.element}:${t.building ?? ""}:${t.founding ?? 0}:${t.waterLevel ?? 0}:${t.z ?? 0}:${t.mix ? `${Math.round(t.mix.sky)}/${Math.round(t.mix.stone)}/${Math.round(t.mix.tide)}/${Math.round(t.mix.root)}` : ""}:${t.attuneElement ?? ""}${t.attunePoints == null ? "" : Math.round(t.attunePoints)}:${t.columns ? t.columns.map((c: any) => `${c.i},${c.j}+${c.offset}.${c.eighths ?? 0}/${c.bottom ?? ""}${c.purified ? "p" : ""}`).join(",") : ""}`;
    _tileSigCache.set(t, v);
  }
  return v;
}
const _tileLightCache = new WeakMap<object, string>();
function tileLightFragment(t: any): string {
  let v = _tileLightCache.get(t);
  if (v === undefined) { v = `${t.id}:${t.light ?? ""}`; _tileLightCache.set(t, v); }
  return v;
}
export default function VoxelLand3D(props: VoxelLand3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  // WALK INSIDE (Scale B): eye at Tender height inside a house.
  const walkRef = useRef<{ active: boolean; x: number; y: number; z: number; yaw: number; pitch: number;
    buildingId: number | null; datumEighths: number; savedGoal: { az: number; el: number; radius: number; tx: number; ty: number; tz: number } | null;
    roofSig: string }>({ active: false, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, buildingId: null, datumEighths: 0, savedGoal: null, roofSig: "" });
  const [walkInside, setWalkInside] = useState(false);
  const enterWalkInside = () => {
    const rt = rtRef.current; const p = propsRef.current;
    const doors = (p.snapBuild?.buildings ?? []).flatMap((b) => b.pieces.filter((pc) => ["door", "gate", "double-door"].includes(pc.kind) && pc.state === "standing")
      .map((pc) => ({ pc, buildingId: b.id })));
    if (!rt || !doors.length) return false;
    const tender = rt.glides.get("tender");
    const doorCentre = (pc: typeof doors[0]["pc"]) => {
      const cx = (pc.gx * 3 + 1.5) * LATTICE_S, cy = (pc.gy * 3 + 1.5) * LATTICE_S;
      return { cx, cy, ex: cx + (pc.rot === 1 ? 1.5 * LATTICE_S : pc.rot === 3 ? -1.5 * LATTICE_S : 0),
        ey: cy + (pc.rot === 0 ? 1.5 * LATTICE_S : pc.rot === 2 ? -1.5 * LATTICE_S : 0) };
    };
    doors.sort((a, b) => {
      const da = doorCentre(a.pc), db = doorCentre(b.pc);
      const tx = tender?.spr.position.x ?? 0, ty = tender?.spr.position.y ?? 0;
      return Math.hypot(da.ex - tx, da.ey - ty) - Math.hypot(db.ex - tx, db.ey - ty);
    });
    const { pc, buildingId } = doors[0];
    const { cx, cy } = doorCentre(pc);
    const inward = pc.rot === 0 ? { x: 0, y: -1 } : pc.rot === 1 ? { x: -1, y: 0 } : pc.rot === 2 ? { x: 0, y: 1 } : { x: 1, y: 0 };
    walkRef.current = { active: true, x: cx, y: cy, z: hexZ(pc.datumEighths / 8) + FOUND_H + 1.05,
      yaw: Math.atan2(inward.y, inward.x), pitch: -0.04, buildingId, datumEighths: pc.datumEighths, savedGoal: { ...rt.goal }, roofSig: "" };
    setWalkInside(true);
    (window as unknown as Record<string, unknown>).__v08WalkInside = { active: true, buildingId, at: Date.now() };
    return true;
  };
  const exitWalkInside = () => {
    const rt = rtRef.current; const w = walkRef.current;
    if (rt && w.savedGoal) rt.goal = { ...w.savedGoal };
    w.active = false; w.roofSig = "";
    setWalkInside(false);
    (window as unknown as Record<string, unknown>).__v08WalkInside = { active: false, at: Date.now() };
  };
  const beaconShadowRef = useRef<HTMLDivElement | null>(null);
  const rtRef = useRef<Runtime | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  _propsRef = propsRef;
  const terrainSig = useMemo(() => { (window as any).__v08SigComputes = ((window as any).__v08SigComputes ?? 0) + 1; return props.tiles.map((t) => tileSigFragment(t)).join("|") + `#${props.darkGrowth.root?.tileId ?? ""}:${props.darkGrowth.tendrils.map((x) => x.tileId).join(",")}` + `#${props.buildings.map((b) => `${b.tileId}:${b.buildingType}`).join(",")}`; }, [props.tiles, props.darkGrowth, props.buildings]);
  const figureSig = useMemo(() => [
    props.placements.map((p) => `${p.awakenedId}`).join("|"), // places ride the stream, never this sig (2026-12-18)
    props.wanderers.map((w) => `${w.id}:${w.species ?? ""}:${w.buriedUntil ?? 0}`).join("|"),
    props.tenderStand ? `${props.tenderStand.tileId}:${props.tenderStand.classKey}` : "",
    props.seeds.map((s) => `${s.tileId}:${s.stage}`).join("|"),
    (props.passiveLives ?? []).map((l) => `${l.placementId}:${l.intent}:${l.phase}:${l.carried}:${l.carriedBrickId ?? ""}:${l.startedAt}:${l.endsAt}`).join("|"),
    (props.darkMatter ?? []).map((d) => `${d.id}:${d.state}:${d.bits}:${d.q.toFixed(1)},${d.r.toFixed(1)}`).join("|"),
    (props.lootWaiting ?? []).map((l) => `${l.id}:${l.state}:${l.q.toFixed(2)},${l.r.toFixed(2)}`).join("|"), // position rides the sig: drifting loot must redraw (2026-12-17)
    (props.telekineticFlights ?? []).map((f) => `${f.id}:${f.brickId}:${f.startedAt}:${f.endsAt}`).join("|"),
    (props.fallingBricks ?? []).map((f) => `${f.brickId}:${f.startedAt}`).join("|"),
  ].join("#"), [props.placements, props.wanderers, props.tenderStand, props.seeds, props.passiveLives, props.darkMatter, props.lootWaiting, props.telekineticFlights, props.fallingBricks]);
  const stillSig = useMemo(() => [
    props.buildings.map((b) => `${b.tileId}:${b.buildingType}:${b.buildingType === "dream-wheat" ? Math.round(dreamshroomGrowth(b) * 20) : ""}`).join("|"),
    props.seeds.map((s) => `${s.tileId}:${s.stage}:${s.level ?? ""}:${Math.round((s.fedEnergy ?? 0) / 25)}`).join("|"),
    props.moonShrooms.map((s) => `${s.tileId}:${Math.round(s.growth * 20)}`).join("|"),
    props.shrubs.map((s) => `${s.tileId}:${Math.round(s.growth * 20)}`).join("|"),
    props.runes.map((s) => `${s.tileId}:${Math.round(s.progress * 20)}:${s.complete}`).join("|"),
    props.tiles.filter((t) => t.building).map((t) => `${t.id}:${t.building}`).join("|"),
    // the served light levels ride the stills' record: the
    // beacon's light is set in updateStills, so a snapshot
    // whose only change is the light (a lighting, a dousing,
    // the burn settling) still rebuilds the stills and the
    // light moves with the record, never with a reload
    props.tiles.map((t) => tileLightFragment(t)).join("|"),
  ].join("#"), [props.buildings, props.seeds, props.moonShrooms, props.shrubs, props.runes, props.tiles]);

  /* ── scene stand-up (once) ── */
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.3;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // BASTION LIGHT SHADOWS (Nigel, 2026-12-23): no sun.
    // The bastions are the light sources; the nearest two
    // cast real dark shadows (384 cube maps, iPad budget),
    // the rest glow. See syncBastionShadows.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    // cube maps refresh at 1Hz, not every frame (iPad budget)
    renderer.shadowMap.autoUpdate = false;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    // the fallback colour behind the sky (seen only in the
    // first instant) and the fog's colour both sit in the
    // nebula's own deep register, so the land's far edge
    // fades toward the sky it stands in, not toward black
    scene.background = new THREE.Color(0x0c1f13);
    scene.fog = new THREE.Fog(0x0c1f13, 300, 700);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 1200);
    camera.up.set(0, 0, 1);

    // THE LIGHT BOX, NO SUN (Nigel, 2026-12-23): "worlds
    // with multiple bastions will have multiple light
    // sources but no sun. and the shadow needs to be dark."
    // The directional sun/fill/camera-fill are gone. What
    // remains is a low hemisphere wash — just enough that
    // unlit land and dark figures stay readable — so a
    // shadow cast from a bastion's light reads DARK against
    // the bastion-lit ground around it. The bastion family's
    // own point lights (glow registry + beacon) are the
    // light sources; weather retunes the wash (applyMood).
    const hemi = new THREE.HemisphereLight(0x8fa3c8, 0x1c1712, 0.42);
    scene.add(hemi);
    // The beacon's light (the lighthouse's own): a real
    // PointLight in the box, dark until updateStills stands
    // it over the first seed and sets its strength from the
    // served reckoning — its light falls on the land and
    // the figures around the beacon, not only on the
    // beacon's own glowing form.
    const beaconLight = new THREE.PointLight(0xcfffd4, 0, 36, 1.9);
    scene.add(beaconLight);
    const walkLight = new THREE.PointLight(0xffc37a, 0, 10, 1.7); // hearth-warm interior light while inside
    scene.add(walkLight);

    const texLoader = new THREE.TextureLoader();

    /* ── THE SKY: first a living, swirling NASA starfield
       built the EVE way (Nigel, 2026-12-06) — a full-sky
       nebula backdrop layered over itself at a second scale
       and drift, with stars standing at their own depths in
       front of it, so the sky is never empty black in any
       direction. THE MADE SKY (Nigel, 2026-12-09): the
       backdrop was then one real photograph, NASA's Hubble
       view of the Tarantula Nebula, hue-shifted into the
       Awokin greens — but a photograph dealt on a sphere
       carries its edges with it, and where the edges met
       they drew seams. Darkening the seam sections was
       tried and failed his eye ("the seams are still
       visible"): multiplied streaks are still streaks, and
       each dark band ended in a tonal edge. So the
       photograph RETIRES, and the nebula is now MADE: each
       layer's colour is generated in the fragment shader
       from the view direction itself — fractal value noise
       sampled in direction space. There is no texture, no
       wrap edge, no pole to pinch: seamlessness is
       mathematical, not blended. The palette is the
       photograph's own, sampled off the graded asset
       before it retired (its luminance percentiles, deep
       green-black to pale core), so the made sky wears the
       same family's greens at the same general level —
       Nigel's floor stands: never so dark that the dark
       invader figures vanish against it. Two layers, as
       before: the backdrop, and a finer translucent wash
       turning against it, so the clouds keep their depth
       and the field slowly swirls; the layers' turning is
       joined by a whisper of drift inside the noise
       domain. The group rides on the camera, so the sky is
       a true backdrop — it never moves the world, and the
       world never reaches its edge. Fog never touches the
       sky or the figures. The noise is bounded (five
       octaves at most in the backdrop, three in the wash)
       for the iPads this fullscreen sky must run on.
       THE ENRICHMENT (Nigel, 2026-12-09, over the first
       made sky's proof frames): the made sky as first built
       read too empty and too silky, so it is enriched —
       "ADD A WHOLE LOT MORE STARS, STAR MATTER AND
       GALAXIES TO THIS," and "ALSO ADD IN AREAS OF CADMIUM
       YELLOW AND PRUSSIAN BLUE MIXED THROUGHOUT. IN NEBULA
       FORM." All of it generated, all of it in direction
       space, so the seamlessness stands: three depths of
       cell-hashed stars gathered into clusters; bright
       star-forming knots and sparkle embedded in the
       clouds; fourteen hash-placed galaxies in the deepest
       layer, veiled where the cloud runs thick; and whole
       cloud countries of cadmium yellow and Prussian blue
       dealt by a broad region field, each family ramped
       through the same density as the greens so the gold
       and the deep blue carry the nebula's own filaments —
       mixing toward gold-green and deep teal at their
       borders, the green staying dominant. The additions
       are hashes and one fixed galaxy loop, no new octave
       stacks, so the iPad bound holds.
       MORE BLACK (Nigel, 2026-12-09, liking the blue and
       the yellow): "id like to see more black in there as
       well" — black joins as a fourth family in the region
       field: whole cloud countries of dark-matter nebula
       and deep-space void dealt by their own broad field
       across all three colour families, feathered by the
       cloud's own density at their borders, veiling the
       galaxies and knots behind them and letting only a
       faint glimmer of star dust shine through, as real
       dark nebulae do. The green stays dominant; the black
       is plainly present all the way around the sky.
       BLUE AND YELLOW FORWARD (Nigel, 2026-12-09, after the
       black proofs: "DID WE LOOOSE THE BLUE AND YELLOW
       SECTIONS?" — then his tapped choice, "Bring the blue
       and yellow forward"): the black stays, but it no
       longer swallows the colours. The colour countries are
       dealt at a slightly finer grain so cadmium and
       Prussian come round more often, their thresholds open
       a little, the Prussian ramp carries more blue against
       its green so it reads as blue rather than teal, and
       the black's countries shrink to their true hearts and
       thin where they cross an established cadmium or
       Prussian country — dark nebula still veiling the
       borders, never drinking the whole country down. The
       green stays the dominant family. ──── */
    const skyGroup = new THREE.Group();
    scene.add(skyGroup);
    const skySpin: { obj: THREE.Object3D; rate: number }[] = [];
    const skyMats: THREE.ShaderMaterial[] = [];
    {
      // the photograph's own greens, sampled off the graded
      // Tarantula asset at its luminance percentiles before
      // it retired (sRGB, carried into the shader as linear
      // uniforms): deep green-black depths, an emerald body
      // with a teal shoulder, luminous green, pale cores
      const skyRGB = (r: number, g: number, b: number) =>
        new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
      const SKY_VERT = /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `;
      const SKY_FRAG = /* glsl */ `
        varying vec3 vDir;
        uniform float uTime;
        uniform float uScale;
        uniform vec3 uOffset;
        uniform vec3 uLift;
        uniform float uOpacity;
        uniform float uDensityAlpha;
        uniform int uOctaves;
        uniform int uDetailOctaves;
        uniform float uStarAmt;
        uniform float uGalaxyAmt;
        uniform float uWarpAmt;
        uniform float uWarpSeed;
        uniform vec3 uDeep;
        uniform vec3 uDark;
        uniform vec3 uBody;
        uniform vec3 uTeal;
        uniform vec3 uGlow;
        uniform vec3 uPale;
        uniform vec3 uCadDeep;
        uniform vec3 uCadDark;
        uniform vec3 uCadBody;
        uniform vec3 uCadTeal;
        uniform vec3 uCadGlow;
        uniform vec3 uCadPale;
        uniform vec3 uPruDeep;
        uniform vec3 uPruDark;
        uniform vec3 uPruBody;
        uniform vec3 uPruTeal;
        uniform vec3 uPruGlow;
        uniform vec3 uPruPale;
        uniform vec3 uBlkDeep;
        uniform vec3 uBlkDark;
        uniform vec3 uBlkBody;
        uniform vec3 uBlkTeal;
        uniform vec3 uBlkGlow;
        uniform vec3 uBlkPale;
        float hash13(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.zyx + 31.32);
          return fract((p.x + p.y) * p.z);
        }
        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }
        float vnoise(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), f.x),
                mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
            mix(mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), f.x),
                mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
            f.z);
        }
        float fbm(vec3 p, int octaves) {
          // a fixed rotation between octaves, so the noise
          // never lines up with its own axes
          const mat3 ROT = mat3(
            0.00, 0.80, 0.60,
            -0.80, 0.36, -0.48,
            -0.60, -0.48, 0.64);
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 5; i++) {
            if (i >= octaves) break;
            v += a * vnoise(p);
            p = ROT * p * 2.03 + vec3(11.3, 7.1, 5.7);
            a *= 0.5;
          }
          return v;
        }
        // one family's nebula ramp: the shared density d
        // walked from its depths to its pale cores, so every
        // colour country carries the same filament structure
        vec3 ramp(float d, float core, vec3 deep, vec3 dark, vec3 body, vec3 teal, vec3 glow, vec3 pale) {
          vec3 col = deep;
          col = mix(col, dark, smoothstep(0.05, 0.35, d));
          col = mix(col, body, smoothstep(0.28, 0.58, d));
          col = mix(col, teal, smoothstep(0.48, 0.78, d) * 0.7);
          col = mix(col, glow, core * 0.85);
          col += pale * pow(core, 3.0) * 0.6;
          return col;
        }
        // one depth of stars: a 3D cell hash laid over the
        // direction — each cell holds at most one star at a
        // hashed offset, a pure function of direction, so
        // the field is seamless by construction. keep is
        // the share of cells left empty; the cluster field
        // gathers the stars into drifts and swarms
        vec3 starLayer(vec3 d, float scale, float keep, float size, float bright, float cluster) {
          vec3 p = d * scale;
          vec3 cell = floor(p);
          float h = hash13(cell);
          if (h < keep) return vec3(0.0);
          vec3 c = 0.16 + 0.68 * vec3(hash13(cell + 19.19), hash13(cell + 7.77), hash13(cell + 3.31));
          float dist = length(fract(p) - c);
          float m = pow(clamp(1.0 - dist / size, 0.0, 1.0), 3.0);
          float mag = (h - keep) / max(1.0 - keep, 0.001);
          vec3 tint = mix(vec3(0.82, 0.89, 1.0), vec3(1.0, 0.87, 0.62), hash13(cell + 5.55));
          return tint * (m * bright * (0.30 + 0.70 * mag) * cluster);
        }
        // distant galaxies, hash-placed on the sphere: soft
        // tilted discs, half of them spirals with two arms
        // winding out, each behind the nebula's clouds.
        // Fourteen fixed seats, no two alike, never a pattern
        vec3 galaxyField(vec3 d) {
          vec3 g = vec3(0.0);
          for (int i = 0; i < 14; i++) {
            float fi = float(i) + 1.0;
            float h1 = hash13(vec3(fi * 1.37, 4.2, 9.1));
            float h2 = hash13(vec3(2.9, fi * 2.11, 5.5));
            float h3 = hash13(vec3(7.7, 1.3, fi * 3.71));
            float h4 = hash13(vec3(fi * 0.91, 8.8, 2.2));
            float h5 = hash13(vec3(3.3, fi * 1.73, 6.6));
            float z = h1 * 2.0 - 1.0;
            float th = h2 * 6.2831853;
            float rr = sqrt(max(0.0, 1.0 - z * z));
            vec3 gd = vec3(rr * cos(th), rr * sin(th), z);
            float sig = mix(0.010, 0.038, pow(h3, 2.2));
            float ca = dot(d, gd);
            if (ca < cos(sig * 5.0)) continue;
            vec3 t1 = normalize(cross(gd, abs(gd.z) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0)));
            vec3 t2 = cross(gd, t1);
            vec3 rel = d - gd * ca;
            float lx = dot(rel, t1);
            float ly = dot(rel, t2);
            float rot = h4 * 3.14159265;
            float cr = cos(rot), sr = sin(rot);
            float rx = cr * lx - sr * ly;
            float ry = (sr * lx + cr * ly) / (0.30 + 0.45 * h5);
            float rad = length(vec2(rx, ry));
            float disc = exp(-(rad * rad) / (2.0 * sig * sig));
            float coreG = exp(-(rad * rad) / (2.0 * sig * sig * 0.09));
            float arms = 1.0;
            if (h5 > 0.45) {
              float wind = atan(ry, rx) * 2.0 - rad / sig * 2.6;
              arms = 0.72 + 0.50 * pow(0.5 + 0.5 * cos(wind), 2.0) * smoothstep(0.15, 0.9, rad / sig);
            }
            vec3 tint = mix(vec3(0.80, 0.87, 1.0), vec3(1.0, 0.90, 0.70), fract(h3 * 5.77));
            g += tint * (disc * arms * 0.55 + coreG * 0.80) * mix(0.10, 0.30, h4);
          }
          return g;
        }

        // GRAVITY WELLS (Nigel 2026-12-10 23:55): several
        // slow-moving well centres on the sphere pull the
        // sample direction toward them, each layer at its
        // own depth/rate — distant galaxies pulled hardest,
        // near stars least, nebula between. Pure direction
        // space, seamless by construction.
        vec3 wellPull(vec3 dir, float rate) {
          vec3 pull = vec3(0.0);
          for (int i = 0; i < 5; i++) {
            float fi = float(i) + 1.0 + uWarpSeed * 7.0;
            float t = uTime * rate * (0.010 + 0.004 * fi);
            vec3 well = normalize(vec3(
              sin(t * 0.9 + fi * 2.39), sin(t * 0.7 + fi * 4.11), cos(t * 0.8 + fi * 1.73)));
            float ca = clamp(dot(dir, well), -1.0, 1.0);
            float fall = exp(-(1.0 - ca) * 6.0);
            pull += (well - dir * ca) * fall * (0.5 + 0.5 * sin(fi * 3.7));
          }
          return pull;
        }
        vec3 warpDir(vec3 dir, vec3 pull, float amt) {
          return normalize(dir + pull * amt * uWarpAmt);
        }
        void main() {
          vec3 dir = normalize(vDir);
          // the slow inner drift: the sample domain turns a
          // whisper about the sky's axis and slides a little
          // along itself, so the field evolves as it turns
          float ang = uTime * 0.0035;
          float ca = cos(ang), sa = sin(ang);
          vec3 pull = wellPull(dir, 1.0);
          vec3 dom = warpDir(dir, pull, 0.055);
          dom = vec3(ca * dom.x - sa * dom.y, sa * dom.x + ca * dom.y, dom.z);
          vec3 q = dom * uScale + uOffset + uTime * vec3(0.00035, -0.00022, 0.00028);
          float body = fbm(q, uOctaves);
          float detail = fbm(q * 2.63 + vec3(4.7, 9.1, 2.3), uDetailOctaves);
          // the detail field ridged gives the clouds their
          // lacy filaments; the raw sum is then stretched,
          // because fbm huddles around its mean and the
          // palette's full range — depths to cores — wants
          // the whole of the field, not its middle
          float ridge = 1.0 - abs(2.0 * detail - 1.0);
          float raw = body * 0.66 + detail * 0.34 + ridge * ridge * 0.22 - 0.05;
          float d = clamp((raw - 0.28) * 1.85, 0.0, 1.15);
          float core = smoothstep(0.72, 1.0, d);
          // THE COLOUR COUNTRIES (Nigel, 2026-12-09): a low
          // broad field over the direction deals whole cloud
          // regions to three families — the Awokin greens,
          // cadmium yellow, Prussian blue — each ramped
          // through the same density, so the gold and the
          // deep blue are nebula, not tint: gassy regions
          // with the same filaments, mixing toward gold-green
          // where the cadmium meets the green and toward
          // deep teal where the Prussian does; the green
          // stays the sky's dominant family
          float reg = fbm(dom * 1.38 + uOffset * 0.41 + vec3(8.4, 3.2, 6.9), 3);
          float wCad = smoothstep(0.490, 0.625, reg);
          float wPru = 1.0 - smoothstep(0.250, 0.420, reg);
          vec3 col = ramp(d, core, uDeep, uDark, uBody, uTeal, uGlow, uPale);
          col = mix(col, ramp(d, core, uCadDeep, uCadDark, uCadBody, uCadTeal, uCadGlow, uCadPale), wCad * 0.92);
          col = mix(col, ramp(d, core, uPruDeep, uPruDark, uPruBody, uPruTeal, uPruGlow, uPruPale), wPru * 0.95);
          // BLACK (Nigel, 2026-12-09, liking the blue and
          // the yellow: "id like to see more black in there
          // as well"): a fourth family, dealt by its OWN
          // broad field at a slightly finer grain, so black
          // countries fall across all three colour families
          // mixed throughout the sky — and a second, finer
          // field lays smaller dark wisps between the
          // countries, so some black stands in every view.
          // The black is nebula,
          // not a hole: the same density ramp walked through
          // near-black stops, so its clouds keep the
          // filament structure at their edges, and its
          // weight is feathered by the density itself — a
          // black country is only as dark as its cloud is
          // thick, and thins out into the coloured cloud at
          // its borders. Inside the black the deeper layers
          // are veiled, as a real dark nebula veils what
          // stands behind it: the galaxies and the bright
          // knots nearly go out, and only a faint glimmer
          // of star dust still shines through
          float regB = fbm(dom * 1.35 + uOffset * 0.53 + vec3(5.1, 9.7, 2.8), 3);
          float regB2 = fbm(dom * 3.1 + uOffset * 0.37 + vec3(9.3, 2.6, 7.4), 3);
          float wBlk = max(smoothstep(0.415, 0.525, regB), smoothstep(0.445, 0.555, regB2) * 0.60) * (0.45 + 0.55 * smoothstep(0.04, 0.50, d));
          // ...and the black thins where it crosses an
          // established cadmium or Prussian country (Nigel,
          // 2026-12-09: "Bring the blue and yellow forward"):
          // it still veils their borders and stands at full
          // strength over the greens, but a colour country's
          // heart is never drunk down to void
          wBlk *= 1.0 - 0.68 * max(wCad, wPru);
          col = mix(col, ramp(d, core, uBlkDeep, uBlkDark, uBlkBody, uBlkTeal, uBlkGlow, uBlkPale), wBlk * 0.70);
          // STAR MATTER (Nigel, 2026-12-09): bright knots of
          // star-forming gas riding the filament ridges, and
          // a fine sparkle of young stars embedded in the
          // clouds where they run thick enough to hold them
          float knots = smoothstep(0.76, 0.97, ridge) * smoothstep(0.42, 0.85, d);
          col += mix(uPale, vec3(1.0, 0.83, 0.50), 0.45) * knots * 0.5 * (1.0 - 0.85 * wBlk);
          float spark = vnoise(q * 6.5 + vec3(1.7, 8.4, 3.9));
          col += vec3(0.92, 0.96, 0.86) * pow(spark, 6.0) * smoothstep(0.30, 0.80, d) * 0.85 * (1.0 - 0.85 * wBlk);
          // GALAXIES (Nigel, 2026-12-09): the deepest layer —
          // they shine through where the cloud runs thin and
          // are veiled where it runs thick
          float cover = smoothstep(0.10, 0.72, d);
          col += galaxyField(warpDir(dom, wellPull(dom, 0.6), 0.10)) * (1.0 - 0.68 * cover) * (1.0 - 0.90 * wBlk) * uGalaxyAmt;
          // and the black ABSORBS: a dark nebula is a
          // silhouette, not a blend — at a black country's
          // heart even a bright cloud behind it is drunk
          // down to near-black, the colour feathering back
          // in as the weight falls at the borders
          col *= (1.0 - wBlk * 0.86);
          col *= uLift;
          col += vec3(0.010, 0.018, 0.012); // brightness floor: dark invaders stay readable
          // STARS, A WHOLE LOT MORE (Nigel, 2026-12-09):
          // three depths of procedural stars in front of the
          // clouds — a dense faint field, a middling drift,
          // and a sparse bright watch — gathered by a cluster
          // field into swarms, and dimmed a little where the
          // brightest cores burn behind them
          float cluster = 0.55 + 0.90 * fbm(dom * 2.3 + uOffset * 0.7 + vec3(2.2, 5.5, 9.9), 2);
          vec3 stars = vec3(0.0);
          stars += starLayer(warpDir(dom, pull, 0.030), 128.0, 0.60, 0.21, 0.42, cluster);
          stars += starLayer(warpDir(dom, pull, 0.050), 62.0, 0.76, 0.27, 0.85, cluster);
          stars += starLayer(warpDir(dom, pull, 0.075), 29.0, 0.90, 0.36, 1.50, cluster);
          col += stars * uStarAmt * (1.0 - 0.45 * core) * (1.0 - 0.80 * wBlk);
          // a grain of dither, so the dark gradients never
          // band into steps
          col += (hash12(gl_FragCoord.xy) - 0.5) * 0.004;
          float alpha = mix(uOpacity, smoothstep(0.30, 0.90, d) * uOpacity, uDensityAlpha);
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `;
      const skyUniforms = (lift: [number, number, number], scale: number, offset: [number, number, number], opacity: number, densityAlpha: number, octaves: number, detailOctaves: number, starAmt: number, galaxyAmt: number, warpAmt = 1, warpSeed = 0) => ({
        uTime: { value: 0 },
        uScale: { value: scale },
        uOffset: { value: new THREE.Vector3(...offset) },
        uLift: { value: new THREE.Vector3(...lift) },
        uOpacity: { value: opacity },
        uDensityAlpha: { value: densityAlpha },
        uOctaves: { value: octaves },
        uDetailOctaves: { value: detailOctaves },
        uStarAmt: { value: starAmt },
        uGalaxyAmt: { value: galaxyAmt },
        uWarpAmt: { value: warpAmt },
        uWarpSeed: { value: warpSeed },
        uDeep: { value: skyRGB(19, 36, 22) },
        uDark: { value: skyRGB(24, 62, 28) },
        uBody: { value: skyRGB(32, 88, 52) },
        uTeal: { value: skyRGB(40, 94, 80) },
        uGlow: { value: skyRGB(95, 136, 104) },
        uPale: { value: skyRGB(150, 196, 150) },
        // cadmium yellow, the pigment's own register: a
        // burnt-gold depth rising to the rich warm yellow
        // and pale straw cores
        uCadDeep: { value: skyRGB(38, 26, 6) },
        uCadDark: { value: skyRGB(88, 58, 10) },
        uCadBody: { value: skyRGB(168, 118, 16) },
        uCadTeal: { value: skyRGB(206, 156, 30) },
        uCadGlow: { value: skyRGB(240, 190, 58) },
        uCadPale: { value: skyRGB(250, 226, 150) },
        // Prussian blue, the deep blue-green pigment: an
        // ink depth rising through the dark blue to a
        // teal shoulder and pale ice cores
        uPruDeep: { value: skyRGB(4, 13, 28) },
        uPruDark: { value: skyRGB(6, 28, 62) },
        uPruBody: { value: skyRGB(10, 50, 102) },
        uPruTeal: { value: skyRGB(14, 76, 124) },
        uPruGlow: { value: skyRGB(40, 110, 172) },
        uPruPale: { value: skyRGB(138, 188, 230) },
        // black, the fourth family (Nigel, 2026-12-09):
        // near-black stops with a breath of blue in them,
        // so a black country reads as dark matter cloud —
        // its filaments lifting only a whisper at the
        // shoulder — and never as a flat cut-out
        uBlkDeep: { value: skyRGB(1, 1, 2) },
        uBlkDark: { value: skyRGB(4, 4, 6) },
        uBlkBody: { value: skyRGB(9, 9, 13) },
        uBlkTeal: { value: skyRGB(19, 23, 31) },
        uBlkGlow: { value: skyRGB(33, 40, 52) },
        uBlkPale: { value: skyRGB(74, 86, 104) },
      });
      const backdropMat = new THREE.ShaderMaterial({
        vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
        uniforms: skyUniforms([1.55, 1.65, 1.45], 2.35, [0.0, 0.0, 0.0], 1.0, 0.0, 5, 3, 1.0, 1.0, 1.0, 0),
        side: THREE.BackSide, depthWrite: false, fog: false,
      });
      const backdrop = new THREE.Mesh(new THREE.SphereGeometry(880, 40, 24), backdropMat);
      backdrop.renderOrder = -10;
      skyGroup.add(backdrop);
      skyMats.push(backdropMat);
      skySpin.push({ obj: backdrop, rate: 0.006 });

      const washMat = new THREE.ShaderMaterial({
        vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
        uniforms: skyUniforms([1.10, 1.22, 1.08], 4.6, [3.1, 7.7, 1.9], 0.45, 1.0, 3, 3, 0.30, 0.0, 0.55, 3),
        side: THREE.BackSide, depthWrite: false, fog: false, transparent: true,
      });
      const wash = new THREE.Mesh(new THREE.SphereGeometry(845, 40, 24), washMat);
      wash.rotation.z = 2.1;
      wash.renderOrder = -9;
      skyGroup.add(wash);
      skyMats.push(washMat);
      skySpin.push({ obj: wash, rate: -0.004 });

      const starShell = (n: number, radius: number, size: number, opacity: number, seed: number) => {
        const pos = new Float32Array(n * 3);
        const rng = mulberry32(seed);
        for (let i = 0; i < n; i++) {
          const u = rng() * 2 - 1, th = rng() * Math.PI * 2;
          const s = Math.sqrt(1 - u * u);
          pos[i * 3] = radius * s * Math.cos(th);
          pos[i * 3 + 1] = radius * s * Math.sin(th);
          pos[i * 3 + 2] = radius * u;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        const pts = new THREE.Points(g, new THREE.PointsMaterial({
          color: 0xdfe8ff, size, map: softDotTexture(), sizeAttenuation: true, transparent: true, opacity, fog: false, depthWrite: false,
        }));
        pts.renderOrder = -8;
        skyGroup.add(pts);
        return pts;
      };
      skySpin.push({ obj: starShell(900, 800, 2.4, 0.95, 7101), rate: 0.0026 });
      skySpin.push({ obj: starShell(1700, 755, 1.4, 0.75, 7207), rate: 0.0044 });
    }
    const loadTex = (file: string, srgb: boolean) => {
      const t = texLoader.load(file);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    const mats = {} as Record<Skin, THREE.MeshStandardMaterial>;
    for (const [name, def] of Object.entries(MATTER) as [Skin, (typeof MATTER)[Skin]][]) {
      const p = PACKS[def.pack];
      mats[name] = new THREE.MeshStandardMaterial({
        map: loadTex(p.c, true), normalMap: loadTex(p.n, false), normalScale: new THREE.Vector2(0.5, 0.5),
        color: new THREE.Color(def.tint[0], def.tint[1], def.tint[2]),
        roughness: 0.95, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
        ...(name.startsWith("crust")
          ? { emissive: new THREE.Color("#0a5c52"), emissiveIntensity: 0.28 }
          : {}),
      });
    }
    const barkMat = new THREE.MeshStandardMaterial({
      map: loadTex(PACKS.bark.c, true), normalMap: loadTex(PACKS.bark.n, false), normalScale: new THREE.Vector2(0.8, 0.8),
      color: new THREE.Color(1.95, 1.85, 1.65), roughness: 1, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTexture(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 1, metalness: 0,
      color: new THREE.Color(0.85, 0.9, 0.8), vertexColors: true,
    });
    const tuftMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
    const waterMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#bcd9ee"), side: THREE.DoubleSide, transparent: true, opacity: 0.84,
      roughness: 0.16, metalness: 0.05, emissive: new THREE.Color("#16283a"), emissiveIntensity: 0.285, depthWrite: false,
      // SHORELINE FLICKER (Nigel, 2026-12-23): water side
      // faces stand exactly on the terrain prism's shared
      // hex edge — coplanar with the bank, so the depth
      // buffer could not choose and the shoreline flickered
      // (z-fighting). Minecraft's road: translucent water
      // renders after opaque terrain and its depth is biased
      // toward the eye (polygon offset), so the water wins
      // the shared plane deterministically without moving
      // the hex — corners stay 30+60k, radius S/sqrt3.
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });

    const worldGroup = new THREE.Group(); scene.add(worldGroup);
    const figureGroup = new THREE.Group(); scene.add(figureGroup);
    const ringGroup = new THREE.Group(); scene.add(ringGroup);
    const stillGroup = new THREE.Group(); scene.add(stillGroup);
    const buildGhostGroup = new THREE.Group(); scene.add(buildGhostGroup);
    const flightGroup = new THREE.Group(); scene.add(flightGroup);
    // MATTER EFFECTS pool: small glowing ember bits (Nigel,
    // 2026-12-21 — not hex shards), one instanced draw,
    // additive so they glow, capped for iPad.
    const fxGeo = new THREE.IcosahedronGeometry(0.14, 0);
    const fxMesh = new THREE.InstancedMesh(fxGeo,
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), FX_POOL_3D);
    fxMesh.count = 0; fxMesh.frustumCulled = false; fxMesh.renderOrder = 8;
    scene.add(fxMesh);
    const shardFrameTex = MATTER_SHARD_FRAMES.map((src) => {
      const t = new THREE.TextureLoader().load(src);
      t.colorSpace = THREE.SRGBColorSpace; return t;
    });
    const rockGroup = new THREE.Group(); scene.add(rockGroup);
    // the bastion family's glow: body lit from inside, the
    // beacon art's own values (core white, body #E0F0E0, the
    // neon edge) carried as emissive matter
    const glowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0.72, 0.85, 0.72), emissive: new THREE.Color(0x63d873), emissiveIntensity: 1.05,
      roughness: 0.55, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
    });
    const glowBarkMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0.8, 0.9, 0.8), emissive: new THREE.Color(0x59c96a), emissiveIntensity: 0.95,
      roughness: 0.8, metalness: 0, vertexColors: true, side: THREE.DoubleSide,
    });
    // the dreamshrooms' materials, the study's own values:
    // stems in the dirt matter lifted pale, breathing a
    // little cyan; caps in the gradient sampled from his
    // art, lit from inside at the study's strength
    // procedural shroom texture: speckles + fibres (AO/texturing)
    const shroomTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 256;
      const g = c.getContext("2d")!; g.fillStyle = "#bffcff"; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) { const x = (i * 73) % 256, y = (i * 149) % 256;
        g.fillStyle = i % 3 ? "rgba(0,220,240,0.22)" : "rgba(255,255,255,0.35)";
        g.fillRect(x, y, 1 + (i % 3), 1 + (i % 5)); }
      for (let i = 0; i < 90; i++) { g.strokeStyle = "rgba(0,200,225,0.20)"; g.beginPath();
        const x = (i * 37) % 256; g.moveTo(x, 0); g.lineTo(x + ((i % 7) - 3) * 4, 256); g.stroke(); }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    const shroomStemMat = new THREE.MeshStandardMaterial({
      map: shroomTex, bumpMap: shroomTex, bumpScale: 0.6, color: new THREE.Color(1.35, 1.55, 1.58), roughness: 0.85,
      emissive: new THREE.Color("#00DCEC"), emissiveIntensity: 0.55, vertexColors: true, side: THREE.DoubleSide,
    });
    const shroomCapMat = new THREE.MeshStandardMaterial({
      map: shroomTex, bumpMap: shroomTex, bumpScale: 0.35,
      color: new THREE.Color("#FFFFFF"), roughness: 0.42,
      emissive: new THREE.Color("#00CFFF"), emissiveIntensity: 0.65,
      vertexColors: true, side: THREE.DoubleSide,
    });
    const shroomGillMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#BFFCFF"), roughness: 0.5,
      emissive: new THREE.Color("#00F2FF"), emissiveIntensity: 1.35,
      vertexColors: true, side: THREE.DoubleSide,
    });
    const rt: Runtime = {
      renderer, scene, camera, worldGroup, figureGroup, stillGroup, buildGhostGroup, buildGhostSig: "", flightGroup, rockGroup,
      peaks: new Map(), flownPeaks: new Set(),
      glides: new Map(), remainderMeshes: new Map(), cursedRigs: new Map(), webPatchMeshes: new Map(), scarMeshes: new Map(), telekineticMeshes: new Map(), tenderHold: null, weapon: null, fallingMeshes: new Map(), ringGroup, rings: new Map(), flights: [], glowLights: [], beaconLight, walkLight, glowMat, glowBarkMat,
      shroomLights: [], shroomStemMat, shroomCapMat, shroomGillMat,
      shardTex: shardTexture(), hemi, shadowProxies: new Map(), shadowSyncAt: 0, shadowRefreshAt: 0, rain: null,
      tileKeys: null, strikesInit: false, lastStrikeId: 0, lastWeaponAt: 0,
      hitMesh: null, hitTileIndex: new Map(), lastLandUpdate: null,
      fxMesh, fxParts: [], fxRings: [], webFx: [], shardFrameTex, purifyPoints: [], lastPurifyFx: 0, bendBodies: new Map(),
      mats, barkMat, leafMat, tuftMat, tuftGeo: tuftGeometry(), waterMat,
      skyGroup, skySpin, skyMats, detailDist: detailDistance(),
      cam: { az: Math.PI / 4, el: 0.62, radius: 190, tx: 0, ty: 0, tz: 0 },
      goal: { az: Math.PI / 4, el: 0.62, radius: 190, tx: 0, ty: 0, tz: 0 },
      chunks: new Map(), buildQueue: [], land: null, raf: 0, settleTimer: 0, disposed: false, standingFired: false, drawnTileCount: 0,
    };
    rtRef.current = rt;

    // the Tender's detail setting, live: when the choice
    // changes, the boundary moves in this same session —
    // the tiles re-deal at the new distance, no reload
    const offDetail = onDetailChange(() => {
      rt.detailDist = detailDistance();
      retierAll(rt);
    });

    const resize = () => {
      const w = host.clientWidth || 1, h = host.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    /* the render loop: damping, the tile build queue
       (time-boxed, sliced inside a tile), and the frame */
    let lastT = performance.now();
    let lastBeaconShadowAt = 0;
    const loop = () => {
      if (rt.disposed) return;
      rt.raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
      advanceGlides(rt, dt);
      advanceWeapon(rt, dt);
      advanceRemainder(rt);
      advanceCursed(rt, dt);
      advanceTelekinetic(rt);
      advanceTenderHold(rt);
      advanceFalling(rt);
      syncSelectionRings(rt);
      syncBuildGhost(rt);
      advanceFlights(rt, dt);
      advancePeaks(rt, dt);
      advanceFx(rt, now);
      advanceBending(rt, now);
      advanceRain(rt, dt);
      advanceTideBending(rt, dt);
      // the sky lives: each layer turns at its own rate, so
      // the field swirls slowly against itself, and the
      // made sky's own clock advances its inner drift
      for (const s of rt.skySpin) s.obj.rotation.z += s.rate * dt;
      for (const m of rt.skyMats) (m.uniforms.uTime as THREE.IUniform).value = now / 1000;
      // build queue: ~7ms a frame, honoured INSIDE a tile
      // build too — buildChunk stops at the deadline
      // mid-tile and the head job resumes next frame, so
      // one near tile (~5ms on the audit's CPU, a tree
      // dealt on top) can no longer blow the frame whole
      const deadline = now + 7;
      while (rt.buildQueue.length && performance.now() < deadline) {
        const job = rt.buildQueue[0];
        if (buildChunk(rt, job, deadline)) rt.buildQueue.shift();
        else break;
      }
      // camera damping
      const c = rt.cam, g = rt.goal, k = 0.14;
      // rotation robustness: a non-finite goal can never
      // poison the eye — fall back to the standing camera
      for (const key of ["az", "el", "radius", "tx", "ty", "tz"] as const)
        if (!Number.isFinite(g[key])) g[key] = c[key];
      g.el = clamp(g.el, -0.42, 1.38);
      g.radius = clamp(g.radius, 14, 420);
      g.az = Math.atan2(Math.sin(g.az), Math.cos(g.az));
      if (g.az - c.az > Math.PI) c.az += Math.PI * 2;
      if (c.az - g.az > Math.PI) c.az -= Math.PI * 2;
      c.az += (g.az - c.az) * k; c.el += (g.el - c.el) * k;
      c.radius += (g.radius - c.radius) * k;
      c.tx += (g.tx - c.tx) * k; c.ty += (g.ty - c.ty) * k; c.tz += (g.tz - c.tz) * k;
      const walk = walkRef.current;
      if (walk.active) {
        if (camera.fov !== 62 || camera.near !== 0.03) { camera.fov = 62; camera.near = 0.03; camera.updateProjectionMatrix(); }
        camera.position.set(walk.x, walk.y, walk.z);
        camera.lookAt(walk.x + Math.cos(walk.yaw) * Math.cos(walk.pitch),
          walk.y + Math.sin(walk.yaw) * Math.cos(walk.pitch), walk.z + Math.sin(walk.pitch));
        rt.walkLight.position.set(walk.x, walk.y, walk.z + 0.35);
        rt.walkLight.intensity = 16;
        // No roof/ceiling fade inside (Nigel, 2026-12-28): the
        // faded roof read as gaps in the ceiling. The eye stands
        // under a solid ceiling underside; looking up sees it.
      } else {
        if (camera.fov !== 42 || camera.near !== 0.5) { camera.fov = 42; camera.near = 0.5; camera.updateProjectionMatrix(); }
        rt.walkLight.intensity = 0;
        const ce = Math.cos(c.el), se = Math.sin(c.el);
        camera.position.set(
          c.tx + c.radius * ce * Math.cos(c.az),
          c.ty + c.radius * ce * Math.sin(c.az),
          c.tz + c.radius * se,
        );
        camera.lookAt(c.tx, c.ty, c.tz);
      }
      // the sky rides on the camera — a backdrop, never a
      // place the world can reach or the camera can leave
      rt.skyGroup.position.copy(camera.position);
      // THE BEACON SHADOW (Nigel, 2026-12-24): darkness
      // thickest at the screen edge, fading only at the
      // purified land's border — the clear ellipse is the
      // purified tiles' own projected extent, re-measured
      // as the camera moves, so the light's clearing is
      // the land itself and the shadow takes everything
      // past it, sky included. Throttled: the border moves
      // at camera pace, not frame pace.
      if (walkRef.current.active && beaconShadowRef.current) beaconShadowRef.current.style.background = "transparent";
      else if (now - lastBeaconShadowAt > 120 && beaconShadowRef.current) {
        lastBeaconShadowAt = now;
        const el = beaconShadowRef.current;
        const tiles = propsRef.current.tiles;
        const purified = tiles.filter((t) => !t.cursed && ((t as any).z ?? 0) < 2);
        const pts: { x: number; y: number }[] = [];
        for (const t of purified) {
          const a = axialWorld(t.q, t.r);
          const pt = projectWorld(rt, host, new THREE.Vector3(a.x, a.y, hexZ((t as any).z ?? 0)));
          if (pt) pts.push(pt);
        }
        let margin = 24;
        if (purified.length && pts.length) {
          const t0 = purified[0]; const a0 = axialWorld(t0.q, t0.r); const a1 = axialWorld(t0.q + 1, t0.r);
          const p0 = projectWorld(rt, host, new THREE.Vector3(a0.x, a0.y, 0));
          const p1 = projectWorld(rt, host, new THREE.Vector3(a1.x, a1.y, 0));
          if (p0 && p1) margin = Math.max(6, Math.hypot(p1.x - p0.x, p1.y - p0.y) * 0.62);
        }
        const b = purifiedShadowBounds(pts, margin, margin * 0.72);
        const w = host.clientWidth || 1, h = host.clientHeight || 1;
        if (b) {
          el.style.background = beaconShadowCss((b.cx / w) * 100, (b.cy / h) * 100, (b.rx / w) * 100, (b.ry / h) * 100);
          el.dataset.purified = String(b.count);
          (window as unknown as Record<string, unknown>).__v08BeaconShadow = {
            purified: b.count, cx: b.cx, cy: b.cy, rx: b.rx, ry: b.ry,
            maxAlpha: BEACON_SHADOW_MAX, clearInsideBorder: true, at: Date.now(),
          };
        } else if (tiles.length) {
          el.style.background = `rgba(3,5,12,${BEACON_SHADOW_MAX})`;
          el.dataset.purified = "0";
        } else {
          el.style.background = "transparent";
        }
      }
      syncBastionShadows(rt, now);
      renderer.render(scene, camera);
      // the land is standing: its chunks cover the drawn
      // tiles and this frame rendered with the land up — the
      // seat's own readiness, reported to the curtain that
      // covers this load. NOT "the build queue is empty":
      // living change (passive brick work, delta reads)
      // re-queues rebuilds forever on a busy land, so an
      // empty-queue gate left the curtain standing over the
      // whole screen and every Tender click died on it
      // (Nigel, 2026-12-17: nothing with the Tender worked
      // in 3D, no summoning — WASD walked behind the curtain).
      if (!rt.standingFired && rt.land && rt.drawnTileCount > 0
          && rt.chunks.size >= rt.drawnTileCount) {
        rt.standingFired = true;
        propsRef.current.onLandStanding?.();
      }
      publishStats(rt);
    };
    rt.raf = requestAnimationFrame(loop);

    /* the drive's handle (the studies' pattern): true counts,
       a projection for taps, an orbit setter, and a measured
       orbit pass — frame time on THIS machine, named as such */
    const w = window as unknown as Record<string, unknown>;
    w.__v08 = {
      stats: () => readStats(rt),
      // light per-frame reads for the movement drive (stats()
      // traverses the whole scene — sampling it per frame
      // would measure the sampler, not the seat)
      glides: () => [...rt.glides.entries()].map(([k, g]) => ({ k, cur: [g.curQ, g.curR] })),
      weapon: () => rt.weapon ? { key: rt.weapon.key, scaleY: rt.weapon.spr.scale.y,
        arrowFlying: !!rt.weapon.arrowFlight, lunges: rt.weapon.lunges,
        rotation: (rt.weapon.spr.material as THREE.SpriteMaterial).rotation,
        x: rt.weapon.spr.position.x, y: rt.weapon.spr.position.y, z: rt.weapon.spr.position.z } : null,
      movement: () => _propsRef?.current?.movementRef?.current?.stats ?? null,
      project: (q: number, r: number) => projectAxial(rt, host, q, r),
      orbit: (azDeg: number, elDeg: number, radius: number, tx?: number, ty?: number) => {
        rt.goal.az = (azDeg * Math.PI) / 180; rt.goal.el = (elDeg * Math.PI) / 180; rt.goal.radius = radius;
        if (tx != null) rt.goal.tx = tx; if (ty != null) rt.goal.ty = ty;
        scheduleTierCheck(rt);
      },
      measurePerf: (frames = 90) => measurePerf(rt, frames),
      detail: () => getDetailLevel(),
      setDetail: (level: string) => {
        if (level === "near" || level === "far" || level === "full") setDetailLevel(level);
      },
      camera: () => ({ goal: { ...rt.goal }, cam: { ...rt.cam } }),
      scaleB: () => ({ ...SCALE_B, awokinFigureH: AWOKIN_FIGURE_H, tenderFigureH: TENDER_FIGURE_H,
        invaderFigureH: INVADER_FIGURE_H, foundationEdge: (window as unknown as Record<string, unknown>).__awokinFoundationEdge ?? null,
        foundationThickness: (window as unknown as Record<string, unknown>).__awokinFoundationThickness ?? null,
        foundationHexCorners: (window as unknown as Record<string, unknown>).__awokinFoundationHexCorners ?? null,
        territoryEdge: 9 * LATTICE_S, snapLevelH: SNAP_LEVEL_H }),
      walkInside: () => ({ ...walkRef.current }),
      enterWalkInside: () => enterWalkInside(),
      exitWalkInside: () => exitWalkInside(),
      projectFigure: (id: number) => {
        const g = rt.glides.get(`aw:${id}`); if (!g) return null;
        return { feet: projectWorld(rt, host, g.spr.position), mid: projectWorld(rt, host, g.spr.position.clone().add(new THREE.Vector3(0, 0, g.spr.scale.y / 2))), height: g.spr.scale.y };
      },
      // a column's drawn top (ghost stack included) on
      // screen — drives tap the phantom brick itself
      projectColumn: (tileId: number, i: number, j: number) => {
        const c = rt.land?.byTileId.get(tileId)?.columns.find((x) => x.i === i && x.j === j);
        if (!c) return null;
        const top = phantomTop(c);
        return { pt: projectWorld(rt, host, new THREE.Vector3(c.x, c.y, hexZ(top))),
          top, realTop: c.top, phantom: top - c.top };
      },
      tapAt: (q: number, r: number) => {
        const p = projectAxial(rt, host, q, r);
        if (!p) return false;
        return dispatchTap(rt, host, p.x, p.y);
      },
    };

    return () => {
      rt.disposed = true;
      offDetail();
      cancelAnimationFrame(rt.raf);
      window.clearTimeout(rt.settleTimer);
      ro.disconnect();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.InstancedMesh) {
          o.geometry?.dispose?.();
          const m = o.material as THREE.Material | THREE.Material[];
          if (Array.isArray(m)) m.forEach((x) => x.dispose()); else m?.dispose?.();
        }
      });
      renderer.dispose();
      host.removeChild(renderer.domElement);
      if (rtRef.current === rt) rtRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── terrain: the dirty-column update (smooth-running
        Build 1) — regenerate the changed tiles and their
        neighbours, rebuild only the tiles whose emitted
        matter moved, rewrite only the changed tiles' hit
        blocks, and leave figures and stills standing
        unless their own ground moved ── */
  useEffect(() => {
    const rt = rtRef.current;
    if (!rt || !props.tiles.length) return;
    const t0 = performance.now();
    const firstLand = !rt.land;
    // buildings ride their own record; fold their type onto
    // the tile the generator reads, the way the flat face
    // matches its building rows to their tiles
    const bmap = new Map(props.buildings.map((b) => [b.tileId, b.buildingType]));
    const merged = props.tiles.map((t) => (t.building || !bmap.has(t.id) ? t : { ...t, building: bmap.get(t.id) ?? null }));
    const darkSet = new Set(propsRefDarkTiles());
    // the dirty check names everything the mesh reads —
    // columns, founding, lake, plane and address included
    // (tileStructKey); a brick dug or placed is a change
    // here, where the old key saw nothing and the land
    // stood stale
    const newKeys = new Map(merged.map((t) => [t.id, tileStructKey(t, darkSet.has(t.id))]));
    const changed = new Set<number>();
    if (rt.tileKeys) {
      for (const [id, k] of newKeys) if (rt.tileKeys.get(id) !== k) changed.add(id);
      for (const id of rt.tileKeys.keys()) if (!newKeys.has(id)) changed.add(id);
    }
    const upd = updateLand(rt.land, merged, changed);
    const land = upd.land;
    rt.land = land;
    rt.tileKeys = newKeys;
    // frame the land on first sight
    if (firstLand) {
      rt.cam.tx = rt.goal.tx = land.centre.x;
      rt.cam.ty = rt.goal.ty = land.centre.y;
      rt.cam.tz = rt.goal.tz = 0;
      rt.cam.radius = rt.goal.radius = Math.max(48, land.radius * 1.55);
    }
    // the tap hit-mesh: built whole on first sight or when
    // the tile set itself changes; a brick move rewrites
    // only its own tile's vertex block in place
    const hitOrderStands = !!rt.hitMesh && rt.hitTileIndex.size === land.tiles.length
      && land.tiles.every((gt) => rt.hitTileIndex.has(gt.tile.id));
    if (!hitOrderStands) {
      if (rt.hitMesh) { rt.worldGroup.remove(rt.hitMesh); rt.hitMesh.geometry.dispose(); rt.hitMesh = null; }
      rt.hitMesh = buildHitMesh(rt, land);
      rt.worldGroup.add(rt.hitMesh);
    } else if (changed.size) {
      updateHitMesh(rt, land, changed);
    }
    const drawn = (gt: GenTile) => gt.columns.length > 0;
    const drawnTiles = land.tiles.filter(drawn);
    rt.drawnTileCount = drawnTiles.length;
    const tileJob = (gt: GenTile): TileBuildJob => ({
      key: `tile:${gt.tile.id}`, tiles: [gt], tier: tierForTile(rt, gt), cx: gt.cx, cy: gt.cy,
    });
    // whole-mesh only on first standing: the mesh-dirty
    // reckoning is exact, so even a whole GENERATION (an
    // island's taper re-dealt, 45 tiles' bottoms moved)
    // rebuilds only the tiles whose matter moved — never
    // the standing remainder, and never a hole in the land
    // while they build
    // (not merely "no groups yet": a brick landing while
    // the first build still queues must not requeue the
    // whole land behind itself)
    const wholeMesh = firstLand;
    if (wholeMesh) {
      rt.standingFired = false; // a new whole-land build: the standing must be earned again
      for (const [, ch] of rt.chunks) { rt.worldGroup.remove(ch.group); disposeGroup(ch.group); }
      rt.chunks.clear();
      const jobs = drawnTiles.map(tileJob);
      jobs.sort((a, b) => Math.hypot(a.cx - rt.goal.tx, a.cy - rt.goal.ty) - Math.hypot(b.cx - rt.goal.tx, b.cy - rt.goal.ty));
      rt.buildQueue = jobs;
    } else {
      // only the named tiles rebuild, ahead of any tier
      // re-deals already queued; a tile no longer drawn
      // comes down instead of queueing an empty build
      const fresh: TileBuildJob[] = [];
      for (const id of upd.meshDirtyIds) {
        const gt = land.byTileId.get(id);
        if (gt && drawn(gt)) fresh.push(tileJob(gt));
        else {
          const old = rt.chunks.get(`tile:${id}`);
          if (old) { rt.worldGroup.remove(old.group); disposeGroup(old.group); rt.chunks.delete(`tile:${id}`); }
        }
      }
      const freshKeys = new Set(fresh.map((j) => j.key));
      const goneKeys = new Set([...upd.meshDirtyIds].map((id) => `tile:${id}`));
      const standing = rt.buildQueue.filter((j) => !freshKeys.has(j.key) && !goneKeys.has(j.key));
      // self-healing: a drawn tile with neither mesh nor
      // queued build (a superseded job, a newly drawn tile
      // the reckoning did not name) queues behind the fresh
      const queuedKeys = new Set([...fresh, ...standing].map((j) => j.key));
      for (const gt of drawnTiles)
        if (!rt.chunks.has(`tile:${gt.tile.id}`) && !queuedKeys.has(`tile:${gt.tile.id}`))
          standing.push(tileJob(gt));
      rt.buildQueue = [...fresh, ...standing];
    }
    // a tile that left the record leaves no mesh behind
    for (const key of [...rt.chunks.keys()]) {
      const id = Number(key.slice(5));
      if (!land.byTileId.has(id)) {
        const old = rt.chunks.get(key)!;
        rt.worldGroup.remove(old.group); disposeGroup(old.group); rt.chunks.delete(key);
      }
    }
    const ms = performance.now() - t0;
    rt.lastLandUpdate = {
      changed: changed.size, regenerated: upd.regeneratedIds.size,
      meshDirty: upd.meshDirtyIds.size, dirtyColumns: upd.dirtyColumns.length,
      wholeGenerate: upd.wholeGenerate, wholeMesh, ms: Math.round(ms * 10) / 10,
    };
    (window as unknown as Record<string, unknown>).__v08BuildMs = Math.round(ms);
    // figures and stills: their own records re-aim them
    // (figureSig / stillSig), and figures re-seat on the
    // standing land every frame in advanceGlides — a brick
    // move elsewhere owes neither a whole rebuild (the
    // stills' texture reloads above all). First standing
    // builds both; after that, only a change on the very
    // tile a figure stands on or a still seats on (its
    // crown or centre column may have moved under it).
    if (firstLand) {
      updateFigures(rt, propsRef.current);
      updateStills(rt, propsRef.current, new THREE.TextureLoader());
    } else if (changed.size) {
      const p = propsRef.current;
      const figureHosts = new Set<number>(p.placements.map((pl) => pl.tileId));
      if (p.tenderStand) figureHosts.add(p.tenderStand.tileId);
      if ([...changed].some((id) => figureHosts.has(id)))
        updateFigures(rt, p);
      const stillHosts = new Set<number>([
        ...p.buildings.map((b) => b.tileId),
        ...p.seeds.map((sd) => sd.tileId),
        ...p.moonShrooms.map((ms2) => ms2.tileId),
        ...p.shrubs.map((sh) => sh.tileId),
        ...p.runes.map((rn) => rn.tileId),
        ...merged.filter((t) => t.building).map((t) => t.id),
      ]);
      if ([...changed].some((id) => stillHosts.has(id)))
        updateStills(rt, p, new THREE.TextureLoader());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terrainSig]);

  /* ── figures: the company re-aims on its record's change ── */
  useEffect(() => {
    const rt = rtRef.current;
    if (!rt || !rt.land) return;
    updateFigures(rt, props);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [figureSig]);

  /* ── the standing stills rebuild on their own record ── */
  useEffect(() => {
    const rt = rtRef.current;
    if (!rt || !rt.land) return;
    updateStills(rt, props, new THREE.TextureLoader());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stillSig]);

  /* ── THE BUILD SYSTEM: snap pieces rebuild on their record,
        and standing pieces read green/yellow/red while the
        build menu or ghost stands (Nigel, 2026-12-26 22:18) ── */
  const snapSig = snapSignature(props.snapBuild);
  useEffect(() => {
    const rt = rtRef.current;
    if (!rt || !rt.land) return;
    updateStills(rt, propsRef.current, new THREE.TextureLoader());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapSig]);
  useEffect(() => onBuildGhost(() => {
    const rt = rtRef.current;
    if (rt?.land) updateStills(rt, propsRef.current, new THREE.TextureLoader());
  }), []);

  /* ── the beacon's switch, answered in the world at once:
        a lighting or dousing lands through the seat's act
        before the next snapshot's light levels arrive, so
        the beacon's light answers the switch itself — the
        stills rebuild and the dedicated light is re-set
        from the switch state and the served levels both ── */
  useEffect(() => {
    const rt = rtRef.current;
    if (!rt || !rt.land) return;
    updateStills(rt, props, new THREE.TextureLoader());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.lighthouseLit]);

  /* ── projectiles: the fresh served strikes, flown ── */
  useEffect(() => {
    const rt = rtRef.current;
    if (!rt || !rt.land) return;
    noteStrikes(rt, props);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.strikes, props.weaponStrikes, props.worldEvents, props.starHexes]);
  useEffect(() => {
    const rt = rtRef.current;
    if (!rt || !rt.land) return;
    syncWater(rt, props);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.water, props.bendWork]);

  /* ── CUT AND LEVITATE: the held rocks rebuilt on their
     record's change; a fresh landed flight flown once ── */
  useEffect(() => {
    const rt = rtRef.current;
    if (!rt || !rt.land) return;
    syncHeldRocks(rt, props);
    notePeakFlight(rt, props);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.levitations, props.peakFlight, figureSig]);

  /* ── the day's weather on the light box ── */
  useEffect(() => {
    const rt = rtRef.current;
    if (!rt) return;
    applyMood(rt, props.mood?.mood ?? null);
  }, [props.mood]);
  useEffect(() => {
    if (!props.summonCompanyArmed && summonRing.current) {
      rtRef.current?.ringGroup.remove(summonRing.current);
      summonRing.current = null;
      (window as unknown as Record<string, unknown>).__v08SummonTarget = null;
    }
  }, [props.summonCompanyArmed]);

  /* ── THE 3D MOUSE LAW (Nigel, 2026-12-10) ────────────────
     The same hands as awokin.gg's flat face, seated here.
     The root of their absence: the band, the company wheel,
     the right-click march and the right-drag line all lived
     in the SVG this seat does not render, and this canvas
     swallowed every pointer event — left-drag orbited,
     right-drag panned, only a tap reached the game.
     Now, by the button law (Nigel, 2026-10-23) with the one
     3D turn he approved: the LEFT hand chooses (a click
     taps, a drag draws the band), the MIDDLE hand orbits
     the camera (on the flat face it pans; here the
     arrows and the compass move the view, and WASD walks
     the Tender — Nigel, 2026-12-11), and the RIGHT
     hand only ever clicks or, with a March armed, draws the
     line with its blips. A finger keeps the Table's shape:
     a drag beginning on one of my own Awokin draws the
     band, a drag from empty ground moves the camera, and
     two fingers pinch and pan as they always have here.
     Thresholds are the flat face's own: the band at 9px,
     a right press moved past 6px spent. Shift and Ctrl are
     left unclaimed on purpose — they are the Terraform
     build's editing selection (Nigel, 2026-12-10), and
     nothing here may stand in their road. */
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  // TOUCH ORDER (Nigel, 2026-12-26): iPad has no right
  // hand — a long-press on the ground (550ms, unmoved)
  // with Awokin chosen is the right-click order to that
  // ground. A tap still chooses/deselects; a drag still
  // bands or moves the camera, exactly as before.
  const longPress = useRef<{ timer: number; x: number; y: number; fired: boolean } | null>(null);
  const clearLongPress = () => {
    if (longPress.current) { window.clearTimeout(longPress.current.timer); longPress.current = null; }
  };
  // The Terraform line being drawn with the right hand while
  // the left holds the bricks (Nigel, 2026-12-15).
  const terraformLine = useRef<{ a: { q: number; r: number }; b: { q: number; r: number }; sx: number; sy: number } | null>(null);
  const gesture = useRef<{
    kind: "band" | "orbit" | "right" | "line" | "pinch" | "terraform" | "marchline" | "palette" | "buildghost" | "walklook";
    /** columns the brush has painted this stroke, by key */
    painted?: Map<string, { tileId: number; i: number; j: number }>;
    downX: number; downY: number; moved: boolean; active: boolean;
    shift: boolean; ctrl: boolean;
    pinchD: number; lineA: { q: number; r: number } | null;
    /** the free-drawn lasso's path, host points (Terraform) */
    path: { x: number; y: number }[];
    axialPath: { q: number; r: number }[];
  } | null>(null);
  const [overlay, setOverlay] = useState<
    | { kind: "band"; x0: number; y0: number; x1: number; y1: number }
    | { kind: "lasso"; pts: { x: number; y: number }[] }
    | { kind: "line"; x0: number; y0: number; x1: number; y1: number; n: number }
    | { kind: "marchpath"; pts: { x: number; y: number }[]; n: number }
    | null>(null);
  // THE BRUSH WEARS TERRAFORM'S CHOOSING (Nigel, 2026-12-19:
  // "give it the same selection indicator as the terraform
  // tool"): every column the palette brush paints wears the
  // Terraform selection's own gold hex ring on its top —
  // same ring, same gold, same lift as syncTerraformMarkers
  // draws for a chosen column — in place of the dashed
  // screen circle the brush first shipped with. The rings
  // stand for the whole stroke and clear on release, when
  // the orders' own mark rings take their place.
  const summonRing = useRef<THREE.Group | null>(null);
  const updateSummonRing = (clientX: number, clientY: number) => {
    const rt = rtRef.current;
    const w = window as unknown as Record<string, unknown>;
    if (!propsRef.current.summonCompanyArmed || !rt?.land || !hostRef.current) {
      if (summonRing.current) { rt?.ringGroup.remove(summonRing.current); summonRing.current = null; }
      w.__v08SummonTarget = null;
      return;
    }
    const hp = hostPoint(clientX, clientY);
    const pt = groundPoint(rt, hostRef.current, hp.x, hp.y);
    if (!pt) { w.__v08SummonTarget = { valid: false, reason: "No ground there" }; return; }
    const axial = worldToAxialLocal(pt.x, pt.y);
    const tq = Math.round(axial.q), tr = Math.round(axial.r);
    const tile = propsRef.current.tiles.find(t => t.q === tq && t.r === tr) as
      { id: number; z?: number; buildStage?: number } | undefined;
    const valid = !!tile && (tile.z ?? 0) === 0 && (tile.buildStage ?? 0) !== 1;
    if (!summonRing.current) {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.55, 1.95, 44),
        new THREE.MeshBasicMaterial({ color: 0x7de08f, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }),
      );
      ring.name = "summon-ring"; ring.renderOrder = 9;
      grp.add(ring);
      // shape backup, not colour alone: a cross stands in
      // the ring where the ground refuses
      for (const rot of [Math.PI / 4, -Math.PI / 4]) {
        const bar = new THREE.Mesh(
          new THREE.PlaneGeometry(2.6, 0.34),
          new THREE.MeshBasicMaterial({ color: 0xff5a4e, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }),
        );
        bar.name = "summon-cross"; bar.rotation.z = rot; bar.renderOrder = 9; bar.visible = false;
        grp.add(bar);
      }
      summonRing.current = grp;
      rt.ringGroup.add(grp);
    }
    const grp = summonRing.current;
    grp.position.set(pt.x, pt.y, pt.z + 0.3);
    const ring = grp.getObjectByName("summon-ring") as THREE.Mesh;
    (ring.material as THREE.MeshBasicMaterial).color.set(valid ? 0x7de08f : 0xff5a4e);
    grp.children.forEach(c => { if (c.name === "summon-cross") c.visible = !valid; });
    w.__v08SummonTarget = { q: axial.q, r: axial.r, tileId: tile?.id ?? null, valid,
      reason: valid ? null : tile ? "That ground cannot hold a summoning" : "No ground there" };
  };
  const brushRings = useRef(new Map<string, THREE.Mesh>());
  const brushRingShape = useRef<{ geo: THREE.RingGeometry; mat: THREE.MeshBasicMaterial } | null>(null);
  const clearBrushRings = () => {
    const rt = rtRef.current;
    for (const mesh of brushRings.current.values()) rt?.ringGroup.remove(mesh);
    brushRings.current.clear();
    (window as unknown as Record<string, unknown>).__v08PaletteBrushRings = 0;
  };

  const hostPoint = (clientX: number, clientY: number) => {
    const rect = hostRef.current?.getBoundingClientRect();
    return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) };
  };

  const paintBrush = (clientX: number, clientY: number) => {
    const rt = rtRef.current; const gst = gesture.current;
    if (!rt?.land || !hostRef.current || !gst?.painted) return;
    const hp = hostPoint(clientX, clientY);
    const axial = groundAxial(rt, hostRef.current, hp.x, hp.y);
    if (!axial) return;
    const step = 2 * PATCH_RADIUS + 1;
    const ci = Math.round(axial.q * step), cj = Math.round(axial.r * step);
    const brush = Math.max(0, Math.min(4, propsRef.current.paletteBrush ?? 1));
    for (let di = -brush; di <= brush; di++) for (let dj = -brush; dj <= brush; dj++) {
      if ((Math.abs(di) + Math.abs(dj) + Math.abs(di + dj)) / 2 > brush) continue;
      const c = rt.land.columns.get(`${ci + di},${cj + dj}`);
      if (!c) continue;
      const key = `${c.tileId}:${c.i}:${c.j}`;
      if (gst.painted.has(key)) continue;
      gst.painted.set(key, { tileId: c.tileId, i: c.i, j: c.j });
      // GLASS-WRAPPED BRICK (Nigel, 2026-12-23): the
      // highlight wraps the brick itself in glass of the
      // order's colour — no small hex ring drawn over it.
      const bucket = new Bucket();
      // painting over a ghost stack wraps its topmost
      // phantom brick — the layer the next order stacks on
      addPrism(bucket, bucket, c.x, c.y, phantomTop(c), PRISM_R * 1.04, 1);
      const mesh = bucket.build(new THREE.MeshBasicMaterial({
        color: 0xffd700, transparent: true, opacity: 0.34,
        side: THREE.DoubleSide, depthWrite: false, depthTest: true,
      }))!;
      mesh.renderOrder = 7;
      mesh.userData.paletteBrush = true;
      brushRings.current.set(key, mesh);
      rt.ringGroup.add(mesh);
    }
    (window as unknown as Record<string, unknown>).__v08PaletteBrushRings = brushRings.current.size;
  };
  const onPointerDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    if (propsRef.current.summonCompanyArmed && e.button === 0) updateSummonRing(e.clientX, e.clientY);
    try { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* synthetic or released pointer */ }
    if (e.pointerType === "mouse") pointers.current.clear(); // one mouse: stale entries never make a pinch
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const rt = rtRef.current;
    (window as unknown as Record<string, unknown>).__awokinLastPointer =
      { button: e.button, pointerType: e.pointerType, active: buildGhost.active, pointers: pointers.current.size, rt: !!rt };
    // THE LINE: right press while the left hand holds bricks
    // begins the drawn line; the hold itself is untouched.
    if (e.pointerType === "mouse" && e.button === 2 && gesture.current?.kind === "terraform"
        && rt?.tenderHold && hostRef.current) {
      const hp = hostPoint(e.clientX, e.clientY);
      const axial = groundAxial(rt, hostRef.current, hp.x, hp.y);
      if (axial) terraformLine.current = { a: axial, b: axial, sx: hp.x, sy: hp.y };
      return;
    }
    // Build ghost right-click cancels ahead of pinch bookkeeping:
    // a stale pointer entry must never swallow the cancel.
    if (buildGhost.active && e.pointerType === "mouse" && e.button === 2) {
      pointers.current.delete(e.pointerId);
      buildHands.cancel?.();
      return;
    }
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { kind: "pinch", downX: e.clientX, downY: e.clientY, moved: true, active: false, pinchD: Math.hypot(a.x - b.x, a.y - b.y), lineA: null, shift: false, ctrl: false, path: [], axialPath: [] };
      clearBrushRings();
      setOverlay(null);
      return;
    }
    if (pointers.current.size !== 1) return;
    // THE BUILD GHOST owns the hand while a piece is in it
    // (Nigel, 2026-12-26 22:18): left click places, right
    // click cancels; a finger drags the ghost and a tap
    // places. Middle-drag orbit still looks around. Outside
    // build mode nothing here fires.
    if (buildGhost.active && rt && hostRef.current) {
      const hp = hostPoint(e.clientX, e.clientY);
      if (e.pointerType === "mouse" && e.button === 2) { buildHands.cancel?.(); return; }
      if (e.pointerType === "mouse" && e.button === 0) {
        ghostCellAt(rt, hostRef.current, hp.x, hp.y);
        if (buildGhost.kind.startsWith("flatten-")) {
          buildGhost.brush = { gx0: buildGhost.gx, gy0: buildGhost.gy, gx1: buildGhost.gx, gy1: buildGhost.gy };
          buildGhost.brushing = true;
          gesture.current = { downX: e.clientX, downY: e.clientY, moved: false, active: true, pinchD: 0, lineA: null, shift: false, ctrl: false, path: [], axialPath: [], kind: "buildghost" };
          buildHands.changed?.();
          return;
        }
        buildHands.place?.();
        return;
      }
      if (e.pointerType !== "mouse") {
        ghostCellAt(rt, hostRef.current, hp.x, hp.y);
        if (buildGhost.kind.startsWith("flatten-")) {
          buildGhost.brush = { gx0: buildGhost.gx, gy0: buildGhost.gy, gx1: buildGhost.gx, gy1: buildGhost.gy };
          buildGhost.brushing = true;
        }
        gesture.current = { downX: e.clientX, downY: e.clientY, moved: false, active: true, pinchD: 0, lineA: null, shift: false, ctrl: false, path: [], axialPath: [], kind: "buildghost" };
        return;
      }
    }
    if (walkRef.current.active) {
      gesture.current = { downX: e.clientX, downY: e.clientY, moved: false, active: true, pinchD: 0, lineA: null,
        shift: false, ctrl: false, path: [], axialPath: [], kind: "walklook" };
      return;
    }
    // Click a standing door: step inside (Scale B).
    if (!buildGhost.active && rt && hostRef.current && (e.pointerType !== "mouse" || e.button === 0)) {
      const hp = hostPoint(e.clientX, e.clientY);
      const pt = groundPoint(rt, hostRef.current, hp.x, hp.y);
      const nearDoor = pt && (propsRef.current.snapBuild?.buildings ?? []).some((b) => b.pieces.some((pc) => {
        if (!["door", "gate", "double-door"].includes(pc.kind) || pc.state !== "standing") return false;
        const cx = (pc.gx * 3 + 1.5) * LATTICE_S, cy = (pc.gy * 3 + 1.5) * LATTICE_S;
        const ex = cx + (pc.rot === 1 ? 1.5 * LATTICE_S : pc.rot === 3 ? -1.5 * LATTICE_S : 0);
        const ey = cy + (pc.rot === 0 ? 1.5 * LATTICE_S : pc.rot === 2 ? -1.5 * LATTICE_S : 0);
        return Math.hypot(pt.x - ex, pt.y - ey) < 0.75;
      }));
      if (nearDoor && enterWalkInside()) return;
    }
    // Build menu open, no piece in hand: a click names the
    // building / shrine / tree standing there (its door).
    if (buildGhost.menuOpen && !buildGhost.active && rt && hostRef.current
        && (e.pointerType !== "mouse" || e.button === 0)) {
      const hp = hostPoint(e.clientX, e.clientY);
      const pt = groundPoint(rt, hostRef.current, hp.x, hp.y);
      if (pt) {
        buildHands.worldClick?.(Math.floor(pt.x / LATTICE_S / BUILD_CELL), Math.floor(pt.y / LATTICE_S / BUILD_CELL));
        return;
      }
    }
    const base = { downX: e.clientX, downY: e.clientY, moved: false, active: false, pinchD: 0, lineA: null as { q: number; r: number } | null, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, path: [] as { x: number; y: number }[], axialPath: [] as { q: number; r: number }[] };
    // BUILD PALETTE: a tool in hand, the left hand / finger
    // paints columns with the brush.
    if (propsRef.current.paletteArmed && rt && hostRef.current
        && (e.pointerType !== "mouse" || e.button === 0)) {
      gesture.current = { ...base, kind: "palette", active: true, painted: new Map() };
      paintBrush(e.clientX, e.clientY);
      return;
    }
    // TENDER TERRAFORM: armed, the left hand / finger holds
    // the point — bricks pull out and orbit it until release.
    if (propsRef.current.tenderTerraformArmed && rt && hostRef.current
        && (e.pointerType !== "mouse" || e.button === 0)) {
      gesture.current = { ...base, kind: "terraform", active: true };
      const hp = hostPoint(e.clientX, e.clientY);
      const axial = groundAxial(rt, hostRef.current, hp.x, hp.y);
      if (axial) {
        const ci = axial.q * 17, cj = axial.r * 17;
        void propsRef.current.onTenderTerraformLift?.(ci, cj).then((bricks) => {
          if (!bricks?.length || gesture.current?.kind !== "terraform") {
            // released before the lift answered: settle at once
            if (bricks?.length) void propsRef.current.onTenderTerraformDrop?.(bricks.map((b) => b.id), ci, cj);
            return;
          }
          const hold = { bricks: [] as { id: number; grp: THREE.Group; phase: number }[], i: ci, j: cj };
          bricks.forEach((b, k) => {
            const skin: Skin = b.element === "root" ? "grass" : b.element === "stone" ? "rock"
              : b.element === "sky" ? "skyrock" : b.element === "tide" ? "wetrock"
              : b.element === "fire" ? "clay" : "dirt";
            const grp = new THREE.Group();
            const topB = new Bucket(), sideB = new Bucket();
            addPrism(topB, skin === "grass" ? sideB : topB, 0, 0, 1, PRISM_R, MATTER[skin].span);
            const tm = topB.build(rt.mats[skin]); if (tm) grp.add(tm);
            if (skin === "grass") { const sm = sideB.build(rt.mats.dirt); if (sm) grp.add(sm); }
            rt.figureGroup.add(grp);
            hold.bricks.push({ id: b.id, grp, phase: (k / Math.max(1, bricks.length)) * Math.PI * 2 });
          });
          rt.tenderHold = hold;
          (window as unknown as Record<string, unknown>).__v08TenderTerraform = { held: bricks.length, at: Date.now() };
        }).catch(() => { /* Territory speaks the refusal */ });
      }
      return;
    }
    if (e.pointerType === "mouse") {
      if (e.button === 1) {
        e.preventDefault(); // a middle press must not wake the browser's autoscroll
        gesture.current = { ...base, kind: "orbit" };
      } else if (e.button === 2) {
        // RIGHT-DRAG ORDERS (Nigel, 2026-12-26): with Awokin
        // chosen — a selected company or any selection — or
        // a March armed, the right-drag is the line, drawn
        // freely; the release orders them along it. An
        // unmoved right press is the click (cast-cancel,
        // then the chosen march, then the wheel).
        if ((propsRef.current.pendingMarchIds?.length || propsRef.current.selectedIds?.length) && rt && hostRef.current) {
          const hp = hostPoint(e.clientX, e.clientY);
          const ax = groundAxial(rt, hostRef.current, hp.x, hp.y);
          gesture.current = { ...base, kind: "line", lineA: ax, path: [hp], axialPath: ax ? [ax] : [] };
        } else {
          gesture.current = { ...base, kind: "right" };
        }
      } else if (e.button === 0) {
        // LEFT CHOOSES (Nigel, 2026-12-26): a left press
        // begins the choosing band; an unmoved release is
        // the tap that selects, reselects, or — on the map
        // — deselects. Orders ride the right hand.
        gesture.current = { ...base, kind: "band" };
      } else {
        gesture.current = { ...base, kind: "right", moved: true }; // back/forward buttons: spent
      }
      return;
    }
    // A finger or pencil: a drag beginning on one of my own
    // Awokin chooses the company; from anywhere else it moves
    // the camera, so choosing never steals ordinary looking.
    const hp = hostPoint(e.clientX, e.clientY);
    const onAwokin = !!propsRef.current.terraformMode || !!(rt && hostRef.current && pickFigureKey(rt, hostRef.current, hp.x, hp.y)?.startsWith("aw:"));
    gesture.current = { ...base, kind: onAwokin ? "band" : "orbit" };
    // Long-press order, armed only while a choosing stands
    // and no palette/terraform hand is in play.
    clearLongPress();
    if ((propsRef.current.selectedIds?.length || propsRef.current.pendingMarchIds?.length)
        && !propsRef.current.terraformMode && !propsRef.current.paletteArmed
        && !propsRef.current.tenderTerraformArmed && rt && hostRef.current) {
      const cx = e.clientX, cy = e.clientY;
      const timer = window.setTimeout(() => {
        if (!longPress.current || gesture.current?.moved) return;
        longPress.current.fired = true;
        const host = hostRef.current; const r = rtRef.current;
        if (!host || !r) return;
        const hp2 = hostPoint(cx, cy);
        const axial = groundAxial(r, host, hp2.x, hp2.y);
        (window as unknown as Record<string, unknown>).__v08LastLongPressOrder = { axial, at: Date.now() };
        if (axial) propsRef.current.onRightClickGround?.(cx, cy, axial);
      }, 550);
      longPress.current = { timer, x: cx, y: cy, fired: false };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    e.stopPropagation();
    const rt = rtRef.current; if (!rt) return;
    if (propsRef.current.summonCompanyArmed) updateSummonRing(e.clientX, e.clientY);
    if (buildGhost.active && hostRef.current && (e.pointerType === "mouse" || gesture.current?.kind === "buildghost")) {
      const hp = hostPoint(e.clientX, e.clientY);
      ghostCellAt(rt, hostRef.current, hp.x, hp.y);
      if (buildGhost.brushing && buildGhost.brush) {
        buildGhost.brush.gx1 = buildGhost.gx; buildGhost.brush.gy1 = buildGhost.gy;
        buildHands.changed?.();
      }
      if (e.pointerType !== "mouse") {
        const gst0 = gesture.current;
        if (gst0 && Math.hypot(e.clientX - gst0.downX, e.clientY - gst0.downY) > 12) gst0.moved = true;
        return;
      }
    }
    const prev = pointers.current.get(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const gst = gesture.current; if (!gst || !prev) return;
    if (longPress.current && !longPress.current.fired
        && Math.hypot(e.clientX - longPress.current.x, e.clientY - longPress.current.y) > 9) clearLongPress();
    if (gst.kind === "palette") { gst.moved = true; paintBrush(e.clientX, e.clientY); return; }
    if (gst.kind === "terraform") {
      gst.moved = true;
      if (terraformLine.current && hostRef.current) {
        const hp = hostPoint(e.clientX, e.clientY);
        const axial = groundAxial(rt, hostRef.current, hp.x, hp.y);
        if (axial) terraformLine.current.b = axial;
        setOverlay({ kind: "line", x0: terraformLine.current.sx, y0: terraformLine.current.sy,
          x1: hp.x, y1: hp.y, n: rt.tenderHold?.bricks.length ?? 1 });
      }
      if (rt.tenderHold && !rt.tenderHold.loosed && hostRef.current) {
        const hp = hostPoint(e.clientX, e.clientY);
        const axial = groundAxial(rt, hostRef.current, hp.x, hp.y);
        if (axial) { rt.tenderHold.i = axial.q * 17; rt.tenderHold.j = axial.r * 17; }
      }
      return;
    }
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    const dist = Math.hypot(e.clientX - gst.downX, e.clientY - gst.downY);
    if (gst.kind === "walklook") {
      walkRef.current.yaw -= dx * 0.005;
      walkRef.current.pitch = clamp(walkRef.current.pitch - dy * 0.004, -1.1, 1.1);
      gst.moved = true; return;
    }
    if (gst.kind === "pinch" && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (gst.pinchD > 0 && d > 0) rt.goal.radius = clamp(rt.goal.radius * (gst.pinchD / d), 14, 420);
      gst.pinchD = d;
      panBy(rt, dx / 2, dy / 2);
      return;
    }
    if (gst.kind === "band") {
      if (!gst.active && dist < 9) return;
      gst.active = true; gst.moved = true;
      const a = hostPoint(gst.downX, gst.downY), b = hostPoint(e.clientX, e.clientY);
      if (propsRef.current.terraformMode) {
        // the lasso: the hand's own path, closed on release
        if (!gst.path.length) gst.path.push(a);
        const last = gst.path[gst.path.length - 1];
        if (Math.hypot(b.x - last.x, b.y - last.y) >= 4) gst.path.push(b);
        setOverlay({ kind: "lasso", pts: [...gst.path] });
      } else {
        setOverlay({ kind: "band", x0: a.x, y0: a.y, x1: b.x, y1: b.y });
      }
      return;
    }
    if (gst.kind === "line" || gst.kind === "marchline") {
      if (dist > (gst.kind === "marchline" ? 9 : 6)) gst.moved = true;
      if (!gst.moved) return;
      gst.active = true;
      const b = hostPoint(e.clientX, e.clientY);
      const last = gst.path[gst.path.length - 1];
      if (!last || Math.hypot(b.x - last.x, b.y - last.y) >= 4) {
        gst.path.push(b);
        if (hostRef.current) {
          const ax = groundAxial(rt, hostRef.current, b.x, b.y);
          if (ax) gst.axialPath.push(ax);
        }
      }
      setOverlay({ kind: "marchpath", pts: [...gst.path],
        n: propsRef.current.pendingMarchIds?.length ?? propsRef.current.marchDefaultIds?.length ?? 1 });
      return;
    }
    if (gst.kind === "right") { if (dist > 6) gst.moved = true; return; }
    // orbit
    if (dist > 3) gst.moved = true;
    if (!gst.moved) return;
    rt.goal.az -= dx * 0.0052;
    rt.goal.el = clamp(rt.goal.el + dy * 0.0042, -0.42, 1.38); // below the horizon too: the one-edge land's underside must be viewable (Nigel, 2026-12-10)
  };
  const endPointer = (e: React.PointerEvent, cancelled = false) => {
    e.stopPropagation();
    const rt = rtRef.current;
    if (gesture.current?.kind === "buildghost") {
      const gst0 = gesture.current;
      gesture.current = null;
      pointers.current.delete(e.pointerId);
      if (!cancelled && buildGhost.active && buildGhost.brushing) {
        buildGhost.brushing = false;
        buildHands.place?.();
      } else if (!cancelled && !gst0.moved && buildGhost.active) buildHands.place?.();
      return;
    }
    // Right release looses the line: bricks stand evenly
    // across it. The left hand still holds the gesture; its
    // later release finds the bricks settled and drops none.
    if (e.pointerType === "mouse" && e.button === 2 && terraformLine.current && rt?.tenderHold) {
      pointers.current.delete(e.pointerId); // free the press, or every later right-click reads as a second finger (Nigel 2026-12-22)
      const { a, b } = terraformLine.current;
      terraformLine.current = null;
      setOverlay(null);
      const bricks = rt.tenderHold.bricks;
      const points = bricks.map((_, k) => {
        const t = bricks.length === 1 ? 0.5 : k / (bricks.length - 1);
        return { i: (a.q + (b.q - a.q) * t) * 17, j: (a.r + (b.r - a.r) * t) * 17 };
      });
      (window as unknown as Record<string, unknown>).__v08TenderTerraform = { held: 0, line: points.length, at: Date.now() };
      // FALLING-BRICK GRAVITY: the bricks orbit until the
      // server settles them, then fall on its served flights.
      const loose = propsRef.current.onTenderTerraformLine?.(bricks.map((x) => x.id), points);
      rt.tenderHold.loosed = true; // orbit stands; left release drops none
      void loose?.then((flights) => { if (rt.tenderHold?.bricks === bricks) rt.tenderHold = null; looseHeldBricks(rt, bricks, flights ?? []); })
        .catch(() => { if (rt.tenderHold?.bricks === bricks) rt.tenderHold = null; looseHeldBricks(rt, bricks, []); });
      return;
    }
    if (e.pointerType === "mouse" && e.button === 2 && gesture.current?.kind === "terraform") { pointers.current.delete(e.pointerId); return; }
    const gst = gesture.current;
    const longPressFired = !!longPress.current?.fired;
    clearLongPress();
    const wasSingle = pointers.current.size === 1;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) return;
    gesture.current = null;
    clearBrushRings();
    setOverlay(null);
    if (!cancelled && wasSingle && gst && rt && hostRef.current && !longPressFired) {
      const host = hostRef.current;
      const hp = hostPoint(e.clientX, e.clientY);
      const p = propsRef.current;
      if (gst.kind === "palette") {
        const cols = [...(gst.painted?.values() ?? [])];
        (window as unknown as Record<string, unknown>).__v08LastPalettePaint = { cols, at: Date.now() };
        if (cols.length) p.onPalettePaint?.(cols);
      } else if (gst.kind === "terraform") {
        const axial = groundAxial(rt, host, hp.x, hp.y);
        const ci = axial ? axial.q * 17 : (rt.tenderHold?.i ?? 0);
        const cj = axial ? axial.r * 17 : (rt.tenderHold?.j ?? 0);
        if (rt.tenderHold && rt.tenderHold.bricks.length && !rt.tenderHold.loosed) {
          rt.tenderHold.i = ci; rt.tenderHold.j = cj;
          const bricks = rt.tenderHold.bricks;
          const loose = p.onTenderTerraformDrop?.(bricks.map((b) => b.id), ci, cj);
          // orbit stands until the served flights land, then
          // gravity takes the same bricks (advanceFalling)
          void loose?.then((flights) => { if (rt.tenderHold?.bricks === bricks) rt.tenderHold = null; looseHeldBricks(rt, bricks, flights ?? []); })
            .catch(() => { if (rt.tenderHold?.bricks === bricks) rt.tenderHold = null; looseHeldBricks(rt, bricks, []); });
        }
      } else if (gst.kind === "band" && gst.active) {
        // The wardens inside the band are chosen, where they
        // are DRAWN standing (the glide's own place): feet or
        // mid-body inside the box, so a box drawn round the
        // figures gathers them even when its lower edge cuts
        // above their feet.
        const a = hostPoint(gst.downX, gst.downY);
        const x0 = Math.min(a.x, hp.x), x1 = Math.max(a.x, hp.x);
        const y0 = Math.min(a.y, hp.y), y1 = Math.max(a.y, hp.y);
        const inside = (pt: { x: number; y: number } | null) => !!pt && pt.x >= x0 && pt.x <= x1 && pt.y >= y0 && pt.y <= y1;
        const ids: number[] = [];
        for (const pl of p.placements) {
          const g = rt.glides.get(`aw:${pl.awakenedId}`);
          if (!g) continue;
          if (inside(projectWorld(rt, host, g.spr.position)) ||
              inside(projectWorld(rt, host, g.spr.position.clone().add(new THREE.Vector3(0, 0, AWOKIN_FIGURE_H))))) ids.push(pl.awakenedId);
        }
        (window as unknown as Record<string, unknown>).__v08LastBand = { ids, at: Date.now() };
        if (p.terraformMode && rt.land) {
          // the lasso closes itself: every column whose top
          // stands inside the drawn shape is chosen, across
          // territories; cursed and still-building ground is
          // left out of the shape, as the band left it.
          const pts = [...gst.path, hp];
          const inShape = (pt: { x: number; y: number } | null) => {
            if (!pt || pts.length < 3) return false;
            let hit = false;
            for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
              const pa = pts[a], pb = pts[b];
              if ((pa.y > pt.y) !== (pb.y > pt.y) &&
                  pt.x < ((pb.x - pa.x) * (pt.y - pa.y)) / (pb.y - pa.y) + pa.x) hit = !hit;
            }
            return hit;
          };
          const cols: { tileId: number; i: number; j: number }[] = [];
          const tileById = new Map(p.tiles.map((t) => [t.id, t]));
          // TOP LAYER ONLY (Nigel, 2026-12-11): a lasso was
          // gathering every height layer inside the shape.
          // Selection takes only the topmost layer of hexes in
          // the drawn shape — one top hex per column, at the
          // highest top the shape touches; lower layers inside
          // the same outline are left out of the orders.
          const candidates: { tileId: number; i: number; j: number; top: number }[] = [];
          // OCCLUSION (Nigel, 2026-12-11): selection must not
          // reach through the island — a hex hidden behind the
          // island mass from this eye is not chosen. March the
          // eye-to-hex ray against the column mass itself.
          const cell = Math.max(LATTICE_S, 0.01);
          const mass = new Map<string, { x: number; y: number; top: number; bottom: number; i: number; j: number }[]>();
          for (const c of rt.land.tiles.flatMap((g) => g.columns)) {
            const key = `${Math.round(c.x / cell)},${Math.round(c.y / cell)}`;
            // ghost stacks occlude as the solid glass they
            // draw as — selection never reaches through one
            const arr = mass.get(key) ?? []; arr.push({ ...c, top: phantomTop(c) }); mass.set(key, arr);
          }
          // A point of a top face is hidden only when the
          // eye's ray to THAT point truly enters another
          // column's hex footprint below its top — the exact
          // cell, not a circle wider than the apothem (the
          // old march refused rays passing beside a tower).
          const pointOccluded = (tx: number, ty: number, tz: number, selfI: number, selfJ: number) => {
            const eye = rt.camera.position;
            const dx = tx - eye.x, dy = ty - eye.y, dz = tz - eye.z;
            const dist = Math.hypot(dx, dy, dz);
            const steps = Math.min(900, Math.max(8, Math.ceil(dist / (cell * 0.35))));
            for (let sIdx = 1; sIdx < steps; sIdx++) {
              const f = sIdx / steps;
              if (f > 0.99) break;
              const px = eye.x + dx * f, py = eye.y + dy * f, pz = eye.z + dz * f;
              const gx = Math.round(px / cell), gy = Math.round(py / cell);
              for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
                for (const m of mass.get(`${gx + ox},${gy + oy}`) ?? []) {
                  if (m.i === selfI && m.j === selfJ) continue;
                  if (pz < hexZ(m.top) - 0.005 && pz > hexZ(m.bottom - 1)
                      && hexCellContains(px - m.x, py - m.y, 0.99))
                    return true;
                }
              }
            }
            return false;
          };
          const occluded = (c: { x: number; y: number; top: number; i: number; j: number }) =>
            pointOccluded(c.x, c.y, hexZ(c.top) + 0.02, c.i, c.j);
          // THE TOP FACE, NOT ONLY ITS CENTRE (Nigel,
          // 2026-12-15): a low top beside a tower shows most
          // of its face while its centre stands in the
          // tower's shadow — centre-only testing phased the
          // selection through it. Sample centre, corners and
          // edge-mids (inset); any sample inside the shape
          // and in sight chooses the column.
          const topSamples = (c: { x: number; y: number; top: number }) => {
            const z = hexZ(c.top);
            const out = [{ x: c.x, y: c.y, z }];
            for (let k = 0; k < 6; k++) {
              out.push({ x: c.x + CORNERS[k][0] * PRISM_R * 0.72, y: c.y + CORNERS[k][1] * PRISM_R * 0.72, z });
              const k2 = (k + 1) % 6;
              out.push({ x: c.x + (CORNERS[k][0] + CORNERS[k2][0]) / 2 * PRISM_R * 0.8,
                         y: c.y + (CORNERS[k][1] + CORNERS[k2][1]) / 2 * PRISM_R * 0.8, z });
            }
            return out;
          };
          const shapeBox = {
            x0: Math.min(...pts.map((q) => q.x)) - 24, x1: Math.max(...pts.map((q) => q.x)) + 24,
            y0: Math.min(...pts.map((q) => q.y)) - 24, y1: Math.max(...pts.map((q) => q.y)) + 24,
          };
          const refused = new Set<string>();
          for (const c of rt.land.tiles.flatMap((g) => g.columns)) {
            const t = tileById.get(c.tileId);
            if (!t) continue;
            // the lasso takes the topmost drawn hex — a
            // ghost stack's top phantom brick, so circling
            // the ghosts chooses their columns for the next
            // Raise layer on the stack
            const effTop = phantomTop(c);
            const centrePt = projectWorld(rt, host, new THREE.Vector3(c.x, c.y, hexZ(effTop)));
            if (!centrePt || centrePt.x < shapeBox.x0 || centrePt.x > shapeBox.x1
                || centrePt.y < shapeBox.y0 || centrePt.y > shapeBox.y1) continue;
            const inPts = topSamples({ ...c, top: effTop }).filter((s) =>
              inShape(projectWorld(rt, host, new THREE.Vector3(s.x, s.y, s.z))));
            if (!inPts.length) continue;
            // Cursed columns are selectable: Purify marks
            // are their order (Nigel, 2026-12-17). Raise/
            // Mine on them is refused at the mark door.
            if ((t.buildStage ?? 0) >= 1 && (t.buildStage ?? 0) <= 4) { refused.add("territory still building takes no orders until it stands complete"); continue; }
            if ((t as any).founding) { refused.add("founding territory takes no orders until its columns stand complete"); continue; }
            if ((t as any).baked) { refused.add("baked-sealed ground takes no orders"); continue; }
            if (!inPts.some((s) => !pointOccluded(s.x, s.y, s.z + 0.02, c.i, c.j))) {
              refused.add("ground hidden behind the island was left out — turn the view to reach it"); continue;
            }
            candidates.push({ tileId: c.tileId, i: c.i, j: c.j, top: effTop });
          }
          // TOP HEX OF EACH COLUMN (Nigel, 2026-12-15: "why
          // can't some tiles select"): top-layer law means
          // each column's own top hex — NOT only columns at
          // the shape's single highest top, which silently
          // excluded most varied land.
          const seen = new Set<string>();
          for (const c of candidates) {
            const key = `${c.tileId}:${c.i}:${c.j}`;
            if (seen.has(key)) continue;
            seen.add(key);
            cols.push({ tileId: c.tileId, i: c.i, j: c.j });
          }
          for (const gt of rt.land.tiles) {
            if (gt.columns.length) continue;
            if (inShape(projectWorld(rt, host, new THREE.Vector3(gt.cx, gt.cy, hexZ(gt.crown)))))
              refused.add("founding territory takes no orders until its columns stand complete");
          }
          for (const g of ghostHexes(p)) {
            const wpt = axialWorld(g.q, g.r);
            const ptsG = [{ x: wpt.x, y: wpt.y },
              ...CORNERS.map(([cx, cy]) => ({ x: wpt.x + cx * TILE_PRISM_R * 0.8, y: wpt.y + cy * TILE_PRISM_R * 0.8 }))];
            if (ptsG.some((pt) => inShape(projectWorld(rt, host, new THREE.Vector3(pt.x, pt.y, hexZ(0)))))
                && !occluded({ x: wpt.x, y: wpt.y, top: 0, i: Number.MAX_SAFE_INTEGER, j: g.r }))
              cols.push({ tileId: 0, i: g.q, j: g.r });
          }
          (window as unknown as Record<string, unknown>).__v08LastTerraformLasso = { cols, pts: pts.length, at: Date.now() };
          // a short drag is a tap that drifted, not an empty
          // lasso silently clearing the selection
          if (!cols.length && pts.length < 6) dispatchTap(rt, host, hp.x, hp.y, { shift: gst.shift, ctrl: gst.ctrl });
          else p.onTerraformLasso?.(cols, { shift: gst.shift, ctrl: gst.ctrl }, [...refused]);
        } else {
          p.onBandSelect?.(ids, e.clientX, e.clientY);
        }
      } else if (gst.kind === "marchline" && !gst.moved) {
        dispatchTap(rt, host, hp.x, hp.y, { shift: gst.shift, ctrl: gst.ctrl });
      } else if (gst.kind === "band" || (gst.kind === "orbit" && e.pointerType !== "mouse" && !gst.moved)) {
        // an unmoved left click, or a finger's tap, is a tap
        dispatchTap(rt, host, hp.x, hp.y, { shift: gst.shift, ctrl: gst.ctrl });
      } else if ((gst.kind === "line" || gst.kind === "marchline") && gst.moved) {
        const b = groundAxial(rt, host, hp.x, hp.y);
        const pts = b ? [...gst.axialPath, b] : gst.axialPath;
        if (pts.length > 1 && p.onMarchFreehand) p.onMarchFreehand(pts);
        else if (gst.lineA && b) p.onMarchLine?.(gst.lineA, b);
      } else if ((gst.kind === "right" || gst.kind === "line") && !gst.moved) {
        // An unmoved right press is the right-click: with a
        // company chosen it orders them there (Nigel,
        // 2026-12-26); with a March armed from the wheel it
        // leaves the March armed, as before; with nothing
        // chosen the wheel opens (Territory's precedence).
        if (!p.pendingMarchIds?.length) {
          const axial = groundAxial(rt, host, hp.x, hp.y);
          if (axial) p.onRightClickGround?.(e.clientX, e.clientY, axial);
        }
      }
      // a moved right press is simply spent, as at home
    }
    if (rt) scheduleTierCheck(rt);
  };
  useEffect(() => {
    const host = hostRef.current; if (!host) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const rt = rtRef.current; if (!rt) return;
      // THE BUILD GHOST: wheel moves the piece up/down a
      // floor, wheel+Shift rotates it (Nigel, 2026-12-26).
      // Zoom stands aside only while a piece is in hand.
      if (buildGhost.active) {
        const dir = e.deltaY < 0 ? 1 : -1;
        if (e.shiftKey) {
          const rc = rotCountFor(buildGhost.kind); buildGhost.rot = (buildGhost.rot + dir + rc) % rc;
          buildGhost.manualRot = true;
        } else if (!buildGhost.kind.startsWith("foundation") && buildGhost.kind !== "alchemy-shrine"
            && !["plant-tree", "cut-tree", "quarry-stone"].includes(buildGhost.kind)) {
          buildGhost.level = Math.max(1, Math.min(6, buildGhost.level + dir));
        }
        buildHands.changed?.();
        return;
      }
      // ZOOM TO THE POINTER (Nigel, 2026-12-11): the camera
      // is freed from centre-zoom — the ground point under
      // the cursor stays under the cursor as radius changes,
      // so zooming dollies toward what the Tender points at.
      const rect = host.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      const ray = rayAt(rt, host, px, py);
      let pt: THREE.Vector3 | null = null;
      if (rt.hitMesh) {
        const hits = ray.intersectObject(rt.hitMesh, false);
        if (hits.length) pt = hits[0].point;
      }
      if (!pt) {
        const v = new THREE.Vector3();
        if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), rt.goal.tz), v)) pt = v;
      }
      const oldR = rt.goal.radius;
      rt.goal.radius = clamp(oldR * (e.deltaY > 0 ? 1.12 : 0.89), 14, 420);
      if (pt && Math.hypot(pt.x - rt.goal.tx, pt.y - rt.goal.ty) > 260) pt = null;
      if (pt && oldR > 0) {
        const f = 1 - rt.goal.radius / oldR;
        rt.goal.tx = clamp(rt.goal.tx + (pt.x - rt.goal.tx) * f, -400, 400);
        rt.goal.ty = clamp(rt.goal.ty + (pt.y - rt.goal.ty) * f, -400, 400);
      }
      (window as unknown as Record<string, unknown>).__v08LastZoom = {
        px, py, point: pt ? { x: pt.x, y: pt.y } : null,
        goal: { ...rt.goal }, at: Date.now(),
      };
      scheduleTierCheck(rt);
    };
    host.addEventListener("wheel", wheel, { passive: false });
    return () => host.removeEventListener("wheel", wheel);
  }, []);

  /* WASD walks the TENDER in this seat (Nigel, 2026-12-11:
     "wasd should not move the screen it should move the
     tender"); the arrows still move the VIEW, ground-relative
     to where the camera looks. The stride direction is
     camera-relative — W is away from the camera at any
     azimuth — converted through the axial lattice into
     Territory's screen reckoning, where the stride engine
     walks, collides and reports the anchor sequenced. The
     compass speaks through cameraCtlRef to the same camera. */
  useEffect(() => {
    const held = new Set<string>();
    const KEYS = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"]);
    // WASD BY DEFAULT ON GAME OPEN (Nigel, 2026-12-14): the
    // game takes keyboard focus as it stands — no click
    // first. A text field already holding focus keeps it:
    // typing in inputs/chat is never stolen (the key
    // handler below also refuses text targets outright).
    const active = document.activeElement as HTMLElement | null;
    const typing = !!active && (active.tagName === "INPUT" ||
      active.tagName === "TEXTAREA" || active.tagName === "SELECT" ||
      active.isContentEditable);
    if (!typing) {
      try { window.focus(); } catch { /* the host focus below is the road */ }
      hostRef.current?.focus({ preventScroll: true });
    }
    const isText = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
    };
    const CODE_KEYS: Record<string, string> = { KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d" };
    const down = (e: KeyboardEvent) => {
      if (e.key === "Escape" && walkRef.current.active) { exitWalkInside(); return; }
      const k = CODE_KEYS[e.code] ?? e.key.toLowerCase();
      if (!KEYS.has(k) || e.ctrlKey || e.metaKey || e.altKey || isText(e)) return;
      e.preventDefault();
      held.add(k);
    };
    const up = (e: KeyboardEvent) => held.delete(CODE_KEYS[e.code] ?? e.key.toLowerCase());
    const blur = () => { held.clear(); const r = propsRef.current.tenderStrideRef; if (r) r.current = null; };
    const iv = window.setInterval(() => {
      const rt = rtRef.current;
      if (!rt) return;
      const aRight = (held.has("arrowright") ? 1 : 0) - (held.has("arrowleft") ? 1 : 0);
      const aFwd = (held.has("arrowup") ? 1 : 0) - (held.has("arrowdown") ? 1 : 0);
      if (aRight || aFwd) { moveView(rt, aRight, aFwd, rt.goal.radius * 0.025); scheduleTierCheck(rt); }
      const joy = propsRef.current.tenderJoystickRef?.current;
      const right = (held.has("d") ? 1 : 0) - (held.has("a") ? 1 : 0) + (joy?.x ?? 0);
      const fwd = (held.has("w") ? 1 : 0) - (held.has("s") ? 1 : 0) - (joy?.y ?? 0);
      if (walkRef.current.active) {
        const w = walkRef.current;
        // WALK INSIDE, ALL LEVELS (gap pieces, 2026-12-28):
        // eye height follows the floor under it — stairs,
        // spiral, ramp and ladder climb level to level;
        // hatch/glass/balcony/watchtower decks are floors;
        // an open hatch is a hole. Wall segments read the
        // level the eye stands on; open gate/double-door/
        // portcullis/door and the arch pass at the centre,
        // shut ones and half/low/palisade/spike/barricade/
        // crenellated walls block.
        const bld = (propsRef.current.snapBuild?.buildings ?? []).find((b) => b.id === w.buildingId);
        const pieces = (bld?.pieces ?? []).filter((pc) => pc.state === "standing");
        const H = SNAP_LEVEL_H, cellW = 3 * LATTICE_S;
        const base = hexZ(w.datumEighths / 8) + FOUND_H;
        const eyeFloor = w.z - 1.05;
        const lvl = Math.max(1, Math.min(6, Math.round((eyeFloor - base) / H) + 1));
        const centre = (pc: typeof pieces[0]) => ({
          cx: (pc.gx * 3 + 1.5) * LATTICE_S, cy: (pc.gy * 3 + 1.5) * LATTICE_S });
        const edgeC = (pc: typeof pieces[0]) => {
          const { cx, cy } = centre(pc);
          return { cx, cy,
            ex: cx + (pc.rot === 1 ? cellW / 2 : pc.rot === 3 ? -cellW / 2 : 0),
            ey: cy + (pc.rot === 0 ? cellW / 2 : pc.rot === 2 ? -cellW / 2 : 0) };
        };
        const floorAt = (x: number, y: number): number => {
          // Highest floor the eye can step onto (within a
          // step-up of where it stands) — a rising stair
          // tread is always just above the eye, a ceiling
          // slab a full level above never is.
          let best = base;
          const consider = (cand: number) => {
            if (cand <= eyeFloor + 0.6 && cand > best) best = cand;
            else if (best === base && cand < base) best = cand;
          };
          for (const pc of pieces) {
            const { cx, cy } = centre(pc);
            const dx = x - cx, dy = y - cy;
            const inCell = Math.abs(dx) <= cellW / 2 && Math.abs(dy) <= cellW / 2;
            if ((pc.kind === "stairs" || pc.kind === "ramp") && inCell) {
              const d = [[0, 1], [1, 0], [0, -1], [-1, 0]][pc.rot];
              const t = Math.max(0, Math.min(1, 0.5 + (dx * d[0] + dy * d[1]) / cellW));
              consider(base + (pc.level - 1) * H + t * H);
            } else if (pc.kind === "spiral-stairs" && inCell && Math.hypot(dx, dy) > 0.12) {
              const rotA = [0, -Math.PI / 2, Math.PI, Math.PI / 2][pc.rot];
              let a = Math.atan2(dy, dx) - rotA;
              a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
              const t = a / (Math.PI * 2);
              for (const k of [-1, 0, 1]) consider(base + (pc.level - 1 + k) * H + t * H);
            } else if (inCell && (pc.kind === "floor" || pc.kind === "glass-floor"
              || (pc.kind === "floor-hatch" && !pc.doorOpen) || pc.kind === "watchtower-platform")) {
              consider(base + pc.level * H);
            } else if (pc.kind === "balcony") {
              const { ex, ey } = edgeC(pc);
              const d = [[0, 1], [1, 0], [0, -1], [-1, 0]][pc.rot];
              const v = (x - ex) * d[0] + (y - ey) * d[1];
              const u = (x - ex) * -d[1] + (y - ey) * d[0];
              if (Math.abs(u) <= cellW / 2 && v >= -0.05 && v <= 0.68)
                consider(base + (pc.level - 1) * H);
            }
          }
          return best;
        };
        if (right || fwd) {
          const n = Math.hypot(right, fwd) || 1, step = 1.7 * 0.05;
          const fx = Math.cos(w.yaw), fy = Math.sin(w.yaw), rx = -Math.sin(w.yaw), ry = Math.cos(w.yaw);
          const mx = (fx * fwd + rx * right) / n * step, my = (fy * fwd + ry * right) / n * step;
          const segs: [number, number, number, number][] = [];
          const BLOCK = ["wall", "window", "door", "gate", "double-door", "portcullis",
            "half-wall", "low-wall", "arch-wall", "gable-end", "palisade-wall",
            "spike-wall", "barricade", "crenellated-wall"];
          for (const pc of pieces) {
            if (pc.level !== lvl) continue;
            if (BLOCK.includes(pc.kind)) {
              const { ex, ey } = edgeC(pc);
              const horiz = pc.rot === 0 || pc.rot === 2, half = cellW / 2;
              const openGap = pc.kind === "arch-wall"
                || (["door", "gate", "double-door", "portcullis"].includes(pc.kind) && pc.doorOpen);
              if (openGap) {
                const gap = 0.34;
                if (horiz) segs.push([ex - half, ey, ex - gap, ey], [ex + gap, ey, ex + half, ey]);
                else segs.push([ex, ey - half, ex, ey - gap], [ex, ey + gap, ex, ey + half]);
              } else if (horiz) segs.push([ex - half, ey, ex + half, ey]);
              else segs.push([ex, ey - half, ex, ey + half]);
            } else if (pc.kind === "chimney" || pc.kind === "beam-vertical" || pc.kind === "corner-post") {
              const { cx, cy } = pc.kind === "chimney" ? centre(pc)
                : { cx: centre(pc).cx + (pc.rot === 1 || pc.rot === 2 ? cellW / 2 : -cellW / 2),
                    cy: centre(pc).cy + (pc.rot === 0 || pc.rot === 1 ? cellW / 2 : -cellW / 2) };
              segs.push([cx, cy, cx, cy]);
            }
          }
          const clear = (x: number, y: number) => segs.every(([x1, y1, x2, y2]) => {
            const vx = x2 - x1, vy = y2 - y1, len2 = vx * vx + vy * vy || 1;
            const t = Math.max(0, Math.min(1, ((x - x1) * vx + (y - y1) * vy) / len2));
            return Math.hypot(x - (x1 + vx * t), y - (y1 + vy * t)) >= 0.16;
          });
          if (clear(w.x + mx, w.y)) w.x += mx;
          if (clear(w.x, w.y + my)) w.y += my;
          // Ladder: moving into it climbs, moving away descends.
          let onLadder = false;
          for (const pc of pieces) {
            if (pc.kind !== "ladder") continue;
            const { ex, ey } = edgeC(pc);
            const d = [[0, 1], [1, 0], [0, -1], [-1, 0]][pc.rot];
            const dist = Math.hypot(w.x - ex, w.y - ey);
            const lo = base + (pc.level - 1) * H + 1.05, hi = base + pc.level * H + 1.05;
            if (dist < 0.55 && w.z >= lo - 0.2 && w.z <= hi + 0.2) {
              onLadder = true;
              const toward = mx * d[0] + my * d[1];
              w.z = Math.max(lo, Math.min(hi, w.z + toward * 1.6));
            }
          }
          if (!onLadder) {
            const desired = floorAt(w.x, w.y) + 1.05;
            w.z += Math.max(-0.16, Math.min(0.16, desired - w.z));
          }
          (window as unknown as Record<string, unknown>).__v08WalkInside =
            { active: true, buildingId: w.buildingId, x: w.x, y: w.y, z: w.z, level: lvl, at: Date.now() };
        }
        const strideRef0 = propsRef.current.tenderStrideRef; if (strideRef0) strideRef0.current = null;
        return;
      }
      const strideRef = propsRef.current.tenderStrideRef;
      if (!right && !fwd) { if (strideRef) strideRef.current = null; return; }
      // camera-relative ground direction, as moveView reckons it
      const az = rt.goal.az;
      const fx = -Math.cos(az), fy = -Math.sin(az);
      const rx = -Math.sin(az), ry = Math.cos(az);
      const wx = rx * right + fx * fwd, wy = ry * right + fy * fwd;
      // world -> axial (axialWorld's inverse, scale-free), then
      // axial -> Territory's iso screen basis (ISO_E/ISO_SE)
      const dr = wy / (Math.sqrt(3) / 2);
      const dq = wx - dr / 2;
      if (strideRef) strideRef.current = {
        x: dq * (1292 / 796),
        y: dq * (470 / 796) + dr * (948 / 796),
      };
      // the camera stays, unless the Tender walks toward its
      // edge — then the goal eases after him, never snapping
      const g = rt.glides.get("tender");
      if (g) {
        const dx = g.spr.position.x - rt.goal.tx, dy = g.spr.position.y - rt.goal.ty;
        const d = Math.hypot(dx, dy), edge = rt.goal.radius * 0.38;
        if (d > edge && d > 0) {
          const pull = Math.min(d - edge, rt.goal.radius * 0.02);
          rt.goal.tx = clamp(rt.goal.tx + (dx / d) * pull, -400, 400);
          rt.goal.ty = clamp(rt.goal.ty + (dy / d) * pull, -400, 400);
          scheduleTierCheck(rt);
        }
      }
    }, 50);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.clearInterval(iv);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
  if (props.cameraCtlRef) {
    props.cameraCtlRef.current = (act: string) => {
      const rt = rtRef.current; if (!rt) return;
      const step = rt.goal.radius * 0.22;
      if (act === "north") moveView(rt, 0, 1, step);
      else if (act === "south") moveView(rt, 0, -1, step);
      else if (act === "east") moveView(rt, 1, 0, step);
      else if (act === "west") moveView(rt, -1, 0, step);
      else if (act === "zoom-in") rt.goal.radius = clamp(rt.goal.radius / 1.25, 14, 420);
      else if (act === "zoom-out") rt.goal.radius = clamp(rt.goal.radius * 1.25, 14, 420);
      else if (act === "find") {
        const g = rt.glides.get("tender");
        if (g) { rt.goal.tx = g.spr.position.x; rt.goal.ty = g.spr.position.y; }
      }
      scheduleTierCheck(rt);
    };
  }

  return (
    <div
      ref={hostRef}
      className="voxel-land-3d"
      tabIndex={-1}
      style={{ position: "absolute", inset: 0, overflow: "hidden", touchAction: "none", cursor: "grab", outline: "none" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPointer}
      onPointerCancel={(e) => endPointer(e, true)}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
    >
      <div ref={beaconShadowRef} data-beacon-shadow="3d" aria-hidden="true"
        style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 1 }} />
      {(walkInside || (props.snapBuild?.buildings ?? []).some((b) => b.pieces.some((pc) => pc.kind === "door" && pc.state === "standing"))) && (
        <button type="button" data-walk-inside={walkInside ? "out" : "in"}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); if (walkInside) exitWalkInside(); else enterWalkInside(); }}
          style={{ position: "absolute", left: "50%", bottom: 104, transform: "translateX(-50%)", zIndex: 5,
            padding: "10px 18px", borderRadius: 999, border: "1px solid rgba(255,217,138,.7)",
            background: "rgba(20,16,10,.82)", color: "#ffe6b0", fontSize: 15, cursor: "pointer" }}>
          {walkInside ? "Step out" : "Step inside"}
        </button>
      )}
      {overlay && (
        <svg className={overlay.kind === "band" ? "voxel-band" : overlay.kind === "lasso" ? "voxel-lasso" : "voxel-march-line"}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: 2 }}>
          {overlay.kind === "band" ? (
            <rect x={Math.min(overlay.x0, overlay.x1)} y={Math.min(overlay.y0, overlay.y1)}
              width={Math.abs(overlay.x1 - overlay.x0)} height={Math.abs(overlay.y1 - overlay.y0)}
              fill="rgba(255,215,0,0.10)" stroke="#ffd700" strokeWidth={1.5} strokeDasharray="5 4" />
          ) : overlay.kind === "marchpath" ? (
            <>
              <polyline points={overlay.pts.map((pt) => `${pt.x},${pt.y}`).join(" ")} fill="none"
                stroke="rgba(255,215,0,0.9)" strokeWidth={2} strokeDasharray="6 4" strokeLinecap="round" strokeLinejoin="round" />
              {(() => {
                const pts = overlay.pts; if (!pts.length) return null;
                const lens: number[] = []; let total = 0;
                for (let k = 1; k < pts.length; k++) { const d = Math.hypot(pts[k].x - pts[k-1].x, pts[k].y - pts[k-1].y); lens.push(d); total += d; }
                const blips = overlay.n <= 1 ? [pts[pts.length - 1]] : Array.from({ length: overlay.n }, (_, i) => {
                  let want = total * (i / (overlay.n - 1));
                  for (let k = 0; k < lens.length; k++) {
                    if (want <= lens[k] || k === lens.length - 1) {
                      const u = lens[k] > 0 ? Math.min(1, want / lens[k]) : 1;
                      return { x: pts[k].x + (pts[k+1].x - pts[k].x) * u, y: pts[k].y + (pts[k+1].y - pts[k].y) * u };
                    }
                    want -= lens[k];
                  }
                  return pts[pts.length - 1];
                });
                return blips.map((bl, i) => (
                  <circle key={i} className="voxel-blip" cx={bl.x} cy={bl.y} r={5}
                    fill="#ffd700" stroke="rgba(20,16,4,0.85)" strokeWidth={1.2} />
                ));
              })()}
            </>
          ) : overlay.kind === "lasso" ? (
            <polygon points={overlay.pts.map((pt) => `${pt.x},${pt.y}`).join(" ")}
              fill="rgba(255,215,0,0.14)" stroke="#ffd700" strokeWidth={2.5} strokeDasharray="7 4" strokeLinejoin="round" />
          ) : (
            <>
              <line x1={overlay.x0} y1={overlay.y0} x2={overlay.x1} y2={overlay.y1}
                stroke="rgba(255,215,0,0.9)" strokeWidth={2} strokeDasharray="6 4" />
              {(overlay.n <= 1 ? [{ x: overlay.x1, y: overlay.y1 }]
                : Array.from({ length: overlay.n }, (_, i) => ({
                    x: overlay.x0 + (overlay.x1 - overlay.x0) * (i / (overlay.n - 1)),
                    y: overlay.y0 + (overlay.y1 - overlay.y0) * (i / (overlay.n - 1)),
                  }))).map((bl, i) => (
                <circle key={i} className="voxel-blip" cx={bl.x} cy={bl.y} r={5}
                  fill="#ffd700" stroke="rgba(20,16,4,0.85)" strokeWidth={1.2} />
              ))}
            </>
          )}
        </svg>
      )}
    </div>
  );
}

function clamp(x: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, x)); }

function panBy(rt: Runtime, dx: number, dy: number) {
  const scale = rt.goal.radius / 900;
  const cos = Math.cos(rt.goal.az), sin = Math.sin(rt.goal.az);
  // screen-right and screen-up, in world ground directions
  rt.goal.tx += (-sin * dx + cos * dy * Math.sin(rt.goal.el)) * scale * -1;
  rt.goal.ty += (cos * dx + sin * dy * Math.sin(rt.goal.el)) * scale * -1;
  rt.goal.tx = clamp(rt.goal.tx, -400, 400); rt.goal.ty = clamp(rt.goal.ty, -400, 400);
}

/** Move the view over the ground, relative to where the
 *  camera looks: right and forward in the screen's own
 *  directions, whatever the azimuth. */
function moveView(rt: Runtime, right: number, fwd: number, step: number) {
  const az = rt.goal.az;
  const fx = -Math.cos(az), fy = -Math.sin(az); // forward, away from the camera
  const rx = -Math.sin(az), ry = Math.cos(az);  // screen-right on the ground
  const n = Math.hypot(right, fwd) || 1;
  rt.goal.tx = clamp(rt.goal.tx + ((rx * right + fx * fwd) / n) * step, -400, 400);
  rt.goal.ty = clamp(rt.goal.ty + ((ry * right + fy * fwd) / n) * step, -400, 400);
}

function projectWorld(rt: Runtime, host: HTMLElement, pos: THREE.Vector3): { x: number; y: number } | null {
  const v = pos.clone().project(rt.camera);
  if (v.z > 1 || v.z < -1) return null;
  const rect = host.getBoundingClientRect();
  return { x: ((v.x + 1) / 2) * rect.width, y: ((1 - v.y) / 2) * rect.height };
}

function rayAt(rt: Runtime, host: HTMLElement, px: number, py: number): THREE.Raycaster {
  const rect = host.getBoundingClientRect();
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((px / rect.width) * 2 - 1, -((py / rect.height) * 2 - 1)), rt.camera);
  return ray;
}

/** The ground point under a screen point, in fractional
 *  axial: the land's own hit-mesh first, and where the ray
 *  meets no tile (the sky, the deep between isles) the
 *  ground plane itself — on the flat face a click on empty
 *  sky still names the nearest hex, and the march verbs
 *  reckon that nearness in Territory, not here. */
function groundPoint(rt: Runtime, host: HTMLElement, px: number, py: number): THREE.Vector3 | null {
  if (!rt.land) return null;
  const ray = rayAt(rt, host, px, py);
  const colHit = pickColumn(rt, ray);
  if (colHit) return colHit.point;
  if (rt.hitMesh) {
    const hits = ray.intersectObject(rt.hitMesh, false);
    if (hits.length) return hits[0].point;
  }
  const pt = new THREE.Vector3();
  if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), pt)) return null;
  return pt;
}
function groundAxial(rt: Runtime, host: HTMLElement, px: number, py: number): { q: number; r: number } | null {
  const pt = groundPoint(rt, host, px, py);
  return pt ? worldToAxialLocal(pt.x, pt.y) : null;
}
/* THE BUILD GHOST as cursor (Nigel, 2026-12-26 22:18): the
   ground point names the build cell; walls face the nearest
   cell edge and corner posts the nearest corner, until
   wheel+Shift turns the piece by hand. */
function ghostCellAt(rt: Runtime, host: HTMLElement, px: number, py: number): boolean {
  const pt = groundPoint(rt, host, px, py);
  if (!pt) return false;
  const ux = pt.x / LATTICE_S / BUILD_CELL, uy = pt.y / LATTICE_S / BUILD_CELL;
  const gx = Math.floor(ux), gy = Math.floor(uy);
  const fx = ux - gx, fy = uy - gy;
  let changed = gx !== buildGhost.gx || gy !== buildGhost.gy;
  buildGhost.gx = gx; buildGhost.gy = gy;
  if (!buildGhost.manualRot) {
    let rot = buildGhost.rot;
    if (["wall", "door", "window", ...GAP_EDGE_KINDS].includes(buildGhost.kind)) {
      const d = [1 - fy, 1 - fx, fy, fx]; // north, east, south, west
      rot = d.indexOf(Math.min(...d));
    } else if (buildGhost.kind === "corner-post" || buildGhost.kind === "beam-vertical") {
      rot = fx > 0.5 ? (fy > 0.5 ? 1 : 2) : (fy > 0.5 ? 0 : 3);
    } else if (buildGhost.kind.endsWith("-triangle-round")) {
      // The sector/edge/corner the pointer stands in, around the hub.
      let a = Math.atan2(fy - 0.5, fx - 0.5); if (a < 0) a += Math.PI * 2;
      rot = buildGhost.kind.startsWith("corner-post")
        ? Math.round(a / (Math.PI / 3)) % 6
        : Math.floor(a / (Math.PI / 3)) % 6;
    } else if (buildGhost.kind === "root-tendril") {
      let a = Math.atan2(fy - 0.5, fx - 0.5) + Math.PI / 2; if (a < 0) a += Math.PI * 2;
      rot = Math.round(a / (Math.PI / 4)) % 8;
    }
    if (rot !== buildGhost.rot) { buildGhost.rot = rot; changed = true; }
  }
  if (changed) buildHands.changed?.();
  (window as unknown as Record<string, unknown>).__awokinBuildGhost =
    { kind: buildGhost.kind, gx, gy, level: buildGhost.level, rot: buildGhost.rot, colour: buildGhost.colour, reason: buildGhost.reason };
  return true;
}
function syncBuildGhost(rt: Runtime) {
  const g = buildGhost;
  const sig = g.active ? [g.kind, g.skin, g.gx, g.gy, g.level, g.rot, g.colour, g.datumEighths, g.brush ? `${g.brush.gx0},${g.brush.gy0},${g.brush.gx1},${g.brush.gy1}` : ""].join(":") : "";
  if (sig === rt.buildGhostSig) return;
  rt.buildGhostSig = sig;
  while (rt.buildGhostGroup.children.length) {
    const ch = rt.buildGhostGroup.children.pop()!;
    rt.buildGhostGroup.remove(ch);
    ch.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
  if (g.active)
    rt.buildGhostGroup.add(ghostGroup(g.kind, g.skin, g.gx, g.gy, g.level, g.rot, g.datumEighths, g.colour, g.brush));
  (window as unknown as Record<string, unknown>).__awokinBuildGhost = g.active
    ? { kind: g.kind, gx: g.gx, gy: g.gy, level: g.level, rot: g.rot, colour: g.colour, reason: g.reason } : null;
}

function pickFigureKey(rt: Runtime, host: HTMLElement, px: number, py: number): string | null {
  const hits = rayAt(rt, host, px, py).intersectObjects(rt.figureGroup.children, false);
  for (const h of hits) {
    const key = (h.object as THREE.Sprite).userData.glideKey as string | undefined;
    if (key) return key;
  }
  // Half-size figures (Nigel, 2026-12-10) keep a usable tap:
  // the nearest figure body within a finger's reach on
  // screen still names itself.
  let best: string | null = null, bestD = 30;
  for (const child of rt.figureGroup.children) {
    const spr = child as THREE.Sprite;
    const key = spr.userData.glideKey as string | undefined;
    if (!key) continue;
    const mid = spr.position.clone(); mid.z += spr.scale.y / 2;
    const pt = projectWorld(rt, host, mid);
    if (!pt) continue;
    const d = Math.hypot(pt.x - px, pt.y - py);
    if (d < bestD) { bestD = d; best = key; }
  }
  return best;
}

/** The choosing, drawn: a gold ring at each chosen Awokin's
 *  feet (the flat face's gold, #ffd700), riding the glide
 *  so a marching company keeps its rings on the road. */
function syncSelectionRings(rt: Runtime) {
  const want = new Set(_propsRef?.current.selectedIds ?? []);
  for (const [id, mesh] of rt.rings) {
    if (!want.has(id)) { rt.ringGroup.remove(mesh); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); rt.rings.delete(id); }
  }
  for (const id of want) {
    const g = rt.glides.get(`aw:${id}`);
    if (!g) continue;
    let mesh = rt.rings.get(id);
    if (!mesh) {
      mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.25, 40),
        new THREE.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: true }),
      );
      mesh.renderOrder = 6;
      rt.rings.set(id, mesh);
      rt.ringGroup.add(mesh);
    }
    mesh.position.set(g.spr.position.x, g.spr.position.y, g.spr.position.z + 0.18);
  }
  syncTerraformMarkers(rt);
  syncIslandMist(rt);
  syncShadowFog(rt);
}

let _mistSig = "";
let _mistTex: THREE.Texture | null = null;
const _mistTrail = new Map<number, { x: number; y: number; z: number; born: number }[]>();
/* Motes ride ONE Points cloud for the whole map: a raised
   landmass can hold a hundred lifted tiles, and a sprite
   per mote would tax the iPad for weather. Each mote's
   orbit is kept beside the cloud and its position written
   each frame — the swirl is real motion around the
   underside, not a texture turning in place. */
type MistMote = { cx: number; cy: number; radius: number; angle: number; z: number; speed: number; bob: number };
let _mistMotes: MistMote[] = [];
let _mistPoints: THREE.Points | null = null;
function mistTexture(): THREE.Texture {
  if (_mistTex) return _mistTex;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!;
  // Cloud-like, not a lens flare: several soft lobes, so a
  // puff reads as vapour with a body, transparent at the rim.
  // The lobes stay faint (Nigel's photo, 2026-12-23): at the
  // old strength a whole raised landmass stacked them into
  // opaque white sheets lying over the land.
  for (const [lx, ly, lr, la] of [[64, 70, 56, 0.50], [42, 62, 38, 0.44], [86, 60, 40, 0.44], [64, 46, 34, 0.38], [30, 78, 28, 0.30], [98, 80, 28, 0.30]] as const) {
    const grad = g.createRadialGradient(lx, ly, 2, lx, ly, lr);
    grad.addColorStop(0, `rgba(240,250,255,${la})`);
    grad.addColorStop(0.55, `rgba(214,240,255,${la * 0.38})`);
    grad.addColorStop(1, "rgba(205,238,255,0)");
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  }
  _mistTex = new THREE.CanvasTexture(c);
  return _mistTex;
}
/** MIST UNDER FLOATING ISLANDS (Nigel, 2026-12-22, made
 *  visible 2026-12-23 after his screenshot showed the thin
 *  ghost rings standing where the mist should have read):
 *  the agreed example is 2 spiral motes mixed with 3
 *  volumetric billows, motes cloud-like and transparent,
 *  rotating 30% slower than the first measure. Stage 1
 *  (z1, trying to float free): swirling motes only, working
 *  around the underside. Stage 2 (z2-3, broken free as its
 *  own territory): motes + billows. Stage 3 (z4+ or
 *  marching — risen out of the main landmass's gravity,
 *  free to expand and link): billows + motes + layered mist
 *  sheets. Moving islands leave a short-lived billowing
 *  trail. The air gap is never filled.
 *  WHY IT WAS INVISIBLE: two faint puffs at 0.13-0.16
 *  opacity tucked under the slab's own footprint — from any
 *  ordinary camera the slab itself hid them, and the pale
 *  terraform ghost rings were the only thin white hexes a
 *  player could see. The mist now stands AROUND the
 *  underside's rim and spills past the footprint, at a
 *  strength the eye catches, swirling — it cannot be
 *  mistaken for a ring: no hex outline anywhere in it.
 *  WHY IT THEN READ AS SNOW (Nigel's photo, 2026-12-23):
 *  that strength was dealt PER TILE, so a whole raised
 *  landmass stacked dozens of big billboards and bright
 *  motes until they merged into opaque white sheets lying
 *  over the land, hard round motes scattered like snow.
 *  The mist belongs to the island's RIM, not to every tile
 *  in it: interior tiles of a lifted landmass deal none,
 *  every puff's centre and top stay below the slab's
 *  underside, and the whole effect is translucent vapour
 *  spilling past the rim — never a white mass on top. */
/* The mist measures against the TILE, not the old prism:
   TILE_PRISM_R is barely half a tile's radius, so mist
   scaled from it stood wholly inside the slab's footprint
   and the slab hid it from every ordinary camera — the
   second half of why Nigel never saw it. */
const MIST_R = TILE_CENTRE_SPACING * 0.52;
function syncIslandMist(rt: Runtime) {
  const p = _propsRef?.current;
  if (!p || !rt.land) return;
  const now = performance.now();
  const marchingIds = new Set((p.islandMarches ?? []).flatMap(m => m.tileIds));
  const lifted = rt.land.tiles.filter((g) => !g.tile.cursed && ((g.tile as any).z ?? 0) >= 1);
  const sig = lifted.map((g) => `${g.tile.id}:${g.tile.q},${g.tile.r}:${(g.tile as any).z}:${marchingIds.has(g.tile.id) ? 1 : 0}`).join("|")
    + "#" + (p.islandMarches ?? []).map(m => `${m.id}:${m.anchorQ.toFixed(2)},${m.anchorR.toFixed(2)}`).join("|");
  const rebuild = sig !== _mistSig;
  if (rebuild) {
    _mistSig = sig;
    for (const child of [...rt.ringGroup.children]) {
      if ((child as THREE.Mesh).userData.islandMist) {
        rt.ringGroup.remove(child);
        const m = child as THREE.Mesh;
        m.geometry?.dispose();
        ((m.material) as THREE.Material)?.dispose();
      }
    }
    _mistPoints = null;
    _mistMotes = [];
    const tex = mistTexture();
    /* Measured on what is dealt, for the drive: the highest
       any puff's top reaches against its slab's underside
       (must stay below it), and the strongest opacity dealt. */
    let highestTopAboveBottom = -Infinity, maxOpacity = 0;
    const puff = (x: number, y: number, z: number, scale: number, opacity: number, kind: string, seed: number,
        orbit?: { cx: number; cy: number; radius: number; angle: number; speed: number }, slabBottomZ?: number, squash = 0.42) => {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false, depthTest: true, rotation: seed });
      const spr = new THREE.Sprite(mat);
      spr.scale.set(scale, scale * squash, 1);
      if (slabBottomZ !== undefined) {
        highestTopAboveBottom = Math.max(highestTopAboveBottom, z + scale * squash / 2 - slabBottomZ);
        maxOpacity = Math.max(maxOpacity, opacity);
      }
      spr.position.set(x, y, z);
      spr.renderOrder = 3;
      spr.userData.islandMist = true;
      spr.userData.mistKind = kind;
      spr.userData.mistSeed = seed;
      spr.userData.mistBase = { x, y, z, opacity, scale, squash };
      spr.userData.mistOrbit = orbit ?? null;
      rt.ringGroup.add(spr);
      return spr;
    };
    let billows = 0, sheets = 0, rimTiles = 0, interiorTiles = 0;
    const stages = [0, 0, 0, 0];
    /* RIM ONLY: a lifted tile deals mist only where the
       island ends — a neighbour missing, cursed, or standing
       lower. Interior tiles of a raised landmass deal none,
       so mist can never stack up over the middle of the land
       the way Nigel's photo showed. */
    const liftedAt = new Map(lifted.map((g) => [`${g.tile.q},${g.tile.r}`, (g.tile as any).z ?? 0]));
    const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;
    for (const g of lifted) {
      const tz = (g.tile as any).z ?? 0;
      const stage = tz >= 4 || marchingIds.has(g.tile.id) ? 3 : tz >= 2 ? 2 : 1;
      stages[stage]++;
      const onRim = DIRS.some(([dq, dr]) => (liftedAt.get(`${g.tile.q + dq},${g.tile.r + dr}`) ?? -1) < tz);
      if (!onRim) { interiorTiles++; continue; }
      rimTiles++;
      const bottom = Math.min(...g.columns.map((c) => c.bottom), g.crown - 2);
      const baseZ = hexZ(bottom);
      const seed = (g.tile.id % 97) / 97;
      /* Swirling motes, every stage — a sparse ring working
         around the underside's rim, spilling past it where
         the camera sees vapour against the ground below.
         Small, faint and slow: soft motes trying to break
         free, never hard snowballs over the land. */
      const moteCount = stage === 1 ? 7 : 6;
      for (let k = 0; k < moteCount; k++) {
        const a = seed * 6.28 + (k / moteCount) * Math.PI * 2;
        const radius = MIST_R * (0.80 + 0.36 * ((k * 37 % 10) / 10));
        _mistMotes.push({
          cx: g.cx, cy: g.cy, radius, angle: a,
          z: baseZ - 0.42 - ((k * 53 % 10) / 10) * 0.45,
          speed: 0.00013, // slower still than the 0.7x measure
          bob: seed * 9 + k,
        });
      }
      if (stage >= 2) {
        // Billows mixed with the motes, standing around the
        // rim and spilling past it, slowly circling. Centres
        // sit a full half-height below the underside, so no
        // billow's top ever rises over the slab.
        for (let k = 0; k < 4; k++) {
          const a = seed * 6.28 + (k / 4) * Math.PI * 2 + 0.4;
          const radius = MIST_R * (0.85 + 0.28 * ((k * 29 % 10) / 10));
          puff(g.cx + Math.cos(a) * radius, g.cy + Math.sin(a) * radius,
            baseZ - 1.35 - (k % 2) * 0.32, MIST_R * 1.5, 0.38, "billow", a,
            { cx: g.cx, cy: g.cy, radius, angle: a, speed: 0.000045 }, baseZ);
          billows++;
        }
      }
      if (stage >= 3) {
        // Layered mist sheets: two wide, faint vapour layers
        // under the rim, descending and thinning — the stage
        // reads by its layers, not by white mass.
        for (const [lift, opacity, scale] of [[-1.3, 0.22, 2.5], [-1.9, 0.15, 3.1]] as const) {
          puff(g.cx, g.cy, baseZ + lift, MIST_R * scale, opacity, "sheet", seed * 6.28 + lift, undefined, baseZ, 0.2);
          sheets++;
        }
      }
    }
    if (_mistMotes.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(_mistMotes.length * 3), 3));
      const mat = new THREE.PointsMaterial({
        map: tex, transparent: true, opacity: 0.65, depthWrite: false, depthTest: true,
        size: MIST_R * 0.36, sizeAttenuation: true, color: 0xeaf7ff,
      });
      _mistPoints = new THREE.Points(geo, mat);
      _mistPoints.renderOrder = 3;
      _mistPoints.userData.islandMist = true;
      _mistPoints.frustumCulled = false;
      rt.ringGroup.add(_mistPoints);
    }
    // Billowing trail behind moving islands (short-lived).
    for (const m of p.islandMarches ?? []) {
      const wpt = axialWorld(m.anchorQ, m.anchorR);
      const trail = _mistTrail.get(m.id) ?? [];
      const last = trail[trail.length - 1];
      if (!last || Math.hypot(last.x - wpt.x, last.y - wpt.y) > MIST_R * 0.5) {
        trail.push({ x: wpt.x, y: wpt.y, z: hexZ(2), born: now });
        if (trail.length > 14) trail.shift();
        _mistTrail.set(m.id, trail);
      }
      for (const t of trail) {
        const age = (now - t.born) / 9000;
        if (age >= 1) continue;
        puff(t.x, t.y, t.z - 1.1, MIST_R * (1.2 + age * 1.0), 0.22 * (1 - age), "trail", t.born % 6.28);
      }
    }
    (window as unknown as Record<string, unknown>).__v08Mist = {
      liftedTiles: lifted.length, stages: stages.slice(1),
      rimTiles, interiorTiles,
      motes: _mistMotes.length, billows, sheets,
      maxOpacity, moteOpacity: 0.65, moteSize: MIST_R * 0.36,
      highestTopAboveBottom: highestTopAboveBottom === -Infinity ? null : highestTopAboveBottom,
      at: Date.now(),
    };
  }
  // Animate: motes swirl around the underside at the slowed
  // rotation; billows circle slower and breathe; sheets
  // drift. Cloud-like, transparent throughout.
  if (_mistPoints) {
    const attr = _mistPoints.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < _mistMotes.length; i++) {
      const m = _mistMotes[i];
      const a = m.angle + now * m.speed;
      attr.setXYZ(i,
        m.cx + Math.cos(a) * m.radius,
        m.cy + Math.sin(a) * m.radius,
        m.z + Math.sin(now * 0.00035 + m.bob) * 0.08);
    }
    attr.needsUpdate = true;
  }
  for (const child of rt.ringGroup.children) {
    const spr = child as THREE.Sprite;
    if (!spr.userData.islandMist || !spr.userData.mistKind) continue;
    const base = spr.userData.mistBase; const seed = spr.userData.mistSeed ?? 0;
    const orbit = spr.userData.mistOrbit as { cx: number; cy: number; radius: number; angle: number; speed: number } | null;
    const mat = spr.material as THREE.SpriteMaterial;
    if (orbit) {
      const a = orbit.angle + now * orbit.speed;
      spr.position.x = orbit.cx + Math.cos(a) * orbit.radius;
      spr.position.y = orbit.cy + Math.sin(a) * orbit.radius;
    }
    if (spr.userData.mistKind === "sheet") {
      mat.rotation = seed + now * 0.000012;
      spr.position.x = base.x + Math.sin(now * 0.00007 + seed * 5) * 0.3;
    } else {
      mat.rotation = seed + now * 0.00002;
      const breathe = 1 + Math.sin(now * 0.00025 + seed * 5) * 0.07;
      spr.scale.x = base.scale * breathe;
      spr.scale.y = base.scale * (base.squash ?? 0.42) * breathe;
    }
  }
}

/* SHADOW FOG (Nigel, 2026-12-24): "a dark billowy
   atmosphere of dark shadows past the generation line of
   the cursed territory" — and his correction: "do not
   lock those shadow [fog of war] to territories make it
   one mass that traces the homeland." So the fog is dealt
   along the homeland's own outline: boundary edges where
   served cursed ground ends and ungenerated dark begins,
   puffs centred OUTSIDE the land in two billowing layers,
   one continuous mass following the shape, never dealt
   per territory and never centred over purified ground.
   Capped for the iPad: big soft sprites + one Points
   cloud, both breathing/drifting on the frame clock. */
let _fogSig = "";
type FogPuff = { x: number; y: number; z: number; scale: number; opacity: number; seed: number; dx: number; dy: number };
let _fogPuffs: FogPuff[] = [];
function syncShadowFog(rt: Runtime) {
  const p = _propsRef?.current;
  if (!p || !rt.land) return;
  const now = performance.now();
  const ground = p.tiles.filter((t) => ((t as any).z ?? 0) < 2);
  const standing = new Set(ground.map((t) => `${t.q},${t.r}`));
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;
  const edges: { q: number; r: number; dq: number; dr: number; cursed: boolean }[] = [];
  for (const t of ground) {
    for (const [dq, dr] of DIRS) {
      if (!standing.has(`${t.q + dq},${t.r + dr}`))
        edges.push({ q: t.q, r: t.r, dq, dr, cursed: !!t.cursed });
    }
  }
  const cursedEdges = edges.filter((e) => e.cursed);
  const line = cursedEdges.length ? cursedEdges : edges;
  const sig = line.map((e) => `${e.q},${e.r}:${e.dq},${e.dr}`).join("|");
  if (sig !== _fogSig) {
    _fogSig = sig;
    for (const child of [...rt.ringGroup.children]) {
      if ((child as THREE.Mesh).userData.shadowFog) {
        rt.ringGroup.remove(child);
        const m = child as THREE.Mesh;
        m.geometry?.dispose();
        ((m.material) as THREE.Material)?.dispose();
      }
    }
    _fogPuffs = [];
    const tex = mistTexture();
    const hash = (n: number) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
    // Two layers past the line: a near bank hugging the
    // outline and a farther, larger, fainter bank — one
    // mass with depth, tracing every bend of the homeland.
    const stride = Math.max(1, Math.ceil(line.length / 80));
    line.forEach((e, idx) => {
      if (idx % stride !== 0) return;
      const a = axialWorld(e.q, e.r);
      const b = axialWorld(e.q + e.dq, e.r + e.dr);
      const ox = b.x - a.x, oy = b.y - a.y;
      const len = Math.hypot(ox, oy) || 1;
      const ux = ox / len, uy = oy / len;
      const tx = -uy, ty = ux; // along the outline
      for (const layer of [0, 1] as const) {
        const seed = hash(idx * 7 + layer * 131);
        const along = (seed - 0.5) * TILE_CENTRE_SPACING * 0.7;
        const out = TILE_CENTRE_SPACING * (layer === 0 ? 0.62 : 1.25);
        const puff: FogPuff = {
          x: a.x + ux * out + tx * along,
          y: a.y + uy * out + ty * along,
          z: hexZ(1) + 0.5 + seed * 1.4 + layer * 0.7,
          scale: TILE_CENTRE_SPACING * (layer === 0 ? 1.5 : 2.3) * (0.85 + seed * 0.4),
          opacity: layer === 0 ? 0.52 : 0.38,
          seed: seed * 6.28,
          dx: tx, dy: ty,
        };
        _fogPuffs.push(puff);
        const mat = new THREE.SpriteMaterial({
          map: tex, color: 0x070a14, transparent: true,
          opacity: puff.opacity, depthWrite: false, depthTest: true, rotation: puff.seed,
        });
        const spr = new THREE.Sprite(mat);
        spr.scale.set(puff.scale, puff.scale * 0.55, 1);
        spr.position.set(puff.x, puff.y, puff.z);
        spr.renderOrder = 4;
        spr.userData.shadowFog = true;
        spr.userData.fogPuff = puff;
        rt.ringGroup.add(spr);
      }
    });
    (window as unknown as Record<string, unknown>).__v08ShadowFog = {
      boundaryEdges: line.length,
      cursedEdges: cursedEdges.length,
      puffs: _fogPuffs.length,
      maxOpacity: _fogPuffs.reduce((m, f) => Math.max(m, f.opacity), 0),
      territoryLocked: false,
      at: Date.now(),
    };
  }
  // Billow: slow drift along the outline, breathing scale,
  // turning vapour — the mass lives, the line stays traced.
  for (const child of rt.ringGroup.children) {
    const spr = child as THREE.Sprite;
    if (!spr.userData.shadowFog) continue;
    const f = spr.userData.fogPuff as FogPuff;
    const drift = Math.sin(now * 0.00006 + f.seed * 3) * TILE_CENTRE_SPACING * 0.16;
    spr.position.x = f.x + f.dx * drift;
    spr.position.y = f.y + f.dy * drift;
    spr.position.z = f.z + Math.sin(now * 0.00011 + f.seed * 5) * 0.22;
    const breathe = 1 + Math.sin(now * 0.00009 + f.seed * 4) * 0.10;
    spr.scale.x = f.scale * breathe;
    spr.scale.y = f.scale * 0.55 * breathe;
    (spr.material as THREE.SpriteMaterial).rotation = f.seed + now * 0.000008;
  }
}

/** Chosen columns gold, Raise ground green, Mine ground
 *  ember — bold rings on the column tops,
 *  readable at ordinary camera distance (the first rings
 *  were faint, named 2026-12-10). The middle of a shape
 *  (work rank 0, where the peak or lake begins) wears a
 *  wider white-hearted ring. Rebuilt when the served
 *  marks or the selection change; capped for the iPad. */
/** GHOST RINGS (Nigel, 2026-12-11): empty territory hexes
 *  two rings out from owned clean land. */
function ghostHexes(p: VoxelLand3DProps): { q: number; r: number; z: number }[] {
  // Ground ghosts two rings out, plus RIM ghosts touching a
  // floating island at its own height (Nigel, 2026-12-22) —
  // ground far below never bars the rim.
  const ground = new Set(p.tiles.filter((t) => ((t as any).z ?? 0) < 2).map((t) => `${t.q},${t.r}`));
  const floating = new Set(p.tiles.filter((t) => !t.cursed && ((t as any).z ?? 0) >= 2).map((t) => `${t.q},${t.r}`));
  /* ONE RING PER HEX (Nigel, 2026-12-23): the map was keyed
     per height, so one empty hex touching raised tiles at
     several heights wore a STACK of thin white rings — the
     stacked hexes in his screenshot, standing where the
     swirling mist should have read. One ghost per hex now:
     the highest rim wins, a rim ghost beats a ground ghost,
     and no ground ghost stands underneath a floating tile. */
  const out = new Map<string, { q: number; r: number; z: number }>();
  const offer = (q: number, r: number, z: number) => {
    const key = `${q},${r}`;
    const held = out.get(key);
    if (!held || z > held.z) out.set(key, { q, r, z });
  };
  for (const t of p.tiles) {
    if (t.cursed) continue;
    const tz = (t as any).z ?? 0;
    for (let dq = -2; dq <= 2; dq++) for (let dr = -2; dr <= 2; dr++) {
      const dist = (Math.abs(dq)+Math.abs(dr)+Math.abs(dq+dr))/2;
      if (dist < 1 || dist > 2) continue;
      const q = t.q+dq, r = t.r+dr, key = `${q},${r}`;
      if (tz >= 2 && dist === 1 && !floating.has(key)) offer(q, r, tz);
      else if (tz < 2 && !ground.has(key) && !floating.has(key)) offer(q, r, 0);
    }
  }
  return [...out.values()];
}
let _tfMarkerSig = "";
let _tfMarkerRt: Runtime | null = null;
// THE MARKER CACHE (smooth-running Build 3): this sync
// runs every frame, and it used to rebuild its signature
// by scanning every tile's every shaped column — 0.38 ms
// a frame at 50 shaped columns a clean tile, 9.8 ms at
// 289 (the audit's measure), spent proving nothing had
// changed. The served tiles array, the selection array,
// the mode and the generated land are all replaced
// whole when they change and stand identical between
// changes (delta sync now keeps the very array when a
// read moved no tile), so identity is the proof: same
// four, same rings, no scan. The signature check below
// still stands for a fresh array carrying the same
// marks — a snapshot that moved a brick but no mark
// rebuilds no rings. The runtime is part of the key:
// a remounted seat holds no rings yet, whatever the
// last seat drew.
let _tfMarkerCache: {
  rt: Runtime; tiles: TerritoryTile[]; selection: string[] | undefined;
  mode: boolean | undefined; land: GenLand; predictionVersion: number;
} | null = null;
function syncTerraformMarkers(rt: Runtime) {
  const p = _propsRef?.current;
  if (!p || !rt.land) return;
  const cache = _tfMarkerCache;
  if (cache && cache.rt === rt && cache.tiles === p.tiles
    && cache.selection === p.terraformSelection
    && cache.mode === p.terraformMode && cache.land === rt.land
    && cache.predictionVersion === orderPrediction.version) return;
  _tfMarkerCache = {
    rt, tiles: p.tiles, selection: p.terraformSelection,
    mode: p.terraformMode, land: rt.land,
    predictionVersion: orderPrediction.version,
  };
  // ORDER INDICATORS ONLY IN TERRAFORM MODE (Nigel,
  // 2026-12-22): outside the mode the land is clear of
  // selections and order marks.
  const sel = new Set(p.terraformMode ? (p.terraformSelection ?? []) : []);
  const marks: { key: string; kind: string; order: number | null; element?: string; phantom?: number }[] = [];
  if (p.terraformMode) for (const t of p.tiles) for (const c of t.columns ?? [])
    if (c.mark) marks.push({ key: `${t.id}:${c.i}:${c.j}`, kind: c.mark, order: c.markOrder ?? null, element: c.markElement, phantom: (c as any).phantom });
  // PREDICTED MARKS (fix 3): a tapped mark rings at once;
  // the served land reconciles it — a served mark retires
  // its prediction, a predicted clear lifts the ring until
  // the served land agrees, a refusal has already rolled
  // the prediction back in api.ts. Terraform mode only,
  // under the same indicator law as served marks.
  if (p.terraformMode) {
    orderPrediction.reconcileMarks(marks);
    const servedKeys = new Set(marks.map((m) => m.key));
    const predicted = orderPrediction.marks();
    orderPrediction.reconcileCleared(
      predicted.filter((m) => m.kind === "clear" && !servedKeys.has(m.key)).map((m) => m.key));
    const cleared = new Set(predicted.filter((m) => m.kind === "clear").map((m) => m.key));
    for (let i = marks.length - 1; i >= 0; i--) if (cleared.has(marks[i].key)) marks.splice(i, 1);
    for (const m of orderPrediction.marks()) {
      if (m.kind === "clear" || servedKeys.has(m.key)) continue;
      marks.push({ key: m.key, kind: m.kind, order: null, element: m.element, phantom: m.kind === "raise" ? 1 : undefined });
    }
  }
  const topOfKey = (key: string) => {
    const [tid, i, j] = key.split(":").map(Number);
    return rt.land!.byTileId.get(tid)?.columns.find((c) => c.i === i && c.j === j)?.top ?? "?";
  };
  const sig = (p.terraformMode ? "tf" : "") + p.tiles.length
    + [...sel].sort().map((k) => { const [tid, i, j] = k.split(":").map(Number);
        return k + "@" + topOfKey(k) + "p" + (Number.isFinite(tid) ? phantomLayers(tid, i, j) : 0); }).join(",") + "|"
    + marks.map((m) => m.key + m.kind + (m.element ?? "") + (m.order ?? "") + "p" + (m.phantom ?? 1) + "@" + topOfKey(m.key)).sort().join(",");
  if (sig === _tfMarkerSig && _tfMarkerRt === rt) return;
  _tfMarkerRt = rt;
  _tfMarkerSig = sig;
  for (const child of [...rt.ringGroup.children]) {
    if ((child as THREE.Mesh).userData.terraform) {
      rt.ringGroup.remove(child);
      (child as THREE.Mesh).geometry.dispose();
      ((child as THREE.Mesh).material as THREE.Material).dispose();
    }
  }
  /* GLASS-WRAPPED BRICK + PHANTOM BRICKS (Nigel,
     2026-12-23): an order highlights the brick itself,
     wrapped in glass of the order's colour, in place of
     the small hex ring drawn over it. A Raise order
     stands as phantom bricks stacked over the column —
     one glass hex brick per layer owed, exact lattice
     geometry (corners 30°+60k, radius S/√3) — and a
     further Raise order stacks on the phantoms, so a
     whole mountain can be ordered at once. */
  let glassDrawn = 0, phantomDrawn = 0;
  const addGlass = (key: string, color: number, layer: number, opacity: number, selection = false) => {
    const [tid, i, j] = key.split(":").map(Number);
    const c = rt.land!.byTileId.get(tid)?.columns.find((x) => x.i === i && x.j === j)
      ?? rt.land!.columns.get(`${i},${j}`);
    if (!c || glassDrawn >= 6000) return;
    glassDrawn++;
    const bucket = new Bucket();
    addPrism(bucket, bucket, c.x, c.y, c.top + layer, PRISM_R * 1.04, 1);
    const mesh = bucket.build(new THREE.MeshBasicMaterial({
      color, transparent: true, opacity,
      side: THREE.DoubleSide, depthWrite: false, depthTest: true,
    }));
    if (!mesh) return;
    mesh.renderOrder = 7;
    mesh.userData.terraform = true;
    mesh.userData.glassBrick = true;
    if (layer > 0 && !selection) { mesh.userData.phantomBrick = true; phantomDrawn++; }
    if (selection) mesh.userData.selectionGlass = true;
    rt.ringGroup.add(mesh);
    // glass edge: the brick's own top outline, bright
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 6; k++) {
      const [cx, cy] = CORNERS[k % 6];
      pts.push(new THREE.Vector3(c.x + cx * PRISM_R * 1.04, c.y + cy * PRISM_R * 1.04, hexZ(c.top + layer)));
    }
    const edge = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: Math.min(1, opacity + 0.45), depthTest: true }),
    );
    edge.renderOrder = 8;
    edge.userData.terraform = true;
    rt.ringGroup.add(edge);
  };
  const add = (key: string, color: number, _inner: number, _outer: number, _lift: number) =>
    addGlass(key, color, 0, 0.34);
  rt.purifyPoints = marks.filter((m) => m.kind === "purify").slice(0, 24).map((m) => {
    const [tid, i, j] = m.key.split(":").map(Number);
    const c = rt.land!.byTileId.get(tid)?.columns.find((x) => x.i === i && x.j === j)
      ?? rt.land!.columns.get(`${i},${j}`);
    return c ? { x: c.x, y: c.y, z: hexZ(c.top) + 0.4 } : null;
  }).filter(Boolean) as { x: number; y: number; z: number }[];
  for (const m of marks.slice(0, 2400)) {
    const colour = m.kind === "raise"
      ? ({ root: 0x7de08f, sky: 0xafc4ff, tide: 0x4ec9d8, stone: 0xd8a84e, fire: 0xffa500 } as Record<string, number>)[m.element ?? ""] ?? 0x51ff7a
      : m.kind === "purify" ? 0x16bffc : m.kind === "sprig" ? 0xb8ff6a : 0xff7a33;
    if (m.kind === "raise") {
      const layers = Math.max(1, Math.min(64, Math.floor(m.phantom ?? 1) || 1));
      for (let layer = 1; layer <= layers; layer++)
        addGlass(m.key, colour, layer, Math.max(0.28, 0.58 - layer * 0.05));
    } else add(m.key, colour, 0, 0, 0);
  }
  (window as unknown as Record<string, unknown>).__v08TerraformMarks = marks.length;
  (window as unknown as Record<string, unknown>).__v08GlassBricks = glassDrawn;
  (window as unknown as Record<string, unknown>).__v08PhantomBricks = phantomDrawn;
  let ghostSelected = 0;
  for (const key of [...sel].slice(0, 2400)) {
    if (key.startsWith("ghost:")) continue;
    // a chosen ghost stack wears its gold glass on the
    // TOPMOST phantom brick — the tile the next Raise
    // layer will stand on (Nigel, 2026-12-23)
    const [tid, i, j] = key.split(":").map(Number);
    const layers = phantomLayers(tid, i, j);
    if (layers > 0) ghostSelected++;
    addGlass(key, 0xffd700, layers, 0.5, true);
  }
  (window as unknown as Record<string, unknown>).__v08GhostRaiseSelected = ghostSelected;
  if (p.terraformMode) {
    for (const g of ghostHexes(p).slice(0, 1000)) {
      const wpt = axialWorld(g.q, g.r);
      const chosen = sel.has(`ghost:${g.q}:${g.r}:${g.z}`) || sel.has(`ghost:${g.q}:${g.r}`);
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(TILE_PRISM_R * 0.92, TILE_PRISM_R, 6),
        new THREE.MeshBasicMaterial({ color: chosen ? 0xffd700 : 0x9fe8b0, transparent: true,
          opacity: chosen ? 0.95 : 0.45, side: THREE.DoubleSide, depthTest: true }),
      );
      mesh.rotation.z = Math.PI / 6;
      mesh.renderOrder = 7;
      mesh.userData.terraform = true;
      mesh.position.set(wpt.x, wpt.y, hexZ(g.z) + 0.3);
      rt.ringGroup.add(mesh);
    }
  }
}

function tierFor(rt: Runtime, cx: number, cy: number): number {
  const d = Math.hypot(cx - rt.goal.tx, cy - rt.goal.ty);
  if (d < rt.detailDist) return TIER_NEAR;
  if (d < rt.detailDist + MID_REACH) return TIER_MID;
  return TIER_FAR;
}
/** Cursed ground NEVER drops grain (Nigel, 2026-12-16,
 *  his screenshot: "i dont like seeing the cursed hexs
 *  become this low detail versions dont do that plz"):
 *  a cursed territory is its 289 small hex columns at
 *  every distance and every detail setting — no seven-
 *  prism flower, no far prism. The cost rides the
 *  existing per-tile chunking and frame-sliced builder
 *  (one tile's buckets per chunk, built across frames),
 *  and only the served rim of cursed tiles is drawn. */
function tierForTile(rt: Runtime, gt: GenTile): number {
  if (gt.tile.cursed) return TIER_NEAR;
  return tierFor(rt, gt.cx, gt.cy);
}
/** Queue a re-deal for every tile whose tier the current
 *  eye-point and detail distance no longer earn — per tile,
 *  so the grain boundary follows the eye tile by tile.
 *  Only tiles the seat draws take part. */
function retierAll(rt: Runtime) {
  if (rt.disposed || !rt.land) return;
  const queued = new Set(rt.buildQueue.map((j) => j.key));
  for (const gt of rt.land.tiles) {
    if (gt.tile.cursed && !gt.columns.length) continue;
    const key = `tile:${gt.tile.id}`;
    if (queued.has(key)) continue;
    const ch = rt.chunks.get(key);
    const want = tierForTile(rt, gt);
    // a drawn tile with no standing mesh (its build was
    // superseded, or it newly stands drawn) queues too —
    // the tier check is also the seat's self-healing
    if (!ch || want !== ch.tier)
      rt.buildQueue.push({ key, tiles: [gt], tier: want, cx: gt.cx, cy: gt.cy });
  }
}
function scheduleTierCheck(rt: Runtime) {
  window.clearTimeout(rt.settleTimer);
  rt.settleTimer = window.setTimeout(() => retierAll(rt), 300);
}

function disposeGroup(g: THREE.Group) {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) o.geometry.dispose();
  });
}

/* ── tile building ──────────────────────────────────────── */
function prismMatter(col: GenColumn, z: number, slope: number): Skin {
  if (col.skin.startsWith("crust") || col.skin === "darkgrowth") return col.skin;
  // CUT AND LEVITATE (2026-12-06): the column's rubble stretch
  // — its topmost `rubble` cubes — wears scree, the settled
  // rock a thrown peak left, whatever the ground beneath is.
  if (col.rubble > 0 && z > col.top - col.rubble) return "scree";
  if (z === col.top) return col.skin;
  if (z >= col.top - 1 && col.skin === "grass") return "dirt";
  if (z <= col.bottom + 1) return "rockDark";
  if (slope >= 2 && z >= col.top - 2) return "rockFace";
  return "rock";
}
const LATTICE_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]] as const;

/** Build one tile's mesh (the job's tiles, one by the
 *  queue's dealing), sliced against the frame deadline:
 *  returns true when the new group stands swapped in,
 *  false when the deadline stopped it mid-tile — the
 *  half-built buckets ride in job.state and the standing
 *  mesh stays up until the new one is whole. The deadline
 *  is checked every 16 columns, before a dealt tree, and
 *  before the finish, so a near tile's ~5ms (the audit's
 *  CPU) spreads across frames instead of blowing one. */
function buildChunk(rt: Runtime, job: TileBuildJob, deadline = Infinity): boolean {
  const land = rt.land; if (!land) return true;
  if (!job.state) {
    job.state = {
      tileIndex: 0, colIndex: 0,
      buckets: new Map<Skin, Bucket>(), waterBucket: new Bucket(),
      tuftXforms: [], treeOut: { bark: [], leaf: [] },
      darkTiles: new Set(propsRefDarkTiles()),
    };
  }
  const st = job.state;
  const darkTiles = st.darkTiles;
  const buckets = st.buckets;
  const bucketFor = (s: Skin) => { let b = buckets.get(s); if (!b) { b = new Bucket(); buckets.set(s, b); } return b; };
  const waterBucket = st.waterBucket;
  const tuftXforms = st.tuftXforms;
  const treeOut = st.treeOut;

  const colSlope = (c: GenColumn): number => {
    let s = 0;
    for (const [di, dj] of LATTICE_DIRS) {
      const n = land.columns.get(`${c.i + di},${c.j + dj}`);
      if (n) s = Math.max(s, Math.abs(n.top - c.top));
      else s = Math.max(s, 2); // the land's edge is a cliff by default
    }
    return s;
  };

  while (st.tileIndex < job.tiles.length) {
    const gt = job.tiles[st.tileIndex];
    const t = gt.tile;
    // never drawn (Nigel, 2026-12-06) — the queue already
    // keeps them out; this is the belt to its braces. CUT AND
    // LEVITATE's one exception: a cursed tile carrying settled
    // rubble deals those columns (voxelGen), and the rock is
    // drawn — the curse beneath it still is not.
    if (t.cursed && !gt.columns.length) { st.tileIndex++; st.colIndex = 0; continue; }
    const isDark = darkTiles.has(t.id);
    // NO FLAT-TOP LOCK (Nigel, 2026-12-15, his hypothesis
    // tested): the far grain drew ONE flat prism per
    // territory at its crown, overriding every column
    // offset — a shaped territory read as a sheer flat
    // platform from afar, however its columns truly stood.
    // The world is written in its smaller hex columns: a
    // far territory whose columns vary in height now draws
    // at the mid grain (seven prisms over the columns they
    // cover), so its relief survives the distance. A truly
    // flat territory keeps its one prism, exactly as before.
    const tier = t.cursed ? TIER_NEAR : job.tier;
    const farRelief = tier === TIER_FAR && gt.columns.length > 1
      ? Math.max(...gt.columns.map((c) => c.top)) - Math.min(...gt.columns.map((c) => c.top))
      : 0;
    if (tier === TIER_FAR && farRelief > 0) {
      buildMidTile(land, gt, isDark, bucketFor, waterBucket);
      st.tileIndex++; st.colIndex = 0;
      continue;
    }
    if (tier === TIER_FAR) {
      const skin: Skin = t.cursed ? "crust" : isDark ? "darkgrowth" : t.building ? "pad"
        : t.element === "root" ? "grass" : t.element === "stone" ? "rock" : t.element === "sky" ? "skyrock" : t.element === "tide" ? "wetrock" : t.element === "fire" ? "clay" : "dirt";
      const def = MATTER[skin];
      // rooted at the tile's own underside under the
      // APPROVED form: the far prism stands at the mean of
      // its tile's dealt column bottom faces, drawn hex
      // layer by hex layer so the layers read at this grain
      // too, and never hangs an air band over a lower drawn
      // neighbour (Push 124's law) — a tall cliff extends
      // the root to the neighbour's crown.
      const farTop = t.cursed ? rubbleCubesAt(t, 0) : gt.crown + rubbleCubesAt(t, 0);
      const neighbourMin = Math.min(...land.tiles
        .filter((g) => g.columns.length && Math.abs(g.tile.q - t.q) + Math.abs(g.tile.r - t.r) + Math.abs((g.tile.q - t.q) + (g.tile.r - t.r)) === 2)
        .map((g) => g.crown), Infinity);
      const rootZ = Math.min(
        gt.columns.length ? Math.round(gt.columns.reduce((s, c) => s + (c.bottom - 1), 0) / gt.columns.length) : farTop - 2,
        neighbourMin, farTop - 2);
      addLayeredPrism(bucketFor(skin), gt.cx, gt.cy, farTop, rootZ, TILE_PRISM_R, def.span, [1, 1, 1], [0.8, 0.8, 0.8]);
      st.tileIndex++; st.colIndex = 0;
      continue;
    }
    if (tier === TIER_MID) {
      buildMidTile(land, gt, isDark, bucketFor, waterBucket);
      st.tileIndex++; st.colIndex = 0;
      continue;
    }
    // ── NEAR: the full grain, the shell rule ──
    const shadow = cursedShadowFor(land, gt);
    while (st.colIndex < gt.columns.length) {
      const col = gt.columns[st.colIndex];
      const drawCol: GenColumn = isDark ? { ...col, skin: col.skin.startsWith("crust") ? col.skin : "darkgrowth" } : col;
      const slope = col.skin.startsWith("crust") ? 0 : colSlope(col);
      const cx = col.x, cy = col.y, rad = PRISM_R;
      const wholeTop = Math.floor(col.top + 1e-9);
      for (let z = col.bottom; z <= wholeTop; z++) {
        // the shell rule, per face: the top only where the
        // prism crowns the column, the bottom only where it
        // roots it, and each side only where the neighbour
        // across it leaves this level exposed.
        const isTop = z === wholeTop && !(col.eighths > 0), isBottom = z === col.bottom;
        let sideMask = 0;
        for (let k = 0; k < 6; k++) {
          const [di, dj] = SIDE_DIRS[k];
          const n = land.columns.get(`${col.i + di},${col.j + dj}`);
          if (!n || n.top < z || n.bottom > z) sideMask |= 1 << k;
        }
        if (!isTop && !isBottom && sideMask === 0) continue;
        const m = prismMatter(drawCol, z, slope);
        const def = MATTER[m];
        const topB = bucketFor(m);
        // a grass prism wears dirt sides, as the studies drew it
        const sideB = drawCol.skin === "grass" ? bucketFor("dirt") : topB;
        addPrism(topB, sideB, cx, cy, z, rad, def.span, sideMask, isTop, isBottom, HEX_HEIGHT, shadow);
      }
      // FINE SKIN (Nigel, 2026-12-26): eighths stand as a
      // part-height hex prism on the whole stack — same
      // corners, same radius, only the top height finer.
      if (col.eighths > 0) {
        let sideMask = 0;
        for (let k = 0; k < 6; k++) {
          const [di, dj] = SIDE_DIRS[k];
          const n = land.columns.get(`${col.i + di},${col.j + dj}`);
          if (!n || n.top < col.top - 1e-9) sideMask |= 1 << k;
        }
        const m = prismMatter(drawCol, wholeTop, slope);
        const def = MATTER[m];
        const topB = bucketFor(m);
        const sideB = drawCol.skin === "grass" ? bucketFor("dirt") : topB;
        addPrism(topB, sideB, cx, cy, col.top, rad, def.span, sideMask, true, false,
          HEX_HEIGHT, shadow, col.eighths / 8);
      }
      // water over the low columns of a basin tile
      if (gt.waterTop !== null && col.top < gt.waterTop) {
        addWaterPrism(waterBucket, col.x, col.y, gt.waterTop, col.top);
      }
      // grass tufts on the living skin (near grain only)
      if (!t.cursed && !t.building && (drawCol.skin === "grass" || drawCol.skin === "dirt")) {
        // Per-column density scaled by column area, so the
        // finer grain carries the same grass over the same land.
        const density = (t.element === "root" ? 0.5 : t.element === "neutral" ? 0.3 : 0.12) * (121 / 289);
        if (hash3(col.x * 11, col.y * 13, 77) < density && tuftXforms.length < 3000) {
          tuftXforms.push({
            x: col.x + (hash3(col.x, col.y, 61) - 0.5) * 0.4, y: col.y + (hash3(col.y, col.x, 62) - 0.5) * 0.4,
            z: hexZ(col.top), s: 0.8 + hash3(col.x, col.y, 63) * 0.55, rot: hash3(col.x, col.y, 64) * Math.PI * 2,
            hue: hash3(col.x, col.y, 65),
          });
        }
      }
      st.colIndex++;
      // the frame's deadline, honoured inside the tile
      if (st.colIndex % 16 === 0 && performance.now() > deadline) return false;
    }
    // trees dealt by generation (design §3 layer 4): a clean
    // root or neutral hex with a rich deal grows a real tree;
    // the land's own shrubs and shrooms stand from their rows
    // in the figure pass (they ride their own signature).
    // A tree is one indivisible grow, so it starts only
    // inside a fresh slice, never on a spent deadline.
    if (performance.now() > deadline) return false;
    if (!t.cursed && !t.building && (t.element === "root" || t.element === "neutral") && tileDeal(t, 77) < 0.09) {
      const cc = gt.columns.reduce((best, c) => (Math.abs(c.dist) < Math.abs(best.dist) ? c : best), gt.columns[0]);
      if (cc) growTree(cc.x, cc.y, hexZ(cc.top), `v08-tree-${t.id}`, 2.6, 0.3, 4, 1.05, treeOut);
    }
    st.tileIndex++; st.colIndex = 0;
  }

  // the finish (bucket geometry, instancing, the swap)
  // likewise starts only inside a fresh slice
  if (performance.now() > deadline) return false;
  const group = new THREE.Group();
  group.userData.cx = job.cx; group.userData.cy = job.cy;
  group.userData.tileId = job.tiles[0]?.tile.id;
  for (const [skin, b] of buckets) {
    const mesh = b.build(rt.mats[skin]);
    if (mesh) group.add(mesh);
  }
  const waterMesh = waterBucket.build(rt.waterMat);
  if (waterMesh) { waterMesh.renderOrder = 2; group.add(waterMesh); }
  if (tuftXforms.length) {
    const im = new THREE.InstancedMesh(rt.tuftGeo, rt.tuftMat, tuftXforms.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    tuftXforms.forEach((tf, idx) => {
      e.set(0, 0, tf.rot); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(tf.x, tf.y, tf.z), q, new THREE.Vector3(tf.s, tf.s, tf.s));
      im.setMatrixAt(idx, m4);
      col.setHSL(0.29 + (tf.hue - 0.5) * 0.04, 0.4, 0.42 + (tf.hue - 0.5) * 0.1);
      im.setColorAt(idx, col);
    });
    im.count = tuftXforms.length;
    group.add(im);
  }
  if (treeOut.bark.length) {
    const barkMesh = new THREE.Mesh(mergeGeoms(treeOut.bark), rt.barkMat); group.add(barkMesh);
    const leafMesh = new THREE.Mesh(mergeGeoms(treeOut.leaf), rt.leafMat); group.add(leafMesh);
  }
  // the swap: the standing mesh comes down only now the
  // new one is whole, so a sliced rebuild never leaves a
  // hole in the land between frames
  const old = rt.chunks.get(job.key);
  if (old) { rt.worldGroup.remove(old.group); disposeGroup(old.group); }
  rt.worldGroup.add(group);
  rt.chunks.set(job.key, { group, tier: job.tier });
  return true;
}

/** The mid grain: seven broad prisms per hex, each stretched
 *  over the columns it covers, topped at their average. */
function buildMidTile(land: GenLand, gt: GenTile, isDark: boolean, bucketFor: (s: Skin) => Bucket, waterBucket: Bucket) {
  // The old anchors stood 3 steps out at 11 across; 5 steps
  // at 17 across is their nearest world seat.
  const offs = [[0, 0], [5, 0], [5, -5], [0, -5], [-5, 0], [-5, 5], [0, 5]] as const;
  // the tile's centre column, to anchor lattice offsets
  const centre = gt.columns.reduce((best, c) => (c.dist < best.dist ? c : best), gt.columns[0]);
  const shadow = cursedShadowFor(land, gt);
  for (const [oi, oj] of offs) {
    const anchor = land.columns.get(`${centre.i + oi},${centre.j + oj}`) ?? centre;
    const covered = gt.columns.filter((c) => Math.max(Math.abs(c.i - anchor.i), Math.abs(c.j - anchor.j), Math.abs((c.i - anchor.i) + (c.j - anchor.j))) <= 3);
    const list = covered.length ? covered : [anchor];
    const top = Math.round(list.reduce((s, c) => s + c.top, 0) / list.length);
    // the covered columns' dealt bottom faces, averaged
    // (the approved underside): a mid prism roots at the
    // mean depth of the ground it covers, drawn hex layer
    // by hex layer, and never hangs an air band over a
    // lower drawn neighbour tile (Push 124's law)
    const neighbourMin = Math.min(...land.tiles
      .filter((g) => g.columns.length && Math.abs(g.tile.q - gt.tile.q) + Math.abs(g.tile.r - gt.tile.r) + Math.abs((g.tile.q - gt.tile.q) + (g.tile.r - gt.tile.r)) === 2)
      .map((g) => g.crown), Infinity);
    const bottom = Math.min(
      Math.round(list.reduce((s, c) => s + (c.bottom - 1), 0) / list.length),
      neighbourMin, top - 2);
    const skinCount = new Map<Skin, number>();
    for (const c of list) skinCount.set(c.skin, (skinCount.get(c.skin) ?? 0) + 1);
    let skin: Skin = "rock", bestN = -1;
    for (const [s, n] of skinCount) if (n > bestN) { bestN = n; skin = s; }
    if (isDark && !skin.startsWith("crust")) skin = "darkgrowth";
    const def = MATTER[skin];
    addLayeredPrism(bucketFor(skin), anchor.x, anchor.y, top, bottom, MID_PRISM_R, def.span, [1, 1, 1], [0.82, 0.82, 0.82], shadow);
  }
  if (gt.waterTop !== null) {
    // one broad sheet over the basin, at the mid grain
    addWaterPrism(waterBucket, gt.cx, gt.cy, gt.waterTop, gt.crown - 1, TILE_PRISM_R);
  }
}

function addWaterPrism(bucket: Bucket, cx: number, cy: number, zTop: number, zBot: number, rad = PRISM_R) {
  const uvScale = 3.0;
  const zTw = hexZ(zTop), zBw = hexZ(zBot); // counted in hexes
  const cen = bucket.vert(cx, cy, zTw, 0, 0, 1, cx / uvScale, cy / uvScale, 1, 1, 1);
  const ring: number[] = [];
  for (let k = 0; k < 6; k++) {
    const px = cx + CORNERS[k][0] * rad, py = cy + CORNERS[k][1] * rad;
    ring.push(bucket.vert(px, py, zTw, 0, 0, 1, px / uvScale, py / uvScale, 1, 1, 1));
  }
  for (let k = 0; k < 6; k++) bucket.tri(cen, ring[k], ring[(k + 1) % 6]);
  for (let k = 0; k < 6; k++) {
    const k2 = (k + 1) % 6;
    const ax = cx + CORNERS[k][0] * rad, ay = cy + CORNERS[k][1] * rad;
    const bx = cx + CORNERS[k2][0] * rad, by = cy + CORNERS[k2][1] * rad;
    const mx = (ax + bx) / 2 - cx, my = (ay + by) / 2 - cy, ml = Math.hypot(mx, my) || 1;
    const a1 = bucket.vert(ax, ay, zTw, mx / ml, my / ml, 0, ax / uvScale, zTw * 0.55, 0.75, 0.85, 0.95);
    const b1 = bucket.vert(bx, by, zTw, mx / ml, my / ml, 0, bx / uvScale, zTw * 0.55, 0.75, 0.85, 0.95);
    const b0 = bucket.vert(bx, by, zBw, mx / ml, my / ml, 0, bx / uvScale, zBw * 0.55, 0.4, 0.55, 0.7);
    const a0 = bucket.vert(ax, ay, zBw, mx / ml, my / ml, 0, ax / uvScale, zBw * 0.55, 0.4, 0.55, 0.7);
    bucket.quad(a1, b1, b0, a0);
  }
}

/* props access for the tile builder (kept in a ref so the
   builder never re-renders the component) */
let _propsRef: { current: VoxelLand3DProps } | null = null;
function propsRefDarkTiles(): number[] {
  if (!_propsRef) return [];
  const dg = _propsRef.current.darkGrowth;
  const out: number[] = [];
  if (dg.root) out.push(dg.root.tileId);
  for (const t of dg.tendrils) out.push(t.tileId);
  return out;
}

/* ── the tap hit-mesh: one stretched prism per tile, tagged
      with the tile's id in a vertex attribute ──────────── */
/** One tile's hit-prism vertices, in the hit-mesh's fixed
 *  per-tile layout: the top ring, the side feet, the top
 *  centre — 19 vertices a tile, so a changed tile's block
 *  rewrites in place at its standing offset. */
const HIT_VERTS_PER_TILE = 19;
function hitTilePositions(gt: GenTile): number[] {
  const zTop = hexZ(Math.max(gt.crown, ...gt.columns.map((c) => c.top))) + 0.6, zBot = hexZ(gt.crown - 5), rad = TILE_CENTRE_SPACING / Math.sqrt(3);
  const positions: number[] = [];
  for (let k = 0; k < 6; k++)
    positions.push(gt.cx + CORNERS[k][0] * rad, gt.cy + CORNERS[k][1] * rad, zTop);
  for (let k = 0; k < 6; k++) {
    const k2 = (k + 1) % 6;
    positions.push(gt.cx + CORNERS[k][0] * rad, gt.cy + CORNERS[k][1] * rad, zBot);
    positions.push(gt.cx + CORNERS[k2][0] * rad, gt.cy + CORNERS[k2][1] * rad, zBot);
  }
  positions.push(gt.cx, gt.cy, zTop);
  return positions;
}
function buildHitMesh(rt: Runtime, land: GenLand): THREE.Mesh {
  const positions: number[] = [], tileAttr: number[] = [], idx: number[] = [];
  rt.hitTileIndex = new Map();
  let v = 0;
  for (const gt of land.tiles) {
    rt.hitTileIndex.set(gt.tile.id, v);
    positions.push(...hitTilePositions(gt));
    for (let k = 0; k < HIT_VERTS_PER_TILE; k++) tileAttr.push(gt.tile.id);
    const ring = [0, 1, 2, 3, 4, 5].map((k) => v + k);
    for (let k = 0; k < 6; k++) {
      const k2 = (k + 1) % 6;
      const a = ring[k], b = ring[k2];
      const a0 = v + 6 + k * 2, b0 = v + 6 + k * 2 + 1;
      idx.push(a, b, b0, a, b0, a0);
    }
    // top fan around a centre vertex
    const cen = v + 18;
    for (let k = 0; k < 6; k++) idx.push(cen, ring[k], ring[(k + 1) % 6]);
    v += HIT_VERTS_PER_TILE;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("aTile", new THREE.Float32BufferAttribute(tileAttr, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const mat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = -1;
  return mesh;
}
/** Rewrite the changed tiles' hit blocks in place — a
 *  brick placed above the old crown lifts its tile's tap
 *  prism with it, a floating isle's prism travels to its
 *  new hex — without rebuilding the whole tap mesh. */
function updateHitMesh(rt: Runtime, land: GenLand, changedIds: Set<number>) {
  if (!rt.hitMesh) return;
  const pos = rt.hitMesh.geometry.getAttribute("position") as THREE.BufferAttribute;
  let touched = false;
  for (const id of changedIds) {
    const gt = land.byTileId.get(id);
    const base = rt.hitTileIndex.get(id);
    if (!gt || base === undefined) continue;
    const verts = hitTilePositions(gt);
    for (let k = 0; k < HIT_VERTS_PER_TILE; k++)
      pos.setXYZ(base + k, verts[k * 3], verts[k * 3 + 1], verts[k * 3 + 2]);
    touched = true;
  }
  if (touched) {
    pos.needsUpdate = true;
    rt.hitMesh.geometry.computeBoundingSphere();
  }
}

/** The tap itself: raycast the figures first and the
 *  hit-mesh under them, name what the ray truly met, and
 *  walk through the same door the flat face uses. Returns
 *  whether a tile was named.
 *
 *  THE FIGURE IS PICKED, NOT ONLY ITS GROUND (Nigel,
 *  2026-12-06: "i also can't click awokin because left
 *  click always moves the screen"): a figure stands tall
 *  over its tile, so a click on its body sends the ray
 *  into the ground BEHIND it — the old tap named that
 *  ground and the Awokin was never chosen. Now the ray is
 *  cast against the figure sprites themselves, and the
 *  nearer meeting wins: a figure in front of the ground
 *  it occludes is the thing that was clicked, exactly as
 *  a click on its figure is at home. */
function dispatchTap(rt: Runtime, host: HTMLElement, px: number, py: number, mods: { shift: boolean; ctrl: boolean } = { shift: false, ctrl: false }): boolean {
  if (!rt.hitMesh || !rt.land) return false;
  const rect = host.getBoundingClientRect();
  const ndc = new THREE.Vector2((px / rect.width) * 2 - 1, -((py / rect.height) * 2 - 1));
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, rt.camera);
  // THE DRAWN COLUMNS ARE THE TAP (Nigel, 2026-12-15): the
  // ray meets real column mass first. The territory hit
  // prism — one invisible box at the tile's tallest column
  // over its whole footprint — speaks ONLY for tiles that
  // deal no columns (cursed ground), so a tower can no
  // longer steal taps from the low tops beside it.
  const colHit = pickColumn(rt, ray);
  const attr0 = rt.hitMesh.geometry.getAttribute("aTile");
  const hits = ray.intersectObject(rt.hitMesh, false).filter((h) => {
    const id = h.face ? attr0.getX(h.face.a) : null;
    const g = id !== null ? rt.land!.byTileId.get(id) : undefined;
    return !!g && g.columns.length === 0;
  });
  const p = _propsRef?.current;
  if (!p) return false;
  const clientX = rect.left + px, clientY = rect.top + py;
  const w = window as unknown as Record<string, unknown>;
  // the figures themselves, nearest first; a figure hit
  // that stands nearer than the ground hit is the click's
  // true object
  const standingTap = (gt: GenTile, q: number, r: number) => {
    const wpt = axialWorld(q, r);
    const col = gt.columns.reduce<GenColumn | undefined>((best, c) =>
      !best || (c.x - wpt.x) ** 2 + (c.y - wpt.y) ** 2 < (best.x - wpt.x) ** 2 + (best.y - wpt.y) ** 2 ? c : best, undefined);
    return col ? { q, r, colI: col.i, colJ: col.j } : { q, r };
  };
  // In Terraform mode the ground is the object: a figure's
  // sprite quad (transparent corners and all) must not
  // steal the tap from the top hex under it.
  const figHits = p.terraformMode ? [] : ray.intersectObjects(rt.figureGroup.children, false);
  const groundDist = Math.min(hits.length ? hits[0].distance : Infinity,
    colHit ? colHit.distance : Infinity);
  for (const fh of figHits) {
    if (fh.distance > groundDist) break;
    const key = (fh.object as THREE.Sprite).userData.glideKey as string | undefined;
    if (!key) continue;
    if (key === "tender" && p.tenderStand) {
      const gt = rt.land.byTileId.get(p.tenderStand.tileId);
      if (gt) { w.__v08LastTap = { tileId: gt.tile.id, figure: "tender", at: Date.now() }; p.onTenderTap(gt.tile, clientX, clientY, standingTap(gt, gt.tile.q, gt.tile.r)); return true; }
    } else if (key.startsWith("aw:")) {
      const pl = p.placements.find((x) => x.awakenedId === Number(key.slice(3)));
      const gt = pl ? rt.land.byTileId.get(pl.tileId) : undefined;
      if (gt && pl) { w.__v08LastTap = { tileId: gt.tile.id, figure: key, at: Date.now() }; p.onFigureTap(gt.tile, clientX, clientY, standingTap(gt, pl.posQ ?? gt.tile.q, pl.posR ?? gt.tile.r), pl.awakenedId); return true; }
    } else if (key.startsWith("wd:")) {
      const wd = p.wanderers.find((x) => x.id === Number(key.slice(3)));
      const gt = wd ? rt.land.byTileId.get(wd.tileId) : undefined;
      if (gt && wd) { w.__v08LastTap = { tileId: gt.tile.id, figure: key, at: Date.now() }; p.onTileTap(gt.tile, { q: wd.posQ, r: wd.posR }); return true; }
    }
  }
  if (!hits.length && !colHit) {
    if (p.terraformMode) {
      const axial = groundAxial(rt, host, px, py);
      if (axial) {
        const q = Math.round(axial.q), r = Math.round(axial.r);
        if (ghostHexes(p).some((g) => g.q === q && g.r === r)) {
          w.__v08LastTap = { tileId: 0, q, r, ghost: true, at: Date.now() };
          p.onTerraformTap?.({ id: 0 } as TerritoryTile, { q, r, colI: q, colJ: r }, mods);
          return true;
        }
      }
    }
    p.onEmptyTap(); return false;
  }
  // nearer meeting wins: a real column, or a columnless
  // tile's prism (cursed ground) standing in front of it
  const useCol = !!colHit && (!hits.length || colHit.distance <= hits[0].distance);
  const hitPoint = useCol ? colHit!.point : hits[0].point;
  const attr = rt.hitMesh.geometry.getAttribute("aTile");
  const tileId = useCol ? colHit!.col.tileId
    : hits[0].face ? attr.getX(hits[0].face.a) : null;
  const gt = tileId !== null ? rt.land.byTileId.get(tileId) : undefined;
  if (!gt) { p.onEmptyTap(); return false; }
  // fractional axial from the hit point, in tile units
  const inv = worldToAxialLocal(hitPoint.x, hitPoint.y);
  const frac = { q: inv.q, r: inv.r };
  // THE TAPPED COLUMN is the column the ray truly met —
  // its own top hex, at its own height (Amendment 24).
  const tappedCol: GenColumn | undefined = useCol ? colHit!.col : undefined;
  const tap: { q: number; r: number; colI?: number; colJ?: number } = tappedCol ? { ...frac, colI: tappedCol.i, colJ: tappedCol.j } : frac;
  w.__v08LastTap = { tileId: gt.tile.id, q: frac.q, r: frac.r, colI: tap.colI, colJ: tap.colJ, phantom: useCol ? colHit!.phantom : 0, at: Date.now() };
  if (p.terraformMode) { p.onTerraformTap?.(gt.tile, tap, mods); return true; }
  // a tap on a fielded Awokin's ground is a tap on the
  // Awokin (its wheel opens, as a click on its figure opens
  // it at home); a tap on the Tender's ground is a tap on
  // the Tender. Territory's own routing decides what an
  // armed order does with either — the view only names
  // whose ground was touched, and where on the screen.
  if (p.placements.some((pl) => pl.tileId === gt.tile.id)) { p.onFigureTap(gt.tile, clientX, clientY, tap); return true; }
  if (p.tenderStand && p.tenderStand.tileId === gt.tile.id) { p.onTenderTap(gt.tile, clientX, clientY, tap); return true; }
  p.onTileTap(gt.tile, tap);
  return true;
}
function worldToAxialLocal(x: number, y: number): { q: number; r: number } {
  const step = 2 * PATCH_RADIUS + 1;
  const j = y / (LATTICE_S * (Math.sqrt(3) / 2));
  const i = x / LATTICE_S - j / 2;
  return { q: i / step, r: j / step };
}
function projectAxial(rt: Runtime, host: HTMLElement, q: number, r: number): { x: number; y: number } | null {
  if (!rt.land) return null;
  const step = 2 * PATCH_RADIUS + 1;
  const i = step * q, j = step * r;
  const wx = LATTICE_S * (i + j / 2), wy = LATTICE_S * (Math.sqrt(3) / 2) * j;
  const gt = rt.land.tiles.find((t) => t.tile.q === Math.round(q) && t.tile.r === Math.round(r));
  const wz = hexZ(gt ? gt.crown : 0) + 0.6;
  const v = new THREE.Vector3(wx, wy, wz).project(rt.camera);
  if (v.z > 1) return null;
  const rect = host.getBoundingClientRect();
  return { x: ((v.x + 1) / 2) * rect.width, y: ((1 - v.y) / 2) * rect.height };
}

/* ── figures ────────────────────────────────────────────── */
const figureTexCache = new Map<number, Promise<THREE.Texture>>();
function composeFigureTexture(awoken: Awakened, assets: VoxelLand3DProps["assets"]): Promise<THREE.Texture> {
  const cached = figureTexCache.get(awoken.id);
  if (cached) return cached;
  const promise = (async () => {
    const assetMap = new Map<string, string>();
    for (const a of assets) {
      assetMap.set(a.sourceId, a.imageUrl);
      const bare = /^db:(\d+)$/.exec(a.sourceId);
      if (bare?.[1] && !assetMap.has(bare[1])) assetMap.set(bare[1], a.imageUrl);
    }
    // the field's own law (FieldAwoken): aspect → body →
    // arms → head; background and aura never stand on a field
    const order = ["aspect", "body", "arms", "head"];
    const layers = (awoken.layers ?? [])
      .filter((l) => {
        const cat = (l.category || "").toLowerCase().trim();
        return cat !== "background" && cat !== "aura" && !cat.includes("background") && !cat.includes("aura");
      })
      .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
    const cv = document.createElement("canvas");
    cv.width = 750; cv.height = 971;
    const ctx = cv.getContext("2d")!;
    for (const l of layers) {
      const url = assetMap.get(l.source_id);
      if (!url) continue;
      const img = await loadImage(url).catch(() => null);
      if (img) ctx.drawImage(img, 0, 0, 750, 971);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  })();
  figureTexCache.set(awoken.id, promise);
  return promise;
}

function makeSprite(height: number, widthRatio: number): THREE.Sprite {
  // fog: false — a figure is never faded by distance. The
  // invaders enter from the far rim of the dark, and their
  // whole road inward is drawn: no fog, no fade, no pop at
  // the land's edge (Nigel, 2026-12-06).
  // NO WHITE BOXES (Nigel, 2026-12-11): a sprite with no
  // texture yet is a big white rectangle — invisible until
  // its art is dressed on it, so camera moves never pop
  // white boxes where figures/stills enter.
  const mat = new THREE.SpriteMaterial({ transparent: true, opacity: 0, depthWrite: false, fog: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(height * widthRatio, height, 1);
  s.center.set(0.5, 0);
  return s;
}
function dressSprite(s: THREE.Sprite, tex: THREE.Texture, height: number) {
  const mat = s.material as THREE.SpriteMaterial;
  mat.map = tex; mat.opacity = 1; mat.needsUpdate = true;
  const img = tex.image as { width?: number; height?: number } | undefined;
  if (img?.width && img?.height) s.scale.set(height * (img.width / img.height), height, 1);
}

/* ── figures: the gliding company and the standing stills ──
   The company GLIDES (Nigel's float law, 2026-12-05: Awokin
   float — their speeds are their own, no incline gates them,
   air fastest, and the sky itself is open to them). A served
   position is a TARGET; the figure travels to it across the
   frames, riding the surface's height as it goes, so a march
   up a hill is a float up the hill. Wanderers glide too —
   their road is the server's, as ever — but their rendered
   height climbs only as their kind allows (the climb table),
   the deliberate contrast with the Awokin's free float. */
const WANDERER_PACE: Record<string, { speed: number; climb: number }> = {
  // Glide paces for the 3D species (server owns true pace);
  // medium/large share their species' gait.
  walker: { speed: 1.2, climb: 2.0 }, walker_m: { speed: 1.1, climb: 2.0 }, walker_l: { speed: 1.0, climb: 2.0 },
  mauler: { speed: 2.6, climb: 3.0 }, mauler_m: { speed: 2.4, climb: 3.0 }, mauler_l: { speed: 2.2, climb: 3.0 },
  worm: { speed: 1.0, climb: 1.2 }, worm_m: { speed: 0.95, climb: 1.2 }, worm_l: { speed: 0.9, climb: 1.2 },
  moth: { speed: 2.4, climb: 5.5 }, moth_m: { speed: 2.3, climb: 5.5 }, moth_l: { speed: 2.2, climb: 5.5 },
  ghostwalker: { speed: 3.0, climb: 4.0 },
  fray: { speed: 2.8, climb: 3.0 }, fray_m: { speed: 2.6, climb: 3.0 }, fray_l: { speed: 2.4, climb: 3.0 },
  creeper: { speed: 2.8, climb: 3.0 }, creeper_m: { speed: 2.6, climb: 3.0 }, creeper_l: { speed: 2.4, climb: 3.0 },
  dougie: { speed: 0.55, climb: 1.0 }, // gargantuan and slow (server pace 0.32 axial/s)
};
function aspectElementOf(aw: Awakened | undefined): string | null {
  const l = aw?.layers?.find((x) => (x.category || "").toLowerCase() === "aspect") as { element?: string } | undefined;
  return l?.element ?? null;
}
/* Enemy face textures, cached across swaps: the Fray's
   walking cycle changes its face ten times a second, and a
   frame must never wait on the network twice. */
const faceTexLoader = new THREE.TextureLoader();
const faceTexCache = new Map<string, THREE.Texture>();
function faceTexture(url: string, onReady: (tex: THREE.Texture) => void) {
  const hit = faceTexCache.get(url);
  if (hit) { onReady(hit); return; }
  faceTexLoader.load(url, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    faceTexCache.set(url, tex);
    onReady(tex);
  });
}

/* Figure heights in world units. Awokin halved to match
   the block reduction (Nigel, 2026-12-10): 8.4 -> 4.2.
   The Tender halves with them so the company keeps its
   proportions; invaders keep their own height for now —
   Nigel named the Awokin, and the dark looming larger is
   his to rule on. */
const AWOKIN_FIGURE_H = 1.4; // Scale B: 4.2 / 3
const TENDER_FIGURE_H = 3.8 / 3;
const INVADER_FIGURE_H = 6.8 / 3;


/** MATTER FALLS WHERE THE ENEMY DIED (Nigel, 2026-12-16):
 *  bits drop straight down at the death spot under gravity
 *  (accelerating, no sideways drift), settle on that
 *  ground and rest there — no orbit. A coalesced hex rests
 *  as the neutral brick it is until retrieved. Per-frame
 *  reckoning from the served fall window only. */
function advanceRemainder(rt: Runtime) {
  const now = Date.now();
  for (const m of rt.remainderMeshes.values()) {
    const lt = m.userData.lootTarget as { x: number; y: number; z: number } | undefined;
    if (lt) {
      const k = 0.045; // slow slide, matching the drift's pace
      m.position.x += (lt.x - m.position.x) * k;
      m.position.y += (lt.y - m.position.y) * k;
      m.position.z += (lt.z - m.position.z) * k;
    }
    const d = m.userData.dark as import("./api").DarkMatterView | undefined;
    if (!d) continue;
    let z = d.z + (d.state === "hex" ? 0 : 0.45);
    if (d.state === "falling" && d.fallEndsAt && now < d.fallEndsAt) {
      const fallMs = d.fallMs ?? 1600;
      const t = Math.min(1, Math.max(0, 1 - (d.fallEndsAt - now) / fallMs));
      z += (1 - t * t) * 3.5; // gravity: slow at the top, fast at the ground
    }
    const w = axialWorld(d.q, d.r);
    m.position.set(w.x, w.y, hexZ(z));
    // coalescence growth eases toward the served scale
    const target = d.state === "hex" ? 1 : 0.7 + Math.min(2.4, d.bits * 0.09);
    const cur = m.scale.x || target;
    m.scale.setScalar(cur + (target - cur) * 0.08);
  }
}

/* ── THE FOUR CURSED-LAND ENEMIES, drawn ──────────────────
 * Rigs (cursedEnemyRigs — the approved examples ported)
 * posed per frame from the server's served mode/clock and
 * the glide's road. Pooling = shadow gathers, no body yet.
 * Web patches and worm scars ride the same pass. */
const CURSED_MODE_MS: Record<string, number> = {
  pooling: 4000, emerging: 2500, scrape: 1200, charge: 1600,
  stun: 2500, webtell: 1000, slam: 1200, coil: 700, lunge: 650, recoil: 900,
};
const _qX90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
function advanceCursed(rt: Runtime, dt: number) {
  const p = _propsRef?.current;
  if (!p || !rt.land) return;
  const now = Date.now();
  const seen = new Set<number>();
  for (const wd of p.wanderers) {
    if (!wd.species) continue;
    seen.add(wd.id);
    const entry = rt.cursedRigs.get(wd.id);
    const g = rt.glides.get(`wd:${wd.id}`);
    if (!entry || !g) continue;
    const w = axialWorld(g.curQ, g.curR);
    const surf = seatTopNear(rt.land, g.curQ, g.curR, g.dispZ ?? undefined);
    const dq = g.curQ - entry.lastQ, dr = g.curR - entry.lastR;
    const moved = Math.hypot(dq, dr);
    entry.dist += moved * 2.2;
    entry.lastQ = g.curQ; entry.lastR = g.curR;
    if (moved > 0.0004) {
      const a = axialWorld(g.curQ + dq, g.curR + dr);
      const fx = a.x - w.x, fy = a.y - w.y;
      const target = Math.atan2(fx, -fy);
      let diff = target - entry.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      entry.heading += diff * Math.min(1, dt * ((wd.species === "mauler" && wd.mode === "charge") || ((wd.species === "fray" || wd.species === "creeper") && wd.mode === "lunge") ? 0 : 5));
    }
    const size = Math.min(2, Math.max(0, wd.sizeClass ?? 0));
    const scale = (CURSED_MODEL_SCALE[wd.species]?.[size] ?? 1) * 1.6 / 3; // Scale B enemies
    const mode = wd.mode ?? "";
    const dur = CURSED_MODE_MS[mode] ?? 0;
    const modeK = dur && wd.modeUntil ? Math.min(1, Math.max(0, 1 - (wd.modeUntil - now) / dur)) : 0;
    // Shadow pooling: the warning gathers before the body.
    const poolMat = entry.pool.material as THREE.MeshBasicMaterial;
    if (mode === "pooling") {
      entry.rig.group.visible = false;
      entry.pool.visible = true;
      entry.pool.position.set(w.x, w.y, surf + 0.08);
      const pr = (0.4 + 1.3 * modeK) * scale;
      entry.pool.scale.set(pr, pr, 1);
      poolMat.opacity = 0.82 * Math.sin(Math.PI * Math.min(1, modeK * 1.15));
    } else {
      entry.pool.visible = false;
      entry.rig.group.visible = true;
      const hover = wd.species === "moth" ? 3.4 * scale : wd.species === "dougie" ? 5.5 / 3 : 0; // Dougie flies over the columns
      entry.rig.group.position.set(w.x, w.y,
        (wd.species === "moth" || wd.species === "dougie" ? surf : (g.dispZ ?? surf)) + hover);
      entry.rig.group.quaternion
        .setFromAxisAngle(new THREE.Vector3(0, 0, 1), entry.heading)
        .multiply(_qX90);
      entry.rig.group.scale.setScalar(scale);
      entry.rig.pose({
        t: now / 1000 + wd.id * 1.37, mode, modeK,
        dist: entry.dist, moving: moved > 0.0004,
      });
    }
  }
  for (const [id, entry] of rt.cursedRigs) {
    if (seen.has(id)) continue;
    rt.figureGroup.remove(entry.rig.group); rt.figureGroup.remove(entry.pool);
    entry.rig.dispose();
    (entry.pool.material as THREE.Material).dispose(); entry.pool.geometry.dispose();
    rt.cursedRigs.delete(id);
  }
  // Web patches: net lying on the ground, rotting at expiry.
  const seenWeb = new Set<number>();
  for (const wp of p.webPatches ?? []) {
    if (wp.expiresAt <= now) continue;
    seenWeb.add(wp.id);
    let m = rt.webPatchMeshes.get(wp.id);
    if (!m) { m = makeWebPatch(); rt.figureGroup.add(m); rt.webPatchMeshes.set(wp.id, m); }
    const w = axialWorld(wp.q, wp.r);
    m.position.set(w.x, w.y, seatTopAt(rt.land, wp.q, wp.r) + 0.16);
    const sc = wp.radius * TILE_CENTRE_SPACING;
    m.scale.set(sc, sc, sc);
  }
  for (const [id, m] of rt.webPatchMeshes) {
    if (seenWeb.has(id)) continue;
    rt.figureGroup.remove(m); rt.webPatchMeshes.delete(id);
  }
  // Worm scars: displaced / tilted / darkened hex standing
  // on the eaten column until re-purified (server-seeded).
  const seenScar = new Set<number>();
  for (const t of p.tiles) {
    const scar = (t as { wormScar?: number }).wormScar ?? 0;
    if (!(scar > 0) || seenScar.size >= 240) continue;
    seenScar.add(t.id);
    let m = rt.scarMeshes.get(t.id);
    if (!m) {
      m = new THREE.Mesh(
        new THREE.CylinderGeometry(TILE_CENTRE_SPACING / Math.sqrt(3), TILE_CENTRE_SPACING / Math.sqrt(3), 0.55, 6),
        new THREE.MeshStandardMaterial({ color: 0x071512, roughness: 1, flatShading: true, emissive: 0x06302a, emissiveIntensity: 0.55 }));
      m.rotation.x = Math.PI / 2;
      rt.figureGroup.add(m); rt.scarMeshes.set(t.id, m);
    }
    const w = axialWorld(t.q, t.r);
    const seed = scar * 12.9898;
    const frac = seed - Math.floor(seed);
    m.position.set(w.x + (frac - 0.5) * 0.7, w.y + ((seed * 7.13) % 1 - 0.5) * 0.7,
      seatTopAt(rt.land, t.q, t.r) + 0.1 + scar * 0.35);
    m.rotation.set(Math.PI / 2 + (frac - 0.5) * 0.34 * scar, (seed % 1 - 0.5) * 0.3 * scar, frac * 0.24 * scar);
  }
  for (const [id, m] of rt.scarMeshes) {
    if (seenScar.has(id)) continue;
    rt.figureGroup.remove(m); m.geometry.dispose();
    (m.material as THREE.Material).dispose();
    rt.scarMeshes.delete(id);
  }
}

function updateFigures(rt: Runtime, p: VoxelLand3DProps) {
  const land = rt.land; if (!land) return;
  const byId = new Map(p.tenderItems.map((a) => [a.id, a]));
  const loader = new THREE.TextureLoader();
  const seen = new Set<string>();
  const movement = _propsRef?.current?.movementRef?.current;
  const streamedKey = (key: string) => !!movement?.has(key);
  const upsert = (key: string, q: number, r: number, height: number, speed: number, climb: number, floater: boolean, dress: (spr: THREE.Sprite) => void) => {
    seen.add(key);
    let g = rt.glides.get(key);
    if (!g) {
      const spr = makeSprite(height, 0.77);
      // the tap's figure-picking reads this tag: a click on a
      // figure's BODY names the figure, never the ground the
      // ray happens to meet behind it (Nigel, 2026-12-06)
      spr.userData.glideKey = key;
      rt.figureGroup.add(spr);
      g = { spr, kind: "", faceUrl: "", curQ: q, curR: r, tgtQ: q, tgtR: r, speed, climb, dispZ: null, floater, buriedUntil: 0, lifeZ: null, lifeRoad: null, lifePhase: null, hangBelow: 0, carriedMesh: null, carriedSkin: "", tenderDir: "S", strideAccum: 0, velEase: 0 };
      rt.glides.set(key, g);
      dress(spr);
    } else {
      g.speed = speed; g.climb = climb;
      // STREAM IS THE ONLY MOVEMENT AUTHORITY (Nigel,
      // 2026-12-18): a figure the stream carries is never
      // re-aimed or re-seated by a snapshot — existence,
      // dress and carried things only. Snapshot places
      // seat a figure only before the stream first names
      // it (or with the stream stilled whole).
      if (!streamedKey(key)) {
        g.tgtQ = q; g.tgtR = r;
        if (Math.hypot(q - g.curQ, r - g.curR) > 7) { g.curQ = q; g.curR = r; g.dispZ = null; }
      }
    }
    if (!streamedKey(key)) {
      const w = axialWorld(g.curQ, g.curR);
      const surf = seatTopAt(land, g.curQ, g.curR);
      if (g.dispZ === null) g.dispZ = surf;
      g.spr.position.set(w.x, w.y, g.lifeZ !== null ? g.lifeZ : (floater ? surf + FIGURE_HOVER : g.dispZ));
    }
    return g;
  };
  // the fielded Awokin, front-facing, floating on their ground
  const lifeByPlacement = new Map((p.passiveLives ?? []).map((l) => [l.placementId, l]));
  for (const pl of p.placements) {
    const aw = byId.get(pl.awakenedId);
    const gt = land.byTileId.get(pl.tileId);
    let q = pl.posQ ?? gt?.tile.q ?? 0;
    let r = pl.posR ?? gt?.tile.r ?? 0;
    const el = aspectElementOf(aw);
    // air floats fastest (the float law); every Awokin's pace
    // is its own, and no slope anywhere in this travel gates it
    // Nigel 2026-12-14 23:40: Awokin movement twice as fast
    // (the server's passive paces doubled with it; element
    // ratio kept — Air still floats fastest)
    let speed = el === "sky" ? 6.4 : 3.4; // halved 2026-12-18 with server pace (Nigel: too fast)
    // PASSIVE LIVES: the server's stored road, interpolated
    // on the same clock the server reckons it by. The figure
    // remains selectable and orderable exactly as before —
    // whim moves it, the Tender's orders still land.
    const life = lifeByPlacement.get(pl.id);
    let lifeZ: number | null = null;
    if (life) {
      const pos = lifeRoadPosAt(life, Date.now());
      q = pos.q; r = pos.r; lifeZ = hexZ(pos.z);
    }
    const g = upsert(`aw:${pl.awakenedId}`, q, r, AWOKIN_FIGURE_H, speed, 0, true, (spr) => {
      if (aw) void composeFigureTexture(aw, p.assets).then((tex) => dressSprite(spr, tex, AWOKIN_FIGURE_H));
    });
    if (!streamedKey(`aw:${pl.awakenedId}`)) g.lifeZ = lifeZ;
    g.lifePhase = life?.phase ?? null;
    g.lifeRoad = streamedKey(`aw:${pl.awakenedId}`) ? null : life ? { fromQ: life.fromQ, fromR: life.fromR, fromZ: life.fromZ,
      viaQ: life.viaQ ?? null, viaR: life.viaR ?? null, viaZ: life.viaZ ?? null,
      waypoints: life.waypoints ?? null,
      toQ: life.toQ, toR: life.toR, toZ: life.toZ, startedAt: life.startedAt, endsAt: life.endsAt } : null;
    // Existing figures keep their drawn place and ease to
    // the road in advanceGlides (no snap, 2026-12-17); a
    // brand-new figure was seated by upsert at q,r already.
    if (life) { g.tgtQ = g.curQ; g.tgtR = g.curR; }
    // The carried brick is the MAP brick itself (Nigel,
    // 2026-12-10 23:47: no pale spinning stand-in): same
    // lattice radius, one edge tall, corners 30°+60k°,
    // the source element's own skin/material as the column
    // it was dug from, grass wearing dirt sides. No spin,
    // no bob, no glow, no enlargement — held at the hands.
    if (life && life.carried > 0 && life.phase !== "telekinetic") {
      const el = life.carriedBrickElement ?? (life.intent === "dark" ? "neutral" : null);
      const skin: Skin = life.intent === "loot" && !life.carriedBrickId ? "pad"
        : el === "root" ? "grass" : el === "stone" ? "rock" : el === "sky" ? "skyrock"
        : el === "tide" ? "wetrock" : el === "fire" ? "clay" : "dirt";
      if (!g.carriedMesh || g.carriedSkin !== skin) {
        if (g.carriedMesh) { rt.figureGroup.remove(g.carriedMesh); disposeGroup(g.carriedMesh); }
        const topB = new Bucket(), sideB = new Bucket();
        addPrism(topB, skin === "grass" ? sideB : topB, 0, 0, 1, PRISM_R, MATTER[skin].span);
        const grp = new THREE.Group();
        const tm = topB.build(rt.mats[skin]); if (tm) grp.add(tm);
        if (skin === "grass") { const sm = sideB.build(rt.mats.dirt); if (sm) grp.add(sm); }
        g.carriedMesh = grp; g.carriedSkin = skin;
        rt.figureGroup.add(grp);
      }
      g.carriedMesh.visible = true;
    } else if (g.carriedMesh) g.carriedMesh.visible = false;
  }
  // the Tender's own figure
  if (p.tenderStand) {
    const gt = land.byTileId.get(p.tenderStand.tileId);
    if (gt) {
      const art = TENDER_CLASSES[(p.tenderStand.classKey as TenderClassId) in TENDER_CLASSES ? (p.tenderStand.classKey as TenderClassId) : "warden"];
      const body = p.tenderBodyRef?.current;
      const tg = upsert("tender", body?.q ?? gt.tile.q, body?.r ?? gt.tile.r, TENDER_FIGURE_H, 1.0, 0, true, (spr) => {
        const pose = tenderPose(art, "S", false, 0);
        faceTexture(pose.src, (tex) => dressSprite(spr, tex, TENDER_FIGURE_H));
      });
      tg.tenderClass = art.id;
      if (body) { tg.curQ = body.q; tg.curR = body.r; tg.tgtQ = body.q; tg.tgtR = body.r; }
    }
    syncWeapon(rt, p.tenderStand.weaponKey ?? null);
  } else syncWeapon(rt, null);
  // THE WANDERERS OF THE WAR — 3D ENEMIES ONLY (Nigel,
  // 2026-12-16: "remove current 2D enemies from the 3D game,
  // replace with 3D additions"). Every homeland enemy wears
  // its cursedEnemyRigs 3D body (walker/mauler/worm/moth and
  // the walker's ghost, same model ghosted); the sprite
  // glide only carries its road, opacity 0, for picking.
  // A wanderer WITHOUT a species is never drawn here — no
  // 2D sprite, no stand-in (the Fray's 3D body is built
  // separately and not ready; the server converts old rows
  // to species, so this belt should never be what saves us).
  for (const wd of p.wanderers) {
    if (!wd.species) continue;
    const pace = WANDERER_PACE[wd.kind] ?? { speed: 1.6, climb: 3.0 };
    const g = upsert(`wd:${wd.id}`, wd.posQ, wd.posR, INVADER_FIGURE_H, pace.speed, pace.climb, false, () => {});
    g.kind = wd.kind;
    g.species = wd.species; g.sizeClass = wd.sizeClass;
    g.buriedUntil = wd.buriedUntil ?? 0;
    (g.spr.material as THREE.SpriteMaterial).opacity = 0;
    if (!rt.cursedRigs.has(wd.id)) {
      const rig = buildCursedRig(wd.species as CursedSpeciesName);
      // Blueprint ghost summons (any kind): translucent ectoplasm.
      if (wd.mode === "ghost") rig.group.traverse((o: any) => {
        if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.45; }
      });
      const pool = makeShadowPool();
      rt.figureGroup.add(rig.group); rt.figureGroup.add(pool);
      rt.cursedRigs.set(wd.id, { rig, pool, dist: 0, lastQ: wd.posQ, lastR: wd.posR, heading: 0 });
    }
  }
  for (const [key, g] of rt.glides) {
    if (!seen.has(key)) { rt.figureGroup.remove(g.spr); (g.spr.material as THREE.Material).dispose(); if (g.carriedMesh) { rt.figureGroup.remove(g.carriedMesh); disposeGroup(g.carriedMesh); } rt.glides.delete(key); }
  }
  // REMAINDER bodies: dark bits/piles settled where the
  // enemy died (a coalesced hex drawn as one neutral hex
  // prism resting on that ground) and loot lying
  // where it fell, gold, waiting for its retriever.
  const seenRemainder = new Set<string>();
  const upsertRemainder = (key: string, q: number, r: number, zHexes: number,
      make: () => THREE.Object3D, scale = 1) => {
    seenRemainder.add(key);
    let m = rt.remainderMeshes.get(key);
    if (!m) { m = make(); rt.figureGroup.add(m); rt.remainderMeshes.set(key, m); }
    const w = axialWorld(q, r);
    // LOOT DRIFT (2026-12-17): a waiting piece eases toward
    // its served place frame by frame (advanceRemainder), so
    // the server's per-tick drift reads as a slow slide to
    // the Awokin/Tender, never a jump. First sight snaps.
    if (key.startsWith("loot:") && m.userData.lootTarget) {
      m.userData.lootTarget = { x: w.x, y: w.y, z: hexZ(zHexes) };
    } else {
      m.position.set(w.x, w.y, hexZ(zHexes));
      if (key.startsWith("loot:"))
        m.userData.lootTarget = { x: w.x, y: w.y, z: hexZ(zHexes) };
    }
    m.scale.setScalar(scale);
    m.rotation.z = 0;
  };
  for (const d of p.darkMatter ?? []) {
    if (d.state === "claimed") continue;
    if (d.state === "hex") {
      upsertRemainder(`dark:${d.id}`, d.q, d.r, d.z, () => {
        const b = new Bucket();
        addPrism(b, b, 0, 0, 1, PRISM_R, MATTER.dirt.span);
        return b.build(rt.mats.dirt) as THREE.Mesh;
      }, 1);
    } else {
      upsertRemainder(`dark:${d.id}`, d.q, d.r, d.z, () =>
        new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0),
          new THREE.MeshStandardMaterial({ color: 0x241631, roughness: 0.5, emissive: 0x12081f })),
        0.7 + Math.min(2.4, d.bits * 0.09));
    }
  }
  for (const d of p.darkMatter ?? []) if (d.state !== "claimed") { const m = rt.remainderMeshes.get(`dark:${d.id}`); if (m) m.userData.dark = d; }
  // LOOT WEARS ITS OWN FACE (Nigel, 2026-12-15): a loot
  // piece is its item art — reagent face, energy orb sized
  // by amount, attunement sap — never a hex/gold stand-in.
  // Dark matter above stays the dark hex it is.
  const lootSprite = (drop: { kind: string; itemKey?: string; element?: string; qty: number }) => {
    const h = drop.kind === "energy" ? 0.55 + orbDiameter(drop.qty) / 48 : 1.15;
    const spr = makeSprite(h, 1);
    spr.center.set(0.5, 0.5);
    const url = faceForDrop({ kind: drop.kind as any, itemKey: drop.itemKey,
      element: drop.element, qty: drop.qty });
    faceTexture(url, (tex) => { if (spr.parent) dressSprite(spr, tex, h); });
    return spr;
  };
  for (const l of p.lootWaiting ?? []) {
    if (l.state !== "waiting") continue;
    upsertRemainder(`loot:${l.id}`, l.q, l.r, 2.2, () => lootSprite(l));
  }
  for (const [key, m] of rt.remainderMeshes) {
    if (!seenRemainder.has(key)) {
      rt.figureGroup.remove(m);
      if (m instanceof THREE.Mesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      if (m instanceof THREE.Sprite) (m.material as THREE.Material).dispose();
      rt.remainderMeshes.delete(key);
    }
  }
  // TELEKINETIC BRICKS: the true map brick itself — same
  // lattice radius, one edge tall, corners 30°+60k°, the
  // brick's own element skin. No spin, no glow, no
  // enlargement: only its road curves round the focus.
  // ALL WORK TELEKINETIC (Nigel, 2026-12-15): dark hexes
  // fly as the neutral brick they are; a loot piece flies
  // wearing its own item face, as it waited — drawn on
  // the server's stored road, never decided here.
  const seenFlights = new Set<number>();
  for (const f of p.telekineticFlights ?? []) {
    seenFlights.add(f.id);
    const isLoot = f.destKind === "loot-tender";
    const skin: Skin = f.element === "root" ? "grass" : f.element === "stone" ? "rock"
      : f.element === "sky" ? "skyrock" : f.element === "tide" ? "wetrock"
      : f.element === "fire" ? "clay" : "dirt";
    const skinKey = isLoot ? `loot:${f.loot?.kind}:${f.loot?.itemKey ?? f.loot?.element ?? ""}` : skin;
    let entry = rt.telekineticMeshes.get(f.id);
    if (!entry || entry.skin !== skinKey) {
      if (entry) { rt.figureGroup.remove(entry.grp); disposeGroup(entry.grp); }
      const grp = new THREE.Group();
      if (isLoot) {
        grp.add(lootSprite(f.loot ?? { kind: "item", qty: 1 }));
      } else {
        const topB = new Bucket(), sideB = new Bucket();
        addPrism(topB, skin === "grass" ? sideB : topB, 0, 0, 1, PRISM_R, MATTER[skin].span);
        const tm = topB.build(rt.mats[skin]); if (tm) grp.add(tm);
        if (skin === "grass") { const sm = sideB.build(rt.mats.dirt); if (sm) grp.add(sm); }
      }
      grp.rotation.set(0, 0, 0);
      rt.figureGroup.add(grp);
      entry = { grp, skin: skinKey, flight: f, lens: [], total: 0 };
      rt.telekineticMeshes.set(f.id, entry);
    }
    entry.flight = f;
    entry.lens = [];
    entry.total = 0;
    for (let k = 1; k < f.waypoints.length; k++) {
      const a = f.waypoints[k - 1], b = f.waypoints[k];
      const d = Math.hypot(b.q - a.q, b.r - a.r) + Math.abs(b.z - a.z) / 17;
      entry.lens.push(d); entry.total += d;
    }
  }
  for (const [id, entry] of rt.telekineticMeshes) {
    if (!seenFlights.has(id)) {
      rt.figureGroup.remove(entry.grp); disposeGroup(entry.grp);
      rt.telekineticMeshes.delete(id);
    }
  }
  // FALLING-BRICK GRAVITY: erosion's shed bricks join the
  // air as served; each mesh lives to its own settle end
  // (advanceFalling), never cut by the next snapshot.
  for (const f of p.fallingBricks ?? []) addFallingFlight(rt, f);
  advanceTelekinetic(rt);
  advanceFalling(rt);
}

/* The standing stills: buildings, seeds, the growth rows —
   and the bastion family in its voxel forms. Rebuilt whole
   on their record's change; the gliding company above never
   waits on them. */
function updateStills(rt: Runtime, p: VoxelLand3DProps, loader: THREE.TextureLoader) {
  const land = rt.land; if (!land) return;
  while (rt.stillGroup.children.length) {
    const ch = rt.stillGroup.children.pop()!;
    rt.stillGroup.remove(ch);
    ch.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  }
  // THE BUILD SYSTEM (Nigel, 2026-12-26): snap pieces, shrine and
  // planted trees stand in the world from the served record.
  rt.stillGroup.add(buildSnapGroup(p.snapBuild, buildGhost.menuOpen || buildGhost.active));
  for (const l of rt.glowLights) rt.scene.remove(l);
  rt.glowLights = [];
  for (const l of rt.shroomLights) rt.scene.remove(l);
  rt.shroomLights = [];
  const addGlowLight = (x: number, y: number, z: number, intensity: number, distance: number) => {
    if (rt.glowLights.length >= 4) return;
    const l = new THREE.PointLight(0xcfffd4, intensity, distance, 1.9);
    l.position.set(x, y, z);
    rt.scene.add(l); rt.glowLights.push(l);
  };
  // the dreamshrooms' own light, the study's measure: one
  // small pale cyan-white point light per cluster, standing
  // just over the caps and washing the ground around them
  const addShroomLight = (x: number, y: number, z: number) => {
    if (rt.shroomLights.length >= 6) return;
    // light LAYERS: cyan gill core under caps + wide teal wash
    const core = new THREE.PointLight(0x54F2FF, 20, 6, 2);
    core.position.set(x, y, z); rt.scene.add(core); rt.shroomLights.push(core);
    const wash = new THREE.PointLight(0x0E9FC4, 9, 13, 1.8);
    wash.position.set(x, y, z + 1.6); rt.scene.add(wash); rt.shroomLights.push(wash);
  };
  const seedByTile = new Map(p.seeds.map((s) => [s.tileId, s]));
  // THE BEACON'S LIGHT (the lighthouse, Nigel 2026-12-06):
  // the first seed IS the lighthouse, and its light is the
  // beacon switch's — the server reckons it on the first
  // seed's own tile (fighting while lit by the Tender's
  // hand or held lit while he is away, a faint glow when
  // doused and present, dark when no first seed stands).
  // The dedicated light stands over that tile's crown and
  // takes the reckoning's strength: the switch's own state
  // answers at once, and the tile's served level carries
  // the held and faint states the switch alone cannot say.
  // Its light is a real PointLight in the scene's box, so
  // it falls on the ground and the growth around the
  // beacon — the bastion form's own emissive glow was never
  // this light, and a grown beacon stood lit from inside
  // while its land stayed dark.
  {
    const firstSeed = p.seeds.find((s) => s.state === "first");
    const gtFirst = firstSeed ? land.byTileId.get(firstSeed.tileId) : undefined;
    if (gtFirst) {
      // the served level is read from the FRESH props, not
      // from rt.land's tile: the land's geometry is rebuilt
      // on the terrain signature, which carries no light —
      // a light-only change (a dousing) leaves the geometry's
      // tile holding the old level, and the beacon would
      // burn at fighting strength forever after one lighting
      const served = p.tiles.find((t) => t.id === firstSeed?.tileId)?.light ?? gtFirst.tile.light ?? 0;
      const fighting = p.lighthouseLit || served >= 2;
      const faint = !fighting && served >= 1;
      if (fighting || faint) {
        rt.beaconLight.position.set(gtFirst.cx, gtFirst.cy, hexZ(gtFirst.crown) + 6);
        rt.beaconLight.intensity = (fighting ? 300 : 70) * (1 - 0.55 * (p.bastionDim ?? 0)); // moth drinking dims it
        rt.beaconLight.distance = fighting ? 44 : 24;
      } else {
        rt.beaconLight.intensity = 0;
      }
    } else {
      rt.beaconLight.intensity = 0;
    }
  }
  const buildingRowByTile = new Map(p.buildings.map((b) => [b.tileId, b]));
  // buildings stand as their current art on their pads —
  // except the bastion, whose voxel form stands below. The
  // face is the seat's own resolution of his artwork (see
  // seatBuildingArt): the crops at their growth stage, the
  // rest as the flat face shows them, and the one unproven
  // file (the attunement shrine's) not at all.
  for (const gt of land.tiles) {
    const t = gt.tile;
    if (!t.building) continue;
    if (t.building === "bastion") {
      const sd = seedByTile.get(t.id);
      const form = buildBastionForm(gt.cx, gt.cy, hexZ(gt.crown) - 0.1, `bastion-${t.id}`, sd ? bastionGathered(sd) : 20, rt.glowMat);
      rt.stillGroup.add(form.mesh); addGlowLight(form.heart.x, form.heart.y, form.heart.z, 340, 42);
      continue;
    }
    if (t.building === "hall-of-champions") {
      const row = buildingRowByTile.get(t.id);
      const readyAt = row?.readyAt ? Date.parse(row.readyAt) : 0;
      const buildFrac = row?.status === "building" && readyAt > Date.now() ? 0.55 : 1;
      rt.stillGroup.add(championsHallGroup(gt.cx, gt.cy, gt.crown, 4, buildFrac));
      continue;
    }
    const url = seatBuildingArt(t.building, buildingRowByTile.get(t.id));
    if (!url) continue;
    const h = t.building === "watchtower" ? 11 : 7.6;
    const spr = makeSprite(h, 0.9);
    spr.position.set(gt.cx, gt.cy, hexZ(gt.crown) - 0.1);
    rt.stillGroup.add(spr);
    loader.load(url, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; dressSprite(spr, tex, h); });
  }
  // the seeds: a fallen seed keeps its art; the sapling is
  // the glowing bare tree (the bastion's second stage, its
  // real tree skinned in the glow, no leaves); the beacon
  // and the bastion stand as the hex-built form, its crown
  // grown by the seed's own gathered measure
  for (const sd of p.seeds) {
    const gt = land.byTileId.get(sd.tileId);
    if (!gt) continue;
    if (sd.stage === "sapling") {
      const out: TreeOut = { bark: [], leaf: [] };
      growTree(gt.cx, gt.cy, hexZ(gt.crown) - 0.1, `v08-glowtree-${sd.tileId}`, 3.4, 0.34, 3, 1, out, true);
      if (out.bark.length) rt.stillGroup.add(new THREE.Mesh(mergeGeoms(out.bark), rt.glowBarkMat));
      addGlowLight(gt.cx, gt.cy, hexZ(gt.crown) + 5.5, 240, 34);
      continue;
    }
    if (sd.stage === "beacon" || sd.stage === "bastion") {
      if (gt.tile.building === "bastion") continue; // the building's own form stands above
      const form = buildBastionForm(gt.cx, gt.cy, hexZ(gt.crown) - 0.1, `bastion-${sd.tileId}`, bastionGathered(sd), rt.glowMat);
      rt.stillGroup.add(form.mesh); addGlowLight(form.heart.x, form.heart.y, form.heart.z, 340, 42);
      continue;
    }
    const spr = makeSprite(7, 0.8);
    spr.position.set(gt.cx, gt.cy, hexZ(gt.crown) - 0.1);
    rt.stillGroup.add(spr);
    loader.load(seedBeaconArt, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; dressSprite(spr, tex, 7); });
  }
  // the growth rows (Nigel, 2026-12-06): a shrub wears his
  // shrub drawing, growing with its served growth
  // (full-grown a third of a Tender tall, the flat face's
  // own measure — the seat's earlier young-tree stand-in is
  // gone, it was never his drawing). A moon shroom stands
  // in the study's dreamshroom form (growShroom above):
  // the glowing white-blue mushrooms of his example, their
  // scale alive with the shroom's served growth — a young
  // shroom a bud beside its elders, a full-grown one
  // standing with its companions — and a real light over
  // each of the first clusters, washing the ground the way
  // the study washed it.
  const centreTop = (gt: GenTile): { x: number; y: number; top: number } => {
    if (!gt.columns.length) return { x: gt.cx, y: gt.cy, top: gt.crown };
    const cc = gt.columns.reduce((best, c) => (c.dist < best.dist ? c : best), gt.columns[0]);
    return { x: cc.x, y: cc.y, top: cc.top };
  };
  // ROOT GRASS (Nigel, 2026-12-22): his sprig flipbooks
  // billboarded in 3D, wind lean + bend away from figures,
  // thickness from sprig count. Capped for iPad.
  {
    const nowMs = Date.now();
    let sprigSprites = 0;
    // no grass through house floors: foundation cells stand clear
    const floorCells = new Set<string>();
    for (const b of p.snapBuild?.buildings ?? []) for (const pc of b.pieces) if (pc.kind.startsWith("foundation")) floorCells.add(`${pc.gx},${pc.gy}`);
    for (const gt of land.tiles) {
      const sprigs = Math.floor(Number((gt.tile as any).sprigs ?? 0));
      if (gt.tile.cursed || sprigs < 1 || sprigSprites >= 260) continue;
      const cc = centreTop(gt);
      const tufts = Math.min(6, 2 + Math.floor(sprigs / 15));
      for (let i = 0; i < tufts && sprigSprites < 260; i++) {
        const f = grassFrameAt(nowMs, gt.tile.id, i);
        const h = 0.42 * grassThickness(sprigs) // Scale B: grass under figure waist * (0.8 + ((gt.tile.id * 7 + i * 13) % 10) / 25);
        const spr = makeSprite(h, GRASS_SEQS[f.seq].wRel);
        const ox = (((gt.tile.id * 31 + i * 17) % 100) / 100 - 0.5) * 3.4;
        const oy = (((gt.tile.id * 43 + i * 29) % 100) / 100 - 0.5) * 3.4;
        if (floorCells.has(`${Math.floor((cc.x + ox) / BUILD_CELL)},${Math.floor((cc.y + oy) / BUILD_CELL)}`)) continue;
        spr.position.set(cc.x + ox, cc.y + oy, hexZ(cc.top) - 0.05);
        let bend = 0;
        for (const pl of p.placements) { const pt = land.byTileId.get(pl.tileId); if (pt) bend += bendDeg(gt.tile.q - pt.tile.q, gt.tile.r - pt.tile.r).deg; }
        (spr.material as THREE.SpriteMaterial).rotation = (windLeanDeg(nowMs, gt.tile.id + i) + Math.min(26, bend)) * Math.PI / 180;
        spr.userData.rootGrass = true;
        rt.stillGroup.add(spr); sprigSprites++;
        loader.load(f.src, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; dressSprite(spr, tex, h); });
      }
    }
    (rt as any).rootGrassSprites = sprigSprites;
  }
  for (const sh of p.shrubs) {
    const gt = land.byTileId.get(sh.tileId);
    if (!gt) continue;
    const cc = centreTop(gt);
    const h = 0.8 + sh.growth * 1.7;
    const spr = makeSprite(h, 0.9);
    spr.position.set(cc.x, cc.y, hexZ(cc.top) - 0.05);
    rt.stillGroup.add(spr);
    loader.load(shrubArt, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; dressSprite(spr, tex, h); });
    // PARTICLE-SEEDED GROWTH (Nigel's pick): real branching
    // shrub/thorn/tree geometry scaled by growth, Root motes
    // spiralling in while it grows, his bramble flipbook on
    // crossed billboards beside it.
    const out: TreeOut = { bark: [], leaf: [] };
    const kind = sh.tileId % 3;
    growTree(cc.x + 1.1, cc.y - 0.6, hexZ(cc.top), `root-growth-${sh.tileId}`, (kind === 2 ? 2.6 : 1.3) * (0.3 + sh.growth), 0.16, kind === 2 ? 4 : 3, 0.55 + sh.growth * 0.5, out);
    if (out.bark.length) rt.stillGroup.add(new THREE.Mesh(mergeGeoms(out.bark), rt.barkMat));
    if (out.leaf.length) rt.stillGroup.add(new THREE.Mesh(mergeGeoms(out.leaf), rt.leafMat));
    if (kind === 1) { // thorn cones
      const thorns: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 14; i++) { const g = new THREE.ConeGeometry(0.07, 0.42, 5); g.rotateX(Math.PI / 2.4); g.translate(cc.x + 1.1 + Math.cos(i * 2.4) * 0.7, cc.y - 0.6 + Math.sin(i * 2.4) * 0.7, hexZ(cc.top) + 0.5 + (i % 5) * 0.28); thorns.push(whiteColors(g)); }
      rt.stillGroup.add(new THREE.Mesh(mergeGeoms(thorns), rt.barkMat));
    }
    const bFrame = BRAMBLE_FRAMES[Math.min(31, Math.floor(sh.growth * 32))];
    for (const yaw of [0, Math.PI / 3, -Math.PI / 3]) {
      const bs = makeSprite(1.5 * (0.4 + sh.growth), 1.3);
      bs.position.set(cc.x - 1.2, cc.y + 0.7, hexZ(cc.top) - 0.05);
      (bs.material as THREE.SpriteMaterial).rotation = yaw * 0.12;
      rt.stillGroup.add(bs);
      loader.load(bFrame, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; dressSprite(bs, tex, 1.5 * (0.4 + sh.growth)); });
    }
    if (sh.growth < 1) {
      const pts: number[] = [];
      const t01 = (Date.now() % 4000) / 4000;
      for (let i = 0; i < 42; i++) { const m = seedMote(i, (t01 + i / 42) % 1, sh.tileId); pts.push(cc.x + m.x, cc.y + m.y, hexZ(cc.top) + m.z); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const motes = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9dff7a, size: 0.16, map: softDotTexture(), transparent: true, opacity: 0.9, depthWrite: false }));
      motes.userData.rootSeedMotes = true;
      rt.stillGroup.add(motes);
    }
  }
  const shroomStems: THREE.BufferGeometry[] = [], shroomCaps: THREE.BufferGeometry[] = [], shroomGills: THREE.BufferGeometry[] = [];
  let dreamshroomCount = 0;
  for (const ms of p.moonShrooms) {
    const gt = land.byTileId.get(ms.tileId);
    if (!gt) continue;
    const cc = centreTop(gt);
    growShroomArray(cc.x, cc.y, hexZ(cc.top), ms.tileId * 31 + 7, ms.growth, 2.0, 2.6, shroomStems, shroomCaps, shroomGills);
    dreamshroomCount += 7;
    addShroomLight(cc.x, cc.y, hexZ(cc.top) + 2.2 * (0.3 + ms.growth));
  }
  // Dream Shroom wedges (dream-wheat): the 2D stage sprite is
  // retired — an array of the 3D model stands on each wedge,
  // stems growing on the harvest clock, cap in proportion.
  for (const b of p.buildings) {
    if (b.buildingType !== "dream-wheat") continue;
    const gt = land.byTileId.get(b.tileId);
    if (!gt) continue;
    const cc = centreTop(gt);
    const wedge = typeof b.wedge === "number" ? b.wedge : 0;
    const a = wedge / 6 * Math.PI * 2 + Math.PI / 6;
    const wx = cc.x + Math.cos(a) * 1.55, wy = cc.y + Math.sin(a) * 1.55;
    growShroomArray(wx, wy, hexZ(cc.top), (b.id ?? b.tileId) * 17 + wedge, dreamshroomGrowth(b), 1.45, 1.5, shroomStems, shroomCaps, shroomGills);
    dreamshroomCount += 7;
    addShroomLight(wx, wy, hexZ(cc.top) + 1.8);
  }
  (rt as any).dreamshroomCount = dreamshroomCount;
  (window as any).__v08Dreamshrooms = { count: dreamshroomCount, arrays: dreamshroomCount / 7,
    form: "volumetric-3d", specs: dreamshroomArray(7, 1, 1).map(s => ({ stem: +s.stemHeight.toFixed(3), cap: +s.capRadius.toFixed(3), capH: +s.capHeight.toFixed(3), peak: +s.capPeak.toFixed(3), tilt: +s.tilt.toFixed(3), gillDepth: +s.gillDepth.toFixed(3), ratio: +(s.capRadius / s.stemHeight).toFixed(3), order: s.order, local: s.localGrowth, curve: +s.curve.toFixed(3), bulb: +s.bulbRadius.toFixed(3), gill: +s.gillGlow.toFixed(2), hf: +s.heightFactor.toFixed(2), dx: +s.dx.toFixed(2), dy: +s.dy.toFixed(2) })), gills: shroomGills.length, capVerts: shroomCaps.reduce((n, g) => n + g.getAttribute("position").count, 0), stemVerts: shroomStems.reduce((n, g) => n + g.getAttribute("position").count, 0),
    sequence: [0, 0.2, 0.4, 0.6, 0.8, 1].map(g => dreamshroomArray(7, g, 1).map(s => +s.localGrowth.toFixed(2))) };
  if (shroomStems.length) {
    rt.stillGroup.add(new THREE.Mesh(mergeGeoms(shroomStems), rt.shroomStemMat));
    rt.stillGroup.add(new THREE.Mesh(mergeGeoms(shroomCaps), rt.shroomCapMat));
    if (shroomGills.length) rt.stillGroup.add(new THREE.Mesh(mergeGeoms(shroomGills), rt.shroomGillMat));
  }
  for (const rn of p.runes) {
    const gt = land.byTileId.get(rn.tileId);
    if (!gt) continue;
    const h = 2 + rn.progress * 6;
    const geo = new THREE.CylinderGeometry(0.42, 0.55, h, 6);
    geo.rotateX(Math.PI / 2); geo.translate(gt.cx, gt.cy, hexZ(gt.crown) + h / 2);
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.9, 0.95, 1.05), emissive: new THREE.Color(0x2a5a72), emissiveIntensity: rn.complete ? 0.9 : 0.35, roughness: 0.6 });
    rt.stillGroup.add(new THREE.Mesh(geo, mat));
  }
}

/* The bastion's growth measure (Amendment 12 + 13): born a
   pillar with a spire; the fractal crown grows with the
   Tender's gathering. THE METER'S SEAM, named plainly:
   the ruled meter is the Tender's LIFETIME GATHERED energy
   (the little circle's kind, counted gathered so spending
   never prunes), and no door serves that count yet — the
   purse serves its balance, and tender_progress keeps exp
   and wakes, not gathered energy. Until the server serves
   it, the crown reads the seed's own gathered record — the
   energy fed into it, with its level standing for the
   gathering that raised it — through the ruled event
   model, so the crown's SHAPE is the ruled shape and only
   the meter's source waits on the server. */
function bastionGathered(sd: { level?: number; fedEnergy?: number }): number {
  return (sd.fedEnergy ?? 0) + ((sd.level ?? 1) - 1) * 30;
}

/* ── THE CROWN, PORTED WHOLE FROM THE BASTION STUDY ─────
   The construction that stood here dotted vertical one-cube
   prisms along each limb's heading at 0.673-unit steps with
   radii of 0.13–0.32; touching needs r ≥ 0.337, so every
   bead stood in clear air BY CONSTRUCTION, at every age —
   the downgrade ledger's item 1 (Nigel, 2026-12-06: "the
   tree branches not lining up right in fractal fashion is
   pretty offensive"). What stands here now is the study
   rig's own construction (voxel-bastion-study/bastion.html,
   growBudCrown), carried over whole:

   EVERY SEGMENT BEGINS WHERE ITS PARENT ENDED. A limb is an
   arc of four tapered hex segments laid between consecutive
   arc points, so neighbours share endpoints; a child sprouts
   at a point ON its parent's arc (pointAlong, at a junction
   distance fixed when the child was scheduled) with a bud
   swelling at that junction; and an element's thickness is
   a function of its OWN age only, never of its generation —
   bud, then twig, then branch, nothing popping in fat.

   The driver is the ruled one, unchanged in kind
   (Amendments 19 + 13): the gathered meter still counts
   events of ten with a fractional creep, and that count now
   advances the study's single growth quantity G — 3.5 of
   growth per event, so the 48-event cap stands at G = 168,
   the study schedule's own horizon. Along that axis the
   schedule speaks the Amendment's rhythm in its own
   grammar: limb starts arrive as births (the primaries
   across the first events, their descendants after); every
   advance of G lengthens every still-growing limb a little
   — length is a smooth function of G, and the creep moves G
   between events, so the crown is never still and never
   pops in whole; and a split is always a bud off a limb
   that has already grown long enough to bear it at its
   junction — never off the newest limb, which has no length
   yet and has scheduled no children. Every draw an element
   makes comes from an RNG stream keyed by the element's
   PATH and the bastion's seed, so the whole schedule is a
   pure function of (seed, G): the same seed at the same
   growth rebuilds the same crown on any load, and a
   different seed grows a different tree. */

/* the study's glow buckets, as materials: the beacon art's
   own values (core #FFFFFF, body #E0F0E0, mid #BEFFC2, the
   neon edge #70F070) carried as emissive over dark bark-dark
   bases, each depth of the crown wearing its own — the
   gradient that lets the crown read as a tree silhouette
   instead of a blow-out of white dashes. (The study also
   runs a grain emissive-map over these, so no two pieces
   glow quite alike; that one texture is not carried — the
   seat has no such map in hand, and the lack is named here
   rather than smoothed over.) */
const CROWN_MATS = {
  core: new THREE.MeshStandardMaterial({ color: new THREE.Color("#2A3A2E"), roughness: 0.35, metalness: 0.05, emissive: new THREE.Color("#FFFFFF"), emissiveIntensity: 3.4, vertexColors: true, side: THREE.DoubleSide }),
  body: new THREE.MeshStandardMaterial({ color: new THREE.Color("#223528"), roughness: 0.4, metalness: 0.05, emissive: new THREE.Color("#E0F0E0"), emissiveIntensity: 2.6, vertexColors: true, side: THREE.DoubleSide }),
  mid: new THREE.MeshStandardMaterial({ color: new THREE.Color("#223528"), roughness: 0.42, metalness: 0.05, emissive: new THREE.Color("#BEFFC2"), emissiveIntensity: 2.2, vertexColors: true, side: THREE.DoubleSide }),
  neon: new THREE.MeshStandardMaterial({ color: new THREE.Color("#16301A"), roughness: 0.4, metalness: 0.05, emissive: new THREE.Color("#70F070"), emissiveIntensity: 3.0, vertexColors: true, side: THREE.DoubleSide }),
} as const;
type CrownBucketName = keyof typeof CROWN_MATS;

/* one tapered hex segment between two points — the study's
   addHexSegTaper, in its own shape: a hex ring at each end,
   sized r0 and r1, facing along the segment, capped at both
   ends, so two segments that share a point MEET there */
function addHexSegTaper(b: Bucket, p0: THREE.Vector3, p1: THREE.Vector3, r0: number, r1: number) {
  const dir = p1.clone().sub(p0); const len = dir.length(); dir.normalize();
  const axv = Math.abs(dir.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(axv, dir).normalize();
  const v = new THREE.Vector3().crossVectors(dir, u);
  const i0: number[] = [], i1: number[] = [];
  for (let k = 0; k < 6; k++) {
    const th = (Math.PI / 180) * (30 + 60 * k), co = Math.cos(th), si = Math.sin(th);
    const nrm = new THREE.Vector3().addScaledVector(u, co).addScaledVector(v, si);
    const a = p0.clone().addScaledVector(nrm, r0), c = p1.clone().addScaledVector(nrm, r1);
    i0.push(b.vert(a.x, a.y, a.z, nrm.x, nrm.y, nrm.z, k / 3, 0, 1, 1, 1));
    i1.push(b.vert(c.x, c.y, c.z, nrm.x, nrm.y, nrm.z, k / 3, len * 0.8, 1, 1, 1));
  }
  for (let k = 0; k < 6; k++) { const k2 = (k + 1) % 6; b.quad(i0[k], i0[k2], i1[k2], i1[k]); }
  const c0 = b.vert(p0.x, p0.y, p0.z, -dir.x, -dir.y, -dir.z, 0.5, 0, 1, 1, 1);
  const c1 = b.vert(p1.x, p1.y, p1.z, dir.x, dir.y, dir.z, 0.5, len * 0.8, 1, 1, 1);
  for (let k = 0; k < 6; k++) { const k2 = (k + 1) % 6; b.tri(c0, i0[k2], i0[k]); b.tri(c1, i1[k], i1[k2]); }
}

const crownClamp01 = (x: number) => Math.max(0, Math.min(1, x));
const crownSS = (a: number, b: number, x: number) => { const t = crownClamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

interface CrownEl {
  path: string; depth: number; parent: CrownEl | null;
  basePos: THREE.Vector3 | null; dir0: THREE.Vector3;
  birthG: number; maxLen: number; maxRad: number; junctionDist: number;
  lenSpan: number; bendAxis: THREE.Vector3; bendAng: number;
  kids: CrownEl[]; _pts: THREE.Vector3[]; _cum: number[];
}

interface CrownStats {
  gathered: number; events: number; creep: number; growth: number;
  elements: number; scheduled: number; buds: number; twigs: number; branches: number;
  pieces: number; tris: number; reach: number; span: number; hash: string;
}

/* the growth axis: the event model counted as it always was
   — an event per ten gathered, capped at 48, the remainder
   carried as creep — advancing the study's growth quantity
   at 3.5 per event */
const CROWN_G_PER_EVENT = 3.5;
function crownGrowthOf(gathered: number): { events: number; creep: number; growth: number } {
  const events = Math.max(0, Math.min(48, Math.floor(gathered / 10)));
  const creep = Math.max(0, Math.min(1, (gathered - Math.floor(gathered / 10) * 10) / 10));
  return { events, creep, growth: (events + creep) * CROWN_G_PER_EVENT };
}

/* the study's growBudCrown, seated: the whole tree of births
   scheduled from the bastion's seed alone, then rendered at
   the growth the gathered meter has reached. veinTops are
   the bastion body's own ring-1 column tops, where the
   study roots its veins. */
function growCrown(buckets: Record<CrownBucketName, Bucket>, cx: number, cy: number, baseZ: number, seedKey: string, veinTops: { x: number; y: number; z: number }[], gathered: number): CrownStats {
  const { events, creep, growth: G } = crownGrowthOf(gathered);
  const BUD_TIME = 2.2, THICK_SPAN = 40;
  const els: CrownEl[] = []; const byPath = new Map<string, CrownEl>();
  function ssInv(y: number): number {
    y = crownClamp01(y); let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (mid * mid * (3 - 2 * mid) < y) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  function lenAt(el: CrownEl, g: number): number {
    const a = g - el.birthG; if (a <= BUD_TIME) return 0;
    return el.maxLen * crownSS(0, el.lenSpan, a - BUD_TIME);
  }
  function radAt(el: CrownEl, g: number): number {
    const a = g - el.birthG; if (a <= 0) return 0;
    if (a <= BUD_TIME) return 0.07 + 0.06 * crownSS(0, BUD_TIME, a);
    return Math.max(0.030, el.maxRad * (0.16 + 0.84 * crownSS(0, THICK_SPAN, a - BUD_TIME)));
  }
  // ---- the schedule: the whole tree of births, from the seed alone ----
  function makeEl(path: string, depth: number, parent: CrownEl | null, basePos: THREE.Vector3 | null, dir0: THREE.Vector3, birthG: number, maxLen: number, maxRad: number, junctionDist: number): CrownEl {
    const el: CrownEl = {
      path, depth, parent, basePos, dir0, birthG, maxLen, maxRad, junctionDist,
      lenSpan: 9 + maxLen * 3.2, bendAxis: new THREE.Vector3(1, 0, 0), bendAng: 0,
      kids: [], _pts: [], _cum: [],
    };
    // the element's own arc: a droop bend (deepening with
    // depth, as the oak law asks) blended with a drawn
    // irregularity — from its own stream
    const erng = mulberry32(hashStr(seedKey + ":bend:" + path));
    let axis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), dir0);
    if (axis.lengthSq() < 0.02) axis.set(1, 0, 0); axis.normalize();
    const jit = new THREE.Vector3(erng() - 0.5, erng() - 0.5, erng() - 0.5).cross(dir0);
    if (jit.lengthSq() > 0.001) axis.lerp(jit.normalize(), 0.3).normalize();
    el.bendAxis = axis;
    el.bendAng = 0.05 + depth * 0.09 + erng() * 0.14 + (erng() - 0.55) * 0.26;
    els.push(el); byPath.set(path, el);
    // children: count, junctions, staggers, directions, sizes
    // — all drawn now, in a fixed order, from the element's
    // own stream
    if (depth < 5) {
      const crng = mulberry32(hashStr(seedKey + ":kids:" + path));
      const fertile = birthG + BUD_TIME + el.lenSpan * (0.60 + crng() * 0.30);
      let nKids: number;
      if (depth === 0) nKids = 2 + (crng() < 0.5 ? 1 : 0);
      else if (depth === 1) nKids = 1 + (crng() < 0.6 ? 1 : 0);
      else if (depth === 2) nKids = 1 + (crng() < 0.6 ? 1 : 0);
      else if (depth === 3) nKids = crng() < 0.75 ? 1 : 0;
      else nKids = crng() < 0.35 ? 1 : 0;
      for (let k = 0; k < nKids; k++) {
        const frac = 0.50 + crng() * 0.45;
        const jDist = frac * maxLen;
        let cBirth = fertile + crng() * 13 + depth * 4;
        // a bud cannot sprout where the parent has not yet
        // grown: the birth waits until the parent's length
        // passes the junction
        const need = jDist * 1.04 / maxLen;
        if (need >= 1) continue;
        const gAtLen = birthG + BUD_TIME + el.lenSpan * ssInv(need);
        if (cBirth < gAtLen) cBirth = gAtLen;
        if (cBirth > 170) continue;
        const rv = new THREE.Vector3(crng() - 0.5, crng() - 0.5, crng() - 0.5);
        let ax2 = new THREE.Vector3().crossVectors(dir0, rv);
        if (ax2.lengthSq() < 0.02) ax2.set(1, 0, 0); ax2.normalize();
        const nd = dir0.clone().applyAxisAngle(ax2, 0.38 + crng() * 0.38);
        nd.z -= 0.04 + depth * 0.045 + crng() * 0.07;          // the oak droop, deepening with depth
        if (depth >= 2 && nd.z > 0.25) nd.z *= 0.8;           // outer growth flattens toward the horizontal
        nd.normalize();
        const kid = makeEl(path + "." + k, depth + 1, el, null, nd, cBirth,
          maxLen * (0.60 + crng() * 0.16), Math.max(0.045, maxRad * (0.64 + crng() * 0.14)), jDist);
        el.kids.push(kid);
      }
    }
    return el;
  }
  // primary buds: on the tower's crown shoulder (the great
  // limbs) and on the ring-1 column tops (the veins) — every
  // site and birth drawn from the seed, spread across early
  // growth. The shoulder here is this bastion's own: the
  // sites stand at baseZ + 9.2, on the centre column's crown,
  // spread 0.35–0.8 off the axis, as the study's do.
  const srng = mulberry32(hashStr(seedKey + ":sites"));
  const nLimb = 8;
  for (let k = 0; k < nLimb; k++) {
    const az = k / nLimb * Math.PI * 2 + srng() * 0.7, tilt = 0.95 + srng() * 0.35, off = 0.35 + srng() * 0.45;
    const dir = new THREE.Vector3(Math.cos(az) * Math.sin(tilt), Math.sin(az) * Math.sin(tilt), Math.cos(tilt)).normalize();
    makeEl("L" + k, 0, null, new THREE.Vector3(cx + Math.cos(az) * off, cy + Math.sin(az) * off, baseZ + 9.2 + srng() * 1.1),
      dir, 3 + srng() * 22, 2.6 + srng() * 1.0, OLD_PRISM_R * (0.46 + srng() * 0.10), 0);
  }
  let vi = 0;
  for (const t of veinTops) {
    const out = Math.atan2(t.y - cy, t.x - cx), tilt = 0.5 + srng() * 0.3;
    const dir = new THREE.Vector3(Math.cos(out) * Math.sin(tilt), Math.sin(out) * Math.sin(tilt), Math.cos(tilt)).normalize();
    makeEl("V" + (vi++), 0, null, new THREE.Vector3(t.x, t.y, t.z - 0.1),
      dir, 6 + srng() * 22, 1.2 + srng() * 0.5, OLD_PRISM_R * 0.30, 0);
  }
  // ---- render the scheduled tree at growth G ----
  let buds = 0, twigs = 0, branches = 0, crownPieces = 0, reach = 0;
  const hashParts: string[] = [];
  function pointAlong(pts: THREE.Vector3[], cum: number[], dist: number): THREE.Vector3 {
    if (dist <= 0) return pts[0].clone();
    for (let i = 0; i < cum.length; i++) {
      if (dist <= cum[i]) {
        const segLen = cum[i] - (i ? cum[i - 1] : 0), f = segLen > 0 ? (dist - (i ? cum[i - 1] : 0)) / segLen : 0;
        return pts[i].clone().lerp(pts[i + 1], f);
      }
    }
    return pts[pts.length - 1].clone();
  }
  function drawBud(pos: THREE.Vector3, dir: THREE.Vector3, scale: number) {
    const back = pos.clone().addScaledVector(dir, -0.025 * scale);
    const p1 = pos.clone().addScaledVector(dir, 0.09 * scale);
    const p2 = pos.clone().addScaledVector(dir, 0.18 * scale);
    addHexSegTaper(buckets.neon, back, p1, 0.06 * scale, 0.115 * scale);
    addHexSegTaper(buckets.neon, p1, p2, 0.115 * scale, 0.05 * scale);
    crownPieces += 2;
  }
  function renderEl(el: CrownEl) {
    if (G < el.birthG) return;
    const age = G - el.birthG;
    // the base point: a primary's drawn site, or the junction
    // on the parent's CURRENT arc — the junction's distance
    // was fixed at scheduling, and the parent has only grown
    // since, so it still sits on it
    const base = el.parent ? pointAlong(el.parent._pts, el.parent._cum, el.junctionDist) : (el.basePos as THREE.Vector3);
    if (age <= BUD_TIME) {
      drawBud(base, el.dir0, 1.0 + 0.25 * crownSS(0, BUD_TIME, age));
      buds++;
      el._pts = [base.clone(), base.clone().addScaledVector(el.dir0, 0.16)]; el._cum = [0.16];
      hashParts.push(el.path + "@" + Math.round(el.birthG * 10) + ":bud");
      return;
    }
    const len = lenAt(el, G), rad = radAt(el, G);
    const growing = (age - BUD_TIME) < el.lenSpan;
    // the element's arc: four sub-segments, the direction
    // bending a little further at each step around its drawn
    // axis — consecutive segments share endpoints by
    // construction, so the limb is one continuous rod
    const pts = [base.clone()]; const cum: number[] = []; let acc = 0, p = base.clone();
    for (let i = 0; i < 4; i++) {
      const d = el.dir0.clone().applyAxisAngle(el.bendAxis, el.bendAng * (i / 4));
      const np = p.clone().addScaledVector(d, len / 4);
      pts.push(np); acc += len / 4; cum.push(acc); p = np;
    }
    el._pts = pts; el._cum = cum;
    const bucket = buckets[el.depth === 0 ? "core" : el.depth === 1 ? "body" : "mid"];
    for (let i = 0; i < 4; i++) {
      const t0 = i / 4, t1 = (i + 1) / 4;
      addHexSegTaper(bucket, pts[i], pts[i + 1], rad * (1 - 0.38 * t0), rad * (1 - 0.38 * t1));
      crownPieces++;
    }
    const tip = pts[4];
    const rr = Math.hypot(tip.x - cx, tip.y - cy); if (rr > reach) reach = rr;
    if (growing) { drawBud(tip, el.dir0.clone().applyAxisAngle(el.bendAxis, el.bendAng), 1.0); twigs++; }
    else branches++;
    hashParts.push(el.path + "@" + Math.round(el.birthG * 10) + ":" + tip.x.toFixed(2) + "," + tip.y.toFixed(2) + "," + tip.z.toFixed(2));
    for (const kid of el.kids) renderEl(kid);
  }
  for (const el of els) if (!el.parent) renderEl(el);
  void byPath;
  return {
    gathered, events, creep, growth: G,
    elements: els.filter((e) => G >= e.birthG).length, scheduled: els.length,
    buds, twigs, branches, pieces: crownPieces, tris: crownPieces * 24,
    reach: Math.round(reach * 100) / 100, span: Math.round(reach * 200) / 100,
    hash: hashStr(hashParts.join("|")).toString(16),
  };
}

/* The full-grown bastion, built OUT OF HEXES (Nigel,
   2026-12-05): the world's own small hex prisms — a slim
   body stepping up, a spire spearing from its own top, and
   the fractal crown sprawling from the crown shoulder like
   a southern live oak. The crown's construction is the
   bastion study's, ported whole (growCrown, above): limbs
   grown as arcs of tapered hex segments sharing endpoints,
   bud-born and continuous at every age. Seeded per bastion,
   so every bastion's crown is its own. */
function buildBastionForm(cx: number, cy: number, baseZ: number, seedKey: string, gathered: number, mat: THREE.Material): { mesh: THREE.Object3D; heart: { x: number; y: number; z: number }; crown: CrownStats } {
  const bucket = new Bucket();
  const rng = mulberry32(hashStr(seedKey));
  const rad = OLD_PRISM_R;
  const colAt = (i: number, j: number) => ({ x: cx + OLD_LATTICE_S * (i + j / 2), y: cy + OLD_LATTICE_S * (Math.sqrt(3) / 2) * j });
  const stack = (i: number, j: number, h: number, rScale = 1) => {
    const c = colAt(i, j);
    for (let z = 0; z < h; z++) addPrism(bucket, bucket, c.x, c.y, baseZ + z, rad * rScale, 3, 0b111111, true, true, 1);
  };
  // the body: nineteen columns, five across, stepping inward
  // (the ring-1 tops are remembered as they stand — the
  // crown's veins root on them, as the study's do)
  const RING: [number, number][] = [[0, 0], [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1], [2, 0], [2, -1], [2, -2], [1, -2], [0, -2], [-1, -1], [-2, 0], [-2, 1], [-2, 2], [-1, 2], [0, 2], [1, 1]];
  const veinTops: { x: number; y: number; z: number }[] = [];
  for (const [i, j] of RING) {
    const d = (Math.abs(i) + Math.abs(j) + Math.abs(i + j)) / 2;
    const h = d === 0 ? 10 : d === 1 ? 8 + Math.floor(rng() * 2) : 6 + Math.floor(rng() * 2);
    stack(i, j, h);
    if (d === 1) { const c = colAt(i, j); veinTops.push({ x: c.x, y: c.y, z: baseZ + h }); }
  }
  // the spire: the centre column's own continuation, stepping
  // to a point, up through where the crown will sprawl
  const cc = colAt(0, 0);
  let sz = baseZ + 10;
  for (const rs of [1, 0.78, 0.55, 0.34]) { addPrism(bucket, bucket, cc.x, cc.y, sz, rad * rs, 3, 0b111111, true, true, 1); sz += 1; }
  addPrism(bucket, bucket, cc.x, cc.y, sz, rad * 0.16, 3, 0b111111, true, true, 1);
  const topZ = sz + 1;
  // the crown: the study's bud-born construction, grown by
  // the gathered meter through the event model's growth
  // axis (growCrown, above) — every segment beginning where
  // its parent ended, sprawling like the southern oak from
  // the crown shoulder and the ring-1 veins
  const crownBuckets: Record<CrownBucketName, Bucket> = { core: new Bucket(), body: new Bucket(), mid: new Bucket(), neon: new Bucket() };
  const crown = growCrown(crownBuckets, cx, cy, baseZ, seedKey, veinTops, gathered);
  const group = new THREE.Group();
  const bodyMesh = bucket.build(mat);
  if (bodyMesh) group.add(bodyMesh);
  for (const name of Object.keys(CROWN_MATS) as CrownBucketName[]) {
    const m = crownBuckets[name].build(CROWN_MATS[name]);
    if (m) group.add(m);
  }
  // the drive's census of crowns (the window handle's
  // pattern): each bastion's grown crown, counted and
  // hashed from its own schedule — the same seed at the
  // same growth reads identically on any load
  const w = window as unknown as Record<string, unknown>;
  const census = (w.__v08Crowns as Record<string, CrownStats> | undefined) ?? {};
  census[seedKey] = crown;
  w.__v08Crowns = census;
  return { mesh: group, heart: { x: cx, y: cy, z: baseZ + 6 }, crown };
  void topZ;
}

/* TELEKINETIC BRICKS in flight: the stored road reckoned
 * per frame on the server's clock — levitating at the
 * source column until its stream moment, orbiting the
 * Awokin's focus as nucleus, then released to its
 * destination.
 * The brick never spins; rotation stays identity. */
function advanceTelekinetic(rt: Runtime) {
  const now = Date.now();
  for (const entry of rt.telekineticMeshes.values()) {
    const f = entry.flight;
    // CHUNK FLIGHT (Nigel, 2026-12-27): actual bricks in
    // their world configuration, lifted and moved as one
    // piece — shared anchor road + fixed offset, no bob,
    // no stagger, no rearrangement until peel.
    if (f.chunk) {
      const anchor = f.chunk.anchorWaypoints;
      let pt: { q: number; r: number; z: number };
      if (now <= f.chunk.peelAt) {
        const span = Math.max(1, f.chunk.peelAt - f.startedAt);
        const t = Math.min(1, Math.max(0, (now - f.startedAt) / span));
        const lens: number[] = []; let total = 0;
        for (let k = 1; k < anchor.length; k++) {
          const d = Math.hypot(anchor[k].q - anchor[k-1].q, anchor[k].r - anchor[k-1].r)
            + Math.abs(anchor[k].z - anchor[k-1].z) / 17;
          lens.push(d); total += d;
        }
        let want = t * total; pt = anchor[anchor.length - 1];
        for (let k = 0; k < lens.length; k++) {
          if (want <= lens[k] || k === lens.length - 1) {
            const u = lens[k] > 0 ? Math.min(1, want / lens[k]) : 1;
            pt = { q: anchor[k].q + (anchor[k+1].q - anchor[k].q) * u,
              r: anchor[k].r + (anchor[k+1].r - anchor[k].r) * u,
              z: anchor[k].z + (anchor[k+1].z - anchor[k].z) * u };
            break;
          }
          want -= lens[k];
        }
        pt = { q: pt.q + f.chunk.offset.q, r: pt.r + f.chunk.offset.r, z: pt.z + f.chunk.offset.z };
      } else {
        const end = f.waypoints[f.waypoints.length - 1];
        const peelStart = { q: anchor[anchor.length-1].q + f.chunk.offset.q,
          r: anchor[anchor.length-1].r + f.chunk.offset.r,
          z: anchor[anchor.length-1].z + f.chunk.offset.z };
        const span = Math.max(1, f.endsAt - f.chunk.peelAt);
        const t = Math.min(1, Math.max(0, (now - f.chunk.peelAt) / span));
        pt = { q: peelStart.q + (end.q - peelStart.q) * t,
          r: peelStart.r + (end.r - peelStart.r) * t,
          z: peelStart.z + (end.z - peelStart.z) * t };
      }
      const w = axialWorld(pt.q, pt.r);
      entry.grp.position.set(w.x, w.y, hexZ(pt.z));
      entry.grp.rotation.set(0, 0, 0);
      entry.grp.visible = true;
      continue;
    }
    const span = Math.max(1, f.endsAt - f.startedAt);
    const t = Math.min(1, Math.max(0, (now - f.startedAt) / span));
    let want = t * entry.total;
    let pt = f.waypoints[f.waypoints.length - 1];
    for (let k = 0; k < entry.lens.length; k++) {
      if (want <= entry.lens[k] || k === entry.lens.length - 1) {
        const a = f.waypoints[k], b = f.waypoints[k + 1];
        const f2 = entry.lens[k] > 0 ? Math.min(1, want / entry.lens[k]) : 1;
        pt = { q: a.q + (b.q - a.q) * f2, r: a.r + (b.r - a.r) * f2,
          z: a.z + (b.z - a.z) * f2 };
        break;
      }
      want -= entry.lens[k];
    }
    const w = axialWorld(pt.q, pt.r);
    // waiting its stream moment, the pulled-out brick
    // hovers with a small living bob over its column
    const hover = now < f.startedAt
      ? Math.sin(now / 1000 * Math.PI * 2 * 1.4 + f.seq * 1.7) * 0.12 : 0;
    entry.grp.position.set(w.x, w.y, hexZ(pt.z) + hover);
    entry.grp.rotation.set(0, 0, 0);
    entry.grp.visible = true;
  }
}
/* TENDER TERRAFORM (Nigel, 2026-12-15): held bricks orbit
 * the pointer point — nucleus orbit round the Tender's
 * point of attention, as the Awokin's clusters orbit
 * theirs. On release the orbit stands until the server
 * settles the bricks and serves their falls; then gravity
 * takes them (advanceFalling). Telekinesis holds them;
 * gravity only ever takes a brick that was let go. */
function advanceTenderHold(rt: Runtime) {
  const hold = rt.tenderHold;
  if (!hold) return;
  const now = Date.now();
  const cx = LATTICE_S * (hold.i + hold.j / 2), cy = LATTICE_S * (Math.sqrt(3) / 2) * hold.j;
  hold.bricks.forEach((b, k) => {
    const ang = now / 1000 * 1.6 + b.phase;
    const rad = 1.7 + (k % 3) * 0.8;
    const z = hexZ(9) + Math.sin(now / 1000 * 2.2 + b.phase) * 0.22;
    b.grp.position.set(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, z);
    b.grp.rotation.set(0, 0, 0);
  });
}
/* FALLING-BRICK GRAVITY (Nigel, 2026-12-15): "Gravity for
 * falling bricks only, land stays free." A let-go, thrown
 * or erosion-shed brick falls on the server's served
 * flight — accelerating (z = fromZ − ½gt²), tumbling a
 * whole flip about its served axis, bouncing once small,
 * rocking to rest on its settled column. The mesh pivots
 * at the brick's heart so the tumble is the brick's own.
 * Drawn falls cap at 96 concurrent (Keeper cap, iPad):
 * past it a shed settles grouped in the land refresh, as
 * the server counted it — never a stand-in brick. */
const MAX_FALLING_DRAWN = 96;
function brickSkinOf(element: string): Skin {
  return element === "root" ? "grass" : element === "stone" ? "rock"
    : element === "sky" ? "skyrock" : element === "tide" ? "wetrock"
    : element === "fire" ? "clay" : "dirt";
}
function addFallingFlight(rt: Runtime, flight: FallingBrickFlight, heldGrp?: THREE.Group) {
  const key = `${flight.brickId}:${flight.startedAt}`;
  if (rt.fallingMeshes.has(key) || fallingEndsAt(flight) <= Date.now()) {
    if (heldGrp) { rt.figureGroup.remove(heldGrp); disposeGroup(heldGrp); }
    return;
  }
  if (rt.fallingMeshes.size >= MAX_FALLING_DRAWN) {
    if (heldGrp) { rt.figureGroup.remove(heldGrp); disposeGroup(heldGrp); }
    return;
  }
  let grp = heldGrp;
  // Continuity offset: a held brick falls from its orbit
  // seat, blending onto the served road through the fall.
  let offI = 0, offJ = 0, offZ = 0;
  if (grp) {
    const j = grp.position.y / (LATTICE_S * (Math.sqrt(3) / 2));
    const i = grp.position.x / LATTICE_S - j / 2;
    offI = i - flight.fromI; offJ = j - flight.fromJ;
    offZ = grp.position.z / HEX_HEIGHT - flight.fromZ;
  } else {
    const skin = brickSkinOf(flight.element);
    grp = new THREE.Group();
    const topB = new Bucket(), sideB = new Bucket();
    addPrism(topB, skin === "grass" ? sideB : topB, 0, 0, 1, PRISM_R, MATTER[skin].span);
    const tm = topB.build(rt.mats[skin]); if (tm) grp.add(tm);
    if (skin === "grass") { const sm = sideB.build(rt.mats.dirt); if (sm) grp.add(sm); }
    rt.figureGroup.add(grp);
  }
  // pivot at the brick's heart for the tumble
  for (const child of grp.children) child.position.z = -HEX_HEIGHT / 2;
  const axisRad = flight.tumbleAxisDeg * Math.PI / 180;
  rt.fallingMeshes.set(key, {
    grp, flight, offI, offJ, offZ,
    axis: new THREE.Vector3(Math.cos(axisRad), Math.sin(axisRad), 0),
  });
}
/** Held bricks loosed: each falls on its served flight;
 *  a brick the server did not settle leaves the air. */
function looseHeldBricks(rt: Runtime,
    bricks: { id: number; grp: THREE.Group; phase: number }[],
    flights: FallingBrickFlight[]) {
  const byId = new Map(flights.map((f) => [f.brickId, f]));
  for (const b of bricks) {
    const f = byId.get(b.id);
    if (f) addFallingFlight(rt, f, b.grp);
    else { rt.figureGroup.remove(b.grp); disposeGroup(b.grp); }
  }
}
function advanceFalling(rt: Runtime) {
  if (!rt.fallingMeshes.size) return;
  const now = Date.now();
  const sample: { brickId: number; kind: string; z: number; phase: string }[] = [];
  for (const [key, entry] of rt.fallingMeshes) {
    const pose = fallingPoseAt(entry.flight, now);
    if (pose.phase === "done") {
      rt.figureGroup.remove(entry.grp); disposeGroup(entry.grp);
      rt.fallingMeshes.delete(key);
      continue;
    }
    const u = entry.flight.fallMs > 0
      ? Math.min(1, Math.max(0, (now - entry.flight.startedAt) / entry.flight.fallMs)) : 1;
    const blend = pose.phase === "falling" ? (1 - u) * (1 - u) : 0;
    const i = pose.i + entry.offI * blend;
    const j = pose.j + entry.offJ * blend;
    const z = pose.z + entry.offZ * blend;
    entry.grp.position.set(
      LATTICE_S * (i + j / 2), LATTICE_S * (Math.sqrt(3) / 2) * j,
      hexZ(z) + HEX_HEIGHT / 2);
    entry.grp.quaternion.setFromAxisAngle(entry.axis, pose.pitch);
    entry.grp.visible = pose.phase !== "waiting";
    if (sample.length < 8)
      sample.push({ brickId: entry.flight.brickId, kind: entry.flight.kind,
        z: Math.round(z * 100) / 100, phase: pose.phase });
  }
  const w = window as unknown as Record<string, unknown>;
  const prev = (w.__v08Falling ?? {}) as { maxCount?: number; phasesSeen?: string[] };
  const phasesSeen = new Set(prev.phasesSeen ?? []);
  for (const s of sample) phasesSeen.add(s.phase);
  w.__v08Falling = { count: rt.fallingMeshes.size, sample, at: now,
    maxCount: Math.max(prev.maxCount ?? 0, rt.fallingMeshes.size),
    phasesSeen: [...phasesSeen] };
}
/* AWOKIN BOB (Nigel, 2026-12-14: more bob to Awokin
 * movement): a travelling Awokin rides a clear bob;
 * standing/working, a smaller hover bob keeps it alive.
 * The Tender and the dark keep their own gaits. */
const AWOKIN_BOB_TRAVEL = 0.55;
const AWOKIN_BOB_HOVER = 0.22;
/* The stored road reckoned at a moment — the server's own
 * piecewise law, via point and all (brick collision bends
 * the road; the seat draws the bent road, never a dodge
 * of its own invention for placed bricks). */
function lifeRoadPosAt(road: { fromQ: number; fromR: number; fromZ: number;
    viaQ?: number | null; viaR?: number | null; viaZ?: number | null;
    waypoints?: { q: number; r: number; z: number }[] | null;
    toQ: number; toR: number; toZ: number; startedAt: number; endsAt: number },
    atMs: number) {
  const span = Math.max(1, road.endsAt - road.startedAt);
  const t = Math.min(1, Math.max(0, (atMs - road.startedAt) / span));
  // carrier collision (2026-12-14): the stored clear road,
  // reckoned piecewise at constant pace like the server's
  if (road.waypoints && road.waypoints.length >= 2) {
    const pts = road.waypoints;
    const seg = (a: { q: number; r: number; z: number }, b: { q: number; r: number; z: number }) =>
      Math.hypot(b.q - a.q, b.r - a.r) + Math.abs(b.z - a.z) / 17;
    let total = 0; const lens: number[] = [];
    for (let k = 1; k < pts.length; k++) { const d = seg(pts[k - 1], pts[k]); lens.push(d); total += d; }
    let want = t * total;
    for (let k = 0; k < lens.length; k++) {
      if (want <= lens[k] || k === lens.length - 1) {
        const u = lens[k] > 0 ? Math.min(1, want / lens[k]) : 1;
        const a = pts[k], b = pts[k + 1];
        return { q: a.q + (b.q - a.q) * u, r: a.r + (b.r - a.r) * u,
          z: a.z + (b.z - a.z) * u };
      }
      want -= lens[k];
    }
    return pts[pts.length - 1];
  }
  if (road.viaQ != null && road.viaR != null && road.viaZ != null) {
    const seg = (aq: number, ar: number, az: number, bq: number, br: number, bz: number) =>
      Math.hypot(bq - aq, br - ar) + Math.abs(bz - az) / 17;
    const d1 = seg(road.fromQ, road.fromR, road.fromZ, road.viaQ, road.viaR, road.viaZ);
    const d2 = seg(road.viaQ, road.viaR, road.viaZ, road.toQ, road.toR, road.toZ);
    const split = d1 + d2 > 0 ? d1 / (d1 + d2) : 0.5;
    if (t <= split) {
      const u = split > 0 ? t / split : 1;
      return { q: road.fromQ + (road.viaQ - road.fromQ) * u,
        r: road.fromR + (road.viaR - road.fromR) * u,
        z: road.fromZ + (road.viaZ - road.fromZ) * u };
    }
    const u = split < 1 ? (t - split) / (1 - split) : 1;
    return { q: road.viaQ + (road.toQ - road.viaQ) * u,
      r: road.viaR + (road.toR - road.viaR) * u,
      z: road.viaZ + (road.toZ - road.viaZ) * u };
  }
  return { q: road.fromQ + (road.toQ - road.fromQ) * t,
    r: road.fromR + (road.toR - road.fromR) * t,
    z: road.fromZ + (road.toZ - road.fromZ) * t };
}
function syncWeapon(rt: Runtime, key: string | null) {
  if (!key) {
    if (rt.weapon) {
      rt.figureGroup.remove(rt.weapon.spr);
      (rt.weapon.spr.material as THREE.Material).dispose();
      if (rt.weapon.shieldSpr) { rt.figureGroup.remove(rt.weapon.shieldSpr); (rt.weapon.shieldSpr.material as THREE.Material).dispose(); }
      if (rt.weapon.trailLine) { rt.figureGroup.remove(rt.weapon.trailLine); rt.weapon.trailLine.geometry.dispose(); (rt.weapon.trailLine.material as THREE.Material).dispose(); }
      rt.weapon = null;
    }
    return;
  }
  if (rt.weapon?.key === key) return;
  syncWeapon(rt, null);
  // His golden arrow (Artwork 2 crop, unchanged): two-thirds
  // (2026-10-22), then 50% smaller again (Nigel, 2026-12-18)
  // — 2.6 × 2/3 × 1/2 ≈ 0.87 world units tall.
  const wH = key === "arrow" ? 2.6 * (2 / 3) * 0.5 : 2.6;
  const spr = makeSprite(wH, 0.62);
  spr.center.set(0.5, 0.5);
  faceTexture(weaponImg(key as WeaponKey), (tex) => { if (spr.parent) dressSprite(spr, tex, wH); });
  rt.figureGroup.add(spr);
  let shieldSpr: THREE.Sprite | null = null;
  if (key === "swordshield") {
    shieldSpr = makeSprite(2.2, 0.8);
    shieldSpr.center.set(0.5, 0.5);
    const sh = shieldSpr;
    faceTexture(shieldImg(), (tex) => { if (sh.parent) dressSprite(sh, tex, 2.2); });
    rt.figureGroup.add(shieldSpr);
  }
  rt.weapon = { spr, shieldSpr, key, flight: null, arrowFlight: null, trail: [], trailLine: null, queue: [], lunges: 0 };
}
function advanceWeapon(rt: Runtime, dt: number) {
  const w = rt.weapon; if (!w) return;
  const tenderG = rt.glides.get("tender");
  if (!tenderG) { w.spr.visible = false; if (w.shieldSpr) w.shieldSpr.visible = false; return; }
  w.spr.visible = true; if (w.shieldSpr) w.shieldSpr.visible = true;
  const now = Date.now() / 1000;
  const ang = now * 0.85;
  const home = {
    x: tenderG.spr.position.x + Math.cos(ang) * 2.3,
    y: tenderG.spr.position.y + Math.sin(ang) * 2.3,
    z: tenderG.spr.position.z + TENDER_FIGURE_H * 0.58 + Math.sin(now * 2.1) * 0.22,
  };
  if (!w.flight && !w.arrowFlight && w.queue.length) {
    const t = w.queue.shift()!;
    if (w.key === "arrow") {
      const dist = Math.hypot(t.tx - home.x, t.ty - home.y);
      w.arrowFlight = { fx: home.x, fy: home.y, fz: home.z, ...t,
        t: 0, dur: Math.max(0.18, Math.min(0.95, dist * 0.028)), phase: "out" };
      w.trail = [];
    } else {
      const dist = Math.hypot(t.tx - home.x, t.ty - home.y);
      w.flight = { ...t, t: 0, dur: Math.max(0.42, Math.min(1.1, dist * 0.045)) };
    }
    w.lunges++;
  }
  if (w.arrowFlight) {
    // THE SMALL PROJECTILE'S ARC, WORN BY THE ARROW (Nigel,
    // 2026-12-18): the shard's own law — linear lerp, sin
    // height bump — out to the foe, then the same arc home
    // to the moving orbit point. The tip rides the arc's
    // velocity (projected to screen; the art's nose sits
    // 28° above its image axis, the Ground's measure).
    const f = w.arrowFlight;
    f.t += dt / f.dur;
    const tgt = f.phase === "out" ? { x: f.tx, y: f.ty, z: f.tz } : home;
    const posAt = (t: number) => ({
      x: f.fx + (tgt.x - f.fx) * t,
      y: f.fy + (tgt.y - f.fy) * t,
      z: f.fz + (tgt.z - f.fz) * t + Math.sin(Math.PI * t) * 2.4,
    });
    if (f.t >= 1) {
      if (f.phase === "out") {
        const dist = Math.hypot(home.x - f.tx, home.y - f.ty);
        w.arrowFlight = { fx: f.tx, fy: f.ty, fz: f.tz, tx: home.x, ty: home.y, tz: home.z,
          t: 0, dur: Math.max(0.18, Math.min(0.95, dist * 0.028)), phase: "home" };
        w.spr.position.set(f.tx, f.ty, f.tz);
      } else {
        w.arrowFlight = null;
        (w.spr.material as THREE.SpriteMaterial).rotation = 0;
        w.spr.position.set(home.x, home.y, home.z);
      }
    } else {
      const pos = posAt(f.t);
      const ahead = posAt(Math.min(1, f.t + 0.02));
      w.spr.position.set(pos.x, pos.y, pos.z);
      const a3 = new THREE.Vector3(pos.x, pos.y, pos.z).project(rt.camera);
      const b3 = new THREE.Vector3(ahead.x, ahead.y, ahead.z).project(rt.camera);
      if (Math.hypot(b3.x - a3.x, b3.y - a3.y) > 0.0001) {
        (w.spr.material as THREE.SpriteMaterial).rotation =
          Math.atan2(b3.y - a3.y, b3.x - a3.x) + 28 * Math.PI / 180;
      }
      w.trail.push({ x: pos.x, y: pos.y, z: pos.z, t: now });
    }
  } else if (w.flight) {
    w.flight.t += dt / w.flight.dur;
    if (w.flight.t >= 1) { w.flight = null; w.spr.position.set(home.x, home.y, home.z); }
    else {
      // out and back on one arc: it spears the foe at the
      // arc's heart and returns to his side
      const k = Math.sin(Math.PI * w.flight.t);
      const ease = k * k * (3 - 2 * k);
      w.spr.position.set(
        home.x + (w.flight.tx - home.x) * ease,
        home.y + (w.flight.ty - home.y) * ease,
        home.z + (w.flight.tz - home.z) * ease + Math.sin(Math.PI * w.flight.t) * 1.1,
      );
    }
  } else w.spr.position.set(home.x, home.y, home.z);
  // The tracer: flown path, 420 ms memory, fading gold.
  w.trail = w.trail.filter((pt) => now - pt.t <= 0.42);
  if (w.key === "arrow" && w.trail.length > 1) {
    if (!w.trailLine) {
      w.trailLine = new THREE.Line(new THREE.BufferGeometry(),
        new THREE.LineBasicMaterial({ color: 0xffecb4, transparent: true, opacity: 0.55, depthWrite: false }));
      rt.figureGroup.add(w.trailLine);
    }
    w.trailLine.visible = true;
    w.trailLine.geometry.setFromPoints(w.trail.map((pt) => new THREE.Vector3(pt.x, pt.y, pt.z)));
  } else if (w.trailLine) w.trailLine.visible = false;
  if (w.shieldSpr) w.shieldSpr.position.set(
    tenderG.spr.position.x - Math.cos(ang) * 2.3,
    tenderG.spr.position.y - Math.sin(ang) * 2.3,
    tenderG.spr.position.z + TENDER_FIGURE_H * 0.5 + Math.cos(now * 2.1) * 0.18,
  );
}

/* COLLISION LAW (Nigel's photo, 2026-12-24: a body
 * standing inside the bastion slab). Every standing
 * solid on this face — bastion buildings AND grown
 * beacon/bastion seeds (the same drawn form), saplings,
 * watchtowers at their drawn seats — as a disc in the
 * world metric with its foot and crown, so a body under
 * an island or above a trunk is not barred by it, and a
 * body at ground level never stands inside it. The
 * server settles by the same registry (standingPillars)
 * and the flat face strides by its mirror. */
function collisionObstacles(rt: Runtime): CollisionObstacle[] {
  const p = _propsRef?.current;
  if (!p || !rt.land) return [];
  const out: CollisionObstacle[] = [];
  const tileById = new Map(p.tiles.map((t) => [t.id, t]));
  const add = (q: number, r: number, radius: number, kind: string, height: number) => {
    const standing = out.find((o) => o.q === q && o.r === r &&
      (o.kind === "bastion" || o.kind === "beacon") && (kind === "bastion" || kind === "beacon"));
    const baseZ = seatTopAt(rt.land!, q, r) - 0.5;
    if (standing) {
      standing.radius = Math.max(standing.radius, radius);
      standing.kind = kind === "bastion" ? "bastion" : standing.kind;
      standing.topZ = Math.max(standing.topZ ?? 0, baseZ + height);
      return;
    }
    out.push({ q, r, radius, kind, baseZ, topZ: baseZ + height });
  };
  for (const t of p.tiles)
    if (t.building === "bastion") add(t.q, t.r, OBSTACLE_RADIUS_BASTION, "bastion", 15);
  const seatsByTile = new Map<number, typeof p.buildings>();
  for (const b of p.buildings) {
    if (b.buildingType === "dream-wheat") continue;
    const arr = seatsByTile.get(b.tileId) ?? [];
    arr.push(b); seatsByTile.set(b.tileId, arr);
  }
  for (const arr of seatsByTile.values()) {
    arr.forEach((b, seatIndex) => {
      const t = tileById.get(b.tileId);
      if (!t) return;
      if (b.buildingType === "bastion") add(t.q, t.r, OBSTACLE_RADIUS_BASTION, "bastion", 15);
      else if (b.buildingType === "watchtower") {
        const off = arr.length === 1 ? { dq: 0, dr: 0 }
          : seatIndex === 0 ? { dq: -0.2772, dr: 0.0444 } : { dq: 0.2772, dr: -0.2305 };
        add(t.q + off.dq, t.r + off.dr, OBSTACLE_RADIUS_TOWER, "tower", 9);
      }
    });
  }
  for (const sd of p.seeds) {
    if (sd.state !== "held" && sd.state !== "first") continue;
    if (sd.stage === "starseed") continue;
    const t = tileById.get(sd.tileId);
    if (!t) continue;
    if (sd.stage === "sapling") add(t.q, t.r, OBSTACLE_RADIUS_SAPLING, "sapling", 6);
    else if (sd.stage === "bastion") add(t.q, t.r, OBSTACLE_RADIUS_BASTION, "bastion", 15);
    else add(t.q, t.r, OBSTACLE_RADIUS_BEACON, "beacon", 15);
  }
  // THE BUILD SYSTEM: standing walls/windows and SHUT doors are
  // solid — discs along each edge; an open door lets bodies pass.
  // (Permission itself is the server's law: useHomeDoor.)
  for (const b of p.snapBuild?.buildings ?? []) for (const pc of b.pieces) {
    if (pc.state !== "standing" || pc.level !== 1) continue;
    // Gap defences and shut gate/portcullis/double-door are
    // solid to bodies at ground level; the arch passes at
    // its centre (side discs only, below).
    const solid = ["wall", "window", "half-wall", "low-wall", "palisade-wall",
      "spike-wall", "barricade", "crenellated-wall", "arch-wall"].includes(pc.kind)
      || (["door", "gate", "double-door", "portcullis"].includes(pc.kind) && !pc.doorOpen);
    if (!solid) continue;
    const cx = (pc.gx * 3 + 1.5) * LATTICE_S, cy = (pc.gy * 3 + 1.5) * LATTICE_S;
    const ex = cx + (pc.rot === 1 ? 1.5 * LATTICE_S : pc.rot === 3 ? -1.5 * LATTICE_S : 0);
    const ey = cy + (pc.rot === 0 ? 1.5 * LATTICE_S : pc.rot === 2 ? -1.5 * LATTICE_S : 0);
    for (const f of pc.kind === "arch-wall" ? [-0.66, 0.66] : [-0.66, 0, 0.66]) {
      const wx = ex + (pc.rot === 0 || pc.rot === 2 ? f * 1.5 * LATTICE_S : 0);
      const wy = ey + (pc.rot === 1 || pc.rot === 3 ? f * 1.5 * LATTICE_S : 0);
      const r = wy / (LATTICE_S * 0.8660254 * 17);
      const q = (wx / LATTICE_S - 8.5 * r) / 17;
      out.push({ q, r, radius: 0.075, kind: ["door", "gate", "double-door", "portcullis"].includes(pc.kind) ? "snap-door" : "snap-wall",
        baseZ: pc.datumEighths / 8, topZ: pc.datumEighths / 8 + 6 });
    }
  }
  return out;
}
function glideBodyRadius(gkey: string, g: Glide): number {
  if (gkey === "tender") return BODY_RADIUS_TENDER;
  if (gkey.startsWith("aw:")) return BODY_RADIUS_AWOKIN;
  return enemyBodyRadius(g.species, g.sizeClass);
}

function advanceGlides(rt: Runtime, dt: number) {
  const land = rt.land; if (!land || dt <= 0) return;
  const movement = _propsRef?.current?.movementRef?.current;
  const obstacles = collisionObstacles(rt);
  for (const [gkey, g] of rt.glides) {
    const prevQ = g.curQ, prevR = g.curR;
    // CONTINUOUS MOVEMENT (Nigel, 2026-12-18): a figure the
    // stream carries is drawn from its interpolation buffer
    // — ~120 ms behind the newest sample, lerped between
    // samples — in place, transform only. The snapshot's
    // roads/targets do not re-seat it. First contact eases
    // in over a few frames (no snap); a true teleport
    // (>3 tiles) seats at once. Stale stream: fall through
    // to the snapshot roads below, exactly as before.
    // The Tender is exempt while his body is published:
    // WASD prediction is local and immediate, and the
    // stream's tender sample is only the reconcile witness
    // (small error never snaps him back).
    const tenderBodyEarly = gkey === "tender" ? _propsRef?.current?.tenderBodyRef?.current : null;
    const streamed = movement && !tenderBodyEarly ? movement.at(gkey, Date.now()) : null;
    if (streamed) {
      // The interpolated place IS the place — no chase
      // ease on top of interpolation (that second
      // smoothing was the rubber-band overlay, Nigel
      // 2026-12-18). One timing system, drawn as reckoned.
      g.curQ = streamed.q; g.curR = streamed.r;
      g.lifeZ = streamed.z != null ? hexZ(streamed.z) : null;
      g.tgtQ = g.curQ; g.tgtR = g.curR;
    } else if (g.lifeRoad) {
      // NO SNAP TO A NEW ROAD (Nigel, 2026-12-17: "awokin
      // jump to different positions frequently as if
      // reloading"): a fresh road's from-point is where
      // the server reckoned the body when the tick ran;
      // the drawn figure has since travelled the old road
      // on, so seating it straight on the new road's
      // reckoning teleported it back/forward every tick.
      // The figure now EASES to the road's reckoning at
      // its own pace plus a catch-up share — a true
      // teleport (recall/spawn, >3 tiles) still seats at
      // once.
      const pos = lifeRoadPosAt(g.lifeRoad, Date.now());
      const dq = pos.q - g.curQ, dr = pos.r - g.curR;
      const d = Math.hypot(dq, dr);
      if (d > 3) { g.curQ = pos.q; g.curR = pos.r; }
      else if (d > 0.0001) {
        const step = Math.min(d, Math.min(g.speed, 1.2) * dt + d * Math.min(1, dt * 3));
        g.curQ += (dq / d) * step; g.curR += (dr / d) * step;
      }
      const wantZ = hexZ(pos.z);
      if (g.lifeZ === null || Math.abs(wantZ - g.lifeZ) > hexZ(6)) g.lifeZ = wantZ;
      else g.lifeZ += (wantZ - g.lifeZ) * Math.min(1, dt * 4);
      g.tgtQ = g.curQ; g.tgtR = g.curR;
    }
    // THE BODY DRIVES THE FIGURE (2026-12-17): where the
    // stride engine publishes the body, the figure IS the
    // body — every frame, fractional tile and all — so WASD
    // answers in the same instant on open ground and at a
    // refused crossing alike. The tile glide below remains
    // only for a seat with no body published.
    const tenderBody = gkey === "tender" ? _propsRef?.current?.tenderBodyRef?.current : null;
    if (tenderBody) { g.tgtQ = tenderBody.q; g.tgtR = tenderBody.r; }
    const dx = g.tgtQ - g.curQ, dy = g.tgtR - g.curR;
    const dist = Math.hypot(dx, dy);
    // Traverse feel: the Tender eases into and out of his
    // stride instead of snapping to full pace (acceleration
    // ~3/s up, ~4/s down); other figures keep their law.
    let pace = g.speed;
    if (gkey === "tender") {
      const want = dist > 0.02 ? 1 : 0;
      g.velEase = Math.max(0, Math.min(1, (g.velEase ?? 0) + (want ? 3 : -4) * dt));
      pace = g.speed * (0.35 + 0.65 * (g.velEase ?? 0));
    }
    let movedQ = 0, movedR = 0;
    if (dist > 0.0001) {
      const step = tenderBody ? dist : Math.min(dist, pace * dt);
      movedQ = (dx / dist) * step; movedR = (dy / dist) * step;
      g.curQ += movedQ; g.curR += movedR;
    }
    // STANDING SOLIDS (collision law): the drawn body is
    // resolved segment-wise against every disc at its own
    // core radius — whatever road, stream sample or
    // snapshot seated it, it never draws inside a bastion
    // slab, tower or sapling, and a body found inside is
    // set out to the rim. Ghosts are incorporeal, Dougie
    // flies over; z spares bodies under an island or
    // above a crown; a leaping Tender clears the post.
    if (obstacles.length && !speciesIgnoresSolids(g.species)) {
      const jumpZ = gkey === "tender" && tenderBody
        ? (tenderBody.jh / 117) * TENDER_FIGURE_H : 0;
      if (jumpZ < 6) {
        const bodyZ = (g.lifeZ ?? g.dispZ ?? seatTopNear(land, g.curQ, g.curR)) + jumpZ;
        const resolved = resolveSegmentOutside(
          { q: prevQ, r: prevR }, { q: g.curQ, r: g.curR },
          obstacles, glideBodyRadius(gkey, g), bodyZ);
        g.curQ = resolved.q; g.curR = resolved.r;
      }
    }
    // TERRAIN FACES: a ground body may not step into a
    // column whose top stands above its climb — it holds
    // at the face (sliding along an axis where it can)
    // while its height walks up, instead of drawing
    // inside the brick. Floaters ride the surface; the
    // buried are sunk by law, not by collision.
    if (!g.floater && g.lifeZ === null && g.dispZ !== null &&
        g.buriedUntil <= Date.now() && !speciesIgnoresSolids(g.species) &&
        g.species !== "moth") {
      const reach = g.dispZ + g.climb * dt + HEX_HEIGHT;
      const surfDest = seatTopNear(land, g.curQ, g.curR, g.dispZ);
      if (surfDest > reach) {
        const candidates: [number, number][] = [
          [g.curQ, prevR], [prevQ, g.curR], [prevQ, prevR],
        ];
        for (const [cq, cr] of candidates) {
          if (seatTopNear(land, cq, cr, g.dispZ) <= reach || cq === prevQ && cr === prevR) {
            g.curQ = cq; g.curR = cr; break;
          }
        }
      }
    }
    if (gkey === "tender" && g.tenderClass) {
      const art = TENDER_CLASSES[g.tenderClass];
      const walking = tenderBody ? tenderBody.walking : dist > 0.02;
      if (walking) {
        if (tenderBody) g.tenderDir = tenderBody.dir;
        else {
          const a = axialWorld(0, 0), b = axialWorld(dx, dy);
          g.tenderDir = tenderDirOf(b.x - a.x, -(b.y - a.y));
        }
        g.strideAccum = (g.strideAccum ?? 0) + Math.hypot(movedQ, movedR);
      }
      // Stride steps on distance travelled (~0.24 tile/step),
      // so feet match ground speed at any pace — no skating
      // when easing, no moonwalk when hurried.
      const stepIdx = Math.floor((g.strideAccum ?? 0) / 0.24);
      const pose = tenderPose(art, g.tenderDir ?? "S", walking, stepIdx);
      const url = pose.src + (pose.flip ? "#flip" : "");
      if (url !== g.faceUrl) {
        g.faceUrl = url;
        const spr = g.spr;
        faceTexture(pose.src, (tex) => {
          if (!spr.parent) return;
          dressSprite(spr, tex, TENDER_FIGURE_H);
          if (pose.flip) spr.scale.x = -Math.abs(spr.scale.x);
        });
      }
    }
    const w = axialWorld(g.curQ, g.curR);
    /* BRICK COLLISION, live half (Nigel, 2026-12-14): each
     * flying brick carries a small invisible sphere; an
     * Awokin figure deflects around it as it moves instead
     * of phasing through. Bounded: the cluster in the air
     * is bricks-at-once per hand. The hand's own cluster
     * is exempt (its work, not its obstacle), matching the
     * server road's law; placed bricks bend the stored
     * road itself (the via), so no second dodge here. */
    if (!speciesIgnoresSolids(g.species)) {
      const awId = gkey.startsWith("aw:") ? parseInt(gkey.slice(3), 10) : -1;
      let ox = 0, oy = 0;
      const figZ = g.lifeZ ?? g.dispZ ?? seatTopNear(land, g.curQ, g.curR) + FIGURE_HOVER;
      for (const entry of rt.telekineticMeshes.values()) {
        if (entry.flight.awakenedId === awId) continue;
        const bp = entry.grp.position;
        if (Math.abs(bp.z - figZ) > hexZ(2.4)) continue;
        const sphereR = (entry.flight.sphereRadius ?? 0.14) * TILE_CENTRE_SPACING;
        const dx = w.x - bp.x, dy = w.y - bp.y;
        const d = Math.hypot(dx, dy);
        if (d < sphereR) {
          const push = sphereR - d + 0.05;
          if (d > 0.001) { ox += (dx / d) * push; oy += (dy / d) * push; }
          else { ox += push; }
        }
      }
      const cur = g.collideOff ?? { x: 0, y: 0 };
      const ease = Math.min(1, dt * 7);
      g.collideOff = { x: cur.x + (ox - cur.x) * ease,
        y: cur.y + (oy - cur.y) * ease };
      w.x += g.collideOff.x; w.y += g.collideOff.y;
    }
    const surf = seatTopNear(land, g.curQ, g.curR, g.lifeZ ?? g.dispZ ?? undefined);
    // BOB PACE (Nigel, 2026-12-15 "the bob is too fast",
    // slowed again 2026-12-17 "slow their bob too"):
    // amplitude stands, frequency halved from 0.6/0.4 Hz
    // to 0.3 Hz travelling / 0.2 Hz hover (Keeper factor).
    const bobTravelling = (g.lifeRoad && Date.now() < g.lifeRoad.endsAt &&
      Math.hypot(g.lifeRoad.toQ - g.lifeRoad.fromQ, g.lifeRoad.toR - g.lifeRoad.fromR) > 0.05)
      || dist > 0.02;
    const bob = gkey.startsWith("aw:")
      ? Math.sin(Date.now() / 1000 * Math.PI * 2 * (bobTravelling ? 0.3 : 0.2) +
          (parseInt(gkey.slice(3), 10) || 0) * 1.93) *
        (bobTravelling ? AWOKIN_BOB_TRAVEL : AWOKIN_BOB_HOVER)
      : 0;
    if (g.lifeZ !== null) {
      // passive lives: the stored road's height — under the
      // island on the dive, under and rise legs, so the
      // lower block is seen placed from underneath.
      // CARRIER COLLISION (Nigel, 2026-12-14): on the under
      // legs the figure HANGS below its road point — the
      // sprite top-anchors (center y 0 -> 1, eased so the
      // turn under the rim reads as a swing, not a pop), so
      // its whole body stands below the road the server
      // proved clear of the bottom faces instead of meshing
      // up through the island. The bob shrinks and biases
      // down while hanging, never lifting the head into the
      // underside. Phase is the server's; a road point far
      // below the surface is the fallback for older rows.
      const underPhase = g.lifePhase === "diveDown" || g.lifePhase === "toUnder" ||
        g.lifePhase === "riseOut" || g.lifePhase === "dive";
      const hangWant = underPhase || g.lifeZ < surf - hexZ(2.5) ? 1 : 0;
      g.hangBelow += (hangWant - g.hangBelow) * Math.min(1, dt * 2.2);
      if (Math.abs(hangWant - g.hangBelow) < 0.01) g.hangBelow = hangWant;
      g.spr.center.set(0.5, g.hangBelow);
      const hangBob = bob * (1 - g.hangBelow * 0.85) - g.hangBelow * 0.2;
      g.spr.position.set(w.x, w.y, g.lifeZ + hangBob);
      g.dispZ = g.lifeZ;
    } else if (g.hangBelow !== 0) {
      g.hangBelow = 0;
      g.spr.center.set(0.5, 0);
    } else if (g.floater) {
      // SPACE LEAPS IN 3D (Nigel, 2026-12-17: "now we need
      // space to work"): the stride engine publishes the
      // jump arc's height (demo px, figure ~117 tall) on
      // tenderBodyRef; the 3D figure rides it scaled to its
      // own height, so Space visibly leaps here as on the
      // flat face — and the traversal law (two-tray rises,
      // floating isles) judges the same airborne body.
      const jumpZ = gkey === "tender" && tenderBody
        ? (tenderBody.jh / 117) * TENDER_FIGURE_H : 0;
      g.spr.position.set(w.x, w.y, surf + FIGURE_HOVER + bob + jumpZ);
      g.dispZ = surf;
    } else {
      // the dark's kinds climb as their types allow: their
      // rendered height walks toward the surface at their
      // climb rate, never snapping up a face they cannot
      // climb quickly — the road beneath stays the server's
      if (g.dispZ === null) g.dispZ = surf;
      // CUT AND LEVITATE (2026-12-06): a buried dark stands
      // sunk in the rubble — its rendered seat drops below
      // the surface until the burial's moment passes, then it
      // climbs free at its kind's own climb rate.
      const buried = g.buriedUntil > Date.now();
      const dz = (buried ? surf - 3.6 : surf) - g.dispZ;
      const maxStep = g.climb * dt;
      g.dispZ += Math.max(-maxStep, Math.min(maxStep, dz));
      g.spr.position.set(w.x, w.y, g.dispZ);
    }
    if (g.carriedMesh && g.carriedMesh.visible)
      // held at the hands: chest height upright; while
      // hanging under the island the brick rides just below
      // the road point, in front of the upper body, its top
      // still clear of the bottom face it will join
      { const cm = g.carriedMesh; cm.position.set(g.spr.position.x, g.spr.position.y - PRISM_R * 1.4,
        g.spr.position.z + AWOKIN_FIGURE_H * 0.38 * (1 - g.hangBelow) - g.hangBelow * 0.55);
        cm.rotation.set(0, 0, 0); }
  }
}

/* ── projectiles: the served strikes, flown ───────────────
   A new served strike becomes a Matter shard's flight from
   the striker's ground to the struck ground — the same law
   the flat face flies (drawn from the engine's strikes,
   never from a second simulated fight), interpolated on the
   frame clock, so the flight is smooth by construction. */
const SHARD_TINTS: Record<string, string> = {
  root: "#8fae5f", tide: "#5fa8bf", sky: "#aebcf0", stone: "#c2a06a", fire: "#e07a45", neutral: "#d8d2c2",
};
function shardTexture(): THREE.Texture {
  const cv = document.createElement("canvas"); cv.width = 64; cv.height = 64;
  const g = cv.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,0.95)");
  grad.addColorStop(0.35, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  g.translate(32, 32); g.rotate(Math.PI / 4);
  g.fillStyle = "rgba(255,255,255,0.98)";
  g.fillRect(-7, -7, 14, 14);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function spawnFx(rt: Runtime, specs: FxSpec[], x: number, y: number, z: number, floor: number, tint: string, unit = 3.2) {
  const color = new THREE.Color(tint);
  const now = performance.now();
  for (const spec of specs) rt.fxParts.push({ spec, x, y, z, floor, color, t0: now, unit });
  if (rt.fxParts.length > FX_POOL_3D) rt.fxParts.splice(0, rt.fxParts.length - FX_POOL_3D);
}
function spawnRing(rt: Runtime, x: number, y: number, z: number, tint: string, maxR: number, life = 0.55) {
  if (rt.fxRings.length > 28) { const old = rt.fxRings.shift()!; rt.flightGroup.remove(old.mesh); }
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 40),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(tint), transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  mesh.position.set(x, y, z + 0.25); mesh.renderOrder = 8;
  rt.flightGroup.add(mesh);
  rt.fxRings.push({ mesh, t0: performance.now(), maxR, life });
}
const _fxC = new THREE.Color();
const _fxM = new THREE.Matrix4(); const _fxQ = new THREE.Quaternion();
const _fxE = new THREE.Euler(); const _fxV = new THREE.Vector3(); const _fxS = new THREE.Vector3();
function advanceFx(rt: Runtime, now: number) {
  // purify light: a constant slow stream lifting away
  // (Nigel, 2026-12-22) — one mote per column on a short
  // cadence, never a puff; glowshroom blue.
  if (rt.purifyPoints.length && now - rt.lastPurifyFx > 150) {
    rt.lastPurifyFx = now;
    for (const pt of rt.purifyPoints.slice(0, 8))
      spawnFx(rt, purifySpecs(Math.floor(pt.x * 131 + pt.y * 71 + now / 150), 1), pt.x, pt.y, pt.z, pt.z, PURIFY_GLOW, 2.2);
  }
  let n = 0;
  for (let i = rt.fxParts.length - 1; i >= 0; i--) {
    const p = rt.fxParts[i];
    const t = (now - p.t0) / 1000;
    if (t > p.spec.life) { rt.fxParts.splice(i, 1); continue; }
    if (n >= FX_POOL_3D) continue;
    const at = fxAt(p.spec, t, p.unit, p.floor - p.z);
    _fxE.set(at.rot, at.rot * 0.7, at.rot * 1.3); _fxQ.setFromEuler(_fxE);
    _fxV.set(p.x + at.x, p.y + at.y, p.z + at.z);
    const sc = p.spec.size * Math.max(0.05, at.alpha);
    _fxS.set(sc, sc, sc);
    _fxM.compose(_fxV, _fxQ, _fxS);
    rt.fxMesh.setMatrixAt(n, _fxM);
    rt.fxMesh.setColorAt(n, _fxC.copy(p.color).multiplyScalar(Math.max(0.04, at.alpha)));
    n++;
  }
  rt.fxMesh.count = n;
  rt.fxMesh.instanceMatrix.needsUpdate = true;
  if (rt.fxMesh.instanceColor) rt.fxMesh.instanceColor.needsUpdate = true;
  for (let i = rt.fxRings.length - 1; i >= 0; i--) {
    const r = rt.fxRings[i];
    const t = (now - r.t0) / 1000;
    if (t > r.life) {
      rt.flightGroup.remove(r.mesh);
      r.mesh.geometry.dispose(); (r.mesh.material as THREE.Material).dispose();
      rt.fxRings.splice(i, 1); continue;
    }
    const at = ringAt(t, r.maxR, r.life);
    r.mesh.scale.set(at.r, at.r, 1);
    (r.mesh.material as THREE.MeshBasicMaterial).opacity = at.alpha;
  }
  for (let i = rt.webFx.length - 1; i >= 0; i--) {
    const w = rt.webFx[i]; const t = (now - w.t0) / 1000;
    if (t > 1.4) { rt.flightGroup.remove(w.lines); w.lines.geometry.dispose(); (w.lines.material as THREE.Material).dispose(); rt.webFx.splice(i, 1); continue; }
    const specs = burstSpecs(w.seed, 18, 1.15);
    const pts = specs.map(sp => { const at = fxAt(sp, Math.min(t, sp.life), 3.4, -1.2); return { x: w.x + at.x, y: w.y + at.y, z: w.z + at.z }; });
    const links = webLinks(pts, 4.6);
    const attr = w.lines.geometry.getAttribute("position") as THREE.BufferAttribute;
    links.slice(0, 160).forEach(([a, b], li) => { attr.setXYZ(li * 2, pts[a].x, pts[a].y, pts[a].z); attr.setXYZ(li * 2 + 1, pts[b].x, pts[b].y, pts[b].z); });
    w.lines.geometry.setDrawRange(0, Math.min(links.length, 160) * 2);
    attr.needsUpdate = true;
    (w.lines.material as THREE.LineBasicMaterial).opacity = Math.max(0, 0.95 - t * 0.6);
  }
}

const _brambleTexCache = new Map<string, THREE.Texture>();
function brambleTexture(src: string): THREE.Texture {
  let t = _brambleTexCache.get(src);
  if (!t) { t = new THREE.TextureLoader().load(src); t.colorSpace = THREE.SRGBColorSpace; _brambleTexCache.set(src, t); }
  return t;
}
function advanceBending(rt: Runtime, now: number) {
  // NO SPRITES FOLLOWING (Nigel, 2026-12-26): orbiting
  // bodies were the only evidence of bending and the
  // terrain showed nothing lasting. Bending now moves
  // real eighths/water/sprigs/imbued in the land itself
  // (server bendTerrainLasting); the landed change draws
  // as bend work at the columns it changed. No body
  // follows the Awokin.
  for (const [, rec] of rt.bendBodies) { rt.flightGroup.remove(rec.group); disposeGroup(rec.group); }
  rt.bendBodies.clear();
  (window as any).__v08Bending = { awokin: 0, bodies: 0, at: now };
}
/** THE NEW HEX BRICK in 3D: a true hex prism, corners
 *  30+60k degrees, radius S/sqrt(3) for its span S (hex
 *  law), built once and shared; the meteor core tumbles
 *  as this mesh, never a flat painting. */
let _hexBrickGeo: THREE.BufferGeometry | null = null;
function hexBrickGeometry(): THREE.BufferGeometry {
  if (_hexBrickGeo) return _hexBrickGeo;
  const S = 2.6, rad = S / Math.sqrt(3), h = 1.5;
  const pos: number[] = [], norm: number[] = [];
  const corner = (k: number, z: number) => { const th = (Math.PI / 180) * (30 + 60 * k); return [Math.cos(th) * rad, Math.sin(th) * rad, z]; };
  const tri = (a: number[], b: number[], c: number[], n: number[]) => { pos.push(...a, ...b, ...c); norm.push(...n, ...n, ...n); };
  for (let k = 0; k < 6; k++) {
    const k2 = (k + 1) % 6;
    tri([0, 0, h / 2], corner(k, h / 2), corner(k2, h / 2), [0, 0, 1]);
    tri([0, 0, -h / 2], corner(k2, -h / 2), corner(k, -h / 2), [0, 0, -1]);
    const a = corner(k, h / 2), b = corner(k2, h / 2), c = corner(k2, -h / 2), d = corner(k, -h / 2);
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, ml = Math.hypot(mx, my) || 1;
    tri(a, d, c, [mx / ml, my / ml, 0]); tri(a, c, b, [mx / ml, my / ml, 0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
  _hexBrickGeo = g; return g;
}
function webLineSegments(maxLinks: number): THREE.LineSegments {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(maxLinks * 6), 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
  lines.frustumCulled = false; lines.renderOrder = 9;
  return lines;
}
function spawnFlight(rt: Runtime, fx: number, fy: number, fz: number, tx: number, ty: number, tz: number, tint: string, durScale = 1, opts: { seed?: number; felled?: boolean; hit?: boolean; meteor?: boolean; kind?: string; starfall?: boolean; fx?: { style: string; trail: number; burst: number } | null } = {}) {
  const pfx = clampFx(opts.fx);
  const kind = opts.kind ?? "";
  const isWeb = kind === "web";
  const meteor = !isWeb && (!!opts.meteor || pfx?.style === "meteor");
  const trail = pfx ? pfx.trail : FX_ORBIT_SHARDS;
  // the core is Nigel's matter shard art, frames cycling,
  // tinted by element — the same face the flat faces fly
  const starTex = opts.starfall ? new THREE.TextureLoader().load(starfallMeteorSheet) : null;
  if (starTex) { starTex.colorSpace = THREE.SRGBColorSpace; starTex.repeat.set(1 / 22, 1); }
  const mat = new THREE.SpriteMaterial({ map: starTex ?? rt.shardFrameTex[0],
    color: new THREE.Color(opts.starfall ? "#ffffff" : tint), transparent: true, depthWrite: false, fog: false });
  const spr = new THREE.Sprite(mat);
  const dist = Math.hypot(tx - fx, ty - fy);
  const dur = Math.max(0.18, Math.min(0.95, dist * 0.028)) * durScale;
  const core = 2.9;
  spr.scale.set(opts.starfall ? 3.4 : core, opts.starfall ? 3.4 * (570 / 180) : core * 0.53, 1);
  spr.position.set(fx, fy, fz);
  if (!meteor && !isWeb) rt.flightGroup.add(spr);
  let hexMesh: THREE.Mesh | null = null;
  if (meteor) {
    hexMesh = new THREE.Mesh(hexBrickGeometry(), new THREE.MeshStandardMaterial({
      color: new THREE.Color(tint), roughness: 0.6, metalness: 0.05,
      emissive: new THREE.Color(tint), emissiveIntensity: 0.25, flatShading: true }));
    hexMesh.position.set(fx, fy, fz); hexMesh.renderOrder = 8;
    rt.flightGroup.add(hexMesh);
  }
  const webLines = isWeb ? webLineSegments(80) : null;
  if (webLines) rt.flightGroup.add(webLines);
  const trace: THREE.Sprite[] = [];
  if (!meteor && !isWeb) for (let i = 0; i < ARC_TRACE_BACK.length; i++) {
    const tm = new THREE.SpriteMaterial({ map: rt.shardFrameTex[0], color: new THREE.Color(tint), transparent: true, opacity: 0, depthWrite: false, fog: false });
    const ts = new THREE.Sprite(tm); ts.scale.copy(spr.scale); ts.position.set(fx, fy, fz);
    rt.flightGroup.add(ts); trace.push(ts);
  }
  const orbit: THREE.Sprite[] = [];
  for (let i = 0; i < (isWeb ? Math.max(9, trail + 6) : trail); i++) {
    const om = new THREE.SpriteMaterial({ map: rt.shardTex, color: new THREE.Color(isWeb ? "#ffffff" : tint), transparent: true, depthWrite: false, fog: false });
    const os = new THREE.Sprite(om);
    os.scale.set(0.85, 0.85, 1); os.position.set(fx, fy, fz);
    rt.flightGroup.add(os); orbit.push(os);
  }
  rt.flights.push({ spr, fx, fy, fz, tx, ty, tz, t: 0, dur, tint,
    seed: opts.seed ?? Math.floor(fx * 31 + fy * 17 + tx), felled: !!opts.felled,
    hit: opts.hit !== false, meteor, trail: opts.starfall ? 0 : trail, burst: pfx ? pfx.burst : null, orbit: opts.starfall ? [] : orbit, shedAcc: 0, kind: opts.starfall ? "starfall" : kind, hexMesh, webLines, trace: opts.starfall ? [] : trace });
}
function advanceFlights(rt: Runtime, dt: number) {
  const now = performance.now();
  for (let i = rt.flights.length - 1; i >= 0; i--) {
    const f = rt.flights[i];
    f.t += dt / f.dur;
    if (f.t >= 1) {
      // IMPACT: burst, bounce and settle; a felling blow
      // also dissolves the body where it died
      const floor = f.tz - 1.2;
      spawnFx(rt, burstSpecs(f.seed, f.burst ?? (f.meteor ? FX_METEOR : FX_BURST), f.meteor ? 1.7 : 1), f.tx, f.ty, f.tz, floor, f.tint, f.meteor ? 4.2 : 3.2);
      spawnRing(rt, f.tx, f.ty, floor, f.tint, f.meteor ? 7.5 : 3.4, f.meteor ? 0.8 : 0.55);
      if (f.felled) spawnFx(rt, dissolveSpecs(f.seed), f.tx, f.ty, floor + 0.4, floor, f.tint, 2.6);
      if (f.kind === "web") { const wl = webLineSegments(160); rt.flightGroup.add(wl); rt.webFx.push({ lines: wl, t0: now, x: f.tx, y: f.ty, z: f.tz, seed: f.seed }); }
      rt.flightGroup.remove(f.spr);
      (f.spr.material as THREE.Material).dispose();
      if (f.hexMesh) { rt.flightGroup.remove(f.hexMesh); (f.hexMesh.material as THREE.Material).dispose(); }
      if (f.webLines) { rt.flightGroup.remove(f.webLines); f.webLines.geometry.dispose(); (f.webLines.material as THREE.Material).dispose(); }
      for (const ts of f.trace) { rt.flightGroup.remove(ts); (ts.material as THREE.Material).dispose(); }
      for (const os of f.orbit) { rt.flightGroup.remove(os); (os.material as THREE.Material).dispose(); }
      rt.flights.splice(i, 1);
      continue;
    }
    const t = f.t;
    const px = f.fx + (f.tx - f.fx) * t;
    const py = f.fy + (f.ty - f.fy) * t;
    const pz = f.fz + (f.tz - f.fz) * t + Math.sin(Math.PI * t) * 2.4;
    f.spr.position.set(px, py, pz);
    if (f.hexMesh) { f.hexMesh.position.set(px, py, pz); f.hexMesh.rotation.set(t * 5.5, t * 3.7, t * 4.4); }
    if (f.kind === "starfall") {
      const m = (f.spr.material as THREE.SpriteMaterial).map;
      if (m) m.offset.x = Math.min(21, Math.floor(t * 22)) / 22;
    } else if (!f.meteor && f.kind !== "web") {
      const frame = Math.min(rt.shardFrameTex.length - 1, Math.floor(t * rt.shardFrameTex.length));
      (f.spr.material as THREE.SpriteMaterial).map = rt.shardFrameTex[frame];
      const dz = (f.tz - f.fz) + Math.PI * 2.4 * Math.cos(Math.PI * t);
      const dh = Math.hypot(f.tx - f.fx, f.ty - f.fy) || 1;
      (f.spr.material as THREE.SpriteMaterial).rotation = Math.atan2(dz, dh);
      f.trace.forEach((ts, ai) => {
        const r2 = t - ARC_TRACE_BACK[ai];
        const tm = ts.material as THREE.SpriteMaterial;
        if (r2 <= 0) { tm.opacity = 0; return; }
        ts.position.set(f.fx + (f.tx - f.fx) * r2, f.fy + (f.ty - f.fy) * r2,
          f.fz + (f.tz - f.fz) * r2 + Math.sin(Math.PI * r2) * 2.4);
        tm.map = rt.shardFrameTex[Math.min(rt.shardFrameTex.length - 1, Math.floor(r2 * rt.shardFrameTex.length))];
        tm.rotation = Math.atan2((f.tz - f.fz) + Math.PI * 2.4 * Math.cos(Math.PI * r2), dh);
        tm.opacity = 0.32 - ai * 0.07;
      });
    }
    if (f.webLines) {
      const age0 = t * f.dur;
      const nodes = f.orbit.map((os, oi) => { const o = webNodeAt(oi, age0, 1.5, f.orbit.length); return { x: px + o.x, y: py + o.y, z: pz + o.z }; });
      nodes.forEach((nd, oi) => f.orbit[oi].position.set(nd.x, nd.y, nd.z));
      const links = webLinks(nodes, 1.9);
      const attr = f.webLines.geometry.getAttribute("position") as THREE.BufferAttribute;
      links.slice(0, 80).forEach(([i, j], li) => {
        attr.setXYZ(li * 2, nodes[i].x, nodes[i].y, nodes[i].z);
        attr.setXYZ(li * 2 + 1, nodes[j].x, nodes[j].y, nodes[j].z);
      });
      f.webLines.geometry.setDrawRange(0, Math.min(links.length, 80) * 2);
      attr.needsUpdate = true;
    }
    (f.spr.material as THREE.SpriteMaterial).opacity = (f.hit ? 1 : 0.65) * (t > 0.92 ? 1 - (t - 0.92) / 0.08 : 1);
    const age = t * f.dur;
    if (f.kind !== "web") f.orbit.forEach((os, oi) => {
      const o = orbitShardAt(oi, age + f.seed % 7, f.meteor ? 1.9 : 1.25, f.trail);
      os.position.set(px + o.x, py + o.y, pz + o.z);
      (os.material as THREE.SpriteMaterial).opacity = 0.9;
    });
    // shed trail: matter falling off the cluster in flight
    f.shedAcc += dt;
    if (f.trail > 0 && f.shedAcc > 0.035 * (3 / f.trail)) {
      f.shedAcc = 0;
      spawnFx(rt, [{ vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3, vz: -0.2,
        ox: 0, oy: 0, oz: 0, size: f.meteor ? 1.1 : 0.65, spin: 6, phase: now / 300,
        life: f.meteor ? 0.8 : 0.5, grav: 0.55 }], px, py, pz, pz - 6, f.meteor ? "#e07a45" : f.tint, 2.4);
    }
  }
}
function noteStrikes(rt: Runtime, p: VoxelLand3DProps) {
  const land = rt.land; if (!land) return;
  // the first sight only sets the watermark — the witness
  // log reaches back, and the face does not replay a battle
  // it did not watch (the flat face's own law)
  if (!rt.strikesInit) {
    rt.strikesInit = true;
    for (const s of p.strikes) rt.lastStrikeId = Math.max(rt.lastStrikeId, s.id);
    for (const s of p.weaponStrikes) rt.lastWeaponAt = Math.max(rt.lastWeaponAt, s.at);
    return;
  }
  for (const s of p.strikes) {
    if (s.id <= rt.lastStrikeId) continue;
    rt.lastStrikeId = Math.max(rt.lastStrikeId, s.id);
    const from = axialWorld(s.fromQ, s.fromR);
    const to = axialWorld(s.toQ, s.toR);
    const tint = faceForElement(s.element)?.color ?? (s.kind === "dark" ? ELEMENT_FX.dark : (SHARD_TINTS[s.element ?? "neutral"] ?? SHARD_TINTS.neutral));
    // the dark's blow keeps its ruled slower pace (the flat
    // face's third speed, carried as a longer flight)
    spawnFlight(rt, from.x, from.y, seatTopAt(land, s.fromQ, s.fromR) + 1.8, to.x, to.y, seatTopAt(land, s.toQ, s.toR) + 1.2, tint, s.kind === "dark" ? 2.6 : 1,
      { seed: s.id, felled: s.felled, hit: s.hit, meteor: !!s.brick, kind: s.element ?? undefined, fx: (s as any).fx });
  }
  for (const e of p.worldEvents ?? []) {
    if ((rt as any).lastWorldId == null) { (rt as any).lastWorldId = e.id; continue; }
    if (e.id <= (rt as any).lastWorldId) continue;
    (rt as any).lastWorldId = Math.max((rt as any).lastWorldId, e.id);
    const at = axialWorld(e.q, e.r);
    const z = seatTopAt(land, e.q, e.r) + 1.2;
    if (e.kind === "star_falls") {
      spawnFlight(rt, at.x, at.y, z + 30, at.x, at.y, z, "#b8ffb0", 7, { seed: e.id, starfall: true, fx: { style: "meteor", trail: 0, burst: 34 } });
    } else if (e.kind === "water_meets_fire") {
      spawnFx(rt, burstSpecs(e.id, 40, 1.9), at.x, at.y, z + 1, z - 1.2, "#ffffff", 4.6);
      spawnRing(rt, at.x, at.y, z - 1.2, "#ffffff", 8, 0.9);
    } else if (e.kind === "basin_forms" || e.kind === "dam_breaks" || e.kind === "water_overflows") {
      spawnFx(rt, burstSpecs(e.id, 30, 1.4), at.x, at.y, z + 1, z - 1.2, "#54c8ec", 4);
      spawnRing(rt, at.x, at.y, z - 1.2, "#54c8ec", 7, 0.8);
    } else if (e.kind === "burst" || e.kind === "tile_purified") {
      const colour = ({ gold: "#ffd75e", ember: "#ff8a3c", violet: "#b07aff", white: "#ffffff" } as Record<string, string>)[e.colour ?? "gold"] ?? "#ffd75e";
      spawnFx(rt, burstSpecs(e.id, Math.min(60, e.burst ?? 60), 1.7), at.x, at.y, z + 1, z - 1.2, colour, 4.2);
      spawnRing(rt, at.x, at.y, z - 1.2, colour, 7.5, 0.8);
    }
  }
  for (const h of p.starHexes ?? []) {
    const at = axialWorld(h.q, h.r);
    spawnRing(rt, at.x, at.y, seatTopAt(land, h.q, h.r), "#b8ffb0", 6.5, 1.6);
  }
  for (const s of p.weaponStrikes) {
    if (s.at <= rt.lastWeaponAt) continue;
    rt.lastWeaponAt = Math.max(rt.lastWeaponAt, s.at);
    const gt = land.byTileId.get(s.tileId);
    if (!gt) continue;
    // The weapon itself lunges (advanceWeapon flies it out
    // and back); only a seat with no weapon drawn keeps
    // the old gold shard's telling.
    if (rt.weapon) rt.weapon.queue.push({ tx: gt.cx, ty: gt.cy, tz: hexZ(gt.crown) + 2.2 });
    else {
      const tenderG = rt.glides.get("tender");
      if (!tenderG) continue;
      const from = axialWorld(tenderG.curQ, tenderG.curR);
      spawnFlight(rt, from.x, from.y, seatTopAt(land, tenderG.curQ, tenderG.curR) + 4.2, gt.cx, gt.cy, hexZ(gt.crown) + 2.4, "#ffd98a", 1, { felled: s.felled });
    }
  }
}

/* ── CUT AND LEVITATE: the peaks ───────────────────────────
   A held rock is a cluster of hex prisms in the rock matter,
   hovering above its holder and following at the float law's
   terms — it rides the holder's glide, bobbing gently, as a
   floater rides its surface. A landed peak flies as a real
   body along its arc and SHATTERS where it lands: hex-prism
   shards burst outward, fall, and settle to rest on the
   ground — the shatter of Amendment 22, drawn by the seat
   itself against the contract (the standalone shatter module
   had not landed when this was built; the seat's telling is
   shaped so the module can take the shards over whole). The
   hill itself is the server's terrain — the shards rest only
   until the land's next rebuild shows it. */
function buildRockMesh(rt: Runtime, hexWorths: number): THREE.Group {
  const group = new THREE.Group();
  const top = new Bucket(); const side = new Bucket();
  const levels = Math.max(1, hexWorths);
  const per = 1; // ONE LEVEL = ONE HEX (Nigel, 2026-12-10): a held peak of N hex-worths stands N hexes tall
  for (let lv = 0; lv < levels * per; lv++) {
    const shrink = 1 - (lv / (levels * per)) * 0.45;
    addPrism(top, side, 0, 0, lv - (levels * per) / 2, OLD_PRISM_R * 2.6 * shrink, 1, 0b111111, true, lv === 0, 1);
  }
  const tm = top.build(rt.mats.rock); if (tm) group.add(tm);
  const sm = side.build(rt.mats.rockFace); if (sm) group.add(sm);
  return group;
}
function syncHeldRocks(rt: Runtime, p: VoxelLand3DProps) {
  const held = new Set<number>();
  for (const lev of p.levitations ?? []) {
    held.add(lev.id);
    if (!rt.peaks.has(lev.id)) {
      const group = buildRockMesh(rt, lev.hexWorths);
      rt.rockGroup.add(group);
      rt.peaks.set(lev.id, {
        group, phase: "held", holderKey: `aw:${lev.awakenedId}`, hexWorths: lev.hexWorths,
        fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, t: 0, dur: 0.9, shards: [], restUntil: 0,
      });
    }
  }
  for (const [id, peak] of rt.peaks) {
    if (peak.phase === "held" && !held.has(id) && !rt.flownPeaks.has(id)) {
      // the hold ended without a served flight (the snapshot
      // raced past it): the rock simply leaves the sky
      rt.rockGroup.remove(peak.group); disposeGroup(peak.group);
      rt.peaks.delete(id);
    }
  }
}
function notePeakFlight(rt: Runtime, p: VoxelLand3DProps) {
  const land = rt.land; if (!land) return;
  const f = p.peakFlight;
  if (!f || rt.flownPeaks.has(f.id)) return;
  rt.flownPeaks.add(f.id);
  const from = land.byTileId.get(f.fromTileId);
  const to = land.byTileId.get(f.toTileId);
  if (!from || !to) return;
  let peak = rt.peaks.get(f.id);
  if (!peak) {
    const group = buildRockMesh(rt, f.hexWorths);
    rt.rockGroup.add(group);
    peak = {
      group, phase: "flight", holderKey: "", hexWorths: f.hexWorths,
      fx: 0, fy: 0, fz: 0, tx: 0, ty: 0, tz: 0, t: 0, dur: 0.9, shards: [], restUntil: 0,
    };
    rt.peaks.set(f.id, peak);
  }
  peak.phase = "flight";
  peak.fx = from.cx; peak.fy = from.cy; peak.fz = seatTopAt(land, from.tile.q, from.tile.r) + 9;
  peak.tx = to.cx; peak.ty = to.cy; peak.tz = seatTopAt(land, to.tile.q, to.tile.r);
  peak.t = 0;
  const dist = Math.hypot(peak.tx - peak.fx, peak.ty - peak.fy);
  peak.dur = Math.max(0.45, Math.min(1.4, dist * 0.02));
}
function shatterPeak(rt: Runtime, peak: PeakAnim) {
  const land = rt.land; if (!land) return;
  const px = peak.group.position.x, py = peak.group.position.y, pz = peak.group.position.z;
  rt.rockGroup.remove(peak.group); disposeGroup(peak.group);
  const count = Math.max(6, peak.hexWorths * 6);
  const rng = mulberry32(peak.hexWorths * 131 + Math.floor(px * 7 + py * 13));
  for (let i = 0; i < count; i++) {
    const b = new Bucket();
    addPrism(b, b, 0, 0, 0, OLD_PRISM_R * (0.5 + rng() * 0.7), 1, 0b111111, true, true, 1);
    const mesh = b.build(rt.mats.scree);
    if (!mesh) continue;
    mesh.position.set(px, py, pz);
    rt.rockGroup.add(mesh);
    const ang = rng() * Math.PI * 2;
    const sp = 2 + rng() * 5;
    peak.shards.push({
      mesh, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, vz: 3 + rng() * 5,
      rx: (rng() - 0.5) * 4, ry: (rng() - 0.5) * 4,
      floor: seatTopAt(land, (peak.tx), (peak.ty)), settled: false,
    });
    // the shard's floor is read at its landing point below,
    // once it stops travelling — seatTopAt needs axial
    // coords; the burst scatters in world space, so the floor
    // is taken from the target tile's own surface here and
    // refined per-shard in advancePeaks by world distance
    peak.shards[peak.shards.length - 1].floor = peak.tz;
  }
  peak.phase = "shatter";
  peak.restUntil = performance.now() + 2600;
  // the meteor bursts: shards, shockwave ring, flash of matter
  spawnFx(rt, burstSpecs(Math.floor(px * 7 + py * 13), FX_METEOR, 1.8), px, py, pz, peak.tz, "#e07a45", 4.4);
  spawnRing(rt, px, py, peak.tz, "#ffb37a", 9, 0.85);
}
function advancePeaks(rt: Runtime, dt: number) {
  const land = rt.land; if (!land || dt <= 0) return;
  const now = performance.now();
  for (const [id, peak] of rt.peaks) {
    if (peak.phase === "held") {
      const g = rt.glides.get(peak.holderKey);
      if (!g) continue;
      const w = axialWorld(g.curQ, g.curR);
      const surf = seatTopAt(land, g.curQ, g.curR);
      const bob = Math.sin(now / 700 + id) * 0.35;
      peak.group.position.set(w.x, w.y, surf + FIGURE_HOVER + 2.7 + bob);
      peak.group.rotation.z = Math.sin(now / 1300 + id) * 0.05;
    } else if (peak.phase === "flight") {
      peak.t += dt / peak.dur;
      if (peak.t >= 1) {
        peak.group.position.set(peak.tx, peak.ty, peak.tz + 1);
        shatterPeak(rt, peak);
        continue;
      }
      const t = peak.t;
      peak.group.position.set(
        peak.fx + (peak.tx - peak.fx) * t,
        peak.fy + (peak.ty - peak.fy) * t,
        peak.fz + (peak.tz - peak.fz) * t + Math.sin(Math.PI * t) * 6,
      );
      peak.group.rotation.z += dt * 1.2;
      // the matter meteor trails fire and specks
      spawnFx(rt, [{ vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, vz: 0.4,
        ox: 0, oy: 0, oz: 0, size: 1.3, spin: 7, phase: performance.now() / 250, life: 0.85, grav: 0.4 }],
        peak.group.position.x, peak.group.position.y, peak.group.position.z, peak.group.position.z - 8, "#e07a45", 3);
    } else if (peak.phase === "shatter") {
      let allSettled = true;
      for (const s of peak.shards) {
        if (s.settled) continue;
        s.vz -= 22 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += s.rx * dt;
        s.mesh.rotation.y += s.ry * dt;
        if (s.mesh.position.z <= s.floor + 0.4) {
          s.mesh.position.z = s.floor + 0.4;
          s.settled = true;
        } else allSettled = false;
      }
      if ((allSettled && now > peak.restUntil - 1400) || now > peak.restUntil) peak.phase = "rest";
    } else if (peak.phase === "rest") {
      if (now > peak.restUntil) {
        for (const s of peak.shards) { rt.rockGroup.remove(s.mesh); s.mesh.geometry.dispose(); }
        rt.peaks.delete(id);
      }
    }
  }
}


/* ── BASTION LIGHT SHADOWS (Nigel, 2026-12-23) ─────────────
   "can the sun be the bastions rather than a sun? ... worlds
   with multiple bastions will have multiple light sources
   but no sun. and the shadow needs to be dark"

   Every bastion/beacon/sapling stands a real PointLight (the
   glow registry + the beacon's own). Point-light shadows are
   cube maps — six renders per casting light — so on the iPad
   budget only the NEAREST TWO sources to the camera's target
   cast, at 384²; every other bastion still lights the land,
   it just casts no shadow. Casters are likewise dealt by
   distance: a mesh casts only while it stands within a
   casting bastion's reach, so the cube faces never re-render
   the whole island. Terrain, trees, bricks and entities cast
   and receive; the bastion's own glowing form never casts
   (the light stands inside it — it would shadow its own
   land whole). Awokin, Tender and the other flat-art figures
   cast through an invisible alpha proxy plane wearing their
   own texture: the shadow is the creature's silhouette, not
   a blob. The low hemisphere wash is all that fills a
   shadow, so shadows read dark. Keeper measures: 2 casting
   sources, 384 map, 32 sprite proxies, cast reach 34,
   sync every 1000ms,
   cube refresh 1Hz.

   SHADOW BORDER FADE (Nigel, 2026-12-23, his photo):
   "shadows ate cut flat atthe image boarder and it doesnt
   look very good that way". The hard straight line was the
   dealing, not the light: a mesh cast only while its
   bounding-sphere CENTRE stood within 20 of a casting
   bastion, so a whole terrain tile either cast or did not
   and its slab shadow ended flat along the tile boundary;
   the shadow camera also stopped at 24 while the light
   itself reaches 36-42. Now a mesh casts while any part
   of its bounding sphere stands within the reach (centre
   minus radius), the reach and the shadow camera's far
   plane run to the light's own distance, and PCF radius
   softens the shadow's edge — no straight border remains
   in ordinary view, at the same iPad budget (nearest two,
   384 maps, 1Hz cube refresh). */
const BASTION_SHADOW_CASTERS = 2;
const BASTION_SHADOW_MAP = 384;
const BASTION_SHADOW_PROXIES = 32;
const BASTION_SHADOW_REACH = 34;
const BASTION_SHADOW_RADIUS = 4;
const _shadowCentre = new THREE.Vector3();
function syncBastionShadows(rt: Runtime, now: number) {
  // sprite proxies ride their figures every frame (cheap:
  // position + yaw only); the census/selection syncs at 2Hz
  for (const [spr, proxy] of rt.shadowProxies) {
    if (!spr.parent) { proxy.parent?.remove(proxy); rt.shadowProxies.delete(spr); continue; }
    proxy.position.copy(spr.position);
    proxy.rotation.z = rt.cam.az + Math.PI / 2;
    proxy.scale.set(Math.max(0.01, spr.scale.x), 1, Math.max(0.01, spr.scale.y));
  }
  if (now - rt.shadowRefreshAt >= 1000) {
    rt.shadowRefreshAt = now;
    rt.renderer.shadowMap.needsUpdate = true;
  }
  if (now - rt.shadowSyncAt < 1000) return;
  rt.shadowSyncAt = now;
  // dedupe coincident sources (the beacon seed stands both
  // its dedicated light and a glow light at one seat)
  const sources: THREE.PointLight[] = [];
  for (const l of [rt.beaconLight, ...rt.glowLights]) {
    if (l.intensity <= 0) continue;
    if (sources.some((x) => x.position.distanceToSquared(l.position) < 4)) { l.castShadow = false; continue; }
    sources.push(l);
  }
  const byNear = [...sources].sort((a, b) =>
    a.position.distanceToSquared(new THREE.Vector3(rt.goal.tx, rt.goal.ty, rt.goal.tz)) -
    b.position.distanceToSquared(new THREE.Vector3(rt.goal.tx, rt.goal.ty, rt.goal.tz)));
  const casting = byNear.slice(0, BASTION_SHADOW_CASTERS);
  for (const l of sources) {
    const cast = casting.includes(l);
    if (cast && !l.castShadow) {
      l.shadow.mapSize.set(BASTION_SHADOW_MAP, BASTION_SHADOW_MAP);
      l.shadow.camera.near = 0.8;
      // far runs to the light's own reach, so the shadow
      // never ends inside the lit ground it falls on
      l.shadow.camera.far = Math.max(24, l.distance || 36);
      l.shadow.radius = BASTION_SHADOW_RADIUS;
      l.shadow.bias = -0.01;
      l.shadow.normalBias = 0.03;
      if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null as unknown as THREE.WebGLRenderTarget; }
    }
    l.castShadow = cast;
  }
  // mark casters/receivers by distance to a casting source
  let casters = 0, receivers = 0;
  const mark = (root: THREE.Object3D) => {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.userData.shadowProxy) { mesh.castShadow = true; mesh.receiveShadow = false; casters++; return; }
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (!mat || !mat.isMeshStandardMaterial) { mesh.castShadow = false; mesh.receiveShadow = false; return; }
      const isGlow = mat === rt.glowMat || mat === rt.glowBarkMat;
      const isWater = mat === rt.waterMat;
      mesh.receiveShadow = !isGlow;
      if (mesh.receiveShadow) receivers++;
      if (isGlow || isWater || mesh instanceof THREE.InstancedMesh || !casting.length) {
        mesh.castShadow = false; return;
      }
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      _shadowCentre.copy(mesh.geometry.boundingSphere!.center).applyMatrix4(mesh.matrixWorld);
      // any part of the mesh within reach casts — dealing
      // by centre alone cut whole tiles' shadows flat at
      // their boundary (Nigel's photo, 2026-12-23)
      const boundR = mesh.geometry.boundingSphere!.radius *
        Math.max(mesh.scale.x, mesh.scale.y, mesh.scale.z);
      mesh.castShadow = casting.some((l) =>
        _shadowCentre.distanceTo(l.position) - boundR < BASTION_SHADOW_REACH);
      if (mesh.castShadow) casters++;
    });
  };
  mark(rt.worldGroup); mark(rt.stillGroup); mark(rt.figureGroup);
  mark(rt.flightGroup); mark(rt.rockGroup);
  // alpha proxies for the flat-art figures, nearest first
  const sprites: THREE.Sprite[] = [];
  const gather = (root: THREE.Object3D) => root.traverse((o) => {
    const spr = o as THREE.Sprite;
    if (!spr.isSprite || spr.userData.rootGrass) return;
    const m = spr.material as THREE.SpriteMaterial;
    if (m.map && m.opacity > 0 && spr.scale.y >= 1.2) sprites.push(spr);
  });
  gather(rt.figureGroup); gather(rt.stillGroup);
  sprites.sort((a, b) =>
    a.position.distanceToSquared(new THREE.Vector3(rt.goal.tx, rt.goal.ty, rt.goal.tz)) -
    b.position.distanceToSquared(new THREE.Vector3(rt.goal.tx, rt.goal.ty, rt.goal.tz)));
  const wanted = new Set(sprites.slice(0, BASTION_SHADOW_PROXIES));
  for (const [spr, proxy] of rt.shadowProxies) {
    if (!wanted.has(spr)) { proxy.parent?.remove(proxy); rt.shadowProxies.delete(spr); }
  }
  for (const spr of wanted) {
    const tex = (spr.material as THREE.SpriteMaterial).map!;
    let proxy = rt.shadowProxies.get(spr);
    if (!proxy) {
      const geo = new THREE.PlaneGeometry(1, 1);
      geo.rotateX(Math.PI / 2); geo.translate(0, 0, 0.5);
      proxy = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
        colorWrite: false, depthWrite: false, transparent: true, side: THREE.DoubleSide }));
      proxy.userData.shadowProxy = true;
      proxy.castShadow = true; proxy.receiveShadow = false;
      proxy.frustumCulled = false; proxy.renderOrder = -1;
      rt.shadowProxies.set(spr, proxy);
    }
    if (proxy.parent !== spr.parent) { proxy.parent?.remove(proxy); spr.parent?.add(proxy); }
    const depth = proxy.customDepthMaterial as THREE.MeshDepthMaterial | undefined;
    if (!depth || depth.map !== tex) {
      proxy.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.35, side: THREE.DoubleSide });
      proxy.customDistanceMaterial = new THREE.MeshDistanceMaterial({
        map: tex, alphaTest: 0.35, side: THREE.DoubleSide });
    }
  }
  (window as unknown as Record<string, unknown>).__v08BastionShadows = {
    sun: false, sources: sources.length, casting: casting.length,
    mapSize: BASTION_SHADOW_MAP, casters, receivers,
    reach: BASTION_SHADOW_REACH, radius: BASTION_SHADOW_RADIUS,
    far: casting.map((l) => Math.round(l.shadow.camera.far)),
    proxies: rt.shadowProxies.size,
    castingAt: casting.map((l) => [Math.round(l.position.x), Math.round(l.position.y), Math.round(l.position.z)]),
    at: Date.now(),
  };
}

/* ── the day's weather on the light box ─────────────────── */
function applyMood(rt: Runtime, mood: string | null) {
  const m = mood ?? "quiet";
  if (m === "storm") {
    rt.hemi.color.set(0x7e90b8); rt.hemi.intensity = 0.34;
    if (!rt.rain) rt.rain = buildRain(rt);
    (rt as any).storming = true;
    syncWaterRipples(rt);
  } else {
    (rt as any).storming = false;
    if (rt.rain) { rt.scene.remove(rt.rain); rt.rain.traverse(o => { const m = o as THREE.LineSegments; if (m.geometry) m.geometry.dispose(); }); rt.rain = null; }
    syncWaterRipples(rt);
    // weather moves only the low wash; the bastions stay
    // the light sources in every mood (no sun to retune)
    if (m === "thickening") { rt.hemi.color.set(0x8a93b8); rt.hemi.intensity = 0.38; }
    else if (m === "thinning") { rt.hemi.color.set(0xaec4e4); rt.hemi.intensity = 0.52; }
    else { rt.hemi.color.set(0x8fa3c8); rt.hemi.intensity = 0.42; }
  }
}
/** AMBIENT STORM RAIN (Nigel, 2026-12-22): the old
 *  white square points are gone — the storm now falls
 *  as the same layered-depth rain he picked for Create
 *  Water: far fine sheet, mid sheet, near long bright
 *  streaks, slanting as they fall around the camera. */
function buildRain(rt: Runtime): THREE.Group {
  const group = new THREE.Group();
  const sheets = [
    { n: 650, len: 1.5, alpha: 0.26, speed: 24 },
    { n: 450, len: 2.3, alpha: 0.45, speed: 32 },
    { n: 240, len: 3.7, alpha: 0.72, speed: 44 },
  ];
  const rng = mulberry32(4242);
  for (const sh of sheets) {
    const pos = new Float32Array(sh.n * 6);
    for (let i = 0; i < sh.n; i++) {
      const x = (rng() - 0.5) * 120, y = (rng() - 0.5) * 120, z = rng() * 44;
      pos.set([x, y, z, x + 0.4, y, z - sh.len], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
      color: 0xcfe8f4, transparent: true, opacity: sh.alpha, depthWrite: false }));
    lines.frustumCulled = false; lines.renderOrder = 7;
    (lines as any).userData.rainSpeed = sh.speed;
    (lines as any).userData.layeredRain = true;
    group.add(lines);
  }
  group.position.set(rt.goal.tx, rt.goal.ty, 2);
  rt.scene.add(group);
  return group;
}
/** RIPPLES ON STANDING WATER in 3D (Nigel, 2026-12-22;
 *  freed 2026-12-23: "make ripples free and random over
 *  the whole waters joined surface" — and his pond
 *  showed none at all without rain). Expanding rings
 *  stand on every joined body always, each born at a
 *  free random point of the whole surface and reborn at
 *  a new random point when it fades; rain over a body
 *  (Create Water or storm) densifies its rings. Never
 *  locked to a column centre again. */
/** Exact column seat for served water (Nigel, 2026-12-23):
 *  seatTopAt rounds to a tile and takes its nearest column,
 *  so a cell at a tile boundary beside a cliff was seated
 *  on the cliff top and floated beside it. Water stands on
 *  its own column, or on its served ground. */
function waterColumnTopZ(land: NonNullable<Runtime["land"]>, i: number, j: number, ground?: number): number {
  const col = land.columns.get(`${i},${j}`);
  return hexZ(col ? col.top : (ground ?? 0));
}
type RippleSpot = { x: number; y: number; z: number };
type WaterRipple = {
  mesh: THREE.Mesh; phase: number; speed: number;
  maxScale: number; baseOpacity: number;
  spots: RippleSpot[]; rng: () => number;
};
/** A free point anywhere on the joined surface: pick a
 *  cell of the body, then a random point inside its hex
 *  (triangle fan from the centre, corners 30+60k) — never
 *  the column centre, never locked to a column. */
function placeRipple(r: WaterRipple) {
  const spot = r.spots[Math.floor(r.rng() * r.spots.length)] ?? r.spots[0];
  if (!spot) return;
  const k = Math.floor(r.rng() * 6);
  let a = r.rng(), b = r.rng();
  if (a + b > 1) { a = 1 - a; b = 1 - b; }
  const c1 = CORNERS[k], c2 = CORNERS[(k + 1) % 6];
  r.mesh.position.set(
    spot.x + (c1[0] * a + c2[0] * b) * PRISM_R * 0.92,
    spot.y + (c1[1] * a + c2[1] * b) * PRISM_R * 0.92,
    spot.z);
  r.speed = 0.55 + r.rng() * 0.7;
  r.maxScale = 1.1 + r.rng() * 1.5;
}
function syncWaterRipples(rt: Runtime) {
  const land = rt.land; if (!land) return;
  const cells = (((rt as any).lastWaterCells ?? []) as
    { i: number; j: number; tileId: number; level: number; ground: number }[])
    .filter(c => c.level > 0.01);
  const rainingTiles = new Set<number>(((rt as any).lastRainingTiles ?? []) as number[]);
  const storming = !!(rt as any).storming;
  const rainCols = new Set<string>(((rt as any).lastRainColumns ?? []) as string[]);
  // Snapshot polls re-serve the same water: keep the
  // standing ripples (and their phases) rather than
  // resetting every ring on every poll.
  const sig = `${storming ? 1 : 0}|${[...rainingTiles].sort().join(",")}|` +
    cells.map(c => `${c.i},${c.j},${Math.round(c.level * 4)},${c.ground}`).join(";");
  if ((rt as any).rippleSig === sig && ((rt as any).ripples ?? []).length) return;
  (rt as any).rippleSig = sig;
  const old = (rt as any).rippleGroup as THREE.Group | undefined;
  if (old) { rt.scene.remove(old); old.traverse(o => { const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material as THREE.Material | undefined; if (mat) mat.dispose(); }); }
  (rt as any).rippleGroup = undefined; (rt as any).ripples = [];
  if (!cells.length) {
    (window as any).__v08WaterRipples = { count: 0, bodies: 0, cells: 0,
      rainingBodies: 0, freeRandom: true, columnLocked: false, points: [], at: Date.now() };
    return;
  }
  // Joined bodies: the same segment law as the merged
  // surface — neighbours whose surfaces stand within
  // half a hex are one body, one joined surface.
  const dirs: [number, number][] = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
  const byKey = new Map(cells.map(c => [`${c.i},${c.j}`, c]));
  const surfOf = (c: typeof cells[number]) => c.ground + Math.min(c.level, 32) / 8;
  const seen = new Set<string>();
  const bodies: { spots: RippleSpot[]; raining: boolean; cells: number }[] = [];
  for (const c of cells) {
    const k0 = `${c.i},${c.j}`; if (seen.has(k0)) continue;
    const comp: typeof cells = []; const queue = [c]; seen.add(k0);
    while (queue.length) { const cur = queue.pop()!; comp.push(cur);
      for (const [di, dj] of dirs) {
        const n = byKey.get(`${cur.i + di},${cur.j + dj}`);
        if (n && !seen.has(`${n.i},${n.j}`) && Math.abs(surfOf(n) - surfOf(cur)) <= 0.5) {
          seen.add(`${n.i},${n.j}`); queue.push(n); } } }
    const raining = storming || comp.some(x =>
      rainingTiles.has(x.tileId) && (!rainCols.size || rainCols.has(`${x.i},${x.j}`)));
    bodies.push({ cells: comp.length, raining, spots: comp.map(x => {
      const at = axialWorld(x.i / 17, x.j / 17);
      return { x: at.x, y: at.y, z: hexZ(surfOf(x)) + 0.09 };
    }) });
  }
  bodies.sort((a, b) => b.cells - a.cells);
  const group = new THREE.Group(); (rt as any).rippleGroup = group; rt.scene.add(group);
  const outerGeo = new THREE.RingGeometry(0.15, 0.2, 28);
  const innerGeo = new THREE.RingGeometry(0.085, 0.11, 28);
  const ripples: WaterRipple[] = [];
  let budget = 180; // Keeper cap, iPad
  bodies.forEach((body, bi) => {
    if (budget <= 0) return;
    // Ambient ripples always stand on the surface (his
    // pond showed none without rain); rain densifies.
    const wanted = Math.min(budget, body.raining
      ? Math.max(4, Math.min(72, Math.round(body.cells / 2)))
      : Math.max(2, Math.min(36, Math.round(body.cells / 5))));
    budget -= wanted;
    const rng = mulberry32(977 + bi * 131 + body.cells * 17 +
      Math.floor((body.spots[0]?.x ?? 0) * 10) + Math.floor((body.spots[0]?.y ?? 0) * 10));
    for (let n = 0; n < wanted; n++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xdff2fb, transparent: true,
        opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(outerGeo, mat);
      const inner = new THREE.Mesh(innerGeo, mat);
      mesh.add(inner);
      mesh.renderOrder = 8; inner.renderOrder = 8;
      (mesh as any).userData.freeWaterRipple = true;
      group.add(mesh);
      const r: WaterRipple = { mesh, phase: rng(), speed: 0.8, maxScale: 1.6,
        baseOpacity: body.raining ? 0.75 : 0.52, spots: body.spots, rng };
      placeRipple(r);
      ripples.push(r);
    }
  });
  (rt as any).ripples = ripples;
  (window as any).__v08WaterRipples = {
    count: ripples.length, bodies: bodies.length, cells: cells.length,
    rainingBodies: bodies.filter(b => b.raining).length,
    freeRandom: true, columnLocked: false,
    points: ripples.slice(0, 12).map(r => [
      Math.round(r.mesh.position.x * 100) / 100,
      Math.round(r.mesh.position.y * 100) / 100,
      Math.round(r.mesh.position.z * 100) / 100]),
    at: Date.now(),
  };
}
/** WATER in 3D (Nigel, 2026-12-22): served cells as
 *  translucent hex prisms (corners 30+60k, radius S/√3 —
 *  hex law), height by level; layered-depth rain as three
 *  streak sheets over raining tiles; falls pour at edges. */
function syncWater(rt: Runtime, p: VoxelLand3DProps) {
  const land = rt.land; if (!land) return;
  const old = (rt as any).waterGroup as THREE.Group | undefined;
  if (old) { rt.scene.remove(old); old.traverse(o => { if ((o as THREE.Mesh).geometry) (o as THREE.Mesh).geometry.dispose(); }); }
  const group = new THREE.Group(); (rt as any).waterGroup = group; rt.scene.add(group);
  (rt as any).waterRain = undefined;
  const cells = p.water?.cells ?? [];
  if (cells.length) {
    // SEAMLESS HEIGHTFIELD WATER (Nigel, 2026-12-22/23):
    // one merged surface, not a prism per hex. Each cell
    // contributes its top hex at its own surface height
    // (ground seat + depth), and a side face ONLY where
    // the neighbour is absent or its surface stands
    // lower — the shoreline, and the waterfall face at a
    // cliff. Internal edges draw nothing, so no hex
    // edges show inside a body; different bodies stand
    // at their own heights. Corners 30+60k, radius
    // PRISM_R = S/sqrt3, edge-to-edge (hex law).
    const byKey = new Map(cells.map(c => [`${c.i},${c.j}`, c]));
    const dirs: [number, number][] = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
    const edgeK = [5, 4, 3, 2, 1, 0]; // dir -> shared edge's first corner
    const topZ = new Map<string, number>();
    const baseZ = new Map<string, number>();
    // EACH CELL DRAWS AT ITS OWN SURFACE (Nigel photo
    // 2026-12-24): segment-max drawing chained gradual
    // levels into one body and drew the whole sheet at
    // its highest surface — a slab spreading far, never
    // dissipating or dropping to the level below. A pool
    // at one surface still reads one flat sheet (equal
    // tops, no internal faces); decaying flow steps down
    // block by block as its level falls.
    const surfOf = (c: typeof cells[number]) => c.ground + Math.min(c.level, 32) / 8;
    let slabCells = 0;
    for (const c of cells) {
      baseZ.set(`${c.i},${c.j}`, hexZ(c.ground));
      topZ.set(`${c.i},${c.j}`, hexZ(surfOf(c)) + 0.05);
    }
    (window as any).__v08WaterSurface = { cells: cells.length,
      ownSurface: true, slabCells,
      maxSurf: cells.length ? Math.max(...cells.map(surfOf)) : 0,
      minSurf: cells.length ? Math.min(...cells.map(surfOf)) : 0 };
    const pos: number[] = [];
    const tri = (a: number[], b: number[], c2: number[]) => pos.push(...a, ...b, ...c2);
    for (const c of cells.slice(0, 6000)) {
      const at = axialWorld(c.i / 17, c.j / 17);
      const z = topZ.get(`${c.i},${c.j}`)!;
      const ring = CORNERS.map(([cx, cy]) => [at.x + cx * PRISM_R, at.y + cy * PRISM_R, z]);
      for (let k = 0; k < 6; k++) tri([at.x, at.y, z], ring[k], ring[(k + 1) % 6]);
      dirs.forEach(([di, dj], d) => {
        const nk = `${c.i + di},${c.j + dj}`;
        const nz = topZ.get(nk);
        if (nz !== undefined && nz >= z - 0.001) return; // internal edge: nothing drawn
        // SHORELINE FLICKER: no water face against a bank
        // that stands at/above the surface — that face lies
        // exactly in the bank prism's side plane and
        // z-fights it. Minecraft likewise draws no water
        // face against a solid block. The face stands only
        // where ground truly falls away (shore drop/cliff).
        const nCol = land.columns.get(nk);
        if (nz === undefined && nCol && hexZ(nCol.top) >= z - 0.001) return;
        const k = edgeK[d];
        const a = ring[k], b = ring[(k + 1) % 6];
        const zb = nz !== undefined ? nz : Math.min(baseZ.get(`${c.i},${c.j}`)!, z - HEX_HEIGHT);
        tri(a, b, [b[0], b[1], zb]);
        tri(a, [b[0], b[1], zb], [a[0], a[1], zb]);
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const mat = new THREE.MeshBasicMaterial({ color: "#0a6bbd", transparent: true, opacity: 0.82, depthWrite: false, side: THREE.DoubleSide,
      // shoreline depth bias — see waterMat: coplanar bank
      // faces must not z-fight the water's shoreline face.
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; mesh.renderOrder = 3;
    (mesh as any).userData.waterCells = cells.length;
    (mesh as any).userData.mergedWaterSurface = true;
    group.add(mesh);
    // PURIFIED WATER (Nigel, 2026-12-24): purified cells
    // wear a pale glow sheet a hair above the merged
    // surface, so the water that bites cursed beings
    // reads brighter than cursed-ground water.
    const purifiedCells = cells.filter(c => c.purified);
    if (purifiedCells.length) {
      const ppos: number[] = [];
      for (const c of purifiedCells.slice(0, 6000)) {
        const at = axialWorld(c.i / 17, c.j / 17);
        const z = topZ.get(`${c.i},${c.j}`)! + 0.03;
        const ring = CORNERS.map(([cx, cy]) => [at.x + cx * PRISM_R, at.y + cy * PRISM_R, z]);
        for (let k = 0; k < 6; k++) ppos.push(at.x, at.y, z, ...ring[k], ...ring[(k + 1) % 6]);
      }
      const pgeo = new THREE.BufferGeometry();
      pgeo.setAttribute("position", new THREE.Float32BufferAttribute(ppos, 3));
      const pmesh = new THREE.Mesh(pgeo, new THREE.MeshBasicMaterial({ color: "#0a6bbd", transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
      pmesh.frustumCulled = false; pmesh.renderOrder = 4;
      (pmesh as any).userData.purifiedWaterCells = purifiedCells.length;
      group.add(pmesh);
    }
    (window as any).__v08PurifiedWater = { cells: purifiedCells.length,
      hits: (p.water?.purifiedHits ?? []).length, at: Date.now() };

    // WATERFALLS AS FULL HEX TILES (Nigel, 2026-12-23:
    // "i want the waterfalls to be full hex tiles as they
    // fall down"): no thin sheets. Where water pours over
    // a cliff or the world edge, the falling water stands
    // in the column it falls into as a stack of FULL hex
    // prism tiles — exact footprint, corners 30+60k,
    // radius PRISM_R = S/√3, one HEX_HEIGHT each, top tile
    // flush with the upper surface, stacked down to the
    // lower ground (or the lower body's surface, or six
    // hexes past the edge). One merged seamless mesh: a
    // side face draws only where the neighbouring column
    // holds no fall tile at that height, no bank at/above
    // the tile top, and no water surface at/above it — so
    // adjacent falls share full edges with no internal
    // faces, exactly as a body does. Streaks run down the
    // exposed faces; foam rings the foot.
    const fallCols = new Map<string, { i: number; j: number; top: number; bottom: number; edge: boolean }>();
    let maxDrop = 0, seatedExact = 0;
    for (const c of cells.slice(0, 6000)) {
      const colHere = land.columns.get(`${c.i},${c.j}`);
      if (colHere) seatedExact++;
      const groundHere = colHere ? colHere.top : c.ground;
      const surfZ = topZ.get(`${c.i},${c.j}`)!;
      for (const [di, dj] of dirs) {
        const ni = c.i + di, nj = c.j + dj, nk = `${ni},${nj}`;
        const nCol = land.columns.get(nk);
        const edge = !nCol;
        const drop = edge ? 6 : groundHere - nCol.top;
        if (!edge && drop < 1) continue;
        let botZ = edge ? hexZ(groundHere - 6) : hexZ(nCol.top) + 0.08;
        const nz = topZ.get(nk);
        if (nz !== undefined) botZ = Math.max(botZ, nz); // fall ends on the lower body
        if (surfZ - botZ < HEX_HEIGHT * 0.85) continue; // a fall is a real drop, not a shallow step in a pool
        const prev = fallCols.get(nk);
        if (prev) { prev.top = Math.max(prev.top, surfZ); prev.bottom = Math.min(prev.bottom, botZ); prev.edge = prev.edge || edge; }
        else fallCols.set(nk, { i: ni, j: nj, top: surfZ, bottom: botZ, edge });
        if (drop > maxDrop) maxDrop = drop;
      }
    }
    // SOLID FALLING HEX SHEET (Nigel photo 2026-12-24:
    // "these waterfalls currently read as those little
    // boxes just shaking up and down"): one continuous
    // full-hex prism per fall column, lip to foot — no
    // stacked tile boxes, no short white streak quads
    // wrapping inside a tile. Gradient + falling streaks
    // live in the fragment shader, scrolling smoothly
    // down the sheet; foam fans at the foot. Hex law:
    // corners 30+60k, radius PRISM_R = S/√3, full edges.
    const fallPos: number[] = []; const fallUv: number[] = [];
    // Curved falling lines (Nigel, 2026-12-24): randomly
    // curved translucent strands falling over one another.
    const strandPos: number[] = []; const strandUv: number[] = []; const strandSeed: number[] = [];
    let curvedLines = 0;
    // Splash particles where the lines meet the water
    // below (Nigel, 2026-12-24): a few dancing droplets
    // leaping and falling back at each fall's foot.
    const splashPos: number[] = []; const splashSeed: number[] = []; const splashOut: number[] = [];
    let splashParticles = 0, splashInside = 0, splashOutsideMin = Infinity, splashOutsideMax = 0;
    // Nigel photo 2026-12-25: lines spread across the whole
    // hex face; splashes 10% of their former size and never
    // higher than the waterfall brick (one HEX_HEIGHT).
    const SPLASH_SCALE = 0.1;
    const SPLASH_MAX_LEAP = 0.55 * SPLASH_SCALE;
    let strandFaceMin = 1, strandFaceMax = 0;
    const foamPos: number[] = []; let foamFans = 0;
    let exposedFaces = 0, internalFacesSkipped = 0, edgeTiles = 0, tileEquivalents = 0;
    const hash2 = (i: number, j: number, d: number) => {
      let h = (i * 374761393 + j * 668265263 + d * 1274126177) | 0;
      h = (h ^ (h >> 13)) | 0; h = Math.imul(h, 1274126177);
      return ((h ^ (h >> 16)) >>> 0) / 4294967295;
    };
    for (const col of fallCols.values()) {
      if (col.edge) edgeTiles++;
      tileEquivalents += Math.max(1, Math.ceil((col.top - col.bottom) / HEX_HEIGHT - 1e-6));
      const at = axialWorld(col.i / 17, col.j / 17);
      const ringTop = CORNERS.map(([cx, cy]) => [at.x + cx * PRISM_R, at.y + cy * PRISM_R, col.top]);
      const ringBot = ringTop.map(([x, y]) => [x, y, col.bottom]);
      const vtri = (a: number[], b: number[], c2: number[], ua: number[], ub: number[], uc: number[]) => {
        fallPos.push(...a, ...b, ...c2); fallUv.push(...ua, ...ub, ...uc);
      };
      // lip cap flush with the upper surface (v=1)
      for (let k = 0; k < 6; k++) vtri([at.x, at.y, col.top], ringTop[k], ringTop[(k + 1) % 6],
        [0.5, 1], [k / 6, 1], [(k + 1) / 6, 1]);
      if (col.edge) for (let k = 0; k < 6; k++) vtri([at.x, at.y, col.bottom], ringBot[(k + 1) % 6], ringBot[k],
        [0.5, 0], [(k + 1) / 6, 0], [k / 6, 0]);
      dirs.forEach(([di, dj], d) => {
        const nk = `${col.i + di},${col.j + dj}`;
        const nFall = fallCols.get(nk);
        if (nFall && Math.min(col.top, nFall.top) - Math.max(col.bottom, nFall.bottom) > HEX_HEIGHT * 0.5) { internalFacesSkipped++; return; }
        const nCol = land.columns.get(nk);
        if (nCol && hexZ(nCol.top) >= col.top - 0.001) { internalFacesSkipped++; return; }
        const nz = topZ.get(nk);
        if (nz !== undefined && nz >= col.top - 0.001) { internalFacesSkipped++; return; }
        const k = edgeK[d];
        const a = ringTop[k], b = ringTop[(k + 1) % 6];
        const off = hash2(col.i, col.j, d) * 7.0;
        // one quad the whole fall: u across the full edge,
        // v 1 at the lip, 0 at the foot
        vtri(a, b, ringBot[(k + 1) % 6], [off, 1], [off + 1, 1], [off + 1, 0]);
        vtri(a, ringBot[(k + 1) % 6], ringBot[k], [off, 1], [off + 1, 0], [off, 0]);
        exposedFaces++;
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
        const ox = mx - at.x, oy = my - at.y, ol = Math.hypot(ox, oy) || 1;
        const ex = b[0] - a[0], ey = b[1] - a[1];
        const SEG = 14, STRANDS = 28;
        for (let sn = 0; sn < STRANDS && curvedLines < 9000; sn++) {
          const r1 = hash2(col.i * 3 + sn, col.j - sn, d), r2 = hash2(col.i - sn, col.j * 5 + sn, d + 9);
          const r3 = hash2(col.i + sn * 7, col.j + sn * 3, d + 20);
          // Stratified across the WHOLE face, edge to edge —
          // random placement + a wide bow clustered the lines
          // in the middle of the face (Nigel's photo).
          const f0 = (sn + 0.15 + r1 * 0.7) / STRANDS;
          const amp = (r2 - 0.5) * 0.12;
          const bow = 0.6 + r3 * 1.6;
          const halfW = 0.008 + r2 * 0.012;
          const seed = r1 * 17 + r3 * 31;
          let prevL: number[] | null = null, prevR: number[] | null = null, prevV = 1;
          for (let sg = 0; sg <= SEG; sg++) {
            const v = 1 - sg / SEG;
            const f = Math.min(0.995, Math.max(0.005,
              f0 + amp * Math.sin((1 - v) * Math.PI * bow + seed)));
            if (f < strandFaceMin) strandFaceMin = f;
            if (f > strandFaceMax) strandFaceMax = f;
            const z = col.bottom + (col.top - col.bottom) * v;
            const cxp = a[0] + ex * f + ox / ol * 0.035;
            const cyp = a[1] + ey * f + oy / ol * 0.035;
            const L = [cxp - ex * halfW, cyp - ey * halfW, z];
            const R = [cxp + ex * halfW, cyp + ey * halfW, z];
            if (prevL && prevR) {
              strandPos.push(...prevL, ...prevR, ...R, ...prevL, ...R, ...L);
              strandUv.push(0, prevV, 1, prevV, 1, v, 0, prevV, 1, v, 0, v);
              for (let q = 0; q < 6; q++) strandSeed.push(seed);
            }
            prevL = L; prevR = R; prevV = v;
          }
          curvedLines++;
        }
      });
      if (!col.edge) {
        const NP = 26;
        for (let pn = 0; pn < NP && splashParticles < 6000; pn++) {
          const r1 = hash2(col.i * 11 + pn, col.j - pn * 3, 41);
          const r2 = hash2(col.i - pn * 7, col.j * 13 + pn, 53);
          // Nigel photo 2026-12-26: splash dots belong
          // OUTSIDE the fall hex, not inside its footprint.
          // Measure the hex boundary in this direction
          // (corners 30+60k, apothem PRISM_R*cos30) and
          // place every droplet beyond that edge.
          const ang = r1 * Math.PI * 2;
          const delta = ((ang + Math.PI / 6) % (Math.PI / 3)) - Math.PI / 6;
          const boundary = PRISM_R * Math.cos(Math.PI / 6) / Math.cos(delta);
          const outside = 1.08 + r2 * 0.38;
          const rad = boundary * outside;
          if (rad <= boundary) splashInside++;
          splashOutsideMin = Math.min(splashOutsideMin, outside);
          splashOutsideMax = Math.max(splashOutsideMax, outside);
          splashPos.push(at.x + Math.cos(ang) * rad, at.y + Math.sin(ang) * rad, col.bottom + 0.06);
          splashOut.push(Math.cos(ang), Math.sin(ang));
          splashSeed.push(r1 * 23 + r2 * 41);
          splashParticles++;
        }
      }
      if (!col.edge) { foamFans++;
        const fr = CORNERS.map(([cx, cy]) => [at.x + cx * PRISM_R * 1.02, at.y + cy * PRISM_R * 1.02, col.bottom + 0.004]);
        for (let k = 0; k < 6; k++) foamPos.push(at.x, at.y, col.bottom + 0.008, ...fr[k], ...fr[(k + 1) % 6]);
      }
    }
    let measured = { radius: 0, edge: 0, height: 0 };
    if (fallCols.size) {
      const c0 = [...fallCols.values()][0], at0 = axialWorld(c0.i / 17, c0.j / 17);
      const v = fallPos.slice(0, 27);
      measured = { radius: Math.hypot(v[3] - at0.x, v[4] - at0.y),
        edge: Math.hypot(v[3] - v[6], v[4] - v[7]), height: c0.top - c0.bottom };
    }
    if (fallCols.size) {
      const fgeo = new THREE.BufferGeometry();
      fgeo.setAttribute("position", new THREE.Float32BufferAttribute(fallPos, 3));
      fgeo.setAttribute("uv", new THREE.Float32BufferAttribute(fallUv, 2));
      const fallMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uTime: { value: (performance.now() / 1000) % 3600 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `varying vec2 vUv; uniform float uTime;
          float hash(float n){ return fract(sin(n) * 43758.5453); }
          void main(){
            float v = clamp(vUv.y, 0.0, 1.0);
            vec3 lip = vec3(0.04, 0.42, 0.74);
            vec3 mid = vec3(0.07, 0.48, 0.78);
            vec3 foot = vec3(0.25, 0.62, 0.86);
            vec3 col = v > 0.5 ? mix(mid, lip, (v - 0.5) * 2.0)
                               : mix(foot, mid, v * 2.0);
            // falling streaks: soft vertical bands scrolling
            // down the sheet, each band its own speed/phase
            float band = floor(vUv.x * 5.0);
            float bx = fract(vUv.x * 5.0);
            float speed = 0.55 + hash(band + floor(vUv.x)) * 0.5;
            float flow = fract(v * 2.2 + uTime * speed + hash(band * 3.1));
            float streak = smoothstep(0.0, 0.35, bx) * smoothstep(1.0, 0.65, bx)
                         * smoothstep(0.0, 0.25, flow) * smoothstep(1.0, 0.55, flow);
            col = mix(col, vec3(0.95, 0.99, 1.0), streak * 0.18);
            // foam churn at the foot
            float foam = smoothstep(0.16, 0.0, v)
                       * (0.55 + 0.45 * sin(uTime * 3.0 + vUv.x * 22.0));
            col = mix(col, vec3(1.0), foam * 0.18);
            float alpha = mix(0.46, 0.62, v);
            gl_FragColor = vec4(col, alpha);
          }`,
      });
      const fallsMesh = new THREE.Mesh(fgeo, fallMat);
      fallsMesh.frustumCulled = false; fallsMesh.renderOrder = 4;
      (fallsMesh as any).userData.waterfallHexSheets = fallCols.size; group.add(fallsMesh);
      (rt as any).waterfallSheet = fallMat;
      if (strandPos.length) {
        const sgeo = new THREE.BufferGeometry();
        sgeo.setAttribute("position", new THREE.Float32BufferAttribute(strandPos, 3));
        sgeo.setAttribute("uv", new THREE.Float32BufferAttribute(strandUv, 2));
        sgeo.setAttribute("aSeed", new THREE.Float32BufferAttribute(strandSeed, 1));
        const strandMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide,
          uniforms: { uTime: { value: (performance.now() / 1000) % 3600 } },
          vertexShader: `attribute float aSeed; varying vec2 vUv; varying float vSeed;
            void main(){ vUv = uv; vSeed = aSeed;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `varying vec2 vUv; varying float vSeed; uniform float uTime;
            float hash(float n){ return fract(sin(n) * 43758.5453); }
            void main(){
              // each line falls at its own speed, dashes of
              // water running down the curve over the others
              float speed = 0.7 + hash(vSeed) * 0.9;
              float flow = fract(vUv.y * 1.6 + uTime * speed + hash(vSeed * 2.7));
              float dash = smoothstep(0.0, 0.30, flow) * smoothstep(1.0, 0.45, flow);
              float core = sin(3.14159 * clamp(vUv.x, 0.0, 1.0));
              float ends = smoothstep(0.0, 0.10, vUv.y) * smoothstep(1.0, 0.94, vUv.y);
              float a = core * core * (0.25 + 0.75 * dash) * ends * 0.75;
              vec3 col = mix(vec3(0.75, 0.93, 1.0), vec3(1.0), dash);
              gl_FragColor = vec4(col, a);
            }`,
        });
        const strands = new THREE.Mesh(sgeo, strandMat);
        strands.frustumCulled = false; strands.renderOrder = 6; group.add(strands);
        (rt as any).waterfallStrands = strandMat;
      } else (rt as any).waterfallStrands = undefined;
      if (splashPos.length) {
        const pgeo = new THREE.BufferGeometry();
        pgeo.setAttribute("position", new THREE.Float32BufferAttribute(splashPos, 3));
        pgeo.setAttribute("aSeed", new THREE.Float32BufferAttribute(splashSeed, 1));
        pgeo.setAttribute("aOut", new THREE.Float32BufferAttribute(splashOut, 2));
        const splashMat = new THREE.ShaderMaterial({
          transparent: true, depthWrite: false,
          uniforms: { uTime: { value: (performance.now() / 1000) % 3600 } },
          vertexShader: `attribute float aSeed; attribute vec2 aOut; uniform float uTime; varying float vA;
            float hash(float n){ return fract(sin(n) * 43758.5453); }
            void main(){
              float speed = 0.9 + hash(aSeed) * 1.1;
              float t = fract(uTime * speed + hash(aSeed * 3.3));
              vec3 pos = position;
              // leap up and fall back, drifting outward as
              // it dances; each droplet its own arc/phase
              float leap = (0.25 + hash(aSeed * 5.1) * 0.75) * ${SPLASH_MAX_LEAP.toFixed(4)}; // 10% size, under one brick
              pos.z += sin(3.14159 * t) * leap;
              float drift = t * (0.10 + hash(aSeed * 7.7) * 0.25) * 0.1;
              // drift further OUTSIDE the hex, never back in
              pos.x += aOut.x * drift; pos.y += aOut.y * drift;
              vA = sin(3.14159 * t);
              vec4 mv = modelViewMatrix * vec4(pos, 1.0);
              gl_PointSize = (2.0 + hash(aSeed * 4.7) * 3.5) * 0.1 * (140.0 / max(1.0, -mv.z));
              gl_Position = projectionMatrix * mv;
            }`,
          fragmentShader: `varying float vA;
            void main(){
              vec2 c = gl_PointCoord - 0.5;
              float d = length(c);
              float a = smoothstep(0.5, 0.12, d) * vA * 0.85;
              gl_FragColor = vec4(vec3(0.92, 0.98, 1.0), a);
            }`,
        });
        const splashes = new THREE.Points(pgeo, splashMat);
        splashes.frustumCulled = false; splashes.renderOrder = 7; group.add(splashes);
        (rt as any).waterfallSplashes = splashMat;
      } else (rt as any).waterfallSplashes = undefined;
      (rt as any).waterfallStreaks = undefined;
      if (foamPos.length) {
        const foamGeo = new THREE.BufferGeometry();
        foamGeo.setAttribute("position", new THREE.Float32BufferAttribute(foamPos, 3));
        const foam = new THREE.Mesh(foamGeo, new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
        foam.frustumCulled = false; foam.renderOrder = 5; group.add(foam);
      }
    } else { (rt as any).waterfallSheet = undefined; (rt as any).waterfallStrands = undefined; (rt as any).waterfallSplashes = undefined; (rt as any).waterfallStreaks = undefined; }
    (window as any).__v08Waterfalls = { sheets: fallCols.size, solidSheet: true, streakBoxes: 0, jitter: 0,
      hexTiles: fallCols.size, tileEquivalents, fallColumns: fallCols.size, edgeTiles, exposedFaces,
      internalFacesSkipped, measured, maxDrop, cells: cells.length, seatedExact, wireframe: 0,
      streakRibbons: 0, shaderStreaks: true, curvedLines, translucentLines: true, splashParticles, foamFans, solidGradient: true,
      strandFaceMin, strandFaceMax, strandsPerFace: 28, splashScale: SPLASH_SCALE, splashMaxLeap: SPLASH_MAX_LEAP, hexHeight: HEX_HEIGHT, waterColor: "#0a6bbd",
      splashInside, splashOutsideMin: splashParticles ? splashOutsideMin : 0, splashOutsideMax, at: Date.now() };
  } else {
    (rt as any).waterfallStreaks=undefined;
    (window as any).__v08Waterfalls={sheets:0,hexTiles:0,fallColumns:0,edgeTiles:0,exposedFaces:0,internalFacesSkipped:0,measured:{radius:0,edge:0,height:0},maxDrop:0,cells:0,seatedExact:0,wireframe:0,streakRibbons:0,foamFans:0,solidGradient:true,at:Date.now()};

  }
  (rt as any).lastWaterCells = cells;
  const raining = (p.water?.rain ?? []).filter(r => r.raining);
  (rt as any).lastRainingTiles = raining.map(r => r.tileId);
  (rt as any).lastRainColumns = raining.flatMap(r => (r.columns ?? []).map(c => `${c.i},${c.j}`));
  if (raining.length) {
    // Layered depth: far fine, mid, near bright streaks.
    const sheets = [{ n: 130, len: 1.6, alpha: 0.3 }, { n: 90, len: 2.4, alpha: 0.5 }, { n: 45, len: 3.8, alpha: 0.75 }];
    const pos: number[] = [];
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const rn of raining) {
      const gt = land.byTileId.get(rn.tileId); if (!gt) continue;
      if (rn.columns?.length) {
        // Rain exactly where drawn: streaks stand over the
        // drawn columns only, never the whole tile.
        const per = Math.max(2, Math.round(265 / rn.columns.length));
        for (const col of rn.columns.slice(0, 600)) {
          const at = axialWorld(col.i / 17, col.j / 17);
          const top = waterColumnTopZ(land, col.i, col.j);
          for (let i = 0; i < per; i++) {
            const sh = sheets[i % sheets.length];
            const x = at.x + (rnd() * 2 - 1) * 0.22, y = at.y + (rnd() * 2 - 1) * 0.22;
            const z = top + rnd() * 34;
            pos.push(x, y, z, x + 0.35, y, z - sh.len);
          }
        }
        continue;
      }
      const top = seatTopAt(land, gt.tile.q, gt.tile.r);
      for (const sh of sheets) for (let i = 0; i < sh.n; i++) {
        const x = gt.cx + (rnd() * 2 - 1) * 7, y = gt.cy + (rnd() * 2 - 1) * 7;
        const z = top + rnd() * 34;
        pos.push(x, y, z, x + 0.35, y, z - sh.len);
      }
    }
    if (pos.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
        color: "#cfe8f4", transparent: true, opacity: 0.55, depthWrite: false }));
      lines.frustumCulled = false; lines.renderOrder = 7;
      (lines as any).userData.layeredRain = true;
      group.add(lines); (rt as any).waterRain = lines;
    }
  }
  syncWaterRipples(rt);
  // Fresh falls foam where they land — once per fall, at
  // the exact column they land on (the standing sheet
  // above is the waterfall itself).
  const seenFalls = ((rt as any).seenWaterFalls ??= new Set<number>()) as Set<number>;
  for (const f of p.water?.falls ?? []) {
    if (seenFalls.has(f.id)) continue;
    seenFalls.add(f.id);
    const at = axialWorld(f.i / 17, f.j / 17);
    const top = waterColumnTopZ(land, f.i, f.j);
    spawnFx(rt, burstSpecs(f.id, 6, 0.8), at.x, at.y, top + 0.3, top, "#54c8ec", 1.2);
  }
  if (seenFalls.size > 512) { const keep = [...seenFalls].slice(-256); seenFalls.clear(); for (const id of keep) seenFalls.add(id); }

  // WATER-EMITTING BRICKS (Nigel, 2026-12-23): exact hex
  // prisms on their columns (corners 30+60k, radius
  // PRISM_R = S/sqrt3, edge-to-edge — hex law). Spring =
  // bright Tide cap standing proud of the brick;
  // waterlogged = translucent water-glass wrapping the
  // brick's top; outlet = cap with a spout wedge aimed
  // out its face (dir), so the aim reads at a glance.
  {
    const emitters = p.water?.emitters ?? [];
    const counts = { spring: 0, waterlogged: 0, outlet: 0 };
    if (emitters.length) {
      const capPos: number[] = []; const glassPos: number[] = []; const spoutPos: number[] = [];
      const triInto = (arr: number[], a: number[], b: number[], c2: number[]) => arr.push(...a, ...b, ...c2);
      const dirs: [number, number][] = [[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
      for (const e of emitters.slice(0, 2000)) {
        counts[e.kind]++;
        const at = axialWorld(e.i / 17, e.j / 17);
        const top = waterColumnTopZ(land, e.i, e.j);
        const ringAt = (z: number, rad: number) => CORNERS.map(([cx, cy]) => [at.x + cx * rad, at.y + cy * rad, z]);
        if (e.kind === "waterlogged") {
          const z0 = top - HEX_HEIGHT * 0.55, z1 = top + HEX_HEIGHT * 0.18;
          const lo = ringAt(z0, PRISM_R * 1.02), hi = ringAt(z1, PRISM_R * 1.02);
          for (let k = 0; k < 6; k++) {
            const k2 = (k + 1) % 6;
            triInto(glassPos, lo[k], lo[k2], hi[k2]); triInto(glassPos, lo[k], hi[k2], hi[k]);
            triInto(glassPos, [at.x, at.y, z1], hi[k], hi[k2]);
          }
        } else {
          const z0 = top + HEX_HEIGHT * 0.06, z1 = top + HEX_HEIGHT * 0.62;
          const lo = ringAt(z0, PRISM_R * 0.82), hi = ringAt(z1, PRISM_R * 0.82);
          for (let k = 0; k < 6; k++) {
            const k2 = (k + 1) % 6;
            triInto(capPos, lo[k], lo[k2], hi[k2]); triInto(capPos, lo[k], hi[k2], hi[k]);
            triInto(capPos, [at.x, at.y, z1], hi[k], hi[k2]);
          }
          if (e.kind === "outlet") {
            const [di, dj] = dirs[((e.dir % 6) + 6) % 6];
            const nat = axialWorld((e.i + di) / 17, (e.j + dj) / 17);
            const dx = nat.x - at.x, dy = nat.y - at.y, dl = Math.hypot(dx, dy) || 1;
            const ux = dx / dl, uy = dy / dl, px = -uy, py = ux;
            const tipZ = top + HEX_HEIGHT * 0.3, baseZ = top + HEX_HEIGHT * 0.62;
            const tip = [at.x + ux * PRISM_R * 1.9, at.y + uy * PRISM_R * 1.9, tipZ];
            const bl = [at.x + px * PRISM_R * 0.5, at.y + py * PRISM_R * 0.5, baseZ];
            const br = [at.x - px * PRISM_R * 0.5, at.y - py * PRISM_R * 0.5, baseZ];
            triInto(spoutPos, bl, br, tip);
            triInto(spoutPos, [bl[0], bl[1], top], [br[0], br[1], top], tip);
          }
        }
      }
      const addMesh = (pos: number[], color: string, opacity: number, order: number) => {
        if (!pos.length) return;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity,
          depthWrite: false, side: THREE.DoubleSide,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
        mesh.frustumCulled = false; mesh.renderOrder = order;
        (mesh as any).userData.waterEmitters = true;
        group.add(mesh);
      };
      addMesh(capPos, "#1f7fd0", 0.92, 4);
      addMesh(glassPos, "#54c8ec", 0.4, 4);
      addMesh(spoutPos, "#dff4fc", 0.95, 5);
    }
    (window as any).__v08WaterEmitters = { ...counts, total: emitters.length,
      passiveTideBodies: p.water?.passiveTide?.bodies ?? 0, at: Date.now() };
    // LOCAL SPRINGS (Nigel, 2026-12-24): a spring is a
    // source water block where enough full blocks joined
    // — drawn as a bright exact-hex cap bubbling on that
    // column's surface, wherever it stands. No territory
    // spring mark; the water itself carries it.
    const springs = cells.filter(c => c.source);
    if (springs.length) {
      const pos: number[] = [];
      for (const c of springs.slice(0, 2000)) {
        const at = axialWorld(c.i / 17, c.j / 17);
        const z = hexZ(c.ground + Math.min(c.level, 32) / 8) + 0.12;
        const ring = CORNERS.map(([cx, cy]) => [at.x + cx * PRISM_R * 0.62, at.y + cy * PRISM_R * 0.62, z]);
        for (let k = 0; k < 6; k++) pos.push(at.x, at.y, z + HEX_HEIGHT * 0.22, ...ring[k], ...ring[(k + 1) % 6]);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: "#dff4fc", transparent: true,
        opacity: 0.9, depthWrite: false, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
      mesh.frustumCulled = false; mesh.renderOrder = 6;
      (mesh as any).userData.waterSprings = springs.length;
      group.add(mesh);
    }
    (window as any).__v08WaterSprings = { count: springs.length,
      columns: springs.slice(0, 24).map(c => ({ i: c.i, j: c.j, tileId: c.tileId })),
      territoryTracked: false, at: Date.now() };
  }

  // BEND WORK (Nigel, 2026-12-24): landed bending drawn
  // streaming into the columns it changed.
  syncBendWork(rt, p);
  syncPurifiedWaterHits(rt, p);
  // TIDE BENDING (Nigel, 2026-12-23 orb/wave; idle
  // ribbons STRUCK 2026-12-26 like every other element's
  // idle pose): served bending events draw the orb /
  // wave wall — work that effects the world, no pose.
  syncTideBending(rt, p);
}

/* TIDE BENDING in 3D — exact form of the approved
 * examples: (1) orbs lifted from the pool on rising
 * streams, sized by drawn volume, thrown and bursting
 * as gravity droplets; (2) the pool standing as a
 * curling wave wall, crest shedding spray, crashing
 * toward the foe and settling back. The third form,
 * idle ribbons orbiting above the pool, was struck
 * 2026-12-26 (Nigel): an idle pose effecting nothing,
 * its untextured droplets reading as white squares.
 * Particle droplets obey gravity arcs (fxAt/burstSpecs). */
function tideDroplets(rt: Runtime, x: number, y: number, z: number, floor: number, n: number, seed: number) {
  spawnFx(rt, burstSpecs(seed, n, 1.5), x, y, z, floor, "#54c8ec", 3.4);
}
/* BEND WORK in 3D (Nigel's photo, 2026-12-24): each
 * served landed effect bursts its element's matter into
 * the exact columns it changed (bank laid, wall raised)
 * or over the tile it thickened/imbued, with a ring on
 * the ground — the visible receipt of the world change,
 * replacing the idle orbit pose. */
function syncBendWork(rt: Runtime, p: VoxelLand3DProps) {
  const land = rt.land; if (!land) return;
  const seen = ((rt as any).seenBendWork ??= new Set<number>()) as Set<number>;
  for (const e of p.bendWork ?? []) {
    if (seen.has(e.id)) continue; seen.add(e.id);
    const tint = ELEMENT_FX[e.element] ?? ELEMENT_FX.neutral;
    const spots = e.columns.length ? e.columns.map(c => ({ q: c.i / 17, r: c.j / 17 }))
      : [{ q: e.q, r: e.r }];
    for (const s of spots.slice(0, 24)) {
      const at = axialWorld(s.q, s.r);
      const z = seatTopAt(land, s.q, s.r);
      spawnFx(rt, bendSpecs((["stone","root","fire","sky"].includes(e.element)
          ? e.element : "stone") as BendElement, e.id * 13 + Math.round(s.q * 7 + s.r * 11), 6, "work"),
        at.x, at.y, z + 1.6, z - 0.6, tint, 1.6);
      spawnRing(rt, at.x, at.y, z - 0.4, tint, e.columns.length ? 1.6 : 4.5, 0.9);
    }
    (window as any).__v08BendWork = { element: e.element, kind: e.kind,
      columns: e.columns.length, laid: e.laid, at: Date.now() };
  }
  if (seen.size > 256) { const keep = [...seen].slice(-128); seen.clear(); for (const id of keep) seen.add(id); }
}
/* PURIFIED WATER BITES in 3D (Nigel, 2026-12-24): each
 * served hit splashes bright droplets and rings the
 * column where purified water harmed a cursed being. */
function syncPurifiedWaterHits(rt: Runtime, p: VoxelLand3DProps) {
  const land = rt.land; if (!land) return;
  const seen = ((rt as any).seenPurifiedWaterHits ??= new Set<number>()) as Set<number>;
  for (const h of p.water?.purifiedHits ?? []) {
    if (seen.has(h.id)) continue; seen.add(h.id);
    const at = axialWorld(h.i / 17, h.j / 17);
    const z = seatTopAt(land, h.i / 17, h.j / 17);
    tideDroplets(rt, at.x, at.y, z + 1.8, z - 0.4, h.felled ? 22 : 12, h.id * 17 + h.i * 31 + h.j);
    spawnRing(rt, at.x, at.y, z - 0.2, "#dff4fc", h.felled ? 2.6 : 1.7, 0.9);
    (window as any).__v08PurifiedWaterHit = { id: h.id, kind: h.kind, dmg: h.dmg, felled: h.felled, at: Date.now() };
  }
  if (seen.size > 256) { const keep = [...seen].slice(-128); seen.clear(); for (const id of keep) seen.add(id); }
}
function syncTideBending(rt: Runtime, p: VoxelLand3DProps) {
  const land = rt.land; if (!land) return;
  const seen = ((rt as any).seenTideBends ??= new Set<number>()) as Set<number>;
  const bends = ((rt as any).tideBends ??= []) as any[];
  for (const b of p.water?.bending ?? []) {
    if (seen.has(b.id)) continue; seen.add(b.id);
    const pool = axialWorld(b.poolQ, b.poolR), from = axialWorld(b.fromQ, b.fromR), to = axialWorld(b.toQ, b.toR);
    const poolZ = seatTopAt(land, b.poolQ, b.poolR) + 1.4;
    const toZ = seatTopAt(land, b.toQ, b.toR) + 1.6;
    const group = new THREE.Group(); group.renderOrder = 9; rt.scene.add(group);
    if (b.kind === "orb") {
      const r = tideOrbRadius(b.volume);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20),
        new THREE.MeshBasicMaterial({ color: "#37b6dd", transparent: true, opacity: 0.55, depthWrite: false }));
      orb.position.set(pool.x, pool.y, poolZ + r); orb.renderOrder = 9; group.add(orb);
      const hi = new THREE.Mesh(new THREE.SphereGeometry(r * 0.32, 16, 12),
        new THREE.MeshBasicMaterial({ color: "#eaf7fd", transparent: true, opacity: 0.85, depthWrite: false }));
      hi.position.set(-r * 0.35, -r * 0.2, r * 0.55); orb.add(hi);
      // rising streams pool -> orb (lines of droplets)
      const pts: number[] = [];
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2;
        pts.push(pool.x + Math.cos(a) * r * 0.8, pool.y + Math.sin(a) * r * 0.8, poolZ - 1,
                 pool.x + Math.cos(a) * r * 0.4, pool.y + Math.sin(a) * r * 0.4, poolZ + r * 0.6); }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const streams = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: "#8fdcf5", transparent: true, opacity: 0.9, depthWrite: false }));
      streams.frustumCulled = false; streams.renderOrder = 9; group.add(streams);
      bends.push({ kind: "orb", group, orb, streams, t0: performance.now(), dur: 1500,
        fx: pool.x, fy: pool.y, fz: poolZ + r, tx: to.x, ty: to.y, tz: toZ, seed: b.id, burst: false });
      tideDroplets(rt, pool.x, pool.y, poolZ, poolZ - 1.4, 26, b.id);
    } else {
      // Wave wall: a curling sheet between pool and foe,
      // width/height by body size, crest spray at spawn.
      const dx = to.x - pool.x, dy = to.y - pool.y, dl = Math.hypot(dx, dy) || 1;
      const ux = dx / dl, uy = dy / dl, px = -uy, py = ux;
      const dims = tideWaveDims(b.size); const W = dims.halfW, H = dims.h;
      const seg = 24, rows = 10, pos: number[] = [], idx: number[] = [];
      for (let j = 0; j <= rows; j++) { const v = j / rows;
        for (let i = 0; i <= seg; i++) { const u = i / seg * 2 - 1;
          const curl = Math.sin(v * Math.PI * 0.72) * dims.curl;
          const x = pool.x + px * u * W + ux * curl;
          const y = pool.y + py * u * W + uy * curl;
          const z = poolZ - 1 + Math.sin(Math.min(1, v * 1.15) * Math.PI / 2) * H * (1 - Math.abs(u) * 0.22);
          pos.push(x, y, z); } }
      for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
        const a = j * (seg + 1) + i; idx.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      const wall = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: "#2ea8d8", transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }));
      wall.frustumCulled = false; wall.renderOrder = 9; group.add(wall);
      // crest lines following the curl (the example's bands)
      for (let band = 1; band <= 4; band++) { const v = band / 5, lp: number[] = [];
        for (let i = 0; i <= seg; i++) { const u = i / seg * 2 - 1;
          const curl = Math.sin(v * Math.PI * 0.72) * dims.curl;
          lp.push(pool.x + px * u * W + ux * curl, pool.y + py * u * W + uy * curl,
            poolZ - 1 + Math.sin(Math.min(1, v * 1.15) * Math.PI / 2) * H * (1 - Math.abs(u) * 0.22) + 0.06); }
        const lg = new THREE.BufferGeometry();
        lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
        const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: "#c9eefb", transparent: true, opacity: 0.75, depthWrite: false }));
        line.frustumCulled = false; line.renderOrder = 10; group.add(line); }
      bends.push({ kind: "wave", group, wall, t0: performance.now(), dur: 2600,
        fx: pool.x, fy: pool.y, tx: to.x, ty: to.y, tz: toZ, ux, uy, seed: b.id, burst: false });
      tideDroplets(rt, pool.x + ux * 3, pool.y + uy * 3, poolZ + H * 0.8, poolZ - 1.4, 44, b.id);
    }
    (window as any).__v08TideBending = { lastKind: b.kind, volume: b.volume, cells: b.cells, at: Date.now() };
  }
  if (seen.size > 256) { const keep = [...seen].slice(-128); seen.clear(); for (const id of keep) seen.add(id); }
}
function advanceTideBending(rt: Runtime, dt: number) {
  const now = performance.now();
  const bends = ((rt as any).tideBends ?? []) as any[];
  for (let i = bends.length - 1; i >= 0; i--) { const b = bends[i];
    const t = (now - b.t0) / b.dur;
    if (t >= 1) { rt.scene.remove(b.group);
      b.group.traverse((o: any) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      bends.splice(i, 1); continue; }
    if (b.kind === "orb") {
      // lift (0-.35), throw on a gravity arc (.35-.8), burst
      if (t < 0.35) { const k = t / 0.35; b.orb.position.z = b.fz + k * 1.2; b.orb.scale.setScalar(0.55 + k * 0.45); }
      else { const k = (t - 0.35) / 0.45;
        if (k <= 1) { b.streams.visible = false;
          b.orb.position.set(b.fx + (b.tx - b.fx) * k, b.fy + (b.ty - b.fy) * k,
            b.fz + 1.2 + (b.tz - b.fz - 1.2) * k + Math.sin(Math.PI * k) * 1.8); }
        else if (!b.burst) { b.burst = true; b.orb.visible = false;
          tideDroplets(rt, b.tx, b.ty, b.tz, b.tz - 1.6, 52, b.seed);
          spawnRing(rt, b.tx, b.ty, b.tz - 1.6, "#54c8ec", 3, 0.8); } }
    } else {
      // rise, crash toward the foe, settle back to basin
      const crash = t < 0.45 ? t / 0.45 * 0.35 : t < 0.7 ? 0.35 + (t - 0.45) / 0.25 * 0.65 : 1 - (t - 0.7) / 0.3;
      const d = crash * Math.min(9, Math.hypot(b.tx - b.fx, b.ty - b.fy) * 0.55);
      b.group.position.set(b.ux * d, b.uy * d, 0);
      b.wall.material.opacity = 0.62 * (t < 0.15 ? t / 0.15 : t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1);
      if (t > 0.62 && !b.burst) { b.burst = true;
        tideDroplets(rt, b.fx + b.ux * d, b.fy + b.uy * d, b.tz + 2.5, b.tz - 1.6, 60, b.seed); }
    }
  }

}

function advanceRain(rt: Runtime, dt: number) {
  // Waterfall sheet: streaks scroll in the shader —
  // geometry never moves, nothing shakes.
  const wfMat = (rt as any).waterfallSheet as THREE.ShaderMaterial | undefined;
  if (wfMat) wfMat.uniforms.uTime.value = (performance.now() / 1000) % 3600;
  const wfStrands = (rt as any).waterfallStrands as THREE.ShaderMaterial | undefined;
  if (wfStrands) wfStrands.uniforms.uTime.value = (performance.now() / 1000) % 3600;
  const wfSplash = (rt as any).waterfallSplashes as THREE.ShaderMaterial | undefined;
  if (wfSplash) wfSplash.uniforms.uTime.value = (performance.now() / 1000) % 3600;
  const wr = (rt as any).waterRain as THREE.LineSegments | undefined;
  if (wr) {
    const pos = wr.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 2) {
      let z = pos.getZ(i) - dt * 30;
      if (z < 0) z += 34;
      const len = pos.getZ(i) - pos.getZ(i + 1);
      pos.setZ(i, z); pos.setZ(i + 1, z - len);
    }
    pos.needsUpdate = true;
  }
  // Ripples expand and fade on the standing water; when
  // one fades it is reborn at a new free random point of
  // its joined surface (Nigel, 2026-12-23).
  const ripples = ((rt as any).ripples ?? []) as WaterRipple[];
  for (const r of ripples) {
    r.phase += dt * r.speed;
    if (r.phase >= 1) { r.phase -= 1; placeRipple(r); }
    const sc = 0.3 + r.phase * r.maxScale;
    r.mesh.scale.set(sc, sc, 1);
    (r.mesh.material as THREE.MeshBasicMaterial).opacity =
      r.baseOpacity * Math.sin(Math.PI * Math.min(1, r.phase * 1.12));
  }
  if (!rt.rain) return;
  rt.rain.position.x = rt.cam.tx; rt.rain.position.y = rt.cam.ty;
  for (const child of rt.rain.children) {
    const lines = child as THREE.LineSegments;
    const speed = (lines as any).userData.rainSpeed ?? 30;
    const pos = lines.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i += 2) {
      let z = pos.getZ(i) - dt * speed;
      if (z < 0) z += 44;
      const len = pos.getZ(i) - pos.getZ(i + 1);
      pos.setZ(i, z); pos.setZ(i + 1, z - len);
    }
    pos.needsUpdate = true;
  }
}

/* THE FLOAT (Nigel, 2026-12-05): on the voxel map Awokin
   float — their speeds are their own, no incline gates them,
   air floats fastest, and they can hover in the sky. This
   hover is the one seat every floating figure rides.
   Buildings and seeds are structures — they plant. */
const FIGURE_HOVER = 0.06;

function axialWorld(q: number, r: number): { x: number; y: number } {
  const step = 2 * PATCH_RADIUS + 1;
  const i = step * q, j = step * r;
  return { x: LATTICE_S * (i + j / 2), y: LATTICE_S * (Math.sqrt(3) / 2) * j };
}

/* ── stats & the measured orbit pass ────────────────────── */
function readStats(rt: Runtime) {
  const info = rt.renderer.info.render;
  let tufts = 0;
  rt.worldGroup.traverse((o) => { if (o instanceof THREE.InstancedMesh) tufts += o.count; });
  let figures = 0;
  rt.figureGroup.traverse((o) => { if (o instanceof THREE.Sprite) figures++; });
  rt.stillGroup.traverse((o) => { if (o instanceof THREE.Sprite) figures++; });
  return {
    tiles: rt.land?.tiles.length ?? 0,
    columns: rt.land?.columns.size ?? 0,
    // the beacon's light, as the drive reads it: its
    // strength and seat in the world, or null while dark
    beaconLight: rt.beaconLight.intensity > 0 ? {
      intensity: Math.round(rt.beaconLight.intensity),
      distance: rt.beaconLight.distance,
      x: Math.round(rt.beaconLight.position.x * 10) / 10,
      y: Math.round(rt.beaconLight.position.y * 10) / 10,
      z: Math.round(rt.beaconLight.position.z * 10) / 10,
    } : null,
    detail: getDetailLevel(),
    bastionShadows: (window as unknown as Record<string, unknown>).__v08BastionShadows ?? null,
    figures,
    triangles: info.triangles,
    drawCalls: info.calls,
    projectiles: rt.flights.length,
    fxParticles: rt.fxParts.length, fxRings: rt.fxRings.length,
    movement: (_propsRef as any)?.current?.movementRef?.current?.stats ?? null,
    weapon: rt.weapon ? { key: rt.weapon.key, lunges: rt.weapon.lunges,
      scaleY: Math.round(rt.weapon.spr.scale.y * 1000) / 1000,
      arrowFlying: !!rt.weapon.arrowFlight,
      rotation: Math.round((rt.weapon.spr.material as THREE.SpriteMaterial).rotation * 1000) / 1000,
      x: Math.round(rt.weapon.spr.position.x * 100) / 100,
      y: Math.round(rt.weapon.spr.position.y * 100) / 100,
      z: Math.round(rt.weapon.spr.position.z * 100) / 100,
      shield: !!rt.weapon.shieldSpr } : null,
    glides: rt.glides.size,
    telekineticBricksVisible: rt.telekineticMeshes.size,
    telekineticBrickMeasure: [...rt.telekineticMeshes.values()].map((e) => {
      const box = new THREE.Box3().setFromObject(e.grp);
      const size = box.getSize(new THREE.Vector3());
      return { flightId: e.flight.id, brickId: e.flight.brickId, skin: e.skin,
        seq: e.flight.seq, destKind: e.flight.destKind,
        x: Math.round(e.grp.position.x * 100) / 100,
        y: Math.round(e.grp.position.y * 100) / 100,
        z: Math.round(e.grp.position.z * 100) / 100,
        w: Math.round(size.x * 1000) / 1000, d: Math.round(size.y * 1000) / 1000,
        h: Math.round(size.z * 1000) / 1000, rotZ: e.grp.rotation.z,
        prismR: Math.round(PRISM_R * 1000) / 1000, hexH: Math.round(HEX_HEIGHT * 1000) / 1000 };
    }),
    telekineticFocus: [...rt.telekineticMeshes.values()].map((e) => ({
      flightId: e.flight.id, awakenedId: e.flight.awakenedId,
      focus: e.flight.focus ?? null, sphereRadius: e.flight.sphereRadius ?? null })),
    chunkFlights: (() => {
      const groups = new Map<string, typeof rt.telekineticMeshes extends Map<number, infer V> ? V[] : never>();
      for (const e of rt.telekineticMeshes.values()) {
        if (!e.flight.chunk) continue;
        const list = groups.get(e.flight.chunk.id) ?? [];
        list.push(e); groups.set(e.flight.chunk.id, list);
      }
      const step = 2 * PATCH_RADIUS + 1;
      return [...groups.entries()].map(([id, list]) => {
        const first = list[0];
        let maxDeviation = 0;
        for (const e of list) {
          const dx = e.grp.position.x - first.grp.position.x;
          const dy = e.grp.position.y - first.grp.position.y;
          const j = dy / (LATTICE_S * (Math.sqrt(3) / 2));
          const i = dx / LATTICE_S - j / 2;
          const dq = i / step - ((e.flight.chunk!.offset.q) - (first.flight.chunk!.offset.q));
          const dr = j / step - ((e.flight.chunk!.offset.r) - (first.flight.chunk!.offset.r));
          const dz = (e.grp.position.z - first.grp.position.z) / HEX_HEIGHT
            - ((e.flight.chunk!.offset.z) - (first.flight.chunk!.offset.z));
          maxDeviation = Math.max(maxDeviation, Math.hypot(dq, dr, dz / 17));
        }
        return { id, mode: first.flight.chunk!.mode, count: list.length,
          brickIds: list.map((e) => e.flight.brickId),
          peelAt: first.flight.chunk!.peelAt, startedAt: first.flight.startedAt,
          endsAt: first.flight.endsAt, maxOffsetDeviation: maxDeviation };
      });
    })(),
    brickCollision: {
      flyingSpheres: rt.telekineticMeshes.size,
      sphereRadiusTiles: [...rt.telekineticMeshes.values()][0]?.flight.sphereRadius ?? 0.14,
      deflectedFigures: [...rt.glides.entries()]
        .filter(([k, g]) => g.collideOff &&
          Math.hypot(g.collideOff.x, g.collideOff.y) > 0.05)
        .map(([k, g]) => ({ k, off: [Math.round(g.collideOff!.x * 100) / 100,
          Math.round(g.collideOff!.y * 100) / 100] })),
      viaRoads: [...rt.glides.entries()]
        .filter(([, g]) => g.lifeRoad?.viaQ != null)
        .map(([k, g]) => ({ k, via: [g.lifeRoad!.viaQ, g.lifeRoad!.viaR, g.lifeRoad!.viaZ] })),
    },
    awokinBob: { travel: AWOKIN_BOB_TRAVEL, hover: AWOKIN_BOB_HOVER },
    collision: (() => {
      const obstacles = collisionObstacles(rt);
      let inside = 0, minClearance = Infinity;
      for (const [k, g] of rt.glides) {
        if (speciesIgnoresSolids(g.species)) continue;
        const bodyR = glideBodyRadius(k, g);
        for (const o of obstacles) {
          const clearance = worldNormDist({ q: g.curQ, r: g.curR }, o) - o.radius - bodyR;
          if (clearance < minClearance) minClearance = clearance;
          if (clearance < -1e-9) inside++;
        }
      }
      return { obstacles: obstacles.length,
        bastions: obstacles.filter((o) => o.kind === "bastion").length,
        bodiesInsideSolids: inside,
        minClearance: minClearance === Infinity ? null : Math.round(minClearance * 1000) / 1000 };
    })(),
    carrierCollision: [...rt.glides.entries()]
      .filter(([k]) => k.startsWith("aw:"))
      .map(([k, g]) => ({ k, phase: g.lifePhase,
        hangBelow: Math.round(g.hangBelow * 100) / 100,
        centreY: g.spr.center.y,
        roadPts: g.lifeRoad?.waypoints?.length ?? 0 })),
    tenderStride: (_propsRef as any)?.current?.tenderStrideRef?.current ?? null,
    carriedBricksVisible: [...rt.glides.values()].filter((g) => g.carriedMesh?.visible).length,
    carriedBrickMeasure: [...rt.glides.values()].filter((g) => g.carriedMesh?.visible).map((g) => {
      const box = new THREE.Box3().setFromObject(g.carriedMesh!);
      const size = box.getSize(new THREE.Vector3());
      return { skin: g.carriedSkin, w: Math.round(size.x * 1000) / 1000, d: Math.round(size.y * 1000) / 1000,
        h: Math.round(size.z * 1000) / 1000, rotZ: g.carriedMesh!.rotation.z,
        prismR: Math.round(PRISM_R * 1000) / 1000, hexH: Math.round(HEX_HEIGHT * 1000) / 1000 };
    }),
    glideList: [...rt.glides.entries()].map(([k, g]) => ({ k, cur: [Math.round(g.curQ * 100) / 100, Math.round(g.curR * 100) / 100], tgt: [g.tgtQ, g.tgtR], z: Math.round(g.spr.position.z * 1000) / 1000 })),
    tufts,
    chunks: rt.chunks.size,
    // purify census (2026-12-21): rings standing vs
    // columns the served land calls purified — a drive
    // reads both mid-job to prove each column answers
    terraformRings: rt.ringGroup.children.filter((c) => (c as THREE.Mesh).userData.terraform).length,
    purifiedColumns: (_propsRef?.current?.tiles ?? []).reduce((n, t) => n + (t.columns ?? []).filter((c) => c.purified).length, 0),
    queued: rt.buildQueue.length,
    lastLandUpdate: rt.lastLandUpdate,
    buildMs: (window as unknown as Record<string, unknown>).__v08BuildMs ?? null,
    glRenderer: (() => {
      try {
        const gl = rt.renderer.getContext();
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "unknown";
      } catch { return "unknown"; }
    })(),
  };
}
let statsTick = 0;
function publishStats(rt: Runtime) {
  if (++statsTick % 30 !== 0) return;
  (window as unknown as Record<string, unknown>).__v08Stats = readStats(rt);
}
function measurePerf(rt: Runtime, frames: number): Promise<{ frames: number; avgFrameMs: number; avgRenderMs: number; fps: number }> {
  return new Promise((resolve) => {
    const az0 = rt.goal.az;
    let n = 0, deltaSum = 0, renderSum = 0, last = performance.now(), start = last;
    const step = () => {
      if (rt.disposed || n >= frames) {
        rt.goal.az = az0;
        resolve({ frames: n, avgFrameMs: n ? Math.round((deltaSum / n) * 10) / 10 : 0, avgRenderMs: n ? Math.round((renderSum / n) * 10) / 10 : 0, fps: n ? Math.round(1000 / (deltaSum / n) * 10) / 10 : 0 });
        return;
      }
      const now = performance.now();
      deltaSum += now - last; last = now;
      const t = (now - start) / 1000;
      rt.cam.az = az0 + 0.9 * Math.sin(t * 1.3);
      rt.goal.az = rt.cam.az;
      const r0 = performance.now();
      rt.renderer.render(rt.scene, rt.camera);
      renderSum += performance.now() - r0;
      n++;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
